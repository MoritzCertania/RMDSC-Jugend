# Kurzanleitung für Admins und Jugendleitung

## Start und Konten

Jeder Admin verwendet ein persönliches Konto mit E-Mail-Adresse. Für eine neue Installation richtet der Betreiber das erste Konto nach `EMAIL.md` ein. Danach meldet sich jedes Mitglied mit eigenem Konto an. Einladungs- und Passwortlinks erzeugt die App; der Admin schickt sie selbst per E-Mail oder Messenger. Über den Link legt jede Person ihr Passwort selbst fest. Passwörter werden nie im Klartext gespeichert oder verschickt. Das „Kamera“-Feld öffnet auf unterstützten Handys die Rückkamera; „Foto auswählen“ öffnet die Dateiauswahl.

1. Unter **Menschen & Gruppen** zunächst Trainingsgruppen und Trainer anlegen. Bei Trainern die betreuten Gruppen markieren.
2. Erziehungsberechtigte als **Eltern** mit verifizierter E-Mail und optional Telefonnummer anlegen. Kinder als **Kinder** anlegen und passende Erziehungsberechtigte markieren. Beide Richtungen der Zuordnung sind möglich. Ein Elternteil kann mehrere Kinder betreuen.
3. Beim Kind **Opti zuordnen** wählen, Opti sowie Von/Bis eintragen. Gleichzeitig kann ein Kind nur einen Opti haben und ein Opti nur einem Kind zugeordnet sein. Überschneidungen werden abgewiesen. Zukünftige Zuweisungen sind möglich.
4. Beim Elternkontakt **Konto einladen** wählen. Jugendleitung kann ausschließlich Eltern einladen. Admins können unter **Verwaltung** weitere Rollen einladen. Für Trainer muss die Person als Trainer angelegt sein. Minderjährige erhalten keine eigenen Konten.
5. Die App zeigt nach "Einladungslink erzeugen" den Link mit "Link kopieren" und "Per E-Mail senden". Die eingeladene Person öffnet den Link und setzt ein mindestens 12 Zeichen langes Passwort. Ab dann sieht sie ausschließlich ihre freigegebenen Vereinsdaten.

Vergessenes Passwort: auf der Anmeldeseite **Passwort vergessen?** wählen, persönliche E-Mail-Adresse eingeben und den per E-Mail zugesandten Link innerhalb einer Stunde öffnen. Nach Passwortänderung sind andere Geräte abgemeldet. Für abgelaufene Einladungen oder als Hilfe kann ein Admin weiterhin unter Verwaltung → Nutzerkonten "Link erzeugen" verwenden. Ohne eingerichteten Resend-Versand zeigt die App einen Einrichtungshinweis; der Betreiber folgt `EMAIL.md`. Eine Person, deren E-Mail geändert wird, hat dadurch nicht automatisch eine andere **Anmelde-E-Mail**: dafür altes Konto löschen und die Person neu einladen. Eine Vereins-Kontaktadresse und die Kontoidentität sind bewusst getrennt.

## Boote, Kinderfotos und Regatta-Logbuch

**Opti-Flotte → Boot → Boot & Fotos:** Segelnummer (GER mit fünf oder sechs Ziffern), Name und Lagerplatz bearbeiten. Unter Bootsbilder Fotos ziehen, auswählen oder mit der Kamera aufnehmen. Das neueste Bild dient als Vorschaubild. Putzschritte, Helferrollen und Stations-PDF sind entfernt. Alte Ablauf- und Teamfelder sind auch über die API nicht mehr verfügbar. Historische Datenbankschemata bleiben aus Kompatibilitätsgründen unverändert.

**Teile & Schäden:** Teile prüfen, kurze Schadensnotiz erfassen. Offene Schäden erzeugen weiterhin Werkstattarbeiten. Materialfotos bleiben separat erhalten.

**Menschen & Gruppen → Kind → Kinderfoto:** Foto mit vorliegender Einwilligung hochladen. Nur Admin/Jugendleitung dürfen Bilder verwalten. Eltern sehen nur ihre eigenen Kinderfotos, Trainer nur Kinder ihrer Gruppen. Beim Löschen eines Kindes werden dessen neue Profilbilder mitgelöscht.

