import test from 'node:test';
import assert from 'node:assert/strict';
import { extensionOfferId, inspectExtensionOffers, checkExtensionLine } from '../src/core/extension-build-api.js';
const origin='https://www.leitstellenspiel.de', id='42';
const path=(type=30)=>'/buildings/42/extension/credits/'+type+'?redirect_building_id=42';
const a=(href=path(),name='Waldbrand',opts={})=>{
    const row={textContent:name+' 100.000 Credits',querySelectorAll:()=>[{textContent:name},{textContent:'100.000 Credits'}]};
    return {getAttribute:k=>k==='href'?href:k==='data-method'?opts.method??null:null,
        textContent:opts.label??'100.000 Credits',matches:()=>!!opts.disabled,
        closest:s=>s==='tr'?(opts.noRow?null:row):opts.ancestor?{}:null};
};
const doc=(...links)=>({querySelectorAll:()=>links});
test('Erweiterungskaufpfad: konkrete Wache, Credits, genau ein Rücksprungparameter',()=>{
    assert.equal(extensionOfferId(path(),id),'30');
    for(const bad of [path()+'&extra=1',path().replace('/credits/','/coins/'),path().replace('/42/','/43/'),path().replace('=42','=43'),path()+'#x',path('30\n'),path('x')])assert.equal(extensionOfferId(bad,id),null);
});
test('Live-Angebot wird über exakten Namen statt Katalogindex erkannt',()=>{
    const r=inspectExtensionOffers(doc(a()),id,'Waldbrand',origin);
    assert.deepEqual(r.offers,[{path:path(),typeId:'30',cost:100000}]);
    for(const link of [a(path(),'Waldbrand (Spezial)'),a(path(),'Waldbrand',{disabled:true}),a(path(),'Waldbrand',{ancestor:true}),a(path(),'Waldbrand',{method:'post'}),a(path(),'Waldbrand',{noRow:true}),a('https://example.com'+path()),a(path(),'Waldbrand',{label:'5 Coins'})])
        assert.equal(inspectExtensionOffers(doc(link),id,'Waldbrand',origin).offers.length,0);
    assert.equal(inspectExtensionOffers(doc(a(),a()),id,'Waldbrand',origin).offers.length,0);
});
test('Live-Bestand, Kleinwachenlimit und Budget werden vor Freigabe geprüft',()=>{
    const station={id,typeId:'0',small:true,center:'10',name:'A'};
    const meta={18:{extensions:[{caption:'Waldbrand',credits:100000},{caption:'Werkfeuerwehr',credits:100000}]}};
    const line={buildingId:id,category:'18',center:'10',name:'Waldbrand',target:1,missing:1,cost:100000};
    const run=(extensions,links=doc(a()))=>checkExtensionLine(line,station,meta,{extensions},links,origin);
    assert.equal(run([]).status,'ready');
    assert.equal(run([{type_id:30,caption:'Waldbrand',available:false}]).status,'fulfilled');
    assert.equal(run([{type_id:9,caption:'Werkfeuerwehr',available:false}]).status,'blocked');
    assert.equal(run(undefined).status,'blocked');
    assert.equal(run([],doc(a(path(),'Waldbrand',{label:'150.000 Credits'}))).status,'blocked');
    assert.equal(run([],doc(a(),a(path(31)))).status,'blocked');
});
