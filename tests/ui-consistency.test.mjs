import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDING_TYPE_FILTER_LABEL, STATUS_FILTER_LABEL, filterSelect, filterInteractionLocked } from '../src/ui/filters.js';
import { sortingDefinition } from '../src/ui/sort-definitions.js';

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
        'personnel':['id="lssstat-personnel-bulk-target"','id="lssstat-personnel-bulk-auto"','id="lssstat-personnel-bulk-phase"','id="lssstat-personnel-confirm"'],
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
    for(const [file,markers] of [['expansion',['exp-center','exp-type','exp-status']],['purchase',['cart-center','cart-type','cart-status']],['extension-build',['extbuild-center','extbuild-category','extbuild-kind','extbuild-status']]]){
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
