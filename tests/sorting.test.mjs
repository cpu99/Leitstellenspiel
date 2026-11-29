import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSortValues, nextSort, sortRows } from '../src/core/sorting.js';
import { tableSorting, changeTableSort, sortingDefinition } from '../src/ui/sort-definitions.js';
import { table, createPagination } from '../src/ui/tables.js';

const names = rows => rows.map(r => r.name);
test('Sorting: natural German ordering, numbers, composite keys and missing values', () => {
    assert.ok(compareSortValues('Wache 2', 'Wache 10') < 0);
    assert.ok(compareSortValues(2, 10, 'desc') > 0);
    assert.ok(compareSortValues([4, 1], [4, 3]) < 0);
    for (const dir of ['asc', 'desc']) {
        for (const value of [undefined, null, '', NaN]) assert.ok(compareSortValues(value, 0, dir) > 0);
    }
    assert.ok(compareSortValues([0, null], [0, 1], 'desc') > 0);
});
test('Sorting: click cycle and separate persistent table states', () => {
    const state = { page: 8 };
    assert.ok(changeTableSort(state, 'stations', 'Fahrzeuge'));
    assert.equal(state.page, 0);
    assert.deepEqual(state.tableSort.stations, { key:'Fahrzeuge', direction:'asc' });
    changeTableSort(state, 'centers', 'Gebäude');
    changeTableSort(state, 'stations', 'Fahrzeuge');
    assert.equal(state.tableSort.stations.direction, 'desc');
    changeTableSort(state, 'stations', 'Fahrzeuge');
    assert.equal(state.tableSort.stations, null);
    assert.equal(state.tableSort.centers.direction, 'asc');
    assert.equal(changeTableSort(state, 'stations', 'Zusammensetzung'), false);
    assert.equal(changeTableSort(state, 'overview', 'Name'), false);
    assert.deepEqual(nextSort({key:'x',direction:'desc'},'y'), {key:'y',direction:'asc'});
});
test('Sorting: filtered array sorted before pagination, no mutation or repeated key computation', () => {
    const state = { page: 0 };
    const rows = Array.from({length: 240}, (_, i) => ({name:`Wache ${240-i}`, vehicles:i}));
    const original = rows.slice();
    const sorting = tableSorting(state,'stations');
    const {items} = createPagination(state).pageRows(sorting.rows(rows.filter(r=>r.vehicles % 2===0)));
    assert.equal(items[0].name,'Wache 2');
    assert.deepEqual(rows,original);
    let reads=0;
    sortRows(rows,{name:r=>{reads++;return r.name;}},null,{key:'name',direction:'asc'});
    assert.equal(reads,rows.length);
});
test('Sorting: all nine schemas and requested default columns', () => {
    const data={centers:[], byBuilding:new Map(), byId:new Map()};
    for (const [id,key,direction] of [
        ['buildingtypes','Gebäude','desc'], ['building-detail','Wache','asc'],
        ['vehicletypes','Gesamt','desc'], ['vehicle-detail','Fahrzeug','asc'],
        ['extension-detail','Wache','asc'], ['stations','Wache','asc'], ['personnel','Wache','asc'],
        ['trailers','Wache','asc'], ['centers','Leitstellenbereich','asc']
    ]) {
        const def=sortingDefinition(id,data);
        assert.deepEqual(def.standard,{key,direction});
        assert.equal(typeof def.columns[key],'function');
    }
    assert.equal(sortingDefinition('overview',data),null);
    assert.equal(sortingDefinition('extensions',data),null);
});
test('Sorting: default counts descending, unknown levels always last, stable ties', () => {
    const buildings=[{name:'B',count:1},{name:'A',count:1},{name:'C',count:12}];
    assert.deepEqual(names(tableSorting({},'buildingtypes').rows(buildings)),['C','A','B']);
    const stations=[{name:'B',maxLevel:0,level:0},{name:'C',maxLevel:5,level:4},{name:'A',maxLevel:5,level:1}];
    for (const [direction,expected] of [['asc',['A','C','B']],['desc',['C','A','B']]]) {
        assert.deepEqual(names(tableSorting({tableSort:{stations:{key:'Ausbaustufe',direction}}},'stations').rows(stations)),expected);
    }
});
test('Sorting: headers expose only sortable columns, ARIA and escaped values', () => {
    const sorting=tableSorting({},'stations');
    const html=table([['Wache'],['Zusammensetzung'],['Fahrzeuge',true]],'',[],'',sorting);
    assert.match(html,/aria-sort="ascending"/);
    assert.match(html,/data-sort-key="Wache"/);
    assert.match(html,/data-sort-key="Fahrzeuge"/);
    assert.doesNotMatch(html,/data-sort-key="Zusammensetzung"/);
    assert.doesNotMatch(table([['Wache']],''),/data-sort-key/);
});
test('Sorting: small building names, displayed FMS groups and trailer raw values', () => {
    const data={centers:[], byBuilding:new Map(), byId:new Map([['1',{name:'Zug 10'}]])};
    const ext=sortingDefinition('extension-detail',data);
    assert.equal(ext.columns.Gebäudetyp({st:{type:'Feuerwache',small:true}}),'Feuerwache (Kleinwache)');
    assert.equal(ext.columns.Gebäudetyp({}),null);
    const v=sortingDefinition('vehicle-detail',data);
    assert.equal(v.columns.Status({status:3}),2);
    assert.equal(v.columns.Status({status:6}),6);
    const trailer=sortingDefinition('trailers',data);
    assert.equal(trailer.columns.Vorschlag({proposal:{tow:'1'}}),'Zug 10');
    assert.equal(trailer.columns.Aktion({proposal:{tow:'1'}}),0);
});
