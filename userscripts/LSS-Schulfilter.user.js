// ==UserScript==
// @name         LSS Lehrgangserweiterungsfilter
// @license      MIT
// @version      1.0.5
// @author       cpu99 x ChatGPT
// @icon         https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/assets/branding/cpu99_icon_64.png
// @description  Filtert die Personalauswahl in Schulen nach vorhandenen Erweiterungen, unabhängig vom Ausbaustatus.
// @namespace    lss-schulfilter
// @match        https://www.leitstellenspiel.de/buildings/*
// @match        https://leitstellenspiel.de/buildings/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Schulfilter.user.js
// @downloadURL  https://raw.githubusercontent.com/cpu99/Leitstellenspiel/main/userscripts/LSS-Schulfilter.user.js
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
  * Filterergebnisse, technische Probleme und Inkompatibilitäten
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

    // Die Gebäude-URL unterscheidet nicht zwischen Schulen und anderen Gebäuden.
    if (!/^\/buildings\/\d+\/?$/.test(location.pathname)) return;
    const form = document.querySelector('form[action$="/education"]');
    if (!form || document.getElementById('lss-school-extension-filter')) return;

    const HEADING = '.personal-select-heading[building_id]';
    const HIDDEN = 'lss-school-extension-filter-hidden';
    const ID = 'lss-school-extension-filter';
    const RUNNING = 'jxn-training_mouse_protector-is-durchschloedeling';
    const collator = new Intl.Collator('de', { numeric: true });
    const container = document.createElement('span');
    container.id = ID;
    container.style.cssText = 'display:inline-block;margin-left:5px;vertical-align:middle;max-width:100%';
    const loadButton = document.createElement('button');
    loadButton.type = 'button';
    loadButton.className = 'btn btn-default btn-xs';
    loadButton.textContent = 'Erweiterungen laden';
    const select = document.createElement('select');
    select.className = 'btn btn-default btn-xs';
    select.style.cssText = 'width:auto;max-width:100%;text-align:left';
    select.setAttribute('aria-label', 'Nach Erweiterung filtern');
    select.title = 'Vorhandene Erweiterungen, auch im Bau oder deaktiviert';
    container.append(loadButton);

    let data = null;
    let loading = false;
    let scheduled = false;
    let selected = '';
    let accordion = null;
    let previousOptions = '';
    const style = document.createElement('style');
    style.textContent = '#accordion > .'+HIDDEN+'{display:none!important}';
    document.head.append(style);

    function getAccordion() {
        return form.querySelector('#accordion') || document.getElementById('accordion');
    }

    // Prefer the dispatch-centre filter; keep a safe fallback for alliance schools
    // where the mouse protector can create an accordion without native filters.
    function filterAnchor(list) {
        const scope = form;
        for (const selector of [
            '#btn-group-leitstelle-select', '#btn-group-leitstellen-select',
            'select[id*="leitstelle" i]', 'select[name*="leitstelle" i]',
            '[id*="leitstelle" i].btn-group', '[id*="dispatch" i].btn-group'
        ]) {
            const found = scope.querySelector(selector);
            if (found && !container.contains(found)) return found.closest('.btn-group') || found;
        }
        const controls = scope.querySelectorAll('button, a.btn, select');
        for (const control of controls) {
            if (container.contains(control)) continue;
            const label = [control.textContent, control.title, control.getAttribute('aria-label')].join(' ');
            if (/leitstelle/i.test(label)) return control.closest('.btn-group') || control;
        }
        return scope.querySelector('#btn-group-building-select') ||
            document.getElementById('btn-group-building-select') || list;
    }

    function mount(list) {
        const anchor = filterAnchor(list);
        if (!anchor?.parentElement) return;
        // Match native button sizing, or native select styling if applicable.
        const sample = anchor.matches('button,a.btn,select') ? anchor :
            anchor.querySelector('button,a.btn,select');
        const size = sample?.classList.contains('btn-xs') ? 'btn-xs' :
            sample?.classList.contains('btn-sm') ? 'btn-sm' :
            sample?.classList.contains('btn') ? '' : 'btn-xs';
        loadButton.className = ['btn','btn-default',size].filter(Boolean).join(' ');
        select.className = sample?.matches('select.form-control') ?
            ['form-control',sample.classList.contains('input-sm')?'input-sm':''].filter(Boolean).join(' ') :
            loadButton.className;
        select.style.display = 'inline-block';
        if (anchor === list) {
            if (container.nextElementSibling !== list) list.before(container);
        } else if (anchor.nextElementSibling !== container) {
            anchor.after(container);
        }
    }

    // Adapted from the dashboard's src/core/api.js and config.js.
    // Included directly: no runtime dependency on either dashboard.
    const PAGE_LIMIT = 4000;
    const METADATA_URL = 'https://api.lss-manager.de/de_DE/buildings';
    const METADATA_CACHE = 'lss-school-filter:building-types:v1';
    const METADATA_TTL = 24 * 60 * 60 * 1000;
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    async function readJSON(url) {
        let last;
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const response = await fetch(url, {
                    credentials: url.startsWith('/') ? 'same-origin' : 'omit',
                    cache: url.startsWith('/') ? 'no-store' : 'default',
                    headers: { Accept: 'application/json' },
                    signal: AbortSignal.timeout(30000)
                });
                if (!response.ok) throw Error('HTTP '+response.status+' – '+url);
                return await response.json();
            } catch (error) {
                last = error;
                if (attempt < 2) await sleep(700 * (attempt + 1));
            }
        }
        throw last;
    }

    function safeNext(url) {
        if (!url) return null;
        if (typeof url !== 'string') throw Error('Ungültiger Seitenverweis');
        const parsed = new URL(url, location.origin);
        if (parsed.origin !== location.origin ||
            !/^\/api\/v2\/buildings(?:\.json)?$/.test(parsed.pathname)) {
            throw Error('Ungültiger Seitenverweis');
        }
        return parsed.pathname + parsed.search;
    }

    async function loadAllBuildings(onProgress = () => {}) {
        let url = '/api/v2/buildings?limit=' + PAGE_LIMIT;
        const rows = [], ids = new Set(), pages = new Set();
        let total = null;
        for (let page = 1; url && page <= 10000; page++) {
            if (pages.has(url)) throw Error('Wiederholte API-Seite');
            pages.add(url);
            onProgress(page, rows.length);
            const payload = await readJSON(url);
            const list = Array.isArray(payload) ? payload : payload?.result;
            if (!Array.isArray(list)) throw Error('Unerwartetes Gebäude-API-Format');
            const paging = payload.paging || payload.pagination || {};
            if (paging.count_total != null) {
                const count = Number(paging.count_total);
                if (!Number.isSafeInteger(count) || count < 0 ||
                    (total !== null && total !== count)) {
                    throw Error('Widersprüchliche API-Gesamtzahl');
                }
                total = count;
            }
            for (const row of list) {
                if (row?.id == null || !/^\d+$/.test(String(row.id)) ||
                    ids.has(String(row.id))) {
                    throw Error('Ungültige oder doppelte Gebäude-ID');
                }
                ids.add(String(row.id));
                rows.push(row);
            }
            url = safeNext(paging.next_page);
            if (!list.length && url) throw Error('Leere Folgeseite');
            if (total !== null && rows.length > total) throw Error('Zu viele Gebäude');
            if (!url && total !== null && rows.length !== total) {
                throw Error('Unvollständige Gebäude-API: '+rows.length+'/'+total);
            }
            if (!url && total === null && list.length >= PAGE_LIMIT) {
                throw Error('Vollständigkeit der Gebäude-API nicht prüfbar');
            }
        }
        if (url) throw Error('Zu viele API-Seiten');
        return rows;
    }

    function validTypes(types) {
        return types && typeof types === 'object' &&
            Object.values(types).some(type => typeof type?.caption === 'string');
    }

    async function loadBuildingTypes(force = false) {
        if (!force) {
            try {
                const cached = JSON.parse(sessionStorage.getItem(METADATA_CACHE) || 'null');
                if (cached && Date.now() - cached.at >= 0 &&
                    Date.now() - cached.at < METADATA_TTL && validTypes(cached.types)) {
                    return cached.types;
                }
            } catch (_) { /* Storage is optional. */ }
        }
        const types = await readJSON(METADATA_URL);
        if (!validTypes(types)) throw Error('Gebäudetypen konnten nicht geladen werden');
        try {
            sessionStorage.setItem(METADATA_CACHE, JSON.stringify({ at: Date.now(), types }));
        } catch (_) { /* Storage is optional. */ }
        return types;
    }

    function indexBuildings(buildings, types) {
        const byId = new Map(), labels = new Map();
        for (const building of buildings) {
            if (building?.id == null || building.building_type == null) continue;
            const type = String(building.building_type);
            const name = types[type]?.caption;
            if (!Array.isArray(building.extensions)) continue;
            const keys = new Set();
            // The extension array contains purchased extensions. No status filtering.
            for (const ext of Array.isArray(building.extensions) ? building.extensions : []) {
                const caption = typeof ext?.caption === 'string' ? ext.caption.trim() : '';
                if (!caption) continue;
                if (!name) throw Error('Gebäudetyp '+type+' nicht in den Metadaten gefunden');
                const key = JSON.stringify([type, ext.type_id == null ? null : String(ext.type_id), caption]);
                keys.add(key);
                labels.set(key, name+': '+caption);
            }
            byId.set(String(building.id), keys);
        }
        return { byId, labels };
    }

    async function load() {
        if (loading || data || form.classList.contains(RUNNING)) return;
        loading = true;
        loadButton.disabled = true;
        loadButton.textContent = 'Erweiterungen werden geladen …';
        loadButton.title = '';
        try {
            // Deliberately only fetch on user interaction, not at school startup.
            const results = await Promise.allSettled([
                loadAllBuildings((page, count) => {
                    loadButton.textContent = 'Erweiterungen laden … '+count.toLocaleString('de')+' Gebäude (Seite '+page+')';
                }),
                loadBuildingTypes()
            ]);
            for (const result of results) if (result.status === 'rejected') throw result.reason;
            const [buildings, types] = results.map(result => result.value);
            const missingType = buildings.some(b =>
                Array.isArray(b.extensions) && b.extensions.some(e => e?.caption) &&
                !types[String(b.building_type)]?.caption);
            const resolvedTypes = missingType ? await loadBuildingTypes(true) : types;
            data = indexBuildings(buildings, resolvedTypes);
            container.replaceChildren(select);
            sync();
        } catch (error) {
            data = null;
            previousOptions = '';
            container.replaceChildren(loadButton);
            accordion?.querySelectorAll('.'+HIDDEN).forEach(panel => panel.classList.remove(HIDDEN));
            console.warn('[LSS Schulfilter]', error);
            loadButton.textContent = 'Erweiterungen erneut laden';
            loadButton.title = String(error.message || error);
        } finally {
            loading = false;
            loadButton.disabled = false;
        }
    }

    function sync() {
        const list = getAccordion();
        if (accordion && accordion !== list) {
            accordion.querySelectorAll('.'+HIDDEN).forEach(panel => panel.classList.remove(HIDDEN));
        }
        accordion = list;
        if (!list) { container.remove(); return; }
        mount(list);
        if (!data) return;
        const rows = [], available = new Set();
        for (const heading of list.querySelectorAll(HEADING)) {
            const panel = heading.closest('.panel');
            if (!panel || panel.parentElement !== list) continue;
            const keys = data.byId.get(heading.getAttribute('building_id'));
            rows.push({ panel, keys });
            if (keys) for (const key of keys) available.add(key);
        }
        if (selected) available.add(selected);
        const options = [...available].sort((a,b) =>
            collator.compare(data.labels.get(a),data.labels.get(b)) || collator.compare(a,b));
        const signature = JSON.stringify(options);
        if (signature !== previousOptions) {
            select.replaceChildren(new Option('Alle Erweiterungen',''));
            for (const key of options) select.append(new Option(data.labels.get(key),key));
            previousOptions = signature;
        }
        select.value = selected;
        if (!form.classList.contains(RUNNING)) select.disabled = !options.length;
        let unknown = 0;
        for (const {panel,keys} of rows) {
            // Unknown IDs must not silently disappear because of an incomplete data source.
            if (!keys) unknown++;
            panel.classList.toggle(HIDDEN, Boolean(selected && keys && !keys.has(selected)));
        }
        select.title = unknown ? unknown+' Wachen ohne API-Zuordnung bleiben sichtbar' :
            'Vorhandene Erweiterungen – aktiv, deaktiviert oder im Bau';
    }

    loadButton.addEventListener('click', load);
    select.addEventListener('change', event => {
        event.stopPropagation();
        selected = select.value;
        sync();
    });

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; sync(); });
    }

    // Only react to relevant structural changes. In particular ignore personnel
    // counters, panel bodies, form option mutations, and our own control.
    const relevant = '#accordion, #btn-group-building-select, .personal-select-heading[building_id]';
    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (container.contains(record.target)) continue;
            if (record.target.nodeType === 1 &&
                record.target.closest('.panel-body,.personal-select-heading')) continue;
            for (const node of [...record.addedNodes, ...record.removedNodes]) {
                if (node.nodeType !== 1 || node === container || container.contains(node)) continue;
                if (node.matches(relevant) || node.querySelector(relevant)) { schedule(); return; }
            }
        }
    });
    observer.observe(form, { childList: true, subtree: true });
    document.addEventListener('ausbildungs-mausschoner:buildings-appended', schedule);
    sync();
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
