import test from 'node:test';
import assert from 'node:assert/strict';
import { personnelBounds, assignmentTarget, assignmentRow, assignmentRows, assignmentTypes, assignmentFilterTypes, definitelyNoTraining } from '../src/modules/personnel-assignment.js';
const meta = {caption:'DLK 23', staff:{min:1,max:3}};
const station = {id:'1',center:'10',name:'Wache'};
const vehicle = {id:'2',typeId:'2',type:'DLK 23',name:'DLK',buildingId:'1',assignedPersonnel:3,maxPersonnelOverride:3};
const row = (changes = {}, prefs = {}, m = meta) => assignmentRow({...vehicle,...changes}, station,m,prefs);
test('Sollgrenzen und leeres Feld',()=>{
    const b = personnelBounds(meta);
    assert.equal(assignmentTarget('',b),3);
    for (const v of [0,4,1.5,'NaN','1.5']) assert.equal(assignmentTarget(v,b),null);
    assert.equal(assignmentTarget('1',b),1);
});
test('Ist-Zustände und individuelle Kapazität',()=>{
    assert.equal(row().status,'equal');
    assert.equal(row({assignedPersonnel:1}).status,'under');
    assert.equal(row({assignedPersonnel:5}).status,'over');
    assert.equal(row({maxPersonnelOverride:2}).target,2);
    assert.equal(row({maxPersonnelOverride:1},{target:3}).status,'over');
    assert.equal(row({maxPersonnelOverride:null}).target,3);
    assert.equal(row({}, {ignored:true}).status,'ignored');
    assert.equal(row({assignedPersonnel:null}).status,'unknown');
    assert.equal(row({maxPersonnelOverride:0}).status,'unknown');
    assert.equal(row({}, {}, {isTrailer:true}),null);
    assert.equal(row({}, {}, {staff:{min:0,max:0}}),null);
    assert.equal(row({}, {}, {} ).status,'unknown');
});
test('Leitstellen und nur vorhandene Typen',()=>{
    const other = {...vehicle,id:'3',buildingId:'4',assignedPersonnel:0};
    const d = {compactVehicles:[vehicle,other],byBuilding:new Map([['1',station],['4',{center:'20'}]]),vehicleMeta:{2:meta,9:{staff:{min:1,max:9}}},vehicleByType:new Map([['2',[vehicle,other]]])};
    assert.equal(assignmentRows(d,{}, {center:'10'}).length,1);
    assert.equal(assignmentRows(d,{}, {center:'20'})[0].status,'under');
    assert.equal(assignmentRows(d,{}, {search:'wache'}).length,1);
    assert.deepEqual(assignmentTypes(d).map(t=>t.id),['2']);
});

test('Fahrzeugtypfilter und Leitstellenfilter gemeinsam, individuelle Fahrzeuge',()=>{
    const hlf = {...vehicle,id:'3',typeId:'9',type:'HLF 20',name:'HLF Nord',assignedPersonnel:1};
    const other = {...vehicle,id:'4',buildingId:'4',assignedPersonnel:0};
    const sameName = {...vehicle,id:'5'};
    const trailer = {...vehicle,id:'6',typeId:'10',type:'Anhänger'};
    const unknown = {...vehicle,id:'7',typeId:'11',type:'Unbekannter Typ'};
    const d = {compactVehicles:[vehicle,hlf,other,sameName,trailer,unknown],
        byBuilding:new Map([['1',station],['4',{center:'20'}]]),
        vehicleMeta:{2:meta,9:{staff:{min:1,max:9}},10:{isTrailer:true}},
        vehicleByType:new Map([['2',[vehicle,other,sameName]],['9',[hlf]],['10',[trailer]],['11',[unknown]]])};
    assert.deepEqual(assignmentRows(d,{}, {center:'10',type:'2'}).map(r=>r.v.id),['2','5']);
    assert.deepEqual(assignmentRows(d,{}, {center:'20',type:'2'}).map(r=>r.v.id),['4']);
    assert.equal(assignmentRows(d,{}, {center:'20',type:'9'}).length,0);
    assert.deepEqual(assignmentRows(d,{}, {type:'9',search:'nord'}).map(r=>r.v.id),['3']);
    assert.equal(assignmentRows(d,{}, {type:'all'}).length,5);
    assert.deepEqual(assignmentFilterTypes(d).map(t=>t.id),['2','9','11']);
    assert.deepEqual(assignmentTypes(d).map(t=>t.id),['2','9']);
});

