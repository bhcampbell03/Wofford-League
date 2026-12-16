/* ============ PAGE: TRADES + DRAFT BOARD ============ */
function pageTrades(){
  if(!TRADES.length){
    return `
      <div class="section-title">Trades</div>
      <div class="card"><p class="note" style="margin:0">No trades entered yet. Send over the details of any trade worth tracking &mdash; date, teams involved, and who sent what &mdash; and I'll add it here.</p></div>
    `;
  }
  const years = [...new Set(TRADES.map(t=>t.year))].sort((a,b)=>b-a);
  const defaultYear = years[0];
  const sorted = [...TRADES].sort((a,b)=> new Date(b.date) - new Date(a.date));
  const defaultIndex = sorted.findIndex(t=>t.year===defaultYear);
  return `
    <div class="section-title">${iconSvg('trade')}Trades</div>

    <div class="section-title">${iconSvg('trade')}All-Time Trade Leaderboard <span class="sub">one row per team, Net Value in points above replacement</span></div>
    <div style="margin-bottom:24px">${renderTeamTradeLeaderboardHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Trade Partners <span class="sub">how often each pair of teams has traded</span></div>
    <div style="margin-bottom:24px">${renderTradePartnerMapHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Best &amp; Worst Trades <span class="sub">every side of every trade, ranked on Net Value</span></div>
    <div style="margin-bottom:24px">${renderBestWorstTradesHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Trade Grades <span class="sub">points since the deal, with what the traded players had already done that season counted as part of the price &middot; 10 most recent shown</span></div>
    <div style="margin-bottom:8px">${renderTradeValueGradeHtml()}</div>
    <p class="note" style="margin:0 0 24px">Each player is worth the started points above replacement he scored for his new team after the trade, plus half of what he had scored earlier that same season. Got = worth of the players a team received; Gave Up = worth of the players it sent away; Net = Got minus Gave Up, so the two sides always mirror each other. Giving away a player who had been carrying a roster costs more than giving away one who was already cold. Draft picks are ignored. The leaderboard above counts after-trade points only.</p>

    <div class="section-title">Trade Network <span class="sub">line thickness = how often that pair has traded</span></div>
    <div class="card" style="margin-bottom:24px">${renderTradeNetworkSvg()}</div>

    <p class="note" style="margin:0 0 24px">Looking for a specific trade or a lopsided one? The <span class="team-name" style="cursor:pointer;display:inline" onclick="goToPage('Analytics',null,'')">Finder</span> on Analytics can filter every trade on record by team, player, year, and lopsidedness.</p>

    <div class="section-title">Trades by Year</div>
    <div style="margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;">
      <select id="tradesYearPick" onchange="
        const y = +this.value;
        const picker = document.getElementById('tradesPickSelect');
        picker.innerHTML = renderTradePickerOptionsHtml(y);
        document.querySelectorAll('.trade-card').forEach(el=>{ el.style.display='none'; });
        if(picker.options.length){
          picker.selectedIndex = 0;
          const card = document.getElementById('tradecard-'+picker.value);
          if(card) card.style.display = '';
        }
        const wrap = document.getElementById('tradeLbWrap');
        if(wrap) wrap.innerHTML = renderTradeLeaderboardHtml(y);
      ">
        ${years.map(y=>`<option value="${y}" ${y===defaultYear?'selected':''}>${y}</option>`).join("")}
      </select>
      <select id="tradesPickSelect" onchange="
        document.querySelectorAll('.trade-card').forEach(el=>{ el.style.display='none'; });
        const card = document.getElementById('tradecard-'+this.value);
        if(card) card.style.display = '';
      ">
        ${renderTradePickerOptionsHtml(defaultYear)}
      </select>
    </div>

    <div class="section-title minor">Trade Leaderboard <span class="sub">this year's trades, best margin to closest</span></div>
    <div id="tradeLbWrap" style="margin-bottom:20px">${renderTradeLeaderboardHtml(defaultYear)}</div>

    ${sorted.map((t,i)=>{
      const grade = gradeTrade(t);
      const sg = v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
      const sideLine = (owner, receivedList, net, recv, gave) => `<div><b>${currentTeamName(owner)}</b> got ${receivedList.join(", ")}${grade?` <span class="${net>0?'luck-pos':net<0?'luck-neg':''}" style="font-weight:700">(Net ${sg(net)} PAR</span><span class="note"> &middot; received ${recv.toFixed(1)}, gave up ${gave.toFixed(1)})</span>`:''}</div>`;
      const weekRows = (details, role) => details.flatMap(d => d.byWeek.map(w=>
        `<tr><td>${d.name}</td><td>${role}</td><td>${w.pos}</td><td class="num-cell">${w.year} Wk${w.week}</td><td class="num-cell">${w.bench?'bench':w.pts}</td><td class="num-cell">${w.bench?'0.0':sg(w.par)}</td></tr>`
      )).join("");
      return `
      <div class="card trade-card" id="tradecard-${i}" style="margin-bottom:8px;padding:9px 14px;border-top:2px solid var(--gold);${i===defaultIndex?'':'display:none'}">
        <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:11px;margin-bottom:3px">
          <span style="font-weight:800;letter-spacing:.5px;color:var(--gold-deep)">${t.year}</span>
          <span class="note" style="font-size:11px">${t.date}</span>
        </div>
        <div style="font-size:13px;line-height:1.5">
          ${sideLine(t.teamA, t.sentB, grade?grade.aNet:0, grade?grade.aRecvPar:0, grade?grade.aGivenPar:0)}
          ${sideLine(t.teamB, t.sentA, grade?grade.bNet:0, grade?grade.bRecvPar:0, grade?grade.bGivenPar:0)}
          ${grade&&grade.inProgress?`<div class="note" style="font-size:11px;margin-top:3px">In progress &mdash; still being graded as the season plays out.</div>`:''}
        </div>
        ${!grade?`<p class="note" style="margin-top:5px;font-size:12px">No weekly scoring data on record for ${t.year} to grade this trade.</p>`:''}
        ${t.note?`<p class="note" style="margin-top:5px;font-size:12px">${t.note}</p>`:''}
        ${grade?`
        <div style="cursor:pointer;font-size:11px;font-weight:700;color:var(--gold-deep);margin-top:6px;" onclick="
          const b=this.nextElementSibling; const open=b.style.display==='block'; b.style.display=open?'none':'block';
          this.querySelector('.tw-arrow').style.transform=open?'rotate(0deg)':'rotate(180deg)';
        ">Week-by-week <span class="tw-arrow" style="display:inline-block;transition:transform .15s">&#9662;</span></div>
        <div style="display:none;margin-top:6px">
          <div class="table-wrap"><table class="sortable">
            <thead><tr><th>Player</th><th>Role</th><th>Pos</th><th class="num-cell">Week</th><th class="num-cell">Pts</th><th class="num-cell" data-tip="Points minus that week's replacement line at his position.">PAR</th></tr></thead>
            <tbody>${weekRows(grade.aDetails,'Got (A)')}${weekRows(grade.bDetails,'Got (B)')}</tbody>
          </table></div>
          <div class="note" style="font-size:12px;margin-top:6px">Gave up (counted wherever they played afterward): ${[...grade.aGaveDetails.map(d=>`${currentTeamName(t.teamA)}: ${d.name} ${d.games} started gm, ${d.par>=0?'+':'\u2212'}${Math.abs(d.par).toFixed(1)} PAR`),...grade.bGaveDetails.map(d=>`${currentTeamName(t.teamB)}: ${d.name} ${d.games} started gm, ${d.par>=0?'+':'\u2212'}${Math.abs(d.par).toFixed(1)} PAR`)].join(' &middot; ')||'none'}</div>
        </div>`:''}
      </div>
    `;}).join("")}

    <div class="footnotes">
      <p><b>Net Value</b> is measured in points above replacement (PAR): a started week is worth the player's points minus that week's replacement line at his position (QB12, RB30, WR30, TE12, K12, the same lines as Player WAR). <b>Received:</b> PAR from the players a team got, counted while that team keeps them on its roster, starting the week the trade took effect. A benched week counts 0. <b>Given up:</b> PAR from the players a team sent away, counted whenever another team starts them after the trade, in this season and every later one. <b>Net Value</b> = received minus given up; positive means the team came out ahead. Because given-up players keep counting after they leave the other team and received players stop counting when they leave yours, most trades read negative. Compare teams with each other, not against zero. Draft picks are ignored.</p>
    </div>
  `;
}

