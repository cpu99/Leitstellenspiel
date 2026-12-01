import { creditAmount } from '../modules/expansion.js';
import { personnelServerBuilding } from './api.js';

async function request(path, accept, method='GET') {
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',
        redirect:'follow',signal:AbortSignal.timeout(30000),headers:{Accept:accept}});
    if (!response.ok || new URL(response.url,location.origin).origin!==location.origin ||
        /\/(?:users\/)?sign_in(?:\/|$)/.test(new URL(response.url,location.origin).pathname))
        throw Error('Kaufanfrage fehlgeschlagen: HTTP '+response.status);
    return response;
}
export function parsePurchaseCredits(data) {
    // Ausschließlich den aktuell verfügbaren persönlichen Creditbestand lesen.
    // Gesamtverdienst, Verbandscredits und Coins sind kein Kaufbudget.
    if (!data || !Object.hasOwn(data,'credits_user_current'))
        throw Error('Creditbestand fehlt in /api/userinfo (credits_user_current)');
    return creditAmount(data.credits_user_current);
}
export async function readPurchaseCredits() {
    const data=await (await request('/api/userinfo','application/json')).json();
    return parsePurchaseCredits(data);
}
export const readPurchaseBuilding = personnelServerBuilding;
export function levelPurchasePath(id,target) {
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(target) || target<1 || target>100)
        throw Error('Ungültige Ausbaustufe');
    return '/buildings/'+id+'/expand_do/credits?level='+(target-1);
}
// Nur exakt passende Credit-Links aus der echten Ausbauseite zulassen.
// Kein Rückgriff auf Coins, Erweiterungen, generierte Kauf-URLs oder unklare Preise.
export function parseLevelQuote(doc,id,target,origin) {
    const path=levelPurchasePath(id,target);
    const links=[...doc.querySelectorAll('a[href]')].filter(a=>{
        try { const u=new URL(a.getAttribute('href'),origin);
            return u.origin===origin && u.pathname+u.search===path && !u.hash &&
                !a.matches('.disabled,[disabled],[aria-disabled="true"]') &&
                (!a.getAttribute('data-method') || a.getAttribute('data-method').toLowerCase()==='get');
        } catch {return false;}
    });
    if (links.length!==1) throw Error('Credit-Ausbauangebot nicht eindeutig gefunden');
    return {path,cost:parseCreditLinkText(links[0].textContent)};
}
export function parseCreditLinkText(text) {
    const label=text.trim().replace(/\s+/g,' ');
    // Explizite, ganzzahlige Creditpreise in üblichen Button-Beschriftungen.
    // Mehrdeutige Beträge und Coins bleiben unzulässig.
    const amount='(\\d{1,3}(?:\\.\\d{3})+|\\d{1,3}(?: \\d{3})+|\\d+)';
    const match=label.match(new RegExp('^(?:Credits?\\s*:?\\s*)?'+amount+'(?:\\s+Credits?)?$','i')) ||
        label.match(new RegExp('^(?:Ausbauen|Ausbau|Kaufen|Erweitern)(?:\\s+für)?\\s*[:–-]?\\s*(?:\\(\\s*'+amount+'\\s+Credits?\\s*\\)|'+amount+'\\s+Credits?)$','i'));
    if (!match) throw Error('Creditpreis im Ausbauangebot nicht eindeutig. Linktext: '+JSON.stringify(label.slice(0,200)));
    return creditAmount((match[1]??match[2]).replace(/[. ]/g,''));
}
export async function readLevelQuote(id,target) {
    levelPurchasePath(id,target);
    const response=await request('/buildings/'+id+'/expand','text/html');
    if (new URL(response.url,location.origin).pathname!=='/buildings/'+id+'/expand')
        throw Error('Ausbauseite nicht eindeutig');
    const doc=new DOMParser().parseFromString(await response.text(),'text/html');
    return parseLevelQuote(doc,id,target,location.origin);
}
export async function requestLevelPurchase(quote,id,target) {
    if (quote?.path!==levelPurchasePath(id,target) || !Number.isSafeInteger(quote.cost) || quote.cost<=0)
        throw Error('Nicht zugelassenes Credit-Kaufangebot');
    // Keine automatischen Wiederholungen, auch bei Timeout nicht.
    await request(quote.path,'text/html');
}

