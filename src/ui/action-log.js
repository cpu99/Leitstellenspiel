import { esc, fmt } from '../core/utils.js';

// Einträge bleiben vollständig erhalten; nur die sichtbare Höhe ist auf zehn Zeilen begrenzt.
// Die Generationsnummer trennt aufeinanderfolgende Vorgänge mit derselben Element-ID.
export function renderLogEntry(entry) {
    const text=String(typeof entry==='object'&&entry!==null?entry.text??'':entry).replace(/\r?\n/g,' ');
    const vehicleId=typeof entry==='object'&&entry!==null?String(entry.vehicleId??''):'';
    if(!/^[1-9]\d*$/.test(vehicleId))return esc(text);
    const token='#'+vehicleId+':',index=text.indexOf(token);
    if(index<0)return esc(text);
    return esc(text.slice(0,index))+'<a class="lssstat-log-vehicle" href="/vehicles/'+vehicleId+'/zuweisung" target="_blank" rel="noopener noreferrer" title="Personalzuweisung öffnen">#'+vehicleId+'</a>'+esc(text.slice(index+token.length-1));
}
export function renderActionLog({id,generation=0,entries,label='Änderungsprotokoll',defaultOpen=false}) {
    if (!entries?.length) return '';
    return '<details id="'+esc(id)+'" class="lssstat-action-log" data-log-generation="'+esc(generation)+'" '+(defaultOpen?'open':'')+'>'+
        '<summary>'+esc(label)+' ('+fmt(entries.length)+')</summary>'+
        '<div id="'+esc(id)+'-scroll" class="lssstat-action-log-scroll" tabindex="0" aria-label="'+esc(label)+' – scrollbare Einträge">'+
        entries.map(entry=>'<div class="lssstat-action-log-entry">'+renderLogEntry(entry)+'</div>').join('')+
        '</div></details>';
}

export function createLogState() {
    const saved=new Map();
    function capture(root) {
        for(const details of root.querySelectorAll('.lssstat-action-log')) {
            const scroll=details.querySelector('.lssstat-action-log-scroll');
            const generation=details.dataset.logGeneration;
            const prev=saved.get(details.id);
            const same=prev?.generation===generation;
            let top=same?prev.top:null, left=same?prev.left:0;
            if(details.open&&scroll?.clientHeight){
                const atBottom=scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<=2;
                top=atBottom?null:scroll.scrollTop;
                left=scroll.scrollLeft;
            }
            saved.set(details.id,{generation,open:details.open,top,left});
        }
    }
    function restore(root) {
        for(const details of root.querySelectorAll('.lssstat-action-log')) {
            const scroll=details.querySelector('.lssstat-action-log-scroll');
            const prev=saved.get(details.id);
            const same=prev?.generation===details.dataset.logGeneration;
            if(same)details.open=prev.open;
            let top=same?prev.top:null, left=same?prev.left:0;
            const apply=()=>{
                if(details.open&&scroll?.clientHeight){
                    scroll.scrollTop=top??scroll.scrollHeight;
                    scroll.scrollLeft=left;
                }
            };
            // Aufklappen auch ohne weiteren Render: zunächst zum neuesten Eintrag.
            details.addEventListener('toggle',()=>{if(details.isConnected&&details.open)apply();});
            scroll?.addEventListener('scroll',()=>{
                if(!details.open||!scroll.clientHeight)return;
                top=scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<=2?null:scroll.scrollTop;
                left=scroll.scrollLeft;
            });
            apply();
        }
    }
    return {capture,restore};
}
