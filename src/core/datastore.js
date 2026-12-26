import { FAMILIES, orgFor } from './config.js';
import { inc } from './utils.js';
import { effectiveBuildingType } from './building-data.js';
import { trailerAssignment } from './vehicle-data.js';

function addToIndex(index, key, value) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(value);
}

export function compile(
buildings,
 vehicles,
 bmeta,
 vmeta
) {
    const stations = [];
    const byBuilding = new Map();
    const families = new Map();
    const centers = new Map();
    const extensions = new Map();
    const vehicleByType = new Map();
    const vehicleById = new Map();
    const vehiclesByBuilding = new Map();
    const extensionsByBuilding = new Map();
    // Raw inventory for purchase planning, including known-empty arrays.
    // Do not infer empty inventory from the statistics index (which deduplicates).
    const rawExtensionsByBuilding = new Map();

    const groups = {
        building: {},
        vehicle: {}
    };

    let missing = 0;

    const metaExt = type =>
    bmeta[type]?.extensions;

    // Gebäude
    for (const b of buildings) {
        const typeId = String(b.building_type);

        const type =
              bmeta[typeId]?.caption ||
              `Gebäudetyp ${typeId}`;

        const f = FAMILIES[typeId];
        const org = orgFor(typeId);

        const familyKey =
              f?.[0] || `type:${typeId}`;

        const familyName =
              f?.[1] || type;

        const small = Boolean(
            b.small_building === true ||
            f?.[3]
        );

        // Gebäudetyp für die Ausbaustufen ermitteln.
        // Kleinwachen besitzen eigene maximale Ausbaustufen.

        const levelType = effectiveBuildingType({typeId, small});

        const rawLevel = b.level;

        const rawMaxLevel =
              bmeta[levelType]?.maxLevel;

        const level =
              rawLevel != null &&
              Number.isInteger(Number(rawLevel)) &&
              Number(rawLevel) >= 0
        ? Number(rawLevel)
        : null;

        const maxLevel =
              rawMaxLevel != null &&
              Number.isInteger(Number(rawMaxLevel)) &&
              Number(rawMaxLevel) >= 0
        ? Number(rawMaxLevel)
        : null;

        const center = String(
            b.leitstelle_building_id ?? 'ohne'
        );

        const st = {
            id: String(b.id),
            name: String(
                b.caption || `Gebäude ${b.id}`
   ),
            type,
            typeId,
            org,
            familyKey,
            familyName,
            small,
            center,

            enabled: typeof b.enabled === 'boolean' ? b.enabled : null,
            ownMissions: typeof b.generate_own_missions === 'boolean' ? b.generate_own_missions : null,

            // Ausbaustufe
            level,
            maxLevel,

            vehicles: 0,

            // Personal und Personalwerbung
            personal: Number(b.personal_count) || 0,

            personalTarget:
            b.personal_count_target == null
            ? null
            : Number(b.personal_count_target),

            hiringAutomatic:
            typeof b.hiring_automatic === 'boolean'
            ? b.hiring_automatic
            : null,

            hiringPhase:
            b.hiring_phase == null
            ? null
            : Number(b.hiring_phase),

            extBought: 0,
            extActive: 0,
            byType: {}
        };

        stations.push(st);
        byBuilding.set(st.id, st);
        // Keep a private mutable copy; store updates must not mutate input API records.
        if (Array.isArray(b.extensions)) rawExtensionsByBuilding.set(st.id,b.extensions.map(e=>e && typeof e==='object'?{...e}:e));

        inc(groups.building, org);

        // Gebäudefamilien
        if (!families.has(familyKey)) {
            families.set(familyKey, {
                key: familyKey,
                name: familyName,
                org,
                count: 0,

                normal: {
                    count: 0,
                    vehicles: 0,
                    personal: 0,
                    active: 0,
                    bought: 0
                },

                small: {
                    count: 0,
                    vehicles: 0,
                    personal: 0,
                    active: 0,
                    bought: 0
                }
            });
        }

        const fam = families.get(familyKey);
        fam.count++;

        const part =
              fam[small ? 'small' : 'normal'];

        part.count++;
        part.personal += st.personal;

        // Leitstellen
        if (!centers.has(center)) {
            centers.set(center, {
                id: center,
                buildings: 0,
                vehicles: 0,
                byBuilding: {},
                byVehicle: {}
            });
        }

        const c = centers.get(center);
        c.buildings++;
        inc(c.byBuilding, type);

        // Erweiterungen
        const seen = new Set();

        for (
            const x of Array.isArray(b.extensions)
            ? b.extensions
            : []
        ) {
            if (!x || typeof x !== 'object') {
                continue;
            }

            const caption = String(
                x.caption ||
                `Erweiterung ${x.type_id ?? '?'}`
   );

            const typeKey =
                  String(x.type_id ?? '?');

            const key =
                  `${familyKey}::${typeId}::${typeKey}`;

            if (seen.has(key)) continue;
            seen.add(key);

            // Der Index der Schreibroute ist nicht
            // zwingend mit type_id identisch.
            const definitions = metaExt(typeId);
            let index = null;

            if (Array.isArray(definitions)) {
                const matches = definitions
                .map((m, i) => ({ m, i }))
                .filter(({ m }) =>
                        m && String(m.caption) === caption
                       );

                if (matches.length === 1) {
                    index = matches[0].i;
                }
            }

            if (!extensions.has(key)) {
                extensions.set(key, {
                    key,
                    caption,
                    org,
                    familyKey,
                    familyName,
                    typeId,
                    typeKey,
                    sites: []
                });
            }

            const ex = extensions.get(key);

            const site = {
                buildingId: st.id,
                center,
                available: x.available === true,
                enabled: x.enabled === true,
                metaIndex: index,
                caption,
                typeKey
            };

            ex.sites.push(site);
            addToIndex(extensionsByBuilding, st.id, site);

            st.extBought++;
            part.bought++;

            if (site.available && site.enabled) {
                st.extActive++;
                part.active++;
            }
        }
    }

    // Fahrzeuge
    const compactVehicles = [];

    for (const v of vehicles) {
        const typeId = String(v.vehicle_type);

        const type =
              vmeta[typeId]?.caption ||
              `Fahrzeugtyp ${typeId}`;

        const buildingId =
              String(v.building_id ?? '');

        const st = byBuilding.get(buildingId);

        const cv = {
            id: String(v.id),
            name: String(
                v.caption || `${type} #${v.id}`
   ),
            type,
            typeId,
            buildingId,
            assignment: trailerAssignment(v),
            // Fehlende oder ungültige Zähler niemals als 0 interpretieren.
            assignedPersonnel: Number.isSafeInteger(v.assigned_personnel_count) &&
                v.assigned_personnel_count >= 0 ? v.assigned_personnel_count : null,
            maxPersonnelOverride: v.max_personnel_override == null ? null :
                Number.isSafeInteger(v.max_personnel_override) ? v.max_personnel_override : -1,
            status:
            v.fms_real ??
            v.fms ??
            v.state ??
            null
        };

        compactVehicles.push(cv);
        vehicleById.set(cv.id, cv);
        addToIndex(vehiclesByBuilding, buildingId, cv);

        if (!vehicleByType.has(typeId)) {
            vehicleByType.set(typeId, []);
        }

        vehicleByType.get(typeId).push(cv);

        inc(
            groups.vehicle,
            st?.org || 'Weitere'
        );

        if (st) {
            st.vehicles++;
            inc(st.byType, type);

            families
                .get(st.familyKey)[
                st.small ? 'small' : 'normal'
            ].vehicles++;

            const c = centers.get(st.center);
            c.vehicles++;
            inc(c.byVehicle, type);

        } else {
            missing++;
        }
    }

    const centerRows = [...centers.values()].map(c => ({
            ...c,
            enabled: byBuilding.get(c.id)?.enabled ?? null,
            ownMissions: byBuilding.get(c.id)?.ownMissions ?? null,
            name: c.id === 'ohne'
            ? 'Ohne Leitstellenzuordnung'
            : byBuilding.get(c.id)?.name ||
            `Leitstelle ${c.id}`
 }));
    return {
        stations,
        byBuilding,
        families: [...families.values()],
        familyByKey: families,
        centers: centerRows,
        centerById: new Map(centerRows.map(c => [c.id, c])),
        vehiclesByBuilding,
        extensionsByBuilding,
        rawExtensionsByBuilding,
        extensions: [...extensions.values()],
        vehicleByType,
        vehicleById,
        buildingMeta: bmeta,
        vehicleMeta: vmeta,
        compactVehicles,
        groups,
        buildings: buildings.length,
        vehicles: vehicles.length,
        missing,
        loadedAt: new Date(),
        warnings: []
    };
}

