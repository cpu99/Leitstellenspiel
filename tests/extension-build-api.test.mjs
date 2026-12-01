import test from 'node:test';
import assert from 'node:assert/strict';
import { extensionOfferId, inspectExtensionOffers, checkExtensionLine } from '../src/core/extension-build-api.js';
const origin='https://www.leitstellenspiel.de', id='42';
const path=(type=30)=>'/buildings/42/extension/credits/'+type+'?redirect_building_id=42';
const a=(href=path(),name='Waldbrand',opts={})=>{
    const row={textContent:name+' 100.000 Credits',querySelectorAll:()=>[{textContent:name},{textContent:'100.000 Credits'}]};
    return {getAttribute:k=>k==='href'?href:k==='data-method'?opts.method===undefined?'post':opts.method:null,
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
    assert.deepEqual(r.offers,[{path:path(),typeId:'30',cost:100000,method:'POST'}]);
    for(const link of [a(path(),'Waldbrand (Spezial)'),a(path(),'Waldbrand',{disabled:true}),a(path(),'Waldbrand',{ancestor:true}),a(path(),'Waldbrand',{method:'get'}),a(path(),'Waldbrand',{method:null}),a(path(),'Waldbrand',{method:'delete'}),a(path(),'Waldbrand',{noRow:true}),a('https://example.com'+path()),a(path(),'Waldbrand',{label:'5 Coins'})])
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

test('Gemeldeter SEG-Kaufpfad bleibt exakt auf Wache und Erweiterungs-ID beschränkt',()=>{
    const url='/buildings/28924844/extension/credits/1?redirect_building_id=28924844';
    assert.equal(extensionOfferId(url,'28924844'),'1');
    assert.equal(extensionOfferId(url,'28924845'),null);
});
test('Lokale Erweiterungsblöcke und Beschriftungen mit Zusatzmarkup',()=>{
    const makePanel=(name,links=[])=>{
        const link=a(path(),'Waldbrand',{noRow:true});
        const title={textContent:name+' 3 Tage',childNodes:[{nodeType:3,textContent:name}]};
        const panel={tagName:'DIV',textContent:name+' 3 Tage 100.000 Credits',
            querySelectorAll:selector=>selector==='a[href]'?[link,...links]:[title]};
        link.parentElement=panel;
        return link;
    };
    const exact=makePanel('Waldbrand');
    assert.equal(inspectExtensionOffers(doc(exact),id,'Waldbrand',origin).offers.length,1);
    const wrong=makePanel('Waldbrand (Spezial)');
    assert.equal(inspectExtensionOffers(doc(wrong),id,'Waldbrand',origin).offers.length,0);
    const ambiguous=makePanel('Waldbrand',[a(path(31))]);
    assert.equal(inspectExtensionOffers(doc(ambiguous),id,'Waldbrand',origin).offers.length,0);
});
test('Diagnose unterscheidet fehlende Credit-Links von fehlender Namenszuordnung',()=>{
    assert.match(inspectExtensionOffers(doc(),id,'Waldbrand',origin).reason,/Keine passenden Credit-Links/);
    const r=inspectExtensionOffers(doc(a(path(),'Anderer Name')),id,'Waldbrand',origin);
    assert.equal(r.diagnostics[0].captionMatch,false);
    assert.equal(r.diagnostics[0].href,path());
    assert.match(r.reason,/1 passende Credit-Links/);
});

test('SEG: tatsächliche POST-Angebote für Führung (ID 0) und Sanitätsdienst (ID 1)',()=>{
    const buildingId='28924844';
    const station={id:buildingId,typeId:'12',small:false,center:'10',name:'SEG'};
    const meta={12:{extensions:[{caption:'Führung',credits:25000},{caption:'Sanitätsdienst',credits:25500}]}};
    const offer=(type,name,price,method='post')=>a('/buildings/'+buildingId+'/extension/credits/'+type+'?redirect_building_id='+buildingId,name,{label:price,method});
    const links=doc(offer(0,'Führung','25.000 Credits'),offer(1,'Sanitätsdienst','25.000 Credits'));
    for(const [name,type,cost] of [['Führung','0',25000],['Sanitätsdienst','1',25500]]){
        const line={buildingId,category:'12',center:'10',name,target:1,missing:1,cost};
        const result=checkExtensionLine(line,station,meta,{extensions:[]},links,origin);
        assert.equal(result.status,'ready');
        assert.equal(result.cost,25000);
        assert.equal(result.offers[0].typeId,type);
        assert.equal(result.offers[0].method,'POST');
    }
});

test('Mehrfachbau: ein sichtbares POST-Angebot mit bestätigtem Zähler erlaubt Folgeaufträge nur als Schätzung',()=>{
    for(const [category,typeId,small,limit] of [['19','6',true,2],['6','6',false,10]]){
        const buildingId='28888795';
        const station={id:buildingId,typeId,small,center:'10',name:'Polizei'};
        const meta={[category]:{extensions:Array.from({length:limit},()=>({caption:'Zelle',credits:25000}))}};
        const line={buildingId,category,center:'10',name:'Zelle',target:2,missing:2,cost:50000};
        const link=(built,max,id=0,price='25.000 Credits')=>{
            const href='/buildings/'+buildingId+'/extension/credits/'+id+'?redirect_building_id='+buildingId;
            const offer=a(href,'Zelle',{label:price});
            const row={textContent:'Zelle Gebaut '+built+' / '+max+' 7 Tage '+price+' 5 Coins',querySelectorAll:()=>[{textContent:'Zelle'}]};
            return {...offer,closest:s=>s==='tr'?row:null};
        };
        const empty=checkExtensionLine(line,station,meta,{extensions:[]},doc(link(0,limit)),origin);
        assert.equal(empty.status,'partial');assert.equal(empty.cost,50000);assert.equal(empty.deferred,1);
        assert.equal(empty.offers.length,1);assert.equal(empty.offers[0].typeId,'0');
        const raw={extensions:[{caption:'Zelle',type_id:0,available:false}]};
        const next=checkExtensionLine(line,station,meta,raw,doc(link(1,limit,1)),origin);
        assert.equal(next.status,'ready');assert.equal(next.cost,25000);assert.equal(next.offers[0].typeId,'1');
        assert.equal(checkExtensionLine(line,station,meta,raw,doc(link(0,limit,1)),origin).status,'ready');
        assert.equal(checkExtensionLine(line,station,meta,raw,doc(link(2,limit,1)),origin).status,'blocked');
        assert.equal(checkExtensionLine(line,station,meta,{extensions:[]},doc(link(0,1)),origin).status,'blocked');
        assert.equal(checkExtensionLine(line,station,meta,{extensions:[]},doc(link(0,limit,0,'30.000 Credits')),origin).status,'blocked');
        const noCounter=a('/buildings/'+buildingId+'/extension/credits/0?redirect_building_id='+buildingId,'Zelle',{label:'25.000 Credits'});
        assert.equal(checkExtensionLine(line,station,meta,{extensions:[]},doc(noCounter),origin).status,'partial');
    }
});

test('Mehrfachbau: weniger oder mehr sichtbare Angebote als Zielbestand bleiben auf das Soll begrenzt',()=>{
    const buildingId='42',station={id:buildingId,typeId:'6',small:false,center:'10',name:'Polizei'};
    const meta={6:{extensions:Array.from({length:10},()=>({caption:'Zelle',credits:25000}))}};
    const line={buildingId,category:'6',center:'10',name:'Zelle',target:3,missing:3,cost:75000};
    const raw={extensions:[{caption:'Zelle',type_id:0,available:false}]};
    const link=(i)=>a(path(i),'Zelle',{label:'25.000 Credits'});
    const many=checkExtensionLine(line,station,meta,raw,doc(link(1),link(2),link(3),link(4)),origin);
    assert.equal(many.status,'ready');assert.equal(many.cost,50000);
    assert.deepEqual(many.offers.map(o=>o.typeId),['1','2']);
    const few=checkExtensionLine(line,station,meta,raw,doc(link(1)),origin);
    assert.equal(few.status,'partial');assert.equal(few.deferred,1);assert.equal(few.cost,50000);
});
test('Gruppenroute darf nur mit passendem aktuellen Gesamtzähler erneut verwendet werden',()=>{
    const buildingId='42',station={id:buildingId,typeId:'6',small:true,center:'10',name:'Polizei'};
    const meta={19:{extensions:[{caption:'Zelle',credits:25000},{caption:'Zelle',credits:25000}]}};
    const line={buildingId,category:'19',center:'10',name:'Zelle',target:2,missing:1,cost:25000};
    const raw={extensions:[{caption:'Zelle',type_id:0,available:false}]};
    const link=(built,i=0)=>{
        const offer=a(path(i),'Zelle',{label:'25.000 Credits'});
        const row={textContent:'Zelle Gebaut '+built+' / 2 7 Tage 25.000 Credits',querySelectorAll:()=>[{textContent:'Zelle'}]};
        return {...offer,closest:s=>s==='tr'?row:null};
    };
    const reused=checkExtensionLine(line,station,meta,raw,doc(link(1)),origin);
    assert.equal(reused.status,'ready');assert.equal(reused.offers[0].reusedGroupRoute,true);
    assert.equal(checkExtensionLine(line,station,meta,raw,doc(link(0)),origin).status,'blocked');
    assert.equal(checkExtensionLine(line,station,meta,raw,doc(link(0,1)),origin).status,'ready');
    assert.equal(checkExtensionLine(line,station,meta,raw,doc(a(path(0),'Zelle',{label:'25.000 Credits'})),origin).status,'blocked');
});
