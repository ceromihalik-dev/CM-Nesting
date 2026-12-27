# CM Nesting

![CM Nesting für Windows x64. Der Schnittplan einer Lautsprecherbox zeigt, wie kleine Bauteile in die Ausschnitte der Frontplatten passen.](docs/cm-nesting.svg)

**[Windows-Setup 0.9.9 herunterladen](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.9/CM-Nesting-0.9.9-Setup-x64.exe)** · [Benutzerhandbuch](docs/Handbuch.md) · [Neu in 0.9.9](https://github.com/ceromihalik-dev/CM-Nesting/releases/tag/v0.9.9) · [Alle Änderungen](CHANGELOG.md)

CM Nesting plant den Zuschnitt von Platten für die CNC-Werkstatt. Lade deine Zeichnungen, lege das Material fest und vergleiche, wie viele Platten du für deinen Auftrag brauchst. Freie Stellen kannst du gezielt mit weiteren Bauteilen füllen. Die Berechnung läuft lokal auf deinem Windows-Rechner.

## Neu in 0.9.9

Öffne **DXF mit Vorschau**. Du siehst vor dem Import, ob eine geschlossene Linie als Schnitt oder Gravur gilt. Eine Front mit ausgeschnittenen Fenstern und gravierten Sternen bleibt so ein Werkstück.

| Arbeitsschritt | Was du jetzt tun kannst |
| --- | --- |
| [Ebenen zuweisen](docs/Handbuch.md#import099) | Erkenne Gravuren, Taschen und Bohrungen an der Farbe. Ordne zum Beispiel `GRAVUR_040` der Gravur zu. Übertrage deine Änderungen auf weitere Dateien mit denselben Ebenennamen. |
| [Rückseiten verbinden](docs/Handbuch.md#back099) | Lade `Front.dxf` und `Front_U.dxf` zusammen. Prüfe die Wendeachse und exportiere Vorder- und Rückseite getrennt. |
| [Material und Mengen übernehmen](docs/Handbuch.md#groups099) | Öffne **Stückliste → CSV laden**. Verwende etwa `Datei;Anzahl;Material;Stärke` als Überschrift und `Front.dxf;8;Pappelsperrholz;6` als Datenzeile. Kontrolliere die Plattenmaße vor dem Start. |
| [Große Aufträge berechnen](docs/Handbuch.md#groups099) | Oberhalb von 500 Exemplaren entstehen automatisch Berechnungsgruppen nach Material. Du erhältst einen gemeinsamen Plan. Die Zeitvorgabe gilt je Gruppe. |

[Versionshinweise mit Einrichtungsbeispiel und neuen Profilnamen](https://github.com/ceromihalik-dev/CM-Nesting/releases/tag/v0.9.9)

## Die Beispielplatte ausprobieren

Im Bild oben liegen **14 Teile auf einer Platte von 1.200 × 800 mm**. Die türkisfarbenen Teile passen in Ausschnitte, die beim Fräsen der Lautsprecheröffnungen und des Griffs entstehen.

1. Wähle auf der Startseite **Zum Schnittplan**. Das Beispiel lässt sich später über **F1 → Lautsprecherbox** erneut laden. Speichere vorher offene Änderungen.
2. Schalte **Ausschnitte nutzen** aus und klicke auf **Teile anordnen**. Vergleiche Plattenzahl, Auslastung und fehlende Teile mit dem Ausgangsplan.
3. Schalte die Option wieder ein, ordne die Teile erneut an und öffne **DXF**. In der Vorschau siehst du die Konturen, die an dein CAM-Programm gehen.

[Schritt für Schritt zum ersten eigenen Schnittplan](docs/Handbuch.md#start)

## Vom Werkstück bis zur Ausgabe

| Was möchtest du erledigen? | So gehst du vor |
| --- | --- |
| [Zeichnungen vorbereiten](docs/Handbuch.md#import) | Lade DWG, ASCII-DXF, SVG oder STEP/STP. Wähle bei einem 3D-Modell die Auflagefläche und kontrolliere ein bekanntes Maß. |
| [Geometrie prüfen](docs/Handbuch.md#checks) | Suche offene oder doppelte Konturen, enge Innenecken und zu kleine Abstände. Sieh dir eine mögliche Korrektur vor der Übernahme im 2D-Editor an. |
| [Spannmittel und Äste aussparen](docs/Handbuch.md#zones) | Zeichne eine Sperrfläche mit Position, Form, Höhe und Zugabe. Prüfe den Überstand in der 3D-Ansicht. |
| [Material sparen](docs/Handbuch.md#optimize) | Gib Platten und Reststücke vor, wähle Zeitlimit und Varianten und vergleiche die Belegungen. Unter **Optimieren → CPU-Leistung** regelst du die parallele Suche. |
| [Restflächen füllen](docs/Handbuch.md#fillers) | Wähle zusätzliche Teile aus der Bibliothek oder dem Projekt. Bestimme Menge und Priorität. Füllteile sind türkis markiert und tragen ein **F**. |
| [DXF für Estlcam erstellen](docs/Handbuch.md#estlcam) | Wähle **Estlcam Standard**, **Estlcam mit Werkzeugdaten** oder **Estlcam mit individueller Konturzuordnung**. Kontrolliere den Nullpunkt und exportiere einzelne Teile oder ganze Platten. |
| [Die Werkstatt vorbereiten](docs/Handbuch.md#reports) | Erstelle PDF-Schnittpläne, QR-Etiketten, Stücklisten oder eine Excel-Kalkulation. |

> **Vor dem Fräsen**
> CM Nesting gibt Nennkonturen aus. Die Abstandsprüfung berücksichtigt die Grundfläche der Sperrbereiche. Deren Höhe bleibt im Projekt. Prüfe Werkzeugbahnen, Stege, Spannmittel und Z-Freihöhe im CAM. CM Nesting steuert keine Maschine.

## Installation und Update

**Erstinstallation oder Umstieg von 0.9.0**

Lade das [Windows-Setup für 64 Bit](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.9/CM-Nesting-0.9.9-Setup-x64.exe) herunter. Schließe eine laufende Version und starte die EXE. Wähle beim Einrichten deine Sprache. Deutsch ist voreingestellt. Eine vorherige Deinstallation ist nicht nötig.

**Update ab 0.9.1**

Speichere alle Projekte und schließe weitere Programmfenster. Klicke in der Kopfzeile auf **Updates → Herunterladen und installieren**. Nach dem Neustart steht die neue Versionsnummer oben im Fenster. Über **Alt → Hilfe → Beim Start nach Updates suchen** schaltest du die automatische Prüfung ein oder aus.

Der interne Updater prüft unter anderem die SHA-256-Prüfsumme. Für den manuellen Download steht die [SHA-256-Prüfsumme für 0.9.9](https://github.com/ceromihalik-dev/CM-Nesting/releases/download/v0.9.9/SHA256SUMS.txt) bereit. Das Setup hat keine digitale Herausgebersignatur. Für die Updateprüfung ist eine Internetverbindung erforderlich. Projektinhalte werden dabei nicht an GitHub gesendet.

## Hilfe und Einstellungen

- **F1** öffnet die Hilfe zum aktuellen Arbeitsschritt. Suche zum Beispiel nach „Fräser“ oder „Maserung“. Mit **Als PDF speichern** erhältst du alle 34 Kapitel für die Werkstatt.
- Das Menü **Einstellungen** in der Kopfzeile enthält die Sprachwahl und die Maßeinheit für die Standardplatte, den Rand und die Teileabstände. Zur Wahl stehen Millimeter, Zentimeter und Zoll. Projekt und DXF bleiben in Millimetern.
- **Ein Klick auf die Fußzeile** zeigt die CPU-Last je logischem Prozessor und den RAM-Verbrauch. Unter **Einstellungen → Leistungsdaten anzeigen** kannst du die Anzeige ausblenden.
- **Ein Doppelklick auf eine `.cmnest`-Datei** öffnet das Projekt. Das türkisfarbene Dokumentsymbol unterscheidet Projekte von der Anwendung. Bestehende Zuordnungen zu anderen Programmen bleiben erhalten. Nutze in diesem Fall **Öffnen mit → CM Nesting**.

<details>
<summary>Alle 20 Sprachen und Hinweise zur Übersetzung</summary>

Deutsch, Englisch, Französisch, Spanisch, Italienisch, Portugiesisch, Niederländisch, Polnisch, Tschechisch, Ungarisch, Rumänisch, Dänisch, Schwedisch, Finnisch, Türkisch, Ukrainisch, Russisch, Indonesisch, Japanisch und vereinfachtes Chinesisch.

Die Übersetzungen sind teilweise maschinell erstellt. Einzelne Texte können auf Deutsch oder Englisch erscheinen. Das Änderungsprotokoll und die bisherigen Fertigungsberichte bleiben deutsch. Eigene Bezeichnungen, Projektnamen und CAD-Ebenen bleiben beim Sprachwechsel unverändert.

</details>

<details>
<summary>Projektgrenzen und Dateiformate</summary>

Ein Projekt kann bis zu 100 Zeichnungen mit höchstens 25 MB je Datei und insgesamt 65 MB CAD-Quelldaten enthalten. Rückseiten zählen zum Dateilimit. Du kannst bis zu 5.000 Exemplare auswählen. Für zusätzliche Füllteile bleibt das Gesamtlimit von 500 Exemplaren bestehen. Die im Projekt abgelegten Konturen und Einstellungen speicherst du als `.cmnest`. Die Teilebibliothek lässt sich über `.cmteile` austauschen.

Für Konturen stehen unter anderem DXF R12 und R2000 sowie SVG zur Verfügung. Mehrere DXF-Dateien kannst du zusammen als ZIP speichern. Die Importmaße stellst du passend zur Zeichnung ein. Kontrolliere sie nach dem Einlesen.

</details>

## Ersteller und Unterstützung

[C. Mihalik](https://github.com/ceromihalik-dev) entwickelt CM Nesting. Wenn dir das Programm in der Werkstatt hilft, kannst du die Entwicklung [mit einer freiwilligen Spende unterstützen](https://www.paypal.com/donate/?hosted_button_id=Y39Q96VMSJWG2). Alle Funktionen stehen unabhängig davon zur Verfügung.

[Schnellstart](Schnellstart.txt) · [Quellcode und Build](QUELLCODE.md) · [Komponenten und Lizenzen](Hinweise.txt) · [Windows-Tests](https://github.com/ceromihalik-dev/CM-Nesting/actions/workflows/windows.yml)

<details>
<summary>Hinweise für neue Veröffentlichungen</summary>

1. Aktualisiere die Version in `desktop/package.json`, die Hilfe und die Tests. Trage in `release/previous.txt` die vollständige Commit-ID der letzten funktionierenden Version für den Update-Test ein.
2. Ergänze `CHANGELOG.md`. Beschreibe in `release/notes.md`, was sich im Arbeitsablauf ändert. Nenne ein Beispiel, die zugehörigen Bedienelemente, Installations- und Updatewege sowie bekannte Grenzen. Prüfe Versionsnummern und Links für Setup, Prüfsumme und Handbuch auch in dieser Projektbeschreibung.
3. Führe die [lokalen Tests](QUELLCODE.md) aus. Eine Änderung der dreiteiligen Versionsnummer in `release/version.txt` auf `main` startet den Windows-Build. Der Workflow ist auch über GitHub Actions startbar. Er veröffentlicht erst nach erfolgreichen Build- und Windows-Prüfungen. Bestehende Releases bleiben unverändert.

</details>
