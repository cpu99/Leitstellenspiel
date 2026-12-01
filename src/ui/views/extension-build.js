import { effectiveBuildingType } from '../../core/building-data.js';
import { fmt, esc } from '../../core/utils.js';
import { centerFilter, filterSelect, createSearchFilter } from '../filters.js';
import { hrefB, table } from '../tables.js';
import { extensionCatalog, extensionInventory, extensionStatus, matchesExtensionStatus, mergeExtensionCart } from '../../modules/extension-build.js';
import { readPurchaseCredits } from '../../core/purchase-api.js';
import { canAfford, creditAmount } from '../../modules/expansion.js';

// First development step: plan and read credit balance only. No purchase routes.
export function createExtensionBuildViews({state,actionManager,pageRows,render}) {
    let category='',center='all',kind='all',status='all',cart=[],cartPage=0;
    let selected=new Set(), targets=new Map(), currentData=null, message='', rejected=[];
    let balance=null,reserve=0,reading=false;
    const locked=()=>state.loading||state.writing||state.writeNeedsRefresh||state.pending||actionManager.singleBusy||reading;
    const search=createSearchFilter(state);
    const disabled=()=>locked()?' disabled':'';
    const button=(id,label,off=false)=>'<button id="'+id+'" '+(locked()||off?'disabled':'')+'>'+esc(label)+'</button>';
    function sync(){
        if(currentData===state.data)return;
        if(currentData&&cart.length)message='Daten aktualisiert – der bisherige Warenkorb wurde aus Sicherheitsgründen geleert.';
        currentData=state.data;selected.clear();targets.clear();cart=[];cartPage=0;rejected=[];balance=null;
    }
    function availableCategories(d){
        return [...new Set(d.stations.map(effectiveBuildingType))].filter(id=>extensionCatalog(d.buildingMeta,id).length)
            .map(id=>[id,d.buildingMeta[id].caption??id]).sort((a,b)=>a[1].localeCompare(b[1],'de'));
    }
    const catalog=()=>extensionCatalog(state.data.buildingMeta,category);
    function filtered(){
        const d=state.data,c=catalog(),entries=kind==='all'?c:c.filter(e=>e.name===kind);
        if(!category)return [];
        return search(d.stations).filter(s=>effectiveBuildingType(s)===category&&(center==='all'||s.center===center))
            .map(s=>({s,inventory:extensionInventory(d.rawExtensionsByBuilding?.get(s.id))}))
            .filter(r=>status==='all'||entries.some(e=>matchesExtensionStatus(e,r.inventory,status)))
            .sort((a,b)=>a.s.name.localeCompare(b.s.name,'de',{numeric:true}));
    }
    function cleanSelection(rows){
        const valid=new Set(rows.filter(r=>r.inventory!==null).map(r=>r.s.id));
        selected=new Set([...selected].filter(id=>valid.has(id)));
        return valid;
    }
    function extensionBuildView(){
        sync();
        const d=state.data,categories=availableCategories(d);
        if(category&&!categories.some(([id])=>id===category)){category='';kind='all';selected.clear();targets.clear();}
        const c=catalog(),rows=filtered(),valid=cleanSelection(rows),{items,pageCtl}=pageRows(rows);
        const focus=kind==='all'?c:c.filter(e=>e.name===kind);
        const total=cart.reduce((n,x)=>n+x.cost,0),count=cart.reduce((n,x)=>n+x.missing,0);
        const groupMap=new Map();
        for(const x of cart){
            const key=JSON.stringify([x.category,x.name]),g=groupMap.get(key)??{key,name:x.name,category:x.category,count:0,cost:0,stations:0};
            g.count+=x.missing;g.cost+=x.cost;g.stations++;groupMap.set(key,g);
        }
        const groups=[...groupMap.values()];
        const pages=Math.max(1,Math.ceil(cart.length/100));
        cartPage=Math.max(0,Math.min(cartPage,pages-1));
        const checked=valid.size>0&&[...valid].every(id=>selected.has(id));
        const opts=category?c.map(e=>[e.name,e.name]):[];
        return '<div class="notice">Entwicklungsstand: Planung und Creditprüfung. Es werden noch keine Erweiterungen gekauft. Preise sind Katalogschätzungen; Bauvoraussetzungen und tatsächliche Kaufangebote werden später live geprüft.</div>'+
            '<div class="toolbar">'+centerFilter('extbuild-center',center,d.centers,!!locked())+
            filterSelect('extbuild-category','Wachenkategorie',category,[['','Bitte auswählen'],...categories],!!locked())+
            filterSelect('extbuild-kind','Erweiterungstyp',kind,[['all','Alle'],...opts],!!locked())+
            filterSelect('extbuild-status','Erweiterungsstatus',status,[['all','Alle'],['missing','Nicht gebaut'],['pending','Im Bau'],['built','Fertiggestellt']],!!locked())+'</div>'+
            (message?'<div class="notice">'+esc(message)+'</div>':'')+
            '<h3>Wachen auswählen</h3>'+
            '<div class="toolbar"><label><input id="extbuild-all" type="checkbox" '+(checked?'checked ':'')+(locked()||!valid.size?'disabled':'')+'> Alle gefilterten Wachen auswählen</label> <b>'+fmt(selected.size)+' / '+fmt(rows.length)+' ausgewählt</b></div>'+
            table([[''],['Wache'],['Leitstellenbereich'],['Erweiterungsbestand']],items.map(({s,inventory})=>{
                const text=inventory===null?'Daten unklar':focus.map(e=>{
                    const n=extensionStatus(e,inventory);
                    return esc(e.name)+': '+fmt(n.built)+' fertig / '+fmt(n.pending)+' im Bau / '+fmt(n.missing)+' fehlend';
                }).join('<br>');
                return '<tr><td><input data-extbuild-station="'+esc(s.id)+'" type="checkbox" '+(selected.has(s.id)?'checked ':'')+(locked()||inventory===null?'disabled':'')+'></td><td>'+hrefB(s)+'</td><td>'+esc(d.centerById.get(s.center)?.name??s.center)+'</td><td><details><summary>'+ (inventory===null?'Daten unklar':fmt(s.extBought)+' vorhanden')+'</summary>'+text+'</details></td></tr>';
            }).join(''))+pageCtl+
            '<h3>Erweiterungen auswählen</h3>'+
            (!category?'<p>Bitte zuerst eine Wachenkategorie auswählen.</p>':
            table([['Erweiterung'],['Credits je Auftrag',true],['Zielbestand']],c.map(e=>{
                const price=e.costMax===null?'Unbekannt':e.costMin===e.costMax?fmt(e.costMax):fmt(e.costMin)+' – '+fmt(e.costMax);
                const value=targets.get(e.name)??0,off=locked()||e.costMax===null?'disabled':'';
                const control=e.limit===1?'<input data-extbuild-target="'+esc(e.name)+'" type="checkbox" '+(value?'checked ':'')+off+'>':
                    '<select data-extbuild-target="'+esc(e.name)+'" '+off+'>'+Array.from({length:e.limit+1},(_,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+i+'</option>').join('')+'</select>';
                return '<tr><td>'+esc(e.name)+(e.requiresLiveCheck?' <span class="muted">(Voraussetzungen)</span>':'')+'</td><td class="num">'+price+'</td><td>'+control+'</td></tr>';
            }).join('')))+
            button('extbuild-add','Zum Warenkorb hinzufügen',!selected.size||![...targets.values()].some(n=>n>0))+
            (rejected.length?'<details><summary>'+fmt(rejected.length)+' Wachen nicht hinzugefügt</summary>'+rejected.slice(0,100).map(x=>'<div>'+esc(d.byBuilding.get(x.buildingId)?.name??x.buildingId)+': '+esc(x.reason)+'</div>').join('')+(rejected.length>100?'<div>Weitere '+fmt(rejected.length-100)+' Konflikte</div>':'')+'</details>':'')+
            '<h3>Warenkorb ('+fmt(count)+' Bauaufträge)</h3>'+
            '<div class="toolbar">'+button('extbuild-clear','Warenkorb leeren',!cart.length)+'</div>'+
            table([['Wachenkategorie'],['Erweiterung'],['Wachen',true],['Aufträge',true],['Bis zu Credits',true],['Aktion']],groups.map(g=>'<tr><td>'+esc(d.buildingMeta[g.category]?.caption??g.category)+'</td><td>'+esc(g.name)+'</td><td class="num">'+fmt(g.stations)+'</td><td class="num">'+fmt(g.count)+'</td><td class="num">'+fmt(g.cost)+'</td><td><button data-extbuild-remove-group="'+esc(g.key)+'" '+disabled()+'>Entfernen</button></td></tr>').join(''))+
            (cart.length?'<details><summary>Einzelaufträge ('+fmt(cart.length)+')</summary>'+
            table([['Wache'],['Erweiterung'],['Soll',true],['Fehlend',true],['Aktion']],cart.slice(cartPage*100,(cartPage+1)*100).map((x,i)=>'<tr><td>'+hrefB({id:x.buildingId,name:x.buildingName})+'</td><td>'+esc(x.name)+'</td><td class="num">'+fmt(x.target)+'</td><td class="num">'+fmt(x.missing)+'</td><td><button data-extbuild-remove="'+(cartPage*100+i)+'" '+disabled()+'>Entfernen</button></td></tr>').join(''))+
            '<div class="toolbar">'+button('extbuild-prev','Zurück',cartPage===0)+' Seite '+(cartPage+1)+' / '+pages+' '+button('extbuild-next','Weiter',cartPage+1>=pages)+'</div></details>':'')+
            '<div class="notice">Geschätzte Gesamtkosten: <b>bis zu '+fmt(total)+' Credits</b></div>'+
            '<div class="toolbar">'+button('extbuild-balance','Creditbestand abrufen')+' Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> <label>Creditreserve: <input id="extbuild-reserve" type="number" min="0" step="1" value="'+reserve+'" '+disabled()+'></label></div>'+
            (balance!==null?'<div class="notice">'+(canAfford(balance,total,reserve)?'Creditbestand reicht für den geschätzten Warenkorb.':'Nicht genügend Credits einschließlich Reserve.')+'</div>':'')+
            '<p class="muted">Bauaufträge starten: noch nicht freigegeben.</p>';
    }
    function bindExtensionBuild(root){
        const on=(id,fn,event='click')=>root.querySelector('#'+id)?.addEventListener(event,e=>{if(!locked())fn(e.target);});
        const reset=()=>{selected.clear();state.page=0;render();};
        on('extbuild-center',el=>{center=el.value;reset();},'change');
        on('extbuild-category',el=>{category=el.value;kind='all';targets.clear();reset();},'change');
        on('extbuild-kind',el=>{kind=el.value;reset();},'change');
        on('extbuild-status',el=>{status=el.value;reset();},'change');
        on('extbuild-all',el=>{selected=el.checked?new Set(filtered().filter(r=>r.inventory!==null).map(r=>r.s.id)):new Set();render();},'change');
        root.querySelectorAll('[data-extbuild-station]').forEach(el=>el.onchange=()=>{if(locked())return;const id=el.dataset.extbuildStation;if(el.checked)selected.add(id);else selected.delete(id);render();});
        root.querySelectorAll('[data-extbuild-target]').forEach(el=>el.onchange=()=>{if(locked())return;targets.set(el.dataset.extbuildTarget,el.type==='checkbox'?Number(el.checked):Number(el.value));render();});
        on('extbuild-add',()=>{
            const rows=filtered();cleanSelection(rows);
            const stations=rows.filter(r=>selected.has(r.s.id)).map(r=>r.s);
            const selections=[...targets].filter(([,n])=>n>0).map(([name,target])=>({name,target}));
            try{
                const r=mergeExtensionCart(cart,stations,selections,state.data.buildingMeta,state.data.rawExtensionsByBuilding);
                cart=r.items;rejected=r.rejected;message=fmt(r.count)+' Bauaufträge im Warenkorb.';cartPage=0;
            }catch(e){message=e.message;}render();
        });
        on('extbuild-clear',()=>{cart=[];rejected=[];cartPage=0;message='Warenkorb geleert.';render();});
        root.querySelectorAll('[data-extbuild-remove-group]').forEach(el=>el.onclick=()=>{if(locked())return;cart=cart.filter(x=>JSON.stringify([x.category,x.name])!==el.dataset.extbuildRemoveGroup);render();});
        root.querySelectorAll('[data-extbuild-remove]').forEach(el=>el.onclick=()=>{if(locked())return;cart=cart.filter((_,i)=>i!==Number(el.dataset.extbuildRemove));render();});
        on('extbuild-prev',()=>{cartPage--;render();});
        on('extbuild-next',()=>{cartPage++;render();});
        on('extbuild-reserve',el=>{try{reserve=creditAmount(el.value);}catch{message='Ungültige Creditreserve.';}render();},'change');
        on('extbuild-balance',async()=>{
            reading=true;render();
            try{balance=await readPurchaseCredits();message='Creditbestand abgerufen.';}
            catch(e){balance=null;message=e.message;}
            finally{reading=false;render();}
        });
    }
    return {extensionBuildView,bindExtensionBuild};
}
