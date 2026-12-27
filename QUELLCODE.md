# CM Nesting 0.9.9

Das Setup enthält die Electron-Laufzeit mit separatem Startprozess, isolierter Oberfläche und lokaler CAD-Verarbeitung. Für den Gebrauch sind keine Entwicklerwerkzeuge erforderlich.

## Hilfe und Übersetzungen

Die Offline-Anwendung bündelt Kapitel aus guide/ und Oberflächentexte aus languages/. Die Datei names.json enthält die Sprachen in der Reihenfolge des Auswahlfeldes. desktop/native.json umfasst Menü, Dialoge und Setup in denselben Sprachen. Beim Build werden nur lokale Dateien eingelesen. Ein Übersetzungsdienst ist nicht erforderlich.

Die deutschen Texte sind die Referenz. Für Teile der Übersetzungen kamen lokal ausgeführte Argos-Translate-Modelle und eine anschließende Begriffsprüfung zum Einsatz. Bei Änderungen immer Platzhalter, Kapitelkennungen, Maßangaben und die Zuordnung zwischen Bedienoberfläche und Handbuch kontrollieren. Die Texte der Werkstattberichte, das Changelog und bestehende Bezeichnungen in Projekten behalten ihre Originalsprache.

Für einen zusätzlichen Desktoptest kann ein lokales Electron 45.8.2 den Test tests/shell097.cjs mit dem absoluten Pfad zum entpackten resources/app ausführen. Er verwendet ein temporäres Profil und prüft das Öffnen per Dateipfad, den PDF-Export sowie die Leistungsdaten.

## Änderungen ab 0.9.9

`import099.js` zeigt die DXF-Vorschau, ordnet Ebenen zu und liest die CSV-Stückliste. Eine importierte Vorderseite speichert die ursprünglichen DXF-Daten, explizite Ebenenregeln und optional eine einzige rückseitige Zeichnung mit Wendeachse. Ältere Projekte ohne diese Angaben behalten die bisherige Erkennung. Die Bearbeitungen werden beim Laden neu aus den Quelldaten gebildet. Bei überstehenden Taschen wird nur die Kollisionsprüfung erweitert. Die eigentliche Schnittkante bleibt erhalten.

`groups099.js` verwaltet Berechnungsgruppen, Materialbestände sowie die Rückübersetzung der lokalen Kopienummern. `export.js` und `dxf-panel.js` behandeln die gesonderte Rückseitenausgabe. Die gespeicherten Estlcam-Profilkennungen bleiben unverändert.

Die Prüfungen `tests/import099.py`, `tests/groups099.py` und `tests/reverse099.py` verwenden synthetische Eingaben. Sie prüfen unter anderem fehlerhafte Zuordnungen, Projektübernahme, Platten- und Materialgrenzen sowie Drehung und Spiegelung beim Export.

## Änderungen ab 0.9.8

Das Archiv in `history098.js` verwaltet lokale Versionen mit eigener Projektkennung. Die Kennung bleibt bei einer Dateikopie erhalten. Vorlagen erhalten eine neue Kennung und übernehmen keine Reservierungen. Die Freigabe und Buchung gemeinsamer Reststücke läuft über gesonderte IndexedDB-Transaktionen in `inventory098.js`. Die lokale Archivwiederherstellung verändert diesen Bestand nicht.

`revision098.js` bereitet eine geänderte CAD-Datei vor. `desktop/revision.cjs` verwaltet die im Windows-Dateidialog ausgewählten Quelldateien. Das System prüft Metadaten beim Fensterwechsel und in regelmäßigen Abständen. Die Zuordnung ist lokal und wird nicht in die Projektdatei geschrieben. Unter `work.estlPro` speichert das Projekt in `estlcam.js` bestätigte Profilwerte. Änderungen an Konturen können Regeln ungültig machen. Die Zuordnung ist vor dem Export erneut zu prüfen.

Für das Online-Handbuch aus den Kapiteldateien nutze `node docs/handbuch.cjs --write`. Der Prüflauf `node docs/handbuch.cjs --check` vergleicht Texte und Abbildungen und prüft die Kapitelstruktur aller Sprachen. Die automatisierten Bedienprüfungen stehen unter `tests/guide097.py`, `tests/history098.py`, `tests/inventory098.py`, `tests/revision098.py`, `tests/revision_native098.cjs` und `tests/estlcam098.py`.

## Aufbau

