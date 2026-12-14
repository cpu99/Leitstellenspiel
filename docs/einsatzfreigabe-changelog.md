# LSS Einsatzfreigabe – Versionshistorie

## 1.1.1 – 2026-12-14

- Einheitliches cpu99-Script-Icon. Freigabelogik unverändert.

## 1.1.0 – 2026-12-14

- Dynamische Platzhalter in Rückmeldungen: `{wochentag}`, `{datum}`, `{wochentag+1}` und `{datum+1}` für heute bzw. morgen.
- Live-Vorschau der ausgewählten Rückmeldung und Hinweise in den Einstellungen.
- Auflösung anhand der lokalen Browserzeit einmalig beim Start; gespeicherte Vorlagen bleiben unverändert.
- Automatisierte Tests für Platzhalter, Monats- und Jahreswechsel, Schaltjahre und einheitliche Rückmeldungen pro Durchlauf.
- Freigabelogik und bestehende Begrenzungen unverändert.

## 1.0.0 – 2026-12-10

Erste öffentliche Version.

- Eigene, nicht grüne und noch nicht geteilte Einsätze nach durchschnittlichem Creditwert auswählen; Vorschau und Mindestcreditgrenze.
- Einstellbare Anzahl bis zur festen technischen Obergrenze von 40 Einsätzen pro manuell gestarteter Aktion; keine automatische Fortsetzung.
- Optionale Rückmeldungen mit bis zu zehn lokal gespeicherten Nachrichtenvorlagen; Übernahme bisheriger MissionShare-Einstellungen.
- Sequenzielle Requests mit 200 ms Mindestpause nach Aktionsrequests; Freigabebestätigung im DOM, HTTP-Prüfung bei Rückmeldungen und Abbruch bei unklarem Ergebnis ohne automatische Wiederholung.
- Kontrollierter Abbruch nach Abschluss des laufenden Einsatzes einschließlich Rückmeldung, sofern kein Fehler auftritt.
- Hell-/Dunkelmodus, einklappbare Einstellungen und Ereignisprotokoll, feste kompakte Fortschritts- und Aktionsleiste, Anzeige bei geschlossenem Fenster.
- Eigene automatisierte Tests, einheitliche Metadaten, Haftungsausschluss und MIT-Lizenz, stabile Update- und Download-URLs.

Die technische Obergrenze ist keine ausdrücklich bestätigte Betreiberfreigabe. Nur kleine Mengen während aktiver Spielteilnahme freigeben; keine massenhafte Freigabe durch wiederholte Durchläufe.
