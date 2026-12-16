// Saves the odds as they stand after each live scrape, so the site can draw one line per team through the season.
// Opens index.html in a headless browser with live.js loaded, runs the same simulation the Odds page uses
// (simulateChampionshipOdds, which counts the games already played this week) and appends to odds_log.js:
//   ODDS_LOG[year][week] = [{t: ISO time of the scrape, p: {owner: playoff chance}, c: {owner: title chance}}]
// Needs:  npm i --no-save playwright && npx playwright install --with-deps chromium     Env: SIMS (default 6000)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const SIMS = Number(process.env.SIMS) || 6000, file = 'odds_log.js';
const log = (() => { if (!existsSync(file)) return {};
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^[\s\S]*?const ODDS_LOG\s*=\s*/, '').replace(/;\s*$/, '')); } catch { return {}; } })();
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r => r.abort());
await page.goto(pathToFileURL(resolve('index.html')).href + '?skin=off#/home');
await page.waitForFunction(() => typeof simulateChampionshipOdds === 'function' && typeof LIVE !== 'undefined', null, { timeout: 30000 });
const res = await page.evaluate(sims => {
  const year = currentSeasonInProgressYear(), L = liveState(year);
  if (!L) return { skip: 'no live week on file' };
  const rows = simulateChampionshipOdds(year, undefined, sims);
  return { year, week: L.week, t: L.asOf, rows: rows.map(r => ({ o: r.owner, p: r.playoffPct, c: r.champPct })) };
}, SIMS);
await browser.close();
if (errors.length) { console.error('Page errors:\n  ' + errors.slice(0, 5).join('\n  ')); process.exit(1); }
if (res.skip) { console.log('Skipped: ' + res.skip + '.'); process.exit(0); }
const titles = res.rows.reduce((a, r) => a + r.c, 0);
if (res.rows.length < 6 || titles < 0.97 || titles > 1.03) { console.error(`Simulation looks wrong (${res.rows.length} teams, title odds sum ${titles.toFixed(3)}).`); process.exit(1); }
const r3 = n => Math.round(n * 1000) / 1000, p = {}, c = {};
res.rows.forEach(r => { p[r.o] = r3(r.p); c[r.o] = r3(r.c); });
const wk = ((log[res.year] ||= {})[res.week] ||= []);
if (!wk.some(e => e.t === res.t)) wk.push({ t: res.t, p, c });
writeFileSync(file, '// Written by tools/snapshot_live_odds.mjs: odds after each live scrape.\nconst ODDS_LOG = ' + JSON.stringify(log) + ';\n');
console.log(`Saved ${res.year} week ${res.week} odds as of ${res.t}.`);
