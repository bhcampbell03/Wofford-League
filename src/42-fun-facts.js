/* ============ MORE LEAGUE "FUN FACT" STATS ============
   Reusable, data-only functions (no DOM/rendering) -- pure computation so
   both the site and the weekly newsletter's Playwright-driven session can
   call them directly via page.evaluate. Career figures pool every year in
   PLAYER_SCORES/MATCHUPS; regular season only unless noted. */

// #1 -- Career position-of-points share per team vs. the league-wide share
// at that position, sorted by how far each team's own mix leans from
// normal (e.g. a team that gets an unusually high % of its points from RB).
function computePositionShareOutliers(){
  const ownerTotals = {}, posTotals = {}, leaguePos = {};
  let leagueTotal = 0;
  Object.keys(PLAYER_SCORES).forEach(yearStr=>{
    const year = Number(yearStr);
    Object.values(PLAYER_SCORES[yearStr]).forEach(teams=>{
      Object.keys(teams).forEach(teamName=>{
        const owner = ownerForTeam(year, teamName);
        if(!owner) return;
        teams[teamName].filter(p=>!p.bench).forEach(p=>{
          posTotals[owner] = posTotals[owner] || {};
          posTotals[owner][p.pos] = (posTotals[owner][p.pos]||0) + p.pts;
          leaguePos[p.pos] = (leaguePos[p.pos]||0) + p.pts;
          ownerTotals[owner] = (ownerTotals[owner]||0) + p.pts;
          leagueTotal += p.pts;
        });
      });
    });
  });
  const out = [];
  Object.keys(posTotals).forEach(owner=>{
    Object.keys(posTotals[owner]).forEach(pos=>{
      const teamPct = posTotals[owner][pos]/ownerTotals[owner]*100;
      const leaguePct = leaguePos[pos]/leagueTotal*100;
      out.push({team:currentTeamName(owner), pos, teamPct:+teamPct.toFixed(1), leaguePct:+leaguePct.toFixed(1), diff:+(teamPct-leaguePct).toFixed(1)});
    });
  });
  return out.sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff));
}

// #2 -- For each team, the single player who accounts for the largest share
// of that team's career started points; sorted so the most single-player-
// dependent roster in the league surfaces first.
function computeMostPlayerDependent(){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const playerTotals = {}, ownerTotal = {};
  Object.keys(PLAYER_SCORES).forEach(yearStr=>{
    const year = Number(yearStr);
    Object.values(PLAYER_SCORES[yearStr]).forEach(teams=>{
      Object.keys(teams).forEach(teamName=>{
        const owner = ownerForTeam(year, teamName);
        if(!owner) return;
        teams[teamName].filter(p=>!p.bench).forEach(p=>{
          playerTotals[owner] = playerTotals[owner] || {};
          playerTotals[owner][p.name] = (playerTotals[owner][p.name]||0) + p.pts;
          ownerTotal[owner] = (ownerTotal[owner]||0) + p.pts;
        });
      });
    });
  });
  return owners.map(id=>{
    const pt = playerTotals[id];
    if(!pt || !ownerTotal[id]) return null;
    let best = null;
    Object.keys(pt).forEach(name=>{ if(!best || pt[name]>best.pts) best = {name, pts:pt[name]}; });
    return {team:currentTeamName(id), player:best.name, pts:+best.pts.toFixed(1), teamTotal:+ownerTotal[id].toFixed(1), pct:+(best.pts/ownerTotal[id]*100).toFixed(1)};
  }).filter(Boolean).sort((a,b)=>b.pct-a.pct);
}

// #5 -- "Flex efficiency": same actual-vs.-optimal-lineup method as the
// site's bench-points-left stat (benchPointsLeftByOwner), but pooled across
// only the three flex-eligible positions (RB/WR/TE combined) instead of
// every position separately -- i.e. points left on the bench specifically
// among the players who could have filled a RB/WR/TE/FLEX spot.
function computeFlexEfficiency(years=Object.keys(PLAYER_SCORES).map(Number)){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const totals = {};
  owners.forEach(o=>{ totals[o] = {actual:0, optimal:0}; });
  years.forEach(year=>{
    const weeks = PLAYER_SCORES[year] || {};
    Object.values(weeks).forEach(teams=>{
      Object.keys(teams).forEach(teamName=>{
        const owner = ownerForTeam(year, teamName);
        if(!owner || !totals[owner]) return;
        const flexPlayers = teams[teamName].filter(p=>p.pos==='RB'||p.pos==='WR'||p.pos==='TE');
        const nStarted = flexPlayers.filter(p=>!p.bench).length;
        if(!nStarted) return;
        totals[owner].actual += flexPlayers.filter(p=>!p.bench).reduce((a,p)=>a+p.pts,0);
        totals[owner].optimal += [...flexPlayers].sort((a,b)=>b.pts-a.pts).slice(0,nStarted).reduce((a,p)=>a+p.pts,0);
      });
    });
  });
  return owners.map(owner=>{
    const t = totals[owner];
    return {team:currentTeamName(owner), left:+(t.optimal-t.actual).toFixed(1), actual:+t.actual.toFixed(1), optimal:+t.optimal.toFixed(1)};
  }).sort((a,b)=>b.left-a.left);
}

// #6 -- Share of (non-playoff) games where the winning margin was smaller
// than the winner's own kicker's points that week -- i.e. the kicker alone
// covered the gap.
function computeKickerDecidedGames(){
  const games = allGames().filter(g=>!g.playoff);
  let decided = 0, counted = 0;
  const examples = [];
  games.forEach(g=>{
    const margin = Math.abs(g.sA-g.sB);
    const winnerTeam = g.sA>g.sB ? g.tA : g.tB;
    const winnerOwner = g.sA>g.sB ? g.oA : g.oB;
    const roster = (PLAYER_SCORES[g.year]&&PLAYER_SCORES[g.year][g.week]) ? PLAYER_SCORES[g.year][g.week][winnerTeam] : null;
    if(!roster) return;
    const k = roster.find(p=>p.pos==='K' && !p.bench);
    if(!k) return;
    counted++;
    if(k.pts >= margin){
      decided++;
      if(margin>0) examples.push({year:g.year, week:g.week, winner:currentTeamName(winnerOwner), margin:+margin.toFixed(1), kickerPts:k.pts});
    }
  });
  return {decided, counted, pct:counted?+(decided/counted*100).toFixed(1):null, examples: examples.sort((a,b)=>a.margin-b.margin).slice(0,5)};
}

// #15 -- Among games decided by under `marginThreshold` points, the ones
// with the highest combined score (a track meet that still came down to a
// coin flip).
function computeCloseHighScoringGames(marginThreshold=5, topN=5){
  return allGames().filter(g=>!g.playoff && Math.abs(g.sA-g.sB)<marginThreshold)
    .map(g=>({year:g.year, week:g.week, tA:currentTeamName(g.oA), sA:g.sA, tB:currentTeamName(g.oB), sB:g.sB,
      combined:+(g.sA+g.sB).toFixed(1), margin:+Math.abs(g.sA-g.sB).toFixed(1)}))
    .sort((a,b)=>b.combined-a.combined).slice(0,topN);
}

// #17 -- Games where BOTH teams cleared `threshold` points.
function computeShootouts(threshold=150){
  return allGames().filter(g=>!g.playoff && g.sA>=threshold && g.sB>=threshold)
    .map(g=>({year:g.year, week:g.week, tA:currentTeamName(g.oA), sA:g.sA, tB:currentTeamName(g.oB), sB:g.sB}))
    .sort((a,b)=>(b.sA+b.sB)-(a.sA+a.sB));
}

// #18 -- Games where BOTH teams stayed under `threshold` points.
function computeSlugfests(threshold=80){
  return allGames().filter(g=>!g.playoff && g.sA<threshold && g.sB<threshold)
    .map(g=>({year:g.year, week:g.week, tA:currentTeamName(g.oA), sA:g.sA, tB:currentTeamName(g.oB), sB:g.sB}))
    .sort((a,b)=>(a.sA+a.sB)-(b.sA+b.sB));
}

// Position-group vs. specific-opponent outliers: for every (team, opponent,
// position group) with 3+ meetings on record AND 3+ games of that team's own
// history against everyone else at that position (so neither side of the
// comparison is a 1-2 game fluke), how that team's QB/RB/WR/TE/K/D-ST
// production against that one opponent compares to its own rate against
// everyone else and to the league average at that position. Surfaces cases
// like one team's kicker or defense running consistently hot against a
// particular rival, not just a single good week. Sorted by how far above the
// team's own normal rate at that position its production runs against this
// one opponent (pctVsOthers), since that isolates "this opponent specifically"
// from "this team is just good at that position every week." Covers every
// position equally -- K/D-ST and TE naturally throw the most extreme percentage
// swings since one player (or a bad week from one) moves their average a lot
// more than a two-starter RB/WR group does, so computeFunFactPool below pulls
// the best qualifying case PER POSITION rather than just the single loudest
// result, so QB/RB/WR outliers get surfaced too instead of being crowded out.
function computePositionVsOpponentOutliers(minMeetings=3){
  const POS_GROUPS = ['QB','RB','WR','TE','K','D/ST'];
  const records = []; // {owner, oppOwner, pos, pts}
  Object.keys(MATCHUPS).map(Number).forEach(year=>{
    const ps = PLAYER_SCORES[year];
    if(!ps) return;
    (MATCHUPS[year]||[]).forEach(wk=>{
      const weekScores = ps[wk.w];
      if(!weekScores) return;
      wk.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        [[tA,oA,oB],[tB,oB,oA]].forEach(([teamName,owner,oppOwner])=>{
          if(!owner || owner==="rm2" || !oppOwner || oppOwner==="rm2") return;
          const roster = weekScores[teamName];
          if(!roster) return;
          const byPos = {};
          roster.forEach(p=>{ if(p.bench) return; byPos[p.pos] = (byPos[p.pos]||0) + (p.pts||0); });
          POS_GROUPS.forEach(pos=>{ records.push({owner, oppOwner, pos, pts: byPos[pos]||0}); });
        });
      });
    });
  });
  if(!records.length) return [];

  const leagueAvgByPos = {};
  POS_GROUPS.forEach(pos=>{
    const rows = records.filter(r=>r.pos===pos);
    leagueAvgByPos[pos] = rows.length ? rows.reduce((s,r)=>s+r.pts,0)/rows.length : null;
  });

  const byOwnerPos = {};
  records.forEach(r=>{ const k = r.owner+"|"+r.pos; (byOwnerPos[k]=byOwnerPos[k]||[]).push(r); });

  const pairs = {};
  records.forEach(r=>{ const k = r.owner+"|"+r.oppOwner+"|"+r.pos; (pairs[k]=pairs[k]||[]).push(r); });

  const out = [];
  Object.keys(pairs).forEach(k=>{
    const rows = pairs[k];
    if(rows.length < minMeetings) return;
    const [owner, oppOwner, pos] = k.split("|");
    const vsOppAvg = rows.reduce((s,r)=>s+r.pts,0)/rows.length;
    const otherRows = (byOwnerPos[owner+"|"+pos]||[]).filter(r=>r.oppOwner!==oppOwner);
    if(otherRows.length < minMeetings) return;
    const vsOthersAvg = otherRows.reduce((s,r)=>s+r.pts,0)/otherRows.length;
    const leagueAvg = leagueAvgByPos[pos];
    if(!leagueAvg || vsOthersAvg<=0) return;
    out.push({
      team: currentTeamName(owner), opponent: currentTeamName(oppOwner), pos, meetings: rows.length,
      vsOppAvg: +vsOppAvg.toFixed(1), vsOthersAvg: +vsOthersAvg.toFixed(1), leagueAvg: +leagueAvg.toFixed(1),
      diffVsOthers: +(vsOppAvg-vsOthersAvg).toFixed(1),
      pctVsOthers: Math.round((vsOppAvg/vsOthersAvg-1)*100),
      pctVsLeague: Math.round((vsOppAvg/leagueAvg-1)*100)
    });
  });
  return out.sort((a,b)=>b.pctVsOthers-a.pctVsOthers);
}

// #19 -- Among every pair of teams with 2+ all-time meetings, the pair
// whose meetings have run closest on average -- the rivalry that's never
// been a blowout either way.
function computeClosestRematchPair(){
  const pairs = {};
  allGames().forEach(g=>{
    if(!g.oA || !g.oB) return;
    const key = [g.oA,g.oB].sort().join('|');
    (pairs[key]=pairs[key]||[]).push(Math.abs(g.sA-g.sB));
  });
  return Object.keys(pairs).filter(k=>pairs[k].length>=2).map(k=>{
    const [a,b] = k.split('|');
    const margins = pairs[k];
    return {teamA:currentTeamName(a), teamB:currentTeamName(b), meetings:margins.length,
      avgMargin:+(margins.reduce((x,y)=>x+y,0)/margins.length).toFixed(1)};
  }).sort((a,b)=>a.avgMargin-b.avgMargin);
}

// #20 -- "Same script": consecutive (chronologically back-to-back) meetings
// between the same two teams where the same side won by nearly the same
// margin again (within `tolerance` points).
function computeSameScriptRepeats(tolerance=3){
  const byPair = {};
  allGames().filter(g=>!g.playoff).forEach(g=>{
    if(!g.oA || !g.oB) return;
    const key = [g.oA,g.oB].sort().join('|');
    (byPair[key]=byPair[key]||[]).push(g);
  });
  const out = [];
  Object.keys(byPair).forEach(key=>{
    const list = byPair[key].sort((a,b)=>a.year-b.year||a.week-b.week);
    for(let i=1;i<list.length;i++){
      const prev = list[i-1], cur = list[i];
      const prevWinner = prev.sA>prev.sB ? prev.oA : prev.oB;
      const curWinner = cur.sA>cur.sB ? cur.oA : cur.oB;
      if(prevWinner !== curWinner) continue;
      const prevMargin = Math.abs(prev.sA-prev.sB), curMargin = Math.abs(cur.sA-cur.sB);
      if(Math.abs(prevMargin-curMargin) <= tolerance){
        const curLoser = curWinner===cur.oA ? cur.oB : cur.oA;
        out.push({winner:currentTeamName(curWinner), loser:currentTeamName(curLoser),
          prevYear:prev.year, prevWeek:prev.week, prevMargin:+prevMargin.toFixed(1),
          curYear:cur.year, curWeek:cur.week, curMargin:+curMargin.toFixed(1)});
      }
    }
  });
  return out.sort((a,b)=>Math.abs(a.prevMargin-a.curMargin)-Math.abs(b.prevMargin-b.curMargin));
}

// #24 -- Longest streak of perfectly alternating wins/losses (never two of
// the same result in a row), per team, career, regular season.
function computeChoppiestStreaks(){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const games = allGames().filter(g=>!g.playoff);
  return owners.map(id=>{
    const list = games.filter(g=>g.oA===id||g.oB===id).sort((a,b)=>a.year-b.year||a.week-b.week);
    let best=0, cur=0, lastResult=null;
    list.forEach(g=>{
      const won = g.oA===id ? g.sA>g.sB : g.sB>g.sA;
      cur = (lastResult===null || won!==lastResult) ? cur+1 : 1;
      if(cur>best) best = cur;
      lastResult = won;
    });
    return {team:currentTeamName(id), longestAlternating:best, games:list.length};
  }).sort((a,b)=>b.longestAlternating-a.longestAlternating);
}

// #28 -- Current-season roster churn: of each team's starters as of the
// most recently played week, what share were NOT on that team's Week 1
// starting lineup (picked up via waiver or trade sometime this season).
function computeRosterChurn(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const weeksAvailable = PLAYER_SCORES[year] ? Object.keys(PLAYER_SCORES[year]).map(Number).sort((a,b)=>a-b) : [];
  if(!weeksAvailable.length) return [];
  const wk1 = weeksAvailable[0], lastWk = weeksAvailable[weeksAvailable.length-1];
  const out = [];
  owners.forEach(id=>{
    const wk1Team = Object.keys(PLAYER_SCORES[year][wk1]).find(tn=>ownerForTeam(year,tn)===id);
    const lastTeam = Object.keys(PLAYER_SCORES[year][lastWk]).find(tn=>ownerForTeam(year,tn)===id);
    if(!wk1Team || !lastTeam) return;
    const wk1Starters = new Set(PLAYER_SCORES[year][wk1][wk1Team].filter(p=>!p.bench).map(p=>p.name));
    const lastStarters = PLAYER_SCORES[year][lastWk][lastTeam].filter(p=>!p.bench);
    const newStarters = lastStarters.filter(p=>!wk1Starters.has(p.name));
    if(!lastStarters.length) return;
    out.push({team:currentTeamName(id), newCount:newStarters.length, totalStarters:lastStarters.length,
      pct:+(newStarters.length/lastStarters.length*100).toFixed(1), newNames:newStarters.map(p=>p.name)});
  });
  return out.sort((a,b)=>b.pct-a.pct);
}

// #30 -- "What if this trade never happened": for every player a team
// traded away, walk every week the RECEIVING team started that player and
// check whether adding those points back onto the original team's actual
// score that week would have flipped a real loss into a win. Simplifying
// assumption: the player is added on top of the lineup actually used that
// week (not swapped in for a bench cut), so this is a slightly generous
// upper bound on how much a trade cost the team that gave a player away --
// not an exact alternate-history record.
function computeTradeNeverHappened(){
  const flips = {};
  TRADES.forEach(t=>{
    if(!PLAYER_SCORES[t.year]) return;
    // TRADES' teamA/teamB fields are owner ids already (same convention
    // gradeTrade() uses), not display team names -- no ownerForTeam lookup needed.
    [[t.teamA, t.sentA, t.teamB], [t.teamB, t.sentB, t.teamA]].forEach(([giverOwner, givenPlayers, receiverOwner])=>{
      if(!giverOwner || !receiverOwner) return;
      (givenPlayers||[]).forEach(raw=>{
        const name = stripPlayerLabel(raw);
        const log = playerGameLogForOwner(t.year, receiverOwner, name);
        log.byWeek.forEach(wk=>{
          const weekObj = (MATCHUPS[t.year]||[]).find(w=>w.w===wk.week);
          if(!weekObj) return;
          const match = weekObj.g.find(([tA,,tB])=>ownerForTeam(t.year,tA)===giverOwner || ownerForTeam(t.year,tB)===giverOwner);
          if(!match) return;
          const [tA,sA,tB,sB] = match;
          const giverIsA = ownerForTeam(t.year,tA)===giverOwner;
          const giverScore = giverIsA?sA:sB, oppScore = giverIsA?sB:sA;
          if(giverScore>oppScore) return; // already won that week, nothing to flip
          if(giverScore+wk.pts > oppScore){
            flips[giverOwner] = flips[giverOwner] || {flips:0, examples:[]};
            flips[giverOwner].flips++;
            flips[giverOwner].examples.push({year:t.year, week:wk.week, player:name, pts:wk.pts, actualScore:+giverScore.toFixed(1), oppScore:+oppScore.toFixed(1)});
          }
        });
      });
    });
  });
  return Object.keys(flips).map(owner=>({
    team: currentTeamName(owner), wouldBeWins: flips[owner].flips, examples: flips[owner].examples.slice(0,3)
  })).sort((a,b)=>b.wouldBeWins-a.wouldBeWins);
}

// #7 -- Pairs with 2+ all-time meetings where one side has NEVER won a
// single one (a standing 0-fer), sorted by how many tries it's taken.
function computeNeverBeaten(minTries=2){
  const pairs = {};
  allGames().forEach(g=>{
    if(!g.oA || !g.oB) return;
    const key = [g.oA,g.oB].sort().join('|');
    (pairs[key]=pairs[key]||[]).push(g);
  });
  const out = [];
  Object.keys(pairs).forEach(key=>{
    const [a,b] = key.split('|');
    let aWins=0, bWins=0;
    pairs[key].forEach(g=>{ (g.oA===a ? g.sA>g.sB : g.sB>g.sA) ? aWins++ : bWins++; });
    const total = aWins+bWins;
    if(total<minTries) return;
    if(aWins===0) out.push({winner:currentTeamName(b), loser:currentTeamName(a), tries:total});
    else if(bWins===0) out.push({winner:currentTeamName(a), loser:currentTeamName(b), tries:total});
  });
  return out.sort((a,b)=>b.tries-a.tries);
}

// #8 -- This week's matchups (from nextUnplayedWeek) between two teams who
// have genuinely never played each other before.
function computeFirstTimeMatchupsThisWeek(year){
  const nxt = nextUnplayedWeek();
  if(!nxt.week) return [];
  return nxt.games.filter(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(!oA || !oB) return false;
    const r = h2hRecord(oA,oB);
    return (r.aWins+r.bWins)===0;
  }).map(([tA,tB])=>({teamA:currentTeamName(ownerForTeam(year,tA)), teamB:currentTeamName(ownerForTeam(year,tB)), week:nxt.week}));
}

// #10 -- "Revenge game": this week's matchups where one side lost to the
// other in their most recent prior meeting.
function computeRevengeGames(year){
  const nxt = nextUnplayedWeek();
  if(!nxt.week) return [];
  const out = [];
  nxt.games.forEach(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(!oA || !oB) return;
    const prior = allGames().filter(g=>(g.oA===oA&&g.oB===oB)||(g.oA===oB&&g.oB===oA)).sort((a,b)=>a.year-b.year||a.week-b.week);
    if(!prior.length) return;
    const last = prior[prior.length-1];
    const lastWinner = last.sA>last.sB ? last.oA : last.oB;
    const seeker = lastWinner===oA ? oB : (lastWinner===oB ? oA : null);
    if(seeker){
      out.push({week:nxt.week, seeker:currentTeamName(seeker), opponent:currentTeamName(lastWinner),
        lastYear:last.year, lastWeek:last.week, lastMargin:+Math.abs(last.sA-last.sB).toFixed(1)});
    }
  });
  return out;
}

// #18 -- The lowest score to ever still win a game (regular season,
// excluding the 2024 Wk18 quirk per the site's usual "lowest score" convention).
function computeLowestScoringWin(){
  let best = null;
  allGamesForLow().filter(g=>!g.playoff).forEach(g=>{
    const winnerScore = Math.max(g.sA,g.sB);
    if(!best || winnerScore<best.winnerScore){
      const winnerOwner = g.sA>g.sB?g.oA:g.oB, loserOwner = g.sA>g.sB?g.oB:g.oA;
      best = {winnerScore, loserScore:Math.min(g.sA,g.sB), winner:currentTeamName(winnerOwner), loser:currentTeamName(loserOwner), year:g.year, week:g.week};
    }
  });
  return best;
}

// #19 -- Current-season count, per team, of wins where they scored at
// least `threshold` points.
function computeBigScoringWins(threshold=120, year){
  const counts = {};
  (MATCHUPS[year]||[]).filter(wk=>!wk.playoff).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA && sA>sB && sA>=threshold) counts[oA] = (counts[oA]||0)+1;
      if(oB && sB>sA && sB>=threshold) counts[oB] = (counts[oB]||0)+1;
    });
  });
  return Object.keys(counts).map(id=>({team:currentTeamName(id), count:counts[id]})).sort((a,b)=>b.count-a.count);
}

// Cumulative standings using only games played through `throughWeek` --
// the building block for #28 below, not used anywhere else on the site.
function standingsThroughWeek(year, throughWeek){
  const totals = {};
  (MATCHUPS[year]||[]).filter(wk=>!wk.playoff && wk.w<=throughWeek).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA){ totals[oA]=totals[oA]||{w:0,l:0,pf:0}; totals[oA].pf+=sA; sA>sB?totals[oA].w++:totals[oA].l++; }
      if(oB){ totals[oB]=totals[oB]||{w:0,l:0,pf:0}; totals[oB].pf+=sB; sB>sA?totals[oB].w++:totals[oB].l++; }
    });
  });
  const list = Object.keys(totals).map(id=>{
    const t = totals[id]; const games = t.w+t.l;
    return {owner:id, ...t, pct: games?t.w/games:0};
  });
  list.sort((a,b)=>b.pct-a.pct || b.pf-a.pf);
  list.forEach((r,i)=>r.rank=i+1);
  return list;
}

// #28 -- "Most lead changes": team whose standings RANK has moved the most
// times, week to week, this season (any change of position counts, not
// just trading first place).
function computeMostLeadChanges(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w).sort((a,b)=>a-b);
  if(weeks.length<2) return [];
  const rankHistory = {};
  weeks.forEach(w=>{
    standingsThroughWeek(year, w).forEach(r=>{
      (rankHistory[r.owner]=rankHistory[r.owner]||[]).push(r.rank);
    });
  });
  return Object.keys(rankHistory).map(id=>{
    const ranks = rankHistory[id];
    let changes = 0;
    for(let i=1;i<ranks.length;i++) if(ranks[i]!==ranks[i-1]) changes++;
    return {team:currentTeamName(id), rankChanges:changes, weeksTracked:ranks.length};
  }).sort((a,b)=>b.rankChanges-a.rankChanges);
}

// #30 -- Among matchups still left on the schedule, the one with the most
// combined playoff stakes: both teams' distance from the bubble (rank vs.
// CURRENT_SEASON_PLAYOFF_SPOTS), summed, smallest sum wins (both close to the cutoff).
function computePlayoffImplicationGames(year){
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);
  if(!standings.length) return [];
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const rankByOwner = {};
  playoffPictureFor(standings).order.forEach((id,i)=>{ rankByOwner[id] = i+1; });
  const full = FULL_SCHEDULE[year] || [];
  const playedWeeks = new Set((MATCHUPS[year]||[]).map(w=>w.w));
  const out = [];
  full.filter(w=>!playedWeeks.has(w.w)).forEach(week=>{
    week.g.forEach(([tA,tB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(!oA || !oB || rankByOwner[oA]==null || rankByOwner[oB]==null) return;
      const dA = Math.abs(rankByOwner[oA]-(spots+0.5)), dB = Math.abs(rankByOwner[oB]-(spots+0.5));
      out.push({week:week.w, teamA:currentTeamName(oA), teamB:currentTeamName(oB), rankA:rankByOwner[oA], rankB:rankByOwner[oB], combinedBubbleDistance:+(dA+dB).toFixed(1)});
    });
  });
  return out.sort((a,b)=>a.combinedBubbleDistance-b.combinedBubbleDistance);
}

// Every "fun fact" above, reduced to one short {value, label} headline each
// (skipping any whose result is empty for this league's data), so the
// Dashboard can draw a fresh random few on every render ("rotates each
// time" -- there's no weekly lock-in, it's just whatever renders).
// ---- Matchup / margin / league-week / last-week fun facts -------------------
// Added to the Dashboard rotation: head-to-head history for this week's slate,
// close-game and margin records, projection-based slate facts, milestones and
// streaks, and a recap of last week. Each returns {value,label} like the rest
// of the pool; per-category lists are capped so one category can't flood the
// rotation. League history here means the seasons on file (2022 onward).
function _ffOrd(n){ const s=['th','st','nd','rd'], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
function _ffName(o){ return `<b>${currentTeamName(o)}</b>`; }
function _ffPos(n){ return /s$/i.test(n) ? n+"'" : n+"'s"; }
// Prior meetings between two owners, oldest first, scores oriented to (oA, oB).
function _ffMeetings(oA, oB){
  return allGames()
    .filter(g=>g.oA && g.oB && typeof g.sA==='number' && typeof g.sB==='number' &&
      ((g.oA===oA&&g.oB===oB)||(g.oA===oB&&g.oB===oA)))
    .sort((a,b)=>a.year-b.year||a.week-b.week)
    .map(g=>{
      const fwd = g.oA===oA, sa = fwd?g.sA:g.sB, sb = fwd?g.sB:g.sA;
      return {year:g.year, week:g.week, playoff:g.playoff, sa, sb, margin:Math.abs(sa-sb), winner: sa>sb?oA:(sb>sa?oB:null)};
    });
}
// Chronological per-owner game log (2024 Wk18 skipped -- starters sit that week).
function _ffOwnerLog(){
  const log = {};
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).forEach(year=>{
    MATCHUPS[year].slice().sort((a,b)=>a.w-b.w).forEach(wk=>{
      if(year===2024 && wk.w===18) return;
      wk.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(typeof sA!=='number' || typeof sB!=='number') return;
        if(oA && oA!=='rm2') (log[oA]=log[oA]||[]).push({pts:sA, won:sA>sB});
        if(oB && oB!=='rm2') (log[oB]=log[oB]||[]).push({pts:sB, won:sB>sA});
      });
    });
  });
  return log;
}
function _ffActiveRun(arr, test){ let n=0; for(let i=arr.length-1;i>=0;i--){ if(test(arr[i])) n++; else break; } return n; }

