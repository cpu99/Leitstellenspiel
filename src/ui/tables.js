import { esc, fmt, sorted } from '../core/utils.js';
import { PAGE_ROWS } from '../core/config.js';

export const hrefB = s => `
   <a
     target="_blank"
     rel="noopener"
     href="/buildings/${encodeURIComponent(s.id)}"
   >${esc(s.name)}</a>
 `;

export function table(headers, body, widths = [], tableClass = '', sorting = null) {
        return `
     <div class="tablebox">
        <table class="${esc(tableClass)}">
          <colgroup>
           ${headers.map((_, i) => `
             <col style="width:${
               widths[i] ||
                         (100 / headers.length) + '%'
                         }">
           `).join('')}
         </colgroup>

         <thead>
           <tr>
             ${headers.map(([t, n]) => {
               const sortable = sorting && Object.hasOwn(sorting.columns, t);
               const active = sorting?.selected ?? sorting?.standard;
               const direction = sortable && active?.key === t ? active.direction : null;
               const explicit = sorting?.selected?.key === t;
               return `<th class="${n ? 'num' : ''}"${direction ? ` aria-sort="${direction === 'asc' ? 'ascending' : 'descending'}"` : ''}>
                 ${sortable ? `<button type="button" class="lssstat-sort-header${explicit ? ' selected' : ''}" data-sort-table="${esc(sorting.id)}" data-sort-key="${esc(t)}" title="${esc(t)} sortieren (aufsteigend / absteigend / Standard)">${esc(t)} <span class="lssstat-sort-arrow" aria-hidden="true">${direction === 'asc' ? '▴' : direction === 'desc' ? '▾' : '↕'}</span></button>` : esc(t)}
               </th>`;
             }).join('')}
           </tr>
         </thead>

         <tbody>${body}</tbody>
       </table>
     </div>
   `;
    }


export function detailEntries(o, label) {
        const e = sorted(o);

        if (!e.length) return '—';

        return `
     <details>
       <summary>
         ${esc(label)} (${e.length} Typen)
       </summary>

       ${e.map(([n, v]) => `
         <div>
           ${esc(n)}: <b>${fmt(v)}</b>
         </div>
       `).join('')}
     </details>
   `;
    }

export function buildingLevelView(station) {
        const { level, maxLevel } = station;

        // Gebäude ohne Ausbaustufen
        if (maxLevel === 0) {
            return `
            <span class="muted"
                title="Keine regulären Ausbaustufen">
                —
            </span>
        `;
        }

        // Aktuelle Ausbaustufe unbekannt
        if (level === null) {
            return '—';
        }

        // Maximale Ausbaustufe unbekannt
        if (maxLevel === null) {
            return `
            <span title="Maximalstufe unbekannt">
                ${fmt(level)} / ?
            </span>
        `;
        }

        const complete = level >= maxLevel;

        const percent = Math.max(
            0,
            Math.min(100, level / maxLevel * 100)
        );

        return `
        <div class="level-info"
            title="${fmt(Math.max(0, maxLevel - level))}
                fehlende Ausbaustufen">

            <div class="level-text">
                ${fmt(level)} / ${fmt(maxLevel)}
            </div>

            <div class="level-track">
                <div
                    class="level-fill
                        ${complete ? 'complete' : ''}"
                    style="width:${percent}%"
                ></div>
            </div>

        </div>
    `;
    }

export function personnelSelect(id, value, options) {
        return `
            <select id="${id}">
                ${options.map(([v, label]) => `
                    <option value="${esc(v)}"
                        ${String(v) === String(value)
                              ? 'selected' : ''}>
                        ${esc(label)}
                    </option>
                `).join('')}
            </select>
        `;
    }

export function createPagination(state) {
    function pager(n) {
        const total = Math.max(
            1,
            Math.ceil(n / PAGE_ROWS)
        );

        state.page = Math.max(
            0,
            Math.min(state.page, total - 1)
        );

        const current = state.page + 1;

        // Möglichst zwei Seiten vor und nach
        // der aktuellen Seite anzeigen.
        const start = Math.max(
            1,
            Math.min(current - 2, total - 4)
        );

        const end = Math.min(total, start + 4);

        const numberButton = page => `
        <button
            data-page="${page - 1}"
            class="${page === current ? 'primary' : ''}"
            ${page === current ? 'disabled' : ''}
        >${page}</button>
    `;

        let numbers = '';

        if (start > 1) {
            numbers += numberButton(1);

            if (start > 2) {
                numbers += '<span class="muted">…</span>';
            }
        }

        for (let page = start; page <= end; page++) {
            numbers += numberButton(page);
        }

        if (end < total) {
            if (end < total - 1) {
                numbers += '<span class="muted">…</span>';
            }

            numbers += numberButton(total);
        }

        return `
        <div class="pager">
            <button
                data-step="-1"
                ${current === 1 ? 'disabled' : ''}
            >← Zurück</button>

            ${numbers}

            <button
                data-step="1"
                ${current === total ? 'disabled' : ''}
            >Weiter →</button>
        </div>
    `;
    }


    function pageRows(rows) {
        const pageCtl = pager(rows.length);

        return {
            items: rows.slice(
                state.page * PAGE_ROWS,
                (state.page + 1) * PAGE_ROWS
            ),
            pageCtl
        };
    }

    return { pageRows };
}
