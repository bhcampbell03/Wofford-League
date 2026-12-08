// Run-health check. Three things, written to health.json (and the log):
//   1. cookies    - do ESPN_S2 / ESPN_SWID still get through? (the usual cause of a dead pipeline)
//   2. selftest   - does every ESPN endpoint the scrapers use still answer with the fields they read?
//                   ESPN's private API changes without notice; this names the endpoint that broke.
//   3. stale      - has data.js stopped updating while the season is still being played?
// Exit code 1 when any problem is found. tools/health_report.mjs turns the file into a GitHub issue.
//
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (optional: without them only the stale check runs)
//      ESPN_HOST optional API host override (local test only), OUT optional output path
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import vm from 'node:vm';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const HOSTS = process.env.ESPN_HOST ? [process.env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const OUT = process.env.OUT || 'health.json';
const now = new Date();
const SEASON = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

const problems = [], checks = [];
const pass = (name, note = '') => { checks.push({ name, ok: true, note }); console.log(`ok    ${name}${note ? ' - ' + note : ''}`); };
const fail = (id, title, detail) => { problems.push({ id, title, detail }); checks.push({ name: title, ok: false, note: detail }); console.log(`FAIL  ${title} - ${detail}`); };

async function call(path, headers = {}) {
  let last;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-health)', ...headers } });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) { const e = new Error(`not JSON (${ct || 'no content type'}); ESPN may be showing a sign-in page`); e.status = 0; e.html = true; throw e; }
      return await res.json();
    } catch (e) { last = e; if (e.status === 401 || e.status === 403) throw e; }
  }
  throw last;
}
const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;

