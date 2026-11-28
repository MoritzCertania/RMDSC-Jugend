# Betrieb im neuen Cloudflare-Account

Dieser Stand ist für eine neue Bereitstellung vorbereitet. Eine neue Live-Adresse
oder erfolgreiche Veröffentlichung wird erst nach dem Deployment eingetragen.

- Neues privates GitHub-Repository: `MoritzCertania/rmdsc-jugend-neu`.
- Worker: `rmdsc-jugend`, statische Assets aus `dist/`.
- Neue private D1-Datenbank `rmdsc-jugend`, Binding `DB`; Fotos als verkleinerte BLOBs.
- Anmeldung und serverseitige Rechte: `worker/`.
- Neue Adresse als Secret `APP_ORIGIN` konfigurieren, keine alte Account-Adresse.
- Mail: Resend mit verifiziertem Absender; Schlüssel nur als Cloudflare-Secret.

Schrittfolge: [NEUSTART.md](NEUSTART.md). Persönliche Konten und Mail:
[EMAIL.md](EMAIL.md). Backups: [BACKUP.md](BACKUP.md).

Der frische Build enthält keine vorhandenen Nutzerdaten. Die alten Repositories
und Cloudflare-Ressourcen bleiben unberührt. Nach GitHub-Anbindung veröffentlicht
Cloudflare neue `main`-Commits automatisch. GitHub prüft Tests, Frontend und
Worker-Paket vor automatischen PR-Merges.
