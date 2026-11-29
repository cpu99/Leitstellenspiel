import { effectiveBuildingName } from '../../core/building-data.js';
import { fmt, low, esc } from '../../core/utils.js';
import { hrefB, table } from '../tables.js';
import * as Statistics from '../../modules/statistics.js';
import { extStatus } from '../../modules/statistics.js';

// HTML und Ereignisse der Erweiterungsverwaltung; keine Netzwerkzugriffe.
export function createExtensionViews({ state, pageRows, detailFilters, render, clearSearch, extensionManager, readOnly = false }) {
    const selectedExtensions = () => Statistics.selectedExtensions(state.data, state.center);
    const extGroups = () => Statistics.extGroups(state.data, state.center);
    const { beginWrite, executeWrites } = extensionManager ?? {};

    // ==========================================
    // LEITSTELLENFILTER
    // ==========================================

    function centerSelect() {
        return `
     <div
class="toolbar"
style="margin:10px 0"
>
    <label for="lssstat-center">
        Leitstellenbereich:
            </label>

<select id="lssstat-center">
    <option value="all">
        Alle Leitstellenbereiche
            </option>

${state.data.centers
            .slice()
            .sort((a, b) =>
                  a.name.localeCompare(b.name, 'de')
                 )
            .map(c => `
             <option
               value="${esc(c.id)}"
               ${c.id === state.center
                 ? 'selected' : ''}
             >${esc(c.name)}</option>
           `).join('')}
</select>

<span class="muted">
    Aktiviert / Gekauft
(im Bau zählt als gekauft)
</span>
</div>
`;
    }



    // ==========================================
    // ERWEITERUNGSÜBERSICHT
    // ==========================================

    function extOverview() {
        const groups = extGroups();
        const q = low(state.search.trim());
        const orgs = new Map();

        for (const g of groups) {
            const items = g.items.filter(x =>
                                         !q ||
                                         [
                x.caption,
                x.org,
                x.familyName
            ].some(t => low(t).includes(q))
                                        );

            if (!items.length) continue;

            if (!orgs.has(g.org)) {
                orgs.set(g.org, []);
            }

            orgs.get(g.org).push({
                ...g,
                items
            });
        }

        let body = '';

        for (const [org, gs] of orgs) {
            const all = gs.flatMap(g => g.items);

            const active = all.reduce(
                (s, x) => s + x.active,
                0
            );

            const bought = all.reduce(
                (s, x) => s + x.bought,
                0
            );

            const opened =
                  state.openE.has('org:' + org);

            body += `
       <tr>
    <td>
    <button
class="linkbtn"
data-expand="org:${esc(org)}"
>
    ${opened ? '▾' : '▸'} ${esc(org)}
</button>
</td>

<td class="num">
    <b>${fmt(active)} / ${fmt(bought)}</b>
        </td>
${readOnly ? '' : '<td></td>'}
</tr>
`;

            if (!opened) continue;

            for (const g of gs) {
                const a = g.items.reduce(
                    (s, x) => s + x.active,
                    0
                );

                const b = g.items.reduce(
                    (s, x) => s + x.bought,
                    0
                );

                const key = 'family:' + g.key;
                const open = state.openE.has(key);

                body += `
         <tr class="subrow">
             <td class="indent">
                 <button
class="linkbtn"
data-expand="${esc(key)}"
>
    ${open ? '▾' : '▸'}
${esc(g.name)}
</button>
</td>

<td class="num">
    ${fmt(a)} / ${fmt(b)}
</td>
${readOnly ? '' : '<td></td>'}
</tr>
`;


                if (open) {
                    for (const x of g.items.sort(
                        (a, b) => b.bought - a.bought
                    )) {
                        const canActivate = x.sites.filter(
                            s =>
                            s.available &&
                            !s.enabled &&
                            Number.isInteger(s.metaIndex)
                        ).length;

                        const canDeactivate = x.sites.filter(
                            s =>
                            s.available &&
                            s.enabled &&
                            Number.isInteger(s.metaIndex)
                        ).length;

                        const locked =
                              state.writing ||
                              state.writeNeedsRefresh ||
                              state.pending !== null;

                        body += `
            <tr>
        <td style="padding-left:45px!important">
            <button
class="linkbtn"
data-extension="${esc(x.key)}"
>
    ↳ ${esc(x.caption)}
</button>
</td>

<td class="num">
    ${fmt(x.active)} / ${fmt(x.bought)}
</td>

${readOnly ? '' : `
<td>
        <div class="actions">
            <button
data-row-bulk="activate"
data-row-extension="${esc(x.key)}"
${locked || !canActivate
                            ? 'disabled' : ''}
>
    Alle aktivieren
    (${fmt(canActivate)})
        </button>

<button
data-row-bulk="deactivate"
data-row-extension="${esc(x.key)}"
class="danger"
${locked || !canDeactivate
                            ? 'disabled' : ''}
>
    Alle deaktivieren
    (${fmt(canDeactivate)})
        </button>
</div>
</td>
`}
</tr>
`;
                    }
                }

            }
        }


        return centerSelect() + `
    <div class="notice">
        Gezählt werden gekaufte Erweiterungen.
        Nur verfügbare und eingeschaltete Erweiterungen
        gelten als aktiviert.${readOnly ? '' : ' Änderungen erfolgen ausschließlich nach Bestätigung.'}
            </div>
` + table(
            [
                ['Organisation / Gebäudetyp / Erweiterung'],
                ['Aktiviert / Gekauft', true],
                ...(!readOnly ? [['Aktionen']] : [])
            ],
            body,
            readOnly ? ['75%', '25%'] : ['42%', '17%', '41%']
        );

    }

    // ==========================================
    // ERWEITERUNGSDETAILS
    // ==========================================

    function extDetail() {
        const ex = selectedExtensions().find(
            x => x.key === state.detail.id
        );

        if (!ex) {
            return centerSelect() + `
       <button id="lssstat-back">
           ← Zurück
               </button>

<div class="notice">
    Keine Einträge im gewählten Leitstellenbereich.
        </div>
`;
        }

        const q = low(state.search.trim());

        const rows = ex.sites
        .map(s => ({
            ...s,
            st: state.data.byBuilding.get(s.buildingId)
        }))
        .filter(x => {
            const status = extStatus(x);

            const matchesStatus =
                  state.detailStatus === 'all' ||
                  (state.detailStatus === 'active' &&
                   status === 'Aktiv') ||
                  (state.detailStatus === 'inactive' &&
                   status === 'Deaktiviert') ||
                  (state.detailStatus === 'construction' &&
                   status === 'Im Bau');

            const matchesSearch =
                  !q ||
                  [
                      x.st?.name,
                      x.st ? effectiveBuildingName(x.st) : null,
                      status,
                      x.buildingId
                  ].some(v => low(v).includes(q));

            return matchesStatus && matchesSearch;
        });

        rows.sort((a, b) => {
            if (state.detailSort === 'status') {
                return extStatus(a).localeCompare(
                    extStatus(b),
                    'de'
                );
            }

            return (a.st?.name || '').localeCompare(
                b.st?.name || '',
                'de'
            );
        });


        const { items, pageCtl } = pageRows(rows);

        const inactive = ex.sites.filter(
            s => s.available && !s.enabled
        ).length;

        const active = ex.sites.filter(
            s => s.available && s.enabled
        ).length;

        const buttons = `
     <div
class="toolbar"
style="margin:10px 0"
>
    ${state.writeNeedsRefresh
        ? `
           <span class="notice">
             Nach Änderungen zuerst Daten neu laden.
           </span>
         `
         : ''}

<button
data-bulk="activate"
${inactive &&
              !state.writing &&
              !state.writeNeedsRefresh
        ? '' : 'disabled'}
>
    Alle deaktivierten aktivieren
    (${fmt(inactive)})
        </button>

<button
data-bulk="deactivate"
class="danger"
${active &&
              !state.writing &&
              !state.writeNeedsRefresh
        ? '' : 'disabled'}
>
    Alle aktiven deaktivieren
    (${fmt(active)})
        </button>
</div>
`;

        const body = items.map(x => `
     <tr>
            <td>
            ${x.st
                               ? hrefB(x.st)
                               : esc(x.buildingId)}
</td>

<td>
    ${esc(x.st ? effectiveBuildingName(x.st) : 'Unbekannt')}
</td>

<td>
    <span class="stat">
        ${extStatus(x)}
</span>
</td>

${readOnly ? '' : `
<td>
    <div class="actions">
        ${x.available ? `
             <button
               data-single="${esc(x.buildingId)}"
               data-target="${x.enabled ? 'off' : 'on'}"
               ${x.metaIndex === null ||
                               state.writing ||
                               state.writeNeedsRefresh
                               ? 'disabled'
                               : ''}
             >
               ${x.enabled
                               ? 'Deaktivieren'
                               : 'Aktivieren'}
             </button>
           ` : 'Im Bau'}
</div>
</td>
`}
</tr>
`).join('');

        return centerSelect() + `
     <button id="lssstat-back">
         ← Zurück zu Erweiterungen
             </button>

<h3>
             ${esc(ex.caption)} –
             ${fmt(ex.active)} aktiviert /
                 ${fmt(ex.bought)} gekauft
                     </h3>

${readOnly ? '' : buttons}
${detailFilters('extension')}
${table(
            [
                ['Wache'],
                ['Gebäudetyp'],
                ['Status'],
                ...(!readOnly ? [['Aktion']] : [])
            ],
            body,
            readOnly ? ['45%', '35%', '20%'] : ['35%', '25%', '18%', '22%']
        )}

${pageCtl}
`;
    }

    function writeDialog() {
        if (readOnly) return '';
        const p = state.pending;

        if (!p) return '';

        return `
     <div class="confirmbox">
         <h3>${esc(p.description)}</h3>

<p>
             ${fmt(p.ready.length)}
Erweiterungen werden
${p.target ? 'aktiviert' : 'deaktiviert'}.
    </p>

${p.blocked ? `
         <p class="notice">
           ${fmt(p.blocked)} Einträge können wegen
           fehlender eindeutiger Zuordnung nicht
           geändert werden.
         </p>
       ` : ''}

<p class="muted">
    Der Schreib-Endpunkt schaltet den Zustand um.
    Nur fertiggestellte Erweiterungen mit
    abweichendem Status werden ausgewählt.
    Nach der Änderung müssen die Daten
    aktualisiert und kontrolliert werden.
        </p>

<div class="actions">
    <button id="lssstat-write-cancel">
        Zurück
</button>

<button
id="lssstat-write-confirm"
class="primary"
${p.ready.length ? '' : 'disabled'}
>
    ${fmt(p.ready.length)}
Änderungen bestätigen
    </button>
</div>
</div>
`;
    }

    function bindExtensions(c) {
        // Erweiterungen aufklappen
        c.querySelectorAll('[data-expand]')
            .forEach(b => {
            b.onclick = () => {
                const k = b.dataset.expand;

                if (state.openE.has(k)) {
                    state.openE.delete(k);
                } else {
                    state.openE.add(k);
                }

                render();
            };
        });

        // Erweiterung öffnen
        c.querySelectorAll('[data-extension]')
            .forEach(b => {
            b.onclick = () => {
                state.detail = {
                    kind: 'extension',
                    id: b.dataset.extension
                };

                state.page = 0;
                clearSearch();
                state.detailStatus = 'all';
                state.detailSort = 'name';
                render();
            };
        });

        // Leitstellenfilter
        c.querySelector('#lssstat-center')
            ?.addEventListener('change', e => {
            state.center = e.target.value;
            state.page = 0;
            state.pending = null;
            render();
        });

        if (readOnly) return;

        const ex =
              state.detail?.kind === 'extension'
        ? selectedExtensions().find(
            x => x.key === state.detail.id
        )
        : null;

        // Sammelaktionen direkt in der Erweiterungsübersicht
        c.querySelectorAll('[data-row-bulk]').forEach(button => {
            button.onclick = () => {
                if (
                    state.writing ||
                    state.writeNeedsRefresh ||
                    state.pending
                ) {
                    return;
                }

                const extension = selectedExtensions().find(
                    x => x.key === button.dataset.rowExtension
                );

                if (!extension) {
                    console.warn(
                        '[LSS Statistik] Erweiterung nicht gefunden'
                    );
                    return;
                }

                const activate =
                      button.dataset.rowBulk === 'activate';

                beginWrite(
                    extension.sites,
                    activate,
                    `${extension.caption}: Alle ${
                activate ? 'aktivieren' : 'deaktivieren'
                    }`
        );
            };
        });

        // Sammelaktionen vorbereiten
        c.querySelectorAll('[data-bulk]')
            .forEach(b => {
            b.onclick = () => {
                if (!ex) return;

                const activate =
                      b.dataset.bulk === 'activate';

                beginWrite(
                    ex.sites,
                    activate,
                    `${ex.caption}: Alle ${
             activate
                    ? 'aktivieren'
                    : 'deaktivieren'
                    }`
         );
            };
        });

        // Einzelaktionen vorbereiten
        c.querySelectorAll('[data-single]')
            .forEach(b => {
            b.onclick = () => {
                if (!ex) return;

                beginWrite(
                    ex.sites.filter(
                        s =>
                        s.buildingId === b.dataset.single
                    ),
                    b.dataset.target === 'on',
                    `Einzeländerung: ${ex.caption}`
         );
            };
        });

        c.querySelector('#lssstat-write-confirm')
            ?.addEventListener(
            'click',
            executeWrites
        );

        c.querySelector('#lssstat-write-cancel')
            ?.addEventListener('click', () => {
            state.pending = null;
            render();
        });

    }

    return { extOverview, extDetail, writeDialog, bindExtensions };
}
