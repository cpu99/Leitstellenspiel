import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, createDataStore } from '../src/core/datastore.js';
import { createActionManager } from '../src/services/action-manager.js';
import { createExtensionManager } from '../src/modules/extensions.js';
import { createExtensionViews } from '../src/ui/views/extensions.js';
import { selectedExtensions } from '../src/modules/statistics.js';
import { createPagination } from '../src/ui/tables.js';

function fixture(overrides = {}) {
    const ext = { type_id: 1, caption: 'Ausbau <Test>', available: true, enabled: false };
    const buildings = [
        { id: 1, caption: 'Wache A <Test>', building_type: 0, leitstelle_building_id: 10, extensions: [ext] },
        { id: 2, caption: 'Wache B', building_type: 0, leitstelle_building_id: 10, extensions: [ext] },
        { id: 3, caption: 'Wache C', building_type: 0, extensions: [{ ...ext, available: false }] },
        { id: 4, caption: 'Wache D', building_type: 0, extensions: [{ ...ext, enabled: true }] },
        { id: 5, caption: 'Wache E', building_type: 0, extensions: [{ ...ext, type_id: 2, caption: 'Ohne Metadaten' }] },
        { id: 10, caption: 'Leitstelle <Nord>', building_type: 7 }
    ];
    const dataStore = createDataStore();
    dataStore.replace(compile(buildings, [], {0:{caption:'Feuerwache',extensions:[{caption:ext.caption}]},7:{caption:'Leitstelle'}}, {}));
    const state = { get data(){return dataStore.data;}, center:'all', search:'', page:0, detail:null,
        detailStatus:'all', detailSort:'name', openE:new Set(['org:Feuerwehr','family:Feuerwehr::fire']),
        pending:null, loading:false, writing:false, stopWrite:false, writeNeedsRefresh:false, writeLog:[] };
    const events = [], writes = [], live = new Map(buildings.flatMap(b=>(b.extensions||[]).map(e=>[String(b.id), {...e}])));
    const render = () => events.push(['render',state.data.byBuilding.get('1').extActive,state.data.byBuilding.get('2').extActive]);
    const wait = async ms => events.push(['wait',ms]);
    const actionManager = createActionManager({state,render,wait});
    const extensionManager = createExtensionManager({state,dataStore,actionManager,render,wait,
        progress: text=>events.push(['progress',text]),getToken:()=> 'token',
        readState:async s=>({...live.get(s.buildingId)}),
        toggle:async(s,token)=>{assert.equal(token,'token');writes.push(s.buildingId);const e=live.get(s.buildingId); e.enabled=!e.enabled;},
        ...overrides});
    const views=createExtensionViews({state,pageRows:createPagination(state).pageRows,detailFilters:()=>'<div>DETAILFILTER</div>',render,clearSearch:()=>{state.search='';},extensionManager});
    const ex=selectedExtensions(state.data,'all').find(e=>e.typeKey==='1');
    return {state, dataStore, extensionManager, actionManager, views, ex, events, writes, live};
}

