import { parseCreditLinkText, readPurchaseBuilding } from './purchase-api.js';
import { assertPurchaseStation } from '../modules/purchase.js';
import { extensionCatalog, extensionInventory, mergeExtensionCart } from '../modules/extension-build.js';

const norm = text => String(text??'').trim().replace(/\s+/g,' ');
export function extensionOfferId(path,buildingId){
    const id=String(buildingId);
    if(!/^[1-9]\d*$/.test(id)||typeof path!=='string')return null;
    const prefix='/buildings/'+id+'/extension/credits/',suffix='?redirect_building_id='+id;
    if(!path.startsWith(prefix)||!path.endsWith(suffix))return null;
    const type=path.slice(prefix.length,-suffix.length);
    return /^\d+$/.test(type)&&!/[\r\n]/.test(type)?type:null;
}
// Match the exact normalized label inside a bounded local container, not the
// whole page and not a substring (e.g. "Führung" vs "Führung (Spezial)").
// HTML varies between table cells, headings and individual extension panels.
const labelKey = text => norm(text).normalize('NFC').replace(/:\s*$/,'').toLocaleLowerCase('de');
const LABELS = 'td,th,h1,h2,h3,h4,h5,h6,strong,b,span,label,dt,legend,.panel-title,.card-title';
function hasLabel(scope,name){
    if(!scope)return false;
    const target=labelKey(name);
    const labels=[scope,...(scope.querySelectorAll?.(LABELS)??[])];
    return labels.some(el=>labelKey(el.textContent)===target||
        [...(el.childNodes??[])].some(node=>node.nodeType===3&&labelKey(node.textContent)===target));
}
function creditIds(scope,buildingId,origin){
    const ids=new Set();
    for(const a of scope.querySelectorAll?.('a[href]')??[]){
        try{
            const u=new URL(a.getAttribute('href'),origin);
            const id=extensionOfferId(u.pathname+u.search,buildingId);
            if(u.origin===origin&&!u.hash&&!u.username&&!u.password&&id!==null)ids.add(id);
        }catch{}
    }
    return ids;
}
function offerContext(a,buildingId,name,origin,typeId){
    const row=a.closest?.('tr');
    if(row){
        // A table row is already a useful boundary; don't search other rows.
        const ids=creditIds(row,buildingId,origin);
        return {match:hasLabel(row,name)&&(ids.size===0||ids.size===1&&ids.has(typeId)),context:norm(row.textContent),source:'Tabellenzeile'};
    }
    let el=a.parentElement,context='';
    for(let depth=0;el&&depth<6;depth++,el=el.parentElement){
        if(/^(BODY|HTML|MAIN|TABLE|TBODY|FORM)$/i.test(el.tagName??''))break;
        const text=norm(el.textContent);
        if(text.length>2000)break;
        if(text.length>context.length)context=text;
        const ids=creditIds(el,buildingId,origin);
        // Never climb through a container holding unrelated buy buttons.
        if(ids.size>1)break;
        if(ids.size===1&&ids.has(typeId)&&hasLabel(el,name))
            return {match:true,context:text,source:'Lokaler Erweiterungsblock'};
    }
    return {match:false,context,source:'Kein eindeutiger Erweiterungsblock'};
}
export function inspectExtensionOffers(doc,buildingId,name,origin){
    const offers=[],diagnostics=[];
    let candidateCount=0,routeCount=0;
    for(const a of doc.querySelectorAll('a[href]')){
        const href=a.getAttribute('href');
        if(!String(href??'').includes('/extension/'))continue;
        candidateCount++;
        let u;
        try{u=new URL(href,origin);}catch{continue;}
        const path=u.pathname+u.search,typeId=extensionOfferId(path,buildingId);
        if(u.origin!==origin||u.username||u.password||u.hash||typeId===null){
            if(diagnostics.length<40&&String(href).includes('/extension/credits/'))
                diagnostics.push({typeId:'?',href:String(href).slice(0,250),label:norm(a.textContent).slice(0,100),row:'Kaufpfad abweichend',disabled:false,method:'?',captionMatch:false,source:'Pfadprüfung'});
            continue;
        }
        routeCount++;
        const context=offerContext(a,buildingId,name,origin,typeId);
        const disabled=a.matches('.disabled,[disabled],[aria-disabled="true"]')||
            !!a.closest?.('.disabled,[disabled],[aria-disabled="true"]');
        const method=(a.getAttribute('data-method')||'get').toLowerCase();
        let cost=null,priceError='';
        try{cost=parseCreditLinkText(a.textContent);}catch(e){priceError=e.message;}
        const diagnostic={typeId,href:path,label:norm(a.textContent).slice(0,100),
            row:context.context.slice(0,300),disabled,method,captionMatch:context.match,source:context.source,priceError};
        if(diagnostics.length<40)diagnostics.push(diagnostic);
        // In-game extension purchase links use Rails data-method="post".
        // This is a read-only inspection; never follow the link during preflight.
        if(!context.match||disabled||method!=='post'||!Number.isSafeInteger(cost)||cost<=0)continue;
        const counters=[...context.context.matchAll(/\bGebaut\s+(\d+)\s*\/\s*(\d+)\b/gi)];
        const offer={path,typeId,cost,method:'POST'};
        if(counters.length===1){
            const built=Number(counters[0][1]),limit=Number(counters[0][2]);
            if(Number.isSafeInteger(built)&&Number.isSafeInteger(limit)&&built>=0&&limit>0&&built<=limit)
                offer.counter={built,limit};
        }
        offers.push(offer);
    }
    if(new Set(offers.map(x=>x.typeId)).size!==offers.length)
        return {offers:[],diagnostics,reason:'Mehrdeutige Kaufangebote'};
    const reason=offers.length?'':routeCount?'Kein eindeutig zugeordnetes aktives Credit-Angebot ('+routeCount+' passende Credit-Links gefunden)': 
        'Keine passenden Credit-Links im HTML ('+candidateCount+' Erweiterungslinks gefunden)';
    return {offers,diagnostics,reason};
}
export async function readExtensionPage(id){
    if(!/^[1-9]\d*$/.test(String(id)))throw Error('Ungültige Wachen-ID');
    const path='/buildings/'+id;
    const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{Accept:'text/html'}});
    const url=new URL(response.url,location.origin);
    if(!response.ok||url.origin!==location.origin||url.pathname!==path)throw Error('Gebäudeseite nicht eindeutig erreichbar');
    return new DOMParser().parseFromString(await response.text(),'text/html');
}
export async function readExtensionStation(line,station,meta){
    const raw=await readPurchaseBuilding(line.buildingId);
    assertPurchaseStation(raw,{id:line.buildingId,center:line.center,categoryId:line.category});
    const inventory=extensionInventory(raw.extensions);
    if(!inventory)throw Error('Live-Erweiterungsbestand nicht eindeutig');
    return {raw,inventory};
}
export function checkExtensionLine(line,station,meta,raw,doc,origin){
    const inventory=extensionInventory(raw.extensions);
    if(!inventory)return {status:'blocked',reason:'Live-Bestand unklar'};
    const n=inventory.get(line.name)??{built:0,pending:0};
    const missing=Math.max(0,line.target-n.built-n.pending);
    if(!missing)return {status:'fulfilled',reason:'Zielbestand bereits erreicht',offers:[]};
    if(missing>line.missing)return {status:'blocked',reason:'Bestand seit Planung gesunken – neu planen'};
    const plan=mergeExtensionCart([], [station], [{name:line.name,target:line.target}],meta,new Map([[line.buildingId,raw.extensions]]));
    if(plan.rejected.length||!plan.items.length)return {status:'blocked',reason:plan.rejected[0]?.reason??'Nicht planbar'};
    const found=inspectExtensionOffers(doc,line.buildingId,line.name,origin);
    const existing=new Map(raw.extensions.map(x=>[String(x.type_id??x.typeKey),x.caption.trim()]));
    const entry=extensionCatalog(meta,line.category).find(e=>e.name===line.name);
    const repeatable=entry?.limit>1;
    const occupied=n.built+n.pending;
    const diagnostic=found.offers.map(o=>'ID '+o.typeId+(o.counter?' ('+o.counter.built+'/'+o.counter.limit+')':'')).join(', ')||'keine';
    const blocked=reason=>({status:'blocked',reason:reason+' · Bestand '+occupied+' (davon '+n.pending+' im Bau), Ziel '+line.target+', Angebote: '+diagnostic,diagnostics:found.diagnostics});
    if(!found.offers.length)return blocked(found.reason||'Kein freier Erweiterungsplatz');
    // A counter may count finished builds or all started builds. A reused
    // group route, however, requires an exact current count INCLUDING pending.
    for(const o of found.offers){
        const c=o.counter;
        if(c&&(c.built!==occupied&&c.built!==n.built||c.limit<line.target||occupied>=c.limit))
            return blocked('Live-Bauzähler widerspricht API-Bestand oder Zielbestand');
    }
    let offers=found.offers.filter(o=>!existing.has(o.typeId));
    if(!offers.length&&repeatable&&found.offers.length===1){
        const o=found.offers[0],c=o.counter;
        if(existing.get(o.typeId)===line.name&&c&&c.built===occupied&&occupied<c.limit&&line.target<=c.limit)
            offers=[{...o,reusedGroupRoute:true}];
    }
    if(!offers.length)return blocked('Kein freier, eindeutig zugeordneter Erweiterungsplatz');
    if(!repeatable&&offers.length!==missing)return blocked('Anzahl der eindeutigen Kaufangebote passt nicht zum Zielbestand');
    // Repeatable types may expose fewer (next step only) OR more offers
    // (all free slots) than the requested target. Select at most the missing
    // number, and re-read the page before every single POST.
    const maxUnit=plan.items[0].cost/missing;
    if(!Number.isSafeInteger(maxUnit)||maxUnit<=0)return blocked('Katalogpreis nicht eindeutig');
    offers=offers.sort((a,b)=>Number(a.typeId)-Number(b.typeId)).slice(0,missing);
    if(offers.some(o=>o.cost>maxUnit))return blocked('Live-Preis höher als geplant – neu prüfen');
    const deferred=missing-offers.length;
    const cost=offers.reduce((sum,o)=>sum+o.cost,0)+deferred*maxUnit;
    if(!Number.isSafeInteger(cost)||cost>line.cost)return blocked('Live-Preis höher als geplant – neu prüfen');
    if(deferred)return {status:'partial',offers,cost,deferred,
        reason:'Nächster Kauf möglich; weitere '+deferred+' Bauaufträge erst nach Bestandsprüfung',diagnostics:found.diagnostics};
    return {status:'ready',offers,cost,diagnostics:found.diagnostics};
}

/** Only submit a freshly discovered, exact credit POST route, never a coin URL. */
export async function requestExtensionPurchase(offer,buildingId,csrf,fetcher=fetch,origin=location.origin){
    if(offer?.method!=='POST'||extensionOfferId(offer.path,buildingId)!==offer.typeId||
        typeof offer.typeId!=='string'||!Number.isSafeInteger(offer.cost)||offer.cost<=0||
        typeof csrf!=='string'||!csrf.trim())throw Error('Nicht zugelassenes Erweiterungsangebot oder CSRF-Token fehlt');
    const response=await fetcher(offer.path,{method:'POST',credentials:'same-origin',cache:'no-store',
        redirect:'follow',signal:AbortSignal.timeout(30000),headers:{Accept:'text/html',
            'Content-Type':'application/x-www-form-urlencoded','X-CSRF-Token':csrf},
        body:new URLSearchParams({_method:'post',authenticity_token:csrf}).toString()});
    const url=new URL(response.url,origin);
    if(!response.ok||url.origin!==origin||/\/(?:users\/)?sign_in(?:\/|$)/.test(url.pathname))
        throw Error('Erweiterungskauf: HTTP '+response.status+' – Zustand prüfen');
}
