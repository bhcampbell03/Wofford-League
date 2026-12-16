// Builds nfl_model.js, the compact file the site's projections read, from the scraped box scores in data/nfl/<year>/.
//   NFL_MODEL.pl[athleteId] = {t: ESPN team id, pos, u: [[week, targets, carries, fantasy points], ...]}
//   NFL_MODEL.dp[teamId][pos] = [[week, fantasy points that defense allowed to that position], ...]
//   NFL_MODEL.tm[teamId] = {wk, pf, yds, pa, ya}   points and yards scored and allowed, by week
//   NFL_MODEL.next = {week, g: {teamId: {opp, home, sp, ou, wx}}}   next week's slate with the betting line
//   NFL_MODEL.inj[athleteId] = {s: Out | Doubtful | Questionable, t: team id}
// Run: node tools/build_nfl_model.mjs [year]      (DATA_DIR and OUT override the paths; used by the test)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fantasyPoints } from './nfl_model.mjs';

const DATA = process.env.DATA_DIR || 'data/nfl', OUT = process.env.OUT || 'nfl_model.js';
const years = existsSync(DATA) ? readdirSync(DATA).filter(d => /^\d{4}$/.test(d)).map(Number).sort() : [];
const year = Number(process.argv[2]) || years[years.length - 1];
if (!year) { console.log('No box scores yet; nfl_model.js not written.'); process.exit(0); }
const dir = `${DATA}/${year}`;
const weeks = readdirSync(dir).filter(f => /^w\d+\.json$/.test(f)).sort();
const r1 = n => Math.round(n * 10) / 10;
const pl = {}, dp = {}, tm = {};
let through = 0;
for (const f of weeks) {
  const wk = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); through = Math.max(through, wk.week);
  for (const g of wk.data) {
    const byTeam = {};
    for (const tb of g.players) {
      byTeam[tb.team] = tb.players;
      for (const p of tb.players) {
        if (!['QB', 'RB', 'WR', 'TE', 'K'].includes(p.pos)) continue;
        const pts = fantasyPoints({ ...p, fg_dists: Array(p.fg_made || 0).fill(40) });
        const rec = pl[p.id] || (pl[p.id] = { t: tb.team, pos: p.pos, u: [] });
        rec.t = tb.team;
        rec.u.push([wk.week, p.targets || 0, p.rush_att || 0, r1(pts)]);
      }
    }
    for (const t of g.teams) {
      const opp = g.teams.find(o => o.id !== t.id); if (!opp) continue;
      const m = tm[t.id] || (tm[t.id] = { wk: [], pf: [], yds: [], pa: [], ya: [] });
      m.wk.push(wk.week); m.pf.push(t.points); m.yds.push(t.total_yds); m.pa.push(opp.points); m.ya.push(opp.total_yds);
      // points the opponent's players scored, by position, against this defense
      const sums = {};
      for (const p of byTeam[opp.id] || []) { if (!['QB', 'RB', 'WR', 'TE'].includes(p.pos)) continue;
        sums[p.pos] = (sums[p.pos] || 0) + fantasyPoints(p); }
      const d = dp[t.id] || (dp[t.id] = {});
      for (const pos of ['QB', 'RB', 'WR', 'TE']) (d[pos] = d[pos] || []).push([wk.week, r1(sums[pos] || 0)]);
    }
  }
}
const model = { year, through, pl, dp, tm };
const nf = `${dir}/next.json`;
if (existsSync(nf)) { const n = JSON.parse(readFileSync(nf, 'utf8')).data; model.next = { week: n.week, g: n.g }; model.inj = n.inj; }
writeFileSync(OUT, '// Written by tools/build_nfl_model.mjs from the scraped NFL box scores.\nconst NFL_MODEL = ' + JSON.stringify(model) + ';\n');
console.log(`${OUT}: ${Object.keys(pl).length} players, weeks through ${through}${model.next ? `, next week ${model.next.week}` : ''}`);
