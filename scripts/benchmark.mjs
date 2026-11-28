// Reproduzierbarer Vergleich der Berechnungen ohne DOM und Netzwerk.
import { performance } from 'node:perf_hooks';
import { compile, createDataStore } from '../src/core/datastore.js';
import { createStatisticsCache, vehicleRows, chartData } from '../src/modules/statistics.js';
import { createTrailerManager, trailerAnalysis } from '../src/modules/trailers.js';

const buildings = [], vehicles = [];
for (let i = 1; i <= 2500; i++) {
    buildings.push({ id: i, building_type: 0, caption: `Wache ${i}` });
    for (let j = 0; j < 20; j++) {
        vehicles.push({ id: i * 20 + j, building_id: i, vehicle_type: j < 15 ? 1 : 2,
            fms_real: j % 3 === 0 ? 6 : 2, tractive_random: false, caption: `Fahrzeug ${j}` });
    }
}
const store = createDataStore();
store.replace(compile(buildings, vehicles, { 0: { caption: 'Feuerwache' } }, {
    1: { caption: 'Zugfahrzeug', isTrailer: false },
    2: { caption: 'Anhänger', isTrailer: true, tractiveVehicles: [1] }
}));
const d = store.data;
const prefs = { 'Feuerwehr:2': 'any' };
const loops = 10;
const c = createStatisticsCache(store);
const m = createTrailerManager({ state: { data: d }, trailerUI: { prefs }, dataStore: store });
function time(fn) {
    const start = performance.now();
    for (let i = 0; i < loops; i++) fn();
    return (performance.now() - start).toFixed(2);
}
// Einmal vorwärmen, ohne den eigentlichen Cache zu füllen.
vehicleRows(d); chartData(d, 'Feuerwehr', 'vehicletypes'); trailerAnalysis(d, prefs);
console.log(`${buildings.length} Gebäude, ${vehicles.length} Fahrzeuge, ${loops} Wiederholungen (unveränderter Bestand)`);
console.table([
    { Berechnung: 'Fahrzeugstatistik + Diagramm', 'ohne Cache (ms)': time(() => { vehicleRows(d); chartData(d, 'Feuerwehr', 'vehicletypes'); }),
        'mit Cache (ms)': time(() => { c.vehicleRows(d); c.chartData(d, 'Feuerwehr', 'vehicletypes'); }) },
    { Berechnung: 'Anhängeranalyse', 'ohne Cache (ms)': time(() => trailerAnalysis(d, prefs)),
        'mit Cache (ms)': time(() => m.trailerAnalysis(d)) }
]);
console.log('Die Cache-Zeiten enthalten die erste Berechnung. Keine Aussage über Browser-Rendering, Serverzeiten oder Massenaktionen.');
