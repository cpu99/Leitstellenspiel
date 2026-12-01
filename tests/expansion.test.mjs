import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryOf,normalizeTarget,expansionRow,matchesExpansionStatus,createExpansionPlan,canAfford,liveLevel,executeCreditPurchase,creditAmount} from '../src/modules/expansion.js';
import {centerFilterOptions,centerFilter} from '../src/ui/filters.js';
import {levelPurchasePath,parseLevelQuote,parsePurchaseCredits} from '../src/core/purchase-api.js';

const prices=n=>Array.from({length:n},(_,i)=>i===0?10000:50000);
const meta={0:{caption:'Feuerwache',maxLevel:19,levelPrices:{credits:prices(19)}},18:{caption:'Feuerwache (Kleinwache)',maxLevel:5,levelPrices:{credits:prices(5)}}};
const small={id:'123',name:'Wache A',typeId:'0',type:'Feuerwache',small:true,center:'ohne',level:2,maxLevel:5};
const item=()=>createExpansionPlan([expansionRow(small,meta,5)]).items[0];
test('Kleinwachen nutzen eigene Metadaten und Ziele oberhalb 5 werden verworfen',()=>{
    assert.equal(categoryOf(small,meta).id,'18');
    assert.equal(normalizeTarget(10,5),null);
    assert.equal(expansionRow(small,meta,10).status,'Ignoriert');
    assert.equal(expansionRow(small,meta,5).cost,150000);
    assert.equal(categoryOf({...small,maxLevel:19},meta),null);
});
test('Keine Kosten für bereits erfülltes Soll; fehlende Preise blockieren',()=>{
    assert.equal(expansionRow(small,meta,1).cost,0);
    assert.equal(expansionRow(small,{18:{maxLevel:5}},5).cost,null);
    assert.equal(createExpansionPlan([expansionRow(small,meta,1)]).items.length,0);
    assert.throws(()=>createExpansionPlan([expansionRow(small,meta,5),expansionRow(small,meta,5)]),/doppelte/);
});
test('Live-Gebäude muss ID, Typ, Größe und Leitstelle entsprechen',()=>{
    const raw={id:123,building_type:0,small_building:true,level:2};
    assert.equal(liveLevel(raw,item()),2);
    assert.throws(()=>liveLevel({...raw,small_building:false},item()));
    assert.throws(()=>liveLevel({...raw,id:124},item()));
    assert.throws(()=>liveLevel({...raw,leitstelle_building_id:8},item()));
});
test('Budget und Reserve strikt validieren',()=>{
    assert.equal(canAfford(200000,150000,50000),true);
    assert.equal(canAfford(199999,150000,50000),false);
    assert.equal(canAfford(null,1),false);
    assert.throws(()=>creditAmount(''));
    assert.throws(()=>creditAmount(null));
});
test('Kauf nur nach aktuellem Creditabruf und positiver Verifikation, ohne Wiederholung',async()=>{
    const calls=[],budget={remaining:100};
    const args={cost:40,reserve:10,budget,readCredits:async()=>{calls.push('credits');return 100;},
        purchase:async()=>calls.push('purchase'),verify:async()=>{calls.push('verify');return true;}};
    assert.equal((await executeCreditPurchase(args)).status,'confirmed');
    assert.deepEqual(calls,['credits','purchase','verify']);
    assert.equal(budget.remaining,60);
    assert.equal((await executeCreditPurchase({...args,cost:55})).status,'insufficient');
    assert.deepEqual(calls,['credits','purchase','verify','credits']);
    await assert.rejects(executeCreditPurchase({...args,verify:async()=>false}),/nicht eindeutig/);
    assert.equal(calls.filter(x=>x==='purchase').length,2);
});
test('Abbruch nach Creditprüfung löst keinen Kauf aus',async()=>{
    const result=await executeCreditPurchase({cost:1,reserve:0,budget:{remaining:10},readCredits:async()=>10,
        stopped:()=>true,purchase:async()=>assert.fail('Kauf'),verify:async()=>assert.fail('Verifikation')});
    assert.equal(result.status,'aborted');
});
test('Live-Angebot akzeptiert nur passende Credit-URL und eindeutigen Preis',()=>{
    const origin='https://www.leitstellenspiel.de',path=levelPurchasePath('123',5);
    assert.equal(path,'/buildings/123/expand_do/credits?level=4');
    const link=(href,label='150.000 Credits')=>({getAttribute:k=>k==='href'?href:null,matches:()=>false,textContent:label});
    const doc=(...links)=>({querySelectorAll:()=>links});
    assert.deepEqual(parseLevelQuote(doc(link(path)),'123',5,origin),{path,cost:150000});
    for(const label of ['Ausbauen (150.000 Credits)','Ausbauen für 150.000 Credits','Kaufen: 150 000 Credits','Erweitern 150000 Credits'])
        assert.deepEqual(parseLevelQuote(doc(link(path,label)),'123',5,origin),{path,cost:150000});
    for(const label of ['Ausbauen (150.000 Coins)','Ausbauen für 150.000 Credits oder 10 Coins','150.000 Credits 300.000 Credits','Ausbauen'])
        assert.throws(()=>parseLevelQuote(doc(link(path,label)),'123',5,origin),/Linktext/);
    assert.throws(()=>parseLevelQuote(doc(link(path.replace('credits','coins'))),'123',5,origin));
    assert.throws(()=>parseLevelQuote(doc(link('https://example.com'+path)),'123',5,origin));
    assert.throws(()=>parseLevelQuote(doc(link(path,'Stufe 5: 150.000 Credits')),'123',5,origin));
    assert.throws(()=>parseLevelQuote(doc(link(path),link(path)),'123',5,origin));
});

