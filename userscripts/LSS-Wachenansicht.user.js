// ==UserScript==
// @name         LSS Erweiterte Wachenansicht
// @license      MIT
// @version      1.2.0-dev.1
// @author       cpu99 x ChatGPT
// @icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png
// @description  Kompakte Fahrzeug-, Personal-, Ausbildungs- und Erweiterungsübersicht für einzelne Wachen.
// @namespace    cpu99
// @match        https://www.leitstellenspiel.de/buildings/*
// @match        https://leitstellenspiel.de/buildings/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/development/wachenansicht-v1.2.0/userscripts/LSS-Wachenansicht.user.js
// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/development/wachenansicht-v1.2.0/userscripts/LSS-Wachenansicht.user.js
// ==/UserScript==

/*
 * Inoffizielles, nicht kommerzielles Fanprojekt, mithilfe von ChatGPT erstellt.
 * Nutzung auf eigene Verantwortung; keine Gewähr für Funktion oder Aktualität.
 * Keine offizielle Verbindung zu Leitstellenspiel oder LSS-Manager.
 * Funktionsideen: Personalhelfer (DrTraxx), Erweiterte Wachenansicht (Allure149/Sanni).
 * Eigenständige Implementierung. Keine automatischen Schreibaktionen.
 */
(() => {
    'use strict';
    const norm = s => String(s ?? '').replace(/\s+/g,' ').trim();
    const int = n => n !== null && n !== undefined && n !== '' &&
        /^\d+$/.test(String(n)) && Number.isSafeInteger(Number(n)) ? Number(n) : null;
    const fmt = n => n == null ? '–' : n.toLocaleString('de-DE');
    const group = (items,key) => {
        const m = new Map();
        for (const x of items) { const k=key(x); if(!m.has(k)) m.set(k,[]); m.get(k).push(x); }
        return m;
    };
    const types = new Set([0,2,5,6,9,11,12,13,15,17,18,19,20,21,24,25,26,28,29]);
    const schoolTypes = new Set([1,3,8,10,27]);
    function relevantSchoolTypes(type){
        const groups={1:[0,18],3:[2,5,12,15,20,21,25],8:[6,11,13,17,19,24,29],10:[9],27:[26,28]};
        return Object.keys(groups).map(Number).filter(k=>groups[k].includes(Number(type)));
    }
    const schoolSelection=(list,type)=>list.filter(x=>relevantSchoolTypes(type).includes(Number(x.building_type)));
    const category = b => {const t=int(b?.building_type);return b?.small_building===true?({0:18,2:20,6:19}[t]??t):t;};
    const phase = b => b.hiring_automatic===true?'auto':
        b.hiring_automatic===false&&int(b.hiring_phase)!==null?(int(b.hiring_phase)>0?'manual':'off'):'unknown';
    function countdown(ms, now=Date.now()) {
        const s=Math.max(0,Math.ceil((ms-now)/1000));
        return (Math.floor(s/86400)?Math.floor(s/86400)+' T ':'')+
            [Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
    }
    function clockDisplay(text,end,now=Date.now()){
        const native=norm(text);
        // Preserve the game's wording where it provides an actual duration.
        // A raw initial "0" is not a useful countdown.
        if(native&&!/^(?:0|[-–—]+)$/.test(native))return native.replace(/^(\d+)\s*T\s+(?=\d\d:)/i,(_,n)=>n+' '+(n==='1'?'Tag':'Tage')+' · ');
        if(end!==null&&end!==undefined)return countdown(end,now).replace(/^(\d+)\s*T\s+/i,(_,n)=>n+' '+(n==='1'?'Tag':'Tage')+' · ');
        return 'Restzeit nicht verfügbar';
    }
    function timestamp(value) {
        if(typeof value==='number' || /^\d{10,13}$/.test(String(value))) {
            const n=Number(value); if(n>=1000000000&&n<10000000000)return n*1000;
            if(n>=1000000000000&&n<10000000000000)return n;
        }
        if(typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
            const n=Date.parse(value); if(Number.isFinite(n))return n;
        }
        return null;
    }
    const extState = e => e.available===true ? (e.enabled===true?'Aktiv':e.enabled===false?'Deaktiviert':'Gebaut') :
        e.available===false?'Im Bau / Warteschlange':'Unklar';
    function levelCosts(b,meta) {
        const m=meta?.[category(b)], current=int(b.level), max=int(m?.maxLevel), prices=m?.levelPrices?.credits;
        if(current===null||max===null||current>max||max>100||!Array.isArray(prices)||prices.length<max||
            prices.slice(0,max).some(p=>int(p)===null||Number(p)<=0))return null;
        return {current,max,invested:prices.slice(0,current).reduce((s,p)=>s+Number(p),0),
            remaining:prices.slice(current,max).reduce((s,p)=>s+Number(p),0)};
    }
    function capacity(v,m) {
        if(!m)return null;
        if(m.isTrailer===true||m.isSwapBody===true||m.isRollOffContainer===true)return 0;
        const max=int(m.staff?.max??m.maxPersonnel), override=int(v.max_personnel_override);
        if(max===null)return null;
        if(v.max_personnel_override!=null&&override===null)return null;
        return override>0&&override<=max?override:max;
    }
    // Maximalbesatzung aller vorhandenen Fahrzeuge, ohne Sollwerte oder FMS-Filter.
    function staffingRequirement(vehicles,meta){
        if(!Array.isArray(vehicles)||!meta)return null;
        let total=0,unknown=0;
        for(const v of vehicles){
            const m=meta[v.vehicle_type], max=capacity(v,m),override=v.max_personnel_override;
            if(max===null){unknown++;continue;}
            if(max===0&&(m.isTrailer===true||m.isSwapBody===true||m.isRollOffContainer===true))continue;
            const min=int(m.staff?.min??m.minPersonnel);
            if(override!=null&&(int(override)===null||int(override)===0||(min!==null&&int(override)<min))){unknown++;continue;}
            total+=max;
        }
        return {total,unknown};
    }
    // Same index mapping as the dashboard; never guess type_id == route index.
    function extensionToggleSpec(building,meta,name,state){
        if(!/^[1-9]\d*$/.test(String(building?.id??''))||!Array.isArray(building.extensions)||!name||!['Aktiv','Deaktiviert'].includes(state))return null;
        const defs=meta?.[building.building_type]?.extensions;
        if(!Array.isArray(defs))return null;
        const matches=defs.map((m,i)=>({m,i})).filter(({m})=>m&&String(m.caption)===name);
        const owned=building.extensions.filter(x=>String(x?.caption)===name);
        if(matches.length!==1||owned.length!==1)return null;
        const x=owned[0],typeKey=String(x.type_id??'');
        if(!/^\d+$/.test(typeKey)||building.extensions.filter(e=>String(e?.type_id)===typeKey).length!==1||
            x.available!==true||typeof x.enabled!=='boolean'||x.enabled!==(state==='Aktiv'))return null;
        return {buildingId:String(building.id),buildingType:category(building),caption:name,typeKey,metaIndex:matches[0].i,enabled:x.enabled};
    }
    function inspectToggleState(payload,spec){
        const list=Array.isArray(payload)?payload:payload?.result;
        const matches=Array.isArray(list)?list.filter(x=>String(x?.id)===spec.buildingId):[];
        if(matches.length!==1||category(matches[0])!==spec.buildingType||!Array.isArray(matches[0].extensions))throw Error('Wache oder Erweiterungsdaten nicht bestätigt');
        const entries=matches[0].extensions.filter(x=>String(x?.type_id)===spec.typeKey);
        if(entries.length!==1||String(entries[0].caption)!==spec.caption||
            matches[0].extensions.filter(x=>String(x?.caption)===spec.caption).length!==1||
            entries[0].available!==true||typeof entries[0].enabled!=='boolean')throw Error('Erweiterung nicht eindeutig oder noch im Bau');
        return entries[0].enabled;
    }
    async function executeExtensionToggle(spec,io){
        if(!spec||!Number.isInteger(spec.metaIndex)||spec.metaIndex<0||typeof spec.enabled!=='boolean')throw Error('Erweiterungsindex nicht eindeutig');
        if(await io.read()!==spec.enabled)throw Error('Erweiterungsstatus hat sich geändert');
        // Exactly one write. Read-only retries after the write; never repeat a toggle.
        let postError=null;try{await io.post();}catch(e){postError=e;}
        for(let i=0;i<3;i++){
            // Confirm immediately; only back off if the preceding read was stale.
            if(i>0)await io.wait();
            if(await io.read()===!spec.enabled){
                if(postError)throw Error('Status geändert, aber Server meldete einen Fehler: '+postError.message);
                return true;
            }
        }
        throw Error('Erweiterungsstatus nicht bestätigt'+(postError?' · '+postError.message:''));
    }
    function applyConfirmedExtension(building,spec,enabled){
        if(enabled!==!spec.enabled||inspectToggleState([building],spec)!==spec.enabled)throw Error('Lokaler Erweiterungszustand nicht eindeutig');
        return {...building,extensions:building.extensions.map(x=>String(x.type_id)===spec.typeKey?{...x,enabled}:x)};
    }
    // Native credit offer parser adapted from the dashboard's purchase API.
    const buyOffers=(()=>{
        function creditAmount(value){const n=int(value);if(n===null)throw Error('Ungültiger Creditbetrag');return n;}
function parseCreditLinkText(text) {
    const label=text.trim().replace(/\s+/g,' ');
    // Explizite, ganzzahlige Creditpreise in üblichen Button-Beschriftungen.
    // Mehrdeutige Beträge und Coins bleiben unzulässig.
    const amount='(\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?: \\d{3})+|\\d+)';
    const match=label.match(new RegExp('^(?:Credits?\\s*:?\\s*)?'+amount+'(?:\\s+Credits?)?
        const needs=new Map();let unknown=0;
        for(const v of vehicles) {
            const m=meta?.[v.vehicle_type], max=capacity(v,m);
            if(!m||max===null){unknown++;continue;}
            if(max===0){
                // Anhänger können zusätzliche Regeln für das Zugfahrzeug besitzen.
                if(Object.values(m.staff?.training??{}).some(g=>Object.keys(g??{}).length))unknown++;
                continue;
            }
            const tree=m.staff?.training;
            if(tree==null&&Object.values(m.schooling??{}).some(g=>Object.keys(g??{}).length)){unknown++;continue;}
            const groups=Object.values(tree??{}).map(g=>Object.entries(g??{}).sort(([a],[b])=>a.localeCompare(b)));
            if(groups.some(g=>JSON.stringify(g)!==JSON.stringify(groups[0]))){unknown++;continue;}
            const local=[];
            for(const [k,r] of groups[0]??[]) {
                if(!r||typeof r!=='object'||Object.keys(r).some(x=>!['min','all'].includes(x))||
                    ('all'in r&&typeof r.all!=='boolean')||('min'in r&&int(r.min)===null)||
                    (!('min'in r)&&typeof r.all!=='boolean')){local.length=0;unknown++;break;}
                const n=r.all===true?max:Math.max(1,int(r.min)??0);
                if(n>max){local.length=0;unknown++;break;}
                local.push([k,n]);
            }
            for(const [k,n] of local)needs.set(k,(needs.get(k)??0)+n);
        }
        return {needs,unknown};
    }
    function summarizePeople(persons) {
        const trained=new Map(),learning=new Map(),names=new Map(),combinations=new Map();
        let unbound=0,untrained=0,inClass=0;
        for(const p of persons){
            if(!p.bound)unbound++;
            if(!p.keys.length)untrained++;
            if(p.course){inClass++;learning.set(p.course,(learning.get(p.course)??0)+1);}
            const label=p.labels.length?p.labels.join(', '):'Ohne Ausbildung';
            const c=combinations.get(label)??{count:0,unbound:0,learning:0};
            c.count++;if(!p.bound)c.unbound++;if(p.course)c.learning++;
            combinations.set(label,c);
            for(const k of new Set(p.keys))trained.set(k,(trained.get(k)??0)+1);
            // Nur eine eindeutige Einzelqualifikation für Namenszuordnung nutzen.
            if(p.keys.length===1&&p.labels.length===1){
                const k=p.keys[0],name=p.labels[0];
                if(!names.has(k))names.set(k,name);else if(names.get(k)!==name)names.set(k,null);
            }
        }
        return {trained,learning,names,combinations,unbound,untrained,inClass};
    }
    async function readSchools(read, origin, progress=()=>{}, limit=2000) {
        let url='/api/v2/buildings?limit='+limit, total=null, count=0;
        const seen=new Set(), pages=new Set(), schools=[];
        while(url){
            if(pages.size>=10000||pages.has(url))throw Error('Wiederholte oder zu viele API-Seiten');
            pages.add(url);progress(pages.size,count,total);
            const payload=await read(url), list=Array.isArray(payload)?payload:payload?.result;
            if(!Array.isArray(list))throw Error('Unerwartetes Gebäude-API-Format');
            const paging=payload.paging??payload.pagination??{};
            if(paging.count_total!=null){
                const n=int(paging.count_total);
                if(n===null||(total!==null&&total!==n))throw Error('Gebäudebestand hat sich geändert');
                total=n;
            }
            for(const x of list){
                const key=String(x?.id??'');
                if(!/^[1-9]\d*$/.test(key)||seen.has(key))throw Error('Ungültige oder doppelte Gebäude-ID');
                seen.add(key);count++;
                if(schoolTypes.has(Number(x.building_type)))schools.push({id:key,caption:norm(x.caption),building_type:Number(x.building_type),leitstelle_building_id:x.leitstelle_building_id??null});
            }
            const next=paging.next_page;
            if(next){
                if(typeof next!=='string'||!list.length)throw Error('Ungültige API-Folgeseite');
                const u=new URL(next,origin);
                if(u.origin!==origin||!/^\/api\/v2\/buildings(?:\.json)?$/.test(u.pathname))throw Error('Ungültiger API-Seitenverweis');
                url=u.pathname+u.search;
            }else{
                url=null;
                if(total===null&&list.length>=limit)throw Error('Vollständigkeit der Gebäudeliste nicht prüfbar');
            }
            if(total!==null&&(count>total||(!url&&count!==total)))throw Error('Gebäudeliste unvollständig');
        }
        progress(pages.size,count,total);
        return schools;
    }
    function findPanelMount(doc,heading,isPersonnel){
        if(!isPersonnel){
            const nav=[...doc.querySelectorAll('.nav-tabs')].find(n=>
                [...n.querySelectorAll('a[href]')].some(a=>/#(?:ausbauten|fahrzeuge)(?:$|[-_])/i.test(a.getAttribute('href')??'')||/^(Fahrzeuge|Erweiterungen)$/.test(norm(a.textContent))));
            if(nav)return {node:nav,before:true};
        }
        const table=doc.querySelector(isPersonnel?'#personal_table':'#vehicle_table');
        if(table)return {node:table.closest('.table-responsive')??table,before:true};
        const info=[...doc.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Personal|Stufe|Einsatzbereitschaft|Fahrzeuge)\s*:/i.test(norm(dt.textContent))));
        return info?{node:info,before:false}:{node:heading.parentElement??heading,before:false};
    }
    function crewTextNode(cell){
        const nodes=[...cell.childNodes].filter(n=>n.nodeType===3&&norm(n.textContent));
        return nodes.length===1&&/^\d+$/.test(norm(nodes[0].textContent))?nodes[0]:null;
    }
    const verification = (() => {
// Nur lesend. Der Cache enthält keine Personennamen oder Personal-IDs.
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const normalized = s => String(s ?? '').trim();
const idValid = id => /^\d+$/.test(String(id));
const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
// Alte Wachen-Schätzungen nicht als neue Einzelprüfungen übernehmen.
const KEY = 'personnel_assignment_verification_v2';

function verificationSignature(v, station) {
    return JSON.stringify([v.buildingId, v.typeId, v.name, v.assignedPersonnel,
        v.maxPersonnelOverride, station?.personal, station?.vehicles]);
}
function verificationEntry(v, station, cache, now = Date.now()) {
    const e = cache?.[v.id];
    if (!station || !e || !validCount(e.at) || e.at > now || now - e.at >= VERIFICATION_TTL ||
        e.signature !== verificationSignature(v, station)) return null;
    return validCount(e.count) || (e.count === null && e.ambiguous === true) ? e : null;
}
// Eine vollständig geladene Wache liefert auch eindeutige Bindungen außerhalb
// des Filters. Nur diese Ergebnisse wiederverwenden; nie zusätzliche Einzelabrufe.
function cacheBuildingBindings(cache, vehicles, station, bindings, selectedIds, now = Date.now()) {
    const selected = new Set(selectedIds.map(String));
    for (const v of vehicles) {
        const id = String(v.id), result = bindings.get(id);
        if (!result) continue;
        if (result.ambiguous && !selected.has(id)) continue;
        if (!validCount(result.count) && !(result.count === null && result.ambiguous === true)) continue;
        const {stopVerification, ...entry} = result;
        if (stopVerification) continue;
        cache[id] = {...entry, at:now, signature:verificationSignature(v,station)};
    }
}
function loadVerificationCache() {
    const raw = GM_getValue(KEY, {}) || {};
    const cache = Object.create(null);
    for (const [id,e] of Object.entries(raw)) {
        if (idValid(id) && e && validCount(e.at) && Date.now() - e.at < VERIFICATION_TTL && e.at <= Date.now()) cache[id] = e;
    }
    return cache;
}
function saveVerificationCache(cache) {
    GM_setValue(KEY, cache);
}

// Gleiche Namen sind nur dann auflösbar, wenn es insgesamt keine Bindung gibt.
// Die gesamte Fahrzeugliste ist notwendig, auch ignorierte Fahrzeuge zählen mit.
function resolveBuildingBindings(vehicles, persons) {
    const names = new Map(), counts = new Map(), ids = new Set(), personIds = new Set();
    for (const v of vehicles) {
        const name = normalized(v.caption);
        if (!idValid(v.id) || ids.has(String(v.id)) || !name) throw Error('Fahrzeugliste unvollständig oder ungültig');
        ids.add(String(v.id));
        names.set(name, (names.get(name) ?? 0) + 1);
    }
    for (const p of persons) {
        if (!idValid(p.id) || personIds.has(String(p.id)) || typeof p.bound !== 'string') throw Error('Personalliste unvollständig oder ungültig');
        personIds.add(String(p.id));
        const name = normalized(p.bound);
        if (!name) continue;
        if (!names.has(name)) throw Error('Personalbindung passt zu keinem Fahrzeugnamen');
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return new Map(vehicles.map(v => {
        const name = normalized(v.caption), count = counts.get(name) ?? 0;
        return [String(v.id), names.get(name) === 1 || count === 0 ? { count } : { count:null, ambiguous:true }];
    }));
}

function parsePersonnelTable(doc, expectedCount, detailed = false) {
    const table = doc.querySelector('#personal_table');
    if (!table || !validCount(expectedCount)) throw Error('Personaltabelle oder Vergleichszahl fehlt');
    const headers = [...table.querySelectorAll('thead th')].map(th => normalized(th.textContent));
    if (headers[2] !== 'Ausbildung' || headers[3] !== 'Gebunden an' || headers[4] !== 'Status') throw Error('Unbekannter Aufbau der Personaltabelle');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const persons = [...table.querySelectorAll('tbody tr')].map(row => {
        const id = row.querySelector('input.personal-delete-checkbox')?.value;
        if (!idValid(id) || !row.cells[3]) throw Error('Personalzeile nicht eindeutig lesbar');
        const person = {id, bound: normalized(row.cells[3].textContent)};
        if (detailed) {
            let trainings;
            try { trainings = JSON.parse(row.getAttribute('data-filterable-by')); } catch { /* unbekannt */ }
            if (!Array.isArray(trainings) || trainings.some(k => typeof k !== 'string' || !k.trim()) ||
                !row.cells[4]) throw Error('Ausbildung oder Personalstatus nicht eindeutig lesbar');
            person.trainings = [...new Set(trainings)];
            person.available = normalized(row.cells[4].textContent) === 'Verfügbar';
        }
        return person;
    });
    if (persons.length !== expectedCount) throw Error(`Personaltabelle: ${persons.length} statt ${expectedCount} Personen (Daten neu laden)`);
    return persons;
}

// Die sichtbare #count_personal-Anzeige startet im Roh-HTML mit 0.
// Die fahrzeugspezifische Klasse .btn-assigned ist bereits im HTML enthalten.
// Gegen die zuvor geladene Personalliste prüfen, damit eine leere/andere Seite
// niemals als 0 zugewiesene Personen durchgeht.
function parseVehicleAssignments(doc, persons, caption) {
    const table = doc.querySelector('#personal_table');
    if (!table || !Array.isArray(persons)) throw Error('Fahrzeug-Personaltabelle fehlt');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const expected = new Map(persons.map(p => [String(p.id), normalized(p.bound)]));
    const rows = [...table.querySelectorAll('tbody tr')];
    if (expected.size !== persons.length || rows.length !== expected.size) throw Error(`Fahrzeug-Personaltabelle: ${rows.length} statt ${expected.size} Personen`);
    const seen = new Set(), assigned = new Set();
    let markers = 0;
    for (const row of rows) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const ids = new Set(attrs.map(el => el.getAttribute('personal_id')));
        const [id] = ids;
        if (ids.size !== 1 || !idValid(id) || !expected.has(id) || seen.has(id)) throw Error('Personal-ID auf Fahrzeugseite fehlt, ist doppelt oder unbekannt');
        seen.add(id);
        const buttons = row.querySelectorAll('.btn-assigned');
        if (buttons.length > 1) throw Error('Mehrere Zuweisungsmarkierungen in einer Personalzeile');
        if (!buttons.length) continue;
        markers++;
        if (expected.get(id) !== normalized(caption)) throw Error('Fahrzeugbindung widerspricht der Personalübersicht');
        assigned.add(id);
    }
    if (table.querySelectorAll('.btn-assigned').length !== markers) throw Error('Zuweisungsmarkierungen nicht eindeutig Personalzeilen zugeordnet');
    return assigned;
}

// Nur angeforderte, wirklich uneindeutige Fahrzeuge einzeln laden.
// Bei vollständig geprüften Namensgruppen müssen die Personalmengen exakt
// aufgehen; ein widersprüchliches Ergebnis bleibt bewusst ungeklärt.
async function resolveAmbiguousBindings(bindings, vehicles, persons, vehicleIds, readVehicle, shouldStop = () => false, forceIndividual = false) {
    const selected = new Set(vehicleIds.map(String));
    if (forceIndividual) for (const id of selected) if (bindings.has(id)) bindings.set(id,{count:null,ambiguous:true,error:'Einzelprüfung noch nicht abgeschlossen'});
    const groups = new Map();
    for (const v of vehicles) {
        if (!forceIndividual && !bindings.get(String(v.id))?.ambiguous) continue;
        const name = normalized(v.caption);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(v);
    }
    for (const [name, group] of groups) {
        if (shouldStop()) break;
        const targets = group.filter(v => selected.has(String(v.id)));
        if (!targets.length) continue;
        const confirmed = new Map();
        let stop = false;
        for (const v of targets) {
            if (shouldStop()) break;
            const id = String(v.id);
            try {
                confirmed.set(id, await readVehicle(v));
            } catch (e) {
                bindings.set(id, {count:null, ambiguous:true, error:e.message, stopVerification:!!e.stopVerification});
                if (e.stopVerification) { stop = true; break; }
            }
        }
        const expected = new Set(persons.filter(p => normalized(p.bound) === name).map(p => String(p.id)));
        const used = new Set();
        let conflict = false;
        for (const ids of confirmed.values()) for (const id of ids) {
            if (!expected.has(id) || used.has(id)) conflict = true;
            used.add(id);
        }
        const missing = confirmed.size === group.length && used.size !== expected.size;
        // Bei einer ausdrücklich angeforderten Fahrzeugprüfung haben die
        // eindeutigen IDs der Zuweisungsseite Vorrang vor zu hohen Wachenwerten.
        // Nicht bestätigte Personen bleiben im Snapshot gebunden und werden
        // nie als frei eingeplant. Fremde IDs/Doppelbindungen bleiben Fehler.
        if (missing && !forceIndividual) conflict = true;
        for (const [id, ids] of confirmed) bindings.set(id, conflict
            ? {count:null, ambiguous:true, error:'Einzelprüfungen widersprechen den Personalbindungen der Wache'}
            : {count:ids.size, source:'vehicle', ...(missing ? {warning:'Fahrzeugseite weicht von Wachen-Personalliste ab; nicht bestätigte Bindungen bleiben reserviert'} : {})});
        if (stop) break;
    }
    return bindings;
}

async function get(url, json = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
        const response = await fetch(url, {cache:'no-store', credentials:'same-origin', signal:controller.signal});
        if (!response.ok || response.redirected) {
            const error = Error(`Abruf fehlgeschlagen (HTTP ${response.status}${response.redirected ? ', Weiterleitung' : ''})`);
            error.stopVerification = response.redirected || [401,403,429].includes(response.status) || response.status >= 500;
            throw error;
        }
        return await (json ? response.json() : response.text());
    } catch (error) {
        // Network, timeout or malformed JSON can be systemic; do not hammer other Wachen.
        if (error.stopVerification === undefined) error.stopVerification = true;
        throw error;
    } finally { clearTimeout(timer); }
}
const verificationPause = () => new Promise(resolve => setTimeout(resolve, 450));
// Bestandsidentität und Kapazität prüfen, nicht den veränderlichen API-Personalzähler.
// Die aktuellen Bindungen werden anschließend aus den Personaltabellen ermittelt.
// Auch eigene bestätigte POSTs dürfen den nächsten Wachenabruf nicht blockieren.
function assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta = {}) {
    // Fehlender Override und expliziter Standard sind dieselbe Kapazität.
    const effectiveCapacity = (override, type) => {
        const max = vehicleMeta[type]?.staff?.max ?? vehicleMeta[type]?.maxPersonnel;
        return override === null && validCount(max) && max > 0 ? max : override;
    };
    const old = new Map(loadedVehicles.map(v => [String(v.id), v]));
    const freshIds = new Set(fresh.map(v => String(v.id)));
    if (old.size !== loadedVehicles.length || freshIds.size !== fresh.length ||
        fresh.length !== old.size || fresh.length !== station.vehicles || fresh.some(v => {
            const previous = old.get(String(v.id));
            return !idValid(v.id) || !previous || String(v.building_id) !== String(station.id) ||
                normalized(v.caption) !== normalized(previous.name) ||
                String(v.vehicle_type) !== String(previous.typeId) ||
                effectiveCapacity(v.max_personnel_override == null ? null : Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1, v.vehicle_type) !==
                effectiveCapacity(previous.maxPersonnelOverride, previous.typeId);
        })) throw Error('Fahrzeugbestand hat sich geändert (Daten neu laden)');
}
async function verifyBuilding(station, loadedVehicles, {vehicleIds = [], shouldStop = () => false, detailed = false, vehicleMeta = {}, forceIndividual = false} = {}) {
    if (!idValid(station.id)) throw Error('Ungültige Wachen-ID');
    const id = station.id;
    const list = await get(`/api/v2/buildings/${id}/vehicles`, true);
    if (!Array.isArray(list.result) || list.paging?.next_page) throw Error('Fahrzeugliste nicht vollständig auf einer Seite');
    const fresh = list.result;
    assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta);
    await verificationPause();
    const html = await get(`/buildings/${id}/personals`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const persons = parsePersonnelTable(doc, station.personal, detailed);
    const bindings = resolveBuildingBindings(fresh, persons);
    const individual = new Map();
    await resolveAmbiguousBindings(bindings, fresh, persons, vehicleIds, async v => {
        await verificationPause();
        if (shouldStop()) throw Error('Prüfung abgebrochen');
        const html = await get(`/vehicles/${v.id}/zuweisung`);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const ids = parseVehicleAssignments(doc, persons, v.caption);
        individual.set(String(v.id), ids);
        return ids;
    }, shouldStop, forceIndividual);
    if (!detailed) return bindings;
    const byName = new Map();
    for (const p of persons) {
        if (!p.bound) continue;
        if (!byName.has(p.bound)) byName.set(p.bound, []);
        byName.get(p.bound).push(p);
    }
    const byId = new Map(persons.map(p => [String(p.id), p]));
    const crew = new Map();
    for (const v of fresh) {
        const key = String(v.id), result = bindings.get(key);
        if (!result || result.ambiguous) continue;
        const members = result.source === 'vehicle'
            ? [...individual.get(key)].map(pid => byId.get(pid))
            : (byName.get(normalized(v.caption)) ?? []);
        if (members.length === result.count && members.every(Boolean)) crew.set(key, members);
    }
    return {bindings, crew, persons, vehicles: fresh};
}

return { VERIFICATION_TTL, verificationSignature, verificationEntry, cacheBuildingBindings, loadVerificationCache, saveVerificationCache, resolveBuildingBindings, parsePersonnelTable, parseVehicleAssignments, resolveAmbiguousBindings, verificationPause, assertSameVehicleInventory, verifyBuilding };
})();
    const assignment = (() => {
// Rein lesender Soll-Ist-Vergleich. Keine Netzwerk- oder Schreibzugriffe.
const { verificationEntry } = verification;
const integer = value => Number.isSafeInteger(value) && value >= 0;

function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true ||
        meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
}

// A named training is relevant even if the API reports min:0 or all:false.
// Only a genuinely empty tree is safe to skip; malformed data stays visible.
function emptyTrainingTree(tree) {
    if (tree == null) return true;
    if (typeof tree !== 'object' || Array.isArray(tree)) return false;
    return Object.values(tree).every(group => group && typeof group === 'object' && !Array.isArray(group) &&
        Object.keys(group).length === 0);
}
function definitelyNoTraining(meta) {
    return !!meta && emptyTrainingTree(meta.staff?.training) && emptyTrainingTree(meta.schooling);
}

// Only units actually present at the station can cause a local exception.
// Unknown compatible tractor types still require fresh inspection at that
// station, but no longer disable the filter across the entire account.
// Do not assume a cached coupling is current; the planner checks live links.
function localTrainingSkips(data) {
    const noTraining = new Set(Object.entries(data.vehicleMeta).filter(([id,m])=>String(id)!=='173' && definitelyNoTraining(m)).map(([id])=>String(id)));
    const byStation = new Map();
    const fleet = data.compactVehicles;
    if (!Array.isArray(fleet)) return () => false;
    for (const v of fleet) {
        const m = data.vehicleMeta[v.typeId];
        if (m && (!(m.isTrailer || m.isSwapBody || m.isRollOffContainer) || noTraining.has(String(v.typeId)))) continue;
        let risk = byStation.get(String(v.buildingId));
        if (!risk) { risk={unknown:false,types:new Set()}; byStation.set(String(v.buildingId),risk); }
        if (!m || !Array.isArray(m.tractiveVehicles) || !m.tractiveVehicles.length ||
            m.tractiveVehicles.some(id=>!/^\d+$/.test(String(id)))) risk.unknown=true;
        else for (const id of m.tractiveVehicles) risk.types.add(String(id));
    }
    return v => {
        const risk = byStation.get(String(v.buildingId));
        return noTraining.has(String(v.typeId)) && !risk?.unknown && !risk?.types.has(String(v.typeId));
    };
}

function assignmentTypes(data) {
    const skippable = localTrainingSkips(data);
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const meta = data.vehicleMeta[id];
        const bounds = personnelBounds(meta);
        return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds, globalSkip: vehicles.length > 0 && vehicles.every(skippable) }] : [];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentTarget(value, bounds) {
    if (bounds.min === bounds.max || value === '' || value == null) return bounds.max;
    const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    return integer(n) && n >= bounds.min && n <= bounds.max ? n : null;
}

function assignmentRow(v, station, meta, pref = {}) {
    const min = meta?.staff?.min ?? meta?.minPersonnel;
    const max = meta?.staff?.max ?? meta?.maxPersonnel;
    if (meta?.isTrailer === true || meta?.isSwapBody === true || meta?.isRollOffContainer === true ||
        (min === 0 && max === 0)) return null;
    const row = { v, station, target: null, status: 'unknown' };
    const bounds = personnelBounds(meta);
    if (!bounds) return { ...row, reason: !meta ? 'Fahrzeugtypdaten fehlen' :
        `Besatzungsgrenzen unklar (Min: ${min ?? 'fehlt'}, Max: ${max ?? 'fehlt'})` };
    if (pref.ignored === true) return { ...row, status: 'ignored' };
    const desired = assignmentTarget(pref.target, bounds);
    const override = v.maxPersonnelOverride;
    const reasons = [];
    if (desired === null) reasons.push('Soll-Wert ungültig');
    if (!station) reasons.push('Wache fehlt');
    const missingCount = !integer(v.assignedPersonnel);
    if (missingCount) reasons.push('Personalzähler fehlt oder ungültig');
    if (override !== null && (!integer(override) || override < bounds.min || override === 0)) {
        reasons.push(`Fahrzeugmaximum ungültig (${override === -1 ? 'API-Wert ungültig' : override ?? 'fehlt'}; Min: ${bounds.min})`);
    }
    if (reasons.length) return { ...row, target: missingCount && reasons.length === 1 ? (override === null ? desired : Math.min(desired, override)) : null, reason: reasons.join(' · ') };
    // Der individuelle Override ist eine Kapazitätsgrenze; eigene Sollwerte gelten je Typ.
    const target = override === null ? desired : Math.min(desired, override);
    return { ...row, target, status: v.assignedPersonnel < target ? 'under' :
        v.assignedPersonnel > target ? 'over' : 'equal' };
}

// Filter enthält auch vorhandene Fahrzeuge mit unklaren Metadaten.
function assignmentFilterTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const v = vehicles[0];
        const meta = data.vehicleMeta[id];
        if (!v || !assignmentRow(v, null, meta)) return [];
        return [{ id: String(id), name: meta?.caption ?? v.type ?? String(id) }];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentRows(data, prefs, { center = 'all', type = 'all', search = '', verificationCache = null, skipUntrained = false } = {}) {
    const q = search.trim().toLocaleLowerCase('de');
    const rows = [];
    const skippable = skipUntrained ? localTrainingSkips(data) : () => false;
    const indexed = type === 'all' ? null : data.vehicleByType?.get(String(type)) ?? data.vehicleByType?.get(Number(type));
    const now = Date.now();
    for (const v of indexed ?? data.compactVehicles) {
        if (type !== 'all' && String(v.typeId) !== String(type)) continue;
        const station = data.byBuilding.get(v.buildingId);
        if (center !== 'all' && station?.center !== center) continue;
        if (q && ![v.name, v.type, v.id, station?.name, station?.id].some(x =>
            String(x ?? '').toLocaleLowerCase('de').includes(q))) continue;
        const verified = verificationEntry(v, station, verificationCache, now);
        const effective = verified ? {...v, assignedPersonnel: verified.count} : v;
        let row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], skippable(v) ? {...prefs[v.typeId], ignored:true} : prefs[v.typeId]);
        if (row) {
            row = {...row, apiCount: v.assignedPersonnel, verified};
            if (verified?.warning && row.status !== 'ignored') row.reason = verified.warning;
            if (verified?.ambiguous && row.status !== 'ignored') row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : 'Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig';
            rows.push(row);
        }
    }
    return rows;
}

// Im vollständigen Prüfmodus zählen auch scheinbar volle Fahrzeuge.
// Die manuelle Prüfung ignoriert den Schnellfilter und betrachtet die Quelle.
function verificationCandidate(row, {force=false, planning=false}={}) {
    if (row.status==='ignored' || !row.station) return false;
    if (force) return true;
    if (!planning) return row.verified?.source!=='vehicle' || row.verified?.ambiguous===true;
    return ['under','over','unknown'].includes(row.status);
}

return { personnelBounds, emptyTrainingTree, definitelyNoTraining, assignmentTypes, assignmentTarget, assignmentRow, assignmentFilterTypes, assignmentRows, verificationCandidate };
})();
    const planning = (() => {
// Reine Planung. Keine Spiel-Schreibzugriffe und keine Speicherung von Personal-IDs.
const { assignmentRow, emptyTrainingTree, definitelyNoTraining } = assignment;

// staff.training enthält technische Schlüssel, schooling nur die Anzeigenamen.
// Doppelte Schlüssel verschiedener Abteilungen werden nicht doppelt gezählt.
// all gilt für jeden Sitz; unterschiedliche min-Quoten werden konservativ
// mit getrennten Personen belegt. Ein benannter Lehrgang mit min:0
// bleibt relevant (z.B. Dekon-P); wie im bisherigen Personalzuweiser
// wird dafür mindestens eine qualifizierte Person eingeplant.
function trainingRules(metaList) {
    const rules = new Map();
    for (const meta of metaList) {
        if (!meta) throw Error('Fahrzeug-/Anhängermetadaten fehlen');
        if (definitelyNoTraining(meta)) continue;
        const training = meta.staff?.training;
        if (training == null) {
            if (!emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
            continue;
        }
        if (typeof training !== 'object' || Array.isArray(training)) throw Error('Unbekannte Ausbildungsregeln');
        let group = null;
        for (const department of Object.values(training)) {
            if (!department || typeof department !== 'object' || Array.isArray(department)) throw Error('Unbekannte Ausbildungsgruppe');
            const entries = [];
            for (const [key, rule] of Object.entries(department)) {
                if (!key || !rule || typeof rule !== 'object' || Object.keys(rule).some(k => !['all','min'].includes(k)) ||
                    ('all' in rule && typeof rule.all !== 'boolean') ||
                    ('min' in rule && (!Number.isSafeInteger(rule.min) || rule.min < 0)) ||
                    (!('min' in rule) && typeof rule.all !== 'boolean')) throw Error(`Unbekannte Ausbildungsregel: ${key}`);
                entries.push({key,all:rule.all === true,min:rule.all === true ? rule.min ?? 0 : Math.max(1,rule.min ?? 0)});
            }
            entries.sort((a,b)=>a.key.localeCompare(b.key));
            if (group && JSON.stringify(group) !== JSON.stringify(entries)) throw Error('Abteilungsspezifische Ausbildungsregeln unterscheiden sich – manuell prüfen');
            group = entries;
        }
        if (!(group ?? []).length && !emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
        for (const rule of group ?? []) {
            const prior = rules.get(rule.key) ?? {key:rule.key, all:false, min:0};
            // Ob gleichartige Mindestquoten bei mehreren gekoppelten Einheiten
            // additiv gelten, ist noch nicht bestätigt. Keine Schätzung.
            if (prior.min > 0 && rule.min > 0 && !prior.all && !rule.all) throw Error(`Überlappende Anhänger-Mindestquote: ${rule.key} – manuell prüfen`);
            rules.set(rule.key,{key:rule.key,all:prior.all || rule.all,min:Math.max(prior.min,rule.min)});
        }
    }
    return [...rules.values()].filter(r => r.all || r.min > 0);
}

const qualifies = (p, keys) => keys.every(k => p.trainings.includes(k));
const unique = a => [...new Set(a)];
const byId = (a,b) => String(a.id).localeCompare(String(b.id), 'de', {numeric:true});
// Augmentierende Pfade: eine Person je Slot; frühere Slots behalten Vorrang.
function matchSlots(slots, candidates, eligible) {
    const owners = new Map(), assigned = new Map();
    // Gleiche Ausbildungsplätze haben identische Kandidatenmengen. Nur einmal
    // je Schlüsselkombination filtern, Reihenfolge und Matching bleiben identisch.
    const pools = new Map();
    const options = new Map(slots.map(s => {
        const key = JSON.stringify([...s.keys].sort());
        if (!pools.has(key)) pools.set(key,candidates.filter(p => eligible(p,s)));
        return [s,pools.get(key)];
    }));
    function visit(slot, seen) {
        for (const person of options.get(slot)) {
            if (seen.has(person.id)) continue;
            seen.add(person.id);
            const old = owners.get(person.id);
            if (!old || visit(old,seen)) {
                owners.set(person.id,slot); assigned.set(slot,person); return true;
            }
        }
        return false;
    }
    for (const slot of slots) visit(slot,new Set());
    return assigned;
}

// rows sind bereits durch Leitstelle, Typ und Suche eingeschränkt. Personen
// außerhalb dieses Filters bleiben gebunden; freie Personen werden nur einmal
// innerhalb der gesamten Wache vergeben.
function planBuilding(rows, snapshot, metaByType, prefs) {
    const {persons, crew, vehicles, bindings} = snapshot;
    const people = persons.map(p => ({...p,id:String(p.id)}));
    if (new Set(people.map(p=>p.id)).size !== people.length || people.some(p=>
        !Array.isArray(p.trainings) || typeof p.bound !== 'string' || typeof p.available !== 'boolean')) throw Error('Personaldaten unvollständig');
    const free = people.filter(p => !p.bound && p.available).sort((a,b)=>a.trainings.length-b.trainings.length || byId(a,b));
    const available = new Map(free.map(p=>[p.id,p]));
    const scarcityByKeys = new Map();
    const countQualified = keys => {
        const key=JSON.stringify([...keys].sort());
        if(!scarcityByKeys.has(key)) scarcityByKeys.set(key,free.filter(p=>qualifies(p,keys)).length);
        return scarcityByKeys.get(key);
    };
    const anyOrder = prefs.policy==='any' ? [...free].sort(byId) : free;
    const raw = new Map(vehicles.map(v=>[String(v.id),v]));
    const trailers = new Map();
    for (const v of vehicles) if (v.tractive_vehicle_id != null && Number(v.tractive_vehicle_id)>0) {
        const key = String(v.tractive_vehicle_id);
        if (!trailers.has(key)) trailers.set(key,[]);
        trailers.get(key).push(v);
    }
    const results = [], tasks = [];
    for (const r of rows) {
        const id = String(r.v.id);
        const current = crew.get(id);
        const out = {id, name:r.v.name, type:r.v.type, station:r.station?.name, current:current?.length ?? null,
            target:r.target, assignments:[], status:'blocked', reason:''};
        results.push(out);
        try {
            if (!raw.has(id)) throw Error('Fahrzeug fehlt im aktuellen Bestand');
            const meta = metaByType[r.v.typeId];
            const attached = trailers.get(id) ?? [];
            // MTW-TeSi (173): Transportfahrzeug, dessen Spiel-API ggf. nur eine
            // Mindestquote liefert. In unserer Zuweisungspolitik jeder Sollplatz
            // mit TeSi-Ausbildung; keine Änderung für MTW-TZ (40) oder Dekon.
            const rules = trainingRules([meta,...attached.map(v=>metaByType[v.vehicle_type])]);
            if (String(r.v.typeId)==='173') {
                const key='disaster_response_technology';
                const known=rules.find(rule=>rule.key===key);
                if (known) known.all=true;
                else rules.push({key,all:true,min:0});
            }
            if (prefs.skipUntrained && rules.length===0) {
                out.status='ignored'; out.reason='Ohne Ausbildungsanforderungen – global übersprungen'; continue;
            }
            if (!current || bindings.get(id)?.ambiguous) throw Error(bindings.get(id)?.error || 'Personalbindung nicht eindeutig');
            const row = assignmentRow({...r.v,assignedPersonnel:current.length},r.station,meta,prefs.types[r.v.typeId]);
            if (!row || row.status === 'ignored' || row.status === 'unknown') throw Error(row?.reason || 'Fahrzeug nicht planbar');
            out.target = row.target;
            const all = rules.filter(x=>x.all).map(x=>x.key);
            const quotas = rules.filter(x=>!x.all && x.min>0);
            if (rules.some(x=>x.min>row.target) || quotas.reduce((s,x)=>s+x.min,0)>row.target) throw Error('Soll zu niedrig für Ausbildungsanforderungen');
            if (current.length>row.target) {
                if (prefs.removeExcess!==true) throw Error('Überbesetzt – keine automatische Lösung von Bindungen');
                if (row.target<1) throw Error('Vollständiges Lösen aller Bindungen nicht unterstützt – manuell prüfen');
                // Erst alle nicht entfernbaren und alle für Pflichtquoten benötigten Personen sichern.
                // Eine Person je Mindestquoten-Slot, wie bei der Zuweisung.
                const ordered = current.map(p=>({...p,id:String(p.id)})).sort((a,b)=>
                    Number(a.available)-Number(b.available) || b.trainings.length-a.trainings.length || byId(a,b));
                const keep = new Set(ordered.filter(p=>!p.available).map(p=>p.id));
                if (ordered.some(p=>keep.has(p.id)&&!qualifies(p,all))) throw Error('Nicht verfügbares Personal ohne Pflichtausbildung – manuell prüfen');
                const eligible = ordered.filter(p=>qualifies(p,all));
                const slots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
                const matched = matchSlots(slots,eligible,(p,s)=>qualifies(p,s.keys));
                if (matched.size!==slots.length) throw Error('Ausbildungsquoten bei Entfernung nicht erfüllbar');
                for (const p of matched.values()) keep.add(p.id);
                if (keep.size>row.target || eligible.length<row.target) throw Error('Sichere Soll-Besetzung nicht möglich');
                for (const p of eligible) if (keep.size<row.target) keep.add(p.id);
                out.removals=ordered.filter(p=>!keep.has(p.id)).map(p=>({id:p.id,trainings:[...p.trainings]}));
                out.status='complete'; out.reason='Überschüssige Bindungen lösen; Soll und Ausbildungsregeln bleiben erfüllt';
                // Freigegebene Personen erst nach bestätigter Entfernung beim nächsten Lauf neu einplanen.
                continue;
            }
            if (current.some(p=>!qualifies(p,all))) throw Error('Bestehendes Personal erfüllt nicht alle Pflichtausbildungen – manuell prüfen');
            const remaining = row.target-current.length;
            const roleSlots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
            // Bestehende Mehrfachqualifikationen bevorzugt für seltene Rollen verwenden.
            roleSlots.sort((a,b)=>countQualified(a.keys)-countQualified(b.keys));
            const existing = matchSlots(roleSlots,current.map(p=>({...p,id:String(p.id)})),(p,s)=>qualifies(p,s.keys));
            const required = roleSlots.filter(s=>!existing.has(s));
            if (required.length>remaining) throw Error('Bestehende Besatzung erfüllt Mindestquoten nicht – manuell prüfen');
            const task = {out,remaining,all,rules,required,missing:[], optional:remaining-required.length};
            for (const s of required) s.task=task;
            // all:true verlangt auch für jeden übrigen Sitz diese Schlüssel.
            if (all.length) {
                for (let i=0;i<task.optional;i++) required.push({keys:all,task});
                task.optional=0;
            }
            tasks.push(task);
        } catch(e) { out.reason=e.message; }
    }
    const priority = t=>t.rules.length>1?0:t.rules.length?1:2;
    const slots = tasks.flatMap(t=>t.required);
    const scarcity = new Map(slots.map(s=>[s,countQualified(s.keys)]));
    slots.sort((a,b)=>priority(a.task)-priority(b.task)||scarcity.get(a)-scarcity.get(b)||b.keys.length-a.keys.length);
    const selected = matchSlots(slots,free,(p,s)=>qualifies(p,s.keys));
    const add = (t,p) => {t.out.assignments.push({id:p.id,trainings:[...p.trainings]}); available.delete(p.id);};
    for (const s of slots) {
        const p=selected.get(s);
        if (p) add(s.task,p); else s.task.missing.push(s.keys.join(' + '));
    }
    // Erst Pflichtqualifikationen aller ausgewählten Fahrzeuge, dann Restplätze.
    for (const t of tasks.sort((a,b)=>priority(a)-priority(b))) {
        if (!t.missing.length) for (let i=0;i<t.optional;i++) {
            const p = !t.rules.length && prefs.policy==='any'
                ? anyOrder.find(p=>available.has(p.id))
                : !t.rules.length && prefs.policy==='strict'
                    ? free.find(p=>available.has(p.id)&&p.trainings.length===0)
                    : available.values().next().value;
            if (!p) break;
            add(t,p);
        }
        const missingSeats=t.remaining-t.out.assignments.length;
        t.out.status=missingSeats?'shortage':'complete';
        const missing = new Map();
        for (const key of t.missing) missing.set(key,(missing.get(key)??0)+1);
        t.out.reason=missingSeats ? `${missingSeats} Platz/Plätze offen · ` + (missing.size ? [...missing].map(([key,n])=>`${n}× ${key} fehlt`).join(' · ') :
            !t.rules.length&&prefs.policy==='strict'?'Ungeschultes verfügbares Personal fehlt':'Verfügbares Personal fehlt') :
            t.out.assignments.length?'Soll und Ausbildungsregeln nach Plan erfüllt':'Soll und Ausbildungsregeln erfüllt';
    }
    return results;
}

return { trainingRules, planBuilding };
})();
    const execution = (() => {
// Nur explizit bestätigte Pläne ausführen. Keine automatischen Wiederholungen
// von POSTs: ein Netzwerkfehler kann trotz erfolgreicher Änderung auftreten.
const { verificationPause, parseVehicleAssignments } = verification;

const validId = id => /^\d+$/.test(String(id));
const sameSet = (a,b) => a.size===b.size && [...a].every(x=>b.has(x));
const key = p => JSON.stringify([String(p.id), [...p.trainings].sort()]);
const planActionCount = r => r.assignments.length + (r.removals?.length ?? 0);
const executable = (r, allowPartial = false) => (r.status === 'complete' || (allowPartial === true && r.status === 'shortage')) && planActionCount(r) > 0;
function sameApprovedPlan(approved, fresh, allowPartial = false) {
    return !!fresh && executable(approved,allowPartial) && executable(fresh,allowPartial) && approved.status===fresh.status &&
        String(approved.id)===String(fresh.id) && approved.current===fresh.current && approved.target===fresh.target &&
        sameSet(new Set(approved.assignments.map(key)),new Set(fresh.assignments.map(key))) &&
        approved.assignments.length===fresh.assignments.length &&
        sameSet(new Set((approved.removals??[]).map(key)),new Set((fresh.removals??[]).map(key))) &&
        (approved.removals?.length??0)===(fresh.removals?.length??0);
}

// Bei direkter Ausführung gilt die Freigabe für die gewählten Fahrzeuge,
// nicht für einen vorab erstellten Gesamtplan. Jede Wache wird frisch geplant.
function directBuildingTargets(plans, prefs, reservedPeople) {
    if(prefs.skipBlocked===false && plans.some(p=>p.status==='blocked')) throw Object.assign(Error('Blockiertes Fahrzeug – Aktion gestoppt'),{stopVerification:true});
    const targets=plans.filter(p=>executable(p,prefs.allowPartial));
    const ids=targets.flatMap(p=>[...p.assignments,...(p.removals??[])].map(person=>String(person.id)));
    if(new Set(ids).size!==ids.length || ids.some(id=>!validId(id)||reservedPeople.has(id)))
        throw Object.assign(Error('Doppelte oder ungültige Personal-ID im wachenweisen Plan – Aktion gestoppt'),{stopVerification:true});
    for(const id of ids) reservedPeople.add(id);
    return new Set(targets.map(p=>String(p.id)));
}

// URLs stammen aus der aktuellen Spielseite, nicht aus frei erzeugten Links.
function assignmentPath(href, origin, vehicleId, personId) {
    if (!href || !validId(vehicleId) || !validId(personId)) throw Error('Zuweisungslink fehlt oder ID ungültig');
    const u = new URL(href, origin);
    if (u.origin!==origin || u.username || u.password || u.search || u.hash ||
        u.pathname!==`/vehicles/${vehicleId}/zuweisungDo/${personId}`) throw Error('Unerwarteter Zuweisungslink');
    return u.pathname;
}

function inspectAssignmentPage(doc, vehicleId, persons, caption, origin) {
    // Der bestehende Parser prüft Vollständigkeit und eindeutige Personal-IDs.
    // Für den Live-Abgleich ist die tatsächliche Menge maßgeblich; die Bindungen
    // des alten Wachen-Snapshots können sich durch eigene POSTs geändert haben.
    const assigned = parseVehicleAssignments(doc, persons.map(p=>({...p,bound:caption})), caption);
    const table = doc.querySelector('#personal_table');
    const counter = doc.querySelector('#count_personal');
    const text = counter?.parentElement?.textContent ?? '';
    const caps = [...text.matchAll(/Max\.\s*Personenzahl\s*:\s*(\d+)/gi)];
    const capacity = caps.length===1 ? Number(caps[0][1]) : null;
    if (!Number.isSafeInteger(capacity) || capacity<1) throw Error('Tatsächliche Fahrzeugkapazität nicht lesbar');
    const links = new Map(), removalLinks = new Map();
    for (const row of table.querySelectorAll('tbody tr')) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const id = attrs[0]?.getAttribute('personal_id');
        const removing = assigned.has(id);
        const buttons = [...row.querySelectorAll(removing?'a.btn-assigned':'a.btn-success')];
        if (buttons.length!==1) continue;
        const button=buttons[0];
        if (button.classList.contains('disabled') || button.getAttribute('aria-disabled')==='true') continue;
        const method=button.getAttribute('data-method');
        if (method && method.toLowerCase()!=='post') continue;
        try { (removing?removalLinks:links).set(id,assignmentPath(button.getAttribute('href'),origin,vehicleId,id)); } catch { /* kein sicherer Zuweisungslink */ }
    }
    return {assigned,capacity,links,removalLinks};
}

// Nur explizit lokale Fehler dürfen übersprungen werden. Unbekannte Fehler
// und systemweite HTTP-Probleme stoppen die gesamte Ausführung.
function executionFailureScope(error, skipBlocked = true) {
    if (!skipBlocked) return 'all';
    return ['vehicle','building'].includes(error?.executionScope) ? error.executionScope : 'all';
}
const scopedError = (message, executionScope, extra={}) => Object.assign(Error(message),{executionScope,...extra});
async function request(path, options={}, before=()=>{}) {
    await verificationPause();
    before();
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),25000);
    try {
        const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
        if (!response.ok || response.redirected) throw scopedError(`HTTP ${response.status}${response.redirected?' (Weiterleitung)':''}`,
            response.redirected || [401,403,429].includes(response.status) || response.status>=500 ? 'all' : 'vehicle');
        // POST-Antwort ist keine Bestätigung der Bindung. Sie muss trotzdem
        // vollständig empfangen werden, bevor der Zustand separat gelesen wird.
        return await response.text();
    } finally { clearTimeout(timer); }
}
function vehicleExecutionIO(vehicleId, persons, caption, csrf, shouldAbort=()=>false) {
    if (!validId(vehicleId) || !csrf) throw Error('Fahrzeug-ID oder CSRF-Token fehlt');
    return {
        read: async()=>{
            const html=await request(`/vehicles/${vehicleId}/zuweisung`);
            const doc=new DOMParser().parseFromString(html,'text/html');
            // A login page or other unexpected document must not be interpreted as a vehicle error.
            if(!doc.querySelector('#personal_table')) throw scopedError('Fahrzeug-Personaltabelle fehlt – Seite/Anmeldung prüfen','all');
            try { return inspectAssignmentPage(doc,vehicleId,persons,caption,location.origin); }
            catch(e) { throw scopedError(e.message,'vehicle'); }
        },
        post: async(path)=>{
            if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});
            // Nur ein harter Abbruch verhindert weitere POSTs des laufenden Fahrzeugs.
            await request(path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-CSRF-Token':csrf,'X-Requested-With':'XMLHttpRequest'}},()=>{if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});});
        }
    };
}

// Abhängigkeiten injizierbar für Tests ohne Netzwerk. Pro POST exakt die
// Personal-ID UND die vollständige Crew-Menge bestätigen, nicht nur den Zähler.
async function executeVehiclePlan(plan, currentCrew, io, {shouldStop=()=>false,shouldAbort=()=>false,onConfirmed=()=>{},onUncertain=()=>{},allowPartial=false}={}) {
    const expected = new Set(currentCrew.map(p=>String(p.id)));
    const additions=plan.assignments.map(p=>String(p.id));
    const removals=(plan.removals??[]).map(p=>String(p.id));
    const removing=removals.length>0;
    const changes=removing?removals:additions;
    const label=removing?'Entfernung':'Zuweisung';
    const actionLinks=live=>removing?live.removalLinks:live.links;
    if (!executable(plan,allowPartial) || expected.size!==currentCrew.length || expected.size!==plan.current ||
        !Number.isSafeInteger(plan.target) || plan.target<1 || (removing && (additions.length || plan.status!=='complete' || expected.size-removals.length!==plan.target)) ||
        (!removing && (plan.status==='complete' ? expected.size+additions.length!==plan.target : expected.size+additions.length>=plan.target)) ||
        new Set(changes).size!==changes.length || changes.some(id=>!validId(id)||(removing?!expected.has(id):expected.has(id)))) throw Error('Ungültiger Zuweisungsplan');
    if (shouldStop() || shouldAbort()) return {confirmed:0,stopped:true};
    let live=await io.read(), confirmed=0;
    if (!sameSet(live.assigned,expected) || live.capacity<plan.target) throw scopedError('Besatzung oder Kapazität seit der Planung geändert','vehicle',{confirmedCount:live.assigned.size});
    // Schon vor dem ersten POST alle vorgesehenen Personen auf der Live-Seite prüfen.
    const unavailable=changes.filter(id=>!actionLinks(live)?.has(id));
    if (unavailable.length) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht entfernbar':'nicht zuweisbar'} (Personal-ID: ${unavailable.join(', ')})`,'vehicle',{confirmedCount:expected.size});
    for (const id of changes) {
        if (shouldAbort()) return {confirmed,stopped:true};
        if (!actionLinks(live)?.has(id)) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht mehr entfernbar':'nicht mehr zuweisbar'} (Personal-ID: ${id})`,'vehicle',{confirmedCount:expected.size});
        if (live.capacity<plan.target || (removing?expected.size<=plan.target:expected.size>=plan.target)) throw scopedError('Fahrzeugkapazität nicht mehr ausreichend','vehicle',{confirmedCount:expected.size});
        const next=new Set(expected); if(removing) next.delete(id); else next.add(id);
        let postError=null;
        try { await io.post(actionLinks(live).get(id)); } catch(e) { postError=e; }
        // Wenn der Schreibzugriff sicher noch nicht begonnen hat, ist keine Nachprüfung nötig.
        if (postError?.noWrite) return {confirmed,stopped:true};
        // Selbst nach Abbruch/POST-Fehler immer noch genau einmal nachsehen.
        try { live=await io.read(); } catch(e) {
            onUncertain(); throw scopedError(`${label} ${id} nicht verifizierbar: ${e.message}${postError?' · POST: '+postError.message:''}`,executionFailureScope(e)==='all'||(postError&&executionFailureScope(postError)==='all')?'all':'building');
        }
        if (!sameSet(live.assigned,next)) {
            onUncertain(); throw scopedError(`${label} ${id} nicht eindeutig bestätigt${postError?' · POST: '+postError.message:''}`,postError&&executionFailureScope(postError)==='all'?'all':'building');
        }
        if(removing) expected.delete(id); else expected.add(id); confirmed++; onConfirmed({id,count:expected.size,...(removing?{removed:true}:{})});
        if (postError) throw Object.assign(Error(`Bindung bestätigt, aber POST meldete Fehler: ${postError.message}. Ausführung vorsorglich beendet.`),{confirmedCount:expected.size});
    }
    return {confirmed,stopped:false};
}

return { planActionCount, executable, sameApprovedPlan, directBuildingTargets, assignmentPath, inspectAssignmentPage, executionFailureScope, vehicleExecutionIO, executeVehiclePlan };
})();
    function assignmentInputs(raw,meta,station,prefs){
        const compact=raw.map(v=>({id:String(v.id),typeId:String(v.vehicle_type),buildingId:String(v.building_id),
            name:String(v.caption??''),type:meta[v.vehicle_type]?.caption??String(v.vehicle_type),
            assignedPersonnel:int(v.assigned_personnel_count),maxPersonnelOverride:v.max_personnel_override==null?null:int(v.max_personnel_override)??-1}));
        const rows=compact.map(v=>assignment.assignmentRow(v,station,meta[v.typeId],prefs.types[v.typeId])).filter(Boolean);
        // API count is an optional shortcut only; otherwise use verified bindings.
        const selected=rows.filter(r=>r.status!=='ignored'&&!(prefs.skipFull&&r.status==='equal'));
        return {compact,rows:selected,skipped:rows.length-selected.length};
    }
    if(typeof module==='object'&&module.exports){
        module.exports={int,group,category,phase,countdown,timestamp,extState,levelCosts,capacity,demand,summarizePeople,readSchools,findPanelMount,crewTextNode,relevantSchoolTypes,schoolSelection,assignmentInputs,clockDisplay,staffingRequirement,extensionToggleSpec,inspectToggleState,executeExtensionToggle,applyConfirmedExtension,singleExtensionQuote,sameSingleOffer,confirmedPurchase,executeSingleExtension};return;
    }
    const match=location.pathname.match(/^\/buildings\/([1-9]\d*)(\/personals)?\/?$/);
    if(!match||document.getElementById('lss-wa-panel'))return;
    const id=match[1], isPersonnel=!!match[2];
    const heading=document.querySelector('h1[building_type], h1');
    const table=document.querySelector('#vehicle_table');
    // Schulen, Kauf-/Bearbeitungsseiten und fremde Gebäude nicht verändern.
    if(!heading||document.querySelector('form[action$="/education"]')||
        [...document.querySelectorAll('dt')].some(x=>/^Besitzer\s*:/i.test(norm(x.textContent))))return;
    const origin=location.origin;
    const linkPath = el => {try{const u=new URL(el.getAttribute('href'),origin);return u.origin===origin?u.pathname:null;}catch{return null;}};
    const ownedHint= [...document.querySelectorAll('a[href]')].some(a=>[
        '/buildings/'+id+'/edit','/buildings/'+id+'/personals','/buildings/'+id+'/active'
    ].includes(linkPath(a)));
    if(!isPersonnel&&!ownedHint&&!table)return;
    const start=performance.now();
    const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
    const button=(label,fn,cls='btn-default')=>{const n=el('button','btn btn-xs '+cls,label);n.type='button';n.addEventListener('click',fn);return n;};
    const anchor=(label,href)=>{const n=el('a','btn btn-default btn-xs',label);n.href=href;return n;};
    const style=el('style');style.textContent=
        '#lss-wa-panel{display:block;box-sizing:border-box;clear:both;width:100%;min-width:0;margin:12px 0;padding:0;border:1px solid rgba(128,128,128,.5);border-radius:4px;color:inherit;background:transparent}'+
        '#lss-wa-panel .wa-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}'+
        '#lss-wa-panel .wa-title{font-size:13px;font-weight:600;white-space:nowrap}'+
        '#lss-wa-panel .wa-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0}'+
        '.lss-wa-recruit{display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;vertical-align:middle;margin-left:12px;padding:2px 0;max-width:100%;text-align:left}'+
        '.lss-wa-recruit.wa-recruit-fallback{display:flex;margin:0;padding:7px 10px;border-top:1px solid rgba(128,128,128,.35)}'+
        '.lss-wa-recruit:empty{display:none}'+
        '.lss-wa-recruit .wa-muted{font-size:12px;opacity:.9}'+
        '.lss-wa-recruit input[type=number]{width:80px;height:26px;padding:2px 6px}'+
        '.lss-wa-recruit .btn{font-size:12px;padding:4px 8px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav{display:flex;align-items:center;gap:5px;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-nav .btn{font-size:12px;padding:5px 10px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav .wa-selected{background:#bd2529!important;color:#fff!important;border-color:#a51e22!important}'+
        '#lss-wa-panel .wa-content{padding:10px 12px;border-top:1px solid rgba(128,128,128,.35);min-width:0}'+
        '#lss-wa-panel [hidden]{display:none!important}'+
        '#lss-wa-panel table{width:100%;margin:4px 0;font-size:13px}'+
        '#lss-wa-panel td,#lss-wa-panel th{padding:6px 8px;vertical-align:middle;border-bottom:1px solid rgba(128,128,128,.2)}'+
        '#lss-wa-panel th{background:rgba(128,128,128,.12)}'+
        '#lss-wa-panel .wa-scroll{max-height:300px;overflow:auto}'+
        '#lss-wa-panel .wa-muted{opacity:.85;font-size:12px}'+
        '#lss-wa-panel .wa-status{padding:6px 10px;border-top:1px solid rgba(128,128,128,.35);font-size:12px;overflow-wrap:anywhere}'+
        '#lss-wa-panel .wa-red{color:#d9534f}#lss-wa-panel .wa-green{color:#5cb85c}'+
        '#lss-wa-panel input[type=number]{width:90px;height:30px;padding:3px 6px}'+
        '#lss-wa-panel .wa-recruit .btn{font-size:12px;padding:5px 9px;line-height:1.35}'+
        '.lss-wa-extensions{margin:4px 0 7px;text-align:left}'+
        '.lss-wa-extensions[hidden],#lss-wa-extension-label[hidden]{display:none!important}'+
        '.lss-wa-extension-grid{display:flex;flex-direction:column;gap:3px;align-items:flex-start}'+
        '.lss-wa-extension-item{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-height:20px;white-space:normal}'+
        '.lss-wa-extension-item .label{font-size:12px;line-height:1.5;padding:2px 6px}'+
        '.lss-wa-extension-item .lss-wa-toggle{border:1px solid transparent;cursor:pointer;vertical-align:middle;font-family:inherit}'+
        '.lss-wa-extension-item .lss-wa-toggle:hover:not(:disabled),.lss-wa-extension-item .lss-wa-toggle:focus-visible{filter:brightness(1.13);outline:1px solid currentColor;outline-offset:1px}'+
        '.lss-wa-extension-item .lss-wa-toggle:disabled{opacity:.65;cursor:wait}'+
        '.lss-wa-extension-item .lss-wa-toggle[aria-busy="true"]{min-width:34px}'+
        '.lss-wa-extension-item .lss-wa-buy{font-size:12px;padding:2px 7px;line-height:1.4;white-space:nowrap}'+
        '.lss-wa-extension-refresh{margin-top:5px;font-size:12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}'+
        '.lss-wa-extension-refresh[hidden]{display:none!important}'+
        '.lss-wa-staffing{font-weight:600;font-variant-numeric:tabular-nums}'+
        '.lss-wa-extension-item .lss-wa-build-state{background:#ffcf70!important;color:#382500!important;font-weight:700;font-size:12px;border:1px solid #b58027;border-radius:4px;padding:3px 7px;line-height:1.4;white-space:nowrap}'+
        '.lss-wa-clock{display:inline-block;background:rgba(127,127,127,.13);color:inherit;border:1px solid #b58027;border-radius:4px;padding:3px 8px;font-size:13px;font-weight:600;line-height:1.4;white-space:nowrap;font-variant-numeric:tabular-nums}'+
        '#lss-wa-panel .wa-assignment-heading{font-size:14px;font-weight:600;margin:0 0 7px}'+
        '#lss-wa-panel .wa-assignment-config{margin:8px 0;padding:8px;border:1px solid rgba(128,128,128,.35);border-radius:4px}'+
        '#lss-wa-panel .wa-assignment-config summary{cursor:pointer;font-weight:600;margin-bottom:6px}'+
        '#lss-wa-panel .wa-assignment-settings{display:flex;gap:10px;align-items:center;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-assignment-settings label{margin:0;font-weight:normal}'+
        '.lss-wa-vehicle-action{display:inline-flex;align-items:center;gap:8px;margin-left:10px;white-space:nowrap;vertical-align:middle}'+
        '#vehicle_table .lss-wa-assign{min-width:108px;padding:5px 12px;font-size:12px;line-height:1.45;text-align:center;white-space:nowrap}'+
        '#vehicle_table .lss-wa-crew{font-variant-numeric:tabular-nums;white-space:nowrap}';
    document.head.append(style);
    const panel=el('section');panel.id='lss-wa-panel';
    const recruit=el('span','lss-wa-recruit'),top=el('div','wa-toolbar'),nav=el('div','wa-nav'),title=el('strong','wa-title','Erweiterte Wachenansicht');
    const status=el('div','wa-status','Wachendaten werden geladen …');status.setAttribute('role','status');
    top.append(title,nav);panel.append(top,status,recruit);recruit.classList.add('wa-recruit-fallback');
    const sections=[];let activeSection=null;
    function openSection(section){
        activeSection=activeSection===section?null:section;
        for(const entry of sections){
            const active=entry===activeSection;
            entry.d.hidden=!active;entry.s.classList.toggle('wa-selected',active);entry.s.setAttribute('aria-expanded',String(active));
        }
    }
    function detail(name){
        const d=el('div','wa-content'),s=button(name,()=>openSection(section)),body=el('div');
        const section={d,s,body};d.hidden=true;d.append(body);s.setAttribute('aria-expanded','false');
        d.id='lss-wa-section-'+sections.length;s.setAttribute('aria-controls',d.id);
        sections.push(section);nav.append(s);panel.append(d);return section;
    }
    const education=detail('Ausbildungen & Ausbildungsbedarf'),schools=detail('Schulen / Lehrgänge'),assigner=detail('Personalzuweiser / Einstellungen');
    const debug=new URLSearchParams(location.search).get('lss-wa-debug')==='1';
    const diag=debug?detail('Diagnose'):null;
    if(diag)diag.s.title='Version 1.2.0-dev.1 · Ladezeiten';
    const extensionBox=el('div','lss-wa-extensions'),ext={body:el('div','lss-wa-extension-grid')};
    const extensionRefresh=el('div','lss-wa-extension-refresh');
    extensionRefresh.hidden=true;
    const reloadNative=button('Seite aktualisieren',()=>{if(!busy)location.reload();});
    extensionRefresh.append(el('span',null,'Spielinterne Ausbauansicht ggf. veraltet.'),reloadNative);
    extensionBox.append(ext.body,extensionRefresh);extensionBox.hidden=true;
    const mount=findPanelMount(document,heading,isPersonnel);
    if(mount.before)mount.node.before(panel);else mount.node.after(panel);
    const info=[...document.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Stufe|Einsatzbereitschaft|Fahrzeuge|Personal)\s*:/i.test(norm(dt.textContent))));
    if(!isPersonnel&&info){
        const dt=el('dt',null,'Erweiterungen:'),dd=el('dd');dd.append(extensionBox);
        dt.id='lss-wa-extension-label';dt.hidden=true;info.append(dt,dd);
    }else if(!isPersonnel)panel.before(extensionBox);
    // Append to the existing Personal: value, after its native advertising
    // controls. If the markup differs, use the lower row inside the panel.
    let staffingLabel=null,staffingValue=null;
    if(!isPersonnel&&info){
        const personalLabel=[...info.querySelectorAll('dt')].find(dt=>/^Personal\s*:?\s*$/i.test(norm(dt.textContent)));
        const personalValue=personalLabel?.nextElementSibling;
        if(personalValue?.tagName==='DD'){
            personalValue.append(recruit);recruit.classList.remove('wa-recruit-fallback');
            staffingLabel=el('dt',null,'Personalbedarf:');staffingValue=el('dd','lss-wa-staffing');
            staffingLabel.hidden=true;staffingValue.hidden=true;
            personalValue.after(staffingLabel,staffingValue);
        }
    }
    const report=(msg,error=false)=>{status.textContent=msg;status.hidden=!error&&/^(Übersicht geladen\.|Wachendaten geladen\.)$/.test(msg);status.classList.toggle('wa-red',error);};
    const times=new Map();const timed=(key,t)=>{times.set(key,t);if(diag)diag.body.textContent=[...times].map(([k,v])=>k+': '+Math.round(v)+' ms').join(' · ');};
    const clocks=new Map();let ticker=null;
    function bindClock(target,source,end){
        clocks.set(target,{source,end});
        if(!ticker){ticker=setInterval(tick,1000);window.addEventListener('pagehide',()=>clearInterval(ticker),{once:true});}
        if(target.isConnected)tick();
    }
    function tick(){
        for(const [target,x] of clocks){
            if(!target.isConnected){clocks.delete(target);continue;}
            const text=x.source?.isConnected?norm(x.source.textContent):'';
            const display=clockDisplay(text,x.end);if(target.textContent!==display)target.textContent=display;
        }
        if(!clocks.size&&ticker){clearInterval(ticker);ticker=null;}
    }
    function renderTable(container,headers,rows){
        container.replaceChildren();
        const wrap=el('div','wa-scroll'),t=el('table','table-condensed'),head=el('thead'),hr=el('tr');
        for(const h of headers)hr.append(el('th',null,h));head.append(hr);t.append(head);
        const body=el('tbody');for(const row of rows){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value??'–');tr.append(td);}body.append(tr);}
        t.append(body);wrap.append(t);container.append(wrap);
    }
    async function request(url,opts={},kind='json'){
        const t=performance.now(),u=new URL(url,origin);
        const same=u.origin===origin;
        if(!same&&u.origin!=='https://api.lss-manager.de')throw Error('Unerwartete Adresse');
        const r=await fetch(u.href,{credentials:same?'same-origin':'omit',cache:'no-store',signal:AbortSignal.timeout(20000),...opts});
        const final=new URL(r.url||u.href);
        if(!r.ok||final.origin!==u.origin||/\/sign_in(?:\/|$)/.test(final.pathname))throw Error('HTTP '+r.status+' / '+u.pathname);
        const value=kind==='json'?await r.json():kind==='text'?await r.text():null;
        timed(u.pathname,performance.now()-t);return value;
    }
    async function readBuilding(){
        const data=await request('/api/buildings/'+id),b=data.result??data;
        if(String(b?.id)!==id)throw Error('Eigene Wache nicht bestätigt');
        return b;
    }
    async function metadata(type){
        const key='lss-wa-meta-v1:'+type,now=Date.now();
        try{const c=JSON.parse(sessionStorage.getItem(key));if(c&&now-c.at<86400000&&now>=c.at&&c.data&&typeof c.data==='object')return c.data;}catch{}
        const d=await request('https://api.lss-manager.de/de_DE/'+type);
        if(!d||typeof d!=='object')throw Error('Metadaten unlesbar');
        try{sessionStorage.setItem(key,JSON.stringify({at:now,data:d}));}catch{}
        return d;
    }
    let b=null,vehicles=null,vm=null,bm=null,people=null, busy=false, blocked=false;
    const pendingButtons=new Set();
    function lock(v){busy=v;for(const x of pendingButtons){if(!x.isConnected){pendingButtons.delete(x);continue;}x.disabled=v||blocked;}}
    function actionButton(label,fn,cls){const n=button(label,fn,cls);pendingButtons.add(n);n.disabled=busy||blocked;return n;}
    async function write(label,fn){
        if(busy||blocked)return;
        lock(true);report(label+' …');
        try{await fn();report(label+' bestätigt.');}
        catch(e){blocked=true;report(e.message+' – keine Wiederholung; Seite neu laden und Zustand prüfen.',true);}
        finally{lock(false);}
    }
    function renderRecruit(){
        recruit.replaceChildren();if(!types.has(Number(b?.building_type)))return;
        const target=int(b.personal_count_target),p=phase(b);
        const input=el('input','form-control input-sm');input.type='number';input.min='0';input.step='1';input.value=target??'';input.setAttribute('aria-label','Personalziel');
        const native=document.querySelector('input[name="building[personal_count_target]"]');
        if(native?.hasAttribute('max'))input.max=native.max;
        const save=actionButton('Speichern',()=>{const n=int(input.value);if(n===null||!input.checkValidity()){report('Gültige Ganzzahl eingeben.',true);return;}if(n===target)return;
            write('Personalziel',async()=>{
                const fresh=await readBuilding();if(!types.has(Number(fresh.building_type))||int(fresh.personal_count_target)!==target)throw Error('Personalziel hat sich geändert');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                await request('/buildings/'+id+'?personal_count_target_only=1',{method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({_method:'put',authenticity_token:token,'building[personal_count_target]':String(n)})},'none');
                b=await readBuilding();if(int(b.personal_count_target)!==n)throw Error('Personalziel nicht bestätigt');renderRecruit();
            });
        },'btn-success');
        recruit.append(el('span',null,'Personalziel:'),input,save);
        const info=el('span','wa-muted',p==='auto'?'Automatische Werbung aktiv':p==='manual'?'Werbephase: '+int(b.hiring_phase)+' Tag(e) laut API':p==='off'?'Keine Werbung aktiv':'Werbestatus unbekannt');
        recruit.append(info);
        const timer=[...document.querySelectorAll('[id*="hir" i][id*="countdown" i], [id*="recruit" i][id*="countdown" i]')].find(x=>!panel.contains(x)&&!recruit.contains(x));
        const end=timestamp(b.hiring_end_at??b.hiring_ends_at??b.hiring_phase_end_at);
        if(p==='manual'&&(timer||end!==null)){const clock=el('span','lss-wa-clock');recruit.append(clock);bindClock(clock,timer,end);}
        else if(p==='manual')recruit.append(el('span','wa-muted','(genaue Restzeit nicht verfügbar)'));
        const hire=mode=>write('Personalwerbung',async()=>{
            const fresh=await readBuilding();
            if(!types.has(Number(fresh.building_type))||phase(fresh)!==p)throw Error('Werbestatus hat sich geändert');
            if(mode==='automatic'&&(window.user_premium!==true||int(fresh.personal_count_target)<=0))throw Error('Premium oder Personalziel fehlt');
            await request('/buildings/'+id+'/hire_do/'+mode,{},'none');
            b=await readBuilding();
            if(mode==='0'?phase(b)!=='off':mode==='automatic'?phase(b)!=='auto':phase(b)!=='manual'||int(b.hiring_phase)!==Number(mode))throw Error('Werbephase nicht bestätigt');
            renderRecruit();
        });
        if(p==='off'){
            for(const n of [1,2,3])recruit.append(actionButton(n+(n===1?' Tag':' Tage'),()=>hire(String(n))));
            if(window.user_premium===true)recruit.append(actionButton('Automatisch',()=>hire('automatic')));
        }else if(p==='manual'||p==='auto')recruit.append(actionButton('Werbung abbrechen',()=>hire('0'),'btn-danger'));
        if(!document.querySelector('a[href="/buildings/'+id+'/personals"]'))recruit.append(anchor('Personal','/buildings/'+id+'/personals'));
    }
    function nativeExtRows(){
        return [...document.querySelectorAll('#ausbauten table tbody tr')].map(row=>{
            const name=norm(row.querySelector('b,strong')?.textContent).replace(/^Zur Warteschlange hinzufügen:\s*/i,'');
            const source=row.querySelector('[id^="extension_countdown_"], [id*="countdown" i], time[datetime], [data-countdown]');
            const end=timestamp(source?.getAttribute('datetime')??source?.getAttribute('data-countdown')??source?.getAttribute('data-end-time'));
            return {name,source,end,row};
        }).filter(x=>x.name);
    }
    function renderStaffing(){
        if(!staffingValue||!staffingLabel||!ownedHint||!types.has(Number(b?.building_type)))return;
        staffingLabel.hidden=false;staffingValue.hidden=false;
        const result=staffingRequirement(vehicles,vm);
        staffingValue.textContent=!result?'Nicht verfügbar':result.unknown?
            'Mindestens '+fmt(result.total)+' Personen ('+fmt(result.unknown)+' Fahrzeuge unklar)':
            fmt(result.total)+' Personen';
        staffingValue.title='Summe der maximalen Besatzungen vorhandener Fahrzeuge, inklusive Status 6 und individueller Fahrzeugmaxima; keine Reserve und keine Ausbildungsprüfung.';
    }
    async function toggleExtension(spec,badge){
        if(busy||blocked)return;
        const previousText=badge.textContent,t=performance.now();
        badge.textContent='…';badge.setAttribute('aria-busy','true');
        try{await write(spec.caption+(spec.enabled?' deaktivieren':' aktivieren'),async()=>{
            const token=document.querySelector('meta[name="csrf-token"]')?.content;
            if(!token)throw Error('CSRF-Token fehlt');
            const buildingId=spec.buildingId;
            if(buildingId!==id||!ownedHint)throw Error('Eigene Wache nicht bestätigt');
            await executeExtensionToggle(spec,{
                read:async()=>inspectToggleState(await request('/api/v2/buildings?after='+(Number(buildingId)-1)+'&limit=1'),spec),
                post:()=>request('/buildings/'+buildingId+'/extension_ready/'+spec.metaIndex+'/'+buildingId,{
                    method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({authenticity_token:token,_method:'post'})
                },'none'),
                wait:()=>new Promise(resolve=>setTimeout(resolve,500))
            });
            // The final live read confirmed the target. Update only the local
            // extension state and custom summary; do not navigate or reload.
            b=applyConfirmedExtension(b,spec,!spec.enabled);
            renderExtensions();
            extensionRefresh.hidden=false;
            timed('Erweiterung umschalten gesamt',performance.now()-t);
        });}finally{
            if(badge.isConnected){badge.textContent=previousText;badge.removeAttribute('aria-busy');}
        }
    }
    async function buyExtension(quote,control){
        if(busy||blocked||!ownedHint||quote.buildingId!==id)return;
        const old=control.textContent;control.textContent='Kauf wird geprüft …';control.setAttribute('aria-busy','true');
        const t=performance.now();let postStarted=false,success=false;
        lock(true);report(quote.name+' · Kauf wird geprüft …');
        try{
            const after=await executeSingleExtension(quote,b,{
                readBuilding,
                readPage:async()=>{
                    const response=await fetch('/buildings/'+id,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{Accept:'text/html'}});
                    const u=new URL(response.url,origin);
                    if(!response.ok||u.origin!==origin||u.pathname!=='/buildings/'+id)throw Error('Gebäudeseite nicht eindeutig erreichbar');
                    return new DOMParser().parseFromString(await response.text(),'text/html');
                },
                quote:(raw,doc)=>singleExtensionQuote(raw,bm,quote.name,doc,origin),
                readCredits:async()=>{const data=await request('/api/userinfo');return data.credits_user_current;},
                post:async(offer,token)=>{
                    postStarted=true;
                    await request(offer.path,{method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                        body:new URLSearchParams({_method:'post',authenticity_token:token})},'none');
                },
                wait:()=>new Promise(resolve=>setTimeout(resolve,500))
            });
            b=after;success=true;control.textContent='Kauf bestätigt';
            timed('Erweiterung kaufen gesamt',performance.now()-t);
            report(quote.name+' gekauft · '+fmt(quote.offer.cost)+' Credits.');
            location.reload();
        }catch(e){
            blocked=postStarted;
            report(e.message+(postStarted?' – keine Wiederholung; Seite neu laden und Zustand prüfen.':''),true);
        }finally{
            if(!success){control.textContent=old;control.removeAttribute('aria-busy');lock(false);}
        }
    }
    function renderExtensions(){
        if(isPersonnel)return;
        const raw=Array.isArray(b?.extensions)?b.extensions:null,native=nativeExtRows();
        const label=document.getElementById('lss-wa-extension-label');
        const by=group(raw??[],e=>norm(e.caption)||'Unbekannte Erweiterung'),catalog=bm?.[category(b)]?.extensions;
        const names=new Set([...by.keys(),...native.map(x=>x.name),...(Array.isArray(catalog)?catalog.map(x=>norm(x?.caption)).filter(Boolean):[])]);
        extensionBox.hidden=names.size===0;if(label)label.hidden=extensionBox.hidden;
        ext.body.replaceChildren();
        const cls=state=>state==='Aktiv'?'label-success':state==='Nicht gebaut'?'label-danger':state.includes('Bau')||state==='Warteschlange'?'label-warning':'label-default';
        for(const name of names){
            const owned=by.get(name)??[],dom=native.filter(x=>x.name===name),item=el('div','lss-wa-extension-item');
            const offers=dom.filter(x=>!x.source&&x.row.querySelector('a[href*="/extension/credits/"],a[href*="/extension/coins/"],form[action*="/extension/credits/"]'));
            const timers=dom.filter(x=>x.source),queued=dom.filter(x=>!x.source&&/in der Warteschlange|wartet auf|Warteschlangenposition/i.test(norm(x.row.textContent)));
            const ready=owned.filter(e=>e.available===true),pending=owned.filter(e=>e.available===false);
            const states=[...group(ready,extState)].map(([state,items])=>({state,n:items.length}));
            if(timers.length)states.push({state:'Im Bau',n:timers.length,timers});
            if(queued.length)states.push({state:'Warteschlange',n:queued.length});
            const explicit=pending.map(e=>timestamp(e.available_at??e.finished_at??e.finish_at)).filter(x=>x!==null);
            if(!timers.length&&explicit.length)states.push({state:'Im Bau',n:explicit.length,timers:explicit.map(end=>({source:null,end}))});
            const unknown=Math.max(0,pending.length-Math.max(timers.length,explicit.length)-queued.length);
            if(unknown)states.push({state:'Im Bau / Warteschlange',n:unknown});
            if(offers.length)states.push({state:'Nicht gebaut',n:offers.length});
            if(!states.length)states.push({state:owned.length||!raw?'Unklar':'Nicht gebaut',n:owned.length||1});
            item.append(el('strong',null,name));
            for(const st of states){
                const text=(st.n>1?st.n+'× ':'')+(st.state==='Aktiv'?'✓':st.state==='Nicht gebaut'?'✕':st.state);
                const spec=ownedHint&&st.n===1?extensionToggleSpec(b,bm,name,st.state):null;
                let badge;
                if(spec){
                    badge=actionButton(text,()=>toggleExtension(spec,badge),'lss-wa-toggle');
                    badge.className='label '+cls(st.state)+' lss-wa-toggle';
                    const verb=spec.enabled?'deaktivieren':'aktivieren';
                    badge.title=name+' '+verb;badge.setAttribute('aria-label',name+' '+verb);
                }else{
                    badge=el('span','label '+cls(st.state),text);
                    badge.title=st.n+' × '+st.state;
                }
                if(st.state.includes('Bau')||st.state==='Warteschlange')badge.classList.add('lss-wa-build-state');
                item.append(badge);
                for(const timer of st.timers??[]){const c=el('span','lss-wa-clock');item.append(c);bindClock(c,timer.source,timer.end);}
            }
            const quote=ownedHint?singleExtensionQuote(b,bm,name,document,origin):null;
            if(quote){
                const buy=actionButton('Kaufen · '+fmt(quote.offer.cost)+' Credits',()=>buyExtension(quote,buy),'btn-default');
                buy.classList.add('lss-wa-buy');
                buy.title=name+' einmal für '+fmt(quote.offer.cost)+' Credits kaufen – ein Klick startet den Kauf nach Live-Prüfung';
                buy.setAttribute('aria-label',buy.title);item.append(buy);
            }
            ext.body.append(item);
        }
        tick();
    }
    function augmentVehicles(){
        if(!table||!vehicles||!ownedHint)return;
        const map=new Map(vehicles.map(v=>[String(v.id),v]));
        let changedCrew=false;
        for(const row of table.querySelectorAll('tbody tr')){
            const a=[...row.querySelectorAll('a[href]')].find(a=>/^\/vehicles\/[1-9]\d*$/.test(linkPath(a)??''));
            if(!a)continue;const vid=linkPath(a).split('/').pop(),v=map.get(vid);
            if(!v||row.querySelector('.lss-wa-vehicle-action'))continue;
            const max=capacity(v,vm?.[v.vehicle_type]),actual=int(v.assigned_personnel_count);
            const cell=row.cells[row.cells.length-1];
            if(cell&&max!==0){
                const native=crewTextNode(cell);
                if(native&&actual!==null&&max!==null){
                    const value=el('span','lss-wa-crew',fmt(actual)+' / '+fmt(max));value.title='Zugewiesenes Personal laut API / maximale Besatzung';
                    native.replaceWith(value);changedCrew=true;
                }
                const holder=el('span','lss-wa-vehicle-action'),assign=anchor('Personal zuweisen','/vehicles/'+vid+'/zuweisung');
                assign.classList.remove('btn-xs');assign.classList.add('btn-sm','lss-wa-assign');
                holder.append(assign);cell.append(holder);
            }
            const fms=row.querySelector('.building_list_fms_2, .building_list_fms_6');
            if(!fms)continue;
            const old=fms.classList.contains('building_list_fms_2')?2:6;
            if(Number(v.fms_real??v.fms??v.state)!==old)continue;
            const target=old===2?6:2;
            const toggle=actionButton('→ '+target,()=>write('FMS '+target,async()=>{
                const get=async()=>{const d=await request('/api/v2/vehicles/'+vid);const q=d.result??d;
                    if(String(q.id)!==vid||String(q.building_id)!==id)throw Error('Fahrzeugzuordnung nicht bestätigt');return Number(q.fms_real??q.fms??q.state);};
                if(await get()!==old)throw Error('FMS hat sich geändert');
                await request('/vehicles/'+vid+'/set_fms/'+target,{},'none');
                if(await get()!==target)throw Error('FMS nicht bestätigt');
                location.reload();
            }));
            toggle.classList.add('lss-wa-vehicle-action');fms.after(toggle);
        }
        if(changedCrew){
            const th=[...table.querySelectorAll('thead th')].find(x=>/^Besatzung\s*\(Maximal\)$/i.test(norm(x.textContent)));
            if(th){const text=[...th.childNodes].find(n=>n.nodeType===3&&/Besatzung/.test(n.textContent));if(text)text.textContent='Besatzung (Aktuell / Maximal)';}
        }
    }
    function parsePeople(doc){
        const t=doc.querySelector('#personal_table');if(!t)throw Error('Personaltabelle fehlt');
        const h=[...t.querySelectorAll('thead th')].map(x=>norm(x.textContent));
        const ti=h.indexOf('Ausbildung'),bi=h.indexOf('Gebunden an'),si=h.indexOf('Status');
        if([ti,bi,si].some(i=>i<0))throw Error('Unbekannte Personaltabelle');
        if(doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a'))throw Error('Personalliste ist paginiert');
        const result=[],seen=new Set();
        for(const row of t.querySelectorAll('tbody tr')){
            const pid=row.querySelector('input.personal-delete-checkbox')?.value;
            if(!/^\d+$/.test(pid??'')||seen.has(pid))throw Error('Personalzeile nicht eindeutig');seen.add(pid);
            let keys;try{keys=JSON.parse(row.getAttribute('data-filterable-by'));}catch{}
            if(!Array.isArray(keys)||keys.some(k=>typeof k!=='string'))throw Error('Ausbildungsschlüssel fehlen');
            const labels=norm(row.cells[ti]?.textContent).split(/\s*,\s*/).filter(Boolean);
            const state=norm(row.cells[si]?.textContent), course=state.match(/^Im Unterricht\s*:\s*(.+)$/i)?.[1]??null;
            result.push({keys:[...new Set(keys)],labels,bound:norm(row.cells[bi]?.textContent),course});
        }
        if(int(b.personal_count)!==result.length)throw Error('Personalliste unvollständig oder Bestand geändert ('+result.length+' / '+b.personal_count+')');
        return result;
    }
    function renderEducation(){
        if(!people)return;
        const sum=summarizePeople(people), req=vehicles&&vm?demand(vehicles,vm):null;
        const keys=new Set([...sum.trained.keys(),...(req?.needs.keys()??[])]);
        const rows=[...keys].map(k=>{
            const n=sum.trained.get(k)??0,need=req?.needs.get(k)??(req?0:null);
            const missing=need===null?null:Math.max(0,need-n);
            return [sum.names.get(k)||k,fmt(n),fmt(need),fmt(missing)];
        }).sort((a,b)=>a[0].localeCompare(b[0],'de'));
        education.body.replaceChildren(el('div',null,fmt(people.length)+' Personal · '+fmt(sum.unbound)+' ungebunden · '+fmt(sum.untrained)+' ohne abgeschlossene Ausbildung · '+fmt(sum.inClass)+' im Unterricht'));
        const tbl=el('div');renderTable(tbl,['Einzelausbildung','Abgeschlossen','Bedarf*','Fehlend*'],rows);education.body.append(tbl);
        if(sum.learning.size){const lesson=el('div');renderTable(lesson,['Laufender Lehrgang','Anzahl'],[...sum.learning]);education.body.append(lesson);}
        const combo=el('details'),s=el('summary',null,'Ausbildungskombinationen'),c=el('div');
        renderTable(c,['Ausbildung(en)','Anzahl','Ohne Fahrzeug','Im Unterricht'],[...sum.combinations].map(([k,v])=>[k,v.count,v.unbound,v.learning]));combo.append(s,c);education.body.append(combo);
        education.body.append(el('div','wa-muted','* Rechnerischer Mindestbedarf je Qualifikation bei maximaler Besatzung; keine Zuordnungsprüfung. Mehrfachqualifikationen können nicht gleichzeitig mehrere Fahrzeuge besetzen. '+(req?(req.unknown?req.unknown+' Fahrzeug(e) mit unklaren Anforderungen nicht berücksichtigt.':''):'Fahrzeugmetadaten fehlen.')));
        education.s.textContent='Ausbildungen ('+sum.trained.size+' Qualifikationen)';
    }
    async function loadPeople(){
        if(people)return;
        education.body.textContent='Personalliste wird geladen …';
        const t=performance.now();
        try{
            const doc=isPersonnel?document:new DOMParser().parseFromString(await request('/buildings/'+id+'/personals',{},'text'),'text/html');
            people=parsePeople(doc);renderEducation();timed('Personalauswertung gesamt',performance.now()-t);
        }catch(e){education.body.textContent=e.message;education.body.append(button('Erneut laden',loadPeople));}
    }
    let schoolLoading=false,schoolCache=null;
    const cacheKey='lss-wa-schools-v5:'+String(window.user_id??'session');
    // Remove obsolete navigation indices without touching unrelated script settings.
    try{
        for(let i=sessionStorage.length-1;i>=0;i--){
            const key=sessionStorage.key(i);
            if(key?.startsWith('lss-wa-building-index-v3:')||key?.startsWith('lss-wa-building-index-v4:'))sessionStorage.removeItem(key);
        }
    }catch{}
    async function loadSchoolList(progress=()=>{}){
        const valid=c=>c&&Date.now()>=c.at&&Date.now()-c.at<900000&&Array.isArray(c.schools)&&c.schools.every(x=>/^[1-9]\d*$/.test(String(x.id))&&schoolTypes.has(Number(x.building_type)));
        if(valid(schoolCache))return schoolCache.schools;
        try{
            const c=JSON.parse(sessionStorage.getItem(cacheKey));
            if(valid(c)){schoolCache=c;return c.schools;}
        }catch{}
        const schools=await readSchools(url=>request(url),origin,progress);
        schoolCache={at:Date.now(),schools};
        try{sessionStorage.setItem(cacheKey,JSON.stringify(schoolCache));}catch{}
        return schools;
    }
    async function loadSchools(refresh=false){
        if(schoolLoading)return;schoolLoading=true;schools.body.textContent='Eigene Schulen werden gesucht …';
        try{
            if(refresh){schoolCache=null;try{sessionStorage.removeItem(cacheKey);}catch{}}
            const t=performance.now();
            const list=await loadSchoolList((page,count,total)=>{schools.body.textContent='Schulen suchen · Seite '+page+' · '+fmt(count)+(total===null?'':' / '+fmt(total))+' Gebäude geprüft …';});
            const selected=schoolSelection(list,b.building_type);
            selected.sort((x,y)=>Number(String(y.leitstelle_building_id)===String(b.leitstelle_building_id))-Number(String(x.leitstelle_building_id)===String(b.leitstelle_building_id))||norm(x.caption).localeCompare(norm(y.caption),'de'));
            renderTable(schools.body,['Passende eigene Schule',''],selected.map(x=>[norm(x.caption),anchor('Lehrgänge öffnen','/buildings/'+x.id)]));
            schools.body.append(button('Schulliste aktualisieren',()=>loadSchools(true)));
            if(!selected.length)schools.body.append(el('div','wa-muted','Keine eigenen Schulen des passenden Schultyps gefunden.'));
            timed('Schulsuche gesamt',performance.now()-t);
        }catch(e){schools.body.textContent=e.message;schools.body.append(button('Schulen erneut suchen',()=>loadSchools()));}
        finally{schoolLoading=false;}
    }
    education.body.append(button('Personal & Ausbildungsbedarf laden',loadPeople));
    schools.body.append(button('Eigene Schulen suchen',loadSchools),el('div','wa-muted','Nur zur Organisation der Wache passende eigene Schulen. Kein Lehrgang wird gestartet.'));
    // Wachenweiser Adapter für die Planungs- und Ausführungslogik des Verwaltungs-Dashboards.
    let approved=null,stopAssignment=false,assignmentRunning=false;
    const prefs={types:Object.create(null),policy:'strict',skipUntrained:false,skipFull:true,allowPartial:false,removeExcess:false};
    const prefKey='lss-wa-assignment-v1';
    try{const p=JSON.parse(localStorage.getItem(prefKey));if(p&&typeof p==='object'){
        if(['strict','prefer','any'].includes(p.policy))prefs.policy=p.policy;
        prefs.skipUntrained=p.skipUntrained===true;prefs.skipFull=p.skipFull!==false;prefs.allowPartial=p.allowPartial===true;
        for(const [k,v] of Object.entries(p.types??{}))if(/^\d+$/.test(k)&&v&&typeof v==='object')prefs.types[k]={ignored:v.ignored===true,target:int(v.target)};
    }}catch{}
    function savePrefs(){try{localStorage.setItem(prefKey,JSON.stringify(prefs));}catch{}approved=null;}
    async function assignmentSnapshot(){
        if(!vehicles||!vm||!ownedHint)throw Error('Fahrzeugbestand oder Metadaten fehlen');
        const fresh=await readBuilding();
        if(!types.has(Number(fresh.building_type))||int(fresh.personal_count)===null)throw Error('Personalbestand unklar');
        const station={id,name:String(fresh.caption??heading.textContent),personal:int(fresh.personal_count),vehicles:vehicles.length};
        const {compact,rows,skipped}=assignmentInputs(vehicles,vm,station,prefs);
        const snapshot=await verification.verifyBuilding(station,compact,{vehicleIds:rows.map(r=>r.v.id),detailed:true,vehicleMeta:vm,shouldStop:()=>stopAssignment});
        if(stopAssignment)throw Error('Abgebrochen');
        if([...snapshot.bindings.values()].some(x=>x.stopVerification))throw Error('Einzelprüfung fehlgeschlagen; keine Ausführung');
        return {snapshot,plans:planning.planBuilding(rows,snapshot,vm,prefs),skipped};
    }
    function renderAssigner(){
        assigner.body.replaceChildren();
        if(!vm||!vehicles){assigner.body.textContent='Fahrzeugdaten oder Metadaten fehlen.';return;}
        const settings=el('div','wa-assignment-settings'),settingsTitle=el('div','wa-assignment-heading','Einstellungen Personalzuweiser'),note=el('div','wa-muted','Nur diese Wache · bestehende Bindungen bleiben erhalten · keine Zuweisung ohne Bestätigung.');
        const policy=el('select','form-control input-sm');policy.style.width='auto';
        for(const [value,name] of [['strict','Ohne Ausbildung: nur ungeschultes Personal'],['prefer','Ohne Ausbildung: ungeschult bevorzugen'],['any','Ohne Ausbildung: beliebiges Personal']]){
            const opt=el('option',null,name);opt.value=value;policy.append(opt);
        }
        policy.value=prefs.policy;policy.addEventListener('change',()=>{prefs.policy=policy.value;invalidate();});
        settings.append(policy);
        function check(label,key){const l=el('label'),input=el('input');input.type='checkbox';input.checked=prefs[key];input.addEventListener('change',()=>{prefs[key]=input.checked;invalidate();});l.append(input,document.createTextNode(' '+label));settings.append(l);}
        check('Ohne Ausbildungsanforderungen überspringen','skipUntrained');
        check('API-Besatzung erfüllt überspringen','skipFull');
        check('Teilbesetzung zulassen','allowPartial');
        const config=el('details','wa-assignment-config'),summary=el('summary',null,'Fahrzeug-Einstellungen · Eigenes Soll / Ignorieren'),configBody=el('div');config.open=true;
        const rows=[];
        for(const [type,items] of group(vehicles,v=>String(v.vehicle_type))){
            const m=vm[type],bounds=assignment.personnelBounds(m);if(!bounds)continue;
            const pref=prefs.types[type]??{ignored:false,target:null};
            const input=el('input','form-control input-sm');input.type='number';input.min=String(bounds.min);input.max=String(bounds.max);input.step='1';input.placeholder=String(bounds.max);input.value=pref.target??'';
            const ignore=el('input');ignore.type='checkbox';ignore.checked=pref.ignored;
            input.addEventListener('change',()=>{if(input.value&&!input.checkValidity()){input.value=pref.target??'';return;}pref.target=int(input.value);prefs.types[type]=pref;invalidate();});
            ignore.addEventListener('change',()=>{pref.ignored=ignore.checked;prefs.types[type]=pref;invalidate();});
            rows.push([m.caption??'Typ '+type,items.length,bounds.min+'–'+bounds.max,input,ignore]);
        }
        renderTable(configBody,['Fahrzeugtyp','Anzahl','API Min–Max','Eigenes Soll','Ignorieren'],rows);config.append(summary,configBody);
        const bar=el('div','wa-row'),output=el('div'),progress=el('div','wa-muted');
        const planBtn=button('Zuweisungsplan prüfen',prepare,'btn-primary'),runBtn=button('Zuweisung bestätigen',execute,'btn-success'),stopBtn=button('Abbrechen',()=>{stopAssignment=true;stopBtn.disabled=true;progress.textContent='Abbruch nach dem laufenden Fahrzeug …';},'btn-danger');
        runBtn.disabled=true;stopBtn.disabled=true;bar.append(planBtn,runBtn,stopBtn,progress);
        assigner.body.append(settingsTitle,note,settings,config,bar,output);
        function invalidate(){savePrefs();runBtn.disabled=true;output.replaceChildren();progress.textContent='Einstellungen geändert – neu planen.';}
        function setRunning(value){assignmentRunning=value;lock(value);planBtn.disabled=value||blocked;runBtn.disabled=value||blocked||!approved;stopBtn.disabled=!value;
            for(const x of [...settings.querySelectorAll('input,select'),...configBody.querySelectorAll('input')])x.disabled=value;}
        function showPlans(data){
            const n=data.plans.filter(p=>execution.executable(p,prefs.allowPartial)).reduce((n,p)=>n+execution.planActionCount(p),0);
            renderTable(output,['Fahrzeug','Ist / Soll','Zuweisungen','Ergebnis'],data.plans.map(p=>[p.name,fmt(p.current)+' / '+fmt(p.target),p.assignments.length,p.reason]));
            progress.textContent=data.skipped+' übersprungen · '+n+' geplante Zuweisung(en)';return n;
        }
        async function prepare(){
            if(busy||blocked||assignmentRunning)return;
            approved=null;stopAssignment=false;setRunning(true);output.replaceChildren();progress.textContent='Wache und Personal werden geprüft …';
            try{const result=await assignmentSnapshot();if(showPlans(result)>0)approved=result;}
            catch(e){progress.textContent=e.message;}
            finally{setRunning(false);}
        }
        async function execute(){
            if(!approved||busy||blocked||assignmentRunning)return;
            const prior=approved;approved=null;stopAssignment=false;setRunning(true);let confirmed=0,writeStarted=false;
            try{
                progress.textContent='Plan wird erneut live geprüft …';
                const data=await assignmentSnapshot();
                const before=prior.plans.filter(p=>execution.executable(p,prefs.allowPartial)),after=data.plans.filter(p=>execution.executable(p,prefs.allowPartial));
                if(before.length!==after.length||before.some(p=>!execution.sameApprovedPlan(p,after.find(x=>x.id===p.id),prefs.allowPartial)))throw Error('Plan hat sich geändert – neu prüfen und bestätigen');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                const targets=execution.directBuildingTargets(after,{...prefs,skipBlocked:true},new Set());
                let done=0;output.replaceChildren();const log=el('div','wa-scroll');output.append(log);
                for(const p of after){
                    if(stopAssignment)break;if(!targets.has(p.id))continue;
                    progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                    const io=execution.vehicleExecutionIO(p.id,data.snapshot.persons,p.name,token);
                    writeStarted=true;
                    const result=await execution.executeVehiclePlan(p,data.snapshot.crew.get(p.id),io,{
                        allowPartial:prefs.allowPartial,shouldStop:()=>stopAssignment,onConfirmed:({count})=>{
                            confirmed++;
                            const row=[...document.querySelectorAll('#vehicle_table tbody tr')].find(r=>[...r.querySelectorAll('a[href]')].some(a=>linkPath(a)==='/vehicles/'+p.id));
                            const value=row?.querySelector('.lss-wa-crew'),v=vehicles.find(x=>String(x.id)===p.id);
                            if(value&&v)value.textContent=fmt(count)+' / '+fmt(capacity(v,vm[v.vehicle_type]));
                            if(v)v.assigned_personnel_count=count;
                            progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                        },onUncertain:()=>{blocked=true;}
                    });
                    done++;log.append(el('div',null,p.name+': '+result.confirmed+' bestätigt'));if(result.stopped)break;
                }
                progress.textContent=(stopAssignment?'Abgebrochen':'Abgeschlossen')+' · '+confirmed+' Zuweisungen bestätigt.';
            }catch(e){if(writeStarted)blocked=true;progress.textContent=e.message+' · '+confirmed+' bestätigt.'+(blocked?' Seite neu laden und Zustand prüfen.':'');}
            finally{if(writeStarted){people=null;education.body.replaceChildren(button('Personal & Ausbildungsbedarf laden',loadPeople));}setRunning(false);}
        }
    }
    async function init(){
        try{
            b=await readBuilding();
            if(!types.has(Number(b.building_type))&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            if(!isPersonnel&&!ownedHint&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            renderRecruit();renderExtensions();report('Wachendaten geladen.');
            if(Number(b.building_type)===14){recruit.hidden=true;education.s.hidden=true;schools.s.hidden=true;assigner.s.hidden=true;}
            if(isPersonnel){openSection(education);void loadPeople();}
            // Ein Wachenabruf, keine globale Fahrzeugliste. Metadaten parallel.
            const vPromise=request('/api/v2/buildings/'+id+'/vehicles').then(data=>{
                const list=Array.isArray(data)?data:data.result;
                if(!Array.isArray(list)||data.paging?.next_page||data.pagination?.next_page||
                    (data.paging?.count_total!=null&&Number(data.paging.count_total)!==list.length)||
                    (data.pagination?.count_total!=null&&Number(data.pagination.count_total)!==list.length)||
                    new Set(list.map(v=>String(v.id))).size!==list.length||
                    list.some(v=>!/^[1-9]\d*$/.test(String(v.id))||String(v.building_id)!==id))throw Error('Wachenfahrzeuge unvollständig');
                vehicles=list;
            }).catch(e=>{report(e.message,true);});
            const mp=metadata('vehicles').then(x=>vm=x).catch(()=>{});
            const bp=isPersonnel?Promise.resolve():metadata('buildings').then(x=>{bm=x;renderExtensions();}).catch(()=>{});
            await Promise.allSettled([vPromise,mp,bp]);
            renderStaffing();augmentVehicles();if(people)renderEducation();if(types.has(Number(b.building_type))&&!isPersonnel&&ownedHint)renderAssigner();else assigner.s.hidden=true;
            timed('Grundansicht vollständig',performance.now()-start);
            report(vehicles&&vm&&(bm||isPersonnel)?'Übersicht geladen.':'Übersicht teilweise geladen – fehlende Daten werden nicht geschätzt.',!(vehicles&&vm&&(bm||isPersonnel)));
        }catch(e){report('Keine bestätigten Wachendaten: '+e.message,true);}
    }
    void init();
})();
,'i')) ||
        label.match(new RegExp('^(?:Ausbauen|Ausbau|Kaufen|Erweitern)(?:\\s+für)?\\s*[:–-]?\\s*(?:\\(\\s*'+amount+'\\s+Credits?\\s*\\)|'+amount+'\\s+Credits?)
        const needs=new Map();let unknown=0;
        for(const v of vehicles) {
            const m=meta?.[v.vehicle_type], max=capacity(v,m);
            if(!m||max===null){unknown++;continue;}
            if(max===0){
                // Anhänger können zusätzliche Regeln für das Zugfahrzeug besitzen.
                if(Object.values(m.staff?.training??{}).some(g=>Object.keys(g??{}).length))unknown++;
                continue;
            }
            const tree=m.staff?.training;
            if(tree==null&&Object.values(m.schooling??{}).some(g=>Object.keys(g??{}).length)){unknown++;continue;}
            const groups=Object.values(tree??{}).map(g=>Object.entries(g??{}).sort(([a],[b])=>a.localeCompare(b)));
            if(groups.some(g=>JSON.stringify(g)!==JSON.stringify(groups[0]))){unknown++;continue;}
            const local=[];
            for(const [k,r] of groups[0]??[]) {
                if(!r||typeof r!=='object'||Object.keys(r).some(x=>!['min','all'].includes(x))||
                    ('all'in r&&typeof r.all!=='boolean')||('min'in r&&int(r.min)===null)||
                    (!('min'in r)&&typeof r.all!=='boolean')){local.length=0;unknown++;break;}
                const n=r.all===true?max:Math.max(1,int(r.min)??0);
                if(n>max){local.length=0;unknown++;break;}
                local.push([k,n]);
            }
            for(const [k,n] of local)needs.set(k,(needs.get(k)??0)+n);
        }
        return {needs,unknown};
    }
    function summarizePeople(persons) {
        const trained=new Map(),learning=new Map(),names=new Map(),combinations=new Map();
        let unbound=0,untrained=0,inClass=0;
        for(const p of persons){
            if(!p.bound)unbound++;
            if(!p.keys.length)untrained++;
            if(p.course){inClass++;learning.set(p.course,(learning.get(p.course)??0)+1);}
            const label=p.labels.length?p.labels.join(', '):'Ohne Ausbildung';
            const c=combinations.get(label)??{count:0,unbound:0,learning:0};
            c.count++;if(!p.bound)c.unbound++;if(p.course)c.learning++;
            combinations.set(label,c);
            for(const k of new Set(p.keys))trained.set(k,(trained.get(k)??0)+1);
            // Nur eine eindeutige Einzelqualifikation für Namenszuordnung nutzen.
            if(p.keys.length===1&&p.labels.length===1){
                const k=p.keys[0],name=p.labels[0];
                if(!names.has(k))names.set(k,name);else if(names.get(k)!==name)names.set(k,null);
            }
        }
        return {trained,learning,names,combinations,unbound,untrained,inClass};
    }
    async function readSchools(read, origin, progress=()=>{}, limit=2000) {
        let url='/api/v2/buildings?limit='+limit, total=null, count=0;
        const seen=new Set(), pages=new Set(), schools=[];
        while(url){
            if(pages.size>=10000||pages.has(url))throw Error('Wiederholte oder zu viele API-Seiten');
            pages.add(url);progress(pages.size,count,total);
            const payload=await read(url), list=Array.isArray(payload)?payload:payload?.result;
            if(!Array.isArray(list))throw Error('Unerwartetes Gebäude-API-Format');
            const paging=payload.paging??payload.pagination??{};
            if(paging.count_total!=null){
                const n=int(paging.count_total);
                if(n===null||(total!==null&&total!==n))throw Error('Gebäudebestand hat sich geändert');
                total=n;
            }
            for(const x of list){
                const key=String(x?.id??'');
                if(!/^[1-9]\d*$/.test(key)||seen.has(key))throw Error('Ungültige oder doppelte Gebäude-ID');
                seen.add(key);count++;
                if(schoolTypes.has(Number(x.building_type)))schools.push({id:key,caption:norm(x.caption),building_type:Number(x.building_type),leitstelle_building_id:x.leitstelle_building_id??null});
            }
            const next=paging.next_page;
            if(next){
                if(typeof next!=='string'||!list.length)throw Error('Ungültige API-Folgeseite');
                const u=new URL(next,origin);
                if(u.origin!==origin||!/^\/api\/v2\/buildings(?:\.json)?$/.test(u.pathname))throw Error('Ungültiger API-Seitenverweis');
                url=u.pathname+u.search;
            }else{
                url=null;
                if(total===null&&list.length>=limit)throw Error('Vollständigkeit der Gebäudeliste nicht prüfbar');
            }
            if(total!==null&&(count>total||(!url&&count!==total)))throw Error('Gebäudeliste unvollständig');
        }
        progress(pages.size,count,total);
        return schools;
    }
    function findPanelMount(doc,heading,isPersonnel){
        if(!isPersonnel){
            const nav=[...doc.querySelectorAll('.nav-tabs')].find(n=>
                [...n.querySelectorAll('a[href]')].some(a=>/#(?:ausbauten|fahrzeuge)(?:$|[-_])/i.test(a.getAttribute('href')??'')||/^(Fahrzeuge|Erweiterungen)$/.test(norm(a.textContent))));
            if(nav)return {node:nav,before:true};
        }
        const table=doc.querySelector(isPersonnel?'#personal_table':'#vehicle_table');
        if(table)return {node:table.closest('.table-responsive')??table,before:true};
        const info=[...doc.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Personal|Stufe|Einsatzbereitschaft|Fahrzeuge)\s*:/i.test(norm(dt.textContent))));
        return info?{node:info,before:false}:{node:heading.parentElement??heading,before:false};
    }
    function crewTextNode(cell){
        const nodes=[...cell.childNodes].filter(n=>n.nodeType===3&&norm(n.textContent));
        return nodes.length===1&&/^\d+$/.test(norm(nodes[0].textContent))?nodes[0]:null;
    }
    const verification = (() => {
// Nur lesend. Der Cache enthält keine Personennamen oder Personal-IDs.
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const normalized = s => String(s ?? '').trim();
const idValid = id => /^\d+$/.test(String(id));
const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
// Alte Wachen-Schätzungen nicht als neue Einzelprüfungen übernehmen.
const KEY = 'personnel_assignment_verification_v2';

function verificationSignature(v, station) {
    return JSON.stringify([v.buildingId, v.typeId, v.name, v.assignedPersonnel,
        v.maxPersonnelOverride, station?.personal, station?.vehicles]);
}
function verificationEntry(v, station, cache, now = Date.now()) {
    const e = cache?.[v.id];
    if (!station || !e || !validCount(e.at) || e.at > now || now - e.at >= VERIFICATION_TTL ||
        e.signature !== verificationSignature(v, station)) return null;
    return validCount(e.count) || (e.count === null && e.ambiguous === true) ? e : null;
}
// Eine vollständig geladene Wache liefert auch eindeutige Bindungen außerhalb
// des Filters. Nur diese Ergebnisse wiederverwenden; nie zusätzliche Einzelabrufe.
function cacheBuildingBindings(cache, vehicles, station, bindings, selectedIds, now = Date.now()) {
    const selected = new Set(selectedIds.map(String));
    for (const v of vehicles) {
        const id = String(v.id), result = bindings.get(id);
        if (!result) continue;
        if (result.ambiguous && !selected.has(id)) continue;
        if (!validCount(result.count) && !(result.count === null && result.ambiguous === true)) continue;
        const {stopVerification, ...entry} = result;
        if (stopVerification) continue;
        cache[id] = {...entry, at:now, signature:verificationSignature(v,station)};
    }
}
function loadVerificationCache() {
    const raw = GM_getValue(KEY, {}) || {};
    const cache = Object.create(null);
    for (const [id,e] of Object.entries(raw)) {
        if (idValid(id) && e && validCount(e.at) && Date.now() - e.at < VERIFICATION_TTL && e.at <= Date.now()) cache[id] = e;
    }
    return cache;
}
function saveVerificationCache(cache) {
    GM_setValue(KEY, cache);
}

// Gleiche Namen sind nur dann auflösbar, wenn es insgesamt keine Bindung gibt.
// Die gesamte Fahrzeugliste ist notwendig, auch ignorierte Fahrzeuge zählen mit.
function resolveBuildingBindings(vehicles, persons) {
    const names = new Map(), counts = new Map(), ids = new Set(), personIds = new Set();
    for (const v of vehicles) {
        const name = normalized(v.caption);
        if (!idValid(v.id) || ids.has(String(v.id)) || !name) throw Error('Fahrzeugliste unvollständig oder ungültig');
        ids.add(String(v.id));
        names.set(name, (names.get(name) ?? 0) + 1);
    }
    for (const p of persons) {
        if (!idValid(p.id) || personIds.has(String(p.id)) || typeof p.bound !== 'string') throw Error('Personalliste unvollständig oder ungültig');
        personIds.add(String(p.id));
        const name = normalized(p.bound);
        if (!name) continue;
        if (!names.has(name)) throw Error('Personalbindung passt zu keinem Fahrzeugnamen');
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return new Map(vehicles.map(v => {
        const name = normalized(v.caption), count = counts.get(name) ?? 0;
        return [String(v.id), names.get(name) === 1 || count === 0 ? { count } : { count:null, ambiguous:true }];
    }));
}

function parsePersonnelTable(doc, expectedCount, detailed = false) {
    const table = doc.querySelector('#personal_table');
    if (!table || !validCount(expectedCount)) throw Error('Personaltabelle oder Vergleichszahl fehlt');
    const headers = [...table.querySelectorAll('thead th')].map(th => normalized(th.textContent));
    if (headers[2] !== 'Ausbildung' || headers[3] !== 'Gebunden an' || headers[4] !== 'Status') throw Error('Unbekannter Aufbau der Personaltabelle');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const persons = [...table.querySelectorAll('tbody tr')].map(row => {
        const id = row.querySelector('input.personal-delete-checkbox')?.value;
        if (!idValid(id) || !row.cells[3]) throw Error('Personalzeile nicht eindeutig lesbar');
        const person = {id, bound: normalized(row.cells[3].textContent)};
        if (detailed) {
            let trainings;
            try { trainings = JSON.parse(row.getAttribute('data-filterable-by')); } catch { /* unbekannt */ }
            if (!Array.isArray(trainings) || trainings.some(k => typeof k !== 'string' || !k.trim()) ||
                !row.cells[4]) throw Error('Ausbildung oder Personalstatus nicht eindeutig lesbar');
            person.trainings = [...new Set(trainings)];
            person.available = normalized(row.cells[4].textContent) === 'Verfügbar';
        }
        return person;
    });
    if (persons.length !== expectedCount) throw Error(`Personaltabelle: ${persons.length} statt ${expectedCount} Personen (Daten neu laden)`);
    return persons;
}

// Die sichtbare #count_personal-Anzeige startet im Roh-HTML mit 0.
// Die fahrzeugspezifische Klasse .btn-assigned ist bereits im HTML enthalten.
// Gegen die zuvor geladene Personalliste prüfen, damit eine leere/andere Seite
// niemals als 0 zugewiesene Personen durchgeht.
function parseVehicleAssignments(doc, persons, caption) {
    const table = doc.querySelector('#personal_table');
    if (!table || !Array.isArray(persons)) throw Error('Fahrzeug-Personaltabelle fehlt');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const expected = new Map(persons.map(p => [String(p.id), normalized(p.bound)]));
    const rows = [...table.querySelectorAll('tbody tr')];
    if (expected.size !== persons.length || rows.length !== expected.size) throw Error(`Fahrzeug-Personaltabelle: ${rows.length} statt ${expected.size} Personen`);
    const seen = new Set(), assigned = new Set();
    let markers = 0;
    for (const row of rows) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const ids = new Set(attrs.map(el => el.getAttribute('personal_id')));
        const [id] = ids;
        if (ids.size !== 1 || !idValid(id) || !expected.has(id) || seen.has(id)) throw Error('Personal-ID auf Fahrzeugseite fehlt, ist doppelt oder unbekannt');
        seen.add(id);
        const buttons = row.querySelectorAll('.btn-assigned');
        if (buttons.length > 1) throw Error('Mehrere Zuweisungsmarkierungen in einer Personalzeile');
        if (!buttons.length) continue;
        markers++;
        if (expected.get(id) !== normalized(caption)) throw Error('Fahrzeugbindung widerspricht der Personalübersicht');
        assigned.add(id);
    }
    if (table.querySelectorAll('.btn-assigned').length !== markers) throw Error('Zuweisungsmarkierungen nicht eindeutig Personalzeilen zugeordnet');
    return assigned;
}

// Nur angeforderte, wirklich uneindeutige Fahrzeuge einzeln laden.
// Bei vollständig geprüften Namensgruppen müssen die Personalmengen exakt
// aufgehen; ein widersprüchliches Ergebnis bleibt bewusst ungeklärt.
async function resolveAmbiguousBindings(bindings, vehicles, persons, vehicleIds, readVehicle, shouldStop = () => false, forceIndividual = false) {
    const selected = new Set(vehicleIds.map(String));
    if (forceIndividual) for (const id of selected) if (bindings.has(id)) bindings.set(id,{count:null,ambiguous:true,error:'Einzelprüfung noch nicht abgeschlossen'});
    const groups = new Map();
    for (const v of vehicles) {
        if (!forceIndividual && !bindings.get(String(v.id))?.ambiguous) continue;
        const name = normalized(v.caption);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(v);
    }
    for (const [name, group] of groups) {
        if (shouldStop()) break;
        const targets = group.filter(v => selected.has(String(v.id)));
        if (!targets.length) continue;
        const confirmed = new Map();
        let stop = false;
        for (const v of targets) {
            if (shouldStop()) break;
            const id = String(v.id);
            try {
                confirmed.set(id, await readVehicle(v));
            } catch (e) {
                bindings.set(id, {count:null, ambiguous:true, error:e.message, stopVerification:!!e.stopVerification});
                if (e.stopVerification) { stop = true; break; }
            }
        }
        const expected = new Set(persons.filter(p => normalized(p.bound) === name).map(p => String(p.id)));
        const used = new Set();
        let conflict = false;
        for (const ids of confirmed.values()) for (const id of ids) {
            if (!expected.has(id) || used.has(id)) conflict = true;
            used.add(id);
        }
        const missing = confirmed.size === group.length && used.size !== expected.size;
        // Bei einer ausdrücklich angeforderten Fahrzeugprüfung haben die
        // eindeutigen IDs der Zuweisungsseite Vorrang vor zu hohen Wachenwerten.
        // Nicht bestätigte Personen bleiben im Snapshot gebunden und werden
        // nie als frei eingeplant. Fremde IDs/Doppelbindungen bleiben Fehler.
        if (missing && !forceIndividual) conflict = true;
        for (const [id, ids] of confirmed) bindings.set(id, conflict
            ? {count:null, ambiguous:true, error:'Einzelprüfungen widersprechen den Personalbindungen der Wache'}
            : {count:ids.size, source:'vehicle', ...(missing ? {warning:'Fahrzeugseite weicht von Wachen-Personalliste ab; nicht bestätigte Bindungen bleiben reserviert'} : {})});
        if (stop) break;
    }
    return bindings;
}

async function get(url, json = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
        const response = await fetch(url, {cache:'no-store', credentials:'same-origin', signal:controller.signal});
        if (!response.ok || response.redirected) {
            const error = Error(`Abruf fehlgeschlagen (HTTP ${response.status}${response.redirected ? ', Weiterleitung' : ''})`);
            error.stopVerification = response.redirected || [401,403,429].includes(response.status) || response.status >= 500;
            throw error;
        }
        return await (json ? response.json() : response.text());
    } catch (error) {
        // Network, timeout or malformed JSON can be systemic; do not hammer other Wachen.
        if (error.stopVerification === undefined) error.stopVerification = true;
        throw error;
    } finally { clearTimeout(timer); }
}
const verificationPause = () => new Promise(resolve => setTimeout(resolve, 450));
// Bestandsidentität und Kapazität prüfen, nicht den veränderlichen API-Personalzähler.
// Die aktuellen Bindungen werden anschließend aus den Personaltabellen ermittelt.
// Auch eigene bestätigte POSTs dürfen den nächsten Wachenabruf nicht blockieren.
function assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta = {}) {
    // Fehlender Override und expliziter Standard sind dieselbe Kapazität.
    const effectiveCapacity = (override, type) => {
        const max = vehicleMeta[type]?.staff?.max ?? vehicleMeta[type]?.maxPersonnel;
        return override === null && validCount(max) && max > 0 ? max : override;
    };
    const old = new Map(loadedVehicles.map(v => [String(v.id), v]));
    const freshIds = new Set(fresh.map(v => String(v.id)));
    if (old.size !== loadedVehicles.length || freshIds.size !== fresh.length ||
        fresh.length !== old.size || fresh.length !== station.vehicles || fresh.some(v => {
            const previous = old.get(String(v.id));
            return !idValid(v.id) || !previous || String(v.building_id) !== String(station.id) ||
                normalized(v.caption) !== normalized(previous.name) ||
                String(v.vehicle_type) !== String(previous.typeId) ||
                effectiveCapacity(v.max_personnel_override == null ? null : Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1, v.vehicle_type) !==
                effectiveCapacity(previous.maxPersonnelOverride, previous.typeId);
        })) throw Error('Fahrzeugbestand hat sich geändert (Daten neu laden)');
}
async function verifyBuilding(station, loadedVehicles, {vehicleIds = [], shouldStop = () => false, detailed = false, vehicleMeta = {}, forceIndividual = false} = {}) {
    if (!idValid(station.id)) throw Error('Ungültige Wachen-ID');
    const id = station.id;
    const list = await get(`/api/v2/buildings/${id}/vehicles`, true);
    if (!Array.isArray(list.result) || list.paging?.next_page) throw Error('Fahrzeugliste nicht vollständig auf einer Seite');
    const fresh = list.result;
    assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta);
    await verificationPause();
    const html = await get(`/buildings/${id}/personals`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const persons = parsePersonnelTable(doc, station.personal, detailed);
    const bindings = resolveBuildingBindings(fresh, persons);
    const individual = new Map();
    await resolveAmbiguousBindings(bindings, fresh, persons, vehicleIds, async v => {
        await verificationPause();
        if (shouldStop()) throw Error('Prüfung abgebrochen');
        const html = await get(`/vehicles/${v.id}/zuweisung`);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const ids = parseVehicleAssignments(doc, persons, v.caption);
        individual.set(String(v.id), ids);
        return ids;
    }, shouldStop, forceIndividual);
    if (!detailed) return bindings;
    const byName = new Map();
    for (const p of persons) {
        if (!p.bound) continue;
        if (!byName.has(p.bound)) byName.set(p.bound, []);
        byName.get(p.bound).push(p);
    }
    const byId = new Map(persons.map(p => [String(p.id), p]));
    const crew = new Map();
    for (const v of fresh) {
        const key = String(v.id), result = bindings.get(key);
        if (!result || result.ambiguous) continue;
        const members = result.source === 'vehicle'
            ? [...individual.get(key)].map(pid => byId.get(pid))
            : (byName.get(normalized(v.caption)) ?? []);
        if (members.length === result.count && members.every(Boolean)) crew.set(key, members);
    }
    return {bindings, crew, persons, vehicles: fresh};
}

return { VERIFICATION_TTL, verificationSignature, verificationEntry, cacheBuildingBindings, loadVerificationCache, saveVerificationCache, resolveBuildingBindings, parsePersonnelTable, parseVehicleAssignments, resolveAmbiguousBindings, verificationPause, assertSameVehicleInventory, verifyBuilding };
})();
    const assignment = (() => {
// Rein lesender Soll-Ist-Vergleich. Keine Netzwerk- oder Schreibzugriffe.
const { verificationEntry } = verification;
const integer = value => Number.isSafeInteger(value) && value >= 0;

function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true ||
        meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
}

// A named training is relevant even if the API reports min:0 or all:false.
// Only a genuinely empty tree is safe to skip; malformed data stays visible.
function emptyTrainingTree(tree) {
    if (tree == null) return true;
    if (typeof tree !== 'object' || Array.isArray(tree)) return false;
    return Object.values(tree).every(group => group && typeof group === 'object' && !Array.isArray(group) &&
        Object.keys(group).length === 0);
}
function definitelyNoTraining(meta) {
    return !!meta && emptyTrainingTree(meta.staff?.training) && emptyTrainingTree(meta.schooling);
}

// Only units actually present at the station can cause a local exception.
// Unknown compatible tractor types still require fresh inspection at that
// station, but no longer disable the filter across the entire account.
// Do not assume a cached coupling is current; the planner checks live links.
function localTrainingSkips(data) {
    const noTraining = new Set(Object.entries(data.vehicleMeta).filter(([id,m])=>String(id)!=='173' && definitelyNoTraining(m)).map(([id])=>String(id)));
    const byStation = new Map();
    const fleet = data.compactVehicles;
    if (!Array.isArray(fleet)) return () => false;
    for (const v of fleet) {
        const m = data.vehicleMeta[v.typeId];
        if (m && (!(m.isTrailer || m.isSwapBody || m.isRollOffContainer) || noTraining.has(String(v.typeId)))) continue;
        let risk = byStation.get(String(v.buildingId));
        if (!risk) { risk={unknown:false,types:new Set()}; byStation.set(String(v.buildingId),risk); }
        if (!m || !Array.isArray(m.tractiveVehicles) || !m.tractiveVehicles.length ||
            m.tractiveVehicles.some(id=>!/^\d+$/.test(String(id)))) risk.unknown=true;
        else for (const id of m.tractiveVehicles) risk.types.add(String(id));
    }
    return v => {
        const risk = byStation.get(String(v.buildingId));
        return noTraining.has(String(v.typeId)) && !risk?.unknown && !risk?.types.has(String(v.typeId));
    };
}

function assignmentTypes(data) {
    const skippable = localTrainingSkips(data);
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const meta = data.vehicleMeta[id];
        const bounds = personnelBounds(meta);
        return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds, globalSkip: vehicles.length > 0 && vehicles.every(skippable) }] : [];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentTarget(value, bounds) {
    if (bounds.min === bounds.max || value === '' || value == null) return bounds.max;
    const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    return integer(n) && n >= bounds.min && n <= bounds.max ? n : null;
}

