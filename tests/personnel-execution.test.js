import test from 'node:test';
import assert from 'node:assert/strict';
import { executable, sameApprovedPlan, assignmentPath, inspectAssignmentPage, executeVehiclePlan, vehicleExecutionIO } from '../src/modules/personnel-execution.js';

const origin='https://www.leitstellenspiel.de';
const plan={id:'10',current:1,target:3,status:'complete',assignments:[{id:'2',trainings:['a']},{id:'3',trainings:['a']}]};
const crew=[{id:'1'}];
function fixture(options={}) {
    let assigned=new Set(options.initial??['1']);
    const calls=[];
    const io={read:async()=>{
        calls.push('read');
        if(options.readError && calls.filter(c=>c==='read').length>1) throw Error('GET kaputt');
        return {assigned:new Set(assigned),capacity:options.capacity??3,links:new Map(['2','3'].filter(id=>!assigned.has(id)&&id!==options.unavailable).map(id=>[id,id]))};
    },post:async id=>{
        calls.push('POST '+id);
        if(!options.noChange) assigned.add(options.wrongId?'9':id);
        if(options.postError) throw Error('Timeout');
    }};
    return {io,calls};
}

test('Nur vollständig planbare Fahrzeuge; genehmigte Personen und Qualifikationen exakt vergleichen',()=>{
    assert.equal(executable(plan),true);
    assert.equal(executable({...plan,status:'shortage'}),false);
    assert.equal(executable({...plan,assignments:[]}),false);
    assert.equal(sameApprovedPlan(plan,{...plan,assignments:[...plan.assignments].reverse()}),true);
    assert.equal(sameApprovedPlan(plan,{...plan,current:2}),false);
    assert.equal(sameApprovedPlan(plan,{...plan,assignments:[{id:'4',trainings:['a']},plan.assignments[1]]}),false);
    assert.equal(sameApprovedPlan(plan,{...plan,assignments:[{id:'2',trainings:['b']},plan.assignments[1]]}),false);
    assert.equal(sameApprovedPlan(plan,undefined),false);
});
test('Zuweisungslink muss eigene Domain sowie exakt Fahrzeug- und Personal-ID haben',()=>{
    const path='/vehicles/10/zuweisungDo/2';
    assert.equal(assignmentPath(path,origin,'10','2'),path);
    assert.equal(assignmentPath(origin+path,origin,'10','2'),path);
    for(const bad of ['https://example.org'+path,'/vehicles/11/zuweisungDo/2','/vehicles/10/zuweisungDo/4',path+'?x=1',path+'#a','/personals/2','/vehicles/10/zuweisung/2','/vehicles/10/zuweisungdo/2','']) assert.throws(()=>assignmentPath(bad,origin,'10','2'));
});
function fakeDoc({capacity=3,assigned=['1'],wrongLink=false,disabled=false,method=null,people=['1','2','3']}={}) {
    const rows=people.map(id=>{
        const attrs={getAttribute:()=>id};
        const btn={classList:{contains:()=>disabled},getAttribute:k=>k==='href'?`/vehicles/10/zuweisungDo/${wrongLink?'9':id}`:k==='data-method'?method:null};
        return {hasAttribute:()=>false,querySelectorAll:s=>s==='[personal_id]'?[attrs]:s==='.btn-assigned'&&assigned.includes(id)?[attrs]:s==='a.btn-success'&&!assigned.includes(id)||s==='a.btn-assigned'&&assigned.includes(id)?[btn]:[]};
    });
    const table={querySelectorAll:s=>s==='tbody tr'?rows:s==='.btn-assigned'?assigned.map(()=>({})):[]};
    return {querySelector:s=>s==='#personal_table'?table:s==='#count_personal'?{parentElement:{textContent:`Max. Personenzahl: ${capacity} Zugewiesenes Personal: 0`}}:null};
}
test('Fahrzeugseite: echte Bindungen statt sichtbarem Zähler; sichere Links und Kapazität',()=>{
    const persons=['1','2','3'].map(id=>({id,bound:id==='1'?'V':''}));
    const inspect=opts=>inspectAssignmentPage(fakeDoc(opts),'10',persons,'V',origin);
    const live=inspect({}); assert.deepEqual([...live.assigned],['1']); assert.equal(live.capacity,3);
    assert.deepEqual([...live.links],[['2','/vehicles/10/zuweisungDo/2'],['3','/vehicles/10/zuweisungDo/3']]);
    assert.equal(inspect({method:'post'}).links.size,2);
    assert.equal(inspect({method:'delete'}).links.size,0);
    assert.equal(inspect({wrongLink:true}).links.size,0);
    assert.equal(inspect({disabled:true}).links.size,0);
    assert.throws(()=>inspect({capacity:'unbekannt'}),/kapazität/i);
});
test('Zwei POSTs, nach jedem vollständige Crew und konkrete neue ID bestätigen',async()=>{
    const {io,calls}=fixture();const updates=[];
    assert.deepEqual(await executeVehiclePlan(plan,crew,io,{onConfirmed:x=>updates.push(x)}),{confirmed:2,stopped:false});
    assert.deepEqual(calls,['read','POST 2','read','POST 3','read']);
    assert.deepEqual(updates,[{id:'2',count:2},{id:'3',count:3}]);
});
test('Veraltete Besatzung, Kapazität oder fehlender Link: kein POST',async()=>{
    for(const opts of [{initial:['9']},{capacity:2},{unavailable:'3'}]) {
        const {io,calls}=fixture(opts);await assert.rejects(executeVehiclePlan(plan,crew,io));assert.deepEqual(calls,['read']);
    }
});
test('HTTP-Erfolg ohne Bindung oder falsche ID: Abbruch ohne Wiederholung',async()=>{
    for(const opts of [{noChange:true},{wrongId:true},{readError:true}]) {
        const {io,calls}=fixture(opts);let uncertain=0;
        await assert.rejects(executeVehiclePlan(plan,crew,io,{onUncertain:()=>uncertain++}),/nicht (eindeutig bestätigt|verifizierbar)/);
        assert.equal(uncertain,1);assert.deepEqual(calls,['read','POST 2','read']);
    }
});
test('POST-Timeout trotz erfolgreicher Bindung: bestätigen, dann stoppen statt erneut schreiben',async()=>{
    const {io,calls}=fixture({postError:true});const updates=[];
    await assert.rejects(executeVehiclePlan(plan,crew,io,{onConfirmed:x=>updates.push(x)}),/Bindung bestätigt/);
    assert.deepEqual(updates,[{id:'2',count:2}]);assert.deepEqual(calls,['read','POST 2','read']);
});
test('Manueller Abbruch während POST beendet das aktuelle Fahrzeug, startet kein weiteres',async()=>{
    const {io,calls}=fixture();let stop=false;const post=io.post;
    io.post=async id=>{await post(id);stop=true;};
    assert.deepEqual(await executeVehiclePlan(plan,crew,io,{shouldStop:()=>stop}),{confirmed:2,stopped:false});
    assert.deepEqual(calls,['read','POST 2','read','POST 3','read']);
    const next=fixture();
    assert.deepEqual(await executeVehiclePlan(plan,crew,next.io,{shouldStop:()=>stop}),{confirmed:0,stopped:true});
    assert.deepEqual(next.calls,[]);
});
test('Manueller Abbruch während erster Live-Prüfung lässt laufendes Fahrzeug fertig werden',async()=>{
    const {io,calls}=fixture();let stop=false;const read=io.read;
    io.read=async()=>{const r=await read();stop=true;return r;};
    assert.deepEqual(await executeVehiclePlan(plan,crew,io,{shouldStop:()=>stop}),{confirmed:2,stopped:false});
    assert.deepEqual(calls,['read','POST 2','read','POST 3','read']);
});
test('Harter Abbruch verifiziert laufenden POST, beginnt aber keinen weiteren',async()=>{
    const {io,calls}=fixture();let stop=false;const post=io.post;
    io.post=async id=>{await post(id);stop=true;};
    assert.deepEqual(await executeVehiclePlan(plan,crew,io,{shouldAbort:()=>stop}),{confirmed:1,stopped:true});
    assert.deepEqual(calls,['read','POST 2','read']);
});
test('Kritischer Fehler hat Vorrang vor manuellem Abbruch',async()=>{
    const {io,calls}=fixture({noChange:true});let stop=false;const post=io.post;
    io.post=async id=>{await post(id);stop=true;};
    await assert.rejects(executeVehiclePlan(plan,crew,io,{shouldStop:()=>stop}),/nicht eindeutig bestätigt/);
    assert.deepEqual(calls,['read','POST 2','read']);
});
test('Doppelte Personal-ID und Zielüberschreitung werden vor jeder Abfrage abgewiesen',async()=>{
    const {io,calls}=fixture();
    await assert.rejects(executeVehiclePlan({...plan,assignments:[plan.assignments[0],plan.assignments[0]]},crew,io),/Ungültig/);
    await assert.rejects(executeVehiclePlan({...plan,target:2},crew,io),/Ungültig/);
    assert.deepEqual(calls,[]);
});
test('Harter Abbruch während Wartezeit vor POST verhindert tatsächlichen Netzwerkzugriff',async()=>{
    let stop=false,calls=0;
    const oldFetch=globalThis.fetch;
    globalThis.fetch=async()=>{calls++;throw Error('darf nicht laufen');};
    try {
        const io=vehicleExecutionIO('10',[],'V','test',()=>stop);
        const pending=io.post('/vehicles/10/zuweisungDo/2');
        stop=true;
        await assert.rejects(pending,e=>e.noWrite===true && /Abbruch/.test(e.message));assert.equal(calls,0);
    } finally {globalThis.fetch=oldFetch;}
});

