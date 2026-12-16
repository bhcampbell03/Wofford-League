// Pulls the week now being played from ESPN and writes live.js: each team's points so far and the
// projected points still to come. The site uses it to update odds between game windows.
// Env: ESPN_LEAGUE_ID, ESPN_S2, ESPN_SWID (repo secrets); SEASON, ESPN_HOST, NOW optional.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const { ESPN_LEAGUE_ID: LEAGUE, ESPN_S2: S2, ESPN_SWID: SWID } = process.env;
if (!LEAGUE || !S2 || !SWID) { console.error('ERROR: ESPN_LEAGUE_ID, ESPN_S2 and ESPN_SWID are required.'); process.exit(1); }
const HOST = process.env.ESPN_HOST || 'https://lm-api-reads.fantasy.espn.com';
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
const SEASON = Number(process.env.SEASON) || (now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);
const GAME_MS = 3.2 * 3600 * 1000;                    // typical NFL game length
const BENCH = [20, 21];
const r2 = n => Math.round(n * 100) / 100;
const POS = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' };

async function get(path) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(HOST + path, { signal: AbortSignal.timeout(25000),
        headers: { Cookie: `espn_s2=${S2}; SWID=${SWID}`, Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (wofford-league-live)' } });
      if (res.status === 401 || res.status === 403) throw new Error(`HTTP ${res.status}: the ESPN cookies have expired. Update the repo secrets.`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
  throw last;
}

const base = `/apis/v3/games/ffl/seasons/${SEASON}/segments/0/leagues/${LEAGUE}`;
const sched = await get(`${base}?view=mMatchupScore&view=mTeam&view=mSettings`);
// Use the site's own spelling for each team (ESPN's differs in case and spacing), matched by team id.
const sandbox = vm.createContext({});
vm.runInContext(readFileSync('data.js', 'utf8') + '\n;this.ids = typeof TEAM_IDS === "undefined" ? {} : TEAM_IDS;', sandbox);
const siteNames = sandbox.ids[SEASON] || {};
const names = {};
(sched.teams || []).forEach(t => { names[t.id] = siteNames[t.id] || (t.name || `${t.location || ''} ${t.nickname || ''}`).replace(/\s+/g, ' ').trim(); });
const games = (sched.schedule || []).filter(g => g.home && g.away);
if (!games.length) { console.error('ERROR: ESPN returned no schedule.'); process.exit(1); }
const homeBonus = Number(sched.settings?.scoringSettings?.playoffHomeTeamBonus) || 0;

const open = games.filter(g => !g.winner || g.winner === 'UNDECIDED').map(g => g.matchupPeriodId);
const week = open.length ? Math.min(...open) : null;
const live = { season: SEASON, asOf: now.toISOString(), week: null, playoff: false, homeBonus: homeBonus > 0, games: [] };

if (week != null) {
  const pro = await get(`/apis/v3/games/ffl/seasons/${SEASON}?view=proTeamSchedules_wl`);
  const kickoff = {};                                 // pro team id -> kickoff time this week (byes absent)
  (pro.settings?.proTeams || []).forEach(t => { const g = t.proGamesByScoringPeriod?.[week]?.[0]; if (g) kickoff[t.id] = g.date; });
  const times = Object.values(kickoff);
  if (times.length && Math.min(...times) <= now.getTime()) {       // at least one game has started
    const data = await get(`${base}?scoringPeriodId=${week}&view=mRoster&view=mTeam`);
    const side = {};
    (data.teams || []).forEach(t => {
      let pts = 0, rem = 0, left = 0; const pl = [];
      (t.roster?.entries || []).forEach(e => {
        const p = e.playerPoolEntry?.player;
        if (!p || BENCH.includes(e.lineupSlotId)) return;
        const stat = src => (p.stats || []).find(x => x.scoringPeriodId === week && x.statSourceId === src)?.appliedTotal || 0;
        pts += stat(0);
        const k = kickoff[p.proTeamId];
        const frac = k == null ? 0 : Math.max(0, Math.min(1, 1 - (now.getTime() - k) / GAME_MS));
        // one row per starter: points so far, ESPN's projection for the whole game, and the share of the game still to play
        pl.push({ n: p.fullName, i: p.id, pos: POS[p.defaultPositionId] || '', pts: r2(stat(0)), proj: r2(Math.max(0, stat(1))), f: r2(frac) });
        if (k == null) return;
        if (frac > 0) { left++; rem += Math.max(0, stat(1)) * frac; }
      });
      side[t.id] = { pts: r2(pts), rem: r2(rem), left, pl };
    });
    const these = games.filter(g => g.matchupPeriodId === week);
    live.week = week;
    live.playoff = these.some(g => g.playoffTierType && g.playoffTierType !== 'NONE');
    live.games = these.map(g => {
      const h = side[g.home.teamId], a = side[g.away.teamId];
      if (!h || !a) { console.error('ERROR: a team in this week has no roster.'); process.exit(1); }
      const bonus = live.playoff ? homeBonus : 0;
      return { a: names[g.home.teamId], aPts: r2(h.pts + bonus), aRem: h.rem, aLeft: h.left, aPl: h.pl,
               b: names[g.away.teamId], bPts: a.pts, bRem: a.rem, bLeft: a.left, bPl: a.pl };
    });
  }
}
writeFileSync('live.js', '// Written by tools/espn_live.mjs after each game window.\nconst LIVE = ' + JSON.stringify(live) + ';\n');
console.log(live.week ? `Week ${live.week}: ${live.games.length} games as of ${live.asOf}` : `No week in progress as of ${live.asOf}`);

// Keep one line per scrape (scores and projected remainder, no player detail) so the site can chart how a week unfolded
// and grade the live win probabilities afterward. LIVE_LOG[season][week] = [{t, g: [[teamA, ptsA, remA, teamB, ptsB, remB], ...]}]
if (live.week && live.games.length) {
  let log = {};
  if (existsSync('live_log.js')) { try { log = JSON.parse(readFileSync('live_log.js', 'utf8').replace(/^[\s\S]*?const LIVE_LOG\s*=\s*/, '').replace(/;\s*$/, '')); } catch { log = {}; } }
  const wk = ((log[SEASON] ||= {})[live.week] ||= []);
  if (!wk.some(e => e.t === live.asOf)) wk.push({ t: live.asOf, g: live.games.map(g => [g.a, g.aPts, g.aRem, g.b, g.bPts, g.bRem]) });
  writeFileSync('live_log.js', '// Written by tools/espn_live.mjs: one entry per scrape.\nconst LIVE_LOG = ' + JSON.stringify(log) + ';\n');
}
