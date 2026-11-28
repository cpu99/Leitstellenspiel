import { sleep } from '../core/utils.js';
import { readVehicleStatus } from '../core/api.js';
import { requestVehicleStatus } from '../core/api-writes.js';
import { verifyStatus } from './status-verification.js';

export function createVehicleManager({ state, dataStore, statusState,
    readVehicle = readVehicleStatus, writeVehicle = requestVehicleStatus, wait = sleep }) {
    async function changeVehicleStatus(id, target) {
        const vehicle = state.data.vehicleById.get(String(id));

        if (!vehicle) {
            throw Error(
                'Fahrzeug nicht im Statistikmodell'
            );
        }

        const before = await readVehicle(id);

        if (before !== Number(vehicle.status)) {
            dataStore.updateVehicleStatus(id, before);

            throw Error(
                'FMS wurde extern geändert. ' +
                'Anzeige korrigiert; erneut prüfen.'
            );
        }

        if (![2, 6].includes(before)) {
            throw Error(
                `FMS ${before} darf nicht automatisch geändert werden`
            );
        }

        if ((before === 2 ? 6 : 2) !== target) {
            throw Error(
                'Zielstatus passt nicht zum Ausgangsstatus'
            );
        }

        await writeVehicle(id, target);

        const confirmed = await verifyStatus(
            () => readVehicle(id),
            target, wait
        );

        if (!confirmed) {
            statusState.needsReload = true;

            throw Error(
                'FMS-Änderung konnte nicht bestätigt werden. ' +
                'Bitte Daten neu laden.'
            );
        }

        dataStore.updateVehicleStatus(id, target);
    }

    return { changeVehicleStatus };
}