test('Nicht zuweisbare Person vor POST: bestätigte Ist-Zahl bleibt erhalten',async()=>{
    const {io,calls}=fixture({unavailable:'3'});
    let uncertain=0;
    await assert.rejects(executeVehiclePlan(plan,crew,io,{onUncertain:()=>uncertain++}), e=>e.confirmedCount===1 && /Personal-ID: 3/.test(e.message));
    assert.deepEqual(calls,['read']); assert.equal(uncertain,0);
});
test('Nicht zuweisbare Person nach bestätigtem POST: letzten Ist-Wert erhalten',async()=>{
    const {io,calls}=fixture(); const read=io.read; let reads=0,uncertain=0;
    io.read=async()=>{const live=await read();if(++reads>1) live.links.delete('3');return live;};
    await assert.rejects(executeVehiclePlan(plan,crew,io,{onUncertain:()=>uncertain++}), e=>e.confirmedCount===2 && /Personal-ID: 3/.test(e.message));
    assert.deepEqual(calls,['read','POST 2','read']); assert.equal(uncertain,0);
});

test('Optionale Teilbesetzung: nur bei Freigabe und niemals über das Ziel hinaus',async()=>{
    const partial={...plan,status:'shortage',assignments:[plan.assignments[0]]};
    assert.equal(executable(partial),false); assert.equal(executable(partial,true),true);
    assert.equal(sameApprovedPlan(partial,partial,true),true); assert.equal(sameApprovedPlan(partial,partial),false);
    const {io,calls}=fixture();
    await assert.rejects(executeVehiclePlan(partial,crew,io)); assert.deepEqual(calls,[]);
    assert.deepEqual(await executeVehiclePlan(partial,crew,io,{allowPartial:true}),{confirmed:1,stopped:false});
    assert.deepEqual(calls,['read','POST 2','read']);
    const next=fixture();
    await assert.rejects(executeVehiclePlan({...plan,status:'shortage'},crew,next.io,{allowPartial:true})); assert.deepEqual(next.calls,[]);
});

