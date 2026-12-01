# 50 Fehlbedienungsfälle

Stand: 30.11.2026. Alle 50 Prüfungen nach den Korrekturen erfolgreich.

Ein Screenshot der App begleitet jeden Fall. Das Feld ui im technischen Ergebnis unterscheidet UI-Akzeptanzprüfungen von Ansichten nach API-Prüfungen. Letztere sind kein Nachweis einer kompletten UI-Interaktion.

| ID | Fehlbedienung | Erwartetes Verhalten | Vorheriges Produktproblem | Endstand |
|---|---|---|---|---|
| UC01 | Falsches Passwort und unbekannte Adresse | Neutrale Fehlermeldung, kein Zugang. | Keines festgestellt | PASS |
| UC02 | E-Mail mit Großbuchstaben und Leerzeichen | Persönliche Anmeldung funktioniert nach Normalisierung. | Keines festgestellt | PASS |
| UC03 | Anmeldung ohne Eingaben | Leere Eingaben erlauben keinen Zugang. | Keines festgestellt | PASS |
| UC04 | Abgebrochene oder kaputte JSON-Anfrage | Verständlicher Fehler statt Serverabsturz. | Keines festgestellt | PASS |
| UC05 | Alter Tab nach dem Abmelden | Die alte Sitzung hat sofort keinen Datenzugriff mehr. | Keines festgestellt | PASS |
| UC06 | Zu kurzes neues Passwort | Passwort bleibt unverändert, das alte funktioniert weiterhin. | Keines festgestellt | PASS |
| UC07 | Einladungslink zweimal öffnen | Zweite Einlösung wird abgewiesen. | Keines festgestellt | PASS |
| UC08 | Eltern öffnen Kontenverwaltung direkt | Keine Konten oder Adminrechte für Eltern. | Keines festgestellt | PASS |
| UC09 | Letztes eigenes Adminkonto löschen | Eigenes Adminkonto bleibt erhalten. | Keines festgestellt | PASS |
| UC10 | Rolle und E-Mail über eigenes Profil ändern | Nur Name/Telefon ändern sich, Rolle und Login bleiben geschützt. | Keines festgestellt | PASS |
| UC11 | Bootsname besteht nur aus Leerzeichen | Kein unsichtbares Boot wird angelegt. | Ja, behoben | PASS |
| UC12 | Bereits vergebene Bootsnummer | Kein zusätzliches Boot und keine halbe Teileliste. | Keines festgestellt | PASS |
| UC13 | Segelnummer hat vier oder sieben Stellen | Ungültige Nummern werden verständlich abgelehnt. | Keines festgestellt | PASS |
| UC14 | Segelnummer mit führender Null und ohne Abstand | GER-Format wird vereinheitlicht, Nullen bleiben erhalten. | Keines festgestellt | PASS |
| UC15 | Boot mit gelöschtem Bootstyp speichern | Ungültiger Typ erzeugt weder Boot noch Teile. | Keines festgestellt | PASS |
| UC16 | Gruppe nur mit Leerzeichen | Keine namenlose Gruppe wird angelegt. | Ja, behoben | PASS |
| UC17 | Gruppe zu ihrer eigenen Untergruppe machen | Kreis wird verhindert und bestehende Struktur bleibt erhalten. | Keines festgestellt | PASS |
| UC18 | Zuordnung am 31. Februar | Unmögliches Datum wird vor dem Speichern abgelehnt. | Ja, behoben | PASS |
| UC19 | Kind oder Boot doppelt vergeben | Überlappende Zeiträume werden ohne Teiländerung abgewiesen. | Keines festgestellt | PASS |
| UC20 | Werkstattauftrag ohne sichtbaren Titel | Kein leerer Reparaturauftrag entsteht. | Ja, behoben | PASS |
| UC21 | Schadenteil gehört zu anderem Boot | Falsche Teilezuordnung wird verhindert. | Keines festgestellt | PASS |
| UC22 | Schaden mehrfach speichern und wieder in Ordnung setzen | Genau ein offener Auftrag, nach Behebung geschlossen. | Keines festgestellt | PASS |
| UC23 | Erledigt als Text „false“ statt als Auswahl | Fehlerhafter Wert erledigt keinen Auftrag versehentlich. | Ja, behoben | PASS |
| UC24 | Textdatei wird als JPEG ausgewählt | Beide Foto-Uploadwege lehnen falsche Bilddateien ab. | Ja, behoben | PASS |
| UC25 | Kinderfoto ohne Einwilligungsbestätigung | Ohne Bestätigung wird kein Kinderfoto gespeichert. | Keines festgestellt | PASS |
| UC26 | Foto-Link an andere Familie weitergeben | Andere Familie und anonyme Aufrufe bekommen kein Foto. | Keines festgestellt | PASS |
| UC27 | Vorname oder Nachname fehlt | Keine unvollständige Person wird angelegt. | Keines festgestellt | PASS |
| UC28 | Vertippte E-Mail-Adresse beim Kontakt | Ungültige Adresse bleibt nicht gespeichert. | Keines festgestellt | PASS |
| UC29 | Telefonnummer aus viel zu langem Text eingefügt | Zu lange Kontaktangaben werden abgewiesen. | Keines festgestellt | PASS |
| UC30 | Kind als Erziehungsberechtigten auswählen | Familienverknüpfung und Name bleiben bei Fehler unverändert. | Keines festgestellt | PASS |
| UC31 | Kontakt wurde in anderem Tab bereits gelöscht | Veralteter Speicherauftrag erzeugt keine Geisterperson. | Ja, behoben | PASS |
| UC32 | Elternkontakt löschen, alter Tab bleibt offen | Zugehöriger Zugang verliert sofort die Datenrechte. | Keines festgestellt | PASS |
| UC33 | Elternrolle einem Trainer zuweisen | Unpassende Kontorolle wird verhindert. | Keines festgestellt | PASS |
| UC34 | Trainer bearbeitet Termin einer fremden Gruppe | Fremder Termin bleibt unverändert. | Keines festgestellt | PASS |
| UC35 | Endzeit vor Start oder gleich Start | Ungültige Terminspanne wird abgelehnt. | Keines festgestellt | PASS |
| UC36 | Termin nur mit Leerzeichen als Titel | Kein unsichtbarer Termin wird angelegt. | Ja, behoben | PASS |
| UC37 | Termin am 30. Februar oder ohne Zeitzone | Unmögliche oder mehrdeutige Zeit wird nicht still verschoben. | Ja, behoben | PASS |
| UC38 | Trainer aus falscher Gruppe auswählen | Trainer und Gruppe müssen tatsächlich zusammenpassen. | Keines festgestellt | PASS |
| UC39 | Doppelklick auf Trainingsanmeldung und erneute Abmeldung | Nur eine Anmeldung, Zustand bleibt nach erneutem Lesen erhalten. | Ja, behoben | PASS |
| UC40 | Fremdes Kind zum Training anmelden | Eltern können keine fremden Kinder anmelden. | Keines festgestellt | PASS |
| UC41 | Zum bereits vergangenen Training anmelden | Vergangene Trainings nehmen keine Anmeldung an. | Keines festgestellt | PASS |
| UC42 | Leeren Einkaufsbedarf absenden | Leerer Titel oder leere Menge werden abgelehnt. | Keines festgestellt | PASS |
| UC43 | Bestellt und geliefert verschwinden aus offener Liste | Boot und Mengen bleiben in der Lieferhistorie erhalten. | Keines festgestellt | PASS |
| UC44 | Eltern markieren Bedarf selbst als bestellt | Statusverwaltung bleibt Leitung/Admin vorbehalten. | Keines festgestellt | PASS |
| UC45 | Andere Familie sucht allgemeinen Bedarf | Private allgemeine Anfragen anderer Familien bleiben verborgen. | Keines festgestellt | PASS |
| UC46 | Inzwischen gelöschte Einkaufsposition speichern | Verständliches Nicht-gefunden statt neuer Duplikatposition. | Keines festgestellt | PASS |
| UC47 | Plugin ohne Anmeldung verwendet | Kein Zugang ohne Token; Anmeldediscovery ist erreichbar. | Keines festgestellt | PASS |
| UC48 | OAuth-Rücksprungadresse wurde ausgetauscht | Keine Weiterleitung auf fremde Zieladresse. | Keines festgestellt | PASS |
| UC49 | Abgelaufenen ChatGPT-Zugang weiterverwenden | Abgelaufene Tokens liefern keine Werkzeuge oder Vereinsdaten. | Keines festgestellt | PASS |
| UC50 | HTML oder Skript aus Zwischenablage in Notiz | Notiz bleibt Text und wird nicht ausgeführt. | Keines festgestellt | PASS |