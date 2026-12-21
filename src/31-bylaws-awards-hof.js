/* ============ PAGE: BYLAWS ============ */
function pageGlossary(){
  const terms = GLOSSARY.slice().sort((a,b)=>a.term.replace(/<[^>]*>/g,"").localeCompare(b.term.replace(/<[^>]*>/g,"")));
  const letters = [...new Set(terms.map(g=>g.term.replace(/[^A-Za-z]/g,"").charAt(0).toUpperCase()))];
  return `<div class="section-title" style="margin-top:6px">Glossary <span class="sub">${terms.length} terms</span></div>
  <input type="text" id="glossFilter" class="gloss-filter" placeholder="Filter terms..." autocomplete="off" oninput="filterGlossary(this.value)">
  <div class="gloss-letters">${letters.map(l=>`<a href="#" onclick="document.getElementById('gl-${l}').scrollIntoView({behavior:'smooth',block:'start'});return false;">${l}</a>`).join("")}</div>
  <div class="card gloss-card">${terms.map(g=>{const L=g.term.replace(/[^A-Za-z]/g,"").charAt(0).toUpperCase();return `<div class="gloss-item" data-slug="${g.term.replace(/<[^>]*>/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}" ${terms.find(x=>x.term.replace(/[^A-Za-z]/g,"").charAt(0).toUpperCase()===L)===g?`id="gl-${L}"`:""} data-t="${(g.term+" "+g.def).replace(/<[^>]*>/g,"").replace(/"/g,"").toLowerCase()}"><div class="gloss-term">${g.term}</div><div class="note gloss-def">${g.def}</div></div>`}).join("")}</div>`;
}
function filterGlossary(q){
  q = (q||"").trim().toLowerCase();
  document.querySelectorAll(".gloss-item").forEach(el=>{ el.style.display = !q || el.dataset.t.includes(q) ? "" : "none"; });
}
function pageBylaws(){
  return `<div class="section-title" style="margin-top:6px">League Bylaws</div>${renderRefSection('bylaws')}`;
}

/* ============ SEASON AWARDS, HALL OF FAME, ACHIEVEMENTS ============ */
let _awardsYear = null, _hofView = "awards", _hofShow = "active";
function hofSetShow(k){ _hofShow = k; window._hofTouched = true; renderPage(); }
const HOF_CFG = {classSize:3, waitYears:3, minScore:85, minSeasons:5, starterSeasonMinStarts:6, posFactor:{K:0.75}, weights:{points:.35, war:.15, titles:.2, longevity:.2, playoffs:.1}};
function awardsYears(){ return [...new Set([...Object.keys(SEASONS), ...Object.keys(MATCHUPS)].map(Number))].sort((a,b)=>b-a); }
const nmOwner = id=>{ try{ return currentTeamName(id); }catch(e){ return id; } };

