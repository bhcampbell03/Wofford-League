// Pulls one season from ESPN's private-league API and writes a scrape JSON that
// tools/merge_scrape.py folds into data.js.
//
// Output keys: schedule, fullSchedule, playerScores (every played week, with player ids),
//              projections (next unplayed week), trades (executed trades, whole season),
//              teamIds (ESPN team id -> team name, so renamed teams stay tied to their owner).
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (repo secrets)
//       SEASON    optional, e.g. 2026 (default: the season in progress)
//       OUT       optional output path (default: scrape.json)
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
const PRO_TEAMS = { 0: 'FA', 1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU' };
const BENCH_SLOTS = [20, 21];                     // 20 = bench, 21 = IR
const TIER = { WINNERS_BRACKET: 'W', WINNERS_CONSOLATION_LADDER: 'C', LOSERS_CONSOLATION_LADDER: 'L' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path, headers = {}, attempt = 1) {
  let lastErr;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, {
        signal: AbortSignal.timeout(25000),                 // a hung connection is cut after 25s instead of waiting forever
        headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-refresh)', ...headers },
      });
      if (res.status === 401 || res.status === 403)
        die(`ESPN returned HTTP ${res.status}. The espn_s2 / SWID cookies have expired or are wrong. Sign in to ESPN in a browser, copy fresh cookie values, and update the repo secrets.`);
      if (!res.ok) { const e = new Error(`HTTP ${res.status} from ${host}`); e.final = res.status >= 400 && res.status < 500 && res.status !== 429; throw e; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`non-JSON response from ${host} (${ct})`);
      return await res.json();
    } catch (e) { lastErr = e; if (e.final) throw e; }      // a 4xx answer will not change on retry
  }
  if (attempt < 3) { await sleep(1500 * attempt); return get(path, headers, attempt + 1); }
  throw lastErr;
}

