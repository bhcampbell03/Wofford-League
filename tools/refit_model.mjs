// Weekly refit of the projection model. Runs the site's own engine on every week with box-score data and
// nudges each tunable weight to the value that gives the lowest average miss per starter, then switches an
// input on or off only when the evidence is clear (more than 0.02 points either way). Writes model_params.js.
//   node tools/refit_model.mjs [year]
// Guards: nothing changes until 300 starter-weeks exist; a weight moves only when it gains at least 0.004
// points; recentWeight (the 60/40 split you asked for) is never touched; grids are small, so a handful of weeks cannot swing it far.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { loadEngine } from './engine_node.mjs';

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
const out = { fit: today, through: run('nflm().through'), n: fin.n, miss: +fin.miss.toFixed(4), params, off: [...off], log: log.slice(-12) };
writeFileSync('model_params.js', "// Written by tools/refit_model.mjs every week: the model's tuned weights and which inputs are on.\nconst MODEL_PARAMS = " + JSON.stringify(out) + ';\n');
console.log('wrote model_params.js');
