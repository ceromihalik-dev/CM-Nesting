# STEP-Import in CM Nesting

**Der STEP-Import verwendet Open CASCADE Technology (OCCT) 7.6.1 über occt-import-js 0.0.23.** Die Bibliotheken laufen im lokalen Browser in einem eigenen Worker. Der Import erfordert keinen Onlinedienst.

## Verarbeitung

OCCT liest STEP im Austauschformat ISO 10303-21 und gibt triangulierte Flächen in Millimetern aus. Die eingestellte lineare Netztoleranz beträgt 0,01 mm. Das ist keine Garantie für die Maßgenauigkeit jedes abgeleiteten Schnittwegs. Für jede Komponente wählt die Automatik die größte einzeln erkannte Planfläche. Fehlt eine Planfläche, zeigt die Software eine Warnung und verwendet ersatzweise die XY-Projektion. Bei einer schräg montierten Platte richtet sie die Ebene an einer langen Randkante aus. Die Wahl von XY, XZ oder YZ überschreibt diese Automatik für die gesamte importierte Datei.

Die Software projiziert die Flächen eines Bauteils und vereinigt die belegten Flächen. Dadurch bleiben durchgehende Löcher offen, während der Boden einer Tasche die entsprechende Stelle füllt. Unabhängige Bauteile werden zur Kontrolle nebeneinander angeordnet. Die Positionen einer Baugruppe dienen nicht als Nesting-Vorgabe. Projizierte Kanten werden intern auf 0,0001 mm gerundet.

Unvollständige Schalen, komplexe Freiformflächen, schräg liegende Bohrungen und uneindeutige Auflageflächen erfordern eine Kontrolle der gewählten Projektion. Die Verarbeitung erzeugt einen 2D-Umriss. Bearbeitungstiefen, Gravuren, Senkungen und eine Blechabwicklung sind darin nicht enthalten. Die Dateiendungen STEP und STP sind gleichwertig. Externe Baugruppenreferenzen werden nicht nachgeladen.

## Herkunft der Komponenten

- [occt-import-js](https://github.com/kovacsv/occt-import-js/tree/c2148e54b456b571238d35cac037d304053d64b2), Version 0.0.23, GNU LGPL 2.1. Das npm-Archiv liefert die unveränderten Dateien lib/occt-import-js.js und lib/occt-import-js.wasm sowie die C++-Schnittstelle und Bauanleitungen im Verzeichnis source. Die Lizenz liegt in lib/license.occt-import-js.txt.
- [Open CASCADE Technology](https://github.com/Open-Cascade-SAS/OCCT/tree/d2abb6d844231cb8f29be6894440874a4700e4a5) 7.6.1, GNU LGPL 2.1 mit Open CASCADE Exception 1.0. Maßgeblich ist der verlinkte Stand des OCCT-Submoduls. [Vollständiger C++-Quellcode dieses Stands als Archiv](https://github.com/Open-Cascade-SAS/OCCT/archive/d2abb6d844231cb8f29be6894440874a4700e4a5.tar.gz). Lizenz und Ausnahme liegen unter lib/LICENSE_LGPL_21.txt und lib/OCCT_LGPL_EXCEPTION.txt.
- [clipper-lib](https://www.npmjs.com/package/clipper-lib/v/6.4.2) 6.4.2, Boost Software License 1.0, Angus Johnson und Timo. Quelltext in lib/clipper.js. Die Lizenz liegt in lib/BOOST-LICENSE.txt, der Hinweis zum integrierten JSBN-Code von Tom Wu in lib/JSBN-LICENSE.txt.

## Nachvollziehen und Austauschen

Das normale Erstellen der Anwendung verwendet ausschließlich die lokalen Dateien in lib. Das optionale Skript restore.py lädt die Originalpakete in einen neuen Ordner und vergleicht ihre SHA-512-Prüfsummen. Der Aufruf mit der Option --occt lädt zusätzlich die vollständigen C++-Quellen von OCCT mit Git.

    python restore.py wiederhergestellt --occt

Die Dateipfade unter wiederhergestellt/source entsprechen dem Build-Verzeichnis des Upstream-Projekts. Für eine eigene WASM-Version dort die Anweisungen in source/README.md befolgen. Die mitgelieferten Windows-Skripte richten Emscripten 3.1.69 ein und erzeugen über CMake die Dateien occt-import-js.js und occt-import-js.wasm. Die vorhandenen Dateien in lib lassen sich durch eigene Builds ersetzen.

CM Nesting hat die Einbindung der Emscripten-Laufzeit am 25.12.2026 für den Offline-Betrieb angepasst. Das Skript bundle.py verwendet gewöhnliche JavaScript-Funktionen anstelle der dynamisch erzeugten Aufrufe der Originalversion. Bei geändertem JS-Wrapper die Anpassungen für die neue Laufzeit überprüfen und die Referenzprüfsumme im Skript aktualisieren. Die WASM-Datei bleibt unverändert und wird beim Verpacken mit gzip komprimiert. Nach dem Austausch über das Hauptskript build.py die Anwendung neu erstellen. Änderungen und Fehlersuche an den eingebundenen Bibliotheken einschließlich des erneuten Verbindens mit der Anwendung bleiben möglich.

Den Worker mit einem aktuellen Chromium über die Umgebungsvariable CHROME_BIN und Python mit Playwright prüfen. Für die zusätzlichen Geometriefälle wird CadQuery benötigt. Die Befehle im Hauptverzeichnis des Quellcodes ausführen.

    python tests/step_test.py
    python tests/step_test.py --extra