function assignmentRow(v, station, meta, pref = {}) {
    const min = meta?.staff?.min ?? meta?.minPersonnel;
    const max = meta?.staff?.max ?? meta?.maxPersonnel;
    if (meta?.isTrailer === true || meta?.isSwapBody === true || meta?.isRollOffContainer === true ||
        (min === 0 && max === 0)) return null;
    const row = { v, station, target: null, status: 'unknown' };
    const bounds = personnelBounds(meta);
    if (!bounds) return { ...row, reason: !meta ? 'Fahrzeugtypdaten fehlen' :
        `Besatzungsgrenzen unklar (Min: ${min ?? 'fehlt'}, Max: ${max ?? 'fehlt'})` };
    if (pref.ignored === true) return { ...row, status: 'ignored' };
    const desired = assignmentTarget(pref.target, bounds);
    const override = v.maxPersonnelOverride;
    const reasons = [];
    if (desired === null) reasons.push('Soll-Wert ungültig');
    if (!station) reasons.push('Wache fehlt');
    const missingCount = !integer(v.assignedPersonnel);
    if (missingCount) reasons.push('Personalzähler fehlt oder ungültig');
    if (override !== null && (!integer(override) || override < bounds.min || override === 0)) {
        reasons.push(`Fahrzeugmaximum ungültig (${override === -1 ? 'API-Wert ungültig' : override ?? 'fehlt'}; Min: ${bounds.min})`);
    }
    if (reasons.length) return { ...row, target: missingCount && reasons.length === 1 ? (override === null ? desired : Math.min(desired, override)) : null, reason: reasons.join(' · ') };
    // Der individuelle Override ist eine Kapazitätsgrenze; eigene Sollwerte gelten je Typ.
    const target = override === null ? desired : Math.min(desired, override);
    return { ...row, target, status: v.assignedPersonnel < target ? 'under' :
        v.assignedPersonnel > target ? 'over' : 'equal' };
}

