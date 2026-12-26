import test from 'node:test';
import assert from 'node:assert/strict';
import { planBuilding, trainingRules } from '../src/modules/personnel-planning.js';
import { parsePersonnelTable } from '../src/modules/personnel-verification.js';
const station={id:'1',name:'Wache'};
const meta={
    2:{staff:{min:1,max:3}},
    29:{staff:{min:1,max:2,training:{Feuerwehr:{notarzt:{all:true}},Rettungsdienst:{notarzt:{all:true}}}}},
    34:{staff:{min:1,max:6,training:{Feuerwehr:{elw2:{all:true}}}}},
    133:{staff:{min:3,max:3,training:{Rettungsdienst:{care_service:{min:1},care_service_equipment:{min:2}}}}},
    128:{staff:{min:1,max:1,training:{Feuerwehr:{fire_drone:{all:true}}}}},
    999:{isTrailer:true,staff:{min:0,max:0,training:{Feuerwehr:{elw2:{min:1}}}}}
};
const p=(id,trainings=[],bound='',available=true)=>({id:String(id),trainings,bound,available});
function fixture(specs,persons,extra=[],prefs={}) {
    const rows=specs.map(([id,type,target])=>({v:{id:String(id),typeId:String(type),name:'V'+id,type:String(type),buildingId:'1',assignedPersonnel:0,maxPersonnelOverride:null},station,target}));
    const vehicles=rows.map(r=>({id:r.v.id,vehicle_type:r.v.typeId,caption:r.v.name})).concat(extra);
    const crew=new Map(rows.map(r=>[r.v.id,persons.filter(p=>p.bound===r.v.name)]));
    const bindings=new Map([...crew].map(([id,c])=>[id,{count:c.length}]));
    return {rows,snapshot:{persons,vehicles,crew,bindings},prefs:{types:Object.fromEntries(specs.map(([,type,target])=>[type,{target}])),policy:'strict',...prefs}};
}
const run=f=>planBuilding(f.rows,f.snapshot,meta,f.prefs);
test('NEF: identische Abteilungen werden dedupliziert; all bezieht sich auf Soll, nicht Max',()=>{
    assert.deepEqual(trainingRules([meta[29]]),[{key:'notarzt',all:true,min:0}]);
    const [r]=run(fixture([[1,29,1]],[p(11,['notarzt']),p(12)]));
    assert.equal(r.status,'complete'); assert.deepEqual(r.assignments.map(x=>x.id),['11']);
});
test('Bt-LKW benötigt drei getrennte passende Personen, auch bei Mehrfachausbildung',()=>{
    const f=fixture([[1,133,3]],[p(11,['care_service','care_service_equipment']),p(12,['care_service_equipment']),p(13,['care_service_equipment'])]);
    const [r]=run(f); assert.equal(r.status,'complete'); assert.equal(r.assignments.length,3);
    assert.equal(new Set(r.assignments.map(x=>x.id)).size,3);
    const [short]=run(fixture([[1,133,3]],[p(11,['care_service','care_service_equipment']),p(12,['care_service_equipment']),p(13)]));
    assert.equal(short.status,'shortage'); assert.equal(short.assignments.length,2);
    assert.match(short.reason,/care_service/);
});
test('Bestehende Crew erfüllt Mindestquoten; falsche Vollbesatzung bleibt blockiert',()=>{
    const [r]=run(fixture([[1,133,3]],[p(11,['care_service'],'V1'),p(12,['care_service_equipment']),p(13,['care_service_equipment'])]));
    assert.equal(r.status,'complete'); assert.equal(r.current,1); assert.equal(r.assignments.length,2);
    const [bad]=run(fixture([[1,133,3]],[p(11,['care_service'],'V1'),p(12,['care_service'],'V1'),p(13,['care_service_equipment'],'V1')]));
    assert.equal(bad.status,'blocked'); assert.equal(bad.assignments.length,0);
    assert.equal(run(fixture([[1,29,2]],[p(11,[],'V1'),p(12,['notarzt'])]))[0].status,'blocked');
});
test('Freie Personen einmal je Wache; Fachkräfte zuerst, Mehrfachausbildung möglichst frei',()=>{
    const f=fixture([[1,2,2],[2,34,2],[3,128,1]],[p(11,['elw2','fire_drone']),p(12,['elw2']),p(13,['elw2']),p(14,['fire_drone']),p(15),p(16),p(17,[],'anderes'),p(18,[],'',false)]);
    const r=run(f); assert.ok(r.every(x=>x.status==='complete'));
    assert.deepEqual(r[0].assignments.map(p=>p.id),['15','16']);
    assert.deepEqual(new Set(r[1].assignments.map(p=>p.id)),new Set(['12','13']));
    assert.deepEqual(r[2].assignments.map(p=>p.id),['14']);
    assert.equal(new Set(r.flatMap(x=>x.assignments.map(p=>p.id))).size,5);
});
test('Standard strikt ungeschult, optional bevorzugt oder beliebig',()=>{
    for (const [policy,expected] of [['strict',0],['prefer',1],['any',1]]) {
        const [r]=run(fixture([[1,2,1]],[p(11,['elw2']),p(12,[],'V2'),p(13,[],'',false)],[],{policy}));
        assert.equal(r.assignments.length,expected);
    }
});
test('Fest gekoppelter Anhänger bringt eigene Pflichtqualifikation mit',()=>{
    const [r]=run(fixture([[1,2,2]],[p(11),p(12,['elw2'])],[{id:'100',vehicle_type:999,tractive_vehicle_id:1}]));
    assert.equal(r.status,'complete'); assert.equal(r.assignments[0].id,'12');
    const [bad]=run(fixture([[1,2,2]],[p(11),p(12)],[{id:'100',vehicle_type:999,tractive_vehicle_id:1}]));
    assert.equal(bad.status,'shortage'); assert.equal(bad.assignments.length,0);
});
test('Uneindeutige, überbesetzte, ignorierte und unbekannte Fahrzeuge werden nicht beplant',()=>{
    const f=fixture([[1,2,1],[2,29,1],[3,34,1]],[p(11,[],'V1'),p(12,[],'V1'),p(13,['notarzt']),p(14,['elw2'])]);
    f.snapshot.crew.delete('2'); f.snapshot.bindings.set('2',{ambiguous:true}); f.prefs.types[34].ignored=true;
    assert.ok(run(f).every(r=>r.status==='blocked'&&r.assignments.length===0));
});
test('Detaillierte Personalzeilen: exakte Ausbildungsschlüssel, gebundene Verfügbare, Unterricht',()=>{
    const rows=[['1','["elw2","fire_drone"]','ELW 2','Verfügbar'],['2','[]','','Im Unterricht'],['3','[]','','Verfügbar']].map(([id,trainings,bound,status])=>({
        cells:[null,null,null,{textContent:bound},{textContent:status}], querySelector:()=>({value:id}), getAttribute:()=>trainings
    }));
    const table={querySelectorAll:s=>s==='thead th'?['','Name','Ausbildung','Gebunden an','Status','Optionen'].map(textContent=>({textContent})):rows};
    const doc={querySelector:s=>s==='#personal_table'?table:null};
    const parsed=parsePersonnelTable(doc,3,true); assert.deepEqual(parsed.map(p=>[p.trainings,p.bound,p.available]),[[['elw2','fire_drone'],'ELW 2',true],[[],'',false],[[],'',true]]);
    rows[0].getAttribute=()=>'{'; assert.throws(()=>parsePersonnelTable(doc,3,true),/Ausbildung/);
});
test('Nicht bestätigte abteilungsspezifische und überlappende Anhängerquoten werden blockiert',()=>{
    const differing={staff:{training:{A:{a:{all:true}},B:{b:{all:true}}}}};
    assert.throws(()=>trainingRules([differing]),/Abteilungsspezifische/);
    assert.throws(()=>trainingRules([meta[999],meta[999]]),/Überlappende/);
    assert.throws(()=>trainingRules([{staff:{training:{}},schooling:{A:{a:{all:true}}}}]),/Ausbildungsschlüssel/);
});

