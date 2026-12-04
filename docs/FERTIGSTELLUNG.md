# Ergänzungen für den Vereinsbetrieb

Diese Version ergänzt die zuvor offenen fachlichen Funktionen:

- Ein Termin kann abgesagt und eine Absage zurückgenommen werden. Grund,
  Status und Versionsnummer bleiben gespeichert; bestehende Anmeldungen gehen
  nicht verloren. Kalender und Termindialog zeigen den Status.
- Betroffene aktive Eltern-/Trainerkonten erhalten persönliche Hinweise in
  der App. Fremde Familien bekommen keine Hinweise. Hinweise können einzeln
  oder gesammelt als gelesen markiert werden.
- Anwesenheit ist getrennt von der Anmeldung erfassbar: anwesend, nicht
  anwesend, entschuldigt oder zurückgesetzt. Leitung und zuständige Trainer
  erfassen ab 30 Minuten vor Beginn; Eltern sehen nur ihre eigenen Kinder.
- Absage-E-Mails werden dauerhaft vorgemerkt. Ein Cron prüft alle fünf
  Minuten. Lease, Versionsprüfung, aktuelle Gruppenrechte, Rückoff und
  Resend-Idempotenzschlüssel schützen vor parallelem oder veraltetem Versand.
  Alte unklare Versuche werden zur Prüfung angehalten.
- Admins sehen Versandkonfiguration, Warteschlange und Fehlerzahlen und können
  eine Test-E-Mail ausschließlich an ihr eigenes Konto anstoßen.
- ChatGPT erhält vier zusätzliche geschützte Werkzeuge für Absage/Rücknahme,
  Anwesenheit und Benachrichtigungen. Es gibt damit 33 Werkzeuge.

## Einmalige Betreiber-/Nutzerschritte

Ein Resend-Schlüssel und APP_ORIGIN sind im Live-Worker hinterlegt. Es fehlt
noch MAIL_FROM mit einer in Resend verifizierten eigenen Domain. Eine
Gmail-Adresse ist ein möglicher Empfänger, aber keine durch den Verein
verifizierbare Absenderdomain. Ohne diese Konfiguration bleiben E-Mails
vorgemerkt; Hinweise in der App sind bereits nutzbar. Nach Einrichtung über
Verwaltung eine Test-E-Mail senden und den Eingang im Postfach prüfen.
Die Annahme durch Resend allein beweist keine Zustellung.

Die persönliche OAuth-Freigabe in ChatGPT kann nur der jeweilige Nutzer
abschließen. Vorhandenen MCP-Zugang aktualisieren oder wie in CHATGPT.md
beschrieben verbinden. Der Server und die neuen Aktionen sind automatisiert
mit dem vollständigen OAuth-Ablauf geprüft; dies ersetzt nicht die persönliche
Verbindung im echten ChatGPT-Client.

## Sicherung

Daten und Fotos bleiben in D1. Time Travel und SQL-Export sind in BACKUP.md
beschrieben. Eine lokale Wiederherstellungsprobe mit Konten und Bilddaten
besteht. Ein produktiver Cloudflare-Export wurde vorbereitet; ein vollständiger
Import/Restore in einer getrennten Cloudflare-Datenbank ist noch nicht bestätigt.
Die App behauptet deshalb keinen bereits ausgeführten produktiven Restore.

## Prüfungen und bestehende Daten

Migration 8 ergänzt ausschließlich neue Tabellen/Spalten. Migrationen 1–7
bleiben unverändert. V7-Konten, Passworthashes und Anmeldungen werden durch
einen Migrationstest geprüft. Bestehende V4-Upgradeprüfungen laufen weiter.
Die Abnahme aus NUTZUNGSTEST-50.md dokumentiert den früheren Stand; RU15
und RU19 sind jetzt funktional erweitert und im aktuellen Katalog geprüft.
Reale Mailzustellung, persönliche ChatGPT-Freigabe und produktiver
Cloudflare-Restore bleiben ausdrücklich getrennte Betriebsnachweise.

## Release-Prüfung am 4. Dezember 2026

- `npm ci`, `npm test`: 155 Tests bestanden, keine Fehler.
- `npm run build` und `npm run build:worker`: erfolgreich.
- `node scripts/qa/training-release.mjs`: 12 Browser-Schritte mit echten
  Worker-Endpunkten und isolierten Testkonten bestanden. Geprüft wurden
  Anmeldung, Absage und Rücknahme, Familienrechte, Anwesenheit,
  Benachrichtigungen, Admin-Versandansicht und Breiten 320/390/820/1440 px.
- Resend wurde im Browser-Test ausschließlich simuliert; keine echten
  E-Mails und keine Testdatensätze in der Vereinsdatenbank erzeugt.
- Screenshots von Benachrichtigungen, Anwesenheit für Trainer/Eltern und
  Admin-Konfiguration wurden visuell geprüft. Dabei gefundener Überlauf
  der Kopfzeile auf schmalen Handys wurde korrigiert und erneut geprüft.
