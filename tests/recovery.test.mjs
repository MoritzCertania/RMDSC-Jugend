import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.ts';
import {createD1} from './d1.mjs';
import {ensureSchema,resetSchemaCache} from '../worker/schema.ts';
import {hashPassword,sha256} from '../worker/auth.ts';
import {mailConfig} from '../worker/mail.ts';
const ORIGIN='https://app.test';const PW='Test-Passwort-2026!';
async function fixture(t,configured=true){
 const env={DB:createD1(),ASSETS:{fetch:async()=>new Response('app')}};
 if(configured)Object.assign(env,{RESEND_API_KEY:'test-provider-key',MAIL_FROM:'TEST Verein <test-sender@example.invalid>',APP_ORIGIN:ORIGIN});
 resetSchemaCache();await ensureSchema(env.DB);
 await env.DB.prepare("INSERT INTO users(id,email,pw_hash) VALUES ('test-user','test-admin@example.invalid',?1)").bind(await hashPassword(PW)).run();
 await env.DB.prepare("INSERT INTO profiles(id,role,active) VALUES ('test-user','admin',1)").run();
 t.after(()=>{env.DB.sqlite.close();resetSchemaCache()});
 const sent=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');assert.equal(options.headers.Authorization,'Bearer test-provider-key');sent.push(JSON.parse(options.body));return new Response(JSON.stringify({id:'test-delivery'}),{status:200})});
 const call=async(path,body,cookie,context,extra={})=>{
  const response=await worker.fetch(new Request(ORIGIN+path,{method:body===undefined?'GET':'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...extra},body:body===undefined?undefined:JSON.stringify(body)}),env,context);
  return{status:response.status,data:await response.json().catch(()=>null),cookie:response.headers.get('set-cookie')?.split(';')[0]};
 };
 const link=()=>new URL(sent.at(-1).text.match(/https:\/\/[^\s]+/)[0]);
 return{env,sent,call,link};
}

test('Reset-E-Mail an bestehendes Konto: privat, gehasht, ablaufend und ohne Kontosuche',async t=>{
 const {env,sent,call,link}=await fixture(t);
 const tasks=[];const ctx={waitUntil:p=>tasks.push(p)};
 const existing=await call('/api/auth/recover',{email:' TEST-ADMIN@example.invalid '},null,ctx);
 const unknown=await call('/api/auth/recover',{email:'unknown@example.invalid'},null,ctx);
 assert.equal(existing.status,200);assert.deepEqual(existing.data,unknown.data);
 await Promise.all(tasks);assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['test-admin@example.invalid']);
 assert.equal(link().origin,ORIGIN);
 const token=link().searchParams.get('token_hash');const row=env.DB.sqlite.prepare('SELECT * FROM auth_tokens').get();
 assert.equal(row.id,await sha256(token));assert.notEqual(row.id,token);assert.equal(row.used_at,null);
 assert.ok(row.expires_at-Math.floor(Date.now()/1000)<=3600);
 await worker.fetch(new Request(link().href),env);assert.equal(env.DB.sqlite.prepare('SELECT used_at FROM auth_tokens').get().used_at,null,'GET/Linkscanner verbraucht Link nicht');
});

test('Reset-Link erlaubt erst nach Passwortänderung Zugriff und meldet andere Geräte ab',async t=>{
 const {sent,call,link,env}=await fixture(t);
 const old=(await call('/api/auth/login',{email:'test-admin@example.invalid',password:PW})).cookie;
 await call('/api/auth/recover',{email:'test-admin@example.invalid'});
 const first=link();
 await call('/api/auth/recover',{email:'test-admin@example.invalid'});const second=link();
 const params={token:first.searchParams.get('token_hash'),type:'recovery'};
 const verified=await call('/api/auth/verify',params);
 assert.equal(verified.status,200);assert.equal((await call('/api/data',undefined,verified.cookie)).status,403);
 assert.equal((await call('/api/admin',{action:'accounts'},verified.cookie)).status,403);
 assert.equal((await call('/api/session',undefined,verified.cookie)).data.passwordRequired,true);
 assert.equal((await call('/api/auth/verify',params)).status,400);
 const changed=await call('/api/auth/password',{password:'Neues-Passwort-2026!'},verified.cookie);assert.equal(changed.status,200);
 assert.equal((await call('/api/data',undefined,verified.cookie)).status,200);
 assert.equal((await call('/api/data',undefined,old)).status,401);
 assert.equal((await call('/api/auth/login',{email:'test-admin@example.invalid',password:PW})).status,401);
 assert.equal((await call('/api/auth/login',{email:'test-admin@example.invalid',password:'Neues-Passwort-2026!'})).status,200);
 assert.equal((await call('/api/auth/verify',{token:second.searchParams.get('token_hash'),type:'recovery'})).status,400,'weitere Links widerrufen');
 assert.equal(sent.length,2);assert.equal(env.DB.sqlite.prepare('SELECT count(*) n FROM auth_tokens').get().n,0);
});

test('Reset-Links scheitern nach Ablauf, bei Sperre und bei gleichzeitiger zweiter Einlösung',async t=>{
 const {env,call,link}=await fixture(t);
 await call('/api/auth/recover',{email:'test-admin@example.invalid'});let token=link().searchParams.get('token_hash');
 env.DB.sqlite.prepare('UPDATE auth_tokens SET expires_at=1').run();
 assert.equal((await call('/api/auth/verify',{token,type:'recovery'})).status,400);
 await call('/api/auth/recover',{email:'test-admin@example.invalid'});token=link().searchParams.get('token_hash');
 env.DB.sqlite.prepare('UPDATE profiles SET active=0').run();
 assert.equal((await call('/api/auth/verify',{token,type:'recovery'})).status,400);
 env.DB.sqlite.prepare('UPDATE profiles SET active=1').run();
 const results=await Promise.all([call('/api/auth/verify',{token,type:'recovery'}),call('/api/auth/verify',{token,type:'recovery'})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);
});

test('Fehlende Mailkonfiguration täuscht keinen Versand vor; externe Origins werden abgewiesen',async t=>{
 const {call,sent}=await fixture(t,false);
 assert.equal((await call('/api/auth/recover',{email:'test-admin@example.invalid'})).status,503);
 assert.equal((await call('/api/auth/recover',{email:'unknown@example.invalid'})).status,503);
 assert.equal(sent.length,0);
 assert.equal((await call('/api/auth/recover',{email:'test-admin@example.invalid'},null,null,{Origin:'https://evil.test'})).status,403);
});

test('Empfänger wird nur aus aktivem Konto ermittelt; Begrenzung schützt vor E-Mail-Spam',async t=>{
 const {call,sent}=await fixture(t);
 for(let i=0;i<5;i++)assert.equal((await call('/api/auth/recover',{email:'test-admin@example.invalid',to:'attacker@example.invalid'})).status,200);
 assert.equal((await call('/api/auth/recover',{email:'test-admin@example.invalid'})).status,429);
 assert.equal(sent.length,5);assert.ok(sent.every(m=>m.to[0]==='test-admin@example.invalid'));
});

test('Versandfehler geben keine Kontoinformation preis und protokollieren keine Links',async t=>{
 const {call}=await fixture(t);const logs=[];
 t.mock.method(globalThis,'fetch',async()=>new Response('provider details',{status:500}));
 t.mock.method(console,'error',(...args)=>logs.push(args.join(' ')));
 const known=await call('/api/auth/recover',{email:'test-admin@example.invalid'});const unknown=await call('/api/auth/recover',{email:'unknown@example.invalid'});
 assert.equal(known.status,unknown.status);assert.deepEqual(known.data,unknown.data);
 assert.equal(logs.length,1);assert.ok(!logs[0].includes('example.invalid'));assert.ok(!logs[0].includes('token_hash'));
});

test('Absender und Link-Origin sind Betreiberkonfiguration; fremde/unsichere Linkziele sind ungültig',()=>{
 const e={RESEND_API_KEY:'test',MAIL_FROM:'test@example.invalid',APP_ORIGIN:ORIGIN};
 assert.equal(mailConfig(e).origin,ORIGIN);
 for(const APP_ORIGIN of ['http://app.test','https://user:pw@app.test','https://app.test/other','https://app.test/?evil=1'])assert.equal(mailConfig({...e,APP_ORIGIN}),null);
 assert.equal(mailConfig({...e,MAIL_FROM:'test@example.invalid\r\nBcc: bad@example.invalid'}),null);
});

test('Erster persönlicher Admin benötigt Betreiber-Secret und E-Mail; bestehende Admins werden nicht ersetzt',async t=>{
 const {env,call,link,sent}=await fixture(t);
 Object.assign(env,{INITIAL_ADMIN_SECRET:'test-initial-secret-at-least-32-characters',INITIAL_ADMIN_EMAIL:'first-admin@example.invalid'});
 assert.equal((await call('/api/admin/initialize',{secret:'wrong'})).status,403);
 assert.equal((await call('/api/admin/initialize',{secret:env.INITIAL_ADMIN_SECRET})).status,409);
 env.DB.sqlite.exec('DELETE FROM users');
 assert.equal((await call('/api/admin/initialize',{secret:env.INITIAL_ADMIN_SECRET})).status,200);
 assert.deepEqual(sent.at(-1).to,['first-admin@example.invalid']);
 assert.equal((await call('/api/auth/login',{email:'admin',password:'admin'})).status,401);
 const verified=await call('/api/auth/verify',{token:link().searchParams.get('token_hash'),type:'recovery'});
 assert.equal((await call('/api/data',undefined,verified.cookie)).status,403);
 assert.equal((await call('/api/auth/password',{password:PW},verified.cookie)).status,200);
 const login=await call('/api/auth/login',{email:'first-admin@example.invalid',password:PW});
 assert.equal(login.status,200);assert.equal((await call('/api/session',undefined,login.cookie)).data.profile.role,'admin');
 assert.equal((await call('/api/admin/initialize',{secret:env.INITIAL_ADMIN_SECRET})).status,409);
});

test('Migration 3 erhält bestehende Konten, Passworthashes und angemeldete Sitzungen',async t=>{
 const {env,call}=await fixture(t);
 env.DB.sqlite.exec('DROP TRIGGER auth_token_once; DROP TABLE admin_initialization; ALTER TABLE sessions DROP COLUMN purpose; DELETE FROM schema_migrations WHERE version=3;');
 const raw='test-existing-session';
 env.DB.sqlite.prepare('INSERT INTO sessions(id,user_id,expires_at) VALUES (?,?,?)').run(await sha256(raw),'test-user',Math.floor(Date.now()/1000)+1000);
 const before=env.DB.sqlite.prepare('SELECT * FROM users').get();
 resetSchemaCache();await ensureSchema(env.DB);
 assert.deepEqual(env.DB.sqlite.prepare('SELECT * FROM users').get(),before);
 assert.equal(env.DB.sqlite.prepare('SELECT purpose FROM sessions').get().purpose,'full');
 assert.equal((await call('/api/data',undefined,'__Host-rmdsc='+raw)).status,200);
 assert.equal((await call('/api/auth/login',{email:'test-admin@example.invalid',password:PW})).status,200);
});