// Filter enthält auch vorhandene Fahrzeuge mit unklaren Metadaten.
function assignmentFilterTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const v = vehicles[0];
        const meta = data.vehicleMeta[id];
        if (!v || !assignmentRow(v, null, meta)) return [];
        return [{ id: String(id), name: meta?.caption ?? v.type ?? String(id) }];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentRows(data, prefs, { center = 'all', type = 'all', search = '', verificationCache = null, skipUntrained = false } = {}) {
    const q = search.trim().toLocaleLowerCase('de');
    const rows = [];
    const skippable = skipUntrained ? localTrainingSkips(data) : () => false;
    const indexed = type === 'all' ? null : data.vehicleByType?.get(String(type)) ?? data.vehicleByType?.get(Number(type));
    const now = Date.now();
    for (const v of indexed ?? data.compactVehicles) {
        if (type !== 'all' && String(v.typeId) !== String(type)) continue;
        const station = data.byBuilding.get(v.buildingId);
        if (center !== 'all' && station?.center !== center) continue;
        if (q && ![v.name, v.type, v.id, station?.name, station?.id].some(x =>
            String(x ?? '').toLocaleLowerCase('de').includes(q))) continue;
        const verified = verificationEntry(v, station, verificationCache, now);
        const effective = verified ? {...v, assignedPersonnel: verified.count} : v;
        let row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], skippable(v) ? {...prefs[v.typeId], ignored:true} : prefs[v.typeId]);
        if (row) {
            row = {...row, apiCount: v.assignedPersonnel, verified};
            if (verified?.warning && row.status !== 'ignored') row.reason = verified.warning;
            if (verified?.ambiguous && row.status !== 'ignored') row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : 'Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig';
            rows.push(row);
        }
    }
    return rows;
}

