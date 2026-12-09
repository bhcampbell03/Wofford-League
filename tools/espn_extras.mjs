// Pulls two things ESPN knows that the league files do not:
//   fa   -> best players still available (free agents + waivers), one snapshot per week of the season in progress
//   pre  -> preseason rankings and average draft position (ADP) for every player, saved once per season
// Writes espn_extras.js (const ESPN_EXTRAS). index.html shows it on the Waivers and Draft pages.
// Weekly projections are NOT here: tools/espn_fetch.mjs already saves them into data.js on every refresh.
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (the same repo secrets)
//       SEASONS    blank or "current" = season in progress; or a list such as 2026
//       ESPN_HOST  optional API host override (used by the local test only)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID must be set.');
const _now = new Date();
const thisYear = _now.getUTCMonth() >= 7 ? _now.getUTCFullYear() : _now.getUTCFullYear() - 1;
const want = (process.env.SEASONS || '').trim().toLowerCase();
const SEASONS = (!want || want === 'current' ? String(thisYear) : want).split(',').map(s => Number(s.trim())).filter(Boolean);
const HOSTS = process.env.ESPN_HOST ? [process.env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
const PRO = { 0: 'FA', 1: 'ATL', 2: 'BUF', 3: 'CHI', 4: 'CIN', 5: 'CLE', 6: 'DAL', 7: 'DEN', 8: 'DET', 9: 'GB', 10: 'TEN', 11: 'IND', 12: 'KC', 13: 'LV', 14: 'LAR', 15: 'MIA', 16: 'MIN', 17: 'NE', 18: 'NO', 19: 'NYG', 20: 'NYJ', 21: 'PHI', 22: 'ARI', 23: 'PIT', 24: 'LAC', 25: 'SF', 26: 'SEA', 27: 'TB', 28: 'WSH', 29: 'CAR', 30: 'JAX', 33: 'BAL', 34: 'HOU' };
const SLOTS = [0, 2, 4, 6, 16, 17, 23];                       // QB RB WR TE D/ST K FLEX
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r1 = n => (typeof n === 'number' && isFinite(n)) ? Math.round(n * 10) / 10 : null;

async function get(path, headers = {}, attempt = 1) {
  let last, retryable = false;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-extras)', ...headers } });
      if (!res.ok) { const e = new Error(`HTTP ${res.status} from ${host}${path.split('?')[0].replace(/leagues\/\d+/, 'leagues/<id>')} ?${path.split('?')[1] || ''}`); e.auth = res.status === 401 || res.status === 403; e.status = res.status; e.final = res.status >= 400 && res.status < 500 && res.status !== 429; throw e; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`non-JSON response from ${host} (${ct})`);
      return await res.json();
    } catch (e) { last = e; if (e.auth) throw e; retryable = retryable || !e.final; }
  }
  if (retryable && attempt < 3) { await sleep(1000 * attempt); return get(path, headers, attempt + 1); }
  throw last;
}
const base = season => `/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${LEAGUE}`;
const flt = f => ({ 'x-fantasy-filter': JSON.stringify({ players: f }) });

// ---- read an ESPN player entry into a compact row ----
const stat = (p, src, split, wk) => { const s = (p.stats || []).find(x => x.statSourceId === src && x.statSplitTypeId === split && (wk == null || x.scoringPeriodId === wk)); return s && typeof s.appliedTotal === 'number' ? s.appliedTotal : null; };
const row = (e, wk) => {
  const p = e.player || e;
  const rk = p.draftRanksByRankType || {};
  return { id: p.id, n: p.fullName, pos: POS[p.defaultPositionId] || '', pro: PRO[p.proTeamId] || '',
    pts: r1(stat(p, 0, 0)), wk: wk ? r1(stat(p, 0, 1, wk)) : null, proj: wk ? r1(stat(p, 1, 1, wk)) : r1(stat(p, 1, 0)),
    own: r1(p.ownership && p.ownership.percentOwned), adp: r1(p.ownership && p.ownership.averageDraftPosition),
    rkS: rk.STANDARD ? rk.STANDARD.rank : null, rkP: rk.PPR ? rk.PPR.rank : null };
};
// ESPN answers with one placeholder ADP (every player at 170) once a draft is over, and sometimes for
// free agents too. A real ADP column has many different values, so a column that is mostly one value is dropped.
function cleanAdp(rows) {
  const v = rows.map(r => r.adp).filter(x => x != null);
  if (v.length < 8) return rows;
  const share = Math.max(...Object.values(v.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {}))) / v.length;
  if (share > 0.5) { console.warn(`  ADP ignored: ${Math.round(share * 100)}% of ${v.length} players share one value (${v[0]}), which is ESPN's placeholder, not a draft position.`); rows.forEach(r => { r.adp = null; }); }
  return rows;
}
const entries = r => Array.isArray(r) ? r : (r && r.players) || [];

