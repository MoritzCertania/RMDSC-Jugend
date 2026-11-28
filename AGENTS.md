# Hinweise für Codex und andere KI-Agenten

Web-App für die Jugendarbeit des RMDSC. Läuft komplett auf Cloudflare: Worker
(`worker/`) + D1-Datenbank, Oberfläche in `src/` (React/Vite). Details in
`docs/HOSTING.md`.

## Vor jeder Änderung, die auf `main` landet

```bash
npm ci
npm test        # muss grün sein
npm run build   # muss grün sein
```

Pull Requests auf `main` werden automatisch geprüft (`npm test`, `npm run build`)
und bei Erfolg automatisch gemergt (`.github/workflows/automerge.yml`). Danach
geht die Änderung nach etwa einer Minute über Cloudflare live. Schlägt die
Prüfung fehl, bleibt der Pull Request offen: Fehler beheben und erneut pushen.

Scheitert `npm run build` lokal mit `ERR_DLOPEN_FAILED` (Windows Smart App
Control blockiert die native Rollup-Datei), lokal nur `npm test` und
`npx tsc -b` ausführen. Den vollständigen Build machen GitHub (CI) und
Cloudflare beim Push; deren Ergebnis vor dem nächsten Schritt prüfen.

## Regeln

- Rechte (wer welche Daten sieht) stehen in `worker/policy.ts`, Schreibrechte
  und Prüfungen in `worker/index.ts`. Änderungen dort immer mit Test in
  `tests/worker.test.mjs` absichern.
- Datenbankänderungen nur als **neue** Migration am Ende von `migrations` in
  `worker/schema.ts` (`version: 2`, `3`, …). Bestehende Migrationen nie ändern.
  Der Worker spielt neue Migrationen beim nächsten Aufruf selbst ein.
- D1 hat Grenzen: höchstens 100 gebundene Parameter pro Abfrage, keine langen
  `UNION ALL`-Ketten (stattdessen `json_each`), Zeilen unter 2 MB.
- Keine Passwörter, Codes, Tokens oder `.dev.vars` committen. Geheimnisse
  gehören als Secret ins Cloudflare-Dashboard.
- Keine echten Personen- oder Kinderdaten in Tests, Beispielen oder Commits.
- Texte in der Oberfläche auf Deutsch, Du-Form.
