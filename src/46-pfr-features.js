/* ============ AGE CURVES, TEAM STACKS, GAMES MISSED COST ============ */
// Age curves come from the Pro Football Reference season tables (pfr_stats.js, full NFL seasons). Team stacks use each player's NFL team from the
// same tables. Games missed uses the box-score usage rows (NFL_MODEL for the current season, NFL_HIST for earlier ones).
// Ryan Methot (rm2) is excluded like everywhere else. Seasons whose lineups are not trusted are already absent from PLAYER_SCORES.

const PFR_POS = ['QB','RB','WR','TE'];
const AC_COLORS = {QB:'#B5483A', RB:'#2E7D32', WR:'#1F5C99', TE:'#8A6D1F'};
// Fantasy-relevant means a position finish a 12-team league would start: QB 24, RB 36, WR 48, TE 18.
const AC_RELEVANT = {QB:24, RB:36, WR:48, TE:18};

function ageCurveData(){
  if(typeof PFR_STATS==='undefined') return null;
  const by = {}; PFR_POS.forEach(p=>{ by[p] = {}; });
  Object.keys(PFR_STATS).forEach(k=>{ const pos = k.split('|')[1]; if(!by[pos]) return;
    Object.keys(PFR_STATS[k]).forEach(y=>{ const a = PFR_STATS[k][y], r = {}; PFR_COLS.forEach((c,i)=>{ r[c] = a[i]; });
      if(r.g<8 || !r.age || !r.posrank || r.posrank>AC_RELEVANT[pos]) return;
      const b = by[pos][r.age] = by[pos][r.age] || {n:0, s:0, top:0}; b.n++; b.s += r.ppr/r.g; if(r.posrank<=Math.ceil(AC_RELEVANT[pos]/3)) b.top++; }); });
  const out = {};
  PFR_POS.forEach(pos=>{ out[pos] = Object.keys(by[pos]).map(Number).sort((a,b)=>a-b).map(age=>({age, n:by[pos][age].n, ppg:by[pos][age].s/by[pos][age].n, top:by[pos][age].top})); });
  return out;
}
function ageCurveSectionHtml(){
  const d = ageCurveData(); if(!d) return '';
  const ages = [...new Set(PFR_POS.flatMap(p=>d[p].filter(r=>r.n>=4).map(r=>r.age)))].sort((a,b)=>a-b);
  const lo = ages[0], hi = ages[ages.length-1];
  const all = PFR_POS.flatMap(p=>d[p].filter(r=>r.n>=4).map(r=>r.ppg)), yMax = Math.ceil(Math.max(...all)/2)*2, yMin = Math.floor(Math.min(...all)/2)*2;
  const W = 640, H = 300, L = 40, R = 14, T = 12, B = 34, x = a=>L+(a-lo)/(hi-lo||1)*(W-L-R), y = v=>T+(1-(v-yMin)/(yMax-yMin||1))*(H-T-B);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto">`;
  for(let v=yMin; v<=yMax; v+=2) svg += `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#E4DEC9"/><text x="${L-6}" y="${y(v)+3}" text-anchor="end" font-size="10" fill="#6B6B6B">${v}</text>`;
  ages.forEach(a=>{ if((a-lo)%2===0) svg += `<text x="${x(a)}" y="${H-16}" text-anchor="middle" font-size="10" fill="#6B6B6B">${a}</text>`; });
  svg += `<text x="${(L+W-R)/2}" y="${H-3}" text-anchor="middle" font-size="10" fill="#6B6B6B">Age in the season</text>`;
  PFR_POS.forEach(pos=>{ const pts = d[pos].filter(r=>r.n>=4); if(pts.length<2) return;
    svg += `<polyline fill="none" stroke="${AC_COLORS[pos]}" stroke-width="2.2" points="${pts.map(r=>x(r.age).toFixed(1)+','+y(r.ppg).toFixed(1)).join(' ')}"/>`;
    pts.forEach(r=>{ svg += `<circle cx="${x(r.age).toFixed(1)}" cy="${y(r.ppg).toFixed(1)}" r="3" fill="${AC_COLORS[pos]}"><title>${pos}, age ${r.age}: ${r.ppg.toFixed(1)} PPR a game (${r.n} seasons)</title></circle>`; }); });
  svg += '</svg>';
  const legend = PFR_POS.map(p=>`<span style="margin-right:14px"><span style="display:inline-block;width:12px;height:3px;background:${AC_COLORS[p]};vertical-align:middle;margin-right:4px"></span>${p}</span>`).join('');
  const peak = pos=>{ const c = d[pos].filter(r=>r.n>=6).sort((a,b)=>b.ppg-a.ppg)[0]; return c; };
  const first = (pos)=>{ const c = d[pos].filter(r=>r.n>=6); const best = Math.max(...c.map(r=>r.ppg)); const after = c.filter(r=>r.age>peak(pos).age && r.ppg<=best*0.9)[0]; return after ? after.age : null; };
  const rows = PFR_POS.map(pos=>{ const pk = peak(pos), dn = first(pos), young = d[pos].filter(r=>r.age<=23).reduce((a,r)=>a+r.n,0), tot = d[pos].reduce((a,r)=>a+r.n,0), old = d[pos].filter(r=>r.age>=30).reduce((a,r)=>a+r.n,0);
    return `<tr><td><b>${pos}</b></td><td class="num-cell">${pk?pk.age:'&mdash;'}</td><td class="num-cell">${pk?pk.ppg.toFixed(1):'&mdash;'}</td><td class="num-cell">${dn||'&mdash;'}</td><td class="num-cell">${tot?Math.round(young/tot*100):0}%</td><td class="num-cell">${tot?Math.round(old/tot*100):0}%</td><td class="num-cell">${tot}</td></tr>`; }).join('');
  return `<div id="jump-agecurve" class="section-title" style="margin-top:32px;">${iconSvg('chart')}Age Curves <span class="sub">how production changes with age, by position</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">PPR points per game for every fantasy-relevant NFL season from 2022 to ${Math.max(...Object.keys(MATCHUPS).map(Number))} (QB1&ndash;24, RB1&ndash;36, WR1&ndash;48, TE1&ndash;18, at least 8 games), averaged by the player's age that season. An age needs at least 4 seasons to show. Source: Pro Football Reference, scored with the league's PPR settings.</p>
    <div style="margin-bottom:6px">${legend}</div>${svg}
    <div class="table-wrap" style="margin-top:10px"><table class="table-compact"><thead><tr><th>Position</th><th class="num-cell">Peak age</th><th class="num-cell">Peak PPG</th><th class="num-cell">First age 10% below peak</th><th class="num-cell">Seasons by 23 or younger</th><th class="num-cell">Seasons by 30 or older</th><th class="num-cell">Seasons counted</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">Five seasons is a small sample, and a position's best age can move a year or two with one big class. Read the shape more than the single peak.</p>
  </div>`;
}

