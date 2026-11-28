// Lesende Serveranfragen und Validierung von API-Antworten.
import { PAGE_LIMIT } from './config.js';
import { fmt, sleep } from './utils.js';
import { towId } from './vehicle-data.js';

export const external = url =>
new Promise((ok, fail) =>
            GM_xmlhttpRequest({
    method: 'GET',
    url,
    timeout: 18000,

    onload: r => {
        try {
            if (r.status !== 200) {
                throw Error(`HTTP ${r.status}`);
            }
            ok(JSON.parse(r.responseText));
        } catch (e) {
            fail(e);
        }
    },

    onerror: () =>
    fail(Error('Metadaten-Netzwerkfehler')),

    ontimeout: () =>
    fail(Error('Metadaten-Timeout'))
})
           );

export async function fetchJSON(url, signal) {
    let last;

    for (let i = 0; i < 3; i++) {
        if (signal.aborted) {
            throw Error('Abgebrochen');
        }

        try {
            const r = await fetch(url, {
                credentials: 'same-origin',
                cache: 'no-store',
                signal: AbortSignal.any([
                    signal,
                    AbortSignal.timeout(30000)
                ]),
                headers: {
                    Accept: 'application/json'
                }
            });

            if (!r.ok) {
                throw Error('HTTP ' + r.status);
            }

            return await r.json();

        } catch (e) {
            if (signal.aborted) throw e;
            last = e;

            if (i < 2) {
                await sleep(700 * (i + 1));
            }
        }
    }

    throw last;
}

export function safeNext(url) {
    if (!url) return null;

    const u = new URL(url, location.origin);

    if (
        u.origin !== location.origin ||
        !/^\/api\/v2\/(buildings|vehicles)(?:\.json)?$/.test(
            u.pathname
        )
    ) {
        throw Error('Ungültiger Seitenverweis');
    }

    return u.pathname + u.search;
}

export async function allPages(kind, signal, onProgress = () => {}) {
    let url =
        `/api/v2/${kind}?limit=${PAGE_LIMIT}` +
        (kind === 'vehicles'
         ? '&include_image_url=false'
         : '');

    const rows = [];
    const ids = new Set();
    const pages = new Set();
    let total = null;

    for (
        let page = 1;
        url && page <= 10000;
        page++
    ) {
        if (pages.has(url)) {
            throw Error('Wiederholte API-Seite');
        }

        pages.add(url);

        onProgress(
            `${kind === 'vehicles' ? 'Fahrzeuge' : 'Gebäude'}: ` +
            `Seite ${page}, ${fmt(rows.length)} geladen`
 );

        const data = await fetchJSON(url, signal);

        const list = Array.isArray(data)
        ? data
        : data.result;

        if (!Array.isArray(list)) {
            throw Error('Unerwartetes API-Format');
        }

        const paging =
              data.paging || data.pagination || {};

        if (
            paging.count_total != null &&
            Number.isFinite(+paging.count_total)
        ) {
            total = +paging.count_total;
        }

        for (const row of list) {
            if (
                row?.id == null ||
                ids.has(String(row.id))
            ) {
                throw Error('Ungültige oder doppelte ID');
            }

            ids.add(String(row.id));
            rows.push(row);
        }

        url = safeNext(paging.next_page);

        if (!list.length && url) {
            throw Error('Leere Folgeseite');
        }

        if (
            !url &&
            total !== null &&
            rows.length !== total
        ) {
            throw Error(
                `Unvollständige Antwort: ${rows.length}/${total}`
   );
        }

        if (
            !url &&
            total === null &&
            list.length === PAGE_LIMIT
        ) {
            throw Error(
                'Vollständigkeit nicht prüfbar'
            );
        }
    }

    if (url) {
        throw Error('Zu viele Seiten');
    }

    return rows;
}

