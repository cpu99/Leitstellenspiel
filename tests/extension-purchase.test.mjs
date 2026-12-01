import test from 'node:test';
import assert from 'node:assert/strict';
import { executeExtensionLine, confirmedExtension, sameExtensionStock } from '../src/modules/extension-purchase.js';
import { requestExtensionPurchase, checkExtensionLine } from '../src/core/extension-build-api.js';
import { compile, createDataStore } from '../src/core/datastore.js';

const origin='https://www.leitstellenspiel.de', id='42';
const cell=(type_id,available=false)=>({type_id,caption:'Zelle',available,enabled:true});
const offer=n=>({path:'/buildings/42/extension/credits/'+n+'?redirect_building_id=42',typeId:String(n),method:'POST',cost:25000});
const line={buildingId:id,category:'19',center:'ohne',name:'Zelle',target:2,missing:2,cost:50000};
function fixture({initial=[],credits=60000,stopAfter=false,fail=false,wrong=false,price=25000,token='token'}={}){
    let raw=initial.map(e=>({...e})),local=raw.slice(),stop=false;
    const calls=[],updates=[],budget={remaining:credits};
    const args={line,station:{id,typeId:'6',small:true,center:'ohne'},meta:{},budget,reserve:10000,
        stopped:()=>stop,readStation:async()=>({raw:{extensions:raw.slice()}}),
        readPage:async()=>({querySelector:()=>({getAttribute:()=>token})}),
        checkLine:(line,station,meta,building)=>building.extensions.length>=2?{status:'fulfilled'}:
            {status:building.extensions.length?'ready':'partial',offers:[{...offer(building.extensions.length),cost:price}]},
        readCredits:async()=>credits,
        purchase:async(o,b,csrf)=>{calls.push({id:o.typeId,b,csrf});if(!fail)raw.push(wrong?{...cell(Number(o.typeId)),caption:'Andere'}:cell(Number(o.typeId)));},
        localStock:()=>local,
        onConfirmed:({after,fresh,remaining})=>{local=after.slice();updates.push({fresh,remaining});if(stopAfter)stop=true;},
        wait:async()=>{},origin};
    return {args,calls,updates,budget};
}
test('Zwei Zellen: neuer Kauf-Link und Bestandsprüfung vor jeder einzelnen POST-Anfrage',async()=>{
    const f=fixture();const r=await executeExtensionLine(f.args);
    assert.deepEqual(f.calls.map(x=>x.id),['0','1']);
    assert.equal(r.confirmed,2);assert.equal(r.fulfilled,true);assert.equal(r.spent,50000);
    assert.equal(f.budget.remaining,10000);assert.equal(f.updates.length,2);
});
test('Abbruch nach bestätigtem Kauf; kein zweiter Schreibversuch',async()=>{
    const f=fixture({stopAfter:true});const r=await executeExtensionLine(f.args);
    assert.equal(r.confirmed,1);assert.equal(f.calls.length,1);assert.equal(f.updates.length,1);
});
test('Fehlende oder falsche Serverbestätigung: genau ein POST, kein weiterer Kauf',async()=>{
    for(const opts of [{fail:true},{wrong:true}]){
        const f=fixture(opts);
        await assert.rejects(executeExtensionLine(f.args),/nicht eindeutig bestätigt/);
        assert.equal(f.calls.length,1);assert.equal(f.updates.length,0);
    }
});
test('Reserve, Live-Preis und CSRF verhindern unzulässige Schreibzugriffe',async()=>{
    for(const opts of [{credits:34000},{price:25001},{token:''}]){
        const f=fixture(opts);const r=await executeExtensionLine(f.args);
        assert.equal(r.confirmed,0);assert.equal(f.calls.length,0);
    }
});
test('Bestand muss genau um den gewählten Typ und Namen wachsen',()=>{
    assert.equal(sameExtensionStock([cell(0)],[cell(0,true)]),true);
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(1)],offer(1),'Zelle').type_id,1);
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(2)],offer(1),'Zelle'),null);
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(1),cell(2)],offer(1),'Zelle'),null);
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(0)],offer(0),'Zelle'),null);
});
test('POST-Transport: ausschließlich bestätigte Credit-Route; kein tatsächlicher Netzaufruf im Test',async()=>{
    const calls=[];
    const fetcher=async(path,opts)=>{calls.push({path,opts});return {ok:true,status:200,url:origin+'/buildings/42'};};
    await requestExtensionPurchase(offer(0),id,'token',fetcher,origin);
    assert.equal(calls[0].opts.method,'POST');
    assert.equal(calls[0].opts.headers['X-CSRF-Token'],'token');
    assert.equal(new URLSearchParams(calls[0].opts.body).get('authenticity_token'),'token');
    for(const o of [{...offer(0),method:'GET'},{...offer(0),typeId:'1'},{...offer(0),path:offer(0).path.replace('/credits/','/coins/')}]){
        await assert.rejects(requestExtensionPurchase(o,id,'token',fetcher,origin),/Nicht zugelassenes/);
    }
    assert.equal(calls.length,1);
});
test('Bestätigter Kauf aktualisiert Rohdaten, Wache, Familie und Erweiterungsübersicht sofort',()=>{
    const ds=createDataStore();
    const meta={6:{caption:'Polizeiwache',extensions:[{caption:'Zelle'},{caption:'Zelle'}]},19:{caption:'Polizeikleinwache',extensions:[]}};
    ds.replace(compile([{id:42,caption:'Polizei',building_type:6,small_building:true,extensions:[]}],[],meta,{}));
    const d=ds.data,st=d.byBuilding.get(id),revision=ds.revision;
    ds.addPurchasedExtension(id,cell(0),[cell(0)]);
    assert.equal(st.extBought,1);assert.equal(st.extActive,0);assert.equal(ds.revision,revision+1);
    assert.equal(d.rawExtensionsByBuilding.get(id).length,1);assert.equal(d.extensionsByBuilding.get(id).length,1);
    assert.equal(d.familyByKey.get(st.familyKey).small.bought,1);
    ds.addPurchasedExtension(id,cell(1),[cell(0,true),cell(1)]);
    assert.equal(st.extBought,2);assert.equal(st.extActive,1);
    assert.equal(d.familyByKey.get(st.familyKey).small.active,1);
    assert.equal(d.extensions.length,2);
    assert.throws(()=>ds.addPurchasedExtension(id,cell(1),[cell(0,true),cell(1)]),/nicht eindeutig/);
});

