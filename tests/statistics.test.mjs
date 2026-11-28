import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, createDataStore } from '../src/core/datastore.js';
import { familyRows, displayStatus, vehicleRows, chartData, selectedExtensions, extGroups, compareStations, stationFilterMatches, centerFilterMatches } from '../src/modules/statistics.js';
import { renderOverview, renderStatisticsList } from '../src/ui/views/statistics.js';
import { createPagination } from '../src/ui/tables.js';
import { createSearchFilter } from '../src/ui/filters.js';

function fixture() {
    const ext = {type_id: 9, caption: 'Testausbau', available: true, enabled: true};
    const d = compile([
        {id: 1, caption: 'Leitstelle <Nord>', building_type: 7, enabled: true, generate_own_missions: false},
        {id: 2, caption: 'Wache 2 <Test>', building_type: 0, level: 2, leitstelle_building_id: 1,
            enabled: true, personal_count: 20, personal_count_target: 30, hiring_automatic: false, hiring_phase: 0, extensions: [ext]},
        {id: 3, caption: 'Wache 10', building_type: 0, small_building: true, level: 1,
            enabled: false, personal_count: 10, extensions: [{...ext, available: false}]}
    ], [
        {id: 10, building_id: 2, vehicle_type: 4, fms_real: 2},
        {id: 11, building_id: 2, vehicle_type: 4, fms: 6},
        {id: 12, building_id: 3, vehicle_type: 4, state: 3},
        {id: 13, building_id: 999, vehicle_type: 999}
    ], {0:{caption:'Feuerwache',maxLevel:20,extensions:[{caption:'Testausbau'}]},18:{caption:'Feuerwache (Kleinwache)',maxLevel:5},7:{caption:'Leitstelle'}}, {4:{caption:'LF <Test>'}});
    d.loadedAt = new Date('2026-11-28T12:00:00Z');
    return d;
}
const filters = {station:'all',stationCenter:'all',stationType:'all',stationSort:'vehiclesDesc',center:'all',own:'all'};
function context(tab, data=fixture(), extra={}) {
    const state = {tab,data,page:0,search:'',openB:new Set(['fire']), ...extra};
    return {state,stationFilters:{...filters},charts:()=>'<div data-test-chart></div>',filter:createSearchFilter(state),
        pageRows:createPagination(state).pageRows,effectiveBuildingName:s=>s.small?`${s.type} (Kleinwache)`:s.type,
        statusButton:(kind,id)=>`<button data-test-action="${kind}:${id}"></button>`};
}

test('Statistics: Gebäudefamilien behalten Normal- und Kleinwachen sowie Summen', () => {
    const d=fixture(), before=JSON.stringify(d.families), r=familyRows(d)[0];
    assert.equal(r.key,'fire'); assert.equal(r.count,2); assert.equal(r.small.count,1);
    assert.equal(r.vehicles,3); assert.equal(r.personal,30); assert.equal(r.active,1); assert.equal(r.bought,2);
    assert.equal(JSON.stringify(d.families),before);
});
test('Statistics: FMS-Gruppierung, unbekannte Wache und Fahrzeuge je Wache', () => {
    assert.deepEqual([1,2,3,4,5,6,7,8,9,null,0].map(displayStatus),['2','2','2','2','2','6','2','2','2','Unbekannt','Unbekannt']);
    const [r,unknown]=vehicleRows(fixture());
    assert.deepEqual(r,{id:'4',name:'LF <Test>',count:3,status2:2,status6:1,avg:1.5});
    assert.equal(unknown.avg,null); assert.equal(unknown.status2,0);
});
test('Statistics: Diagrammgrenze und Kleinwachenanteil bleiben unverändert', () => {
    const d=fixture();
    assert.deepEqual(chartData(d,'Feuerwehr','buildingtypes'),[{name:'Sonstige',n:2,small:1}]);
    assert.deepEqual(chartData(d,'Feuerwehr','vehicletypes'),[{name:'Sonstige',n:3,small:0}]);
    assert.deepEqual(chartData(d,'Weitere','vehicletypes'),[{name:'Sonstige',n:1,small:0}]);
    const f=d.familyByKey.get('fire'); f.count=10; f.small.count=4;
    assert.deepEqual(chartData(d,'Feuerwehr','buildingtypes'),[{name:f.name,n:10,small:4}]);
    assert.deepEqual(chartData(d,'Polizei','buildingtypes'),[]);
});
test('Statistics: Erweiterungen nach Leitstelle, im Bau und bestätigte Änderungen', () => {
    const d=fixture(); const store=createDataStore();store.replace(d);
    const [all]=selectedExtensions(d,'all'); assert.equal(all.bought,2); assert.equal(all.active,1);
    assert.equal(selectedExtensions(d,'1')[0].bought,1); assert.equal(selectedExtensions(d,'ohne')[0].active,0);
    assert.deepEqual(selectedExtensions(d,'999'),[]); assert.equal(extGroups(d,'all')[0].items[0].active,1);
    store.updateExtension(all.sites[0],{available:true,enabled:false});
    assert.equal(extGroups(d,'all')[0].items[0].active,0);
});
test('Statistics: Wachen- und Leitstellenfilter, Sortierung und unbekannte Ausbaustufen', () => {
    const d=fixture(); const a=d.byBuilding.get('2'), b=d.byBuilding.get('3'), c=d.byBuilding.get('1');
    assert.deepEqual(d.stations.filter(s=>stationFilterMatches(s,filters)).map(s=>s.id),['2','3']);
    assert.equal(stationFilterMatches(b,{...filters,stationType:'18'}),true);
    assert.equal(stationFilterMatches(b,{...filters,station:'active'}),false);
    assert.equal(stationFilterMatches(a,{...filters,stationCenter:'1'}),true);
    assert.equal(stationFilterMatches(c,filters),false);
    assert.ok(compareStations(a,b,'nameAsc')<0); assert.ok(compareStations(a,b,'vehiclesDesc')<0);
    assert.ok(compareStations({...a,level:null},b,'levelDesc')>0);
    const center=d.centerById.get('1'); assert.equal(centerFilterMatches(center,{...filters,own:'no'}),true);
    assert.equal(centerFilterMatches(center,{...filters,own:'yes'}),false);
});
test('Statistics UI: Übersicht und beide Typentabellen inklusive Kleinwachen und Maskierung', () => {
    const d=fixture(); const overview=renderOverview(d);
    assert.match(overview,/Gebäude nach Organisation/); assert.match(overview,/Fahrzeuge nach Organisation/);
    const b=renderStatisticsList(context('buildingtypes',d));
    assert.match(b,/data-building-detail="fire"/); assert.match(b,/Kleinwache/); assert.match(b,/data-test-chart/);
    const v=renderStatisticsList(context('vehicletypes',d));
    assert.match(v,/data-vehicle="4"/); assert.match(v,/LF &lt;Test&gt;/); assert.match(v,/1,5/);
});
test('Statistics UI: Wachen, Leitstellen, Suchfilter und delegierte Statusbuttons', () => {
    const d=fixture(); const s=context('stations',d,{search:'Wache 2'});
    const html=renderStatisticsList(s);
    assert.match(html,/Wache 2 &lt;Test&gt;/); assert.doesNotMatch(html,/Wache 10/);
    assert.match(html,/data-test-action="building:2"/); assert.match(html,/1 Einträge/);
    const c=renderStatisticsList(context('centers',d));
    assert.match(c,/Leitstelle &lt;Nord&gt;/); assert.match(c,/data-test-action="own:1"/);
    assert.doesNotMatch(c,/data-test-action="own:ohne"/);
});