function computeWeekFunFacts(year){
  const out = [];
  const push = (value, label) => { if(value!=null && label) out.push({value, label}); };
  const safe = fn => { try{ return fn(); }catch(e){ return null; } };
  const games = allGames().filter(g=>typeof g.sA==='number' && typeof g.sB==='number');
  const nxt = nextUnplayedWeek();
  const slate = (nxt.week && nxt.year===year ? nxt.games : []).map(([tA,tB])=>({a:ownerForTeam(year,tA), b:ownerForTeam(year,tB)}))
    .filter(s=>s.a && s.b && s.a!=='rm2' && s.b!=='rm2');
  slate.forEach(s=>{ s.m = _ffMeetings(s.a, s.b); });
  const lastW = nxt.lastPlayed;
  const nm = t=>{ const o = ownerForTeam(year,t); return o ? currentTeamName(o) : t; };
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);

  // ---------- this week's matchups ----------
  safe(()=>{ // head-to-head record
    slate.filter(s=>s.m.length>=2).map(s=>{
      let aw=0, bw=0; s.m.forEach(g=>{ if(g.winner===s.a) aw++; else if(g.winner===s.b) bw++; });
      const lead = aw>=bw ? s.a : s.b, trail = lead===s.a ? s.b : s.a, lw=Math.max(aw,bw), tw=Math.min(aw,bw);
      const last3 = s.m.slice(-3);
      const comeback = last3.length===3 && last3.every(g=>g.winner===trail) && lw>tw;
      return {s, lead, trail, lw, tw, comeback, skew: lw-tw};
    }).sort((x,y)=>(y.comeback-x.comeback)||y.skew-x.skew).slice(0,2).forEach(x=>{
      if(x.lw===x.tw) push(`${x.lw}&ndash;${x.tw}`, `${_ffName(x.s.a)} and ${_ffName(x.s.b)} are dead even all-time at <b>${x.lw}&ndash;${x.tw}</b> heading into Week ${nxt.week}.`);
      else push(`${x.lw}&ndash;${x.tw}`, `${_ffName(x.lead)} leads ${_ffName(x.trail)} <b>${x.lw}&ndash;${x.tw}</b> all-time${x.comeback?`, but ${currentTeamName(x.trail)} has won the last three`:''}.`);
    });
  });
  safe(()=>{ // closest previous game between the two
    slate.filter(s=>s.m.length).map(s=>({s, g:s.m.slice().sort((p,q)=>p.margin-q.margin)[0]}))
      .sort((p,q)=>p.g.margin-q.g.margin).slice(0,2).forEach(x=>{
        const w = x.g.winner ? currentTeamName(x.g.winner) : null;
        push(x.g.margin.toFixed(2), `${_ffName(x.s.a)} vs. ${_ffName(x.s.b)}: their closest game was ${x.g.playoff?x.g.playoff+' of ':'Week '+x.g.week+', '}${x.g.year}, ${w?`<b>${w}</b> winning by`:'a tie, decided by'} <b>${x.g.margin.toFixed(2)}</b>.`);
      });
  });
  safe(()=>{ // biggest previous blowout between the two
    const lgMax = games.reduce((m,g)=>Math.max(m,Math.abs(g.sA-g.sB)),0);
    slate.filter(s=>s.m.length).map(s=>({s, g:s.m.slice().sort((p,q)=>q.margin-p.margin)[0]}))
      .sort((p,q)=>q.g.margin-p.g.margin).slice(0,2).forEach(x=>{
        const w = x.g.winner, l = w===x.s.a ? x.s.b : x.s.a;
        const record = Math.abs(x.g.margin-lgMax)<1e-9;
        push(x.g.margin.toFixed(1), `${_ffName(w)} beat ${_ffName(l)} by <b>${x.g.margin.toFixed(1)}</b> in ${x.g.year} (Wk ${x.g.week}) &mdash; their biggest game ever${record?', and the largest margin in league history':''}.`);
      });
  });
  safe(()=>{ // streak on the line
    slate.map(s=>{
      if(!s.m.length) return null;
      const lastW0 = s.m[s.m.length-1].winner; if(!lastW0) return null;
      let n=0; for(let i=s.m.length-1;i>=0;i--){ if(s.m[i].winner===lastW0) n++; else break; }
      return {s, winner:lastW0, loser: lastW0===s.a?s.b:s.a, n};
    }).filter(x=>x && x.n>=3).sort((p,q)=>q.n-p.n).slice(0,2).forEach(x=>{
      push(`${x.n} straight`, `${_ffName(x.loser)} has lost <b>${x.n} straight</b> to ${_ffName(x.winner)}. A win this week ends it.`);
    });
  });
  safe(()=>{ // playoff history
    slate.map(s=>({s, p:s.m.filter(g=>g.playoff), last:s.m[s.m.length-1]})).filter(x=>x.p.length && !(x.last && x.last.playoff)).slice(0,2).forEach(x=>{
      const g = x.p[x.p.length-1], w = g.winner;
      push('Playoff history', `${_ffName(x.s.a)} and ${_ffName(x.s.b)} met in the ${g.year} playoffs (${g.playoff}). ${w?`<b>${currentTeamName(w)}</b> won by ${g.margin.toFixed(1)}.`:'It ended in a tie.'}`);
    });
  });
  safe(()=>{ // revenge: last meeting was a playoff elimination
    slate.map(s=>({s, g:s.m[s.m.length-1]})).filter(x=>x.g && x.g.playoff && x.g.winner).slice(0,2).forEach(x=>{
      const w = x.g.winner, l = w===x.s.a ? x.s.b : x.s.a;
      push('Playoff revenge', `Last time ${_ffName(w)} and ${_ffName(l)} played, in the ${x.g.year} playoffs (${x.g.playoff}), ${currentTeamName(w)} eliminated ${currentTeamName(l)}. ${currentTeamName(l)} gets another shot in Week ${nxt.week}.`);
    });
  });
  safe(()=>{ // season scoring comparison, widest gap on the slate
    const byOwner = {}; standings.forEach(r=>{ byOwner[r.owner] = r; });
    const rows = slate.filter(s=>byOwner[s.a] && byOwner[s.b]).map(s=>{
      const pa = byOwner[s.a].pf/byOwner[s.a].games, pb = byOwner[s.b].pf/byOwner[s.b].games;
      return {hi: pa>=pb?s.a:s.b, lo: pa>=pb?s.b:s.a, ph: Math.max(pa,pb), pl: Math.min(pa,pb)};
    }).sort((p,q)=>(q.ph-q.pl)-(p.ph-p.pl));
    if(rows.length){ const x = rows[0];
      push((x.ph-x.pl).toFixed(1), `${_ffName(x.hi)} averages <b>${x.ph.toFixed(1)}</b> points a game; ${_ffName(x.lo)} averages <b>${x.pl.toFixed(1)}</b>. That ${(x.ph-x.pl).toFixed(1)}-point gap is the widest on this week's slate.`); }
  });
  safe(()=>{ // luck check
    const byPf = standings.slice().sort((p,q)=>q.pf-p.pf); const pfRank = {}; byPf.forEach((r,i)=>{ pfRank[r.owner]=i+1; });
    const rec = {}; standings.forEach(r=>{ rec[r.owner] = r; });
    const rows = slate.filter(s=>rec[s.a] && rec[s.b]).map(s=>{
      const gap = o=>Math.abs(rec[o].rank-pfRank[o]);
      const lucky = gap(s.a)>=gap(s.b) ? s.a : s.b, other = lucky===s.a ? s.b : s.a;
      return {lucky, other, score: gap(s.a)+gap(s.b)};
    }).sort((p,q)=>q.score-p.score);
    if(rows.length && rows[0].score>=4){ const x = rows[0], A = rec[x.lucky], B = rec[x.other];
      push('Luck check', `${_ffName(x.lucky)} is <b>${A.w}&ndash;${A.l}</b> with the <b>${_ffOrd(pfRank[x.lucky])}</b>-best points total. Their Week ${nxt.week} opponent, ${_ffName(x.other)}, is <b>${B.w}&ndash;${B.l}</b> with the <b>${_ffOrd(pfRank[x.other])}</b>-best.`); }
  });

  // ---------- close games and margins ----------
  const seasonGames = games.filter(g=>g.year===year);
  const margin = g=>Math.abs(g.sA-g.sB);
  const fmtG = g=>{ const aw = g.sA>=g.sB; return `${currentTeamName(aw?g.oA:g.oB)} over ${currentTeamName(aw?g.oB:g.oA)}, ${Math.max(g.sA,g.sB).toFixed(2)} to ${Math.min(g.sA,g.sB).toFixed(2)}`; };
  let closestSeason = null;
  safe(()=>{
    closestSeason = seasonGames.slice().sort((a,b)=>margin(a)-margin(b))[0];
    if(closestSeason) push(margin(closestSeason).toFixed(2), `Closest game of ${year} so far: Week ${closestSeason.week}, <b>${fmtG(closestSeason)}</b>.`);
  });
  safe(()=>{
    const c = games.slice().sort((a,b)=>margin(a)-margin(b))[0];
    const pairInSlate = g=>slate.some(s=>(s.a===g.oA&&s.b===g.oB)||(s.a===g.oB&&s.b===g.oA));
    if(c && c!==closestSeason && (c.year===year || pairInSlate(c))) push(margin(c).toFixed(2), `Closest finish in league history: <b>${fmtG(c)}</b> (${c.year} ${c.playoff||'Wk '+c.week}), a margin of ${margin(c).toFixed(2)}${c.year===year?'':'. Those two meet again in Week '+nxt.week}.`);
  });
  safe(()=>{ // highest-scoring loss
    const losers = a=>a.filter(g=>g.sA!==g.sB).map(g=>({g, ls: g.sA>g.sB?g.sB:g.sA})).sort((p,q)=>q.ls-p.ls)[0];
    const all = losers(games);
    const pairIn = g=>slate.some(s=>(s.a===g.oA&&s.b===g.oB)||(s.a===g.oB&&s.b===g.oA));
    if(all && (all.g.year===year || pairIn(all.g))){ const g = all.g, aw = g.sA>g.sB, L = aw?g.oB:g.oA, W = aw?g.oA:g.oB;
      push(all.ls.toFixed(2), `Highest-scoring loss in league history: ${_ffName(L)} scored <b>${all.ls.toFixed(2)}</b> and still lost to ${currentTeamName(W)}'s ${Math.max(g.sA,g.sB).toFixed(2)} (${g.year} Wk ${g.week}).`); }
    const cur = losers(seasonGames);
    if(cur && (!all || cur.g!==all.g)){ const g = cur.g, aw = g.sA>g.sB, L = aw?g.oB:g.oA, W = aw?g.oA:g.oB;
      push(cur.ls.toFixed(2), `Highest-scoring loss of ${year}: ${_ffName(L)} put up <b>${cur.ls.toFixed(2)}</b> in Week ${g.week} and lost to ${currentTeamName(W)}'s ${Math.max(g.sA,g.sB).toFixed(2)}.`); }
  });
  safe(()=>{ // lowest-scoring win this season
    const w = seasonGames.filter(g=>g.sA!==g.sB && !(g.year===2024&&g.week===18)).map(g=>({g, ws: Math.max(g.sA,g.sB)})).sort((p,q)=>p.ws-q.ws)[0];
    const lw = computeLowestScoringWin();
    if(w && !(lw && lw.year===year && lw.week===w.g.week && Math.abs(lw.winnerScore-w.ws)<1e-9)){
      const g = w.g, aw = g.sA>g.sB; push(w.ws.toFixed(2), `Lowest winning score of ${year}: ${_ffName(aw?g.oA:g.oB)} beat ${currentTeamName(aw?g.oB:g.oA)} with just <b>${w.ws.toFixed(2)}</b> in Week ${g.week}.`); }
  });
  safe(()=>{ // a bench player who outscored the margin (last week)
    const wk = PLAYER_SCORES[year] && PLAYER_SCORES[year][String(lastW)];
    const wkObj = (MATCHUPS[year]||[]).find(w=>w.w===lastW);
    if(!wk || !wkObj) return;
    const cands = [];
    wkObj.g.forEach(([tA,sA,tB,sB])=>{
      if(sA===sB) return;
      const loser = sA<sB ? tA : tB, win = sA<sB ? tB : tA, m = Math.abs(sA-sB);
      const bench = (wk[loser]||[]).filter(p=>p.bench && p.pts>m).sort((a,b)=>b.pts-a.pts)[0];
      if(bench) cands.push({loser, win, m, bench});
    });
    cands.sort((a,b)=>(b.bench.pts-b.m)-(a.bench.pts-a.m)).slice(0,1).forEach(x=>{
      push('Swing', `<b>${nm(x.loser)}</b> lost to ${nm(x.win)} by <b>${x.m.toFixed(2)}</b> in Week ${lastW} with <b>${x.bench.name}</b> (${x.bench.pos}) on the bench for <b>${x.bench.pts.toFixed(1)}</b>.`);
    });
  });

  // ---------- the league this week ----------
  safe(()=>{
    if(!nxt.week || nxt.year!==year) return;
    const lines = oddsWeekLines(year, nxt.week); if(!lines.length) return;
    const tm = []; lines.forEach(l=>{ tm.push({o:l.oA, v:l.mA, opp:l.oB}); tm.push({o:l.oB, v:l.mB, opp:l.oA}); });
    tm.sort((a,b)=>b.v-a.v);
    const hi = tm[0], lo = tm[tm.length-1];
    push(hi.v.toFixed(1), `Highest projected score on the Week ${nxt.week} slate: ${_ffName(hi.o)} at <b>${hi.v.toFixed(1)}</b>. Lowest: ${_ffName(lo.o)} at <b>${lo.v.toFixed(1)}</b>.`);
    const bySpread = lines.slice().sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff));
    const big = bySpread[0], close = bySpread[bySpread.length-1];
    const fav = l=>l.favIsA?l.oA:l.oB, dog = l=>l.favIsA?l.oB:l.oA;
    push(Math.abs(big.diff).toFixed(1), `Biggest projected mismatch in Week ${nxt.week}: ${_ffName(fav(big))} is favored over ${_ffName(dog(big))} by <b>${Math.abs(big.diff).toFixed(1)}</b>. Closest: ${_ffName(fav(close))} over ${_ffName(dog(close))} by just <b>${Math.abs(close.diff).toFixed(1)}</b>.`);
  });
  safe(()=>{ // bye-week impact on last week's lineups
    if(!nxt.week || nxt.year!==year) return;
    const wk = PLAYER_SCORES[year] && PLAYER_SCORES[year][String(lastW)]; if(!wk) return;
    const byTeam = {}, qbMissing = [];
    Object.keys(wk).forEach(team=>{
      const o = ownerForTeam(year, team); if(!o || o==='rm2') return;
      wk[team].filter(p=>!p.bench).forEach(p=>{
        if(isOnByeWeek(year, nxt.week, p.name)){
          (byTeam[o] = byTeam[o]||[]).push(p);
          if(p.pos==='QB') qbMissing.push(o);
        }
      });
    });
    const total = Object.values(byTeam).reduce((a,l)=>a+l.length,0);
    if(qbMissing.length) push(`${qbMissing.length} QB`, `<b>${qbMissing.length} team${qbMissing.length===1?' is':'s are'}</b> missing a starting QB to the Week ${nxt.week} bye: ${qbMissing.map(currentTeamName).join(', ')}.`);
    const worst = Object.entries(byTeam).sort((a,b)=>b[1].length-a[1].length)[0];
    if(worst && worst[1].length>=2) push(`${worst[1].length}`, `${_ffName(worst[0])} has <b>${worst[1].length} of last week's starters</b> on bye in Week ${nxt.week} (${worst[1].map(p=>p.name).join(', ')}) &mdash; the most in the league. ${total} starters league-wide are off.`);
  });
  safe(()=>{ // same week in earlier seasons
    if(!nxt.week) return;
    const same = games.filter(g=>g.year<year && g.week===nxt.week && !g.playoff);
    if(!same.length) return;
    let best = null; same.forEach(g=>{ [[g.oA,g.sA,g.tA],[g.oB,g.sB,g.tB]].forEach(([o,s])=>{ if(o && (!best || s>best.s)) best = {o, s, year:g.year}; }); });
    const leagueMax = games.reduce((m,g)=>Math.max(m,g.sA,g.sB),0);
    const ago = year-best.year;
    push(best.s.toFixed(1), `${ago===1?'One year':ago+' years'} ago this week (${best.year} Wk ${nxt.week}), ${_ffName(best.o)} scored <b>${best.s.toFixed(2)}</b>, the highest score in any Week ${nxt.week}${Math.abs(best.s-leagueMax)<1e-9?' and still the league record':''}.`);
  });
  safe(()=>{ // career points milestones
    const tot = {}; games.forEach(g=>{ if(g.oA && g.oA!=='rm2') tot[g.oA]=(tot[g.oA]||0)+g.sA; if(g.oB && g.oB!=='rm2') tot[g.oB]=(tot[g.oB]||0)+g.sB; });
    Object.entries(tot).map(([o,v])=>{ const next = (Math.floor(v/1000)+1)*1000; return {o, v, next, need: next-v}; })
      .filter(x=>x.need<=300).sort((a,b)=>a.need-b.need).slice(0,2).forEach(x=>{
        push(x.need.toFixed(1), `${_ffName(x.o)} needs <b>${x.need.toFixed(1)}</b> points to pass <b>${x.next.toLocaleString('en-US')}</b> career points (${x.v.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})} so far).`);
      });
  });
  safe(()=>{ // active streaks
    const log = _ffOwnerLog();
    const best = {};
    [[100,'100'],[110,'110'],[120,'120']].forEach(([thr])=>{
      Object.entries(log).forEach(([o,arr])=>{
        const n = _ffActiveRun(arr, g=>g.pts>thr);
        if(n>=3 && (!best[thr] || n>best[thr].n)) best[thr] = {o, n, thr};
      });
    });
    const seen = new Set();
    Object.values(best).sort((a,b)=>b.thr-a.thr).filter(x=>{ if(seen.has(x.o)) return false; seen.add(x.o); return true; }).slice(0,2).forEach(x=>{
      push(`${x.n} straight`, `${_ffName(x.o)} has scored over <b>${x.thr}</b> in <b>${x.n} straight</b> weeks.`);
    });
    const ws = Object.entries(log).map(([o,arr])=>({o, n:_ffActiveRun(arr, g=>g.won)})).filter(x=>x.n>=3).sort((a,b)=>b.n-a.n)[0];
    if(ws) push(`W${ws.n}`, `${_ffName(ws.o)} carries the longest active winning streak in the league: <b>${ws.n} straight</b>.`);
    const ls = Object.entries(log).map(([o,arr])=>({o, n:_ffActiveRun(arr, g=>!g.won)})).filter(x=>x.n>=3).sort((a,b)=>b.n-a.n)[0];
    if(ls) push(`L${ls.n}`, `${_ffName(ls.o)} has dropped <b>${ls.n} straight</b>, the longest active losing streak.`);
  });

  // ---------- last week ----------
  const wkP = PLAYER_SCORES[year] && PLAYER_SCORES[year][String(lastW)];
  const wkM = (MATCHUPS[year]||[]).find(w=>w.w===lastW);
  safe(()=>{ // best and worst player
    if(!wkP) return;
    const starters = []; Object.entries(wkP).forEach(([team,list])=>list.forEach(p=>{ if(!p.bench) starters.push({...p, team}); }));
    const best = starters.slice().sort((a,b)=>b.pts-a.pts)[0];
    const worst = starters.filter(p=>['QB','RB','WR','TE'].includes(p.pos) && !isOnByeWeek(year, lastW, p.name)).sort((a,b)=>a.pts-b.pts)[0];
    if(best) push(best.pts.toFixed(1), `Top player of Week ${lastW}: <b>${best.name}</b> (${best.pos}) with <b>${best.pts.toFixed(1)}</b> for ${nm(best.team)}.`);
    if(worst) push(worst.pts.toFixed(1), `Worst starter of Week ${lastW}: <b>${worst.name}</b> (${worst.pos}) gave ${nm(worst.team)} just <b>${worst.pts.toFixed(1)}</b>.`);
  });
  safe(()=>{ // best/worst team, most/fewest points in a win or loss
    if(!wkM) return;
    const rows = []; wkM.g.forEach(([tA,sA,tB,sB])=>{ rows.push({t:tA,s:sA,o:tB,os:sB}); rows.push({t:tB,s:sB,o:tA,os:sA}); });
    const best = rows.slice().sort((a,b)=>b.s-a.s)[0], worst = rows.slice().sort((a,b)=>a.s-b.s)[0];
    push(best.s.toFixed(1), `Top team score of Week ${lastW}: <b>${nm(best.t)}</b> with <b>${best.s.toFixed(2)}</b>. Lowest: <b>${nm(worst.t)}</b> with <b>${worst.s.toFixed(2)}</b>.`);
    const losses = rows.filter(r=>r.s<r.os).sort((a,b)=>b.s-a.s)[0], wins = rows.filter(r=>r.s>r.os).sort((a,b)=>a.s-b.s)[0];
    if(losses && wins) push(losses.s.toFixed(1), `Week ${lastW}: <b>${nm(losses.t)}</b> scored the most points in a loss (<b>${losses.s.toFixed(2)}</b>, beaten by ${losses.os.toFixed(2)} from ${nm(losses.o)}), while <b>${nm(wins.t)}</b> won with the fewest (<b>${wins.s.toFixed(2)}</b>).`);
  });
  safe(()=>{ // bench regret and manager of the week
    if(!wkP || !wkM) return;
    const opt = {}; Object.entries(wkP).forEach(([team,list])=>{
      const byPos = {}; list.forEach(p=>{ (byPos[p.pos]=byPos[p.pos]||[]).push(p); });
      let actual=0, optimal=0;
      Object.values(byPos).forEach(pl=>{ const n = pl.filter(p=>!p.bench).length; if(!n) return;
        actual += pl.filter(p=>!p.bench).reduce((a,p)=>a+p.pts,0);
        optimal += pl.slice().sort((a,b)=>b.pts-a.pts).slice(0,n).reduce((a,p)=>a+p.pts,0); });
      opt[team] = {actual, optimal, left: optimal-actual};
    });
    const regrets = [];
    wkM.g.forEach(([tA,sA,tB,sB])=>{ [[tA,sA,tB,sB],[tB,sB,tA,sA]].forEach(([t,s,o,os])=>{
      if(opt[t] && s<os) regrets.push({t, o, left:opt[t].left, flips: opt[t].optimal>os, optimal:opt[t].optimal, os}); }); });
    const flip = regrets.filter(r=>r.flips).sort((a,b)=>b.left-a.left)[0];
    if(flip) push(flip.left.toFixed(1), `<b>${nm(flip.t)}</b> left <b>${flip.left.toFixed(1)}</b> points on the bench in Week ${lastW}. Their best possible lineup (${flip.optimal.toFixed(1)}) would have beaten the ${flip.os.toFixed(2)} from ${nm(flip.o)}.`);
    else { const top = Object.entries(opt).sort((a,b)=>b[1].left-a[1].left)[0]; if(top) push(top[1].left.toFixed(1), `<b>${nm(top[0])}</b> left the most on the bench in Week ${lastW}: <b>${top[1].left.toFixed(1)}</b> points.`); }
    const mgr = Object.entries(opt).sort((a,b)=>a[1].left-b[1].left)[0];
    if(mgr) push('Manager', `Manager of Week ${lastW}: <b>${nm(mgr[0])}</b>, whose lineup finished within <b>${mgr[1].left.toFixed(1)}</b> points of the best possible one${mgr[1].left<0.05?' (a perfect lineup)':''}.`);
  });
  safe(()=>{ // biggest upset by scoring average
    if(!wkM || lastW<2) return;
    const prior = {}; (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<lastW).forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{
      const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
      if(a){ prior[a]=prior[a]||{p:0,n:0}; prior[a].p+=sA; prior[a].n++; } if(b){ prior[b]=prior[b]||{p:0,n:0}; prior[b].p+=sB; prior[b].n++; } }));
    const avg = t=>{ const o = ownerForTeam(year,t); return o && prior[o] ? prior[o].p/prior[o].n : null; };
    const ups = []; wkM.g.forEach(([tA,sA,tB,sB])=>{ if(sA===sB) return; const w = sA>sB?tA:tB, l = sA>sB?tB:tA, ws = Math.max(sA,sB), ls = Math.min(sA,sB), aw = avg(w), al = avg(l);
      if(aw!=null && al!=null && al>aw) ups.push({w,l,ws,ls,aw,al,gap:al-aw}); });
    const u = ups.sort((a,b)=>b.gap-a.gap)[0];
    if(u) push(u.gap.toFixed(1), `Biggest upset of Week ${lastW}: <b>${nm(u.w)}</b> (averaging ${u.aw.toFixed(1)}) beat <b>${nm(u.l)}</b> (averaging ${u.al.toFixed(1)}), ${u.ws.toFixed(2)} to ${u.ls.toFixed(2)}. That's a ${u.gap.toFixed(1)}-point gap in scoring average.`);
  });
  safe(()=>{ // projection vs. actual, when ESPN's team projections are on file for last week
    const espn = oddsEspn(year, lastW); if(!espn || !espn.teams || !wkM) return;
    const rows = []; wkM.g.forEach(([tA,sA,tB,sB])=>{ [[tA,sA],[tB,sB]].forEach(([t,s])=>{ if(espn.teams[t]!=null) rows.push({t, s, proj:espn.teams[t], d:s-espn.teams[t]}); }); });
    if(rows.length<4) return;
    rows.sort((a,b)=>b.d-a.d);
    const hi = rows[0], lo = rows[rows.length-1];
    push(hi.d.toFixed(1), `Against ESPN's Week ${lastW} projections, <b>${nm(hi.t)}</b> beat the number by the most (<b>${hi.s.toFixed(1)}</b> vs. ${hi.proj.toFixed(1)} projected, +${hi.d.toFixed(1)}). <b>${nm(lo.t)}</b> missed by the most (${lo.s.toFixed(1)} vs. ${lo.proj.toFixed(1)}, ${lo.d.toFixed(1)}).`);
  });
  // ---------- last week in league context (records and rankings; shown only when notable) ----------
  // Regular season, all seasons on record, with 2024 Week 18 left out (starters sit that week).
  safe(()=>{
    if(!lastW) return;
    const reg = games.filter(g=>!g.playoff && !(g.year===2024 && g.week===18));
    const inLast = g=>g.year===year && g.week===lastW;
    const lastGames = reg.filter(inLast);
    if(!lastGames.length) return;
    const SINCE = 'since ' + Math.min(...Object.keys(MATCHUPS).map(Number));
    // rank of `v` among `vals` (1 = best by `dir`); ties share the better rank
    const rank = (vals, v, dir)=> 1 + vals.filter(x=> dir==='asc' ? x < v-1e-9 : x > v+1e-9).length;
    const ordWord = (n, dir)=> `${_ffOrd(n)}-${dir==='asc'?'lowest':'highest'}`;
    const tname = o=>currentTeamName(o);

    // ----- week-level table
    const byWeek = {};
    reg.forEach(g=>{ const k = g.year+'-'+g.week; (byWeek[k]=byWeek[k]||[]).push(g); });
    const weeks = Object.keys(byWeek).map(k=>{
      const gs = byWeek[k], sc = gs.flatMap(g=>[g.sA,g.sB]);
      return {year:gs[0].year, week:gs[0].week, n:gs.length,
        avg: sc.reduce((a,b)=>a+b,0)/sc.length,
        n100: sc.filter(x=>x>=100).length, teams: sc.length,
        blow: gs.filter(g=>margin(g)>=30).length, close: gs.filter(g=>margin(g)<5).length,
        under100: gs.filter(g=>g.sA<100 && g.sB<100).length, over130: gs.filter(g=>g.sA>130 && g.sB>130).length};
    }).sort((a,b)=>a.year-b.year||a.week-b.week);
    const cur = weeks.find(w=>w.year===year && w.week===lastW);
    const seasonWeeks = weeks.filter(w=>w.year===year);
    if(!cur) return;

    // 1 & 2: lowest / highest-scoring week
    ['asc','desc'].forEach(dir=>{
      const rAll = rank(weeks.map(w=>w.avg), cur.avg, dir), rSeason = rank(seasonWeeks.map(w=>w.avg), cur.avg, dir);
      const word = dir==='asc' ? 'lowest' : 'highest';
      if(rAll<=5){
        push(cur.avg.toFixed(1), `Week ${lastW} averaged <b>${cur.avg.toFixed(1)}</b> points per team, ${rAll===1?`the <b>${word}-scoring</b> regular-season week ${SINCE}`:`the <b>${ordWord(rAll,dir)}</b> of ${weeks.length} regular-season weeks ${SINCE}`}${rSeason===1&&seasonWeeks.length>=4?` and the ${word} of ${year}`:''}.`);
      } else if(rSeason<=2 && seasonWeeks.length>=4){
        push(cur.avg.toFixed(1), `Week ${lastW} averaged <b>${cur.avg.toFixed(1)}</b> per team, the <b>${rSeason===1?word:'2nd-'+word}</b>-scoring week of ${year} so far.`);
      }
    });

    // 4: scoring streak ending last week
    (()=>{
      const sw = seasonWeeks; let down = 0, up = 0;
      for(let i=sw.length-1;i>0;i--){ if(sw[i].avg < sw[i-1].avg) down++; else break; }
      for(let i=sw.length-1;i>0;i--){ if(sw[i].avg > sw[i-1].avg) up++; else break; }
      if(down>=3) push(`${down} straight`, `League scoring has <b>fallen ${down} weeks in a row</b>, from ${sw[sw.length-1-down].avg.toFixed(1)} in Week ${sw[sw.length-1-down].week} to ${cur.avg.toFixed(1)} in Week ${lastW}.`);
      if(up>=3) push(`${up} straight`, `League scoring has <b>risen ${up} weeks in a row</b>, from ${sw[sw.length-1-up].avg.toFixed(1)} in Week ${sw[sw.length-1-up].week} to ${cur.avg.toFixed(1)} in Week ${lastW}.`);
    })();

    // 5: blowouts / nail-biters in a week
    [['blow','decided by 30 or more'],['close','decided by under 5']].forEach(([k,txt])=>{
      const others = weeks.filter(w=>w!==cur).map(w=>w[k]), mx = Math.max(...others), seasonMx = Math.max(0,...seasonWeeks.filter(w=>w!==cur).map(w=>w[k]));
      if(cur[k]>=3 && cur[k]>mx) push(`${cur[k]}`, `Week ${lastW} had <b>${cur[k]} games ${txt}</b>, the most in any week ${SINCE}.`);
      else if(cur[k]>=3 && cur[k]===mx) push(`${cur[k]}`, `Week ${lastW} had <b>${cur[k]} games ${txt}</b>, tying the most in any week ${SINCE}.`);
      else if(cur[k]>=3 && cur[k]>seasonMx) push(`${cur[k]}`, `Week ${lastW} had <b>${cur[k]} games ${txt}</b>, the most of ${year} so far.`);
    });

    // 6: teams over 100 in a week
    (()=>{
      const o = weeks.filter(w=>w!==cur).map(w=>w.n100), lo = Math.min(...o), hi = Math.max(...o);
      if(cur.n100<lo) push(`${cur.n100}`, `Only <b>${cur.n100} of ${cur.teams}</b> teams reached 100 points in Week ${lastW}, the fewest in any week ${SINCE}.`);
      else if(cur.n100===lo && cur.n100<cur.teams*0.6) push(`${cur.n100}`, `Only <b>${cur.n100} of ${cur.teams}</b> teams reached 100 points in Week ${lastW}, tying the fewest in any week ${SINCE}.`);
      else if(cur.n100>hi) push(`${cur.n100}`, `<b>${cur.n100} of ${cur.teams}</b> teams topped 100 points in Week ${lastW}, the most in any week ${SINCE}.`);
    })();

    // team-game scores (8, 9)
    const teamScores = reg.flatMap(g=>[{s:g.sA, o:g.oA, g},{s:g.sB, o:g.oB, g}]).filter(x=>x.o);
    const lastTeam = teamScores.filter(x=>inLast(x.g)), seasonTeam = teamScores.filter(x=>x.g.year===year);
    const low = lastTeam.slice().sort((a,b)=>a.s-b.s)[0], high = lastTeam.slice().sort((a,b)=>b.s-a.s)[0];
    (()=>{ // 8: lowest team score
      const rAll = rank(teamScores.map(x=>x.s), low.s, 'asc'), rS = rank(seasonTeam.map(x=>x.s), low.s, 'asc');
      if(rAll<=5) push(low.s.toFixed(2), `${_ffName(low.o)} scored <b>${low.s.toFixed(2)}</b> in Week ${lastW}, ${rAll===1?`the lowest team score ${SINCE}`:`the <b>${ordWord(rAll,'asc')}</b> team score ${SINCE}`}${rS===1&&rAll!==1?` and the lowest of ${year}`:''}.`);
      else if(rS===1 && seasonWeeks.length>=4) push(low.s.toFixed(2), `${_ffName(low.o)}'s <b>${low.s.toFixed(2)}</b> in Week ${lastW} is the lowest team score of ${year} so far.`);
    })();
    (()=>{ // 9: highest team score
      const rAll = rank(teamScores.map(x=>x.s), high.s, 'desc'), rS = rank(seasonTeam.map(x=>x.s), high.s, 'desc');
      if(rAll<=10) push(high.s.toFixed(2), `${_ffName(high.o)} put up <b>${high.s.toFixed(2)}</b> in Week ${lastW}, the <b>${ordWord(rAll,'desc')}</b> team score ${SINCE}${rS===1?` and the best of ${year}`:''}.`);
      else if(rS<=2 && seasonWeeks.length>=4) push(high.s.toFixed(2), `${_ffName(high.o)}'s <b>${high.s.toFixed(2)}</b> in Week ${lastW} is the ${rS===1?'highest':'2nd-highest'} team score of ${year} so far.`);
    })();

    // 14: biggest blowout, 15: combined score extremes
    const lastDone = lastGames.filter(g=>g.sA!==g.sB);
    (()=>{
      const bo = lastDone.slice().sort((a,b)=>margin(b)-margin(a))[0]; if(!bo) return;
      const rAll = rank(reg.map(margin), margin(bo), 'desc'), rS = rank(reg.filter(g=>g.year===year).map(margin), margin(bo), 'desc');
      const w = bo.sA>bo.sB ? bo.oA : bo.oB, l = w===bo.oA ? bo.oB : bo.oA;
      if(rAll<=5) push(margin(bo).toFixed(1), `${_ffName(w)} beat ${_ffName(l)} by <b>${margin(bo).toFixed(1)}</b> in Week ${lastW}, the <b>${rAll===1?'biggest margin':ordWord(rAll,'desc')+' margin'}</b> ${SINCE}${rS===1&&rAll!==1?` and the biggest of ${year}`:''}.`);
      else if(rS<=2 && seasonWeeks.length>=4) push(margin(bo).toFixed(1), `${_ffName(w)}'s <b>${margin(bo).toFixed(1)}</b>-point win over ${_ffName(l)} in Week ${lastW} is the ${rS===1?'biggest':'2nd-biggest'} blowout of ${year} so far.`);
    })();
    ['desc','asc'].forEach(dir=>{
      const comb = g=>g.sA+g.sB;
      const pick = lastGames.slice().sort((a,b)=> dir==='desc' ? comb(b)-comb(a) : comb(a)-comb(b))[0]; if(!pick) return;
      const rAll = rank(reg.map(comb), comb(pick), dir), rS = rank(reg.filter(g=>g.year===year).map(comb), comb(pick), dir);
      const word = dir==='desc' ? 'highest' : 'lowest';
      const label = `${_ffName(pick.oA)} (${pick.sA.toFixed(2)}) and ${_ffName(pick.oB)} (${pick.sB.toFixed(2)})`;
      if(rAll<=5) push(comb(pick).toFixed(1), `${label} combined for <b>${comb(pick).toFixed(1)}</b> in Week ${lastW}, the <b>${rAll===1?word+' combined score':ordWord(rAll,dir)+' combined score'}</b> in a game ${SINCE}.`);
      else if(rS<=2 && seasonWeeks.length>=4) push(comb(pick).toFixed(1), `${label} combined for <b>${comb(pick).toFixed(1)}</b> in Week ${lastW}, the ${rS===1?word:'2nd-'+word} combined score of ${year} so far.`);
    });

    // 17: both teams under 100 / both over 130
    if(cur.under100>=2) push(`${cur.under100}`, `In <b>${cur.under100} games</b> in Week ${lastW}, neither team reached 100 points. That is ${cur.under100>Math.max(...weeks.filter(w=>w!==cur).map(w=>w.under100))?`more than any other week ${SINCE}`:`${seasonWeeks.reduce((a,w)=>a+(w===cur?0:w.under100),0)} such games in the other ${Math.max(0,seasonWeeks.length-1)} weeks of ${year}`}.`);
    if(cur.over130>=2) push(`${cur.over130}`, `In <b>${cur.over130} games</b> in Week ${lastW}, both teams scored over 130.`);
    else if(cur.over130===1 && cur.over130>Math.max(...weeks.filter(w=>w!==cur).map(w=>w.over130))) push('1', `Week ${lastW} had the first game ${SINCE} where both teams scored over 130.`);

    // 18: wins/losses extremes with all-time context (adds to the existing last-week fact)
    (()=>{
      const wins = lastDone.map(g=>({ws:Math.max(g.sA,g.sB), g})).sort((a,b)=>a.ws-b.ws)[0];
      const loss = lastDone.map(g=>({ls:Math.min(g.sA,g.sB), g})).sort((a,b)=>b.ls-a.ls)[0];
      if(!wins) return;
      const rW = rank(reg.filter(g=>g.sA!==g.sB).map(g=>Math.max(g.sA,g.sB)), wins.ws, 'asc');
      const rL = rank(reg.filter(g=>g.sA!==g.sB).map(g=>Math.min(g.sA,g.sB)), loss.ls, 'desc');
      if(rW<=5){ const g = wins.g, w = g.sA>g.sB?g.oA:g.oB;
        push(wins.ws.toFixed(2), `${_ffName(w)} won Week ${lastW} with just <b>${wins.ws.toFixed(2)}</b>, the <b>${rW===1?'lowest winning score':ordWord(rW,'asc')+' winning score'}</b> ${SINCE}.`); }
      if(rL<=5){ const g = loss.g, l = g.sA<g.sB?g.oA:g.oB, w = l===g.oA?g.oB:g.oA;
        push(loss.ls.toFixed(2), `${_ffName(l)} lost Week ${lastW} despite scoring <b>${loss.ls.toFixed(2)}</b> (to ${tname(w)}), the <b>${rL===1?'highest-scoring loss':ordWord(rL,'desc')+' losing score'}</b> ${SINCE}.`); }
    })();

    // 19: top individual player score
    (()=>{
      const wkP2 = PLAYER_SCORES[year] && PLAYER_SCORES[year][String(lastW)]; if(!wkP2) return;
      const all = [];
      Object.keys(PLAYER_SCORES).forEach(y=>Object.keys(PLAYER_SCORES[y]).forEach(w=>{
        if(+y===2024 && +w===18) return;
        Object.entries(PLAYER_SCORES[y][w]).forEach(([team,list])=>list.forEach(p=>{ if(!p.bench) all.push({...p, year:+y, week:+w, team}); }));
      }));
      const lastP = all.filter(p=>p.year===year && p.week===lastW).sort((a,b)=>b.pts-a.pts)[0]; if(!lastP) return;
      const rAll = rank(all.map(p=>p.pts), lastP.pts, 'desc'), rS = rank(all.filter(p=>p.year===year).map(p=>p.pts), lastP.pts, 'desc');
      if(rAll<=10) push(lastP.pts.toFixed(1), `<b>${lastP.name}</b> (${lastP.pos}) scored <b>${lastP.pts.toFixed(1)}</b> for ${nm(lastP.team)} in Week ${lastW}, the <b>${ordWord(rAll,'desc')}</b> starter score ${SINCE}${rS===1?` and the best of ${year}`:''}.`);
      else if(rS<=3 && seasonWeeks.length>=4) push(lastP.pts.toFixed(1), `<b>${lastP.name}</b>'s <b>${lastP.pts.toFixed(1)}</b> for ${nm(lastP.team)} in Week ${lastW} is the ${rS===1?'highest':_ffOrd(rS)+'-highest'} starter score of ${year} so far.`);
    })();
  });

  return out;
}

function computeFunFactPool(year){
  const pool = [];
  const push = (value, label) => { if(value!=null && label) pool.push({value, label}); };
  const safe = fn => { try{ return fn(); }catch(e){ return null; } };
  // Relevance filter: a historical fact only goes in the rotation when it ties to now --
  // it happened this season, or it is about two teams meeting in the upcoming week.
  const _nx = nextUnplayedWeek();
  const slatePairs = new Set((_nx.week && _nx.year===year ? _nx.games : []).map(([a,b])=>{
    const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b);
    return (oa && ob) ? [currentTeamName(oa), currentTeamName(ob)].map(n=>n.toLowerCase()).sort().join('|') : null; }).filter(Boolean));
  const inSlate = (n1, n2)=> slatePairs.has([String(n1), String(n2)].map(n=>n.toLowerCase()).sort().join('|'));

  safe(()=>{
    const x = computeCloseHighScoringGames(5, 200).filter(g=>g.year===year)[0];
    if(x) push(`${x.combined}`, `<b>${x.tA} ${x.sA} &ndash; ${x.sB} ${x.tB}</b> (${x.year} Wk${x.week}) combined for <b>${x.combined} points</b> in a game decided by just ${x.margin}.`);
  });
  safe(()=>{
    const x = computeShootouts().filter(g=>g.year===year);
    if(x.length) push('150+', `<b>${x[0].tA} ${x[0].sA} &ndash; ${x[0].sB} ${x[0].tB}</b> (Wk${x[0].week}) is the game this season where both teams cleared <b>150 points</b>.`);
  });
  safe(()=>{
    const x = computeSlugfests().filter(g=>g.year===year);
    if(x.length) push('<80', `<b>${x[0].tA} ${x[0].sA} &ndash; ${x[0].sB} ${x[0].tB}</b> (Wk${x[0].week}) is the game this season where both teams stayed under <b>80 points</b>.`);
  });
  safe(()=>{
    const x = computeClosestRematchPair().find(p=>inSlate(p.teamA,p.teamB));
    if(x) push(`${x.avgMargin}`, `<b>${x.teamA} vs. ${x.teamB}</b> meet this week in the league's closest rivalry &mdash; ${x.meetings} meetings decided by an average of <b>${x.avgMargin} points</b>.`);
  });
  safe(()=>{
    // Best qualifying outlier PER POSITION (not just the single loudest result
    // overall) -- K/D-ST/TE naturally post the most extreme percentage swings
    // since they're driven by one player, so taking only the global top result
    // would crowd out QB/RB/WR every time. This way every position gets a fair
    // shot at showing up in the fun-fact rotation.
    const all = computePositionVsOpponentOutliers();
    ['QB','RB','WR','TE','K','D/ST'].forEach(pos=>{
      const x = all.find(r=>r.pos===pos && r.pctVsOthers>0 && inSlate(r.team, r.opponent));
      if(x) push(`+${x.pctVsOthers}%`, `<b>${x.team}'s ${x.pos}</b> production runs <b>${x.pctVsOthers}% hotter</b> against ${x.opponent} (${x.vsOppAvg}/gm) than against everyone else (${x.vsOthersAvg}/gm) across their ${x.meetings} meetings &mdash; ${x.pctVsLeague}% above the league average at that position.`);
    });
  });
  safe(()=>{
    const x = computeSameScriptRepeats().find(r=>inSlate(r.winner, r.loser));
    if(x) push(`${x.curMargin}`, `<b>${x.winner}</b> beat <b>${x.loser}</b> by almost the same margin twice in a row (${x.prevYear} Wk${x.prevWeek}: ${x.prevMargin}, then ${x.curYear} Wk${x.curWeek}: <b>${x.curMargin}</b>).`);
  });
  safe(()=>{
    const x = computeRosterChurn(year)[0];
    if(x) push(`${x.pct}%`, `<b>${x.team}</b> has already replaced <b>${x.pct}%</b> of its Week 1 starting lineup this season.`);
  });
  safe(()=>{
    const x = computeNeverBeaten().find(r=>inSlate(r.winner, r.loser));
    if(x) push(`0&ndash;${x.tries}`, `<b>${x.loser}</b> is still winless all&#8209;time against <b>${x.winner}</b> (<b>0&ndash;${x.tries}</b>), and they play this week.`);
  });
  safe(()=>{
    const x = computeFirstTimeMatchupsThisWeek(year)[0];
    if(x) push('1st meeting', `<b>${x.teamA}</b> and <b>${x.teamB}</b> play each other for the very first time this week (Week ${x.week}).`);
  });
  safe(()=>{
    const x = computeRevengeGames(year)[0];
    if(x) push('Revenge game', `<b>${x.seeker}</b> lost to <b>${x.opponent}</b> last time out (${x.lastYear} Wk${x.lastWeek}, by ${x.lastMargin}) and gets another shot this week.`);
  });
  safe(()=>{
    const x = computeLowestScoringWin();
    if(x && x.year===year) push(`${x.winnerScore}`, `The lowest score to ever win a game is <b>${x.winnerScore}</b>, by <b>${x.winner}</b> over ${x.loser} (${x.year} Wk${x.week}).`);
  });
  safe(()=>{
    const x = computeBigScoringWins(120, year)[0];
    if(x) push(`${x.count}`, `<b>${x.team}</b> has <b>${x.count} win${x.count===1?'':'s'} of 120+ points</b> this season &mdash; the most in the league.`);
  });
  safe(()=>{
    const x = computeMostLeadChanges(year)[0];
    if(x) push(`${x.rankChanges}`, `<b>${x.team}'s</b> standings rank has moved <b>${x.rankChanges} times</b> this season, more than anyone else.`);
  });
  safe(()=>{
    const x = computePlayoffImplicationGames(year)[0];
    if(x) push(`Wk ${x.week}`, `<b>${x.teamA}</b> (#${x.rankA}) vs. <b>${x.teamB}</b> (#${x.rankB}) in Week ${x.week} carries the most combined playoff stakes left on the schedule.`);
  });

  safe(()=>{ computeWeekFunFacts(year).forEach(f=>pool.push(f)); });

  return pool;
}

function pickRandomFunFacts(pool, n=5){
  const shuffled = [...pool].sort(()=>Math.random()-0.5);
  return shuffled.slice(0, n);
}

// Queue-based draw used by the Dashboard's "Interesting This Week" card so
// clicking through for more never repeats a fact until the whole pool has
// been seen once -- a plain re-shuffle-and-slice (like pickRandomFunFacts
// above, still used elsewhere) can hand back the same fact you just saw.
// The queue is page-lifetime state (reset on reload), not persisted.
let _funFactQueue = [];
function drawFunFacts(year, n=5){
  if(_funFactQueue.length < n){
    const pool = computeFunFactPool(year);
    const shuffled = [...pool].sort(()=>Math.random()-0.5);
    _funFactQueue = _funFactQueue.concat(shuffled);
  }
  const batch = _funFactQueue.slice(0, n);
  _funFactQueue = _funFactQueue.slice(n);
  return batch;
}
// Re-renders just the fact list in place (click handler for the "Show Me
// More" button) so the rest of the Dashboard doesn't re-render/scroll.
function cycleFunFacts(){
  const years = Object.keys(MATCHUPS).map(Number);
  if(!years.length) return;
  const year = Math.max(...years);
  const body = document.getElementById('funFactsBody');
  if(body) body.innerHTML = renderFunFactsHtml(drawFunFacts(year, 5));
}

function renderFunFactsHtml(facts){
  if(!facts.length) return `<p class="note">Not enough data yet for a fun fact.</p>`;
  return `<div style="display:flex;flex-direction:column;gap:9px">
    ${facts.map(f=>`
      <div style="display:flex;gap:9px;align-items:baseline">
        <span style="flex-shrink:0;line-height:1;color:var(--gold-deep);font-size:14px">&bull;</span>
        <span style="font-size:12.5px;line-height:1.4">${f.label}</span>
      </div>`).join("")}
  </div>`;
}

