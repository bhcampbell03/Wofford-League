// League-level data the weekly refresh does not keep. Writes espn_league.js (const ESPN_LEAGUE), one block per season:
//   teams     ESPN team id -> name, abbreviation, logo, owner display names, record, rank, seed, division
//   settings  playoff size, regular-season length, trade deadline, waiver rules, roster slots
//   byes      NFL team -> bye week
//   bracket   the winners' bracket, round by round, with seeds, scores and winners
//   rosters   every roster for the current week: slot, bench, how each player was acquired, injury status
//   source    points scored by started players, split by how the player was acquired (draft, waiver/free agent, trade)
//   proj      each played week: ESPN's projected total for the starting lineup next to what it scored
// index.html reads the file on load (Injury and Bye Report, Team Directory, Points by Source, Projection Accuracy, Playoff Bracket).
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (the same repo secrets)
//       SEASON       season year (default: the season in progress; Jan-Jul means last year's season)
//       MAX_MINUTES  stop pulling and save what was collected (default 8)
//       ESPN_HOST    optional API host override (local test only)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID must be set.');
const _now = new Date();
const SEASON = Number(process.env.SEASON) || (_now.getUTCMonth() >= 7 ? _now.getUTCFullYear() : _now.getUTCFullYear() - 1);
const HOSTS = process.env.ESPN_HOST ? [process.env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
const PRO = { 0: 'FA', 1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU' };
const SLOT = { 0: 'QB', 2: 'RB', 4: 'WR', 6: 'TE', 16: 'D/ST', 17: 'K', 23: 'FLEX', 20: 'BE', 21: 'IR' };
const BENCH = [20, 21];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r1 = n => (typeof n === 'number' && isFinite(n)) ? Math.round(n * 10) / 10 : null;

const T0 = Date.now();
const DEADLINE = T0 + (Number(process.env.MAX_MINUTES) || 8) * 60000;
const overtime = () => Date.now() > DEADLINE;
const stamp = () => `[${Math.round((Date.now() - T0) / 1000)}s]`;

// One request: cut after 25s, 4xx is final, network errors / 5xx / 429 retried twice.
async function get(path, headers = {}, attempt = 1) {
  let last, retryable = false;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-league)', ...headers } });
      if (!res.ok) { const e = new Error(`HTTP ${res.status} from ${host}${path.split('?')[0].replace(/leagues\/\d+/, 'leagues/<id>')} ?${path.split('?')[1] || ''}`); e.auth = res.status === 401 || res.status === 403; e.final = res.status >= 400 && res.status < 500 && res.status !== 429; throw e; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`non-JSON response from ${host} (${ct})`);
      return await res.json();
    } catch (e) { last = e; if (e.auth) throw e; retryable = retryable || !e.final; }
  }
  if (retryable && attempt < 3 && !overtime()) { await sleep(1000 * attempt); return get(path, headers, attempt + 1); }
  throw last;
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}
const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;
const teamName = t => (t.name || `${t.location || ''} ${t.nickname || ''}`).trim();

// ---- existing file: keep other seasons, and weeks of `proj` that earlier runs collected ----
const out = (() => {
  if (!existsSync('espn_league.js')) return {};
  try { return JSON.parse(readFileSync('espn_league.js', 'utf8').replace(/^[\s\S]*?const ESPN_LEAGUE\s*=\s*/, '').replace(/;\s*$/, '')); } catch { return {}; }
})();
const prev = out[SEASON] || {};
const blk = { asOf: _now.toISOString().slice(0, 10), proj: prev.proj || {} };

// ---- teams, settings, standings ----
let status;
try { status = await get(`${base}?view=mTeam&view=mSettings&view=mStatus&view=mStandings`); }
catch (e) { die(`${e.message}\nIf this says 401 or 403, the ESPN_S2 or ESPN_SWID secret is wrong or stale. SWID keeps its curly braces; neither value takes quotes.`); }
if (!Array.isArray(status.teams) || status.teams.length < 2) die(`ESPN returned no teams for ${SEASON}.`);
console.log(`${stamp()} ${SEASON}: ${status.teams.length} teams`);

