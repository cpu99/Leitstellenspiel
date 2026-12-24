// Rein lesender Soll-Ist-Vergleich. Keine Netzwerk- oder Schreibzugriffe.
import { additionalTrainings, hasAdditionalTrainings } from './personnel-custom.js';
import { verificationEntry } from './personnel-verification.js';
const integer = value => Number.isSafeInteger(value) && value >= 0;

// Dashboard policy: all TeSi crew seats require the TeSi training.
export const tesiFullCrew = typeId => ['171','172','173'].includes(String(typeId));

export function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true ||
        meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
}

// A named training is relevant even if the API reports min:0 or all:false.
// Only a genuinely empty tree is safe to skip; malformed data stays visible.
export function emptyTrainingTree(tree) {
    if (tree == null) return true;
    if (typeof tree !== 'object' || Array.isArray(tree)) return false;
    return Object.values(tree).every(group => group && typeof group === 'object' && !Array.isArray(group) &&
        Object.keys(group).length === 0);
}
export function definitelyNoTraining(meta) {
    return !!meta && emptyTrainingTree(meta.staff?.training) && emptyTrainingTree(meta.schooling);
}

// Only units actually present at the station can cause a local exception.
// Unknown compatible tractor types still require fresh inspection at that
// station, but no longer disable the filter across the entire account.
// Do not assume a cached coupling is current; the planner checks live links.
export function localTrainingSkips(data) {
    const noTraining = new Set(Object.entries(data.vehicleMeta).filter(([id,m])=>!tesiFullCrew(id) && definitelyNoTraining(m)).map(([id])=>String(id)));
    const byStation = new Map();
    const fleet = data.compactVehicles;
    if (!Array.isArray(fleet)) return () => false;
    const couldMatter = type => {
        const m=data.vehicleMeta[type];
        return !m || ((m.isTrailer || m.isSwapBody || m.isRollOffContainer) && !noTraining.has(String(type)));
    };
    function inspect(v) {
        const m=data.vehicleMeta[v.typeId];
        if(!couldMatter(v.typeId))return;
        let risk = byStation.get(String(v.buildingId));
        if (!risk) { risk={unknown:false,types:new Set()}; byStation.set(String(v.buildingId),risk); }
        if (!m || !Array.isArray(m.tractiveVehicles) || !m.tractiveVehicles.length ||
            m.tractiveVehicles.some(id=>!/^\d+$/.test(String(id)))) risk.unknown=true;
        else for (const id of m.tractiveVehicles) risk.types.add(String(id));
    }
    // Der vorhandene Fahrzeugtypindex erspart den Durchlauf aller normalen
    // Fahrzeuge. Bei unvollständigem Index konservativ die gesamte Liste prüfen.
    const groups=data.vehicleByType instanceof Map?[...data.vehicleByType]:null;
    if(groups&&groups.every(([,items])=>Array.isArray(items))&&groups.reduce((n,[,items])=>n+items.length,0)===fleet.length){
        for(const [type,items] of groups)if(couldMatter(type))for(const v of items)inspect(v);
    }else for(const v of fleet)inspect(v);
    return v => {
        const risk = byStation.get(String(v.buildingId));
        return noTraining.has(String(v.typeId)) && !risk?.unknown && !risk?.types.has(String(v.typeId));
    };
}

export function assignmentTypes(data, skippable = localTrainingSkips(data)) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const meta = data.vehicleMeta[id];
        const bounds = personnelBounds(meta);
        return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds, globalSkip: vehicles.length > 0 && vehicles.every(skippable) }] : [];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

export function assignmentTarget(value, bounds) {
    if (bounds.min === bounds.max || value === '' || value == null) return bounds.max;
    const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    return integer(n) && n >= bounds.min && n <= bounds.max ? n : null;
}

