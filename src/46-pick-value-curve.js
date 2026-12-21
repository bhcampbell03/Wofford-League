/* ============ PICK VALUE CURVE: expected points per game by overall draft slot, fitted per position ============ */
// Every scored pick from every finished draft is placed on overall pick number. A least-squares line of points per game on ln(pick) is fitted
// for all picks and for each position (QB, RB, WR, TE), which gives a smooth expected value at any slot. K and D/ST are left out, as in the other
// draft value tables. Ryan Methot's picks are left out like everywhere else.
let _pvCache = null, _pvA = 12, _pvB = 36;
function pickValueData(){
  const key = draftValueYears().join(',');
  if(_pvCache && _pvCache.key===key) return _pvCache;
  const picks = allDraftPicksWithValue().filter(p=>p.teamOwner!=='rm2' && p.pick>0 && p.ppg!=null);
  const fit = rows=>{
    const n = rows.length; if(n<8) return null;
    const x = rows.map(r=>Math.log(r.pick)), y = rows.map(r=>r.ppg), mx = x.reduce((a,b)=>a+b,0)/n, my = y.reduce((a,b)=>a+b,0)/n;
    let sxx = 0, sxy = 0, syy = 0; for(let i=0;i<n;i++){ sxx += (x[i]-mx)**2; sxy += (x[i]-mx)*(y[i]-my); syy += (y[i]-my)**2; }
    const b = sxy/sxx, a = my-b*mx, r2 = syy ? (sxy*sxy)/(sxx*syy) : 0;
    return {a, b, n, r2, at:pick=>Math.max(0, a + b*Math.log(Math.max(1,pick)))};
  };
  const all = fit(picks), by = {}; ['QB','RB','WR','TE'].forEach(p=>{ by[p] = fit(picks.filter(r=>r.position===p)); });
  const g = picks.reduce((s,r)=>s+(r.games||0),0)/picks.length;
  return _pvCache = {key, picks, all, by, games:Math.round(g)||14, maxPick:Math.max(...picks.map(p=>p.pick))};
}
function pickValueEquivalent(d, ppg){
  // slot at which the all-position curve equals the given points per game
  if(!d.all || !d.all.b) return null; const lp = (ppg-d.all.a)/d.all.b; return Math.min(d.maxPick, Math.max(1, Math.exp(lp)));
}
function pickValueCalcHtml(){
  const d = pickValueData(); if(!d.all) return '';
  const A = d.all.at(_pvA), B = d.all.at(_pvB), diff = A-B;
  const eq = pickValueEquivalent(d, _pvEqPpg);
  return `<div class="chart-toolbar" style="margin:8px 0;gap:10px;align-items:center;flex-wrap:wrap">
      <label class="note" style="margin:0">Pick <input type="number" id="pvA" min="1" max="${d.maxPick}" value="${_pvA}" style="width:64px" onchange="pickValueSet()"></label>
      <span class="note" style="margin:0">against pick</span>
      <label class="note" style="margin:0"><input type="number" id="pvB" min="1" max="${d.maxPick}" value="${_pvB}" style="width:64px" onchange="pickValueSet()"></label>
      <span><b>${A.toFixed(1)}</b> vs <b>${B.toFixed(1)}</b> expected points per game, a gap of <b>${Math.abs(diff).toFixed(1)}</b> (about ${Math.round(Math.abs(diff)*d.games)} points over ${d.games} games). Pick ${diff>=0?_pvA:_pvB} is worth more.</span>
    </div>
    <div class="chart-toolbar" style="margin:4px 0 8px;gap:10px;align-items:center;flex-wrap:wrap">
      <label class="note" style="margin:0">A player averaging <input type="number" id="pvEq" step="0.5" min="0" max="40" value="${_pvEqPpg}" style="width:70px" onchange="pickValueSet()"> points per game</label>
      <span>is what the average pick around <b>#${eq?Math.round(eq):'&mdash;'}</b> has returned.</span>
    </div>`;
}
let _pvEqPpg = 14;
function pickValueSet(){
  const g = id=>{ const el = document.getElementById(id); return el ? +el.value : null; };
  const a = g('pvA'), b = g('pvB'), e = g('pvEq'); if(a>0) _pvA = Math.round(a); if(b>0) _pvB = Math.round(b); if(e>=0) _pvEqPpg = e;
  const box = document.getElementById('pvCalc'); if(box) box.innerHTML = pickValueCalcHtml();
}
function pickValueCurveHtml(){
  const d = pickValueData();
  if(!d.all) return `<div id="jump-pickvalue" class="section-title" style="margin-top:32px">${iconSvg('draft')}Pick Value Curve <span class="sub">expected points per game by overall pick</span></div><p class="note">Not enough scored picks yet.</p>`;
  const slots = [1,3,6,12,18,24,36,48,72,96,144,192].filter(s=>s<=d.maxPick);
  const pos = ['QB','RB','WR','TE'];
  const cell = (f,s)=>f ? f.at(s).toFixed(1) : '&mdash;';
  const rows = slots.map(s=>`<tr><td class="num-cell"><b>${s}</b></td><td class="num-cell">${cell(d.all,s)}</td>${pos.map(p=>`<td class="num-cell">${cell(d.by[p],s)}</td>`).join('')}<td class="num-cell">${Math.round(d.all.at(s)*d.games)}</td></tr>`).join('');
  const fitRow = (lbl,f)=>f ? `<tr><td>${lbl}</td><td class="num-cell">${f.n}</td><td class="num-cell">${f.a.toFixed(1)} ${f.b<0?'&minus;':'+'} ${Math.abs(f.b).toFixed(2)} &times; ln(pick)</td><td class="num-cell">${(f.r2*100).toFixed(0)}%</td></tr>` : '';
  return `<div id="jump-pickvalue" class="section-title" style="margin-top:32px">${iconSvg('draft')}Pick Value Curve <span class="sub">expected points per game by overall pick, from ${draftValueYears().length} finished drafts</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Each scored pick is placed on its overall slot, and a line through points per game against the logarithm of the pick number gives an expected value at any slot, overall and for each position. Use it to price a pick-for-pick or pick-for-player trade. It describes this league's ${d.all.n} picks; a pick's own player can finish far above or below the curve (R&sup2; shows how much of the spread the slot explains).</p>
    <div id="pvCalc">${pickValueCalcHtml()}</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Overall pick</th><th class="num-cell">All positions</th>${pos.map(p=>`<th class="num-cell">${p}</th>`).join('')}<th class="num-cell">Season points</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="table-wrap" style="margin-top:12px"><table class="table-compact"><thead><tr><th>Curve</th><th class="num-cell">Picks</th><th class="num-cell">Fitted line (points per game)</th><th class="num-cell">R&sup2;</th></tr></thead><tbody>${fitRow('All positions',d.all)}${pos.map(p=>fitRow(p,d.by[p])).join('')}</tbody></table></div>
  </div>`;
}
