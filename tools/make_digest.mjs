// "Around the Wire" digest for the Gazette. Reads transactions_extra.js (written by espn_drafts.mjs) and
// writes digest.md and digest.json: the last seven days of trades, the waiver and free-agent count, the
// busiest team and the biggest FAAB bids. Team names are ESPN's current names.
// The Gazette's scheduled task reads digest.md from the repo; the site builds the same summary on the
// Waivers page from the same file, so the two always agree.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

if (!existsSync('transactions_extra.js')) { console.log('No transactions_extra.js yet; nothing to summarise.'); process.exit(0); }
const sb = {}; vm.createContext(sb);
vm.runInContext(readFileSync('transactions_extra.js', 'utf8') + '\n;this.T=TRANSACTIONS_EXTRA;', sb);
const years = Object.keys(sb.T || {}).map(Number).sort((a, b) => b - a);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const moves = [], trades = [];
years.forEach(y => { (sb.T[y].moves || []).forEach(m => ISO.test(m.date) && m.date !== '1970-01-01' && moves.push({ ...m, year: y })); (sb.T[y].trades || []).forEach(t => ISO.test(t.date) && t.date !== '1970-01-01' && trades.push({ ...t, year: y })); });
const uniq = (arr) => { const seen = new Set(); return arr.filter(x => { const k = x.year + ':' + (x.id != null ? x.id : JSON.stringify(x)); if (seen.has(k)) return false; seen.add(k); return true; }); };
moves.splice(0, moves.length, ...uniq(moves)); trades.splice(0, trades.length, ...uniq(trades));
const dates = [...moves.map(m => m.date), ...trades.map(t => t.date)].sort();
if (!dates.length) { console.log('No dated transactions; nothing to summarise.'); process.exit(0); }
const end = dates[dates.length - 1];
const cut = new Date(new Date(end + 'T12:00:00Z').getTime() - 6 * 86400000).toISOString().slice(0, 10);
const wm = moves.filter(m => m.date >= cut), wt = trades.filter(t => t.date >= cut);

const busy = {}; wm.forEach(m => { busy[m.team] = (busy[m.team] || 0) + 1; });
const busiest = Object.entries(busy).sort((a, b) => b[1] - a[1])[0] || null;
const bids = wm.filter(m => m.bid > 0).sort((a, b) => b.bid - a.bid).slice(0, 3);
const list = a => (a && a.length ? a.join(', ') : 'nothing');
const lines = [];
wt.forEach(t => lines.push(`- Trade: ${t.teamA} sent ${list(t.sentA)} to ${t.teamB} for ${list(t.sentB)}.`));
lines.push(`- ${wm.length} waiver and free-agent move${wm.length === 1 ? '' : 's'}${busiest ? `; busiest was ${busiest[0]} with ${busiest[1]}` : ''}.`);
bids.forEach(m => lines.push(`- $${m.bid} bid: ${m.team} added ${list(m.add)}${m.drop && m.drop.length ? `, dropped ${list(m.drop)}` : ''}.`));
const md = `# Around the Wire: ${cut} to ${end}\n\n${lines.join('\n')}\n`;
writeFileSync('digest.md', md);
writeFileSync('digest.json', JSON.stringify({ from: cut, to: end, trades: wt.map(t => ({ date: t.date, teamA: t.teamA, teamB: t.teamB, sentA: t.sentA, sentB: t.sentB })), moveCount: wm.length, busiest: busiest ? { team: busiest[0], moves: busiest[1] } : null,
  topBids: bids.map(m => ({ team: m.team, bid: m.bid, add: m.add, drop: m.drop, date: m.date })) }, null, 1));
console.log(md);
