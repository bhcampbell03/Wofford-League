/* ============ DERIVED DATA HELPERS ============ */

// Register the datalabels plugin globally but keep it off by default; individual charts
// opt in via their own `datalabels` options so unrelated charts aren't affected.
if(typeof Chart!=="undefined" && typeof ChartDataLabels!=="undefined"){
  Chart.register(ChartDataLabels);
  Chart.defaults.set('plugins.datalabels', { display:false });
}

// Owen Feld's team appears as "Team Ben" in the 2023-2024 source data and in part of 2025's
// scoreboard. The site calls it "#TeamBen" everywhere, so rename it once at load in every
// season's matchups, schedule and box scores.
(function normalizeTeamBen(){
  const fix = n => n==="Team Ben" ? "#TeamBen" : n;
  Object.values(MATCHUPS).forEach(weeks=>weeks.forEach(w=>w.g.forEach(g=>{ g[0]=fix(g[0]); g[2]=fix(g[2]); })));
  if(typeof FULL_SCHEDULE!=="undefined") Object.values(FULL_SCHEDULE).forEach(weeks=>weeks.forEach(w=>w.g.forEach(g=>{ g[0]=fix(g[0]); g[1]=fix(g[1]); })));
  Object.values(PLAYER_SCORES).forEach(season=>Object.values(season).forEach(wk=>{
    if(wk["Team Ben"]){ wk["#TeamBen"] = wk["Team Ben"]; delete wk["Team Ben"]; }
  }));
  if(typeof PRIMETIME_SCHEDULE!=="undefined") Object.values(PRIMETIME_SCHEDULE).forEach(yr=>Object.values(yr).forEach(slots=>Object.keys(slots).forEach(k=>{
    if(Array.isArray(slots[k])) slots[k] = slots[k].map(fix);
  })));
})();

// Past seasons keep no separate schedule, but every game that was played is in MATCHUPS, so a played season's
// schedule is rebuilt from it (same shape as FULL_SCHEDULE[2026]). The current season keeps its stored schedule.
(function schedulesFromPlayedSeasons(){
  Object.keys(MATCHUPS).forEach(y=>{
    if(FULL_SCHEDULE[y]) return;
    FULL_SCHEDULE[y] = MATCHUPS[y].map(w=>{ const o = {w:w.w, g:w.g.map(g=>[g[0], g[2]])}; if(w.playoff) o.playoff = true; return o; });
  });
})();

function ownerName(id){ return OWNERS[id] ? OWNERS[id].name : id; }
function ownerColor(id){ return OWNERS[id] ? OWNERS[id].color : "#888"; }

// The site refers to franchises by team name first. This is the one label used almost everywhere.
function currentTeamName(id){
  if(LATEST_TEAM_NAME[id]) return LATEST_TEAM_NAME[id];
  const years = Object.keys(SEASONS).map(Number).sort();
  for(let i=years.length-1;i>=0;i--){
    const t = SEASONS[years[i]].find(x=>x.owner===id);
    if(t) return t.team;
  }
  return ownerName(id);
}
function teamHistory(id){
  const years = Object.keys(SEASONS).map(Number).sort();
  const names = [];
  years.forEach(y=>{
    const t = SEASONS[y].find(x=>x.owner===id);
    if(t && !names.includes(t.team)) names.push(t.team);
  });
  return names;
}

// The season currently in progress: present in MATCHUPS (live game results
// exist) but with no final SEASONS entry yet (no title/final-rank on record).
// Null once that season's SEASONS entry gets added at year-end.
function currentSeasonInProgressYear(){
  const years = Object.keys(MATCHUPS).map(Number);
  if(!years.length) return null;
  const maxYear = Math.max(...years);
  return SEASONS[maxYear] ? null : maxYear;
}

function careerStats(){
  const stats = {};
  Object.keys(OWNERS).forEach(id=>stats[id]={w:0,l:0,titles:0,ranks:[],years:0,pf:0,pa:0,pfYears:0});
  Object.keys(SEASONS).forEach(year=>{
    SEASONS[year].forEach(t=>{
      const s = stats[t.owner];
      s.w+=t.w; s.l+=t.l; s.titles+=t.titles; s.ranks.push(t.rank); s.years++;
      if(t.pf!=null){ s.pf+=t.pf; s.pa+=t.pa; s.pfYears++; }
    });
  });
  // Fold the in-progress season's win-loss into the career totals so "all-time
  // record" stays current game to game, without counting a partial season
  // toward titles, average finish, or average PF/PA -- those need a season
  // that's actually finished to mean what they say.
  const liveYear = currentSeasonInProgressYear();
  if(liveYear){
    computeCurrentStandings(liveYear).forEach(r=>{
      const s = stats[r.owner];
      if(s && r.games>0){ s.w += r.w; s.l += r.l; }
    });
  }
  return stats;
}

function allGames(){
  const out = [];
  Object.keys(MATCHUPS).forEach(yearStr=>{
    const year = +yearStr;
    MATCHUPS[year].forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB,isChamp])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        out.push({year,week:week.w,playoff:week.playoff||null,champ:!!isChamp,tA,sA,tB,sB,oA,oB});
      });
    });
  });
  return out;
}
// Same as allGames but excludes Week 18 (2024 championship week) from consideration --
// rosters sit healthy starters that week, so it skews "lowest score" stats.
function allGamesForLow(){
  return allGames().filter(g=>!(g.year===2024 && g.week===18));
}

/* ============ GAME FINDER (build-your-own game query) ============ */

// Flattens allGames() into rows with every derived field a filter/sort might
// want (winner/loser split, margin, combined total) computed once up front,
// so the filter and the table renderer never have to re-derive them.
function gameFinderRows(){
  return allGames()
    .filter(g=>typeof g.sA==="number" && typeof g.sB==="number")
    .map(g=>{
      const tie = g.sA===g.sB;
      const winner = tie ? null : (g.sA>g.sB ? g.tA : g.tB);
      const loser = tie ? null : (g.sA>g.sB ? g.tB : g.tA);
      return {
        year:g.year, week:g.week, playoff:g.playoff, champ:g.champ,
        teamA:g.tA, scoreA:g.sA, teamB:g.tB, scoreB:g.sB,
        winner, winnerScore: tie ? g.sA : Math.max(g.sA,g.sB),
        loser, loserScore: tie ? g.sB : Math.min(g.sA,g.sB),
        margin: Math.abs(g.sA-g.sB), total: g.sA+g.sB, tie
      };
    });
}

// Pure filter over gameFinderRows() output. Every bound is inclusive and
// optional (null/undefined/"" means "no limit on this side"). Kept separate
// from the DOM-reading wrapper so it's unit-testable with plain mock rows.
function filterGameFinderRows(rows, f){
  f = f || {};
  const num = v => (v===null || v===undefined || v==="") ? null : Number(v);
  const minTotal = num(f.minTotal), maxTotal = num(f.maxTotal);
  const minMargin = num(f.minMargin), maxMargin = num(f.maxMargin);
  const minWinnerScore = num(f.minWinnerScore), maxWinnerScore = num(f.maxWinnerScore);
  const minLoserScore = num(f.minLoserScore), maxLoserScore = num(f.maxLoserScore);
  const yearFrom = num(f.yearFrom), yearTo = num(f.yearTo);
  return rows.filter(r=>{
    if(f.excludeWeek18 && r.week===18) return false;
    if(f.scope==="regular" && r.playoff) return false;
    if(f.scope==="playoffs" && !r.playoff) return false;
    if(yearFrom!=null && r.year<yearFrom) return false;
    if(yearTo!=null && r.year>yearTo) return false;
    if(f.team && f.team!=="any"){
      if(r.teamA!==f.team && r.teamB!==f.team) return false;
      if(f.result==="wins" && r.winner!==f.team) return false;
      if(f.result==="losses" && r.loser!==f.team) return false;
    }
    if(minTotal!=null && r.total<minTotal) return false;
    if(maxTotal!=null && r.total>maxTotal) return false;
    if(minMargin!=null && r.margin<minMargin) return false;
    if(maxMargin!=null && r.margin>maxMargin) return false;
    if(minWinnerScore!=null && r.winnerScore<minWinnerScore) return false;
    if(maxWinnerScore!=null && r.winnerScore>maxWinnerScore) return false;
    if(minLoserScore!=null && r.loserScore<minLoserScore) return false;
    if(maxLoserScore!=null && r.loserScore>maxLoserScore) return false;
    return true;
  }).sort((a,b)=> b.year-a.year || b.week-a.week);
}

function renderGameFinderTable(rows){
  if(!rows.length) return '<p class="note">No games match these filters.</p>';
  return `
    <table class="sortable table-compact">
      <thead><tr>
        <th>Year</th><th>Week</th><th>Round</th>
        <th>Winner</th><th>Winner Score</th>
        <th>Loser</th><th>Loser Score</th>
        <th>Margin</th><th>Total</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td>${r.year}</td>
          <td>${r.week}</td>
          <td>${r.playoff ? (r.champ?'Championship':r.playoff) : 'Reg. Season'}</td>
          <td>${r.tie ? '&mdash; (tie)' : r.winner}</td>
          <td>${r.winnerScore.toFixed(2)}</td>
          <td>${r.tie ? '&mdash; (tie)' : r.loser}</td>
          <td>${r.loserScore.toFixed(2)}</td>
          <td>${r.margin.toFixed(2)}</td>
          <td>${r.total.toFixed(2)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  `;
}

/* ============ COMBINED FINDER (Games / Streaks / Trades, one tool) ============ */