test('Lokaler Linkfehler ist überspringbar, unbekannte POST-Ergebnisse stoppen mindestens die Wache',async()=>{
    const {executionFailureScope}=await import('../src/modules/personnel-execution.js');
    const local=fixture({unavailable:'2'});
    await assert.rejects(executeVehiclePlan(plan,crew,local.io),e=>executionFailureScope(e)==='vehicle' && executionFailureScope(e,false)==='all');
    const uncertain=fixture({noChange:true});
    await assert.rejects(executeVehiclePlan(plan,crew,uncertain.io),e=>executionFailureScope(e)==='building');
    const timeout=fixture({postError:true});
    await assert.rejects(executeVehiclePlan(plan,crew,timeout.io),e=>executionFailureScope(e)==='all');
    assert.equal(executionFailureScope(Error('unbekannt')),'all');
    assert.deepEqual(local.calls,['read']);
});

test('Systemfehler und Fahrzeug nicht gefunden werden unterschiedlich behandelt',async()=>{
    const {executionFailureScope}=await import('../src/modules/personnel-execution.js');
    const original=globalThis.fetch;
    try {
        for(const [status,scope] of [[404,'vehicle'],[401,'all'],[403,'all'],[429,'all'],[503,'all']]) {
            globalThis.fetch=async()=>({ok:false,redirected:false,status});
            const io=vehicleExecutionIO('10',[],'V','test');
            await assert.rejects(io.read(),e=>executionFailureScope(e)===scope);
        }
    } finally {globalThis.fetch=original;}
});

