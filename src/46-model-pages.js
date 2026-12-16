// ===================== Model pages: report card, this week, projection vs actual, position accuracy, injury impact =====================
// Sections sit on the Analytics page under the "Model" tile. Each one fills in the first time it is opened
// (window.modelOnShow, called from the tile code), so the Analytics page itself does not wait on the projections.
const MODEL_SECS = [
  ['jump-reportcard','Report Card'], ['jump-projweek','This Week'], ['jump-projowner','Projection vs. Actual'],
  ['jump-projpos','Accuracy by Position'], ['jump-injodds','Injury Impact on Odds']
];
const fm1 = x => (x==null||isNaN(x)) ? '&mdash;' : x.toFixed(1);
const pct0 = x => Math.round(x*100)+'%';
function modelYear(){ return currentSeasonInProgressYear() || liveYear(); }
function modelPlayedWeeks(y){ return (MATCHUPS[y]||[]).filter(w=>!w.playoff).map(w=>w.w).sort((a,b)=>a-b); }
function modelSectionsHtml(){
  const sec = (id, title, sub) => `<div id="${id}" class="section-title" style="margin-top:28px">${title} <span class="sub">${sub}</span></div><div id="${id}-body" class="model-body"><p class="note">Loading&hellip;</p></div>`;
  return sec('jump-reportcard','Model Report Card','how the site\'s own projections did, week by week')
    + sec('jump-projweek','Projections This Week','players, teams and win probability, live while games are on')
    + sec('jump-projowner','Projection vs. Actual','which teams beat or miss what the model expected')
    + sec('jump-projpos','Accuracy by Position','which positions the projections read well')
    + sec('jump-injodds','Injury Impact on Odds','what losing a star would cost each team\'s playoff chances');
}
const MODEL_MOUNTS = {};
window.modelOnShow = function(id){
  const body = document.getElementById(id+'-body'); if(!body || body.dataset.done) return;
  const fn = MODEL_MOUNTS[id];
  if(!fn) return; body.dataset.done = '1';
  setTimeout(()=>{ try{ fn(body); }catch(e){ body.innerHTML = '<p class="note">This section could not load.</p>'; console.error(e); } }, 10);
};

