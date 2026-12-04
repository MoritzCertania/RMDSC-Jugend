# Passwort-Wiederherstellung per E-Mail (Resend)

Die App verschickt Passwort-Reset-Mails selbst über die HTTPS-API von Resend.
Ein Resend-Konto und ein verifizierter Absender sind erforderlich. Es werden nur
Konten bedient, die bereits existieren und aktiv sind. Eine öffentliche Registrierung
oder ein automatisch erzeugtes `admin/admin`-Konto gibt es nicht mehr.

## Einmalige Einrichtung durch den Betreiber

1. In Resend eine Absenderdomain eintragen, die der Verein bzw. der Betreiber
   verwaltet. Die von Resend vorgegebenen DNS-Einträge für SPF/DKIM setzen und die
   Verifizierung abwarten. Eine frei erfundene Absenderadresse funktioniert nicht.
2. Einen Resend-API-Key mit **Sending access** für diese Domain erstellen.
3. Cloudflare → Workers & Pages → **rmdsc-jugend → Settings → Variables and Secrets**:

| Name | Typ | Wert |
|---|---|---|
| `RESEND_API_KEY` | **Secret** | Resend-Schlüssel mit Versandberechtigung |
| `MAIL_FROM` | **Secret** | Verifizierter Absender, z. B. `RMDSC Jugend <jugend@DEINE-DOMAIN>` |
| `APP_ORIGIN` | Variable in `wrangler.jsonc` | `https://DEINE-NEUE-APP.workers.dev` bzw. die endgültige Vereins-Origin |

Auch den Absender als **Secret** setzen, damit spätere Wrangler-Deployments ihn
nicht als nicht deklarierte normale Variable entfernen. Der Absender ist kein
geheimes Passwort, wird so aber dauerhaft vom Betreiber verwaltet. Keine Schlüssel
ins Repository, in Chats oder in Screenshots schreiben.

4. Änderungen speichern und deployen. Bei einer Vereinsdomain `APP_ORIGIN` im
   Repository anpassen und neu deployen. Nur eine HTTPS-Origin ohne Pfad, Query
   oder Zugangsdaten verwenden. Reset-Links verwenden diese feste Origin;
   Browser-Header oder Eingaben bestimmen weder Linkziel noch Empfänger.
5. Mit einem persönlichen Testkonto **Passwort vergessen** benutzen. In Resend
   Zustellung/Bounces prüfen, E-Mail öffnen, neues Passwort setzen, mit altem Passwort
   scheitern und mit neuem anmelden. Spam-Ordner und Domain-Reputation prüfen.
6. Resend als Auftragsverarbeiter in den Datenschutzhinweisen ergänzen und die
   Vertrags-/Datenschutzkonfiguration mit dem Verein abstimmen.

Ohne gültige Konfiguration meldet die App ausdrücklich, dass E-Mailversand noch
nicht eingerichtet ist. Sie behauptet dann keine erfolgreiche Zustellung.

## Verhalten und Sicherheit

- Linkgültigkeit: eine Stunde. Eine eingelöste Passwort-Sitzung gilt 15 Minuten
  und erlaubt ausschließlich Passwortfestlegung, Sitzungsabfrage und Abmeldung.
- Erst nach einem neuen sicheren Passwort gibt die Sitzung Vereinsdaten frei.
  Andere Sitzungen und ausstehende Passwort-/Einladungslinks werden widerrufen.
- Die Datenbank speichert ausschließlich Token-Hashes. Links, Adressen und
  Provider-Schlüssel erscheinen nicht in Anwendungslogs.
- Bestehende, unbekannte und gesperrte Adressen erhalten dieselbe neutrale
  Antwort. Gesperrte/unbekannte Konten erhalten keine Mail.
- Höchstens fünf Anfragen pro Adresse und 20 pro Cloudflare-Client-IP in 15 Minuten.
- Der Versand läuft im Hintergrund mit `waitUntil`, damit die Antwortzeit nicht
  die Existenz eines Kontos verrät. Fehler erscheinen in den Cloudflare-Logs nur
  als `MAIL_PROVIDER_<Status>` bzw. `MAIL_DELIVERY_FAILED`. In Resend die
  tatsächliche Zustellung prüfen. Bei einer Störung nach Behebung erneut anfordern;
  es gibt keine dauerhafte Versandwarteschlange.