function computeSeasonAwards(year){
  const games = (MATCHUPS[year]||[]);
  if(!games.length) return null;
  const reg = games.filter(w=>!w.playoff);
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2" && seasonTotalsFromGames(id,year));
  const rec = {}; owners.forEach(id=>{ rec[id] = seasonTotalsFromGames(id,year); });
  const finalRank = {}; (SEASONS[year]||[]).forEach(s=>{ finalRank[s.rank] = s.owner; });
  const champ = (CHAMPIONS.find(c=>c.year===year)||{}).owner || null;
  const complete = !!champ;
  const byRecord = (a,b)=>(rec[b].w-rec[a].w)||(rec[b].pf-rec[a].pf);
  const sorted = owners.slice().sort(byRecord);
  const A = {year, complete, champ};
  // runner-up from the title game flag
  let runnerUp = null;
  games.filter(w=>w.playoff).forEach(w=>w.g.forEach(g=>{ if(g[4]){ const a=ownerForTeam(year,g[0]), b=ownerForTeam(year,g[2]); runnerUp = (g[1]>g[3] ? b : a); } }));
  A.runnerUp = runnerUp;
  A.topSeed = sorted[0];
  A.loser = complete && finalRank[12] && owners.includes(finalRank[12]) ? finalRank[12] : (complete ? sorted[sorted.length-1] : null);
  A.scoringChamp = owners.slice().sort((a,b)=>rec[b].pf-rec[a].pf)[0];
  A.bestDefense = owners.slice().sort((a,b)=>rec[a].pa-rec[b].pa)[0];
  // best single weeks, blowout, closest game
  let top=null, blow=null, close=null;
  reg.forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{
    [[tA,sA,tB,sB],[tB,sB,tA,sA]].forEach(([t1,s1,t2,s2])=>{ if(ownerForTeam(year,t1)!=="rm2" && (!top || s1>top.s)) top = {team:t1,s:s1,opp:t2,os:s2,wk:w.w}; });
    const m = Math.abs(sA-sB);
    if(!blow || m>blow.m) blow = {m, w:sA>sB?tA:tB, ws:Math.max(sA,sB), l:sA>sB?tB:tA, ls:Math.min(sA,sB), wk:w.w};
    if(sA!==sB && (!close || m<close.m)) close = {m, w:sA>sB?tA:tB, ws:Math.max(sA,sB), l:sA>sB?tB:tA, ls:Math.min(sA,sB), wk:w.w};
  }));
  A.topWeek = top; A.blowout = blow; A.closest = close;
  // luck
  const lucks = owners.map(id=>({id, luck:(luckRating(id,year)||{}).luck})).filter(x=>x.luck!=null).sort((a,b)=>b.luck-a.luck);
  A.luckiest = lucks[0]; A.unluckiest = lucks[lucks.length-1];
  // most improved: win% jump over the same owner's previous season
  const prev = (SEASONS[year-1]||[]);
  const imp = owners.map(id=>{ const p = prev.find(s=>s.owner===id); const g = rec[id].w+rec[id].l; if(!p || !g) return null; return {id, d: rec[id].w/g - p.w/(p.w+p.l), from:p.w+"-"+p.l, to:rec[id].w+"-"+rec[id].l}; }).filter(Boolean).sort((a,b)=>b.d-a.d);
  A.mostImproved = imp[0] || null;
  // players (from the WAR engine, which credits the starting owner)
  let W = null; try{ W = computeWar(); }catch(e){}
  if(W){
    const ps = W.players.filter(p=>p.year===year && p.reg.starts>0);
    ps.forEach(p=>{ p.regPts = p.weeks.filter(w=>w.br==='reg').reduce((s,w)=>s+w.pts,0); });
    const mxW = Math.max(1e-6,...ps.map(p=>p.reg.war)), mxP = Math.max(1e-6,...ps.map(p=>p.regPts));
    ps.forEach(p=>{ p.poy = p.reg.war/mxW + p.regPts/mxP; });
    A.mvp = ps.slice().sort((a,b)=>b.poy-a.poy)[0] || null;
    let bestGame = null;
    W.weekRows.forEach(r=>{ if(r.year===year && r.br==='reg' && (!bestGame || r.pts>bestGame.pts)) bestGame = r; });
    A.bestGame = bestGame;
  }
  return A;
}
function pageSeasonAwards(){
  const years = awardsYears();
  if(!_awardsYear || !years.includes(_awardsYear)) _awardsYear = years.find(y=>MATCHUPS[y] && MATCHUPS[y].length) || years[0];
  const A = computeSeasonAwards(_awardsYear);
  const sel = `<label class="note">Season <select onchange="_awardsYear=+this.value;renderPage()">${years.map(y=>`<option value="${y}" ${y===_awardsYear?"selected":""}>${y}</option>`).join("")}</select></label>`;
  if(!A) return `<div class="section-title">Season Awards</div>${sel}<p class="note">No games on record for ${_awardsYear}.</p>`;
  const ow = (id, y)=>`<span class="team-name">${nmOwner(id)}</span>`;
  const tm = (team, y)=>`<span class="team-name">${nmOwner(ownerForTeam(y||A.year, team)||team)}</span>`;
  const TIPS = {"League Champion":"Won the playoff bracket and the league title.","Regular-Season Champion":"Best regular-season record, with total points scored breaking ties.","Scoring Champion":"Most total points scored in the regular season.","Stingiest Defense":"Fewest points allowed in the regular season.","League Loser":"Worst regular-season finish, decided under Bylaws Article VI.","Luckiest Team":"Actual wins minus expected wins. A week counts as an expected win when the score is at or above that week's league average.","Unluckiest Team":"Fewest actual wins relative to expected wins, with the same expected-win measure.","Most Improved":"Biggest jump in win percentage over the same owner's previous season.","Best Week":"Highest single-team score of the regular season.","Biggest Blowout":"Largest margin of victory in a regular-season game.","Closest Finish":"Smallest margin of victory in a regular-season game.","Player of the Year":"Decided by regular-season WAR and points scored as a starter, weighted equally.","Best Player Game":"Highest single-game score by a player in a starting lineup."};
  const card = (title, who, line, tip)=>`<div class="aw-card" data-tip="${(tip||TIPS[title]||"").replace(/"/g,"&quot;")}"><div class="aw-title">${title} <span class="aw-i">&#9432;</span></div><div class="aw-who">${who}</div><div class="aw-line">${line||""}</div></div>`;
  const R = id=>{ const r = seasonTotalsFromGames(id, A.year); return r ? `${r.w}-${r.l}, ${r.pf.toFixed(1)} PF` : ""; };
  const cards = [];
  cards.push(card("League Champion", A.champ?ow(A.champ):"Not decided", A.champ?`Won the ${A.year} bracket${A.runnerUp?` over ${nmOwner(A.runnerUp)}`:""}`:"Playoffs have not finished"));
  cards.push(card("Regular-Season Champion", ow(A.topSeed), R(A.topSeed)+(A.complete?"":" (leader so far)")));
  cards.push(card("Scoring Champion", ow(A.scoringChamp), `${seasonTotalsFromGames(A.scoringChamp,A.year).pf.toFixed(1)} points, most in the league`));
  cards.push(card("Stingiest Defense", ow(A.bestDefense), `${seasonTotalsFromGames(A.bestDefense,A.year).pa.toFixed(1)} points allowed, fewest`, "Fewest points against in the regular season."));
  if(A.loser) cards.push(card("League Loser", ow(A.loser), R(A.loser)));
  if(A.luckiest) cards.push(card("Luckiest Team", ow(A.luckiest.id), `${A.luckiest.luck>=0?"+":""}${A.luckiest.luck.toFixed(1)} wins above expected`, "Actual wins minus the wins the team's scores earned on that season's bell curve. Negative means bad luck."));
  if(A.unluckiest) cards.push(card("Unluckiest Team", ow(A.unluckiest.id), `${A.unluckiest.luck.toFixed(1)} wins below expected`));
  if(A.mostImproved) cards.push(card("Most Improved", ow(A.mostImproved.id), `${A.mostImproved.from} to ${A.mostImproved.to} (${A.mostImproved.d>=0?"+":""}${(A.mostImproved.d*100).toFixed(0)} pts of win%)`));
  if(A.topWeek) cards.push(card("Best Week", tm(A.topWeek.team), `${A.topWeek.s.toFixed(1)} in Week ${A.topWeek.wk}`));
  if(A.blowout) cards.push(card("Biggest Blowout", tm(A.blowout.w), `${A.blowout.m.toFixed(1)}-pt win over ${nmOwner(ownerForTeam(A.year,A.blowout.l)||A.blowout.l)}, Week ${A.blowout.wk}`));
  if(A.closest) cards.push(card("Closest Finish", tm(A.closest.w), `Won by ${A.closest.m.toFixed(2)} over ${nmOwner(ownerForTeam(A.year,A.closest.l)||A.closest.l)}, Week ${A.closest.wk}`));
  if(A.mvp) cards.push(card("Player of the Year", `<span class="team-name">${A.mvp.name}</span> <span class="aw-pos">${A.mvp.pos}</span>`, `${A.mvp.reg.war.toFixed(1)} WAR and ${A.mvp.regPts.toFixed(1)} PF over ${A.mvp.reg.starts} starts`, "Decided by two things equally: regular-season WAR (value over a replacement player at his position) and points scored as a starter (PF). Each is measured against the season's best, and the two are added."));
  if(A.bestGame) cards.push(card("Best Player Game", `<span class="team-name">${A.bestGame.name}</span> <span class="aw-pos">${A.bestGame.pos}</span>`, `${A.bestGame.pts.toFixed(1)} pts, Week ${A.bestGame.wk} for ${nmOwner(A.bestGame.owner)}`));
  // The All-League First Team, the same lineup the Player Awards page and the season recap show (regular-season points, FLEX and D/ST included).
  let allLg = ''; try{ const T = paAllLeague(A.year)[0];
    const rows = ['QB','RB','WR','TE','FLEX','K','D/ST'].flatMap(k=>(T[k]||[]).filter(Boolean).map(p=>`<tr><td>${k}</td><td>${plLink(p.name,p.pos)}</td><td class="num-cell">${p.pts.toFixed(1)}</td><td class="num-cell">${p.ppg.toFixed(1)}</td><td>${paOwner(p)||'<span class="note">bench only</span>'}</td></tr>`));
    if(rows.length) allLg = `<div class="section-title minor" style="margin-top:22px">All-League First Team <span class="sub">top regular-season scorers by position</span></div>
    <div class="card" style="padding:10px 14px"><table class="table-compact"><thead><tr><th>Pos</th><th>Player</th><th class="num-cell">Points</th><th class="num-cell">Per game</th><th>Started for</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`; }catch(e){}
  return `<div class="section-title">${iconSvg('grade')}Season Awards <span class="sub">${A.year}${A.complete?"":" &middot; season in progress, awards show current leaders"}</span></div>
    <div style="margin-bottom:12px">${sel}</div>
    <div class="aw-grid">${cards.join("")}</div>${allLg}`;
}

