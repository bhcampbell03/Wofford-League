// Page check. Opens index.html in a headless browser on a desktop and a phone viewport, visits every
// page, and fails (exit 1) on a script error, a blank page, or sideways scrolling on a phone.
// Needs:  npm i --no-save playwright && npx playwright install --with-deps chromium
// Run:    node tools/smoke_test.mjs
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const ROUTES = ['home', 'dashboard', 'current-season', 'analytics', 'history', 'history/records-and-awards',
  'history/season-awards', 'hall-of-fame', 'history/season-race', 'rivalries', 'transactions/trades',
  'transactions/draft', 'transactions/waivers', 'franchise', 'franchise/bc', 'bylaws', 'glossary', 'playoffs'];
const URL = pathToFileURL(resolve('index.html')).href + '?skin=off';
const problems = [];

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
for (const vp of [{ width: 1440, height: 900, tag: 'desktop' }, { width: 390, height: 800, tag: 'phone' }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  page.on('pageerror', e => problems.push(`${vp.tag}: script error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`${vp.tag}: console error: ${m.text().slice(0, 200)}`); });
  await page.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r => r.abort());   // outside hosts are not under test
  for (const r of ROUTES) {
    await page.goto(`${URL}#/${r}`);
    await page.reload();
    await page.waitForTimeout(1200);
    const o = await page.evaluate(() => { const a = document.getElementById('app'); return { n: a ? a.innerText.length : -1, over: document.documentElement.scrollWidth - window.innerWidth }; });
    if (o.n < 200) problems.push(`${vp.tag} /${r}: page is blank or nearly blank (${o.n} characters)`);
    if (vp.tag === 'phone' && o.over > 2) problems.push(`${vp.tag} /${r}: scrolls sideways by ${o.over}px`);
  }
  await page.close();
}
await browser.close();

if (problems.length) { console.error(`${problems.length} page problem(s):`); [...new Set(problems)].slice(0, 30).forEach(p => console.error('  - ' + p)); process.exit(1); }
console.log(`Page check passed (${ROUTES.length} pages, desktop and phone).`);
