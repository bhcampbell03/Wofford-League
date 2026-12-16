// Data check. Loads data.js and every generated *_extra / espn_* / odds_history file the way the
// browser does and fails (exit 1) on anything that would put wrong numbers or a blank page on the site.
// Run:  node tools/validate_data.mjs          (from the repo root)
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const errors = [], warns = [];
const err = m => errors.push(m), warn = m => warns.push(m);

// ---- every script is evaluated in one shared sandbox, in the same order index.html loads them ----
const FILES = ['data.js', 'drafts_extra.js', 'transactions_extra.js', 'espn_extras.js', 'espn_league.js', 'odds_history.js', 'adp_fantasypros.js', 'history_lineups.js', 'player_ids.js', 'trades_inferred.js', 'activity_trades.js', 'model_params.js', 'nfl_model.js', 'nfl_hist.js', 'live_log.js', 'espn_proj.js', 'odds_log.js', 'live.js'];
const sandbox = {}; vm.createContext(sandbox);
for (const f of FILES) {
  if (!existsSync(f)) { if (f === 'data.js') err('data.js is missing'); continue; }
  try { vm.runInContext(readFileSync(f, 'utf8') + '\n;', sandbox, { filename: f }); }
  catch (e) { err(`${f} does not parse: ${e.message}`); }
}
// const declarations live in the context's lexical scope, so read them back through the context.
const get = name => { try { return vm.runInContext(`typeof ${name}==='undefined'?undefined:${name}`, sandbox); } catch { return undefined; } };
const MATCHUPS = get('MATCHUPS'), FULL = get('FULL_SCHEDULE'), PS = get('PLAYER_SCORES'), IDS = get('TEAM_IDS');
if (!MATCHUPS) err('MATCHUPS is not defined in data.js');

// history_lineups.js: every week needs 12 teams with a non-empty roster, and the pulled starters must reconcile with data.js scores.
{ const HL = get('HISTORY_LINEUPS') || {};
  for (const [yr, wks] of Object.entries(HL)) for (const [w, teams] of Object.entries(wks)) {
    const names = Object.keys(teams);
    if (names.length !== 12) err(`history_lineups ${yr} week ${w}: ${names.length} teams (expected 12)`);
    names.forEach(t => { if (!teams[t].length) err(`history_lineups ${yr} week ${w}: empty roster for ${t}`); });
    const mu = ((MATCHUPS || {})[yr] || []).find(m => String(m.w) === String(w));
    if (!mu) warn(`history_lineups ${yr} week ${w} has no matching week in MATCHUPS`);
    else names.forEach(t => { if (!mu.g.some(g => g[0] === t || g[2] === t)) err(`history_lineups ${yr} week ${w}: team "${t}" is not in that week's matchups`); });
  } }
