# CM Nesting

## Hilfe und Handbuch bei jeder Änderung mitpflegen

- Bei Änderungen an Funktionen, Bedienung, Dialogen, Dateiformaten oder Fehlermeldungen die betroffenen Anleitungen im selben Arbeitsschritt selbstständig aktualisieren. Bei rein internen Änderungen prüfen, ob sich für Anwender etwas ändert.
- Die F1-Hilfe und der PDF-Export lesen gemeinsam aus `guide/`. Die deutsche Referenz mit tatsächlichen Schaltflächennamen, einem praktischen Beispiel, Suchbegriffen und gegebenenfalls Einschränkungen ergänzen. Änderungen in alle angebotenen Sprachen übertragen. Bestehende Kapitelkennungen für Links beibehalten.
- Für neue Dialoge die Zuordnung in `handbook.js` prüfen. Bilder bei Bedarf in `book-pdf.js` anpassen. Mit `node docs/handbuch.cjs --write` die deutsche GitHub-Fassung und ihre Abbildungen aus denselben Quellen erneuern. Bei neuen Kapiteln auch Inhaltsverzeichnis, Seitenumbrüche und kapitelabhängige Tests prüfen.
- Vor der Übergabe `python3 build.py`, `node docs/handbuch.cjs --check` und `python3 tests/guide097.py` ausführen. Den geänderten Arbeitsablauf öffnen und F1, Suche und den PDF-Export der betroffenen Kapitel prüfen. Bei neuen Funktionen passende Tests ergänzen.
- Zum Release eine aktuelle deutsche PDF mit der neuen Versionsnummer erstellen, frühere Fassungen erhalten und die Links prüfen. Die GitHub-Beschreibungen mit Praxisbeispiel, Download, Installations- und Updateweg sowie bekannten Einschränkungen fortschreiben.
