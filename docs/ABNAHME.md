# Abnahme und Prüfprotokoll

## In dieser Umgebung geprüft

- `npm run build`: TypeScript und vollständiges Produktionsbundle.
- TypeScript-Prüfung umfasst auch den Worker (`worker/`).
- Produktionsabhängigkeiten geprüft; PDF-Bibliothek auf jsPDF 4.2.1 aktualisiert.
- `npm test`: der echte Worker gegen eine D1-Nachbildung (`node:sqlite`, Fremdschlüssel an), über die Schnittstelle mit Anmeldung, Einladungslinks und Cookies; zwei getrennte Testfamilien und Trainergruppen. Die Testpersonen tragen TEST-Namen und `example.invalid`-Adressen; sie werden nicht in einem Vereinsprojekt angelegt.
- Geprüft: 13 Optis/117 Teile, Familiengrenzen inkl. direkter Abfrage fremder Fotos, Gruppensicht für Trainer, nur eigene Trainertermine editierbar, Jugendrechte, keine Kontoverwaltung für Jugendleitung, gesperrte Konten, einmalige Links, Passwortregeln, Abmeldung anderer Geräte, Fehlversuch-Sperre, fremde Herkunft (CSRF) abgewiesen, überschneidende Zuordnungen, ungültige Familienbeziehungen, atomare Kontaktpflege, Gruppenhierarchie ohne Kreise, automatische Werkstatteinträge, Löschschutz bei verknüpften Daten.
- Kontorechte als zusätzliche Angriffsmatrix: Eltern/Trainer können keine Einladungen oder Kontoverwaltung ausführen, Jugendleitung keine höheren Rollen einladen, keine Kinderkonten, kein Selbstlöschen.
- Berlin-Zeiten: Sommer/Winter, Monatsgrenzen, nicht existierende DST-Stunde.

## Noch gegen die eingerichtete Cloudflare-Instanz prüfen

Die automatischen Tests (`npm test`) prüfen Worker, Rechte und Datenbanklogik gegen eine D1-Nachbildung, aber nicht die echte Cloudflare-Umgebung, Handys und Browser. Folgende Punkte sind daher verbindliche Freischaltungschecks nach Deployment:

1. **Anmeldung:** Ohne Sitzung dürfen REST-Aufrufe keine Vereinsdaten liefern. Eine öffentliche Registrierung gibt es nicht. Falsches Passwort zurückweisen, richtiges anmelden, abmelden und Sitzungsverlust prüfen.
2. **Einladung:** Zwei synthetische Familien mit je Testpostfach und ein Testtrainer anlegen. Jugendleitung darf Eltern einladen, nicht Admin/Trainer/Jugendleitung. Admin lädt Trainer ein. Die App zeigt den Einladungslink; er öffnet die Passwortfestlegung, auch auf einem anderen Gerät. Erneut verwendeter Link muss scheitern. Gesperrtes oder nicht freigeschaltetes Konto darf keine Daten lesen.
3. **Neues Passwort:** Admin erzeugt in der Kontenliste einen Link, Person setzt darüber ein neues Passwort, altes Passwort scheitert, neues funktioniert. Andere Geräte sind danach abgemeldet. Nach 10 Fehlversuchen greift die Sperre.
4. **Familienrechte:** Als Eltern A direkt mit dem eigenen Token Kind, Kontakt, Zuordnung und Foto-UUID von Familie B über `/api/data` und `/api/photos/…` abfragen. Keine Daten zurückbekommen. Eltern A sehen eigenes Kind, aktuellen/künftigen Opti, dessen Gruppentermine und Trainerkontakt. Eltern dürfen weder Kontakte noch Boote/Termine/Fotos verändern.
5. **Trainerrechte:** Trainer A sieht ausschließlich Kinder/Eltern der eigenen Gruppen. Andere Gruppen weder per Oberfläche noch direkter UUID-Abfrage. Eigener Termin erstellbar/editierbar/löschbar; fremder Trainertermin nicht. Keine Kontoverwaltung oder Rolleneskalation.
6. **Opti und Foto:** Jugendleitung markiert „Segel → Reparatur nötig“, ergänzt Notiz und nimmt auf einem echten Handy ein unpersönliches Testfoto auf. Genau ein offener Werkstatteintrag. Neustart/anderes Gerät zeigt Zustand, Notiz und Foto. Große Handyfotos werden verkleinert, falsches Format wird zurückgewiesen. Eltern B und anonymer Direktaufruf erhalten das Foto nicht. Löschen entfernt das Foto.
7. **Zuordnung:** Zwei Eltern zu einem Kind, ein Elternteil zu zwei Kindern, Zeitraum und Opti speichern. Überlappende Zeiträume serverseitig abweisen. Personenkorrektur mit fehlerhafter Zuordnung darf keine Teiländerung hinterlassen.
8. **Kalender:** Mit Trainer aus Gruppe einen echten **TEST**-Termin erstellen, Endzeit nach Start, Gruppe und Kontakt prüfen. Eltern der betreffenden Gruppe sehen ihn, fremde Eltern nicht. Monats-/Listendarstellung und Filter prüfen; Termin ändern und löschen. Danach wieder leerer Kalender.
9. **Sperren/Löschen:** Admin sperrt eingeloggten Testnutzer: erneute direkte API- und Fotoaufrufe sind sofort unzulässig. Testkonto und Personen entsprechend der Anleitung löschen. Trainer mit referenziertem Termin kann erst nach Bereinigung gelöscht werden. Eigenes Admin-Konto kann in der App nicht gelöscht werden.
10. **Betrieb:** Domain mit HTTPS und CSP, Export nach `BACKUP.md` ausführen, Probe-Restore in eine Testdatenbank inkl. Fotos und Rollen, danach Testdaten entfernen. Kalender muss ohne erfundene Termine starten, Flotte mit Opti 1–13.

