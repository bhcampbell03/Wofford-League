// Season close-out. Run once after the championship game, from the Actions tab ("Close out season").
//   1. Reads the final standings from ESPN (final rank, record, points, divisions, playoff field).
//   2. Writes them into index.html: SEASONS[year], CHAMPIONS, PLAYOFF_QUALIFIERS[year].
//   3. Lists the year in data.js LOCKED_SEASONS so the weekly refresh stops touching it.
// Season Awards, the Hall of Fame and achievements are calculated by the site from that data, so
// there is nothing to run for them: they update on the next page load.
//
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, SEASON; OWNER_IDS (optional JSON, ESPN member id -> owner id)
//      INDEX (default index.html), DATA (default data.js), ESPN_HOST (testing), DRY_RUN=1 (print only)
import { readFileSync, writeFileSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const SEASON = Number(process.env.SEASON);
const INDEX = process.env.INDEX || 'index.html', DATA = process.env.DATA || 'data.js';
const HOST = process.env.ESPN_HOST || 'https://lm-api-reads.fantasy.espn.com';
const DRY = !!process.env.DRY_RUN;
const die = m => { console.error('ERROR: ' + m); process.exit(1); };
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID are required.');
if (!SEASON) die('Set SEASON to the season being closed, e.g. 2026.');

const res = await fetch(`${HOST}/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}?view=mTeam&view=mSettings&view=mStandings`, {
  headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json' },
});
if (res.status === 401 || res.status === 403) die(`HTTP ${res.status}: cookies expired. Update ESPN_S2 and ESPN_SWID.`);
if (!res.ok) die(`HTTP ${res.status} reading the ${SEASON} league.`);
const data = await res.json();

let html = readFileSync(INDEX, 'utf8');
const owners = {};
for (const m of html.matchAll(/^\s{2}(\w+):\{name:"([^"]+)"/gm)) owners[m[2].toLowerCase()] = m[1];
const manual = process.env.OWNER_IDS ? JSON.parse(process.env.OWNER_IDS) : {};
const members = {};
(data.members || []).forEach(m => { members[m.id] = `${m.firstName || ''} ${m.lastName || ''}`.trim(); });
const ownerOf = t => { const id = (t.owners || [])[0] || t.primaryOwner; return manual[id] || owners[(members[id] || '').toLowerCase()] || null; };
const divs = {};
((data.settings || {}).scheduleSettings?.divisions || []).forEach(d => { divs[d.id] = d.name; });
const spots = (data.settings || {}).scheduleSettings?.playoffTeamCount;

const teams = (data.teams || []).map(t => ({
  owner: ownerOf(t), name: (t.name || `${t.location || ''} ${t.nickname || ''}`).trim(),
  conf: divs[t.divisionId] || '', w: t.record.overall.wins, l: t.record.overall.losses, t: t.record.overall.ties || 0,
  pf: t.record.overall.pointsFor, pa: t.record.overall.pointsAgainst,
  rank: t.rankCalculatedFinal, seed: t.playoffSeed,
}));

// ---- checks: refuse to write a half-finished season ----
const n = teams.length;
const bad = teams.filter(t => !t.owner);
if (bad.length) die(`Owner not found for: ${bad.map(t => t.name).join(', ')}. Add them to OWNERS in index.html or pass OWNER_IDS.`);
const ranks = teams.map(t => t.rank).sort((a, b) => a - b);
if (ranks.some((r, i) => r !== i + 1)) die(`Final ranks are not 1..${n} (${ranks.join(',')}). The season may not be over yet.`);
const champ = teams.find(t => t.rank === 1);
const qualifiers = teams.filter(t => t.seed && t.seed <= (spots || 7)).sort((a, b) => a.seed - b.seed).map(t => t.owner);
if (qualifiers.length < 2) die('Could not read the playoff field (playoffSeed missing).');

const pct = t => { const g = t.w + t.l + t.t; return g ? (t.w + t.t / 2) / g : 0; };
const f3 = x => x.toFixed(3).replace(/^0/, '');
const prevTitles = {};
for (const m of html.matchAll(/\{year:(\d+),owner:"(\w+)"\}/g)) prevTitles[m[2]] = (prevTitles[m[2]] || 0) + (Number(m[1]) === SEASON ? 0 : 1);
const rows = teams.slice().sort((a, b) => a.rank - b.rank).map(t =>
  `    {owner:"${t.owner}",team:${JSON.stringify(t.name)},conf:${JSON.stringify(t.conf)},w:${t.w},l:${t.l},pct:${f3(pct(t))},titles:${(prevTitles[t.owner] || 0) + (t === champ ? 1 : 0)},rank:${t.rank},pf:${t.pf.toFixed(2)},pa:${t.pa.toFixed(2)}}`);
const block = `  ${SEASON}:[\n${rows.join(',\n')}\n  ]`;

// ---- index.html edits ----
const seasonsRe = new RegExp(`\\n  ${SEASON}:\\[[\\s\\S]*?\\n  \\]`);
if (seasonsRe.test(html)) html = html.replace(seasonsRe, '\n' + block);
else {
  const m = html.match(/const SEASONS = \{[\s\S]*?\n\};/);
  if (!m) die('Could not find the SEASONS block in index.html.');
  html = html.replace(m[0], m[0].replace(/\n\};$/, `,\n${block}\n};`));
}
const champRe = /const CHAMPIONS = \[([^\]]*)\];/;
if (!champRe.test(html)) die('Could not find CHAMPIONS in index.html.');
html = html.replace(champRe, (all, body) => {
  const list = body.split('},').map(s => s.trim()).filter(Boolean).map(s => s.endsWith('}') ? s : s + '}').filter(s => !s.includes(`year:${SEASON},`));
  list.push(`{year:${SEASON},owner:"${champ.owner}"}`);
  return `const CHAMPIONS = [${list.join(',')}];`;
});
const pqRe = /const PLAYOFF_QUALIFIERS = \{([\s\S]*?)\n\};/;
if (!pqRe.test(html)) die('Could not find PLAYOFF_QUALIFIERS in index.html.');
html = html.replace(pqRe, (all, body) => {
  const lines = body.split('\n').filter(l => l.trim() && !new RegExp(`^\\s*${SEASON}:`).test(l)).map(l => l.replace(/,\s*$/, ''));
  lines.push(`  ${SEASON}: ${JSON.stringify(qualifiers)}`);
  return `const PLAYOFF_QUALIFIERS = {\n${lines.join(',\n')}\n};`;
});
// the season in progress no longer needs a hand-entered field size
// ---- data.js lock ----
let data_js = readFileSync(DATA, 'utf8');
const lockRe = /const LOCKED_SEASONS = \[([^\]]*)\];/;
if (lockRe.test(data_js)) data_js = data_js.replace(lockRe, (a, b) => { const s = new Set(b.split(',').map(x => x.trim()).filter(Boolean)); s.add(String(SEASON)); return `const LOCKED_SEASONS = [${[...s].sort().join(', ')}];`; });
else data_js = data_js.replace(/(\n\/\/ MATCHUPS:)/, `\n// LOCKED_SEASONS: closed seasons. The weekly refresh does not touch these (tools/close_season.mjs adds a year).\nconst LOCKED_SEASONS = [${SEASON}];\n$1`);

