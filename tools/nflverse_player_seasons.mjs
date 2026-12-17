// Writes nfl_seasons.js: full NFL regular-season lines before the seasons pfr_stats.js covers, from the public nflverse player stats
// (github.com/nflverse/nflverse-data, stats_player release), for every player who has appeared in the league. Same columns as pfr_stats.js (PFR_COLS).
// Games started is not in the nflverse table, so it is written as 0 and the player page leaves it out. Fantasy points are nflverse's standard PPR.
// usage: node tools/nflverse_player_seasons.mjs [firstYear] [lastYear]     (default 2012 to the season before the first PFR season)
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv } from './nflverse_team.mjs';

const load = (file, names) => { const m = { exports: {} }; new Function('module', readFileSync(file, 'utf8') + `;module.exports={${names}}`)(m); return m.exports; };
const { PFR_STATS, PFR_COLS } = load('pfr_stats.js', 'PFR_STATS,PFR_COLS');
const { PLAYER_BIRTHS } = load('birthdates.js', 'PLAYER_BIRTHS');
const norm = s => String(s).toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z0-9]/g, '');
const ALIAS = { 'hollywoodbrown': 'marquisebrown', 'joshuapalmer': 'joshpalmer', 'bamknight': 'zonovanknight', 'kennygainwell': 'kennethgainwell', 'robbieanderson': 'robbiechosen' };
const league = new Map();   // normalized name|pos -> league key
for (const k of new Set([...Object.keys(PFR_STATS), ...Object.keys(PLAYER_BIRTHS)])) { const [name, pos] = k.split('|'); if (!['QB', 'RB', 'WR', 'TE'].includes(pos)) continue; league.set(norm(name) + '|' + pos, k); }
const firstPfr = Math.min(...Object.values(PFR_STATS).flatMap(o => Object.keys(o).map(Number)));
const from = +process.argv[2] || 2012, to = +process.argv[3] || firstPfr - 1;
const n = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; }, r1 = x => Math.round(x * 10) / 10;
const out = {};
for (let y = from; y <= to; y++) {
  let text = null;
  try { const res = await fetch(`https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_reg_${y}.csv`, { signal: AbortSignal.timeout(90000) }); if (res.ok) text = await res.text(); } catch (e) { console.warn(`${y}: ${e.message}`); }
  if (!text) { console.warn(`${y}: not reachable`); continue; }
  const rows = parseCsv(text).filter(r => (r.season_type || 'REG') === 'REG' && ['QB', 'RB', 'WR', 'TE', 'FB'].includes(r.position)).map(r => ({ ...r, pos: r.position === 'FB' ? 'RB' : r.position, ppr: n(r.fantasy_points_ppr) }));
  const byPos = {}; rows.forEach(r => (byPos[r.pos] ||= []).push(r)); Object.values(byPos).forEach(a => a.sort((p, q) => q.ppr - p.ppr).forEach((r, i) => { r.posrank = i + 1; }));
  rows.slice().sort((p, q) => q.ppr - p.ppr).forEach((r, i) => { r.ovrank = i + 1; });
  let hit = 0;
  for (const r of rows) {
    const nm = norm(r.player_display_name || r.player_name), key = league.get((ALIAS[nm] || nm) + '|' + r.pos) || league.get(nm + '|' + r.pos); if (!key) continue;
    const b = PLAYER_BIRTHS[key], age = b ? Math.floor((Date.parse(`${y}-09-01`) - Date.parse(b)) / 31557600000) : 0;
    const vals = { tm: r.recent_team || '', age, g: n(r.games), gs: 0, cmp: n(r.completions), patt: n(r.attempts), pyds: n(r.passing_yards), ptd: n(r.passing_tds), int: n(r.passing_interceptions),
      ratt: n(r.carries), ryds: n(r.rushing_yards), rtd: n(r.rushing_tds), tgt: n(r.targets), rec: n(r.receptions), recyds: n(r.receiving_yards), rectd: n(r.receiving_tds),
      fl: n(r.sack_fumbles_lost) + n(r.rushing_fumbles_lost) + n(r.receiving_fumbles_lost), pm2: n(r.passing_2pt_conversions) + n(r.rushing_2pt_conversions) + n(r.receiving_2pt_conversions),
      ppr: r1(r.ppr), vbd: 0, posrank: r.posrank, ovrank: r.ovrank };
    (out[key] ||= {})[y] = PFR_COLS.map(c => vals[c]); hit++;
  }
  console.log(`${y}: ${rows.length} skill players, ${hit} in the league's files`);
}
writeFileSync('nfl_seasons.js', '// Written by tools/nflverse_player_seasons.mjs from the public nflverse player stats: NFL seasons before pfr_stats.js starts, same columns (PFR_COLS).\nconst NFL_SEASONS = ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length, 'players written to nfl_seasons.js');
