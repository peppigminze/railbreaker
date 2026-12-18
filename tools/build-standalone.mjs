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
// Doppelklick-Datei (file://) kann keine lokalen Module laden → three.js hier vom CDN (Ausnahme in pm-check.yml)
html = html.replace('"three": "./vendor/three/three.module.js"', '"three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"')
  .replace('"three/addons/": "./vendor/three/addons/"', '"three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"');
// Online-Bestenliste braucht eine echte Adresse (Firebase-Anmeldung geht nicht über file://) → in der Doppelklick-Datei weglassen
html = html.replace('<script src="pm-cloud.js"></script>\n', '').replace('<script src="pm-board.js"></script>\n', '');
html = html.replace('<script type="module" src="js/game.js"></script>',
  () => `<script type="module">\n// RAILBREAKER – gebündelt aus js/*.js (siehe README.md)\n${esc(bundle)}</script>`);
if (html.includes('src="js/game.js"') || html.includes('src="pm-kit.js"') || html.includes('pm-board.js') || html.includes('./vendor/three')) throw new Error('Ersetzung fehlgeschlagen');
writeFileSync('railbreaker-standalone.html', html);
console.log(`railbreaker-standalone.html: ${(html.length / 1024).toFixed(1)} KB`);