// ---------- 1 + 2: ESPN ----------
if (LEAGUE && S2 && SWID) {
  let cookiesOk = false;
  try {
    const r = await call(`${base}?view=mTeam`);
    cookiesOk = true;
    if (!Array.isArray(r.teams) || r.teams.length < 2) fail('selftest', 'ESPN endpoint changed: team list', `view=mTeam returned no teams (keys: ${Object.keys(r).slice(0, 8).join(', ')})`);
    else pass('cookies', `ESPN accepted the cookies; ${r.teams.length} teams`);
  } catch (e) {
    if (e.status === 401 || e.status === 403) fail('cookies', 'ESPN cookies expired or wrong', `ESPN answered HTTP ${e.status} to the cookie check. Sign in to ESPN in a browser, copy fresh espn_s2 and SWID values, and update the ESPN_S2 and ESPN_SWID repository secrets. Keep the curly braces on SWID and use no quotes.`);
    else if (e.html) fail('cookies', 'ESPN cookies expired or wrong', `ESPN returned a web page instead of data (${e.message}). That is how ESPN rejects stale cookies on some routes. Refresh the ESPN_S2 and ESPN_SWID secrets.`);
    else fail('selftest', 'ESPN did not answer', `The cookie check failed with ${e.message}. If this repeats on the next daily run, ESPN may be down or may have moved the API.`);
  }

  if (cookiesOk) {
    // [name, path, headers, check(response) -> problem string or null]
    const first = a => (Array.isArray(a) && a.length ? a[0] : null);
    const SELF = [
      ['schedule (mMatchupScore)', `${base}?view=mMatchupScore&view=mTeam`, {}, r => { const g = first(r.schedule); if (!g) return 'no schedule list'; if (g.matchupPeriodId == null) return 'schedule entries have no matchupPeriodId'; if (g.home && g.home.teamId == null) return 'home.teamId missing'; return null; }],
      ['rosters (mRoster)', `${base}?scoringPeriodId=1&view=mRoster&view=mTeam`, {}, r => { const t = first(r.teams); if (!t || !t.roster) return 'teams[].roster missing'; const e = first(t.roster.entries); if (!e) return 'roster has no entries'; if (!e.playerPoolEntry || !e.playerPoolEntry.player || !e.playerPoolEntry.player.fullName) return 'roster entry has no playerPoolEntry.player.fullName'; if (e.lineupSlotId == null) return 'lineupSlotId missing'; return null; }],
      ['transactions (mTransactions2)', `${base}?view=mTransactions2`, {}, r => Array.isArray(r.transactions) ? null : 'transactions is not a list'],
      ['draft (mDraftDetail)', `${base}?view=mDraftDetail`, {}, r => r.draftDetail ? null : 'draftDetail missing'],
      ['settings (mSettings)', `${base}?view=mSettings`, {}, r => (r.settings && r.settings.scheduleSettings) ? null : 'settings.scheduleSettings missing'],
      ['player lookup (players_wl)', `/apis/v3/games/ffl/seasons/${SEASON}/players?scoringPeriodId=0&view=players_wl`, { 'x-fantasy-filter': JSON.stringify({ players: { limit: 3, sortPercOwned: { sortPriority: 1, sortAsc: false } } }) }, r => { const l = Array.isArray(r) ? r : r.players; const p = first(l); if (!p) return 'no players returned'; return (p.player || p).fullName ? null : 'player has no fullName'; }],
      ['free agents (kona_player_info)', `${base}?view=kona_player_info&scoringPeriodId=1`, { 'x-fantasy-filter': JSON.stringify({ players: { filterStatus: { value: ['FREEAGENT', 'WAIVERS'] }, limit: 3 } }) }, r => { const l = Array.isArray(r) ? r : r.players; return first(l) ? null : 'no free agents returned'; }],
      ['NFL bye weeks (proTeamSchedules_wl)', `/apis/v3/games/ffl/seasons/${SEASON}?view=proTeamSchedules_wl`, {}, r => { const t = r.settings && r.settings.proTeams; if (!Array.isArray(t) || !t.length) return 'settings.proTeams missing'; return t.some(x => x.byeWeek) ? null : 'no byeWeek on any pro team'; }],
    ];
    for (const [name, path, hdr, check] of SELF) {
      try { const r = await call(path, hdr); const p = check(r); p ? fail('selftest', `ESPN endpoint changed: ${name}`, `${p}. A scraper that reads this will return wrong or empty data.`) : pass(`endpoint ${name}`); }
      catch (e) {
        // A season with no draft yet, or the offseason, can legitimately return 4xx for week-scoped views.
        if (e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) console.log(`skip  endpoint ${name} - HTTP ${e.status} (not available right now)`);
        else fail('selftest', `ESPN endpoint failed: ${name}`, `${e.message}`);
      }
    }
  }
} else console.log('skip  ESPN checks - ESPN_LEAGUE_ID / ESPN_S2 / ESPN_SWID are not set here');

// ---------- 3: stale data ----------
try {
  const sb = {}; vm.createContext(sb);
  vm.runInContext(readFileSync('data.js', 'utf8') + '\n;this.M=MATCHUPS;this.F=FULL_SCHEDULE;', sb);
  const played = (sb.M[SEASON] || []).length, total = (sb.F[SEASON] || []).length;
  const inSeason = total > played;           // weeks still to be played this season
  let last = null;
  try { last = Number(execSync('git log -1 --format=%ct -- data.js', { encoding: 'utf8' }).trim()) * 1000; } catch { /* no git history */ }
  if (!last) console.log('skip  stale check - no git history for data.js');
  else {
    const days = (Date.now() - last) / 86400000;
    if (inSeason && now.getUTCMonth() !== 6 && days > 9) fail('stale', 'Site data has stopped updating', `data.js was last updated ${Math.floor(days)} days ago and ${SEASON} still has ${total - played} week(s) to play. Open the Actions tab and look at the latest "Weekly data refresh" run.`);
    else pass('data freshness', inSeason ? `data.js updated ${days.toFixed(1)} days ago` : `${SEASON} schedule is complete, no updates expected`);
  }
} catch (e) { fail('stale', 'Could not check data freshness', e.message); }

writeFileSync(OUT, JSON.stringify({ at: now.toISOString(), season: SEASON, ok: !problems.length, problems, checks }, null, 1));
console.log(problems.length ? `\n${problems.length} problem(s) found.` : '\nAll checks passed.');
process.exit(problems.length ? 1 : 0);