export async function readExtensionState(s) {
    const id = Number(s.buildingId);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error('Ungültige Gebäude-ID');
    }

    // Die V2-API liefert Gebäude nach ID sortiert.
    // "after" gibt die untere ID-Grenze an.
    const url =
          `/api/v2/buildings?after=${id - 1}&limit=1`;

    const response = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
            Accept: 'application/json'
        }
    });

    if (!response.ok) {
        throw new Error(
            `Gebäudeprüfung: HTTP ${response.status}`
    );
    }

    const payload = await response.json();

    const buildings = Array.isArray(payload)
    ? payload
    : payload.result;

    if (!Array.isArray(buildings)) {
        throw new Error(
            'Unerwartetes Format der Gebäude-API'
        );
    }

    const building = buildings.find(
        b => String(b.id) === String(s.buildingId)
    );

    // Niemals den Zustand einer anderen Wache
    // als Bestätigung akzeptieren.
    if (!building) {
        throw new Error(
            'Gebäude wurde in der V2-Antwort ' +
            'nicht gefunden. Aktion abgebrochen.'
        );
    }

    if (!Array.isArray(building.extensions)) {
        throw new Error(
            'Erweiterungsdaten fehlen in der API'
        );
    }

    const matches = building.extensions.filter(x =>
                                               String(x.type_id) === String(s.typeKey) &&
                                               String(x.caption) === String(s.caption)
                                              );

    if (matches.length !== 1) {
        throw new Error(
            'Erweiterung nicht eindeutig zuordenbar'
        );
    }

    return matches[0];
}

export async function personnelServerBuilding(id) {
    const response = await fetch(
        `/api/buildings/${encodeURIComponent(id)}`,
        {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' }
        }
    );

    if (!response.ok) {
        throw Error(`Gebäude-API: HTTP ${response.status}`);
    }

    const data = await response.json();
    const building = data.result ?? data;

    if (String(building.id) !== String(id)) {
        throw Error('Falsche Gebäude-ID zurückgegeben');
    }

    return building;
}

export async function readStatusJSON(url) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
        throw Error(`HTTP ${response.status}: ${url}`);
    }

    const data = await response.json();
    return data?.result ?? data;
}

export async function readBuildingStatus(id) {
    const numericId = Number(id);

    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
        throw Error('Ungültige Gebäude-ID');
    }

    const result = await readStatusJSON(
        `/api/buildings/${numericId}`
    );

    if (String(result?.id) !== String(id)) {
        throw Error(
            'Gebäude-ID der API-Antwort stimmt nicht überein'
        );
    }

    return result;
}

export async function readVehicleStatus(id) {
    const numericId = Number(id);

    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
        throw Error('Ungültige Fahrzeug-ID');
    }

    const result = await readStatusJSON(
        `/api/vehicles/${numericId}`
    );

    if (String(result?.id) !== String(id)) {
        throw Error(
            'Fahrzeug-ID der API-Antwort stimmt nicht überein'
        );
    }

    const status =
          result.fms_real ?? result.fms ?? result.state;

    if (
        status == null ||
        !Number.isFinite(Number(status))
    ) {
        throw Error('FMS-Status konnte nicht gelesen werden');
    }

    return Number(status);
}

export async function trailerJSON(url) {
    const response = await fetch(url,{credentials:'same-origin',cache:'no-store',
                                      signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    return response.json();
}

export async function trailerLiveStation(id) {
    const result = await trailerJSON(`/api/v2/buildings/${encodeURIComponent(id)}/vehicles`);
    const list = Array.isArray(result) ? result : result.result;
    if (!Array.isArray(list) || result.paging?.next_page || result.pagination?.next_page ||
        (result.paging?.count_total != null && Number(result.paging.count_total) !== list.length) ||
        (result.pagination?.count_total != null && Number(result.pagination.count_total) !== list.length)) {
        throw Error('Wachenbestand nicht vollständig lesbar');
    }
    const seen = new Set();
    for (const v of list) {
        const vid = towId(v.id);
        if (!vid || seen.has(vid) || String(v.building_id)!==id) throw Error('Ungültiger Wachenbestand');
        seen.add(vid);
    }
    return list;
}