test('Global überspringen: frische Anhängerdaten entscheiden, keine Reservierung für ignorierte Fahrzeuge',()=>{
    const f=fixture([[1,2,1],[2,2,2],[3,29,1]],[p(11),p(12,['elw2']),p(13,['notarzt'])],
        [{id:'100',vehicle_type:999,tractive_vehicle_id:2}],{skipUntrained:true});
    const r=run(f);
    assert.equal(r[0].status,'ignored'); assert.equal(r[0].assignments.length,0);
    assert.equal(r[1].status,'complete'); assert.deepEqual(new Set(r[1].assignments.map(p=>p.id)),new Set(['11','12']));
    assert.equal(r[2].status,'complete'); assert.equal(r[2].assignments[0].id,'13');
});

test('Wiederholte Ausbildungsplätze bleiben eindeutig und Any-Strategie nach ID stabil',()=>{
    const f=fixture([[1,34,6],[2,34,6],[3,2,2]],Array.from({length:12},(_,i)=>p(100+i,['elw2'])).concat([p(4,['x']),p(5),p(6)]),[],{policy:'any'});
    const r=run(f); assert.ok(r.every(x=>x.status==='complete'));
    assert.equal(new Set(r.flatMap(x=>x.assignments.map(p=>p.id))).size,14);
    assert.deepEqual(r[2].assignments.map(p=>p.id),['4','5']);
});