const members = {};
(status.members || []).forEach(m => { members[m.id] = (m.displayName || `${m.firstName || ''} ${m.lastName || ''}`).trim(); });
const set = status.settings || {}, sch = set.scheduleSettings || {};
const divs = {}; (sch.divisions || []).forEach(d => { divs[d.id] = d.name; });
blk.teams = {};
status.teams.forEach(t => {
  const o = (t.record && t.record.overall) || {};
  blk.teams[t.id] = { name: teamName(t), abbrev: t.abbrev || '', logo: t.logo || '', owners: (t.owners || []).map(id => members[id]).filter(Boolean),
    record: { w: o.wins ?? null, l: o.losses ?? null, t: o.ties ?? 0, pf: r1(o.pointsFor), pa: r1(o.pointsAgainst) },
    rank: t.rankCalculatedFinal || null, seed: t.playoffSeed || null, division: divs[t.divisionId] || null };
});
const acq = set.acquisitionSettings || {}, trade = set.tradeSettings || {}, ros = set.rosterSettings || {};
blk.settings = {
  name: set.name || '', size: set.size || status.teams.length,
  playoffTeams: sch.playoffTeamCount ?? null, regularSeasonWeeks: sch.matchupPeriodCount ?? null, playoffWeeksPerRound: sch.playoffMatchupPeriodLength ?? null,
  tradeDeadline: trade.deadlineDate ? new Date(trade.deadlineDate).toISOString().slice(0, 10) : null,
  waiverDays: acq.waiverProcessDays ?? null, faab: !!acq.isUsingAcquisitionBudget, faabBudget: acq.acquisitionBudget ?? null,
  roster: Object.fromEntries(Object.entries(ros.lineupSlotCounts || {}).filter(([k, v]) => v > 0 && SLOT[k]).map(([k, v]) => [SLOT[k], v])),
};
const currentWeek = (status.status && status.status.currentMatchupPeriod) || status.scoringPeriodId || 0;
blk.week = currentWeek;

// ---- NFL bye weeks ----
try {
  const bye = await get(`/apis/v3/games/ffl/seasons/${SEASON}?view=proTeamSchedules_wl`);
  const pt = (bye.settings && bye.settings.proTeams) || [];
  blk.byes = {};
  pt.forEach(p => { const ab = p.abbrev || PRO[p.id]; if (ab && p.byeWeek) blk.byes[ab.toUpperCase().replace(/^WAS$/, 'WSH').replace(/^JAC$/, 'JAX')] = p.byeWeek; });
  console.log(`${stamp()} byes for ${Object.keys(blk.byes).length} NFL teams`);
} catch (e) { console.warn(`Bye weeks skipped: ${e.message}`); blk.byes = prev.byes || {}; }

// ---- bracket ----
try {
  const ms = await get(`${base}?view=mMatchupScore&view=mTeam`);
  const games = (ms.schedule || []).filter(g => g.playoffTierType === 'WINNERS_BRACKET');
  const seedOf = {}; (ms.teams || []).forEach(t => { seedOf[t.id] = t.playoffSeed || null; });
  const weeks = [...new Set(games.map(g => g.matchupPeriodId))].sort((a, b) => a - b);
  const side = s => s ? { id: s.teamId, name: blk.teams[s.teamId] ? blk.teams[s.teamId].name : `Team ${s.teamId}`, seed: seedOf[s.teamId], score: r1(s.totalPoints) } : null;
  blk.bracket = weeks.map((w, i) => ({ round: i + 1, week: w, games: games.filter(g => g.matchupPeriodId === w).map(g => ({
    home: side(g.home), away: side(g.away), winner: g.winner && g.winner !== 'UNDECIDED' ? g.winner : null, bye: !!(g.home && !g.away) })) }));
  console.log(`${stamp()} bracket: ${weeks.length} round(s)`);
} catch (e) { console.warn(`Bracket skipped: ${e.message}`); blk.bracket = prev.bracket || []; }

