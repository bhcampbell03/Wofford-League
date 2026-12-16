// Writes birthdates.js: PLAYER_BIRTHS["Name|POS"] = "YYYY-MM-DD" for every player in the league's box scores.
// Source: the public nflverse players table (github.com/nflverse/nflverse-data, players release). Matches on ESPN id first,
// then on name and position group. Needs: npm i --no-save playwright
//   node tools/build_birthdates.mjs
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage();
await page.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r => r.abort());
await page.goto(pathToFileURL(resolve('index.html')).href + '?skin=off#/home');
await page.waitForFunction(() => typeof plNameMap === 'function', null, { timeout: 30000 });
const players = await page.evaluate(() => {
  const out = {};
  Object.values(PLAYER_SCORES).forEach(yr => Object.values(yr).forEach(wk => Object.values(wk).forEach(rows => rows.forEach(r => {
    if (r.pos === 'D/ST') return; const k = r.name + '|' + r.pos; if (!out[k]) out[k] = r.i || (PLAYER_IDS[k] || null);
  }))));
  Object.values(DRAFTS).forEach(d => (d.picks || []).forEach(p => { if (p.position !== 'D/ST') { const k = p.player + '|' + p.position; if (!(k in out)) out[k] = null; } }));
  return out;
});
await browser.close();

const res = await fetch('https://github.com/nflverse/nflverse-data/releases/download/players/players.csv');
if (!res.ok) throw new Error('players.csv ' + res.status);
const text = await res.text();
const rows = []; { let i = 0, f = '', r = [], q = false;
  for (; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; } else if (c !== '\r') f += c; } }
const H = rows[0], ix = n => H.indexOf(n);
const norm = s => s.toLowerCase().replace(/[^a-z]/g, '').replace(/(jr|sr|ii|iii|iv)$/, '');
const byEspn = {}, byName = {};
rows.slice(1).forEach(r => { const b = r[ix('birth_date')]; if (!b) return;
  const e = r[ix('espn_id')]; if (e) byEspn[e] = b;
  const k = norm(r[ix('display_name')]); (byName[k] = byName[k] || []).push({ b, pos: r[ix('position')], last: +r[ix('last_season')] || 0 }); });
const ALIAS = { 'Kenneth Gainwell': 'Kenny Gainwell' };   // names the league and nflverse spell differently
const out = {}; let miss = [];
Object.keys(players).forEach(k => {
  const [name, pos] = k.split('|'); const id = players[k];
  let b = id && byEspn[String(Math.abs(id))];
  if (!b) { const c = (byName[norm(ALIAS[name] || name)] || []).slice().sort((a, z) => z.last - a.last); const hit = c.find(x => x.pos === pos) || c[0]; b = hit && hit.b; }
  if (b) out[k] = b; else miss.push(k);
});
// Hand-entered dates for players the public table lacks: birthdates_manual.json, {"Name|POS":"YYYY-MM-DD"}.
if (existsSync('birthdates_manual.json')) { const m = JSON.parse(readFileSync('birthdates_manual.json', 'utf8')); Object.keys(m).forEach(k => { if (!out[k]) { out[k] = m[k]; const i = miss.indexOf(k); if (i >= 0) miss.splice(i, 1); } }); }
writeFileSync('birthdates.js', '// Written by tools/build_birthdates.mjs from the public nflverse players table.\nconst PLAYER_BIRTHS = ' + JSON.stringify(out) + ';\n');
console.log(`Wrote birthdates.js: ${Object.keys(out).length} of ${Object.keys(players).length} players; ${miss.length} without a birthdate.`);
if (miss.length) console.log('Missing sample:', miss.slice(0, 15).join(', '));
