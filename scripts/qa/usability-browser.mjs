// Ausführung: node scripts/qa/usability-browser.mjs
// Benötigt Chromium, playwright-core und ein lokales, selbstsigniertes Testzertifikat.
// Keine Produktionsdaten. Alle API- und UI-Aktionen gehen an denselben echten Worker.
import {createServer} from 'node:https';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import worker from '../../worker/index.ts';
import {usabilityCases,createUsabilityFixture} from '../../tests/usability-cases.mjs';
import {regularUseCases} from '../../tests/regular-use-cases.mjs';
import {regularViews} from './regular-browser-views.mjs';
const regular=process.env.RMDSC_QA_MODE==='regular',scenarios=regular?regularUseCases:usabilityCases;
const {chromium}=await import(process.env.RMDSC_PLAYWRIGHT||'/opt/codex/cua_node/lib/node_modules/playwright-core/index.mjs');
const root=resolve(import.meta.dirname,'../..'),out=process.env.RMDSC_QA_OUT||(regular?'/workspace/rmdsc-50-regulaer':'/workspace/rmdsc-50-systemtest'),base='https://127.0.0.1:5433';
const selected=process.env.RMDSC_QA_CASES?.split(',').map(Number);
const previous=selected?JSON.parse(await readFile(out+'/results.json','utf8')):{results:[],errors:[]};
const results=previous.results.filter(c=>!selected?.includes(c.id)),errors=previous.errors.filter(e=>!selected?.includes(e.case));let active;
await mkdir(out+'/screenshots',{recursive:true});
const server=createServer({key:await readFile(process.env.RMDSC_TEST_KEY||'/tmp/rmdsc-ui.key'),cert:await readFile(process.env.RMDSC_TEST_CERT||'/tmp/rmdsc-ui.crt')},async(req,res)=>{
 try{
  if(/^\/(api|oauth|mcp|\.well-known)(\/|$)/.test(req.url)){
   const chunks=[];for await(const b of req)chunks.push(b);
   const r=await worker.fetch(new Request(base+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),active.env);
   const data=r.headers.get('content-type')?.includes('json')?await r.clone().json():null;
   active.history.push({path:req.url.split('?')[0],status:r.status,error:data?.error||null});
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  const p=new URL(req.url,base).pathname,f=p==='/'?'/index.html':p;
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.png':'image/png'})[extname(f)]||'text/html');
  res.end(await readFile(root+'/dist'+f));
 }catch(e){res.statusCode=500;res.end(e.message)}
});
await new Promise(r=>server.listen(5433,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.RMDSC_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const labels={settings:'Verwaltung',profile:'Mein Profil',boats:'Bootsflotte',groups:'Menschen & Gruppen',assignments:'Bootsflotte',workshop:'Werkstatt',parts:'Bootsflotte',photos:'Bootsflotte',people:'Menschen & Gruppen',events:'Kalender',training:'Kalender',shopping:'Einkauf & Material',chat:'ChatGPT',regattas:'Regatta-Logbuch'};
async function nav(p,label){await p.locator('.shell').waitFor();if(await p.getByRole('button',{name:'Menü',exact:true}).isVisible())await p.getByRole('button',{name:'Menü',exact:true}).click();await p.locator('.sidebar').getByRole('button',{name:new RegExp('^'+label+'(?:\\s*\\d+)?$')}).click();await p.waitForTimeout(350)}
const dialog=p=>p.getByRole('dialog').first();
async function save(p){await dialog(p).getByRole('button',{name:'Speichern',exact:true}).click()}
async function error(p,re){await p.locator('.toast.error').filter({hasText:re}).waitFor()}
async function boat(p){await nav(p,'Bootsflotte');await p.getByRole('heading',{name:'Opti 1',exact:true}).click()}
async function person(p,name='TEST Kind A'){await nav(p,'Menschen & Gruppen');await p.getByRole('heading',{name,exact:true}).click()}
async function newBoat(p){await nav(p,'Bootsflotte');await p.getByRole('button',{name:'Boot anlegen',exact:true}).click()}
async function assignment(p){await boat(p);await p.getByRole('button',{name:'Zuordnung',exact:true}).click();await p.getByRole('button',{name:'Zuordnung anlegen',exact:true}).click()}
async function newEvent(p,f,title='TEST Neuer Termin'){
 await nav(p,'Kalender');await p.getByRole('button',{name:'Termin anlegen',exact:true}).click();
 await p.getByLabel('Titel',{exact:true}).fill(title);
 await p.getByLabel('Startdatum').fill(f.start.slice(0,10));await p.getByLabel('Enddatum').fill(f.start.slice(0,10));
 await p.getByLabel('Startzeit').fill('10:00');await p.getByLabel('Endzeit').fill('12:00');
 await p.getByLabel('Ort',{exact:true}).fill('TEST Ort');await p.getByLabel('Gruppe',{exact:true}).selectOption(f.ga);await p.getByLabel('Zuständiger Trainer').selectOption('ta');
}
async function training(p,f,title='TEST Training A'){
 await nav(p,'Kalender');await p.getByRole('button',{name:'Liste',exact:true}).click();
 for(let i=0;i<3 && !await p.getByRole('heading',{name:title,exact:true}).count();i++)await p.getByRole('button',{name:'Nächster Monat',exact:true}).click();
 await p.getByRole('heading',{name:title,exact:true}).click();
}
const UI={
 1:async(p,f)=>{await p.getByLabel('E-Mail-Adresse oder Benutzername').fill('admin@example.invalid');await p.getByLabel('Passwort',{exact:true}).fill('falsch');await p.getByRole('button',{name:'Sicher anmelden'}).click();await p.getByText('E-Mail oder Passwort ist falsch.',{exact:true}).waitFor()},
 2:async(p,f)=>{await p.getByLabel('E-Mail-Adresse oder Benutzername').fill('  ADMIN@EXAMPLE.INVALID  ');await p.getByLabel('Passwort',{exact:true}).fill(f.PW);await p.getByRole('button',{name:'Sicher anmelden'}).click();await p.getByRole('heading',{name:'Alles an einem Steg.'}).waitFor()},
 3:async p=>{await p.getByRole('button',{name:'Sicher anmelden'}).click();assert.equal(await p.getByLabel('E-Mail-Adresse oder Benutzername').evaluate(e=>e.validity.valueMissing),true)},
 6:async(p,f)=>{const a=await f.good(f.call('/api/admin',{action:'link',id:'admin'}));await p.goto(a.link);await p.getByRole('heading',{name:'Dein neues Passwort'}).waitFor();await p.getByLabel('Passwort',{exact:true}).fill('kurz');await p.getByRole('button',{name:'Passwort speichern'}).click();assert.equal(await p.getByLabel('Passwort',{exact:true}).evaluate(e=>e.validity.tooShort||e.value.length<e.minLength),true)},
 7:async(p,f)=>{await p.goto(f.inviteLink);await p.getByText(/Der Link ist abgelaufen oder wurde bereits benutzt/).waitFor()},
 8:async p=>{await nav(p,'Menschen & Gruppen');assert.equal(await p.getByRole('button',{name:'Verwaltung',exact:true}).count(),0)},
 9:async p=>{await nav(p,'Verwaltung');await p.locator('.account').filter({hasText:'admin@example.invalid'}).waitFor();assert.equal(await p.locator('.account').filter({hasText:'admin@example.invalid'}).getByRole('button',{name:'Verwalten',exact:true}).count(),0)},
 11:async p=>{await newBoat(p);await p.getByLabel('Bootsname',{exact:true}).fill('   ');await save(p);await error(p,/Bootsname/)},
 12:async p=>{await newBoat(p);await p.getByLabel('Bootsname',{exact:true}).fill('TEST Doppelnummer');await p.getByLabel('Interne Bootsnummer').fill('1');await save(p);await error(p,/Bootsnummer ist schon vergeben/)},
 13:async p=>{await newBoat(p);await p.getByLabel('Bootsname',{exact:true}).fill('TEST Segelnummer');await p.getByLabel('Segelnummer (optional)').fill('GER 1234');await save(p);assert.equal(await p.getByLabel('Segelnummer (optional)').evaluate(e=>e.validity.patternMismatch),true)},
 14:async p=>{await boat(p);assert.equal(await p.getByLabel('Segelnummer (optional)').inputValue(),'GER 000001')},
 16:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('button',{name:'Gruppe',exact:true}).click();await p.getByLabel('Gruppenname').fill('   ');await save(p);await error(p,/Gruppenname/)},
 18:async p=>{await assignment(p)},
 19:async(p,f)=>{await assignment(p);await p.getByLabel('Boot',{exact:true}).selectOption(f.bb);await p.getByLabel('Kind',{exact:true}).selectOption('ca');await p.getByLabel('Von',{exact:true}).fill('2030-01-01');await p.getByLabel('Bis',{exact:true}).fill('2030-01-02');await save(p);await error(p,/überschneiden/)},
 20:async(p,f)=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:'Arbeit hinzufügen'}).click();await p.getByLabel('Boot',{exact:true}).selectOption(f.ba);await p.getByLabel('Werkstattarbeit',{exact:true}).fill('   ');await save(p);await error(p,/Werkstattarbeit/)},
 22:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:'Erledigt',exact:true}).click();assert.equal(await p.locator('.job').count(),1)},
 23:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:/TEST Reparatur/}).click();assert.equal(await p.getByLabel('Erledigt',{exact:true}).isChecked(),false)},
 24:async p=>{await boat(p);await p.locator('.photo-dropzone input[type=file]').first().setInputFiles({name:'TEST-falsch.jpg',mimeType:'image/jpeg',buffer:Buffer.from('kein Foto')});await p.getByRole('alert').filter({hasText:/Dieses Foto kann nicht geöffnet/}).waitFor()},
 25:async p=>{await person(p);await p.locator('.photo-dropzone input[type=file]').first().setInputFiles({name:'TEST-Bild.png',mimeType:'image/png',buffer:Buffer.from('TEST-Bild')});await p.getByRole('alert').filter({hasText:/Bestätige zuerst/}).waitFor()},
 26:async p=>{await nav(p,'Menschen & Gruppen');assert.equal(await p.getByRole('heading',{name:'TEST Kind A',exact:true}).count(),0);await p.getByRole('heading',{name:'TEST Kind B',exact:true}).waitFor()},
 27:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('button',{name:'Person hinzufügen'}).click();await p.getByLabel('Vorname',{exact:true}).fill('TEST');await p.getByLabel('Nachname',{exact:true}).fill('   ');await save(p);await error(p,/Vorname und Nachname/)},
 28:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('button',{name:'Person hinzufügen'}).click();await p.getByLabel('Vorname',{exact:true}).fill('TEST');await p.getByLabel('Nachname',{exact:true}).fill('Kontakt');await p.getByLabel('E-Mail-Adresse',{exact:true}).fill('keine-email');await save(p);assert.equal(await p.getByLabel('E-Mail-Adresse',{exact:true}).evaluate(e=>e.validity.typeMismatch),true)},
 29:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('button',{name:'Person hinzufügen'}).click();await p.getByLabel('Vorname',{exact:true}).fill('TEST');await p.getByLabel('Nachname',{exact:true}).fill('Kontakt');await p.getByLabel('Telefonnummer',{exact:true}).fill('1'.repeat(61));await save(p);await error(p,/Kontaktangaben sind zu lang/)},
 30:async p=>{await person(p);assert.equal(await p.getByRole('checkbox',{name:'TEST Kind B',exact:true}).count(),0)},
 31:async(p,f)=>{await person(p,'TEST Mitglied');await f.good(f.call('/api/delete',{table:'people',id:'member'}));await p.getByLabel('Nachname',{exact:true}).fill('Veraltet');await save(p);await error(p,/inzwischen gelöscht/);assert.equal((await f.sql("SELECT count(*) n FROM people WHERE id='member'").first()).n,0)},
 33:async p=>{await nav(p,'Verwaltung');await p.locator('.account').filter({hasText:'ta@example.invalid'}).getByRole('button',{name:'Verwalten'}).click();await p.getByLabel('Kontorolle').selectOption('parent');await save(p);await error(p,/Kontorolle passt nicht/)},
 34:async(p,f)=>{await nav(p,'Kalender');await p.getByRole('button',{name:'Liste',exact:true}).click();await p.getByRole('button',{name:'Nächster Monat',exact:true}).click();assert.equal(await p.getByRole('heading',{name:'TEST Training B',exact:true}).count(),0)},
 35:async(p,f)=>{await newEvent(p,f);await p.getByLabel('Endzeit').fill('09:00');await save(p);await error(p,/Ende muss nach dem Beginn/)},
 36:async(p,f)=>{await newEvent(p,f,'   ');await save(p);await error(p,/Termintitel/)},
 37:async(p,f)=>{await newEvent(p,f);await p.getByLabel('Startdatum').fill('2027-03-28');await p.getByLabel('Enddatum').fill('2027-03-28');await p.getByLabel('Startzeit').fill('02:30');await p.getByLabel('Endzeit').fill('04:00');await save(p);await error(p,/Uhrzeit existiert/)},
 38:async(p,f)=>{await newEvent(p,f);assert.equal(await p.getByLabel('Zuständiger Trainer').locator('option[value=tb]').count(),0)},
 39:async(p,f)=>{await training(p,f);await p.getByRole('button',{name:'Zum Training anmelden',exact:true}).dblclick({delay:80});await p.waitForTimeout(600);assert.equal((await f.sql("SELECT status FROM training_registrations WHERE event_id='ea' AND child_id='ca'").first()).status,'registered');await p.locator('.training-signup').getByText('Angemeldet',{exact:true}).waitFor()},
 40:async(p,f)=>{await nav(p,'Kalender');await p.getByRole('button',{name:'Liste',exact:true}).click();await p.getByRole('button',{name:'Nächster Monat',exact:true}).click();assert.equal(await p.getByRole('heading',{name:'TEST Training B',exact:true}).count(),0)},
 41:async(p,f)=>{await f.sql("UPDATE events SET starts_at=?1,ends_at=?2 WHERE id='past'",new Date(Date.now()-7200000).toISOString(),new Date(Date.now()-3600000).toISOString()).run();await p.reload();await training(p,f,'TEST Vergangenes Training');assert.equal(await p.getByRole('button',{name:'Zum Training anmelden',exact:true}).isDisabled(),true)},
 42:async p=>{await nav(p,'Einkauf & Material');await p.getByRole('button',{name:'Bedarf hinzufügen'}).click();await p.getByLabel('Bezeichnung',{exact:true}).fill('   ');await p.getByRole('button',{name:'Bedarf speichern'}).click();await p.getByRole('status').filter({hasText:/Einkaufstitel/}).waitFor()},
 43:async p=>{await nav(p,'Einkauf & Material');await p.getByRole('button',{name:/^Geliefert 1$/}).click();await p.getByRole('heading',{name:'2 Stück · TEST Material',exact:true}).waitFor()},
 44:async p=>{await nav(p,'Einkauf & Material');assert.equal(await p.getByRole('button',{name:/Als bestellt markieren/}).count(),0)},
 45:async p=>{await nav(p,'Einkauf & Material');assert.equal(await p.locator('.shopping-item').count(),0)},
 46:async(p,f)=>{await f.need();await p.reload();await nav(p,'Einkauf & Material');await p.getByRole('button',{name:'Bearbeiten',exact:true}).click();const row=(await f.data()).shopping_items[0];await f.good(f.call('/api/delete',{table:'shopping_items',id:row.id}));await p.getByLabel('Bezeichnung',{exact:true}).fill('TEST Veraltet');await p.getByRole('button',{name:'Bedarf speichern'}).click();await p.getByRole('status').filter({hasText:/Eintrag nicht gefunden/}).waitFor()},
 50:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:/TEST Eingefügter Text/}).click();assert.match(await p.getByLabel('Notiz',{exact:true}).inputValue(),/<script>/);assert.equal(await p.evaluate(()=>window.__rmdscXss),undefined);assert.equal(await p.locator('img[src=x]').count(),0)},
};
const activeUI=regular?regularViews({nav,boat,person,training}):UI;
try{
 for(const c of scenarios.filter(c=>!selected||selected.includes(c.id))){
  active=await createUsabilityFixture(base);const f=active;let ctx,p,status='PASS',detail='',api='PASS',ui='Ansicht nach API-Prüfung';const beforeErrors=errors.length;
  const actor=regular?c.actor:([8,39,40,41,44,45].includes(c.id)?'pa':c.id===26?'pb':c.id===34?'ta':c.id===32?'pa':'admin');
  try{
   try{await c.run(f)}catch(e){api='FAIL';throw e}
   ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:c.id%2?390:1440,height:960}});
   if(regular?(actor&&![2,3].includes(c.id)):![1,2,3,4,5,7].includes(c.id))await ctx.addCookies([{name:'__Host-rmdsc',value:f.tokens[actor],url:base,secure:true,httpOnly:true,sameSite:'Strict'}]);
   p=await ctx.newPage();p.setDefaultTimeout(6500);p.on('pageerror',e=>errors.push({case:c.id,message:e.message}));
   await p.goto(base);
   if(regular?[2,3].includes(c.id):[1,2,3,4,5,7,32].includes(c.id))await p.getByRole('heading',{name:'Willkommen an Bord'}).waitFor();
   else{await p.locator('.shell').waitFor();if(labels[c.area]&&!activeUI[c.id])await nav(p,actor==='pa'&&c.area==='settings'?'Menschen & Gruppen':labels[c.area])}
   if(activeUI[c.id]){ui='UI + API';await activeUI[c.id](p,f)}
   await p.waitForTimeout(600);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontales Scrollen');
   assert.equal(errors.length,beforeErrors,'JavaScript-Laufzeitfehler');
  }catch(e){status='FAIL';detail=e.message.slice(0,1500)}
  const file=(regular?'RU':'UC')+String(c.id).padStart(2,'0')+'.png';
  if(p)await p.screenshot({path:out+'/screenshots/'+file,fullPage:true});
  results.push({...c,run:undefined,status,api,ui,detail,file,requests:f.history});results.sort((a,b)=>a.id-b.id);
  await writeFile(out+'/results.json',JSON.stringify({mode:regular?'regulaer':'fehlbedienung',time:new Date().toISOString(),results,errors},null,2));
  console.log((regular?'RU':'UC')+String(c.id).padStart(2,'0')+' '+status+' '+c.title+(detail?' :: '+detail.slice(0,140):''));
  if(ctx)await ctx.close();f.close();
 }
}finally{await browser.close();server.close()}
console.log(results.filter(x=>x.status==='PASS').length+'/50 bestanden; '+errors.length+' Laufzeitfehler.');
process.exitCode=results.some(x=>x.status!=='PASS')?1:0;