// ---- rosters: current-week snapshot, plus points by acquisition source and projection vs actual for every week played ----
const entriesOf = team => ((team.roster && team.roster.entries) || []).map(en => {
  const p = (en.playerPoolEntry && en.playerPoolEntry.player) || null; if (!p) return null;
  const st = (src, split) => { const s = (p.stats || []).find(x => x.statSourceId === src && x.statSplitTypeId === split && x.scoringPeriodId === en._wk); return s && typeof s.appliedTotal === 'number' ? s.appliedTotal : null; };
  return { id: p.id, n: p.fullName, pos: POS[p.defaultPositionId] || '', pro: PRO[p.proTeamId] || '', slot: SLOT[en.lineupSlotId] || String(en.lineupSlotId),
    bench: BENCH.includes(en.lineupSlotId), acq: en.acquisitionType || 'UNKNOWN', inj: p.injuryStatus && p.injuryStatus !== 'ACTIVE' ? p.injuryStatus : null,
    pts: r1(st(0, 1)), proj: r1(st(1, 1)) };
}).filter(Boolean);
const pullWeek = async w => {
  const d = await get(`${base}?scoringPeriodId=${w}&view=mRoster&view=mTeam`);
  const m = {}; (d.teams || []).forEach(t => { (t.roster && t.roster.entries || []).forEach(en => { en._wk = w; }); m[t.id] = entriesOf(t); });
  return m;
};
const lastPlayed = currentWeek > 0 ? currentWeek - 1 : 0;
const weeksToPull = Array.from({ length: lastPlayed }, (_, i) => i + 1);
const have = new Set(Object.keys(blk.proj).map(Number));
const sourceTotals = {};   // teamId -> type -> {pts, n}
let pulled = 0;
await pool(weeksToPull, 4, async w => {
  if (overtime()) return;
  try {
    const m = await pullWeek(w); pulled++;
    blk.proj[w] = blk.proj[w] || {};
    Object.entries(m).forEach(([tid, list]) => {
      const starters = list.filter(p => !p.bench);
      starters.forEach(p => {
        const t = (sourceTotals[tid] = sourceTotals[tid] || {}); const k = ['DRAFT', 'ADD', 'TRADE'].includes(p.acq) ? p.acq : 'OTHER';
        t[k] = t[k] || { pts: 0, n: 0 }; t[k].pts += p.pts || 0; t[k].n++;
      });
      const withProj = starters.filter(p => p.proj != null);
      if (starters.length && withProj.length === starters.length) {
        const proj = r1(starters.reduce((a, p) => a + p.proj, 0)), act = r1(starters.reduce((a, p) => a + (p.pts || 0), 0));
        if (!blk.proj[w][tid] || !have.has(w)) blk.proj[w][tid] = { proj, actual: act };
      }
    });
  } catch (e) { console.warn(`Week ${w} roster pull failed: ${e.message}`); }
});
Object.keys(blk.proj).forEach(w => { if (!Object.keys(blk.proj[w]).length) delete blk.proj[w]; });
blk.source = { weeks: pulled, teams: Object.fromEntries(Object.entries(sourceTotals).map(([tid, t]) => [tid, Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { pts: r1(v.pts), n: v.n }]))])) };
if (!pulled && weeksToPull.length) blk.source = prev.source || blk.source;
console.log(`${stamp()} acquisition source and projections from ${pulled} week(s)`);

if (currentWeek >= 1 && !overtime()) {
  try {
    const m = await pullWeek(currentWeek);
    blk.rosters = { [currentWeek]: Object.fromEntries(Object.entries(m).map(([tid, list]) => [tid, list.map(({ id, n, pos, pro, slot, bench, acq, inj }) => ({ id, n, pos, pro, slot, bench, acq, inj }))])) };
    console.log(`${stamp()} rosters for week ${currentWeek}: ${Object.keys(m).length} teams`);
  } catch (e) { console.warn(`Current rosters skipped: ${e.message}`); blk.rosters = prev.rosters || {}; }
} else blk.rosters = prev.rosters || {};

out[SEASON] = blk;
writeFileSync('espn_league.js', '// Written by tools/espn_league.mjs. Teams, settings, byes, bracket, rosters, points by source, projection vs actual.\nconst ESPN_LEAGUE = ' + JSON.stringify(out) + ';\n');
console.log(`${stamp()} wrote espn_league.js (${SEASON})`);
