# 50 reguläre Nutzungsziele – Abnahme

Stand: 30.11.2026. **43 realisiert, 6 teilweise, 1 fehlt.**

## Was Nutzer erreichen wollen

Eltern wollen ihr Kind, dessen Boot und passende Trainings zuverlässig organisieren. Trainer brauchen Gruppenkontakte und eine verlässliche Teilnehmerübersicht. Die Jugendleitung verwaltet Flotte, Material, Familien und Vereinsgeschichte. Admins brauchen persönliche Konten, nachvollziehbare Rechte und einen belastbaren Betrieb.

## Prüfverfahren und Grenzen

Alle 50 regulären Ziele wurden einzeln gegen den echten Worker mit isolierten
SQLite-D1-Testdaten geprüft und durch einen Browserlauf mit Screenshot je Fall
ergänzt. Hinzu kommen 50 Fehlbedienungen. Browser: Chromium mit 390 und 1440
Pixeln im Wechsel. Simulierte Geräte ersetzen keine Tests aller Handykameras
oder Browser. Alle Personen und Bilder sind synthetische Testdaten. Die Foto-Screenshots verwenden ein kleines technisches PNG; sie prüfen Zugriff und Anzeige, nicht Fotoqualität oder Kameraverhalten.

Ein technisches PASS bestätigt den geprüften Teil, nicht automatisch das ganze
Nutzerziel. Reale Resend-Zustellung wurde nicht durchgeführt, der Dienst wurde
nur im Test simuliert. Live fehlen die Mail-Bindings. OAuth und MCP wurden mit
einem Testclient tatsächlich durchlaufen; die persönliche ChatGPT-Verbindung
und Sprache wurden damit nicht nachgewiesen. Ein lokales SQLite-Backup wurde
mit Fotos und Konten wiederhergestellt; ein produktiver Cloudflare-Restore
wurde nicht ausgeführt.

## Die 50 Nutzerziele

