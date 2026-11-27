// Single-file playable preview build (no CrazyGames SDK, locales inlined).
// Usage: node tools/build-artifact.mjs <out.html>
import * as esbuild from 'esbuild';
import fs from 'node:fs';
const out = process.argv[2] || 'dist/lantern-keep-preview.html';
const js = (await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2019', 'safari13'], write: false, legalComments: 'none' })).outputFiles[0].text;
const css = (await esbuild.build({ entryPoints: ['style.css'], minify: true, write: false, target: ['safari13'] })).outputFiles[0].text;
const locales = {};
for (const f of fs.readdirSync('locales')) locales[f.replace('.json', '')] = JSON.parse(fs.readFileSync('locales/' + f, 'utf8'));
const html = fs.readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type="module"')).trim();
const page = `<title>Lantern Keep</title>
<style>:root{color-scheme:dark}html,body{height:100%;background:#070b22;color:#f4f1ff}${css}</style>
${body}
<script>window.__LOCALES=${JSON.stringify(locales).replace(/</g, '\\u003c')};</script>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
`;
fs.writeFileSync(out, page);
console.log(out, (page.length / 1024).toFixed(1) + ' KB');
