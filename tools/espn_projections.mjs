// Saves ESPN's own projection for every rostered player before his game starts, into espn_proj.js:
//   ESPN_PROJ[season][week] = {asOf, p: {espnPlayerId: projected points}}
// The site blends these with its own numbers and grades both on the report card. A player's number is only
// overwritten while his team has not kicked off, so what is stored is the last projection ESPN made before the game.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID (repo secrets); SEASON, ESPN_HOST, NOW optional.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const { ESPN_LEAGUE_ID: LEAGUE, ESPN_S2: S2, ESPN_SWID: SWID } = process.env;
if (!LEAGUE || !S2 || !SWID) { console.error('ERROR: ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID are required.'); process.exit(1); }
const HOST = process.env.ESPN_HOST || 'https://lm-api-reads.fantasy.espn.com';
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
const SEASON = Number(process.env.SEASON) || (now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);
const FILE = 'espn_proj.js', r2 = n => Math.round(n * 100) / 100;

async function get(path) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(HOST + path, { signal: AbortSignal.timeout(25000),
        headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-proj)' } });
      if (res.status === 401 || res.status === 403) throw new Error(`HTTP ${res.status}: the ESPN cookies have expired. Update the repo secrets.`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
  throw last;
}

const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;
const sched = await get(`${base}?view=mMatchupScore`);
const open = (sched.schedule || []).filter(g => g.home && g.away && (!g.winner || g.winner === 'UNDECIDED')).map(g => g.matchupPeriodId);
if (!open.length) { console.log('No week left to project.'); process.exit(0); }
const week = Math.min(...open);
const pro = await get(`/apis/v3/games/ffl/seasons/${SEASON}?view=proTeamSchedules_wl`);
const kickoff = {};
(pro.settings?.proTeams || []).forEach(t => { const g = t.proGamesByScoringPeriod?.[week]?.[0]; if (g) kickoff[t.id] = g.date; });
const data = await get(`${base}?scoringPeriodId=${week}&view=mRoster&view=mTeam`);

let all = {};
if (existsSync(FILE)) { try { all = JSON.parse(readFileSync(FILE, 'utf8').replace(/^[\s\S]*?const ESPN_PROJ\s*=\s*/, '').replace(/;\s*$/, '')); } catch { all = {}; } }
const cur = ((all[SEASON] ||= {})[week] ||= { asOf: now.toISOString(), p: {} });
let updated = 0, locked = 0;
(data.teams || []).forEach(t => (t.roster?.entries || []).forEach(e => {
  const p = e.playerPoolEntry?.player; if (!p) return;
  const st = (p.stats || []).find(x => x.scoringPeriodId === week && x.statSourceId === 1);
  const k = kickoff[p.proTeamId];
  // a team on bye has no kickoff: its projection is 0, which is real information for the model
  if (k != null && new Date(k).getTime() <= now.getTime()) { locked++; return; }
  cur.p[p.id] = r2(st?.appliedTotal || 0); updated++;
}));
cur.asOf = now.toISOString();
if (updated < 50) { console.error(`ERROR: only ${updated} players had a projection; nothing written.`); process.exit(1); }
writeFileSync(FILE, '// Written by tools/espn_projections.mjs: ESPN\'s last projection for each rostered player before his game.\nconst ESPN_PROJ = ' + JSON.stringify(all) + ';\n');
console.log(`Week ${week}: ${updated} projections saved, ${locked} already kicked off and left as they were.`);
