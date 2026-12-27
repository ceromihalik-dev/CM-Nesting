## CM Nesting 0.9.9 · DXF-Import mit farbiger Vorschau

**[Windows-Setup für 64 Bit](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.9/CM-Nesting-0.9.9-Setup-x64.exe)** · [Handbuch mit 34 Kapiteln](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.9/docs/Handbuch.md) · [SHA-256](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.9/SHA256SUMS.txt)

Eine gravierte Front soll als ein Werkstück auf der Platte bleiben. Im neuen Import siehst du vor der Übernahme, welche Linien geschnitten, gebohrt, als Tasche gefräst oder graviert werden. Auch geschlossene Verzierungen auf einer erkannten Gravurebene bleiben mit dem Werkstück verbunden.

### Vom ersten DXF bis zum Schnittplan

1. Wähle **DXF mit Vorschau** und lade deine Zeichnungen. Prüfe unter **Ebenen** die farbige Zuordnung. Ändere bei Bedarf die Bearbeitung einer Ebene. Mit **Auf alle Dateien anwenden** überträgst du diese Änderungen auf gleichnamige Ebenen.
2. Unter **Rückseite** kannst du zwei Ansichten desselben Bauteils verbinden. Beispielsweise wird zu `Front.dxf` die Zeichnung `Front_U.dxf` vorgeschlagen. Kontrolliere den Bezug und die Wendeachse. Die Rückseite erhöht die Stückzahl nicht.
3. Über **Stückliste → CSV laden** weist du jeder Zeichnung Menge, Material und Stärke zu. Dafür genügen beispielsweise diese beiden Zeilen.

```csv
Datei;Anzahl;Material;Stärke
Front.dxf;8;Pappelsperrholz;6
```

4. Kontrolliere vor **Teile anordnen** die verfügbaren Plattenformate. Bei mehr als 500 Exemplaren rechnet das Programm in Gruppen nach Material. Das Zeitlimit gilt pro Gruppe. Der gemeinsame Schnittplan zeigt auch die noch fehlenden Teile.
5. Unter **DXF → Seite** exportierst du Vorderseite und Rückseite getrennt. Die gestrichelten Umrisse der Rückseite dienen zur Orientierung.

### Drei verständlichere Profilnamen

| Bisher | Ab 0.9.9 |
| --- | --- |
| Estlcam | Estlcam Standard |
| Estlcam Plus | Estlcam mit Werkzeugdaten |
| Estlcam Professional | Estlcam mit individueller Konturzuordnung |

Die gespeicherten Zuordnungen bleiben erhalten. Die Namen bezeichnen Exportprofile in CM Nesting. Werkzeug, Tiefe, Wendeachse, Nullpunkt und Aufspannung im CAM kontrollieren.

### Installation und Grenzen

- **Update** · Projekte speichern, zusätzliche Fenster schließen und **Updates → Herunterladen und installieren** wählen. Nach dem Neustart erscheint die Version 0.9.9.
- **Neuinstallation** · Windows-Setup starten und Sprache wählen. Deutsch ist voreingestellt. Das Setup ist digital unsigniert.
- **Auftragsgröße** · Bis zu 100 CAD-Dateien einschließlich Rückseiten und 5.000 ausgewählte Exemplare. Beim zusätzlichen Füllen von Restflächen gilt weiterhin das Limit von 500 Teilen einschließlich Füllteilen.
- **Hilfe** · Drücke im Importfenster **F1** für die Anleitung zum aktuellen Reiter. Teile der Übersetzungen wurden maschinell erstellt.

[Projektseite](https://github.com/ceromihalik-dev/CM-Nesting) · [Änderungsprotokoll](https://github.com/ceromihalik-dev/CM-Nesting/blob/v0.9.9/CHANGELOG.md)