function renderFinderHtml(){
  const gameTeams = Array.from(new Set(gameFinderRows().flatMap(r=>[r.teamA,r.teamB]))).sort();
  const owners = allOwnerIdsSorted().filter(o=>o!=="rm2");
  return `
    <div class="statslab-controls" style="margin-bottom:6px">
      <div class="statslab-group">
        <div class="statslab-group-label">Find</div>
        <select id="fdType">
          <option value="games">Games</option>
          <option value="streaks">Streaks</option>
          <option value="trades">Trades</option>
        </select>
      </div>
    </div>

    <div class="statslab-controls" id="fdGamesGroup" style="margin-bottom:6px">
      <div class="statslab-group">
        <div class="statslab-group-label">Game Type</div>
        <select id="gfScope">
          <option value="all">All Games</option>
          <option value="regular">Regular Season Only</option>
          <option value="playoffs">Playoffs Only</option>
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Team</div>
        <select id="gfTeam">
          <option value="any">Any Team</option>
          ${gameTeams.map(t=>`<option value="${t}">${t}</option>`).join("")}
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Result</div>
        <select id="gfResult">
          <option value="any">Any</option>
          <option value="wins">Wins Only</option>
          <option value="losses">Losses Only</option>
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Years</div>
        <div class="statslab-range">
          <input type="number" id="gfYearFrom" placeholder="From" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="gfYearTo" placeholder="To" style="width:70px">
        </div>
      </div>
      <details class="fd-more" style="flex-basis:100%"><summary>More filters (score and margin ranges)</summary><div class="statslab-controls" style="margin-top:8px">
      <div class="statslab-group">
        <div class="statslab-group-label">Combined Score</div>
        <div class="statslab-range">
          <input type="number" id="gfMinTotal" placeholder="Min" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="gfMaxTotal" placeholder="Max" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Margin</div>
        <div class="statslab-range">
          <input type="number" id="gfMinMargin" placeholder="Min" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="gfMaxMargin" placeholder="Max" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Winner's Score</div>
        <div class="statslab-range">
          <input type="number" id="gfMinWinnerScore" placeholder="Min" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="gfMaxWinnerScore" placeholder="Max" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Loser's Score</div>
        <div class="statslab-range">
          <input type="number" id="gfMinLoserScore" placeholder="Min" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="gfMaxLoserScore" placeholder="Max" style="width:70px">
        </div>
      </div>
      </div></details>
      <div class="statslab-group">
        <div class="statslab-group-label">&nbsp;</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;white-space:nowrap">
          <input type="checkbox" id="gfExcludeWk18"> Exclude Week 18
        </label>
      </div>
    </div>

    <div class="statslab-controls" id="fdStreaksGroup" style="margin-bottom:6px;display:none">
      <div class="statslab-group">
        <div class="statslab-group-label">Type</div>
        <select id="sfType">
          <option value="any">Win or Loss</option>
          <option value="win">Win Streaks</option>
          <option value="loss">Loss Streaks</option>
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Team</div>
        <select id="sfTeam">
          <option value="any">Any Team</option>
          ${owners.map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Years</div>
        <div class="statslab-range">
          <input type="number" id="sfYearFrom" placeholder="From" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="sfYearTo" placeholder="To" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Length</div>
        <div class="statslab-range">
          <input type="number" id="sfMinLen" placeholder="Min" style="width:70px" value="2">
          <span class="statslab-range-to">to</span>
          <input type="number" id="sfMaxLen" placeholder="Max" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">&nbsp;</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;white-space:nowrap">
          <input type="checkbox" id="sfPlayoffsOnly"> Must touch playoffs
        </label>
      </div>
    </div>

    <div class="statslab-controls" id="fdTradesGroup" style="margin-bottom:6px;display:none">
      <div class="statslab-group">
        <div class="statslab-group-label">Team</div>
        <select id="tfTeam">
          <option value="any">Any Team</option>
          ${owners.map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Years</div>
        <div class="statslab-range">
          <input type="number" id="tfYearFrom" placeholder="From" style="width:70px">
          <span class="statslab-range-to">to</span>
          <input type="number" id="tfYearTo" placeholder="To" style="width:70px">
        </div>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Player Involved</div>
        <input type="text" id="tfPlayer" placeholder="e.g. Puka Nacua" style="width:180px">
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Min Lopsidedness</div>
        <input type="number" id="tfMinDiff" placeholder="e.g. 5" style="width:90px">
      </div>
    </div>

    <p class="note" id="fdCount" style="margin:0 0 10px"></p>
    <div id="fdResultsWrap"></div>
    <label id="fdShowAllWrap" style="display:none;align-items:center;gap:6px;font-size:13px;margin:6px 0 0">
      <input type="checkbox" id="fdShowAll"> Show all matching results
    </label>
    <p class="note" style="margin:10px 0 28px">Click any column header to sort. Leave a Min/Max blank for no limit on that side. Results cap at 20 until you check "Show all."</p>
  `;
}

function h2hRecord(idA, idB){
  const games = allGames();
  let aWins=0,bWins=0,aPts=0,bPts=0;
  games.forEach(g=>{
    if(g.oA===idA && g.oB===idB){ g.sA>g.sB?aWins++:bWins++; aPts+=g.sA; bPts+=g.sB; }
    else if(g.oA===idB && g.oB===idA){ g.sB>g.sA?aWins++:bWins++; aPts+=g.sB; bPts+=g.sA; }
  });
  return {aWins,bWins,aPts,bPts};
}

function allOwnerIdsSorted(){
  return Object.keys(OWNERS).sort((a,b)=>currentTeamName(a).localeCompare(currentTeamName(b)));
}

// Years where we actually have bracket/playoff-qualifier data AND this owner
// played that season. Deliberately narrower than "all seasons played" -- we
// have no bracket record for 2022-2023, so those years are excluded rather
// than guessed at.
function playoffEligibleYears(id){
  return Object.keys(PLAYOFF_QUALIFIERS).map(Number).filter(y=>SEASONS[y] && SEASONS[y].some(t=>t.owner===id));
}
function playoffAppearanceRate(id){
  const years = playoffEligibleYears(id);
  if(!years.length) return 0;
  return years.filter(y=>PLAYOFF_QUALIFIERS[y].includes(id)).length/years.length;
}
// "Semifinal" = the round immediately before the championship game. Counts a
// team whether they won their way into that round or had a bye straight into it.
function semifinalAppearanceRate(id){
  const years = playoffEligibleYears(id);
  if(!years.length) return 0;
  let made=0;
  years.forEach(year=>{
    const {roundOut} = layoutChampionshipBracket(year);
    if(!roundOut || roundOut.length<2) return;
    const semi = roundOut[roundOut.length-2];
    if(semi.games.some(g=>ownerForTeam(year,g.tA)===id || ownerForTeam(year,g.tB)===id)) made++;
  });
  return made/years.length;
}

// Franchise Grade: a school-scale composite blending career win%, average
// finish, top-3 finishes, bottom-3 finishes (rate), championships, playoff
// appearance rate, semifinal appearance rate, and points scored. Titles and
// top-3 finishes are raw career counts (capped bonuses); playoff/bottom-3/
// semifinal are rate-based so a shorter tenure isn't penalized for having
// fewer chances to accumulate raw counts. Calibrated so an exactly-average
// hypothetical team lands near a C (~74) and a team with #TeamBen's real
// career accolades lands at ~93 (A).
function teamGradeLegacy(id){
  const seasons = Object.keys(SEASONS).map(y=>SEASONS[y].find(t=>t.owner===id)).filter(Boolean);
  const w = seasons.reduce((a,t)=>a+t.w,0), l = seasons.reduce((a,t)=>a+t.l,0);
  const winPctScore = (w/(w+l))*100;
  const avgRank = seasons.reduce((a,t)=>a+t.rank,0)/seasons.length;
  const rankScore = ((12-avgRank)/11)*100;
  const top3 = seasons.filter(t=>t.rank<=3).length;
  const top3Bonus = Math.min(12, top3*4);
  const bottom3Rate = seasons.filter(t=>t.rank>=10).length/seasons.length;
  const bottom3Penalty = bottom3Rate*15;
  const titles = seasons.reduce((a,t)=>a+t.titles,0);
  const titleBonus = Math.min(10, titles*5);
  const playoffRate = playoffAppearanceRate(id);
  const semiRate = semifinalAppearanceRate(id);
  const scoredSeasons = seasons.filter(t=>t.pf!=null);
  const pfPerGame = scoredSeasons.length ? scoredSeasons.reduce((a,t)=>a+(t.pf/(t.w+t.l)),0)/scoredSeasons.length : 115;
  const pfScore = Math.max(0, Math.min(100, ((pfPerGame-95)/40)*100));

  const nonBase = 0.20*winPctScore + 0.15*rankScore + top3Bonus + titleBonus - bottom3Penalty
    + 0.08*(playoffRate*100) + 0.10*(semiRate*100) + 0.10*pfScore;
  const grade = 55 + 0.5935*nonBase;
  return Math.max(0, Math.min(100, grade));
}

function teamGrade(id){ try{ const g = franchiseGradesV2().byId[id]; if(g) return g.score; }catch(e){} return teamGradeLegacy(id); }

