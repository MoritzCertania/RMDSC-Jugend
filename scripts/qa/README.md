# Wiederholbare Nutzungsprüfung

Die Kataloge in tests/usability-cases.mjs und tests/regular-use-cases.mjs
beschreiben je 50 konkrete Ziele. Jeder Fall erhält eine frische D1-Nachbildung.
npm test führt die automatischen fachlichen Prüfungen mit aus.

fulfillment bewertet das vollständige Nutzerziel separat vom technischen
Testergebnis. Ein geprüftes Teilstück darf bei fehlendem Betriebsschritt oder
fehlender Funktion nicht als vollständig realisiert gewertet werden.

## Browser und Screenshots

Voraussetzungen: Node 24, installierte Projektabhängigkeiten, gebautes dist,
Chromium und playwright-core. Der Browser arbeitet ausschließlich gegen einen
lokalen HTTPS-Testserver mit dem echten Worker. Keine Produktionskonten verwenden.

    npm ci
    npm test
    npm run build
    openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/rmdsc-ui.key \
      -out /tmp/rmdsc-ui.crt -subj '/CN=localhost' -days 1
    node scripts/qa/usability-browser.mjs
    RMDSC_QA_MODE=regular node scripts/qa/usability-browser.mjs
    python3 scripts/qa/report.py

RMDSC_PLAYWRIGHT gibt bei Bedarf den Pfad zu playwright-core/index.mjs an,
RMDSC_CHROMIUM die Chromium-Datei. Die Standardpfade passen zur verwendeten
Testumgebung. RMDSC_TEST_KEY und RMDSC_TEST_CERT ändern die Zertifikatpfade.
Nur das lokale Testzertifikat wird im Testbrowser ohne Vertrauensprüfung geöffnet.

Ausgaben standardmäßig unter /workspace/rmdsc-50-systemtest und
/workspace/rmdsc-50-regulaer. Über RMDSC_QA_OUT ändern.
RMDSC_QA_CASES=23,50 wiederholt gezielt Fälle und ersetzt deren Ergebnisse
im vorhandenen Bericht. Der lokale Testserver nutzt Port 5433; keine parallelen
Browserläufe auf demselben Port starten.

Jeder Fall enthält API-/Zustandsprüfungen und einen Screenshot der echten App.
ui unterscheidet UI-Akzeptanzprüfungen von Ansichten nach API-Prüfungen. Eine
Ansicht allein wird nicht als vollständige UI-Interaktion ausgegeben.
Browserfehler und technische Fehlschläge verhindern den erfolgreichen Bericht.

report.py erzeugt Markdown-Kataloge in docs sowie einen eigenständigen
HTML-Bericht und ein ZIP mit allen Screenshots. Es setzt vollständige
erfolgreiche technische Läufe voraus. Produktlücken bleiben offen ausgewiesen.
Screenshots und Bericht visuell kontrollieren; ausschließlich synthetische
Testdaten verwenden. Die HTML-Datei bindet Bilder ein und lädt keine externen
Ressourcen; das ZIP enthält zusätzlich die maschinenlesbaren Prüfergebnisse.

Die wiederverwendbaren Vereinslinks werden gegen dieselbe lokale D1-Nachbildung
im gebauten UI getestet:

    node scripts/qa/group-invites-browser.mjs

Die optionale Variable RMDSC_QA_OUT speichert einen Screenshot der Verwaltung.
Der Ablauf erzeugt und kopiert einen Link, registriert zwei Konten, prüft die
eingeschränkte Sicht, deaktiviert den Link und sperrt genau ein Konto.
