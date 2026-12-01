import { effectiveBuildingType } from '../../core/building-data.js';
import { fmt, esc } from '../../core/utils.js';
import { centerFilter, filterSelect, createSearchFilter, BUILDING_TYPE_FILTER_LABEL, filterInteractionLocked } from '../filters.js';
import { hrefB, table } from '../tables.js';
import { extensionCatalog, extensionInventory, extensionStatus, matchesExtensionStatus, mergeExtensionCart } from '../../modules/extension-build.js';
import { readPurchaseCredits } from '../../core/purchase-api.js';
import { canAfford, creditAmount } from '../../modules/expansion.js';
import { checkExtensionLine, readExtensionPage, readExtensionStation, requestExtensionPurchase } from '../../core/extension-build-api.js';
import { executeExtensionLine } from '../../modules/extension-purchase.js';
import { sleep } from '../../core/utils.js';
import { ACTION_DELAY_MS } from '../../core/config.js';

// Extension cart: live credit-only purchases after explicit confirmation.
export function createExtensionBuildViews({state,dataStore,actionManager,pageRows,render}) {
    let category='',center='all',kind='all',status='all',cart=[],cartPage=0;
    let selected=new Set(), targets=new Map(), currentData=null, message='', rejected=[];
    let balance=null,reserve=0,reading=false,preview=null,purchaseSummary='';
    const sections={cart:true,extensions:true};
    const section=(key,title)=>'<details class="extbuild-section" data-extbuild-section="'+key+'" '+(sections[key]?'open':'')+'><summary>'+esc(title)+'</summary>';
    const invalidate=()=>{preview=null;};
    const locked=()=>state.loading||state.writing||state.writeNeedsRefresh||state.pending||actionManager.singleBusy||reading||actionManager.isBlocked?.();
    const search=createSearchFilter(state);
    const disabled=()=>locked()?' disabled':'';
    const filterLocked=()=>filterInteractionLocked(state,actionManager,reading);
    const button=(id,label,off=false)=>'<button id="'+id+'" '+(id==='extbuild-buy'?'class="lssstat-bulk-action" ':'')+(locked()||off?'disabled':'')+'>'+esc(label)+'</button>';
    function sync(){
        if(currentData===state.data)return;
        if(currentData&&cart.length)message='Daten aktualisiert – der bisherige Warenkorb wurde aus Sicherheitsgründen geleert.';
        currentData=state.data;selected.clear();targets.clear();cart=[];cartPage=0;rejected=[];balance=null;purchaseSummary='';invalidate();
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
        const opts=category?c.map(e=>[e.name,e.name]):[];
        return '<div class="notice">Entwicklungsstand: Credit-Bauaufträge mit automatischer Live-Prüfung. Nur bestätigte Käufe werden übernommen. Nicht verfügbare Angebote werden übersprungen; bei unklarem Kaufzustand wird gestoppt.</div>'+
            '<div class="toolbar">'+centerFilter('extbuild-center',center,d.centers,filterLocked())+
            filterSelect('extbuild-category',BUILDING_TYPE_FILTER_LABEL,category,[['','Bitte auswählen'],...categories],filterLocked())+
            filterSelect('extbuild-kind','Erweiterungstyp',kind,[['all','Alle'],...opts],filterLocked())+
            filterSelect('extbuild-status','Erweiterungsstatus',status,[['all','Alle'],['missing','Nicht gebaut'],['pending','Im Bau'],['built','Fertiggestellt']],filterLocked())+'</div>'+
            (message?'<div class="notice">'+esc(message)+'</div>':'')+
            '<div class="toolbar lssstat-extension-purchase-bar">'+button('extbuild-balance','Creditbestand abrufen')+' Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> <label>Creditreserve: <input id="extbuild-reserve" type="number" min="0" step="1" value="'+reserve+'" '+disabled()+'></label>'+button('extbuild-buy','Bauaufträge starten',!cart.length)+button('extbuild-check','Bauaufträge live prüfen',!cart.length)+(purchaseSummary?' <span class="lssstat-purchase-summary" role="status">'+esc(purchaseSummary)+'</span>':'')+'</div>'+
            (balance!==null?'<div class="notice">'+(canAfford(balance,total,reserve)?'Creditbestand reicht für den geschätzten Warenkorb.':'Nicht genügend Credits einschließlich Reserve.')+'</div>':'')+
            previewView()+
            section('cart','Warenkorb ('+fmt(count)+' Bauaufträge)')+
            '<div class="toolbar">'+button('extbuild-clear','Warenkorb leeren',!cart.length)+'</div>'+
            table([['Gebäudetyp'],['Erweiterung'],['Wachen',true],['Aufträge',true],['Bis zu Credits',true],['Aktion']],groups.map(g=>'<tr><td>'+esc(d.buildingMeta[g.category]?.caption??g.category)+'</td><td>'+esc(g.name)+'</td><td class="num">'+fmt(g.stations)+'</td><td class="num">'+fmt(g.count)+'</td><td class="num">'+fmt(g.cost)+'</td><td><button data-extbuild-remove-group="'+esc(g.key)+'" '+disabled()+'>Entfernen</button></td></tr>').join(''))+
            (cart.length?'<details><summary>Einzelaufträge ('+fmt(cart.length)+')</summary>'+
            table([['Wache'],['Erweiterung'],['Soll',true],['Fehlend',true],['Aktion']],cart.slice(cartPage*100,(cartPage+1)*100).map((x,i)=>'<tr><td>'+hrefB({id:x.buildingId,name:x.buildingName})+'</td><td>'+esc(x.name)+'</td><td class="num">'+fmt(x.target)+'</td><td class="num">'+fmt(x.missing)+'</td><td><button data-extbuild-remove="'+(cartPage*100+i)+'" '+disabled()+'>Entfernen</button></td></tr>').join(''))+
            '<div class="toolbar">'+button('extbuild-prev','Zurück',cartPage===0)+' Seite '+(cartPage+1)+' / '+pages+' '+button('extbuild-next','Weiter',cartPage+1>=pages)+'</div></details>':'')+
            '<div class="notice">Geschätzte Gesamtkosten: <b>bis zu '+fmt(total)+' Credits</b></div></details>'+
            section('extensions','Erweiterungen auswählen')+
            (!category?'<p>Bitte zuerst einen Gebäudetyp auswählen.</p>':
            table([['Erweiterung'],['Credits je Auftrag',true],['Zielbestand']],c.map(e=>{
                const price=e.costMax===null?'Unbekannt':e.costMin===e.costMax?fmt(e.costMax):fmt(e.costMin)+' – '+fmt(e.costMax);
                const value=targets.get(e.name)??0,off=locked()||e.costMax===null?'disabled':'';
                const control=e.limit===1?'<input data-extbuild-target="'+esc(e.name)+'" type="checkbox" '+(value?'checked ':'')+off+'>':
                    '<select data-extbuild-target="'+esc(e.name)+'" '+off+'>'+Array.from({length:e.limit+1},(_,i)=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+i+'</option>').join('')+'</select>';
                return '<tr><td>'+esc(e.name)+(e.requiresLiveCheck?' <span class="muted">(Voraussetzungen)</span>':'')+'</td><td class="num">'+price+'</td><td>'+control+'</td></tr>';
            }).join('')))+
            (rejected.length?'<details><summary>'+fmt(rejected.length)+' Wachen nicht hinzugefügt</summary>'+rejected.slice(0,100).map(x=>'<div>'+esc(d.byBuilding.get(x.buildingId)?.name??x.buildingId)+': '+esc(x.reason)+'</div>').join('')+(rejected.length>100?'<div>Weitere '+fmt(rejected.length-100)+' Konflikte</div>':'')+'</details>':'')+
            '</details><h3>Wachen auswählen</h3>'+
            '<div class="toolbar">'+button('extbuild-all','Alle gefilterten bearbeitbaren Wachen auswählen',!valid.size)+button('extbuild-none','Auswahl aufheben',!selected.size)+button('extbuild-add','Zum Warenkorb hinzufügen',!selected.size||![...targets.values()].some(n=>n>0))+' <b>'+fmt(selected.size)+' / '+fmt(rows.length)+' Wachen ausgewählt</b></div>'+
            table([[''],['Wache'],['Leitstellenbereich'],['Erweiterungsbestand']],items.map(({s,inventory})=>{
                const text=inventory===null?'Daten unklar':focus.map(e=>{
                    const n=extensionStatus(e,inventory);
                    return esc(e.name)+': '+fmt(n.built)+' fertig / '+fmt(n.pending)+' im Bau / '+fmt(n.missing)+' fehlend';
                }).join('<br>');
                return '<tr><td><input data-extbuild-station="'+esc(s.id)+'" type="checkbox" '+(selected.has(s.id)?'checked ':'')+(locked()||inventory===null?'disabled':'')+'></td><td>'+hrefB(s)+'</td><td>'+esc(d.centerById.get(s.center)?.name??s.center)+'</td><td><details><summary>'+ (inventory===null?'Daten unklar':fmt(s.extBought)+' vorhanden')+'</summary>'+text+'</details></td></tr>';
            }).join(''))+pageCtl;
    }
    function previewView(){
        if(!preview)return '';
        const p=preview;
        return '<h3>Live-Prüfung</h3><div class="notice">'+fmt(p.done)+' / '+fmt(p.total)+' Warenkorbpositionen geprüft · '+fmt(p.ready)+' direkt prüfbare Bauaufträge · '+fmt(p.deferred)+' Folgeaufträge (noch zu prüfen) · '+fmt(p.blocked)+' blockiert · '+fmt(p.fulfilled)+' bereits erfüllt · '+fmt(p.cost)+' Credits (inkl. geschätzter Folgeaufträge)'+(p.finished?' · '+(p.aborted?'Abgebrochen':'Fertig'):'')+'</div>'+
            (p.finished&&!p.aborted&&balance!==null?'<div class="notice">'+(canAfford(balance,p.cost,reserve)?'Creditbestand reicht für die erkannten Angebote und geschätzten Folgeaufträge.':'Creditbestand reicht einschließlich Reserve nicht aus.')+'</div>':'')+
            '<details><summary>Prüfdetails ('+fmt(p.rows.length)+')</summary>'+
            table([['Wache'],['Erweiterung'],['Ergebnis'],['Live-Angebote']],p.rows.slice(0,100).map(({line,result})=>'<tr><td>'+hrefB({id:line.buildingId,name:line.buildingName})+'</td><td>'+esc(line.name)+'</td><td>'+esc(result.status==='ready'?'Kaufangebot erkannt':result.reason??'Unklar')+'</td><td>'+
                (result.offers??[]).map(o=>esc('ID '+o.typeId+' · '+fmt(o.cost)+' Credits · '+o.method+(o.counter?' · Gebaut '+o.counter.built+' / '+o.counter.limit:''))).join('<br>')+
                (result.status==='blocked'&&result.diagnostics?.length?'<details><summary>Linkdiagnose</summary>'+result.diagnostics.map(o=>'<div>'+esc('ID '+o.typeId+' · '+o.label+' · '+(o.disabled?'gesperrt':'aktiv')+' · '+o.method+' · Namenszuordnung: '+(o.captionMatch?'ja':'nein')+' · '+(o.source??'')+' · Link: '+(o.href??'')+' · Kontext: '+o.row+(o.priceError?' · '+o.priceError:''))+'</div>').join('')+'</details>':'')+'</td></tr>').join(''))+
            (p.rows.length>100?'<p>Erste 100 Positionen; alle Ergebnisse stehen im globalen Protokoll.</p>':'')+'</details>';
    }
    async function buyCart(){
        if(locked()||!cart.length||!dataStore)return;
        const d=state.data,lines=cart.map(x=>({...x})),fixedReserve=reserve;
        const total=lines.reduce((n,x)=>n+x.cost,0),count=lines.reduce((n,x)=>n+x.missing,0);
        if(!Number.isSafeInteger(total)||total<=0||!Number.isSafeInteger(count)||count<=0)return;
        const stationCount=new Set(lines.map(x=>x.buildingId)).size;
        if(!window.confirm(fmt(count)+' Bauaufträge an '+fmt(stationCount)+' Wachen starten? Maximal '+fmt(total)+' Credits, Reserve '+fmt(fixedReserve)+' Credits. Nur fehlende Erweiterungen werden mit Credits gekauft. Nicht verfügbare Angebote bleiben im Warenkorb. Folgeaufträge werden einzeln neu geprüft. Fortfahren?'))return;
        const budget={remaining:0};
        let initialized=false,bought=0,spent=0;
        function summary(){
            purchaseSummary=fmt(bought)+' / '+fmt(count)+' Bauaufträge bestätigt · '+fmt(spent)+' Credits';
            if(state.batchProgress?.label==='Erweiterungen bauen')state.batchProgress.detail=purchaseSummary;
        }
        function removeConfirmed(line){
            const unit=line.cost/line.missing;
            cart=cart.flatMap(x=>{
                if(x.buildingId!==line.buildingId||x.name!==line.name)return [x];
                return x.missing<=1?[]:[{...x,missing:x.missing-1,cost:(x.missing-1)*unit}];
            });
        }
        const result=await actionManager.runBatch({
            items:lines,label:'Erweiterungen bauen',
            onStart:()=>{invalidate();message='';state.batchProgress.unit='Warenkorbpositionen';summary();},
            execute:async(line,stopped)=>{
                if(!initialized){
                    balance=await readPurchaseCredits();budget.remaining=balance;initialized=true;
                    if(stopped())return null;
                    if(!canAfford(balance,total,fixedReserve)){
                        state.stopWrite=true;
                        return {changed:false,message:'STOPP: Nicht genügend Credits für den gesamten Warenkorb einschließlich Reserve'};
                    }
                }
                if(stopped())return null;
                if(state.data!==d)throw Error('Datenstand geändert – neu laden');
                const station=d.byBuilding.get(line.buildingId);
                if(!station)throw Error('Wache nicht mehr vorhanden');
                const out=await executeExtensionLine({line,station,meta:d.buildingMeta,budget,reserve:fixedReserve,stopped,
                    readStation:readExtensionStation,readPage:readExtensionPage,checkLine:checkExtensionLine,
                    readCredits:readPurchaseCredits,purchase:requestExtensionPurchase,
                    localStock:()=>d.rawExtensionsByBuilding.get(line.buildingId),
                    onConfirmed:({offer,after,fresh,remaining})=>{
                        dataStore.addPurchasedExtension(line.buildingId,fresh,after);
                        bought++;spent+=offer.cost;balance=remaining;removeConfirmed(line);summary();
                        state.writeLog.push(line.buildingName+': '+line.name+' – Bau gestartet und bestätigt · '+fmt(offer.cost)+' Credits');
                        render();
                    },wait:sleep,origin:location.origin});
                if(out.insufficient){balance=out.available;state.stopWrite=true;}
                if(out.fulfilled)cart=cart.filter(x=>x.buildingId!==line.buildingId||x.name!==line.name);
                if(stopped()&&!out.confirmed&&!out.insufficient)return null;
                summary();
                return {changed:out.confirmed>0,message:line.buildingName+': '+line.name+' – '+out.reason};
            },
            onError:(e,line)=>{balance=null;state.writeLog.push('FEHLER '+(line?.buildingName??'Ausführung')+': '+e.message);},
            onFinish:({failed,aborted})=>{
                summary();purchaseSummary=(failed?'Fehler – ':aborted?'Abgebrochen – ':'Fertig – ')+purchaseSummary;
                message=failed?'Kauf gestoppt. Zustand prüfen und Daten neu laden.':aborted?'Kauf gestoppt. Nicht bestätigte Positionen bleiben im Warenkorb.':'Bearbeitung abgeschlossen. Nicht ausführbare Bauaufträge bleiben im Warenkorb.';
                state.writeLog.push(purchaseSummary);
            }
        });
        if(!result){message='Andere Aktion läuft oder Daten müssen aktualisiert werden.';render();}
    }
    async function checkCart(){
        if(locked()||actionManager.isBlocked?.()||!cart.length)return;
        const d=state.data,lines=cart.map(x=>({...x})),fixedReserve=reserve;
        const buildings=new Map();
        for(const line of lines){if(!buildings.has(line.buildingId))buildings.set(line.buildingId,[]);buildings.get(line.buildingId).push(line);}
        if(!window.confirm(fmt(lines.length)+' Warenkorbpositionen an '+fmt(buildings.size)+' Wachen live prüfen? Bis zu '+fmt(buildings.size*2+1)+' Leseanfragen. Keine Käufe.'))return;
        const p=preview={done:0,total:lines.length,ready:0,deferred:0,blocked:0,fulfilled:0,cost:0,rows:[],finished:false,aborted:false};
        state.writing=true;state.stopWrite=false;state.writeLog=[];
        const batch=state.batchProgress={label:'Erweiterungen – Live-Prüfung',total:lines.length,changed:0,skipped:0,errors:0,phase:'running',startedAt:Date.now(),unit:'Positionen'};
        const stop=()=>state.stopWrite||state.data!==d;
        function record(line,result){
            p.rows.push({line,result});p.done++;
            if(result.status==='ready'||result.status==='partial'){p.ready+=result.offers.length;p.deferred+=result.deferred??0;p.cost+=result.cost;batch.changed++;}
            else if(result.status==='fulfilled'){p.fulfilled++;batch.skipped++;}
            else{p.blocked++;batch.skipped++;}
            state.writeLog.push(line.buildingName+': '+line.name+' – '+(result.status==='ready'||result.status==='partial'?result.offers.length+' Kaufangebot(e) · '+(result.deferred?result.deferred+' Folgeauftrag/-aufträge noch zu prüfen · ':'')+fmt(result.cost)+' Credits'+(result.deferred?' (geschätzt)':''):result.reason));
            batch.detail=fmt(p.ready)+' Angebote · '+fmt(p.deferred)+' Folgeaufträge · '+fmt(p.blocked)+' blockiert · '+fmt(p.cost)+' Credits';
        }
        try{
            render();
            balance=await readPurchaseCredits();
            for(const [id,group] of buildings){
                if(stop())break;
                try{
                    const station=d.byBuilding.get(id);
                    if(!station)throw Error('Wache nicht mehr vorhanden');
                    const {raw}=await readExtensionStation(group[0],station,d.buildingMeta);
                    if(stop())break;
                    const doc=await readExtensionPage(id);
                    if(stop())break;
                    for(const line of group){
                        let result;
                        try{result=checkExtensionLine(line,station,d.buildingMeta,raw,doc,location.origin);}
                        catch(e){result={status:'blocked',reason:e.message};}
                        record(line,result);
                    }
                }catch(e){if(stop())break;for(const line of group)record(line,{status:'blocked',reason:e.message});}
                render();await sleep(ACTION_DELAY_MS);
            }
            p.aborted=stop()||p.done<p.total;
            message=p.aborted?'Live-Prüfung abgebrochen.':canAfford(balance,p.cost,fixedReserve)?'Live-Prüfung abgeschlossen. Keine Käufe ausgeführt.':'Live-Prüfung abgeschlossen. Creditbestand reicht nicht.';
        }catch(e){p.aborted=true;balance=null;message='Live-Prüfung: '+e.message;state.writeLog.push(message);batch.errors++;}
        finally{p.finished=true;batch.phase=batch.errors?'error':p.aborted?'aborted':'done';state.writing=false;state.stopWrite=false;render();}
    }
    function bindExtensionBuild(root){
        root.querySelectorAll('[data-extbuild-section]').forEach(el=>{
            const summary=el.firstElementChild;
            summary.addEventListener('click',event=>{
                event.preventDefault();
                sections[el.dataset.extbuildSection]=!el.open;
                el.open=sections[el.dataset.extbuildSection];
            });
        });
        const on=(id,fn,event='click')=>root.querySelector('#'+id)?.addEventListener(event,e=>{if(!locked())fn(e.target);});
        const onFilter=(id,fn)=>root.querySelector('#'+id)?.addEventListener('change',e=>{if(!filterLocked())fn(e.target);});
        const reset=()=>{selected.clear();state.page=0;render();};
        onFilter('extbuild-center',el=>{center=el.value;reset();});
        onFilter('extbuild-category',el=>{category=el.value;kind='all';targets.clear();reset();});
        onFilter('extbuild-kind',el=>{kind=el.value;reset();});
        onFilter('extbuild-status',el=>{status=el.value;reset();});
        on('extbuild-all',()=>{selected=new Set(filtered().filter(r=>r.inventory!==null).map(r=>r.s.id));render();});
        on('extbuild-none',()=>{selected.clear();render();});
        root.querySelectorAll('[data-extbuild-station]').forEach(el=>el.onchange=()=>{if(locked())return;const id=el.dataset.extbuildStation;if(el.checked)selected.add(id);else selected.delete(id);render();});
        root.querySelectorAll('[data-extbuild-target]').forEach(el=>el.onchange=()=>{if(locked())return;targets.set(el.dataset.extbuildTarget,el.type==='checkbox'?Number(el.checked):Number(el.value));render();});
        on('extbuild-add',()=>{
            const rows=filtered();cleanSelection(rows);
            const stations=rows.filter(r=>selected.has(r.s.id)).map(r=>r.s);
            const selections=[...targets].filter(([,n])=>n>0).map(([name,target])=>({name,target}));
            try{
                const r=mergeExtensionCart(cart,stations,selections,state.data.buildingMeta,state.data.rawExtensionsByBuilding);
                cart=r.items;invalidate();rejected=r.rejected;message=fmt(r.count)+' Bauaufträge im Warenkorb.';cartPage=0;
            }catch(e){message=e.message;}render();
        });
        on('extbuild-clear',()=>{cart=[];invalidate();rejected=[];cartPage=0;message='Warenkorb geleert.';render();});
        root.querySelectorAll('[data-extbuild-remove-group]').forEach(el=>el.onclick=()=>{if(locked())return;cart=cart.filter(x=>JSON.stringify([x.category,x.name])!==el.dataset.extbuildRemoveGroup);invalidate();render();});
        root.querySelectorAll('[data-extbuild-remove]').forEach(el=>el.onclick=()=>{if(locked())return;cart=cart.filter((_,i)=>i!==Number(el.dataset.extbuildRemove));invalidate();render();});
        on('extbuild-prev',()=>{cartPage--;render();});
        on('extbuild-next',()=>{cartPage++;render();});
        on('extbuild-reserve',el=>{try{reserve=creditAmount(el.value);}catch{message='Ungültige Creditreserve.';}render();},'change');
        on('extbuild-buy',()=>void buyCart());
        on('extbuild-check',()=>void checkCart());
        on('extbuild-balance',async()=>{
            reading=true;render();
            try{balance=await readPurchaseCredits();message='Creditbestand abgerufen.';}
            catch(e){balance=null;message=e.message;}
            finally{reading=false;render();}
        });
    }
    return {extensionBuildView,bindExtensionBuild};
}
