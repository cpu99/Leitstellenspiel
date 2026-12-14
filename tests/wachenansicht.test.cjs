const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx={module:{exports:{}},URL};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../userscripts/LSS-Wachenansicht.user.js'),'utf8'),ctx);
const m=ctx.module.exports;
test('missing numbers are not zero; target above 300 is valid',()=>{
    assert.equal(m.int(null),null);assert.equal(m.int(''),null);assert.equal(m.int('400'),400);
    assert.equal(m.int('-1'),null);assert.equal(m.int('1.5'),null);
});
test('countdown and timestamps',()=>{
    assert.equal(m.countdown(90061000,0),'1 T 01:01:01');
    assert.equal(m.countdown(0,1000),'00:00:00');
    assert.equal(m.timestamp(3),null);assert.equal(m.timestamp(1700000000),1700000000000);
});
test('phase and extension status',()=>{
    assert.equal(m.phase({hiring_automatic:false,hiring_phase:0}),'off');
    assert.equal(m.phase({hiring_automatic:true}),'auto');
    assert.equal(m.phase({hiring_automatic:false,hiring_phase:2}),'manual');
    assert.equal(m.phase({}),'unknown');
    assert.equal(m.extState({available:true,enabled:false}),'Deaktiviert');
    assert.equal(m.extState({available:false}),'Im Bau / Warteschlange');
});
test('group repeatable extensions without losing instances',()=>{
    const g=m.group([{caption:'Zelle',id:1},{caption:'Zelle',id:2}],x=>x.caption);
    assert.equal(g.get('Zelle').length,2);
});
test('level costs and small station',()=>{
    const b={building_type:6,small_building:true,level:1};
    assert.equal(m.category(b),19);
    const c=m.levelCosts(b,{19:{maxLevel:3,levelPrices:{credits:[100,200,300]}}});
    assert.equal(c.invested,100);assert.equal(c.remaining,500);
    assert.equal(m.levelCosts(b,{19:{maxLevel:3,levelPrices:{credits:[100]}}}),null);
});
test('capacity and qualification demand: no unknown as zero',()=>{
    const meta={1:{staff:{max:9,training:{FW:{hazmat:{min:2},rescue:{all:true}}}}},2:{staff:{max:3}}};
    const d=m.demand([{vehicle_type:1},{vehicle_type:1,max_personnel_override:5},{vehicle_type:2},{vehicle_type:99}],meta);
    assert.equal(d.needs.get('hazmat'),4);assert.equal(d.needs.get('rescue'),14);assert.equal(d.unknown,1);
    assert.equal(m.capacity({},undefined),null);
    assert.equal(m.capacity({}, {isTrailer:true}),0);
});
test('multi-trained person counted once per qualification; courses separate',()=>{
    const s=m.summarizePeople([{keys:['a','b','a'],labels:['A','B'],bound:'',course:'C'},
        {keys:['a'],labels:['A'],bound:'vehicle',course:null}]);
    assert.equal(s.trained.get('a'),2);assert.equal(s.trained.get('b'),1);
    assert.equal(s.learning.get('C'),1);assert.equal(s.unbound,1);assert.equal(s.names.get('a'),'A');
});

