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
// Earlier seasons' box-score file is large, so it loads when a model section first opens.
let _histP = null;
function loadNflHist(){
  if(typeof NFL_HIST!=='undefined') return Promise.resolve();
  return _histP || (_histP = new Promise(res=>{ const s = document.createElement('script'); s.src = 'nfl_hist.js?v='+Date.now(); s.onload = res; s.onerror = res; document.head.appendChild(s); }));
}
window.modelOnShow = function(id){
  const body = document.getElementById(id+'-body'); if(!body || body.dataset.done) return;
  const fn = MODEL_MOUNTS[id];
  if(!fn) return; body.dataset.done = '1';
  loadNflHist().then(()=>setTimeout(()=>{ try{ fn(body); }catch(e){ body.innerHTML = '<p class="note">This section could not load.</p>'; console.error(e); } }, 10));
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
  ['Dec 15','Baseline: 60% last three games and 40% season, pulled toward the position average (K = 6)','Player miss 6.3 points'],
  ['Dec 15','Box-score inputs added (usage, betting-line total, game script, touchdown regression, bye weeks); each was kept only if the input check showed it helping','Player miss 6.3 to 6.2'],
  ['Dec 15','Opponent by position, opposing offense for D/ST and the usage trend were tested and switched off: each made projections worse','Kept off'],
  ['Dec 15','Finished weeks are graded on the best lineup available before the week, not the one actually started','Team miss 23.2 (last week\'s starters) to 21.6'],
  ['Dec 15','Team spread tested from player-by-player spreads against past team scores','No real difference; blended']
];
const RC_CSS = `<style>
.rc-verdict{font:400 20px/1.35 var(--font-body);margin:4px 0 4px;max-width:760px}
.rc-sub{color:var(--muted);font-size:13px;margin:0 0 14px;max-width:760px}
.rc-ruler{position:relative;height:64px;margin:6px 4px 26px;max-width:760px}
.rc-ruler .track{position:absolute;left:0;right:0;top:26px;height:8px;background:var(--panel2);border-radius:4px}
.rc-ruler .band{position:absolute;top:22px;height:16px;background:rgba(176,138,60,.28);border-radius:3px}
.rc-ruler .tick{position:absolute;top:14px;height:32px;border-left:2px solid var(--text)}
.rc-ruler .me{position:absolute;top:18px;width:14px;height:24px;margin-left:-7px;background:var(--gold-deep);border-radius:2px}
.rc-ruler .lab{position:absolute;top:48px;transform:translateX(-50%);font-size:12px;color:var(--muted);white-space:nowrap}
.rc-ruler .labt{top:0}
.rc-facts{display:flex;flex-wrap:wrap;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin:0 0 6px}
.rc-facts div{flex:1 1 190px;padding:10px 14px 10px 0}
.rc-facts b{display:block;font:700 22px var(--font-body);color:var(--gold-deep)}
.rc-facts span{font-size:12px;color:var(--muted)}
.rc-h{margin:26px 0 6px;font:700 17px var(--font-body)}
.rc-game{display:grid;grid-template-columns:minmax(120px,210px) 1fr 150px;gap:4px 14px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)}
.rc-game .nm{font-size:14px}.rc-game .nm.w{font-weight:700}
.rc-bar{position:relative;height:14px;background:var(--panel2);border-radius:2px}
.rc-bar i{position:absolute;left:0;top:0;bottom:0;background:rgba(176,138,60,.55);border-radius:2px}
.rc-bar i.w{background:var(--gold-deep)}
.rc-bar u{position:absolute;top:-3px;bottom:-3px;border-left:2px solid var(--text);text-decoration:none}
.rc-pts{font-size:13px;text-align:right;white-space:nowrap}.rc-pts small{color:var(--muted)}
.rc-res{grid-column:3;grid-row:1 / span 2;font-size:13px;line-height:1.35;padding-left:6px;border-left:3px solid var(--line)}
.rc-res.ok{border-color:var(--green)}.rc-res.no{border-color:var(--red-muted)}
.rc-res b{display:block}
.rc-key{font-size:12px;color:var(--muted);margin:6px 0 0}
.rc-det{margin:22px 0 0;border-top:1px solid var(--line)}
.rc-det summary{cursor:pointer;padding:10px 0;font:700 15px var(--font-body)}
.rc-tests td{vertical-align:top}
@media(max-width:640px){.rc-game{grid-template-columns:1fr 90px}.rc-game .rc-bar{grid-column:1 / span 2}.rc-res{grid-column:1 / span 2;grid-row:auto;border-left:0;border-top:3px solid var(--line);padding:4px 0 0}}
</style>`;
let _rcTests = null;
function rcModelTests(year){
  const k = nflKey()+':'+Object.keys(MATCHUPS[year]||[]).length; if(_rcTests && _rcTests.k===k) return _rcTests.v;
  const v = projLineupSdTest(year); _rcTests = {k, v}; return v;
}
function rcTestsHtml(year){
  const t = rcModelTests(year), A = t['actual:blend'], L = t['last:blend'], P = t['pregame:blend'], St = t['pregame:team'], Sp = t['pregame:players'];
  if(!A || !P || !P.n) return '';
  return `<h3 class="rc-h">Model choices tested</h3><p class="rc-sub" style="margin-bottom:6px">Weeks 4&ndash;${modelPlayedWeeks(year).slice(-1)[0]}, ${P.n} games. &ldquo;Miss&rdquo; is the average points between a projected and actual team score.</p>
    <div class="table-wrap"><table class="table-compact rc-tests"><thead><tr><th>Choice</th><th class="num-cell">Team miss</th><th class="num-cell">Brier</th><th>Reading</th></tr></thead><tbody>
    <tr><td>Lineup: the one actually started</td><td class="num-cell">${A.teamMiss.toFixed(1)}</td><td class="num-cell">${A.brier.toFixed(3)}</td><td>Not usable before a week; shown as the floor for lineup guessing</td></tr>
    <tr><td>Lineup: last week&rsquo;s starters</td><td class="num-cell">${L.teamMiss.toFixed(1)}</td><td class="num-cell">${L.brier.toFixed(3)}</td><td>The old way</td></tr>
    <tr style="font-weight:700"><td>Lineup: best available before the week</td><td class="num-cell">${P.teamMiss.toFixed(1)}</td><td class="num-cell">${P.brier.toFixed(3)}</td><td>In use. Guessing lineups costs ${(P.teamMiss-A.teamMiss).toFixed(1)} points against knowing them</td></tr>
    <tr><td>Spread: from the team&rsquo;s past scores</td><td class="num-cell">&mdash;</td><td class="num-cell">${St.brier.toFixed(4)}</td><td rowspan="2">Same to three decimals, so the choice does not matter; the two are averaged</td></tr>
    <tr><td>Spread: from each player&rsquo;s own spread</td><td class="num-cell">&mdash;</td><td class="num-cell">${Sp.brier.toFixed(4)}</td></tr></tbody></table></div>`;
}
function rcVerdictTail(right, n){
  const p = right/n, se = Math.sqrt(0.25/n), z = (p-0.5)/se;
  return Math.abs(z)<1.96 ? (p>0.5 ? 'That is above a coin flip, but within what luck alone would produce over this many games.' : 'That is at or below a coin flip, within what luck alone would produce over this many games.')
    : (z>0 ? 'That is better than a coin flip by more than luck would explain.' : 'That is worse than a coin flip by more than luck would explain.');
}
function rcAllSeasons(){
  const cv = (typeof MODEL_PARAMS!=='undefined' && MODEL_PARAMS && MODEL_PARAMS.cv) || null; if(!cv || !cv.seasons) return '';
  const ys = Object.keys(cv.seasons).sort(), A = cv.all, w = cv.win || {k:null,w:null}, pc = x=>Math.round(x*100)+'%';
  const note = w.k===0 ? 'In the win model, the projected gap between two teams currently gets no weight beyond their season-average scores: over these games it added nothing the averages did not already hold.'
    : w.k!=null ? `The win model weighs the projected gap at ${w.k.toFixed(2)} and the season-average gap at ${(w.w||0).toFixed(2)}.` : '';
  return `<h3 class="rc-h">All seasons, tested on games the fit never saw</h3>
    <p class="rc-sub" style="margin-bottom:6px">Each season is predicted by weights fit on the other four. ${note} Fit ${MODEL_PARAMS.fit}; the player model's held-out miss is ${cv.players.stack.toFixed(2)} per starter against ${cv.players.chain.toFixed(2)} for the hand-built version${cv.players.used?' (the fitted one is in use)':' (the hand-built one is in use)'}.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Season</th><th class="num-cell">Games</th><th class="num-cell">Model picks</th><th class="num-cell">Higher season average picks</th><th class="num-cell">Team miss</th><th class="num-cell">Brier</th></tr></thead><tbody>
    ${ys.map(y=>{ const v = cv.seasons[y]; return `<tr><td>${y}</td><td class="num-cell">${v.n}</td><td class="num-cell">${v.right} (${pc(v.right/v.n)})</td><td class="num-cell">${v.naive} (${pc(v.naive/v.n)})</td><td class="num-cell">${v.miss.toFixed(1)}</td><td class="num-cell">${v.brier.toFixed(3)}</td></tr>`; }).join('')}
    <tr style="font-weight:700"><td>All</td><td class="num-cell">${A.n}</td><td class="num-cell">${A.right} (${pc(A.right/A.n)})</td><td class="num-cell">${A.naive} (${pc(A.naive/A.n)})</td><td class="num-cell">${A.miss.toFixed(1)}</td><td class="num-cell">${A.brier.toFixed(3)}</td></tr></tbody></table></div>`;
}
function rcRuler(right, n){
  const p = right/n, se = Math.sqrt(p*(1-p)/n), lo = Math.max(0.3, p-1.96*se), hi = Math.min(0.8, p+1.96*se), x = v=>((v-0.3)/0.5*100).toFixed(1)+'%';
  return `<div class="rc-ruler" aria-label="Pick rate ${Math.round(p*100)} percent, range ${Math.round(lo*100)} to ${Math.round(hi*100)}, coin flip 50, realistic ceiling about 60">
    <div class="track"></div><div class="band" style="left:${x(lo)};width:${((hi-lo)/0.5*100).toFixed(1)}%"></div>
    <div class="tick" style="left:${x(0.5)}"></div><div class="tick" style="left:${x(0.6)};border-left-style:dashed"></div><div class="me" style="left:${x(p)}"></div>
    <div class="lab labt" style="left:${x(p)};color:var(--gold-deep);font-weight:700">Model ${Math.round(p*100)}%</div>
    <div class="lab" style="left:${x(0.5)}">Coin flip 50%</div><div class="lab" style="left:${x(0.6)}">Realistic ceiling about 60%</div></div>`;
}
function reportCardHtml(year, W){
  const d = reportCardData(year, W), wk = d.perWeek.find(x=>x.w===W);
  if(!wk) return '<p class="note">Pick a finished week from week 3 on.</p>';
  const totBr = projMean(d.games.map(g=>(g.pa-g.win)**2)), calls = d.perWeek.reduce((a,x)=>a+x.calls,0), right = d.perWeek.reduce((a,x)=>a+x.right,0);
  const floor = 0.8*projMean(Object.values(rcSdTeams(year,W))), allMiss = projMean(d.perWeek.map(x=>x.mae));
  const wp = rcPlayerMiss(year, W);
  const worstTeam = wk.games.reduce((m,g)=>{ const a = Math.abs(g.projA-g.actualA), b = Math.abs(g.projB-g.actualB); const c = a>=b?{o:g.a,p:g.projA,x:g.actualA}:{o:g.b,p:g.projB,x:g.actualB};
    return (!m||Math.abs(c.p-c.x)>Math.abs(m.p-m.x))?c:m; }, null);
  const scale = Math.max(160, ...wk.games.flatMap(g=>[g.actualA,g.actualB,g.projA,g.projB]))*1.05;
  const line = (o, proj, act, won) => `<div class="nm${won?' w':''}">${currentTeamName(o)}</div><div class="rc-bar"><i class="${won?'w':''}" style="width:${(act/scale*100).toFixed(1)}%"></i><u style="left:${(proj/scale*100).toFixed(1)}%"></u></div>`;
  const games = wk.games.map(g=>{ const aw = g.actualA>g.actualB, pick = g.pa>=0.5?g.a:g.b, conf = Math.max(g.pa,1-g.pa);
    return `<div class="rc-game">
      ${line(g.a,g.projA,g.actualA,aw)}      ${line(g.b,g.projB,g.actualB,!aw)}
      <div class="rc-res ${g.right?'ok':'no'}"><b>${g.right?'Called it':'Missed'}</b>Picked ${currentTeamName(pick)} at ${pct0(conf)}<br><small style="color:var(--muted)">${fm1(g.actualA)} vs ${fm1(g.actualB)}; projected ${fm1(g.projA)} vs ${fm1(g.projB)}</small></div></div>`; }).join('');
  return RC_CSS+`
    ${(()=>{ const cv = (typeof MODEL_PARAMS!=='undefined' && MODEL_PARAMS && MODEL_PARAMS.cv && MODEL_PARAMS.cv.all) || null, R = cv?cv.right:right, N = cv?cv.n:calls;
      return `<p class="rc-verdict">${cv?`Across five seasons, on games the fit never saw, the model picked ${R} of ${N} winners (${pct0(R/N)}). `:`Over weeks 3&ndash;${W} the model picked ${right} of ${calls} winners (${pct0(right/calls)}). `}${rcVerdictTail(R, N)}</p>
      <p class="rc-sub">${cv?`This season so far, picking by what the site shows now, it is ${right} of ${calls}. `:''}With ${N} games the plausible range for the true pick rate is wide (the shaded band). Team-score misses are the steadier guide, and those sit ${fm1(allMiss-floor)} points above the floor that no forecast can beat.</p>
      ${rcRuler(R, N)}`; })()}
    <div class="rc-facts"><div><b>${wk.right}/${wk.calls}</b><span>winners called in week ${W}; average team-score miss ${fm1(wk.mae)}</span></div>
      <div><b>${fm1(allMiss)}</b><span>average team-score miss, weeks 3&ndash;${W}. The floor is about ${fm1(floor)}</span></div>
      <div><b>${totBr.toFixed(3)}</b><span>Brier score. A coin flip scores 0.250; lower is better</span></div>
      <div><b>${(projAblation(year)||{full:null}).full==null?'&mdash;':projAblation(year).full.toFixed(2)}</b><span>average miss per starter, in points</span></div></div>
    ${rcAllSeasons()}
    <h3 class="rc-h">Week ${W}, game by game</h3>
    <div>${games}</div>
    <p class="rc-key">Bar = points scored. Black tick = projected score. Graded on the best lineup available before the week, not the lineup actually started.</p>
    <p style="margin:10px 0 0;font-size:14px"><b>Biggest team miss:</b> ${currentTeamName(worstTeam.o)}, projected ${fm1(worstTeam.p)}, scored ${fm1(worstTeam.x)}.${wp?` <b>Biggest player miss:</b> ${wp.name} (${wp.pos}), projected ${fm1(wp.proj)}, scored ${fm1(wp.actual)}.`:''}</p>
    <h3 class="rc-h">Average miss by week</h3>
    <div class="chart-wrap" style="height:230px"><canvas id="rcMissChart" role="img" aria-label="Average miss on team scores by week against the unavoidable floor"></canvas></div>
    <h3 class="rc-h">What helps the projections</h3>
    <p class="rc-sub" style="margin-bottom:4px">Change in average starter miss when each input is switched. Positive means it makes projections better. Inputs that hurt stay off. ${(typeof MODEL_PARAMS!=='undefined'&&MODEL_PARAMS)?`Weights were last refit ${MODEL_PARAMS.fit} on ${MODEL_PARAMS.n} starters; the refit runs every Wednesday.`:'Weights are refit every Wednesday once box scores are in.'}</p>
    <div class="chart-wrap" style="height:${(projAblation(year)?projAblation(year).rows.length:6)*26+50}px"><canvas id="rcInputChart" role="img" aria-label="Effect of each model input on accuracy"></canvas></div>
    ${rcTestsHtml(year)}
    <details class="rc-det"><summary>Calibration and the season by week</summary>
      <p class="rc-sub" style="margin-top:6px">How often the team picked at each confidence won. The line is what a calibrated model would show. Win probabilities on the site are pulled toward 50% by a factor of ${projCalibration(year,W).toFixed(2)} because past weeks followed the raw numbers only that closely.</p>
      <div class="chart-wrap" style="height:240px"><canvas id="rcCalChart" role="img" aria-label="Win rate by model confidence"></canvas></div>
      <div class="table-wrap" style="margin-top:12px"><table class="table-compact"><thead><tr><th>Week</th><th class="num-cell">Winners</th><th class="num-cell">Avg miss</th><th class="num-cell">Brier</th></tr></thead><tbody>
      ${d.perWeek.map(x=>`<tr${x.w===W?' style="font-weight:700"':''}><td>${x.w}</td><td class="num-cell">${x.right}/${x.calls}</td><td class="num-cell">${fm1(x.mae)}</td><td class="num-cell">${x.brier.toFixed(3)}</td></tr>`).join('')}
      <tr style="font-weight:700"><td>All</td><td class="num-cell">${right}/${calls}</td><td class="num-cell">${fm1(allMiss)}</td><td class="num-cell">${totBr.toFixed(3)}</td></tr></tbody></table></div></details>
    <details class="rc-det"><summary>ESPN comparison</summary>${rcVsEspn(year, W)}${rcEspnPlayers(year)}</details>
    <details class="rc-det"><summary>Live win probability and playoff odds</summary>${rcHourTable(year) || '<p class="note">Fills in as live scrapes are saved after each game window.</p>'}${rcOddsAccuracy(year)}</details>`;
}

