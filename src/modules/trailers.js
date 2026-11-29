// Schnittstellenhinweis: NilsPe / Leitstelle Assign Trailer (MIT).
import { ORGS } from '../core/config.js';
import { fmt, low } from '../core/utils.js';
import { towId, trailerAssignment } from '../core/vehicle-data.js';
import { trailerLiveStation } from '../core/api.js';
import { trailerWrite } from '../core/api-writes.js';

export { trailerStatus } from '../core/vehicle-data.js';
export function isManagedTrailer(meta) {
    // isTrailer umfasst laut LSSM auch Abrollbehälter.
    // Nur den offiziellen Typnamen verwenden, niemals den eigenen Fahrzeugnamen.
    return meta?.isTrailer === true && typeof meta.caption === 'string' &&
        !meta.isSwapBody && !meta.isRollOffContainer &&
        !/^(?:AB(?:\b|[-_])|Abrollbehälter)/i.test(meta.caption.trim());
}

export function trailerCatalog(d) {
    const groups = new Map();
    const byId = d.vehicleById;
    const byStation = d.vehiclesByBuilding;
    const occupied = new Map();
    const uncertain = new Set();
    const presentTypes = new Map();
    for (const v of d.compactVehicles) {
        presentTypes.set(v.typeId, v.type);
        const meta = d.vehicleMeta[v.typeId];
        if (!meta || (meta.isTrailer === true && v.assignment.random === null)) {
            uncertain.add(v.buildingId);
        }
        // Auch ausgeschlossene Anhänger/AB und nicht konfigurierte Typen reservieren.
        if (v.assignment.tow && v.assignment.random !== true) {
            if (!occupied.has(v.assignment.tow)) occupied.set(v.assignment.tow, []);
            occupied.get(v.assignment.tow).push(v.id);
        }
    }
    for (const v of d.compactVehicles) {
        const meta = d.vehicleMeta[v.typeId];
        if (!isManagedTrailer(meta)) continue;
        const station = d.byBuilding.get(v.buildingId);
        const org = station?.org || 'Weitere';
        const key = `${org}:${v.typeId}`;
        if (!groups.has(key)) {
            const compatible = Array.isArray(meta.tractiveVehicles)
            ? [...new Set(meta.tractiveVehicles.map(String))] : [];
            groups.set(key, {
                key, org, type: v.type, typeId: v.typeId, count: 0,
                compatible, options: compatible.filter(id => presentTypes.has(id) &&
                                                       d.vehicleMeta[id] && d.vehicleMeta[id].isTrailer !== true)
                .map(id => [id, presentTypes.get(id)])
                .sort((a,b) => a[1].localeCompare(b[1], 'de')),
                vehicles: []
            });
        }
        const group = groups.get(key);
        group.count++;
        group.vehicles.push(v);
    }
    const sortedGroups = [...groups.values()].sort((a,b) =>
                                                   ORGS.indexOf(a.org) - ORGS.indexOf(b.org) || a.type.localeCompare(b.type, 'de'));
    return { groups: sortedGroups, byId, byStation, occupied, uncertain };
}

export function trailerPreference(group, prefs) {
    const value = String(prefs[group.key] ?? 'off');
    return ['off','any','random'].includes(value) || group.compatible.includes(value)
        ? value : 'off';
}

