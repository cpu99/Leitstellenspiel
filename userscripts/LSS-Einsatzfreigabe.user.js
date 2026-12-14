// ==UserScript==
// @name         LSS Einsatzfreigabe
// @license      MIT
// @version      1.1.1
// @author       cpu99 x ChatGPT
// @icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png
// @description  Gibt nach manueller Bestätigung bis zu 40 eigene Einsätze nach Creditwert frei, optional mit Rückmeldung.
// @namespace    https://github.com/cpu99/Leitstellenspiel
// @match        https://www.leitstellenspiel.de/
// @match        https://leitstellenspiel.de/
// @grant        none
// @run-at       document-idle
// @noframes
// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Einsatzfreigabe.user.js
// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Einsatzfreigabe.user.js
// ==/UserScript==

/*
  * ==========================================
  * HINWEISE & HAFTUNGSAUSSCHLUSS
  * ==========================================
  *
  * Dieses Script wurde mithilfe künstlicher Intelligenz
  * (OpenAI ChatGPT) auf Grundlage meiner persönlichen
  * Anforderungen und Prompts erstellt.
  *
  * Es handelt sich um ein privates, inoffizielles
  * Fanprojekt ohne kommerzielle Absichten.
  *
  * Das Script wird ohne Gewähr für Richtigkeit,
  * Vollständigkeit, Aktualität, Zuverlässigkeit
  * oder Funktionsfähigkeit bereitgestellt.
  *
  * Insbesondere können fehlerhafte oder unvollständige
  * Freigaben, Rückmeldungen, technische Probleme und Inkompatibilitäten
  * mit zukünftigen Spielversionen nicht ausgeschlossen werden.
  *
  * Die Nutzung erfolgt auf eigene Verantwortung.
  * Eine Haftung für Schäden oder Nachteile wird,
  * soweit gesetzlich zulässig, ausgeschlossen.
  * Gesetzlich zwingende Haftungsansprüche bleiben unberührt.
  *
  * Es besteht kein Anspruch auf Updates, Fehlerbehebung
  * oder technischen Support.
  *
  * Dieses Script steht in keiner offiziellen Verbindung
  * zu den Betreibern des Leitstellenspiels oder des
  * LSS-Managers und wird von diesen nicht unterstützt.
  *
  * ==========================================
  */