// ---- Dashboard: "Season Snapshot" tiles -------------------------------------
// A second KPI band in different formats from the number-pair tiles above:
// leader cards (a team + a figure), a progress ring, a weekly sparkline, a split
// bar (East vs West) and a score histogram. Regular season only.
function computeSeasonSnapshot(year){
  const regWeeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  if(!regWeeks.length) return null;
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);
  const power = computePowerRankingsV2(year);
  const totalWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).length || regWeeks.length;
  const byPf = standings.slice().sort((a,b)=>b.pf-a.pf)[0];
  const recentSet = new Set(regWeeks.slice(-4).map(w=>w.w));
  const rSum = {}, rCnt = {};
  regWeeks.forEach(w=>{ if(!recentSet.has(w.w)) return; w.g.forEach(([tA,sA,tB,sB])=>{
    const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(a){ rSum[a]=(rSum[a]||0)+sA; rCnt[a]=(rCnt[a]||0)+1; }
    if(b){ rSum[b]=(rSum[b]||0)+sB; rCnt[b]=(rCnt[b]||0)+1; }
  }); });
  const recentN = recentSet.size;
  const byPfRecent = standings.map(r=>({owner:r.owner, avg: rCnt[r.owner] ? rSum[r.owner]/rCnt[r.owner] : r.pf/r.games}))
    .sort((a,b)=>b.avg-a.avg)[0];
  const byRec = standings.slice().sort((a,b)=>b.pct-a.pct || b.pf-a.pf)[0];
  const hot = power.slice().sort((a,b)=>b.recentAvg-a.recentAvg)[0];
  const luck = standings.map(r=>({id:r.owner, lr:luckRating(r.owner, year)})).filter(x=>x.lr && x.lr.luck!=null)
    .sort((a,b)=>b.lr.luck-a.lr.luck);
  // weekly league average scoring
  const weekAvg = regWeeks.map(w=>{
    const s = w.g.flatMap(g=>[g[1],g[3]]);
    return {w:w.w, avg:s.reduce((a,b)=>a+b,0)/s.length};
  });
  const allScores = regWeeks.flatMap(w=>w.g.flatMap(g=>[g[1],g[3]]));
  const seasonAvg = allScores.reduce((a,b)=>a+b,0)/allScores.length;
  // East vs West
  const divNames = Object.keys(CURRENT_DIVISIONS);
  const divOf = {}; divNames.forEach(d=>CURRENT_DIVISIONS[d].forEach(id=>{ divOf[id]=d; }));
  const cross = {}; divNames.forEach(d=>{ cross[d]=0; });
  let crossGames = 0; const divPts = {}, divN = {};
  divNames.forEach(d=>{ divPts[d]=0; divN[d]=0; });
  regWeeks.forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{
    const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(divOf[a]){ divPts[divOf[a]]+=sA; divN[divOf[a]]++; }
    if(divOf[b]){ divPts[divOf[b]]+=sB; divN[divOf[b]]++; }
    if(divOf[a] && divOf[b] && divOf[a]!==divOf[b]){
      crossGames++; cross[sA>sB?divOf[a]:divOf[b]]++;
    }
  }));
  // histogram
  const lo = Math.floor(Math.min(...allScores)/10)*10, hi = Math.floor(Math.max(...allScores)/10)*10;
  const step = Math.max(10, Math.ceil((hi-lo+10)/10/10)*10);
  const buckets = [];
  for(let s=lo; s<=hi; s+=step) buckets.push({from:s, n:0});
  allScores.forEach(v=>{ const i = Math.min(buckets.length-1, Math.floor((v-lo)/step)); buckets[i].n++; });
  const sorted = allScores.slice().sort((a,b)=>a-b);
  const median = sorted[Math.floor(sorted.length/2)];
  return {year, standings, played:regWeeks.length, totalWeeks, byPf, byPfRecent, recentN, byRec, hot, luck, weekAvg, seasonAvg,
          divNames, cross, crossGames, divPts, divN, buckets, step, median, n:allScores.length};
}

function buildSeasonSnapshotParts(year){
  const s = computeSeasonSnapshot(year);
  if(!s) return null;
  const lbl = (txt, icon)=>`<div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--muted);margin-bottom:6px">${iconSvg(icon,12)}${txt}</div>`;
  const leader = (txt, icon, id, big, sub)=>`
    <div class="card" style="padding:9px 12px">
      ${lbl(txt, icon)}
      <div style="font-family:var(--font-display);font-weight:800;font-size:15px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${currentTeamName(id)}</div>
      <div style="display:flex;align-items:baseline;gap:8px;margin-top:3px">
        <span style="font-family:var(--font-display);font-weight:900;font-size:19px;line-height:1;color:var(--gold-deep)">${big}</span>
        <span class="note" style="font-size:10.5px">${sub}</span>
      </div>
    </div>`;
  const best = s.luck.length ? s.luck[0] : null, worst = s.luck.length ? s.luck[s.luck.length-1] : null;
  const leaders = `
    ${leader('PF Leader','chart', s.byPf.owner, s.byPf.pf.toFixed(1), `total points for, ${s.year}`)}
    ${leader('Hottest Team','odds', s.hot.owner, s.hot.recentAvg.toFixed(1), `last 3 games &middot; season ${(()=>{const r=s.standings.find(x=>x.owner===s.hot.owner);return r?(r.pf/r.games).toFixed(1):'&mdash;'})()}`)}
    ${best ? leader('Luckiest Team','star', best.id, (best.lr.luck>0?'+':'')+best.lr.luck.toFixed(1), `wins over expected`) : ''}`;

  // progress ring
  const pct = s.played/s.totalWeeks, R = 26, C = 2*Math.PI*R;
  const ring = `<div class="card" style="padding:9px 12px">
    ${lbl('Season Progress','schedule')}
    <div style="display:flex;align-items:center;gap:12px">
      <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label="${s.played} of ${s.totalWeeks} regular-season weeks played">
        <circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--line)" stroke-width="7"/>
        <circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--gold-deep)" stroke-width="7" stroke-linecap="round"
          stroke-dasharray="${(C*pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 32 32)"/>
        <text x="32" y="36" text-anchor="middle" font-family="var(--font-display)" font-weight="900" font-size="14" fill="currentColor">${Math.round(pct*100)}%</text>
      </svg>
      <div>
        <div style="font-family:var(--font-display);font-weight:900;font-size:19px;line-height:1">Wk ${s.played}<span style="color:var(--muted);font-size:13px"> of ${s.totalWeeks}</span></div>
        <div class="note" style="font-size:10.5px;margin-top:3px">${s.totalWeeks-s.played} regular-season weeks left</div>
      </div>
    </div>
  </div>`;

  // sparkline
  const W=Math.max(260, Math.min(1000, (window.innerWidth||1000)-250)), H=112, padX=26, padT=22, padB=40;
  const vals = s.weekAvg.map(x=>x.avg);
  const vmin = Math.min(...vals, s.seasonAvg), vmax = Math.max(...vals, s.seasonAvg), span = (vmax-vmin)||1;
  const px = i=> vals.length>1 ? padX + i*(W-2*padX)/(vals.length-1) : W/2;
  const py = v=> padT + (1-(v-vmin)/span)*(H-padT-padB);
  const axisY = H-18;
  const pts = vals.map((v,i)=>`${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  const last = vals[vals.length-1], prev = vals.length>1 ? vals[vals.length-2] : null;
  const d = prev==null ? null : last-prev;
  const avgY = py(s.seasonAvg).toFixed(1);
  const spark = `<div class="card" style="padding:9px 12px">
    ${lbl('League Scoring by Week','timeline')}
    <div style="display:flex;align-items:center;gap:12px">
      <svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="League average score by week" style="flex:1;min-width:0;overflow:visible;font-family:var(--font-body,inherit)">
        <line x1="${padX-10}" x2="${W-padX+10}" y1="${avgY}" y2="${avgY}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="4 4" opacity=".55"/>
        <text x="${W-padX+10}" y="${(+avgY-4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--muted)">season avg ${s.seasonAvg.toFixed(1)}</text>
        ${vals.map((v,i)=>`<line x1="${px(i).toFixed(1)}" x2="${px(i).toFixed(1)}" y1="${py(v).toFixed(1)}" y2="${axisY-6}" stroke="var(--line)" stroke-width="1"/>`).join('')}
        <polyline points="${pts}" fill="none" stroke="var(--gold-deep)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
        ${vals.map((v,i)=>{ const isLast = i===vals.length-1; return `<circle cx="${px(i).toFixed(1)}" cy="${py(v).toFixed(1)}" r="${isLast?4.6:3.6}" fill="${isLast?'var(--gold-deep)':'var(--panel)'}" stroke="var(--gold-deep)" stroke-width="1.8"><title>Week ${s.weekAvg[i].w}: ${v.toFixed(1)}</title></circle>
          <text x="${px(i).toFixed(1)}" y="${(py(v)-9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="${isLast?800:700}" fill="currentColor">${v.toFixed(1)}</text>
          <text x="${px(i).toFixed(1)}" y="${H-4}" text-anchor="middle" font-size="10.5" font-weight="700" letter-spacing=".03em" fill="var(--muted)">WK ${s.weekAvg[i].w}</text>`; }).join('')}
      </svg>
      <div style="flex:none;text-align:right">
        <div style="font-family:var(--font-display);font-weight:900;font-size:19px;line-height:1">${last.toFixed(1)}</div>
        <div style="font-size:10.5px;font-weight:700;color:${d==null?'var(--muted)':d>=0?'var(--green)':'var(--red)'}">${d==null?'&nbsp;':(d>=0?'&#9650; +':'&#9660; ')+d.toFixed(1)+' vs wk '+s.weekAvg[s.weekAvg.length-2].w}</div>
      </div>
    </div>
    <p class="note" style="margin-top:4px;font-size:10.5px">average team score in each regular-season week</p>
  </div>`;

  // East vs West split bar
  const [dA, dB] = s.divNames;
  let split = '';
  if(dA && dB){
    const wA = s.cross[dA], wB = s.cross[dB], tot = Math.max(1, s.crossGames);
    const ppgA = s.divN[dA] ? s.divPts[dA]/s.divN[dA] : 0, ppgB = s.divN[dB] ? s.divPts[dB]/s.divN[dB] : 0;
    split = `<div class="card" style="padding:9px 12px">
      ${lbl(`${dA} vs ${dB}`,'grid')}
      <div style="display:flex;justify-content:space-between;align-items:baseline;font-family:var(--font-display);font-weight:900;font-size:19px;line-height:1">
        <span>${dA} <span style="font-size:24px">${wA}</span></span><span style="color:var(--muted)"><span style="font-size:24px">${wB}</span> ${dB}</span>
      </div>
      <div style="display:flex;height:10px;border-radius:5px;overflow:hidden;margin:6px 0 4px" role="img" aria-label="${dA} ${wA} wins, ${dB} ${wB} wins in cross-division games">
        <div style="width:${wA/tot*100}%;background:var(--gold-deep)"></div>
        <div style="flex:1;background:var(--ink-soft,#6b6b6b);opacity:.55"></div>
      </div>
      <p class="note" style="margin-top:4px;font-size:10.5px">wins in games between the two divisions (${s.crossGames} games) &middot; PPG ${ppgA.toFixed(1)} vs ${ppgB.toFixed(1)}</p>
    </div>`;
  }

  // histogram
  const maxN = Math.max(...s.buckets.map(b=>b.n));
  const medBucket = Math.min(s.buckets.length-1, Math.floor((s.median-s.buckets[0].from)/s.step));
  const hist = `<div class="card" style="padding:9px 12px">
    ${lbl('Score Distribution','sos')}
    <div style="display:flex;align-items:flex-end;gap:3px;height:44px" role="img" aria-label="Histogram of all team scores this season">
      ${s.buckets.map((b,i)=>`<div title="${b.from}&ndash;${b.from+s.step-1}: ${b.n} scores" style="flex:1;height:${Math.max(4,b.n/maxN*100)}%;background:${i===medBucket?'var(--gold-deep)':'var(--line)'};border-radius:2px 2px 0 0"></div>`).join('')}
    </div>
    <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted);margin-top:3px"><span>${s.buckets[0].from}</span><span>${s.buckets[s.buckets.length-1].from}+</span></div>
    <p class="note" style="margin-top:2px;font-size:10.5px">${s.n} scores &middot; median ${s.median.toFixed(1)} (gold bar)</p>
  </div>`;

  return {leaders, ring, spark, split, hist};
}

// ---- Dashboard: mixed-format panels ------------------------------------------
// Stat rows, a donut, a range-column chart, ranked bars, a diverging bar chart,
// a three-bucket bar list and two small data tables. All inline SVG/HTML so they
// render without the charting library. Regular season only.
const DASH_POS_COLORS = {QB:'#b8892b', RB:'#2e7d4f', WR:'#3b6ea8', TE:'#7a5ca8', FLEX:'#d97a2b', K:'#a83b3b', 'D/ST':'#6b6b6b'};

function computeDashboardPanels(year){
  const regWeeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  if(!regWeeks.length) return null;
  const totalWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).length || regWeeks.length;
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);
  const games = regWeeks.flatMap(w=>w.g.map(([tA,sA,tB,sB])=>({week:w.w, tA, sA, tB, sB,
    oA:ownerForTeam(year,tA), oB:ownerForTeam(year,tB), margin:Math.abs(sA-sB)})));
  // points by position (starters only)
  const pos = {QB:0,RB:0,WR:0,TE:0,FLEX:0,K:0,'D/ST':0};
  const weekSet = new Set(regWeeks.map(w=>String(w.w)));
  const ps = PLAYER_SCORES[year] || {};
  Object.keys(ps).forEach(wk=>{
    if(!weekSet.has(wk)) return;
    Object.values(ps[wk]).forEach(list=>list.forEach(p=>{
      // FLEX starters (lineup slot 23) are counted on their own, not under their natural position
      const key = p.slotId===23 ? 'FLEX' : p.pos;
      if(!p.bench && key in pos) pos[key]+=p.pts;
    }));
  });
  const ppg = standings.map(r=>({id:r.owner, v:r.pf/r.games})).sort((a,b)=>b.v-a.v);
  const luck = standings.map(r=>{ const lr = luckRating(r.owner, year); return {id:r.owner, v:lr&&lr.luck!=null?lr.luck:0}; })
    .sort((a,b)=>b.v-a.v);
  const close = games.filter(g=>g.margin<10).length, mid = games.filter(g=>g.margin>=10&&g.margin<30).length, blow = games.filter(g=>g.margin>=30).length;
  const scores = games.flatMap(g=>[{week:g.week, team:g.tA, owner:g.oA, pts:g.sA, opp:g.tB, won:g.sA>g.sB},
                                    {week:g.week, team:g.tB, owner:g.oB, pts:g.sB, opp:g.tA, won:g.sB>g.sA}]);
  const recentWeeks = new Set(regWeeks.slice(-4).map(w=>w.w));
  const ppgRecent = standings.map(r=>{
    const mine = scores.filter(x=>x.owner===r.owner && recentWeeks.has(x.week));
    return {id:r.owner, v: mine.length ? mine.reduce((a,x)=>a+x.pts,0)/mine.length : r.pf/r.games};
  }).sort((a,b)=>b.v-a.v);
  const top = scores.slice().sort((a,b)=>b.pts-a.pts).slice(0,5);
  const closest = games.slice().sort((a,b)=>a.margin-b.margin).slice(0,5);
  const over120 = ppgRecent.filter(x=>x.v>=120).length;
  const topPF = standings.slice().sort((a,b)=>b.pf-a.pf).slice(0,3).map(r=>({id:r.owner, v:r.pf}));
  const topPA = standings.slice().sort((a,b)=>b.pa-a.pa).slice(0,3).map(r=>({id:r.owner, v:r.pa}));
  return {year, played:regWeeks.length, totalWeeks, pos, ppg, ppgRecent, recentN:recentWeeks.size, luck, close, mid, blow, n:games.length, top, closest, over120, topPF, topPA, teams:ppg.length};
}

function buildDashboardPanelParts(year){
  const d = computeDashboardPanels(year);
  if(!d) return null;
  const panel = (title, icon, edge, body, extra, sub)=>`<div class="card dash-panel" style="padding:10px 14px;${extra||''}">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted);margin-bottom:${sub?2:8}px">${iconSvg(icon,12)}${title}</div>${sub?`<p class="note" style="font-size:10.5px;margin:0 0 8px">${sub}</p>`:''}${body}</div>`;
  const rowStat = (label, big, word, color)=>`<div style="display:flex;align-items:baseline;gap:10px;padding:7px 0;border-bottom:1px solid var(--line)">
      <span style="flex:1;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)">${label}</span>
      <span style="font-family:var(--font-display);font-weight:900;font-size:22px;line-height:1;color:${color}">${big}</span>
      <span style="width:118px;font-size:11px;line-height:1.25;color:var(--muted)">${word}</span></div>`;

  // 1) overall status stat rows
  const status = rowStat('Season progress', Math.round(d.played/d.totalWeeks*100)+'%', `complete (week ${d.played} of ${d.totalWeeks})`, 'var(--gold-deep)')
    + rowStat('120+ club', `${d.over120}<span style="font-size:13px;color:var(--muted)"> of ${d.teams}</span>`, `teams averaging 120+ over their last ${d.recentN} games`, 'var(--red)');

  // 2) donut: points by position
  const posTot = Object.values(d.pos).reduce((a,b)=>a+b,0)||1, R=44, C=2*Math.PI*R;
  let off = 0;
  const arcs = Object.keys(d.pos).map(k=>{
    const frac = d.pos[k]/posTot, len = C*frac;
    const el = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${DASH_POS_COLORS[k]}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C-len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 60 60)"><title>${k}: ${(frac*100).toFixed(1)}%</title></circle>`;
    off += len; return el;
  }).join('');
  const donut = `<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="Share of starter points by position" style="flex:none">${arcs}
      <text x="60" y="58" text-anchor="middle" font-family="var(--font-display)" font-weight="900" font-size="15" fill="currentColor">${Math.round(posTot).toLocaleString()}</text>
      <text x="60" y="72" text-anchor="middle" font-size="8" fill="var(--muted)">starter pts</text></svg>
    <div style="display:grid;grid-template-columns:auto auto;gap:3px 12px;font-size:11.5px">
      ${Object.keys(d.pos).map(k=>`<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${DASH_POS_COLORS[k]};margin-right:5px"></span>${k}</span><b>${(d.pos[k]/posTot*100).toFixed(1)}%</b>`).join('')}
    </div></div>`;

  // 4) ranked horizontal bars: scoring leaders
  const rawMax = Math.max(...d.ppgRecent.map(x=>x.v)), rawMin = Math.min(...d.ppgRecent.map(x=>x.v));
  // Fixed 80-150 scale so the chart reads the same week to week; the range only
  // widens (in steps of 10) when someone falls below 80 or goes above 150.
  const minP = Math.min(80, Math.floor(rawMin/10)*10), maxP = Math.max(150, Math.ceil(rawMax/10)*10);
  const ticks = []; for(let t=minP; t<=maxP; t+=10) ticks.push(t);
  const frac = v => (v-minP)/(maxP-minP);
  const bars = d.ppgRecent.map(x=>`<div style="display:flex;align-items:center;gap:6px;font-size:11px;margin:2px 0">
      <span style="width:104px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${currentTeamName(x.id)}</span>
      <div style="flex:1;height:9px;background:var(--panel2);border-radius:4px;overflow:hidden"><div class="anim-bar" style="width:${(frac(x.v)*100).toFixed(1)}%;height:100%;background:${ownerColor(x.id)}"></div></div>
      <b style="width:38px;text-align:right">${x.v.toFixed(1)}</b></div>`).join('')
    + `<div style="position:relative;height:14px;margin:3px 44px 0 110px;border-top:1px solid var(--line)">${ticks.map(t=>`<span style="position:absolute;top:2px;left:${(frac(t)*100).toFixed(2)}%;transform:translateX(-50%);font-size:9px;line-height:1;color:var(--muted)">${t}</span>`).join('')}</div>`;
  const barGrid = `<div style="position:relative">${ticks.map(t=>`<span style="position:absolute;top:0;bottom:17px;left:calc(110px + (100% - 154px)*${frac(t).toFixed(4)});border-left:1px dotted var(--line);opacity:.8;pointer-events:none"></span>`).join('')}${bars}</div>`;

  // 5) diverging bars: luck
  const maxL = Math.max(1, ...d.luck.map(x=>Math.abs(x.v)));
  const lbars = d.luck.map(x=>{
    const pct = Math.abs(x.v)/maxL*50;
    return `<div style="display:flex;align-items:center;gap:6px;font-size:11px;margin:2px 0;${Math.abs(x.v)<0.05?'opacity:.55':''}">
      <span style="width:104px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${currentTeamName(x.id)}</span>
      <div style="flex:1;position:relative;height:9px"><div style="position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--muted);opacity:.5"></div>
        <div style="position:absolute;top:0;height:100%;border-radius:3px;background:${x.v>=0?'var(--green)':'var(--red)'};${x.v>=0?`left:50%;width:${pct}%`:`right:50%;width:${pct}%`}"></div></div>
      <b style="width:34px;text-align:right;color:${x.v>=0?'var(--green)':'var(--red)'}">${x.v>=0?'+':''}${x.v.toFixed(1)}</b></div>`;
  }).join('');

  // 6) three-bucket bar list: game margins
  const mx = Math.max(d.close, d.mid, d.blow, 1);
  const bucket = (label, n, color)=>`<div style="display:flex;align-items:center;gap:8px;font-size:11px;margin:7px 0">
      <span style="width:74px;color:var(--muted);text-transform:uppercase;letter-spacing:.03em;font-size:10px;font-weight:700">${label}</span>
      <div style="flex:1;height:16px;background:var(--panel2);border-radius:3px;overflow:hidden"><div style="width:${n/mx*100}%;height:100%;background:${color}"></div></div>
      <b style="width:62px;text-align:right">${n} <span style="font-weight:400;color:var(--muted)">(${Math.round(n/Math.max(d.n,1)*100)}%)</span></b></div>`;
  const margins = `<div style="font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:10px 0 0">Game margins</div>`
    + bucket('Under 10', d.close, 'var(--green)') + bucket('10 to 30', d.mid, 'var(--gold)') + bucket('30 and up', d.blow, 'var(--red)')
    + `<p class="note" style="font-size:10.5px;margin-top:6px">${d.n} games played</p>`;
  // top 3 in points for / points against
  const topList = (title, rows)=>`<div style="flex:1;min-width:130px"><div style="font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-bottom:4px">${title}</div>`
    + rows.map((x,i)=>`<div style="display:flex;align-items:baseline;gap:6px;padding:5px 0;border-bottom:1px solid var(--line);font-size:12px">
        <span style="width:14px;font-family:var(--font-display);font-weight:800;color:var(--gold-deep)">${i+1}</span>
        <span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700">${currentTeamName(x.id)}</span>
        <b style="font-variant-numeric:tabular-nums">${x.v.toFixed(1)}</b></div>`).join('') + `</div>`;
  const pfpa = `<div style="display:flex;gap:16px;flex-wrap:wrap">${topList('Most points for', d.topPF)}${topList('Most points against', d.topPA)}</div>`;

  // data strip
  const th = 'style="text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);padding:3px 6px"';
  const topRows = d.top.map(t=>`<tr><td class="num-cell">${t.week}</td><td class="team-name">${currentTeamName(t.owner)}</td><td class="num-cell"><b>${t.pts.toFixed(2)}</b></td><td>${t.won?'W':'L'} vs ${t.opp}</td></tr>`).join('');
  const closeRows = d.closest.map(g=>{ const w = g.sA>g.sB?g.oA:g.oB, l = g.sA>g.sB?g.oB:g.oA;
    return `<tr><td class="num-cell">${g.week}</td><td class="team-name">${currentTeamName(w)}</td><td class="num-cell"><b>${g.margin.toFixed(2)}</b></td><td>over ${currentTeamName(l)}</td></tr>`; }).join('');
  const strip = `<div style="border-top:2px dashed var(--line);margin-top:16px;padding-top:12px">
    <div class="grid cols-2" style="gap:14px;align-items:start">
      <div><div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);margin-bottom:4px">Top 5 Scores This Season</div>
        <div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Wk</th><th>Team</th><th class="num-cell">Score</th><th>Result</th></tr></thead><tbody>${topRows}</tbody></table></div></div>
      <div><div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);margin-bottom:4px">Closest 5 Games</div>
        <div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Wk</th><th>Winner</th><th class="num-cell">Margin</th><th>Opponent</th></tr></thead><tbody>${closeRows}</tbody></table></div></div>
    </div></div>`;
  return {
    status: panel('Season Status & Margins','dashboard','var(--gold)',status + margins,'','Where the 2026 regular season stands and how games are being decided'),
    donut: panel('Points by Position','chart','var(--green)',donut,'','Share of all starter points, by position'),
    pfpa: panel('Top 3 in PF and PA','rise','var(--gold)',pfpa,'','Season totals: points scored and points allowed'),
    leaders: panel(`Scoring Leaders (PPG, last ${d.recentN})`,'rise','var(--gold)',barGrid,'',`Points per game over each team's last ${d.recentN} game${d.recentN===1?'':'s'}. Fixed ${minP}&ndash;${maxP} scale (80&ndash;150 unless a team goes outside it)`),
    luck: panel('Luck Meter (wins vs expected)','star','var(--green)',lbars,'','Actual wins minus wins expected from weekly scoring. Green = lucky, red = unlucky'),
    scores: panel('Top 5 Scores This Season','chart','var(--gold)',`<div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Wk</th><th>Team</th><th class="num-cell">Score</th><th>Result</th></tr></thead><tbody>${topRows}</tbody></table></div>`,'',''),
    closest: panel('Closest 5 Games','target','var(--gold)',`<div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Wk</th><th>Winner</th><th class="num-cell">Margin</th><th>Opponent</th></tr></thead><tbody>${closeRows}</tbody></table></div>`,'',''),
    strip
  };
}

// ---- Dashboard: Playoff Race strip + Last-Place Race ---------------------
// Playoff Race: every team's chance to make the 7-team field (same simulation
// as Current Season), bar per team, dashed line at the cutoff. 100% / 0% only
// appear when a spot is mathematically locked or lost.
function computeLastPlaceRace(year, sims){
  sims = sims || 6000;
  const st = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const reg = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const played = reg.length ? Math.max(...reg.map(w=>w.w)) : 0;
  const games = [];
  (FULL_SCHEDULE[year]||[]).filter(w=>w.w>played && !w.playoff).forEach(w=>w.g.forEach(([a,b])=>{
    const A = ownerForTeam(year,a), B = ownerForTeam(year,b);
    if(A && B && A!=='rm2' && B!=='rm2') games.push({w:w.w, a:A, b:B, p:matchupWinProb(A,B,year).pA});
  }));
  const cnt = {}; st.forEach(r=>{ cnt[r.owner]=0; });
  for(let i=0;i<sims;i++){
    const wins = {}; st.forEach(r=>{ wins[r.owner]=r.w; });
    games.forEach(g=>{ if(Math.random()<g.p) wins[g.a]++; else wins[g.b]++; });
    const min = Math.min(...st.map(r=>wins[r.owner]));
    const tied = st.filter(r=>wins[r.owner]===min).sort((x,y)=>x.pf-y.pf); // tie: fewer points scored finishes lower
    cnt[tied[0].owner]++;
  }
  const lastWins = Math.min(...st.map(r=>r.w));
  return st.map(r=>{
    const opps = games.filter(g=>g.a===r.owner||g.b===r.owner).sort((x,y)=>x.w-y.w).map(g=>{
      const opp = g.a===r.owner ? g.b : g.a, pw = g.a===r.owner ? g.p : 1-g.p;
      return {w:g.w, opp, pw};
    });
    return {owner:r.owner, w:r.w, l:r.l, pf:r.pf, pa:r.pa, pLast:cnt[r.owner]/sims, back:r.w-lastWins, opps};
  }).sort((a,b)=>b.pLast-a.pLast || a.w-b.w || a.pf-b.pf);
}
function renderPlayoffRaceStripHtml(year){
  const ck = year + ':' + (MATCHUPS[year]||[]).length;
  window.DASH_ODDS = window.DASH_ODDS || {};
  let odds = window.DASH_ODDS[ck];
  if(!odds){ odds = simulateChampionshipOdds(year); window.DASH_ODDS[ck] = odds; }
  const standings = computeCurrentStandings(year), recOf = {}; standings.forEach(r=>{ recOf[r.owner]=r; });
  let statusOf = {};
  try{ const sc = computePlayoffScenarios(year); if(sc && sc.rows) sc.rows.forEach(r=>{ statusOf[r.id]=r.status; }); }catch(e){}
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const rows = odds.slice().filter(r=>r.owner!=='rm2').sort((a,b)=>b.playoffPct-a.playoffPct);
  const pctTxt = (p, st)=>{ if(st==='in') return '100%'; if(st==='out') return '0%'; p = Math.min(0.999, Math.max(0.001, p)); return (p*100).toFixed(p<0.1||p>0.9?1:0)+'%'; };
  const col = p => p>=0.75 ? 'var(--green)' : (p>=0.3 ? 'var(--gold-deep)' : 'var(--red)');
  const chip = st => st==='in' ? '<span style="color:var(--green);font-weight:800;font-size:9.5px">IN</span>' : st==='out' ? '<span style="color:var(--red);font-weight:800;font-size:9.5px">OUT</span>' : '';
  const head = `<div class="pr-row" style="display:grid;grid-template-columns:150px 40px 1fr 70px 44px;gap:8px;font-size:9.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);padding-bottom:3px"><span>Team</span><span>Rec</span><span></span><span style="text-align:right">Top ${spots}</span><span style="text-align:right">Top 4</span></div>`;
  return head + rows.map((r,i)=>{
    const rec = recOf[r.owner], st = statusOf[r.owner];
    const p = st==='in' ? 1 : st==='out' ? 0 : r.playoffPct;
    return `${i===spots?`<div style="border-top:2px dashed var(--line);margin:5px 0 5px;position:relative"><span style="position:absolute;right:0;top:-8px;background:var(--card, #fff);padding:0 6px;font-size:9px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)">Playoff line &middot; top ${spots}</span></div>`:''}
    <div style="display:grid;grid-template-columns:150px 40px 1fr 70px 44px;gap:8px;align-items:center;padding:2.5px 0" class="pr-row">
      <span class="team-name" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${currentTeamName(r.owner)}</span>
      <span style="font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums">${rec?rec.w+'-'+rec.l:''}</span>
      <span style="height:10px;background:var(--line);border-radius:5px;overflow:hidden;display:block"><span style="display:block;height:100%;width:${(p*100).toFixed(1)}%;background:${col(p)};border-radius:5px"></span></span>
      <span style="font-size:12px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums">${pctTxt(r.playoffPct, st)} ${chip(st)}</span>
      <span style="font-size:11px;text-align:right;color:var(--muted);font-variant-numeric:tabular-nums" title="Chance of finishing as the 1 seed, the only team that skips the first playoff round">${st==='out'?'0%':pctTxt(r.byePct, null)}</span>
    </div>`;
  }).join('');
}
function renderLastPlaceRaceHtml(year){
  const rows = computeLastPlaceRace(year).slice(0,5);
  const pcol = p => p>=0.4 ? 'var(--red)' : (p>=0.1 ? 'var(--gold-deep)' : 'var(--muted)');
  return `<table style="width:100%"><thead><tr><th>Team</th><th class="num-cell">Rec</th><th class="num-cell">PF</th><th class="num-cell">Finishes last</th><th>Remaining games (win chance)</th></tr></thead><tbody>
    ${rows.map(r=>`<tr>
      <td class="team-name" style="white-space:nowrap;vertical-align:top">${currentTeamName(r.owner)}${r.back>0?` <span class="note">(+${r.back} W)</span>`:''}</td>
      <td class="num-cell" style="vertical-align:top">${r.w}-${r.l}</td>
      <td class="num-cell" style="vertical-align:top">${r.pf.toFixed(1)}</td>
      <td class="num-cell" style="vertical-align:top;font-weight:800;color:${pcol(r.pLast)}">${r.pLast<0.001?'<0.1%':(r.pLast*100).toFixed(r.pLast<0.1||r.pLast>0.9?1:0)+'%'}</td>
      <td style="font-size:11px;vertical-align:top">${r.opps.length ? r.opps.map(o=>`<span style="white-space:nowrap">Wk ${o.w} ${currentTeamName(o.opp)} <b>${Math.round(o.pw*100)}%</b></span>`).join(' &middot; ') : '<span class="note">season complete</span>'}</td>
    </tr>`).join('')}
  </tbody></table>
  <p class="note" style="margin-top:6px;font-size:10.5px">Chance to finish with the worst regular-season record, from 6,000 simulated finishes. A tie for worst goes to the team with fewer points scored (the real tiebreaker is the losers bracket). (+N W) is how many wins above the current last-place team.</p>`;
}
function fillDashboardRaces(year){
  const a = document.getElementById('dashPlayoffRace'), b = document.getElementById('dashLastPlace');
  try{ if(a) a.innerHTML = renderPlayoffRaceStripHtml(year); }catch(e){ if(a) a.innerHTML = '<p class="note">Playoff race unavailable.</p>'; }
  try{ if(b) b.innerHTML = renderLastPlaceRaceHtml(year); }catch(e){ if(b) b.innerHTML = '<p class="note">Last-place race unavailable.</p>'; }
}

let _dashWeek = null;   // null = latest played week
// NFL Thursday-night kickoff for a given week (8:15 pm ET). Week 1's Thursday is the anchor.
const SEASON_WEEK1_THURSDAY = {2026:"2026-09-10"};
function nextKickoffInfo(year, lastPlayed){
  const base = SEASON_WEEK1_THURSDAY[year]; if(!base) return null;
  const wk = lastPlayed + 1;
  if(!(FULL_SCHEDULE[year]||[]).some(w=>w.w===wk)) return null;
  const [y,m,d] = base.split("-").map(Number);
  const day = new Date(Date.UTC(y, m-1, d + 7*(wk-1)));
  const est = day.getTime() >= Date.UTC(y,10,1);               // US clocks fall back Nov 1 (2026)
  const ms = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 20 + (est?5:4), 15);
  return {week:wk, at:ms};
}
function dashCountdownText(info){
  if(!info) return "";
  const diff = info.at - Date.now();
  if(diff <= 0) return `Week ${info.week} is under way`;
  const d = Math.floor(diff/864e5), h = Math.floor(diff%864e5/36e5), m = Math.floor(diff%36e5/6e4);
  return `Week ${info.week} kicks off in ${d?d+"d ":""}${h}h ${m}m`;
}
function dashSetWeek(v){
  const years = Object.keys(MATCHUPS).map(Number), year = Math.max(...years);
  const last = Math.max(...(MATCHUPS[year]||[]).map(w=>w.w));
  _dashWeek = (+v >= last) ? null : +v;
  renderPage();
}
function dashStartClock(){
  clearInterval(window._dashClock);
  window._dashClock = setInterval(()=>{
    const el = document.getElementById("dashCountdown");
    if(!el){ clearInterval(window._dashClock); return; }
    el.textContent = dashCountdownText(JSON.parse(el.dataset.info||"null"));
  }, 30000);
}
// Weekly awards for one week: top score, biggest blowout, unluckiest loss (best score among losers).
function computeWeeklyAwards(year, week){
  const wk = (MATCHUPS[year]||[]).find(w=>w.w===week); if(!wk) return null;
  const games = wk.g.map(([tA,sA,tB,sB])=>({tA,sA,tB,sB,oA:ownerForTeam(year,tA),oB:ownerForTeam(year,tB)}))
    .filter(g=>g.oA!=="rm2" && g.oB!=="rm2" && typeof g.sA==="number" && typeof g.sB==="number");
  if(!games.length) return null;
  const sides = []; games.forEach(g=>{ sides.push({team:g.tA,s:g.sA,opp:g.tB,os:g.sB}); sides.push({team:g.tB,s:g.sB,opp:g.tA,os:g.sA}); });
  const top = sides.slice().sort((a,b)=>b.s-a.s)[0];
  const blow = games.slice().sort((a,b)=>Math.abs(b.sA-b.sB)-Math.abs(a.sA-a.sB))[0];
  const bw = blow.sA>blow.sB ? {w:blow.tA,ws:blow.sA,l:blow.tB,ls:blow.sB} : {w:blow.tB,ws:blow.sB,l:blow.tA,ls:blow.sA};
  const losers = sides.filter(x=>x.s<x.os).sort((a,b)=>b.s-a.s)[0];
  return {top, blow:bw, unlucky:losers, playoff:wk.playoff||null};
}
function renderWeeklyAwardsHtml(year, week){
  const a = computeWeeklyAwards(year, week);
  if(!a) return `<p class="note">No results for this week.</p>`;
  const row = (label, tip, name, line)=>`<div class="wa-row"><div class="wa-label" data-tip="${tip}">${label}</div><div class="wa-main team-name">${currentTeamName(ownerForTeam(year,name)||name)}</div><div class="wa-line">${line}</div></div>`;
  return `<div class="wa-list">
    ${row("Top Score","Highest single-team score of the week.",a.top.team,`${a.top.s.toFixed(1)} pts &middot; ${a.top.s>a.top.os?"won":"lost"} ${Math.max(a.top.s,a.top.os).toFixed(1)}&ndash;${Math.min(a.top.s,a.top.os).toFixed(1)}`)}
    ${row("Biggest Blowout","Largest margin of victory this week.",a.blow.w,`${(a.blow.ws-a.blow.ls).toFixed(1)}-pt win over ${currentTeamName(ownerForTeam(year,a.blow.l)||a.blow.l)} (${a.blow.ws.toFixed(1)}&ndash;${a.blow.ls.toFixed(1)})`)}
    ${a.unlucky?row("Unluckiest Loss","Highest score among the teams that lost.",a.unlucky.team,`${a.unlucky.s.toFixed(1)} pts and still lost to ${currentTeamName(ownerForTeam(year,a.unlucky.opp)||a.unlucky.opp)} (${a.unlucky.os.toFixed(1)})`):""}
  </div>`;
}

function pageDashboard(){
  const years = Object.keys(MATCHUPS).map(Number);
  if(!years.length) return `<div class="section-title">Dashboard</div><p class="note">No data yet.</p>`;
  const year = Math.max(...years);
  const allWeeks = (MATCHUPS[year]||[]).map(w=>w.w).sort((a,b)=>a-b);
  const latest = allWeeks[allWeeks.length-1];
  const sel = (_dashWeek!=null && allWeeks.includes(_dashWeek)) ? _dashWeek : latest;
  const asOfLatest = sel===latest;
  // Show the whole page as it stood after week `sel`.
  const saved = MATCHUPS[year];
  MATCHUPS[year] = saved.filter(w=>w.w<=sel);
  let html;
  try{
    const nxt = nextUnplayedWeek();
    const sn = buildSeasonSnapshotParts(year), pn = buildDashboardPanelParts(year);
    if(!sn || !pn) return `<div class="section-title">Dashboard</div><p class="note">Not enough data yet.</p>`;
    const ko = asOfLatest ? nextKickoffInfo(year, sel) : null;
    const bar = `<div class="dash-asof">
      <div class="dash-asof-stamp">As of Week ${sel}${asOfLatest?"":" <span class=\"dash-asof-old\">(past view)</span>"}</div>
      ${ko?`<div class="dash-asof-clock" id="dashCountdown" data-info='${JSON.stringify(ko)}'>${dashCountdownText(ko)}</div>`:""}
      <label class="dash-asof-pick">Week <select onchange="dashSetWeek(this.value)">${allWeeks.map(w=>`<option value="${w}" ${w===sel?"selected":""}>${w}${w===latest?" (latest)":""}</option>`).join("")}</select></label>
    </div>`;
    html = `${bar}
    <div class="dash-wide"><div class="dash-grid" id="jump-dash-kpis">
      <div class="dg d12 kpi-swipe">${renderLeagueKPIsHtml(computeLeagueKPIs())}</div>
      <div class="dg d8">${sn.spark}</div>
      <div class="dg d4">${sn.split}</div>

      <div class="dg d4">${pn.status}</div>
      <div class="dg d3">${pn.donut}</div>
      <div class="dg d5" id="jump-dash-panels">${pn.leaders}</div>

      <div class="dg d4">${pn.luck}</div>
      <div class="dg d4"><div class="card dash-panel" style="padding:10px 14px">
        <div id="jump-dash-playoffrace" class="section-title minor" style="margin-bottom:8px">${iconSvg('rise')}Playoff Race <span class="sub">chance to make the top ${CURRENT_SEASON_PLAYOFF_SPOTS} and the top 4</span></div>
        <div id="dashPlayoffRace"><p class="note">Running the simulation&hellip;</p></div></div></div>
      <div class="dg d4"><div class="card dash-panel" style="padding:10px 14px">
        <div id="jump-dash-lastplace" class="section-title minor" style="margin-bottom:8px">${iconSvg('target')}Last-Place Race <span class="sub">who finishes with the worst record</span></div>
        <div id="dashLastPlace"><p class="note">Running the simulation&hellip;</p></div></div></div>

      <div class="dg d4 dstack">${pn.scores}${pn.closest}</div>
      <div class="dg d4 dstack">
        <div>
          <div id="jump-dash-featured" class="section-title minor" style="margin-bottom:4px">${iconSvg('spotlight')}Most Interesting Game${nxt.week ? ` &mdash; Week ${nxt.week}` : ''}</div>
          ${nxt.week ? renderFeaturedGameHtml(pickFeaturedGame(year, nxt.games), year) : `<p class="note">No upcoming week on the schedule yet.</p>`}
        </div>
        <div class="card" style="padding:10px 14px">
          <div id="jump-dash-reach" class="section-title minor" style="margin-bottom:6px">${iconSvg('target')}Records Within Reach <span class="sub">streaks and milestones close to falling</span></div>
          ${renderRecordsWithinReachHtml(computeRecordsWithinReach(year))}
        </div>
      </div>
      <div class="dg d4"><div class="card" style="padding:10px 14px">
        <div id="jump-dash-awards" class="section-title minor" style="margin-bottom:8px">${iconSvg('star')}Weekly Awards <span class="sub">Week ${sel}</span></div>
        ${renderWeeklyAwardsHtml(year, sel)}
      </div></div>
    </div></div>`;
    // the two simulation panels fill in a moment later; compute them now while the week filter is on
    const raceA = (()=>{ try{ return renderPlayoffRaceStripHtml(year); }catch(e){ return '<p class="note">Playoff race unavailable.</p>'; } })();
    const raceB = (()=>{ try{ return renderLastPlaceRaceHtml(year); }catch(e){ return '<p class="note">Last-place race unavailable.</p>'; } })();
    setTimeout(()=>{ const a=document.getElementById('dashPlayoffRace'), b=document.getElementById('dashLastPlace'); if(a) a.innerHTML=raceA; if(b) b.innerHTML=raceB; }, 60);
    dashStartClock();
  } finally { MATCHUPS[year] = saved; }
  return html;
}

