import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { table, hrefB, detailEntries, buildingLevelView, personnelSelect, createPagination } from '../src/ui/tables.js';
import { createSearchFilter } from '../src/ui/filters.js';
import { createCharts } from '../src/ui/charts.js';
import { createShell, batchProgressView, estimatedRemaining } from '../src/ui/shell.js';

test('UI: Tabellen, Links und Auswahloptionen maskieren Daten', () => {
    const html = table([['<Name>'], ['Zahl', true]], '<tr><td>Test</td></tr>', ['70%', '30%'], 'test"class');
    assert.match(html, /&lt;Name&gt;/);
    assert.match(html, /class="num"/);
    assert.match(html, /width:70%/);
    assert.match(html, /test&quot;class/);
    assert.match(hrefB({ id: 'a/b', name: '<Wache>' }), /\/buildings\/a%2Fb/);
    assert.match(hrefB({ id: 1, name: '<Wache>' }), /&lt;Wache&gt;/);
    assert.match(detailEntries({ '<RTW>': 5 }, 'Typen'), /&lt;RTW&gt;: <b>5/);
    assert.match(personnelSelect('example', 2, [['2', '<Test>']]), /selected[^]*&lt;Test&gt;/);
});

test('UI: Seitennavigation begrenzt Seite und liefert maximal 100 Zeilen', () => {
    const state = { page: 99 };
    const { pageRows } = createPagination(state);
    const rows = Array.from({length: 250}, (_, i) => i);
    let page = pageRows(rows);
    assert.equal(state.page, 2);
    assert.deepEqual(page.items, rows.slice(200));
    assert.match(page.pageCtl, /data-step="1"\s+disabled/);
    state.page = -1;
    page = pageRows(rows);
    assert.equal(state.page, 0);
    assert.equal(page.items.length, 100);
    assert.match(page.pageCtl, /data-step="-1"\s+disabled/);
    state.page = 8;
    assert.deepEqual(pageRows([]).items, []);
    assert.equal(state.page, 0);
});

test('UI: Suche berücksichtigt aktuelle Eingabe, ID und Organisation', () => {
    const state = { search: '' };
    const filter = createSearchFilter(state);
    const rows = [{name:'Ärzte', id: 12, org:'Rettungsdienst'}, {name:'Wache', id: 13, org:'Feuerwehr'}];
    assert.equal(filter(rows), rows);
    state.search = '  ÄRZ  '; assert.deepEqual(filter(rows), [rows[0]]);
    state.search = '13'; assert.deepEqual(filter(rows), [rows[1]]);
    state.search = 'FEUERWEHR'; assert.deepEqual(filter(rows), [rows[1]]);
    state.search = 'xyz'; assert.deepEqual(filter(rows), []);
});

test('UI: Ausbaustufen behandeln Nullwerte und maximale Stufe', () => {
    assert.match(buildingLevelView({level:0,maxLevel:0}), /Keine regulären Ausbaustufen/);
    assert.equal(buildingLevelView({level:null,maxLevel:10}), '—');
    assert.match(buildingLevelView({level:4,maxLevel:null}), /4 \/ \?/);
    assert.match(buildingLevelView({level:4,maxLevel:10}), /width:40%/);
    assert.match(buildingLevelView({level:10,maxLevel:10}), /complete/);
});

test('UI: Diagramme zeigen absolute und relative Werte, einschließlich Kleinwachen', () => {
    const state = { charts: false, mode:'absolute', tab:'buildingtypes' };
    const data = [{name:'Wachen', n:20, small:5}, {name:'Sonstige', n:5, small:0}];
    const { charts } = createCharts({state, root:null, chartData: org => org === 'Feuerwehr' ? data : []});
    assert.doesNotMatch(charts(), /data-chart=/);
    state.charts = true;
    assert.match(charts(), /data-chart="Feuerwehr"/);
    assert.match(charts(), /davon\s+5 Kleinwachen/);
    assert.match(charts(), /Keine Einträge/);
    state.mode = 'relative';
    assert.match(charts(), /80 %/);
    assert.match(charts(), /davon\s+25 % Kleinwachen/);
});

test('UI: Diagramm-Hover und Tastaturfokus aktualisieren die Beschriftung', () => {
    const elements = [0,1].map(i => ({ dataset:{slice:String(i)}, classList:{toggle(name,v){this.active=v;}} }));
    const labels = Object.fromEntries(['.pie-center','.pie-value','.chart-focus'].map(k=>[k,{textContent:''}]));
    const node = {dataset:{chart:'Feuerwehr'}, querySelectorAll:()=>elements, querySelector:k=>labels[k]};
    const { bindCharts } = createCharts({state:{tab:'buildingtypes'}, root:{querySelectorAll:()=>[node]}, chartData:()=>[{name:'Wachen', n:20, small:5},{name:'Sonstige', n:5, small:0}]});
    bindCharts(); elements[0].onmouseenter();
    assert.equal(labels['.pie-center'].textContent,'Wachen');
    assert.equal(labels['.pie-value'].textContent,'20 · 80 %');
    assert.equal(elements[0].classList.active,true);
    elements[0].onmouseleave(); assert.equal(labels['.pie-center'].textContent,'25 gesamt');
    elements[1].onfocus(); assert.equal(labels['.pie-center'].textContent,'Sonstige');
    elements[1].onblur(); assert.equal(labels['.pie-value'].textContent,'');
});

