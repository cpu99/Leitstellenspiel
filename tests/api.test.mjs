import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { external, allPages, safeNext, readExtensionState, personnelServerBuilding, readBuildingStatus, readVehicleStatus, trailerLiveStation } from '../src/core/api.js';
import { requestExtensionToggle, requestBuildingToggle, requestVehicleStatus, personnelWriteTarget, personnelWritePhase, requestPersonnelAuto, trailerWrite } from '../src/core/api-writes.js';

// Ausschließlich simulierte Antworten; niemals echte Spielserver ansprechen.
const origin = 'https://www.leitstellenspiel.de';
const signal = () => new AbortController().signal;
const ok = (payload, url = origin + '/') => ({ok:true, status:200, url, json:async()=>payload});
function mock(t, responses) {
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url, opts) => {
        calls.push({url, opts});
        assert.ok(responses.length, 'Unerwartete Serveranfrage');
        const r = responses.shift();
        if (r instanceof Error) throw r;
        return r;
    });
    const old = Object.getOwnPropertyDescriptor(globalThis,'location');
    Object.defineProperty(globalThis,'location',{configurable:true,value:{origin}});
    t.after(()=>old ? Object.defineProperty(globalThis,'location',old) : delete globalThis.location);
    return calls;
}
function token(t, value='test-token') {
    const old = Object.getOwnPropertyDescriptor(globalThis,'document');
    Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelector:()=>value ? {content:value} : null}});
    t.after(()=>old ? Object.defineProperty(globalThis,'document',old) : delete globalThis.document);
}

test('API: Metadaten über GM_xmlhttpRequest', async t => {
    let opts;
    globalThis.GM_xmlhttpRequest = o => { opts=o; o.onload({status:200,responseText:'{"0":{"caption":"Feuerwache"}}'}); };
    t.after(()=>delete globalThis.GM_xmlhttpRequest);
    assert.deepEqual(await external('https://api.lss-manager.de/de_DE/buildings'), {'0':{caption:'Feuerwache'}});
    assert.equal(opts.method,'GET'); assert.equal(opts.timeout,18000);
    globalThis.GM_xmlhttpRequest = o => o.ontimeout();
    await assert.rejects(external('https://api.lss-manager.de/de_DE/buildings'),/Metadaten-Timeout/);
});

test('API: Paginierung, Vollständigkeit und Fortschrittscallback', async t => {
    const calls=mock(t,[ok({result:[{id:1}],paging:{count_total:2,next_page:origin+'/api/v2/vehicles?after=1'}}),ok({result:[{id:2}],paging:{count_total:2}})]);
    const progress=[];
    assert.deepEqual(await allPages('vehicles',signal(),v=>progress.push(v)),[{id:1},{id:2}]);
    assert.deepEqual(calls.map(c=>c.url),['/api/v2/vehicles?limit=4000&include_image_url=false','/api/v2/vehicles?after=1']);
    assert.equal(calls[0].opts.cache,'no-store');
    assert.deepEqual(progress,['Fahrzeuge: Seite 1, 0 geladen','Fahrzeuge: Seite 2, 1 geladen']);
    assert.throws(()=>safeNext('https://example.org/api/v2/vehicles'),/Ungültiger Seitenverweis/);
    assert.throws(()=>safeNext('/buildings/1/active'),/Ungültiger Seitenverweis/);
});

test('API: Doppelte IDs und unvollständige Antworten werden abgelehnt', async t => {
    mock(t,[ok([{id:1},{id:'1'}]),ok({result:[{id:1}],paging:{count_total:2}})]);
    await assert.rejects(allPages('buildings',signal()),/doppelte ID/);
    await assert.rejects(allPages('buildings',signal()),/Unvollständige Antwort/);
});

test('API: Abbruch vor dem Laden verhindert Serveranfrage', async t => {
    const calls=mock(t,[]); const controller=new AbortController(); controller.abort();
    await assert.rejects(allPages('buildings',controller.signal),/Abgebrochen/);
    assert.equal(calls.length,0);
});