// Builder tools (input check, tune-up log, model monitor) sit behind one link so the report card shows the accuracy numbers first.
function rcBuilderDetailsHtml(year){
  return `<details class="rc-det rc-builder" style="margin-top:14px"><summary>Details for the model builder: input check, tune-up log, model monitor</summary>
    <h3 class="rc-h">Input check table</h3>${rcInputCheck(year)}
        <h3 class="rc-h">Tune-up log</h3><div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Date</th><th>Change</th><th>Effect</th></tr></thead><tbody>${MODEL_TUNELOG.concat(((typeof MODEL_PARAMS!=='undefined'&&MODEL_PARAMS&&MODEL_PARAMS.log)||[]).map(r=>[r.d+' (auto refit)',r.c,r.e])).map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div></div>
    ${typeof modelMonitorHtml==='function'?modelMonitorHtml():''}</details>`;
}
let _rcCharts = [];
function mountReportCharts(year, W){
  if(typeof Chart==='undefined') return; _rcCharts.forEach(c=>{ try{ c.destroy(); }catch(e){} }); _rcCharts = [];
  const d = reportCardData(year, W), bins = rcBins(d.games).filter(b=>b.n>0), cal = document.getElementById('rcCalChart'), miss = document.getElementById('rcMissChart'), inp = document.getElementById('rcInputChart');
  const floor = +(0.8*projMean(Object.values(rcSdTeams(year,W)))).toFixed(1), noLegend = {datalabels:{display:false},legend:{display:false}};
  if(cal) _rcCharts.push(new Chart(cal,{ data:{ labels:bins.map(b=>`${Math.round(b.lo*100)}-${Math.round(b.hi*100)}% (${b.n} games)`),
      datasets:[{type:'bar',label:'Won',data:bins.map(b=>Math.round(b.rate*100)),backgroundColor:'rgba(176,138,60,.75)'},{type:'line',label:'Perfect',data:bins.map(b=>Math.round(b.avg*100)),borderColor:'#333',pointRadius:3,borderWidth:2}] },
    options:{responsive:true,maintainAspectRatio:false,plugins:{datalabels:{display:false}},scales:{y:{min:0,max:100,title:{display:true,text:'Win rate, %'}}}}}));
  if(miss) _rcCharts.push(new Chart(miss,{ data:{ labels:d.perWeek.map(x=>'Wk '+x.w), datasets:[
      {type:'bar',label:'Average miss',data:d.perWeek.map(x=>+x.mae.toFixed(1)),backgroundColor:d.perWeek.map(x=>x.w===W?'rgba(143,107,13,.95)':'rgba(176,138,60,.45)')},
      {type:'line',label:'Floor no forecast can beat',data:d.perWeek.map(()=>floor),borderColor:'#333',borderDash:[6,4],pointRadius:0,borderWidth:2}] },
    options:{responsive:true,maintainAspectRatio:false,plugins:{datalabels:{display:false},legend:{position:'bottom',labels:{boxWidth:14}}},scales:{y:{beginAtZero:true,title:{display:true,text:'Points'}}}}}));
  const a = projAblation(year);
  if(inp && a){ const rows = a.rows.slice().sort((x,y)=>y.delta-x.delta);
    _rcCharts.push(new Chart(inp,{ type:'bar', data:{ labels:rows.map(r=>r.label+(r.off?' (off)':'')), datasets:[{data:rows.map(r=>+r.delta.toFixed(3)),
        backgroundColor:rows.map(r=>r.delta>0.02?'#3D7A4E':r.delta<-0.02?'#A6544F':'#B8B09C')}] },
      options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:noLegend,scales:{x:{title:{display:true,text:'Points of average starter miss gained (positive is better)'}}}}})); }
}
function mountReportCard(body){
  const y = modelYear(), weeks = modelPlayedWeeks(y).filter(w=>w>=3); if(!weeks.length){ body.innerHTML = '<p class="note">The report card starts after week 3.</p>'; return; }
  const W0 = weeks[weeks.length-1];
  body.innerHTML = `<div class="chart-toolbar"><label style="font-size:13px">Week <select id="rcWeek">${weeks.slice().reverse().map(w=>`<option value="${w}">${w}</option>`).join('')}</select></label></div><div id="rcBody"></div>${rcBuilderDetailsHtml(y)}`;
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
