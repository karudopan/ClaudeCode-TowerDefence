// Production build -> dist/ (upload the contents of dist/ or dist.zip to CrazyGames).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'locales'), { recursive: true });

await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: ['es2019', 'safari13'],
  outfile: path.join(out, 'game.js'), legalComments: 'none', drop: [], define: { 'window.__DEV__': 'false' },
});
await esbuild.build({ entryPoints: ['style.css'], minify: true, outfile: path.join(out, 'style.css'), target: ['safari13'] });

let html = fs.readFileSync('index.html', 'utf8');
html = html.replace('<script type="module" src="src/main.js"></script>', '<script type="module" src="game.js"></script>');
html = html.replace(/\n\s+/g, '\n');
fs.writeFileSync(path.join(out, 'index.html'), html);
for (const f of fs.readdirSync('locales')) {
  fs.writeFileSync(path.join(out, 'locales', f), JSON.stringify(JSON.parse(fs.readFileSync(path.join('locales', f), 'utf8'))));
}
let total = 0;
const list = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else { const s = fs.statSync(p).size; total += s; list.push([p, s]); } } };
walk(out);
for (const [p, s] of list) console.log(`${(s / 1024).toFixed(1).padStart(8)} KB  ${p}`);
console.log(`${(total / 1024).toFixed(1).padStart(8)} KB  total (${list.length} files)`);
try { execSync(`cd ${out} && rm -f ../dist.zip && zip -qr ../dist.zip .`); console.log('dist.zip:', (fs.statSync('dist.zip').size / 1024).toFixed(1), 'KB'); } catch (e) { console.log('zip not available; upload dist/ folder'); }
