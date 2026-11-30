"""Erzeugt nachvollziehbare Abnahmeberichte erst nach erfolgreichen Testläufen."""
from pathlib import Path
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo
import json, html, base64, os, zipfile
root=Path(__file__).resolve().parents[2]
negative=Path(os.getenv('RMDSC_QA_NEGATIVE','/workspace/rmdsc-50-systemtest'))
regular=Path(os.getenv('RMDSC_QA_REGULAR','/workspace/rmdsc-50-regulaer'))
out=Path(os.getenv('RMDSC_QA_REPORT','/workspace/RMDSC-Nutzungspruefung.html'))
runs=[json.loads((d/'results.json').read_text()) for d in [negative,regular]]
for run in runs:
 assert len(run['results'])==50 and not run['errors']
 assert all(c['status']=='PASS' for c in run['results']), 'Erst vollständige erfolgreiche technische Läufe abwarten.'
n,r=runs
totals=Counter(c['fulfillment'] for c in r['results'])
fixed={11,16,18,20,23,24,31,36,37,39}
date=datetime.now(ZoneInfo('Europe/Berlin')).strftime('%d.%m.%Y')
method="""Alle 50 regulären Ziele wurden einzeln gegen den echten Worker mit isolierten
SQLite-D1-Testdaten geprüft und durch einen Browserlauf mit Screenshot je Fall
ergänzt. Hinzu kommen 50 Fehlbedienungen. Browser: Chromium mit 390 und 1440
Pixeln im Wechsel. Simulierte Geräte ersetzen keine Tests aller Handykameras
oder Browser. Alle Personen und Bilder sind synthetische Testdaten. Die Foto-Screenshots verwenden ein kleines technisches PNG; sie prüfen Zugriff und Anzeige, nicht Fotoqualität oder Kameraverhalten.

Ein technisches PASS bestätigt den geprüften Teil, nicht automatisch das ganze
Nutzerziel. Reale Resend-Zustellung wurde nicht durchgeführt, der Dienst wurde
nur im Test simuliert. Live fehlen die Mail-Bindings. OAuth und MCP wurden mit
einem Testclient tatsächlich durchlaufen; die persönliche ChatGPT-Verbindung
und Sprache wurden damit nicht nachgewiesen. Ein lokales SQLite-Backup wurde
mit Fotos und Konten wiederhergestellt; ein produktiver Cloudflare-Restore
wurde nicht ausgeführt."""
gaps="""1. **P1 – Mailversand:** Resend-Schlüssel, verifizierten Absender und APP_ORIGIN einrichten; echte Reset-Mail prüfen (RU03).
2. **P1 – ChatGPT:** Persönlichen OAuth-Zugang verbinden und Lesen, Reparatur/Einkauf sowie Kinderanmeldung im echten ChatGPT-Client prüfen (RU48–RU50).
3. **P1 – Trainingsabsagen:** Sichtbaren Absagestatus und aktive Benachrichtigung mit erhaltener Anmeldehistorie ergänzen (RU15).
4. **P2 – Anwesenheit:** Tatsächliche Anwesenheit zusätzlich zur Anmeldung erfassen. Dies ist zusätzlicher Alltagsbedarf gegenüber der bisherigen Anmeldungsfunktion (RU19).
5. **P2 – Betrieb:** D1-Export und Probe-Restore in einer separaten Cloudflare-Testdatenbank ausführen (RU47)."""
fixtext="""Vorher zeigten neun API-Szenarien tatsächliche Fehler: Leerzeichen als
Boots-/Gruppen-/Werkstatt-/Termintitel, unmögliche Zuordnungsdaten, still
normalisierte ungültige oder mehrdeutige Terminzeiten, Text statt echter
Boolean-Auswahl, fehlende Bildkennung beim älteren Uploadweg und Wiederanlage
einer gelöschten Person. Ein weiterer Fehler wurde im Browser gefunden:
Ein Doppelklick konnte eine Trainingsanmeldung sofort wieder zurücknehmen.
Alle zehn Fehlerszenarien sind korrigiert und erneut erfolgreich geprüft.
Zusätzliche Fehler in Testselektoren (Navigationszähler und Suchfeldname)
waren keine App-Fehler und sind nicht als Produktkorrektur gezählt."""
md=['# 50 reguläre Nutzungsziele – Abnahme\n',f'Stand: {date}. **{totals["realisiert"]} realisiert, {totals["teilweise"]} teilweise, {totals["fehlt"]} fehlt.**\n',
'## Was Nutzer erreichen wollen\n',
'Eltern wollen ihr Kind, dessen Boot und passende Trainings zuverlässig organisieren. Trainer brauchen Gruppenkontakte und eine verlässliche Teilnehmerübersicht. Die Jugendleitung verwaltet Flotte, Material, Familien und Vereinsgeschichte. Admins brauchen persönliche Konten, nachvollziehbare Rechte und einen belastbaren Betrieb.\n',
'## Prüfverfahren und Grenzen\n',method+'\n',
'## Die 50 Nutzerziele\n','| ID | Rolle | Nutzerziel | Ergebnis | Einschränkung |\n|---|---|---|---|---|']
for c in r['results']:
 md.append(f'| RU{c["id"]:02} | {c["role"]} | {c["title"]} | {c["fulfillment"]} | {c.get("gap","Geprüfter Ablauf funktioniert.")} |')
