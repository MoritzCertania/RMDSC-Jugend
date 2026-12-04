
### Wiederverwendbare Vereinslinks

Unter **Verwaltung → Vereinslinks für mehrere Anmeldungen** erzeugen Admins einen benannten Link. Den Link direkt nach der Erstellung kopieren und nur im vorgesehenen Vereinskreis teilen. Er läuft nicht automatisch ab. Auf dem Link registrieren sich Personen mit Namen, eigener E-Mail-Adresse und Passwort. Sie erhalten einen eingeschränkten Elternzugang ohne automatische Kinder- oder Gruppenzuordnung. Die beim Link eingegebene Adresse ist nicht automatisch bestätigt; Identität vor einer Kinderzuordnung separat prüfen.

Unter dem Link sind die Registrierungen und der Kontostatus einsehbar. **Link deaktivieren** beendet nur neue Registrierungen. **Konto sperren** beendet den Zugang dieses einzelnen Elternkontos und seine Sitzungen. Bestehende persönliche Einladungen und andere Konten sind davon unberührt. Es werden keine Einladungsmails verschickt.

Die Migration 9 ergänzt nur die Tabellen für die Links und die Nutzungszuordnung. Bei einem Worker-Rollback bleiben diese Tabellen erhalten. Vor einem Release im Cloudflare-Dashboard Konto, Worker und bestehendes D1-Binding prüfen; keine neue Datenbank anlegen. Die neue Version nutzt weiterhin die bisherigen Sitzungs-, Passwort- und Rollenregeln.
