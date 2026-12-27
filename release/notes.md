## CM Nesting 0.9.6 für Windows x64

### Mehrere CPU-Kerne nutzen

Öffne **Optimieren → CPU-Leistung**. Zur Auswahl stehen **Energiesparend**, **Ausgewogen**, **Maximale Leistung** und **Manuell**. Die Voreinstellung „Ausgewogen“ nutzt bis zu vier Rechenthreads. Die Anzeige nennt die erkannten logischen Prozessoren. Die Zahl der sinnvollen Suchläufe und der Speicherbedarf können die Parallelität begrenzen.

Die Live-Vorschau zeigt aktive Threads, Suchrunde, Auslastung und die bislang beste Belegung. Mit **Fortlaufend bis zur Übernahme suchen** beginnt nach jeder Runde eine weitere Suche. **Beste übernehmen** behält den Zwischenstand. **Abbrechen** stellt den vorherigen Zustand wieder her.

### Platten besser ausnutzen

Die gründliche Suche vergleicht freie Plätze auf mehreren Platten, berücksichtigt schräge Konturen und tauscht bewegliche Teile. Sie versucht, Teile zusammenzuschieben und schwach belegte Platten einzusparen. Die Rechenthreads tauschen gute Zwischenstände aus. Fixierungen, Materialvorgaben und Sperrflächen bleiben erhalten. Wie viel Zeit und Material du sparst, hängt vom Projekt ab.

### Maschinenprofile

Unter **CNC → Maschinenprofile** speicherst du Arbeitsraum, Maschinen- und Werkstücknullpunkt, Werkzeuge, Vorschübe, Zustellung, Stundensatz und Aufspannung. Das Projekt erhält eine eigene Kopie des Profils. Du kannst festlegen, ob beim Öffnen die Profilwahl erscheint.

Die Aufspannung des Profils gilt für die Standardplatte. Weitere Lagerformate behalten ihre eigenen Sperrflächen. CM Nesting prüft Plattenmaße und Materialstärke mit Überstand gegen den Arbeitsraum.

### Estlcam Plus

Wähle unter **DXF** das Profil **Estlcam Plus**. Unter **Werkzeuge und Tiefen** legst du fest, welche Angaben in den Ebenennamen stehen. Die Vorschau zeigt den Nullpunkt und die geplante Schnittfolge. Das bisherige Estlcam-Profil bleibt verfügbar.

Mit **In Estlcam öffnen** wählst du die installierte CAM-Anwendung und speicherst eine einzelne DXF. CM Nesting übergibt den Dateinamen beim Start. Falls die installierte Version ihn nicht übernimmt, öffne die gespeicherte DXF in Estlcam. Fräser und Tiefen im Ebenennamen dienen der Zuordnung. Prüfe Werkzeugwege, Tiefen, Halter, Z-Freihöhe und Reihenfolge im CAM.

### Startseite und Update

Das Haus in der Kopfzeile öffnet die Startseite mit Projektvorschau, Vorlagen, CAD-Import, Bibliothek, Materiallager und Maschinenprofilen. Unten kannst du die Startseite beim Programmstart abschalten.

Speichere alle Projekte und wähle **Updates → Herunterladen und installieren**. Nach dem Neustart steht oben **0.9.6**. Das Windows-Setup ist nicht mit Authenticode signiert.
