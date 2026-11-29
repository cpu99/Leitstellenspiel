import { PERSONNEL_FALLBACK } from '../core/config.js';
import { fmt, low, sleep } from '../core/utils.js';
import { effectiveBuildingType, effectiveBuildingName } from '../core/building-data.js';
import { personnelServerBuilding } from '../core/api.js';
import { personnelWriteTarget, personnelWritePhase, requestPersonnelAuto } from '../core/api-writes.js';

const PERSONNEL_BUILDING_TYPES = new Set([
    0,  // Feuerwache
    2,  // Rettungswache
    5,  // Rettungshubschrauber-Station
    6,  // Polizeiwache
    9,  // THW-Ortsverband
    11, // Bereitschaftspolizei
    12, // Schnelleinsatzgruppe
    13, // Polizeihubschrauberstation
    15, // Wasserrettung
    17, // Polizei-Sondereinheiten
    18, // Feuerwache (Kleinwache)
    19, // Polizeiwache (Kleinwache)
    20, // Rettungswache (Kleinwache)
    21, // Rettungshundestaffel
    24, // Reiterstaffel
    25, // Bergrettungswache
    26, // Seenotrettungswache
    28, // Hubschrauberstation (Seenotrettung)
    29  // Autobahnpolizei
]);

export function supportsPersonnel(building) {
    return PERSONNEL_BUILDING_TYPES.has(
        Number(building.typeId ?? building.building_type)
    );
}

