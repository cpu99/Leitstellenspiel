import { tableSorting } from '../sort-definitions.js';
import { fmt, esc } from '../../core/utils.js';
import { savePersonnelDefaults } from '../../core/storage.js';
import { effectiveBuildingType, effectiveBuildingName } from '../../core/building-data.js';
import { table, hrefB, personnelSelect } from '../tables.js';

export function createPersonnelViews({ state, actionManager, personnelManager, pageRows, render }) {
    const { personnelDefault, personnelDesiredTarget, personnelTargetInputValue, personnelAvailableTypes,
        personnelRows, personnelPremium, personnelPrepare, personnelConfirm } = personnelManager;

    function personnelDefaultsView() {
        const types = personnelAvailableTypes();

        const disabled =
              state.writing ||
              state.loading ||
              Boolean(state.personnelPending);

        return `
        <details
            id="lssstat-personnel-defaults"
            class="personnel-defaults"
            ${state.personnelDefaultsOpen ? 'open' : ''}
        >
            <summary>
                ⚙ Standard-Personalstärken
            </summary>

            <div class="personnel-defaults-content">

                <div class="muted"
                    style="margin-bottom:12px;font-size:14px">

                    Hinterlege für jeden Gebäudetyp
                    eine gewünschte Personalstärke.
                    Die Werte werden automatisch übernommen.

                    Das Speichern verändert keine Wachen
                    und startet keine Personalwerbung.

                </div>

                <div class="personnel-defaults-table">

                    ${table(
            [
                ['Gebäudetyp'],
                ['Personal-Soll']
            ],

            types.map(([id, name]) => `
                            <tr>
                                <td>${esc(name)}</td>

                                <td>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        data-personnel-default="${esc(id)}"
                                        value="${personnelDefault(id)}"
                                        ${disabled ? 'disabled' : ''}
                                    >
                                </td>
                            </tr>
                        `).join(''),

            ['70%', '30%']
        )}

                </div>

                <div class="personnel-defaults-footer">

                    <button
                        id="lssstat-personnel-defaults-save"
                        class="primary"
                        ${disabled ? 'disabled' : ''}
                    >
                        Standardwerte speichern
                    </button>

                    <span class="muted"
                        style="font-size:14px">

                        Dauerhaft in Tampermonkey gespeichert

                    </span>

                </div>

            </div>

        </details>
    `;
    }

    function personnelTargetSummary(plan) {
        const groups = new Map();

        for (const id of plan.ids) {
            const station = state.data.byBuilding.get(id);

            if (!station) continue;

            const target = plan.targets[id];
            const key =`${effectiveBuildingType(station)}:${target}`;

            if (!groups.has(key)) {
                groups.set(key, {
                    name: effectiveBuildingName(station),
                    target,
                    count: 0
                });
            }

            groups.get(key).count++;
        }

        return table(
            [
                ['Gebäudetyp'],
                ['Anzahl Wachen', true],
                ['Neues Soll', true]
            ],

            [...groups.values()]
            .sort((a, b) =>
                  a.name.localeCompare(b.name, 'de') ||
                  a.target - b.target
                 )
            .map(g => `
                <tr>
                    <td>${esc(g.name)}</td>
                    <td class="num">${fmt(g.count)}</td>
                    <td class="num">${fmt(g.target)}</td>
                </tr>
            `).join(''),

            ['50%', '25%', '25%']
        );
    }

    function personnelView() {
        const rows = personnelRows();

        const validTarget =
              state.personnelTarget === null ||
              (
                  Number.isSafeInteger(state.personnelTarget) &&
                  state.personnelTarget > 0
              );

        const needTarget = rows.filter(s =>
                                       validTarget &&
                                       s.personalTarget !== personnelDesiredTarget(s)
                                      );

        const needAuto = rows.filter(s =>
                                     s.hiringAutomatic === false &&
                                     Number(s.personalTarget) > 0
                                    );

        const premium = personnelPremium();

        const disabled =
              state.writing ||
              state.loading ||
              state.pending ||
              state.personnelPending ||
              state.writeNeedsRefresh ||
              actionManager.singleBusy;

        const types = personnelAvailableTypes();

        const centers = state.data.centers
        .slice()
        .sort((a, b) =>
              a.name.localeCompare(b.name, 'de')
             )
        .map(c => [c.id, c.name]);

        const sorting = tableSorting(state, 'personnel');
        const { items, pageCtl } = pageRows(sorting.rows(rows));

        const pending = state.personnelPending;

        return `
            <h3>Personalverwaltung</h3>

            <div class="notice">
                Personalziel und automatische Werbung
                für einzelne oder mehrere Wachen verwalten.
                Die Änderungen werden nach jeder Aktion
                vom Server überprüft.
            </div>
            ${personnelDefaultsView()}

            <div class="toolbar" style="margin:12px 0">
                <label>
                    Leitstellenbereich:
                    ${personnelSelect(
            'lssstat-personnel-center',
            state.personnelCenter,
            [['all', 'Alle Leitstellen'], ...centers]
        )}
                </label>

                <label>
                    Gebäudetyp:
                    ${personnelSelect(
            'lssstat-personnel-type',
            state.personnelType,
            [['all', 'Alle Gebäudetypen'], ...types]
        )}
                </label>

                <label>
                    Anzeigen:
                    ${personnelSelect(
            'lssstat-personnel-filter',
            state.personnelFilter,
            [
                ['all', 'Alle Wachen'],
                ['different', 'Soll weicht vom Zielwert ab'],
                ['missing', 'Kein Personal-Soll'],
                ['under', 'Personal unter aktuellem Soll'],
                ['noauto', 'Automatische Werbung aus']
            ]
        )}
                </label>
            </div>

            <div class="toolbar" style="margin:12px 0">
                <label>
    Gewünschtes Personal-Soll:

    <input
        id="lssstat-personnel-target"
        type="number"
        min="1"
        step="1"
        value="${esc(personnelTargetInputValue())}"
        placeholder="Je Typ"
        style="width:110px"
    >
</label>

<button
    id="lssstat-personnel-use-defaults"
    ${disabled || state.personnelTarget === null
            ? 'disabled' : ''}
>
    Standardwerte
</button>

                <button
                    id="lssstat-personnel-bulk-target"
                    ${disabled || !validTarget ||
            !needTarget.length ? 'disabled' : ''}
                >
                    ${fmt(needTarget.length)}
                    Personalziele anpassen
                </button>

                <button
                    id="lssstat-personnel-bulk-auto"
                    ${disabled || premium !== true ||
            !needAuto.length ? 'disabled' : ''}
                >
                    ${fmt(needAuto.length)}
                    automatische Werbungen starten
                </button>

<label>
    Werbedauer:
    ${personnelSelect(
            'lssstat-personnel-phase',
            state.personnelPhase,
            [
                ['1', '1 Tag'],
                ['2', '2 Tage'],
                ['3', '3 Tage']
            ]
        )}
</label>

<button
    id="lssstat-personnel-bulk-phase"
    ${disabled || !rows.some(s =>
                             s.hiringAutomatic === false &&
                             s.hiringPhase === 0
                            ) ? 'disabled' : ''}
>
    Werbephase bei ${fmt(rows.filter(s =>
                                     s.hiringAutomatic === false &&
                                     s.hiringPhase === 0
                                    ).length)} Wachen starten
</button>

            </div>

            <div class="notice">
                <b>${fmt(rows.length)}</b> Wachen gefunden ·
                <b>${fmt(needTarget.length)}</b>
                abweichende Personalziele ·
                <b>${fmt(needAuto.length)}</b>
                Wachen mit Soll, aber ohne Werbeautomatik.

                <div class="muted"
                    style="font-size:14px;margin-top:6px">
                    Premium:
                    ${premium === true
            ? 'Aktiv'
        : premium === false
            ? 'Nicht aktiv'
        : 'Nicht ermittelbar'}
                    · Die Massenaktionen gelten für alle
                    gefilterten Wachen, nicht nur die aktuelle Seite.
                </div>
            </div>

            ${state.personnelMessage ? `
                <div class="notice">
                    ${esc(state.personnelMessage)}
                </div>
            ` : ''}

            ${pending ? `
                <div class="confirmbox">
                    <h3>Personaländerungen bestätigen</h3>

                    <p>
                        ${pending.action === 'target'
            ? `Personal-Soll von
   <b>${fmt(pending.ids.length)}</b>
   Wachen entsprechend den ausgewählten
   Zielwerten anpassen.`
    : pending.action === 'auto'
            ? `Automatische Werbung bei
           <b>${fmt(pending.ids.length)}</b>
           Wachen einschalten.`
        : `Manuelle Personalwerbung für
           <b>${fmt(pending.ids.length)}</b>
           Wachen für
           <b>${pending.value} Tage</b> starten.`}
                               </p>
                               ${pending.action === 'target'
            ? personnelTargetSummary(pending)
        : ''}

                    <p class="muted">
                        Die Auswahl ist eingefroren.
                        Bereits passende Serverzustände
                        werden übersprungen.
                    </p>

                    <div class="actions">
                        <button id="lssstat-personnel-cancel">
                            Abbrechen
                        </button>

                        <button
                            class="primary"
                            id="lssstat-personnel-confirm"
                        >
                            Änderungen durchführen
                        </button>
                    </div>
                </div>
            ` : ''}

            ${table(
            [
                ['Wache'],
                ['Gebäudetyp'],
                ['Personal Ist / Soll', true],
                ['Werbung'],
                ['Aktionen']
            ],

            items.map(s => {
                const target = s.personalTarget;
                const phase = s.hiringPhase;

                return `
                        <tr>
                            <td>${hrefB(s)}</td>

                            <td>${esc(effectiveBuildingName(s))}</td>

                            <td class="num">
                                ${fmt(s.personal)} /
                                ${target == null
                    ? '—'
                : fmt(target)}
                            </td>

                            <td>
                                ${s.hiringAutomatic === true
                    ? 'Automatisch'
                : s.hiringAutomatic === false
                    ? 'Nicht automatisch'
                : 'Unbekannt'}

                                <div class="muted"
                                    style="font-size:14px">
                                    Phase:
                                    ${phase == null
                    ? '—'
                : esc(phase)}
                                </div>
                            </td>

                            <td>
                                <div class="actions">
                                    <button
    data-person-target="${esc(s.id)}"

    ${disabled ||
                    !validTarget ||
                    s.personalTarget === personnelDesiredTarget(s)
                    ? 'disabled' : ''}

    title="Personal-Soll auf ${fmt(personnelDesiredTarget(s))} setzen"
>
    Soll auf ${fmt(personnelDesiredTarget(s))}
</button>

                                    <button
                                        data-person-auto="${esc(s.id)}"
                                        ${disabled ||
                    premium !== true ||
                    s.hiringAutomatic !== false ||
                    !(Number(s.personalTarget) > 0)
                    ? 'disabled' : ''}
                                    >
                                        Automatik starten
                                    </button>

<button
    data-person-phase="${esc(s.id)}"
    ${disabled ||
                    s.hiringAutomatic !== false ||
                    s.hiringPhase !== 0
                    ? 'disabled' : ''}
>
    ${state.personnelPhase} Tage werben
</button>

                                </div>
                            </td>
                        </tr>
                    `;
            }).join(''),

            ['26%', '18%', '16%', '16%', '24%'],
            'lssstat-personnel-table', sorting
        )}

            ${pageCtl}
        `;
    }


    function bindPersonnel(c) {
        // ==========================================
        // STANDARD-PERSONALSTÄRKEN
        // ==========================================

        // Aufgeklappten Zustand während eines
        // erneuten Renderings beibehalten.

        c.querySelector('#lssstat-personnel-defaults')
            ?.addEventListener('toggle', event => {
            if (event.target.isConnected) state.personnelDefaultsOpen = event.target.open;
        });


        // Standardwerte dauerhaft speichern

        c.querySelector('#lssstat-personnel-defaults-save')
            ?.addEventListener('click', () => {

            if (
                state.writing ||
                state.loading ||
                state.personnelPending
            ) return;

            const defaults = {
                ...state.personnelDefaults
            };

            const inputs = [
                ...c.querySelectorAll(
                    '[data-personnel-default]'
                )
            ];

            for (const input of inputs) {
                const id =
                      input.dataset.personnelDefault;

                const value =
                      Number(input.value);

                if (
                    !Number.isSafeInteger(value) ||
                    value <= 0
                ) {
                    input.setCustomValidity(
                        'Bitte eine positive ganze Zahl eingeben.'
                    );

                    input.reportValidity();
                    input.setCustomValidity('');

                    return;
                }

                defaults[id] = value;
            }

            try {
                savePersonnelDefaults(defaults);
            } catch (error) {
                alert(
                    'Standardwerte konnten nicht gespeichert werden: ' +
                    error.message
                );

                return;
            }

            state.personnelDefaults = defaults;

            // Nach dem Speichern wieder die
            // Standardwerte verwenden.
            state.personnelTarget = null;
            state.personnelPending = null;

            state.personnelDefaultsOpen = false;
            state.page = 0;

            state.personnelMessage =
                'Standard-Personalstärken wurden gespeichert.';

            render();
        });


        // Manuelle Überschreibung zurücksetzen

        c.querySelector('#lssstat-personnel-use-defaults')
            ?.addEventListener('click', () => {

            if (
                state.writing ||
                state.loading ||
                state.personnelPending
            ) return;

            state.personnelTarget = null;
            state.personnelPending = null;
            state.personnelMessage = '';
            state.page = 0;

            render();
        });

        // ==========================================
        // PERSONALVERWALTUNG – INTERAKTIONEN
        // ==========================================

        for (const [selector, property] of [
            ['#lssstat-personnel-center', 'personnelCenter'],
            ['#lssstat-personnel-type', 'personnelType'],
            ['#lssstat-personnel-filter', 'personnelFilter']
        ]) {
            c.querySelector(selector)
                ?.addEventListener('change', event => {

                state[property] = event.target.value;

                // Beim Wechsel des Gebäudetyps
                // automatisch dessen Standardwert laden.
                if (property === 'personnelType') {
                    state.personnelTarget = null;
                    state.personnelMessage = '';
                }

                state.page = 0;
                state.personnelPending = null;

                render();
            });
        }

        c.querySelector('#lssstat-personnel-target')
            ?.addEventListener('change', event => {

            const raw = event.target.value.trim();

            const value = raw === ''
            ? null
            : Number(raw);

            if (
                value !== null &&
                (
                    !Number.isSafeInteger(value) ||
                    value <= 0
                )
            ) {
                state.personnelMessage =
                    'Personalziel muss eine positive ganze Zahl sein.';

                render();
                return;
            }

            state.personnelTarget = value;
            state.personnelMessage = '';
            state.personnelPending = null;
            state.page = 0;

            render();
        });

        // Gewünschte Werbedauer ändern
        c.querySelector('#lssstat-personnel-phase')
            ?.addEventListener('change', event => {
            state.personnelPhase =
                Number(event.target.value);

            state.personnelPending = null;
            render();
        });

        // Manuelle Werbephase für alle gefilterten
        // geeigneten Wachen vorbereiten
        c.querySelector('#lssstat-personnel-bulk-phase')
            ?.addEventListener('click', () => {
            personnelPrepare(
                'phase',
                personnelRows().map(s => s.id)
            );
        });

        // Einzelne manuelle Werbephase starten
        c.querySelectorAll('[data-person-phase]')
            .forEach(button => {
            button.onclick = () => {
                personnelPrepare(
                    'phase',
                    [button.dataset.personPhase]
                );
            };
        });


        c.querySelector('#lssstat-personnel-bulk-target')
            ?.addEventListener('click', () => {
            personnelPrepare(
                'target',
                personnelRows().map(s => s.id)
            );
        });

        c.querySelector('#lssstat-personnel-bulk-auto')
            ?.addEventListener('click', () => {
            personnelPrepare(
                'auto',
                personnelRows().map(s => s.id)
            );
        });

        // Einzelaktionen pro Wache
        c.querySelectorAll('[data-person-target]')
            .forEach(button => {
            button.onclick = () => {
                personnelPrepare(
                    'target',
                    [button.dataset.personTarget]
                );
            };
        });

        c.querySelectorAll('[data-person-auto]')
            .forEach(button => {
            button.onclick = () => {
                personnelPrepare(
                    'auto',
                    [button.dataset.personAuto]
                );
            };
        });

        // Bestätigungsdialog
        c.querySelector('#lssstat-personnel-confirm')
            ?.addEventListener('click', personnelConfirm);

        c.querySelector('#lssstat-personnel-cancel')
            ?.addEventListener('click', () => {
            state.personnelPending = null;
            render();
        });

    }
    return { personnelView, bindPersonnel };
}
