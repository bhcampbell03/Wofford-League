/* ============ PAGE: WEEKLY REPORT (+ playoff bracket) ============ */

// Splits playoff-week games into the true championship-elimination path vs.
// placement/consolation games (both are real ESPN playoff games, but only the
// championship path forms a clean single-elimination tree back to one champion).
function buildChampionshipPath(year){
  const qualifiers = PLAYOFF_QUALIFIERS[year]||[];
  const weeks = (MATCHUPS[year]||[]).filter(w=>w.playoff).sort((a,b)=>a.w-b.w);
  let alive = new Set(qualifiers);
  const rounds = [];
  const placementGames = [];
  weeks.forEach(week=>{
    const champGames = [];
    week.g.forEach(([tA,sA,tB,sB,isChamp])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(!qualifiers.includes(oA) || !qualifiers.includes(oB)) return;
      if(alive.has(oA) && alive.has(oB)){
        champGames.push({tA,sA,tB,sB,isChamp:!!isChamp,oA,oB});
      } else {
        placementGames.push({week:week.w, label:week.playoff, tA,sA,tB,sB,oA,oB});
      }
    });
    champGames.forEach(g=>{
      const loserOwner = g.sA>g.sB ? g.oB : g.oA;
      alive.delete(loserOwner);
    });
    if(champGames.length) rounds.push({label:week.playoff, games:champGames});
  });
  return {rounds, placementGames};
}

// How far one team advanced in a given year's championship-elimination path.
// Returns {code, label}: 'nodata' when there's no bracket record for that
// year at all, 'missed' when they didn't qualify, 'champion'/'runnerup' for
// the title game, or 'exit<roundIndex>' for an earlier-round loss.
function playoffAdvancement(year, id){
  if(!PLAYOFF_QUALIFIERS[year]) return {code:'nodata', label:'No bracket data'};
  if(!PLAYOFF_QUALIFIERS[year].includes(id)) return {code:'missed', label:'Missed Playoffs'};
  const {rounds} = buildChampionshipPath(year);
  let lastRoundIdx=-1, lastGame=null;
  rounds.forEach((r,ri)=>{
    r.games.forEach(g=>{ if(g.oA===id || g.oB===id){ lastRoundIdx=ri; lastGame=g; } });
  });
  if(lastRoundIdx===-1) return {code:'qualified', label:'Qualified'};
  const isFinal = lastRoundIdx===rounds.length-1;
  if(isFinal && lastGame.isChamp){
    const winner = lastGame.sA>lastGame.sB ? lastGame.oA : lastGame.oB;
    return winner===id ? {code:'champion', label:'Champion'} : {code:'runnerup', label:'Runner-up'};
  }
  const fromEnd = rounds.length-1-lastRoundIdx; // 1 = the round before the title game
  return fromEnd===1 ? {code:'exit1', label:'Semifinal Exit'} : {code:'exit0', label:`${rounds[lastRoundIdx].label} Exit`};
}