export function createPersonnelManager({ state, dataStore, actionManager, render, progress, scrollToTop = () => {},
    readBuilding = personnelServerBuilding, writeTarget = personnelWriteTarget,
    writePhase = personnelWritePhase, writeAuto = requestPersonnelAuto, wait = sleep }) {
    function personnelDefault(typeId) {
        const value = Number(
            state.personnelDefaults[String(typeId)]
        );

        return Number.isSafeInteger(value) && value > 0
            ? value
        : PERSONNEL_FALLBACK;
    }


    // Anzeigename unter Berücksichtigung von Kleinwachen.


    function personnelDesiredTarget(station) {
        return state.personnelTarget ??
            personnelDefault(
            effectiveBuildingType(station)
        );
    }


    function personnelTargetInputValue() {
        if (state.personnelTarget !== null) {
            return state.personnelTarget;
        }

        if (state.personnelType !== 'all') {
            return personnelDefault(state.personnelType);
        }

        return '';
    }


    function personnelAvailableTypes() {
        return [
            ...new Map(
                state.data.stations
                .filter(s => supportsPersonnel(s))
                .map(s => [
                    effectiveBuildingType(s),
                    effectiveBuildingName(s)
                ])
            ).entries()
        ].sort((a, b) =>
               a[1].localeCompare(b[1], 'de')
              );
    }


    function personnelRows() {
        const q = low(state.search.trim());

        return state.data.stations
            .filter(s => {
            // Nur Gebäudetypen mit Personalverwaltung
            if (!supportsPersonnel(s)) return false;

            if (
                state.personnelCenter !== 'all' &&
                s.center !== state.personnelCenter
            ) return false;

            if (
                state.personnelType !== 'all' &&
                effectiveBuildingType(s) !== state.personnelType
            ) return false;

            const target = personnelDesiredTarget(s);

            if (state.personnelFilter === 'different' &&
                s.personalTarget === target) return false;

            if (state.personnelFilter === 'missing' &&
                Number(s.personalTarget) > 0) return false;

            if (state.personnelFilter === 'under' &&
                !(Number.isFinite(s.personalTarget) &&
                  s.personalTarget > s.personal)) return false;

            if (state.personnelFilter === 'noauto' &&
                s.hiringAutomatic !== false) return false;

            return !q || [
                s.name, effectiveBuildingName(s), s.org, s.id
            ].some(x => low(x).includes(q));
        })
            .sort((a, b) =>
                  a.name.localeCompare(b.name, 'de', {
            numeric: true
        })
                 );
    }

    function personnelPremium() {
        // Tampermonkey kann ein isoliertes window bereitstellen.
        if (typeof unsafeWindow !== 'undefined' &&
            typeof unsafeWindow.user_premium === 'boolean') {
            return unsafeWindow.user_premium;
        }

        if (typeof window.user_premium === 'boolean') {
            return window.user_premium;
        }

        return null; // Unbekannt, nicht automatisch "kein Premium"
    }


    function personnelPrepare(action, ids) {
        if (actionManager.isBlocked()) return;
        if (
            state.writing ||
            state.loading ||
            state.pending ||
            state.personnelPending ||
            state.writeNeedsRefresh
        ) return;

        if (!['target', 'auto', 'phase'].includes(action)) {
            return;
        }

        if (
            action === 'auto' &&
            personnelPremium() !== true
        ) {
            state.personnelMessage =
                'Premiumstatus nicht bestätigt.';
            render();
            return;
        }

        const target = state.personnelTarget;
        const phase = Number(state.personnelPhase);

        if (
            action === 'target' &&
            target !== null &&
            (!Number.isSafeInteger(target) || target <= 0)
        ) {
            state.personnelMessage =
                'Bitte ein gültiges Personalziel eingeben.';
            render();
            return;
        }

        if (
            action === 'phase' &&
            ![1, 2, 3].includes(phase)
        ) {
            state.personnelMessage =
                'Bitte eine Werbedauer von 1 bis 3 Tagen wählen.';
            render();
            return;
        }

        const allowed = new Set(
            personnelRows().map(s => s.id)
        );

        const selected = [...new Set(ids)]
        .filter(id => allowed.has(id))
        .filter(id => {
            const s = state.data.byBuilding.get(id);

            if (!s || !supportsPersonnel(s)) {
                return false;
            }

            if (action === 'target') {
                return s.personalTarget !== personnelDesiredTarget(s);
            }

            if (action === 'auto') {
                return s.hiringAutomatic === false &&
                    Number(s.personalTarget) > 0;
            }

            // Eine laufende oder automatische
            // Personalwerbung nicht überschreiben.
            return s.hiringAutomatic === false &&
                s.hiringPhase === 0;
        });

        if (!selected.length) return;

        state.personnelPending = {
            action,
            ids: selected,

            value: action === 'phase'
            ? phase
            : null,

            targets: action === 'target'
            ? Object.fromEntries(
                selected.map(id => [
                    id,
                    personnelDesiredTarget(
                        state.data.byBuilding.get(id)
                    )
                ])
            )
            : null
        };

        render();
        scrollToTop();
    }


    async function personnelWriteAuto(id) {
        if (personnelPremium() !== true) {
            throw Error('Premiumstatus nicht bestätigt');
        }

        await writeAuto(id);


    }


    async function personnelConfirm() {
        if (actionManager.isBlocked()) return;
        const plan = state.personnelPending;

        if (
            !plan ||
            state.writing ||
            state.loading ||
            !['target', 'auto', 'phase'].includes(plan.action)
        ) return;

        if (
            plan.action === 'auto' &&
            personnelPremium() !== true
        ) {
            state.personnelPending = null;
            state.personnelMessage =
                'Premiumstatus nicht bestätigt.';
            render();
            return;
        }

        if (
            plan.action === 'phase' &&
            ![1, 2, 3].includes(plan.value)
        ) {
            state.personnelPending = null;
            state.personnelMessage =
                'Ungültige Werbedauer.';
            render();
            return;
        }

        await actionManager.runBatch({
            items: plan.ids,
            label: ({ target: 'Personalziele anpassen', auto: 'Personalwerbung starten', phase: 'Werbephasen ändern' })[plan.action],
            onStart: () => {
                state.personnelPending = null;
                state.personnelMessage = '';
            },
            execute: async id => {
                const local =
                      state.data.byBuilding.get(String(id));

                if (!local) {
                    throw new Error('Wache nicht gefunden');
                }

                if (!supportsPersonnel(local)) {
                    throw new Error(
                        'Dieser Gebäudetyp unterstützt keine ' +
                        'Personalverwaltung. Aktion abgebrochen.'
                    );
                }

                // Vor jedem Schreibzugriff den tatsächlichen
                // Serverzustand kontrollieren.
                const server = await readBuilding(id);

                let skip = false;

                if (plan.action === 'target') {
                    const current = server.personal_count_target;
                    const target = plan.targets?.[id];

                    if (!Number.isSafeInteger(target) || target <= 0) {
                        throw new Error(
                            'Ungültiges Personalziel für diese Wache'
                        );
                    }

                    if (
                        current == null ||
                        !Number.isFinite(Number(current))
                    ) {
                        throw new Error(
                            'Personalziel nicht auslesbar'
                        );
                    }

                    if (Number(current) === target) {
                        skip = true;
                    } else {
                        await writeTarget(
                            id,
                            target
                        );
                    }

                } else if (plan.action === 'auto') {
                    if (
                        typeof server.hiring_automatic !== 'boolean'
                    ) {
                        throw new Error(
                            'Werbeautomatik nicht auslesbar'
                        );
                    }

                    if (server.hiring_automatic === true) {
                        skip = true;
                    } else {
                        if (
                            !(Number(server.personal_count_target) > 0)
                        ) {
                            throw new Error(
                                'Kein Personalziel konfiguriert'
                            );
                        }

                        await personnelWriteAuto(id);
                    }

                } else if (plan.action === 'phase') {
                    const current = Number(server.hiring_phase);

                    if (
                        server.hiring_phase == null ||
                        !Number.isInteger(current) ||
                        ![0, 1, 2, 3].includes(current) ||
                        typeof server.hiring_automatic !== 'boolean'
                    ) {
                        throw new Error(
                            'Werbezustand nicht eindeutig auslesbar'
                        );
                    }

                    if (
                        server.hiring_automatic === true ||
                        current !== 0
                    ) {
                        // Automatische oder laufende manuelle
                        // Werbung nicht überschreiben.
                        skip = true;
                    } else {
                        await writePhase(
                            id,
                            plan.value
                        );
                    }
                }

                // Serverzustand erneut prüfen.
                // Auch bei übersprungenen Datensätzen wird
                // das lokale Modell aktualisiert.
                let verified = false;
                let confirmed = null;

                for (let attempt = 0; attempt < 5; attempt++) {
                    if (!skip) await wait(450);

                    const check =
                          await readBuilding(id);

                    let matches = false;

                    if (plan.action === 'target') {
                        matches =
                            Number(check.personal_count_target) ===
                            plan.targets[id];

                    } else if (plan.action === 'auto') {
                        matches =
                            check.hiring_automatic === true;

                    } else {
                        // Falls inzwischen eine andere Werbung
                        // läuft, ist ein übersprungener Datensatz
                        // ebenfalls ein gültiger Zustand.
                        matches = skip ||
                            (
                            check.hiring_automatic === false &&
                            Number(check.hiring_phase) ===
                            plan.value
                        );
                    }

                    if (matches) {
                        verified = true;
                        confirmed = check;
                        break;
                    }

                    if (skip) break;
                }

                if (!verified) {
                    throw new Error(
                        'Server hat den Zielzustand ' +
                        'nicht bestätigt'
                    );
                }

                dataStore.updatePersonnel(id, confirmed);

                return { changed: !skip, message: `${skip ? 'ÜBERSPRUNGEN' : 'OK'}: ${local.name} (${id})` };
            },
            onProgress: ({ changed, skipped }) => progress(
                `Personal: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
            ),
            onError: (error, id) => {
                state.writeLog.push(`FEHLER ${id ?? 'Ausführung'}: ${error.message}`);
                console.error('[LSS Personalverwaltung]', error);
            },
            onFinish: ({ changed, skipped, failed, aborted }) => {
                state.personnelMessage = failed
                    ? 'Aktion bei einem Fehler angehalten. Bitte Daten vollständig neu laden.'
                    : aborted
                    ? `${fmt(changed)} Änderungen durchgeführt; Aktion abgebrochen.`
                    : `${fmt(changed)} erfolgreich geändert, ${fmt(skipped)} übersprungen.`;
            }
        });
    }


    return { supportsPersonnel, personnelDefault, personnelDesiredTarget, personnelTargetInputValue,
        personnelAvailableTypes, personnelRows, personnelPremium, personnelPrepare, personnelConfirm };
}
