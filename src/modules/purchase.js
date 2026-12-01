import {effectiveBuildingType} from '../core/building-data.js';
import {categoryOf,expansionCost,validAmount} from './expansion.js';
export const vehicleAllowed=(meta,type,category)=>Array.isArray(meta?.[type]?.possibleBuildings)&&meta[type].possibleBuildings.some(id=>String(id)===String(category))&&validAmount(meta[type].credits)&&meta[type].credits>0;
export function vehicleCatalog(meta,category){
    return Object.entries(meta??{}).filter(([id])=>/^\d+$/.test(id)&&vehicleAllowed(meta,id,category))
        .map(([id,v])=>({id,name:v.caption,cost:v.credits})).sort((a,b)=>a.name.localeCompare(b.name,'de',{numeric:true}));
}
export function validateCart(cart,meta){
    if(!cart||typeof cart.id!=='string'||!cart.name?.trim()||!/^\d+$/.test(cart.category)||!cart.items||typeof cart.items!=='object')return false;
    const items=Object.entries(cart.items);
    return items.length>0&&items.every(([id,n])=>/^\d+$/.test(id)&&Number.isSafeInteger(n)&&n>0&&n<=100&&vehicleAllowed(meta,id,cart.category));
}
export function missingVehicles(cart,vehicles,meta){
    if(!validateCart(cart,meta))throw Error('Warenkorb ungültig oder inkompatibel');
    const counts=new Map();
    for(const v of vehicles){const id=String(v.typeId??v.vehicle_type);counts.set(id,(counts.get(id)||0)+1);}
    return Object.entries(cart.items).map(([id,target])=>({id,target,have:counts.get(id)||0,missing:Math.max(0,target-(counts.get(id)||0)),cost:meta[id].credits,name:meta[id].caption}));
}
// Reguläre Stellplätze nur für die sechs einfachen Kategorien ohne Sonderausbauten.
// Alle anderen Fälle werden über die tatsächlich freigegebenen Angebote des Fahrzeugmarkts geprüft.
export function regularCapacity(station,buildingMeta,vehicles){
    const type=effectiveBuildingType(station),m=buildingMeta?.[type];
    if(!['0','2','6','18','19','20'].includes(type)||station.extBought!==0||
        !validAmount(m?.startParkingLots)||!validAmount(station.level)||
        (m.startParkingLotReservations?.length??0)>0||!Array.isArray(vehicles))return null;
    const total=m.startParkingLots+station.level;
    return validAmount(total)&&vehicles.length<=total?total-vehicles.length:null;
}
export function purchaseRow(station,cart,data,allowExpand){
    const category=effectiveBuildingType(station),vehicles=data.vehiclesByBuilding.get(station.id)||[];
    const empty={...station,categoryName:data.buildingMeta?.[category]?.caption??station.type,centerName:data.centerById.get(station.center)?.name??station.center,cart,missingCount:0,free:null,total:null,items:[],status:'Ignoriert'};
    if(!cart)return empty;
    if(cart.category!==category||!validateCart(cart,data.vehicleMeta))return {...empty,status:'Warenkorb ungültig'};
    const items=missingVehicles(cart,vehicles,data.vehicleMeta).filter(x=>x.missing>0);
    const missingCount=items.reduce((n,x)=>n+x.missing,0),free=regularCapacity(station,data.buildingMeta,vehicles);
    const vehicleCost=items.reduce((n,x)=>n+x.missing*x.cost,0);
    let status=missingCount?'Live-Prüfung nötig':'Soll erfüllt',target=null,extra=0;
    if(missingCount&&free!==null){
        status=free>=missingCount?'Kauf möglich':'Ausbau nötig';
        if(free<missingCount&&allowExpand){
            const cat=categoryOf(station,data.buildingMeta),level=station.level+missingCount-free;
            // Keine automatische Erweiterung für Anhänger, Sonderfahrzeuge oder Freischaltungen.
            const special=items.some(x=>data.vehicleMeta[x.id].isTrailer===true||
                (data.buildingMeta?.[category]?.extensions??[]).some(e=>e?.unlocksVehicleTypes?.some(t=>String(t)===x.id)));
            const price=expansionCost(cat,station.level,level);
            if(!special&&price!==null&&price>0){target=level;extra=price;status='Ausbau + Kauf';}
        }
        if(free<missingCount&&target===null)status='Platzmangel – übersprungen';
    }
    const total=vehicleCost+extra;
    if(!validAmount(total))return {...empty,status:'Kosten unklar'};
    return {...empty,items,missingCount,free,total,status,target,extra,vehicleCost,categoryId:category};
}
export function purchaseReady(row){return ['Kauf möglich','Live-Prüfung nötig','Ausbau + Kauf'].includes(row.status);}
export function assertPurchaseStation(raw,station){
    if(String(raw?.id)!==station.id||String(raw.leitstelle_building_id??'ohne')!==String(station.center)||raw.building_type==null)throw Error('Wache oder Leitstellenbereich geändert');
    const typeId=String(raw.building_type);
    if(['0','2','6'].includes(typeId)&&typeof raw.small_building!=='boolean')throw Error('Wachengröße unklar');
    if(effectiveBuildingType({typeId,small:raw.small_building===true||['18','19','20'].includes(typeId)})!==station.categoryId)throw Error('Wachenkategorie geändert');
}
export function confirmedVehicle(before,after,stationId,type){
    const old=new Map(before.map(v=>[String(v.id),String(v.vehicle_type)]));
    if(before.length!==old.size||after.length!==before.length+1||new Set(after.map(v=>String(v.id))).size!==after.length)return null;
    if(after.some(v=>String(v.building_id)!==stationId||(old.has(String(v.id))&&old.get(String(v.id))!==String(v.vehicle_type))))return null;
    const afterIds=new Set(after.map(v=>String(v.id)));
    if([...old.keys()].some(id=>!afterIds.has(id)))return null;
    const fresh=after.filter(v=>!old.has(String(v.id)));
    return fresh.length===1&&String(fresh[0].vehicle_type)===type?fresh[0]:null;
}
