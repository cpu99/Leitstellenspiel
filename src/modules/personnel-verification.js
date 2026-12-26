// Nur lesend. Der Cache enthält keine Personennamen oder Personal-IDs.
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const normalized = s => String(s ?? '').trim();
const idValid = id => /^\d+$/.test(String(id));
export const VERIFICATION_TTL = 24 * 60 * 60 * 1000;
// Alte Wachen-Schätzungen nicht als neue Einzelprüfungen übernehmen.
const KEY = 'personnel_assignment_verification_v2';

export function verificationSignature(v, station) {
    return JSON.stringify([v.buildingId, v.typeId, v.name, v.assignedPersonnel,
        v.maxPersonnelOverride, station?.personal, station?.vehicles]);
}
export function verificationEntry(v, station, cache, now = Date.now()) {
    const e = cache?.[v.id];
    if (!station || !e || !validCount(e.at) || e.at > now || now - e.at >= VERIFICATION_TTL ||
        e.signature !== verificationSignature(v, station)) return null;
    return validCount(e.count) || (e.count === null && e.ambiguous === true) ? e : null;
}
// Eine vollständig geladene Wache liefert auch eindeutige Bindungen außerhalb
// des Filters. Nur diese Ergebnisse wiederverwenden; nie zusätzliche Einzelabrufe.
export function cacheBuildingBindings(cache, vehicles, station, bindings, selectedIds, now = Date.now()) {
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
export function loadVerificationCache() {
    const raw = GM_getValue(KEY, {}) || {};
    const cache = Object.create(null);
    for (const [id,e] of Object.entries(raw)) {
        if (idValid(id) && e && validCount(e.at) && Date.now() - e.at < VERIFICATION_TTL && e.at <= Date.now()) cache[id] = e;
    }
    return cache;
}
export function saveVerificationCache(cache) {
    GM_setValue(KEY, cache);
}

// Gleiche Namen sind nur dann auflösbar, wenn es insgesamt keine Bindung gibt.
// Die gesamte Fahrzeugliste ist notwendig, auch ignorierte Fahrzeuge zählen mit.
export function resolveBuildingBindings(vehicles, persons) {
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

export function parsePersonnelTable(doc, expectedCount, detailed = false) {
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
            const status = normalized(row.cells[4].textContent);
            person.available = status === 'Verfügbar';
            person.course = status.match(/^Im Unterricht\s*:\s*(.+)$/i)?.[1]?.trim() || null;
            person.deployed = /^Im Fahrzeug\s*:\s*\S/i.test(status);
        }
        return person;
    });
    if (new Set(persons.map(p=>p.id)).size !== persons.length) throw Error('Personal-ID doppelt');
    if (persons.length !== expectedCount) throw Object.assign(Error(`Personaltabelle: ${persons.length} statt ${expectedCount} Personen (Daten neu laden)`),{personnelCountMismatch:true});
    return persons;
}

