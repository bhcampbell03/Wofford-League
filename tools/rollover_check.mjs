// Season rollover check. Decides whether a season is ready to be closed out, or the next one is ready
// to be set up, and writes the answer to rollover.json. It changes nothing in the repo.
//   close  - the title game is final on ESPN and the season is not yet in LOCKED_SEASONS (data.js)
//   new    - ESPN has created next year's league and data.js has no schedule for it yet
// tools/rollover_propose.mjs opens an issue for the answer; the owner approves by commenting.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID; ESPN_HOST (local test only); OUT (default rollover.json)
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const HOST = process.env.ESPN_HOST || 'https://lm-api-reads.fantasy.espn.com';
const OUT = process.env.OUT || 'rollover.json';
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID are required.');
const now = new Date();
const SEASON = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;   // NFL season year

async function league(season, views) {
  const res = await fetch(`${HOST}/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${LEAGUE}?${views.map(v => 'view=' + v).join('&')}`,
    { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-rollover)' } });
  if (res.status === 401 || res.status === 403) die(`HTTP ${res.status}: ESPN cookies expired. Update ESPN_S2 and ESPN_SWID.`);
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) die(`HTTP ${res.status} reading the ${season} league.`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('json')) return null;
  return res.json();
}

const sb = {}; vm.createContext(sb);
vm.runInContext(readFileSync('data.js', 'utf8') + '\n;this.LOCKED=(typeof LOCKED_SEASONS!=="undefined")?LOCKED_SEASONS:[];this.FULL=FULL_SCHEDULE;', sb);
const locked = new Set((sb.LOCKED || []).map(String));

const result = { at: now.toISOString(), season: SEASON, action: null, season_to_act_on: null, reason: '' };

// ---- close: is last season's title game final? ----
// In Jan-Jul the season that just ended is `SEASON`; in Aug-Dec it is still being played, so also test it
// (a league that finishes in December is ready before the calendar rolls over).
const cur = await league(SEASON, ['mMatchupScore', 'mTeam']);
if (cur && !locked.has(String(SEASON))) {
  const games = (cur.schedule || []).filter(g => g.playoffTierType === 'WINNERS_BRACKET' && g.home && g.away);
  const lastWeek = Math.max(0, ...games.map(g => g.matchupPeriodId));
  const finals = games.filter(g => g.matchupPeriodId === lastWeek);
  const allSeeded = (cur.schedule || []).some(g => g.playoffTierType === 'WINNERS_BRACKET');
  const done = lastWeek > 0 && finals.length === 1 && finals.every(g => g.winner && g.winner !== 'UNDECIDED');
  if (allSeeded && done) {
    const t = (cur.teams || []).find(x => x.id === (finals[0].winner === 'HOME' ? finals[0].home.teamId : finals[0].away.teamId));
    Object.assign(result, { action: 'close', season_to_act_on: SEASON, reason: `The ${SEASON} title game (week ${lastWeek}) is final${t ? `: ${(t.name || `${t.location || ''} ${t.nickname || ''}`).trim()} won` : ''}, and ${SEASON} is not locked in data.js yet.` });
  }
}

// ---- new: has ESPN created next year's league, and is it not set up here? ----
if (!result.action) {
  const next = SEASON + 1;
  const hasSchedule = !!(sb.FULL && sb.FULL[next] && sb.FULL[next].length);
  if (!hasSchedule) {
    const nl = await league(next, ['mTeam']);
    if (nl && Array.isArray(nl.teams) && nl.teams.length >= 2) Object.assign(result, { action: 'new', season_to_act_on: next, reason: `ESPN has created the ${next} league (${nl.teams.length} teams) and data.js has no ${next} schedule yet.` });
  }
}

writeFileSync(OUT, JSON.stringify(result, null, 1));
console.log(result.action ? `${result.action} ${result.season_to_act_on}: ${result.reason}` : `Nothing to roll over (season ${SEASON}).`);
