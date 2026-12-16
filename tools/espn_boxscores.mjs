// Box score scraper. Pulls every finished NFL game of a week from ESPN's public API (no login needed) and
// writes data/nfl/<year>/w<week>.json: player lines, team lines, betting line, weather, injuries.
// Run:  node tools/espn_boxscores.mjs                 (current week, from the scoreboard)
//       node tools/espn_boxscores.mjs 2026 14         (a specific week)
//       node tools/espn_boxscores.mjs --fixture f.json   (parse a saved summary file, print the result; used by the test)
// Only finished games are written, and a re-run refreshes the whole week, so a Wednesday run picks up
// stat corrections. The page never loads these files; a later step builds a compact projection file from them.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';

async function getJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { last = e; await new Promise(res => setTimeout(res, 1500 * (i + 1))); }
  }
  throw new Error(`${url}: ${last.message}`);
}

const num = v => { const x = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(x) ? x : 0; };
const pair = s => { const [a, b] = String(s ?? '').split(/[\/-]/); return [num(a), num(b)]; };

// Read a category's stats by label, so a column moving does not break the parse.
function rows(cat) {
  const labels = cat.labels || [];
  return (cat.athletes || []).map(a => {
    const o = {};
    labels.forEach((l, i) => { o[l] = a.stats?.[i]; });
    return { id: String(a.athlete?.id ?? ''), name: a.athlete?.displayName || a.athlete?.shortName || '', pos: a.athlete?.position?.abbreviation || '', stat: o };
  });
}

export function parseTeamPlayers(teamBlock) {
  const players = {};
  const get = r => (players[r.id] ||= { id: r.id, name: r.name, pos: r.pos });
  for (const cat of teamBlock.statistics || []) {
    for (const r of rows(cat)) {
      if (!r.id) continue;
      const p = get(r), s = r.stat;
      if (r.pos && !p.pos) p.pos = r.pos;
      switch (cat.name) {
        case 'passing': { const [c, a] = pair(s['C/ATT']); const [sk, skyd] = pair(s.SACKS);
          Object.assign(p, { pass_cmp: c, pass_att: a, pass_yds: num(s.YDS), pass_td: num(s.TD), pass_int: num(s.INT), sacked: sk, sacked_yds: skyd }); break; }
        case 'rushing': Object.assign(p, { rush_att: num(s.CAR), rush_yds: num(s.YDS), rush_td: num(s.TD), rush_long: num(s.LONG) }); break;
        case 'receiving': Object.assign(p, { rec: num(s.REC), rec_yds: num(s.YDS), rec_td: num(s.TD), rec_long: num(s.LONG), targets: num(s.TGTS) }); break;
        case 'fumbles': Object.assign(p, { fum: num(s.FUM), fum_lost: num(s.LOST), fum_rec: num(s.REC) }); break;
        case 'defensive': Object.assign(p, { tackles: num(s.TOT), solo: num(s.SOLO), sacks: num(s.SACKS), tfl: num(s.TFL), pd: num(s.PD), def_td: num(s.TD) }); break;
        case 'interceptions': Object.assign(p, { int: num(s.INT), int_td: num(s.TD) }); break;
        case 'kickReturns': Object.assign(p, { kr: num(s.NO), kr_yds: num(s.YDS), kr_td: num(s.TD) }); break;
        case 'puntReturns': Object.assign(p, { pr: num(s.NO), pr_yds: num(s.YDS), pr_td: num(s.TD) }); break;
        case 'kicking': { const [fm, fa] = pair(s.FG); const [xm, xa] = pair(s.XP);
          Object.assign(p, { fg_made: fm, fg_att: fa, fg_long: num(s.LONG), xp_made: xm, xp_att: xa }); break; }
        default: break;
      }
    }
  }
  return Object.values(players);
}

const teamStat = (stats, name) => (stats || []).find(s => s.name === name);

