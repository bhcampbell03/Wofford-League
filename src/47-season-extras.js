// ===================== Season extras: one simulator for the rooting guide, championship path, odds over the season and injury impact;
// bracket in motion; Schedule Swing; Tough Beats; Closest Finishes =====================

// ---- one season simulator ----
// opts: sims, offsets {owner: points per week added or removed}, common (random draws from an earlier call, so a what-if
// differs from its base only by the change), trackWeek (week whose games get conditional playoff odds).
function seasonSim(year, opts){
  opts = opts || {}; const sims = opts.sims || 5000, offs = opts.offsets || {};
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const remaining = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff && !played.has(w.w));
  const games = []; remaining.forEach(w=>w.g.forEach(([ta,tb])=>{ const a = ownerForTeam(year,ta), b = ownerForTeam(year,tb); if(a&&b) games.push({w:w.w,a,b}); }));
  const mean = {}, sd = {}, lsd = leagueScoreStdDev(year);
  owners.forEach(o=>{ mean[o] = teamBaseMean(o,year); sd[o] = teamScoreStdDev(o,year)||lsd; });
  const base = {}; computeCurrentStandings(year).forEach(r=>{ base[r.owner] = {w:r.w,l:r.l,pf:r.pf}; });
  owners.forEach(o=>{ if(!base[o]) base[o] = {w:0,l:0,pf:0}; });
  const common = opts.common || (()=>{ const z = new Float32Array(sims*games.length*2); for(let i=0;i<z.length;i++) z[i] = randNormal(0,1); return z; })();
  const acc = {}; owners.forEach(o=>{ acc[o] = {playoff:0,bye:0,semi:0,final:0,title:0,wins:0}; });
  const trackIdx = opts.trackWeek!=null ? games.map((g,i)=>g.w===opts.trackWeek?i:-1).filter(i=>i>=0) : [];
  const cond = {}; if(trackIdx.length) owners.forEach(o=>{ cond[o] = trackIdx.map(()=>[[0,0],[0,0]]); });
  const spots = Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, owners.length);
  for(let s=0;s<sims;s++){
    const rec = {}; owners.forEach(o=>{ rec[o] = {w:base[o].w, l:base[o].l, pf:base[o].pf}; });
    const won = [];
    games.forEach((g,i)=>{
      const lv = liveScores(year, g.w, g.a, g.b), k = (s*games.length+i)*2;
      const sa = lv ? lv[0] : Math.max(30, mean[g.a]+(offs[g.a]||0)+common[k]*sd[g.a]), sb = lv ? lv[1] : Math.max(30, mean[g.b]+(offs[g.b]||0)+common[k+1]*sd[g.b]);
      rec[g.a].pf += sa; rec[g.b].pf += sb;
      if(sa>sb){ rec[g.a].w++; rec[g.b].l++; won[i] = 0; } else { rec[g.b].w++; rec[g.a].l++; won[i] = 1; } });
    const q = selectPlayoffQualifiers(rec, spots);
    q.forEach(o=>{ acc[o].playoff++; });
    owners.forEach(o=>{ acc[o].wins += rec[o].w; });
    if(trackIdx.length) owners.forEach(o=>{ const hit = q.includes(o)?1:0; trackIdx.forEach((gi,j)=>{ const c = cond[o][j][won[gi]]; c[0]+=hit; c[1]++; }); });
    if(q[0]) acc[q[0]].bye++;
    if(q.length===7){
      const win = (a,b,r)=>{ const hi = q.indexOf(a)<q.indexOf(b), A = hi?a:b, B = hi?b:a;   // A is the higher seed
        const real = livePlayoffWinner(A,B,r); if(real) return real;
        return Math.max(30, mean[A]+(offs[A]||0)+5+randNormal(0,1)*sd[A]) >= Math.max(30, mean[B]+(offs[B]||0)+randNormal(0,1)*sd[B]) ? A : B; };
      const w45 = win(q[3],q[4],0), w27 = win(q[1],q[6],0), w36 = win(q[2],q[5],0);
      const semi = [q[0],w45,w27,w36]; semi.forEach(o=>{ acc[o].semi++; });
      const f1 = win(q[0],w45,1), f2 = win(w27,w36,1); acc[f1].final++; acc[f2].final++;
      acc[win(f1,f2,2)].title++;
    } else if(q.length){ const c = simulateBracket(q, mean, sd, lsd); if(c) acc[c].title++; }
  }
  const rows = {}; owners.forEach(o=>{ const a = acc[o]; rows[o] = {playoff:a.playoff/sims, bye:a.bye/sims, semi:a.semi/sims, final:a.final/sims, title:a.title/sims, wins:a.wins/sims}; });
  return {rows, cond, games, trackIdx, common, sims};
}
let _ssCache = null;
function seasonSimCached(year, trackWeek){
  const L = liveData(), key = year+':'+(L&&L.asOf)+':'+trackWeek+':'+(MATCHUPS[year]||[]).length;
  return (_ssCache && _ssCache.key===key) ? _ssCache.v : (_ssCache = {key, v: seasonSim(year,{sims:6000, trackWeek})}).v;
}
function regularSeasonOpen(year){
  const played = (MATCHUPS[year]||[]).filter(w=>!w.playoff).length, total = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).length;
  return total>0 && played<total;
}

