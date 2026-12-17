// Team-game defense and offense lines from the public nflverse team stats (github.com/nflverse/nflverse-data, stats_team release).
// ESPN's box score leaves total yards at 0 for many games, which breaks the yards-allowed half of the defense projection and the D/ST check.
// Writes data/nfl/<year>/nflverse_team.json = {"<week>|<ABBR>": {y: net yards gained, s: sacks, i: interceptions, f: fumble recoveries, t: defensive and return TDs, sf: safeties, b: blocked kicks}}
// usage: node tools/nflverse_team.mjs [year ...]   (default: every season folder under data/nfl)
import { readdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';

const FIX = { LA: 'LAR', WAS: 'WSH', JAC: 'JAX', OAK: 'LV', SD: 'LAC', STL: 'LAR' };
export const abbrOf = a => FIX[a] || a;
export function parseCsv(text) {
  const rows = []; let f = '', r = [], q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f.replace(/\r$/, '')); rows.push(r); r = []; f = ''; } else f += c; }
  if (f || r.length) { r.push(f); rows.push(r); }
  const h = rows.shift() || []; return rows.filter(x => x.length > 1).map(x => Object.fromEntries(h.map((k, i) => [k, x[i]])));
}
const n = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
export function teamLines(csvRows) {
  const out = {};
  for (const r of csvRows) { if ((r.season_type || 'REG') !== 'REG') continue;
    out[`${r.week}|${abbrOf(r.team)}`] = {
      y: Math.round(n(r.passing_yards) + n(r.sack_yards_lost) + n(r.rushing_yards)), s: n(r.def_sacks), i: n(r.def_interceptions), f: n(r.fumble_recovery_opp),
      t: n(r.def_tds) + n(r.fumble_recovery_tds) + n(r.special_teams_tds), sf: n(r.def_safeties), b: n(r.def_punt_blocks) + n(r.def_pat_blocks) + n(r.def_fg_blocks) }; }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('nflverse_team.mjs')) {
  const all = existsSync('data/nfl') ? readdirSync('data/nfl').filter(d => /^\d{4}$/.test(d)).map(Number).sort() : [];
  const years = process.argv.slice(2).map(Number).filter(Boolean), run = years.length ? years : all;
  for (const y of run) {
    let text = null;
    for (const u of [`https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_${y}.csv`]) {
      try { const res = await fetch(u, { signal: AbortSignal.timeout(60000) }); if (res.ok) { text = await res.text(); break; } } catch (e) { console.warn(`${y}: ${e.message}`); } }
    if (!text) { console.warn(`${y}: nflverse team stats not reachable, keeping the old file`); continue; }
    const lines = teamLines(parseCsv(text)); if (!Object.keys(lines).length) { console.warn(`${y}: no rows`); continue; }
    const file = `data/nfl/${y}/nflverse_team.json`, body = JSON.stringify({ lines });
    if (existsSync(file) && readFileSync(file, 'utf8') === body) { console.log(`${y}: unchanged`); continue; }
    writeFileSync(file, body); console.log(`${y}: ${Object.keys(lines).length} team-games`);
  }
}