test('Unklare Daten erhalten konkrete Diagnose ohne Statusänderung',()=>{
    assert.match(row({assignedPersonnel:null}).reason,/Personalzähler/);
    assert.match(row({maxPersonnelOverride:0}).reason,/Fahrzeugmaximum ungültig \(0/);
    assert.match(row({maxPersonnelOverride:-1}).reason,/API-Wert ungültig/);
    assert.match(row({}, {target:9}).reason,/Soll-Wert/);
    assert.match(row({}, {}, {}).reason,/Besatzungsgrenzen/);
    assert.match(assignmentRow(vehicle,station,undefined).reason,/Fahrzeugtypdaten/);
    assert.match(assignmentRow(vehicle,null,meta).reason,/Wache fehlt/);
    assert.match(row({assignedPersonnel:null,maxPersonnelOverride:0}).reason,/Personalzähler.*Fahrzeugmaximum/);
    assert.equal(row().reason,undefined);
});

import { resolveBuildingBindings, verificationSignature, verificationEntry, VERIFICATION_TTL, parsePersonnelTable } from '../src/modules/personnel-verification.js';

test('Wachenprüfung: eindeutiger ELW und leere gleichnamige MTW', () => {
    const fleet = [{id:31689863,caption:'ELW 1 (SEG)'},{id:71530352,caption:'MTW-OV'},{id:71530354,caption:'MTW-OV'},{id:71351913,caption:'LKW'}];
    const persons = [{id:'1',bound:'ELW 1 (SEG)'},{id:'2',bound:'ELW 1 (SEG)'},{id:'3',bound:''}];
    const result = resolveBuildingBindings(fleet,persons);
    assert.deepEqual([...result.values()], [{count:2},{count:0},{count:0},{count:0}]);
    assert.deepEqual(resolveBuildingBindings(fleet,[...persons,{id:'4',bound:'MTW-OV'}]).get('71530352'), {count:null,ambiguous:true});
    assert.throws(()=>resolveBuildingBindings(fleet,[...persons,{id:'4',bound:'unbekannt'}]), /Personalbindung/);
    assert.throws(()=>resolveBuildingBindings(fleet,[...persons,persons[0]]), /Personalliste/);
    assert.throws(()=>resolveBuildingBindings([...fleet,fleet[0]],persons), /Fahrzeugliste/);
});

test('Personaltabelle nur bei plausibler Vollständigkeit akzeptieren', () => {
    const fakeRow = {cells:[null,null,null,{textContent:'ELW 1 (SEG)'}],querySelector:()=>({value:'123'})};
    const table = {querySelectorAll:s=>s==='thead th' ? ['', 'Name','Ausbildung','Gebunden an','Status','Optionen'].map(textContent=>({textContent})) : [fakeRow]};
    const doc = {querySelector:s=>s==='#personal_table'?table:null};
    assert.deepEqual(parsePersonnelTable(doc,1),[{id:'123',bound:'ELW 1 (SEG)'}]);
    assert.throws(()=>parsePersonnelTable(doc,2),/1 statt 2/);
    assert.throws(()=>parsePersonnelTable({querySelector:()=>null},1),/Personaltabelle/);
    assert.throws(()=>parsePersonnelTable({querySelector:s=>s==='#personal_table'?table:{}},1),/Personalseiten/);
});

test('Verifizierter Wert ersetzt API-Zähler nur bei gültigem Cache', () => {
    const v = {...vehicle,assignedPersonnel:1};
    const now = Date.now();
    const cache = {[v.id]:{count:3,at:now,signature:verificationSignature(v,station)}};
    const d = {compactVehicles:[v],byBuilding:new Map([[v.buildingId,station]]),vehicleMeta:{2:meta}};
    assert.equal(assignmentRows(d,{},{verificationCache:cache})[0].status,'equal');
    assert.equal(assignmentRows(d,{},{verificationCache:cache})[0].apiCount,1);
    assert.equal(v.assignedPersonnel,1);
    assert.equal(verificationEntry(v,station,cache,now+VERIFICATION_TTL),null);
    assert.equal(verificationEntry({...v,assignedPersonnel:2},station,cache,now),null);
    assert.equal(verificationEntry({...v,name:'Umbenannt'},station,cache,now),null);
    assert.equal(verificationEntry(v,{...station,personal:301},cache,now),null);
    cache[v.id] = {...cache[v.id],count:null,ambiguous:true};
    const ambiguous = assignmentRows(d,{},{verificationCache:cache})[0];
    assert.equal(ambiguous.status,'unknown');
    assert.match(ambiguous.reason,/gleichnamige/);
    assert.equal(assignmentRows(d,{2:{ignored:true}},{verificationCache:cache})[0].status,'ignored');
});

test('Fehlender Zähler bleibt unbekannt bis Null verifiziert wurde; feste Sollwerte', () => {
    const v = {...vehicle,assignedPersonnel:null,maxPersonnelOverride:null};
    const d = {compactVehicles:[v],byBuilding:new Map([[v.buildingId,station]]),vehicleMeta:{2:meta}};
    assert.equal(assignmentRows(d,{})[0].status,'unknown');
    assert.equal(assignmentRows(d,{})[0].target,3);
    const cache = {[v.id]:{count:0,at:Date.now(),signature:verificationSignature(v,station)}};
    const verified = assignmentRows(d,{},{verificationCache:cache})[0];
    assert.equal(verified.status,'under');
    assert.equal(verified.v.assignedPersonnel,0);
    assert.equal(assignmentTarget('',{min:4,max:4}),4);
    assert.equal(assignmentTarget(3,{min:4,max:4}),4);
});

import { parseVehicleAssignments, resolveAmbiguousBindings } from '../src/modules/personnel-verification.js';
const twinFleet = [{id:'10',caption:'MTW-TZ'},{id:'11',caption:'MTW-TZ'},{id:'12',caption:'ELW'}];
const twinPeople = Array.from({length:10},(_,i)=>({id:String(i+1),bound:i<8?'MTW-TZ':i===8?'ELW':''}));
function fakeVehicleDoc(ids, assigned, options={}) {
    const rows = ids.map(id => {
        const button = {getAttribute:()=>id};
        return {hasAttribute:()=>false, querySelectorAll:s=>s==='[personal_id]'?[button]:s==='.btn-assigned'&&assigned.includes(id)?[button]:[]};
    });
    const table = {querySelectorAll:s=>s==='tbody tr'?rows:s==='.btn-assigned'?assigned.map(()=>({})):[]};
    return {querySelector:s=>s==='#personal_table'?(options.missing?null:table):options.paging?{}:null};
}
test('Roh-HTML: .btn-assigned zählt Personen anhand ihrer IDs, nicht des sichtbaren Zählers',()=>{
    const ids = twinPeople.map(p=>p.id);
    assert.deepEqual([...parseVehicleAssignments(fakeVehicleDoc(ids,['1','2','3','4']),twinPeople,'MTW-TZ')],['1','2','3','4']);
    assert.equal(parseVehicleAssignments(fakeVehicleDoc(ids,[]),twinPeople,'MTW-TZ').size,0);
    assert.throws(()=>parseVehicleAssignments(fakeVehicleDoc(ids.slice(1),[]),twinPeople,'MTW-TZ'),/statt/);
    assert.throws(()=>parseVehicleAssignments(fakeVehicleDoc([...ids.slice(1),ids[1]],[]),twinPeople,'MTW-TZ'),/Personal-ID/);
    assert.throws(()=>parseVehicleAssignments(fakeVehicleDoc(ids,['9']),twinPeople,'MTW-TZ'),/widerspricht/);
    assert.throws(()=>parseVehicleAssignments(fakeVehicleDoc(ids,[],{missing:true}),twinPeople,'MTW-TZ'),/fehlt/);
    assert.throws(()=>parseVehicleAssignments(fakeVehicleDoc(ids,[],{paging:true}),twinPeople,'MTW-TZ'),/Personalseiten/);
});
test('Nur uneindeutige ausgewählte Fahrzeuge laden und auch 3/5 statt 4/4 korrekt erkennen',async()=>{
    const calls=[];
    const result = await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11','12'],async v=>{
        calls.push(v.id);
        return new Set(v.id==='10'?['1','2','3']:['4','5','6','7','8']);
    });
    assert.deepEqual(calls,['10','11']);
    assert.deepEqual([...result.values()],[{count:3,source:'vehicle'},{count:5,source:'vehicle'},{count:1}]);
    const single = await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10'],async()=>new Set(['1','2','3','4']));
    assert.equal(single.get('10').count,4);
    assert.equal(single.get('11').ambiguous,true);
});
test('Widersprüchliche Namensgruppe bleibt unklar, keine doppelte Personal-ID',async()=>{
    const run = fn => resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11'],fn);
    for (const fn of [async()=>new Set(['1','2','3','4']),async v=>new Set(v.id==='10'?['1','2','3']:['4','5','6'])]) {
        const result = await run(fn);
        assert.equal(result.get('10').count,null);
        assert.match(result.get('11').error,/widersprechen/);
    }
});
test('Einzelfehler und Abbruch bleiben offen, erfolgreiche Teilprüfung bleibt erhalten',async()=>{
    const calls=[];
    const result = await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11'],async v=>{
        calls.push(v.id);
        if(v.id==='11') throw Object.assign(Error('HTTP 429'),{stopVerification:true});
        return new Set(['1','2','3','4']);
    });
    assert.deepEqual(calls,['10','11']);
    assert.equal(result.get('10').count,4);
    assert.equal(result.get('11').ambiguous,true);
    assert.equal(result.get('11').stopVerification,true);
    const stopped = await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11'],async()=>{throw Error('darf nicht laufen')},()=>true);
    assert.equal(stopped.get('10').ambiguous,true);
});

