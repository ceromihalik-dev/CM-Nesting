# CM Nesting

**Zuschnittplanung für Windows x64.** CM Nesting liest DWG, ASCII-DXF, SVG und STEP/STP, erkennt geschlossene Werkstücke und ordnet sie auf Platten an. Kleine Teile können in Durchbrüchen größerer Bauteile liegen. Die Zeichnungen bleiben auf dem Rechner.

[Windows-Setup und Versionshinweise](https://github.com/ceromihalik-dev/CM-Nesting/releases/latest) · [Schnellstart](Schnellstart.txt) · [Quellcode und Build](QUELLCODE.md) · [Komponenten und Lizenzen](Hinweise.txt)

## Installation und Aktualisierung

1. Lade das Windows-Setup mit der Endung `-Setup-x64.exe` unter **Releases**. Die automatischen GitHub-Archive enthalten den Quelltext.
2. Speichere alle Projekte und schließe CM Nesting. Bei einer bestehenden Installation 0.9.0 führe das neue Setup einmal von Hand aus. Es verwendet das bisherige Benutzerverzeichnis.
3. Ab 0.9.1 prüft die installierte Anwendung beim Start im Hintergrund die neueste stabile Veröffentlichung. Wähle **Herunterladen und installieren** oder **Später**. Über **Updates** in der Kopfzeile kannst du manuell nachsehen. Die Prozentanzeige erlaubt einen Abbruch. Über Alt und **Hilfe** kannst du die Startprüfung ausschalten.

Die Updateprüfung benötigt Internetzugang, aber weder Konto noch Zugangstoken. Bei fehlender Verbindung kannst du lokal weiterarbeiten. Es werden keine Projektinhalte an GitHub gesendet. Die Anwendung prüft Projektadresse, stabile Versionsnummer, Dateigröße, Format und die von GitHub angegebene SHA-256-Prüfsumme. Die Windows-Dateien sind nicht mit Authenticode signiert.

## Funktionen

- Bis zu 100 Zeichnungen pro Projekt, höchstens 25 MB je Datei und insgesamt 65 MB CAD-Quelldaten. Bis zu 500 ausgewählte Exemplare.
- Automatische Erkennung und Lasso, 2D-Editor mit Fang, Knoten, Ebenen und Reparatur, 3D-Ansicht und Auflagewahl für STEP.
- Materialbibliothek, Maserungsrichtung über Drehbeschränkung, verschiedene Plattengrößen und Dicken, Sperrflächen, Reststücke und Variantenvergleich.
- DXF, SVG, CSV, ZIP, PDF-Schnittpläne, QR-Etiketten und Excel-Kalkulation.

CM Nesting exportiert Nennkonturen. Kontrolliere Maße und Vollständigkeit nach dem Import. Werkzeugkorrektur, Stege, Spannmittel und endgültige Bahnen prüfst du im CAM. Es gibt keine direkte Maschinensteuerung.

## Neue Version veröffentlichen

In `desktop/package.json` die neue dreiteilige Versionsnummer und in den Oberflächen- und Hilfetexten die angezeigte Version pflegen. Die passende Ausgangsrevision für den Übernahmetest in `release/previous.txt` eintragen. Dazu die vollständige Commit-ID der letzten funktionierenden Version verwenden. Den Änderungsbericht in `release/notes.md` und die Tests aktualisieren. Die lokale Prüfung ist in [QUELLCODE.md](QUELLCODE.md) beschrieben.

Eine Änderung an `release/version.txt` auf `main` startet den [Windows-Build](https://github.com/ceromihalik-dev/CM-Nesting/actions/workflows/windows.yml). Diese Datei enthält nur die neue Versionsnummer. Erst nach den Build- und Windows-Prüfungen legt der Workflow das GitHub-Release an. Eine fehlgeschlagene Ausführung wird nicht als Update angeboten. Ein manueller Start desselben Workflows ist über GitHub Actions möglich. Bereits veröffentlichte Versionen dürfen nicht überschrieben werden.

