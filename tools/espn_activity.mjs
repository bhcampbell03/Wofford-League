// Pulls executed trades from ESPN's Recent Activity feed (the same request the Recent Activity page makes) and writes activity_trades.js.
//   message type 244 = executed trade, one message per player moved (from team -> to team); 245 = player dropped to make roster room.
// The feed exists only for the season in progress, so every run merges into the saved file (by topic id) and never removes a trade.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, optional _ALT pairs; SEASONS ("current" or a list; default current)
//      ESPN_HOST / ESPN_COMM_HOST optional host overrides (tests only); OUT (default activity_trades.js)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const env = process.env, LEAGUE = env.ESPN_LEAGUE_ID, OUT = env.OUT || 'activity_trades.js';
const accts = [['primary', env.ESPN_S2, env.ESPN_SWID], ['alt', env.ESPN_S2_ALT, env.ESPN_SWID_ALT]].filter(a => a[1] && a[2]);
const READ = env.ESPN_HOST || 'https://lm-api-reads.fantasy.espn.com', COMM = env.ESPN_COMM_HOST || 'https://lm-api-communication.fantasy.espn.com';
const now = new Date(), thisYear = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const want = (env.SEASONS || 'current').trim();
const SEASONS = (want.toLowerCase() === 'current' ? String(thisYear) : want).split(',').map(s => Number(s.trim())).filter(Boolean);
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !accts.length) die('ESPN_LEAGUE_ID and ESPN_S2 / ESPN_SWID must be set.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hdrs = (a, extra = {}) => ({ Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-activity)', 'x-fantasy-platform': 'espn-fantasy-web', 'x-fantasy-source': 'kona', ...extra });
async function getJson(url, a, extra, tries = 3) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try { const res = await fetch(url, { headers: hdrs(a, extra), signal: AbortSignal.timeout(45000) });
      if (!res.ok) { last = Object.assign(new Error('HTTP ' + res.status), { status: res.status }); if (res.status < 500 && res.status !== 429) throw last; }
      else { if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('non-JSON answer'); return await res.json(); }
    } catch (e) { last = e; if (e.status && e.status < 500 && e.status !== 429) throw e; }
    await sleep(1500 * i);
  }
  throw last;
}
let saved = {};
if (existsSync(OUT)) { try { saved = vm.runInNewContext(readFileSync(OUT, 'utf8') + '\n;ACTIVITY_TRADES', {}) || {}; } catch { saved = {}; } }
const et = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
let anyOk = false; const notes = [];
for (const Y of SEASONS) {
  let a = null, teamsRes = null;
  for (const c of accts) { try { teamsRes = await getJson(`${READ}/apis/v3/games/ffl/seasons/${Y}/segments/0/leagues/${LEAGUE}?view=mTeam`, c, {}, 2); a = c; break; } catch { /* try next account */ } }
  if (!a) { notes.push(`${Y}: no account could read the league.`); continue; }
  const names = {}; (teamsRes.teams || []).forEach(t => { names[t.id] = (t.name || `${t.location || ''} ${t.nickname || ''}`).trim().replace(/\s+/g, ' '); });
  const filt = { topics: { filterDateRange: { value: Date.UTC(Y, 6, 1), additionalValue: Date.UTC(Y + 1, 2, 1) }, filterExcludeMessageTypeIds: { value: [106, 202, 232, 184, 183, 229, 228, 227, 230, 231, 286, 188] }, filterIncludeMessageTypeIds: null, filterMessageToAndFromIds: null, filterType: { value: ['ACTIVITY_TRANSACTIONS'] }, limit: 5000, limitPerMessageSet: { value: 5000 }, offset: 0, sortFor: { sortPriority: 2, sortAsc: false }, sortMessageDate: { sortPriority: 1, sortAsc: false } } };
  let feed;
  try { feed = await getJson(`${COMM}/apis/v3/games/ffl/seasons/${Y}/segments/0/leagues/${LEAGUE}/communication/?view=kona_league_communication`, a, { 'x-fantasy-filter': JSON.stringify(filt) }); }
  catch (e) { notes.push(`${Y}: activity feed unavailable (${e.message}); kept ${(saved[Y] || []).length} saved trades.`); continue; }
  anyOk = true;
  const topics = (feed.topics || []).filter(t => (t.messages || []).some(m => m.messageTypeId === 244));
  const have = new Map((saved[Y] || []).map(t => [t.id, t]));
  const fresh = topics.filter(t => !have.has(t.id));
  // names for the players in new trades
  const ids = [...new Set(fresh.flatMap(t => t.messages.filter(m => m.messageTypeId === 244 || m.messageTypeId === 245).map(m => m.targetId)))];
  const info = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    try { const pl = await getJson(`${READ}/apis/v3/games/ffl/seasons/${Y}/players?scoringPeriodId=0&view=players_wl`, a, { 'x-fantasy-filter': JSON.stringify({ players: { filterIds: { value: chunk }, filterStatus: { value: ['FREEAGENT', 'WAIVERS', 'ONTEAM'] }, limit: 200 } }) });
      (Array.isArray(pl) ? pl : pl.players || []).forEach(e => { const p = e && e.player ? e.player : e; if (p && p.id != null) info[p.id] = { name: p.fullName, pos: POS[p.defaultPositionId] || '' }; }); }
    catch (e) { notes.push(`${Y}: player names failed for a chunk (${e.message}).`); }
  }
  const nm = id => (info[id] || {}).name || `Player #${id}`;
  const tn = id => names[id] || `Team ${id}`;
  const added = [];
  for (const t of fresh) {
    const moves = t.messages.filter(m => m.messageTypeId === 244 && m.from > 0 && m.to > 0);
    if (!moves.length) continue;
    const teams = [...new Set(moves.flatMap(m => [m.from, m.to]))];
    const A = moves[0].from, B = moves[0].to;
    const row = { id: t.id, date: et(t.date), ts: t.date, teamA: tn(A), teamB: tn(B), idA: A, idB: B };
    if (teams.length === 2) { row.sentA = moves.filter(m => m.from === A).map(m => nm(m.targetId)); row.sentB = moves.filter(m => m.from === B).map(m => nm(m.targetId)); }
    else { row.sentA = moves.filter(m => m.from === A).map(m => `${nm(m.targetId)} (to ${tn(m.to)})`); row.sentB = moves.filter(m => m.from !== A).map(m => `${nm(m.targetId)} (${tn(m.from)} to ${tn(m.to)})`); row.threeTeam = true; }
    const dropped = t.messages.filter(m => m.messageTypeId === 245).map(m => `${tn(m.from)} dropped ${nm(m.targetId)}`);
    if (dropped.length) row.dropped = dropped;
    added.push(row);
  }
  const all = [...(saved[Y] || []), ...added].sort((x, y) => x.ts - y.ts);
  saved[Y] = all;
  notes.push(`${Y}: ${topics.length} executed trades in the feed, ${added.length} new, ${all.length} saved.`);
  const unnamed = all.filter(t => [...t.sentA, ...t.sentB].some(n => /Player #/.test(n))).length;
  if (unnamed) notes.push(`${Y}: ${unnamed} trade(s) still have unnamed players.`);
}
notes.forEach(n => console.log(n));
if (!anyOk) { console.warn('Activity feed was not read for any season; the saved file is unchanged.'); process.exit(0); }
writeFileSync(OUT, '// Executed trades from ESPN\'s Recent Activity feed (tools/espn_activity.mjs). Merged by topic id; never edit by hand.\nvar ACTIVITY_TRADES = ' + JSON.stringify(saved) + ';\n');