// Im vollständigen Prüfmodus zählen auch scheinbar volle Fahrzeuge.
// Die manuelle Prüfung ignoriert den Schnellfilter und betrachtet die Quelle.
function verificationCandidate(row, {force=false, planning=false}={}) {
    if (row.status==='ignored' || !row.station) return false;
    if (force) return true;
    if (!planning) return row.verified?.source!=='vehicle' || row.verified?.ambiguous===true;
    return ['under','over','unknown'].includes(row.status);
}

return { personnelBounds, emptyTrainingTree, definitelyNoTraining, assignmentTypes, assignmentTarget, assignmentRow, assignmentFilterTypes, assignmentRows, verificationCandidate };
})();
    const planning = (() => {
// Reine Planung. Keine Spiel-Schreibzugriffe und keine Speicherung von Personal-IDs.
const { assignmentRow, emptyTrainingTree, definitelyNoTraining } = assignment;

// staff.training enthält technische Schlüssel, schooling nur die Anzeigenamen.
// Doppelte Schlüssel verschiedener Abteilungen werden nicht doppelt gezählt.
// all gilt für jeden Sitz; unterschiedliche min-Quoten werden konservativ
// mit getrennten Personen belegt. Ein benannter Lehrgang mit min:0
// bleibt relevant (z.B. Dekon-P); wie im bisherigen Personalzuweiser
// wird dafür mindestens eine qualifizierte Person eingeplant.
function trainingRules(metaList) {
    const rules = new Map();
    for (const meta of metaList) {
        if (!meta) throw Error('Fahrzeug-/Anhängermetadaten fehlen');
        if (definitelyNoTraining(meta)) continue;
        const training = meta.staff?.training;
        if (training == null) {
            if (!emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
            continue;
        }
        if (typeof training !== 'object' || Array.isArray(training)) throw Error('Unbekannte Ausbildungsregeln');
        let group = null;
        for (const department of Object.values(training)) {
            if (!department || typeof department !== 'object' || Array.isArray(department)) throw Error('Unbekannte Ausbildungsgruppe');
            const entries = [];
            for (const [key, rule] of Object.entries(department)) {
                if (!key || !rule || typeof rule !== 'object' || Object.keys(rule).some(k => !['all','min'].includes(k)) ||
                    ('all' in rule && typeof rule.all !== 'boolean') ||
                    ('min' in rule && (!Number.isSafeInteger(rule.min) || rule.min < 0)) ||
                    (!('min' in rule) && typeof rule.all !== 'boolean')) throw Error(`Unbekannte Ausbildungsregel: ${key}`);
                entries.push({key,all:rule.all === true,min:rule.all === true ? rule.min ?? 0 : Math.max(1,rule.min ?? 0)});
            }
            entries.sort((a,b)=>a.key.localeCompare(b.key));
            if (group && JSON.stringify(group) !== JSON.stringify(entries)) throw Error('Abteilungsspezifische Ausbildungsregeln unterscheiden sich – manuell prüfen');
            group = entries;
        }
        if (!(group ?? []).length && !emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
        for (const rule of group ?? []) {
            const prior = rules.get(rule.key) ?? {key:rule.key, all:false, min:0};
            // Ob gleichartige Mindestquoten bei mehreren gekoppelten Einheiten
            // additiv gelten, ist noch nicht bestätigt. Keine Schätzung.
            if (prior.min > 0 && rule.min > 0 && !prior.all && !rule.all) throw Error(`Überlappende Anhänger-Mindestquote: ${rule.key} – manuell prüfen`);
            rules.set(rule.key,{key:rule.key,all:prior.all || rule.all,min:Math.max(prior.min,rule.min)});
        }
    }
    return [...rules.values()].filter(r => r.all || r.min > 0);
}

const qualifies = (p, keys) => keys.every(k => p.trainings.includes(k));
const unique = a => [...new Set(a)];
const byId = (a,b) => String(a.id).localeCompare(String(b.id), 'de', {numeric:true});
// Augmentierende Pfade: eine Person je Slot; frühere Slots behalten Vorrang.
function matchSlots(slots, candidates, eligible) {
    const owners = new Map(), assigned = new Map();
    // Gleiche Ausbildungsplätze haben identische Kandidatenmengen. Nur einmal
    // je Schlüsselkombination filtern, Reihenfolge und Matching bleiben identisch.
    const pools = new Map();
    const options = new Map(slots.map(s => {
        const key = JSON.stringify([...s.keys].sort());
        if (!pools.has(key)) pools.set(key,candidates.filter(p => eligible(p,s)));
        return [s,pools.get(key)];
    }));
    function visit(slot, seen) {
        for (const person of options.get(slot)) {
            if (seen.has(person.id)) continue;
            seen.add(person.id);
            const old = owners.get(person.id);
            if (!old || visit(old,seen)) {
                owners.set(person.id,slot); assigned.set(slot,person); return true;
            }
        }
        return false;
    }
    for (const slot of slots) visit(slot,new Set());
    return assigned;
}

// rows sind bereits durch Leitstelle, Typ und Suche eingeschränkt. Personen
// außerhalb dieses Filters bleiben gebunden; freie Personen werden nur einmal
// innerhalb der gesamten Wache vergeben.
function planBuilding(rows, snapshot, metaByType, prefs) {
    const {persons, crew, vehicles, bindings} = snapshot;
    const people = persons.map(p => ({...p,id:String(p.id)}));
    if (new Set(people.map(p=>p.id)).size !== people.length || people.some(p=>
        !Array.isArray(p.trainings) || typeof p.bound !== 'string' || typeof p.available !== 'boolean')) throw Error('Personaldaten unvollständig');
    const free = people.filter(p => !p.bound && p.available).sort((a,b)=>a.trainings.length-b.trainings.length || byId(a,b));
    const available = new Map(free.map(p=>[p.id,p]));
    const scarcityByKeys = new Map();
    const countQualified = keys => {
        const key=JSON.stringify([...keys].sort());
        if(!scarcityByKeys.has(key)) scarcityByKeys.set(key,free.filter(p=>qualifies(p,keys)).length);
        return scarcityByKeys.get(key);
    };
    const anyOrder = prefs.policy==='any' ? [...free].sort(byId) : free;
    const raw = new Map(vehicles.map(v=>[String(v.id),v]));
    const trailers = new Map();
    for (const v of vehicles) if (v.tractive_vehicle_id != null && Number(v.tractive_vehicle_id)>0) {
        const key = String(v.tractive_vehicle_id);
        if (!trailers.has(key)) trailers.set(key,[]);
        trailers.get(key).push(v);
    }
    const results = [], tasks = [];
    for (const r of rows) {
        const id = String(r.v.id);
        const current = crew.get(id);
        const out = {id, name:r.v.name, type:r.v.type, station:r.station?.name, current:current?.length ?? null,
            target:r.target, assignments:[], status:'blocked', reason:''};
        results.push(out);
        try {
            if (!raw.has(id)) throw Error('Fahrzeug fehlt im aktuellen Bestand');
            const meta = metaByType[r.v.typeId];
            const attached = trailers.get(id) ?? [];
            // MTW-TeSi (173): Transportfahrzeug, dessen Spiel-API ggf. nur eine
            // Mindestquote liefert. In unserer Zuweisungspolitik jeder Sollplatz
            // mit TeSi-Ausbildung; keine Änderung für MTW-TZ (40) oder Dekon.
            const rules = trainingRules([meta,...attached.map(v=>metaByType[v.vehicle_type])]);
            if (String(r.v.typeId)==='173') {
                const key='disaster_response_technology';
                const known=rules.find(rule=>rule.key===key);
                if (known) known.all=true;
                else rules.push({key,all:true,min:0});
            }
            if (prefs.skipUntrained && rules.length===0) {
                out.status='ignored'; out.reason='Ohne Ausbildungsanforderungen – global übersprungen'; continue;
            }
            if (!current || bindings.get(id)?.ambiguous) throw Error(bindings.get(id)?.error || 'Personalbindung nicht eindeutig');
            const row = assignmentRow({...r.v,assignedPersonnel:current.length},r.station,meta,prefs.types[r.v.typeId]);
            if (!row || row.status === 'ignored' || row.status === 'unknown') throw Error(row?.reason || 'Fahrzeug nicht planbar');
            out.target = row.target;
            const all = rules.filter(x=>x.all).map(x=>x.key);
            const quotas = rules.filter(x=>!x.all && x.min>0);
            if (rules.some(x=>x.min>row.target) || quotas.reduce((s,x)=>s+x.min,0)>row.target) throw Error('Soll zu niedrig für Ausbildungsanforderungen');
            if (current.length>row.target) {
                if (prefs.removeExcess!==true) throw Error('Überbesetzt – keine automatische Lösung von Bindungen');
                if (row.target<1) throw Error('Vollständiges Lösen aller Bindungen nicht unterstützt – manuell prüfen');
                // Erst alle nicht entfernbaren und alle für Pflichtquoten benötigten Personen sichern.
                // Eine Person je Mindestquoten-Slot, wie bei der Zuweisung.
                const ordered = current.map(p=>({...p,id:String(p.id)})).sort((a,b)=>
                    Number(a.available)-Number(b.available) || b.trainings.length-a.trainings.length || byId(a,b));
                const keep = new Set(ordered.filter(p=>!p.available).map(p=>p.id));
                if (ordered.some(p=>keep.has(p.id)&&!qualifies(p,all))) throw Error('Nicht verfügbares Personal ohne Pflichtausbildung – manuell prüfen');
                const eligible = ordered.filter(p=>qualifies(p,all));
                const slots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
                const matched = matchSlots(slots,eligible,(p,s)=>qualifies(p,s.keys));
                if (matched.size!==slots.length) throw Error('Ausbildungsquoten bei Entfernung nicht erfüllbar');
                for (const p of matched.values()) keep.add(p.id);
                if (keep.size>row.target || eligible.length<row.target) throw Error('Sichere Soll-Besetzung nicht möglich');
                for (const p of eligible) if (keep.size<row.target) keep.add(p.id);
                out.removals=ordered.filter(p=>!keep.has(p.id)).map(p=>({id:p.id,trainings:[...p.trainings]}));
                out.status='complete'; out.reason='Überschüssige Bindungen lösen; Soll und Ausbildungsregeln bleiben erfüllt';
                // Freigegebene Personen erst nach bestätigter Entfernung beim nächsten Lauf neu einplanen.
                continue;
            }
            if (current.some(p=>!qualifies(p,all))) throw Error('Bestehendes Personal erfüllt nicht alle Pflichtausbildungen – manuell prüfen');
            const remaining = row.target-current.length;
            const roleSlots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
            // Bestehende Mehrfachqualifikationen bevorzugt für seltene Rollen verwenden.
            roleSlots.sort((a,b)=>countQualified(a.keys)-countQualified(b.keys));
            const existing = matchSlots(roleSlots,current.map(p=>({...p,id:String(p.id)})),(p,s)=>qualifies(p,s.keys));
            const required = roleSlots.filter(s=>!existing.has(s));
            if (required.length>remaining) throw Error('Bestehende Besatzung erfüllt Mindestquoten nicht – manuell prüfen');
            const task = {out,remaining,all,rules,required,missing:[], optional:remaining-required.length};
            for (const s of required) s.task=task;
            // all:true verlangt auch für jeden übrigen Sitz diese Schlüssel.
            if (all.length) {
                for (let i=0;i<task.optional;i++) required.push({keys:all,task});
                task.optional=0;
            }
            tasks.push(task);
        } catch(e) { out.reason=e.message; }
    }
    const priority = t=>t.rules.length>1?0:t.rules.length?1:2;
    const slots = tasks.flatMap(t=>t.required);
    const scarcity = new Map(slots.map(s=>[s,countQualified(s.keys)]));
    slots.sort((a,b)=>priority(a.task)-priority(b.task)||scarcity.get(a)-scarcity.get(b)||b.keys.length-a.keys.length);
    const selected = matchSlots(slots,free,(p,s)=>qualifies(p,s.keys));
    const add = (t,p) => {t.out.assignments.push({id:p.id,trainings:[...p.trainings]}); available.delete(p.id);};
    for (const s of slots) {
        const p=selected.get(s);
        if (p) add(s.task,p); else s.task.missing.push(s.keys.join(' + '));
    }
    // Erst Pflichtqualifikationen aller ausgewählten Fahrzeuge, dann Restplätze.
    for (const t of tasks.sort((a,b)=>priority(a)-priority(b))) {
        if (!t.missing.length) for (let i=0;i<t.optional;i++) {
            const p = !t.rules.length && prefs.policy==='any'
                ? anyOrder.find(p=>available.has(p.id))
                : !t.rules.length && prefs.policy==='strict'
                    ? free.find(p=>available.has(p.id)&&p.trainings.length===0)
                    : available.values().next().value;
            if (!p) break;
            add(t,p);
        }
        const missingSeats=t.remaining-t.out.assignments.length;
        t.out.status=missingSeats?'shortage':'complete';
        const missing = new Map();
        for (const key of t.missing) missing.set(key,(missing.get(key)??0)+1);
        t.out.reason=missingSeats ? `${missingSeats} Platz/Plätze offen · ` + (missing.size ? [...missing].map(([key,n])=>`${n}× ${key} fehlt`).join(' · ') :
            !t.rules.length&&prefs.policy==='strict'?'Ungeschultes verfügbares Personal fehlt':'Verfügbares Personal fehlt') :
            t.out.assignments.length?'Soll und Ausbildungsregeln nach Plan erfüllt':'Soll und Ausbildungsregeln erfüllt';
    }
    return results;
}

return { trainingRules, planBuilding };
})();
    const execution = (() => {
// Nur explizit bestätigte Pläne ausführen. Keine automatischen Wiederholungen
// von POSTs: ein Netzwerkfehler kann trotz erfolgreicher Änderung auftreten.
const { verificationPause, parseVehicleAssignments } = verification;

const validId = id => /^\d+$/.test(String(id));
const sameSet = (a,b) => a.size===b.size && [...a].every(x=>b.has(x));
const key = p => JSON.stringify([String(p.id), [...p.trainings].sort()]);
const planActionCount = r => r.assignments.length + (r.removals?.length ?? 0);
const executable = (r, allowPartial = false) => (r.status === 'complete' || (allowPartial === true && r.status === 'shortage')) && planActionCount(r) > 0;
function sameApprovedPlan(approved, fresh, allowPartial = false) {
    return !!fresh && executable(approved,allowPartial) && executable(fresh,allowPartial) && approved.status===fresh.status &&
        String(approved.id)===String(fresh.id) && approved.current===fresh.current && approved.target===fresh.target &&
        sameSet(new Set(approved.assignments.map(key)),new Set(fresh.assignments.map(key))) &&
        approved.assignments.length===fresh.assignments.length &&
        sameSet(new Set((approved.removals??[]).map(key)),new Set((fresh.removals??[]).map(key))) &&
        (approved.removals?.length??0)===(fresh.removals?.length??0);
}

// Bei direkter Ausführung gilt die Freigabe für die gewählten Fahrzeuge,
// nicht für einen vorab erstellten Gesamtplan. Jede Wache wird frisch geplant.
function directBuildingTargets(plans, prefs, reservedPeople) {
    if(prefs.skipBlocked===false && plans.some(p=>p.status==='blocked')) throw Object.assign(Error('Blockiertes Fahrzeug – Aktion gestoppt'),{stopVerification:true});
    const targets=plans.filter(p=>executable(p,prefs.allowPartial));
    const ids=targets.flatMap(p=>[...p.assignments,...(p.removals??[])].map(person=>String(person.id)));
    if(new Set(ids).size!==ids.length || ids.some(id=>!validId(id)||reservedPeople.has(id)))
        throw Object.assign(Error('Doppelte oder ungültige Personal-ID im wachenweisen Plan – Aktion gestoppt'),{stopVerification:true});
    for(const id of ids) reservedPeople.add(id);
    return new Set(targets.map(p=>String(p.id)));
}

// URLs stammen aus der aktuellen Spielseite, nicht aus frei erzeugten Links.
function assignmentPath(href, origin, vehicleId, personId) {
    if (!href || !validId(vehicleId) || !validId(personId)) throw Error('Zuweisungslink fehlt oder ID ungültig');
    const u = new URL(href, origin);
    if (u.origin!==origin || u.username || u.password || u.search || u.hash ||
        u.pathname!==`/vehicles/${vehicleId}/zuweisungDo/${personId}`) throw Error('Unerwarteter Zuweisungslink');
    return u.pathname;
}

function inspectAssignmentPage(doc, vehicleId, persons, caption, origin) {
    // Der bestehende Parser prüft Vollständigkeit und eindeutige Personal-IDs.
    // Für den Live-Abgleich ist die tatsächliche Menge maßgeblich; die Bindungen
    // des alten Wachen-Snapshots können sich durch eigene POSTs geändert haben.
    const assigned = parseVehicleAssignments(doc, persons.map(p=>({...p,bound:caption})), caption);
    const table = doc.querySelector('#personal_table');
    const counter = doc.querySelector('#count_personal');
    const text = counter?.parentElement?.textContent ?? '';
    const caps = [...text.matchAll(/Max\.\s*Personenzahl\s*:\s*(\d+)/gi)];
    const capacity = caps.length===1 ? Number(caps[0][1]) : null;
    if (!Number.isSafeInteger(capacity) || capacity<1) throw Error('Tatsächliche Fahrzeugkapazität nicht lesbar');
    const links = new Map(), removalLinks = new Map();
    for (const row of table.querySelectorAll('tbody tr')) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const id = attrs[0]?.getAttribute('personal_id');
        const removing = assigned.has(id);
        const buttons = [...row.querySelectorAll(removing?'a.btn-assigned':'a.btn-success')];
        if (buttons.length!==1) continue;
        const button=buttons[0];
        if (button.classList.contains('disabled') || button.getAttribute('aria-disabled')==='true') continue;
        const method=button.getAttribute('data-method');
        if (method && method.toLowerCase()!=='post') continue;
        try { (removing?removalLinks:links).set(id,assignmentPath(button.getAttribute('href'),origin,vehicleId,id)); } catch { /* kein sicherer Zuweisungslink */ }
    }
    return {assigned,capacity,links,removalLinks};
}

// Nur explizit lokale Fehler dürfen übersprungen werden. Unbekannte Fehler
// und systemweite HTTP-Probleme stoppen die gesamte Ausführung.
function executionFailureScope(error, skipBlocked = true) {
    if (!skipBlocked) return 'all';
    return ['vehicle','building'].includes(error?.executionScope) ? error.executionScope : 'all';
}
const scopedError = (message, executionScope, extra={}) => Object.assign(Error(message),{executionScope,...extra});
async function request(path, options={}, before=()=>{}) {
    await verificationPause();
    before();
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),25000);
    try {
        const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
        if (!response.ok || response.redirected) throw scopedError(`HTTP ${response.status}${response.redirected?' (Weiterleitung)':''}`,
            response.redirected || [401,403,429].includes(response.status) || response.status>=500 ? 'all' : 'vehicle');
        // POST-Antwort ist keine Bestätigung der Bindung. Sie muss trotzdem
        // vollständig empfangen werden, bevor der Zustand separat gelesen wird.
        return await response.text();
    } finally { clearTimeout(timer); }
}
function vehicleExecutionIO(vehicleId, persons, caption, csrf, shouldAbort=()=>false) {
    if (!validId(vehicleId) || !csrf) throw Error('Fahrzeug-ID oder CSRF-Token fehlt');
    return {
        read: async()=>{
            const html=await request(`/vehicles/${vehicleId}/zuweisung`);
            const doc=new DOMParser().parseFromString(html,'text/html');
            // A login page or other unexpected document must not be interpreted as a vehicle error.
            if(!doc.querySelector('#personal_table')) throw scopedError('Fahrzeug-Personaltabelle fehlt – Seite/Anmeldung prüfen','all');
            try { return inspectAssignmentPage(doc,vehicleId,persons,caption,location.origin); }
            catch(e) { throw scopedError(e.message,'vehicle'); }
        },
        post: async(path)=>{
            if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});
            // Nur ein harter Abbruch verhindert weitere POSTs des laufenden Fahrzeugs.
            await request(path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-CSRF-Token':csrf,'X-Requested-With':'XMLHttpRequest'}},()=>{if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});});
        }
    };
}

