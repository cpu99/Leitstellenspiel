import { effectiveBuildingName } from '../core/building-data.js';
import { low, esc } from '../core/utils.js';

export function createSearchFilter(state) {
    function filter(rows) {
        const q = low(state.search.trim());

        if (!q) return rows;

        return rows.filter(r =>
                           [
            r.name,
            r.type,
            r.small ? effectiveBuildingName(r) : null,
            r.org,
            r.id,
            r.caption,
            r.familyName,
            r.center
        ].some(x => low(x).includes(q))
                          );
    }

    return filter;
}

// Gemeinsame Beschriftung und alphabetische Optionen; Auswahlzustand bleibt im jeweiligen Modul.
export const CENTER_FILTER_LABEL = 'Leitstellenbereich';
export const BUILDING_TYPE_FILTER_LABEL = 'Gebäudetyp';
export const STATUS_FILTER_LABEL = 'Status';
export function centerFilterOptions(centers = []) {
    return [['all','Alle Leitstellenbereiche'], ...centers.map(c=>[String(c.id),String(c.name)])
        .sort((a,b)=>a[1].localeCompare(b[1],'de',{numeric:true}) || a[0].localeCompare(b[0],'de'))];
}
export function filterSelect(id, label, value, options, disabled=false) {
    return '<label for="'+esc(id)+'">'+esc(label)+': <select id="'+esc(id)+'" '+(disabled?'disabled':'')+'>'+options.map(([key,name])=>
        '<option value="'+esc(key)+'" '+(String(key)===String(value)?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
}
export function centerFilter(id, value, centers, disabled=false) {
    return filterSelect(id,CENTER_FILTER_LABEL,value,centerFilterOptions(centers),disabled);
}

// Read-only filter changes do not require a freshly verified server state.
// Keep selections frozen during active requests, writes or pending confirmations.
export function filterInteractionLocked(state, actionManager, localBusy=false) {
    return Boolean(localBusy || state.loading || state.writing || actionManager?.singleBusy ||
        state.pending || state.buildingBulkPending || state.personnelPending);
}