test('Nur leere Legacy-Gruppen werden auch in der Planung übersprungen',()=>{
    const f=fixture([[1,2,2]],[p(11),p(12)],[],{skipUntrained:true});
    for(const tree of [{},{FW:{}},{FW:{},RD:{}}]) {
        const m={...meta[2],staff:{...meta[2].staff,training:tree},schooling:tree};
        assert.deepEqual(trainingRules([m]),[]);
        const [r]=planBuilding(f.rows,f.snapshot,{2:m},f.prefs);
        assert.equal(r.status,'ignored'); assert.deepEqual(r.assignments,[]);
    }
    assert.throws(()=>trainingRules([{staff:{training:{FW:{}}},schooling:{FW:{a:{min:1}}}}]),/Ausbildungsschlüssel/);
});


test('Benannte Nullquote bleibt Ausbildungsregel und wird in der Planung nicht ignoriert',()=>{
    for (const [type,key] of [[53,'dekon_p'],[64,'gw_wasserrettung']]) {
        for (const rule of [{min:0},{all:false},{min:0,all:false}]) {
            const m={staff:{min:1,max:2,training:{FW:{[key]:rule}}}};
            assert.deepEqual(trainingRules([m]),[{key,all:false,min:1}]);
            const f=fixture([[1,type,2]],[p(11),p(12,[key])],[],{skipUntrained:true});
            const [r]=planBuilding(f.rows,f.snapshot,{[type]:m},f.prefs);
            assert.equal(r.status,'complete');
            assert.ok(r.assignments.some(a=>a.trainings.includes(key)));
            const missing=fixture([[1,type,2]],[p(11),p(12)],[],{skipUntrained:true});
            const [short]=planBuilding(missing.rows,missing.snapshot,{[type]:m},missing.prefs);
            assert.equal(short.status,'shortage');
            assert.equal(short.assignments.length,0);
        }
    }
    assert.throws(()=>trainingRules([{schooling:{FW:{'Dekon-P':{min:0}}}}]),/Ausbildungsschlüssel/);
});

test('MTW-TeSi (173): alle vier Sollplätze qualifiziert, auch bei API min:0 oder min:1',()=>{
    const key='disaster_response_technology';
    const people=[p(11,[key]),p(12),p(13),p(14),p(15,[key]),p(16,[key]),p(17,[key])];
    for (const training of [{RD:{[key]:{min:0}}},{RD:{[key]:{min:1}}},{}]) {
        const m={staff:{min:1,max:7,training}};
        const f=fixture([[1,173,4]],people,[],{skipUntrained:true});
        const [r]=planBuilding(f.rows,f.snapshot,{173:m},f.prefs);
        assert.equal(r.status,'complete'); assert.equal(r.assignments.length,4);
        assert.ok(r.assignments.every(x=>x.trainings.includes(key)));
        const short=fixture([[1,173,4]],people.slice(0,4));
        const [a]=planBuilding(short.rows,short.snapshot,{173:m},short.prefs);
        assert.equal(a.status,'shortage'); assert.equal(a.assignments.length,1);
        assert.deepEqual(a.assignments[0].trainings,[key]);
        const existing=fixture([[1,173,4]],[p(11,[],'V1'),...people.slice(1)]);
        assert.equal(planBuilding(existing.rows,existing.snapshot,{173:m},existing.prefs)[0].status,'blocked');
    }
});

