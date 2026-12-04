// Ende-zu-Ende-Tests des Workers gegen eine D1-Nachbildung (node:sqlite).
// Gleiche Szenarien wie die frueheren Postgres-RLS-Tests, jetzt ueber die API:
// Anmeldung, Einladungslinks, Rechte, Pruefungen und Fotos.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.ts";
import { createD1 } from "./d1.mjs";
import {hashPassword} from "../worker/auth.ts";

const ORIGIN = "https://app.test";
const PW = "Sicher-Test-2026!";
const env = {
  DB: createD1(),
  ASSETS: { fetch: async () => new Response("asset") },
};

async function call(path, { method, body, cookie, origin = ORIGIN, raw, type } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  if (raw) headers["Content-Type"] = type;
  else if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await worker.fetch(
    new Request(ORIGIN + path, {
      method: method || (body !== undefined || raw ? "POST" : "GET"),
      headers,
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    }),
    env,
  );
  const setCookie = res.headers.get("Set-Cookie");
  const isJson = (res.headers.get("Content-Type") || "").includes("json");
  return {
    status: res.status,
    data: isJson ? await res.json() : new Uint8Array(await res.arrayBuffer()),
    cookie: setCookie ? setCookie.split(";")[0] : undefined,
  };
}
const ok = async (p) => {
  const r = await p;
  assert.ok(r.status < 300, `${r.status} ${JSON.stringify(r.data)}`);
  return r;
};
// Einladungslink einloesen, Passwort setzen, neu anmelden.
async function activate(link, email) {
  const u = new URL(link);
  assert.equal(u.searchParams.get("konto"), "1");
  const v = await ok(
    call("/api/auth/verify", {
      body: { token: u.searchParams.get("token_hash"), type: u.searchParams.get("type") },
    }),
  );
  await ok(call("/api/auth/password", { body: { password: PW }, cookie: v.cookie }));
  return (await ok(call("/api/auth/login", { body: { email, password: PW } }))).cookie;
}
const data = async (cookie) => (await ok(call("/api/data", { cookie }))).data;
const dayOffset = (n) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