export function assignmentRow(v, station, meta, pref = {}) {
    const min = meta?.staff?.min ?? meta?.minPersonnel;
    const max = meta?.staff?.max ?? meta?.maxPersonnel;
    if (meta?.isTrailer === true || meta?.isSwapBody === true || meta?.isRollOffContainer === true ||
        (min === 0 && max === 0)) return null;
    const row = { v, station, target: null, status: 'unknown' };
    const bounds = personnelBounds(meta);
    if (!bounds) return { ...row, reason: !meta ? 'Fahrzeugtypdaten fehlen' :
        `Besatzungsgrenzen unklar (Min: ${min ?? 'fehlt'}, Max: ${max ?? 'fehlt'})` };
    if (pref.ignored === true) return { ...row, status: 'ignored' };
    const desired = assignmentTarget(pref.target, bounds);
    const override = v.maxPersonnelOverride;
    const reasons = [];
    if (desired === null) reasons.push('Soll-Wert ungültig');
    if (!station) reasons.push('Wache fehlt');
    const missingCount = !integer(v.assignedPersonnel);
    if (missingCount) reasons.push('Personalzähler fehlt oder ungültig');
    if (override !== null && (!integer(override) || override < bounds.min || override === 0)) {
        reasons.push(`Fahrzeugmaximum ungültig (${override === -1 ? 'API-Wert ungültig' : override ?? 'fehlt'}; Min: ${bounds.min})`);
    }
    if (reasons.length) return { ...row, target: missingCount && reasons.length === 1 ? (override === null ? desired : Math.min(desired, override)) : null, reason: reasons.join(' · ') };
    // Der individuelle Override ist eine Kapazitätsgrenze; eigene Sollwerte gelten je Typ.
    const target = override === null ? desired : Math.min(desired, override);
    if(hasAdditionalTrainings(pref)) {
        try { additionalTrainings(pref.additionalTrainings,target); }
        catch(e) { return {...row,target,reason:e.message}; }
    }
    return { ...row, target, status: v.assignedPersonnel < target ? 'under' :
        v.assignedPersonnel > target ? 'over' : hasAdditionalTrainings(pref) ? 'qualification' : 'equal' };
}

// Filter enthält auch vorhandene Fahrzeuge mit unklaren Metadaten.
export function assignmentFilterTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const v = vehicles[0];
        const meta = data.vehicleMeta[id];
        if (!v || !assignmentRow(v, null, meta)) return [];
        return [{ id: String(id), name: meta?.caption ?? v.type ?? String(id) }];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

export function assignmentRows(data, prefs, { center = 'all', type = 'all', search = '', verificationCache = null, skipUntrained = false, trainingSkips = null } = {}) {
    const q = search.trim().toLocaleLowerCase('de');
    const rows = [];
    const skippable = skipUntrained ? trainingSkips ?? localTrainingSkips(data) : () => false;
    const indexed = type === 'all' ? null : data.vehicleByType?.get(String(type)) ?? data.vehicleByType?.get(Number(type));
    const now = Date.now();
    for (const v of indexed ?? data.compactVehicles) {
        if (type !== 'all' && String(v.typeId) !== String(type)) continue;
        const station = data.byBuilding.get(v.buildingId);
        if (center !== 'all' && station?.center !== center) continue;
        if (q && ![v.name, v.type, v.id, station?.name, station?.id].some(x =>
            String(x ?? '').toLocaleLowerCase('de').includes(q))) continue;
        const verified = verificationEntry(v, station, verificationCache, now);
        const effective = verified ? {...v, assignedPersonnel: verified.count} : v;
        const pref=prefs[v.typeId];
        const row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], skippable(v) && !hasAdditionalTrainings(pref) ? {ignored:true} : pref);
        if (row) {
            row.apiCount=v.assignedPersonnel; row.verified=verified;
            if (verified?.warning && row.status !== 'ignored') row.reason = verified.warning;
            if (verified?.ambiguous && row.status !== 'ignored') row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : 'Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig';
            rows.push(row);
        }
    }
    return rows;
}

// Im vollständigen Prüfmodus zählen auch scheinbar volle Fahrzeuge.
// Die manuelle Prüfung ignoriert den Schnellfilter und betrachtet die Quelle.
export function verificationCandidate(row, {force=false, planning=false}={}) {
    if (row.status==='ignored' || !row.station) return false;
    if (force) return true;
    if (!planning) return row.verified?.source!=='vehicle' || row.verified?.ambiguous===true;
    return ['under','over','unknown','qualification'].includes(row.status);
}