test('school lookup follows V2 pages and returns only schools',async()=>{
    const seen=[];
    const pages=[{result:[{id:1,building_type:0},{id:2,caption:'Schule A',building_type:1}],paging:{count_total:3,next_page:'/api/v2/buildings?after=2&limit=2'}},{result:[{id:3,building_type:8,caption:'Schule B'}],paging:{count_total:3}}];
    const schools=await m.readSchools(async url=>{seen.push(url);return pages.shift();},'https://www.leitstellenspiel.de',()=>{},2);
    assert.deepEqual(seen,['/api/v2/buildings?limit=2','/api/v2/buildings?after=2&limit=2']);
    assert.equal(schools.length,2);assert.equal(schools[0].id,'2');
});
test('school lookup rejects foreign links, duplicate IDs and incomplete inventory',async()=>{
    const origin='https://www.leitstellenspiel.de';
    await assert.rejects(m.readSchools(async()=>({result:[{id:1}],paging:{next_page:'https://example.org/api/v2/buildings'}}),origin),/Seitenverweis/);
    await assert.rejects(m.readSchools(async()=>({result:[{id:1},{id:1}],paging:{}}),origin),/doppelte/);
    await assert.rejects(m.readSchools(async()=>({result:[{id:1}],paging:{count_total:3}}),origin),/unvollständig/);
});
test('mount before native vehicle tabs rather than next to flex heading',()=>{
    const link={textContent:'Fahrzeuge',getAttribute:()=> '#fahrzeuge'};
    const nav={querySelectorAll:()=>[link]},heading={};
    const doc={querySelectorAll:s=>s==='.nav-tabs'?[nav]:[],querySelector:()=>null};
    const mount=m.findPanelMount(doc,heading,false);assert.equal(mount.node,nav);assert.equal(mount.before,true);
});
test('replace plain crew number without duplicating text or overwriting controls',()=>{
    const n={nodeType:3,textContent:' 2 '};
    assert.equal(m.crewTextNode({childNodes:[n,{nodeType:1,textContent:'Other script'}]}),n);
    assert.equal(m.crewTextNode({childNodes:[{nodeType:3,textContent:'2 / 3'}]}),null);
});

test('school types match organization',()=>{
    assert.equal(JSON.stringify(m.relevantSchoolTypes(6)),'[8]');
    assert.equal(JSON.stringify(m.relevantSchoolTypes(9)),'[10]');
    assert.equal(JSON.stringify(m.relevantSchoolTypes(28)),'[27]');
    assert.equal(m.schoolSelection([{building_type:1},{building_type:8}],6).length,1);
});


test('assignment adapter uses dashboard type bounds and skips fulfilled API only if configured',()=>{
    const raw=[{id:1,building_id:9,vehicle_type:2,caption:'LF',assigned_personnel_count:3}];
    const meta={2:{caption:'LF',staff:{min:1,max:3}}},station={id:'9'};
    const prefs={types:{},skipFull:true};
    assert.equal(m.assignmentInputs(raw,meta,station,prefs).rows.length,0);
    const rows=m.assignmentInputs(raw,meta,station,{...prefs,skipFull:false}).rows;
    assert.equal(rows.length,1);assert.equal(rows[0].target,3);
});
test('standalone userscript matches generated shared sources',()=>{
    require('node:child_process').execFileSync(process.execPath,['scripts/build-wachenansicht.mjs','--check'],{cwd:path.join(__dirname,'..')});
});


test('countdown preserves useful game text, formats fallback, ignores raw zero',()=>{
    assert.equal(m.clockDisplay('2 Tage 03:04:05',null),'2 Tage 03:04:05');
    assert.equal(m.clockDisplay('0',90061000,0),'1 Tag · 01:01:01');
    assert.equal(m.clockDisplay('0',null),'Restzeit nicht verfügbar');
    assert.equal(m.clockDisplay('2 T 03:04:05',null),'2 Tage · 03:04:05');
});

test('native navigation is untouched and no full building index is retained',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../src/wachenansicht/main.user.js'),'utf8');
    assert.doesNotMatch(source,/initNavigation|navigationCounts|navigationScope|lss-wa-nav-count|Anzahl laden|index\.push/);
    assert.equal(typeof m.navigationScope,'undefined');
});

test('stable Wachenansicht metadata uses the public main path',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../userscripts/LSS-Wachenansicht.user.js'),'utf8');
    assert.match(source,/^\/\/ @version\s+1\.0\.1$/m);
    assert.match(source,/^\/\/ @updateURL\s+https:\/\/raw\.githubusercontent\.com\/cpu99\/Leitstellenspiel\/main\/userscripts\/LSS-Wachenansicht\.user\.js$/m);
    assert.match(source,/^\/\/ @downloadURL\s+https:\/\/raw\.githubusercontent\.com\/cpu99\/Leitstellenspiel\/main\/userscripts\/LSS-Wachenansicht\.user\.js$/m);
});