// Single-season Team Grade: the same nine categories and weights as the career grade (see fgGrades in 24-grades-sources.js),
// each measured against the fixed 2022-2025 baseline. One entry per team-SEASON; the season in progress has no entry until it ends.
// The season in progress, once its regular season is over: a provisional SEASONS-style entry built from the final standings, so it can sit in
// the all-time team tables before the playoffs finish. Titles and playoff results do not exist yet, so those categories are equal for every team.
// Returns null while the regular season is still running or once SEASONS has the year.
function provisionalSeason(){
  const y = currentSeasonInProgressYear(); if(!y || SEASONS[y] || (()=>{ const tot = (FULL_SCHEDULE[y]||[]).filter(w=>!w.playoff).length, pl = (MATCHUPS[y]||[]).filter(w=>!w.playoff && w.g.some(g=>g[1]>0||g[3]>0)).length; return !tot || pl<tot; })()) return null;
  const ids = allOwnerIdsSorted().filter(id=>id!=='rm2' && (MATCHUPS[y]||[]).some(w=>w.g.some(([a,,b])=>ownerForTeam(y,a)===id||ownerForTeam(y,b)===id))); if(!ids.length) return null;
  const pf = {}, pa = {}; (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(w=>w.g.forEach(([a,sa,b,sb])=>{ const oa = ownerForTeam(y,a), ob = ownerForTeam(y,b);
    if(oa){ pf[oa]=(pf[oa]||0)+sa; pa[oa]=(pa[oa]||0)+sb; } if(ob){ pf[ob]=(pf[ob]||0)+sb; pa[ob]=(pa[ob]||0)+sa; } }));
  const rec = {}; (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(w=>w.g.forEach(([a,sa,b,sb])=>{ const oa = ownerForTeam(y,a), ob = ownerForTeam(y,b);
    [[oa,sa>sb],[ob,sb>sa]].forEach(([o,win])=>{ if(!o) return; const r = rec[o]=rec[o]||{w:0,l:0}; if(win) r.w++; else r.l++; }); }));
  const order = ids.filter(id=>id!=='rm2').sort((a,b)=>{ const pa_ = rec[a].w/((rec[a].w+rec[a].l)||1), pb_ = rec[b].w/((rec[b].w+rec[b].l)||1); return pb_!==pa_ ? pb_-pa_ : pf[b]-pf[a]; });
  return {year:y, rows: order.map((o,i)=>({owner:o, team:currentTeamName(o), w:rec[o].w, l:rec[o].l, pct:rec[o].w/((rec[o].w+rec[o].l)||1), titles:0, rank:i+1, pf:pf[o], pa:pa[o], seed:i+1}))};
}
// Charts and trend tables that should show the regular season that just ended before it is closed out in SEASONS.
function chartSeasonYears(){ const ys = Object.keys(SEASONS).map(Number), pv = provisionalSeason(); if(pv && !ys.includes(pv.year)) ys.push(pv.year); return ys.sort((a,b)=>a-b); }
function chartSeasonRows(y){ if(SEASONS[y]) return SEASONS[y]; const pv = provisionalSeason(); return pv && pv.year===+y ? pv.rows : null; }
function isProvisionalYear(y){ return !SEASONS[y] && chartSeasonYears().includes(+y); }
function withProvisionalSeason(fn){
  const pv = provisionalSeason(); if(!pv) return fn(null);
  SEASONS[pv.year] = pv.rows; delete _fgCache[String(pv.year)]; delete _fgCache.career; delete _fgSeasonRaw[pv.year];
  try{ return fn(pv); } finally { delete SEASONS[pv.year]; delete _fgCache[String(pv.year)]; delete _fgCache.career; delete _fgSeasonRaw[pv.year]; }
}
function computeSeasonGrades(finishedOnly){
  const out = computeSeasonGradesCore(null);
  const pv = finishedOnly ? null : provisionalSeason();
  if(!pv) return out;
  const extra = withProvisionalSeason(()=>computeSeasonGradesCore(pv.year).filter(r=>r.year===pv.year));
  extra.forEach(r=>{ r.prov = true; });
  return out.concat(extra);
}
function computeSeasonGradesCore(onlyYear){
  const years = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const rows = [];
  years.forEach(year=>{
    const g = fgGrades(year);
    SEASONS[year].filter(t=>t.owner!=='rm2').forEach(t=>{
      const games = t.w+t.l;
      const gr = g.byId[t.owner];
      const madePlayoffs = PLAYOFF_QUALIFIERS[year] ? PLAYOFF_QUALIFIERS[year].includes(t.owner) : (t.seed ? t.seed<=CURRENT_SEASON_PLAYOFF_SPOTS : t.titles>0);
      rows.push({owner:t.owner, team:t.team, year, w:t.w, l:t.l, pct:games ? t.w/games : 0, rank:t.rank, pf:t.pf, pa:t.pa, titles:t.titles, madePlayoffs, grade: gr ? gr.score : 0});
    });
  });
  return rows;
}

// Columns for the Best & Worst Teams leaderboard. "heat" columns are colored
// by the Heat Map toggle; "invert" means lower is better (Final Standing) so
// the gradient still reads green-at-good, red-at-bad.
const SEASON_GRADE_COLUMNS = [
  {key:'year',  label:'Year',  get:r=>r.year, format:r=>r.prov?r.year+'*':String(r.year)},
  {key:'team',  label:'Team',  get:r=>currentTeamName(r.owner), str:true},
  {key:'w',     label:'W',     get:r=>r.w, num:true},
  {key:'l',     label:'L',     get:r=>r.l, num:true},
  {key:'pct',   label:'Win%',  get:r=>r.pct, num:true, heat:true, format:r=>pctFmt(r.pct)},
  {key:'rank',  label:'Finish', get:r=>r.rank, num:true, heat:true, invert:true, format:r=>`#${r.rank}${SEASONS[r.year] && r.rank===SEASONS[r.year].length?' &#129348;':''}`},
  {key:'pf',    label:'PF',    get:r=>r.pf, num:true, heat:true, filterNull:true, format:r=>r.pf!=null?r.pf.toFixed(1):'&mdash;'},
  {key:'pa',    label:'PA',    get:r=>r.pa, num:true, heat:true, invert:true, filterNull:true, format:r=>r.pa!=null?r.pa.toFixed(1):'&mdash;'},
  {key:'playoffs', label:'Playoffs', get:r=>r.madePlayoffs?1:0, num:true, format:r=>(r.madePlayoffs?'Yes':'No')+(r.titles>0?' &#127942;':'')},
  {key:'grade', label:'Grade', get:r=>r.grade, num:true, heat:true, format:r=>`${r.grade.toFixed(1)} (${letterGrade(r.grade)})`}
];

// Per-instance state for the FanGraphs-style control bar, keyed by the prefix
// passed to renderSeasonGradesSection (lets the same leaderboard appear on
// both Records & Awards and History without the two copies fighting over state).
const _seasonGradeState = {};
function seasonGradeState(prefix){
  if(!_seasonGradeState[prefix]) _seasonGradeState[prefix] = {sort:'grade', dir:'desc', page:1, pageSize:10, heat:false};
  return _seasonGradeState[prefix];
}

function renderSeasonGradeTableHtml(prefix){
  const st = seasonGradeState(prefix);
  const col = SEASON_GRADE_COLUMNS.find(c=>c.key===st.sort) || SEASON_GRADE_COLUMNS.find(c=>c.key==='grade');
  let rows = computeSeasonGrades();
  if(col.filterNull) rows = rows.filter(r=>col.get(r)!=null); // rows with no PF are left out of the sort

  const sorted = rows.slice().sort((a,b)=>{
    const av=col.get(a), bv=col.get(b);
    const cmp = col.str ? String(av).localeCompare(String(bv)) : (av-bv);
    return st.dir==='asc' ? cmp : -cmp;
  });

  const total = sorted.length;
  const pageSize = st.pageSize;
  const totalPages = pageSize==='all' ? 1 : Math.max(1, Math.ceil(total/pageSize));
  if(st.page>totalPages) st.page = totalPages;
  if(st.page<1) st.page = 1;
  const startIdx = pageSize==='all' ? 0 : (st.page-1)*pageSize;
  const endIdx = pageSize==='all' ? total : Math.min(total, startIdx+pageSize);
  const pageRows = sorted.slice(startIdx, endIdx);

  // Heat-map ranges come from the full filtered set, not just the visible page,
  // so a cell's color doesn't shift as someone pages through.
  const heatRanges = {};
  if(st.heat){
    SEASON_GRADE_COLUMNS.filter(c=>c.heat).forEach(c=>{
      const vals = rows.map(c.get).filter(v=>v!=null);
      heatRanges[c.key] = {min:Math.min(...vals), max:Math.max(...vals)};
    });
  }

  return `
    <div class="fg-toolbar">
      <div class="fg-pagination">
        <button type="button" class="fg-btn" data-action="first" ${st.page<=1?'disabled':''}>&#124;&lt;</button>
        <button type="button" class="fg-btn" data-action="prev" ${st.page<=1?'disabled':''}>&lt;</button>
        <input type="number" class="fg-page-input" value="${st.page}" min="1" max="${totalPages}" style="width:40px">
        <span class="note">of ${totalPages}</span>
        <button type="button" class="fg-btn" data-action="next" ${st.page>=totalPages?'disabled':''}>&gt;</button>
        <button type="button" class="fg-btn" data-action="last" ${st.page>=totalPages?'disabled':''}>&gt;&#124;</button>
      </div>
      <div class="fg-pagesize"><span class="note">Page Size:</span>
        <select class="fg-pagesize-select">
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="30">30</option>
          <option value="all">All</option>
        </select>
      </div>
      <div class="fg-heat"><span class="note">Heat Map:</span>
        <button type="button" class="fg-btn fg-heat-btn${st.heat?'':' active'}" data-on="0">Off</button>
        <button type="button" class="fg-btn fg-heat-btn${st.heat?' active':''}" data-on="1">On</button>
      </div>
      <div class="fg-count note" style="margin-left:auto">${total?`${startIdx+1}&ndash;${endIdx} of ${total} results`:'No results'}</div>
    </div>
    <div class="table-wrap">
    <table class="fg-table">
      <thead><tr>
        <th>#</th>
        ${SEASON_GRADE_COLUMNS.map(c=>`<th class="${c.num?'num-cell':''} fg-sort-th${st.sort===c.key?' active':''}" data-key="${c.key}" style="cursor:pointer;white-space:nowrap">${c.label}${st.sort===c.key?(st.dir==='asc'?' &#9650;':' &#9660;'):''}</th>`).join("")}
      </tr></thead>
      <tbody>
        ${pageRows.map((r,i)=>`<tr>
          <td class="num-cell">${startIdx+i+1}</td>
          ${SEASON_GRADE_COLUMNS.map(c=>{
            if(c.key==='team') return `<td class="team-name">${currentTeamName(r.owner)}</td>`;
            const val = c.get(r);
            let style = '';
            if(st.heat && c.heat && val!=null){
              const rng = heatRanges[c.key];
              style = `background:${ppgGradientColor(val, rng.min, rng.max, c.invert)};color:#fff;`;
            }
            const display = c.format ? c.format(r) : val;
            return `<td class="${c.num?'num-cell':''}" style="${style}">${display}</td>`;
          }).join("")}
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

function renderSeasonGradesSection(prefix){
  const rows = computeSeasonGrades();
  const byGrade = rows.filter(r=>!r.prov).sort((a,b)=>b.grade-a.grade); // the cards name finished seasons only
  const best = byGrade[0], worst = byGrade[byGrade.length-1];
  const card = (icon,title,r) => `<div class="card award-card">${icon}<div><div class="title">${title}</div><div class="val">${currentTeamName(r.owner)} <span class="note">'${String(r.year).slice(2)}</span></div><div class="ctx">${r.w}-${r.l} (${pctFmt(r.pct)}), finished #${r.rank}${r.titles>0?' &mdash; Champion &#127942;':''}${r.rank===SEASONS[r.year].length?' &mdash; Wooden Spoon &#129348;':''} &mdash; Grade ${r.grade.toFixed(1)} (${letterGrade(r.grade)})</div></div></div>`;
  const st = seasonGradeState(prefix);
  st.pageSizeSelectValue = st.pageSize; // keep the <select> in sync on first paint
  return `
    <div class="grid cols-2" style="margin-bottom:16px">
      ${card('', "Best Team-Season Ever", best)}
      ${card('', "Worst Team-Season Ever", worst)}
    </div>
    <div class="fg-season-grade-wrap" id="${prefix}SeasonGradeWrap" data-prefix="${prefix}">${renderSeasonGradeTableHtml(prefix)}</div>
    ${rows.some(r=>r.prov)?`<p class="note" style="margin-top:8px">* ${rows.find(r=>r.prov).year} is provisional: the regular season is final and the playoffs are still to play, so titles and playoff results count the same for every team until they finish.</p>`:''}
    <p class="note" style="margin-top:8px">One row per team, per season &mdash; the same Team Grade formula as the Franchise Grades section, run on one season: nine categories against a fixed 2022&ndash;2025 baseline (record and finish, points scored, playoffs, draft, waivers, trades, roster strength, injury handling, consistency). Click a column header to sort by it. A franchise's best and worst years can each show up here on their own, instead of blending into one career number.</p>
  `;
}

// Wires up every FanGraphs-style Best & Worst Teams leaderboard currently in
// the DOM (there can be one on Records & Awards and a separate one on History
// at once, each tracking its own sort/page/heat state via data-prefix).
function wireSeasonGradeLeaderboards(){
  document.querySelectorAll('.fg-season-grade-wrap').forEach(wrap=>{
    const prefix = wrap.dataset.prefix;
    const st = seasonGradeState(prefix);
    const rerender = ()=>{ wrap.innerHTML = renderSeasonGradeTableHtml(prefix); wireOne(); };
    function wireOne(){
      wrap.querySelectorAll('.fg-sort-th').forEach(th=>{
        th.addEventListener('click', ()=>{
          const key = th.dataset.key;
          const col = SEASON_GRADE_COLUMNS.find(c=>c.key===key);
          if(st.sort===key) st.dir = st.dir==='asc'?'desc':'asc';
          else { st.sort = key; st.dir = (key==='rank'||col.str) ? 'asc' : 'desc'; }
          st.page = 1;
          rerender();
        });
      });
      wrap.querySelectorAll('[data-action]').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          const pageInput = wrap.querySelector('.fg-page-input');
          const totalPages = +pageInput.max;
          if(btn.dataset.action==='first') st.page = 1;
          else if(btn.dataset.action==='prev') st.page = Math.max(1, st.page-1);
          else if(btn.dataset.action==='next') st.page = Math.min(totalPages, st.page+1);
          else if(btn.dataset.action==='last') st.page = totalPages;
          rerender();
        });
      });
      const pageInput = wrap.querySelector('.fg-page-input');
      if(pageInput) pageInput.addEventListener('change', ()=>{
        st.page = Math.max(1, Math.min(+pageInput.max, +pageInput.value || 1));
        rerender();
      });
      const sizeSelect = wrap.querySelector('.fg-pagesize-select');
      if(sizeSelect){
        sizeSelect.value = String(st.pageSize);
        sizeSelect.addEventListener('change', ()=>{
          st.pageSize = sizeSelect.value==='all' ? 'all' : +sizeSelect.value;
          st.page = 1;
          rerender();
        });
      }
      wrap.querySelectorAll('.fg-heat-btn').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          st.heat = btn.dataset.on==='1';
          rerender();
        });
      });
    }
    wireOne();
  });
}

