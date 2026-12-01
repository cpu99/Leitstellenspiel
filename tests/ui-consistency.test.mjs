import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDING_TYPE_FILTER_LABEL, STATUS_FILTER_LABEL, filterSelect } from '../src/ui/filters.js';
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
