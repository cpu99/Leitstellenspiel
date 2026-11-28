export function createShell({ css, state, render, load, exportCSV, onSearchChange }) {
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
        'LSS Statistik-Dashboard'
    );

    root.innerHTML = `
   <header>
     <h2>📊 LSS Statistik-Dashboard</h2>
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
   </div>

   <nav class="tabs"></nav>
   <main class="body" id="lssstat-content"></main>
 `;

    document.body.append(root);

    const $ = s => root.querySelector(s);

    const progress = s =>
    $('#lssstat-progress').textContent = s;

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

    return { root, $, progress, clearSearch };
}
