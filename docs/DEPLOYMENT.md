# Deployment und Vereinsfreischaltung

Die App läuft komplett auf Cloudflare: ein Worker liefert die Oberfläche aus und
beantwortet `/api/*`, die Daten liegen in D1. Der aktuelle Betrieb ist in
`HOSTING.md` beschrieben; hier steht, wie man ihn neu aufsetzt, etwa in einem
Konto des Vereins.

## 1. Cloudflare

1. Repository in ein privates Git-Repository übernehmen.
2. Cloudflare → Workers & Pages → Anwendung erstellen → Git-Repository verbinden.
   Build `npm run build`, Bereitstellung `npx wrangler deploy`, Branch `main`.
3. Beim ersten Deploy legt wrangler die D1-Datenbank `rmdsc-jugend` selbst an.
   Tabellen und Startdaten (4 Gruppen, 13 Optis, je 9 Teile) richtet der Worker
   beim ersten Aufruf ein.
4. Optional eigene Domain unter Worker → Domains verbinden.

## 2. E-Mailversand und persönliche Admin-Konten

Resend-Versand und Absender nach `EMAIL.md` einrichten. Bestehende Admins wechseln
über eine persönliche Einladung zu ihrer eigenen E-Mail-Adresse. Nur für eine
leere Neuinstallation verwendet der Betreiber die dort dokumentierte einmalige
Einrichtung mit `INITIAL_ADMIN_EMAIL` und `INITIAL_ADMIN_SECRET`.
Es gibt kein automatisch erzeugtes Konto mit einem Standardpasswort.

## 3. Vereinskonfiguration und Abnahme

1. Datenschutzangaben in den Admin-Einstellungen und in
   `public/datenschutz.html` vervollständigen.
2. Zweites Admin-Konto als Vertretung anlegen.
3. Mit **ausschließlich Testpersonen** die Checkliste `ABNAHME.md` durchgehen,
   Tests wieder löschen.
4. Sicherung gemäß `BACKUP.md` einplanen.

## 4. Updates

- Vor jedem Push `npm test` und `npm run build`.
- Schemaänderungen nur als neue Migration in `worker/schema.ts` anhängen.
  Bestehende Migrationen nie ändern; der Worker spielt neue beim nächsten Aufruf
  selbst ein.
- Vor größeren Datenänderungen einen Export ziehen (`BACKUP.md`).

## Reproduzierbare Build-Prüfung

Node 24 ist in `.node-version` und `package.json` festgelegt. Wrangler ist als
exakte Projektabhängigkeit in `package-lock.json` gebunden. `npx wrangler deploy`
verwendet dadurch dieselbe Version wie die lokale Worker-Prüfung.

```sh
npm ci
npm test
npm run build
npm run build:worker
```

`build:worker` baut das vollständige Cloudflare-Paket ohne Upload, Anmeldung oder
Datenbankänderungen. GitHub prüft diesen Schritt vor dem automatischen Merge.
Cloudflare verwendet weiterhin Build `npm run build`, Deploy `npx wrangler deploy`.

`/version.json` zeigt die ausgelieferte Commit-Kennung und Buildzeit.
`/api/health` prüft separat die Datenbankanbindung. Ein erfolgreicher Frontend-Build
allein bestätigt keine Veröffentlichung: Cloudflare-Buildstatus und ausgelieferte
Commit-Kennung müssen ebenfalls geprüft werden. Alte Assets oder ein nur
gepushter Branch gelten nicht als erfolgreicher Produktionsrelease.