// Abhängigkeiten injizierbar für Tests ohne Netzwerk. Pro POST exakt die
// Personal-ID UND die vollständige Crew-Menge bestätigen, nicht nur den Zähler.
async function executeVehiclePlan(plan, currentCrew, io, {shouldStop=()=>false,shouldAbort=()=>false,onConfirmed=()=>{},onUncertain=()=>{},allowPartial=false}={}) {
    const expected = new Set(currentCrew.map(p=>String(p.id)));
    const additions=plan.assignments.map(p=>String(p.id));
    const removals=(plan.removals??[]).map(p=>String(p.id));
    const removing=removals.length>0;
    const changes=removing?removals:additions;
    const label=removing?'Entfernung':'Zuweisung';
    const actionLinks=live=>removing?live.removalLinks:live.links;
    if (!executable(plan,allowPartial) || expected.size!==currentCrew.length || expected.size!==plan.current ||
        !Number.isSafeInteger(plan.target) || plan.target<1 || (removing && (additions.length || plan.status!=='complete' || expected.size-removals.length!==plan.target)) ||
        (!removing && (plan.status==='complete' ? expected.size+additions.length!==plan.target : expected.size+additions.length>=plan.target)) ||
        new Set(changes).size!==changes.length || changes.some(id=>!validId(id)||(removing?!expected.has(id):expected.has(id)))) throw Error('Ungültiger Zuweisungsplan');
    if (shouldStop() || shouldAbort()) return {confirmed:0,stopped:true};
    let live=await io.read(), confirmed=0;
    if (!sameSet(live.assigned,expected) || live.capacity<plan.target) throw scopedError('Besatzung oder Kapazität seit der Planung geändert','vehicle',{confirmedCount:live.assigned.size});
    // Schon vor dem ersten POST alle vorgesehenen Personen auf der Live-Seite prüfen.
    const unavailable=changes.filter(id=>!actionLinks(live)?.has(id));
    if (unavailable.length) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht entfernbar':'nicht zuweisbar'} (Personal-ID: ${unavailable.join(', ')})`,'vehicle',{confirmedCount:expected.size});
    for (const id of changes) {
        if (shouldAbort()) return {confirmed,stopped:true};
        if (!actionLinks(live)?.has(id)) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht mehr entfernbar':'nicht mehr zuweisbar'} (Personal-ID: ${id})`,'vehicle',{confirmedCount:expected.size});
        if (live.capacity<plan.target || (removing?expected.size<=plan.target:expected.size>=plan.target)) throw scopedError('Fahrzeugkapazität nicht mehr ausreichend','vehicle',{confirmedCount:expected.size});
        const next=new Set(expected); if(removing) next.delete(id); else next.add(id);
        let postError=null;
        try { await io.post(actionLinks(live).get(id)); } catch(e) { postError=e; }
        // Wenn der Schreibzugriff sicher noch nicht begonnen hat, ist keine Nachprüfung nötig.
        if (postError?.noWrite) return {confirmed,stopped:true};
        // Selbst nach Abbruch/POST-Fehler immer noch genau einmal nachsehen.
        try { live=await io.read(); } catch(e) {
            onUncertain(); throw scopedError(`${label} ${id} nicht verifizierbar: ${e.message}${postError?' · POST: '+postError.message:''}`,executionFailureScope(e)==='all'||(postError&&executionFailureScope(postError)==='all')?'all':'building');
        }
        if (!sameSet(live.assigned,next)) {
            onUncertain(); throw scopedError(`${label} ${id} nicht eindeutig bestätigt${postError?' · POST: '+postError.message:''}`,postError&&executionFailureScope(postError)==='all'?'all':'building');
        }
        if(removing) expected.delete(id); else expected.add(id); confirmed++; onConfirmed({id,count:expected.size,...(removing?{removed:true}:{})});
        if (postError) throw Object.assign(Error(`Bindung bestätigt, aber POST meldete Fehler: ${postError.message}. Ausführung vorsorglich beendet.`),{confirmedCount:expected.size});
    }
    return {confirmed,stopped:false};
}

return { planActionCount, executable, sameApprovedPlan, directBuildingTargets, assignmentPath, inspectAssignmentPage, executionFailureScope, vehicleExecutionIO, executeVehiclePlan };
})();
    function assignmentInputs(raw,meta,station,prefs){
        const compact=raw.map(v=>({id:String(v.id),typeId:String(v.vehicle_type),buildingId:String(v.building_id),
            name:String(v.caption??''),type:meta[v.vehicle_type]?.caption??String(v.vehicle_type),
            assignedPersonnel:int(v.assigned_personnel_count),maxPersonnelOverride:v.max_personnel_override==null?null:int(v.max_personnel_override)??-1}));
        const rows=compact.map(v=>assignment.assignmentRow(v,station,meta[v.typeId],prefs.types[v.typeId])).filter(Boolean);
        // API count is an optional shortcut only; otherwise use verified bindings.
        const selected=rows.filter(r=>r.status!=='ignored'&&!(prefs.skipFull&&r.status==='equal'));
        return {compact,rows:selected,skipped:rows.length-selected.length};
    }
    if(typeof module==='object'&&module.exports){
        module.exports={int,group,category,phase,countdown,timestamp,extState,levelCosts,capacity,demand,summarizePeople,readSchools,findPanelMount,crewTextNode,relevantSchoolTypes,schoolSelection,assignmentInputs,clockDisplay,staffingRequirement,extensionToggleSpec,inspectToggleState,executeExtensionToggle,applyConfirmedExtension};return;
    }
    const match=location.pathname.match(/^\/buildings\/([1-9]\d*)(\/personals)?\/?$/);
    if(!match||document.getElementById('lss-wa-panel'))return;
    const id=match[1], isPersonnel=!!match[2];
    const heading=document.querySelector('h1[building_type], h1');
    const table=document.querySelector('#vehicle_table');
    // Schulen, Kauf-/Bearbeitungsseiten und fremde Gebäude nicht verändern.
    if(!heading||document.querySelector('form[action$="/education"]')||
        [...document.querySelectorAll('dt')].some(x=>/^Besitzer\s*:/i.test(norm(x.textContent))))return;
    const origin=location.origin;
    const linkPath = el => {try{const u=new URL(el.getAttribute('href'),origin);return u.origin===origin?u.pathname:null;}catch{return null;}};
    const ownedHint= [...document.querySelectorAll('a[href]')].some(a=>[
        '/buildings/'+id+'/edit','/buildings/'+id+'/personals','/buildings/'+id+'/active'
    ].includes(linkPath(a)));
    if(!isPersonnel&&!ownedHint&&!table)return;
    const start=performance.now();
    const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
    const button=(label,fn,cls='btn-default')=>{const n=el('button','btn btn-xs '+cls,label);n.type='button';n.addEventListener('click',fn);return n;};
    const anchor=(label,href)=>{const n=el('a','btn btn-default btn-xs',label);n.href=href;return n;};
    const style=el('style');style.textContent=
        '#lss-wa-panel{display:block;box-sizing:border-box;clear:both;width:100%;min-width:0;margin:12px 0;padding:0;border:1px solid rgba(128,128,128,.5);border-radius:4px;color:inherit;background:transparent}'+
        '#lss-wa-panel .wa-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}'+
        '#lss-wa-panel .wa-title{font-size:13px;font-weight:600;white-space:nowrap}'+
        '#lss-wa-panel .wa-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0}'+
        '.lss-wa-recruit{display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;vertical-align:middle;margin-left:12px;padding:2px 0;max-width:100%;text-align:left}'+
        '.lss-wa-recruit.wa-recruit-fallback{display:flex;margin:0;padding:7px 10px;border-top:1px solid rgba(128,128,128,.35)}'+
        '.lss-wa-recruit:empty{display:none}'+
        '.lss-wa-recruit .wa-muted{font-size:12px;opacity:.9}'+
        '.lss-wa-recruit input[type=number]{width:80px;height:26px;padding:2px 6px}'+
        '.lss-wa-recruit .btn{font-size:12px;padding:4px 8px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav{display:flex;align-items:center;gap:5px;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-nav .btn{font-size:12px;padding:5px 10px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav .wa-selected{background:#bd2529!important;color:#fff!important;border-color:#a51e22!important}'+
        '#lss-wa-panel .wa-content{padding:10px 12px;border-top:1px solid rgba(128,128,128,.35);min-width:0}'+
        '#lss-wa-panel [hidden]{display:none!important}'+
        '#lss-wa-panel table{width:100%;margin:4px 0;font-size:13px}'+
        '#lss-wa-panel td,#lss-wa-panel th{padding:6px 8px;vertical-align:middle;border-bottom:1px solid rgba(128,128,128,.2)}'+
        '#lss-wa-panel th{background:rgba(128,128,128,.12)}'+
        '#lss-wa-panel .wa-scroll{max-height:300px;overflow:auto}'+
        '#lss-wa-panel .wa-muted{opacity:.85;font-size:12px}'+
        '#lss-wa-panel .wa-status{padding:6px 10px;border-top:1px solid rgba(128,128,128,.35);font-size:12px;overflow-wrap:anywhere}'+
        '#lss-wa-panel .wa-red{color:#d9534f}#lss-wa-panel .wa-green{color:#5cb85c}'+
        '#lss-wa-panel input[type=number]{width:90px;height:30px;padding:3px 6px}'+
        '#lss-wa-panel .wa-recruit .btn{font-size:12px;padding:5px 9px;line-height:1.35}'+
        '.lss-wa-extensions{margin:4px 0 7px;text-align:left}'+
        '.lss-wa-extensions[hidden],#lss-wa-extension-label[hidden]{display:none!important}'+
        '.lss-wa-extension-grid{display:flex;flex-direction:column;gap:3px;align-items:flex-start}'+
        '.lss-wa-extension-item{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-height:20px;white-space:normal}'+
        '.lss-wa-extension-item .label{font-size:12px;line-height:1.5;padding:2px 6px}'+
        '.lss-wa-extension-item .lss-wa-toggle{border:1px solid transparent;cursor:pointer;vertical-align:middle;font-family:inherit}'+
        '.lss-wa-extension-item .lss-wa-toggle:hover:not(:disabled),.lss-wa-extension-item .lss-wa-toggle:focus-visible{filter:brightness(1.13);outline:1px solid currentColor;outline-offset:1px}'+
        '.lss-wa-extension-item .lss-wa-toggle:disabled{opacity:.65;cursor:wait}'+
        '.lss-wa-extension-item .lss-wa-toggle[aria-busy="true"]{min-width:34px}'+
        '.lss-wa-extension-refresh{margin-top:5px;font-size:12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}'+
        '.lss-wa-extension-refresh[hidden]{display:none!important}'+
        '.lss-wa-staffing{font-weight:600;font-variant-numeric:tabular-nums}'+
        '.lss-wa-extension-item .lss-wa-build-state{background:#ffcf70!important;color:#382500!important;font-weight:700;font-size:12px;border:1px solid #b58027;border-radius:4px;padding:3px 7px;line-height:1.4;white-space:nowrap}'+
        '.lss-wa-clock{display:inline-block;background:rgba(127,127,127,.13);color:inherit;border:1px solid #b58027;border-radius:4px;padding:3px 8px;font-size:13px;font-weight:600;line-height:1.4;white-space:nowrap;font-variant-numeric:tabular-nums}'+
        '#lss-wa-panel .wa-assignment-heading{font-size:14px;font-weight:600;margin:0 0 7px}'+
        '#lss-wa-panel .wa-assignment-config{margin:8px 0;padding:8px;border:1px solid rgba(128,128,128,.35);border-radius:4px}'+
        '#lss-wa-panel .wa-assignment-config summary{cursor:pointer;font-weight:600;margin-bottom:6px}'+
        '#lss-wa-panel .wa-assignment-settings{display:flex;gap:10px;align-items:center;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-assignment-settings label{margin:0;font-weight:normal}'+
        '.lss-wa-vehicle-action{display:inline-flex;align-items:center;gap:8px;margin-left:10px;white-space:nowrap;vertical-align:middle}'+
        '#vehicle_table .lss-wa-assign{min-width:108px;padding:5px 12px;font-size:12px;line-height:1.45;text-align:center;white-space:nowrap}'+
        '#vehicle_table .lss-wa-crew{font-variant-numeric:tabular-nums;white-space:nowrap}';
    document.head.append(style);
    const panel=el('section');panel.id='lss-wa-panel';
    const recruit=el('span','lss-wa-recruit'),top=el('div','wa-toolbar'),nav=el('div','wa-nav'),title=el('strong','wa-title','Erweiterte Wachenansicht');
    const status=el('div','wa-status','Wachendaten werden geladen …');status.setAttribute('role','status');
    top.append(title,nav);panel.append(top,status,recruit);recruit.classList.add('wa-recruit-fallback');
    const sections=[];let activeSection=null;
    function openSection(section){
        activeSection=activeSection===section?null:section;
        for(const entry of sections){
            const active=entry===activeSection;
            entry.d.hidden=!active;entry.s.classList.toggle('wa-selected',active);entry.s.setAttribute('aria-expanded',String(active));
        }
    }
    function detail(name){
        const d=el('div','wa-content'),s=button(name,()=>openSection(section)),body=el('div');
        const section={d,s,body};d.hidden=true;d.append(body);s.setAttribute('aria-expanded','false');
        d.id='lss-wa-section-'+sections.length;s.setAttribute('aria-controls',d.id);
        sections.push(section);nav.append(s);panel.append(d);return section;
    }
    const education=detail('Ausbildungen & Ausbildungsbedarf'),schools=detail('Schulen / Lehrgänge'),assigner=detail('Personalzuweiser / Einstellungen');
    const debug=new URLSearchParams(location.search).get('lss-wa-debug')==='1';
    const diag=debug?detail('Diagnose'):null;
    if(diag)diag.s.title='Version 1.2.0-dev.1 · Ladezeiten';
    const extensionBox=el('div','lss-wa-extensions'),ext={body:el('div','lss-wa-extension-grid')};
    const extensionRefresh=el('div','lss-wa-extension-refresh');
    extensionRefresh.hidden=true;
    const reloadNative=button('Seite aktualisieren',()=>{if(!busy)location.reload();});
    extensionRefresh.append(el('span',null,'Spielinterne Ausbauansicht ggf. veraltet.'),reloadNative);
    extensionBox.append(ext.body,extensionRefresh);extensionBox.hidden=true;
    const mount=findPanelMount(document,heading,isPersonnel);
    if(mount.before)mount.node.before(panel);else mount.node.after(panel);
    const info=[...document.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Stufe|Einsatzbereitschaft|Fahrzeuge|Personal)\s*:/i.test(norm(dt.textContent))));
    if(!isPersonnel&&info){
        const dt=el('dt',null,'Erweiterungen:'),dd=el('dd');dd.append(extensionBox);
        dt.id='lss-wa-extension-label';dt.hidden=true;info.append(dt,dd);
    }else if(!isPersonnel)panel.before(extensionBox);
    // Append to the existing Personal: value, after its native advertising
    // controls. If the markup differs, use the lower row inside the panel.
    let staffingLabel=null,staffingValue=null;
    if(!isPersonnel&&info){
        const personalLabel=[...info.querySelectorAll('dt')].find(dt=>/^Personal\s*:?\s*$/i.test(norm(dt.textContent)));
        const personalValue=personalLabel?.nextElementSibling;
        if(personalValue?.tagName==='DD'){
            personalValue.append(recruit);recruit.classList.remove('wa-recruit-fallback');
            staffingLabel=el('dt',null,'Personalbedarf:');staffingValue=el('dd','lss-wa-staffing');
            staffingLabel.hidden=true;staffingValue.hidden=true;
            personalValue.after(staffingLabel,staffingValue);
        }
    }
    const report=(msg,error=false)=>{status.textContent=msg;status.hidden=!error&&/^(Übersicht geladen\.|Wachendaten geladen\.)$/.test(msg);status.classList.toggle('wa-red',error);};
    const times=new Map();const timed=(key,t)=>{times.set(key,t);if(diag)diag.body.textContent=[...times].map(([k,v])=>k+': '+Math.round(v)+' ms').join(' · ');};
    const clocks=new Map();let ticker=null;
    function bindClock(target,source,end){
        clocks.set(target,{source,end});
        if(!ticker){ticker=setInterval(tick,1000);window.addEventListener('pagehide',()=>clearInterval(ticker),{once:true});}
        if(target.isConnected)tick();
    }
    function tick(){
        for(const [target,x] of clocks){
            if(!target.isConnected){clocks.delete(target);continue;}
            const text=x.source?.isConnected?norm(x.source.textContent):'';
            const display=clockDisplay(text,x.end);if(target.textContent!==display)target.textContent=display;
        }
        if(!clocks.size&&ticker){clearInterval(ticker);ticker=null;}
    }
    function renderTable(container,headers,rows){
        container.replaceChildren();
        const wrap=el('div','wa-scroll'),t=el('table','table-condensed'),head=el('thead'),hr=el('tr');
        for(const h of headers)hr.append(el('th',null,h));head.append(hr);t.append(head);
        const body=el('tbody');for(const row of rows){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value??'–');tr.append(td);}body.append(tr);}
        t.append(body);wrap.append(t);container.append(wrap);
    }
    async function request(url,opts={},kind='json'){
        const t=performance.now(),u=new URL(url,origin);
        const same=u.origin===origin;
        if(!same&&u.origin!=='https://api.lss-manager.de')throw Error('Unerwartete Adresse');
        const r=await fetch(u.href,{credentials:same?'same-origin':'omit',cache:'no-store',signal:AbortSignal.timeout(20000),...opts});
        const final=new URL(r.url||u.href);
        if(!r.ok||final.origin!==u.origin||/\/sign_in(?:\/|$)/.test(final.pathname))throw Error('HTTP '+r.status+' / '+u.pathname);
        const value=kind==='json'?await r.json():kind==='text'?await r.text():null;
        timed(u.pathname,performance.now()-t);return value;
    }
    async function readBuilding(){
        const data=await request('/api/buildings/'+id),b=data.result??data;
        if(String(b?.id)!==id)throw Error('Eigene Wache nicht bestätigt');
        return b;
    }
    async function metadata(type){
        const key='lss-wa-meta-v1:'+type,now=Date.now();
        try{const c=JSON.parse(sessionStorage.getItem(key));if(c&&now-c.at<86400000&&now>=c.at&&c.data&&typeof c.data==='object')return c.data;}catch{}
        const d=await request('https://api.lss-manager.de/de_DE/'+type);
        if(!d||typeof d!=='object')throw Error('Metadaten unlesbar');
        try{sessionStorage.setItem(key,JSON.stringify({at:now,data:d}));}catch{}
        return d;
    }
    let b=null,vehicles=null,vm=null,bm=null,people=null, busy=false, blocked=false;
    const pendingButtons=new Set();
    function lock(v){busy=v;for(const x of pendingButtons){if(!x.isConnected){pendingButtons.delete(x);continue;}x.disabled=v||blocked;}}
    function actionButton(label,fn,cls){const n=button(label,fn,cls);pendingButtons.add(n);n.disabled=busy||blocked;return n;}
    async function write(label,fn){
        if(busy||blocked)return;
        lock(true);report(label+' …');
        try{await fn();report(label+' bestätigt.');}
        catch(e){blocked=true;report(e.message+' – keine Wiederholung; Seite neu laden und Zustand prüfen.',true);}
        finally{lock(false);}
    }
    function renderRecruit(){
        recruit.replaceChildren();if(!types.has(Number(b?.building_type)))return;
        const target=int(b.personal_count_target),p=phase(b);
        const input=el('input','form-control input-sm');input.type='number';input.min='0';input.step='1';input.value=target??'';input.setAttribute('aria-label','Personalziel');
        const native=document.querySelector('input[name="building[personal_count_target]"]');
        if(native?.hasAttribute('max'))input.max=native.max;
        const save=actionButton('Speichern',()=>{const n=int(input.value);if(n===null||!input.checkValidity()){report('Gültige Ganzzahl eingeben.',true);return;}if(n===target)return;
            write('Personalziel',async()=>{
                const fresh=await readBuilding();if(!types.has(Number(fresh.building_type))||int(fresh.personal_count_target)!==target)throw Error('Personalziel hat sich geändert');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                await request('/buildings/'+id+'?personal_count_target_only=1',{method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({_method:'put',authenticity_token:token,'building[personal_count_target]':String(n)})},'none');
                b=await readBuilding();if(int(b.personal_count_target)!==n)throw Error('Personalziel nicht bestätigt');renderRecruit();
            });
        },'btn-success');
        recruit.append(el('span',null,'Personalziel:'),input,save);
        const info=el('span','wa-muted',p==='auto'?'Automatische Werbung aktiv':p==='manual'?'Werbephase: '+int(b.hiring_phase)+' Tag(e) laut API':p==='off'?'Keine Werbung aktiv':'Werbestatus unbekannt');
        recruit.append(info);
        const timer=[...document.querySelectorAll('[id*="hir" i][id*="countdown" i], [id*="recruit" i][id*="countdown" i]')].find(x=>!panel.contains(x)&&!recruit.contains(x));
        const end=timestamp(b.hiring_end_at??b.hiring_ends_at??b.hiring_phase_end_at);
        if(p==='manual'&&(timer||end!==null)){const clock=el('span','lss-wa-clock');recruit.append(clock);bindClock(clock,timer,end);}
        else if(p==='manual')recruit.append(el('span','wa-muted','(genaue Restzeit nicht verfügbar)'));
        const hire=mode=>write('Personalwerbung',async()=>{
            const fresh=await readBuilding();
            if(!types.has(Number(fresh.building_type))||phase(fresh)!==p)throw Error('Werbestatus hat sich geändert');
            if(mode==='automatic'&&(window.user_premium!==true||int(fresh.personal_count_target)<=0))throw Error('Premium oder Personalziel fehlt');
            await request('/buildings/'+id+'/hire_do/'+mode,{},'none');
            b=await readBuilding();
            if(mode==='0'?phase(b)!=='off':mode==='automatic'?phase(b)!=='auto':phase(b)!=='manual'||int(b.hiring_phase)!==Number(mode))throw Error('Werbephase nicht bestätigt');
            renderRecruit();
        });
        if(p==='off'){
            for(const n of [1,2,3])recruit.append(actionButton(n+(n===1?' Tag':' Tage'),()=>hire(String(n))));
            if(window.user_premium===true)recruit.append(actionButton('Automatisch',()=>hire('automatic')));
        }else if(p==='manual'||p==='auto')recruit.append(actionButton('Werbung abbrechen',()=>hire('0'),'btn-danger'));
        if(!document.querySelector('a[href="/buildings/'+id+'/personals"]'))recruit.append(anchor('Personal','/buildings/'+id+'/personals'));
    }
    function nativeExtRows(){
        return [...document.querySelectorAll('#ausbauten table tbody tr')].map(row=>{
            const name=norm(row.querySelector('b,strong')?.textContent).replace(/^Zur Warteschlange hinzufügen:\s*/i,'');
            const source=row.querySelector('[id^="extension_countdown_"], [id*="countdown" i], time[datetime], [data-countdown]');
            const end=timestamp(source?.getAttribute('datetime')??source?.getAttribute('data-countdown')??source?.getAttribute('data-end-time'));
            return {name,source,end,row};
        }).filter(x=>x.name);
    }
    function renderStaffing(){
        if(!staffingValue||!staffingLabel||!ownedHint||!types.has(Number(b?.building_type)))return;
        staffingLabel.hidden=false;staffingValue.hidden=false;
        const result=staffingRequirement(vehicles,vm);
        staffingValue.textContent=!result?'Nicht verfügbar':result.unknown?
            'Mindestens '+fmt(result.total)+' Personen ('+fmt(result.unknown)+' Fahrzeuge unklar)':
            fmt(result.total)+' Personen';
        staffingValue.title='Summe der maximalen Besatzungen vorhandener Fahrzeuge, inklusive Status 6 und individueller Fahrzeugmaxima; keine Reserve und keine Ausbildungsprüfung.';
    }
    async function toggleExtension(spec,badge){
        if(busy||blocked)return;
        const previousText=badge.textContent,t=performance.now();
        badge.textContent='…';badge.setAttribute('aria-busy','true');
        try{await write(spec.caption+(spec.enabled?' deaktivieren':' aktivieren'),async()=>{
            const token=document.querySelector('meta[name="csrf-token"]')?.content;
            if(!token)throw Error('CSRF-Token fehlt');
            const buildingId=spec.buildingId;
            if(buildingId!==id||!ownedHint)throw Error('Eigene Wache nicht bestätigt');
            await executeExtensionToggle(spec,{
                read:async()=>inspectToggleState(await request('/api/v2/buildings?after='+(Number(buildingId)-1)+'&limit=1'),spec),
                post:()=>request('/buildings/'+buildingId+'/extension_ready/'+spec.metaIndex+'/'+buildingId,{
                    method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({authenticity_token:token,_method:'post'})
                },'none'),
                wait:()=>new Promise(resolve=>setTimeout(resolve,500))
            });
            // The final live read confirmed the target. Update only the local
            // extension state and custom summary; do not navigate or reload.
            b=applyConfirmedExtension(b,spec,!spec.enabled);
            renderExtensions();
            extensionRefresh.hidden=false;
            timed('Erweiterung umschalten gesamt',performance.now()-t);
        });}finally{
            if(badge.isConnected){badge.textContent=previousText;badge.removeAttribute('aria-busy');}
        }
    }
    function renderExtensions(){
        if(isPersonnel)return;
        const raw=Array.isArray(b?.extensions)?b.extensions:null,native=nativeExtRows();
        const label=document.getElementById('lss-wa-extension-label');
        const by=group(raw??[],e=>norm(e.caption)||'Unbekannte Erweiterung'),catalog=bm?.[category(b)]?.extensions;
        const names=new Set([...by.keys(),...native.map(x=>x.name),...(Array.isArray(catalog)?catalog.map(x=>norm(x?.caption)).filter(Boolean):[])]);
        extensionBox.hidden=names.size===0;if(label)label.hidden=extensionBox.hidden;
        ext.body.replaceChildren();
        const cls=state=>state==='Aktiv'?'label-success':state==='Nicht gebaut'?'label-danger':state.includes('Bau')||state==='Warteschlange'?'label-warning':'label-default';
        for(const name of names){
            const owned=by.get(name)??[],dom=native.filter(x=>x.name===name),item=el('div','lss-wa-extension-item');
            const offers=dom.filter(x=>!x.source&&x.row.querySelector('a[href*="/extension/credits/"],a[href*="/extension/coins/"],form[action*="/extension/credits/"]'));
            const timers=dom.filter(x=>x.source),queued=dom.filter(x=>!x.source&&/in der Warteschlange|wartet auf|Warteschlangenposition/i.test(norm(x.row.textContent)));
            const ready=owned.filter(e=>e.available===true),pending=owned.filter(e=>e.available===false);
            const states=[...group(ready,extState)].map(([state,items])=>({state,n:items.length}));
            if(timers.length)states.push({state:'Im Bau',n:timers.length,timers});
            if(queued.length)states.push({state:'Warteschlange',n:queued.length});
            const explicit=pending.map(e=>timestamp(e.available_at??e.finished_at??e.finish_at)).filter(x=>x!==null);
            if(!timers.length&&explicit.length)states.push({state:'Im Bau',n:explicit.length,timers:explicit.map(end=>({source:null,end}))});
            const unknown=Math.max(0,pending.length-Math.max(timers.length,explicit.length)-queued.length);
            if(unknown)states.push({state:'Im Bau / Warteschlange',n:unknown});
            if(offers.length)states.push({state:'Nicht gebaut',n:offers.length});
            if(!states.length)states.push({state:owned.length||!raw?'Unklar':'Nicht gebaut',n:owned.length||1});
            item.append(el('strong',null,name));
            for(const st of states){
                const text=(st.n>1?st.n+'× ':'')+(st.state==='Aktiv'?'✓':st.state==='Nicht gebaut'?'✕':st.state);
                const spec=ownedHint&&st.n===1?extensionToggleSpec(b,bm,name,st.state):null;
                let badge;
                if(spec){
                    badge=actionButton(text,()=>toggleExtension(spec,badge),'lss-wa-toggle');
                    badge.className='label '+cls(st.state)+' lss-wa-toggle';
                    const verb=spec.enabled?'deaktivieren':'aktivieren';
                    badge.title=name+' '+verb;badge.setAttribute('aria-label',name+' '+verb);
                }else{
                    badge=el('span','label '+cls(st.state),text);
                    badge.title=st.n+' × '+st.state;
                }
                if(st.state.includes('Bau')||st.state==='Warteschlange')badge.classList.add('lss-wa-build-state');
                item.append(badge);
                for(const timer of st.timers??[]){const c=el('span','lss-wa-clock');item.append(c);bindClock(c,timer.source,timer.end);}
            }
            ext.body.append(item);
        }
        tick();
    }
    function augmentVehicles(){
        if(!table||!vehicles||!ownedHint)return;
        const map=new Map(vehicles.map(v=>[String(v.id),v]));
        let changedCrew=false;
        for(const row of table.querySelectorAll('tbody tr')){
            const a=[...row.querySelectorAll('a[href]')].find(a=>/^\/vehicles\/[1-9]\d*$/.test(linkPath(a)??''));
            if(!a)continue;const vid=linkPath(a).split('/').pop(),v=map.get(vid);
            if(!v||row.querySelector('.lss-wa-vehicle-action'))continue;
            const max=capacity(v,vm?.[v.vehicle_type]),actual=int(v.assigned_personnel_count);
            const cell=row.cells[row.cells.length-1];
            if(cell&&max!==0){
                const native=crewTextNode(cell);
                if(native&&actual!==null&&max!==null){
                    const value=el('span','lss-wa-crew',fmt(actual)+' / '+fmt(max));value.title='Zugewiesenes Personal laut API / maximale Besatzung';
                    native.replaceWith(value);changedCrew=true;
                }
                const holder=el('span','lss-wa-vehicle-action'),assign=anchor('Personal zuweisen','/vehicles/'+vid+'/zuweisung');
                assign.classList.remove('btn-xs');assign.classList.add('btn-sm','lss-wa-assign');
                holder.append(assign);cell.append(holder);
            }
            const fms=row.querySelector('.building_list_fms_2, .building_list_fms_6');
            if(!fms)continue;
            const old=fms.classList.contains('building_list_fms_2')?2:6;
            if(Number(v.fms_real??v.fms??v.state)!==old)continue;
            const target=old===2?6:2;
            const toggle=actionButton('→ '+target,()=>write('FMS '+target,async()=>{
                const get=async()=>{const d=await request('/api/v2/vehicles/'+vid);const q=d.result??d;
                    if(String(q.id)!==vid||String(q.building_id)!==id)throw Error('Fahrzeugzuordnung nicht bestätigt');return Number(q.fms_real??q.fms??q.state);};
                if(await get()!==old)throw Error('FMS hat sich geändert');
                await request('/vehicles/'+vid+'/set_fms/'+target,{},'none');
                if(await get()!==target)throw Error('FMS nicht bestätigt');
                location.reload();
            }));
            toggle.classList.add('lss-wa-vehicle-action');fms.after(toggle);
        }
        if(changedCrew){
            const th=[...table.querySelectorAll('thead th')].find(x=>/^Besatzung\s*\(Maximal\)$/i.test(norm(x.textContent)));
            if(th){const text=[...th.childNodes].find(n=>n.nodeType===3&&/Besatzung/.test(n.textContent));if(text)text.textContent='Besatzung (Aktuell / Maximal)';}
        }
    }
    function parsePeople(doc){
        const t=doc.querySelector('#personal_table');if(!t)throw Error('Personaltabelle fehlt');
        const h=[...t.querySelectorAll('thead th')].map(x=>norm(x.textContent));
        const ti=h.indexOf('Ausbildung'),bi=h.indexOf('Gebunden an'),si=h.indexOf('Status');
        if([ti,bi,si].some(i=>i<0))throw Error('Unbekannte Personaltabelle');
        if(doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a'))throw Error('Personalliste ist paginiert');
        const result=[],seen=new Set();
        for(const row of t.querySelectorAll('tbody tr')){
            const pid=row.querySelector('input.personal-delete-checkbox')?.value;
            if(!/^\d+$/.test(pid??'')||seen.has(pid))throw Error('Personalzeile nicht eindeutig');seen.add(pid);
            let keys;try{keys=JSON.parse(row.getAttribute('data-filterable-by'));}catch{}
            if(!Array.isArray(keys)||keys.some(k=>typeof k!=='string'))throw Error('Ausbildungsschlüssel fehlen');
            const labels=norm(row.cells[ti]?.textContent).split(/\s*,\s*/).filter(Boolean);
            const state=norm(row.cells[si]?.textContent), course=state.match(/^Im Unterricht\s*:\s*(.+)$/i)?.[1]??null;
            result.push({keys:[...new Set(keys)],labels,bound:norm(row.cells[bi]?.textContent),course});
        }
        if(int(b.personal_count)!==result.length)throw Error('Personalliste unvollständig oder Bestand geändert ('+result.length+' / '+b.personal_count+')');
        return result;
    }
    function renderEducation(){
        if(!people)return;
        const sum=summarizePeople(people), req=vehicles&&vm?demand(vehicles,vm):null;
        const keys=new Set([...sum.trained.keys(),...(req?.needs.keys()??[])]);
        const rows=[...keys].map(k=>{
            const n=sum.trained.get(k)??0,need=req?.needs.get(k)??(req?0:null);
            const missing=need===null?null:Math.max(0,need-n);
            return [sum.names.get(k)||k,fmt(n),fmt(need),fmt(missing)];
        }).sort((a,b)=>a[0].localeCompare(b[0],'de'));
        education.body.replaceChildren(el('div',null,fmt(people.length)+' Personal · '+fmt(sum.unbound)+' ungebunden · '+fmt(sum.untrained)+' ohne abgeschlossene Ausbildung · '+fmt(sum.inClass)+' im Unterricht'));
        const tbl=el('div');renderTable(tbl,['Einzelausbildung','Abgeschlossen','Bedarf*','Fehlend*'],rows);education.body.append(tbl);
        if(sum.learning.size){const lesson=el('div');renderTable(lesson,['Laufender Lehrgang','Anzahl'],[...sum.learning]);education.body.append(lesson);}
        const combo=el('details'),s=el('summary',null,'Ausbildungskombinationen'),c=el('div');
        renderTable(c,['Ausbildung(en)','Anzahl','Ohne Fahrzeug','Im Unterricht'],[...sum.combinations].map(([k,v])=>[k,v.count,v.unbound,v.learning]));combo.append(s,c);education.body.append(combo);
        education.body.append(el('div','wa-muted','* Rechnerischer Mindestbedarf je Qualifikation bei maximaler Besatzung; keine Zuordnungsprüfung. Mehrfachqualifikationen können nicht gleichzeitig mehrere Fahrzeuge besetzen. '+(req?(req.unknown?req.unknown+' Fahrzeug(e) mit unklaren Anforderungen nicht berücksichtigt.':''):'Fahrzeugmetadaten fehlen.')));
        education.s.textContent='Ausbildungen ('+sum.trained.size+' Qualifikationen)';
    }
    async function loadPeople(){
        if(people)return;
        education.body.textContent='Personalliste wird geladen …';
        const t=performance.now();
        try{
            const doc=isPersonnel?document:new DOMParser().parseFromString(await request('/buildings/'+id+'/personals',{},'text'),'text/html');
            people=parsePeople(doc);renderEducation();timed('Personalauswertung gesamt',performance.now()-t);
        }catch(e){education.body.textContent=e.message;education.body.append(button('Erneut laden',loadPeople));}
    }
    let schoolLoading=false,schoolCache=null;
    const cacheKey='lss-wa-schools-v5:'+String(window.user_id??'session');
    // Remove obsolete navigation indices without touching unrelated script settings.
    try{
        for(let i=sessionStorage.length-1;i>=0;i--){
            const key=sessionStorage.key(i);
            if(key?.startsWith('lss-wa-building-index-v3:')||key?.startsWith('lss-wa-building-index-v4:'))sessionStorage.removeItem(key);
        }
    }catch{}
    async function loadSchoolList(progress=()=>{}){
        const valid=c=>c&&Date.now()>=c.at&&Date.now()-c.at<900000&&Array.isArray(c.schools)&&c.schools.every(x=>/^[1-9]\d*$/.test(String(x.id))&&schoolTypes.has(Number(x.building_type)));
        if(valid(schoolCache))return schoolCache.schools;
        try{
            const c=JSON.parse(sessionStorage.getItem(cacheKey));
            if(valid(c)){schoolCache=c;return c.schools;}
        }catch{}
        const schools=await readSchools(url=>request(url),origin,progress);
        schoolCache={at:Date.now(),schools};
        try{sessionStorage.setItem(cacheKey,JSON.stringify(schoolCache));}catch{}
        return schools;
    }
    async function loadSchools(refresh=false){
        if(schoolLoading)return;schoolLoading=true;schools.body.textContent='Eigene Schulen werden gesucht …';
        try{
            if(refresh){schoolCache=null;try{sessionStorage.removeItem(cacheKey);}catch{}}
            const t=performance.now();
            const list=await loadSchoolList((page,count,total)=>{schools.body.textContent='Schulen suchen · Seite '+page+' · '+fmt(count)+(total===null?'':' / '+fmt(total))+' Gebäude geprüft …';});
            const selected=schoolSelection(list,b.building_type);
            selected.sort((x,y)=>Number(String(y.leitstelle_building_id)===String(b.leitstelle_building_id))-Number(String(x.leitstelle_building_id)===String(b.leitstelle_building_id))||norm(x.caption).localeCompare(norm(y.caption),'de'));
            renderTable(schools.body,['Passende eigene Schule',''],selected.map(x=>[norm(x.caption),anchor('Lehrgänge öffnen','/buildings/'+x.id)]));
            schools.body.append(button('Schulliste aktualisieren',()=>loadSchools(true)));
            if(!selected.length)schools.body.append(el('div','wa-muted','Keine eigenen Schulen des passenden Schultyps gefunden.'));
            timed('Schulsuche gesamt',performance.now()-t);
        }catch(e){schools.body.textContent=e.message;schools.body.append(button('Schulen erneut suchen',()=>loadSchools()));}
        finally{schoolLoading=false;}
    }
    education.body.append(button('Personal & Ausbildungsbedarf laden',loadPeople));
    schools.body.append(button('Eigene Schulen suchen',loadSchools),el('div','wa-muted','Nur zur Organisation der Wache passende eigene Schulen. Kein Lehrgang wird gestartet.'));
    // Wachenweiser Adapter für die Planungs- und Ausführungslogik des Verwaltungs-Dashboards.
    let approved=null,stopAssignment=false,assignmentRunning=false;
    const prefs={types:Object.create(null),policy:'strict',skipUntrained:false,skipFull:true,allowPartial:false,removeExcess:false};
    const prefKey='lss-wa-assignment-v1';
    try{const p=JSON.parse(localStorage.getItem(prefKey));if(p&&typeof p==='object'){
        if(['strict','prefer','any'].includes(p.policy))prefs.policy=p.policy;
        prefs.skipUntrained=p.skipUntrained===true;prefs.skipFull=p.skipFull!==false;prefs.allowPartial=p.allowPartial===true;
        for(const [k,v] of Object.entries(p.types??{}))if(/^\d+$/.test(k)&&v&&typeof v==='object')prefs.types[k]={ignored:v.ignored===true,target:int(v.target)};
    }}catch{}
    function savePrefs(){try{localStorage.setItem(prefKey,JSON.stringify(prefs));}catch{}approved=null;}
    async function assignmentSnapshot(){
        if(!vehicles||!vm||!ownedHint)throw Error('Fahrzeugbestand oder Metadaten fehlen');
        const fresh=await readBuilding();
        if(!types.has(Number(fresh.building_type))||int(fresh.personal_count)===null)throw Error('Personalbestand unklar');
        const station={id,name:String(fresh.caption??heading.textContent),personal:int(fresh.personal_count),vehicles:vehicles.length};
        const {compact,rows,skipped}=assignmentInputs(vehicles,vm,station,prefs);
        const snapshot=await verification.verifyBuilding(station,compact,{vehicleIds:rows.map(r=>r.v.id),detailed:true,vehicleMeta:vm,shouldStop:()=>stopAssignment});
        if(stopAssignment)throw Error('Abgebrochen');
        if([...snapshot.bindings.values()].some(x=>x.stopVerification))throw Error('Einzelprüfung fehlgeschlagen; keine Ausführung');
        return {snapshot,plans:planning.planBuilding(rows,snapshot,vm,prefs),skipped};
    }
    function renderAssigner(){
        assigner.body.replaceChildren();
        if(!vm||!vehicles){assigner.body.textContent='Fahrzeugdaten oder Metadaten fehlen.';return;}
        const settings=el('div','wa-assignment-settings'),settingsTitle=el('div','wa-assignment-heading','Einstellungen Personalzuweiser'),note=el('div','wa-muted','Nur diese Wache · bestehende Bindungen bleiben erhalten · keine Zuweisung ohne Bestätigung.');
        const policy=el('select','form-control input-sm');policy.style.width='auto';
        for(const [value,name] of [['strict','Ohne Ausbildung: nur ungeschultes Personal'],['prefer','Ohne Ausbildung: ungeschult bevorzugen'],['any','Ohne Ausbildung: beliebiges Personal']]){
            const opt=el('option',null,name);opt.value=value;policy.append(opt);
        }
        policy.value=prefs.policy;policy.addEventListener('change',()=>{prefs.policy=policy.value;invalidate();});
        settings.append(policy);
        function check(label,key){const l=el('label'),input=el('input');input.type='checkbox';input.checked=prefs[key];input.addEventListener('change',()=>{prefs[key]=input.checked;invalidate();});l.append(input,document.createTextNode(' '+label));settings.append(l);}
        check('Ohne Ausbildungsanforderungen überspringen','skipUntrained');
        check('API-Besatzung erfüllt überspringen','skipFull');
        check('Teilbesetzung zulassen','allowPartial');
        const config=el('details','wa-assignment-config'),summary=el('summary',null,'Fahrzeug-Einstellungen · Eigenes Soll / Ignorieren'),configBody=el('div');config.open=true;
        const rows=[];
        for(const [type,items] of group(vehicles,v=>String(v.vehicle_type))){
            const m=vm[type],bounds=assignment.personnelBounds(m);if(!bounds)continue;
            const pref=prefs.types[type]??{ignored:false,target:null};
            const input=el('input','form-control input-sm');input.type='number';input.min=String(bounds.min);input.max=String(bounds.max);input.step='1';input.placeholder=String(bounds.max);input.value=pref.target??'';
            const ignore=el('input');ignore.type='checkbox';ignore.checked=pref.ignored;
            input.addEventListener('change',()=>{if(input.value&&!input.checkValidity()){input.value=pref.target??'';return;}pref.target=int(input.value);prefs.types[type]=pref;invalidate();});
            ignore.addEventListener('change',()=>{pref.ignored=ignore.checked;prefs.types[type]=pref;invalidate();});
            rows.push([m.caption??'Typ '+type,items.length,bounds.min+'–'+bounds.max,input,ignore]);
        }
        renderTable(configBody,['Fahrzeugtyp','Anzahl','API Min–Max','Eigenes Soll','Ignorieren'],rows);config.append(summary,configBody);
        const bar=el('div','wa-row'),output=el('div'),progress=el('div','wa-muted');
        const planBtn=button('Zuweisungsplan prüfen',prepare,'btn-primary'),runBtn=button('Zuweisung bestätigen',execute,'btn-success'),stopBtn=button('Abbrechen',()=>{stopAssignment=true;stopBtn.disabled=true;progress.textContent='Abbruch nach dem laufenden Fahrzeug …';},'btn-danger');
        runBtn.disabled=true;stopBtn.disabled=true;bar.append(planBtn,runBtn,stopBtn,progress);
        assigner.body.append(settingsTitle,note,settings,config,bar,output);
        function invalidate(){savePrefs();runBtn.disabled=true;output.replaceChildren();progress.textContent='Einstellungen geändert – neu planen.';}
        function setRunning(value){assignmentRunning=value;lock(value);planBtn.disabled=value||blocked;runBtn.disabled=value||blocked||!approved;stopBtn.disabled=!value;
            for(const x of [...settings.querySelectorAll('input,select'),...configBody.querySelectorAll('input')])x.disabled=value;}
        function showPlans(data){
            const n=data.plans.filter(p=>execution.executable(p,prefs.allowPartial)).reduce((n,p)=>n+execution.planActionCount(p),0);
            renderTable(output,['Fahrzeug','Ist / Soll','Zuweisungen','Ergebnis'],data.plans.map(p=>[p.name,fmt(p.current)+' / '+fmt(p.target),p.assignments.length,p.reason]));
            progress.textContent=data.skipped+' übersprungen · '+n+' geplante Zuweisung(en)';return n;
        }
        async function prepare(){
            if(busy||blocked||assignmentRunning)return;
            approved=null;stopAssignment=false;setRunning(true);output.replaceChildren();progress.textContent='Wache und Personal werden geprüft …';
            try{const result=await assignmentSnapshot();if(showPlans(result)>0)approved=result;}
            catch(e){progress.textContent=e.message;}
            finally{setRunning(false);}
        }
        async function execute(){
            if(!approved||busy||blocked||assignmentRunning)return;
            const prior=approved;approved=null;stopAssignment=false;setRunning(true);let confirmed=0,writeStarted=false;
            try{
                progress.textContent='Plan wird erneut live geprüft …';
                const data=await assignmentSnapshot();
                const before=prior.plans.filter(p=>execution.executable(p,prefs.allowPartial)),after=data.plans.filter(p=>execution.executable(p,prefs.allowPartial));
                if(before.length!==after.length||before.some(p=>!execution.sameApprovedPlan(p,after.find(x=>x.id===p.id),prefs.allowPartial)))throw Error('Plan hat sich geändert – neu prüfen und bestätigen');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                const targets=execution.directBuildingTargets(after,{...prefs,skipBlocked:true},new Set());
                let done=0;output.replaceChildren();const log=el('div','wa-scroll');output.append(log);
                for(const p of after){
                    if(stopAssignment)break;if(!targets.has(p.id))continue;
                    progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                    const io=execution.vehicleExecutionIO(p.id,data.snapshot.persons,p.name,token);
                    writeStarted=true;
                    const result=await execution.executeVehiclePlan(p,data.snapshot.crew.get(p.id),io,{
                        allowPartial:prefs.allowPartial,shouldStop:()=>stopAssignment,onConfirmed:({count})=>{
                            confirmed++;
                            const row=[...document.querySelectorAll('#vehicle_table tbody tr')].find(r=>[...r.querySelectorAll('a[href]')].some(a=>linkPath(a)==='/vehicles/'+p.id));
                            const value=row?.querySelector('.lss-wa-crew'),v=vehicles.find(x=>String(x.id)===p.id);
                            if(value&&v)value.textContent=fmt(count)+' / '+fmt(capacity(v,vm[v.vehicle_type]));
                            if(v)v.assigned_personnel_count=count;
                            progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                        },onUncertain:()=>{blocked=true;}
                    });
                    done++;log.append(el('div',null,p.name+': '+result.confirmed+' bestätigt'));if(result.stopped)break;
                }
                progress.textContent=(stopAssignment?'Abgebrochen':'Abgeschlossen')+' · '+confirmed+' Zuweisungen bestätigt.';
            }catch(e){if(writeStarted)blocked=true;progress.textContent=e.message+' · '+confirmed+' bestätigt.'+(blocked?' Seite neu laden und Zustand prüfen.':'');}
            finally{if(writeStarted){people=null;education.body.replaceChildren(button('Personal & Ausbildungsbedarf laden',loadPeople));}setRunning(false);}
        }
    }
    async function init(){
        try{
            b=await readBuilding();
            if(!types.has(Number(b.building_type))&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            if(!isPersonnel&&!ownedHint&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            renderRecruit();renderExtensions();report('Wachendaten geladen.');
            if(Number(b.building_type)===14){recruit.hidden=true;education.s.hidden=true;schools.s.hidden=true;assigner.s.hidden=true;}
            if(isPersonnel){openSection(education);void loadPeople();}
            // Ein Wachenabruf, keine globale Fahrzeugliste. Metadaten parallel.
            const vPromise=request('/api/v2/buildings/'+id+'/vehicles').then(data=>{
                const list=Array.isArray(data)?data:data.result;
                if(!Array.isArray(list)||data.paging?.next_page||data.pagination?.next_page||
                    (data.paging?.count_total!=null&&Number(data.paging.count_total)!==list.length)||
                    (data.pagination?.count_total!=null&&Number(data.pagination.count_total)!==list.length)||
                    new Set(list.map(v=>String(v.id))).size!==list.length||
                    list.some(v=>!/^[1-9]\d*$/.test(String(v.id))||String(v.building_id)!==id))throw Error('Wachenfahrzeuge unvollständig');
                vehicles=list;
            }).catch(e=>{report(e.message,true);});
            const mp=metadata('vehicles').then(x=>vm=x).catch(()=>{});
            const bp=isPersonnel?Promise.resolve():metadata('buildings').then(x=>{bm=x;renderExtensions();}).catch(()=>{});
            await Promise.allSettled([vPromise,mp,bp]);
            renderStaffing();augmentVehicles();if(people)renderEducation();if(types.has(Number(b.building_type))&&!isPersonnel&&ownedHint)renderAssigner();else assigner.s.hidden=true;
            timed('Grundansicht vollständig',performance.now()-start);
            report(vehicles&&vm&&(bm||isPersonnel)?'Übersicht geladen.':'Übersicht teilweise geladen – fehlende Daten werden nicht geschätzt.',!(vehicles&&vm&&(bm||isPersonnel)));
        }catch(e){report('Keine bestätigten Wachendaten: '+e.message,true);}
    }
    void init();
})();
,'i'));
    if (!match) throw Error('Creditpreis im Ausbauangebot nicht eindeutig. Linktext: '+JSON.stringify(label.slice(0,200)));
    return creditAmount((match[1]??match[2]).replace(/[. ]/g,''));
}

