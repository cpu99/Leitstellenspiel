const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { compileFunction } = require('node:vm');
// A userscript is a classic script, not an ES module. Load it in its own
// function scope with a CommonJS-style export object, in the same realm
// as the tests (including Array and Error prototypes).
const scriptPath = join(__dirname, '..', 'userscripts', 'LSS-Einsatzfreigabe.user.js');
const scriptSource = readFileSync(scriptPath, 'utf8');
const scriptModule = { exports: {} };
compileFunction(scriptSource, ['module'], { filename: scriptPath })(scriptModule);
const { normalizeSettings, selectMissions, replyBody, runBatch, MAX_MISSIONS, REQUEST_DELAY } = scriptModule.exports;
const mission = (id, credits = 5000, status = 'red', extra = {}) => ({ id: String(id), name: `Mission ${id}`, credits, status, ...extra });
const plan = [mission(1), mission(2), mission(3)];
function fakeIO(overrides = {}) {
    let t = 0, stopped = false, active = 0, peak = 0;
    const calls = [], attempted = new Set(), logs = [];
    const request = async (type, m, message) => {
        active++; peak = Math.max(peak, active); calls.push({ type, id: m.id, t, message });
        await Promise.resolve(); t += 13; active--;
    };
    const io = { now: () => t, wait: async ms => { t += ms; }, shouldStop: () => stopped,
        eligible: () => true, markAttempt: id => attempted.add(id), wasAttempted: id => attempted.has(id),
        share: m => request('share', m), confirmShare: async () => {}, reply: (m, text) => request('reply', m, text),
        log: (...args) => logs.push(args), progress: () => {}, ...overrides };
    return { io, calls, logs, attempted, stop: () => { stopped = true; }, get peak() { return peak; } };
}
test('hard maximum 40, including invalid persisted limits', () => {
    assert.equal(normalizeSettings({ limit: 900 }).limit, 40);
    assert.equal(normalizeSettings({ limit: -1 }).limit, 1);
    assert.equal(normalizeSettings({ limit: '' }).limit, 40);
    assert.equal(MAX_MISSIONS, 40);
});
test('credit threshold, template limit and selected index normalized', () => {
    const cfg = normalizeSettings({ credits: 5, templates: Array(12).fill('x'), selected: 40 });
    assert.equal(cfg.credits, 2500); assert.equal(cfg.templates.length, 10); assert.equal(cfg.selected, 9);
    assert.deepEqual(normalizeSettings(null).templates, ['']);
});
test('top 40 ordered descending, no next batch automatically', () => {
    const entries = Array.from({ length: 200 }, (_, i) => mission(i + 1, 3000 + i));
    const result = selectMissions(entries, normalizeSettings());
    assert.equal(result.total, 200); assert.equal(result.missions.length, 40);
    assert.equal(result.missions[0].id, '200'); assert.equal(result.missions[39].id, '161');
    assert.equal(selectMissions(entries, { ...normalizeSettings(), limit: -9 }).missions.length, 1);
});
test('exclude shared, green, deleted/invalid, low-value and attempted entries', () => {
    const entries = [mission(1, 9000, 'green'), mission(2, 9000, 'red', { shared: true }), mission(3, 9000, 'red', { eligiblePanel: false }), mission(4, 2499), mission(5, NaN), mission(6), mission(7, 2500), mission(7, 2500), mission('bad')];
    assert.deepEqual(selectMissions(entries, normalizeSettings(), new Set(['6'])).missions.map(x => x.id), ['7']);
});
test('red and yellow missions share credit ordering regardless of legacy status setting', () => {
    const entries = [mission(10), mission(2), mission(3, 9000, 'yellow'), mission(4, 15000, 'green')];
    for (const status of ['red', 'yellow', 'all']) {
        const settings = normalizeSettings({ status });
        assert.equal(Object.hasOwn(settings, 'status'), false);
        assert.deepEqual(selectMissions(entries, settings).missions.map(x => x.id), ['3', '2', '10']);
    }
});
test('status selector and table column are removed', () => {
    assert.doesNotMatch(scriptSource, /data-ui="status"|<th>Status<\/th>|ui\('status'\)/);
    assert.match(scriptSource, /tr\.append\(name, credits\)/);
});
test('message payload safely encodes quotes, ampersands and umlauts', () => {
    const message = 'Bitte "anfahren" & Grüße'; const body = replyBody('42', message, 'token');
    assert.equal(body.get('mission_reply[content]'), message); assert.equal(body.get('mission_reply[mission_id]'), '42');
    assert.equal(body.get('mission_reply[alliance_chat]'), '0');
    assert.equal(new URLSearchParams(body.toString()).get('mission_reply[content]'), message);
});
test('one request at a time, 200 ms after each request including share to reply', async () => {
    const f = fakeIO(); const result = await runBatch(plan, 'Text', f.io);
    assert.equal(f.peak, 1); assert.equal(result.shared, 3); assert.equal(result.replies, 3);
    assert.deepEqual(f.calls.map(x => x.type), ['share', 'reply', 'share', 'reply', 'share', 'reply']);
    for (let i = 1; i < f.calls.length; i++) assert.ok(f.calls[i].t - f.calls[i - 1].t - 13 >= REQUEST_DELAY);
});
test('blank message sends only shares', async () => {
    const f = fakeIO(); const result = await runBatch(plan, '', f.io);
    assert.equal(result.shared, 3); assert.equal(result.replies, 0); assert.equal(f.calls.length, 3);
});
test('failed share prevents reply and subsequent missions', async () => {
    const f = fakeIO({ share: async () => { throw Error('HTTP 429'); } });
    const r = await runBatch(plan, 'Text', f.io);
    assert.equal(r.errors, 1); assert.equal(r.shared, 0); assert.equal(r.stopped, true); assert.equal(f.attempted.size, 1); assert.equal(f.calls.length, 0);
});
test('unconfirmed share stops without reply', async () => {
    const f = fakeIO({ confirmShare: async () => { throw Error('DOM unconfirmed'); } });
    const r = await runBatch(plan, 'Text', f.io); assert.equal(r.shared, 0); assert.equal(r.errors, 1); assert.equal(f.calls.length, 1);
});
test('reply failure does not erase confirmed share', async () => {
    const f = fakeIO({ reply: async () => { throw Error('HTTP 500'); } });
    const r = await runBatch(plan, 'Text', f.io); assert.equal(r.shared, 1); assert.equal(r.replies, 0); assert.equal(r.errors, 1); assert.equal(f.calls.length, 1);
});
test('abort during share finishes the current reply but starts no new mission', async () => {
    const f = fakeIO(); const originalShare = f.io.share;
    f.io.share = async m => { await originalShare(m); f.stop(); };
    const r = await runBatch(plan, 'Text', f.io);
    assert.equal(r.shared, 1); assert.equal(r.replies, 1); assert.equal(r.stopped, true); assert.equal(r.processed, 1);
    assert.deepEqual(f.calls.map(x => [x.type, x.id]), [['share', '1'], ['reply', '1']]);
    assert.ok(f.calls[1].t - f.calls[0].t - 13 >= REQUEST_DELAY);
});
test('abort during reply delay still sends current reply', async () => {
    const f = fakeIO(); const wait = f.io.wait;
    f.io.wait = async ms => { await wait(ms); f.stop(); };
    const r = await runBatch(plan, 'Text', f.io);
    assert.equal(r.stopped, true); assert.equal(r.replies, 1);
    assert.deepEqual(f.calls.map(x => x.type), ['share', 'reply']);
});
test('abort during delay before next share does not start another mission', async () => {
    const f = fakeIO(); const wait = f.io.wait;
    f.io.wait = async ms => { await wait(ms); if (f.calls.length === 2) f.stop(); };
    const r = await runBatch(plan, 'Text', f.io);
    assert.equal(r.stopped, true); assert.equal(r.processed, 1);
    assert.deepEqual(f.calls.map(x => x.id), ['1', '1']);
});
test('abort during share without a message finishes only the current share', async () => {
    const f = fakeIO(); const share = f.io.share;
    f.io.share = async m => { await share(m); f.stop(); };
    const r = await runBatch(plan, '', f.io);
    assert.equal(r.stopped, true); assert.equal(r.shared, 1); assert.equal(r.replies, 0);
    assert.equal(f.calls.length, 1);
});
test('abort during reply completes it without starting another mission', async () => {
    const f = fakeIO(); const reply = f.io.reply;
    f.io.reply = async (m, msg) => { await reply(m, msg); f.stop(); };
    const r = await runBatch(plan, 'Text', f.io);
    assert.equal(r.stopped, true); assert.equal(r.replies, 1); assert.equal(f.calls.length, 2);
});
test('mission that becomes ineligible is skipped without replacement', async () => {
    const f = fakeIO({ eligible: m => m.id !== '2' }); const r = await runBatch(plan, '', f.io);
    assert.equal(r.shared, 2); assert.equal(r.skipped, 1); assert.deepEqual(f.calls.map(x => x.id), ['1', '3']);
});
test('revalidates eligibility after request delay', async () => {
    let checks = 0; const f = fakeIO({ eligible: m => m.id !== '2' || ++checks === 1 });
    const r = await runBatch(plan, '', f.io); assert.equal(r.skipped, 1); assert.deepEqual(f.calls.map(x => x.id), ['1', '3']);
});
test('engine refuses oversized plan even if UI is bypassed', async () => {
    const f = fakeIO(); await assert.rejects(runBatch(Array.from({ length: 41 }, (_, i) => mission(i)), '', f.io), /Obergrenze/); assert.equal(f.calls.length, 0);
});

