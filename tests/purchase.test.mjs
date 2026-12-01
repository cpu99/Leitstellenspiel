import test from 'node:test';
import assert from 'node:assert/strict';
import {vehicleAllowed,validateCart,missingVehicles,regularCapacity,purchaseRow,confirmedVehicle,assertPurchaseStation} from '../src/modules/purchase.js';
import {matchesExpansionStatus} from '../src/modules/expansion.js';
import {parseVehicleQuote,vehiclePurchasePath,vehicleOfferDiagnostic,validVehiclePurchasePath} from '../src/core/purchase-api.js';
import {createDataStore,compile} from '../src/core/datastore.js';
const bm={0:{caption:'Feuerwache',startParkingLots:1,maxLevel:5,levelPrices:{credits:[10,20,30,40,50]},extensions:[]},18:{caption:'Kleinwache',startParkingLots:1,maxLevel:5,levelPrices:{credits:[10,20,30,40,50]},extensions:[]}};
const vm={1:{caption:'LF',possibleBuildings:[0,18],credits:5000},2:{caption:'ELW',possibleBuildings:[0],credits:10000}};
const cart={id:'a',category:'0',name:'Standard',items:{1:2,2:1}};
const b={id:1,caption:'A',building_type:0,level:1,small_building:false,extensions:[]};
const v={id:12,building_id:1,vehicle_type:1,fms_real:6};
test('Warenkorb typgebunden, Soll-Ist-Abgleich zählt alle Fahrzeuge',()=>{
    assert.equal(validateCart(cart,vm),true);
    assert.equal(validateCart({...cart,category:'18'},vm),false);
    assert.equal(vehicleAllowed(vm,'2','18'),false);
    assert.deepEqual(missingVehicles(cart,[v],vm).map(x=>x.missing),[1,1]);
});
test('Platzmangel: nur reguläre Stufen und ausdrücklich erlaubter Ausbau',()=>{
    const d=compile([b],[v],bm,vm),s=d.stations[0];
    assert.equal(regularCapacity(s,bm,[v]),1);
    assert.equal(purchaseRow(s,cart,d,false).status,'Platzmangel – übersprungen');
    const r=purchaseRow(s,cart,d,true);assert.equal(r.target,2);assert.equal(r.extra,20);assert.equal(r.total,15020);
    assert.equal(regularCapacity({...s,extBought:1},bm,[v]),null);
    assert.equal(purchaseRow({...s,small:true},cart,d,true).status,'Warenkorb ungültig');
});
test('Live-Kauf: exakt ein neues Fahrzeug an richtiger Wache und Typ',()=>{
    const fresh={id:13,building_id:1,vehicle_type:2};
    assert.equal(confirmedVehicle([v],[v,fresh],'1','2'),fresh);
    assert.equal(confirmedVehicle([v],[v,{...fresh,building_id:2}],'1','2'),null);
    assert.equal(confirmedVehicle([v],[v,{...fresh,vehicle_type:1}],'1','2'),null);
    assert.equal(confirmedVehicle([v],[v],'1','2'),null);
    assert.throws(()=>assertPurchaseStation({...b,small_building:true},{id:'1',center:'ohne',categoryId:'0'}));
});
test('Fahrzeugmarkt: nur exakter aktiver Credit-Link',()=>{
    const origin='https://www.leitstellenspiel.de',path=vehiclePurchasePath('1','2');
    const a=(href,disabled=false)=>({getAttribute:k=>k==='href'?href:null,matches:()=>disabled,textContent:'10.000 Credits'});
    const doc=(...links)=>({querySelectorAll:()=>links});
    assert.deepEqual(parseVehicleQuote(doc(a(path)),'1','2',origin),{path,cost:10000});
    assert.equal(parseVehicleQuote(doc(a(path,true)),'1','2',origin),null);
    assert.equal(parseVehicleQuote(doc(a(path.replace('credits','coins'))),'1','2',origin),null);
    assert.equal(parseVehicleQuote(doc(a(path.replace('building=1','building=2'))),'1','2',origin),null);
    assert.throws(()=>parseVehicleQuote(doc(a(path),a(path)),'1','2',origin));
});
test('Bestätigter Kauf aktualisiert alle Fahrzeugindizes',()=>{
    const ds=createDataStore();ds.replace(compile([b],[v],bm,vm));
    ds.addPurchasedVehicle({id:13,building_id:1,vehicle_type:2,fms_real:2});
    const d=ds.data;assert.equal(d.vehicles,2);assert.equal(d.stations[0].vehicles,2);assert.equal(d.centerById.get('ohne').vehicles,2);assert.equal(d.vehicleByType.get('2').length,1);assert.equal(d.familyByKey.get('fire').normal.vehicles,2);assert.equal(d.groups.vehicle.Feuerwehr,2);
    assert.throws(()=>ds.addPurchasedVehicle({id:13,building_id:1,vehicle_type:2}));
});
test('Ignorieren-Filter',()=>{assert.equal(matchesExpansionStatus({target:null},'ignored'),true);assert.equal(matchesExpansionStatus({target:5},'ignored'),false);});

test('Fahrzeugangebot ohne besondere CSS-Klasse bleibt bei exaktem Link gültig; Diagnose für Sperre',()=>{
    const origin='https://www.leitstellenspiel.de',path=vehiclePurchasePath('1','2');
    const a={getAttribute:k=>k==='href'?path:k==='title'?'Ausbau erforderlich':null,matches:()=>false,textContent:'10.000 Credits'};
    assert.deepEqual(parseVehicleQuote({querySelectorAll:s=>s==='a[href]'?[a]:[]},'1','2',origin),{path,cost:10000});
    const blocked={...a,matches:()=>true};
    const doc={querySelectorAll:()=>[blocked]};
    assert.equal(parseVehicleQuote(doc,'1','2',origin),null);
    assert.match(vehicleOfferDiagnostic(doc,'1','2',origin),/Button gesperrt.*Ausbau erforderlich/);
});

