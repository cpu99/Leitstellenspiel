## [3.2.0] – 2026-12-01

### Neu
- Automatische Personalzuweisung zu Fahrzeugen (Verwaltungs-Dashboard).
- Individuell konfigurierbare Soll-Besatzungen je Fahrzeugtyp.
- Berücksichtigung von Ausbildungsanforderungen, Mehrfachausbildungen und gekoppelten Anhängern.
- Optionales Entfernen überschüssigen Personals unter Berücksichtigung erforderlicher Ausbildungsquoten.
- Erstellung eines Zuweisungsplans vor der eigentlichen Ausführung.
- Manuelle Überprüfung bestehender Personalbindungen.
- Globale Einstellungen zur Steuerung der Personalzuweisung.
- Live-Fortschrittsanzeige und scrollbares Zuweisungsprotokoll.
- Kontrollierter Abbruch nach Abschluss des aktuell bearbeiteten Fahrzeugs.

### Verbessert
- Wachenweise Verarbeitung zur Reduzierung der Wartezeit bis zur ersten Zuweisung.
- Optimierte Datenverarbeitung bei großen Fahrzeugbeständen.
- Erweiterte Verifikation von Personalbindungen bei fehlerhaften API-Daten.
- Fehlerisolierung bei blockierten Fahrzeugen und Wachen.

### Bekannte Einschränkungen
- Aufgrund fehlerhafter API-Daten können angezeigte Fahrzeugbesetzungen vom tatsächlichen Stand abweichen. Eine manuelle Einzelprüfung ist möglich.
- Der optionale Schnellmodus kann Fahrzeuge mit fälschlicherweise als vollständig gemeldeter Besetzung überspringen.
- Freigegebenes Personal wird erst beim nächsten Zuweisungsdurchlauf erneut eingeplant.

## [3.1.0] – 2026-11-29

### Neu
- Zentrale Fortschrittsanzeige für Massenaktionen mit Fortschrittsbalken, Prozentangabe und Anzahl erfolgreicher, übersprungener und fehlgeschlagener Änderungen (Verwaltungs-Dashboard).
- Sortierbare Spaltenüberschriften in Gebäude- und Fahrzeugstatistiken, Detailansichten sowie weiteren Tabellen beider Dashboard-Varianten.

### Verbessert
- Einheitliche Sortierlogik mit natürlicher Zahlensortierung und tabbezogenen Standardsortierungen.
- Beibehaltung der gewählten Sortierung bei Tabwechseln und Datenaktualisierungen.
- Entfernung der bisherigen separaten Sortierfelder.
- Zentrale Versionsverwaltung über die `package.json`.
- Erweiterung der automatisierten Tests.

### Fehlerkorrekturen
- Korrekte Unterscheidung zwischen regulären Wachen und Kleinwachen in den Detailansichten.
- Plattformunabhängige Verarbeitung der Zeilenumbrüche beim Build.
- Einheitliche Bezeichnung der Entwicklungsvarianten.