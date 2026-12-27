## CM Nesting 0.9.8 · Vom Reststück bis zur geänderten Zeichnung

![Zuschnitt einer Lautsprecherbox in CM Nesting](https://raw.githubusercontent.com/ceromihalik-dev/CM-Nesting/v0.9.8/docs/cm-nesting.svg)

**[Windows-Setup für 64 Bit](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.8/CM-Nesting-0.9.8-Setup-x64.exe)** · [Handbuch mit 31 Kapiteln](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/docs/Handbuch.md) · [SHA-256](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.8/SHA256SUMS.txt)

Du hast die Lautsprecherfront schon angeordnet und die Bohrungen ändern sich? Vergleiche die neue Zeichnung mit der bisherigen. CM Nesting behält passende Positionen bei und sichert vor dem Austausch einen Stand im Archiv. Du kannst beide Fassungen danach nebeneinander prüfen.

### Vier neue Funktionen

| Aufgabe | So geht es |
| --- | --- |
| [Reststücke für andere Aufträge nutzen](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/docs/Handbuch.md#offcuts) | Unter **Einstellungen** die **Reststückverwaltung** einschalten. Die Funktion ist anfangs aus. Vergib einen Lagerort, drucke QR-Etiketten und reserviere passende Reste. Buche den Verbrauch erst nach dem tatsächlichen Zuschnitt. |
| [Zwei Taschen mit unterschiedlichen Tiefen planen](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/docs/Handbuch.md#professional) | Unter **DXF → Estlcam Professional** die Konturen in der Vorschau anklicken. Beispielsweise 4 mm und 9 mm zuordnen. Über **Im Projekt speichern** übernehmen und das Projekt sichern. |
| [Eine geänderte CAD-Datei übernehmen](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/docs/Handbuch.md#revisions) | Der Pfeil neben **CAD-Dateien laden** öffnet den Vergleich. Rot zeigt die bisherige Kontur, Türkis die neue. Prüfe Stückzahlen und Zuordnung. Verknüpfte Quellen werden auf Änderungen geprüft. Du bestätigst jeden Austausch. |
| [Frühere Schnittpläne vergleichen](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/docs/Handbuch.md#history) | Unter **Versionen** einen Stand mit Notiz sichern. Wähle zwei Stände und klicke auf **Vergleichen**. Ein älterer Stand öffnet sich in einem eigenen Reiter. |

### Aktualisieren oder neu installieren

- **Update ab 0.9.1** · Speichere alle Projekte, schließe weitere Fenster und wähle **Updates → Herunterladen und installieren**. Prüfe nach dem Neustart die Versionsnummer 0.9.8.
- **Erstinstallation** · Starte die Setup-EXE für Windows x64 und wähle deine Sprache. Deutsch ist voreingestellt. Mit **F1** öffnest du die durchsuchbare Offline-Hilfe.

### Vor dem ersten Einsatz

Reststückbestand, CAD-Verknüpfungen und Archiv bleiben lokal im Windows-Benutzerkonto. Ein älterer Projektstand setzt Buchungen im gemeinsamen Lager nicht zurück. Sichere wichtige Projekte zusätzlich als eigene Dateien.

Das Profil Estlcam Professional schreibt Werkzeug- und Tiefenangaben in DXF-Ebenen. Kontrolliere die tatsächlichen Werkzeugwege, Tiefen und die Aufspannung in deiner CAM-Software. Es wurde kein physischer Frästest durchgeführt.

Das Windows-Setup hat keine digitale Herausgebersignatur. Übersetzungen sind teilweise maschinell erstellt.

[Projektseite](https://github.com/ceromihalik-dev/CM-Nesting) · [Änderungsprotokoll](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.8/CHANGELOG.md)
