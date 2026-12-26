# CM Nesting

**Zuschnittplanung für Windows x64.** CM Nesting liest DWG, ASCII-DXF, SVG und STEP/STP, erkennt geschlossene Werkstücke und ordnet sie auf Platten an. Kleine Teile können in Durchbrüchen größerer Bauteile liegen. Die Zeichnungen bleiben auf dem Rechner.

[Windows-Setup und Versionshinweise](https://github.com/ceromihalik-dev/CM-Nesting/releases/latest) · [Changelog](CHANGELOG.md) · [Schnellstart](Schnellstart.txt) · [Quellcode und Build](QUELLCODE.md) · [Komponenten und Lizenzen](Hinweise.txt)

## Installation und Aktualisierung

**Update von 0.9.1, 0.9.2 oder 0.9.3 auf 0.9.4**

1. Speichere alle Projekte und klicke in der Kopfzeile auf **Updates**.
2. Wähle **Herunterladen und installieren**. Über die Prozentanzeige kannst du den Download abbrechen.
3. Nach dem automatischen Neustart sollte in der Kopfzeile **0.9.4** stehen. Klicke auf die Versionsnummer und öffne **Changelog**, um die Änderungen zu lesen.

Ab 0.9.1 prüft CM Nesting auch beim Start, ob eine neue stabile Version vorliegt. Mit **Später** verschiebst du die Installation. Über **Alt → Hilfe → Beim Start nach Updates suchen** schaltest du die automatische Prüfung ein oder aus.

**Erstinstallation oder Umstieg von 0.9.0**

Lade unter **Releases** das Windows-Setup mit der Endung `-Setup-x64.exe` herunter. Speichere offene Projekte und schließe CM Nesting, bevor du das Setup startest. Eine vorherige Deinstallation ist nicht nötig.

Die Updateprüfung benötigt Internetzugang, aber weder Konto noch Zugangstoken. Bei fehlender Verbindung kannst du lokal weiterarbeiten. Es werden keine Projektinhalte an GitHub gesendet. Die Anwendung prüft Projektadresse, stabile Versionsnummer, Dateigröße, Format und die von GitHub angegebene SHA-256-Prüfsumme. Die Windows-Dateien sind nicht mit Authenticode signiert.

## Neu in 0.9.4

**Restflächen füllen** ergänzt auf Wunsch weitere Exemplare auf bereits belegten Platten. Klicke nach der Berechnung auf die Schaltfläche neben der Plattenauswahl. Du kannst einzelne Bauteile und die maximale Zusatzmenge pro Typ vorgeben. Die vorhandenen Auftragsteile bleiben an ihrer Position. Die Suche beginnt keine neue Platte. Auch Teile, die du im Hauptauftrag abgewählt hast, kannst du als Füllteile auswählen.

- **Ausprobieren** über **? → Sperrflächen testen → Restflächen füllen**. Wähle die Scheibe und gib 15 als Obergrenze ein. Mit **Flächen füllen** startest du die Suche.
- **Ergebnis** im Schnittplan und im 3D-Plan türkis. Das F kennzeichnet zusätzliche Teile. Die gewählten Exemplare werden als Teil der Plattengeometrie exportiert. Die Stücklisten zählen den Auftrag und die Zusatzteile getrennt.
- **Material** ist nach Gruppe, Bezeichnung und numerischer Dicke sortiert. Die bisherigen Materialzuweisungen bleiben erhalten.
- **Optimierung** lässt sich direkt über **Teile anordnen** einstellen. Das Verschieben eines Reglers aktiviert die optimierte Suche. Zeitlimit und Anzahl der Varianten sind Obergrenzen.
- **Töne** schaltest du am Lautsprechersymbol oder in den neuen Dialogen ab. Die Einstellung gilt für alle Programmfenster und bleibt beim nächsten Start erhalten.

Beim Wechsel von 0.9.3 erscheint noch das bisherige Updatefenster. Klicke nach der Installation auf **Updates**, um den neuen Dialog zu sehen.

## Sperrflächen, Geometrie und DXF

**Direkt ausprobieren.** Klicke auf das Fragezeichen und dann auf **Sperrflächen testen**. Das Beispiel öffnet einen eigenen Reiter. Unter **3D-Plan** siehst du eine Spannvorrichtung mit 145 mm Überstand und eine bündige Astmarkierung. Die beiden Bereiche sind schwarz-gelb gestreift.

- **Sperrflächen** per Maus aufziehen, verschieben und skalieren oder X, Y, Breite, Länge und Höhe in Millimetern eintragen. Der Ursprung liegt links oben, Z beginnt auf der Platte. Eine Fläche gilt für das gewählte Plattenformat. Für einen Ast in nur einer Platte verwende **Einzelplatte abtrennen**.
- **Prüfen** zeigt offene und doppelte Konturen, Überschneidungen, enge Innenecken, kleine Öffnungen, Abstände und Konflikte mit Sperrflächen. Bei passenden Befunden kannst du eine Reparatur im Editor ansehen, rückgängig machen oder übernehmen.
- **DXF** öffnet die Vorschau. Exportiere eine Platte, alle Platten nebeneinander oder je eine Datei pro Platte. Einzelteile sind auch ohne Schnittplan verfügbar. Bei mehreren Dateien erhältst du ein ZIP.
- **Estlcam** ist eine DXF-Voreinstellung in CM Nesting. Sie wählt R12, Millimeter und den Nullpunkt links unten. Plattenumrisse und zusätzliche Gravuren sind zunächst aus. Die Einstellungen von Estlcam bleiben unverändert.

Der DXF-Export enthält Werkstückgeometrie. Sperrflächen und ihre Höhe bleiben im Projekt. Die Abstandsprüfung berücksichtigt die Grundfläche in 2D. Kontrolliere die Verfahrwege, die Z-Höhe und die Freigängigkeit von Halter und Spindel im CAM. Ein Praxistest mit Estlcam und Maschine steht aus.

## Funktionen

- Bis zu 100 Zeichnungen pro Projekt, höchstens 25 MB je Datei und insgesamt 65 MB CAD-Quelldaten. Bis zu 500 ausgewählte Exemplare.
- Automatische Erkennung und Lasso, 2D-Editor mit Fang, Knoten, Ebenen und Reparatur, 3D-Ansicht und Auflagewahl für STEP.
- Materialbibliothek, Maserungsrichtung über Drehbeschränkung, verschiedene Plattengrößen und Dicken, Sperrflächen, Reststücke und Variantenvergleich.
- DXF, SVG, CSV, ZIP, PDF-Schnittpläne, QR-Etiketten und Excel-Kalkulation.

CM Nesting exportiert Nennkonturen. Kontrolliere Maße und Vollständigkeit nach dem Import. Werkzeugkorrektur, Stege, Spannmittel und endgültige Bahnen prüfst du im CAM. Es gibt keine direkte Maschinensteuerung.

## Ersteller und Unterstützung

CM Nesting wurde von [C. Mihalik](https://github.com/ceromihalik-dev) entwickelt. Unter **Alt → Hilfe → Über CM Nesting** findest du das GitHub-Profil, die Projektseite und den Link [Mit PayPal spenden](https://www.paypal.com/donate/?hosted_button_id=Y39Q96VMSJWG2). Die Spende ist freiwillig. Du kannst alle Funktionen auch ohne Spende nutzen.

Das Changelog ist auch offline über das Fragezeichen in der Kopfzeile oder über **Alt → Hilfe → Changelog** erreichbar.

## Neue Version veröffentlichen

Trage die neue dreiteilige Versionsnummer in `desktop/package.json` ein und aktualisiere die Hilfetexte. Die Oberfläche übernimmt die Nummer beim Build. Die passende Ausgangsrevision für den Übernahmetest in `release/previous.txt` eintragen. Dazu die vollständige Commit-ID der letzten funktionierenden Version verwenden. Den Versionsverlauf in `CHANGELOG.md` ergänzen und die Hinweise in `release/notes.md` sowie die Tests aktualisieren. Die lokale Prüfung ist in [QUELLCODE.md](QUELLCODE.md) beschrieben.

Eine Änderung an `release/version.txt` auf `main` startet den [Windows-Build](https://github.com/ceromihalik-dev/CM-Nesting/actions/workflows/windows.yml). Diese Datei enthält nur die neue Versionsnummer. Erst nach den Build- und Windows-Prüfungen legt der Workflow das GitHub-Release an. Eine fehlgeschlagene Ausführung wird nicht als Update angeboten. Ein manueller Start desselben Workflows ist über GitHub Actions möglich. Bereits veröffentlichte Versionen dürfen nicht überschrieben werden.