// ---- Team stacks: starters from the same NFL team in the same week ----
function pfrTeamOf(name,pos,year){ if(typeof PFR_STATS==='undefined') return null; const o = PFR_STATS[name+'|'+pos]; if(!o || !o[year]) return null; const t = o[year][0]; return /^\dTM$/.test(t) ? null : t; }
let _stackCache = null;
function stackData(){
  if(_stackCache) return _stackCache;
  const owners = {}, bests = [], lg = {st:{n:0,s:0}, no:{n:0,s:0}};
  Object.keys(PLAYER_SCORES).forEach(y=>{ const yr = +y, reg = paRegWeeks(yr);
    Object.keys(PLAYER_SCORES[y]).forEach(w=>{ if(!reg.has(String(w))) return; Object.keys(PLAYER_SCORES[y][w]).forEach(team=>{
      const o = ownerForTeam(yr,team); if(!o || o==='rm2') return;
      const rows = PLAYER_SCORES[y][w][team].filter(r=>!r.bench && r.slotId!==21 && r.pts!=null && PFR_POS.includes(r.pos));
      const grp = {}; rows.forEach(r=>{ const t = pfrTeamOf(r.name,r.pos,y); r._t = t; if(t) (grp[t] = grp[t]||[]).push(r); });
      const rec = (owners[o] = owners[o]||{})[y] = (owners[o][y]||{weeks:0, stack:0, qb:0, big:0, pts:0, n:0}); rec.weeks++;
      let sw = false, qbs = false, big = 0;
      Object.keys(grp).forEach(t=>{ const g = grp[t]; big = Math.max(big, g.length);
        if(g.length>=2){ sw = true; if(g.some(r=>r.pos==='QB') && g.some(r=>r.pos==='WR'||r.pos==='TE')) qbs = true;
          const tot = g.reduce((a,r)=>a+r.pts,0); bests.push({o, y:yr, w:+w, t, tot, names:g.map(r=>r.name+' '+r.pts.toFixed(1)), qb:g.some(r=>r.pos==='QB')}); } });
      if(sw) rec.stack++; if(qbs) rec.qb++; rec.big += big;
      rows.forEach(r=>{ if(!r._t) return; const inStack = grp[r._t].length>=2; const b = inStack ? lg.st : lg.no; b.n++; b.s += r.pts; if(inStack){ rec.pts += r.pts; rec.n++; } });
    }); }); });
  return _stackCache = {owners, bests: bests.sort((a,b)=>b.tot-a.tot), lg};
}
function stacksSectionHtml(){
  if(typeof PFR_STATS==='undefined') return '';
  const D = stackData(), cur = Math.max(...Object.keys(PLAYER_SCORES).map(Number)), pc = (a,b)=>b?Math.round(a/b*100)+'%':'&mdash;';
  const rows = Object.keys(D.owners).map(o=>{ const ys = D.owners[o], all = Object.values(ys).reduce((a,r)=>({weeks:a.weeks+r.weeks, stack:a.stack+r.stack, qb:a.qb+r.qb, big:a.big+r.big, pts:a.pts+r.pts, n:a.n+r.n}),{weeks:0,stack:0,qb:0,big:0,pts:0,n:0});
    return {o, all, c:ys[cur]||null}; }).filter(r=>r.all.weeks).sort((a,b)=>b.all.stack/b.all.weeks-a.all.stack/a.all.weeks);
  const body = rows.map(r=>`<tr><td>${currentTeamName(r.o)}</td><td class="num-cell">${pc(r.all.stack,r.all.weeks)}</td><td class="num-cell">${pc(r.all.qb,r.all.weeks)}</td><td class="num-cell">${(r.all.big/r.all.weeks).toFixed(2)}</td><td class="num-cell">${r.all.n?(r.all.pts/r.all.n).toFixed(1):'&mdash;'}</td><td class="num-cell">${r.c?pc(r.c.stack,r.c.weeks):'&mdash;'}</td><td class="num-cell">${r.c?pc(r.c.qb,r.c.weeks):'&mdash;'}</td></tr>`).join('');
  const top = D.bests.slice(0,8).map(b=>`<tr><td>${currentTeamName(b.o)}</td><td>${b.y} wk ${b.w}</td><td>${b.t}${b.qb?' <span class="note">QB stack</span>':''}</td><td>${b.names.join(', ')}</td><td class="num-cell"><b>${b.tot.toFixed(1)}</b></td></tr>`).join('');
  const sp = D.lg.st.n ? D.lg.st.s/D.lg.st.n : 0, np = D.lg.no.n ? D.lg.no.s/D.lg.no.n : 0;
  return `<div id="jump-stacks" class="section-title" style="margin-top:32px;">${iconSvg('standings')}Team Stacks <span class="sub">starters from one NFL team in the same week</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">A stack is two or more starting QB/RB/WR/TE from the same NFL team in a week; a QB stack is a QB with a WR or TE from his own team. Regular season only. League-wide, a stacked starter averaged <b>${sp.toFixed(1)}</b> points a week against <b>${np.toFixed(1)}</b> for a starter with no teammate in the lineup. A traded player is left out of the week-by-week count when Pro Football Reference lists him with two teams.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Weeks stacked</th><th class="num-cell">QB stack weeks</th><th class="num-cell">Biggest stack, avg size</th><th class="num-cell">Pts per stacked starter</th><th class="num-cell">${cur} stacked</th><th class="num-cell">${cur} QB stack</th></tr></thead><tbody>${body}</tbody></table></div>
    <div style="font-weight:700;margin:16px 0 4px">Biggest stack weeks</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th>When</th><th>NFL team</th><th>Starters</th><th class="num-cell">Points</th></tr></thead><tbody>${top}</tbody></table></div>
  </div>`;
}

