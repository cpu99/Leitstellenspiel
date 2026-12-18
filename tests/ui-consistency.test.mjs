import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDING_TYPE_FILTER_LABEL, STATUS_FILTER_LABEL, filterSelect, extensionKindFilter, fitToolbarSelects, filterInteractionLocked } from '../src/ui/filters.js';
import { sortingDefinition } from '../src/ui/sort-definitions.js';
import { createExtensionBuildViews } from '../src/ui/views/extension-build.js';
import { createPersonnelViews } from '../src/ui/views/personnel.js';

const source=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');

test('UI: Gebäudetyp und Status verwenden gemeinsame Filterbeschriftungen',()=>{
    assert.equal(BUILDING_TYPE_FILTER_LABEL,'Gebäudetyp');
    assert.equal(STATUS_FILTER_LABEL,'Status');
    assert.match(filterSelect('type',BUILDING_TYPE_FILTER_LABEL,'all',[['all','Alle Gebäudetypen']]),/Gebäudetyp: <select/);
    const status=source('ui/views/status.js');
    assert.match(status,/'stationType',\s*BUILDING_TYPE_FILTER_LABEL,\s*buildingTypeOptions\s*\],\s*\[\s*'station',\s*'Aktivstatus'/);
    for(const [file,id] of [['expansion','exp'],['purchase','cart']]){
        const s=source('ui/views/'+file+'.js');
        assert.ok(s.includes("'"+id+"-type',BUILDING_TYPE_FILTER_LABEL"));
        assert.ok(s.includes("'"+id+"-status',STATUS_FILTER_LABEL"));
        assert.equal(sortingDefinition(file).columns.Gebäudetyp({categoryName:'Polizeiwache'}),'Polizeiwache');
    }
    assert.ok(source('ui/views/extension-build.js').includes("'extbuild-category',BUILDING_TYPE_FILTER_LABEL"));
});

test('UI: Massenaktionen verwenden gemeinsame Klasse; Kaufleiste enthält Start und Ergebnis',()=>{
    const cls='lssstat-bulk-action';
    const cases={
        'extensions':['data-row-bulk="activate"','data-row-bulk="deactivate"','data-bulk="activate"','data-bulk="deactivate"','id="lssstat-write-confirm"'],
        'status':['data-building-bulk="on"','data-building-bulk="off"','id="lssstat-building-confirm"'],
        'personnel':['id="lssstat-personnel-bulk-target"','id="lssstat-personnel-bulk-phase"','id="lssstat-personnel-confirm"'],
        'personnel-assignment':['id="lssstat-assignment-direct"','id="lssstat-assignment-execute-plan"'],
        'trailers':['id="lssstat-trailer-bulk"','id="lssstat-trailer-confirm"'],
        'expansion':['id="exp-execute"']
    };
    for(const [file,markers] of Object.entries(cases)){
        const s=source('ui/views/'+file+'.js');
        for(const marker of markers){
            const pos=s.indexOf(marker);
            assert.ok(pos>=0,file+': '+marker);
            assert.ok(s.slice(s.lastIndexOf('<button',pos),pos+marker.length+150).includes(cls),file+': '+marker);
        }
    }
    assert.ok(source('ui/views/purchase.js').includes("id==='cart-buy'?'class="+String.fromCharCode(34)+cls));
    const s=source('ui/views/extension-build.js');
    assert.ok(s.includes("id==='extbuild-buy'?'class="+String.fromCharCode(34)+cls));
    const bar=s.split('\n').find(l=>l.includes('toolbar lssstat-extension-purchase-bar'));
    assert.ok(bar.includes('extbuild-reserve')&&bar.includes('extbuild-buy')&&bar.includes('purchaseSummary'));
    assert.match(source('ui/styles.css'),/button\.lssstat-bulk-action\s*\{[^}]*background: var\(--red\)[^}]*color: #fff/s);
});

