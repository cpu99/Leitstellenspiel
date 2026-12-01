import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createActionManager } from '../src/services/action-manager.js';
import { ACTION_DELAY_MS } from '../src/core/config.js';

function fixture(extra = {}) {
    const state = { loading: false, writing: false, stopWrite: false, writeNeedsRefresh: false, writeLog: ['alt'] };
    const events = [];
    const manager = createActionManager({ state, render: () => events.push(['render', state.writing]),
        wait: async ms => events.push(['wait', ms]), ...extra });
    return { state, events, manager };
}
const changed = message => ({changed:true,message});

test('ActionManager: bestätigte Ergebnisse, übersprungene Datensätze, Live-Rendering und Mindestpause', async () => {
    const {state, events, manager} = fixture();
    const r = await manager.runBatch({items:[1,2,3],
        execute: async id => { events.push(['execute',id]); return {changed:id!==2,message:`#${id}`}; },
        onProgress: r => events.push(['progress',r.changed,r.skipped]),
        onFinish: () => events.push(['finish',state.writing])});
    assert.deepEqual(r,{changed:2,skipped:1,failed:false,aborted:false});
    assert.deepEqual(state.writeLog,['#1','#2','#3']);
    assert.deepEqual(events,[['render',true],['execute',1],['progress',1,0],['render',true],['wait',ACTION_DELAY_MS],
        ['execute',2],['progress',1,1],['render',true],['wait',ACTION_DELAY_MS],
        ['execute',3],['progress',2,1],['render',true],['wait',ACTION_DELAY_MS],['finish',false],['render',false]]);
});
test('ActionManager: keine parallelen Einzel- oder Massenaktionen während laufender Aktion', async () => {
    const {state,manager} = fixture(); let release;
    const p = manager.runBatch({items:[1],execute:()=>new Promise(resolve=>{release=resolve;})});
    assert.equal(state.writing,true);
    assert.equal(await manager.runSingle({execute:()=>assert.fail('parallel')}),null);
    assert.equal(await manager.runBatch({items:[2],execute:()=>assert.fail('parallel')}),null);
    release(changed('OK')); await p;
    assert.equal(state.writing,false);
    const single=manager.runSingle({execute:()=>new Promise(resolve=>{release=resolve;})});
    assert.equal(manager.singleBusy,true);
    assert.equal(await manager.runBatch({items:[2],execute:()=>assert.fail('parallel')}),null);
    assert.equal(await manager.runSingle({execute:()=>assert.fail('parallel')}),null);
    release(); assert.equal(await single,true); assert.equal(manager.singleBusy,false);
});
test('ActionManager: Abbruch lässt laufende Prüfung abschließen, startet keinen weiteren Datensatz', async () => {
    const {state,manager}=fixture(); let release;
    const p=manager.runBatch({items:[1,2],execute:id=>{assert.equal(id,1); return new Promise(resolve=>{release=resolve;});}});
    assert.equal(manager.stop(),true); release(changed('OK')); const r=await p;
    assert.deepEqual(r,{changed:1,skipped:0,failed:false,aborted:true});
    assert.equal(state.writeNeedsRefresh,false); assert.equal(manager.stop(),false);
});
test('ActionManager: Abbruch vor Anhänger-Schreibzugriff zählt nicht als Änderung', async () => {
    const {manager,state}=fixture(); let release; let writes=0;
    const p=manager.runBatch({items:[1,2],execute:async(id,stopped)=>{await new Promise(resolve=>{release=resolve;}); if(stopped())return null; writes++; return changed('OK');}});
    manager.stop(); release(); const r=await p;
    assert.deepEqual(r,{changed:0,skipped:0,failed:false,aborted:true}); assert.equal(writes,0); assert.deepEqual(state.writeLog,[]);
});
test('ActionManager: unbestätigter Zustand stoppt sofort, kein Retry, Neuladesperre', async () => {
    const {manager,state}=fixture(); const calls=[];
    const r=await manager.runBatch({items:[1,2,3],execute:async id=>{calls.push(id); if(id===2)throw Error('nicht bestätigt');return changed('OK');}});
    assert.deepEqual(calls,[1,2]); assert.deepEqual(r,{changed:1,skipped:0,failed:true,aborted:false});
    assert.equal(state.writing,false); assert.equal(state.writeNeedsRefresh,true); assert.match(state.writeLog[1],/nicht bestätigt/);
    assert.equal(await manager.runBatch({items:[3],execute:()=>assert.fail()}),null);
    state.writeNeedsRefresh=false; assert.equal(manager.isBlocked(),false);
});
test('ActionManager: Ladevorgang, bestehende Neuladesperre und leere Pläne blockieren Aktionen', async () => {
    let reload=true; const {manager,state}=fixture({needsReload:()=>reload}); const execute=()=>assert.fail('gesperrt');
    assert.equal(await manager.runSingle({execute}),null); reload=false; state.loading=true;
    assert.equal(await manager.runBatch({items:[1],execute}),null); state.loading=false;
    assert.equal(await manager.runBatch({items:[],execute}),null); assert.equal(manager.isBlocked(),false);
});
test('ActionManager: Einzelaktion wartet auch nach Fehler und gibt Sperre frei', async () => {
    const {manager,state,events}=fixture(); let error;
    assert.equal(await manager.runSingle({execute:async()=>{throw Error('unklar');},onError:e=>error=e}),false);
    assert.equal(error.message,'unklar'); assert.equal(state.writeNeedsRefresh,true); assert.equal(manager.singleBusy,false);
    assert.deepEqual(events,[['render',false],['wait',ACTION_DELAY_MS],['render',false]]);
});
test('ActionManager: UI-Fehler unterbricht Massenaktion und gibt Sperre frei', async () => {
    let renders=0; const {manager,state}=fixture({render:()=>{if(++renders===2)throw Error('UI');}}); const calls=[];
    const r=await manager.runBatch({items:[1,2],execute:async id=>{calls.push(id); return changed('OK');}});
    assert.deepEqual(calls,[1]); assert.equal(r.changed,1); assert.equal(r.failed,true); assert.equal(state.writing,false); assert.equal(state.writeNeedsRefresh,true);
});
test('ActionManager: alle fünf Schreibabläufe delegieren Ausführung, keine lokalen Schreibschleifen', async () => {
    const source=(await Promise.all(['../src/app.js','../src/modules/personnel.js','../src/modules/trailers.js','../src/modules/extensions.js','../src/modules/building-manager.js','../src/ui/views/status.js'].map(file=>readFile(new URL(file,import.meta.url),'utf8')))).join('\n');
    assert.equal((source.match(/actionManager\.runBatch\(/g)||[]).length,4);
    assert.equal((source.match(/actionManager\.runSingle\(/g)||[]).length,1);
    assert.doesNotMatch(source,/state\.(writing|stopWrite)\s*=(?!=)/);
    assert.match(source,/actionManager\.stop\(\)/);
});

test('Fortschritt: zählt nur abgeschlossene Ergebnisse und bleibt nach Ende erhalten', async () => {
    const {state,manager}=fixture(); let release;
    const p=manager.runBatch({label:'Personalziele anpassen',items:[1,2],execute:id=>id===1?new Promise(resolve=>{release=resolve;}):{changed:false}});
    assert.ok(Number.isFinite(state.batchProgress.startedAt));
    assert.deepEqual(state.batchProgress,{label:'Personalziele anpassen',total:2,changed:0,skipped:0,errors:0,phase:'running',startedAt:state.batchProgress.startedAt,unit:'Aktionen'});
    release(changed('OK')); await p;
    assert.ok(Number.isFinite(state.batchProgress.startedAt));
    assert.deepEqual(state.batchProgress,{label:'Personalziele anpassen',total:2,changed:1,skipped:1,errors:0,phase:'done',startedAt:state.batchProgress.startedAt,unit:'Aktionen'});
});
test('Fortschritt: Fehler stoppt Batch, nicht bearbeitete Datensätze bleiben offen', async () => {
    const {state,manager}=fixture();
    await manager.runBatch({items:[1,2,3],execute:async id=>{if(id===2)throw Error('unklar');return changed('OK');}});
    assert.ok(Number.isFinite(state.batchProgress.startedAt));
    assert.deepEqual(state.batchProgress,{label:'Massenaktion',total:3,changed:1,skipped:0,errors:1,phase:'error',startedAt:state.batchProgress.startedAt,unit:'Aktionen'});
});
test('Fortschritt: Abbruch wartet auf laufenden Datensatz', async () => {
    const {state,manager}=fixture();let release;
    const p=manager.runBatch({items:[1,2],execute:()=>new Promise(resolve=>{release=resolve;})});
    manager.stop(); release(changed('OK')); await p;
    assert.ok(Number.isFinite(state.batchProgress.startedAt));
    assert.deepEqual(state.batchProgress,{label:'Massenaktion',total:2,changed:1,skipped:0,errors:0,phase:'aborted',startedAt:state.batchProgress.startedAt,unit:'Aktionen'});
});
