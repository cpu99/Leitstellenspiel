export const fmt = n =>
Number(n || 0).toLocaleString('de-DE');

export const low = s =>
String(s ?? '').toLocaleLowerCase('de');

export const esc = s =>
String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

export const inc = (o, k, n = 1) =>
o[k] = (o[k] || 0) + n;

export const sorted = o =>
Object.entries(o).sort(
    (a, b) =>
    b[1] - a[1] ||
    a[0].localeCompare(b[0], 'de')
);

export const sleep = ms =>
new Promise(r => setTimeout(r, ms));
