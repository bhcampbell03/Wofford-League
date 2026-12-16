/* ============ MILESTONES AND RECORDS AT RISK ============ */
// Round-number career marks that owners are close to, and league records the current season is chasing.
// Career counts include regular season and playoffs; Ryan Methot is excluded like everywhere else.

function milestoneOwnerStats(){
  const st = {};
  const g = allGames().filter(x=>typeof x.sA==='number' && x.oA && x.oB && x.oA!=='rm2' && x.oB!=='rm2')
    .sort((a,b)=>a.year-b.year || a.week-b.week);
  g.forEach(x=>{
    [[x.oA,x.sA,x.sB],[x.oB,x.sB,x.sA]].forEach(([o,pf,pa])=>{
      const s = st[o] = st[o] || {games:0, wins:0, pts:0, seq:[]};
      s.games++; s.pts += pf; if(pf>pa) s.wins++; s.seq.push(pf>pa ? 1 : pf<pa ? -1 : 0);
    });
  });
  return st;
}
function milestoneNextMarks(){
  const st = milestoneOwnerStats(), rows = [];
  const metrics = [
    {k:'games', label:'games played', step:25, fmt:v=>v.toFixed(0), rate:s=>1},
    {k:'wins',  label:'wins',         step:10, fmt:v=>v.toFixed(0), rate:s=>s.wins/s.games},
    {k:'pts',   label:'career points', step:1000, fmt:v=>Math.round(v).toLocaleString('en-US'), rate:s=>s.pts/s.games}
  ];
  Object.keys(st).forEach(o=>{ const s = st[o]; if(s.games<10) return;
    metrics.forEach(m=>{ const now = s[m.k], next = (Math.floor(now/m.step)+1)*m.step, togo = next-now, r = m.rate(s), gamesAway = r>0 ? togo/r : Infinity;
      rows.push({o, m, now, next, togo, gamesAway}); });
  });
  return rows.filter(r=>r.gamesAway<=17).sort((a,b)=>a.gamesAway-b.gamesAway);
}
// Longest win streak anywhere in the record book, and each owner's current one.
function milestoneStreaks(){
  const st = milestoneOwnerStats(), out = {};
  Object.keys(st).forEach(o=>{ let run = 0, best = 0; st[o].seq.forEach(v=>{ if(v===1){ run++; best = Math.max(best,run); } else run = 0; }); out[o] = {best, cur:run}; });
  return out;
}
function milestoneRecords(){
  const years = Object.keys(MATCHUPS).map(Number).sort(), cur = years[years.length-1];
  const regTotal = ((FULL_SCHEDULE[cur]||[]).filter(w=>!w.playoff).length) || 14;
  const out = [];
  // season points for and wins: finished seasons set the record, the current season is measured by its pace
  const seasonTot = y=>{ const t = {}; (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(w=>w.g.forEach(([a,sa,b,sb])=>{
    [[ownerForTeam(y,a),sa,sb],[ownerForTeam(y,b),sb,sa]].forEach(([o,pf,pa])=>{ if(!o||o==='rm2') return; const r = t[o] = t[o]||{pf:0,w:0,g:0}; r.pf += pf; r.g++; if(pf>pa) r.w++; }); })); return t; };
  let bestPf = null, bestW = null;
  years.filter(y=>y!==cur || SEASONS[y]).forEach(y=>{ const t = seasonTot(y); Object.keys(t).forEach(o=>{
    if(!bestPf || t[o].pf>bestPf.v) bestPf = {v:t[o].pf, o, y}; if(!bestW || t[o].w>bestW.v) bestW = {v:t[o].w, o, y}; }); });
  const ct = seasonTot(cur);
  if(!SEASONS[cur]){
    const pace = Object.keys(ct).map(o=>({o, pf:ct[o].pf, pace:ct[o].pf/ct[o].g*regTotal, w:ct[o].w, wpace:ct[o].w/ct[o].g*regTotal, g:ct[o].g})).filter(r=>r.g>=3);
    if(bestPf){ const r = pace.sort((a,b)=>b.pace-a.pace)[0]; if(r && r.pace>=bestPf.v*0.95) out.push({title:'Most points in a regular season', rec:`${bestPf.v.toFixed(1)} by ${currentTeamName(bestPf.o)} (${bestPf.y})`, now:`${currentTeamName(r.o)}: ${r.pf.toFixed(1)} through ${r.g} games, on pace for ${r.pace.toFixed(0)}`, gap:r.pace-bestPf.v, unit:'pts'}); }
    if(bestW){ const r = pace.sort((a,b)=>b.wpace-a.wpace)[0]; if(r && r.wpace>=bestW.v-1) out.push({title:'Most wins in a regular season', rec:`${bestW.v} by ${currentTeamName(bestW.o)} (${bestW.y})`, now:`${currentTeamName(r.o)}: ${r.w}-${r.g-r.w}, on pace for ${r.wpace.toFixed(1)}`, gap:r.wpace-bestW.v, unit:'wins'}); }
  }
  // single-game high score
  const games = allGames().filter(g=>typeof g.sA==='number' && g.oA!=='rm2' && g.oB!=='rm2');
  let hi = null; games.filter(g=>g.year!==cur).forEach(g=>[[g.sA,g.tA,g.year,g.week],[g.sB,g.tB,g.year,g.week]].forEach(([s,t,y,w])=>{ if(!hi||s>hi.s) hi = {s,t,y,w}; }));
  let hiCur = null; games.filter(g=>g.year===cur).forEach(g=>[[g.sA,g.tA,g.week],[g.sB,g.tB,g.week]].forEach(([s,t,w])=>{ if(!hiCur||s>hiCur.s) hiCur = {s,t,w}; }));
  if(hi && hiCur && hiCur.s>=hi.s-15) out.push({title:'Highest single-game score', rec:`${hi.s.toFixed(2)} by ${hi.t} (${hi.y}, week ${hi.w})`, now:`${hiCur.t}: ${hiCur.s.toFixed(2)} in week ${hiCur.w} of ${cur}`, gap:hiCur.s-hi.s, unit:'pts'});
  // win streak
  const sk = milestoneStreaks(), best = Math.max(...Object.values(sk).map(v=>v.best));
  const owners = Object.keys(sk).filter(o=>sk[o].cur>=Math.max(3,best-3)).sort((a,b)=>sk[b].cur-sk[a].cur);
  if(owners.length){ const o = owners[0]; out.push({title:'Longest win streak (counting playoffs, across seasons)', rec:`${best} games`, now:`${currentTeamName(o)}: ${sk[o].cur} in a row right now`, gap:sk[o].cur-best, unit:'games'}); }
  return out;
}
function milestonesSectionHtml(){
  const marks = milestoneNextMarks(), recs = milestoneRecords();
  const nm = o=>currentTeamName(o);
  const mrows = marks.slice(0,14).map(r=>{ const eta = r.m.k==='games' ? `${r.togo}` : `about ${Math.max(1,Math.round(r.gamesAway))}`;
    return `<tr><td>${nm(r.o)}</td><td>${r.m.label}</td><td class="num-cell">${r.m.fmt(r.now)}</td><td class="num-cell"><b>${r.m.fmt(r.next)}</b></td><td class="num-cell">${r.m.fmt(r.togo)}</td><td class="num-cell">${eta}</td></tr>`; }).join('');
  const rrows = recs.map(r=>`<tr><td><b>${r.title}</b></td><td>${r.rec}</td><td>${r.now}</td><td class="num-cell">${r.gap>=0?'Record broken by '+r.gap.toFixed(1):Math.abs(r.gap).toFixed(1)+' '+r.unit+' short'}</td></tr>`).join('');
  return `<div id="jump-milestones" class="section-title" style="margin-top:32px;">${iconSvg('target')}Milestones &amp; Records at Risk <span class="sub">round numbers and records within reach</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Career counts include regular season and playoffs. The last column estimates how many more games it takes at that owner's career rate, and only marks within about a season show up. Ryan Methot is excluded.</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>Mark</th><th class="num-cell">Now</th><th class="num-cell">Next</th><th class="num-cell">To go</th><th class="num-cell">Games away</th></tr></thead><tbody>${mrows || '<tr><td colspan="6">No owner is within a season of a round-number mark.</td></tr>'}</tbody></table></div>
    <div style="font-weight:700;margin:16px 0 4px">Records at risk</div>
    ${recs.length ? `<div class="table-wrap"><table><thead><tr><th>Record</th><th>Holder</th><th>Challenger</th><th class="num-cell">Gap</th></tr></thead><tbody>${rrows}</tbody></table></div>` : '<p class="note" style="margin:0">Nothing this season is close to a league record yet.</p>'}
  </div>`;
}