import { assertSameVehicleInventory } from '../src/modules/personnel-verification.js';
const regressionStation = {id:'23675191', vehicles:2};
const regressionLoaded = [
    {id:'130026093', buildingId:regressionStation.id, name:'HLF Schiene', typeId:'163', assignedPersonnel:null, maxPersonnelOverride:9},
    {id:'129137768', buildingId:regressionStation.id, name:'DLK 23', typeId:'2', assignedPersonnel:0, maxPersonnelOverride:3}
];
const regressionFresh = [
    {id:130026093, building_id:23675191, caption:'HLF Schiene', vehicle_type:163, assigned_personnel_count:9, max_personnel_override:9},
    {id:129137768, building_id:23675191, caption:'DLK 23', vehicle_type:2, assigned_personnel_count:0, max_personnel_override:3}
];
test('Eigene HLF-Personalzuweisung blockiert nachfolgende DLK-Prüfung derselben Wache nicht',()=>{
    assert.doesNotThrow(()=>assertSameVehicleInventory(regressionStation,regressionLoaded,regressionFresh));
    assert.doesNotThrow(()=>assertSameVehicleInventory(regressionStation,regressionLoaded,regressionFresh.map(v=>({...v,assigned_personnel_count:undefined}))));
    assert.equal(regressionLoaded[0].assignedPersonnel,null);
});
test('Tatsächliche Bestands- und Kapazitätsänderungen bleiben blockiert',()=>{
    const verify = fleet => assertSameVehicleInventory(regressionStation,regressionLoaded,fleet);
    for (const change of [{id:987},{building_id:123},{caption:'Anderes HLF'},{vehicle_type:4},{max_personnel_override:8}]) {
        assert.throws(()=>verify([{...regressionFresh[0],...change},regressionFresh[1]]),/Fahrzeugbestand/);
    }
    assert.throws(()=>verify(regressionFresh.slice(0,1)),/Fahrzeugbestand/);
    assert.throws(()=>verify([...regressionFresh,{...regressionFresh[0],id:99}]),/Fahrzeugbestand/);
    assert.throws(()=>verify([regressionFresh[0],regressionFresh[0]]),/Fahrzeugbestand/);
    assert.doesNotThrow(()=>verify([...regressionFresh].reverse()));
});
test('Explizit gewordener API-Standard ist keine tatsächliche Kapazitätsänderung',()=>{
    const loaded = [{...regressionLoaded[0],maxPersonnelOverride:null},regressionLoaded[1]];
    const metadata = {163:{staff:{min:1,max:9}}};
    assert.doesNotThrow(()=>assertSameVehicleInventory(regressionStation,loaded,regressionFresh,metadata));
    assert.doesNotThrow(()=>assertSameVehicleInventory(regressionStation,regressionLoaded,[{...regressionFresh[0],max_personnel_override:undefined},regressionFresh[1]],metadata));
    assert.throws(()=>assertSameVehicleInventory(regressionStation,loaded,[{...regressionFresh[0],max_personnel_override:8},regressionFresh[1]],metadata),/Fahrzeugbestand/);
    assert.throws(()=>assertSameVehicleInventory(regressionStation,loaded,regressionFresh),/Fahrzeugbestand/);
});

