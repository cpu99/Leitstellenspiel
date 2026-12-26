// Nur explizit bestätigte Pläne ausführen. Keine automatischen Wiederholungen
// von POSTs: ein Netzwerkfehler kann trotz erfolgreicher Änderung auftreten.
import { verificationPause, parseVehicleAssignments } from './personnel-verification.js';

const validId = id => /^\d+$/.test(String(id));
const sameSet = (a,b) => a.size===b.size && [...a].every(x=>b.has(x));
const key = p => JSON.stringify([String(p.id), [...p.trainings].sort(), p.pendingTraining??null]);
export const planActionCount = r => r.assignments.length + (r.removals?.length ?? 0);
export const executable = (r, allowPartial = false) => (r.status === 'complete' || (allowPartial === true && r.status === 'shortage')) && planActionCount(r) > 0;
export function sameApprovedPlan(approved, fresh, allowPartial = false) {
    return !!fresh && executable(approved,allowPartial) && executable(fresh,allowPartial) && approved.status===fresh.status &&
        String(approved.id)===String(fresh.id) && approved.current===fresh.current && approved.target===fresh.target &&
        sameSet(new Set(approved.assignments.map(key)),new Set(fresh.assignments.map(key))) &&
        approved.assignments.length===fresh.assignments.length &&
        sameSet(new Set((approved.removals??[]).map(key)),new Set((fresh.removals??[]).map(key))) &&
        (approved.removals?.length??0)===(fresh.removals?.length??0);
}

// Bei direkter Ausführung gilt die Freigabe für die gewählten Fahrzeuge,
// nicht für einen vorab erstellten Gesamtplan. Jede Wache wird frisch geplant.
export function directBuildingTargets(plans, prefs, reservedPeople) {
    if(prefs.skipBlocked===false && plans.some(p=>p.status==='blocked')) throw Object.assign(Error('Blockiertes Fahrzeug – Aktion gestoppt'),{stopVerification:true});
    const targets=plans.filter(p=>executable(p,prefs.allowPartial));
    const ids=targets.flatMap(p=>[...p.assignments,...(p.removals??[])].map(person=>String(person.id)));
    if(new Set(ids).size!==ids.length || ids.some(id=>!validId(id)||reservedPeople.has(id)))
        throw Object.assign(Error('Doppelte oder ungültige Personal-ID im wachenweisen Plan – Aktion gestoppt'),{stopVerification:true});
    for(const id of ids) reservedPeople.add(id);
    return new Set(targets.map(p=>String(p.id)));
}

// URLs stammen aus der aktuellen Spielseite, nicht aus frei erzeugten Links.
export function assignmentPath(href, origin, vehicleId, personId) {
    if (!href || !validId(vehicleId) || !validId(personId)) throw Error('Zuweisungslink fehlt oder ID ungültig');
    const u = new URL(href, origin);
    if (u.origin!==origin || u.username || u.password || u.search || u.hash ||
        u.pathname!==`/vehicles/${vehicleId}/zuweisungDo/${personId}`) throw Error('Unerwarteter Zuweisungslink');
    return u.pathname;
}

export function inspectAssignmentPage(doc, vehicleId, persons, caption, origin) {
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
export function executionFailureScope(error, skipBlocked = true) {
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
export function vehicleExecutionIO(vehicleId, persons, caption, csrf, shouldAbort=()=>false, onPersonnelMismatch) {
    if (!validId(vehicleId) || !csrf) throw Error('Fahrzeug-ID oder CSRF-Token fehlt');
    return {
        read: async()=>{
            const html=await request(`/vehicles/${vehicleId}/zuweisung`);
            const doc=new DOMParser().parseFromString(html,'text/html');
            // A login page or other unexpected document must not be interpreted as a vehicle error.
            if(!doc.querySelector('#personal_table')) throw scopedError('Fahrzeug-Personaltabelle fehlt – Seite/Anmeldung prüfen','all');
            try { return inspectAssignmentPage(doc,vehicleId,persons,caption,location.origin); }
            catch(e) {
                if(e.personnelCountMismatch && onPersonnelMismatch) {
                    try {
                        const updated=await onPersonnelMismatch(persons);
                        if(updated){persons=updated;return inspectAssignmentPage(doc,vehicleId,persons,caption,location.origin);}
                    } catch(retry) {
                        throw scopedError(retry.message,retry.stopVerification?'all':'building');
                    }
                }
                throw scopedError(e.message,'vehicle');
            }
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
export async function executeVehiclePlan(plan, currentCrew, io, {shouldStop=()=>false,shouldAbort=()=>false,onConfirmed=()=>{},onUncertain=()=>{},allowPartial=false}={}) {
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
