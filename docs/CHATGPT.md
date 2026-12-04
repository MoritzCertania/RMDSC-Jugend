# RMDSC Jugend als ChatGPT-Plugin

## Verbindung

MCP-Endpunkt: `https://rmdsc-jugend.pistenfund-a96a.workers.dev/mcp`.
Transport: Streamable HTTP, JSON-RPC. Persönliche Anmeldung über OAuth
Authorization Code mit PKCE (S256), dynamischer Client-Registrierung und
Resource-Indikator. Kein gemeinsamer Admin-Schlüssel und keine Passwörter im Plugin.

Das private Plugin-Paket liegt im Projekt unter `chatgpt-plugin/`; es wird nach
Veröffentlichung des Servers separat im ChatGPT-Konto gespeichert. Die vollständige
Verbindung ist erst hergestellt, wenn der Nutzer die Anmeldung/Freigabe auf der
RMDSC-Seite abgeschlossen hat. Ein Plugin-Upload allein ist keine Anmeldung.

Jedes Mitglied verbindet sein eigenes Vereinskonto. Die Freigabe kann nur lesend
oder zusätzlich für zulässige Aktionen erfolgen. Zugriffstokens gelten eine Stunde,
rotierende Refresh-Tokens maximal 30 Tage. Nur gehashte Tokens werden gespeichert.
Sperren und Rollenänderungen werden bei jedem Aufruf erneut berücksichtigt.

## Wenn kein Anmeldeknopf sichtbar ist

Ein gespeichertes Plugin-Paket mit `mcp.json` ist kein Nachweis, dass die
ChatGPT-Serververbindung eingerichtet oder installiert wurde. Eine sichtbare
Skill-Anleitung allein reicht nicht; es müssen tatsächliche MCP-Werkzeuge verfügbar
sein. Im RMDSC-Bereich **ChatGPT** erscheint ein Zugang erst nach OAuth-Freigabe.

1. ChatGPT im Browser öffnen: **Plugins → + → Add custom MCP server**.
2. Namen **RMDSC Vereinszugang** und die oben genannte `/mcp`-Adresse eintragen.
3. **OAuth** und gegebenenfalls dynamische Client-Registrierung (**DCR**) wählen.
   Keine statische Client-ID, kein Client-Secret und kein Passwort ins Formular.
4. Verbindung erstellen und auf der RMDSC-Seite mit dem vorhandenen Vereinskonto
   anmelden. **Verbindung erlauben** bestätigen.
5. Die Verbindung installieren, im neuen Chat mit `@` auswählen und zunächst
   lesend fragen: „Welche Boote darf ich sehen?“

Wenn die vorhandene Verbindung bereits einen **Connect/Verbinden**-Knopf zeigt,
diesen benutzen, statt eine weitere anzulegen. Fehlt die Option zum Hinzufügen
benutzerdefinierter Server vollständig, sind die ChatGPT-Workspace-Freigaben zu
prüfen. Die Menübezeichnungen können je nach Client abweichen.

Die Web-App kann keine OAuth-Verbindung für ChatGPT stellvertretend starten:
ChatGPT muss Client, PKCE-Challenge und Rücksprungadresse bereitstellen. Ein
gewöhnlicher App-Login allein authentifiziert den ChatGPT-Client nicht.

Quelle: https://developers.openai.com/plugins/deploy/connect-chatgpt

## Beispiele für Chat und Sprache

- „Welche Reparaturen sind noch offen?“
- „Lege für GER 123456 einen Auftrag an: Ruderbeschlag prüfen.“
- „Markiere den Reparaturauftrag als erledigt.“
- „Lege ein ILCA-Boot mit Segelnummer GER 123456 an.“
- „Zeige mir meine Kinder und die nächsten passenden Trainings.“
- „Melde mein Kind zum Samstagstraining an.“
- „Ziehe die Anmeldung meines Kindes zurück.“
- „Setze zwei neue Schoten für dieses Boot auf die Einkaufsliste.“
- „Was müssen wir noch bestellen?“
- „Markiere die Einkaufsposition als bestellt / geliefert.“
- „Ergänze den Bericht zur Regatta.“
- „Wer hat gerade Adminrechte?“

Mehrdeutige Namen oder Termine müssen zuerst aufgelöst werden. Die Verbindung
kann keine fremden Familien-/Gruppendaten lesen und keine zusätzlichen Rechte
vergeben. Einkaufswerkzeuge erfassen und dokumentieren Bedarf; sie kaufen nicht
bei externen Lieferanten ein. Spracheingabe erfolgt über ChatGPT.

## Berechtigungen

Lesewerkzeuge liefern ausschließlich die in der Web-App freigegebenen Daten.
Leitung/Admin verwalten Material, Boote, Einkauf und Mitglieder; nur Admins
verwalten Kontorollen. Trainer planen eigene Termine und verwalten Anmeldungen
ihrer Gruppen. Eltern melden eigene Kinder an und fordern eigenen Bedarf an.
Berechtigungen werden im Worker geprüft, nicht nur durch das Sprachmodell.

## Verwalten und widerrufen

In der Web-App **ChatGPT** öffnen, aktive Verbindungen kontrollieren und bei Bedarf
**Zugriff widerrufen** wählen. Auch Passwortänderungen widerrufen bestehende
Chat-Zugänge. Das Plugin muss danach erneut persönlich verbunden werden.

Optional lässt sich die verifizierte private Plugin-URL als Cloudflare-Variable
oder Secret `CHATGPT_PLUGIN_URL` hinterlegen; dann erscheint der direkte Link in
der App. Diese URL ist kein Zugangsschlüssel. Die bereits vorhandene
`keep_vars`-Einstellung bewahrt Dashboard-Einstellungen bei neuen Deployments.

## Betrieb und Prüfung

Migration 5 ergänzt Bootstypen, Namensfelder, Mitgliederverknüpfung und Anmeldungen;
Migration 6 OAuth-Daten; Migration 7 Einkaufspositionen. Vorhandene Migrationen
und bestehende Datensätze werden nicht ersetzt. D1-Backups enthalten die neuen
Tabellen; sie müssen weiterhin vertraulich und verschlüsselt behandelt werden.

GitHub und lokale Tests prüfen Familiengrenzen, Rollen, Einkaufstatus, Profil,
PKCE, Redirect-Bindung, CSRF, Code-Replay, Refresh-Rotation, Widerruf und
Passwortwechsel. Der Browser-Test nutzt ausschließlich isolierte Testkonten.

## Weitere Werkzeuge: Absagen und Anwesenheit

set_event_status sagt berechtigte eigene Termine ab oder nimmt eine Absage
zurück; ein Grund ist bei Absage Pflicht. record_training_attendance erfasst
Anwesenheit durch Trainer/Leitung. list_training_attendance liefert nur die
berechtigten Kinder; list_notifications nur eigene Hinweise. E-Mail-Vormerkung
ist keine behauptete Zustellung. delete_record mit purge=true darf ausschließlich
ein Admin für einen abgesagten Termin nach ausdrücklichem endgültigem
Löschauftrag einschließlich Historie verwenden.