export function trailerAnalysis(d, prefs) {
    const catalog = trailerCatalog(d);
    const rows = [];
    const candidatePool = new Map();
    const assigned = new Map();
    const waiting = [];
    // Reserviere alle vorhandenen festen Bindungen; kein Umhängen fremder Anhänger.
    for (const group of catalog.groups) {
        const pref = trailerPreference(group, prefs);
        for (const v of group.vehicles) {
            const station = d.byBuilding.get(v.buildingId);
            const current = catalog.byId.get(v.assignment.tow);
            const row = { v, group, station, current, pref, status: 'off', proposal: null };
            rows.push(row);
            if (pref === 'off') continue;
            if (!station || !group.compatible.length || catalog.uncertain.has(v.buildingId) ||
                v.assignment.random === null) { row.status = 'unknown'; continue; }
            if (pref === 'random') {
                row.status = v.assignment.random ? 'correct' : v.assignment.tow ? 'wrong' : 'missing';
                if (row.status !== 'correct') row.proposal = { random: true, tow: null };
                continue;
            }
            const allowed = pref === 'any' ? group.compatible : [pref];
            const validCurrent = !v.assignment.random && current &&
                  current.buildingId === v.buildingId && allowed.includes(current.typeId) &&
                  d.vehicleMeta[current.typeId]?.isTrailer !== true;
            const users = catalog.occupied.get(v.assignment.tow) || [];
            if (validCurrent && users.length === 1) { row.status = 'correct'; continue; }
            if (validCurrent && users.length > 1) row.status = 'duplicate';
            else if (v.assignment.random) row.status = 'random';
            else if (!v.assignment.tow) row.status = 'missing';
            else row.status = 'wrong';
            row.allowed = allowed;
            waiting.push(row);
        }
    }
    // Bei Doppelbelegung einen passenden Besitzer behalten, sofern kein ausgeschlossener
    // oder nicht konfigurierter Anhänger das Fahrzeug bereits beansprucht.
    const rowById = new Map(rows.map(r => [r.v.id, r]));
    const retained = new Set();
    for (const row of waiting) {
        if (row.status !== 'duplicate') continue;
        const users = catalog.occupied.get(row.current.id) || [];
        if (users.some(id => !rowById.has(id) || rowById.get(id).pref === 'off' ||
                       rowById.get(id).status === 'unknown')) continue;
        if (!retained.has(row.current.id)) {
            retained.add(row.current.id);
            row.keep = true; // bleibt als Konflikt sichtbar, keine Änderung an diesem Anhänger
        }
    }
    // Index freier Zugfahrzeuge pro Wache und Typ: keine globale Suche pro Anhänger.
    for (const v of d.compactVehicles) {
        const meta = d.vehicleMeta[v.typeId];
        if (!meta || meta.isTrailer === true || catalog.occupied.has(v.id)) continue;
        const key = `${v.buildingId}:${v.typeId}`;
        if (!candidatePool.has(key)) candidatePool.set(key, []);
        candidatePool.get(key).push(v.id);
    }
    const requests = waiting.filter(r => !r.keep).map(row => ({ row,
                                                               candidates: row.allowed.flatMap(type => candidatePool.get(`${row.v.buildingId}:${type}`) || [])
                                                              }));
    requests.sort((a,b) => a.candidates.length - b.candidates.length ||
                  a.row.v.id.localeCompare(b.row.v.id, 'de', {numeric:true}));
    // Augmentierende Pfade: möglichst viele freie 1:1-Zuweisungen finden.
    function match(request, seen) {
        for (const id of request.candidates) {
            if (seen.has(id)) continue;
            seen.add(id);
            const previous = assigned.get(id);
            if (!previous || match(previous, seen)) {
                assigned.set(id, request);
                return true;
            }
        }
        return false;
    }
    for (const request of requests) match(request, new Set());
    for (const [tow, request] of assigned) request.row.proposal = { random:false, tow };
    for (const {row} of requests) if (!row.proposal) row.noTow = true;
    return { ...catalog, rows };
}

function sameTrailerAssignment(a,b) { return a.random === b.random && a.tow === b.tow; }

export function trailerPreflight(plan, live, meta, expectedStation) {
    const map = new Map(live.map(v=>[String(v.id),v]));
    if (map.size !== expectedStation.length || expectedStation.some(v=>!map.has(v.id)))
        throw Error('Fahrzeugbestand der Wache hat sich geändert');
    for (const local of expectedStation) {
        const remote = map.get(local.id);
        if (String(remote.vehicle_type)!==local.typeId || !sameTrailerAssignment(trailerAssignment(remote),local.assignment))
            throw Error('Fahrzeugtyp oder Zuweisung wurde extern geändert');
        const m = meta[local.typeId];
        if (!m || (m.isTrailer===true && local.assignment.random===null)) throw Error('Unvollständige Anhängerdaten');
    }
    const current = map.get(plan.id);
    if (!current || String(current.vehicle_type)!==plan.typeId || !isManagedTrailer(meta[plan.typeId]) ||
        !sameTrailerAssignment(trailerAssignment(current),plan.before)) throw Error('Anhängerzustand hat sich geändert');
    if (plan.target.random) return;
    const target = map.get(plan.target.tow);
    if (!target || !plan.allowed.includes(String(target.vehicle_type)) ||
        !meta[String(target.vehicle_type)] || meta[String(target.vehicle_type)].isTrailer===true ||
        !meta[plan.typeId].tractiveVehicles.map(String).includes(String(target.vehicle_type))) throw Error('Zugfahrzeug nicht mehr kompatibel');
    if (live.some(v=>String(v.id)!==plan.id && towId(v.tractive_vehicle_id)===plan.target.tow && v.tractive_random!==true))
        throw Error('Zugfahrzeug inzwischen belegt');
}



