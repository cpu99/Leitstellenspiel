import { effectiveBuildingType, effectiveBuildingName } from '../core/building-data.js';

export const validAmount = n => Number.isSafeInteger(n) && n >= 0;
const validId = id => /^[1-9]\d*$/.test(String(id));
export function creditAmount(value) {
    if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
    if (!validAmount(value)) throw Error('Ungültiger Creditbetrag');
    return value;
}
export function normalizeTarget(value, max) {
    return validAmount(value) && validAmount(max) && value <= max ? value : null;
}
export function categoryOf(station, meta) {
    const id = effectiveBuildingType(station);
    const m = meta?.[id];
    const max = station.maxLevel;
    if (!validAmount(max) || max <= 0 || max > 100 || m?.maxLevel !== max) return null;
    // Kleinwachen niemals mit der Metadatenzeile einer Normalwache planen.
    if (station.small && !['18','19','20'].includes(id)) return null;
    const prices = m?.levelPrices?.credits;
    return { id, name: m.caption || effectiveBuildingName(station), max,
        prices: Array.isArray(prices) && prices.length >= max &&
            Array.from({length:max}, (_,i)=>prices[i]).every(n=>validAmount(n)&&n>0) ? prices.slice(0,max) : null };
}
export function expansionCost(category, from, to) {
    if (!category || normalizeTarget(from,category.max)===null ||
        normalizeTarget(to,category.max)===null) return null;
    if (from >= to) return 0;
    if (!category.prices) return null;
    const sum = category.prices.slice(from,to).reduce((a,b)=>a+b,0);
    return validAmount(sum) ? sum : null;
}
export function expansionRow(station, meta, target) {
    const category = categoryOf(station,meta);
    if (!category) return null;
    const normalized = normalizeTarget(target,category.max);
    const cost = expansionCost(category,station.level,normalized);
    return { ...station, category, categoryName:category.name,
        target:normalized, cost,
        missing:normalized===null || !validAmount(station.level) ? null : Math.max(0,normalized-station.level),
        status: normalized===null ? 'Ignoriert' : cost===null ? 'Daten unklar' : cost===0 ? 'Soll erfüllt' : 'Ausbau möglich' };
}
// Das Soll ist eine Mindeststufe; über Soll ist daher ebenfalls erfüllt.
export function matchesExpansionStatus(row,status) {
    if (status==='all') return true;
    if (status==='ignored') return row.target===null;
    if (normalizeTarget(row.target,row.maxLevel)===null || normalizeTarget(row.level,row.maxLevel)===null) return false;
    return status==='fulfilled' ? row.level>=row.target :
        status==='abweichend' ? row.level<row.target : false;
}
export function createExpansionPlan(rows) {
    const items = [], ids = new Set();
    let total = 0;
    for (const row of rows) {
        if (!validId(row.id) || ids.has(String(row.id))) throw Error('Ungültige oder doppelte Wache');
        ids.add(String(row.id));
        if (row.status !== 'Ausbau möglich' || !row.category) continue;
        const cost = expansionCost(row.category,row.level,row.target);
        if (!validAmount(cost) || cost <= 0 || cost !== row.cost) throw Error('Ungültiger Ausbaupreis');
        total += cost;
        if (!validAmount(total)) throw Error('Kaufbudget zu groß');
        items.push(Object.freeze({ id:String(row.id), name:row.name, center:String(row.center),
            categoryId:row.category.id, from:row.level,target:row.target,cost,
            category:Object.freeze({...row.category,prices:Object.freeze([...row.category.prices])}) }));
    }
    return Object.freeze({items:Object.freeze(items),total});
}
export function canAfford(balance, cost, reserve=0) {
    return validAmount(balance) && validAmount(cost) && validAmount(reserve) &&
        balance >= reserve && cost <= balance-reserve;
}
export function liveLevel(raw, item) {
    if (String(raw?.id)!==item.id || raw?.building_type==null ||
        String(raw.leitstelle_building_id ?? 'ohne')!==item.center ||
        !validAmount(raw.level)) throw Error('Wachendaten nicht eindeutig oder geändert');
    const typeId=String(raw.building_type);
    if (['0','2','6'].includes(typeId) && typeof raw.small_building!=='boolean') throw Error('Wachengröße unklar');
    const effective=effectiveBuildingType({typeId,small:raw.small_building===true || ['18','19','20'].includes(typeId)});
    if (effective!==item.categoryId || raw.level>item.category.max) throw Error('Wachenkategorie geändert');
    return raw.level;
}

// Gemeinsamer Credit-Kauf: genau ein Schreibversuch; Erfolg nur nach Verifikation.
// Der aufrufende ActionManager übernimmt Sperre, Pause, Abbruch und Protokollierung.
export async function executeCreditPurchase({ cost, reserve, budget, readCredits, purchase, verify, stopped=()=>false }) {
    if (!validAmount(cost) || cost<=0 || !validAmount(reserve) || !validAmount(budget.remaining))
        throw Error('Ungültiger Kaufplan');
    const available=Math.min(creditAmount(await readCredits()),budget.remaining);
    if (stopped()) return {status:'aborted'};
    if (!canAfford(available,cost,reserve)) return {status:'insufficient',available};
    await purchase();
    if (await verify() !== true) throw Error('Kauf nicht eindeutig bestätigt; kein erneuter Kaufversuch');
    budget.remaining=available-cost;
    return {status:'confirmed',remaining:budget.remaining};
}
