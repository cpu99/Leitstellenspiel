# LSS Erweiterte Wachenansicht

## 1.2.0 – 16.12.2026

- Direktkauf verfügbarer Erweiterungen aus der Wachenübersicht mit angezeigtem Stückpreis in Credits.
- Ein bewusster Klick je Kauf, ohne weiteren Bestätigungsdialog; keine Coins.
- Live-Prüfung von Wachenkategorie, Erweiterungsbestand, Kaufangebot, Preis und Creditbestand; genau ein Schreibzugriff und anschließende Bestandsverifikation. Keine automatische Wiederholung unklarer Käufe.
- Einmalige Seitenaktualisierung nach bestätigtem Kauf; Aktivieren und Deaktivieren weiterhin ohne automatischen Reload.
- Fehlerhafte Kaufangebote beeinträchtigen nicht die übrige Wachenansicht. Keine zusätzlichen API-Abfragen beim normalen Seitenstart.
- Automatisierte Kauf- und Browser-Starttests, stabile Update-/Download-URLs auf main. Keine funktionalen Änderungen gegenüber der im Spiel freigegebenen dev.3.

## 1.2.0-dev.3

- Regressionstest für Erweiterungsumschaltung auf die Umschaltfunktion beschränkt (der separate Kauf darf neu laden).
- Fehler bei der Ermittlung einzelner Kaufangebote isoliert; übrige Wachenansicht bleibt nutzbar.
- Browser-Starttest ohne CommonJS-Abkürzung mit simulierten DOM- und API-Daten einschließlich Preisbutton. Keine zusätzlichen Kaufanfragen beim Start.

## 1.2.0-dev.2

- Korrektur des generierten Bundles: Kaufpreis-Regulärausdrücke werden unverändert übernommen. Keine funktionalen Änderungen.

## 1.2.0-dev.1

- Direktkauf tatsächlich verfügbarer Credit-Ausbauangebote über separaten Kaufbutton mit Stückpreis; ein Klick, kein weiterer Bestätigungsdialog, keine Coins und keine automatischen Mehrfachkäufe.
- Native Angebotsprüfung nach Dashboard-Vorbild. Vor dem Kauf Prüfung von Live-Bestand, Wachenkategorie, Angebot, exakt angezeigtem Preis und persönlichen Credits. Ein POST, anschließend Verifikation genau eines neu hinzugekommenen Ausbaus. Kein erneuter Kaufversuch bei unklarem Resultat.
- Nach bestätigtem Kauf einmaliger Seitenreload für native Bauzeiten und aktualisierte Angebote. Aktivierung/Deaktivierung bleibt ohne Reload. Keine zusätzlichen API-Anfragen beim normalen Öffnen der Wache.
- Tests für Preisänderung, Credits, Bestandsprüfung, Kaufangebot und einmaligen Kauf. Live-Spieltest ausstehend.


## 1.1.0 – 15.12.2026

- Personalbedarf direkt unter der Personalzeile: Summe der maximalen Besatzungen aller vorhandenen Fahrzeuge einschließlich Status 6 und individueller Fahrzeugmaxima. Anhänger und Abrollbehälter ohne eigene Besatzung zählen nicht; keine zusätzlichen API-Abfragen.
- Fertiggestellte, eindeutig zuordenbare Erweiterungen direkt über den grünen oder grauen Status aktivieren bzw. deaktivieren.
- Optimierter Umschaltvorgang mit sofortiger erster Serverbestätigung, einmaligem Schreibzugriff und lokaler Aktualisierung ohne automatischen Seitenreload. Bei Bedarf erneute Statusprüfungen mit 500 ms Pause. Unklare Änderungen werden nicht automatisch wiederholt.
- Ladeindikator und optionaler Hinweis zur Aktualisierung der nativen Spielansicht.
- Stabile Update-/Download-URLs auf main; Script-Icon unverändert. Keine funktionalen Änderungen gegenüber der freigegebenen dev.2.

## 1.1.0-dev.2

- Erweiterungswechsel ohne automatisches Neuladen der gesamten Wache. Statusbutton nach Serverbestätigung unmittelbar aus lokalen Daten neu aufgebaut; Ladeindikator während der Aktion.
- Erste Bestätigungsabfrage sofort nach dem POST; 500 ms Pause erst vor einer erneuten Prüfung. Vorabprüfung, maximal drei Bestätigungsabfragen und genau ein Schreibzugriff bleiben erhalten.
- Native Spielansicht kann bis zum manuellen Neuladen veraltet sein. Dezenter Hinweis mit optionaler Aktualisierung nach erfolgreichem Wechsel.
- Diagnose misst zusätzlich die gesamte Umschaltzeit. Vier Regressionstests für sofortige Bestätigung, verzögerte Bestätigung, lokalen Zustand und fehlenden automatischen Reload.
- Keine Änderungen an der Personalbedarfsberechnung.