| Bereich | Dateien |
|---|---|
| Benutzerhandbuch, F1 und PDF | guide/, handbook.js, handbook.css, book-pdf.js |
| Sprachen, Maße und Systeminformationen | languages/, locale.js, settings.js, units.js, performance.js, desktop/language.cjs, desktop/native.json, desktop/system.cjs |
| Projektsymbol und Explorer-Zuordnung | desktop/icon.py, desktop/bundle.py, desktop/installer.nsi, desktop/main.cjs |
| 0.3 · Material, Formate, Reststücke und Sperrflächen | work.js |
| 0.4 · Geometrie, Basissuche, erweiterte Optimierung und Varianten | geometry.js, nest.js, advanced.js, connect.js |
| 0.5 · Werkzeugdaten, Bearbeitungsfolge, Stege, Zeit- und Kostenansatz | cnc.js, editor.js, export.js |
| 0.6 · Zeichnung, Bearbeitung, Fang und Reparatur | editor.js, editor.css |
| 0.7 · STEP, Auflage und 3D-Plattenansicht | viewer.js, viewer.css, step-worker.js, vendor/step, vendor/viewer |
| 0.8 · Werkstattberichte, QR-Etiketten, XLSX, DXF, SVG, CSV und ZIP | reports.js, export.js, vendor/reports |
| 0.9 · Reiter, Fenster, Sicherung und Installation | workspace.js, workspace.css, desktop |
| CAD-Eingabe und persistente Projektdaten | cad.js, dxf.js, svg.js, dwg-worker.js, vendor/dwg, app.js, connect.js |
| DXF-Vorschau, Exportprofile und Ebenen | dxf-panel.js, dxf-panel.css, export.js, dxf.js, svg.js |
| Sperrflächen und 3D-Darstellung | zones.js, work.js, advanced.js, connect.js, viewer.js |
| Geometrieprüfung und Reparaturen | checks.js, checks.css, geometry.js, cnc.js, editor.js |
| Mehrkernsuche und fortlaufende Optimierung | pool.js, advanced.js, nest.js, live.js, connect.js |
| Maschinenprofile und Aufspannung | machines.js, machines.css, work.js, cnc.js |
| Startseite, Vorlagen und letzte Projekte | home.js, home.css, desktop/main.cjs, desktop/preload.cjs |
| Estlcam-Profile und Schnittfolge | estlcam.js, estlcam.css, dxf-panel.js, export.js, desktop/main.cjs |
| Bauteilbibliothek, Import und Export | library.js, library.css, desktop/main.cjs |
| Interaktive Planbearbeitung und Bemaßung | manual.js, measure.js, canvas.js, geometry.js |
| Zwischenstände und Variantenvergleich | live.js, live.css, advanced.js, app.js, connect.js |
| Optionale Zusatzteile im bestehenden Plan | fillers.js, fillers.css, advanced.js, canvas.js, app.js, reports.js |
| Materialsortierung und Optimierungsregler | work.js, connect.js, workspace.css |
| Fensterdialoge und Benachrichtigungstöne | closing.js, closing.css, desktop/main.cjs, desktop/preload.cjs, desktop/updates-ui.cjs |
| Gemeinsame Oberfläche | template.html, style.css, ui.js, canvas.js, design.js, fonts |
| Beispiele, Tests und Nachweise | demos, demo.py, tests |

Das Projektformat CM-Nesting-3 hält die ursprünglichen CAD-Dateien, die bearbeitete Fassung, Projektionen, Material- und Werkzeugdaten, Stückzahlen und den ausgewählten Plan zusammen. Alte Formate 1 und 2 können eingelesen werden. Beim Öffnen werden Geometrie und zulässige Positionen erneut geprüft. Bei alten Projekten ohne Werkstoffangabe gilt das Standardmaterial als Ausgangspunkt.

Beim Füllen laufen die Grundpositionen als temporär fixierte Teile durch die Suche. Nur die gefundenen Zusatzpositionen werden übernommen. Im gespeicherten Plan tragen sie das Kennzeichen `filler: true` und fortlaufende Exemplarnummern hinter den Auftragsteilen. Für ältere Versionen empfiehlt sich eine separate Kopie ohne Füllteile.

## Oberfläche erstellen

Im entpackten Hauptordner mit Python 3.12 ausführen.

    python3 build.py

Beim Erstellen der Oberfläche bettet `build.py` den Versionsverlauf aus `CHANGELOG.md` in `win/cm-nesting.html` ein. So lässt sich das Changelog auch offline lesen. Bei Tests in Chromium verwendet die Oberfläche einen Download als Ersatz für das native Speichern.

## Windows-Setup bauen

Getestet wurde der Paketbau auf Linux x86-64 mit Python 3.12, Node.js 24, NSIS 3.11 und 7-Zip 25.01. Der Installer selbst ist ein NSIS-Bootstrapper für das enthaltene Windows-x64-Programm. Voraussetzung sind die Unicode-Module von NSIS einschließlich MUI2 und x64.nsh. Der Ordner für den Build muss ein eigenes Arbeitsverzeichnis sein. Die Unterordner payload und inspect werden beim Bauen neu angelegt. Bestehende Inhalte dieser beiden Unterordner werden entfernt.