test('Wiederverwendete Gruppenroute bestätigt exakt einen neuen Eintrag gleichen Namens',()=>{
    const group={...offer(0),reusedGroupRoute:true,counter:{built:1,limit:2}};
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(1)],group,'Zelle').type_id,1);
    assert.equal(confirmedExtension([cell(0)],[cell(0),{...cell(1),caption:'Andere'}],group,'Zelle'),null);
    assert.equal(confirmedExtension([cell(0)],[cell(0),cell(1)],{...group,counter:{built:0,limit:2}},'Zelle'),null);
});

test('Kaufablauf mit echtem Angebotsparser: Ziel zehn, nächstes Angebot ohne Zähler nach erstem Kauf',async()=>{
    for(const initialCount of [0,1]){
        let stock=Array.from({length:initialCount},(_,i)=>cell(i)),local=stock.slice();
        const calls=[],station={id,typeId:'6',small:false,center:'ohne'};
        const meta={6:{extensions:Array.from({length:10},()=>({caption:'Zelle',credits:25000}))}};
        const target={...line,category:'6',target:10,missing:10-initialCount,cost:(10-initialCount)*25000};
        const readPage=async()=>{
            const links=(stock.length===0?[0]:stock.length===1?[1,2]:[stock.length]).map(i=>{
                const o=offer(i);
                const row={textContent:stock.length?'Zelle 7 Tage 25.000 Credits':'Zelle Gebaut 0 / 10 7 Tage 25.000 Credits',
                    querySelectorAll:sel=>sel==='a[href]'?[a]:[{textContent:'Zelle'}]};
                const a={getAttribute:k=>k==='href'?o.path:k==='data-method'?'post':null,textContent:'25.000 Credits',matches:()=>false,closest:s=>s==='tr'?row:null};
                return a;
            });
            return {querySelectorAll:()=>links,querySelector:()=>({getAttribute:()=> 'token'})};
        };
        const result=await executeExtensionLine({line:target,station,meta,budget:{remaining:300000},reserve:0,stopped:()=>false,
            readStation:async()=>({raw:{extensions:stock.slice()}}),readPage,checkLine:checkExtensionLine,readCredits:async()=>300000,
            purchase:async(o)=>{calls.push(o.typeId);stock.push(cell(Number(o.typeId)));},
            localStock:()=>local,onConfirmed:({after})=>{local=after.slice();},wait:async()=>{},origin});
        assert.equal(result.confirmed,10-initialCount);
        assert.equal(result.fulfilled,true);assert.equal(stock.length,10);
        assert.equal(new Set(calls).size,calls.length);
    }
});
