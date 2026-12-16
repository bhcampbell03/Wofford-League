// Builds the Gazette package: one file the weekly newsletter task (and anyone else) can read.
// Opens index.html in a headless browser, asks the site's own functions for standings, storylines, playoff
// odds, last week's results and next week's matchups, adds the Around the Wire digest, and writes
//   gazette.md    readable summary
//   gazette.json  the same facts as data
// MODE=recap   (Tuesday, after Monday night)  leads with last week's results
// MODE=preview (Thursday, before kickoff)     leads with this week's matchups and odds
// Needs:  npm i --no-save playwright && npx playwright install --with-deps chromium
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const MODE = process.env.MODE === 'recap' ? 'recap' : 'preview';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r => r.abort());
await page.goto(pathToFileURL(resolve('index.html')).href + '?skin=off#/home');
await page.waitForFunction(() => typeof simRun === 'function' && typeof storylinesData === 'function', null, { timeout: 30000 });
const g = await page.evaluate(() => {
  const ph = seasonPhase(), year = currentSeasonInProgressYear() || Math.max(...Object.keys(MATCHUPS).map(Number));
  const nm = currentTeamName, f1 = v => Math.round(v * 10) / 10;
  const out = { phase: { key: ph.key, label: ph.label, year: ph.year, sentence: ph.sentence }, year };
  out.events = seasonEvents().slice(0, 6).map(e => ({ title: e.title, when: e.text }));
  const st = computeCurrentStandings(year).filter(r => r.owner !== 'rm2').sort((a, b) => b.w - a.w || b.pf - a.pf);
  out.standings = st.map((r, i) => ({ rank: i + 1, team: nm(r.owner), w: r.w, l: r.l, pf: f1(r.pf) }));
  out.storylines = storylinesData().items.slice(0, 8).map(i => ({ tag: i.tag, text: i.text }));
  // last completed week
  const wks = (MATCHUPS[year] || []).slice().sort((a, b) => a.w - b.w), last = wks[wks.length - 1];
  if (last) {
    const gs = last.g.filter(([tA, sA, tB, sB]) => { const a = ownerForTeam(year, tA), b = ownerForTeam(year, tB); return a && b && a !== 'rm2' && b !== 'rm2' && typeof sA === 'number'; });
    const sc = gs.flatMap(([tA, sA, tB, sB]) => [{ o: ownerForTeam(year, tA), s: sA }, { o: ownerForTeam(year, tB), s: sB }]).sort((a, b) => b.s - a.s);
    const mar = g => Math.abs(g[1] - g[3]); const byM = gs.slice().sort((a, b) => mar(a) - mar(b));
    const w = g => nm(ownerForTeam(year, g[1] > g[3] ? g[0] : g[2])), l = g => nm(ownerForTeam(year, g[1] > g[3] ? g[2] : g[0]));
    out.lastWeek = { week: last.w, playoff: !!last.playoff,
      games: gs.map(g => ({ winner: w(g), loser: l(g), winScore: f1(Math.max(g[1], g[3])), loseScore: f1(Math.min(g[1], g[3])) })),
      high: { team: nm(sc[0].o), score: f1(sc[0].s) }, low: { team: nm(sc[sc.length - 1].o), score: f1(sc[sc.length - 1].s) },
      closest: byM[0] ? { winner: w(byM[0]), loser: l(byM[0]), margin: f1(mar(byM[0])) } : null,
      blowout: byM.length ? { winner: w(byM[byM.length - 1]), loser: l(byM[byM.length - 1]), margin: f1(mar(byM[byM.length - 1])) } : null };
  }
  // odds and next week's games
  if (simYear()) {
    const r = simRun(simYear(), {}, 20000);
    out.odds = r.rows.map(x => ({ team: nm(x.owner), playoffs: Math.round(x.playoff * 1000) / 10, bye: Math.round(x.bye * 1000) / 10, title: Math.round(x.title * 1000) / 10, projWins: f1(x.wins) }));
    const nxt = simRemaining(simYear())[0];
    if (nxt) {
      const erf = x => { const sg = x < 0 ? -1 : 1, ax = Math.abs(x), t = 1 / (1 + 0.3275911 * ax); return sg * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax)); };
      const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
      out.nextWeek = { week: nxt.w, games: nxt.g.map(([tA, tB]) => { const a = ownerForTeam(simYear(), tA), b = ownerForTeam(simYear(), tB); if (!a || !b) return null;
        const mA = teamBaseMean(a, simYear()), mB = teamBaseMean(b, simYear()), sd = Math.sqrt(Math.pow(teamScoreStdDev(a, simYear()), 2) + Math.pow(teamScoreStdDev(b, simYear()), 2));
        const p = Phi((mA - mB) / sd); return { a: nm(a), b: nm(b), aWinPct: Math.round(p * 1000) / 10, aProj: f1(mA), bProj: f1(mB) }; }).filter(Boolean) };
    }
  }
  // Model recap: how the site's own pregame projections did on the week just finished
  try {
    const wk = out.lastWeek && out.lastWeek.week;
    if (wk && typeof projWeek === 'function') {
      const gs = (projWeek(year, wk) || []).filter(g => g.actualA != null && g.actualB != null);
      const rows = [];
      gs.forEach(g => [['rowsA', g.a], ['rowsB', g.b]].forEach(([k, o]) => (g[k] || []).forEach(r => { if (r.actual != null && r.proj != null && r.pos !== 'D/ST') rows.push({ name: r.name, pos: r.pos, team: nm(o), proj: f1(r.proj), actual: f1(r.actual), diff: r.actual - r.proj }); })));
      const bust = rows.slice().sort((a, b) => a.diff - b.diff)[0], boom = rows.slice().sort((a, b) => b.diff - a.diff)[0];
      const calls = gs.map(g => { const pick = g.pa >= 0.5 ? g.a : g.b, conf = Math.max(g.pa, 1 - g.pa), won = (g.actualA > g.actualB) === (g.pa >= 0.5);
        return { a: nm(g.a), b: nm(g.b), pick: nm(pick), conf: Math.round(conf * 1000) / 10, hit: won, scoreA: f1(g.actualA), scoreB: f1(g.actualB) }; });
      const toss = calls.slice().sort((a, b) => a.conf - b.conf)[0];
      const upset = calls.filter(c => !c.hit).sort((a, b) => b.conf - a.conf)[0] || null;
      out.modelRecap = { week: wk, right: calls.filter(c => c.hit).length, games: calls.length,
        bust: bust && { name: bust.name, pos: bust.pos, team: bust.team, proj: bust.proj, actual: bust.actual, miss: f1(-bust.diff) },
        boom: boom && { name: boom.name, pos: boom.pos, team: boom.team, proj: boom.proj, actual: boom.actual, beat: f1(boom.diff) },
        closestCall: toss || null, biggestUpset: upset };
    }
  } catch (e) { out.modelRecapError = String(e.message || e); }
  const lg = luckGamesData(); out.worstBeat = lg.worst[0] ? { team: nm(lg.worst[0].lo), score: f1(lg.worst[0].lS), year: lg.worst[0].year, week: lg.worst[0].week } : null;
  return out;
});
await browser.close();
if (errors.length) console.error('Page errors:', errors.join(' | '));