// Die sichtbare #count_personal-Anzeige startet im Roh-HTML mit 0.
// Die fahrzeugspezifische Klasse .btn-assigned ist bereits im HTML enthalten.
// Gegen die zuvor geladene Personalliste prüfen, damit eine leere/andere Seite
// niemals als 0 zugewiesene Personen durchgeht.
export function parseVehicleAssignments(doc, persons, caption) {
    const table = doc.querySelector('#personal_table');
    if (!table || !Array.isArray(persons)) throw Error('Fahrzeug-Personaltabelle fehlt');
    if (doc.querySelector('.pagination a[rel="next"], .pagination li.next:not(.disabled) a, a[rel="next"]')) throw Error('Weitere Personalseiten vorhanden');
    const expected = new Map(persons.map(p => [String(p.id), normalized(p.bound)]));
    const rows = [...table.querySelectorAll('tbody tr')];
    if (expected.size !== persons.length) throw Error('Personal-ID doppelt');
    if (rows.length !== expected.size) throw Object.assign(Error(`Fahrzeug-Personaltabelle: ${rows.length} statt ${expected.size} Personen`),{personnelCountMismatch:true});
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
export async function resolveAmbiguousBindings(bindings, vehicles, persons, vehicleIds, readVehicle, shouldStop = () => false, forceIndividual = false) {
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
                bindings.set(id, {count:null, ambiguous:true, error:e.message, stopVerification:!!e.stopVerification, ...(e.personnelCountMismatch?{personnelCountMismatch:true}:{})});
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
export const verificationPause = () => new Promise(resolve => setTimeout(resolve, 450));
// Bestandsidentität und Kapazität prüfen, nicht den veränderlichen API-Personalzähler.
// Die aktuellen Bindungen werden anschließend aus den Personaltabellen ermittelt.
// Auch eigene bestätigte POSTs dürfen den nächsten Wachenabruf nicht blockieren.
export function assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta = {}) {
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
// Je Lauf nur bei einer Abweichung aktualisieren; auch anhaltende
// Tabellenfehler lösen höchstens alle fünf Minuten einen Gesamt-Abruf aus.
export function createPersonnelCountRefresh(refresh, {now=()=>Date.now(), cooldown=5*60*1000}={}) {
    let last = -Infinity;
    return async (shouldStop=()=>false) => {
        if (!refresh || shouldStop() || now()-last<cooldown) return false;
        last=now();
        try { await refresh(shouldStop); }
        catch(e) { throw Object.assign(Error(`Personalbestand nicht aktualisierbar: ${e.message}`),{stopVerification:true}); }
        finally { last=now(); }
        return !shouldStop();
    };
}

export async function parseWithPersonnelRefresh(doc, station, detailed, refresh, shouldStop=()=>false, reread) {
    try { return parsePersonnelTable(doc,station.personal,detailed); }
    catch(e) {
        if (!e.personnelCountMismatch || !refresh || !await refresh(shouldStop)) throw e;
        // Die bereits geladene Tabelle weiterverwenden, wenn sie mit dem
        // neuen API-Bestand übereinstimmt; sonst genau einmal frisch lesen.
        try { return parsePersonnelTable(doc,station.personal,detailed); }
        catch(retry) {
            if (!retry.personnelCountMismatch || !reread || shouldStop()) throw retry;
            return parsePersonnelTable(await reread(),station.personal,detailed);
        }
    }
}

export async function verifyBuilding(station, loadedVehicles, {vehicleIds = [], shouldStop = () => false, detailed = false, vehicleMeta = {}, forceIndividual = false, refreshPersonnelCounts, retryVehicleCount = true} = {}) {
    if (!idValid(station.id)) throw Error('Ungültige Wachen-ID');
    const id = station.id;
    const list = await get(`/api/v2/buildings/${id}/vehicles`, true);
    if (!Array.isArray(list.result) || list.paging?.next_page) throw Error('Fahrzeugliste nicht vollständig auf einer Seite');
    const fresh = list.result;
    assertSameVehicleInventory(station, loadedVehicles, fresh, vehicleMeta);
    await verificationPause();
    const html = await get(`/buildings/${id}/personals`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const persons = await parseWithPersonnelRefresh(doc,station,detailed,refreshPersonnelCounts,shouldStop,async()=>{
        await verificationPause();
        return new DOMParser().parseFromString(await get(`/buildings/${id}/personals`),'text/html');
    });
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
    if (retryVehicleCount && ![...bindings.values()].some(e=>e.stopVerification) &&
        [...bindings.values()].some(e=>e.personnelCountMismatch) && refreshPersonnelCounts &&
        await refreshPersonnelCounts(shouldStop)) {
        return verifyBuilding(station,loadedVehicles,{vehicleIds,shouldStop,detailed,vehicleMeta,forceIndividual,refreshPersonnelCounts,retryVehicleCount:false});
    }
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

// Bei einem Personalzuwachs zwischen Planung und Live-Fahrzeugseite die
// Personen-IDs neu einlesen. Nur reinen Zuwachs akzeptieren; bestehende
// Qualifikationen und Status müssen unverändert sein. Alte Bindungen können
// sich durch bestätigte eigene POSTs geändert haben; Crew-IDs werden separat
// durch die Fahrzeugseite verifiziert.
export function assertRecruitmentOnly(previous, fresh) {
    const byId=new Map(fresh.map(p=>[String(p.id),p]));
    const oldIds=new Set(previous.map(p=>String(p.id)));
    const sameTraining=(a,b)=>JSON.stringify([...a.trainings].sort())===JSON.stringify([...b.trainings].sort());
    if (fresh.length<=previous.length || byId.size!==fresh.length || oldIds.size!==previous.length ||
        previous.some(p=>{
            const n=byId.get(String(p.id));
            return !n || !sameTraining(p,n) || p.available!==n.available || p.course!==n.course || p.deployed!==n.deployed;
        }) || fresh.some(p=>!oldIds.has(String(p.id))&&p.bound))
        throw Error('Personalbestand nicht ausschließlich durch Werbung gewachsen – Wache erneut prüfen');
    return fresh;
}
export async function readRecruitmentSnapshot(station, previous) {
    await verificationPause();
    const html=await get(`/buildings/${station.id}/personals`);
    return assertRecruitmentOnly(previous,parsePersonnelTable(new DOMParser().parseFromString(html,'text/html'),station.personal,true));
}