// ---- Player Hall of Fame ----------------------------------------------------------------
let _hofCache = {}, _hofSort = {key:null, dir:-1}, _hofFrom = null, _hofTo = null, _hofPos = null;
function hofSetPos(ps){ _hofPos = ps || null; window._hofTouched = true; renderPage(); }
function hofSetRange(){ const f = +document.getElementById('hofFrom').value, t = +document.getElementById('hofTo').value; _hofFrom = Math.min(f,t); _hofTo = Math.max(f,t); window._hofTouched = true; renderPage(); }
function hofSort(k){ _hofSort = {key:k, dir:(_hofSort.key===k ? -_hofSort.dir : (k==='name'?1:-1))}; window._hofTouched = true; renderPage(); }
function hofYears(){ return Object.keys(PLAYER_SCORES).map(Number).filter(y=>Object.keys(PLAYER_SCORES[y]||{}).length).sort((a,b)=>a-b); }
// from/to limit the seasons that count: points, WAR, titles and starts only come from those seasons, and the
// Hall is judged as of the last season in the range.
function computeHallOfFame(from, to){
  const yrsAll = hofYears(); from = from || yrsAll[0]; to = to || yrsAll[yrsAll.length-1];
  const ckey = from+'-'+to; if(_hofCache[ckey]) return _hofCache[ckey];
  const W = computeWar(), cfg = HOF_CFG;
  const champOf = {}; CHAMPIONS.forEach(c=>{ champOf[c.year]=c.owner; });
  const lastYear = to;
  const P = {};
  W.weekRows.forEach(r=>{
    if(r.year<from || r.year>to || r.pos==='D/ST') return;
    const k = r.name+'|'+r.pos;
    const p = P[k] = P[k] || {name:r.name, pos:r.pos, pts:0, starts:0, war:0, seasons:{}, titleYears:new Set(), playoffYears:new Set(), bestWeek:0, owners:new Set()};
    p.pts += r.pts; p.starts++; if(r.br==='reg') p.war += r.war*WAR_SCALE; p.owners.add(r.owner);
    if(r.pts>p.bestWeek) p.bestWeek = r.pts;
    const s = p.seasons[r.year] = p.seasons[r.year] || {starts:0, war:0, pts:0};
    s.starts++; if(r.br==='reg') s.war += r.war*WAR_SCALE; s.pts += r.pts;
    if(r.br==='po') p.playoffYears.add(r.year);
    if(r.br==='po' && champOf[r.year]===r.owner) p.titleYears.add(r.year);
  });
  const list = Object.values(P);
  // season position rank by WAR (so peak can be judged against the position, not across it)
  const byYP = {}; list.forEach(p=>Object.keys(p.seasons).forEach(y=>{ (byYP[y+'|'+p.pos] = byYP[y+'|'+p.pos] || []).push({p, war:p.seasons[y].war}); }));
  Object.values(byYP).forEach(a=>a.sort((x,y)=>y.war-x.war).forEach((x,i)=>{ const s = x.p.seasons[Object.keys(x.p.seasons).find(y=>x.p.seasons[y].war===x.war)]; if(s && s.rank==null) s.rank = i+1; }));
  list.forEach(p=>{
    const ys = Object.keys(p.seasons).map(Number).sort((a,b)=>a-b);
    p.firstYear = ys[0]; p.lastYear = ys[ys.length-1];
    p.peakWar = Math.max(...ys.map(y=>p.seasons[y].war));
    p.peakYear = ys.find(y=>p.seasons[y].war===p.peakWar);
    p.bestRank = Math.min(...ys.map(y=>p.seasons[y].rank||99));
    p.starterSeasons = ys.filter(y=>p.seasons[y].starts>=cfg.starterSeasonMinStarts).length;
    p.titles = p.titleYears.size;
    p.playoffApps = p.playoffYears.size;
    p.ppg = p.starts ? p.pts/p.starts : 0;
    { const b = (typeof PLAYER_BIRTHS!=='undefined' && PLAYER_BIRTHS[p.name+'|'+p.pos]) || null;
      if(b){ const d = new Date(b+'T12:00:00'), n = new Date(); let a = n.getFullYear()-d.getFullYear(); if(n.getMonth()<d.getMonth() || (n.getMonth()===d.getMonth() && n.getDate()<d.getDate())) a--; p.age = a; }
      else { const L = pfrLatest(p.name,p.pos); if(L) p.age = L.age + (new Date().getFullYear()-L.y); } }
    p.ownerCount = p.owners.size;
    p.eligibleYear = p.lastYear + cfg.waitYears;
    p.active = p.lastYear >= lastYear;
  });
  // position-relative baselines: the 3rd-best value at each position stands for 1.0
  const base = {};
  const pos = [...new Set(list.map(p=>p.pos))];
  pos.forEach(ps=>{
    const g = list.filter(p=>p.pos===ps);
    const third = f=>{ const v = g.map(f).sort((a,b)=>b-a); return Math.max(v[Math.min(2,v.length-1)]||0, 1e-6); };
    base[ps] = {pts:third(p=>p.pts), war:third(p=>p.war), titles:Math.max(1, third(p=>p.titles)), longevity:Math.max(1, third(p=>p.starterSeasons)), playoffs:Math.max(1, third(p=>p.playoffApps))};
  });
  const cap = x=>Math.min(1.5, Math.max(0, x));
  list.forEach(p=>{
    const b = base[p.pos], w = cfg.weights;
    p.parts = {points:cap(p.pts/b.pts), war:cap(p.war/b.war), titles:cap(p.titles/b.titles), longevity:cap(p.starterSeasons/b.longevity), playoffs:cap(p.playoffApps/b.playoffs)};
    p.score = 100*(w.points*p.parts.points + w.war*p.parts.war + w.titles*p.parts.titles + w.longevity*p.parts.longevity + w.playoffs*p.parts.playoffs);
    p.score *= cfg.posFactor[p.pos] || 1;
  });
  list.forEach(p=>{ p.qualifies = p.starterSeasons>=cfg.minSeasons && p.score>=cfg.minScore; });
  // classes: each year, the top N eligible, not-yet-inducted players by score
  const classes = [], inducted = new Set();
  for(let y=Math.min(...list.map(p=>p.eligibleYear)); y<=lastYear; y++){
    const pool = list.filter(p=>p.eligibleYear<=y && !inducted.has(p) && p.qualifies).sort((a,b)=>b.score-a.score);
    const cls = pool.slice(0, cfg.classSize); cls.forEach(p=>{ inducted.add(p); p.classYear = y; });
    if(cls.length) classes.push({year:y, players:cls});
  }
  const ballot = list.filter(p=>p.eligibleYear<=lastYear && !inducted.has(p) && p.qualifies).sort((a,b)=>b.score-a.score);
  const future = list.filter(p=>p.eligibleYear>lastYear).sort((a,b)=>b.score-a.score);
  return (_hofCache[ckey] = {list, classes, ballot, future, base, lastYear, from, to});
}
// Hall Watch: where each candidate stands against the two bars (score and starter seasons), and what his score
// would be at the minimum number of starter seasons if he keeps adding points, WAR and years at his current rate.
// Typical last productive age by position (a rule of thumb, not a measured cutoff): used to estimate how many
// more starter seasons a candidate has left, so Hall Watch can say when the clock runs out before the bar is met.
const HOF_CLIFF_AGE = {QB:38, RB:30, WR:33, TE:33, K:41};
function hofYearsLeft(p){ return p.age!=null && HOF_CLIFF_AGE[p.pos] ? Math.max(0, HOF_CLIFF_AGE[p.pos]-p.age) : null; }
function hofWatchRows(H){
  const cfg = HOF_CFG, w = cfg.weights, cap = x=>Math.min(1.5, Math.max(0, x));
  const ballotSet = new Set(H.ballot);
  return H.list.filter(p=>p.active || p.eligibleYear>H.lastYear || ballotSet.has(p)).map(p=>{
    const b = H.base[p.pos], yrs = Math.max(1, p.starterSeasons), f = Math.max(1, cfg.minSeasons/yrs);
    const pace = 100*(w.points*cap(p.pts*f/b.pts) + w.war*cap(p.war*f/b.war) + w.titles*cap(p.titles/b.titles) + w.longevity*cap(Math.max(p.starterSeasons,cfg.minSeasons)/b.longevity) + w.playoffs*cap(p.playoffApps/b.playoffs)) * (cfg.posFactor[p.pos] || 1);
    const needYrs = Math.max(0, cfg.minSeasons-p.starterSeasons), gap = Math.max(0, cfg.minScore-p.score);
    let status;
    if(p.qualifies) status = 'Clears both bars';
    else if(needYrs && pace>=cfg.minScore) status = `${needYrs} more starter season${needYrs===1?'':'s'}; pace clears ${cfg.minScore}`;
    else if(needYrs) status = `${needYrs} more starter season${needYrs===1?'':'s'}; pace ${pace.toFixed(0)}`;
    else status = `${gap.toFixed(0)} points short`;
    const left = p.active ? hofYearsLeft(p) : null;
    if(!p.qualifies && left!=null && needYrs>left) status += left ? `; may age out first (about ${left} year${left===1?'':'s'} left)` : '; at the typical age cutoff for his position';
    return {p, pace, needYrs, gap, status, left, earliest: Math.max(p.eligibleYear, H.lastYear+1)};
  }).filter(r=>r.p.qualifies || (r.p.starterSeasons>=2 && r.pace>=cfg.minScore*0.6)).sort((a,b)=>b.pace-a.pace);
}
// Awards per player for the Hall table: counts by kind, from the same data as the player pages.
var _hofAwIdx = null;
function hofAwardIndex(){
  if(_hofAwIdx) return _hofAwIdx;
  const idx = {}, bump = (n,ps,k)=>{ const key = n+'|'+ps, o = idx[key]||(idx[key]={}); o[k] = (o[k]||0)+1; };
  paYears().forEach(y=>{
    (paAwardsFor(y)||[]).forEach(a=>{ if(!a.p||a.wait) return; const k = a.key==='mvp'?'MVP':a.key==='scoring'?'Scoring title':/^opoy/.test(a.key)||a.key==='kicker'||a.key==='dst'?'Position POY':a.key==='pmvp'?'Playoff MVP':null; if(k) bump(a.p.name, a.p.pos, k); });
    paAllLeague(y).forEach((tm,t)=>Object.values(tm).flat().forEach(p=>{ if(p) bump(p.name, p.pos, t===0?'All-League 1st':'All-League other'); }));
  });
  return (_hofAwIdx = idx);
}
// All-time rank of a player-season among every season at his position in the selected range, by points.
var _hofSeasonRankCache = null;
function hofSeasonRank(H, p, y){
  if(!_hofSeasonRankCache || _hofSeasonRankCache.H!==H){
    const byPos = {};
    H.list.forEach(q=>Object.keys(q.seasons).forEach(yy=>{ (byPos[q.pos] = byPos[q.pos]||[]).push({q, y:yy, pts:q.seasons[yy].pts}); }));
    const rank = new Map();
    Object.keys(byPos).forEach(pos=>byPos[pos].sort((a,b)=>b.pts-a.pts).forEach((e,i)=>rank.set(e.q.name+'|'+e.q.pos+'|'+e.y, i+1)));
    _hofSeasonRankCache = {H, rank};
  }
  return _hofSeasonRankCache.rank.get(p.name+'|'+p.pos+'|'+y) || null;
}
function hofAwardText(p){
  const o = hofAwardIndex()[p.name+'|'+p.pos] || {}, parts = [];
  [['MVP','MVP'],['Scoring title','Scoring title'],['Position POY','POY'],['Playoff MVP','Playoff MVP']].forEach(([k,l])=>{ if(o[k]) parts.push(`${o[k]} ${l}`); });
  const al = (o['All-League 1st']||0)+(o['All-League other']||0);
  if(al) parts.push(`${al} All-League`);
  return parts.length ? parts.join(' &middot; ') : '&mdash;';
}
function pageHallOfFame(){
  const H = computeHallOfFame(_hofFrom, _hofTo), cfg = HOF_CFG;
  const _hy = hofYears(), _full = H.from===_hy[0] && H.to===_hy[_hy.length-1];
  
  const nm = p=>`${plLink(p.name,p.pos)} <span class="aw-pos">${p.pos}</span>`;
  const inducted = new Set(H.classes.flatMap(c=>c.players)), onBallot = new Set(H.ballot);
  const status = p=> inducted.has(p) ? `<b>Class of ${p.classYear}</b>` : onBallot.has(p) ? 'On the ballot' : `Eligible ${p.eligibleYear}`;
  const row = (p,i,w)=>`<tr><td class="num-cell">${i!=null?i+1:""}</td><td>${nm(p)}${p.active?' <span class="note">active</span>':''}</td><td class="num-cell">${p.firstYear===p.lastYear?p.firstYear:p.firstYear+"&ndash;"+String(p.lastYear).slice(-2)}</td>
    <td class="num-cell">${p.age!=null?p.age:'&mdash;'}</td><td class="num-cell"><b>${p.score.toFixed(0)}</b></td><td class="num-cell">${p.starterSeasons}</td><td class="num-cell">${p.pts.toFixed(0)}</td><td class="num-cell">${p.war.toFixed(1)}</td>
    <td class="num-cell">${p.titles||'&mdash;'}</td><td class="num-cell">${p.playoffApps||'&mdash;'}</td>
    <td style="font-size:13px;min-width:150px">${hofAwardText(p)}</td><td style="font-size:13px">${w?`${w.status}<br><span class="note" style="margin:0">Earliest class ${w.earliest}</span>`:status(p)}</td></tr>`;
  const sh = (k,label,cls,tip)=>`<th class="${cls||""} sortable${_hofSort.key===k?" sorted":""}"${tip?` data-tip="${tip}"`:""} onclick="hofSort('${k}')">${label}${_hofSort.key===k?(_hofSort.dir<0?" &#9660;":" &#9650;"):""}</th>`;
  const head = ()=>`<thead><tr><th class="num-cell">#</th>${sh("name","Player","")}${sh("lastYear","Seasons","num-cell","Sorts by last season played.")}
    ${sh("age","Age","num-cell","Age today, from public NFL birth dates.")}${sh("score","Hall<br>score","num-cell","The Hall score: points 35%, titles 20%, starter seasons 20%, WAR 15% and playoff appearances 10%, each against his position. 85 and 5 starter seasons are needed.")}${sh("starterSeasons","Starter<br>seasons","num-cell","Seasons with enough starts to count. Five are needed.")}
    ${sh("pts","Points","num-cell","Total points scored while in a winners-bracket or regular-season starting lineup for a league owner.")}
    ${sh("war","WAR","num-cell","Wins above replacement over his starts for league owners.")}
    ${sh("titles","Titles","num-cell","Seasons in which an owner who started him in the winners bracket won the championship.")}${sh("playoffApps","Playoff<br>apps","num-cell","Seasons in which an owner who started him made the playoff bracket.")}<th>Awards</th><th>Status</th></tr></thead>`;
  const sortArr = arr=>{ const k = _hofSort.key; if(!k) return arr; const d = _hofSort.dir; return arr.slice().sort((a,b)=> typeof a[k]==="string" ? d*a[k].localeCompare(b[k]) : d*((a[k]||0)-(b[k]||0))); };
  const table = (arr,numbered)=>`<div class="table-wrap no-collapse"><table class="table-compact hof-table">${head()}<tbody>${sortArr(arr).map((p,i)=>row(p,numbered?i:null)).join("")}</tbody></table></div>`;
  const watchTable = rows=>{ const byP = new Map(rows.map(r=>[r.p,r]));
    const arr = _hofSort.key ? sortArr(rows.map(r=>r.p)) : rows.map(r=>r.p);
    return `<div class="table-wrap no-collapse"><table class="table-compact hof-table">${head()}<tbody>${arr.map((p,i)=>row(p,i,byP.get(p))).join("")}</tbody></table></div>`; };
  const tabs = [["awards","Player Awards"],["hall","Hall"]];
  if(_hofView==='watch') _hofView = 'hall';
  const shows = [["active","Candidates"],["inducted","Inducted"],["all","All players"]];
  const showBar = `<div class="chart-toolbar" style="margin-bottom:12px;align-items:center;gap:6px"><span class="note" style="margin:0">Show</span>${shows.map(([k,l])=>`<button type="button" class="toggle-btn${_hofShow===k?' active':''}" onclick="hofSetShow('${k}')">${l}</button>`).join('')}</div>`;
  const posOk = p=>!_hofPos || p.pos===_hofPos;
  const hallBody = _hofShow==='inducted'
    ? `<p class="note" style="max-width:820px;margin-bottom:8px">${H.classes.length?`Inducted players, newest class first. Each class is the top ${cfg.classSize} on the ballot once a player has ${cfg.minSeasons}+ seasons as a starter, a Hall score of ${cfg.minScore}+ and a ${cfg.waitYears}-year wait after his last season.`:`No one has been elected yet. Switch to Candidates to see who is closest.`}</p>${H.classes.length ? table(H.classes.slice().reverse().flatMap(c=>c.players).filter(posOk),true) : `<div class="table-wrap no-collapse"><table class="table-compact hof-table">${head()}<tbody><tr><td colspan="12" style="text-align:center;padding:22px;color:var(--soft)">No one has been elected yet.</td></tr></tbody></table></div>`}`
    : _hofShow==='all'
    ? `<p class="note" style="max-width:820px;margin-bottom:8px">Every player judged, highest Hall score first (top 150 shown). Click a column to sort.</p>${table(H.list.filter(posOk).sort((a,b)=>b.score-a.score).slice(0,150),true)}`
    : `<p class="note" style="max-width:820px;margin-bottom:8px">Active players, those inside the ${cfg.waitYears}-year wait and qualified players waiting for a class, ranked by how close they are to the two bars: a Hall score of ${cfg.minScore} and ${cfg.minSeasons} seasons as a starter. The status column says what is left, and the earliest class he could be in.</p>
      ${watchTable(hofWatchRows(H).filter(r=>posOk(r.p)).slice(0,25))}`;
  const body = _hofView==="awards" ? `<div id="paWrap">${playerAwardsHtml()}</div>${(setTimeout(paAfterRender,0),'')}` : `${showBar}${hallBody}`;
  const yopt = (sel)=>_hy.map(y=>`<option value="${y}"${y===sel?' selected':''}>${y}</option>`).join('');
  const rangeBar = `<div class="chart-toolbar" style="margin-bottom:12px;align-items:center;gap:8px"><span class="note" style="margin:0">Seasons</span>
      <select id="hofFrom" onchange="hofSetRange()">${yopt(H.from)}</select><span class="note" style="margin:0">to</span><select id="hofTo" onchange="hofSetRange()">${yopt(H.to)}</select>
      ${_full?'':`<button type="button" class="toggle-btn" onclick="_hofFrom=null;_hofTo=null;window._hofTouched=true;renderPage()">All seasons</button>`}</div>
    <div class="chart-toolbar" style="margin-bottom:12px;align-items:center;gap:6px"><span class="note" style="margin:0">Position</span>${[[null,'All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE'],['K','K']].map(([k,l])=>`<button type="button" class="toggle-btn${(_hofPos||null)===k?' active':''}" onclick="hofSetPos(${k?`'${k}'`:'null'})">${l}</button>`).join('')}</div>
    ${_full?'':`<p class="note" style="max-width:820px;margin-bottom:12px">Counting only ${H.from===H.to?H.from:H.from+'&ndash;'+H.to}. Points, WAR, titles and starts come from those seasons, and the Hall is judged as of ${H.to}.</p>`}`;
  return `<div class="section-title">${iconSvg('grade')}Player Hall of Fame <span class="sub">${H.list.length} players judged${_full?'':' &middot; '+(H.from===H.to?H.from:H.from+'&ndash;'+H.to)}</span></div>
    <p class="note" style="max-width:820px;margin-bottom:12px">Players are judged against their own position on five things: points scored for league owners (35%), championships won by owners who started them (20%), seasons as a league starter (20%), WAR (15%), and playoff appearances for owners who started them (10%). A player needs ${cfg.minSeasons}+ seasons as a starter and a Hall score of ${cfg.minScore}+, and becomes eligible ${cfg.waitYears} seasons after his last start. Each year the top ${cfg.classSize} eligible players go in. Kicker scores are multiplied by ${cfg.posFactor.K}, an adjustment so kickers do not crowd out the other positions. Team defenses (D/ST) are not eligible.</p>
    ${_hofView==='awards'?'':rangeBar}
    <div class="chart-toolbar" style="margin-bottom:12px">${tabs.map(([k,l])=>`<button type="button" class="toggle-btn${_hofView===k?" active":""}" onclick="_hofPlayer=null;_hofView='${k}';window._hofTouched=true;renderPage()">${l}</button>`).join("")}</div>
    ${body}`;
}

