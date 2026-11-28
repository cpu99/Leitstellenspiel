# Version 3.0.0 – Release-Checkliste

## Editionen

| Edition | Build | Ziel im Repository |
| --- | --- | --- |
| LSS Verwaltungs-Dashboard | `dist/management.user.js` | `userscripts/LSS-Verwaltungs-Dashboard.user.js` |
| LSS Statistik-Dashboard | `dist/statistics.user.js` | `userscripts/LSS-Statistik-Dashboard.user.js` |

Die Statistikversion enthält keine Verwaltungs- oder schreibenden API-Module. Beide Editionen teilen die Statistikfunktionen. Nur eine Edition gleichzeitig aktivieren.

## Veröffentlichung der neuen Editionen

1. `npm test` und `npm run build -- --release` ausführen; beide Builds per `node --check` prüfen. Beide Metadatenprofile müssen Version 3.0.0 und ihre jeweiligen neuen URLs enthalten.
2. Beide Builds einzeln in einem separaten Testprofil prüfen; zuvor installierte Skripte deaktivieren. Die Produktividentitäten unterscheiden sich von den Entwicklungsidentitäten.
3. Beide Build-Dateien in den Ordner `userscripts/` an die oben genannten Zielpfade kopieren. Die alte Datei `LSS-Statistik-Dashboard.user.js` im Hauptverzeichnis noch unverändert lassen.
4. Quellcode, Tests, Dokumentation und die neuen Userscripts committen. GitHub Actions nach Push des Entwicklungsbranches prüfen. Bei Erfolg nach `main` übernehmen und pushen. Der CI-Workflow veröffentlicht nichts automatisch.
5. Prüfen, dass beide neuen Raw-URLs die jeweilige Edition und Version 3.0.0 liefern. README und CHANGELOG an die tatsächlichen Installationspfade anpassen.

## Migration alter Installationen (separater Schritt nach Veröffentlichung)

- Die alte Datei `LSS-Statistik-Dashboard.user.js` im Hauptverzeichnis als Kompatibilitätsdatei erhalten. Eine vollständige Kopie des produktiven Verwaltungs-Builds mit Version 3.0.0 und dessen neuen Update- und Download-URLs dort bereitstellen. Keine Statistikversion unter dem alten Update-Pfad anbieten.
- Das Update einer über den alten Pfad installierten Version 2.9.0 im Browser prüfen, einschließlich Name, Namespace, gespeicherter Testwerte und neuer Update-URL. Die Bestätigung einer neuen Update-Quelle kann erforderlich sein. Keine Garantie für manuell überschriebene Update-URLs oder andere Userscript-Manager.
- Den alten Pfad erreichbar lassen; Nutzer, die lange nicht aktualisiert haben, benötigen ihn weiterhin. Bei späteren Releases kann die Kompatibilitätsdatei ebenfalls mit dem aktuellen Verwaltungs-Build aktualisiert werden.
