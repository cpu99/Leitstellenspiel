import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, createDataStore } from '../src/core/datastore.js';
import * as Statistics from '../src/modules/statistics.js';
import { createTrailerManager } from '../src/modules/trailers.js';
import { createPersonnelManager } from '../src/modules/personnel.js';
import { createSearchFilter } from '../src/ui/filters.js';
import { buildCSV, downloadCSV } from '../src/services/export.js';

function fixture() {
    const ext = { type_id: 9, caption: 'Ausbau', available: true, enabled: true };
    const buildings = [
        { id: 1, caption: 'Leitstelle', building_type: 7, enabled: true, generate_own_missions: false },
        { id: 2, caption: 'Wache "Nord"; A', building_type: 0, level: 2, leitstelle_building_id: 1,
            enabled: true, personal_count: 20, personal_count_target: 30, hiring_automatic: false, hiring_phase: 0, extensions: [ext] }
    ];
    const vehicles = [
        { id: 10, building_id: 2, vehicle_type: 4, fms_real: 2, tractive_random: false, caption: 'Zug' },
        { id: 11, building_id: 2, vehicle_type: 5, fms_real: 6, tractive_random: false, caption: 'Anhänger' }
    ];
    const bm = { 0: { caption: 'Feuerwache', maxLevel: 20, extensions: [{ caption: 'Ausbau' }] }, 7: { caption: 'Leitstelle' } };
    const vm = { 4: { caption: 'LF', isTrailer: false }, 5: { caption: 'Anhänger', isTrailer: true, tractiveVehicles: [4] } };
    const store = createDataStore();
    const load = () => store.replace(compile(buildings, vehicles, bm, vm));
    load();
    const state = { get data() { return store.data; }, tab: 'overview', search: '', center: 'all',
        personnelDefaults: { 0: 200 }, personnelCenter: 'all', personnelType: 'all', personnelFilter: 'all', personnelTarget: null };
    const stationFilters = { station: 'all', stationCenter: 'all', stationType: 'all', stationSort: 'vehiclesDesc', center: 'all', own: 'all' };
    const trailerUI = { prefs: { 'Feuerwehr:5': 'any' }, center: 'all', type: 'all', status: 'all' };
    const trailerManager = createTrailerManager({ state, trailerUI, dataStore: store });
    const personnelManager = createPersonnelManager({ state, dataStore: store });
    const statistics = Statistics.createStatisticsCache(store);
    return { store, load, state, stationFilters, trailerUI, trailerManager, personnelManager, statistics, filter: createSearchFilter(state) };
}

test('Performance: Store-Revision steigt für alle zentralen Änderungswege', () => {
    const f = fixture(), s = f.store, site = s.data.extensions[0].sites[0];
    for (const change of [
        () => s.updateBuildingStatus('2', 'enabled', false),
        () => s.updateVehicleStatus('10', 6),
        () => s.updateExtension(site, { available: true, enabled: false }),
        () => s.updatePersonnel('2', { personal_count_target: 100 }),
        () => s.updateTrailerAssignment('11', { tow: '10', random: false }),
        f.load
    ]) {
        const before = s.revision; change(); assert.equal(s.revision, before + 1);
    }
    const before = s.revision;
    assert.throws(() => s.updateVehicleStatus('missing', 6));
    assert.equal(s.revision, before);
});

test('Performance: Statistik-Cache liefert aktuelle Zähler nach Status- und Erweiterungsänderung', () => {
    const { store, statistics: c, load } = fixture();
    let d = store.data;
    const v = c.vehicleRows(d), b = c.familyRows(d), chart = c.chartData(d, 'Feuerwehr', 'vehicletypes');
    assert.equal(c.vehicleRows(d), v); assert.equal(c.familyRows(d), b);
    assert.equal(c.chartData(d, 'Feuerwehr', 'vehicletypes'), chart);
    assert.notEqual(c.chartData(d, 'Polizei', 'vehicletypes'), chart);
    assert.deepEqual(v, Statistics.vehicleRows(d));
    store.updateVehicleStatus('10', 6);
    assert.notEqual(c.vehicleRows(d), v);
    assert.equal(c.vehicleRows(d).find(r => r.id === '4').status6, 1);
    store.updateExtension(d.extensions[0].sites[0], { available: true, enabled: false });
    assert.equal(c.familyRows(d).find(r => r.key === 'fire').active, 0);
    // Mutating the local extension index must not mutate the source API snapshot.
    assert.equal(d.rawExtensionsByBuilding.get('2')[0].enabled, false);
    load(); d = store.data;
    assert.equal(d.rawExtensionsByBuilding.get('2')[0].enabled, true);
    assert.equal(c.vehicleRows(d).find(r => r.id === '4').status2, 1);
    assert.equal(c.familyRows(d).find(r => r.key === 'fire').active, 1);
});

