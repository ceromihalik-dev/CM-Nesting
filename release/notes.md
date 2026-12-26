## CM Nesting 0.9.5 für Windows x64

### Teile anordnen und bearbeiten

- **Live-Vorschau** zeigt die beste gefundene Belegung, Auslastung, Versuche und Restzeit. Bei der optimierten Suche kannst du Zeit hinzufügen oder den Zwischenstand übernehmen. Fehlende Teile werden ausgewiesen. Unter **Varianten** vergleichst du die Pläne als Vorschaubilder.
- **Strg + Klick** wählt mehrere Teile aus. Verschiebe sie gemeinsam, gib Position und Winkel ein, richte Kanten aus oder verteile Abstände gleichmäßig. Mit **Alt** setzt du den Magnetfang beim Ziehen aus.
- **Rechtsklick** öffnet die Teiloptimierung. Alle Werkstücke außerhalb der Auswahl behalten ihre Position. Hier kannst du auch fixieren, duplizieren, zwischen passenden Platten wechseln und einzelne Füllteile entfernen. **Strg + Z** und **Strg + Y** machen Bearbeitungen rückgängig und stellen sie wieder her.

### Restflächen und Bibliothek

- Unter **Restflächen füllen** legst du Mindestmenge, Obergrenze und Priorität fest. Gib bei Bedarf ein freies Rechteck je Platte vor, beispielsweise 300 × 200 mm. Reicht der Platz für die Vorgaben nicht, bleibt der Plan unverändert. Die Automatik und der Vergleich der Auslastung helfen bei wiederkehrenden Aufträgen.
- Die **Bibliothek** speichert 2D-Konturen und Bearbeitungen lokal. Ordne Teile in Kategorien ein, markiere Favoriten und übernimm sie als Auftrags- oder Füllteile. Mit einer **.cmteile**-Datei überträgst du die Bibliothek. Ursprüngliche 3D-Modelle sind darin nicht enthalten.

### Sperrflächen und Abstände

- Zeichne auch Kreise, Ellipsen, gedrehte Rechtecke und freie Polygone. Du kannst Zugaben eintragen, Bereiche spiegeln, duplizieren und als Vorlage speichern. Die 3D-Ansicht unterscheidet Spannmittel und Fehlstellen farblich und zeigt den Überstand an.
- Mit **Messen** prüfst du den kürzesten Abstand, freie Punktmaße, waagerechte und senkrechte Strecken sowie Durchmesser und Radien bekannter Kreise. **Festhalten** speichert Maße im Plan.
- Die Abstandsprüfung berücksichtigt bekannte Kreisbögen genauer. Ein älterer Plan mit zu kleinem Kurvenabstand öffnet sich mit einem Hinweis. Die Positionen bleiben erhalten. Korrigiere den Plan vor der Ausgabe.

### Aktualisieren und ausprobieren

Speichere deine Projekte und wähle **Updates → Herunterladen und installieren**. Nach dem Neustart sollte oben **0.9.5** stehen. Unter **? → Sperrflächen testen** findest du ein Beispiel zum Ausprobieren.

Das x64-Setup ist nicht mit Authenticode signiert. CM Nesting prüft Sperrflächen in 2D. Kontrolliere Werkzeugwege, Halter und Z-Freihöhe vor der Fertigung im CAM.
