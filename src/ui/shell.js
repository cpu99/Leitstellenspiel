import { fmt } from '../core/utils.js';

// Restzeit aus tatsächlicher Laufzeit und abgeschlossenen Arbeitseinheiten.
export function estimatedRemaining(batch, now=Date.now()) {
    if(!batch || batch.phase!=='running')return '';
    const done=batch.changed+batch.skipped+batch.errors;
    if(done>=batch.total)return 'Restzeit: < 1 Sek.';
    if(!Number.isFinite(batch.startedAt)||done<2||now<=batch.startedAt)return 'Restzeit: wird ermittelt …';
    const seconds=Math.max(1,Math.ceil((now-batch.startedAt)/1000/done*(batch.total-done)));
    const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
    return 'Restzeit: ca. '+(h?h+' Std. '+m+' Min.':m?m+' Min. '+s+' Sek.':s+' Sek.');
}
// Nur Darstellung: Der ActionManager zählt bestätigte Ergebnisse.
export function batchProgressView(batch, stopping = false, now=Date.now()) {
    if (!batch) return null;
    const processed = batch.changed + batch.skipped + batch.errors;
    const percent = batch.total ? Math.min(100, Math.floor(processed / batch.total * 100)) : 0;
    const phase = stopping && batch.phase === 'running' ? 'stopping' : batch.phase;
    const status = {
        preparing: 'Wird vorbereitet', running: 'Läuft',
        stopping: 'Stopp nach aktueller Anfrage', done: 'Fertig',
        aborted: 'Abgebrochen', error: 'Fehler – Daten vollständig neu laden'
    }[phase];
    return {
        phase, processed, percent,
        title: `${batch.label} · ${status}`,
        count: `${fmt(processed)} / ${fmt(batch.total)} (${percent} %)`,
        changed: `${fmt(batch.changed)} geändert`,
        skipped: `${fmt(batch.skipped)} übersprungen`,
        errors: `${fmt(batch.errors)} Fehler`,
        eta: phase==='running'?estimatedRemaining(batch,now):'',
        unit: batch.unit??'',
        detail: batch.detail??''
    };
}

export function createShell({ css, state, render, load, exportCSV, onSearchChange, title = 'LSS Statistik-Dashboard' }) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);

    // ==========================================
    // BENUTZEROBERFLÄCHE
    // ==========================================

    const launcher = document.createElement('button');
    launcher.id = 'lssstat-launcher';
    launcher.type = 'button';
    launcher.textContent = '📊 Statistik';

    const navItem = document.createElement('li');
    navItem.id = 'lssstat-nav-item';
    navItem.append(launcher);

    const navbar = document.querySelector(
        '#navbar-main-collapse > ul'
    );

    if (navbar) {
        navbar.append(navItem);
    } else {
        navItem.classList.add('lssstat-fallback');
        document.body.append(navItem);
    }

    const root = document.createElement('section');
    root.id = 'lssstat-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute(
        'aria-label',
        title
    );

    root.innerHTML = `
   <header>
     <h2>📊 ${title}</h2>
     <button id="lssstat-close">✕ Schließen</button>
   </header>

   <div class="toolbar">
     <button class="primary" id="lssstat-load">
       Daten laden / aktualisieren
     </button>

     <button id="lssstat-cancel" disabled>
       Abbrechen
     </button>

     <button id="lssstat-export" disabled>
       CSV exportieren
     </button>

     <input
       id="lssstat-search"
       placeholder="Tabelle durchsuchen ..."
     >

     <span id="lssstat-progress" class="muted">
       Noch nicht geladen
     </span>
     <div id="lssstat-batch-progress" hidden>
       <div class="batch-progress-head">
         <span id="lssstat-batch-title" role="status"></span>
         <span id="lssstat-batch-count"></span>
       </div>
       <progress id="lssstat-batch-bar" max="100" value="0" aria-label="Fortschritt der Massenaktion"></progress>
       <div class="batch-progress-details">
         <span id="lssstat-batch-changed"></span>
         <span id="lssstat-batch-skipped"></span>
         <span id="lssstat-batch-errors"></span>
         <span id="lssstat-batch-unit"></span>
         <span id="lssstat-batch-eta"></span>
         <span id="lssstat-batch-detail"></span>
       </div>
     </div>
   </div>

   <nav class="tabs"></nav>
   <main class="body" id="lssstat-content"></main>
 `;

    document.body.append(root);

    const $ = s => root.querySelector(s);

    function renderBatchProgress() {
        const view = batchProgressView(state.batchProgress, state.writing && state.stopWrite);
        const panel = $('#lssstat-batch-progress');
        panel.hidden = !view;
        $('#lssstat-progress').hidden = Boolean(view);
        if (!view) return;
        panel.dataset.phase = view.phase;
        for (const key of ['title', 'count', 'changed', 'skipped', 'errors', 'unit', 'eta', 'detail']) {
            const el = $(`#lssstat-batch-${key}`);
            if (el && el.textContent !== view[key]) el.textContent = view[key];
        }
        $('#lssstat-batch-bar').value = view.percent;
    }

    const progress = s => {
        $('#lssstat-progress').textContent = s;
        renderBatchProgress();
    };

    const theme = () => {
        root.dataset.theme =
            document.body.classList.contains('dark')
            ? 'dark'
        : 'light';
    };

    const clearSearch = () => {
        state.search = '';
        $('#lssstat-search').value = '';
    };

    launcher.onclick = () => {
        theme();
        root.style.display = 'flex';
        render();
    };

    $('#lssstat-close').onclick = () => {
        root.style.display = 'none';
    };

    $('#lssstat-load').onclick = load;

    $('#lssstat-cancel').onclick = () =>
    state.loadAbort?.abort();

    $('#lssstat-export').onclick = exportCSV;

    $('#lssstat-search').oninput = e => {
        state.search = e.target.value;
        onSearchChange();
        state.page = 0;
        render();
    };

    document.addEventListener('keydown', e => {
        if (
            e.key === 'Escape' &&
            root.style.display === 'flex' &&
            !state.writing
        ) {
            root.style.display = 'none';
        }
    });

    new MutationObserver(theme).observe(
        document.body,
        {
            attributes: true,
            attributeFilter: ['class']
        }
    );

    return { root, $, progress, clearSearch, renderBatchProgress };
}
