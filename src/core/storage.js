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

const ASSIGNMENT_SETTINGS_KEY = 'personnel_assignment_v1';

export function loadAssignmentPreferences() {
    const saved = GM_getValue(ASSIGNMENT_SETTINGS_KEY, {}) || {};
    const types = Object.create(null);
    for (const [id, pref] of Object.entries(saved.types || {})) {
        if (!/^\d+$/.test(id) || !pref || typeof pref !== 'object') continue;
        types[id] = { ignored: pref.ignored === true,
            target: Number.isSafeInteger(pref.target) && pref.target >= 0 ? pref.target : null,
            ...(Object.hasOwn(pref,'additionalTrainings') ? {additionalTrainings:pref.additionalTrainings} : {}) };
    }
    const policy = ['strict','prefer','any'].includes(saved.policy) ? saved.policy : 'strict';
    return { types, policy, skipUntrained: saved.skipUntrained === true,
        skipFull: saved.skipFull !== false, skipBlocked: saved.skipBlocked !== false,
        allowPartial: saved.allowPartial === true, removeExcess: saved.removeExcess === true,
        includeTraining: saved.includeTraining === true, includeDeployed: saved.includeDeployed === true };
}

export function saveAssignmentPreferences(prefs) {
    GM_setValue(ASSIGNMENT_SETTINGS_KEY, prefs);
}