test('dialog flex layout is active only while open, with separately scrolling content and fixed header/footer', () => {
    assert.match(scriptSource, /#cpu99-lss-share\[open\]\{display:flex;flex-direction:column\}/);
    assert.match(scriptSource, /#cpu99-lss-share\{[^}]*max-height:90vh;overflow:hidden/);
    assert.match(scriptSource, /#cpu99-lss-share \.ms-head,#cpu99-lss-share \.ms-foot\{[^}]*flex:0 0 auto/);
    assert.match(scriptSource, /#cpu99-lss-share \.ms-body\{[^}]*min-height:0;[^}]*overflow:auto/);
});

test('stable release metadata and permanent distribution path', () => {
    assert.match(scriptSource, /^\/\/ @version\s+1\.0\.0\s*$/m);
    assert.ok(scriptSource.includes('// @license      MIT'));
    assert.ok(scriptSource.includes('// @author       cpu99 x ChatGPT'));
    assert.ok(scriptSource.includes('// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Einsatzfreigabe.user.js'));
    assert.ok(scriptSource.includes('// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Einsatzfreigabe.user.js'));
    assert.ok(scriptSource.includes('HINWEISE & HAFTUNGSAUSSCHLUSS'));
    assert.ok(scriptSource.includes('MIT License'));
});