// ---- Percentile chart (Team Hub) ----
function lerpColor(c1,c2,t){
  const hex = c=>[parseInt(c.slice(1,3),16), parseInt(c.slice(3,5),16), parseInt(c.slice(5,7),16)];
  const [r1,g1,b1]=hex(c1), [r2,g2,b2]=hex(c2);
  const r = Math.round(r1+(r2-r1)*t), g = Math.round(g1+(g2-g1)*t), b = Math.round(b1+(b2-b1)*t);
  return `rgb(${r},${g},${b})`;
}
function percentileColor(p){
  if(p<50) return lerpColor('#3D6E96', '#C9BBA0', p/50);
  return lerpColor('#C9BBA0', '#B23B3B', (p-50)/50);
}
// Career-wide data source for the percentile chart. Separate from
// buildRadarProfile (which powers the Team Profile radar and stays at its
// original 6 axes) so adding fields here never touches that chart.
function buildPercentileProfileCareer(){
  const ids = allOwnerIdsSorted().filter(o=>o!=="rm2" && careerStats()[o].years>0);
  const raw = {};
  const sosIndexByYear = {};
  Object.keys(MATCHUPS).map(Number).forEach(y=>{
    sosIndexByYear[y] = {};
    computeSOS(y).forEach(r=>{ sosIndexByYear[y][r.id] = r.index; });
  });
  const benchByOwner = {};
  benchPointsLeftByOwner().forEach(r=>{ benchByOwner[r.owner] = r; });
  const allPlayTotals = {};
  ids.forEach(o=>{ allPlayTotals[o] = {w:0,l:0,t:0}; });
  Object.keys(MATCHUPS).map(Number).forEach(y=>{
    computeAllPlayRecord(y).forEach(r=>{
      if(allPlayTotals[r.owner]){ allPlayTotals[r.owner].w+=r.w; allPlayTotals[r.owner].l+=r.l; allPlayTotals[r.owner].t+=r.t; }
    });
  });
  ids.forEach(o=>{
    const cs = careerStats()[o];
    const cl = combinedLuck(o);
    const ext = extendedStandingsStats(o);
    const vpt = recordVsPlayoffTeams(o);
    const sd = stddev(weeklyScores(o));
    const sosVals = Object.keys(sosIndexByYear).map(y=>sosIndexByYear[y][o]).filter(v=>v!=null);
    const sosFaced = sosVals.length ? sosVals.reduce((a,b)=>a+b,0)/sosVals.length : null;
    const bench = benchByOwner[o];
    const apt = allPlayTotals[o];
    const apGames = apt.w+apt.l+apt.t;
    raw[o] = {
      regSeasonWinPct: cs.w/(cs.w+cs.l),
      playoffWinPct: (ext.playoffW+ext.playoffL)>0 ? ext.playoffW/(ext.playoffW+ext.playoffL) : null,
      highScoring: cs.pfYears ? cs.pf/cs.pfYears : null,
      luck: cl.luck,
      consistencyDisplay: sd,
      vsPlayoffTeams: (vpt.totalW+vpt.totalL)>0 ? vpt.totalW/(vpt.totalW+vpt.totalL) : null,
      sosFaced,
      benchLeftPerWeek: bench ? bench.leftPerWeek : null,
      allPlayWinPct: apGames ? (apt.w+0.5*apt.t)/apGames : null
    };
  });
  return {ids, raw};
}

// Single-season data source for the percentile chart -- same shape as the
// career version above so buildTeamPercentiles can treat them the same way.
function buildPercentileProfileSeason(year){
  const owners = ownersForYears([year]);
  const standings = computeCurrentStandings(year);
  const standingsById = {}; standings.forEach(r=>{ standingsById[r.owner]=r; });
  const ids = owners.filter(o=>standingsById[o] && standingsById[o].games>0);
  const allPlay = computeAllPlayRecord(year);
  const allPlayById = {}; allPlay.forEach(r=>{ allPlayById[r.owner]=r; });
  const sosNow = {}; computeSOS(year).forEach(r=>{ sosNow[r.id]=r.index; });
  const bench = benchPointsLeftByOwner([year]);
  const benchById = {}; bench.forEach(r=>{ benchById[r.owner]=r; });
  const qualifiers = PLAYOFF_QUALIFIERS[year]||[];
  const vptRowsById = {};
  ids.forEach(o=>{ vptRowsById[o] = recordVsPlayoffTeams(o).rows.find(r=>r.year===year); });
  const raw = {};
  ids.forEach(o=>{
    const st = standingsById[o];
    const ap = allPlayById[o];
    const sd = stddev(seasonWeeklyScores(o, year));
    const lr = luckRating(o, year);
    let playoffW=0, playoffL=0;
    (MATCHUPS[year]||[]).filter(w=>w.playoff).forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{
        const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
        if(qualifiers.includes(oA) && qualifiers.includes(oB)){
          if(oA===o){ if(sA>sB) playoffW++; else playoffL++; }
          if(oB===o){ if(sB>sA) playoffW++; else playoffL++; }
        }
      });
    });
    const vptRow = vptRowsById[o];
    const apGames = ap ? ap.w+ap.l+ap.t : 0;
    raw[o] = {
      regSeasonWinPct: st.pct,
      playoffWinPct: (playoffW+playoffL)>0 ? playoffW/(playoffW+playoffL) : null,
      highScoring: st.pf,
      luck: lr.actualW!=null ? lr.luck : null,
      consistencyDisplay: sd,
      vsPlayoffTeams: vptRow && (vptRow.w+vptRow.l)>0 ? vptRow.w/(vptRow.w+vptRow.l) : null,
      sosFaced: sosNow[o]!=null ? sosNow[o] : null,
      benchLeftPerWeek: benchById[o] ? benchById[o].leftPerWeek : null,
      allPlayWinPct: apGames ? (ap.w+0.5*ap.t)/apGames : null
    };
  });
  return {ids, raw};
}
function seasonWeeklyScores(id, year){
  const scores = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
      if(oA===id) scores.push(sA);
      if(oB===id) scores.push(sB);
    });
  });
  return scores;
}

// scope: "career" or a season year (number or numeric string). Defaults to
// career if omitted.
function buildTeamPercentiles(id, scope){
  scope = scope || "career";
  const profile = scope==="career" ? buildPercentileProfileCareer() : buildPercentileProfileSeason(+scope);
  if(!profile.ids.includes(id)) return null;
  const metrics = [
    {key:"regSeasonWinPct", label:"Regular Season Win%", format:v=>pctFmt(v), higherBetter:true},
    {key:"allPlayWinPct", label:"All-Play Win%", format:v=>pctFmt(v), higherBetter:true, nullable:true},
    {key:"playoffWinPct", label:"Playoff Win%", format:v=>pctFmt(v), higherBetter:true, nullable:true},
    {key:"highScoring", label:"Points For", format:v=>v.toFixed(1), higherBetter:true, nullable:true},
    {key:"luck", label:"Luck (xW delta)", format:v=>(v>0?'+':'')+v.toFixed(1), higherBetter:true, nullable:true},
    {key:"consistencyDisplay", label:"Consistency (lower = steadier)", format:v=>v.toFixed(1), higherBetter:false, nullable:true},
    {key:"vsPlayoffTeams", label:"Record vs. Playoff Teams", format:v=>pctFmt(v), higherBetter:true, nullable:true},
    {key:"sosFaced", label:"SOS Faced", format:v=>v.toFixed(1), higherBetter:true, nullable:true},
    {key:"benchLeftPerWeek", label:"Bench Points Left / Week", format:v=>v.toFixed(2), higherBetter:false, nullable:true}
  ];
  const ids = profile.ids;
  return metrics.map(m=>{
    const eligibleIds = m.nullable ? ids.filter(o=>profile.raw[o][m.key]!=null) : ids;
    const myVal = profile.raw[id][m.key];
    if(m.nullable && myVal==null) return null;
    const n = eligibleIds.length;
    if(!n) return null;
    const vals = eligibleIds.map(o=>profile.raw[o][m.key]).sort((a,b)=>a-b);
    let rankAsc = vals.indexOf(myVal);
    let pct = n>1 ? Math.round((rankAsc/(n-1))*100) : 50;
    if(!m.higherBetter) pct = 100-pct;
    pct = Math.max(1, Math.min(99, pct));
    return {label:m.label, percentile:pct, display:m.format(myVal)};
  }).filter(Boolean);
}
function renderPercentileChart(rows){
  return `
    <div class="percentile-chart">
      <div class="percentile-row percentile-header">
        <div class="percentile-label"></div>
        <div class="percentile-track-wrap">
          <span class="p-poor">POOR</span><span class="p-avg">AVERAGE</span><span class="p-great">GREAT</span>
        </div>
        <div class="percentile-value"></div>
      </div>
      ${rows.map(r=>`
        <div class="percentile-row">
          <div class="percentile-label">${r.label}</div>
          <div class="percentile-track-wrap">
            <div class="percentile-track">
              <div class="percentile-fill" style="width:${r.percentile}%;background:${percentileColor(r.percentile)}"></div>
              <div class="percentile-badge" style="left:${r.percentile}%;background:${percentileColor(r.percentile)}">${r.percentile}</div>
            </div>
          </div>
          <div class="percentile-value">${r.display}</div>
        </div>
      `).join("")}
    </div>
  `;
}

// ---- Print-friendly recaps ----
function computeStandingsThroughWeek(year, week){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<=week);
  const stats = {};
  owners.forEach(id=>{ stats[id]={w:0,l:0,pf:0,pa:0}; });
  weeks.forEach(wk=>{
    wk.g.forEach(([tA,sA,tB,sB])=>{
      const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
      if(oA && stats[oA]){ stats[oA].pf+=sA; stats[oA].pa+=sB; if(sA>sB) stats[oA].w++; else stats[oA].l++; }
      if(oB && stats[oB]){ stats[oB].pf+=sB; stats[oB].pa+=sA; if(sB>sA) stats[oB].w++; else stats[oB].l++; }
    });
  });
  return owners.map(id=>{
    const s=stats[id]; const games=s.w+s.l;
    return {owner:id, ...s, games, pct: games?s.w/games:0};
  }).filter(r=>r.games>0).sort((a,b)=>b.pct-a.pct || b.pf-a.pf).map((r,i)=>({...r, rank:i+1}));
}

// Magic number / elimination number for the current playoff race, relative
// to the single cutoff line at CURRENT_SEASON_PLAYOFF_SPOTS. For a team
// currently holding a spot: how many more wins (combined with the first
// team outside the cutoff losing games) lock in a spot no worse than the
// current bubble team, using the standard sports formula
// M = (chaser's max possible wins) - (team's current wins) + 1. For a team
// currently outside: the mirror "elimination number" relative to the team
// currently holding the last spot -- E = (team's max possible wins) - (bubble-in
// team's current wins); E<=0 means mathematically eliminated. This is a
// simplification based on today's overall win/PF-ranked cutoff line, same as
// the site's other current-season projections (see Standings Boost/Drop) --
// the field itself honors the guaranteed division-winner bids (see
// playoffPictureFor); the formula below is still the simple win-count one.
function computeMagicNumbers(year){
  const standings = computeCurrentStandings(year);
  const totalRegWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).length;
  if(!totalRegWeeks || !standings.length) return {};
  const remaining = r => Math.max(0, totalRegWeeks - r.games);
  // The field is the real one: division leaders always in, then the best
  // remaining records. The bubble pair is the best team OUT and the weakest
  // wildcard IN (a division leader can't be bumped by a better record elsewhere).
  const pic = playoffPictureFor(standings);
  const inField = new Set(pic.field);
  const bubbleOut = standings.find(r=>!inField.has(r.owner));
  const wildcardsIn = standings.filter(r=>inField.has(r.owner) && !pic.leaders[r.owner]);
  const bubbleIn = wildcardsIn.length ? wildcardsIn[wildcardsIn.length-1] : standings.filter(r=>inField.has(r.owner)).slice(-1)[0];
  const out = {};
  standings.forEach(r=>{
    if(inField.has(r.owner)){
      if(!bubbleOut){ out[r.owner] = {status:'in', clinched:true, value:0}; return; }
      const m = (bubbleOut.w + remaining(bubbleOut)) - r.w + 1;
      out[r.owner] = {status:'in', clinched: m<=0, value: Math.max(0,m)};
    } else {
      if(!bubbleIn){ out[r.owner] = {status:'out', eliminated:false, value:null}; return; }
      const e = (r.w + remaining(r)) - bubbleIn.w;
      out[r.owner] = {status:'out', eliminated: e<=0, value: Math.max(0,e)};
    }
  });
  return out;
}

// ---- Current Season: "This Week" matchup card -------------------------------
// The next unplayed week from FULL_SCHEDULE, one row per game with a projected
// winner and win probability (same model as the Dashboard matchup bars), plus a
// "Game of the week" tag on the matchup that matters most: a close game
// between two teams sitting near the playoff line.
function renderThisWeekCardHtml(year, standings){
  const nxt = nextUnplayedWeek();
  if(!nxt.week || nxt.year!==year){
    return `<p class="note">No upcoming week on the schedule yet.</p>`;
  }
  const rankBy = {}, recBy = {};
  standings.forEach(r=>{ rankBy[r.owner] = r.rank; recBy[r.owner] = `${r.w}-${r.l}`; });
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const games = nxt.games.map(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(!oA || !oB) return null;
    const {pA, pB} = matchupWinProb(oA, oB, year);
    const closeness = 1 - Math.abs(pA-0.5)*2;                 // 1 = coin flip
    const bubble = 1 - Math.min(1, (Math.abs((rankBy[oA]||spots)-(spots+0.5)) + Math.abs((rankBy[oB]||spots)-(spots+0.5)))/2/6);
    return {oA, oB, pA, pB, score: closeness*2 + bubble};
  }).filter(Boolean);
  if(!games.length) return `<p class="note">No upcoming week on the schedule yet.</p>`;
  const top = games.reduce((a,b)=>b.score>a.score?b:a, games[0]);
  const rows = games.map(g=>{
    const favA = g.pA>=g.pB;
    const fav = favA ? g.oA : g.oB, favP = Math.round((favA?g.pA:g.pB)*100);
    const pctA = Math.round(g.pA*100);
    return `<div class="tw-game${g===top?' tw-top':''}">
      <div class="tw-teams">
        <span class="tw-team" style="color:${ownerColor(g.oA)}">${currentTeamName(g.oA)} <span class="tw-rec">${recBy[g.oA]||''}</span></span>
        <span class="tw-vs">vs</span>
        <span class="tw-team tw-right" style="color:${ownerColor(g.oB)}"><span class="tw-rec">${recBy[g.oB]||''}</span> ${currentTeamName(g.oB)}</span>
      </div>
      <div class="winprob-bar"><div class="winprob-fill" style="width:${pctA}%;background:${ownerColor(g.oA)}"></div></div>
      <div class="tw-foot">${g===top?'<span class="tw-badge">Game of the week</span>':''}<span>Projected: <b>${currentTeamName(fav)}</b> ${favP}%</span></div>
    </div>`;
  }).join("");
  return `<p class="note" style="margin-bottom:10px">Week ${nxt.week} matchups with projected win probability (this season's scoring blended with roster strength). The tagged game is the closest one between teams near the playoff line.</p>
    <div class="tw-grid">${rows}</div>`;
}

// ---- Current Season: playoff scenarios in plain English ---------------------
// Once 3 or fewer regular-season weeks remain, every combination of the
// remaining games (at most 2^24) is played out against the current records and
// each team's result is read off: in the 7-team field, out, or decided by a
// points tiebreak. Per team, that boils down to "wins N of the rest and is in
// no matter what" / "N or fewer wins is out no matter what".
const SCENARIO_WEEKS_LEFT = 4;
function scenarioSetup(year){
  const owners = ownersForYears([year]);
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const remainingWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff && !played.has(w.w));
  if(!remainingWeeks.length || remainingWeeks.length>SCENARIO_WEEKS_LEFT){
    return {available:false, weeksLeft:remainingWeeks.length};
  }
  const base = {};
  computeCurrentStandings(year).forEach(r=>{ base[r.owner] = r; });
  const idx = {}; owners.forEach((id,i)=>{ idx[id]=i; });
  const n = owners.length;
  const baseW = owners.map(id=>base[id]?base[id].w:0);
  const basePf = owners.map(id=>base[id]?base[id].pf:0);
  const games = [];
  remainingWeeks.forEach(w=>w.g.forEach(([tA,tB])=>{
    const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(a in idx && b in idx) games.push([idx[a], idx[b]]);
  }));
  const G = games.length;
  const remCount = new Array(n).fill(0);
  games.forEach(([a,b])=>{ remCount[a]++; remCount[b]++; });
  const divOf = new Array(n).fill(-1);
  Object.keys(CURRENT_DIVISIONS).forEach((d,di)=>CURRENT_DIVISIONS[d].forEach(id=>{ if(id in idx) divOf[idx[id]] = di; }));
  const nDiv = Object.keys(CURRENT_DIVISIONS).length;
  const spots = Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, n);
  return {available:true, year, owners, n, idx, base, baseW, basePf, games, G, remCount, divOf, nDiv, spots, remainingWeeks};
}
// The 2^G sweep, stepped so the page can stay responsive: step(count) plays out
// the next `count` outcomes and returns true when all of them are done. Wins are
// updated incrementally (only the bits that flip between consecutive outcomes)
// and the field is read off integer keys (wins, then points for) with no sort.
function scenarioEngine(ctx){
  const {n, baseW, basePf, games, G, remCount, divOf, nDiv, spots} = ctx;
  const maxR = Math.max(...remCount);
  const stride = (maxR+1)*3;
  const tally = new Int32Array(n*stride);
  const tr = new Int32Array(n);
  Array.from({length:n},(_,i)=>i).sort((x,y)=>(basePf[y]-basePf[x]) || (x-y)).forEach((i,pos)=>{ tr[i] = n-pos; });
  const W = new Int32Array(n), key = new Int32Array(n);
  const best = new Int32Array(Math.max(nDiv,1));
  const pool = new Int32Array(n);
  const hasIn = new Uint8Array(64), hasOut = new Uint8Array(64);
  // Split the games into two halves and collapse each half's outcomes into the
  // distinct win-change vectors it can produce (with how many outcomes make each).
  // Every full outcome is then one pairing of a vector from each half, weighted by
  // the product of the counts -- far fewer evaluations than 2^G, same tallies.
  function halfVectors(gs){
    const map = new Map();
    const tot = Math.pow(2, gs.length);
    for(let m=0;m<tot;m++){
      const v = new Array(n).fill(0);
      gs.forEach(([a,b],g)=>{ if(m & (1<<g)) v[a]++; else v[b]++; });
      const k = v.join(',');
      const e = map.get(k);
      if(e) e.c++; else map.set(k, {v:Int8Array.from(v), c:1});
    }
    return [...map.values()];
  }
  const half = Math.ceil(G/2);
  const vecA = halfVectors(games.slice(0, half)), vecB = halfVectors(games.slice(half));
  const total = Math.pow(2, G);
  const pairs = vecA.length * vecB.length;
  let pos = 0, weight = 1;
  function evalOne(){
    best.fill(-1);
    for(let i=0;i<n;i++){ const k = W[i]*32 + tr[i]; key[i]=k; const d=divOf[i]; if(d>=0 && k>best[d]) best[d]=k; }
    let m = 0, leaders = 0;
    for(let i=0;i<n;i++){
      const d = divOf[i];
      if(d>=0 && key[i]===best[d]) leaders++;
      else { let v = key[i], j = m++; while(j>0 && pool[j-1]<v){ pool[j]=pool[j-1]; j--; } pool[j]=v; }
    }
    const slots = spots - leaders;
    const cut = slots<=0 ? 1e9 : (slots>m ? -1 : pool[slots-1]);
    hasIn.fill(0); hasOut.fill(0);
    for(let i=0;i<n;i++){
      const d = divOf[i];
      const inF = (d>=0 && key[i]===best[d]) || key[i]>=cut;
      key[i] = inF ? key[i] : -key[i]-1;   // negative = out (keeps the sign test below cheap)
      if(inF) hasIn[W[i]]=1; else hasOut[W[i]]=1;
    }
    for(let t=0;t<n;t++){
      const w = W[t];
      const cat = (hasIn[w] && hasOut[w]) ? 1 : (key[t]>=0 ? 0 : 2);
      tally[t*stride + (w-baseW[t])*3 + cat] += weight;
    }
  }
  return {
    total: pairs,
    step(count){
      const end = Math.min(pairs, pos+count);
      while(pos<end){
        const ia = (pos / vecB.length) | 0, ib = pos - ia*vecB.length;
        const A = vecA[ia], B = vecB[ib];
        for(let i=0;i<n;i++) W[i] = baseW[i] + A.v[i] + B.v[i];
        weight = A.c * B.c;
        evalOne();
        pos++;
      }
      return pos>=pairs;
    },
    progress(){ return pos/pairs; },
    result(){
      return {tallyOf:(t,k)=>[tally[t*stride+k*3], tally[t*stride+k*3+1], tally[t*stride+k*3+2]]};
    }
  };
}
function scenarioFinish(ctx, engine){
  const {owners, base, baseW, remCount, remainingWeeks, G} = ctx;
  const tallyOf = engine.result().tallyOf;
  const tallyArr = owners.map((_, t)=>Array.from({length:remCount[t]+1}, (_, k)=>tallyOf(t,k)));
  const rows = owners.map((id, t)=>{
    const R = remCount[t];
    const T = tallyArr[t];
    let clinchK = null;                     // fewest wins after which every outcome is "in"
    for(let k=0;k<=R;k++){
      let ok = true;
      for(let j=k;j<=R;j++){ if(T[j][1]||T[j][2]){ ok=false; break; } }
      if(ok){ clinchK = k; break; }
    }
    let elimK = null;                       // most wins that still leave every outcome "out"
    for(let k=R;k>=0;k--){
      let ok = true;
      for(let j=0;j<=k;j++){ if(T[j][0]||T[j][1]){ ok=false; break; } }
      if(ok){ elimK = k; break; }
    }
    const status = clinchK===0 ? 'in' : (elimK===R ? 'out' : 'alive');
    let ambMid = false;
    const lo = elimK==null ? 0 : elimK+1, hi = clinchK==null ? R : clinchK-1;
    for(let k=lo;k<=hi;k++) if(T[k][1]) ambMid = true;
    const byK = [];
    for(let k=lo;k<=hi;k++){
      const c = T[k], tot = c[0]+c[1]+c[2];
      if(tot) byK.push({k, pct: Math.round((c[0]+c[1]/2)/tot*100), amb: c[1]>0});
    }
    const ladder = T.map((c,k)=>{
      const tot = c[0]+c[1]+c[2];
      const kind = (!c[1] && !c[2]) ? 'in' : ((!c[0] && !c[1]) ? 'out' : 'mix');
      return {k, kind, pct: tot ? (c[0]+c[1]/2)/tot*100 : 0};
    });
    return {id, R, w:baseW[t], l:(base[id]?base[id].l:0), clinchK, elimK, status, lo, hi, ambMid, byK, ladder};
  });
  return {available:true, weeksLeft:remainingWeeks.length, games:G, rows};
}


// Sync version (used when the work is small or for tests); the page itself uses
// computePlayoffScenariosAsync so a 4-week sweep never freezes the UI.
function computePlayoffScenarios(year){
  const ctx = scenarioSetup(year);
  if(!ctx.available) return ctx;
  const eng = scenarioEngine(ctx);
  eng.step(eng.total);
  return scenarioFinish(ctx, eng);
}
function computePlayoffScenariosAsync(year, onProgress){
  return new Promise(resolve=>{
    const ctx = scenarioSetup(year);
    if(!ctx.available){ resolve(ctx); return; }
    const eng = scenarioEngine(ctx);
    (function run(){
      const done = eng.step(1<<18);
      if(onProgress) onProgress(eng.progress());
      if(done) resolve(scenarioFinish(ctx, eng)); else setTimeout(run, 0);
    })();
  });
}

function scenarioSentence(r, noLadder){
  const plural = k=>k===1?'win':'wins';
  if(r.status==='in') return 'Clinched a playoff spot.';
  if(r.status==='out') return 'Eliminated from the 7-team field.';
  const parts = [];
  if(r.clinchK!=null){
    parts.push(r.clinchK===r.R
      ? (r.R===1 ? `Needs to win its last game to be in no matter what else happens.` : `Needs to win out (${r.R} of ${r.R}) to be in no matter what else happens.`)
      : `Wins ${r.clinchK} of the last ${r.R} and is in no matter what else happens.`);
  }
  if(r.elimK!=null){
    const need = r.elimK+1;
    parts.push(`Needs at least ${need} ${plural(need)} to have any chance.`);
  }
  if(r.byK.length && !noLadder){
    const bits = r.byK.map((x,i)=>`${x.k} ${plural(x.k)} is in ${x.pct}%${i===0?' of the possible results':''}`);
    parts.push(`${parts.length?'Otherwise it':'It'} depends on other results: ${bits.join(', ')}.`);
  }
  return parts.join(' ');
}

// Monte Carlo pass over the rest of the season that also records how each of
// the NEXT week's games moves every team's playoff odds. Same scoring model as
// the Standings odds (team base mean + own volatility). Used for the per-team
// "next game" swing, the rooting guide, and the biggest-games-of-the-week panel.
function scenarioSwings(year, sims){
  sims = sims || 6000;
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const nO = owners.length, ix = {}; owners.forEach((id,i)=>{ ix[id]=i; });
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const remaining = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff && !played.has(w.w));
  if(!remaining.length) return null;
  const sd = leagueScoreStdDev(year);
  const mean = {}, sdo = {};
  owners.forEach(id=>{ mean[id] = teamBaseMean(id, year); sdo[id] = teamScoreStdDev(id, year); });
  const baseRec = {};
  computeCurrentStandings(year).forEach(r=>{ baseRec[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  owners.forEach(id=>{ if(!baseRec[id]) baseRec[id] = {w:0,l:0,pf:0}; });
  const spots = Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, nO);
  const nextGames = [];
  remaining[0].g.forEach(([tA,tB])=>{
    const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(a in ix && b in ix) nextGames.push({a, b});
  });
  const nG = nextGames.length;
  const inC = nextGames.map(()=>[new Int32Array(nO), new Int32Array(nO)]);
  const nC = nextGames.map(()=>[0,0]);
  const allIn = new Int32Array(nO);
  const res = new Array(nG);
  for(let s=0;s<sims;s++){
    const rec = {};
    owners.forEach(id=>{ const r = baseRec[id]; rec[id] = {w:r.w, l:r.l, pf:r.pf}; });
    remaining.forEach((fw, wi)=>{
      let gi = 0;
      fw.g.forEach(([tA,tB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!(oA in ix) || !(oB in ix)) return;
        const sA = Math.max(30, randNormal(mean[oA]!=null?mean[oA]:110, sdo[oA]||sd));
        const sB = Math.max(30, randNormal(mean[oB]!=null?mean[oB]:110, sdo[oB]||sd));
        rec[oA].pf += sA; rec[oB].pf += sB;
        const aw = sA>sB;
        if(aw){ rec[oA].w++; rec[oB].l++; } else { rec[oB].w++; rec[oA].l++; }
        if(wi===0){ res[gi] = aw ? 0 : 1; gi++; }
      });
    });
    const q = selectPlayoffQualifiers(rec, spots);
    q.forEach(id=>{ allIn[ix[id]]++; });
    for(let g=0; g<nG; g++){
      const o = res[g]; nC[g][o]++;
      q.forEach(id=>{ inC[g][o][ix[id]]++; });
    }
  }
  const pIn = {}; owners.forEach(id=>{ pIn[id] = allIn[ix[id]]/sims; });
  // cond(g, o, id): chance `id` makes the field when game g goes to side o (0 = first team wins)
  const cond = (g,o,id)=> nC[g][o] ? inC[g][o][ix[id]]/nC[g][o] : null;
  return {sims, week:remaining[0].w, games:nextGames, pIn, cond};
}

// 100% / 0% are shown only when `exact` says the spot is mathematically locked
// (clinched / eliminated). Every other chance is clamped to 99.9% / 0.1%.
function scenarioPct(p, exact){
  if(p==null) return '-';
  if(exact && p>=1) return '100%';
  if(exact && p<=0) return '0%';
  p = Math.min(0.999, Math.max(0.001, p));
  return (p*100).toFixed(p<0.1||p>0.9?1:0)+'%';
}

function renderPlayoffScenariosHtml(year, scIn){
  const sc = scIn || computePlayoffScenarios(year);
  if(!sc.available){
    return `<p class="note">Plain-English playoff scenarios turn on when ${SCENARIO_WEEKS_LEFT} regular-season weeks are left${sc.weeksLeft?` (${sc.weeksLeft} left now)`:''}. Until then, the Playoff% column in Standings is the best read.</p>`;
  }
  const rank = {in:0, alive:1, out:2};
  const standings = computeCurrentStandings(year);
  const recOf = {}; standings.forEach(r=>{ recOf[r.owner]=r; });
  const pic = playoffPictureFor(standings);
  const sw = scenarioSwings(year, 6000);
  const champ = (window.LAST_CHAMP_ODDS||{})[year] || [];
  const oddsOf = {}; champ.forEach(r=>{ oddsOf[r.owner] = r.playoffPct; });
  const statusOf = {}; sc.rows.forEach(r=>{ statusOf[r.id]=r.status; });
  const rawP = id => (oddsOf[id]!=null ? oddsOf[id] : (sw && sw.pIn[id]!=null ? sw.pIn[id] : null));
  // Clinched = exactly 100%, eliminated = exactly 0%; anyone still alive stays strictly between.
  const pOf = id => { const st = statusOf[id]; if(st==='in') return 1; if(st==='out') return 0; const v = rawP(id); return v==null ? null : Math.min(0.999, Math.max(0.001, v)); };
  const recTxt = id => { const r = recOf[id]; return r ? `${r.w}-${r.l}` : ''; };
  const rows = sc.rows.slice().sort((a,b)=> (rank[a.status]-rank[b.status]) || ((pOf(b.id)||0)-(pOf(a.id)||0)) || (b.w-a.w));
  const badge = s => s==='in' ? '<span style="color:var(--green);font-weight:800">IN</span>'
                  : s==='out' ? '<span style="color:var(--red);font-weight:800">OUT</span>'
                  : '<span style="color:var(--gold-deep);font-weight:800">ALIVE</span>';
  const pillColor = p => p==null ? 'var(--muted)' : (p>=0.75 ? 'var(--green)' : (p>=0.3 ? 'var(--gold-deep)' : 'var(--red)'));
  const counts = {in:0, alive:0, out:0}; sc.rows.forEach(r=>{ counts[r.status]++; });
  const plural = k=>k===1?'win':'wins';

  // ---- biggest games of the week --------------------------------------------
  let gamesHtml = '';
  if(sw){
    const gl = sw.games.map((g,gi)=>{
      const aW = sw.cond(gi,0,g.a), aL = sw.cond(gi,1,g.a), bW = sw.cond(gi,1,g.b), bL = sw.cond(gi,0,g.b);
      const swing = Math.abs((aW||0)-(aL||0)) + Math.abs((bW||0)-(bL||0));
      return {g, gi, aW, aL, bW, bL, swing};
    }).sort((x,y)=>y.swing-x.swing);
    const tag = (x,i)=> i===0 ? ['Biggest game of the week','gm2-high'] : x.swing>=0.8 ? ['High stakes','gm2-high'] : x.swing>=0.3 ? ['Medium stakes','gm2-mid'] : ['Low stakes','gm2-low'];
    const clamp01 = v=>Math.max(0,Math.min(1,v==null?0:v));
    const bar = (id, w, l)=>{
      const st = statusOf[id], now = clamp01(pOf(id));
      const nmHtml = `<span class="gm2-n">${currentTeamName(id)} <i>${recTxt(id)}</i></span>`;
      if(st==='in' || st==='out') return `<div class="gm2-team">${nmHtml}<span class="gm2-lock ${st==='in'?'in':'out'}">${st==='in'?'Already in':'Eliminated'}</span></div>`;
      const arr = (to,cls)=>{ const t = clamp01(to), a = Math.min(now,t), wd = Math.abs(t-now)*100; return wd<0.8 ? '' : `<span class="gm2-arr ${cls} ${t>=now?'r':'l'}" style="left:${(a*100).toFixed(1)}%;width:${wd.toFixed(1)}%"></span>`; };
      return `<div class="gm2-team">${nmHtml}<div class="gm2-track" role="img" aria-label="Playoff chance ${scenarioPct(l)} with a loss, ${scenarioPct(w)} with a win">${arr(l,'loss')}${arr(w,'win')}<span class="gm2-now" style="left:${(now*100).toFixed(1)}%"></span></div><span class="gm2-v"><b class="gw">${scenarioPct(w)}</b> win &middot; <b class="gl">${scenarioPct(l)}</b> loss</span></div>`;
    };
    gamesHtml = `<div class="section-title" style="margin-top:18px;font-size:14px">Week ${sw.week}: games that matter most <span class="sub">ranked by how much the result moves playoff chances</span></div>
      <div class="gm2-key"><span class="gm2-key-arr w">&rarr;</span> playoff chance after a win <span class="gm2-key-arr l">&larr;</span> after a loss <span class="gm2-key-tick"></span> today</div>
      <div class="gm2-list">${gl.map((x,i)=>{ const [lab,cls]=tag(x,i); return `<div class="gm2-card ${cls}${i===0?' gm2-top':''}">
        <div class="gm2-head"><span class="gm2-rank">${i+1}</span><span class="gm2-title">${currentTeamName(x.g.a)} <em>vs</em> ${currentTeamName(x.g.b)}</span><span class="gm2-swing">${Math.round(x.swing*100)} pt swing</span></div>
        ${bar(x.g.a,x.aW,x.aL)}${bar(x.g.b,x.bW,x.bL)}
        </div>`; }).join('')}</div>
      <p class="note" style="margin-top:6px">Swing adds the two teams' gaps between a win and a loss. Percentages come from ${sw.sims.toLocaleString()} simulated finishes of the season.</p>`;
  }

  // ---- per-team detail ------------------------------------------------------
  const remWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff && !(MATCHUPS[year]||[]).some(m=>!m.playoff && m.w===w.w));
  const lastIn = pic.field[pic.field.length-1], firstOut = pic.order[pic.field.length];
  function cutLine(id){
    const r = recOf[id]; if(!r) return '';
    const pos = pic.field.indexOf(id);
    const lead = pic.leaders[id] ? ` as the ${pic.leaders[id]} leader` : '';
    if(pos>=0){
      const out = firstOut && recOf[firstOut];
      let t = `Holds seed ${pos+1} of ${pic.field.length}${lead}`;
      if(out){
        const gap = r.w - out.w, pfGap = r.pf - out.pf;
        t += gap>0 ? `, ${gap} win${gap===1?'':'s'} clear of the first team out (${currentTeamName(firstOut)}).` : (gap===0 ? `, level on wins with the first team out (${currentTeamName(firstOut)}) and ${pfGap>=0?'ahead':'behind'} by ${Math.abs(pfGap).toFixed(0)} points scored.` : `, behind ${currentTeamName(firstOut)} on wins but inside on the division tiebreak.`);
      } else t += '.';
      return t;
    }
    const cut = recOf[lastIn];
    if(!cut) return '';
    const gap = cut.w - r.w, pfGap = cut.pf - r.pf;
    return gap>0 ? `Currently out: ${gap} win${gap===1?'':'s'} behind the last playoff spot (${currentTeamName(lastIn)}) and ${Math.abs(pfGap).toFixed(0)} points ${pfGap>0?'behind':'ahead'} in scoring.` : `Currently out: level on wins with the last playoff spot (${currentTeamName(lastIn)}) but ${Math.abs(pfGap).toFixed(0)} points ${pfGap>0?'behind':'ahead'} on the points tiebreak.`;
  }
  function ladder(r){
    return `<div class="sc-line"><span class="sc-k">Chance by final wins</span> ${r.ladder.map(x=>{
      const win = r.w + x.k;
      if(x.kind==='in') return `<span class="sc-chip" style="color:var(--green);border-color:var(--green)">${x.k} ${plural(x.k)} (${win}-${(r.l+r.R-x.k)}): in</span>`;
      if(x.kind==='out') return `<span class="sc-chip" style="color:var(--red);border-color:var(--red)">${x.k} ${plural(x.k)} (${win}-${(r.l+r.R-x.k)}): out</span>`;
      const p = Math.min(99, Math.max(1, Math.round(x.pct)));
      return `<span class="sc-chip" style="color:var(--gold-deep);border-color:var(--gold-deep)">${x.k} ${plural(x.k)} (${win}-${(r.l+r.R-x.k)}): ${p}%</span>`;
    }).join('')}</div>`;
  }
  function nextGame(id){
    if(!sw) return '';
    const gi = sw.games.findIndex(g=>g.a===id||g.b===id); if(gi<0) return '';
    const g = sw.games[gi], me = g.a===id ? 0 : 1, opp = me===0 ? g.b : g.a;
    const w = sw.cond(gi,me,id), l = sw.cond(gi,1-me,id);
    const drop = (w!=null&&l!=null) ? Math.round((w-l)*100) : null;
    return `<div class="sc-line"><span class="sc-k">Week ${sw.week} vs ${currentTeamName(opp)} (${recTxt(opp)}, ${scenarioPct(pOf(opp), true)} to make it)</span> In <b style="color:var(--green)">${scenarioPct(w)}</b> with a win, <b style="color:var(--red)">${scenarioPct(l)}</b> with a loss${drop!=null?` &mdash; a ${drop}-point swing`:''}.</div>`;
  }
  function schedule(id){
    const bits = [];
    remWeeks.forEach(w=>{
      w.g.forEach(([tA,tB])=>{
        const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
        if(a!==id && b!==id) return;
        const opp = a===id ? b : a;
        const op = pOf(opp);
        const race = op!=null && op>=0.2 && op<=0.9;
        bits.push(`<span class="sc-chip${race?' sc-race':''}" title="${race?'Direct playoff rival (20% to 90% to make it)':''}">Wk ${w.w} ${currentTeamName(opp)} ${recTxt(opp)}</span>`);
      });
    });
    return bits.length ? `<div class="sc-line"><span class="sc-k">Remaining games</span> ${bits.join('')}</div>` : '';
  }
  function rooting(id){
    if(!sw) return '';
    const mine = sw.games.findIndex(g=>g.a===id||g.b===id);
    const list = [];
    sw.games.forEach((g,gi)=>{
      if(gi===mine) return;
      const pa = sw.cond(gi,0,id), pb = sw.cond(gi,1,id);
      if(pa==null||pb==null) return;
      const d = pa-pb;
      if(Math.abs(d)>=0.02) list.push({team: d>0?g.a:g.b, other: d>0?g.b:g.a, d:Math.abs(d)});
    });
    list.sort((x,y)=>y.d-x.d);
    if(!list.length) return '';
    return `<div class="sc-line"><span class="sc-k">Root for (week ${sw.week})</span> ${list.slice(0,3).map(x=>`${currentTeamName(x.team)} over ${currentTeamName(x.other)} <span class="note">(+${Math.round(x.d*100)} pts)</span>`).join(' &middot; ')}</div>`;
  }
  const css = `<style>.sc-line{margin-top:6px;font-size:12px;line-height:1.5}.sc-k{display:block;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}.sc-chip{display:inline-block;padding:1px 7px;margin:2px 4px 2px 0;border:1px solid var(--muted);border-radius:10px;font-size:11px;white-space:nowrap}.sc-race{font-weight:800;border-width:2px}.sc-det{margin-top:4px}.sc-det>summary{cursor:pointer;font-size:11px;font-weight:700;color:var(--gold-deep);list-style:none}.sc-det>summary::-webkit-details-marker{display:none}.sc-det[open]>summary{margin-bottom:2px}.sc-pill{display:inline-block;margin-left:6px;padding:0 7px;border-radius:10px;font-size:11px;font-weight:800;color:#fff;vertical-align:1px}</style>`;
  return css + `<p class="note" style="margin-bottom:10px">Every possible result of the remaining ${sc.games} games was played out against today's records (${sc.weeksLeft} week${sc.weeksLeft===1?'':'s'} left). Division leaders get the top seeds; ties are broken by points scored. ${counts.in} clinched, ${counts.alive} alive, ${counts.out} out. The percentage next to each name is that team's chance to make the playoffs (same projection as the Standings column). In each team's remaining games, bold opponents are direct playoff rivals (20% to 90% to make it).</p>
    <p style="margin:0 0 8px"><button type="button" class="filter-chip chip-sm" onclick="document.querySelectorAll('#scenarioWrap .sc-det').forEach(d=>d.open=true)">Expand all</button> <button type="button" class="filter-chip chip-sm" onclick="document.querySelectorAll('#scenarioWrap .sc-det').forEach(d=>d.open=false)">Collapse all</button></p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Record</th><th>Status</th><th>What it takes</th></tr></thead><tbody>
    ${rows.map(r=>{ const p = pOf(r.id); return `<tr><td class="team-name" style="white-space:nowrap;vertical-align:top">${currentTeamName(r.id)}${p!=null?`<span class="sc-pill" style="background:${pillColor(p)}" title="Chance to make the playoffs">${scenarioPct(p, true)}</span>`:''}</td><td class="num-cell" style="vertical-align:top">${r.w}-${r.l}</td><td style="vertical-align:top">${badge(r.status)}</td><td style="white-space:normal;min-width:300px">${scenarioSentence(r, true)}<details class="sc-det"><summary>Show details</summary><div class="sc-line">${cutLine(r.id)}</div>${r.status==='alive'||r.status==='in'?ladder(r):''}${r.status!=='out'?nextGame(r.id):''}${schedule(r.id)}${r.status==='alive'?rooting(r.id):''}</details></td></tr>`; }).join("")}
    </tbody></table></div>` + gamesHtml;
}