test('Global ignorieren: nur vorhandene mögliche Ausbildungsanhänger derselben Wache zählen',()=>{
    const other={...vehicle,id:'3',typeId:'9',maxPersonnelOverride:null};
    const trained={...vehicle,id:'4',typeId:'29'};
    const elsewhere={...vehicle,id:'5',buildingId:'10'};
    const trailer={...vehicle,id:'6',typeId:'100'};
    const d={compactVehicles:[vehicle,other,trained,elsewhere,trailer],byBuilding:new Map([['1',station],['10',{...station,id:'10'}]]),
        vehicleMeta:{2:meta,9:{staff:{min:1,max:9}},29:{staff:{min:1,max:2,training:{RD:{notarzt:{all:true}}}}},
            100:{isTrailer:true,tractiveVehicles:[9],staff:{training:{FW:{a:{min:1}}}}}},
        vehicleByType:new Map([['2',[vehicle,elsewhere]],['9',[other]],['29',[trained]],['100',[trailer]]])};
    const prefs={2:{target:2}};
    assert.deepEqual(assignmentRows(d,prefs,{skipUntrained:true}).map(r=>r.status),['ignored','under','over','ignored']);
    assert.equal(prefs[2].target,2); assert.equal(assignmentRows(d,prefs)[0].target,2);
    assert.deepEqual(Object.fromEntries(assignmentTypes(d).map(t=>[t.id,t.globalSkip])),{'2':true,'9':false,'29':false});
    d.vehicleMeta[100].tractiveVehicles=undefined;
    assert.deepEqual(assignmentRows(d,prefs,{skipUntrained:true}).map(r=>r.status),['over','under','over','ignored']);
    assert.equal(assignmentTypes(d).find(t=>t.id==='2').globalSkip,false);
    // Katalogeintrag allein darf keine Wache blockieren.
    d.compactVehicles.pop(); d.vehicleByType.delete('100');
    assert.deepEqual(assignmentRows(d,prefs,{skipUntrained:true}).map(r=>r.status),['ignored','ignored','over','ignored']);
});
test('Keine Ausbildung: nur wirklich leere Legacy-/Technikgruppen',()=>{
    for (const tree of [undefined,null,{},{FW:{}},{FW:{},RD:{}}]) {
        assert.equal(definitelyNoTraining({staff:{training:tree},schooling:tree}),true);
    }
    for (const tree of [{FW:{a:{min:0}}},{FW:{a:{all:false}}},{FW:{a:{min:0,all:false}}},{FW:{a:{all:true}}},{FW:{a:{min:1}}},{FW:{a:{}}},{FW:{a:{min:'0'}}},{FW:{a:{min:0,extra:true}}},{FW:null},[],{FW:{'':{min:0}}}]) {
        assert.equal(definitelyNoTraining({staff:{training:tree}}),false);
        assert.equal(definitelyNoTraining({schooling:tree}),false);
    }
    assert.equal(definitelyNoTraining(null),false);
});

