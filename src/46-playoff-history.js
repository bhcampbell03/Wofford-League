/* ============ HISTORY > PLAYOFFS: every bracket, each owner's playoff record, seed history, home-field edge ============ */
let _phYear = null;
function playoffHistoryYears(){
  return Object.keys(PLAYOFF_QUALIFIERS).map(Number).filter(y=>{ try{ return buildChampionshipPath(y).rounds.length>0; }catch(e){ return false; } }).sort((a,b)=>b-a);
}
// Per owner: seasons in the bracket, games, titles and title games. Counts the championship bracket only.
function playoffOwnerRows(){
  const R = {};
  const get = id=>R[id]||(R[id]={id, seasons:0, gw:0, gl:0, finals:0, titles:0, pf:0, n:0});
  playoffHistoryYears().forEach(y=>{
    (PLAYOFF_QUALIFIERS[y]||[]).forEach(id=>{ if(id!=='rm2') get(id).seasons++; });
    const path = buildChampionshipPath(y), last = path.rounds.length-1;
    path.rounds.forEach((r,ri)=>r.games.forEach(g=>{
      [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([o,s,t])=>{ if(!o||o==='rm2') return; const x = get(o); s>t ? x.gw++ : x.gl++; x.pf += s; x.n++; if(g.isChamp||ri===last){ x.finals++; if(s>t) x.titles++; } });
    }));
  });
  return Object.values(R).sort((a,b)=>b.titles-a.titles||b.finals-a.finals||b.gw-a.gw||b.seasons-a.seasons);
}
let _phView = "season", _phTeam = "", _phRound = "";
function playoffGameRows(){
  const out = [];
  playoffHistoryYears().forEach(y=>{
    let seed = {}; try{ seed = playoffSeeds(y); }catch(e){}
    const path = buildChampionshipPath(y), n = path.rounds.length;
    path.rounds.forEach((r,ri)=>r.games.forEach(g=>{
      const aw = g.sA>g.sB, w = aw?g.oA:g.oB, l = aw?g.oB:g.oA, ws = Math.max(g.sA,g.sB), ls = Math.min(g.sA,g.sB);
      const rn = ["Championship","Semifinal","Wild Card"][n-1-ri] || "Round "+(ri+1);
      out.push({y, rn, w, l, ws, ls, sw:seed[w]||null, sl:seed[l]||null, upset: !!(seed[w]&&seed[l]&&seed[w]>seed[l])});
    }));
  });
  return out.sort((a,b)=>b.y-a.y || ["Championship","Semifinal","Wild Card"].indexOf(a.rn)-["Championship","Semifinal","Wild Card"].indexOf(b.rn));
}
function phSet(k,v){ if(k==='view') _phView = v; else if(k==='team') _phTeam = v; else if(k==='round') _phRound = v; renderPage(); }
function playoffResultsHtml(){
  const all = playoffGameRows(), rounds = ["Wild Card","Semifinal","Championship"];
  const rows = all.filter(g=>(!_phTeam||g.w===_phTeam||g.l===_phTeam) && (!_phRound||g.rn===_phRound));
  const ids = [...new Set(all.flatMap(g=>[g.w,g.l]))].filter(id=>id&&id!=='rm2').sort((a,b)=>currentTeamName(a).localeCompare(currentTeamName(b)));
  const sd = x=>x?`<span class="note" style="margin:0">#${x}</span> `:'';
  const body = rows.map(g=>`<tr><td>${g.y}</td><td>${g.rn}</td><td class="team-name">${sd(g.sw)}${currentTeamName(g.w)}${g.upset?' <span class="note" style="margin:0">upset</span>':''}</td><td class="num-cell">${g.ws.toFixed(1)}&ndash;${g.ls.toFixed(1)}</td><td class="team-name">${sd(g.sl)}${currentTeamName(g.l)}</td></tr>`).join('');
  const hi = all.slice().sort((a,b)=>b.ws-a.ws)[0], bl = all.slice().sort((a,b)=>(b.ws-b.ls)-(a.ws-a.ls))[0], cl = all.slice().sort((a,b)=>(a.ws-a.ls)-(b.ws-b.ls))[0];
  const line = (k,g)=>g?`<li><b>${k}.</b> ${currentTeamName(g.w)} ${g.ws.toFixed(1)}&ndash;${g.ls.toFixed(1)} over ${currentTeamName(g.l)}, ${g.y} ${g.rn.toLowerCase()}</li>`:'';
  return `<div class="section-title minor" style="margin-top:6px">Every playoff game, all time</div>
    <ul style="margin:0 0 10px;padding-left:18px;line-height:1.7">${line('Highest score',hi)}${line('Biggest blowout',bl)}${line('Closest game',cl)}</ul>
    <div class="chart-toolbar" style="margin-bottom:8px"><label class="note">Team <select onchange="phSet('team',this.value)"><option value="">All teams</option>${ids.map(id=>`<option value="${id}" ${id===_phTeam?'selected':''}>${currentTeamName(id)}</option>`).join('')}</select></label>
      <label class="note">Round <select onchange="phSet('round',this.value)"><option value="">All rounds</option>${rounds.map(r=>`<option ${r===_phRound?'selected':''}>${r}</option>`).join('')}</select></label>
      <span class="note">${rows.length} game${rows.length===1?'':'s'}</span></div>
    <div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th>Round</th><th>Winner</th><th class="num-cell">Score</th><th>Loser</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
}
function pagePlayoffHistory(){
  const ys = playoffHistoryYears(); if(!ys.length) return '<div class="section-title">Playoff History</div><p class="note">No playoffs on record yet.</p>';
  if(!_phYear || !ys.includes(_phYear)) _phYear = ys[0];
  const tabs = `<div class="chart-toolbar" style="margin:6px 0 12px">${[["season","By Season"],["all","All-Time Results"]].map(([k,l])=>`<button type="button" class="toggle-btn${_phView===k?' active':''}" onclick="phSet('view','${k}')">${l}</button>`).join('')}</div>`;
  const head = `<div class="section-title">Playoff History <span class="sub">${ys[ys.length-1]}&ndash;${ys[0]}, championship bracket</span></div>${tabs}`;
  if(_phView==='season'){
    const sel = `<label class="note">Season <select onchange="_phYear=+this.value;renderPage()">${ys.map(y=>`<option value="${y}" ${y===_phYear?'selected':''}>${y}</option>`).join('')}</select></label>`;
    const ch = CHAMPIONS.find(c=>c.year===_phYear);
    return `${head}${sel}${ch?`<p style="margin:8px 0 0">${_phYear} champion: <b>${currentTeamName(ch.owner)}</b></p>`:''}<div style="margin-top:8px">${renderBracketHtml(_phYear)}</div>`;
  }
  const rows = playoffOwnerRows().map(r=>`<tr><td class="team-name">${currentTeamName(r.id)}</td><td class="num-cell">${r.seasons}</td><td class="num-cell">${r.gw}-${r.gl}</td><td class="num-cell">${r.n?(r.gw/r.n*100).toFixed(0)+'%':'&mdash;'}</td><td class="num-cell">${r.n?(r.pf/r.n).toFixed(1):'&mdash;'}</td><td class="num-cell">${r.finals}</td><td class="num-cell">${r.titles||'&mdash;'}</td></tr>`).join('');
  return `${head}<div class="section-title minor" style="margin-top:6px">Playoff record by owner</div>
    <div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Seasons</th><th class="num-cell">Game record</th><th class="num-cell">Win%</th><th class="num-cell">Avg score</th><th class="num-cell">Title games</th><th class="num-cell">Titles</th></tr></thead><tbody>${rows}</tbody></table></div></div>
    <div style="height:18px"></div>${playoffResultsHtml()}
    ${seedHistoryHtml()}
    ${homeFieldEdgeHtml()}`;
}

// Extended columns for All-Time Results in Playoffs mode: bracket games only (championship bracket).
let _poxCache = null;
function playoffExtStats(id){
  if(!_poxCache){
    const R = {};
    const get = o=>R[o]||(R[o]={seasons:0, finals:0, f:[], a:[], bw:0, bl:0, seeds:[]});
    playoffHistoryYears().forEach(y=>{
      let seed = {}; try{ seed = playoffSeeds(y); }catch(e){}
      (PLAYOFF_QUALIFIERS[y]||[]).forEach(o=>{ const x = get(o); x.seasons++; if(seed[o]) x.seeds.push(seed[o]); });
      const path = buildChampionshipPath(y), last = path.rounds.length-1;
      path.rounds.forEach((r,ri)=>r.games.forEach(g=>[[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([o,s,t])=>{
        if(!o) return; const x = get(o); x.f.push(s); x.a.push(t); if(g.isChamp||ri===last) x.finals++;
        if(Math.abs(s-t)>=30){ s>t ? x.bw++ : x.bl++; } })));
    });
    _poxCache = R;
  }
  const x = _poxCache[id], m = a=>a.length ? a.reduce((p,q)=>p+q,0)/a.length : null, f1 = v=>v==null?'&mdash;':v.toFixed(1);
  if(!x) return {seasons:0, finals:0, avgF:'&mdash;', avgA:'&mdash;', hi:'&mdash;', lo:'&mdash;', bw:0, bl:0, seed:'&mdash;'};
  return {seasons:x.seasons, finals:x.finals, avgF:f1(m(x.f)), avgA:f1(m(x.a)), hi:x.f.length?Math.max(...x.f).toFixed(1):'&mdash;', lo:x.f.length?Math.min(...x.f).toFixed(1):'&mdash;', bw:x.bw, bl:x.bl, seed:f1(m(x.seeds))};
}
