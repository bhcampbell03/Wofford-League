// Diagnostic: asks ESPN for a season's transactions several different ways and writes what came back
// (counts by type/status, plus a few trade-looking samples) to txprobe.md. Used to find out why old seasons show too few trades.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, optional _ALT / _ALT2 pairs, SEASONS (default 2022,2023,2024), ESPN_HOST (tests only)
import { writeFileSync } from 'node:fs';
const env = process.env, LEAGUE = env.ESPN_LEAGUE_ID;
const accts = [['primary', env.ESPN_S2, env.ESPN_SWID], ['alt', env.ESPN_S2_ALT, env.ESPN_SWID_ALT], ['alt2', env.ESPN_S2_ALT2, env.ESPN_SWID_ALT2]].filter(a => a[1] && a[2]);
const SEASONS = (env.SEASONS || '2022,2023,2024').split(',').map(Number).filter(Boolean);
const HOSTS = env.ESPN_HOST ? [env.ESPN_HOST] : ['https://lm-api-reads.fantasy.espn.com', 'https://fantasy.espn.com'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(a, path, headers = {}) {
  let note = '';
  for (const host of HOSTS) for (let t = 1; t <= 2; t++) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-probe)', ...headers } });
      if (!res.ok) { note = 'HTTP ' + res.status; if (res.status < 500) break; await sleep(800); continue; }
      if (!(res.headers.get('content-type') || '').includes('json')) { note = 'non-JSON'; break; }
      return { json: await res.json() };
    } catch (e) { note = String(e.message).slice(0, 60); await sleep(600); }
  }
  return { note };
}
const out = ['# ESPN transaction probe', '', 'Run: ' + new Date().toISOString(), ''];
const tally = list => { const c = {}; list.forEach(t => { const k = `${t.type}/${t.status}`; c[k] = (c[k] || 0) + 1; }); return Object.entries(c).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'; };
for (const y of SEASONS) {
  out.push(`## ${y}`);
  let a = null;
  for (const c of accts) { const r = await call(c, `/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE}?view=mTeam`); if (r.json) { a = c; break; } }
  if (!a) { out.push('No account can read this season.', ''); continue; }
  out.push(`Account: ${a[0]}`);
  const base = `/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE}`;
  const ALLT = ['FREE_AGENT', 'WAIVER', 'WAIVER_ERROR', 'TRADE_ENDORSE', 'TRADE_ACCEPT', 'TRADE_PROPOSAL', 'TRADE_DECLINE', 'TRADE_VETO', 'TRADE_UPHOLD', 'TRADE_EXECUTE', 'ROSTER', 'DRAFT', 'LINEUP'];
  // A: whole season, no filter
  let r = await call(a, `${base}?view=mTransactions2`); out.push(`- A whole season, no filter: ${r.json ? (r.json.transactions || []).length + ' txns; ' + tally(r.json.transactions || []) : r.note}`);
  // B: whole season, every type
  r = await call(a, `${base}?view=mTransactions2`, { 'x-fantasy-filter': JSON.stringify({ transactions: { filterType: { value: ALLT } } }) }); out.push(`- B whole season, all types filter: ${r.json ? (r.json.transactions || []).length + ' txns; ' + tally(r.json.transactions || []) : r.note}`);
  // C: per week, no filter (what the weekly tool does)
  const seen = new Map(); const bad = [];
  for (let wk = 0; wk <= 18; wk++) { const q = await call(a, `${base}?view=mTransactions2&scoringPeriodId=${wk}`); if (q.json) (q.json.transactions || []).forEach(t => { if (!seen.has(t.id)) seen.set(t.id, { ...t, _wk: wk }); }); else bad.push(wk + ':' + q.note); await sleep(250); }
  out.push(`- C per week 0-18, no filter: ${seen.size} txns; ${tally([...seen.values()])}${bad.length ? '; failed ' + bad.join(' ') : ''}`);
  // D: activity feed variants; record the raw answer (status, content type, first bytes) for each
  const filt = { topics: { filterType: { value: ['ACTIVITY_TRANSACTIONS'] }, limit: 50, limitPerMessageSet: { value: 50 }, offset: 0, sortMessageDate: { sortPriority: 1, sortAsc: false }, sortFor: { sortPriority: 2, sortAsc: false } } };
  const variants = [['v1 /communication/ + filter', `${base}/communication/?view=kona_league_communication`, true], ['v2 /communication/ no filter', `${base}/communication/?view=kona_league_communication`, false], ['v3 league path + filter', `${base}?view=kona_league_communication`, true], ['v4 mTransactions2 + trade-only status filter', `${base}?view=mTransactions2&scoringPeriodId=8`, 'trade']];
  for (const [label, path, f] of variants) for (const host of HOSTS.slice(0, 1)) {
    try {
      const hdr = f === true ? { 'x-fantasy-filter': JSON.stringify(filt) } : f === 'trade' ? { 'x-fantasy-filter': JSON.stringify({ transactions: { filterType: { value: ['TRADE_ACCEPT', 'TRADE_UPHOLD', 'TRADE_PROPOSAL'] }, filterStatus: { value: ['EXECUTED', 'PENDING'] } } }) } : {};
      const res = await fetch(host + path, { signal: AbortSignal.timeout(25000), headers: { Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-probe)', ...hdr } });
      const txt = await res.text();
      out.push(`- D ${label}: HTTP ${res.status} ${res.headers.get('content-type')} len=${txt.length} start=${JSON.stringify(txt.slice(0, 140))}`);
    } catch (e) { out.push(`- D ${label}: error ${String(e.message).slice(0, 80)}`); }
  }
  // trade-looking samples from A/C
  const trade = [...seen.values()].filter(t => /TRADE/.test(t.type || '')).slice(0, 3);
  out.push(`- Trade-type records in C: ${[...seen.values()].filter(t => /TRADE/.test(t.type || '')).length}`);
  trade.forEach(t => out.push('  - sample: ' + JSON.stringify({ type: t.type, status: t.status, wk: t._wk, scoringPeriodId: t.scoringPeriodId, items: (t.items || []).slice(0, 4).map(i => ({ type: i.type, from: i.fromTeamId, to: i.toTeamId })) })));
  // E: every non-cancelled trade record, compact, so the chain proposal -> accept can be read
  const short = v => v ? String(v).slice(0, 6) : '-';
  const tr = [...seen.values()].filter(t => /TRADE/.test(t.type || '') && t.status !== 'CANCELED').sort((x, y) => (x.proposedDate || 0) - (y.proposedDate || 0));
  out.push(`- E non-cancelled trade records (${tr.length}); keys on a TRADE_ACCEPT: ${JSON.stringify(Object.keys((tr.find(t => t.type === 'TRADE_ACCEPT') || {})))}`);
  tr.slice(0, 0).forEach(t => out.push(`  - ${t.type}/${t.status} id=${short(t.id)} rel=${short(t.relatedTransactionId)} sp=${t.scoringPeriodId} prop=${t.proposedDate ? new Date(t.proposedDate).toISOString().slice(0, 10) : '-'} proc=${t.processDate ? new Date(t.processDate).toISOString().slice(0, 10) : '-'} items=${(t.items || []).length} team=${t.teamId} ${(t.items || []).slice(0, 2).map(i => i.fromTeamId + '>' + i.toTeamId + ':' + i.playerId).join(' ')}`));
  // F: each TRADE_ACCEPT and the proposal it points at (any status); G: item types per record type
  const byId = new Map([...seen.values()].map(t => [t.id, t]));
  [...seen.values()].filter(t => t.type === 'TRADE_ACCEPT').slice(0, 0).forEach(t => { const pr = byId.get(t.relatedTransactionId);
    out.push(`  - F accept ${short(t.id)} ${t.status} sp=${t.scoringPeriodId} date=${t.proposedDate ? new Date(t.proposedDate).toISOString().slice(0, 10) : '-'} -> proposal ${pr ? pr.type + '/' + pr.status + ' items=' + (pr.items || []).length + ' teams=' + [...new Set((pr.items || []).flatMap(i => [i.fromTeamId, i.toTeamId]))].join(',') : 'NOT FOUND'}`); });
  const it = {}; [...seen.values()].forEach(t => { const k = t.type; (t.items || []).forEach(i => { it[k] = it[k] || {}; it[k][i.type] = (it[k][i.type] || 0) + 1; }); });
  out.push(`- G item types per record type: ${JSON.stringify(it)}`);
  out.push('');
}
writeFileSync('txprobe.md', out.join('\n') + '\n');
console.log(out.join('\n'));
