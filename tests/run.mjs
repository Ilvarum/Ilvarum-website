// ILVARUM · Prüfungen für alle Seiten.
// Aufruf: node tests/run.mjs            (prüft alles, Platzhalter nur als Hinweis)
//         node tests/run.mjs --start    (vor dem Start: Platzhalter sind dann Fehler)
// Braucht das npm-Paket "playwright" mit Chromium.
import http from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const START = process.argv.includes('--start');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

let failures = 0, notes = 0;
const ok = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failures++; console.log('  FEHLER ' + msg); } };
const note = msg => { notes++; console.log('  HINWEIS ' + msg); };

// Kleiner Server, der sich wie GitHub Pages verhält: Ordner liefern index.html, Unbekanntes 404.html mit Status 404.
const server = http.createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(ROOT, path);
  try {
    const st = await stat(file);
    if (st.isDirectory()) {
      if (!path.endsWith('/')) { res.writeHead(301, { Location: path + '/' }); return res.end(); }
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    res.end(await readFile(join(ROOT, '404.html')));
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const PAGES = ['/', '/impressum/', '/datenschutz/', '/gibt-es-nicht/'];
const LEGAL = ['/impressum/', '/datenschutz/'];
const browser = await chromium.launch();

async function open(path, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, javaScriptEnabled: opts.js !== false, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const problems = [], foreign = [];
  page.on('console', m => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const t = m.text();
    if (/GL Driver Message/.test(t)) return;                            // Meldung des Software-Grafiktreibers im Testbrowser, nicht der Seite
    if (opts.expect404 && /status of 404/.test(t)) return;              // die 404-Seite meldet ihren eigenen Status
    problems.push(t);
  });
  page.on('pageerror', e => problems.push('Skriptfehler: ' + e.message));
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) foreign.push(r.url()); });
  page.on('requestfailed', r => problems.push('Laden fehlgeschlagen: ' + r.url()));
  const resp = await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(opts.wait ?? 600);
  return { ctx, page, problems, foreign, status: resp.status() };
}

// 1. Jede Seite lädt sauber, auf Desktop und Handy, mit und ohne Skripte.
for (const path of PAGES) {
  console.log(`\nSeite ${path}`);
  for (const [label, opts] of [['Desktop', {}], ['Handy', { viewport: { width: 390, height: 844 } }], ['ohne Skripte', { js: false }], ['wenig Bewegung', { reduced: true }]]) {
    const { ctx, page, problems, foreign, status } = await open(path, { ...opts, expect404: path === '/gibt-es-nicht/' });
    ok(status === (path === '/gibt-es-nicht/' ? 404 : 200), `${label}: Status ${status}`);
    ok(problems.length === 0, `${label}: keine Fehler in der Konsole` + (problems.length ? ' → ' + problems.join(' | ') : ''));
    ok(foreign.length === 0, `${label}: lädt nichts von fremden Servern` + (foreign.length ? ' → ' + foreign.join(', ') : ''));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(overflow <= 0, `${label}: kein seitliches Scrollen (${overflow}px)`);
    await ctx.close();
  }
}

// 2. Alle Links innerhalb der Seite führen irgendwohin.
console.log('\nLinks');
const seen = new Set();
for (const path of PAGES.slice(0, 3)) {
  const { ctx, page } = await open(path);
  const links = await page.$$eval('a[href]', as => as.map(a => a.href));
  for (const href of links) {
    if (!href.startsWith('http://127.0.0.1') || seen.has(href)) continue;
    seen.add(href);
    const url = new URL(href);
    const res = await fetch(url.origin + url.pathname);
    let anchorOk = true;
    if (url.hash) {
      const p2 = await ctx.newPage();
      await p2.goto(url.href);
      anchorOk = await p2.evaluate(id => !!document.getElementById(id), decodeURIComponent(url.hash.slice(1)));
      await p2.close();
    }
    ok(res.status === 200 && anchorOk, `${path} → ${url.pathname}${url.hash}`);
  }
  await ctx.close();
}

