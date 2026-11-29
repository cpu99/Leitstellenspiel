import { effectiveBuildingName } from '../core/building-data.js';
import { low } from '../core/utils.js';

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
