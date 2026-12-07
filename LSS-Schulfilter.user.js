// ==UserScript==
// @name         LSS – Schulfilter nach Erweiterungen
// @namespace    lss-schulfilter
// @version      1.0.1
// @description  Filtert die Personalauswahl in Schulen nach vorhandenen Erweiterungen, unabhängig vom Ausbaustatus.
// @match        https://www.leitstellenspiel.de/buildings/*
// @match        https://leitstellenspiel.de/buildings/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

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

    async function readJSON(url) {
        const response = await fetch(url, {
            credentials: url.startsWith('/') ? 'same-origin' : 'omit',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(60000)
        });
        if (!response.ok) throw Error('HTTP '+response.status+' – '+url);
        return response.json();
    }

    function indexBuildings(buildings, types) {
        const byId = new Map(), labels = new Map();
        for (const building of buildings) {
            if (building?.id == null || building.building_type == null) continue;
            const type = String(building.building_type);
            const name = types[type]?.caption;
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
            const [payload, types] = await Promise.all([
                readJSON('/api/buildings'),
                readJSON('https://api.lss-manager.de/de_DE/buildings')
            ]);
            const buildings = Array.isArray(payload) ? payload : payload?.result;
            if (!Array.isArray(buildings) || !buildings.length ||
                payload?.paging?.next_page || payload?.pagination?.next_page ||
                (payload?.paging?.count_total != null && Number(payload.paging.count_total) !== buildings.length) ||
                (payload?.pagination?.count_total != null && Number(payload.pagination.count_total) !== buildings.length)) {
                throw Error('Unvollständige Gebäude-API');
            }
            if (!types || typeof types !== 'object' || !Object.keys(types).length) {
                throw Error('Gebäudetypen konnten nicht geladen werden');
            }
            data = indexBuildings(buildings, types);
            container.replaceChildren(select);
            sync();
        } catch (error) {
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
