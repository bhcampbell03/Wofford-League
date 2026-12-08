// Pulls the current season from ESPN's private-league API and writes a scrape JSON
// in the same shape the bookmarklet produced (playerScores / schedule / fullSchedule),
// so tools/merge_scrape.py can fold it into data.js.
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (repo secrets)
//       SEASON   optional, e.g. 2026 (default: the season in progress)
//       OUT      optional output path (default: scrape.json)
//       ESPN_HOST optional API host override (used by the local test only)
import { writeFileSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID;
const S2 = process.env.ESPN_S2;
const SWID = process.env.ESPN_SWID;
const HOSTS = process.env.ESPN_HOST
  ? [process.env.ESPN_HOST]
  : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const OUT = process.env.OUT || 'scrape.json';

function die(msg) { console.error('ERROR: ' + msg); process.exit(1); }
if (!LEAGUE) die('ESPN_LEAGUE_ID is not set (add it as a repo secret).');
if (!S2 || !SWID) die('ESPN_S2 and ESPN_SWID are not set (add them as repo secrets).');

// NFL season year: Aug-Dec is this calendar year, Jan-Jul still belongs to last year's season.
const now = new Date();
const SEASON = Number(process.env.SEASON) || (now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);

const POSITIONS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST', 7: 'P', 9: 'DT', 10: 'DE', 11: 'LB', 12: 'CB', 13: 'S' };
const BENCH_SLOTS = [20, 21];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path, attempt = 1) {
  let lastErr;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, {
        headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-refresh)' },
      });
      if (res.status === 401 || res.status === 403)
        die(`ESPN returned HTTP ${res.status}. The espn_s2 / SWID cookies have expired or are wrong. Sign in to ESPN in a browser, copy fresh cookie values, and update the repo secrets.`);
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${host}`);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`non-JSON response from ${host} (${ct})`);
      return await res.json();
    } catch (e) { lastErr = e; }
  }
  if (attempt < 3) { await sleep(1500 * attempt); return get(path, attempt + 1); }
  throw lastErr;
}

const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;
const teamName = t => (t.name || `${t.location || ''} ${t.nickname || ''}`).trim();
const applied = (player, week, source) => {
  if (!player.stats) return null;
  let s = player.stats.find(x => x.scoringPeriodId === week && x.statSourceId === source);
  if (!s && source === 0) s = player.stats.find(x => x.scoringPeriodId === week);
  return s && typeof s.appliedTotal === 'number' ? Math.round(s.appliedTotal * 100) / 100 : null;
};

// ---- schedule ----
const sched = await get(`${base}?view=mMatchupScore&view=mTeam`);
const names = {};
(sched.teams || []).forEach(t => { names[t.id] = teamName(t); });
if (Object.keys(names).length < 2) die('ESPN returned no teams. Check ESPN_LEAGUE_ID and the season.');

const byWeek = {};
(sched.schedule || []).forEach(g => {
  if (!g.home || !g.away) return;                       // bye slots
  (byWeek[g.matchupPeriodId] = byWeek[g.matchupPeriodId] || []).push({
    home: names[g.home.teamId], homeScore: g.home.totalPoints,
    away: names[g.away.teamId], awayScore: g.away.totalPoints,
    tier: g.playoffTierType || 'NONE',
    played: !!g.winner && g.winner !== 'UNDECIDED',
  });
});
const weeks = Object.keys(byWeek).map(Number).sort((a, b) => a - b);
if (!weeks.length) die(`ESPN returned no schedule for ${SEASON}.`);

const played = [], full = [];
let playoffRound = 0;
weeks.forEach(wk => {
  const games = byWeek[wk];
  const isPlayoff = games.some(g => g.tier && g.tier !== 'NONE');
  const label = isPlayoff ? `Round ${++playoffRound}` : null;
  full.push({ w: wk, playoff: label, g: games.map(g => [g.home, g.away]) });
  if (games.every(g => g.played))
    played.push({ w: wk, playoff: label, g: games.map(g => [g.home, g.homeScore, g.away, g.awayScore]) });
});

// ---- box scores for every played week (re-pulled each run so stat corrections land) ----
const playerScores = { [SEASON]: {} };
for (const w of played.map(p => p.w)) {
  const data = await get(`${base}?scoringPeriodId=${w}&view=mRoster&view=mTeam`);
  const out = {};
  (data.teams || []).forEach(team => {
    out[teamName(team)] = ((team.roster && team.roster.entries) || []).flatMap(entry => {
      const p = entry.playerPoolEntry && entry.playerPoolEntry.player;
      if (!p) return [];
      return [{
        name: p.fullName, id: p.id,
        pos: POSITIONS[p.defaultPositionId] || `POS${p.defaultPositionId}`,
        pts: applied(p, w, 0), proj: applied(p, w, 1),
        slotId: entry.lineupSlotId, bench: BENCH_SLOTS.includes(entry.lineupSlotId),
      }];
    });
  });
  playerScores[SEASON][w] = out;
  await sleep(300);
}

// ---- sanity checks: refuse to write a scrape that would corrupt data.js ----
const problems = [];
const nTeams = Object.keys(names).length;
played.forEach(p => {
  if (p.g.length !== nTeams / 2) problems.push(`week ${p.w} has ${p.g.length} games (expected ${nTeams / 2})`);
  p.g.forEach(g => { if (typeof g[1] !== 'number' || typeof g[3] !== 'number') problems.push(`week ${p.w}: missing score`); });
  const ps = playerScores[SEASON][p.w] || {};
  if (Object.keys(ps).length !== nTeams) problems.push(`week ${p.w}: box scores for ${Object.keys(ps).length} teams (expected ${nTeams})`);
  Object.entries(ps).forEach(([t, r]) => { if (!r.length) problems.push(`week ${p.w}: empty roster for ${t}`); });
});
if (problems.length) die('Sanity check failed, nothing written:\n  - ' + problems.slice(0, 15).join('\n  - '));

writeFileSync(OUT, JSON.stringify({
  schedule: { [SEASON]: played },
  fullSchedule: { [SEASON]: full },
  playerScores,
}, null, 1));
console.log(`Season ${SEASON}: ${played.length} played weeks of ${full.length}, ${Object.keys(names).length} teams -> ${OUT}`);
