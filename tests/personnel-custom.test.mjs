import test from 'node:test';
import assert from 'node:assert/strict';
import { additionalTrainings, trainingCatalog, trainingOptionsForType, customTrainingError, mergeAdditionalTrainings } from '../src/modules/personnel-custom.js';
import { createSchoolingLoader, SCHOOLING_TTL } from '../src/modules/personnel-schooling-api.js';
import { assignmentRow, assignmentRows, verificationCandidate } from '../src/modules/personnel-assignment.js';
import { planBuilding } from '../src/modules/personnel-planning.js';
import { loadAssignmentPreferences, saveAssignmentPreferences } from '../src/core/storage.js';
import { createPersonnelAssignmentViews } from '../src/ui/views/personnel-assignment.js';
import { createPagination } from '../src/ui/tables.js';

const station={id:'1',center:'10',name:'Wache',typeId:'6'};
const schoolings={
    Polizei:[{key:'horse',caption:'Reiterstaffel'},{key:'other',caption:'Spezialausbildung'},{key:'shared',caption:'Drohnen-Schulung'}],
    Feuerwehr:[{key:'elw2',caption:'ELW 2 Lehrgang'},{key:'shared',caption:'Drohnen-Schulung'}],
    Wasserrettung:[{key:'coastal_helicopter',caption:'Hubschrauberpilot (Seenotrettung)'},{key:'coastal_helicopter_lift',caption:'Windenoperator'},{key:'emergency_paramedic_water_rescue',caption:'Wasserrettungsausbildung für Notfallsanitäter'}]
};
const buildingMeta={6:{schoolingTypes:['Polizei']},0:{schoolingTypes:['Feuerwehr']},50:{schoolingTypes:['Wasserrettung']}};
const meta={
    2:{caption:'Zugfahrzeug Pferdetransport',staff:{min:1,max:3}},
    3:{caption:'Fahrzeug mit Pflichtausbildung',staff:{min:1,max:3,training:{Polizei:{horse:{min:1}}}},schooling:{Polizei:{'Reiterstaffel':{min:1}}}},
    4:{caption:'Spezialfahrzeug',staff:{min:1,max:3,training:{Polizei:{other:{all:true}}}},schooling:{Polizei:{'Spezialausbildung':{all:true}}}},
    5:{isTrailer:true,staff:{min:0,max:0,training:{Polizei:{horse:{min:1}}}}}
};
const v=(id,type,assignedPersonnel=0,maxPersonnelOverride=null)=>({id:String(id),typeId:String(type),name:'V'+id,type:meta[type].caption,buildingId:'1',assignedPersonnel,maxPersonnelOverride});
const p=(id,trainings=[],bound='',available=true)=>({id:String(id),trainings,bound,available});
const extra=(key='horse',min=1)=>({key,min});
function fixture(vehicles,persons,types,options={},trailers=[]) {
    const rows=vehicles.map(car=>({v:car,station,target:types[car.typeId]?.target}));
    const crew=new Map(vehicles.map(car=>[car.id,persons.filter(x=>x.bound===car.name)]));
    const bindings=new Map([...crew].map(([id,c])=>[id,{count:c.length}]));
    const snapshot={persons,vehicles:vehicles.map(car=>({id:car.id,vehicle_type:car.typeId,caption:car.name})).concat(trailers),crew,bindings};
    return planBuilding(rows,snapshot,meta,{types,policy:'strict',...options});
}

