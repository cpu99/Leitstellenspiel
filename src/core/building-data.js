import { low } from './utils.js';

// Effektive Gebäudetyp-ID unter Berücksichtigung von Kleinwachen.
export function effectiveBuildingType(station) {
    const typeId = String(station.typeId);

    if (station.small) {
        const smallTypes = {
            '0': '18',
            '2': '20',
            '6': '19'
        };

        return smallTypes[typeId] ?? typeId;
    }

    return typeId;
}

export function effectiveBuildingName(station) {
        const name = station.type;

        if (
            station.small &&
            !low(name).includes('kleinwache')
        ) {
            return `${name} (Kleinwache)`;
        }

        return name;
    }
