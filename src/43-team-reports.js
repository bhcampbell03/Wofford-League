/* ============ PAGE: TEAM REPORTS ============ */

/* ============ PAGE: MANAGER REPORT CARD ============ */

// Combined Team Hub: grades + drafting snapshot (formerly Manager Report Card,
// minus the Luck by Season table and Injury Luck card -- both removed on
// request since this page is meant to grade skill, not season-to-season
// bounce), the full career report / trading card (formerly Team Reports), and
// the profile/bio/photo (formerly Team Profiles), all driven by one owner
// selector instead of three separate pages and three separate dropdowns.
// Compare Teams: career-level side-by-side for any two owners, plus their
// head-to-head record if they've ever played each other.
function managerGradeFor(id){
  const tGrade = teamGrade(id);
  const dGrade = franchiseDraftGradeFor(id).score;
  return Math.max(0, Math.min(100, tGrade*0.65 + dGrade*0.35));
}

function compareTeamsHtml(idA, idB){
  if(idA===idB) return `<p class="note">Pick two different teams.</p>`;
  const cs = careerStats();
  const csA = cs[idA], csB = cs[idB];
  const h2h = h2hRecord(idA, idB);
  const meetings = h2h.aWins + h2h.bWins;

  const row = (label, a, b) => `<tr><td class="num-cell" style="text-align:right;font-weight:700;width:33%;padding:3px 6px;font-size:13px;">${a}</td><td style="text-align:center;color:var(--muted);font-size:11px;padding:3px 4px;">${label}</td><td class="num-cell" style="font-weight:700;width:33%;padding:3px 6px;font-size:13px;">${b}</td></tr>`;

  return `
    <div class="card" style="padding:10px 14px">
      <div style="display:flex;justify-content:space-between;margin-bottom:4px">
        <div class="team-name" style="font-size:13px">${currentTeamName(idA)}</div>
        <div class="team-name" style="font-size:13px">${currentTeamName(idB)}</div>
      </div>
      <table style="width:100%;border-collapse:collapse">
        <tbody>
          ${row('All-Time Record', `${csA.w}-${csA.l}`, `${csB.w}-${csB.l}`)}
          ${row('All-Time Win%', csA.w+csA.l?pctFmt(csA.w/(csA.w+csA.l)):'&mdash;', csB.w+csB.l?pctFmt(csB.w/(csB.w+csB.l)):'&mdash;')}
          ${row('Head-to-Head Record', meetings?h2h.aWins:'&mdash;', meetings?h2h.bWins:'&mdash;')}
          ${row('Head-to-Head Points', meetings?h2h.aPts.toFixed(1):'&mdash;', meetings?h2h.bPts.toFixed(1):'&mdash;')}
        </tbody>
      </table>
      <div class="note" style="text-align:center;margin-top:4px;font-size:11px">${meetings>0 ? `${meetings} all-time meeting${meetings>1?'s':''} &mdash; ${h2h.aWins===h2h.bWins?'series tied':`${currentTeamName(h2h.aWins>h2h.bWins?idA:idB)} leads the series`} ${h2h.aWins===h2h.bWins?'':`${Math.max(h2h.aWins,h2h.bWins)}-${Math.min(h2h.aWins,h2h.bWins)}`}` : 'No head-to-head meetings on record.'}</div>
    </div>
  `;
}