export function parseSummary(sum) {
  const box = sum.boxscore || {};
  const comp = sum.header?.competitions?.[0];
  const teams = (box.teams || []).map(t => {
    const st = t.statistics || [];
    const [third, thirdAtt] = pair(teamStat(st, 'thirdDownEff')?.displayValue);
    const [pen, penYds] = pair(teamStat(st, 'totalPenaltiesYards')?.displayValue);
    const [comp_, att, ] = pair(teamStat(st, 'completionAttempts')?.displayValue);
    return {
      id: String(t.team?.id), abbr: t.team?.abbreviation, home: t.homeAway === 'home',
      first_downs: num(teamStat(st, 'firstDowns')?.value), third_made: third, third_att: thirdAtt,
      total_yds: num(teamStat(st, 'totalYards')?.value), pass_yds: num(teamStat(st, 'netPassingYards')?.value),
      rush_yds: num(teamStat(st, 'rushingYards')?.value), rush_att: num(teamStat(st, 'rushingAttempts')?.value),
      plays: num(teamStat(st, 'totalOffensivePlays')?.value), turnovers: num(teamStat(st, 'turnovers')?.value),
      penalties: pen, penalty_yds: penYds, possession: teamStat(st, 'possessionTime')?.displayValue || '',
      completions: comp_, attempts: att,
    };
  });
  const scores = {};
  for (const c of comp?.competitors || []) scores[String(c.team?.id ?? c.id)] = num(c.score);
  for (const t of teams) t.points = scores[t.id] ?? 0;
  const players = (box.players || []).map(tb => ({ team: String(tb.team?.id), abbr: tb.team?.abbreviation, players: parseTeamPlayers(tb) }));
  // Defensive line for each team = what that defense did + what the opponent gained. Needs both sides.
  const defense = teams.map(t => {
    const opp = teams.find(o => o.id !== t.id) || {};
    const mine = (players.find(p => p.team === t.id)?.players) || [];
    const theirs = (players.find(p => p.team === opp.id)?.players) || [];
    const sum = (arr, k) => arr.reduce((a, p) => a + (p[k] || 0), 0);
    return {
      team: t.id, abbr: t.abbr, opp: opp.id, pa: opp.points ?? 0, ya: opp.total_yds ?? 0,
      sacks: sum(mine, 'sacks'), ints: sum(mine, 'int'), fr: sum(theirs, 'fum_lost'),
      def_td: sum(mine, 'def_td') + sum(mine, 'int_td'), opp_pass_yds: opp.pass_yds ?? 0, opp_rush_yds: opp.rush_yds ?? 0,
    };
  });
  const pc = (sum.pickcenter || [])[0] || {};
  const injuries = [];
  for (const tb of sum.injuries || []) for (const i of tb.injuries || [])
    injuries.push({ team: String(tb.team?.id ?? ''), id: String(i.athlete?.id ?? ''), name: i.athlete?.displayName, status: i.status, detail: i.details?.type || i.type?.description || '' });
  return {
    id: String(sum.header?.id ?? comp?.id ?? ''), date: comp?.date, teams, defense, players,
    line: { provider: pc.provider?.name, details: pc.details, spread: pc.spread, over_under: pc.overUnder,
      favorite: [pc.homeTeamOdds, pc.awayTeamOdds].find(o => o?.favorite) ? ([pc.homeTeamOdds, pc.awayTeamOdds].find(o => o?.favorite)).teamId : null },
    weather: sum.gameInfo?.weather ? { t: sum.gameInfo.weather.temperature ?? null, g: sum.gameInfo.weather.gust ?? null, p: sum.gameInfo.weather.precipitation ?? null, c: sum.gameInfo.weather.conditionId ?? null } : null, venue: sum.gameInfo?.venue?.fullName,
    injuries,
  };
}

// id -> position from team rosters (the box score does not carry positions)
async function positionMap(teamIds) {
  const map = {};
  for (const id of teamIds) {
    try {
      const r = await getJson(`${BASE}/teams/${id}/roster`);
      for (const g of r.athletes || []) for (const a of g.items || []) map[String(a.id)] = a.position?.abbreviation || '';
    } catch (e) { console.warn(`roster ${id}: ${e.message}`); }
  }
  return map;
}