test('Extensions: Planung schließt Bau, Zielzustand und uneindeutige Indizes aus; keine Schreibaktion vor Bestätigung',()=>{
    const f=fixture();
    f.extensionManager.beginWrite(f.state.data.extensions.flatMap(e=>e.sites),true,'Test <Plan>');
    assert.deepEqual(f.state.pending.ready.map(s=>s.buildingId),['1','2']);
    assert.equal(f.state.pending.blocked,1); assert.deepEqual(f.writes,[]);
    assert.match(f.views.writeDialog(),/Test &lt;Plan&gt;/);
    assert.match(f.views.writeDialog(),/2\s*Änderungen bestätigen/);
    const plan=f.state.pending; f.extensionManager.beginWrite(f.ex.sites,false,'Neu'); assert.equal(f.state.pending,plan);
});
test('Extensions: bestätigte Massenaktion aktualisiert Bestand und UI nach jedem Datensatz',async()=>{
    const f=fixture(); f.extensionManager.beginWrite(f.ex.sites,true,'Aktivieren');
    await f.extensionManager.executeWrites();
    assert.deepEqual(f.writes,['1','2']); assert.equal(f.state.pending,null); assert.equal(f.state.writing,false);
    assert.equal(f.state.data.byBuilding.get('1').extActive,1); assert.equal(f.state.data.byBuilding.get('2').extActive,1);
    assert.equal(selectedExtensions(f.state.data,'all').find(e=>e.typeKey==='1').active,3);
    assert.ok(f.events.some(e=>e[0]==='render'&&e[1]===1&&e[2]===0));
    assert.deepEqual(f.events.filter(e=>e[0]==='wait').map(e=>e[1]),[500,200,500,200]);
    assert.match(f.state.writeLog.at(-1),/2 geändert/);
});
test('Extensions: veralteter Zustand blockiert die Massenaktion ohne Umschaltaufruf',async()=>{
    const f=fixture(); f.extensionManager.beginWrite(f.ex.sites,true,'Aktivieren'); f.live.get('1').enabled=true;
    await f.extensionManager.executeWrites(); assert.deepEqual(f.writes,[]);
    assert.equal(f.state.writeNeedsRefresh,true); assert.match(f.state.writeLog[0],/veraltet/);
    assert.equal(f.state.data.byBuilding.get('1').extActive,0);
});
test('Extensions: unbestätigter Schreibzugriff wird nicht wiederholt und sperrt weitere Aktionen',async()=>{
    const writes=[]; const f=fixture({toggle:async s=>{writes.push(s.buildingId);}});
    f.extensionManager.beginWrite(f.ex.sites,true,'Aktivieren'); await f.extensionManager.executeWrites();
    assert.deepEqual(writes,['1']); assert.equal(f.state.writeNeedsRefresh,true);
    assert.match(f.state.writeLog[0],/nicht bestätigt/); assert.equal(f.state.data.byBuilding.get('1').extActive,0);
    assert.deepEqual(f.events.filter(e=>e[0]==='wait').map(e=>e[1]),[500,500,500]);
});
test('Extensions: CSRF, fehlender Index und Bauzustand verhindern Umschalten',async()=>{
    const a=fixture({getToken:()=>null}); await assert.rejects(a.extensionManager.postToggle(a.ex.sites[0],true),/CSRF/); assert.deepEqual(a.writes,[]);
    const b=fixture(); await assert.rejects(b.extensionManager.postToggle({...b.ex.sites[0],metaIndex:null},true),/Index|index/);
    await assert.rejects(b.extensionManager.postToggle(b.ex.sites.find(s=>!s.available),true),/im Bau/); assert.deepEqual(b.writes,[]);
});
test('Extensions UI: Übersicht, Leitstellenfilter, Detailstatus und HTML-Escaping',()=>{
    const f=fixture(); let html=f.views.extOverview(); assert.match(html,/Ausbau &lt;Test&gt;/); assert.match(html,/Leitstelle &lt;Nord&gt;/);
    assert.match(html,/data-row-bulk="activate"/); f.state.detail={kind:'extension',id:f.ex.key};
    html=f.views.extDetail(); assert.match(html,/Wache A &lt;Test&gt;/); assert.match(html,/Im Bau/);
    f.state.center='10'; html=f.views.extDetail(); assert.doesNotMatch(html,/Wache C/); assert.match(html,/Wache B/);
    f.state.search='Wache A'; html=f.views.extDetail(); assert.doesNotMatch(html,/Wache B/);
    f.state.detailStatus='active'; html=f.views.extDetail(); assert.doesNotMatch(html,/Wache A/);
});
test('Extensions UI: Zeilenaktion, Bestätigen und Abbrechen sind mit Fachmodul verbunden',async()=>{
    const f=fixture(); const button={dataset:{rowBulk:'activate',rowExtension:f.ex.key}};
    const listeners={}; const c={querySelectorAll:s=>s==='[data-row-bulk]'?[button]:[],querySelector:s=>({addEventListener:(type,fn)=>{listeners[s]=fn;}})};
    f.views.bindExtensions(c); button.onclick(); assert.equal(f.state.pending.ready.length,2); assert.deepEqual(f.writes,[]);
    listeners['#lssstat-write-cancel'](); assert.equal(f.state.pending,null); button.onclick();
    await listeners['#lssstat-write-confirm'](); assert.deepEqual(f.writes,['1','2']);
});

test('Extensions UI: Kleinwachen werden mit effektivem Gebäudetyp angezeigt und gefunden', () => {
    const f = fixture();
    f.state.data.byBuilding.get('2').small = true;
    f.state.detail = { kind:'extension', id:f.ex.key };
    assert.match(f.views.extDetail(), /Feuerwache \(Kleinwache\)/);
    f.state.search = 'Kleinwache';
    const html = f.views.extDetail();
    assert.match(html, /Wache B/);
    assert.doesNotMatch(html, /Wache A/);
});