import { cacheBuildingBindings } from '../src/modules/personnel-verification.js';
test('Wachenprüfung speichert auch eindeutige Fahrzeuge außerhalb des Filters, nicht ungeprüfte Namensgruppen',()=>{
    const fleet=[vehicle,{...vehicle,id:'3'},{...vehicle,id:'4'},{...vehicle,id:'5'}];
    const cache={}; const now=Date.now();
    const bindings=new Map([['2',{count:2}],['3',{count:0}],['4',{count:null,ambiguous:true}],['5',{count:null,ambiguous:true,stopVerification:true}]]);
    cacheBuildingBindings(cache,fleet,station,bindings,['2','5'],now);
    assert.equal(verificationEntry(fleet[0],station,cache,now).count,2);
    assert.equal(verificationEntry(fleet[1],station,cache,now).count,0);
    assert.equal(cache['4'],undefined); assert.equal(cache['5'],undefined);
    assert.equal(verificationEntry(fleet[1],station,cache,now+VERIFICATION_TTL),null);
});
test('Typfilter nutzt Fahrzeugtypindex statt gesamten Bestand zu durchlaufen',()=>{
    const d={get compactVehicles(){throw Error('Vollscan nicht erforderlich');}, vehicleByType:new Map([['2',[vehicle]]]),byBuilding:new Map([['1',station]]),vehicleMeta:{2:meta}};
    assert.equal(assignmentRows(d,{},{type:'2'})[0].v.id,'2');
});


