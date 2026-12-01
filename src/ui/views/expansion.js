import { categoryOf, expansionRow, matchesExpansionStatus, expansionCost, createExpansionPlan, normalizeTarget, canAfford, liveLevel, executeCreditPurchase, creditAmount } from '../../modules/expansion.js';
import { readPurchaseCredits, readPurchaseBuilding, readLevelQuote, requestLevelPurchase, readSmallUpgrade, requestSmallUpgrade } from '../../core/purchase-api.js';
import { effectiveBuildingType, effectiveBuildingName } from '../../core/building-data.js';
import { esc, fmt, low } from '../../core/utils.js';
import { table, hrefB } from '../tables.js';
import { centerFilter, filterSelect, BUILDING_TYPE_FILTER_LABEL, STATUS_FILTER_LABEL, filterInteractionLocked } from '../filters.js';
import { tableSorting } from '../sort-definitions.js';

const KEY='expansion_defaults_v1';
export function createExpansionViews({state,dataStore,actionManager,pageRows,render}) {
    let defaults=Object.create(null);
    const saved=GM_getValue(KEY,{});
    for (const [id,value] of Object.entries(saved||{}))
        if (/^\d+$/.test(id) && Number.isSafeInteger(value) && value>=0) defaults[id]=value;
    let reserve=0, balance=null, mode='plan', center='all', type='all', status='all', message='', busy=false;
    const selected=new Set(), manual=new Map(), upgradeCache=new Map();
    let upgradePage=[], purchaseSummary='', categorySnapshot=null, categoryCache=[];
    let snapshot=null;
    const disabled=()=>busy||state.loading||state.writing||actionManager.isBlocked();
    const filterLocked=()=>filterInteractionLocked(state,actionManager,busy);
    const reset=()=>{selected.clear();manual.clear();state.page=0;message='';};
    function data() {
        if(snapshot!==state.data) {
            snapshot=state.data;
            reset();balance=null;purchaseSummary='';upgradeCache.clear();
            if(center!=='all'&&!snapshot.centers.some(c=>c.id===center))center='all';
            type='all';
        }
        return snapshot;
    }
    function categories(d) {
        if(categorySnapshot===d)return categoryCache;
        const map=new Map();
        for(const s of d.stations){const id=effectiveBuildingType(s);if(map.has(id))continue;const cat=categoryOf(s,d.buildingMeta);if(cat)map.set(id,cat);}
        categoryCache=[...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'));categorySnapshot=d;return categoryCache;
    }
    function filtered(d) {
        const query=low(state.search);
        return d.stations.filter(s=>(center==='all'||s.center===center)&&
            (type==='all'||effectiveBuildingType(s)===type)&&
            (!query||low(s.name).includes(query)));
    }
    function rows(d) {
        return filtered(d).map(s=>expansionRow(s,d.buildingMeta,manual.has(s.id)?manual.get(s.id):defaults[effectiveBuildingType(s)]))
            .filter(Boolean).filter(r=>matchesExpansionStatus(r,status)).map(r=>({...r,centerName:d.centerById.get(r.center)?.name??r.center}));
    }
    function options(max) {
        return [['','Ignorieren'],...Array.from({length:max+1},(_,i)=>[String(i),'Stufe '+i])];
    }
    function levelSelect(attr,id,value,max) {
        return '<select '+attr+'="'+esc(id)+'" '+(disabled()?'disabled':'')+'>'+
            options(max).map(([v,label])=>'<option value="'+esc(v)+'" '+(String(value??'')===v?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
    }
    function filterView(d) {
        const cats=mode==='upgrade'?[...new Map(d.stations.filter(s=>['18','19','20'].includes(effectiveBuildingType(s))).map(s=>[effectiveBuildingType(s),{id:effectiveBuildingType(s),name:effectiveBuildingName(s)}])).values()]:categories(d);
        return '<div class="toolbar">'+centerFilter('exp-center',center,d.centers,filterLocked())+
            filterSelect('exp-type',BUILDING_TYPE_FILTER_LABEL,type,[['all','Alle Gebäudetypen'],...cats.slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(c=>[c.id,c.name])],filterLocked())+
            (mode==='plan'?filterSelect('exp-status',STATUS_FILTER_LABEL,status,[['all','Alle anzeigen'],['fulfilled','Soll erfüllt'],['abweichend','Soll abweichend'],['ignored','Ignorieren']],filterLocked()):mode==='upgrade'?filterSelect('exp-status',STATUS_FILTER_LABEL,status,[['all','Alle anzeigen'],['ready','Kleinwache – Upgrade möglich'],['pending','Im Umbau'],['unknown','Nicht geprüft / unklar'],['normal','Normalwache – Daten veraltet']],filterLocked()):'')+'</div>';
    }
    function expansionView() {
        const d=data(), cats=categories(d);
        const toolbar='<div class="toolbar">'+[['defaults','Standardwerte'],['plan','Wachenausbau'],['upgrade','Kleinwachen-Upgrade']].map(([key,label])=>
            '<button data-exp-mode="'+key+'" class="'+(mode===key?'primary':'')+'" '+(disabled()?'disabled':'')+'>'+label+'</button>').join('')+'</div>';
        const notice=message?'<div class="notice">'+esc(message)+'</div>':'';
        if(mode==='defaults') return toolbar+notice+'<p>Standardwerte gelten als Mindeststufe. Es erfolgt kein automatischer Kauf.</p>'+
            table([['Gebäudetyp'],['Maximum',true],['Soll-Stufe']],cats.map(c=>'<tr><td>'+esc(c.name)+'</td><td class="num">'+c.max+'</td><td>'+
                levelSelect('data-exp-default',c.id,normalizeTarget(defaults[c.id],c.max),c.max)+'</td></tr>').join(''));
        if(mode==='upgrade'){
            const labels={ready:'Kleinwache – Upgrade möglich',pending:'Im Umbau',unknown:'Nicht geprüft / unklar',normal:'Normalwache – Daten neu laden'};
            const list=filtered(d).filter(s=>['18','19','20'].includes(effectiveBuildingType(s))).map(s=>{
                const check=upgradeCache.get(s.id)??{status:'unknown'};
                return {...s,check,categoryName:effectiveBuildingName(s),centerName:d.centerById.get(s.center)?.name??s.center,status:labels[check.status],cost:check.cost??null};
            }).filter(s=>status==='all'||s.check.status===status);
            const sort=tableSorting(state,'expansion');
            const {items,pageCtl}=pageRows(sort.rows(list));
            upgradePage=items.map(s=>s.id);
            return toolbar+notice+filterView(d)+'<div class="toolbar"><button id="exp-balance" '+(disabled()?'disabled':'')+'>Creditbestand abrufen</button> Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> <label>Creditreserve: <input id="exp-reserve" type="number" min="0" step="1" value="'+reserve+'" '+(disabled()?'disabled':'')+'></label> <button id="exp-upgrade-check-page" '+(disabled()||!items.length?'disabled':'')+'>Angezeigte Wachen prüfen</button></div>'+
                '<p>Nur Einzelupgrades. Preise und Umbauzustände werden beim Klick live geprüft; keine Coins. Angezeigte Restzeiten und Preise entsprechen dem letzten Prüfzeitpunkt. Nach Abschluss des Umbaus Daten neu laden.</p>'+
                table([['Wache'],['Leitstellenbereich'],['Gebäudetyp'],['Ist',true],['Status'],['Credits',true],['Aktion']],items.map(s=>'<tr><td>'+hrefB(s)+'</td><td>'+esc(s.centerName)+'</td><td>'+esc(s.categoryName)+'</td><td class="num">'+esc(s.level??'—')+'</td><td>'+esc(s.status)+(s.check.remaining?' · '+esc(s.check.remaining):'')+'</td><td class="num">'+(s.cost===null?'—':fmt(s.cost))+'</td><td><button data-exp-upgrade-check="'+esc(s.id)+'" '+(disabled()?'disabled':'')+'>Status prüfen</button> <button data-exp-upgrade="'+esc(s.id)+'" '+(disabled()||['pending','normal'].includes(s.check.status)?'disabled':'')+'>Upgrade</button></td></tr>').join(''),[],'',sort)+pageCtl;
        }
        const sort=tableSorting(state,'expansion'), all=sort.rows(rows(d)), ready=all.filter(r=>r.status==='Ausbau möglich');
        const plan=createExpansionPlan(ready.filter(r=>selected.has(r.id)));
        const {items,pageCtl}=pageRows(all);
        return toolbar+notice+filterView(d)+
            '<div class="toolbar"><button id="exp-balance" '+(disabled()?'disabled':'')+'>Creditbestand abrufen</button> Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> Creditreserve: <input id="exp-reserve" type="number" min="0" step="1" value="'+reserve+'" '+(disabled()?'disabled':'')+'><button id="exp-execute" class="lssstat-bulk-action" '+(disabled()||!plan.items.length?'disabled':'')+'>Kaufplan prüfen und bestätigen</button>'+(purchaseSummary?'<span class="lssstat-purchase-summary" role="status">'+esc(purchaseSummary)+'</span>':'')+'</div>'+
            '<div class="toolbar"><button id="exp-all" '+(disabled()?'disabled':'')+'>Alle gefilterten kaufbaren Wachen auswählen</button><button id="exp-none" '+(disabled()?'disabled':'')+'>Auswahl aufheben</button><button id="exp-reset" '+(disabled()?'disabled':'')+'>Standardwerte übernehmen</button><span class="lssstat-plan-summary">'+fmt(plan.items.length)+' Wachen ausgewählt · '+fmt(plan.items.reduce((n,r)=>n+r.target-r.from,0))+' Ausbaustufen · bis zu '+fmt(plan.total)+' Credits</span></div>'+
            table([[''],['Wache'],['Leitstellenbereich'],['Gebäudetyp'],['Ist',true],['Maximum',true],['Soll',true],['Fehlend',true],['Credits',true],['Status']],items.map(r=>
                '<tr><td><input type="checkbox" data-exp-check="'+esc(r.id)+'" '+(selected.has(r.id)&&r.status==='Ausbau möglich'?'checked':'')+' '+(disabled()||r.status!=='Ausbau möglich'?'disabled':'')+'></td><td>'+hrefB(r)+'</td><td>'+esc(r.centerName)+'</td><td>'+esc(r.categoryName)+'</td><td class="num">'+esc(r.level??'—')+'</td><td class="num">'+r.maxLevel+'</td><td>'+
                levelSelect('data-exp-target',r.id,r.target,r.maxLevel)+'</td><td class="num">'+esc(r.missing??'—')+'</td><td class="num">'+(r.cost===null?'—':fmt(r.cost))+'</td><td>'+esc(r.status)+'</td></tr>').join(''),[],'',sort)+pageCtl;
    }
    async function inspectUpgrade(station) {
        const raw=await readPurchaseBuilding(station.id);
        const original=effectiveBuildingType(station);
        if(String(raw.leitstelle_building_id??'ohne')!==String(station.center))throw Error('Leitstellenbereich geändert');
        const typeId=String(raw.building_type);
        if(['0','2','6'].includes(typeId)&&typeof raw.small_building!=='boolean')throw Error('Wachengröße unklar');
        const effective=effectiveBuildingType({typeId,small:raw.small_building===true||['18','19','20'].includes(typeId)});
        if(effective!==original){
            if(({18:'0',19:'6',20:'2'})[original]===effective)return {status:'normal'};
            throw Error('Wachenkategorie geändert');
        }
        return readSmallUpgrade(station.id);
    }
    function rememberUpgrade(id,quote){
        // CSRF-Token niemals im Anzeige-Cache oder Protokoll ablegen.
        upgradeCache.set(id,{status:quote.status,cost:quote.cost,remaining:quote.remaining,reason:quote.reason});
    }
    async function checkUpgrades(ids){
        if(disabled()||!ids.length)return;
        busy=true;render();
        try{
            await actionManager.runBatch({items:ids,label:'Kleinwachen – Statusprüfung',onStart:()=>{state.batchProgress.unit='Wachen';},
                execute:async(id)=>{
                    const s=data().byBuilding.get(id);
                    if(!s)return {changed:false,message:'Wache nicht gefunden'};
                    try{const quote=await inspectUpgrade(s);rememberUpgrade(id,quote);return {changed:quote.status!=='unknown',message:s.name+': '+({ready:'Upgrade möglich',pending:'Im Umbau',normal:'Normalwache – neu laden',unknown:quote.reason??'Status unklar'})[quote.status]};}
                    catch(e){rememberUpgrade(id,{status:'unknown'});return {changed:false,message:s.name+': '+e.message};}
                }});
            message='Statusprüfung beendet. Preise sind Momentaufnahmen.';
        }finally{busy=false;render();}
    }
    async function upgrade(id){
        if(disabled())return;
        const s=data().byBuilding.get(id);
        if(!s||!['18','19','20'].includes(effectiveBuildingType(s)))return;
        const fixedReserve=reserve;
        busy=true;render();
        try{
            const result=await actionManager.runBatch({items:[id],label:'Kleinwachen-Upgrade',onStart:()=>{state.batchProgress.unit='Wachen';},
                execute:async(_,stopped)=>{
                    let quote;
                    try{
                        quote=await inspectUpgrade(s);rememberUpgrade(id,quote);
                        if(quote.status!=='ready')return {changed:false,message:s.name+': '+(quote.status==='pending'?'Umbau läuft bereits':quote.status==='normal'?'Bereits Normalwache – Daten neu laden':quote.reason??'Umbauzustand unklar')};
                        balance=await readPurchaseCredits();
                    }catch(e){return {changed:false,message:s.name+': '+e.message};}
                    if(stopped())return null;
                    if(!canAfford(balance,quote.cost,fixedReserve))return {changed:false,message:'Nicht genügend Credits oder Creditreserve unterschritten'};
                    if(!window.confirm(s.name+' zur Normalwache umbauen?\n\nKosten: '+fmt(quote.cost)+' Credits\nCreditbestand danach: '+fmt(balance-quote.cost)+' Credits\nReserve: '+fmt(fixedReserve)+' Credits\nUmbau dauert 24 Stunden.'))return {changed:false,message:'Upgrade nicht bestätigt'};
                    const approved=quote.cost,budget={remaining:balance};
                    // Dynamischer Preis: nach Bestätigung erneut lesen, niemals stillschweigend einen höheren Preis akzeptieren.
                    try{quote=await inspectUpgrade(s);rememberUpgrade(id,quote);}
                    catch(e){return {changed:false,message:s.name+': '+e.message};}
                    if(quote.status!=='ready'||quote.cost!==approved)return {changed:false,message:'Upgrade-Angebot geändert – bitte erneut bestätigen'};
                    const outcome=await executeCreditPurchase({cost:approved,reserve:fixedReserve,budget,readCredits:readPurchaseCredits,stopped,
                        purchase:()=>requestSmallUpgrade(quote,id),
                        verify:async()=>{
                            const after=await inspectUpgrade(s);rememberUpgrade(id,after);
                            return after.status==='pending';
                        }});
                    if(outcome.status==='aborted')return null;
                    if(outcome.status==='insufficient'){balance=outcome.available;return {changed:false,message:'Nicht genügend Credits oder Creditreserve unterschritten'};}
                    balance=outcome.remaining;
                    return {changed:true,message:s.name+': Umbau gestartet · '+fmt(approved)+' Credits'};
                }
            });
            message=result?.failed?'Upgrade nicht eindeutig bestätigt. Zustand prüfen und Daten neu laden.':result?.changed?'Umbau gestartet. Die Wache bleibt bis zum Abschluss eine Kleinwache.':'Kein Upgrade ausgeführt – siehe Kaufprotokoll.';
            if(!result||result.failed)balance=null;
        }catch(e){balance=null;message='FEHLER: '+e.message;}
        finally{busy=false;render();}
    }
    async function readBalance() {
        if(disabled())return;
        busy=true;render();
        try {balance=await readPurchaseCredits();message='Creditbestand abgerufen.';}
        catch(e){balance=null;message=e.message;}
        finally{busy=false;render();}
    }
    async function execute() {
        if(disabled())return;
        const plan=createExpansionPlan(tableSorting(state,'expansion').rows(rows(data())).filter(r=>selected.has(r.id)));
        if(!plan.items.length)return;
        const fixedReserve=reserve;
        busy=true;render();
        try{
            balance=await readPurchaseCredits();
            if(!canAfford(balance,plan.total,fixedReserve)) {message='Nicht genügend Credits für den gesamten Kaufplan.';return;}
            if(!window.confirm(plan.items.length+' Wachen ausbauen? Maximal '+fmt(plan.total)+' Credits. Reserve: '+fmt(fixedReserve)+' Credits.'))return;
            const budget={remaining:balance};
            let expanded=0,spent=0;
            const updateSummary=()=>{purchaseSummary=fmt(expanded)+' Ausbauten · '+fmt(spent)+' Credits';if(state.batchProgress?.label==='Wachenausbau')state.batchProgress.detail=purchaseSummary;};
            updateSummary();
            // Wachenweise; der Server bietet einen direkten Ausbau auf die Sollstufe an.
            const result=await actionManager.runBatch({items:plan.items,label:'Wachenausbau',onStart:()=>{state.batchProgress.unit='Wachen';updateSummary();},
                execute:async(item,stopped)=>{
                    const before=liveLevel(await readPurchaseBuilding(item.id),item);
                    if(stopped())return null;
                    if(before>=item.target){dataStore.updateBuildingLevel(item.id,before);return {changed:false,message:item.name+': Soll bereits erfüllt'};}
                    if(before<item.from)throw Error('Ausbaustufe seit Planung verändert');
                    const cost=expansionCost(item.category,before,item.target);
                    if(!Number.isSafeInteger(cost)||cost<=0||cost>item.cost)throw Error('Ausbaupreis nicht bestätigt');
                    const quote=await readLevelQuote(item.id,item.target);
                    if(quote.cost!==cost)throw Error('Live-Preis weicht vom bestätigten Plan ab: '+item.name);
                    if(stopped())return null;
                    const outcome=await executeCreditPurchase({cost,reserve:fixedReserve,budget,readCredits:readPurchaseCredits,stopped,
                        purchase:()=>requestLevelPurchase(quote,item.id,item.target),
                        verify:async()=>{
                            const after=liveLevel(await readPurchaseBuilding(item.id),item);
                            if(after!==item.target)return false;
                            dataStore.updateBuildingLevel(item.id,after);
                            return true;
                        }});
                    if(outcome.status==='aborted')return null;
                    if(outcome.status==='insufficient'){
                        balance=outcome.available;state.stopWrite=true;
                        return {changed:false,message:'STOPP: Nicht genügend Credits für '+item.name};
                    }
                    balance=outcome.remaining;selected.delete(item.id);expanded+=item.target-before;spent+=cost;updateSummary();
                    return {changed:true,message:item.name+': Stufe '+item.target+' bestätigt · '+fmt(cost)+' Credits'};
                }
            });
            updateSummary();purchaseSummary=(result?.failed?'Fehler – ':result?.aborted?'Gestoppt – ':'Fertig – ')+purchaseSummary;
            message=result?.failed?'Kauf gestoppt. Zustand prüfen und Daten neu laden.':result?.aborted?'Kauf gestoppt.':'';
            if(!result||result.failed)balance=null;
        }catch(e){balance=null;message=e.message;}
        finally{busy=false;render();}
    }
    function bindExpansion(root) {
        const on=(id,fn)=>root.querySelector('#'+id)?.addEventListener('change',fn);
        const click=(id,fn)=>root.querySelector('#'+id)?.addEventListener('click',fn);
        root.querySelectorAll('[data-exp-mode]').forEach(el=>el.onclick=()=>{if(disabled())return;mode=el.dataset.expMode;type='all';status='all';reset();render();});
        on('exp-center',e=>{if(filterLocked())return;center=e.target.value;selected.clear();state.page=0;message='';render();});
        on('exp-type',e=>{if(filterLocked())return;type=e.target.value;selected.clear();state.page=0;message='';render();});
        on('exp-status',e=>{if(filterLocked())return;status=e.target.value;selected.clear();state.page=0;message='';render();});
        on('exp-reserve',e=>{if(disabled())return;try{reserve=creditAmount(e.target.value);}catch{message='Ungültige Creditreserve.';}render();});
        root.querySelectorAll('[data-exp-default]').forEach(el=>el.onchange=()=>{
            if(disabled())return;
            const id=el.dataset.expDefault, cat=categories(data()).find(c=>c.id===id);
            if(!cat)return;
            const value=el.value===''?null:normalizeTarget(Number(el.value),cat.max);
            if(value===null)delete defaults[id];else defaults[id]=value;
            GM_setValue(KEY,{...defaults});render();
        });
        root.querySelectorAll('[data-exp-target]').forEach(el=>el.onchange=()=>{
            if(disabled())return;const id=el.dataset.expTarget,s=data().byBuilding.get(id);
            if(!s)return;const value=el.value===''?null:normalizeTarget(Number(el.value),s.maxLevel);
            manual.set(id,value);selected.delete(id);render();
        });
        root.querySelectorAll('[data-exp-check]').forEach(el=>el.onchange=()=>{
            if(disabled())return;if(el.checked)selected.add(el.dataset.expCheck);else selected.delete(el.dataset.expCheck);render();
        });
        click('exp-all',()=>{if(disabled())return;for(const r of rows(data()))if(r.status==='Ausbau möglich')selected.add(r.id);render();});
        click('exp-none',()=>{if(disabled())return;selected.clear();render();});
        click('exp-reset',()=>{if(disabled())return;reset();render();});
        root.querySelectorAll('[data-exp-upgrade]').forEach(el=>el.onclick=()=>void upgrade(el.dataset.expUpgrade));
        root.querySelectorAll('[data-exp-upgrade-check]').forEach(el=>el.onclick=()=>void checkUpgrades([el.dataset.expUpgradeCheck]));
        click('exp-upgrade-check-page',()=>void checkUpgrades([...upgradePage]));
        click('exp-balance',readBalance);
        click('exp-execute',execute);
    }
    return {expansionView,bindExpansion};
}
