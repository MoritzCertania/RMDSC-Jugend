# RMDSC Jugend

Mobilfreundliche Vereins-App für Jugendsegeln: Bootsflotte für Optis, ILCAs und weitere Bootstypen mit Segelnummern,
Bootsbilder, geschützte Kinderfotos, Familienkontakte, Werkstatt, Gruppenkalender
und Regatta-Logbuch mit privaten Fotoalben. Mitgliederprofile mit Vor-/Nachnamen, Trainingsanmeldungen und eine bootsbezogene oder allgemeine Einkaufsverwaltung ergänzen die App. Maritime Gestaltung mit Animationen
und Foto-Upload per Drag-and-drop, Dateiauswahl und Kamera.

## Frischer Start

Dieser Projektstand ist für ein **neues GitHub-Repository** und einen
**neuen Cloudflare-Account** vorbereitet. Er enthält keine Vereinsdatensätze,
Konten, Passwörter oder Fotos aus einer bisherigen Installation. Beim ersten
Start entstehen vier Gruppen und 13 Platzhalter-Optis; Kalender und Logbuch
bleiben leer. Es gibt kein Standardkonto und keine öffentliche Registrierung.

- Ziel-Repository: `MoritzCertania/RMDSC-Jugend`.
- Runtime: Cloudflare Worker und private D1-Datenbank inklusive verkleinerter Fotos.
- Node 24, Wrangler als exakte Abhängigkeit.
- Persönliche Konten, Passwort-Reset über Resend, Rechte im Worker.
- Frühere Putzschritte, Helferfelder und Stations-PDF wurden entfernt.

## Prüfen und bauen

```sh
npm ci
npm test
npm run build
npm run build:worker
```

`build:worker` prüft das echte Deployment-Paket ohne Veröffentlichung oder
Datenbankänderungen. `/version.json` weist nach Veröffentlichung den Commit aus;
`/api/health` prüft die Datenbankanbindung.

## Cloudflare verbinden

Workers & Pages → Git-Repository importieren → neues Repository auswählen.
Produktionsbranch `main`, Build `npm run build`, Deploy `npx wrangler deploy`.
Die benötigten Einstellungen einschließlich persönlichem Erst-Admin stehen in
[docs/NEUSTART.md](docs/NEUSTART.md). Die neue App ist erst nach erfolgreichem
Cloudflare-Deploy veröffentlicht. Eine Migration alter Daten ist nicht vorgesehen.

## Dokumentation

- [Neustart und Einrichtung](docs/NEUSTART.md)
- [Admin-Anleitung](docs/ADMIN.md)
- [E-Mail und persönlicher Admin](docs/EMAIL.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Backups und Wiederherstellung](docs/BACKUP.md)

Vor Nutzung mit Vereinsdaten die Datenschutzangaben ergänzen. Fotos sind nur mit
Anmeldung und passenden Familien-/Gruppenrechten abrufbar. Neue Releases ändern
keine gespeicherten Vereinsdaten; Schemaänderungen erfolgen über Migrationen.

ChatGPT-Verbindung, Werkzeuge und Berechtigungen: [docs/CHATGPT.md](docs/CHATGPT.md).
