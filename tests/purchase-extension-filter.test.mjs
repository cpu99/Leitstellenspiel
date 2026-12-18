import test from 'node:test';
import assert from 'node:assert/strict';
import { createPurchaseViews } from '../src/ui/views/purchase.js';
import { compile } from '../src/core/datastore.js';

// Exercise the real view and its change/click handlers without network writes.
test('Fahrzeugkauf filtert Wachen nach fertiggestellten Erweiterungen und bestehenden Filtern', t=>{
    const ext=(caption,available,enabled=true)=>({type_id:0,caption,available,enabled});
    const buildings=[
        {id:100,caption:'Leitstelle A',building_type:7},
        {id:101,caption:'Leitstelle B',building_type:7},
        ...[
            [1,'Feuer A',0,100,[ext('Werkfeuerwehr',true)]],
            [2,'Feuer B',0,100,[ext('Werkfeuerwehr',true,false)]],
            [3,'Feuer C',0,100,[ext('Werkfeuerwehr',false),{...ext('Wasserrettung',false),type_id:1}]],
            [4,'Feuer D',0,100,[]],
            [5,'Feuer E',0,100,undefined],
            [6,'Polizei',6,100,[ext('Zelle',true)]],
            [7,'Feuer F',0,101,[ext('Werkfeuerwehr',true)]],
            [8,'Feuer klein',18,100,[ext('Werkfeuerwehr',true)]]
        ].map(([id,caption,building_type,leitstelle_building_id,extensions])=>({id,caption,building_type,leitstelle_building_id,extensions,level:2,small_building:building_type===18}))
    ];
    const bm={0:{caption:'Feuerwache',extensions:[{caption:'Werkfeuerwehr'},{caption:'Werkfeuerwehr'},{caption:'Wasserrettung'},{caption:'Flughafen'}]},
        18:{caption:'Feuerwache (Kleinwache)',extensions:[{caption:'Werkfeuerwehr'}]},
        6:{caption:'Polizeiwache',extensions:[{caption:'Zelle'}]},7:{caption:'Leitstelle'}};
    const vm={1:{caption:'LF',possibleBuildings:[0,18,6],credits:5000}};
    const carts=['0','18','6'].map(category=>({id:category,name:'Standard',category,items:{1:1}}));
    const previous=globalThis.GM_getValue;
    globalThis.GM_getValue=()=>({carts,active:{0:'0',18:'18',6:'6'}});
    t.after(()=>{if(previous===undefined)delete globalThis.GM_getValue;else globalThis.GM_getValue=previous;});
    const state={data:compile(buildings,[],bm,vm),search:'',page:0};
    let html='', visible=[];
    const handlers=new Map(),root={querySelector:id=>({addEventListener:(event,fn)=>handlers.set(id+':'+event,fn)}),querySelectorAll:()=>[]};
    const view=createPurchaseViews({state,actionManager:{isBlocked:()=>false},pageRows:rows=>{visible=rows.map(r=>r.id).sort();return {items:rows,pageCtl:''};},render:()=>{html=view.purchaseView();view.bindPurchase(root);}});
    function change(id,value){handlers.get('#'+id+':change')({target:{value}});}
    function click(id){handlers.get('#'+id+':click')();}
    function checked(){return [...html.matchAll(/data-cart-select="(\d+)" type="checkbox" checked/g)].map(m=>m[1]).sort();}
    html=view.purchaseView();view.bindPurchase(root);
    assert.deepEqual(visible,['1','2','3','4','5','6','7','8']);
    // Same extension appears in two categories and multiple catalog slots, one option only.
    assert.equal((html.match(/<option value="Werkfeuerwehr"/g)||[]).length,1);
    assert.match(html,/<option value="Zelle"/);
    assert.doesNotMatch(html,/<option value="(?:Wasserrettung|Flughafen)"/);
    assert.doesNotMatch(html,/cart-extension-status/);
    click('cart-all');assert.equal(checked().length,8);
    state.page=3;change('cart-extension','Werkfeuerwehr');
    assert.equal(state.page,0);assert.deepEqual(visible,['1','2','7','8']);assert.deepEqual(checked(),[]);
    click('cart-all');assert.deepEqual(checked(),['1','2','7','8']);
    change('cart-center','100');assert.deepEqual(visible,['1','2','8']);assert.deepEqual(checked(),[]);
    // One finished slot suffices, even if additional slots are possible.
    state.search='Feuer B';html=view.purchaseView();assert.deepEqual(visible,['2']);
    state.search='';change('cart-extension','all');assert.deepEqual(visible,['1','2','3','4','5','6','8']);
    change('cart-extension','Werkfeuerwehr');assert.deepEqual(visible,['1','2','8']);
    change('cart-type','6');assert.deepEqual(visible,['6']);
    assert.doesNotMatch(html,/<option value="Werkfeuerwehr"/);assert.match(html,/<option value="Zelle"/);
    change('cart-extension','Zelle');assert.deepEqual(visible,['6']);
    change('cart-status','fulfilled');assert.deepEqual(visible,[]);
    change('cart-status','all');assert.deepEqual(visible,['6']);
    // Refresh clears potentially stale extension selections.
    state.data=compile(buildings,[],bm,vm);html=view.purchaseView();assert.deepEqual(visible,['1','2','3','4','5','6','7','8']);
});
