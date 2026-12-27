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

// BACKFILL=1: ESPN keeps the projection it showed for every past scoring period, so pull weeks already played.
// A week is stored only when the numbers look like projections (not the final scores written back), and weeks
// already saved live before kickoff are never replaced.
if (process.env.BACKFILL) {
  let all = {};
  if (existsSync(FILE)) { try { all = JSON.parse(readFileSync(FILE, 'utf8').replace(/^[\s\S]*?const ESPN_PROJ\s*=\s*/, '').replace(/;\s*$/, '')); } catch { all = {}; } }
  const done = [...new Set((sched.schedule || []).filter(g => g.winner && g.winner !== 'UNDECIDED').map(g => g.matchupPeriodId))].sort((a, b) => a - b);
  for (const w of done) {
    const have = all[SEASON]?.[w]; if (have && !have.bf) { console.log(`Week ${w}: saved live, kept.`); continue; }
    const data = await get(`${base}?scoringPeriodId=${w}&view=mRoster&view=mTeam`);
    const p = {}; let same = 0, both = 0;
    (data.teams || []).forEach(t => (t.roster?.entries || []).forEach(e => {
      const pl = e.playerPoolEntry?.player; if (!pl) return;
      const pr = (pl.stats || []).find(x => x.scoringPeriodId === w && x.statSourceId === 1), ac = (pl.stats || []).find(x => x.scoringPeriodId === w && x.statSourceId === 0);
      if (!pr) return; p[pl.id] = r2(pr.appliedTotal || 0);
      if (ac && (pr.appliedTotal || ac.appliedTotal)) { both++; if (Math.abs((pr.appliedTotal || 0) - (ac.appliedTotal || 0)) < 0.05) same++; } }));
    const n = Object.keys(p).length;
    if (n < 50) { console.log(`Week ${w}: only ${n} projections found, skipped.`); continue; }
    if (both && same / both > 0.35) { console.log(`Week ${w}: ${same} of ${both} projections equal the actual score, so ESPN has overwritten them; skipped.`); continue; }
    (all[SEASON] ||= {})[w] = { asOf: 'backfill', bf: 1, p }; console.log(`Week ${w}: ${n} projections saved from the past (${same} of ${both} match the actual).`);
  }
  writeFileSync(FILE, '// Written by tools/espn_projections.mjs: ESPN\'s last projection for each rostered player before his game.\nconst ESPN_PROJ = ' + JSON.stringify(all) + ';\n');
  process.exit(0);
}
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
let updated = 0, locked = 0, found = 0;
(data.teams || []).forEach(t => (t.roster?.entries || []).forEach(e => {
  const p = e.playerPoolEntry?.player; if (!p) return;
  const st = (p.stats || []).find(x => x.scoringPeriodId === week && x.statSourceId === 1);
  const k = kickoff[p.proTeamId];
  // a team on bye has no kickoff: its projection is 0, which is real information for the model
  if (k != null && new Date(k).getTime() <= now.getTime()) { locked++; return; }
  cur.p[p.id] = r2(st?.appliedTotal || 0); updated++; if (st) found++;
}));
cur.asOf = now.toISOString();
// GitHub can start a run hours late, when most teams have already kicked off. That is not a failure. Too few players on the
// rosters at all, or no projection for any of the players still to play, means ESPN sent bad data.
if (updated + locked < 50) { console.error(`ERROR: ESPN returned only ${updated + locked} rostered players; nothing written.`); process.exit(1); }
if (updated && !found) { console.error(`ERROR: ESPN sent no projections for the ${updated} players still to play; nothing written.`); process.exit(1); }
if (!updated) { console.log(`Week ${week}: all ${locked} players have already kicked off; nothing to update.`); process.exit(0); }
writeFileSync(FILE, '// Written by tools/espn_projections.mjs: ESPN\'s last projection for each rostered player before his game.\nconst ESPN_PROJ = ' + JSON.stringify(all) + ';\n');
console.log(`Week ${week}: ${updated} projections saved, ${locked} already kicked off and left as they were.`);