test('Performance: Anhänger-Cache bleibt bei Suche erhalten und invalidiert Regeln, Zuweisung und Neuladen', () => {
    const f = fixture(), m = f.trailerManager;
    let a = m.trailerAnalysis(f.store.data);
    assert.equal(a.rows[0].proposal.tow, '10');
    f.state.search = 'unbekannt';
    assert.deepEqual(m.trailerFiltered(a), []);
    assert.equal(m.trailerAnalysis(f.store.data), a);
    f.trailerUI.prefs['Feuerwehr:5'] = 'random';
    let b = m.trailerAnalysis(f.store.data);
    assert.notEqual(b, a); assert.equal(b.rows[0].proposal.random, true);
    f.trailerUI.prefs = { 'Feuerwehr:5': 'any' };
    a = m.trailerAnalysis(f.store.data);
    f.store.updateTrailerAssignment('11', { tow: '10', random: false });
    b = m.trailerAnalysis(f.store.data);
    assert.notEqual(b, a); assert.equal(b.rows[0].status, 'correct'); assert.equal(b.rows[0].proposal, null);
    f.load(); assert.equal(m.trailerAnalysis(f.store.data).rows[0].status, 'missing');
});

test('Export: alle 9 Varianten einschließlich Detailansichten und CSV-Maskierung', () => {
    const f = fixture(), { state, store } = f;
    const cases = [
        ['buildingtypes', null, '"Feuerwachen";"1";"2";"20";"1";"1";"0"'],
        ['vehicletypes', null, '"LF";"1";"1";"0";"1"'],
        ['vehicletypes', {kind:'vehicle',id:'4'}, '"10";"Zug";"LF";"2";"Wache ""Nord""; A"'],
        ['extensions', null, '"Feuerwehr";"Feuerwachen";"Ausbau";"1";"1"'],
        ['extensions', {kind:'extension',id:store.data.extensions[0].key}, '"Ausbau";"Wache ""Nord""; A";"2";"1";"Aktiv"'],
        ['stations', null, '"2";"Wache ""Nord""; A";"Feuerwache";"nein";"2";"20";"18";"20";"2"'],
        ['trailers', null, '"11";"Anhänger";"Anhänger";"Wache ""Nord""; A";"";"nein";"Nicht zugewiesen";"nein";"10"'],
        ['personnel', null, '"2";"Wache ""Nord""; A";"Feuerwache";"20";"30";"200";"nein";"0"'],
        ['centers', null, '"1";"Leitstelle";"1";"2"']
    ];
    for (const [tab, detail, row] of cases) {
        state.tab = tab; state.detail = detail;
        const csv = buildCSV(f);
        assert.ok(csv.startsWith('\ufeff'), tab); assert.ok(csv.includes('\r\n'), tab);
        assert.ok(csv.split('\r\n').includes(row), `${tab}: ${csv}`);
    }
    state.tab = 'overview'; assert.equal(buildCSV(f), undefined);
});

test('Export: Suche und bestätigte Änderungen wirken sofort auf den Export', () => {
    const f = fixture(); f.state.tab = 'vehicletypes'; f.state.search = 'LF';
    let csv = buildCSV(f); assert.doesNotMatch(csv, /Anhänger/); assert.match(csv, /"LF";"1";"1";"0"/);
    f.store.updateVehicleStatus('10', 6);
    csv = buildCSV(f); assert.match(csv, /"LF";"1";"0";"1"/);
});

test('Export: Download behält Dateinamen, Inhalt und URL-Freigabe', async t => {
    const calls = [];
    const anchor = { click: () => calls.push('click'), remove: () => calls.push('remove') };
    const old = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { configurable: true, value: {
        createElement: tag => { assert.equal(tag, 'a'); return anchor; }, body: { append: a => assert.equal(a, anchor) }
    } });
    t.after(() => old ? Object.defineProperty(globalThis, 'document', old) : delete globalThis.document);
    let blob;
    t.mock.method(URL, 'createObjectURL', b => { blob = b; return 'blob:test'; });
    t.mock.method(URL, 'revokeObjectURL', url => calls.push(url));
    t.mock.method(globalThis, 'setTimeout', (callback, ms) => { assert.equal(ms, 1000); callback(); });
    downloadCSV(undefined, 'overview'); assert.deepEqual(calls, []);
    downloadCSV('\ufeff"Test"', 'stations');
    assert.equal(anchor.href, 'blob:test'); assert.match(anchor.download, /^LSS_Statistik_stations_\d{4}-\d{2}-\d{2}\.csv$/);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), new TextEncoder().encode('\ufeff"Test"'));
    assert.deepEqual(calls, ['click', 'remove', 'blob:test']);
});
