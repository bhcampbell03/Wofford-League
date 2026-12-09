// Turns FantasyPros "Overall ADP Rankings" CSV exports into adp_fantasypros.js (const ADP_FP).
// Use:  node tools/adp_import.mjs 2024=path/to/2024.csv 2025=path/to/2025.csv 2026=path/to/2026.csv
// Years not named keep what adp_fantasypros.js already holds. Export the CSV before the draft each August
// (fantasypros.com/nfl/adp/ppr-overall.php, Export) and run this once; the site then compares each
// league pick with that preseason ADP. The AVG column (mean of the listed sources) is the ADP.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = 'adp_fantasypros.js';
const parseCsv = t => { const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; }
    else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows; };

// "Jahmyr Gibbs DET (6)" -> name, team;  "New York Jets DST (13)" -> "Jets D/ST";  "Tyreek Hill" (no team) stays as is
function player(raw, pos) {
  let s = raw.replace(/\s*\(\d+\)\s*$/, '').trim();
  if (pos === 'D/ST') { const w = s.replace(/\s+DST$/, '').trim().split(/\s+/); return { n: w[w.length - 1] + ' D/ST', team: '' }; }
  const m = s.match(/^(.*?)\s+([A-Z]{2,3})$/); return m ? { n: m[1], team: m[2] } : { n: s, team: '' };
}
const out = {};
if (existsSync(OUT)) { try { Object.assign(out, JSON.parse(readFileSync(OUT, 'utf8').replace(/^[\s\S]*?const ADP_FP\s*=\s*/, '').replace(/;\s*$/, ''))); } catch { /* start fresh */ } }
const args = process.argv.slice(2).map(a => a.split('=')).filter(a => /^\d{4}$/.test(a[0]) && a[1]);
if (!args.length) { console.error('Usage: node tools/adp_import.mjs 2026=path/to/FantasyPros_2026_Overall_ADP_Rankings.csv [...]'); process.exit(1); }
for (const [year, file] of args) {
  const rows = parseCsv(readFileSync(file, 'utf8')); const h = rows[0].map(x => x.trim());
  const iR = h.indexOf('Rank'), iP = h.indexOf('Player (Bye)'), iPos = h.indexOf('POS'), iA = h.indexOf('AVG');
  if ([iR, iP, iPos, iA].some(i => i < 0)) { console.error(`${file}: expected columns Rank, Player (Bye), POS, AVG`); process.exit(1); }
  const list = [];
  for (const r of rows.slice(1)) {
    const adp = parseFloat(r[iA]), rank = parseInt(r[iR], 10); if (!(adp > 0) || !(rank > 0)) continue;
    const pos = r[iPos].replace(/\d+$/, '').replace(/^DST$/, 'D/ST'); const p = player(r[iP], pos);
    list.push([p.n, pos, p.team, adp, rank]);
  }
  if (list.length < 100) { console.error(`${file}: only ${list.length} usable rows`); process.exit(1); }
  out[year] = list; console.log(`${year}: ${list.length} players (first: ${list[0][0]} ${list[0][3]}, last: ${list.at(-1)[0]} ${list.at(-1)[3]})`);
}
writeFileSync(OUT, '// Written by tools/adp_import.mjs from FantasyPros overall ADP exports. Each row: [name, position, team, ADP, rank].\nconst ADP_FP = ' + JSON.stringify(out) + ';\n');