const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;
const teamName = t => (t.name || `${t.location || ''} ${t.nickname || ''}`).trim();
const r2 = n => Math.round(n * 100) / 100;
const applied = (player, week, source) => {
  if (!player.stats) return null;
  let s = player.stats.find(x => x.scoringPeriodId === week && x.statSourceId === source);
  if (!s && source === 0) s = player.stats.find(x => x.scoringPeriodId === week);
  return s && typeof s.appliedTotal === 'number' ? r2(s.appliedTotal) : null;
};
const abbrevName = full => {                       // "Jonathan Taylor" -> "J. Taylor"
  const parts = String(full || '').trim().split(/\s+/);
  return parts.length < 2 ? full : `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
};

// ---- schedule ----
const sched = await get(`${base}?view=mMatchupScore&view=mTeam`);
const names = {};
(sched.teams || []).forEach(t => { names[t.id] = teamName(t); });
const nTeams = Object.keys(names).length;
if (nTeams < 2) die('ESPN returned no teams. Check ESPN_LEAGUE_ID and the season.');

const byWeek = {};
(sched.schedule || []).forEach(g => {
  if (!g.home || !g.away) return;                       // bye slots
  (byWeek[g.matchupPeriodId] = byWeek[g.matchupPeriodId] || []).push({
    home: names[g.home.teamId], homeScore: g.home.totalPoints,
    away: names[g.away.teamId], awayScore: g.away.totalPoints,
    tier: g.playoffTierType || 'NONE',
    winner: g.winner,
    played: !!g.winner && g.winner !== 'UNDECIDED',
  });
});
const weeks = Object.keys(byWeek).map(Number).sort((a, b) => a - b);
if (!weeks.length) die(`ESPN returned no schedule for ${SEASON}.`);

// Playoff structure: Round N by order of playoff weeks; the title game is the winners-bracket
// game in the last winners-bracket week and gets the same `true` flag the hand-entered years use.
const isPlayoffWeek = wk => byWeek[wk].some(g => g.tier !== 'NONE');
const playoffWeeks = weeks.filter(isPlayoffWeek);
const lastWinnersWeek = Math.max(0, ...playoffWeeks.filter(wk => byWeek[wk].some(g => g.tier === 'WINNERS_BRACKET')));

const played = [], full = [];
weeks.forEach(wk => {
  const games = byWeek[wk];
  const po = isPlayoffWeek(wk);
  const label = po ? `Round ${playoffWeeks.indexOf(wk) + 1}` : null;
  const tiers = po ? games.map(g => TIER[g.tier] || '') : null;
  full.push({ w: wk, playoff: label, g: games.map(g => [g.home, g.away]) });
  if (games.every(g => g.played)) {
    played.push({
      w: wk, playoff: label, tiers,
      g: games.map(g => {
        const row = [g.home, g.homeScore, g.away, g.awayScore];
        if (po && wk === lastWinnersWeek && g.tier === 'WINNERS_BRACKET') row.push(true);
        return row;
      }),
    });
  }
});

// ---- box scores for every played week (re-pulled each run so stat corrections land) ----
const idInfo = {};                                  // player id -> {name, pos, pro}
const rosterRows = (team, w, source) => ((team.roster && team.roster.entries) || []).flatMap(entry => {
  const p = entry.playerPoolEntry && entry.playerPoolEntry.player;
  if (!p) return [];
  const pos = POSITIONS[p.defaultPositionId] || `POS${p.defaultPositionId}`;
  idInfo[p.id] = { name: p.fullName, pos, pro: PRO_TEAMS[p.proTeamId] || '' };
  return [{
    name: p.fullName, id: p.id, pos,
    pts: applied(p, w, 0), proj: applied(p, w, 1),
    slotId: entry.lineupSlotId, bench: BENCH_SLOTS.includes(entry.lineupSlotId),
  }];
});

const playerScores = { [SEASON]: {} };
for (const w of played.map(p => p.w)) {
  const data = await get(`${base}?scoringPeriodId=${w}&view=mRoster&view=mTeam`);
  const out = {};
  (data.teams || []).forEach(team => { out[teamName(team)] = rosterRows(team, w); });
  playerScores[SEASON][w] = out;
  await sleep(300);
}

// ---- ESPN projections for the next week that has not finished ----
const projections = { [SEASON]: {} };
const nextWeek = full.map(f => f.w).find(wk => !played.some(p => p.w === wk));
if (nextWeek) {
  try {
    const data = await get(`${base}?scoringPeriodId=${nextWeek}&view=mRoster&view=mTeam`);
    const teams = {}, leaders = {};
    (data.teams || []).forEach(team => {
      const starters = rosterRows(team, nextWeek).filter(p => !p.bench && p.proj != null);
      if (!starters.length) return;
      const n = teamName(team);
      teams[n] = r2(starters.reduce((a, p) => a + p.proj, 0));
      leaders[n] = [...starters].sort((a, b) => b.proj - a.proj).slice(0, 3).map(p => [abbrevName(p.name), p.proj]);
    });
    if (Object.keys(teams).length === nTeams) projections[SEASON][nextWeek] = { teams, leaders };
    else console.log(`Projections for week ${nextWeek} skipped (only ${Object.keys(teams).length} teams had projections).`);
  } catch (e) { console.log('Projections skipped: ' + e.message); }
}

// ---- executed trades (whole season) ----
const trades = { [SEASON]: [] };
try {
  const tx = await get(`${base}?view=mTransactions2`);
  const raw = (tx.transactions || []).filter(t => t.status === 'EXECUTED' && /TRADE/.test(t.type || '') && !/DECLINE|REJECT|CANCEL|VETO|PROPOSE|UPHOLD/.test(t.type || ''));
  const unknown = [...new Set(raw.flatMap(t => (t.items || []).map(i => i.playerId)).filter(id => id != null && !idInfo[id]))];
  if (unknown.length) {
    try {
      const pl = await get(`/apis/v3/games/ffl/seasons/${SEASON}/players?scoringPeriodId=0&view=players_wl`,
        { 'x-fantasy-filter': JSON.stringify({ players: { filterIds: { value: unknown } } }) });
      (Array.isArray(pl) ? pl : pl.players || []).forEach(e => {
        const p = e && e.player ? e.player : e;
        if (p && p.id != null) idInfo[p.id] = { name: p.fullName, pos: POSITIONS[p.defaultPositionId] || '', pro: PRO_TEAMS[p.proTeamId] || '' };
      });
    } catch (e) { /* fall through to placeholders */ }
  }
  const label = id => {
    const p = idInfo[id];
    if (!p) return `Player #${id}`;
    return p.pro || p.pos ? `${p.name} (${[p.pro, p.pos].filter(Boolean).join(' ')})` : p.name;
  };
  const ymd = ms => new Date(ms - 5 * 3600 * 1000).toISOString().slice(0, 10);   // ET-ish calendar date
  raw.forEach(t => {
    const items = (t.items || []).filter(i => i.fromTeamId != null && i.toTeamId != null && i.playerId != null);
    if (!items.length) return;
    const a = items[0].fromTeamId;
    const b = items[0].toTeamId;
    const sentA = items.filter(i => i.fromTeamId === a).map(i => label(i.playerId));
    const sentB = items.filter(i => i.fromTeamId === b).map(i => label(i.playerId));
    if (!sentA.length || !sentB.length) return;
    trades[SEASON].push({ year: SEASON, date: ymd(t.processDate || t.proposedDate || Date.now()), teamNameA: names[a], teamNameB: names[b], sentA, sentB, espnId: t.id });
  });
  trades[SEASON].sort((x, y) => x.date.localeCompare(y.date));
} catch (e) { console.log('Trades skipped: ' + e.message); }

// ---- sanity checks: refuse to write a scrape that would corrupt data.js ----
const problems = [];
played.forEach(p => {
  const expected = nTeams / 2;
  if (!p.playoff && p.g.length !== expected) problems.push(`week ${p.w} has ${p.g.length} games (expected ${expected})`);
  if (p.playoff && (p.g.length > expected || p.g.length < 1)) problems.push(`playoff week ${p.w} has ${p.g.length} games`);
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
  projections,
  trades,
  teamIds: { [SEASON]: names },
}, null, 1));
const nProj = Object.keys(projections[SEASON]).length;
console.log(`Season ${SEASON}: ${played.length} played weeks of ${full.length}, ${nTeams} teams, ${trades[SEASON].length} trades, projections for ${nProj ? 'week ' + Object.keys(projections[SEASON])[0] : 'no week'} -> ${OUT}`);
