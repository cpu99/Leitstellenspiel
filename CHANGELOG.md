## [3.7.0-dev.1] – 2026-12-26

### Neu (Verwaltungs-Dashboard)
- Optionale Zuweisung ungebundener Personen auf laufenden Lehrgängen oder im Fahrzeug. Verfügbares Personal wird bevorzugt; zukünftige Qualifikationen werden nur bei eindeutiger Zuordnung zum Lehrgangskatalog berücksichtigt.
- Laufende und abgeschlossene Ausbildungen bleiben getrennt; die Vorschau und das Protokoll kennzeichnen laufende Lehrgänge.

### Behoben (Verwaltungs-Dashboard)
- Bei einer abweichenden Personalzahl alle Gebäudeseiten automatisch nachladen, Personalbestände atomar aktualisieren und die Wache vor Schreibzugriffen erneut prüfen. Keine erneute Bestätigung; fünf Minuten Sperrfrist bei weiteren Abweichungen.
- Deutsche Lehrgangsbezeichnungen auch in Meldungen über fehlende Ausbildungsquoten.

## [3.6.0] – 2026-12-24

### Neu (Verwaltungs-Dashboard)
- Personalzuweisung: eigene Ausbildungs-Mindestquoten je Fahrzeugtyp, auch für Fahrzeuge ohne offizielle Ausbildungsanforderungen. Mehrere Ausbildungen mit individueller Anzahl können dauerhaft gespeichert werden.
- Eigene Quoten sind vom globalen Überspringen ungeschulter Fahrzeugtypen und vom Schnellmodus für voll besetzte Fahrzeuge ausgenommen. Explizit ignorierte Fahrzeugtypen bleiben ignoriert.
- Offizielle Ausbildungsanforderungen einschließlich gekoppelter Anhänger bleiben verbindlich. Gleiche Ausbildung: höhere Mindestquote; verschiedene Mindestquoten werden getrennt besetzt. Offizielle Pflichtplätze werden vor zusätzlichen Quoten berücksichtigt.
- Besatzungsgrenzen und individuelle Fahrzeugkapazitäten werden geprüft. Unpassende bestehende Vollbesatzung wird gemeldet; keine automatische Umbesetzung. Der optionale Abbau von Überbesetzung schützt auch eigene Quoten.

### Verbessert (Verwaltungs-Dashboard)
- Ausbildungsauswahl anhand der Schulzuordnungen der tatsächlichen Fahrzeugwachen. Bei mehreren Wachentypen werden nur gemeinsam verfügbare Lehrgänge angeboten.
- Einheitliche deutsche Namen direkt aus dem LSS-Manager-Lehrgangskatalog; bedarfsgerecht laden und 24 Stunden zwischenspeichern. Eigene Ausbildungsquoten vor der Planung pro Wache erneut prüfen.
- Einstellungen erst beim Öffnen aufbauen; Bearbeiten, Hinzufügen und Entfernen von Ausbildungsquoten aktualisieren nur betroffene Zeilen. Bestandsabhängige Indizes, Tabellenzeilen und Zähler wiederverwenden, mit Invalidierung bei Bestandsänderungen, Filtern und neuer Verifikation.
- Cache-Schreibvorgänge bei großen Verifikationsläufen bündeln; Sicherheitsprüfungen, Anfrageabstände und Abschluss-Speicherung beibehalten.
- Regressionstests für Lehrgangsfilter, Katalogcache, sichere Quotenplanung, Einstellungsspeicherung und Bedienung ergänzt.

## [3.5.0] – 2026-12-18

### Neu (Verwaltungs-Dashboard)
- Fahrzeugkauf: Wachen nach fertiggestellten Erweiterungen filtern, unabhängig davon, ob diese aktiviert oder deaktiviert sind. Im Bau befindliche und noch nicht gebaute Erweiterungen werden bei konkreter Erweiterungsauswahl nicht berücksichtigt.
- Der Erweiterungstyp ist erst nach Wahl eines konkreten Gebäudetyps auswählbar. Bei einem Wechsel des Gebäudetyps wird die Erweiterungsauswahl zurückgesetzt. Ohne Erweiterungsauswahl bleibt der normale Fahrzeugkauf möglich.
- Der Filter ist mit den bestehenden Filtern kombinierbar; Filterwechsel setzen die Wachenauswahl zurück. Warenkorbzuweisung und Live-Kaufprüfungen bleiben unverändert.

### Verbessert (beide Dashboard-Editionen)
- Dropdowns in den Filterleisten passen ihre Breite an die derzeit gewählte Beschriftung an. Lange Auswahltexte sind weiterhin per Tooltip lesbar, native Auswahlmenüs bleiben erhalten.
- Gemeinsame Filterkomponente für die Auswahl von Erweiterungstypen im Fahrzeug- und Erweiterungskauf.
- Regressionstests für die Auswahl fertiggestellter Erweiterungen, abhängige Filter und die dynamische Dropdown-Breite ergänzt.

## [3.4.2] – 2026-12-16

### Behoben (Verwaltungs-Dashboard)
- Personalzuweisung für GW TeSi und LKW Technik (Notstrom) mit den bekannten Anhängerkombinationen korrigiert.
- Alle Sollplätze von GW TeSi, LKW Technik (Notstrom) und MTW TeSi werden mit der Ausbildung Technik und Sicherheit geplant. Mindestquoten bleiben erhalten; unbekannte überlappende Anhängerquoten werden weiterhin blockiert.
- Regressionstests für Ausbildungsquoten, fehlendes Personal und die sichere Entfernung überschüssiger Besatzung ergänzt.