function updateLocalExtension(data, s, current) {
    const newAvailable = current.available === true;
    const newEnabled = current.enabled === true;

    // Originaldatensatz im Statistikmodell suchen.
    // Nicht nur die Kopie aus actionPlan() ändern!
    const matches = (data.extensionsByBuilding.get(String(s.buildingId)) || [])
        .filter(site => String(site.typeKey) === String(s.typeKey) &&
                        String(site.caption) === String(s.caption));

    if (matches.length !== 1) {
        throw new Error(
            'Lokale Erweiterung nicht eindeutig gefunden. ' +
            'Bitte Daten neu laden.'
        );
    }

    const original = matches[0];

    const oldActive =
          original.available === true &&
          original.enabled === true;

    const newActive = newAvailable && newEnabled;

    const difference =
          Number(newActive) - Number(oldActive);

    // Tatsächlich gespeicherte Erweiterung aktualisieren
    original.available = newAvailable;
    original.enabled = newEnabled;

    // Gebäude-Statistik aktualisieren
    const station = data.byBuilding.get(
        String(s.buildingId)
    );

    if (station && difference !== 0) {
        station.extActive += difference;

        // Statistik der Gebäudefamilie aktualisieren
        const family = data.familyByKey.get(station.familyKey);

        if (family) {
            const section = family[
                station.small ? 'small' : 'normal'
            ];

            section.active += difference;
        }
    }

    console.log(
        '[LSS Statistik] Erweiterung aktualisiert:',
        s.caption,
        'Gebäude:',
        s.buildingId,
        'Aktiv:',
        newActive
    );
}