function renderBracketHeatmapHtml(){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const years = Object.keys(PLAYOFF_QUALIFIERS).map(Number).sort((a,b)=>a-b);
  const style = {
    champion:  {bg:'#8F6B0D', fg:'#fff', sym:'\uD83C\uDFC6'},
    runnerup:  {bg:'#B8AFA0', fg:'#fff', sym:'\uD83E\uDD48'},
    exit1:     {bg:'#D98C4A', fg:'#fff', sym:'SF'},
    exit0:     {bg:'#E8C9A8', fg:'var(--text)', sym:'R1'},
    qualified: {bg:'#E8E2D4', fg:'var(--text)', sym:'?'},
    missed:    {bg:'var(--panel2)', fg:'var(--muted)', sym:'\u2014'},
    nodata:    {bg:'transparent', fg:'var(--muted)', sym:''}
  };
  return `
    <div class="table-wrap">
    <table style="width:auto;max-width:420px;table-layout:fixed">
      <thead><tr><th style="width:220px">Team</th>${years.map(y=>`<th class="num-cell" style="width:70px">${y}</th>`).join("")}</tr></thead>
      <tbody>
        ${ids.map(id=>`<tr>
          <td class="team-name">${currentTeamName(id)}</td>
          ${years.map(y=>{
            const r = playoffAdvancement(y,id);
            const s = style[r.code] || style.qualified;
            return `<td class="num-cell" style="background:${s.bg};color:${s.fg};font-weight:800;" title="${r.label}">${s.sym}</td>`;
          }).join("")}
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
    <div class="note" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:14px;">
      <span>${style.champion.sym} Champion</span>
      <span>${style.runnerup.sym} Runner-up</span>
      <span>${style.exit1.sym} Semifinal exit</span>
      <span>${style.exit0.sym} Round 1 exit</span>
      <span>${style.missed.sym} Missed playoffs</span>
    </div>
  `;
}

// Groups placement/consolation games into their own separate mini-brackets, based
// on which teams actually play each other across the placement games -- two games
// end up in the same group only if they share a team (directly or transitively).
function groupConsolationBrackets(year){
  const {placementGames} = buildChampionshipPath(year);
  if(!placementGames.length) return [];
  const byWeek = {};
  placementGames.forEach(g=>{ (byWeek[g.week]=byWeek[g.week]||[]).push(g); });
  const weekNums = Object.keys(byWeek).map(Number).sort((a,b)=>a-b);

  // Union-find over owner ids that appear together in any placement game.
  const parent = {};
  function find(x){ if(!(x in parent)) parent[x]=x; while(parent[x]!==x){ parent[x]=parent[parent[x]]; x=parent[x]; } return x; }
  function union(a,b){ const ra=find(a), rb=find(b); if(ra!==rb) parent[ra]=rb; }
  placementGames.forEach(g=>union(g.oA,g.oB));

  const groups = {};
  placementGames.forEach(g=>{
    const root = find(g.oA);
    (groups[root]=groups[root]||[]).push(g);
  });

  return Object.values(groups).map(games=>{
    const gamesByWeek = {};
    games.forEach(g=>{ (gamesByWeek[g.week]=gamesByWeek[g.week]||[]).push(g); });
    const rounds = Object.keys(gamesByWeek).map(Number).sort((a,b)=>a-b).map(w=>({
      label: gamesByWeek[w][0].label,
      games: gamesByWeek[w]
    }));
    return rounds;
  });
}

// Computes a vertical position for every game in a set of rounds, so each game's y
// sits at the midpoint of the previous-round game(s) that fed into it -- this is
// what lets the tree draw fully connected elbow lines, including through byes,
// without needing hand-entered seed positions.
function layoutBracketRounds(rounds){
  if(!rounds.length) return null;
  const rowH = 90;
  let cursorY = 0;
  const roundOut = [];
  rounds.forEach((round, ri)=>{
    const games = round.games.map(g=>{
      let parentYs = [], parentOwners = [];
      if(ri>0){
        roundOut[ri-1].games.forEach(pg=>{
          if(pg.winnerOwner===g.oA || pg.winnerOwner===g.oB){ parentYs.push(pg.y); parentOwners.push(pg.winnerOwner); }
        });
      }
      let y;
      if(parentYs.length===2) y=(parentYs[0]+parentYs[1])/2;
      else if(parentYs.length===1) y=parentYs[0];
      else { y=cursorY; cursorY+=rowH; }
      const winnerOwner = g.sA>g.sB ? g.oA : g.oB;
      // A team only had a bye if it's genuinely new to this bracket this round --
      // not just "didn't win" last round. A team that lost but still plays again
      // (e.g. a rematch in a placement bracket) isn't a bye, so check for any
      // appearance last round, not just a win.
      let byeOwner = null;
      if(ri>0 && parentOwners.length===1){
        const candidate = parentOwners[0]===g.oA ? g.oB : g.oA;
        const appearedLastRound = roundOut[ri-1].games.some(pg=>pg.oA===candidate || pg.oB===candidate);
        if(!appearedLastRound) byeOwner = candidate;
      }
      return {...g, y, parentYs, parentOwners, winnerOwner, byeOwner};
    });
    roundOut.push({label:round.label, games});
  });
  return {roundOut, rowH};
}

function layoutChampionshipBracket(year){
  const {rounds} = buildChampionshipPath(year);
  return layoutBracketRounds(rounds);
}

// Renders one connected bracket tree (SVG connector lines + positioned boxes).
// When showChampion is true, a trophy box trails the final game.
function renderBracketTree(layout, showChampion){
  if(!layout) return '';
  const {roundOut} = layout;
  const boxW = 210, boxH = 56, colW = 250, pad = 20;
  const numRounds = roundOut.length;
  const allYs = roundOut.flatMap(r=>r.games.map(g=>g.y));
  const minY = Math.min(...allYs), maxY = Math.max(...allYs);
  const width = (numRounds + (showChampion?1:0))*colW + pad*2;
  const height = (maxY-minY) + boxH + pad*2;
  const offsetY = pad - minY + boxH/2;
  const boxTop = y => y + offsetY - boxH/2;
  const boxLeft = ri => ri*colW + pad;

  let svg = "";
  roundOut.forEach((round, ri)=>{
    if(ri===0) return;
    round.games.forEach(g=>{
      const x1 = boxLeft(ri-1) + boxW, x2 = boxLeft(ri);
      const midX = (x1+x2)/2, childY = g.y + offsetY;
      if(g.parentYs.length===2){
        const y1 = g.parentYs[0]+offsetY, y2 = g.parentYs[1]+offsetY;
        svg += `<line x1="${x1}" y1="${y1}" x2="${midX}" y2="${y1}" stroke="#DBA514" stroke-width="2"/>`;
        svg += `<line x1="${x1}" y1="${y2}" x2="${midX}" y2="${y2}" stroke="#DBA514" stroke-width="2"/>`;
        svg += `<line x1="${midX}" y1="${y1}" x2="${midX}" y2="${y2}" stroke="#DBA514" stroke-width="2"/>`;
        svg += `<line x1="${midX}" y1="${childY}" x2="${x2}" y2="${childY}" stroke="#DBA514" stroke-width="2"/>`;
      } else if(g.parentYs.length===1){
        svg += `<line x1="${x1}" y1="${childY}" x2="${x2}" y2="${childY}" stroke="#DBA514" stroke-width="2"/>`;
      }
    });
  });
  const finalGame = roundOut[numRounds-1].games[0];
  let champBoxHtml = '';
  if(showChampion){
    const champX1 = boxLeft(numRounds-1)+boxW, champX2 = boxLeft(numRounds), champY = finalGame.y+offsetY;
    svg += `<line x1="${champX1}" y1="${champY}" x2="${champX2}" y2="${champY}" stroke="#DBA514" stroke-width="2"/>`;
    const champTeam = finalGame.sA>finalGame.sB ? finalGame.tA : finalGame.tB;
    champBoxHtml = `<div class="bracket-champion-box" style="top:${boxTop(finalGame.y)}px;left:${boxLeft(numRounds)}px;width:${boxW}px;height:${boxH}px;">
      <div class="bracket-champion-medal">🏅</div>
      <div class="bracket-champion-name">${champTeam}</div>
      <div class="bracket-champion-tag">CHAMPION</div>
    </div>`;
  }

  const boxesHtml = roundOut.map((round,ri)=>round.games.map(g=>{
    const aWin = g.sA>g.sB;
    return `<div class="bracket-box" style="top:${boxTop(g.y)}px;left:${boxLeft(ri)}px;width:${boxW}px;height:${boxH}px;">
      <div class="bracket-team ${aWin?'winner':''}"><span>${g.tA}</span><span>${g.sA.toFixed(2)}</span></div>
      <div class="bracket-team ${!aWin?'winner':''}"><span>${g.tB}</span><span>${g.sB.toFixed(2)}</span></div>
    </div>`;
  }).join("")).join("");

  const roundLabelsHtml = roundOut.map((round,ri)=>`<div class="bracket-round-label" style="left:${boxLeft(ri)}px;width:${boxW}px;">${round.label}</div>`).join("");

  return `
    <div class="bracket-scroll">
      <div class="bracket-tree" style="width:${width}px;height:${height}px;">
        <svg class="bracket-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${svg}</svg>
        ${roundLabelsHtml}
        ${boxesHtml}
        ${champBoxHtml}
      </div>
    </div>
  `;
}

// Projected playoff bracket for a season still in its regular season -- seeds
// the field exactly the way the real bracket would be seeded (division
// winners first per League Bylaws Article V.1, then the next-best records
// league-wide, via the same selectPlayoffQualifiers used by the Championship
// Odds simulation), slots it into a standard bye-aware bracket shape, and
// shows "TBD" for every matchup beyond Round 1 since no games have been
// played yet. Recomputed from current standings on every render, so it
// updates itself as the season goes -- once real playoff weeks get entered
// for this year (and a PLAYOFF_QUALIFIERS entry exists), pageLiveSeason
// switches over to the real renderBracketHtml bracket instead of this one.
function renderProjectedBracketHtml(year){
  const standings = computeCurrentStandings(year);
  if(!standings.length) return `<p class="note">Not enough data yet to project a field.</p>`;
  const records = {};
  standings.forEach(r=>{ records[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  const qualifiers = selectPlayoffQualifiers(records, CURRENT_SEASON_PLAYOFF_SPOTS);
  const n = qualifiers.length;
  let pow2 = 1;
  while(pow2*2<=n) pow2*=2;
  if(pow2<n) pow2*=2;
  function seedOrder(size){
    let order = [1];
    while(order.length<size){
      const total = order.length*2+1;
      const next = [];
      order.forEach(s=>{ next.push(s); next.push(total-s); });
      order = next;
    }
    return order;
  }
  const slots = seedOrder(pow2).map(seedNum => seedNum<=n ? {seed:seedNum, owner:qualifiers[seedNum-1]} : null);
  const round1 = [];
  for(let i=0;i<slots.length;i+=2) round1.push([slots[i], slots[i+1]]);
  const numRounds = Math.round(Math.log2(pow2));
  function teamBoxHtml(slot){
    if(!slot) return `<div class="pb-team pb-bye">BYE</div>`;
    return `<div class="pb-team" data-tip="${currentTeamName(slot.owner)} &mdash; seed ${slot.seed}, ${records[slot.owner].w}-${records[slot.owner].l}"><span class="pb-seed">${slot.seed}</span><span class="pb-name">${currentTeamName(slot.owner)}</span></div>`;
  }
  const roundsHtml = [];
  roundsHtml.push(`<div class="pb-round"><div class="pb-round-label">Round 1</div>${round1.map(([a,b])=>`<div class="pb-matchup">${teamBoxHtml(a)}${teamBoxHtml(b)}</div>`).join("")}</div>`);
  for(let r=1; r<numRounds; r++){
    const matchCount = round1.length / Math.pow(2,r);
    const isFinal = r===numRounds-1;
    roundsHtml.push(`<div class="pb-round"><div class="pb-round-label">${isFinal?'Championship':'Round '+(r+1)}</div>${Array.from({length:matchCount}).map(()=>`<div class="pb-matchup"><div class="pb-team pb-tbd">TBD</div><div class="pb-team pb-tbd">TBD</div></div>`).join("")}</div>`);
  }
  return `<div class="pb-wrap">${roundsHtml.join("")}</div>`;
}


// Games among teams that missed the playoffs (the losers bracket), grouped into connected brackets.
function groupLosersBrackets(year){
  const q = PLAYOFF_QUALIFIERS[year]||[]; if(!q.length) return [];
  const games = [];
  (MATCHUPS[year]||[]).filter(w=>w.playoff).sort((a,b)=>a.w-b.w).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(!oA || !oB || q.includes(oA) || q.includes(oB)) return;
      games.push({week:week.w, label:week.playoff, tA,sA,tB,sB,oA,oB});
    });
  });
  if(!games.length) return [];
  const parent = {};
  const find = x=>{ if(!(x in parent)) parent[x]=x; while(parent[x]!==x){ parent[x]=parent[parent[x]]; x=parent[x]; } return x; };
  games.forEach(g=>{ const ra=find(g.oA), rb=find(g.oB); if(ra!==rb) parent[ra]=rb; });
  const groups = {};
  games.forEach(g=>{ (groups[find(g.oA)] = groups[find(g.oA)] || []).push(g); });
  return Object.values(groups).map(gs=>{
    const byWeek = {}; gs.forEach(g=>{ (byWeek[g.week] = byWeek[g.week] || []).push(g); });
    return Object.keys(byWeek).map(Number).sort((a,b)=>a-b).map(w=>({label:byWeek[w][0].label, games:byWeek[w]}));
  });
}
function renderLosersBracketHtml(year){
  const groups = groupLosersBrackets(year);
  if(!groups.length) return '';
  let last = '';
  try{
    const done = CHAMPIONS.some(c=>c.year===year);
    const S = (SEASONS[year]||[]).slice().sort((a,b)=>a.rank-b.rank);
    if(done && S.length) last = `<p class="note" style="margin:10px 0 0"><b>Finished last in ${year}:</b> ${S[S.length-1].team} (${S[S.length-1].w}-${S[S.length-1].l}).</p>`;
  }catch(e){}
  return `<div class="section-title minor" style="margin-top:22px">Losers Bracket${groups.length>1?'s':''}</div>
    <p class="note" style="margin:4px 0 14px">The consolation games among teams that missed the playoffs, played the same weeks as the championship bracket.</p>
    ${groups.map(rounds=>renderBracketTree(layoutBracketRounds(rounds), false)).join('<div style="height:16px"></div>')}${last}`;
}
function renderBracketHtml(year){
  const champLayout = layoutChampionshipBracket(year);
  if(!champLayout) return `<p class="note">No bracket data for ${year}.</p>`;
  const champHtml = renderBracketTree(champLayout, true);

  const consolationGroups = groupConsolationBrackets(year);
  const consolationHtml = consolationGroups.length ? `
    <div class="section-title minor" style="margin-top:18px">Placement Bracket${consolationGroups.length>1?'s':''}</div>
    <p class="note" style="margin:4px 0 14px">Consolation and seeding games among teams already out of championship contention, played the same weeks as the bracket above.</p>
    ${consolationGroups.map(rounds=>renderBracketTree(layoutBracketRounds(rounds), false)).join('<div style="height:16px"></div>')}
  ` : '';

  return champHtml + consolationHtml + renderLosersBracketHtml(year);
}

function allWeeksList(){
  const list = [];
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a).forEach(year=>{
    [...MATCHUPS[year]].sort((a,b)=>b.w-a.w).forEach(week=>{
      list.push({year, week:week.w, playoff:week.playoff||null});
    });
  });
  return list;
}

function teamNameInYear(year, id){
  const t = SEASONS[year] && SEASONS[year].find(s=>s.owner===id);
  return t ? t.team : currentTeamName(id);
}



// Draft round + drafting owner for every player, by year (for flagging "busts").
const _draftLookupCache = {};
function draftRoundLookup(year){
  if(_draftLookupCache[year]) return _draftLookupCache[year];
  const draft = DRAFTS[year];
  const lookup = {};
  if(draft && draft.picks){
    draft.picks.forEach(p=>{ lookup[p.player] = {round:p.round}; });
  }
  _draftLookupCache[year] = lookup;
  return lookup;
}

// A "bust" that week: a starter drafted in the first few rounds who scored in
// single digits. Uses whoever actually started them that week (their real
// roster that week per PLAYER_SCORES), not necessarily the manager who drafted
// them, since trades/waivers can move a player between the two.
function weeklyBusts(year, week, maxRound=3, threshold=10){
  const lookup = draftRoundLookup(year);
  const wk = PLAYER_SCORES[year] && PLAYER_SCORES[year][week];
  if(!wk) return [];
  const busts = [];
  Object.keys(wk).forEach(team=>{
    wk[team].forEach(p=>{
      if(p.bench) return;
      if(p.pos==='K' || p.pos==='D/ST') return;
      const draftInfo = lookup[p.name];
      if(!draftInfo || draftInfo.round > maxRound) return;
      if(p.pts >= threshold) return;
      busts.push({name:p.name, pos:p.pos, pts:p.pts, round:draftInfo.round, team});
    });
  });
  return busts.sort((a,b)=>a.pts-b.pts);
}

function renderWeeklyBustsHtml(year, week){
  if(!DRAFTS[year] || !DRAFTS[year].picks){
    return `<p class="note">Draft data not available for ${year} yet, so busts (which need each player's draft round) can't be computed.</p>`;
  }
  const busts = weeklyBusts(year, week);
  if(!busts.length){
    return `<p class="note">No Round 1&ndash;3 starters had a single-digit week this week.</p>`;
  }
  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Player</th><th>Pos</th><th>Team</th><th class="num-cell">Draft Rd</th><th class="num-cell">Points</th></tr></thead>
      <tbody>
        ${busts.map(b=>`<tr><td>${b.name}</td><td>${b.pos}</td><td>${b.team}</td><td class="num-cell">Rd ${b.round}</td><td class="num-cell luck-neg">${b.pts.toFixed(1)}</td></tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

function topScorersFor(year, week, team){
  const wk = PLAYER_SCORES[year] && PLAYER_SCORES[year][week];
  if(!wk || !wk[team]) return null;
  // Only starters count for "top scorers" -- bench players didn't contribute to the score.
  return wk[team].filter(p=>!p.bench).sort((a,b)=>b.pts-a.pts).slice(0,5);
}

function renderBoxScoresHtml(year, week){
  const weekObj = (MATCHUPS[year]||[]).find(w=>w.w===week);
  if(!weekObj) return `<p class="note">No data for that week.</p>`;
  return `
    <div class="grid cols-2">
      ${weekObj.g.map((g,i)=>{
        const [tA,sA,tB,sB] = g;
        const gameId = `bs-${year}-${week}-${i}`;
        const topA = topScorersFor(year,week,tA);
        const topB = topScorersFor(year,week,tB);
        function scorerList(top){
          if(!top) return `<p class="note" style="margin:0">Not available yet &mdash; needs player-level weekly data.</p>`;
          return top.map(p=>`<div style="font-size:13px;display:flex;justify-content:space-between;padding:3px 0;"><span>${p.name} <span class="note">${p.pos}</span></span><span>${p.pts.toFixed(1)}</span></div>`).join("");
        }
        return `<div class="card box-score-card">
          <div class="box-score-toggle" data-target="${gameId}">
            <div class="matchup-row" style="border:none;padding:0;">
              <div class="side">${tA}</div>
              <div class="score ${sA>sB?'win':''}">${sA.toFixed(2)}</div>
              <div class="vs">${weekObj.playoff?weekObj.playoff:'Wk '+week}</div>
              <div class="score ${sB>sA?'win':''}">${sB.toFixed(2)}</div>
              <div class="side" style="text-align:right">${tB}</div>
            </div>
          </div>
          <div class="box-score-detail" id="${gameId}" style="display:none;margin-top:10px;padding-top:14px;border-top:1px solid var(--line);">
            <div class="grid cols-2">
              <div>
                <div class="note" style="font-weight:700;margin-bottom:6px">${tA} &mdash; Top Scorers</div>
                ${scorerList(topA)}
              </div>
              <div>
                <div class="note" style="font-weight:700;margin-bottom:6px">${tB} &mdash; Top Scorers</div>
                ${scorerList(topB)}
              </div>
            </div>
          </div>
        </div>`;
      }).join("")}
    </div>
  `;
}

function computeWeeklyReport(year, week){
  const weekObj = (MATCHUPS[year]||[]).find(w=>w.w===week);
  if(!weekObj) return null;
  const entries = [];
  weekObj.g.forEach(([tA,sA,tB,sB])=>{
    entries.push({team:tA, score:sA, win:sA>sB});
    entries.push({team:tB, score:sB, win:sB>sA});
  });
  const best = entries.reduce((a,b)=>b.score>a.score?b:a);
  const worst = entries.reduce((a,b)=>b.score<a.score?b:a);
  const winners = entries.filter(e=>e.win);
  const losers = entries.filter(e=>!e.win);
  const luckiest = winners.length ? winners.reduce((a,b)=>b.score<a.score?b:a) : null;
  const unluckiest = losers.length ? losers.reduce((a,b)=>b.score>a.score?b:a) : null;

  let swingUp=null, swingDown=null;
  if(!weekObj.playoff){
    const sw = computeStandingsByWeek(year);
    const idx = sw.weekLabels.indexOf(week);
    if(idx>0){
      sw.ids.forEach(id=>{
        const before = sw.series[id][idx-1], after = sw.series[id][idx];
        const delta = before-after;
        if(!swingUp || delta>swingUp.delta) swingUp={id,delta,before,after};
        if(!swingDown || delta<swingDown.delta) swingDown={id,delta,before,after};
      });
    }
  }
  return {year, week, playoff:weekObj.playoff||null, best, worst, luckiest, unluckiest, swingUp, swingDown};
}

function renderWeeklyReportHtml(year, week){
  const r = computeWeeklyReport(year, week);
  if(!r) return `<p class="note">No data for that week.</p>`;
  return `
    <div class="section-title">${r.year} Week ${r.week}${r.playoff?' &middot; '+r.playoff:''}</div>
    <div class="grid cols-3">
      <div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Best Performer</div>
        <div style="font-weight:800;font-family:var(--font-display)">${r.best.team}</div>
        <div class="note">${r.best.score.toFixed(2)} pts</div>
      </div>
      <div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Worst Performer</div>
        <div style="font-weight:800;font-family:var(--font-display)">${r.worst.team}</div>
        <div class="note">${r.worst.score.toFixed(2)} pts${r.week===18?' &middot; rosters sit starters that week':''}</div>
      </div>
      ${r.luckiest?`<div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Luckiest Win</div>
        <div style="font-weight:800;font-family:var(--font-display)">${r.luckiest.team}</div>
        <div class="note">won with ${r.luckiest.score.toFixed(2)}, lowest score among winners</div>
      </div>`:''}
      ${r.unluckiest?`<div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Unluckiest Loss</div>
        <div style="font-weight:800;font-family:var(--font-display)">${r.unluckiest.team}</div>
        <div class="note">lost with ${r.unluckiest.score.toFixed(2)}, highest score among losers</div>
      </div>`:''}
      ${r.swingUp && r.swingUp.delta>0?`<div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Biggest Standings Boost</div>
        <div style="font-weight:800;font-family:var(--font-display)">${teamNameInYear(r.year,r.swingUp.id)}</div>
        <div class="note">moved from #${r.swingUp.before} to #${r.swingUp.after}</div>
      </div>`:''}
      ${r.swingDown && r.swingDown.delta<0?`<div class="card">
        <div style="color:var(--muted);font-size:13px;margin-bottom:6px">Biggest Standings Drop</div>
        <div style="font-weight:800;font-family:var(--font-display)">${teamNameInYear(r.year,r.swingDown.id)}</div>
        <div class="note">moved from #${r.swingDown.before} to #${r.swingDown.after}</div>
      </div>`:''}
    </div>
  `;
}

// Final standings split into who made the real playoff bracket vs. who didn't.
function computePlayoffPicture(year){
  const qualifiers = PLAYOFF_QUALIFIERS[year] || [];
  const roster = [...SEASONS[year]].sort((a,b)=>a.rank-b.rank);
  return { cutoff: qualifiers.length, teams: roster.map(t=>({...t, made: qualifiers.includes(t.owner)})) };
}

// Who was actually still deciding their playoff fate entering the final regular-
// season week, using the same week-by-week standings already computed elsewhere.
// Compares each team's rank right before the final week to the real cutoff line.
function computeFinalWeekRace(year){
  const qualifiers = PLAYOFF_QUALIFIERS[year] || [];
  const cutoff = qualifiers.length;
  const sw = computeStandingsByWeek(year);
  if(!sw || sw.weekLabels.length < 2) return null;
  const lastIdx = sw.weekLabels.length - 1;
  const rows = sw.ids.map(id=>{
    const preRank = sw.series[id][lastIdx-1];
    const madeIt = qualifiers.includes(id);
    let status;
    if(preRank <= cutoff && madeIt) status = "In all along";
    else if(preRank > cutoff && madeIt) status = "Clinched in the final week";
    else if(preRank <= cutoff && !madeIt) status = "Lost it in the final week";
    else status = "Already eliminated";
    return {id, preRank, madeIt, status};
  });
  return {rows, lastWeek: sw.weekLabels[lastIdx]};
}

function renderPlayoffPictureHtml(year){
  const pic = computePlayoffPicture(year);
  const inTeams = pic.teams.filter(t=>t.made);
  const outTeams = pic.teams.filter(t=>!t.made);
  const row = t => `<div class="matchup-row" style="padding:7px 0"><span class="side">${t.team}</span><span class="note">${t.w}-${t.l} &middot; #${t.rank} finish</span></div>`;
  return `
    <div class="grid cols-2">
      <div class="card">
        <div class="note" style="font-weight:700;margin-bottom:4px;color:var(--green)">IN &mdash; made the playoffs (${inTeams.length})</div>
        ${inTeams.map(row).join("")}
      </div>
      <div class="card">
        <div class="note" style="font-weight:700;margin-bottom:4px;color:var(--red)">OUT (${outTeams.length})</div>
        ${outTeams.map(row).join("")}
      </div>
    </div>
  `;
}

function renderFinalWeekRaceHtml(year){
  const race = computeFinalWeekRace(year);
  if(!race) return `<p class="note">Not enough weekly data for ${year} to compute this.</p>`;
  const statuses = ["In all along","Clinched in the final week","Lost it in the final week","Already eliminated"];
  const colors = {"In all along":"var(--green)","Clinched in the final week":"var(--gold-deep)","Lost it in the final week":"var(--red)","Already eliminated":"var(--muted)"};
  return `
    <p class="note" style="margin-bottom:12px">Entering Week ${race.lastWeek}, based on each team's cumulative rank at that point versus the real playoff cutoff line.</p>
    <div class="grid cols-4">
      ${statuses.map(status=>{
        const teams = race.rows.filter(r=>r.status===status);
        if(!teams.length) return `<div></div>`;
        return `<div class="card">
          <div class="note" style="font-weight:700;margin-bottom:6px;color:${colors[status]}">${status} (${teams.length})</div>
          ${teams.map(t=>`<div style="font-size:13px;padding:2px 0">${currentTeamName(t.id)}</div>`).join("")}
        </div>`;
      }).join("")}
    </div>
  `;
}

function renderBenchManagementHtml(year){
  if(!PLAYER_SCORES[year]) return `<p class="note">No weekly roster data for ${year} to compute this.</p>`;
  const rows = benchPointsLeftByOwner([year]);
  if(!rows.length) return `<p class="note">No weekly roster data for ${year} to compute this.</p>`;
  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th><th class="num-cell">Actual PF</th><th class="num-cell">Optimal PF</th><th class="num-cell">Left on Bench</th><th class="num-cell">Per Week</th></tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.actual.toFixed(1)}</td>
          <td class="num-cell">${r.optimal.toFixed(1)}</td>
          <td class="num-cell ${r.left>0?'luck-neg':''}">${r.left.toFixed(1)}</td>
          <td class="num-cell">${r.leftPerWeek.toFixed(2)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}
// Live win/loss/PF/PA standings for a season that may not have a finished
// SEASONS[year] entry yet -- built straight from MATCHUPS instead, so it
// works for a season in progress.
// Games behind: ((leader W - W) + (L - leader L)) / 2. The leader is the best
// win% in the list passed in (division, league, or whole season).
function gbLeader(list){
  const pct = r => (r.w+r.l) ? r.w/(r.w+r.l) : 0;
  return list.reduce((b,r)=> (pct(r)>pct(b) || (pct(r)===pct(b) && r.w>b.w)) ? r : b, list[0]);
}
function gbText(r, lead){
  if(!lead) return '&mdash;';
  const g = ((lead.w-r.w)+(r.l-lead.l))/2;
  return g<=0 ? '&mdash;' : (Number.isInteger(g) ? String(g) : g.toFixed(1));
}
const GB_TIP = 'Games behind the leader: half the sum of the wins gap and the losses gap.';
const GB_DIV_TIP = 'Games back of the division leader (half the wins gap plus the losses gap). A dash means this team leads its division.';
const GB_WC_TIP = 'Games back of the last wild card spot. +x = games ahead of the first team out. A dash means a division leader (already in).';
// Games back two ways for a set of standings rows ({owner,w,l,pf}): behind the
// division leader, and behind the last wild card spot. Division leaders are
// automatic playoff teams, so they have no wild card number. `spots` is the
// playoff field size (null = unknown, wild card column hidden); `field`
// optionally pins the real qualifiers for a finished season.
function gbSplit(rows, spots, field){
  const pctOf = r => (r.w+r.l) ? r.w/(r.w+r.l) : 0;
  const better = (a,b) => (pctOf(b)-pctOf(a)) || ((b.pf||0)-(a.pf||0));
  const gap = (r, ref) => ((ref.w-r.w)+(r.l-ref.l))/2;
  const fmt = g => Number.isInteger(g) ? String(g) : g.toFixed(1);
  const out = {div:{}, wc:{}, hasWc: !!spots};
  const leaders = {};
  let nDiv = 0;
  Object.keys(CURRENT_DIVISIONS).forEach(name=>{
    const mem = rows.filter(r=>CURRENT_DIVISIONS[name].includes(r.owner)).sort(better);
    if(!mem.length) return;
    nDiv++; leaders[mem[0].owner] = true;
    mem.forEach((r,i)=>{ out.div[r.owner] = i===0 ? '&mdash;' : fmt(Math.max(0, gap(r, mem[0]))); });
  });
  rows.forEach(r=>{ if(!(r.owner in out.div)) out.div[r.owner] = '&mdash;'; });
  if(!spots) { rows.forEach(r=>{ out.wc[r.owner] = '&mdash;'; }); return out; }
  const pool = rows.filter(r=>!leaders[r.owner]).sort(better);
  let inPool, outPool;
  if(field){ inPool = pool.filter(r=>field.includes(r.owner)); outPool = pool.filter(r=>!field.includes(r.owner)); }
  else { const w = Math.max(0, spots - nDiv); inPool = pool.slice(0, w); outPool = pool.slice(w); }
  const holder = inPool[inPool.length-1], firstOut = outPool[0];
  rows.forEach(r=>{
    if(leaders[r.owner] || !holder){ out.wc[r.owner] = '&mdash;'; return; }
    if(inPool.includes(r)){
      const c = firstOut ? ((r.w-firstOut.w)+(firstOut.l-r.l))/2 : null;
      out.wc[r.owner] = c==null ? '&mdash;' : (c>0 ? '+'+fmt(c) : '0');
    } else {
      out.wc[r.owner] = fmt(Math.max(0, gap(r, holder)));
    }
  });
  return out;
}
function gbHeadHtml(g, wcExt){
  return `<th class="num-cell" data-tip="${GB_DIV_TIP}">GB Div</th>` + (g.hasWc ? `<th class="num-cell${wcExt?' ext-col':''}" data-tip="${GB_WC_TIP}">GB WC</th>` : '');
}
function gbCellsHtml(g, owner, wcExt){
  return `<td class="num-cell">${g.div[owner]!=null?g.div[owner]:'&mdash;'}</td>` + (g.hasWc ? `<td class="num-cell${wcExt?' ext-col':''}">${g.wc[owner]!=null?g.wc[owner]:'&mdash;'}</td>` : '');
}
// Playoff field size for a year's table: the real field for finished seasons
// that have one on file, the current bylaw size for the season in progress.
function gbSpotsFor(year){
  if(PLAYOFF_QUALIFIERS[year]) return PLAYOFF_QUALIFIERS[year].length;
  return year===currentSeasonInProgressYear() ? CURRENT_SEASON_PLAYOFF_SPOTS : null;
}
function computeCurrentStandings(year){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const stats = {};
  owners.forEach(id=>{ stats[id] = {w:0,l:0,pf:0,pa:0}; });
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA && stats[oA]){ stats[oA].pf+=sA; stats[oA].pa+=sB; if(sA>sB) stats[oA].w++; else stats[oA].l++; }
      if(oB && stats[oB]){ stats[oB].pf+=sB; stats[oB].pa+=sA; if(sB>sA) stats[oB].w++; else stats[oB].l++; }
    });
  });
  return owners.map(id=>{
    const s = stats[id];
    const games = s.w+s.l;
    return {owner:id, ...s, games, pct: games ? s.w/games : 0};
  }).sort((a,b)=> b.pct-a.pct || b.pf-a.pf)
    .map((r,i)=>({...r, rank:i+1}));
}

