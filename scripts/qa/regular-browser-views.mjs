// UI-Akzeptanzprüfungen der regulären Nutzung. Die fachlichen API-Prüfungen und
// die getrennte Bewertung realisiert/teilweise/fehlt stehen im Fallkatalog.
import assert from 'node:assert/strict';
export function regularViews({nav,boat,person,training}){
 async function list(p,title='TEST Training A'){
  await nav(p,'Kalender');await p.getByRole('button',{name:'Liste',exact:true}).click();
  for(let i=0;i<3&&!await p.getByRole('heading',{name:title,exact:true}).count();i++)await p.getByRole('button',{name:'Nächster Monat',exact:true}).click();
 }
 async function enrolled(p,f){await training(p,f);await p.locator('.training-signup').getByText('Angemeldet',{exact:true}).waitFor()}
 async function lightbox(p,button){await p.getByRole('button',{name:button,exact:true}).click();await p.getByRole('dialog',{name:'Fotoansicht',exact:true}).waitFor();await p.locator('.lightbox img').evaluate(i=>i.decode());assert.ok(await p.locator('.lightbox img').evaluate(i=>i.naturalWidth>0))}
 return{
  1:async p=>{await person(p);assert.equal(await p.getByLabel('Vorname',{exact:true}).isDisabled(),true)},
  2:async(p,f)=>{await p.getByLabel('E-Mail-Adresse oder Benutzername').fill('pa@example.invalid');await p.getByLabel('Passwort',{exact:true}).fill(f.PW);await p.getByRole('button',{name:'Sicher anmelden'}).click();await p.locator('.shell').waitFor()},
  3:async p=>{await p.getByRole('button',{name:'Passwort vergessen?',exact:true}).click();await p.getByLabel('E-Mail-Adresse',{exact:true}).fill('pa@example.invalid');await p.getByRole('button',{name:'Reset-Link per E-Mail senden'}).waitFor()},
  4:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('heading',{name:'TEST Kind A',exact:true}).waitFor();assert.equal(await p.getByRole('heading',{name:'TEST Kind B',exact:true}).count(),0)},
  5:async p=>{await boat(p);assert.equal(await p.getByLabel('Segelnummer (optional)').inputValue(),'GER 000001')},
  6:async p=>{await list(p);await p.getByLabel('Gruppe filtern').selectOption({label:'ILCA'});await p.getByRole('heading',{name:'TEST Training A',exact:true}).waitFor()},
  7:async(p,f)=>{await training(p,f);assert.equal(await p.locator('.contact-links a[href^="tel:"]').count(),1);assert.equal(await p.locator('.contact-links a[href^="mailto:"]').count(),1)},
  8:enrolled,
  9:async(p,f)=>{await training(p,f);await p.getByRole('button',{name:'Zum Training anmelden',exact:true}).waitFor()},
  10:async(p,f)=>{await p.reload();await enrolled(p,f)},
  11:async p=>{await person(p);await lightbox(p,'Foto öffnen: Kinderfoto')},
  12:async p=>{await list(p);assert.equal(await p.getByRole('heading',{name:'TEST Training B',exact:true}).count(),0)},
  13:async p=>{await list(p,'TEST Eigenes Training');await p.getByRole('heading',{name:'TEST Eigenes Training',exact:true}).click()},
  14:async p=>{await list(p,'TEST Training verschoben');await p.getByRole('heading',{name:'TEST Training verschoben',exact:true}).click()},
  15:async(p,f)=>{await training(p,f);await p.getByText('Dieser Termin ist abgesagt.',{exact:false}).waitFor();await p.getByText('TEST Sturmwarnung',{exact:true}).waitFor()},
  16:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('heading',{name:'TEST Eltern A',exact:true}).waitFor();assert.equal(await p.getByRole('heading',{name:'TEST Eltern B',exact:true}).count(),0)},
  17:async p=>{await boat(p);await p.getByRole('button',{name:'Teile & Schäden',exact:true}).click()},
  18:enrolled,
  19:async(p,f)=>{await f.sql("UPDATE events SET starts_at=?1,ends_at=?2 WHERE id='past'",new Date(Date.now()-7200000).toISOString(),new Date(Date.now()-3600000).toISOString()).run();await p.reload();await training(p,f,'TEST Vergangenes Training');assert.equal(await p.getByLabel('Anwesenheit für TEST Kind A').inputValue(),'present')},
  20:async p=>{await nav(p,'Mein Profil');assert.equal(await p.getByLabel('Telefonnummer',{exact:true}).inputValue(),'0000 NEU')},
  21:async p=>{await nav(p,'Bootsflotte');await p.getByRole('heading',{name:'TEST Neuer Opti',exact:true}).click();await p.getByRole('button',{name:'Teile & Schäden',exact:true}).click();await p.getByText('Spriet',{exact:true}).waitFor()},
  22:async p=>{await nav(p,'Bootsflotte');await p.getByLabel('Bootstyp filtern').selectOption('ilca');await p.getByRole('heading',{name:'TEST Neuer ILCA',exact:true}).click();await p.getByRole('button',{name:'Teile & Schäden',exact:true}).click();await p.getByText('Mastunterteil',{exact:true}).waitFor();assert.equal(await p.getByText('Spriet',{exact:true}).count(),0)},
  23:async p=>{await nav(p,'Bootsflotte');await p.getByLabel('Bootstyp filtern').selectOption({label:'TEST 420er'});await p.getByRole('heading',{name:'TEST Neuer 420er',exact:true}).click();await p.getByRole('button',{name:'Teile & Schäden',exact:true}).click();await p.getByText('Fock',{exact:true}).waitFor()},
  24:async p=>{await nav(p,'Bootsflotte');await p.getByLabel('Boote suchen').fill('ger000001');assert.equal(await p.locator('.boat-card').count(),1)},
  25:async p=>{await boat(p);assert.equal(await p.getByLabel('Lagerplatz',{exact:true}).inputValue(),'TEST Halle B / Regal 4')},
  26:async p=>{await boat(p);await p.locator('.album-image').first().click();await p.getByRole('dialog',{name:'Fotoansicht',exact:true}).waitFor();await p.locator('.lightbox img').evaluate(i=>i.decode())},
  27:async(p,f)=>{await boat(p);await p.getByRole('button',{name:'Teile & Schäden',exact:true}).click();await p.getByText(f.part.name,{exact:true}).click();assert.equal(await p.getByLabel('Kurze Notiz',{exact:true}).inputValue(),'TEST Ruderbeschlag prüfen')},
  28:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:/TEST Beschlag prüfen/}).click()},
  29:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:'Erledigt',exact:true}).click();assert.equal(await p.locator('.job').count(),1)},
  30:async p=>{await person(p);await p.locator('.assignment').first().waitFor()},
  31:async p=>{await person(p);assert.equal(await p.getByRole('checkbox',{checked:true}).count(),2)},
  32:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('heading',{name:'TEST Kind A',exact:true}).waitFor();await p.getByRole('heading',{name:'TEST Kind B',exact:true}).waitFor()},
  33:async p=>{await person(p,'TEST Trainer A');assert.equal(await p.getByRole('checkbox',{checked:true}).count(),2)},
  34:async p=>{await nav(p,'Menschen & Gruppen');await p.locator('.group-pill').filter({hasText:'TEST ILCA Einstieg'}).click()},
  35:async p=>{await person(p);await lightbox(p,'Foto öffnen: TEST-Portrait')},
  36:async p=>{await boat(p);await p.getByRole('button',{name:'Einkauf',exact:true}).click();await p.getByRole('heading',{name:'2 Stück · TEST Material',exact:true}).waitFor()},
  37:async p=>{await nav(p,'Einkauf & Material');await p.getByText('Allgemeiner Vereinsbedarf',{exact:true}).waitFor()},
  38:async p=>{await nav(p,'Einkauf & Material');await p.getByRole('button',{name:/^Geliefert 1$/}).click();await p.getByRole('heading',{name:'2 Stück · TEST Material',exact:true}).waitFor()},
  39:async p=>{await nav(p,'Regatta-Logbuch');await p.locator('.regatta-card').click();await p.getByText('TEST Bericht ohne echte Personen',{exact:true}).waitFor()},
  40:async p=>{await nav(p,'Mein Profil');assert.equal(await p.getByLabel('Nachname',{exact:true}).inputValue(),'Adminmitglied')},
  41:async p=>{await nav(p,'Verwaltung');await p.locator('.account').filter({hasText:'new-parent@example.invalid'}).getByText(/Einladung offen/).waitFor()},
  42:async p=>{await nav(p,'Verwaltung');assert.equal(await p.locator('.admin-chips .badge').count(),2)},
  43:async p=>{await nav(p,'Verwaltung');await p.locator('.account').filter({hasText:'pa@example.invalid'}).getByText(/gesperrt/).waitFor()},
  44:async p=>{await nav(p,'Menschen & Gruppen');await p.getByRole('heading',{name:'TEST Eltern B',exact:true}).waitFor()},
  45:async p=>{await person(p,'TEST Korrigierter Name');assert.equal(await p.getByLabel('Telefonnummer',{exact:true}).inputValue(),'0000 TEST')},
  46:async p=>{await nav(p,'Verwaltung');await p.getByRole('button',{name:'Einstellungen bearbeiten',exact:true}).click();assert.equal(await p.getByLabel('Zusätzliche Datenschutzhinweise').inputValue(),'TEST Datenschutzhinweis')},
  49:async p=>{await nav(p,'Werkstatt');await p.getByRole('button',{name:/TEST Sprachauftrag/}).waitFor()},
  50:enrolled,
 };
}