test('Nur aktueller persönlicher Creditbestand ist als Kaufbudget zulässig',()=>{
    assert.equal(parsePurchaseCredits({credits_user_current:12345,credits_user_total:999999,credits_alliance_current:50000,coins:99}),12345);
    assert.equal(parsePurchaseCredits({credits_user_current:0}),0);
    assert.equal(parsePurchaseCredits({credits_user_current:'12345'}),12345);
    for (const data of [{credits:999999},{credits_user_total:999999},{credits_alliance_current:999999},{coins:999999},{credits_user_current:null},{credits_user_current:-1},{credits_user_current:1.5},{credits_user_current:''},null]) {
        assert.throws(()=>parsePurchaseCredits(data));
    }
});

test('Sollfilter betrachtet Mindestziel unabhängig von Preisverfügbarkeit',()=>{
    for(const [level,target,expected] of [[2,5,'abweichend'],[5,5,'fulfilled'],[5,3,'fulfilled'],[2,null,null],[null,5,null]]){
        const row=expansionRow({...small,level},meta,target);
        assert.equal(matchesExpansionStatus(row,'all'),true);
        assert.equal(matchesExpansionStatus(row,'fulfilled'),expected==='fulfilled');
        assert.equal(matchesExpansionStatus(row,'abweichend'),expected==='abweichend');
    }
    assert.equal(matchesExpansionStatus(expansionRow(small,{18:{maxLevel:5}},5),'abweichend'),true);
});
test('Gemeinsamer Leitstellenbereichsfilter sortiert Optionen und schützt HTML',()=>{
    const centers=[{id:'2',name:'Zentrale'},{id:'3',name:'A 10'},{id:'1',name:'A 2'},{id:'4',name:'<Test>'}];
    assert.deepEqual(centerFilterOptions(centers).filter(x=>x[0]!=='4'),[['all','Alle Leitstellenbereiche'],['1','A 2'],['3','A 10'],['2','Zentrale']]);
    assert.match(centerFilter('center','1',centers),/Leitstellenbereich:/);
    assert.match(centerFilter('center','1',centers),/value="1" selected/);
    assert.match(centerFilter('center','1',centers),/&lt;Test&gt;/);
    assert.equal(centers[0].id,'2');
});
