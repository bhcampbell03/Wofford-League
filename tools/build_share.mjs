// Link preview cards. The site routes with #/hash paths, which link scrapers (Slack, iMessage, Discord) never see, so each shareable page gets a small stub
// at share/<slug>.html with its own title, description and image that sends real visitors on to the live page. Images are 1200x630 PNGs drawn from SVG by
// @resvg/resvg-js (installed by the workflow, skipped if missing, in which case the stubs use the site's preview.png).
// usage: node tools/build_share.mjs
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { loadEngine } from './engine_node.mjs';

const BASE = 'https://bhcampbell03.github.io/Wofford-League/';
const E = loadEngine('.'), run = E.run;
let Resvg = null; try { ({ Resvg } = await import('@resvg/resvg-js')); } catch { console.warn('resvg not installed: stubs will use preview.png'); }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wrap = (t, n) => { const out = []; let line = ''; for (const w of String(t).split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out.slice(0, 3); };
const year = run('Math.max(...Object.keys(MATCHUPS).map(Number))');
const pages = [
  { slug: 'home', route: 'home', title: 'Wofford League', desc: 'Fantasy football history, standings, analytics and trade tools for the 12-team Wofford League.' },
  { slug: 'standings', route: 'current-season', title: `${year} Standings and Playoff Odds`, desc: 'Live standings, playoff odds and the path to the title.' },
  { slug: 'matchups', route: 'games', title: 'Matchup Center', desc: 'This week\'s matchups with projections, win probability and weather.' },
  { slug: 'analytics', route: 'analytics', title: 'League Analytics', desc: 'Luck, draft value, waivers, trades, projections and more, all from the league\'s own records.' },
  { slug: 'history', route: 'history/timeline', title: 'League History', desc: 'Every season since 2022: champions, records, awards and the season race.' },
  { slug: 'rivalries', route: 'rivalries', title: 'Rivalries', desc: 'Head-to-head records and the league\'s biggest rivalries.' },
  { slug: 'trades', route: 'transactions/trades', title: 'Trade Tracker', desc: 'Every trade in league history, graded.' },
  { slug: 'hall-of-fame', route: 'hall-of-fame', title: 'Hall of Fame', desc: 'The best players, owners and moments in league history.' }
];
const owners = JSON.parse(run(`JSON.stringify((function(){ const m = {}; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).forEach(t=>{ if(t.owner==='rm2') return; const o = m[t.owner] || (m[t.owner] = {id:t.owner, team:t.team, name:(typeof OWNERS!=='undefined'&&OWNERS[t.owner]&&(OWNERS[t.owner].name||OWNERS[t.owner]))||'', titles:0, seasons:0, w:0, l:0, y:0}); if(+y>=o.y){ o.y = +y; o.team = t.team; } o.seasons++; o.w += t.w||0; o.l += t.l||0; if(t.rank===1) o.titles++; })); return Object.values(m); })())`));
owners.forEach(o => pages.push({ slug: 'team-' + o.id, route: 'franchise/' + o.id, title: o.team, desc: `${o.name ? o.name + ' \u00b7 ' : ''}${o.w}-${o.l} over ${o.seasons} seasons${o.titles ? `, ${o.titles} title${o.titles > 1 ? 's' : ''}` : ''}.`, sub: o.name }));
const svg = p => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#1f2a44"/><rect x="0" y="560" width="1200" height="70" fill="#b8892b"/>
<text x="70" y="120" font-family="sans-serif" font-size="34" fill="#d9c28a" letter-spacing="3">WOFFORD LEAGUE</text>
${wrap(p.title, 24).map((l, i) => `<text x="70" y="${250 + i * 90}" font-family="sans-serif" font-size="76" font-weight="700" fill="#ffffff">${esc(l)}</text>`).join('')}
${wrap(p.desc, 58).map((l, i) => `<text x="70" y="${470 + i * 40}" font-family="sans-serif" font-size="32" fill="#cdd5e6">${esc(l)}</text>`).join('')}
<text x="70" y="607" font-family="sans-serif" font-size="28" font-weight="600" fill="#1f2a44">12 teams. Est. 2022.</text></svg>`;
mkdirSync('share', { recursive: true });
for (const p of pages) {
  let img = BASE + 'preview.png';
  if (Resvg) { const png = new Resvg(svg(p), { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: true } }).render().asPng(); writeFileSync(`share/${p.slug}.png`, png); img = `${BASE}share/${p.slug}.png`; }
  const url = BASE + '#/' + p.route;
  writeFileSync(`share/${p.slug}.html`, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.title)} | Wofford League</title>
<meta name="description" content="${esc(p.desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Wofford League"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${BASE}share/${p.slug}.html"><meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${esc(p.desc)}"><meta name="twitter:image" content="${img}">
<meta http-equiv="refresh" content="0;url=${url}"><link rel="canonical" href="${url}"></head><body><p>Opening <a href="${url}">${esc(p.title)}</a>&hellip;</p><script>location.replace(${JSON.stringify(url)});</script></body></html>\n`);
}
writeFileSync('share/index.json', JSON.stringify(pages.map(p => ({ slug: p.slug, title: p.title, url: `${BASE}share/${p.slug}.html` })), null, 1) + '\n');
console.log(pages.length, 'share pages' + (Resvg ? ' with images' : ' without images'));