// ---- Games missed: starters who did not play ----
// A started player-week with zero points and no box-score line is a missed game (inactive, hurt or held out). A player whose NFL team had no game that week is a bye-week start.
// The cost is his average points in the games he did play that season, because the slot scored zero.
let _missCache = {}, _missKey = '';
function missedData(){
  const key = (typeof nflKey==='function'?nflKey():'') ; if(_missKey===key && _missCache.rows) return _missCache; _missKey = key;
  const owners = {}, players = {};
  Object.keys(PLAYER_SCORES).forEach(y=>{ const yr = +y, m = nflm(yr); if(!m || !m.pl) return; const reg = paRegWeeks(yr), regLast = Math.max(...[...reg].map(Number));
    const teamsByWeek = {}; Object.keys(m.pl).forEach(id=>(m.pl[id].u||[]).forEach(u=>{ (teamsByWeek[u[0]] = teamsByWeek[u[0]]||new Set()).add(String(m.pl[id].t)); }));
    Object.keys(PLAYER_SCORES[y]).forEach(w=>{ if(!reg.has(String(w))) return; Object.keys(PLAYER_SCORES[y][w]).forEach(team=>{
      const o = ownerForTeam(yr,team); if(!o || o==='rm2') return;
      PLAYER_SCORES[y][w][team].forEach(r=>{ if(r.bench || r.slotId===21 || !PFR_POS.includes(r.pos) || r.i==null) return;
        const pl = m.pl[String(r.i)]; if(!pl) return; const played = (pl.u||[]).filter(u=>u[0]<=regLast);
        const here = played.some(u=>u[0]===+w); if(here || r.pts!==0) return; // a starter with points did play, whatever the usage rows say
        if(played.length<3) return;
        const bye = teamsByWeek[+w] && !teamsByWeek[+w].has(String(pl.t));
        const ppg = played.reduce((a,u)=>a+(+u[3]||0),0)/played.length;
        const rec = (owners[o] = owners[o]||{})[y] = (owners[o][y]||{n:0, bye:0, lost:0}); rec.n++; if(bye) rec.bye++; rec.lost += ppg;
        const pk = r.name+'|'+r.pos+'|'+y+'|'+o, p = players[pk] = players[pk]||{name:r.name, pos:r.pos, y:yr, o, n:0, bye:0, lost:0, ppg}; p.n++; if(bye) p.bye++; p.lost += ppg; }); }); }); });
  return _missCache = {owners, players: Object.values(players).sort((a,b)=>b.lost-a.lost), rows:true};
}
function missedBodyHtml(){
  const D = missedData(), cur = Math.max(...Object.keys(PLAYER_SCORES).map(Number));
  const rows = Object.keys(D.owners).map(o=>{ const ys = D.owners[o], all = Object.values(ys).reduce((a,r)=>({n:a.n+r.n, bye:a.bye+r.bye, lost:a.lost+r.lost}),{n:0,bye:0,lost:0}); return {o, all, c:ys[cur]||null}; }).sort((a,b)=>b.all.lost-a.all.lost);
  const body = rows.map(r=>`<tr><td>${currentTeamName(r.o)}</td><td class="num-cell">${r.all.n}</td><td class="num-cell">${r.all.bye}</td><td class="num-cell"><b>${r.all.lost.toFixed(0)}</b></td><td class="num-cell">${r.c?r.c.n:0}</td><td class="num-cell">${r.c?r.c.lost.toFixed(0):0}</td></tr>`).join('');
  const top = D.players.slice(0,10).map(p=>`<tr><td>${plLink(p.name,p.pos)} <span class="aw-pos">${p.pos}</span></td><td>${currentTeamName(p.o)}</td><td>${p.y}</td><td class="num-cell">${p.n}${p.bye?' <span class="note">('+p.bye+' bye)</span>':''}</td><td class="num-cell">${p.ppg.toFixed(1)}</td><td class="num-cell"><b>${p.lost.toFixed(0)}</b></td></tr>`).join('');
  return `<div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Missed starts</th><th class="num-cell">Of them, bye weeks</th><th class="num-cell">Points lost, all years</th><th class="num-cell">${cur} missed</th><th class="num-cell">${cur} points lost</th></tr></thead><tbody>${body}</tbody></table></div>
    <div style="font-weight:700;margin:16px 0 4px">Costliest player-seasons</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Player</th><th>Started by</th><th>Year</th><th class="num-cell">Missed starts</th><th class="num-cell">His PPG when he played</th><th class="num-cell">Points lost</th></tr></thead><tbody>${top}</tbody></table></div>`;
}
function missedSectionHtml(){
  if(typeof NFL_HIST==='undefined' && typeof loadNflHist==='function') loadNflHist().then(()=>{ const w = document.getElementById('missedWrap'); if(w) w.innerHTML = missedBodyHtml(); });
  return `<div id="jump-missed" class="section-title" style="margin-top:32px;">${iconSvg('target')}Games Missed Cost <span class="sub">points lost when a starter did not play</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Counts regular-season weeks a team started a QB, RB, WR or TE who never took the field (inactive, hurt or held out), including players started in their NFL team's bye week. Points lost is his average in the games he did play that year, since the slot scored zero. Needs three or more games played that season to estimate an average. Kickers and defenses are left out.</p>
    <div id="missedWrap">${typeof NFL_HIST==='undefined' ? '<p class="note">Loading box-score history&hellip;</p>' : missedBodyHtml()}</div>
  </div>`;
}
