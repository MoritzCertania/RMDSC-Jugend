import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.ts";
import {createD1} from "./d1.mjs";
import {hashPassword,sha256} from "../worker/auth.ts";

const origin="https://app.test";
const password="Aa1!"+crypto.randomUUID();
const db=createD1();
const env={DB:db,ASSETS:{fetch:async()=>new Response("asset")}};

async function call(path,body,cookie,overrides={}) {
  const headers={Origin:origin,...overrides};
  if(body!==undefined)headers["Content-Type"]="application/json";
  if(cookie)headers.Cookie=cookie;
  const r=await worker.fetch(new Request(origin+path,{
    method:body===undefined?"GET":"POST",headers,
    body:body===undefined?undefined:JSON.stringify(body),
  }),env);
  return {status:r.status,data:await r.json(),cookie:r.headers.get("set-cookie")?.split(";")[0]};
}
const manage=(cookie,action,params={})=>call("/api/admin",{action,...params},cookie);
const signup=(token,email,extra={})=>call("/api/auth/group-signup",{token,name:"Test Person",email,password,...extra});
const getToken=link=>new URLSearchParams(new URL(link).hash.slice(1)).get("vereinslink");
const login=(email)=>call("/api/auth/login",{email,password});

test("persistent group invite: two new accounts, restricted sessions, disable link and revoke exactly one account",async()=>{
  await call("/api/health");
  const pwHash=await hashPassword(password);
  await db.prepare("INSERT INTO users(id,email,pw_hash) VALUES ('admin','owner@example.invalid',?1), ('youth','staff@example.invalid',?1)").bind(pwHash).run();
  await db.prepare("INSERT INTO profiles(id,role) VALUES ('admin','admin'), ('youth','youth')").run();
  const admin=(await login("owner@example.invalid")).cookie;
  const youth=(await login("staff@example.invalid")).cookie;
  const existing=await call("/api/person",{payload:{kind:"guardian",name:"Test Bestand",email:"existing@example.invalid"}},admin);
  assert.equal(existing.status,200);
  const groups=(await call("/api/data",undefined,admin)).data.groups;
  const child=await call("/api/person",{payload:{kind:"child",name:"Test Kind",group_id:groups[0].id},related_ids:[existing.data.id]},admin);
  assert.equal(child.status,200);
  const unchangedTables=["boats","assignments","events","guardians","groups","parts","media","settings"];
  const baseline=Object.fromEntries(unchangedTables.map(t=>[t,db.sqlite.prepare("SELECT * FROM "+t+" ORDER BY 1").all()]));
  const existingPersonBefore=db.sqlite.prepare("SELECT * FROM people WHERE id=?").get(existing.data.id);
  const oldAdminBefore=db.sqlite.prepare("SELECT * FROM users WHERE id='admin'").get();
  assert.equal((await manage(undefined,"group_invite_create",{label:"Fehlt"})).status,401);
  assert.equal((await manage(youth,"group_invite_create",{label:"Verweigert"})).status,403);
  const link=await manage(admin,"group_invite_create",{label:"WhatsApp Jugend"});
  assert.equal(link.status,200);
  assert.equal(new URL(link.data.link).origin,origin);
  const token=getToken(link.data.link);
  assert.match(token,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(db.sqlite.prepare("SELECT token_hash FROM group_invites WHERE id=?").get(link.data.id).token_hash,await sha256(token));
  assert.equal((await signup(token,"existing@example.invalid")).status,409,"no hijack of reserved roster email");
  assert.equal((await signup(token,"OWNER@EXAMPLE.INVALID")).status,409,"no hijack of existing login");
  assert.equal((await signup("bad","nope@example.invalid")).status,410);
  assert.equal((await call("/api/auth/group-signup",{token,name:"Fremd",email:"origin@example.invalid",password},undefined,{Origin:"https://elsewhere.test"})).status,403);
  const [a,b]=await Promise.all([
    signup(token," FIRST@EXAMPLE.INVALID ",{name:"Test Erste",role:"admin",child_id:child.data.id,person_id:existing.data.id}),
    signup(token,"second@example.invalid",{name:"Test Zweite"}),
  ]);
  assert.equal(a.status,201,JSON.stringify(a.data));assert.equal(b.status,201,JSON.stringify(b.data));
  const signedIn=(await call("/api/session",undefined,a.cookie)).data;
  assert.equal(signedIn.profile.role,"parent");
  assert.notEqual(signedIn.profile.person_id,existing.data.id);
  const visible=(await call("/api/data",undefined,a.cookie)).data;
  assert.deepEqual(visible.people.map(p=>p.name),["Test Erste"]);
  assert.deepEqual(visible.guardians,[]);
  assert.deepEqual(visible.events,[]);
  assert.deepEqual(visible.boats,[]);
  assert.equal((await manage(a.cookie,"group_invite_list")).status,403);
  assert.equal((await signup(token,"first@example.invalid")).status,409);
  assert.equal((await login("FIRST@example.invalid")).status,200);

  const [same1,same2]=await Promise.all([signup(token,"duplicate@example.invalid"),signup(token,"duplicate@example.invalid")]);
  assert.deepEqual([same1.status,same2.status].sort(),[201,409],"concurrent duplicate can only create one account");
  const before=await manage(admin,"group_invite_list");
  assert.equal(before.data.links[0].signups.length,3);
  assert.equal(JSON.stringify(before.data).includes(token),false);
  assert.equal((await manage(admin,"group_invite_disable",{id:link.data.id})).status,200);
  assert.equal((await signup(token,"third@example.invalid")).status,410);
  const old=await manage(admin,"group_invite_list");
  assert.equal(old.data.links[0].signups.length,3);
  assert.ok(old.data.links[0].disabled_at);
  assert.equal((await call("/api/data",undefined,b.cookie)).status,200,"closing signup doesn't suspend existing users");

  const first=old.data.links[0].signups.find(x=>x.email==="first@example.invalid");
  assert.equal((await manage(admin,"group_invite_suspend",{id:first.id})).status,200);
  assert.equal((await call("/api/data",undefined,a.cookie)).status,401);
  assert.equal((await call("/api/data",undefined,b.cookie)).status,200);
  assert.equal((await manage(admin,"group_invite_list")).data.links[0].signups.find(x=>x.id===first.id).active,false);
  assert.equal((await manage(admin,"delete",{id:first.user_id})).status,200);
  const deleted=(await manage(admin,"group_invite_list")).data.links[0].signups.find(x=>x.id===first.id);
  assert.equal(deleted.user_id,null);
  assert.equal(deleted.email,null);
  assert.equal((await signup(token,"third@example.invalid")).status,410);
  assert.equal(db.sqlite.prepare("SELECT 1 FROM users WHERE email='third@example.invalid'").get(),undefined);
  assert.deepEqual(Object.fromEntries(unchangedTables.map(t=>[t,db.sqlite.prepare("SELECT * FROM "+t+" ORDER BY 1").all()])),baseline);
  assert.deepEqual(db.sqlite.prepare("SELECT * FROM people WHERE id=?").get(existing.data.id),existingPersonBefore);
  assert.deepEqual(db.sqlite.prepare("SELECT * FROM users WHERE id='admin'").get(),oldAdminBefore);

  // The original invitation still works and remains single use.
  const personal=await manage(admin,"invite",{person_id:existing.data.id,role:"parent"});
  assert.equal(personal.status,200);
  const personalToken=new URL(personal.data.link).searchParams.get("token_hash");
  const claim=await call("/api/auth/verify",{type:"invite",token:personalToken});
  assert.equal(claim.status,200);
  assert.equal((await call("/api/auth/verify",{type:"invite",token:personalToken})).status,400);
  assert.equal((await call("/api/auth/password",{password},claim.cookie)).status,200);
});
