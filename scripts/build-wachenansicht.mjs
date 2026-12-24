// Deterministic standalone build: share the existing dashboard modules, no runtime dependency.
import { readFile,writeFile } from 'node:fs/promises';
const names=['verification','custom','assignment','planning','execution'];
const template=await readFile('src/wachenansicht/main.user.js','utf8');
const parts=[];
for(const name of names){
    let source=await readFile('src/modules/personnel-'+name+'.js','utf8');
    const exports=[...source.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map(m=>m[1]);
    source=source.replace(/^import \{ ([^}]+) \} from '\.\/personnel-(\w+)\.js';$/gm,(_,bindings,dep)=>'const { '+bindings+' } = '+dep+';');
    if(/^import /m.test(source))throw Error('Unexpected shared module import');
    source=source.replace(/^export /gm,'');
    parts.push('    const '+name+' = (() => {\n'+source+'\nreturn { '+exports.join(', ')+' };\n})();');
}
const output=template.replace('    // __SHARED_PERSONNEL_MODULES__',parts.join('\n'));
const path='userscripts/LSS-Wachenansicht.user.js';
if(process.argv.includes('--check')){
    if(output!==await readFile(path,'utf8'))throw Error('Wachenansicht-Bundle nicht aktuell: node scripts/build-wachenansicht.mjs');
}else await writeFile(path,output);
