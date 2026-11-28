import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

// ==========================================
// PROJEKTKONFIGURATION
// ==========================================

const VERSION = '3.0.0-dev.4';

// ==========================================
// USERSCRIPT-METADATEN
// ==========================================

const originalHeader = await readFile(
    'src/userscript-header.txt',
    'utf8'
);

const header = originalHeader
    .replace(
        /^\/\/\s+@name[ \t]+.*$/m,
        '// @name         LSS Dashboard (Entwicklung)'
    )
    .replace(
        /^\/\/\s+@version[ \t]+.*$/m,
        `// @version      ${VERSION}`
    )
    .replace(
        /^\/\/\s+@namespace[ \t]+.*$/m,
        '// @namespace    local.lss.dashboard.dev'
    )
    .replace(
        /^\/\/[ \t]+@(updateURL|downloadURL)[ \t]+.*(?:\r?\n|$)/gm,
        ''
    );

// ==========================================
// BUILD
// ==========================================

await build({
    entryPoints: ['src/app.js'],

    outfile: 'dist/management.user.js',

    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'esnext',

    minify: false,
    charset: 'utf8',
    legalComments: 'inline',

    banner: {
        js: header.trimEnd()
    },

    logLevel: 'info'
});

console.log(
    `Build erfolgreich: Version ${VERSION}`
);