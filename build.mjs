import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { VERSION, EDITIONS, createHeader, assertStatisticsBundle } from './scripts/edition-build.mjs';

const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => arg !== '--release')) throw Error('Unbekannte Build-Option');
const release = args.includes('--release');
const original = await readFile('src/userscript-header.txt', 'utf8');
const results = [];
for (const edition of Object.keys(EDITIONS)) {
    const outfile = `dist/${edition}.user.js`;
    const result = await build({
        entryPoints: [`src/entries/${edition}.js`], outfile,
        bundle: true, format: 'iife', platform: 'browser', target: 'esnext',
        loader: { '.css': 'text' }, minify: false, charset: 'utf8', legalComments: 'inline',
        banner: { js: createHeader(original, edition, { release }) },
        metafile: true, write: false, logLevel: 'info'
    });
    if (result.outputFiles.length !== 1) throw Error(`Unerwartete Ausgabe: ${edition}`);
    const file = result.outputFiles[0];
    if (edition === 'statistics') assertStatisticsBundle(result.metafile, file.text);
    results.push({ outfile, file, edition });
}
// Erst nach erfolgreicher Prüfung beider Builds werden Dateien geschrieben.
await mkdir('dist', { recursive: true });
for (const { outfile, file, edition } of results) {
    await writeFile(outfile, file.contents);
    console.log(`${outfile}: ${(file.contents.length / 1024).toFixed(1)} KiB (${edition})`);
}
console.log(`Build erfolgreich: Version ${VERSION} (${release ? 'Release' : 'Test'}); Statistik-Abhängigkeitsprüfung bestanden`);