### Erweiterte Wachenansicht 1.2.1
- Gemeinsame Personalzuweisungsmodule mit derselben Korrektur neu generiert.

## [3.4.1] – 2026-12-14

- Einheitliches cpu99-Script-Icon für beide Dashboard-Editionen. Keine funktionalen Änderungen.

## [3.4.0] – 2026-12-01

### Neu (Verwaltungs-Dashboard)
- Erweiterungsbau mit Warenkorb: gewünschte Erweiterungen und Zielbestände für einzelne oder mehrere gefilterte Wachen zusammenstellen und mit Credits starten.
- Unterstützung mehrfach baubarer Erweiterungen (z. B. Zellen), einschließlich Berücksichtigung laufender Bauaufträge und der Sonderregelungen für Kleinwachen.
- Filter nach Leitstellenbereich, Gebäudetyp, Erweiterungstyp und Erweiterungsstatus; einklappbarer Warenkorb und Erweiterungsauswahl.
- Automatische Angebots-, Bestands- und Preisprüfung vor jedem Kauf; Creditreserve und serverseitige Bestätigung jedes Bauauftrags.

### Verbessert
- Ein gemeinsames Ereignisprotokoll für Verwaltungsaktionen einschließlich Personalzuweisung.
- Einheitliche Aktionsbuttons (Aktivieren grün, Deaktivieren und sonstige Massenaktionen rot), Filterbeschriftungen und Auswahlkästchen.
- Kompakte Kaufleisten und Live-Ergebnisanzeigen bei Erweiterungsbau, Fahrzeugbeschaffung und Wachenausbau.
- Gemeinsame Auswahl der Personalwerbedauer: 1–3 Tage oder automatische Werbung bei bestätigtem Premiumstatus (Standard bei Premium).
- Weniger wiederholte Katalog- und Bestandsberechnungen in den Kaufmodulen.

### Behoben
- Korrekte Aktualisierung des Erweiterungsbestands und Statistik-Caches ohne Veränderung der ursprünglichen API-Daten.
- Reine Filteränderungen bleiben bei erforderlicher Datenaktualisierung verfügbar; Schreibsperren bleiben bestehen.

### Grenzen
- Ausschließlich Credit-Käufe; keine Coins. Bauvoraussetzungen und nicht eindeutige Angebote werden berücksichtigt bzw. übersprungen.
- Bei unklarem Kaufzustand wird die Ausführung angehalten; keine automatischen Wiederholungskäufe.
- Die Statistik-Edition bleibt ohne schreibende Spiel-API-Module.

## [3.3.1] – 2026-12-01

Behoben
- Fehler bei der Fahrzeugbeschaffung bestimmter Fahrzeugkategorien behoben.
- Dynamische Unterstützung unterschiedlicher Fahrzeugmarkt-Tabs bei Credit-Käufen.
- Bestehende Sicherheits- und Kaufprüfungen bleiben unverändert.

## [3.3.0] – 2026-12-01

### Neu (Verwaltungs-Dashboard)
- Wachenausbau: gespeicherte Soll-Ausbaustufen je Wachenkategorie, individuelle Abweichungen sowie Einzel- und Massenkäufe mit Credits.
- Fahrzeugbeschaffung: mehrere speicherbare Warenkörbe je Kategorie, ein aktiver Warenkorb pro Kategorie und Kauf ausschließlich fehlender Fahrzeuge.
- Optionaler Nachkauf regulärer Ausbaustufen bei unterstützten Wachen mit eindeutig ermittelbarer Kapazität.
- Einzelupgrade von Kleinwachen mit dynamischem Live-Preis, Kaufbestätigung, Statusprüfung und Restzeitanzeige für laufende Umbauten.
- Voraussichtliche Restzeit in der zentralen Fortschrittsanzeige, zusätzlich auch bei Personalprüfung und Personalzuweisung.
- Einheitliche scrollbare Änderungs-, Kauf- und Zuweisungsprotokolle mit zehn gleichzeitig sichtbaren Einträgen.
- Anklickbare Fahrzeug-IDs im Zuweisungsprotokoll, die die Personalzuweisung in einem neuen Tab öffnen.

### Verbessert
- Einheitliche alphabetisch sortierte Leitstellenbereichsfilter und konsistente Bezeichnungen.
- Live-Aktualisierung bestätigter Ausbauten und Fahrzeugkäufe; Erhalt von Protokollzustand und Scrollposition.
- Unterstützung der spezialisierten Fahrzeugmarkt-Kaufpfade (z. B. THW-Fachgruppen).
- Kaufprüfung vor jeder Aktion anhand aktueller Credits, optionaler Reserve, freigegebenem Angebot und Preis; keine automatischen Wiederholungen bei unklarem Ergebnis.

### Grenzen
- Ausschließlich Credit-Käufe; keine Coins, keine automatischen Käufe funktionaler Erweiterungen und kein Massenupgrade von Kleinwachen.
- Automatischer regulärer Stellplatznachkauf ist auf einfache Feuerwehr-, Rettungs- und Polizeiwachen (normal/klein) ohne gekaufte Erweiterungen und erkennbare Sonderstellplätze beschränkt. Sonstige Stellplätze werden über den Live-Fahrzeugmarkt geprüft; nicht freigegebene Angebote bleiben unberührt.
- Upgrade-Status und Preise sind Momentaufnahmen. Nach Abschluss eines Kleinwachen-Umbaus Daten vollständig aktualisieren.
- Restzeiten bei Massenaktionen sind Schätzungen auf Basis der bisherigen Bearbeitungszeit.
- Die Statistik-Edition bleibt ohne schreibende Spiel-API-Module.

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