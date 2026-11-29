import { tableSorting } from '../sort-definitions.js';
import { PAGE_ROWS } from '../../core/config.js';
import { fmt, esc, sorted } from '../../core/utils.js';
import { table, hrefB, detailEntries, buildingLevelView } from '../tables.js';
import { familyRows, vehicleRows, stationFilterMatches, centerFilterMatches } from '../../modules/statistics.js';

// HTML-Ansichten; Verwaltungsbuttons werden von der App bereitgestellt.
export function renderOverview(d) {
    let html = '';
            html += `
       <div class="notice">
         Stand:
         ${esc(d.loadedAt.toLocaleString('de-DE'))}.
         Alle Werte sind eine Momentaufnahme.
       </div>

       <div class="metrics">
         ${[
                ['Gebäude', d.buildings],
                ['Fahrzeuge', d.vehicles],
                ['Fahrzeugtypen', d.vehicleByType.size],
                ['Leitstellenbereiche', d.centers.length]
            ].map(([name, n]) => `
           <div class="metric">
             ${name}
             <strong>${fmt(n)}</strong>
           </div>
         `).join('')}
       </div>
     `;

            for (
                const [title, group] of [
                    [
                        'Gebäude nach Organisation',
                        d.groups.building
                    ],
                    [
                        'Fahrzeuge nach Organisation ihrer Wache',
                        d.groups.vehicle
                    ]
                ]
            ) {
                html += `
         <h3>${title}</h3>
       ` + table(
                    [
                        ['Organisation'],
                        ['Anzahl', true]
                    ],
                    sorted(group).map(([name, n]) => `
           <tr>
             <td>${esc(name)}</td>
             <td class="num">${fmt(n)}</td>
           </tr>
         `).join(''),
                    ['75%', '25%']
                );
            }

    return html;
}

