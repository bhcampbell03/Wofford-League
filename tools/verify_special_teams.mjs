// Checks the league's D/ST scores against the nflverse team lines (tools/nflverse_team.mjs) scored with the league's rules (tools/nfl_model.mjs defensePoints).
// Points allowed come from the ESPN box score, everything else from nflverse. Writes data/verify_special_teams.json and prints the worst misses.
// Run tools/nflverse_team.mjs first.
// usage: node tools/verify_special_teams.mjs [year ...]
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';
import { defensePoints } from './nfl_model.mjs';

// D/ST names in the league files are "<Nickname> D/ST"
const NICK = {Cardinals:'ARI',Falcons:'ATL',Ravens:'BAL',Bills:'BUF',Panthers:'CAR',Bears:'CHI',Bengals:'CIN',Browns:'CLE',Cowboys:'DAL',Broncos:'DEN',Lions:'DET',Packers:'GB',Texans:'HOU',Colts:'IND',Jaguars:'JAX',Chiefs:'KC',Raiders:'LV',Chargers:'LAC',Rams:'LAR',Dolphins:'MIA',Vikings:'MIN',Patriots:'NE',Saints:'NO',Giants:'NYG',Jets:'NYJ',Eagles:'PHI',Steelers:'PIT','49ers':'SF',Seahawks:'SEA',Buccaneers:'TB',Titans:'TEN',Commanders:'WSH',Washington:'WSH'};

const ctx = vm.createContext({});
vm.runInContext(readFileSync('data.js', 'utf8').replace(/\bconst\b/g, 'var') + '\n;', ctx);
const PS = ctx.PLAYER_SCORES || {};
const years = process.argv.slice(2).map(Number).filter(Boolean);
const all = existsSync('data/nfl') ? readdirSync('data/nfl').filter(d => /^\d{4}$/.test(d)).map(Number).sort() : [];
const run = years.length ? years : all;
const report = { generated: new Date().toISOString(), years: {}, worst: [] };
const rows = [];
for (const y of run) {
  const dir = `data/nfl/${y}`, nvf = `${dir}/nflverse_team.json`; if (!existsSync(dir) || !PS[y] || !existsSync(nvf)) continue;
  const NV = JSON.parse(readFileSync(nvf, 'utf8')).lines, s = { n: 0, exact: 0, within1: 0, sumAbs: 0 };
  for (const f of readdirSync(dir).filter(f => /^w\d+\.json$/.test(f))) {
    const wk = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), teams = PS[y][wk.week]; if (!teams) continue;
    const box = {}; for (const g of wk.data || []) for (const d of g.defense || []) box[d.abbr] = d;
    for (const t of Object.values(teams)) for (const p of t) {
      if (p.pos !== 'D/ST' || p.bench) continue;
      const ab = NICK[String(p.name).replace(/ D\/ST$/, '')], d = box[ab], me = NV[`${wk.week}|${ab}`], opp = d && NV[`${wk.week}|${(wk.data.flatMap(g => g.defense || []).find(x => x.abbr === ab) || {}).opp && ''}`];
      if (!d || !me) continue;
      const oppAbbr = (wk.data.flatMap(g => g.defense || []).find(x => x.abbr === ab) || {}).opp, oppBox = wk.data.flatMap(g => g.defense || []).find(x => x.team === oppAbbr), o = oppBox && NV[`${wk.week}|${oppBox.abbr}`];
      if (!o) continue;
      const model = defensePoints({ pa: d.pa, ya: o.y, sacks: me.s, ints: me.i, fr: me.f, def_td: me.t, safeties: me.sf, blocks: me.b });
      const diff = Math.round((p.pts - model) * 100) / 100;
      s.n++; s.sumAbs += Math.abs(diff); if (Math.abs(diff) < 0.01) s.exact++; if (Math.abs(diff) <= 1.01) s.within1++;
      rows.push({ y, w: wk.week, team: ab, league: p.pts, box: model, diff, pa: d.pa, ya: o.y, sacks: me.s, ints: me.i, fr: me.f, td: me.t });
    }
  }
  if (s.n) report.years[y] = { games: s.n, exact: s.exact, withinOne: s.within1, meanAbsDiff: +(s.sumAbs / s.n).toFixed(2) };
}
report.worst = rows.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 25);
mkdirSync('data', { recursive: true }); writeFileSync('data/verify_special_teams.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(report.years));
for (const r of report.worst.slice(0, 8)) console.log(`${r.y} wk${r.w} ${r.team}: league ${r.league} vs box ${r.box} (${r.diff >= 0 ? '+' : ''}${r.diff})`);