function pageLiveSeason(){
  const year = Math.max(...Object.keys(MATCHUPS).map(Number));
  if(!MATCHUPS[year] || !MATCHUPS[year].length){
    return `<div class="section-title">Current Season</div><p class="note">No data for ${year} yet.</p>`;
  }
  const standings = computeCurrentStandings(year);
  const sosById = {};
  computeSOS(year).forEach(r=>{ sosById[r.id] = r; });
  const allPlay = computeAllPlayRecord(year);
  const weeks = [...MATCHUPS[year]].sort((a,b)=>a.w-b.w);

  const regWeeksPlayed = weeks.filter(w=>!w.playoff).map(w=>w.w);
  const lastWeekNum = regWeeksPlayed.length ? Math.max(...regWeeksPlayed) : null;
  const powerNow = computePowerRankingsV2(year);
  const powerPrev = lastWeekNum && lastWeekNum>1 ? computePowerRankingsV2(year, lastWeekNum-1) : [];
  const prevRankById = {};
  powerPrev.forEach(r=>{ prevRankById[r.owner] = r.rank; });
  const prevStandings = lastWeekNum && lastWeekNum>1 ? computeStandingsThroughWeek(year, lastWeekNum-1) : [];
  const prevStandingRankById = {};
  prevStandings.forEach(r=>{ prevStandingRankById[r.owner] = r.rank; });
  const rankByWeek = computePowerRankingsByWeek(year);


  // Championship Odds (2,000-sim Monte Carlo) is the heaviest computation on this
  // page -- it's deferred until just after first paint (see fillChampionshipOdds,
  // scheduled from attachPageHandlers) so the rest of Current Season renders
  // instantly and those two columns show a loading skeleton in the meantime.
  const allPlayById = {}; allPlay.forEach(r=>{ allPlayById[r.owner]=r; });
  const lastWeek = getLastWeekGames();
  const magicByOwner = computeMagicNumbers(year);

  return `
    <div class="section-title">Current Season <span class="sub">${year}</span></div>
    ${lastWeek ? `
    <div class="ticker-wrap">
      <div class="ticker-track">
        <span class="ticker-label">${lastWeek.year} WK ${lastWeek.week}${lastWeek.playoff?' &middot; '+lastWeek.playoff.toUpperCase():''} FINAL</span>
        ${lastWeek.items.map(i=>`<span class="ticker-item">${i}</span>`).join("")}
        <span class="ticker-label">${lastWeek.year} WK ${lastWeek.week}${lastWeek.playoff?' &middot; '+lastWeek.playoff.toUpperCase():''} FINAL</span>
        ${lastWeek.items.map(i=>`<span class="ticker-item">${i}</span>`).join("")}
      </div>
    </div>` : ''}
    ${renderJumpNav([
      {id:'jump-cs-standings',label:'Standings'},{id:'jump-cs-scenarios',label:'Scenarios'},{id:'jump-cs-milestones',label:'Milestones'},
      {id:'jump-cs-tiers',label:'Contender Tiers'},{id:'jump-cs-power',label:'Power Rankings'},{id:'jump-primetime',label:'Primetime'},{id:'jump-cs-positional',label:'Positional Strength'},
      {id:'jump-cup',label:"Commissioner's Cup"},{id:'jump-cs-schedule',label:'Schedule'},
      {id:'jump-cs-bench',label:'Bench'},{id:'jump-cs-rosters',label:'Rosters'},
      ...lgxJump(year)
    ])}
    <div id="jump-cs-standings" class="section-title">${iconSvg('standings')}Standings <span class="sub">record, points and playoff position</span></div>
    ${(()=>{
      const divNames = Object.keys(CURRENT_DIVISIONS);
      const covered = new Set(divNames.flatMap(d=>CURRENT_DIVISIONS[d]));
      const unassigned = standings.filter(r=>!covered.has(r.owner)).map(r=>r.owner);
      const groups = divNames.map(name=>({name, owners: CURRENT_DIVISIONS[name]}));
      if(unassigned.length) groups.push({name:"Other", owners: unassigned});
      const standingsById = {}; standings.forEach(r=>{ standingsById[r.owner]=r; });
      // Playoff picture: division leaders always make the field and get the top seeds.
      const pic = playoffPictureFor(standings);
      const gbs = gbSplit(standings, CURRENT_SEASON_PLAYOFF_SPOTS);
      const pfRankById = {}; standings.slice().sort((a,b)=>b.pf-a.pf).forEach((r,i)=>{ pfRankById[r.owner]=i+1; });
      const streakById = currentActiveStreaks(year);
      const wk1ById = {}; { const sw = computeStandingsByWeek(year); Object.keys(sw.series).forEach(id=>{ wk1ById[id] = sw.series[id].filter(x=>x===1).length; }); }
      const divRecById = {};
      { const divOfOwner = {}; Object.keys(CURRENT_DIVISIONS).forEach(d=>CURRENT_DIVISIONS[d].forEach(id=>{ divOfOwner[id]=d; }));
        (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
          const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
          if(!a || !b || !divOfOwner[a] || divOfOwner[a]!==divOfOwner[b]) return;
          (divRecById[a]=divRecById[a]||[0,0]); (divRecById[b]=divRecById[b]||[0,0]);
          if(sA>sB){ divRecById[a][0]++; divRecById[b][1]++; } else { divRecById[b][0]++; divRecById[a][1]++; }
        })); }
      const prevPosById = {};
      if(prevStandings.length) playoffPictureFor(prevStandings).order.forEach((id,i)=>{ prevPosById[id] = i+1; });
      const headRow = `<tr><th>#</th><th class="team-col">Team</th><th class="num-cell">W-L</th>${gbHeadHtml(gbs,true)}<th class="num-cell" data-tip="Points for.">PF</th><th class="num-cell" data-tip="Points against.">PA</th><th class="num-cell ext-col" data-tip="Points for per game.">PF/G</th><th class="num-cell ext-col" data-tip="Points against per game.">PA/G</th><th class="num-cell ext-col" data-tip="Rank in points for, 1 = most. Points for is the playoff tiebreaker after record.">PF Rk</th><th class="num-cell" data-tip="Strength of schedule: how well every other team would have done on this team's schedule so far. 100 = league-average schedule; above 100 is tougher, below is easier.">SOS</th><th class="num-cell" data-tip="All-play record: record if every team had played this team's exact schedule of weekly scores against all 11 opponents, not just their real one.">AP W-L</th><th class="num-cell" data-tip="Playoff odds from a 2,000-simulation Monte Carlo projection of the rest of the season.">Playoff%</th><th class="num-cell" data-tip="Title odds from a 2,000-simulation Monte Carlo projection of the rest of the season.">Title%</th><th class="num-cell ext-col" data-tip="Chance of finishing as the 1 seed (the first-round bye) in a 2,000-simulation Monte Carlo projection of the rest of the season.">1-Seed%</th><th class="num-cell ext-col" data-tip="Current streak: W = wins in a row, L = losses in a row.">Streak</th><th class="num-cell ext-col" data-tip="Record against teams in the same division.">Div Rec</th><th class="num-cell ext-col" data-tip="Weeks in 1st place: regular-season weeks this team sat first in the standings (record, then points for) after that week's games.">Weeks in 1st</th></tr>`;
      function rowHtml(r, idSuffix='', pos=null, prevPos=null, lead=null){
        const ap = allPlayById[r.owner];
        const shownRank = pos!=null ? pos : r.rank;
        const prevRank = pos!=null ? prevPos : prevStandingRankById[r.owner];
        const rankDelta = prevRank!=null ? prevRank - shownRank : null;
        const rankArrow = rankDelta==null ? ''
          : rankDelta>0 ? `<span style="color:var(--green);font-size:10px;font-weight:800;margin-left:4px" title="Up ${rankDelta} from last week">&#9650;${rankDelta}</span>`
          : rankDelta<0 ? `<span style="color:var(--red);font-size:10px;font-weight:800;margin-left:4px" title="Down ${-rankDelta} from last week">&#9660;${-rankDelta}</span>`
          : `<span style="color:var(--muted);font-size:10px;margin-left:4px" title="Unchanged from last week">&mdash;</span>`;
        const mn = magicByOwner[r.owner];
        let magicCell = '&mdash;';
        if(mn){
          if(mn.status==='in'){
            magicCell = mn.clinched
              ? `<span style="color:var(--green);font-weight:800" title="Clinched a playoff spot">IN</span>`
              : `<span title="${mn.value} more combined win${mn.value===1?'':'s'} (by this team) / loss${mn.value===1?'':'es'} (by the bubble team) to clinch">${mn.value}</span>`;
          } else {
            magicCell = mn.eliminated
              ? `<span style="color:var(--red);font-weight:800" title="Mathematically eliminated from the current playoff field">E</span>`
              : (mn.value==null ? '&mdash;' : `<span title="${mn.value} more combined win${mn.value===1?'':'s'} (by this team) / loss${mn.value===1?'':'es'} (by the bubble-in team) to stay alive">${mn.value}</span>`);
          }
        }
        return `<tr data-owner="${r.owner}" class="focus-row-target">
          <td class="num-cell">${shownRank}${rankArrow}</td>
          <td class="team-name">${currentTeamName(r.owner)}${divLeaderMarkHtml(pic.leaders[r.owner])}</td>
          <td class="num-cell">${r.w}-${r.l}</td>
          ${gbCellsHtml(gbs, r.owner, true)}
          <td class="num-cell">${r.pf.toFixed(1)}</td>
          <td class="num-cell">${r.pa.toFixed(1)}</td>
          <td class="num-cell ext-col">${r.games ? (r.pf/r.games).toFixed(1) : '&mdash;'}</td>
          <td class="num-cell ext-col">${r.games ? (r.pa/r.games).toFixed(1) : '&mdash;'}</td>
          <td class="num-cell ext-col">${pfRankById[r.owner]!=null ? pfRankById[r.owner] : '&mdash;'}</td>
          <td class="num-cell">${sosById[r.owner] ? sosById[r.owner].index.toFixed(0) : '&mdash;'}</td>
          <td class="num-cell">${ap ? `${ap.w}-${ap.l}` : '&mdash;'}</td>
          <td class="num-cell"><span id="mpCell${idSuffix}-${r.owner}"><span class="skeleton" style="width:24px">--</span></span></td>
          <td class="num-cell"><span id="wlCell${idSuffix}-${r.owner}"><span class="skeleton" style="width:24px">--</span></span></td>
          <td class="num-cell ext-col"><span id="osCell${idSuffix}-${r.owner}"><span class="skeleton" style="width:24px">--</span></span></td>
          <td class="num-cell ext-col">${streakById[r.owner] ? (streakById[r.owner].win?'W':'L')+streakById[r.owner].len : '&mdash;'}</td>
          <td class="num-cell ext-col">${divRecById[r.owner] ? divRecById[r.owner][0]+'-'+divRecById[r.owner][1] : '0-0'}</td>
          <td class="num-cell ext-col">${wk1ById[r.owner]!=null ? wk1ById[r.owner] : 0}</td>
        </tr>`;
      }
      const standingsView = window._standingsView==='league' ? 'league' : 'division';
      const leagueRows = pic.order.map(id=>standingsById[id]).filter(Boolean);
      return `<div class="view-toggle" id="standingsViewToggle" style="margin-bottom:12px">
        <button type="button" class="toggle-btn${standingsView==='division'?' active':''}" data-view="division" onclick="setStandingsView('division')">Division</button>
        <button type="button" class="toggle-btn${standingsView==='league'?' active':''}" data-view="league" onclick="setStandingsView('league')">League</button>
        ${gbs.hasWc ? `<button type="button" class="toggle-btn${window._standingsExpanded?' active':''}" id="standingsExpandBtn" onclick="toggleStandingsExpanded()" title="Show games back of the last wild card spot">Expanded</button>` : ''}
      </div>
      <div id="standingsLeagueView" style="display:${standingsView==='league'?'block':'none'}">
        <div class="table-wrap standings-wrap">
          <table class="table-compact division-table league-sort no-collapse${window._standingsExpanded?' extended':''}" id="leagueTable">
            <thead>${headRow}</thead>
            <tbody>${leagueRows.map((r,i)=>(i===CURRENT_SEASON_PLAYOFF_SPOTS ? `<tr class="playoff-line-row"><td colspan="20" style="padding:2px 0"><div style="border-top:2px dashed var(--gold-deep)" title="Playoff line: top ${CURRENT_SEASON_PLAYOFF_SPOTS} make the playoffs"></div></td></tr>` : '') + rowHtml(r,'L',i+1,prevPosById[r.owner]!=null?prevPosById[r.owner]:null,gbLeader(leagueRows))).join("")}</tbody>
          </table>
        </div>
        <p class="note" style="margin-top:8px"><span id="leagueSortNote"></span>The ${CURRENT_SEASON_PLAYOFF_SPOTS}-team playoff field is above the dashed line: the two division leaders (${DIV_LEADER_MARK}) are always in and seeded first, then the best remaining records (win%, then points for). Teams below the line are ranked by record.</p>
      </div>
      <div class="division-grid" id="standingsBody" data-year="${year}" style="display:${standingsView==='division'?'grid':'none'}">
        ${groups.map(g=>{
          const rows = g.owners.map(id=>standingsById[id]).filter(Boolean).sort((a,b)=>b.pct-a.pct || b.pf-a.pf);
          return `<div>
            <div class="division-name">${g.name}</div>
            <div class="table-wrap standings-wrap">
            <table class="sortable table-compact division-table no-collapse${window._standingsExpanded?' extended':''}">
              <thead>${headRow}</thead>
              <tbody>${rows.map(r=>rowHtml(r,'',null,null,gbLeader(rows))).join("")}</tbody>
            </table>
            </div>
          </div>`;
        }).join("")}
      </div>
      `;
    })()}

    <div id="jump-cs-scenarios" class="section-title" style="margin-top:24px;">${iconSvg('target')}Playoff Scenarios <span class="sub">what each team needs to make the playoffs</span></div>
    <div id="scenarioWrap">${(()=>{ const w = nextUnplayedWeek(); const left = ((FULL_SCHEDULE[year]||[]).filter(x=>!x.playoff).length) - (MATCHUPS[year]||[]).filter(x=>!x.playoff).length; return left<=SCENARIO_WEEKS_LEFT && left>0 ? '<p class="note">Working out every scenario&hellip;</p>' : renderPlayoffScenariosHtml(year); })()}</div>

    ${milestoneWatchHtml(year, 10)}

    ${playoffBracketHtml(year)}
    ${oddsHistoryHtml(year)}
    ${pointsBySourceHtml(year)}
    ${rosterConstructionHtml(year)}

    <div id="jump-cs-tiers" class="section-title" style="margin-top:24px;">${iconSvg('target')}Contender Tiers <span class="sub">who is in the title race, who is on the bubble, who needs help</span></div>
    <div id="contenderTiers"><p class="note">Working out the tiers&hellip;</p></div>

    <div id="jump-cs-power" class="section-title" style="margin-top:24px;">${iconSvg('power')}Power Rankings</div>
    <div class="table-wrap" style="max-width:760px">
    <table class="sortable table-compact">
      <thead><tr><th>#</th><th>Team</th><th class="num-cell">Record</th><th class="num-cell" data-tip="Win-loss record over the last 3 games played.">Last 3</th><th class="num-cell" data-tip="Average of the last 3 games played.">Last 3 Avg</th><th class="num-cell" data-tip="Composite Power Score: 40% win%, 25% last-3 average PF, 20% Pythagorean win%, 15% all-play win%. Base 100.">Power Score</th><th data-tip="Power Rankings rank, week by week this season. Green = trending up, red = trending down.">Trend</th></tr></thead>
      <tbody>
        ${powerNow.map(r=>{
          const prev = prevRankById[r.owner];
          let moveHtml = `<span class="note">&mdash;</span>`;
          if(prev!=null){
            const delta = prev - r.rank;
            if(delta>0) moveHtml = `<span class="luck-pos">&#9650;${delta}</span>`;
            else if(delta<0) moveHtml = `<span class="luck-neg">&#9660;${Math.abs(delta)}</span>`;
            else moveHtml = `<span class="note">&#9679;</span>`;
          }
          return `<tr data-owner="${r.owner}" class="focus-row-target">
            <td class="num-cell">${r.rank} <span style="font-size:10px">${moveHtml}</span></td>
            <td class="team-name">${currentTeamName(r.owner)}</td>
            <td class="num-cell">${r.w}-${r.l}</td>
            <td class="num-cell">${r.l3w}-${r.l3l}</td>
            <td class="num-cell">${r.recentAvg.toFixed(1)}</td>
            <td class="num-cell" title="Win ${pctFmt(r.winPct)} &middot; Last 3 ${r.recentAvg.toFixed(2)} &middot; Pythagorean ${pctFmt(r.pyth)} &middot; All-play ${pctFmt(r.allPlay)}">${Math.round(r.powerScore)}</td>
            <td>${renderRankSparkline(rankByWeek.series[r.owner]||[], rankByWeek.ids.length)}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    </div>
    <p class="note" style="margin-top:6px">Power Score (100 = average): 40% win% &middot; 25% last-3 average PF &middot; 20% Pythagorean win% &middot; 15% all-play win%.</p>


    <div id="jump-primetime" class="section-title" style="margin-top:24px;">${iconSvg('spotlight')}Primetime Performance</div>
    ${(()=>{
      const trackedWeeks = Object.keys(PRIMETIME_SCHEDULE[year]||{}).map(Number).sort((a,b)=>a-b);
      const hasPlayoffBracket = !!PLAYOFF_QUALIFIERS[year];
      if(!trackedWeeks.length && !hasPlayoffBracket){
        return `<p class="note">No primetime time-slot data tracked yet this season.</p>`;
      }
      const splits = computePrimetimeSplits(year);
      const weekWord = trackedWeeks.length>1 ? 'Weeks' : 'Week';
      const regWeekNote = trackedWeeks.length ? `in the weeks they landed Thursday, Sunday, or Monday Night, vs. every other tracked week (${weekWord.toLowerCase()} tracked so far: ${trackedWeeks.join(', ')})` : `in the regular season`;
      const playoffNote = hasPlayoffBracket ? ` Playoff games count as primetime when they're still on the championship path (winners bracket), and non-primetime once eliminated from the title and playing for seeding only (losers bracket).` : '';
      return `
      
      <div class="table-wrap">
      <table class="sortable table-compact">
        <thead>
          <tr>
            <th rowspan="2">Team</th>
            <th class="group-head" colspan="5">Primetime</th>
            <th class="group-head col-divider" colspan="5">Non-Primetime</th>
            <th class="group-head col-divider" colspan="2">Difference</th>
          </tr>
          <tr>
            <th class="num-cell" data-tip="Games in a tracked Thursday/Sunday/Monday Night slot, plus any playoff game still on the championship path (winners bracket).">GP</th>
            <th class="num-cell">Record</th>
            <th class="num-cell">W%</th>
            <th class="num-cell">PF</th>
            <th class="num-cell">PF Avg</th>
            <th class="num-cell col-divider" data-tip="Every other tracked week this team wasn't in a primetime slot, plus any playoff game after elimination from the title (losers bracket).">GP</th>
            <th class="num-cell">Record</th>
            <th class="num-cell">W%</th>
            <th class="num-cell">PF</th>
            <th class="num-cell">PF Avg</th>
            <th class="num-cell col-divider" data-tip="Primetime PF Avg minus Non-Primetime PF Avg. Positive = scores more in primetime.">PF per Game</th>
            <th class="num-cell" data-tip="Primetime W% minus Non-Primetime W%. Positive = wins more in primetime.">W%</th>
          </tr>
        </thead>
        <tbody>
          ${[...splits].sort((a,b)=>(b.diff??-999)-(a.diff??-999)).map(r=>`
          <tr data-owner="${r.owner}" class="focus-row-target">
            <td class="team-name">${currentTeamName(r.owner)}</td>
            <td class="num-cell">${r.ptGames}</td>
            <td class="num-cell">${r.ptGames ? `${r.ptW}-${r.ptL}` : '&mdash;'}</td>
            <td class="num-cell">${r.ptPct!=null ? pctFmt(r.ptPct) : '&mdash;'}</td>
            <td class="num-cell">${r.ptGames ? r.ptPf.toFixed(1) : '&mdash;'}</td>
            <td class="num-cell">${r.ptAvg!=null ? r.ptAvg.toFixed(1) : '&mdash;'}</td>
            <td class="num-cell col-divider">${r.regGames}</td>
            <td class="num-cell">${r.regGames ? `${r.regW}-${r.regL}` : '&mdash;'}</td>
            <td class="num-cell">${r.regPct!=null ? pctFmt(r.regPct) : '&mdash;'}</td>
            <td class="num-cell">${r.regGames ? r.regPf.toFixed(1) : '&mdash;'}</td>
            <td class="num-cell">${r.regAvg!=null ? r.regAvg.toFixed(1) : '&mdash;'}</td>
            <td class="num-cell col-divider" style="font-weight:700;${r.diff==null?'':r.diff>=0?'color:var(--green)':'color:var(--red)'}">${r.diff!=null ? (r.diff>=0?'+':'')+r.diff.toFixed(1) : '&mdash;'}</td>
            <td class="num-cell" style="font-weight:700;${r.diffPct==null?'':r.diffPct>=0?'color:var(--green)':'color:var(--red)'}">${r.diffPct!=null ? (r.diffPct>=0?'+':'&minus;')+pctFmt(Math.abs(r.diffPct)) : '&mdash;'}</td>
          </tr>`).join("")}
        </tbody>
      </table>
      </div>`;
    })()}

    <div id="jump-cs-positional" class="section-title" style="margin-top:24px;">${iconSvg('power')}Positional Strength <span class="info-i" data-tip="Average Site Model trade value of each team&#39;s best healthy lineup at each position (QB, RB, WR, TE, FLEX). IR players are excluded.">&#9432;</span></div>
    
    ${renderPositionalHeatmapHtml()}


    ${renderCommissionersCupHtml(year)}

    <div id="jump-cs-schedule" class="section-title" style="margin-top:24px;">${iconSvg('schedule')}Season Schedule <span class="sub">every game, with rivalry flags</span></div>
    <details class="th-collapse"><summary>Show schedule</summary>${renderSeasonScheduleHtml(year)}</details>

    <div id="jump-cs-bench" class="section-title" style="margin-top:24px;">${iconSvg('bench')}Bench Management <span class="sub">points left on the bench this season</span></div>
    ${renderBenchManagementHtml(year)}

    <div id="jump-cs-rosters" class="section-title" style="margin-top:24px;">${iconSvg('roster')}Team Rosters <span class="sub">current lineups by team</span></div>
    ${renderRostersHtml(year)}

    <div class="footnotes">
      <p>SOS measures how well every other team would have done on this team's schedule so far, replaying its opponents week by week with the real scores. 100 is a league-average schedule; above 100 is tougher, below 100 is easier (each 1% drop in the other teams' win rate adds 1.5 points).</p>
      <p>All-Play Record compares each team's weekly score against every OTHER team's score that week, not just their actual opponent &mdash; a truer read on who's really playing well than the schedule-dependent real record, especially early in a season.</p>
      <p>Power Rankings are a composite Power Score -- 40% actual win%, 25% last-3 average points for, 20% Pythagorean win% (the win% implied by points for and against, exponent 2.4), and 15% all-play win% (record against all 11 teams every week). Each input is standardized across the league and rescaled so 100 is average. The up/down arrow compares to the ranking as of the prior week.</p>
      <p>Championship Odds run 5,000 simulated seasons using this season's data only: each remaining game is scored using each team's own projected points-per-game (blended from this season's actual PPG and their current roster's Site Model-implied scoring, weighted toward the roster the fewer games they've played) and that team's own week-to-week scoring volatility, shrunk toward the league-wide figure for small samples -- so a historically streaky roster is simulated with wider variance than a steady one. Standings are ranked by simulated wins (ties by points for). Each division's leader auto-qualifies and gets a top-two seed per League Bylaws Article V.1, with the remaining ${CURRENT_SEASON_PLAYOFF_SPOTS-2} spots going to the next-best records league-wide; that ${CURRENT_SEASON_PLAYOFF_SPOTS}-team field plays out a simulated single-elimination bracket. Hover a team's Playoff Odds cell for their projected final record and how often they land the overall 1-seed. Divisions for the season in progress are entered by hand and the format is an assumption until the real bracket is set &mdash; treat these as rough odds, not certainties, especially in the season's first few weeks when there's little current-season data to project from.</p>
    </div>
  `;
}

// Runs the 2,000-sim Championship Odds Monte Carlo after Current Season's first
// paint (called from attachPageHandlers via setTimeout) and fills in the
// skeleton-loading Playoff Odds / Title Odds cells left by pageLiveSeason.
// Current Season standings: Division (two tables) vs. League (one table,
// playoff line after the top 7). The choice sticks for the rest of the visit.
function toggleStandingsExpanded(){
  window._standingsExpanded = !window._standingsExpanded;
  document.querySelectorAll('#leagueTable, #standingsBody table').forEach(t=>t.classList.toggle('extended', window._standingsExpanded));
  const b = document.getElementById('standingsExpandBtn'); if(b) b.classList.toggle('active', window._standingsExpanded);
}
function setStandingsView(view){
  window._standingsView = view==='league' ? 'league' : 'division';
  const lg = document.getElementById('standingsLeagueView');
  const dv = document.getElementById('standingsBody');
  if(lg) lg.style.display = window._standingsView==='league' ? 'block' : 'none';
  if(dv) dv.style.display = window._standingsView==='division' ? 'grid' : 'none';
  document.querySelectorAll('#standingsViewToggle .toggle-btn[data-view]').forEach(b=>{
    b.classList.toggle('active', b.dataset.view===window._standingsView);
  });
}
function renderContenderTiers(year, odds){
  const wrap = document.getElementById('contenderTiers');
  if(!wrap) return;
  const standings = computeCurrentStandings(year);
  const recById = {}; standings.forEach(r=>{ recById[r.owner]=r; });
  const pic = playoffPictureFor(standings);
  const tiers = [
    {key:'bye',  label:'Bye Contenders',  color:'var(--gold-deep)', blurb:'Realistic shot at the 1 seed and the first-round bye.', tip:'Teams with a 15% or better chance to finish as the 1 seed in the simulations. Only the 1 seed skips the first round of the 7-team playoff, so this is the title-favorite group. These teams are almost always playoff locks too (the 1 seed odds already require a top record).',  test:o=>o.oneSeedPct>=0.15},
    {key:'in',   label:'Likely In',       color:'var(--green)',     blurb:'Favored to make the field, but not in the bye race.', tip:'Teams that make the 7-team playoff field in at least 55% of simulations but have under a 15% chance at the 1 seed. They are favored to get in, but would likely play in the first round instead of getting the bye.',    test:o=>o.playoffPct>=0.55},
    {key:'bub',  label:'On the Bubble',   color:'var(--muted)',     blurb:'Playoff odds between 30% and 55%. The next few weeks decide it.', tip:'Teams that make the playoffs in 30% to 55% of simulations. It is close to a coin flip, so one or two results (or a tiebreaker on points for) can move a team in or out of the field.', test:o=>o.playoffPct>=0.30},
    {key:'long', label:'Long Shots',      color:'var(--red)',       blurb:'Below 30% to make the field. Needs wins and help.', tip:'Teams that make the playoffs in fewer than 30% of simulations. They need to win most of their remaining games and get other results to go their way. Not mathematically eliminated unless the odds read 0%.',      test:()=>true}
  ];
  const groups = tiers.map(t=>({...t, rows:[]}));
  odds.slice().sort((a,b)=>b.champPct-a.champPct || b.playoffPct-a.playoffPct).forEach(o=>{
    for(const g of groups){ if(g.test(o)){ g.rows.push(o); break; } }
  });
  const pct = x=>(x*100).toFixed(x>=0.995||x===0?0:1)+'%';
  wrap.innerHTML = `<div class="tiers-grid">` + groups.filter(g=>g.rows.length).map(g=>`
    <div class="card tier-card" style="border-left:4px solid ${g.color}">
      <div class="tier-head"><span style="color:${g.color}">${g.label}<span class="info-i" data-tip="${g.tip}">&#9432;</span></span><span class="note">${g.rows.length} team${g.rows.length===1?'':'s'}</span></div>
      <div class="note" style="margin:0 0 8px">${g.blurb}</div>
      <table class="table-compact tier-table"><thead><tr><th class="team-col">Team</th><th class="num-cell">W-L</th><th class="num-cell">Playoff</th><th class="num-cell">1 Seed</th><th class="num-cell">Title</th></tr></thead><tbody>
      ${g.rows.map(o=>{ const r = recById[o.owner]||{w:0,l:0}; return `<tr><td class="team-name">${currentTeamName(o.owner)}${divLeaderMarkHtml(pic.leaders[o.owner])}</td><td class="num-cell">${r.w}-${r.l}</td><td class="num-cell">${pct(o.playoffPct)}</td><td class="num-cell">${pct(o.oneSeedPct)}</td><td class="num-cell">${pct(o.champPct)}</td></tr>`; }).join('')}
      </tbody></table>
    </div>`).join('') + `</div>
    <p class="note" style="margin-top:8px">Tiers come from the same 5,000-simulation projection as the Standings odds columns, so they shift as results come in. Bye Contenders have a 15% or better chance at the 1 seed; the other tiers go by playoff odds (55% and 30% cutoffs). The ${DIV_LEADER_MARK} marks a division leader.</p>`;
}

// ---- Current Season: odds trajectory --------------------------------------
// Replays the season one week at a time: for each completed week, hides every
// later result (oddsWithDataBefore) and re-runs the same projection the Standings
// odds use. The newest point reuses the live Standings numbers so the chart ends
// exactly where the Standings columns and Contender Tiers are.
const ODDS_TRAJ_SIMS = 2000;
window.ODDS_TRAJ = window.ODDS_TRAJ || {};
function computeOddsTrajectory(year, onProgress){
  return new Promise(resolve=>{
    const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w).sort((a,b)=>a-b);
    const pts = [];
    let i = 0;
    (function step(){
      if(i>=weeks.length){ resolve({weeks, pts}); return; }
      const w = weeks[i];
      let res;
      try{
        if(i===weeks.length-1 && (window.LAST_CHAMP_ODDS||{})[year]) res = window.LAST_CHAMP_ODDS[year];
        else res = oddsWithDataBefore(year, w+1, ()=>simulateChampionshipOdds(year, undefined, ODDS_TRAJ_SIMS));
      }catch(e){ res = []; }
      const m = {}; res.forEach(r=>{ m[r.owner] = {playoff:r.playoffPct, seed:r.oneSeedPct, title:r.champPct}; });
      pts.push(m); i++;
      if(onProgress) onProgress(i/weeks.length);
      setTimeout(step, 0);
    })();
  });
}
function renderOddsTrajectoryUi(year, data){
  const wrap = document.getElementById('oddsTrajectory'); if(!wrap) return;
  const {weeks, pts} = data;
  if(weeks.length<2){ wrap.innerHTML = '<p class="note">The trajectory needs at least two completed weeks.</p>'; return; }
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2" && pts[pts.length-1][id]);
  const METRICS = {playoff:'Make playoffs', seed:'Get the 1 seed', title:'Win the title'};
  const st = {metric:'playoff', focus:'all'};
  wrap.innerHTML = `<div class="chart-toolbar">
      <div class="chip-row" id="otMetric">${Object.keys(METRICS).map(k=>`<span class="filter-chip chip-sm${k===st.metric?' active':''}" data-m="${k}">${METRICS[k]}</span>`).join('')}</div>
      <select id="otFocus" style="min-width:190px"><option value="all">All teams</option><option value="top6">Top 6 right now</option>${ids.map(id=>`<option value="${id}">Highlight: ${currentTeamName(id)}</option>`).join('')}</select>
    </div>
    <div class="chart-wrap" style="height:380px"><canvas id="chartOddsTraj"></canvas></div>
    <div id="otMovers" style="margin-top:12px"></div>
    <p class="note" style="margin-top:8px">Each point is a fresh ${ODDS_TRAJ_SIMS.toLocaleString()}-run simulation that only knows the games played through that week, using the same model as the Standings odds. The last point matches the Standings column. Strength estimates blend in today's rosters, so early weeks lean on current roster values.</p>`;
  const val = (wi,id)=>{ const p = pts[wi][id]; return p ? p[st.metric]*100 : null; };
  function draw(){
    const last = pts.length-1;
    let shown = ids.slice();
    if(st.focus==='top6') shown = ids.slice().sort((a,b)=>val(last,b)-val(last,a)).slice(0,6);
    const focusId = (st.focus!=='all' && st.focus!=='top6') ? st.focus : null;
    renderStaticChart('chartOddsTraj', canvas=>new Chart(canvas, {
      type:'line',
      data:{ labels: weeks.map(w=>'Wk '+w),
        datasets: shown.map(id=>{
          const dim = focusId && id!==focusId, c = ownerColor(id);
          return {label: currentTeamName(id), data: weeks.map((_,wi)=>val(wi,id)),
            borderColor: dim ? c+'44' : c, backgroundColor: dim ? c+'44' : c,
            borderWidth: focusId && id===focusId ? 4 : 2, pointRadius: focusId && id===focusId ? 4 : 2, pointHoverRadius:5, tension:0.25, order: focusId && id===focusId ? 0 : 1};
        })},
      options:{ maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
        plugins:{ legend:{position:'bottom', labels:{usePointStyle:true, boxWidth:8, font:{size:11}}},
          tooltip:{ itemSort:(a,b)=>b.raw-a.raw, callbacks:{label:c=>`${c.dataset.label}: ${c.raw==null?'-':c.raw.toFixed(1)+'%'}`} },
          datalabels:{display:false} },
        scales:{ y:{min:0, max:100, ticks:{callback:v=>v+'%'}, title:{display:true, text:'Chance: '+METRICS[st.metric].toLowerCase()}}, x:{title:{display:true, text:'After week'}} } }
    }));
    // movers: change over the most recent week
    const prev = last-1;
    const mv = ids.map(id=>({id, now:val(last,id), was:val(prev,id)})).filter(x=>x.now!=null && x.was!=null).map(x=>({...x, d:x.now-x.was}));
    const up = mv.slice().sort((a,b)=>b.d-a.d).slice(0,3), dn = mv.slice().sort((a,b)=>a.d-b.d).slice(0,3);
    const line = x=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px dashed var(--line)"><span>${currentTeamName(x.id)}</span><span><span class="note">${x.was.toFixed(0)}% &rarr; ${x.now.toFixed(0)}%</span> <b style="color:${x.d>=0?'var(--green)':'var(--red)'}">${x.d>=0?'+':''}${x.d.toFixed(1)}</b></span></div>`;
    document.getElementById('otMovers').innerHTML = `<div class="tiers-grid">
      <div class="card tier-card" style="border-left:4px solid var(--green)"><div class="tier-head"><span style="color:var(--green)">Biggest risers, week ${weeks[last]}</span></div>${up.map(line).join('')}</div>
      <div class="card tier-card" style="border-left:4px solid var(--red)"><div class="tier-head"><span style="color:var(--red)">Biggest fallers, week ${weeks[last]}</span></div>${dn.map(line).join('')}</div></div>`;
  }
  wrap.querySelector('#otMetric').addEventListener('click', e=>{
    const c = e.target.closest('[data-m]'); if(!c) return;
    st.metric = c.dataset.m;
    wrap.querySelectorAll('#otMetric .filter-chip').forEach(x=>x.classList.toggle('active', x===c));
    draw();
  });
  wrap.querySelector('#otFocus').addEventListener('change', e=>{ st.focus = e.target.value; draw(); });
  draw();
}
function loadOddsTrajectory(year){
  const wrap = document.getElementById('oddsTrajectory'); if(!wrap) return;
  const cached = window.ODDS_TRAJ[year];
  const nWeeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).length;
  if(cached && cached.weeks.length===nWeeks){ renderOddsTrajectoryUi(year, cached); return; }
  computeOddsTrajectory(year, f=>{
    const w = document.getElementById('oddsTrajectory');
    if(w && /Replaying/.test(w.textContent)) w.innerHTML = `<p class="note">Replaying the season week by week&hellip; ${Math.round(f*100)}%</p>`;
  }).then(d=>{ window.ODDS_TRAJ[year] = d; if(document.getElementById('oddsTrajectory')) renderOddsTrajectoryUi(year, d); });
}
function fillChampionshipOdds(year){
  const champOdds = simulateChampionshipOdds(year);
  window.LAST_CHAMP_ODDS = window.LAST_CHAMP_ODDS || {}; window.LAST_CHAMP_ODDS[year] = champOdds;
  renderContenderTiers(year, champOdds);
  champOdds.forEach(r=>{
    const tip = `Proj. final wins: ${r.projWins.toFixed(1)} &middot; 1-seed in ${(r.oneSeedPct*100).toFixed(0)}% of sims`;
    // '' = Division view cells, 'L' = League view cells (same numbers, both kept filled)
    ['', 'L'].forEach(sfx=>{
      const mp = document.getElementById(`mpCell${sfx}-${r.owner}`);
      const wl = document.getElementById(`wlCell${sfx}-${r.owner}`);
      const os = document.getElementById(`osCell${sfx}-${r.owner}`);
      if(os) os.innerHTML = (r.oneSeedPct*100).toFixed(1)+'%';
      if(mp){ mp.innerHTML = (r.playoffPct*100).toFixed(1)+'%'; mp.title = tip; }
      if(wl){ wl.innerHTML = (r.champPct*100).toFixed(1)+'%'; wl.title = tip; }
    });
  });
}

