// Baut railbreaker-standalone.html neu: index.html, darin pm-kit.js inline und js/*.js als ein Modul.
// Aufruf im Projektordner: node tools/build-standalone.mjs   (braucht esbuild, wird bei Bedarf per npx geholt)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const bundle = execFileSync('npx', ['--yes', 'esbuild@0.28.2', 'js/game.js', '--bundle', '--format=esm',
  '--external:three', '--external:three/addons/*', '--log-level=warning'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
let html = readFileSync('index.html', 'utf8');
const kit = readFileSync('pm-kit.js', 'utf8');
html = html.replace('<script src="pm-kit.js"></script>', () => `<script>\n${esc(kit)}</script>`);
html = html.replace('<script type="module" src="js/game.js"></script>',
  () => `<script type="module">\n// RAILBREAKER – gebündelt aus js/*.js (siehe README.md)\n${esc(bundle)}</script>`);
if (html.includes('src="js/game.js"') || html.includes('src="pm-kit.js"')) throw new Error('Ersetzung fehlgeschlagen');
writeFileSync('railbreaker-standalone.html', html);
console.log(`railbreaker-standalone.html: ${(html.length / 1024).toFixed(1)} KB`);