// id -> position for every player the league has ever rostered (rosters from ESPN only cover today's players, which is not enough for past seasons)
function fantasyPositions() {
  const map = {};
  try {
    const sb = {}; vm.createContext(sb);
    for (const f of ['data.js', 'history_lineups.js']) if (existsSync(f)) vm.runInContext(readFileSync(f, 'utf8') + '\n;', sb, { filename: f });
    const add = ps => { for (const y of Object.values(ps || {})) for (const w of Object.values(y)) for (const t of Object.values(w)) for (const p of t) { const id = p.i ?? p.id; if (id != null && id > 0 && p.pos) map[String(id)] = p.pos; } };
    add(vm.runInContext("typeof PLAYER_SCORES==='undefined'?{}:PLAYER_SCORES", sb)); add(vm.runInContext("typeof HISTORY_LINEUPS==='undefined'?{}:HISTORY_LINEUPS", sb));
  } catch (e) { console.warn('fantasy positions: ' + e.message); }
  return map;
}

// Next week's slate (opponent, spread, total, weather) and the league-wide injury report, for the projections.
async function writeNext(year, sb) {
  let week = sb.week?.number, events = sb.events || [];
  if (events.length && events.every(e => e.status?.type?.completed)) {
    const nx = await getJson(`${BASE}/scoreboard?dates=${year}&seasontype=2&week=${week + 1}`);
    if ((nx.events || []).length) { week += 1; events = nx.events; }
  }
  const g = {};
  for (const e of events) {
    if (e.status?.type?.completed) continue;
    const c = e.competitions?.[0]; if (!c) continue;
    const o = c.odds?.[0] || {};
    const home = c.competitors.find(x => x.homeAway === 'home'), away = c.competitors.find(x => x.homeAway === 'away');
    let sp = Number.isFinite(+o.spread) ? -(+o.spread) : null;            // spread is the home line (negative = home favored); sp is the home team's edge
    if (sp == null && o.details) { const m = /([A-Z]{2,4})\s+(-?[\d.]+)/.exec(o.details); if (m && +m[2] < 0) sp = m[1] === home.team.abbreviation ? -(+m[2]) : +m[2]; }
    const wx = e.weather ? { t: e.weather.temperature ?? null, d: e.weather.displayValue || '' } : null;
    const hab = home.team.abbreviation;
    const hid = String(home.team.id), aid = String(away.team.id);
    g[hid] = { opp: aid, home: true, hab, sp, ou: o.overUnder ?? null, wx };
    g[aid] = { opp: hid, home: false, hab, sp: sp == null ? null : -sp, ou: o.overUnder ?? null, wx };
  }
  const inj = {};
  try {
    const r = await getJson(`${BASE}/injuries`);
    for (const t of r.injuries || []) for (const i of t.injuries || []) {
      const id = String(i.athlete?.id ?? (/\/id\/(\d+)/.exec(i.athlete?.links?.[0]?.href || '') || [])[1] ?? '');
      if (!id || !['Out', 'Doubtful', 'Questionable'].includes(i.status)) continue;
      inj[id] = { s: i.status, t: String(t.id) };
    }
  } catch (e) { console.warn('injuries: ' + e.message); }
  mkdirSync(`data/nfl/${year}`, { recursive: true });
  const file = `data/nfl/${year}/next.json`, body = { week, g, inj };
  if (existsSync(file) && JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).data) === JSON.stringify(body)) return;
  writeFileSync(file, JSON.stringify({ scraped: new Date().toISOString(), data: body }));
  console.log(`wrote ${file}: week ${week}, ${Object.keys(g).length / 2} games, ${Object.keys(inj).length} injury entries`);
}

