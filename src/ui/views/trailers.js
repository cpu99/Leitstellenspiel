import { tableSorting } from '../sort-definitions.js';
import { fmt, esc } from '../../core/utils.js';
import { saveTrailerPreferences } from '../../core/storage.js';
import { trailerStatus, trailerPreference } from '../../modules/trailers.js';
import { table, hrefB, personnelSelect } from '../tables.js';

export function createTrailerViews({ state, trailerUI, trailerManager, pageRows, render }) {
    const { trailerAnalysis, trailerFiltered, trailerBlocked, trailerPrepare, trailerConfirm } = trailerManager;
    function trailerLink(v) {
        return v ? `<a target="_blank" rel="noopener" href="/vehicles/${encodeURIComponent(v.id)}">${esc(v.name)}</a>` : '—';
    }

    function trailerCurrent(row) {
        if (row.v.assignment.random === true) return 'Zufällig';
        if (row.v.assignment.random === null) return 'Unbekannt';
        return row.current ? trailerLink(row.current) : row.v.assignment.tow ? `ID ${esc(row.v.assignment.tow)}` : 'Nicht zugewiesen';
    }

    function trailerProposed(row, analysis) {
        if (row.proposal?.random) return 'Zufällig';
        if (row.proposal) return trailerLink(analysis.byId.get(row.proposal.tow));
        if (row.noTow) return 'Kein freies passendes Fahrzeug';
        return row.keep ? 'Beibehalten; Konflikt bei anderem Anhänger' : '—';
    }

    function trailerView() {
        const analysis = trailerAnalysis(state.data);
        const rows = trailerFiltered(analysis);
        const sorting = tableSorting(state, 'trailers', analysis);
        const {items, pageCtl} = pageRows(sorting.rows(rows));
        const disabled = trailerBlocked() || Boolean(trailerUI.pending);
        const lock = disabled ? 'disabled' : '';
        const actionable = rows.filter(r => r.proposal).length;
        const opt = (value,label,selected) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
        const settings = analysis.groups.map(g => {
            const pref = trailerPreference(g, trailerUI.prefs);
            const options = [['off','Nicht prüfen'],...g.options,['any','Beliebiges kompatibles Fahrzeug'],['random','Zufälliges Zugfahrzeug']];
            // Fehlende gespeicherte Typen nicht als auswählbare Fahrzeuge anbieten und nicht still zurücksetzen.
            const unavailable = !options.some(([id]) => id === pref);
            return `<tr><td>${esc(g.org)}</td><td>${esc(g.type)}</td><td class="num">${fmt(g.count)}</td><td>
                <select data-trailer-rule="${esc(g.key)}" ${lock} style="max-width:100%">
                ${unavailable ? opt(pref, 'Gespeicherte Vorgabe derzeit nicht vorhanden', pref).replace('<option ','<option disabled ') : ''}
                ${options.map(([id,label]) => opt(id,label,pref)).join('')}</select></td></tr>`;
        }).join('');
        const counts = [['Anhänger gesamt',analysis.rows.length],['Korrekt',analysis.rows.filter(r=>r.status==='correct').length],
                        ['Korrigierbar',analysis.rows.filter(r=>r.proposal).length],['Ohne freies Zugfahrzeug',analysis.rows.filter(r=>r.noTow).length],
                        ['Nicht geprüft',analysis.rows.filter(r=>r.status==='off').length],['Daten unvollständig',analysis.rows.filter(r=>r.status==='unknown').length]];
        const pending = trailerUI.pending;
        return `<h3>Anhängerzuweisung</h3>
            <div class="notice">Prüfung anhand des geladenen Bestands. Abrollbehälter ausgeschlossen. Änderungen nur nach Bestätigung; belegte Zugfahrzeuge bleiben reserviert.</div>
            ${!Object.keys(state.data.vehicleMeta).length ? '<div class="notice error">Fahrzeugmetadaten fehlen. Bitte Daten erneut laden.</div>' : ''}
            ${trailerUI.message ? `<div class="notice">${esc(trailerUI.message)}</div>` : ''}
            <div class="metrics">${counts.map(([label,n])=>`<div class="metric">${esc(label)}<strong>${fmt(n)}</strong></div>`).join('')}</div>
            <details id="lssstat-trailer-settings" class="personnel-defaults" ${trailerUI.open?'open':''}>
                <summary>⚙ Standard-Zugfahrzeuge</summary><div class="personnel-defaults-content">
                <div class="muted">Nur vorhandene Anhänger und kompatible, im Bestand vorhandene Fahrzeugtypen. Auswahl je Organisation und Anhängertyp.</div>
                ${table([['Organisation'],['Anhängertyp'],['Anzahl',true],['Zugfahrzeug']],settings,['22%','25%','10%','43%'])}
                <div class="personnel-defaults-footer"><button id="lssstat-trailer-save" class="primary" ${lock}>Standardwerte speichern</button></div></div>
            </details>
            <div class="toolbar" style="margin:12px 0">
                <label>Leitstelle: ${personnelSelect('lssstat-trailer-center',trailerUI.center,[['all','Alle Leitstellen'],...state.data.centers.map(c=>[c.id,c.name]).sort((a,b)=>a[1].localeCompare(b[1],'de'))])}</label>
                <label>Anhängertyp: ${personnelSelect('lssstat-trailer-type',trailerUI.type,[['all','Alle Anhänger'],...analysis.groups.map(g=>[g.key,`${g.org} – ${g.type}`])])}</label>
                <label>Status: ${personnelSelect('lssstat-trailer-status',trailerUI.status,[['all','Alle'],...Object.entries(trailerStatus)])}</label>
            </div>
            <div class="notice">${fmt(rows.length)} Treffer · ${fmt(actionable)} korrigierbar (alle gefilterten Seiten)
                <button id="lssstat-trailer-bulk" ${disabled||!actionable?'disabled':''}>Alle ${fmt(actionable)} korrigieren</button></div>
            ${pending ? `<div class="confirmbox"><h3>Zuweisungen bestätigen</h3><p>${fmt(pending.length)} Anhänger werden geändert. Bei Abweichungen vom geladenen Bestand wird die Aktion angehalten.</p>
                ${table([['Anhänger'],['Wache'],['Neues Zugfahrzeug']],pending.slice(0,20).map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.stationName)}</td><td>${esc(p.targetName)}</td></tr>`).join(''),['33%','34%','33%'])}
                ${pending.length>20?`<p>… und ${fmt(pending.length-20)} weitere.</p>`:''}
                <button id="lssstat-trailer-confirm" class="primary" ${trailerBlocked()?'disabled':''}>${fmt(pending.length)} Änderungen bestätigen</button>
                <button id="lssstat-trailer-cancel">Abbrechen</button></div>`:''}
            ${table([['Anhänger'],['Wache'],['Ist-Zuweisung'],['Status'],['Vorschlag'],['Aktion']],items.map(r=>`<tr>
                <td>${trailerLink(r.v)}<div class="muted">${esc(r.group.type)}</div></td><td>${r.station?hrefB(r.station):'Unbekannt'}</td>
                <td>${trailerCurrent(r)}</td><td>${esc(trailerStatus[r.status])}${r.noTow?'<div class="muted">Kein freies Fahrzeug</div>':''}</td>
                <td>${trailerProposed(r,analysis)}</td><td><button data-trailer-fix="${esc(r.v.id)}" ${disabled||!r.proposal?'disabled':''}>Korrigieren</button></td></tr>`).join(''),['19%','23%','17%','15%','16%','10%'], '', sorting)}
            ${pageCtl}`;
    }

    function bindTrailers(c) {
        const details = c.querySelector('#lssstat-trailer-settings');
        details?.addEventListener('toggle',()=>{ if (details.isConnected) trailerUI.open=details.open; });
        c.querySelector('#lssstat-trailer-save')?.addEventListener('click',()=>{
            if (trailerBlocked() || trailerUI.pending) return;
            const prefs = {...trailerUI.prefs};
            for (const select of c.querySelectorAll('[data-trailer-rule]')) prefs[select.dataset.trailerRule]=select.value;
            try { saveTrailerPreferences(prefs); } catch(error) { alert(`Speichern fehlgeschlagen: ${error.message}`); return; }
            trailerUI.prefs=prefs; trailerUI.open=false; trailerUI.message='Standard-Zugfahrzeuge gespeichert.';
            state.page=0; render();
        });
        for (const key of ['center','type','status']) {
            c.querySelector(`#lssstat-trailer-${key}`)?.addEventListener('change',e=>{
                trailerUI[key]=e.target.value; trailerUI.pending=null; state.page=0; render();
            });
        }
        c.querySelector('#lssstat-trailer-bulk')?.addEventListener('click',()=>trailerPrepare());
        c.querySelectorAll('[data-trailer-fix]').forEach(b=>b.onclick=()=>trailerPrepare(b.dataset.trailerFix));
        c.querySelector('#lssstat-trailer-confirm')?.addEventListener('click',trailerConfirm);
        c.querySelector('#lssstat-trailer-cancel')?.addEventListener('click',()=>{trailerUI.pending=null;render();});
    }
    return { trailerView, bindTrailers };
}
