// Pulls league history from ESPN's private-league API:
//   drafts        -> drafts_extra.js         (DRAFTS_EXTRA, every season asked for)
//   trades        -> transactions_extra.js   (TRANSACTIONS_EXTRA[year].trades)
//   waivers / FA  -> transactions_extra.js   (TRANSACTIONS_EXTRA[year].moves, with FAAB bids)
// index.html merges both files at load. Drafts and trades the site already has are left alone.
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (the same repo secrets the weekly refresh uses)
//       SEASONS   comma list, "current" (the season in progress), or blank for 2022 through the current season
//       ESPN_HOST optional API host override (used by the local test only)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
// Extra ESPN logins (ESPN_S2_ALT/ESPN_SWID_ALT, _ALT2): ESPN lets a season be read only by an account that was in the league then.
// Each season uses the first account that can read it (chosen below, before any data is pulled).
const ACCOUNTS = [['primary', S2, SWID], ['alt', process.env.ESPN_S2_ALT, process.env.ESPN_SWID_ALT], ['alt2', process.env.ESPN_S2_ALT2, process.env.ESPN_SWID_ALT2]].filter(a => a[1] && a[2]);
const pickAcct = {};                                           // season -> account index
const acctFor = path => { const m = path.match(/seasons\/(\d+)/) || path.match(/seasonId=(\d+)/); return ACCOUNTS[(m && pickAcct[m[1]]) || 0] || ACCOUNTS[0]; };
// NFL season year: Aug-Dec is this calendar year, Jan-Jul still belongs to last year's season.
const _now = new Date();
const thisYear = _now.getUTCMonth() >= 7 ? _now.getUTCFullYear() : _now.getUTCFullYear() - 1;
const _want = (process.env.SEASONS || '').trim();
const SEASONS = (_want.toLowerCase() === 'current' ? String(thisYear) : _want || Array.from({ length: thisYear - 2021 }, (_, i) => 2022 + i).join(','))
  .split(',').map(s => Number(s.trim())).filter(Boolean);
const HOSTS = process.env.ESPN_HOST ? [process.env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID must be set.');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const T0 = Date.now();
const DEADLINE = T0 + (Number(process.env.MAX_MINUTES) || 12) * 60000;      // stop pulling and save what we have
const overtime = () => Date.now() > DEADLINE;
const stamp = () => `[${Math.round((Date.now() - T0) / 1000)}s]`;
// One request. A hung connection is cut after 25s. A 4xx answer is final (retrying cannot change it);
// only network errors, 5xx and 429 are retried, twice, after a short wait.
async function get(path, headers = {}, attempt = 1) {
  let last, retryable = false;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${acctFor(path)[1]}; SWID=${acctFor(path)[2]}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-history)', ...headers } });
      if (!res.ok) { const err = new Error(`HTTP ${res.status} from ${host}${path.split('?')[0].replace(/leagues\/\d+/,'leagues/<id>')} ?${path.split('?')[1]||''}`); err.status = res.status; err.auth = res.status === 401 || res.status === 403; err.final = res.status >= 400 && res.status < 500 && res.status !== 429; throw err; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`non-JSON response from ${host} (${ct}); ESPN may be sending a sign-in page`);
      return await res.json();
    } catch (e) { last = e; if (e.auth) throw e; retryable = retryable || !e.final; }
  }
  if (retryable && attempt < 3 && !overtime()) { await sleep(1000 * attempt); return get(path, headers, attempt + 1); }
  throw last;
}
// Run fn over items, n at a time. Keeps order of results.
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}
// Each season is reachable through one of two URLs. Find out which on the first call and remember it, so a
// season ESPN no longer serves fails once, quickly, instead of once for every request.
const mode = {};
async function sget(season, query, headers = {}) {
  if (mode[season] === 'dead') throw Object.assign(new Error(`${season} is not available from ESPN for this league`), { final: true });
  const tries = mode[season] ? [mode[season]] : ['seasons', 'history'];
  let last;
  for (const m of tries) {
    try {
      const r = await get(m === 'seasons' ? `/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${LEAGUE}?${query}` : `/apis/v3/games/ffl/leagueHistory/${LEAGUE}?seasonId=${season}&${query}`, headers);
      mode[season] = m;
      return m === 'history' && Array.isArray(r) ? r[0] : r;
    } catch (e) { last = e; if (e.auth) throw e; }
  }
  if (!mode[season] && last && last.final) mode[season] = 'dead';
  throw last;
}
const load = (file, name) => {
  if (!existsSync(file)) return {};
  try { return JSON.parse(readFileSync(file, 'utf8').replace(new RegExp('^[\\s\\S]*?const ' + name + '\\s*=\\s*'), '').replace(/;\s*$/, '')); } catch (e) { return {}; }
};
const drafts = load('drafts_extra.js', 'DRAFTS_EXTRA');
const txns = load('transactions_extra.js', 'TRANSACTIONS_EXTRA');

