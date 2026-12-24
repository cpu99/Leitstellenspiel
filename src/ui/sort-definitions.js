// Table schemas: each entry defines sortable header labels and raw sort values.
// Header labels not present in the schema stay non-interactive.
import { effectiveBuildingName } from '../core/building-data.js';
import { displayStatus, extStatus } from '../modules/statistics.js';
import { sortRows, nextSort } from '../core/sorting.js';
import { trailerStatus } from '../core/vehicle-data.js';

const name = r => r.name;
const type = r => effectiveBuildingName(r);
const flag = v => typeof v === 'boolean' ? (v ? 0 : 1) : null;
const hiring = r => typeof r.hiringAutomatic === 'boolean'
    ? [flag(r.hiringAutomatic), r.hiringPhase] : null;
const named = (columns, key, direction = 'asc', tie = name) => ({ columns, standard: { key, direction }, tie });

export function sortingDefinition(id, data) {
    switch (id) {
        case 'buildingtypes': return named({
            'Gebäudetyp': name, 'Gebäude': r => r.count, 'Fahrzeuge': r => r.vehicles,
            'Personal': r => r.personal, 'Erweiterungen Aktiv / Gekauft': r => [r.bought, r.active]
        }, 'Gebäude', 'desc');
        case 'vehicletypes': return named({
            'Fahrzeugtyp': name, 'Gesamt': r => r.count, 'Status 2': r => r.status2,
            'Status 6': r => r.status6, 'Ø je Wache': r => r.avg
        }, 'Gesamt', 'desc');
        case 'stations': return named({
            'Wache': name, 'Gebäudetyp': type, 'Ausbaustufe': r => r.maxLevel === 0 ? null : r.level,
            'Fahrzeuge': r => r.vehicles, 'Personalwerbung': hiring, 'Aktivstatus': r => flag(r.enabled)
        }, 'Wache');
        case 'centers': return named({
            'Leitstellenbereich': name, 'Gebäude': r => r.buildings, 'Fahrzeuge': r => r.vehicles,
            'Aktivstatus': r => r.id === 'ohne' ? null : flag(r.enabled),
            'Eigener Bereich': r => r.id === 'ohne' ? null : flag(r.ownMissions)
        }, 'Leitstellenbereich');
        case 'building-detail': {
            const centers = new Map(data.centers.map(c => [c.id, c.name]));
            return named({ 'Wache': name, 'Leitstellenbereich': r => centers.get(r.center) ?? null,
                'Gebäudetyp': type, 'Status': r => flag(r.enabled) }, 'Wache');
        }
        case 'vehicle-detail': return named({ 'Fahrzeug': name,
            'Status': r => { const status = displayStatus(r.status); return status === 'Unbekannt' ? null : Number(status); },
            'Wache': r => data.byBuilding.get(r.buildingId)?.name }, 'Fahrzeug');
        case 'extension-detail': return named({ 'Wache': r => r.st?.name,
            'Gebäudetyp': r => r.st ? type(r.st) : null, 'Status': r => extStatus(r)
        }, 'Wache', 'asc', r => r.st?.name ?? r.buildingId);
        case 'purchase': return named({ 'Wache': name, 'Gebäudetyp': r=>r.categoryName, 'Leitstellenbereich': r=>r.centerName, 'Warenkorb':r=>r.cart?.name, 'Fehlend':r=>r.missingCount, 'Freie Plätze':r=>r.free, 'Credits':r=>r.total, 'Status':r=>r.status }, 'Wache');
        case 'expansion': return named({
            'Wache': name, 'Gebäudetyp': r => r.categoryName,
            'Leitstellenbereich': r => r.centerName, 'Ist': r => r.level,
            'Maximum': r => r.maxLevel, 'Soll': r => r.target,
            'Fehlend': r => r.missing, 'Credits': r => r.cost, 'Status': r => r.status
        }, 'Wache');
        case 'personnel': return named({ 'Wache': name, 'Gebäudetyp': type, 'Werbung': hiring }, 'Wache');
        case 'personnel-assignment': return named({
            'Fahrzeug': r => r.v.name, 'Fahrzeugtyp': r => r.v.type, 'Wache': r => r.station?.name,
            'Ist': r => r.v.assignedPersonnel, 'Soll': r => r.target,
            'Status': r => ({equal:'Soll-Anzahl erfüllt',under:'Unter Soll',over:'Über Soll',
                ignored:'Ignoriert',unknown:'Daten unklar',qualification:'Ausbildung prüfen'})[r.status]
        }, 'Wache', 'asc', r => [r.v.name, r.v.id]);
        case 'trailers': return named({ 'Anhänger': r => r.v.name, 'Wache': r => r.station?.name,
            'Ist-Zuweisung': r => r.v.assignment.random === null ? null : r.v.assignment.random ? 'Zufällig' :
                r.current?.name ?? (r.v.assignment.tow ? `ID ${r.v.assignment.tow}` : 'Nicht zugewiesen'),
            'Status': r => r.status === 'unknown' ? null : trailerStatus[r.status],
            'Vorschlag': r => r.proposal?.random ? 'Zufällig' : r.proposal ? data.byId.get(r.proposal.tow)?.name :
                r.noTow ? 'Kein freies passendes Fahrzeug' : r.keep ? 'Beibehalten; Konflikt bei anderem Anhänger' : null,
            'Aktion': r => r.proposal ? 0 : 1
        }, 'Wache', 'asc', r => r.v.name);
        default: return null;
    }
}

export function tableSorting(state, id, data = state.data) {
    const definition = sortingDefinition(id, data);
    if (!definition) throw Error(`Unbekannte Tabelle: ${id}`);
    const selected = state.tableSort?.[id] ?? null;
    return { id, ...definition, selected,
        rows: rows => sortRows(rows, definition.columns, selected, definition.standard, definition.tie) };
}

export function changeTableSort(state, id, key) {
    // Only accept keys from known schemas; trailer analysis isn't needed for validation.
    const definition = sortingDefinition(id, id === 'building-detail' ? state.data : undefined);
    if (!definition || !Object.hasOwn(definition.columns, key)) return false;
    state.tableSort ??= Object.create(null);
    state.tableSort[id] = nextSort(state.tableSort[id], key);
    state.page = 0;
    return true;
}