const norm = text => String(text??'').trim().replace(/\s+/g,' ');
function extensionOfferId(path,buildingId){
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
function inspectExtensionOffers(doc,buildingId,name,origin){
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

        return {inspectExtensionOffers,extensionOfferId};
    })();
    function extensionStock(raw){
        if(!Array.isArray(raw?.extensions))return null;
        const stock=new Map();
        for(const e of raw.extensions){
            const key=String(e?.type_id??''),name=norm(e?.caption);
            if(!/^\d+$/.test(key)||!name||stock.has(key)||typeof e.available!=='boolean')return null;
            stock.set(key,name);
        }
        return stock;
    }
    function sameStock(a,b){
        const x=extensionStock(a),y=extensionStock(b);
        return !!x&&!!y&&x.size===y.size&&[...x].every(([k,v])=>y.get(k)===v);
    }
    function samePurchaseStation(a,b){
        return !!a&&!!b&&/^[1-9]\d*$/.test(String(a.id))&&String(a.id)===String(b.id)&&
            int(a.building_type)!==null&&category(a)===category(b)&&
            (![0,2,6].includes(int(a.building_type))||typeof a.small_building==='boolean'&&typeof b.small_building==='boolean')&&
            String(a.leitstelle_building_id??'')===String(b.leitstelle_building_id??'');
    }
    function singleExtensionQuote(raw,meta,name,doc,origin){
        if(!samePurchaseStation(raw,raw)||!doc||!meta)return null;
        const stock=extensionStock(raw),cat=category(raw),defs=meta[cat]?.extensions;
        if(!stock||!Array.isArray(defs))return null;
        const slots=defs.filter(d=>d&&norm(d.caption)===name);
        const count=[...stock.values()].filter(x=>x===name).length;
        const small=[18,19,20].includes(cat),cell=cat===19&&name==='Zelle';
        const limit=small?Math.min(slots.length,cell?2:1):slots.length;
        if(count>=limit)return null;
        if(small&&!cell&&[...stock.values()].some(x=>cat!==19||x!=='Zelle'))return null;
        const prices=slots.map(d=>int(d.credits));
        if(!prices.length||prices.some(n=>n===null||n<=0))return null;
        const found=buyOffers.inspectExtensionOffers(doc.querySelector?.('#ausbauten')??doc,raw.id,name,origin);
        const ready=raw.extensions.filter(e=>norm(e.caption)===name&&e.available).length;
        if(found.offers.some(o=>o.counter&&(o.counter.built!==count&&o.counter.built!==ready||o.counter.limit<=count)))return null;
        let offers=found.offers.filter(o=>!stock.has(o.typeId));
        if(!offers.length&&limit>1&&found.offers.length===1){
            const o=found.offers[0];
            if(stock.get(o.typeId)===name&&o.counter?.built===count&&count<o.counter.limit)
                offers=[{...o,reusedGroupRoute:true}];
        }
        if(!offers.length||limit===1&&offers.length!==1)return null;
        const offer=[...offers].sort((a,b)=>Number(a.typeId)-Number(b.typeId))[0];
        if(offer.cost>Math.max(...prices))return null;
        return {buildingId:String(raw.id),name,category:cat,count,offer};
    }
    function sameSingleOffer(a,b){
        return !!a&&!!b&&a.buildingId===b.buildingId&&a.category===b.category&&a.name===b.name&&a.count===b.count&&
            a.offer.path===b.offer.path&&a.offer.typeId===b.offer.typeId&&a.offer.cost===b.offer.cost&&
            a.offer.method==='POST'&&b.offer.method==='POST'&&
            !!a.offer.reusedGroupRoute===!!b.offer.reusedGroupRoute;
    }
    function confirmedPurchase(before,after,quote){
        const x=extensionStock(before),y=extensionStock(after),o=quote.offer;
        if(!samePurchaseStation(before,after)||!x||!y||y.size!==x.size+1||[...x].some(([k,v])=>y.get(k)!==v))return false;
        const added=[...y].filter(([k])=>!x.has(k));
        if(added.length!==1||added[0][1]!==quote.name)return false;
        if(o.reusedGroupRoute===true)return x.get(o.typeId)===quote.name&&o.counter?.built===quote.count&&quote.count<o.counter.limit;
        return added[0][0]===o.typeId;
    }
    async function executeSingleExtension(quote,initial,io){
        if(!quote||quote.buildingId!==String(initial?.id)||quote.offer.method!=='POST'||
            buyOffers.extensionOfferId(quote.offer.path,quote.buildingId)!==quote.offer.typeId||
            int(quote.offer.cost)===null||quote.offer.cost<=0)throw Error('Ungültiges Credit-Kaufangebot');
        const before=await io.readBuilding();
        if(!samePurchaseStation(initial,before)||!sameStock(initial,before))throw Error('Wache oder Erweiterungsbestand geändert – bitte Seite aktualisieren');
        const doc=await io.readPage(),live=io.quote(before,doc);
        if(!sameSingleOffer(quote,live))throw Error('Kaufangebot oder Preis geändert – bitte Seite aktualisieren');
        const token=doc.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
        if(!token)throw Error('CSRF-Token fehlt – kein Kauf');
        const credits=int(await io.readCredits());
        if(credits===null||credits<live.offer.cost)throw Error('Nicht genügend Credits oder Creditbestand unklar');
        await io.post(live.offer,token);
        for(let attempt=0;attempt<3;attempt++){
            if(attempt)await io.wait();
            const after=await io.readBuilding();
            if(confirmedPurchase(before,after,live))return after;
            if(!samePurchaseStation(before,after)||!sameStock(before,after))break;
        }
        throw Error('Kauf nicht eindeutig bestätigt – kein erneuter Kaufversuch');
    }
    function demand(vehicles,meta) {
        const needs=new Map();let unknown=0;
        for(const v of vehicles) {
            const m=meta?.[v.vehicle_type], max=capacity(v,m);
            if(!m||max===null){unknown++;continue;}
            if(max===0){
                // Anhänger können zusätzliche Regeln für das Zugfahrzeug besitzen.
                if(Object.values(m.staff?.training??{}).some(g=>Object.keys(g??{}).length))unknown++;
                continue;
            }
            const tree=m.staff?.training;
            if(tree==null&&Object.values(m.schooling??{}).some(g=>Object.keys(g??{}).length)){unknown++;continue;}
            const groups=Object.values(tree??{}).map(g=>Object.entries(g??{}).sort(([a],[b])=>a.localeCompare(b)));
            if(groups.some(g=>JSON.stringify(g)!==JSON.stringify(groups[0]))){unknown++;continue;}
            const local=[];
            for(const [k,r] of groups[0]??[]) {
                if(!r||typeof r!=='object'||Object.keys(r).some(x=>!['min','all'].includes(x))||
                    ('all'in r&&typeof r.all!=='boolean')||('min'in r&&int(r.min)===null)||
                    (!('min'in r)&&typeof r.all!=='boolean')){local.length=0;unknown++;break;}
                const n=r.all===true?max:Math.max(1,int(r.min)??0);
                if(n>max){local.length=0;unknown++;break;}
                local.push([k,n]);
            }
            for(const [k,n] of local)needs.set(k,(needs.get(k)??0)+n);
        }
        return {needs,unknown};
    }
    function summarizePeople(persons) {
        const trained=new Map(),learning=new Map(),names=new Map(),combinations=new Map();
        let unbound=0,untrained=0,inClass=0;
        for(const p of persons){
            if(!p.bound)unbound++;
            if(!p.keys.length)untrained++;
            if(p.course){inClass++;learning.set(p.course,(learning.get(p.course)??0)+1);}
            const label=p.labels.length?p.labels.join(', '):'Ohne Ausbildung';
            const c=combinations.get(label)??{count:0,unbound:0,learning:0};
            c.count++;if(!p.bound)c.unbound++;if(p.course)c.learning++;
            combinations.set(label,c);
            for(const k of new Set(p.keys))trained.set(k,(trained.get(k)??0)+1);
            // Nur eine eindeutige Einzelqualifikation für Namenszuordnung nutzen.
            if(p.keys.length===1&&p.labels.length===1){
                const k=p.keys[0],name=p.labels[0];
                if(!names.has(k))names.set(k,name);else if(names.get(k)!==name)names.set(k,null);
            }
        }
        return {trained,learning,names,combinations,unbound,untrained,inClass};
    }
    async function readSchools(read, origin, progress=()=>{}, limit=2000) {
        let url='/api/v2/buildings?limit='+limit, total=null, count=0;
        const seen=new Set(), pages=new Set(), schools=[];
        while(url){
            if(pages.size>=10000||pages.has(url))throw Error('Wiederholte oder zu viele API-Seiten');
            pages.add(url);progress(pages.size,count,total);
            const payload=await read(url), list=Array.isArray(payload)?payload:payload?.result;
            if(!Array.isArray(list))throw Error('Unerwartetes Gebäude-API-Format');
            const paging=payload.paging??payload.pagination??{};
            if(paging.count_total!=null){
                const n=int(paging.count_total);
                if(n===null||(total!==null&&total!==n))throw Error('Gebäudebestand hat sich geändert');
                total=n;
            }
            for(const x of list){
                const key=String(x?.id??'');
                if(!/^[1-9]\d*$/.test(key)||seen.has(key))throw Error('Ungültige oder doppelte Gebäude-ID');
                seen.add(key);count++;
                if(schoolTypes.has(Number(x.building_type)))schools.push({id:key,caption:norm(x.caption),building_type:Number(x.building_type),leitstelle_building_id:x.leitstelle_building_id??null});
            }
            const next=paging.next_page;
            if(next){
                if(typeof next!=='string'||!list.length)throw Error('Ungültige API-Folgeseite');
                const u=new URL(next,origin);
                if(u.origin!==origin||!/^\/api\/v2\/buildings(?:\.json)?$/.test(u.pathname))throw Error('Ungültiger API-Seitenverweis');
                url=u.pathname+u.search;
            }else{
                url=null;
                if(total===null&&list.length>=limit)throw Error('Vollständigkeit der Gebäudeliste nicht prüfbar');
            }
            if(total!==null&&(count>total||(!url&&count!==total)))throw Error('Gebäudeliste unvollständig');
        }
        progress(pages.size,count,total);
        return schools;
    }
    function findPanelMount(doc,heading,isPersonnel){
        if(!isPersonnel){
            const nav=[...doc.querySelectorAll('.nav-tabs')].find(n=>
                [...n.querySelectorAll('a[href]')].some(a=>/#(?:ausbauten|fahrzeuge)(?:$|[-_])/i.test(a.getAttribute('href')??'')||/^(Fahrzeuge|Erweiterungen)$/.test(norm(a.textContent))));
            if(nav)return {node:nav,before:true};
        }
        const table=doc.querySelector(isPersonnel?'#personal_table':'#vehicle_table');
        if(table)return {node:table.closest('.table-responsive')??table,before:true};
        const info=[...doc.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Personal|Stufe|Einsatzbereitschaft|Fahrzeuge)\s*:/i.test(norm(dt.textContent))));
        return info?{node:info,before:false}:{node:heading.parentElement??heading,before:false};
    }
    function crewTextNode(cell){
        const nodes=[...cell.childNodes].filter(n=>n.nodeType===3&&norm(n.textContent));
        return nodes.length===1&&/^\d+$/.test(norm(nodes[0].textContent))?nodes[0]:null;
    }
    const verification = (() => {
// Nur lesend. Der Cache enthält keine Personennamen oder Personal-IDs.
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const normalized = s => String(s ?? '').trim();
const idValid = id => /^\d+$/.test(String(id));
const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
// Alte Wachen-Schätzungen nicht als neue Einzelprüfungen übernehmen.
const KEY = 'personnel_assignment_verification_v2';

function verificationSignature(v, station) {
    return JSON.stringify([v.buildingId, v.typeId, v.name, v.assignedPersonnel,
        v.maxPersonnelOverride, station?.personal, station?.vehicles]);
}
function verificationEntry(v, station, cache, now = Date.now()) {
    const e = cache?.[v.id];
    if (!station || !e || !validCount(e.at) || e.at > now || now - e.at >= VERIFICATION_TTL ||
        e.signature !== verificationSignature(v, station)) return null;
    return validCount(e.count) || (e.count === null && e.ambiguous === true) ? e : null;
}
// Eine vollständig geladene Wache liefert auch eindeutige Bindungen außerhalb
// des Filters. Nur diese Ergebnisse wiederverwenden; nie zusätzliche Einzelabrufe.
function cacheBuildingBindings(cache, vehicles, station, bindings, selectedIds, now = Date.now()) {
    const selected = new Set(selectedIds.map(String));
    for (const v of vehicles) {
        const id = String(v.id), result = bindings.get(id);
        if (!result) continue;
        if (result.ambiguous && !selected.has(id)) continue;
        if (!validCount(result.count) && !(result.count === null && result.ambiguous === true)) continue;
        const {stopVerification, ...entry} = result;
        if (stopVerification) continue;
        cache[id] = {...entry, at:now, signature:verificationSignature(v,station)};
    }
}
function loadVerificationCache() {
    const raw = GM_getValue(KEY, {}) || {};
    const cache = Object.create(null);
    for (const [id,e] of Object.entries(raw)) {
        if (idValid(id) && e && validCount(e.at) && Date.now() - e.at < VERIFICATION_TTL && e.at <= Date.now()) cache[id] = e;
    }
    return cache;
}
function saveVerificationCache(cache) {
    GM_setValue(KEY, cache);
}

// Gleiche Namen sind nur dann auflösbar, wenn es insgesamt keine Bindung gibt.
// Die gesamte Fahrzeugliste ist notwendig, auch ignorierte Fahrzeuge zählen mit.
function resolveBuildingBindings(vehicles, persons) {
    const names = new Map(), counts = new Map(), ids = new Set(), personIds = new Set();
    for (const v of vehicles) {
        const name = normalized(v.caption);
        if (!idValid(v.id) || ids.has(String(v.id)) || !name) throw Error('Fahrzeugliste unvollständig oder ungültig');
        ids.add(String(v.id));
        names.set(name, (names.get(name) ?? 0) + 1);
    }
    for (const p of persons) {
        if (!idValid(p.id) || personIds.has(String(p.id)) || typeof p.bound !== 'string') throw Error('Personalliste unvollständig oder ungültig');
        personIds.add(String(p.id));
        const name = normalized(p.bound);
        if (!name) continue;
        if (!names.has(name)) throw Error('Personalbindung passt zu keinem Fahrzeugnamen');
        counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return new Map(vehicles.map(v => {
        const name = normalized(v.caption), count = counts.get(name) ?? 0;
        return [String(v.id), names.get(name) === 1 || count === 0 ? { count } : { count:null, ambiguous:true }];
    }));
}

function parsePersonnelTable(doc, expectedCount, detailed = false) {
    const table = doc.querySelector('#personal_table');
    if (!table || !validCount(expectedCount)) throw Error('Personaltabelle oder Vergleichszahl fehlt');
    const headers = [...table.querySelectorAll('thead th')].map(th => normalized(th.textContent));
    if (headers[2] !== 'Ausbildung' || headers[3] !== 'Gebunden an' || headers[4] !== 'Status') throw Error('Unbekannter Aufbau der Personaltabelle');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const persons = [...table.querySelectorAll('tbody tr')].map(row => {
        const id = row.querySelector('input.personal-delete-checkbox')?.value;
        if (!idValid(id) || !row.cells[3]) throw Error('Personalzeile nicht eindeutig lesbar');
        const person = {id, bound: normalized(row.cells[3].textContent)};
        if (detailed) {
            let trainings;
            try { trainings = JSON.parse(row.getAttribute('data-filterable-by')); } catch { /* unbekannt */ }
            if (!Array.isArray(trainings) || trainings.some(k => typeof k !== 'string' || !k.trim()) ||
                !row.cells[4]) throw Error('Ausbildung oder Personalstatus nicht eindeutig lesbar');
            person.trainings = [...new Set(trainings)];
            person.available = normalized(row.cells[4].textContent) === 'Verfügbar';
        }
        return person;
    });
    if (persons.length !== expectedCount) throw Error(`Personaltabelle: ${persons.length} statt ${expectedCount} Personen (Daten neu laden)`);
    return persons;
}

// Die sichtbare #count_personal-Anzeige startet im Roh-HTML mit 0.
// Die fahrzeugspezifische Klasse .btn-assigned ist bereits im HTML enthalten.
// Gegen die zuvor geladene Personalliste prüfen, damit eine leere/andere Seite
// niemals als 0 zugewiesene Personen durchgeht.
function parseVehicleAssignments(doc, persons, caption) {
    const table = doc.querySelector('#personal_table');
    if (!table || !Array.isArray(persons)) throw Error('Fahrzeug-Personaltabelle fehlt');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const expected = new Map(persons.map(p => [String(p.id), normalized(p.bound)]));
    const rows = [...table.querySelectorAll('tbody tr')];
    if (expected.size !== persons.length || rows.length !== expected.size) throw Error(`Fahrzeug-Personaltabelle: ${rows.length} statt ${expected.size} Personen`);
    const seen = new Set(), assigned = new Set();
    let markers = 0;
    for (const row of rows) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const ids = new Set(attrs.map(el => el.getAttribute('personal_id')));
        const [id] = ids;
        if (ids.size !== 1 || !idValid(id) || !expected.has(id) || seen.has(id)) throw Error('Personal-ID auf Fahrzeugseite fehlt, ist doppelt oder unbekannt');
        seen.add(id);
        const buttons = row.querySelectorAll('.btn-assigned');
        if (buttons.length > 1) throw Error('Mehrere Zuweisungsmarkierungen in einer Personalzeile');
        if (!buttons.length) continue;
        markers++;
        if (expected.get(id) !== normalized(caption)) throw Error('Fahrzeugbindung widerspricht der Personalübersicht');
        assigned.add(id);
    }
    if (table.querySelectorAll('.btn-assigned').length !== markers) throw Error('Zuweisungsmarkierungen nicht eindeutig Personalzeilen zugeordnet');
    return assigned;
}

// Nur angeforderte, wirklich uneindeutige Fahrzeuge einzeln laden.
// Bei vollständig geprüften Namensgruppen müssen die Personalmengen exakt
// aufgehen; ein widersprüchliches Ergebnis bleibt bewusst ungeklärt.
async function resolveAmbiguousBindings(bindings, vehicles, persons, vehicleIds, readVehicle, shouldStop = () => false, forceIndividual = false) {
    const selected = new Set(vehicleIds.map(String));
    if (forceIndividual) for (const id of selected) if (bindings.has(id)) bindings.set(id,{count:null,ambiguous:true,error:'Einzelprüfung noch nicht abgeschlossen'});
    const groups = new Map();
    for (const v of vehicles) {
        if (!forceIndividual && !bindings.get(String(v.id))?.ambiguous) continue;
        const name = normalized(v.caption);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(v);
    }
    for (const [name, group] of groups) {
        if (shouldStop()) break;
        const targets = group.filter(v => selected.has(String(v.id)));
        if (!targets.length) continue;
        const confirmed = new Map();
        let stop = false;
        for (const v of targets) {
            if (shouldStop()) break;
            const id = String(v.id);
            try {
                confirmed.set(id, await readVehicle(v));
            } catch (e) {
                bindings.set(id, {count:null, ambiguous:true, error:e.message, stopVerification:!!e.stopVerification});
                if (e.stopVerification) { stop = true; break; }
            }
        }
        const expected = new Set(persons.filter(p => normalized(p.bound) === name).map(p => String(p.id)));
        const used = new Set();
        let conflict = false;
        for (const ids of confirmed.values()) for (const id of ids) {
            if (!expected.has(id) || used.has(id)) conflict = true;
            used.add(id);
        }
        const missing = confirmed.size === group.length && used.size !== expected.size;
        // Bei einer ausdrücklich angeforderten Fahrzeugprüfung haben die
        // eindeutigen IDs der Zuweisungsseite Vorrang vor zu hohen Wachenwerten.
        // Nicht bestätigte Personen bleiben im Snapshot gebunden und werden
        // nie als frei eingeplant. Fremde IDs/Doppelbindungen bleiben Fehler.
        if (missing && !forceIndividual) conflict = true;
        for (const [id, ids] of confirmed) bindings.set(id, conflict
            ? {count:null, ambiguous:true, error:'Einzelprüfungen widersprechen den Personalbindungen der Wache'}
            : {count:ids.size, source:'vehicle', ...(missing ? {warning:'Fahrzeugseite weicht von Wachen-Personalliste ab; nicht bestätigte Bindungen bleiben reserviert'} : {})});
        if (stop) break;
    }
    return bindings;
}

async function get(url, json = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
        const response = await fetch(url, {cache:'no-store', credentials:'same-origin', signal:controller.signal});
        if (!response.ok || response.redirected) {
            const error = Error(`Abruf fehlgeschlagen (HTTP ${response.status}${response.redirected ? ', Weiterleitung' : ''})`);
            error.stopVerification = response.redirected || [401,403,429].includes(response.status) || response.status >= 500;
            throw error;
        }
        return await (json ? response.json() : response.text());
    } catch (error) {
        // Network, timeout or malformed JSON can be systemic; do not hammer other Wachen.
        if (error.stopVerification === undefined) error.stopVerification = true;
        throw error;
    } finally { clearTimeout(timer); }
}
const verificationPause = () => new Promise(resolve => setTimeout(resolve, 450));
// Bestandsidentität und Kapazität prüfen, nicht den veränderlichen API-Personalzähler.
// Die aktuellen Bindungen werden anschließend aus den Personaltabellen ermittelt.
// Auch eigene bestätigte POSTs dürfen den nächsten Wachenabruf nicht blockieren.
function assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta = {}) {
    // Fehlender Override und expliziter Standard sind dieselbe Kapazität.
    const effectiveCapacity = (override, type) => {
        const max = vehicleMeta[type]?.staff?.max ?? vehicleMeta[type]?.maxPersonnel;
        return override === null && validCount(max) && max > 0 ? max : override;
    };
    const old = new Map(loadedVehicles.map(v => [String(v.id), v]));
    const freshIds = new Set(fresh.map(v => String(v.id)));
    if (old.size !== loadedVehicles.length || freshIds.size !== fresh.length ||
        fresh.length !== old.size || fresh.length !== station.vehicles || fresh.some(v => {
            const previous = old.get(String(v.id));
            return !idValid(v.id) || !previous || String(v.building_id) !== String(station.id) ||
                normalized(v.caption) !== normalized(previous.name) ||
                String(v.vehicle_type) !== String(previous.typeId) ||
                effectiveCapacity(v.max_personnel_override == null ? null : Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1, v.vehicle_type) !==
                effectiveCapacity(previous.maxPersonnelOverride, previous.typeId);
        })) throw Error('Fahrzeugbestand hat sich geändert (Daten neu laden)');
}
async function verifyBuilding(station, loadedVehicles, {vehicleIds = [], shouldStop = () => false, detailed = false, vehicleMeta = {}, forceIndividual = false} = {}) {
    if (!idValid(station.id)) throw Error('Ungültige Wachen-ID');
    const id = station.id;
    const list = await get(`/api/v2/buildings/${id}/vehicles`, true);
    if (!Array.isArray(list.result) || list.paging?.next_page) throw Error('Fahrzeugliste nicht vollständig auf einer Seite');
    const fresh = list.result;
    assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta);
    await verificationPause();
    const html = await get(`/buildings/${id}/personals`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const persons = parsePersonnelTable(doc, station.personal, detailed);
    const bindings = resolveBuildingBindings(fresh, persons);
    const individual = new Map();
    await resolveAmbiguousBindings(bindings, fresh, persons, vehicleIds, async v => {
        await verificationPause();
        if (shouldStop()) throw Error('Prüfung abgebrochen');
        const html = await get(`/vehicles/${v.id}/zuweisung`);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const ids = parseVehicleAssignments(doc, persons, v.caption);
        individual.set(String(v.id), ids);
        return ids;
    }, shouldStop, forceIndividual);
    if (!detailed) return bindings;
    const byName = new Map();
    for (const p of persons) {
        if (!p.bound) continue;
        if (!byName.has(p.bound)) byName.set(p.bound, []);
        byName.get(p.bound).push(p);
    }
    const byId = new Map(persons.map(p => [String(p.id), p]));
    const crew = new Map();
    for (const v of fresh) {
        const key = String(v.id), result = bindings.get(key);
        if (!result || result.ambiguous) continue;
        const members = result.source === 'vehicle'
            ? [...individual.get(key)].map(pid => byId.get(pid))
            : (byName.get(normalized(v.caption)) ?? []);
        if (members.length === result.count && members.every(Boolean)) crew.set(key, members);
    }
    return {bindings, crew, persons, vehicles: fresh};
}