md.extend(['\n## Priorisierte Lücken\n',gaps,'\n## Behobene Fehlbedienungen\n',fixtext,
'\n## Nachweise\n','Der gesamte automatisierte Testbestand umfasst 141 bestandene Tests. npm ci, npm test, Produktionsbuild und Worker-Dry-Run sind erfolgreich. Kataloge: tests/usability-cases.mjs und tests/regular-use-cases.mjs. Wiederholung: scripts/qa/README.md. Eigenständiger HTML-Bericht mit allen 100 Screenshots wird separat bereitgestellt.'])
(root/'docs/NUTZUNGSTEST-50.md').write_text('\n'.join(md))
md=['# 50 Fehlbedienungsfälle\n',f'Stand: {date}. Alle 50 Prüfungen nach den Korrekturen erfolgreich.\n',
'Ein Screenshot der App begleitet jeden Fall. Das Feld ui im technischen Ergebnis unterscheidet UI-Akzeptanzprüfungen von Ansichten nach API-Prüfungen. Letztere sind kein Nachweis einer kompletten UI-Interaktion.\n',
'| ID | Fehlbedienung | Erwartetes Verhalten | Vorheriges Produktproblem | Endstand |\n|---|---|---|---|---|']
for c in n['results']:
 md.append(f'| UC{c["id"]:02} | {c["title"]} | {c["expected"]} | {"Ja, behoben" if c["id"] in fixed else "Keines festgestellt"} | PASS |')