| ID | Rolle | Nutzerziel | Ergebnis | Einschränkung |
|---|---|---|---|---|
| RU01 | Eltern | Erste Einladung annehmen und eigenen Zugang verwenden | realisiert | Geprüfter Ablauf funktioniert. |
| RU02 | Eltern | Später mit E-Mail und Passwort wieder anmelden | realisiert | Geprüfter Ablauf funktioniert. |
| RU03 | Eltern | Vergessenes Passwort per E-Mail zurücksetzen | teilweise | Der Reset-Ablauf ist mit simuliertem Maildienst geprüft. Live fehlen RESEND_API_KEY, MAIL_FROM und APP_ORIGIN; echte Zustellung ist noch nicht möglich. |
| RU04 | Eltern | Die eigenen Kinder und Familienzuordnungen sehen | realisiert | Geprüfter Ablauf funktioniert. |
| RU05 | Eltern | Zugewiesenes Boot und Segelnummer erkennen | realisiert | Geprüfter Ablauf funktioniert. |
| RU06 | Eltern | Passende Gruppentermine finden und filtern | realisiert | Geprüfter Ablauf funktioniert. |
| RU07 | Eltern | Zuständigen Trainer kontaktieren | realisiert | Geprüfter Ablauf funktioniert. |
| RU08 | Eltern | Eigenes Kind zum Training anmelden | realisiert | Geprüfter Ablauf funktioniert. |
| RU09 | Eltern | Kind wieder vom Training abmelden | realisiert | Geprüfter Ablauf funktioniert. |
| RU10 | Eltern | Anmeldung nach erneutem Login oder auf anderem Gerät sehen | realisiert | Geprüfter Ablauf funktioniert. |
| RU11 | Eltern | Eigenes Kinderfoto geschützt ansehen | realisiert | Geprüfter Ablauf funktioniert. |
| RU12 | Trainer | Kalender der eigenen Trainingsgruppen sehen | realisiert | Geprüfter Ablauf funktioniert. |
| RU13 | Trainer | Eigenes Gruppentraining planen | realisiert | Geprüfter Ablauf funktioniert. |
| RU14 | Trainer | Eigenes Training nachträglich ändern | realisiert | Geprüfter Ablauf funktioniert. |
| RU15 | Trainer | Training absagen und Eltern zuverlässig informieren | teilweise | Termin kann gelöscht werden. Ein sichtbarer Absagestatus mit erhaltener Anmeldehistorie und aktive Absagebenachrichtigungen fehlen. |
| RU16 | Trainer | Kinder und Eltern der eigenen Gruppe erreichen | realisiert | Geprüfter Ablauf funktioniert. |
| RU17 | Trainer | Zugewiesenes Boot und offene Schäden einsehen | realisiert | Geprüfter Ablauf funktioniert. |
| RU18 | Trainer | Sehen, welche Kinder zum Training kommen | realisiert | Geprüfter Ablauf funktioniert. |
| RU19 | Trainer | Tatsächliche Anwesenheit beim Training dokumentieren | fehlt | Zusätzlicher Alltagsbedarf: vorhanden ist nur die Anmeldung/Abmeldung, keine tatsächliche Anwesenheitserfassung. |
| RU20 | Trainer | Eigene Telefonnummer aktuell halten | realisiert | Geprüfter Ablauf funktioniert. |
| RU21 | Jugendleitung | Weiteren Vereins-Opti anlegen | realisiert | Geprüfter Ablauf funktioniert. |
| RU22 | Jugendleitung | Ein ILCA statt eines Optis anlegen | realisiert | Geprüfter Ablauf funktioniert. |
| RU23 | Jugendleitung | Eigene zusätzliche Bootsklasse verwalten | realisiert | Geprüfter Ablauf funktioniert. |
| RU24 | Jugendleitung | Boot über seine GER-Nummer wiederfinden | realisiert | Geprüfter Ablauf funktioniert. |
| RU25 | Jugendleitung | Lagerplatz eines Boots ändern | realisiert | Geprüfter Ablauf funktioniert. |
| RU26 | Jugendleitung | Boot mit erkennbarem Foto hinterlegen | realisiert | Geprüfter Ablauf funktioniert. |
| RU27 | Jugendleitung | Schaden mit Foto aufnehmen und Reparatur vormerken | realisiert | Geprüfter Ablauf funktioniert. |
| RU28 | Jugendleitung | Freien Reparaturauftrag für ein Boot anlegen | realisiert | Geprüfter Ablauf funktioniert. |
| RU29 | Jugendleitung | Reparatur erledigen und später nachlesen | realisiert | Geprüfter Ablauf funktioniert. |
| RU30 | Jugendleitung | Boot einem Kind für die nächste Saison zuordnen | realisiert | Geprüfter Ablauf funktioniert. |
| RU31 | Jugendleitung | Zwei Erziehungsberechtigte einem Kind zuordnen | realisiert | Geprüfter Ablauf funktioniert. |
| RU32 | Jugendleitung | Geschwister unter einem Elternkonto führen | realisiert | Geprüfter Ablauf funktioniert. |
| RU33 | Jugendleitung | Trainer mehreren Gruppen zuordnen | realisiert | Geprüfter Ablauf funktioniert. |
| RU34 | Jugendleitung | Untergruppe für neue Trainingsstufe ergänzen | realisiert | Geprüfter Ablauf funktioniert. |
| RU35 | Jugendleitung | Kinderfoto nach Einwilligung pflegen | realisiert | Geprüfter Ablauf funktioniert. |
| RU36 | Jugendleitung | Ersatzteil direkt beim Boot auf die Einkaufsliste setzen | realisiert | Geprüfter Ablauf funktioniert. |
| RU37 | Jugendleitung | Allgemeines Vereinsmaterial vormerken | realisiert | Geprüfter Ablauf funktioniert. |
| RU38 | Jugendleitung | Bestellung und Lieferung nachhalten | realisiert | Geprüfter Ablauf funktioniert. |
| RU39 | Jugendleitung | Regatta mit Bericht, Ergebnis und Album dokumentieren | realisiert | Geprüfter Ablauf funktioniert. |
| RU40 | Admin | Als Admin selbst ein Mitglied mit Namen sein | realisiert | Geprüfter Ablauf funktioniert. |
| RU41 | Admin | Eltern persönlich einladen | realisiert | Geprüfter Ablauf funktioniert. |
| RU42 | Admin | Weiteren Admin benennen und erkennen | realisiert | Geprüfter Ablauf funktioniert. |
| RU43 | Admin | Zugang eines ausgeschiedenen Mitglieds sperren | realisiert | Geprüfter Ablauf funktioniert. |
| RU44 | Admin | Konto löschen, Mitgliedsdaten erhalten | realisiert | Geprüfter Ablauf funktioniert. |
| RU45 | Admin | Kontaktdaten und Namen korrigieren | realisiert | Geprüfter Ablauf funktioniert. |
| RU46 | Admin | Datenschutzhinweise aktuell halten | realisiert | Geprüfter Ablauf funktioniert. |
| RU47 | Admin | Daten und Fotos sichern und wiederherstellen | teilweise | Backup-/Restore-Anleitung vorhanden und SQLite-Testbackup mit Bildern/Konten wiederhergestellt. Der produktive Cloudflare-D1-Export und die Wiederherstellung im Betreiberkonto wurden damit nicht ausgeführt. |
| RU48 | Admin | Im Chat nach Booten und Reparaturen fragen | teilweise | MCP-Server mit vollständigem OAuth-PKCE-Ablauf geprüft. Die persönliche Verbindung und Werkzeugauswahl im echten ChatGPT-Client sind noch nicht nachgewiesen. |
| RU49 | Jugendleitung | Per Sprache Reparaturauftrag und Ersatzteilbedarf erfassen | teilweise | Die tatsächlichen MCP-Aktionen sind geprüft. Sprachinterpretation und Nutzung im persönlich verbundenen ChatGPT-Client bleiben offen. |
| RU50 | Eltern | Eigenes Kind per Chat zum Training anmelden | teilweise | Die geschützte MCP-Anmeldung ist geprüft. Der Ablauf im persönlich verbundenen ChatGPT-Client ist noch nicht nachgewiesen. |

