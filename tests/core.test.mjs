import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_CHART_COUNT, PAGE_LIMIT, PAGE_ROWS, ACTION_DELAY_MS, INITIAL_PERSONNEL_DEFAULTS, orgFor } from '../src/core/config.js';
import { fmt, low, esc, inc, sorted, sleep } from '../src/core/utils.js';
import { loadPersonnelDefaults, savePersonnelDefaults, loadTrailerPreferences, saveTrailerPreferences } from '../src/core/storage.js';

test('Konfiguration: bisherige Grenzwerte und Organisationszuordnung', () => {
    assert.deepEqual([MIN_CHART_COUNT, PAGE_LIMIT, PAGE_ROWS, ACTION_DELAY_MS], [10, 4000, 100, 200]);
    assert.equal(orgFor('0'), 'Feuerwehr');
    assert.equal(orgFor(9), 'THW');
    assert.equal(orgFor(999), 'Weitere');
});

test('Utils: Formatierung, HTML-Escaping, Zählen und Sortieren', async () => {
    assert.equal(fmt(12345), '12.345');
    assert.equal(low('ÄBC'), 'äbc');
    assert.equal(esc('<&>"\''), '&lt;&amp;&gt;&quot;&#39;');
    const counts = {};
    inc(counts, 'B'); inc(counts, 'A', 3); inc(counts, 'B');
    assert.deepEqual(sorted(counts), [['A', 3], ['B', 2]]);
    await sleep(1);
});

test('Storage: Standardwerte, Validierung und Speicherung', () => {
    const values = new Map();
    globalThis.GM_getValue = (key, fallback) => values.has(key) ? values.get(key) : fallback;
    globalThis.GM_setValue = (key, value) => values.set(key, value);
    try {
        assert.deepEqual(loadPersonnelDefaults(), INITIAL_PERSONNEL_DEFAULTS);
        savePersonnelDefaults({ 0: '250', 2: -4, 6: 2.5 });
        assert.deepEqual(values.get('personnel_defaults'), { 0: '250', 2: -4, 6: 2.5 });
        const defaults = loadPersonnelDefaults();
        assert.equal(defaults[0], 250);
        assert.equal(defaults[2], INITIAL_PERSONNEL_DEFAULTS[2]);
        assert.equal(defaults[6], INITIAL_PERSONNEL_DEFAULTS[6]);
        assert.deepEqual(loadTrailerPreferences(), {});
        const prefs = { 'example': 'random' };
        saveTrailerPreferences(prefs);
        assert.deepEqual(values.get('trailer_preferences_v1'), prefs);
        assert.deepEqual(loadTrailerPreferences(), prefs);
    } finally {
        delete globalThis.GM_getValue;
        delete globalThis.GM_setValue;
    }
});
