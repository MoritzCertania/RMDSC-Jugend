# Sicherung und Wiederherstellung

Alle Daten einschließlich der Fotos liegen in der Cloudflare-D1-Datenbank
`rmdsc-jugend`. Ein Frontend-Deploy ändert keine Daten.

## Eingebaut: Time Travel (7 Tage)

Cloudflare hält für D1 automatisch einen Verlauf. Die Datenbank lässt sich auf
jeden Zeitpunkt der letzten 7 Tage zurücksetzen:

- Dashboard: Storage & databases → D1 → rmdsc-jugend → Time Travel
- oder: `npx wrangler d1 time-travel restore rmdsc-jugend --timestamp=2026-10-27T12:00:00Z`

Ein Restore setzt die ganze Datenbank zurück; Änderungen danach sind weg.
Vorher den aktuellen Stand exportieren.

## Längere Aufbewahrung: Export

```bash
npx wrangler d1 export rmdsc-jugend --remote --output=rmdsc-backup-2026-10-27.sql
```

- Die Datei enthält alle Personen- und Kinderdaten und die Fotos. Nur
  verschlüsselt ablegen (z. B. in einem verschlüsselten Container im
  Vereinsspeicher), nie unverschlüsselt per Mail oder in Git.
- Vorschlag: einmal im Monat und vor größeren Änderungen exportieren.
- Wiederherstellen in eine leere Datenbank:
  `npx wrangler d1 execute rmdsc-jugend --remote --file=rmdsc-backup-….sql`

## Löschung und Backups

Löschanfragen in der App umsetzen. Alte Exporte nach der vom Verein festgelegten
Frist löschen. Nach einem Restore die seit dem Sicherungszeitpunkt bearbeiteten
Löschanfragen erneut umsetzen.
