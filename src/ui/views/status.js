import { fmt, low, esc } from '../../core/utils.js';
import { hrefB, table } from '../tables.js';
import { displayStatus, buildingTypeMatches as matchBuildings } from '../../modules/statistics.js';
import { effectiveBuildingType, effectiveBuildingName } from '../../core/building-data.js';

export function createStatusViews({ state, statusState, stationFilters, actionManager,
    buildingManager, vehicleManager, pageRows, $, render, readOnly = false }) {
    const { beginBuildingBulk, executeBuildingBulk, changeBuildingStatus } = buildingManager ?? {};
    const buildingTypeMatches = readOnly ? () => matchBuildings(state) : buildingManager.buildingTypeMatches;
    const { changeVehicleStatus } = vehicleManager ?? {};

    function detailFilters(kind, statuses = []) {
        const options = kind === 'vehicle'
        ? statuses.map(value => `
            <option
value="${esc(value)}"
${state.detailStatus === value
                       ? 'selected' : ''}
>${value === '2'
                       ? 'S2 – Einsatzbereit'
                       : 'S6 – Nicht einsatzbereit'}</option>
`).join('')
        : [
            ['active', 'Aktiv'],
            ['inactive', 'Deaktiviert'],
            ['construction', 'Im Bau']
        ].map(([value, label]) => `
            <option
value="${value}"
${state.detailStatus === value
              ? 'selected' : ''}
>${label}</option>
`).join('');

        return `
        <div class="toolbar" style="margin:12px 0">
            <label for="lssstat-detail-status">
                Status:
                    </label>

<select id="lssstat-detail-status">
    <option value="all">Alle Status</option>
${options}
</select>

<label for="lssstat-detail-sort">
    Sortieren nach:
</label>

<select id="lssstat-detail-sort">
    <option value="name"
${state.detailSort === 'name'
            ? 'selected' : ''}>
        ${kind === 'vehicle'
            ? 'Fahrzeugname'
        : 'Wachenname'}
</option>

<option value="status"
${state.detailSort === 'status'
            ? 'selected' : ''}>
        Status
</option>

${kind === 'vehicle' ? `
                    <option value="station"
                        ${state.detailSort === 'station'
            ? 'selected' : ''}>
                        Wache
                    </option>
                ` : ''}
</select>
</div>
`;
    }

    function buildingTypeDetail() {
        const rows = buildingTypeMatches();
        const active = rows.filter(s => s.enabled === true).length;
        const inactive = rows.filter(s => s.enabled === false).length;
        const unknown = rows.length - active - inactive;
        const { items, pageCtl } = pageRows(rows);

        const blocked = state.writing || state.loading ||
              state.pending || state.writeNeedsRefresh ||
              actionManager.singleBusy || statusState.needsReload ||
              state.buildingBulkPending;

        const centerOptions = state.data.centers
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'de'))
        .map(c => `
                <option value="${esc(c.id)}"
                    ${state.buildingCenter === c.id ? 'selected' : ''}>
                    ${esc(c.name)}
                </option>
            `).join('');

        const option = (value, label, current) => `
            <option value="${value}"
                ${value === current ? 'selected' : ''}>
                ${label}
            </option>
        `;

        const pending = state.buildingBulkPending;

        return `
            <button id="lssstat-back">
                ← Zurück zu Gebäudetypen
            </button>

            <h3>${esc(state.detail.name)} – Einzelne Wachen</h3>

            <div class="toolbar" style="margin:12px 0">
                <label>
                    Leitstellenbereich:
                    <select id="lssstat-building-center">
                        ${option('all', 'Alle Leitstellenbereiche',
                                 state.buildingCenter)}
                        ${centerOptions}
                    </select>
                </label>

                <label>
                    Aktivstatus:
                    <select id="lssstat-building-status">
                        ${option('all', 'Alle', state.buildingStatus)}
                        ${option('active', 'Aktiv', state.buildingStatus)}
                        ${option('inactive', 'Inaktiv', state.buildingStatus)}
                    </select>
                </label>

                <label>
                    Wachengröße:
                    <select id="lssstat-building-size">
                        ${option('all', 'Alle', state.buildingSize)}
                        ${option('normal', 'Normal', state.buildingSize)}
                        ${option('small', 'Kleinwache', state.buildingSize)}
                    </select>
                </label>
            </div>

            <div class="notice">
                ${fmt(rows.length)} Treffer ·
                ${fmt(active)} aktiv ·
                ${fmt(inactive)} inaktiv

                ${unknown ? `
                    · ${fmt(unknown)} ohne bekannten Status
                ` : ''}

                ${readOnly ? '' : `
                <div class="actions" style="margin-top:10px">
                    <button data-building-bulk="on"
                        ${blocked || inactive === 0 ? 'disabled' : ''}>
                        Alle ${fmt(inactive)} aktivieren
                    </button>

                    <button data-building-bulk="off"
                        ${blocked || active === 0 ? 'disabled' : ''}>
                        Alle ${fmt(active)} deaktivieren
                    </button>
                </div>

                <div class="muted"
                    style="font-size:14px;margin-top:8px">
                    Aktionen betreffen alle gefilterten Treffer,
                    auch auf anderen Seiten.
                </div>
                `}
            </div>

            ${!readOnly && pending ? `
                <div class="confirmbox"
                    id="lssstat-building-confirmbox">

                    <h3>Massenaktion bestätigen</h3>

                    <p>
                        <b>${fmt(pending.ids.length)}</b>
                        Wachen aus „${esc(pending.description)}“
                        werden
                        <b>${pending.target
            ? 'aktiviert' : 'deaktiviert'}</b>.
                    </p>

                    <p>
                        Die Auswahl wurde beim Klick eingefroren.
                        Bereits passende Serverzustände werden
                        übersprungen.
                    </p>

                    <div class="actions">
                        <button id="lssstat-building-cancel">
                            Abbrechen
                        </button>

                        <button class="primary"
                            id="lssstat-building-confirm">
                            ${fmt(pending.ids.length)}
                            Änderungen bestätigen
                        </button>
                    </div>
                </div>
            ` : ''}

            ${table(
            [
                ['Wache'],
                ['Leitstellenbereich'],
                ['Gebäudetyp'],
                ['Status'],
                ...(!readOnly ? [['Aktion']] : [])
            ],

            items.map(s => `
                    <tr>
                        <td>${hrefB(s)}</td>

                        <td>
                            ${esc(state.data.centers.find(c =>
                                                          c.id === s.center)?.name ||
                                  'Ohne Leitstelle')}
                        </td>

                        <td>
                            ${esc(s.type)}
                            ${s.small ? ' (Kleinwache)' : ''}
                        </td>

                        <td>
                            ${s.enabled === true ? 'Aktiv' :
                      s.enabled === false ? 'Inaktiv' :
                      'Unbekannt'}
                        </td>

                        ${readOnly ? '' : `
                        <td>
                            ${statusButton(
                'building',
                s.id,
                s.name,
                s.enabled
            )}
                        </td>
                        `}
                    </tr>
                `).join(''),

            readOnly ? ['35%', '27%', '25%', '13%'] : ['27%', '23%', '22%', '10%', '18%']
        )}

            ${pageCtl}
        `;
    }

    function vehicleDetail() {
        const all =
              state.data.vehicleByType.get(
                  state.detail.id
              ) || [];

        const q = low(state.search.trim());

        const statuses = ['2', '6'];

        const rows = all.filter(v => {
            const station = state.data.byBuilding.get(
                v.buildingId
            );

            const matchesStatus =
                  state.detailStatus === 'all' ||
                  displayStatus(v.status) === state.detailStatus;

            const matchesSearch =
                  !q ||
                  [
                      v.name,
                      v.id,
                      v.status,
                      station?.name
                  ].some(x => low(x).includes(q));

            return matchesStatus && matchesSearch;
        });

        rows.sort((a, b) => {
            if (state.detailSort === 'status') {
                return String(a.status ?? '').localeCompare(
                    String(b.status ?? ''),
                    'de',
                    { numeric: true }
                );
            }

            if (state.detailSort === 'station') {
                const sa = state.data.byBuilding.get(
                    a.buildingId
                )?.name ?? '';

                const sb = state.data.byBuilding.get(
                    b.buildingId
                )?.name ?? '';

                return sa.localeCompare(sb, 'de');
            }

            return a.name.localeCompare(b.name, 'de', {
                numeric: true
            });
        });


        const { items, pageCtl } = pageRows(rows);

        const body = items.map(v => `
     <tr>
    <td>
    <a
target="_blank"
rel="noopener"
href="/vehicles/${encodeURIComponent(v.id)}"
>${esc(v.name)}</a>
</td>

<td>
    ${displayStatus(v.status) === '2'
                               ? 'S2 – Einsatzbereit'
                               : displayStatus(v.status) === '6'
                               ? 'S6 – Nicht einsatzbereit'
                               : 'Unbekannt'}
</td>

<td>
    ${state.data.byBuilding.has(v.buildingId)
                               ? hrefB(
            state.data.byBuilding.get(v.buildingId)
        )
                               : 'Nicht zugeordnet'}
</td>

<td class="num">
    ${esc(v.id)}
</td>
</tr>
`).join('');

        return `
     <button id="lssstat-back">
         ← Zurück zu Fahrzeugtypen
             </button>

<h3>
             ${esc(state.detail.name)} –
             ${fmt(rows.length)} Fahrzeuge
                 </h3>

<div class="notice">
    FMS-Status zum Zeitpunkt des letzten Ladens.
        </div>
${detailFilters('vehicle', statuses)}
${table(
            [
                ['Fahrzeug'],
                ['Status'],
                ['Wache'],
                ['ID', true]
            ],
            body,
            ['32%', '14%', '42%', '12%']
        )}

${pageCtl}
`;
    }

    async function runStatusAction(button) {
        if (readOnly) return;
        if (actionManager.isBlocked()) return;
        if (
            actionManager.singleBusy ||
            statusState.needsReload ||
            state.loading ||
            state.writing ||
            state.pending ||
            state.buildingBulkPending ||
            state.writeNeedsRefresh
        ) return;

        const id = button.dataset.statusActionId;
        const kind = button.dataset.statusActionKind;
        const target =
              button.dataset.statusActionTarget === 'true';
        const label = button.dataset.statusActionLabel;

        const decision = kind === 'vehicle'
        ? `Fahrzeug ${label}: auf FMS ${
                target ? '2' : '6'
        } setzen?`
            : `${label}: ${
                kind === 'own'
        ? 'eigenen Einsatzbereich'
        : 'Gebäude'
        } ${
                target ? 'aktivieren' : 'deaktivieren'
        }?`;

        if (!window.confirm(decision)) return;

        await actionManager.runSingle({
            onStart: () => { statusState.message = `Prüfe und ändere: ${label} …`; },
            execute: async () => {
                if (kind === 'vehicle') {
                    await changeVehicleStatus(id, target ? 2 : 6);
                } else {
                    await changeBuildingStatus(id,
                        kind === 'own' ? 'generate_own_missions' : 'enabled', target);
                }
            },
            onSuccess: () => { statusState.message = `Erfolgreich bestätigt: ${label}`; },
            onError: error => {
                statusState.message = `FEHLER bei ${label}: ${error.message} – Bitte Daten vollständig neu laden.`;
                console.error('[LSS Statusverwaltung]', error);
            }
        });
    }

    function statusButton(kind, id, label, current) {
        if (typeof current !== 'boolean') {
            return 'Unbekannt';
        }

        if (readOnly) return current ? 'Aktiv' : 'Inaktiv';

        const target = !current;

        const statusClass = current
        ? 'lssstat-status-active'
        : 'lssstat-status-inactive';

        const actionName = kind === 'own'
        ? 'Eigenen Einsatzbereich'
        : kind === 'vehicle'
        ? 'Fahrzeug'
        : 'Gebäude';

        const title = `${actionName} ${
        target ? 'aktivieren' : 'deaktivieren'
        }`;

        const disabled =
              actionManager.singleBusy ||
              statusState.needsReload ||
              state.loading ||
              state.writing ||
              state.pending ||
              state.buildingBulkPending ||
              state.writeNeedsRefresh;

        return `
        <button
            type="button"
            class="${statusClass}"
            data-status-action-kind="${kind}"
            data-status-action-id="${esc(id)}"
            data-status-action-label="${esc(label)}"
            data-status-action-target="${target}"
            title="${esc(title)}"
            ${disabled ? 'disabled' : ''}
        >
            ${current ? 'Aktiv' : 'Inaktiv'}
        </button>
    `;
    }

    function statusFilterUI(kind) {
        const element = document.createElement('div');

        element.className = 'toolbar';
        element.style.margin = '10px 0';

        const statusOptions = [
            ['all', 'Alle'],
            ['active', 'Aktiv'],
            ['inactive', 'Inaktiv']
        ];

        const centerOptions = [
            ['all', 'Alle Leitstellenbereiche'],
            ...state.data.centers
            .slice()
            .sort((a, b) =>
                  a.name.localeCompare(b.name, 'de')
                 )
            .map(c => [c.id, c.name])
        ];
        const buildingTypeOptions = [
            ['all', 'Alle Gebäudetypen'],

            ...new Map(
                state.data.stations
                .filter(s => s.typeId !== '7')
                .map(s => [
                    effectiveBuildingType(s),
                    effectiveBuildingName(s)
                ])
            ).entries()
        ];

        buildingTypeOptions.splice(
            1,
            buildingTypeOptions.length - 1,

            ...buildingTypeOptions.slice(1).sort(
                (a, b) => a[1].localeCompare(b[1], 'de')
            )
        );

        const sortOptions = [
            ['vehiclesDesc', 'Fahrzeuganzahl ↓'],
            ['vehiclesAsc', 'Fahrzeuganzahl ↑'],
            ['nameAsc', 'Name A–Z'],
            ['nameDesc', 'Name Z–A'],
            ['levelDesc', 'Ausbaustufe ↓'],
            ['levelAsc', 'Ausbaustufe ↑'],
            ['missingDesc', 'Fehlende Ausbaustufen ↓'],
            ['personnelDesc', 'Personalanzahl ↓'],
            ['personnelAsc', 'Personalanzahl ↑']
        ];
        const entries = kind === 'stations'
        ? [
            [
                'stationCenter',
                'Leitstellenbereich',
                centerOptions
            ],
            [
                'station',
                'Aktivstatus',
                statusOptions
            ],
            [
                'stationType',
                'Gebäudetyp',
                buildingTypeOptions
            ],
            [
                'stationSort',
                'Sortierung',
                sortOptions
            ]
        ]
        : [
            [
                'center',
                'Aktivstatus',
                statusOptions
            ],
            [
                'own',
                'Eigener Bereich',
                [
                    ['all', 'Alle'],
                    ['yes', 'Ja'],
                    ['no', 'Nein']
                ]
            ]
        ];

        for (const [key, label, options] of entries) {
            const selectLabel =
                  document.createElement('label');

            selectLabel.textContent = `${label}: `;

            const select =
                  document.createElement('select');

            select.setAttribute('aria-label', label);

            for (const [value, text] of options) {
                const option =
                      document.createElement('option');

                option.value = value;
                option.textContent = text;

                select.append(option);
            }

            select.value = stationFilters[key];

            select.addEventListener('change', () => {
                stationFilters[key] = select.value;

                state.page = 0;
                render();
            });

            selectLabel.append(select);
            element.append(selectLabel);
        }

        return element;
    }

    function decorateStatusViews() {
        const c = $('#lssstat-content');

        if (!state.data || !c) return;

        if (statusState.message) {
            const notice =
                  document.createElement('div');

            notice.className =
                'notice' +
                (
                statusState.message.startsWith('FEHLER')
                ? ' error'
                : ''
            );

            notice.textContent = statusState.message;
            c.prepend(notice);
        }

        const disabled =
              actionManager.singleBusy ||
              statusState.needsReload ||
              state.writing ||
              state.loading ||
              Boolean(state.pending) ||
              state.writeNeedsRefresh;

        // ------------------------------------------
        // FAHRZEUGDETAILS
        // ------------------------------------------

        if (
            state.tab === 'vehicletypes' &&
            state.detail?.kind === 'vehicle'
        ) {
            const tableEl =
                  c.querySelector('.tablebox table');

            if (!tableEl) return;

            if (!readOnly) {
                const colgroup =
                      tableEl.querySelectorAll(
                          'colgroup col'
                      );

                [27, 25, 28, 9].forEach((w, i) => {
                    if (colgroup[i]) {
                        colgroup[i].style.width =
                            `${w}%`;
                    }
                });

                const col =
                      document.createElement('col');

                col.style.width = '11%';

                tableEl.querySelector('colgroup')
                    ?.append(col);

                const th =
                      document.createElement('th');

                th.textContent = 'FMS-Aktion';

                tableEl.querySelector('thead tr')
                    ?.append(th);
            }

            for (
                const tr of tableEl.querySelectorAll(
                    'tbody tr'
                )
            ) {
                const link = tr.querySelector(
                    'a[href^="/vehicles/"]'
                );

                const id = link
                ?.getAttribute('href')
                ?.match(/\/vehicles\/(\d+)/)?.[1];

                if (!id) continue;

                const vehicle = state.data.vehicleById.get(id);

                if (!vehicle) continue;

                const fms = Number(vehicle.status);
                const statusCell = tr.cells[1];

                if (
                    statusCell &&
                    fms !== 2 &&
                    fms !== 6
                ) {
                    statusCell.insertAdjacentHTML(
                        'beforeend',
                        `<div
                            class="muted"
                            style="font-size:13px"
                        >
                            Tatsächlich S${esc(fms)}
                        </div>`
                    );
                }

                if (readOnly) continue;
                const td =
                      document.createElement('td');

                if ([2, 6].includes(fms)) {
                    td.innerHTML = `
                        <button
                            type="button"
                            data-status-action-kind="vehicle"
                            data-status-action-id="${esc(id)}"
                            data-status-action-label="${
                                esc(vehicle.name)
                }"
                            data-status-action-target="${
                                fms === 6
                }"
                            ${
                                disabled
                        ? 'disabled' : ''
                }
                        >
                            ${
                                fms === 2
                        ? 'Auf S6'
                    : 'Auf S2'
                }
                        </button>
                    `;
                } else {
                    td.textContent =
                        'Nicht schaltbar';

                    td.className = 'muted';
                }

                tr.append(td);
            }
        }

        // ------------------------------------------
        // WACHEN UND LEITSTELLEN
        // ------------------------------------------

        if (
            state.tab === 'stations' ||
            state.tab === 'centers'
        ) {
            const tableEl =
                  c.querySelector('.tablebox table');

            if (!tableEl) return;
            // Zusätzliche CSS-Klasse für die breite Wachenliste
            if (state.tab === 'stations') {
                tableEl.classList.add('lssstat-stations-table');
            }

            tableEl.parentElement.before(
                statusFilterUI(state.tab)
            );

        }

        // Klickereignisse für die neuen Buttons
        if (readOnly) return;
        c.querySelectorAll('[data-status-action-kind]')
            .forEach(b => {
            b.addEventListener(
                'click',
                () => runStatusAction(b)
            );
        });
    }

    function bindBuildingActions(c) {
        // Filter in der Gebäudetyp-Detailansicht
        for (const [selector, property] of [
            ['#lssstat-building-center', 'buildingCenter'],
            ['#lssstat-building-status', 'buildingStatus'],
            ['#lssstat-building-size', 'buildingSize']
        ]) {
            c.querySelector(selector)
                ?.addEventListener('change', e => {
                state[property] = e.target.value;
                state.page = 0;
                state.buildingBulkPending = null;
                render();
            });
        }

        if (readOnly) return;

        // Massenaktion vorbereiten
        c.querySelectorAll('[data-building-bulk]')
            .forEach(button => {
            button.onclick = () => {
                beginBuildingBulk(
                    button.dataset.buildingBulk === 'on'
                );
            };
        });

        // Massenaktion abbrechen, bevor sie startet
        c.querySelector('#lssstat-building-cancel')
            ?.addEventListener('click', () => {
            state.buildingBulkPending = null;
            render();
        });

        // Bestätigte Massenaktion starten
        c.querySelector('#lssstat-building-confirm')
            ?.addEventListener(
            'click',
            executeBuildingBulk
        );

    }

    return { detailFilters, buildingTypeDetail, vehicleDetail, statusButton, decorateStatusViews, bindBuildingActions };
}