// Each division's winner for one season -- best regular-season record
// (same tiebreak as the real standings: pct, then PF) among just that
// division's owners. CURRENT_DIVISIONS is the one division structure on
// file and applies to every season (see divisionSweepBonusByOwner), so
// this works identically on a past or an in-progress year.
function divisionChampions(year){
  const standings = computeCurrentStandings(year);
  const byOwner = {}; standings.forEach(r=>{ byOwner[r.owner]=r; });
  return Object.keys(CURRENT_DIVISIONS).map(divName=>{
    const rows = CURRENT_DIVISIONS[divName].filter(id=>id!=="rm2").map(id=>byOwner[id]).filter(r=>r && r.games>0);
    if(!rows.length) return null;
    const winner = [...rows].sort((a,b)=>b.pct-a.pct || b.pf-a.pf)[0];
    return {year, division:divName, owner:winner.owner, w:winner.w, l:winner.l, pf:winner.pf};
  }).filter(Boolean);
}
// Every division title ever awarded, every season on file, newest first.
function allDivisionChampions(){
  return Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a).flatMap(y=>divisionChampions(y));
}

// Who scored the most total points in a finished regular season -- a
// literal "scoring title," same number as the Commissioner's Cup's Most
// Points For category for that year, just read directly off the real
// standings instead of through the Cup's point-allocation math.
function scoringTitleChampions(){
  const liveYear = currentSeasonInProgressYear();
  return Object.keys(MATCHUPS).map(Number).filter(y=>y!==liveYear).sort((a,b)=>b-a).map(year=>{
    const standings = computeCurrentStandings(year).filter(r=>r.games>0);
    if(!standings.length) return null;
    const leader = [...standings].sort((a,b)=>b.pf-a.pf)[0];
    return {year, owner:leader.owner, detail:`${leader.pf.toFixed(1)} pts`};
  }).filter(Boolean);
}
// Perfect Season: an unbeaten regular season. Finished seasons only.
function perfectSeasonTrophies(){
  const out = [];
  Object.keys(SEASONS).map(Number).forEach(year=>(SEASONS[year]||[]).forEach(t=>{ if(t.owner!=='rm2' && t.w>0 && t.l===0) out.push({year, owner:t.owner, detail:`${t.w}-${t.l}`}); }));
  return out;
}
// Manager of the Year: the highest overall season grade (Franchise Grades for that year). Finished seasons only.
function managerOfYearTrophies(){
  return Object.keys(SEASONS).map(Number).map(year=>{
    let g; try{ g = fgGrades(year); }catch(e){ return null; }
    const top = g && g.order && g.order.filter(r=>r.id!=='rm2')[0]; if(!top) return null;
    return {year, owner:top.id, detail:`${top.letter} (${top.score.toFixed(1)})`};
  }).filter(Boolean);
}
// Every kind of literal trophy a franchise can have on its shelf. A
// "title" always means a FINISHED season -- the one in progress never adds
// a trophy yet, however good the current record looks (same rule the
// Trophy Case and History's Division Champions table both already follow).
function leagueTitleTrophies(){
  return CHAMPIONS.map(c=>({year:c.year, owner:c.owner, detail:null}));
}
function cupTitleTrophies(){
  const liveYear = currentSeasonInProgressYear();
  return commissionersCupYears().filter(y=>y!==liveYear).map(year=>{
    const winner = commissionersCupStandings(year).standings[0];
    return winner ? {year, owner:winner.owner, detail:`${winner.points.toFixed(1)} pts`} : null;
  }).filter(Boolean);
}
function divisionTitleTrophies(){
  const liveYear = currentSeasonInProgressYear();
  return allDivisionChampions().filter(r=>r.year!==liveYear).map(r=>({year:r.year, owner:r.owner, detail:`${r.division} Division`}));
}
// Season loser per Bylaws Article VI (same rule as Home's Wall of Shame). Only
// finished seasons have a SEASONS entry, so the one in progress never adds one.
function lastPlaceTrophies(){
  return Object.keys(SEASONS).map(Number).map(year=>{
    const last = seasonLoser(year);
    return last ? {year, owner:last.owner, detail:`${last.w}-${last.l}`} : null;
  }).filter(Boolean);
}
// Runner-up: lost the championship game (second spot of the playoff podium).
// Finished seasons only, same as the other title trophies.
function runnerUpTrophies(){
  return Object.keys(SEASONS).map(Number).map(year=>{
    const r = playoffPodium(year)[1];
    return r ? {year, owner:r.owner, detail:'Lost the title game'} : null;
  }).filter(Boolean);
}
// Best / Worst Trade Ever: the single best and single worst side of any trade
// on record by Net Value (PAR received minus PAR given up). Trades from the
// season still in progress can't hold either trophy yet.
function tradeExtremeTrophy(best){
  const live = currentSeasonInProgressYear();
  const rows = tradeSideRows().filter(r=>r.t.year!==live && r.owner!=='rm2');
  if(!rows.length) return [];
  const r = rows.sort((a,b)=>best ? b.net-a.net : a.net-b.net)[0];
  return [{year:r.t.year, owner:r.owner, detail:`${r.net>0?'+':'\u2212'}${Math.abs(r.net).toFixed(1)} PAR net, ${r.t.date||r.t.year}`}];
}
function bestTradeTrophies(){ return tradeExtremeTrophy(true); }
function worstTradeTrophies(){ return tradeExtremeTrophy(false); }
const TROPHY_TYPES = [
  {key:'league', label:'League Champion', getAll:leagueTitleTrophies, color:'#C79A3C', shape:'chalice'},
  {key:'cup', label:"Commissioner's Cup", getAll:cupTitleTrophies, color:'#8A5FC2', shape:'cup'},
  {key:'division', label:'Division Champion', getAll:divisionTitleTrophies, color:'#4F86B8', shape:'shield'},
  {key:'scoring', label:'Scoring Champion', getAll:scoringTitleChampions, color:'#C24B4B', shape:'star'},
  {key:'runner', label:'Runner-Up', getAll:runnerUpTrophies, color:'#9AA3AD', shape:'chalice'},
  {key:'worst', label:'Last Place', getAll:lastPlaceTrophies, color:'#D2A867', shape:'spoon'},
  {key:'besttrade', label:'Best Trade Ever', getAll:bestTradeTrophies, color:'#2E9E6B', shape:'gem'},
  {key:'worsttrade', label:'Worst Trade Ever', getAll:worstTradeTrophies, color:'#8C3B2E', shape:'crackedgem'},
  {key:'perfect', label:'Perfect Season', getAll:perfectSeasonTrophies, color:'#D9B44A', shape:'crown'},
  {key:'moty', label:'Manager of the Year', getAll:managerOfYearTrophies, color:'#7A5A3A', shape:'plaque'}
];
// Lighten (positive amt) or darken (negative amt) a #rrggbb hex color by amt
// per channel (0-255), for building a metallic highlight/shadow gradient out
// of each trophy type's single base color.
function shadeHexColor(hex, amt){
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if(!m) return hex;
  const clamp = v=>Math.max(0,Math.min(255,v));
  const [r,g,b] = [1,2,3].map(i=>clamp(parseInt(m[i],16)+amt));
  return `#${[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('')}`;
}
// Points of a 10-vertex alternating star polygon, for a literal 5-point star.
function starPoints(cx, cy, rOuter, rInner){
  const pts = [];
  for(let i=0;i<10;i++){
    const r = i%2===0 ? rOuter : rInner;
    const a = (-90 + i*36) * Math.PI/180;
    pts.push(`${(cx+r*Math.cos(a)).toFixed(1)},${(cy+r*Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
// A distinct, metallic-shaded literal trophy per type -- a two-handled gold
// chalice (league), a smaller handled cup (Commissioner's Cup), an engraved
// shield plaque (division), and a star trophy on a pedestal (scoring) -- each
// with its own gradient (light face, deep base/rim) and a soft highlight
// streak so it reads as cast metal sitting on a shelf, not a flat icon.
// `uid` makes each instance's gradient ids unique so repeated trophies on one
// page don't collide.
function trophyShapeSvg(shape, color, uid){
  const g = `tg${uid}`;
  const light = shadeHexColor(color, 70), deep = shadeHexColor(color, -70);
  const grad = `<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="55%" stop-color="${color}"/>
      <stop offset="100%" stop-color="${deep}"/>
    </linearGradient>`;
  const shine = `stroke="rgba(255,255,255,.6)" stroke-width="2" stroke-linecap="round" fill="none"`;
  if(shape==='chalice'){
    return `<svg width="42" height="54" viewBox="0 0 50 64" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <path d="M9,8 C9,8 7,30 25,35 C43,30 41,8 41,8 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1.2"/>
      <ellipse cx="25" cy="8" rx="16" ry="4" fill="${light}" stroke="${deep}" stroke-width="1"/>
      <path d="M9,15 C-2,15 -2,27 9,27" fill="none" stroke="url(#${g})" stroke-width="3"/>
      <path d="M41,15 C52,15 52,27 41,27" fill="none" stroke="url(#${g})" stroke-width="3"/>
      <path d="M14,11 C13,19 15,27 20,31" ${shine}/>
      <rect x="22" y="35" width="6" height="13" fill="url(#${g})"/>
      <ellipse cx="25" cy="40" rx="6" ry="2.6" fill="${light}"/>
      <path d="M11,49 L39,49 L34,57 L16,57 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1"/>
      <rect x="7" y="57" width="36" height="6" rx="1.5" fill="url(#${g})" stroke="${deep}" stroke-width="1"/>
    </svg>`;
  }
  if(shape==='cup'){
    return `<svg width="34" height="44" viewBox="0 0 40 50" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <path d="M8,6 C8,6 7,22 20,25 C33,22 32,6 32,6 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1.1"/>
      <ellipse cx="20" cy="6" rx="12" ry="3.2" fill="${light}" stroke="${deep}" stroke-width="0.8"/>
      <path d="M8,10 C0,10 0,19 8,19" fill="none" stroke="url(#${g})" stroke-width="2.4"/>
      <path d="M32,10 C40,10 40,19 32,19" fill="none" stroke="url(#${g})" stroke-width="2.4"/>
      <path d="M12,9 C11,14 13,19 16,22" ${shine}/>
      <rect x="17" y="25" width="6" height="10" fill="url(#${g})"/>
      <path d="M9,36 L31,36 L27,42 L13,42 Z" fill="url(#${g})" stroke="${deep}" stroke-width="0.8"/>
      <rect x="6" y="42" width="28" height="5" rx="1.2" fill="url(#${g})" stroke="${deep}" stroke-width="0.8"/>
    </svg>`;
  }
  if(shape==='gem' || shape==='crackedgem'){
    // Best Trade: a faceted gem on a pedestal. Worst Trade: the same gem, cracked in two.
    const crack = shape==='crackedgem' ? `<path d="M17,3 L14,12 L19,17 L15,26" fill="none" stroke="#1d0d09" stroke-width="1.6" stroke-linejoin="round"/>` : '';
    return `<svg width="32" height="46" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <polygon points="8,3 26,3 32,12 17,29 2,12" fill="url(#${g})" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>
      <polygon points="8,3 17,12 26,3" fill="${light}" opacity="0.55"/>
      <polygon points="2,12 17,12 17,29" fill="${deep}" opacity="0.22"/>
      <path d="M2,12 L32,12" stroke="${light}" stroke-width="0.8" opacity="0.7"/>
      ${crack}
      <rect x="14" y="29" width="6" height="6" fill="url(#${g})"/>
      <path d="M8,36 L26,36 L22,41 L12,41 Z" fill="url(#${g})" stroke="${deep}" stroke-width="0.9"/>
      <rect x="5" y="41" width="24" height="4" rx="1.2" fill="url(#${g})" stroke="${deep}" stroke-width="0.9"/>
    </svg>`;
  }
  if(shape==='spoon'){
    // The wooden spoon: a long-handled spoon for finishing last.
    return `<svg width="30" height="54" viewBox="0 0 26 50" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <ellipse cx="13" cy="12" rx="9" ry="11" fill="url(#${g})" stroke="${deep}" stroke-width="1.2"/>
      <ellipse cx="11" cy="9" rx="3" ry="5" fill="${light}" opacity="0.55"/>
      <path d="M10.5,22 L15.5,22 L14.6,47 Q13,49.5 11.4,47 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1"/>
    </svg>`;
  }
  if(shape==='shield'){
    return `<svg width="32" height="40" viewBox="0 0 34 42" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <path d="M17,1 L31,6 V19 C31,30 24,36 17,40 C10,36 3,30 3,19 V6 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1.4"/>
      <path d="M17,5 L27,8.5 V19 C27,27.5 22,32.5 17,35.5 C12,32.5 7,27.5 7,19 V8.5 Z" fill="none" stroke="${light}" stroke-width="1" opacity="0.55"/>
      <path d="M10,17 L17,23 L24,17" fill="none" stroke="${light}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
      <polygon points="${starPoints(17,13,4.2,1.8)}" fill="${light}" opacity="0.85"/>
    </svg>`;
  }
  if(shape==='crown'){
    // Perfect Season: a jeweled crown on a pedestal.
    return `<svg width="38" height="44" viewBox="0 0 40 46" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <path d="M4,28 L2,8 L12,17 L20,4 L28,17 L38,8 L36,28 Z" fill="url(#${g})" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>
      <rect x="4" y="28" width="32" height="6" rx="1.5" fill="url(#${g})" stroke="${deep}" stroke-width="1"/>
      <circle cx="2" cy="8" r="2.2" fill="${light}"/><circle cx="20" cy="4" r="2.4" fill="${light}"/><circle cx="38" cy="8" r="2.2" fill="${light}"/>
      <path d="M8,26 L7,15" ${shine}/>
      <rect x="18" y="34" width="4" height="5" fill="url(#${g})"/>
      <rect x="9" y="39" width="22" height="5" rx="1.2" fill="url(#${g})" stroke="${deep}" stroke-width="0.9"/>
    </svg>`;
  }
  if(shape==='plaque'){
    // Manager of the Year: a walnut plaque with a brass plate and a coach's whistle.
    const brass = '#C9A24D', brassD = shadeHexColor(brass, -60), brassL = shadeHexColor(brass, 60);
    return `<svg width="40" height="44" viewBox="0 0 40 46" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}</defs>
      <rect x="3" y="3" width="34" height="40" rx="3" fill="url(#${g})" stroke="${deep}" stroke-width="1.3"/>
      <rect x="6.5" y="6.5" width="27" height="33" rx="1.5" fill="none" stroke="${light}" stroke-width="0.8" opacity="0.7"/>
      <rect x="9" y="27" width="22" height="9" rx="1" fill="${brass}" stroke="${brassD}" stroke-width="0.8"/>
      <path d="M12,30 H28 M12,33 H25" stroke="${brassD}" stroke-width="1" stroke-linecap="round"/>
      <circle cx="17" cy="16.5" r="5.2" fill="${brass}" stroke="${brassD}" stroke-width="1"/>
      <rect x="20.5" y="12.8" width="10" height="6.2" rx="1.6" fill="${brass}" stroke="${brassD}" stroke-width="1"/>
      <circle cx="17" cy="16.5" r="1.7" fill="${deep}"/>
      <path d="M13.5,12.5 C14.5,11 16,10.6 17.5,10.8" fill="none" stroke="${brassL}" stroke-width="0.9" stroke-linecap="round"/>
    </svg>`;
  }
  if(shape==='laurel'){
    // Fantasy MVP: an emerald laurel wreath around a gold medallion with a star, tied with a ribbon, on a marble-and-gold plinth.
    const gold = '#E0B13C', goldL = shadeHexColor(gold, 70), goldD = shadeHexColor(gold, -70), gg = `tgold${uid}`;
    const leaf = (x,y,rot,fill)=>`<path d="M0,-5.2 C2.6,-2.6 2.6,2.6 0,5.2 C-2.6,2.6 -2.6,-2.6 0,-5.2 Z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)}) scale(0.78 0.95)" fill="${fill}" stroke="${deep}" stroke-width="0.55"/>`;
    let leaves = '';
    for(let i=0;i<7;i++){
      const t = (96+i*23)*Math.PI/180, R = 15.2, x = 20+R*Math.cos(t), y = 20.5+R*Math.sin(t), rot = (96+i*23)+90;
      const xi = 20+11.6*Math.cos(t+0.1), yi = 20.5+11.6*Math.sin(t+0.1);
      leaves += leaf(x, y, rot-24, `url(#${g})`) + leaf(40-x, y, 360-(rot-24), `url(#${g})`);
      if(i<6) leaves += leaf(xi, yi, rot+30, light) + leaf(40-xi, yi, 360-(rot+30), light);
    }
    return `<svg width="40" height="46" viewBox="0 0 40 46" xmlns="http://www.w3.org/2000/svg">
      <defs>${grad}<linearGradient id="${gg}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${goldL}"/><stop offset="55%" stop-color="${gold}"/><stop offset="100%" stop-color="${goldD}"/></linearGradient></defs>
      ${leaves}
      <circle cx="20" cy="20.5" r="8.6" fill="url(#${gg})" stroke="${goldD}" stroke-width="1"/>
      <circle cx="20" cy="20.5" r="6.3" fill="none" stroke="${goldL}" stroke-width="0.7" opacity="0.9"/>
      <polygon points="${starPoints(20,20,4.6,1.9)}" fill="${deep}" opacity="0.9"/>
      <path d="M14,34 C16,37 18,37.5 20,36 C22,37.5 24,37 26,34 L24.6,39 L20,37.6 L15.4,39 Z" fill="url(#${gg})" stroke="${goldD}" stroke-width="0.6"/>
      <rect x="8" y="39.5" width="24" height="3.4" rx="1" fill="#ECE6DA" stroke="#B9AF9B" stroke-width="0.7"/>
      <rect x="5.5" y="42.9" width="29" height="3.1" rx="1" fill="url(#${gg})" stroke="${goldD}" stroke-width="0.7"/>
    </svg>`;
  }
  return `<svg width="32" height="42" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg">
    <defs>${grad}</defs>
    <polygon points="${starPoints(17,13,12,5)}" fill="url(#${g})" stroke="${deep}" stroke-width="1.2"/>
    <polygon points="${starPoints(14.5,10.5,4,1.6)}" fill="${light}" opacity="0.7"/>
    <rect x="14" y="24" width="6" height="9" fill="url(#${g})"/>
    <path d="M8,34 L26,34 L22,40 L12,40 Z" fill="url(#${g})" stroke="${deep}" stroke-width="0.9"/>
    <rect x="5" y="40" width="24" height="5" rx="1.2" fill="url(#${g})" stroke="${deep}" stroke-width="0.9"/>
  </svg>`;
}
// One owner's full case -- every trophy they've ever won, displayed in a
// wood-and-glass display cabinet: a walnut frame, a brass nameplate, and a
// single glass shelf holding every trophy at a common baseline regardless of
// type (three division titles is three shields, not a number next to one
// icon). Newest first; ties broken by type so same-year trophies group.
// One trophy per award type. An award won more than once stands as a single trophy marked "2x" with every year listed.
const TROPHY_ORDER = ['perfect','league','title','mvp','pmvp','moty','cup','scoring','opoyQB','opoyRB','opoyWR','opoyTE','roty','all1','division','runner','all2','comeback','breakout','kicker','dst','heist','waiver','all3','besttrade','worsttrade','worst'];
function trophyGroups(all){
  const by = {}; all.forEach(r=>{ (by[r.type.key] = by[r.type.key] || {type:r.type, rows:[]}).rows.push(r); });
  const rk = k=>{ const i = TROPHY_ORDER.indexOf(k); return i<0 ? 99 : i; };
  return Object.values(by).map(g=>({...g, rows:g.rows.slice().sort((a,b)=>b.year-a.year)})).sort((a,b)=>rk(a.type.key)-rk(b.type.key) || b.rows.length-a.rows.length || b.rows[0].year-a.rows[0].year);
}
function trophyItemsHtml(all, uid){
  const groups = trophyGroups(all);
  return groups.map((g,i)=>{ const n = g.rows.length, tip = g.type.label+' · '+g.rows.map(r=>r.year+(r.detail?' ('+r.detail+')':'')).join(', ');
    return `<div class="trophy-item" title="${tip.replace(/"/g,'&quot;')}"><div class="trophy-icon-box">${trophyShapeSvg(g.type.shape, g.type.color, uid+'-'+i)}</div>
      <div class="trophy-plaque" style="border-top:2px solid ${g.type.color}"><div class="trophy-year" style="color:#FFF1C9">${n>1?n+'x':g.rows[0].year}</div><div class="trophy-type">${g.type.label}</div>${n>1?`<div class="trophy-years">${g.rows.map(r=>r.year).join(' &middot; ')}</div>`:''}</div></div>`; }).join('');
}
const TROPHY_RULES = {league:'Won the league championship game.', cup:"Won the Commissioner's Cup.", division:'Finished first in the division.', scoring:'Scored the most points in the regular season.', runner:'Lost the championship game.', worst:'Finished last in the regular season.', besttrade:'Made the best trade on record, by net PAR received.', worsttrade:'Made the worst trade on record, by net PAR given up.', perfect:'Won every game of the regular season.', moty:'Highest season grade in the league (Franchise Grades).'};
function trophyLegendHtml(all){
  if(!all.length) return '';
  return `<div class="trophy-legend">${trophyGroups(all).map(g=>`<div class="tl-row"><span class="tl-dot" style="background:${g.type.color}"></span><div><b>${g.type.label}</b> <span class="note">${TROPHY_RULES[g.type.key]||''}</span><div class="note" style="font-size:12px">${g.rows.map(r=>`${r.year}${r.detail?' ('+r.detail+')':''}`).join(' &middot; ')}</div></div></div>`).join('')}</div>`;
}
function renderTrophyCaseHtml(id){
  const all = TROPHY_TYPES.flatMap(t=>t.getAll().filter(r=>r.owner===id).map(r=>({...r, type:t})))
    .sort((a,b)=>b.year-a.year || a.type.key.localeCompare(b.type.key));
  const empty = !all.length;
  const teamName = currentTeamName(id);
  return `
    <div id="jump-th-trophies" class="section-title" style="margin-top:28px;">${iconSvg('power')}Trophy Case</div>
    <div class="trophy-cabinet">
      <div class="trophy-nameplate">${teamName} &middot; Trophy Case</div>
      <div class="trophy-shelf">
        ${empty ? `
          <div class="trophy-empty">Empty -- no hardware yet</div>
        ` : `
          <div class="trophy-row">
            ${trophyItemsHtml(all, id)}
          </div>
        `}
        <div class="trophy-shelf-floor"></div>
      </div>
    </div>
    ${trophyLegendHtml(all)}
  `;
}

