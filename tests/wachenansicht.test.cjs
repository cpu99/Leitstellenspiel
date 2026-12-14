const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx={module:{exports:{}}};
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