export function vehiclePurchasePath(id,type) {
    if(!/^[1-9]\d*$/.test(String(id))||!/^\d+$/.test(String(type)))throw Error('Ungültige Fahrzeug- oder Wachen-ID');
    return '/buildings/'+id+'/vehicle/'+id+'/'+type+'/credits?building='+id;
}
// return_tab ist ein optionaler Rücksprung-Tab, keine Fahrzeugkennung.
// Nur einen einfachen Tab-Bezeichner erlauben; alle anderen Parameter bleiben gesperrt.
export function validVehiclePurchasePath(path,id,type) {
    const expected=vehiclePurchasePath(id,type);
    if(path===expected)return true;
    const prefix=expected+'&return_tab=';
    if(typeof path!=='string'||!path.startsWith(prefix))return false;
    const tab=path.slice(prefix.length);
    return tab.length>0&&!/[^A-Za-z0-9_-]/.test(tab);
}
export function vehicleOfferDiagnostic(doc,id,type,origin) {
    const expected=vehiclePurchasePath(id,type);
    const candidates=[...doc.querySelectorAll('a[href]')].filter(a=>{
        try{
            const u=new URL(a.getAttribute('href'),origin);
            return u.origin===origin && u.pathname===expected.split('?')[0];
        }catch{return false;}
    });
    if(!candidates.length)return 'Kein Credit-Link für Fahrzeugtyp '+type+' im Markt';
    return candidates.slice(0,3).map(a=>{
        const u=new URL(a.getAttribute('href'),origin);
        const disabled=a.matches('.disabled,[disabled],[aria-disabled="true"]');
        const ancestor=Boolean(a.closest?.('.disabled,[aria-disabled="true"]'));
        const title=a.getAttribute('title')||a.getAttribute('data-original-title')||'';
        return 'Link '+u.pathname+u.search+' · Button '+(disabled?'gesperrt':'aktiv')+(ancestor?' · übergeordnetes Element gesperrt':'')+' · '+(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,120)+(title?' · '+title.slice(0,160):'');
    }).join(' | ');
}
export function parseVehicleQuote(doc,id,type,origin) {
    vehiclePurchasePath(id,type);
    const links=[...doc.querySelectorAll('a[href]')].filter(a=>{
        try{
            const u=new URL(a.getAttribute('href'),origin);
            return u.origin===origin && !u.username && !u.password && validVehiclePurchasePath(u.pathname+u.search,id,type) && !u.hash &&
                !a.matches('.disabled,[disabled],[aria-disabled="true"]') &&
                !a.closest?.('.disabled,[aria-disabled="true"]') &&
                (!a.getAttribute('data-method')||a.getAttribute('data-method').toLowerCase()==='get');
        }catch{return false;}
    });
    if(!links.length)return null;
    if(links.length!==1)throw Error('Fahrzeugangebot nicht eindeutig');
    const u=new URL(links[0].getAttribute('href'),origin);
    return {path:u.pathname+u.search,cost:parseCreditLinkText(links[0].textContent)};
}
export async function readVehicleMarket(id) {
    if(!/^[1-9]\d*$/.test(String(id)))throw Error('Ungültige Wache');
    const path='/buildings/'+id+'/vehicles/new';
    const response=await request(path,'text/html');
    if(new URL(response.url,location.origin).pathname!==path)throw Error('Fahrzeugmarkt nicht eindeutig erreichbar');
    return new DOMParser().parseFromString(await response.text(),'text/html');
}
export async function requestVehiclePurchase(quote,id,type) {
    if(!validVehiclePurchasePath(quote?.path,id,type)||!Number.isSafeInteger(quote.cost)||quote.cost<=0)throw Error('Nicht zugelassenes Fahrzeugangebot');
    await request(quote.path,'text/html');
}