return { VERIFICATION_TTL, verificationSignature, verificationEntry, cacheBuildingBindings, loadVerificationCache, saveVerificationCache, resolveBuildingBindings, parsePersonnelTable, parseVehicleAssignments, resolveAmbiguousBindings, verificationPause, assertSameVehicleInventory, verifyBuilding };
})();
    const assignment = (() => {
// Rein lesender Soll-Ist-Vergleich. Keine Netzwerk- oder Schreibzugriffe.
const { verificationEntry } = verification;
const integer = value => Number.isSafeInteger(value) && value >= 0;

function personnelBounds(meta) {
    if (!meta || meta.isTrailer === true || meta.isSwapBody === true ||
        meta.isRollOffContainer === true) return null;
    const min = meta.staff?.min ?? meta.minPersonnel;
    const max = meta.staff?.max ?? meta.maxPersonnel;
    return integer(min) && integer(max) && max > 0 && min <= max ? { min, max } : null;
}

// A named training is relevant even if the API reports min:0 or all:false.
// Only a genuinely empty tree is safe to skip; malformed data stays visible.
function emptyTrainingTree(tree) {
    if (tree == null) return true;
    if (typeof tree !== 'object' || Array.isArray(tree)) return false;
    return Object.values(tree).every(group => group && typeof group === 'object' && !Array.isArray(group) &&
        Object.keys(group).length === 0);
}
function definitelyNoTraining(meta) {
    return !!meta && emptyTrainingTree(meta.staff?.training) && emptyTrainingTree(meta.schooling);
}

// Only units actually present at the station can cause a local exception.
// Unknown compatible tractor types still require fresh inspection at that
// station, but no longer disable the filter across the entire account.
// Do not assume a cached coupling is current; the planner checks live links.
function localTrainingSkips(data) {
    const noTraining = new Set(Object.entries(data.vehicleMeta).filter(([id,m])=>String(id)!=='173' && definitelyNoTraining(m)).map(([id])=>String(id)));
    const byStation = new Map();
    const fleet = data.compactVehicles;
    if (!Array.isArray(fleet)) return () => false;
    for (const v of fleet) {
        const m = data.vehicleMeta[v.typeId];
        if (m && (!(m.isTrailer || m.isSwapBody || m.isRollOffContainer) || noTraining.has(String(v.typeId)))) continue;
        let risk = byStation.get(String(v.buildingId));
        if (!risk) { risk={unknown:false,types:new Set()}; byStation.set(String(v.buildingId),risk); }
        if (!m || !Array.isArray(m.tractiveVehicles) || !m.tractiveVehicles.length ||
            m.tractiveVehicles.some(id=>!/^\d+$/.test(String(id)))) risk.unknown=true;
        else for (const id of m.tractiveVehicles) risk.types.add(String(id));
    }
    return v => {
        const risk = byStation.get(String(v.buildingId));
        return noTraining.has(String(v.typeId)) && !risk?.unknown && !risk?.types.has(String(v.typeId));
    };
}

function assignmentTypes(data) {
    const skippable = localTrainingSkips(data);
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const meta = data.vehicleMeta[id];
        const bounds = personnelBounds(meta);
        return bounds ? [{ id, name: meta.caption ?? vehicles[0].type, ...bounds, globalSkip: vehicles.length > 0 && vehicles.every(skippable) }] : [];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentTarget(value, bounds) {
    if (bounds.min === bounds.max || value === '' || value == null) return bounds.max;
    const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    return integer(n) && n >= bounds.min && n <= bounds.max ? n : null;
}

function assignmentRow(v, station, meta, pref = {}) {
    const min = meta?.staff?.min ?? meta?.minPersonnel;
    const max = meta?.staff?.max ?? meta?.maxPersonnel;
    if (meta?.isTrailer === true || meta?.isSwapBody === true || meta?.isRollOffContainer === true ||
        (min === 0 && max === 0)) return null;
    const row = { v, station, target: null, status: 'unknown' };
    const bounds = personnelBounds(meta);
    if (!bounds) return { ...row, reason: !meta ? 'Fahrzeugtypdaten fehlen' :
        `Besatzungsgrenzen unklar (Min: ${min ?? 'fehlt'}, Max: ${max ?? 'fehlt'})` };
    if (pref.ignored === true) return { ...row, status: 'ignored' };
    const desired = assignmentTarget(pref.target, bounds);
    const override = v.maxPersonnelOverride;
    const reasons = [];
    if (desired === null) reasons.push('Soll-Wert ungültig');
    if (!station) reasons.push('Wache fehlt');
    const missingCount = !integer(v.assignedPersonnel);
    if (missingCount) reasons.push('Personalzähler fehlt oder ungültig');
    if (override !== null && (!integer(override) || override < bounds.min || override === 0)) {
        reasons.push(`Fahrzeugmaximum ungültig (${override === -1 ? 'API-Wert ungültig' : override ?? 'fehlt'}; Min: ${bounds.min})`);
    }
    if (reasons.length) return { ...row, target: missingCount && reasons.length === 1 ? (override === null ? desired : Math.min(desired, override)) : null, reason: reasons.join(' · ') };
    // Der individuelle Override ist eine Kapazitätsgrenze; eigene Sollwerte gelten je Typ.
    const target = override === null ? desired : Math.min(desired, override);
    return { ...row, target, status: v.assignedPersonnel < target ? 'under' :
        v.assignedPersonnel > target ? 'over' : 'equal' };
}

// Filter enthält auch vorhandene Fahrzeuge mit unklaren Metadaten.
function assignmentFilterTypes(data) {
    return [...data.vehicleByType].flatMap(([id, vehicles]) => {
        const v = vehicles[0];
        const meta = data.vehicleMeta[id];
        if (!v || !assignmentRow(v, null, meta)) return [];
        return [{ id: String(id), name: meta?.caption ?? v.type ?? String(id) }];
    }).sort((a,b) => a.name.localeCompare(b.name, 'de'));
}

function assignmentRows(data, prefs, { center = 'all', type = 'all', search = '', verificationCache = null, skipUntrained = false } = {}) {
    const q = search.trim().toLocaleLowerCase('de');
    const rows = [];
    const skippable = skipUntrained ? localTrainingSkips(data) : () => false;
    const indexed = type === 'all' ? null : data.vehicleByType?.get(String(type)) ?? data.vehicleByType?.get(Number(type));
    const now = Date.now();
    for (const v of indexed ?? data.compactVehicles) {
        if (type !== 'all' && String(v.typeId) !== String(type)) continue;
        const station = data.byBuilding.get(v.buildingId);
        if (center !== 'all' && station?.center !== center) continue;
        if (q && ![v.name, v.type, v.id, station?.name, station?.id].some(x =>
            String(x ?? '').toLocaleLowerCase('de').includes(q))) continue;
        const verified = verificationEntry(v, station, verificationCache, now);
        const effective = verified ? {...v, assignedPersonnel: verified.count} : v;
        let row = assignmentRow(effective, station, data.vehicleMeta[v.typeId], skippable(v) ? {...prefs[v.typeId], ignored:true} : prefs[v.typeId]);
        if (row) {
            row = {...row, apiCount: v.assignedPersonnel, verified};
            if (verified?.warning && row.status !== 'ignored') row.reason = verified.warning;
            if (verified?.ambiguous && row.status !== 'ignored') row.reason = verified.error ? `Einzelprüfung: ${verified.error}` : 'Mehrere gleichnamige Fahrzeuge mit Personalbindungen – Einzelprüfung nötig';
            rows.push(row);
        }
    }
    return rows;
}

// Im vollständigen Prüfmodus zählen auch scheinbar volle Fahrzeuge.
// Die manuelle Prüfung ignoriert den Schnellfilter und betrachtet die Quelle.
function verificationCandidate(row, {force=false, planning=false}={}) {
    if (row.status==='ignored' || !row.station) return false;
    if (force) return true;
    if (!planning) return row.verified?.source!=='vehicle' || row.verified?.ambiguous===true;
    return ['under','over','unknown'].includes(row.status);
}

return { personnelBounds, emptyTrainingTree, definitelyNoTraining, assignmentTypes, assignmentTarget, assignmentRow, assignmentFilterTypes, assignmentRows, verificationCandidate };
})();
    const planning = (() => {
// Reine Planung. Keine Spiel-Schreibzugriffe und keine Speicherung von Personal-IDs.
const { assignmentRow, emptyTrainingTree, definitelyNoTraining } = assignment;

// staff.training enthält technische Schlüssel, schooling nur die Anzeigenamen.
// Doppelte Schlüssel verschiedener Abteilungen werden nicht doppelt gezählt.
// all gilt für jeden Sitz; unterschiedliche min-Quoten werden konservativ
// mit getrennten Personen belegt. Ein benannter Lehrgang mit min:0
// bleibt relevant (z.B. Dekon-P); wie im bisherigen Personalzuweiser
// wird dafür mindestens eine qualifizierte Person eingeplant.
function trainingRules(metaList) {
    const rules = new Map();
    for (const meta of metaList) {
        if (!meta) throw Error('Fahrzeug-/Anhängermetadaten fehlen');
        if (definitelyNoTraining(meta)) continue;
        const training = meta.staff?.training;
        if (training == null) {
            if (!emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
            continue;
        }
        if (typeof training !== 'object' || Array.isArray(training)) throw Error('Unbekannte Ausbildungsregeln');
        let group = null;
        for (const department of Object.values(training)) {
            if (!department || typeof department !== 'object' || Array.isArray(department)) throw Error('Unbekannte Ausbildungsgruppe');
            const entries = [];
            for (const [key, rule] of Object.entries(department)) {
                if (!key || !rule || typeof rule !== 'object' || Object.keys(rule).some(k => !['all','min'].includes(k)) ||
                    ('all' in rule && typeof rule.all !== 'boolean') ||
                    ('min' in rule && (!Number.isSafeInteger(rule.min) || rule.min < 0)) ||
                    (!('min' in rule) && typeof rule.all !== 'boolean')) throw Error(`Unbekannte Ausbildungsregel: ${key}`);
                entries.push({key,all:rule.all === true,min:rule.all === true ? rule.min ?? 0 : Math.max(1,rule.min ?? 0)});
            }
            entries.sort((a,b)=>a.key.localeCompare(b.key));
            if (group && JSON.stringify(group) !== JSON.stringify(entries)) throw Error('Abteilungsspezifische Ausbildungsregeln unterscheiden sich – manuell prüfen');
            group = entries;
        }
        if (!(group ?? []).length && !emptyTrainingTree(meta.schooling)) throw Error('Technische Ausbildungsschlüssel fehlen');
        for (const rule of group ?? []) {
            const prior = rules.get(rule.key) ?? {key:rule.key, all:false, min:0};
            // Ob gleichartige Mindestquoten bei mehreren gekoppelten Einheiten
            // additiv gelten, ist noch nicht bestätigt. Keine Schätzung.
            if (prior.min > 0 && rule.min > 0 && !prior.all && !rule.all) throw Error(`Überlappende Anhänger-Mindestquote: ${rule.key} – manuell prüfen`);
            rules.set(rule.key,{key:rule.key,all:prior.all || rule.all,min:Math.max(prior.min,rule.min)});
        }
    }
    return [...rules.values()].filter(r => r.all || r.min > 0);
}

const qualifies = (p, keys) => keys.every(k => p.trainings.includes(k));
const unique = a => [...new Set(a)];
const byId = (a,b) => String(a.id).localeCompare(String(b.id), 'de', {numeric:true});
// Augmentierende Pfade: eine Person je Slot; frühere Slots behalten Vorrang.
function matchSlots(slots, candidates, eligible) {
    const owners = new Map(), assigned = new Map();
    // Gleiche Ausbildungsplätze haben identische Kandidatenmengen. Nur einmal
    // je Schlüsselkombination filtern, Reihenfolge und Matching bleiben identisch.
    const pools = new Map();
    const options = new Map(slots.map(s => {
        const key = JSON.stringify([...s.keys].sort());
        if (!pools.has(key)) pools.set(key,candidates.filter(p => eligible(p,s)));
        return [s,pools.get(key)];
    }));
    function visit(slot, seen) {
        for (const person of options.get(slot)) {
            if (seen.has(person.id)) continue;
            seen.add(person.id);
            const old = owners.get(person.id);
            if (!old || visit(old,seen)) {
                owners.set(person.id,slot); assigned.set(slot,person); return true;
            }
        }
        return false;
    }
    for (const slot of slots) visit(slot,new Set());
    return assigned;
}

// rows sind bereits durch Leitstelle, Typ und Suche eingeschränkt. Personen
// außerhalb dieses Filters bleiben gebunden; freie Personen werden nur einmal
// innerhalb der gesamten Wache vergeben.
function planBuilding(rows, snapshot, metaByType, prefs) {
    const {persons, crew, vehicles, bindings} = snapshot;
    const people = persons.map(p => ({...p,id:String(p.id)}));
    if (new Set(people.map(p=>p.id)).size !== people.length || people.some(p=>
        !Array.isArray(p.trainings) || typeof p.bound !== 'string' || typeof p.available !== 'boolean')) throw Error('Personaldaten unvollständig');
    const free = people.filter(p => !p.bound && p.available).sort((a,b)=>a.trainings.length-b.trainings.length || byId(a,b));
    const available = new Map(free.map(p=>[p.id,p]));
    const scarcityByKeys = new Map();
    const countQualified = keys => {
        const key=JSON.stringify([...keys].sort());
        if(!scarcityByKeys.has(key)) scarcityByKeys.set(key,free.filter(p=>qualifies(p,keys)).length);
        return scarcityByKeys.get(key);
    };
    const anyOrder = prefs.policy==='any' ? [...free].sort(byId) : free;
    const raw = new Map(vehicles.map(v=>[String(v.id),v]));
    const trailers = new Map();
    for (const v of vehicles) if (v.tractive_vehicle_id != null && Number(v.tractive_vehicle_id)>0) {
        const key = String(v.tractive_vehicle_id);
        if (!trailers.has(key)) trailers.set(key,[]);
        trailers.get(key).push(v);
    }
    const results = [], tasks = [];
    for (const r of rows) {
        const id = String(r.v.id);
        const current = crew.get(id);
        const out = {id, name:r.v.name, type:r.v.type, station:r.station?.name, current:current?.length ?? null,
            target:r.target, assignments:[], status:'blocked', reason:''};
        results.push(out);
        try {
            if (!raw.has(id)) throw Error('Fahrzeug fehlt im aktuellen Bestand');
            const meta = metaByType[r.v.typeId];
            const attached = trailers.get(id) ?? [];
            // MTW-TeSi (173): Transportfahrzeug, dessen Spiel-API ggf. nur eine
            // Mindestquote liefert. In unserer Zuweisungspolitik jeder Sollplatz
            // mit TeSi-Ausbildung; keine Änderung für MTW-TZ (40) oder Dekon.
            const rules = trainingRules([meta,...attached.map(v=>metaByType[v.vehicle_type])]);
            if (String(r.v.typeId)==='173') {
                const key='disaster_response_technology';
                const known=rules.find(rule=>rule.key===key);
                if (known) known.all=true;
                else rules.push({key,all:true,min:0});
            }
            if (prefs.skipUntrained && rules.length===0) {
                out.status='ignored'; out.reason='Ohne Ausbildungsanforderungen – global übersprungen'; continue;
            }
            if (!current || bindings.get(id)?.ambiguous) throw Error(bindings.get(id)?.error || 'Personalbindung nicht eindeutig');
            const row = assignmentRow({...r.v,assignedPersonnel:current.length},r.station,meta,prefs.types[r.v.typeId]);
            if (!row || row.status === 'ignored' || row.status === 'unknown') throw Error(row?.reason || 'Fahrzeug nicht planbar');
            out.target = row.target;
            const all = rules.filter(x=>x.all).map(x=>x.key);
            const quotas = rules.filter(x=>!x.all && x.min>0);
            if (rules.some(x=>x.min>row.target) || quotas.reduce((s,x)=>s+x.min,0)>row.target) throw Error('Soll zu niedrig für Ausbildungsanforderungen');
            if (current.length>row.target) {
                if (prefs.removeExcess!==true) throw Error('Überbesetzt – keine automatische Lösung von Bindungen');
                if (row.target<1) throw Error('Vollständiges Lösen aller Bindungen nicht unterstützt – manuell prüfen');
                // Erst alle nicht entfernbaren und alle für Pflichtquoten benötigten Personen sichern.
                // Eine Person je Mindestquoten-Slot, wie bei der Zuweisung.
                const ordered = current.map(p=>({...p,id:String(p.id)})).sort((a,b)=>
                    Number(a.available)-Number(b.available) || b.trainings.length-a.trainings.length || byId(a,b));
                const keep = new Set(ordered.filter(p=>!p.available).map(p=>p.id));
                if (ordered.some(p=>keep.has(p.id)&&!qualifies(p,all))) throw Error('Nicht verfügbares Personal ohne Pflichtausbildung – manuell prüfen');
                const eligible = ordered.filter(p=>qualifies(p,all));
                const slots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
                const matched = matchSlots(slots,eligible,(p,s)=>qualifies(p,s.keys));
                if (matched.size!==slots.length) throw Error('Ausbildungsquoten bei Entfernung nicht erfüllbar');
                for (const p of matched.values()) keep.add(p.id);
                if (keep.size>row.target || eligible.length<row.target) throw Error('Sichere Soll-Besetzung nicht möglich');
                for (const p of eligible) if (keep.size<row.target) keep.add(p.id);
                out.removals=ordered.filter(p=>!keep.has(p.id)).map(p=>({id:p.id,trainings:[...p.trainings]}));
                out.status='complete'; out.reason='Überschüssige Bindungen lösen; Soll und Ausbildungsregeln bleiben erfüllt';
                // Freigegebene Personen erst nach bestätigter Entfernung beim nächsten Lauf neu einplanen.
                continue;
            }
            if (current.some(p=>!qualifies(p,all))) throw Error('Bestehendes Personal erfüllt nicht alle Pflichtausbildungen – manuell prüfen');
            const remaining = row.target-current.length;
            const roleSlots = quotas.flatMap(x=>Array.from({length:x.min},()=>({keys:unique([...all,x.key])})));
            // Bestehende Mehrfachqualifikationen bevorzugt für seltene Rollen verwenden.
            roleSlots.sort((a,b)=>countQualified(a.keys)-countQualified(b.keys));
            const existing = matchSlots(roleSlots,current.map(p=>({...p,id:String(p.id)})),(p,s)=>qualifies(p,s.keys));
            const required = roleSlots.filter(s=>!existing.has(s));
            if (required.length>remaining) throw Error('Bestehende Besatzung erfüllt Mindestquoten nicht – manuell prüfen');
            const task = {out,remaining,all,rules,required,missing:[], optional:remaining-required.length};
            for (const s of required) s.task=task;
            // all:true verlangt auch für jeden übrigen Sitz diese Schlüssel.
            if (all.length) {
                for (let i=0;i<task.optional;i++) required.push({keys:all,task});
                task.optional=0;
            }
            tasks.push(task);
        } catch(e) { out.reason=e.message; }
    }
    const priority = t=>t.rules.length>1?0:t.rules.length?1:2;
    const slots = tasks.flatMap(t=>t.required);
    const scarcity = new Map(slots.map(s=>[s,countQualified(s.keys)]));
    slots.sort((a,b)=>priority(a.task)-priority(b.task)||scarcity.get(a)-scarcity.get(b)||b.keys.length-a.keys.length);
    const selected = matchSlots(slots,free,(p,s)=>qualifies(p,s.keys));
    const add = (t,p) => {t.out.assignments.push({id:p.id,trainings:[...p.trainings]}); available.delete(p.id);};
    for (const s of slots) {
        const p=selected.get(s);
        if (p) add(s.task,p); else s.task.missing.push(s.keys.join(' + '));
    }
    // Erst Pflichtqualifikationen aller ausgewählten Fahrzeuge, dann Restplätze.
    for (const t of tasks.sort((a,b)=>priority(a)-priority(b))) {
        if (!t.missing.length) for (let i=0;i<t.optional;i++) {
            const p = !t.rules.length && prefs.policy==='any'
                ? anyOrder.find(p=>available.has(p.id))
                : !t.rules.length && prefs.policy==='strict'
                    ? free.find(p=>available.has(p.id)&&p.trainings.length===0)
                    : available.values().next().value;
            if (!p) break;
            add(t,p);
        }
        const missingSeats=t.remaining-t.out.assignments.length;
        t.out.status=missingSeats?'shortage':'complete';
        const missing = new Map();
        for (const key of t.missing) missing.set(key,(missing.get(key)??0)+1);
        t.out.reason=missingSeats ? `${missingSeats} Platz/Plätze offen · ` + (missing.size ? [...missing].map(([key,n])=>`${n}× ${key} fehlt`).join(' · ') :
            !t.rules.length&&prefs.policy==='strict'?'Ungeschultes verfügbares Personal fehlt':'Verfügbares Personal fehlt') :
            t.out.assignments.length?'Soll und Ausbildungsregeln nach Plan erfüllt':'Soll und Ausbildungsregeln erfüllt';
    }
    return results;
}

return { trainingRules, planBuilding };
})();
    const execution = (() => {
// Nur explizit bestätigte Pläne ausführen. Keine automatischen Wiederholungen
// von POSTs: ein Netzwerkfehler kann trotz erfolgreicher Änderung auftreten.
const { verificationPause, parseVehicleAssignments } = verification;

const validId = id => /^\d+$/.test(String(id));
const sameSet = (a,b) => a.size===b.size && [...a].every(x=>b.has(x));
const key = p => JSON.stringify([String(p.id), [...p.trainings].sort()]);
const planActionCount = r => r.assignments.length + (r.removals?.length ?? 0);
const executable = (r, allowPartial = false) => (r.status === 'complete' || (allowPartial === true && r.status === 'shortage')) && planActionCount(r) > 0;
function sameApprovedPlan(approved, fresh, allowPartial = false) {
    return !!fresh && executable(approved,allowPartial) && executable(fresh,allowPartial) && approved.status===fresh.status &&
        String(approved.id)===String(fresh.id) && approved.current===fresh.current && approved.target===fresh.target &&
        sameSet(new Set(approved.assignments.map(key)),new Set(fresh.assignments.map(key))) &&
        approved.assignments.length===fresh.assignments.length &&
        sameSet(new Set((approved.removals??[]).map(key)),new Set((fresh.removals??[]).map(key))) &&
        (approved.removals?.length??0)===(fresh.removals?.length??0);
}

// Bei direkter Ausführung gilt die Freigabe für die gewählten Fahrzeuge,
// nicht für einen vorab erstellten Gesamtplan. Jede Wache wird frisch geplant.
function directBuildingTargets(plans, prefs, reservedPeople) {
    if(prefs.skipBlocked===false && plans.some(p=>p.status==='blocked')) throw Object.assign(Error('Blockiertes Fahrzeug – Aktion gestoppt'),{stopVerification:true});
    const targets=plans.filter(p=>executable(p,prefs.allowPartial));
    const ids=targets.flatMap(p=>[...p.assignments,...(p.removals??[])].map(person=>String(person.id)));
    if(new Set(ids).size!==ids.length || ids.some(id=>!validId(id)||reservedPeople.has(id)))
        throw Object.assign(Error('Doppelte oder ungültige Personal-ID im wachenweisen Plan – Aktion gestoppt'),{stopVerification:true});
    for(const id of ids) reservedPeople.add(id);
    return new Set(targets.map(p=>String(p.id)));
}

// URLs stammen aus der aktuellen Spielseite, nicht aus frei erzeugten Links.
function assignmentPath(href, origin, vehicleId, personId) {
    if (!href || !validId(vehicleId) || !validId(personId)) throw Error('Zuweisungslink fehlt oder ID ungültig');
    const u = new URL(href, origin);
    if (u.origin!==origin || u.username || u.password || u.search || u.hash ||
        u.pathname!==`/vehicles/${vehicleId}/zuweisungDo/${personId}`) throw Error('Unerwarteter Zuweisungslink');
    return u.pathname;
}

function inspectAssignmentPage(doc, vehicleId, persons, caption, origin) {
    // Der bestehende Parser prüft Vollständigkeit und eindeutige Personal-IDs.
    // Für den Live-Abgleich ist die tatsächliche Menge maßgeblich; die Bindungen
    // des alten Wachen-Snapshots können sich durch eigene POSTs geändert haben.
    const assigned = parseVehicleAssignments(doc, persons.map(p=>({...p,bound:caption})), caption);
    const table = doc.querySelector('#personal_table');
    const counter = doc.querySelector('#count_personal');
    const text = counter?.parentElement?.textContent ?? '';
    const caps = [...text.matchAll(/Max\.\s*Personenzahl\s*:\s*(\d+)/gi)];
    const capacity = caps.length===1 ? Number(caps[0][1]) : null;
    if (!Number.isSafeInteger(capacity) || capacity<1) throw Error('Tatsächliche Fahrzeugkapazität nicht lesbar');
    const links = new Map(), removalLinks = new Map();
    for (const row of table.querySelectorAll('tbody tr')) {
        const attrs = [...row.querySelectorAll('[personal_id]')];
        if (row.hasAttribute('personal_id')) attrs.push(row);
        const id = attrs[0]?.getAttribute('personal_id');
        const removing = assigned.has(id);
        const buttons = [...row.querySelectorAll(removing?'a.btn-assigned':'a.btn-success')];
        if (buttons.length!==1) continue;
        const button=buttons[0];
        if (button.classList.contains('disabled') || button.getAttribute('aria-disabled')==='true') continue;
        const method=button.getAttribute('data-method');
        if (method && method.toLowerCase()!=='post') continue;
        try { (removing?removalLinks:links).set(id,assignmentPath(button.getAttribute('href'),origin,vehicleId,id)); } catch { /* kein sicherer Zuweisungslink */ }
    }
    return {assigned,capacity,links,removalLinks};
}

// Nur explizit lokale Fehler dürfen übersprungen werden. Unbekannte Fehler
// und systemweite HTTP-Probleme stoppen die gesamte Ausführung.
function executionFailureScope(error, skipBlocked = true) {
    if (!skipBlocked) return 'all';
    return ['vehicle','building'].includes(error?.executionScope) ? error.executionScope : 'all';
}
const scopedError = (message, executionScope, extra={}) => Object.assign(Error(message),{executionScope,...extra});
async function request(path, options={}, before=()=>{}) {
    await verificationPause();
    before();
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),25000);
    try {
        const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
        if (!response.ok || response.redirected) throw scopedError(`HTTP ${response.status}${response.redirected?' (Weiterleitung)':''}`,
            response.redirected || [401,403,429].includes(response.status) || response.status>=500 ? 'all' : 'vehicle');
        // POST-Antwort ist keine Bestätigung der Bindung. Sie muss trotzdem
        // vollständig empfangen werden, bevor der Zustand separat gelesen wird.
        return await response.text();
    } finally { clearTimeout(timer); }
}
function vehicleExecutionIO(vehicleId, persons, caption, csrf, shouldAbort=()=>false) {
    if (!validId(vehicleId) || !csrf) throw Error('Fahrzeug-ID oder CSRF-Token fehlt');
    return {
        read: async()=>{
            const html=await request(`/vehicles/${vehicleId}/zuweisung`);
            const doc=new DOMParser().parseFromString(html,'text/html');
            // A login page or other unexpected document must not be interpreted as a vehicle error.
            if(!doc.querySelector('#personal_table')) throw scopedError('Fahrzeug-Personaltabelle fehlt – Seite/Anmeldung prüfen','all');
            try { return inspectAssignmentPage(doc,vehicleId,persons,caption,location.origin); }
            catch(e) { throw scopedError(e.message,'vehicle'); }
        },
        post: async(path)=>{
            if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});
            // Nur ein harter Abbruch verhindert weitere POSTs des laufenden Fahrzeugs.
            await request(path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-CSRF-Token':csrf,'X-Requested-With':'XMLHttpRequest'}},()=>{if (shouldAbort()) throw Object.assign(Error('Abbruch vor Schreibzugriff'),{noWrite:true});});
        }
    };
}

// Abhängigkeiten injizierbar für Tests ohne Netzwerk. Pro POST exakt die
// Personal-ID UND die vollständige Crew-Menge bestätigen, nicht nur den Zähler.
async function executeVehiclePlan(plan, currentCrew, io, {shouldStop=()=>false,shouldAbort=()=>false,onConfirmed=()=>{},onUncertain=()=>{},allowPartial=false}={}) {
    const expected = new Set(currentCrew.map(p=>String(p.id)));
    const additions=plan.assignments.map(p=>String(p.id));
    const removals=(plan.removals??[]).map(p=>String(p.id));
    const removing=removals.length>0;
    const changes=removing?removals:additions;
    const label=removing?'Entfernung':'Zuweisung';
    const actionLinks=live=>removing?live.removalLinks:live.links;
    if (!executable(plan,allowPartial) || expected.size!==currentCrew.length || expected.size!==plan.current ||
        !Number.isSafeInteger(plan.target) || plan.target<1 || (removing && (additions.length || plan.status!=='complete' || expected.size-removals.length!==plan.target)) ||
        (!removing && (plan.status==='complete' ? expected.size+additions.length!==plan.target : expected.size+additions.length>=plan.target)) ||
        new Set(changes).size!==changes.length || changes.some(id=>!validId(id)||(removing?!expected.has(id):expected.has(id)))) throw Error('Ungültiger Zuweisungsplan');
    if (shouldStop() || shouldAbort()) return {confirmed:0,stopped:true};
    let live=await io.read(), confirmed=0;
    if (!sameSet(live.assigned,expected) || live.capacity<plan.target) throw scopedError('Besatzung oder Kapazität seit der Planung geändert','vehicle',{confirmedCount:live.assigned.size});
    // Schon vor dem ersten POST alle vorgesehenen Personen auf der Live-Seite prüfen.
    const unavailable=changes.filter(id=>!actionLinks(live)?.has(id));
    if (unavailable.length) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht entfernbar':'nicht zuweisbar'} (Personal-ID: ${unavailable.join(', ')})`,'vehicle',{confirmedCount:expected.size});
    for (const id of changes) {
        if (shouldAbort()) return {confirmed,stopped:true};
        if (!actionLinks(live)?.has(id)) throw scopedError(`Geplante Person auf Fahrzeugseite ${removing?'nicht mehr entfernbar':'nicht mehr zuweisbar'} (Personal-ID: ${id})`,'vehicle',{confirmedCount:expected.size});
        if (live.capacity<plan.target || (removing?expected.size<=plan.target:expected.size>=plan.target)) throw scopedError('Fahrzeugkapazität nicht mehr ausreichend','vehicle',{confirmedCount:expected.size});
        const next=new Set(expected); if(removing) next.delete(id); else next.add(id);
        let postError=null;
        try { await io.post(actionLinks(live).get(id)); } catch(e) { postError=e; }
        // Wenn der Schreibzugriff sicher noch nicht begonnen hat, ist keine Nachprüfung nötig.
        if (postError?.noWrite) return {confirmed,stopped:true};
        // Selbst nach Abbruch/POST-Fehler immer noch genau einmal nachsehen.
        try { live=await io.read(); } catch(e) {
            onUncertain(); throw scopedError(`${label} ${id} nicht verifizierbar: ${e.message}${postError?' · POST: '+postError.message:''}`,executionFailureScope(e)==='all'||(postError&&executionFailureScope(postError)==='all')?'all':'building');
        }
        if (!sameSet(live.assigned,next)) {
            onUncertain(); throw scopedError(`${label} ${id} nicht eindeutig bestätigt${postError?' · POST: '+postError.message:''}`,postError&&executionFailureScope(postError)==='all'?'all':'building');
        }
        if(removing) expected.delete(id); else expected.add(id); confirmed++; onConfirmed({id,count:expected.size,...(removing?{removed:true}:{})});
        if (postError) throw Object.assign(Error(`Bindung bestätigt, aber POST meldete Fehler: ${postError.message}. Ausführung vorsorglich beendet.`),{confirmedCount:expected.size});
    }
    return {confirmed,stopped:false};
}

return { planActionCount, executable, sameApprovedPlan, directBuildingTargets, assignmentPath, inspectAssignmentPage, executionFailureScope, vehicleExecutionIO, executeVehiclePlan };
})();
    function assignmentInputs(raw,meta,station,prefs){
        const compact=raw.map(v=>({id:String(v.id),typeId:String(v.vehicle_type),buildingId:String(v.building_id),
            name:String(v.caption??''),type:meta[v.vehicle_type]?.caption??String(v.vehicle_type),
            assignedPersonnel:int(v.assigned_personnel_count),maxPersonnelOverride:v.max_personnel_override==null?null:int(v.max_personnel_override)??-1}));
        const rows=compact.map(v=>assignment.assignmentRow(v,station,meta[v.typeId],prefs.types[v.typeId])).filter(Boolean);
        // API count is an optional shortcut only; otherwise use verified bindings.
        const selected=rows.filter(r=>r.status!=='ignored'&&!(prefs.skipFull&&r.status==='equal'));
        return {compact,rows:selected,skipped:rows.length-selected.length};
    }
    if(typeof module==='object'&&module.exports){
        module.exports={int,group,category,phase,countdown,timestamp,extState,levelCosts,capacity,demand,summarizePeople,readSchools,findPanelMount,crewTextNode,relevantSchoolTypes,schoolSelection,assignmentInputs,clockDisplay,staffingRequirement,extensionToggleSpec,inspectToggleState,executeExtensionToggle,applyConfirmedExtension};return;
    }
    const match=location.pathname.match(/^\/buildings\/([1-9]\d*)(\/personals)?\/?$/);
    if(!match||document.getElementById('lss-wa-panel'))return;
    const id=match[1], isPersonnel=!!match[2];
    const heading=document.querySelector('h1[building_type], h1');
    const table=document.querySelector('#vehicle_table');
    // Schulen, Kauf-/Bearbeitungsseiten und fremde Gebäude nicht verändern.
    if(!heading||document.querySelector('form[action$="/education"]')||
        [...document.querySelectorAll('dt')].some(x=>/^Besitzer\s*:/i.test(norm(x.textContent))))return;
    const origin=location.origin;
    const linkPath = el => {try{const u=new URL(el.getAttribute('href'),origin);return u.origin===origin?u.pathname:null;}catch{return null;}};
    const ownedHint= [...document.querySelectorAll('a[href]')].some(a=>[
        '/buildings/'+id+'/edit','/buildings/'+id+'/personals','/buildings/'+id+'/active'
    ].includes(linkPath(a)));
    if(!isPersonnel&&!ownedHint&&!table)return;
    const start=performance.now();
    const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
    const button=(label,fn,cls='btn-default')=>{const n=el('button','btn btn-xs '+cls,label);n.type='button';n.addEventListener('click',fn);return n;};
    const anchor=(label,href)=>{const n=el('a','btn btn-default btn-xs',label);n.href=href;return n;};
    const style=el('style');style.textContent=
        '#lss-wa-panel{display:block;box-sizing:border-box;clear:both;width:100%;min-width:0;margin:12px 0;padding:0;border:1px solid rgba(128,128,128,.5);border-radius:4px;color:inherit;background:transparent}'+
        '#lss-wa-panel .wa-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}'+
        '#lss-wa-panel .wa-title{font-size:13px;font-weight:600;white-space:nowrap}'+
        '#lss-wa-panel .wa-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0}'+
        '.lss-wa-recruit{display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;vertical-align:middle;margin-left:12px;padding:2px 0;max-width:100%;text-align:left}'+
        '.lss-wa-recruit.wa-recruit-fallback{display:flex;margin:0;padding:7px 10px;border-top:1px solid rgba(128,128,128,.35)}'+
        '.lss-wa-recruit:empty{display:none}'+
        '.lss-wa-recruit .wa-muted{font-size:12px;opacity:.9}'+
        '.lss-wa-recruit input[type=number]{width:80px;height:26px;padding:2px 6px}'+
        '.lss-wa-recruit .btn{font-size:12px;padding:4px 8px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav{display:flex;align-items:center;gap:5px;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-nav .btn{font-size:12px;padding:5px 10px;line-height:1.35}'+
        '#lss-wa-panel .wa-nav .wa-selected{background:#bd2529!important;color:#fff!important;border-color:#a51e22!important}'+
        '#lss-wa-panel .wa-content{padding:10px 12px;border-top:1px solid rgba(128,128,128,.35);min-width:0}'+
        '#lss-wa-panel [hidden]{display:none!important}'+
        '#lss-wa-panel table{width:100%;margin:4px 0;font-size:13px}'+
        '#lss-wa-panel td,#lss-wa-panel th{padding:6px 8px;vertical-align:middle;border-bottom:1px solid rgba(128,128,128,.2)}'+
        '#lss-wa-panel th{background:rgba(128,128,128,.12)}'+
        '#lss-wa-panel .wa-scroll{max-height:300px;overflow:auto}'+
        '#lss-wa-panel .wa-muted{opacity:.85;font-size:12px}'+
        '#lss-wa-panel .wa-status{padding:6px 10px;border-top:1px solid rgba(128,128,128,.35);font-size:12px;overflow-wrap:anywhere}'+
        '#lss-wa-panel .wa-red{color:#d9534f}#lss-wa-panel .wa-green{color:#5cb85c}'+
        '#lss-wa-panel input[type=number]{width:90px;height:30px;padding:3px 6px}'+
        '#lss-wa-panel .wa-recruit .btn{font-size:12px;padding:5px 9px;line-height:1.35}'+
        '.lss-wa-extensions{margin:4px 0 7px;text-align:left}'+
        '.lss-wa-extensions[hidden],#lss-wa-extension-label[hidden]{display:none!important}'+
        '.lss-wa-extension-grid{display:flex;flex-direction:column;gap:3px;align-items:flex-start}'+
        '.lss-wa-extension-item{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-height:20px;white-space:normal}'+
        '.lss-wa-extension-item .label{font-size:12px;line-height:1.5;padding:2px 6px}'+
        '.lss-wa-extension-item .lss-wa-toggle{border:1px solid transparent;cursor:pointer;vertical-align:middle;font-family:inherit}'+
        '.lss-wa-extension-item .lss-wa-toggle:hover:not(:disabled),.lss-wa-extension-item .lss-wa-toggle:focus-visible{filter:brightness(1.13);outline:1px solid currentColor;outline-offset:1px}'+
        '.lss-wa-extension-item .lss-wa-toggle:disabled{opacity:.65;cursor:wait}'+
        '.lss-wa-extension-item .lss-wa-toggle[aria-busy="true"]{min-width:34px}'+
        '.lss-wa-extension-refresh{margin-top:5px;font-size:12px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}'+
        '.lss-wa-extension-refresh[hidden]{display:none!important}'+
        '.lss-wa-staffing{font-weight:600;font-variant-numeric:tabular-nums}'+
        '.lss-wa-extension-item .lss-wa-build-state{background:#ffcf70!important;color:#382500!important;font-weight:700;font-size:12px;border:1px solid #b58027;border-radius:4px;padding:3px 7px;line-height:1.4;white-space:nowrap}'+
        '.lss-wa-clock{display:inline-block;background:rgba(127,127,127,.13);color:inherit;border:1px solid #b58027;border-radius:4px;padding:3px 8px;font-size:13px;font-weight:600;line-height:1.4;white-space:nowrap;font-variant-numeric:tabular-nums}'+
        '#lss-wa-panel .wa-assignment-heading{font-size:14px;font-weight:600;margin:0 0 7px}'+
        '#lss-wa-panel .wa-assignment-config{margin:8px 0;padding:8px;border:1px solid rgba(128,128,128,.35);border-radius:4px}'+
        '#lss-wa-panel .wa-assignment-config summary{cursor:pointer;font-weight:600;margin-bottom:6px}'+
        '#lss-wa-panel .wa-assignment-settings{display:flex;gap:10px;align-items:center;flex-wrap:wrap}'+
        '#lss-wa-panel .wa-assignment-settings label{margin:0;font-weight:normal}'+
        '.lss-wa-vehicle-action{display:inline-flex;align-items:center;gap:8px;margin-left:10px;white-space:nowrap;vertical-align:middle}'+
        '#vehicle_table .lss-wa-assign{min-width:108px;padding:5px 12px;font-size:12px;line-height:1.45;text-align:center;white-space:nowrap}'+
        '#vehicle_table .lss-wa-crew{font-variant-numeric:tabular-nums;white-space:nowrap}';
    document.head.append(style);
    const panel=el('section');panel.id='lss-wa-panel';
    const recruit=el('span','lss-wa-recruit'),top=el('div','wa-toolbar'),nav=el('div','wa-nav'),title=el('strong','wa-title','Erweiterte Wachenansicht');
    const status=el('div','wa-status','Wachendaten werden geladen …');status.setAttribute('role','status');
    top.append(title,nav);panel.append(top,status,recruit);recruit.classList.add('wa-recruit-fallback');
    const sections=[];let activeSection=null;
    function openSection(section){
        activeSection=activeSection===section?null:section;
        for(const entry of sections){
            const active=entry===activeSection;
            entry.d.hidden=!active;entry.s.classList.toggle('wa-selected',active);entry.s.setAttribute('aria-expanded',String(active));
        }
    }
    function detail(name){
        const d=el('div','wa-content'),s=button(name,()=>openSection(section)),body=el('div');
        const section={d,s,body};d.hidden=true;d.append(body);s.setAttribute('aria-expanded','false');
        d.id='lss-wa-section-'+sections.length;s.setAttribute('aria-controls',d.id);
        sections.push(section);nav.append(s);panel.append(d);return section;
    }
    const education=detail('Ausbildungen & Ausbildungsbedarf'),schools=detail('Schulen / Lehrgänge'),assigner=detail('Personalzuweiser / Einstellungen');
    const debug=new URLSearchParams(location.search).get('lss-wa-debug')==='1';
    const diag=debug?detail('Diagnose'):null;
    if(diag)diag.s.title='Version 1.2.0-dev.1 · Ladezeiten';
    const extensionBox=el('div','lss-wa-extensions'),ext={body:el('div','lss-wa-extension-grid')};
    const extensionRefresh=el('div','lss-wa-extension-refresh');
    extensionRefresh.hidden=true;
    const reloadNative=button('Seite aktualisieren',()=>{if(!busy)location.reload();});
    extensionRefresh.append(el('span',null,'Spielinterne Ausbauansicht ggf. veraltet.'),reloadNative);
    extensionBox.append(ext.body,extensionRefresh);extensionBox.hidden=true;
    const mount=findPanelMount(document,heading,isPersonnel);
    if(mount.before)mount.node.before(panel);else mount.node.after(panel);
    const info=[...document.querySelectorAll('dl')].find(dl=>[...dl.querySelectorAll('dt')].some(dt=>/^(Stufe|Einsatzbereitschaft|Fahrzeuge|Personal)\s*:/i.test(norm(dt.textContent))));
    if(!isPersonnel&&info){
        const dt=el('dt',null,'Erweiterungen:'),dd=el('dd');dd.append(extensionBox);
        dt.id='lss-wa-extension-label';dt.hidden=true;info.append(dt,dd);
    }else if(!isPersonnel)panel.before(extensionBox);
    // Append to the existing Personal: value, after its native advertising
    // controls. If the markup differs, use the lower row inside the panel.
    let staffingLabel=null,staffingValue=null;
    if(!isPersonnel&&info){
        const personalLabel=[...info.querySelectorAll('dt')].find(dt=>/^Personal\s*:?\s*$/i.test(norm(dt.textContent)));
        const personalValue=personalLabel?.nextElementSibling;
        if(personalValue?.tagName==='DD'){
            personalValue.append(recruit);recruit.classList.remove('wa-recruit-fallback');
            staffingLabel=el('dt',null,'Personalbedarf:');staffingValue=el('dd','lss-wa-staffing');
            staffingLabel.hidden=true;staffingValue.hidden=true;
            personalValue.after(staffingLabel,staffingValue);
        }
    }
    const report=(msg,error=false)=>{status.textContent=msg;status.hidden=!error&&/^(Übersicht geladen\.|Wachendaten geladen\.)$/.test(msg);status.classList.toggle('wa-red',error);};
    const times=new Map();const timed=(key,t)=>{times.set(key,t);if(diag)diag.body.textContent=[...times].map(([k,v])=>k+': '+Math.round(v)+' ms').join(' · ');};
    const clocks=new Map();let ticker=null;
    function bindClock(target,source,end){
        clocks.set(target,{source,end});
        if(!ticker){ticker=setInterval(tick,1000);window.addEventListener('pagehide',()=>clearInterval(ticker),{once:true});}
        if(target.isConnected)tick();
    }
    function tick(){
        for(const [target,x] of clocks){
            if(!target.isConnected){clocks.delete(target);continue;}
            const text=x.source?.isConnected?norm(x.source.textContent):'';
            const display=clockDisplay(text,x.end);if(target.textContent!==display)target.textContent=display;
        }
        if(!clocks.size&&ticker){clearInterval(ticker);ticker=null;}
    }
    function renderTable(container,headers,rows){
        container.replaceChildren();
        const wrap=el('div','wa-scroll'),t=el('table','table-condensed'),head=el('thead'),hr=el('tr');
        for(const h of headers)hr.append(el('th',null,h));head.append(hr);t.append(head);
        const body=el('tbody');for(const row of rows){const tr=el('tr');for(const value of row){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=String(value??'–');tr.append(td);}body.append(tr);}
        t.append(body);wrap.append(t);container.append(wrap);
    }
    async function request(url,opts={},kind='json'){
        const t=performance.now(),u=new URL(url,origin);
        const same=u.origin===origin;
        if(!same&&u.origin!=='https://api.lss-manager.de')throw Error('Unerwartete Adresse');
        const r=await fetch(u.href,{credentials:same?'same-origin':'omit',cache:'no-store',signal:AbortSignal.timeout(20000),...opts});
        const final=new URL(r.url||u.href);
        if(!r.ok||final.origin!==u.origin||/\/sign_in(?:\/|$)/.test(final.pathname))throw Error('HTTP '+r.status+' / '+u.pathname);
        const value=kind==='json'?await r.json():kind==='text'?await r.text():null;
        timed(u.pathname,performance.now()-t);return value;
    }
    async function readBuilding(){
        const data=await request('/api/buildings/'+id),b=data.result??data;
        if(String(b?.id)!==id)throw Error('Eigene Wache nicht bestätigt');
        return b;
    }
    async function metadata(type){
        const key='lss-wa-meta-v1:'+type,now=Date.now();
        try{const c=JSON.parse(sessionStorage.getItem(key));if(c&&now-c.at<86400000&&now>=c.at&&c.data&&typeof c.data==='object')return c.data;}catch{}
        const d=await request('https://api.lss-manager.de/de_DE/'+type);
        if(!d||typeof d!=='object')throw Error('Metadaten unlesbar');
        try{sessionStorage.setItem(key,JSON.stringify({at:now,data:d}));}catch{}
        return d;
    }
    let b=null,vehicles=null,vm=null,bm=null,people=null, busy=false, blocked=false;
    const pendingButtons=new Set();
    function lock(v){busy=v;for(const x of pendingButtons){if(!x.isConnected){pendingButtons.delete(x);continue;}x.disabled=v||blocked;}}
    function actionButton(label,fn,cls){const n=button(label,fn,cls);pendingButtons.add(n);n.disabled=busy||blocked;return n;}
    async function write(label,fn){
        if(busy||blocked)return;
        lock(true);report(label+' …');
        try{await fn();report(label+' bestätigt.');}
        catch(e){blocked=true;report(e.message+' – keine Wiederholung; Seite neu laden und Zustand prüfen.',true);}
        finally{lock(false);}
    }
    function renderRecruit(){
        recruit.replaceChildren();if(!types.has(Number(b?.building_type)))return;
        const target=int(b.personal_count_target),p=phase(b);
        const input=el('input','form-control input-sm');input.type='number';input.min='0';input.step='1';input.value=target??'';input.setAttribute('aria-label','Personalziel');
        const native=document.querySelector('input[name="building[personal_count_target]"]');
        if(native?.hasAttribute('max'))input.max=native.max;
        const save=actionButton('Speichern',()=>{const n=int(input.value);if(n===null||!input.checkValidity()){report('Gültige Ganzzahl eingeben.',true);return;}if(n===target)return;
            write('Personalziel',async()=>{
                const fresh=await readBuilding();if(!types.has(Number(fresh.building_type))||int(fresh.personal_count_target)!==target)throw Error('Personalziel hat sich geändert');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                await request('/buildings/'+id+'?personal_count_target_only=1',{method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({_method:'put',authenticity_token:token,'building[personal_count_target]':String(n)})},'none');
                b=await readBuilding();if(int(b.personal_count_target)!==n)throw Error('Personalziel nicht bestätigt');renderRecruit();
            });
        },'btn-success');
        recruit.append(el('span',null,'Personalziel:'),input,save);
        const info=el('span','wa-muted',p==='auto'?'Automatische Werbung aktiv':p==='manual'?'Werbephase: '+int(b.hiring_phase)+' Tag(e) laut API':p==='off'?'Keine Werbung aktiv':'Werbestatus unbekannt');
        recruit.append(info);
        const timer=[...document.querySelectorAll('[id*="hir" i][id*="countdown" i], [id*="recruit" i][id*="countdown" i]')].find(x=>!panel.contains(x)&&!recruit.contains(x));
        const end=timestamp(b.hiring_end_at??b.hiring_ends_at??b.hiring_phase_end_at);
        if(p==='manual'&&(timer||end!==null)){const clock=el('span','lss-wa-clock');recruit.append(clock);bindClock(clock,timer,end);}
        else if(p==='manual')recruit.append(el('span','wa-muted','(genaue Restzeit nicht verfügbar)'));
        const hire=mode=>write('Personalwerbung',async()=>{
            const fresh=await readBuilding();
            if(!types.has(Number(fresh.building_type))||phase(fresh)!==p)throw Error('Werbestatus hat sich geändert');
            if(mode==='automatic'&&(window.user_premium!==true||int(fresh.personal_count_target)<=0))throw Error('Premium oder Personalziel fehlt');
            await request('/buildings/'+id+'/hire_do/'+mode,{},'none');
            b=await readBuilding();
            if(mode==='0'?phase(b)!=='off':mode==='automatic'?phase(b)!=='auto':phase(b)!=='manual'||int(b.hiring_phase)!==Number(mode))throw Error('Werbephase nicht bestätigt');
            renderRecruit();
        });
        if(p==='off'){
            for(const n of [1,2,3])recruit.append(actionButton(n+(n===1?' Tag':' Tage'),()=>hire(String(n))));
            if(window.user_premium===true)recruit.append(actionButton('Automatisch',()=>hire('automatic')));
        }else if(p==='manual'||p==='auto')recruit.append(actionButton('Werbung abbrechen',()=>hire('0'),'btn-danger'));
        if(!document.querySelector('a[href="/buildings/'+id+'/personals"]'))recruit.append(anchor('Personal','/buildings/'+id+'/personals'));
    }
    function nativeExtRows(){
        return [...document.querySelectorAll('#ausbauten table tbody tr')].map(row=>{
            const name=norm(row.querySelector('b,strong')?.textContent).replace(/^Zur Warteschlange hinzufügen:\s*/i,'');
            const source=row.querySelector('[id^="extension_countdown_"], [id*="countdown" i], time[datetime], [data-countdown]');
            const end=timestamp(source?.getAttribute('datetime')??source?.getAttribute('data-countdown')??source?.getAttribute('data-end-time'));
            return {name,source,end,row};
        }).filter(x=>x.name);
    }
    function renderStaffing(){
        if(!staffingValue||!staffingLabel||!ownedHint||!types.has(Number(b?.building_type)))return;
        staffingLabel.hidden=false;staffingValue.hidden=false;
        const result=staffingRequirement(vehicles,vm);
        staffingValue.textContent=!result?'Nicht verfügbar':result.unknown?
            'Mindestens '+fmt(result.total)+' Personen ('+fmt(result.unknown)+' Fahrzeuge unklar)':
            fmt(result.total)+' Personen';
        staffingValue.title='Summe der maximalen Besatzungen vorhandener Fahrzeuge, inklusive Status 6 und individueller Fahrzeugmaxima; keine Reserve und keine Ausbildungsprüfung.';
    }
    async function toggleExtension(spec,badge){
        if(busy||blocked)return;
        const previousText=badge.textContent,t=performance.now();
        badge.textContent='…';badge.setAttribute('aria-busy','true');
        try{await write(spec.caption+(spec.enabled?' deaktivieren':' aktivieren'),async()=>{
            const token=document.querySelector('meta[name="csrf-token"]')?.content;
            if(!token)throw Error('CSRF-Token fehlt');
            const buildingId=spec.buildingId;
            if(buildingId!==id||!ownedHint)throw Error('Eigene Wache nicht bestätigt');
            await executeExtensionToggle(spec,{
                read:async()=>inspectToggleState(await request('/api/v2/buildings?after='+(Number(buildingId)-1)+'&limit=1'),spec),
                post:()=>request('/buildings/'+buildingId+'/extension_ready/'+spec.metaIndex+'/'+buildingId,{
                    method:'POST',headers:{'X-CSRF-Token':token,'X-Requested-With':'XMLHttpRequest'},
                    body:new URLSearchParams({authenticity_token:token,_method:'post'})
                },'none'),
                wait:()=>new Promise(resolve=>setTimeout(resolve,500))
            });
            // The final live read confirmed the target. Update only the local
            // extension state and custom summary; do not navigate or reload.
            b=applyConfirmedExtension(b,spec,!spec.enabled);
            renderExtensions();
            extensionRefresh.hidden=false;
            timed('Erweiterung umschalten gesamt',performance.now()-t);
        });}finally{
            if(badge.isConnected){badge.textContent=previousText;badge.removeAttribute('aria-busy');}
        }
    }
    function renderExtensions(){
        if(isPersonnel)return;
        const raw=Array.isArray(b?.extensions)?b.extensions:null,native=nativeExtRows();
        const label=document.getElementById('lss-wa-extension-label');
        const by=group(raw??[],e=>norm(e.caption)||'Unbekannte Erweiterung'),catalog=bm?.[category(b)]?.extensions;
        const names=new Set([...by.keys(),...native.map(x=>x.name),...(Array.isArray(catalog)?catalog.map(x=>norm(x?.caption)).filter(Boolean):[])]);
        extensionBox.hidden=names.size===0;if(label)label.hidden=extensionBox.hidden;
        ext.body.replaceChildren();
        const cls=state=>state==='Aktiv'?'label-success':state==='Nicht gebaut'?'label-danger':state.includes('Bau')||state==='Warteschlange'?'label-warning':'label-default';
        for(const name of names){
            const owned=by.get(name)??[],dom=native.filter(x=>x.name===name),item=el('div','lss-wa-extension-item');
            const offers=dom.filter(x=>!x.source&&x.row.querySelector('a[href*="/extension/credits/"],a[href*="/extension/coins/"],form[action*="/extension/credits/"]'));
            const timers=dom.filter(x=>x.source),queued=dom.filter(x=>!x.source&&/in der Warteschlange|wartet auf|Warteschlangenposition/i.test(norm(x.row.textContent)));
            const ready=owned.filter(e=>e.available===true),pending=owned.filter(e=>e.available===false);
            const states=[...group(ready,extState)].map(([state,items])=>({state,n:items.length}));
            if(timers.length)states.push({state:'Im Bau',n:timers.length,timers});
            if(queued.length)states.push({state:'Warteschlange',n:queued.length});
            const explicit=pending.map(e=>timestamp(e.available_at??e.finished_at??e.finish_at)).filter(x=>x!==null);
            if(!timers.length&&explicit.length)states.push({state:'Im Bau',n:explicit.length,timers:explicit.map(end=>({source:null,end}))});
            const unknown=Math.max(0,pending.length-Math.max(timers.length,explicit.length)-queued.length);
            if(unknown)states.push({state:'Im Bau / Warteschlange',n:unknown});
            if(offers.length)states.push({state:'Nicht gebaut',n:offers.length});
            if(!states.length)states.push({state:owned.length||!raw?'Unklar':'Nicht gebaut',n:owned.length||1});
            item.append(el('strong',null,name));
            for(const st of states){
                const text=(st.n>1?st.n+'× ':'')+(st.state==='Aktiv'?'✓':st.state==='Nicht gebaut'?'✕':st.state);
                const spec=ownedHint&&st.n===1?extensionToggleSpec(b,bm,name,st.state):null;
                let badge;
                if(spec){
                    badge=actionButton(text,()=>toggleExtension(spec,badge),'lss-wa-toggle');
                    badge.className='label '+cls(st.state)+' lss-wa-toggle';
                    const verb=spec.enabled?'deaktivieren':'aktivieren';
                    badge.title=name+' '+verb;badge.setAttribute('aria-label',name+' '+verb);
                }else{
                    badge=el('span','label '+cls(st.state),text);
                    badge.title=st.n+' × '+st.state;
                }
                if(st.state.includes('Bau')||st.state==='Warteschlange')badge.classList.add('lss-wa-build-state');
                item.append(badge);
                for(const timer of st.timers??[]){const c=el('span','lss-wa-clock');item.append(c);bindClock(c,timer.source,timer.end);}
            }
            ext.body.append(item);
        }
        tick();
    }
    function augmentVehicles(){
        if(!table||!vehicles||!ownedHint)return;
        const map=new Map(vehicles.map(v=>[String(v.id),v]));
        let changedCrew=false;
        for(const row of table.querySelectorAll('tbody tr')){
            const a=[...row.querySelectorAll('a[href]')].find(a=>/^\/vehicles\/[1-9]\d*$/.test(linkPath(a)??''));
            if(!a)continue;const vid=linkPath(a).split('/').pop(),v=map.get(vid);
            if(!v||row.querySelector('.lss-wa-vehicle-action'))continue;
            const max=capacity(v,vm?.[v.vehicle_type]),actual=int(v.assigned_personnel_count);
            const cell=row.cells[row.cells.length-1];
            if(cell&&max!==0){
                const native=crewTextNode(cell);
                if(native&&actual!==null&&max!==null){
                    const value=el('span','lss-wa-crew',fmt(actual)+' / '+fmt(max));value.title='Zugewiesenes Personal laut API / maximale Besatzung';
                    native.replaceWith(value);changedCrew=true;
                }
                const holder=el('span','lss-wa-vehicle-action'),assign=anchor('Personal zuweisen','/vehicles/'+vid+'/zuweisung');
                assign.classList.remove('btn-xs');assign.classList.add('btn-sm','lss-wa-assign');
                holder.append(assign);cell.append(holder);
            }
            const fms=row.querySelector('.building_list_fms_2, .building_list_fms_6');
            if(!fms)continue;
            const old=fms.classList.contains('building_list_fms_2')?2:6;
            if(Number(v.fms_real??v.fms??v.state)!==old)continue;
            const target=old===2?6:2;
            const toggle=actionButton('→ '+target,()=>write('FMS '+target,async()=>{
                const get=async()=>{const d=await request('/api/v2/vehicles/'+vid);const q=d.result??d;
                    if(String(q.id)!==vid||String(q.building_id)!==id)throw Error('Fahrzeugzuordnung nicht bestätigt');return Number(q.fms_real??q.fms??q.state);};
                if(await get()!==old)throw Error('FMS hat sich geändert');
                await request('/vehicles/'+vid+'/set_fms/'+target,{},'none');
                if(await get()!==target)throw Error('FMS nicht bestätigt');
                location.reload();
            }));
            toggle.classList.add('lss-wa-vehicle-action');fms.after(toggle);
        }
        if(changedCrew){
            const th=[...table.querySelectorAll('thead th')].find(x=>/^Besatzung\s*\(Maximal\)$/i.test(norm(x.textContent)));
            if(th){const text=[...th.childNodes].find(n=>n.nodeType===3&&/Besatzung/.test(n.textContent));if(text)text.textContent='Besatzung (Aktuell / Maximal)';}
        }
    }
    function parsePeople(doc){
        const t=doc.querySelector('#personal_table');if(!t)throw Error('Personaltabelle fehlt');
        const h=[...t.querySelectorAll('thead th')].map(x=>norm(x.textContent));
        const ti=h.indexOf('Ausbildung'),bi=h.indexOf('Gebunden an'),si=h.indexOf('Status');
        if([ti,bi,si].some(i=>i<0))throw Error('Unbekannte Personaltabelle');
        if(doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a'))throw Error('Personalliste ist paginiert');
        const result=[],seen=new Set();
        for(const row of t.querySelectorAll('tbody tr')){
            const pid=row.querySelector('input.personal-delete-checkbox')?.value;
            if(!/^\d+$/.test(pid??'')||seen.has(pid))throw Error('Personalzeile nicht eindeutig');seen.add(pid);
            let keys;try{keys=JSON.parse(row.getAttribute('data-filterable-by'));}catch{}
            if(!Array.isArray(keys)||keys.some(k=>typeof k!=='string'))throw Error('Ausbildungsschlüssel fehlen');
            const labels=norm(row.cells[ti]?.textContent).split(/\s*,\s*/).filter(Boolean);
            const state=norm(row.cells[si]?.textContent), course=state.match(/^Im Unterricht\s*:\s*(.+)$/i)?.[1]??null;
            result.push({keys:[...new Set(keys)],labels,bound:norm(row.cells[bi]?.textContent),course});
        }
        if(int(b.personal_count)!==result.length)throw Error('Personalliste unvollständig oder Bestand geändert ('+result.length+' / '+b.personal_count+')');
        return result;
    }
    function renderEducation(){
        if(!people)return;
        const sum=summarizePeople(people), req=vehicles&&vm?demand(vehicles,vm):null;
        const keys=new Set([...sum.trained.keys(),...(req?.needs.keys()??[])]);
        const rows=[...keys].map(k=>{
            const n=sum.trained.get(k)??0,need=req?.needs.get(k)??(req?0:null);
            const missing=need===null?null:Math.max(0,need-n);
            return [sum.names.get(k)||k,fmt(n),fmt(need),fmt(missing)];
        }).sort((a,b)=>a[0].localeCompare(b[0],'de'));
        education.body.replaceChildren(el('div',null,fmt(people.length)+' Personal · '+fmt(sum.unbound)+' ungebunden · '+fmt(sum.untrained)+' ohne abgeschlossene Ausbildung · '+fmt(sum.inClass)+' im Unterricht'));
        const tbl=el('div');renderTable(tbl,['Einzelausbildung','Abgeschlossen','Bedarf*','Fehlend*'],rows);education.body.append(tbl);
        if(sum.learning.size){const lesson=el('div');renderTable(lesson,['Laufender Lehrgang','Anzahl'],[...sum.learning]);education.body.append(lesson);}
        const combo=el('details'),s=el('summary',null,'Ausbildungskombinationen'),c=el('div');
        renderTable(c,['Ausbildung(en)','Anzahl','Ohne Fahrzeug','Im Unterricht'],[...sum.combinations].map(([k,v])=>[k,v.count,v.unbound,v.learning]));combo.append(s,c);education.body.append(combo);
        education.body.append(el('div','wa-muted','* Rechnerischer Mindestbedarf je Qualifikation bei maximaler Besatzung; keine Zuordnungsprüfung. Mehrfachqualifikationen können nicht gleichzeitig mehrere Fahrzeuge besetzen. '+(req?(req.unknown?req.unknown+' Fahrzeug(e) mit unklaren Anforderungen nicht berücksichtigt.':''):'Fahrzeugmetadaten fehlen.')));
        education.s.textContent='Ausbildungen ('+sum.trained.size+' Qualifikationen)';
    }
    async function loadPeople(){
        if(people)return;
        education.body.textContent='Personalliste wird geladen …';
        const t=performance.now();
        try{
            const doc=isPersonnel?document:new DOMParser().parseFromString(await request('/buildings/'+id+'/personals',{},'text'),'text/html');
            people=parsePeople(doc);renderEducation();timed('Personalauswertung gesamt',performance.now()-t);
        }catch(e){education.body.textContent=e.message;education.body.append(button('Erneut laden',loadPeople));}
    }
    let schoolLoading=false,schoolCache=null;
    const cacheKey='lss-wa-schools-v5:'+String(window.user_id??'session');
    // Remove obsolete navigation indices without touching unrelated script settings.
    try{
        for(let i=sessionStorage.length-1;i>=0;i--){
            const key=sessionStorage.key(i);
            if(key?.startsWith('lss-wa-building-index-v3:')||key?.startsWith('lss-wa-building-index-v4:'))sessionStorage.removeItem(key);
        }
    }catch{}
    async function loadSchoolList(progress=()=>{}){
        const valid=c=>c&&Date.now()>=c.at&&Date.now()-c.at<900000&&Array.isArray(c.schools)&&c.schools.every(x=>/^[1-9]\d*$/.test(String(x.id))&&schoolTypes.has(Number(x.building_type)));
        if(valid(schoolCache))return schoolCache.schools;
        try{
            const c=JSON.parse(sessionStorage.getItem(cacheKey));
            if(valid(c)){schoolCache=c;return c.schools;}
        }catch{}
        const schools=await readSchools(url=>request(url),origin,progress);
        schoolCache={at:Date.now(),schools};
        try{sessionStorage.setItem(cacheKey,JSON.stringify(schoolCache));}catch{}
        return schools;
    }
    async function loadSchools(refresh=false){
        if(schoolLoading)return;schoolLoading=true;schools.body.textContent='Eigene Schulen werden gesucht …';
        try{
            if(refresh){schoolCache=null;try{sessionStorage.removeItem(cacheKey);}catch{}}
            const t=performance.now();
            const list=await loadSchoolList((page,count,total)=>{schools.body.textContent='Schulen suchen · Seite '+page+' · '+fmt(count)+(total===null?'':' / '+fmt(total))+' Gebäude geprüft …';});
            const selected=schoolSelection(list,b.building_type);
            selected.sort((x,y)=>Number(String(y.leitstelle_building_id)===String(b.leitstelle_building_id))-Number(String(x.leitstelle_building_id)===String(b.leitstelle_building_id))||norm(x.caption).localeCompare(norm(y.caption),'de'));
            renderTable(schools.body,['Passende eigene Schule',''],selected.map(x=>[norm(x.caption),anchor('Lehrgänge öffnen','/buildings/'+x.id)]));
            schools.body.append(button('Schulliste aktualisieren',()=>loadSchools(true)));
            if(!selected.length)schools.body.append(el('div','wa-muted','Keine eigenen Schulen des passenden Schultyps gefunden.'));
            timed('Schulsuche gesamt',performance.now()-t);
        }catch(e){schools.body.textContent=e.message;schools.body.append(button('Schulen erneut suchen',()=>loadSchools()));}
        finally{schoolLoading=false;}
    }
    education.body.append(button('Personal & Ausbildungsbedarf laden',loadPeople));
    schools.body.append(button('Eigene Schulen suchen',loadSchools),el('div','wa-muted','Nur zur Organisation der Wache passende eigene Schulen. Kein Lehrgang wird gestartet.'));
    // Wachenweiser Adapter für die Planungs- und Ausführungslogik des Verwaltungs-Dashboards.
    let approved=null,stopAssignment=false,assignmentRunning=false;
    const prefs={types:Object.create(null),policy:'strict',skipUntrained:false,skipFull:true,allowPartial:false,removeExcess:false};
    const prefKey='lss-wa-assignment-v1';
    try{const p=JSON.parse(localStorage.getItem(prefKey));if(p&&typeof p==='object'){
        if(['strict','prefer','any'].includes(p.policy))prefs.policy=p.policy;
        prefs.skipUntrained=p.skipUntrained===true;prefs.skipFull=p.skipFull!==false;prefs.allowPartial=p.allowPartial===true;
        for(const [k,v] of Object.entries(p.types??{}))if(/^\d+$/.test(k)&&v&&typeof v==='object')prefs.types[k]={ignored:v.ignored===true,target:int(v.target)};
    }}catch{}
    function savePrefs(){try{localStorage.setItem(prefKey,JSON.stringify(prefs));}catch{}approved=null;}
    async function assignmentSnapshot(){
        if(!vehicles||!vm||!ownedHint)throw Error('Fahrzeugbestand oder Metadaten fehlen');
        const fresh=await readBuilding();
        if(!types.has(Number(fresh.building_type))||int(fresh.personal_count)===null)throw Error('Personalbestand unklar');
        const station={id,name:String(fresh.caption??heading.textContent),personal:int(fresh.personal_count),vehicles:vehicles.length};
        const {compact,rows,skipped}=assignmentInputs(vehicles,vm,station,prefs);
        const snapshot=await verification.verifyBuilding(station,compact,{vehicleIds:rows.map(r=>r.v.id),detailed:true,vehicleMeta:vm,shouldStop:()=>stopAssignment});
        if(stopAssignment)throw Error('Abgebrochen');
        if([...snapshot.bindings.values()].some(x=>x.stopVerification))throw Error('Einzelprüfung fehlgeschlagen; keine Ausführung');
        return {snapshot,plans:planning.planBuilding(rows,snapshot,vm,prefs),skipped};
    }
    function renderAssigner(){
        assigner.body.replaceChildren();
        if(!vm||!vehicles){assigner.body.textContent='Fahrzeugdaten oder Metadaten fehlen.';return;}
        const settings=el('div','wa-assignment-settings'),settingsTitle=el('div','wa-assignment-heading','Einstellungen Personalzuweiser'),note=el('div','wa-muted','Nur diese Wache · bestehende Bindungen bleiben erhalten · keine Zuweisung ohne Bestätigung.');
        const policy=el('select','form-control input-sm');policy.style.width='auto';
        for(const [value,name] of [['strict','Ohne Ausbildung: nur ungeschultes Personal'],['prefer','Ohne Ausbildung: ungeschult bevorzugen'],['any','Ohne Ausbildung: beliebiges Personal']]){
            const opt=el('option',null,name);opt.value=value;policy.append(opt);
        }
        policy.value=prefs.policy;policy.addEventListener('change',()=>{prefs.policy=policy.value;invalidate();});
        settings.append(policy);
        function check(label,key){const l=el('label'),input=el('input');input.type='checkbox';input.checked=prefs[key];input.addEventListener('change',()=>{prefs[key]=input.checked;invalidate();});l.append(input,document.createTextNode(' '+label));settings.append(l);}
        check('Ohne Ausbildungsanforderungen überspringen','skipUntrained');
        check('API-Besatzung erfüllt überspringen','skipFull');
        check('Teilbesetzung zulassen','allowPartial');
        const config=el('details','wa-assignment-config'),summary=el('summary',null,'Fahrzeug-Einstellungen · Eigenes Soll / Ignorieren'),configBody=el('div');config.open=true;
        const rows=[];
        for(const [type,items] of group(vehicles,v=>String(v.vehicle_type))){
            const m=vm[type],bounds=assignment.personnelBounds(m);if(!bounds)continue;
            const pref=prefs.types[type]??{ignored:false,target:null};
            const input=el('input','form-control input-sm');input.type='number';input.min=String(bounds.min);input.max=String(bounds.max);input.step='1';input.placeholder=String(bounds.max);input.value=pref.target??'';
            const ignore=el('input');ignore.type='checkbox';ignore.checked=pref.ignored;
            input.addEventListener('change',()=>{if(input.value&&!input.checkValidity()){input.value=pref.target??'';return;}pref.target=int(input.value);prefs.types[type]=pref;invalidate();});
            ignore.addEventListener('change',()=>{pref.ignored=ignore.checked;prefs.types[type]=pref;invalidate();});
            rows.push([m.caption??'Typ '+type,items.length,bounds.min+'–'+bounds.max,input,ignore]);
        }
        renderTable(configBody,['Fahrzeugtyp','Anzahl','API Min–Max','Eigenes Soll','Ignorieren'],rows);config.append(summary,configBody);
        const bar=el('div','wa-row'),output=el('div'),progress=el('div','wa-muted');
        const planBtn=button('Zuweisungsplan prüfen',prepare,'btn-primary'),runBtn=button('Zuweisung bestätigen',execute,'btn-success'),stopBtn=button('Abbrechen',()=>{stopAssignment=true;stopBtn.disabled=true;progress.textContent='Abbruch nach dem laufenden Fahrzeug …';},'btn-danger');
        runBtn.disabled=true;stopBtn.disabled=true;bar.append(planBtn,runBtn,stopBtn,progress);
        assigner.body.append(settingsTitle,note,settings,config,bar,output);
        function invalidate(){savePrefs();runBtn.disabled=true;output.replaceChildren();progress.textContent='Einstellungen geändert – neu planen.';}
        function setRunning(value){assignmentRunning=value;lock(value);planBtn.disabled=value||blocked;runBtn.disabled=value||blocked||!approved;stopBtn.disabled=!value;
            for(const x of [...settings.querySelectorAll('input,select'),...configBody.querySelectorAll('input')])x.disabled=value;}
        function showPlans(data){
            const n=data.plans.filter(p=>execution.executable(p,prefs.allowPartial)).reduce((n,p)=>n+execution.planActionCount(p),0);
            renderTable(output,['Fahrzeug','Ist / Soll','Zuweisungen','Ergebnis'],data.plans.map(p=>[p.name,fmt(p.current)+' / '+fmt(p.target),p.assignments.length,p.reason]));
            progress.textContent=data.skipped+' übersprungen · '+n+' geplante Zuweisung(en)';return n;
        }
        async function prepare(){
            if(busy||blocked||assignmentRunning)return;
            approved=null;stopAssignment=false;setRunning(true);output.replaceChildren();progress.textContent='Wache und Personal werden geprüft …';
            try{const result=await assignmentSnapshot();if(showPlans(result)>0)approved=result;}
            catch(e){progress.textContent=e.message;}
            finally{setRunning(false);}
        }
        async function execute(){
            if(!approved||busy||blocked||assignmentRunning)return;
            const prior=approved;approved=null;stopAssignment=false;setRunning(true);let confirmed=0,writeStarted=false;
            try{
                progress.textContent='Plan wird erneut live geprüft …';
                const data=await assignmentSnapshot();
                const before=prior.plans.filter(p=>execution.executable(p,prefs.allowPartial)),after=data.plans.filter(p=>execution.executable(p,prefs.allowPartial));
                if(before.length!==after.length||before.some(p=>!execution.sameApprovedPlan(p,after.find(x=>x.id===p.id),prefs.allowPartial)))throw Error('Plan hat sich geändert – neu prüfen und bestätigen');
                const token=document.querySelector('meta[name="csrf-token"]')?.content;if(!token)throw Error('CSRF-Token fehlt');
                const targets=execution.directBuildingTargets(after,{...prefs,skipBlocked:true},new Set());
                let done=0;output.replaceChildren();const log=el('div','wa-scroll');output.append(log);
                for(const p of after){
                    if(stopAssignment)break;if(!targets.has(p.id))continue;
                    progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                    const io=execution.vehicleExecutionIO(p.id,data.snapshot.persons,p.name,token);
                    writeStarted=true;
                    const result=await execution.executeVehiclePlan(p,data.snapshot.crew.get(p.id),io,{
                        allowPartial:prefs.allowPartial,shouldStop:()=>stopAssignment,onConfirmed:({count})=>{
                            confirmed++;
                            const row=[...document.querySelectorAll('#vehicle_table tbody tr')].find(r=>[...r.querySelectorAll('a[href]')].some(a=>linkPath(a)==='/vehicles/'+p.id));
                            const value=row?.querySelector('.lss-wa-crew'),v=vehicles.find(x=>String(x.id)===p.id);
                            if(value&&v)value.textContent=fmt(count)+' / '+fmt(capacity(v,vm[v.vehicle_type]));
                            if(v)v.assigned_personnel_count=count;
                            progress.textContent=done+' / '+after.length+' Fahrzeuge · '+confirmed+' bestätigt · '+p.name;
                        },onUncertain:()=>{blocked=true;}
                    });
                    done++;log.append(el('div',null,p.name+': '+result.confirmed+' bestätigt'));if(result.stopped)break;
                }
                progress.textContent=(stopAssignment?'Abgebrochen':'Abgeschlossen')+' · '+confirmed+' Zuweisungen bestätigt.';
            }catch(e){if(writeStarted)blocked=true;progress.textContent=e.message+' · '+confirmed+' bestätigt.'+(blocked?' Seite neu laden und Zustand prüfen.':'');}
            finally{if(writeStarted){people=null;education.body.replaceChildren(button('Personal & Ausbildungsbedarf laden',loadPeople));}setRunning(false);}
        }
    }
    async function init(){
        try{
            b=await readBuilding();
            if(!types.has(Number(b.building_type))&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            if(!isPersonnel&&!ownedHint&&Number(b.building_type)!==14){panel.remove();recruit.remove();return;}
            renderRecruit();renderExtensions();report('Wachendaten geladen.');
            if(Number(b.building_type)===14){recruit.hidden=true;education.s.hidden=true;schools.s.hidden=true;assigner.s.hidden=true;}
            if(isPersonnel){openSection(education);void loadPeople();}
            // Ein Wachenabruf, keine globale Fahrzeugliste. Metadaten parallel.
            const vPromise=request('/api/v2/buildings/'+id+'/vehicles').then(data=>{
                const list=Array.isArray(data)?data:data.result;
                if(!Array.isArray(list)||data.paging?.next_page||data.pagination?.next_page||
                    (data.paging?.count_total!=null&&Number(data.paging.count_total)!==list.length)||
                    (data.pagination?.count_total!=null&&Number(data.pagination.count_total)!==list.length)||
                    new Set(list.map(v=>String(v.id))).size!==list.length||
                    list.some(v=>!/^[1-9]\d*$/.test(String(v.id))||String(v.building_id)!==id))throw Error('Wachenfahrzeuge unvollständig');
                vehicles=list;
            }).catch(e=>{report(e.message,true);});
            const mp=metadata('vehicles').then(x=>vm=x).catch(()=>{});
            const bp=isPersonnel?Promise.resolve():metadata('buildings').then(x=>{bm=x;renderExtensions();}).catch(()=>{});
            await Promise.allSettled([vPromise,mp,bp]);
            renderStaffing();augmentVehicles();if(people)renderEducation();if(types.has(Number(b.building_type))&&!isPersonnel&&ownedHint)renderAssigner();else assigner.s.hidden=true;
            timed('Grundansicht vollständig',performance.now()-start);
            report(vehicles&&vm&&(bm||isPersonnel)?'Übersicht geladen.':'Übersicht teilweise geladen – fehlende Daten werden nicht geschätzt.',!(vehicles&&vm&&(bm||isPersonnel)));
        }catch(e){report('Keine bestätigten Wachendaten: '+e.message,true);}
    }
    void init();
})();
