// Game-time weather for every NFL game, from Open-Meteo (free, no key): past games from the archive, upcoming games from the forecast.
// Writes data/weather/<year>.json = {fetched, games:{ "<week>:<HOME>": {d, t, w, g, p, s} | {d, dome:1} }}
//   t = temperature (F), w = sustained wind (mph), g = peak gust (mph), p = rain over the game window (mm), s = snowfall (cm); f:1 marks a forecast.
// Games are the box-score files (data/nfl/<year>/wNN.json) plus the rest of the schedule (sched.json). The window is kickoff to three hours later.
// usage: node tools/weather_scrape.mjs [year ...]
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';

export const STADIUMS = {   // [latitude, longitude, dome (roof assumed closed)]
  ARI: [33.5276, -112.2626, 1], ATL: [33.7554, -84.4010, 1], BAL: [39.2780, -76.6227, 0], BUF: [42.7738, -78.7870, 0],
  CAR: [35.2258, -80.8528, 0], CHI: [41.8623, -87.6167, 0], CIN: [39.0955, -84.5161, 0], CLE: [41.5061, -81.6995, 0],
  DAL: [32.7473, -97.0945, 1], DEN: [39.7439, -105.0201, 0], DET: [42.3400, -83.0456, 1], GB: [44.5013, -88.0622, 0],
  HOU: [29.6847, -95.4107, 1], IND: [39.7601, -86.1639, 1], JAX: [30.3239, -81.6373, 0], KC: [39.0489, -94.4839, 0],
  LV: [36.0909, -115.1833, 1], LAC: [33.9535, -118.3392, 1], LAR: [33.9535, -118.3392, 1], MIA: [25.9580, -80.2389, 0],
  MIN: [44.9738, -93.2575, 1], NE: [42.0909, -71.2643, 0], NO: [29.9511, -90.0812, 1], NYG: [40.8135, -74.0745, 0],
  NYJ: [40.8135, -74.0745, 0], PHI: [39.9008, -75.1675, 0], PIT: [40.4468, -80.0158, 0], SF: [37.4032, -121.9698, 0],
  SEA: [47.5952, -122.3316, 0], TB: [27.9759, -82.5033, 0], TEN: [36.1665, -86.7713, 0], WSH: [38.9076, -76.8645, 0]
};
const ALIAS = { WAS: 'WSH', LA: 'LAR', JAC: 'JAX' };
const day = iso => iso.slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

async function getJson(url, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { last = e; await new Promise(res => setTimeout(res, 2000 * (i + 1))); }
  }
  throw new Error(`${url}: ${last.message}`);
}
// hourly rows {time -> values} for one stadium and date range
async function hourly(lat, lon, from, to, archive) {
  const base = archive ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
  const u = `${base}?latitude=${lat}&longitude=${lon}&start_date=${from}&end_date=${to}&hourly=temperature_2m,precipitation,snowfall,wind_speed_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC`;
  const j = await getJson(u), h = j.hourly || {}, out = {};
  (h.time || []).forEach((t, i) => { out[t.slice(0, 13)] = { t: h.temperature_2m[i], p: h.precipitation[i], s: h.snowfall[i], w: h.wind_speed_10m[i], g: h.wind_gusts_10m[i] }; });
  return out;
}
// kickoff-to-+3h summary from the hourly rows; null when the hours are missing
export function windowStats(rows, kickoffIso) {
  const k = Date.parse(kickoffIso.length === 16 ? kickoffIso + ':00Z' : kickoffIso), got = [];
  for (let i = 0; i < 4; i++) { const r = rows[new Date(k + i * 36e5).toISOString().slice(0, 13)]; if (r && r.t != null) got.push(r); }
  if (!got.length) return null;
  const mean = key => got.reduce((a, r) => a + (r[key] || 0), 0) / got.length, sum = key => got.reduce((a, r) => a + (r[key] || 0), 0);
  const r1 = n => Math.round(n * 10) / 10;
  return { t: Math.round(mean('t')), w: r1(mean('w')), g: Math.round(Math.max(...got.map(r => r.g || 0))), p: r1(sum('p')), s: r1(sum('s')) };
}

