import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, createDataStore } from '../src/core/datastore.js';
import { createActionManager } from '../src/services/action-manager.js';
import { createPersonnelManager, supportsPersonnel } from '../src/modules/personnel.js';
import { createTrailerManager, trailerAnalysis, trailerPreflight } from '../src/modules/trailers.js';
import { createPersonnelViews } from '../src/ui/views/personnel.js';
import { createTrailerViews } from '../src/ui/views/trailers.js';
import { createPagination } from '../src/ui/tables.js';

function fixture(t) {
    const old = Object.getOwnPropertyDescriptor(globalThis,'window');
    Object.defineProperty(globalThis,'window',{configurable:true,value:{user_premium:true}});
    t.after(()=>old?Object.defineProperty(globalThis,'window',old):delete globalThis.window);
    const buildings=[{id:1,caption:'Wache <A>',building_type:0,personal_count:20,personal_count_target:50,hiring_automatic:false,hiring_phase:0},
        {id:2,caption:'Kleinwache',building_type:0,small_building:true,personal_count:15,personal_count_target:40,hiring_automatic:false,hiring_phase:0},
        {id:3,caption:'Schule',building_type:1},{id:4,caption:'Krankenhaus',building_type:4}];
    const vehicles=[{id:10,caption:'Zug 1',vehicle_type:1,building_id:1,tractive_random:false},
        {id:11,caption:'Zug 2',vehicle_type:1,building_id:1,tractive_random:false},
        {id:12,caption:'Anhänger <A>',vehicle_type:2,building_id:1,tractive_random:false},
        {id:13,caption:'Anhänger B',vehicle_type:2,building_id:1,tractive_random:false},
        {id:14,caption:'AB',vehicle_type:3,building_id:1,tractive_random:false,tractive_vehicle_id:10}];
    const meta={1:{caption:'Zug',isTrailer:false},2:{caption:'Anhänger',isTrailer:true,tractiveVehicles:[1]},3:{caption:'AB-Test',isTrailer:true,tractiveVehicles:[1]}};
    const store=createDataStore();store.replace(compile(buildings,vehicles,{0:{caption:'Feuerwache'},1:{caption:'Schule'},4:{caption:'Krankenhaus'}},meta));
    const state={get data(){return store.data},search:'',page:0,loading:false,writing:false,writeNeedsRefresh:false,stopWrite:false,writeLog:[],personnelDefaults:{0:200,18:120},personnelCenter:'all',personnelType:'all',personnelFilter:'all',personnelTarget:null,personnelPhase:3,personnelPending:null};
    const trailerUI={prefs:{'Feuerwehr:2':'any'},center:'all',type:'all',status:'all',pending:null,message:''};
    const statusState={needsReload:false};const calls=[],renders=[],waits=[];
    const render=()=>renders.push([state.writing,store.data.byBuilding.get('1').personalTarget,store.data.vehicleById.get('12').assignment.tow]);
    const wait=async ms=>waits.push(ms);const progress=()=>{};
    const actionManager=createActionManager({state,render,wait,needsReload:()=>statusState.needsReload});
    const readBuilding=async id=>({...buildings.find(b=>String(b.id)===id)});
    const modify=(id,field,value)=>{calls.push([field,id,value]);buildings.find(b=>String(b.id)===id)[field]=value;};
    const personnelOptions={state,dataStore:store,actionManager,render,progress,wait,readBuilding,writeTarget:async(id,n)=>modify(id,'personal_count_target',n),writePhase:async(id,n)=>modify(id,'hiring_phase',n),writeAuto:async id=>modify(id,'hiring_automatic',true)};
    const trailerOptions={state,trailerUI,statusState,actionManager,dataStore:store,render,progress,readStation:async id=>vehicles.filter(v=>String(v.building_id)===id).map(v=>({...v})),writeAssignment:async p=>{calls.push(['trailer',p.id,p.target]);const v=vehicles.find(v=>String(v.id)===p.id);v.tractive_vehicle_id=p.target.tow;v.tractive_random=p.target.random;return {...p.target};}};
    return {store,state,trailerUI,statusState,calls,renders,waits,buildings,vehicles,meta,personnelOptions,trailerOptions,personnelManager:createPersonnelManager(personnelOptions),trailerManager:createTrailerManager(trailerOptions),actionManager,render};
}
test('Personnel: Schulen/Krankenhäuser ausgeschlossen, Kleinwachen-Soll und Filter',t=>{
    const f=fixture(t),m=f.personnelManager;
    assert.equal(supportsPersonnel({building_type:4}),false);assert.equal(supportsPersonnel({building_type:1}),false);
    assert.deepEqual(m.personnelRows().map(r=>r.id).sort(),['1','2']);
    assert.equal(m.personnelDesiredTarget(f.store.data.byBuilding.get('2')),120);
    f.state.personnelType='18';assert.deepEqual(m.personnelRows().map(r=>r.id),['2']);
});
test('Personnel: bestätigter Plan bleibt unverändert, Live-Update und Wartezeiten',async t=>{
    const f=fixture(t),m=f.personnelManager;m.personnelPrepare('target',['1','2','3','1']);
    assert.deepEqual(f.state.personnelPending.targets,{'1':200,'2':120});f.state.personnelTarget=999;
    await m.personnelConfirm();assert.equal(f.store.data.byBuilding.get('1').personalTarget,200);assert.equal(f.store.data.byBuilding.get('2').personalTarget,120);
    assert.deepEqual(f.calls,[['personal_count_target','1',200],['personal_count_target','2',120]]);assert.ok(f.renders.some(r=>r[0]&&r[1]===200));assert.deepEqual(f.waits,[450,200,450,200]);
});
test('Personnel: manuelle Werbung nicht überschreiben, Premiumstatus prüfen',async t=>{
    const f=fixture(t),m=f.personnelManager;m.personnelPrepare('phase',['1','2']);f.buildings[0].hiring_phase=1;
    await m.personnelConfirm();assert.deepEqual(f.calls,[['hiring_phase','2',3]]);assert.equal(f.store.data.byBuilding.get('1').hiringPhase,1);
    window.user_premium=false;m.personnelPrepare('auto',['1']);assert.equal(f.state.personnelPending,null);assert.match(f.state.personnelMessage,/Premiumstatus/);
    window.user_premium=true;m.personnelPrepare('auto',['1']);await m.personnelConfirm();assert.equal(f.store.data.byBuilding.get('1').hiringAutomatic,true);
});
test('Personnel: keine Schreibwiederholung bei fehlender Bestätigung',async t=>{
    const f=fixture(t);let writes=0;const m=createPersonnelManager({...f.personnelOptions,writeTarget:async()=>writes++});
    m.personnelPrepare('target',['1','2']);const old=console.error;console.error=()=>{};try{await m.personnelConfirm();}finally{console.error=old;}
    assert.equal(writes,1);assert.equal(f.state.writeNeedsRefresh,true);assert.equal(f.store.data.byBuilding.get('1').personalTarget,50);assert.equal(f.waits.filter(n=>n===450).length,5);
});
test('Trailers: AB reserviert sein Zugfahrzeug, freie Fahrzeuge nur einmal vergeben',t=>{
    const f=fixture(t),a=trailerAnalysis(f.store.data,f.trailerUI.prefs);
    assert.equal(a.rows.length,2);const proposals=a.rows.filter(r=>r.proposal);assert.equal(proposals.length,1);assert.equal(proposals[0].proposal.tow,'11');assert.equal(a.rows.filter(r=>r.noTow).length,1);
    assert.equal(trailerAnalysis(f.store.data,{'Feuerwehr:2':'random'}).rows.filter(r=>r.proposal?.random).length,2);
});
test('Trailers: Vorprüfung erkennt extern geänderten Bestand und Zuweisung',t=>{
    const f=fixture(t),m=f.trailerManager;m.trailerPrepare();const p=f.trailerUI.pending[0],local=f.store.data.vehiclesByBuilding.get('1');
    assert.doesNotThrow(()=>trailerPreflight(p,f.vehicles,f.meta,local));assert.throws(()=>trailerPreflight(p,f.vehicles.slice(1),f.meta,local),/bestand/i);
    const modified=f.vehicles.map(v=>v.id===14?{...v,tractive_vehicle_id:11}:v);assert.throws(()=>trailerPreflight(p,modified,f.meta,local),/extern geändert/);
});
test('Trailers: bestätigte Zuweisung aktualisiert alle Indizes und UI',async t=>{
    const f=fixture(t),m=f.trailerManager;m.trailerPrepare();const p=f.trailerUI.pending[0];await m.trailerConfirm();
    assert.equal(f.calls.length,1);assert.equal(f.store.data.vehicleById.get(p.id).assignment.tow,'11');assert.equal(f.store.data.vehiclesByBuilding.get('1').find(v=>v.id===p.id).assignment.tow,'11');assert.match(f.trailerUI.message,/1 \/ 1 bestätigt/);assert.deepEqual(f.waits,[200]);
});
test('Ansichten: beide Tabs rendern, HTML-Escaping und Bestätigungsdialoge',t=>{
    const f=fixture(t),pageRows=createPagination(f.state).pageRows;
    const p=createPersonnelViews({...f,pageRows}),tr=createTrailerViews({...f,pageRows});
    const ph=p.personnelView();assert.match(ph,/Wache &lt;A&gt;/);assert.doesNotMatch(ph,/Krankenhaus|Schule/);
    f.personnelManager.personnelPrepare('target',['1']);assert.match(p.personnelView(),/lssstat-personnel-confirm/);f.state.personnelPending=null;
    assert.match(tr.trailerView(),/Anhänger &lt;A&gt;/);f.trailerManager.trailerPrepare();assert.match(tr.trailerView(),/lssstat-trailer-confirm/);
});
test('Trailers: Abbruch während der Vorprüfung verhindert Schreibzugriff',async t=>{
    const f=fixture(t);const m=createTrailerManager({...f.trailerOptions,readStation:async id=>{f.actionManager.stop();return f.vehicles.filter(v=>String(v.building_id)===id);}});
    m.trailerPrepare();await m.trailerConfirm();assert.equal(f.calls.length,0);assert.match(f.trailerUI.message,/Abgebrochen/);assert.equal(f.state.writing,false);
});
test('Trailers: geänderter Serverbestand blockiert weitere Aktionen',async t=>{
    const f=fixture(t),m=f.trailerManager;m.trailerPrepare();f.vehicles[4].tractive_vehicle_id=11;
    const old=console.error;console.error=()=>{};try{await m.trailerConfirm();}finally{console.error=old;}
    assert.equal(f.calls.length,0);assert.equal(f.state.writeNeedsRefresh,true);assert.match(f.trailerUI.message,/Fehler/);
});

test('Trailers: Live-Rendering verwendet nach bestätigter Zuweisung keinen alten Analyse-Cache', async t => {
    const f = fixture(t);
    const seen = [];
    let manager;
    const render = () => {
        const analysis = manager.trailerAnalysis(f.store.data);
        seen.push({ writing: f.state.writing, correct: analysis.rows.filter(r => r.status === 'correct').length,
            proposals: analysis.rows.filter(r => r.proposal).length });
    };
    const actionManager = createActionManager({ state: f.state, render, wait: async () => {} });
    manager = createTrailerManager({ ...f.trailerOptions, actionManager, render });
    manager.trailerPrepare();
    await manager.trailerConfirm();
    assert.ok(seen.some(s => s.writing && s.correct === 1 && s.proposals === 0));
    assert.equal(f.calls.length, 1);
});
