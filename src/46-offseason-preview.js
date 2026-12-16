/* ============ OFFSEASON PREVIEW: next season's opening power rankings and draft order ============ */
// Rosters reset in a redraft league, so the preview rests on what carries over: the Elo rating (pulled a third of the way back to 100,
// the same rule the season uses between years), scoring per game, and how the season ended.
function previewRows(){
  const years = Object.keys(MATCHUPS).map(Number).filter(y=>SEASONS[y]).sort((a,b)=>a-b), y = years[years.length-1]; if(!y) return null;
  const ids = allOwnerIdsSorted().filter(id=>id!=='rm2' && (SEASONS[y]||[]).some(r=>r.owner===id));
  const elo = computeEloRatingsThrough(y), reg = {}; computeCurrentStandings(y).forEach(r=>{ reg[r.owner] = r; });
  const fin = {}; SEASONS[y].forEach(r=>{ fin[r.owner] = r.rank; });
  const z = (vals)=>{ const m = vals.reduce((s,v)=>s+v,0)/vals.length, sd = Math.sqrt(vals.reduce((s,v)=>s+(v-m)**2,0)/vals.length)||1; return v=>(v-m)/sd; };
  const eloZ = z(ids.map(id=>elo[id])), pfZ = z(ids.map(id=>reg[id]?reg[id].pf/Math.max(1,reg[id].w+reg[id].l+(reg[id].t||0)):0)), finZ = z(ids.map(id=>-fin[id]));
  const rows = ids.map(id=>{ const g = reg[id] ? reg[id].w+reg[id].l+(reg[id].t||0) : 1;
    const score = 0.5*eloZ(elo[id]) + 0.3*pfZ(reg[id]?reg[id].pf/Math.max(1,g):0) + 0.2*finZ(-fin[id]);
    return {id, score, elo: ELO_BASE + (elo[id]-ELO_BASE)*(1-ELO_SEASON_REGRESSION), fin: fin[id], ppg: reg[id]?reg[id].pf/Math.max(1,g):0, rec: reg[id]?`${reg[id].w}-${reg[id].l}`:''}; })
    .sort((a,b)=>b.score-a.score);
  rows.forEach((r,i)=>{ r.rank = i+1; });
  return {year:y, next:y+1, rows};
}
function previewPowerHtml(){
  const P = previewRows(); if(!P) return '';
  const order = (DRAFTS[P.next] && DRAFTS[P.next].order) || null;
  const rows = P.rows.map(r=>`<tr><td class="num-cell">${r.rank}</td><td class="team-name">${currentTeamName(r.id)}</td><td class="num-cell">${r.rec}</td><td class="num-cell">${r.ppg.toFixed(1)}</td><td class="num-cell">#${r.fin}</td><td class="num-cell">${r.elo.toFixed(1)}</td></tr>`).join('');
  return `<div class="section-title minor">${P.next} Preview Power Rankings</div>
    <div class="card" style="padding:12px 16px">
      <p class="note" style="margin:0 0 8px">Rosters reset every year, so this ranks what carries over from ${P.year}: half Elo rating (already pulled a third of the way back to 100), 30% points per game, 20% final finish. It is a starting order, and the draft will reshuffle it.</p>
      <div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell">${P.year} record</th><th class="num-cell">PPG</th><th class="num-cell">Finish</th><th class="num-cell" data-tip="Elo rating going into ${P.next}">Elo</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p style="margin:10px 0 0"><b>${P.next} draft order.</b> ${order ? order.map((o,i)=>`${i+1}. ${currentTeamName(o)}`).join(' &middot; ') : 'Not set yet. The March Madness pool winner picks a slot first (Article VII), and the order posts here once every team has chosen.'}</p>
    </div>`;
}
