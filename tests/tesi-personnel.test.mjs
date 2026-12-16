import test from 'node:test';
import assert from 'node:assert/strict';
import { planBuilding, trainingRules } from '../src/modules/personnel-planning.js';
import { assignmentTypes } from '../src/modules/personnel-assignment.js';

const key='disaster_response_technology';
const meta=(max,min=1,rules={[key]:{all:false,min:2}})=>({staff:{min,max,training:{rescue:rules}}});
const person=(id,trainings=[key],bound='')=>({id:String(id),trainings,bound,available:true});
function fixture(type='172',trailer='175',target=6,{trained=8,current=[],otherRules={},trailerRules={[key]:{min:2,all:false}},removeExcess=false}={}){
    const max={'171':5,'172':6,'173':7}[type]??6;
    const min=type==='172'?2:1;
    const v={id:'42',typeId:type,name:'TeSi',type:'TeSi',assignedPersonnel:current.length,maxPersonnelOverride:null};
    const station={id:'1',name:'SEG'};
    const metadata={[type]:meta(max,min,{[key]:{min:1,all:false},...otherRules})};
    const vehicles=[{id:42,vehicle_type:Number(type)}];
    if(trailer!==null){
        metadata[trailer]={isTrailer:true,staff:{min:0,max:0,training:{rescue:trailerRules}}};
        vehicles.push({id:43,vehicle_type:Number(trailer),tractive_vehicle_id:42});
    }
    const persons=[...current,...Array.from({length:trained},(_,i)=>person(i+100)),person(999,[])];
    return {rows:[{v,station,target}],snapshot:{persons,crew:new Map([['42',current]]),vehicles,bindings:new Map()},
        metadata,prefs:{types:{[type]:{target}},skipUntrained:true,policy:'any',removeExcess}};
}
const run=f=>planBuilding(f.rows,f.snapshot,f.metadata,f.prefs)[0];
test('TeSi: both documented tractor/trailer pairs fill every target seat with qualified crew',()=>{
    for(const [type,trailer,target] of [['171','174',5],['172','175',6],['172','175',2]]){
        const r=run(fixture(type,trailer,target));
        assert.equal(r.status,'complete');assert.equal(r.assignments.length,target);
        assert.ok(r.assignments.every(p=>p.trainings.includes(key)));
    }
});
test('TeSi: no untrained filler, existing qualified crew counts toward trailer minimum',()=>{
    const r=run(fixture('172','175',6,{trained:2,current:[person(1,[key],'TeSi')]}));
    assert.equal(r.status,'shortage');assert.equal(r.assignments.length,2);
    assert.ok(r.assignments.every(p=>p.trainings.includes(key)));
    const full=run(fixture('172','175',2,{trained:1,current:[person(1,[key],'TeSi')]}));
    assert.equal(full.status,'complete');assert.equal(full.assignments.length,1);
});
test('TeSi: undersized target or unqualified existing crew remains blocked',()=>{
    const low=run(fixture('171','174',1));assert.equal(low.status,'blocked');assert.match(low.reason,/Soll zu niedrig/);
    const bad=run(fixture('172','175',6,{current:[person(1,[],'TeSi')]}));
    assert.equal(bad.status,'blocked');assert.equal(bad.assignments.length,0);
});
test('TeSi: unrelated overlaps and unknown trailer combinations remain blocked',()=>{
    assert.throws(()=>trainingRules([meta(6),meta(0)]),/Überlappende Anhänger-Mindestquote/);
    for(const f of [fixture('172','174',6),fixture('40','175',6),
        fixture('172','175',6,{otherRules:{other:{min:1}},trailerRules:{[key]:{min:2},other:{min:1}}})]){
        const r=run(f);assert.equal(r.status,'blocked');assert.match(r.reason,/Überlappende Anhänger-Mindestquote/);
    }
    const f=fixture();f.snapshot.vehicles.push({id:44,vehicle_type:175,tractive_vehicle_id:42});
    assert.equal(run(f).status,'blocked');
});
test('TeSi: unknown/malformed metadata and higher live minimum stay fail-closed',()=>{
    const missing=fixture();delete missing.metadata['175'];assert.equal(run(missing).status,'blocked');
    const invalid=fixture('172','175',6,{trailerRules:{[key]:{min:'2'}}});assert.equal(run(invalid).status,'blocked');
    const high=fixture('172','175',6,{trailerRules:{[key]:{min:7}}});assert.equal(run(high).status,'blocked');
});
test('TeSi: unhitched vehicles retain full crew policy, including the existing MTW rule',()=>{
    for(const [type,target] of [['171',5],['172',6],['173',7]]){
        const f=fixture(type,null,target);
        f.metadata[type].staff.training={};
        const r=run(f);assert.equal(r.status,'complete');assert.equal(r.assignments.length,target);
        assert.ok(r.assignments.every(p=>p.trainings.includes(key)));
        const data={vehicleMeta:f.metadata,compactVehicles:[f.rows[0].v],vehicleByType:new Map([[type,[f.rows[0].v]]])};
        assert.equal(assignmentTypes(data)[0].globalSkip,false);
    }
});
test('TeSi: removing excess keeps qualified crew and target minimum',()=>{
    const current=[person(1,[key],'TeSi'),person(2,[key],'TeSi'),person(3,[],'TeSi')];
    const r=run(fixture('172','175',2,{current,removeExcess:true}));
    assert.equal(r.status,'complete');assert.deepEqual(r.removals.map(p=>p.id),['3']);
});
