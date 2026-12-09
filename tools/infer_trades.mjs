// Rebuilds trades from week-to-week roster changes. ESPN drops the player lists of most executed trades, but the weekly rosters
// (every rostered player, bench and IR included) still show who moved. A player who is on team A one week and on team B the next,
// without a waiver or free-agent pickup by B in between, was traded A -> B. Moves between the same pair in the same week form one trade.
//   node tools/infer_trades.mjs            prints per-season results next to the trades already entered by hand
//   node tools/infer_trades.mjs --write    also writes trades_inferred.js (TRADES_INFERRED), merged by index.html
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const ctx = {}; vm.createContext(ctx);
for (const f of ['data.js', 'history_lineups.js', 'transactions_extra.js']) if (existsSync(f)) vm.runInContext(readFileSync(f, 'utf8') + '\n;', ctx);
const get = n => { try { return vm.runInContext(`typeof ${n}==='undefined'?undefined:${n}`, ctx); } catch { return undefined; } };
const PS = get('PLAYER_SCORES') || {}, HIST = get('HISTORY_LINEUPS') || {}, TX = get('TRANSACTIONS_EXTRA') || {}, MATCH = get('MATCHUPS') || {};
const norm = n => String(n || '').toLowerCase().replace(/[^a-z]/g, '');
const SEASONS = Object.keys({ ...PS, ...HIST }).map(Number).sort();
const result = {};
for (const y of SEASONS) {
  const P = HIST[y] || PS[y]; if (!P) continue;                      // real lineups for 2022-23 come from history_lineups.js
  const weeks = Object.keys(P).map(Number).sort((a, b) => a - b);
  const owner = {};                                                   // week -> normalized player -> team
  weeks.forEach(w => { owner[w] = {}; Object.entries(P[w]).forEach(([team, rows]) => rows.forEach(r => { owner[w][norm(r.name) + '|' + (r.pos || '')] = team; })); });
  const label = {}; weeks.forEach(w => Object.values(P[w]).forEach(rows => rows.forEach(r => { label[norm(r.name) + '|' + (r.pos || '')] = r.name; })));
  // pickups by team, so a claimed player is not mistaken for a trade
  const adds = {}; ((TX[y] || {}).moves || []).forEach(m => (m.add || []).forEach(n => { (adds[norm(n)] = adds[norm(n)] || []).push({ team: m.team, week: m.week }); }));
  const trades = [];
  for (let i = 1; i < weeks.length; i++) {
    const a = weeks[i - 1], b = weeks[i], moved = {};
    Object.entries(owner[b]).forEach(([k, to]) => { const from = owner[a][k]; if (!from || from === to) return;
      const pn = k.split('|')[0]; if ((adds[pn] || []).some(x => x.week >= a && x.week <= b)) return;      // picked up off waivers / free agency in between
      const key = [from, to].sort().join('||'); (moved[key] = moved[key] || { A: [from, to].sort()[0], B: [from, to].sort()[1], sentA: [], sentB: [] });
      (from === moved[key].A ? moved[key].sentA : moved[key].sentB).push(label[k]); });
    Object.values(moved).forEach(t => { if (t.sentA.length && t.sentB.length) trades.push({ year: y, week: b, teamA: t.A, teamB: t.B, sentA: t.sentA, sentB: t.sentB }); else if (t.sentA.length + t.sentB.length) trades.push({ year: y, week: b, teamA: t.A, teamB: t.B, sentA: t.sentA, sentB: t.sentB, oneWay: true }); });
  }
  result[y] = trades;
}
// compare with what is entered by hand
const src = readFileSync('src/10-data.js', 'utf8'); const hand = {};
{ const m = src.match(/const TRADES = \[([\s\S]*?)\n\];/); if (m) { try { (vm.runInNewContext('[' + m[1] + ']', {})).forEach(t => { (hand[t.year] = hand[t.year] || []).push(t); }); } catch (e) { console.log('hand trades not parsed: ' + e.message.slice(0, 80)); } } }
for (const y of Object.keys(result)) {
  const r = result[y]; console.log(`${y}: inferred ${r.length} trade(s) (${r.filter(t => t.oneWay).length} one-sided); entered by hand: ${(hand[y] || []).length}; ESPN accept/trade records parsed: ${(((TX[y] || {}).trades) || []).length}`);
  if (process.env.SHOW) r.forEach(t => console.log(`   wk${t.week} ${t.teamA} [${t.sentA.join(', ')}]  <->  ${t.teamB} [${t.sentB.join(', ')}]${t.oneWay ? '  (one-sided)' : ''}`));
}
// Only seasons up to INFER_MAX_YEAR (default 2024) are written: later seasons have ESPN's trade log and the hand-entered trades,
// and the multi-trade weeks there make a roster rebuild less reliable than those sources.
if (process.argv.includes('--write')) {
  const maxY = Number(process.env.INFER_MAX_YEAR) || 2024, out = {};
  Object.keys(result).forEach(y => { if (+y <= maxY) out[y] = result[y].filter(t => !t.oneWay); });
  writeFileSync('trades_inferred.js', '// Written by tools/infer_trades.mjs from week-to-week roster changes. Do not edit by hand.\nvar TRADES_INFERRED = ' + JSON.stringify(out) + ';\n');
  console.log('Wrote trades_inferred.js for ' + Object.keys(out).join(', '));
}
