import { sleep } from '../core/utils.js';

// Status nach einer Schreibaktion maximal viermal kontrollieren.
export async function verifyStatus(check, expected, wait = sleep) {
    for (let i = 0; i < 4; i++) {
        await wait(450);
        if (await check() === expected) return true;
    }
    return false;
}
