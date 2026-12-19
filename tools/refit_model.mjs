// Weekly refit of the projection model. Runs the site's own engine on every week with box-score data and
// nudges each tunable weight to the value that gives the lowest average miss per starter, then switches an
// input on or off only when the evidence is clear (more than 0.02 points either way). Writes model_params.js.
//   node tools/refit_model.mjs [year]
// Guards: nothing changes until 300 starter-weeks exist; a weight moves only when it gains at least 0.004
// points; recentWeight (the 60/40 split you asked for) is never touched; grids are small, so a handful of weeks cannot swing it far.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { loadEngine } from './engine_node.mjs';
import { extractRows, fitStack, loso, fitWin, brier } from './fit_model.mjs';

const E = loadEngine('.'), run = E.run;
const year = Number(process.argv[2]) || run('Math.max(...Object.keys(MATCHUPS).map(Number))');
const GRID = {
  shrinkK: [4, 6, 8, 10], usageWeight: [0.1, 0.2, 0.3, 0.4, 0.5],
  tdWeight: [0.3, 0.5, 0.8], totalPower: [0.2, 0.4, 0.6], biasWeight: [0, 0.25, 0.5, 0.75]
};
const clear = () => run('[_projBias,_projTeamCache,_projSd,_projCal,_projEw,_projAbl,_projHist,_projPos].forEach(o=>{for(const k in o)delete o[k]}); _usageFit=null; _tdRate=null;');
const miss = () => { clear(); return run(`projFullMiss(${year})`); };
const set = (k, v) => run(`PROJ_CFG.${k}=${JSON.stringify(v)}`);
const get = k => run(`PROJ_CFG.${k}`);

const start = miss();
if (!start || start.n < 300) { console.log(`Only ${start ? start.n : 0} starter-weeks with box scores; not enough to refit.`); process.exit(0); }
console.log(`Start: miss ${start.miss.toFixed(4)} over ${start.n} starters, weeks ${start.weeks}`);

const old = existsSync('model_params.js') ? (() => { try { return JSON.parse(readFileSync('model_params.js', 'utf8').replace(/^[\s\S]*?const MODEL_PARAMS\s*=\s*/, '').replace(/;\s*$/, '')); } catch { return null; } })() : null;
const log = (old && old.log) || [], today = new Date().toISOString().slice(0, 10), fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
let cur = start.miss;
const changes = [];
for (let pass = 0; pass < 2; pass++) {
  for (const [k, vals] of Object.entries(GRID)) {
    const keep = get(k); let best = keep, bestMiss = cur;
    for (const v of vals) { if (v === keep) continue; set(k, v); const m = miss(); if (m && m.miss < bestMiss - 0.004) { best = v; bestMiss = m.miss; } }
    set(k, best);
    if (best !== keep) { changes.push(`${k} ${keep} to ${best}`); console.log(`${k}: ${keep} -> ${best} (miss ${cur.toFixed(4)} -> ${bestMiss.toFixed(4)})`); cur = bestMiss; }
    else { clear(); }
  }
}
// inputs: on/off with a 0.02-point margin
const abl = (clear(), JSON.parse(run(`JSON.stringify(projAblation(${year}))`)));
const off = new Set(run('PROJ_CFG.off.slice()'));
const flips = [];
for (const r of abl.rows) {
  if (!r.off && r.delta < -0.02) { off.add(r.id); flips.push(`${r.label} switched off (${r.delta.toFixed(3)})`); }
  if (r.off && r.delta > 0.02) { off.delete(r.id); flips.push(`${r.label} switched on (+${r.delta.toFixed(3)})`); }
}
run(`PROJ_CFG.off=${JSON.stringify([...off])}`);
const fin = miss();
console.log(`End: miss ${fin.miss.toFixed(4)}; flips: ${flips.join('; ') || 'none'}`);
if (changes.length || flips.length) log.push({ d: fmtDate(today), c: [...changes, ...flips].join('; '), e: `Starter miss ${start.miss.toFixed(2)} to ${fin.miss.toFixed(2)} (${start.n} starters)` });
const params = {}; Object.keys(GRID).forEach(k => { params[k] = get(k); });