// All-Play Record: each team's record if they'd played every other team,
// every week, instead of just their actual schedule -- every weekly score
// compared against every OTHER team's score that same week, not just the
// one they were paired against. A truer read on who's actually playing well
// than the real (schedule-dependent) record, especially early in a season.
// Median record: every regular-season week a team plays two games, its real matchup and one against that week's league
// median score (the average of the 6th and 7th highest of 12). Same weeks as the all-play record above.
function computeMedianRecord(year){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const stats = {}; owners.forEach(id=>{ stats[id] = {w:0,l:0,t:0}; });
  const tally = (id, my, th)=>{ const r = stats[id]; if(!r) return; if(my>th) r.w++; else if(my<th) r.l++; else r.t++; };
  weeks.forEach(week=>{
    const sc = []; week.g.forEach(g=>{ sc.push(g[1], g[3]); });
    const s = sc.filter(v=>typeof v==='number').sort((a,b)=>a-b); if(s.length<2) return;
    const n = s.length, med = n%2 ? s[(n-1)/2] : (s[n/2-1]+s[n/2])/2;
    week.g.forEach(([tA,sA,tB,sB])=>{
      if(typeof sA!=='number'||typeof sB!=='number') return;
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA){ tally(oA,sA,sB); tally(oA,sA,med); }
      if(oB){ tally(oB,sB,sA); tally(oB,sB,med); }
    });
  });
  return owners.map(id=>({owner:id, w:stats[id].w, l:stats[id].l, t:stats[id].t}));
}
function computeAllPlayRecord(year){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const stats = {};
  owners.forEach(id=>{ stats[id] = {w:0,l:0,t:0}; });
  weeks.forEach(week=>{
    const scores = [];
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA) scores.push({owner:oA, score:sA});
      if(oB) scores.push({owner:oB, score:sB});
    });
    scores.forEach(me=>{
      if(!stats[me.owner]) return;
      scores.forEach(other=>{
        if(other===me) return;
        if(me.score>other.score) stats[me.owner].w++;
        else if(me.score<other.score) stats[me.owner].l++;
        else stats[me.owner].t++;
      });
    });
  });
  return owners.map(id=>{
    const s = stats[id];
    const games = s.w+s.l+s.t;
    return {owner:id, ...s, games, pct: games ? (s.w+0.5*s.t)/games : 0};
  }).sort((a,b)=>b.pct-a.pct);
}

