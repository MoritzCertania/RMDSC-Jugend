import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.ts';
import {createD1} from './d1.mjs';
import {ensureSchema,resetSchemaCache} from '../worker/schema.ts';
import {hashPassword,randomToken,sha256} from '../worker/auth.ts';
const ORIGIN='https://app.test',PW='TEST-Passwort-2026!',REDIRECT='https://chatgpt-client.test/callback';
async function fixture(t){
 const env={DB:createD1(),ASSETS:{fetch:async()=>new Response('app')}};resetSchemaCache();await ensureSchema(env.DB);
 await env.DB.prepare("INSERT INTO users(id,email,pw_hash) VALUES ('test-admin','admin@example.invalid',?1)").bind(await hashPassword(PW)).run();
 await env.DB.prepare("INSERT INTO profiles(id,role,active) VALUES ('test-admin','admin',1)").run();
 t.after(()=>{env.DB.sqlite.close();resetSchemaCache()});
 async function call(path,body,options={}){const {cookie,bearer,form,method,origin=ORIGIN}=options;const r=await worker.fetch(new Request(ORIGIN+path,{method:method||(body===undefined?'GET':'POST'),headers:{...(origin?{Origin:origin}:{}),...(body===undefined?{}:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}),...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:body===undefined?undefined:form?new URLSearchParams(body).toString():JSON.stringify(body)}),env);const type=r.headers.get('Content-Type')||'';return {status:r.status,data:type.includes('json')?await r.json():await r.text(),headers:r.headers,cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 const good=async p=>{const r=await p;assert.ok(r.status<300,JSON.stringify(r.data));return r};
 const cookie=(await good(call('/api/auth/login',{email:'admin@example.invalid',password:PW}))).cookie;
 const client=(await good(call('/oauth/register',{client_name:'TEST ChatGPT',redirect_uris:[REDIRECT],token_endpoint_auth_method:'none'},{origin:null}))).data.client_id;
 const challenge=async v=>{const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v));return Buffer.from(hash).toString('base64url')};
 async function authorize(session=cookie,scope='rmdsc:read rmdsc:write'){
   const verifier=randomToken(),q=new URLSearchParams({client_id:client,redirect_uri:REDIRECT,response_type:'code',code_challenge_method:'S256',code_challenge:await challenge(verifier),state:'TEST-state',scope,resource:ORIGIN+'/mcp'});
   const page=await good(call('/oauth/authorize?'+q,undefined,{cookie:session}));const request_id=/name="request_id" value="([^"]+)"/.exec(page.data)[1];
   const consent=await call('/oauth/authorize',{request_id,decision:'allow',write:'1'},{form:true,cookie:[session,page.cookie].filter(Boolean).join('; ')});
   assert.equal(consent.status,303);const url=new URL(consent.headers.get('location'));assert.equal(url.searchParams.get('state'),'TEST-state');
   return {verifier,code:url.searchParams.get('code'),page,request_id};
 }
 async function token(a,extra={}){return call('/oauth/token',{client_id:client,grant_type:'authorization_code',redirect_uri:REDIRECT,code:a.code,code_verifier:a.verifier,resource:ORIGIN+'/mcp',...extra},{form:true,origin:null})}
 async function connect(session=cookie,scope){return (await good(token(await authorize(session,scope)))).data}
 async function mcp(bearer,method,params={}){return call('/mcp',{jsonrpc:'2.0',id:1,method,params},{bearer,origin:null})}
 async function tool(bearer,name,args={}){const r=await good(mcp(bearer,'tools/call',{name,arguments:args}));return r.data.result}
 return {env,call,good,cookie,client,authorize,token,connect,mcp,tool,challenge};
}
test('OAuth: registrierte Redirects, PKCE, CSRF, Einmal-Code und private Tokens',async t=>{
 const f=await fixture(t);const {call,authorize,token,client,cookie,env}=f;
 assert.equal((await call('/oauth/register',{redirect_uris:['http://evil.test/callback']})).status,400);
 assert.equal((await call('/oauth/authorize?'+new URLSearchParams({client_id:client,redirect_uri:'https://evil.test',response_type:'code',code_challenge_method:'S256',code_challenge:'a'.repeat(43)}))).status,400);
 const a=await authorize();
 assert.equal((await token(a,{code_verifier:'x'.repeat(43)})).status,400);
 assert.equal((await token(a,{redirect_uri:'https://evil.test'})).status,400);
 assert.equal((await call('/oauth/authorize',{request_id:a.request_id,decision:'allow'},{form:true,cookie,origin:'https://evil.test'})).status,403);
 assert.equal(a.page.headers.get('referrer-policy'),'same-origin');assert.match(a.page.headers.get('content-security-policy'),/https:\/\/chatgpt-client\.test/);
 assert.equal((await call('/oauth/authorize',{request_id:a.request_id,decision:'allow'},{form:true,cookie,origin:'null'})).status,403);
 const result=await token(a);assert.equal(result.status,200);assert.equal((await token(a)).status,400);
 const row=env.DB.sqlite.prepare('SELECT * FROM oauth_access').get();assert.equal(row.id,await sha256(result.data.access_token));assert.notEqual(row.id,result.data.access_token);assert.equal(row.resource,ORIGIN+'/mcp');
 assert.ok(!a.page.data.includes(PW));assert.match(a.page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const noAuth=await call('/mcp',{jsonrpc:'2.0',id:1,method:'tools/list'},{origin:null});assert.equal(noAuth.status,401);assert.match(noAuth.headers.get('www-authenticate'),/oauth-protected-resource/);
 const scoped=await f.connect(cookie,'rmdsc:read');const tools=(await f.mcp(scoped.access_token,'tools/list')).data.result.tools;assert.ok(tools.length>=8);assert.ok(tools.every(x=>x.annotations.readOnlyHint));assert.equal((await f.tool(scoped.access_token,'create_repair_order',{boat:'Opti 1',title:'FORBIDDEN'})).isError,true);
});
test('MCP: echte Reparatur, ILCA, Mitgliederprofil, Mehrdeutigkeit und Rollen',async t=>{
 const f=await fixture(t),auth=await f.connect(),bearer=auth.access_token;
 const init=await f.mcp(bearer,'initialize',{protocolVersion:'2025-06-18'});assert.equal(init.data.result.protocolVersion,'2025-06-18');
 const id=result=>JSON.parse(result.content[0].text).id;
 const boat=id(await f.tool(bearer,'create_boat',{name:'TEST ILCA',type:'ILCA',sail_number:'GER 012345'}));
 const repair=id(await f.tool(bearer,'create_repair_order',{boat:'GER012345',title:'TEST Ruder reparieren',note:'TEST Notiz'}));
 assert.ok(repair);assert.equal(id(await f.tool(bearer,'create_repair_order',{boat:'GER 012345',title:'TEST Ruder reparieren',note:'TEST Notiz'})),repair);
 const rows=JSON.parse((await f.tool(bearer,'search_boats',{query:'ilca'})).content[0].text);assert.ok(rows.some(x=>x.id===boat));
 await f.tool(bearer,'update_repair_order',{id:repair,done:true});assert.equal(f.env.DB.sqlite.prepare('SELECT done FROM workshop WHERE id=?').get(repair).done,1);
 const p=id(await f.tool(bearer,'save_person',{first_name:'TEST',last_name:'Mitglied',kind:'member',email:'member@example.invalid'}));assert.ok(p);
 assert.equal((await f.tool(bearer,'save_person',{first_name:'TEST',last_name:'',kind:'member'})).isError,true);
 await f.tool(bearer,'create_boat',{name:'TEST Gleich',type:'Opti'});await f.tool(bearer,'create_boat',{name:'TEST Gleich',type:'Opti'});
 assert.equal((await f.tool(bearer,'create_repair_order',{boat:'TEST Gleich',title:'FORBIDDEN'})).isError,true);
 const shopping=id(await f.tool(bearer,'add_shopping_item',{boat:'GER012345',title:'TEST Neue Schot',quantity:'2 Stück'}));
 await f.tool(bearer,'set_shopping_status',{id:shopping,status:'ordered'});await f.tool(bearer,'set_shopping_status',{id:shopping,status:'delivered'});
 const items=JSON.parse((await f.tool(bearer,'list_shopping_items',{status:'delivered'})).content[0].text);assert.equal(items[0].boat_id,boat);assert.equal(items[0].id,shopping);
 assert.equal((await f.tool(bearer,'update_repair_order',{id:repair,done:'false'})).isError,true);
 const profile=JSON.parse((await f.tool(bearer,'my_profile')).content[0].text);assert.equal(profile.role,'admin');assert.equal(profile.person.kind,'member');
 const accounts=JSON.parse((await f.tool(bearer,'list_accounts')).content[0].text);assert.ok(accounts.accounts.some(a=>a.id==='test-admin'));
 assert.equal((await f.tool(bearer,'set_account_role',{id:'test-admin',role:'youth',active:true})).isError,true);
});
test('MCP: Eltern melden nur eigene Kinder an; Gruppen und Kontosperren wirken',async t=>{
 const f=await fixture(t),api=async(path,body)=>f.good(f.call(path,body,{cookie:f.cookie}));
 const data=(await api('/api/data')).data,a=data.groups.find(x=>x.name==='Opti A').id,b=data.groups.find(x=>x.name==='Opti B').id;
 const person=async payload=>(await api('/api/person',{payload})).data.id;
 const ka=await person({first_name:'TEST',last_name:'Kind A',kind:'child',group_id:a}),kb=await person({first_name:'TEST',last_name:'Kind B',kind:'child',group_id:b});
 const pa=await person({first_name:'TEST',last_name:'Eltern A',kind:'guardian',email:'parent@example.invalid'});
 await api('/api/person',{payload:{id:pa,first_name:'TEST',last_name:'Eltern A',kind:'guardian',email:'parent@example.invalid'},related_ids:[ka]});
 const trainer=(await api('/api/person',{payload:{first_name:'TEST',last_name:'Trainer',kind:'trainer'},group_ids:[a]})).data.id;
 const event=(await api('/api/write',{table:'events',row:{title:'TEST Training',kind:'training',group_id:a,trainer_id:trainer,starts_at:new Date(Date.now()+86400000).toISOString(),ends_at:new Date(Date.now()+90000000).toISOString()}})).data.id;
 const invite=(await api('/api/admin',{action:'invite',person_id:pa,role:'parent'})).data;
 const u=new URL(invite.link),verified=await f.good(f.call('/api/auth/verify',{token:u.searchParams.get('token_hash'),type:'invite'}));
 await f.good(f.call('/api/auth/password',{password:PW},{cookie:verified.cookie}));const auth=await f.connect(verified.cookie);
 const registered=await f.tool(auth.access_token,'register_child_for_training',{event,child:ka});assert.ok(!registered.isError);assert.equal(f.env.DB.sqlite.prepare('SELECT count(*) n FROM training_registrations').get().n,1);
 assert.equal((await f.tool(auth.access_token,'register_child_for_training',{event,child:kb})).isError,true);
 assert.equal((await f.tool(auth.access_token,'create_repair_order',{boat:'Opti 1',title:'FORBIDDEN'})).isError,true);
 assert.equal((await f.tool(auth.access_token,'list_accounts')).isError,true);
 const shopping=await f.tool(auth.access_token,'add_shopping_item',{title:'TEST Elternbedarf'});assert.ok(!shopping.isError);
 const shoppingId=JSON.parse(shopping.content[0].text).id;assert.equal((await f.tool(auth.access_token,'set_shopping_status',{id:shoppingId,status:'ordered'})).isError,true);
 const people=JSON.parse((await f.tool(auth.access_token,'list_people')).content[0].text);assert.ok(!people.some(p=>p.id===kb));
 const parentAccount=(await api('/api/admin',{action:'accounts'})).data.accounts.find(x=>x.person_id===pa);
 await api('/api/admin',{action:'update',id:parentAccount.id,role:'parent',active:false});
 assert.equal((await f.mcp(auth.access_token,'tools/list')).status,401);
});
test('OAuth: Refresh-Rotation, Widerruf und Passwortwechsel entziehen Chat-Zugriff',async t=>{
 const f=await fixture(t),auth=await f.connect();
 const refresh=async token=>f.call('/oauth/token',{grant_type:'refresh_token',client_id:f.client,refresh_token:token},{form:true,origin:null});
 const next=await refresh(auth.refresh_token);assert.equal(next.status,200);assert.equal((await refresh(auth.refresh_token)).status,400);assert.equal((await f.mcp(auth.access_token,'tools/list')).status,401);
 await f.call('/oauth/revoke',{client_id:f.client,token:next.data.refresh_token},{form:true,origin:null});assert.equal((await f.mcp(next.data.access_token,'tools/list')).status,401);
 const another=await f.connect();const list=await f.call('/api/chat/connections',undefined,{cookie:f.cookie});assert.equal(list.data.connections.length,1);
 await f.call('/api/chat/connections',{grant_id:list.data.connections[0].grant_id},{cookie:f.cookie});assert.equal((await f.mcp(another.access_token,'tools/list')).status,401);
 const changed=await f.connect();await f.good(f.call('/api/auth/password',{password:'TEST-Neues-Passwort-2026!'},{cookie:f.cookie}));assert.equal((await f.mcp(changed.access_token,'tools/list')).status,401);
});
test('OAuth-Anmeldeformular: verständlicher Fehler, sicherer Neuversuch und kein Passwort im HTML',async t=>{
 const f=await fixture(t),verifier=randomToken(),q=new URLSearchParams({client_id:f.client,redirect_uri:REDIRECT,response_type:'code',code_challenge_method:'S256',code_challenge:await f.challenge(verifier),resource:ORIGIN+'/mcp'});
 const page=await f.call('/oauth/authorize?'+q),request_id=/name="request_id" value="([^"]+)"/.exec(page.data)[1];
 const failed=await f.call('/oauth/authorize',{request_id,decision:'allow',write:'1',email:'admin@example.invalid',password:'TEST-Falsch-2026!'},{form:true,cookie:page.cookie});
 assert.equal(failed.status,400);assert.match(failed.headers.get('content-type'),/text\/html/);assert.match(failed.data,/Erneut versuchen/);assert.ok(!failed.data.includes('TEST-Falsch-2026!'));
 const retry=/href="([^"]+)"/.exec(failed.data)[1].replaceAll('&amp;','&');assert.ok(retry.startsWith('/oauth/authorize?'));
 const second=await f.call(retry),nextId=/name="request_id" value="([^"]+)"/.exec(second.data)[1];
 const allowed=await f.call('/oauth/authorize',{request_id:nextId,decision:'allow',write:'1',email:'admin@example.invalid',password:PW},{form:true,cookie:second.cookie});
 assert.equal(allowed.status,303);assert.equal(new URL(allowed.headers.get('location')).origin,new URL(REDIRECT).origin);
});
