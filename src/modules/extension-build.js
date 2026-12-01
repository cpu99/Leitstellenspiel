import { effectiveBuildingType } from '../core/building-data.js';
import { validAmount } from './expansion.js';

// Planning only. Catalog indices are NOT game purchase-route IDs.
const isSmall = id => ['18','19','20'].includes(id);
const isCell = name => name === 'Zelle';
const keyFor = (id,name) => JSON.stringify([String(id),name]);
const validId = id => /^[1-9]\d*$/.test(String(id));

export function extensionCatalog(meta, category) {
    const definitions = meta?.[category]?.extensions;
    if (!Array.isArray(definitions)) return [];
    const groups = new Map();
    definitions.forEach((definition, index) => {
        if (!definition || typeof definition.caption !== 'string' || !definition.caption.trim()) return;
        const name = definition.caption.trim();
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push({index, definition});
    });
    return [...groups].map(([name, slots]) => {
        const cells = String(category) === '19' && isCell(name);
        const limit = isSmall(String(category)) ? Math.min(slots.length, cells ? 2 : 1) : slots.length;
        const prices = slots.map(s => s.definition.credits);
        const priceKnown = prices.every(p => validAmount(p) && p > 0);
        return {
            name, category: String(category), limit,
            costMin: priceKnown ? Math.min(...prices) : null,
            costMax: priceKnown ? Math.max(...prices) : null,
            requiresLiveCheck: slots.some(s => s.definition.requiredExtensions != null &&
                (!Array.isArray(s.definition.requiredExtensions) || s.definition.requiredExtensions.length > 0)),
            catalogIndices: slots.map(s => s.index)
        };
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

// Accept raw extension objects or normalized datastore sites. Unknown status
// and duplicate identities are not silently interpreted as missing extensions.
export function extensionInventory(extensions) {
    if (!Array.isArray(extensions)) return null;
    const groups = new Map(), ids = new Set();
    for (const e of extensions) {
        const id = String(e?.type_id ?? e?.typeKey ?? '');
        const name = typeof e?.caption === 'string' ? e.caption.trim() : '';
        if (!/^\d+$/.test(id) || ids.has(id) || !name || typeof e.available !== 'boolean') return null;
        ids.add(id);
        const group = groups.get(name) ?? {built:0,pending:0};
        if (e.available) group.built++; else group.pending++;
        groups.set(name,group);
    }
    return groups;
}

export function extensionStatus(entry, inventory) {
    if (!inventory) return null;
    const {built,pending} = inventory.get(entry.name) ?? {built:0,pending:0};
    return {built,pending,missing:Math.max(0,entry.limit-built-pending)};
}

export function matchesExtensionStatus(entry, inventory, status) {
    if (status === 'all') return true;
    const s = extensionStatus(entry,inventory);
    if (!s) return false;
    return status === 'missing' ? s.missing > 0 :
        status === 'pending' ? s.pending > 0 :
        status === 'built' ? s.built > 0 : false;
}

// A cart line is a desired minimum stock at one concrete building. Re-adding
// the same line cannot create a second purchase. No write request is made here.
export function mergeExtensionCart(cart, stations, selections, meta, extensionsByBuilding) {
    const result = new Map(cart.map(x => [keyFor(x.buildingId,x.name),x]));
    const rejected = [], cartByBuilding = new Map(), catalogs = new Map();
    for (const line of result.values()) {
        if (!cartByBuilding.has(line.buildingId)) cartByBuilding.set(line.buildingId,[]);
        cartByBuilding.get(line.buildingId).push(line);
    }
    for (const station of stations) {
        const buildingId = String(station.id), category = effectiveBuildingType(station);
        const inventory = extensionInventory(extensionsByBuilding.get(buildingId));
        if (!catalogs.has(category)) catalogs.set(category,new Map(extensionCatalog(meta,category).map(e => [e.name,e])));
        const catalog = catalogs.get(category);
        const current = cartByBuilding.get(buildingId) ?? [];
        const proposed = new Map(current.map(x => [x.name,x]));
        const reject = reason => rejected.push({buildingId,reason});
        if (!validId(buildingId) || !inventory || (station.small && !isSmall(category))) {
            reject('Wachenbestand nicht eindeutig'); continue;
        }
        let invalid = false;
        for (const selection of selections) {
            const entry = catalog.get(selection.name);
            if (!entry || !validAmount(selection.target) || selection.target < 1 ||
                selection.target > entry.limit || entry.costMax === null) {
                reject('Ungültiges Erweiterungsziel: '+selection.name); invalid = true; break;
            }
            const target = Math.max(proposed.get(entry.name)?.target ?? 0, selection.target);
            const {built,pending} = extensionStatus(entry,inventory);
            const missing = Math.max(0,target-built-pending);
            if (missing === 0) continue;
            const cost = missing*entry.costMax;
            if (!validAmount(cost)) { reject('Kosten unklar'); invalid = true; break; }
            proposed.set(entry.name,{buildingId,category,center:String(station.center),
                buildingName:station.name,name:entry.name,target,missing,cost,
                requiresLiveCheck:entry.requiresLiveCheck || entry.costMin !== entry.costMax});
        }
        if (invalid) continue;
        // Count occupied and reserved slots including unfinished expansions.
        // On conflict reject this whole addition, never choose an extension
        // automatically or replace an earlier cart selection.
        if (isSmall(category)) {
            let normal = 0, cells = 0;
            const add = (name,n) => {if (category === '19' && isCell(name)) cells+=n; else normal+=n;};
            for (const [name,n] of inventory) add(name,n.built+n.pending);
            for (const line of proposed.values()) {
                const n = inventory.get(line.name) ?? {built:0,pending:0};
                add(line.name,Math.max(0,line.target-n.built-n.pending));
            }
            if (normal > 1 || cells > (category === '19' ? 2 : 0)) {
                reject('Kleinwachenlimit erreicht oder widersprüchliche Auswahl'); continue;
            }
        }
        for (const line of proposed.values()) result.set(keyFor(line.buildingId,line.name),line);
        cartByBuilding.set(buildingId,[...proposed.values()]);
    }
    const items = [...result.values()];
    const total = items.reduce((sum,line) => sum+line.cost,0);
    if (!validAmount(total)) throw Error('Ungültiges Gesamtbudget');
    return {items,rejected,total,count:items.reduce((sum,line)=>sum+line.missing,0)};
}
