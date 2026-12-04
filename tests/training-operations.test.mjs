import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createUsabilityFixture} from './usability-cases.mjs';
import {chat} from './regular-use-cases.mjs';
import {drainOutbox} from '../worker/outbox.ts';
import {resetSchemaCache,ensureSchema} from '../worker/schema.ts';
async function fixture(t){const f=await createUsabilityFixture();t.after(()=>f.close());return f}
const cancel=f=>f.good(f.call('/api/events/status',{event_id:'ea',status:'cancelled',reason:'TEST Sturmwarnung'},'ta'));
function mail(f){Object.assign(f.env,{APP_ORIGIN:f.origin,MAIL_FROM:'TEST Verein <test@example.invalid>',RESEND_API_KEY:'TEST-KEY'})}
function provider(t,fn){const saved=globalThis.fetch;globalThis.fetch=fn;t.after(()=>{globalThis.fetch=saved})}
test('Absage bleibt im Kalender, erhält Anmeldungen und informiert nur betroffene Konten',async t=>{
 const f=await fixture(t);await f.good(f.call('/api/training-registration',{event_id:'ea',child_id:'ca',status:'registered'},'pa'));
 const r=await cancel(f);assert.equal(r.recipients,2);
 const pa=await f.data('pa');assert.equal(pa.events.find(e=>e.id==='ea').status,'cancelled');assert.equal(pa.training_registrations[0].status,'registered');assert.equal(pa.notifications.length,1);
 assert.equal((await f.data('pb')).notifications.length,0);assert.equal((await f.data()).notifications.length,0);assert.equal(await f.count('mail_outbox'),2);
 await cancel(f);assert.equal(await f.count('notifications'),2);assert.equal(await f.count('mail_outbox'),2);
 assert.equal((await f.call('/api/training-registration',{event_id:'ea',child_id:'ca',status:'registered'},'pa')).status,400);
});
test('Absage/Rücknahme: Rollen, Grund, konkurrierende Version und erhaltene Historie',async t=>{
 const f=await fixture(t);
 assert.equal((await f.call('/api/events/status',{event_id:'ea',status:'cancelled',reason:'TEST'},'pa')).status,403);
 assert.equal((await f.call('/api/events/status',{event_id:'ea',status:'cancelled',reason:'TEST'},'tb')).status,404);
 await f.bad(f.call('/api/events/status',{event_id:'ea',status:'cancelled',reason:'   '}));
 await cancel(f);
 assert.equal((await f.call('/api/events/status',{event_id:'ea',status:'scheduled',revision:1})).status,409);
 await f.good(f.call('/api/events/status',{event_id:'ea',status:'scheduled',revision:2}));
 assert.equal((await f.data('pa')).events.find(e=>e.id==='ea').status,'scheduled');assert.equal((await f.data('pa')).notifications.length,2);
});
test('Hinweise sind privat und lassen sich nur im eigenen Konto als gelesen markieren',async t=>{
 const f=await fixture(t);await cancel(f);const notice=(await f.data('pa')).notifications[0];
 assert.equal((await f.call('/api/notifications/read',{id:notice.id},'pb')).status,404);
 await f.good(f.call('/api/notifications/read',{id:notice.id},'pa'));assert.ok((await f.data('pa')).notifications[0].read_at);
 assert.equal((await f.data('ta')).notifications[0].read_at,null);
 await f.good(f.call('/api/notifications/read',{all:true},'ta'));assert.ok((await f.data('ta')).notifications[0].read_at);
});
test('Anwesenheit: Trainer erfasst getrennt von Anmeldung, Eltern lesen nur eigene Kinder',async t=>{
 const f=await fixture(t);
 await f.good(f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status:'present'},'ta'));
 assert.equal((await f.data('pa')).training_attendance[0].status,'present');assert.equal((await f.data('pb')).training_attendance.length,0);assert.equal(await f.count('training_registrations'),0);
 assert.equal((await f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status:'absent'},'pa')).status,403);
 assert.equal((await f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status:'absent'},'tb')).status,404);
});
test('Anwesenheit: keine Fernerfassung, Korrektur/Wiederholung/Rücksetzen und Absagesperre',async t=>{
 const f=await fixture(t);await f.bad(f.call('/api/training-attendance',{event_id:'ea',child_id:'ca',status:'present'},'ta'));
 for(const status of ['present','present','excused'])await f.good(f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status},'ta'));
 assert.equal(await f.count('training_attendance'),1);assert.equal((await f.data('pa')).training_attendance[0].status,'excused');
 await f.good(f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status:'unmarked'},'ta'));assert.equal(await f.count('training_attendance'),0);
 await f.good(f.call('/api/events/status',{event_id:'past',status:'cancelled',reason:'TEST Archivkorrektur'}));
 await f.bad(f.call('/api/training-attendance',{event_id:'past',child_id:'ca',status:'present'}));
});
test('Endgültiges Löschen von Anmeldungen nur explizit als Admin nach Absage',async t=>{
 const f=await fixture(t);await f.good(f.call('/api/training-registration',{event_id:'ea',child_id:'ca',status:'registered'},'pa'));
 await f.bad(f.call('/api/delete',{table:'events',id:'ea',purge:true}));
 await cancel(f);await f.bad(f.call('/api/delete',{table:'events',id:'ea',purge:true},'ta'));
 await f.good(f.call('/api/delete',{table:'events',id:'ea',purge:true}));assert.equal(await f.count('training_registrations'),0);
 assert.equal((await f.data('pa')).notifications[0].event_id,null);
});
test('Versand ohne Konfiguration bleibt vorgemerkt; Betriebskonfiguration nur für Admin',async t=>{
 const f=await fixture(t);await cancel(f);const r=await drainOutbox(f.env);assert.equal(r.configured,false);
 assert.equal((await f.sql('SELECT sum(attempts) n FROM mail_outbox').first()).n,0);
 assert.equal((await f.call('/api/operations',undefined,'pa')).status,403);
 const s=await f.good(f.call('/api/operations'));assert.equal(s.mail.configured,false);assert.ok(s.mail.missing.includes('MAIL_FROM'));assert.ok(!JSON.stringify(s).includes('TEST-KEY'));
});
test('Versand übergibt jede Nachricht einmal mit Idempotenzschlüssel und ohne fremde Familienkontakte',async t=>{
 const f=await fixture(t);await cancel(f);mail(f);const sent=[];
 provider(t,async(url,init)=>{assert.equal(url,'https://api.resend.com/emails');sent.push({payload:JSON.parse(init.body),key:init.headers['Idempotency-Key']});return new Response('{"id":"TEST-provider-id"}')});
 await Promise.all([drainOutbox(f.env),drainOutbox(f.env)]);assert.equal(sent.length,2);assert.equal(new Set(sent.map(x=>x.key)).size,2);assert.ok(sent.every(x=>x.payload.to.length===1));assert.ok(sent.every(x=>!x.payload.to.includes('pb@example.invalid')));
 assert.equal((await f.sql("SELECT count(*) n FROM mail_outbox WHERE state='sent'").first()).n,2);await drainOutbox(f.env);assert.equal(sent.length,2);
});
test('Versandfehler werden mit Wartezeit wiederholt, ohne Providerinhalte zu protokollieren',async t=>{
 const f=await fixture(t);await cancel(f);mail(f);let fail=true;const keys=[];
 provider(t,async(_url,init)=>{keys.push(init.headers['Idempotency-Key']);return fail?new Response('{"message":"TEST private Providerdaten"}',{status:503}):new Response('{"id":"TEST-id"}')});
 await drainOutbox(f.env);assert.equal((await f.sql("SELECT count(*) n FROM mail_outbox WHERE state='pending'").first()).n,2);
 assert.equal((await f.sql('SELECT last_error FROM mail_outbox LIMIT 1').first()).last_error,'MAIL_PROVIDER_503');
 await drainOutbox(f.env);assert.equal(keys.length,2);await f.sql('UPDATE mail_outbox SET next_attempt_at=0').run();fail=false;await drainOutbox(f.env);assert.equal(keys.length,4);assert.deepEqual(keys.slice(0,2).sort(),keys.slice(2).sort());
});
test('Veraltete Absagen und entzogene Gruppenrechte führen zu keiner Mail',async t=>{
 const f=await fixture(t);await cancel(f);await f.good(f.call('/api/events/status',{event_id:'ea',status:'scheduled'}));mail(f);
 await f.sql("DELETE FROM guardians WHERE guardian_id='pa'").run();const sent=[];
 provider(t,async(_u,i)=>{sent.push(JSON.parse(i.body));return new Response('{"id":"TEST-id"}')});
 await drainOutbox(f.env);assert.equal(sent.length,1);assert.equal(sent[0].to[0],'ta@example.invalid');assert.match(sent[0].subject,/Findet wieder statt/);
 assert.equal((await f.sql("SELECT count(*) n FROM mail_outbox WHERE state='skipped'").first()).n,3);
});
test('Unklare Sendungen nach Ablauf der Provider-Idempotenz werden nicht blind wiederholt',async t=>{
 const f=await fixture(t);await cancel(f);mail(f);await f.sql("UPDATE mail_outbox SET state='sending',lease_until=1,first_attempt_at=1").run();
 provider(t,async()=>{throw new Error('Darf nicht senden')});await drainOutbox(f.env);
 assert.equal((await f.sql("SELECT count(*) n FROM mail_outbox WHERE state='failed' AND last_error='MAIL_REVIEW_REQUIRED'").first()).n,2);
});
test('Testmail geht nur an das angemeldete Adminkonto und bestätigt nur Annahme durch den Maildienst',async t=>{
 const f=await fixture(t);mail(f);let payload;
 provider(t,async(_u,i)=>{payload=JSON.parse(i.body);return new Response('{"id":"TEST-id"}')});
 const r=await f.good(f.call('/api/operations',{action:'test_mail',to:'foreign@example.invalid'}));assert.deepEqual(payload.to,['admin@example.invalid']);assert.match(r.message,/angenommen/);
 assert.equal((await f.call('/api/operations',{action:'test_mail'},'youth')).status,403);
});
test('Migration 8 erhält v7-Konten, Fotos, Termine und Anmeldungen',async t=>{
 const f=await fixture(t);await f.good(f.call('/api/training-registration',{event_id:'ea',child_id:'ca',status:'registered'},'pa'));
 const before=await f.sql("SELECT pw_hash FROM users WHERE id='admin'").first();
 f.env.DB.sqlite.exec('DROP TABLE mail_outbox; DROP TABLE notifications; DROP TABLE training_attendance; ALTER TABLE events DROP COLUMN status; ALTER TABLE events DROP COLUMN revision; ALTER TABLE events DROP COLUMN cancellation_reason; ALTER TABLE events DROP COLUMN cancelled_at; DELETE FROM schema_migrations WHERE version=8;');
 resetSchemaCache();await ensureSchema(f.env.DB);
 assert.equal((await f.sql("SELECT status FROM events WHERE id='ea'").first()).status,'scheduled');assert.equal(await f.count('training_registrations'),1);
 assert.equal((await f.sql("SELECT pw_hash FROM users WHERE id='admin'").first()).pw_hash,before.pw_hash);assert.equal(await f.count('boats'),13);
});
test('Neue Chat-Werkzeuge verwenden dieselben Absage-, Anwesenheits- und Familienrechte',async t=>{
 const f=await fixture(t),trainer=await chat(f,'ta'),parent=await chat(f,'pa');
 await trainer('record_training_attendance',{event:'TEST Vergangenes Training',child:'TEST Kind A',status:'present'});
 assert.equal((await parent('list_training_attendance',{}))[0].status,'present');
 await trainer('set_event_status',{event:'TEST Training A',status:'cancelled',reason:'TEST Wind'});
 assert.equal((await parent('list_notifications',{})).length,1);assert.equal((await f.data('pa')).events.find(e=>e.id==='ea').status,'cancelled');
});