// Franchise rank-over-time sparkline (Team Hub). points = [{year, rank, final}],
// sorted ascending by year. A point with final:false is the latest season's
// current (not-yet-final) standing, drawn hollow and starred. Rank 1 sits at
// the top of the chart; the rank axis is fixed 1-12, matching league size.
function renderFranchiseRankTimeline(points, color){
  if(!points.length) return `<p class="note">No season-by-season rank on record yet.</p>`;
  if(points.length === 1){
    return `<p class="note">Only one season on record so far (${points[0].year}, #${points[0].rank}) &mdash; the timeline needs at least two to draw a line.</p>`;
  }
  const leftPad=30, rightPad=18, topPad=22, bottomPad=22, plotW=640, rowH=13, n=12;
  const width = leftPad+plotW+rightPad;
  const height = topPad + rowH*(n-1) + bottomPad;
  const xFor = i => leftPad + (i/(points.length-1))*plotW;
  const yFor = rank => topPad + (Math.max(1,Math.min(n,rank))-1)*rowH;
  let d = '';
  points.forEach((p,i)=>{ const x=xFor(i), y=yFor(p.rank); d += (i===0?`M ${x} ${y} `:`L ${x} ${y} `); });
  const gridlines = [1,3,6,9,12].map(r=>`
    <line class="ftl-gridline" x1="${leftPad}" y1="${yFor(r)}" x2="${leftPad+plotW}" y2="${yFor(r)}"/>
    <text class="ftl-rank-label" x="${leftPad-8}" y="${yFor(r)}" text-anchor="end" dominant-baseline="central">#${r}</text>
  `).join('');
  const marks = points.map((p,i)=>{
    const x=xFor(i), y=yFor(p.rank);
    const hollow = p.final===false;
    return `
    <circle class="ftl-dot" cx="${x}" cy="${y}" r="4.5" fill="${hollow?'var(--panel)':color}" stroke="${color}"/>
    <text class="ftl-dot-label" x="${x}" y="${y-9}" text-anchor="middle" fill="${color}">#${p.rank}${hollow?'*':''}</text>
    <text class="ftl-year-label" x="${x}" y="${topPad+rowH*(n-1)+18}" text-anchor="middle">${p.year}</text>`;
  }).join('');
  return `
    <div class="franchise-timeline-wrap">
      <svg class="franchise-timeline-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Final standing by season">
        ${gridlines}
        <path class="ftl-line" d="${d}" stroke="${color}"/>
        ${marks}
      </svg>
    </div>
    ${points.some(p=>p.final===false) ? `<p class="note" style="margin-top:2px">*Current standing &mdash; season still in progress.</p>` : ''}
  `;
}

// Franchise Draft History (Team Hub) -- every pick this owner has made,
// grouped by year, most recent first. Years with no entered picks (DRAFTS[y]
// .picks === null, e.g. the current season before results are in) are skipped.
function franchiseDraftHistoryHtml(id){
  const years = Object.keys(DRAFTS).map(Number).sort((a,b)=>b-a);
  const blocks = years.map(year=>{
    const d = DRAFTS[year];
    if(!d || !d.picks) return null;
    const picks = d.picks.filter(p=>p.teamOwner===id).sort((a,b)=> a.round-b.round || a.pick-b.pick);
    if(!picks.length) return null;
    const scored = draftPicksWithPPG(year), base = draftRoundBaseline();
    const ppgOf = p=>{ const m = scored.find(x=>x.round===p.round && x.pick===p.pick); return m && m.ppg!=null ? m : null; };
    return `
    <div class="report-section">
      <h4>${year}</h4>
      <table class="sortable">
        <thead><tr><th class="num-cell">Round</th><th class="num-cell">Pick</th><th>Player</th><th>Position</th><th class="num-cell" data-tip="Points per game this player scored in ${year}, in the weeks he was on a roster.">${year} PPG</th><th class="num-cell" data-tip="PPG minus the league's average PPG for picks in the same round, across every completed draft. Positive = outproduced the slot. Kickers and defenses are not graded.">vs Round Avg</th></tr></thead>
        <tbody>
          ${picks.map(p=>{ const m = ppgOf(p); const v = m && base[p.round]!=null ? m.ppg-base[p.round] : null; return `<tr><td class="num-cell">${p.round}</td><td class="num-cell">${p.pick}</td><td>${p.player}</td><td>${p.position}</td><td class="num-cell">${m?m.ppg.toFixed(1):'&mdash;'}</td><td class="num-cell">${v==null?'&mdash;':(v>=0?'+':'')+v.toFixed(1)}</td></tr>`; }).join("")}
        </tbody>
      </table>
    </div>`;
  }).filter(Boolean);
  return blocks.length ? blocks.join("") : `<p class="note">No draft picks on record for this franchise yet.</p>`;
}

