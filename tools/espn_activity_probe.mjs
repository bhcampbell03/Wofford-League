// Opens ESPN's Recent Activity page in a headless browser with the league cookies to capture the exact request the page uses for its
// activity feed (host lm-api-communication), then replays that request for each season over the whole season and records what comes back.
// Output: activity_probe.md. Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, optional _ALT pairs, SEASONS.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const env = process.env, LEAGUE = env.ESPN_LEAGUE_ID;
const accts = [['primary', env.ESPN_S2, env.ESPN_SWID], ['alt', env.ESPN_S2_ALT, env.ESPN_SWID_ALT]].filter(a => a[1] && a[2]);
const SEASONS = (env.SEASONS || '2026,2025,2024,2023,2022').split(',').map(Number).filter(Boolean);
const out = ['# ESPN Recent Activity probe', '', 'Run: ' + new Date().toISOString(), ''];
const canRead = async (a, y) => { try { const r = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE}?view=mTeam`, { headers: { Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json' }, signal: AbortSignal.timeout(25000) }); return r.ok; } catch { return false; } };
// 1. capture the page's own request
let captured = null, sampleBody = '';
{ const a = accts[0]; const browser = await chromium.launch();
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' });
  await ctx.addCookies([{ name: 'espn_s2', value: a[1], domain: '.espn.com', path: '/', secure: true }, { name: 'SWID', value: a[2], domain: '.espn.com', path: '/', secure: true }]);
  const page = await ctx.newPage();
  page.on('response', async res => { const u = res.url(); if (/communication\/\?view=kona_league_communication/.test(u) && !captured) { const h = res.request().headers(); captured = { url: u, filter: h['x-fantasy-filter'] || '', headers: Object.fromEntries(Object.entries(h).filter(([k]) => /^(x-fantasy|accept|origin|referer)/i.test(k))) }; try { sampleBody = (await res.text()).slice(0, 2500); } catch {} } });
  await page.goto(`https://fantasy.espn.com/football/recentactivity?leagueId=${LEAGUE}&seasonId=2026`, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(5000); await browser.close(); }
out.push('## Request the page makes');
if (!captured) { out.push('Not captured.'); writeFileSync('activity_probe.md', out.join('\n') + '\n'); process.exit(0); }
out.push('URL: ' + captured.url.replace(/platformVersion=\w+/, 'platformVersion=*'), '', 'Headers: ' + JSON.stringify(captured.headers), '', 'Filter:', '```', captured.filter, '```', '', 'Sample response start:', '```', sampleBody, '```', '');
// 2. replay for each season over the whole season
let filt = {}; try { filt = JSON.parse(captured.filter); } catch {}
for (const y of SEASONS) {
  out.push(`## ${y} replay`);
  let a = null; for (const c of accts) if (await canRead(c, y)) { a = c; break; }
  if (!a) { out.push('No account can read this season.', ''); continue; }
  const f = JSON.parse(JSON.stringify(filt)); f.topics = f.topics || {};
  f.topics.filterDateRange = { value: Date.UTC(y, 6, 1), additionalValue: Date.UTC(y + 1, 2, 1) };
  f.topics.limit = 5000; f.topics.limitPerMessageSet = { value: 5000 }; f.topics.offset = 0;
  const url = `https://lm-api-communication.fantasy.espn.com/apis/v3/games/ffl/seasons/${y}/segments/0/leagues/${LEAGUE}/communication/?view=kona_league_communication`;
  try {
    const res = await fetch(url, { headers: { Cookie: `espn_s2=${a[1]}; SWID=${a[2]}`, Accept: 'application/json', 'x-fantasy-filter': JSON.stringify(f), 'User-Agent': 'Mozilla/5.0 (wofford-league-history)' }, signal: AbortSignal.timeout(40000) });
    const txt = await res.text(); out.push(`- Account ${a[0]}; HTTP ${res.status}; ${txt.length} bytes`);
    if (res.ok) { const j = JSON.parse(txt); const topics = j.topics || []; const mt = {}, sample = {};
      topics.forEach(t => (t.messages && t.messages.length ? t.messages : [t]).forEach(m => { const k = m.messageTypeId ?? t.type; mt[k] = (mt[k] || 0) + 1; if (!sample[k]) sample[k] = JSON.stringify(m).slice(0, 420); }));
      out.push(`- ${topics.length} topics; by message type: ${JSON.stringify(mt)}`); Object.entries(sample).slice(0, 12).forEach(([k, s]) => out.push(`  - type ${k}: ${s}`)); }
    else out.push('  - body: ' + txt.slice(0, 200));
  } catch (e) { out.push('- error ' + String(e.message).slice(0, 100)); }
  out.push('');
}
writeFileSync('activity_probe.md', out.join('\n') + '\n'); console.log(out.join('\n').slice(0, 3000));
