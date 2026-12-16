// Fitting routines for the projection model (used by refit_model.mjs): a ridge "stack" that weights every layer,
// the same-team correlation, and a logistic win model, all checked by holding out one season at a time.
const LAYERS = ['usage', 'tdreg', 'trend', 'opp', 'oppOffense', 'total', 'weather', 'script', 'teammates'];
const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'D/ST'];
const G0 = 0.7;   // prior weight on ESPN's number

export function extractRows(run) {
  return JSON.parse(run(`(()=>{const out=[]; const years=Object.keys(PLAYER_SCORES).map(Number).sort();
    for(const y of years){ const weeks=Object.keys(PLAYER_SCORES[y]).map(Number).filter(w=>w>=3).sort((a,b)=>a-b);
      for(const w of weeks){ Object.values(PLAYER_SCORES[y][w]).forEach(t=>t.forEach(p=>{
        if(p.slotId===21) return; const skill=['QB','RB','WR','TE'].includes(p.pos); if(skill && p.pts===0) return;
        const r=projectPlayerChain(y,w,p,{stack:true}); if(r.meta.bye) return;
        const c=projectPlayerChain(y,w,p,{noStack:true}).proj;
        out.push([y,w,p.pos,p.bench?1:0,p.pts,r.base,r.layers,r.meta.espn,c]); })); } }
    return JSON.stringify(out)})()`));
}
// rows -> feature vector for one position/espn split; deviations from the prior (every layer at 1.0, ESPN at G0)
function feat(row, layerList, esp) {
  const [, , , , y, base, lay, e] = row; let got = base; const d = layerList.map(k => { const v = lay[k] || 0; got += v; return v; });
  const eDiff = esp ? e - got : 0;
  const prior = got + (esp ? G0 * eDiff : 0);
  return { x: [1, base, ...d, ...(esp ? [eDiff] : [])], r: y - prior, prior };
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-12) continue;
    for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  return M.map((r, i) => Math.abs(r[i]) < 1e-12 ? 0 : r[n] / r[i]);
}
function fitOne(rows, layerList, esp, lambda) {
  const F = rows.map(r => feat(r, layerList, esp)), p = F[0].x.length;
  const A = Array.from({ length: p }, () => Array(p).fill(0)), b = Array(p).fill(0);
  F.forEach(f => { for (let i = 0; i < p; i++) { b[i] += f.x[i] * f.r; for (let j = 0; j < p; j++) A[i][j] += f.x[i] * f.x[j]; } });
  for (let i = 1; i < p; i++) A[i][i] += lambda;
  const dv = solve(A, b), c = {}; layerList.forEach((k, i) => { c[k] = +(1 + dv[2 + i]).toFixed(4); });
  return { b0: +dv[0].toFixed(4), a: +(1 + dv[1]).toFixed(4), c, ...(esp ? { g: +(G0 + dv[2 + layerList.length]).toFixed(4) } : {}) };
}
export function fitStack(rows, lambda) {
  const out = {};
  for (const pos of POS) {
    const mine = rows.filter(r => r[2] === pos), used = LAYERS.filter(k => mine.some(r => r[6][k] != null));
    const es = mine.filter(r => r[7] != null), no = mine.filter(r => r[7] == null);
    out[pos] = {}; if (es.length >= 80) out[pos].esp = fitOne(es, used, true, lambda); if (no.length >= 80) out[pos].no = fitOne(no, used, false, lambda);
    if (!out[pos].no && out[pos].esp) out[pos].no = fitOne(mine, used, false, lambda);
  }
  return out;
}
export function predict(stack, row) {
  const [, , pos, , , base, lay, e] = row, pm = stack[pos], m = pm && (e != null ? pm.esp : pm.no); if (!m) return null;
  let got = base, pred = m.b0 + m.a * base; for (const k of Object.keys(m.c)) { const v = lay[k]; if (v == null) continue; pred += m.c[k] * v; got += v; }
  if (e != null && m.g != null) pred += m.g * (e - got);
  return Math.max(0, pred);
}
// starters only: average absolute miss of the stack and of the hand-built chain on the same rows
export function score(rows, stack) {
  let a = 0, c = 0, n = 0; for (const r of rows) { if (r[3]) continue; const p = predict(stack, r); if (p == null) continue; a += Math.abs(p - r[4]); c += Math.abs(r[8] - r[4]); n++; }
  return { n, stack: n ? a / n : null, chain: n ? c / n : null };
}
export function loso(rows, lambdas) {
  const years = [...new Set(rows.map(r => r[0]))]; const res = {};
  for (const lam of lambdas) { let a = 0, n = 0, c = 0; const per = {};
    for (const y of years) { const st = fitStack(rows.filter(r => r[0] !== y), lam), s = score(rows.filter(r => r[0] === y), st); per[y] = s; if (s.n) { a += s.stack * s.n; c += s.chain * s.n; n += s.n; } }
    res[lam] = { stack: a / n, chain: c / n, n, per }; }
  return res;
}
// logistic win model with no intercept (a game and its mirror are the same game): p = 1/(1+exp(-(k z + w ppg)))
// Both weights are held at zero or above: a negative weight on a projection would be noise, not a finding.
function newton(games, ridge, useK, useW) {
  let k = useK ? 1 : 0, w = 0;
  for (let it = 0; it < 60; it++) {
    let g1 = 0, g2 = 0, h11 = ridge, h12 = 0, h22 = ridge;
    for (const x of games) { const p = 1 / (1 + Math.exp(-(k * x.z + w * x.ppg))), e = x.win - p, v = p * (1 - p);
      g1 += e * x.z; g2 += e * x.ppg; h11 += v * x.z * x.z; h12 += v * x.z * x.ppg; h22 += v * x.ppg * x.ppg; }
    g1 -= ridge * (k - 1); g2 -= ridge * w;
    let dk = 0, dw = 0;
    if (useK && useW) { const det = h11 * h22 - h12 * h12; if (Math.abs(det) < 1e-9) break; dk = (g1 * h22 - g2 * h12) / det; dw = (h11 * g2 - h12 * g1) / det; }
    else if (useK) dk = g1 / h11; else dw = g2 / h22;
    k += dk; w += dw; if (Math.abs(dk) + Math.abs(dw) < 1e-7) break;
  }
  return { k, w };
}
export function fitWin(games, ridge = 1) {
  let m = newton(games, ridge, true, true);
  if (m.k < 0 && m.w < 0) m = { k: 0, w: 0 };
  else if (m.k < 0) m = newton(games, ridge, false, true); else if (m.w < 0) m = newton(games, ridge, true, false);
  if (m.k < 0 || m.w < 0) m = { k: Math.max(0, m.k), w: Math.max(0, m.w) };
  return { k: +m.k.toFixed(4), w: +m.w.toFixed(4) };
}
export function brier(games, m) {
  let b = 0, r = 0; for (const x of games) { const p = 1 / (1 + Math.exp(-(m.k * x.z + m.w * x.ppg))); b += (p - x.win) ** 2; if ((p > 0.5) === (x.win === 1)) r++; }
  return { n: games.length, brier: b / games.length, right: r };
}