// Bayesian-blended SOS: each opponent's "true strength" is estimated on TWO
// signals -- win% and points-for-per-game (PF/g, normalized to that season's
// own league-average PF/g so 2024 and 2025's different scoring levels don't
// throw things off) -- each blended between this season and last season the
// same shrinkage way: weight = gamesPlayed/(gamesPlayed+priorGamesWeight), so
// it takes about `priorGamesWeight` games of real current-season evidence to
// outweigh last season's full record. Early in a season this leans almost
// entirely on last year's finish; as more games pile up it shifts toward
// what's actually happening now. Each signal is turned into its own index
// (100=league average) by averaging blended opponent strength across the
// FULL schedule (played+upcoming), then the two indices are averaged into
// one combined SOS Index. Degrades gracefully (falls back to whichever
// signal/season is actually available) rather than failing outright.
function computeBayesianSOS(year, priorGamesWeight=6){
  const prevYear = year-1;
  const owners = ownersForYears([year]);

  const priorPct = {}, priorPFPG = {};
  let priorPFSum=0, priorGamesSum=0;
  if(SEASONS[prevYear]){
    SEASONS[prevYear].filter(t=>t.owner!=="rm2" || owners.includes("rm2")).forEach(t=>{
      priorPct[t.owner] = t.pct;
      const g = t.w+t.l;
      if(g && t.pf!=null){ priorPFPG[t.owner] = t.pf/g; priorPFSum += t.pf; priorGamesSum += g; }
    });
  }
  const priorLeaguePFPG = priorGamesSum ? priorPFSum/priorGamesSum : null;

  const current = computeCurrentStandings(year);
  const currentById = {};
  current.forEach(r=>{ currentById[r.owner] = r; });
  let curPFSum=0, curGamesSum=0;
  current.forEach(r=>{ if(r.games){ curPFSum += r.pf; curGamesSum += r.games; } });
  const currentLeaguePFPG = curGamesSum ? curPFSum/curGamesSum : null;

  const blendedWinPct = {}, blendedPFRatio = {}, weightUsed = {};
  owners.forEach(owner=>{
    const cur = currentById[owner];
    const gamesPlayed = cur ? cur.games : 0;
    const curPct = (cur && gamesPlayed) ? cur.pct : null;
    const priorPctVal = priorPct[owner];
    let w;
    if(curPct!=null && priorPctVal!=null) w = gamesPlayed/(gamesPlayed+priorGamesWeight);
    else if(curPct!=null) w = 1;
    else if(priorPctVal!=null) w = 0;
    else w = null;
    weightUsed[owner] = w;

    if(curPct!=null && priorPctVal!=null) blendedWinPct[owner] = w*curPct + (1-w)*priorPctVal;
    else if(curPct!=null) blendedWinPct[owner] = curPct;
    else if(priorPctVal!=null) blendedWinPct[owner] = priorPctVal;
    else blendedWinPct[owner] = .5;

    const curPFPG = (cur && gamesPlayed) ? cur.pf/gamesPlayed : null;
    const curRatio = (curPFPG!=null && currentLeaguePFPG) ? curPFPG/currentLeaguePFPG : null;
    const priorRatio = (priorPFPG[owner]!=null && priorLeaguePFPG) ? priorPFPG[owner]/priorLeaguePFPG : null;
    if(curRatio!=null && priorRatio!=null) blendedPFRatio[owner] = (w!=null?w:1)*curRatio + (1-(w!=null?w:1))*priorRatio;
    else if(curRatio!=null) blendedPFRatio[owner] = curRatio;
    else if(priorRatio!=null) blendedPFRatio[owner] = priorRatio;
    else blendedPFRatio[owner] = 1;
  });

  const fullWeeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const totalGames = fullWeeks.length;
  let leagueWinSum=0, leaguePFSum=0, leagueCount=0;
  const rows = owners.map(owner=>{
    let winSum=0, pfSum=0, count=0;
    fullWeeks.forEach(wk=>{
      wk.g.forEach(([tA,tB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        let opp = null;
        if(oA===owner) opp = oB; else if(oB===owner) opp = oA;
        if(!opp) return;
        winSum += blendedWinPct[opp]!=null ? blendedWinPct[opp] : .5;
        pfSum += blendedPFRatio[opp]!=null ? blendedPFRatio[opp] : 1;
        count++;
      });
    });
    leagueWinSum += winSum; leaguePFSum += pfSum; leagueCount += count;
    return {owner, totalGames, winSum, pfSum, count};
  });

  const leagueAvgWin = leagueCount ? leagueWinSum/leagueCount : .5;
  const leagueAvgPF = leagueCount ? leaguePFSum/leagueCount : 1;

  return rows.map(r=>{
    const winIndex = r.count ? (r.winSum/r.count)/leagueAvgWin*100 : null;
    const pfIndex = r.count ? (r.pfSum/r.count)/leagueAvgPF*100 : null;
    let sosIndex = null;
    if(winIndex!=null && pfIndex!=null) sosIndex = (winIndex+pfIndex)/2;
    else if(winIndex!=null) sosIndex = winIndex;
    else if(pfIndex!=null) sosIndex = pfIndex;
    return {
      owner: r.owner, totalGames: r.totalGames,
      winIndex, pfIndex, sosIndex,
      gamesPlayedSoFar: currentById[r.owner] ? currentById[r.owner].games : 0,
      currentWeight: weightUsed[r.owner]
    };
  }).sort((a,b)=>(b.sosIndex||0)-(a.sosIndex||0));
}

// The live "Current Season" tab -- everything derivable from a season still
// in progress (no SEASONS[year]/PLAYOFF_QUALIFIERS[year] required): standings
// built off MATCHUPS, SOS, week-by-week results, bench management, and
// league leaders by position. Deliberately doesn't attempt a playoff picture
// or bracket -- those need the real, final playoff cutoff, which isn't known
// mid-season.
// Current roster snapshot for every team in a given year, taken from the most
// recent week with data. Starters are grouped in a fixed lineup order
// (QB, RB, WR, TE, D/ST, K), sorted by points within their group; bench is
// sorted by points too. Falls back to matching the team name against the
// most recent year that HAS a SEASONS entry to resolve an owner id, since a
// brand-new season's SEASONS entry may not exist yet -- team names are
// stable year to year, so this is safe as long as nobody's renamed.
function currentRosterByOwner(year){
  const weeks = PLAYER_SCORES[year];
  if(!weeks) return [];
  const weekNums = Object.keys(weeks).map(Number).sort((a,b)=>b-a);
  const latestWeek = weekNums[0];
  const teams = weeks[latestWeek];
  const posOrder = ["QB","RB","WR","TE","D/ST","K"];
  return Object.keys(teams).map(teamName=>{
    const owner = ownerForTeam(year, teamName);
    const roster = teams[teamName];
    const starters = [...roster.filter(p=>!p.bench)].sort((a,b)=>posOrder.indexOf(a.pos)-posOrder.indexOf(b.pos) || b.pts-a.pts);
    const bench = [...roster.filter(p=>p.bench)].sort((a,b)=>b.pts-a.pts);
    return {owner, teamName, displayName: owner?currentTeamName(owner):teamName, week:latestWeek, starters, bench};
  }).sort((a,b)=>a.displayName.localeCompare(b.displayName));
}

function renderRostersHtml(year){
  const rosters = currentRosterByOwner(year);
  if(!rosters.length) return `<p class="note">No roster data for ${year}.</p>`;
  return `
    <p class="note" style="margin-bottom:14px">Snapshot as of Week ${rosters[0].week}, ${year}. Click a team to expand its lineup.</p>
    <div class="grid cols-3">
      ${rosters.map(r=>`<div class="card" style="padding:0;overflow:hidden">
        <div class="draft-board-head" style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;" onclick="const b=this.nextElementSibling; const open=b.style.display==='block'; b.style.display=open?'none':'block'; const a=this.querySelector('.draft-board-arrow'); a.style.transform=open?'rotate(0deg)':'rotate(180deg)';">
          <span class="team-name">${r.displayName}</span>
          <span class="draft-board-arrow" style="transition:transform .15s">&#9662;</span>
        </div>
        <div style="display:none;padding:0 14px 14px">
          <div class="note" style="font-weight:700;margin-bottom:2px">Starters</div>
          ${r.starters.map(p=>`<div style="display:flex;justify-content:space-between;font-size:13px;padding:1px 0;"><span>${p.name} <span class="note">(${p.pos})</span></span><span>${p.pts}</span></div>`).join("")}
          <div class="note" style="font-weight:700;margin:8px 0 2px">Bench</div>
          ${r.bench.map(p=>`<div style="display:flex;justify-content:space-between;font-size:13px;padding:1px 0;color:var(--muted)"><span>${p.name} <span class="note">(${p.pos})</span></span><span>${p.pts}</span></div>`).join("")}
        </div>
      </div>`).join("")}
    </div>
  `;
}

// Elo-style power rating: a persistent rating per franchise (base 100) that
// carries across seasons rather than resetting, updated game by game with a
// standard logistic Elo formula plus a margin-of-victory multiplier (a
// blowout moves the rating more than a one-point nail-biter) -- the same
// shape of adjustment 538 used for its NFL Elo. At each season boundary,
// every team's rating is pulled back 1/3 of the way toward the 100
// baseline before that season's games are played, since a dynasty roster
// still turns over some each year (rookie picks, trades) and a team
// shouldn't be stuck with a three-year-old rating forever. Regular season
// games only, matching the rest of the site's "current form" tools -- a
// playoff win doesn't inflate a rating that's meant to describe a roster's
// underlying strength. throughYear/throughWeek lets a caller freeze the
// rating as of a specific point in the season (so week-over-week movement,
// or the full week-by-week bump chart, can be computed by calling this
// repeatedly with an advancing cutoff).
//
// The rating is rebased from the traditional chess/538 scale (base 1500,
// K=32, a /400 logistic divisor) down to a base of 100, by shrinking
// everything -- the divisor, the per-game K, and the margin-of-victory
// dampening constant -- by the same factor the base shrank by. That keeps
// the rating's actual behavior (how much a game moves it, how much a given
// rating gap favors the favorite) identical to the 1500-scale version; only
// the number on screen is smaller.
const ELO_BASE = 100;
const ELO_SCALE = ELO_BASE / 1500;
const ELO_DIVISOR = 400 * ELO_SCALE;
const ELO_K = 32 * ELO_SCALE;
const ELO_MOV_CONST = 0.001 / ELO_SCALE;
const ELO_SEASON_REGRESSION = 1/3;
function computeEloRatingsThrough(throughYear, throughWeek){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const ratings = {}; owners.forEach(id=>{ ratings[id] = ELO_BASE; });
  const years = Object.keys(MATCHUPS).map(Number).filter(y=>y<=throughYear).sort((a,b)=>a-b);
  years.forEach((year,yi)=>{
    if(yi>0) owners.forEach(id=>{ ratings[id] = ELO_BASE + (ratings[id]-ELO_BASE)*(1-ELO_SEASON_REGRESSION); });
    const cutoff = (year===throughYear && throughWeek!=null) ? throughWeek : Infinity;
    const weeks = MATCHUPS[year].filter(w=>!w.playoff && w.w<=cutoff).sort((a,b)=>a.w-b.w);
    weeks.forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!oA || !oB || ratings[oA]==null || ratings[oB]==null) return;
        const rA = ratings[oA], rB = ratings[oB];
        const expA = 1/(1+Math.pow(10,(rB-rA)/ELO_DIVISOR));
        const actualA = sA>sB ? 1 : (sA<sB ? 0 : 0.5);
        const margin = Math.abs(sA-sB);
        let movMult = 1;
        if(margin>0){
          const winnerElo = sA>sB ? rA : rB, loserElo = sA>sB ? rB : rA;
          movMult = Math.log(margin+1) * (2.2/((winnerElo-loserElo)*ELO_MOV_CONST+2.2));
        }
        const delta = ELO_K * movMult * (actualA - expA);
        ratings[oA] = rA + delta;
        ratings[oB] = rB - delta;
      });
    });
  });
  return ratings;
}

