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

// LSSM /de_DE/schoolings: Schule -> [{key,caption,...}]. Der technische
// Schlüssel ist bereits die ID im Personalbestand; keine Namensheuristik.
export function trainingCatalog(schoolings) {
    if (!schoolings || typeof schoolings!=='object' || Array.isArray(schoolings)) throw Error('Lehrgangskatalog ungültig');
    const schools = new Map();
    for (const [school, entries] of Object.entries(schoolings)) {
        if (!school.trim() || !Array.isArray(entries)) throw Error('Lehrgangskatalog ungültig');
        const lessons = new Map();
        for (const entry of entries) {
            if (!validKey(entry?.key) || typeof entry.caption!=='string' || !entry.caption.trim() || lessons.has(entry.key))
                throw Error('Lehrgangskatalog enthält ungültige oder doppelte Einträge');
            lessons.set(entry.key,entry.caption.trim());
        }
        schools.set(school,lessons);
    }
    if (!schools.size) throw Error('Lehrgangskatalog leer');
    return schools;
}

const smallType = {'0':'18','2':'20','6':'19'};
const normalType = {'18':'0','20':'2','19':'6'};
function stationSchoolTypes(station, buildingMeta) {
    if (!station || station.typeId==null) return null;
    const type=String(station.typeId), effective=station.small?smallType[type]??type:type;
    // Klein- und Normalwache nutzen dieselbe Schule. Nur bei fehlendem
    // Metadatenfeld aus der bekannten Gegenkategorie übernehmen.
    const groups=buildingMeta?.[effective]?.schoolingTypes ??
        buildingMeta?.[normalType[effective]??smallType[effective]]?.schoolingTypes;
    return Array.isArray(groups)&&groups.every(g=>typeof g==='string'&&g.trim())?[...new Set(groups)]:null;
}

export function stationTrainingOptions(station, buildingMeta, catalog) {
    const groups=stationSchoolTypes(station,buildingMeta);
    if (!catalog || !groups || groups.some(g=>!catalog.has(g))) return null;
    const labels=new Map();
    for(const group of groups) for(const [key,label] of catalog.get(group)){
        if(!labels.has(key)) labels.set(key,new Set());
        labels.get(key).add(label);
    }
    return labels;
}

// Vorgaben gelten je Typ übergreifend. Nur Lehrgänge anbieten, die in ALLEN
// tatsächlich vertretenen Wachenkategorien des Typs absolviert werden können.
// Eine unbekannte Wache darf nicht fälschlich das Angebot erweitern.
export function trainingOptionsForType(data, typeId, catalog) {
    const vehicles=data.vehicleByType?.get(String(typeId))??data.vehicleByType?.get(Number(typeId))??[];
    const seen=new Set();
    let common=null;
    for(const v of vehicles){
        const station=data.byBuilding.get(v.buildingId);
        if(!station) return null;
        const category=String(station.typeId)+':'+Boolean(station.small);
        if(seen.has(category))continue;
        seen.add(category);
        const options=stationTrainingOptions(station,data.buildingMeta,catalog);
        if(!options)return null;
        if(common===null) common=options;
        else for(const [key,labels] of common){
            if(!options.has(key))common.delete(key);
            else for(const label of options.get(key))labels.add(label);
        }
    }
    if(common===null)return null;
    const items=[...common].map(([key,labels])=>({key,label:[...labels].sort((a,b)=>a.localeCompare(b,'de')).join(' / ')}));
    const duplicates=new Map();
    for(const x of items)duplicates.set(x.label,(duplicates.get(x.label)??0)+1);
    // Bei identischem Namen in einer zulässigen Schule (selten) muss eine
    // sichere Auswahl weiterhin möglich sein. Normalerweise nur deutsche Namen.
    return items.map(x=>({...x,display:duplicates.get(x.label)>1?`${x.label} (${x.key})`:x.label}))
        .sort((a,b)=>a.label.localeCompare(b.label,'de')||a.key.localeCompare(b.key,'de'));
}

// Nur exakte, eindeutige Namenszuordnung innerhalb der für die Wache
// erlaubten Schulen. Keine Teilstrings oder Vermutungen über technische IDs.
export function courseKeyForStation(station, buildingMeta, catalog, course) {
    const options = stationTrainingOptions(station,buildingMeta,catalog);
    if (!options || typeof course !== 'string') return null;
    const normalize = value=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase('de');
    const name=normalize(course);
    if (!name) return null;
    const matches=[...options].filter(([,labels])=>[...labels].some(label=>normalize(label)===name));
    return matches.length===1 ? matches[0][0] : null;
}

export function trainingLabel(catalog,key) {
    const labels=new Set();
    for(const lessons of catalog?.values()??[])if(lessons.has(key))labels.add(lessons.get(key));
    return labels.size?[...labels].sort((a,b)=>a.localeCompare(b,'de')).join(' / '):null;
}

export function customTrainingError(station,buildingMeta,catalog,rules) {
    if(!rules.length)return '';
    if(!catalog)return 'Lehrgangskatalog nicht geladen – eigene Ausbildungsquote nicht überprüfbar';
    const options=stationTrainingOptions(station,buildingMeta,catalog);
    if(!options)return 'Schulzuordnung der Wache unklar – eigene Ausbildungsquote nicht überprüfbar';
    const invalid=rules.filter(r=>!options.has(r.key));
    return invalid.length?'Eigene Ausbildung an dieser Wache nicht verfügbar: '+invalid.map(r=>trainingLabel(catalog,r.key)??r.key).join(', '):'';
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
