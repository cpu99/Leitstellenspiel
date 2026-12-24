import test from 'node:test';
import assert from 'node:assert/strict';
import { additionalTrainings, trainingCatalog, mergeAdditionalTrainings } from '../src/modules/personnel-custom.js';
import { assignmentRow, assignmentRows, verificationCandidate } from '../src/modules/personnel-assignment.js';
import { planBuilding } from '../src/modules/personnel-planning.js';
import { loadAssignmentPreferences, saveAssignmentPreferences } from '../src/core/storage.js';
import { createPersonnelAssignmentViews } from '../src/ui/views/personnel-assignment.js';
import { createPagination } from '../src/ui/tables.js';

const station={id:'1',center:'10',name:'Wache'};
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

test('Eigene Ausbildungskataloge verwenden exakte Schlüssel und nur eindeutige Labels',()=>{
    assert.deepEqual(trainingCatalog(meta),[{key:'horse',label:'Reiterstaffel'},{key:'other',label:'Spezialausbildung'}]);
    const ambiguous={staff:{training:{P:{a:{min:1},b:{min:1}}}},schooling:{P:{X:{min:1},Y:{min:1}}}};
    assert.deepEqual(trainingCatalog({1:ambiguous}),[{key:'a',label:'a'},{key:'b',label:'b'}]);
    assert.equal(trainingCatalog({...meta,6:{staff:{training:{P:{horse:{min:1}}}},schooling:{P:{'Anderer Name':{min:1}}}}}).find(x=>x.key==='horse').label,'horse');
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
        assert.deepEqual(prefs.types[2],{ignored:false,target:2});
        prefs.types[2].additionalTrainings=[extra()];
        saveAssignmentPreferences(prefs);
        assert.deepEqual(loadAssignmentPreferences().types[2].additionalTrainings,[extra()]);
        assert.deepEqual(loadAssignmentPreferences().types[3],{ignored:true,target:1});
    } finally {delete globalThis.GM_getValue; delete globalThis.GM_setValue;}
});
test('Einstellungen: eigene Ausbildung trotz globalem Skip hinzufügen, Anzahl bearbeiten, speichern und löschen',()=>{
    const stored=new Map([['personnel_assignment_v1',{types:{2:{target:2}},skipUntrained:true}]]);
    globalThis.GM_getValue=(key,fallback)=>stored.get(key)??fallback;
    globalThis.GM_setValue=(key,value)=>stored.set(key,structuredClone(value));
    const car=v(1,2,2);
    const state={data:{centers:[{id:'10',name:'LS'}],compactVehicles:[car],vehicleByType:new Map([['2',[car]]]),vehicleMeta:meta,byBuilding:new Map([['1',station]])},page:0,search:''};
    let renders=0;
    const views=createPersonnelAssignmentViews({state,pageRows:createPagination(state).pageRows,render:()=>renders++});
    function bind(events={}) {
        const save={addEventListener:(event,fn)=>save[event]=fn};
        views.bindPersonnelAssignment({
            querySelector:sel=>sel==='#lssstat-assignment-save'?save:null,
            querySelectorAll:sel=>events[sel]??[]
        });
        return save;
    }
    try {
        assert.match(views.personnelAssignmentView(),/Global ignoriert/);
        const edit={dataset:{assignmentTrainingEdit:'2'}};
        bind({'[data-assignment-training-edit]':[edit]}); edit.onclick();
        assert.match(views.personnelAssignmentView(),/Reiterstaffel/);
        const add={dataset:{assignmentTrainingAdd:'2'},value:'horse'};
        bind({'[data-assignment-training-add]':[add]}); add.onchange();
        assert.doesNotMatch(views.personnelAssignmentView(),/Global ignoriert/);
        const count={dataset:{assignmentTrainingCount:'2',index:'0'},value:'2',validity:{}};
        const save=bind({'[data-assignment-training-count]':[count]});count.oninput();save.click();
        assert.deepEqual(stored.get('personnel_assignment_v1').types[2].additionalTrainings,[extra('horse',2)]);
        assert.match(views.personnelAssignmentView(),/Ausbildung prüfen/);
        const remove={dataset:{assignmentTrainingRemove:'2',index:'0'}};
        const save2=bind({'[data-assignment-training-remove]':[remove]});remove.onclick();save2.click();
        assert.equal(stored.get('personnel_assignment_v1').types[2].additionalTrainings,undefined);
        assert.match(views.personnelAssignmentView(),/Global ignoriert/);
        assert.ok(renders>=4);
    } finally {delete globalThis.GM_getValue; delete globalThis.GM_setValue;}
});
