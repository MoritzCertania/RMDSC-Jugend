import {createServer} from 'node:https';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright-core/index.mjs';
import worker from '../../worker/index.ts';
import {createUsabilityFixture} from '../../tests/usability-cases.mjs';
const root=resolve(import.meta.dirname,'../..'),base='https://127.0.0.1:5434',out='/workspace/rmdsc-training-fertig';
const f=await createUsabilityFixture(base),results=[],errors=[],sent=[],originalFetch=globalThis.fetch;
await f.sql("UPDATE events SET starts_at=?1,ends_at=?2 WHERE id='past'",new Date(Date.now()-600000).toISOString(),new Date(Date.now()+3000000).toISOString()).run();
globalThis.fetch=async(url,init)=>{if(url==='https://api.resend.com/emails'){sent.push(JSON.parse(init.body));return new Response('{"id":"TEST-local-mail-only"}')}return originalFetch(url,init)};
const server=createServer({key:await readFile('/tmp/rmdsc-ui.key'),cert:await readFile('/tmp/rmdsc-ui.crt')},async(req,res)=>{
 try{
  if(/^\/(api|oauth|mcp|\.well-known)(\/|$)/.test(req.url)){const chunks=[];for await(const c of req)chunks.push(c);const r=await worker.fetch(new Request(base+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),f.env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return}
  const p=new URL(req.url,base).pathname,file=p==='/'?'/index.html':p;res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.png':'image/png'})[extname(file)]||'text/html');res.end(await readFile(root+'/dist'+file));
 }catch(e){res.statusCode=500;res.end(e.message)}
});
await new Promise(r=>server.listen(5434,'127.0.0.1',r));await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
async function page(actor,width){const c=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:960},locale:'de-DE',timezoneId:'Europe/Berlin'});await c.addCookies([{name:'__Host-rmdsc',value:f.tokens[actor],url:base,secure:true,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.locator('.shell').waitFor();return p}
async function nav(p,label){await p.locator('.shell').waitFor();if(await p.getByRole('button',{name:'Menü',exact:true}).isVisible())await p.getByRole('button',{name:'Menü',exact:true}).click();await p.locator('.sidebar').getByRole('button',{name:new RegExp('^'+label+'(?:\\s*\\d+)?$')}).click();await p.waitForTimeout(350)}
async function event(p,name){await nav(p,'Kalender');await p.getByRole('button',{name:'Liste',exact:true}).click();for(let i=0;i<3&&!await p.getByRole('heading',{name:new RegExp(name+'$')}).count();i++)await p.getByRole('button',{name:'Nächster Monat',exact:true}).click();await p.getByRole('heading',{name:new RegExp(name+'$')}).click()}
async function step(p,title,fn){const id=results.length+1;let status='PASS',detail='';try{await fn();await p.waitForTimeout(600)}catch(e){status='FAIL';detail=e.message.slice(0,1300)}const file=String(id).padStart(2,'0')+'.png';await p.screenshot({path:out+'/'+file,fullPage:true});results.push({id,title,status,detail,file});await writeFile(out+'/results.json',JSON.stringify({results,errors,mail_simulated:true},null,2));console.log(id+' '+status+' '+title+(detail?' :: '+detail.slice(0,160):''));if(status==='FAIL')throw new Error(title)}
try{
 const parent=await page('pa',390),trainer=await page('ta',1440),admin=await page('admin',1440),other=await page('pb',390);
 await step(parent,'Eltern melden eigenes Kind an',async()=>{await event(parent,'TEST Training A');await parent.getByRole('button',{name:'Zum Training anmelden',exact:true}).click();await parent.locator('.training-signup').getByText('Angemeldet',{exact:true}).waitFor()});
 await step(trainer,'Trainer sagt Termin mit Grund ab',async()=>{await event(trainer,'TEST Training A');await trainer.getByRole('button',{name:'Termin absagen',exact:true}).click();await trainer.getByLabel('Absagegrund').fill('TEST Sturmwarnung');await trainer.getByRole('button',{name:'Absage bestätigen',exact:true}).click();await trainer.getByText('Dieser Termin ist abgesagt.',{exact:false}).waitFor()});
 await step(parent,'Absage nach Reload; Anmeldung bleibt erhalten',async()=>{await parent.reload();await event(parent,'TEST Training A');await parent.getByText('TEST Sturmwarnung',{exact:true}).waitFor();assert.equal(await parent.locator('.training-signup').getByRole('button',{name:'Abmelden',exact:true}).isDisabled(),true);assert.equal((await f.data('pa')).training_registrations[0].status,'registered')});
 await parent.keyboard.press('Escape');
 await step(parent,'Eigene Benachrichtigung lesen',async()=>{await parent.getByRole('button',{name:/^Benachrichtigungen \(/}).click();await parent.getByRole('heading',{name:'Abgesagt: TEST Training A',exact:true}).waitFor();await parent.getByRole('button',{name:'Als gelesen markieren',exact:true}).click();await parent.getByText('Gelesen',{exact:true}).waitFor()});
 await step(other,'Andere Familie bekommt keine Benachrichtigung',async()=>{await other.getByRole('button',{name:/^Benachrichtigungen \(/}).click();await other.getByText('Noch keine Benachrichtigungen.',{exact:true}).waitFor()});
 await step(trainer,'Absage zurücknehmen',async()=>{trainer.once('dialog',d=>d.accept());await trainer.getByRole('button',{name:'Absage zurücknehmen',exact:true}).click();await trainer.getByRole('button',{name:'Termin absagen',exact:true}).waitFor()});
 await trainer.keyboard.press('Escape');
 await step(trainer,'Tatsächliche Anwesenheit erfassen',async()=>{await event(trainer,'TEST Vergangenes Training');await trainer.getByLabel('Anwesenheit für TEST Kind A').selectOption('present');await trainer.waitForTimeout(350);assert.equal((await f.data('ta')).training_attendance[0].status,'present')});
 await step(parent,'Eltern sehen eigenen Anwesenheitsstatus ohne Schreibrecht',async()=>{await parent.reload();await event(parent,'TEST Vergangenes Training');await parent.getByText('Anwesend',{exact:true}).waitFor();assert.equal(await parent.getByLabel('Anwesenheit für TEST Kind A').count(),0)});
 await step(admin,'Admin sieht fehlende Mail-Konfiguration und Warteschlange',async()=>{await nav(admin,'Verwaltung');await admin.getByRole('heading',{name:'E-Mail & Versand',exact:true}).waitFor();await admin.getByText(/noch nicht vollständig eingerichtet/).waitFor();assert.equal(await admin.getByRole('button',{name:'Test-E-Mail an mich',exact:true}).isDisabled(),true)});
 Object.assign(f.env,{APP_ORIGIN:base,RESEND_API_KEY:'TEST-NO-REAL-DELIVERY',MAIL_FROM:'TEST Verein <test@example.invalid>'});
 await step(admin,'Vorgemerkten Versand im Test abarbeiten',async()=>{await admin.getByRole('button',{name:'Status aktualisieren',exact:true}).click();await admin.getByRole('button',{name:'Versand erneut prüfen',exact:true}).click();await admin.getByRole('button',{name:'Status aktualisieren',exact:true}).click();assert.equal(sent.length,2);assert.ok(sent.every(m=>m.to[0]!=='pb@example.invalid'))});
 await step(admin,'Test-E-Mail geht ausschließlich an Admin',async()=>{await admin.getByRole('button',{name:'Test-E-Mail an mich',exact:true}).click();await admin.getByText(/Maildienst hat die Test-E-Mail angenommen/).waitFor();assert.deepEqual(sent.at(-1).to,['admin@example.invalid'])});
 await parent.keyboard.press('Escape');
 await step(parent,'Ansichten bei Handy-, Tablet- und Desktopbreiten',async()=>{await nav(parent,'Benachrichtigungen');for(const width of [320,390,820,1440]){await parent.setViewportSize({width,height:960});await parent.waitForTimeout(350);assert.ok(await parent.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Überlauf bei '+width)}});
 assert.deepEqual(errors,[]);console.log('12 UI-Schritte bestanden. Keine realen E-Mails versandt; keine Laufzeitfehler.');
}finally{await writeFile(out+'/results.json',JSON.stringify({results,errors,mail_simulated:true},null,2));await browser.close();server.close();f.close();globalThis.fetch=originalFetch}
