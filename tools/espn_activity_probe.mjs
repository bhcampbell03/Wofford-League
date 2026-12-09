// Exploratory: opens ESPN's "Recent Activity" page in a headless browser with the league cookies and records what the page
// requests and shows, so we can see (a) whether ESPN lets this browser in and (b) which request carries the trade details.
// Output: activity_probe.md (committed by the workflow). Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, optional _ALT pairs, SEASONS.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const env = process.env, LEAGUE = env.ESPN_LEAGUE_ID;
const accts = [['primary', env.ESPN_S2, env.ESPN_SWID], ['alt', env.ESPN_S2_ALT, env.ESPN_SWID_ALT]].filter(a => a[1] && a[2]);
const SEASONS = (env.SEASONS || '2026,2024').split(',').map(Number).filter(Boolean);
const out = ['# ESPN Recent Activity probe', '', 'Run: ' + new Date().toISOString(), ''];
const canRead = async (a, y) => { try { const r = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE}?view=mTeam`, { headers: { Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json' }, signal: AbortSignal.timeout(25000) }); return r.ok; } catch { return false; } };
const browser = await chromium.launch();
for (const y of SEASONS) {
  out.push(`## ${y}`);
  let a = null; for (const c of accts) if (await canRead(c, y)) { a = c; break; }
  if (!a) { out.push('No account can read this season via the API.', ''); continue; }
  out.push(`Account: ${a[0]}`);
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', viewport: { width: 1300, height: 1800 } });
  await ctx.addCookies([{ name: 'espn_s2', value: a[1], domain: '.espn.com', path: '/', secure: true }, { name: 'SWID', value: a[2], domain: '.espn.com', path: '/', secure: true }]);
  const page = await ctx.newPage(); const calls = [];
  page.on('response', async res => { try { const u = res.url(); if (!/espn|disney|go\.com/.test(u)) return; const ct = res.headers()['content-type'] || ''; if (!/json/.test(ct) && !/recentactivity/.test(u)) return; const req = res.request();
    let body = ''; if (/json/.test(ct)) { try { body = (await res.text()).slice(0, 260); } catch {} } calls.push({ status: res.status(), u: u.replace(/(espn_s2|swid)=[^&]*/gi, '$1=*').slice(0, 230), filter: (req.headers()['x-fantasy-filter'] || '').slice(0, 300), body }); } catch {} });
  const url = `https://fantasy.espn.com/football/recentactivity?leagueId=${LEAGUE}&seasonId=${y}`;
  let status = '';
  try { const r = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }); status = r ? r.status() : 'no response'; } catch (e) { status = 'error: ' + String(e.message).slice(0, 120); }
  await page.waitForTimeout(6000);
  out.push(`- Page load: ${status}; final URL ${page.url().replace(/\?.*/, '')}; title "${await page.title().catch(() => '')}"`);
  const text = await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '');
  out.push(`- Page text length ${text.length}. First 1500 characters:`, '```', text.slice(0, 1500), '```');
  // try the trades-only view by clicking a Trades filter if the page offers one
  const tradeLink = await page.$('text=/^Trades?$/i').catch(() => null);
  if (tradeLink) { try { await tradeLink.click({ timeout: 4000 }); await page.waitForTimeout(4000); const t2 = await page.evaluate(() => document.body.innerText); out.push('- After clicking a Trades filter, text started:', '```', t2.slice(0, 1200), '```'); } catch (e) { out.push('- Trades filter click failed: ' + String(e.message).slice(0, 80)); } }
  out.push(`- ${calls.length} JSON / page responses from ESPN hosts:`);
  calls.slice(0, 40).forEach(c => out.push(`  - ${c.status} ${c.u}${c.filter ? '\n    filter: ' + c.filter : ''}${c.body ? '\n    body: ' + JSON.stringify(c.body) : ''}`));
  out.push(''); await ctx.close();
}
await browser.close();
writeFileSync('activity_probe.md', out.join('\n') + '\n'); console.log(out.join('\n').slice(0, 6000));
