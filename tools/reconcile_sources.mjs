// Source reconciliation: every started or benched QB, RB, WR and TE line in the league files (ESPN points) against the same player-week in the public nflverse
// player stats (fantasy_points_ppr). Writes reconcile.js (RECONCILE) for the Analytics hub. Differences come from scoring rules (the league may not be pure PPR),
// stat corrections after the games, and name mismatches, so the report shows the typical gap by position before it lists single lines.
// usage: node tools/reconcile_sources.mjs [year ...]
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseCsv } from './nflverse_team.mjs';

const ctx = vm.createContext({});
vm.runInContext(readFileSync('data.js', 'utf8').replace(/\bconst\b/g, 'var') + '\n;', ctx);
const PS = ctx.PLAYER_SCORES || {};
const norm = s => String(s).toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z0-9]/g, '');
const years = process.argv.slice(2).map(Number).filter(Boolean), run = years.length ? years : Object.keys(PS).map(Number).sort();
const n = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
const out = { generated: new Date().toISOString().slice(0, 10), years: {}, pos: {}, rows: [] };
const POS = ['QB', 'RB', 'WR', 'TE'];
for (const y of run) {
  let text = null;
  try { const res = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${y}.csv`, { signal: AbortSignal.timeout(90000) }); if (res.ok) text = await res.text(); } catch {}
  if (!text) { console.warn(`${y}: not reachable`); continue; }
  const nv = new Map();
  for (const r of parseCsv(text)) { if ((r.season_type || 'REG') !== 'REG') continue; const k = `${r.week}|${norm(r.player_display_name || r.player_name)}|${r.position === 'FB' ? 'RB' : r.position}`; nv.set(k, n(r.fantasy_points_ppr)); }
  const s = { n: 0, matched: 0, within1: 0, sumAbs: 0, missing: 0 };
  for (const [wk, teams] of Object.entries(PS[y] || {})) for (const t of Object.values(teams)) for (const p of t) {
    if (!POS.includes(p.pos) || p.pts == null) continue; s.n++;
    const v = nv.get(`${wk}|${norm(p.name)}|${p.pos}`);
    if (v == null) { if (p.pts !== 0) s.missing++; continue; }
    const d = p.pts - v; s.matched++; s.sumAbs += Math.abs(d); if (Math.abs(d) <= 1) s.within1++;
    const q = out.pos[p.pos] ||= { n: 0, sum: 0, abs: 0 }; q.n++; q.sum += d; q.abs += Math.abs(d);
    if (Math.abs(d) >= 3) out.rows.push([y, +wk, p.name, p.pos, Math.round(p.pts * 10) / 10, Math.round(v * 10) / 10]);
  }
  out.years[y] = { n: s.n, matched: s.matched, within1: s.within1, meanAbs: s.matched ? +(s.sumAbs / s.matched).toFixed(2) : 0, missing: s.missing };
  console.log(y, JSON.stringify(out.years[y]));
}
Object.values(out.pos).forEach(q => { q.bias = +(q.sum / q.n).toFixed(2); q.meanAbs = +(q.abs / q.n).toFixed(2); delete q.sum; delete q.abs; });
out.total = out.rows.length;
try { out.dst = JSON.parse(readFileSync('data/verify_special_teams.json', 'utf8')).years; } catch {}
out.rows.sort((a, b) => Math.abs(b[4] - b[5]) - Math.abs(a[4] - a[5])); out.rows = out.rows.slice(0, 250);
writeFileSync('reconcile.js', '// Written by tools/reconcile_sources.mjs: league (ESPN) player points against nflverse PPR, by player-week.\nconst RECONCILE = ' + JSON.stringify(out) + ';\n');
console.log(JSON.stringify(out.pos), out.total, 'lines off by 3 or more');
