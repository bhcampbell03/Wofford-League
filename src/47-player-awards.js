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
  const sc = nonSp.slice().sort((a,b)=>b.pts-a.pts)[0]; if(sc) add('scoring', sc, `${sc.pts.toFixed(0)} points, ${sc.ppg.toFixed(1)} a game`);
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
function paRoty(y){
  const earlier = Object.keys(typeof NFL_HIST!=='undefined' ? NFL_HIST : {}).map(Number).filter(x=>x<y);
  if(typeof NFL_HIST==='undefined') return 'wait';
  const first = Math.min(...Object.keys(NFL_HIST).map(Number)); if(y<=first) return null;
  const seen = new Set(); earlier.forEach(x=>Object.keys(NFL_HIST[x].pl||{}).forEach(i=>seen.add(String(i))));
  if(y>Math.max(...Object.keys(NFL_HIST).map(Number))+1) return null;
  const c = paPlayers(y).list.filter(p=>p.id && p.pos!=='K' && p.pos!=='D/ST' && p.g>=5 && !seen.has(p.id)).sort((a,b)=>b.pts-a.pts)[0];
  return c ? {p:c} : null;
}
const PA_DEFS = [
  ['mvp','Fantasy MVP','The Player of the Year: regular-season WAR and points, each against the season\'s best.'],
  ['roty','Rookie of the Year','The top scorer who had played no NFL game in an earlier season on file. 2022 has no earlier season to check, so it is blank.'],
  ['scoring','Scoring Champion','Most regular-season points of any player, kickers and defenses excluded.'],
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
function playerAwardsHtml(){
  const years = Object.keys(PLAYER_SCORES).map(Number).filter(y=>MATCHUPS[y]).sort((a,b)=>b-a), live = currentSeasonInProgressYear();
  const data = {}; years.forEach(y=>{ try{ data[y] = paAwardsFor(y); }catch(e){ console.error(e); data[y] = []; } });
  const cell = (y,key)=>{ const a = (data[y]||[]).find(x=>x.key===key); if(!a) return '<td class="note">&mdash;</td>'; if(a.wait) return '<td class="note">Loading&hellip;</td>';
    return `<td><span class="team-name">${a.p.name}</span> <span class="aw-pos">${a.p.pos||''}</span><div class="note" style="font-size:11px">${a.detail}${a.owner?` &middot; ${a.owner}`:''}</div></td>`; };
  const head = `<thead><tr><th>Award</th>${years.map(y=>`<th>${y}${y===live?'*':''}</th>`).join('')}</tr></thead>`;
  const body = PA_DEFS.map(([k,l,tip])=>`<tr><td data-tip="${tip.replace(/"/g,'&quot;')}">${k==='mvp'?`<span style="display:inline-block;vertical-align:middle;margin-right:6px">${trophyShapeSvg('laurel','#238A5B','pamvp')}</span>`:''}<b>${l}</b> <span class="aw-i">&#9432;</span></td>${years.map(y=>cell(y,k)).join('')}</tr>`).join('');
  // position champions
  const pc = y=>{ const P = paPlayers(y); return ['K','D/ST'].map(pos=>{ const t = (P.pos[pos]||[])[0]; return t ? `<div style="font-size:12px"><b>${pos}</b> ${t.name} <span class="note">${t.pts.toFixed(0)}</span></div>` : ''; }).join(''); };
  // most decorated
  const tally = {}; years.forEach(y=>(data[y]||[]).forEach(a=>{ if(!a.p||a.wait) return; const k = a.p.name; (tally[k] = tally[k]||[]).push(`${y} ${PA_DEFS.find(d=>d[0]===a.key)[1]}`); }));
  const multi = Object.keys(tally).filter(k=>tally[k].length>=2).sort((a,b)=>tally[b].length-tally[a].length);
  return `<p class="note" style="max-width:820px;margin-bottom:10px">Individual honors for every season on file, built from the weekly lineups. Regular season only. Hover the award names for the rule. ${live?`* ${live} is still being played, so its column shows the leaders so far.`:''}</p>
    <div class="table-wrap"><table class="table-compact">${head}<tbody>${body}
    <tr><td><b>Kicker and Defense</b> <span class="aw-i">&#9432;</span></td>${years.map(y=>`<td>${pc(y)}</td>`).join('')}</tr></tbody></table></div>
    ${multi.length?`<div class="section-title minor" style="margin-top:18px">Most decorated</div><div class="card" style="padding:10px 14px">${multi.map(k=>`<div style="font-size:13px"><b>${k}</b> <span class="note">${tally[k].join(', ')}</span></div>`).join('')}</div>`:''}`;
}
function paAfterRender(){
  if(typeof NFL_HIST!=='undefined' || typeof loadNflHist!=='function') return;
  loadNflHist().then(()=>{ const w = document.getElementById('paWrap'); if(w && typeof NFL_HIST!=='undefined') w.innerHTML = playerAwardsHtml(); });
}
