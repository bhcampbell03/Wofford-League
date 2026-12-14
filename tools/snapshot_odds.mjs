// Saves the season simulation's odds after each refresh so the site can show how playoff, bye and title
// chances moved week by week. Opens index.html in a headless browser, runs the same simulation the Current
// Season and Odds pages use (simulateChampionshipOdds), and writes odds_history.js:
//   ODDS_HISTORY[year][weeksPlayed][owner] = { p: playoff chance, b: bye chance, t: title chance, w: projected wins }
// Running it again in the same week overwrites that week's entry. When the regular season is over it does nothing.
// Needs:  npm i --no-save playwright && npx playwright install --with-deps chromium
// Env:    SIMS (default 20000)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const SIMS = Number(process.env.SIMS) || 20000;
const file = 'odds_history.js';
const hist = (() => {
  if (!existsSync(file)) return {};
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^[\s\S]*?const ODDS_HISTORY\s*=\s*/, '').replace(/;\s*$/, '')); } catch { return {}; }
})();

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r => r.abort());
await page.goto(pathToFileURL(resolve('index.html')).href + '?skin=off#/home');
await page.waitForFunction(() => typeof simulateChampionshipOdds === 'function' && typeof MATCHUPS !== 'undefined', null, { timeout: 30000 });
const res = await page.evaluate(sims => {
  const year = currentSeasonInProgressYear();
  const played = (MATCHUPS[year] || []).filter(w => !w.playoff).length;
  const total = (FULL_SCHEDULE[year] || []).filter(w => !w.playoff).length;
  if (!played) return { skip: `no regular-season weeks played in ${year} yet` };
  if (total && played >= total) return { skip: `${year} regular season is complete (${played} of ${total} weeks)` };
  LIVE_OFF = true;   // the saved history is for completed weeks only
  const rows = simulateChampionshipOdds(year, undefined, sims);
  return { year, week: played, rows: rows.map(r => ({ o: r.owner, p: r.playoffPct, b: r.byePct, t: r.champPct, w: r.projWins })) };
}, SIMS);
await browser.close();

if (errors.length) { console.error('Page errors while loading index.html:\n  ' + errors.slice(0, 5).join('\n  ')); process.exit(1); }
if (res.skip) { console.log('Skipped: ' + res.skip + '. odds_history.js left as is.'); process.exit(0); }
const r3 = n => Math.round(n * 1000) / 1000;
const snap = {}; res.rows.forEach(r => { snap[r.o] = { p: r3(r.p), b: r3(r.b), t: r3(r.t), w: Math.round(r.w * 10) / 10 }; });
const byes = Object.values(snap).reduce((a, x) => a + x.b, 0);
if (byes < 0.97 || byes > 1.03) { console.error(`Simulation looks wrong: bye odds sum to ${byes.toFixed(2)} but only the 1 seed gets a bye, so they should sum to 1.`); process.exit(1); }
const sum = Object.values(snap).reduce((a, x) => a + x.p, 0), titles = Object.values(snap).reduce((a, x) => a + x.t, 0);
if (Object.keys(snap).length < 6 || titles < 0.97 || titles > 1.03) { console.error(`Simulation looks wrong (${Object.keys(snap).length} teams, title odds sum to ${titles.toFixed(3)}); nothing written.`); process.exit(1); }
(hist[res.year] = hist[res.year] || {})[res.week] = snap;
writeFileSync(file, '// Written by tools/snapshot_odds.mjs. year -> weeks played -> owner -> {p playoff, b bye, t title, w projected wins}.\nconst ODDS_HISTORY = ' + JSON.stringify(hist) + ';\n');
console.log(`Saved ${res.year} odds after week ${res.week}: ${Object.keys(snap).length} teams, playoff odds sum ${sum.toFixed(2)}, title odds sum ${titles.toFixed(3)}.`);
