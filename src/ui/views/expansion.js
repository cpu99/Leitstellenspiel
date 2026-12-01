import { categoryOf, expansionRow, matchesExpansionStatus, expansionCost, createExpansionPlan, normalizeTarget, canAfford, liveLevel, executeCreditPurchase, creditAmount } from '../../modules/expansion.js';
import { readPurchaseCredits, readPurchaseBuilding, readLevelQuote, requestLevelPurchase } from '../../core/purchase-api.js';
import { effectiveBuildingType, effectiveBuildingName } from '../../core/building-data.js';
import { esc, fmt, low } from '../../core/utils.js';
import { table, hrefB } from '../tables.js';
import { centerFilter, filterSelect } from '../filters.js';
import { tableSorting } from '../sort-definitions.js';

const KEY='expansion_defaults_v1';
export function createExpansionViews({state,dataStore,actionManager,pageRows,render}) {
    let defaults=Object.create(null);
    const saved=GM_getValue(KEY,{});
    for (const [id,value] of Object.entries(saved||{}))
        if (/^\d+$/.test(id) && Number.isSafeInteger(value) && value>=0) defaults[id]=value;
    let reserve=0, balance=null, mode='plan', center='all', type='all', status='all', message='', busy=false;
    const selected=new Set(), manual=new Map();
    let snapshot=null;
    const disabled=()=>busy||state.loading||state.writing||actionManager.isBlocked();
    const reset=()=>{selected.clear();manual.clear();state.page=0;message='';};
    function data() {
        if(snapshot!==state.data) {
            snapshot=state.data;
            reset();balance=null;
            if(center!=='all'&&!snapshot.centers.some(c=>c.id===center))center='all';
            type='all';
        }
        return snapshot;
    }
    function categories(d) {
        const map=new Map();
        for(const s of d.stations){const cat=categoryOf(s,d.buildingMeta);if(cat)map.set(cat.id,cat);}
        return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'));
    }
    function filtered(d) {
        return d.stations.filter(s=>(center==='all'||s.center===center)&&
            (type==='all'||effectiveBuildingType(s)===type)&&
            (!state.search||low(s.name).includes(low(state.search))));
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
        return '<div class="toolbar">'+centerFilter('exp-center',center,d.centers,disabled())+
            filterSelect('exp-type','Wachenkategorie',type,[['all','Alle Kategorien'],...cats.slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(c=>[c.id,c.name])],disabled())+
            (mode==='plan'?filterSelect('exp-status','Anzeigen',status,[['all','Alle anzeigen'],['fulfilled','Soll erfüllt'],['abweichend','Soll abweichend'],['ignored','Ignorieren']],disabled()):'')+'</div>';
    }
    function expansionView() {
        const d=data(), cats=categories(d);
        const toolbar='<div class="toolbar">'+[['defaults','Standardwerte'],['plan','Wachenausbau'],['upgrade','Kleinwachen-Upgrade']].map(([key,label])=>
            '<button data-exp-mode="'+key+'" class="'+(mode===key?'primary':'')+'" '+(disabled()?'disabled':'')+'>'+label+'</button>').join('')+'</div>';
        const notice=message?'<div class="notice">'+esc(message)+'</div>':'';
        if(mode==='defaults') return toolbar+notice+'<p>Standardwerte gelten als Mindeststufe. Es erfolgt kein automatischer Kauf.</p>'+
            table([['Wachenkategorie'],['Maximum',true],['Soll-Stufe']],cats.map(c=>'<tr><td>'+esc(c.name)+'</td><td class="num">'+c.max+'</td><td>'+
                levelSelect('data-exp-default',c.id,normalizeTarget(defaults[c.id],c.max),c.max)+'</td></tr>').join(''));
        if(mode==='upgrade'){
            const list=filtered(d).filter(s=>['18','19','20'].includes(effectiveBuildingType(s))).map(s=>({...s,categoryName:effectiveBuildingName(s),centerName:d.centerById.get(s.center)?.name??s.center}));
            const sort=tableSorting(state,'expansion');
            const {items,pageCtl}=pageRows(sort.rows(list));
            return toolbar+notice+filterView(d)+'<div class="notice">Kleinwachen-Upgrade: Kauf noch gesperrt, bis der Live-Kaufendpunkt und der individuelle Preis verifiziert sind. Über den Wachennamen kann die Originalseite geöffnet werden.</div>'+
                table([['Wache'],['Leitstellenbereich'],['Wachenkategorie'],['Ist',true]],items.map(s=>'<tr><td>'+hrefB(s)+'</td><td>'+esc(s.centerName)+'</td><td>'+esc(s.categoryName)+'</td><td class="num">'+esc(s.level??'—')+'</td></tr>').join(''),[],'',sort)+pageCtl;
        }
        const sort=tableSorting(state,'expansion'), all=sort.rows(rows(d)), ready=all.filter(r=>r.status==='Ausbau möglich');
        const plan=createExpansionPlan(ready.filter(r=>selected.has(r.id)));
        const {items,pageCtl}=pageRows(all);
        return toolbar+notice+filterView(d)+
            '<div class="toolbar"><button id="exp-balance" '+(disabled()?'disabled':'')+'>Creditbestand abrufen</button> Credits: <b>'+esc(balance===null?'Unbekannt':fmt(balance))+'</b> Creditreserve: <input id="exp-reserve" type="number" min="0" step="1" value="'+reserve+'" '+(disabled()?'disabled':'')+'></div>'+
            '<div class="toolbar"><button id="exp-all" '+(disabled()?'disabled':'')+'>Alle gefilterten kaufbaren Wachen auswählen</button><button id="exp-none" '+(disabled()?'disabled':'')+'>Auswahl aufheben</button><button id="exp-reset" '+(disabled()?'disabled':'')+'>Standardwerte übernehmen</button></div>'+
            '<div class="notice">'+fmt(plan.items.length)+' Wachen ausgewählt · '+fmt(plan.items.reduce((n,r)=>n+r.target-r.from,0))+' Ausbaustufen · '+fmt(plan.total)+' Credits (Metadaten; Live-Angebot wird geprüft). <button id="exp-execute" class="primary" '+(disabled()||!plan.items.length?'disabled':'')+'>Kaufplan prüfen und bestätigen</button> <button id="exp-quote" '+(disabled()||plan.items.length!==1?'disabled':'')+'>Kaufangebot prüfen (1 Wache, ohne Kauf)</button></div>'+
            table([[''],['Wache'],['Leitstellenbereich'],['Wachenkategorie'],['Ist',true],['Maximum',true],['Soll',true],['Fehlend',true],['Credits',true],['Status']],items.map(r=>
                '<tr><td><input type="checkbox" data-exp-check="'+esc(r.id)+'" '+(selected.has(r.id)&&r.status==='Ausbau möglich'?'checked':'')+' '+(disabled()||r.status!=='Ausbau möglich'?'disabled':'')+'></td><td>'+hrefB(r)+'</td><td>'+esc(r.centerName)+'</td><td>'+esc(r.categoryName)+'</td><td class="num">'+esc(r.level??'—')+'</td><td class="num">'+r.maxLevel+'</td><td>'+
                levelSelect('data-exp-target',r.id,r.target,r.maxLevel)+'</td><td class="num">'+esc(r.missing??'—')+'</td><td class="num">'+(r.cost===null?'—':fmt(r.cost))+'</td><td>'+esc(r.status)+'</td></tr>').join(''),[],'',sort)+pageCtl;
    }
    async function readBalance() {
        if(disabled())return;
        busy=true;render();
        try {balance=await readPurchaseCredits();message='Creditbestand abgerufen.';}
        catch(e){balance=null;message=e.message;}
        finally{busy=false;render();}
    }
    async function checkQuote() {
        if(disabled())return;
        const plan=createExpansionPlan(rows(data()).filter(r=>selected.has(r.id)));
        if(plan.items.length!==1)return;
        const item=plan.items[0];
        busy=true;render();
        try{
            const before=liveLevel(await readPurchaseBuilding(item.id),item);
            if(before>=item.target){message='Soll bereits erfüllt.';return;}
            if(before<item.from)throw Error('Ausbaustufe seit Planung verändert');
            const quote=await readLevelQuote(item.id,item.target);
            const expected=expansionCost(item.category,before,item.target);
            message=item.name+': Live-Preis '+fmt(quote.cost)+' Credits · Planpreis '+fmt(expected)+' Credits · '+(quote.cost===expected?'Preise stimmen überein.':'Preisabweichung – Kauf bleibt gesperrt.');
        }catch(e){message='FEHLER: '+e.message;}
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
            // Wachenweise; der Server bietet einen direkten Ausbau auf die Sollstufe an.
            const result=await actionManager.runBatch({items:plan.items,label:'Wachenausbau',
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
                    balance=outcome.remaining;selected.delete(item.id);
                    return {changed:true,message:item.name+': Stufe '+item.target+' bestätigt · '+fmt(cost)+' Credits'};
                }
            });
            message=result?.failed?'Kauf gestoppt. Zustand prüfen und Daten neu laden.':result?.aborted?'Kauf gestoppt.':'Kaufvorgang beendet.';
            if(!result||result.failed)balance=null;
        }catch(e){balance=null;message=e.message;}
        finally{busy=false;render();}
    }
    function bindExpansion(root) {
        const on=(id,fn)=>root.querySelector('#'+id)?.addEventListener('change',fn);
        const click=(id,fn)=>root.querySelector('#'+id)?.addEventListener('click',fn);
        root.querySelectorAll('[data-exp-mode]').forEach(el=>el.onclick=()=>{if(disabled())return;mode=el.dataset.expMode;type='all';status='all';reset();render();});
        on('exp-center',e=>{if(disabled())return;center=e.target.value;selected.clear();state.page=0;message='';render();});
        on('exp-type',e=>{if(disabled())return;type=e.target.value;selected.clear();state.page=0;message='';render();});
        on('exp-status',e=>{if(disabled())return;status=e.target.value;selected.clear();state.page=0;message='';render();});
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
        click('exp-balance',readBalance);
        click('exp-execute',execute);
        click('exp-quote',checkQuote);
    }
    return {expansionView,bindExpansion};
}
