import {effectiveBuildingType} from '../../core/building-data.js';
import {esc,fmt,low,sleep} from '../../core/utils.js';
import {ACTION_DELAY_MS} from '../../core/config.js';
import {trailerLiveStation} from '../../core/api.js';
import {centerFilter,filterSelect,BUILDING_TYPE_FILTER_LABEL,STATUS_FILTER_LABEL,filterInteractionLocked} from '../filters.js';
import {table,hrefB} from '../tables.js';
import {tableSorting} from '../sort-definitions.js';
import {creditAmount,canAfford,executeCreditPurchase,categoryOf,expansionCost} from '../../modules/expansion.js';
import {extensionCatalog,extensionInventory,matchesExtensionStatus} from '../../modules/extension-build.js';
import {vehicleCatalog,validateCart,purchaseRow,purchaseReady,missingVehicles,assertPurchaseStation,confirmedVehicle,regularCapacity} from '../../modules/purchase.js';
import {readPurchaseCredits,readPurchaseBuilding,readVehicleMarket,parseVehicleQuote,vehicleOfferDiagnostic,requestVehiclePurchase,readLevelQuote,requestLevelPurchase} from '../../core/purchase-api.js';

const KEY='vehicle_carts_v1';
export function createPurchaseViews({state,dataStore,actionManager,pageRows,render}){
    const saved=GM_getValue(KEY,{})||{};
    let carts=Array.isArray(saved.carts)?saved.carts.filter(c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&typeof c.category==='string'&&c.items&&typeof c.items==='object'):[];
    let active=Object.assign(Object.create(null),saved.active||{});
    let mode='buy',center='all',type='all',status='all',editCategory='',editId='',draft={},name='',reserve=0,balance=null,expand=false,busy=false,message='',snapshot=null;
    let purchaseSummary='', categorySnapshot=null, categoryCache=[], extensionKind='all', extensionStatus='all';
    const extensionCatalogCache=new Map();
    const selected=new Set();
    const disabled=()=>busy||actionManager.isBlocked();
    const filterLocked=()=>filterInteractionLocked(state,actionManager,busy);
    const lock=()=>disabled()?'disabled':'';
    const save=()=>GM_setValue(KEY,{carts,active:{...active}});
    const clear=()=>{selected.clear();state.page=0;message='';};
    function data(){
        if(snapshot!==state.data){snapshot=state.data;clear();balance=null;center='all';type='all';extensionKind='all';extensionStatus='all';}
        return snapshot;
    }
    function categories(d){
        if(categorySnapshot===d)return categoryCache;
        const ids=[...new Set(d.stations.map(effectiveBuildingType))];
        categoryCache=ids.filter(id=>vehicleCatalog(d.vehicleMeta,id).length).map(id=>[id,d.buildingMeta?.[id]?.caption??'Gebäudetyp '+id]).sort((a,b)=>a[1].localeCompare(b[1],'de'));
        extensionCatalogCache.clear();
        for(const [id] of categoryCache)extensionCatalogCache.set(id,extensionCatalog(d.buildingMeta,id));
        categorySnapshot=d;return categoryCache;
    }
    function extensionOptions(d){
        categories(d);
        const entries=type==='all'?[...extensionCatalogCache.values()].flat():extensionCatalogCache.get(type)??[];
        return [...new Set(entries.map(e=>e.name))].sort((a,b)=>a.localeCompare(b,'de')).map(name=>[name,name]);
    }
    function matchesExtension(s,d){
        if(extensionKind==='all'&&extensionStatus==='all')return true;
        const catalog=extensionCatalogCache.get(effectiveBuildingType(s))??[];
        const entries=extensionKind==='all'?catalog:catalog.filter(e=>e.name===extensionKind);
        if(!entries.length)return false;
        if(extensionStatus==='all')return true;
        const inventory=extensionInventory(d.rawExtensionsByBuilding?.get(s.id));
        return entries.some(e=>matchesExtensionStatus(e,inventory,extensionStatus));
    }
    function cartFor(id,d){
        return carts.find(c=>c.id===active[id]&&c.category===id&&validateCart(c,d.vehicleMeta))??null;
    }
    function rows(d){
        const cat=new Set(categories(d).map(x=>x[0])), cartCache=new Map();
        const lookup=id=>{if(!cartCache.has(id))cartCache.set(id,cartFor(id,d));return cartCache.get(id);};
        const query=low(state.search);
        return d.stations.filter(s=>cat.has(effectiveBuildingType(s))&&(center==='all'||s.center===center)&&(type==='all'||effectiveBuildingType(s)===type)&&(!query||low(s.name).includes(query))&&matchesExtension(s,d))
            .map(s=>purchaseRow(s,lookup(effectiveBuildingType(s)),d,expand))
            .filter(r=>status==='all'||(status==='ignored'?r.status==='Ignoriert':status==='fulfilled'?r.status==='Soll erfüllt':status==='missing'?r.missingCount>0:false));
    }
    function select(id,label,value,options){return filterSelect(id,label,value,options,disabled());}
    function button(id,label,extra=false){return '<button id="'+id+'" '+(id==='cart-buy'?'class="lssstat-bulk-action" ':'')+(disabled()||extra?'disabled':'')+'>'+label+'</button>';}
    function purchaseView(){
        const d=data(),cats=categories(d);
        const nav='<div class="toolbar">'+[['edit','Warenkorbverwaltung'],['assign','Warenkorbzuweisung'],['buy','Fahrzeugkauf']].map(([key,label])=>'<button data-cart-mode="'+key+'" class="'+(mode===key?'primary':'')+'" '+lock()+'>'+label+'</button>').join('')+'</div>';
        const notice=message?'<div class="notice">'+esc(message)+'</div>':'';
        if(mode==='edit'){
            const catalog=vehicleCatalog(d.vehicleMeta,editCategory);
            return nav+notice+'<div class="toolbar">'+select('cart-edit','Warenkorb',editId,[['','Neuer Warenkorb'],...carts.map(c=>[c.id,c.name+' · '+(d.buildingMeta[c.category]?.caption??c.category)])])+select('cart-category',BUILDING_TYPE_FILTER_LABEL,editCategory,[['','Bitte auswählen'],...cats])+'<label>Name: <input id="cart-name" value="'+esc(name)+'" '+lock()+'></label></div>'+
                '<p>Soll-Anzahl je Fahrzeugtyp (0 = nicht im Warenkorb). Nur zur Kategorie passende Credit-Fahrzeuge werden angezeigt.</p>'+
                table([['Fahrzeugtyp'],['Credits',true],['Soll',true]],catalog.map(v=>'<tr><td>'+esc(v.name)+'</td><td class="num">'+fmt(v.cost)+'</td><td><input data-cart-count="'+v.id+'" type="number" min="0" max="100" step="1" value="'+(draft[v.id]??0)+'" '+lock()+'></td></tr>').join(''))+
                '<div class="toolbar">'+button('cart-save','Warenkorb speichern',!editCategory)+button('cart-delete','Warenkorb löschen',!editId)+'</div>';
        }
        if(mode==='assign')return nav+notice+'<p>Maximal ein aktiver Warenkorb je Gebäudetyp. Ohne Zuordnung wird nichts gekauft.</p>'+table([['Gebäudetyp'],['Warenkorb']],cats.map(([id,label])=>'<tr><td>'+esc(label)+'</td><td>'+select('cart-assign-'+id,'Warenkorb',cartFor(id,d)?.id??'',[['','Kein Warenkorb'],...carts.filter(c=>c.category===id&&validateCart(c,d.vehicleMeta)).map(c=>[c.id,c.name])])+'</td></tr>').join(''));
        const sorting=tableSorting(state,'purchase'),all=sorting.rows(rows(d)),chosen=all.filter(r=>selected.has(r.id)&&purchaseReady(r)),total=chosen.reduce((n,r)=>n+r.total,0);
        const {items,pageCtl}=pageRows(all);
        return nav+notice+'<div class="toolbar">'+centerFilter('cart-center',center,d.centers,filterLocked())+filterSelect('cart-type',BUILDING_TYPE_FILTER_LABEL,type,[['all','Alle Gebäudetypen'],...cats],filterLocked())+filterSelect('cart-extension','Erweiterungstyp',extensionKind,[['all','Alle'],...extensionOptions(d)],filterLocked())+filterSelect('cart-extension-status','Erweiterungsstatus',extensionStatus,[['all','Alle'],['missing','Nicht gebaut'],['pending','Im Bau'],['built','Fertiggestellt']],filterLocked())+filterSelect('cart-status',STATUS_FILTER_LABEL,status,[['all','Alle anzeigen'],['fulfilled','Soll erfüllt'],['missing','Soll abweichend'],['ignored','Ignorieren']],filterLocked())+'<label class="lssstat-inline-check" for="cart-expand"><input id="cart-expand" type="checkbox" '+(expand?'checked':'')+' '+lock()+'> Fehlende reguläre Ausbaustufen nachkaufen</label></div>'+
            '<div class="toolbar">'+button('cart-balance','Creditbestand abrufen')+' Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> <label>Creditreserve: <input id="cart-reserve" type="number" min="0" step="1" value="'+reserve+'" '+lock()+'></label>'+button('cart-buy','Kaufplan bestätigen',!chosen.length||!Number.isSafeInteger(total))+(purchaseSummary?'<span class="lssstat-purchase-summary" role="status">'+esc(purchaseSummary)+'</span>':'')+'</div>'+
            '<div class="toolbar">'+button('cart-all','Alle gefilterten bearbeitbaren Wachen auswählen')+button('cart-none','Auswahl aufheben')+'<span class="lssstat-plan-summary">'+fmt(chosen.length)+' Wachen · '+fmt(chosen.reduce((n,r)=>n+r.missingCount,0))+' fehlende Fahrzeuge · bis zu '+fmt(total)+' Credits (davon '+fmt(chosen.reduce((n,r)=>n+(r.extra||0),0))+' Ausbau)</span></div>'+
            table([[''],['Wache'],['Leitstellenbereich'],['Gebäudetyp'],['Warenkorb'],['Fehlend',true],['Freie Plätze',true],['Credits',true],['Status']],items.map(r=>'<tr><td><input data-cart-select="'+esc(r.id)+'" type="checkbox" '+(selected.has(r.id)&&purchaseReady(r)?'checked':'')+' '+(disabled()||!purchaseReady(r)?'disabled':'')+'></td><td>'+hrefB(r)+'</td><td>'+esc(r.centerName)+'</td><td>'+esc(r.categoryName)+'</td><td>'+esc(r.cart?.name??'—')+'</td><td class="num">'+r.missingCount+(r.items.length?'<details><summary>Details</summary>'+r.items.map(x=>'<div>'+esc(x.name)+': '+x.have+' / '+x.target+'</div>').join('')+'</details>':'')+'</td><td class="num">'+esc(r.free??'Live-Prüfung')+'</td><td class="num">'+(r.total===null?'—':fmt(r.total))+'</td><td>'+esc(r.status)+'</td></tr>').join(''),[],'',sorting)+pageCtl;
    }
    function chosen(){return tableSorting(state,'purchase').rows(rows(data())).filter(r=>selected.has(r.id)&&purchaseReady(r));}
    async function readBalance(){
        if(disabled())return;busy=true;render();
        try{balance=await readPurchaseCredits();message='Creditbestand abgerufen.';}catch(e){balance=null;message=e.message;}finally{busy=false;render();}
    }
    async function buy(){
        if(disabled())return;
        const list=chosen().map(r=>({...r,cart:{...r.cart,items:{...r.cart.items}},items:r.items.map(x=>({...x}))}));
        const total=list.reduce((n,r)=>n+r.total,0),fixedReserve=reserve;
        if(!list.length||!Number.isSafeInteger(total))return;
        busy=true;render();
        try{
            balance=await readPurchaseCredits();
            if(!canAfford(balance,total,fixedReserve)){message='Nicht genügend Credits für den gesamten Kaufplan.';return;}
            if(!window.confirm(list.length+' Wachen, maximal '+fmt(total)+' Credits. Enthält ggf. '+fmt(list.reduce((n,r)=>n+(r.extra||0),0))+' Credits für reguläre Ausbauten. Ausbauten können auch dann bestehen bleiben, wenn ein Fahrzeug später nicht kaufbar ist. Fortfahren?'))return;
            const budget={remaining:balance};
            let bought=0,expanded=0,spent=0;
            message='';
            const updateSummary=()=>{purchaseSummary=fmt(bought)+' Fahrzeuge · '+fmt(expanded)+' Ausbauten · '+fmt(spent)+' Credits';if(state.batchProgress?.label==='Fahrzeugbeschaffung'&&state.writing){state.batchProgress.unit='Wachen';state.batchProgress.detail=purchaseSummary;}};
            updateSummary();
            const result=await actionManager.runBatch({items:list,label:'Fahrzeugbeschaffung',onStart:()=>{state.batchProgress.unit='Wachen';state.batchProgress.detail=purchaseSummary;},execute:async(r,stopped)=>{
                let changed=false;
                const d=data();
                const liveRaw=await readPurchaseBuilding(r.id);assertPurchaseStation(liveRaw,r);
                let live=await trailerLiveStation(r.id);
                // Bei veraltetem Bestand keine unbestätigten Statistikänderungen oder Mehrkäufe.
                const local=d.vehiclesByBuilding.get(r.id)||[];
                if(local.length!==live.length||local.some(v=>!live.some(x=>String(x.id)===v.id&&String(x.vehicle_type)===v.typeId)))throw Error(r.name+': Bestand geändert – bitte Daten neu laden.');
                if(stopped())return null;
                if(r.target!==null){
                    const st=d.byBuilding.get(r.id),cat=categoryOf(st,d.buildingMeta);
                    if(!Array.isArray(liveRaw.extensions)||liveRaw.extensions.length!==0||liveRaw.level!==st.level||regularCapacity(st,d.buildingMeta,live)!==r.free)throw Error('Stellplatzsituation geändert – Ausbau gesperrt');
                    const cost=expansionCost(cat,liveRaw.level,r.target),quote=await readLevelQuote(r.id,r.target);
                    if(cost!==r.extra||quote.cost!==cost)throw Error('Ausbaupreis geändert');
                    const out=await executeCreditPurchase({cost,reserve:fixedReserve,budget,readCredits:readPurchaseCredits,stopped,purchase:()=>requestLevelPurchase(quote,r.id,r.target),verify:async()=>{const raw=await readPurchaseBuilding(r.id);assertPurchaseStation(raw,r);if(raw.level!==r.target)return false;dataStore.updateBuildingLevel(r.id,raw.level);return true;}});
                    if(out.status==='aborted')return null;
                    if(out.status==='insufficient'){state.stopWrite=true;return {changed:false,message:'STOPP: Nicht genügend Credits'};}
                    changed=true;expanded++;spent+=cost;balance=out.remaining;state.writeLog.push(r.name+': Ausbau bestätigt · '+fmt(cost)+' Credits');updateSummary();render();await sleep(ACTION_DELAY_MS);
                }
                for(const planned of r.items){
                    for(let n=0;n<planned.missing;n++){
                        if(stopped())break;
                        const raw=await readPurchaseBuilding(r.id);assertPurchaseStation(raw,r);
                        const current=await trailerLiveStation(r.id);
                        const localNow=d.vehiclesByBuilding.get(r.id)||[];
                        if(current.length!==localNow.length||localNow.some(v=>!current.some(x=>String(x.id)===v.id&&String(x.vehicle_type)===v.typeId)))throw Error('Wachenbestand geändert – neu laden');
                        const item=missingVehicles(r.cart,current,d.vehicleMeta).find(x=>x.id===planned.id);
                        if(!item||item.missing===0)break;
                        const market=await readVehicleMarket(r.id),quote=parseVehicleQuote(market,r.id,item.id,location.origin);
                        if(!quote){state.writeLog.push(r.name+': '+item.name+' nicht kaufbar – '+vehicleOfferDiagnostic(market,r.id,item.id,location.origin));break;}
                        if(quote.cost!==planned.cost)throw Error('Fahrzeugpreis geändert: '+item.name);
                        const out=await executeCreditPurchase({cost:quote.cost,reserve:fixedReserve,budget,readCredits:readPurchaseCredits,stopped,purchase:()=>requestVehiclePurchase(quote,r.id,item.id),verify:async()=>{const after=await trailerLiveStation(r.id),fresh=confirmedVehicle(current,after,r.id,item.id);if(!fresh)return false;dataStore.addPurchasedVehicle(fresh);return true;}});
                        if(out.status==='aborted')break;
                        if(out.status==='insufficient'){state.stopWrite=true;state.writeLog.push('STOPP: Nicht genügend Credits');break;}
                        changed=true;bought++;spent+=quote.cost;balance=out.remaining;
                        state.writeLog.push(r.name+': '+item.name+' gekauft · '+fmt(quote.cost)+' Credits');updateSummary();render();await sleep(ACTION_DELAY_MS);
                    }
                    if(stopped())break;
                }
                selected.delete(r.id);
                return {changed,message:r.name+': Bearbeitung '+(stopped()?'gestoppt':'beendet')};
            }});
            updateSummary();
            purchaseSummary=(result?.failed?'Fehler – ':result?.aborted?'Gestoppt – ':'Beendet – ')+purchaseSummary;
            message=result?.failed?'Kauf gestoppt. Zustand prüfen und Daten neu laden.':'';
            if(!result||result.failed)balance=null;
        }catch(e){balance=null;message='FEHLER: '+e.message;}finally{busy=false;render();}
    }
    function bindPurchase(root){
        const on=(id,fn)=>root.querySelector('#'+id)?.addEventListener('change',e=>{if(!disabled())fn(e.target);});
        const onFilter=(id,fn)=>root.querySelector('#'+id)?.addEventListener('change',e=>{if(!filterLocked())fn(e.target);});
        const click=(id,fn)=>root.querySelector('#'+id)?.addEventListener('click',()=>{if(!disabled())fn();});
        root.querySelectorAll('[data-cart-mode]').forEach(el=>el.onclick=()=>{if(disabled())return;mode=el.dataset.cartMode;clear();render();});
        on('cart-edit',el=>{const c=carts.find(c=>c.id===el.value);editId=c?.id??'';editCategory=c?.category??'';name=c?.name??'';draft={...c?.items};render();});
        on('cart-category',el=>{if(editCategory!==el.value){editCategory=el.value;editId='';draft={};}render();});
        const input=root.querySelector('#cart-name');if(input)input.oninput=()=>{name=input.value;};
        root.querySelectorAll('[data-cart-count]').forEach(el=>el.oninput=()=>{if(disabled())return;const value=Number(el.value);if(value===0)delete draft[el.dataset.cartCount];else draft[el.dataset.cartCount]=value;});
        click('cart-save',()=>{const c={id:editId||crypto.randomUUID(),category:editCategory,name:name.trim(),items:{...draft}};if(!validateCart(c,data().vehicleMeta)){message='Ungültiger Warenkorb – Name und Soll-Anzahlen prüfen.';render();return;}carts=[...carts.filter(x=>x.id!==c.id),c];editId=c.id;save();message='Warenkorb gespeichert.';render();});
        click('cart-delete',()=>{if(!window.confirm('Warenkorb löschen?'))return;carts=carts.filter(c=>c.id!==editId);for(const id of Object.keys(active))if(active[id]===editId)delete active[id];editId='';draft={};name='';save();render();});
        for(const [id] of categories(data()))on('cart-assign-'+id,el=>{if(el.value&&carts.some(c=>c.id===el.value&&c.category===id))active[id]=el.value;else delete active[id];save();clear();render();});
        onFilter('cart-center',el=>{center=el.value;clear();render();});
        onFilter('cart-type',el=>{type=el.value;extensionKind='all';extensionStatus='all';clear();render();});
        onFilter('cart-extension',el=>{extensionKind=el.value;extensionStatus=extensionKind==='all'?'all':'built';clear();render();});
        onFilter('cart-extension-status',el=>{extensionStatus=el.value;clear();render();});
        onFilter('cart-status',el=>{status=el.value;clear();render();});
        on('cart-expand',el=>{expand=el.checked;clear();render();});
        on('cart-reserve',el=>{try{reserve=creditAmount(el.value);}catch{message='Ungültige Creditreserve.';}render();});
        root.querySelectorAll('[data-cart-select]').forEach(el=>el.onchange=()=>{if(disabled())return;if(el.checked)selected.add(el.dataset.cartSelect);else selected.delete(el.dataset.cartSelect);render();});
        click('cart-all',()=>{for(const r of rows(data()))if(purchaseReady(r))selected.add(r.id);render();});
        click('cart-none',()=>{selected.clear();render();});
        click('cart-balance',readBalance);click('cart-buy',buy);
    }
    return {purchaseView,bindPurchase};
}
