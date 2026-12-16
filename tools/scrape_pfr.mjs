// Refreshes one season of pfr_stats.js from the Pro Football Reference fantasy table (https://www.pro-football-reference.com/years/<year>/fantasy.htm).
// Runs in a headless browser. Needs: npm i --no-save playwright
//   node tools/scrape_pfr.mjs [year]      year defaults to the season that just finished (January and February) or the current one
// Keeps every other season in pfr_stats.js as it is. Exits with an error, and writes nothing, if PFR refuses the request or the table has changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const now = new Date();
const year = Number(process.argv[2]) || (now.getMonth() <= 1 ? now.getFullYear() - 1 : now.getFullYear());
const ALIAS = { 'Marquise Brown': 'Hollywood Brown', 'Josh Palmer': 'Joshua Palmer', 'Zonovan Knight': 'Bam Knight', 'Kenneth Gainwell': 'Kenny Gainwell', 'Robbie Chosen': 'Robbie Anderson' };
const COLS = ['tm','age','g','gs','cmp','patt','pyds','ptd','int','ratt','ryds','rtd','tgt','rec','recyds','rectd','fl','pm2','ppr','vbd','posrank','ovrank'];
// PFR data-stat names for each column (first one found wins).
const SRC = { tm: ['team_name_abbr','team'], age: ['age'], g: ['g'], gs: ['gs'], cmp: ['pass_cmp'], patt: ['pass_att'], pyds: ['pass_yds'], ptd: ['pass_td'], int: ['pass_int'],
  ratt: ['rush_att'], ryds: ['rush_yds'], rtd: ['rush_td'], tgt: ['targets'], rec: ['rec'], recyds: ['rec_yds'], rectd: ['rec_td'], fl: ['fumbles_lost'],
  pm2: ['two_pt_md'], ppr: ['fantasy_points_ppr'], vbd: ['vbd'], posrank: ['fantasy_rank_pos'], ovrank: ['fantasy_rank_overall'] };

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', locale: 'en-US' });
const page = await ctx.newPage();
const url = process.env.PFR_URL || `https://www.pro-football-reference.com/years/${year}/fantasy.htm`;
const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
if (!resp || resp.status() >= 400) { console.error(`PFR returned ${resp ? resp.status() : 'no response'} for ${url}. It may block automated requests from GitHub; upload the season's table by hand and run tools/build_pfr_stats.py instead.`); process.exit(1); }
await page.waitForSelector('table#fantasy tbody tr', { timeout: 30000 }).catch(() => {});
const rows = await page.evaluate(() => {
  const t = document.querySelector('table#fantasy'); if (!t) return null;
  return [...t.querySelectorAll('tbody tr')].filter(r => !r.classList.contains('thead')).map(r => { const o = {}; r.querySelectorAll('th,td').forEach(c => { o[c.getAttribute('data-stat')] = c.textContent.trim(); }); return o; });
});
await browser.close();
if (!rows || rows.length < 200) { console.error(`Expected the fantasy table on ${url} but found ${rows ? rows.length : 0} rows. Page may be a bot check or the layout changed.`); process.exit(1); }
if (!rows.some(r => 'fantasy_points_ppr' in r && 'player' in r)) { console.error('PFR column names changed (no fantasy_points_ppr or player). Update SRC in tools/scrape_pfr.mjs.'); process.exit(1); }

const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? (Number.isInteger(x) ? x : Math.round(x * 100) / 100) : 0; };
const get = (r, names) => { for (const n of names) if (n in r) return r[n]; return ''; };
const added = {};
for (const r of rows) {
  if (!r.player) continue;
  let name = r.player.replace(/[*+]+$/, '').trim(); name = ALIAS[name] || name;
  const fp = get(r, ['fantasy_pos']); if (!fp) continue; const pos = fp === 'FB' ? 'RB' : fp;
  added[name + '|' + pos] = COLS.map(c => c === 'tm' ? String(get(r, SRC.tm)) : num(get(r, SRC[c])));
}
const src = readFileSync('pfr_stats.js', 'utf8');
const stats = JSON.parse(src.match(/const PFR_STATS = (\{.*\});/s)[1]);
for (const k of Object.keys(stats)) delete stats[k][year];
for (const k of Object.keys(added)) (stats[k] = stats[k] || {})[year] = added[k];
for (const k of Object.keys(stats)) if (!Object.keys(stats[k]).length) delete stats[k];
const head = src.split('\n').filter(l => l.startsWith('//')).join('\n');
writeFileSync('pfr_stats.js', `${head}\nconst PFR_COLS = ${JSON.stringify(COLS)};\nconst PFR_STATS = ${JSON.stringify(stats)};\n`.replace(/\n\n/g, '\n'));
console.log(`pfr_stats.js: ${Object.keys(added).length} players for ${year}.`);