// Matchup Scouting Report -- head-to-head card for the Current Season page,
// built from this season's live standings/power/SOS plus a this-season
// percentile profile for each team (same percentile engine as Team Hub).
function buildScoutingReportHtml(year, idA, idB){
  if(!idA || !idB) return `<p class="note">Pick two teams.</p>`;
  const standings = computeCurrentStandings(year);
  const rowA = standings.find(r=>r.owner===idA), rowB = standings.find(r=>r.owner===idB);
  if(!rowA || !rowB) return `<p class="note">No current-season data for one of these teams yet.</p>`;
  const sosRows = computeSOS(year); const sosById = {}; sosRows.forEach(r=>{ sosById[r.id]=r; });
  const power = computePowerRankingsV2(year); const powerById = {}; power.forEach(r=>{ powerById[r.owner]=r; });
  const allPlay = computeAllPlayRecord(year); const allPlayById = {}; allPlay.forEach(r=>{ allPlayById[r.owner]=r; });
  const h2h = h2hRecord(idA, idB);
  const games = allGames().filter(g=>g.year===year && ((g.oA===idA&&g.oB===idB)||(g.oA===idB&&g.oB===idA))).sort((x,y)=>x.week-y.week);
  const lastMeeting = games.length ? games[games.length-1] : null;
  const initials = id => currentTeamName(id).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");

  const row = (label, a, b) => `<div class="sv left">${a}</div><div class="sl">${label}</div><div class="sv">${b}</div>`;

  const percA = buildTeamPercentiles(idA, year);
  const percB = buildTeamPercentiles(idB, year);

  return `
    <div class="scout-report">
      <div class="scout-head">
        <div class="steam">
          <div class="sname">${currentTeamName(idA)}</div>
          <div class="srank">#${rowA.rank} &middot; ${rowA.w}-${rowA.l}</div>
        </div>
        <div class="svs">VS</div>
        <div class="steam">
          <div class="sname">${currentTeamName(idB)}</div>
          <div class="srank">#${rowB.rank} &middot; ${rowB.w}-${rowB.l}</div>
        </div>
      </div>
      <div class="scout-body">
        <div class="scout-stat-grid">
          ${row('Record', `${rowA.w}-${rowA.l}`, `${rowB.w}-${rowB.l}`)}
          ${row('Points For', rowA.pf.toFixed(1), rowB.pf.toFixed(1))}
          ${row('Points Against', rowA.pa.toFixed(1), rowB.pa.toFixed(1))}
          ${row('SOS Index', sosById[idA]?sosById[idA].index.toFixed(1):'&mdash;', sosById[idB]?sosById[idB].index.toFixed(1):'&mdash;')}
          ${row('Power Rank', powerById[idA]?'#'+powerById[idA].rank:'&mdash;', powerById[idB]?'#'+powerById[idB].rank:'&mdash;')}
          ${row('All-Play W-L', allPlayById[idA]?`${allPlayById[idA].w}-${allPlayById[idA].l}`:'&mdash;', allPlayById[idB]?`${allPlayById[idB].w}-${allPlayById[idB].l}`:'&mdash;')}
        </div>
        <div class="note" style="text-align:center;margin-top:14px">
          ${(h2h.aWins+h2h.bWins)>0
            ? `All-time head-to-head: ${h2h.aWins===h2h.bWins ? `series tied ${h2h.aWins}-${h2h.bWins}` : `${currentTeamName(h2h.aWins>h2h.bWins?idA:idB)} leads ${Math.max(h2h.aWins,h2h.bWins)}-${Math.min(h2h.aWins,h2h.bWins)}`}${lastMeeting?` &middot; met this season Wk ${lastMeeting.week}: ${lastMeeting.tA} ${lastMeeting.sA} &ndash; ${lastMeeting.sB} ${lastMeeting.tB}`:''}`
            : "No head-to-head meetings on record."}
        </div>
        ${(()=>{
          const h2hGames = allGames().filter(g=>(g.oA===idA&&g.oB===idB)||(g.oA===idB&&g.oB===idA)).sort((x,y)=> x.year-y.year || x.week-y.week);
          const last5 = h2hGames.slice(-5);
          if(!last5.length) return '';
          return `
            <div style="display:flex;justify-content:center;gap:4px;margin-top:8px">
              ${last5.map(g=>{
                const aIsA = g.oA===idA;
                const aScore = aIsA?g.sA:g.sB, bScore = aIsA?g.sB:g.sA;
                const aWon = aScore>bScore;
                return `<span title="${g.year} Wk ${g.week}: ${currentTeamName(idA)} ${aScore} &ndash; ${bScore} ${currentTeamName(idB)}" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:10px;font-weight:800;color:#fff;background:${aWon?'var(--green)':'var(--red)'}">${aWon?'W':'L'}</span>`;
              }).join("")}
            </div>
            <div class="note" style="text-align:center;margin-top:4px;font-size:10px">Last ${last5.length} meeting${last5.length===1?'':'s'}, from ${currentTeamName(idA)}'s side &mdash; hover a chip for the score</div>
          `;
        })()}
        <div class="scout-percentiles">
          <div>
            <div class="note" style="font-weight:700;margin-bottom:4px;text-align:center">${currentTeamName(idA)} &middot; ${year} percentile profile</div>
            ${percA ? renderPercentileChart(percA) : '<p class="note">Not enough data yet.</p>'}
          </div>
          <div>
            <div class="note" style="font-weight:700;margin-bottom:4px;text-align:center">${currentTeamName(idB)} &middot; ${year} percentile profile</div>
            ${percB ? renderPercentileChart(percB) : '<p class="note">Not enough data yet.</p>'}
          </div>
        </div>
      </div>
    </div>
  `;
}

