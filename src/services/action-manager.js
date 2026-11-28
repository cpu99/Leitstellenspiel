import { ACTION_DELAY_MS } from '../core/config.js';
import { sleep } from '../core/utils.js';

// Fachliche Bestätigung und Serverprüfung erfolgen in den übergebenen Aktionen.
// Der Manager führt niemals selbst einen Netzwerkzugriff aus.
export function createActionManager({ state, render, needsReload = () => false, wait = sleep }) {
    let singleBusy = false;
    const isBlocked = () => singleBusy || state.loading || state.writing ||
        state.writeNeedsRefresh || needsReload();

    function stop() {
        if (!state.writing) return false;
        state.stopWrite = true;
        return true;
    }

    async function runBatch({ items, onStart, execute, onProgress, onError, onFinish }) {
        if (isBlocked() || !items?.length) return null;
        const result = { changed: 0, skipped: 0, failed: false, aborted: false };
        state.writing = true;
        state.stopWrite = false;
        state.writeLog = [];
        let current;
        try {
            onStart?.();
            render();
            for (const item of items) {
                if (state.stopWrite) break;
                current = item;
                const outcome = await execute(item, () => state.stopWrite);
                // null bedeutet: vor dem Schreibzugriff abgebrochen.
                if (outcome === null && state.stopWrite) break;
                if (typeof outcome?.changed !== 'boolean') {
                    throw Error('Aktion lieferte keinen bestätigten Zustand');
                }
                if (outcome.changed) result.changed++;
                else result.skipped++;
                if (outcome.message) state.writeLog.push(outcome.message);
                onProgress?.(result);
                render();
                // Auch nach der letzten bestätigten Aktion bleibt die Sperre
                // bis zum Ende der Mindestpause bestehen.
                await wait(ACTION_DELAY_MS);
            }
        } catch (error) {
            result.failed = true;
            state.stopWrite = true;
            state.writeNeedsRefresh = true;
            // Auch bei einem Fehler in einem UI-Callback keinen weiteren Zugriff.
            if (onError) onError(error, current);
            else state.writeLog.push(`FEHLER: ${error.message}`);
        } finally {
            result.aborted = state.stopWrite && !result.failed;
            state.writing = false;
            onFinish?.(result);
            render();
        }
        return result;
    }

    async function runSingle({ onStart, execute, onSuccess, onError }) {
        if (isBlocked()) return null;
        singleBusy = true;
        let attempted = false;
        try {
            onStart?.();
            render();
            attempted = true;
            await execute();
            onSuccess?.();
            return true;
        } catch (error) {
            // Ein unklarer Zustand nach einem Schreibversuch erfordert Neuladen.
            state.writeNeedsRefresh = true;
            onError?.(error);
            return false;
        } finally {
            try {
                if (attempted) await wait(ACTION_DELAY_MS);
            } finally {
                singleBusy = false;
                render();
            }
        }
    }

    return { get singleBusy() { return singleBusy; }, isBlocked, stop, runBatch, runSingle };
}
