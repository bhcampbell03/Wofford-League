// ===================== Player awards (Hall of Fame page) =====================
// Individual player honors for each season, built from the weekly lineups in PLAYER_SCORES. A season still in progress shows the leaders so far.
const _paCache = {};
function paRegWeeks(y){ return new Set((MATCHUPS[y]||[]).filter(w=>!w.playoff && !w.live).map(w=>String(w.w))); }
function paPlayers(y){
  if(_paCache[y]) return _paCache[y];
  const by = {}, wks = PLAYER_SCORES[y]||{}, reg = paRegWeeks(y);
  Object.keys(wks).forEach(w=>{ if(!reg.has(String(w))) return; Object.keys(wks[w]).forEach(team=>{ const o = ownerForTeam(y,team); wks[w][team].forEach(r=>{
    if(r.pts==null) return; const k = r.name+'|'+r.pos, p = by[k] || (by[k] = {key:k, name:r.name, pos:r.pos, id:null, pts:0, g:0, w:{}, st:{}, stPts:0});
    if(r.i!=null) p.id = String(r.i);
    p.pts += r.pts; p.g++; p.w[w] = (p.w[w]||0)+r.pts;
    if(!r.bench && r.slotId!==21 && o){ p.st[o] = (p.st[o]||0)+r.pts; p.stPts += r.pts; } }); }); });
  const list = Object.values(by), pos = {};
  list.forEach(p=>{ p.ppg = p.g ? p.pts/p.g : 0; (pos[p.pos] = pos[p.pos] || []).push(p); });
  Object.keys(pos).forEach(k=>pos[k].sort((a,b)=>b.pts-a.pts).forEach((p,i)=>{ p.rank = i+1; }));
  return _paCache[y] = {by, list, pos};
}
function paOwner(p){ const o = Object.keys(p.st||{}).sort((a,b)=>p.st[b]-p.st[a])[0]; return o && o!=='rm2' ? currentTeamName(o) : null; }
const _paNorm = (n,pos)=>_exNorm(n)+'|'+pos;
function paAwardsFor(y){
  const P = paPlayers(y), out = [], nonSp = P.list.filter(p=>p.pos!=='K' && p.pos!=='D/ST');
  const add = (key, p, detail)=>out.push({key, p, detail, owner:paOwner(p)});
  const A = computeSeasonAwards(y);
  if(A && A.mvp){ const m = P.by[A.mvp.name+'|'+A.mvp.pos] || {name:A.mvp.name,pos:A.mvp.pos,st:{}}; add('mvp', m, `${A.mvp.reg.war.toFixed(1)} WAR, ${A.mvp.regPts.toFixed(0)} points`); }
  const sc = P.list.slice().sort((a,b)=>b.pts-a.pts)[0]; if(sc) add('scoring', sc, `${sc.pts.toFixed(0)} points, ${sc.ppg.toFixed(1)} a game`);
  // breakout: biggest jump in points per game from the season before
  const prev = (PLAYER_SCORES[y-1]) ? paPlayers(y-1) : null;
  if(prev){
    const lim0 = {QB:6, RB:12, WR:12, TE:6}, wasTop = p=>[y-2,y-3,y-4].some(yy=>PLAYER_SCORES[yy] && (paPlayers(yy).by[p.key]||{rank:99}).rank<=(lim0[p.pos]||0));
    const bo = nonSp.filter(p=>p.g>=8 && p.ppg>=12 && !wasTop(p)).map(p=>({p, q:prev.by[p.key]})).filter(x=>x.q && x.q.g>=6).map(x=>({p:x.p, d:x.p.ppg-x.q.ppg, from:x.q.ppg})).sort((a,b)=>b.d-a.d)[0];
    if(bo) add('breakout', bo.p, `${bo.from.toFixed(1)} to ${bo.p.ppg.toFixed(1)} points a game (+${bo.d.toFixed(1)})`);
    // comeback: top 12 at his position now, outside the top 24 (or hardly playing) last year, after a top-12 year before that
    const back = []; const lim = {QB:6, RB:12, WR:12, TE:6};
    nonSp.filter(p=>p.rank<=lim[p.pos]).forEach(p=>{ const q = prev.by[p.key]; const was = [y-2,y-3,y-4].map(yy=>PLAYER_SCORES[yy] ? Object.assign({yr:yy}, paPlayers(yy).by[p.key]||{}) : null).filter(r=>r && r.rank<=lim[p.pos])[0];
      if(was && (!q || q.rank>24 || q.g<8)) back.push({p, was}); });
    back.sort((a,b)=>b.p.pts-a.p.pts); if(back[0]) add('comeback', back[0].p, `${back[0].p.pos}${back[0].p.rank} this year after ${back[0].was.pos}${back[0].was.rank} in ${back[0].was.yr} and a lost ${y-1}`);
  }
  ['K','D/ST'].forEach(pos=>{ const t = (P.pos[pos]||[])[0]; if(t) add(pos==='K'?'kicker':'dst', t, `${t.pts.toFixed(0)} points, ${t.ppg.toFixed(1)} a game`); });
  // offensive player of the year at each skill position
  ['QB','RB','WR','TE'].forEach(pos=>{ const t = (P.pos[pos]||[])[0]; if(t) add('opoy'+pos, t, `${t.pts.toFixed(0)} points, ${t.ppg.toFixed(1)} a game`); });
  // playoff MVP: the top starter on the champion's lineup across its title run
  const pm = paPlayoffMvp(y); if(pm) out.push({key:'pmvp', p:{name:pm.name,pos:pm.pos,st:{}}, detail:`${pm.pts.toFixed(1)} points in ${pm.g} playoff game${pm.g===1?'':'s'}`, owner:pm.owner});
  // waiver find
  try{ const w = waiverValues().filter(r=>r.year===y).sort((a,b)=>b.st-a.st)[0]; if(w){ const key = Object.keys(P.by).find(k=>_paNorm(P.by[k].name,P.by[k].pos).split('|')[0]===_exNorm(w.name)); const p = key ? P.by[key] : {name:w.name,pos:'',st:{}}; out.push({key:'waiver', p, detail:`${w.st.toFixed(0)} started points after the claim in week ${w.week}`, owner:currentTeamName(w.owner)}); } }catch(e){}
  // draft heist
  try{ const rows = adpValueRows(y) || [], lim = {RB:12,WR:12,TE:6,QB:6}, idx = {}; P.list.forEach(p=>{ idx[_paNorm(p.name,p.pos)] = p; });
    const c = rows.filter(r=>r.overall>=61 && r.jump>=10 && lim[r.pos] && r.posFinish<=lim[r.pos]).map(r=>{ const p = idx[_paNorm(r.name,r.pos)]; return {r, p, s:p ? (p.st[r.owner]||0) : 0}; }).filter(x=>x.s>=120).sort((a,b)=>b.s-a.s)[0];
    if(c) out.push({key:'heist', p:c.p, detail:`Pick ${c.r.overall}, finished ${c.r.pos}${c.r.posFinish}, ${c.s.toFixed(0)} started points`, owner:currentTeamName(c.r.owner)}); }catch(e){}
  // rookie of the year: no NFL game in any earlier season on file
  const roty = paRoty(y); if(roty==='wait') out.push({key:'roty', wait:true}); else if(roty) add('roty', roty.p, `${roty.p.pts.toFixed(0)} points, ${roty.p.pos}${roty.p.rank}`);
  return out;
}
function paPlayoffMvp(y){
  const po = (MATCHUPS[y]||[]).filter(w=>w.playoff && !w.live); let champ = null;
  po.forEach(w=>(w.g||[]).forEach(g=>{ if(g[4]) champ = g[1]>g[3] ? g[0] : g[2]; })); if(!champ) return null;
  const tot = {};
  po.forEach(w=>{ const rows = (PLAYER_SCORES[y]||{})[w.w] && PLAYER_SCORES[y][w.w][champ]; if(!rows || !(w.g||[]).some(g=>g[0]===champ||g[2]===champ)) return;
    rows.forEach(r=>{ if(r.bench || r.slotId===21 || r.pts==null || r.pos==='K' || r.pos==='D/ST') return; const t = tot[r.name+'|'+r.pos] = tot[r.name+'|'+r.pos] || {name:r.name,pos:r.pos,pts:0,g:0}; t.pts += r.pts; t.g++; }); });
  const top = Object.values(tot).sort((a,b)=>b.pts-a.pts)[0]; if(!top) return null;
  const o = ownerForTeam(y,champ); return Object.assign(top, {owner:o?currentTeamName(o):champ});
}
const ROTY_NFL_WEIGHT = 0.2; // share of the Rookie of the Year score that comes from all NFL points; the rest is points on league rosters
function paRoty(y){
  const earlier = Object.keys(typeof NFL_HIST!=='undefined' ? NFL_HIST : {}).map(Number).filter(x=>x<y);
  if(typeof NFL_HIST==='undefined') return 'wait';
  const first = Math.min(...Object.keys(NFL_HIST).map(Number)); if(y<=first) return null;
  const seen = new Set(); earlier.forEach(x=>Object.keys(NFL_HIST[x].pl||{}).forEach(i=>seen.add(String(i))));
  if(y>Math.max(...Object.keys(NFL_HIST).map(Number))+1) return null;
  // Ranked mostly by points while on a league roster, with a small weight on all NFL points in the league's regular-season weeks
  // (so a rookie who sat on waivers for a few weeks is not shut out). The card shows his points on rosters.
  const yr = typeof nflm==='function' ? nflm(y) : null;
  const regLast = Math.max(0, ...(MATCHUPS[y]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const mine = paPlayers(y).list.filter(p=>p.id && p.pos!=='K' && p.pos!=='D/ST' && p.g>=5 && !seen.has(p.id)).map(p=>{
    const r = yr && yr.pl[p.id], nfl = r ? r.u.filter(x=>x[0]<=regLast).reduce((a,x)=>a+(+x[3]||0),0) : p.pts;
    return {p, score: (1-ROTY_NFL_WEIGHT)*p.pts + ROTY_NFL_WEIGHT*Math.max(nfl,p.pts)}; }).sort((a,b)=>b.score-a.score)[0];
  return mine ? {p:mine.p} : null;
}
const PA_DEFS = [
  ['mvp','Fantasy MVP','The Player of the Year: regular-season WAR and points, each against the season\'s best.'],
  ['roty','Rookie of the Year','The top scorer who had played no NFL game in an earlier season on file. Points on league rosters count 80% and all NFL points in the regular-season weeks count 20%. 2022 has no earlier season to check, so it is blank.'],
  ['scoring','Scoring Champion','Most regular-season points of any player at any position.'],
  ['kicker','Kicker of the Year','The top-scoring kicker of the regular season.'],
  ['dst','Defense of the Year','The top-scoring team defense of the regular season.'],
  ['opoyQB','OPOY: Quarterback','The top-scoring quarterback of the regular season.'],
  ['opoyRB','OPOY: Running Back','The top-scoring running back of the regular season.'],
  ['opoyWR','OPOY: Wide Receiver','The top-scoring wide receiver of the regular season.'],
  ['opoyTE','OPOY: Tight End','The top-scoring tight end of the regular season.'],
  ['pmvp','Playoff MVP','The top-scoring starter in the champion\'s lineup across its playoff games.'],
  ['breakout','Breakout Player','The biggest jump in points per game over the season before (12 or more a game, 8 or more games played).'],
  ['comeback','Comeback Player','Back among the top at his position after a down year, having been there two or more seasons earlier.'],
  ['waiver','Best Waiver Find','The claim that produced the most started points after the add.'],
  ['heist','Draft Heist','A pick from round 6 on who beat his ADP by 10 or more spots, finished in his position\'s top tier, and scored 120 or more in the drafter\'s lineup.']
];
// All-League teams: three tiers of a full lineup (QB, 2 RB, 2 WR, TE, FLEX, K, D/ST) from regular-season points.
// All-League order: season points, except that two players at a position within 5% of each other in points
// are ordered by points per game played, so a player who missed weeks is not ranked ahead of a better one.
function paPlayedPpg(p){ const n = Object.keys(p.w).filter(w=>p.w[w]>0).length; return n ? p.pts/n : 0; }
function paNearTieOrder(list){
  const a = list.slice();
  for(let pass=0; pass<4; pass++){ let moved = false;
    for(let i=0; i<a.length-1; i++){ const x = a[i], y = a[i+1];
      if(y.pts>=0.95*x.pts && paPlayedPpg(y)>paPlayedPpg(x)){ a[i] = y; a[i+1] = x; moved = true; } }
    if(!moved) break; }
  return a;
}
function paAllLeague(y){
  const P = paPlayers(y), used = new Set(), tiers = [];
  const ordered = {}; Object.keys(P.pos).forEach(k=>{ ordered[k] = (k==='K'||k==='D/ST') ? P.pos[k] : paNearTieOrder(P.pos[k]); });
  const pick = (pos,i)=>{ const p = (ordered[pos]||[])[i]; if(p) used.add(p.key); return p; };
  for(let t=0;t<3;t++) tiers.push({QB:[pick('QB',t)], RB:[pick('RB',2*t),pick('RB',2*t+1)], WR:[pick('WR',2*t),pick('WR',2*t+1)], TE:[pick('TE',t)], K:[pick('K',t)], 'D/ST':[pick('D/ST',t)]});
  const pool = paNearTieOrder(P.list.filter(p=>['RB','WR','TE'].includes(p.pos) && !used.has(p.key)).sort((a,b)=>b.pts-a.pts));
  tiers.forEach((T,t)=>{ T.FLEX = [pool[t]]; });
  return tiers;
}
function paAllYears(){ return Object.keys(PLAYER_SCORES).map(Number).filter(y=>MATCHUPS[y]).sort((a,b)=>b-a); }
// ---- links, styles and the season view ----
var _hofPlayer = null, _paYear = null;
function plLink(name,pos,auto){ const enc = encodeURIComponent(name+'|'+(pos||'')); return `<a class="pl-link${auto?' pl-auto':''}" href="#/player/${enc}" data-p="${enc}" onclick="hofPlayerOpen(this.dataset.p);return false;">${name}</a>`; }
// Name -> position for every player in the box scores and drafts; built once, used to link names in any table.
var _plNameMap = null;
function plNameMap(){
  if(_plNameMap) return _plNameMap;
  const m = new Map(), cnt = {};
  const note = (n,ps)=>{ if(!n||!ps) return; const k = n.trim(); (cnt[k] = cnt[k]||{})[ps] = (cnt[k][ps]||0)+1; };
  Object.keys(DRAFTS||{}).forEach(y=>((DRAFTS[y]&&DRAFTS[y].picks)||[]).forEach(p=>note(p.player,p.position)));
  Object.keys(PLAYER_SCORES||{}).forEach(y=>Object.values(PLAYER_SCORES[y]||{}).forEach(wk=>Object.values(wk||{}).forEach(rows=>(rows||[]).forEach(r=>{ if(r.pos!=="D/ST"&&r.pos!=="K") note(r.name,r.pos); }))));
  Object.keys(cnt).forEach(k=>{ const o = cnt[k]; m.set(k, Object.keys(o).sort((a,b)=>o[b]-o[a])[0]); });
  return (_plNameMap = m);
}
// Wraps exact player names found in table cells (or comma-separated lists of them) in player-page links.
function linkPlayersIn(root){
  const map = plNameMap();
  const w = document.createTreeWalker(root||document.getElementById("app"), NodeFilter.SHOW_TEXT);
  const hits = []; let n;
  while((n = w.nextNode())){
    const t = n.nodeValue.trim();
    if(t.length<5 || t.length>120) continue;
    const par = n.parentElement;
    if(!par || par.closest("a,button,select,input,textarea,script,style,th,.pl-link,svg,.search-results")) continue;
    if(!par.closest("td,li,.pl-cell")) continue;
    const parts = t.split(/\s*,\s*|\s+and\s+/);
    if(parts.every(x=>map.has(x))) hits.push([n,t,parts]);
  }
  hits.forEach(([node,t,parts])=>{
    const sp = document.createElement("span");
    const lead = node.nodeValue.match(/^\s*/)[0], tail = node.nodeValue.match(/\s*$/)[0];
    sp.innerHTML = lead + parts.map(x=>plLink(x,map.get(x),true)).join(", ") + tail;
    node.parentNode.replaceChild(sp, node);
  });
}
function hofPlayerOpen(enc){ const [n,ps] = decodeURIComponent(enc).split('|'); _hofPlayer = {name:n,pos:ps}; window._plFromApp = true; currentPage = 'Player'; renderNav(); renderPage(); window.scrollTo(0,0); }
function hofPlayerClose(){ if(window._plFromApp && history.length>1){ history.back(); return; } _hofPlayer = null; currentPage = 'Hall of Fame'; renderNav(); renderPage(); window.scrollTo(0,0); }
const PA_STYLE = {mvp:['laurel','#238A5B'], roty:['gem','#4F86B8'], pmvp:['crown','#D9B44A'], scoring:['star','#C24B4B'], opoyQB:['star','#8A5FC2'], opoyRB:['star','#C2703A'], opoyWR:['star','#3F7FB8'], opoyTE:['star','#3C9A6E'],
  breakout:['cup','#8A5FC2'], comeback:['shield','#D2723C'], waiver:['gem','#2E9E6B'], heist:['chalice','#8C3B2E'], kicker:['cup','#7B8794'], dst:['shield','#5B6B7A'],
  all1:['shield','#C79A3C'], all2:['shield','#9AA3AD'], all3:['shield','#B07A45']};
function paSetYear(y){ _paYear = y; const w = document.getElementById('paWrap'); if(w) w.innerHTML = playerAwardsHtml(); }
function paYears(){ return Object.keys(PLAYER_SCORES).map(Number).filter(y=>MATCHUPS[y]).sort((a,b)=>b-a); }
function paCard(a, key){
  const def = PA_DEFS.find(d=>d[0]===key) || [key,key,''], st = PA_STYLE[key] || ['star','#C79A3C'];
  const tip = def[2].replace(/"/g,'&quot;');
  if(!a) return `<div class="pa-card pa-empty" style="--pa:${st[1]}" title="${tip}"><div class="pa-ico">${trophyShapeSvg(st[0],'#B9B2A0','pe'+key)}</div><div><div class="pa-lab">${def[1]}</div><div class="note">No winner</div></div></div>`;
  if(a.wait) return `<div class="pa-card" style="--pa:${st[1]}" title="${tip}"><div class="pa-ico">${trophyShapeSvg(st[0],st[1],'pw'+key)}</div><div><div class="pa-lab">${def[1]}</div><div class="note">Loading&hellip;</div></div></div>`;
  return `<div class="pa-card" style="--pa:${st[1]}" title="${tip}"><div class="pa-ico">${trophyShapeSvg(st[0],st[1],'p'+key+(a.p.name||'').length)}</div><div style="min-width:0"><div class="pa-lab">${def[1]}</div><div class="pa-name">${plLink(a.p.name,a.p.pos)} <span class="aw-pos">${a.p.pos||''}</span></div><div class="note" style="font-size:12px">${a.detail}${a.owner?` &middot; <b>${a.owner}</b>`:''}</div></div></div>`;
}
function paAllHtml(y, live){
  const T = paAllLeague(y), slots = [['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE'],['FLEX','FLEX'],['K','K'],['D/ST','D/ST']], names = ['First Team','Second Team','Third Team'], cols = ['#C79A3C','#9AA3AD','#B07A45'];
  const card = t=>`<div class="pa-all" style="--pa:${cols[t]}"><div class="pa-all-h">${names[t]}</div>${slots.map(([lab,pos])=>(T[t][pos]||[]).filter(Boolean).map(p=>`<div class="pa-all-r"><span class="aw-pos" style="width:34px;display:inline-block">${lab}</span>${plLink(p.name,p.pos)} <span class="note">${p.pts.toFixed(0)}</span></div>`).join('')).join('')}</div>`;
  const years = paAllYears(), tally = {};
  years.forEach(yy=>paAllLeague(yy).forEach((tm,t)=>Object.values(tm).flat().filter(Boolean).forEach(p=>{ const e = tally[p.name+'|'+p.pos] = tally[p.name+'|'+p.pos] || {name:p.name,pos:p.pos,c:[0,0,0]}; e.c[t]++; })));
  const lead = Object.values(tally).filter(e=>e.c[0]+e.c[1]+e.c[2]>=2).sort((a,b)=>(b.c[0]*3+b.c[1]*2+b.c[2])-(a.c[0]*3+a.c[1]*2+a.c[2])).slice(0,8);
  return `<div class="pa-h">All-League Teams <span class="note">${y}${y===live?' so far':''}</span></div>
    <p class="note" style="max-width:760px;margin:0 0 10px">Top of each position by regular-season points in three tiers. Each team is a full lineup: QB, 2 RB, 2 WR, TE, FLEX, K and D/ST. The FLEX goes to the best RB, WR or TE left after the position picks.</p>
    <div class="pa-allgrid">${[0,1,2].map(card).join('')}</div>
    ${lead.length?`<div class="pa-h" style="margin-top:18px">Most All-League selections</div><div class="pa-chips">${lead.map(e=>`<div class="pa-chip">${plLink(e.name,e.pos)} <span class="aw-pos">${e.pos}</span><span class="note">${e.c[0]} first &middot; ${e.c[1]} second &middot; ${e.c[2]} third</span></div>`).join('')}</div>`:''}`;
}
function playerAwardsHtml(){
  const years = paYears(), live = currentSeasonInProgressYear(), y = years.includes(_paYear) ? _paYear : years[0];
  const data = {}; years.forEach(yy=>{ try{ data[yy] = paAwardsFor(yy); }catch(e){ console.error(e); data[yy] = []; } });
  const get = k=>(data[y]||[]).find(x=>x.key===k);
  const groups = [['Headline honors',['mvp','roty','pmvp','scoring']],['Offensive Player of the Year',['opoyQB','opoyRB','opoyWR','opoyTE']],['Risers and finds',['breakout','comeback','waiver','heist']],['Kicker and defense',['kicker','dst']]];
  const pills = `<div class="pa-pills">${years.map(yy=>`<button type="button" class="toggle-btn${yy===y?' active':''}" onclick="paSetYear(${yy})">${yy}${yy===live?'*':''}</button>`).join('')}</div>`;
  const sections = groups.map(([t,keys])=>`<div class="pa-h">${t}</div><div class="pa-grid">${keys.map(k=>paCard(get(k),k)).join('')}</div>`).join('');
  // career honors
  const tally = {}; years.forEach(yy=>(data[yy]||[]).forEach(a=>{ if(!a.p||a.wait) return; const k = a.p.name+'|'+(a.p.pos||''); (tally[k] = tally[k]||{name:a.p.name,pos:a.p.pos,list:[]}).list.push(`${yy} ${PA_DEFS.find(d=>d[0]===a.key)[1]}`); }));
  const multi = Object.values(tally).filter(e=>e.list.length>=2).sort((a,b)=>b.list.length-a.list.length).slice(0,12);
  const grid = (()=>{ const head = `<thead><tr><th>Award</th>${years.map(yy=>`<th>${yy}${yy===live?'*':''}</th>`).join('')}</tr></thead>`;
    const rows = PA_DEFS.map(([k,l,tip])=>`<tr><td><b>${l}</b></td>${years.map(yy=>{ const a = (data[yy]||[]).find(x=>x.key===k); return a&&a.p&&!a.wait ? `<td>${plLink(a.p.name,a.p.pos)}</td>` : '<td class="note">&mdash;</td>'; }).join('')}</tr>`).join('');
    return `<details class="th-collapse" style="margin-top:18px"><summary>All seasons side by side</summary><div class="table-wrap"><table class="table-compact">${head}<tbody>${rows}</tbody></table></div></details>`; })();
  return `<div class="pa-top"><p class="note" style="max-width:760px;margin:0">Individual honors for every season on file, built from the weekly lineups. Regular season only, except Playoff MVP. Hover a card for its rule, and click any player for his page. ${live?`* ${live} is still being played, so it shows the leaders so far.`:''}</p>${pills}</div>
    ${sections}
    <div style="margin-top:22px">${paAllHtml(y, live)}</div>
    ${multi.length?`<div class="pa-h" style="margin-top:22px">Most decorated</div><div class="pa-chips">${multi.map(e=>`<div class="pa-chip">${plLink(e.name,e.pos)} <span class="aw-pos">${e.pos||''}</span><span class="pa-n">${e.list.length}</span><span class="note">${e.list.join(', ')}</span></div>`).join('')}</div>`:''}
    ${grid}`;
}
function paAfterRender(){
  if(typeof NFL_HIST!=='undefined' || typeof loadNflHist!=='function') return;
  loadNflHist().then(()=>{ const w = document.getElementById('paWrap'); if(w && typeof NFL_HIST!=='undefined') w.innerHTML = playerAwardsHtml(); });
}
