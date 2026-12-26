import { centerFilter } from '../filters.js';
import { tableSorting } from '../sort-definitions.js';
import { fmt, esc } from '../../core/utils.js';
import { table, hrefB, personnelSelect } from '../tables.js';
import { assignmentTypes, assignmentFilterTypes, assignmentRows, assignmentTarget, verificationCandidate, localTrainingSkips } from '../../modules/personnel-assignment.js';
import { VERIFICATION_TTL, loadVerificationCache, saveVerificationCache, verificationSignature, verificationPause, verifyBuilding, cacheBuildingBindings, createPersonnelCountRefresh, readRecruitmentSnapshot } from '../../modules/personnel-verification.js';
import { additionalTrainings, hasAdditionalTrainings, trainingOptionsForType, trainingLabel, customTrainingError, courseKeyForStation } from '../../modules/personnel-custom.js';
import { createSchoolingLoader } from '../../modules/personnel-schooling-api.js';
import { planBuilding } from '../../modules/personnel-planning.js';
import { executable, sameApprovedPlan, vehicleExecutionIO, executeVehiclePlan, executionFailureScope, directBuildingTargets, planActionCount } from '../../modules/personnel-execution.js';
import { loadAssignmentPreferences, saveAssignmentPreferences } from '../../core/storage.js';

const labels = { equal: 'Soll-Anzahl erfüllt', under: 'Unter Soll', over: 'Über Soll',
    ignored: 'Ignoriert', unknown: 'Daten unklar', qualification: 'Ausbildung prüfen' };
const policies = [['strict','Nur Personal ohne Ausbildung'], ['prefer','Ohne Ausbildung bevorzugen'], ['any','Beliebiges Personal']];