// ---- Owner achievements -----------------------------------------------------------------
const ACHIEVEMENT_DEFS = [
  {id:"champ", name:"Champion", tip:"Won the league title.", test:c=>c.titles>=1, detail:c=>c.titles+" title"+(c.titles===1?"":"s")},
  {id:"repeat", name:"Repeat Champion", tip:"Won the title in consecutive seasons.", test:c=>c.repeat},
  {id:"topseed", name:"Top Seed", tip:"Finished a regular season with the best record.", test:c=>c.topSeeds>=1, detail:c=>c.topSeeds+"x"},
  {id:"scorer", name:"Scoring King", tip:"Led the league in points scored for a season.", test:c=>c.scoringTitles>=1, detail:c=>c.scoringTitles+"x"},
  {id:"c160", name:"160 Club", tip:"Scored 160 or more in a single game.", test:c=>c.best>=160, detail:c=>c.best.toFixed(1)},
  {id:"streak8", name:"Eight Straight", tip:"Won eight games in a row.", test:c=>c.winStreak>=8, detail:c=>c.winStreak+" straight"},
  {id:"every", name:"Always in the Hunt", tip:"Made the playoffs in every season on record.", test:c=>c.seasons>=3 && c.playoffs===c.seasons, detail:c=>c.playoffs+" of "+c.seasons},
  {id:"blow", name:"Wrecking Ball", tip:"Won a game by 50 or more points.", test:c=>c.bigWin>=50, detail:c=>"+"+c.bigWin.toFixed(1)},
  {id:"heart", name:"Heartbreaker", tip:"Lost a game by less than one point.", test:c=>c.tightLoss!=null && c.tightLoss<1, detail:c=>"by "+c.tightLoss.toFixed(2)},
  {id:"trader", name:"Trade Baron", tip:"Part of 8 or more trades.", test:c=>c.trades>=8, detail:c=>c.trades+" trades"},
  {id:"vet", name:"Charter Owner", tip:"Has owned a team in every season on record.", test:c=>c.seasons>=4 && c.seasons===c.leagueSeasons, detail:c=>c.seasons+" seasons"},
  {id:"hof", name:"Hall of Fame Starter", tip:"Started a player who has been inducted into the Player Hall of Fame.", test:c=>c.hofStarts>=1, detail:c=>c.hofStarts+" inductee"+(c.hofStarts===1?"":"s")}
];
function computeAchievementContext(id){
  const yrs = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const c = {titles:0, repeat:false, topSeeds:0, scoringTitles:0, best:0, winStreak:0, seasons:0, playoffs:0, bigWin:0, tightLoss:null, trades:0, leagueSeasons:yrs.length, hofStarts:0};
  const champYears = CHAMPIONS.filter(x=>x.owner===id).map(x=>x.year);
  c.titles = champYears.length; c.repeat = champYears.some(y=>champYears.includes(y+1));
  let run = 0;
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).forEach(y=>{
    const has = seasonTotalsFromGames(id,y); if(!has) return;
    const A = (MATCHUPS[y]||[]).length ? null : null;
    const reg = MATCHUPS[y].filter(w=>!w.playoff);
    const all = allOwnerIdsSorted().filter(o=>o!=="rm2" && seasonTotalsFromGames(o,y));
    const done = CHAMPIONS.some(x=>x.year===y);
    if(done){
      const s = all.slice().sort((a,b)=>{ const A1=seasonTotalsFromGames(a,y), B1=seasonTotalsFromGames(b,y); return (B1.w-A1.w)||(B1.pf-A1.pf); });
      if(s[0]===id) c.topSeeds++;
      if(all.slice().sort((a,b)=>seasonTotalsFromGames(b,y).pf-seasonTotalsFromGames(a,y).pf)[0]===id) c.scoringTitles++;
      if((PLAYOFF_QUALIFIERS[y]||[]).includes(id)) c.playoffs++;
    }
    if(done || (SEASONS[y]||[]).some(s=>s.owner===id)) c.seasons += done ? 1 : 0;
    MATCHUPS[y].forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(y,tA), oB = ownerForTeam(y,tB);
      const mine = oA===id ? [sA,sB] : (oB===id ? [sB,sA] : null); if(!mine) return;
      if(mine[0]>c.best) c.best = mine[0];
      if(!w.playoff){
        if(mine[0]>mine[1]){ run++; if(run>c.winStreak) c.winStreak = run; } else if(mine[0]<mine[1]) run = 0;
      }
      if(mine[0]-mine[1] > c.bigWin) c.bigWin = mine[0]-mine[1];
      if(mine[0]<mine[1]){ const m = mine[1]-mine[0]; if(c.tightLoss==null || m<c.tightLoss) c.tightLoss = m; }
    }));
  });
  c.trades = TRADES.filter(t=>t.teamA===id || t.teamB===id || ownerForTeam(t.year,t.teamA)===id || ownerForTeam(t.year,t.teamB)===id).length;
  try{
    const H = computeHallOfFame(), inducted = new Set(); H.classes.forEach(k=>k.players.forEach(p=>inducted.add(p.name+'|'+p.pos)));
    const W = computeWar(); const seen = new Set();
    W.weekRows.forEach(r=>{ if(r.owner===id && inducted.has(r.name+'|'+r.pos)) seen.add(r.name+'|'+r.pos); });
    c.hofStarts = seen.size;
  }catch(e){}
  return c;
}
function renderAchievementsHtml(id){
  const c = computeAchievementContext(id);
  const items = ACHIEVEMENT_DEFS.map(d=>({d, got:!!d.test(c)}));
  const n = items.filter(x=>x.got).length;
  return `<div id="jump-th-achievements" class="section-title">${iconSvg('grade')}Achievements <span class="sub">${n} of ${items.length} earned</span></div>
    <div class="ach-grid">${items.map(({d,got})=>`<div class="ach${got?" got":""}" title="${d.tip}"><div class="ach-name">${d.name}</div><div class="ach-note">${got ? (d.detail?d.detail(c):"Earned") : "Not yet"}</div><div class="ach-tip">${d.tip}</div></div>`).join("")}</div>`;
}

