import { fmt, esc } from '../../core/utils.js';
import { table, hrefB, personnelSelect } from '../tables.js';
import { assignmentTypes, assignmentFilterTypes, assignmentRows, assignmentTarget } from '../../modules/personnel-assignment.js';
import { loadVerificationCache, saveVerificationCache, verificationSignature, verificationPause, verifyBuilding } from '../../modules/personnel-verification.js';
import { loadAssignmentPreferences, saveAssignmentPreferences } from '../../core/storage.js';

const labels = { equal: 'Soll-Anzahl erfüllt', under: 'Unter Soll', over: 'Über Soll',
    ignored: 'Ignoriert', unknown: 'Daten unklar' };
const policies = [['strict','Nur Personal ohne Ausbildung'], ['prefer','Ohne Ausbildung bevorzugen'], ['any','Beliebiges Personal']];

export function createPersonnelAssignmentViews({ state, pageRows, render }) {
    let saved = loadAssignmentPreferences();
    let draft = structuredClone(saved);
    let cache = loadVerificationCache(), checking = false, cancelCheck = false;
    let checkMessage = '', checkErrors = [];
    let settingsOpen = false, center = 'all', type = 'all', status = 'needs', message = '';
    const busy = () => state.loading || state.writing;
    const readPref = id => draft.types[id] ?? {};
    const display = n => n == null ? '—' : fmt(n);
    const update = (id, patch) => { draft.types[id] = { ...readPref(id), ...patch }; };
    function settings(types) {
        return `<details id="lssstat-assignment-settings" class="personnel-defaults" ${settingsOpen ? 'open' : ''}>
            <summary>⚙ Soll-Besatzungen einstellen</summary>
            <div class="personnel-defaults-content">
            <p class="muted">Leer = API-Maximum. Individuelle Fahrzeuggrenzen werden berücksichtigt.
            Einstellungen gelten leitstellenübergreifend und ändern keine Personalbindungen.</p>
            <div class="personnel-defaults-table">${table([
                ['Fahrzeugtyp'], ['Ignorieren'], ['Mind. Besatzung', true], ['Max. Besatzung', true], ['Eigenes Soll']
            ], types.map(t => {
                const p = readPref(t.id);
                return `<tr><td>${esc(t.name)}</td><td><input type="checkbox" role="switch" class="assignment-switch"
                    aria-label="${esc(t.name)} ignorieren" data-assignment-ignore="${esc(t.id)}" ${p.ignored ? 'checked' : ''} ${busy() ? 'disabled' : ''}></td>
                    <td class="num">${fmt(t.min)}</td><td class="num">${fmt(t.max)}</td>
                    <td><input type="number" min="${t.min}" max="${t.max}" step="1" placeholder="${t.max}"
                    aria-label="Soll für ${esc(t.name)}" data-assignment-target="${esc(t.id)}" value="${esc(t.min === t.max ? t.max : p.target ?? '')}"
                    ${p.ignored || busy() || t.min === t.max ? 'disabled' : ''}></td></tr>`;
            }).join(''), ['34%','15%','17%','17%','17%'])}</div>
            <div class="toolbar" style="margin:12px 0"><label>Personal für Fahrzeuge ohne Ausbildungsanforderungen:
                ${personnelSelect('lssstat-assignment-policy', draft.policy, policies)}</label></div>
            <div class="personnel-defaults-footer"><button class="primary" id="lssstat-assignment-save" ${busy() ? 'disabled' : ''}>Einstellungen speichern</button>
            <span class="muted">Dauerhaft in Tampermonkey gespeichert</span></div>
            </div></details>`;
    }
    function personnelAssignmentView() {
        const d = state.data;
        const types = assignmentTypes(d);
        if (center !== 'all' && !d.centers.some(c => c.id === center)) center = 'all';
        const filterTypes = assignmentFilterTypes(d);
        if (type !== 'all' && !filterTypes.some(t => t.id === type)) type = 'all';
        const rows = assignmentRows(d, saved.types, {center, type, search: state.search, verificationCache: cache});
        const counts = Object.fromEntries(Object.keys(labels).map(k => [k,0]));
        const diagnostics = new Map();
        const checked = rows.filter(r => r.status !== 'ignored' && r.verified && !r.verified.ambiguous).length;
        const differences = rows.filter(r => r.status !== 'ignored' && r.verified && !r.verified.ambiguous && r.apiCount !== r.verified.count).length;
        for (const r of rows) {
            counts[r.status]++;
            if (r.status === 'unknown') {
                const key = `${r.v.type} (Typ ${r.v.typeId}): ${r.reason}`;
                diagnostics.set(key, (diagnostics.get(key) ?? 0) + 1);
            }
        }
        const diagnosticRows = [...diagnostics].sort((a,b) => b[1] - a[1]);
        const visible = r => status === 'all' || (status === 'needs' ? ['under','over','unknown'].includes(r.status) : r.status === status);
        const shown = rows.filter(visible);
        const { items, pageCtl } = pageRows(shown);
        const centers = d.centers.slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(c=>[c.id,c.name]);
        return `<h3>Personalzuweisung</h3><div class="notice">API-Werte dienen der Vorauswahl. Verifizierte Werte aus der Personalübersicht bzw. Fahrzeugzuweisungsseite haben 24 Stunden Vorrang, sofern die bekannten Daten unverändert sind. Ausbildungen und Anhängeranforderungen werden noch nicht geprüft. Keine Personalbindungen werden verändert.</div>
            ${settings(types)}${message ? `<div class="notice">${esc(message)}</div>` : ''}
            <div class="toolbar" style="margin:12px 0"><label>Leitstellenbereich: ${personnelSelect('lssstat-assignment-center',center,[['all','Alle Leitstellen'],...centers])}</label>
            <label>Fahrzeugtyp: ${personnelSelect('lssstat-assignment-type',type,[['all','Alle Fahrzeugtypen'],...filterTypes.map(t=>[t.id,t.name])])}</label>
            <label>Anzeigen: ${personnelSelect('lssstat-assignment-status',status,[['needs','Handlungsbedarf'],['all','Alle Fahrzeuge'],...Object.entries(labels)])}</label></div>
            <div class="toolbar" style="margin:12px 0">
                <button class="primary" id="lssstat-assignment-verify" ${busy() ? 'disabled' : ''}>Auffällige Fahrzeuge prüfen</button>
                <button id="lssstat-assignment-verify-all" ${busy() ? 'disabled' : ''}>Alle im Filter erneut prüfen</button>
                ${checking ? `<button id="lssstat-assignment-verify-stop" ${cancelCheck ? 'disabled' : ''}>Abbrechen</button>` : ''}
            </div>
            <div class="muted">Prüfung berücksichtigt Leitstelle, Fahrzeugtyp und Suche, nicht die Seiten-/Statusauswahl. Auffällige Fahrzeuge mit eindeutigem gültigem Prüfergebnis werden übersprungen. Gleichnamige Fahrzeuge werden bei Bedarf einzeln geprüft.</div>
            ${checkMessage ? `<div class="notice">${esc(checkMessage)}</div>` : ''}
            ${checkErrors.length ? `<details><summary>Prüfprotokoll (${checkErrors.length} letzte Fehler)</summary><pre>${esc(checkErrors.join('\n'))}</pre></details>` : ''}
            <div class="notice">Verifiziert: <b>${fmt(checked)}</b> · API-Abweichung/fehlender API-Wert: <b>${fmt(differences)}</b></div>
            <div class="notice">Fahrzeuge: <b>${fmt(rows.length)}</b> · ${Object.entries(labels).map(([k,label])=>`${label}: <b>${fmt(counts[k])}</b>`).join(' · ')}</div>
            ${diagnosticRows.length ? `<details ${status === 'unknown' ? 'open' : ''}><summary>Diagnose: ${fmt(counts.unknown)} Fahrzeuge mit unklaren Daten</summary>${table([['Fahrzeugtyp / Ursache'],['Anzahl',true]], diagnosticRows.map(([reason,n]) => `<tr><td>${esc(reason)}</td><td class="num">${fmt(n)}</td></tr>`).join(''))}</details>` : ''}
            ${table([['Fahrzeug'],['Fahrzeugtyp'],['Wache'],['Ist',true],['Soll',true],['Status']], items.map(r => `<tr>
                <td><a href="/vehicles/${encodeURIComponent(r.v.id)}" target="_blank" rel="noopener">${esc(r.v.name)}</a></td>
                <td>${esc(r.v.type)}</td><td>${r.station ? hrefB(r.station) : 'Unbekannt'}</td>
                <td class="num">${display(r.v.assignedPersonnel)}${r.verified && !r.verified.ambiguous ? `<div class="muted" title="${esc(new Date(r.verified.at).toLocaleString('de-DE'))}">Geprüft${r.verified.source === 'vehicle' ? ' (Fahrzeug)' : ''}${r.apiCount !== r.verified.count ? ` · API: ${display(r.apiCount)}` : ''}</div>` : r.verified?.ambiguous ? `<div class="muted">API: ${display(r.apiCount)}</div>` : '<div class="muted">API</div>'}</td><td class="num">${display(r.target)}</td>
                <td>${esc(labels[r.status])}${r.reason ? `<div class="muted">${esc(r.reason)}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">Keine passenden Fahrzeuge.</td></tr>')}
            ${pageCtl}`;
    }
    async function runVerification(force) {
        if (busy() || checking) return;
        const d = state.data;
        const candidates = assignmentRows(d, saved.types, {center, type, search: state.search, verificationCache: cache})
            .filter(r => r.status !== 'ignored' && r.station && (force || ((!r.verified || r.verified.ambiguous) && ['under','over','unknown'].includes(r.status))));
        const groups = new Map();
        for (const r of candidates) {
            if (!groups.has(r.v.buildingId)) groups.set(r.v.buildingId, []);
            groups.get(r.v.buildingId).push(r);
        }
        if (!groups.size) { checkMessage = 'Keine Fahrzeuge mit neuem Prüfbedarf im gewählten Filter.'; render(); return; }
        if (!window.confirm(`${fmt(candidates.length)} Fahrzeuge auf ${fmt(groups.size)} Wachen prüfen? Bis zu ${fmt(groups.size * 2 + candidates.length)} Leseanfragen inkl. ggf. Einzelprüfungen. Keine Änderungen im Spiel.`)) return;
        checking = true; cancelCheck = false; checkErrors = []; state.writing = true; state.stopWrite = false;
        let done = 0, resolved = 0, ambiguous = 0, failures = 0, lastError = '', lastRender = 0;
        const report = () => {
            checkMessage = `${done}/${groups.size} Wachen · ${resolved} Fahrzeuge verifiziert · ${ambiguous} nicht eindeutig · ${failures} Wachen fehlgeschlagen${lastError ? ' · Letzter Fehler: ' + lastError : ''}`;
        };
        try {
            report(); render();
            for (const [buildingId, rows] of groups) {
                if (cancelCheck || state.stopWrite || state.data !== d) break;
                for (const r of rows) delete cache[r.v.id];
                try {
                    const bindings = await verifyBuilding(rows[0].station, d.vehiclesByBuilding.get(buildingId) ?? [], {
                        vehicleIds: rows.map(r => r.v.id),
                        shouldStop: () => cancelCheck || state.stopWrite || state.data !== d
                    });
                    if (state.data !== d) break;
                    for (const r of rows) {
                        const original = d.vehicleById.get(r.v.id);
                        const result = bindings.get(r.v.id);
                        if (!original || !result) continue;
                        const {stopVerification, ...entry} = result;
                        cache[r.v.id] = {...entry, at: Date.now(), signature: verificationSignature(original, r.station)};
                        if (result.error) {
                            lastError = `Fahrzeug ${r.v.id}: ${result.error}`;
                            checkErrors.push(lastError);
                            if (checkErrors.length > 100) checkErrors.shift();
                        }
                        if (stopVerification) cancelCheck = true;
                        if (result.ambiguous) ambiguous++; else resolved++;
                    }
                } catch (e) {
                    failures++; lastError = `Wache ${buildingId}: ${e.message}`;
                    checkErrors.push(lastError);
                    if (checkErrors.length > 100) checkErrors.shift();
                    if (e.stopVerification) cancelCheck = true;
                }
                done++; report();
                if (Date.now() - lastRender > 1000) { lastRender = Date.now(); render(); }
                if (cancelCheck || state.stopWrite) break;
                await verificationPause();
            }
        } finally {
            try { saveVerificationCache(cache); } catch (e) { lastError = `Cache nicht gespeichert: ${e.message}`; }
            report(); checkMessage += done < groups.size ? ' · Abgebrochen' : ' · Fertig';
            checking = false; cancelCheck = false; state.writing = false; state.stopWrite = false; render();
        }
    }
    function bindPersonnelAssignment(c) {
        const $ = sel => c.querySelector(sel);
        $('#lssstat-assignment-verify')?.addEventListener('click', () => void runVerification(false));
        $('#lssstat-assignment-verify-all')?.addEventListener('click', () => void runVerification(true));
        $('#lssstat-assignment-verify-stop')?.addEventListener('click', e => { cancelCheck = true; e.currentTarget.disabled = true; });
        if (checking) for (const id of ['center','type','status']) { const el = $('#lssstat-assignment-' + id); if (el) el.disabled = true; }
        $('#lssstat-assignment-settings')?.addEventListener('toggle', e => {
            if (e.currentTarget.isConnected) settingsOpen = e.currentTarget.open;
        });
        c.querySelectorAll('[data-assignment-ignore]').forEach(el => el.onchange = () => {
            update(el.dataset.assignmentIgnore, { ignored: el.checked });
            const target = el.closest('tr').querySelector('[data-assignment-target]');
            target.disabled = el.checked || busy() || target.min === target.max;
        });
        c.querySelectorAll('[data-assignment-target]').forEach(el => el.oninput = () => {
            update(el.dataset.assignmentTarget, { target: el.validity.badInput ? 'invalid' : el.value });
        });
        const policy = $('#lssstat-assignment-policy');
        if (policy) { policy.disabled = busy(); policy.onchange = () => { draft.policy = policy.value; }; }
        $('#lssstat-assignment-save')?.addEventListener('click', () => {
            if (busy()) return;
            const types = assignmentTypes(state.data);
            const next = structuredClone(draft);
            for (const t of types) {
                const p = next.types[t.id];
                if (!p) continue;
                if (t.min === t.max) { p.target = null; continue; }
                const target = assignmentTarget(p.target, t);
                if (target === null && p.ignored) {
                    p.target = assignmentTarget(saved.types[t.id]?.target, t);
                    continue;
                }
                if (target === null) {
                    message = `${t.name}: Soll muss zwischen ${t.min} und ${t.max} liegen.`;
                    render(); return;
                }
                p.target = p.target == null || p.target === '' ? null : target;
            }
            try {
                saveAssignmentPreferences(next);
                saved = next; draft = structuredClone(next); message = 'Einstellungen gespeichert.';
            } catch (e) { message = `Speichern fehlgeschlagen: ${e.message}`; }
            state.page = 0; render();
        });
        $('#lssstat-assignment-center')?.addEventListener('change', e => { center = e.target.value; state.page = 0; render(); });
        $('#lssstat-assignment-type')?.addEventListener('change', e => { type = e.target.value; state.page = 0; render(); });
        $('#lssstat-assignment-status')?.addEventListener('change', e => { status = e.target.value; state.page = 0; render(); });
    }
    return { personnelAssignmentView, bindPersonnelAssignment };
}