(root/'docs/FEHLBEDIENUNGSTEST-50.md').write_text('\n'.join(md))
esc=html.escape
css="""body{font:16px/1.6 system-ui;background:#edf4f6;color:#17394e;margin:auto;max-width:1150px;padding:25px}header,article,.summary{background:white;padding:24px;border-radius:16px;margin:20px 0}h1,h2,h3{line-height:1.25}nav{position:sticky;top:0;background:#edf4f6;padding:12px;z-index:2;display:flex;gap:12px;flex-wrap:wrap}input,select{font:inherit;padding:10px;max-width:100%}.tag{display:inline-block;background:#e3f3e8;color:#1c6146;padding:5px 10px;border-radius:7px}.teilweise{background:#fff1ce;color:#795700}.fehlt{background:#ffe0dd;color:#963f34}img{max-width:100%;height:auto}details>summary{cursor:pointer;font-weight:600}small{color:#526f7e}@media print{nav{display:none}}"""
parts=['<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RMDSC · 100 Nutzungstests</title><style>'+css+'</style>',
f'<header><p>RMDSC · Qualität und Alltag · {date}</p><h1>100 Szenarien, echte Nutzerziele</h1><p><strong>Regulär: {totals["realisiert"]} realisiert · {totals["teilweise"]} teilweise · {totals["fehlt"]} fehlt.</strong><br>50 Fehlbedienungsprüfungen erfolgreich nach Korrektur von zehn Fehlerszenarien. Gesamter automatisierter Testbestand: 141 Tests bestanden.</p><p>Technisches PASS bestätigt den geprüften Teil. Ein unvollständiges Nutzerziel bleibt ausdrücklich teilweise oder fehlend.</p></header>',
'<section class="summary"><h2>Prüfverfahren und Grenzen</h2><p>'+esc(method).replace('\n\n','</p><p>')+'</p><h2>Wichtigste Lücken</h2><p>Mailversand einrichten · ChatGPT persönlich verbinden · Trainingsabsagen mit Benachrichtigung · tatsächliche Anwesenheitserfassung · produktiven Backup-Restore proben.</p></section>',
'<nav><input id="q" aria-label="Tests durchsuchen" placeholder="Nutzerziel oder Stichwort …"><select id="filter" aria-label="Ergebnisfilter"><option value="all">Alle 100 Fälle</option><option value="regular">Reguläre Nutzung</option><option value="negative">Fehlbedienung</option><option value="teilweise">Teilweise nutzbar</option><option value="fehlt">Fehlende Funktion</option><option value="fixed">Behobene Probleme</option></select></nav>']
for kind,run,d,prefix in [('regular',r,regular,'RU'),('negative',n,negative,'UC')]:
 for c in run['results']:
  flag=kind=='negative' and c['id'] in fixed; goal=c.get('fulfillment','Fehlbedienung bestanden')
  pic=base64.b64encode((d/'screenshots'/c['file']).read_bytes()).decode()
  errors=' / '.join(str(x['status'])+' · '+x['error'] for x in c['requests'] if x.get('error'))[-1000:]
  parts.append(f'<article data-kind="{kind}" data-result="{c.get("fulfillment","")}" data-fixed="{str(flag).lower()}"><h2>{prefix}{c["id"]:02} · {esc(c["title"])}</h2><p><span class="tag {c.get("fulfillment","")}">{esc(goal)}</span> '+('<span class="tag">Problem behoben</span>' if flag else '')+f'</p><p><strong>Ziel:</strong> {esc(c["expected"])}</p><p><strong>Prüfung:</strong> {esc(c["ui"])} · Technischer Endstand {c["status"]}.</p>'+('<p><strong>Offen:</strong> '+esc(c['gap'])+'</p>' if c.get('gap') else '')+('<p><small>Beobachtete Testantworten: '+esc(errors)+'</small></p>' if errors else '')+f'<details><summary>Screenshot ansehen</summary><img loading="lazy" alt="Screenshot {prefix}{c["id"]}" src="data:image/png;base64,{pic}"></details></article>')
parts.append("""<script>const q=document.querySelector("#q"),f=document.querySelector("#filter");function update(){for(const c of document.querySelectorAll("article")){const v=f.value;c.hidden=!(c.textContent.toLocaleLowerCase("de").includes(q.value.toLocaleLowerCase("de"))&&(v==="all"||c.dataset.kind===v||c.dataset.result===v||(v==="fixed"&&c.dataset.fixed==="true")))}}q.addEventListener("input",update);f.addEventListener("change",update);</script></html>""")
out.write_text(''.join(parts))
with zipfile.ZipFile(out.with_suffix('.zip'),'w',zipfile.ZIP_DEFLATED) as z:
 z.write(out,out.name)
 for d,prefix in [(negative,'Fehlbedienung'),(regular,'Regulaer')]:
  z.write(d/'results.json',prefix+'/results.json')
  for c in json.loads((d/'results.json').read_text())['results']:z.write(d/'screenshots'/c['file'],prefix+'/screenshots/'+c['file'])
print(json.dumps({'negative':50,'regular':50,'goals':dict(totals),'report':str(out)},ensure_ascii=False))
