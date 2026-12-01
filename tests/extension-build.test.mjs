import test from 'node:test';
import assert from 'node:assert/strict';
import {extensionCatalog,extensionInventory,extensionStatus,matchesExtensionStatus,mergeExtensionCart} from '../src/modules/extension-build.js';
const def=(caption,credits=100)=>({caption,credits});
const meta={
    0:{extensions:[def('A'),null,def('B')]},
    18:{extensions:[def('A'),def('B')]},
    19:{extensions:[def('Zelle'),def('Zelle'),null,def('A'),def('B')]},
    12:{extensions:[def('Führung',25000),def('Sanitätsdienst',25500)]},
    1:{extensions:[def('Klassenraum',100),def('Klassenraum',200)]}
};
const station=(id,typeId,small=false)=>({id:String(id),typeId:String(typeId),small,center:'10',name:'Wache '+id});
const e=(type_id,caption,available=true)=>({type_id,caption,available});
const pick=(name,target=1)=>({name,target});
const plan=(stations,selections,inventory={},cart=[])=>mergeExtensionCart(cart,stations,selections,meta,new Map(stations.map(s=>[s.id,inventory[s.id]??[]])));
test('SEG: zwei Erweiterungen für alle ausgewählten Wachen',()=>{
    const r=plan([station(1,12),station(2,12)],[pick('Führung'),pick('Sanitätsdienst')]);
    assert.equal(r.count,4); assert.equal(r.total,101000);
});
test('Warenkorb bleibt über Kategorien hinweg erhalten; keine Duplikate',()=>{
    const a=plan([station(1,12)],[pick('Führung')]);
    const b=plan([station(2,0)],[pick('A')],{},a.items);
    const c=plan([station(1,12)],[pick('Führung')],{},b.items);
    assert.equal(c.count,2); assert.equal(c.total,25100);
});
test('Kleinwache: vorhandene oder laufende Erweiterung blockiert weitere',()=>{
    for(const available of [true,false]){
        const r=plan([station(1,0,true)],[pick('B')],{'1':[e(0,'A',available)]});
        assert.equal(r.count,0); assert.equal(r.rejected.length,1);
    }
});
test('Kleinwache: widersprüchliche Auswahl und frühere Reservierungen',()=>{
    const s=station(1,0,true);
    assert.equal(plan([s],[pick('A'),pick('B')]).count,0);
    const a=plan([s],[pick('A')]);
    const b=plan([s],[pick('B')],{},a.items);
    assert.equal(b.count,1); assert.equal(b.rejected.length,1);
    assert.equal(b.items[0].name,'A');
});
test('Polizeikleinwache: zwei Zellen und eine normale Erweiterung',()=>{
    const s=station(1,6,true);
    const a=plan([s],[pick('Zelle',2),pick('A')],{'1':[e(0,'Zelle',false)]});
    assert.equal(a.count,2); assert.equal(a.rejected.length,0);
    const b=plan([s],[pick('B')],{'1':[e(0,'Zelle'),e(1,'Zelle'),e(3,'A')]});
    assert.equal(b.count,0); assert.equal(b.rejected.length,1);
    assert.equal(plan([s],[pick('Zelle',3)]).count,0);
});
test('Mehrfachausbau: Zielbestand, Bestandsstatus und konservative Kostenschätzung',()=>{
    const entry=extensionCatalog(meta,'1')[0];
    const inv=extensionInventory([e(0,'Klassenraum',false)]);
    assert.deepEqual(extensionStatus(entry,inv),{built:0,pending:1,missing:1});
    assert.equal(matchesExtensionStatus(entry,inv,'missing'),true);
    assert.equal(matchesExtensionStatus(entry,inv,'pending'),true);
    assert.equal(matchesExtensionStatus(entry,inv,'built'),false);
    const r=plan([station(1,1)],[pick('Klassenraum',2)],{'1':[e(0,'Klassenraum',false)]});
    assert.equal(r.count,1); assert.equal(r.total,200);
    assert.equal(r.items[0].requiresLiveCheck,true);
});
test('Unklare Bestandsdaten werden nicht als leer gewertet',()=>{
    assert.equal(extensionInventory(undefined),null);
    assert.equal(extensionInventory([e(0,'A'),e(0,'A')]),null);
    const r=mergeExtensionCart([], [station(1,0)], [pick('A')], meta,new Map());
    assert.equal(r.count,0); assert.equal(r.rejected.length,1);
});
