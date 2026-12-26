import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, createDataStore } from '../src/core/datastore.js';
import { effectiveBuildingType } from '../src/core/building-data.js';

function fixture() {
    const extension = {type_id: 9, caption: 'Testausbau', available: true, enabled: true};
    const buildings = [
        {id: 1, caption: 'Leitstelle', building_type: 7, enabled: true, generate_own_missions: false},
        {id: 2, caption: 'Feuerwache', building_type: 0, level: 2, leitstelle_building_id: 1,
            enabled: true, personal_count: 20, personal_count_target: 30, hiring_automatic: false, hiring_phase: 0,
            extensions: [extension, {...extension}]},
        {id: 3, caption: 'Kleinwache', building_type: 0, small_building: true, level: 1,
            leitstelle_building_id: 1, extensions: [{...extension, available: false, enabled: true}]}
    ];
    const vehicles = [
        {id: 10, building_id: 2, vehicle_type: 4, fms_real: 2, fms: 6, tractive_random: false},
        {id: 11, building_id: 2, vehicle_type: 110, fms: 6, tractive_vehicle_id: 10, tractive_random: false},
        {id: 12, building_id: 3, vehicle_type: 4, state: 2},
        {id: 13, building_id: 999, vehicle_type: 999}
    ];
    const bmeta = {0: {caption: 'Feuerwache', maxLevel: 20, extensions: [{caption: 'Testausbau'}]},
        18: {caption: 'Feuerwache (Kleinwache)', maxLevel: 5}, 7: {caption: 'Leitstelle'}};
    const vmeta = {4: {caption: 'Zugfahrzeug'}, 110: {caption: 'Anhänger'}};
    return compile(buildings, vehicles, bmeta, vmeta);
}
function storeFixture() { const store = createDataStore(); store.replace(fixture()); return store; }

test('DataStore: Bestandsaufbereitung, Kleinwachen, Leitstellen und Erweiterungszähler', () => {
    const d = fixture();
    assert.equal(d.buildings, 3); assert.equal(d.vehicles, 4); assert.equal(d.missing, 1);
    assert.deepEqual(d.groups.building, {Leitstellen: 1, Feuerwehr: 2});
    assert.deepEqual(d.groups.vehicle, {Feuerwehr: 3, Weitere: 1});
    const f = d.familyByKey.get('fire');
    assert.deepEqual(f.normal, {count: 1, vehicles: 2, personal: 20, active: 1, bought: 1});
    assert.deepEqual(f.small, {count: 1, vehicles: 1, personal: 0, active: 0, bought: 1});
    assert.equal(d.byBuilding.get('3').maxLevel, 5);
    assert.equal(effectiveBuildingType({typeId:'6',small:true}), '19');
    assert.equal(d.centerById.get('1').vehicles, 3);
    assert.equal(d.extensionsByBuilding.get('2')[0].metaIndex, 0);
    assert.equal(d.vehicleById.get('10').status, 2);
    assert.equal(d.vehicleById.get('13').status, null);
});

test('DataStore: Suchindizes verweisen auf identische Datensätze', () => {
    const d = fixture();
    assert.strictEqual(d.stations[1], d.byBuilding.get('2'));
    assert.strictEqual(d.families.find(f=>f.key==='fire'), d.familyByKey.get('fire'));
    assert.strictEqual(d.centers.find(c=>c.id==='1'), d.centerById.get('1'));
    assert.strictEqual(d.compactVehicles[0], d.vehicleById.get('10'));
    assert.strictEqual(d.vehicleByType.get('4')[0], d.vehiclesByBuilding.get('2')[0]);
    assert.strictEqual(d.vehicleById.get('13'), d.vehiclesByBuilding.get('999')[0]);
    assert.strictEqual(d.extensions[0].sites[0], d.extensionsByBuilding.get('2')[0]);
});

test('DataStore: Erweiterungsänderungen aktualisieren Wache und Familie ohne Doppelzählung', () => {
    const s = storeFixture(), d = s.data, site = d.extensionsByBuilding.get('2')[0];
    s.updateExtension({...site}, {available:true,enabled:false});
    assert.equal(site.enabled, false); assert.equal(d.byBuilding.get('2').extActive, 0);
    assert.equal(d.familyByKey.get('fire').normal.active, 0);
    s.updateExtension({...site}, {available:true,enabled:false});
    assert.equal(d.familyByKey.get('fire').normal.active, 0);
    s.updateExtension({...site}, {available:true,enabled:true});
    assert.equal(d.byBuilding.get('2').extActive, 1);
    assert.equal(d.familyByKey.get('fire').normal.active, 1);
    assert.equal(d.familyByKey.get('fire').normal.bought, 1);
    assert.throws(()=>s.updateExtension({...site,caption:'Unbekannt'}, {available:true,enabled:false}), /nicht eindeutig/);
    d.extensionsByBuilding.get('2').push({...site});
    assert.throws(()=>s.updateExtension(site, {available:true,enabled:false}), /nicht eindeutig/);
    assert.equal(site.enabled,true);
});

