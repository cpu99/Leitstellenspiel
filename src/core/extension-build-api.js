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
// The link must be attached to a row with an exact extension caption.
// Never derive a purchase ID from an LSSM array index, price or substring.
export function inspectExtensionOffers(doc,buildingId,name,origin){
    const offers=[],diagnostics=[];
    for(const a of doc.querySelectorAll('a[href]')){
        let u;
        try{u=new URL(a.getAttribute('href'),origin);}catch{continue;}
        const path=u.pathname+u.search,typeId=extensionOfferId(path,buildingId);
        if(u.origin!==origin||u.username||u.password||u.hash||typeId===null)continue;
        const row=a.closest?.('tr');
        const cells=row?[...row.querySelectorAll('td,th')]:[];
        const captionMatch=cells.some(c=>norm(c.textContent)===norm(name));
        const disabled=a.matches('.disabled,[disabled],[aria-disabled="true"]')||
            !!a.closest?.('.disabled,[disabled],[aria-disabled="true"]');
        const method=(a.getAttribute('data-method')||'get').toLowerCase();
        if(diagnostics.length<20)diagnostics.push({typeId,label:norm(a.textContent).slice(0,100),
            row:norm(row?.textContent).slice(0,180),disabled,method,captionMatch});
        if(!captionMatch||disabled||method!=='get')continue;
        let cost;
        try{cost=parseCreditLinkText(a.textContent);}catch{continue;}
        if(!Number.isSafeInteger(cost)||cost<=0)continue;
        offers.push({path,typeId,cost});
    }
    if(new Set(offers.map(x=>x.typeId)).size!==offers.length)
        return {offers:[],diagnostics,reason:'Mehrdeutige Kaufangebote'};
    return {offers,diagnostics,reason:offers.length?'':'Kein eindeutig zugeordnetes aktives Credit-Angebot'};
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
    if(offers.length!==missing)return {status:'blocked',reason:'Anzahl der eindeutigen Kaufangebote passt nicht zum Zielbestand',diagnostics:found.diagnostics};
    const cost=offers.reduce((sum,o)=>sum+o.cost,0);
    if(!Number.isSafeInteger(cost)||cost>line.cost)return {status:'blocked',reason:'Live-Preis höher als geplant – neu prüfen',diagnostics:found.diagnostics};
    return {status:'ready',offers,cost,diagnostics:found.diagnostics};
}