// activity_trades.js: every trade needs two different teams and players on both sides, and no unresolved player ids.
{ const AT = get('ACTIVITY_TRADES') || {};
  for (const [yr, list] of Object.entries(AT)) list.forEach(t => {
    if (!t.teamA || !t.teamB || t.teamA === t.teamB) err(`activity_trades ${yr}: trade ${t.id} has bad teams`);
    if (!(t.sentA || []).length || !(t.sentB || []).length) warn(`activity_trades ${yr}: trade ${t.id} (${t.date}) has an empty side`);
    [...(t.sentA || []), ...(t.sentB || [])].forEach(n => { if (/^Player #/.test(n)) warn(`activity_trades ${yr}: trade ${t.id} has an unnamed player (${n})`); });
  }); }
const finite = n => typeof n === 'number' && Number.isFinite(n);
const TEAMS = 12;

for (const [yr, weeks] of Object.entries(MATCHUPS || {})) {
  if (!Array.isArray(weeks)) { err(`MATCHUPS[${yr}] is not a list`); continue; }
  const seenWeeks = new Set();
  weeks.forEach(wk => {
    if (seenWeeks.has(wk.w)) err(`${yr} week ${wk.w} appears twice in MATCHUPS`); seenWeeks.add(wk.w);
    const names = [];
    (wk.g || []).forEach((g, i) => {
      if (!Array.isArray(g) || g.length < 4) return err(`${yr} week ${wk.w} game ${i} is malformed`);
      const [a, sa, b, sb] = g;
      if (!finite(sa) || !finite(sb)) err(`${yr} week ${wk.w}: ${a} vs ${b} has a missing or non-numeric score (${sa}, ${sb})`);
      else if (sa < 0 || sb < 0 || sa > 400 || sb > 400) err(`${yr} week ${wk.w}: ${a} ${sa} vs ${b} ${sb} is outside any plausible score`);
      if (a === b) err(`${yr} week ${wk.w}: ${a} plays itself`);
      names.push(a, b);
    });
    if (new Set(names).size !== names.length) err(`${yr} week ${wk.w}: a team appears in two games`);
    if (!wk.playoff && (wk.g || []).length !== TEAMS / 2) err(`${yr} week ${wk.w}: ${(wk.g || []).length} games, expected ${TEAMS / 2}`);
    if (wk.playoff && (wk.g || []).length > TEAMS / 2) err(`${yr} playoff week ${wk.w}: ${(wk.g || []).length} games`);
    // team names must be known ESPN names for that season when the id map exists
    const idMap = IDS && IDS[yr];
    if (idMap) { const known = new Set(Object.values(idMap)); names.forEach(n => { if (!known.has(n)) warn(`${yr} week ${wk.w}: "${n}" is not in TEAM_IDS[${yr}] (renamed team?)`); }); }
    // box scores, when present, must cover the same teams
    const box = PS && PS[yr] && PS[yr][wk.w];
    if (box) {
      const boxTeams = Object.keys(box);
      if (boxTeams.length !== (wk.playoff ? new Set(names).size : TEAMS) && !wk.playoff) err(`${yr} week ${wk.w}: box scores for ${boxTeams.length} teams, expected ${TEAMS}`);
      names.forEach(n => { if (!box[n]) err(`${yr} week ${wk.w}: no box score for ${n}`); });
      boxTeams.forEach(t => (box[t] || []).forEach(p => { if (p.pts != null && !finite(p.pts)) err(`${yr} week ${wk.w} ${t}: ${p.name} has non-numeric points`); }));
    }
  });
  const ws = [...seenWeeks].sort((a, b) => a - b);
  for (let i = 1; i < ws.length; i++) if (ws[i] !== ws[i - 1] + 1) err(`${yr}: weeks jump from ${ws[i - 1]} to ${ws[i]}`);
}
for (const [yr, weeks] of Object.entries(FULL || {})) {
  const ws = (weeks || []).map(w => w.w).sort((a, b) => a - b);
  for (let i = 1; i < ws.length; i++) if (ws[i] !== ws[i - 1] + 1) err(`FULL_SCHEDULE[${yr}] jumps from week ${ws[i - 1]} to ${ws[i]}`);
}

// ---- generated files: shape only, they are written by scripts ----
const DR = get('DRAFTS_EXTRA'), TX = get('TRANSACTIONS_EXTRA'), EX = get('ESPN_EXTRAS'), LG = get('ESPN_LEAGUE'), OH = get('ODDS_HISTORY');
if (existsSync('drafts_extra.js') && (!DR || typeof DR !== 'object')) err('drafts_extra.js does not define DRAFTS_EXTRA');
if (existsSync('transactions_extra.js') && (!TX || typeof TX !== 'object')) err('transactions_extra.js does not define TRANSACTIONS_EXTRA');
for (const [yr, d] of Object.entries(DR || {})) (d.picks || []).forEach((p, i) => { if (!p.team || !p.player) err(`DRAFTS_EXTRA[${yr}] pick ${i} has no team or player`); });
for (const [yr, t] of Object.entries(TX || {})) {
  (t.moves || []).forEach((m, i) => { if (!m.team || m.date === '1970-01-01') warn(`TRANSACTIONS_EXTRA[${yr}] move ${i} has no team or date`); });
  (t.trades || []).forEach((m, i) => { if (!m.teamA || !m.teamB) err(`TRANSACTIONS_EXTRA[${yr}] trade ${i} is missing a team`); });
}
if (existsSync('espn_extras.js') && (!EX || !EX.fa || !EX.pre)) err('espn_extras.js does not define ESPN_EXTRAS with fa and pre');
if (existsSync('espn_league.js') && (!LG || typeof LG !== 'object')) err('espn_league.js does not define ESPN_LEAGUE');
if (existsSync('odds_history.js') && (!OH || typeof OH !== 'object')) err('odds_history.js does not define ODDS_HISTORY');
for (const [yr, y] of Object.entries(LG || {})) {
  const n = Object.keys(y.teams || {}).length;
  if (n && n !== TEAMS) err(`ESPN_LEAGUE[${yr}] lists ${n} teams, expected ${TEAMS}`);
}

// ---- plausibility checks added after the ADP and box-score audit ----
// 1. An ADP column where most players share one value is ESPN's placeholder, not a draft position.
{ const share = rows => { const v = rows.map(r => r.adp).filter(x => x != null); if (v.length < 8) return 0; const c = {}; v.forEach(x => { c[x] = (c[x] || 0) + 1; }); return Math.max(...Object.values(c)) / v.length; };
  for (const [yr, pre] of Object.entries((EX && EX.pre) || {})) if (share(pre.players || []) > 0.5) err(`ESPN_EXTRAS.pre[${yr}]: most players share one ADP value (ESPN's placeholder). Run tools/espn_extras.mjs again or clear the adp values.`);
  for (const [yr, ws] of Object.entries((EX && EX.fa) || {})) for (const [w, o] of Object.entries(ws)) if (share(o.players || []) > 0.5) err(`ESPN_EXTRAS.fa[${yr}][${w}]: most players share one ADP value.`); }
// 2. Box scores should add up to the recorded team score. The site leaves a season out when under 70% of team-weeks do.
if (PS && MATCHUPS) for (const [yr, weeks] of Object.entries(PS)) { let ok = 0, n = 0;
  for (const [w, teams] of Object.entries(weeks)) { const mu = (MATCHUPS[yr] || []).find(m => String(m.w) === String(w)); if (!mu) continue;
    for (const [team, arr] of Object.entries(teams)) { let sc = null; mu.g.forEach(g => { if (g[0] === team) sc = g[1]; if (g[2] === team) sc = g[3]; }); if (!(sc > 0)) continue; n++;
      if (Math.abs(arr.filter(x => !x.bench).reduce((a, x) => a + (x.pts || 0), 0) - sc) <= 2) ok++; } }
  if (n >= 20 && ok / n < 0.7 && !(get('HISTORY_LINEUPS') || {})[yr]) warn(`PLAYER_SCORES[${yr}]: starters match the recorded score in only ${Math.round(100 * ok / n)}% of team-weeks, so the site leaves this season out of box-score views.`); }
// 3. FantasyPros ADP file: every year has a believable spread.
if (typeof get === 'function') { const A = get('ADP_FP'); if (A) for (const [yr, rows] of Object.entries(A)) { const v = rows.map(r => r[3]); if (rows.length < 100 || Math.min(...v) < 1 || new Set(v).size < 50) err(`ADP_FP[${yr}] looks wrong (${rows.length} rows, ${new Set(v).size} distinct values)`); } }

warns.slice(0, 20).forEach(w => console.log('warning: ' + w));
if (warns.length > 20) console.log(`... and ${warns.length - 20} more warnings`);
if (errors.length) {
  console.error(`\n${errors.length} data problem(s):`);
  errors.slice(0, 40).forEach(e => console.error('  - ' + e));
  if (errors.length > 40) console.error(`  ... and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(`Data check passed (${Object.keys(MATCHUPS || {}).length} seasons, ${warns.length} warnings).`);