1. Starte build.py und lege einen leeren Build-Ordner an. Die App-Ressourcen liegen in desktop/nest.ico. Bei Bedarf erzeugt python3 desktop/icon.py sie neu.
2. Lade die offizielle Datei electron-v45.8.2-win32-x64.zip von https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip in den Build-Ordner. desktop/bundle.py vergleicht den SHA-256-Wert mit dem beim Bau geprüften Wert.
3. Kopiere desktop/build-deps/package.json und package-lock.json in den Build-Ordner und führe dort npm ci --ignore-scripts aus. resedit 2.0.3 und pe-library 1.0.1 werden nur zum Anpassen der PE-Ressourcen benötigt.
4. Stelle makensis und 7zz über PATH bereit oder setze MAKENSIS und SEVENZIP auf die ausführbaren Dateien. Bei lokaler NSIS-Installation muss NSISDIR auf das Verzeichnis mit Include und Stubs zeigen. Starte im Quellordner den folgenden Befehl.

    python3 desktop/bundle.py /absoluter/pfad/zum/buildordner

Das Skript prüft das Laufzeitarchiv, setzt Symbol und Versionsdaten, bündelt die Anwendung, erstellt eine Deinstallationsliste, baut das Setup und vergleicht nach dem Entpacken jede Nutzdatei bytegenau über SHA-256. Es erzeugt kein Signaturzertifikat. Zeitstempel im frisch gebauten Installer können abweichen.

## Tests

Benötigt werden Python, Node.js, Playwright, Shapely, svgpathtools, cadquery, ezdxf, PyMuPDF, Pillow, openpyxl, zxing-cpp und Chromium. CHROME_BIN auf dessen ausführbare Datei setzen. Die Tests im Stammordner starten.

    bash qa.sh

Die zusätzlichen Tests in tests/dxf093.py und tests/export_panel093.py lesen die erzeugten DXF-Dateien unabhängig mit ezdxf ein. Sie prüfen unter anderem Ebenen, Nullpunkte, die Lage gedrehter Kreise und Bögen, die Strichgravuren, beide DXF-Formate und den ZIP-Inhalt. tests/checks093.py prüft die Fundstellen und die manuelle Übernahme von Reparaturen. tests/zones093.py testet das grafische Bearbeiten, die Sperrwirkung, die Höhen und die 3D-Darstellung. Die DXF-Prüfung benötigt keine installierte CAM-Software.

Die Skripte tests/manual095.py, tests/layout095.py, tests/library095.py, tests/fill095.py und tests/zones095.py prüfen die Planbearbeitung, Messungen, Live-Suche, Bibliothek, Füllregeln und Sperrflächen. tests/dxf_clearance095.py liest die exportierten DXF-Dateien des Spannmittelbeispiels mit ezdxf ein und vergleicht die Abstände zu den Sperrflächen mit Shapely. Der Test läuft einmal mit Kreisbögen und einmal mit Linienzügen.

tests/solver096.js prüft die Verteilung der Versuche, den Austausch von Plänen, Schrägeinpassung, Verschieben und Tauschen. tests/pool096.py prüft die realen Web Worker einschließlich Abbruch, Übernahme, Folgerunde und Rückfall auf einen Thread. tests/home096.py, tests/machines096.py und tests/estlcam096.py prüfen die neuen Dialoge, Vorlagen, Maschinenprofile und die erweiterten DXF-Dateien. Die Estlcam-Übergabe wird mit einem simulierten Prozessstart geprüft. Ein externes CAM ist für die Tests nicht erforderlich.

Die Datei tests/native_test.cjs prüft die Prozessschnittstelle mit simulierten Electron-Ereignissen und echten temporären Dateien. tests/native_smoke.cjs ist ein zusätzlicher Test für eine echte Electron-Laufzeit. Übergebe als letztes Argument den absoluten Pfad zum entpackten Ordner resources/app. Der Test ersetzt den Speicherdialog durch temporäre Ziele und prüft das Öffnen des Fensters, CAD-Worker, Neuberechnung und Schreiben aller Dateitypen. Dieser Test wird separat gestartet.

    electron tests/native_smoke.cjs /absoluter/pfad/zu/resources/app

Der optionale DWG-Formattest verwendet python3 tests/dwg_worker_test.py --matrix PFAD mit den Testdateien aus GNU LibreDWG 0.15. Externe Testzeichnungen sind nicht enthalten. Die eigenen Dateien werden in tests/fixture_dwgs.py und tests/step_examples.py beschrieben.

## Drittkomponenten

Hinweise.txt und die Ordner unter vendor enthalten Lizenztexte, Bibliotheksquellen, Wiederherstellungsskripte und Herkunftsangaben. Die Windows-Laufzeit wird separat vom offiziellen Anbieter geladen, ihre Lizenztexte werden beim Paketbau mitgeliefert. Die Anwendung lädt im Betrieb keine CAD-Module nach.


Die optionale Prüfung der Paketstruktur benötigt das Python-Paket pefile. Nach dem Paketbau im Quellordner aufrufen.

    python3 tests/package_check.py /absoluter/pfad/zum/buildordner

Die Windows-Prüfung mit zwei vollständigen Setups steht in tests/installer_windows.ps1. Sie läuft auf einer leeren Windows-Testmaschine in GitHub Actions. Unter Linux prüft tests/installer_test.py die generierten Transaktionen durch simulierte Fehler.
