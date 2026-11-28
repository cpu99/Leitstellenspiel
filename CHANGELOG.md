# Changelog

## [3.0.0] – 2026-11-28 (geplanter Release)

### Neu
- Zwei separat installierbare Varianten: LSS Statistik-Dashboard (nur lesend) und LSS Verwaltungs-Dashboard (mit sämtlichen bisherigen Verwaltungsfunktionen).
- Gemeinsame modulare JavaScript-Codebasis, separate Einstiegspunkte und automatisierter Build mit esbuild.
- Automatisierte Tests für Datenmodell, API, Benutzeroberfläche und Verwaltungsabläufe sowie GitHub-Actions-CI.

### Verbessert
- Zentraler DataStore mit Suchindizes und konsistenten Aktualisierungen bestätigter Änderungen.
- Zwischenspeicherung von Statistik- und Anhängerberechnungen mit Invalidierung bei Datenänderungen.
- Zentraler ActionManager für Sperren, Fortschritt, Abbruch, Protokollierung und Wartezeiten; Live-Aktualisierung bleibt erhalten.
- CSV-Erstellung und Download in einem separaten Modul.
- Trennung lesender und schreibender Serverfunktionen; der Statistikbuild wird auf unerwünschte Modulabhängigkeiten geprüft.

### Hinweise zum Wechsel
- Die Verwaltungsvariante enthält weiterhin alle Funktionen von 2.9.0. Neue Installationsdateien liegen unter `userscripts/`.
- Nur eine Variante gleichzeitig aktivieren. Die automatische Migration von der bisherigen Update-URL wird separat eingerichtet und geprüft.
- Performancegewinne hängen von Datenbestand und Nutzung ab; die Netzwerk-Ladezeiten werden durch das lokale Caching nicht automatisch verkürzt.

## [2.9.0]

- Vorheriger monolithischer Entwicklungsstand mit Statistik- und Verwaltungsfunktionen.
