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
      gs.forEach(g => [['rowsA', g.a], ['rowsB', g.b]].forEach(([k, o]) => (g[k] || []).forEach(r => { const started = ((PLAYER_SCORES[year] || {})[wk] || {}); const mine = Object.keys(started).filter(t => ownerForTeam(year, t) === o).some(t => started[t].some(x => !x.bench && x.name === r.name)); if (mine && r.actual != null && r.proj != null && r.pos !== 'D/ST') rows.push({ name: r.name, pos: r.pos, team: nm(o), proj: f1(r.proj), actual: f1(r.actual), diff: r.actual - r.proj }); })));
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
  // Matchup Center: the games on deck with head to head, stakes and players to watch
  try {
    const S = matchupSlate(year);
    if (S) out.matchups = { kind: S.kind, label: S.label, games: S.games.map(x => { const H = mcHistory(x.a, x.b);
      const top = rows => (rows || []).slice().sort((p, q) => q.proj - p.proj).slice(0, 3).map(r => `${r.name} (${r.pos}, ${f1(r.proj)})`);
      return { a: nm(x.a), b: nm(x.b), aSeed: x.seedA || null, bSeed: x.seedB || null, aWinPct: Math.round(x.pa * 1000) / 10, aProj: f1(x.projA), bProj: f1(x.projB), stake: x.stake,
        series: H.n ? `${H.h.aWins >= H.h.bWins ? nm(x.a) : nm(x.b)} lead ${Math.max(H.h.aWins, H.h.bWins)}-${Math.min(H.h.aWins, H.h.bWins)} over ${H.n} games` : 'first meeting',
        last: H.lastTxt.replace(/&ndash;/g, '-'), watchA: top(x.rowsA), watchB: top(x.rowsB) }; }) };
  } catch (e) { out.matchupsError = String(e.message || e); }
  // Strength: Elo now, and the biggest movers over the last three weeks
  try {
    const wk = (MATCHUPS[year] || []).filter(w => !w.playoff && w.g.some(g => g[1] > 0 || g[3] > 0)).map(w => w.w).sort((a, b) => a - b);
    if (wk.length > 3) { const now = computeEloRatingsThrough(year, wk[wk.length - 1]), then = computeEloRatingsThrough(year, wk[wk.length - 4]);
      const rows = Object.keys(now).filter(o => o !== 'rm2').map(o => ({ team: nm(o), elo: f1(now[o]), change: f1(now[o] - then[o]) })).sort((a, b) => b.elo - a.elo);
      out.strength = { top: rows.slice(0, 3), bottom: rows.slice(-2), risers: rows.slice().sort((a, b) => b.change - a.change).slice(0, 2), fallers: rows.slice().sort((a, b) => a.change - b.change).slice(0, 2) }; }
  } catch (e) { out.strengthError = String(e.message || e); }
  // Player awards race: scoring leaders by position and the All-League pace
  try {
    const P = paPlayers(year), lead = pos => (P.pos[pos] || []).slice(0, 3).map(p => `${p.name} (${f1(p.pts)})`);
    out.awardsRace = { QB: lead('QB'), RB: lead('RB'), WR: lead('WR'), TE: lead('TE') };
    const T = paAllLeague(year)[0]; out.allLeagueFirst = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'K', 'D/ST'].map(k => (T[k] || []).filter(Boolean).map(p => `${p.name} (${k === 'FLEX' ? 'FLEX' : p.pos})`)).flat();
  } catch (e) { out.awardsError = String(e.message || e); }
  // Hall Watch: the closest players to induction
  try { const H = computeHallOfFame(); const w = hofWatchRows(H).slice(0, 3); out.hallWatch = w.map(r => `${r.p.name}`).filter(Boolean); } catch (e) { out.hallError = String(e.message || e); }
  // Season recap: once a champion is crowned
  try { const A = computeSeasonAwards(year); if (A && A.champ) out.recap = { champion: nm(A.champ), runnerUp: A.runnerUp ? nm(A.runnerUp) : null, path: recapTitlePath(year, A.champ).map(s => s.replace(/&ndash;/g, '-')), mvp: A.mvp ? `${A.mvp.name} (${A.mvp.pos})` : null }; } catch (e) { out.recapError = String(e.message || e); }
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
if (g.matchups) { L.push(`## Matchup Center (${g.matchups.label})`);
  g.matchups.games.forEach(x => { L.push(`- ${x.aSeed ? '#' + x.aSeed + ' ' : ''}${x.a} vs ${x.bSeed ? '#' + x.bSeed + ' ' : ''}${x.b}: ${x.a} ${x.aWinPct}% (proj ${x.aProj}-${x.bProj}). ${x.stake} Series: ${x.series}. Last: ${x.last}`);
    L.push(`  - To watch: ${x.watchA.join(', ')} | ${x.watchB.join(', ')}`); });
  L.push(''); }
if (g.strength) { L.push('## Strength (Elo)'); L.push(`- Top: ${g.strength.top.map(r => `${r.team} ${r.elo}`).join(', ')}. Bottom: ${g.strength.bottom.map(r => `${r.team} ${r.elo}`).join(', ')}.`);
  L.push(`- Last three weeks: rising ${g.strength.risers.map(r => `${r.team} +${r.change}`).join(', ')}; falling ${g.strength.fallers.map(r => `${r.team} ${r.change}`).join(', ')}.`, ''); }
if (g.awardsRace) { L.push('## Player awards race'); Object.keys(g.awardsRace).forEach(k => g.awardsRace[k].length && L.push(`- ${k}: ${g.awardsRace[k].join(', ')}`));
  if (g.allLeagueFirst && g.allLeagueFirst.length) L.push(`- All-League first team right now: ${g.allLeagueFirst.join(', ')}`);
  if (g.hallWatch && g.hallWatch.length) L.push(`- Hall Watch: ${g.hallWatch.join(', ')}`); L.push(''); }
if (g.recap) { L.push(`## Season recap`); L.push(`- Champion: ${g.recap.champion}${g.recap.runnerUp ? ' over ' + g.recap.runnerUp : ''}. Path: ${g.recap.path.join('; ')}.${g.recap.mvp ? ' MVP: ' + g.recap.mvp + '.' : ''}`, ''); }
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