// Computes {w,l,pf,pa} for one owner/year directly from MATCHUPS -- works even
// for a season in progress (no SEASONS[year] entry yet, e.g. 2026's Week 1),
// unlike reading it off final standings.
function seasonTotalsFromGames(id, year){
  let w=0,l=0,pf=0,pa=0,any=false;
  (MATCHUPS[year]||[]).filter(wk=>!wk.playoff).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA===id){ any=true; pf+=sA; pa+=sB; if(sA>sB) w++; else if(sA<sB) l++; }
      if(oB===id){ any=true; pf+=sB; pa+=sA; if(sB>sA) w++; else if(sB<sA) l++; }
    });
  });
  return any ? {w,l,pf,pa} : null;
}

// Luck: each regular-season score earns part of a win from where it falls on that season's bell curve
// (normal curve on the season's average, narrowed to LUCK_CURVE_WIDTH standard deviations so strong and weak
// scores count closer to a full win or loss; an average score earns 0.5).
// Luck = actual wins - expected wins, so negative means bad luck. Playoffs are left out.
const luckCache = {};
const LUCK_CURVE_WIDTH = 0.5;
function normalCdf(z){
  const t = 1/(1+.2316419*Math.abs(z)), d = .3989423*Math.exp(-z*z/2);
  const p = d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
  return z>0 ? 1-p : p;
}
function round1(v){ return Math.round(v*10)/10; }
function luckWeeks(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff), key = year+':'+weeks.length;
  if(luckCache[key]) return luckCache[key];
  const all = []; weeks.forEach(wk=>wk.g.forEach(g=>all.push(g[1], g[3])));
  const mean = all.reduce((a,b)=>a+b,0)/all.length;
  const sd = Math.sqrt(all.reduce((a,b)=>a+(b-mean)**2,0)/all.length) || 1;
  const rows = [];
  weeks.forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
    [[tA,sA,sB],[tB,sB,sA]].forEach(([team,s,opp])=>rows.push({year:+year, w:wk.w, owner:ownerForTeam(+year,team),
      win: s>opp?1:s===opp?0.5:0, exp: normalCdf((s-mean)/(sd*LUCK_CURVE_WIDTH))}));
  }));
  return (luckCache[key] = rows);
}
function luckRating(id, year){
  const rows = luckWeeks(year).filter(r=>r.owner===id);
  const totals = seasonTotalsFromGames(id, year);
  const xW = round1(rows.reduce((a,r)=>a+r.exp,0));
  return { xW, xL: round1(rows.length-xW), actualW: totals?totals.w:null, luck: totals ? round1(totals.w-xW) : null };
}

// Win/loss streaks and hot scoring stretches, computed off regular-season games only.
function seasonRuns(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  if(!weeks.length) return null;
  const teamResults = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      (teamResults[tA]=teamResults[tA]||[]).push({week:week.w, win:sA>sB, score:sA});
      (teamResults[tB]=teamResults[tB]||[]).push({week:week.w, win:sB>sA, score:sB});
    });
  });
  let bestWinStreak=null, bestLossStreak=null, bestScoringRun=null;
  Object.keys(teamResults).forEach(team=>{
    const results = teamResults[team].sort((a,b)=>a.week-b.week);
    let curWin=0, curLoss=0, winStart=null, lossStart=null;
    results.forEach(r=>{
      if(r.win){ if(curWin===0) winStart=r.week; curWin++; curLoss=0; }
      else { if(curLoss===0) lossStart=r.week; curLoss++; curWin=0; }
      if(curWin>=2 && (!bestWinStreak||curWin>bestWinStreak.len)) bestWinStreak={team,len:curWin,start:winStart,end:r.week};
      if(curLoss>=2 && (!bestLossStreak||curLoss>bestLossStreak.len)) bestLossStreak={team,len:curLoss,start:lossStart,end:r.week};
    });
    for(let i=0;i+2<results.length;i++){
      const avg=(results[i].score+results[i+1].score+results[i+2].score)/3;
      if(!bestScoringRun||avg>bestScoringRun.avg) bestScoringRun={team,avg,start:results[i].week,end:results[i+2].week};
    }
  });
  return {bestWinStreak,bestLossStreak,bestScoringRun};
}

/* ============ STREAK FINDER (build-your-own streak query) ============ */