// ---- Hover definitions for jargon -------------------------------------------------
// Column headings get a tooltip when they don't already have one, and the first mention of a
// term inside a note or paragraph gets a dotted underline with the same definition.
const GLOSS_TIPS = {
  "SOS": "Strength of schedule: how well every other team would have done on this team's schedule. 100 = a league-average schedule. Above 100 is tougher, below 100 is easier.",
  "AP W-L": "All-play record: the record a team would have if it played all 11 other teams every week, not just its real opponent.",
  "ALL-PLAY": "All-play record: the record a team would have if it played all 11 other teams every week, not just its real opponent.",
  "XW": "Expected wins: a week counts as an expected win when the team scores at or above that week's league average, whoever it played.",
  "XL": "Expected losses: weeks the team scored below that week's league average.",
  "LUCK": "Actual wins minus expected wins. Positive means winning more than the team's scoring suggests.",
  "DIFF": "Points for minus points against.",
  "W%": "Win percentage, shown without a leading zero (.643).",
  "WIN%": "Win percentage, shown without a leading zero (.643).",
  "PF AVG": "Average points scored per game.",
  "GP": "Games played.",
  "PF": "Points for: total points scored.",
  "PA": "Points against: total points allowed.",
  "PLAYOFF%": "Chance of making the playoffs, from simulating the rest of the season.",
  "TITLE%": "Chance of winning the championship, from simulating the rest of the season.",
  "MAGIC #": "Combined wins by this team (and losses by the team on the bubble) needed to clinch a playoff spot, or to stay alive if currently out.",
  "POWER SCORE": "Composite index (100 = average): 40% win%, 25% last-3 average PF, 20% Pythagorean win%, 15% all-play win%.",
  "ELO": "Elo rating: a strength score that rises with wins and moves more after a blowout than a close game."
};
const GLOSS_INLINE = {
  "Site Model": "The site's own player-value scale, a dynasty-market style price for every rostered player. The same value chain drives Positional Strength and trade grades.",
  "All-Play": "All-play record: the record a team would have if it played all 11 other teams every week.",
  "All-play": "All-play record: the record a team would have if it played all 11 other teams every week.",
  "Elo": "Elo rating: a strength score that rises with wins and moves more after a blowout than a close game.",
  "xW": "Expected wins: a week counts as a win when the team scores at or above that week's league average.",
  "Magic #": "Combined results needed to clinch a playoff spot, or to stay alive if currently out."
};
function applyGlossaryTips(root){
  root = root || document.getElementById('app') || document.body;
  root.querySelectorAll('th').forEach(th=>{
    if(th.hasAttribute('data-tip')) return;
    const key = th.textContent.replace(/[\u25B2\u25BC\u2191\u2193]/g,'').trim().toUpperCase();
    if(GLOSS_TIPS[key]) th.setAttribute('data-tip', GLOSS_TIPS[key]);
  });
  const terms = Object.keys(GLOSS_INLINE).sort((a,b)=>b.length-a.length);
  const re = new RegExp('(^|[^A-Za-z#])(' + terms.map(t=>t.replace(/[.*+?^${}()|[\]\\#]/g,'\\$&')).join('|') + ')(?![A-Za-z])');
  root.querySelectorAll('p.note, .note, .sub').forEach(el=>{
    if(el.closest('[data-tip]') || el.querySelector('[data-gloss]')) return;
    const seen = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; while(walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node=>{
      if(node.parentElement.closest('[data-tip],script,style,button,select,option')) return;
      const m = re.exec(node.nodeValue);
      if(!m) return;
      const term = m[2]; if(seen.has(term)) return; seen.add(term);
      const start = m.index + m[1].length;
      const before = node.nodeValue.slice(0,start), after = node.nodeValue.slice(start+term.length);
      const span = document.createElement('span');
      span.setAttribute('data-tip', GLOSS_INLINE[term]); span.setAttribute('data-gloss','1'); span.textContent = term;
      const parent = node.parentNode;
      parent.insertBefore(document.createTextNode(before), node);
      parent.insertBefore(span, node);
      node.nodeValue = after;
    });
  });
}

const GLOSSARY = [
  {term:"ADP (Average Draft Position)", def:"The average pick number at which a player is taken across a large set of drafts, measured before the season. Here it is FantasyPros' preseason ADP for 2024\u20132026. A player taken after his ADP was a value; taken before it, a reach. The Draft page compares each pick in this league with it."},
  {term:"WAR (Wins Above Replacement)", def:"Wins a player added over a replacement-level starter at his position, summed over the weeks he started. Used in Player WAR, Season Awards and the Hall of Fame (career total WAR)."},
  {term:"Replacement level", def:"The scoring of the best freely available player at a position in a given week. Anything above it counts as value."},
  {term:"Pythagorean win%", def:"Expected win percentage from points scored and allowed (PF&sup2; &divide; (PF&sup2; + PA&sup2;)). A team far above its actual record has been unlucky."},
  {term:"Magic number", def:"Combined wins by a team and losses by the team on the bubble needed to clinch a playoff spot, or to stay alive when currently out."},
  {term:"Bye odds", def:"Chance of finishing as the 1 seed, the only team in the 7-team bracket that skips the first playoff round, from the same simulation as Playoff Odds."},
  {term:"Home-field advantage", def:"The higher seed gets +5 points in every playoff round (Bylaws). Seeding ties break on total points scored."},
  {term:"Consolation ladder", def:"The bracket for teams that missed the playoffs. Its results place teams 8&ndash;12, and the worst regular-season finisher is decided through the losers bracket."},
  {term:"Hall of Fame", def:"Players are judged against their own position on points scored, titles for the owners who started them, career total WAR and years as a league starter. Top 3 per year, with a 3-year wait after a player's last season."},
  {term:"Coverage pill", def:"The small tag on a section title (like &ldquo;2024&ndash;26 only&rdquo;) showing which seasons have the data behind that section. Hover it for the missing years."},
  {term:"Team Grade", def:"A single 0&ndash;100 score on a school-letter scale, shown on the History page with a short reason. Eight categories are each scored against the rest of the league and weighted: Results 22, Playoffs 20, Scoring 14, Lineup 10, Drafting 10, Consistency 6, Waivers 6, Trades 6. A category with no data for a team (for example, no trades) is left out and the other weights are scaled up. The result is stretched around the league average so the grades spread from A to F. Luck is shown next to the grade but is not part of it."},
  {term:"Win% format", def:'Shown as ".643" style, no leading zero &mdash; a common shorthand for a decimal win percentage.'},
  {term:"Luck / xW / xL", def:"xW (expected wins) counts a week as a win if the team scored at or above that week's league average, regardless of who they actually played. Luck is actual wins minus xW &mdash; positive means winning more than the scoring pace suggests."},
  {term:"All-Play record", def:"A finer-grained version of xW/xL: each week, the record a team would have if they'd played all 11 other teams instead of just their actual opponent, summed across the season."},
  {term:"SOS (Strength of Schedule)", def:"How well every other team would have done on this team's schedule (each one replays its opponents week by week using the real scores). Indexed so 100 is that season's league-average schedule; above 100 is tougher and below 100 is easier. Each 1% drop in the other teams' win rate adds 1.5 points."},
  {term:"Playoff Qualifiers", def:"The teams that actually made the real playoff bracket that year (4 teams in 2022 and 2023, 6 in 2024, 7 in 2025) &mdash; separate from the consolation/placement ladder played by everyone else."},
  {term:"Playoff Odds / Title Odds (Current Season Standings)", def:`Come from a 5,000-simulation Monte Carlo projection of the rest of the season, blending each team's own PPG with their current roster's Site Model-implied scoring and each team's own week-to-week volatility, and a ${CURRENT_SEASON_PLAYOFF_SPOTS}-team playoff bracket: both division winners auto-qualify and get the top two seeds, and the rest of the field is filled by record league-wide.`},
  {term:"Power Score (Current Season Power Rankings)", def:"A composite index blending actual win% (40%), last-3 average points (25%), Pythagorean win% (20%) and all-play win% (15%) into one base-100 number."},
  {term:"Team Profile radar axes", def:"Every axis covers each completed season from 2022 on. Each axis is scaled 0&ndash;100 relative to the rest of the league. Consistency rewards a smaller week-to-week scoring swing, not higher scoring."},
  {term:"Draft Phase buckets", def:"Draft Tendencies groups picks into R1, R2-4, R5-8, R9-12, and R13-16 to show which positions a manager prioritizes at each stretch of the draft."},
  {term:"Standings Boost/Drop", def:"Compares a team's cumulative regular-season rank right before and right after a given week &mdash; a simple proxy for how much that week's results reshuffled the race. Not a true playoff-odds simulation."},
  {term:"Luckiest Win / Unluckiest Loss", def:"Within a single week, the lowest-scoring team that still won (Luckiest Win) and the highest-scoring team that still lost (Unluckiest Loss)."},
  {term:"Blowout margin", def:"Any game decided by 30 or more points, used for the Draft Pick Value and blowout-related stats."},
  {term:"Box-and-whisker (scoring range)", def:"The gold box spans a team's 25th&ndash;75th percentile weekly score (the typical week); the red line is the median; the whiskers reach out to the lowest and highest score that season."},
  {term:"Draft Position, Skill & Final Standing", def:"One point per team-season (every completed draft, 2022 onward), not averaged by slot. X is draft slot, Y is final standing, and dot color is that team's own average draft value-over-baseline that year (red=below the league baseline, green=above) &mdash; a way to compare draft position against draft skill as predictors of where a team finished."},
  {term:"Week 18 exclusions", def:"Rosters often sit starters in Week 18 once playoff seeding is set, which skews low-score stats. It's excluded from lowest-score calculations for that reason."},
  {term:"Franchise vs. owner", def:"A \"team\" tracks a roster slot across name changes (e.g. Wide Receiver U was once Columbia P00P). Ryan Methot (2022&ndash;2023) and Reid Mario (2024&ndash;2025) held the same slot but are tracked as separate franchises, since they're different people."}
];

const FAQS = [
  {q:"How is Team Grade calculated?", a:"See the Team Grade entry in the Stats Glossary above for the exact formula. In short: win%, average finish, top-3 and bottom-3 finish rates, titles, playoff/semifinal appearance rate, and points scored, blended into one 0&ndash;100 number on a school-letter scale."},
  {q:"Do 2022 and 2023 have weekly stats, charts, and box scores?", a:"Yes, all of it. Weekly scores, head-to-head, records and score charts cover 2022 onward. Box scores (who started, player points, bench points, lineup grades) also cover 2022 onward: the real week-by-week lineups for 2022 and 2023 were re-pulled from ESPN, and each week's starters add up to the recorded team score. The full 192-pick drafts for every season are on file. Trades and waiver moves cover 2022 onward too; for 2022&ndash;24 the trades were rebuilt from week-to-week rosters, so a trade made before Week 1 may be missing."},
  {q:"Why does a chart look like it's just a dot or a flat line early in the season?", a:"A handful of Analytics charts (like the Team Scoring Range box-and-whisker) need several weeks of scores to show real spread. With only 1&ndash;2 games played, a team's low/typical/high score are nearly identical, so there's nothing to draw a box or whiskers around yet &mdash; those charts show a single dot and a note instead, and fill back in normally as more weeks are played. Pick a completed season from the year dropdown for the full picture in the meantime."},
  {q:"Does the site update itself automatically?", a:"No &mdash; this is a static file with no backend. Updates happen by generating a new version and re-uploading it wherever the site is hosted (see the GitHub Pages instructions if you're hosting it there)."},
  {q:"What's the difference between the Rivalries and Records & Awards pages?", a:"Rivalries covers head-to-head history, flagged rivalries with milestones, and notable games between teams. Records & Awards covers season-driven superlatives (most championships, best win%, etc.) and the all-time Record Book of single-game/season bests."},
  {q:"What does the Matchup Scouting Report on Current Season do?", a:"Pick any two teams and click Generate to get a head-to-head card built from this season's live data &mdash; record, points for/against, SOS, power rank, all-play record, all-time head-to-head, and each team's this-season percentile profile side by side. It's separate from the career Compare Teams tool on the Rivalries page, which looks at all-time numbers instead."},
  {q:"Can I save a chart or graphic as an image?", a:"Yes &mdash; every chart (Championship Odds, Power Rankings, Parity, Draft Value Curve, Stats Lab) and every hand-drawn graphic (Rivalry Network, Power Rankings Bump Chart, Franchise Timeline, Trade Network) has a PNG button in its corner. Click it to download that exact graphic as a .png file."},
  {q:"Why are some Team Profile locations missing?", a:"Only the locations that have actually been provided are shown. Any team without one on file is noted plainly rather than guessed at."}
];


function renderRefSection(section){
  if(section==='sitemap'){
    return renderSiteMapContent();
  }
  if(section==='glossary'){
    return `
      <p class="note" style="margin-bottom:20px">Every stat term used across the site, defined in one place.</p>
      <div class="card" style="max-width:760px">
        ${GLOSSARY.map(g=>`<div style="margin-bottom:14px"><div style="font-weight:800;font-family:var(--font-display);font-size:14px;">${g.term}</div><div class="note" style="margin-top:4px;font-size:13px;line-height:1.6;">${g.def}</div></div>`).join("")}
      </div>`;
  }
  if(section==='faq'){
    return `
      <p class="note" style="margin-bottom:20px">Common questions about how the site works and what its numbers mean.</p>
      <div class="card" style="max-width:760px">
        ${FAQS.map(f=>`<div style="margin-bottom:16px"><div style="font-weight:800;font-family:var(--font-display);font-size:14px;">${f.q}</div><div class="note" style="margin-top:4px;font-size:13px;line-height:1.6;">${f.a}</div></div>`).join("")}
      </div>`;
  }
  if(section==='suggestions'){
    // League suggestions Google Form. Embedded via its viewform URL + ?embedded=true,
    // with a plain link above it too -- if the form requires sign-in (Settings >
    // Responses > "Limit to 1 response" or "Collect email addresses"), Google's
    // login flow refuses to load inside a frame and the embed below will show
    // blocked/blank. Turning those settings off is what fixes the embed itself;
    // the link works either way.
    const GOOGLE_FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfIX282wD9Br7eTuEmCsZST9A1FT0hO8js03TyQezUFGwkYRw/viewform?embedded=true';
    const GOOGLE_FORM_LINK = 'https://docs.google.com/forms/d/e/1FAIpQLSfIX282wD9Br7eTuEmCsZST9A1FT0hO8js03TyQezUFGwkYRw/viewform';
    return `
      <p class="note" style="margin-bottom:14px">Got a suggestion for the site? Drop it here.</p>
      <div class="card" style="max-width:760px">
        <a href="${GOOGLE_FORM_LINK}" target="_blank" rel="noopener" class="toggle-btn active" style="display:inline-block;text-decoration:none;margin-bottom:16px;">Open Suggestion Form &#8599;</a>
        ${GOOGLE_FORM_URL
          ? `<iframe src="${GOOGLE_FORM_URL}" width="100%" height="900" frameborder="0" style="border:0">Loading&hellip;</iframe>`
          : `<p class="note" style="margin:0">Form coming soon.</p>`}
      </div>`;
  }
  return `
    <p class="note" style="margin-bottom:20px">The Wofford League constitution, as ratified by the Committee${BYLAW_AMENDMENTS.length?', with later amendments marked':''}.</p>
    ${(()=>{ const B = bylawsWithAmendments(); return bylawAmendmentLogHtml(B.log); })()}
    <div class="card" style="max-width:760px">
      ${bylawsWithAmendments().arts.map(art=>`
        <div class="bylaw-article">
          <h3>${art.title}</h3>
          <ol>
            ${art.items.map(item=>`<li${item.am?' class="bylaw-am'+(item.repealed?' bylaw-repealed':'')+'"':''}>${item.repealed?`<s>${item.text}</s>`:item.text}${item.am?amBadgeHtml(item.am):''}${item.was?`<div class="am-was">Original: ${item.was}</div>`:''}${item.subs?`<ul>${item.subs.map(sb=>`<li>${sb}</li>`).join("")}</ul>`:''}</li>`).join("")}
          </ol>
        </div>
      `).join("")}
    </div>`;
}

// Builds playerName -> [{week, pts, bench}] for one season, pooling across every
// team's roster that week (a player can be found on different rosters across the
// season via waivers/trades -- this indexes by the real athlete, not by team).
const _playerSeasonIndexCache = {};
function buildPlayerSeasonIndex(year){
  if(_playerSeasonIndexCache[year]) return _playerSeasonIndexCache[year];
  const idx = {};
  const weeks = PLAYER_SCORES[year] || {};
  Object.keys(weeks).forEach(weekStr=>{
    const week = Number(weekStr);
    const teams = weeks[weekStr];
    Object.keys(teams).forEach(team=>{
      teams[team].forEach(p=>{
        (idx[p.name] = idx[p.name] || []).push({week, pts:p.pts, bench:p.bench});
      });
    });
  });
  _playerSeasonIndexCache[year] = idx;
  return idx;
}

// A drafted player's season points-per-game, averaged only over weeks they
// actually have data for (missing weeks are treated as "no data", not zero).
function playerSeasonPPG(year, playerName){
  const idx = buildPlayerSeasonIndex(year);
  const entries = idx[playerName];
  if(!entries || !entries.length) return null;
  const total = entries.reduce((a,e)=>a+e.pts, 0);
  return {ppg: total/entries.length, games: entries.length};
}

// Every pick from a draft, with that player's real season PPG attached where
// we have data for them.
function draftPicksWithPPG(year){
  const draft = DRAFTS[year];
  if(!draft || !draft.picks) return [];
  // K and D/ST are excluded from all draft value analysis -- their weekly scoring
  // is streamed/matchup-driven rather than a real reflection of the draft pick.
  return draft.picks.filter(p=>p.position!=='K' && p.position!=='D/ST').map(p=>{
    const stat = playerSeasonPPG(year, p.player);
    return {...p, ppg: stat ? stat.ppg : null, games: stat ? stat.games : 0};
  });
}

// The league's own empirical baseline: average PPG of every pick made in each
// round, pooled across both drafted seasons. This is the only honest baseline
// available without external ADP/ranking data -- "value" means beating what
// picks at that spot in this league actually returned, not a national average.
// Seasons whose draft can be scored: a draft is on file and the season is finished (it has a champion). 2022-23 count now that their
// full 192-pick drafts and real lineups are on file.
function draftValueYears(){
  return Object.keys(DRAFTS).map(Number).filter(y=>DRAFTS[y] && DRAFTS[y].picks && DRAFTS[y].picks.length && CHAMPIONS.some(c=>c.year===y)).sort((a,b)=>a-b);
}
function draftRoundBaseline(){
  const byRound = {};
  draftValueYears().forEach(year=>{
    draftPicksWithPPG(year).forEach(p=>{
      if(p.ppg==null) return;
      (byRound[p.round] = byRound[p.round] || []).push(p.ppg);
    });
  });
  const baseline = {};
  Object.keys(byRound).forEach(r=>{
    const arr = byRound[r];
    baseline[r] = arr.reduce((a,b)=>a+b,0)/arr.length;
  });
  return baseline;
}

// ---- Pick Score: best & worst draft picks of all time --------------------
// Blend of two parts, each standardized (z-score) across every qualifying pick:
//   Jump (weight 0.7): position rank at the draft minus position rank at the
//     finish, as a share of the players drafted at that position that year.
//     League draft order stands in for ADP (no national ADP on file).
//   PAR  (weight 0.3): season PPG minus the PPG of the replacement-level
//     player at the position (QB12, RB30, WR30, TE12 for a 1QB/2RB/2WR/1TE/1FLEX lineup).
// QB scores are then multiplied by 0.7, because QB points are bunched and
// waiver QBs sit close to drafted ones.
const PICK_SCORE_CFG = { wJump:0.7, wPar:0.3, qbMult:0.7, minGameShare:0.6,
                         replRank:{QB:12, RB:30, WR:30, TE:12} };
let _pickScoreCache = null;
function computePickScores(){
  if(_pickScoreCache) return _pickScoreCache;
  const cfg = PICK_SCORE_CFG, rows = [];
  Object.keys(DRAFTS).map(Number).sort((a,b)=>a-b).forEach(year=>{
    if(!PLAYER_SCORES[year]) return;
    const picks = draftPicksWithPPG(year);
    if(!picks.length) return;
    const seen = {};
    Object.keys(PLAYER_SCORES[year]).forEach(w=>Object.keys(PLAYER_SCORES[year][w]).forEach(t=>PLAYER_SCORES[year][w][t].forEach(p=>{
      if(p.pos==='K'||p.pos==='D/ST') return;
      const k = p.name+'|'+p.pos, r = seen[k] = seen[k] || {name:p.name,pos:p.pos,pts:0,g:0};
      r.pts += p.pts; r.g++;
    })));
    const maxG = Math.max(...Object.keys(PLAYER_SCORES[year]).map(Number));
    const minG = Math.max(6, Math.round(maxG*cfg.minGameShare));
    const byPos = {};
    Object.values(seen).forEach(r=>{ if(r.g>=minG) (byPos[r.pos] = byPos[r.pos] || []).push({...r, ppg:r.pts/r.g}); });
    Object.values(byPos).forEach(a=>a.sort((x,z)=>z.ppg-x.ppg));
    const repPpg = {};
    Object.keys(cfg.replRank).forEach(pos=>{ const a = byPos[pos] || []; repPpg[pos] = a.length ? a[Math.min(cfg.replRank[pos], a.length)-1].ppg : 0; });
    const dpos = {};
    picks.slice().sort((a,b)=>(a.round-b.round)||(a.pick-b.pick)).forEach(p=>{ dpos[p.position] = (dpos[p.position]||0)+1; p.posDraftRank = dpos[p.position]; });
    picks.forEach(p=>{
      if(p.ppg==null || p.games<minG || repPpg[p.position]==null) return;
      const fr = (byPos[p.position]||[]).findIndex(r=>r.name===p.player)+1;
      if(!fr) return;
      rows.push({year, player:p.player, pos:p.position, round:p.round, pick:p.pick, owner:p.teamOwner,
        ppg:p.ppg, games:p.games, draftRank:p.posDraftRank, finishRank:fr, n:dpos[p.position],
        jump:(p.posDraftRank-fr)/dpos[p.position], par:p.ppg-repPpg[p.position]});
    });
  });
  const mean = a=>a.reduce((x,y)=>x+y,0)/a.length;
  const sd = a=>{ const m = mean(a); return Math.sqrt(mean(a.map(x=>(x-m)**2))) || 1; };
  if(rows.length){
    const mj = mean(rows.map(r=>r.jump)), sj = sd(rows.map(r=>r.jump));
    const mp = mean(rows.map(r=>r.par)),  sp = sd(rows.map(r=>r.par));
    rows.forEach(r=>{
      r.score = (cfg.wJump*((r.jump-mj)/sj) + cfg.wPar*((r.par-mp)/sp)) * (r.pos==='QB' ? cfg.qbMult : 1);
    });
  }
  _pickScoreCache = rows;
  return rows;
}

// ---- WAR (Wins Above Replacement) -----------------------------------------
// For every started player in every week:  points above replacement (PAR) =
// points scored minus that week's replacement line at the player's slot, where
// the line is the QB12 / RB30 / WR30 / TE12 / K12 score among every rostered
// player that week. A FLEX start is measured against the best of the RB, WR and
// TE lines. Points become wins through a win-probability curve fit from the
// league's own results (logistic regression of a win on points above that
// week's league average, over every regular-season game): a team's WAR that
// week is its win probability at its real score minus its win probability if
// its starters had scored at the replacement line, shared among the starters
// by points above replacement. D/ST has no WAR.
// Credit goes to the owner who started the player. Regular-season and
// winners-bracket playoff games are tracked separately; consolation and
// placement games are not counted. Weekly results are kept so season totals
// build up week by week (cumulative arrays on every team).
// Player WAR is shown on a baseball-style scale: x3 puts the best full seasons near 10 (MVP level),
// a strong starter near 4-5 and a typical starter near 2. Team WAR stays in actual wins.
const WAR_SCALE = 3;
const WAR_CFG = { replRank:{QB:12, RB:30, WR:30, TE:12, K:12}, base:{QB:1, RB:2, WR:2, TE:1} };
let _warCache = null;
function computeWar(){
  if(_warCache) return _warCache;
  const cfg = WAR_CFG, FLEXPOS = ['RB','WR','TE'];
  const weekRows = [];            // one per started player-week
  const fitRows = [];             // {x, y} regular-season team-games
  const teamGames = {};           // year|week|owner -> {bracket, win}
  Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>a-b).forEach(year=>{
    const weeks = MATCHUPS[year] || [];
    let winnersKeys = new Set();
    try{ buildChampionshipPath(year).rounds.forEach(r=>r.games.forEach(g=>winnersKeys.add([g.tA,g.tB,g.sA,g.sB].join('|')))); }catch(e){}
    weeks.forEach(wk=>{
      const teams = PLAYER_SCORES[year][wk.w]; if(!teams) return;
      // which teams played, and in which bracket
      const bracketOf = {};
      const scoresThisWeek = [];
      wk.g.forEach(([tA,sA,tB,sB])=>{
        const br = !wk.playoff ? 'reg' : (winnersKeys.has([tA,tB,sA,sB].join('|')) ? 'po' : null);
        bracketOf[tA] = {br, score:sA}; bracketOf[tB] = {br, score:sB};
        scoresThisWeek.push(sA, sB);
        if(br==='reg') { fitRows.push({wk, year, tA, sA, tB, sB}); }
      });
      const meanScore = scoresThisWeek.reduce((x,y)=>x+y,0)/scoresThisWeek.length;
      // weekly replacement lines from every rostered player that week
      const pool = {};
      Object.values(teams).forEach(arr=>arr.forEach(p=>{ if(p.pos!=='D/ST') (pool[p.pos] = pool[p.pos] || []).push(p.pts); }));
      const line = {};
      Object.keys(cfg.replRank).forEach(pos=>{ const a = (pool[pos]||[]).slice().sort((x,y)=>y-x); line[pos] = a.length ? a[Math.min(cfg.replRank[pos], a.length)-1] : 0; });
      line.FLEX = Math.max(line.RB, line.WR, line.TE);
      Object.keys(teams).forEach(team=>{
        const b = bracketOf[team]; if(!b || !b.br) return;
        const owner = ownerForTeam(year, team); if(!owner || owner==='rm2') return;
        const starters = teams[team].filter(p=>!p.bench && p.pos!=='D/ST');
        // find the FLEX starter: by slot id where recorded, otherwise the lowest scorer in the group that has a surplus
        let flexP = starters.find(p=>p.slotId===23) || null;
        if(!flexP && !starters.some(p=>p.slotId!=null)){
          const grp = {}; starters.forEach(p=>{ if(FLEXPOS.includes(p.pos)) (grp[p.pos] = grp[p.pos] || []).push(p); });
          const surplus = FLEXPOS.filter(pos=>(grp[pos]||[]).length > cfg.base[pos]);
          if(surplus.length) flexP = grp[surplus[0]].slice().sort((x,y)=>x.pts-y.pts)[0];
        }
        starters.forEach(p=>{
          if(line[p.pos]==null) return;
          const rep = (p===flexP) ? line.FLEX : line[p.pos];
          weekRows.push({year, wk:wk.w, owner, team, name:p.name, pos:p.pos, flex:p===flexP, pts:p.pts, rep, par:p.pts-rep, br:b.br, S:b.score, m:meanScore});
        });
      });
    });
  });
  // points per win: logistic fit of win on (score - league mean that week)
  const byWk = {};
  fitRows.forEach(r=>{ const k = r.year+'|'+r.wk; (byWk[k] = byWk[k] || []).push(r.sA, r.sB); });
  const xs = [], ys = [];
  fitRows.forEach(r=>{
    const a = byWk[r.year+'|'+r.wk], m = a.reduce((x,y)=>x+y,0)/a.length;
    if(r.sA===r.sB) return;
    xs.push(r.sA-m, r.sB-m); ys.push(r.sA>r.sB?1:0, r.sB>r.sA?1:0);
  });
  let beta = 0.01;
  for(let it=0; it<50; it++){
    let g=0, h=0;
    xs.forEach((x,i)=>{ const p = 1/(1+Math.exp(-beta*x)); g += x*(ys[i]-p); h -= x*x*p*(1-p); });
    const step = g/h; beta -= step; if(Math.abs(step)<1e-10) break;
  }
  if(!(beta>0)) beta = 0.0718;
  // Convert points to wins team-week by team-week: a team's WAR that week is its
  // win probability at its real score minus its win probability had every
  // starter (except D/ST) scored at the replacement line. That keeps the
  // conversion honest at the extremes, then it is shared among the starters in
  // proportion to their points above replacement.
  const sig = x=>1/(1+Math.exp(-beta*x));
  const tw = {};
  weekRows.forEach(r=>{ const k = r.year+'|'+r.wk+'|'+r.team; const g = tw[k] = tw[k] || {S:r.S, m:r.m, par:0, rows:[]}; g.par += r.par; g.rows.push(r); });
  let sumPar = 0, sumWar = 0;
  Object.values(tw).forEach(g=>{
    const warTw = sig(g.S-g.m) - sig((g.S-g.par)-g.m);
    const k = Math.abs(g.par)>1e-6 ? warTw/g.par : beta/4;
    g.rows.forEach(r=>{ r.war = r.par*k; if(r.br==='reg'){ sumPar += r.par; sumWar += r.war; } });
  });
  const ppw = sumWar>0 ? sumPar/sumWar : 4/beta;
  // aggregate: players, teams (weekly cumulative)
  const players = {}, teams = {};
  weekRows.forEach(r=>{
    const pk = r.year+'|'+r.name+'|'+r.pos;
    const P = players[pk] = players[pk] || {year:r.year, name:r.name, pos:r.pos, owners:{}, reg:{par:0,war:0,starts:0}, po:{par:0,war:0,starts:0}, weeks:[]};
    P.owners[r.owner] = (P.owners[r.owner]||0)+1;
    const bucket = P[r.br]; bucket.par += r.par; bucket.war += r.war*WAR_SCALE; bucket.starts++;
    P.weeks.push({wk:r.wk, owner:r.owner, pts:r.pts, rep:r.rep, par:r.par, war:r.war*WAR_SCALE, br:r.br, flex:r.flex});
    const T = (teams[r.year] = teams[r.year] || {}); const t = T[r.owner] = T[r.owner] || {owner:r.owner, year:r.year, reg:{par:0,war:0}, po:{par:0,war:0}, byWeek:{}};
    t[r.br].par += r.par; t[r.br].war += r.war;
    const bw = t.byWeek[r.wk] = t.byWeek[r.wk] || {war:0, par:0, br:r.br}; bw.war += r.war; bw.par += r.par;
  });
  Object.keys(teams).forEach(y=>Object.values(teams[y]).forEach(t=>{
    let cr=0, cp=0; t.cumReg = []; t.cumAll = [];
    Object.keys(t.byWeek).map(Number).sort((a,b)=>a-b).forEach(w=>{
      const bw = t.byWeek[w]; if(bw.br==='reg') cr += bw.war; else cp += bw.war;
      t.cumReg.push({wk:w, war:cr, br:bw.br}); t.cumAll.push({wk:w, war:cr+cp, br:bw.br});
    });
    const rec = seasonTotalsFromGames(t.owner, +y);
    t.wins = rec ? rec.w : null; t.losses = rec ? rec.l : null;
    t.repWins = rec ? rec.w - t.reg.war : null;
  }));
  _warCache = {ppw, beta, nGames: xs.length/2, players: Object.values(players), teams, weekRows};
  return _warCache;
}

window.WARUI = window.WARUI || {pYear:'all', pPos:'all', pSort:'reg', tYear:null};
function warYears(){ return Object.keys(computeWar().teams).map(Number).sort((a,b)=>b-a); }
function renderWarPlayersHtml(){
  const W = computeWar(), st = window.WARUI;
  const years = [...new Set(W.players.map(p=>p.year))].sort((a,b)=>b-a);
  const nm = id=>{ try{ return currentTeamName(id); }catch(e){ return id; } };
  let rows = W.players.filter(p=>(st.pYear==='all'||String(p.year)===String(st.pYear)) && (st.pPos==='all'||p.pos===st.pPos));
  rows = rows.slice().sort((a,b)=>b.reg.war-a.reg.war).slice(0,25);
  const fmt = v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(2);
  const cg = `<colgroup><col style="width:44px"><col><col style="width:56px"><col style="width:62px"><col style="width:170px"><col style="width:64px"><col style="width:90px"></colgroup>`;
  const owners = p=>Object.keys(p.owners).sort((a,b)=>p.owners[b]-p.owners[a]).map(nm).join(', ');
  const sel = (id,opts,val)=>`<select id="${id}" onchange="warSet()">${opts.map(o=>`<option value="${o[0]}"${String(o[0])===String(val)?' selected':''}>${o[1]}</option>`).join('')}</select>`;
  return `<div id="warPlayersWrap">
    <div class="chart-toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <label class="note">Season ${sel('warPYear',[['all','All seasons'],...years.map(y=>[y,y])],st.pYear)}</label>
      <label class="note">Position ${sel('warPPos',[['all','All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE'],['K','K']],st.pPos)}</label>
    </div>
    <div class="table-wrap"><table class="table-compact pr-table">${cg}<thead><tr>
      <th class="num-cell">#</th><th>Player</th><th>Pos</th><th class="num-cell">Season</th><th>Started for</th>
      <th class="num-cell" data-tip="Games the player was in a starting lineup (regular season).">Starts</th>
      <th class="num-cell" data-tip="Regular-season Wins Above Replacement: total points above that week's replacement-level player at his slot, converted to a baseball-style scale (about ${(W.ppw/WAR_SCALE).toFixed(0)} points above replacement per WAR; 10 is an MVP season, 4 to 5 an all-star, about 2 a typical starter). Only weeks he was in a starting lineup count. Team WAR below stays in actual wins.">Reg WAR</th>
    </tr></thead><tbody>
      ${rows.map((p,i)=>`<tr><td class="num-cell">${i+1}</td><td>${p.name}</td><td>${p.pos}</td><td class="num-cell">${p.year}</td><td>${owners(p)}</td><td class="num-cell">${p.reg.starts}</td><td class="num-cell ${p.reg.war>=0?'luck-pos':'luck-neg'}">${fmt(p.reg.war)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note" data-keep="1" style="margin-top:6px">Each started week, a player's points are compared with that week's replacement line (QB12, RB30, WR30, TE12, K12 among every rostered player; FLEX uses the best of the RB, WR and TE lines). Points convert to wins with a win-probability curve fit from ${Math.round(W.nGames)} regular-season games (about ${W.ppw.toFixed(0)} points above replacement per win). Credit goes to the owner who started the player, so a traded player's WAR splits by team. D/ST is not included. Top 25 shown.</p>
  </div>`;
}
function renderWarTeamsHtml(){
  const W = computeWar(), st = window.WARUI, years = warYears();
  if(!st.tYear || (st.tYear!=='all' && !years.includes(+st.tYear))) st.tYear = years[0];
  const nm = id=>{ try{ return currentTeamName(id); }catch(e){ return id; } };
  const fmt = v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1);
  let rows = [];
  Object.keys(W.teams).forEach(y=>{ if(st.tYear!=='all' && String(y)!==String(st.tYear)) return; Object.values(W.teams[y]).forEach(t=>rows.push(t)); });
  rows.sort((a,b)=>b.reg.war-a.reg.war);
  if(st.tYear==='all') rows = rows.slice(0,25);
  const cg = `<colgroup><col style="width:44px"><col><col style="width:62px"><col style="width:86px"><col style="width:96px"><col style="width:120px"></colgroup>`;
  const yOpts = [['all','All seasons (top 25)'],...years.map(y=>[y,y])];
  return `<div id="warTeamsWrap">
    <div class="chart-toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <label class="note">Season <select id="warTYear" onchange="warSet()">${yOpts.map(o=>`<option value="${o[0]}"${String(o[0])===String(st.tYear)?' selected':''}>${o[1]}</option>`).join('')}</select></label>
    </div>
    <div class="table-wrap"><table class="table-compact pr-table">${cg}<thead><tr>
      <th class="num-cell">#</th><th>Team</th><th class="num-cell">Season</th>
      <th class="num-cell" data-tip="Regular-season WAR added up across every starter the team played. A measure of roster quality, independent of schedule luck.">Reg WAR</th>
      <th class="num-cell" data-tip="Actual regular-season wins.">Actual wins</th>
      <th class="num-cell" data-tip="Actual wins minus WAR: the wins this team would have had with a lineup of replacement-level players. A high number means the team won more than its lineup explains.">Wins w/o WAR</th>
    </tr></thead><tbody>
      ${rows.map((t,i)=>`<tr><td class="num-cell">${i+1}</td><td>${nm(t.owner)}</td><td class="num-cell">${t.year}</td><td class="num-cell ${t.reg.war>=0?'luck-pos':'luck-neg'}">${fmt(t.reg.war)}</td><td class="num-cell">${t.wins!=null?t.wins:'&mdash;'}</td><td class="num-cell">${t.repWins!=null?t.repWins.toFixed(1):'&mdash;'}</td></tr>`).join('')}
    </tbody></table></div>
    ${st.tYear!=='all' ? `<div class="note" style="font-weight:700;margin:14px 0 6px">Cumulative regular-season WAR by week</div><div class="chart-wrap" style="height:300px"><canvas id="chartWarWeekly"></canvas></div>` : ''}
    <p class="note" data-keep="1" style="margin-top:6px">Team WAR is the sum of WAR from every player in the team's starting lineups. The line chart adds each week's WAR to the running total, so you can see when a team's roster built its lead. Rows are ranked by regular-season WAR.</p>
  </div>`;
}
function renderWarWeeklyChart(){
  const st = window.WARUI, W = computeWar(); if(st.tYear==='all' || typeof Chart==='undefined') return;
  const T = W.teams[st.tYear]; if(!T) return;
  renderStaticChart('chartWarWeekly', canvas=>{
    const ts = Object.values(T).sort((a,b)=>b.reg.war-a.reg.war);
    const maxWk = Math.max(...ts.map(t=>t.cumReg.filter(c=>c.br==='reg').length));
    const labels = Array.from({length:maxWk},(_,i)=>'Wk '+(i+1));
    return new Chart(canvas, { type:'line',
      data:{ labels, datasets: ts.map(t=>({ label:currentTeamName(t.owner), borderColor:ownerColor(t.owner), backgroundColor:ownerColor(t.owner), borderWidth:2, pointRadius:0, pointHoverRadius:4, tension:.2,
        data: t.cumReg.filter(c=>c.br==='reg').map(c=>Number(c.war.toFixed(2))) })) },
      options:{ maintainAspectRatio:false, interaction:{mode:'nearest',intersect:false},
        plugins:{ legend:{position:'bottom', labels:{boxWidth:10, font:{size:11}}} },
        scales:{ y:{title:{display:true,text:'WAR'}} } } });
  });
}
window.warSet = function(){
  const st = window.WARUI, g = id=>document.getElementById(id);
  if(g('warPYear')) st.pYear = g('warPYear').value;
  if(g('warPPos')) st.pPos = g('warPPos').value;
  if(g('warTYear')) st.tYear = g('warTYear').value;
  const a = g('warPlayersWrap'); if(a) a.outerHTML = renderWarPlayersHtml();
  const b = g('warTeamsWrap'); if(b){ b.outerHTML = renderWarTeamsHtml(); renderWarWeeklyChart(); }
};

window.PICKRANK = window.PICKRANK || {year:'all'};
function renderPickRankHtml(){
  const all = computePickScores();
  if(!all.length) return '<p class="note">No draft data with scoring yet.</p>';
  const years = [...new Set(all.map(r=>r.year))].sort((a,b)=>b-a);
  const st = window.PICKRANK;
  const rows = (st.year==='all' ? all : all.filter(r=>String(r.year)===String(st.year))).slice().sort((a,b)=>b.score-a.score);
  const nm = id=>{ try{ return currentTeamName(id); }catch(e){ return id; } };
  const N = Math.min(15, Math.floor(rows.length/2)) || rows.length;
  const best = rows.slice(0,N), worst = rows.slice(-N).reverse();
  const rowHtml = (r,i,cls,rank)=>`<tr><td class="num-cell">${rank}</td><td>${r.player} <span class="note">${r.pos} '${String(r.year).slice(2)}${durabilityNote(r.games)}</span></td><td>${nm(r.owner)}</td><td class="num-cell">R${r.round}.${r.pick}</td><td class="num-cell">${r.pos}${r.draftRank} &rarr; ${r.pos}${r.finishRank}</td><td class="num-cell">${r.jump>0?'+':''}${Math.round(r.jump*100)}</td><td class="num-cell">${r.par>0?'+':''}${r.par.toFixed(1)}</td><td class="num-cell ${cls}">${r.score>0?'+':''}${r.score.toFixed(2)}</td></tr>`;
  const cg = `<colgroup><col style="width:44px"><col><col style="width:150px"><col style="width:70px"><col style="width:140px"><col style="width:56px"><col style="width:62px"><col style="width:68px"></colgroup>`;
  const head = `<thead><tr><th class="num-cell">#</th><th>Player</th><th>Team</th><th class="num-cell">Pick</th><th class="num-cell" data-tip="Where the player ranked at his position when he was drafted, and where he finished at that position by points per game. The league's own draft order stands in for ADP. Example: RB39 &rarr; RB2 means he was the 39th RB drafted and finished as the 2nd best RB.">Drafted &rarr; Finished</th><th class="num-cell" data-tip="How far the player moved up (or down) the rankings at his position, as a share of everyone drafted at that position that year. Draft rank minus finish rank, divided by the number drafted. RB39 &rarr; RB2 in a pool of 54 RBs is 37 spots, or +69. A big positive number is a late pick who finished high; a big negative is the reverse.">Jump</th><th class="num-cell" data-tip="Points Above Replacement: the player's season points per game minus the PPG of a replacement-level player at his position that year. Replacement is the QB12, RB30, WR30 or TE12 finisher, based on your lineup (1 QB, 2 RB, 2 WR, 1 TE, 1 FLEX). +13.6 means he scored 13.6 PPG more than a freely available player at his position.">PAR</th><th class="num-cell" data-tip="Blend of Jump (70%) and PAR (30%), each standardized so they are on the same scale, with QB scores multiplied by 0.7. A score of 0 is an average pick; higher is better, lower is worse.">Score</th></tr></thead>`;
  const yOpts = `<option value="all"${st.year==='all'?' selected':''}>All seasons</option>` + years.map(y=>`<option value="${y}"${String(st.year)===String(y)?' selected':''}>${y}</option>`).join('');
  return `<div id="pickRankWrap">
    <div class="chart-toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <label class="note">Season <select id="pickRankYear" onchange="pickRankSet()">${yOpts}</select></label>
      <span class="note">${rows.length} picks ranked</span>
    </div>
    <div>
      <div>
        <div class="note" style="font-weight:700;margin-bottom:6px;color:var(--green)">Best Picks</div>
        <div class="table-wrap"><table class="table-compact pr-table">${cg}${head}<tbody>${best.map((r,i)=>rowHtml(r,i,'luck-pos',i+1)).join('')}</tbody></table></div>
      </div>
      <div style="margin-top:14px">
        <div class="note" style="font-weight:700;margin-bottom:6px;color:var(--red)">Worst Picks</div>
        <div class="table-wrap"><table class="table-compact pr-table">${cg}${head}<tbody>${worst.map((r,i)=>rowHtml(r,i,'luck-neg',rows.length-i)).join('')}</tbody></table></div>
      </div>
    </div>
    <p class="note" data-keep="1" style="margin-top:6px"><b>Jump</b> is how many spots a player moved up (or down) among drafted players at his position, from where he was picked to where he finished by PPG, as a share of that position's pool. League draft order stands in for ADP. <b>PAR</b> is season PPG above a replacement-level player (QB12, RB30, WR30, TE12). <b>Score</b> = 70% jump + 30% PAR, each standardized, with QB scores multiplied by 0.7. Players need at least 60% of the season's games.</p>
  </div>`;
}
window.pickRankSet = function(){
  const y = document.getElementById('pickRankYear'); if(y) window.PICKRANK.year = y.value;
  const w = document.getElementById('pickRankWrap'); if(w) w.outerHTML = renderPickRankHtml();
};

// Every pick across both years, tagged with value-over-baseline (their real PPG
// minus what picks at that round typically return in this league).
function allDraftPicksWithValue(){
  const baseline = draftRoundBaseline();
  const out = [];
  draftValueYears().forEach(year=>{
    draftPicksWithPPG(year).forEach(p=>{
      if(p.ppg==null) return;
      out.push({...p, year, baseline: baseline[p.round], value: p.ppg - baseline[p.round]});
    });
  });
  return out;
}

// Combines Round 1 hit rate, whole-draft steal/bust rate, and whole-draft
// value-over-baseline into one row per team, instead of three separate
// tables covering mostly the same picks.
function draftSkillTable(){
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const r1ByOwner = {};
  all.filter(p=>p.round===1).forEach(p=>{ (r1ByOwner[p.teamOwner] = r1ByOwner[p.teamOwner] || []).push(p); });
  const threshold = 3;
  return owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const r1picks = r1ByOwner[owner] || [];
    const hits = r1picks.filter(p=>p.value > 0).length;
    const steals = picks.filter(p=>p.value>=threshold).length;
    const busts = picks.filter(p=>p.value<=-threshold).length;
    return {
      owner,
      hitRate: r1picks.length ? hits/r1picks.length : null,
      hitAvgValue: r1picks.length ? r1picks.reduce((a,p)=>a+p.value,0)/r1picks.length : null,
      steals, busts,
      stealRate: steals/picks.length,
      bustRate: busts/picks.length,
      avgValue: picks.reduce((a,p)=>a+p.value,0)/picks.length
    };
  }).filter(Boolean).sort((a,b)=>b.avgValue-a.avgValue);
}

function round1HitRates(){
  const all = allDraftPicksWithValue();
  const byOwner = {};
  all.filter(p=>p.round===1).forEach(p=>{
    (byOwner[p.teamOwner] = byOwner[p.teamOwner] || []).push(p);
  });
  return Object.keys(byOwner).map(owner=>{
    const picks = byOwner[owner];
    const hits = picks.filter(p=>p.value > 0).length;
    return {owner, picks, hitRate: hits/picks.length, avgValue: picks.reduce((a,p)=>a+p.value,0)/picks.length};
  }).sort((a,b)=>b.avgValue-a.avgValue);
}

function valueByPhase(){
  const phases = [
    {label:"R1", min:1, max:1},
    {label:"R2-4", min:2, max:4},
    {label:"R5-8", min:5, max:8},
    {label:"R9-12", min:9, max:12},
    {label:"R13-16", min:13, max:16}
  ];
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return phases.map(ph=>{
    const rows = owners.map(owner=>{
      const picks = all.filter(p=>p.teamOwner===owner && p.round>=ph.min && p.round<=ph.max);
      if(!picks.length) return null;
      return {owner, avgValue: picks.reduce((a,p)=>a+p.value,0)/picks.length, count: picks.length};
    }).filter(Boolean).sort((a,b)=>b.avgValue-a.avgValue);
    return {label:ph.label, rows};
  });
}

// Whole-draft steal/bust rate: share of an owner's picks that meaningfully beat
// (steal) or missed (bust) their round's baseline, not just their single best/worst.
// Share of an owner's draft picks that played a shortened season (fewer than
// 10 games with real scoring data) -- the best proxy available here for injury
// or lost-time luck, since there's no actual injury-report data in this dataset.
// Converts a 0-100 score to a school letter grade, same scale used everywhere
// else a person would recognize (A+ down to F).
function letterGrade(score){
  if(score>=97) return 'A+'; if(score>=93) return 'A'; if(score>=90) return 'A-';
  if(score>=87) return 'B+'; if(score>=83) return 'B'; if(score>=80) return 'B-';
  if(score>=77) return 'C+'; if(score>=73) return 'C'; if(score>=70) return 'C-';
  if(score>=67) return 'D+'; if(score>=60) return 'D';
  return 'F';
}

// One overall Draft Grade per owner. Each pick is scored by its percentile
// rank against every other pick made in the same round (pooled across both
// 2024 and 2025), not by raw PPG-over-baseline -- this keeps one wild outlier
// pick, or a round with an unusually wide value spread, from swinging the
// whole grade the way a straight average does with only ~16-32 picks per
// owner. Ties split the rank evenly (a pick tied for best in its round with
// one other gets the average of those two rank positions).
// The average percentile across a league is always ~50 by construction, so
// that's rescaled to a C+ (76.5) before converting to a letter. Above the
// pivot each percentile point is worth 2.3 grade points (calibrated so the
// top of the league lands around A/A- on 2024-25 data); below the pivot it's
// worth only 1.1 grade points, on purpose -- a below-average draft still
// reads as a real grade (C-/D range) instead of bottoming out at F the way
// the symmetric version did for a team with one rough draft class.
function draftGradeByOwner(){
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const byRound = {};
  all.forEach(p=>{ (byRound[p.round] = byRound[p.round] || []).push(p.ppg); });
  function percentile(p){
    const arr = byRound[p.round];
    const n = arr.length;
    if(n<=1) return 50;
    let less=0, equal=0;
    arr.forEach(v=>{ if(v<p.ppg) less++; else if(v===p.ppg) equal++; });
    return (less + (equal-1)/2) / (n-1) * 100;
  }
  return owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const avgPercentile = picks.reduce((a,p)=>a+percentile(p),0)/picks.length;
    const diff = avgPercentile - 50;
    const slope = diff>=0 ? 2.3 : 1.1;
    const score = Math.max(0, Math.min(100, 76.5 + diff*slope));
    return {owner, score, letter: letterGrade(score)};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
}

// "Draft Capital Grades" -- grades every pick by what it's worth in the
// Site Model dynasty market (the same engine behind the Trade Calculator),
// not by the production-based PPG-vs-round-baseline grade already on the
// Analytics page. The two answer different questions: the Analytics grade
// asks "did this pick outproduce its draft slot at the time," this one asks
// "is the player this pick turned into worth something" -- a Round 1 bust
// still grades fine here if that pick's since been flipped into someone
// who's a stud, and a Round 10 dart that's fallen off every roster grades
// at zero, same as it would in a trade. K/D-ST picks carry no Site Model
// value, same convention as the Trade Calculator.
//
// `asOfYear` pins WHEN that value is measured: pass the draft's own year to
// freeze it at the end of that season (the 2024 tab grades 2024 picks by
// what they were worth when 2024 wrapped, not by how the market's since
// moved), or omit it for today's live market (the 2026/Live tab). Either
// way the percentile-within-round pool is drawn only from that one draft
// year's own class, not pooled across years -- a weak 2024 TE class
// shouldn't make a 2025 pick look better (or worse) than it really was
// relative to its own draft.
function allDraftPicksWithCurrentValue(year, asOfYear){
  const d = DRAFTS[year];
  if(!d || !d.picks) return [];
  return d.picks.map(p=>({...p, year, currentValue: tradeCalcSiteValue(p.player, p.position, asOfYear)}));
}
// Shared grading curve: percentile-within-round -> letter grade, identical
// to draftGradeByOwner's. Takes an already-valued pick list (from
// allDraftPicksWithCurrentValue, possibly for just one draft year).
function gradeDraftPicksByOwner(all){
  if(!all.length) return [];
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const byRound = {};
  all.forEach(p=>{ (byRound[p.round]=byRound[p.round]||[]).push(p.currentValue); });
  function percentile(p){
    const arr = byRound[p.round];
    const n = arr.length;
    if(n<=1) return 50;
    let less=0, equal=0;
    arr.forEach(v=>{ if(v<p.currentValue) less++; else if(v===p.currentValue) equal++; });
    return (less+(equal-1)/2)/(n-1)*100;
  }
  return owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const avgPercentile = picks.reduce((a,p)=>a+percentile(p),0)/picks.length;
    const diff = avgPercentile-50;
    const slope = diff>=0 ? 2.3 : 1.1;
    const score = Math.max(0, Math.min(100, 76.5+diff*slope));
    const bestPick = picks.slice().sort((a,b)=>b.currentValue-a.currentValue)[0];
    const totalValue = picks.reduce((a,p)=>a+p.currentValue,0);
    const stillValuable = picks.filter(p=>p.currentValue>100).length;
    return {owner, score, letter: letterGrade(score), picks: picks.length, totalValue, stillValuable, bestPick};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
}
// One past draft class, frozen at the moment that season ended -- "still
// valuable" and "total current value" mean valuable AS OF that season's
// last week, not today.
function draftCapitalGradeByOwnerSeason(year){
  return gradeDraftPicksByOwner(allDraftPicksWithCurrentValue(year, year)).map(r=>({...r, year}));
}
// Every past draft pick (every year with picks entered), priced in TODAY's
// live market and graded as one combined field -- this is the "2026 /
// Live" tab, and it moves week to week as the Site Model's own inputs
// (this season's scoring) update, same as the Trade Calculator.
function draftCapitalGradeByOwnerLive(){
  const all = draftCapitalGradedYears().flatMap(y=>allDraftPicksWithCurrentValue(y));
  return gradeDraftPicksByOwner(all);
}
// Every draft year that has picks entered, most recent first.
function draftCapitalGradedYears(){
  return Object.keys(DRAFTS).map(Number).filter(y=>DRAFTS[y] && DRAFTS[y].picks).sort((a,b)=>b-a);
}
// Career roll-up: a straight average of an owner's own available per-season
// (frozen-at-season-end) Draft Capital scores -- one 2024 class and one
// 2025 class each count equally, regardless of draft size. This is the
// number that feeds the Draft grade on the Franchise page.
function draftCapitalGradeByOwnerCareer(){
  const years = draftCapitalGradedYears();
  const bySeason = years.map(y=>draftCapitalGradeByOwnerSeason(y));
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return owners.map(owner=>{
    const rows = bySeason.map(rows=>rows.find(r=>r.owner===owner)).filter(Boolean);
    if(!rows.length) return null;
    const score = rows.reduce((a,r)=>a+r.score,0)/rows.length;
    return {owner, score, letter: letterGrade(score), seasons: rows.length};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);
}
// Draft Capital Grades table for one tab (a frozen past season, or the live
// "2026" pool) -- each team's row expands in place (click the team name) to
// show every individual pick that owner made that tab's data covers, with
// its own measured value, so "who drafted well" can be checked pick by pick
// instead of just trusting the rolled-up grade.
function renderDraftCapitalGradeTableHtml(rows, all, showYearInBestAsset){
  if(!rows.length) return `<p class="note">No draft data to grade yet.</p>`;
  const picksByOwner = {};
  all.forEach(p=>{ (picksByOwner[p.teamOwner]=picksByOwner[p.teamOwner]||[]).push(p); });
  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th><th class="num-cell">Grade</th><th class="num-cell" data-tip="Picks priced above a league-average starter at the time this grade measures.">Picks Still Valuable</th><th class="num-cell">Total Value</th><th>Best Asset</th></tr></thead>
      <tbody>
        ${rows.map(r=>{
          const picks = (picksByOwner[r.owner]||[]).slice().sort((a,b)=>a.round-b.round || a.pick-b.pick);
          return `
          <tr class="draft-capital-head focus-row-target" style="cursor:pointer" onclick="const b=this.nextElementSibling; const open=b.style.display==='table-row'; b.style.display=open?'none':'table-row'; const a=this.querySelector('.draft-board-arrow'); if(a) a.style.transform=open?'rotate(0deg)':'rotate(180deg)';">
            <td class="team-name">${currentTeamName(r.owner)} <span class="draft-board-arrow" style="display:inline-block;font-size:9px;transition:transform .15s;color:var(--muted)">&#9662;</span></td>
            <td class="num-cell" style="font-weight:700">${r.letter} <span class="note">(${r.score.toFixed(1)})</span></td>
            <td class="num-cell">${r.stillValuable} / ${r.picks}</td>
            <td class="num-cell">${r.totalValue.toFixed(1)}</td>
            <td>${r.bestPick.player} <span class="note">(Rd ${r.bestPick.round}${showYearInBestAsset?`, ${r.bestPick.year}`:''} &middot; ${r.bestPick.currentValue.toFixed(1)})</span></td>
          </tr>
          <tr style="display:none">
            <td colspan="5" style="padding:2px 0 12px">
              <table class="table-compact" style="margin:0">
                <thead><tr><th class="num-cell">Rd</th><th class="num-cell">Pick</th><th>Player</th><th>Pos</th>${showYearInBestAsset?'<th class="num-cell">Year</th>':''}<th class="num-cell">Value</th></tr></thead>
                <tbody>
                  ${picks.map(p=>`<tr>
                    <td class="num-cell">${p.round}</td>
                    <td class="num-cell">${p.pick}</td>
                    <td>${p.player}</td>
                    <td>${p.position}</td>
                    ${showYearInBestAsset?`<td class="num-cell">${p.year}</td>`:''}
                    <td class="num-cell ${p.currentValue>100?'luck-pos':p.currentValue<100?'luck-neg':''}">${p.currentValue.toFixed(1)}</td>
                  </tr>`).join("")}
                </tbody>
              </table>
            </td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    </div>
  `;
}
// tabKey: 'live' for the today's-market tab (grade and total value pool
// every past draft class, priced live), or a specific draft year's number
// for that season's own frozen-at-season-end grade. Best Asset always comes
// from the draft class the tab is actually displaying -- the latest class
// on file (the live tab's own "year," priced live) for the Live tab, or
// that season's own class for a frozen tab -- never pooled across years,
// so it never surfaces a different draft year's pick than the one the tab
// name promises.
function renderDraftCapitalTabHtml(tabKey){
  if(tabKey==='live'){
    const years = draftCapitalGradedYears();
    const all = years.flatMap(y=>allDraftPicksWithCurrentValue(y));
    const rows = gradeDraftPicksByOwner(all);
    const latestDraftYear = years[0];
    const bestByOwner = {};
    allDraftPicksWithCurrentValue(latestDraftYear).forEach(p=>{
      const cur = bestByOwner[p.teamOwner];
      if(!cur || p.currentValue>cur.currentValue) bestByOwner[p.teamOwner] = p;
    });
    const rowsWithLatestBest = rows.map(r=>bestByOwner[r.owner] ? {...r, bestPick: bestByOwner[r.owner]} : r);
    return renderDraftCapitalGradeTableHtml(rowsWithLatestBest, all, true);
  }
  const year = +tabKey;
  const all = allDraftPicksWithCurrentValue(year, year);
  return renderDraftCapitalGradeTableHtml(gradeDraftPicksByOwner(all), all, false);
}
function renderDraftCapitalGradesHtml(){
  const years = draftCapitalGradedYears();
  if(!years.length) return `<p class="note">No draft data to grade yet.</p>`;
  const liveYear = Math.max(...Object.keys(PLAYER_SCORES).map(Number));
  const options = [{key:'live', label:`${liveYear} (Live)`}, ...years.map(y=>({key:String(y), label:String(y)}))];
  return `
    <div class="chart-toolbar" style="margin-bottom:10px">
      <span class="note">Season:</span>
      <select id="capitalYearSelect">${options.map(o=>`<option value="${o.key}">${o.label}</option>`).join("")}</select>
    </div>
    <div id="capitalYearWrap">${renderDraftCapitalTabHtml('live')}</div>
  `;
}

// Injury / Missed Games Impact -- replaces the old draft-only "Worst Injury
// Luck" proxy. Covers every player who stuck on an owner's roster that
// season (drafted, traded for, or picked up off waivers -- not just draft
// picks), not just early-round starters. For each player's own run on a
// given owner's roster, this finds the span between their first and last
// week on THAT roster and counts the weeks inside that span where they're
// missing from the lineup entirely. Bounding the span to the owner's own
// appearances -- not the season's last week -- matters: a player who gets
// traded away mid-season stops accruing "missed" weeks the moment he's
// gone, since a trade isn't an injury. Each missed week is priced at that
// player's own season PPG, so losing a stud for a week costs more than
// losing a bench flier. Players with fewer than 3 weeks on the roster are
// dropped -- too short a stint to call anything "missed."
function missedGamesImpactByOwner(year){
  const weeksData = PLAYER_SCORES[year] || {};
  const weekNums = Object.keys(weeksData).map(Number).sort((a,b)=>a-b);
  const byTeamPlayer = {};
  weekNums.forEach(wk=>{
    const teams = weeksData[wk];
    Object.keys(teams).forEach(team=>{
      teams[team].forEach(p=>{
        if(p.pos==='K' || p.pos==='D/ST') return; // streamed, not injury-prone -- same exclusion as draft value
        byTeamPlayer[team] = byTeamPlayer[team] || {};
        (byTeamPlayer[team][p.name] = byTeamPlayer[team][p.name] || []).push(wk);
      });
    });
  });
  const minStint = 3;
  const results = {};
  Object.keys(byTeamPlayer).forEach(team=>{
    const owner = ownerForTeam(year, team);
    if(!owner || owner==="rm2") return;
    Object.keys(byTeamPlayer[team]).forEach(player=>{
      const weeks = byTeamPlayer[team][player].slice().sort((a,b)=>a-b);
      if(weeks.length < minStint) return;
      const span = weeks[weeks.length-1] - weeks[0] + 1;
      const missed = span - weeks.length;
      if(missed <= 0) return;
      const stat = playerSeasonPPG(year, player);
      const ppg = stat ? stat.ppg : 0;
      const ptsLost = missed * ppg;
      results[owner] = results[owner] || {owner, missedGames:0, ptsLost:0, players:[]};
      results[owner].missedGames += missed;
      results[owner].ptsLost += ptsLost;
      results[owner].players.push({player, missed, ppg, ptsLost});
    });
  });
  return Object.values(results).map(r=>({...r, players: r.players.sort((a,b)=>b.ptsLost-a.ptsLost)})).sort((a,b)=>b.ptsLost-a.ptsLost);
}
// All years with real weekly roster data, pooled into one league-wide table
// -- 2026 is mid-season, so its numbers are partial and grow week to week
// right alongside everything else on the Current Season page.
function missedGamesImpactYears(){
  return Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>a-b);
}
function missedGamesImpactByOwnerAllYears(){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const byYear = missedGamesImpactYears().map(y=>({year:y, rows:missedGamesImpactByOwner(y)}));
  return owners.map(owner=>{
    let missedGames=0, ptsLost=0;
    const players = [];
    byYear.forEach(({year, rows})=>{
      const r = rows.find(x=>x.owner===owner);
      if(!r) return;
      missedGames += r.missedGames;
      ptsLost += r.ptsLost;
      r.players.forEach(p=>players.push({...p, year}));
    });
    if(!players.length) return null;
    return {owner, missedGames, ptsLost, players: players.sort((a,b)=>b.ptsLost-a.ptsLost)};
  }).filter(Boolean).sort((a,b)=>b.ptsLost-a.ptsLost);
}

function stealBustRates(threshold=3){
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const steals = picks.filter(p=>p.value>=threshold).length;
    const busts = picks.filter(p=>p.value<=-threshold).length;
    return {owner, total:picks.length, steals, busts, stealRate:steals/picks.length, bustRate:busts/picks.length};
  }).filter(Boolean).sort((a,b)=>(b.stealRate-b.bustRate)-(a.stealRate-a.bustRate));
}

// Average value-over-baseline by position, per owner -- is this manager actually
// good at drafting RBs, or just good at drafting early?
function valueByPosition(){
  const all = allDraftPicksWithValue();
  const positions = [...new Set(all.map(p=>p.position))].filter(Boolean).sort();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return positions.map(pos=>{
    const rows = owners.map(owner=>{
      const picks = all.filter(p=>p.teamOwner===owner && p.position===pos);
      if(!picks.length) return null;
      return {owner, avgValue: picks.reduce((a,p)=>a+p.value,0)/picks.length, count:picks.length};
    }).filter(Boolean).sort((a,b)=>b.avgValue-a.avgValue);
    return {position:pos, rows};
  }).filter(p=>p.rows.length);
}

// The single best-value pick at each position, league-wide, regardless of round
// (Diamonds in the Rough is round-restricted; this isn't).
// Top players at each position for a given season, by real total points scored
// that year -- not tied to draft round at all, unlike Diamonds by Position.
function leagueLeadersByPosition(year){
  const weeks = PLAYER_SCORES[year] || {};
  const totals = {};
  Object.keys(weeks).forEach(weekStr=>{
    const teams = weeks[weekStr];
    Object.keys(teams).forEach(team=>{
      teams[team].forEach(p=>{
        if(!totals[p.name]) totals[p.name] = {name:p.name, pos:p.pos, total:0, games:0};
        totals[p.name].total += p.pts;
        totals[p.name].games += 1;
      });
    });
  });
  const players = Object.values(totals);
  const posOrder = ["QB","RB","WR","TE","K"];
  const positions = posOrder.filter(pos=>players.some(p=>p.pos===pos));
  return positions.map(pos=>{
    const inPos = players.filter(p=>p.pos===pos).sort((a,b)=>b.total-a.total);
    return {position:pos, leaders: inPos.slice(0,5).map(p=>({...p, ppg: p.total/p.games}))};
  });
}

// Every position that has ever shown up in PLAYER_SCORES, in a fixed display order.
function allLeagueLeaderPositions(){
  const posOrder = ["QB","RB","WR","TE","K"];
  const seen = new Set();
  Object.values(PLAYER_SCORES).forEach(weeks=>{
    Object.values(weeks).forEach(teams=>{
      Object.values(teams).forEach(roster=>{ roster.forEach(p=>seen.add(p.pos)); });
    });
  });
  return posOrder.filter(p=>seen.has(p));
}

// Top-5 league leaders at one position, scoped to either 'career' (every year
// combined), a single year (number), or a {from,to} year range -- the FanGraphs
// pattern used elsewhere on this page (see renderLeaderboardsSectionHtml).
function computeLeagueLeaders(position, scope){
  let years;
  if(scope==='career') years = Object.keys(PLAYER_SCORES).map(Number);
  else if(typeof scope==='number') years = [scope];
  else years = Object.keys(PLAYER_SCORES).map(Number).filter(y=>y>=scope.from && y<=scope.to);

  const totals = {};
  years.forEach(year=>{
    const weeks = PLAYER_SCORES[year] || {};
    Object.keys(weeks).forEach(weekStr=>{
      const teams = weeks[weekStr];
      Object.keys(teams).forEach(team=>{
        teams[team].forEach(p=>{
          if(p.pos!==position) return;
          if(!totals[p.name]) totals[p.name] = {name:p.name, pos:p.pos, total:0, games:0};
          totals[p.name].total += p.pts;
          totals[p.name].games += 1;
        });
      });
    });
  });
  return Object.values(totals).sort((a,b)=>b.total-a.total).map(p=>({...p, ppg:p.total/p.games}));
}

function renderLeagueLeadersHtml(position, scopeType, scopeValue){
  const scope = scopeType==='career' ? 'career' : scopeType==='single' ? scopeValue : scopeValue;
  const rows = computeLeagueLeaders(position, scope).slice(0,5);
  const scopeLabel = scopeType==='career' ? 'career, all seasons' : scopeType==='single' ? `${scopeValue}` : `${scopeValue.from}&ndash;${scopeValue.to}`;
  return `
    <div class="table-wrap">
    <table>
      <thead><tr><th>#</th><th>Player</th><th class="num-cell">Total Pts</th><th class="num-cell">Games</th><th class="num-cell">PPG</th></tr></thead>
      <tbody>
        ${rows.length ? rows.map((p,i)=>`<tr>
          <td class="num-cell">${i+1}</td>
          <td>${p.name}</td>
          <td class="num-cell" style="font-weight:700;color:var(--gold-deep)">${p.total.toFixed(1)}</td>
          <td class="num-cell">${p.games}</td>
          <td class="num-cell">${p.ppg.toFixed(1)}</td>
        </tr>`).join("") : `<tr><td colspan="5" class="note" style="text-align:center;padding:14px">No ${position} data for ${scopeLabel}.</td></tr>`}
      </tbody>
    </table>
    </div>
    <p class="note" style="margin-top:8px">Top 5 ${position}s by total fantasy points, ${scopeLabel}.</p>
  `;
}

function renderLeagueLeadersSectionHtml(){
  const allYears = Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>a-b);
  const positions = allLeagueLeaderPositions();
  return `
    <div class="chart-toolbar">
      <select id="llPos">${positions.map(p=>`<option value="${p}">${p}</option>`).join("")}</select>
      <select id="llScopeType">
        <option value="career">Career</option>
        <option value="single">Single Season</option>
        <option value="range">Season Range</option>
      </select>
      <select id="llYear" style="display:none">${allYears.slice().reverse().map(y=>`<option value="${y}">${y}</option>`).join("")}</select>
      <span id="llRangeWrap" style="display:none">
        <select id="llFromYear">${allYears.map(y=>`<option value="${y}">${y}</option>`).join("")}</select>
        <span class="note">to</span>
        <select id="llToYear">${allYears.map(y=>`<option value="${y}" ${y===allYears[allYears.length-1]?'selected':''}>${y}</option>`).join("")}</select>
      </span>
    </div>
    <div id="llResult">${renderLeagueLeadersHtml(positions[0], 'career', 'career')}</div>
  `;
}

// Points left on the bench, 2024-25 only (the only seasons with weekly rosters).
// For each team-week, groups that team's full roster by position and compares
// what they actually started (bench:false) to the best possible lineup at that
// SAME position breakdown -- i.e. if a team started 3 WRs that week (however
// the flex got filled), this checks whether those were their 3 best available
// WRs that week, not whether a different position should have flexed in
// instead. That's a real limitation (it can't catch a wrong FLEX position
// choice), but it correctly catches the much more common mistake of sitting
// your best player at a position in favor of a worse one. Pass a single-year
// array (e.g. [2025]) to scope it to one season instead of the combined total.
// Defaults to every year with weekly roster data on record.
function benchPointsLeftByOwner(years=Object.keys(PLAYER_SCORES).map(Number)){
  const owners = ownersForYears(years);
  const totals = {};
  owners.forEach(o=>{ totals[o] = {actual:0, optimal:0, weeks:0}; });
  years.forEach(year=>{
    const weeks = PLAYER_SCORES[year] || {};
    Object.keys(weeks).forEach(weekStr=>{
      const teams = weeks[weekStr];
      Object.keys(teams).forEach(teamName=>{
        const owner = ownerForTeam(year, teamName);
        if(!owner || !totals[owner]) return;
        const byPos = {};
        teams[teamName].forEach(p=>{ (byPos[p.pos] = byPos[p.pos] || []).push(p); });
        let actualSum = 0, optimalSum = 0;
        Object.keys(byPos).forEach(pos=>{
          const players = byPos[pos];
          const nStarted = players.filter(p=>!p.bench).length;
          if(!nStarted) return;
          actualSum += players.filter(p=>!p.bench).reduce((a,p)=>a+p.pts,0);
          optimalSum += [...players].sort((a,b)=>b.pts-a.pts).slice(0,nStarted).reduce((a,p)=>a+p.pts,0);
        });
        totals[owner].actual += actualSum;
        totals[owner].optimal += optimalSum;
        totals[owner].weeks += 1;
      });
    });
  });
  return owners.map(owner=>{
    const t = totals[owner];
    if(!t.weeks) return null;
    const left = t.optimal - t.actual;
    return {owner, actual:t.actual, optimal:t.optimal, left, weeks:t.weeks, leftPerWeek: left/t.weeks};
  }).filter(Boolean).sort((a,b)=>a.left-b.left);
}

// Strength of schedule, 2024-25 regular season only: each team's average
// opponent final standing (1=best) across every regular-season game they
// played. A lower number means they faced tougher competition on average;
// playoff games are excluded since who you face there depends on your own
// seed, not a fixed schedule.
// League-wide SOS table on Analytics: combines each owner's per-season SOS
// index (computeSOS, indexed to 100 = that year's league-average schedule)
// across every season with weekly data (2024-2025). Deliberately reuses
// computeSOS() rather than a separate calculation, so the site
// only has one definition of "strength of schedule" -- this same number is
// what shows on the History page's Season by Season cards and in each
// owner's Career Report.
function strengthOfSchedule(years){
  const owners = ownersForYears(years);
  const indicesByOwner = {};
  owners.forEach(o=>indicesByOwner[o]=[]);
  (years || Object.keys(MATCHUPS).map(Number)).forEach(year=>{
    computeSOS(year).forEach(r=>{ if(indicesByOwner[r.id]) indicesByOwner[r.id].push(r.index); });
  });
  return owners.map(owner=>{
    const arr = indicesByOwner[owner];
    if(!arr.length) return null;
    return {owner, avgIndex: arr.reduce((a,b)=>a+b,0)/arr.length, seasons: arr.length};
  }).filter(Boolean).sort((a,b)=>b.avgIndex-a.avgIndex);
}

// Team Leaderboards: one metric, one scope, every team ranked. Scope is
// either "career" (all years with any data), a single year number, or an
// array of years (a custom multi-season range) -- all three resolve to the
// same underlying "which years to combine" logic, so a 2-year range and a
// single season use identical math, just over a different year list. Team/
// Draft/Manager Grade are inherently career-spanning formulas with no clean
// multi-season-subset equivalent, so they return null (not an empty list)
// for any scope other than 'career', and the page shows a message rather
// than an empty table. rm2 (the retired franchise) is excluded everywhere,
// consistent with the rest of the site.
function computeLeaderboard(metric, scope){
  const owners = ownersForYears(scope==="career"?null:(Array.isArray(scope)?scope:[scope]));
  const years = scope==="career" ? null : (Array.isArray(scope) ? scope : [scope]);

  function seasonYears(){
    const all = Object.keys(SEASONS).map(Number);
    return years ? all.filter(y=>years.includes(y)) : all;
  }
  function matchupYears(){
    const all = Object.keys(MATCHUPS).map(Number);
    return years ? all.filter(y=>years.includes(y)) : all;
  }
  function playerScoreYears(){
    const all = Object.keys(PLAYER_SCORES).map(Number);
    return years ? all.filter(y=>years.includes(y)) : all;
  }
  // The in-progress season, when this scope should fold it in (career, or a
  // range/single-year scope that explicitly includes it) -- lets win% and
  // PF/PA/game stay current game to game instead of waiting for the season
  // to finish and get its own SEASONS entry.
  const liveYear = currentSeasonInProgressYear();
  const includeLiveYear = liveYear && (!years || years.includes(liveYear));

  if(metric==="winpct"){
    const yrs = seasonYears();
    const acc = {}; owners.forEach(id=>{ acc[id] = {w:0,l:0}; });
    yrs.forEach(year=>{ SEASONS[year].forEach(t=>{ if(acc[t.owner]){ acc[t.owner].w+=t.w; acc[t.owner].l+=t.l; } }); });
    if(includeLiveYear){
      computeCurrentStandings(liveYear).forEach(r=>{ if(acc[r.owner] && r.games>0){ acc[r.owner].w+=r.w; acc[r.owner].l+=r.l; } });
    }
    const rows = owners.filter(id=>acc[id].w+acc[id].l>0).map(id=>{
      const s = acc[id]; const games = s.w+s.l;
      return {owner:id, value: s.w/games, display:(s.w/games*100).toFixed(1)+'%', context:`${s.w}-${s.l}`};
    });
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="pf" || metric==="pa"){
    const key = metric;
    const yrs = seasonYears();
    const acc = {}; owners.forEach(id=>{ acc[id] = {sum:0, games:0}; });
    yrs.forEach(year=>{
      SEASONS[year].forEach(t=>{
        if(t.pf==null || !acc[t.owner]) return;
        acc[t.owner].sum += (key==="pf"?t.pf:t.pa);
        acc[t.owner].games += (t.w+t.l);
      });
    });
    if(includeLiveYear){
      computeCurrentStandings(liveYear).forEach(r=>{
        if(acc[r.owner] && r.games>0){ acc[r.owner].sum += (key==="pf"?r.pf:r.pa); acc[r.owner].games += r.games; }
      });
    }
    const rows = owners.filter(id=>acc[id].games>0).map(id=>{
      const v = acc[id].sum/acc[id].games;
      return {owner:id, value:v, display:v.toFixed(1), context:acc[id].games+' games'};
    });
    return rows.length ? rows.sort((a,b)=> key==="pf" ? b.value-a.value : a.value-b.value) : null;
  }

  if(metric==="sos"){
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = []; });
    yrs.forEach(year=>{ computeSOS(year).forEach(r=>{ if(acc[r.id]) acc[r.id].push(r.index); }); });
    const rows = owners.filter(id=>acc[id].length).map(id=>{
      const arr = acc[id]; const avg = arr.reduce((a,b)=>a+b,0)/arr.length;
      return {owner:id, value:avg, display:avg.toFixed(1), context:arr.length+' season'+(arr.length===1?'':'s')};
    });
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="benchleft"){
    const yrs = playerScoreYears();
    if(!yrs.length) return null;
    const rows = benchPointsLeftByOwner(yrs);
    return rows.length ? rows.map(r=>({owner:r.owner, value:r.left, display:r.left.toFixed(1), context:r.weeks+' wks'})).sort((a,b)=>a.value-b.value) : null;
  }

  if(metric==="teamgrade"){
    if(years) return null;
    const cs = careerStats();
    return owners.filter(id=>cs[id].years>0).map(id=>{
      const g = teamGrade(id); return {owner:id, value:g, display:g.toFixed(1)+' ('+letterGrade(g)+')', context:''};
    }).sort((a,b)=>b.value-a.value);
  }

  if(metric==="draftgrade"){
    if(years) return null;
    return draftGradeByOwner().map(r=>({owner:r.owner, value:r.score, display:r.score.toFixed(1)+' ('+r.letter+')', context:''})).sort((a,b)=>b.value-a.value);
  }

  if(metric==="playoffapprate"){
    const yrs = seasonYears().filter(y=>PLAYOFF_QUALIFIERS[y]);
    if(!yrs.length) return null;
    const rows = owners.map(id=>{
      const eligible = yrs.filter(y=>SEASONS[y].some(t=>t.owner===id));
      if(!eligible.length) return null;
      const made = eligible.filter(y=>PLAYOFF_QUALIFIERS[y].includes(id)).length;
      return {owner:id, value: made/eligible.length, display:(made/eligible.length*100).toFixed(1)+'%', context:`${made}/${eligible.length} seasons`};
    }).filter(Boolean);
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="playoffrecord"){
    const yrs = matchupYears().filter(y=>PLAYOFF_QUALIFIERS[y]);
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = {w:0,l:0}; });
    allGames().filter(g=>yrs.includes(g.year) && g.playoff).forEach(g=>{
      const qualifiers = PLAYOFF_QUALIFIERS[g.year]||[];
      if(!qualifiers.includes(g.oA) || !qualifiers.includes(g.oB)) return;
      const aWon = g.sA>g.sB;
      if(acc[g.oA]){ if(aWon) acc[g.oA].w++; else acc[g.oA].l++; }
      if(acc[g.oB]){ if(!aWon) acc[g.oB].w++; else acc[g.oB].l++; }
    });
    const rows = owners.filter(id=>acc[id].w+acc[id].l>0).map(id=>{
      const s = acc[id]; const g = s.w+s.l;
      return {owner:id, value: g?s.w/g:0, display:`${s.w}-${s.l}`, context:g+' playoff game'+(g===1?'':'s')};
    });
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="weeksfirst"){
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = 0; });
    yrs.forEach(year=>{
      const sw = computeStandingsByWeek(year);
      owners.forEach(id=>{ if(sw.series[id]) acc[id] += sw.series[id].filter(r=>r===1).length; });
    });
    const rows = owners.filter(id=>acc[id]>0).map(id=>({owner:id, value:acc[id], display:String(acc[id]), context:''}));
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="luck"){
    const yrs = seasonYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = {luck:0, count:0}; });
    yrs.forEach(year=>{
      owners.forEach(id=>{
        const r = luckRating(id, year);
        if(r.actualW!=null){ acc[id].luck += (r.actualW - r.xW); acc[id].count++; }
      });
    });
    const rows = owners.filter(id=>acc[id].count>0).map(id=>{
      const v = acc[id].luck;
      return {owner:id, value:v, display:(v>0?'+':'')+v.toFixed(1), context: acc[id].count+' season'+(acc[id].count===1?'':'s')};
    });
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="allplaypct"){
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = {w:0,l:0,t:0}; });
    yrs.forEach(year=>{
      computeAllPlayRecord(year).forEach(r=>{ if(acc[r.owner]){ acc[r.owner].w+=r.w; acc[r.owner].l+=r.l; acc[r.owner].t+=r.t; } });
    });
    const rows = owners.filter(id=>acc[id].w+acc[id].l+acc[id].t>0).map(id=>{
      const s = acc[id]; const g = s.w+s.l+s.t;
      const pct = g ? (s.w+0.5*s.t)/g : 0;
      return {owner:id, value:pct, display:pctFmt(pct), context:`${s.w}-${s.l}-${s.t}`};
    });
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="avgmov" || metric==="avgmod"){
    const wantWin = metric==="avgmov";
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = {sum:0, count:0}; });
    allGames().filter(g=>yrs.includes(g.year)).forEach(g=>{
      const diff = Math.abs(g.sA-g.sB);
      const aWon = g.sA>g.sB;
      if(acc[g.oA] && (aWon===wantWin)){ acc[g.oA].sum+=diff; acc[g.oA].count++; }
      if(acc[g.oB] && ((!aWon)===wantWin)){ acc[g.oB].sum+=diff; acc[g.oB].count++; }
    });
    const rows = owners.filter(id=>acc[id].count>0).map(id=>{
      const v = acc[id].sum/acc[id].count;
      return {owner:id, value:v, display:v.toFixed(1), context:acc[id].count+' game'+(acc[id].count===1?'':'s')};
    });
    return rows.length ? rows.sort((a,b)=> wantWin ? b.value-a.value : a.value-b.value) : null;
  }

  if(metric==="winstreak" || metric==="lossstreak"){
    const wantWin = metric==="winstreak";
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const rows = owners.map(id=>{
      const games = allGames().filter(g=>(g.oA===id||g.oB===id) && yrs.includes(g.year)).sort((a,b)=> a.year-b.year || a.week-b.week);
      let longest=0, current=0, curStartWeek=null, curStartYear=null;
      let bestStartWeek=null, bestStartYear=null, bestEndWeek=null, bestEndYear=null;
      games.forEach(g=>{
        const won = g.oA===id ? g.sA>g.sB : g.sB>g.sA;
        if(won===wantWin){
          if(current===0){ curStartWeek=g.week; curStartYear=g.year; }
          current++;
          if(current>longest){ longest=current; bestStartWeek=curStartWeek; bestStartYear=curStartYear; bestEndWeek=g.week; bestEndYear=g.year; }
        } else { current=0; }
      });
      const context = longest>0
        ? (bestStartYear===bestEndYear
            ? `${bestStartYear} Wk ${bestStartWeek}${bestEndWeek!==bestStartWeek?`\u2013${bestEndWeek}`:''}`
            : `${bestStartYear} Wk ${bestStartWeek} \u2013 ${bestEndYear} Wk ${bestEndWeek}`)
        : '';
      return {owner:id, value:longest, display:String(longest)+' game'+(longest===1?'':'s'), context};
    }).filter(r=>r.value>0);
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="blowoutwins"){
    const yrs = matchupYears();
    if(!yrs.length) return null;
    const acc = {}; owners.forEach(id=>{ acc[id] = 0; });
    allGames().filter(g=>yrs.includes(g.year)).forEach(g=>{
      const diff = Math.abs(g.sA-g.sB);
      if(diff<30) return;
      const aWon = g.sA>g.sB;
      if(aWon && acc[g.oA]!=null) acc[g.oA]++;
      if(!aWon && acc[g.oB]!=null) acc[g.oB]++;
    });
    const rows = owners.filter(id=>acc[id]>0).map(id=>({owner:id, value:acc[id], display:String(acc[id]), context:''}));
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="tradecount"){
    const acc = {}; owners.forEach(id=>{ acc[id] = 0; });
    TRADES.filter(t=> !years || years.includes(t.year)).forEach(t=>{
      if(acc[t.teamA]!=null) acc[t.teamA]++;
      if(acc[t.teamB]!=null) acc[t.teamB]++;
    });
    const rows = owners.filter(id=>acc[id]>0).map(id=>({owner:id, value:acc[id], display:String(acc[id]), context:''}));
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="tradegrade"){
    const rows = owners.map(id=>teamTradeSummary(id, years)).filter(r=>r.trades>0).map(r=>({
      owner: r.owner, value: r.netValue,
      display: (r.netValue>0?'+':'')+r.netValue.toFixed(1)+' PAR',
      context: r.trades+' trade'+(r.trades===1?'':'s')
    }));
    return rows.length ? rows.sort((a,b)=>b.value-a.value) : null;
  }

  if(metric==="managergrade"){
    if(years) return null;
    const cs = careerStats();
    return owners.filter(id=>cs[id].years>0).map(id=>{
      const mg = managerGradeFor(id);
      return {owner:id, value:mg, display:mg.toFixed(1)+' ('+letterGrade(mg)+')', context:''};
    }).sort((a,b)=>b.value-a.value);
  }

  return null;
}