let POS_CACHE = null;
async function scrapeWeek(year, week, sb, skipDone) {
  if (skipDone) { const f = `data/nfl/${year}/w${String(week).padStart(2, '0')}.json`; if (existsSync(f)) { try { const o = JSON.parse(readFileSync(f, 'utf8')); if (o.final && o.final === o.games) return; } catch {} } }
  sb = sb || await getJson(`${BASE}/scoreboard?dates=${year}&seasontype=2&week=${week}`);
  const events = sb.events || [];
  const done = events.filter(e => e.status?.type?.completed || e.status?.type?.name === 'STATUS_FINAL');
  console.log(`${year} week ${week}: ${done.length} of ${events.length} games final`);
  if (!done.length) return;
  const games = [];
  for (const e of done) {
    const sum = await getJson(`${BASE}/summary?event=${e.id}`);
    const g = parseSummary(sum);
    g.id = String(e.id); g.date = e.date;
    // the scoreboard knows the weather even when the summary does not
    if (!g.weather && e.weather) g.weather = { t: e.weather.temperature ?? null, d: e.weather.displayValue || '' };
    if (!g.line.over_under) { const o = e.competitions?.[0]?.odds?.[0]; if (o) g.line = { provider: o.provider?.name, details: o.details, spread: o.spread, over_under: o.overUnder, favorite: null }; }
    games.push(g);
  }
  POS_CACHE ||= { ...(await positionMap(Array.from({ length: 34 }, (_, i) => i + 1).filter(i => ![31, 32].includes(i)))), ...fantasyPositions() };
  let filled = 0, missing = 0;
  for (const g of games) for (const tb of g.players) for (const p of tb.players) {
    if (!p.pos && POS_CACHE[p.id]) { p.pos = POS_CACHE[p.id]; filled++; }
    if (!p.pos) missing++;
  }
  console.log(`positions filled from rosters: ${filled}; still missing: ${missing}`);
  const dir = `data/nfl/${year}`;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/w${String(week).padStart(2, '0')}.json`;
  const out = { year, week, scraped: new Date().toISOString(), final: done.length, games: events.length, data: games };
  // Skip the write when nothing but the timestamp changed, so the workflow does not commit noise.
  if (existsSync(file)) { const old = JSON.parse(readFileSync(file, 'utf8')); if (JSON.stringify(old.data) === JSON.stringify(games)) { console.log('No changes.'); return; } }
  writeFileSync(file, JSON.stringify(out));
  console.log(`wrote ${file} (${games.length} games)`);
}

const now_year = () => { const d = new Date(); return d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; };
async function main() {
  const args = process.argv.slice(2);
  const fx = args.indexOf('--fixture');
  if (fx >= 0) { console.log(JSON.stringify(parseSummary(JSON.parse(readFileSync(args[fx + 1], 'utf8'))), null, 1)); return; }
  const backfill = args.includes('--backfill'), nums = args.filter(a => /^\d+$/.test(a)).map(Number);
  let year = nums[0], week = nums[1];
  let sb0 = null;
  const curYear = now_year();
  if (year && year < curYear) { for (let w = 1; w <= 18; w++) { try { await scrapeWeek(year, w, null, true); } catch (e) { console.warn(`${year} week ${w}: ${e.message}`); } } return; }
  if (!year || !week) {
    sb0 = await getJson(`${BASE}/scoreboard`);
    year = sb0.season?.year; week = sb0.week?.number;
    if (sb0.season?.type !== 2) { console.log(`Season type ${sb0.season?.type}, not the regular season; nothing to do.`); return; }
  }
  const sb = sb0 && sb0.week?.number === week ? sb0 : await getJson(`${BASE}/scoreboard?dates=${year}&seasontype=2&week=${week}`);
  try { await writeNext(year, sb); } catch (e) { console.warn('next week: ' + e.message); }
  // --backfill: every earlier week of the season too, so the model has history to be tested on right away
  if (backfill) for (let w = 1; w < week; w++) await scrapeWeek(year, w);
  await scrapeWeek(year, week, sb);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
