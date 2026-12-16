// Pulls the rest of the NFL regular season (opponent, home/away, spread, total) from ESPN's scoreboard, one request per week,
// and writes data/nfl/<year>/sched.json. build_nfl_model.mjs folds it into nfl_model.js as NFL_MODEL.sched.
// usage: node tools/espn_schedule.mjs [year]
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const year = +(process.argv[2] || process.env.SEASON || new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0));
async function getJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { last = e; await new Promise(res => setTimeout(res, 1500 * (i + 1))); }
  }
  throw new Error(`${url}: ${last.message}`);
}
const weeks = {}, abbr = {};
for (let w = 1; w <= 18; w++) {
  let sb; try { sb = await getJson(`${BASE}/scoreboard?dates=${year}&seasontype=2&week=${w}`); } catch (e) { console.warn(`week ${w}: ${e.message}`); continue; }
  const g = {};
  for (const e of sb.events || []) {
    const c = e.competitions?.[0]; if (!c) continue;
    const home = c.competitors.find(x => x.homeAway === 'home'), away = c.competitors.find(x => x.homeAway === 'away'); if (!home || !away) continue;
    const o = c.odds?.[0] || {};
    let sp = Number.isFinite(+o.spread) && o.spread !== undefined && o.spread !== null ? -(+o.spread) : null;
    const hid = String(home.team.id), aid = String(away.team.id);
    abbr[hid] = home.team.abbreviation; abbr[aid] = away.team.abbreviation;
    g[hid] = { o: aid, h: 1, sp, ou: o.overUnder ?? null, d: e.date };
    g[aid] = { o: hid, h: 0, sp: sp == null ? null : -sp, ou: o.overUnder ?? null, d: e.date };
  }
  if (Object.keys(g).length) weeks[w] = g;
}
if (!Object.keys(weeks).length) { console.error('no schedule returned'); process.exit(1); }
const teams = Object.keys(abbr);
const bye = {}; teams.forEach(t => { const missing = Object.keys(weeks).filter(w => !weeks[w][t]); if (missing.length === 1) bye[t] = +missing[0]; });
mkdirSync(`data/nfl/${year}`, { recursive: true });
const file = `data/nfl/${year}/sched.json`, body = { weeks, abbr, bye };
if (existsSync(file) && JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).data) === JSON.stringify(body)) { console.log('schedule unchanged'); process.exit(0); }
writeFileSync(file, JSON.stringify({ scraped: new Date().toISOString(), data: body }));
console.log(`wrote ${file}: ${Object.keys(weeks).length} weeks, ${teams.length} teams, ${Object.keys(bye).length} byes`);