test('Lehrgangskatalog: offizielle Bezeichnungen, tatsächliche Wachentypen und gemeinsame Lehrgänge',()=>{
    const catalog=trainingCatalog(schoolings);
    const car=v(1,2),data={vehicleByType:new Map([['2',[car]]]),byBuilding:new Map([['1',station]]),buildingMeta};
    const options=()=>trainingOptionsForType(data,'2',catalog);
    assert.deepEqual(options().map(x=>[x.key,x.display]),[['shared','Drohnen-Schulung'],['horse','Reiterstaffel'],['other','Spezialausbildung']]);
    // Kleinwache ohne eigenes Metadatenfeld hat dieselbe Schule.
    data.byBuilding.set('1',{...station,small:true});
    assert.equal(options().length,3);
    const other={...car,id:'2',buildingId:'2'};
    data.vehicleByType.get('2').push(other);
    data.byBuilding.set('2',{...station,id:'2',typeId:'0'});
    assert.deepEqual(options().map(x=>x.key),['shared']);
    data.byBuilding.set('1',{...station,typeId:'50'});
    data.vehicleByType.get('2').pop();
    assert.deepEqual(options().map(x=>x.label),['Hubschrauberpilot (Seenotrettung)','Wasserrettungsausbildung für Notfallsanitäter','Windenoperator']);
    data.byBuilding.set('1',{...station,typeId:'999'});
    assert.equal(options(),null);
    data.byBuilding.delete('1');
    assert.equal(options(),null);
    for(const invalid of [null,{},[],{Polizei:[{key:'a'}]},{Polizei:[{key:'a',caption:'A'},{key:'a',caption:'A'}]}])
        assert.throws(()=>trainingCatalog(invalid),/Lehrgangskatalog/);
});
test('Unzulässige oder nicht prüfbare eigene Quoten werden vor der Planung blockiert',()=>{
    const catalog=trainingCatalog(schoolings);
    assert.equal(customTrainingError(station,buildingMeta,catalog,[extra()]),'');
    assert.match(customTrainingError(station,buildingMeta,catalog,[extra('elw2')]),/ELW 2 Lehrgang/);
    assert.match(customTrainingError(station,buildingMeta,null,[extra()]),/nicht überprüfbar/);
    const car=v(1,2),person=p(11,['elw2']);
    const snapshot={persons:[person],vehicles:[{id:car.id,vehicle_type:car.typeId,caption:car.name}],crew:new Map([['1',[]]]),bindings:new Map([['1',{count:0}]])};
    const [result]=planBuilding([{v:car,station,target:1}],snapshot,meta,{types:{2:{target:1,additionalTrainings:[extra('elw2')]}},policy:'strict'},
        {validateAdditionalTraining:(r,extra)=>customTrainingError(r.station,buildingMeta,catalog,extra)});
    assert.equal(result.status,'blocked');assert.match(result.reason,/ELW 2 Lehrgang/);assert.equal(result.assignments.length,0);
});
test('Lehrgangskatalog wird nur auf Bedarf geladen, parallel dedupliziert und 24 Stunden gespeichert',async()=>{
    let calls=0,time=1000,fail=false;
    const stored=new Map();
    const deps={fetchSchoolings:async()=>{calls++;if(fail)throw Error('offline');return schoolings;},now:()=>time,read:k=>stored.get(k),write:(k,v)=>stored.set(k,v)};
    const loader=createSchoolingLoader(deps);
    assert.equal(calls,0);
    const first=loader.load(),second=loader.load();assert.equal(first,second);
    const loaded=await first;assert.equal(loaded.get('Polizei').get('horse'),'Reiterstaffel');assert.equal(calls,1);
    assert.equal(await loader.load(),loaded);assert.equal(calls,1);
    const fresh=createSchoolingLoader(deps);assert.equal((await fresh.load()).get('Feuerwehr').get('elw2'),'ELW 2 Lehrgang');assert.equal(calls,1);
    time+=SCHOOLING_TTL;fail=true;await assert.rejects(fresh.load(),/offline/);assert.equal(calls,2);
    fail=false;await fresh.load();assert.equal(calls,3);
});
test('Eigene Quoten validieren Anzahl, Eindeutigkeit und Kapazität',()=>{
    assert.deepEqual(additionalTrainings(undefined),[]);
    assert.deepEqual(additionalTrainings([extra('horse','2')],2),[extra('horse',2)]);
    for(const input of [null,{},[extra('',1)],[extra('horse',0)],[extra('horse',1.5)],[extra('horse','')],[extra(),extra()]])
        assert.throws(()=>additionalTrainings(input,3),/Ausbildungsquoten/);
    assert.throws(()=>additionalTrainings([extra('horse',2),extra('other',2)],3),/überschreiten/);
    assert.equal(assignmentRow(v(1,2,0,1),station,meta[2],{target:3,additionalTrainings:[extra('horse',2)]}).status,'unknown');
});
test('Ohne Pflichtausbildung: eigene Quote durchbricht globalen Skip und findet qualifiziertes Personal',()=>{
    const [r]=fixture([v(1,2)],[p(11),p(12,['horse']),p(13,['horse']),p(14,['other'])],{2:{target:3,additionalTrainings:[extra('horse',2)]}},{skipUntrained:true});
    assert.equal(r.status,'complete');
    assert.deepEqual(r.assignments.map(x=>x.id).sort(),['11','12','13']);
});
test('Volle Fahrzeuge mit eigener Quote werden trotz Schnellmodus berücksichtigt; Ignorieren hat Vorrang',()=>{
    const car=v(1,2,3), data={compactVehicles:[car],vehicleByType:new Map([['2',[car]]]),vehicleMeta:meta,byBuilding:new Map([['1',station]])};
    const types={2:{target:3,additionalTrainings:[extra()]}};
    const [row]=assignmentRows(data,types,{skipUntrained:true});
    assert.equal(row.status,'qualification');
    assert.equal(verificationCandidate(row,{planning:true}),true);
    assert.equal(assignmentRows(data,{2:{...types[2],ignored:true}},{skipUntrained:true})[0].status,'ignored');
    const [wrong]=fixture([car],[p(11,[],'V1'),p(12,[],'V1'),p(13,[],'V1'),p(14,['horse'])],types,{skipUntrained:true});
    assert.equal(wrong.status,'blocked'); assert.match(wrong.reason,/keine automatische Umbesetzung/);
    const [correct]=fixture([car],[p(11,['horse'],'V1'),p(12,[],'V1'),p(13,[],'V1')],types,{skipUntrained:true});
    assert.equal(correct.status,'complete'); assert.deepEqual(correct.assignments,[]);
});
test('Gleiche Pflichtquote wird erhöht, nicht doppelt gezählt; keine Absenkung der Pflichtquote',()=>{
    assert.deepEqual(mergeAdditionalTrainings([{key:'horse',min:2,all:false}],[extra()]),[{key:'horse',min:2,all:false}]);
    const [r]=fixture([v(1,3)],[p(11,['horse']),p(12,['horse']),p(13)],{3:{target:2,additionalTrainings:[extra('horse',2)]}});
    assert.equal(r.status,'complete'); assert.deepEqual(r.assignments.map(x=>x.id).sort(),['11','12']);
});
test('Verschiedene Mindestquoten bleiben getrennt und alle Pflichtplätze bleiben qualifiziert',()=>{
    const [r]=fixture([v(1,3)],[p(11,['horse','other']),p(12,['horse']),p(13,['other'])],{3:{target:2,additionalTrainings:[extra('other')]}});
    assert.equal(r.status,'complete'); assert.equal(new Set(r.assignments.map(x=>x.id)).size,2);
    const [all]=fixture([v(1,4)],[p(11,['horse']),p(12,['other']),p(13,['other','horse'])],{4:{target:2,additionalTrainings:[extra('horse')]}});
    assert.equal(all.status,'complete'); assert.ok(all.assignments.every(x=>x.trainings.includes('other')));
    const [conflict]=fixture([v(1,3)],[p(11,['other']),p(12,['other']),p(13,['horse'])],{3:{target:2,additionalTrainings:[extra('other',2)]}});
    assert.equal(conflict.status,'blocked'); assert.equal(conflict.assignments.length,0);
});
test('Anhängerpflicht wird mit eigener Quote verknüpft; offizielle Pflicht vor eigener Zusatzquote',()=>{
    const [r]=fixture([v(1,2)],[p(11,['horse']),p(12,['horse'])],{2:{target:2,additionalTrainings:[extra('horse',2)]}},{skipUntrained:true},[{id:'5',vehicle_type:5,tractive_vehicle_id:1}]);
    assert.equal(r.status,'complete');
    const [custom,official]=fixture([v(1,2),v(2,3)],[p(11,['horse'])],{2:{target:1,additionalTrainings:[extra()]},3:{target:1}},{skipUntrained:true});
    assert.equal(custom.status,'shortage'); assert.equal(official.status,'complete');
});
test('Bei Personalentfernung bleiben eigene Quoten erhalten',()=>{
    const [removal]=fixture([v(1,2,3)],[p(11,['horse'],'V1'),p(12,[],'V1'),p(13,[],'V1')],{2:{target:1,additionalTrainings:[extra()]}},{removeExcess:true});
    assert.equal(removal.status,'complete'); assert.deepEqual(new Set(removal.removals.map(x=>x.id)),new Set(['12','13']));
});
test('Eigene Quoten bleiben beim Speichern und erneuten Laden erhalten; alte Einstellungen kompatibel',()=>{
    const stored=new Map([['personnel_assignment_v1',{types:{2:{target:2},3:{ignored:true,target:1}}}]]);
    globalThis.GM_getValue=(key,fallback)=>stored.get(key)??fallback;
    globalThis.GM_setValue=(key,value)=>stored.set(key,structuredClone(value));
    try {
        const prefs=loadAssignmentPreferences();
        assert.equal(prefs.includeTraining,false);assert.equal(prefs.includeDeployed,false);
        prefs.includeTraining=true;prefs.includeDeployed=true;
        assert.deepEqual(prefs.types[2],{ignored:false,target:2});
        prefs.types[2].additionalTrainings=[extra()];
        saveAssignmentPreferences(prefs);
        assert.deepEqual(loadAssignmentPreferences().types[2].additionalTrainings,[extra()]);
        assert.deepEqual(loadAssignmentPreferences().types[3],{ignored:true,target:1});
        assert.equal(loadAssignmentPreferences().includeTraining,true);assert.equal(loadAssignmentPreferences().includeDeployed,true);
    } finally {delete globalThis.GM_getValue; delete globalThis.GM_setValue;}
});
test('Einstellungen: Lehrgänge bedarfsgerecht laden, filtern und ohne kompletten Neuaufbau bearbeiten',async()=>{
    const stored=new Map([['personnel_assignment_v1',{types:{2:{target:2}},skipUntrained:true}]]);
    globalThis.GM_getValue=(key,fallback)=>stored.get(key)??fallback;
    globalThis.GM_setValue=(key,value)=>stored.set(key,structuredClone(value));
    const car=v(1,2,2);
    const state={data:{centers:[{id:'10',name:'LS'}],compactVehicles:[car],vehicleByType:new Map([['2',[car]]]),vehicleMeta:meta,buildingMeta,byBuilding:new Map([['1',station]])},page:0,search:'',tab:'personnel-assignment'};
    let renders=0,fetches=0;
    const views=createPersonnelAssignmentViews({state,pageRows:createPagination(state).pageRows,render:()=>renders++,fetchSchoolings:async()=>{fetches++;return schoolings;}});
    const edit={dataset:{assignmentTrainingEdit:'2'}},add={dataset:{assignmentTrainingAdd:'2'},value:'horse'},
        count={dataset:{assignmentTrainingCount:'2',index:'0'},value:'2',validity:{}},
        remove={dataset:{assignmentTrainingRemove:'2',index:'0'}};
    const handlers={'[data-assignment-training-edit]':[edit],'[data-assignment-training-add]':[add],
        '[data-assignment-training-count]':[count],'[data-assignment-training-remove]':[remove]};
    const save={addEventListener:(event,fn)=>save[event]=fn};
    const row={innerHTML:'',querySelectorAll:sel=>handlers[sel]??[]};
    const body={innerHTML:'',querySelector:sel=>sel==='#lssstat-assignment-save'?save:null,querySelectorAll:sel=>handlers[sel]??[]};
    const details={isConnected:true,open:false,addEventListener:(event,fn)=>details[event]=fn};
    const root={querySelector:sel=>sel==='#lssstat-assignment-settings'?details:sel==='#lssstat-assignment-settings-body'?body:sel.includes('data-assignment-setting-row')?row:null,querySelectorAll:()=>[]};
    try {
        assert.doesNotMatch(views.personnelAssignmentView(),/Global ignoriert/);
        views.bindPersonnelAssignment(root);assert.equal(fetches,0);
        details.open=true;details.toggle();
        await new Promise(resolve=>setImmediate(resolve));
        assert.equal(fetches,1);assert.match(body.innerHTML,/Global ignoriert/);
        edit.onclick();
        assert.match(row.innerHTML,/Reiterstaffel/);assert.doesNotMatch(row.innerHTML,/ELW 2 Lehrgang/);
        add.value='elw2';add.onchange();assert.doesNotMatch(row.innerHTML,/ELW 2 Lehrgang/);
        add.value='horse';add.onchange();
        assert.doesNotMatch(row.innerHTML,/Global ignoriert/);
        count.oninput();assert.equal(renders,0);
        save.click();assert.equal(renders,1);
        assert.deepEqual(stored.get('personnel_assignment_v1').types[2].additionalTrainings,[extra('horse',2)]);
        assert.match(views.personnelAssignmentView(),/Ausbildung prüfen/);
        remove.onclick();assert.equal(renders,1);save.click();
        assert.equal(stored.get('personnel_assignment_v1').types[2].additionalTrainings,undefined);
        assert.match(row.innerHTML,/Global ignoriert/);
        assert.equal(renders,2);
    } finally {delete globalThis.GM_getValue; delete globalThis.GM_setValue;}
});
test('Anzeige verwendet Bestandsrevision für Cache-Invalidierung, wiederholte Render nutzen vorhandene Zeilen',()=>{
    const car=v(1,2,0),byBuilding=new Map([['1',station]]);
    const get=byBuilding.get.bind(byBuilding);let lookups=0,revision=1;
    byBuilding.get=key=>{lookups++;return get(key);};
    const state={data:{centers:[{id:'10',name:'LS'}],compactVehicles:[car],vehicleByType:new Map([['2',[car]]]),vehicleMeta:meta,buildingMeta,byBuilding},page:0,search:''};
    globalThis.GM_getValue=(key,fallback)=>fallback;
    try {
        const views=createPersonnelAssignmentViews({state,pageRows:createPagination(state).pageRows,render:()=>{},dataRevision:()=>revision});
        const first=views.personnelAssignmentView(),n=lookups;assert.ok(n>0);
        assert.equal(views.personnelAssignmentView(),first);assert.equal(lookups,n);
        car.assignedPersonnel=3;revision++;
        assert.notEqual(views.personnelAssignmentView(),first);assert.ok(lookups>n);
    } finally {delete globalThis.GM_getValue;}
});

test('Laufender Lehrgang: Schulzuordnung und exakter eindeutiger Katalogname',async()=>{
    const {courseKeyForStation}=await import('../src/modules/personnel-custom.js');
    const catalog=trainingCatalog(schoolings);
    const fire={...station,typeId:'0'};
    assert.equal(courseKeyForStation(fire,buildingMeta,catalog,'ELW 2 Lehrgang'),'elw2');
    assert.equal(courseKeyForStation(station,buildingMeta,catalog,'ELW 2 Lehrgang'),null);
    assert.equal(courseKeyForStation(fire,buildingMeta,catalog,'ELW 2'),null);
    const ambiguous=trainingCatalog({...schoolings,Feuerwehr:[...schoolings.Feuerwehr,{key:'different',caption:'ELW 2 Lehrgang'}]});
    assert.equal(courseKeyForStation(fire,buildingMeta,ambiguous,'ELW 2 Lehrgang'),null);
});
