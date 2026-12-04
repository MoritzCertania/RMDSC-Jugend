import {createServer} from "node:https";
import {readFile,mkdir} from "node:fs/promises";
import {extname,resolve} from "node:path";
import assert from "node:assert/strict";
import worker from "../../worker/index.ts";
import {createUsabilityFixture} from "../../tests/usability-cases.mjs";
const {chromium}=await import(process.env.RMDSC_PLAYWRIGHT || "playwright");
const root=resolve(import.meta.dirname,"../..");
const port=Number(process.env.RMDSC_TEST_PORT||5436),base="https://127.0.0.1:"+port;
const fixture=await createUsabilityFixture(base);
const output=process.env.RMDSC_QA_OUT;
if(output)await mkdir(output,{recursive:true});
const errors=[];
const server=createServer({
  key:await readFile(process.env.RMDSC_TEST_KEY||"/tmp/rmdsc-ui.key"),
  cert:await readFile(process.env.RMDSC_TEST_CERT||"/tmp/rmdsc-ui.crt"),
},async(req,res)=>{
  try{
    if(/^\/(api|oauth|mcp|\.well-known)(\/|$)/.test(req.url)){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const response=await worker.fetch(new Request(base+req.url,{method:req.method,
        headers:req.headers,body:["GET","HEAD"].includes(req.method)?undefined:Buffer.concat(chunks)}),fixture.env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const pathname=new URL(req.url,base).pathname;
    const file=pathname==="/"?"/index.html":pathname;
    res.setHeader("Content-Type",({".js":"application/javascript",".css":"text/css",".png":"image/png"})[extname(file)]||"text/html");
    res.end(await readFile(root+"/dist"+file));
  }catch(e){res.statusCode=500;res.end(e.message)}
});
await new Promise(r=>server.listen(port,"127.0.0.1",r));
const browser=await chromium.launch({executablePath:process.env.RMDSC_CHROMIUM||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
async function open(width,actor){
  const c=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:900},locale:"de-DE"});
  if(actor)await c.addCookies([{name:"__Host-rmdsc",value:fixture.tokens[actor],url:base,secure:true,httpOnly:true,sameSite:"Strict"}]);
  const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(7500);
  return p;
}
async function viewAdmin(p){
  await p.goto(base);
  if(await p.getByRole("button",{name:"Menü",exact:true}).isVisible())await p.getByRole("button",{name:"Menü",exact:true}).click();
  await p.locator(".sidebar").getByRole("button",{name:"Verwaltung",exact:true}).click();
  await p.getByRole("heading",{name:"Vereinslinks für mehrere Anmeldungen"}).waitFor();
}
const syntheticPassword="Aa1!"+crypto.randomUUID();
async function fillInvitation(p,link,name,email,submit=true){
  await p.goto(link);
  await p.getByRole("heading",{name:"Vereinskonto anlegen",exact:true}).waitFor();
  await p.getByLabel("Vor- und Nachname").fill(name);
  await p.getByLabel("E-Mail-Adresse",{exact:true}).fill(email);
  await p.getByLabel("Passwort",{exact:true}).fill(syntheticPassword);
  if(submit)await p.getByRole("button",{name:"Konto anlegen",exact:true}).click();
}
try{
  const owner=await open(1440,"admin");await viewAdmin(owner);
  await owner.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
  await owner.getByLabel("Interner Name, z. B. WhatsApp Jugend").fill("Test WhatsApp Jugend");
  await owner.getByRole("button",{name:"Vereinslink erstellen",exact:true}).click();
  const linkField=owner.getByLabel("Neuer Vereinslink");
  await linkField.waitFor();const link=await linkField.inputValue();
  const tokenUrl=new URL(link);
  assert.match(tokenUrl.hash,/^#vereinslink=/);
  await owner.getByRole("button",{name:"Link kopieren",exact:true}).click();
  await owner.getByText("Link kopiert. Du kannst ihn jetzt in WhatsApp einfügen.").waitFor();
  assert.equal(await owner.evaluate(()=>navigator.clipboard.readText()),link);
  const a=await open(390),b=await open(1440);
  await fillInvitation(a,link,"Erste Testperson","erste-qa@example.invalid");
  await a.locator(".shell").waitFor();assert.equal(new URL(a.url()).hash,"");
  await fillInvitation(b,link,"Zweite Testperson","zweite-qa@example.invalid");
  await b.locator(".shell").waitFor();
  for(const p of [a,b]){
    const data=await p.evaluate(async()=>{const r=await fetch("/api/data");return r.json()});
    assert.equal(data.people.length,1);assert.equal(data.guardians.length,0);assert.equal(data.events.length,0);
    assert.equal(await p.getByRole("button",{name:"Verwaltung",exact:true}).count(),0);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await viewAdmin(owner);
  const row=owner.locator("details.group-invite-item",{hasText:"Test WhatsApp Jugend"});
  await row.getByText(/2 Anmeldungen/).waitFor();await row.locator("summary").click();
  await row.getByText("Erste Testperson",{exact:true}).waitFor();
  await row.getByText("Zweite Testperson",{exact:true}).waitFor();
  if(output){await owner.locator("section[aria-labelledby=group-invites-heading]").screenshot({path:output+"/verwaltung.png"})}
  const c=await open(390);await fillInvitation(c,link,"Dritte Testperson","dritte-qa@example.invalid",false);
  owner.once("dialog",d=>d.accept());
  await row.getByRole("button",{name:"Link deaktivieren",exact:true}).click();
  await row.getByText(/2 Anmeldungen · Deaktiviert/).waitFor();
  await c.getByRole("button",{name:"Konto anlegen",exact:true}).click();
  await c.getByRole("status").getByText("Dieser Vereinseinladungslink ist nicht mehr gültig.").waitFor();
  assert.equal(await a.evaluate(async()=> (await fetch("/api/data")).status),200);
  assert.equal(await b.evaluate(async()=> (await fetch("/api/data")).status),200);
  owner.once("dialog",d=>d.accept());
  await row.locator(".account",{hasText:"Erste Testperson"}).getByRole("button",{name:"Konto sperren",exact:true}).click();
  await row.locator(".account",{hasText:"Erste Testperson"}).getByText("Gesperrt",{exact:true}).waitFor();
  assert.equal(await a.evaluate(async()=> (await fetch("/api/data")).status),401);
  assert.equal(await b.evaluate(async()=> (await fetch("/api/data")).status),200);
  assert.deepEqual(errors,[]);
  console.log("Browser-Flow bestanden: kopieren, zwei Registrierungen, eingeschränkte Sicht, dauerhafte Zuordnung, Link deaktivieren, einzelnes Konto sperren. Keine Daten oder E-Mails in Produktion.");
}finally{await browser.close();server.close();fixture.close()}