test('UI: Shell verbindet Laden, Export, Suche, Abbruch, Theme und Schließen', async t => {
    const nodes = new Map(), head = {children:[],append(el){this.children.push(el);}}, body = {children:[],append(el){this.children.push(el);},classList:{contains:()=>true}};
    const handlers = {}, calls = [];
    const doc = {head,body,querySelector:()=>null,addEventListener:(k,fn)=>handlers[k]=fn,createElement(tag){return {tag,style:{},dataset:{},children:[],classList:{add(x){this.value=x;}},append(el){this.children.push(el);},setAttribute(){},querySelector(k){if(!nodes.has(k))nodes.set(k,{dataset:{}});return nodes.get(k);}};}};
    const oldDoc=globalThis.document, oldObserver=globalThis.MutationObserver;
    globalThis.document=doc;
    let observer;
    globalThis.MutationObserver=class {constructor(fn){observer=fn;} observe(){}};
    try {
        const state={search:'',page:5,writing:false,loadAbort:{abort(){calls.push('abort');}}};
        const css=await readFile(new URL('../src/ui/styles.css',import.meta.url),'utf8');
        const { root, $, progress, clearSearch, renderBatchProgress }=createShell({css,state,render:()=>calls.push('render'),load:()=>calls.push('load'),exportCSV:()=>calls.push('export'),onSearchChange:()=>calls.push('search')});
        assert.equal(head.children[0].textContent,css);
        assert.equal(body.children[0].classList.value,'lssstat-fallback');
        const launcher=body.children[0].children[0];
        launcher.onclick(); assert.equal(root.style.display,'flex'); assert.equal(root.dataset.theme,'dark');
        $('#lssstat-load').onclick(); $('#lssstat-export').onclick(); $('#lssstat-cancel').onclick();
        $('#lssstat-search').oninput({target:{value:'RTW'}}); assert.equal(state.search,'RTW'); assert.equal(state.page,0);
        assert.deepEqual(calls,['render','load','export','abort','search','render']);
        clearSearch(); assert.equal(state.search,''); assert.equal($('#lssstat-search').value,'');
        progress('Fertig'); assert.equal($('#lssstat-progress').textContent,'Fertig');
        assert.equal($('#lssstat-batch-progress').hidden,true);
        state.batchProgress={label:'Test',total:4,changed:1,skipped:1,errors:0,phase:'running'};
        renderBatchProgress();
        assert.equal($('#lssstat-batch-progress').hidden,false);
        assert.equal($('#lssstat-progress').hidden,true);
        assert.equal($('#lssstat-batch-count').textContent,'2 / 4 (50 %)');
        assert.equal($('#lssstat-batch-bar').value,50);
        state.batchProgress=null; progress('Lade ...');
        assert.equal($('#lssstat-progress').hidden,false);
        state.writing=true; handlers.keydown({key:'Escape'}); assert.equal(root.style.display,'flex');
        state.writing=false; handlers.keydown({key:'Escape'}); assert.equal(root.style.display,'none');
        body.classList.contains=()=>false; observer(); assert.equal(root.dataset.theme,'light');
        launcher.onclick(); $('#lssstat-close').onclick(); assert.equal(root.style.display,'none');
    } finally { if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc; if(oldObserver===undefined)delete globalThis.MutationObserver;else globalThis.MutationObserver=oldObserver; }
});


test('Fortschrittsanzeige: Prozent, Stopp, Fehler und Abschluss', () => {
    const batch={label:'Personal',total:17,changed:10,skipped:1,errors:0,phase:'running'};
    assert.equal(batchProgressView(null),null);
    assert.equal(batchProgressView(batch).count,'11 / 17 (64 %)');
    assert.equal(batchProgressView(batch,true).phase,'stopping');
    const error=batchProgressView({...batch,errors:1,phase:'error'},true);
    assert.equal(error.count,'12 / 17 (70 %)');
    assert.match(error.title,/vollständig neu laden/);
    assert.equal(batchProgressView({...batch,changed:16,phase:'done'}).percent,100);
});

test('Restzeit nutzt gemessene Laufzeit; bei weniger als zwei Einheiten keine Schätzung',()=>{
    const batch={total:10,changed:2,skipped:0,errors:0,phase:'running',startedAt:1000};
    assert.equal(estimatedRemaining(batch,11000),'Restzeit: ca. 40 Sek.');
    assert.equal(estimatedRemaining({...batch,changed:1},11000),'Restzeit: wird ermittelt …');
    assert.equal(estimatedRemaining({...batch,phase:'done'},11000),'');
    assert.equal(batchProgressView(batch,true,11000).eta,'');
});
