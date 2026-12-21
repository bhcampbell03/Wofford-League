/* ============ RECORDS PAGE (History > Records & Awards): filter chips and the top scoring games table ============ */
// The page keeps three blocks (Records, Teams, Games). One chip row shows one block or all of them.
let _recFilter = 'records';
const REC_FILTERS = [['records','Records'],['teams','Teams'],['games','Games'],['all','All']];
function recHidden(k){ return (_recFilter==='all' || _recFilter===k) ? '' : ' hidden'; }
function recordsFilterBarHtml(){
  return `<div class="chart-toolbar rec-filter" style="margin:6px 0 14px;gap:6px;align-items:center"><span class="note" style="margin:0">Show</span>${REC_FILTERS.map(([k,l])=>`<button type="button" class="toggle-btn${_recFilter===k?' active':''}" data-rf="${k}" onclick="recSetFilter('${k}')">${l}</button>`).join('')}</div>`;
}
function recSetFilter(k){
  _recFilter = k;
  document.querySelectorAll('.rec-filter .toggle-btn').forEach(b=>b.classList.toggle('active', b.dataset.rf===k));
  document.querySelectorAll('.rec-block').forEach(b=>{ b.hidden = !(k==='all' || b.dataset.rc===k); });
  try{ window.dispatchEvent(new Event('resize')); }catch(e){}
}
// Top single-team scores of all time, regular season and playoff weeks. Ryan Methot's own scores are never listed;
// when he is the opponent his score is left out of the row.
let _recTopN = 20;
function topScoringGames(n){
  const rows = [];
  Object.keys(MATCHUPS).map(Number).forEach(y=>(MATCHUPS[y]||[]).forEach(wk=>(wk.g||[]).forEach(([ta,sa,tb,sb])=>{
    [[ta,sa,tb,sb],[tb,sb,ta,sa]].forEach(([t,s,ot,os])=>{
      const o = ownerForTeam(y,t), oo = ownerForTeam(y,ot);
      if(!o || o==='rm2' || !(s>0)) return;
      rows.push({y, w:wk.w, playoff:!!wk.playoff, o, s, oo, os, win:s>os});
    });
  })));
  rows.sort((a,b)=>b.s-a.s);
  return rows.slice(0, n);
}
function topScoringGamesHtml(){
  const rows = topScoringGames(_recTopN), f1 = v=>v.toFixed(1);
  const body = rows.map((r,i)=>`<tr><td class="num-cell">${i+1}</td><td>${currentTeamName(r.o)}</td><td class="num-cell"><b>${f1(r.s)}</b></td><td>${r.oo ? currentTeamName(r.oo) : '&mdash;'}</td><td class="num-cell">${r.oo==='rm2' ? '&mdash;' : f1(r.os)}</td><td>${r.win?'W':'L'}</td><td>${r.y} ${r.playoff?'playoffs ':''}wk ${r.w}</td></tr>`).join('');
  return `<div id="jump-topgames" class="section-title" style="margin-top:32px">${iconSvg('chart')}Top ${_recTopN} Scoring Games <span class="sub">highest single-team scores, regular season and playoffs</span></div>
  <div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="table-compact sortable"><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell">Score</th><th>Opponent</th><th class="num-cell">Their score</th><th>Result</th><th>When</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
}
