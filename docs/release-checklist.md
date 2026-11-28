# Version 3.0.0 – Release-Checkliste

## Editionen

| Edition | Build | Ziel im Repository |
| --- | --- | --- |
| LSS Verwaltungs-Dashboard | `dist/management.user.js` | `LSS-Statistik-Dashboard.user.js` (bisheriger Update-Pfad) |
| LSS Statistik-Dashboard | `dist/statistics.user.js` | `LSS-Statistik-Dashboard-ReadOnly.user.js` |

Die Statistikversion enthält keine Verwaltungs- oder schreibenden API-Module. Beide Editionen teilen die Statistikfunktionen. Nur eine Edition gleichzeitig aktivieren.

## Release Candidate

- `npm ci` (bei frischer Installation), `npm test`, `npm run build`.
- `node --check dist/management.user.js` und `node --check dist/statistics.user.js`.
- Beide Builds separat in Tampermonkey testen. Die Testidentitäten bleiben unverändert; die endgültigen Namen stehen im produktiven Metadatenprofil. Die Testbuilds haben keine produktiven Update-URLs.
- GitHub Actions nach Push des Entwicklungsbranches prüfen. Der Workflow testet, baut und stellt Testartefakte bereit, veröffentlicht aber nichts.
- README und CHANGELOG mit dem tatsächlichen Funktionsumfang und den Installationspfaden aktualisieren.

## Veröffentlichung (erst nach Freigabe)

1. `VERSION` in `scripts/edition-build.mjs` auf `3.0.0` setzen.
2. `npm test` und `npm run build -- --release` ausführen; beide Builds erneut per `node --check` prüfen.
3. In einem separaten Browserprofil eine Kopie von 2.9.0 installieren, eigene Testwerte speichern und die Aktualisierung auf die Verwaltungsversion prüfen. Der alte Namespace und die alten URLs bleiben erhalten, aber der Name ändert sich. Die automatische Zuordnung und Speicherübernahme sind nicht garantiert. Ein manuelles Ersetzen prüft nicht den automatischen Update-Pfad.
4. Erst nach Freigabe die Build-Dateien an die oben genannten Zielpfade kopieren; beide Dateien gemeinsam mit Dokumentation und Quellcode committen. Kein automatischer Push durch das Build-System.
5. Änderungen prüfen, nach `main` übernehmen und GitHub-Release/Tag erstellen. Prüfen, dass beide URLs die richtige Edition und stabile Version liefern.

Bei einem Fehler im Update-Test die Veröffentlichung stoppen; gegebenenfalls die alte `@name`-Identität beibehalten und nur den Dashboard-Titel ändern.
