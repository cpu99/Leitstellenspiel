// Reine Planung. Keine Spiel-Schreibzugriffe und keine Speicherung von Personal-IDs.
import { additionalTrainings, mergeAdditionalTrainings } from './personnel-custom.js';
import { assignmentRow, emptyTrainingTree, definitelyNoTraining, tesiFullCrew } from './personnel-assignment.js';

// staff.training enthält technische Schlüssel, schooling nur die Anzeigenamen.
// Doppelte Schlüssel verschiedener Abteilungen werden nicht doppelt gezählt.
// all gilt für jeden Sitz; unterschiedliche min-Quoten werden konservativ
// mit getrennten Personen belegt. Ein benannter Lehrgang mit min:0
// bleibt relevant (z.B. Dekon-P); wie im bisherigen Personalzuweiser
// wird dafür mindestens eine qualifizierte Person eingeplant.
export function trainingRules(metaList, fullCrewKey = null, labelTraining=key=>key) {
    const rules = new Map();
    // Only documented TeSi combinations pass this policy. The same qualified
    // crew serves the tractor and trailer; preserve every actual minimum.
    if (fullCrewKey) rules.set(fullCrewKey, {key:fullCrewKey, all:true, min:0});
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
                    (!('min' in rule) && typeof rule.all !== 'boolean')) throw Error(`Unbekannte Ausbildungsregel: ${labelTraining(key)}`);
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
            if (prior.min > 0 && rule.min > 0 && !prior.all && !rule.all) throw Error(`Überlappende Anhänger-Mindestquote: ${labelTraining(rule.key)} – manuell prüfen`);
            rules.set(rule.key,{key:rule.key,all:prior.all || rule.all,min:Math.max(prior.min,rule.min)});
        }
    }
    return [...rules.values()].filter(r => r.all || r.min > 0);
}

