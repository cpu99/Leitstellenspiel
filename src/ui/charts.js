import { COLORS, MIN_CHART_COUNT } from '../core/config.js';
import { esc, fmt } from '../core/utils.js';

    function arcPath(a, b) {
        const r = 88;
        const cx = 110;
        const cy = 110;

        const pos = t => [
            cx + r * Math.cos(t),
            cy + r * Math.sin(t)
        ];

        const start =
              a * 2 * Math.PI - Math.PI / 2;

        const end =
              b * 2 * Math.PI - Math.PI / 2;

        const p1 = pos(start);
        const p2 = pos(end);

        return `
     M ${cx} ${cy}
     L ${p1[0]} ${p1[1]}
     A ${r} ${r} 0 ${b - a > .5 ? 1 : 0} 1
       ${p2[0]} ${p2[1]}
     Z
   `;
    }

export function createCharts({ state, root, chartData }) {
    function chart(org, kind) {
        const rows = chartData(org, kind);

        const total = rows.reduce(
            (s, r) => s + r.n,
            0
        );

        if (!total) {
            return `
       <section class="chart">
         <h3>${esc(org)}</h3>
         Keine Einträge
       </section>
     `;
        }

        let start = 0;

        const paths = rows.map((r, i) => {
            const a = start;
            start += r.n / total;
            const b = start;

            if (rows.length === 1) {
                return `
         <circle
           class="pie-segment"
           data-slice="${i}"
           cx="110" cy="110" r="88"
           fill="${COLORS[i % COLORS.length]}"
         ></circle>
       `;
            }

            return `
       <path
         class="pie-segment"
         data-slice="${i}"
         d="${arcPath(a, b)}"
         fill="${COLORS[i % COLORS.length]}"
       ></path>
     `;
        }).join('');

        return `
     <section
       class="chart"
       data-chart="${esc(org)}"
     >
       <h3>
         ${esc(org)}
         <span class="muted">
           (${fmt(total)})
         </span>
       </h3>

       <div class="chartrow">
         <svg
           class="pie"
           viewBox="0 0 220 220"
           role="img"
           aria-label="Kreisdiagramm ${esc(org)}"
         >
           ${paths}

           <circle
             cx="110" cy="110" r="51"
             fill="var(--panel)"
             pointer-events="none"
           ></circle>

           <text
             class="pie-center"
             x="110" y="107"
             fill="var(--text)"
             font-size="13"
             text-anchor="middle"
             pointer-events="none"
           >${fmt(total)} gesamt</text>

           <text
             class="pie-value"
             x="110" y="130"
             fill="var(--text)"
             font-size="13"
             text-anchor="middle"
             pointer-events="none"
           ></text>
         </svg>

         <div class="legend">
           ${rows.map((r, i) => `
             <div
               class="legenditem"
               data-slice="${i}"
             >
               <span
                 class="swatch"
                 style="background:${
                   COLORS[i % COLORS.length]
                      }"
               ></span>

               <span>
                 ${esc(r.name)}:
                 <b>
                   ${state.mode === 'relative'
                      ? (100 * r.n / total).toLocaleString(
            'de-DE',
            { maximumFractionDigits: 2 }
        ) + ' %'
                      : fmt(r.n)}
                 </b>

                 ${kind === 'buildingtypes' && r.small
                      ? `
                     <div class="muted">
                       davon ${
                         state.mode === 'relative'
                      ? (100 * r.small / r.n)
                      .toLocaleString('de-DE', {
            maximumFractionDigits: 2
        }) + ' %'
                      : fmt(r.small)
                      } Kleinwachen
                     </div>
                   `
                   : ''}
               </span>
             </div>
           `).join('')}
         </div>
       </div>

       <div class="chart-focus muted">
         Über ein Segment oder die Legende fahren.
       </div>
     </section>
   `;
    }


    function charts() {
        // Nur diese vier Organisationen in Diagrammen anzeigen
        const chartOrgs = [
            'Feuerwehr',
            'Rettungsdienst',
            'Polizei',
            'THW'
        ];

        return `
        <div class="toolbar" style="margin:10px 0">
            <button
                id="lssstat-charts"
                class="${state.charts ? 'primary' : ''}"
            >
                ${state.charts
            ? 'Diagramme ausblenden'
        : 'Kuchendiagramme anzeigen'}
            </button>

            ${state.charts ? `
                <button
                    data-mode="absolute"
                    class="${state.mode === 'absolute'
            ? 'primary' : ''}"
                >
                    Absolut
                </button>

                <button
                    data-mode="relative"
                    class="${state.mode === 'relative'
            ? 'primary' : ''}"
                >
                    Relativ (100 %)
                </button>

                <span class="muted">
                    Unter ${MIN_CHART_COUNT} → Sonstige
                </span>
            ` : ''}
        </div>

        ${state.charts ? `
            <div class="charts">
                ${chartOrgs
            .map(org => chart(org, state.tab))
            .join('')}
            </div>
        ` : ''}
    `;
    }


    function bindCharts() {
        for (
            const node of root.querySelectorAll(
                '[data-chart]'
            )
        ) {
            const rows = chartData(
                node.dataset.chart,
                state.tab
            );

            const total = rows.reduce(
                (s, r) => s + r.n,
                0
            );

            const focus = i => {
                node.querySelectorAll('[data-slice]')
                    .forEach(el => {
                    el.classList.toggle(
                        'active',
                        +el.dataset.slice === i
                    );
                });

                const x = rows[i];

                node.querySelector('.pie-center')
                    .textContent = x
                    ? x.name.slice(0, 18)
                : `${fmt(total)} gesamt`;

                node.querySelector('.pie-value')
                    .textContent = x
                    ? `${fmt(x.n)} · ${
                        (100 * x.n / total).toLocaleString(
                    'de-DE',
                    { maximumFractionDigits: 2 }
                )
            } %`
           : '';

                node.querySelector('.chart-focus')
                    .textContent = x
                    ? `${x.name}: ${fmt(x.n)} (${
                                               (100 * x.n / total).toLocaleString(
                    'de-DE',
                    { maximumFractionDigits: 2 }
                )
            } %)${
    x.small
                    ? ` · davon ${fmt(x.small)} Kleinwachen`
                 : ''
            }`
           : 'Über ein Segment oder die Legende fahren.';
            };

            node.querySelectorAll('[data-slice]')
                .forEach(el => {
                el.onmouseenter = () =>
                focus(+el.dataset.slice);

                el.onmouseleave = () =>
                focus(-1);

                el.onfocus = () =>
                focus(+el.dataset.slice);

                el.onblur = () =>
                focus(-1);
            });
        }
    }

    return { charts, bindCharts };
}
