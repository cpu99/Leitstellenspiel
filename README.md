# 🚒 LSS Userscripts

Kostenlose, inoffizielle Userscripts für [Leitstellenspiel.de](https://www.leitstellenspiel.de/), insbesondere für Spieler mit großen Gebäude- und Fahrzeugbeständen.

Seit Dashboard-Version **3.0.0** stehen zwei Dashboard-Varianten auf einer gemeinsamen Codebasis zur Verfügung. Zusätzlich gibt es die eigenständigen Scripts LSS Lehrgangserweiterungsfilter, LSS Einsatzfreigabe und LSS Erweiterte Wachenansicht. Alle Scripts sind kostenlos.

## 📥 Installation

Voraussetzung ist eine Userscript-Erweiterung wie [Tampermonkey](https://www.tampermonkey.net/).

| Script | Beschreibung | Installation |
| --- | --- | --- |
| **LSS Statistik-Dashboard** | Auswertungen und Detailansichten ohne Änderungen am Spielstand | [Installieren](https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Statistik-Dashboard.user.js) |
| **LSS Verwaltungs-Dashboard** | Alle Statistikfunktionen sowie Verwaltungsfunktionen | [Installieren](https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Verwaltungs-Dashboard.user.js) |
| **LSS Lehrgangserweiterungsfilter** | Wachen in Schulen nach vorhandenen Erweiterungen filtern | [Installieren](https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Schulfilter.user.js) |
| **LSS Einsatzfreigabe** | Eigene Einsätze nach durchschnittlichem Creditwert im Verband freigeben, optional mit Rückmeldung | [Installieren](https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Einsatzfreigabe.user.js) |
| **LSS Erweiterte Wachenansicht** | Personalwerbung, Erweiterungsstatus, Ausbildung und Personalzuweisung direkt an der Wache | [Installieren](https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Wachenansicht.user.js) |

### Dashboards

1. Tampermonkey installieren und den gewünschten Installationslink öffnen.
2. Installation im Userscript-Manager bestätigen.
3. Leitstellenspiel neu laden und über **📊 Statistik** in der oberen Navigationsleiste das Dashboard öffnen.
4. Auf **Daten laden / aktualisieren** klicken.

**Bitte nur eine Dashboard-Version gleichzeitig aktivieren.** Die Verwaltungsversion enthält bereits alle Funktionen der Statistikversion. Wer noch Version 2.9.0 verwendet, kann auf die Verwaltungsversion wechseln. Bis die automatische Migration eingerichtet und geprüft ist, muss der Wechsel manuell erfolgen. Die alte Installation zunächst deaktivieren; gespeicherte Einstellungen vor dem Wechsel gegebenenfalls notieren.

### LSS Lehrgangserweiterungsfilter

Der Schulfilter ist ein eigenständiges, rein lesendes Userscript und kann unabhängig von beiden Dashboards installiert und verwendet werden. Er besitzt eine eigene Versionsnummer.

1. Den Installationslink für den Schulfilter öffnen und die Installation bestätigen.
2. Eine Schule im Leitstellenspiel öffnen, in der die Personalauswahl verfügbar ist.
3. Neben den vorhandenen Gebäudefiltern auf **Erweiterungen laden** klicken.
4. Die gewünschte Erweiterung auswählen oder mit **Alle Erweiterungen** den Filter zurücksetzen.

Die Erweiterungen werden nach Gebäudetyp und Erweiterung unterschieden und alphabetisch sortiert. Aktive, deaktivierte und im Bau befindliche Erweiterungen werden gleichermaßen berücksichtigt, sofern sie in den Gebäudedaten enthalten sind. Bestehende Spiel-Filter bleiben erhalten. Es werden keine Lehrgänge gestartet, kein Personal zugewiesen und keine Spielstände verändert.

Die eigenen Gebäude werden erst auf Anforderung paginiert über die V2-API geladen. Allgemeine Gebäudemetadaten aus der LSSM-API werden maximal 24 Stunden innerhalb der Browsersitzung zwischengespeichert. Unbekannte Wachen ohne API-Zuordnung bleiben sichtbar; ein Hinweis erscheint im Tooltip des Filters. Bereits ausgewähltes Personal bleibt auch beim Ausblenden seiner Wache ausgewählt. Die Filterung gilt für die vorhandene Personalauswahl, nicht für eine bereits gestartete Ausbildung unter `/schoolings/`.

Der Schulfilter berücksichtigt die nachträglich aufgebaute Wachenliste des Ausbildungs-Mausschoners. Dieser und andere Fremdscripts sind weder enthalten noch erforderlich; vollständige Kompatibilität kann nicht garantiert werden.

Wer die Entwicklungsversion aus dem bisherigen Branch installiert hat, sollte einmalig den neuen Installationslink verwenden. Automatische Updates nutzen danach den stabilen Pfad im Main-Branch. Bei einer Aktualisierung von Version 1.0.3 auf 1.0.4 kann der geänderte Scriptname je nach Userscript-Manager zu einer zweiten Installation führen. In diesem Fall die alte Version deaktivieren oder entfernen.

Versionshistorie: [Schulfilter-Changelog](docs/schulfilter-changelog.md).

### LSS Einsatzfreigabe

Eigenständiges Userscript mit eigener Versionsnummer. Es kann unabhängig von beiden Dashboards verwendet werden.

1. Installationslink öffnen, Installation bestätigen und das Spiel neu laden.
2. In der Einsatzübersicht auf **Einsätze freigeben** klicken.
3. Über **Einstellungen** Mindestcredits, Anzahl und optionale Rückmeldung festlegen.
4. Die Vorschau prüfen und die ausgewählten Einsätze manuell freigeben.

Es werden eigene, noch nicht geteilte und nicht grüne Einsätze nach durchschnittlichem Creditwert absteigend ausgewählt. Die Einsatzliste wird erst bei Verwendung des Scripts aus dem vorhandenen HTML gelesen; hierfür sind keine zusätzlichen API-Abfragen erforderlich. Bis zu zehn Nachrichtenvorlagen können lokal gespeichert werden. In Rückmeldungen werden die Platzhalter `{wochentag}`, `{datum}` (heute) und `{wochentag+1}`, `{datum+1}` (morgen) unterstützt, beispielsweise `Bis {wochentag+1}, {datum+1} 21.00 Uhr`. Die Vorschau zeigt den aufgelösten Text. Gespeichert bleibt die Vorlage; beim manuellen Start werden die Platzhalter anhand der lokalen Browserzeit einmalig für den gesamten Durchlauf ersetzt. Andere Platzhalter bleiben unverändert.

Die Freigabe erfolgt sequenziell mit mindestens 200 ms Pause nach einem Aktionsrequest und einer festen technischen Obergrenze von 40 Einsätzen pro manuell gestartetem Durchlauf. Kleinere Durchläufe sind einstellbar. Diese Obergrenze ist **keine ausdrücklich vom Betreiber bestätigte Freigabegrenze**. Bitte die geltenden Skriptrichtlinien beachten, nur kleine Mengen während aktiver Spielteilnahme freigeben und die Begrenzung nicht durch Serien von Durchläufen zur massenhaften Freigabe umgehen. Es gibt keine automatische Fortsetzung.

Ein manueller Abbruch beendet zuerst den laufenden Einsatz einschließlich der gewünschten Rückmeldung, sofern kein Fehler auftritt. Unklare Freigaben und Requestfehler stoppen den Durchlauf ohne automatische Wiederholung. Rückmeldungen werden anhand des HTTP-Erfolgs bewertet; dies ist keine unabhängige Bestätigung des gespeicherten Inhalts. Das Fenster kann während des Durchlaufs geschlossen werden; beim Tabwechsel läuft der manuell gestartete Durchlauf weiter. Die Spielseite muss geöffnet bleiben.

Die Entwicklungsversion einmalig über den stabilen Installationslink aktualisieren; danach sind Update- und Download-URL auf den Main-Branch gerichtet.

Versionshistorie: [Einsatzfreigabe-Changelog](docs/einsatzfreigabe-changelog.md).

### LSS Erweiterte Wachenansicht

Eigenständiges Userscript mit eigener Versionsnummer. Die vorhandene Wachenansicht wird ergänzt, ohne dass eines der Dashboards installiert sein muss.

- Personalziel und Personalwerbung (1–3 Tage, automatisch bei Premium, Abbruch) direkt bei den Personalinformationen.
- Gruppierte Erweiterungsübersicht mit Bauzustand und lokaler Restzeitanzeige, sofern eindeutige Zeitinformationen verfügbar sind.
- Personalbedarf als Summe der maximalen Besatzungen vorhandener Fahrzeuge, einschließlich Status 6 und individueller Fahrzeugmaxima, ohne zusätzliche Personalreserve.
- Fertiggestellte, eindeutig zuordenbare Erweiterungen direkt über ihren Status aktivieren oder deaktivieren. Die Anzeige wird nach Serverbestätigung ohne automatisches Neuladen aktualisiert; die native Spielansicht kann bis zur manuellen Aktualisierung veraltet sein.
- Verfügbare Erweiterungen direkt in der Übersicht mit angezeigtem Creditpreis kaufen: ein Klick pro Ausbau, ohne zusätzlichen Bestätigungsdialog. Live-Prüfung von Angebot, Preis, Bestand und Credits vor dem Kauf; keine Coins oder automatischen Wiederholungskäufe. Nach bestätigtem Kauf wird die Wachenseite einmal aktualisiert.
- Aktuelle und maximale Fahrzeugbesatzung, Schnellzugriff auf die Personalzuweisung und Wechsel zwischen FMS 2 und 6.
- Ausbildungsübersicht mit Einzelqualifikationen, laufenden Lehrgängen und rechnerischem Ausbildungsbedarf.
- Schnellzugriff auf eigene Schulen passend zur Organisation der Wache.
- Personalzuweiser für die aktuelle Wache mit individuell einstellbaren Soll-Besatzungen, Ausbildungsanforderungen, Vorschau, ausdrücklicher Bestätigung und Abbruchmöglichkeit.

Personalauswertung und Schulsuche werden bei Bedarf geladen. Die Schulsuche verwendet die paginierte V2-API und speichert nur die Schuldaten bis zu 15 Minuten in der Browsersitzung. Bei großen Beständen können die Suche und die Prüfung tatsächlicher Personalbindungen länger dauern. Fahrzeug- und Gebäudemetadaten stammen ergänzend aus der LSSM-API.

Der Personalzuweiser verwendet dieselbe Planungs- und Prüflogik wie das Verwaltungs-Dashboard, speichert seine Einstellungen jedoch separat. Bestehende Bindungen werden nicht automatisch gelöst. Schreibaktionen erfolgen nur nach Benutzerinteraktion; die Personalzuweisung erfordert eine Planprüfung und Bestätigung. Bei unklarem Serverzustand muss die Seite neu geladen werden. Die Ausbildungsbedarfsanzeige ist eine rechnerische Qualifikationsquote, keine vollständige individuelle Zuordnungsprüfung.

Für die Installation den obigen Link öffnen, im Userscript-Manager bestätigen und eine eigene Wache im Spiel öffnen. Andere Scripts mit vergleichbaren Wachen- oder Personalzuweisungsfunktionen können zu doppelten Bedienelementen führen; bei Konflikten bitte die entsprechenden Fremdscripts deaktivieren.

Wer bisher die Entwicklungsversion installiert hat, sollte einmalig den stabilen Installationslink verwenden. Die Update- und Download-URL zeigen danach auf den Main-Branch.

Funktionsinspiration: Personalhelfer (DrTraxx) und Erweiterte Wachenansicht (Allure149/Sanni); eigenständige Implementierung. Versionshistorie: [Wachenansicht-Changelog](docs/wachenansicht-changelog.md).

## ✨ Funktionsumfang der Dashboards

| Funktion | Statistik | Verwaltung |
| --- | :---: | :---: |
| Gebäude- und Fahrzeugübersicht | ✅ | ✅ |
| Kleinwachen, Ausbaustufen und FMS-Status | ✅ | ✅ |
| Interaktive Kreisdiagramme (absolut / relativ) | ✅ | ✅ |
| Erweiterungsübersicht und Detailansichten | ✅ | ✅ |
| Einzelne Wachen und Leitstellenbereiche | ✅ | ✅ |
| Suche, Filter, Seitennavigation und CSV-Export | ✅ | ✅ |
| Sortierbare Tabellen und Detailansichten | ✅ | ✅ |
| Fortschrittsanzeige für Massenaktionen | — | ✅ |
| Gebäude-, Leitstellen- und Fahrzeugstatus ändern | — | ✅ |
| Erweiterungen aktivieren und deaktivieren | — | ✅ |
| Erweiterungen mit Warenkorb bauen | — | ✅ |
| Personal-Sollstärken und Personalwerbung | — | ✅ |
| Anhängerprüfung und Zugfahrzeugzuweisung | — | ✅ |
| Automatische Personalzuweisung | — | ✅ |
| Wachenausbau und Kleinwachen-Einzelupgrade | — | ✅ |
| Fahrzeugbeschaffung mit gespeicherten Warenkörben | — | ✅ |
| Restzeitschätzung und scrollbare Aktionsprotokolle | — | ✅ |

### Statistik und Auswertung

Die Gebäudeübersicht gliedert den Bestand nach Organisationen und Typen und weist Kleinwachen gesondert aus. In der Fahrzeugübersicht lassen sich Typen, FMS-Status und zugehörige Wachen untersuchen. Die Erweiterungsübersicht unterscheidet aktive, deaktivierte und im Bau befindliche Erweiterungen. Hinzu kommen Filter nach Leitstellen, Detailtabellen, Direktlinks zu Spielobjekten sowie CSV-Exporte. Das Design passt sich dem Hell- oder Dunkelmodus des Spiels an. Dropdowns in den Filterleisten passen ihre Breite an die aktuelle Auswahl an.

<details>
<summary>Einblicke in das Dashboard (Beispielbilder einer früheren Version)</summary>

![Übersicht](https://github.com/user-attachments/assets/3bc203b0-31c8-4578-b12a-63e0f6334578)
![Gebäudestatistik](https://github.com/user-attachments/assets/3d406afb-bf73-423b-a058-750d4ea8716d)
![Fahrzeugübersicht](https://github.com/user-attachments/assets/b77e09c9-3f39-4e35-8e2a-8296897b553b)
![Fahrzeugdetails](https://github.com/user-attachments/assets/b4fe9791-5355-4690-8525-a431a4e37da8)
![Erweiterungsübersicht](https://github.com/user-attachments/assets/773ba51d-15dc-4eac-be8d-ef10026b6fca)
![Erweiterungsdetails](https://github.com/user-attachments/assets/6ab09879-89b1-45fc-a203-86bdb577cbdf)
![Einzelne Wachen](https://github.com/user-attachments/assets/d3a2e4bc-d6c9-495d-b4d0-4a534bb49676)
![Leitstellenbereiche](https://github.com/user-attachments/assets/0f9fc7b2-4f05-4bd0-9a01-d7f1d1afb197)

</details>

### Zusätzliche Verwaltungsfunktionen

Das Verwaltungs-Dashboard ermöglicht Einzel- und unterstützte Massenaktionen. Änderungen werden serverseitig kontrolliert, und bestätigte Änderungen werden im Dashboard übernommen. Laufende Massenaktionen können abgebrochen werden; bereits ausgeführte Änderungen werden dabei nicht rückgängig gemacht.

- Gebäude und Leitstellen aktivieren oder deaktivieren, eigenen Einsatzbereich umschalten; Fahrzeugstatus zwischen S2 und S6 ändern.
- Erweiterungen einzeln oder gesammelt schalten sowie fehlende Erweiterungen über einen Warenkorb mit Credits starten. Mehrfach baubare Erweiterungen und Kleinwachenlimits werden berücksichtigt.
- Personal-Sollstärken je Gebäudetyp speichern und Werbung über eine gemeinsame Auswahl starten (1–3 Tage oder automatisch bei bestätigtem Premiumstatus).
- Anhängerzuweisungen prüfen und anhand kompatibler freier Zugfahrzeuge korrigieren; Abrollbehälter sind ausgeschlossen.
- Fahrzeugpersonal anhand individuell konfigurierter Soll-Besatzungen und Ausbildungsanforderungen zuweisen; Vorschau und Direktmodus stehen zur Verfügung. Je Fahrzeugtyp können zusätzliche Mindestquoten für Ausbildungen gespeichert werden. Die Auswahl verwendet die deutschen Lehrgangsnamen des LSS-Manager-Katalogs und enthält nur Lehrgänge, die für alle Wachen mit dem jeweiligen Fahrzeugtyp verfügbar sind. Der Lehrgangskatalog wird bei Bedarf geladen und 24 Stunden zwischengespeichert. Eigene Ausbildungsquoten gelten auch für Fahrzeuge ohne offizielle Ausbildungspflicht und werden trotz Schnellmodus geprüft. Offizielle Pflichtausbildungen und Besatzungsgrenzen bleiben verbindlich; bei gleicher Ausbildung gilt die höhere Quote. Verschiedene Mindestquoten werden konservativ mit getrennten Personen belegt. Falsch besetzte volle Fahrzeuge werden gemeldet, nicht automatisch umbesetzt. Die standardmäßig deaktivierten Optionen „Personal auf Lehrgängen berücksichtigen“ und „Personal im Einsatz berücksichtigen“ erlauben auch die Planung von ungebundenem Personal mit diesen Status. Eindeutig identifizierte laufende Lehrgänge zählen dabei nur als zukünftige Qualifikation. Bei einer Abweichung im Personalbestand werden die Gebäudedaten gebündelt automatisch neu geladen und die Personalzuweisung nach erfolgreicher Prüfung ohne weitere Bestätigung fortgesetzt.
- Reguläre Wachenausbaustufen anhand gespeicherter Mindestwerte oder individueller Ziele mit Credits kaufen.
- Kleinwachen einzeln mit Live-Preisprüfung zur Normalwache umbauen; Status und Restzeit prüfen. Nach abgeschlossenem Umbau Daten aktualisieren.
- Warenkörbe pro Wachenkategorie speichern und zuweisen, fehlende Fahrzeuge kaufen und bei eindeutig unterstützten Stellplatzsystemen optional reguläre Ausbaustufen nachkaufen. Im Fahrzeugkauf kann nach Wahl eines Gebäudetyps zusätzlich nach fertiggestellten Erweiterungen gefiltert werden (aktiviert oder deaktiviert).
- Massenaktionen anhand der globalen Fortschrittsanzeige mit geschätzter Restzeit verfolgen; Das gemeinsame Ereignisprotokoll zeigt zehn Einträge gleichzeitig und bleibt scrollbar.

Käufe verwenden ausschließlich Credits und berücksichtigen eine optionale Creditreserve. Funktionale Erweiterungen werden nur nach ausdrücklicher Bestätigung des Erweiterungswarenkorbs gekauft; gesperrte oder nicht eindeutig zuordenbare Angebote werden übersprungen. Einzelupgrades erfordern eine Bestätigung des aktuellen Preises.

## Daten, Grenzen und Sicherheit

Die Daten stammen aus den Schnittstellen des Leitstellenspiels. Für Typbezeichnungen und weitere Metadaten wird zusätzlich die Schnittstelle des LSS-Managers genutzt. Geladene Statistiken sind eine Momentaufnahme. Externe Änderungen erfordern eine erneute Datenaktualisierung; bestätigte Aktionen des Verwaltungs-Dashboards werden lokal übernommen.

Die Statistikversion enthält keine schreibenden Spiel-API-Module. Die Verwaltungsversion verändert dagegen tatsächlich den Spielstand. Kontrolliere Aktionspläne vor dem Bestätigen und überprüfe wichtige Ergebnisse im Spiel. Bei unklarem Serverzustand kann eine vollständige Aktualisierung erforderlich sein. Es gibt keine Garantie für Fehlerfreiheit oder vollständige Kompatibilität mit anderen Skripten. Bei sehr großen Accounts kann das Laden abhängig von Server, Netzwerk und Rechner länger dauern.

Spieldaten werden im Browser verarbeitet. Verwaltungsvorgaben können lokal im Userscript-Speicher gespeichert werden. Das Projekt betreibt keinen eigenen Server zur Sammlung dieser Daten; die angesprochenen externen Schnittstellen erhalten die für ihre jeweiligen Anfragen notwendigen Informationen.

## 🛠️ Entwicklung

Die installierbaren Dashboard-Userscripts werden aus den Modulen unter `src/` erzeugt. Der Schulfilter und die Einsatzfreigabe werden unabhängig davon als eigenständige Quelldateien unter `userscripts/` gepflegt. Die Wachenansicht wird aus `src/wachenansicht/main.user.js` und den gemeinsamen Personalmodulen erzeugt. Alle drei Scripts werden durch eigene Tests im gemeinsamen Testlauf überprüft. Für die Entwicklung werden Node.js und npm benötigt (die CI verwendet Node.js 24).

```sh
npm ci
npm test
npm run build
```

Die Wachenansicht wird mit `node scripts/build-wachenansicht.mjs` regeneriert; `node scripts/build-wachenansicht.mjs --check` prüft die Übereinstimmung mit den Quelldateien. Die Dashboard-Entwicklungsdateien entstehen in `dist/`. Für eine freigegebene stabile Versionsnummer erzeugt `npm run build -- --release` die produktiven Metadaten. Änderungen sollten in den Quelldateien erfolgen, nicht direkt im generierten Userscript. Anschließend müssen die produktiven Builds für eine Veröffentlichung in `userscripts/` übernommen werden.

Die wichtigsten Voreinstellungen befinden sich in `src/core/config.js`: `MIN_CHART_COUNT` (10), `PAGE_LIMIT` (4000), `PAGE_ROWS` (100) und `ACTION_DELAY_MS` (200). Änderungen erfordern einen neuen Build. Die Pause für Schreibaktionen sollte nicht reduziert werden.

GitHub Actions führt die automatisierten Tests und Entwicklungsbuilds aus; eine automatische Veröffentlichung ist nicht eingerichtet. Ein synthetischer Performance-Test kann mit `node scripts/benchmark.mjs` ausgeführt werden.

Änderungen zu den Dashboards: [CHANGELOG.md](CHANGELOG.md). Änderungen zum Schulfilter: [Schulfilter-Changelog](docs/schulfilter-changelog.md). Änderungen zur Einsatzfreigabe: [Einsatzfreigabe-Changelog](docs/einsatzfreigabe-changelog.md). Änderungen zur Wachenansicht: [Wachenansicht-Changelog](docs/wachenansicht-changelog.md).

## 🤖 Entwicklung mit KI

Das private, nicht kommerzielle Fanprojekt wurde von cpu99 anhand eigener Anforderungen mit Unterstützung von OpenAI ChatGPT entwickelt. Mein Beitrag besteht insbesondere aus der Konzeption, dem Formulieren der Anforderungen, Funktionstests, Fehlerrückmeldungen und manuellen Anpassungen. Trotz der Tests können technische Schwachstellen bestehen.

## ⚖️ Haftungsausschluss und Lizenz

Die Userscripts werden ohne Zusicherung bestimmter Eigenschaften bereitgestellt. Ihre Verwendung erfolgt auf eigene Verantwortung. Eine Haftung für Schäden oder Nachteile aus Nutzung oder Nichtverfügbarkeit wird soweit gesetzlich zulässig ausgeschlossen; zwingende gesetzliche Haftungsansprüche bleiben unberührt. Es besteht kein Anspruch auf Wartung, Aktualisierungen oder Support. Schnittstellenänderungen können die Funktionsfähigkeit jederzeit beeinträchtigen.

Das Projekt steht in keiner offiziellen Verbindung zu den Betreibern des Leitstellenspiels oder des LSS-Managers und wird von diesen nicht offiziell unterstützt.

MIT-Lizenz: siehe [LICENSE](LICENSE). Hinweise im Quellcode, einschließlich Lizenz- und Urheberrechtshinweisen, sind bei der Weitergabe zu beachten.

---

Entwickelt für die Community des Leitstellenspiels. 🚒🚑🚓
