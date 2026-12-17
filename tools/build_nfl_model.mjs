// Builds nfl_model.js, the compact file the site's projections read, from the scraped box scores in data/nfl/<year>/.
//   NFL_MODEL.pl[athleteId] = {t: ESPN team id, pos, u: [[week, targets, carries, fantasy points], ...]}
//   NFL_MODEL.dp[teamId][pos] = [[week, fantasy points that defense allowed to that position], ...]
//   NFL_MODEL.tm[teamId] = {wk, pf, yds, pa, ya}   points and yards scored and allowed, by week
//   NFL_MODEL.sched = {weeks:{w:{teamId:{o,h,sp,ou,d}}}, abbr:{teamId:'KC'}, bye:{teamId:week}}   the rest of the regular season
//   NFL_MODEL.next = {week, g: {teamId: {opp, home, sp, ou, wx}}}   next week's slate with the betting line
//   NFL_MODEL.inj[athleteId] = {s: Out | Doubtful | Questionable, t: team id}
// Run: node tools/build_nfl_model.mjs [year]      (DATA_DIR and OUT override the paths; used by the test)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fantasyPoints } from './nfl_model.mjs';

const DATA = process.env.DATA_DIR || 'data/nfl', OUT = process.env.OUT || 'nfl_model.js';
const years = existsSync(DATA) ? readdirSync(DATA).filter(d => /^\d{4}$/.test(d)).map(Number).sort() : [];
const year = Number(process.argv[2]) || years[years.length - 1];
if (!year) { console.log('No box scores yet; nfl_model.js not written.'); process.exit(0); }
// Open-Meteo weather per game (tools/weather_scrape.mjs): {"<week>:<HOME>": {t,w,g,p,s} | {dome:1}}
const WX_DIR = process.env.WX_DIR || 'data/weather';
const wxFile = y => { const f = `${WX_DIR}/${y}.json`; return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).games || {} : {}; };
function buildYear(year) {
  const dir = `${DATA}/${year}`, WX = wxFile(year);
  // nflverse team lines (tools/nflverse_team.mjs): net yards gained per team-game, which ESPN's box score often leaves at 0
  const NV = existsSync(`${dir}/nflverse_team.json`) ? JSON.parse(readFileSync(`${dir}/nflverse_team.json`, 'utf8')).lines : {};
  const weeks = readdirSync(dir).filter(f => /^w\d+\.json$/.test(f)).sort();
  const r1 = n => Math.round(n * 10) / 10;
  const pl = {}, dp = {}, tm = {}, lines = {};
  let through = 0;
  for (const f of weeks) {
    const wk = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); through = Math.max(through, wk.week);
    for (const g of wk.data) {
      const byTeam = {};
      // the betting line and weather each game had, keyed by team, so past weeks can be tested with the same inputs the next week gets
      { const home = g.teams.find(t => t.home), away = g.teams.find(t => !t.home);
        const m = /^([A-Z]{2,4})\s+(-?\d+(?:\.\d+)?)/.exec(g.line?.details || '');
        const edge = ab => m ? (ab === m[1] ? Math.abs(+m[2]) : -Math.abs(+m[2])) : (/EVEN|PK/i.test(g.line?.details || '') ? 0 : null);
        if (home && away) { const L = lines[wk.week] ||= {};
          for (const [t, o, h] of [[home, away, true], [away, home, false]])
            L[t.id] = { opp: o.id, home: h, hab: home.abbr, sp: edge(t.abbr), ou: g.line?.over_under ?? null, wx: WX[`${wk.week}:${home.abbr}`] || g.weather || null }; } }
      for (const tb of g.players) {
        byTeam[tb.team] = tb.players;
        for (const p of tb.players) {
          if (!['QB', 'RB', 'WR', 'TE', 'K'].includes(p.pos)) continue;
          const pts = fantasyPoints({ ...p, fg_dists: Array(p.fg_made || 0).fill(40) });
          const rec = pl[p.id] || (pl[p.id] = { t: tb.team, pos: p.pos, u: [] });
          rec.t = tb.team;
          rec.u.push([wk.week, p.targets || 0, p.rush_att || 0, r1(pts), p.rec_td || 0, p.rush_td || 0, tb.team]);
        }
      }
      for (const t of g.teams) {
        const opp = g.teams.find(o => o.id !== t.id); if (!opp) continue;
        const m = tm[t.id] || (tm[t.id] = { wk: [], pf: [], yds: [], pa: [], ya: [] });
        const yo = NV[`${wk.week}|${t.abbr}`]?.y, ya = NV[`${wk.week}|${opp.abbr}`]?.y;
        m.wk.push(wk.week); m.pf.push(t.points); m.yds.push(yo ?? t.total_yds); m.pa.push(opp.points); m.ya.push(ya ?? opp.total_yds);
        // points the opponent's players scored, by position, against this defense
        const sums = {};
        for (const p of byTeam[opp.id] || []) { if (!['QB', 'RB', 'WR', 'TE'].includes(p.pos)) continue;
          sums[p.pos] = (sums[p.pos] || 0) + fantasyPoints(p); }
        const d = dp[t.id] || (dp[t.id] = {});
        for (const pos of ['QB', 'RB', 'WR', 'TE']) (d[pos] = d[pos] || []).push([wk.week, r1(sums[pos] || 0)]);
      }
    }
  }

  return { year, through, pl, dp, tm, lines, dir, WX };
}

const built = buildYear(year);
const model = { year, through: built.through, pl: built.pl, dp: built.dp, tm: built.tm, lines: built.lines };
const nf = `${built.dir}/next.json`;
if (existsSync(nf)) { const n = JSON.parse(readFileSync(nf, 'utf8')).data; model.next = { week: n.week, g: n.g }; for (const t of Object.values(model.next.g)) { const w = built.WX[`${n.week}:${t.hab}`]; if (w) t.wx = w; } model.inj = n.inj; }
const sf = `${built.dir}/sched.json`;
if (existsSync(sf)) model.sched = JSON.parse(readFileSync(sf, 'utf8')).data;
// earlier seasons, slimmed to what the projections use (usage rows and each week's betting line), for fitting and testing on more than one year
const hist = {};
for (const y of years.filter(y => y !== year)) { const h = buildYear(y); hist[y] = { year: y, through: h.through, pl: h.pl, lines: h.lines }; }
writeFileSync(OUT, '// Written by tools/build_nfl_model.mjs from the scraped NFL box scores.\nconst NFL_MODEL = ' + JSON.stringify(model) + ';\n');
writeFileSync(OUT.replace(/nfl_model\.js$/, 'nfl_hist.js'), '// Earlier seasons for the model pages (loaded only when they open): usage rows and betting lines.\nconst NFL_HIST = ' + JSON.stringify(hist) + ';\n');
console.log(`${OUT}: ${Object.keys(model.pl).length} players, weeks through ${model.through}${model.next ? `, next week ${model.next.week}` : ''}; earlier seasons: ${Object.keys(hist).join(', ') || 'none'}`);