test('Dekon-P und GW-Wasserrettung mit benanntem min:0 bleiben im globalen Filter',()=>{
    const dekon={...vehicle,id:'53',typeId:'53',assignedPersonnel:0,maxPersonnelOverride:null};
    const water={...vehicle,id:'64',typeId:'64',assignedPersonnel:0,maxPersonnelOverride:null};
    const d={compactVehicles:[vehicle,dekon,water],byBuilding:new Map([['1',station]]),
        vehicleMeta:{2:meta,53:{caption:'Dekon-P',staff:{min:1,max:6,training:{FW:{dekon_p:{min:0}}}}},
            64:{caption:'GW-Wasserrettung',staff:{min:1,max:4,training:{FW:{gw_wasserrettung:{min:0}}}}}},
        vehicleByType:new Map([['2',[vehicle]],['53',[dekon]],['64',[water]]])};
    assert.deepEqual(assignmentRows(d,{},{skipUntrained:true}).map(r=>r.status),['ignored','under','under']);
    assert.deepEqual(Object.fromEntries(assignmentTypes(d).map(t=>[t.id,t.globalSkip])),{'2':true,'53':false,'64':false});
});

import { verificationCandidate } from '../src/modules/personnel-assignment.js';
test('Manuelle Prüfung enthält scheinbar volle Fahrzeuge und alte Wachen-Schätzungen',()=>{
    const r={status:'equal',station};
    assert.equal(verificationCandidate(r),true);
    assert.equal(verificationCandidate({...r,verified:{count:4}}),true);
    assert.equal(verificationCandidate({...r,verified:{count:4,source:'vehicle'}}),false);
    assert.equal(verificationCandidate({...r,verified:{count:4,source:'vehicle'}},{force:true}),true);
    assert.equal(verificationCandidate(r,{planning:true}),false);
    assert.equal(verificationCandidate(r,{planning:true,force:true}),true);
    assert.equal(verificationCandidate({...r,status:'ignored'},{force:true}),false);
});
test('Einzelprüfung eines eindeutig benannten Fahrzeugs: drei statt vier laut Wachenliste',async()=>{
    const fleet=[{id:'10',caption:'MTW-TeSi',assigned_personnel_count:4}];
    const persons=Array.from({length:5},(_,i)=>({id:String(i+1),bound:i<4?'MTW-TeSi':''}));
    const ids=persons.map(p=>p.id), calls=[];
    const result=await resolveAmbiguousBindings(resolveBuildingBindings(fleet,persons),fleet,persons,['10'],async v=>{
        calls.push(v.id); return parseVehicleAssignments(fakeVehicleDoc(ids,['1','2','3']),persons,v.caption);
    },()=>false,true);
    assert.deepEqual(calls,['10']); assert.equal(result.get('10').count,3); assert.equal(result.get('10').source,'vehicle');
    assert.match(result.get('10').warning,/weicht/);
    const stopped=await resolveAmbiguousBindings(resolveBuildingBindings(fleet,persons),fleet,persons,['10'],async()=>{throw Error('darf nicht laufen')},()=>true,true);
    assert.equal(stopped.get('10').ambiguous,true); assert.equal(stopped.get('10').count,null);
    const invalid=await resolveAmbiguousBindings(resolveBuildingBindings(fleet,persons),fleet,persons,['10'],async v=>parseVehicleAssignments(fakeVehicleDoc(ids,['1','5']),persons,v.caption),()=>false,true);
    assert.equal(invalid.get('10').ambiguous,true);
});
test('Vollständige Einzelprüfung erkennt 3/5 auch bei gleichen Namen; Doppelnennungen bleiben Fehler',async()=>{
    const result=await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11'],async v=>new Set(v.id==='10'?['1','2','3']:['4','5','6','7','8']),()=>false,true);
    assert.equal(result.get('10').count,3); assert.equal(result.get('11').count,5);
    const conflict=await resolveAmbiguousBindings(resolveBuildingBindings(twinFleet,twinPeople),twinFleet,twinPeople,['10','11'],async()=>new Set(['1','2','3']),()=>false,true);
    assert.equal(conflict.get('10').ambiguous,true); assert.equal(conflict.get('11').ambiguous,true);
});
test('MTW-TeSi bleibt bei leerer API-Ausbildungsgruppe sichtbar',()=>{
    const v={...vehicle,typeId:'173',type:'MTW-TeSi'};
    const d={compactVehicles:[v],byBuilding:new Map([[v.buildingId,station]]),vehicleByType:new Map([['173',[v]]]),vehicleMeta:{173:{staff:{min:1,max:7,training:{RD:{}}}}}};
    assert.notEqual(assignmentRows(d,{},{skipUntrained:true})[0].status,'ignored');
});