// ---- rooting guide ----
function rootingGuideHtml(year){
  if(!regularSeasonOpen(year)) return '<p class="note">The regular season is over. The bracket above is set.</p>';
  const nx = modelNextWeek(year); if(!nx) return '';
  const sim = seasonSimCached(year, nx.week), games = sim.trackIdx.map(i=>sim.games[i]);
  const rows = Object.keys(sim.rows).map(o=>({o, p:sim.rows[o].playoff})).filter(r=>r.p>0.01 && r.p<0.99).sort((a,b)=>b.p-a.p);
  if(!rows.length) return '<p class="note">Every spot is settled or out of reach, so there is nothing left to root for.</p>';
  const items = rows.map(r=>{
    const moves = games.map((g,j)=>{ const c = sim.cond[r.o][j], pa = c[0][1]?c[0][0]/c[0][1]:null, pb = c[1][1]?c[1][0]/c[1][1]:null; if(pa==null||pb==null) return null;
      const d = pa-pb, win = d>=0?g.a:g.b, lose = d>=0?g.b:g.a, own = g.a===r.o||g.b===r.o;
      return {d:Math.abs(d), t: own ? (win===r.o?`Win your game against ${currentTeamName(lose)}`:`Lose to ${currentTeamName(win)}`) : `${currentTeamName(win)} over ${currentTeamName(lose)}`, own:own&&win!==r.o}; })
      .filter(m=>m && m.d>=0.03).sort((a,b)=>b.d-a.d).slice(0,3);
    return `<tr><td class="team-name">${currentTeamName(r.o)}</td><td class="num-cell">${livePctText(r.p)}</td><td>${moves.length?moves.map(m=>`${m.t} <b>(+${(m.d*100).toFixed(0)})</b>`).join('<br>'):'Nothing this week moves it more than 3 points'}</td></tr>`; }).join('');
  return `${asOfHtml()}<p class="note" style="margin:0 0 8px">Week ${nx.week}${nx.live?', live':''}. The games that swing each team's playoff odds the most, with how many points of odds the result is worth.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Playoffs</th><th>Root for</th></tr></thead><tbody>${items}</tbody></table></div>`;
}

