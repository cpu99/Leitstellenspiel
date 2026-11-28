import { createPersonnelManager } from './modules/personnel.js';
import { createPersonnelViews } from './ui/views/personnel.js';
import { createTrailerManager, trailerCatalog, trailerStatus } from './modules/trailers.js';
import { createTrailerViews } from './ui/views/trailers.js';
import { createBuildingManager } from './modules/building-manager.js';
import { createVehicleManager } from './modules/vehicle-manager.js';
import { createStatusViews } from './ui/views/status.js';
import { createExtensionManager } from './modules/extensions.js';
import { createExtensionViews } from './ui/views/extensions.js';
import { createActionManager } from './services/action-manager.js';
import * as Statistics from './modules/statistics.js';
import { extStatus } from './modules/statistics.js';
import { renderOverview, renderStatisticsList } from './ui/views/statistics.js';
import css from './ui/styles.css';
import { createShell } from './ui/shell.js';
import { createPagination } from './ui/tables.js';
import { createSearchFilter } from './ui/filters.js';
import { createCharts } from './ui/charts.js';

import {
    loadPersonnelDefaults, loadTrailerPreferences
} from './core/storage.js';
import { fmt, esc } from './core/utils.js';

import {
    external, allPages
} from './core/api.js';
import { compile, createDataStore } from './core/datastore.js';
import { effectiveBuildingName } from './core/building-data.js';

