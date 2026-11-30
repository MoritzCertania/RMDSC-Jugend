import {test} from 'node:test';
import {createUsabilityFixture} from './usability-cases.mjs';
import {regularUseCases} from './regular-use-cases.mjs';
// PASS bedeutet: der beschriebene technische Teil wurde geprüft. Die fachliche
// Vollständigkeit steht separat in fulfillment/gap und im Nutzungsbericht.
for(const c of regularUseCases)test('RU'+String(c.id).padStart(2,'0')+' ['+c.fulfillment+']: '+c.title,async t=>{
 const f=await createUsabilityFixture();t.after(()=>f.close());await c.run(f);
});