## Priorisierte Lücken

1. **P1 – Mailversand:** Resend-Schlüssel, verifizierten Absender und APP_ORIGIN einrichten; echte Reset-Mail prüfen (RU03).
2. **P1 – ChatGPT:** Persönlichen OAuth-Zugang verbinden und Lesen, Reparatur/Einkauf sowie Kinderanmeldung im echten ChatGPT-Client prüfen (RU48–RU50).
3. **P1 – Trainingsabsagen:** Sichtbaren Absagestatus und aktive Benachrichtigung mit erhaltener Anmeldehistorie ergänzen (RU15).
4. **P2 – Anwesenheit:** Tatsächliche Anwesenheit zusätzlich zur Anmeldung erfassen. Dies ist zusätzlicher Alltagsbedarf gegenüber der bisherigen Anmeldungsfunktion (RU19).
5. **P2 – Betrieb:** D1-Export und Probe-Restore in einer separaten Cloudflare-Testdatenbank ausführen (RU47).

## Behobene Fehlbedienungen

Vorher zeigten neun API-Szenarien tatsächliche Fehler: Leerzeichen als
Boots-/Gruppen-/Werkstatt-/Termintitel, unmögliche Zuordnungsdaten, still
normalisierte ungültige oder mehrdeutige Terminzeiten, Text statt echter
Boolean-Auswahl, fehlende Bildkennung beim älteren Uploadweg und Wiederanlage
einer gelöschten Person. Ein weiterer Fehler wurde im Browser gefunden:
Ein Doppelklick konnte eine Trainingsanmeldung sofort wieder zurücknehmen.
Alle zehn Fehlerszenarien sind korrigiert und erneut erfolgreich geprüft.
Zusätzliche Fehler in Testselektoren (Navigationszähler und Suchfeldname)
waren keine App-Fehler und sind nicht als Produktkorrektur gezählt.

## Nachweise

Der gesamte automatisierte Testbestand umfasst 141 bestandene Tests. npm ci, npm test, Produktionsbuild und Worker-Dry-Run sind erfolgreich. Kataloge: tests/usability-cases.mjs und tests/regular-use-cases.mjs. Wiederholung: scripts/qa/README.md. Eigenständiger HTML-Bericht mit allen 100 Screenshots wird separat bereitgestellt.