Die App bleibt bis zum erfolgreichen Abschluss dieser Checks ein eingerichtet zu prüfendes Projekt, kein behauptet freigeschalteter Vereinsdienst.

## Segelnummern

- Admin/Jugendleitung: bei einem Test-Opti `GER 00001` und `GER 012345` speichern, neu laden und führende Nullen prüfen. Auch `ger00001` bzw. nur Ziffern werden einheitlich formatiert.
- Vier/sieben Ziffern, Buchstaben in der Nummer und andere Länderkürzel zurückweisen; ein leeres Feld bleibt erlaubt.
- Flotte, Suche (auch `GER012345`), Werkstatt, Opti-Auswahl, Kind-Zuordnung zeigen dieselbe Nummer. Eltern/Trainer können sie sehen, aber nicht ändern.
- Migration 2 ergänzt das Feld in einer vorhandenen D1-Datenbank; Boote, Kontakte, Teile, Checks und Zuordnungen bleiben erhalten.

## Passwort-E-Mails

Resend nach `EMAIL.md` konfigurieren und die echte Zustellung an ein persönliches Testkonto prüfen. Die automatischen Tests simulieren ausschließlich die Resend-HTTP-Antwort und verschicken keine echten Mails. Prüfen: Link läuft nach einer Stunde ab, lässt sich nur einmal einlösen, erlaubt vor der Passwortänderung keine Vereinsdaten und widerruft danach alte Sitzungen und andere Links. Ein unbekanntes/gesperrtes Konto bekommt keine Mail, die sichtbare Antwort bleibt neutral. Ohne Mailkonfiguration muss die App einen klaren Fehler zeigen. Keine automatische Anlage von `admin/admin`; bestehende Konten bleiben benutzbar.

- Keine Einwinterungs-Checkliste oder Helferrollen. Die API liefert keine Team- oder Fortschrittsdaten dieses Ablaufs und lehnt alte Schreibaufrufe ab. Bootsdaten, Teile, Fotos, Werkstatt und Zuordnungen bleiben erhalten.


## Erweiterung: Mitglieder, Flotte, Training, Einkauf und ChatGPT

41 automatisierte Tests bestanden. Zusätzlich 35 Schritte in Chromium mit
Screenshot je Schritt gegen den tatsächlichen Worker und eine isolierte
SQLite-D1-Testdatenbank: ILCA mit sechsstelliger GER-Nummer und passender
Teileliste, eigener Bootstyp, Mitglied mit getrennten Namen, persönliches
Adminprofil, Kontoverwaltung, bootsbezogener und allgemeiner Einkauf,
Bestellt/Geliefert mit erhaltener Bootszuordnung, eigene Trainingsanmeldung
und Abmeldung einschließlich Reload, private Kinderfotos, OAuth-Freigabe,
Widerruf und Bildschirmbreiten 320/390/820/1440 Pixel ohne horizontalen Überlauf.
Screenshots wurden visuell geprüft. Keine echten Kinder- oder Kontaktdaten.

Der offizielle MCP-SDK-Client prüfte Initialize, 29 Werkzeuge, Reparaturauftrag
und bootsbezogenen Einkauf mit vollständigem OAuth-PKCE-Ablauf. Tests prüfen
zusätzlich Code-Replay, Refresh-Rotation, Familiengrenzen, Rollensperren und
Passwortwechsel. Das ersetzt nicht die persönliche ChatGPT-Freigabe des Nutzers.
Resend wurde in den Tests simuliert; reale E-Mail-Zustellung und eine Aufnahme
mit einer echten Handykamera sind damit nicht nachgewiesen.
