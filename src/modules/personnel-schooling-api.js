import { external } from '../core/api.js';
import { trainingCatalog } from './personnel-custom.js';

const KEY='personnel_schooling_catalog_v1';
export const SCHOOLING_TTL=24*60*60*1000;

// Nur auf Bedarf, unabhängig vom normalen Datenladen; eine Anfrage pro
// Sitzung/Cache-Laufzeit. Ein Fehler blockiert weder das Dashboard noch
// Zuweisungen ohne eigene Ausbildungsquoten.
export function createSchoolingLoader({
    fetchSchoolings=()=>external('https://api.lss-manager.de/de_DE/schoolings'),
    now=()=>Date.now(), read=(key,fallback)=>GM_getValue(key,fallback),
    write=(key,value)=>GM_setValue(key,value)
}={}) {
    let catalog=null, pending=null, loadedAt=0;
    const isCurrent=()=>{const time=now();return !!catalog&&time>=loadedAt&&time-loadedAt<SCHOOLING_TTL;};
    return {
        isCurrent,
        load(){
            const time=now();
            if(isCurrent())return Promise.resolve(catalog);
            if(pending)return pending;
            try {
                const saved=read(KEY,null);
                if(saved && Number.isFinite(saved.at)&&saved.at<=time&&time-saved.at<SCHOOLING_TTL){
                    catalog=trainingCatalog(saved.raw);loadedAt=saved.at;
                    return Promise.resolve(catalog);
                }
            }catch{/* falscher oder nicht verfügbarer Cache */}
            pending=Promise.resolve().then(fetchSchoolings).then(raw=>{
                catalog=trainingCatalog(raw);loadedAt=now();
                try{write(KEY,{at:loadedAt,raw});}catch{/* Sitzungscache reicht */}
                return catalog;
            }).finally(()=>{pending=null;});
            return pending;
        }
    };
}