// ---- numbers behind the report card ----
const _rcCache = {};
function reportCardData(year, W){
  const k = year+':'+W+':'+(typeof NFL_MODEL!=='undefined'&&NFL_MODEL?NFL_MODEL.through:0); if(_rcCache[k]) return _rcCache[k];
  const weeks = modelPlayedWeeks(year).filter(w=>w>=3 && w<=W), perWeek = [], games = [];
  weeks.forEach(w=>{ const gs = (projWeek(year,w)||[]).filter(g=>g.actualA!=null);
    let ae = 0, n = 0, right = 0, br = 0, calls = 0;
    gs.forEach(g=>{ const win = g.actualA>g.actualB?1:0, fav = g.pa>=0.5?1:0;
      g.week = w; g.win = win; g.right = fav===win; g.tossup = false; g.miss = Math.abs(g.projA-g.actualA)+Math.abs(g.projB-g.actualB);
      ae += Math.abs(g.projA-g.actualA)+Math.abs(g.projB-g.actualB); n += 2; br += (g.pa-win)**2;
      calls++; if(g.right) right++; games.push(g); });
    perWeek.push({w, games:gs, mae:n?ae/n:null, right, calls, n:gs.length, brier:gs.length?br/gs.length:null}); });
  return _rcCache[k] = {year, W, weeks, perWeek, games};
}
function rcBins(games){
  const edges = [[0.5,0.6],[0.6,0.7],[0.7,0.8],[0.8,1.01]], fav = g=>Math.max(g.raw,1-g.raw);   // raw (unstretched) confidence is what gets graded
  return edges.map(([lo,hi])=>{ const pick = games.filter(g=>fav(g)>=lo && fav(g)<hi), hit = pick.filter(g=>(g.raw>=0.5?1:0)===g.win).length;
    return {lo, hi:Math.min(hi,1), n:pick.length, rate:pick.length?hit/pick.length:null, avg:pick.length?projMean(pick.map(fav)):null}; });
}
function rcSdTeams(year, W){ const out = {}; allOwnerIdsSorted().filter(o=>o!=='rm2').forEach(o=>{ out[o] = projSd(year, W, o); }); return out; }
function rcEspnPlayers(year){
  const E = (typeof ESPN_PROJ!=='undefined' && ESPN_PROJ[year]) || {}, rows = [];
  Object.keys(E).map(Number).sort((a,b)=>a-b).forEach(w=>{ if(!PLAYER_SCORES[year]||!PLAYER_SCORES[year][w]) return;
    let ee = 0, hh = 0, bb = 0, n = 0;
    Object.keys(PLAYER_SCORES[year][w]).forEach(t=>{ const st = PLAYER_SCORES[year][w][t].filter(p=>!p.bench); if(st.some(p=>projEspn(year,w,p)==null)) return;
      let es = 0, hs = 0, bs = 0, as = 0; st.forEach(p=>{ es += projEspn(year,w,p); hs += projectPlayer(year,w,p,{noEspn:true,noFuture:true}).proj; bs += projectPlayer(year,w,p,{noFuture:true}).proj; as += p.pts; });
      ee += Math.abs(es-as); hh += Math.abs(hs-as); bb += Math.abs(bs-as); n++; });
    if(n) rows.push({w, n, espn:ee/n, hist:hh/n, blend:bb/n}); });
  if(!rows.length) return `<h3 style="margin:18px 0 6px">ESPN projections vs. the site</h3><p class="note">Saved before each game from now on (Tuesday, Thursday and Sunday). Once a week is final this table grades ESPN's numbers, the site's history-only numbers and the blend, and the blend weight is refit from the results.</p>`;
  return `<h3 style="margin:18px 0 6px">ESPN projections vs. the site</h3><p class="note" style="margin:0 0 6px">Average miss on team scores, by lineup. Weight on ESPN in the blend: ${(projEspnWeight(year, 99)*100).toFixed(0)}%.</p><div class="table-wrap"><table class="table-compact"><thead><tr><th>Week</th><th class="num-cell">Teams</th><th class="num-cell">ESPN only</th><th class="num-cell">History only</th><th class="num-cell">Blend</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r.w}</td><td class="num-cell">${r.n}</td><td class="num-cell">${fm1(r.espn)}</td><td class="num-cell">${fm1(r.hist)}</td><td class="num-cell">${fm1(r.blend)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rcInputCheck(year){
  const a = projAblation(year);
  if(!a) return `<h3 style="margin:18px 0 6px">Input check</h3><p class="note">Appears once box scores are scraped. For each input it compares the average player miss with and without it, and an input stays only if it helps.</p>`;
  const verdict = (d, off) => d>0.02 ? (off?'Helps, turn it on':'Helps') : d<-0.02 ? (off?'Hurts, kept off':'Hurts, drop it') : 'No effect';
  return `<h3 style="margin:18px 0 6px">Input check</h3><p class="note" style="margin:0 0 6px">Weeks ${a.weeks[0]}&ndash;${a.weeks[a.weeks.length-1]}, ${a.n} starters. Average player miss with every input: ${a.full.toFixed(3)}. Inputs that are on are taken out one at a time; inputs that are off are put in one at a time. A positive change means the input improves the projections.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Input</th><th>Status</th><th class="num-cell">Miss with the change</th><th class="num-cell">Change</th><th>Verdict</th></tr></thead><tbody>
    ${a.rows.map(r=>`<tr><td>${r.label}</td><td>${r.off?'Off':'On'}</td><td class="num-cell">${r.miss.toFixed(3)}</td><td class="num-cell ${r.delta>0.02?'luck-pos':r.delta<-0.02?'luck-neg':''}">${r.delta>0?'+':''}${r.delta.toFixed(3)}</td><td>${verdict(r.delta,r.off)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rcPlayerMiss(year, week){
  let worst = null;
  Object.keys(PLAYER_SCORES[year][week]||{}).forEach(t=>PLAYER_SCORES[year][week][t].forEach(p=>{ if(p.bench) return;
    const r = projectPlayer(year, week, p, {noFuture:true}); const d = p.pts-r.proj;
    if(!worst || Math.abs(d)>Math.abs(worst.d)) worst = {name:p.name, pos:p.pos, proj:r.proj, actual:p.pts, d, owner:ownerForTeam(year,t)}; }));
  return worst;
}
function rcHourTable(year){
  const log = (typeof LIVE_LOG!=='undefined' && LIVE_LOG[year]) || null; if(!log) return '';
  const rows = {};
  Object.keys(log).forEach(w=>{ const done = (MATCHUPS[year]||[]).find(x=>x.w===+w); if(!done) return;
    log[w].forEach(e=>{ const key = new Date(e.t).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric'});
      e.g.forEach(([a,aP,aR,b,bP,bR])=>{ const g = done.g.find(x=>x[0]===a||x[2]===a); if(!g) return;
        const aWon = (g[0]===a?g[1]>g[3]:g[3]>g[1]); const pr = projLiveGame(year, +w, {a,b,aPts:aP,aRem:aR,bPts:bP,bRem:bR});
        const r = rows[key] || (rows[key] = {key, n:0, right:0, br:0, t:new Date(e.t).getTime()}); r.n++; if((pr.pa>=0.5)===aWon) r.right++; r.br += (pr.pa-(aWon?1:0))**2; }); }); });
  const list = Object.values(rows).sort((a,b)=>a.t-b.t); if(!list.length) return '';
  return `<h3 style="margin:18px 0 6px">Accuracy by hour</h3><div class="table-wrap"><table class="table-compact"><thead><tr><th>Scrape</th><th class="num-cell">Games</th><th class="num-cell">Leader won</th><th class="num-cell">Brier</th></tr></thead><tbody>
    ${list.map(r=>`<tr><td>${r.key}</td><td class="num-cell">${r.n}</td><td class="num-cell">${pct0(r.right/r.n)}</td><td class="num-cell">${(r.br/r.n).toFixed(3)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rcOddsAccuracy(year){
  const q = PLAYOFF_QUALIFIERS[year], hist = (typeof ODDS_HISTORY!=='undefined' && ODDS_HISTORY[year]) || {};
  const weeks = Object.keys(hist).map(Number).sort((a,b)=>a-b); if(!weeks.length) return '';
  if(!q) return `<h3 style="margin:18px 0 6px">Playoff odds accuracy</h3><p class="note">${weeks.length} saved weekly snapshot${weeks.length>1?'s':''} (through week ${weeks[weeks.length-1]}). They are graded once the ${year} field is set.</p>`;
  const rows = weeks.map(w=>{ const o = hist[w], ids = Object.keys(o); let br = 0; ids.forEach(id=>{ br += (o[id].p-(q.includes(id)?1:0))**2; });
    const base = ids.reduce((a,id)=>a+((q.length/ids.length)-(q.includes(id)?1:0))**2,0)/ids.length; return {w, br:br/ids.length, base}; });
  return `<h3 style="margin:18px 0 6px">Playoff odds accuracy</h3><div class="table-wrap"><table class="table-compact"><thead><tr><th>After week</th><th class="num-cell">Brier</th><th class="num-cell">Same odds for everyone</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r.w}</td><td class="num-cell">${r.br.toFixed(3)}</td><td class="num-cell">${r.base.toFixed(3)}</td></tr>`).join('')}</tbody></table></div>`;
}
function rcVsEspn(year, W){
  const E = (typeof ESPN_PROJECTIONS!=='undefined' && ESPN_PROJECTIONS[year]) || {};
  const rows = [];
  Object.keys(E).map(Number).sort((a,b)=>a-b).forEach(w=>{
    const done = (MATCHUPS[year]||[]).find(x=>x.w===w); if(!done) return;
    let eA = 0, mA = 0, n = 0;
    done.g.forEach(([ta,sa,tb,sb])=>[[ta,sa],[tb,sb]].forEach(([t,s])=>{ const e = E[w].teams[t]; const o = ownerForTeam(year,t); if(e==null||!o) return;
      eA += Math.abs(e-s); mA += Math.abs(projTeamCached(year,w,o).proj-s); n++; }));
    if(n) rows.push({w, espn:eA/n, ours:mA/n, n}); });
  if(!rows.length) return `<h3 style="margin:18px 0 6px">Model vs. ESPN</h3><p class="note">ESPN's team projections are stored for only a few weeks (${Object.keys(E).join(', ')||'none'}). Graded once those weeks are final.</p>`;
  return `<h3 style="margin:18px 0 6px">Model vs. ESPN</h3><div class="table-wrap"><table class="table-compact"><thead><tr><th>Week</th><th class="num-cell">ESPN avg miss</th><th class="num-cell">Site avg miss</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r.w}</td><td class="num-cell">${r.espn.toFixed(1)}</td><td class="num-cell">${r.ours.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
}
const MODEL_TUNELOG = [
  ['Dec 15','Baseline: 60% last three games and 40% season, pulled toward the position average (K = 6)','Player miss 6.3 points; team score miss 21.4'],
  ['Dec 15','Opponent defense by position, usage (light), injuries, game script and report-card bias added; each switches on when its box-score data exists','Waiting on first box-score scrapes'],
  ['Dec 15','ESPN\'s own projection for every player is saved before kickoff and blended in (70% until enough weeks are saved, then fit to the results). It counts byes, injuries, matchup and volume, which scoring history cannot see','Waiting on the first saved week'],
  ['Dec 15','Win probability stretched by how well past weeks followed it (floor 0.2)','Keeps probabilities from outrunning the results']
];
function reportCardHtml(year, W){
  const d = reportCardData(year, W), wk = d.perWeek.find(x=>x.w===W);
  if(!wk) return '<p class="note">Pick a finished week from week 3 on.</p>';
  const cal = projCalibration(year, W);
  const totBr = projMean(d.games.map(g=>(g.pa-g.win)**2)), calls = d.perWeek.reduce((a,x)=>a+x.calls,0), right = d.perWeek.reduce((a,x)=>a+x.right,0);
  const worstTeam = wk.games.reduce((m,g)=>{ const a = Math.abs(g.projA-g.actualA), b = Math.abs(g.projB-g.actualB); const c = a>=b?{o:g.a,p:g.projA,x:g.actualA}:{o:g.b,p:g.projB,x:g.actualB};
    return (!m||Math.abs(c.p-c.x)>Math.abs(m.p-m.x))?c:m; }, null);
  const wp = rcPlayerMiss(year, W);
  const stat = (big, small) => `<div class="card" style="padding:10px 14px;flex:1 1 170px"><div style="font:700 22px var(--f-body);color:var(--gold-deep)">${big}</div><div style="font-size:12px;color:var(--muted)">${small}</div></div>`;
  const verdict = g => { const p = Math.max(g.pa,1-g.pa); return g.right ? 'Called it' : (p>=0.56?'Upset':'Missed (near coin flip)'); };
  return `<div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      ${stat(`${wk.right}/${wk.calls}`, `winners called in week ${W}`)}
      ${stat(fm1(wk.mae), 'average miss on team scores, points')}
      ${stat(wk.brier.toFixed(3), 'Brier score this week (a coin flip is 0.250)')}
      ${stat(`${right}/${calls}`, `winners called weeks 3&ndash;${W}`)}
      ${stat('~'+fm1(0.8*projMean(Object.keys(rcSdTeams(year,W)).map(o=>rcSdTeams(year,W)[o]))), 'the average miss even a perfect forecast of each team\'s typical score would have, because scores swing on their own')}</div>
    <h3 style="margin:0 0 6px">Game by game</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Matchup</th><th class="num-cell">Projected</th><th class="num-cell">Actual</th><th class="num-cell">Model's pick</th><th>Verdict</th></tr></thead><tbody>
    ${wk.games.map(g=>`<tr><td class="team-name">${currentTeamName(g.a)} vs ${currentTeamName(g.b)}</td><td class="num-cell">${fm1(g.projA)}&ndash;${fm1(g.projB)}</td><td class="num-cell">${fm1(g.actualA)}&ndash;${fm1(g.actualB)}</td>
      <td class="num-cell">${currentTeamName(g.pa>=0.5?g.a:g.b)} ${pct0(Math.max(g.pa,1-g.pa))}</td><td>${verdict(g)}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin:18px 0 6px">Biggest miss</h3>
    <p style="margin:0 0 6px"><b>Team:</b> ${currentTeamName(worstTeam.o)} was projected for ${fm1(worstTeam.p)} and scored ${fm1(worstTeam.x)} (${worstTeam.x>=worstTeam.p?'+':''}${fm1(worstTeam.x-worstTeam.p)}).
      ${wp?`<br><b>Player:</b> ${wp.name} (${wp.pos}, ${currentTeamName(wp.owner)}) was projected for ${fm1(wp.proj)} and scored ${fm1(wp.actual)}.`:''}</p>
    <h3 style="margin:18px 0 6px">Season scorecard, weeks 3&ndash;${W}</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Week</th><th class="num-cell">Winners</th><th class="num-cell">Avg miss</th><th class="num-cell">Brier</th></tr></thead><tbody>
    ${d.perWeek.map(x=>`<tr${x.w===W?' style="font-weight:700"':''}><td>${x.w}</td><td class="num-cell">${x.right}/${x.calls}</td><td class="num-cell">${fm1(x.mae)}</td><td class="num-cell">${x.brier.toFixed(3)}</td></tr>`).join('')}
    <tr style="font-weight:700"><td>All</td><td class="num-cell">${right}/${calls}</td><td class="num-cell">${fm1(projMean(d.perWeek.map(x=>x.mae)))}</td><td class="num-cell">${totBr.toFixed(3)}</td></tr></tbody></table></div>
    <div class="chart-toolbar" style="margin-top:18px"><h3 style="margin:0">Calibration</h3></div>
    <p class="note" style="margin:0 0 6px">When the model picked a team at a given raw confidence, how often that team won. The line is what a calibrated model would show. Win probabilities on the site are pulled toward 50% by a factor of ${cal.toFixed(2)} (1.00 would mean taking the raw numbers at face value) because past weeks followed them only that closely.</p>
    <div class="chart-wrap" style="height:260px"><canvas id="rcCalChart" role="img" aria-label="Win rate by model confidence"></canvas></div>
    <div class="chart-toolbar" style="margin-top:18px"><h3 style="margin:0">Average miss by week</h3></div>
    <div class="chart-wrap" style="height:220px"><canvas id="rcMissChart" role="img" aria-label="Average miss on team scores by week"></canvas></div>
    ${rcHourTable(year) || `<h3 style="margin:18px 0 6px">Accuracy by hour</h3><p class="note">Fills in as live scrapes are saved after each game window. The next one starts the log.</p>`}
    ${rcOddsAccuracy(year)}
    ${rcVsEspn(year, W)}
    ${rcEspnPlayers(year)}
    ${rcInputCheck(year)}
    <h3 style="margin:18px 0 6px">Tune-up log</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Date</th><th>Change</th><th>Effect</th></tr></thead><tbody>${MODEL_TUNELOG.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
}
let _rcCharts = [];
function mountReportCharts(year, W){
  if(typeof Chart==='undefined') return; _rcCharts.forEach(c=>{ try{ c.destroy(); }catch(e){} }); _rcCharts = [];
  const d = reportCardData(year, W), bins = rcBins(d.games).filter(b=>b.n>0), cal = document.getElementById('rcCalChart'), miss = document.getElementById('rcMissChart');
  if(cal) _rcCharts.push(new Chart(cal,{ data:{ labels:bins.map(b=>`${Math.round(b.lo*100)}&ndash;${Math.round(b.hi*100)}% (${b.n})`.replace(/&ndash;/g,'-')),
      datasets:[{type:'bar',label:'Won',data:bins.map(b=>Math.round(b.rate*100)),backgroundColor:'rgba(176,138,60,.75)'},{type:'line',label:'Perfect',data:bins.map(b=>Math.round(b.avg*100)),borderColor:'#333',pointRadius:3,borderWidth:2}] },
    options:{responsive:true,maintainAspectRatio:false,plugins:{datalabels:{display:false}},scales:{y:{min:0,max:100,title:{display:true,text:'Win rate, %'}}}}}));
  if(miss) _rcCharts.push(new Chart(miss,{ type:'bar', data:{ labels:d.perWeek.map(x=>'Wk '+x.w), datasets:[{label:'Average miss',data:d.perWeek.map(x=>+x.mae.toFixed(1)),backgroundColor:d.perWeek.map(x=>x.w===W?'rgba(176,138,60,.95)':'rgba(176,138,60,.4)')}] },
    options:{responsive:true,maintainAspectRatio:false,plugins:{datalabels:{display:false},legend:{display:false}},scales:{y:{beginAtZero:true,title:{display:true,text:'Points'}}}}}));
}
function mountReportCard(body){
  const y = modelYear(), weeks = modelPlayedWeeks(y).filter(w=>w>=3); if(!weeks.length){ body.innerHTML = '<p class="note">The report card starts after week 3.</p>'; return; }
  const W0 = weeks[weeks.length-1];
  body.innerHTML = `<div class="chart-toolbar"><label style="font-size:13px">Week <select id="rcWeek">${weeks.slice().reverse().map(w=>`<option value="${w}">${w}</option>`).join('')}</select></label></div><div id="rcBody"></div>`;
  const draw = W => { document.getElementById('rcBody').innerHTML = reportCardHtml(y, W); mountReportCharts(y, W); };
  document.getElementById('rcWeek').onchange = e=>draw(+e.target.value); draw(W0);
}

// ---- this week: projections and live win probability ----
function modelNextWeek(y){
  const L = liveState(y); if(L) return {week:L.week, live:L};
  const played = modelPlayedWeeks(y), nxt = (FULL_SCHEDULE[y]||[]).filter(w=>!w.playoff && !played.includes(w.w)).map(w=>w.w).sort((a,b)=>a-b)[0];
  return nxt ? {week:nxt, live:null} : null;
}
function layerNote(layers){
  const names = {usage:'usage',total:'team total',weather:'weather',espn:'ESPN',opp:'opponent',oppOffense:'opposing offense',script:'game script',injury:'injury',teammates:'teammates out',bias:'correction'};
  return Object.keys(layers).filter(k=>Math.abs(layers[k])>=0.25).map(k=>`${names[k]} ${layers[k]>0?'+':''}${layers[k].toFixed(1)}`).join(', ');
}
function mountThisWeek(body){
  const y = modelYear(), nx = modelNextWeek(y);
  if(!nx){ body.innerHTML = '<p class="note">The regular season is over; the playoff bracket has its own projections on the Playoffs page.</p>'; return; }
  const W = nx.week, E = (typeof ESPN_PROJECTIONS!=='undefined' && ESPN_PROJECTIONS[y] && ESPN_PROJECTIONS[y][W]) || null;
  const games = projWeek(y, W) || [], L = nx.live;
  const src = (typeof NFL_MODEL!=='undefined' && NFL_MODEL && NFL_MODEL.pl) ? `Box scores through week ${NFL_MODEL.through} feed the usage, opponent, injury and game-script layers.` : 'Running on scoring history only until the first NFL box scores are scraped (Tuesday after Monday night).';
  const live = ga => L && L.games.find(g=>ownerForTeam(y,g.a)===ga.a && ownerForTeam(y,g.b)===ga.b);
  const playerRows = (rows, lg, side) => rows.map(r=>{
    const lp = lg ? (lg[side+'Pl']||[]).find(p=>String(p.i)===String(r.id)) : null;
    const liveProj = lp ? lp.pts + (lp.f>0 ? r.proj*lp.f : 0) : null;
    return `<tr><td>${r.name}</td><td>${r.pos}</td><td class="num-cell">${fm1(r.proj)}</td>${lg?`<td class="num-cell">${lp?fm1(lp.pts):'&mdash;'}</td><td class="num-cell">${lp?Math.round(lp.f*100)+'%':'&mdash;'}</td><td class="num-cell">${liveProj==null?'&mdash;':fm1(liveProj)}</td>`:''}<td style="font-size:12px;color:var(--muted)">${layerNote(r.layers)}</td></tr>`; }).join('');
  const table = (rows, lg, side) => `<div class="table-wrap"><table class="table-compact"><thead><tr><th>Player</th><th>Pos</th><th class="num-cell">Projected</th>${lg?'<th class="num-cell">So far</th><th class="num-cell">Left</th><th class="num-cell">Live proj.</th>':''}<th>Adjustments</th></tr></thead><tbody>${playerRows(rows, lg, side)}</tbody></table></div>`;
  body.innerHTML = `${typeof asOfHtml==='function'?asOfHtml():''}<p class="note" style="margin:0 0 10px">Week ${W}. ${src} ${games[0] && games[0].source==='last' ? 'Lineups are last week\'s starters until lineups lock.' : ''}</p>
    ${games.map(g=>{ const lg = live(g), lv = lg ? projLiveGame(y, W, lg) : null, pa = lv ? lv.pa : g.pa;
      const e1 = E && E.teams[g.ta], e2 = E && E.teams[g.tb];
      return `<div class="card" style="padding:10px 14px;margin-bottom:10px"><div style="display:flex;flex-wrap:wrap;gap:6px 20px;align-items:center">
        <div style="flex:1 1 280px"><b>${currentTeamName(g.a)}</b> ${fm1(lv?lv.projA:g.projA)} <span style="color:var(--muted)">vs</span> <b>${currentTeamName(g.b)}</b> ${fm1(lv?lv.projB:g.projB)}
          ${lg?`<div style="font-size:12px;color:var(--muted)">Live: ${fm1(lg.aPts)}&ndash;${fm1(lg.bPts)} banked, ${fm1(lg.aRem)} and ${fm1(lg.bRem)} still projected</div>`:''}
          ${e1!=null&&e2!=null?`<div style="font-size:12px;color:var(--muted)">ESPN: ${fm1(e1)}&ndash;${fm1(e2)}</div>`:''}</div>
        <div style="flex:0 0 220px"><div style="display:flex;height:10px;background:var(--line)"><div style="width:${pa*100}%;background:var(--gold)"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:2px"><span>${pct0(pa)}</span><span>${lv?'live':'pregame'}</span><span>${pct0(1-pa)}</span></div></div></div>
        <details style="margin-top:6px"><summary style="cursor:pointer;font-size:13px">Players</summary>
          <h4 style="margin:8px 0 4px">${currentTeamName(g.a)}</h4>${table(g.rowsA, lg, 'a')}<h4 style="margin:8px 0 4px">${currentTeamName(g.b)}</h4>${table(g.rowsB, lg, 'b')}</details></div>`; }).join('')}`;
}

// ---- projection vs actual, by owner ----
function mountProjOwner(body){
  const y = modelYear(), weeks = modelPlayedWeeks(y).filter(w=>w>=3), d = reportCardData(y, weeks[weeks.length-1]||3), nx = modelNextWeek(y);
  const rows = {};
  d.games.forEach(g=>[[g.a,g.projA,g.actualA],[g.b,g.projB,g.actualB]].forEach(([o,p,a])=>{ const r = rows[o] || (rows[o] = {o, p:[], a:[]}); r.p.push(p); r.a.push(a); }));
  const list = Object.values(rows).map(r=>({o:r.o, n:r.p.length, p:projMean(r.p), a:projMean(r.a), mae:projMean(r.p.map((x,i)=>Math.abs(x-r.a[i]))), beat:r.p.filter((x,i)=>r.a[i]>x).length/r.p.length})).sort((a,b)=>(b.a-b.p)-(a.a-a.p));
  const L = nx && nx.live ? nx.live : null;
  const liveCol = o => { if(!L) return ''; const g = L.games.find(x=>ownerForTeam(y,x.a)===o||ownerForTeam(y,x.b)===o); if(!g) return '<td class="num-cell">&mdash;</td>'; const v = projLiveGame(y, nx.week, g); const mine = v.a===o?v.projA:v.projB;
    const base = projTeamCached(y, nx.week, o).proj; return `<td class="num-cell">${fm1(mine)} <span style="color:var(--muted)">(${mine>=base?'+':''}${fm1(mine-base)})</span></td>`; };
  body.innerHTML = `${typeof asOfHtml==='function'?asOfHtml():''}<p class="note" style="margin:0 0 8px">Weeks 3&ndash;${weeks[weeks.length-1]}, each team's projected score (from the lineup it started) against what it scored. Positive means the team keeps beating the model.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Games</th><th class="num-cell">Avg projected</th><th class="num-cell">Avg actual</th><th class="num-cell">Actual &minus; proj.</th><th class="num-cell">Avg miss</th><th class="num-cell">Beat model</th>${L?`<th class="num-cell">Week ${nx.week} live (vs. pregame)</th>`:''}</tr></thead><tbody>
    ${list.map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td><td class="num-cell">${r.n}</td><td class="num-cell">${fm1(r.p)}</td><td class="num-cell">${fm1(r.a)}</td><td class="num-cell ${r.a-r.p<0?'luck-neg':'luck-pos'}">${r.a-r.p>0?'+':''}${fm1(r.a-r.p)}</td><td class="num-cell">${fm1(r.mae)}</td><td class="num-cell">${pct0(r.beat)}</td>${liveCol(r.o)}</tr>`).join('')}</tbody></table></div>`;
}

// ---- accuracy by position ----
function mountProjPos(body){
  const y = modelYear(), weeks = modelPlayedWeeks(y).filter(w=>w>=3), acc = {};
  weeks.forEach(w=>{ const means = projPosMeans(y, w);
    Object.values(PLAYER_SCORES[y][w]).forEach(t=>t.forEach(p=>{ if(p.bench) return; const r = projectPlayer(y, w, p, {noFuture:true});
      const a = acc[p.pos] || (acc[p.pos] = {pos:p.pos, p:[], x:[], pm:[]}); a.p.push(r.proj); a.x.push(p.pts); a.pm.push(means[p.pos]!=null?means[p.pos]:8); })); });
  const corr = (a,b)=>{ const ma = projMean(a), mb = projMean(b); let n=0,da=0,db=0; a.forEach((x,i)=>{ n += (x-ma)*(b[i]-mb); da += (x-ma)**2; db += (b[i]-mb)**2; }); return da&&db ? n/Math.sqrt(da*db) : 0; };
  const order = ['QB','RB','WR','TE','K','D/ST'];
  const list = order.filter(p=>acc[p]).map(p=>{ const a = acc[p], mae = projMean(a.p.map((v,i)=>Math.abs(v-a.x[i]))), base = projMean(a.pm.map((v,i)=>Math.abs(v-a.x[i])));
    return {pos:p, n:a.p.length, mae, base, lift:(base-mae)/base, bias:projMean(a.x)-projMean(a.p), r:corr(a.p,a.x)}; });
  const verdict = r => r.r>=0.3 ? 'Reads well' : r.r>=0.15 ? 'Some signal' : 'Mostly noise';
  body.innerHTML = `<p class="note" style="margin:0 0 8px">Every starter, weeks 3&ndash;${weeks[weeks.length-1]}, projected before the week and compared with what he scored. <b>Lift</b> is how much smaller the miss is than guessing the position's average every time; <b>Corr.</b> says whether higher projections scored more.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Position</th><th class="num-cell">Starts</th><th class="num-cell">Avg miss</th><th class="num-cell">Position-average miss</th><th class="num-cell">Lift</th><th class="num-cell">Corr.</th><th class="num-cell">Actual &minus; proj.</th><th>Read</th></tr></thead><tbody>
    ${list.map(r=>`<tr><td>${r.pos}</td><td class="num-cell">${r.n}</td><td class="num-cell">${fm1(r.mae)}</td><td class="num-cell">${fm1(r.base)}</td><td class="num-cell ${r.lift<0?'luck-neg':'luck-pos'}">${r.lift>0?'+':''}${(r.lift*100).toFixed(1)}%</td><td class="num-cell">${r.r.toFixed(2)}</td><td class="num-cell">${r.bias>0?'+':''}${fm1(r.bias)}</td><td>${verdict(r)}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---- injury impact on odds ----
function mountInjOdds(body){
  const y = modelYear(), nx = modelNextWeek(y);
  if(!nx){ body.innerHTML = '<p class="note">The regular season is over, so playoff odds are settled.</p>'; return; }
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2'), base = seasonSim(y, {sims:3000});
  const rows = [];
  owners.forEach(o=>{ const t = projTeamCached(y, nx.week, o); const top = t.rows.filter(r=>r.pos!=='K').sort((a,b)=>b.proj-a.proj).slice(0,2);
    top.forEach(r=>{ const means = projPosMeans(y, nx.week), repl = (means[r.pos]||8)*0.8, loss = Math.max(0, r.proj-repl);
      const sim = seasonSim(y, {sims:3000, offsets:{[o]:-loss}, common:base.common});
      rows.push({o, name:r.name, pos:r.pos, proj:r.proj, loss, base:base.rows[o].playoff, after:sim.rows[o].playoff, titleBase:base.rows[o].title, titleAfter:sim.rows[o].title}); }); });
  rows.sort((a,b)=>(b.base-b.after)-(a.base-a.after));
  body.innerHTML = `<p class="note" style="margin:0 0 8px">If a team's top two projected scorers were ruled out for the rest of the regular season and replaced by a bench-level player, how much its playoff and title chances would drop. Same simulated seasons both ways, so the difference is the injury.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th>Player</th><th class="num-cell">Projected</th><th class="num-cell">Points lost / week</th><th class="num-cell">Playoffs now</th><th class="num-cell">If out</th><th class="num-cell">Change</th><th class="num-cell">Title change</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td><td>${r.name} (${r.pos})</td><td class="num-cell">${fm1(r.proj)}</td><td class="num-cell">${fm1(r.loss)}</td><td class="num-cell">${pct0(r.base)}</td><td class="num-cell">${pct0(r.after)}</td><td class="num-cell ${r.after-r.base<0?'luck-neg':''}">${(r.after-r.base)*100>0?'+':''}${((r.after-r.base)*100).toFixed(1)}</td><td class="num-cell">${((r.titleAfter-r.titleBase)*100).toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
}

Object.assign(MODEL_MOUNTS, {'jump-reportcard':mountReportCard,'jump-projweek':mountThisWeek,'jump-projowner':mountProjOwner,'jump-projpos':mountProjPos,'jump-injodds':mountInjOdds});
