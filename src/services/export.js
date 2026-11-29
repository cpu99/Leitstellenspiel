import { tableSorting } from '../ui/sort-definitions.js';
import * as Statistics from '../modules/statistics.js';
import { extStatus } from '../modules/statistics.js';
import { trailerStatus } from '../core/vehicle-data.js';
import { effectiveBuildingName } from '../core/building-data.js';

// Unveränderte Auswahl- und CSV-Formatierung, unabhängig vom Download.
export function buildCSV({ state, stationFilters, filter, personnelManager, trailerManager, statistics = Statistics }) {
    if (
        !state.data ||
        state.tab === 'overview'
    ) return;

    const d = state.data;

    let heads = [];
    let rows = [];

    if (state.tab === 'buildingtypes') {
        heads = [
            'Gebäudetyp',
            'Gebäude',
            'Fahrzeuge',
            'Personal',
            'Aktiviert',
            'Gekauft',
            'Kleinwachen'
        ];

        rows = filter(statistics.familyRows(d)).map(r => [
            r.name,
            r.count,
            r.vehicles,
            r.personal,
            r.active,
            r.bought,
            r.small.count
        ]);

    } else if (state.tab === 'vehicletypes') {
        if (state.detail?.kind === 'vehicle') {
            heads = [
                'ID',
                'Fahrzeug',
                'Typ',
                'Status',
                'Wache'
            ];

            rows = (
                d.vehicleByType.get(
                    state.detail.id
                ) || []
            ).map(v => [
                v.id,
                v.name,
                v.type,
                v.status,
                d.byBuilding.get(
                    v.buildingId
                )?.name
            ]);

        } else {
            heads = [
                'Fahrzeugtyp',
                'Gesamt',
                'Status 2',
                'Status 6',
                'Durchschnitt je Wache'
            ];

            rows = filter(statistics.vehicleRows(d)).map(r => [
                r.name,
                r.count,
                r.status2,
                r.status6,
                r.avg
            ]);
        }

    } else if (state.tab === 'extensions') {
        if (state.detail?.kind === 'extension') {
            heads = [
                'Erweiterung',
                'Wache',
                'Gebäude-ID',
                'Leitstellen-ID',
                'Status'
            ];

            const ex = Statistics.selectedExtensions(d, state.center).find(
                x => x.key === state.detail.id
            );

            rows = (ex?.sites || []).map(s => [
                ex.caption,
                d.byBuilding.get(s.buildingId)?.name,
                s.buildingId,
                s.center,
                extStatus(s)
            ]);

        } else {
            heads = [
                'Organisation',
                'Gebäudetyp',
                'Erweiterung',
                'Aktiviert',
                'Gekauft'
            ];

            rows = Statistics.extGroups(d, state.center).flatMap(g =>
                                       g.items.map(x => [
                g.org,
                g.name,
                x.caption,
                x.active,
                x.bought
            ])
                                      );
        }

    } else if (state.tab === 'stations') {

        heads = [
            'ID',
            'Wache',
            'Gebäudetyp',
            'Kleinwache',
            'Ausbaustufe',
            'Maximale Ausbaustufe',
            'Fehlende Ausbaustufen',
            'Personal',
            'Fahrzeuge'
        ];

        rows = tableSorting(state, 'stations').rows(filter(d.stations).filter(s => Statistics.stationFilterMatches(s, stationFilters)))
            .map(s => [

            s.id,
            s.name,
            effectiveBuildingName(s),
            s.small ? 'ja' : 'nein',

            s.maxLevel === 0
            ? ''
            : s.level ?? '',

            s.maxLevel === 0
            ? ''
            : s.maxLevel ?? '',

            s.maxLevel > 0 &&
            Number.isFinite(s.level)
            ? Math.max(0, s.maxLevel - s.level)
            : '',

            s.personal,
            s.vehicles
        ]);

    } else if (state.tab === 'trailers') {
        const analysis = trailerManager.trailerAnalysis(d);
        heads = ['ID','Anhänger','Typ','Wache','Ist-Zugfahrzeug-ID','Zufällig','Status','Kein freies Zugfahrzeug','Vorschlag'];
        rows = trailerManager.trailerFiltered(analysis).map(r => [r.v.id,r.v.name,r.group.type,r.station?.name,r.v.assignment.tow,
                                                   r.v.assignment.random === null ? '' : r.v.assignment.random ? 'ja' : 'nein',trailerStatus[r.status],r.noTow?'ja':'nein',
                                                   r.proposal?.random?'Zufällig':r.proposal?.tow ?? '']);
    } else if (state.tab === 'personnel') {
        heads = ['ID','Wache','Gebäudetyp','Personal Ist','Personal Soll','Gewünschtes Soll','Automatische Werbung','Werbephase'];
        rows = personnelManager.personnelRows().map(r => [r.id,r.name,effectiveBuildingName(r),r.personal,r.personalTarget,
                                         personnelManager.personnelDesiredTarget(r),r.hiringAutomatic === null ? '' : r.hiringAutomatic ? 'ja' : 'nein',r.hiringPhase]);
    } else if (state.tab === 'centers') {
        heads = [
            'ID',
            'Leitstelle',
            'Gebäude',
            'Fahrzeuge'
        ];

        rows = filter(d.centers).filter(c => Statistics.centerFilterMatches(c, stationFilters)).map(c => [
            c.id,
            c.name,
            c.buildings,
            c.vehicles
        ]);
    }

    return '\ufeff' +
          [heads, ...rows].map(r =>
                               r.map(x =>
                                     '"' +
                                     String(x ?? '').replace(/"/g, '""') +
                                     '"'
                                    ).join(';')
                              ).join('\r\n');

}

export function downloadCSV(csv, tab) {
    if (csv === undefined) return;
    const url = URL.createObjectURL(
        new Blob([csv], {
            type: 'text/csv;charset=utf-8'
        })
    );

    const a = document.createElement('a');
    a.href = url;

    a.download =
        `LSS_Statistik_${tab}_` +
        `${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.append(a);
    a.click();
    a.remove();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );
}
