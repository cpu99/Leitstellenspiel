import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSmallUpgrade,smallUpgradePath,requestSmallUpgrade} from '../src/core/purchase-api.js';
const origin='https://www.leitstellenspiel.de',id='6816411',path=smallUpgradePath(id);
const intro='Es handelt sich um eine kleine Rettungswache. Wenn du mehr Erweiterungen bauen oder die Wache weiter ausbauen möchtest, musst du diese Rettungswache erst zu einer normalen Rettungswache umbauen. Der Umbau dauert 24 Stunden.';
const link=(text='Gebäude umbauen (100.000 Credits)',href=path,method='post',disabled=false)=>({
    textContent:text,getAttribute:k=>k==='href'?href:k==='data-method'?method:null,matches:()=>disabled,closest:()=>null
});
const doc=(text,links,csrf='token')=>({querySelectorAll:()=>[{textContent:intro+' '+text,querySelectorAll:()=>links}],querySelector:()=>csrf?{getAttribute:()=>csrf}:null});
test('Credit-Umbauangebot, exakt POST und passende Wache',()=>{
    assert.deepEqual(parseSmallUpgrade(doc('Gebäude umbauen (100.000 Credits)',[link(),link('Gebäude umbauen (10 Coins)')]),id,origin),{status:'ready',cost:100000,path,csrf:'token'});
    for(const a of [link('Gebäude umbauen (10 Coins)'),link(undefined,path+'?coins=1'),link(undefined,path,'get'),link(undefined,path,'post',true),link(undefined,'/buildings/123/small_expand'),link(undefined,'https://evil.example'+path)])
        assert.equal(parseSmallUpgrade(doc('',[a]),id,origin).status,'unknown');
    assert.equal(parseSmallUpgrade(doc('',[link(),link()]),id,origin).status,'unknown');
    assert.equal(parseSmallUpgrade(doc('',[link()],null),id,origin).status,'unknown');
});
test('Laufender Umbau anhand des Restzeit-Hinweises, keine Coins oder Abbruch',()=>{
    const text='Restzeit: 21:27:27 Jetzt fertigstellen (10 Coins) Abbrechen';
    assert.deepEqual(parseSmallUpgrade(doc(text,[link('Jetzt fertigstellen (10 Coins)'),link('Abbrechen')]),id,origin),{status:'pending',remaining:'21:27:27'});
    assert.equal(parseSmallUpgrade(doc(text,[link()]),id,origin).status,'unknown');
    assert.equal(parseSmallUpgrade(doc('Restzeit: 21:27:27',[]),id,origin).status,'unknown');
});
test('Unklare Angebote werden vor Netzwerkzugriff abgelehnt',async()=>{
    await assert.rejects(requestSmallUpgrade({status:'pending',path,cost:100000,csrf:'token'},id),/Nicht zugelassen/);
    await assert.rejects(requestSmallUpgrade({status:'ready',path:path+'?coins=1',cost:100000,csrf:'token'},id),/Nicht zugelassen/);
});

test('Roh-HTML mit leerer Restzeit und eindeutigem Kleinwachen-Timer bestätigt laufenden Umbau',()=>{
    const now=1796134548226;
    const text='Restzeit: Jetzt fertigstellen (10 Coins) Abbrechen $(function () { registerExtensionTimer("extension_countdown_-200", "extension_countdown_-200", 1796211785226); });';
    const links=[link('Jetzt fertigstellen (10 Coins)'),link('Abbrechen')];
    assert.deepEqual(parseSmallUpgrade(doc(text,links),id,origin,now),{status:'pending',remaining:'21:27:17'});
    assert.deepEqual(parseSmallUpgrade(doc(text,links),id,origin,1796211786000),{status:'pending',remaining:'00:00:00'});
    assert.equal(parseSmallUpgrade(doc(text,[...links,link()]),id,origin,now).status,'unknown');
    assert.equal(parseSmallUpgrade(doc(text+' Gebäude umbauen (100.000 Credits)',links),id,origin,now).status,'unknown');
    assert.equal(parseSmallUpgrade(doc(text.replaceAll('countdown_-200','countdown_123'),links),id,origin,now).status,'unknown');
    assert.equal(parseSmallUpgrade(doc(text.replace('Abbrechen',''),links),id,origin,now).status,'unknown');
    assert.equal(parseSmallUpgrade(doc(text+text,links),id,origin,now).status,'unknown');
});