// Kleinwachen: ausschließlich normaler Credit-Umbau via POST; keine Coins,
// kein Abbruch und kein sofortiges Fertigstellen eines laufenden Umbaus.
export function smallUpgradePath(id) {
    if(!/^[1-9]\d*$/.test(String(id)))throw Error('Ungültige Wachen-ID');
    return '/buildings/'+id+'/small_expand';
}
export function parseSmallUpgrade(doc,id,origin,now=Date.now()) {
    const path=smallUpgradePath(id);
    const alerts=[...doc.querySelectorAll('.alert')].filter(a=>{
        const text=(a.textContent??'').replace(/\s+/g,' ');
        return /Es handelt sich um eine kleine /i.test(text)&&/Umbau dauert 24 Stunden/i.test(text);
    });
    if(alerts.length!==1)return {status:'unknown',reason:'Kleinwachen-Umbauhinweis nicht eindeutig'};
    const alert=alerts[0],text=(alert.textContent??'').replace(/\s+/g,' ');
    const remaining=text.match(/Restzeit:\s*(\d{1,3}:[0-5]\d:[0-5]\d)\b/i);
    const links=[...alert.querySelectorAll('a[href]')].filter(a=>{
        try{
            const u=new URL(a.getAttribute('href'),origin);
            return u.origin===origin&&!u.username&&!u.password&&u.pathname===path&&!u.search&&!u.hash&&
                a.getAttribute('data-method')?.toLowerCase()==='post'&&
                !a.matches('.disabled,[disabled],[aria-disabled="true"]')&&!a.closest?.('.disabled,[aria-disabled="true"]')&&
                /^Gebäude umbauen\s*\(\s*(?:\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+|\d+)\s+Credits\s*\)$/i.test(a.textContent.trim().replace(/\s+/g,' '));
        }catch{return false;}
    });
    // Die Restzeit wird im Browser per JavaScript befüllt. Im abgerufenen
    // Roh-HTML kann das Countdown-Element leer sein. Nur den eindeutig
    // identifizierten Kleinwachen-Timer (-200) als Datenquelle lesen.
    const timers=[...text.matchAll(/registerExtensionTimer\s*\(\s*["']extension_countdown_-200["']\s*,\s*["']extension_countdown_-200["']\s*,\s*(\d{13})\s*\)/g)];
    const timer=timers.length===1?Number(timers[0][1]):null;
    const validTimer=Number.isSafeInteger(timer)&&timer>0&&Number.isFinite(now);
    const pendingHint=/Restzeit:/i.test(text)&&/Jetzt fertigstellen/i.test(text)&&/Abbrechen/i.test(text);
    if(pendingHint&&!links.length&&!/Gebäude umbauen\s*\(\s*[\d.\s]+\s+Credits\s*\)/i.test(text)&&timers.length<=1&&(remaining||validTimer)){
        if(remaining)return {status:'pending',remaining:remaining[1]};
        const seconds=Math.max(0,Math.ceil((timer-now)/1000));
        const duration=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
        return {status:'pending',remaining:duration};
    }
    if(/Restzeit:|Jetzt fertigstellen|extension_countdown_-200/i.test(text))
        return {status:'unknown',reason:'Umbauzustand widersprüchlich (Restzeit: '+(remaining?'vorhanden':'leer')+', Umbau-Timer: '+(validTimer?'eindeutig':timers.length?'mehrdeutig':'fehlt')+', Creditangebot: '+links.length+')'};
    if(links.length!==1)return {status:'unknown',reason:'Credit-Umbauangebot nicht eindeutig'};
    const cost=creditAmount(links[0].textContent.match(/\(\s*([\d. \u00a0\u202f]+)\s+Credits\s*\)/i)[1].replace(/[.\s]/g,''));
    const csrf=doc.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    if(!cost||!csrf)return {status:'unknown',reason:'Creditpreis oder CSRF-Token fehlt'};
    return {status:'ready',path,cost,csrf};
}
export async function readSmallUpgrade(id) {
    smallUpgradePath(id);
    const path='/buildings/'+id;
    const response=await request(path,'text/html');
    if(new URL(response.url,location.origin).pathname!==path)throw Error('Gebäudeseite nicht eindeutig erreichbar');
    return parseSmallUpgrade(new DOMParser().parseFromString(await response.text(),'text/html'),id,location.origin);
}
export async function requestSmallUpgrade(quote,id) {
    if(quote?.status!=='ready'||quote.path!==smallUpgradePath(id)||!Number.isSafeInteger(quote.cost)||quote.cost<=0||
        typeof quote.csrf!=='string'||!quote.csrf)throw Error('Nicht zugelassenes Credit-Umbauangebot');
    const response=await fetch(quote.path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'follow',
        signal:AbortSignal.timeout(30000),headers:{Accept:'text/html','Content-Type':'application/x-www-form-urlencoded','X-CSRF-Token':quote.csrf},
        body:new URLSearchParams({_method:'post',authenticity_token:quote.csrf}).toString()});
    const url=new URL(response.url,location.origin);
    if(!response.ok||url.origin!==location.origin||/\/(?:users\/)?sign_in(?:\/|$)/.test(url.pathname))
        throw Error('Umbau-Anfrage fehlgeschlagen: HTTP '+response.status);
}