export function createTrailerManager({ state, trailerUI, statusState, actionManager, dataStore, render, progress, scrollToTop = () => {},
    readStation = trailerLiveStation, writeAssignment = trailerWrite }) {
    // Die Vorschläge hängen vom Bestand und den gespeicherten Regeln ab,
    // nicht von Suche, Filter oder der sichtbaren Seite.
    const cache = new WeakMap();
    const analyze = d => {
        if (d !== dataStore.data || !Number.isSafeInteger(dataStore.revision)) {
            return trailerAnalysis(d, trailerUI.prefs);
        }
        const prefsKey = JSON.stringify(trailerUI.prefs);
        let cached = cache.get(d);
        if (!cached || cached.revision !== dataStore.revision || cached.prefsKey !== prefsKey) {
            cached = { revision: dataStore.revision, prefsKey, result: trailerAnalysis(d, trailerUI.prefs) };
            cache.set(d, cached);
        }
        return cached.result;
    };
    function trailerFiltered(analysis) {
        const q = low(state.search.trim());
        return analysis.rows.filter(r =>
                                    (trailerUI.center === 'all' || r.station?.center === trailerUI.center) &&
                                    (trailerUI.type === 'all' || r.group.key === trailerUI.type) &&
                                    (trailerUI.status === 'all' || (trailerUI.status === 'noTow' ? r.noTow : r.status === trailerUI.status)) &&
                                    (!q || [r.v.name,r.v.id,r.group.type,r.station?.name,r.current?.name,r.group.org]
                                     .some(x => low(x).includes(q)))
                                   ).sort((a,b) => (a.station?.name || '').localeCompare(b.station?.name || '', 'de', {numeric:true}) ||
                                          a.v.name.localeCompare(b.v.name, 'de', {numeric:true}));
    }

    function trailerBlocked() {
        return state.loading || state.writing || state.writeNeedsRefresh || actionManager.singleBusy || statusState.needsReload ||
            Boolean(state.pending || state.personnelPending || state.buildingBulkPending);
    }

    function trailerPrepare(id = null) {
        if (trailerBlocked() || trailerUI.pending) return;
        const analysis = analyze(state.data);
        const rows = trailerFiltered(analysis).filter(r => r.proposal && (id === null || r.v.id === id));
        if (!rows.length) return;
        trailerUI.pending = rows.map(r => ({
            id:r.v.id, name:r.v.name, typeId:r.v.typeId, buildingId:r.v.buildingId,
            stationName:r.station.name, before:{...r.v.assignment}, target:{...r.proposal},
            targetName:r.proposal.random?'Zufällig':analysis.byId.get(r.proposal.tow)?.name || r.proposal.tow,
            allowed:r.allowed || r.group.compatible
        }));
        render();
        scrollToTop();
    }


    async function trailerConfirm() {
        const plan = trailerUI.pending;
        if (!plan?.length || trailerBlocked()) return;
        let catalog;
        await actionManager.runBatch({
            items: plan,
            label: 'Anhängerzuweisungen ändern',
            onStart: () => {
                trailerUI.pending = null;
                trailerUI.message = '';
                catalog = trailerCatalog(state.data);
            },
            execute: async (p, isStopped) => {
                const live = await readStation(p.buildingId);
                trailerPreflight(p, live, state.data.vehicleMeta, catalog.byStation.get(p.buildingId) || []);
                if (isStopped()) return null;
                dataStore.updateTrailerAssignment(p.id, await writeAssignment(p));
                return { changed: true, message: `OK: ${p.name} (${p.id}) → ${p.targetName}` };
            },
            onProgress: ({ changed }) => progress(`Anhänger: ${fmt(changed)} / ${fmt(plan.length)} bestätigt`),
            onError: error => {
                state.writeLog.push(`FEHLER: ${error.message}`);
                console.error('[LSS Anhänger]', error);
            },
            onFinish: ({ changed, failed, aborted }) => {
                trailerUI.message = `${fmt(changed)} / ${fmt(plan.length)} bestätigt. ` +
                    (failed ? 'Fehler – bitte Daten vollständig neu laden.' : aborted ? 'Abgebrochen.' : 'Fertig.');
                progress(trailerUI.message);
            }
        });
    }

    return { trailerAnalysis: analyze, trailerFiltered, trailerBlocked, trailerPrepare, trailerConfirm };
}