// Every win/loss streak of length 2+ for every team-season on record, regular
// season and playoffs combined in week order (a streak can run straight from
// the regular season into the postseason). Unlike seasonRuns() -- which keeps
// only the single BEST streak per year -- this keeps every individual streak
// instance so the finder can filter/sort across all of them.
function allStreaks(){
  const byTeamYear = {};
  allGames().forEach(g=>{
    [[g.tA,g.sA,g.sB],[g.tB,g.sB,g.sA]].forEach(([team,score,oppScore])=>{
      const key = g.year+"|"+team;
      (byTeamYear[key]=byTeamYear[key]||[]).push({
        week:g.week, playoff:!!g.playoff,
        result: score>oppScore ? "win" : (score<oppScore ? "loss" : "tie")
      });
    });
  });
  const streaks = [];
  Object.keys(byTeamYear).forEach(key=>{
    const sep = key.indexOf("|");
    const year = Number(key.slice(0,sep)), team = key.slice(sep+1);
    const results = byTeamYear[key].slice().sort((a,b)=>a.week-b.week);
    let i = 0;
    while(i<results.length){
      if(results[i].result==="tie"){ i++; continue; }
      let j = i;
      while(j+1<results.length && results[j+1].result===results[i].result) j++;
      const len = j-i+1;
      if(len>=2){
        streaks.push({
          team, year, type:results[i].result, len,
          startWeek:results[i].week, endWeek:results[j].week,
          touchedPlayoffs: results.slice(i,j+1).some(r=>r.playoff)
        });
      }
      i = j+1;
    }
  });
  return streaks;
}

function filterStreakFinderRows(rows, f){
  f = f || {};
  const num = v => (v===null || v===undefined || v==="") ? null : Number(v);
  const minLen = num(f.minLen), maxLen = num(f.maxLen);
  const yearFrom = num(f.yearFrom), yearTo = num(f.yearTo);
  return rows.filter(r=>{
    if(f.type && f.type!=="any" && r.type!==f.type) return false;
    if(f.team && f.team!=="any" && r.team!==f.team) return false;
    if(yearFrom!=null && r.year<yearFrom) return false;
    if(yearTo!=null && r.year>yearTo) return false;
    if(minLen!=null && r.len<minLen) return false;
    if(maxLen!=null && r.len>maxLen) return false;
    if(f.playoffsOnly && !r.touchedPlayoffs) return false;
    return true;
  }).sort((a,b)=> b.len-a.len || b.year-a.year);
}

function renderStreakFinderTable(rows){
  if(!rows.length) return '<p class="note">No streaks match these filters.</p>';
  return `
    <table class="sortable table-compact">
      <thead><tr>
        <th>Team</th><th>Year</th><th>Type</th><th>Length</th><th>Weeks</th><th>Touched Playoffs</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td>${currentTeamName(r.team)}</td>
          <td>${r.year}</td>
          <td>${r.type==="win"?"Win":"Loss"}</td>
          <td>${r.len}</td>
          <td>${r.startWeek}&ndash;${r.endWeek}</td>
          <td>${r.touchedPlayoffs?"Yes":"No"}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  `;
}