**Regatta-Logbuch → Regatta eintragen:** Titel, Datum, Ort, Gruppe, Erlebnisbericht und Ergebnisse erfassen. Danach das Regatta-Album füllen. Nur Bilder mit nötigen Einwilligungen hochladen. Eltern und Trainer sehen ausschließlich Alben freigegebener Gruppen. Jahr- und Gruppenfilter helfen beim Durchsehen. Eine Regatta kann bearbeitet oder samt Album gelöscht werden.

Neue Bilder werden auf maximal 1600 Pixel verkleinert und als JPEG mit höchstens 1,4 MB hochgeladen. Dateiauswahl: JPEG, PNG, WebP bis 30 MB, HEIC bitte vorher konvertieren. Kamera, Mehrfachauswahl und Drag-and-drop funktionieren ohne öffentliche Bildlinks. D1-Backups enthalten auch die neuen Bilder (`media`) und das Logbuch (`regattas`).

## Kalender

**Kalender → Termin anlegen.** Titel, Start-/Enddatum, Zeiten, Ort, Terminart, Gruppe und passenden Trainer auswählen. Alle Zeiten sind **Europe/Berlin**, unabhängig von der Gerätezeitzone. Gruppen können unter **Menschen & Gruppen** ergänzt und hierarchisch gegliedert werden. Trainer einer Hauptgruppe können auch deren Untergruppen betreuen.

Admins/Jugendleitung verwalten alle Termine. Trainer erstellen und bearbeiten eigene Termine ihrer Gruppen. Eltern sehen relevante Termine der Gruppe ihrer Kinder und übergeordneter Gruppen sowie zuständige Trainerkontakte. Im Termindialog sind E-Mail und Telefonnummer anklickbar.

## Rechte und Pflege

| Rolle         | Rechte                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| Admin         | Alle Bereiche, Konten/Rollen/Sperren/Löschen, Datenschutzkonfiguration                                  |
| Jugendleitung | Personen, Familien, Gruppen, Boote, Checks, Fotos, Werkstatt, Termine; Eltern einladen                  |
| Trainer       | Kontakte der betreuten Gruppen, zugeordnete aktive Boote, Gruppentermine; eigene Termine verwalten      |
| Eltern        | Eigene Kinder, eigene Kontakte, aktuelle/künftige Opti-Zuweisung, relevante Termine und Trainerkontakte |

Eltern und Trainer können keine Kontaktdaten, Opti-Checks oder Fotos ändern. Konto-Sperren wirken sofort durch die Datenbankregeln; geladene Informationen auf einem bereits geöffneten Gerät können natürlich nicht nachträglich aus dem Gedächtnis des Nutzers entfernt werden.

Konten unter **Verwaltung → Konten laden → Verwalten** sperren, Rollen korrigieren oder löschen. Das eigene Konto kann hier nicht gesperrt/gelöscht werden. Die Datenbank verhindert zusätzlich das Entfernen des letzten aktiven Admins. Ein zweiter Admin gewährleistet eine Vertretung. Bei Änderungen zwischen Eltern/Trainer muss der Personentyp passen; er ist nach Anlage unveränderlich, um bestehende Beziehungen zu schützen.

Kontaktkorrekturen erfolgen unter **Menschen & Gruppen**. Löschung von Kindern entfernt Familien- und Bootszuordnungen. Löschung eines Erwachsenen trennt das Profil und deaktiviert Eltern-/Trainerzugriffe. Für vollständige Löschung das zugehörige Auth-Konto ebenfalls durch einen Admin löschen. Trainer mit vorhandenen Terminen oder Gruppen mit vorhandenen Zuordnungen können nicht gelöscht werden: Termine vorher umhängen/löschen und Zuordnungen bereinigen.

Eine Werkstattlöschung entfernt den Eintrag, seine Fotos bleiben zum Opti gehörig und sind unter **Teile & Schäden** bzw. beim zugehörigen Teil erreichbar. Fotos für eine Löschanfrage ausdrücklich entfernen. Die 13 Vereins-Optis werden dauerhaft weiterverwendet; für deren spätere endgültige Ausmusterung Datenbank und Storage gemeinsam nach gesonderter Prüfung bereinigen.

## Regelmäßige Aufgaben

- Sicherungsfehler täglich kontrollieren; Wiederherstellung mindestens vierteljährlich proben.
- Monatlich aktive Konten, Rollen, Trainergruppen und Ausgetretene prüfen.
- Personen nach der eingestellten Prüffrist prüfen und nicht mehr benötigte Daten löschen. Die Frist erzeugt **keine automatische Löschung**.
- Vor Saisonbeginn Bootsdaten und Zuordnungen aktualisieren.
- Datenschutztexte in der App und auf der öffentlichen Anmeldeseite synchron halten.
- Bei Datenschutz-Auskunft die betroffenen Datensätze gezielt zusammenstellen (z. B. im Cloudflare-Dashboard unter D1 → rmdsc-jugend → Console); nie eine vollständige Vereinsliste an eine Familie geben.

