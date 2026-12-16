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

test('Wachenansicht metadata matches stable or development installation path',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../userscripts/LSS-Wachenansicht.user.js'),'utf8');
    const version=source.match(/^\/\/ @version\s+(\d+\.\d+\.\d+)(-dev\.\d+)?$/m);
    assert.ok(version);
    const ref=version[2]?'development/wachenansicht-v'+version[1]:'main';
    for(const field of ['updateURL','downloadURL']){
        const line=source.split('\n').find(x=>x.startsWith('// @'+field+' '));
        assert.equal(line?.trim().split(/\s+/).pop(),'https://raw.githubusercontent.com/cpu99/Leitstellenspiel/'+ref+'/userscripts/LSS-Wachenansicht.user.js');
    }
});
test('staffing sums maximum seats including status 6 and individual caps; trailers add zero',()=>{
    const meta={1:{staff:{min:1,max:9}},2:{isTrailer:true},3:{staff:{min:1,max:3}}};
    const fleet=Array.from({length:9},(_,i)=>({vehicle_type:1,fms_real:i===0?6:2}));
    assert.equal(m.staffingRequirement(fleet,meta).total,81);
    assert.equal(m.staffingRequirement([...fleet,{vehicle_type:2},{vehicle_type:3,max_personnel_override:2}],meta).total,83);
    assert.equal(m.staffingRequirement([{vehicle_type:99}],meta).unknown,1);
    assert.equal(m.staffingRequirement([{vehicle_type:1,max_personnel_override:0}],meta).unknown,1);
    assert.equal(m.staffingRequirement([],meta).total,0);
    assert.equal(m.staffingRequirement(null,meta),null);
});
const building={id:123,building_type:0,extensions:[{caption:'Bahnrettung',type_id:40,available:true,enabled:false}]};
const meta={0:{extensions:[{caption:'Other'},{caption:'Bahnrettung'}]}};
test('extension toggle uses unique catalog index rather than API type id',()=>{
    const spec=m.extensionToggleSpec(building,meta,'Bahnrettung','Deaktiviert');
    assert.equal(spec.metaIndex,1);assert.equal(spec.typeKey,'40');assert.equal(spec.enabled,false);
    assert.equal(m.extensionToggleSpec(building,meta,'Bahnrettung','Aktiv'),null);
    assert.equal(m.extensionToggleSpec({...building,extensions:[{...building.extensions[0],available:false}]},meta,'Bahnrettung','Deaktiviert'),null);
    assert.equal(m.extensionToggleSpec(building,{0:{extensions:[{caption:'Bahnrettung'},{caption:'Bahnrettung'}]}},'Bahnrettung','Deaktiviert'),null);
    assert.equal(m.extensionToggleSpec({...building,extensions:[...building.extensions,...building.extensions]},meta,'Bahnrettung','Deaktiviert'),null);
});
test('live extension check rejects wrong building, changed caption and unfinished extension',()=>{
    const spec=m.extensionToggleSpec(building,meta,'Bahnrettung','Deaktiviert');
    assert.equal(m.inspectToggleState({result:[building]},spec),false);
    assert.throws(()=>m.inspectToggleState({result:[{...building,id:124}]},spec),/Wache/);
    assert.throws(()=>m.inspectToggleState({result:[{...building,extensions:[{...building.extensions[0],caption:'Other'}]}]},spec),/Erweiterung/);
});
test('toggle only writes once, verifies both directions and refuses stale state',async()=>{
    for(const enabled of [false,true]){
        let writes=0,reads=0;
        const spec={metaIndex:1,enabled};
        assert.equal(await m.executeExtensionToggle(spec,{read:async()=>++reads<3?enabled:!enabled,post:async()=>writes++,wait:async()=>{}}),true);
        assert.equal(writes,1);
        await assert.rejects(m.executeExtensionToggle(spec,{read:async()=>!enabled,post:async()=>writes++,wait:async()=>{}}),/geändert/);
        assert.equal(writes,1);
    }
});
test('unconfirmed extension write is never repeated',async()=>{
    let writes=0;
    await assert.rejects(m.executeExtensionToggle({metaIndex:1,enabled:false},{read:async()=>false,post:async()=>{writes++;throw Error('HTTP 503');},wait:async()=>{}}),/nicht bestätigt/);
    assert.equal(writes,1);
});

