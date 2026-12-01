import test from 'node:test';
import assert from 'node:assert/strict';
import {renderActionLog,createLogState} from '../src/ui/action-log.js';
test('Gemeinsames Protokoll behält ältere Einträge und schützt HTML',()=>{
    const entries=Array.from({length:34},(_,i)=>'Kauf '+i);
    entries[0]='<Kauf>';
    const html=renderActionLog({id:'log',entries,label:'Kaufprotokoll',generation:1});
    assert.match(html,/Kaufprotokoll \(34\)/);
    assert.equal((html.match(/class="lssstat-action-log-entry"/g)||[]).length,34);
    assert.match(html,/&lt;Kauf&gt;/);
    assert.match(html,/Kauf 33/);
    assert.equal(renderActionLog({id:'log',entries:[]}), '');
});
function mock({generation='1',open=true,top=0,height=150,full=450,left=0}={}){
    const scroll={clientHeight:height,scrollHeight:full,scrollTop:top,scrollLeft:left,addEventListener(){}};
    const details={id:'log',dataset:{logGeneration:generation},open,isConnected:true,querySelector:()=>scroll,addEventListener(){}};
    return {scroll,details,root:{querySelectorAll:()=>[details]}};
}
test('Offen und manuelle Scrollposition über Live-Render erhalten',()=>{
    const logs=createLogState(),old=mock({top:75,left:12}),next=mock({open:false,full:465});
    logs.capture(old.root);logs.restore(next.root);
    assert.equal(next.details.open,true);assert.equal(next.scroll.scrollTop,75);assert.equal(next.scroll.scrollLeft,12);
});
test('Neueste Einträge folgen automatisch; geschlossener Zustand bleibt erhalten; neuer Vorgang startet neu',()=>{
    const logs=createLogState(),old=mock({top:300}),next=mock({full:465});
    logs.capture(old.root);logs.restore(next.root);assert.equal(next.scroll.scrollTop,465);
    next.details.open=false;logs.capture(next.root);
    const closed=mock();logs.restore(closed.root);assert.equal(closed.details.open,false);
    const fresh=mock({generation:'2',open:true});logs.restore(fresh.root);assert.equal(fresh.details.open,true);
});

test('Zuweisungsprotokoll verlinkt nur explizite Fahrzeug-ID, nicht Personal-ID',()=>{
    const html=renderActionLog({id:'log',entries:[{text:'ELW 2 #20963861: Personal 195608533 gelöst (2/2)',vehicleId:'20963861'},'Text #123: kein Link',{text:'<ELW> #42: <Test>',vehicleId:'42'},{text:'Fehler #7: Test',vehicleId:'7" onclick="bad'}]});
    assert.match(html,/href="\/vehicles\/20963861\/zuweisung" target="_blank" rel="noopener noreferrer"/);
    assert.match(html,/>#20963861<\/a>: Personal 195608533/);
    assert.doesNotMatch(html,/href="\/vehicles\/195608533/);
    assert.doesNotMatch(html,/href="\/vehicles\/123/);
    assert.match(html,/&lt;ELW&gt;.*&lt;Test&gt;/);
    assert.equal((html.match(/<a /g)||[]).length,2);
});