export function renderStatisticsList({ state, stationFilters, charts, filter, pageRows, effectiveBuildingName, statusButton, statistics = { familyRows, vehicleRows } }) {
    const d = state.data;
    let html = '';
            // Diagramme
            if (
                ['buildingtypes', 'vehicletypes'].includes(
                    state.tab
                )
            ) {
                html += charts();
            }

            let rows = [];

            if (state.tab === 'buildingtypes') {
                rows = statistics.familyRows(d);
            }

            if (state.tab === 'vehicletypes') {
                rows = statistics.vehicleRows(d);
            }

            if (state.tab === 'stations') {
                rows = d.stations.filter(s => stationFilterMatches(s, stationFilters))
                    .map(s => ({
                    ...s,
                    count: s.vehicles
                }));
            }

            if (state.tab === 'centers') {
                rows = d.centers.filter(c => centerFilterMatches(c, stationFilters))
                    .map(c => ({
                    ...c,
                    count: c.vehicles
                }));
            }

            const sorting = tableSorting(state, state.tab);
            rows = sorting.rows(filter(rows));

            const { items, pageCtl } = pageRows(rows);

            html += `
       <div class="notice">
         ${fmt(rows.length)} Einträge ·
         ${PAGE_ROWS} pro Seite ·
         Stand:
         ${esc(d.loadedAt.toLocaleString('de-DE'))}
       </div>
     `;

            // ======================================
            // GEBÄUDETYPEN
            // ======================================

            if (state.tab === 'buildingtypes') {
                let body = '';

                for (const r of items) {
                    const can = [
                        'fire',
                        'rescue',
                        'police'
                    ].includes(r.key);

                    const open = state.openB.has(r.key);

                    const stations = d.stations.filter(
                        s => s.familyKey === r.key
                    );

                    const active = list =>
                    list.filter(s => s.enabled === true).length;

                    const cells = (p, list) => `
                        <td class="num">
                            ${fmt(p.count)}
                        </td>

                        <td class="num">
                            ${fmt(active(list))} / ${fmt(p.count)}
                        </td>

                        <td class="num">
                            ${fmt(p.vehicles)}
                        </td>

                        <td class="num">
                            ${fmt(p.personal)}
                        </td>

                        <td class="num">
                            ${fmt(p.active)} / ${fmt(p.bought)}
                        </td>
                    `;

                    body += `
    <tr>
        <td>
            ${can ? `
                <button
                   class="linkbtn"
                    data-building="${esc(r.key)}"
                    title="Normal- und Kleinwachen aufklappen"
                >
                    ${open ? '▾' : '▸'} ${esc(r.name)}
                </button>

                <button
                    class="lssstat-detail-btn"
                    data-building-detail="${esc(r.key)}"
                    title="Alle einzelnen Wachen anzeigen"
                >
                    Wachen anzeigen
                </button>
            ` : `
                <button
                    class="linkbtn"
                    data-building-detail="${esc(r.key)}"
                >
                    ${esc(r.name)}
                </button>
            `}
        </td>

        ${cells(r, stations)}
    </tr>
`;


                    if (can && open) {
                        for (const [key, label] of [
                            ['normal', 'normal'],
                            ['small', 'Kleinwache']
                        ]) {
                            const part = stations.filter(
                                s => s.small === (key === 'small')
                            );

                            body += `
                                <tr class="subrow">
                                    <td class="indent">
                                        ↳ ${esc(label)}
                                    </td>

                                    ${cells(r[key], part)}
                                </tr>
                            `;
                        }
                    }
                }

                html += table(
                    [
                        ['Gebäudetyp'],
                        ['Gebäude', true],
                        ['Aktiv / Gesamt', true],
                        ['Fahrzeuge', true],
                        ['Personal', true],
                        ['Erweiterungen Aktiv / Gekauft', true]
                    ],

                    body,

                    ['29%','10%','15%','11%','12%','23%'], '', sorting
                );
            }



            // ======================================
            // FAHRZEUGTYPEN
            // ======================================

            if (state.tab === 'vehicletypes') {
                html += table(
                    [
                        ['Fahrzeugtyp'],
                        ['Gesamt', true],
                        ['Status 2', true],
                        ['Status 6', true],
                        ['Ø je Wache', true]
                    ],

                    items.map(r => `
           <tr>
             <td>
               <button
                 class="linkbtn"
                 data-vehicle="${esc(r.id)}"
               >${esc(r.name)}</button>
             </td>

             <td class="num">
               ${fmt(r.count)}
             </td>

             <td class="num">
               ${fmt(r.status2)}
             </td>

             <td class="num">
               ${fmt(r.status6)}
             </td>

             <td class="num">
               ${r.avg === null
                              ? '—'
                              : r.avg.toLocaleString('de-DE', {
                        maximumFractionDigits: 2
                    })}
             </td>
           </tr>
         `).join(''),

                    ['39%', '14%', '14%', '14%', '19%'], '', sorting
                );
            }

            // ======================================
            // EINZELNE WACHEN
            // ======================================


            if (state.tab === 'stations') {
                html += table(
                    [
                        ['Wache'], ['Gebäudetyp'], ['Ausbaustufe'],
                        ['Fahrzeuge', true], ['Personal Ist / Soll', true],
                        ['Personalwerbung'], ['Zusammensetzung'], ['Aktivstatus']
                    ],

                    items.map(r => {
                        const target =
                              r.personalTarget === null ||
                              !Number.isFinite(r.personalTarget)
                        ? '—'
                        : fmt(r.personalTarget);

                        const hiring =
                              r.hiringAutomatic === true
                        ? 'Automatisch'
                        : r.hiringAutomatic === false
                        ? 'Manuell'
                        : 'Unbekannt';

                        const phase =
                              r.hiringPhase !== null &&
                              Number.isInteger(r.hiringPhase) &&
                              r.hiringPhase >= 0 &&
                              r.hiringPhase <= 3
                        ? `Phase ${r.hiringPhase}`
                    : 'Phase unbekannt';

                        return `
                <tr>
                    <td>${hrefB(r)}</td>

                    <td>${esc(effectiveBuildingName(r))}</td>

                    <td>${buildingLevelView(r)}</td>

                    <td class="num">
                        ${fmt(r.count)}
                    </td>

                    <td class="num">
                        ${fmt(r.personal)} / ${target}
                    </td>

                    <td>
                        <div>${hiring}</div>
                        <div class="muted"
                            style="font-size:14px">
                            ${phase}
                        </div>
                    </td>

                    <td>
                        ${detailEntries(
                            r.byType,
                            'Fahrzeuge'
                        )}
                    </td>
                    <td>${statusButton('building', r.id, r.name, r.enabled)}</td>
                </tr>
            `;
                    }).join(''),

                    ['24%','16%','10%','7%','12%','12%','11%','8%'], '', sorting
                );
            }


            // ======================================
            // LEITSTELLENBEREICHE
            // ======================================

            if (state.tab === 'centers') {
                html += table(
                    [
                        ['Leitstellenbereich'],
                        ['Gebäude', true],
                        ['Fahrzeuge', true],
                        ['Zusammensetzung'], ['Aktivstatus'], ['Eigener Bereich']
                    ],

                    items.map(r => `
           <tr>
             <td>
               ${r.id === 'ohne'
                              ? esc(r.name)
                              : `
                   <a
                     href="/buildings/${encodeURIComponent(r.id)}"
                     target="_blank"
                     rel="noopener"
                   >${esc(r.name)}</a>
                 `}
             </td>

             <td class="num">
               ${fmt(r.buildings)}
             </td>

             <td class="num">
               ${fmt(r.vehicles)}
             </td>

             <td>
               ${detailEntries(
                        r.byBuilding,
                        'Gebäude'
                    )}

               ${detailEntries(
                        r.byVehicle,
                        'Fahrzeuge'
                    )}
             </td>
             <td>${r.id === 'ohne' ? '—' : statusButton('building', r.id, r.name, r.enabled)}</td>
             <td>${r.id === 'ohne' ? '—' : statusButton('own', r.id, r.name, r.ownMissions)}</td>
           </tr>
         `).join(''),

                    ['25%', '9%', '9%', '25%', '16%', '16%'], '', sorting
                );
            }

            html += pageCtl;
    return html;
}