test('extension toggle confirms immediately with no artificial delay on success',async()=>{
    const calls=[];
    let enabled=false;
    await m.executeExtensionToggle({metaIndex:1,enabled:false},{
        read:async()=>{calls.push('read');return enabled;},
        post:async()=>{calls.push('post');enabled=true;},
        wait:async()=>calls.push('wait')
    });
    assert.deepEqual(calls,['read','post','read']);
});
test('extension toggle only waits before retrying stale read, with exactly one write',async()=>{
    const calls=[];let reads=0;
    await m.executeExtensionToggle({metaIndex:1,enabled:true},{
        read:async()=>{calls.push('read');return ++reads<4;},
        post:async()=>calls.push('post'),
        wait:async()=>calls.push('wait')
    });
    assert.deepEqual(calls,['read','post','read','wait','read','wait','read']);
});
test('confirmed local extension state can toggle in both directions without mutating original',()=>{
    const spec=m.extensionToggleSpec(building,meta,'Bahnrettung','Deaktiviert');
    const active=m.applyConfirmedExtension(building,spec,true);
    assert.equal(building.extensions[0].enabled,false);
    assert.equal(active.extensions[0].enabled,true);
    const reverse=m.extensionToggleSpec(active,meta,'Bahnrettung','Aktiv');
    assert.equal(m.applyConfirmedExtension(active,reverse,false).extensions[0].enabled,false);
    assert.throws(()=>m.applyConfirmedExtension(building,spec,false),/nicht eindeutig/);
});
test('extension click updates local state without navigating the page',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../src/wachenansicht/main.user.js'),'utf8');
    const block=source.slice(source.indexOf('async function toggleExtension(spec,badge)'),source.indexOf('async function buyExtension(quote,control)'));
    assert.match(block,/await executeExtensionToggle/);
    assert.match(block,/b=applyConfirmedExtension/);
    assert.match(block,/renderExtensions\(\)/);
    assert.doesNotMatch(block,/location\.reload|location\.href/);
});

const buyRaw={id:123,building_type:0,small_building:false,extensions:[],caption:'FW'};
const buyOffer={path:'/buildings/123/extension/credits/40?redirect_building_id=123',typeId:'40',cost:100000,method:'POST'};
const buyQuote={buildingId:'123',category:0,name:'Bahnrettung',count:0,offer:buyOffer};
const fakeTokenDoc={querySelector:()=>({getAttribute:()=> 'csrf'})};
test('direct purchase requires unchanged price, route, target and credits-only POST',()=>{
    assert.equal(m.sameSingleOffer(buyQuote,{...buyQuote,offer:{...buyOffer}}),true);
    for(const offer of [{...buyOffer,cost:100001},{...buyOffer,path:'/coins'},{...buyOffer,method:'GET'}])
        assert.equal(m.sameSingleOffer(buyQuote,{...buyQuote,offer}),false);
    assert.equal(m.sameSingleOffer(buyQuote,{...buyQuote,count:1}),false);
});
function buyIO(overrides={}){
    let writes=0,reads=0;
    const after={...buyRaw,extensions:[{caption:'Bahnrettung',type_id:40,available:false,enabled:false}]};
    return {get writes(){return writes;},io:{readBuilding:async()=>++reads===1?buyRaw:after,readPage:async()=>fakeTokenDoc,
        quote:()=>buyQuote,readCredits:async()=>100000,post:async()=>{writes++;},wait:async()=>{},...overrides}};
}
test('direct purchase verifies exactly one new extension and writes once',async()=>{
    const f=buyIO();
    const after=await m.executeSingleExtension(buyQuote,buyRaw,f.io);
    assert.equal(f.writes,1);assert.equal(after.extensions.length,1);
});
test('changed offer or insufficient credits never sends purchase',async()=>{
    for(const overrides of [{quote:()=>({...buyQuote,offer:{...buyOffer,cost:100001}})},{readCredits:async()=>99999}]){
        const f=buyIO(overrides);
        await assert.rejects(m.executeSingleExtension(buyQuote,buyRaw,f.io),/Kaufangebot|Credits/);
        assert.equal(f.writes,0);
    }
});
test('unconfirmed direct purchase is not repeated',async()=>{
    const f=buyIO({readBuilding:async()=>buyRaw});
    await assert.rejects(m.executeSingleExtension(buyQuote,buyRaw,f.io),/nicht eindeutig bestätigt/);
    assert.equal(f.writes,1);
});
test('direct purchase only exposes eligible catalog/stock combinations',()=>{
    assert.equal(m.singleExtensionQuote({...buyRaw,extensions:[{caption:'Bahnrettung',type_id:40,available:false}]},{0:{extensions:[{caption:'Bahnrettung',credits:100000}]}},'Bahnrettung',{},'https://www.leitstellenspiel.de'),null);
});
test('native credit offer yields displayed price and rejects disabled links',()=>{
    const attrs={href:buyOffer.path,'data-method':'post'};
    const label={textContent:'Bahnrettung',childNodes:[]};
    const a={textContent:'100.000 Credits',getAttribute:k=>attrs[k]??null,matches:()=>false,closest:k=>k==='tr'?row:null};
    const row={textContent:'Bahnrettung 100.000 Credits',childNodes:[],querySelectorAll:s=>s==='a[href]'?[a]:[label]};
    const doc={querySelector:()=>null,querySelectorAll:()=>[a]};
    const meta={0:{extensions:[{caption:'Bahnrettung',credits:100000}]}};
    const q=m.singleExtensionQuote(buyRaw,meta,'Bahnrettung',doc,'https://www.leitstellenspiel.de');
    assert.equal(q.offer.cost,100000);
    a.matches=()=>true;
    assert.equal(m.singleExtensionQuote(buyRaw,meta,'Bahnrettung',doc,'https://www.leitstellenspiel.de'),null);
});

