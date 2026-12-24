// Eigene Mindestquoten je Fahrzeugtyp, zusätzlich zu den Spielanforderungen.
const validKey = key => typeof key === 'string' && key.length <= 160 && key.trim() === key &&
    key.length > 0 && !/[\x00-\x1f\x7f]/.test(key);

export function hasAdditionalTrainings(pref) {
    const value = pref?.additionalTrainings;
    return value !== undefined && (!Array.isArray(value) || value.length > 0);
}

export function additionalTrainings(value, target = Infinity) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw Error('Eigene Ausbildungsquoten ungültig');
    const seen = new Set();
    const result = value.map(rule => {
        const min = typeof rule?.min === 'string' && /^\d+$/.test(rule.min) ? Number(rule.min) : rule?.min;
        if (!validKey(rule?.key) || seen.has(rule.key) || !Number.isSafeInteger(min) || min < 1)
            throw Error('Eigene Ausbildungsquoten müssen eindeutige Ausbildungen und positive ganze Anzahlen enthalten');
        seen.add(rule.key);
        return {key:rule.key,min};
    });
    if (result.reduce((sum,r)=>sum+r.min,0)>target) throw Error('Eigene Ausbildungsquoten überschreiten die Soll-Besatzung');
    return result;
}

// Technische Schlüssel stammen aus staff.training. Anzeigenamen nur dann
// übernehmen, wenn die Zuordnung innerhalb derselben Abteilung eindeutig ist.
// Keine Zuordnung anhand der Reihenfolge oder erfundener Ausbildungsschlüssel.
export function trainingCatalog(vehicleMeta) {
    const names = new Map();
    const sig = r => r && typeof r === 'object' && !Array.isArray(r) &&
        Object.keys(r).every(k=>k==='all'||k==='min') &&
        (!('all' in r)||typeof r.all==='boolean') && (!('min' in r)||Number.isSafeInteger(r.min)) &&
        ('all' in r || 'min' in r) ? JSON.stringify([r.all===true,r.min??0]) : null;
    for (const meta of Object.values(vehicleMeta??{})) {
        for (const [dept,group] of Object.entries(meta?.staff?.training??{})) {
            if (!group || typeof group!=='object' || Array.isArray(group)) continue;
            const official = Object.entries(group).filter(([key,rule])=>validKey(key)&&sig(rule)!==null);
            const schooling = meta.schooling?.[dept];
            const display = schooling && typeof schooling==='object' && !Array.isArray(schooling) ? Object.entries(schooling) : [];
            for (const [key,rule] of official) {
                if (!names.has(key)) names.set(key,new Set());
                const same = sig(rule);
                const matches = display.filter(([name,r])=>name.trim()&&sig(r)===same);
                if (matches.length===1 && official.filter(([,r])=>sig(r)===same).length===1) names.get(key).add(matches[0][0]);
            }
        }
    }
    return [...names].map(([key,labels])=>({key,label:labels.size===1?[...labels][0]:key})).sort((a,b)=>
        a.label.localeCompare(b.label,'de')||a.key.localeCompare(b.key,'de'));
}

// Gleiche Ausbildung: höhere Mindestquote, niemals Pflichtquote abschwächen.
// Verschiedene Mindestquoten verwenden weiterhin getrennte Besatzungsplätze.
export function mergeAdditionalTrainings(official, extra) {
    const merged = new Map(official.map(r=>[r.key,{...r}]));
    for (const {key,min} of extra) {
        const base = merged.get(key)??{key,all:false,min:0};
        merged.set(key,{...base,min:Math.max(base.min,min)});
    }
    return [...merged.values()];
}