// "Power Rank SOS" -- a schedule-difficulty index built specifically for the
// Power Rankings table, distinct from the Standings page's SOS (opponent
// scoring pace only). This one indexes each opponent faced on two factors -- their
// regular-season win% and their average points scored -- each against the
// league average (100 = average), and averages the two into one
// per-opponent score, then averages across every opponent-game. A team
// whose opponents have been winning a lot AND scoring a lot comes out
// above 100; a soft schedule comes out below it.
function computePowerRankSOS(year, throughWeek){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && (throughWeek==null || w.w<=throughWeek)).sort((a,b)=>a.w-b.w);
  if(!weeks.length) return {};
  const ownStats = {}; owners.forEach(id=>{ ownStats[id] = {w:0,l:0,pf:0,games:0}; });
  const faced = {}; owners.forEach(id=>{ faced[id] = []; });
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA && ownStats[oA]){ ownStats[oA].games++; ownStats[oA].pf+=sA; if(sA>sB) ownStats[oA].w++; else ownStats[oA].l++; }
      if(oB && ownStats[oB]){ ownStats[oB].games++; ownStats[oB].pf+=sB; if(sB>sA) ownStats[oB].w++; else ownStats[oB].l++; }
      if(oA && oB && faced[oA] && faced[oB]){ faced[oA].push(oB); faced[oB].push(oA); }
    });
  });
  const played = owners.filter(id=>ownStats[id].games>0);
  const leagueWinPct = played.length ? played.reduce((a,id)=>a+ownStats[id].w/ownStats[id].games,0)/played.length : 0.5;
  const leaguePFg = played.length ? played.reduce((a,id)=>a+ownStats[id].pf/ownStats[id].games,0)/played.length : 0;
  const out = {};
  owners.forEach(id=>{
    const opps = faced[id];
    if(!opps || !opps.length){ out[id] = null; return; }
    const sum = opps.reduce((acc,oppId)=>{
      const os = ownStats[oppId];
      const oppWinPct = os.games ? os.w/os.games : 0;
      const oppPFg = os.games ? os.pf/os.games : 0;
      const winIdx = leagueWinPct ? (oppWinPct/leagueWinPct)*100 : 100;
      const pfIdx = leaguePFg ? (oppPFg/leaguePFg)*100 : 100;
      return acc + (winIdx+pfIdx)/2;
    }, 0);
    out[id] = sum/opps.length;
  });
  return out;
}

// Power Rankings table: each team's Elo rating as of a given point in the
// season, alongside their record, last-3-games scoring average, and Power
// Rank SOS through that same point. throughWeek optionally limits all of
// that to weeks at or before that number, so movement vs. last week can be
// computed by calling this twice.
function computePowerRankings(year, throughWeek){
  const owners = ownersForYears([year]);
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && (throughWeek==null || w.w<=throughWeek)).sort((a,b)=>a.w-b.w);
  if(!weeks.length) return [];
  const stats = {};
  owners.forEach(id=>{ stats[id] = {w:0,l:0,pf:0,games:0,recent:[]}; });
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA && stats[oA]){ stats[oA].pf+=sA; stats[oA].games++; if(sA>sB) stats[oA].w++; else stats[oA].l++; stats[oA].recent.push(sA); }
      if(oB && stats[oB]){ stats[oB].pf+=sB; stats[oB].games++; if(sB>sA) stats[oB].w++; else stats[oB].l++; stats[oB].recent.push(sB); }
    });
  });
  const eloThroughWeek = throughWeek!=null ? throughWeek : Math.max(...weeks.map(w=>w.w));
  const elo = computeEloRatingsThrough(year, eloThroughWeek);
  const sos = computePowerRankSOS(year, throughWeek);
  return owners.filter(id=>stats[id].games>0).map(id=>{
    const s = stats[id];
    const recentSlice = s.recent.slice(-3);
    const recentAvg = recentSlice.length ? recentSlice.reduce((a,b)=>a+b,0)/recentSlice.length : 0;
    return { owner:id, w:s.w, l:s.l, games:s.games, elo: elo[id], score: elo[id], recentAvg, sos: sos[id] };
  }).sort((a,b)=>b.score-a.score)
    .map((r,i)=>({...r, rank:i+1}));
}