const qualifies = (p, keys) => keys.every(k => (p.planningTrainings??p.trainings).includes(k));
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
export function planBuilding(rows, snapshot, metaByType, prefs, {validateAdditionalTraining=()=>'', labelTraining=key=>key, resolveCourse=()=>null}={}) {
    const {persons, crew, vehicles, bindings} = snapshot;
    const people = persons.map(p => ({...p,id:String(p.id)}));
    if (new Set(people.map(p=>p.id)).size !== people.length || people.some(p=>
        !Array.isArray(p.trainings) || typeof p.bound !== 'string' || typeof p.available !== 'boolean')) throw Error('Personaldaten unvollständig');
    const courseKeys = new Map(), station = rows[0]?.station;
    const projected = new Map(people.map(p=>{
        let pendingTraining=null;
        if(prefs.includeTraining===true && p.course && !p.available) {
            if(!courseKeys.has(p.course))courseKeys.set(p.course,resolveCourse(station,p.course));
            pendingTraining=courseKeys.get(p.course)??null;
        }
        // Unbekannte laufende Lehrgänge nicht zu erratener Qualifikation machen.
        const planningTrainings=unique([...p.trainings,...(pendingTraining?[pendingTraining]:[])]);
        return [p.id,{...p,pendingTraining,planningTrainings}];
    }));
    const byAvailability=(a,b)=>Number(!a.available)-Number(!b.available);
    const free = [...projected.values()].filter(p => !p.bound && (p.available ||
        (prefs.includeTraining===true && p.course && p.pendingTraining) ||
        (prefs.includeDeployed===true && p.deployed===true)))
        .sort((a,b)=>byAvailability(a,b)||a.planningTrainings.length-b.planningTrainings.length||byId(a,b));
    const available = new Map(free.map(p=>[p.id,p]));
    const scarcityByKeys = new Map();
    const countQualified = keys => {
        const key=JSON.stringify([...keys].sort());
        if(!scarcityByKeys.has(key)) scarcityByKeys.set(key,free.filter(p=>qualifies(p,keys)).length);
        return scarcityByKeys.get(key);
    };
    const anyOrder = prefs.policy==='any' ? [...free].sort((a,b)=>byAvailability(a,b)||byId(a,b)) : free;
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
        const current = crew.get(id)?.map(p=>projected.get(String(p.id)));
        const out = {id, name:r.v.name, type:r.v.type, station:r.station?.name, current:current?.length ?? null,
            target:r.target, assignments:[], status:'blocked', reason:''};
        results.push(out);
        try {
            if (!raw.has(id)) throw Error('Fahrzeug fehlt im aktuellen Bestand');
            const meta = metaByType[r.v.typeId];
            const attached = trailers.get(id) ?? [];
            const typeId=String(r.v.typeId);
            const key='disaster_response_technology';
            // Documented pairs: GW TeSi (171) + Anh TeSi (174), LKW Technik
            // (172) + NEA50 (175). All crew seats are qualified, and the
            // trailer minimum refers to those same seats. Other ambiguous
            // combinations keep the original overlapping-quota guard.
            const expectedTrailer=({'171':'174','172':'175'})[typeId];
            const knownPair=!!expectedTrailer && (attached.length===0 ||
                (attached.length===1 && String(attached[0].vehicle_type)===expectedTrailer));
            const official=trainingRules([meta,...attached.map(v=>metaByType[v.vehicle_type])],knownPair?key:null,labelTraining);
            // Retain the existing MTW TeSi full-crew policy; also enforce it
            // for the two tractors when metadata reports only a minimum.
            if (tesiFullCrew(typeId)) {
                const known=official.find(rule=>rule.key===key);
                if (known) known.all=true;
                else official.push({key,all:true,min:0});
            }
            const extra=additionalTrainings(prefs.types[r.v.typeId]?.additionalTrainings);
            if(extra.length){
                const error=validateAdditionalTraining(r,extra);
                if(error)throw Error(error);
            }
            const rules=mergeAdditionalTrainings(official,extra);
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
                const ordered = current.map(p=>({...p,id:String(p.id),planningTrainings:p.trainings})).sort((a,b)=>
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
            const roleSlots = quotas.flatMap(x=>Array.from({length:x.min},(_,i)=>({
                keys:unique([...all,x.key]), customOnly:i>=(official.find(r=>r.key===x.key)?.min??0)
            })));
            // Bestehende Mehrfachqualifikationen bevorzugt für seltene Rollen verwenden.
            roleSlots.sort((a,b)=>Number(a.customOnly)-Number(b.customOnly)||countQualified(a.keys)-countQualified(b.keys));
            const existing = matchSlots(roleSlots,current.map(p=>({...p,id:String(p.id)})),(p,s)=>qualifies(p,s.keys));
            const required = roleSlots.filter(s=>!existing.has(s));
            if (required.length>remaining) throw Error('Bestehende Besatzung erfüllt Mindestquoten nicht – manuell prüfen (keine automatische Umbesetzung)');
            const task = {out,remaining,all,rules,required,missing:[], optional:remaining-required.length, future:current.filter(p=>p.pendingTraining&&!p.trainings.includes(p.pendingTraining)).length};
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
    slots.sort((a,b)=>Number(!!a.customOnly)-Number(!!b.customOnly)||priority(a.task)-priority(b.task)||scarcity.get(a)-scarcity.get(b)||b.keys.length-a.keys.length);
    const selected = matchSlots(slots,free,(p,s)=>qualifies(p,s.keys));
    const add = (t,p) => {
        t.out.assignments.push({id:p.id,trainings:[...p.trainings],...(p.pendingTraining?{pendingTraining:p.pendingTraining}:{})});
        if(p.pendingTraining&&!p.trainings.includes(p.pendingTraining))t.future++;
        available.delete(p.id);
    };
    for (const s of slots) {
        const p=selected.get(s);
        if (p) add(s.task,p); else s.task.missing.push(s.keys.map(labelTraining).join(' + '));
    }
    // Erst Pflichtqualifikationen aller ausgewählten Fahrzeuge, dann Restplätze.
    for (const t of tasks.sort((a,b)=>priority(a)-priority(b))) {
        if (!t.missing.length) for (let i=0;i<t.optional;i++) {
            const p = !t.rules.length && prefs.policy==='any'
                ? anyOrder.find(p=>available.has(p.id))
                : !t.rules.length && prefs.policy==='strict'
                    ? free.find(p=>available.has(p.id)&&p.planningTrainings.length===0)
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
        if(t.future)t.out.reason+=` · ${t.future} im laufenden Lehrgang (zukünftige Qualifikation)`;
    }
    return results;
}
