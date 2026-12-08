// Pulls league history from ESPN's private-league API:
//   drafts        -> drafts_extra.js         (DRAFTS_EXTRA, every season asked for)
//   trades        -> transactions_extra.js   (TRANSACTIONS_EXTRA[year].trades)
//   waivers / FA  -> transactions_extra.js   (TRANSACTIONS_EXTRA[year].moves, with FAAB bids)
// index.html merges both files at load. Drafts and trades the site already has are left alone.
//
// Env:  ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID   (the same repo secrets the weekly refresh uses)
//       SEASONS   comma list, default "2022" through the current year
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const thisYear = new Date().getFullYear();
const SEASONS = (process.env.SEASONS || Array.from({ length: thisYear - 2021 }, (_, i) => 2022 + i).join(',')).split(',').map(s => Number(s.trim())).filter(Boolean);
const HOSTS = ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID must be set.');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path, headers = {}, attempt = 1) {
  let last;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-history)', ...headers } });
      if (res.status === 401 || res.status === 403) die(`ESPN returned HTTP ${res.status}: the espn_s2 / SWID cookies are wrong or expired.`);
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${host}`);
      return await res.json();
    } catch (e) { last = e; }
  }
  if (attempt < 3) { await sleep(1500 * attempt); return get(path, headers, attempt + 1); }
  throw last;
}
const load = (file, name) => {
  if (!existsSync(file)) return {};
  try { return JSON.parse(readFileSync(file, 'utf8').replace(new RegExp('^[\\s\\S]*?const ' + name + '\\s*=\\s*'), '').replace(/;\s*$/, '')); } catch (e) { return {}; }
};
const drafts = load('drafts_extra.js', 'DRAFTS_EXTRA');
const txns = load('transactions_extra.js', 'TRANSACTIONS_EXTRA');

async function playerNames(base, ids) {
  const info = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    try {
      const pl = await get(`${base}?view=kona_player_info`, { 'x-fantasy-filter': JSON.stringify({ players: { filterIds: { value: chunk }, limit: 200 } }) });
      (pl.players || []).forEach(e => { const p = e.player || e; if (p && p.id != null) info[p.id] = { name: p.fullName, pos: POS[p.defaultPositionId] || '' }; });
    } catch (e) { console.warn('Player lookup failed for a chunk: ' + e.message); }
  }
  return info;
}

for (const season of SEASONS) {
  const base = `/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${LEAGUE}`;
  const teamsRes = await get(`${base}?view=mTeam`);
  const teamName = {};
  (teamsRes.teams || []).forEach(t => { teamName[t.id] = (t.name || `${t.location || ''} ${t.nickname || ''}`).trim(); });
  const tn = id => teamName[id] || `Team ${id}`;

  // ---- draft ----
  try {
    const draft = await get(`${base}?view=mDraftDetail`);
    const picks = (draft.draftDetail && draft.draftDetail.picks) || [];
    if (!picks.length) console.warn(`${season}: no draft picks returned.`);
    else {
      const info = await playerNames(base, [...new Set(picks.map(p => p.playerId))]);
      drafts[season] = { picks: picks.slice().sort((a, b) => a.overallPickNumber - b.overallPickNumber).map(p => ({
        round: p.roundId, pick: p.roundPickNumber, team: tn(p.teamId),
        player: (info[p.playerId] || {}).name || `Player #${p.playerId}`, position: (info[p.playerId] || {}).pos || '' })) };
      console.log(`${season} draft: ${picks.length} picks`);
    }
  } catch (e) { console.warn(`${season} draft failed: ${e.message}`); }

  // ---- transactions: one request per scoring period, de-duplicated by id ----
  const seen = new Map();
  for (let wk = 0; wk <= 19; wk++) {
    try {
      const r = await get(`${base}?view=mTransactions2&scoringPeriodId=${wk}`);
      (r.transactions || []).forEach(t => { if (!seen.has(t.id)) seen.set(t.id, { ...t, _wk: wk }); });
    } catch (e) { console.warn(`${season} week ${wk} transactions failed: ${e.message}`); }
    await sleep(150);
  }
  const all = [...seen.values()].filter(t => !t.status || t.status === 'EXECUTED');
  const ids = [...new Set(all.flatMap(t => (t.items || []).map(i => i.playerId)))];
  const info = await playerNames(base, ids);
  const nameOf = id => (info[id] || {}).name || `Player #${id}`;
  const dateOf = t => new Date(t.processDate || t.proposedDate || 0).toISOString().slice(0, 10);

  const trades = [], moves = [];
  all.forEach(t => {
    const items = t.items || [];
    if (/^TRADE/.test(t.type) && t.type !== 'TRADE_PROPOSAL' && t.type !== 'TRADE_DECLINE' && t.type !== 'TRADE_VETO' && t.type !== 'TRADE_UPHOLD') {
      const tr = items.filter(i => i.type === 'TRADE'); if (!tr.length) return;
      const A = tr[0].fromTeamId, B = tr[0].toTeamId;
      trades.push({ id: t.id, date: dateOf(t), week: t.scoringPeriodId || t._wk, teamA: tn(A), teamB: tn(B),
        sentA: tr.filter(i => i.fromTeamId === A).map(i => nameOf(i.playerId)), sentB: tr.filter(i => i.fromTeamId === B).map(i => nameOf(i.playerId)) });
    } else if (t.type === 'WAIVER' || t.type === 'FREE_AGENT') {
      const add = items.filter(i => i.type === 'ADD').map(i => nameOf(i.playerId)), drop = items.filter(i => i.type === 'DROP').map(i => nameOf(i.playerId));
      if (!add.length && !drop.length) return;
      moves.push({ id: t.id, date: dateOf(t), week: t.scoringPeriodId || t._wk, team: tn(t.teamId), type: t.type === 'WAIVER' ? 'Waiver' : 'Free agent', add, drop, bid: t.bidAmount != null ? t.bidAmount : null });
    }
  });
  txns[season] = { trades, moves };
  console.log(`${season}: ${trades.length} trades, ${moves.length} waiver/free-agent moves`);
}
writeFileSync('drafts_extra.js', '// Written by tools/espn_drafts.mjs. index.html merges this into DRAFTS.\nconst DRAFTS_EXTRA = ' + JSON.stringify(drafts) + ';\n');
writeFileSync('transactions_extra.js', '// Written by tools/espn_drafts.mjs. index.html merges trades into TRADES and builds the Waivers tab from moves.\nconst TRANSACTIONS_EXTRA = ' + JSON.stringify(txns) + ';\n');
