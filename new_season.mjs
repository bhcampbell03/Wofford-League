// Prints everything that has to be set by hand when a new season starts, read from ESPN:
// team names and ESPN ids, owners, divisions, playoff size and schedule length.
// Run from the Actions tab: "New season setup" workflow, or locally with the same env vars.
//
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID, SEASON (the new season year), OWNER_IDS (optional JSON
//      mapping ESPN member id -> site owner id, e.g. {"{ABC-123}":"bc"}; names are matched
//      against OWNERS in index.html otherwise).
import { readFileSync } from 'node:fs';

const LEAGUE = process.env.ESPN_LEAGUE_ID, S2 = process.env.ESPN_S2, SWID = process.env.ESPN_SWID;
const SEASON = Number(process.env.SEASON);
function die(m) { console.error('ERROR: ' + m); process.exit(1); }
if (!LEAGUE || !S2 || !SWID) die('ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID are required.');
if (!SEASON) die('Set SEASON to the new season year, e.g. 2027.');

const res = await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}?view=mTeam&view=mSettings`, {
  headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json' },
});
if (res.status === 401 || res.status === 403) die(`HTTP ${res.status}: cookies expired. Update ESPN_S2 and ESPN_SWID.`);
if (!res.ok) die(`HTTP ${res.status}. Has ESPN created the ${SEASON} league yet?`);
const data = await res.json();

// site owner ids, matched by display name against OWNERS in index.html
let owners = {};
try {
  const html = readFileSync('index.html', 'utf8');
  for (const m of html.matchAll(/^\s{2}(\w+):\{name:"([^"]+)"/gm)) owners[m[2].toLowerCase()] = m[1];
} catch { /* index.html not present: fall back to ids */ }
const manual = process.env.OWNER_IDS ? JSON.parse(process.env.OWNER_IDS) : {};
const members = {};
(data.members || []).forEach(m => { members[m.id] = `${m.firstName || ''} ${m.lastName || ''}`.trim(); });
const ownerOf = t => {
  const id = (t.owners || [])[0] || t.primaryOwner;
  if (manual[id]) return manual[id];
  const nm = (members[id] || '').toLowerCase();
  return owners[nm] || `?(${members[id] || id})`;
};

const st = (data.settings || {}).scheduleSettings || {};
const divisions = {};
(st.divisions || []).forEach(d => { divisions[d.id] = d.name; });
const teams = (data.teams || []).map(t => ({
  id: t.id, name: (t.name || `${t.location || ''} ${t.nickname || ''}`).trim(),
  owner: ownerOf(t), division: divisions[t.divisionId] || `div ${t.divisionId}`,
}));
const byDiv = {};
teams.forEach(t => { (byDiv[t.division] = byDiv[t.division] || []).push(t.owner); });

console.log(`\n==== ${SEASON} season setup ====\n`);
console.log(`Teams: ${teams.length}   Divisions: ${Object.keys(byDiv).length}   Playoff teams: ${st.playoffTeamCount ?? '?'}   Regular-season weeks: ${st.matchupPeriodCount ?? '?'}\n`);
console.log('1) index.html -> CURRENT_DIVISIONS');
console.log('const CURRENT_DIVISIONS = {\n' + Object.entries(byDiv).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n};\n');
console.log('2) index.html -> CURRENT_SEASON_PLAYOFF_SPOTS');
console.log(`const CURRENT_SEASON_PLAYOFF_SPOTS = ${st.playoffTeamCount ?? 7};\n`);
console.log('3) index.html -> SEASONS[' + SEASON + '] starter (team names as ESPN has them)');
console.log(`  ${SEASON}:[\n` + teams.map(t => `    {owner:${JSON.stringify(t.owner)},team:${JSON.stringify(t.name)},w:0,l:0,pct:0,titles:0,rank:0}`).join(',\n') + '\n  ]\n');
console.log('4) Team names (the weekly refresh records these in data.js TEAM_IDS on its own)');
teams.forEach(t => console.log(`   ESPN id ${String(t.id).padEnd(3)} ${t.name.padEnd(28)} ${t.owner}`));
const unknown = teams.filter(t => t.owner.startsWith('?'));
if (unknown.length) console.log(`\nWARNING: ${unknown.length} team(s) have an owner that is not in OWNERS (new owner?). Add them to OWNERS in index.html first.`);
