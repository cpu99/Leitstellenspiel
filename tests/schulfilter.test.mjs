import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../userscripts/LSS-Schulfilter.user.js', import.meta.url), 'utf8');
const origin = 'https://www.leitstellenspiel.de';

// Exercise the exact released helper code without requiring a logged-in game.
const start = source.indexOf('    const PAGE_LIMIT =');
const end = source.indexOf('    async function load()', start);
assert.ok(start >= 0 && end > start);
const helpers = source.slice(start, end);
const types = {6: {caption: 'Polizeiwache'}, 11: {caption: 'Bereitschaftspolizei'}};

function fixture(responses = [], cache = null) {
    const calls = [];
    const storage = {
        getItem: () => cache,
        setItem: (_, value) => { cache = value; }
    };
    const context = {
        URL, AbortSignal, location: {origin}, sessionStorage: storage,
        setTimeout: fn => fn(),
        fetch: async (url, options) => {
            calls.push(url);
            assert.equal(options.method, undefined); // GET only
            assert.ok(responses.length, 'Unexpected request');
            const value = responses.shift();
            if (value instanceof Error) throw value;
            return {ok: true, json: async () => value};
        }
    };
    const api = vm.runInNewContext(helpers + '\n({loadAllBuildings, indexBuildings, loadBuildingTypes})', context);
    return {...api, calls, getCache: () => cache};
}

test('standalone release syntax and stable identity', () => {
    assert.doesNotThrow(() => new vm.Script(source));
    assert.match(source, /@namespace\s+lss-schulfilter/);
    const header = source.split('// ==/UserScript==')[0];
    const fields = [...header.matchAll(/^\/\/ @([\w-]+)\s+/gm)].map(match => match[1]);
    assert.deepEqual(fields, ['name','license','version','author','icon','description','namespace','match','match','grant','run-at','updateURL','downloadURL']);
    assert.match(source, /@name\s+LSS Lehrgangserweiterungsfilter/);
    assert.match(source, /@author\s+cpu99 x ChatGPT/);
    assert.ok(header.includes('@icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png'));
    assert.ok(source.includes('HINWEISE & HAFTUNGSAUSSCHLUSS'));
    assert.ok(source.includes('Copyright (c) 2026 cpu99'));
    assert.match(source, /@grant\s+none/);
    assert.ok(source.includes('@downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Schulfilter.user.js'));
    assert.ok(source.includes('@updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Schulfilter.user.js'));
    assert.doesNotMatch(source, /@require\s+/);
});

test('exits on non-building detail routes and on buildings without education form', () => {
    let count = 0;
    vm.runInNewContext(source, {
        location: {pathname: '/buildings/123/hire'},
        document: {querySelector: () => { throw Error('DOM should not be read'); }}
    });
    vm.runInNewContext(source, {
        location: {pathname: '/buildings/123'},
        document: {querySelector: () => { count++; return null; }},
        fetch: () => { throw Error('Unexpected request'); }
    });
    assert.equal(count, 1);
});

test('paginates more than 5000 buildings and follows a same-origin next link', async () => {
    const f = fixture([
        {result: Array.from({length:4000}, (_,i) => ({id:i+1})), paging:{count_total:5200,next_page:origin+'/api/v2/buildings?after=4000&limit=4000'}},
        {result: Array.from({length:1200}, (_,i) => ({id:i+4001})), paging:{count_total:5200}}
    ]);
    const result = await f.loadAllBuildings();
    assert.equal(result.length, 5200);
    assert.deepEqual(f.calls, ['/api/v2/buildings?limit=4000','/api/v2/buildings?after=4000&limit=4000']);
});

test('rejects incomplete or invalid pages', async () => {
    const cases = [
        [[{result:[{id:1}],paging:{count_total:2}}], /Unvollständige/],
        [[{result:[{id:1},{id:1}],paging:{count_total:2}}], /doppelte/],
        [[{result:[{id:1}],paging:{next_page:'https://example.com/api/v2/buildings'}}], /Seitenverweis/],
        [[{result:[{id:1}],paging:{next_page:'/api/v2/buildings?limit=4000'}}], /Wiederholte/],
        [[{result:[{id:1}],paging:{count_total:2,next_page:'/api/v2/buildings?after=1'}},{result:[{id:2}],paging:{count_total:3}}], /Widersprüchliche/]
    ];
    for (const [responses, error] of cases) await assert.rejects(fixture(responses).loadAllBuildings(), error);
});

test('retries failed reads', async () => {
    const f = fixture([new Error('Network'),{result:[{id:1}],paging:{count_total:1}}]);
    assert.equal((await f.loadAllBuildings()).length, 1);
    assert.equal(f.calls.length, 2);
});

test('extension identity includes building type and ignores extension status', () => {
    const ext = {caption:'Diensthundeführer',type_id:1};
    const data = fixture().indexBuildings([
        {id:1,building_type:6,extensions:[{...ext,enabled:true,available:true}]},
        {id:2,building_type:6,extensions:[{...ext,enabled:false,available:true}]},
        {id:3,building_type:6,extensions:[{...ext,enabled:false,available:false}]},
        {id:4,building_type:11,extensions:[ext]},
        {id:5,building_type:6,extensions:[]},
        {id:6,building_type:6}
    ], types);
    const [key] = data.byId.get('1');
    assert.equal(data.labels.get(key), 'Polizeiwache: Diensthundeführer');
    assert.ok(data.byId.get('2').has(key));
    assert.ok(data.byId.get('3').has(key));
    assert.ok(!data.byId.get('4').has(key));
    assert.equal(data.byId.get('5').size, 0);
    assert.ok(!data.byId.has('6'));
    assert.equal(data.labels.size, 2);
});

test('metadata cache avoids requests until expiration and can be refreshed', async () => {
    const fresh = fixture([], JSON.stringify({at:Date.now(),types}));
    assert.equal((await fresh.loadBuildingTypes())[6].caption, 'Polizeiwache');
    assert.equal(fresh.calls.length, 0);
    const stale = fixture([types], JSON.stringify({at:Date.now()-86400001,types}));
    await stale.loadBuildingTypes();
    assert.equal(stale.calls.length, 1);
    assert.equal(JSON.parse(stale.getCache()).types[6].caption, 'Polizeiwache');
    const forced = fixture([types], JSON.stringify({at:Date.now(),types}));
    await forced.loadBuildingTypes(true);
    assert.equal(forced.calls.length, 1);
});