test('UI: reine Filter bleiben bei notwendigem Datenreload bedienbar, nicht während aktiver Aktionen',()=>{
    const manager={singleBusy:false,isBlocked:()=>true};
    assert.equal(filterInteractionLocked({writeNeedsRefresh:true},manager),false);
    assert.equal(filterInteractionLocked({},manager),false);
    for(const field of ['loading','writing','pending','buildingBulkPending','personnelPending']){
        assert.equal(filterInteractionLocked({[field]:true},manager),true);
    }
    assert.equal(filterInteractionLocked({},manager,true),true);
    assert.equal(filterInteractionLocked({},{singleBusy:true}),true);
    for(const [file,markers] of [['expansion',['exp-center','exp-type','exp-status']],['purchase',['cart-center','cart-type','cart-extension','cart-status']],['extension-build',['extbuild-center','extbuild-category','extbuild-kind','extbuild-status']]]){
        const s=source('ui/views/'+file+'.js');
        for(const id of markers){
            const markup=s.split('\n').find(l=>l.includes("'"+id+"'")&&l.includes('filterLocked()')&&!l.includes('on('));
            assert.ok(markup,file+': '+id+' filter markup');
            assert.ok(s.includes("onFilter('"+id+"'")||s.split('\n').some(l=>l.includes("on('"+id+"'")&&l.includes('filterLocked()')),file+': '+id+' binding');
        }
    }
});
test('UI: Aktivieren nutzt grüne Variante, Deaktivieren und Kauf behalten roten Grundstil',()=>{
    const css=source('ui/styles.css');
    assert.match(css,/\[data-building-bulk="on"\][\s\S]*?background: #237b48/);
    assert.match(css,/\[data-row-bulk="activate"\][\s\S]*?background: #237b48/);
    assert.match(css,/\[data-bulk="activate"\][\s\S]*?background: #237b48/);
    assert.match(css,/\[data-action-direction="activate"\][\s\S]*?background: #237b48/);
    assert.ok(source('ui/views/extensions.js').includes('data-action-direction='));
    assert.ok(source('ui/views/status.js').includes('data-action-direction='));
});

test('UI: produktive Kaufleisten enthalten Start, Reserve und Rückmeldung; keine separate Erweiterungsprüfung',()=>{
    for(const [file,start,reserve] of [['purchase','cart-buy','cart-reserve'],['expansion','exp-execute','exp-reserve'],['extension-build','extbuild-buy','extbuild-reserve']]){
        const s=source('ui/views/'+file+'.js');
        const bar=s.split('\n').find(l=>l.includes(start)&&l.includes(reserve));
        assert.ok(bar&&bar.includes('purchaseSummary'),file);
    }
    const ext=source('ui/views/extension-build.js');
    assert.ok(!ext.includes('extbuild-check')&&!ext.includes('Entwicklungsstand'));
    assert.ok(ext.includes('checkLine:checkExtensionLine'));
    const purchase=source('ui/views/purchase.js');
    assert.ok(purchase.split('\n').some(l=>l.includes('cart-status')&&l.includes('cart-expand')));
    assert.ok(purchase.split('\n').some(l=>l.includes('cart-all')&&l.includes('lssstat-plan-summary')));
    const expansion=source('ui/views/expansion.js');
    assert.ok(expansion.split('\n').some(l=>l.includes('exp-reset')&&l.includes('lssstat-plan-summary')));
    assert.ok(expansion.includes('expanded+=item.target-before;spent+=cost'));
});

test('UI: Erweiterungsbau liefert tatsächlich HTML und nicht undefined',()=>{
    const station={id:'42',name:'SEG',typeId:'12',center:'ohne',extBought:0};
    const state={search:'',data:{stations:[station],centers:[],buildingMeta:{12:{caption:'SEG',extensions:[{caption:'Führung',credits:25000}]}},rawExtensionsByBuilding:new Map([['42',[]]]),centerById:new Map()}};
    const pageRows=rows=>({items:rows,pageCtl:''});
    const {extensionBuildView}=createExtensionBuildViews({state,actionManager:{isBlocked:()=>false},pageRows,render:()=>{}});
    const html=extensionBuildView();
    assert.equal(typeof html,'string');
    assert.match(html,/id="extbuild-buy"/);
    assert.match(html,/Warenkorb \(0 Bauaufträge\)/);
    assert.match(html,/Erweiterungen auswählen/);
    assert.match(html,/Wachen auswählen/);
    assert.match(html,/option value="12"/);
});
test('UI: gemeinsame Werbeauswahl mit Premiumstandard, manueller Alternative und korrekter Ausführung',()=>{
    const make=(premium,phase=null)=>{
        const state={data:{centers:[]},personnelPhase:phase,personnelTarget:null,personnelCenter:'all',personnelType:'all',personnelFilter:'all'};
        const calls=[],rows=[
            {id:'1',name:'A',type:'Feuerwache',personal:10,personalTarget:20,hiringAutomatic:false,hiringPhase:0},
            {id:'2',name:'B',type:'Feuerwache',personal:10,personalTarget:20,hiringAutomatic:false,hiringPhase:2},
            {id:'3',name:'C',type:'Feuerwache',personal:10,personalTarget:0,hiringAutomatic:false,hiringPhase:0},
            {id:'4',name:'D',type:'Feuerwache',personal:10,personalTarget:20,hiringAutomatic:true,hiringPhase:0}
        ];
        const view=createPersonnelViews({state,actionManager:{},personnelManager:{
            personnelDefault:()=>20,personnelDesiredTarget:()=>20,personnelTargetInputValue:()=>'',personnelAvailableTypes:()=>[],
            personnelRows:()=>rows,personnelPremium:()=>premium,personnelPrepare:(action,ids)=>calls.push({action,ids,phase:state.personnelPhase}),personnelConfirm:()=>{}
        },pageRows:rows=>({items:rows,pageCtl:''}),render:()=>{}});
        const handlers=new Map(),button={dataset:{personPhase:'1'}};
        view.bindPersonnel({querySelector:selector=>({addEventListener:(event,fn)=>handlers.set(selector+':'+event,fn)}),
            querySelectorAll:selector=>selector==='[data-person-phase]'?[button]:[]});
        return {state,view,handlers,calls,button};
    };
    for(const premium of [true,false,null]){
        const f=make(premium),html=f.view.personnelView();
        assert.ok(!html.includes('lssstat-personnel-bulk-auto')&&!html.includes('data-person-auto'));
        assert.equal(html.includes('option value="auto"'),premium===true);
        assert.match(html,premium===true?/option value="auto"\s+selected/:/option value="3"\s+selected/);
        assert.match(html,/Werbung bei 2 Wachen starten/);
        f.handlers.get('#lssstat-personnel-bulk-phase:click')();
        assert.equal(f.calls[0].action,premium===true?'auto':'phase');
        if(premium!==true)assert.equal(f.calls[0].phase,3);
        f.handlers.get('#lssstat-personnel-phase:change')({target:{value:'1'}});
        assert.match(f.view.personnelView(),/option value="1"\s+selected/);
        f.button.onclick();
        assert.deepEqual(f.calls[1],{action:'phase',ids:['1'],phase:1});
    }
});


test('UI: gemeinsamer Erweiterungsfilter setzt konkrete Kategorie und verfügbare Optionen voraus',()=>{
    const opts=[['Zelle','Zelle']];
    const locked=extensionKindFilter('extension','all',opts,false);
    assert.match(locked,/<select id="extension" disabled>/);
    assert.match(locked,/Gebäudetyp wählen/);
    assert.doesNotMatch(locked,/Zelle/);
    assert.match(extensionKindFilter('extension','all',[],true),/<select id="extension" disabled>/);
    assert.match(extensionKindFilter('extension','all',[],true),/Keine Erweiterungen/);
    const ready=extensionKindFilter('extension','Zelle',opts,true);
    assert.doesNotMatch(ready,/disabled/);
    assert.match(ready,/<option value="Zelle" selected>/);
    assert.match(extensionKindFilter('extension','all',opts,true,true),/disabled/);
    for(const file of ['purchase','extension-build'])assert.match(source('ui/views/'+file+'.js'),/extensionKindFilter\(/);
});

test('UI: Filterbreite folgt Auswahl in nativen und älteren Browsern',t=>{
    const previous=globalThis.CSS;
    t.after(()=>{if(previous===undefined)delete globalThis.CSS;else globalThis.CSS=previous;});
    for(const modern of [true,false]){
        globalThis.CSS={supports:(property,value)=>property==='field-sizing'&&value==='content'&&modern};
        const widths=[],measured=[],listeners={},probes=[];
        const options=['Alle','Eine sehr lange Erweiterung'].map(label=>({label,cloneNode:()=>({label})}));
        const select={options,selectedIndex:0,size:0,style:{setProperty:(name,value)=>{if(name==='width')widths.push(value);}},
            addEventListener:(name,fn)=>listeners[name]=fn,parentElement:{append:probe=>probes.push(probe)},
            cloneNode:()=>({style:{setProperty:()=>{}},removeAttribute:()=>{},append(option){this.only=option;},
                getBoundingClientRect(){measured.push(this.only.label);return {width:this.only.label.length*8+32};},remove(){probes.pop();}})};
        const root={querySelectorAll:selector=>{assert.equal(selector,'.toolbar select:not([multiple])');return [select];}};
        fitToolbarSelects(root);
        assert.equal(select.title,'Alle');
        select.selectedIndex=1;listeners.change();assert.equal(select.title,'Eine sehr lange Erweiterung');
        assert.deepEqual(widths,modern?[]:['64px',String(options[1].label.length*8+32)+'px']);
        assert.deepEqual(measured,modern?[]:options.map(o=>o.label));assert.equal(probes.length,0);
    }
    assert.match(source('ui/styles.css'),/\.toolbar select:not\(\[multiple\]\)\s*\{[^}]*field-sizing:content[^}]*max-width:min\(100%,30rem\)/s);
    assert.match(source('app.js'),/content\.innerHTML = html;\s*fitToolbarSelects\(content\);/);
});