// Commissioner's Cup -- a season-long side competition, separate from the
// real standings, that rewards things the standings don't: one huge week,
// raw points scored, scoring consistency, a hot streak, trading skill,
// draft-day value, surviving a hard schedule, and sweeping a division.
// Each ranked category hands out points by finish (ties split the points
// of the ranks they occupy evenly, same as the percentile curves used
// elsewhere on this site), and a flat division-sweep bonus is added on top.
// The Cup standings are just all of that summed. Backfilled for any past
// season via the year selector; current season grows week to week.
function longestWinStreakByOwner(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const byTeam = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      (byTeam[tA]=byTeam[tA]||[]).push(sA>sB);
      (byTeam[tB]=byTeam[tB]||[]).push(sB>sA);
    });
  });
  const out = {};
  Object.keys(byTeam).forEach(team=>{
    let cur=0, best=0;
    byTeam[team].forEach(win=>{ cur = win ? cur+1 : 0; if(cur>best) best=cur; });
    const owner = ownerForTeam(year, team);
    if(owner) out[owner] = best;
  });
  return out;
}
function highestSingleWeekByOwner(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const out = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      [[tA,sA],[tB,sB]].forEach(([team,score])=>{
        const owner = ownerForTeam(year, team);
        if(!owner) return;
        if(out[owner]==null || score>out[owner]) out[owner]=score;
      });
    });
  });
  return out;
}
// Mean weekly score minus the standard deviation of those weekly scores --
// a single number that rewards scoring a lot AND doing it every week, not
// just once. A team that runs hot one week and cold the next loses ground
// here to a team with the same average but a tighter spread.
function consistentScorerByOwner(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const byTeam = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      (byTeam[tA]=byTeam[tA]||[]).push(sA);
      (byTeam[tB]=byTeam[tB]||[]).push(sB);
    });
  });
  const out = {};
  Object.keys(byTeam).forEach(team=>{
    const scores = byTeam[team];
    const owner = ownerForTeam(year, team);
    if(!owner || !scores.length) return;
    const n = scores.length;
    const mean = scores.reduce((a,b)=>a+b,0)/n;
    const variance = scores.reduce((a,b)=>a+(b-mean)*(b-mean),0)/n;
    out[owner] = mean - Math.sqrt(variance);
  });
  return out;
}
// Net Trade Value for the Cup: the same Net Value shown on the Trades page
// (PAR received minus PAR given up), summed over every trade an owner made
// this season. For the Cup only that season's own weeks count, so a past
// season's Cup stays fixed instead of shifting as later seasons are played.
// Every owner starts at 0 -- an owner who made no trades sits at a neutral 0,
// below a good trader and above a bad one, instead of being dropped from the
// ranking entirely.
function netTradeValueThisSeasonByOwner(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const out = {}; owners.forEach(o=>{ out[o]=0; });
  TRADES.filter(t=>t.year===year).forEach(t=>{
    const g = gradeTrade(t, {maxYear:year});
    if(!g) return;
    if(out[t.teamA]!=null) out[t.teamA] += g.aNet;
    if(out[t.teamB]!=null) out[t.teamB] += g.bNet;
  });
  return out;
}
function regSeasonWeeksPlayed(year){
  return (MATCHUPS[year]||[]).filter(w=>!w.playoff).length;
}
// Real win% weighted by that team's own strength of schedule index (a team
// at .600 against a 115 SOS outranks a team at .650 against an 85 SOS).
// Doesn't run until Week 6 -- SOS is too noisy on a handful of games to
// mean anything before then, so the category (and its Cup points) simply
// doesn't exist yet for an in-progress season that hasn't reached it.
function toughestScheduleSurvivorByOwner(year){
  const standings = computeCurrentStandings(year);
  const sosById = {};
  computeSOS(year).forEach(r=>{ sosById[r.id] = r; });
  const out = {};
  standings.forEach(r=>{
    const sos = sosById[r.owner];
    if(!sos) return;
    out[r.owner] = r.pct * (sos.index/100);
  });
  return out;
}
// Which owners beat every other owner in a division at least once this
// season, regular season only -- divisions are the same group of teams
// every year, so this runs identically on a past or current season.
function divisionSweepBonusByOwner(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const beaten = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
      if(!oA||!oB) return;
      if(sA>sB) (beaten[oA]=beaten[oA]||new Set()).add(oB);
      else if(sB>sA) (beaten[oB]=beaten[oB]||new Set()).add(oA);
    });
  });
  const divNames = Object.keys(CURRENT_DIVISIONS);
  // Scaled to league size: one sweep is worth a 1st-place finish in any
  // other ranked category, so the Cup can't be won on sweeps alone but a
  // sweep still meaningfully moves the leaderboard.
  const bonusPerSweep = owners.length;
  const bonus = {}; owners.forEach(o=>{ bonus[o]=0; });
  const sweeps = {};
  owners.forEach(owner=>{
    divNames.forEach(divName=>{
      const rivals = CURRENT_DIVISIONS[divName].filter(id=>id!==owner);
      if(!rivals.length) return;
      const beatSet = beaten[owner] || new Set();
      if(rivals.every(r=>beatSet.has(r))){
        bonus[owner] += bonusPerSweep;
        (sweeps[owner]=sweeps[owner]||[]).push(divName);
      }
    });
  });
  return {bonus, sweeps};
}
// Only years with real draft and trade data on file -- 2022 and 2023 pre-date
// this league's trade and draft tracking, so Net Trade Value and Best Draft Class
// would both be empty categories. Rather than run a "Commissioner's Cup" that's
// missing two of its seven categories for those years, it just doesn't exist
// for them.
function commissionersCupYears(){
  return Object.keys(MATCHUPS).map(Number).filter(y=>DRAFTS[y] && DRAFTS[y].picks).sort((a,b)=>b-a);
}
function commissionersCupStandings(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const standings = computeCurrentStandings(year);
  const pfByOwner = {}; standings.forEach(r=>{ pfByOwner[r.owner]=r.pf; });
  const consistency = consistentScorerByOwner(year);
  const highWeek = highestSingleWeekByOwner(year);
  const streaks = longestWinStreakByOwner(year);
  const tradeNet = netTradeValueThisSeasonByOwner(year);
  const draftScores = {}; draftGradeByOwner(year).forEach(r=>{ draftScores[r.owner]=r.score; });
  const categories = [
    {key:'highWeek', values: owners.map(o=>highWeek[o])},
    {key:'pf', values: owners.map(o=>pfByOwner[o])},
    {key:'consistency', values: owners.map(o=>consistency[o])},
    {key:'streak', values: owners.map(o=>streaks[o])},
    {key:'trade', values: owners.map(o=>tradeNet[o])},
    {key:'draft', values: owners.map(o=>draftScores[o])}
  ];
  if(regSeasonWeeksPlayed(year) >= 6){
    const sos = toughestScheduleSurvivorByOwner(year);
    categories.push({key:'sos', values: owners.map(o=>sos[o])});
  }
  const points = {}; owners.forEach(o=>{ points[o]=0; });
  const champByCategory = {};
  const categoryRows = {};
  categories.forEach(cat=>{
    const rows = owners.map((o,i)=>({owner:o, value:cat.values[i]})).filter(r=>r.value!=null);
    rows.sort((a,b)=>b.value-a.value);
    // Tie-aware rank points: owners tied on value split the points of the
    // ranks they jointly occupy, instead of one getting the higher rank
    // by array order alone.
    let i=0;
    while(i<rows.length){
      let j=i;
      while(j+1<rows.length && rows[j+1].value===rows[i].value) j++;
      let sum=0;
      for(let k=i;k<=j;k++) sum += (rows.length-k);
      const avgPts = sum/(j-i+1);
      for(let k=i;k<=j;k++) points[rows[k].owner] += avgPts;
      i=j+1;
    }
    if(rows.length) champByCategory[cat.key] = rows[0];
    categoryRows[cat.key] = rows; // full ranking, not just the leader -- lets the UI show 2nd/3rd on demand
  });
  const {bonus, sweeps} = divisionSweepBonusByOwner(year);
  owners.forEach(o=>{ points[o] += bonus[o]; });
  const standingsRows = owners.map(o=>({owner:o, points: points[o], sweeps: sweeps[o]||[]})).sort((a,b)=>b.points-a.points);
  return {standings: standingsRows, categories, champByCategory, categoryRows};
}
// Odds only make sense while the season still has weeks left to play --
// a finished past season (History) or one that's fully in the books has
// nothing left to simulate.
function cupOddsAvailable(year){
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const full = FULL_SCHEDULE[year] || [];
  return regSeasonWeeksPlayed(year) >= 1 && full.some(fw=>!played.has(fw.w));
}
function renderCommissionersCupTabHtml(year){
  const data = commissionersCupStandings(year);
  const catLabel = {highWeek:'Highest Single Week', pf:'Most Points For', consistency:'Most Consistent High Scorer', streak:'Longest Win Streak', trade:'Net Trade Value', draft:'Best Draft Class This Year', sos:'Toughest-Schedule Survivor'};
  const fmt = {
    highWeek: v=>v.toFixed(1),
    pf: v=>v.toFixed(1),
    consistency: v=>v.toFixed(1),
    streak: v=>`${v}`,
    trade: v=>`${v>0?'+':''}${v.toFixed(1)}`,
    draft: v=>v.toFixed(1),
    sos: v=>v.toFixed(2)
  };
  const hasSOS = !!data.champByCategory.sos;
  const showOdds = cupOddsAvailable(year);
  const oddsByOwner = {};
  let oddsNote = '';
  if(showOdds){
    const sims = 4000;
    const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
    const remainingWeeks = (FULL_SCHEDULE[year]||[]).filter(fw=>!played.has(fw.w));
    simulateCommissionersCupOdds(year, sims).forEach(r=>{ oddsByOwner[r.owner]=r.cupPct; });
    oddsNote = `<p class="note" style="margin-top:6px">Odds projected over ${sims.toLocaleString()} simulated runs of the season's remaining ${remainingWeeks.length} week${remainingWeeks.length===1?'':'s'}, same Monte Carlo approach as Playoff Odds. Net Trade Value and Best Draft Class are already locked in and held fixed; Toughest-Schedule Survivor and the Division Sweep bonus are held at today's value rather than re-simulated.</p>`;
  }
  return `
    <div class="grid cols-2">
      <div>
        <div class="table-wrap">
        <table class="sortable">
          <thead><tr><th>#</th><th>Team</th><th class="num-cell">Cup Points</th>${showOdds?'<th class="num-cell">Odds</th>':''}<th>Division Sweep</th></tr></thead>
          <tbody>
            ${data.standings.map((r,i)=>`<tr><td class="num-cell">${i+1}</td><td class="team-name">${currentTeamName(r.owner)}</td><td class="num-cell" style="font-weight:700">${r.points.toFixed(1)}</td>${showOdds?`<td class="num-cell">${((oddsByOwner[r.owner]||0)*100).toFixed(1)}%</td>`:''}<td>${r.sweeps.length ? r.sweeps.join(', ') : '&mdash;'}</td></tr>`).join("")}
          </tbody>
        </table>
        </div>
        ${oddsNote}
      </div>
      <div>
        <div class="note" style="font-weight:700;margin-bottom:6px">Category Leaders <span style="font-weight:400">(click a row for 2nd &amp; 3rd)</span></div>
        ${Object.keys(data.champByCategory).map(key=>{
          const c = data.champByCategory[key];
          const runnersUp = (data.categoryRows[key]||[]).slice(1,3);
          return `
          <div class="cup-cat-row" style="padding:4px 0;border-bottom:1px dashed var(--line);cursor:${runnersUp.length?'pointer':'default'}" ${runnersUp.length?`onclick="const b=this.nextElementSibling; const open=b.style.display==='block'; b.style.display=open?'none':'block'; const a=this.querySelector('.cup-cat-arrow'); a.style.transform=open?'rotate(0deg)':'rotate(180deg)';"`:''}>
            <div style="display:flex;justify-content:space-between;font-size:13px">
              <span>${catLabel[key]}</span>
              <span style="font-weight:700">${currentTeamName(c.owner)} <span class="note">(${fmt[key](c.value)})</span>${runnersUp.length?` <span class="cup-cat-arrow" style="display:inline-block;transition:transform .15s;font-size:9px">&#9662;</span>`:''}</span>
            </div>
          </div>
          ${runnersUp.length?`<div style="display:none;padding:2px 0 6px 10px">
            ${runnersUp.map((r,i)=>`<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);padding:2px 0"><span>${i+2}. ${currentTeamName(r.owner)}</span><span>${fmt[key](r.value)}</span></div>`).join("")}
          </div>`:''}`;
        }).join("")}
        ${hasSOS ? '' : `<div class="note" style="margin-top:6px">Toughest-Schedule Survivor unlocks after Week 6.</div>`}
      </div>
    </div>
  `;
}
// Current Season page: this year's Cup only, no year picker -- past
// seasons live on the History page instead (renderCommissionersCupHistoryHtml).
function renderCommissionersCupHtml(year){
  return `
    <div id="jump-cup" class="section-title" style="margin-top:24px;">${iconSvg('power')}Commissioner's Cup <span class="info-i" data-tip="A second competition, separate from the real standings. Teams earn points for finishing high in six categories (best week, points scored, consistency, win streak, trade value in points above replacement, draft class), plus a bonus for sweeping a division.">&#9432;</span></div>
    
    ${renderCommissionersCupTabHtml(year)}
  `;
}
// Cup win odds, same Monte Carlo approach as the Playoff Odds simulator
// below: the season's remaining weeks are drawn from each owner's
// teamBaseMean/teamScoreStdDev the same way, appended onto what's already
// on the board, and four of the Cup's categories -- Highest Single Week,
// Most Points For, Most Consistent High Scorer, and Longest Win Streak --
// are recomputed from that combined actual-plus-simulated season, exactly
// as commissionersCupStandings does it for a finished one. Net Trade Value
// and Best Draft Class are already fully locked in by results on the
// board, so they're read once and held fixed rather than re-simulated.
// Toughest-Schedule Survivor and the Division Sweep bonus are ALSO held at
// today's value for every trial -- recomputing either honestly would need
// the whole league's simulated result graph, not just one owner's weekly
// scores, which is a lot of extra machinery for a category that isn't even
// live yet before Week 6 (SOS) or a bonus most owners don't have (sweeps).
function simulateCommissionersCupOdds(year, sims){
  sims = sims || 4000;
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const full = FULL_SCHEDULE[year] || [];
  const remainingWeeks = full.filter(fw=>!played.has(fw.w));
  const sd = leagueScoreStdDev(year);
  const baseMean = {}, sdByOwner = {};
  owners.forEach(id=>{ baseMean[id] = teamBaseMean(id, year); sdByOwner[id] = teamScoreStdDev(id, year); });

  const actualWeekly = {}, actualWins = {};
  owners.forEach(id=>{ actualWeekly[id]=[]; actualWins[id]=[]; });
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w).forEach(wk=>{
    wk.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA && actualWeekly[oA]){ actualWeekly[oA].push(sA); actualWins[oA].push(sA>sB); }
      if(oB && actualWeekly[oB]){ actualWeekly[oB].push(sB); actualWins[oB].push(sB>sA); }
    });
  });

  const tradeNet = netTradeValueThisSeasonByOwner(year);
  const draftScores = {}; draftGradeByOwner(year).forEach(r=>{ draftScores[r.owner]=r.score; });
  const fixedSos = regSeasonWeeksPlayed(year) >= 6 ? toughestScheduleSurvivorByOwner(year) : null;
  const fixedSweepBonus = divisionSweepBonusByOwner(year).bonus;

  const cupWinCount = {}; owners.forEach(o=>{ cupWinCount[o]=0; });

  for(let s=0;s<sims;s++){
    const weekly = {}, wins = {};
    owners.forEach(o=>{ weekly[o]=actualWeekly[o].slice(); wins[o]=actualWins[o].slice(); });
    remainingWeeks.forEach(fw=>{
      fw.g.forEach(([tA,tB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!oA || !oB || !weekly[oA] || !weekly[oB]) return;
        const sA = Math.max(30, randNormal(baseMean[oA]!=null?baseMean[oA]:110, sdByOwner[oA]||sd));
        const sB = Math.max(30, randNormal(baseMean[oB]!=null?baseMean[oB]:110, sdByOwner[oB]||sd));
        weekly[oA].push(sA); weekly[oB].push(sB);
        wins[oA].push(sA>sB); wins[oB].push(sB>sA);
      });
    });
    const points = {}; owners.forEach(o=>{ points[o]=0; });
    const categories = [
      {key:'highWeek', values: owners.map(o=>weekly[o].length ? Math.max(...weekly[o]) : null)},
      {key:'pf', values: owners.map(o=>weekly[o].length ? weekly[o].reduce((a,b)=>a+b,0) : null)},
      {key:'consistency', values: owners.map(o=>{
        const arr = weekly[o]; if(!arr.length) return null;
        const n = arr.length, mean = arr.reduce((a,b)=>a+b,0)/n;
        const variance = arr.reduce((a,b)=>a+(b-mean)*(b-mean),0)/n;
        return mean - Math.sqrt(variance);
      })},
      {key:'streak', values: owners.map(o=>{
        let cur=0, best=0;
        wins[o].forEach(w=>{ cur = w ? cur+1 : 0; if(cur>best) best=cur; });
        return best;
      })},
      {key:'trade', values: owners.map(o=>tradeNet[o])},
      {key:'draft', values: owners.map(o=>draftScores[o])}
    ];
    if(fixedSos) categories.push({key:'sos', values: owners.map(o=>fixedSos[o])});
    categories.forEach(cat=>{
      const rows = owners.map((o,i)=>({owner:o, value:cat.values[i]})).filter(r=>r.value!=null);
      rows.sort((a,b)=>b.value-a.value);
      let i=0;
      while(i<rows.length){
        let j=i;
        while(j+1<rows.length && rows[j+1].value===rows[i].value) j++;
        let sum=0;
        for(let k=i;k<=j;k++) sum += (rows.length-k);
        const avgPts = sum/(j-i+1);
        for(let k=i;k<=j;k++) points[rows[k].owner] += avgPts;
        i=j+1;
      }
    });
    owners.forEach(o=>{ points[o] += fixedSweepBonus[o]||0; });
    let winner=null, best=-Infinity;
    owners.forEach(o=>{ if(points[o]>best){ best=points[o]; winner=o; } });
    if(winner) cupWinCount[winner]++;
  }
  return owners.map(o=>({owner:o, cupPct: cupWinCount[o]/sims})).sort((a,b)=>b.cupPct-a.cupPct);
}
// History page: every PAST season's Cup, picked from a dropdown -- this
// year's race lives on the Current Season page instead.
// Every division title on record, newest season first -- a division has
// been won by this same single CURRENT_DIVISIONS structure every year the
// league's existed, so this covers every season in MATCHUPS, not just the
// recent ones.
function renderDivisionChampionsHtml(){
  const liveYear = currentSeasonInProgressYear();
  const rows = allDivisionChampions().filter(r=>r.year!==liveYear);
  if(!rows.length) return '';
  const names = [...new Set(rows.map(r=>r.division))].sort((a,b)=>{
    const rank = n=>n==='East'?0:n==='West'?1:2; return rank(a)-rank(b) || String(a).localeCompare(String(b));
  });
  const section = name=>{
    const rs = rows.filter(r=>r.division===name).sort((a,b)=>b.year-a.year);
    const counts = {}; rs.forEach(r=>{ counts[r.owner]=(counts[r.owner]||0)+1; });
    const top = Math.max(...Object.values(counts));
    const kings = Object.keys(counts).filter(o=>counts[o]===top);
    return `<div class="dc-card">
      <div class="dc-head"><span class="dc-trophy">${ICON_TROPHY}</span><span class="dc-div">${name} Division</span><span class="dc-trophy">${ICON_TROPHY}</span></div>
      <div class="dc-list">
        ${rs.map((r,i)=>`<div class="dc-row${i===0?' dc-latest':''}">
          <span class="dc-year">${r.year}</span>
          <span class="dc-name">${i===0?'<span class="dc-crown" data-tip="Most recent champion">&#9733;</span>':''}${currentTeamName(r.owner)}</span>
          <span class="dc-rec">${r.w}-${r.l}</span>
        </div>`).join("")}
      </div>
      <div class="dc-foot">${top>1?`Most titles: <b>${kings.map(o=>currentTeamName(o)).join(' / ')}</b> (${top})`:`Reigning champion: <b>${currentTeamName(rs[0].owner)}</b>`}</div>
    </div>`;
  };
  return `
    <div id="jump-division-champs" class="section-title" style="margin-top:32px">${iconSvg('power')}Division Champions <span class="sub">East and West winners by season</span></div>
    <div class="dc-grid">${names.map(section).join("")}</div>
  `;
}
function renderCommissionersCupHistoryHtml(){
  const liveYear = commissionersCupYears()[0];
  const years = commissionersCupYears().filter(y=>y!==liveYear);
  if(!years.length) return '';
  const defaultYear = years[0];
  return `
    <div id="jump-cup-history" class="section-title" style="margin-top:32px">${iconSvg('power')}Commissioner's Cup <span class="sub">past seasons &mdash; this year's race is on the Current Season page</span></div>
    <div class="chart-toolbar" style="margin-bottom:10px">
      <span class="note">Season:</span>
      <select id="cupHistoryYearSelect">${years.map(y=>`<option value="${y}" ${y===defaultYear?'selected':''}>${y}</option>`).join("")}</select>
    </div>
    <div id="cupHistoryYearWrap">${renderCommissionersCupTabHtml(defaultYear)}</div>
  `;
}

// Data-driven season recap. No invented narrative -- every sentence traces to a real number.
function generateRecap(year){
  const roster = SEASONS[year];
  if(!roster || !roster.length) return '';
  const champ = roster.find(t=>t.titles>0) || roster.find(t=>t.rank===1);
  if(!champ) return '';
  const tn = o=>{ const t = roster.find(x=>x.owner===o); return t ? t.team : currentTeamName(o); };
  const pick = (arr,k)=>arr[(year+(k||0))%arr.length];
  const ord = n=>{ const s=['th','st','nd','rd'], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); };
  const sc = n=>(Math.round(n*10)/10).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
  const games = askGames().filter(g=>g.year===year && g.oA!=='rm2' && g.oB!=='rm2');
  const reg = games.filter(g=>!g.po && g.wk<18);
  const paras = [];

  /* 1. the title run */
  let seed = {}, path = null;
  try{ seed = playoffSeeds(year); path = buildChampionshipPath(year); }catch(e){}
  const cg = []; let firstIdx = -1;
  if(path) path.rounds.forEach((r,ri)=>r.games.forEach(g=>{
    if(g.oA===champ.owner || g.oB===champ.owner){
      const me = g.oA===champ.owner;
      cg.push({ri, label:r.label, opp:me?g.oB:g.oA, my:me?g.sA:g.sB, th:me?g.sB:g.sA, fin:g.isChamp});
      if(firstIdx<0) firstIdx = ri;
    }
  }));
  const verb = m=> m<3 ? 'survived' : m<8 ? 'edged' : m<20 ? 'beat' : m<35 ? 'handled' : 'flattened';
  let p1 = pick([`${champ.team} took the ${year} title.`, `The ${year} trophy went to ${champ.team}.`, `${champ.team} finished the job in ${year}.`]);
  if(cg.length){
    const sd = seed[champ.owner];
    const bye = firstIdx>0;
    p1 += ` They arrived at ${champ.w}-${champ.l}${sd?`, the ${ord(sd)} seed`:''}${bye?', and sat out the opening round':''}${sd>=4?', which made them an underdog on paper':''}.`;
    cg.forEach((g,i)=>{
      const m = g.my-g.th, last = i===cg.length-1;
      const lead = pick(['In the final','For the title','In the championship game']);
      p1 += last
        ? ` ${lead}, they ${verb(m)} ${tn(g.opp)} ${sc(g.my)}-${sc(g.th)}.`
        : ` ${i===0?'First came':'Next came'} ${tn(g.opp)}, and ${champ.team} ${verb(m)} them ${sc(g.my)}-${sc(g.th)}.`;
    });
  } else {
    p1 += ` They finished the regular season at ${champ.w}-${champ.l}.`;
    const weeks = MATCHUPS[year]||[]; const pg = [];
    weeks.filter(w=>w.playoff).forEach(week=>week.g.forEach(([tA,sA,tB,sB,isChamp])=>{
      if(tA===champ.team) pg.push(`${verb(sA-sB)} ${tB} ${sc(sA)}-${sc(sB)}`);
      if(tB===champ.team) pg.push(`${verb(sB-sA)} ${tA} ${sc(sB)}-${sc(sA)}`);
    }));
    if(pg.length) p1 += ` In the bracket they ${pg.join(', then ')}.`;
  }
  paras.push(p1);

  /* 2. the regular season */
  const maxPct = Math.max(...roster.map(t=>t.pct));
  const bestRec = roster.filter(t=>t.pct===maxPct);
  const pfRows = roster.filter(t=>t.pf!=null && t.owner!=='rm2');
  const topPF = pfRows.length ? pfRows.slice().sort((a,b)=>b.pf-a.pf)[0] : null;
  let p2 = '';
  const bestNames = bestRec.map(t=>`${t.team} (${t.w}-${t.l})`).join(' and ');
  if(bestRec.some(t=>t.owner===champ.owner)){
    p2 += bestRec.length===1 ? `${champ.team} had also owned the regular season, with the league's best record.` : `${bestNames} shared the top record, and ${champ.team} went on to take the trophy.`;
  } else {
    p2 += `${bestNames} owned the regular season. The trophy went elsewhere.`;
  }
  if(topPF){
    p2 += topPF.owner===bestRec[0].owner
      ? ` That same team also scored the most points, ${sc(topPF.pf)}.`
      : ` ${topPF.team} scored the most points, ${sc(topPF.pf)}, and had a different record to show for it (${topPF.w}-${topPF.l}).`;
  }
  const luck = roster.filter(t=>t.owner!=='rm2').map(t=>({t, l:luckRating(t.owner, year).luck})).filter(x=>x.l!=null).sort((a,b)=>b.l-a.l);
  if(luck.length>1){
    const hi = luck[0], lo = luck[luck.length-1];
    if(hi.l>=1.5) p2 += ` Fortune smiled on ${hi.t.team}, who won ${hi.l.toFixed(1)} more games than their weekly scoring says they should have.`;
    if(lo.l<=-1.5) p2 += ` ${lo.t.team} went the other way, finishing ${Math.abs(lo.l).toFixed(1)} wins short of what their scores deserved.`;
  }
  const runs = seasonRuns(year);
  if(runs && runs.bestWinStreak && runs.bestWinStreak.len>=4){
    const r = runs.bestWinStreak;
    p2 += ` The longest hot streak belonged to ${r.team}: ${r.len} wins in a row from Week ${r.start} to Week ${r.end}.`;
  }
  if(runs && runs.bestLossStreak && runs.bestLossStreak.len>=4){
    const r = runs.bestLossStreak;
    const same = runs.bestWinStreak && runs.bestWinStreak.len>=4 && runs.bestWinStreak.team===r.team;
    p2 += same ? ` The same club later fell apart, dropping ${r.len} straight between Weeks ${r.start} and ${r.end}.` : ` ${r.team} took the other road, dropping ${r.len} straight between Weeks ${r.start} and ${r.end}.`;
  }
  paras.push(p2);

  /* 3. surprises and moments */
  let p3 = '';
  const rk = {}; roster.forEach(t=>{ rk[t.owner] = t.rank; });
  if(path){
    let shock = null;
    path.rounds.forEach(r=>r.games.forEach(g=>{
      const sa = seed[g.oA], sb = seed[g.oB]; if(!sa || !sb) return;
      const winA = g.sA>g.sB, ws = winA?sa:sb, ls = winA?sb:sa;
      if(ws>ls && (!shock || ws-ls>shock.gap)) shock = {gap:ws-ls, w:winA?g.oA:g.oB, l:winA?g.oB:g.oA, ws, ls, sw:winA?g.sA:g.sB, sl:winA?g.sB:g.sA, label:r.label};
    }));
    if(shock && shock.gap>=2) p3 += `The bracket's biggest jolt came in ${shock.label}, when ${ord(shock.ws)}-seeded ${tn(shock.w)} knocked off ${ord(shock.ls)}-seeded ${tn(shock.l)}, ${sc(shock.sw)}-${sc(shock.sl)}.`;
  }
  let up = null;
  reg.forEach(g=>{
    const aWin = g.sA>g.sB, w = aWin?g.oA:g.oB, l = aWin?g.oB:g.oA;
    const d = (rk[w]||0)-(rk[l]||0);
    if(d>0 && (!up || d>up.d)) up = {d, w, l, sw:aWin?g.sA:g.sB, sl:aWin?g.sB:g.sA, wk:g.wk};
  });
  if(up && up.d>=6) p3 += ` The upset of the regular season: ${tn(up.w)}, who would finish ${ord(rk[up.w])}, beat ${tn(up.l)}, a ${ord(rk[up.l])}-place finisher, ${sc(up.sw)}-${sc(up.sl)} in Week ${up.wk}.`;
  if(reg.length){
    const close = reg.slice().sort((a,b)=>Math.abs(a.sA-a.sB)-Math.abs(b.sA-b.sB))[0];
    const blow = reg.slice().sort((a,b)=>Math.abs(b.sA-b.sB)-Math.abs(a.sA-a.sB))[0];
    const cw = close.sA>close.sB, bw = blow.sA>blow.sB;
    p3 += ` Week ${close.wk} produced the tightest finish, ${tn(cw?close.oA:close.oB)} over ${tn(cw?close.oB:close.oA)} by ${Math.abs(close.sA-close.sB).toFixed(2)}.`;
    p3 += ` At the other end, ${tn(bw?blow.oA:blow.oB)} beat ${tn(bw?blow.oB:blow.oA)} by ${sc(Math.abs(blow.sA-blow.sB))} in Week ${blow.wk}.`;
    const ent = [];
    reg.forEach(g=>{ ent.push({o:g.oA,s:g.sA,wk:g.wk}); ent.push({o:g.oB,s:g.sB,wk:g.wk}); });
    ent.sort((a,b)=>b.s-a.s);
    const hi = ent[0], lo = ent[ent.length-1];
    p3 += ` The top score of the year was ${sc(hi.s)} from ${tn(hi.o)} in Week ${hi.wk}. The floor was ${sc(lo.s)}, ${tn(lo.o)}, Week ${lo.wk}.`;
  }
  const nTr = (typeof TRADES!=='undefined') ? TRADES.filter(t=>t.year===year).length : 0;
  if(nTr>=3) p3 += ` The trade market stayed busy, with ${nTr} deals on the books.`;
  if(p3) paras.push(p3.trim());

  /* 4. the bottom */
  const loser = seasonLoser(year);
  if(loser){
    const pfRank = pfRows.length ? pfRows.slice().sort((a,b)=>b.pf-a.pf).findIndex(t=>t.owner===loser.owner)+1 : 0;
    let p4 = `And at the bottom: ${loser.team}, last at ${loser.w}-${loser.l}${loser.pf!=null?` on ${sc(loser.pf)} points`:''}, which earns a place on the Wall of Shame.`;
    if(pfRank && pfRank<=6) p4 += ` The scoring column was kinder than the standings, ranking ${ord(pfRank)} in the league.`;
    else if(pfRank && pfRank>=pfRows.length-1) p4 += ` The scoring column agreed with the standings, ranking ${ord(pfRank)}.`;
    paras.push(p4);
  }
  return paras.map(p=>`<p class="recap-p">${p}</p>`).join('');
}