// Ask with ESPN's own sort first; if ESPN rejects the sort syntax, ask plainly and sort here.
async function players(season, wk, filter, fallbackLimit) {
  const q = `view=kona_player_info&scoringPeriodId=${wk || 0}`;
  try { return entries(await get(`${base(season)}?${q}`, flt(filter))); }
  catch (e) {
    if (e.auth) throw e;
    console.warn(`  sorted request failed (${e.message}); retrying unsorted`);
    const f = { ...filter, limit: fallbackLimit }; Object.keys(f).filter(k => k.startsWith('sort')).forEach(k => delete f[k]);
    return entries(await get(`${base(season)}?${q}`, flt(f)));
  }
}

const load = () => {
  if (!existsSync('espn_extras.js')) return { fa: {}, pre: {} };
  try { const o = JSON.parse(readFileSync('espn_extras.js', 'utf8').replace(/^[\s\S]*?const ESPN_EXTRAS\s*=\s*/, '').replace(/;\s*$/, '')); return { fa: o.fa || {}, pre: o.pre || {} }; } catch (e) { return { fa: {}, pre: {} }; }
};
const out = load();

{ const probe = SEASONS[SEASONS.length - 1];
  try { await get(`${base(probe)}?view=mTeam`); console.log(`Cookie check passed on ${probe}.`); }
  catch (e) { die(`Cookie check failed on ${probe}: ${e.message}\nA 401 or 403 means the ESPN_S2 or ESPN_SWID secret is wrong or has expired. SWID keeps its curly braces; neither value takes quotes.`); } }

let wrote = 0;
for (const season of SEASONS) {
  let status = {};
  try { status = await get(`${base(season)}?view=mTeam&view=mDraftDetail`); } catch (e) { console.warn(`${season}: league status failed: ${e.message}`); }
  const wk = status.scoringPeriodId || (status.status && status.status.currentMatchupPeriod) || 0;
  const drafted = !!(status.draftDetail && status.draftDetail.drafted);
  const today = new Date().toISOString().slice(0, 10);

  // ---- free-agent snapshot for the week in progress ----
  if (season === thisYear && wk >= 1 && wk <= 18) {
    try {
      const list = await players(season, wk, { filterStatus: { value: ['FREEAGENT', 'WAIVERS'] }, filterSlotIds: { value: SLOTS }, limit: 120,
        sortAppliedStatTotal: { sortAsc: false, sortPriority: 1, value: `00${season}` } }, 400);
      const rows = cleanAdp(list.map(e => row(e, wk)).filter(r => r.n));
      const bySeason = rows.slice().sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 25);
      const byProj = rows.slice().sort((a, b) => (b.proj || 0) - (a.proj || 0)).slice(0, 15);
      const seen = new Set(), keep = [];
      [...bySeason, ...byProj].forEach(r => { if (!seen.has(r.id)) { seen.add(r.id); keep.push(r); } });
      if (keep.length) { (out.fa[season] = out.fa[season] || {})[wk] = { asOf: today, players: keep }; wrote++; console.log(`${season} week ${wk}: ${keep.length} free agents saved (top: ${keep[0].n}).`); }
      else console.warn(`${season} week ${wk}: no free agents returned.`);
    } catch (e) { console.warn(`${season} free agents failed: ${e.message}`); }
  } else console.log(`${season}: no free-agent snapshot (not the season in progress, or outside weeks 1-18).`);

  // ---- preseason rankings: keep refreshing until the draft is done, then lock ----
  const have = out.pre[season];
  if (have && !have.late && have.locked) console.log(`${season} preseason rankings already locked.`);
  else if (have && drafted && !have.late) { have.locked = true; console.log(`${season}: draft finished, preseason rankings locked as of ${have.asOf}.`); wrote++; }
  else if (have && drafted) console.log(`${season} preseason rankings were saved after the draft; leaving them.`);
  else {
    try {
      const list = await players(season, 0, { filterStatus: { value: ['FREEAGENT', 'WAIVERS', 'ONTEAM'] }, filterSlotIds: { value: SLOTS }, limit: 300,
        sortDraftRanks: { sortPriority: 1, sortAsc: true, value: 'PPR' } }, 800);
      const rows = cleanAdp(list.map(e => row(e, 0)).filter(r => r.n && (r.rkP != null || r.rkS != null || r.adp != null)))
        .sort((a, b) => (a.rkP ?? a.rkS ?? 9999) - (b.rkP ?? b.rkS ?? 9999)).slice(0, 300);
      if (rows.length) { out.pre[season] = { asOf: today, late: drafted, locked: false, players: rows }; wrote++; console.log(`${season}: ${rows.length} preseason rankings saved${drafted ? ' (after the draft, so ADP reflects the season, not draft day)' : ''}.`); }
      else console.warn(`${season}: no ranked players returned.`);
    } catch (e) { console.warn(`${season} preseason rankings failed: ${e.message}`); }
  }
}
if (!wrote) { console.warn('Nothing new to save.'); }
writeFileSync('espn_extras.js', '// Written by tools/espn_extras.mjs. fa = best available players by week; pre = preseason rankings and ADP.\nconst ESPN_EXTRAS = ' + JSON.stringify(out) + ';\n');