export function createPersonnelAssignmentViews({ state, pageRows, render, dataRevision=()=>0, fetchSchoolings, refreshPersonnelCounts }) {
    let saved = loadAssignmentPreferences();
    let draft = structuredClone(saved);
    let cache = loadVerificationCache(), cacheVersion=0, checking = false, cancelCheck = false;
    let checkMessage = '';
    let preview = null, previewPage = 0, advancedOpen = false;
    const canExecute = r => executable(r, saved.allowPartial);
    const skipBlocked = () => saved.skipBlocked !== false;
    let executing = false, activeVehicle = '', executionMessage = '', executionProgress = null;
    let settingsOpen = false, editingTraining = null, center = 'all', type = 'all', status = 'needs', message = '';
    const busy = () => state.loading || state.writing;
    const readPref = id => draft.types[id] ?? {};
    const display = n => n == null ? '—' : fmt(n);
    const update = (id, patch) => { draft.types[id] = { ...readPref(id), ...patch }; };
    const schoolingLoader=createSchoolingLoader({fetchSchoolings});
    let catalog=null, catalogStatus='idle', catalogPromise=null, catalogMessage='', activeRoot=null;
    let inventory=null;
    function indexes() {
        const d=state.data, revision=dataRevision();
        if(!inventory||inventory.data!==d||inventory.revision!==revision||inventory.size!==d.compactVehicles.length)
            inventory={data:d,revision,size:d.compactVehicles.length,options:new Map(),catalog:null};
        return inventory;
    }
    function trainingSkips() {
        const index=indexes();
        return index.skippable??=localTrainingSkips(index.data);
    }
    function settingTypes() {
        const index=indexes();
        if(!index.types){
            index.types=assignmentTypes(index.data,trainingSkips());
            index.typeById=new Map(index.types.map(t=>[String(t.id),t]));
        }
        return index.types;
    }
    function filterTypesForInventory() {
        const index=indexes();
        return index.filters??=assignmentFilterTypes(index.data);
    }
    function typeOptions(id) {
        if(!catalog)return null;
        const index=indexes();
        if(index.catalog!==catalog){index.catalog=catalog;index.options.clear();}
        id=String(id);
        if(!index.options.has(id))index.options.set(id,trainingOptionsForType(index.data,id,catalog));
        return index.options.get(id);
    }
    function scopedRows() {
        return assignmentRows(state.data,saved.types,{center,type,search:state.search,verificationCache:cache,
            skipUntrained:saved.skipUntrained,trainingSkips:saved.skipUntrained?trainingSkips():null});
    }
    // Nur Anzeige zwischenspeichern, nie den ausführbaren Plan. Invalidierung
    // bei Bestandsrevision, Sollwerten, Filtern, verifizierter Änderung und TTL.
    let displayed=null;
    function displaySnapshot() {
        const index=indexes(), now=Date.now();
        const scope=JSON.stringify([center,type,state.search]);
        if(displayed&&displayed.index===index&&displayed.saved===saved&&displayed.scope===scope&&
            displayed.cacheVersion===cacheVersion&&now>=displayed.at&&now<displayed.expires)return displayed;
        const rows=scopedRows();
        const counts=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));
        const diagnostics=new Map();
        let checked=0,differences=0,expires=Infinity;
        for(const r of rows){
            counts[r.status]++;
            if(r.verified){
                expires=Math.min(expires,r.verified.at+VERIFICATION_TTL);
                if(r.status!=='ignored'&&!r.verified.ambiguous){checked++;if(r.apiCount!==r.verified.count)differences++;}
            }
            if(r.status==='unknown'){
                const key=`${r.v.type} (Typ ${r.v.typeId}): ${r.reason}`;
                diagnostics.set(key,(diagnostics.get(key)??0)+1);
            }
        }
        displayed={index,saved,scope,cacheVersion,at:now,expires,rows,counts,checked,differences,
            diagnosticRows:[...diagnostics].sort((a,b)=>b[1]-a[1]),sortKey:null,sorted:null};
        return displayed;
    }
    function requiredCatalog() {
        return Object.values(saved.types).some(p=>!p.ignored&&hasAdditionalTrainings(p));
    }
    function ensureCatalog(retry=false) {
        if(catalogPromise)return catalogPromise;
        if(catalogStatus==='ready'&&schoolingLoader.isCurrent())return Promise.resolve(catalog);
        if(catalogStatus==='error'&&!retry)return Promise.resolve(null);
        catalogStatus='loading';catalog=null;
        catalogPromise=schoolingLoader.load().then(value=>{
            catalog=value;catalogStatus='ready';catalogMessage='';return value;
        }).catch(e=>{
            catalog=null;catalogStatus='error';catalogMessage=e.message;return null;
        }).finally(()=>{
            catalogPromise=null;
            // Die neue Liste betrifft ausschließlich die Einstellungen.
            if(settingsOpen)refreshSettings();
        });
        return catalogPromise;
    }
    const planOptions=d=>({
        validateAdditionalTraining:(r,extra)=>customTrainingError(r.station,d.buildingMeta,catalog,extra),
        labelTraining:key=>trainingLabel(catalog,key)??key,
        resolveCourse:(station,course)=>courseKeyForStation(station,d.buildingMeta,catalog,course)
    });
    function personnelRefreshForRun() {
        return createPersonnelCountRefresh(refreshPersonnelCounts && (async(shouldStop)=>{
            const changed=await refreshPersonnelCounts(shouldStop);
            cacheVersion++;
            state.writeLog.push(`Personalbestand automatisch aktualisiert: ${fmt(changed)} Wachen mit geändertem Personalbestand`);
        }));
    }
    function trainingEditor(t,p) {
        const open = editingTraining === String(t.id);
        const rules = Array.isArray(p.additionalTrainings) ? p.additionalTrainings : [];
        const malformed = hasAdditionalTrainings(p) && (!Array.isArray(p.additionalTrainings) ||
            rules.some(r=>!r || typeof r.key!=='string'));
        const options=(open||rules.length)?typeOptions(t.id):null;
        const byKey=new Map((options??[]).map(x=>[x.key,x]));
        const labelFor = key => byKey.get(key)?.label??trainingLabel(catalog,key)??(catalog?'Unbekannter Lehrgang ('+key+')':'Gespeicherte Ausbildung');
        const unavailable = key => catalogStatus==='ready' && !byKey.has(key);
        const disabled = busy() || p.ignored;
        const summary = malformed?'Ungültige Vorgaben':rules.length?rules.map(r=>`${esc(r.min)}× ${esc(labelFor(r.key))}${unavailable(r.key)?' (nicht verfügbar)':''}`).join(', '):'Keine';
        if (!open) return `<div class="assignment-training-summary">${summary} <button type="button" data-assignment-training-edit="${esc(t.id)}" ${disabled?'disabled':''}>${rules.length?'Bearbeiten':'+ Ausbildung'}</button></div>`;
        const chosen=new Set(rules.map(r=>r?.key));
        const available = (options??[]).filter(x=>!chosen.has(x.key));
        const disabledAttr = disabled?'disabled':'';
        const placeholder = catalogStatus==='loading'?'Lehrgänge werden geladen …':catalogStatus!=='ready'?'Lehrgangskatalog nicht verfügbar':options===null?'Schulzuordnung unklar':!available.length?'Keine weiteren passenden Lehrgänge':'Ausbildung hinzufügen …';
        return `<div class="assignment-training-editor">
            ${malformed?`<div class="muted">Ungültige Vorgaben. <button type="button" data-assignment-training-reset="${esc(t.id)}" ${disabledAttr}>Zurücksetzen</button></div>`:rules.map((r,i)=>`<div class="assignment-training-line">
                <label title="${esc(r.key)}">${esc(labelFor(r.key))}${unavailable(r.key)?' (nicht verfügbar)':''}</label>
                <input type="number" min="1" max="${t.max}" step="1" aria-label="Mindestanzahl ${esc(labelFor(r.key))}" value="${esc(r.min??'')}" data-assignment-training-count="${esc(t.id)}" data-index="${i}" ${disabledAttr}>
                <button type="button" data-assignment-training-remove="${esc(t.id)}" data-index="${i}" aria-label="${esc(labelFor(r.key))} entfernen" ${disabledAttr}>×</button></div>`).join('')}
            <div class="assignment-training-line"><select data-assignment-training-add="${esc(t.id)}" aria-label="Zusätzliche Ausbildung für ${esc(t.name)}" ${disabled||malformed||!available.length?'disabled':''}><option value="">${esc(placeholder)}</option>
                ${available.map(x=>`<option value="${esc(x.key)}">${esc(x.display)}</option>`).join('')}</select>
                <button type="button" data-assignment-training-edit="${esc(t.id)}">Fertig</button></div>
        </div>`;
    }
    function settingsRow(t) {
        const p=readPref(t.id);
        const global=draft.skipUntrained&&t.globalSkip&&!hasAdditionalTrainings(p);
        return `<td>${esc(t.name)}${global?'<div class="muted">Global ignoriert</div>':''}</td><td><input type="checkbox" role="switch" class="assignment-switch"
            aria-label="${esc(t.name)} ignorieren" data-assignment-ignore="${esc(t.id)}" ${p.ignored||global?'checked':''} ${busy()||global?'disabled':''}></td>
            <td class="num">${fmt(t.min)}</td><td class="num">${fmt(t.max)}</td>
            <td><input type="number" min="${t.min}" max="${t.max}" step="1" placeholder="${t.max}"
            aria-label="Soll für ${esc(t.name)}" data-assignment-target="${esc(t.id)}" value="${esc(t.min===t.max?t.max:p.target??'')}"
            ${global||p.ignored||busy()||t.min===t.max?'disabled':''}></td><td>${trainingEditor(t,p)}</td>`;
    }
    function settingsContent() {
        const options = [
            ['skipUntrained','Fahrzeuge ohne Ausbildungsanforderungen überspringen','Eigene Ausbildungsquoten sind ausgenommen. Eigene Sollwerte bleiben erhalten. Mögliche Ausbildungsanhänger derselben Wache werden berücksichtigt; die tatsächliche Kopplung wird bei der Planung geprüft.'],
            ['skipFull','Schnellmodus: laut API/Cache volle Fahrzeuge überspringen','Fahrzeuge mit eigenen Ausbildungsquoten werden trotzdem geprüft. Kann sonst falsch als voll gemeldete Fahrzeuge übersehen. Deaktivieren für eine vollständige Einzelprüfung bei Planung und Zuweisung.'],
            ['skipBlocked','Bei blockierten Fahrzeugen fortfahren','Lokale Probleme überspringen; bei Server-/Anmeldefehlern wird weiterhin gestoppt.'],
            ['includeTraining','Personal auf Lehrgängen berücksichtigen','Auch ungebundene Personen in einem eindeutig erkannten Lehrgang einplanen; laufende Ausbildungen zählen nur als zukünftige Qualifikation.'],
            ['includeDeployed','Personal im Einsatz berücksichtigen','Auch ungebundenes Personal im Fahrzeug berücksichtigen; verfügbare Personen werden bevorzugt.'],
            ['allowPartial','Teilbesetzungen zulassen','Passendes Personal auch bei nicht vollständig erreichbarem Soll ergänzen.'],
            ['removeExcess','Überschüssiges Personal entfernen','Bestehende Bindungen oberhalb des Solls lösen, sofern Ausbildungsquoten erhalten bleiben. Freie Personen beim nächsten Lauf neu einplanen.']
        ];
        return `<p class="muted">Leer = API-Maximum. Individuelle Fahrzeuggrenzen werden berücksichtigt. Einstellungen gelten leitstellenübergreifend und ändern keine Personalbindungen.</p>
            <p class="muted">Zusätzliche Ausbildungen sind Mindestquoten je Typ. Nur Lehrgänge, die an allen Wachen mit diesem Fahrzeugtyp verfügbar sind, werden angeboten. Offizielle Pflichtausbildungen gelten weiter; gleiche Ausbildung = höhere Quote, verschiedene Mindestquoten = getrennte Personen. Falsche bestehende Vollbesatzungen werden nicht automatisch umbesetzt.</p>
            ${catalogStatus==='loading'?'<div class="muted">Lehrgangskatalog wird geladen …</div>':catalogStatus==='error'?`<div class="notice">Lehrgangskatalog nicht verfügbar: ${esc(catalogMessage)} <button type="button" id="lssstat-assignment-schoolings-retry" ${busy()?'disabled':''}>Erneut laden</button></div>`:''}
            <div style="margin:8px 0 16px">${options.map(([key,label,description])=>`<div style="margin:8px 0"><label><input type="checkbox" role="switch" class="assignment-switch" data-assignment-option="${key}" ${draft[key]?'checked':''} ${busy()?'disabled':''}> ${esc(label)}</label><div class="muted">${esc(description)}</div></div>`).join('')}</div>
            <div class="personnel-defaults-table">${table([
                ['Fahrzeugtyp'], ['Ignorieren'], ['Mind. Besatzung', true], ['Max. Besatzung', true], ['Eigenes Soll'], ['Zusätzliche Ausbildung']
            ], settingTypes().map(t=>`<tr data-assignment-setting-row="${esc(t.id)}">${settingsRow(t)}</tr>`).join(''), ['25%','10%','12%','12%','13%','28%'])}</div>
            <div class="toolbar" style="margin:12px 0"><label>Personal für Fahrzeuge ohne Ausbildungsanforderungen:
                ${personnelSelect('lssstat-assignment-policy', draft.policy, policies)}</label></div>
            <div class="personnel-defaults-footer"><button class="primary" id="lssstat-assignment-save" ${busy()?'disabled':''}>Einstellungen speichern</button>
            <span class="muted">Dauerhaft in Tampermonkey gespeichert</span></div>
            ${message?`<div class="notice">${esc(message)}</div>`:''}`;
    }
    function settings() {
        return `<details id="lssstat-assignment-settings" class="personnel-defaults" ${settingsOpen?'open':''}>
            <summary>⚙ Einstellungen und Soll-Besatzungen</summary>
            <div id="lssstat-assignment-settings-body" class="personnel-defaults-content">${settingsOpen?settingsContent():''}</div></details>`;
    }
    function refreshSettings() {
        const body=activeRoot?.querySelector('#lssstat-assignment-settings-body');
        if(!body||!settingsOpen)return;
        body.innerHTML=settingsContent();
        bindSettings(body);
    }
    function refreshSettingRow(id) {
        const t=indexes().typeById?.get(String(id));
        const row=activeRoot?.querySelector(`[data-assignment-setting-row="${id}"]`);
        if(!row||!t)return;
        row.innerHTML=settingsRow(t);
        bindSettingRows(row);
    }
    function previewView() {
        if (!preview) return '';
        if (preview.data !== state.data || preview.saved !== saved || preview.center !== center || preview.type !== type || preview.search !== state.search) {
            preview = null; return '';
        }
        if (preview.hidden) return '';
        const all = preview.rows;
        const actions = all.reduce((n,r)=>n+planActionCount(r),0);
        const executableRows = all.filter(canExecute);
        const executableCount = executableRows.reduce((n,r)=>n+planActionCount(r),0);
        const complete = all.filter(r=>r.status==='complete').length;
        const shortage = all.filter(r=>r.status==='shortage').length;
        const blocked = all.filter(r=>r.status==='blocked').length;
        const pages = Math.max(1,Math.ceil(all.length/50));
        previewPage = Math.max(0,Math.min(previewPage,pages-1));
        const items = all.slice(previewPage*50,previewPage*50+50);
        return `<div class="notice"><h4>Zuweisungsvorschau (nur lesend)</h4>
            <div>${fmt(all.length)} Fahrzeuge · ${fmt(actions)} mögliche Personaländerungen (${fmt(executableCount)} ausführbar) · ${fmt(complete)} vollständig · ${fmt(shortage)} Personalmangel · ${fmt(blocked)} blockiert</div>
            <div class="muted">${preview.running?'Planung läuft …':preview.partial?'Teilplan – abgebrochen oder nicht alle Wachen geprüft.':'Stand: '+esc(new Date(preview.at).toLocaleString('de-DE'))}. ${executing?'Ausführung läuft – die Vorschau zeigt den ursprünglichen Plan.':'Vorschau gilt nur für die gewählten Filter und gespeicherten Sollwerte.'}</div>
            ${table([['Fahrzeug'],['Wache'],['Ist',true],['Soll',true],['Geplant',true],['Ergebnis']],items.map(r=>`<tr>
                <td><a href="/vehicles/${encodeURIComponent(r.id)}" target="_blank" rel="noopener">${esc(r.name)}</a></td><td>${esc(r.station??'Unbekannt')}</td>
                <td class="num">${display(r.current)}</td><td class="num">${display(r.target)}</td><td class="num">${r.removals?.length?'-'+fmt(r.removals.length):'+'+fmt(r.assignments.length)}</td>
                <td>${esc(({complete:'Vollständig',shortage:'Personalmangel',blocked:'Blockiert',ignored:'Ignoriert'})[r.status])}<div class="muted">${esc(r.reason)}</div>
                ${planActionCount(r)?`<details><summary>${r.removals?.length?'Zu lösende Bindungen':'Geplantes Personal'} (${planActionCount(r)})</summary>${(r.removals?.length?r.removals:r.assignments).map(p=>`<div>${esc(p.id)}: ${esc([...p.trainings.map(key=>trainingLabel(catalog,key)??key),...(p.pendingTraining?['Im Unterricht: '+(trainingLabel(catalog,p.pendingTraining)??p.pendingTraining)]:[])].join(', ')||'Ohne Ausbildung')}</div>`).join('')}</details>`:''}</td></tr>`).join('')||'<tr><td colspan="6">Noch keine Ergebnisse.</td></tr>')}
            <div class="toolbar"><button class="lssstat-bulk-action" id="lssstat-assignment-execute-plan" ${busy()||preview.running||preview.partial||!executableCount||(!skipBlocked()&&blocked)?'disabled':''}>Plan ausführen (${fmt(executableCount)} Änderungen)</button><span class="muted">${saved.allowPartial?'Teilbesetzungen sind zugelassen.':'Nur vollständig planbare Fahrzeuge.'}</span></div>
            <div class="toolbar"><button id="lssstat-assignment-plan-prev" ${previewPage===0?'disabled':''}>Zurück</button><span>Seite ${previewPage+1} / ${pages}</span><button id="lssstat-assignment-plan-next" ${previewPage+1>=pages?'disabled':''}>Weiter</button></div></div>`;
    }
    function personnelAssignmentView() {
        const d = state.data;
        if (center !== 'all' && !d.centers.some(c => c.id === center)) center = 'all';
        const filterTypes = filterTypesForInventory();
        if (type !== 'all' && !filterTypes.some(t => t.id === type)) type = 'all';
        const snapshot=displaySnapshot();
        const {rows,counts,checked,differences,diagnosticRows}=snapshot;
        const sorting=tableSorting(state,'personnel-assignment');
        const sortKey=JSON.stringify([status,sorting.selected]);
        if(snapshot.sortKey!==sortKey){
            const visible=r=>status==='all'||(status==='needs'?['under','over','unknown','qualification'].includes(r.status):r.status===status);
            snapshot.sorted=sorting.rows(rows.filter(visible));snapshot.sortKey=sortKey;
        }
        const {items,pageCtl}=pageRows(snapshot.sorted);
        return `<h3>Personalzuweisung</h3><div class="notice">Leitstellenbereich und Fahrzeugtyp auswählen, dann „Personal zuweisen“. Nach Bestätigung prüft und bearbeitet das Dashboard jede Wache direkt. Für eine vollständige Vorschau „Zuweisungsplan erstellen“ wählen.</div>
            ${settings()}
            <div class="toolbar" style="margin:12px 0">${centerFilter('lssstat-assignment-center',center,d.centers)}
            <label>Fahrzeugtyp: ${personnelSelect('lssstat-assignment-type',type,[['all','Alle Fahrzeugtypen'],...filterTypes.map(t=>[t.id,t.name])])}</label>
            <label>Anzeigen: ${personnelSelect('lssstat-assignment-status',status,[['needs','Handlungsbedarf'],['all','Alle Fahrzeuge'],...Object.entries(labels)])}</label></div>
            <div class="toolbar" style="margin:12px 0">
                <button class="lssstat-bulk-action" id="lssstat-assignment-direct" ${busy() ? 'disabled' : ''}>Personal zuweisen</button>
                <button id="lssstat-assignment-plan" ${busy() ? 'disabled' : ''}>Zuweisungsplan erstellen</button>
                ${checking ? `<button id="lssstat-assignment-verify-stop" ${cancelCheck || state.stopWrite ? 'disabled' : ''}>${cancelCheck || state.stopWrite ? 'Abbruch angefordert' : 'Abbrechen'}</button>` : ''}
            </div>
            ${checking && (cancelCheck || state.stopWrite) ? `<div class="notice" role="status">${executing && activeVehicle ? `Abbruch angefordert – aktuelles Fahrzeug wird noch fertiggestellt: ${esc(activeVehicle)}` : 'Abbruch angefordert – keine weiteren Fahrzeuge werden gestartet.'}</div>` : ''}
            <div class="muted">Aktionen gelten für Leitstellenbereich, Fahrzeugtyp und Suche, unabhängig von Tabellenstatus und Seite. ${saved.skipFull!==false?'Schnellmodus: laut API/Cache volle Fahrzeuge ohne eigene Ausbildungsquoten können übersprungen werden.':'Alle berücksichtigten Fahrzeuge werden einzeln geprüft.'}</div>
            <details id="lssstat-assignment-advanced" ${advancedOpen?'open':''}><summary>Erweiterte Funktionen <span style="font-size:.9em;font-weight:400;margin-left:10px"><span aria-hidden="true" style="color:#d97706">⚠</span> <strong>Hinweis:</strong> API-bedingt sind fehlerhafte Besetzungsanzeigen möglich. Vor jeder Personalzuweisung werden die Daten automatisch überprüft.</span></summary>
                <div class="toolbar"><button id="lssstat-assignment-verify" ${busy()?'disabled':''}>Noch nicht einzeln geprüfte Fahrzeuge prüfen</button>
                <button id="lssstat-assignment-verify-all" ${busy()?'disabled':''}>Alle im Filter einzeln prüfen</button>
                <button id="lssstat-assignment-clear-cache" ${busy()?'disabled':''}>Verifikationscache zurücksetzen</button></div>
                <div class="muted">Verifiziert: ${fmt(checked)} · API-Abweichung/fehlender API-Wert: ${fmt(differences)}. Verifizierte Werte bleiben bis zu 24 Stunden gültig; die Zuweisungsplanung verwendet frische Daten.</div>
                ${diagnosticRows.length ? `<details><summary>API-Diagnose: ${fmt(counts.unknown)} Fahrzeuge mit unklaren Daten</summary>${table([['Fahrzeugtyp / Ursache'],['Anzahl',true]], diagnosticRows.map(([reason,n]) => `<tr><td>${esc(reason)}</td><td class="num">${fmt(n)}</td></tr>`).join(''))}</details>` : ''}
            </details>
            ${checkMessage ? `<div class="notice">${esc(checkMessage)}</div>` : ''}
            ${executionMessage ? `<div class="notice" role="status">${esc(executionMessage)}${executionProgress?`<div><progress aria-label="${executionProgress.unit === 'buildings' ? 'Bearbeitete Wachen' : 'Bestätigte Personalzuweisungen'}" value="${executionProgress.done}" max="${executionProgress.total}" style="width:100%"></progress></div>`:""}</div>` : ''}
            ${previewView()}
            <div class="notice">Fahrzeuge: <b>${fmt(rows.length)}</b> · ${Object.entries(labels).map(([k,label])=>`${label}: <b>${fmt(counts[k])}</b>`).join(' · ')}</div>
            ${table([['Fahrzeug'],['Fahrzeugtyp'],['Wache'],['Ist',true],['Soll',true],['Status']], items.map(r => `<tr>
                <td><a href="/vehicles/${encodeURIComponent(r.v.id)}" target="_blank" rel="noopener">${esc(r.v.name)}</a></td>
                <td>${esc(r.v.type)}</td><td>${r.station ? hrefB(r.station) : 'Unbekannt'}</td>
                <td class="num">${display(r.v.assignedPersonnel)}${r.verified && !r.verified.ambiguous ? `<div class="muted" title="${esc(new Date(r.verified.at).toLocaleString('de-DE'))}">Geprüft${r.verified.source === 'vehicle' ? ' (Fahrzeug)' : ''}${r.apiCount !== r.verified.count ? ` · API: ${display(r.apiCount)}` : ''}</div>` : r.verified?.ambiguous ? `<div class="muted">API: ${display(r.apiCount)}</div>` : '<div class="muted">API</div>'}</td><td class="num">${display(r.target)}</td>
                <td>${esc(labels[r.status])}${r.reason ? `<div class="muted">${esc(r.reason)}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">Keine passenden Fahrzeuge.</td></tr>', [], 'lssstat-assignment-table', sorting)}
            ${pageCtl}`;
    }
    async function runVerification(force, planning = false) {
        if (busy() || checking) return;
        const d = state.data;
        if(planning&&!schoolingLoader.isCurrent()){
            const before=[saved,center,type,state.search,state.tab];
            await ensureCatalog(true);
            if(busy()||checking||d!==state.data||before.some((v,i)=>v!==[saved,center,type,state.search,state.tab][i]))return;
        }
        const candidates = scopedRows()
            .filter(r => verificationCandidate(r,{force,planning}));
        const forceIndividual = !planning || force;
        const groups = new Map();
        for (const r of candidates) {
            if (!groups.has(r.v.buildingId)) groups.set(r.v.buildingId, []);
            groups.get(r.v.buildingId).push(r);
        }
        if (!groups.size) { preview=null; previewPage=0; if(planning) executionMessage=''; checkMessage = 'Keine Fahrzeuge mit neuem Prüfbedarf im gewählten Filter.'; render(); return; }
        if (!window.confirm(`${fmt(candidates.length)} Fahrzeuge auf ${fmt(groups.size)} Wachen prüfen? Bis zu ${fmt(groups.size * 2 + candidates.length)} Leseanfragen ${forceIndividual?'inkl. vollständiger Einzelprüfung':'inkl. ggf. Einzelprüfungen'}. Keine Änderungen im Spiel.`)) return;
        preview=null; previewPage=0;
        if (planning) executionMessage='';
        if (planning) preview = {data:d,saved,center,type,search:state.search,rows:[],running:true,partial:false,hidden:false,at:Date.now()};
        const selectedSearch=state.search;
        checking = true; cancelCheck = false; state.writeLog = []; state.writing = true; state.stopWrite = false;
        const batch=state.batchProgress={label:planning?'Personal – Zuweisungsplan':'Personal – Prüfung',total:groups.size,changed:0,skipped:0,errors:0,phase:'running',startedAt:Date.now(),unit:'Wachen'};
        const refresh=personnelRefreshForRun();
        let done = 0, resolved = 0, ambiguous = 0, failures = 0, lastError = '', lastRender = 0;
        const report = () => {
            batch.changed=done-failures;batch.errors=failures;batch.detail=fmt(resolved)+' Fahrzeuge verifiziert · '+fmt(ambiguous)+' nicht eindeutig';
            checkMessage = `${done}/${groups.size} Wachen · ${resolved} Fahrzeuge verifiziert · ${ambiguous} nicht eindeutig · ${failures} Wachen fehlgeschlagen${lastError ? ' · Letzter Fehler: ' + lastError : ''}`;
        };
        try {
            report(); render();
            for (const [buildingId, rows] of groups) {
                if (cancelCheck || state.stopWrite || state.data !== d || (planning && state.search !== selectedSearch)) break;
                for (const r of rows) delete cache[r.v.id];
                cacheVersion++;
                try {
                    const resultData = await verifyBuilding(rows[0].station, d.vehiclesByBuilding.get(buildingId) ?? [], {
                        vehicleIds: rows.map(r => r.v.id), detailed:planning, vehicleMeta:d.vehicleMeta, forceIndividual, refreshPersonnelCounts:refresh,
                        shouldStop: () => cancelCheck || state.stopWrite || state.data !== d || (planning && state.search !== selectedSearch)
                    });
                    if (state.data !== d) break;
                    const bindings = planning ? resultData.bindings : resultData;
                    if (!forceIndividual && !cancelCheck && !state.stopWrite && ![...bindings.values()].some(e=>e.stopVerification)) {
                        cacheBuildingBindings(cache,d.vehiclesByBuilding.get(buildingId)??[],rows[0].station,bindings,rows.map(r=>r.v.id));
                    }
                    if (planning && preview && !cancelCheck && !state.stopWrite && ![...bindings.values()].some(e=>e.stopVerification)) {
                        preview.rows.push(...planBuilding(rows,resultData,d.vehicleMeta,saved,planOptions(d)));
                    }
                    cacheVersion++;
                    for (const r of rows) {
                        const original = d.vehicleById.get(r.v.id);
                        const result = bindings.get(r.v.id);
                        if (!original || !result) continue;
                        const {stopVerification, ...entry} = result;
                        cache[r.v.id] = {...entry, at: Date.now(), signature: verificationSignature(original, r.station)};
                        if (result.error || result.warning) {
                            lastError = `Fahrzeug ${r.v.id}: ${result.error || result.warning}`;
                            state.writeLog.push({text: `Prüfung Fahrzeug #${r.v.id}: ${result.error || result.warning}`, vehicleId:String(r.v.id)});
                        }
                        if (stopVerification) cancelCheck = true;
                        if (result.ambiguous) ambiguous++; else resolved++;
                    }
                } catch (e) {
                    if (planning && preview) for (const r of rows) preview.rows.push({id:r.v.id,name:r.v.name,station:r.station?.name,current:null,target:r.target,assignments:[],status:'blocked',reason:e.message});
                    failures++; lastError = `Wache ${buildingId}: ${e.message}`;
                    state.writeLog.push('Prüfung: '+lastError);
                    if (e.stopVerification) cancelCheck = true;
                }
                done++; report();
                if (Date.now() - lastRender > 1000) { lastRender = Date.now(); render(); }
                if (cancelCheck || state.stopWrite) break;
                await verificationPause();
            }
        } finally {
            try { saveVerificationCache(cache); } catch (e) { lastError = `Cache nicht gespeichert: ${e.message}`; }
            report(); checkMessage += done < groups.size || cancelCheck || state.stopWrite ? ' · Abgebrochen' : ' · Fertig';
            if (planning && preview) { preview.running=false; preview.partial=cancelCheck || state.stopWrite || done<groups.size || (!skipBlocked() && failures>0) || state.data!==d || state.search!==selectedSearch; preview.at=Date.now(); }
            batch.phase=done<groups.size||cancelCheck||state.stopWrite?'aborted':failures?'error':'done';
            checking = false; cancelCheck = false; state.writing = false; state.stopWrite = false; render();
        }
    }
    async function executePreview(direct = false) {
        if (busy() || checking || (!direct && (!preview || preview.running || preview.partial))) return;
        const d = state.data;
        if(!schoolingLoader.isCurrent()){
            const before=[saved,center,type,state.search,state.tab,preview];
            await ensureCatalog(true);
            if(busy()||checking||d!==state.data||before.some((v,i)=>v!==[saved,center,type,state.search,state.tab,preview][i]))return;
        }
        const approved = direct ? null : preview;
        const scope = direct ? {data:d,saved,center,type,search:state.search} : approved;
        const sameScope = () => scope.data===state.data && scope.saved===saved && scope.center===center &&
            scope.type===type && scope.search===state.search;
        if (!sameScope()) { preview=null; executionMessage='Filter oder Daten geändert – neuen Plan erstellen.'; render(); return; }
        if (!direct && !skipBlocked() && approved.rows.some(r=>r.status==='blocked')) {
            executionMessage='Blockierte Fahrzeuge im Plan – keine Zuweisung. In den Einstellungen kann das Überspringen aktiviert werden.'; approved.hidden=false; render(); return;
        }
        const targets=direct ? [] : approved.rows.filter(canExecute);
        const total=targets.reduce((n,r)=>n+planActionCount(r),0);
        if (!direct && !total) { executionMessage='Keine ausführbaren Personaländerungen im gewählten Filter.'; approved.hidden=false; render(); return; }
        const people=targets.flatMap(r=>[...r.assignments,...(r.removals??[])].map(p=>String(p.id)));
        if (new Set(people).size!==people.length) { executionMessage='Doppelte Personal-ID im Plan – keine Ausführung.'; render(); return; }
        const csrf=document.querySelector('meta[name="csrf-token"]')?.content;
        if (!csrf) { executionMessage='CSRF-Token fehlt – keine Ausführung.'; render(); return; }
        const currentRows=new Map(scopedRows().map(r=>[String(r.v.id),r]));
        const groups=new Map(), eligibleIds=new Set(targets.map(r=>String(r.id)));
        const candidates=direct ? [...currentRows.values()].filter(r=>r.status!=='ignored' && r.station && (saved.skipFull===false || ['under','over','unknown','qualification'].includes(r.status))) : approved.rows.map(p=>currentRows.get(String(p.id)));
        for (const r of candidates) {
            if (!r?.station || r.status==='ignored') { executionMessage='Plan nicht mehr im aktuellen Filter – neuen Plan erstellen.'; render(); return; }
            const id=r.v.buildingId;
            if (!groups.has(id)) groups.set(id,[]);
            groups.get(id).push(r);
        }
        const approvedById=new Map((approved?.rows??[]).map(p=>[String(p.id),p]));
        const activeGroups=[...groups].filter(([,rows])=>direct||rows.some(r=>eligibleIds.has(String(r.v.id))));
        let shortageCount=direct?0:approved.rows.filter(r=>r.status==='shortage').length;
        let blockedCount=direct?0:approved.rows.filter(r=>r.status==='blocked').length;
        let notExecuted=direct?0:approved.rows.filter(r=>!canExecute(r)&&(r.status==='shortage'||r.status==='blocked')).length;
        const partialCount=targets.filter(r=>r.status==='shortage').length;
        if (direct && !activeGroups.length) { preview=null; checkMessage=''; executionProgress=null; executionMessage='Keine Fahrzeuge mit Prüfbedarf im gewählten Filter.'; render(); return; }
        const confirmation=direct
            ? `${fmt(candidates.length)} Fahrzeuge in ${fmt(activeGroups.length)} Wachen prüfen und fehlendes Personal direkt zuweisen? Jede Wache wird einzeln geprüft, geplant und bearbeitet. Die Anzahl der tatsächlichen Änderungen steht erst während der Aktion fest. ${saved.allowPartial?'Teilbesetzungen sind zugelassen.':'Nur vollständig planbare Fahrzeuge werden bearbeitet.'} ${skipBlocked()?'Blockierte Fahrzeuge werden, soweit sicher möglich, übersprungen.':'Bei einer Blockierung wird die Aktion gestoppt; vorherige Änderungen bleiben bestehen.'} ${saved.removeExcess?'Überschüssige Bindungen werden unter Beachtung der Ausbildungsregeln gelöst.':'Bestehende Bindungen werden nicht gelöst.'} Änderungen werden sofort im Spiel gespeichert; bei manuellem Abbruch wird das laufende Fahrzeug soweit sicher möglich fertiggestellt.`
            : `${fmt(total)} Personaländerungen an ${fmt(targets.length)} Fahrzeugen in ${fmt(activeGroups.length)} Wachen ausführen? ${fmt(partialCount)} davon werden teilweise besetzt. ${fmt(notExecuted)} Fahrzeuge mit Mangel/Blockierung bleiben unverändert. Es werden ausschließlich die geplanten Änderungen ausgeführt. ${saved.removeExcess?'Der Plan kann auch das Lösen überschüssiger Bindungen enthalten.':'Keine Bindungen werden gelöst.'} Bei Änderungen oder Fehlern werden betroffene Fahrzeuge bzw. Wachen sicher übersprungen oder die Aktion gestoppt. Änderungen werden sofort im Spiel gespeichert; bei manuellem Abbruch wird das laufende Fahrzeug soweit sicher möglich fertiggestellt.`;
        if (!window.confirm(confirmation)) { if(approved) approved.hidden=false; render(); return; }
        if (direct) { preview=null; previewPage=0; checkMessage=''; }
        executing=true; checking=true; cancelCheck=false; state.writing=true; state.stopWrite=false; state.writeLog=[];
        const batch=state.batchProgress={label:'Personalzuweisung',total:activeGroups.length,changed:0,skipped:0,errors:0,phase:'running',startedAt:Date.now(),unit:'Wachen'};
        let confirmed=0, removed=0, finished=0, partialFinished=0, skipped=0, fatal='', lastRender=0;
        let processedBuildings=0, currentBuilding='', stage='', lastCacheSave=Date.now();
        const reservedPeople=new Set();
        const refresh=personnelRefreshForRun();
        const hardStop=()=>!sameScope();
        const stop=()=>cancelCheck||state.stopWrite||hardStop();
        // Full render includes filtering, sorting and pagination of the entire fleet.
        // Keep confirmation and cache writes immediate; batch only visual updates.
        const renderProgress=()=>{const now=Date.now(); if(now-lastRender>=750){lastRender=now;render();}};
        const log=(text,vehicleId=null)=>{state.writeLog.push(vehicleId===null?text:{text,vehicleId:String(vehicleId)});};
        const progress=()=>{
            batch.changed=processedBuildings;batch.detail=fmt(confirmed)+' Personaländerungen bestätigt · '+fmt(skipped)+' Fahrzeuge übersprungen';
            executionProgress=direct?{done:processedBuildings,total:activeGroups.length,unit:'buildings'}:{done:confirmed,total};
            const prefix=direct?`${processedBuildings}/${activeGroups.length} Wachen bearbeitet · ${confirmed} Änderungen bestätigt (${removed} Bindungen gelöst)`:`${confirmed}/${total} Änderungen bestätigt (${removed} Bindungen gelöst)`;
            executionMessage=`${prefix} · ${finished} Fahrzeuge vollständig · ${partialFinished} teilweise · ${skipped} Fahrzeuge bei Ausführung übersprungen · ${notExecuted} nicht ausführbar (${shortageCount} mit Personalmangel, ${blockedCount} blockiert)${direct&&currentBuilding?' · '+stage+': '+currentBuilding:''}${fatal?' · '+fatal:''}`;
        };
        const cacheCount=(r,count)=>{
            const original=d.vehicleById.get(r.v.id);
            if (original) {cacheVersion++;cache[r.v.id]={count,source:'vehicle',at:Date.now(),signature:verificationSignature(original,r.station)};}
        };
        try {
            progress(); render(); lastRender=Date.now();
            for (const [buildingId,rows] of activeGroups) {
                if (stop()) break;
                let targetRows=direct?rows:rows.filter(r=>eligibleIds.has(String(r.v.id)));
                let snapshot, fresh;
                currentBuilding=rows[0].station?.name??String(buildingId); stage='Prüfe Wache';
                if(direct){progress();renderProgress();}
                try {
                    snapshot=await verifyBuilding(rows[0].station,d.vehiclesByBuilding.get(buildingId)??[],{vehicleIds:rows.map(r=>r.v.id),detailed:true,vehicleMeta:d.vehicleMeta,forceIndividual:saved.skipFull===false,refreshPersonnelCounts:refresh,shouldStop:stop});
                    if (stop()) break;
                    if ([...snapshot.bindings.values()].some(e=>e.stopVerification)) throw Object.assign(Error('Server hat Prüfung abgebrochen'),{stopVerification:true});
                    const plans=planBuilding(rows,snapshot,d.vehicleMeta,saved,planOptions(d));
                    fresh=new Map(plans.map(p=>[String(p.id),p]));
                    cacheVersion++;
                    if(direct) cacheBuildingBindings(cache,saved.skipFull===false?rows.map(r=>d.vehicleById.get(r.v.id)).filter(Boolean):d.vehiclesByBuilding.get(buildingId)??[],rows[0].station,snapshot.bindings,rows.map(r=>r.v.id));
                    for (const r of rows) {
                        const b=snapshot.bindings.get(String(r.v.id));
                        if (!direct) { const original=d.vehicleById.get(r.v.id); if (b && !b.ambiguous && original) cache[r.v.id]={...b,at:Date.now(),signature:verificationSignature(original,r.station)}; else delete cache[r.v.id]; }
                    }
                    if(direct) {
                        shortageCount+=plans.filter(p=>p.status==='shortage').length;
                        blockedCount+=plans.filter(p=>p.status==='blocked').length;
                        const eligible=directBuildingTargets(plans,saved,reservedPeople);
                        for(const p of plans.filter(p=>!canExecute(p)&&['shortage','blocked'].includes(p.status))) {
                            notExecuted++; log(`${p.name} #${p.id}: ${p.reason} – übersprungen`,p.id);
                        }
                        targetRows=rows.filter(r=>eligible.has(String(r.v.id)));
                    } else if (!skipBlocked() && targetRows.some(r=>!sameApprovedPlan(approvedById.get(String(r.v.id)),fresh.get(String(r.v.id)),saved.allowPartial))) throw Object.assign(Error('Zuweisungsplan seit Vorschau geändert – neuen Plan erstellen'),{stopVerification:true});
                } catch(e) {
                    if(stop()) break;
                    skipped+=targetRows.length; log(`Wache ${buildingId}: ${e.message}`);
                    if(e.stopVerification||!skipBlocked()){fatal=e.message;break;}
                    processedBuildings++; currentBuilding=''; progress(); renderProgress();
                    await verificationPause(); continue;
                }
                stage=saved.removeExcess?'Passe Personalbesetzung an':'Weise Personal zu'; if(direct){progress();renderProgress();}
                for (const [index,r] of targetRows.entries()) {
                    if (stop()) break;
                    const id=String(r.v.id), p=direct?fresh.get(id):approvedById.get(id);
                    if (!direct && !sameApprovedPlan(p,fresh.get(id),saved.allowPartial)) {
                        skipped++; log(`${r.v.name} #${id}: Plan geändert – übersprungen`,id); progress(); renderProgress(); continue;
                    }
                    try {
                        activeVehicle=r.v.name;
                        const io=vehicleExecutionIO(id,snapshot.persons,r.v.name,csrf,hardStop,async(previous)=>{
                            // Vor und nach einem POST nur lesend nachprüfen;
                            // ein bereits bestätigter POST wird nie wiederholt.
                            if(r.station.personal===previous.length && !await refresh(hardStop))return null;
                            if(hardStop())return null;
                            const persons=await readRecruitmentSnapshot(r.station,previous);
                            snapshot.persons=persons;
                            return persons;
                        });
                        const result=await executeVehiclePlan(p,snapshot.crew.get(id),io,{
                            shouldStop:stop, shouldAbort:hardStop, allowPartial:saved.allowPartial===true,
                            onConfirmed:({id:personId,count,removed:wasRemoved})=>{
                                confirmed++; if(wasRemoved) removed++; cacheCount(r,count); const pending=p.assignments.find(a=>String(a.id)===String(personId))?.pendingTraining;
                                log(`${r.v.name} #${id}: Personal ${personId} ${wasRemoved?'gelöst':'zugewiesen'} (${count}/${p.target})${pending?' · Im Unterricht: '+(trainingLabel(catalog,pending)??pending):''}`,id);
                                progress();
                                // Die Übersicht verwendet den verifizierten Cache; die API-Werte bleiben unverändert.
                                renderProgress();
                            },
                            onUncertain:()=>{cacheVersion++;for(const v of d.vehiclesByBuilding.get(buildingId)??[]) delete cache[v.id];}
                        });
                        if (result.stopped) break;
                        if(p.status==='complete') finished++; else partialFinished++; progress(); renderProgress();
                    } catch(e) {
                        // Keine Wiederholung eines möglicherweise erfolgreichen POSTs.
                        if (Number.isSafeInteger(e.confirmedCount)) cacheCount(r,e.confirmedCount);
                        else {
                            const original=d.vehicleById.get(r.v.id);
                            if(original){cacheVersion++;cache[id]={count:null,ambiguous:true,error:e.message,at:Date.now(),signature:verificationSignature(original,r.station)};}
                        }
                        const scope=executionFailureScope(e,skipBlocked());
                        const detail=`${r.v.name} #${id}: ${e.message}`;
                        log(detail,id); skipped++;
                        if(scope==='all'){fatal=detail;break;}
                        if(scope==='building'){skipped+=targetRows.length-index-1;log(`Wache ${buildingId}: übrige Fahrzeuge aus Sicherheitsgründen übersprungen`);break;}
                        progress(); renderProgress();
                    } finally { activeVehicle=''; }
                }
                if(Date.now()-lastCacheSave>=5000){
                    lastCacheSave=Date.now();
                    try {saveVerificationCache(cache);} catch(e){log(`Cache nicht gespeichert: ${e.message}`);}
                }
                if(fatal||stop()) break;
                processedBuildings++; currentBuilding=''; progress(); renderProgress();
                await verificationPause();
            }
        } catch(e) {fatal=e.message;log(fatal);}
        finally {
            try{saveVerificationCache(cache);}catch(e){log(`Cache nicht gespeichert: ${e.message}`);}
            const stopped=stop(); activeVehicle=''; currentBuilding=''; progress(); executionMessage+=fatal?' · Ausführung gestoppt':stopped?' · Abgebrochen':' · Fertig';
            executionMessage+=' · Weitere Aktionen sind direkt möglich. Nur bei geändertem Fahrzeugbestand Daten neu laden.';
            batch.phase=fatal?'error':stopped?'aborted':'done';
            preview=null; previewPage=0; executing=false; checking=false; cancelCheck=false; state.writing=false; state.stopWrite=false; render();
        }
    }
    async function planAndExecute() {
        await executePreview(true);
    }
    function bindSettingRows(c) {
        c.querySelectorAll('[data-assignment-ignore]').forEach(el => el.onchange = () => {
            if(busy())return;
            const id=el.dataset.assignmentIgnore;
            update(id,{ignored:el.checked});refreshSettingRow(id);
        });
        c.querySelectorAll('[data-assignment-target]').forEach(el => el.oninput = () => {
            if(busy())return;
            update(el.dataset.assignmentTarget,{target:el.validity.badInput?'invalid':el.value});
        });
        c.querySelectorAll('[data-assignment-training-edit]').forEach(el => el.onclick = () => {
            if(busy())return;
            const id=el.dataset.assignmentTrainingEdit, previous=editingTraining;
            editingTraining=previous===id?null:id;
            if(previous&&previous!==id)refreshSettingRow(previous);
            refreshSettingRow(id);
        });
        c.querySelectorAll('[data-assignment-training-add]').forEach(el => el.onchange = () => {
            const id=el.dataset.assignmentTrainingAdd,key=el.value;
            const rules=readPref(id).additionalTrainings??[];
            if(busy()||!key||readPref(id).ignored||!typeOptions(id)?.some(x=>x.key===key)||!Array.isArray(rules)||rules.some(r=>r.key===key))return;
            update(id,{additionalTrainings:[...rules,{key,min:1}]});refreshSettingRow(id);
        });
        c.querySelectorAll('[data-assignment-training-count]').forEach(el => el.oninput = () => {
            const id=el.dataset.assignmentTrainingCount;
            if(busy()||readPref(id).ignored)return;
            const rules=readPref(id).additionalTrainings??[];
            update(id,{additionalTrainings:rules.map((r,i)=>i===Number(el.dataset.index)?{...r,min:el.validity.badInput?'invalid':el.value}:r)});
        });
        c.querySelectorAll('[data-assignment-training-remove]').forEach(el => el.onclick = () => {
            const id=el.dataset.assignmentTrainingRemove;
            if(busy()||readPref(id).ignored)return;
            update(id,{additionalTrainings:(readPref(id).additionalTrainings??[]).filter((_,i)=>i!==Number(el.dataset.index))});refreshSettingRow(id);
        });
        c.querySelectorAll('[data-assignment-training-reset]').forEach(el => el.onclick = () => {
            const id=el.dataset.assignmentTrainingReset;
            if(busy()||readPref(id).ignored)return;
            update(id,{additionalTrainings:[]});refreshSettingRow(id);
        });
    }
    function bindSettings(c) {
        const $=sel=>c.querySelector(sel);
        bindSettingRows(c);
        c.querySelectorAll('[data-assignment-option]').forEach(el=>el.onchange=()=>{
            if(busy())return;
            draft[el.dataset.assignmentOption]=el.checked;
            if(el.dataset.assignmentOption==='skipUntrained')refreshSettings();
        });
        $('#lssstat-assignment-schoolings-retry')?.addEventListener('click',()=>{
            if(busy())return;
            void ensureCatalog(true);refreshSettings();
        });
        const policy=$('#lssstat-assignment-policy');
        if(policy){policy.disabled=busy()||draft.skipUntrained;policy.onchange=()=>{if(!busy())draft.policy=policy.value;};}
        $('#lssstat-assignment-save')?.addEventListener('click',()=>{
            if(busy())return;
            const next=structuredClone(draft);
            for(const t of settingTypes()){
                const p=next.types[t.id];
                if(!p)continue;
                let target=assignmentTarget(p.target,t);
                if(target===null&&(p.ignored||(next.skipUntrained&&t.globalSkip&&!hasAdditionalTrainings(p)))){
                    target=assignmentTarget(saved.types[t.id]?.target,t);p.target=target;
                }
                if(target===null){
                    message=`${t.name}: Soll muss zwischen ${t.min} und ${t.max} liegen.`;refreshSettings();return;
                }
                try{
                    const rules=additionalTrainings(p.additionalTrainings,target);
                    if(rules.length){
                        if(!p.ignored){
                            const options=typeOptions(t.id);
                            // Unveränderte Altquoten bleiben bei fehlendem Katalog
                            // gespeichert, werden aber bis zur Prüfung nicht ausgeführt.
                            const unchanged=JSON.stringify(rules)===JSON.stringify(saved.types[t.id]?.additionalTrainings??[]);
                            if(!options&&!unchanged)throw Error('Schulzuordnung oder Lehrgangskatalog nicht verfügbar');
                            if(options){
                                const invalid=rules.filter(r=>!options.some(x=>x.key===r.key));
                                if(invalid.length)throw Error('Nicht verfügbare Ausbildung entfernen: '+invalid.map(r=>trainingLabel(catalog,r.key)??r.key).join(', '));
                            }
                        }
                        p.additionalTrainings=rules;
                    }else delete p.additionalTrainings;
                }catch(e){message=`${t.name}: ${e.message}.`;refreshSettings();return;}
                p.target=t.min===t.max||p.target==null||p.target===''?null:target;
            }
            try{
                saveAssignmentPreferences(next);saved=next;draft=structuredClone(next);preview=null;message='Einstellungen gespeichert.';
            }catch(e){message=`Speichern fehlgeschlagen: ${e.message}`;}
            state.page=0;render();
        });
    }
    function bindPersonnelAssignment(c) {
        activeRoot=c;
        const $ = sel => c.querySelector(sel);
        $('#lssstat-assignment-execute-plan')?.addEventListener('click',()=>void executePreview());
        $('#lssstat-assignment-direct')?.addEventListener('click',()=>void planAndExecute());
        $('#lssstat-assignment-plan')?.addEventListener('click', () => void runVerification(saved.skipFull===false,true));
        $('#lssstat-assignment-advanced')?.addEventListener('toggle', e => { if(e.currentTarget.isConnected) advancedOpen=e.currentTarget.open; });
        $('#lssstat-assignment-clear-cache')?.addEventListener('click', () => {
            if(busy()||!window.confirm('Alle gespeicherten Besatzungsprüfungen zurücksetzen? Keine Änderungen im Spiel.')) return;
            try { saveVerificationCache({}); cache=Object.create(null); cacheVersion++; preview=null; checkMessage='Verifikationscache zurückgesetzt.'; }
            catch(e){checkMessage=`Cache nicht zurückgesetzt: ${e.message}`;} render();
        });
        $('#lssstat-assignment-plan-prev')?.addEventListener('click', () => { previewPage--; render(); });
        $('#lssstat-assignment-plan-next')?.addEventListener('click', () => { previewPage++; render(); });
        $('#lssstat-assignment-verify')?.addEventListener('click', () => void runVerification(false));
        $('#lssstat-assignment-verify-all')?.addEventListener('click', () => void runVerification(true));
        $('#lssstat-assignment-verify-stop')?.addEventListener('click', e => { cancelCheck = true; e.currentTarget.disabled = true; render(); });
        if (checking) for (const id of ['center','type','status']) { const el = $('#lssstat-assignment-' + id); if (el) el.disabled = true; }
        const details=$('#lssstat-assignment-settings');
        const body=$('#lssstat-assignment-settings-body');
        if(details&&body){
            details.addEventListener('toggle',()=>{
                if(!details.isConnected||details.open===settingsOpen)return;
                settingsOpen=details.open;
                if(settingsOpen){
                    if(catalogStatus==='idle'||(catalogStatus==='ready'&&!schoolingLoader.isCurrent()))void ensureCatalog();
                    refreshSettings();
                }else{editingTraining=null;body.innerHTML='';}
            });
            if(settingsOpen)bindSettings(body);
        }
        // Bei vorhandenen eigenen Quoten im Hintergrund vorladen. Kein
        // Lehrgangsrequest auf Dashboard-Start oder reiner Statistikansicht.
        if((settingsOpen||requiredCatalog())&&(catalogStatus==='idle'||(catalogStatus==='ready'&&!schoolingLoader.isCurrent()))){
            void ensureCatalog();
            if(settingsOpen)refreshSettings();
        }
        $('#lssstat-assignment-center')?.addEventListener('change', e => { center = e.target.value; state.page = 0; render(); });
        $('#lssstat-assignment-type')?.addEventListener('change', e => { type = e.target.value; state.page = 0; render(); });
        $('#lssstat-assignment-status')?.addEventListener('change', e => { status = e.target.value; state.page = 0; render(); });
    }
    return { personnelAssignmentView, bindPersonnelAssignment };
}