## 1.1.0-dev.1

- Personalbedarf als Summe der maximalen Besatzung vorhandener Fahrzeuge direkt unter Personal. Individuelle Fahrzeugmaxima werden berücksichtigt, Status 6 wird mitgezählt. Anhänger und Abrollbehälter ohne eigene Besatzung zählen nicht. Unbekannte Kapazitäten werden ausdrücklich markiert. Keine zusätzlichen Leseabfragen für diese Anzeige.
- Fertiggestellte, eindeutig zuordenbare Erweiterungen durch Klick auf grünen bzw. grauen Status umschalten. Gleiche Katalogindex-Zuordnung und POST-Route wie im Dashboard, Live-Zustandsprüfung vor und nach dem einmaligen Schreibzugriff. Nach Bestätigung wird die Seite neu geladen, damit auch die native Ansicht aktualisiert ist. Mehrdeutige, nicht gebaute und laufende Erweiterungen bleiben rein informativ.
- Entwicklungsversion im eigenen Branch; Live-Spieltest der neuen Funktionen ausstehend.


## 1.0.1 – 14.12.2026

- Einheitliches cpu99-Script-Icon. Keine funktionalen Änderungen.

## 1.0.0 – 14.12.2026

Erste stabile öffentliche Version nach Freigabe der dev.5 durch den Projektverantwortlichen.

- Kompakte Erweiterung der nativen Wachenansicht: Personalziel, Personalwerbung, gruppierte Erweiterungen und Restzeiten.
- Besatzungsanzeige, Fahrzeug-Personalzuweisungslinks und FMS-Wechsel 2/6.
- Einzelqualifikationen, laufende Lehrgänge, rechnerischer Ausbildungsbedarf und bedarfsgesteuerte Schulsuche nach Organisation.
- Personalzuweiser mit gemeinsamen Dashboard-Modulen, Sollwerten, Vorschau, Bestätigung und Abbruch; keine automatische Entfernung vorhandener Bindungen.
- Native Gebäudenavigation unverändert, ohne zusätzliche Navigationszahlen.
- Stabile Update-/Download-URLs auf main, Dokumentation und Installationslink in der README.
- Diagnose optional über lss-wa-debug=1; keine zusätzliche Funktion im Standardlayout.
- Keine funktionalen Änderungen gegenüber dev.5. Restzeiten bleiben von den verfügbaren Spielinformationen abhängig; vollständige Kompatibilität aller Sonderwachen und Fremdscripts ist nicht garantiert.

## 1.0.0-dev.5

- Navigationszahlen und zusätzliche Lade-/Aktualisierungsschaltfläche vollständig entfernt. Native Gebäudenavigation unverändert.
- Vollständiger Gebäudeindex und alte Index-Caches entfernt; paginierte Schulsuche bleibt bedarfsgesteuert, mit 15 Minuten Cache ausschließlich für Schuldaten.
- Keine weiteren funktionalen oder gestalterischen Änderungen.

## 1.0.0-dev.4

- Navigationszahlen ausschließlich für denselben Gebäudetyp nach Kauf-ID, unabhängig von fremden Kategorien in den nativen Nachbarlinks. Kleinwachen als eigene Kategorie; kein zusätzlicher Abruf je Wachenwechsel. Indexschema v4 mit Kleinwachenmerkmal.
- Personalwerbung und Ziel neben den nativen Personalbuttons, Fallback unter der Funktionsleiste bei abweichendem HTML.
- Personalzuweiser / Einstellungen eindeutig bezeichnet; Fahrzeug-Sollwerte und Ignorieren standardmäßig sichtbar beim Öffnen, weiterhin nur vorhandene Typen.
- Ausbau-/Warteschlangenstatus kontrastreich, Restzeit als eigene größere Anzeige mit ausgeschriebenen Tagen bei lokalem Countdown. Native Zeittexte unverändert bis auf T-Abkürzung; kein roher Nullwert als Restzeit.
- Layout, Kleinwachen-Kategorie und tatsächliche Spiel-Countdowns weiter im Live-Spiel zu prüfen.