test('browser startup on a real building URL mounts UI and renders credit offer without CommonJS branch',async()=>{
    const source=fs.readFileSync(path.join(__dirname,'../userscripts/LSS-Wachenansicht.user.js'),'utf8');
    const all=[];
    class Element {
        constructor(tag='div',text=''){this.tagName=tag.toUpperCase();this.textContent=text;this.children=[];this.attrs={};this.style={};this.isConnected=true;this.classList={add(){},remove(){},toggle(){},contains(){return false;}};all.push(this);}
        append(...nodes){this.children.push(...nodes);}
        replaceChildren(...nodes){this.children=nodes;}
        before(...nodes){this.append(...nodes);}
        after(...nodes){this.append(...nodes);}
        remove(){this.isConnected=false;}
        contains(x){return this===x||this.children.includes(x);}
        setAttribute(k,v){this.attrs[k]=String(v);}
        getAttribute(k){return this.attrs[k]??null;}
        addEventListener(){}
        querySelector(){return null;}
        querySelectorAll(){return [];}
        closest(){return null;}
        matches(){return false;}
    }
    const heading=new Element('h1','FW'),personal=new Element('dt','Personal:'),value=new Element('dd');
    personal.nextElementSibling=value;
    const dl=new Element('dl');dl.querySelectorAll=s=>s==='dt'?[personal]:[];
    const owner=new Element('a');owner.attrs.href='/buildings/123/edit';
    const native=new Element('a','100.000 Credits');native.attrs={href:buyOffer.path,'data-method':'post'};
    const label=new Element('b','Bahnrettung'),row=new Element('tr','Bahnrettung 100.000 Credits');
    row.querySelectorAll=s=>s==='a[href]'?[native]:[label];
    native.closest=s=>s==='tr'?row:null;
    const scope=new Element();scope.querySelectorAll=s=>s==='a[href]'?[native]:[];
    const doc={
        head:new Element('head'),
        createElement:t=>new Element(t),
        createTextNode:t=>new Element('span',t),
        getElementById:id=>all.find(e=>e.id===id)??null,
        querySelector:s=>s==='h1[building_type], h1'?heading:s==='#ausbauten'?scope:null,
        querySelectorAll:s=>s==='a[href]'?[owner,native]:s==='dt'?[personal]:s==='dl'?[dl]:[]
    };
    const storage={length:0,getItem:()=>null,setItem(){},key:()=>null,removeItem(){}};
    const origin='https://www.leitstellenspiel.de',calls=[];
    const context={document:doc,window:{user_id:1,user_premium:false},location:{origin,pathname:'/buildings/123',search:''},URL,URLSearchParams,AbortSignal,Node:Element,
        performance:{now:()=>0},sessionStorage:storage,localStorage:storage,console,
        fetch:async url=>{
            calls.push(url);const p=new URL(url).pathname;
            const data=p==='/api/buildings/123'?{...buyRaw,personal_count:10,personal_count_target:20,hiring_automatic:false,hiring_phase:0}:
                p==='/api/v2/buildings/123/vehicles'?[]:p==='/de_DE/vehicles'?{}:p==='/de_DE/buildings'?{0:{extensions:[{caption:'Bahnrettung',credits:100000}]}}:null;
            assert.notEqual(data,null,'Unexpected read: '+url);
            return {ok:true,url,json:async()=>data};
        }};
    vm.runInNewContext(source,context);
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(doc.getElementById('lss-wa-panel'));
    assert.ok(all.some(e=>e.textContent==='Kaufen · 100.000 Credits'));
    assert.ok(all.some(e=>e.textContent==='Übersicht geladen.'),'Initialisierung vollständig');
    assert.equal(calls.length,4,'no purchase requests during startup');
});
test('malformed purchase offer cannot stop extension rendering',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../src/wachenansicht/main.user.js'),'utf8');
    assert.match(source,/try\{quote=singleExtensionQuote[\s\S]*?catch\(e\)/);
});
