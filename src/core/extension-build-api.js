import { parseCreditLinkText, readPurchaseBuilding } from './purchase-api.js';
import { assertPurchaseStation } from '../modules/purchase.js';
import { extensionInventory, mergeExtensionCart } from '../modules/extension-build.js';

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
    const ids=new Set(raw.extensions.map(x=>String(x.type_id??x.typeKey)));
    const offers=found.offers.filter(o=>!ids.has(o.typeId));
    if(!offers.length)return {status:'blocked',reason:found.reason||'Kein freier Erweiterungsplatz',diagnostics:found.diagnostics};
    // Grouped repeatable expansions expose only their next purchase button.
    // The local counter is corroboration, not permission to repeat a POST.
    const counter=offers.length===1?offers[0].counter:null;
    const occupied=n.built+n.pending;
    if(counter&&(counter.built!==occupied||counter.limit<line.target||counter.built>=counter.limit))
        return {status:'blocked',reason:'Live-Bauzähler widerspricht API-Bestand oder Zielbestand',diagnostics:found.diagnostics};
    if(offers.length===1&&missing>1&&counter){
        const maxUnit=plan.items[0].cost/missing;
        const cost=offers[0].cost+(missing-1)*maxUnit;
        if(!Number.isSafeInteger(maxUnit)||maxUnit<=0||offers[0].cost>maxUnit||
            !Number.isSafeInteger(cost)||cost>line.cost)
            return {status:'blocked',reason:'Live-Preis höher als geplant – neu prüfen',diagnostics:found.diagnostics};
        return {status:'partial',offers,cost,deferred:missing-1,
            reason:'Nächster Kauf möglich; weitere '+(missing-1)+' Bauaufträge erst nach Bestandsprüfung',diagnostics:found.diagnostics};
    }
    if(offers.length!==missing)return {status:'blocked',reason:'Anzahl der eindeutigen Kaufangebote passt nicht zum Zielbestand',diagnostics:found.diagnostics};
    const cost=offers.reduce((sum,o)=>sum+o.cost,0);
    if(!Number.isSafeInteger(cost)||cost>line.cost)return {status:'blocked',reason:'Live-Preis höher als geplant – neu prüfen',diagnostics:found.diagnostics};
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
