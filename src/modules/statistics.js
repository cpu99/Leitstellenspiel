import { MIN_CHART_COUNT } from '../core/config.js';
import { inc, sorted, low } from '../core/utils.js';
import { effectiveBuildingType, effectiveBuildingName } from '../core/building-data.js';

// Statistikberechnungen ohne DOM, Netzwerk oder globalen App-Zustand.

export function familyRows(data) {
    return data.families.map(f => ({
        ...f,
        vehicles:
        f.normal.vehicles + f.small.vehicles,
        personal:
        f.normal.personal + f.small.personal,
        active:
        f.normal.active + f.small.active,
        bought:
        f.normal.bought + f.small.bought
    })).sort(
        (a, b) =>
        b.count - a.count ||
        a.name.localeCompare(b.name, 'de')
    );
}

export function displayStatus(status) {
    const value = Number(status);

    if (value === 6) {
        return '6';
    }

    if ([1, 2, 3, 4, 5, 7, 8, 9].includes(value)) {
        return '2';
    }

    return 'Unbekannt';
}

export function vehicleRows(data) {
    return [...data.vehicleByType]
        .map(([id, vs]) => {
        const buildings = new Set();
        let status2 = 0, status6 = 0;
        for (const v of vs) {
            if (data.byBuilding.has(v.buildingId)) buildings.add(v.buildingId);
            const status = displayStatus(v.status);
            if (status === '2') status2++;
            if (status === '6') status6++;
        }

        return {
            id,
            name: vs[0].type,
            count: vs.length,
            status2,
            status6,
            avg: buildings.size
            ? vs.length / buildings.size
            : null
        };
    })
        .sort(
        (a, b) =>
        b.count - a.count ||
        a.name.localeCompare(b.name, 'de')
    );
}

export function chartData(data, org, kind) {
    const counts = {};
    const small = {};

    if (kind === 'buildingtypes') {
        for (const f of data.families) {
            if (f.org === org) {
                inc(counts, f.name, f.count);
                inc(small, f.name, f.small.count);
            }
        }
    } else {
        for (const v of data.compactVehicles) {
            const st = data.byBuilding.get(
                v.buildingId
            );

            if ((st?.org || 'Weitere') === org) {
                inc(counts, v.type);
            }
        }
    }

    const rows = [];
    let other = 0;
    let otherSmall = 0;

    for (const [name, n] of sorted(counts)) {
        if (n < MIN_CHART_COUNT) {
            other += n;
            otherSmall += small[name] || 0;
        } else {
            rows.push({
                name,
                n,
                small: small[name] || 0
            });
        }
    }

    if (other) {
        rows.push({
            name: 'Sonstige',
            n: other,
            small: otherSmall
        });
    }

    return rows;
}

export function selectedExtensions(data, center) {
    return data.extensions
        .map(ex => {
        const sites = center === 'all'
        ? ex.sites
        : ex.sites.filter(
            s => s.center === center
        );

        return {
            ...ex,
            sites,
            bought: sites.length,
            active: sites.filter(
                s => s.available && s.enabled
            ).length
        };
    })
        .filter(x => x.bought);
}

export function extGroups(data, center) {
    const map = new Map();

    for (const ex of selectedExtensions(data, center)) {
        const key =
              ex.org + '::' + ex.familyKey;

        if (!map.has(key)) {
            map.set(key, {
                key,
                org: ex.org,
                name: ex.familyName,
                items: []
            });
        }

        map.get(key).items.push(ex);
    }

    return [...map.values()].sort(
        (a, b) =>
        a.org.localeCompare(b.org, 'de') ||
        a.name.localeCompare(b.name, 'de')
    );
}

export function compareStations(a, b, sort) {

    const byName = () =>
    a.name.localeCompare(b.name, 'de', {
        numeric: true
    });

    const byNumber = (x, y, descending = false) => {

        const validX = Number.isFinite(x);
        const validY = Number.isFinite(y);

        // Unbekannte bzw. nicht anwendbare
        // Werte immer am Ende anzeigen.
        if (!validX && !validY) return 0;
        if (!validX) return 1;
        if (!validY) return -1;

        return descending ? y - x : x - y;
    };

    const usableLevel = s =>
    s.maxLevel === 0 ? null : s.level;

    const missingLevels = s =>
    Number.isFinite(s.level) &&
          Number.isFinite(s.maxLevel) &&
          s.maxLevel > 0
    ? Math.max(0, s.maxLevel - s.level)
    : null;

    let result = 0;

    switch (sort) {

        case 'nameAsc':
            return byName();

        case 'nameDesc':
            return -byName();

        case 'levelAsc':
            result = byNumber(
                usableLevel(a),
                usableLevel(b)
            );
            break;

        case 'levelDesc':
            result = byNumber(
                usableLevel(a),
                usableLevel(b),
                true
            );
            break;

        case 'missingDesc':
            result = byNumber(
                missingLevels(a),
                missingLevels(b),
                true
            );
            break;

        case 'vehiclesAsc':
            result = a.vehicles - b.vehicles;
            break;

        case 'personnelAsc':
            result = a.personal - b.personal;
            break;

        case 'personnelDesc':
            result = b.personal - a.personal;
            break;

        case 'vehiclesDesc':
        default:
            result = b.vehicles - a.vehicles;
            break;
    }

    return result || byName();
}

export function stationFilterMatches(s, filters) {
    return s.typeId !== '7' &&
        (filters.station === 'all' || s.enabled === (filters.station === 'active')) &&
        (filters.stationCenter === 'all' || s.center === filters.stationCenter) &&
        (filters.stationType === 'all' || effectiveBuildingType(s) === filters.stationType);
}

export function centerFilterMatches(c, filters) {
    return (filters.center === 'all' || c.enabled === (filters.center === 'active')) &&
        (filters.own === 'all' || c.ownMissions === (filters.own === 'yes'));
}

export const extStatus = s =>
    !s.available
    ? 'Im Bau'
    : s.enabled
    ? 'Aktiv'
    : 'Deaktiviert';

// Nur der aktuelle Snapshot wird gecacht. Alle bestätigten Store-Updates
// invalidieren die Ergebnisse; Aufrufer behandeln die Arrays als lesend.
export function createStatisticsCache(store) {
    let revision = -1;
    const cache = new Map();
    function get(data, key, compute) {
        if (data !== store.data || !Number.isSafeInteger(store.revision)) return compute();
        if (revision !== store.revision) {
            revision = store.revision;
            cache.clear();
        }
        if (!cache.has(key)) cache.set(key, compute());
        return cache.get(key);
    }
    return {
        familyRows: data => get(data, 'families', () => familyRows(data)),
        vehicleRows: data => get(data, 'vehicles', () => vehicleRows(data)),
        chartData: (data, org, kind) => get(data, JSON.stringify(['chart', org, kind]), () => chartData(data, org, kind))
    };
}

// Gemeinsame Gebäudedetailfilter für beide Editionen.
export function buildingTypeMatches(state) {
    const id = state.detail?.id;
    const q = low(state.search.trim());

    return state.data.stations.filter(s =>
        s.familyKey === id &&
        (state.buildingCenter === 'all' || s.center === state.buildingCenter) &&
        (state.buildingStatus === 'all' ||
            (state.buildingStatus === 'active' ? s.enabled === true : s.enabled === false)) &&
        (state.buildingSize === 'all' ||
            (state.buildingSize === 'small' ? s.small : !s.small)) &&
        (!q || [s.name, s.id, effectiveBuildingName(s), s.org].some(v => low(v).includes(q)))
    ).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
}