test('API: Einzelgebäude, FMS und Erweiterungsidentität', async t => {
    const extension={type_id:3,caption:'Test',available:true,enabled:false};
    const calls=mock(t,[ok({result:[{id:10,extensions:[extension]}]}),ok({result:{id:10}}),ok({id:11}),ok({result:{id:10,fms_real:6}}),ok({id:99,fms_real:6}),ok({result:[{id:10,extensions:[extension,extension]}]})]);
    const site={buildingId:'10',typeKey:'3',caption:'Test'};
    assert.deepEqual(await readExtensionState(site),extension);
    assert.equal(calls[0].url,'/api/v2/buildings?after=9&limit=1');
    assert.deepEqual(await personnelServerBuilding('10'),{id:10});
    await assert.rejects(readBuildingStatus('10'),/Gebäude-ID/);
    assert.equal(await readVehicleStatus('10'),6);
    await assert.rejects(readVehicleStatus('10'),/Fahrzeug-ID/);
    await assert.rejects(readExtensionState(site),/nicht eindeutig/);
});

test('API: Wachenbestand vollständig und eindeutig', async t => {
    const row={id:1,building_id:10};
    mock(t,[ok([row]),ok({result:[row],paging:{next_page:'/next'}}),ok([{id:1,building_id:99}])]);
    assert.deepEqual(await trailerLiveStation('10'),[row]);
    await assert.rejects(trailerLiveStation('10'),/nicht vollständig/);
    await assert.rejects(trailerLiveStation('10'),/Ungültiger Wachenbestand/);
});

test('API-Writes: Endpunkte, Methoden und Formularfelder unverändert', async t => {
    token(t); const calls=mock(t,Array.from({length:6},()=>ok({})));
    await requestExtensionToggle({buildingId:'10',metaIndex:3},'test-token');
    await requestBuildingToggle('10');
    await requestVehicleStatus('11',6);
    await personnelWriteTarget('10',200);
    await personnelWritePhase('10',3);
    await requestPersonnelAuto('10');
    assert.deepEqual(calls.map(c=>[c.url,c.opts.method??'GET']),[
        ['/buildings/10/extension_ready/3/10','POST'], ['/buildings/10/active','GET'],
        ['/vehicles/11/set_fms/6','GET'], ['/buildings/10?personal_count_target_only=1','POST'],
        ['/buildings/10/hire_do/3','GET'], ['/buildings/10/hire_do/automatic','GET']]);
    assert.equal(calls[0].opts.body.get('authenticity_token'),'test-token');
    assert.equal(calls[3].opts.body.get('building[personal_count_target]'),'200');
    assert.equal(calls[3].opts.headers['X-CSRF-Token'],'test-token');
});

test('API-Writes: HTTP-Fehler, Login-Umleitung und Netzwerkfehler ohne Wiederholung', async t => {
    const calls=mock(t,[{ok:false,status:500,url:origin+'/'},ok({},origin+'/users/sign_in'),new Error('Netzwerkfehler')]);
    await assert.rejects(requestBuildingToggle('10'),/HTTP 500/);
    await assert.rejects(requestVehicleStatus('11',6),/HTTP 200/);
    await assert.rejects(requestPersonnelAuto('10'),/Netzwerkfehler/);
    await assert.rejects(personnelWritePhase('10',4),/Ungültige/);
    assert.equal(calls.length,3);
});

test('API-Writes: Kein CSRF-Token verhindert Personal- und Anhänger-Schreibzugriff', async t => {
    token(t,null); const calls=mock(t,[]);
    await assert.rejects(personnelWriteTarget('10',200),/CSRF-Token fehlt/);
    await assert.rejects(trailerWrite({id:'11'}),/CSRF-Token fehlt/);
    assert.equal(calls.length,0);
});

test('API-Writes: Anhänger erst nach bestätigter Identität und Zuweisung erfolgreich', async t => {
    token(t); const calls=mock(t,[ok({}),ok({result:{id:11,building_id:10,vehicle_type:110,tractive_vehicle_id:12,tractive_random:false}})]);
    const plan={id:'11',buildingId:'10',typeId:'110',target:{tow:'12',random:false}};
    assert.deepEqual(await trailerWrite(plan),{tow:'12',random:false});
    assert.equal(calls[0].url,'/vehicles/11'); assert.equal(calls[0].opts.method,'POST');
    assert.equal(calls[0].opts.body.get('vehicle[tractive_vehicle_id]'),'12');
    assert.equal(calls[1].url,'/api/v2/vehicles/11');
});

test('Architektur: app.js ohne direkte Netzwerkzugriffe', async () => {
    const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
    assert.doesNotMatch(app,/\b(?:fetch|GM_xmlhttpRequest)\s*\(/);
});
