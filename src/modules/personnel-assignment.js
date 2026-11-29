// Rein lesender Soll-Ist-Vergleich. Keine Netzwerk- oder Schreibzugriffe.
import { verificationEntry } from './personnel-verification.js';
const integer = value => Number.isSafeInteger(value) && value >= 0;

export function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true ||
        meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
}

export function assignmentTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const meta = data.vehicleMeta[id];
        const bounds = personnelBounds(meta);
        return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds }] : [];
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
    return { ...row, target, status: v.assignedPersonnel < target ? 'under' :
        v.assignedPersonnel > target ? 'over' : 'equal' };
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

export function assignmentRows(data, prefs, { center = 'all', type = 'all', search = '', verificationCache = null } = {}) {
    const q = search.trim().toLocaleLowerCase('de');
    const rows = [];
    for (const v of data.compactVehicles) {
        if (type !== 'all' && String(v.typeId) !== String(type)) continue;
        const station = data.byBuilding.get(v.buildingId);
        if (center !== 'all' && station?.center !== center) continue;
        if (q && ![v.name, v.type, v.id, station?.name, station?.id].some(x =>
            String(x ?? '').toLocaleLowerCase('de').includes(q))) continue;
        const verified = verificationEntry(v, station, verificationCache);
        const effective = verified ? {...v, assignedPersonnel: verified.count} : v;
        let row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], prefs[v.typeId]);
        if (row) {
            row = {...row, apiCount: v.assignedPersonnel, verified};
            if (verified?.ambiguous && row.status !== 'ignored') row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : 'Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig';
            rows.push(row);
        }
    }
    return rows;
}
