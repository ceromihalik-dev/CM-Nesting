# CM Nesting 0.9.9 · Benutzerhandbuch

Zum Nachschlagen am Bildschirm oder in der Werkstatt. Mit **F1** öffnest du die durchsuchbare Fassung in CM Nesting. Über **Als PDF speichern** erhältst du alle Kapitel zum Ausdrucken.

[Zur Projektseite](../README.md) · [Installation und Update](../README.md#installation-und-update)

<a id="inhalt"></a>

## Inhalt

01. [Dein erster Schnittplan](#start)
02. [Installation, Sprache und Updates](#setup)
03. [Startseite, Vorlagen und Arbeitsbereich](#home)
04. [Projekte speichern und wiederherstellen](#projects)
05. [CAD-Dateien laden und maßhaltig einlesen](#import)
06. [STEP-Modelle auf die Platte legen](#step)
07. [Im 2D-Editor zeichnen und bearbeiten](#editor)
08. [Geometrie prüfen und Fehler beheben](#checks)
09. [Stückzahlen, Maserung und Abstände](#parts)
10. [Material und Standardplatte einrichten](#materials)
11. [Bestand und Reststücke verwalten](#stock)
12. [Sperrflächen für Spannmittel und Äste](#zones)
13. [Maschinenprofile und Aufspannung](#machines)
14. [Die Suche steuern](#optimize)
15. [CPU, Rechenthreads und RAM ablesen](#performance)
16. [Varianten vergleichen und übernehmen](#variants)
17. [Teile im Plan von Hand verschieben](#manual)
18. [Konturen und Abstände messen](#measure)
19. [Bauteile wiederverwenden](#library)
20. [Restflächen mit Zusatzteilen füllen](#fillers)
21. [Den Zuschnitt in 3D kontrollieren](#viewer)
22. [Fräser, Stege und Schnittfolge planen](#cnc)
23. [DXF für Platten und Einzelteile ausgeben](#dxf)
24. [DXF an Estlcam übergeben](#estlcam)
25. [Werkstattunterlagen, Etiketten und Kalkulation](#reports)
26. [Hilfe und Tastenkürzel](#shortcuts)
27. [Wenn etwas nicht funktioniert](#troubleshooting)
28. [Reststücke gemeinsam verwalten](#offcuts)
29. [Estlcam mit individueller Konturzuordnung](#professional)
30. [Geänderte CAD-Dateien übernehmen](#revisions)
31. [Projektarchiv und Versionsvergleich](#history)
32. [DXF-Vorschau und Ebenen](#import099)
33. [Vorderseite und Rückseite verknüpfen](#back099)
34. [CSV-Stücklisten und große Aufträge](#groups099)

<a id="start"></a>

## 01 · Dein erster Schnittplan

CM Nesting verteilt flache Werkstücke auf Platten. Probiere zuerst die mitgelieferte Lautsprecherbox aus. Dafür brauchst du weder eigene Zeichnungen noch eine angeschlossene Maschine.

![Dein erster Schnittplan](start.svg)

### Die Beispielplatte untersuchen

1. Klicke nach dem ersten Start auf „Zum Schnittplan“. Links stehen die Werkstücke, in der Mitte liegt die Platte und rechts findest du Maße und Suchvorgaben. Über F1 und „Lautsprecherbox“ kannst du das Beispiel später aus dem Schnittplan erneut laden. Speichere vorher deine Arbeit.
2. Zoome mit dem Mausrad in einen großen Ausschnitt. Kleine Teile nutzen den Platz darin. Im Ausgangsplan passen 14 Teile auf eine Platte.
3. Schalte „Ausschnitte nutzen“ aus und klicke auf „Teile anordnen“. Vergleiche Plattenzahl, fehlende Teile und Auslastung. Schalte die Option für den nächsten Versuch wieder ein.

### Mit eigenen Teilen arbeiten

1. Öffne über das Plus neben den Projektreitern ein leeres Projekt. Gib oben einen Namen ein. Wähle Material, Plattenformat und Bestand passend zu deiner Werkstatt.
2. Lade CAD-Dateien oder wähle „Zeichnen“. Vergleiche die Maße mit einer bekannten Länge. Setze Stückzahlen, Drehungen und Abstände. Klicke auf „Prüfen“.
3. Ordne die Teile an. Vergleiche die platzierten Mengen mit dem Auftrag. Speichere das Projekt mit Strg+S. Für die Werkstatt wähle „Ausgabe“, für die Konturen „DXF“.

> **Hinweis**
> Ein Schnittplan beschreibt die Lage der Teile. Das CAM-Programm berechnet später die tatsächlichen Werkzeugwege. CM Nesting erzeugt keinen G-Code und steuert keine Maschine.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="setup"></a>

## 02 · Installation, Sprache und Updates

Die Windows-Version für 64-Bit-Rechner enthält die nötige Laufzeit. Zeichnungen und Hilfe stehen lokal zur Verfügung. Nur Onlinefunktionen wie die Updateprüfung brauchen Internet.

### Einrichten und anpassen

1. Starte das Setup und wähle die Sprache. Deutsch ist voreingestellt. Folge den Schritten im Fenster und öffne CM Nesting über die Verknüpfung.
2. Öffne für einen späteren Wechsel die Einstellungen und wähle die gewünschte Sprache. Eigene Projekt- und Teilenamen bleiben erhalten.
3. Schalte die Hinweistöne über den Lautsprecher in der Kopfzeile aus oder wieder ein. F1 öffnet die Hilfe. Suche dort zum Beispiel nach „Maserung“.

### Maßeinheit für Plattenmaße und Abstände wählen

1. Öffne „Einstellungen“ und wähle unter „Maßeinheit“ Millimeter (mm), Zentimeter (cm) oder Zoll (in). Die Auswahl gilt für die Maßfelder der Standardplatte sowie den Rand- und Teileabstand.
2. Ein Zoll entspricht 25,4 mm. Für eine 24 Zoll breite Platte gib bei gewähltem Zoll 24 ein. Intern entspricht das 609,6 mm. Prüfe bei weiteren Feldern die angezeigte Einheit.

> **Hinweis**
> Das Projekt rechnet intern in Millimetern. DXF und CAM bleiben auf Millimeter ausgelegt. Die Zeichnungseinheit beim CAD-Import stellst du unabhängig davon passend zur Quelldatei ein.

### Eine neue Version einspielen

1. Übernimm offene Editoränderungen und speichere jeden Projektreiter in allen Fenstern. Warte, bis Berechnungen abgeschlossen sind, und schließe Dialoge.
2. Klicke auf „Updates“. Wähle „Herunterladen und installieren“ oder „Später“. Während des Downloads kannst du über die Prozentanzeige abbrechen.
3. Prüfe nach dem Neustart die Versionsnummer in der Kopfzeile. Ein Klick darauf öffnet die Programminformationen mit Changelog. Die automatische Prüfung lässt sich über Alt im Hilfemenü umschalten.

> **Hinweis**
> Das Setup hat keine digitale Herausgebersignatur. Verwende die offizielle Projektveröffentlichung. Bei einem internen Update prüft die Anwendung unter anderem die SHA-256-Prüfsumme.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="home"></a>

## 03 · Startseite, Vorlagen und Arbeitsbereich

Vom Haus in der Kopfzeile gelangst du jederzeit zwischen Aufträgen zurück zur Startseite. Mit Esc kehrst du zum aktuellen Projekt zurück.

### Den richtigen Stand öffnen

1. Wähle unter „Zuletzt verwendet“ einen der letzten zwölf Einträge. Die Vorschau zeigt den damaligen Stand. Regulär geöffnete Dateien lädt das Programm beim Anklicken erneut vom Datenträger.
2. Bei per Maus abgelegten Projekten kann der Eintrag eine lokale Kopie sein. Bei verschobenen oder zwischenzeitlich geänderten Dateien öffne das Original über „Projekt öffnen“.
3. Entferne veraltete Einträge aus dem Verlauf. Die Originaldatei bleibt bestehen. Unten legst du fest, ob die Startseite beim nächsten Programmstart erscheint.

### Serienaufträge vorbereiten

1. Öffne ein fertig eingerichtetes Projekt. Klicke auf das Haus, dann auf „Vorlagen“ und „Als Vorlage speichern“. Gib einen Namen wie „Regal Birke 18 mm“ ein.
2. Öffne die Vorlage für den Folgeauftrag. Sie enthält auch Zeichnungen, Maschinenprofil und vorhandenen Plan. Kontrolliere Bestand, Sperrflächen und Stückzahlen. Speichere das neue Projekt unter eigenem Namen.

### Mehr Platz für die Zeichnung schaffen

1. Wähle „Ansicht“ und „Großer Plan“. Esc holt die Seitenleisten zurück. Im schmalen Fenster wechselst du unten zwischen Teileliste, Plan und Platte.
2. Doppelklicke in einem breiten Fenster auf die Überschrift einer Leiste. Ziehe sie am Titel und ändere ihre Größe unten rechts. Ein erneuter Doppelklick dockt sie an.
3. Mit „Layout merken“ und „Layout laden“ bewahrst du deine Anordnung. „Standard“ stellt die Grundansicht wieder her. „Neues Fenster“ öffnet ein eigenes Projekt, bei mehreren Monitoren auf dem nächsten Bildschirm.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="projects"></a>

## 04 · Projekte speichern und wiederherstellen

Eine .cmnest-Datei enthält Zeichnungen, Einstellungen, Mengen und die gewählte Belegung. Ein DXF-Export enthält nur die ausgegebenen Konturen. Bewahre die Projektdatei separat auf.

### Mehrere Aufträge verwalten

1. Nutze „+“ für einen weiteren Reiter. „Neu“ ersetzt den Inhalt des aktuellen Reiters. Ein Punkt vor dem Reiternamen signalisiert ungespeicherte Änderungen.
2. Schließe die Arbeit im 2D-Editor mit „Übernehmen“ ab. Gehe dann in jeden geänderten Reiter und drücke Strg+S. Wähle einen Projektordner außerhalb des Installationsverzeichnisses.
3. Für einen Versuch mit anderen Mengen speichere vor der Änderung eine zweite Datei. Öffne eine vorhandene .cmnest über „Öffnen“ oder ziehe sie einzeln ins Fenster.
4. Im Windows-Explorer erkennst du .cmnest-Dateien am grün-türkisen Symbol. Ein Doppelklick öffnet das Projekt bei laufendem CM Nesting in einem eigenen Fenster. Startet stattdessen ein früher gewähltes Programm, klicke mit rechts auf die Datei und wähle „Öffnen mit“ und „CM Nesting“.

### Nach einer Unterbrechung weiterarbeiten

1. Wähle „Ansicht“ und „Lokale Sicherungen“. Vergleiche Projektnamen und Zeitstempel. Ein Klick auf eine Sicherung öffnet sie in einem neuen Reiter.
2. Prüfe Zeichnungen, Stückzahlen und Plan. Speichere den wiederhergestellten Stand zunächst unter einem neuen Namen. Lösche alte Sicherungen erst danach über den Papierkorb.

> **Hinweis**
> Bei aktiver Sicherung prüft das Programm etwa jede Minute, ob es geänderte Projekte mit Zeichnungen sichern kann. Offene Dialoge, laufende Berechnungen und noch nicht übernommene Editoränderungen können die Sicherung verzögern. Sichere wichtige Dateien zusätzlich außerhalb des Rechners.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="import"></a>

## 05 · CAD-Dateien laden und maßhaltig einlesen

Beginne mit einer Zeichnung, deren Außenmaß du kennst. Bei einer falschen Einheit passen auch Abstände und Werkzeuggrößen nicht zum Bauteil.

### Dateien vorbereiten

1. Wandle Text in Konturen um. Speichere flache Zeichnungen als ASCII-DXF, SVG oder DWG mit 2D-Elementen im Modellbereich. DWG-Spezialobjekte und 3D-Körper können fehlen. Für Körper nutze unkomprimiertes STEP oder STP.
2. Klicke auf „CAD-Dateien laden“ oder ziehe mehrere Zeichnungen ins Fenster. Der erste Import ersetzt das unveränderte Beispiel. Lies die Importhinweise und vergleiche die Anzahl erkannter Werkstücke.

> **Hinweis**
> Je Projekt sind höchstens 100 Zeichnungen, 25 MB je Quelldatei und insgesamt 65 MB CAD-Quelldaten möglich. Teile umfangreiche Aufträge bei Bedarf auf.

### Einheiten und Ebenen berichtigen

1. Klicke auf den Regler neben dem Dateinamen. Ist ein 254 mm langes Bauteil nur 10 mm lang, prüfe, ob die ursprüngliche Zeichnung in Zoll angelegt wurde. Wähle bei Bedarf „Zoll“ als Zeichnungseinheit.
2. Deaktiviere Bemaßungen, Schriftfelder und Hilfsebenen. Ignoriere den äußersten Rahmen nur, wenn er tatsächlich zum Zeichnungsblatt gehört. Sonst fehlt die Außenkontur.
3. Wähle eine kleine Verbindungstoleranz. Erhöhe „Endpunkte verbinden bis“ nur bei echten Lücken. „Neu einlesen“ setzt Auswahl, Namen und Stückzahlen dieser Datei zurück. Vergleiche danach das bekannte Maß erneut.

### Werkstücke auswählen

1. Klicke auf den Dateinamen und öffne „CAD-Auswahl“. Ein Klick schaltet ein Teil ein oder aus. Das Lasso nimmt vollständig umschlossene Teile auf. Halte Umschalt gedrückt, um weitere hinzuzufügen.
2. Prüfe die Schnittkonturen. Eine geschlossene Schnittkontur im Teil zählt als Ausschnitt, eine weitere darin als eigenes Teil. Offene Schnitte erscheinen rot gestrichelt und fehlen im Export. Ordne Gravuren über „DXF mit Vorschau“ zu.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="step"></a>

## 06 · STEP-Modelle auf die Platte legen

Die Auflage bestimmt, welche Seite des Körpers auf der Platte liegt. Bei einer Leiste von 400 × 60 × 18 mm kann die falsche Auflage aus 18 mm Stärke plötzlich 60 mm machen.

### Eine brauchbare Projektion wählen

1. Wähle die STEP- oder STP-Datei. Öffne „3D-Modell“. Drehe das Modell mit gedrückter Maustaste und wähle den gewünschten Körper in der Liste.
2. Klicke auf „Auflage wählen“ und dann auf eine ebene Außenfläche. Über „Kontur“ prüfst du den entstehenden Umriss. Bei achsparallelen Teilen kannst du auch in den Importeinstellungen XY, XZ oder YZ wählen.
3. Blende alle benötigten Körper ein. „Für Zuschnitt übernehmen“ verarbeitet nur sichtbare Körper. Eine neue Projektion ersetzt die bisherigen 2D-Änderungen dieser Datei.

### Bohrungen und Tiefe abgleichen

1. Prüfe die dritte Maßangabe in der Werkstückliste. Sie beschreibt die Projektionstiefe. Vergleiche sie mit der wirklichen Materialstärke und wähle den passenden Werkstoff.
2. Vergleiche Durchbrüche mit der Originalzeichnung. Plane Sacklöcher, Senkungen, Taschen und schräge Bohrungen separat im CAM. Bei offenen Schalen oder Freiformflächen kontrolliere auch den Außenumriss.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="editor"></a>

## 07 · Im 2D-Editor zeichnen und bearbeiten

„Zeichnen“ beginnt eine neue Zeichnung. „2D-Editor“ bearbeitet die gewählte Datei. Die folgenden Maße sind ein Übungsbeispiel. Alle Angaben gelten in Millimetern, Y wächst nach unten.

### Übung mit Rechteck und Durchgangsbohrung

1. Klicke auf „Zeichnen“, dann „Rechteck“. Trage unter „Geometrie“ Start X und Y jeweils mit 0 ein, Breite 120 und Höhe 60. Klicke rechts auf „Zeichnen“. Passe die Ansicht mit Pos1 ein.
2. Wähle „Bohrung“. Setze Mitte X auf 20, Mitte Y auf 30 und den Durchmesser auf 6. Zeichne die Bohrung. Sie sollte links im Rechteck auf halber Höhe liegen.
3. Prüfe den Umriss, dann klicke auf „Übernehmen“. Kontrolliere in der CAD-Auswahl, ob genau ein Werkstück von 120 × 60 mm mit einem Durchbruch entstanden ist.

### Freie Formen und Änderungen

1. Setze mit „Linienzug“ nacheinander Punkte. Klicke zum Schließen auf den ersten Punkt. Eingabe beendet einen offenen Zug. Mit „Knoten“ verschiebst du Punkte oder fügst durch Klick auf eine Kante einen Punkt hinzu.
2. Wähle einen Pfad. Umschalt ergänzt die Auswahl, ein Doppelklick nimmt Innenkonturen mit. Ändere Position, Größe oder Drehung rechts. Gruppiere zusammengehörige Pfade mit Strg+G.
3. Unterscheide unter „Ebenen“ zwischen Kontur, Bohrung, Tasche, Gravur und Hilfslinie. Weise offenen Gravurlinien ausdrücklich „Gravur“ zu. Hilfslinien erscheinen nicht im Export.

### Ecken und Versatz gezielt ändern

1. Wähle eine passende Kontur und öffne „Reparatur“. Trage den vorgesehenen Fräserdurchmesser ein. „Dogbone“ und „T-Bone“ schaffen Platz an rechtwinkligen Innenecken. T-Bone 1 folgt der vorherigen, T-Bone 2 der nächsten Kante.
2. Kontrolliere nach „Auswahl freistellen“ die Lage jeder Freistellung. Mit Strg+Z kehrst du bei Bedarf zurück.

> **Hinweis**
> „Versetzen“ verändert die Zeichnung dauerhaft. Ein positiver Wert vergrößert auch ausgewählte Ausschnitte. Berücksichtige diesen Eingriff bei der späteren Werkzeugkorrektur im CAM.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="checks"></a>

## 08 · Geometrie prüfen und Fehler beheben

Prüfe die Zeichnung vor dem Anordnen und den fertigen Plan noch einmal danach. Eine geschlossene Kontur kann für den gewählten Fräser trotzdem zu klein sein.

### Fehlerstellen finden und berichtigen

1. Öffne „Prüfen“, wähle einen Befund und klicke auf „Detail“. Kläre zuerst, ob die Linie eine Schnittkante, eine Gravur oder eine Hilfslinie sein soll.
2. Bei passenden Befunden entfernt „Duplikate entfernen“ gleiche Pfade derselben Bearbeitung, Ebene und Gruppe. „Lücke schließen“ ergänzt bei geeigneten Lücken bis 0,5 mm eine gerade Kante.
3. Fehlt eine eindeutige Verbindung, bearbeite die Endpunkte im 2D-Editor. „Bereinigen und verbinden“ wirkt ohne Auswahl auf alle sichtbaren Pfade. Prüfe deshalb die Auswahl und die Verbindungstoleranz zuerst.
4. Kontrolliere die Änderung im Editor. Strg+Z nimmt sie zurück. Erst „Übernehmen“ ersetzt die bearbeitete Zeichnung und verwirft den bisherigen Plan. Ordne neu an.

### Den Plan vor dem Export prüfen

1. Kontrolliere Abstände zwischen Teilen, zum Rand und zu Sperrflächen. Prüfe Hinweise auf enge Innenecken und zu kleine Öffnungen anhand des tatsächlich gewählten Werkzeugs.
2. Bei einem älteren Plan mit dem Hinweis auf Kurvenabstände bleiben die Positionen zunächst erhalten. Korrigiere zu enge Stellen oder ordne neu an. Prüfe die Konturen anschließend erneut.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="parts"></a>

## 09 · Stückzahlen, Maserung und Abstände

Die Liste links beschreibt die bestellten Teile. Ein Häkchen bestimmt, ob eine Position mitgerechnet wird. Die Lupe filtert nur die Anzeige.

### Mengen und Drehungen einstellen

1. Klicke auf einen Teilenamen oder öffne „Eigenschaften“. Trage Bezeichnung, Stückzahl und bei Bedarf ein abweichendes Material ein. „Wie Standardplatte“ folgt der Materialwahl rechts. Für große Aufträge siehe Kapitel 34.
2. Wähle rechts unter „Erlaubte Drehung“ die Vorgabe für das Projekt. Für gleich ausgerichtete Holzfronten erlaubt 180° das Umdrehen in der Ebene, aber keine Vierteldrehung. Bei einem gerichteten Muster wähle „Keine Drehung“.
3. Über den Drehschritt in den Eigenschaften gibst du einzelnen Teilen eine eigene Regel. „Wie Projekt“ übernimmt wieder die globale Einstellung. Die Holzansicht erkennt keine Faserrichtung.

### Plattenrand und Zwischenräume planen

1. „Zum Rand“ hält die Außenkanten der Platte frei. „Zwischen Teilen“ bezeichnet den kleinsten Abstand der Nennkonturen. Bei 1.200 mm Breite und 10 mm Rand je Seite bleiben 1.180 mm nutzbare Breite.
2. Aktiviere „Ausschnitte nutzen“, wenn kleine Teile in Durchbrüche anderer Teile passen dürfen. Prüfe später die Aufspannung und die Reihenfolge der inneren Bearbeitungen im CAM.

> **Hinweis**
> Änderungen an Mengen, Geometrie, Bestand oder Plattenmaßen können den Plan samt Fixierungen verwerfen. Sichere eine erhaltenswerte Anordnung vorher.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="materials"></a>

## 10 · Material und Standardplatte einrichten

Die Stärke beschreibt die Materialdicke. Breite und Höhe rechts beschreiben dagegen die Fläche, die du von oben siehst. Eine Platte 1.200 × 800 × 18 mm braucht alle drei Angaben.

### Einen Werkstoff anlegen

1. Öffne „Material“ und wähle „Neu“. Vergib einen unterscheidbaren Namen wie „Birke B/BB“, wähle die Gruppe und trage Stärke und Preis pro Quadratmeter ein.
2. Setze bei Bedarf „Als Standard verwenden“ und speichere. Ein bestehender Eintrag lässt sich durch Anklicken ändern. Löschen ist nur für ungenutzte Werkstoffe verfügbar.
3. Wähle unter „Standardplatte“ das Material und ein Format oder trage Breite und Höhe selbst ein. Der Tauschknopf vertauscht diese beiden Maße. Kontrolliere danach die Orientierung.

### Verschiedene Stärken verarbeiten

1. Ordne abweichende Teile über „Eigenschaften“ zu. Für eine ganze Zeichnung gibt es „Material für alle Teile dieser Datei“. Prüfe vorher, ob wirklich alle darin enthaltenen Teile dasselbe Material brauchen.
2. Aktiviere bei Bedarf unter „Material“ die Übernahme der STEP-Stärke. Prüfe die vorgeschlagene Materialart und lege für jede Kombination aus Werkstoff und Stärke passende Platten im Lager an.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="stock"></a>

## 11 · Bestand und Reststücke verwalten

Das normale Lager gehört zum jeweiligen Projekt. Eine neue Berechnung verbraucht keinen Bestand. Mit einer lokalen Lagervorlage überträgst du den geprüften Stand in neue leere Projekte. Das optionale Reststücklager für mehrere Projekte findest du in Kapitel 28.

### Verfügbare Platten erfassen

1. Öffne „Lager“ und klicke auf die Standardplatte. Begrenze den Bestand auf die vorhandene Zahl. Schalte „Standardformat verwenden“ aus, wenn nur die übrigen Formate zur Verfügung stehen.
2. Wähle „Format hinzufügen“ oder „Reststück“. Trage Material, Breite, Höhe, Lagerort und Bestand ein. Ein leeres Stückpreisfeld verwendet den Quadratmeterpreis. 0 € bedeutet kostenfrei in der Kalkulation.
3. Aktiviere rechts „Weitere Platten zulassen“, wenn der Auftrag mehrere Platten benötigen kann. Prüfe den Bestand jeder Stärke, falls die Meldung „Passendes Material fehlt“ erscheint.

### Das Lager nach dem Zuschnitt fortschreiben

1. Miss den tatsächlich nutzbaren Rest nach. Öffne „Lager“ und „Vorlage“. Markiere die verwendeten Platten zum Abzug oder wähle passende rechteckige Reststücke aus.
2. Wenn du Reste übernimmst, zieht das Programm die verwendeten Platten in der Vorlage automatisch ab und rundet die Restmaße ab. Wähle „Vorlage speichern“. Prüfe den Stand im nächsten leeren Projekt.

> **Hinweis**
> Eine neue Lagervorlage ersetzt die bisherige auf diesem Rechner. Bereits geöffnete Projekte behalten den eigenen Bestand. Bei parallelen Aufträgen musst du die Bestände selbst abgleichen.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="zones"></a>

## 12 · Sperrflächen für Spannmittel und Äste

Eine Sperrfläche hält Werkstücke aus einem Bereich heraus. Die Grundfläche blockiert den Platz auch bei Höhe 0. Die Höhe beschreibt den Überstand über der Plattenoberseite.

![Sperrflächen für Spannmittel und Äste](zones.svg)

### Beispiel mit einer Spannvorrichtung

1. Öffne „Sperrflächen“ und wähle oben das Plattenformat. Für dieses Beispiel nutze eine Platte von 1.600 × 1.000 mm. Ziehe ein Rechteck auf oder klicke auf „+ Sperrfläche“.
2. Wähle „Spannvorrichtung“. Trage X 640, Y 385, Breite 180, Länge 130 und Höhe Z 145 mm ein. X läuft ab links nach rechts, Y ab oben nach unten. X und Y beziehen sich auf die linke obere Ecke des umschließenden Rechtecks.
3. Trage bei Bedarf eine „Zugabe“ ein. Bei 8 mm Teileabstand und 5 mm Zugabe plant die Suche mindestens 13 mm Abstand zu dieser Fläche. Prüfe Lage und Höhe in der 3D-Vorschau und übernimm den Entwurf.

### Eine Fehlstelle nur auf einer Platte aussparen

1. Wähle „Kreis“ oder „Ellipse“ für einen Ast. Für eine unregelmäßige Schadstelle wähle „Polygon“, klicke die Eckpunkte der Reihe nach an und wähle „Schließen“. Die Kanten dürfen sich nicht kreuzen.
2. Wähle als Typ „Ast“ oder „Fehlstelle“. Bei bündiger Oberfläche setze Z auf 0. Verschiebe oder drehe den Bereich. Wähle kleine oder überlappende Flächen über die Liste aus.
3. Enthält das Format mehrere gleichartige Platten, wähle vor dem Übernehmen „Einzelplatte abtrennen“. Nur diese eine Platte erhält den Entwurf. Ohne Trennung gilt die Änderung für das gesamte Format.

### Wiederkehrende Positionen speichern

1. Öffne „Vorlagen“, gib einen Namen ein und klicke auf „Anordnung speichern“. „Einfügen“ ergänzt die bisherigen Flächen an den gespeicherten Positionen. Prüfe, ob Bereiche doppelt vorhanden sind.
2. Pro Format sind bis zu 250 Sperrflächen möglich. Wenn die neue Fläche in ein Teil ragt, ordne neu an. Eine reine Höhenänderung im Sperrflächendialog erhält den Plan.

> **Hinweis**
> Die DXF enthält keine Sperrflächen. Prüfe im CAM den tatsächlichen Platzbedarf von Werkzeug, Halter und Spindel sowie alle Fahrwege über den Spannmitteln.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="machines"></a>

## 13 · Maschinenprofile und Aufspannung

Ein Maschinenprofil bündelt Arbeitsraum, Nullpunkte, Werkzeuge, Kosten und wiederkehrende Spannmittel. Eine gespeicherte Projektdatei enthält ihre eigene Kopie des verwendeten Profils.

### Maschine und Werkzeuge anlegen

1. Öffne „CNC“, klicke oben auf „Maschinenprofile“ oder den aktuellen Profilnamen und dann auf „Neu“. Gib Name, nutzbare Breite X, Länge Y und Nutzhöhe Z ab Tisch ein.
2. Wähle die XY-Nullpunkte für Maschine und Werkstück getrennt. Lege für Z die Ober- oder Unterseite der Platte fest. Trage Eilgang in mm/min und Maschinenkosten pro Stunde ein.
3. Unter „Werkzeuge“ ergänze Fräser mit Durchmesser, Vorschub und Zustellung je Durchgang. Wähle das Standardwerkzeug. Ersetze sämtliche Beispielwerte durch die geprüften Daten deiner Maschine.

### Spannmittel mit dem Profil übernehmen

1. Öffne „Aufspannung“ und „Spannmittel bearbeiten“. Ergänze Spannpratzen oder Schrauben. Für Schrauben gib den Platzbedarf des Kopfes und seinen Überstand an. Miss X und Y ab links oben auf der Standardplatte.
2. Klicke auf „In Profil übernehmen“, „Profil speichern“ und „Im Projekt verwenden“. Weitere Lagerformate behalten ihre eigenen Sperrflächen. Trage Äste direkt an der jeweiligen Platte ein.
3. Wenn du oft die Maschine wechselst, aktiviere die Profilwahl beim Öffnen einer Projektdatei. Nach Änderungen an einer lokalen Vorlage musst du sie erneut im Projekt verwenden.

> **Hinweis**
> Bei 18 mm Plattenstärke und 45 mm höchstem Überstand vergleicht das Programm 63 mm mit der Nutzhöhe Z. Unpassende Platten fallen aus der Suche. Diese Maßprüfung deckt keine Kollisionen während der Fahrt ab.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="optimize"></a>

## 14 · Die Suche steuern

Die Suche bevorzugt möglichst viele platzierte Teile. Bei gleicher Teilezahl entscheidet das gewählte Ziel. Eine längere Suche kann eine bessere Lösung finden, garantiert sie aber nicht.

### Ein Ziel auswählen

1. Öffne „Optimieren“. „Wenig Verschnitt“ berücksichtigt die ungenutzte Fläche. „Wenige Platten“ hilft, wenn jeder Plattenwechsel Zeit kostet. „Großes Reststück“ bevorzugt eine zusammenhängende rechteckige Reserve.
2. „Geringe Materialkosten“ vergleicht Preise ganzer Platten. „Kurze Fahrwege“ schätzt Leerfahrten zwischen den Konturen. Prüfe dafür zuerst Preise und Werkstücknullpunkt.
3. Setze für einen ersten Vergleich zum Beispiel 10 Sekunden und 3 Varianten. Wähle „Jetzt suchen“. Alternativ stelle die Regler über „Teile anordnen“ ein und starte dort.

### Eine laufende Suche beeinflussen

1. Setze das Zeitlimit zwischen 0,1 und 3.600 Sekunden und die Variantenanzahl zwischen 1 und 12. Die Vor- und Nachbereitung braucht zusätzlich Zeit. „Gründliche Suche“ prüft weitere Positionen und Tauschaktionen.
2. Beobachte in der Vorschau die Versuche und die bereits platzierten Teile. Mit „+ 30 s“ verlängerst du die begrenzte Suche. „Beste übernehmen“ beendet sie vorzeitig. Bei „Teilplan übernehmen“ fehlen noch Teile.
3. Aktiviere für eine offene Suche „Fortlaufend bis zur Übernahme suchen“. Das Zeitlimit gilt für die erste Runde. Weitere Runden können länger laufen. Übernimm das Ergebnis oder wähle „Abbrechen“, um zum vorigen Plan zurückzukehren.

> **Hinweis**
> Schalte die fortlaufende Suche für den nächsten zeitlich begrenzten Lauf wieder aus.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="performance"></a>

## 15 · CPU, Rechenthreads und RAM ablesen

Die Auslastung des Schnittplans beschreibt die Materialnutzung. Die CPU-Anzeige in der Fußzeile beschreibt, wie stark dein Rechner beschäftigt ist. Die beiden Prozentwerte haben unterschiedliche Bedeutungen.

### Rechenleistung einstellen

1. Öffne „Optimieren“ und „CPU-Leistung“. „Energiesparend“ verwendet einen Rechenthread. „Ausgewogen“ nutzt ungefähr die Hälfte der erkannten logischen Prozessoren, höchstens vier.
2. Bei „Manuell“ wählst du die Obergrenze selbst. „Maximale Leistung“ erlaubt alle erkannten logischen Prozessoren. Bestätige mit „Übernehmen“. Die Auswahl gilt auf diesem Rechner.
3. Die Anzahl sinnvoller Suchversuche und der geschätzte Speicherbedarf begrenzen die tatsächlich gestarteten Threads. Einzelne Aufgaben werden früher fertig. Bei kleinen Projekten kann eine hohe Threadzahl kaum Zeit sparen.

### Die Fußzeile lesen

1. Aktiviere bei Bedarf „Leistungsdaten anzeigen“ in den Einstellungen. Klicke in der Windows-Version auf die Fußzeile. Vergleiche die Laufzeit und aktiven Rechenthreads während einer Suche.
2. Vergleiche die gesamte CPU-Last mit dem Anteil von CM Nesting. Die Einzelwerte zeigen logische Prozessoren. Ein physischer Kern kann mehrere logische Prozessoren bereitstellen. Die Kernzahl erscheint, sofern Windows sie meldet.
3. Beim RAM siehst du die gesamte Belegung und die vorhandene Kapazität. Der Wert für CM Nesting summiert näherungsweise den Speicher seiner Prozesse. Gemeinsame Bereiche können mehrfach zählen.

> **Hinweis**
> Bei knappem RAM reduziere zuerst die Threadzahl und schließe ungenutzte, gespeicherte Projekte. Prüfe die Wirkung am selben Auftrag mit demselben Suchziel.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="variants"></a>

## 16 · Varianten vergleichen und übernehmen

Zwei Pläne mit derselben Auslastung können ganz unterschiedliche Reste liefern. Ein durchgehender Streifen kann für den nächsten Auftrag wertvoller sein als viele kleine Lücken.

### Die Vorschläge beurteilen

1. Wähle vor dem Start unter „Optimieren“ mehr als eine Variante. Öffne nach der Suche „Varianten“. Es erscheinen nur unterschiedliche Lösungen. Die eingestellte Anzahl ist eine Obergrenze.
2. Vergleiche zuerst die fehlenden Teile und Plattenzahlen. Prüfe dann Materialkosten, Verschnitt, größte rechteckige Restfläche und geschätzte Wege. Wähle bei mehreren Platten nacheinander jede Plattennummer.
3. Klicke auf die gewünschte Vorschau. Du übernimmst den gesamten Vorschlag mit allen Platten. Speichere den gewählten Plan vor weiteren Änderungen.

> **Hinweis**
> Bei 0,72 m² Nettofläche auf einer Platte mit 0,96 m² beträgt die Auslastung 75 %. Durchbrüche zählen nicht zur Nettofläche. Der Wert sagt nichts über die Vollständigkeit des Auftrags aus.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="manual"></a>

## 17 · Teile im Plan von Hand verschieben

Ändere die Lage eines Werkstücks im Schnittplan. Für Änderungen an seiner Form öffnest du den 2D-Editor.

### Eine Gruppe genau positionieren

1. Klicke ein Teil an. Ergänze weitere mit Strg+Klick. Ziehe die Auswahl gemeinsam an die gewünschte Stelle. Mit Alt setzt du den Magnetfang beim Ziehen vorübergehend aus.
2. Öffne per Rechtsklick „Position und Winkel“. X und Y beziehen sich auf das umschließende Rechteck. Y zählt von oben, mit „Y ab Unterkante“ von unten. Der Winkel einer Gruppe ist die zusätzliche Drehung.
3. Unter „Ausrichten und verteilen“ wählst du eine gemeinsame Kante oder gleichmäßige Abstände. Bei drei oder mehr Teilen bleiben ohne festen Abstand die äußeren Positionen erhalten. Die Abstände gelten für die umschließenden Rechtecke.

### Nur einzelne Teile neu planen

1. Wähle per Rechtsklick „Auswahl optimieren“. Alle anderen Teile bleiben an Ort und Stelle. Für eine neue Gesamtsuche schütze feste Positionen vorher mit „Auswahl fixieren“. Zur Bearbeitung wähle „Fixierung lösen“.
2. „Auf andere Platte verschieben“ benötigt eine passende bereits belegte Zielplatte. „Duplizieren“ sucht freien Platz und erhöht bei Auftragsteilen die bestellte Menge. Kontrolliere die Stückliste.
3. Mit Strg+Z machst du die letzte Bearbeitung rückgängig, mit Strg+Y wiederholst du sie. Bei abgewiesenen Bewegungen prüfe Sperrflächen, Abstände und erlaubte Drehungen.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="measure"></a>

## 18 · Konturen und Abstände messen

Nutze „Messen“ auf der aktiven Platte, um beispielsweise den knappsten Abstand zwischen einer Spannpratze und einer Schnittkante zu bestimmen.

![Konturen und Abstände messen](measure.svg)

### Eine Messart wählen

1. Wähle „Kürzester Abstand“. Klicke zwei verschiedene Teile, Plattenkanten oder Sperrflächen an. Prüfe, welche Konturen hervorgehoben sind.
2. Für eine freie Strecke wähle „Punkt zu Punkt“, „Waagerecht“ oder „Senkrecht“. Klicke Anfang und Ende an. Alt umgeht den Konturfang.
3. Bei „Durchmesser / Radius“ genügt ein Klick auf eine bekannte Kreislinie. Ein Vieleck aus kurzen Geraden enthält unter Umständen keine Kreisinformation.

### Maßlinien erhalten

1. Klicke auf „Festhalten“. Abstände zwischen Teilen folgen deren Positionen. Freie Punktmaße bleiben an ihren ursprünglichen Koordinaten.
2. Der Papierkorb entfernt das zuletzt festgehaltene Maß der aktuellen Platte. Esc beendet den Messmodus. Ein vollständig neu berechneter Plan beginnt ohne Maßlinien.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="library"></a>

## 19 · Bauteile wiederverwenden

Die lokale Bibliothek speichert einzelne 2D-Konturen und ihre Bearbeitungen. Für ein ursprüngliches STEP-Modell oder einen ganzen Auftrag bewahre die Projektdatei auf.

### Ein Bauteil ablegen und wiederfinden

1. Öffne „Bibliothek“ und „Aus Projekt speichern“. Alternativ klicke im Plan mit rechts auf ein Teil und wähle „In Bibliothek speichern“.
2. Vergib einen aussagekräftigen Namen, Ordner und Kategorie. Markiere häufig benötigte Teile mit dem Stern. Suche im nächsten Projekt nach Name oder Material und prüfe die Vorschau.
3. Prüfe Material, Stärke und Menge. „Zum Auftrag“ ergänzt die Stückliste. Bei „Als Füllteil“ ist die Menge die Obergrenze für zusätzliche Exemplare.

### Die Bibliothek übertragen

1. Wähle in der Bibliothek „Exportieren“. Bewahre die .cmteile-Datei als Sicherung auf. Öffne am Zielrechner „Bibliothek“ und „Importieren“ und wähle die Datei.
2. Prüfe die hinzugefügten Teile. Bereits vorhandene Einträge bleiben erhalten. Die Bibliothek fasst bis zu 500 Bauteile mit insgesamt höchstens 25 MB.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="fillers"></a>

## 20 · Restflächen mit Zusatzteilen füllen

Füllteile nutzen freie Bereiche bereits belegter Platten. Die bestellten Teile bleiben an ihren Positionen. Zuerst muss der Auftrag vollständig platziert sein.

![Restflächen mit Zusatzteilen füllen](fillers.svg)

### Zusätzliche Exemplare einplanen

1. Soll ein Teil nur als Zusatz dienen, entferne vor dem Anordnen sein Häkchen in der Werkstückliste. Ordne den Auftrag an. Öffne neben der Plattenauswahl „Restflächen füllen“.
2. Wähle die aktuelle oder alle belegten Platten. Markiere zum Beispiel eine Scheibe mit Minimum 0, Maximum 15 und hoher Priorität. Mindestmengen werden zuerst berücksichtigt. Für diese Funktion gilt eine Grenze von 500 Teilen einschließlich der Füllteile.
3. Halte unter „Reststück je Platte“ bei Bedarf ein Rechteck von beispielsweise 300 × 200 mm frei. 0 × 0 mm hebt die Reserve auf. Klicke auf „Flächen füllen“. Sind die Vorgaben unerfüllbar, reduziere Mindestmengen oder Reserve.

### Ergebnis kontrollieren oder entfernen

1. Prüfe türkis markierte Teile mit F im Plan. Die Bestellmenge bleibt unverändert. Die Platten-DXF enthält die zusätzlichen Schnittkonturen auf den üblichen Bearbeitungsebenen.
2. Entferne ein einzelnes Füllteil per Rechtsklick oder mehrere über „Restflächen füllen“ und „Füllteile entfernen“. Strg+Z stellt den vorherigen Stand wieder her.
3. Für wiederkehrende Aufträge wähle alle Platten, aktiviere „Nach dem Anordnen automatisch füllen“ und klicke auf „Vorgaben merken“. Ohne Automatik entfernt eine Neuanordnung die bisherigen Füllteile.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="viewer"></a>

## 21 · Den Zuschnitt in 3D kontrollieren

„3D-Plan“ zeigt die aktuelle Platte mit den angeordneten Teilen. „3D-Modell“ ist für die Auflage eines importierten STEP-Körpers gedacht.

### Eine Aufspannung ansehen

1. Wähle im Schnittplan die Platte und öffne „3D-Plan“. Ziehen dreht die Ansicht. Umschalt+Ziehen verschiebt sie. Das Mausrad zoomt, F passt die Ansicht ein.
2. Klicke auf ein Werkstück oder einen Eintrag in der Liste. „Nur Auswahl“ isoliert das Objekt. Mit „Alle zeigen“ stellst du die Übersicht wieder her. Nutze „Vorn“ oder „Rechts“ für den Höhenvergleich.
3. Schwarz-gelb kennzeichnet Spannmittel, rot-schwarz Fehlstellen. Blende Höhen ein oder stelle Sperrflächen transparent dar. Die Materialansicht und ausgeblendete Teile verändern den Zuschnitt nicht.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="cnc"></a>

## 22 · Fräser, Stege und Schnittfolge planen

Unter „CNC“ bereitest du den Zuschnitt vor und erhältst eine Schätzung. Die tatsächliche Bearbeitung richtest du anschließend im CAM ein.

### Werkzeugdaten kontrollieren

1. Öffne „CNC“. Klicke auf ein Werkzeug oder auf „Neues Werkzeug“. Prüfe Durchmesser, Vorschub in mm/min und Zustellung in mm je Durchgang. Bestätige mit „Speichern und wählen“.
2. Aktiviere bei Bedarf „Mindestens Werkzeug-Ø als Teileabstand“. Ist der Abstand kleiner als der aktive Fräser, korrigiere ihn und berechne den Plan neu. Kontrolliere zusätzlich den Rand und die Werkzeugkorrektur im CAM.

### Stege und Reihenfolge beurteilen

1. Trage die Stegbreite ein, aktiviere „Stegvorschläge einblenden“ und klicke auf „Anwenden“. Öffne nach der Berechnung erneut „CNC“ und „Schnittfolge“.
2. Prüfe, ob innenliegende Bearbeitungen vor der umgebenden Außenkontur vorgesehen sind. Die Vorschläge für Haltestege betreffen gerade Außenkanten. Lege die tatsächlichen Stege im CAM fest.

> **Hinweis**
> Die Schätzung verwendet Konturlänge, Durchgänge, Vorschub und Leerfahrten. Taschen und Gravuren zählen als ein Umlauf. Rüsten, Einstechen, Beschleunigung und vollständiges Ausräumen von Taschen fehlen.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="dxf"></a>

## 23 · DXF für Platten und Einzelteile ausgeben

„DXF“ öffnet eine Vorschau der tatsächlichen Exportkonturen in Millimetern. Einzelteile lassen sich schon vor dem Anordnen ausgeben. Für eine Plattendatei brauchst du einen Schnittplan.

### Umfang und Nullpunkt festlegen

1. Wähle das Profil und das passende DXF-Format R12 oder R2000. Unter „Umfang“ wähle eine Platte oder ein einzelnes Werkstück. Das einzelne Werkstück erscheint in Originalausrichtung.
2. Für mehrere Dateien wähle „Je Platte eine DXF · ZIP“ oder „Je Werkstücktyp eine DXF · ZIP“. Alle Dateien liegen in einem ZIP-Archiv. Pro Werkstücktyp entsteht eine Datei, unabhängig von der bestellten Menge.
3. „Alle Platten nebeneinander“ richtet die Unterkanten aus. Trage den Abstand zwischen Platten ein. Der Nullpunkt bezieht sich bei dieser Wahl auf die gesamte Zeichnung. Das orange Fadenkreuz dient nur der Vorschau.

### Ebenen und Kurven kontrollieren

1. Wähle „Echte Kreise und Bögen“, wenn bekannte Kreisgeometrie erhalten bleiben soll. Reine Punktfolgen, etwa aus STEP-Projektionen, bleiben Polylinien. Prüfe bei engen Abständen auch die Zwischenräume entlang der Bögen.
2. Öffne „Ebenen und Farben“. Lege für Außenkonturen, Innenkonturen, Bohrungen, Taschen und Gravuren jeweils Ausgabe, Ebenennamen und Farbindex von 1 bis 255 fest. Abgewählte Ebenen fehlen in der Datei.
3. Zoome mit dem Mausrad, verschiebe die Zeichnung durch Ziehen und passe sie mit Doppelklick ein. Prüfe Warnungen. „Vorgabe speichern“ merkt sich die Einstellungen lokal. Klicke auf „DXF speichern“ oder bei mehreren Dateien auf „ZIP speichern“.

> **Hinweis**
> Plattenumriss und Beschriftungen erzeugen zusätzliche Linien. Teilenummern und Namen sind Gravurstriche. Reicht der Platz nicht, kann die Beschriftung entfallen. Prüfe vor dem Fräsen, welche Linien tatsächlich bearbeitet werden sollen.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="estlcam"></a>

## 24 · DXF an Estlcam übergeben

„Estlcam Standard“ gibt ASCII-DXF R12 in Millimetern mit Nullpunkt links unten aus. Plattenumriss und Beschriftungen sind anfangs aus. „Estlcam mit Werkzeugdaten“ kann Werkzeug und Tiefe im Ebenennamen vermerken.

### Werkzeuge und Tiefen zuordnen

1. Öffne „DXF“ und wähle „Estlcam mit Werkzeugdaten“. Prüfe den Werkstücknullpunkt am Fadenkreuz und vergleiche die Koordinaten mit der Aufspannung.
2. Öffne „Werkzeuge und Tiefen“. Wähle je Bearbeitung einen Fräser und aktiviere die gewünschten Angaben im Ebenennamen. Bei aktiver Tiefenangabe verwenden Schnitte und Bohrungen bei leerem Feld die Materialstärke. Taschen, Gravuren und Text benötigen einen eigenen Wert für die Tiefenangabe.
3. Lies AUSSEN_T02_D3P175_Z18 als Außenkontur, Werkzeug 2, Durchmesser 3,175 mm und Tiefe 18 mm. Spiele über „Schnittfolge“ die vorgeschlagene Reihenfolge ab oder prüfe sie schrittweise.

### Eine Datei öffnen und abgleichen

1. Wähle eine einzelne DXF statt einer ZIP-Ausgabe. Klicke in der Windows-Version auf „In Estlcam öffnen“. Wähle die installierte Estlcam-CAM-Anwendung und danach den Speicherort der Zeichnung.
2. CM Nesting übergibt den gespeicherten Dateinamen beim Start. Falls deine Estlcam-Version die Datei nicht übernimmt, öffne sie dort von Hand. Wähle Millimeter und miss eine bekannte Kante nach.

> **Hinweis**
> Ebenennamen dienen der Zuordnung. Weise Werkzeuge, Tiefen, Zustellungen, Stege und Reihenfolge im CAM zu. Kontrolliere Nullpunkt, Werkzeugkorrektur, Fahrwege und Z-Freihöhe getrennt von der Vorschau.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="reports"></a>

## 25 · Werkstattunterlagen, Etiketten und Kalkulation

„Ausgabe“ erstellt Unterlagen für die Werkstatt. „Exportieren“ liefert Zeichnungen und Positionsdaten. Prüfe vor beiden Schritten die Zahl fehlender Teile.

### Schnittplan und Etiketten drucken

1. Öffne „Ausgabe“. Wähle PDF A4 oder A3 mit Schnittplan und Stückliste. Klicke auf „Datei erstellen“. Jede Platte erhält eine eigene Seite. Das PDF dient der Übersicht. Als maßhaltige Frässchablone ist es ungeeignet.
2. Wähle für Etiketten „QR-Etiketten · PDF A4“. Drucke bei 100 % ohne Seitenanpassung. Lege einen Probedruck auf Normalpapier an den Bogen mit zwei Spalten und sieben Reihen an. Ein Feld misst 94 × 37 mm.

### Positionslisten und Kalkulation ausgeben

1. Wähle unter „Ausgabe“ die Excel-Kalkulation. Vergleiche Materialkosten, Maschinenzeit, Positionen, Bearbeitungsfolge und Sperrflächen. Bei unvollständigen Aufträgen beziehen sich Kosten und Etiketten nur auf platzierte Teile.
2. Über „Exportieren“ erhältst du SVG für die aktuelle Platte oder CSV mit den platzierten Teilen. In CSV und Excel beziehen sich die Positionen auf die linke untere Ecke des umschließenden Rechtecks, gemessen ab links unten auf der Platte.
3. Das Komplettpaket enthält pro Platte DXF und SVG sowie eine gemeinsame CSV. Kurven werden dort als Polylinien ausgegeben. Für echte Kreisbögen nutze den eigenen DXF-Dialog.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="shortcuts"></a>

## 26 · Hilfe und Tastenkürzel

Manche Tasten haben je nach Arbeitsbereich eine andere Funktion. Beende die Eingabe in einem Text- oder Zahlenfeld, bevor du ein Werkzeug per Taste auswählst.

### Ein Thema nachschlagen

1. Drücke F1 im betreffenden Arbeitsbereich. Suche zum Beispiel nach „Sperrflächen“, „Fräser“ oder „Reststück“. Wähle den passenden Treffer und lies die zugehörigen Schritte. Im Handbuch führt Strg+F ins Suchfeld. Mit den Pfeiltasten nach oben und unten wechselst du dort die Treffer. Esc löscht zuerst den Suchtext und schließt bei leerem Suchfeld die Hilfe.
2. Öffne das Handbuch für den vollständigen Ablauf. Klicke in der Windows-Version auf „Als PDF speichern“ und wähle den Speicherort. Für einen Ausdruck öffne die PDF-Datei. In der Browserfassung verwendest du „Drucken“.

### Windows und Schnittplan

1. Strg+N öffnet einen neuen Reiter, Strg+O ein Projekt, Strg+I den CAD-Import. Strg+S speichert den aktuellen Auftrag, Strg+E öffnet den Export. Strg+Umschalt+N öffnet ein neues Fenster.
2. Alt zeigt das Windows-Menü. F11 wechselt den Vollbildmodus. Im Plan dreht R die Auswahl. Strg+Klick wählt mehrere Teile, Alt beim Ziehen unterdrückt den Fang. Strg+Z macht eine Bearbeitung rückgängig, Strg+Y wiederholt sie.

### Im 2D-Editor

1. V wählt aus, L aktiviert das Lasso, H die Hand. R beginnt ein Rechteck, C einen Kreis, B eine Bohrung, P ein Vieleck und F einen Linienzug. K bearbeitet Knoten, M misst.
2. Strg+A wählt alle sichtbaren Pfade, Strg+D kopiert, Strg+G gruppiert und Strg+Umschalt+G löst die Gruppe. Pos1 passt die Ansicht ein. Strg+S übernimmt im Editor die Zeichnung. Speichere danach das Projekt separat.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="troubleshooting"></a>

## 27 · Wenn etwas nicht funktioniert

Prüfe zuerst den Schritt, ab dem das Ergebnis von deiner Erwartung abweicht. Speichere vor größeren Änderungen eine Projektkopie.

### Eine Zeichnung ist leer oder Teile fehlen

1. Prüfe in der CAD-Auswahl die richtige Datei, die eingeblendeten Ebenen und die Häkchen der Werkstücke. Lösche den Suchtext in der linken Liste. Vergleiche den Maßstab mit einer bekannten Strecke.
2. Bei roten gestrichelten Linien prüfe offene Enden. Bei STEP kontrolliere Auflage und sichtbare Körper. Bei DWG oder DXF exportiere im Quellprogramm versuchsweise nur die benötigten 2D-Konturen als ASCII-DXF.

### Der Auftrag passt nicht auf die Platten

1. Prüfe Material und Stärke jedes fehlenden Teils, dann verfügbare Plattenmenge und Arbeitsraum. Addiere zum Außenmaß zweimal den Rand. Berücksichtige erlaubte Winkel und freizuhaltende Flächen.
2. Prüfe „Weitere Platten zulassen“ und bestehende Fixierungen. Erhöhe erst danach die Suchzeit. Verringere keine erforderlichen Werkzeugabstände, um eine rechnerisch passende Belegung zu erzwingen.

### Eine Ausgabe oder ein Update ist blockiert

1. Für Plattenberichte brauchst du eine belegte Platte. Prüfe bei gesperrter Ausgabe Kurvenabstände und das aktive Maschinenprofil. Fehlen Linien im DXF, prüfe Ausgabeumfang, Ebenenhäkchen und offene Konturen.
2. Speichere vor einem Update alle offenen Reiter, auch in weiteren Fenstern. Beende die laufende Suche und schließe Dialoge. Bei fehlender Verbindung kannst du lokal weiterarbeiten und die Prüfung später erneut starten.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="offcuts"></a>

## 28 · Reststücke gemeinsam verwalten

Die gemeinsame Reststückverwaltung ist zunächst aus. Sie gilt für die Projekte und Fenster dieses Windows-Benutzerkontos auf diesem Rechner. Das bisherige Lager im Projekt bleibt verfügbar.

### Ein Reststück aufnehmen und reservieren

1. Öffne „Einstellungen“, aktiviere „Reststückverwaltung“ und klicke auf „Übernehmen“. Wähle im Projekt „Lager“ und dann „Reststückverwaltung“.
2. Klicke auf „Neu“. Wähle Material und Stärke. Trage nutzbare Breite, Höhe, Lagerort und Restwert ein. Speichere den Eintrag und drucke bei Bedarf das QR-Etikett.
3. Suche die Nummer, wähle „Reservieren“ und speichere das Projekt. Mit „Reservierte Reste bevorzugen“ nutzt die Suche passende Reste bevorzugt. „Freigeben“ gibt eine ungenutzte Reservierung zurück.

### Den tatsächlichen Zuschnitt buchen

1. Klicke nach der Fertigung auf „Zuschnitt buchen“. Markiere nur die zugeschnittenen Platten. Eine Berechnung allein verbraucht kein Material.
2. Miss das vorgeschlagene Rechteck nach. Wähle „Reststück übernehmen“, prüfe Maße und Lagerort. Bestätige den Zuschnitt und klicke auf „Buchen“. Kontrolliere anschließend den Bestand.

> **Hinweis**
> Jede Platte kann in einem Projekt nur einmal gebucht werden. Eine alte Projektversion setzt den Bestand nicht zurück. Bei einer erneuten Fertigung lege ein neues Projekt an. Löse fremde Reservierungen nur nach Rücksprache.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="professional"></a>

## 29 · Estlcam mit individueller Konturzuordnung

Wähle unter „DXF“ das Profil „Estlcam mit individueller Konturzuordnung“. Damit kannst du zwei Taschen auf derselben Front mit 4 mm und 9 mm Tiefe getrennt kennzeichnen.

### Bearbeitungen zuordnen

1. Wähle Werkstück und Kontur oder klicke direkt auf die Kontur in der Vorschau. „Im Plan zeigen“ markiert den zugehörigen Schritt in der Vorschau. Offene Gravurlinien kannst du schon beim Import oder später im 2D-Editor zuweisen.
2. Wähle unter „Änderungen für“ die Option „Diese Kontur“. Stelle Bearbeitung, Fräser und Tiefe ein. Die Angaben gelten für alle Exemplare des Werkstücks. Wiederhole den Vorgang für die zweite Tasche.
3. „CAD-Ebene“ betrifft gleichnamige Ebenen auch in anderen Zeichnungen. Prüfe bei aktiver Ebenenerkennung die erkannten Werte. Leere Felder können Vorgaben aus „Werkzeuge und Tiefen“ übernehmen.

### Kontrollieren und speichern

1. Kontrolliere Farben und Reihenfolge in der Vorschau. Unter „Werkzeugwechsel“ springst du mit „Anzeigen“ zur gewählten Gruppe. Bei mehreren Dateien gilt die Anzeige für die Vorschau der gewählten Datei.
2. Klicke auf „Im Projekt speichern“ und sichere das Projekt mit Strg+S. „Zuordnung lösen“ entfernt eine abweichende Einstellung. Prüfe nach CAD-Änderungen alle Zuordnungen erneut.

> **Hinweis**
> Dieses Profil erzeugt DXF-Ebenen. Kontrolliere Konturen, Werkzeugzuordnung, tatsächliche Frästiefe, Stege und Reihenfolge im CAM. Die Vorschau erzeugt keine Maschinenbefehle.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="revisions"></a>

## 30 · Geänderte CAD-Dateien übernehmen

Wenn die Zeichnung geändert wurde, kannst du sie mit der Projektfassung vergleichen. Sichere das Projekt vor dem Austausch und prüfe besonders nachträglich im Editor geänderte Konturen.

### Quelle auswählen

1. Öffne „CAD aktualisieren“ neben „CAD-Dateien laden“. Wähle die vorhandene Zeichnung und über „Datei auswählen“ den neuen Stand.
2. Wähle in Windows „Quelle verknüpfen“, um die Originaldatei lokal auf Änderungen zu prüfen. Das aktive Projekt prüft die Quelle beim Fensterwechsel und alle 30 Sekunden. Nach einem Hinweis klicke auf „Änderung prüfen“. Über „Verknüpfung lösen“ beendest du die Prüfung.

### Konturen und Mengen abgleichen

1. Vergleiche die Überlagerung. Rot zeigt die bisherige Zeichnung, Türkis die neue. Prüfe unter „Zuordnung“, welches Bauteil ersetzt wird. Kontrolliere bei ähnlichen Teilen besonders Bohrungen und Innenkonturen.
2. Übernimm nur passende Zuordnungen. Wähle für eine Ergänzung „Neues Teil“. Prüfe die Namen, Stückzahlen, Materialien und Drehvorgaben. Klicke dann auf „Aktualisieren“.
3. Prüfe die Platzierung. Bei Platzmangel kannst du abbrechen. Wenn „Ohne Schnittplan übernehmen“ angeboten wird, verwirft diese Wahl den Plan. Ordne dann alle Teile neu an und prüfe die Geometrie vor der Ausgabe.

> **Hinweis**
> Der vorherige Stand steht unter „Versionen“ zur Verfügung. Die CAD-Originaldatei bleibt unverändert. Eine verknüpfte Datei wird erst nach deiner Bestätigung übernommen.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="history"></a>

## 31 · Projektarchiv und Versionsvergleich

Über „Versionen“ neben den Projektreitern öffnest du die Stände deines Projekts. Auf der Startseite führt „Projektarchiv“ zur Übersicht aller lokal archivierten Projekte.

### Einen Stand sichern

1. Gib vor einer Änderung eine Notiz ein, etwa „Vor dem Versetzen der Bohrungen“. Klicke auf „Stand sichern“. Der Stand bleibt auch nach weiteren Änderungen erhalten.
2. Trage einen Archivordner ein und wähle „Ordner zuweisen“. Das gruppiert die Versionen des aktuellen Projekts. Über „Speicherordner wählen“ legst du in Windows separat den vorgeschlagenen Ordner beim Speichern der Projektdatei fest.
3. Geänderte Stände entstehen auch beim Speichern und bei der automatischen Sicherung. Pro Projekt bleiben bis zu 12 automatische Stände im Rahmen von 250 MB erhalten. Ältere automatische Stände entfallen zuerst.

### Stände vergleichen und wieder öffnen

1. Suche nach Projektname, Notiz oder Änderung. Markiere zwei Stände und klicke auf „Vergleichen“. Wähle die Platten einzeln aus. Vergleiche Stückzahlen, fehlende Teile, Auslastung und Materialkosten.
2. Klicke bei der gewünschten Version auf „Öffnen“. Sie erscheint in einem eigenen Reiter. Prüfe sie und speichere sie unter einem neuen Dateinamen, wenn die bisherige Datei erhalten bleiben soll.

> **Hinweis**
> Die Vorschaubilder sind vereinfacht. Archiv und Sicherungen liegen auf diesem Rechner. Sichere wichtige Projekte zusätzlich als eigene Dateien. Das Löschen eines Archivstands entfernt keine Projektdatei.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="import099"></a>

## 32 · DXF-Vorschau und Ebenen

Öffne „DXF mit Vorschau“ unter „CAD-Dateien laden“. Wähle im Dialog „DXF-Import“ die Datei. Vergleiche die farbige Vorschau und die Anzahl der Werkstücke mit der Zeichnung.

### Bearbeitung je Ebene festlegen

1. Prüfe unter „Ebenen“ die automatische Zuordnung. Verwende „Kontur“ für Außenkanten und Durchbrüche. Ordne Bohrungen, Taschen und Gravuren jeweils die passende Bearbeitung zu. „Hilfslinie“ lässt eine Ebene beim Zuschnitt weg.
2. Wähle „Auf alle Dateien anwenden“ nur, wenn gleichnamige Ebenen in jeder Datei dieselbe Aufgabe haben. Kontrolliere vor „Import übernehmen“ auch die anderen Zeichnungen.

### Beispiel mit einer Arkade

1. Ordne GRAVUR_040 der „Gravur“ zu. Auch geschlossene Sterne und Kreise sollen auf der Arkade bleiben. Lass AUSSEN und INNEN als Konturen stehen.
2. Eine Arkade mit 19 Ausschnitten und 93 Gravurelementen ergibt ein Werkstück. Werden Sterne als Teile gezählt, korrigiere die Zuordnung. Behalte auch offene Gravurlinien.

> **Hinweis**
> Prüfe Warnungen zu nicht zugeordneten Bearbeitungen, besonders bei Nuten am Rand. Die Zuordnung setzt keine Frästiefe in der CAM-Software.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="back099"></a>

## 33 · Vorderseite und Rückseite verknüpfen

Zu einem Werkstück können zwei Zeichnungen gehören. Jede verknüpfte Rückseite belegt denselben Platz wie ihre Vorderseite und erhöht die Stückzahl nicht.

### Zeichnungen paaren

1. Lade zum Beispiel P2.dxf und P2_U.dxf zusammen. Kontrolliere unter „Rückseite“ die Vorschläge für _U, _unten und _back oder wähle die Datei von Hand.
2. Verwende pro Vorderseite ein Werkstück und für beide Ansichten denselben Bezug. Wähle unter „Wenden um“ die X- oder Y-Achse passend zur Zeichnung. Belasse einen reinen Bezugsrahmen als Hilfslinie.

### Beide Seiten ausgeben

1. Öffne „DXF“ und speichere die „Vorderseite“. Wähle unter „Seite“ die „Rückseite“. Prüfe bei einer Platte „Platte wenden um“. Für ein Einzelteil gilt die importierte Ausrichtung.
2. Speichere die Rückseite getrennt. Sie enthält nur die rückseitigen Bearbeitungen mit den ursprünglichen CAD-Ebenennamen. Die äußere Schnittkontur bleibt auf der Vorderseite.

> **Hinweis**
> Prüfe vor der Bearbeitung eine asymmetrische Stelle, etwa eine versetzte Bohrung. Stimmen Achse, Bezug und Lage nach dem Wenden? Lege die Arbeitsfolge im CAM fest.

[Zum Inhaltsverzeichnis](#inhalt)

<a id="groups099"></a>

## 34 · CSV-Stücklisten und große Aufträge

Eine CSV-Stückliste ordnet den Zeichnungen Mengen und Material zu. So wird aus einem Werkstücktyp mit acht Exemplaren ein Auftrag über acht Teile.

### Stückliste einlesen

1. Öffne im „DXF-Import“ den Reiter „Stückliste“ und klicke auf „CSV laden“. Verwende die Spalten „Datei“, „Anzahl“, „Material“ und „Stärke“. Für A.dxf kannst du beispielsweise 8, Pappelsperrholz und 6 eintragen.
2. „Datei vorn“ oder „ID“ kann „Datei“ ersetzen, „Einkauf mm“ die „Stärke“. Gib Millimeter mit Komma oder Punkt ein. „Werkstück“ und „Datei unten“ sind optional.

### Mengen prüfen und Teile anordnen

1. Vergleiche Zuordnung, Material, Stärke und Summe mit der Liste. Kontrolliere die Plattenmaße und den Bestand. Die Maße der Standardplatte dienen für neues Material als Vorgabe.
2. Klicke auf „Teile anordnen“. Bei mehr als 500 Exemplaren bildet das Programm automatisch Gruppen nach Material mit jeweils höchstens 500 Teilen. Pro Projekt sind bis zu 5.000 Exemplare möglich.

> **Hinweis**
> Prüfe im Ergebnis die fehlenden Teile und den tatsächlichen Materialbedarf. Die Zahl der Zeichnungen ist unabhängig von der bestellten Menge.

[Zum Inhaltsverzeichnis](#inhalt)
