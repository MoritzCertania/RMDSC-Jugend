import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createD1} from './d1.mjs';
import {ensureSchema,resetSchemaCache} from '../worker/schema.ts';
test('Migration 5 erhält v4-Boote, Schäden, Fotos und Konten; Namen und Admin-Mitglied werden ergänzt',async()=>{
 const db=createD1();resetSchemaCache();await ensureSchema(db);
 // Realistischer v4-Snapshot vor den späteren Migrationen.
 db.sqlite.exec('DROP TABLE group_invite_signups; DROP TABLE group_invites; DROP TABLE mail_outbox; DROP TABLE notifications; DROP TABLE training_attendance; ALTER TABLE events DROP COLUMN status; ALTER TABLE events DROP COLUMN revision; ALTER TABLE events DROP COLUMN cancellation_reason; ALTER TABLE events DROP COLUMN cancelled_at; DROP TABLE oauth_access; DROP TABLE oauth_refresh; DROP TABLE oauth_codes; DROP TABLE oauth_requests; DROP TABLE oauth_clients; DROP TABLE training_registrations; ALTER TABLE boats DROP COLUMN type_id; DROP TABLE boat_types; ALTER TABLE people DROP COLUMN first_name; ALTER TABLE people DROP COLUMN last_name; ALTER TABLE people DROP COLUMN member_only; DROP TABLE shopping_items; DELETE FROM schema_migrations WHERE version>=5;');
 const boat=db.sqlite.prepare('SELECT * FROM boats ORDER BY number LIMIT 1').get();
 db.sqlite.prepare("INSERT INTO users(id,email,pw_hash) VALUES ('test-root','test@example.invalid','TEST-HASH')").run();db.sqlite.prepare("INSERT INTO profiles(id,role,active) VALUES ('test-root','admin',1)").run();
 db.sqlite.prepare("INSERT INTO people(id,name,kind,email) VALUES ('test-child','Anna Maria von Beispiel','child','')").run();
 db.sqlite.prepare("INSERT INTO assignments(id,boat_id,child_id,starts_on,ends_on) VALUES ('test-assignment',?,'test-child','2026-01-01','2027-12-31')").run(boat.id);
 db.sqlite.prepare("UPDATE parts SET condition='repair',note='TEST Materialschaden' WHERE boat_id=?").run(boat.id);
 db.sqlite.prepare("INSERT INTO media(id,boat_id,mime,data) VALUES ('test-image',?,'image/jpeg',?)").run(boat.id,new Uint8Array([255,216,255]));
 resetSchemaCache();await ensureSchema(db);
 const {type_id,...after}=db.sqlite.prepare('SELECT * FROM boats WHERE id=?').get(boat.id);assert.deepEqual(after,{...boat});assert.equal(type_id,'opti');
 const child=db.sqlite.prepare("SELECT * FROM people WHERE id='test-child'").get();assert.equal(child.name,'Anna Maria von Beispiel');assert.equal(child.first_name+' '+child.last_name,child.name);
 const root=db.sqlite.prepare("SELECT pe.* FROM profiles p JOIN people pe ON pe.id=p.person_id WHERE p.id='test-root'").get();assert.equal(root.email,'test@example.invalid');assert.equal(root.member_only,1);
 assert.equal(db.sqlite.prepare("SELECT pw_hash FROM users WHERE id='test-root'").get().pw_hash,'TEST-HASH');
 assert.equal(db.sqlite.prepare('SELECT count(*) n FROM media').get().n,1);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM assignments').get().n,1);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM boats').get().n,13);
 const before=db.sqlite.prepare('SELECT count(*) n FROM people').get().n;resetSchemaCache();await ensureSchema(db);assert.equal(db.sqlite.prepare('SELECT count(*) n FROM people').get().n,before);
 db.sqlite.close();resetSchemaCache();
});
