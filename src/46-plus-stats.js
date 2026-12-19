/* ============ PF+ AND PA+ : points for and against indexed to the league average (100 = average) ============ */
// PF+ = 100 x (team points per game / league points per game). PA+ = 100 x (league points per game / team points allowed per game), so above 100 is better on both.
// Regular season only, per game, the league average taken from that season's own games. Games against Ryan Methot's team count toward everyone else's numbers and the league average, but his own team is never listed.
const _plusCache = {};
function plusStats(year){
  const games = qfRegularGames(year, true), key = year+':'+games.length; if(_plusCache[key]) return _plusCache[key];
  const t = {}; let pf = 0;
  games.forEach(g=>{ [[g.a,g.sa,g.sb],[g.b,g.sb,g.sa]].forEach(([o,f,p])=>{ const r = t[o] || (t[o] = {g:0, pf:0, pa:0}); r.g++; r.pf += f; r.pa += p; pf += f; }); });
  const lg = games.length ? pf/(games.length*2) : 0, out = {};
  Object.keys(t).filter(o=>o!=='rm2').forEach(o=>{ const r = t[o]; out[o] = {g:r.g, ppg:r.pf/r.g, apg:r.pa/r.g, lg, pfp:lg&&r.pf?100*(r.pf/r.g)/lg:null, pap:lg&&r.pa?100*lg/(r.pa/r.g):null}; });
  return _plusCache[key] = out;
}
function plusCareer(owner){
  let g = 0, a = 0, b = 0;
  qfYears().forEach(y=>{ const r = plusStats(y)[owner]; if(r && r.pfp!=null){ g += r.g; a += r.pfp*r.g; b += r.pap*r.g; } });
  return g ? {g, pfp:a/g, pap:b/g} : null;
}
const plusFmt = x => x==null ? '&mdash;' : x.toFixed(1);
// Shade by distance from 100 so a quick scan finds the strong and weak seasons.
const plusCls = x => x==null ? '' : x>=110 ? 'luck-pos' : x<=90 ? 'luck-neg' : '';
const PLUS_TIP_PF = 'PF+: points per game as a percentage of the league average that season. 100 is average, 110 is 10% more scoring than average.';
const PLUS_TIP_PA = 'PA+: the league average points per game as a percentage of the points this team allowed per game. 100 is average; above 100 means fewer points allowed than average (mostly a result of the opponents drawn).';

/* ---------- Analytics section: every season and career ---------- */
let _plusMode = 'pfp';
function plusSetMode(m){ _plusMode = m; const el = document.getElementById('plusBody'); if(el) el.innerHTML = plusBodyHtml(); }
function plusBodyHtml(){
  const ys = qfYears(), owners = QF_OWNERS().filter(o=>ys.some(y=>plusStats(y)[o]));
  const k = _plusMode, val = r=>r ? r[k] : null;
  const rows = owners.map(o=>{ const c = plusCareer(o); return {o, c:c?c[k]:null, byYear:ys.map(y=>val(plusStats(y)[o]))}; }).sort((a,b)=>(b.c||0)-(a.c||0));
  return `<div class="chart-toolbar" style="margin-bottom:8px"><span class="note" style="margin:0 8px 0 0">Show</span>
      <button type="button" class="toggle-btn${k==='pfp'?' active':''}" onclick="plusSetMode('pfp')">PF+ (scoring)</button>
      <button type="button" class="toggle-btn${k==='pap'?' active':''}" onclick="plusSetMode('pap')">PA+ (points allowed)</button></div>
    <div class="table-wrap"><table class="sortable"><thead><tr><th>Team</th>${ys.map(y=>`<th class="num-cell">${y}${isProvisionalYear(y)?'*':''}</th>`).join('')}<th class="num-cell" data-tip="Game-weighted average of the seasons.">Career</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td>${r.byYear.map(v=>`<td class="num-cell ${plusCls(v)}">${plusFmt(v)}</td>`).join('')}<td class="num-cell"><b>${plusFmt(r.c)}</b></td></tr>`).join('')}
    </tbody></table></div>
    <p class="note" style="margin:8px 0 0">${k==='pfp'?'PF+ is a team\'s points per game as a percentage of that season\'s league average. Green is 110 or more, red is 90 or less.':'PA+ is the league average points per game as a percentage of the points a team allowed per game, so above 100 means fewer points allowed. Points against is mostly the opponents\' own scoring, so treat PA+ as a read on schedule, next to PF+.'} ${ys.some(isProvisionalYear)?'* Regular season to date.':''}</p>`;
}
function plusStatsHtml(){
  return `<div id="jump-plusstats" class="section-title" style="margin-top:32px;">${iconSvg('standings')}PF+ and PA+ <span class="sub">points for and against, indexed to the league average</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Borrowed from baseball's plus stats: 100 is the league average for that season, so a 112 PF+ means 12% more scoring than the average team. Because it compares each team with its own season, a 115 in 2023 and a 115 in 2025 mean the same thing. Regular season only; games against Ryan Methot's team count for the other teams, and his own team is not listed.</p><div id="plusBody">${plusBodyHtml()}</div></div>`;
}

// PF+ and PA+ for an owner over a set of seasons, game-weighted.
function plusForYears(owner, years){
  let g = 0, a = 0, b = 0;
  years.forEach(y=>{ const r = plusStats(+y)[owner]; if(r && r.pfp!=null){ g += r.g; a += r.pfp*r.g; b += r.pap*r.g; } });
  return g ? {g, pfp:a/g, pap:b/g} : {g:0, pfp:null, pap:null};
}
const plusTh = '<th class="num-cell" data-tip="'+PLUS_TIP_PF+'">PF+</th><th class="num-cell" data-tip="'+PLUS_TIP_PA+'">PA+</th>';
const plusTd = r => `<td class="num-cell ${plusCls(r.pfp)}">${r.pfp==null?'&mdash;':r.pfp.toFixed(0)}</td><td class="num-cell ${plusCls(r.pap)}">${r.pap==null?'&mdash;':r.pap.toFixed(0)}</td>`;

// PF (PF+) and PA (PA+) in one cell: the plus figure sits in parentheses after the points, same font size. Single quotes so it can live inside a data attribute.
const plusSub = (v, tip) => v==null ? '' : ` <span class='pl-sub ${plusCls(v)}' title='${tip}'>(${v.toFixed(0)})</span>`;