## 1.0.0-dev.3

- Ausbaukosten und Fahrzeugbestand entfernt; Diagnose nur über URL-Parameter lss-wa-debug=1.
- Erweiterungen dauerhaft unter Gebäudeinformationen, gruppiert und mit nativen Countdown-Quellen.
- Schulfilter nach Organisation; gemeinsamer paginierter Gebäudeindex für Schul- und Navigationssuche.
- Navigation: Kaufreihenfolge anhand IDs, Abgleich mit nativen Nachbarlinks. Index initial auf Klick, danach 15 Minuten im Sitzungscache; keine Anzeige bei Widerspruch. Bei abweichendem Umfang nur eindeutige passende Teilmenge.
- Wachenweiser Personalzuweiser verwendet die bestehenden vier Dashboard-Module, mit Plan/Bestätigung, eigenem Soll, Ignorieren, Überspringen, optionaler Teilbesetzung, Fortschritt, Abbruch nach laufendem Fahrzeug und bestätigter Live-Anzeige. Keine Entfernung bestehender Bindungen, getrennte Einstellungen, kein Direktlauf.
- Vorlage src/wachenansicht/main.user.js; Bundle regenerieren mit node scripts/build-wachenansicht.mjs. CI prüft die Übereinstimmung.
- Spieltests erforderlich: Navigation und native Erweiterungszeit, Schultypen bei Sonderwachen, Zuweisung und Laufzeiten. Keine vollständige Live-Validierung ohne Spielsession.

## 1.0.0-dev.2

- Kompakte horizontale Funktionsleiste vor den nativen Wachen-Tabs statt neben der Überschrift; jeweils ein Detailbereich, standardmäßig geschlossen.
- Doppelte Personal-Soll-Ist- und Stellplatz-Kennzahlen entfernt. Besatzungsübersicht im Fahrzeugbestand.
- Größerer, ausgeschriebener Personalzuweisungsbutton; native einzelne Besatzungszahl wird bei eindeutiger Zuordnung ersetzt, nicht verdoppelt.
- Schulsuche über paginierte V2-API mit 2.000 Gebäuden je Seite, Fortschritt, Vollständigkeitsprüfung und 15 Minuten Cache bei bestätigter Benutzer-ID. Kein Abruf beim Seitenstart.
- Layout und Schulsuche im Live-Spiel noch zu prüfen.

## 1.0.0-dev.1

Eigenständiges Userscript im Entwicklungsbranch. Keine Freigabe auf main.

- Personalziel und Werbung (manuell, Premium, Abbruch), bestätigte Einzelaktionen.
- Bestand/Soll, Stellplätze aus der nativen Ansicht, Fahrzeugtypen, Besatzungsdaten, Zuweisungslinks, FMS 2/6.
- Gruppierte Erweiterungen mit getrennten nativen Countdown-Quellen; bei fehlenden eindeutigen Zeitdaten ausdrücklicher Hinweis.
- Personalliste nur auf Klick bzw. direkt auf der Personalseite. Mehrfachausbildungen einzeln zählen; Lehrgänge getrennt. Bedarf ist eine rechnerische Qualifikationsquote, keine Zuweisungsplanung.
- Ausbaukosten anhand der LSSM-Metadaten; reguläre Reststufen als Summe, Erweiterungen als Einzelpreis/Katalogrestmenge (keine unzulässige Summe konkurrierender Optionen).
- Eigene Schulen nur auf Klick über die Gebäudeliste. Keine automatische Anmeldung. Bei sehr großen Accounts potenziell langsam.
- Metadaten 24 h pro Browsersitzung, lokale Countdown-Aktualisierung, keine regelmäßigen Serverabfragen. Diagnose zeigt tatsächliche Abrufzeiten.
- Kein Schreibzugriff bei fehlender Bestätigung; nach unklarem Resultat Reload erforderlich.
- Vor Veröffentlichung Spieltests: aktive/deaktivierte, im Bau befindliche und wartende Erweiterungen, tatsächliche Countdown-/Werbezeitfelder, große Wachen, Kleinwachen, THW, Bereitstellungsraum, Premium/Nichtpremium, FMS und Personaltabelle. API-Besatzungszähler sind keine individuell geprüften Bindungen. Schulzugriff öffnet nur die Schule, keine Vorauswahl des Lehrgangs.
- Funktionsinspiration: Personalhelfer (DrTraxx) und Erweiterte Wachenansicht (Allure149/Sanni); eigenständige Umsetzung.
