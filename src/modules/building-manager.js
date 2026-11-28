import { fmt, low, sleep } from '../core/utils.js';
import { readBuildingStatus } from '../core/api.js';
import { requestBuildingToggle, submitBuildingField } from '../core/api-writes.js';
import { verifyStatus } from './status-verification.js';

// Fachliche Gebäudeprüfung und bestätigte Änderungen, ohne DOM-Zugriffe.
export function createBuildingManager({ state, dataStore, statusState, actionManager, render, progress,
    scrollToTop = () => {}, readBuilding = readBuildingStatus, toggleBuilding = requestBuildingToggle,
    submitField = submitBuildingField, wait = sleep }) {
    function buildingTypeMatches() {
        const id = state.detail?.id;
        const q = low(state.search.trim());

        return state.data.stations.filter(s =>
                                          s.familyKey === id &&
                                          (state.buildingCenter === 'all' ||
                                           s.center === state.buildingCenter) &&
                                          (state.buildingStatus === 'all' ||
                                           (state.buildingStatus === 'active'
                                            ? s.enabled === true : s.enabled === false)) &&
                                          (state.buildingSize === 'all' ||
                                           (state.buildingSize === 'small' ? s.small : !s.small)) &&
                                          (!q || [s.name, s.id, s.type, s.org]
                                           .some(v => low(v).includes(q)))
                                         ).sort((a, b) => a.name.localeCompare(b.name, 'de', {
            numeric: true
        }));
    }

    async function changeBuildingStatus(id, field, target) {
        const local = state.data.byBuilding.get(String(id));

        if (!local) {
            throw Error(
                'Wache/Leitstelle nicht im Statistikmodell'
            );
        }

        if (
            field === 'generate_own_missions' &&
            local.typeId !== '7'
        ) {
            throw Error(
                'Eigener Einsatzbereich ist nur für ' +
                'Leitstellen verfügbar'
            );
        }

        const prop = field === 'enabled'
        ? 'enabled' : 'ownMissions';

        const before = await readBuilding(id);

        if (typeof before[field] !== 'boolean') {
            throw Error(`API-Feld ${field} fehlt`);
        }

        if (before[field] !== local[prop]) {
            dataStore.updateBuildingStatus(id, prop, before[field]);

            throw Error(
                'Status wurde extern geändert. ' +
                'Anzeige korrigiert; erneut prüfen.'
            );
        }

        if (before[field] === target) return;

        const name = field === 'enabled'
        ? 'building[active]'
        : 'building[generate_own_missions]';


        if (field === 'enabled') {
            await toggleBuilding(id);

        } else if (field === 'generate_own_missions') {
            // Nur der eigene Leitstellenbereich wird
            // über das Bearbeitungsformular geändert.
            await submitField(
                id, name, target, before[field]
            );

        } else {
            throw new Error(
                `Unbekannte Gebäudeeinstellung: ${field}`
    );
        }


        const confirmed = await verifyStatus(async () => {
            const current = await readBuilding(id);
            return current[field];
        }, target, wait);

        if (!confirmed) {
            statusState.needsReload = true;

            throw Error(
                'Schreibzugriff erfolgte, aber neuer ' +
                'Serverstatus nicht bestätigt. ' +
                'Bitte alle Daten neu laden.'
            );
        }

        dataStore.updateBuildingStatus(id, prop, target);
    }

    function beginBuildingBulk(target) {
        if (actionManager.isBlocked()) return;
        if (
            state.writing ||
            state.loading ||
            state.pending ||
            state.writeNeedsRefresh ||
            state.buildingBulkPending ||
            actionManager.singleBusy ||
            statusState.needsReload
        ) {
            return;
        }

        const ids = buildingTypeMatches()
        .filter(s =>
                typeof s.enabled === 'boolean' &&
                s.enabled !== target
               )
        .map(s => s.id);

        if (!ids.length) return;

        state.buildingBulkPending = {
            ids,
            target,
            description: state.detail.name
        };

        render();
        scrollToTop();
    }

    async function executeBuildingBulk() {
        const plan = state.buildingBulkPending;
        if (!plan) return;

        await actionManager.runBatch({
            items: plan.ids,
            onStart: () => { state.buildingBulkPending = null; },
            execute: async id => {
                const station = state.data.byBuilding.get(id);
                if (!station || station.enabled === plan.target) {
                    return { changed: false };
                }
                await changeBuildingStatus(id, 'enabled', plan.target);
                return { changed: true, message: `OK: ${station.name} (${id})` };
            },
            onProgress: ({ changed, skipped }) => progress(
                `Wachen: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
            ),
            onError: (error, id) => {
                state.writeLog.push(`FEHLER ${id ?? 'Ausführung'}: ${error.message}`);
                console.error('[LSS Gebäude-Massenaktion]', error);
            },
            onFinish: ({ changed, skipped, failed, aborted }) => {
                state.writeLog.push(`${failed ? 'Fehler' : aborted ? 'Abgebrochen' : 'Fertig'}: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen.`);
                progress(failed ? 'Fehler: Bitte Statistik vollständig neu laden' :
                    aborted ? `Abgebrochen: ${fmt(changed)} Wachen geändert` :
                    `Fertig: ${fmt(changed)} Wachen geändert`);
            }
        });
    }

    return { buildingTypeMatches, changeBuildingStatus, beginBuildingBulk, executeBuildingBulk };
}
