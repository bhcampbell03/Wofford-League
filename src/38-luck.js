// ===================== Luck: career totals, season leaderboard, running total =====================
function luckData(){
  const years = Object.keys(MATCHUPS).map(Number).filter(y=>luckWeeks(y).length).sort((a,b)=>a-b);
  const seasons = [], career = {};
  years.forEach(y=>ownersForYears([y]).forEach(id=>{
    if(id==='rm2') return;
    const r = luckRating(id,y); if(r.actualW==null) return;
    const t = seasonTotalsFromGames(id,y);
    seasons.push({id, y, w:t.w, l:t.l, xW:r.xW, luck:r.luck});
    const c = career[id] || (career[id] = {id, by:{}, total:0});
    c.by[y] = r.luck; c.total = round1(c.total+r.luck);
  }));
  return {years, seasons, career:Object.values(career).sort((a,b)=>a.total-b.total)};
}
function luckCell(v, bold){
  if(v==null) return '<td class="num-cell">&mdash;</td>';
  return `<td class="num-cell ${v<0?'luck-neg':v>0?'luck-pos':''}">${bold?'<b>':''}${v>0?'+':''}${v.toFixed(1)}${bold?'</b>':''}</td>`;
}
function luckSectionHtml(){
  const d = luckData(), live = currentSeasonInProgressYear();
  const yr = y => y===live ? `${y}*` : y;
  const board = (title, rows) => `<div style="flex:1;min-width:300px"><h3 style="margin:0 0 6px">${title}</h3><div class="table-wrap"><table class="table-compact">
    <thead><tr><th>Team</th><th class="num-cell">Season</th><th class="num-cell">Record</th><th class="num-cell">Exp. wins</th><th class="num-cell">Luck</th></tr></thead><tbody>
    ${rows.map(s=>`<tr><td class="team-name">${currentTeamName(s.id)}</td><td class="num-cell">${yr(s.y)}</td><td class="num-cell">${s.w}-${s.l}</td><td class="num-cell">${s.xW.toFixed(1)}</td>${luckCell(s.luck)}</tr>`).join('')}
    </tbody></table></div></div>`;
  const bad = d.seasons.slice().sort((a,b)=>a.luck-b.luck).slice(0,5), good = d.seasons.slice().sort((a,b)=>b.luck-a.luck).slice(0,5);
  return `<div id="jump-luck" class="section-title" style="margin-top:28px">Luck <span class="sub">wins above or below what your scores earned; negative is bad luck; regular season only</span></div>
    <p style="margin:0 0 14px">Negative means bad luck: <b>-2.0</b> is two wins your scores earned that you did not get.</p>
    <h3 style="margin:0 0 6px">Career total</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th>${d.years.map(y=>`<th class="num-cell">${yr(y)}</th>`).join('')}<th class="num-cell">Career</th></tr></thead><tbody>
      ${d.career.map(c=>`<tr><td class="team-name">${currentTeamName(c.id)}</td>${d.years.map(y=>luckCell(c.by[y])).join('')}${luckCell(c.total,true)}</tr>`).join('')}
    </tbody></table></div>
    ${live?`<p style="margin:6px 0 0;font-size:12px;color:var(--muted)">*${live} is still being played, so its numbers can move.</p>`:''}
    <div style="display:flex;flex-wrap:wrap;gap:20px;margin:20px 0">${board('Unluckiest seasons',bad)}${board('Luckiest seasons',good)}</div>
    <div class="chart-toolbar"><h3 style="margin:0">Running total</h3>
      <select id="luckHighlight" aria-label="Highlight a team"><option value="">All teams</option>${d.career.map(c=>`<option value="${c.id}">${currentTeamName(c.id)}</option>`).join('')}</select></div>
    <div class="chart-wrap" style="height:460px;margin-bottom:28px"><canvas id="chartLuckRunning" role="img" aria-label="Running total of luck for each team, week by week"></canvas></div>`;
}
let luckChart = null;
function mountLuckChart(){
  const canvas = document.getElementById('chartLuckRunning');
  if(!canvas || typeof Chart==='undefined') return;
  const d = luckData();
  const weeks = []; d.years.forEach(y=>[...new Set(luckWeeks(y).map(r=>r.w))].forEach(w=>weeks.push({y,w})));
  const sets = d.career.map(c=>{
    let sum = 0, started = false;
    const data = weeks.map(k=>{
      const r = luckWeeks(k.y).find(x=>x.w===k.w && x.owner===c.id);
      if(r){ sum += r.win-r.exp; started = true; }
      return started ? round1(sum) : null;
    });
    const color = (OWNERS[c.id]||{}).color || '#6C757D';
    return {id:c.id, label:currentTeamName(c.id), data, color, borderColor:color, backgroundColor:color, borderWidth:2, pointRadius:0, pointHoverRadius:4};
  });
  if(luckChart) luckChart.destroy();
  luckChart = new Chart(canvas, {
    type:'line',
    data:{ labels:weeks.map(k=>`${k.y} Wk ${k.w}`), datasets:sets },
    options:{ responsive:true, maintainAspectRatio:false, interaction:{mode:'nearest', intersect:false},
      plugins:{ datalabels:{display:false}, legend:{position:'bottom', labels:{boxWidth:10, font:{size:11}}} },
      scales:{ x:{ ticks:{ autoSkip:false, maxRotation:0, callback:(v,i)=>weeks[i].w===weeks[0].w ? weeks[i].y : '' }, grid:{ color:ctx=>weeks[ctx.index]&&weeks[ctx.index].w===weeks[0].w?'rgba(0,0,0,.2)':'transparent' } },
        y:{ title:{display:true, text:'Luck (negative = bad luck)'}, grid:{ color:ctx=>ctx.tick.value===0?'rgba(0,0,0,.5)':'rgba(0,0,0,.08)' } } } }
  });
  const pick = document.getElementById('luckHighlight');
  if(pick) pick.onchange = ()=>{
    luckChart.data.datasets.forEach(s=>{ const on = !pick.value || s.id===pick.value;
      s.borderColor = on ? s.color : 'rgba(150,150,150,.25)'; s.borderWidth = pick.value && on ? 4 : 2; s.order = on ? 0 : 1; });
    luckChart.update();
  };
}