const LEADERBOARD_METRICS = [
  {id:"winpct", label:"Win %"},
  {id:"pf", label:"Points For / Game"},
  {id:"pa", label:"Points Against / Game (lower = better)"},
  {id:"sos", label:"Strength of Schedule Index"},
  {id:"benchleft", label:"Points Left on Bench (lower = better)"},
  {id:"playoffapprate", label:"Playoff Appearance Rate"},
  {id:"playoffrecord", label:"Playoff Record"},
  {id:"weeksfirst", label:"Weeks Spent in First Place"},
  {id:"luck", label:"Luck (Actual Wins − Expected Wins)"},
  {id:"allplaypct", label:"All-Play Win %"},
  {id:"avgmov", label:"Average Margin of Victory"},
  {id:"avgmod", label:"Average Margin of Defeat (lower = better)"},
  {id:"winstreak", label:"Longest Win Streak"},
  {id:"lossstreak", label:"Longest Losing Streak"},
  {id:"blowoutwins", label:"Blowout Wins (30+ points)"},
  {id:"tradecount", label:"Total Trades Made"},
  {id:"tradegrade", label:"Net Trade Value (PAR received − PAR given up)"},
  {id:"teamgrade", label:"Team Grade (career only)"},
  {id:"draftgrade", label:"Draft Grade (career only)"},
  {id:"managergrade", label:"Manager Grade (career only)"}
];

function renderLeaderboardHtml(metric, scope){
  const rows = computeLeaderboard(metric, scope);
  if(!rows){
    return `<p class="note">This stat isn't available for that scope &mdash; try Career, or a season (or range) with the right kind of data on record.</p>`;
  }
  if(!rows.length){
    return `<p class="note">No data for that combination yet.</p>`;
  }
  const isTradeGrade = metric==="tradegrade";
  const years = scope==="career" ? null : (Array.isArray(scope) ? scope : [scope]);
  const teamCell = r => isTradeGrade
    ? `<span style="cursor:pointer;text-decoration:underline dotted;" onclick="
        document.querySelectorAll('.tg-detail-panel').forEach(el=>{ el.style.display='none'; });
        const panel = document.getElementById('tgdetail-${r.owner}');
        if(panel) panel.style.display='block';
      ">${currentTeamName(r.owner)}</span>`
    : `${currentTeamName(r.owner)}`;
  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>#</th><th>Team</th><th class="num-cell">Value</th><th class="num-cell">Sample</th></tr></thead>
      <tbody>
        ${rows.map((r,i)=>`<tr><td class="num-cell">${i+1}</td><td class="team-name">${teamCell(r)}</td><td class="num-cell">${r.display}</td><td class="num-cell">${r.context||'&mdash;'}</td></tr>`).join("")}
      </tbody>
    </table>
    </div>
    ${isTradeGrade ? `
      <p class="note" style="margin-top:8px">Click a team above to see which trades moved that number most.</p>
      ${rows.map(r=>{
        const teamTrades = TRADES.filter(t=>(t.teamA===r.owner || t.teamB===r.owner) && (!years || years.includes(t.year)))
          .map(t=>{
            const g = gradeTrade(t);
            if(!g) return null;
            const isA = t.teamA===r.owner;
            return {t, diff: isA?g.aDiff:g.bDiff, opponent: isA?t.teamB:t.teamA};
          }).filter(Boolean).sort((a,b)=>b.diff-a.diff);
        const body = teamTrades.length
          ? `<div class="table-wrap"><table class="sortable">
              <thead><tr><th>Date</th><th>Opponent</th><th class="num-cell">Impact</th></tr></thead>
              <tbody>
                ${teamTrades.map(x=>`<tr><td>${x.t.date}</td><td>${currentTeamName(x.opponent)}</td><td class="num-cell ${x.diff>0?'luck-pos':x.diff<0?'luck-neg':''}">${x.diff>0?'+':''}${x.diff.toFixed(1)}</td></tr>`).join("")}
              </tbody>
            </table></div>`
          : `<p class="note" style="margin:4px 0">No graded trades for this scope.</p>`;
        return `<div class="tg-detail-panel card" id="tgdetail-${r.owner}" style="display:none;margin-top:10px">
          <div class="note" style="font-weight:700;margin-bottom:6px">${currentTeamName(r.owner)}'s Trades</div>
          ${body}
        </div>`;
      }).join("")}
    ` : ''}
  `;
}

function renderLeaderboardsSectionHtml(){
  const allYears = [...new Set([...Object.keys(SEASONS).map(Number), ...Object.keys(MATCHUPS).map(Number), ...Object.keys(PLAYER_SCORES).map(Number)])].sort((a,b)=>a-b);
  return `
    <div id="jump-leaderboards" class="section-title" style="margin-top:32px;">${iconSvg('grid')}Team Leaderboards</div>
    <div class="chart-toolbar">
      <select id="lbMetric">${LEADERBOARD_METRICS.map(m=>`<option value="${m.id}">${m.label}</option>`).join("")}</select>
      <select id="lbScopeType">
        <option value="career">Career</option>
        <option value="single">Single Season</option>
        <option value="range">Season Range</option>
      </select>
      <select id="lbYear" style="display:none">${allYears.slice().reverse().map(y=>`<option value="${y}">${y}</option>`).join("")}</select>
      <span id="lbRangeWrap" style="display:none">
        <select id="lbFromYear">${allYears.map(y=>`<option value="${y}">${y}</option>`).join("")}</select>
        <span class="note">to</span>
        <select id="lbToYear">${allYears.map(y=>`<option value="${y}" ${y===allYears[allYears.length-1]?'selected':''}>${y}</option>`).join("")}</select>
      </span>
    </div>
    <div id="lbResult">${renderLeaderboardHtml("winpct","career")}</div>
  `;
}

// Historical playoff odds for a given win-loss record after exactly
// (wins+losses) regular-season games. Scans every year that has both weekly
// matchup data (MATCHUPS) and a known final playoff field (PLAYOFF_QUALIFIERS)
// -- currently 2024-2025 -- finds every team-season that had exactly that
// record at that point, and reports how many of them made the playoffs.
// A team with a bye or missing week in the middle of that span is simply
// excluded from that year's count rather than mis-attributed.
function computeOddsByStart(wins, losses){
  const throughWeek = wins+losses;
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const years = Object.keys(MATCHUPS).map(Number).filter(y=>PLAYOFF_QUALIFIERS[y]);
  let made=0, total=0;
  const matchingTeams = [];
  years.forEach(year=>{
    if(throughWeek===0) return; // a 0-0 "record" isn't a real filter
    const weeks = [];
    for(let w=1; w<=throughWeek; w++){
      const wk = (MATCHUPS[year]||[]).find(x=>x.w===w && !x.playoff);
      if(!wk) return; // this year doesn't have that many regular-season weeks on record
      weeks.push(wk);
    }
    const qualifiers = PLAYOFF_QUALIFIERS[year];
    const recs = {};
    owners.forEach(id=>{ recs[id] = {w:0,l:0,games:0}; });
    weeks.forEach(wk=>{
      wk.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(oA && recs[oA]){ recs[oA].games++; if(sA>sB) recs[oA].w++; else recs[oA].l++; }
        if(oB && recs[oB]){ recs[oB].games++; if(sB>sA) recs[oB].w++; else recs[oB].l++; }
      });
    });
    owners.forEach(id=>{
      const r = recs[id];
      if(r.games===throughWeek && r.w===wins && r.l===losses){
        total++;
        const madePlayoffs = qualifiers.includes(id);
        if(madePlayoffs) made++;
        matchingTeams.push({owner:id, year, madePlayoffs});
      }
    });
  });
  return {wins, losses, throughWeek, made, total, pct: total ? made/total : null, matchingTeams};
}

function renderPlayoffOddsHtml(wins, losses){
  if(wins===0 && losses===0){
    return `<p class="note">Pick at least one game.</p>`;
  }
  const r = computeOddsByStart(wins, losses);
  if(!r.total){
    return `<p class="note">No team in any season on record has started exactly ${wins}-${losses}.</p>`;
  }
  const sorted = [...r.matchingTeams].sort((a,b)=> b.year-a.year || currentTeamName(a.owner).localeCompare(currentTeamName(b.owner)));
  return `
    <div class="card stat-card" style="text-align:center;max-width:280px;padding:18px 12px">
      <div class="num">${(r.pct*100).toFixed(1)}%</div>
      <div class="who">made the playoffs</div>
      <div class="label">${r.made} of ${r.total} teams that started ${wins}-${losses}${r.total<6?' &mdash; small sample, treat with caution':''}</div>
    </div>
    <div class="table-wrap" style="margin-top:14px;max-width:400px">
    <table class="sortable">
      <thead><tr><th>Team</th><th>Year</th><th>Made Playoffs?</th></tr></thead>
      <tbody>
        ${sorted.map(m=>`<tr><td class="team-name">${currentTeamName(m.owner)}</td><td>${m.year}</td><td class="${m.madePlayoffs?'luck-pos':'luck-neg'}">${m.madePlayoffs?'Yes':'No'}</td></tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

// A small-sample warning for picks with few weeks of real data (injury, late
// pickup, benching) -- context for whether a value number reflects a full season
// or a shortened one.
function durabilityNote(games){
  if(games==null) return '';
  const low = games < 10;
  return ` <span class="note"${low?' style="color:var(--red)"':''}>${low?'&#9888; ':''}${games}gm</span>`;
}

// Same cutoff durabilityNote() flags as "low" (fewer than 10 games) -- used to
// keep "best pick" callouts from being driven by a short, hot stretch instead
// of a real season. Worst picks and Diamonds by Position aren't filtered by
// this; a small sample explains a bad pick just as often as a good one, and
// Diamonds by Position is about value at the position, not durability.
function playedMostOfSeason(p){
  return p.games!=null && p.games>=10;
}

// Every owner's top/bottom picks (up to 5 each) plus their diamonds, for the
// expandable per-team draft report.
function perOwnerDraftLists(){
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const sorted = [...picks].sort((a,b)=>b.value-a.value);
    const best = sorted.filter(playedMostOfSeason).slice(0,1);
    const worst = [...sorted].reverse().slice(0,1);
    const diamonds = picks.filter(p=>p.round>=9 && p.value>0 && playedMostOfSeason(p)).sort((a,b)=>b.value-a.value).slice(0,5);
    return {owner, best, worst, diamonds};
  }).filter(Boolean);
}

function bestWorstPicks(){
  const all = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const perOwner = owners.map(owner=>{
    const picks = all.filter(p=>p.teamOwner===owner);
    if(!picks.length) return null;
    const bestPool = picks.filter(playedMostOfSeason);
    const best = bestPool.length ? bestPool.reduce((a,b)=>b.value>a.value?b:a) : null;
    const worst = picks.reduce((a,b)=>b.value<a.value?b:a);
    const diamondCandidates = picks.filter(p=>p.round>=9 && p.value>0 && playedMostOfSeason(p));
    const diamond = diamondCandidates.length ? diamondCandidates.reduce((a,b)=>b.value>a.value?b:a) : null;
    return {owner, best, worst, diamond};
  }).filter(Boolean);
  const leagueBest = all.filter(playedMostOfSeason).reduce((a,b)=>b.value>a.value?b:a);
  const leagueWorst = all.reduce((a,b)=>b.value<a.value?b:a);
  return {perOwner, leagueBest, leagueWorst};
}

// Interpolates red -> gold -> green for coloring a PPG value within a min/max range.
// Pass invert=true for a "lower is better" column (e.g. Final Standing) so the
// low end of the range still reads green and the high end still reads red.
function ppgGradientColor(value, min, max, invert){
  if(max===min) return '#3D7A4E';
  let t = Math.max(0, Math.min(1, (value-min)/(max-min)));
  if(invert) t = 1-t;
  const hexToRgb = hex => { const n=parseInt(hex.slice(1),16); return [n>>16&255,n>>8&255,n&255]; };
  const rgbToHex = ([r,g,b]) => '#'+[r,g,b].map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  const red=hexToRgb('#B23B3B'), gold=hexToRgb('#DBA514'), green=hexToRgb('#3D7A4E');
  let c1,c2,localT;
  if(t<0.5){ c1=red; c2=gold; localT=t/0.5; } else { c1=gold; c2=green; localT=(t-0.5)/0.5; }
  return rgbToHex(c1.map((v,i)=>v+(c2[i]-v)*localT));
}


function renderDraftValueHtml(){
  const phases = valueByPhase();
  const bw = bestWorstPicks();
  const missedGames = missedGamesImpactByOwnerAllYears();
  const posValue = valueByPosition();
  const perOwnerLists = perOwnerDraftLists();
  const valClass = v => v>0 ? 'luck-pos' : v<0 ? 'luck-neg' : '';
  const cardRowHtml = r=>`<div style="display:flex;justify-content:space-between;font-size:13px;padding:2px 0;"><span>${currentTeamName(r.owner)}</span><span class="${valClass(r.avgValue)}">${r.avgValue>0?'+':''}${r.avgValue.toFixed(1)}</span></div>`;
  function expandableGroup(rows, idPrefix, pi, rowFn){
    const showToggle = rows.length > 6;
    const top = showToggle ? rows.slice(0,3) : rows;
    const middle = showToggle ? rows.slice(3, rows.length-3) : [];
    const bottom = showToggle ? rows.slice(rows.length-3) : [];
    return `
      ${top.map(rowFn).join("")}
      ${showToggle ? `
        <div id="${idPrefix}-${pi}" style="display:none">${middle.map(rowFn).join("")}</div>
        <div class="phase-toggle" data-target="${idPrefix}-${pi}" data-show-label="Show ${middle.length} more &#9662;" style="cursor:pointer;text-align:center;font-size:11px;color:var(--gold-deep);padding:4px 0;font-weight:700;border-top:1px dashed var(--line);border-bottom:1px dashed var(--line);margin:2px 0;">Show ${middle.length} more &#9662;</div>
      ` : ''}
      ${bottom.map(rowFn).join("")}
    `;
  }
  const pickRow = p=>`<div style="display:flex;justify-content:space-between;font-size:12px;padding:1px 0;gap:6px;"><span>${p.player} <span class="note">(Rd${p.round} '${String(p.year).slice(2)})</span>${durabilityNote(p.games)}</span><span class="${valClass(p.value)}" style="white-space:nowrap">${p.value>0?'+':''}${p.value.toFixed(1)}</span></div>`;
  function pickCategoryBlock(items, idPrefix, owner){
    if(!items.length) return '<div class="note" style="font-size:12px">none found</div>';
    const top = items.slice(0,3);
    const rest = items.slice(3,5);
    const id = `${idPrefix}-${owner}`;
    return `
      ${top.map(pickRow).join("")}
      ${rest.length ? `
        <div id="${id}" style="display:none">${rest.map(pickRow).join("")}</div>
        <div class="phase-toggle" data-target="${id}" data-show-label="Show ${rest.length} more &#9662;" style="cursor:pointer;font-size:10px;color:var(--gold-deep);padding:2px 0 4px;font-weight:700;">Show ${rest.length} more &#9662;</div>
      ` : ''}
    `;
  }

  return `
    <div id="jump-pickvalue" class="section-title">${iconSvg('draft')}Draft Pick Value <span class="sub">points produced by draft slot</span></div>

    <div id="jump-pickrank" class="section-title" style="margin-top:18px;">Best &amp; Worst Picks of All Time <span class="sub">position-rank jump plus points above replacement, QBs discounted</span></div>
    ${renderPickRankHtml()}

    <div id="jump-curve" class="section-title" style="margin-top:18px;">League-Wide Draft Value Curve <span class="sub">average value by pick number</span></div>
    <div class="chart-wrap" style="height:220px"><div class="chart-skeleton" id="skel-chartDraftValueCurve"></div><canvas id="chartDraftValueCurve"></canvas></div>

    <div id="jump-skill" class="section-title" style="margin-top:18px;">Draft Skill by Team <span class="sub">value gained versus draft position</span></div>
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th><th class="num-cell">Rd1 Hit Rate</th><th class="num-cell">Steal Rate</th><th class="num-cell">Bust Rate</th><th class="num-cell">Value Gained</th></tr></thead>
      <tbody>
        ${draftSkillTable().map(r=>`<tr>
          <td>${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.hitRate!=null ? `${(r.hitRate*100).toFixed(0)}% (${r.hitAvgValue>0?'+':''}${r.hitAvgValue.toFixed(1)})` : '&mdash;'}</td>
          <td class="num-cell luck-pos">${(r.stealRate*100).toFixed(0)}% (${r.steals})</td>
          <td class="num-cell luck-neg">${(r.bustRate*100).toFixed(0)}% (${r.busts})</td>
          <td class="num-cell ${valClass(r.avgValue)}">${r.avgValue>0?'+':''}${r.avgValue.toFixed(1)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>

    <div id="jump-slots" class="section-title" style="margin-top:18px;">Draft Slot History <span class="sub">who picked where, and how it went</span></div>
    ${renderDraftSlotHistoryHtml()}

    <div id="jump-phase" class="section-title" style="margin-top:18px;">Value by Draft Phase <span class="sub">avg. PPG above/below baseline</span></div>
    <div class="grid cols-3">
      ${phases.map((ph,pi)=>`<div class="card" style="padding:8px 10px">
        <div class="note" style="font-weight:700;margin-bottom:6px">${ph.label}</div>
        ${expandableGroup(ph.rows, 'phaseMiddle', pi, cardRowHtml)}
      </div>`).join("")}
    </div>

    <div id="jump-position" class="section-title" style="margin-top:18px;">Value by Position <span class="sub">avg. PPG above/below baseline</span></div>
    <div class="grid cols-3">
      ${posValue.map((pos,pi)=>`<div class="card" style="padding:8px 10px">
        <div class="note" style="font-weight:700;margin-bottom:6px">${pos.position}</div>
        ${expandableGroup(pos.rows, 'posMiddle', pi, cardRowHtml)}
      </div>`).join("")}
    </div>

    <div id="jump-injury" class="section-title" style="margin-top:16px;">Injury / Missed Games Impact <span class="sub">points lost to gaps in a player's own run on the roster, all seasons on file</span></div>
    <div class="card" style="margin-bottom:10px;border-top-color:var(--red)">
      <div class="note" style="font-weight:700;margin-bottom:6px;color:var(--red)">Hit Hardest</div>
      <div style="font-size:14px">${currentTeamName(missedGames[0].owner)} &mdash; ${missedGames[0].missedGames} missed games, ${missedGames[0].ptsLost.toFixed(1)} pts lost</div>
      <div class="note" style="margin-top:4px">${missedGames[0].players.slice(0,5).map(p=>`${p.player} (${p.missed}gm, ${p.year}, -${p.ptsLost.toFixed(1)})`).join(', ')}</div>
    </div>
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th><th class="num-cell">Missed Games</th><th class="num-cell">Points Lost</th><th>Hardest Hit</th></tr></thead>
      <tbody>
        ${missedGames.map(r=>`<tr><td>${currentTeamName(r.owner)}</td><td class="num-cell">${r.missedGames}</td><td class="num-cell luck-neg">-${r.ptsLost.toFixed(1)}</td><td>${r.players[0] ? `${r.players[0].player} (${r.players[0].year}, ${r.players[0].missed}gm)` : '&mdash;'}</td></tr>`).join("")}
      </tbody>
    </table>
    </div>

    <div id="jump-bestworst" class="section-title" style="margin-top:16px;">League Best &amp; Worst Pick</div>
    <div class="grid cols-2">
      <div class="card">
        <div class="note" style="font-weight:700;margin-bottom:6px;color:var(--green)">League's Best Pick</div>
        <div style="font-size:14px">${bw.leagueBest.player} (${bw.leagueBest.position}) &mdash; ${currentTeamName(bw.leagueBest.teamOwner)}</div>
        <div class="note">${bw.leagueBest.year} Rd ${bw.leagueBest.round}, ${bw.leagueBest.ppg.toFixed(1)} PPG (${bw.leagueBest.value>=0?'+':''}${bw.leagueBest.value.toFixed(1)} vs. baseline)${durabilityNote(bw.leagueBest.games)}</div>
      </div>
      <div class="card">
        <div class="note" style="font-weight:700;margin-bottom:6px;color:var(--red)">League's Worst Pick</div>
        <div style="font-size:14px">${bw.leagueWorst.player} (${bw.leagueWorst.position}) &mdash; ${currentTeamName(bw.leagueWorst.teamOwner)}</div>
        <div class="note">${bw.leagueWorst.year} Rd ${bw.leagueWorst.round}, ${bw.leagueWorst.ppg.toFixed(1)} PPG (${bw.leagueWorst.value.toFixed(1)} vs. baseline)${durabilityNote(bw.leagueWorst.games)}</div>
      </div>
    </div>

    <div id="jump-teamreports" class="section-title" style="margin-top:16px;">Every Team's Draft Report <span class="sub">best &amp; worst picks (expandable)</span></div>
    <div class="grid cols-2">
      ${perOwnerLists.map(o=>`<div class="card" style="padding:8px 10px">
        <div class="team-name" style="margin-bottom:4px">${currentTeamName(o.owner)}</div>
        <div class="note" style="font-weight:700;color:var(--green);margin-top:4px;font-size:11px;text-transform:uppercase;letter-spacing:.03em">Best Picks</div>
        ${pickCategoryBlock(o.best, 'ownerBest', o.owner)}
        <div class="note" style="font-weight:700;color:var(--red);margin-top:6px;font-size:11px;text-transform:uppercase;letter-spacing:.03em">Worst Picks</div>
        ${pickCategoryBlock(o.worst, 'ownerWorst', o.owner)}
      </div>`).join("")}
    </div>
  `;
}

function draftTendencies(id){
  const picks = [];
  const years = [];
  Object.keys(DRAFTS).map(Number).sort((a,b)=>a-b).forEach(year=>{
    const d = DRAFTS[year];
    if(d && d.picks){
      const mine = d.picks.filter(p=>p.teamOwner===id && p.position!=="D/ST");
      if(mine.length){ picks.push(...mine); years.push(year); }
    }
  });
  if(!picks.length) return null;

  const byPos = {};
  picks.forEach(p=>{ (byPos[p.position]=byPos[p.position]||[]).push(p.round); });
  const rows = Object.keys(byPos).map(pos=>{
    const rounds = byPos[pos];
    return { pos, count: rounds.length, avgRound: rounds.reduce((a,b)=>a+b,0)/rounds.length };
  }).sort((a,b)=>a.avgRound-b.avgRound);

  // Which positions dominate each stretch of the draft.
  const phases = [
    {label:"R1", min:1, max:1},
    {label:"R2-4", min:2, max:4},
    {label:"R5-8", min:5, max:8},
    {label:"R9-12", min:9, max:12},
    {label:"R13-16", min:13, max:16}
  ];
  const phaseRows = phases.map(ph=>{
    const inPhase = picks.filter(p=>p.round>=ph.min && p.round<=ph.max);
    const counts = {};
    inPhase.forEach(p=>{ counts[p.position]=(counts[p.position]||0)+1; });
    const sorted = Object.keys(counts).sort((a,b)=>counts[b]-counts[a]);
    return { label:ph.label, total:inPhase.length, counts, sorted };
  });

  const earliestPosOverall = rows[0];
  const latestPosOverall = [...rows].sort((a,b)=>b.avgRound-a.avgRound)[0];
  const summary = rows.length>=2
    ? `Goes ${earliestPosOverall.pos} earliest on average (Rd ${earliestPosOverall.avgRound.toFixed(1)}), and waits longest on ${latestPosOverall.pos} (Rd ${latestPosOverall.avgRound.toFixed(1)}).`
    : null;

  return {rows, years, phaseRows, summary};
}


// The Franchise page's "Draft" grade: blends the production-based grade
// (draftGradeByOwner -- did each pick outproduce its round at the time)
// with the Draft Capital career grade above (draftCapitalGradeByOwnerCareer
// -- is the player each pick turned into still worth something right now),
// weighted evenly. A GM can win on one and lose on the other -- nailing a
// Round 8 flyer who's since cratered in value scores well on production,
// poorly on capital -- so this is meant to reward both finding production
// AND the asset still holding up today, not just one or the other.
function franchiseDraftGradeFor(id){
  const prodRow = draftGradeByOwner().find(r=>r.owner===id);
  const prodScore = prodRow ? prodRow.score : 50;
  const capRow = draftCapitalGradeByOwnerCareer().find(r=>r.owner===id);
  const capScore = capRow ? capRow.score : 50;
  const score = Math.max(0, Math.min(100, prodScore*0.5 + capScore*0.5));
  return { score, letter: letterGrade(score), prodScore, capScore, capLetter: capRow ? capRow.letter : 'N/A' };
}

