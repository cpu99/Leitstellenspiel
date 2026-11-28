// Gemeinsame Normalisierung von Fahrzeugdaten.
export function towId(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) > 0
        ? String(Number(value)) : null;
}

export function trailerAssignment(v) {
    return {
        tow: towId(v.tractive_vehicle_id),
        random: typeof v.tractive_random === 'boolean' ? v.tractive_random : null
    };
}

export const trailerStatus = {
        off: 'Nicht geprüft', correct: 'Korrekt', random: 'Zufälliges Zugfahrzeug',
        missing: 'Nicht zugewiesen', wrong: 'Falsche Zuweisung',
        duplicate: 'Mehrfachzuweisung', noTow: 'Kein freies passendes Zugfahrzeug',
        unknown: 'Daten unvollständig'
    };