// ---- Power Rankings: see POWER_V3_WEIGHTS / computePowerRankingsV2 below. Elo (computePowerRankings) is kept only as the base roster of teams and for the Elo glossary term.
function zScores(values){
  const n = values.length;
  if(!n) return [];
  const mean = values.reduce((a,b)=>a+b,0)/n;
  const variance = values.reduce((a,b)=>a+(b-mean)*(b-mean),0)/n;
  const sd = Math.sqrt(variance);
  return values.map(v => sd>0 ? (v-mean)/sd : 0);
}
// Roster strength = the best lineup a team could field when healthy, valued
// by the Site Model (the same per-player value chain behind the Trade
// Calculator and Positional Surplus report, pivoted so 100 = a league-average
// starter). Built from EVERY non-IR player on the roster at full value, not
// from whoever the last lineup card happened to start, so a star who is
// benched for a bye or a game-time injury still counts as the star he is
// (and his replacement doesn't drag the team down). Players in an IR slot are
// left out since they're genuinely unavailable. Lineup shape: QB1, RB2, WR2,
// TE1, plus one FLEX (best leftover RB/WR/TE). K and D/ST carry no value.
// Always reads the latest roster on file, same as tradeCalcRoster.
const ROSTER_VALUE_LINEUP = {QB:1, RB:2, WR:2, TE:1};
const ROSTER_VALUE_FLEX_POS = ["RB","WR","TE"];
function healthyLineupForOwner(ownerId){
  const year = Math.max(...Object.keys(PLAYER_SCORES).map(Number));
  const r = currentRosterByOwner(year).find(x=>x.owner===ownerId);
  if(!r) return [];
  const pool = [...r.starters, ...r.bench]
    .filter(p=>ROSTER_VALUE_LINEUP[p.pos]!=null && p.slotId!==21)
    .map(p=>({name:p.name, pos:p.pos, value:tradeCalcSiteValue(p.name,p.pos)}))
    .sort((a,b)=>b.value-a.value);
  const lineup = [], used = new Set();
  Object.keys(ROSTER_VALUE_LINEUP).forEach(pos=>{
    pool.filter(p=>p.pos===pos).slice(0, ROSTER_VALUE_LINEUP[pos]).forEach(p=>{ lineup.push(p); used.add(p.name); });
  });
  const flex = pool.find(p=>!used.has(p.name) && ROSTER_VALUE_FLEX_POS.includes(p.pos));
  if(flex) lineup.push({...flex, flex:true});
  return lineup;
}
function teamRosterValueIndex(ownerId){
  const lineup = healthyLineupForOwner(ownerId);
  if(!lineup.length) return 100;
  return lineup.reduce((a,p)=>a+p.value, 0)/lineup.length;
}
// Same idea as teamRosterValueIndex, split out to a single position --
// average Site Model value of this team's healthy-lineup players at that
// position (the FLEX player counts toward his own position; null if the
// lineup has nobody there). Feeds the league-wide positional strength
// heatmap below.
function teamPositionStarterAvgValue(ownerId, pos){
  const at = healthyLineupForOwner(ownerId).filter(p=>p.pos===pos);
  if(!at.length) return null;
  return at.reduce((a,p)=>a+p.value, 0) / at.length;
}
// League-wide positional strength grid -- every owner's average STARTER
// Site Model value at QB/RB/WR/TE, colored by that cell's rank within its
// own column (percentileColor, the same scale the Team Hub percentile
// chart uses) so a weak or stacked spot jumps out visually without having
// to open each team's Positional Surplus report one at a time.
const POSITIONAL_HEATMAP_POS = ["QB","RB","WR","TE"];
function positionalStrengthMatrix(){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const matrix = owners.map(owner=>{
    const row = {owner};
    POSITIONAL_HEATMAP_POS.forEach(pos=>{ row[pos] = teamPositionStarterAvgValue(owner, pos); });
    return row;
  });
  const percentileByPos = {};
  POSITIONAL_HEATMAP_POS.forEach(pos=>{
    const vals = matrix.map(r=>({owner:r.owner, v:r[pos]})).filter(r=>r.v!=null).sort((a,b)=>a.v-b.v);
    percentileByPos[pos] = {};
    vals.forEach((r,i)=>{ percentileByPos[pos][r.owner] = vals.length>1 ? (i/(vals.length-1))*100 : 50; });
  });
  return {owners, matrix, percentileByPos};
}
function renderPositionalHeatmapHtml(){
  const {matrix, percentileByPos} = positionalStrengthMatrix();
  const sorted = [...matrix].sort((a,b)=>{
    const avg = r => POSITIONAL_HEATMAP_POS.reduce((s,p)=>s+(r[p]||0),0)/POSITIONAL_HEATMAP_POS.length;
    return avg(b)-avg(a);
  });
  return `
    <div class="table-wrap">
      <table class="table-compact">
        <thead><tr><th>Team</th>${POSITIONAL_HEATMAP_POS.map(p=>`<th class="num-cell">${p}</th>`).join("")}</tr></thead>
        <tbody>
          ${sorted.map(r=>`<tr>
            <td class="team-name">${currentTeamName(r.owner)}</td>
            ${POSITIONAL_HEATMAP_POS.map(pos=>{
              const v = r[pos];
              if(v==null) return `<td class="num-cell">&mdash;</td>`;
              const pct = percentileByPos[pos][r.owner];
              return `<td class="num-cell" style="background:${percentileColor(pct)};color:#1a1a1a;font-weight:700" title="${pos} starters avg value: ${v.toFixed(1)}">${v.toFixed(0)}</td>`;
            }).join("")}
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;
}
// Power Score (v3): 40% actual win%, 25% last-3 average PF, 20% Pythagorean win%,
// 15% all-play win%. Each input is a z-score across the league, rescaled to a base of 100.
const POWER_V3_WEIGHTS = { win:0.40, last3:0.25, pyth:0.20, allPlay:0.15 };
function computePowerRankingsV2(year, throughWeek){
  const base = computePowerRankings(year, throughWeek);
  if(!base.length) return base;
  const standings = throughWeek!=null ? computeStandingsThroughWeek(year, throughWeek) : computeCurrentStandings(year);
  const standingsById = {}; standings.forEach(r=>{ standingsById[r.owner] = r; });
  // all-play win% through the chosen week
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && (throughWeek==null || w.w<=throughWeek));
  const apW = {}, apN = {};
  weeks.forEach(wk=>{
    const m = {};
    wk.g.forEach(([tA,sA,tB,sB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); if(a) m[a]=sA; if(b) m[b]=sB; });
    const ids = Object.keys(m);
    ids.forEach(id=>{ ids.forEach(o=>{ if(o===id) return; apN[id]=(apN[id]||0)+1; apW[id]=(apW[id]||0)+(m[id]>m[o]?1:m[id]===m[o]?0.5:0); }); });
  });
  const rows = base.map(r=>{
    const s = standingsById[r.owner];
    const g = s && s.games ? s.games : r.games;
    const pf = s ? s.pf : 0, pa = s ? s.pa : 0;
    const pointDiff = g ? (pf - pa)/g : 0;
    const seasonAvg = g ? pf/g : r.recentAvg;
    const momentum = r.recentAvg - seasonAvg;
    const winPct = r.games ? r.w/r.games : 0;
    const pyth = (pf>0 && pa>0) ? Math.pow(pf,2.4)/(Math.pow(pf,2.4)+Math.pow(pa,2.4)) : 0.5;
    const allPlay = apN[r.owner] ? apW[r.owner]/apN[r.owner] : 0.5;
    let l3w=0, l3l=0;
    const mine = [];
    weeks.forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
      const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB);
      if(a===r.owner) mine.push([wk.w,sA,sB]); else if(b===r.owner) mine.push([wk.w,sB,sA]);
    }));
    mine.sort((x,y)=>x[0]-y[0]).slice(-3).forEach(([,f,o])=>{ if(f>o) l3w++; else l3l++; });
    return { ...r, pf, pointDiff, momentum, winPct, pyth, allPlay, l3w, l3l };
  });
  const zW = zScores(rows.map(r=>r.winPct));
  const zL = zScores(rows.map(r=>r.recentAvg));
  const zP = zScores(rows.map(r=>r.pyth));
  const zA = zScores(rows.map(r=>r.allPlay));
  const w = POWER_V3_WEIGHTS;
  return rows.map((r,i)=>{
    const compositeZ = w.win*zW[i] + w.last3*zL[i] + w.pyth*zP[i] + w.allPlay*zA[i];
    return { ...r, powerScore: 100 + compositeZ*15 };
  }).sort((a,b)=>b.powerScore-a.powerScore || b.pf-a.pf)
    .map((r,i)=>({ ...r, rank:i+1 }));
}


// Power Rankings recomputed as of the end of each week, so the weekly rank
// movement (not just the current snapshot) can be charted -- same Elo engine
// as computePowerRankings, just replayed week by week.
function computePowerRankingsByWeek(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  if(!weeks.length) return {weekLabels:[], series:{}, ids:[]};
  const ids = allOwnerIdsSorted().filter(id=>{
    if(id==="rm2") return false;
    if(SEASONS[year]) return SEASONS[year].some(t=>t.owner===id);
    // No SEASONS entry yet (a season still in progress) -- fall back to
    // whoever actually shows up in that year's games, same as computeStandingsByWeek.
    return weeks.some(week=>week.g.some(([tA,,tB])=>ownerForTeam(year,tA)===id || ownerForTeam(year,tB)===id));
  });
  const series = {}; ids.forEach(id=>{ series[id] = []; });
  const weekLabels = [];
  weeks.forEach(week=>{
    const ranked = computePowerRankingsV2(year, week.w);
    const rankById = {}; ranked.forEach(r=>{ rankById[r.owner] = r.rank; });
    ids.forEach(id=>{ series[id].push(rankById[id]!=null ? rankById[id] : null); });
    weekLabels.push(week.w);
  });
  return {weekLabels, series, ids};
}

// Tiny inline-SVG sparkline of one team's Power Rankings rank, week by
// week -- rank 1 (best) plots at the top. Meant for a small table cell, not
// a standalone chart, so there's no axis or labels, just the line and a
// dot on the current week; hover gets the real numbers via <title>.
function renderRankSparkline(ranks, totalTeams){
  const valid = ranks.map((r,i)=>({r,i})).filter(x=>x.r!=null);
  if(valid.length < 2) return '<span class="note">&mdash;</span>';
  const w=58, h=20, pad=3;
  const n = ranks.length;
  const xFor = i => n>1 ? pad + (i/(n-1))*(w-2*pad) : w/2;
  const yFor = r => pad + ((r-1)/Math.max(1,totalTeams-1))*(h-2*pad);
  let d = '';
  valid.forEach((x,k)=>{ const px=xFor(x.i), py=yFor(x.r); d += (k===0?`M ${px} ${py} `:`L ${px} ${py} `); });
  const last = valid[valid.length-1];
  const first = valid[0].r, cur = last.r;
  const color = cur<first ? 'var(--green)' : cur>first ? 'var(--red)' : 'var(--muted)';
  const title = `Rank by week: ${ranks.map((r,i)=>`W${i+1} #${r!=null?r:'-'}`).join(', ')}`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${title}</title><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6"/><circle cx="${xFor(last.i)}" cy="${yFor(last.r)}" r="2.2" fill="${color}"/></svg>`;
}

