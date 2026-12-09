// Pulls real week-by-week lineups for seasons whose box scores the site cannot trust (2022, 2023),
// straight from ESPN's box-score view, and writes them to history_lineups.js (HISTORY_LINEUPS).
// index.html merges that file into PLAYER_SCORES before its reliability check, so a season whose
// starters add up to the recorded scores comes back into every lineup / bench / player view.
//
// ESPN reportedly refuses these seasons for the account the weekly refresh uses, so the first job is a PROBE:
// every (account, league id, season, view) combination is tried and the outcome is written to history_report.md.
// Nothing is written to history_lineups.js unless a season comes back complete and reconciles with the scores in data.js.
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID       primary account (same secrets as the weekly refresh)
//       ESPN_S2_ALT, ESPN_SWID_ALT               optional second account, e.g. the one that owned the league in 2022-23
//       ESPN_S2_ALT2, ESPN_SWID_ALT2             optional third account
//       LEAGUE_IDS    optional per-season league id, "2022=111,2023=222" (the league id can change between seasons)
//       SEASONS       comma list (default 2022,2023)
//       PROBE_ONLY    "1" = test access and write the report only
//       OUT           lineups file (default history_lineups.js)     REPORT  report file (default history_report.md)
//       DATA          data.js used to match team names (default data.js)
//       ESPN_HOST     API host override (local test only)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const env = process.env;
const SEASONS = (env.SEASONS || '2022,2023').split(',').map(s => Number(s.trim())).filter(Boolean);
const OUT = env.OUT || 'history_lineups.js', REPORT = env.REPORT || 'history_report.md', DATA = env.DATA || 'data.js';
const PROBE_ONLY = env.PROBE_ONLY === '1';
const HOSTS = env.ESPN_HOST ? [env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const POSITIONS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST', 7: 'P', 9: 'DT', 10: 'DE', 11: 'LB', 12: 'CB', 13: 'S' };
const BENCH_SLOTS = [20, 21];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r2 = n => Math.round(n * 100) / 100;
const die = m => { console.error('ERROR: ' + m); process.exit(1); };

const accounts = [['primary', env.ESPN_S2, env.ESPN_SWID], ['alt', env.ESPN_S2_ALT, env.ESPN_SWID_ALT], ['alt2', env.ESPN_S2_ALT2, env.ESPN_SWID_ALT2]]
  .filter(a => a[1] && a[2]).map(([label, s2, swid]) => ({ label, s2, swid }));
if (!accounts.length) die('No ESPN account set. Need ESPN_S2 + ESPN_SWID (and optionally the _ALT pair).');
const defaultLeague = env.ESPN_LEAGUE_ID;
const leagueByYear = {};
(env.LEAGUE_IDS || '').split(',').forEach(p => { const [y, id] = p.split('=').map(s => s.trim()); if (y && id) leagueByYear[+y] = id; });
const leagueFor = y => leagueByYear[y] || defaultLeague;
if (!SEASONS.every(leagueFor)) die('ESPN_LEAGUE_ID (or LEAGUE_IDS) missing.');

// One request. Returns {ok, status, json, note}; never throws, so the probe can record every outcome.
async function call(acct, year, league, query, headers = {}) {
  const path = `/apis/v3/games/ffl/seasons/${year}/segments/0/leagues/${league}?${query}`;
  let note = '';
  for (const host of HOSTS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${acct.s2}; SWID=${acct.swid}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-history)', ...headers } });
        if (!res.ok) { note = `HTTP ${res.status}`; if (res.status < 500 && res.status !== 429) return { ok: false, status: res.status, note }; await sleep(1000 * attempt); continue; }
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json')) { note = `non-JSON (${ct})`; break; }
        return { ok: true, status: 200, json: await res.json() };
      } catch (e) { note = String(e.message || e).slice(0, 80); await sleep(800 * attempt); }
    }
  }
  return { ok: false, status: 0, note };
}

