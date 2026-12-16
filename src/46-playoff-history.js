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
function pagePlayoffHistory(){
  const ys = playoffHistoryYears(); if(!ys.length) return '<div class="section-title">Playoff History</div><p class="note">No playoffs on record yet.</p>';
  if(!_phYear || !ys.includes(_phYear)) _phYear = ys[0];
  const sel = `<label class="note">Season <select onchange="_phYear=+this.value;renderPage()">${ys.map(y=>`<option value="${y}" ${y===_phYear?'selected':''}>${y}</option>`).join('')}</select></label>`;
  const ch = CHAMPIONS.find(c=>c.year===_phYear);
  const rows = playoffOwnerRows().map(r=>`<tr><td class="team-name">${currentTeamName(r.id)}</td><td class="num-cell">${r.seasons}</td><td class="num-cell">${r.gw}-${r.gl}</td><td class="num-cell">${r.n?(r.gw/r.n*100).toFixed(0)+'%':'&mdash;'}</td><td class="num-cell">${r.n?(r.pf/r.n).toFixed(1):'&mdash;'}</td><td class="num-cell">${r.finals}</td><td class="num-cell">${r.titles||'&mdash;'}</td></tr>`).join('');
  return `<div class="section-title">Playoff History <span class="sub">${ys[ys.length-1]}&ndash;${ys[0]}, championship bracket</span></div>
    ${sel}${ch?`<p style="margin:8px 0 0">${_phYear} champion: <b>${currentTeamName(ch.owner)}</b></p>`:''}
    <div style="margin-top:8px">${renderBracketHtml(_phYear)}</div>
    <div class="section-title minor" style="margin-top:24px">Playoff record by owner</div>
    <div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Seasons</th><th class="num-cell">Game record</th><th class="num-cell">Win%</th><th class="num-cell">Avg score</th><th class="num-cell">Title games</th><th class="num-cell">Titles</th></tr></thead><tbody>${rows}</tbody></table></div></div>
    ${seedHistoryHtml()}
    ${homeFieldEdgeHtml()}`;
}