// 3. Suchmaschinen: Impressum und Datenschutz bleiben draußen, die Startseite nicht.
console.log('\nSuchmaschinen');
for (const path of PAGES) {
  const html = await (await fetch(BASE + path)).text();
  const robots = (html.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '';
  if (LEGAL.includes(path)) ok(/noindex/.test(robots), `${path} hat noindex`);
  else if (path === '/') ok(!/noindex/.test(robots), '/ ist für Suchmaschinen offen');
}
const sitemap = await readFile(join(ROOT, 'sitemap.xml'), 'utf8');
ok(!/impressum|datenschutz/.test(sitemap), 'Sitemap nennt Impressum und Datenschutz nicht');
const robotsTxt = await readFile(join(ROOT, 'robots.txt'), 'utf8');
ok(!/Disallow:\s*\/(impressum|datenschutz)/i.test(robotsTxt), 'robots.txt sperrt die Rechtstexte nicht (sonst sähe Google das noindex nicht)');

// 4. Name und Anschrift: lesbar für Menschen, nicht im Quelltext.
console.log('\nName und Anschrift');
const texts = [];
for (const path of LEGAL) {
  const withJs = await open(path);
  const shown = await withJs.page.$$eval('.enc', els => els.map(e => ({ text: e.textContent.trim(), visible: e.getBoundingClientRect().width > 0 })));
  ok(shown.length >= 3 && shown.every(s => s.text && s.visible), `${path}: mit Skript als Text lesbar (${shown.length} Angaben)`);
  shown.forEach(s => texts.push(s.text));
  await withJs.ctx.close();
  const noJs = await open(path, { js: false });
  const svgs = await noJs.page.$$eval('.enc svg', els => els.map(e => { const r = e.getBoundingClientRect(); return r.width > 10 && r.height > 8; }));
  ok(svgs.length >= 3 && svgs.every(Boolean), `${path}: ohne Skript als Grafik sichtbar`);
  await noJs.ctx.close();
}
async function* files(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules'].includes(e.name) || e.name === 'rechtsangaben.json') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p); else if (/\.(html|css|js|mjs|json|xml|txt|md|svg|py)$/.test(e.name)) yield p;
  }
}
const secrets = [...new Set(texts)].filter(t => !t.startsWith('['));
const open_ = [...new Set(texts)].filter(t => t.startsWith('['));
if (open_.length) {
  if (START) ok(false, 'Impressum: echte Angaben fehlen noch → ' + open_.join(', '));
  else note('Impressum: noch Platzhalter ' + open_.join(', '));
}
let leaks = [];
for await (const f of files(ROOT)) {
  const s = await readFile(f, 'utf8');
  for (const t of secrets) if (s.includes(t)) leaks.push(f.replace(ROOT, ''));
}
ok(leaks.length === 0, 'Name und Anschrift stehen in keiner Datei im Klartext' + (leaks.length ? ' → ' + leaks.join(', ') : ''));

// 5. Inhaltliche Regeln.
console.log('\nInhalt');
for await (const f of files(ROOT)) {
  if (!f.endsWith('.html')) continue;
  const visible = (await readFile(f, 'utf8')).replace(/<[^>]+>/g, ' ');
  ok(!/\bKI\b/.test(visible), `${f.replace(ROOT, '')}: kein „KI“`);
  ok(!/Psychotherapeut/.test(visible), `${f.replace(ROOT, '')}: kein „Psychotherapeut“`);
  const holders = visible.match(/\[[^\]\n]{2,40}\]/g) || [];
  if (holders.length) {
    if (START) ok(false, `${f.replace(ROOT, '')}: Platzhalter vor dem Start ersetzen → ${holders.join(', ')}`);
    else note(`${f.replace(ROOT, '')}: noch Platzhalter ${holders.join(', ')}`);
  }
}
const cname = (await readFile(join(ROOT, 'CNAME'), 'utf8')).trim();
ok(cname === 'ilvarum.de', 'CNAME ist ilvarum.de');

await browser.close();
server.close();
console.log(`\n${failures ? failures + ' Fehler' : 'Alles in Ordnung'}${notes ? ', ' + notes + ' Hinweise' : ''}.`);
process.exit(failures ? 1 : 0);