(() => {
    'use strict';

    const MAX_MISSIONS = 40;
    const MIN_CREDITS = 2500;
    const MAX_TEMPLATES = 10;
    const REQUEST_DELAY = 200;
    const STORAGE_KEY = 'cpu99.lss.missionShare.settings.v1';
    const ATTEMPTS_KEY = 'cpu99.lss.missionShare.attempts.v1';
    const LOCK_KEY = 'cpu99.lss.missionShare.run';
    const ATTEMPT_TTL = 24 * 60 * 60 * 1000;
    const format = n => Number(n).toLocaleString('de-DE');
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const clampInt = (value, min, max, fallback = min) => {
        const n = Number(value);
        return String(value ?? '').trim() && Number.isFinite(n)
            ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
    };
    function normalizeSettings(raw = {}) {
        if (!raw || typeof raw !== 'object') raw = {};
        const templates = Array.isArray(raw.templates) ? raw.templates.filter(x => typeof x === 'string').slice(0, MAX_TEMPLATES) : [];
        if (!templates.length) templates.push('');
        return {
            credits: clampInt(raw.credits, MIN_CREDITS, Number.MAX_SAFE_INTEGER),
            limit: clampInt(raw.limit, 1, MAX_MISSIONS, MAX_MISSIONS),
            templates,
            selected: clampInt(raw.selected, 0, templates.length - 1),
            reply: raw.reply !== false
        };
    }
    function selectMissions(entries, settings, excluded = new Set()) {
        const unique = new Map();
        for (const m of entries) {
            if (m.shared || m.eligiblePanel === false || !/^\d+$/.test(m.id) || !Number.isFinite(m.credits) || m.credits < settings.credits || excluded.has(m.id)) continue;
            if (!['red', 'yellow', 'unknown'].includes(m.status)) continue;
            if (!unique.has(m.id)) unique.set(m.id, m);
        }
        const all = [...unique.values()].sort((a, b) => b.credits - a.credits || a.id.localeCompare(b.id, 'en', { numeric: true }));
        return { total: all.length, missions: all.slice(0, clampInt(settings.limit, 1, MAX_MISSIONS, MAX_MISSIONS)) };
    }
    // Calendar days in the browser's local time zone, not fixed 24-hour intervals.
    function resolveMessageTemplate(template, reference = new Date()) {
        const tomorrow = new Date(reference.getTime());
        tomorrow.setDate(tomorrow.getDate() + 1);
        return template.replace(/\{(wochentag|datum)(\+1)?\}/gi, (_match, type, nextDay) => {
            const date = nextDay ? tomorrow : reference;
            return date.toLocaleDateString('de-DE', type.toLowerCase() === 'wochentag'
                ? { weekday: 'long' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
        });
    }
    function replyBody(id, message, token) {
        return new URLSearchParams({ utf8: '✓', authenticity_token: token, 'mission_reply[alliance_chat]': '0',
            'mission_reply[content]': message, 'mission_reply[mission_id]': id, button: '' });
    }
    // Dependency injection keeps the action loop testable without game access.
    async function runBatch(plan, message, io) {
        if (plan.length > MAX_MISSIONS) throw new Error('Interne Obergrenze überschritten.');
        const stats = { processed: 0, shared: 0, replies: 0, skipped: 0, errors: 0, stopped: false, reason: '' };
        let lastRequest = null;
        async function action(fn, finishCurrent = false) {
            if (lastRequest !== null) await io.wait(Math.max(0, REQUEST_DELAY - (io.now() - lastRequest)));
            if (!finishCurrent && io.shouldStop()) return false;
            try { await fn(); } finally { lastRequest = io.now(); }
            return true;
        }
        for (const m of plan) {
            if (io.shouldStop()) { stats.stopped = true; break; }
            let phase = 'Freigabe';
            try {
                if (!io.eligible(m)) {
                    stats.skipped++; stats.processed++;
                    io.log(m, 'Übersprungen – Einsatz nicht mehr geeignet.', 'skip');
                    io.progress(stats); continue;
                }
                const sent = await action(async () => {
                    // Revalidate after the request interval, immediately before sending.
                    if (!io.eligible(m)) return;
                    io.markAttempt(m.id);
                    await io.share(m);
                    return true;
                });
                if (!sent) { stats.stopped = true; break; }
                // No attempt was made if eligibility changed during the delay.
                if (!io.wasAttempted(m.id)) {
                    stats.skipped++; stats.processed++;
                    io.log(m, 'Übersprungen – Einsatz inzwischen verändert.', 'skip');
                    io.progress(stats); continue;
                }
                await io.confirmShare(m);
                stats.shared++;
                io.log(m, 'Freigabe bestätigt.', 'ok');
                io.progress(stats);
                if (message) {
                    phase = 'Rückmeldung';
                    // Once sharing is confirmed, finish the requested reply even after a manual stop.
                    await action(() => io.reply(m, message), true);
                    stats.replies++;
                    io.log(m, 'Rückmeldung: HTTP-Erfolg.', 'ok');
                }
                stats.processed++;
                io.progress(stats);
                if (stats.stopped) break;
            } catch (error) {
                stats.errors++; stats.processed++; stats.stopped = true;
                stats.reason = `${phase}: ${error?.message || String(error)}`;
                io.log(m, `${stats.reason} – keine automatische Wiederholung.`, 'error');
                io.progress(stats); break;
            }
        }
        if (io.shouldStop() && stats.processed < plan.length) stats.stopped = true;
        return stats;
    }
    if (typeof document === 'undefined' && typeof module === 'object' && module.exports) {
        module.exports = { normalizeSettings, selectMissions, resolveMessageTemplate, replyBody, runBatch, MAX_MISSIONS, REQUEST_DELAY };
        return;
    }

    const $ = (selector, root = document) => root.querySelector(selector);
    const list = () => $('#mission_list');
    if (location.pathname !== '/' || !list() || $('#cpu99-lss-share-open')) return;
    const jq = window.jQuery;
    const token = () => $('meta[name="csrf-token"]')?.content;
    let storageWarning = '';
    function loadSettings() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return normalizeSettings(JSON.parse(saved));
            const old = JSON.parse(localStorage.getItem('shMiSettingsV2') || 'null');
            if (Array.isArray(old?.messages) && old.messages.length) {
                return normalizeSettings({ credits: old.credits, templates: old.messages.map(x => String(x?.m ?? '')),
                    selected: Math.max(0, old.messages.findIndex(x => x?.c)) });
            }
        } catch { storageWarning = 'Gespeicherte Einstellungen konnten nicht gelesen werden.'; }
        return normalizeSettings();
    }
    let settings = loadSettings();
    function saveSettings() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); }
        catch { storageWarning = 'Einstellungen konnten nicht gespeichert werden.'; }
    }
    function attempts() {
        // Fail closed on unavailable storage: prevent duplicate attempts across tabs/reloads.
        const raw = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{}');
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Ungültiger lokaler Freigabespeicher.');
        return Object.fromEntries(Object.entries(raw).filter(([id, ts]) => /^\d+$/.test(id) && Number.isFinite(ts) && Date.now() - ts < ATTEMPT_TTL));
    }
    function markAttempt(id) {
        const data = attempts();
        if (Object.hasOwn(data, id)) throw new Error('Einsatz wurde bereits versucht.');
        data[id] = Date.now();
        localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(data));
    }
    function inspectEntry(entry) {
        if (!entry || !list()?.contains(entry) || entry.classList.contains('mission_deleted')) return null;
        const id = /^mission_(\d+)$/.exec(entry.id)?.[1];
        if (!id) return null;
        const panel = $('.panel', entry);
        if (!panel) return null;
        const shared = panel.classList.contains('panel-success');
        const status = panel.classList.contains('mission_panel_green') ? 'green' : panel.classList.contains('mission_panel_red') ? 'red' : panel.classList.contains('mission_panel_yellow') ? 'yellow' : 'unknown';
        let credits = NaN;
        try {
            const value = JSON.parse(entry.getAttribute('data-sortable-by') || '{}').average_credits;
            if (value !== null && value !== undefined && String(value).trim()) credits = Number(value);
        } catch { /* Unknown credit values are excluded. */ }
        const link = $(`#mission_caption_${id}`, entry) || $('.mission_caption', entry) || $(`a[href="/missions/${id}"], a[href="/missions/${id}/"]`, entry);
        return { id, credits, status, shared, eligiblePanel: panel.classList.contains('panel-default'), name: link?.textContent.replace(/\s+/g, ' ').trim() || `Einsatz #${id}` };
    }
    function snapshot() {
        const excluded = new Set(Object.keys(attempts()));
        const entries = Array.from(list()?.querySelectorAll('[id^="mission_"][data-sortable-by]') || [], inspectEntry).filter(Boolean);
        return selectMissions(entries.filter(m => !m.shared && m.eligiblePanel), settings, excluded);
    }
    function currentEntry(id) { return inspectEntry(document.getElementById(`mission_${id}`)); }
    function eligible(m, cfg) {
        const current = currentEntry(m.id);
        return Boolean(current && !current.shared && current.eligiblePanel && selectMissions([current], cfg, new Set(Object.keys(attempts()))).missions.length);
    }
    function assertResponse(status, url, body) {
        if (status < 200 || status >= 300) throw new Error(`HTTP ${status}`);
        if (!url) throw new Error('Antwort-URL fehlt.');
        const final = new URL(url, location.origin);
        if (final.origin !== location.origin || /(?:sign_in|login|users\/sign_in)/i.test(final.pathname) || /<form\b[^>]*action=["'][^"']*sign_in/i.test(body || '')) throw new Error('Sitzung oder Antwort nicht eindeutig gültig.');
    }
    function share(m) {
        // Use the game's existing jQuery AJAX mechanism (as in MissionShare),
        // allowing same-origin JS responses to update the game if its MIME type calls for it.
        return new Promise((resolve, reject) => {
            let xhr;
            jq.ajax({ url: `/missions/${m.id}/alliance`, method: 'GET', timeout: 15000,
                xhr() { xhr = jq.ajaxSettings.xhr(); return xhr; }
            }).done((data, _text, response) => {
                try { assertResponse(response.status, xhr?.responseURL, typeof data === 'string' ? data : ''); resolve(); }
                catch (error) { reject(error); }
            }).fail((response, text) => reject(new Error(response.status ? `HTTP ${response.status}` : `Netzwerkfehler (${text})`)));
        });
    }
    async function confirmShare(m) {
        // Local checks only: no extra requests and no artificial success marker.
        const deadline = Date.now() + 3000;
        // A background tab may throttle timers; check the DOM once more before timing out.
        while (true) {
            if (currentEntry(m.id)?.shared) return;
            if (Date.now() >= deadline) break;
            await sleep(100);
        }
        throw new Error('Serverantwort erhalten, aber Freigabe im DOM nicht bestätigt. Bitte Spielzustand prüfen.');
    }
    async function reply(m, message) {
        const csrf = token();
        if (!csrf) throw new Error('CSRF-Token fehlt.');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch('/mission_replies', { method: 'POST', credentials: 'same-origin',
                body: replyBody(m.id, message, csrf), signal: controller.signal });
            const body = await response.text();
            assertResponse(response.status, response.url, body);
        } finally { clearTimeout(timer); }
    }

    const style = document.createElement('style');
    style.textContent = `
#cpu99-lss-share{--ms-bg:#fff;--ms-surface:#f4f7fa;--ms-alt:#f7f9fc;--ms-hover:#eaf3fb;--ms-text:#263445;--ms-muted:#657385;--ms-border:#d7e0e8;--ms-credit:#916400;--ms-blue:#225b91;--ms-ok:#267842;--ms-error:#ad303b;--ms-amber:#8b5a00;--ms-amber-bg:#fff1cf;width:min(1040px,96vw);height:min(78vh,780px);max-height:90vh;overflow:hidden;border:1px solid var(--ms-border);border-radius:8px;padding:0;background:var(--ms-bg);color:var(--ms-text);box-shadow:0 12px 40px #0007;font:inherit;color-scheme:light}
#cpu99-lss-share[open]{display:flex;flex-direction:column}
#cpu99-lss-share::backdrop{background:#0008}
#cpu99-lss-share *{box-sizing:border-box}
#cpu99-lss-share .ms-head,#cpu99-lss-share .ms-foot{display:flex;flex:0 0 auto;align-items:center;gap:10px;padding:12px 16px;background:var(--ms-surface);flex-wrap:wrap}
#cpu99-lss-share .ms-head{border-top:4px solid #377fba;border-bottom:1px solid var(--ms-border)}
#cpu99-lss-share .ms-head strong{font-size:17px;margin-right:auto}
#cpu99-lss-share .ms-foot{border-top:1px solid var(--ms-border);padding:8px 12px;gap:8px}
#cpu99-lss-share .ms-body{padding:12px 16px;display:grid;gap:10px;flex:1 1 auto;min-height:0;min-width:0;overflow:auto;align-content:start}
#cpu99-lss-share .ms-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
#cpu99-lss-share .ms-field{display:grid;gap:4px;min-width:0;font-weight:600}
#cpu99-lss-share .ms-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#cpu99-lss-share .ms-section{background:var(--ms-surface);border:1px solid var(--ms-border);border-radius:6px;padding:12px;margin:0;min-width:0}
#cpu99-lss-share .ms-section-title{font-size:14px;color:var(--ms-blue);font-weight:600;margin:0 0 10px}
#cpu99-lss-share .ms-template{display:flex;align-items:center;gap:8px;margin:5px 0}
#cpu99-lss-share .ms-template input[type=text]{flex:1;min-width:0}
#cpu99-lss-share .ms-message-preview{margin-top:10px;padding:9px 10px;border:1px solid var(--ms-border);border-radius:5px;background:var(--ms-bg);overflow-wrap:anywhere;white-space:pre-wrap}
#cpu99-lss-share .ms-placeholder-help{margin-top:8px;font-size:12px;color:var(--ms-muted)}
#cpu99-lss-share .ms-placeholder-help code{background:var(--ms-bg);color:var(--ms-blue);white-space:nowrap}
#cpu99-lss-share .form-control{background:var(--ms-bg);color:var(--ms-text);border-color:var(--ms-border)}
#cpu99-lss-share table{width:100%;margin:0;border-collapse:separate;border-spacing:0}
#cpu99-lss-share th,#cpu99-lss-share td{padding:9px 10px;vertical-align:middle;border-bottom:1px solid var(--ms-border)}
#cpu99-lss-share th{position:sticky;top:0;background:var(--ms-surface);border-bottom:2px solid #377fba;z-index:1;font-size:12px}
#cpu99-lss-share tbody tr{background:var(--ms-bg)}#cpu99-lss-share tbody tr:nth-child(even){background:var(--ms-alt)}#cpu99-lss-share tbody tr:hover{background:var(--ms-hover)}
#cpu99-lss-share .ms-number{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
#cpu99-lss-share td.ms-number{color:var(--ms-credit);font-weight:600}
#cpu99-lss-share .ms-blue,#cpu99-lss-share .ms-action,#cpu99-lss-share .ms-green{color:#fff!important;font-weight:600;text-shadow:none;background-image:none}
#cpu99-lss-share .ms-blue{background:#337db5;border:1px solid #286798}#cpu99-lss-share .ms-action{background:#b62932;border:1px solid #98232a}
#cpu99-lss-share .ms-blue:hover:not(:disabled){background:#286798}#cpu99-lss-share .ms-action:hover:not(:disabled){background:#98232a}
#cpu99-lss-share .ms-green{background:#278348;border:1px solid #216f3d}#cpu99-lss-share .ms-green:hover:not(:disabled){background:#206f3d}
#cpu99-lss-share .ms-action:disabled,#cpu99-lss-share-mini [data-mini="stop"]:disabled{opacity:.42;cursor:not-allowed}
#cpu99-lss-share button:disabled{opacity:.52}#cpu99-lss-share button:focus-visible,#cpu99-lss-share summary:focus-visible{outline:2px solid #68aee7;outline-offset:2px}
#cpu99-lss-share .ms-status{background:var(--ms-amber-bg);color:var(--ms-amber);border:1px solid #c59b2060;padding:5px 8px;border-radius:5px;font-size:11px;line-height:1.3;flex:1 1 250px;min-width:0;overflow-wrap:anywhere}
#cpu99-lss-share .ms-progress-line{display:flex;align-items:baseline;gap:3px 8px;flex-wrap:wrap}
#cpu99-lss-share .ms-progress-line [data-ui="state"]{font-weight:600;min-width:0}
#cpu99-lss-share [data-ui="counts"]{font-variant-numeric:tabular-nums}
#cpu99-lss-share progress{display:block;width:100%;height:5px;accent-color:#d6a52e;margin:4px 0 0}
#cpu99-lss-share .ms-log{max-height:170px;overflow:auto;list-style:none;padding:0;margin:6px 0 0}#cpu99-lss-share .ms-log li{padding:5px 0;border-bottom:1px solid var(--ms-border);overflow-wrap:anywhere}
#cpu99-lss-share details summary{cursor:pointer;font-weight:600;color:var(--ms-blue)}
#cpu99-lss-share .ms-error{color:var(--ms-error)}#cpu99-lss-share .ms-ok{color:var(--ms-ok)}#cpu99-lss-share .ms-muted{color:var(--ms-muted);font-size:12px;overflow-wrap:anywhere}
#cpu99-lss-share .ms-selection{display:grid;gap:3px;min-width:0}
#cpu99-lss-share .ms-foot-actions{display:flex;gap:6px;flex:0 0 auto;flex-wrap:wrap;margin-left:auto}
#cpu99-lss-share .ms-empty{text-align:center;color:var(--ms-muted);padding:24px}
body.dark #cpu99-lss-share{--ms-bg:#34383e;--ms-surface:#424951;--ms-alt:#393e45;--ms-hover:#414f60;--ms-text:#f0f3f6;--ms-muted:#c2cbd5;--ms-border:#56606b;--ms-credit:#f5ce78;--ms-blue:#a9d6ff;--ms-ok:#b1ebbf;--ms-error:#ffc2c6;--ms-amber:#ffdb91;--ms-amber-bg:#614b27;color-scheme:dark}
@media(max-width:700px){#cpu99-lss-share{height:88vh}#cpu99-lss-share .ms-status{flex-basis:100%}#cpu99-lss-share .ms-foot-actions{width:100%;justify-content:flex-end}#cpu99-lss-share .ms-head strong{width:100%}}
`;
    style.textContent += `
#cpu99-lss-share-mini{position:fixed;bottom:16px;right:16px;z-index:1040;width:min(380px,calc(100vw - 32px));padding:10px 12px;border:1px solid #e6d39a;border-radius:4px;background:#fff3cd;color:#755817;box-shadow:0 3px 14px #0004}
#cpu99-lss-share-mini[hidden]{display:none!important}
#cpu99-lss-share-mini progress{display:block;width:100%;height:13px;accent-color:#b62932;margin:6px 0}
#cpu99-lss-share-mini .ms-mini-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
#cpu99-lss-share-mini button{background:#b62932;color:#fff;border:1px solid #98232a}
#cpu99-lss-share-mini button:disabled{opacity:.55}
`;
    document.head.append(style);
    const dialog = document.createElement('dialog');
    dialog.id = 'cpu99-lss-share';
    dialog.setAttribute('aria-labelledby', 'cpu99-ms-title');
    dialog.innerHTML = `
<header class="ms-head"><strong id="cpu99-ms-title"><span class="glyphicon glyphicon-share" aria-hidden="true"></span> LSS Einsatzfreigabe</strong><span class="ms-muted">v1.1.0</span><button type="button" class="btn btn-sm ms-blue" data-ui="toggleSettings" aria-expanded="false" aria-controls="cpu99-ms-settings"><span class="glyphicon glyphicon-cog" aria-hidden="true"></span> Einstellungen</button><button type="button" class="btn btn-sm btn-default" data-ui="close">Schließen</button></header>
<div class="ms-body">
 <fieldset class="ms-section" id="cpu99-ms-settings" data-ui="settings" hidden><div class="ms-section-title">Allgemeine Einstellungen</div>
  <div class="ms-grid">
   <label class="ms-field">Mindestcredits<input data-ui="credits" class="form-control" type="number" min="2500" step="1"></label>
   <label class="ms-field">Einsätze pro Durchlauf (max. 40)<input data-ui="limit" class="form-control" type="number" min="1" max="40" step="1"></label>
  </div>
  <div class="ms-muted" style="margin:8px 0 12px">200 ms zwischen Aktionsrequests · keine automatische Fortsetzung</div>
  <div class="ms-section-title">Rückmeldungen</div>
  <label class="ms-line"><input data-ui="reply" type="checkbox"> Rückmeldung zum Einsatz schreiben</label>
  <div data-ui="templates"></div>
  <button type="button" class="btn btn-sm ms-blue" data-ui="add">+ Nachrichtenvorlage</button>
  <div data-ui="placeholderHelp" class="ms-placeholder-help">Heute: <code>{wochentag}</code>, <code>{datum}</code> · Morgen: <code>{wochentag+1}</code>, <code>{datum+1}</code><br>Das Datum richtet sich nach der lokalen Browserzeit und wird beim Start für den gesamten Durchlauf festgelegt.</div>
  <div data-ui="messagePreviewBox" class="ms-message-preview"><strong>Vorschau der Rückmeldung</strong><div data-ui="messagePreview" aria-live="polite"></div></div>
 </fieldset>
 <div class="ms-selection"><strong>Vorschau – wertvollste Einsätze zuerst</strong><div class="ms-muted" data-ui="selectionInfo"></div><div class="ms-muted" data-ui="messageInfo"></div></div>
 <table><thead><tr><th>Einsatz</th><th class="ms-number">Ø Credits</th></tr></thead><tbody data-ui="rows"></tbody></table>
 <details class="ms-section" data-ui="logDetails"><summary>Ereignisprotokoll <span data-ui="logCount" class="ms-muted">(0)</span></summary><ul class="ms-log" data-ui="log" aria-live="polite"></ul></details>
 <div class="ms-muted" data-ui="notice">Nur eigene, nicht freigegebene Einsätze. Unklare Freigaben werden nicht automatisch wiederholt. 40 ist eine technische Grenze, keine bestätigte Betreiberfreigabe.</div>
</div>
<footer class="ms-foot"><div class="ms-status"><strong data-ui="summary" aria-live="polite"></strong><div data-ui="progressBox" hidden><div class="ms-progress-line"><span data-ui="state" aria-live="polite"></span><span data-ui="counts" title="Rückmeldungen: HTTP-Erfolg; Freigaben: im DOM bestätigt."></span></div><progress data-ui="progress" value="0" max="1"></progress></div></div><div class="ms-foot-actions"><button type="button" class="btn btn-sm ms-blue" data-ui="refresh">Aktualisieren</button><button type="button" class="btn btn-sm ms-action" data-ui="stop" disabled>Abbrechen</button><button type="button" class="btn btn-sm ms-green" data-ui="start">Einsätze freigeben</button></div></footer>`;
    // Author styles should not accidentally override native hidden behavior.
    style.textContent += '\n#cpu99-lss-share [hidden]{display:none!important}';
    document.body.append(dialog);
    const ui = name => $(`[data-ui="${name}"]`, dialog);
    const open = document.createElement('button');
    open.type = 'button'; open.id = 'cpu99-lss-share-open';
    open.className = 'btn btn-xs btn-default'; open.textContent = 'Einsätze freigeben';
    const anchor = $('[aria-label^="Menü mit Einsatzfiltern"]');
    if (anchor) {
        const anchorStyle = getComputedStyle(anchor);
        const parentStyle = getComputedStyle(anchor.parentElement);
        if (anchorStyle.position === 'absolute' || anchorStyle.position === 'fixed') {
            // Reserve the space occupied by the existing right-hand toggle.
            anchor.before(open);
            open.style.cssFloat = 'right';
            open.style.marginRight = `${Math.ceil(anchor.getBoundingClientRect().width) + Math.max(0, parseFloat(anchorStyle.right) || 0) + 4}px`;
        } else if (parentStyle.display === 'flex' || parentStyle.display === 'inline-flex') {
            anchor.before(open);
            open.style.marginInlineStart = 'auto';
            open.style.marginInlineEnd = '4px';
            open.style.flexShrink = '0';
            // Keep the toggle immediately adjacent if it previously used an auto margin.
            anchor.style.marginInlineStart = '0';
        } else {
            // Right floats are laid out from right to left in source order.
            anchor.after(open);
            open.style.cssFloat = 'right';
            open.style.marginRight = '4px';
        }
    } else {
        open.style.cssFloat = 'right';
        ($('#missions .mission-filters .mission-filters-row') || list().parentElement).prepend(open);
    }
    const mini = document.createElement('aside');
    mini.id = 'cpu99-lss-share-mini'; mini.hidden = true;
    mini.innerHTML = '<strong>LSS Einsatzfreigabe</strong><div data-mini="state" aria-live="polite"></div><progress data-mini="progress" max="1" value="0"></progress><div data-mini="counts"></div><div class="ms-mini-actions"><button type="button" class="btn btn-xs" data-mini="open">Öffnen</button><button type="button" class="btn btn-xs" data-mini="stop" disabled>Abbrechen</button><button type="button" class="btn btn-xs" data-mini="dismiss" hidden>Ausblenden</button></div>';
    document.body.append(mini);
    const mu = name => $(`[data-mini="${name}"]`, mini);
    let running = false, stopRequested = false, preview = [], planned = 0;
    function syncMini() {
        mu('state').textContent = ui('state').textContent;
        mu('progress').max = ui('progress').max;
        mu('progress').value = ui('progress').value;
        mu('counts').textContent = ui('counts').textContent;
        mu('stop').disabled = !running || stopRequested;
        mu('dismiss').hidden = running;
        open.textContent = running ? 'Einsatzfreigabe läuft …' : 'Einsätze freigeben';
    }
    function toggleSettings(show = ui('settings').hidden) {
        ui('settings').hidden = !show;
        ui('toggleSettings').setAttribute('aria-expanded', String(show));
        if (show) ui('settings').scrollIntoView({ block: 'nearest' });
    }
    function openDialog() {
        if (dialog.open) return;
        mini.hidden = true;
        if (!running) { settings = loadSettings(); renderSettings(); refresh(); toggleSettings(false); }
        dialog.showModal();
    }
    function closeDialog() {
        dialog.close();
        syncMini();
        if (running) mini.hidden = false;
    }
    mu('open').addEventListener('click', openDialog);
    mu('stop').addEventListener('click', () => requestStop());
    mu('dismiss').addEventListener('click', () => { mini.hidden = true; });
    const baseNotice = ui('notice').textContent;
    function showNotice(extra = '') { ui('notice').textContent = [baseNotice, storageWarning, extra].filter(Boolean).join(' · '); }
    function readControls() {
        settings = normalizeSettings({ ...settings, credits: ui('credits').value, limit: ui('limit').value,
            reply: ui('reply').checked });
        ui('credits').value = settings.credits; ui('limit').value = settings.limit;
        saveSettings();
    }
    function renderTemplates() {
        const target = ui('templates'); target.replaceChildren();
        settings.templates.forEach((value, i) => {
            const row = document.createElement('div'); row.className = 'ms-template';
            const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'cpu99-ms-template'; radio.checked = i === settings.selected;
            radio.setAttribute('aria-label', `Vorlage ${i + 1} auswählen`);
            radio.addEventListener('change', () => { settings.selected = i; saveSettings(); refresh(); });
            const input = document.createElement('input'); input.type = 'text'; input.className = 'form-control'; input.value = value;
            input.placeholder = 'Leerlassen = keine Rückmeldung'; input.setAttribute('aria-label', `Nachrichtenvorlage ${i + 1}`);
            input.addEventListener('input', () => { settings.templates[i] = input.value; saveSettings(); refreshSummary(); });
            const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'btn btn-xs btn-danger'; remove.textContent = '−';
            remove.setAttribute('aria-label', `Vorlage ${i + 1} löschen`);
            remove.addEventListener('click', () => {
                if (settings.templates.length === 1) settings.templates[0] = '';
                else { settings.templates.splice(i, 1); if (settings.selected > i) settings.selected--; settings.selected = Math.min(settings.selected, settings.templates.length - 1); }
                saveSettings(); renderTemplates(); refresh();
            });
            row.append(radio, input, remove); target.append(row);
        });
        target.hidden = !settings.reply; ui('add').hidden = !settings.reply || settings.templates.length >= MAX_TEMPLATES;
        ui('placeholderHelp').hidden = !settings.reply;
        ui('messagePreviewBox').hidden = !settings.reply;
    }
    function selectedMessage(reference = new Date()) {
        return settings.reply ? resolveMessageTemplate(settings.templates[settings.selected].trim(), reference) : '';
    }
    function refreshSummary(total = planned, message = selectedMessage()) {
        ui('selectionInfo').textContent = `Ab ${format(settings.credits)} Ø Credits · maximal ${format(settings.limit)} Einsätze`;
        ui('messageInfo').textContent = message ? `Rückmeldung: ${message}` : 'Ohne Rückmeldung';
        ui('messagePreview').textContent = message || 'Keine Rückmeldung ausgewählt.';
        ui('summary').textContent = `${format(preview.length)} von ${format(total)} passenden Einsätzen · ${format(preview.reduce((sum, m) => sum + m.credits, 0))} Ø Credits · ${format(preview.length * (message ? 2 : 1))} Requests`;
    }
    function refresh(extra = '') {
        if (running) return;
        try {
            const result = snapshot(); preview = result.missions; planned = result.total;
            ui('rows').replaceChildren();
            for (const m of preview) {
                const tr = document.createElement('tr');
                const name = document.createElement('td'); name.textContent = m.name; name.title = `Einsatz #${m.id}`;
                const credits = document.createElement('td'); credits.className = 'ms-number'; credits.textContent = format(m.credits);
                tr.append(name, credits); ui('rows').append(tr);
            }
            if (!preview.length) {
                const tr = document.createElement('tr'); const td = document.createElement('td');
                td.colSpan = 2; td.className = 'ms-empty'; td.textContent = 'Keine passenden Einsätze vorhanden.';
                tr.append(td); ui('rows').append(tr);
            }
            refreshSummary();
            ui('start').disabled = !preview.length || !jq?.ajax || !token() || !navigator.locks?.request;
            showNotice([extra, !jq?.ajax ? 'Spiel-jQuery fehlt.' : '', !token() ? 'CSRF-Token fehlt.' : '', !navigator.locks?.request ? 'Browser unterstützt keine tabübergreifende Sperre.' : ''].filter(Boolean).join(' '));
        } catch (error) {
            preview = []; planned = 0; ui('rows').replaceChildren(); ui('summary').textContent = 'Keine sichere Auswahl möglich.';
            ui('start').disabled = true; showNotice(error.message);
        }
    }
    function log(m, text, level = '') {
        const li = document.createElement('li'); li.className = `ms-${level}`;
        li.textContent = `${new Date().toLocaleTimeString('de-DE')} · ${m.name} (#${m.id}): ${text}`;
        ui('log').prepend(li);
        while (ui('log').children.length > 100) ui('log').lastElementChild.remove();
        ui('logCount').textContent = `(${ui('log').children.length})`;
        if (level === 'error') ui('logDetails').open = true;
    }
    function progress(s, total) {
        ui('progress').max = Math.max(1, total); ui('progress').value = s.processed;
        ui('counts').textContent = `${s.processed}/${total} · ${s.shared} freigegeben · ${s.replies} Rückm. (HTTP) · ${s.skipped} überspr. · ${s.errors} Fehler`;
        syncMini();
    }
    function requestStop(reason = 'Abbruch – aktueller Einsatz inkl. Rückmeldung wird abgeschlossen.') {
        if (!running) return;
        stopRequested = true; ui('state').textContent = reason; ui('stop').disabled = true; syncMini();
    }
    async function start() {
        if (running || !dialog.open || document.hidden || !navigator.locks?.request) return;
        readControls();
        const previous = preview.map(m => m.id).join(',');
        refresh();
        if (!preview.length || ui('start').disabled) return;
        if (previous !== preview.map(m => m.id).join(',')) { showNotice('Auswahl hat sich geändert. Bitte Vorschau prüfen und erneut starten.'); return; }
        const plan = preview.map(m => ({ ...m })); const cfg = { ...settings };
        const message = selectedMessage(new Date());
        refreshSummary(planned, message);
        running = true; stopRequested = false;
        ui('settings').disabled = true; ui('refresh').disabled = true; ui('start').disabled = true;
        ui('stop').disabled = false; ui('close').textContent = 'Fenster schließen';
        ui('progressBox').hidden = false; ui('log').replaceChildren(); ui('logCount').textContent = '(0)'; ui('state').textContent = 'Starte Freigabe …';
        toggleSettings(false);
        progress({ processed: 0, shared: 0, replies: 0, skipped: 0, errors: 0 }, plan.length);
        const attemptedHere = new Set();
        try {
            await navigator.locks.request(LOCK_KEY, { ifAvailable: true }, async lock => {
                if (!lock) { ui('state').textContent = 'In einem anderen Tab läuft bereits eine Freigabe.'; return; }
                const result = await runBatch(plan, message, {
                    now: () => performance.now(), wait: sleep,
                    shouldStop: () => stopRequested,
                    eligible: m => eligible(m, cfg), markAttempt: id => { markAttempt(id); attemptedHere.add(id); },
                    wasAttempted: id => attemptedHere.has(id), share, confirmShare, reply, log,
                    progress: s => progress(s, plan.length)
                });
                ui('state').textContent = result.reason ? `Angehalten – ${result.reason}` : result.stopped ? 'Durchlauf abgebrochen.' : 'Durchlauf beendet.';
            });
        } catch (error) { ui('state').textContent = `Angehalten – ${error.message}`; }
        finally {
            running = false; ui('settings').disabled = false; ui('refresh').disabled = false; ui('close').textContent = 'Schließen'; ui('stop').disabled = true;
            syncMini();
            refresh();
        }
    }
    function renderSettings() {
        ui('credits').value = settings.credits; ui('limit').value = settings.limit; ui('reply').checked = settings.reply;
        renderTemplates();
    }
    for (const name of ['credits', 'limit', 'reply']) ui(name).addEventListener('change', () => { readControls(); if (name === 'reply') renderTemplates(); refresh(); });
    ui('add').addEventListener('click', () => { if (settings.templates.length >= MAX_TEMPLATES) return; settings.templates.push(''); saveSettings(); renderTemplates(); refresh(); });
    ui('refresh').addEventListener('click', () => { readControls(); refresh(); });
    ui('toggleSettings').addEventListener('click', () => toggleSettings());
    ui('start').addEventListener('click', start);
    ui('stop').addEventListener('click', () => requestStop());
    ui('close').addEventListener('click', closeDialog);
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
    window.addEventListener('pagehide', () => requestStop());
    open.addEventListener('click', openDialog);
    renderSettings();
    // Do not scan missions on page load; initialize only the local settings display.
    refreshSummary();
})();

/*
MIT License

Copyright (c) 2026 cpu99

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
