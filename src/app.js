import { changeTableSort } from './ui/sort-definitions.js';
import { createStatusViews } from './ui/views/status.js';
import { createExtensionViews } from './ui/views/extensions.js';
import { createStatisticsCache } from './modules/statistics.js';
import { buildCSV, downloadCSV } from './services/export.js';
import { renderOverview, renderStatisticsList } from './ui/views/statistics.js';
import { createShell } from './ui/shell.js';
import { createLogState, renderActionLog } from './ui/action-log.js';
import { createPagination } from './ui/tables.js';
import { createSearchFilter, fitToolbarSelects } from './ui/filters.js';
import { createCharts } from './ui/charts.js';

import { fmt, esc } from './core/utils.js';

import {
    external, allPages
} from './core/api.js';
import { compile, createDataStore } from './core/datastore.js';
import { effectiveBuildingName } from './core/building-data.js';

export function startApp(options) {
    'use strict';
    const { css, management = null } = options;

    if (window.top !== window.self ||
        document.getElementById('lssstat-launcher')) return;

    const dataStore = createDataStore();

    const stationFilters = {
        station: 'all',
        stationCenter: 'all',
        stationType: 'all',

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
        batchProgress: null,
        pending: null,
        detailStatus: 'all',
        tableSort: Object.create(null),
        buildingCenter: 'all',
        buildingStatus: 'all',
        buildingSize: 'all',
        personnelCenter: 'all',
        personnelType: 'all',
        personnelFilter: 'all',
        personnelTarget: null,
        personnelDefaults: management?.loadPersonnelDefaults() ?? {},
        personnelDefaultsOpen: false,
        personnelPhase: null, // Default follows confirmed premium status until explicitly chosen.
        personnelPending: null,
        personnelMessage: '',
        buildingBulkPending: null
    };


    const statistics = createStatisticsCache(dataStore);
    const chartData = (org, kind) => statistics.chartData(state.data, org, kind);

    const { root, $, progress, clearSearch, renderBatchProgress } = createShell({
        css, state, render, load, exportCSV,
        title: management ? 'LSS Verwaltungs-Dashboard' : 'LSS Statistik-Dashboard (nur lesend)',
        onSearchChange: () => { trailerUI.pending = null; }
    });
    const { pageRows } = createPagination(state);
    const filter = createSearchFilter(state);
    const { charts, bindCharts } = createCharts({ state, root, chartData });
    const actionManager = management?.createActionManager({ state, render, needsReload: () => statusState.needsReload }) ?? { singleBusy: false };
    const buildingManager = management?.createBuildingManager({ state, dataStore, statusState, actionManager, render, progress,
        scrollToTop: () => { $('#lssstat-content').scrollTop = 0; } });
    const vehicleManager = management?.createVehicleManager({ state, dataStore, statusState });
    const { detailFilters, buildingTypeDetail, vehicleDetail, statusButton, decorateStatusViews, bindBuildingActions } = createStatusViews({
        readOnly: !management, state, statusState, stationFilters, actionManager, buildingManager, vehicleManager, pageRows, $, render
    });
    const extensionManager = management?.createExtensionManager({ state, dataStore, actionManager, render, progress });
    const { extOverview, extDetail, writeDialog, bindExtensions } = createExtensionViews({
        readOnly: !management, state, pageRows, detailFilters, render, clearSearch, extensionManager
    });


    const trailerUI = {
        prefs: management?.loadTrailerPreferences() ?? {},
        open: false, center: 'all', type: 'all', status: 'all',
        pending: null, message: ''
    };


    const scrollToTop = () => { $('#lssstat-content').scrollTop = 0; };
    const personnelManager = management?.createPersonnelManager({ state, dataStore, actionManager, render, progress, scrollToTop });
    const { personnelView, bindPersonnel } = management?.createPersonnelViews({ state, actionManager, personnelManager, pageRows, render }) ?? {};
    const { personnelAssignmentView, bindPersonnelAssignment } = management?.createPersonnelAssignmentViews({ state, pageRows, render, dataRevision:()=>dataStore.revision,
        refreshPersonnelCounts: async (shouldStop=()=>false) => {
            const before=dataStore.data;
            const controller=new AbortController();
            const buildings=await allPages('buildings',controller.signal,()=>{if(shouldStop())controller.abort();});
            if(shouldStop())throw Error('Abgebrochen');
            if(dataStore.data!==before)throw Error('Datenbestand geändert');
            return dataStore.refreshPersonnelCounts(buildings);
        } }) ?? {};
    const { purchaseView, bindPurchase } = management?.createPurchaseViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    const { expansionView, bindExpansion } = management?.createExpansionViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    const { extensionBuildView, bindExtensionBuild } = management?.createExtensionBuildViews?.({ state, dataStore, actionManager, pageRows, render }) ?? {};
    let extensionBuildMode = false;
    const trailerManager = management?.createTrailerManager({ state, trailerUI, statusState, actionManager, dataStore, render, progress, scrollToTop });
    const { trailerView, bindTrailers } = management?.createTrailerViews({ state, trailerUI, trailerManager, pageRows, render }) ?? {};

    // ==========================================
    // DATEN LADEN
    // ==========================================

    async function load() {
        if (state.loading || state.writing || actionManager.singleBusy) return;
        trailerUI.pending = null;

        state.batchProgress = null;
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
                    'Metadaten teilweise nicht geladen. ' + (management
                    ? 'Erweiterungen ohne eindeutige Zuordnung sind nicht schaltbar.'
                    : 'Typbezeichnungen können unvollständig sein.')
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
            if (management) {
                const groups = new Set(management.trailerCatalog(d).groups.map(g => g.key));
                if (!groups.has(trailerUI.type)) trailerUI.type = 'all';
                if (!d.centers.some(c => c.id === trailerUI.center)) trailerUI.center = 'all';
            }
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
        ...(management ? [['personnel', 'Personalwerbung'], ['personnel-assignment', 'Personalzuweisung'], ['trailers', 'Anhängerzuweisung'], ['expansion', 'Wachenausbau'], ['purchase', 'Fahrzeugbeschaffung']] : []),
        ['centers', 'Leitstellenbereiche']
    ];

    // ==========================================
    // HAUPTANSICHT
    // ==========================================

    let lastNavigationHTML;
    const actionLogs = createLogState();
    let lastWriteLog = null, writeLogGeneration = 0;

    function render() {
        renderBatchProgress();
        const content = $('#lssstat-content');
        actionLogs.capture(content);
        if (lastWriteLog !== state.writeLog) {
            lastWriteLog = state.writeLog;
            writeLogGeneration++;
        }

        const navigation = $('.tabs');
        const navigationHTML = tabs.map(
            ([id, n]) => `
       <button
         data-tab="${id}"
         class="${state.tab === id ? 'active' : ''}"
         ${state.writing || actionManager.singleBusy ? 'disabled' : ''}
       >${n}</button>
     `
   ).join('');
        if (lastNavigationHTML !== navigationHTML) {
            navigation.innerHTML = navigationHTML;
            lastNavigationHTML = navigationHTML;
        }

        $('#lssstat-export').disabled =
            !state.data ||
            state.tab === 'overview' ||
            state.tab === 'personnel-assignment' || state.tab === 'expansion' || state.tab === 'purchase' ||
            (state.tab === 'extensions' && extensionBuildMode) || state.writing;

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

        if (management && state.writing) {
            html += `
       <div class="notice">
         Änderungen laufen …
         <button id="lssstat-stop">
           Nach aktueller Anfrage stoppen
         </button>
       </div>
     `;
        }

        if (management && state.writeLog.length) {
            html += renderActionLog({ id:'lssstat-write-log', generation:writeLogGeneration,
                entries:state.writeLog, label:'Ereignisprotokoll', defaultOpen:state.batchProgress?.label?.startsWith('Personal') || state.batchProgress?.label==='Erweiterungen bauen' });
        }

        if (management && state.pending) {
            html += writeDialog();
        }
        if (extensionBuildView && state.tab === 'extensions') {
            const lock = state.loading || state.writing || state.pending || actionManager.singleBusy ? 'disabled' : '';
            html += '<div class="toolbar"><button data-ext-mode="manage" '+lock+' class="'+(!extensionBuildMode?'primary':'')+'">Aktivieren / Deaktivieren</button><button data-ext-mode="build" '+lock+' class="'+(extensionBuildMode?'primary':'')+'">Erweiterungen bauen</button></div>';
        }
        // Personal- und Anhängerverwaltung
        if (extensionBuildView && state.tab === 'extensions' && extensionBuildMode) {
            html += extensionBuildView();
        } else if (management && state.tab === 'trailers') {
            html += trailerView();
        } else if (management && state.tab === 'personnel') {
            html += personnelView();
        } else if (management && state.tab === 'purchase') {
            html += purchaseView?.() ?? '';
        } else if (management && state.tab === 'expansion') {
            html += expansionView?.() ?? '';
        } else if (management && state.tab === 'personnel-assignment') {
            html += personnelAssignmentView();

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
                effectiveBuildingName, statusButton, statistics
            });
        }

        content.innerHTML = html;
        fitToolbarSelects(content);
        actionLogs.restore(content);
        bind();
        decorateStatusViews();
    }

    // ==========================================
    // BUTTONS UND INTERAKTIONEN
    // ==========================================

    function bind() {
        const c = $('#lssstat-content');
        if (management && state.tab === 'trailers') bindTrailers(c);
        if (management && state.tab === 'purchase' && state.data) bindPurchase?.(c);
        if (management && state.tab === 'expansion' && state.data) bindExpansion?.(c);
        if (extensionBuildView && state.tab === 'extensions' && state.data) {
            if (extensionBuildMode) bindExtensionBuild(c);
            c.querySelectorAll('[data-ext-mode]').forEach(b=>b.onclick=()=>{
                if(state.loading||state.writing||state.pending||actionManager.singleBusy)return;
                extensionBuildMode=b.dataset.extMode==='build';state.detail=null;state.page=0;render();
            });
        }

        if (management && state.tab === 'personnel') bindPersonnel(c);
        if (management && state.tab === 'personnel-assignment' && state.data) bindPersonnelAssignment(c);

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

        c.querySelectorAll('[data-sort-table][data-sort-key]').forEach(button => {
            button.onclick = () => {
                const { sortTable, sortKey } = button.dataset;
                if (changeTableSort(state, sortTable, sortKey)) {
                    render();
                    c.scrollTop = 0;
                    // Restore keyboard focus after replacing the table markup.
                    [...c.querySelectorAll('[data-sort-table][data-sort-key]')]
                        .find(b => b.dataset.sortTable === sortTable && b.dataset.sortKey === sortKey)?.focus();
                }
            };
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

        if (management) c.querySelector('#lssstat-stop')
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
        if (state.tab === 'personnel-assignment' || state.tab === 'expansion' || state.tab === 'purchase' || (state.tab === 'extensions' && extensionBuildMode)) return;
        const csv = buildCSV({ state, stationFilters, filter, personnelManager, trailerManager, statistics });
        downloadCSV(csv, state.tab);
    }


    render();
}