test('THW-Fachgruppen: bestätigter return_tab erlaubt, unbekannte Parameter bleiben gesperrt',()=>{
    const origin='https://www.leitstellenspiel.de',id='16737211',type='42',path=vehiclePurchasePath(id,type);
    const specialized=path+'&return_tab=specialized_groups';
    const a=(href,disabled=false,ancestor=false)=>({getAttribute:k=>k==='href'?href:null,matches:()=>disabled,closest:()=>ancestor?{}:null,textContent:'15.000 Credits'});
    const doc=(...links)=>({querySelectorAll:()=>links});
    assert.deepEqual(parseVehicleQuote(doc(a(specialized)),id,type,origin),{path:specialized,cost:15000});
    assert.equal(validVehiclePurchasePath(specialized,id,type),true);
    for(const bad of [specialized+'&extra=1',path+'&return_tab=',path+'&building=2',specialized.replace('/credits','/coins'),specialized.replace('/42/','/43/')]){
        assert.equal(validVehiclePurchasePath(bad,id,type),false);
        assert.equal(parseVehicleQuote(doc(a(bad)),id,type,origin),null);
    }
    assert.equal(parseVehicleQuote(doc(a(specialized,true)),id,type,origin),null);
    assert.equal(parseVehicleQuote(doc(a(specialized,false,true)),id,type,origin),null);
    assert.equal(parseVehicleQuote(doc(a('https://example.com'+specialized)),id,type,origin),null);
    assert.throws(()=>parseVehicleQuote(doc(a(path),a(specialized)),id,type,origin),/nicht eindeutig/);
});

test('Werkfeuerwehr und ELW 2: gemeldete aktive Credit-Kaufangebote werden erkannt',()=>{
    const origin='https://www.leitstellenspiel.de',id='28810826';
    const cases=[
        ['34','firefighting_other','25.500 Credits',25500],
        ['83','factory_fire_brigade','15.000 Credits',15000],
        ['84','factory_fire_brigade','20.000 Credits',20000],
        ['85','factory_fire_brigade','20.000 Credits',20000],
        ['86','factory_fire_brigade','12.500 Credits',12500]
    ];
    for(const [type,tab,label,cost] of cases){
        const path=vehiclePurchasePath(id,type)+'&return_tab='+tab;
        const a=(href,disabled=false,ancestor=false,method=null)=>({
            getAttribute:k=>k==='href'?href:k==='data-method'?method:null,
            matches:()=>disabled,closest:()=>ancestor?{}:null,textContent:label
        });
        const doc=(...links)=>({querySelectorAll:()=>links});
        assert.equal(validVehiclePurchasePath(path,id,type),true);
        assert.deepEqual(parseVehicleQuote(doc(a(path)),id,type,origin),{path,cost});
        for(const bad of [path+'&extra=1',path+'&return_tab='+tab,path.replace('building='+id,'building=2'),path.replace('/credits','/coins'),path.replace('/'+type+'/credits','/999/credits'),path.replace('return_tab='+tab,'return_tab=')]){
            assert.equal(validVehiclePurchasePath(bad,id,type),false);
            assert.equal(parseVehicleQuote(doc(a(bad)),id,type,origin),null);
        }
        assert.equal(parseVehicleQuote(doc(a(path,true)),id,type,origin),null);
        assert.equal(parseVehicleQuote(doc(a(path,false,true)),id,type,origin),null);
        assert.equal(parseVehicleQuote(doc(a(path,false,false,'post')),id,type,origin),null);
        assert.equal(parseVehicleQuote(doc(a('https://example.com'+path)),id,type,origin),null);
        assert.equal(parseVehicleQuote(doc(a(path+'#fragment')),id,type,origin),null);
        assert.throws(()=>parseVehicleQuote(doc(a(path),a(path)),id,type,origin),/nicht eindeutig/);
    }
});

test('Fahrzeugmarkt: auch zukünftige Tab-Bezeichner, aber keine weiteren Parameter zulassen',()=>{
    const origin='https://www.leitstellenspiel.de',id='28810826',type='34',base=vehiclePurchasePath(id,type);
    const a=href=>({getAttribute:k=>k==='href'?href:null,matches:()=>false,closest:()=>null,textContent:'25.500 Credits'});
    const doc=href=>({querySelectorAll:()=>[a(href)]});
    for(const tab of ['specialized_groups','firefighting_other','factory_fire_brigade','future_category_42','Police-2','unknown']){
        const path=base+'&return_tab='+tab;
        assert.equal(validVehiclePurchasePath(path,id,type),true);
        assert.deepEqual(parseVehicleQuote(doc(path),id,type,origin),{path,cost:25500});
    }
    for(const suffix of ['','../other','https://example.com','x&extra=1','x&return_tab=y','x&building=2','x#fragment','%26extra%3D1','x%20y','x/y','x=y','x\n']){
        const path=base+'&return_tab='+suffix;
        assert.equal(validVehiclePurchasePath(path,id,type),false);
        // URL parsing normalizes literal line breaks; the raw validator still rejects them.
        if(!suffix.includes('\n'))assert.equal(parseVehicleQuote(doc(path),id,type,origin),null);
    }
    for(const path of [base+'&extra=1',base.replace('/credits','/coins')+'&return_tab=future',base.replace('building='+id,'building=2')+'&return_tab=future']){
        assert.equal(validVehiclePurchasePath(path,id,type),false);
        assert.equal(parseVehicleQuote(doc(path),id,type,origin),null);
    }
});