test("Cloudflare-Worker: Anmeldung, Rollen, Familien, Optis, Termine und Fotos", async (t) => {
  assert.equal((await call("/api/auth/login", { body: { email: "admin", password: "admin" } })).status, 401);
  assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM users").get().n,0,"kein automatisches Standardkonto");
  await env.DB.prepare("INSERT INTO users(id,email,pw_hash) VALUES ('test-admin','admin@example.invalid',?1)").bind(await hashPassword(PW)).run();
  await env.DB.prepare("INSERT INTO profiles(id,role,active) VALUES ('test-admin','admin',1)").run();
  const admin = (await ok(call("/api/auth/login", { body: { email: "admin@example.invalid", password: PW } }))).cookie;
  assert.equal((await ok(call("/api/session", { cookie: admin }))).data.profile.role, "admin");
  const seed = await data(admin);
  const group = (n) => seed.groups.find((g) => g.name === n).id;
  const [a, b] = [group("Opti A"), group("Opti B")];
  const boats = [...seed.boats].sort((x, y) => x.number - y.number);
  const [boat1, boat2] = [boats[0].id, boats[1].id];

  const person = async (payload, related = [], groups = []) =>
    (await ok(call("/api/person", { cookie: admin, body: { payload, related_ids: related, group_ids: groups } }))).data.id;
  const kidA = await person({ name: "TEST Kind A", kind: "child", group_id: a });
  const kidB = await person({ name: "TEST Kind B", kind: "child", group_id: b });
  const parentA = await person({ name: "TEST Eltern A", kind: "guardian", email: "eltern-a@example.invalid" }, [kidA]);
  const parentB = await person({ name: "TEST Eltern B", kind: "guardian", email: "eltern-b@example.invalid" }, [kidB]);
  const trainerA = await person({ name: "TEST Trainer A", kind: "trainer", email: "trainer-a@example.invalid" }, [], [a]);
  const trainerB = await person({ name: "TEST Trainer B", kind: "trainer", email: "trainer-b@example.invalid" }, [], [b]);
  const leitung = await person({ name: "TEST Jugendleitung", kind: "guardian", email: "leitung@example.invalid" });

  const invite = async (person_id, role, email) => {
    const r = await ok(call("/api/admin", { cookie: admin, body: { action: "invite", person_id, role } }));
    return activate(r.data.link, email);
  };
  const pa = await invite(parentA, "parent", "eltern-a@example.invalid");
  let pb = await invite(parentB, "parent", "eltern-b@example.invalid");
  const ta = await invite(trainerA, "trainer", "trainer-a@example.invalid");
  await invite(trainerB, "trainer", "trainer-b@example.invalid");
  const youth = await invite(leitung, "youth", "leitung@example.invalid");

  const write = (cookie, table, row) => call("/api/write", { cookie, body: { table, row } });
  await ok(write(admin, "assignments", { boat_id: boat1, child_id: kidA, starts_on: dayOffset(-1), ends_on: dayOffset(100) }));
  await ok(write(admin, "assignments", { boat_id: boat2, child_id: kidB, starts_on: dayOffset(-1), ends_on: dayOffset(100) }));
  const start = new Date(Date.now() + 86400e3).toISOString();
  const end = new Date(Date.now() + 86400e3 + 7200e3).toISOString();
  const eventA = (await ok(write(admin, "events", { title: "TEST Training A", starts_at: start, ends_at: end, kind: "training", group_id: a, trainer_id: trainerA }))).data.id;
  const eventB = (await ok(write(admin, "events", { title: "TEST Training B", starts_at: start, ends_at: end, kind: "training", group_id: b, trainer_id: trainerB }))).data.id;

  await t.test("13 Optis, neun Teile je Boot, nur eigenes Admin-Mitglied und keine Termine im Seed", () => {
    assert.equal(seed.boats.length, 13);
    assert.equal(seed.parts.length, 117);
    assert.equal(seed.people.length, 1);
    assert.equal(seed.people[0].kind,"member");
    assert.equal(seed.people[0].email,"admin@example.invalid");
    assert.equal(seed.boat_types.length,2);
    assert.equal(seed.events.length, 0);
    assert.equal("winter_teams" in seed, false);
    assert.ok(seed.boats.every(b => !("winter_steps" in b)));
  });

  await t.test("Ohne Anmeldung oder von fremder Seite gibt es nichts", async () => {
    assert.equal((await call("/api/data")).status, 401);
    assert.equal((await call("/api/write", { cookie: admin, origin: "https://evil.test", body: { table: "boats", row: {} } })).status, 403);
    assert.equal((await call("/api/write", { cookie: admin, origin: null, body: { table: "boats", row: {} } })).status, 403);
    assert.equal((await call("/api/auth/login", { body: { email: "eltern-a@example.invalid", password: "falsch" } })).status, 401);
  });

  await t.test("Eltern sehen ausschließlich eigene Familie, eigenen Opti und zuständigen Trainer", async () => {
    const d = await data(pa);
    assert.deepEqual(new Set(d.people.map((p) => p.id)), new Set([kidA, parentA, trainerA]));
    assert.equal(d.boats.length, 1);
    assert.equal(d.events.length, 1);
    assert.equal(d.guardians.length, 1);
    assert.equal("winter_teams" in d, false);
    assert.equal((await call("/api/person", { cookie: pa, body: { payload: { id: parentB, kind: "guardian", name: "FORBIDDEN" } } })).status, 403);
    assert.equal((await write(pa, "boats", { number: 99, name: "FORBIDDEN", season: 2026, location: "" })).status, 403);
  });

  await t.test("Andere Familie bleibt unsichtbar", async () => {
    const d = await data(pb);
    assert.equal(d.people.some((p) => p.id === kidA), false);
    assert.equal(d.assignments.some((x) => x.boat_id === boat1), false);
  });

  await t.test("Trainer sehen nur ihre Gruppe und bearbeiten nur eigene Termine", async () => {
    const d = await data(ta);
    assert.equal(d.people.length, 3);
    assert.equal(d.events.length, 1);
    assert.equal((await write(ta, "events", { id: eventB, title: "FORBIDDEN" })).status, 403);
    await ok(write(ta, "events", { id: eventA, title: "TEST bearbeitet" }));
    assert.equal(
      (await write(ta, "events", { title: "FORBIDDEN", starts_at: start, ends_at: end, kind: "training", group_id: b, trainer_id: trainerB })).status,
      403,
    );
    assert.equal((await write(ta, "boats", { id: boat1, name: "FORBIDDEN" })).status, 403);
  });

  await t.test("Jugendleitung prüft Opti; Schaden erzeugt genau eine offene Werkstattarbeit", async () => {
    let d = await data(youth);
    assert.equal(d.boats.length, 13);
    const part = d.parts.find((p) => p.boat_id === boat1 && p.name === "Segel");
    await ok(write(youth, "parts", { id: part.id, condition: "repair", note: "TEST Naht" }));
    await ok(write(youth, "parts", { id: part.id, condition: "repair", note: "TEST neue Notiz" }));
    d = await data(youth);
    let open = d.workshop.filter((w) => w.part_id === part.id && !w.done);
    assert.equal(open.length, 1);
    assert.equal(open[0].note, "TEST neue Notiz");
    assert.equal(open[0].title, "Segel: Reparatur nötig");
    await ok(write(youth, "parts", { id: part.id, condition: "ok", note: "" }));
    d = await data(youth);
    assert.equal(d.workshop.filter((w) => w.part_id === part.id && !w.done).length, 0);
    await ok(write(youth, "boats", { id: boat1, location: "TEST Regal" }));
    d = await data(youth);
    assert.equal(d.boats.find((x) => x.id === boat1).location, "TEST Regal");
    assert.equal((await call("/api/admin", { cookie: youth, body: { action: "accounts" } })).status, 403);
    assert.equal((await call("/api/admin", { cookie: youth, body: { action: "invite", person_id: trainerB, role: "trainer" } })).status, 403);
  });

  await t.test("Einwinterung entfernt: keine Ablaufdaten oder Team-Schreibzugriffe mehr", async () => {
    for (const cookie of [admin, youth, ta, pa]) {
      const d = await data(cookie);
      assert.equal("winter_teams" in d, false);
      assert.ok(d.boats.every(b => !("winter_steps" in b)));
      assert.equal((await write(cookie, "winter_teams", {id:boat1, roles:{Waschteam:"TEST"}})).status,400);
    }
    const before = (await data(admin)).boats.find(b=>b.id===boat1);
    assert.equal((await write(admin, "boats", {id:boat1, location:"FORBIDDEN PARTIAL CHANGE", winter_steps:[true,true,true,true,true]})).status,400);
    const after = (await data(admin)).boats.find(b=>b.id===boat1);
    assert.deepEqual(after,before);
    // Die unveränderten historischen Migrationen bleiben kompatibel;
    // das Abschalten des Ablaufs löscht keine bestehenden Boots-/Kontaktdaten.
    assert.equal(env.DB.sqlite.prepare("SELECT count(*) n FROM boats").get().n,13);
  });

  await t.test("Segelnummern: fünf/sechs Ziffern, führende Nullen, Korrektur und Rollenrechte", async () => {
    assert.equal(seed.boats.every(b => b.sail_number === ""), true);
    await ok(write(admin, "boats", { id: boat1, sail_number: "ger00001" }));
    assert.equal((await data(pa)).boats[0].sail_number, "GER 00001");
    assert.equal((await data(pb)).boats.some(b => b.id === boat1), false);
    await ok(write(youth, "boats", { id: boat2, sail_number: "  012345  " }));
    assert.equal((await data(admin)).boats.find(b => b.id === boat2).sail_number, "GER 012345");
    await ok(write(youth, "boats", { id: boat1, location: "TEST Regal" }));
    assert.equal((await data(admin)).boats.find(b => b.id === boat1).sail_number, "GER 00001");
    for(const value of ["GER 1234", "GER 1234567", "GER 12A45", "AUT 12345", "GER １２３４５", 12345]) {
      const res = await write(admin, "boats", {id:boat1, sail_number:value});
      assert.equal(res.status,400, String(value));
      assert.match(res.data.error,/Segelnummer/);
    }
    assert.equal((await data(pa)).boats[0].sail_number, "GER 00001");
    for(const cookie of [pa,ta]) assert.equal((await write(cookie, "boats", {id:boat1, sail_number:"GER 54321"})).status,403);
    await ok(write(youth, "boats", {id:boat2, sail_number:""}));
    assert.equal((await data(admin)).boats.find(b => b.id === boat2).sail_number, "");
    await ok(write(admin, "boats", {id:boat1,sail_number:"GER 123456"}));
    assert.equal((await data(ta)).boats.find(b => b.id === boat1).sail_number,"GER 123456");
  });

  await t.test("Gesperrte Konten verlieren sofort den Zugriff", async () => {
    const accounts = (await ok(call("/api/admin", { cookie: admin, body: { action: "accounts" } }))).data.accounts;
    const account = accounts.find((x) => x.person_id === parentA);
    assert.equal(account.ready, true);
    await ok(call("/api/admin", { cookie: admin, body: { action: "update", id: account.id, role: "parent", active: false } }));
    assert.equal((await call("/api/data", { cookie: pa })).status, 403);
    await ok(call("/api/admin", { cookie: admin, body: { action: "update", id: account.id, role: "parent", active: true } }));
    assert.equal((await data(pa)).boats.length, 1);
    assert.equal(
      (await call("/api/admin", { cookie: admin, body: { action: "update", id: account.id, role: "trainer", active: true } })).status,
      400,
    );
  });

  await t.test("Private Fotos: Manager-Upload, Familiengrenzen, nichts öffentlich", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const up = await ok(call(`/api/photos?boat_id=${boat1}`, { cookie: youth, raw: jpeg, type: "image/jpeg" }));
    let d = await data(pa);
    assert.equal(d.photos.length, 1);
    assert.equal(d.photos[0].data, undefined);
    const file = await ok(call(`/api/photos/${up.data.id}`, { cookie: pa }));
    assert.deepEqual([...file.data], [...jpeg]);
    assert.equal((await call(`/api/photos/${up.data.id}`, { cookie: pb })).status, 404);
    assert.equal((await call(`/api/photos/${up.data.id}`)).status, 401);
    assert.equal((await call(`/api/photos?boat_id=${boat1}`, { cookie: pa, raw: jpeg, type: "image/jpeg" })).status, 403);
    assert.equal((await call(`/api/photos?boat_id=${boat1}`, { cookie: youth, raw: jpeg, type: "text/html" })).status, 400);
    d = await data(pb);
    assert.equal(d.photos.length, 0);
  });

  await t.test("Bootsbilder, Kinderfotos und Regatta-Alben sind dauerhaft und gruppengeschützt", async () => {
    const jpeg = new Uint8Array([255,216,255,224,1,2,3,4]);
    const reg = (await ok(write(admin,"regattas",{title:"TEST Regatta",sailed_on:"2026-06-12",location:"TEST Revier",group_id:a,report:"TEST Bericht",result:"TEST Ergebnis"}))).data.id;
    const send = (query,cookie=admin,raw=jpeg,type="image/jpeg")=>call('/api/media?'+query,{cookie,raw,type});
    assert.equal((await send(`person_id=${kidA}`)).status,400,'Einwilligung erforderlich');
    assert.equal((await send(`boat_id=${boat1}&person_id=${kidA}&consent=1`)).status,400);
    assert.equal((await send(`person_id=${parentA}&consent=1`)).status,400);
    assert.equal((await send(`boat_id=${boat1}`,pa)).status,403);
    assert.equal((await send(`boat_id=${boat1}`,admin,new Uint8Array([1,2,3]))).status,400);
    assert.equal((await send(`boat_id=${boat1}`,admin,jpeg,"image/svg+xml")).status,400);
    assert.equal((await send(`boat_id=${boat1}`,admin,new Uint8Array(1500001))).status,413);
    const boatPhoto=(await ok(send(`boat_id=${boat1}&caption=TEST`))).data.id;
    const childPhoto=(await ok(send(`person_id=${kidA}&consent=1`))).data.id;
    const regPhoto=(await ok(send(`regatta_id=${reg}&consent=1`,youth))).data.id;
    for(const id of [boatPhoto,childPhoto,regPhoto]){
      const readable=await ok(call('/api/media/'+id,{cookie:pa}));
      assert.deepEqual([...readable.data],[...jpeg]);
      assert.equal((await call('/api/media/'+id,{cookie:pb})).status,404);
      assert.equal((await call('/api/media/'+id)).status,401);
      assert.equal((await call('/api/media/'+id,{cookie:ta})).status,200);
      assert.equal((await call('/api/media/'+id,{cookie:pa,method:'DELETE'})).status,403);
    }
    let visible=await data(pa);assert.equal(visible.regattas.length,1);assert.equal(visible.media.length,3);assert.equal(visible.media[0].data,undefined);
    assert.equal((await data(pb)).regattas.length,0);assert.equal((await data(pb)).media.length,0);
    assert.equal((await write(ta,'regattas',{title:'FORBIDDEN',sailed_on:'2026-06-12',group_id:a})).status,403);
    assert.equal((await write(admin,'regattas',{title:'TEST',sailed_on:'2026-02-31',group_id:a})).status,400);
    await ok(write(youth,'regattas',{id:reg,report:'TEST geändert'}));
    assert.equal((await data(pa)).regattas[0].report,'TEST geändert');
    await ok(call('/api/delete',{cookie:admin,body:{table:'regattas',id:reg}}));
    assert.equal((await call('/api/media/'+regPhoto,{cookie:admin})).status,404,'Albumfotos kaskadierend gelöscht');
    await ok(call('/api/media/'+childPhoto,{cookie:admin,method:'DELETE'}));
    assert.equal((await call('/api/media/'+childPhoto,{cookie:pa})).status,404);
    const raw=await worker.fetch(new Request(ORIGIN+'/api/media/'+boatPhoto,{headers:{Cookie:pa}}),env);
    assert.equal(raw.headers.get('Cache-Control'),'private, no-store');
  });

  await t.test("Überlappende Zuordnungen und ungültige Familienlinks werden zurückgewiesen", async () => {
    const r = await write(youth, "assignments", { boat_id: boat1, child_id: kidB, starts_on: dayOffset(0), ends_on: dayOffset(2) });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /überschneiden/);
    const sibling = (await ok(call("/api/person", { cookie: youth, body: { payload: { name: "TEST Geschwister", kind: "child", group_id: a }, related_ids: [parentA], group_ids: [] } }))).data.id;
    let d = await data(youth);
    assert.equal(d.guardians.filter((g) => g.child_id === sibling).length, 1);
    const wrong = await call("/api/person", { cookie: youth, body: { payload: { id: sibling, name: "TEST falsch", kind: "child" }, related_ids: [trainerA], group_ids: [] } });
    assert.match(wrong.data.error, /Ungültige/);
    d = await data(youth);
    assert.equal(d.people.find((p) => p.id === sibling).name, "TEST Geschwister");
    const kind = await call("/api/person", { cookie: youth, body: { payload: { id: sibling, name: "x", kind: "guardian" } } });
    assert.match(kind.data.error, /Personentyp/);
  });

  await t.test("Untergruppen: Eltern sehen Hauptgruppentermine, keine Kreise", async () => {
    const sub = (await ok(write(youth, "groups", { name: "TEST Untergruppe", parent_id: a }))).data.id;
    await ok(call("/api/person", { cookie: youth, body: { payload: { id: kidA, name: "TEST Kind A", kind: "child", group_id: sub }, related_ids: [parentA] } }));
    assert.equal((await data(pa)).events.length, 1);
    const r = await write(youth, "groups", { id: a, parent_id: sub });
    assert.match(r.data.error, /Kreis/);
  });

  await t.test("Konten: Links nur einmal gültig, eigenes Konto geschützt, Passwortregeln", async () => {
    const accounts = (await ok(call("/api/admin", { cookie: admin, body: { action: "accounts" } }))).data.accounts;
    const me = accounts.find((x) => x.email === "admin@example.invalid");
    assert.match((await call("/api/admin", { cookie: admin, body: { action: "update", id: me.id, role: "youth", active: true } })).data.error, /eigene Konto/);
    const target = accounts.find((x) => x.person_id === parentB);
    const link = new URL((await ok(call("/api/admin", { cookie: admin, body: { action: "link", id: target.id } }))).data.link);
    assert.equal(link.searchParams.get("type"), "recovery");
    const body = { token: link.searchParams.get("token_hash"), type: "recovery" };
    const v = await ok(call("/api/auth/verify", { body }));
    assert.equal((await call("/api/auth/verify", { body })).status, 400);
    assert.equal((await call("/api/auth/password", { cookie: v.cookie, body: { password: "nurkleinbuchstaben" } })).status, 400);
    await ok(call("/api/auth/password", { cookie: v.cookie, body: { password: "Neues-Passwort-2026" } }));
    assert.equal((await call("/api/data", { cookie: pb })).status, 401, "andere Sitzungen abgemeldet");
    pb=(await ok(call("/api/auth/login", { body: { email: "eltern-b@example.invalid", password: "Neues-Passwort-2026" } }))).cookie;
    assert.equal((await call("/api/admin", { cookie: admin, body: { action: "invite", person_id: parentB, role: "parent" } })).status, 409);
  });

  await t.test("Bootstypen: ILCA und weitere Boote mit passender Teileliste",async()=>{
    const ilca=(await ok(write(admin,"boats",{name:"TEST ILCA 1",type_id:"ilca",sail_number:"GER 123456",location:"TEST Regal"}))).data.id;
    let d=await data(admin);const b=d.boats.find(x=>x.id===ilca);
    assert.equal(b.type_id,"ilca");assert.equal(b.number,14);
    const names=d.parts.filter(x=>x.boat_id===ilca).map(x=>x.name);
    assert.ok(names.includes("Mastunterteil"));assert.ok(!names.includes("Spriet"));
    assert.equal((await write(pa,"boats",{name:"FORBIDDEN",type_id:"ilca"})).status,403);
    assert.equal((await write(admin,"boats",{id:ilca,type_id:"opti"})).status,400);
    const type=(await ok(write(youth,"boat_types",{name:"TEST 420er",parts:["Rumpf","Fock","Großsegel"]}))).data.id;
    const dinghy=(await ok(write(youth,"boats",{name:"TEST Zweihand",type_id:type}))).data.id;
    d=await data(admin);assert.equal(d.parts.filter(x=>x.boat_id===dinghy).length,3);
    assert.equal((await write(admin,"boats",{name:"TEST invalid",type_id:"nonexistent"})).status,400);
    assert.equal((await write(pa,"boat_types",{name:"FORBIDDEN"})).status,403);
  });
  await t.test("Mitglieder: Vor-/Nachname, persönlicher Admin und Rollenverwaltung",async()=>{
    const member=(await ok(call("/api/person",{cookie:admin,body:{payload:{first_name:"TEST",last_name:"Vereinsmitglied",kind:"member",email:"member@example.invalid"}}}))).data.id;
    let d=await data(admin);const m=d.people.find(p=>p.id===member);
    assert.equal(m.name,"TEST Vereinsmitglied");assert.equal(m.kind,"member");assert.equal(m.first_name,"TEST");assert.equal(m.last_name,"Vereinsmitglied");
    const own=(await ok(call('/api/profile',{cookie:admin}))).data.person;
    assert.ok(own.id);assert.equal(own.kind,'member');
    assert.equal((await call('/api/delete',{cookie:admin,body:{table:'people',id:own.id}})).status,400);
    await ok(call('/api/profile',{cookie:admin,body:{first_name:'TEST',last_name:'Persönlicher Admin',phone:'0000 TEST'}}));
    const session=(await ok(call('/api/session',{cookie:admin}))).data;assert.equal(session.profile.person_id,own.id);
    assert.equal((await ok(call('/api/profile',{cookie:admin}))).data.person.name,'TEST Persönlicher Admin');
    assert.equal((await call('/api/profile',{cookie:pa,body:{id:own.id,first_name:'TEST',last_name:'Eltern A',phone:'0000 TEST'}})).status,200);
    assert.equal((await ok(call('/api/profile',{cookie:admin}))).data.person.name,'TEST Persönlicher Admin','Eltern können nur ihr eigenes Profil ändern');
    assert.equal((await call('/api/person',{cookie:admin,body:{payload:{kind:'member',first_name:'TEST',last_name:''}}})).status,400);
    const invitation=(await ok(call('/api/admin',{cookie:admin,body:{action:'invite',person_id:member,role:'admin'}}))).data;
    const other=await activate(invitation.link,'member@example.invalid');
    const accounts=(await ok(call('/api/admin',{cookie:admin,body:{action:'accounts'}}))).data.accounts;
    const target=accounts.find(a=>a.person_id===member);assert.equal(target.role,'admin');
    assert.equal((await call('/api/admin',{cookie:other,body:{action:'update',id:target.id,role:'youth',active:true}})).status,400);
    await ok(call('/api/admin',{cookie:admin,body:{action:'update',id:target.id,role:'youth',active:true}}));
    assert.equal((await call('/api/admin',{cookie:other,body:{action:'accounts'}})).status,403);
  });
  await t.test("Trainingsanmeldungen: eigene Kinder, Gruppen, Wiederholung und Abmeldung",async()=>{
    const register=(cookie,child_id,event_id,status='registered')=>call('/api/training-registration',{cookie,body:{child_id,event_id,status}});
    await ok(register(pa,kidA,eventA));await ok(register(pa,kidA,eventA));
    let d=await data(pa);assert.equal(d.training_registrations.length,1);assert.equal(d.training_registrations[0].status,'registered');
    assert.equal((await data(pb)).training_registrations.length,0);
    assert.equal((await register(pa,kidB,eventB)).status,404);
    assert.equal((await register(pa,kidA,eventB)).status,404);
    assert.equal((await register(admin,kidA,eventB)).status,400);
    await ok(register(pa,kidA,eventA,'cancelled'));
    assert.equal((await data(pa)).training_registrations[0].status,'cancelled');
    await ok(register(ta,kidA,eventA));assert.equal((await data(pa)).training_registrations[0].status,'registered');
    assert.equal((await register(ta,kidB,eventB)).status,404);
    const past=(await ok(write(admin,'events',{title:'TEST vergangen',starts_at:new Date(Date.now()-7200000).toISOString(),ends_at:new Date(Date.now()-3600000).toISOString(),group_id:a,trainer_id:trainerA,kind:'training'}))).data.id;
    assert.equal((await register(pa,kidA,past)).status,400);
    assert.equal((await register(pa,kidA,eventA,'invalid')).status,400);
  });

  await t.test("Einkauf: allgemein und bootsbezogen, Statusverwaltung und Familiengrenzen",async()=>{
    const create=(cookie,row)=>write(cookie,'shopping_items',row);
    const general=(await ok(create(pa,{title:'TEST allgemeiner Bedarf',quantity:'2 Satz',note:'TEST Notiz',created_by:'FORBIDDEN'}))).data.id;
    const material=(await ok(create(pa,{boat_id:boat1,title:'TEST Ersatzruder',quantity:'1 Stück',supplier:'TEST Lieferant'}))).data.id;
    let mine=(await data(pa)).shopping_items;assert.equal(mine.length,2);assert.ok(mine.every(i=>i.created_by!=="FORBIDDEN"));
    assert.equal((await data(pb)).shopping_items.length,0);assert.equal((await data(ta)).shopping_items.filter(i=>i.id===material).length,1);
    assert.equal((await create(pa,{boat_id:boat2,title:'FORBIDDEN'})).status,403);
    assert.equal((await create(pa,{title:'FORBIDDEN',status:'ordered'})).status,403);
    await ok(create(admin,{id:material,status:'ordered'}));
    let item=(await data(pa)).shopping_items.find(i=>i.id===material);assert.equal(item.status,'ordered');assert.ok(item.ordered_at);assert.equal(item.boat_id,boat1);
    assert.equal((await create(pa,{id:material,title:'FORBIDDEN'})).status,403);
    assert.equal((await call('/api/delete',{cookie:pa,body:{table:'shopping_items',id:material}})).status,403);
    await ok(create(youth,{id:material,status:'delivered'}));item=(await data(pa)).shopping_items.find(i=>i.id===material);assert.equal(item.status,'delivered');assert.ok(item.delivered_at);assert.equal(item.boat_id,boat1);
    assert.equal((await data(admin)).shopping_items.filter(i=>i.status==='needed').length,1);
    await ok(create(admin,{id:material,status:'needed'}));item=(await data(pa)).shopping_items.find(i=>i.id===material);assert.equal(item.ordered_at,null);assert.equal(item.delivered_at,null);
    await ok(call('/api/delete',{cookie:pa,body:{table:'shopping_items',id:general}}));assert.equal((await data(pa)).shopping_items.length,1);
    assert.equal((await create(admin,{title:'',quantity:'1'})).status,400);
  });

  await t.test("Löschen: Termine von Trainern, Personen nur von Manager", async () => {
    assert.equal((await call("/api/delete", { cookie: ta, body: { table: "events", id: eventB } })).status, 403);
    assert.equal((await call("/api/delete", { cookie: ta, body: { table: "events", id: eventA } })).status,400);
    await ok(call("/api/events/status",{cookie:ta,body:{event_id:eventA,status:"cancelled",reason:"TEST abgesagt"}}));
    assert.equal((await data(pa)).events.find(e=>e.id===eventA).status,"cancelled");
    assert.equal((await call("/api/delete", { cookie: pa, body: { table: "people", id: kidB } })).status, 403);
    const r = await call("/api/delete", { cookie: youth, body: { table: "groups", id: b } });
    assert.match(r.data.error, /hängt mit anderen Daten/);
  });

  await t.test("Zu viele Fehlversuche sperren die Anmeldung vorübergehend", async () => {
    for (let i = 0; i < 10; i++)
      await call("/api/auth/login", { body: { email: "trainer-b@example.invalid", password: "falsch" } });
    assert.equal((await call("/api/auth/login", { body: { email: "trainer-b@example.invalid", password: PW } })).status, 429);
  });
});

// 50 Fehlbedienungen: jeder Fall hat eine eigene D1-Testdatenbank und prüft
// neben Fehlerantworten auch den erhaltenen Zustand. Gleicher Katalog im Browser.
import {usabilityCases,createUsabilityFixture} from './usability-cases.mjs';
for(const scenario of usabilityCases)test('UC'+String(scenario.id).padStart(2,'0')+': '+scenario.title,async t=>{
 const f=await createUsabilityFixture();t.after(()=>f.close());await scenario.run(f);
});