test('DataStore: Gebäude- und Leitstellenstatus bleiben synchron', () => {
    const s = storeFixture();
    s.updateBuildingStatus(1,'enabled',false);
    s.updateBuildingStatus(1,'ownMissions',true);
    assert.equal(s.data.byBuilding.get('1').enabled,false);
    assert.equal(s.data.centerById.get('1').enabled,false);
    assert.equal(s.data.centerById.get('1').ownMissions,true);
    s.updateBuildingStatus(2,'enabled',false);
    assert.equal(s.data.byBuilding.get('2').enabled,false);
    assert.throws(()=>s.updateBuildingStatus(2,'id',99),/Unbekannter/);
    assert.throws(()=>s.updateBuildingStatus(99,'enabled',true),/nicht gefunden/);
});

test('DataStore: Fahrzeugstatus und Anhängerzuweisung in sämtlichen Indizes aktuell', () => {
    const s = storeFixture();
    s.updateVehicleStatus(10,6);
    assert.equal(s.data.vehicleByType.get('4')[0].status,6);
    assert.equal(s.data.vehiclesByBuilding.get('2')[0].status,6);
    s.updateTrailerAssignment(11,{tow:null,random:true});
    assert.deepEqual(s.data.compactVehicles[1].assignment,{tow:null,random:true});
    assert.deepEqual(s.data.vehicleByType.get('110')[0].assignment,{tow:null,random:true});
    assert.throws(()=>s.updateVehicleStatus(99,2),/nicht im Statistikmodell/);
});

test('DataStore: Personalwerte nur bei gültigen Serverfeldern aktualisieren', () => {
    const s = storeFixture(), station = s.data.byBuilding.get('2');
    s.updatePersonnel(2,{personal_count_target:'120',hiring_automatic:true,hiring_phase:'3'});
    assert.equal(station.personalTarget,120); assert.equal(station.hiringAutomatic,true); assert.equal(station.hiringPhase,3);
    s.updatePersonnel(2,{personal_count_target:'unbekannt',hiring_automatic:null,hiring_phase:1.5});
    assert.equal(station.personalTarget,120); assert.equal(station.hiringAutomatic,true); assert.equal(station.hiringPhase,3);
    s.updatePersonnel(2,{hiring_automatic:false,hiring_phase:0});
    assert.equal(station.hiringAutomatic,false); assert.equal(station.hiringPhase,0);
});

test('DataStore: vollständiger Datenaustausch ersetzt alte Indizes', () => {
    const s = createDataStore(); assert.equal(s.data,null);
    s.replace(fixture()); const old = s.data;
    const next = compile([],[],{},{}); s.replace(next);
    assert.strictEqual(s.data,next); assert.equal(s.data.vehicleById.size,0);
    assert.equal(s.data.byBuilding.size,0); assert.equal(s.data.extensionsByBuilding.size,0);
    assert.equal(old.vehicleById.size,4);
});

test('Personalbestand gesammelt aktualisieren: Datenidentität, Familien und atomare Validierung',()=>{
    const store=storeFixture(), data=store.data, st=data.byBuilding.get('2'), rev=store.revision;
    const buildings=[{id:1,building_type:7},{id:2,building_type:0,personal_count:21},
        {id:3,building_type:0,personal_count:1}];
    assert.throws(()=>store.refreshPersonnelCounts([...buildings.slice(0,2),{...buildings[2],personal_count:-1}]),/Personalbestand/);
    assert.equal(st.personal,20);assert.equal(store.revision,rev);
    assert.equal(store.refreshPersonnelCounts(buildings),2);
    assert.equal(store.data,data);assert.equal(data.byBuilding.get('2'),st);
    assert.equal(st.personal,21);assert.equal(data.familyByKey.get('fire').normal.personal,21);
    assert.equal(data.familyByKey.get('fire').small.personal,1);assert.equal(store.revision,rev+1);
    assert.equal(store.refreshPersonnelCounts(buildings),0);assert.equal(store.revision,rev+1);
});