// ---- syntax check before anything is written ----
try {
  const grab = (src, name) => { const m = src.match(new RegExp(`const ${name} = \\[[^\\n]*\\];|const ${name} = \\{[\\s\\S]*?\\n\\};`)); if (!m) throw new Error(name + ' missing'); return m[0]; };
  new Function([grab(html, 'SEASONS'), grab(html, 'CHAMPIONS'), grab(html, 'PLAYOFF_QUALIFIERS'), 'return [SEASONS, CHAMPIONS, PLAYOFF_QUALIFIERS];'].join('\n'))();
  new Function(data_js.match(/const LOCKED_SEASONS = \[[^\]]*\];/)[0] + '\nreturn LOCKED_SEASONS;')();
} catch (e) { die('Edited blocks do not parse (' + e.message + '). Nothing was written.'); }

console.log(`${SEASON} champion: ${champ.name} (${champ.owner}); ${n} teams ranked; playoff field: ${qualifiers.join(', ')}`);
if (DRY) { console.log('DRY_RUN: nothing written.\n' + block); process.exit(0); }
writeFileSync(INDEX, html); writeFileSync(DATA, data_js);
console.log(`Wrote SEASONS[${SEASON}], CHAMPIONS, PLAYOFF_QUALIFIERS to ${INDEX} and locked ${SEASON} in ${DATA}.`);
console.log('Season Awards, Hall of Fame and achievements recalculate from this on the next page load.');
