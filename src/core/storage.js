import { INITIAL_PERSONNEL_DEFAULTS } from './config.js';

const PERSONNEL_STORAGE_KEY = 'personnel_defaults';
const TRAILER_SETTINGS_KEY = 'trailer_preferences_v1';

export function loadPersonnelDefaults() {
    const saved = GM_getValue(
        PERSONNEL_STORAGE_KEY,
        {}
    );

    const result = {
        ...INITIAL_PERSONNEL_DEFAULTS
    };

    for (const [id, value] of Object.entries(saved || {})) {
        const n = Number(value);

        if (Number.isSafeInteger(n) && n > 0) {
            result[id] = n;
        }
    }

    return result;
}

export function savePersonnelDefaults(defaults) {
    GM_setValue(PERSONNEL_STORAGE_KEY, defaults);
}

export function loadTrailerPreferences() {
    return GM_getValue(TRAILER_SETTINGS_KEY, {}) || {};
}

export function saveTrailerPreferences(prefs) {
    GM_setValue(TRAILER_SETTINGS_KEY, prefs);
}