// Strength-of-schedule for what's LEFT on the schedule (as opposed to
// computeSOS, which looks at games already played). Opponent strength is each
// team's own points-per-game so far this season, falling back to last
// season's PF/game for any team that hasn't played yet. Indexed to 100 =
// league-average remaining schedule.
function computeRemainingSOS(year){
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const full = FULL_SCHEDULE[year];
  if(!full) return [];
  const remainingWeeks = full.filter(fw=>!played.has(fw.w));
  if(!remainingWeeks.length) return [];
  const standings = computeCurrentStandings(year);
  const ppgNow = {};
  standings.forEach(r=>{ if(r.games>0) ppgNow[r.owner] = r.pf/r.games; });
  const ppgPrior = {};
  if(SEASONS[year-1]){
    SEASONS[year-1].forEach(t=>{ if(t.pf!=null) ppgPrior[t.owner] = t.pf/(t.w+t.l); });
  }
  function ppgFor(oid){ return ppgNow[oid]!=null ? ppgNow[oid] : (ppgPrior[oid]!=null ? ppgPrior[oid] : null); }
  const oppSum={}, oppCount={};
  remainingWeeks.forEach(fw=>{
    fw.g.forEach(([tA,tB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      const pA = oA!=null ? ppgFor(oA) : null;
      const pB = oB!=null ? ppgFor(oB) : null;
      if(oA && pB!=null){ oppSum[oA]=(oppSum[oA]||0)+pB; oppCount[oA]=(oppCount[oA]||0)+1; }
      if(oB && pA!=null){ oppSum[oB]=(oppSum[oB]||0)+pA; oppCount[oB]=(oppCount[oB]||0)+1; }
    });
  });
  const raw = Object.keys(oppSum).map(oid=>({id:oid, avgOppPPG: oppSum[oid]/oppCount[oid], gamesLeft: oppCount[oid]}));
  if(!raw.length) return [];
  const leagueAvg = raw.reduce((a,r)=>a+r.avgOppPPG,0)/raw.length;
  return raw.map(r=>({id:r.id, avgOppPPG:r.avgOppPPG, gamesLeft:r.gamesLeft, index: leagueAvg ? (r.avgOppPPG/leagueAvg)*100 : 100}))
    .sort((a,b)=>b.index-a.index);
}

// ---- Championship Probability (Monte Carlo) ----
function randNormal(mean, sd){
  let u=0, v=0;
  while(u===0) u = Math.random();
  while(v===0) v = Math.random();
  const z = Math.sqrt(-2*Math.log(u)) * Math.cos(2*Math.PI*v);
  return mean + z*sd;
}
function leagueScoreStdDev(year){
  const scores = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(wk=>{
    wk.g.forEach(([tA,sA,tB,sB])=>{ scores.push(sA,sB); });
  });
  if(scores.length<10) return 20;
  const mean = scores.reduce((a,b)=>a+b,0)/scores.length;
  const variance = scores.reduce((a,b)=>a+(b-mean)*(b-mean),0)/scores.length;
  return Math.sqrt(variance);
}
// Converts a team's current roster strength (teamRosterValueIndex, the same
// Trade Calculator Site Model used for Power Rankings) into an implied
// points-per-game. The Site Model's value scale compounds positional
// scarcity and an above-average exponent (see TRADE_CALC_ABOVE_AVG_EXPONENT)
// specifically so trade value rewards elite talent disproportionately --
// which is exactly why a roster valued 58% above average does NOT mean that
// team should be expected to score 58% more points; real scoring gaps
// between the league's best and worst rosters run much narrower than the
// value gap. ROSTER_PPG_DAMPING pulls the index back toward 100 before
// scaling PPG by it, so this reads as a realistic implied scoring edge
// instead of taking the compounded value gap at face value. Gives the
// projection something to lean on for a team with little or no season data
// yet, instead of flattening every unknown to the league average regardless
// of actual roster strength.
const ROSTER_PPG_DAMPING = 0.45;
function teamRosterImpliedPPG(id, year){
  const index = teamRosterValueIndex(id);
  const dampedIndex = 100 + (index-100)*ROSTER_PPG_DAMPING;
  const standings = computeCurrentStandings(year);
  const played = standings.filter(r=>r.games>0);
  const leagueAvgPPG = played.length ? played.reduce((a,r)=>a+r.pf/r.games,0)/played.length : 110;
  return leagueAvgPPG * (dampedIndex/100);
}
// A team's projected per-game scoring for the rest of the season. Blends
// this season's own PPG (once there's a real sample) with the roster's
// Site-Model-implied PPG above, using a regression-to-the-mean weight --
// TEAM_BASE_MEAN_STABILIZATION_GAMES "virtual games" of the roster-implied
// rate are always mixed in, so the real sample only outweighs it once a
// team has actually played that many games. A 3-0 start on a hot sample
// still gets pulled hard toward what the roster is actually projected to
// score, the same stabilization idea used for trendWeightedRate -- a small
// sample shouldn't get taken at face value just because it's all we have
// yet. With no games played AND no current roster on file, falls back to
// the league-wide average PPG.
const TEAM_BASE_MEAN_STABILIZATION_GAMES = 6;
function teamBaseMean(id, year){
  const standings = computeCurrentStandings(year);
  const row = standings.find(r=>r.owner===id);
  const gamesPlayed = row ? row.games : 0;
  const curPPG = (row && gamesPlayed) ? row.pf/gamesPlayed : null;
  const rosterPPG = teamRosterImpliedPPG(id, year);
  if(curPPG==null) return rosterPPG || 110;
  const w = gamesPlayed / (gamesPlayed + TEAM_BASE_MEAN_STABILIZATION_GAMES);
  return curPPG*w + rosterPPG*(1-w);
}
// A team's own week-to-week scoring volatility, shrunk toward the
// league-wide standard deviation based on sample size (full weight on the
// team's own variance needs about 10 games; fewer than 4 games ignores it
// entirely and just uses the league number). Means a historically wild,
// boom-or-bust roster gets simulated with wider variance than a steady one,
// instead of every team sharing one flat league-wide spread.
function teamScoreStdDev(id, year){
  const scores = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(wk=>{
    wk.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA===id) scores.push(sA);
      if(oB===id) scores.push(sB);
    });
  });
  const leagueSd = leagueScoreStdDev(year);
  if(scores.length<4) return leagueSd;
  const mean = scores.reduce((a,b)=>a+b,0)/scores.length;
  const variance = scores.reduce((a,b)=>a+(b-mean)*(b-mean),0)/scores.length;
  const ownSd = Math.sqrt(variance);
  const weight = Math.min(1, scores.length/10);
  return ownSd*weight + leagueSd*(1-weight);
}
// Standard single-elimination bracket with byes for the top seeds when the
// field isn't a power of two (same seeding pattern real tournament brackets
// use, so seeds 1 and 2 can't meet before the final in a 6- or 7-team field).
function simulateBracket(qualifiers, baseMean, sdByOwner, fallbackSd){
  const n = qualifiers.length;
  if(n===0) return null;
  if(n===1) return qualifiers[0];
  let pow2 = 1;
  while(pow2*2<=n) pow2*=2;
  if(pow2<n) pow2*=2;
  function seedOrder(size){
    let order = [1];
    while(order.length<size){
      const total = order.length*2+1;
      const next = [];
      order.forEach(s=>{ next.push(s); next.push(total-s); });
      order = next;
    }
    return order;
  }
  let slots = seedOrder(pow2).map(seedNum => seedNum<=n ? qualifiers[seedNum-1] : null);
  while(slots.length>1){
    const next = [];
    for(let i=0;i<slots.length;i+=2){
      const a = slots[i], b = slots[i+1];
      if(a && !b) next.push(a);
      else if(b && !a) next.push(b);
      else if(!a && !b) next.push(null);
      else {
        // League Bylaws Article V: the higher seed gets +5 points in every playoff round
        const aHigher = qualifiers.indexOf(a) < qualifiers.indexOf(b);
        const real = livePlayoffWinner(aHigher?a:b, aHigher?b:a, Math.round(Math.log2(pow2/slots.length)));
        if(real){ next.push(real); continue; }
        const sA = randNormal(baseMean[a]!=null?baseMean[a]:110, (sdByOwner&&sdByOwner[a])||fallbackSd) + (aHigher?5:0);
        const sB = randNormal(baseMean[b]!=null?baseMean[b]:110, (sdByOwner&&sdByOwner[b])||fallbackSd) + (aHigher?0:5);
        next.push(sA>=sB ? a : b);
      }
    }
    slots = next;
  }
  return slots[0];
}
// Per League Bylaws Article V.1: division winners auto-qualify for the
// playoffs (and get the top seeds ahead of any wild card, regardless of
// record), with the remaining spots going to the next-best records
// league-wide. `records` is ownerId -> {w,l,pf}; ties broken by points for,
// matching the bylaws' stated seeding tiebreaker.
function divisionLeadersFromRecords(records){
  const byRecord = (a,b) => (records[b].w-records[a].w) || (records[b].pf-records[a].pf);
  const owners = Object.keys(records);
  return Object.keys(CURRENT_DIVISIONS).map(name=>{
    const members = CURRENT_DIVISIONS[name].filter(id=>owners.includes(id));
    if(!members.length) return null;
    return {division:name, owner:members.slice().sort(byRecord)[0]};
  }).filter(Boolean);
}
function selectPlayoffQualifiers(records, playoffSpots){
  const byRecord = (a,b) => (records[b].w-records[a].w) || (records[b].pf-records[a].pf);
  const owners = Object.keys(records);
  const divWinners = divisionLeadersFromRecords(records).map(x=>x.owner).sort(byRecord);
  const wildcardSpots = Math.max(0, playoffSpots - divWinners.length);
  const wildcards = owners.filter(id=>!divWinners.includes(id)).sort(byRecord).slice(0, wildcardSpots);
  return [...divWinners, ...wildcards];
}
// The playoff picture for a set of standings rows ({owner,w,l,pf,...}):
// `field` = the CURRENT_SEASON_PLAYOFF_SPOTS qualifiers in seed order (division
// leaders always in, seeded first; then the best remaining records), `leaders`
// = ownerId -> division name for each division's current leader, and `order`
// = the field in seed order followed by everyone else by record -- the order
// the League standings view lists teams in so its playoff line is always true.
function playoffPictureFor(rows){
  const records = {};
  rows.forEach(r=>{ records[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  const field = selectPlayoffQualifiers(records, Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, rows.length));
  const leaders = {};
  divisionLeadersFromRecords(records).forEach(x=>{ leaders[x.owner] = x.division; });
  const rest = rows.filter(r=>!field.includes(r.owner)).sort((a,b)=>(b.w-a.w)||(b.pf-a.pf)).map(r=>r.owner);
  return {field, leaders, order:[...field, ...rest]};
}

function simulateChampionshipOdds(year, playoffSpots, sims){
  playoffSpots = playoffSpots || CURRENT_SEASON_PLAYOFF_SPOTS;
  sims = sims || 5000;
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const full = FULL_SCHEDULE[year] || [];
  const remainingWeeks = full.filter(fw=>!fw.playoff && !played.has(fw.w));
  const sd = leagueScoreStdDev(year);
  const baseMean = {}, sdByOwner = {};
  owners.forEach(id=>{ baseMean[id] = teamBaseMean(id, year); sdByOwner[id] = teamScoreStdDev(id, year); });
  const curStandings = computeCurrentStandings(year);
  const baseRecord = {};
  curStandings.forEach(r=>{ baseRecord[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  owners.forEach(id=>{ if(!baseRecord[id]) baseRecord[id] = {w:0,l:0,pf:0}; });

  const champCount = {}, playoffCount = {}, oneSeedCount = {}, winsSum = {}, byeCount = {};
  owners.forEach(id=>{ champCount[id]=0; playoffCount[id]=0; oneSeedCount[id]=0; winsSum[id]=0; byeCount[id]=0; });

  for(let s=0;s<sims;s++){
    const rec = {};
    owners.forEach(id=>{ rec[id] = {w:baseRecord[id].w, l:baseRecord[id].l, pf:baseRecord[id].pf}; });
    remainingWeeks.forEach(fw=>{
      fw.g.forEach(([tA,tB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!oA || !oB || !rec[oA] || !rec[oB]) return;
        const lv = liveScores(year, fw.w, oA, oB);
        const sA = lv ? lv[0] : Math.max(30, randNormal(baseMean[oA]!=null?baseMean[oA]:110, sdByOwner[oA]||sd));
        const sB = lv ? lv[1] : Math.max(30, randNormal(baseMean[oB]!=null?baseMean[oB]:110, sdByOwner[oB]||sd));
        rec[oA].pf += sA; rec[oB].pf += sB;
        if(sA>sB){ rec[oA].w++; rec[oB].l++; } else { rec[oB].w++; rec[oA].l++; }
      });
    });
    const qualifiers = selectPlayoffQualifiers(rec, Math.min(playoffSpots, owners.length));
    qualifiers.forEach(id=>{ playoffCount[id]++; });
    if(qualifiers[0]) oneSeedCount[qualifiers[0]]++;
    if(qualifiers[0]) byeCount[qualifiers[0]]++;   // 7-team bracket: only the 1 seed skips round 1
    owners.forEach(id=>{ winsSum[id] += rec[id].w; });
    const champ = simulateBracket(qualifiers, baseMean, sdByOwner, sd);
    if(champ) champCount[champ]++;
  }
  return owners.map(id=>({
    owner:id,
    playoffPct: playoffCount[id]/sims,
    champPct: champCount[id]/sims,
    oneSeedPct: oneSeedCount[id]/sims,
    byePct: byeCount[id]/sims,
    projWins: winsSum[id]/sims
  })).sort((a,b)=>b.champPct-a.champPct || b.playoffPct-a.playoffPct);
}