## Bootstypen, Mitglieder und Trainingsanmeldungen

- **Bootsflotte → Boot anlegen:** Opti, ILCA oder weiteren angelegten Bootstyp wählen.
  Die passende Teileliste wird automatisch erzeugt. Bootstypen lassen sich mit
  eigener Teileliste ergänzen; bestehende Material- und Schadendaten bleiben erhalten.
- **Personen:** Vorname und Nachname getrennt erfassen. Der vollständige Name wird
  automatisch zusammengesetzt. „Mitglied“ ist ein Personentyp ohne Eltern- oder
  Trainerzuordnung; die Kontorolle wird separat verwaltet.
- **Mein Profil:** Das Admin-Konto ist mit einer eigenen Mitgliedsperson verknüpft.
  Vor-/Nachname und Telefonnummer ergänzen. Bestehende Namen wurden verlustfrei
  übernommen; bei zusammengesetzten Namen die Aufteilung bitte kontrollieren.
- **Verwaltung:** Aktive Admins stehen unter „Wer hat Adminrechte?“. Die Kontenliste
  lädt automatisch. Andere erwachsene Mitglieder als Admin einladen oder deren
  Rolle/Aktivstatus ändern. Das eigene Konto und der letzte aktive Admin sind geschützt.
- **Kalender → Training:** Eltern melden ihre eigenen Kinder zur passenden Gruppe
  an oder wieder ab. Trainer sehen und verwalten die Anmeldungen ihrer Gruppen.
  Vergangene Trainings sind nur lesbar; Anmeldungen bleiben dokumentiert.

## Einkauf & Material

**Einkauf & Material → Bedarf hinzufügen** oder **Boot → Einkauf**. Material,
Menge/Einheit, Notiz und optional Lieferant angeben. Allgemeiner Vereinsbedarf
hat keine Bootszuordnung; beim Einstieg aus einem Boot wird sie fest übernommen.

Standardansicht **Noch zu bestellen**. Admin/Jugendleitung markieren als
**Bestellt** und später **Geliefert**; Positionen wechseln in die entsprechende
Ansicht, werden aber nicht automatisch gelöscht. Zuordnung und Statuszeitpunkte
bleiben erhalten. Über **Wieder offen** kann ein irrtümlicher Status korrigiert
werden. Bearbeiten und endgültiges Löschen sind ebenfalls möglich.

Eltern/Trainer können eigenen offenen Bedarf anfordern und bearbeiten. Andere
Familien sehen keine allgemeinen Anfragen fremder Konten. Bootsbezogene Einträge
folgen den bestehenden Bootsrechten. Bestellte Positionen können nur noch von
der Leitung bearbeitet werden. Ein Statuswechsel dokumentiert einen Einkauf;
die App löst keine Bestellung oder Zahlung bei einem Lieferanten aus.

## ChatGPT-Plugin

Siehe `CHATGPT.md`. Die Verbindung nutzt persönliche OAuth-Freigabe und dieselben
serverseitigen Rechte. Unter **ChatGPT → Meine verbundenen Zugänge** kann jedes
Mitglied seine Freigaben widerrufen. Kontosperre und Rollenänderung wirken sofort;
ein Passwortwechsel widerruft vorhandene Chat-Zugänge und andere App-Sitzungen.

## Absagen, Anwesenheit und Hinweise

Im Termin „Termin absagen“ wählen und einen kurzen Grund angeben. Die Absage
kann zurückgenommen werden; beide Aktionen informieren die betroffenen Konten.
Anmeldungen bleiben erhalten. Nur Admins können einen abgesagten Termin nach
klarer Löschbestätigung einschließlich Anmelde-/Anwesenheitshistorie entfernen.

Anwesenheit ist im Trainingsdialog ab 30 Minuten vor Beginn erfassbar. Eltern
sehen den eigenen Status, können ihn aber nicht selbst setzen. Die Glocke
öffnet persönliche Benachrichtigungen. Unter Verwaltung stehen Versandstatus,
Testmail an das eigene Konto und Sicherungshinweise.