(() => {
    'use strict';

    if (window.top !== window.self ||
        document.getElementById('lssstat-launcher')) return;

    const dataStore = createDataStore();

    const stationFilters = {
        station: 'all',
        stationCenter: 'all',
        stationType: 'all',
        stationSort: 'vehiclesDesc',

        center: 'all',
        own: 'all'
    };
    const statusState = { needsReload: false, message: '' };

    const state = {
        get data() { return dataStore.data; },
        tab: 'overview',
        detail: null,
        search: '',
        page: 0,
        charts: false,
        mode: 'absolute',
        center: 'all',
        openB: new Set(),
        openE: new Set(),
        loading: false,
        loadAbort: null,
        writing: false,
        stopWrite: false,
        writeNeedsRefresh: false,
        writeLog: [],
        pending: null,
        detailStatus: 'all',
        detailSort: 'name',
        buildingCenter: 'all',
        buildingStatus: 'all',
        buildingSize: 'all',
        personnelCenter: 'all',
        personnelType: 'all',
        personnelFilter: 'all',
        personnelTarget: null,
        personnelDefaults: loadPersonnelDefaults(),
        personnelDefaultsOpen: false,
        personnelPhase: 3,
        personnelPending: null,
        personnelMessage: '',
        buildingBulkPending: null
    };


    // Adapter für die noch nicht migrierten Fachansichten und den CSV-Export.
    const familyRows = () => Statistics.familyRows(state.data);
    const vehicleRows = () => Statistics.vehicleRows(state.data);
    const chartData = (org, kind) => Statistics.chartData(state.data, org, kind);
    const selectedExtensions = () => Statistics.selectedExtensions(state.data, state.center);
    const extGroups = () => Statistics.extGroups(state.data, state.center);
    const compareStations = (a, b) => Statistics.compareStations(a, b, stationFilters.stationSort);
    const stationFilterMatches = s => Statistics.stationFilterMatches(s, stationFilters);
    const centerFilterMatches = c => Statistics.centerFilterMatches(c, stationFilters);

    const { root, $, progress, clearSearch } = createShell({
        css, state, render, load, exportCSV,
        onSearchChange: () => { trailerUI.pending = null; }
    });
    const { pageRows } = createPagination(state);
    const filter = createSearchFilter(state);
    const { charts, bindCharts } = createCharts({ state, root, chartData });
    const actionManager = createActionManager({ state, render, needsReload: () => statusState.needsReload });
    const buildingManager = createBuildingManager({ state, dataStore, statusState, actionManager, render, progress,
        scrollToTop: () => { $('#lssstat-content').scrollTop = 0; } });
    const vehicleManager = createVehicleManager({ state, dataStore, statusState });
    const { detailFilters, buildingTypeDetail, vehicleDetail, statusButton, decorateStatusViews, bindBuildingActions } = createStatusViews({
        state, statusState, stationFilters, actionManager, buildingManager, vehicleManager, pageRows, $, render
    });
    const extensionManager = createExtensionManager({ state, dataStore, actionManager, render, progress });
    const { extOverview, extDetail, writeDialog, bindExtensions } = createExtensionViews({
        state, pageRows, detailFilters, render, clearSearch, extensionManager
    });


    const trailerUI = {
        prefs: loadTrailerPreferences(),
        open: false, center: 'all', type: 'all', status: 'all',
        pending: null, message: ''
    };


    const scrollToTop = () => { $('#lssstat-content').scrollTop = 0; };
    const personnelManager = createPersonnelManager({ state, dataStore, actionManager, render, progress, scrollToTop });
    const { personnelRows, personnelDesiredTarget } = personnelManager;
    const { personnelView, bindPersonnel } = createPersonnelViews({ state, actionManager, personnelManager, pageRows, render });
    const trailerManager = createTrailerManager({ state, trailerUI, statusState, actionManager, dataStore, render, progress, scrollToTop });
    const { trailerAnalysis, trailerFiltered } = trailerManager;
    const { trailerView, bindTrailers } = createTrailerViews({ state, trailerUI, trailerManager, pageRows, render });

    // ==========================================
    // DATEN LADEN
    // ==========================================

    async function load() {
        if (state.loading || state.writing || actionManager.singleBusy) return;
        trailerUI.pending = null;

        state.loading = true;
        state.loadAbort = new AbortController();

        $('#lssstat-load').disabled = true;
        $('#lssstat-cancel').disabled = false;

        progress('Lade ...');

        try {
            const meta = await Promise.allSettled([
                external(
                    'https://api.lss-manager.de/de_DE/buildings'
                ),
                external(
                    'https://api.lss-manager.de/de_DE/vehicles'
                )
            ]);

            const bm =
                  meta[0].status === 'fulfilled'
            ? meta[0].value
            : {};

            const vm =
                  meta[1].status === 'fulfilled'
            ? meta[1].value
            : {};

            const b = await allPages(
                'buildings',
                state.loadAbort.signal,
                progress
            );

            const v = await allPages(
                'vehicles',
                state.loadAbort.signal,
                progress
            );

            if (state.loadAbort.signal.aborted) {
                throw Error('Abgebrochen');
            }

            const d = compile(b, v, bm, vm);

            if (
                meta.some(x => x.status === 'rejected')
            ) {
                d.warnings.push(
                    'Metadaten teilweise nicht geladen. ' +
                    'Erweiterungen ohne eindeutige Zuordnung ' +
                    'sind nicht schaltbar.'
                );
            }

            if (d.missing) {
                d.warnings.push(
                    `${fmt(d.missing)} Fahrzeuge ohne bekannte Wache.`
       );
            }

            dataStore.replace(d);
            state.writeNeedsRefresh = false;
            statusState.needsReload = false;
            statusState.message = '';
            trailerUI.message = '';
            state.pending = null;
            state.personnelPending = null;
            state.buildingBulkPending = null;
            const groups = new Set(trailerCatalog(d).groups.map(g => g.key));
            if (!groups.has(trailerUI.type)) trailerUI.type = 'all';
            if (!d.centers.some(c => c.id === trailerUI.center)) trailerUI.center = 'all';
            state.detail = null;
            state.page = 0;

            state.openB.clear();
            state.openE.clear();

            clearSearch();

            progress(
                `Fertig: ${fmt(d.buildings)} Gebäude, ` +
                `${fmt(d.vehicles)} Fahrzeuge`
     );

            state.loading = false;
            render();

        } catch (e) {
            progress('Fehler: ' + e.message);

            $('#lssstat-content').insertAdjacentHTML(
                'afterbegin',
                `<div class="notice error">
         ${esc(e.message)} –
         vorherige Statistik bleibt erhalten.
       </div>`
     );

        } finally {
            state.loading = false;
            state.loadAbort = null;

            $('#lssstat-load').disabled = false;
            $('#lssstat-cancel').disabled = true;
        }
    }

    // ==========================================
    // TABS UND TABELLEN
    // ==========================================

    const tabs = [
        ['overview', 'Übersicht'],
        ['buildingtypes', 'Gebäudetypen'],
        ['vehicletypes', 'Fahrzeugtypen'],
        ['extensions', 'Erweiterungen'],
        ['stations', 'Einzelne Wachen'],
        ['personnel', 'Personalverwaltung'],
        ['trailers', 'Anhängerzuweisung'],
        ['centers', 'Leitstellenbereiche']
    ];

    // ==========================================
    // HAUPTANSICHT
    // ==========================================

    function render() {
        const content = $('#lssstat-content');

        $('.tabs').innerHTML = tabs.map(
            ([id, n]) => `
       <button
         data-tab="${id}"
         class="${state.tab === id ? 'active' : ''}"
         ${state.writing || actionManager.singleBusy ? 'disabled' : ''}
       >${n}</button>
     `
   ).join('');

        $('#lssstat-export').disabled =
            !state.data ||
            state.tab === 'overview' ||
            state.writing;

        $('#lssstat-load').disabled =
            state.loading || state.writing || actionManager.singleBusy;

        if (!state.data) {
            content.innerHTML = `
       <div class="notice">
         Klicke auf „Daten laden / aktualisieren“.
       </div>
     `;

            bind();
            return;
        }

        const d = state.data;

        let html = d.warnings.map(w => `
     <div class="notice">
       ${esc(w)}
     </div>
   `).join('');

        if (state.writing) {
            html += `
       <div class="notice">
         Änderungen laufen …
         <button id="lssstat-stop">
           Nach aktueller Anfrage stoppen
         </button>
       </div>
     `;
        }

        if (state.writeLog.length) {
            html += `
       <details>
         <summary>
           Änderungsprotokoll
           (${state.writeLog.length})
         </summary>
         <pre>${esc(
                state.writeLog.slice(-100).join('\n')
            )}</pre>
       </details>
     `;
        }

        if (state.pending) {
            html += writeDialog();
        }
        // Personal- und Anhängerverwaltung
        if (state.tab === 'trailers') {
            html += trailerView();
        } else if (state.tab === 'personnel') {
            html += personnelView();

            // Gebäudetyp-Detailansicht
        } else if (
            state.tab === 'buildingtypes' &&
            state.detail?.kind === 'building'
        ) {
            html += buildingTypeDetail();

            // Fahrzeugdetailansicht
        } else if (
            state.tab === 'vehicletypes' &&
            state.detail?.kind === 'vehicle'
        ) {
            html += vehicleDetail();

            // Erweiterungsdetailansicht
        } else if (
            state.tab === 'extensions' &&
            state.detail?.kind === 'extension'
        ) {
            html += extDetail();

            // Hauptübersicht
        } else if (state.tab === 'overview') {
            html += renderOverview(d);

        } else if (state.tab === 'extensions') {
            html += extOverview();

        } else {
            html += renderStatisticsList({
                state, stationFilters: stationFilters, charts, filter, pageRows,
                effectiveBuildingName, statusButton
            });
        }

        content.innerHTML = html;
        bind();
        decorateStatusViews();
    }

    // ==========================================
    // BUTTONS UND INTERAKTIONEN
    // ==========================================

    function bind() {
        const c = $('#lssstat-content');
        if (state.tab === 'trailers') bindTrailers(c);

        if (state.tab === 'personnel') bindPersonnel(c);

        $('.tabs')
            .querySelectorAll('[data-tab]')
            .forEach(b => {
            b.onclick = () => {
                state.tab = b.dataset.tab;
                state.detail = null;
                state.pending = null;
                state.buildingBulkPending = null;
                state.personnelPending = null;
                trailerUI.pending = null;
                state.page = 0;
                clearSearch();
                render();
            };
        });
        c.querySelector('#lssstat-detail-status')
            ?.addEventListener('change', e => {
            state.detailStatus = e.target.value;
            state.page = 0;
            render();
        });

        c.querySelector('#lssstat-detail-sort')
            ?.addEventListener('change', e => {
            state.detailSort = e.target.value;
            state.page = 0;
            render();
        });
        c.querySelector('#lssstat-charts')
            ?.addEventListener('click', () => {
            state.charts = !state.charts;
            render();
        });

        c.querySelectorAll('[data-mode]')
            .forEach(b => {
            b.onclick = () => {
                state.mode = b.dataset.mode;
                render();
            };
        });

        c.querySelectorAll('[data-step]')
            .forEach(b => {
            b.onclick = () => {
                state.page += Number(b.dataset.step);
                render();
                c.scrollTop = 0;
            };
        });
        c.querySelectorAll('[data-page]').forEach(button => {
            button.onclick = () => {
                state.page = Number(button.dataset.page);
                render();
                c.scrollTop = 0;
            };
        });

        // ==========================================
        // GEBÄUDETYP-DETAILANSICHT – INTERAKTIONEN
        // ==========================================

        // Gebäudetyp öffnen
        c.querySelectorAll('[data-building-detail]')
            .forEach(b => {
            b.onclick = () => {
                state.detail = {
                    kind: 'building',
                    id: b.dataset.buildingDetail,
                    name: b.textContent.trim()
                };

                state.page = 0;
                state.buildingCenter = 'all';
                state.buildingStatus = 'all';
                state.buildingSize = 'all';
                state.buildingBulkPending = null;

                clearSearch();
                render();
            };
        });

        bindBuildingActions(c);

        // Kleinwachen aufklappen
        c.querySelectorAll('[data-building]')
            .forEach(b => {
            b.onclick = () => {
                const k = b.dataset.building;

                if (state.openB.has(k)) {
                    state.openB.delete(k);
                } else {
                    state.openB.add(k);
                }

                render();
            };
        });

        // Fahrzeugtyp öffnen
        c.querySelectorAll('[data-vehicle]')
            .forEach(b => {
            b.onclick = () => {
                state.detail = {
                    kind: 'vehicle',
                    id: b.dataset.vehicle,
                    name: b.textContent.trim()
                };

                state.page = 0;
                clearSearch();
                state.detailStatus = 'all';
                state.detailSort = 'name';
                render();
            };
        });

        c.querySelector('#lssstat-back')
            ?.addEventListener('click', () => {
            state.detail = null;
            state.pending = null;
            state.buildingBulkPending = null;
            state.page = 0;
            clearSearch();
            render();
        });

        bindExtensions(c);

        c.querySelector('#lssstat-stop')
            ?.addEventListener('click', () => {
            if (!actionManager.stop()) return;
            progress(
                'Wird nach aktueller Anfrage angehalten …'
            );
        });

        bindCharts();
    }

    // ==========================================
    // CSV-EXPORT
    // ==========================================

    function exportCSV() {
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

            rows = filter(familyRows()).map(r => [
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

                rows = filter(vehicleRows()).map(r => [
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

                const ex = selectedExtensions().find(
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

                rows = extGroups().flatMap(g =>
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

            rows = filter(d.stations).filter(stationFilterMatches)
                .sort(compareStations)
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
            const analysis = trailerAnalysis(d);
            heads = ['ID','Anhänger','Typ','Wache','Ist-Zugfahrzeug-ID','Zufällig','Status','Kein freies Zugfahrzeug','Vorschlag'];
            rows = trailerFiltered(analysis).map(r => [r.v.id,r.v.name,r.group.type,r.station?.name,r.v.assignment.tow,
                                                       r.v.assignment.random === null ? '' : r.v.assignment.random ? 'ja' : 'nein',trailerStatus[r.status],r.noTow?'ja':'nein',
                                                       r.proposal?.random?'Zufällig':r.proposal?.tow ?? '']);
        } else if (state.tab === 'personnel') {
            heads = ['ID','Wache','Gebäudetyp','Personal Ist','Personal Soll','Gewünschtes Soll','Automatische Werbung','Werbephase'];
            rows = personnelRows().map(r => [r.id,r.name,effectiveBuildingName(r),r.personal,r.personalTarget,
                                             personnelDesiredTarget(r),r.hiringAutomatic === null ? '' : r.hiringAutomatic ? 'ja' : 'nein',r.hiringPhase]);
        } else if (state.tab === 'centers') {
            heads = [
                'ID',
                'Leitstelle',
                'Gebäude',
                'Fahrzeuge'
            ];

            rows = filter(d.centers).filter(centerFilterMatches).map(c => [
                c.id,
                c.name,
                c.buildings,
                c.vehicles
            ]);
        }

        const csv = '\ufeff' +
              [heads, ...rows].map(r =>
                                   r.map(x =>
                                         '"' +
                                         String(x ?? '').replace(/"/g, '""') +
                                         '"'
                                        ).join(';')
                                  ).join('\r\n');

        const url = URL.createObjectURL(
            new Blob([csv], {
                type: 'text/csv;charset=utf-8'
            })
        );

        const a = document.createElement('a');
        a.href = url;

        a.download =
            `LSS_Statistik_${state.tab}_` +
            `${new Date().toISOString().slice(0, 10)}.csv`;

        document.body.append(a);
        a.click();
        a.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );
    }


    render();
})();