// ---- site schedule, for matching ESPN team names to the names the site uses ----
let SITE = {};
if (existsSync(DATA)) {
  try { SITE = vm.runInNewContext(readFileSync(DATA, 'utf8') + '\n;({ MATCHUPS: typeof MATCHUPS !== "undefined" ? MATCHUPS : {} })', {}, { timeout: 5000 }).MATCHUPS || {}; }
  catch (e) { console.log('Could not read ' + DATA + ': ' + e.message); }
}
const siteScoreIndex = (year, w) => {
  const mu = (SITE[year] || []).find(m => String(m.w) === String(w)); const out = [];
  if (mu) mu.g.forEach(g => { out.push([g[0], g[1]], [g[2], g[3]]); });
  return out;
};

// ---- probe ----
const report = [`# ESPN history probe`, ``, `Run: ${new Date().toISOString()}`, ``, `| Season | Account | League | Views that answered | Result |`, `|---|---|---|---|---|`];
const VIEWS = ['mTeam', 'mMatchupScore', 'mRoster', 'mBoxscore', 'mDraftDetail', 'mTransactions2'];
const good = {};                                   // year -> {acct, league}
for (const year of SEASONS) {
  const leagues = [...new Set([leagueFor(year)])];
  outer: for (const league of leagues) for (const acct of accounts) {
    const answered = [], failed = [];
    for (const v of VIEWS) {
      const r = await call(acct, year, league, v === 'mBoxscore' ? 'scoringPeriodId=1&matchupPeriodId=1&view=mBoxscore' : `view=${v}`);
      (r.ok ? answered : failed).push(r.ok ? v : `${v}:${r.status || r.note}`);
      await sleep(200);
    }
    const teamsOk = answered.includes('mTeam'), boxOk = answered.includes('mBoxscore');
    const verdict = teamsOk && boxOk ? 'USABLE' : failed.every(f => /:40[13]/.test(f)) ? 'refused (401/403)' : failed.length === VIEWS.length ? 'no answer' : 'partial';
    report.push(`| ${year} | ${acct.label} | ${league} | ${answered.join(', ') || 'none'} | ${verdict}${failed.length && verdict !== 'USABLE' ? ' (' + failed.slice(0, 2).join('; ') + ')' : ''} |`);
    console.log(`${year} ${acct.label} league ${league}: ${verdict}`);
    if (verdict === 'USABLE') { good[year] = { acct, league }; break outer; }
  }
}
const finish = extra => { writeFileSync(REPORT, report.concat(extra || []).join('\n') + '\n'); };

if (PROBE_ONLY || !Object.keys(good).length) {
  finish(['', Object.keys(good).length ? 'Probe only: nothing pulled.' : 'No season was reachable with any account. If ESPN says "no permission", the account must be the one that was in the league in that season (try the _ALT secrets), or the league id for that season may differ (LEAGUE_IDS).']);
  console.log(Object.keys(good).length ? 'Probe only.' : 'No usable season. See ' + REPORT);
  process.exit(0);
}

