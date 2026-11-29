import { readExtensionState } from '../core/api.js';
import { requestExtensionToggle } from '../core/api-writes.js';
import { fmt, sleep } from '../core/utils.js';

// Fachliche Planung und Serverbestätigung; keine HTML-Erzeugung.
export function createExtensionManager({ state, dataStore, actionManager, render, progress,
    readState = readExtensionState, toggle = requestExtensionToggle, wait = sleep,
    getToken = () => document.querySelector('meta[name="csrf-token"]')?.content }) {
    // ==========================================
    // SCHREIBAKTIONEN – SICHERHEIT
    // ==========================================

    function actionPlan(sites, target) {
        return sites
            .filter(s =>
                    s.available && s.enabled !== target
                   )
            .map(s => ({
            ...s,
            st: state.data.byBuilding.get(s.buildingId)
        }));
    }


    function beginWrite(sites, target, description) {
        if (actionManager.isBlocked()) return;
        if (
            state.loading ||
            state.writing ||
            state.writeNeedsRefresh ||
            state.pending
        ) {
            return;
        }

        // Erweiterungen ermitteln, deren Status
        // tatsächlich geändert werden muss.
        const candidates = actionPlan(sites, target);

        // Nur Erweiterungen mit eindeutigem Index
        // für die Schreibaktion freigeben.
        const ready = candidates.filter(
            s => Number.isInteger(s.metaIndex)
        );

        // Erweiterungen ohne eindeutige Zuordnung
        // von der Aktion ausschließen.
        const blocked = candidates.length - ready.length;

        state.pending = {
            ready,
            blocked,
            target,
            description
        };

        // Bestätigungsdialog anzeigen.
        render();
    }


    // ==========================================
    // EINZELNE ERWEITERUNG UMSCHALTEN
    // ==========================================






    async function postToggle(s, target) {
        const token = getToken();

        if (!token) {
            throw Error('CSRF-Token fehlt');
        }

        if (!Number.isInteger(s.metaIndex)) {
            throw Error('Erweiterungsindex nicht eindeutig');
        }

        // Vor der Änderung den aktuellen Zustand prüfen.
        const before = await readState(s);

        if (before.available !== true) {
            throw Error('Erweiterung ist noch im Bau');
        }

        if (before.enabled !== s.enabled) {
            throw Error(
                'Der gespeicherte Zustand ist veraltet. ' +
                'Bitte Daten aktualisieren.'
            );
        }

        if (before.enabled === target) {
            // Bereits im gewünschten Zustand:
            // Kein Umschalt-Aufruf erforderlich.
            dataStore.updateExtension(s, before);
            return false;
        }

        await toggle(s, token);

        // Nach der Änderung den tatsächlichen Status
        // aus der Einzelgebäude-API kontrollieren.
        let verified = false;

        for (let attempt = 0; attempt < 3; attempt++) {
            await wait(500);

            const current = await readState(s);

            if (
                current.available === true &&
                current.enabled === target
            ) {
                dataStore.updateExtension(s, current);
                verified = true;
                break;
            }
        }

        if (!verified) {
            throw Error(
                'Serverzustand konnte nicht bestätigt werden. ' +
                'Keine weiteren Änderungen durchführen.'
            );
        }

        return true;
    }



    // ==========================================
    // MASSENAKTIONEN
    // ==========================================


    async function executeWrites() {
        const p = state.pending;
        if (!p || !p.ready.length) return;

        await actionManager.runBatch({
            items: p.ready,
            label: p.target ? 'Erweiterungen aktivieren' : 'Erweiterungen deaktivieren',
            onStart: () => { state.pending = null; },
            execute: async s => {
                const changed = await postToggle(s, p.target);
                return { changed, message: `${changed ? 'OK' : 'ÜBERSPRUNGEN'}: ${s.st?.name || s.buildingId}` };
            },
            onProgress: ({ changed, skipped }) => progress(
                `Erweiterungen: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen`
            ),
            onError: (error, s) => {
                state.writeLog.push(`FEHLER ${s?.buildingId ?? 'Ausführung'}: ${error.message}`);
            },
            onFinish: ({ changed, skipped, failed, aborted }) => {
                state.pending = null;
                state.writeLog.push(`Beendet: ${fmt(changed)} geändert, ${fmt(skipped)} übersprungen.`);
                progress(failed ? 'Fehler: Daten bitte vollständig aktualisieren' :
                    aborted ? `Abgebrochen: ${fmt(changed)} Erweiterungen geändert` :
                    `Fertig: ${fmt(changed)} Erweiterungen geändert`);
            }
        });
    }

    return { actionPlan, beginWrite, postToggle, executeWrites };
}