- Die App verschickt weiterhin keine Einladungen für normale neue Mitglieder
  automatisch: diese erzeugt ein Admin wie bisher und gibt den Link persönlich weiter.

## Persönliche Admin-Konten statt Sammelkonto

Bestehende Konten werden beim Update nicht gelöscht oder zurückgesetzt. Ein bereits
angelegtes allgemeines `admin`-Konto bleibt für den Übergang benutzbar, wird nach
Löschung aber nie mehr automatisch angelegt.

Als bestehender Admin:

1. Eigenen erwachsenen Kontakt mit E-Mail unter **Menschen & Gruppen** anlegen.
2. Unter **Verwaltung → Einladen** die Person mit Rolle **Admin** einladen.
3. Link öffnen, eigenes Passwort setzen und die persönliche Anmeldung prüfen.
4. Zweiten persönlichen Admin als Vertretung einrichten.
5. Aus dem persönlichen Admin-Konto das allgemeine `admin`-Konto sperren/löschen.

Für persönliche Konten funktioniert dann **Passwort vergessen** direkt per E-Mail.
Ein allgemeiner Benutzername ohne Mailadresse kann keine Reset-Mail empfangen.

## Erstes Konto bei einer wirklich neuen Installation

Für eine leere Neuinstallation richtet ausschließlich der Betreiber das erste
persönliche Admin-Konto ein. Es gibt keinen öffentlichen Ersteinrichtungs-Dialog.

- E-Mailversand zuerst einrichten.
- In Cloudflare zusätzlich `INITIAL_ADMIN_EMAIL` als Secret mit der gewünschten
  persönlichen Adresse und `INITIAL_ADMIN_SECRET` als zufälliges Secret mit
  mindestens 32 Zeichen setzen. Diese Werte gehören nicht ins Repository.
- Auf dem Betreiberrechner `APP_ORIGIN` und `INITIAL_ADMIN_SECRET` sicher in der
  Prozessumgebung bereitstellen und `node scripts/initialize-admin.mjs` ausführen.
  Der Schlüssel steht weder in Befehlsargumenten noch in der Ausgabe.
- Die fest konfigurierte Person erhält den einmaligen Passwort-Link per E-Mail.
- Nach erfolgreicher Einrichtung beide `INITIAL_ADMIN_*`-Secrets löschen.

Der Einrichtungs-Endpunkt verweigert den Aufruf, sobald ein aktiver Admin existiert.
Bei fehlgeschlagener Erstmail bleibt das Konto bestehen: Versandkonfiguration
korrigieren und **Passwort vergessen** mit der konfigurierten Adresse nutzen.
Vorhandene Installationen verwenden ihre bestehenden Admins und diese Routine nicht.

## Notfall

Wenn das persönliche Passwort vergessen wurde, zuerst die normale
E-Mail-Wiederherstellung nutzen. Ein zweiter persönlicher Admin kann weiterhin unter
**Verwaltung → Konten laden → Link erzeugen** einen Ersatzlink bereitstellen.

Wenn auch E-Mailzustellung und alle Admin-Zugänge ausfallen, muss der Betreiber die
Mailkonfiguration bzw. Kontensperre über Cloudflare reparieren. Es existiert bewusst
kein öffentliches universelles Notfallpasswort. Ein Datenbank-Restore ist kein
normaler Passwort-Reset und würde neuere Vereinsdaten zurücksetzen.

## Absagen und Versandkontrolle

Absage-/Rücknahmehinweise werden zusätzlich geschützt in der App gespeichert.
Ihre E-Mails verwenden eine dauerhafte D1-Warteschlange, einen Cron alle fünf
Minuten und Resend-Idempotenzschlüssel. Admins sehen unter Verwaltung den
Versandstatus und können eine Test-E-Mail an das eigene Konto senden. Ein
Versandstatus „An Maildienst übergeben“ ist keine Zustellbestätigung.
Nach spätestens sechs automatischen Versuchen wird eine Nachricht angehalten;
unklare Versuche werden nach 23 Stunden nicht automatisch erneut versandt,
weil Resend Idempotenzschlüssel nur 24 Stunden vorhält. Kontosperren,
Gruppenwechsel und zurückgenommene Absagen werden vor dem Versand geprüft.
Die Passwort-Wiederherstellung versendet weiterhin direkt kurzlebige Links;
sie legt keine Link-Geheimnisse in der Absagewarteschlange ab.