// ---- pull weekly lineups for each reachable season ----
const result = {}, notes = [];
for (const year of SEASONS) {
  const g = good[year]; if (!g) { notes.push(`${year}: not reachable, skipped.`); continue; }
  const sched = await call(g.acct, year, g.league, 'view=mMatchupScore&view=mTeam');
  if (!sched.ok) { notes.push(`${year}: schedule failed (${sched.note}).`); continue; }
  const names = {}; (sched.json.teams || []).forEach(t => { names[t.id] = (t.name || `${t.location || ''} ${t.nickname || ''}`).trim(); });
  const weeks = [...new Set((sched.json.schedule || []).filter(m => m.home && m.away && m.winner && m.winner !== 'UNDECIDED').map(m => m.matchupPeriodId))].sort((a, b) => a - b);
  const byId = {}, scoreVotes = {};                // team id -> {week: rows}, team id -> {siteName: votes}
  for (const w of weeks) {
    const r = await call(g.acct, year, g.league, `scoringPeriodId=${w}&matchupPeriodId=${w}&view=mBoxscore&view=mMatchupScore&view=mTeam`);
    if (!r.ok) { notes.push(`${year} week ${w}: ${r.note}`); continue; }
    const idx = siteScoreIndex(year, w);
    for (const m of r.json.schedule || []) {
      if (m.matchupPeriodId !== w) continue;
      for (const side of [m.home, m.away]) {
        if (!side || side.teamId == null) continue;
        const entries = (side.rosterForCurrentScoringPeriod || side.rosterForMatchupPeriod || {}).entries || [];
        if (!entries.length) continue;
        const rows = entries.map(e => {
          const p = e.playerPoolEntry && e.playerPoolEntry.player; if (!p) return null;
          const pts = e.playerPoolEntry.appliedStatTotal ?? (p.stats || []).find(s => s.scoringPeriodId === w && s.statSourceId === 0)?.appliedTotal;
          return { name: p.fullName, id: p.id, pos: POSITIONS[p.defaultPositionId] || `POS${p.defaultPositionId}`, pts: typeof pts === 'number' ? r2(pts) : 0, slotId: e.lineupSlotId, bench: BENCH_SLOTS.includes(e.lineupSlotId) };
        }).filter(Boolean);
        (byId[side.teamId] = byId[side.teamId] || {})[w] = rows;
        const total = side.totalPoints;
        idx.filter(x => typeof total === 'number' && Math.abs(x[1] - total) < 0.011).forEach(x => { const v = (scoreVotes[side.teamId] = scoreVotes[side.teamId] || {}); v[x[0]] = (v[x[0]] || 0) + 1; });
      }
    }
    await sleep(300);
  }
  // ESPN team id -> the name the site uses (by matching weekly scores); fall back to the ESPN name
  const nameOf = {};
  Object.keys(byId).forEach(id => {
    const votes = Object.entries(scoreVotes[id] || {}).sort((a, b) => b[1] - a[1]);
    nameOf[id] = votes.length && votes[0][1] >= Math.min(3, weeks.length) ? votes[0][0] : names[id];
    if (votes.length && votes[0][0] !== names[id]) notes.push(`${year}: ESPN team "${names[id]}" matched to site team "${votes[0][0]}" by scores.`);
  });
  const out = {}; let ok = 0, n = 0;
  weeks.forEach(w => {
    const idx = siteScoreIndex(year, w); const wk = {};
    Object.keys(byId).forEach(id => {
      const rows = (byId[id] || {})[w]; if (!rows) return;
      wk[nameOf[id]] = rows;
      const sc = (idx.find(x => x[0] === nameOf[id]) || [])[1];
      if (sc > 0) { n++; if (Math.abs(rows.filter(x => !x.bench).reduce((a, x) => a + x.pts, 0) - sc) <= 2) ok++; }
    });
    if (Object.keys(wk).length) out[w] = wk;
  });
  const pct = n ? ok / n : 0;
  const line = `${year}: ${Object.keys(out).length} weeks pulled, starters reconcile with recorded scores in ${ok} of ${n} team-weeks (${Math.round(pct * 100)}%).`;
  console.log(line); notes.push(line);
  if (n >= 20 && pct >= 0.7) result[year] = out; else notes.push(`${year}: NOT saved (needs at least 70% reconciliation, or the season stays hidden).`);
}
if (Object.keys(result).length) {
  // keep seasons already saved in the file that this run did not refresh
  let prev = {};
  if (existsSync(OUT)) { try { prev = vm.runInNewContext(readFileSync(OUT, 'utf8') + '\n;HISTORY_LINEUPS', {}) || {}; } catch (e) { prev = {}; } }
  writeFileSync(OUT, '// Real weekly lineups pulled from ESPN by tools/espn_history.mjs. Do not edit by hand.\nvar HISTORY_LINEUPS = ' + JSON.stringify({ ...prev, ...result }) + ';\n');
  console.log('Wrote ' + OUT + ' for ' + Object.keys(result).join(', '));
}
finish(['', '## Pull', ...notes.map(x => '- ' + x)]);