test('Direkte Wachenplanung: vollständige, teilweise und blockierte Fahrzeuge unterscheiden',async()=>{
    const {directBuildingTargets}=await import('../src/modules/personnel-execution.js');
    const partial={...plan,id:'11',status:'shortage',assignments:[{id:'4',trainings:[]}]};
    const blocked={...plan,id:'12',status:'blocked',assignments:[]};
    assert.deepEqual([...directBuildingTargets([plan,partial,blocked],{skipBlocked:true,allowPartial:false},new Set())],['10']);
    assert.deepEqual([...directBuildingTargets([plan,partial,blocked],{skipBlocked:true,allowPartial:true},new Set())],['10','11']);
    const reserved=new Set();
    assert.throws(()=>directBuildingTargets([plan,blocked],{skipBlocked:false},reserved),e=>e.stopVerification===true);
    assert.equal(reserved.size,0);
});
test('Direkte Wachenplanung reserviert Personal über Wachengrenzen und stoppt bei Duplikaten',async()=>{
    const {directBuildingTargets}=await import('../src/modules/personnel-execution.js');
    const reserved=new Set();
    directBuildingTargets([plan],{},reserved);
    assert.deepEqual([...reserved],['2','3']);
    assert.throws(()=>directBuildingTargets([{...plan,id:'11'}],{},reserved),e=>e.stopVerification===true);
    assert.throws(()=>directBuildingTargets([plan,{...plan,id:'11'}],{},new Set()),e=>e.stopVerification===true);
    assert.throws(()=>directBuildingTargets([{...plan,assignments:[{id:'invalid',trainings:[]}]}],{},new Set()),e=>e.stopVerification===true);
});

test('Sicher nicht gestarteter POST erzeugt keinen unsicheren Cache-Eintrag',async()=>{
    const {io,calls}=fixture(); let uncertain=0;
    io.post=async()=>{throw Object.assign(Error('Abbruch'),{noWrite:true});};
    assert.deepEqual(await executeVehiclePlan(plan,crew,io,{onUncertain:()=>uncertain++}),{confirmed:0,stopped:true});
    assert.equal(uncertain,0); assert.deepEqual(calls,['read']);
});

