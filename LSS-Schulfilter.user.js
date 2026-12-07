// ==UserScript==
// @name         LSS – Schulfilter nach Erweiterungen
// @namespace    lss-schulfilter
// @version      1.0.0
// @description  Filtert Wachen in der Personalauswahl von Schulen nach vorhandenen Erweiterungen, unabhängig vom Ausbaustatus.
// @match        https://www.leitstellenspiel.de/buildings/*
// @match        https://leitstellenspiel.de/buildings/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
    'use strict';

    const HEADING = '.panel.panel-default > .personal-select-heading[building_id]';
    const HIDDEN = 'lss-school-extension-filter-hidden';
    const CONTROL = 'lss-school-extension-filter';
    const collator = new Intl.Collator('de', { numeric: true });
    let buildingIndex = null;
    let loading = false;
    let failed = false;
    let scheduled = false;
    let selected = '';
    let previousAccordion = null;
    let previousToolbar = null;

    function indexBuildings(buildings) {
        return new Map(buildings.map(building => [String(building.id), new Set(
            (Array.isArray(building.extensions) ? building.extensions : [])
                .map(extension => typeof extension?.caption === 'string' ? extension.caption.trim() : '')
                .filter(Boolean)
        )]));
    }

    async function loadBuildings() {
        if (loading || buildingIndex || failed) return;
        loading = true;
        try {
            const response = await fetch('/api/buildings', { credentials: 'same-origin' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const payload = await response.json();
            const buildings = Array.isArray(payload) ? payload : payload?.result;
            if (!Array.isArray(buildings)) throw new Error('Unerwartetes API-Format');
            buildingIndex = indexBuildings(buildings);
        } catch (error) {
            failed = true;
            console.warn('[LSS Schulfilter] Gebäudedaten konnten nicht geladen werden:', error);
        } finally {
            loading = false;
            schedule();
        }
    }

    function createControl(toolbar) {
        const select = document.createElement('select');
        select.id = CONTROL;
        select.className = 'form-control input-sm';
        select.style.cssText = 'display:inline-block;width:auto;max-width:100%;margin-left:5px;vertical-align:middle;';
        select.setAttribute('aria-label', 'Nach Erweiterung filtern');
        select.title = 'Vorhandene Erweiterungen – unabhängig vom Ausbaustatus';
        select.disabled = true;
        select.addEventListener('change', () => {
            selected = select.value;
            sync();
        });
        toolbar.append(select);
        return select;
    }

    function setOptions(select, values, placeholder) {
        const signature = JSON.stringify([placeholder, ...values]);
        if (select.dataset.optionsSignature !== signature) {
            const options = document.createDocumentFragment();
            options.append(new Option(placeholder, ''));
            for (const value of values) options.append(new Option(value, value));
            select.replaceChildren(options);
            select.dataset.optionsSignature = signature;
        }
        select.value = selected;
    }

    function sync() {
        const toolbar = document.getElementById('btn-group-building-select');
        const accordion = document.getElementById('accordion');
        if (previousAccordion && previousAccordion !== accordion) {
            previousAccordion.querySelectorAll(`.${HIDDEN}`).forEach(panel => panel.classList.remove(HIDDEN));
        }
        if (previousToolbar && previousToolbar !== toolbar) {
            previousToolbar.querySelector(`#${CONTROL}`)?.remove();
        }
        previousAccordion = accordion;
        previousToolbar = toolbar;
        if (!toolbar || !accordion || !document.getElementById('schooling')) {
            toolbar?.querySelector(`#${CONTROL}`)?.remove();
            accordion?.querySelectorAll(`.${HIDDEN}`).forEach(panel => panel.classList.remove(HIDDEN));
            return;
        }

        const select = toolbar.querySelector(`#${CONTROL}`) || createControl(toolbar);
        if (!buildingIndex) {
            setOptions(select, [], failed ? 'Erweiterungen nicht geladen' : 'Erweiterungen werden geladen …');
            select.disabled = true;
            if (failed) select.title = 'API-Abfrage fehlgeschlagen. Bitte die Schule neu laden.';
            else loadBuildings();
            return;
        }

        const headings = accordion.querySelectorAll(HEADING);
        const available = new Set();
        for (const heading of headings) {
            const extensions = buildingIndex.get(heading.getAttribute('building_id'));
            if (extensions) for (const extension of extensions) available.add(extension);
        }
        // Keep a selected filter when the game temporarily replaces its list.
        if (selected) available.add(selected);
        const values = [...available].sort(collator.compare);
        setOptions(select, values, 'Alle Erweiterungen');
        select.disabled = values.length === 0;

        for (const heading of headings) {
            const extensions = buildingIndex.get(heading.getAttribute('building_id'));
            heading.parentElement.classList.toggle(HIDDEN, Boolean(selected) && !extensions?.has(selected));
        }
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            sync();
        });
    }

    const style = document.createElement('style');
    style.textContent = `.${HIDDEN}{display:none!important;}`;
    document.head.append(style);

    // Observe structure changes, not classes or styles used by the game's own filters.
    // Ignore changes inside the dropdown itself, and unrelated changes outside the school UI.
    const roots = '#accordion, #btn-group-building-select, #schooling';
    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.target.nodeType === 1 && record.target.closest(`#${CONTROL}`)) continue;
            if (record.target.nodeType === 1 && record.target.closest('#accordion, #btn-group-building-select')) {
                schedule();
                return;
            }
            for (const node of [...record.addedNodes, ...record.removedNodes]) {
                if (node.nodeType === 1 && (node.matches(roots) || node.querySelector(roots))) {
                    schedule();
                    return;
                }
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
})();