const wire = existsSync('digest.md') ? readFileSync('digest.md', 'utf8').replace(/^#.*\n+/, '').trim() : '';
const L = [];
L.push(`# Gazette package (${MODE})`, '', `Generated ${new Date().toISOString().slice(0, 16)}Z. ${g.phase.label}${g.phase.sentence ? ': ' + g.phase.sentence : ''}`, '');
const lastBlock = () => {
  if (!g.lastWeek) return;
  const w = g.lastWeek; L.push(`## Last week (${w.playoff ? 'playoffs ' : ''}week ${w.week})`);
  w.games.forEach(x => L.push(`- ${x.winner} ${x.winScore}, ${x.loser} ${x.loseScore}`));
  L.push(`- High score: ${w.high.team} (${w.high.score}). Low score: ${w.low.team} (${w.low.score}).`);
  if (w.closest) L.push(`- Closest: ${w.closest.winner} over ${w.closest.loser} by ${w.closest.margin}.`);
  if (w.blowout) L.push(`- Biggest margin: ${w.blowout.winner} over ${w.blowout.loser} by ${w.blowout.margin}.`);
  L.push('');
};
const nextBlock = () => {
  if (!g.nextWeek) return;
  L.push(`## This week's matchups (week ${g.nextWeek.week}, model win chance)`);
  g.nextWeek.games.forEach(x => L.push(`- ${x.a} (${x.aProj}) vs ${x.b} (${x.bProj}): ${x.a} wins ${x.aWinPct}%`));
  L.push('');
};
if (MODE === 'recap') { lastBlock(); nextBlock(); } else { nextBlock(); lastBlock(); }
L.push('## Standings');
g.standings.forEach(r => L.push(`${r.rank}. ${r.team} ${r.w}-${r.l} (${r.pf} PF)`));
L.push('');
if (g.storylines.length) { L.push('## Storylines'); g.storylines.forEach(s => L.push(`- ${s.tag}: ${s.text}`)); L.push(''); }
if (g.odds) { L.push('## Playoff picture (20,000 simulated seasons)'); g.odds.forEach(o => L.push(`- ${o.team}: playoffs ${o.playoffs}%, bye ${o.bye}%, title ${o.title}%, projected wins ${o.projWins}`)); L.push(''); }
if (g.modelRecap) { const m = g.modelRecap; L.push(`## Model recap (week ${m.week})`);
  L.push(`- The model's pregame picks: ${m.right} of ${m.games} right.`);
  if (m.boom) L.push(`- Biggest boom: ${m.boom.name} (${m.boom.pos}, ${m.boom.team}) scored ${m.boom.actual} against a ${m.boom.proj} projection, +${m.boom.beat}.`);
  if (m.bust) L.push(`- Biggest bust: ${m.bust.name} (${m.bust.pos}, ${m.bust.team}) scored ${m.bust.actual} against a ${m.bust.proj} projection, -${m.bust.miss}.`);
  if (m.closestCall) L.push(`- Closest call for the model: ${m.closestCall.a} vs ${m.closestCall.b}, leaning ${m.closestCall.pick} at ${m.closestCall.conf}%. It ${m.closestCall.hit ? 'held' : 'missed'} (${m.closestCall.scoreA}-${m.closestCall.scoreB}).`);
  if (m.biggestUpset) L.push(`- Biggest upset: the model had ${m.biggestUpset.pick} at ${m.biggestUpset.conf}% and was wrong (${m.biggestUpset.scoreA}-${m.biggestUpset.scoreB}).`);
  L.push(''); }
if (g.worstBeat) { L.push('## Worst beat on record'); L.push(`- ${g.worstBeat.team} scored ${g.worstBeat.score} in ${g.worstBeat.year} week ${g.worstBeat.week} and lost.`, ''); }
if (g.events.length) { L.push('## Coming up'); g.events.forEach(e => L.push(`- ${e.title}: ${e.when}`)); L.push(''); }
if (wire) { L.push('## Around the wire'); L.push(wire, ''); }
writeFileSync('gazette.md', L.join('\n'));
writeFileSync('gazette.json', JSON.stringify({ mode: MODE, at: new Date().toISOString(), ...g, wire }, null, 1));
console.log(L.join('\n'));
