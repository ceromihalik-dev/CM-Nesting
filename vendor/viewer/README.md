# CM Nesting 3D

Die Vorschau der STEP-Dateien verwendet die in Open CASCADE eingelesenen Flächen. Zur Darstellung eines Schnittplans trianguliert Mapbox Earcut die Umrisse und Löcher. Der lokale Software-Rasterizer berechnet für jeden Bildpunkt die vorderste Fläche anhand der Tiefe. Er benötigt keine separate Grafikbibliothek und kein Internet.

Das eingebettete Modul besteht aus der unveränderten Datei `src/earcut.js` und der Lizenz `LICENSE` aus [Mapbox Earcut 2.2.4](https://registry.npmjs.org/earcut/-/earcut-2.2.4.tgz), © 2016 Mapbox, ISC-Lizenz. `bundle.py` bindet die CommonJS-Datei in die Anwendung ein. SHA-512 des npm-Archivs:

`fe98d9b00d5be113c76de599427eba4964bc9d96562d0436de813711a9bb6aba0414612fc0a02c25f67dcad88433271fcd75a971ae0503d40839e85fecfa1c05`

Eine Auflagefläche muss eben sein und den Körper an einer Außenebene stützen. Beim Übernehmen zeigt die gewählte Seite nach unten. Freie Blickwinkel verändern die Projektion nicht. Verdeckte oder schräge Bohrungen, Taschen und die Faserrichtung am Werkstück gesondert prüfen. Die Plattenansicht zeigt die Stärke der Platte und die ebenen Ausschnitte. Sie simuliert keine Werkzeugwege oder Bearbeitungstiefen.