function gradientColor(pct){
  const hue = Math.max(0,Math.min(120, pct*120));
  return `hsl(${hue}, 60%, 87%)`;
}

function abbrev(name){
  return name.replace(/[^A-Za-z0-9 ]/g,"").split(" ").filter(Boolean).map(w=>w[0]).join("").slice(0,4).toUpperCase();
}

const ICON_TROPHY = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 3h12v4a6 6 0 0 1-12 0V3z" stroke="currentColor" stroke-width="1.6"/><path d="M6 5H3v2a4 4 0 0 0 4 4M18 5h3v2a4 4 0 0 1-4 4" stroke="currentColor" stroke-width="1.6"/><path d="M12 13v4M9 20h6M9 20a3 3 0 0 1 3-3 3 3 0 0 1 3 3" stroke="currentColor" stroke-width="1.6"/></svg>`;
const ICON_STAR = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 3l2.7 5.9L21 10l-4.7 4.2L17.5 21 12 17.6 6.5 21l1.2-6.8L3 10l6.3-1.1L12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const ICON_BOLT = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const ICON_CHART = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const ICON_CALENDAR = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="m8.5 15 2 2 4-4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_FLAME = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2c1 3-3 4-3 8a3 3 0 0 0 6 0c1 1 1.5 2.5 1.5 4a4.5 4.5 0 0 1-9 0C7.5 9 12 7 12 2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const ICON_TARGET = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>`;
const ICON_TICKET = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 6v12" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2"/></svg>`;
const ICON_MEDAL = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 2 5 9l4 2M16 2l3 7-4 2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="15" r="6" stroke="currentColor" stroke-width="1.6"/><path d="M12 12v6M9.5 13.5l5 3" stroke="currentColor" stroke-width="1.4"/></svg>`;
const ICON_ZIGZAG_UP = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 17l5-6 4 4 8-10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 5h6v6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_ZIGZAG_DOWN = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 7l5 6 4-4 8 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 19h6v-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_HAMMER = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 7l3-3 4 4-3 3M9 12l7-7 2 2-7 7" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 21l6-6M9 12l3 3-6 6-3-3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const ICON_TREND = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 18 9 9l4 4 8-10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><circle cx="13" cy="13" r="1.4" fill="currentColor"/><circle cx="21" cy="3" r="1.4" fill="currentColor"/></svg>`;
const ICON_ROCKET = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2c3 1 5 5 5 9 0 2-1 4-2 5l-3 2-3-2c-1-1-2-3-2-5 0-4 2-8 5-9z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="9" r="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M9 16l-3 5M15 16l3 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const ICON_ARROW_DOWN = `<svg class="award-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 4v14M6 13l6 6 6-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const LAUREL_SVG = `<svg width="150" height="58" viewBox="0 0 150 58" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M75 50 C90 48 100 40 108 28 C114 20 116 12 116 4" stroke="#fff" stroke-width="2" fill="none" opacity="0.95"/>
  <g fill="#fff" opacity="0.95">
    <ellipse cx="86" cy="47" rx="7" ry="3.4" transform="rotate(-18 86 47)"/>
    <ellipse cx="97" cy="40" rx="7" ry="3.4" transform="rotate(-34 97 40)"/>
    <ellipse cx="105" cy="31" rx="6.5" ry="3.2" transform="rotate(-50 105 31)"/>
    <ellipse cx="111" cy="21" rx="6" ry="3" transform="rotate(-64 111 21)"/>
    <ellipse cx="115" cy="10" rx="5.5" ry="2.8" transform="rotate(-78 115 10)"/>
  </g>
  <path d="M75 50 C60 48 50 40 42 28 C36 20 34 12 34 4" stroke="#fff" stroke-width="2" fill="none" opacity="0.95"/>
  <g fill="#fff" opacity="0.95">
    <ellipse cx="64" cy="47" rx="7" ry="3.4" transform="rotate(18 64 47)"/>
    <ellipse cx="53" cy="40" rx="7" ry="3.4" transform="rotate(34 53 40)"/>
    <ellipse cx="45" cy="31" rx="6.5" ry="3.2" transform="rotate(50 45 31)"/>
    <ellipse cx="39" cy="21" rx="6" ry="3" transform="rotate(64 39 21)"/>
    <ellipse cx="35" cy="10" rx="5.5" ry="2.8" transform="rotate(78 35 10)"/>
  </g>
  <g fill="#fff" opacity="0.95">
    <path d="M75 50 L66 56 L71 50 L66 44 Z"/>
    <path d="M75 50 L84 56 L79 50 L84 44 Z"/>
    <circle cx="75" cy="50" r="2.6"/>
  </g>
</svg>`;

