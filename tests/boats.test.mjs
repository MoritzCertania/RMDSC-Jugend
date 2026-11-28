import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSailNumber, boatLabel, matchesBoat} from '../src/boats.ts';
import {createD1} from './d1.mjs';
import {ensureSchema,resetSchemaCache} from '../worker/schema.ts';

test('Segelnummern erhalten führende Nullen; Suche und Bezeichnungen verwenden sie',()=>{
  assert.equal(normalizeSailNumber(' ger00001 '),'GER 00001');
  assert.equal(normalizeSailNumber('012345'),'GER 012345');
  assert.equal(normalizeSailNumber(''),'');
  for(const invalid of ['GER 1234','GER 1234567','AUT 12345','GER 1234A',12345]) assert.equal(normalizeSailNumber(invalid),null);
  const boat={name:'Opti 1',number:1,sail_number:'GER 012345',location:'TEST Regal'};
  assert.equal(boatLabel(boat),'Opti 1 · GER 012345');
  for(const query of ['GER012345','ger 012345','012345','opti 1','TEST Regal']) assert.equal(matchesBoat(boat,query),true);
  assert.equal(matchesBoat(boat,'GER 999999'),false);
  assert.equal(boatLabel({name:'Opti 2',sail_number:''}),'Opti 2');
});

test('Migration 2 ergänzt bestehende D1-Boote ohne Kontakte, Zuordnung oder Checks zu verändern',async()=>{
  const db=createD1();
  resetSchemaCache();await ensureSchema(db);
  // Recreate precisely the v1 state: same tables/data, before the added column.
  db.sqlite.exec('ALTER TABLE boats DROP COLUMN sail_number; DELETE FROM schema_migrations WHERE version=2;');
  const boat=db.sqlite.prepare('SELECT * FROM boats ORDER BY number LIMIT 1').get();
  db.sqlite.prepare('UPDATE boats SET location=?, winter_steps=? WHERE id=?').run('TEST Regal','[true,false,true,false,true]',boat.id);
  db.sqlite.prepare("INSERT INTO people(id,name,kind,email,phone) VALUES ('test-child','TEST Kind','child','','')").run();
  db.sqlite.prepare("INSERT INTO assignments(id,boat_id,child_id,starts_on,ends_on) VALUES ('test-assignment',?,'test-child','2026-01-01','2026-12-31')").run(boat.id);
  const before=db.sqlite.prepare('SELECT * FROM boats WHERE id=?').get(boat.id);
  const parts=db.sqlite.prepare('SELECT count(*) n FROM parts').get().n;
  resetSchemaCache();await ensureSchema(db);
  const {sail_number,...after}=db.sqlite.prepare('SELECT * FROM boats WHERE id=?').get(boat.id);
  assert.deepEqual(after,{...before});assert.equal(sail_number,'');
  assert.equal(db.sqlite.prepare('SELECT count(*) n FROM parts').get().n,parts);
  assert.equal(db.sqlite.prepare('SELECT child_id FROM assignments').get().child_id,'test-child');
  db.sqlite.prepare('UPDATE boats SET sail_number=? WHERE id=?').run('GER 012345',boat.id);
  assert.throws(()=>db.sqlite.prepare('UPDATE boats SET sail_number=? WHERE id=?').run('GER 1234',boat.id),/CHECK/);
  resetSchemaCache();await ensureSchema(db);
  assert.equal(db.sqlite.prepare('SELECT sail_number FROM boats WHERE id=?').get(boat.id).sail_number,'GER 012345');
  db.sqlite.close();resetSchemaCache();
});
