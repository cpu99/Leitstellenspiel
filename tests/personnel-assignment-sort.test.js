import test from 'node:test';
import assert from 'node:assert/strict';
import { tableSorting, changeTableSort } from '../src/ui/sort-definitions.js';

const row=(id, name, assigned, station='Wache 1')=>({v:{id,name,type:'HLF',assignedPersonnel:assigned},station:{name:station},target:9,status:assigned===null?'unknown':'under'});
test('Personalzuweisung nutzt den gemeinsamen Dreifach-Sortierzyklus vor der Seitennavigation',()=>{
    const rows=[row('2','HLF 10',null),row('3','HLF 2',5,'Wache 2'),row('1','HLF 1',2)];
    const state={data:{},page:7}; const ids=()=>tableSorting(state,'personnel-assignment').rows(rows).map(r=>r.v.id);
    assert.deepEqual(ids(),['1','2','3']);
    assert.equal(changeTableSort(state,'personnel-assignment','Ist'),true); assert.equal(state.page,0);
    assert.deepEqual(ids(),['1','3','2']);
    changeTableSort(state,'personnel-assignment','Ist'); assert.deepEqual(ids(),['3','1','2']);
    changeTableSort(state,'personnel-assignment','Ist'); assert.deepEqual(ids(),['1','2','3']);
    changeTableSort(state,'personnel-assignment','Fahrzeug'); assert.deepEqual(ids(),['1','3','2']);
    assert.equal(changeTableSort(state,'personnel-assignment','Nicht vorhanden'),false);
    assert.deepEqual(rows.map(r=>r.v.id),['2','3','1']);
});