test('Entfernung standardmäßig aus; bei Freigabe Pflichtqualifikationen erhalten',()=>{
    const persons=[p(11,['elw2'],'V1'),p(12,['elw2'],'V1'),p(13,[],'V1')];
    assert.equal(run(fixture([[1,34,2]],persons))[0].status,'blocked');
    const [r]=run(fixture([[1,34,2]],persons,[],{removeExcess:true}));
    assert.equal(r.status,'complete');assert.deepEqual(r.removals.map(p=>p.id),['13']);assert.deepEqual(r.assignments,[]);
    const [bad]=run(fixture([[1,34,2]],[p(11,['elw2'],'V1'),p(12,[],'V1'),p(13,[],'V1')],[],{removeExcess:true}));
    assert.equal(bad.status,'blocked');assert.equal(bad.removals,undefined);
});
test('Entfernung: Anhängerausbildung schützen und Personen erst im Folgelauf freigeben',()=>{
    const persons=[p(11,['elw2'],'V1'),p(12,[],'V1'),p(13,[],'V1')];
    const f=fixture([[1,2,1],[2,2,1]],persons,[{id:'100',vehicle_type:999,tractive_vehicle_id:1}],{removeExcess:true});
    const [a,b]=run(f);assert.equal(a.status,'complete');assert.deepEqual(new Set(a.removals.map(p=>p.id)),new Set(['12','13']));assert.equal(b.status,'shortage');assert.equal(b.assignments.length,0);
});
test('Entfernung: nicht verfügbares Personal nicht lösen',()=>{
    const [r]=run(fixture([[1,2,1]],[p(11,[],'V1',false),p(12,[],'V1',false)],[],{removeExcess:true}));
    assert.equal(r.status,'blocked');assert.equal(r.removals,undefined);
});

test('Laufende Lehrgänge nur opt-in, zukünftige Qualifikation getrennt, auch gebundene Crew',()=>{
    const trainee=(id,bound='')=>({...p(id,[],bound,false),course:'ELW 2 Lehrgang'});
    const opts={resolveCourse:(_,name)=>name==='ELW 2 Lehrgang'?'elw2':null,labelTraining:k=>k==='elw2'?'ELW 2 Lehrgang':k};
    const people=[trainee(11,'V1'),trainee(12),p(13,['elw2']),trainee(14,'V99')];
    const f=fixture([[1,34,2]],people);
    assert.equal(run(f)[0].status,'blocked');
    f.prefs.includeTraining=true;
    const [r]=planBuilding(f.rows,f.snapshot,meta,f.prefs,opts);
    assert.equal(r.status,'complete');assert.equal(r.assignments[0].id,'13');
    assert.match(r.reason,/laufenden Lehrgang/);
    const second=fixture([[1,34,2]],[trainee(11,'V1'),trainee(12),trainee(14,'V99')],[],{includeTraining:true});
    const [planned]=planBuilding(second.rows,second.snapshot,meta,second.prefs,opts);
    assert.deepEqual(planned.assignments,[{id:'12',trainings:[],pendingTraining:'elw2'}]);
    assert.deepEqual(second.snapshot.persons[1].trainings,[]);
    const unknown=fixture([[1,34,1]],[{...trainee(12),course:'Anderer Lehrgang'}],[],{includeTraining:true});
    const [short]=planBuilding(unknown.rows,unknown.snapshot,meta,unknown.prefs,opts);
    assert.equal(short.status,'shortage');assert.match(short.reason,/ELW 2 Lehrgang fehlt/);
    assert.doesNotMatch(short.reason,/elw2/);
});
test('Ausgerückte nur opt-in, nicht fest gebunden, verfügbare Personen bevorzugt',()=>{
    const busy=(id,bound='')=>({...p(id,['elw2'],bound,false),deployed:true});
    const f=fixture([[1,34,2]],[busy(11),p(20,['elw2']),busy(12,'V99'),p(13,['elw2'],'',false)]);
    assert.equal(run(f)[0].status,'shortage');
    f.prefs.includeDeployed=true;
    const [r]=run(f);
    assert.equal(r.status,'complete');assert.deepEqual(new Set(r.assignments.map(p=>p.id)),new Set(['11','20']));
    const only=fixture([[1,2,1]],[busy(11),p(20,['elw2'])],[],{includeDeployed:true,policy:'any'});
    assert.equal(run(only)[0].assignments[0].id,'20');
});
test('Laufende Fremdausbildung nicht als ungeschultes Personal einplanen',()=>{
    const f=fixture([[1,2,1]],[{...p(1,[],'',false),course:'ELW 2 Lehrgang'}],[],{includeTraining:true});
    const [r]=planBuilding(f.rows,f.snapshot,meta,f.prefs,{resolveCourse:()=> 'elw2'});
    assert.equal(r.status,'shortage');
});