// ---- championship path ----
function championshipPathHtml(year){
  const nx = modelNextWeek(year), sim = seasonSimCached(year, nx?nx.week:null);
  const rows = Object.keys(sim.rows).map(o=>({o, ...sim.rows[o]})).filter(r=>r.playoff>0.0005).sort((a,b)=>b.title-a.title||b.playoff-a.playoff);
  const cell = v => `<td class="num-cell">${livePctText(v)}</td>`;
  return `${asOfHtml()}<div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Playoffs</th><th class="num-cell">Bye</th><th class="num-cell">Semifinal</th><th class="num-cell">Final</th><th class="num-cell">Title</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td>${cell(r.playoff)}${cell(r.bye)}${cell(r.semi)}${cell(r.final)}${cell(r.title)}</tr>`).join('')}</tbody></table></div>`;
}

// ---- playoff odds over the season ----
function oddsSeasonPoints(year){
  const H = (typeof ODDS_HISTORY!=='undefined' && ODDS_HISTORY[year]) || {}, G = (typeof ODDS_LOG!=='undefined' && ODDS_LOG[year]) || {};
  const pts = [], weeks = [...new Set([...Object.keys(H),...Object.keys(G)].map(Number))].sort((a,b)=>a-b);
  weeks.forEach(w=>{
    (G[w]||[]).forEach(e=>pts.push({label:`Wk ${w} ${liveStamp(e.t).replace(/^\w+, \w+ \d+, /,'')}`, p:e.p, c:e.c}));
    if(H[w]){ const p = {}, c = {}; Object.keys(H[w]).forEach(o=>{ p[o] = H[w][o].p; c[o] = H[w][o].t; }); pts.push({label:`After wk ${w}`, p, c}); } });
  return pts;
}
function oddsSeasonSectionHtml(year){
  const pts = oddsSeasonPoints(year);
  return `<div class="chart-toolbar"><select id="oddsSeasonMetric" aria-label="Odds to show"><option value="p">Playoff odds</option><option value="c">Title odds</option></select></div>
    <div class="chart-wrap" style="height:380px"><canvas id="chartOddsSeason" role="img" aria-label="Playoff odds for each team over the season"></canvas></div>
    <p class="note" style="margin:6px 0 0">${pts.length>1?'One point after each week and after each live scrape.':'Starts with one saved point; a new point is added after each week and each live scrape, so the lines fill in as the season goes.'}</p>`;
}
let _oddsSeasonChart = null;
function mountOddsSeason(year){
  const canvas = document.getElementById('chartOddsSeason'); if(!canvas || typeof Chart==='undefined') return;
  const pts = oddsSeasonPoints(year), pick = document.getElementById('oddsSeasonMetric');
  const draw = ()=>{ const m = pick.value, owners = allOwnerIdsSorted().filter(o=>o!=='rm2' && pts.some(p=>p[m]&&p[m][o]!=null));
    if(_oddsSeasonChart) _oddsSeasonChart.destroy();
    _oddsSeasonChart = new Chart(canvas,{type:'line', data:{labels:pts.map(p=>p.label), datasets:owners.map(o=>{ const c = ownerColor(o);
      return {label:currentTeamName(o), data:pts.map(p=>p[m]&&p[m][o]!=null?Math.round(p[m][o]*1000)/10:null), borderColor:c, backgroundColor:c, borderWidth:2, pointRadius:pts.length<4?4:2, tension:.15}; })},
      options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'nearest',intersect:false},plugins:{datalabels:{display:false},legend:{position:'bottom',labels:{boxWidth:10,font:{size:11}}}},
        scales:{y:{min:0,max:100,title:{display:true,text:m==='p'?'Playoff odds, %':'Title odds, %'}},x:{ticks:{maxRotation:60,autoSkip:true}}}}}); };
  pick.onchange = draw; draw();
}

// ---- Playoffs page fill-in ----
function playoffExtrasHtml(year){
  return `<div id="jump-rooting" class="section-title" style="margin-top:24px">Rooting Guide <span class="sub">which other games help or hurt</span></div><div id="rootingBody"><p class="note">Loading&hellip;</p></div>
    <div id="jump-path" class="section-title" style="margin-top:24px">Championship Path <span class="sub">odds to reach each round</span></div><div id="pathBody"><p class="note">Loading&hellip;</p></div>
    <div id="jump-oddsseason" class="section-title" style="margin-top:24px">Odds Over the Season <span class="sub">${year}</span></div><div id="oddsSeasonBody">${oddsSeasonSectionHtml(year)}</div>`;
}
function mountPlayoffExtras(){
  const r = document.getElementById('rootingBody'); if(!r) return;
  const year = liveYear();
  setTimeout(()=>{ try{ r.innerHTML = rootingGuideHtml(year); document.getElementById('pathBody').innerHTML = championshipPathHtml(year); }catch(e){ r.innerHTML = '<p class="note">The guide could not load.</p>'; console.error(e); } }, 20);
  try{ mountOddsSeason(year); }catch(e){ console.error(e); }
}

// ---- bracket in motion ----
// Seeds for the field: the real one once it is on file, otherwise the regular-season standings if every game is played.
function motionSeeds(year){
  if(PLAYOFF_QUALIFIERS[year] && PLAYOFF_QUALIFIERS[year].length===7) return PLAYOFF_QUALIFIERS[year];
  if(regularSeasonOpen(year)) return null;
  const rec = {}; computeCurrentStandings(year).forEach(r=>{ rec[r.owner] = {w:r.w,l:r.l,pf:r.pf}; });
  const q = selectPlayoffQualifiers(rec, CURRENT_SEASON_PLAYOFF_SPOTS); return q.length===7 ? q : null;
}
// Score and state of a playoff pairing: final from MATCHUPS, live from LIVE, otherwise a pregame line.
function motionPair(year, a, b, roundIdx, first){
  const week = first+roundIdx, bonus = (liveData()&&liveData().homeBonus) ? 0 : 5;
  const done = (MATCHUPS[year]||[]).find(w=>w.w===week && w.playoff);
  if(done) for(const g of done.g){ const x = ownerForTeam(year,g[0]), y = ownerForTeam(year,g[2]);
    if((x===a&&y===b)||(x===b&&y===a)){ const sa = x===a?g[1]:g[3], sb = x===a?g[3]:g[1]; return {state:'final', sa, sb, winner: sa+bonus>=sb?a:b}; } }
  const L = liveState(year);
  if(L && L.week===week) for(const g of L.games){ const x = ownerForTeam(year,g.a), y = ownerForTeam(year,g.b);
    if((x===a&&y===b)||(x===b&&y===a)){ const v = projLiveGame(year, week, g), pa = v.a===a?v.pa:1-v.pa; const sa = v.a===a?g.aPts:g.bPts, sb = v.a===a?g.bPts:g.aPts;
      const over = g.aLeft+g.bLeft===0; return {state: over?'final':'live', sa, sb, pa, winner: over ? (sa>=sb?a:b) : null}; } }
  const A = projTeamCached(year, week, a), B = projTeamCached(year, week, b), sdv = Math.sqrt(projSd(year,week,a)**2+projSd(year,week,b)**2);
  return {state:'pre', pa: projPhi((A.proj+bonus-B.proj)/sdv), winner:null};
}
function motionBracketHtml(year, q){
  const reg = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).map(w=>w.w), first = Math.max(...reg)+1;
  const rec = {}; computeCurrentStandings(year).forEach(r=>{ rec[r.owner] = r; });
  const seed = o => q.indexOf(o)+1;
  const pair = (a,b,r)=>{ const hi = q.indexOf(a)<q.indexOf(b), A = hi?a:b, B = hi?b:a; return {A,B,res:motionPair(year,A,B,r,first)}; };
  const row = (o, p, side)=>{ if(!o) return '<div class="tr"><span class="tbd">To be decided</span></div>';
    const r = p.res, mine = o===p.A, sc = r.state==='pre' ? null : (mine?r.sa:r.sb), pr = r.state==='final' ? null : (r.pa==null?null:(mine?r.pa:1-r.pa));
    const win = r.winner===o, lose = r.winner && r.winner!==o;
    return `<div class="tr" style="${win?'background:rgba(176,138,60,.14)':''}${lose?'opacity:.55':''}"><span class="sd">${seed(o)}</span>${teamIcon(o,40)}<div><div class="nm">${currentTeamName(o)}</div><div class="rc">${rec[o]?rec[o].w+'-'+rec[o].l:''}${r.state==='live'?' &middot; live':r.state==='final'?' &middot; final':''}</div></div>
      <span class="od">${sc!=null?sc.toFixed(1):''}${sc!=null&&pr!=null?'<small style="font-size:12px;margin-left:8px;color:var(--muted)">'+livePctText(pr)+'</small>':(pr!=null?livePctText(pr):'')}</span></div>`; };
  const box = (x,y,p)=>`<div class="bx" style="left:${x}px;top:${y}px">${row(p.A,p)}${row(p.B,p)}</div>`;
  const tbd = t=>`<div class="tr"><span class="tbd">${t}</span></div>`;
  const bye = `<div class="bx" style="left:0;top:68px"><div class="tr"><span class="sd">1</span>${teamIcon(q[0],40)}<div><div class="nm">${currentTeamName(q[0])}</div><div class="rc">${rec[q[0]]?rec[q[0]].w+'-'+rec[q[0]].l:''} &middot; first-round bye</div></div></div></div>`;
  const p45 = pair(q[3],q[4],0), p27 = pair(q[1],q[6],0), p36 = pair(q[2],q[5],0);
  const w = p => p.res.winner;
  const s1 = (w(p45)) ? pair(q[0], w(p45), 1) : null, s2 = (w(p27)&&w(p36)) ? pair(w(p27), w(p36), 1) : null;
  const semi = (p, a, b)=> p ? box(375, a, p) : `<div class="bx" style="left:375px;top:${a}px">${tbd(b[0])}${tbd(b[1])}</div>`;
  const fin = (s1&&s2&&w(s1)&&w(s2)) ? pair(w(s1), w(s2), 2) : null;
  const champ = fin && w(fin);
  return bracketFrame(first, `${bye}${box(0,168,p45)}${box(0,378,p27)}${box(0,618,p36)}
    ${semi(s1,148,['Seed 1','Winner of 4 vs 5'])}${semi(s2,526,['Winner of 2 vs 7','Winner of 3 vs 6'])}
    ${fin ? box(750,360,fin) : `<div class="bx" style="left:750px;top:360px">${tbd('Semifinal winner, top half')}${tbd('Semifinal winner, bottom half')}</div>`}
    ${champ?`<div style="position:absolute;left:750px;top:610px;width:330px;text-align:center;font:italic 700 22px var(--f-title);color:var(--gold-deep)">Champion: ${currentTeamName(champ)}</div>`:''}`);
}
// One frame for every 7-team bracket on the site (Playoffs page, projected and in motion): the
// stylesheet, connector lines, and round headers. Callers pass only the boxes.
function bracketFrame(first, boxes){
  const join = (x1,y1,x2,y2)=>`<path d="M${x1} ${y1}H${(x1+x2)/2}V${y2}H${x2}" fill="none" style="stroke:var(--gold)" stroke-width="2"/>`;
  const rounds = ['First Round','Semifinals','Championship'].map((t,i)=>`<div class="rh" style="left:${i*375}px"><b>${t}</b><span>Week ${first+i}</span></div>`).join('');
  return `${bracketCss()}<div class="bk-wrap"><div class="bk"><svg class="l" width="1080" height="760">${join(330,103,375,183)}${join(330,236,375,249)}${join(330,446,375,561)}${join(330,686,375,627)}${join(705,216,750,395)}${join(705,594,750,461)}</svg>${rounds}${boxes}</div></div>`;
}
function bracketCss(){ return `<style>
    .bk-wrap{overflow-x:auto;padding-bottom:8px}.bk{position:relative;width:1080px;height:760px;margin:0 auto;zoom:.74}.bk svg.l{position:absolute;inset:0}
    .bk .bx{position:absolute;width:330px;background:linear-gradient(#fff,var(--panel2));border:1px solid var(--line);border-top:4px solid var(--gold);box-shadow:0 3px 10px rgba(0,0,0,.08)}
    .bk .tr{height:66px;display:flex;align-items:center;gap:10px;padding:0 14px;border-top:1px solid var(--line)}.bk .tr:first-child{border-top:0}
    .bk .sd{width:12px;font:700 14px var(--f-body);color:var(--gold-deep)}.bk .nm{font:italic 700 16px var(--f-title);line-height:1.2;white-space:nowrap}
    .bk .rc{font-size:12px;color:#6B6B6B}.bk .od{margin-left:auto;font:700 18px var(--f-body);color:var(--gold)}.bk .tbd{font-size:14px;color:#6B6B6B;padding-left:22px}
    .bk .rh{position:absolute;top:0;width:330px;text-align:center}.bk .rh b{display:block;font:italic 700 24px var(--f-title);color:var(--gold-deep)}
    .bk .rh span{font:700 11px var(--f-body);letter-spacing:.14em;color:var(--gold);text-transform:uppercase}</style>`; }

// ---- Schedule Swing: the opponents you drew, not your own scores ----
const _swing = {};
function swingSeason(id, year){
  const k = id+':'+year+':'+(MATCHUPS[year]||[]).length; if(_swing[k]) return _swing[k];
  const g = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(wk=>{
    const scores = []; wk.g.forEach(x=>{ scores.push(x[1], x[3]); });
    wk.g.forEach(([a,sa,b,sb])=>{
      const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b); let me, opp;
      if(oa===id){ me = sa; opp = sb; } else if(ob===id){ me = sb; opp = sa; } else return;
      const others = (scores.reduce((x,y)=>x+y,0)-me)/(scores.length-1);
      g.push({me, opp, others, win: me>opp?1:0, vsAvg: me>others?1:0}); }); });
  if(!g.length) return _swing[k] = null;
  const m = f => g.reduce((a,x)=>a+f(x),0);
  return _swing[k] = {id, year, n:g.length, w:m(x=>x.win), vsAvg:m(x=>x.vsAvg), opp:m(x=>x.opp)/g.length, avg:m(x=>x.others)/g.length};
}
function swingData(){
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b), rows = [], career = {};
  years.forEach(y=>ownersForYears([y]).forEach(id=>{ if(id==='rm2') return; const s = swingSeason(id,y); if(!s) return;
    const sw = s.w - s.vsAvg; rows.push({...s, swing:sw, sos:s.opp-s.avg});
    const c = career[id] || (career[id] = {id, by:{}, total:0}); c.by[y] = sw; c.total += sw; }));
  return {years, rows, career:Object.values(career).sort((a,b)=>b.total-a.total)};
}
function swingSectionHtml(){
  const d = swingData(), live = currentSeasonInProgressYear(), yr = y=>y===live?`${y}*`:y;
  const cell = (v,bold)=> v==null?'<td class="num-cell">&mdash;</td>':`<td class="num-cell ${v<0?'luck-neg':v>0?'luck-pos':''}">${bold?'<b>':''}${v>0?'+':''}${v}${bold?'</b>':''}</td>`;
  const board = (title, list)=>`<div style="flex:1;min-width:300px"><h3 style="margin:0 0 6px">${title}</h3><div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Season</th><th class="num-cell">Record</th><th class="num-cell">Opp. PPG</th><th class="num-cell">Avg. opp.</th><th class="num-cell">Swing</th></tr></thead><tbody>
    ${list.map(s=>`<tr><td class="team-name">${currentTeamName(s.id)}</td><td class="num-cell">${yr(s.year)}</td><td class="num-cell">${s.w}-${s.n-s.w}</td><td class="num-cell">${s.opp.toFixed(1)}</td><td class="num-cell">${s.avg.toFixed(1)}</td>${cell(s.swing)}</tr>`).join('')}</tbody></table></div></div>`;
  const hard = d.rows.slice().sort((a,b)=>a.swing-b.swing||b.sos-a.sos).slice(0,5), soft = d.rows.slice().sort((a,b)=>b.swing-a.swing||a.sos-b.sos).slice(0,5);
  return `<div id="jump-swing" class="section-title" style="margin-top:28px">Schedule Swing <span class="sub">wins gained or lost to the opponents you drew; regular season only</span></div>
    <p style="margin:0 0 14px">Each week your score is held against the average of the other eleven teams' scores. <b>Swing</b> is your actual wins minus the wins you would have had against that average opponent. Positive means the schedule handed you wins; negative means it took them away. This is about the opponents, so it is separate from Luck, which is about your own scores.</p>
    <h3 style="margin:0 0 6px">Career total</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th>${d.years.map(y=>`<th class="num-cell">${yr(y)}</th>`).join('')}<th class="num-cell">Career</th></tr></thead><tbody>
      ${d.career.map(c=>`<tr><td class="team-name">${currentTeamName(c.id)}</td>${d.years.map(y=>cell(c.by[y])).join('')}${cell(c.total,true)}</tr>`).join('')}</tbody></table></div>
    ${live?`<p style="margin:6px 0 0;font-size:12px;color:var(--muted)">*${live} is still being played, so its numbers can move.</p>`:''}
    <div style="display:flex;flex-wrap:wrap;gap:20px;margin:20px 0 28px">${board('Hardest draws',hard)}${board('Softest draws',soft)}</div>`;
}

// ---- Tough Beats and Closest Finishes ----
function toughBeatData(){
  const out = [];
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).forEach(y=>{
    if(!PLAYER_SCORES[y]) return;
    (MATCHUPS[y]||[]).filter(w=>!w.playoff && w.w>=4).forEach(wk=>{
      (projWeek(y, wk.w)||[]).forEach(g=>{ if(g.actualA==null||g.actualA===g.actualB) return;
        const aWon = g.actualA>g.actualB, loser = aWon?g.b:g.a, winner = aWon?g.a:g.b, pLoser = aWon?1-g.pa:g.pa;
        out.push({y, w:wk.w, loser, winner, p:pLoser, ls:aWon?g.actualB:g.actualA, ws:aWon?g.actualA:g.actualB}); }); }); });
  return out;
}
function toughBeatsHtml(){
  const all = toughBeatData(), lost = all.filter(x=>x.p>=0.5);
  const top = lost.slice().sort((a,b)=>b.p-a.p).slice(0,15), by = {};
  all.forEach(x=>{ const r = by[x.loser] || (by[x.loser] = {o:x.loser, n:0, exp:0}); if(x.p>=0.58){ r.n++; } r.exp += x.p; });
  const list = Object.values(by).sort((a,b)=>b.n-a.n||b.exp-a.exp);
  return `<p class="note" style="margin:0 0 10px">A tough beat is a loss as the model's favorite: projected lineup and win probability from before the game, weeks 4 and later. Counted when the model gave the loser 58% or better.</p>
    <h3 style="margin:0 0 6px">Biggest favorites that lost</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Season</th><th class="num-cell">Week</th><th>Loser</th><th class="num-cell">Win prob.</th><th class="num-cell">Score</th><th>Beaten by</th></tr></thead><tbody>
    ${top.map(x=>`<tr><td>${x.y}</td><td class="num-cell">${x.w}</td><td class="team-name">${currentTeamName(x.loser)}</td><td class="num-cell">${pct0(x.p)}</td><td class="num-cell">${x.ls.toFixed(1)}&ndash;${x.ws.toFixed(1)}</td><td>${currentTeamName(x.winner)}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin:18px 0 6px">By team, every season</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Tough beats</th></tr></thead><tbody>${list.map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td><td class="num-cell">${r.n}</td></tr>`).join('')}</tbody></table></div>`;
}
function closestGames(year){
  const out = [];
  (MATCHUPS[year]||[]).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>out.push({y:year, w:wk.w, playoff:!!wk.playoff, a, b, sa, sb, d:Math.abs(sa-sb)})));
  return out;
}
function closestHtml(){
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a), y = years[0], cur = closestGames(y), weeks = [...new Set(cur.map(x=>x.w))].sort((a,b)=>b-a);
  const row = x => { const aw = x.sa>x.sb; return `<tr><td>${x.y}${x.playoff?' (playoffs)':''}</td><td class="num-cell">${x.w}</td><td class="team-name">${currentTeamName(ownerForTeam(x.y,aw?x.a:x.b))}</td><td class="num-cell">${Math.max(x.sa,x.sb).toFixed(2)}&ndash;${Math.min(x.sa,x.sb).toFixed(2)}</td><td>${currentTeamName(ownerForTeam(x.y,aw?x.b:x.a))}</td><td class="num-cell">${x.d.toFixed(2)}</td></tr>`; };
  const head = '<thead><tr><th>Season</th><th class="num-cell">Week</th><th>Winner</th><th class="num-cell">Score</th><th>Loser</th><th class="num-cell">Margin</th></tr></thead>';
  const wk = w => cur.filter(x=>x.w===w).sort((a,b)=>a.d-b.d)[0];
  const allT = years.flatMap(closestGames).sort((a,b)=>a.d-b.d).slice(0,10), seasonT = cur.slice().sort((a,b)=>a.d-b.d).slice(0,5);
  return `<h3 style="margin:0 0 6px">Closest finish of the week</h3>
    <div class="table-wrap"><table class="table-compact">${head}<tbody>${weeks.slice(0,6).map(w=>row(wk(w))).join('')}</tbody></table></div>
    <h3 style="margin:18px 0 6px">Closest of ${y}</h3><div class="table-wrap"><table class="table-compact">${head}<tbody>${seasonT.map(row).join('')}</tbody></table></div>
    <h3 style="margin:18px 0 6px">Closest ever</h3><div class="table-wrap"><table class="table-compact">${head}<tbody>${allT.map(row).join('')}</tbody></table></div>`;
}
function beatsSectionsHtml(){
  const sec = (id, title, sub) => `<div id="${id}" class="section-title" style="margin-top:28px">${title} <span class="sub">${sub}</span></div><div id="${id}-body" class="model-body"><p class="note">Loading&hellip;</p></div>`;
  return sec('jump-toughbeats','Tough Beats','losses as the favorite') + sec('jump-closest','Closest Finishes','by week, season and all time');
}
Object.assign(MODEL_MOUNTS, {
  'jump-toughbeats': body=>{ body.innerHTML = toughBeatsHtml(); },
  'jump-closest': body=>{ body.innerHTML = closestHtml(); }
});

/* ---- All-time strength: one Elo line per owner across every regular-season week on record ---- */
let _strHi = null;
function strengthSeries(){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).filter(y=>(MATCHUPS[y]||[]).some(w=>!w.playoff && w.g.some(g=>g[1]>0||g[3]>0)));
  const pts = []; // {year, week, r:{id:rating}}
  years.forEach(y=>{
    const wks = MATCHUPS[y].filter(w=>!w.playoff && w.g.some(g=>g[1]>0||g[3]>0)).map(w=>w.w).sort((a,b)=>a-b);
    wks.forEach(w=>pts.push({year:y, week:w, r:computeEloRatingsThrough(y,w)}));
  });
  return {ids, years, pts};
}
function strengthChartHtml(){
  const S = strengthSeries(); if(S.pts.length<2) return '<p class="note">Not enough games yet.</p>';
  const W = 1000, H = 420, L = 44, R = 150, T = 16, B = 30;
  let lo = Infinity, hi = -Infinity;
  S.pts.forEach(p=>S.ids.forEach(id=>{ const v = p.r[id]; if(v<lo) lo = v; if(v>hi) hi = v; }));
  lo = Math.floor(lo/5)*5; hi = Math.ceil(hi/5)*5;
  const X = i=>L + i*(W-L-R)/(S.pts.length-1), Y = v=>T + (hi-v)*(H-T-B)/(hi-lo);
  const grid = []; for(let v=lo; v<=hi; v+=5) grid.push(`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v===100?'#999':'#ddd'}" ${v===100?'stroke-dasharray="4 3"':''}/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="#666">${v}</text>`);
  const marks = []; let prev = null;
  S.pts.forEach((p,i)=>{ if(p.year!==prev){ marks.push(`<line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${H-B}" stroke="#bbb" stroke-dasharray="2 3"/><text x="${X(i)+4}" y="${H-10}" font-size="12" fill="#444">${p.year}</text>`); prev = p.year; } });
  const order = S.ids.slice().sort((a,b)=>S.pts[S.pts.length-1].r[b]-S.pts[S.pts.length-1].r[a]);
  const lines = order.map(id=>{
    const on = !_strHi || _strHi===id, d = S.pts.map((p,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(p.r[id]).toFixed(1)}`).join('');
    return `<path d="${d}" fill="none" stroke="${ownerColor(id)}" stroke-width="${_strHi===id?3.5:2}" opacity="${on?1:0.12}"/>`;
  }).join('');
  // End labels, nudged apart so neighbours stay readable.
  let lastY = -99;
  const labels = order.map(id=>{
    let y = Y(S.pts[S.pts.length-1].r[id]); if(y-lastY<13) y = lastY+13; lastY = y;
    const on = !_strHi || _strHi===id;
    return `<text x="${W-R+6}" y="${y+4}" font-size="12" fill="${ownerColor(id)}" opacity="${on?1:0.25}" style="cursor:pointer" onclick="strengthHi('${id}')">${currentTeamName(id)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Elo strength by owner across every season" style="max-width:${W}px;display:block">${grid.join('')}${marks.join('')}${lines}${labels}</svg>`;
}
function strengthHi(id){ _strHi = (_strHi===id) ? null : id; const el = document.getElementById("strengthWrap"); if(el) el.innerHTML = strengthChartHtml() + strengthChips(); }
function strengthChips(){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return `<div class="chart-toolbar" style="margin-top:8px">${ids.map(id=>`<button type="button" class="toggle-btn${_strHi===id?' active':''}" onclick="strengthHi('${id}')">${currentTeamName(id)}</button>`).join('')}</div>`;
}
function strengthSectionHtml(){
  return `<div id="jump-strength" class="section-title" style="margin-top:28px">All-Time Strength <span class="sub">Elo rating after every regular-season week, all seasons</span></div>
    <p style="margin:0 0 10px">Every owner starts at 100. Winning raises a rating, and beating a strong team raises it more; big margins count a little extra. A third of each rating is pulled back toward 100 between seasons. Click a name to follow one line.</p>
    <div id="strengthWrap">${strengthChartHtml()}${strengthChips()}</div>`;
}