test('Personalbestands-Abweichung aktualisiert nur bei Bedarf, verwendet neue Zähler, begrenzt Wiederholungen',async()=>{
    const {parseWithPersonnelRefresh,createPersonnelCountRefresh}=await import('../src/modules/personnel-verification.js');
    const docFor=(n,status='Verfügbar')=>{
        const rows=Array.from({length:n},(_,i)=>({cells:[null,null,null,{textContent:''},{textContent:status}],querySelector:()=>({value:String(i+1)}),getAttribute:()=> '[]'}));
        const table={querySelectorAll:s=>s==='thead th'?['','Name','Ausbildung','Gebunden an','Status'].map(textContent=>({textContent})):rows};
        return {querySelector:s=>s==='#personal_table'?table:null};
    };
    const station={personal:36}, later={personal:40};
    let calls=0,time=0;
    const refresh=createPersonnelCountRefresh(async()=>{calls++;station.personal=37;later.personal=41;},{now:()=>time,cooldown:300000});
    assert.equal((await parseWithPersonnelRefresh(docFor(36),station,true,refresh)).length,36);assert.equal(calls,0);
    const persons=await parseWithPersonnelRefresh(docFor(37,'Im Unterricht: ELW 2 Lehrgang'),station,true,refresh);
    assert.equal(calls,1);assert.equal(persons[0].course,'ELW 2 Lehrgang');assert.equal(persons[0].available,false);assert.deepEqual(persons[0].trainings,[]);
    assert.equal((await parseWithPersonnelRefresh(docFor(41,'Im Fahrzeug: FwK'),later,true,refresh))[0].deployed,true);assert.equal(calls,1);
    await assert.rejects(parseWithPersonnelRefresh(docFor(39),station,true,refresh),/39 statt 37/);assert.equal(calls,1);
    time=300000;
    await assert.rejects(parseWithPersonnelRefresh(docFor(39),station,true,refresh),/39 statt 37/);assert.equal(calls,2);
});

test('Nachträglicher Zuwachs: nur neue ungebundene IDs, keine Änderungen alter Qualifikationen',async()=>{
    const {assertRecruitmentOnly}=await import('../src/modules/personnel-verification.js');
    const old=[{id:'1',bound:'',trainings:['fwk'],available:true,course:null,deployed:false}];
    const newPerson={id:'2',bound:'',trainings:[],available:true,course:null,deployed:false};
    const fresh=[{...old[0],bound:'V1'},newPerson];
    assert.equal(assertRecruitmentOnly(old,fresh),fresh);
    assert.throws(()=>assertRecruitmentOnly(old,[{...old[0],trainings:[]},newPerson]),/Werbung/);
    assert.throws(()=>assertRecruitmentOnly(old,[old[0],{...newPerson,bound:'V2'}]),/Werbung/);
    assert.throws(()=>assertRecruitmentOnly(old,[{...newPerson,id:'3'},newPerson]),/Werbung/);
});