// Franchise Trade History (Team Hub) -- every trade this owner was party to,
// most recent first, showing what they received/sent and (when gradeTrade
// can score it) their per-game value diff from that trade.
function franchiseTradeHistoryHtml(id){
  const trades = TRADES.filter(t=>t.teamA===id || t.teamB===id)
    .sort((a,b)=> (b.date||String(b.year)).localeCompare(a.date||String(a.year)));
  if(!trades.length) return `<p class="note">No trades on record for this franchise yet.</p>`;
  return `
    <div class="table-wrap">
    <table>
      <thead><tr><th>Date</th><th>Partner</th><th>Received</th><th>Sent</th><th class="num-cell">Grade</th></tr></thead>
      <tbody>
        ${trades.map(t=>{
          const mine = t.teamA===id;
          const partner = mine ? t.teamB : t.teamA;
          const got = mine ? t.sentB : t.sentA;
          const gave = mine ? t.sentA : t.sentB;
          const grade = gradeTrade(t);
          let gradeCell = '&mdash;';
          if(grade){
            const myDiff = mine ? grade.aNet : grade.bNet;
            gradeCell = `<span class="${myDiff>0?'luck-pos':myDiff<0?'luck-neg':''}">${myDiff>0?'+':'\u2212'}${Math.abs(myDiff).toFixed(1)} PAR</span>`;
          }
          return `<tr>
            <td>${t.date||t.year}</td>
            <td class="team-name">${currentTeamName(partner)}</td>
            <td style="font-size:12.5px">${got.join(", ")}</td>
            <td style="font-size:12.5px">${gave.join(", ")}</td>
            <td class="num-cell">${gradeCell}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    </div>
  `;
}

// Badges a team has actually earned, checked against data already computed
// elsewhere (career totals, league awards, rivalries, draft rates, and the
// per-season Grade list above) rather than any new scoring of its own, so a
// badge here always traces back to a number shown somewhere else on the site.
function computeMilestoneBadges(id){
  const badges = [];
  const cs = careerStats()[id];
  if(!cs) return badges;
  const awards = computeAwards();
  const rivalries = computeRivalries();
  const seasonGrades = computeSeasonGrades();

  if(cs.titles>0) badges.push({label:`${cs.titles>1?cs.titles+'x ':''}Champion`, detail:`${cs.titles} title${cs.titles>1?'s':''}`});
  if(cs.w>=100) badges.push({label:'100 Career Wins', detail:`${cs.w} wins`});
  else if(cs.w>=50) badges.push({label:'50 Career Wins', detail:`${cs.w} wins`});

  if(awards.winStreak && ownerForTeam(awards.winStreak.year, awards.winStreak.team)===id){
    badges.push({label:'Longest Win Streak', detail:`${awards.winStreak.len} straight, ${awards.winStreak.year}`});
  }
  if(awards.maxPlayoffWins>0 && awards.playoffWinLeaders.includes(id)){
    badges.push({label:'Most Playoff Wins', detail:`${awards.maxPlayoffWins} win${awards.maxPlayoffWins===1?'':'s'}`});
  }
  if(awards.mostImproved && awards.mostImproved.id===id){
    badges.push({label:'Most Improved', detail:`${pctFmt(awards.mostImproved.from.pct)} &rarr; ${pctFmt(awards.mostImproved.to.pct)}`});
  }
  if(rivalries.some(r=>r.domId===id)){
    badges.push({label:'Rivalry Boss', detail:'Dominates at least one flagged rivalry'});
  }
  const sbRow = stealBustRates()[0];
  if(sbRow && sbRow.owner===id){
    badges.push({label:'Best Drafter', detail:"League's best steal rate minus bust rate"});
  }
  if(seasonGrades.length){
    const sorted = seasonGrades.slice().sort((a,b)=>b.grade-a.grade);
    const bestRow = sorted[0], worstRow = sorted[sorted.length-1];
    if(bestRow.owner===id) badges.push({label:'Best Team-Season Ever', detail:`${bestRow.year}, Grade ${bestRow.grade.toFixed(1)}`});
    if(worstRow.owner===id) badges.push({label:'Worst Team-Season Ever', detail:`${worstRow.year}, Grade ${worstRow.grade.toFixed(1)}`, down:true});
  }
  return badges;
}


// ---- Teams landing page: 12 tiles + owner map, fits one screen ----
function pageTeamTiles(){
  const ids = allOwnerIdsSorted().filter(i=>i!=="rm2");
  const cs = careerStats();
  const years = Object.keys(MATCHUPS).map(Number); const yr = years.length ? Math.max(...years) : null;
  const div = id=>Object.keys(CURRENT_DIVISIONS).find(k=>CURRENT_DIVISIONS[k].includes(id))||"";
  const rows = ids.map(id=>{ let rec = null; try{ rec = yr ? seasonTotalsFromGames(id, yr) : null; }catch(e){} return {id, rec}; });
  setTimeout(fitTeamTiles,0); setTimeout(fitTeamTiles,300);
  return `<div class="tt-head"><span class="tt-h1">Franchises</span><span class="tt-sub">Pick a team to open its full page. Hover a state to find its owners.</span></div>
  <div class="tt-wrap">
  <div class="tt-grid">${rows.map(({id,rec})=>{
    const c = cs[id]||{w:0,l:0,titles:0}, g = c.w+c.l;
    const ini = currentTeamName(id).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");
    const loc = TEAM_LOCATIONS[id];
    return `<button type="button" class="tt-tile" data-id="${id}" onclick="_hubOwnerId='${id}';renderPage();window.scrollTo(0,0)" style="--oc:${ownerColor(id)}">
      <span class="tt-top"><span class="tt-av">${ini}</span><span class="tt-titles">${c.titles?`${c.titles} title${c.titles===1?"":"s"}`:""}</span></span>
      <span class="tt-name">${currentTeamName(id)}</span>
      <span class="tt-owner">${ownerName(id)}${div(id)?` &middot; ${div(id)}`:""}</span>
      <span class="tt-loc">${loc?loc.label:"hometown not entered"}</span>
      <span class="tt-stats"><span><b>${c.w}-${c.l}</b><i>career</i></span>${rec?`<span><b>${rec.w}-${rec.l}</b><i>${yr}</i></span>`:""}<span class="tt-dry"><b>${droughtFor(id).l==="reigning"?"Reigning":droughtFor(id).n}</b><i>${droughtFor(id).l==="reigning"?"champion":"year drought"}</i></span></span>
    </button>`; }).join("")}</div>
  ${ownerMapHtml()}
  </div>`;
}
function pageTeamHub(selectedId){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const id = (selectedId && ids.includes(selectedId)) ? selectedId : ids[0];

  const tGrade = teamGrade(id);
  const tLetter = letterGrade(tGrade);
  const draftGrade = franchiseDraftGradeFor(id);
  const dGrade = draftGrade.score;
  const dLetter = draftGrade.letter;
  const managerScore = Math.max(0, Math.min(100, tGrade*0.65 + dGrade*0.35));
  const managerLetter = letterGrade(managerScore);

  const sbRow = stealBustRates().find(r=>r.owner===id);
  const phaseRows = valueByPhase().map(ph=>({label:ph.label, row: ph.rows.find(r=>r.owner===id)})).filter(p=>p.row);
  const bestPhase = phaseRows.length ? [...phaseRows].sort((a,b)=>b.row.avgValue-a.row.avgValue)[0] : null;
  const worstPhase = phaseRows.length ? [...phaseRows].sort((a,b)=>a.row.avgValue-b.row.avgValue)[0] : null;

  const gradesHtml = `
    <div id="jump-th-grades" class="section-title">${iconSvg('grade')}Grades</div>
    <div class="card grade-block">
      <div class="grade-block-top">
        <div class="grade-hero">
          <div class="gnum">${managerLetter}</div>
          <div class="glabel">Manager &middot; ${managerScore.toFixed(0)}</div>
        </div>
        <div class="grade-mini-grid">
          <div class="grade-mini"><div class="gmnum">${tLetter}</div><div class="gmlabel">Team &middot; ${tGrade.toFixed(0)}</div></div>
          <div class="grade-mini" title="How each pick outproduced its round, by points per game in the season it was drafted for"><div class="gmnum">${dLetter}</div><div class="gmlabel">Draft &middot; ${dGrade.toFixed(0)}</div></div>
        </div>
      </div>
      <div class="grade-facts">
        <div><b>Steal/Bust:</b> ${sbRow ? `${(sbRow.stealRate*100).toFixed(0)}% / ${(sbRow.bustRate*100).toFixed(0)}%` : 'n/a'}</div>
        <div><b>Best phase:</b> ${bestPhase ? `${bestPhase.label} <span class="${bestPhase.row.avgValue>=0?'luck-pos':'luck-neg'}">${bestPhase.row.avgValue>=0?'+':''}${bestPhase.row.avgValue.toFixed(1)}</span>` : 'n/a'}</div>
        <div><b>Worst phase:</b> ${worstPhase ? `${worstPhase.label} <span class="luck-neg">${worstPhase.row.avgValue.toFixed(1)}</span>` : 'n/a'}</div>
      </div>
      
    </div>
    ${(()=>{
      const badges = computeMilestoneBadges(id);
      if(!badges.length) return '';
      return `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px">
        ${badges.map(b=>`<span style="font-size:11px;font-weight:700;color:${b.down?'var(--red)':'var(--gold-deep)'};background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:3px 9px;" title="${b.detail}">${b.label}</span>`).join("")}
      </div>`;
    })()}
  `;


  // Trophy case -- a shelf of distinct literal trophies (chalice, cup,
  // shield, star), one per championship on record: League, Commissioner's
  // Cup, Division, and Scoring titles. See TROPHY_TYPES/renderTrophyCaseHtml.
  const trophyCaseHtml = renderTrophyCaseHtml(id);

  const percYears = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a);
  let defaultPercYear = null;
  for(const y of percYears){
    const st = computeCurrentStandings(y).find(r=>r.owner===id);
    if(st && st.games>0){ defaultPercYear = y; break; }
  }
  const defaultPercScope = defaultPercYear!=null ? String(defaultPercYear) : "career";
  const initialPercentiles = buildTeamPercentiles(id, defaultPercScope);
  const percentileHtml = `
    <div id="jump-th-percentiles" class="section-title" style="margin-top:28px;">${iconSvg('percentile')}Percentile Rankings <span class="sub" id="percentileScopeSub">vs. the rest of the league, ${defaultPercScope==="career"?"career":defaultPercScope}</span></div>
    <div class="no-print" style="margin-bottom:10px">
      <select id="percentileScopeSelect" data-owner="${id}">
        ${percYears.map(y=>`<option value="${y}" ${String(y)===defaultPercScope?'selected':''}>${y} Season</option>`).join("")}
        <option value="career" ${defaultPercScope==="career"?'selected':''}>Career</option>
      </select>
    </div>
    <div id="percentileChartContainer">${initialPercentiles ? renderPercentileChart(initialPercentiles) : '<p class="note">No data for this scope yet.</p>'}</div>
  `;

  const cs = careerStats()[id];
  const seasons = Object.keys(SEASONS).map(y=>({year:+y, ...SEASONS[y].find(t=>t.owner===id)})).filter(t=>t.owner);
  const avgRank = cs.ranks.reduce((a,b)=>a+b,0)/cs.ranks.length;
  const grade = teamGrade(id);
  const hist = teamHistory(id);
  const past = hist.slice(0,-1);

  // Rank Over Time -- every final season standing plus, if the latest season
  // is still in progress (no SEASONS entry for it yet), that season's current
  // standing tacked on as an open point.
  const timelinePoints = seasons.slice().sort((a,b)=>a.year-b.year).map(s=>({year:s.year, rank:s.rank, final:true}));
  const latestYear = Math.max(...Object.keys(MATCHUPS).map(Number));
  if(!SEASONS[latestYear]){
    const curStanding = computeCurrentStandings(latestYear).find(r=>r.owner===id);
    if(curStanding && curStanding.games>0) timelinePoints.push({year:latestYear, rank:curStanding.rank, final:false});
  }
  const timelineHtml = `
    <div id="jump-th-timeline" class="section-title" style="margin-top:28px;">${iconSvg('timeline')}Rank Over Time</div>
    ${renderFranchiseRankTimeline(timelinePoints, ownerColor(id))}
  `;

  const others = ids.filter(o=>o!==id && o!=="rm2");
  const h2hRows = others.map(o=>({o, ...h2hRecord(id,o)})).filter(r=>r.aWins+r.bWins>0);
  const best = [...h2hRows].sort((a,b)=> (b.aWins-b.bWins)-(a.aWins-a.bWins))[0];
  const nemesisPool = h2hRows.filter(r=>r.aWins+r.bWins>=2);
  const nemesis = (nemesisPool.length?nemesisPool:h2hRows).length
    ? [...(nemesisPool.length?nemesisPool:h2hRows)].sort((a,b)=> (a.aWins/(a.aWins+a.bWins)) - (b.aWins/(b.aWins+b.bWins)))[0]
    : null;

  const myGamesAll = allGames().filter(g=>g.oA===id||g.oB===id).map(g=>{
    const mine = g.oA===id;
    return {...g, myScore: mine?g.sA:g.sB, oppScore: mine?g.sB:g.sA, oppTeam: mine?g.tB:g.tA};
  });
  const myGamesLow = allGamesForLow().filter(g=>g.oA===id||g.oB===id).map(g=>{
    const mine = g.oA===id;
    return {...g, myScore: mine?g.sA:g.sB, oppTeam: mine?g.tB:g.tA};
  });
  let bestGame=null, worstGame=null;
  myGamesAll.forEach(g=>{ if(!bestGame||g.myScore>bestGame.myScore) bestGame=g; });
  myGamesLow.forEach(g=>{ if(!worstGame||g.myScore<worstGame.myScore) worstGame=g; });

  const vsPlayoffTeams = recordVsPlayoffTeams(id);
  const dt = draftTendencies(id);
  const initials = currentTeamName(id).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");
  const firstYear = seasons.length ? Math.min(...seasons.map(s=>s.year)) : "";

  const reportHtml = `
    <div id="jump-th-report" class="section-title" style="margin-top:28px;">${iconSvg('careerReport')}Career Report <span class="sub">export or print the report</span></div>
    <div class="view-toggle no-print" style="margin-bottom:16px">
      <button type="button" id="reportViewBtn" class="toggle-btn active">Full Report</button>
      <button type="button" id="exportReportBtn" class="toggle-btn">Export / Print</button>
    </div>

    <div id="reportView">
    <div class="report-card">
      <div class="report-head">
        <div class="rname">${currentTeamName(id)}</div>
        <div class="rteam">${ownerName(id)}${past.length?' &middot; formerly '+past.join(', '):''}</div>
      </div>
      <div class="report-body">
        <div class="report-stat-row">
          <div class="report-stat"><div class="v">${cs.w}-${cs.l}</div><div class="l">Career record</div></div>
          <div class="report-stat"><div class="v">${cs.titles || 0}</div><div class="l">Rings</div></div>
          <div class="report-stat"><div class="v">${avgRank.toFixed(1)}</div><div class="l">Avg. finish</div></div>
          <div class="report-stat"><div class="v">${grade.toFixed(1)}</div><div class="l">Team Grade</div></div>
        </div>

        <div class="report-section">
          <h4>Year by Year</h4>
          <table class="sortable">
            <thead><tr><th>Year</th><th>Team</th><th class="num-cell">Record</th><th class="num-cell">Finish</th><th class="num-cell">SOS</th></tr></thead>
            <tbody>
              ${seasons.slice().reverse().map(s=>{
                const sosRow = MATCHUPS[s.year] ? computeSOS(s.year).find(r=>r.id===id) : null;
                return `<tr>
                <td>${s.year}</td>
                <td>${s.team}${s.titles?' 🏆':''}</td>
                <td class="num-cell">${s.w}-${s.l}</td>
                <td class="num-cell">${s.rank}</td>
                <td class="num-cell">${sosRow?sosRow.index.toFixed(1):'&mdash;'}</td>
              </tr>`;
              }).join("")}
            </tbody>
          </table>
          <p class="note" style="margin-top:6px">SOS is how well every other team would have done on that schedule (each replays the team's opponents week by week with the real scores), indexed to a league-average schedule of 100 &mdash; above 100 is tougher, below 100 is easier. Regular season only.</p>
        </div>

        ${h2hRows.length?`
        <div class="report-section">
          <h4>Head-to-Head (${DATA_YEARS})</h4>
          <p class="note" style="margin:0">Best matchup: ${best?`${currentTeamName(best.o)} (${best.aWins}-${best.bWins})`:'&mdash;'}.</p>
          ${nemesis?`
          <div class="nemesis-card">
            <div class="nemesis-label">Nemesis</div>
            <div class="nemesis-name">${currentTeamName(nemesis.o)}</div>
            <div class="nemesis-record">${nemesis.aWins}-${nemesis.bWins} all-time</div>
          </div>`:''}
        </div>`:''}

        ${bestGame?`
        <div class="report-section">
          <h4>Notable Games</h4>
          <div class="matchup-row"><div class="side">Best outing</div><div class="score win">${bestGame.myScore}</div><div class="vs">vs ${bestGame.oppTeam}, ${bestGame.year} Wk${bestGame.week}</div></div>
          ${worstGame?`<div class="matchup-row"><div class="side">Worst outing</div><div class="score">${worstGame.myScore}</div><div class="vs">vs ${worstGame.oppTeam}, ${worstGame.year} Wk${worstGame.week}</div></div>`:''}
        </div>`:''}
      </div>
    </div>
    </div>
  `;

  const historyHtml = `
    <div id="jump-th-draft" class="section-title" style="margin-top:28px;">${iconSvg('draft')}Draft History <span class="sub">click to expand</span></div>
    <details class="th-collapse"><summary>Show draft picks</summary>${franchiseDraftHistoryHtml(id)}</details>
    <div id="jump-th-trades" class="section-title" style="margin-top:28px;">${iconSvg('trade')}Trade History <span class="sub">click to expand</span></div>
    <details class="th-collapse"><summary>Show trades</summary>${franchiseTradeHistoryHtml(id)}</details>
  `;

  const missingIds = ids.filter(oid=>!TEAM_LOCATIONS[oid]);
  const loc = TEAM_LOCATIONS[id];
  const bio = (TEAM_PROFILES[id]||{}).bio;
  const profileHtml = `
    <div id="jump-th-profile" class="section-title" style="margin-top:28px;">Team Profile</div>
    <div class="mgr-card">
      <label class="mgr-photo" id="photo-${id}" for="upload-${id}">+ Add Photo</label>
      <input type="file" accept="image/*" id="upload-${id}" data-owner="${id}" style="display:none">
      <div class="mgr-team">${currentTeamName(id)}</div>
      ${past.length?`<div class="mgr-history">Formerly: ${past.join(", ")}</div>`:''}
      ${loc?`<div class="mgr-history">&#128205; ${loc.label}</div>`:''}
      ${bio?`<p class="note" style="margin-top:8px">${bio}</p>`:''}
      <div class="blurb-box" contenteditable="true" data-placeholder="Add a note about this franchise..."></div>
    </div>
  `;

  return `
    <div class="th-sticky no-print">
      <div class="th-identity">
        <div class="th-avatar" style="background:${ownerColor(id)}">${initials}</div>
        <div>
          <div class="th-name">${currentTeamName(id)}</div>
          <div class="th-owner">${ownerName(id)}${past.length?' &middot; formerly '+past.join(', '):''}</div>
        </div>
      </div>
      <div class="th-quickstats">
        <div class="th-stat"><span class="th-stat-v">${cs.w}-${cs.l}</span><span class="th-stat-l">Career</span></div>
        <div class="th-stat"><span class="th-stat-v">${cs.titles||0}</span><span class="th-stat-l">Rings</span></div>
        <div class="th-stat" title="Finished seasons since this team last won a title"><span class="th-stat-v">${droughtFor(id).v}</span><span class="th-stat-l">${droughtFor(id).never?"Drought":droughtFor(id).l==="reigning"?"Reigning":"Since "+droughtFor(id).last}</span></div>
        <div class="th-stat"><span class="th-stat-v">${managerLetter}</span><span class="th-stat-l">Grade</span></div>
      </div>
      <button type="button" class="filter-chip chip-sm th-back" onclick="_hubOwnerId=null;renderPage();window.scrollTo(0,0)">&larr; All teams</button>
      <select id="hubOwner">${ids.map(oid=>`<option value="${oid}" ${oid===id?'selected':''}>${currentTeamName(oid)}</option>`).join("")}</select>
    </div>
    ${renderJumpNav([
      {id:'jump-th-grades', label:'Grades'},
      {id:'jump-th-seasoncard', label:'Season Card'},
      ...(trophyCaseHtml ? [{id:'jump-th-trophies', label:'Trophy Case'}] : []),
      {id:'jump-th-timeline', label:'Rank Over Time'},
      {id:'jump-th-percentiles', label:'Percentiles'},
      {id:'jump-th-report', label:'Career Report'},
      {id:'jump-th-draft', label:'Draft History'},
      {id:'jump-th-trades', label:'Trade History'},
      {id:'jump-th-profile', label:'Profile'}
    ])}

    ${gradesHtml}
    ${seasonCardSectionHtml(id)}
    ${renderAchievementsHtml(id)}
    ${trophyCaseHtml}
    ${timelineHtml}
    ${percentileHtml}
    ${reportHtml}
    ${ownerProfileHtml(id)}
    ${historyHtml}
    ${profileHtml}
  `;
}

// Team locations and any admin-entered bio/tagline. TEAM_LOCATIONS is above near
// the other league-wide data constants; profiles start empty until entered via Admin.
const TEAM_PROFILES = {};

// Regular-season record against that season's real playoff qualifiers.
function recordVsPlayoffTeams(id){
  const rows = [];
  let totalW=0, totalL=0;
  Object.keys(PLAYOFF_QUALIFIERS).map(Number).forEach(year=>{
    const qualifiers = PLAYOFF_QUALIFIERS[year]||[];
    let w=0,l=0;
    (MATCHUPS[year]||[]).filter(wk=>!wk.playoff).forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(oA===id && qualifiers.includes(oB)){ if(sA>sB) w++; else l++; }
        if(oB===id && qualifiers.includes(oA)){ if(sB>sA) w++; else l++; }
      });
    });
    if(w+l>0){ rows.push({year, w, l}); totalW+=w; totalL+=l; }
  });
  return {rows, totalW, totalL};
}

