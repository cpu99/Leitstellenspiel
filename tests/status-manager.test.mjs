import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compile, createDataStore } from '../src/core/datastore.js';
import { createActionManager } from '../src/services/action-manager.js';
import { createBuildingManager } from '../src/modules/building-manager.js';
import { createVehicleManager } from '../src/modules/vehicle-manager.js';
import { verifyStatus } from '../src/modules/status-verification.js';
import { createStatusViews } from '../src/ui/views/status.js';
import { createPagination } from '../src/ui/tables.js';

// Ausschließlich simulierte Spielzustände; keine echten Schreibzugriffe.
function fixture() {
    const store = createDataStore();
    const buildings = [
        {id:1, caption:'Leitstelle', building_type:7, enabled:true, generate_own_missions:false},
        {id:2, caption:'Wache 2 <Test>', building_type:0, enabled:true, leitstelle_building_id:1},
        {id:3, caption:'Wache 3', building_type:0, enabled:true, small_building:true, leitstelle_building_id:1},
        {id:4, caption:'Wache 4', building_type:0, enabled:false},
        {id:5, caption:'Wache 5', building_type:0}
    ];
    const vehicles = [
        {id:10, caption:'LF <Test>', building_id:2, vehicle_type:1, fms_real:2},
        {id:11, caption:'LF 11', building_id:3, vehicle_type:1, fms_real:6},
        {id:12, caption:'LF 12', building_id:3, vehicle_type:1, fms_real:3}
    ];
    store.replace(compile(buildings,vehicles,{0:{caption:'Feuerwache'},7:{caption:'Leitstelle'}},{1:{caption:'LF'}}));
    const state = {get data(){return store.data;}, detail:{kind:'building',id:'fire',name:'Feuerwachen'},
        search:'',page:0,buildingCenter:'all',buildingStatus:'all',buildingSize:'all',detailStatus:'all',detailSort:'name',
        loading:false,writing:false,stopWrite:false,writeNeedsRefresh:false,writeLog:[]};
    const statusState = {needsReload:false,message:''};
    const reads = new Map(buildings.map(b=>[String(b.id),{...b}]));
    const fms = new Map(vehicles.map(v=>[String(v.id),v.fms_real]));
    const calls = [], renders = [], progress = [], waits = [];
    const render=()=>renders.push([state.writing,store.data.byBuilding.get('2').enabled,store.data.byBuilding.get('3').enabled]);
    const wait=async ms=>waits.push(ms);
    const actionManager=createActionManager({state,render,wait,needsReload:()=>statusState.needsReload});
    const buildingOptions={state,dataStore:store,statusState,actionManager,render,progress:s=>progress.push(s),wait,
        readBuilding:async id=>{calls.push(['readBuilding',id]);return {...reads.get(String(id))};},
        toggleBuilding:async id=>{calls.push(['toggle',id]);const r=reads.get(String(id));r.enabled=!r.enabled;},
        submitField:async(id,field,target,before)=>{calls.push(['form',id,field,target,before]);reads.get(String(id)).generate_own_missions=target;}};
    const vehicleOptions={state,dataStore:store,statusState,wait,
        readVehicle:async id=>{calls.push(['readVehicle',id]);return fms.get(String(id));},
        writeVehicle:async(id,target)=>{calls.push(['writeVehicle',id,target]);fms.set(String(id),target);}};
    return {store,state,statusState,reads,fms,calls,renders,progress,waits,actionManager,buildingOptions,vehicleOptions,
        buildingManager:createBuildingManager(buildingOptions),vehicleManager:createVehicleManager(vehicleOptions)};
}
test('Statusprüfung: höchstens vier Kontrollabfragen mit 450 ms Pause',async()=>{
    const waits=[]; let attempts=0;
    assert.equal(await verifyStatus(async()=>++attempts,3,async ms=>waits.push(ms)),true);
    assert.deepEqual(waits,[450,450,450]);
    attempts=0;assert.equal(await verifyStatus(async()=>++attempts,5,async()=>{}),false);assert.equal(attempts,4);
});
test('BuildingManager: bestätigte Änderung synchronisiert Wache und Leitstelle',async()=>{
    const f=fixture();
    await f.buildingManager.changeBuildingStatus('1','enabled',false);
    assert.equal(f.store.data.byBuilding.get('1').enabled,false);
    assert.equal(f.store.data.centerById.get('1').enabled,false);
    await f.buildingManager.changeBuildingStatus('1','generate_own_missions',true);
    assert.equal(f.store.data.centerById.get('1').ownMissions,true);
    assert.deepEqual(f.calls,[['readBuilding','1'],['toggle','1'],['readBuilding','1'],['readBuilding','1'],['form','1','building[generate_own_missions]',true,false],['readBuilding','1']]);
    await assert.rejects(f.buildingManager.changeBuildingStatus('2','generate_own_missions',true),/nur für Leitstellen/);
    assert.equal(f.calls.length,6);
});
test('BuildingManager: extern geänderter Status wird korrigiert, ohne Schreibzugriff',async()=>{
    const f=fixture(); f.reads.get('2').enabled=false;
    await assert.rejects(f.buildingManager.changeBuildingStatus('2','enabled',false),/extern geändert/);
    assert.deepEqual(f.calls,[['readBuilding','2']]); assert.equal(f.store.data.byBuilding.get('2').enabled,false);
});
test('BuildingManager: eingefrorene gefilterte Massenaktion, Live-Update und Wartezeit',async()=>{
    const f=fixture();f.state.buildingCenter='1';
    f.buildingManager.beginBuildingBulk(false);
    assert.deepEqual(f.state.buildingBulkPending.ids,['2','3']);
    f.state.search='Wache 2'; // Der bestätigte Plan bleibt unverändert.
    await f.buildingManager.executeBuildingBulk();
    assert.equal(f.state.buildingBulkPending,null);
    assert.deepEqual(f.calls.filter(c=>c[0]==='toggle'),[['toggle','2'],['toggle','3']]);
    assert.ok(f.renders.some(r=>r[0]&&r[1]===false&&r[2]===true));
    assert.equal(f.store.data.byBuilding.get('3').enabled,false);
    assert.equal(f.store.data.byBuilding.get('5').enabled,null);
    assert.deepEqual(f.waits,[450,200,450,200]);
    assert.equal(f.state.writing,false);
});
test('BuildingManager: fehlende Serverbestätigung sperrt weitere Aktionen',async()=>{
    const f=fixture();let writes=0;
    const manager=createBuildingManager({...f.buildingOptions,toggleBuilding:async()=>writes++});
    // Fehlerfall bewusst mit simuliertem Server.
    assert.equal(await f.actionManager.runSingle({execute:()=>manager.changeBuildingStatus('2','enabled',false)}),false);
    assert.equal(writes,1);assert.equal(f.statusState.needsReload,true);assert.equal(f.state.writeNeedsRefresh,true);
    assert.equal(f.store.data.byBuilding.get('2').enabled,true);
    assert.equal(await f.actionManager.runSingle({execute:()=>assert.fail('gesperrt')}),null);
    assert.deepEqual(f.waits,[450,450,450,450,200]);
});
test('VehicleManager: nur FMS 2 ↔ 6, bestätigter Zustand in allen Indizes',async()=>{
    const f=fixture();await f.vehicleManager.changeVehicleStatus('10',6);await f.vehicleManager.changeVehicleStatus('10',2);
    assert.equal(f.store.data.vehicleById.get('10').status,2);
    assert.equal(f.store.data.vehicleByType.get('1')[0].status,2);
    assert.equal(f.store.data.vehiclesByBuilding.get('2')[0].status,2);
    await assert.rejects(f.vehicleManager.changeVehicleStatus('12',6),/darf nicht automatisch geändert/);
    await assert.rejects(f.vehicleManager.changeVehicleStatus('10',2),/Zielstatus/);
    assert.deepEqual(f.calls.filter(c=>c[0]==='writeVehicle'),[['writeVehicle','10',6],['writeVehicle','10',2]]);
});
test('VehicleManager: externe Änderung und unbestätigter FMS werden korrekt behandelt',async()=>{
    const f=fixture();f.fms.set('10',6);
    await assert.rejects(f.vehicleManager.changeVehicleStatus('10',6),/extern geändert/);
    assert.equal(f.store.data.vehicleById.get('10').status,6);
    let writes=0;const m=createVehicleManager({...f.vehicleOptions,writeVehicle:async()=>writes++});
    await assert.rejects(m.changeVehicleStatus('10',2),/nicht bestätigt/);
    assert.equal(writes,1);assert.equal(f.statusState.needsReload,true);
    assert.equal(f.store.data.vehicleById.get('10').status,6);
});
test('Statusansicht: Detailtabellen, Filter, Escape und Aktionssperren',()=>{
    const f=fixture();const v=createStatusViews({...f,pageRows:createPagination(f.state).pageRows,$:()=>null,render:()=>{}});
    const html=v.buildingTypeDetail();assert.match(html,/Wache 2 &lt;Test&gt;/);assert.match(html,/data-building-bulk="off"/);
    assert.match(html,/data-status-action-kind="building"/);assert.match(html,/Wache 5/);
    assert.equal(v.statusButton('building','2','Test',null),'Unbekannt');
    f.state.loading=true;assert.match(v.statusButton('building','2','Test',true),/disabled/);f.state.loading=false;
    f.state.detail={kind:'vehicle',id:'1',name:'LF'};f.state.detailStatus='6';
    const vh=v.vehicleDetail();assert.match(vh,/LF 11/);assert.doesNotMatch(vh,/LF &lt;Test&gt;/);assert.match(vh,/S6 – Nicht einsatzbereit/);
});
test('Architektur: Statuslogik ohne DOM und keine historischen v24-Namen',async()=>{
    const paths=['../src/app.js','../src/modules/building-manager.js','../src/modules/vehicle-manager.js','../src/ui/views/status.js','../src/core/api.js','../src/core/api-writes.js','../src/ui/views/statistics.js'];
    const contents=await Promise.all(paths.map(p=>readFile(new URL(p,import.meta.url),'utf8')));
    assert.doesNotMatch(contents.join('\n'),/\bv24\w*|data-v24-/);
    assert.doesNotMatch(contents[1]+contents[2],/\b(document|window|fetch)\b/);
    assert.doesNotMatch(contents[0],/function (buildingTypeDetail|vehicleDetail|changeBuildingStatus|changeVehicleStatus)\(/);
});
test('Statusansicht: umbenannte Aktionsattribute verbinden Bestätigung und richtige Fachfunktion',async t=>{
    const f=fixture();f.state.tab='buildingtypes';
    const button={dataset:{statusActionId:'2',statusActionKind:'building',statusActionTarget:'false',statusActionLabel:'Wache 2'},addEventListener(type,fn){assert.equal(type,'click');this.click=fn;}};
    const content={querySelectorAll(selector){assert.equal(selector,'[data-status-action-kind]');return [button];}};
    const old=Object.getOwnPropertyDescriptor(globalThis,'window');let allow=false;
    Object.defineProperty(globalThis,'window',{configurable:true,value:{confirm:()=>allow}});
    t.after(()=>old?Object.defineProperty(globalThis,'window',old):delete globalThis.window);
    const v=createStatusViews({...f,pageRows:createPagination(f.state).pageRows,$:()=>content,render:()=>{}});
    v.decorateStatusViews();await button.click();assert.deepEqual(f.calls,[]);
    allow=true;await button.click();assert.equal(f.store.data.byBuilding.get('2').enabled,false);
    assert.match(f.statusState.message,/Erfolgreich bestätigt/);
    button.dataset={statusActionId:'10',statusActionKind:'vehicle',statusActionTarget:'false',statusActionLabel:'LF'};
    await button.click();assert.equal(f.store.data.vehicleById.get('10').status,6);
});