// Zentraler Datenbestand. Alle Indizes referenzieren dieselben Datensätze.
// Serverkontrolle und Rendering bleiben Aufgabe der aufrufenden Funktionen.
export function createDataStore() {
    let data = null;
    let revision = 0;
    function building(id) {
        const result = data?.byBuilding.get(String(id));
        if (!result) throw Error('Wache nicht gefunden');
        return result;
    }
    function vehicle(id) {
        const result = data?.vehicleById.get(String(id));
        if (!result) throw Error('Fahrzeug nicht im Statistikmodell');
        return result;
    }
    return {
        get data() { return data; },
        get revision() { return revision; },
        replace(snapshot) { data = snapshot; revision++; },
        updateExtension(site, confirmed) {
            updateLocalExtension(data, site, confirmed);
            const raw=data.rawExtensionsByBuilding.get(String(site.buildingId))?.find(e=>String(e.type_id)===String(site.typeKey)&&e.caption===site.caption);
            if(raw){raw.available=confirmed.available===true;raw.enabled=confirmed.enabled===true;}
            revision++;
        },
        // Nur den serverseitig bestätigten neuen Erweiterungseintrag übernehmen.
        addPurchasedExtension(id, fresh, after) {
            const st=building(id), buildingId=st.id;
            const keyId=e=>String(e?.type_id??'');
            const typeKey=keyId(fresh),caption=String(fresh?.caption??'');
            const rawBefore=data.rawExtensionsByBuilding.get(buildingId);
            const sites=data.extensionsByBuilding.get(buildingId)??[];
            const family=data.familyByKey.get(st.familyKey);
            const part=family?.[st.small?'small':'normal'];
            if(!Array.isArray(rawBefore)||!Array.isArray(after)||!part||!/^\d+$/.test(typeKey)||!caption||
                after.length!==rawBefore.length+1||sites.length!==rawBefore.length||
                new Set(after.map(keyId)).size!==after.length||rawBefore.some(e=>keyId(e)===typeKey)||
                !after.some(e=>keyId(e)===typeKey&&e.caption===caption)||
                rawBefore.some(e=>!after.some(x=>keyId(x)===keyId(e)&&x.caption===e.caption))||
                sites.some(e=>!rawBefore.some(x=>keyId(x)===e.typeKey&&x.caption===e.caption)))
                throw Error('Bestätigte Erweiterung nicht eindeutig in Statistik übernehmbar');
            const current=after.find(e=>keyId(e)===typeKey);
            const key=st.familyKey+'::'+st.typeId+'::'+typeKey;
            let ex=data.extensions.find(e=>e.key===key);
            if(ex&&(ex.caption!==caption||ex.sites.some(e=>e.buildingId===buildingId)))
                throw Error('Erweiterungsindex widersprüchlich');
            // Dieselbe Zuordnung wie bei der Kompilierung; mehrdeutige Einträge
            // bleiben für Aktivieren/Deaktivieren gesperrt.
            const defs=data.buildingMeta[st.typeId]?.extensions;
            const matches=Array.isArray(defs)?defs.map((m,i)=>({m,i})).filter(({m})=>m&&String(m.caption)===caption):[];
            const site={buildingId,center:st.center,available:current.available===true,
                enabled:current.enabled===true,metaIndex:matches.length===1?matches[0].i:null,caption,typeKey};
            for(const previous of sites){
                const live=after.find(e=>keyId(e)===previous.typeKey);
                if(previous.available!==(live.available===true)||previous.enabled!==(live.enabled===true))
                    updateLocalExtension(data,previous,live);
            }
            if(!ex){
                ex={key,caption,org:st.org,familyKey:st.familyKey,familyName:st.familyName,
                    typeId:st.typeId,typeKey,sites:[]};
                data.extensions.push(ex);
            }
            ex.sites.push(site);
            addToIndex(data.extensionsByBuilding,buildingId,site);
            st.extBought++;part.bought++;
            if(site.available&&site.enabled){st.extActive++;part.active++;}
            data.rawExtensionsByBuilding.set(buildingId,after.map(e=>({...e})));
            revision++;
        },
        // Eine neue, eindeutig bestätigte Fahrzeug-ID in sämtliche Statistikindizes aufnehmen.
        addPurchasedVehicle(raw) {
            const id=String(raw?.id), typeId=String(raw?.vehicle_type), buildingId=String(raw?.building_id);
            if (!/^[1-9]\d*$/.test(id)||!/^\d+$/.test(typeId)||data.vehicleById.has(id)) throw Error('Neue Fahrzeug-ID nicht eindeutig');
            const st=building(buildingId), family=data.familyByKey.get(st.familyKey), center=data.centerById.get(st.center);
            if(!family||!center||!data.vehicleMeta[typeId])throw Error('Statistikindizes nicht eindeutig');
            const type=data.vehicleMeta[typeId].caption;
            const cv={id,typeId,type,buildingId,name:String(raw.caption||type+' #'+id),
                assignment:trailerAssignment(raw),
                assignedPersonnel:Number.isSafeInteger(raw.assigned_personnel_count)&&raw.assigned_personnel_count>=0?raw.assigned_personnel_count:null,
                maxPersonnelOverride:raw.max_personnel_override==null?null:Number.isSafeInteger(raw.max_personnel_override)?raw.max_personnel_override:-1,
                status:raw.fms_real??raw.fms??raw.state??null};
            data.compactVehicles.push(cv);data.vehicleById.set(id,cv);
            addToIndex(data.vehiclesByBuilding,buildingId,cv);addToIndex(data.vehicleByType,typeId,cv);
            inc(data.groups.vehicle,st.org);st.vehicles++;inc(st.byType,type);
            family[st.small?'small':'normal'].vehicles++;center.vehicles++;inc(center.byVehicle,type);
            data.vehicles++;revision++;
        },
        updateBuildingLevel(id, level) {
            const st = building(id);
            if (!Number.isSafeInteger(level) || level < 0 || !Number.isSafeInteger(st.maxLevel) || level > st.maxLevel) throw Error('Ungültige bestätigte Ausbaustufe');
            st.level = level;
            revision++;
        },
        updateBuildingStatus(id, prop, value) {
            if (!['enabled', 'ownMissions'].includes(prop)) throw Error('Unbekannter Gebäudestatus');
            building(id)[prop] = value;
            const center = data.centerById.get(String(id));
            if (center) center[prop] = value;
            revision++;
        },
        updateVehicleStatus(id, value) {
            vehicle(id).status = value;
            revision++;
        },
        updateTrailerAssignment(id, assignment) {
            vehicle(id).assignment = assignment;
            revision++;
        },
        // Aktualisiert den vollständigen Personalbestand atomar, ohne das
        // Datenobjekt (und damit einen laufenden Zuweisungsplan) auszutauschen.
        refreshPersonnelCounts(buildings) {
            if (!Array.isArray(buildings) || !data) throw Error('Gebäudeliste fehlt');
            const records = new Map();
            for (const b of buildings) {
                const id = String(b?.id ?? '');
                if (!/^[1-9]\d*$/.test(id) || records.has(id)) throw Error('Gebäudeliste nicht eindeutig');
                records.set(id,b);
            }
            const updates = [];
            for (const st of data.stations) {
                const b = records.get(st.id);
                if (!b || String(b.building_type) !== st.typeId) throw Error('Gebäudebestand hat sich geändert (Daten neu laden)');
                // Nicht-personalführende Gebäude können dieses Feld auslassen.
                if (b.personal_count == null && !st.personal) continue;
                const count = b.personal_count;
                if (!Number.isSafeInteger(count) || count < 0) throw Error('Personalbestand nicht eindeutig');
                const part = data.familyByKey.get(st.familyKey)?.[st.small?'small':'normal'];
                if (!part) throw Error('Gebäudeindex nicht eindeutig');
                if (count !== st.personal) updates.push({st,part,count});
            }
            for (const {st,part,count} of updates) {
                part.personal += count-st.personal;
                st.personal = count;
            }
            if (updates.length) revision++;
            return updates.length;
        },
        updatePersonnel(id, confirmed) {
            const local = building(id);
            if (
                confirmed.personal_count_target != null &&
                Number.isFinite(
                    Number(confirmed.personal_count_target)
                )
            ) {
                local.personalTarget =
                    Number(confirmed.personal_count_target);
            }

            if (
                typeof confirmed.hiring_automatic === 'boolean'
            ) {
                local.hiringAutomatic =
                    confirmed.hiring_automatic;
            }

            if (
                confirmed.hiring_phase != null &&
                Number.isInteger(
                    Number(confirmed.hiring_phase)
                )
            ) {
                local.hiringPhase =
                    Number(confirmed.hiring_phase);
            }
            revision++;
        }
    };
}