// Names for player ids. Uses the season-level players endpoint (not the league endpoint) so that
// rostered, waived and retired players all resolve. A chunk that fails leaves "Player #id" placeholders.
async function playerNames(season, ids) {
  const info = {};
  const chunks = []; for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
  await pool(chunks, 3, async chunk => {
    if (overtime()) return;
    try {
      const pl = await get(`/apis/v3/games/ffl/seasons/${season}/players?scoringPeriodId=0&view=players_wl`,
        { 'x-fantasy-filter': JSON.stringify({ players: { filterIds: { value: chunk }, filterStatus: { value: ['FREEAGENT', 'WAIVERS', 'ONTEAM'] }, limit: 200 } }) });
      (Array.isArray(pl) ? pl : pl.players || []).forEach(e => { const p = e && e.player ? e.player : e; if (p && p.id != null) info[p.id] = { name: p.fullName, pos: POS[p.defaultPositionId] || '' }; });
    } catch (e) { console.warn(`Player lookup failed for a chunk of ${chunk.length}: ${e.message}`); }
  });
  const missing = ids.filter(id => !info[id]).length;
  if (missing) console.warn(`${season}: ${missing} of ${ids.length} player ids had no name and will show as placeholders.`);
  return info;
}

// Pick, for every season, the first account that can read it. A bad secret shows up here as "no account could read".
for (const season of SEASONS) {
  let why = '';
  for (let i = 0; i < ACCOUNTS.length; i++) {
    pickAcct[season] = i;
    try { await sget(season, 'view=mTeam'); console.log(`${season}: reading with the ${ACCOUNTS[i][0]} account.`); why = ''; break; }
    catch (e) { why = e.message; delete mode[season]; delete pickAcct[season]; if (!e.auth) { pickAcct[season] = i; break; } }
  }
  if (why) { pickAcct[season] = -1; console.warn(`${season}: no account could read it (${why}).`); }
}
if (SEASONS.every(y => pickAcct[y] === -1)) die(`No account could read any requested season. If this says 401 or 403, the ESPN_S2 or ESPN_SWID secret (or the _ALT pair) is wrong or stale. SWID must keep its curly braces, and neither value should have quotes or trailing spaces.`);
const failures = [], gaps = [];
for (const season of SEASONS) {
 if (overtime()) { failures.push(`${season}: skipped, time limit reached`); console.warn(`${stamp()} ${season}: skipped, time limit reached.`); continue; }
 try {
  if (pickAcct[season] === -1) throw new Error('no ESPN account can read this season');
  console.log(`${stamp()} ${season}: starting`);
  const teamsRes = await sget(season, `view=mTeam`);
  const teamName = {};
  (teamsRes.teams || []).forEach(t => { teamName[t.id] = (t.name || `${t.location || ''} ${t.nickname || ''}`).trim(); });
  const tn = id => teamName[id] || `Team ${id}`;

  // ---- draft ----
  try {
    if (drafts[season] && drafts[season].picks && drafts[season].picks.length && season !== SEASONS[SEASONS.length - 1]) { console.log(`${season} draft already saved (${drafts[season].picks.length} picks), skipping.`); throw { skip: true }; }
    const draft = await sget(season, `view=mDraftDetail`);
    const picks = (draft.draftDetail && draft.draftDetail.picks) || [];
    if (!picks.length) console.warn(`${season}: no draft picks returned.`);
    else {
      const info = await playerNames(season, [...new Set(picks.map(p => p.playerId))]);
      drafts[season] = { picks: picks.slice().sort((a, b) => a.overallPickNumber - b.overallPickNumber).map(p => ({
        round: p.roundId, pick: p.roundPickNumber, team: tn(p.teamId), teamId: p.teamId,
        player: (info[p.playerId] || {}).name || `Player #${p.playerId}`, position: (info[p.playerId] || {}).pos || '' })) };
      console.log(`${season} draft: ${picks.length} picks`);
    }
  } catch (e) { if (!e.skip) console.warn(`${season} draft failed: ${e.message}`); }

  // ---- transactions: one request per scoring period, de-duplicated by id ----
  // First pass asks for waivers, free agents and trades explicitly. If that comes back empty for the
  // whole season, a second pass asks with no filter in case ESPN ignores the filter for this league.
  const TYPES = ['FREE_AGENT', 'FREEAGENT', 'WAIVER', 'WAIVER_ERROR', 'TRADE_ACCEPT', 'TRADE_PROPOSAL', 'TRADE_DECLINE', 'TRADE_VETO', 'TRADE_UPHOLD'];
  const seen = new Map();
  const WEEKS = Array.from({ length: 19 }, (_, i) => i);                       // 0 = preseason, 1-18 = NFL weeks
  for (const filtered of [true, false]) {
    if (overtime()) { console.warn(`${stamp()} ${season}: out of time, skipping the rest of the transaction pull.`); break; }
    let authFail = false;
    // ESPN drops some requests when asked quickly (it answers with an HTML page). Failed weeks are retried in
    // up to 4 rounds, one at a time after the first round, so a week is only missing when ESPN really refuses it.
    let pending = WEEKS.slice();
    for (let round = 0; round < 4 && pending.length && !authFail && !overtime(); round++) {
      if (round) { console.warn(`${stamp()} ${season}: retrying ${pending.length} week(s): ${pending.join(',')}`); await sleep(2500 * round); }
      const failed = [];
      await pool(pending, round === 0 ? 3 : 1, async wk => {
        if (authFail || overtime()) { failed.push(wk); return; }
        try {
          const hdr = filtered ? { 'x-fantasy-filter': JSON.stringify({ transactions: { filterType: { value: TYPES } } }) } : {};
          const r = await sget(season, `view=mTransactions2&scoringPeriodId=${wk}`, hdr);
          (r.transactions || []).forEach(t => { if (!seen.has(t.id)) seen.set(t.id, { ...t, _wk: wk }); });
        } catch (e) { if (e.auth) authFail = true; failed.push(wk); if (round === 3) console.warn(`${season} week ${wk} transactions failed${filtered ? '' : ' (unfiltered)'}: ${e.message}`); }
        await sleep(400);
      });
      // A filtered request that fails for every single week means ESPN rejects the filter for this season; retrying cannot help.
      if (filtered && round === 0 && failed.length === pending.length) { pending = []; break; }
      pending = failed;
    }
    if (pending.length) gaps.push(`${season}: transactions missing for weeks ${pending.join(',')}`);
    if (authFail) break;
    if ([...seen.values()].some(t => t.type === 'WAIVER' || t.type === 'FREE_AGENT' || t.type === 'FREEAGENT')) break;
    if (filtered) console.warn(`${stamp()} ${season}: no waiver or free-agent transactions with the filter, retrying without it.`);
  }
  const all = [...seen.values()].filter(t => !t.status || t.status === 'EXECUTED');
  const ids = [...new Set(all.flatMap(t => (t.items || []).map(i => i.playerId)))];
  const info = await playerNames(season, ids);
  const nameOf = id => (info[id] || {}).name || `Player #${id}`;
  const dateOf = t => new Date(t.processDate || t.proposedDate || 0).toISOString().slice(0, 10);

  const trades = [], moves = [];
  all.forEach(t => {
    const items = t.items || [];
    if (/^TRADE/.test(t.type) && t.type !== 'TRADE_PROPOSAL' && t.type !== 'TRADE_DECLINE' && t.type !== 'TRADE_VETO' && t.type !== 'TRADE_UPHOLD') {
      const tr = items.filter(i => i.type === 'TRADE'); if (!tr.length) return;
      const A = tr[0].fromTeamId, B = tr[0].toTeamId;
      trades.push({ id: t.id, date: dateOf(t), week: t.scoringPeriodId || t._wk, teamA: tn(A), teamB: tn(B), idA: A, idB: B,
        sentA: tr.filter(i => i.fromTeamId === A).map(i => nameOf(i.playerId)), sentB: tr.filter(i => i.fromTeamId === B).map(i => nameOf(i.playerId)) });
    } else if (t.type === 'WAIVER' || t.type === 'FREE_AGENT' || t.type === 'FREEAGENT') {
      const add = items.filter(i => i.type === 'ADD').map(i => nameOf(i.playerId)), drop = items.filter(i => i.type === 'DROP').map(i => nameOf(i.playerId));
      if (!add.length && !drop.length) return;
      const addItem = items.find(i => i.type === 'ADD'), dropItem = items.find(i => i.type === 'DROP');
      const teamId = t.teamId != null ? t.teamId : addItem ? addItem.toTeamId : dropItem ? dropItem.fromTeamId : null;
      moves.push({ id: t.id, date: dateOf(t), week: t.scoringPeriodId || t._wk, team: tn(teamId), teamId, type: t.type === 'WAIVER' ? 'Waiver' : 'Free agent', add, drop, bid: t.bidAmount != null ? t.bidAmount : null });
    }
  });
  if (!trades.length && !moves.length && txns[season] && ((txns[season].moves || []).length || (txns[season].trades || []).length)) { gaps.push(`${season}: ESPN returned nothing this run (time limit or refusal); kept the previously saved ${txns[season].moves.length} moves and ${txns[season].trades.length} trades`); }
  else txns[season] = { trades, moves };
  console.log(`${stamp()} ${season}: ${trades.length} trades, ${moves.length} waiver/free-agent moves`);
 } catch (e) { failures.push(`${season}: ${e.message}`); console.error(`${season} skipped: ${e.message}`); }
}
if (failures.length === SEASONS.length) die('Every season failed:\n  ' + failures.join('\n  '));
if (gaps.length) console.warn('Weeks ESPN would not return:\n  ' + gaps.join('\n  '));
if (failures.length) console.warn('Some seasons failed:\n  ' + failures.join('\n  '));
writeFileSync('drafts_extra.js', '// Written by tools/espn_drafts.mjs. index.html merges this into DRAFTS.\nconst DRAFTS_EXTRA = ' + JSON.stringify(drafts) + ';\n');
writeFileSync('transactions_extra.js', '// Written by tools/espn_drafts.mjs. index.html merges trades into TRADES and builds the Waivers tab from moves.\nconst TRANSACTIONS_EXTRA = ' + JSON.stringify(txns) + ';\n');
