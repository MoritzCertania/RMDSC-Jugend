# Frisch im neuen Account bereitstellen

## 1. GitHub-Repository

Ziel: `MoritzCertania/RMDSC-Jugend`, vom Kontoinhaber neu angelegt. Der aktuelle
Stand startet mit einem frischen Initial-Commit auf `main`; die bisherige
Git-Historie und frühere Repositories bleiben getrennt erhalten. Das Repository
ist aktuell öffentlich und enthält nur Quellcode, Anleitungen und synthetische
Tests, keine Vereinsdatensätze oder Zugangsdaten. Die Sichtbarkeit kann der
Kontoinhaber in GitHub → Settings → General anpassen.

Bei Bedarf das neue Repository für die ChatGPT/Codex- und Cloudflare-GitHub-Apps
freigeben. Niemals Tokens in den Chat kopieren.

## 2. Cloudflare im neuen Account

1. Workers & Pages → Anwendung erstellen → Git-Repository importieren.
2. Das neue Repository auswählen; bei Bedarf den Zugriff der Cloudflare-GitHub-App
   auf genau dieses Repository erweitern.
3. Worker-Name `rmdsc-jugend`, Produktionsbranch `main`.
4. Build `npm run build`, Deployment `npx wrangler deploy`, Projektwurzel `/`.
5. Node 24 wird über `.node-version` festgelegt. Wrangler ist im Lockfile gebunden.
6. Neue D1-Datenbank `rmdsc-jugend` mit Binding **DB** bereitstellen. Wrangler kann
   die Datenbank beim ersten Deploy anlegen; falls der Dialog eine Zuordnung
   verlangt, eine neue Datenbank im neuen Account wählen. Keine alte Datenbank-ID
   eintragen. Die Migrationen und 13 Platzhalter-Boote entstehen beim ersten API-Aufruf.
7. Erfolgreichen Cloudflare-Status abwarten, neue `workers.dev`-Adresse notieren.

## 3. Mail und persönliches Erstkonto

Im neuen Worker unter Settings → Variables and Secrets folgende **Secrets** setzen:

- `APP_ORIGIN`: vollständige neue HTTPS-App-Adresse ohne abschließenden Pfad,
  beispielsweise `https://rmdsc-jugend.DEIN-KONTO.workers.dev`.
- `RESEND_API_KEY`: Resend-Schlüssel mit Versandberechtigung.
- `MAIL_FROM`: E-Mail-Adresse einer bei Resend verifizierten Absenderdomain.
- `INITIAL_ADMIN_EMAIL`: deine persönliche Admin-E-Mail-Adresse.
- `INITIAL_ADMIN_SECRET`: lokal erzeugter, zufälliger Wert mit mindestens 32 Zeichen.

Die Konfiguration enthält absichtlich keine alte App-Adresse und keine Secrets.
`keep_vars: true` erhält Einstellungen aus dem Dashboard auch bei neuen Releases.
Ohne Mailkonfiguration erscheint beim Passwort-Reset ein klarer Einrichtungsfehler.

Dann lokal mit den Betreiberwerten als Umgebungsvariablen:

```sh
APP_ORIGIN="https://DEINE-NEUE-APP" node scripts/initialize-admin.mjs
```

Das Skript benötigt zusätzlich `INITIAL_ADMIN_SECRET` als Umgebungsvariable;
Details in `EMAIL.md` und im Skript. Geheimnisse nicht als Git-Datei speichern.
Der Betreiber-Endpunkt legt nur den ersten persönlichen Admin an und versendet
einen einmaligen Passwort-Link. Es wird kein Standardpasswort angelegt.
Nach erfolgreicher Aktivierung `INITIAL_ADMIN_SECRET` und `INITIAL_ADMIN_EMAIL`
aus Cloudflare entfernen. Weitere Konten über persönliche Einladungen anlegen.

## 4. Abnahme

- `/version.json`: ausgelieferter Commit entspricht dem Repository-Stand.
- `/api/health`: `{"ok":true}`.
- Persönliches Adminpasswort setzen; keine Anmeldung mit `admin/admin`.
- 13 Boote, vier Gruppen, keine Personen oder Termine als Beispieldaten.
- Mit Testkonten Familien-/Gruppenrechte und Bildzugriff prüfen.
- Reale Resend-Zustellung, Spamordner und Passwort-Reset prüfen.
- Datenschutzkontakt, Dienstleister und Speicherregion ergänzen.
- D1-Backups und Wiederherstellung nach `BACKUP.md` einrichten.

Es werden keine Daten aus der früheren Installation übernommen. Deren Account
und Datenbanken werden durch dieses Projekt nicht verändert oder gelöscht.
