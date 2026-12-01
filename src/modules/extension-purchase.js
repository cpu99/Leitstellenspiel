import { extensionInventory } from './extension-build.js';
import { executeCreditPurchase, validAmount } from './expansion.js';

// IDs and captions identify the stock. Availability can change naturally during construction.
function identities(raw){
    if(!extensionInventory(raw))return null;
    return new Map(raw.map(e=>[String(e.type_id??e.typeKey),e.caption.trim()]));
}
export function sameExtensionStock(a,b){
    const x=identities(a),y=identities(b);
    return !!x&&!!y&&x.size===y.size&&[...x].every(([id,name])=>y.get(id)===name);
}
export function confirmedExtension(before,after,offer,name){
    const old=identities(before),next=identities(after);
    if(!old||!next||next.size!==old.size+1||
        [...old].some(([id,caption])=>next.get(id)!==caption))return null;
    const added=[...next].filter(([id])=>!old.has(id));
    if(added.length!==1||added[0][1]!==name)return null;
    if(offer.reusedGroupRoute===true){
        const c=offer.counter;
        const occupied=[...old.values()].filter(caption=>caption===name).length;
        if(!c||old.get(offer.typeId)!==name||c.built!==occupied||occupied>=c.limit)return null;
    }else if(old.has(offer.typeId)||added[0][0]!==offer.typeId)return null;
    return after.find(e=>String(e.type_id??e.typeKey)===added[0][0])??null;
}

// A purchase line is a bounded target, not a series of preconstructed URLs.
// Each iteration reads current stock and a new offer, checks budget, and verifies exactly one addition.
export async function executeExtensionLine({line,station,meta,budget,reserve,stopped,
    readStation,readPage,checkLine,readCredits,purchase,localStock,onConfirmed,wait,origin}){
    const unitCap=line.cost/line.missing;
    if(!validAmount(unitCap)||unitCap<=0||!validAmount(line.missing)||line.missing<1)
        throw Error('Ungültiger Erweiterungskaufplan');
    let confirmed=0,spent=0;
    const finish=(reason,fulfilled=false)=>({confirmed,spent,reason,fulfilled});
    for(let i=0;i<line.missing;i++){
        if(stopped())return finish('Abgebrochen');
        const {raw}=await readStation(line,station,meta);
        const before=raw.extensions;
        if(!sameExtensionStock(localStock(),before))throw Error('Erweiterungsbestand seit Datenladung geändert – neu laden');
        if(stopped())return finish('Abgebrochen');
        const doc=await readPage(line.buildingId);
        if(stopped())return finish('Abgebrochen');
        const result=checkLine({...line,missing:line.missing-confirmed,cost:unitCap*(line.missing-confirmed)},station,meta,raw,doc,origin);
        if(result.status==='fulfilled')return finish('Zielbestand erreicht',true);
        if(!['ready','partial'].includes(result.status))return finish(result.reason||'Kein Kaufangebot');
        const offer=[...result.offers].sort((a,b)=>Number(a.typeId)-Number(b.typeId))[0];
        if(!offer||offer.cost>unitCap||spent+offer.cost>line.cost)return finish('Live-Preis höher als freigegeben');
        const csrf=doc.querySelector?.('meta[name="csrf-token"]')?.getAttribute('content');
        if(!csrf)return finish('CSRF-Token fehlt – kein Kauf');
        let verified;
        const out=await executeCreditPurchase({cost:offer.cost,reserve,budget,readCredits,stopped,
            purchase:()=>purchase(offer,line.buildingId,csrf),
            verify:async()=>{
                // Only repeat reads; never repeat an uncertain POST.
                for(let attempt=0;attempt<3;attempt++){
                    await wait(500);
                    const {raw:after}=await readStation(line,station,meta);
                    const fresh=confirmedExtension(before,after.extensions,offer,line.name);
                    if(fresh){verified={fresh,after:after.extensions};return true;}
                    if(!sameExtensionStock(before,after.extensions))return false;
                }
                return false;
            }});
        if(out.status==='aborted')return finish('Abgebrochen');
        if(out.status==='insufficient')return {...finish('Nicht genügend Credits'),insufficient:true,available:out.available};
        confirmed++;spent+=offer.cost;
        await onConfirmed({offer,after:verified.after,fresh:verified.fresh,remaining:out.remaining});
        const inv=extensionInventory(verified.after),n=inv.get(line.name)??{built:0,pending:0};
        await wait(200);
        if(n.built+n.pending>=line.target)return finish('Zielbestand erreicht',true);
    }
    return finish('Freigegebene Anzahl bearbeitet');
}