// ---- the fitted stack: one weight per layer and position, checked by holding out a season at a time ----
let stack = null, cv = null;
{
  const rows = extractRows(run), years = [...new Set(rows.map(r => r[0]))];
  const res = loso(rows, [30, 100, 300, 1000, 3000]);
  const best = Object.keys(res).reduce((a, k) => (res[k].stack < res[a].stack ? k : a), Object.keys(res)[0]), lam = +best, r = res[best];
  console.log(`Stack: ${rows.length} player-weeks over ${years.length} seasons; held-out miss ${r.stack.toFixed(4)} vs hand-built chain ${r.chain.toFixed(4)} (lambda ${lam}, ${r.n} starters)`);
  const use = years.length >= 3 && r.n >= 500 && r.stack < r.chain - 0.01;
  console.log(use ? 'Stack beats the chain out of sample: using it.' : 'Stack does not clearly beat the chain: keeping the chain.');
  const final = fitStack(rows, lam);
  // same-team correlation, then honest per-season games (the stack for season Y is fit on the other seasons)
  run(`PROJ_CFG.stack=${JSON.stringify(use ? final : null)}`); clear();
  const rhoRes = JSON.parse(run(`JSON.stringify(Object.keys(PLAYER_SCORES).map(Number).map(y=>projSameTeamRho(y,4)))`));
  const rn = rhoRes.reduce((a, x) => a + x.n, 0), rho = rn ? Math.max(0, Math.min(0.3, rhoRes.reduce((a, x) => a + x.rho * x.n, 0) / rn * (rn / (rn + 150)))) : 0.12;
  console.log(`Same-team correlation ${rho.toFixed(3)} (${rn} pairs)`); run(`PROJ_CFG.rho=${rho}`);
  const games = {};
  for (const y of years) {
    const st = use ? fitStack(rows.filter(x => x[0] !== y), lam) : null;
    run(`PROJ_CFG.stack=${JSON.stringify(st)}`); clear();
    games[y] = JSON.parse(run(`JSON.stringify(projGameFeatures(${y},4))`));
  }
  const all = years.flatMap(y => games[y]), seasons = {}; let R = 0, N = 0, B = 0, M = 0, NR = 0;
  for (const y of years) {
    const test = games[y]; if (!test.length) continue;
    const m = fitWin(all.filter(x => x.y !== y)), b = brier(test, m), miss = test.reduce((a, x) => a + x.miss, 0) / test.length, naive = test.filter(x => (x.ppg > 0) === (x.win === 1)).length;
    seasons[y] = { n: b.n, right: b.right, brier: +b.brier.toFixed(4), miss: +miss.toFixed(2), naive }; R += b.right; N += b.n; B += b.brier * b.n; M += miss * b.n; NR += naive;
  }
  const win = all.length >= 150 ? fitWin(all) : null;
  console.log(`Held-out games: ${R}/${N} (${(100 * R / N).toFixed(1)}%), Brier ${(B / N).toFixed(4)}, naive ${NR}/${N}; win fit ${JSON.stringify(win)}`);
  stack = use ? final : null;
  cv = { lambda: lam, players: { stack: +r.stack.toFixed(3), chain: +r.chain.toFixed(3), n: r.n, used: use }, rho: +rho.toFixed(3), seasons, all: { n: N, right: R, brier: +(B / N).toFixed(4), miss: +(M / N).toFixed(2), naive: NR }, win };
  run(`PROJ_CFG.stack=${JSON.stringify(stack)}; PROJ_CFG.winK=${win ? win.k : null}; PROJ_CFG.winW=${win ? win.w : 0}`);
}
const out = { fit: today, through: run('nflm().through'), n: fin.n, miss: +fin.miss.toFixed(4), params: { ...params, rho: run('PROJ_CFG.rho') }, off: [...off], stack, win: cv.win, cv, log: log.slice(-12) };
// ---- regression gate: a refit may only replace the saved model if it is no worse than the one it replaces ----
// 1) on the same weeks of data, the new settings must not miss more than the settings the refit started from;
// 2) the held-out (one season left out at a time) Brier score must not be worse than the saved one by more than 0.004, when the held-out sets are about the same size.
const gate = { checked: today, ok: true, reasons: [], start: +start.miss.toFixed(4), end: +fin.miss.toFixed(4), brier: cv.all.brier, prevBrier: old && old.cv && old.cv.all ? old.cv.all.brier : null };
if (fin.miss > start.miss + 0.0005) { gate.ok = false; gate.reasons.push(`new settings miss ${fin.miss.toFixed(4)} against ${start.miss.toFixed(4)} for the saved ones on the same weeks`); }
if (gate.prevBrier != null && old.cv.all.n && Math.abs(cv.all.n - old.cv.all.n) / old.cv.all.n <= 0.25 && cv.all.brier > gate.prevBrier + 0.004) { gate.ok = false; gate.reasons.push(`held-out Brier ${cv.all.brier} against ${gate.prevBrier} saved`); }
mkdirSync('data', { recursive: true }); writeFileSync('data/model_gate.json', JSON.stringify(gate, null, 1) + '\n');
if (!gate.ok) { console.log('::warning::Refit rolled back: ' + gate.reasons.join('; ')); console.log('Gate failed, model_params.js left as it was.'); process.exit(0); }
writeFileSync('model_params.js', "// Written by tools/refit_model.mjs every week: the model's tuned weights and which inputs are on.\nconst MODEL_PARAMS = " + JSON.stringify(out) + ';\n');
console.log('wrote model_params.js');