// games of one season: past ones from the box-score files, upcoming ones from the schedule
export function seasonGames(year, dir = 'data/nfl') {
  const out = {}, d = `${dir}/${year}`; if (!existsSync(d)) return out;
  for (const f of readdirSync(d).filter(f => /^w\d+\.json$/.test(f))) {
    const wk = JSON.parse(readFileSync(`${d}/${f}`, 'utf8'));
    for (const g of wk.data || []) { const home = g.teams.find(t => t.home); if (!home || !g.date) continue; out[`${wk.week}:${ALIAS[home.abbr] || home.abbr}`] = g.date; }
  }
  const sf = `${d}/sched.json`;
  if (existsSync(sf)) { const s = JSON.parse(readFileSync(sf, 'utf8')).data;
    for (const [w, teams] of Object.entries(s.weeks || {})) for (const [id, x] of Object.entries(teams)) if (x.h === 1 && x.d) { const ab = ALIAS[s.abbr[id]] || s.abbr[id]; out[`${w}:${ab}`] ||= x.d; } }
  return out;
}

async function run(year) {
  const games = seasonGames(year); if (!Object.keys(games).length) { console.log(`${year}: no games`); return; }
  mkdirSync('data/weather', { recursive: true });
  const file = `data/weather/${year}.json`, old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).games : {};
  const today = new Date().toISOString().slice(0, 10), settled = day(new Date(Date.now() - 6 * 864e5).toISOString());
  const res = {}, byTeam = {};
  for (const [key, date] of Object.entries(games)) {
    const ab = key.split(':')[1], st = STADIUMS[ab];
    if (!st) continue;
    if (st[2]) { res[key] = { d: date, dome: 1 }; continue; }
    if (old[key] && !old[key].f && day(date) < settled) { res[key] = old[key]; continue; }   // a finished game's weather does not change
    (byTeam[ab] ||= []).push([key, date]);
  }
  let fetched = 0, failed = 0;
  for (const [ab, list] of Object.entries(byTeam)) {
    const [lat, lon] = STADIUMS[ab];
    const past = list.filter(([, d]) => day(d) < settled), recent = list.filter(([, d]) => day(d) >= settled);
    try {
      if (past.length) { const ds = past.map(([, d]) => day(d)).sort(); const rows = await hourly(lat, lon, addDays(ds[0], -1), addDays(ds[ds.length - 1], 1), true);
        for (const [key, date] of past) { const w = windowStats(rows, date); if (w) { res[key] = { d: date, ...w }; fetched++; } } }
      if (recent.length) { const ds = recent.map(([, d]) => day(d)).sort(); const lo = ds[0] < addDays(today, -80) ? addDays(today, -80) : addDays(ds[0], -1), hi = ds[ds.length - 1] > addDays(today, 15) ? addDays(today, 15) : addDays(ds[ds.length - 1], 1);
        if (lo <= hi) { const rows = await hourly(lat, lon, lo, hi, false);
          for (const [key, date] of recent) { const w = windowStats(rows, date); if (w) { res[key] = { d: date, ...w, f: day(date) >= today ? 1 : 0 }; fetched++; } } } }
    } catch (e) { failed++; console.warn(`${ab}: ${e.message}`); for (const [key] of list) if (old[key] && !res[key]) res[key] = old[key]; }
    await new Promise(r => setTimeout(r, 400));
  }
  if (!Object.keys(res).length) { console.error(`${year}: no weather returned`); process.exitCode = 1; return; }
  const body = JSON.stringify(res);
  if (JSON.stringify(old) === body) { console.log(`${year}: weather unchanged`); return; }
  writeFileSync(file, JSON.stringify({ fetched: new Date().toISOString(), games: res }));
  console.log(`${year}: ${Object.keys(res).length} games (${fetched} fetched, ${failed} stadium requests failed)`);
}

if (process.argv[1] && process.argv[1].endsWith('weather_scrape.mjs')) {
  const years = process.argv.slice(2).map(Number).filter(Boolean);
  const all = existsSync('data/nfl') ? readdirSync('data/nfl').filter(d => /^\d{4}$/.test(d)).map(Number).sort() : [];
  for (const y of years.length ? years : [all[all.length - 1]]) await run(y);
}