function renderDraftBoard(picks){
  // picks: array of {round, pick, teamOwner, player, position}
  const rounds = [...new Set(picks.map(p=>p.round))].sort((a,b)=>a-b);
  return rounds.map(rnd=>`
    <div class="report-section" style="border-top:2px solid var(--gold);padding-top:10px;margin-top:10px;">
      <h4 style="margin-top:0">Round ${rnd}</h4>
      <table>
        <thead><tr><th class="num-cell" style="text-align:left">Pick</th><th>Team</th><th>Player</th></tr></thead>
        <tbody>
          ${picks.filter(p=>p.round===rnd).sort((a,b)=>a.pick-b.pick).map(p=>`<tr>
            <td>${p.pick}</td><td class="team-name">${currentTeamName(p.teamOwner)}</td><td>${p.player}${p.position?` <span class="note">(${p.position})</span>`:''}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `).join("");
}

// Poster-style "big board" alternative to the round-by-round table above --
// columns are teams (in draft-slot order), rows are rounds, one cell per
// pick. Reads off the same DRAFTS[year].picks/.order data, just laid out
// like a wall-chart draft board instead of a stacked table.
function renderDraftBigBoard(picks, order){
  const rounds = [...new Set(picks.map(p=>p.round))].sort((a,b)=>a-b);
  const byRoundTeam = {};
  picks.forEach(p=>{ byRoundTeam[`${p.round}-${p.teamOwner}`] = p; });
  return `
    <div class="table-wrap">
    <div style="display:grid;grid-template-columns:44px repeat(${order.length}, minmax(96px,1fr));gap:3px;min-width:${96*order.length+44}px">
      <div></div>
      ${order.map(id=>`<div style="text-align:center;font-weight:800;font-size:11px;color:${ownerColor(id)};padding:4px 2px;white-space:nowrap;">${currentTeamName(id)}</div>`).join("")}
      ${rounds.map(rnd=>`
        <div style="display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:var(--muted)">R${rnd}</div>
        ${order.map(id=>{
          const p = byRoundTeam[`${rnd}-${id}`];
          return `<div style="background:var(--panel2);border:1px solid var(--line);border-top:3px solid ${ownerColor(id)};border-radius:6px;padding:5px 6px;font-size:11px;min-height:36px;">
            ${p ? `<div style="font-weight:700">${p.player}</div><div class="note" style="font-size:10px">${p.position||''}</div>` : '<span class="note">&mdash;</span>'}
          </div>`;
        }).join("")}
      `).join("")}
    </div>
    </div>
  `;
}