const removalPlan={id:'10',current:3,target:1,status:'complete',assignments:[],removals:[{id:'2',trainings:[]},{id:'3',trainings:[]}]};
const removalCrew=['1','2','3'].map(id=>({id}));
function removalFixture({noChange=false,missing=false,postError=false,initial=['1','2','3']}={}) {
    const assigned=new Set(initial), calls=[];
    return {calls,io:{read:async()=>{calls.push('read');return {assigned:new Set(assigned),capacity:3,links:new Map(),removalLinks:new Map([...assigned].filter(id=>!missing||id!=='3').map(id=>[id,id]))};},post:async id=>{calls.push('POST '+id);if(!noChange) assigned.delete(id);if(postError) throw Error('Timeout');}}};
}
test('Entfernung: nur zugewiesene Links; keine Links bei falschem Pfad',()=>{
    const persons=['1','2','3'].map(id=>({id,bound:'V'}));
    const inspect=opts=>inspectAssignmentPage(fakeDoc(opts),'10',persons,'V',origin);
    assert.deepEqual([...inspect({}).removalLinks],[['1','/vehicles/10/zuweisungDo/1']]);
    assert.equal(inspect({wrongLink:true}).removalLinks.size,0);
});
test('Entfernung: Soll erreichen und manuellen Abbruch erst danach beachten',async()=>{
    const {io,calls}=removalFixture();let stop=false;const post=io.post;io.post=async id=>{await post(id);stop=true;};const updates=[];
    assert.equal(executable(removalPlan),true);
    assert.equal(sameApprovedPlan(removalPlan,{...removalPlan,removals:[{id:'1',trainings:[]},{id:'3',trainings:[]}]}),false);
    assert.deepEqual(await executeVehiclePlan(removalPlan,removalCrew,io,{shouldStop:()=>stop,onConfirmed:x=>updates.push(x)}),{confirmed:2,stopped:false});
    assert.deepEqual(calls,['read','POST 2','read','POST 3','read']);assert.deepEqual(updates,[{id:'2',count:2,removed:true},{id:'3',count:1,removed:true}]);
});
test('Entfernung: geänderter Iststand oder fehlender Link verhindert jeden POST',async()=>{
    for(const options of [{initial:['1','2']},{missing:true}]){const {io,calls}=removalFixture(options);await assert.rejects(executeVehiclePlan(removalPlan,removalCrew,io));assert.deepEqual(calls,['read']);}
});
test('Entfernung: unbestätigter oder trotz Timeout bestätigter Toggle wird nicht wiederholt',async()=>{
    for(const options of [{noChange:true},{postError:true}]){const {io,calls}=removalFixture(options);await assert.rejects(executeVehiclePlan(removalPlan,removalCrew,io));assert.deepEqual(calls,['read','POST 2','read']);}
});

test('Bestätigungslesen nach POST: neu geworbene Person löst nur Leseabgleich aus, kein zweiter POST',async()=>{
    const originals={fetch:globalThis.fetch,DOMParser:globalThis.DOMParser,location:globalThis.location};
    let assigned=['1'],people=['1','2','3'],refreshes=0;const calls=[];
    const snapshot=()=>people.map(id=>({id,bound:assigned.includes(id)?'V':'',trainings:[],available:true}));
    globalThis.location={origin};
    globalThis.DOMParser=class {parseFromString(){return fakeDoc({assigned,people});}};
    globalThis.fetch=async(path,options)=>{
        calls.push([path,options.method??'GET']);
        if(options.method==='POST'){
            assigned.push(path.split('/').pop());
            if(people.length===3)people.push('4');
        }
        return {ok:true,redirected:false,text:async()=>''};
    };
    try {
        const io=vehicleExecutionIO('10',snapshot(),'V','token',()=>false,async()=>{refreshes++;return snapshot();});
        const result=await executeVehiclePlan(plan,crew,io);
        assert.equal(result.confirmed,2);assert.equal(refreshes,1);
        assert.equal(calls.filter(([,method])=>method==='POST').length,2);
        assert.deepEqual(assigned,['1','2','3']);
    } finally {for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});
test('Bestätigter Plan enthält auch die noch laufende Qualifikation',()=>{
    const pending={...plan,assignments:[{id:'2',trainings:[],pendingTraining:'a'},plan.assignments[1]]};
    assert.equal(sameApprovedPlan(pending,pending),true);
    assert.equal(sameApprovedPlan(pending,{...pending,assignments:[{id:'2',trainings:[],pendingTraining:'b'},plan.assignments[1]]}),false);
});
