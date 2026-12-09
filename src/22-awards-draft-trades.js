/* ============ PAGE: AWARDS ============ */

function computeAwards(){
  const cs = careerStats();
  const ids = Object.keys(OWNERS).filter(id=>cs[id].years>0);

  const maxTitles = Math.max(...ids.map(id=>cs[id].titles));
  const titleLeaders = ids.filter(id=>cs[id].titles===maxTitles && maxTitles>0);

  const bestPct = ids.reduce((a,b)=>(cs[a].w/(cs[a].w+cs[a].l))>(cs[b].w/(cs[b].w+cs[b].l))?a:b);

  let bestPPG=null;
  ids.forEach(id=>{
    if(!cs[id].pfYears) return;
    const seasons = Object.keys(SEASONS).map(y=>SEASONS[y].find(t=>t.owner===id)).filter(t=>t&&t.pf!=null);
    const totalPF = seasons.reduce((a,t)=>a+t.pf,0), totalG = seasons.reduce((a,t)=>a+t.w+t.l,0);
    const ppg = totalPF/totalG;
    if(!bestPPG||ppg>bestPPG.ppg) bestPPG={id,ppg};
  });

  let bestSeason=[], highScoreSeason=null, bestSeasonAvg=null;
  let bestSeasonPct = -1;
  Object.keys(SEASONS).forEach(year=>{
    SEASONS[year].forEach(t=>{
      if(t.pct>bestSeasonPct){ bestSeasonPct=t.pct; bestSeason=[{...t,year:+year}]; }
      else if(t.pct===bestSeasonPct){ bestSeason.push({...t,year:+year}); }
      if(t.pf!=null && (!highScoreSeason||t.pf>highScoreSeason.pf)) highScoreSeason={...t,year:+year};
      if(t.pf!=null){
        const avg = t.pf/(t.w+t.l);
        if(!bestSeasonAvg||avg>bestSeasonAvg.avg) bestSeasonAvg={...t,year:+year,avg};
      }
    });
  });

  const games = allGames().filter(g=>g.oA&&g.oB);

  const maxAppear = Math.max(...Object.values(PLAYOFF_APPEARANCES));
  const appearLeaders = Object.keys(PLAYOFF_APPEARANCES).filter(id=>PLAYOFF_APPEARANCES[id]===maxAppear);

  const runsByYear = Object.keys(MATCHUPS).map(Number).map(year=>({year, runs:seasonRuns(year)})).filter(r=>r.runs);
  const winStreak = runsByYear.map(r=>r.runs.bestWinStreak && {...r.runs.bestWinStreak, year:r.year}).filter(Boolean).sort((a,b)=>b.len-a.len)[0];
  const lossStreak = runsByYear.map(r=>r.runs.bestLossStreak && {...r.runs.bestLossStreak, year:r.year}).filter(Boolean).sort((a,b)=>b.len-a.len)[0];

  let biggest=null;
  games.forEach(g=>{ const diff=Math.abs(g.sA-g.sB); if(!biggest||diff>biggest.diff) biggest={...g,diff}; });

  // Most/fewest weeks scoring above that week's league average, career total
  // (every year with weekly matchup data on record)
  let mostAboveAvg=null;
  ids.filter(id=>id!=="rm2").forEach(id=>{
    let total=0, any=false;
    Object.keys(MATCHUPS).map(Number).forEach(year=>{
      const r = luckRating(id,year);
      if(r.actualW!=null){ total += r.xW; any=true; }
    });
    if(any && (!mostAboveAvg||total>mostAboveAvg.weeks)) mostAboveAvg={id,weeks:total};
  });

  // Most improved / biggest decline: win% change between consecutive seasons, same owner only
  let mostImproved=null, biggestDecline=null;
  ids.forEach(id=>{
    const seasons = Object.keys(SEASONS).map(Number).sort()
      .map(y=>SEASONS[y].find(t=>t.owner===id) ? {year:y, ...SEASONS[y].find(t=>t.owner===id)} : null)
      .filter(Boolean);
    for(let i=1;i<seasons.length;i++){
      if(seasons[i].year !== seasons[i-1].year+1) continue;
      const delta = seasons[i].pct - seasons[i-1].pct;
      if(!mostImproved||delta>mostImproved.delta) mostImproved={id, delta, from:seasons[i-1], to:seasons[i]};
      if(!biggestDecline||delta<biggestDecline.delta) biggestDecline={id, delta, from:seasons[i-1], to:seasons[i]};
    }
  });

  // Most playoff wins -- restricted to real bracket qualifiers each year (excludes consolation ladder)
  const playoffWins = {};
  games.forEach(g=>{
    if(!g.playoff) return;
    const qualifiers = PLAYOFF_QUALIFIERS[g.year] || [];
    if(!qualifiers.includes(g.oA) || !qualifiers.includes(g.oB)) return;
    const winner = g.sA>g.sB ? g.oA : g.oB;
    playoffWins[winner] = (playoffWins[winner]||0)+1;
  });
  const maxPlayoffWins = Math.max(...Object.values(playoffWins));
  const playoffWinLeaders = Object.keys(playoffWins).filter(id=>playoffWins[id]===maxPlayoffWins);

  return {titleLeaders, maxTitles, bestPct, bestPPG, bestSeason, highScoreSeason, bestSeasonAvg,
    appearLeaders, maxAppear, winStreak, lossStreak, biggest, mostAboveAvg, mostImproved, biggestDecline,
    playoffWinLeaders, maxPlayoffWins};
}

// Record Book: a quick-reference set of single-game/season bests, shared by
// the Records & Awards page (full table) and the History timeline (a subset
// as dated events). Factored out so both stay in sync off one computation.
function computeRecordBook(){
  const a = computeAwards();
  const games = allGames().filter(g=>g.oA&&g.oB);
  const gamesLow = allGamesForLow().filter(g=>g.oA&&g.oB);
  let highGame=null, lowGame=null, closest=null, highCombo=null, lowCombo=null;
  games.forEach(g=>{
    [{o:g.oA,s:g.sA,opp:g.tB,...g},{o:g.oB,s:g.sB,opp:g.tA,...g}].forEach(entry=>{
      if(!highGame||entry.s>highGame.s) highGame=entry;
    });
    const diff = Math.abs(g.sA-g.sB), total = g.sA+g.sB;
    if(!closest||diff<closest.diff) closest={...g,diff};
    if(!highCombo||total>highCombo.total) highCombo={...g,total};
    if(!lowCombo||total<lowCombo.total) lowCombo={...g,total};
  });
  gamesLow.forEach(g=>{
    [{o:g.oA,s:g.sA,opp:g.tB,...g},{o:g.oB,s:g.sB,opp:g.tA,...g}].forEach(entry=>{
      if(!lowGame||entry.s<lowGame.s) lowGame=entry;
    });
  });
  const winnerTeam = a.biggest.sA>a.biggest.sB ? a.biggest.tA : a.biggest.tB;
  const loserTeam = a.biggest.sA>a.biggest.sB ? a.biggest.tB : a.biggest.tA;
  return {a, highGame, lowGame, closest, highCombo, lowCombo, winnerTeam, loserTeam};
}


// Playoff Points: points scored (For) and allowed (Against) in championship-bracket
// games only (the elimination rounds; consolation and placement games excluded).
// Three views: career total, one playoff run (a single season), one game.
function computePlayoffPointRows(bracket){
  const games = [];
  const push = (year,round,oA,sA,oB,sB)=>{
    if(!oA||!oB||oA==='rm2'||oB==='rm2') return;
    games.push({year, round, o:oA, s:sA, opp:oB, os:sB});
    games.push({year, round, o:oB, s:sB, opp:oA, os:sA});
  };
  Object.keys(PLAYOFF_QUALIFIERS).map(Number).forEach(year=>{
    const {rounds} = buildChampionshipPath(year);
    if(bracket==='losers'){
      // Every playoff-week game that is NOT a title-path game: the consolation
      // (losers) bracket plus third-place / placement games.
      const winnersKeys = new Set();
      rounds.forEach(r=>r.games.forEach(g=>winnersKeys.add([g.tA,g.tB,g.sA,g.sB].join('|'))));
      (MATCHUPS[year]||[]).filter(w=>w.playoff).forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{
        if(winnersKeys.has([tA,tB,sA,sB].join('|'))) return;
        push(year, w.playoff, ownerForTeam(year,tA), sA, ownerForTeam(year,tB), sB);
      }));
    } else {
      rounds.forEach(r=>r.games.forEach(g=>push(year, r.label, g.oA, g.sA, g.oB, g.sB)));
    }
  });
  return games;
}
window.PP_STATE = window.PP_STATE || {};
function renderPlayoffPointsHtml(bracket){
  bracket = bracket || 'winners';
  const st = window.PP_STATE[bracket] = window.PP_STATE[bracket] || {side:'for', view:'career'};
  const games = computePlayoffPointRows(bracket), id = 'ppWrap-'+bracket;
  if(!games.length) return `<div id="${id}"><p class="note">No ${bracket}-bracket games on file yet.</p></div>`;
  const val = g => st.side==='for' ? g.s : g.os;
  let rows;
  if(st.view==='game'){
    rows = games.slice().sort((a,b)=>val(b)-val(a)).slice(0,10).map(g=>({
      name:currentTeamName(g.o), main:val(g), detail:`${g.year} ${g.round} &middot; ${g.s.toFixed(2)}&ndash;${g.os.toFixed(2)} vs ${currentTeamName(g.opp)}`}));
  } else {
    const grp = {};
    games.forEach(g=>{
      const k = st.view==='career' ? g.o : g.o+'|'+g.year;
      const r = grp[k] = grp[k] || {o:g.o, year:g.year, n:0, pf:0, pa:0};
      r.n++; r.pf+=g.s; r.pa+=g.os;
    });
    rows = Object.values(grp).map(r=>{ const m = st.side==='for'?r.pf:r.pa, pg = (m/r.n).toFixed(1);
      return {name:currentTeamName(r.o), main:m, detail:(st.view==='career'?'':r.year+' &middot; ')+`${r.n} game${r.n===1?'':'s'} &middot; ${pg} per game`}; })
      .sort((a,b)=>b.main-a.main).slice(0,10);
  }
  const btn = (g,key,label) => `<button type="button" class="${st[g]===key?'active':''}" onclick="ppSet('${bracket}','${g}','${key}')">${label}</button>`;
  const note = bracket==='losers'
    ? "Losers bracket: every playoff-week game that isn't part of the title path, including the consolation games and third-place and other placement games. Points Against is what a team's opponents scored against it in those games."
    : "Winners bracket only (the title-path elimination games). Losers-bracket, consolation and third-place games are not counted. Points Against is what a team's opponents scored against it in those games.";
  return `<div id="${id}">
    <div class="pp-ctl" style="display:flex;gap:14px;flex-wrap:wrap;margin:8px 0 12px">
      <span class="seg">${btn('side','for','Points For')}${btn('side','against','Points Against')}</span>
      <span class="seg">${btn('view','career','Career total')}${btn('view','run','Single playoff run')}${btn('view','game','Single game')}</span>
    </div>
    <div class="table-wrap"><table><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell">${st.side==='for'?'Points For':'Points Against'}</th><th>Detail</th></tr></thead>
    <tbody>${rows.map((r,i)=>`<tr><td class="num-cell">${i+1}</td><td class="team-name">${r.name}</td><td class="num-cell"><b>${r.main.toFixed(1)}</b></td><td class="note">${r.detail}</td></tr>`).join('')}</tbody></table></div>
    <p class="note" style="margin-top:6px">${note}</p>
  </div>`;
}
// Top-Week Faces: how many times each team played against a player in one of
// his three best STARTED weeks of that season. Rules: top 3 are chosen within
// one season from weeks he was started; QB/RB/WR/TE only (no K, D/ST); the
// player needs 7+ started weeks that season; the opponent must have started
// him that week; regular season and playoffs count; games against Methot
// count (his starters qualify) but Methot himself is not listed.
const TOPWEEK_MIN_STARTS = 7;
let _topWeekFaced = null;
function computeTopWeekFaced(){
  if(_topWeekFaced) return _topWeekFaced;
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const years = Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>a-b);
  const counts = {}; owners.forEach(o=>{ counts[o] = {all:0}; });
  const seen = {}; owners.forEach(o=>{ seen[o] = {}; });
  years.forEach(y=>{
    const by = {};
    Object.entries(PLAYER_SCORES[y]).forEach(([wk,teams])=>Object.values(teams).forEach(arr=>arr.forEach(p=>{
      if(p.bench || p.pts==null || p.pos==='K' || p.pos==='D/ST') return;
      (by[p.name+'|'+p.pos] = by[p.name+'|'+p.pos] || []).push({wk:+wk, pts:p.pts});
    })));
    const top = {};
    Object.entries(by).forEach(([k,a])=>{
      if(a.length < TOPWEEK_MIN_STARTS) return;
      a.sort((x,z)=>z.pts-x.pts || x.wk-z.wk);
      top[k] = new Set(a.slice(0,3).map(x=>x.wk));
    });
    owners.forEach(o=>{ counts[o][y] = 0; });
    (MATCHUPS[y]||[]).forEach(wkObj=>wkObj.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(y,tA), oB = ownerForTeam(y,tB); if(!oA || !oB) return;
      [[oA,tB],[oB,tA]].forEach(([me,opp])=>{
        if(!counts[me]) return;
        seen[me][y] = true;
        ((PLAYER_SCORES[y][wkObj.w]||{})[opp]||[]).forEach(p=>{
          if(p.bench || p.pts==null || p.pos==='K' || p.pos==='D/ST') return;
          const t = top[p.name+'|'+p.pos];
          if(t && t.has(wkObj.w)){ counts[me][y]++; counts[me].all++; }
        });
      });
    }));
  });
  return _topWeekFaced = {owners, years, counts, seen};
}
function renderTopWeekFacedHtml(){
  const d = computeTopWeekFaced();
  const live = currentSeasonInProgressYear();
  const rows = d.owners.slice().sort((a,b)=>d.counts[b].all-d.counts[a].all);
  return `<div class="table-wrap"><table class="sortable table-compact"><thead><tr>
    <th>Team</th>${d.years.map(y=>`<th class="num-cell">${y}${y===live?'*':''}</th>`).join('')}
    <th class="num-cell" data-tip="Total across every season on file.">All-time</th>
  </tr></thead><tbody>
    ${rows.map(o=>`<tr><td class="team-name">${currentTeamName(o)}</td>${d.years.map(y=>`<td class="num-cell">${d.seen[o][y]?d.counts[o][y]:'&ndash;'}</td>`).join('')}<td class="num-cell" style="font-weight:700">${d.counts[o].all}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="note" data-keep="1" style="margin-top:6px">Each number is how many times the team played against a player in one of his three best started weeks of that season. A player's top three come only from weeks he was started, within that one season, and he needs ${TOPWEEK_MIN_STARTS}+ started weeks to qualify. QB, RB, WR and TE only (no kickers or D/ST). The opponent must have started him that week. Regular season and playoffs count; games against Methot count, but he is not listed.${live?` * ${live} is still in progress.`:''}</p>`;
}

// Win & Loss Profile: how each team scores and wins/loses -- average score in
// wins, average score in losses, and the average margin of victory and defeat.
// Regular season and playoffs both count; ties and Methot are left out.
window.WLP = window.WLP || {year:'all'};
function computeWinLossProfile(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const r = {}; owners.forEach(o=>{ r[o] = {owner:o, w:0, l:0, sw:0, sl:0, mw:0, ml:0}; });
  const years = year==='all' ? Object.keys(MATCHUPS).map(Number) : [Number(year)];
  years.forEach(y=>(MATCHUPS[y]||[]).forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
    const a = ownerForTeam(y,tA), b = ownerForTeam(y,tB);
    if(!a || !b || !r[a] || !r[b] || sA===sB) return;
    const win = sA>sB ? a : b, lose = sA>sB ? b : a, ws = Math.max(sA,sB), ls = Math.min(sA,sB), m = ws-ls;
    r[win].w++; r[win].sw += ws; r[win].mw += m;
    r[lose].l++; r[lose].sl += ls; r[lose].ml += m;
  })));
  return Object.values(r).filter(x=>x.w+x.l>0).map(x=>({owner:x.owner, w:x.w, l:x.l,
    scoreW: x.w ? x.sw/x.w : null, scoreL: x.l ? x.sl/x.l : null,
    marginW: x.w ? x.mw/x.w : null, marginL: x.l ? x.ml/x.l : null}));
}
function renderWinLossProfileHtml(){
  const st = window.WLP;
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a);
  const rows = computeWinLossProfile(st.year).sort((a,b)=>(b.scoreW||0)-(a.scoreW||0));
  const f = v=>v==null?'&mdash;':v.toFixed(1);
  const sg = v=>v==null?'&mdash;':(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
  const opts = [['all','All seasons'],...years.map(y=>[y,y])].map(o=>`<option value="${o[0]}"${String(o[0])===String(st.year)?' selected':''}>${o[1]}</option>`).join('');
  return `<div id="wlpWrap">
    <div class="chart-toolbar"><label class="note">Season <select id="wlpYear" onchange="wlpSet()">${opts}</select></label></div>
    <div class="table-wrap"><table class="sortable table-compact"><thead><tr>
      <th>Team</th><th class="num-cell">W</th><th class="num-cell">L</th>
      <th class="num-cell" data-tip="The team's own average score in games it won.">Avg score in wins</th>
      <th class="num-cell" data-tip="The team's own average score in games it lost.">Avg score in losses</th>
      <th class="num-cell" data-tip="Average score in wins minus average score in losses: how much better the team scores when it wins.">Score gap</th>
      <th class="num-cell" data-tip="Average winning margin in games the team won.">Avg win margin</th>
      <th class="num-cell" data-tip="Average losing margin in games the team lost.">Avg loss margin</th>
      <th class="num-cell" data-tip="Average win margin minus average loss margin. Positive means wins are bigger than losses.">Net margin</th>
    </tr></thead><tbody>
    ${rows.map(x=>{ const net = (x.marginW!=null && x.marginL!=null) ? x.marginW-x.marginL : null;
      return `<tr><td class="team-name">${currentTeamName(x.owner)}</td><td class="num-cell">${x.w}</td><td class="num-cell">${x.l}</td><td class="num-cell">${f(x.scoreW)}</td><td class="num-cell">${f(x.scoreL)}</td><td class="num-cell">${(x.scoreW!=null&&x.scoreL!=null)?(x.scoreW-x.scoreL).toFixed(1):'&mdash;'}</td><td class="num-cell">${f(x.marginW)}</td><td class="num-cell">${f(x.marginL)}</td><td class="num-cell ${net==null?'':net>=0?'luck-pos':'luck-neg'}">${sg(net)}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="note" style="margin-top:6px">Regular season and playoff games both count; ties and Ryan Methot are left out. Click any column to sort.</p>
  </div>`;
}
window.wlpSet = function(){
  const y = document.getElementById('wlpYear'); if(y) window.WLP.year = y.value;
  const w = document.getElementById('wlpWrap'); if(!w) return;
  w.outerHTML = renderWinLossProfileHtml();
  const nw = document.getElementById('wlpWrap'); if(nw) nw.querySelectorAll('table.sortable').forEach(makeSortable);
};

window.ppSet = function(bracket,k,v){
  window.PP_STATE[bracket][k]=v;
  const w=document.getElementById('ppWrap-'+bracket); if(w) w.outerHTML = renderPlayoffPointsHtml(bracket);
};

// Rivalry Index -- mines every head-to-head pairing in league history
// (regular season and playoffs both) into one row per pair, then calls out
// the three extremes: the pair with the widest win-split (Most Lopsided),
// the pair with the smallest average margin (Tightest Series), and the
// pair whose margin swings the most game to game (Most Volatile) --
// instead of just a win-loss number, this treats margin as a signed series
// (positive favors whichever owner sorts first alphabetically) so a series
// that's gone blowout-nailbiter-blowout-nailbiter reads as genuinely
// volatile, not just "close on average." Pairs with under 3 meetings are
// dropped -- too short a history to call a rivalry anything.
function computeRivalryIndex(minGames){
  minGames = minGames || 3;
  const pairs = {};
  allGames().forEach(g=>{
    if(!g.oA || !g.oB || g.oA==="rm2" || g.oB==="rm2") return;
    const [first, second] = [g.oA, g.oB].sort();
    const key = first+'|'+second;
    if(!pairs[key]) pairs[key] = {ownerA:first, ownerB:second, games:0, winsA:0, winsB:0, margins:[]};
    const p = pairs[key];
    const sFirst = first===g.oA ? g.sA : g.sB;
    const sSecond = first===g.oA ? g.sB : g.sA;
    p.games++;
    p.margins.push(sFirst - sSecond);
    if(sFirst>sSecond) p.winsA++; else if(sSecond>sFirst) p.winsB++;
  });
  return Object.values(pairs).filter(p=>p.games>=minGames).map(p=>{
    const n = p.margins.length;
    const avgMargin = p.margins.reduce((a,b)=>a+b,0)/n;
    const avgAbsMargin = p.margins.reduce((a,b)=>a+Math.abs(b),0)/n;
    const variance = p.margins.reduce((a,b)=>a+(b-avgMargin)*(b-avgMargin),0)/n;
    return {...p, avgMargin, avgAbsMargin, marginStdev: Math.sqrt(variance), winPctGap: Math.abs(p.winsA-p.winsB)/n};
  }).sort((a,b)=>b.games-a.games);
}
function renderRivalryIndexHtml(){
  const rivalries = computeRivalryIndex();
  if(!rivalries.length) return `<p class="note">Not enough head-to-head history yet -- needs at least 3 meetings between the same two teams.</p>`;
  const mostLopsided = rivalries.slice().sort((a,b)=>b.winPctGap-a.winPctGap || b.avgAbsMargin-a.avgAbsMargin)[0];
  const tightest = rivalries.slice().sort((a,b)=>a.avgAbsMargin-b.avgAbsMargin)[0];
  const mostVolatile = rivalries.slice().sort((a,b)=>b.marginStdev-a.marginStdev)[0];
  const leader = p => p.winsA>=p.winsB ? p.ownerA : p.ownerB;
  const trailer = p => p.winsA>=p.winsB ? p.ownerB : p.ownerA;
  const seriesRecord = p => `${Math.max(p.winsA,p.winsB)}-${Math.min(p.winsA,p.winsB)}`;
  const flagged = {}; computeRivalries().forEach(r=>{ flagged[[r.a,r.b].sort().join('|')] = r; });
  const flagCell = p=>{
    const r = flagged[p.ownerA+'|'+p.ownerB]; if(!r) return '';
    const dom = currentTeamName(r.domId), domWins = r.domId===r.a ? r.aWins : r.bWins, other = r.meetings.length-domWins;
    const tip = [`${dom} leads ${domWins}-${other}`].concat(r.milestones.map(m=>m.label+' ('+m.detail+')')).join('; ').replace(/"/g,'&quot;');
    return `<span class="rv-flag" title="${tip}">Rivalry &middot; ${dom} ${domWins}-${other}</span>`;
  };
  const card = (icon,title,names,ctx) => `<div class="card award-card">${icon}<div><div class="title">${title}</div><div class="val">${names}</div><div class="ctx">${ctx}</div></div></div>`;
  return `
    <div class="grid cols-3">
      ${card(ICON_HAMMER, "Most Lopsided Rivalry", `${currentTeamName(leader(mostLopsided))} vs ${currentTeamName(trailer(mostLopsided))}`, `${seriesRecord(mostLopsided)}, ${mostLopsided.games} meetings, avg margin ${mostLopsided.avgAbsMargin.toFixed(1)}`)}
      ${card(ICON_TARGET, "Tightest Rivalry", `${currentTeamName(tightest.ownerA)} vs ${currentTeamName(tightest.ownerB)}`, `${tightest.winsA}-${tightest.winsB}, avg margin only ${tightest.avgAbsMargin.toFixed(1)} over ${tightest.games} meetings`)}
      ${card(ICON_BOLT, "Most Volatile Rivalry", `${currentTeamName(mostVolatile.ownerA)} vs ${currentTeamName(mostVolatile.ownerB)}`, `margin swings &plusmn;${mostVolatile.marginStdev.toFixed(1)} per meeting, ${mostVolatile.games} meetings`)}
    </div>
    <div class="table-wrap" style="margin-top:12px">
    <table class="sortable">
      <thead><tr><th>Matchup</th><th class="num-cell">Meetings</th><th>Record</th><th class="num-cell">Avg Margin</th><th class="num-cell" data-tip="Standard deviation of the margin across every meeting -- how much the series swings game to game.">Margin Swing</th><th data-tip="Flagged when the teams have met at least 4 times and one side's all-time win% is under .400 or over .600.">Rivalry</th></tr></thead>
      <tbody>
        ${rivalries.map(p=>`<tr><td>${currentTeamName(p.ownerA)} vs ${currentTeamName(p.ownerB)}</td><td class="num-cell">${p.games}</td><td class="num-cell">${p.winsA}-${p.winsB}</td><td class="num-cell">${p.avgAbsMargin.toFixed(1)}</td><td class="num-cell">${p.marginStdev.toFixed(1)}</td><td>${flagCell(p)}</td></tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

function pageAwards(){
  const {a, highGame, lowGame, closest, highCombo, lowCombo, winnerTeam, loserTeam} = computeRecordBook();
  const card = (icon,title,val,ctx) => `<div class="card award-card">${icon}<div><div class="title">${title}</div><div class="val">${val}</div><div class="ctx">${ctx}</div></div></div>`;
  // For awards that can have multiple winners: if tied, the big value just says so,
  // and the actual team names move down into the smaller subtitle line.
  const tieCard = (icon,title,names,statText) => {
    if(names.length>1) return card(icon, title, `${names.length}-way tie`, `${names.join(", ")} &mdash; ${statText}`);
    return card(icon, title, names[0], statText);
  };
  const nameFor = (year,rawTeam) => currentTeamName(ownerForTeam(year,rawTeam));

  const recordGroups = [
    { cat: "Single-Game & Matchup Records", rows: [
      ["Highest single-game score", `${highGame.s} &mdash; ${currentTeamName(highGame.o)}`, `vs ${highGame.opp}, ${highGame.year} Wk ${highGame.week}`],
      ["Lowest single-game score", `${lowGame.s} &mdash; ${currentTeamName(lowGame.o)}`, `vs ${lowGame.opp}, ${lowGame.year} Wk ${lowGame.week} (excludes Wk 18)`],
      ["Closest margin ever", `${closest.tA} ${closest.sA} &ndash; ${closest.sB} ${closest.tB}`, `${closest.year}, Wk ${closest.week}`],
      ["Biggest blowout", `${winnerTeam} over ${loserTeam}`, `${Math.max(a.biggest.sA,a.biggest.sB)}-${Math.min(a.biggest.sA,a.biggest.sB)}, ${a.biggest.year} Wk ${a.biggest.week}`],
      ["Highest combined score", `${highCombo.tA} ${highCombo.sA} &ndash; ${highCombo.sB} ${highCombo.tB}`, `${highCombo.total.toFixed(2)} total, ${highCombo.year} Wk ${highCombo.week}`],
      ["Lowest combined score", `${lowCombo.tA} ${lowCombo.sA} &ndash; ${lowCombo.sB} ${lowCombo.tB}`, `${lowCombo.total.toFixed(2)} total, ${lowCombo.year} Wk ${lowCombo.week}`]
    ]},
    { cat: "Streaks", rows: [
      ["Longest win streak", `${nameFor(a.winStreak.year,a.winStreak.team)} &mdash; ${a.winStreak.len} straight`, `${a.winStreak.year} Weeks ${a.winStreak.start}&ndash;${a.winStreak.end}`],
      ["Longest losing streak", `${nameFor(a.lossStreak.year,a.lossStreak.team)} &mdash; ${a.lossStreak.len} straight`, `${a.lossStreak.year} Weeks ${a.lossStreak.start}&ndash;${a.lossStreak.end}`]
    ]},
    { cat: "Season Records", rows: [
      ["Best regular season", `${a.bestSeason.map(s=>currentTeamName(s.owner)).join(", ")} &mdash; ${a.bestSeason[0].w}-${a.bestSeason[0].l}`, `${a.bestSeason.map(s=>s.year).join(', ')}`],
      ["Highest scoring season", `${currentTeamName(a.highScoreSeason.owner)} &mdash; ${a.highScoreSeason.pf.toFixed(1)} pts`, `${a.highScoreSeason.year}`],
      ["Highest season average", `${currentTeamName(a.bestSeasonAvg.owner)} &mdash; ${a.bestSeasonAvg.avg.toFixed(1)} pts/wk`, `${a.bestSeasonAvg.year}`]
    ]},
    { cat: "Career Records", rows: [
      ["Most championships", `${a.titleLeaders.map(id=>currentTeamName(id)).join(", ")} &mdash; ${a.maxTitles} ring${a.maxTitles===1?'':'s'}`, ``],
      ["Best all-time win%", `${currentTeamName(a.bestPct)} &mdash; ${pctFmt(careerStats()[a.bestPct].w/(careerStats()[a.bestPct].w+careerStats()[a.bestPct].l))}`, ``],
      ["Highest career PPG", a.bestPPG?`${currentTeamName(a.bestPPG.id)} &mdash; ${a.bestPPG.ppg.toFixed(1)} pts/gm`:'&mdash;', `${DATA_YEARS}`]
    ]}
  ];

  return `
    <div class="section-title">${iconSvg('grade')}Superlatives &amp; Awards <span class="sub">league records and leaders, ${DATA_YEARS}</span></div>
    <div class="grid cols-3">
      ${tieCard(ICON_TROPHY, "Most Championships", a.titleLeaders.map(id=>currentTeamName(id)), `${a.maxTitles} ring${a.maxTitles===1?'':'s'} each`)}
      ${card(ICON_STAR, "Best All-Time Win%", currentTeamName(a.bestPct), pctFmt(careerStats()[a.bestPct].w/(careerStats()[a.bestPct].w+careerStats()[a.bestPct].l)))}
      ${card(ICON_CHART, "Highest Career PPG", a.bestPPG?currentTeamName(a.bestPPG.id):'&mdash;', a.bestPPG?`${a.bestPPG.ppg.toFixed(1)} pts/game (${DATA_YEARS})`:'')}
      ${tieCard(ICON_CALENDAR, "Best Regular Season", a.bestSeason.map(s=>currentTeamName(s.owner)), `${a.bestSeason[0].w}-${a.bestSeason[0].l}, ${a.bestSeason.map(s=>s.year).join('/')}`)}
      ${card(ICON_FLAME, "Highest Scoring Season", currentTeamName(a.highScoreSeason.owner), `${a.highScoreSeason.pf.toFixed(1)} points in ${a.highScoreSeason.year}`)}
      ${card(ICON_TARGET, "Highest Season Average Score", currentTeamName(a.bestSeasonAvg.owner), `${a.bestSeasonAvg.avg.toFixed(1)} pts/wk in ${a.bestSeasonAvg.year}`)}
      ${tieCard(ICON_TICKET, "Most Playoff Appearances", a.appearLeaders.map(id=>currentTeamName(id)), `${a.maxAppear} appearances since 2022 each`)}
      ${tieCard(ICON_MEDAL, "Most Playoff Wins", a.playoffWinLeaders.map(id=>currentTeamName(id)), `${a.maxPlayoffWins} win${a.maxPlayoffWins===1?'':'s'} each, real bracket games only`)}
      ${card(ICON_ZIGZAG_UP, "Longest Win Streak", nameFor(a.winStreak.year, a.winStreak.team), `${a.winStreak.len} straight, ${a.winStreak.year} Weeks ${a.winStreak.start}&ndash;${a.winStreak.end}`)}
      ${card(ICON_ZIGZAG_DOWN, "Longest Losing Streak", nameFor(a.lossStreak.year, a.lossStreak.team), `${a.lossStreak.len} straight losses, ${a.lossStreak.year} Weeks ${a.lossStreak.start}&ndash;${a.lossStreak.end}`)}
      ${card(ICON_HAMMER, "Most Lopsided Win", `${nameFor(a.biggest.year,winnerTeam)} over ${nameFor(a.biggest.year,loserTeam)}`, `${Math.max(a.biggest.sA,a.biggest.sB)}-${Math.min(a.biggest.sA,a.biggest.sB)}, ${a.biggest.year} Wk ${a.biggest.week}`)}
      ${card(ICON_TREND, "Most Weeks Above League Average", currentTeamName(a.mostAboveAvg.id), `${a.mostAboveAvg.weeks} weeks, ${DATA_YEARS} combined`)}
      ${card(ICON_ROCKET, "Most Improved", currentTeamName(a.mostImproved.id), `${pctFmt(a.mostImproved.from.pct)} in ${a.mostImproved.from.year} &rarr; ${pctFmt(a.mostImproved.to.pct)} in ${a.mostImproved.to.year}`)}
      ${card(ICON_ARROW_DOWN, "Biggest Decline", currentTeamName(a.biggestDecline.id), `${pctFmt(a.biggestDecline.from.pct)} in ${a.biggestDecline.from.year} &rarr; ${pctFmt(a.biggestDecline.to.pct)} in ${a.biggestDecline.to.year}`)}
    </div>

    <div class="section-title" style="margin-top:36px">Record Book</div>
    ${recordGroups.map((g,gi)=>`
      <details class="record-group" ${gi===0?'open':''}>
        <summary>${g.cat} <span class="expand-glyph">&#9662;</span></summary>
        <div class="card">
          <table>
            <tbody>
              ${g.rows.map(([label,val,ctx])=>`<tr>
                <td style="font-weight:700;white-space:nowrap;vertical-align:top;padding-right:16px;">${label}</td>
                <td>${val}${ctx?` <span class="note">${ctx}</span>`:''}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </details>`).join("")}

    <div class="section-title" style="margin-top:36px">Playoff Points <span class="sub">most points scored and allowed in the winners bracket</span></div>
    ${renderPlayoffPointsHtml()}

    <div class="section-title" style="margin-top:36px">Losers Bracket Points <span class="sub">most points scored and allowed in the losers bracket</span></div>
    ${renderPlayoffPointsHtml('losers')}

    <div class="section-title" style="margin-top:36px">Best &amp; Worst Teams of All Time <span class="sub">every completed team-season, ${FINAL_YEARS}, ranked</span></div>
    ${renderSeasonGradesSection('awards')}

    <div class="section-title" style="margin-top:36px">Win &amp; Loss Profile <span class="sub">average score and margin in wins and in losses</span></div>
    ${renderWinLossProfileHtml()}

    <div class="section-title" style="margin-top:36px">Facing Top Weeks <span class="sub">times played against a player's top-3 started week of the season</span></div>
    ${renderTopWeekFacedHtml()}

    <div class="section-title" style="margin-top:36px">League Leaders by Position <span class="sub">top 5 at a position, by season or career</span></div>
    ${renderLeagueLeadersSectionHtml()}

    <div class="section-title" style="margin-top:36px">Bench Management <span class="sub">points left on the bench, ${DATA_YEARS}</span></div>
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th><th class="num-cell">Actual PF</th><th class="num-cell">Optimal PF</th><th class="num-cell">Left on Bench</th><th class="num-cell">Per Week</th></tr></thead>
      <tbody>
        ${benchPointsLeftByOwner().map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.actual.toFixed(1)}</td>
          <td class="num-cell">${r.optimal.toFixed(1)}</td>
          <td class="num-cell ${r.left>0?'luck-neg':''}">${r.left.toFixed(1)}</td>
          <td class="num-cell">${r.leftPerWeek.toFixed(2)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>

    <div class="footnotes">
      <p>Career PPG, single-season scoring, and weeks-above-average are scoped to ${DATA_YEARS}, the only seasons with weekly and points data on record. Most Improved/Biggest Decline compare only consecutive seasons for the same owner. Playoff appearances and wins are restricted to real bracket qualifiers each year (4 teams in 2022 and 2023, 6 in 2024, 7 in 2025), excluding the non-qualifier consolation ladder. Every award refers to a franchise by its current team name, even if it happened under an older name.</p>
      <p>Record Book covers every all-time single-game and single-season best, ${DATA_YEARS} unless noted.</p>
      <p>Bench Management compares, for every week, what a team actually started to the best lineup it could have set at the same position counts it used that week. Sorted best (least left on the bench) to worst.</p>
    </div>
  `;
}

/* ============ PAGE: DRAFT ============ */

function stripPlayerLabel(s){ return s.replace(/\s*\([^)]*\)\s*$/,'').trim(); }


// One season's worth of draft content -- the Draft Order table plus the
// expandable Full Draft Board -- used inside the single season-filtered
// card so only one year is ever on screen at a time.
function renderDraftYearHtml(year){
  const d = DRAFTS[year];
  if(!d) return `<div class="note">No draft on record for ${year}.</div>`;
  return `
    <div class="card" style="padding:12px 14px;min-width:0">
      <div class="section-title" style="margin:0 0 8px">${year} Draft Order</div>
      <table style="margin-bottom:0">
        <thead><tr><th>Pick</th><th>Team</th></tr></thead>
        <tbody>
          ${d.order.map((id,i)=>`<tr>
            <td style="width:50px"><span class="rank-badge">${i+1}</span></td>
            <td class="team-name">${currentTeamName(id)}</td>
          </tr>`).join("")}
        </tbody>
      </table>
      ${d.picks ? `
        <div class="draft-board-head" data-year="${year}" style="margin-top:10px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--panel-alt,#F1E9D2);border-radius:8px;font-weight:700;font-size:13px;">
          <span>Full Draft Board</span>
          <span class="draft-board-arrow" style="transition:transform .15s">&#9662;</span>
        </div>
        <div id="draftBoard-${year}" style="display:none;margin-top:12px">
          <div class="view-toggle" style="margin-bottom:10px">
            <button type="button" class="toggle-btn active draft-board-view-btn" data-year="${year}" data-view="table">Table</button>
            <button type="button" class="toggle-btn draft-board-view-btn" data-year="${year}" data-view="board">Big Board</button>
          </div>
          <div id="draftBoardContent-${year}">${renderDraftBoard(d.picks)}</div>
        </div>
      ` : `<div class="note" style="margin-top:10px">Pick-by-pick results for ${year} haven't been entered yet. Send over the full draft recap and I'll fill in every round.</div>`}
      ${draftAdpHtml(year)}
    </div>
  `;
}

// Wires the Full Draft Board accordion + Table/Big Board toggle for whichever
// single year is currently showing in #draftYearWrap. Callable both from
// attachPageHandlers (first paint) and after the season selector re-renders.
function wireDraftYearCard(){
  document.querySelectorAll(".draft-board-head").forEach(head=>{
    head.addEventListener("click", ()=>{
      const board = document.getElementById("draftBoard-"+head.dataset.year);
      const arrow = head.querySelector(".draft-board-arrow");
      if(!board) return;
      const isOpen = board.style.display === "block";
      board.style.display = isOpen ? "none" : "block";
      if(arrow) arrow.style.transform = isOpen ? "rotate(0deg)" : "rotate(180deg)";
    });
  });
  document.querySelectorAll(".draft-board-view-btn").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const year = +btn.dataset.year;
      const content = document.getElementById("draftBoardContent-"+year);
      if(!content) return;
      document.querySelectorAll(`.draft-board-view-btn[data-year="${year}"]`).forEach(b=>b.classList.toggle("active", b===btn));
      const d = DRAFTS[year];
      content.innerHTML = btn.dataset.view === "board" ? renderDraftBigBoard(d.picks, d.order) : renderDraftBoard(d.picks);
    });
  });
}

function pageDraftTrades(){
  const years = Object.keys(DRAFTS).map(Number).sort((a,b)=>b-a);
  const defaultYear = years[0];

  return `

    <div id="jump-draft" class="section-title" style="margin-top:20px">${iconSvg('draft')}Draft</div>
    <p class="note" style="margin:-4px 0 14px">Draft pick value, draft skill grades, and every team's draft report now live on the Analytics page.</p>
    <div class="chart-toolbar">
      <span class="note">Season:</span>
      <select id="draftYearSelect">${years.map(y=>`<option value="${y}">${y}</option>`).join("")}</select>
    </div>
    <div id="draftYearWrap">${renderDraftYearHtml(defaultYear)}</div>
    ${draftSlotValueHtml()}
  `;
}

// Points a player scored while actually rostered by a given owner in a given
// year -- resolved via PLAYER_SCORES team rosters (which already reflect
// real trade timing) rather than any explicit date math, so a player who's
// re-traded again later in the same season is automatically only counted
// for the window they were actually on that roster.
// Average PPG at each position (K and D/ST excluded, matching this site's
// existing draft-value convention) across EVERY rostered instance that
// season -- started or benched, any team -- used as the "replacement level"
// a traded player's production gets measured against. Pooling every roster
// slot rather than just starters is deliberate: it's what a typical
// available player at that position actually produces, not what a good
// team's starter produces. Cached per year since it's the same for every
// Raw started points a player scored for a given owner in a given year --
// resolved via PLAYER_SCORES team rosters (which already reflect real trade
// timing), so a player who's re-traded again later in the same season is
// automatically only counted for the window they were actually on that
// roster. Bench weeks don't count toward points, but ARE counted separately
// (benchWeeks) -- a player who never got started for you didn't deliver
// value, but "traded for and never started" is itself worth knowing. Returns
// week-by-week detail too, for drill-down displays.
function playerGameLogForOwner(year, ownerId, playerName){
  const weeks = PLAYER_SCORES[year];
  if(!weeks) return {pts:0, games:0, byWeek:[], benchWeeks:0};
  let pts = 0, benchWeeks = 0;
  const byWeek = [];
  Object.keys(weeks).map(Number).sort((a,b)=>a-b).forEach(wk=>{
    const teams = weeks[wk];
    Object.keys(teams).forEach(teamName=>{
      if(ownerForTeam(year, teamName) !== ownerId) return;
      const p = teams[teamName].find(pl=>pl.name===playerName);
      if(!p || p.pts==null) return;
      if(p.bench){ benchWeeks++; return; }
      pts += p.pts;
      byWeek.push({week:wk, pos:p.pos, pts:p.pts});
    });
  });
  return {pts, games: byWeek.length, byWeek, benchWeeks};
}

// ===== Trade value, in points above replacement (PAR) =====
// A trade is judged on what each side actually got from it versus what it
// gave up, in PAR: a started player-week is worth his points minus that
// week's replacement line at his position (same weekly lines as Player WAR:
// QB12, RB30, WR30, TE12, K12).
//   RECEIVED  -- PAR from the players a team got, counted only while that
//                owner still rosters them, starting the week the trade took
//                effect and running through every later season until he
//                leaves that roster. Started week = PAR (can be negative);
//                benched week = 0 (the lost roster spot is the cost).
//   GIVEN UP  -- PAR from the players a team sent away, counted in every
//                week any other team starts them after the trade, wherever
//                they end up.
//   NET VALUE -- received minus given up. Draft picks are ignored.
// The week a trade took effect comes from the rosters themselves (the first
// week the player shows up with the new owner after sitting with the old
// one); the calendar date is only the fallback.
// 'anywhere' = a player a team gave up keeps counting against it wherever he goes
// (the default); 'receiver' = only while the team that got him still has him.
const TRADE_GIVEN_FOLLOW = 'anywhere';
let _tradeReplCache = {}, _tradeRosterIdx = null;
function tradeWeekRepl(year, wk){
  const key = year+'|'+wk;
  if(_tradeReplCache[key]) return _tradeReplCache[key];
  const teams = (PLAYER_SCORES[year]||{})[wk] || {};
  const pool = {};
  Object.values(teams).forEach(arr=>arr.forEach(p=>{ if(p.pos!=='D/ST' && p.pts!=null) (pool[p.pos]=pool[p.pos]||[]).push(p.pts); }));
  const line = {};
  Object.keys(WAR_CFG.replRank).forEach(pos=>{
    const a = (pool[pos]||[]).slice().sort((x,y)=>y-x);
    line[pos] = a.length ? a[Math.min(WAR_CFG.replRank[pos], a.length)-1] : null;
  });
  return _tradeReplCache[key] = line;
}
function tradeRosterIndex(){
  if(_tradeRosterIdx) return _tradeRosterIdx;
  const by = {};
  Object.keys(PLAYER_SCORES).map(Number).forEach(year=>{
    Object.keys(PLAYER_SCORES[year]).map(Number).forEach(wk=>{
      Object.entries(PLAYER_SCORES[year][wk]).forEach(([team,arr])=>{
        const owner = ownerForTeam(year, team); if(!owner) return;
        arr.forEach(p=>{ (by[p.name]=by[p.name]||[]).push({year, wk, owner, pos:p.pos, pts:p.pts, bench:!!p.bench}); });
      });
    });
  });
  Object.values(by).forEach(a=>a.sort((x,y)=>x.year-y.year||x.wk-y.wk));
  return _tradeRosterIdx = by;
}
function tradeAssetParse(raw){
  const s = String(raw).trim();
  const m = s.match(/^(.+?)\s\([A-Z]{2,4}\s([A-Z\/]+)\)$/);
  if(m) return {name:m[1].trim(), pos:m[2]};
  if(/\b(19|20)\d\d\b.*\b(round|1st|2nd|3rd|\dth)\b/i.test(s) || /^\d{4}\s/.test(s)) return null; // draft pick
  return {name:s.replace(/\s*\([^)]*\)\s*$/,'').trim(), pos:null};
}
function tradeCalendarWeek(t){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t.date||'')) return null;
  const y = t.year, lab = new Date(Date.UTC(y,8,1));
  while(lab.getUTCDay()!==1) lab.setUTCDate(lab.getUTCDate()+1);       // Labor Day
  const kick = new Date(lab); kick.setUTCDate(kick.getUTCDate()+3);      // Thursday after
  const d = new Date(t.date+'T00:00:00Z');
  return Math.max(1, Math.floor((d-kick)/(7*864e5)) + 2);
}
function tradeRowsFor(raw){
  const a = tradeAssetParse(raw); if(!a) return null;
  const rows = (tradeRosterIndex()[a.name]||[]).filter(r=>!a.pos || r.pos===a.pos);
  return {a, rows};
}
function tradeStartWeek(t){
  const found = [];
  [[t.sentA,t.teamB,t.teamA],[t.sentB,t.teamA,t.teamB]].forEach(([list,recv,giver])=>(list||[]).forEach(raw=>{
    const r = tradeRowsFor(raw); if(!r) return;
    for(let i=1;i<r.rows.length;i++){
      const x = r.rows[i], p = r.rows[i-1];
      if(x.year===t.year && p.year===t.year && x.owner===recv && p.owner===giver){ found.push(x.wk); break; }
    }
  }));
  const cal = tradeCalendarWeek(t);
  if(cal!=null){
    const near = found.filter(w=>Math.abs(w-cal)<=2).sort((a,b)=>Math.abs(a-cal)-Math.abs(b-cal));
    return near.length ? near[0] : cal;
  }
  return found.length ? Math.min(...found) : null;
}
const _tradeGradeMemo = new Map();
function gradeTrade(t, opts){
  const maxYear = (opts && opts.maxYear) || 9999;
  const memoKey = maxYear;
  let m = _tradeGradeMemo.get(t); if(!m){ m = {}; _tradeGradeMemo.set(t, m); }
  if(m[memoKey]!==undefined) return m[memoKey];
  if(!PLAYER_SCORES[t.year]) return m[memoKey] = null;
  const startWk = tradeStartWeek(t);
  if(startWk==null) return m[memoKey] = null;
  const startKey = t.year*100 + startWk;
  function side(received, giver, recvOwner, partnerOwner){
    // received: assets this owner got; giver: assets this owner sent away
    const recv = {par:0, games:0, bench:0, rows:[]}, gave = {par:0, games:0, rows:[]};
    const recvDetails = [], gaveDetails = [];
    received.forEach(raw=>{
      const r = tradeRowsFor(raw); if(!r) return;
      const d = {name:r.a.name, par:0, games:0, bench:0, byWeek:[]};
      let on = false;
      for(const x of r.rows){
        if(x.year>maxYear) break;
        if(x.year*100+x.wk < startKey) continue;
        if(x.owner!==recvOwner){ if(on) break; else continue; }
        on = true;
        if(x.pts==null) continue;
        const line = tradeWeekRepl(x.year, x.wk)[x.pos];
        if(x.bench){ d.bench++; d.byWeek.push({year:x.year, week:x.wk, pos:x.pos, pts:x.pts, par:0, bench:true}); continue; }
        if(line==null) continue;
        const par = x.pts - line;
        d.par += par; d.games++; d.byWeek.push({year:x.year, week:x.wk, pos:x.pos, pts:x.pts, par, bench:false});
      }
      recv.par += d.par; recv.games += d.games; recv.bench += d.bench; recvDetails.push(d);
    });
    giver.forEach(raw=>{
      const r = tradeRowsFor(raw); if(!r) return;
      const d = {name:r.a.name, par:0, games:0, byWeek:[]};
      for(const x of r.rows){
        if(x.year>maxYear) break;
        if(x.year*100+x.wk < startKey) continue;
        if(x.owner===recvOwner || x.bench || x.pts==null) continue;
        if(TRADE_GIVEN_FOLLOW==='receiver' && x.owner!==partnerOwner) break;
        const line = tradeWeekRepl(x.year, x.wk)[x.pos]; if(line==null) continue;
        const par = x.pts - line;
        d.par += par; d.games++; d.byWeek.push({year:x.year, week:x.wk, pos:x.pos, pts:x.pts, par, owner:x.owner});
      }
      gave.par += d.par; gave.games += d.games; gaveDetails.push(d);
    });
    return {recv, gave, recvDetails, gaveDetails, net: recv.par - gave.par};
  }
  const A = side(t.sentB||[], t.sentA||[], t.teamA, t.teamB), B = side(t.sentA||[], t.sentB||[], t.teamB, t.teamA);
  const live = currentSeasonInProgressYear();
  const out = {
    startYear:t.year, startWeek:startWk, inProgress: live!=null && t.year===live,
    aRecvPar:A.recv.par, aRecvGames:A.recv.games, aBenchWeeks:A.recv.bench, aGivenPar:A.gave.par, aGivenGames:A.gave.games, aNet:A.net,
    bRecvPar:B.recv.par, bRecvGames:B.recv.games, bBenchWeeks:B.recv.bench, bGivenPar:B.gave.par, bGivenGames:B.gave.games, bNet:B.net,
    aDetails:A.recvDetails, aGaveDetails:A.gaveDetails, bDetails:B.recvDetails, bGaveDetails:B.gaveDetails,
    aDiff:A.net, bDiff:B.net, margin: Math.abs(A.net-B.net)
  };
  return m[memoKey] = out;
}

// One team's whole trade history (optionally limited to some seasons of trades --
// pass null for all of them). Totals first, then rates, so the columns can't
// disagree with each other.
function teamTradeSummary(owner, yearsFilter){
  let trades=0, recvPar=0, recvGames=0, gavePar=0, gaveGames=0, benchWeeks=0, inProgress=0;
  TRADES.forEach(t=>{
    if(yearsFilter && !yearsFilter.includes(t.year)) return;
    if(t.teamA!==owner && t.teamB!==owner) return;
    const g = gradeTrade(t);
    if(!g) return;
    trades++;
    const isA = t.teamA===owner;
    recvPar += isA ? g.aRecvPar : g.bRecvPar;   recvGames += isA ? g.aRecvGames : g.bRecvGames;
    gavePar += isA ? g.aGivenPar : g.bGivenPar; gaveGames += isA ? g.aGivenGames : g.bGivenGames;
    benchWeeks += isA ? g.aBenchWeeks : g.bBenchWeeks;
    if(g.inProgress) inProgress++;
  });
  const net = recvPar - gavePar;
  return {
    owner, trades, inProgress, recvPar, gavePar, recvGames, gaveGames,
    valuePerGame: recvGames ? recvPar/recvGames : 0, givenRate: gaveGames ? gavePar/gaveGames : 0,
    netValue: net, netPerTrade: trades ? net/trades : 0, benchWeeks,
    startedPtsGained: recvPar, givenPts: gavePar, givenGames: gaveGames, gainedGames: recvGames
  };
}
// Every graded trade, one row per side (so "best" and "worst" can both be read
// off the same list).
function tradeSideRows(){
  const rows = [];
  TRADES.forEach(t=>{
    const g = gradeTrade(t); if(!g) return;
    [[t.teamA, t.teamB, g.aNet, g.aRecvPar, g.aGivenPar, t.sentB, t.sentA, g.aRecvGames, g.aGivenGames],
     [t.teamB, t.teamA, g.bNet, g.bRecvPar, g.bGivenPar, t.sentA, t.sentB, g.bRecvGames, g.bGivenGames]].forEach(([owner, partner, net, rp, gp, got, gave, rg, gg])=>{
      rows.push({t, owner, partner, net, recvPar:rp, gavePar:gp, got, gave, recvGames:rg, gaveGames:gg, inProgress:g.inProgress});
    });
  });
  return rows;
}

/* ============ TRADE FINDER (build-your-own trade query) ============ */

// One row per trade with its grade folded in. aValuePerGame/bValuePerGame
// and diff can be null when PLAYER_SCORES has no weekly data for that year
// yet (gradeTrade returns null) -- the finder treats that as "ungraded",
// never as zero, so a brand-new trade never looks like a dead-even one.
function tradeFinderRows(){
  return TRADES.map(t=>{
    const g = gradeTrade(t);
    return {
      year:t.year, date:t.date||null,
      ownerA:t.teamA, ownerB:t.teamB,
      teamA:currentTeamName(t.teamA), teamB:currentTeamName(t.teamB),
      sentA:t.sentA||[], sentB:t.sentB||[],
      aValuePerGame: g ? g.aNet : null,
      bValuePerGame: g ? g.bNet : null,
      diff: g ? g.aNet - g.bNet : null,
      note: t.note||null
    };
  });
}

function filterTradeFinderRows(rows, f){
  f = f || {};
  const num = v => (v===null || v===undefined || v==="") ? null : Number(v);
  const yearFrom = num(f.yearFrom), yearTo = num(f.yearTo), minAbsDiff = num(f.minAbsDiff);
  const playerQuery = (f.player||"").trim().toLowerCase();
  return rows.filter(r=>{
    if(yearFrom!=null && r.year<yearFrom) return false;
    if(yearTo!=null && r.year>yearTo) return false;
    if(f.team && f.team!=="any" && r.ownerA!==f.team && r.ownerB!==f.team) return false;
    if(playerQuery){
      const hay = r.sentA.concat(r.sentB).join(" | ").toLowerCase();
      if(!hay.includes(playerQuery)) return false;
    }
    if(minAbsDiff!=null && (r.diff==null || Math.abs(r.diff)<minAbsDiff)) return false;
    return true;
  }).sort((a,b)=> (b.date||String(b.year)).localeCompare(a.date||String(a.year)));
}

function renderTradeFinderTable(rows){
  if(!rows.length) return '<p class="note">No trades match these filters.</p>';
  return `
    <table class="sortable table-compact">
      <thead><tr>
        <th>Date</th><th>Team A</th><th>Sent by A</th><th>Team B</th><th>Sent by B</th>
        <th>A Net PAR</th><th>B Net PAR</th><th>Diff (A&minus;B)</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td>${r.date||r.year}</td>
          <td>${r.teamA}</td>
          <td>${r.sentA.join(", ")}</td>
          <td>${r.teamB}</td>
          <td>${r.sentB.join(", ")}</td>
          <td>${r.aValuePerGame!=null ? r.aValuePerGame.toFixed(2) : '&mdash;'}</td>
          <td>${r.bValuePerGame!=null ? r.bValuePerGame.toFixed(2) : '&mdash;'}</td>
          <td>${r.diff!=null ? (r.diff>=0?'+':'')+r.diff.toFixed(2) : '&mdash;'}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  `;
}

// Standalone Trades page. TRADES is a flat array of {year, date, teamA,
// teamB, sentA, sentB, note?} -- teamA/teamB are owner ids, sentA is what
// teamA sent away (i.e. what teamB received), sentB is the reverse.
function computeTeamTradeLeaderboard(){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  return owners.map(id=>teamTradeSummary(id, null)).filter(r=>r.trades>0).sort((a,b)=>b.netValue-a.netValue);
}

// Trade Grades: points since the trade, with each traded player's production
// BEFORE the trade counted as part of what he was worth at the time. This is a
// redraft league, so no dynasty value is involved -- only started points above
// replacement (PAR) from gradeTrade().
//   An asset's worth = PAR he scored for the team that got him after the trade
//   (while that team kept him, started weeks only) + TRADE_PRE_WEIGHT x the PAR
//   he had already scored that same season before the trade.
//   GAVE UP = worth of the players a team sent away. A star who had been
//   carrying a roster costs more to give away than one who was already cold,
//   and a player who was cold before and booms after the deal shows up on the
//   "after" side.
//   GOT = worth of the players a team received, same formula.
//   NET = GOT - GAVE UP, so one side's Net is the other's with the sign flipped.
// Pre-trade weeks are the same season's started weeks before the week the
// trade took effect (earlier seasons don't count in redraft). Picks are ignored.
const TRADE_PRE_WEIGHT = 0.5;
function tradePrePar(raw, year, startWk){
  const r = tradeRowsFor(raw); if(!r) return 0;
  let par = 0;
  for(const x of r.rows){
    if(x.year<year) continue;
    if(x.year>year || x.wk>=startWk) break;
    if(x.bench || x.pts==null) continue;
    const line = tradeWeekRepl(x.year, x.wk)[x.pos]; if(line==null) continue;
    par += x.pts - line;
  }
  return par;
}
function gradeTradeByPoints(t){
  const g = gradeTrade(t); if(!g) return null;
  const preA = (t.sentA||[]).reduce((n,raw)=>n+tradePrePar(raw,t.year,g.startWeek),0);
  const preB = (t.sentB||[]).reduce((n,raw)=>n+tradePrePar(raw,t.year,g.startWeek),0);
  // A sent sentA (now producing bRecvPar for B) and got sentB (producing aRecvPar for A)
  const aGave = g.bRecvPar + TRADE_PRE_WEIGHT*preA, aGot = g.aRecvPar + TRADE_PRE_WEIGHT*preB;
  return {
    aGot, aGave, aNet:aGot - aGave,
    bGot:aGave, bGave:aGot, bNet:aGave - aGot,
    startWeek:g.startWeek, inProgress:g.inProgress
  };
}


function median(values){
  if(!values.length) return 0;
  const sorted = values.slice().sort((a,b)=>a-b);
  const mid = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
}
// GM Risk Archetype -- a two-axis personality read on each owner's
// transaction history, built entirely from picks and trades already on
// file. Axis one is Draft Risk: the standard deviation of an owner's own
// draft-pick value-over-baseline (allDraftPicksWithValue, pooled 2024-25)
// -- a high spread means a mix of real hits and real misses (swinging for
// upside), a low spread means picks that mostly landed near expectation
// either way. Axis two is Trade Activity: how many trades an owner's made
// relative to the league median. Both axes split at the league's own
// median, not a fixed number, so the labels are always relative to this
// league's actual spread rather than an arbitrary threshold.
function gmRiskArchetypeByOwner(){
  const picks = allDraftPicksWithValue();
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const draftStdevByOwner = {};
  owners.forEach(owner=>{
    const vals = picks.filter(p=>p.teamOwner===owner).map(p=>p.value);
    if(!vals.length){ draftStdevByOwner[owner] = null; return; }
    const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
    const variance = vals.reduce((a,b)=>a+(b-mean)*(b-mean),0)/vals.length;
    draftStdevByOwner[owner] = Math.sqrt(variance);
  });
  const tradeCountByOwner = {};
  owners.forEach(o=>{ tradeCountByOwner[o]=0; });
  TRADES.forEach(t=>{
    if(tradeCountByOwner[t.teamA]!=null) tradeCountByOwner[t.teamA]++;
    if(tradeCountByOwner[t.teamB]!=null) tradeCountByOwner[t.teamB]++;
  });
  const validOwners = owners.filter(o=>draftStdevByOwner[o]!=null);
  const medianStdev = median(validOwners.map(o=>draftStdevByOwner[o]));
  const medianTrades = median(owners.map(o=>tradeCountByOwner[o]));
  const archetypeLabel = (highVar, highTrade) => {
    if(highVar && highTrade) return {label:"Boom/Bust Gambler", blurb:"Swings big on draft day and keeps dealing -- high-variance picks, high trade volume."};
    if(highVar && !highTrade) return {label:"All-In Believer", blurb:"Takes the swings on draft day, then holds -- lets the picks play out instead of flipping them."};
    if(!highVar && highTrade) return {label:"Active Builder", blurb:"Drafts close to expectation every round, then does the real team-building through trades."};
    return {label:"Steady Hand", blurb:"Safe picks, roster mostly left alone -- sets it on draft day and rarely touches it again."};
  };
  return validOwners.map(owner=>{
    const stdev = draftStdevByOwner[owner];
    const trades = tradeCountByOwner[owner];
    const highVar = stdev >= medianStdev;
    const highTrade = trades >= medianTrades;
    const {label, blurb} = archetypeLabel(highVar, highTrade);
    return {owner, stdev, trades, archetype: label, blurb, highVar, highTrade};
  }).sort((a,b)=>b.stdev-a.stdev);
}
function renderGMRiskArchetypeHtml(){
  const rows = gmRiskArchetypeByOwner();
  if(!rows.length) return `<p class="note">Not enough draft history to profile yet.</p>`;
  return `
    <div class="grid cols-2">
      ${rows.map(r=>`<div class="card" style="padding:10px 12px">
        <div class="team-name" style="margin-bottom:2px">${currentTeamName(r.owner)}</div>
        <div style="font-weight:700;color:var(--gold-deep);margin-bottom:4px">${r.archetype}</div>
        <div class="note" style="font-size:12px;margin-bottom:6px">${r.blurb}</div>
        <div class="note" style="font-size:11px">Draft Risk (pick value spread): ${r.stdev.toFixed(1)} &middot; Trades made: ${r.trades}</div>
      </div>`).join("")}
    </div>
  `;
}

function renderTradeValueGradeHtml(){
  const graded = TRADES.map(t=>{
    const g = gradeTradeByPoints(t);
    if(!g) return null;
    const aWon = g.aNet >= g.bNet;
    const w = aWon ? {o:t.teamA, recv:g.aGot, gave:g.aGave, net:g.aNet} : {o:t.teamB, recv:g.bGot, gave:g.bGave, net:g.bNet};
    const l = aWon ? {o:t.teamB, recv:g.bGot, gave:g.bGave, net:g.bNet} : {o:t.teamA, recv:g.aGot, gave:g.aGave, net:g.aNet};
    return {t, w, l, margin:Math.abs(g.aNet-g.bNet), inProgress:g.inProgress};
  }).filter(Boolean).sort((a,b)=>String(b.t.date||b.t.year).localeCompare(String(a.t.date||a.t.year)));
  if(!graded.length) return `<p class="note">No trades with weekly scoring on file yet.</p>`;
  const sg = v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
  const cell = (v,cls)=>`<td class="num-cell ${cls||''}">${v.toFixed(1)}</td>`;
  return `
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead><tr>
        <th>Date</th><th>Winner</th>
        <th class="num-cell" data-tip="Worth of the players the winner received: started points above replacement they scored for it after the trade, plus ${TRADE_PRE_WEIGHT} x what they had scored that season before the trade.">Got</th>
        <th class="num-cell" data-tip="Worth of the players the winner sent away: started points above replacement they scored for their new team after the trade, plus ${TRADE_PRE_WEIGHT} x what they had scored that season before the trade.">Gave Up</th>
        <th class="num-cell">Net</th>
        <th>Other Side</th>
        <th class="num-cell">Got</th><th class="num-cell">Gave Up</th><th class="num-cell">Net</th>
        <th class="num-cell" data-tip="Winner's Net minus the other side's Net.">Margin</th>
      </tr></thead>
      <tbody>
        ${graded.map((g,i)=>`<tr${i>=10?' class="tg-extra" style="display:none"':''}>
          <td>${g.t.date||g.t.year}${g.inProgress?' <span class="note" data-tip="This trade happened this season and is still being graded.">*</span>':''}</td>
          <td class="team-name">${currentTeamName(g.w.o)}</td>
          ${cell(g.w.recv)}${cell(g.w.gave)}<td class="num-cell ${g.w.net>0?'luck-pos':g.w.net<0?'luck-neg':''}" style="font-weight:700">${sg(g.w.net)}</td>
          <td class="team-name">${currentTeamName(g.l.o)}</td>
          ${cell(g.l.recv)}${cell(g.l.gave)}<td class="num-cell ${g.l.net>0?'luck-pos':g.l.net<0?'luck-neg':''}">${sg(g.l.net)}</td>
          <td class="num-cell">${g.margin.toFixed(1)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
    ${graded.length>10?`<p style="margin:8px 0 0"><button type="button" class="toggle-btn" onclick="const x=document.querySelectorAll('.tg-extra'),h=x[0].style.display==='none';x.forEach(r=>r.style.display=h?'':'none');this.textContent=h?'Show only the 10 most recent':'Show all ${graded.length} trades'">Show all ${graded.length} trades</button></p>`:''}
  `;
}

function renderTeamTradeLeaderboardHtml(){
  const rows = computeTeamTradeLeaderboard();
  if(!rows.length) return `<p class="note">No graded trades yet.</p>`;
  const sg = v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
  return `
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead><tr>
        <th>Team</th>
        <th class="num-cell" data-tip="Trades this team was part of that can be graded.">Trades</th>
        <th class="num-cell" data-tip="Points above replacement from every player this team got, counted only while it kept him on its roster. Started weeks only; a benched week is 0.">PAR Received</th>
        <th class="num-cell" data-tip="Points above replacement from every player this team sent away, counted whenever any other team started him after the trade.">PAR Given Up</th>
        <th class="num-cell" data-tip="PAR Received minus PAR Given Up, summed over every trade. Positive means the team came out ahead.">Net Value</th>
        <th class="num-cell" data-tip="Net Value divided by trades.">Net / Trade</th>
        <th class="num-cell" data-tip="Started games from the players this team got, and started games from the players it gave up.">Games In / Out</th>
        <th class="num-cell" data-tip="Weeks a player this team traded for sat on its bench.">Benched Wks</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}${r.inProgress?` <span class="note" data-tip="${r.inProgress} of these trades happened this season and are still being graded.">*</span>`:''}</td>
          <td class="num-cell">${r.trades}</td>
          <td class="num-cell">${r.recvPar.toFixed(1)}</td>
          <td class="num-cell">${r.gavePar.toFixed(1)}</td>
          <td class="num-cell ${r.netValue>0?'luck-pos':r.netValue<0?'luck-neg':''}" style="font-weight:700">${sg(r.netValue)}</td>
          <td class="num-cell ${r.netPerTrade>0?'luck-pos':r.netPerTrade<0?'luck-neg':''}">${sg(r.netPerTrade)}</td>
          <td class="num-cell">${r.gainedGames} / ${r.givenGames}</td>
          <td class="num-cell ${r.benchWeeks>0?'luck-neg':''}">${r.benchWeeks}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
    <p class="note" data-keep="1" style="margin-top:6px">* includes trades from the season in progress, which keep updating weekly.</p>
  `;
}

// Best and worst single sides of any trade, by Net Value. Top 10 shown, the rest
// behind "Show all".
window.tradeShowAll = function(btn){
  const t = btn.parentNode.querySelector('table'); if(!t) return;
  const open = t.classList.toggle('show-all');
  btn.textContent = open ? 'Show top 10' : 'Show all';
};
function renderBestWorstTradesHtml(){
  const rows = tradeSideRows();
  if(!rows.length) return '';
  const sg = v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
  const mk = (list,title)=>`
    <div>
      <div class="note" style="font-weight:700;margin-bottom:6px">${title}</div>
      <div class="table-wrap"><table class="table-compact bw-trades">
        <thead><tr><th class="num-cell">#</th><th>Team</th><th>Date</th><th>Got</th><th>Gave</th><th class="num-cell" data-tip="PAR received minus PAR given up for this side of the trade.">Net</th></tr></thead>
        <tbody>${list.map((r,i)=>`<tr class="${i>=10?'bw-extra':''}"><td class="num-cell">${i+1}</td><td class="team-name">${currentTeamName(r.owner)}</td><td>${r.t.date||r.t.year}${r.inProgress?' *':''}</td><td style="font-size:12px">${r.got.map(stripPlayerLabel).join(', ')}</td><td style="font-size:12px">${r.gave.map(stripPlayerLabel).join(', ')}</td><td class="num-cell ${r.net>0?'luck-pos':'luck-neg'}" style="font-weight:700">${sg(r.net)}</td></tr>`).join('')}</tbody>
      </table></div>
      ${list.length>10?`<button class="toggle-btn" style="margin-top:6px" onclick="tradeShowAll(this)">Show all</button>`:''}
    </div>`;
  const best = rows.slice().sort((a,b)=>b.net-a.net), worst = rows.slice().sort((a,b)=>a.net-b.net);
  return `<div class="grid cols-2">${mk(best,'Best trades')}${mk(worst,'Worst trades')}</div>
    <p class="note" data-keep="1" style="margin-top:6px">One row per team per trade, ranked on Net Value in PAR. The single best and worst earn the Best Trade and Worst Trade trophies (finished seasons only). * = season in progress.</p>`;
}

function renderTradeLeaderboardHtml(year){
  const yearTrades = TRADES.filter(t=>t.year===year);
  const graded = yearTrades.map(t=>{
    const grade = gradeTrade(t);
    if(!grade) return null;
    const aWon = grade.aNet >= grade.bNet;
    return {
      t, margin: Math.abs(grade.aNet-grade.bNet),
      winner: aWon ? t.teamA : t.teamB, winnerDiff: aWon ? grade.aNet : grade.bNet,
      loser: aWon ? t.teamB : t.teamA, loserDiff: aWon ? grade.bDiff : grade.aDiff
    };
  }).filter(Boolean).sort((a,b)=>b.margin-a.margin);
  if(!graded.length){
    return `<p class="note">No graded trades for ${year} yet.</p>`;
  }
  // Not marked "sortable" on purpose: it's already ordered best-trade-to-
  // closest, and each row toggles an inline detail row directly below it --
  // the site's generic makeSortable() re-appends every tbody row by parsed
  // cell text on a header click, which would scramble those inline detail
  // rows away from the row they belong to. Simplest fix is just not to wire
  // this particular table up as sortable.
  return `
    <p class="note" style="margin-bottom:8px">Click a trade to see who was involved.</p>
    <div class="table-wrap">
    <table>
      <thead><tr><th>Date</th><th>Winner</th><th class="num-cell">Winner</th><th>Loser</th><th class="num-cell">Loser</th><th class="num-cell">Margin</th></tr></thead>
      <tbody>
        ${graded.map((g,i)=>`<tr style="cursor:pointer;" onclick="
          const row=document.getElementById('tldetail-${year}-${i}');
          const open=row.style.display==='table-row';
          document.querySelectorAll('.tl-detail-row').forEach(el=>{ el.style.display='none'; });
          row.style.display = open ? 'none' : 'table-row';
        ">
          <td>${g.t.date}</td>
          <td class="team-name">${currentTeamName(g.winner)}</td>
          <td class="num-cell luck-pos">${g.winnerDiff>0?'+':''}${g.winnerDiff.toFixed(1)}</td>
          <td class="team-name">${currentTeamName(g.loser)}</td>
          <td class="num-cell luck-neg">${g.loserDiff>0?'+':''}${g.loserDiff.toFixed(1)}</td>
          <td class="num-cell">${g.margin.toFixed(1)}</td>
        </tr>
        <tr class="tl-detail-row" id="tldetail-${year}-${i}" style="display:none;">
          <td colspan="6" style="background:var(--panel2);font-size:13px;line-height:1.6;padding:10px 14px;">
            <div><b>${currentTeamName(g.t.teamA)}</b> got ${g.t.sentB.join(", ")}</div>
            <div><b>${currentTeamName(g.t.teamB)}</b> got ${g.t.sentA.join(", ")}</div>
          </td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}



function renderTradePickerOptionsHtml(year){
  const sorted = [...TRADES].sort((a,b)=> new Date(b.date) - new Date(a.date));
  return sorted.map((t,i)=>({t,i})).filter(x=>x.t.year===year)
    .map(x=>`<option value="${x.i}">${x.t.date} &mdash; ${currentTeamName(x.t.teamA)} vs ${currentTeamName(x.t.teamB)}</option>`).join("");
}

// Trade Network: a circular diagram of every owner, with a line between any
// pair that's traded with each other -- line thickness/opacity scale with
// how many times that pair has traded, so heavy trading partners stand out
// at a glance against pairs that have never dealt. Full team names sit
// outside each node, anchored left/right/center based on which side of the
// circle they're on so the text reads outward rather than overlapping.
function renderTradeNetworkSvg(){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const pairCounts = {};
  TRADES.forEach(t=>{
    const key = [t.teamA,t.teamB].sort().join("|");
    pairCounts[key] = (pairCounts[key]||0)+1;
  });
  const maxCount = Math.max(1, ...Object.values(pairCounts));
  const n = ids.length;
  const size = 640, cx = size/2, cy = size/2, r = 190, labelR = r + 16;
  const pos = {}, labelPos = {};
  ids.forEach((id,i)=>{
    const angle = (i/n)*2*Math.PI - Math.PI/2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    pos[id] = { x: cx + r*cos, y: cy + r*sin };
    let anchor = 'middle', dy = 0;
    if(cos > 0.2) anchor = 'start';
    else if(cos < -0.2) anchor = 'end';
    else dy = sin > 0 ? 14 : -6;
    labelPos[id] = { x: cx + labelR*cos, y: cy + labelR*sin + dy, anchor };
  });
  const lines = Object.keys(pairCounts).map(key=>{
    const [a,b] = key.split("|");
    if(!pos[a] || !pos[b]) return '';
    const count = pairCounts[key];
    const width = 1 + (count/maxCount)*5;
    const opacity = 0.25 + (count/maxCount)*0.6;
    return `<line x1="${pos[a].x}" y1="${pos[a].y}" x2="${pos[b].x}" y2="${pos[b].y}" stroke="#8F6B0D" stroke-width="${width.toFixed(2)}" opacity="${opacity.toFixed(2)}"><title>${currentTeamName(a)} \u2194 ${currentTeamName(b)}: ${count} trade${count===1?'':'s'}</title></line>`;
  }).join("");
  const nodes = ids.map(id=>{
    const p = pos[id], lp = labelPos[id];
    const name = currentTeamName(id);
    return `<g><circle cx="${p.x}" cy="${p.y}" r="7" fill="${ownerColor(id)}" stroke="var(--panel)" stroke-width="2"><title>${name}</title></circle>
      <text x="${lp.x}" y="${lp.y}" text-anchor="${lp.anchor}" font-size="12" font-weight="700" fill="var(--text)">${name}</text></g>`;
  }).join("");
  return `<svg class="trade-network-svg" viewBox="0 0 ${size} ${size}" style="width:100%;max-width:680px;display:block;margin:0 auto">${lines}${nodes}</svg>`;
}

// ============ TRADE CALCULATOR ============
// A homegrown version of the dynasty-style trade calculators (FantasyCalc,
// DraftSharks, RotoTrade, FantasyCouch) built from this league's own box
// scores instead of an outside site's rankings -- this is a static, offline
// file with no live feed to a projections or ADP service, and this private
// ESPN league doesn't publish its own, so there's no real "projected points"
// or "expert ranking" input available to plug in. Draft picks are left out
// entirely -- this league's bylaws don't allow trading them, only players.
//
// Three inputs feed a player's value, meant as in-house stand-ins for the
// things a real dynasty calculator uses (recent performance, scarcity, and
// how good they are relative to their own position):
//   1. Trend-weighted PPG -- this season's games, but the most recent game
//      counts up to 2x as much as the earliest one (a straight-line ramp).
//      This is the "potential/projection" stand-in: a player heating up
//      over the last few weeks scores higher here than his season average
//      would suggest, and a player fading does the opposite.
//   2. Dynamic positional scarcity -- instead of a fixed QB/RB/WR/TE weight,
//      this is recomputed from the league's own rosters: how much the top-3
//      players at a position are outscoring that position's 12th-best
//      (replacement level, matching a 12-team league), normalized so WR --
//      the deepest, highest-volume position -- is the 1.0 baseline. A
//      position with a huge gap between its stars and its replacement level
//      (usually TE) gets weighted up; a position where even the 12th option
//      is close to the elites (usually QB, since streaming works) gets
//      weighted down. This replaces a hardcoded position table with
//      something that moves if the league's own scoring does.
//   3. Value over positional average -- how far above or below that
//      position's own mean trend-PPG this player sits, as a percentage
//      (scoring exactly at average is a 1.0x multiplier; double the
//      average is roughly 2.0x; half of it is roughly 0.5x, floored so a
//      deep bench piece never hits zero). This is the "above their
//      position's average" input: two players at the same position with
//      the same raw PPG already get the same credit from input #1, so this
//      is really about separating a true WR1 from a replacement-level
//      option in magnitude, not just rank order.
// K/D-ST carry no trade value, matching this site's existing draft-value
// convention.
const TRADE_CALC_REPLACEMENT_RANK = 12; // "position's 12th man" = replacement level, 12-team league
const TRADE_CALC_DEEP_BENCH_RANK = 24; // "two rostered bodies per team" = closest proxy this site has for waiver-wire depth
const TRADE_CALC_SCARCITY_BASELINE_POS = 'WR'; // deepest position = 1.0x anchor

// This season's trend-weighted per-game rate for one player, regardless of
// which team they're rostered on that week (so a mid-season trade doesn't
// break the lookup). Falls back a year at a time if they haven't played yet
// this season. Weight ramps linearly from 1x on the earliest game played to
// 2x on the most recent, so recent form counts for more than a flat average.
// `asOfYear`, when given, pins this to "as it stood at the end of that
// season" -- only that year and earlier are considered (so a 2024 grade
// never leaks in a player's 2025/2026 production), falling back a year at a
// time same as the live lookup. Omitted (the default, used everywhere except
// a frozen past-season grade), it looks at every year on file, i.e. today.
// A benched week logged at exactly 0.0 points is this dataset's signature
// for "did not play" (bye, inactive, injured) rather than a real scoreless
// outing -- a started player can legitimately bomb to a low number, but a
// bench slot only reads 0.0 when nothing happened at all. Counting those
// weeks as real production is what crushes a genuinely good player's rate
// the moment they land on IR, so they're left out of the log entirely
// (treated as no data, same as a week the player has no row for).
//
// Early in a season (or coming back from the kind of absence that just got
// excluded above), a handful of games is a noisy way to judge a player --
// one monster week or one zero swings the whole rate. Below
// STABILIZATION_GAMES games this year, this blends in a track record built
// from EVERY prior season with data for this player (2025 and 2024 both,
// not just the single year right before this one) as a stabilizing prior --
// a read on the player's real talent/potential, not just what's happened
// in a small current sample. Within that track record, a more recent prior
// season still counts for more than an older one (2025 outweighs 2024), and
// the whole prior-seasons blend's influence fades out smoothly as real
// current-season games accumulate.
const STABILIZATION_GAMES = 6;
function trendWeightedRate(name, asOfYear){
  const allYears = Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>b-a);
  const years = asOfYear!=null ? allYears.filter(y=>y<=asOfYear) : allYears;
  for(let i=0;i<years.length;i++){
    const year = years[i];
    const weeks = PLAYER_SCORES[year];
    const weekNums = Object.keys(weeks).map(Number).sort((a,b)=>a-b);
    const log = [];
    weekNums.forEach(wk=>{
      Object.values(weeks[wk]).forEach(roster=>{
        roster.forEach(p=>{ if(p.name===name && !(p.bench && p.pts===0) && !(year===allYears[0] && p.pts===0 && isOnByeWeek(year, wk, name))) log.push(p.pts); });
      });
    });
    if(log.length){
      const n = log.length;
      let wsum=0, psum=0;
      log.forEach((pts,idx)=>{
        const w = n>1 ? 1 + idx/(n-1) : 1;
        wsum += w; psum += w*pts;
      });
      const currentRate = psum/wsum;
      if(n >= STABILIZATION_GAMES) return {ppg: currentRate, games:n, year};
      const priorRates = years.slice(i+1)
        .map(y=>trendWeightedRate(name, y))
        .filter(r=>r.games);
      if(priorRates.length){
        const pn = priorRates.length;
        let pwsum=0, ppsum=0;
        priorRates.forEach((r,idx)=>{
          const w = pn>1 ? 2 - idx/(pn-1) : 1; // idx 0 = most recent prior season = 2x, oldest = 1x
          pwsum += w; ppsum += w*r.ppg;
        });
        const priorRate = ppsum/pwsum;
        const w = n/STABILIZATION_GAMES;
        return {ppg: w*currentRate + (1-w)*priorRate, games:n, year};
      }
      return {ppg: currentRate, games:n, year};
    }
  }
  return {ppg:0, games:0, year:null};
}

// Every player at a position who's shown up on a roster that season, ranked
// by trend-weighted PPG -- the field a player's positional rank, average,
// and scarcity are all measured against. `asOfYear` pins both the roster
// pool (who counted as "at this position" that year) and each player's rate
// to that season; omitted, it's today's live pool (the latest year on
// file). Cached per position+asOfYear per page view (cleared whenever Trade
// Calculator re-renders from scratch) since this gets called repeatedly for
// the same position while building roster lists and recomputing scarcity.
let _leaguePositionRankingCache = {};
function leaguePositionRanking(pos, asOfYear){
  const cacheKey = pos+'|'+(asOfYear!=null?asOfYear:'live');
  if(_leaguePositionRankingCache[cacheKey]) return _leaguePositionRankingCache[cacheKey];
  const year = asOfYear!=null ? asOfYear : Math.max(...Object.keys(PLAYER_SCORES).map(Number));
  const weeks = PLAYER_SCORES[year] || {};
  const seen = new Set();
  Object.values(weeks).forEach(teams=>{
    Object.values(teams).forEach(roster=>{
      roster.forEach(p=>{ if(p.pos===pos) seen.add(p.name); });
    });
  });
  const ranked = [...seen].map(name=>({name, rate:trendWeightedRate(name, asOfYear).ppg})).sort((a,b)=>b.rate-a.rate);
  const rankByName = {};
  ranked.forEach((r,i)=>{ rankByName[r.name] = i+1; });
  const result = {ranked, rankByName, total: ranked.length};
  _leaguePositionRankingCache[cacheKey] = result;
  return result;
}

// That position's own mean trend-PPG across every rostered player at it.
function positionAverageRate(pos, asOfYear){
  const {ranked} = leaguePositionRanking(pos, asOfYear);
  if(!ranked.length) return 0;
  return ranked.reduce((a,r)=>a+r.rate,0) / ranked.length;
}

// How deep the waiver pool actually runs at this position, blended into a
// single "effective replacement rate." PLAYER_SCORES only has stats for
// rostered players, so true free agents aren't visible to this site --
// rank 24 ("two rostered bodies per team") is the best available stand-in
// for what's left on waivers once a position's 12 starters are accounted
// for. Averaging rank 12 with rank 24 pulls the effective replacement level
// down at positions where talent falls off a cliff past the starters
// (thin waivers, more scarcity), and leaves it close to the rank-12 number
// at positions that stay flat (deep waivers, less scarcity).
function positionEffectiveReplacementRate(pos, asOfYear){
  const {ranked} = leaguePositionRanking(pos, asOfYear);
  if(!ranked.length) return 0;
  const idx12 = Math.min(TRADE_CALC_REPLACEMENT_RANK-1, ranked.length-1);
  const idx24 = Math.min(TRADE_CALC_DEEP_BENCH_RANK-1, ranked.length-1);
  return (ranked[idx12].rate + ranked[idx24].rate) / 2;
}

// Elite-tier rate (average of the top 3) minus the effective replacement
// rate above -- how big a gap separates the stars from what's realistically
// available off a bench or the waiver wire at this position, in raw
// trend-PPG.
function positionSpread(pos, asOfYear){
  const {ranked} = leaguePositionRanking(pos, asOfYear);
  if(!ranked.length) return 0;
  const top = ranked.slice(0, Math.min(3, ranked.length));
  const eliteRate = top.reduce((a,r)=>a+r.rate,0) / top.length;
  const replacementRate = positionEffectiveReplacementRate(pos, asOfYear);
  return Math.max(0, eliteRate - replacementRate);
}

// Dynamic scarcity weight: this position's star-to-replacement spread,
// relative to the baseline position's (WR) spread. Recomputed from this
// season's actual scoring every time, not a hardcoded table.
function dynamicScarcityWeight(pos, asOfYear){
  const baselineSpread = positionSpread(TRADE_CALC_SCARCITY_BASELINE_POS, asOfYear);
  if(baselineSpread<=0) return 1;
  return positionSpread(pos, asOfYear) / baselineSpread;
}

// How far above or below that position's own average trend-PPG this player
// sits, as a plain ratio (0 = exactly average, 1.0 = double the average,
// -0.5 = half the average) -- the "value over positional average" input,
// before scarcity scales it.
function aboveAverageRatio(name, pos, asOfYear){
  const rate = trendWeightedRate(name, asOfYear).ppg;
  const avg = positionAverageRate(pos, asOfYear);
  if(avg<=0) return 0;
  return (rate-avg)/avg;
}

// Trade value, standardized so 100.0 is always "exactly average at your
// own position" -- QB, RB, WR and TE all pivot on the same number, no
// matter how different their raw PPG scales are. From there,
// value = 100 x (1 + dynamic-scarcity-weight x above-average-ratio):
// an average player at ANY position is 100.0 flat; a player above his
// position's average gets pushed further above 100 the scarcer his
// position is (the same % above average is worth more at a scarce
// position than a deep one), and the same below-average math pulls a
// weak player down from there. Floored at 10.0 so nobody hits zero.
// >1 so each additional point above a position's baseline is worth more
// than the last one was -- scoring 40% above average isn't just "4x as
// valuable as 10% above," it's disproportionately more, the way a true
// elite actually commands a premium in trade talks. Applied only to the
// above-average side; below-average stays a plain linear discount.
const TRADE_CALC_ABOVE_AVG_EXPONENT = 1.25;

// A knock for anyone currently sitting on their own team's bench (this
// season's latest lineup) -- fantasy managers don't hold a bench piece to
// the same standard as a starter even when the raw scoring rate looks
// similar, since usually there's a reason (a crowded backfield, a
// game-script-dependent role) they aren't being started. Applied on top of
// the position-relative math above, not instead of it.
const TRADE_CALC_BENCH_DISCOUNT = 0.85;

// Flags a bench player who looks hurt right now, not just stashed. Looks
// only at the most recent few weeks since the player first showed up in
// this season's data -- a separate question from missedGamesImpactByOwner,
// which tallies a player's whole-season absences for the Injury/Missed
// Games report rather than asking "are they playable today." Zero or
// missing points across most of that recent window reads as currently out
// (hurt, suspended, or simply off a roster entirely) rather than a healthy
// backup just not getting starter snaps. Used below to EXEMPT a player
// from the bench discount, not add to it: a star sitting out with an
// injury hasn't gotten worse at football, so they shouldn't be valued like
// a lesser bench piece just because the lineup card currently says bench.
const RECENT_INJURY_WINDOW = 3;

// Real NFL bye week by team, by season (ESPN/Footballguys/Fantasy Football
// Calculator schedule releases). Used only to keep a single team-wide bye
// week from masquerading as an injury below -- it is NOT a full historical
// mapping and doesn't need to be, since the bench discount only ever looks
// at the latest week of the current season.
const NFL_BYE_WEEKS = {
  2024: {DET:5,LAC:5,PHI:5,TEN:5,KC:6,LAR:6,MIA:6,MIN:6,CHI:7,DAL:7,PIT:9,SF:9,CLE:10,GB:10,LV:10,SEA:10,ARI:11,CAR:11,NYG:11,TB:11,ATL:12,BUF:12,CIN:12,JAX:12,NO:12,NYJ:12,BAL:14,DEN:14,HOU:14,IND:14,NE:14,WAS:14},
  2025: {ATL:5,CHI:5,GB:5,PIT:5,HOU:6,MIN:6,BAL:7,BUF:7,ARI:8,DET:8,JAX:8,LAR:8,LV:8,SEA:8,CLE:9,NYJ:9,PHI:9,TB:9,DEN:12,LAC:12,MIA:12,WAS:12,IND:11,NO:11,NE:14,NYG:14,SF:14,CAR:14,CIN:10,DAL:10,KC:10,TEN:10},
  2026: {KC:5,CAR:5,MIA:6,CIN:6,DET:6,MIN:6,BUF:7,LAC:7,WAS:7,JAX:7,NYG:8,NO:8,SF:8,HOU:8,TEN:9,PIT:9,DEN:10,PHI:10,CHI:10,TB:10,NE:11,CLE:11,SEA:11,GB:11,ATL:11,LAR:11,IND:13,NYJ:13,LV:13,BAL:13,DAL:14,ARI:14},
};
// Which NFL team each currently-rostered player is on, for bye-week lookup
// only. Covers this season's drafted/startable player pool -- not every
// name that's ever appeared in PLAYER_SCORES. A player who moves teams or
// isn't in this table just falls back to the injury-only read below, same
// as before this existed.
const PLAYER_NFL_TEAM = {
  "Baker Mayfield":"TB","Bo Nix":"DEN","Brock Purdy":"SF","Bryce Young":"CAR","C.J. Stroud":"HOU","Caleb Williams":"CHI","Dak Prescott":"DAL","Drake Maye":"NE","Jalen Hurts":"PHI","Jared Goff":"DET","Jayden Daniels":"WAS","Joe Burrow":"CIN","Jordan Love":"GB","Josh Allen":"BUF","Justin Herbert":"LAC","Kyler Murray":"ARI","Lamar Jackson":"BAL","Matthew Stafford":"LAR","Patrick Mahomes":"KC","Sam Darnold":"SEA","Trevor Lawrence":"JAX","Tyler Shough":"NO",
  "Aaron Jones Sr.":"MIN","Alvin Kamara":"NO","Ashton Jeanty":"LV","Bhayshul Tuten":"JAX","Bijan Robinson":"ATL","Blake Corum":"LAR","Braelon Allen":"NYJ","Breece Hall":"NYJ","Brian Robinson Jr.":"SF","Bucky Irving":"TB","Cam Skattebo":"NYG","Chase Brown":"CIN","Chuba Hubbard":"CAR","D'Andre Swift":"CHI","David Montgomery":"DET","De'Von Achane":"MIA","Derrick Henry":"BAL","Devin Singletary":"NYG","Dylan Sampson":"CLE","Emanuel Wilson":"GB","J.K. Dobbins":"DEN","Jacory Croskey-Merritt":"WAS","Jahmyr Gibbs":"DET","James Cook III":"BUF","Javonte Williams":"DAL","Jaylen Warren":"PIT","Jonah Coleman":"SEA","Jonathan Taylor":"IND","Jonathon Brooks":"CAR","Jordan Mason":"MIN","Josh Jacobs":"GB","Kaleb Johnson":"PIT","Keaton Mitchell":"BAL","Kenneth Walker III":"SEA","Kenny Gainwell":"PIT","Kyle Monangai":"CHI","Kyren Williams":"LAR","MarShawn Lloyd":"GB","Omarion Hampton":"LAC","Quinshon Judkins":"CLE","RJ Harvey":"DEN","Rachaad White":"TB","Rhamondre Stevenson":"NE","Rico Dowdle":"CAR","Saquon Barkley":"PHI","Tank Bigsby":"JAX","Tony Pollard":"TEN","Travis Etienne Jr.":"JAX","TreVeyon Henderson":"NE","Tyjae Spears":"TEN","Woody Marks":"HOU","Zach Charbonnet":"SEA",
  "A.J. Brown":"PHI","Adonai Mitchell":"IND","Alec Pierce":"IND","Amon-Ra St. Brown":"DET","Brian Thomas Jr.":"JAX","CeeDee Lamb":"DAL","Chris Godwin Jr.":"TB","Chris Olave":"NO","Christian Watson":"GB","Cooper Kupp":"SEA","Courtland Sutton":"DEN","DJ Moore":"CHI","DK Metcalf":"PIT","Davante Adams":"LAR","DeVonta Smith":"PHI","Deebo Samuel Sr.":"WAS","Devaughn Vele":"DEN","Dontayvion Wicks":"GB","Drake London":"ATL","Emeka Egbuka":"TB","Garrett Wilson":"NYJ","George Pickens":"DAL","Ja'Marr Chase":"CIN","Jakobi Meyers":"JAX","Jalen Coker":"CAR","Jalen McMillan":"TB","Jameson Williams":"DET","Jaxon Smith-Njigba":"SEA","Jaylen Waddle":"MIA","Jordan Addison":"MIN","Josh Downs":"IND","Justin Jefferson":"MIN","Kalif Raymond":"DET","Kayshon Boutte":"NE","Keenan Allen":"CHI","Khalil Shakir":"BUF","Ladd McConkey":"LAC","Luther Burden III":"CHI","Malik Nabers":"NYG","Marvin Harrison Jr.":"ARI","Matthew Golden":"GB","Michael Pittman Jr.":"IND","Michael Wilson":"ARI","Mike Evans":"TB","Nico Collins":"HOU","Parker Washington":"JAX","Puka Nacua":"LAR","Quentin Johnston":"LAC","Rashee Rice":"KC","Rashid Shaheed":"NO","Rashod Bateman":"BAL","Roman Wilson":"PIT","Rome Odunze":"CHI","Romeo Doubs":"GB","Stefon Diggs":"NE","Tank Dell":"HOU","Tee Higgins":"CIN","Terry McLaurin":"WAS","Tetairoa McMillan":"CAR","Tre Tucker":"LV","Wan'Dale Robinson":"NYG","Xavier Worthy":"KC","Zay Flowers":"BAL",
  "Brock Bowers":"LV","Colston Loveland":"CHI","Dallas Goedert":"PHI","Dalton Kincaid":"BUF","Dalton Schultz":"HOU","David Njoku":"CLE","George Kittle":"SF","Harold Fannin Jr.":"CLE","Hunter Henry":"NE","Isaiah Likely":"BAL","Jake Ferguson":"DAL","Juwan Johnson":"NO","Kyle Pitts Sr.":"ATL","Mark Andrews":"BAL","Michael Mayer":"LV","Pat Freiermuth":"PIT","Sam LaPorta":"DET","T.J. Hockenson":"MIN","Terrance Ferguson":"LAR","Travis Kelce":"KC","Trey McBride":"ARI","Tucker Kraft":"GB","Tyler Warren":"IND",
};
function isOnByeWeek(year, week, playerName){
  const team = PLAYER_NFL_TEAM[playerName];
  if(!team) return false; // unmapped player -- can't tell, don't guess
  const byes = NFL_BYE_WEEKS[year];
  return !!(byes && byes[team]===week);
}

function recentlyInjuredFlag(year, playerName){
  const weeksData = PLAYER_SCORES[year];
  if(!weeksData) return false;
  const weekNums = Object.keys(weeksData).map(Number).sort((a,b)=>a-b);
  const latestWeek = weekNums[weekNums.length-1];
  if(latestWeek == null) return false;
  const idx = buildPlayerSeasonIndex(year)[playerName];
  if(!idx || !idx.length) return false;
  const firstAppearance = Math.min(...idx.map(e=>e.week));
  const evalFrom = Math.max(latestWeek - RECENT_INJURY_WINDOW + 1, firstAppearance);
  // A bye week is a known, team-wide, one-week absence -- it shouldn't by
  // itself read as "hurt," so it's dropped out of the window entirely
  // (neither a played week nor a missed one) rather than counted either way.
  const evalWeeks = [];
  for(let w=evalFrom; w<=latestWeek; w++){ if(!isOnByeWeek(year, w, playerName)) evalWeeks.push(w); }
  const possibleWeeks = evalWeeks.length;
  if(possibleWeeks < 2) return false; // too new to this season to judge (or it's all byes)
  const playedWeeks = idx.filter(e=>evalWeeks.includes(e.week) && e.pts>0).length;
  return (possibleWeeks - playedWeeks) / possibleWeeks >= 0.5;
}

// Is this player's current bench spot explained by availability rather than
// quality? True when, in the latest week on file, they are (a) in an IR slot,
// (b) on their NFL team's bye, or (c) benched at exactly 0.0 points (this
// dataset's "did not play" signature -- inactive or hurt, not on IR), plus
// anything recentlyInjuredFlag already catches over the last few weeks.
// A star sitting out one week hasn't gotten worse at football, so none of
// these should read as "a lesser bench piece" in the value math. A benched
// player who simply scored points (a healthy bench choice) is NOT exempt.
let _latestRowByName = null;
function latestWeekRowFor(name){
  if(!_latestRowByName){
    _latestRowByName = {};
    const year = Math.max(...Object.keys(PLAYER_SCORES).map(Number));
    const weeks = PLAYER_SCORES[year] || {};
    const latest = Math.max(...Object.keys(weeks).map(Number));
    Object.values(weeks[latest] || {}).forEach(roster=>{
      roster.forEach(pl=>{ _latestRowByName[pl.name] = {...pl, year, week:latest}; });
    });
  }
  return _latestRowByName[name] || null;
}
function benchIsAvailabilityDriven(name){
  const row = latestWeekRowFor(name);
  if(!row) return false;
  if(row.slotId===21) return true;                     // IR slot
  if(isOnByeWeek(row.year, row.week, name)) return true; // NFL bye
  if(row.bench && row.pts===0) return true;            // did not play (out/inactive)
  return recentlyInjuredFlag(row.year, name);
}

// `asOfYear`, when given, freezes this at "as the market stood at the end
// of that season" (used to grade a past draft class by what it was worth
// when that season wrapped, not by today's since-shifted market). Omitted,
// this is today's live value -- the default for the Trade Calculator,
// Power Rankings, and anything else reading the current market.
function tradeCalcSiteValue(name, pos, asOfYear){
  if(pos!=="QB" && pos!=="RB" && pos!=="WR" && pos!=="TE") return 0; // no K/D-ST trade value
  const scarcity = dynamicScarcityWeight(pos, asOfYear);
  const ratio = aboveAverageRatio(name, pos, asOfYear);
  const weighted = ratio>0 ? Math.pow(ratio, TRADE_CALC_ABOVE_AVG_EXPONENT) : ratio;
  return Math.max(10, Math.round(100 * (1 + scarcity*weighted) * 10) / 10);
}

// {value, rank}. `bench` (true if this player is on the owner's current
// bench, not their starting lineup) applies TRADE_CALC_BENCH_DISCOUNT --
// unless recentlyInjuredFlag says they're out hurt, in which case the
// discount is skipped and they're valued at their full, healthy rate.
function tradeCalcPlayerValueInfo(name, pos, bench){
  let value = tradeCalcSiteValue(name, pos);
  if(bench){
    if(!benchIsAvailabilityDriven(name)) value = Math.max(10, Math.round(value * TRADE_CALC_BENCH_DISCOUNT * 10) / 10);
  }
  const {rankByName} = leaguePositionRanking(pos);
  return {value, rank: rankByName[name] || null};
}

function tradeCalcPlayerValue(name, pos, bench){
  return tradeCalcPlayerValueInfo(name,pos,bench).value;
}

// This season's roster for one owner, trade-calculator-eligible positions
// only (no K/D-ST -- see note above).
function tradeCalcRoster(ownerId){
  const year = Math.max(...Object.keys(PLAYER_SCORES).map(Number));
  const rosters = currentRosterByOwner(year);
  const r = rosters.find(x=>x.owner===ownerId);
  if(!r) return [];
  return [...r.starters, ...r.bench].filter(p=>p.pos!=="K" && p.pos!=="D/ST").sort((a,b)=>tradeCalcPlayerValue(b.name,b.pos,b.bench)-tradeCalcPlayerValue(a.name,a.pos,a.bench));
}

// One team's depth at a position, in Site Model terms: every rostered
// player there with their current value, sorted best to worst. Surplus and
// Need (below) are both read off this.
function teamPositionDepth(ownerId, pos){
  return tradeCalcRoster(ownerId)
    .filter(p=>p.pos===pos)
    .map(p=>({name:p.name, bench:p.bench, value:tradeCalcPlayerValue(p.name,p.pos,p.bench)}))
    .sort((a,b)=>b.value-a.value);
}

// A real trade-away surplus isn't just "has a good player" -- it's having
// MORE above-average pieces at a position than a team needs to start one,
// so every additional above-100 player beyond the first is genuine excess.
// This sums how far above 100 each of those extra pieces sits.
const TRADE_CALC_SURPLUS_THRESHOLD = 30; // roughly one extra above-average piece's worth
function teamPositionSurplusValue(ownerId, pos){
  const depth = teamPositionDepth(ownerId, pos);
  return depth.filter(p=>p.value>100).slice(1).reduce((a,p)=>a+(p.value-100),0);
}

// {pos, depth, surplusValue, label}: "Surplus" (real depth beyond one
// above-average starter), "Need" (not even one player priced above the
// 100.0 baseline), or "Even" (one solid piece, no extra depth either way).
function teamPositionReport(ownerId, pos){
  const depth = teamPositionDepth(ownerId, pos);
  const surplusValue = teamPositionSurplusValue(ownerId, pos);
  const bestValue = depth.length ? depth[0].value : 0;
  const label = surplusValue>=TRADE_CALC_SURPLUS_THRESHOLD ? "Surplus" : (bestValue<100 ? "Need" : "Even");
  return {pos, depth, surplusValue, bestValue, label};
}

function renderPositionSurplusReportHtml(){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const positions = ["QB","RB","WR","TE"];
  const rows = owners.map(id=>({owner:id, byPos: positions.map(pos=>teamPositionReport(id,pos))}));
  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr><th>Team</th>${positions.map(p=>`<th class="num-cell">${p}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          ${r.byPos.map(info=>{
            const cls = info.label==="Surplus" ? "luck-pos" : (info.label==="Need" ? "luck-neg" : "");
            const aboveAvgCount = info.depth.filter(p=>p.value>100).length;
            const title = `${aboveAvgCount} above-average ${info.pos}${aboveAvgCount===1?'':'s'} &middot; best ${info.bestValue.toFixed(1)}`;
            return `<td class="num-cell ${cls}" title="${title.replace(/&middot;/,'-')}">${info.label}</td>`;
          }).join("")}
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

let _wvYear = null;

/* ---- ESPN extras (tools/espn_extras.mjs): best available players and preseason rankings ---- */
const EXTRAS = (typeof ESPN_EXTRAS!=="undefined" && ESPN_EXTRAS) ? {fa:ESPN_EXTRAS.fa||{}, pre:ESPN_EXTRAS.pre||{}} : {fa:{}, pre:{}};
// ESPN's placeholder ADP (one value for nearly every player) is not a draft position: drop it so no page shows it.
(function(){ const bad = rows=>{ const v = rows.map(r=>r.adp).filter(x=>x!=null); if(v.length<8) return; const c = {}; v.forEach(x=>{ c[x]=(c[x]||0)+1; });
  if(Math.max.apply(null, Object.values(c))/v.length>0.5) rows.forEach(r=>{ r.adp = null; }); };
  Object.values(EXTRAS.pre).forEach(y=>y&&y.players&&bad(y.players));
  Object.values(EXTRAS.fa).forEach(y=>Object.values(y).forEach(w=>w&&w.players&&bad(w.players))); })();
const _exNorm = n=>String(n||'').toLowerCase().replace(/\s*\(.*?\)\s*/g,'').replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g,'').replace(/[^a-z]/g,'');
// FantasyPros preseason ADP (adp_fantasypros.js, from tools/adp_import.mjs) is the draft-day ADP. It fills the preseason table for every
// year it covers, whether or not ESPN's own snapshot exists, and replaces ESPN's post-draft numbers.
(function(){ if(typeof ADP_FP==="undefined" || !ADP_FP) return;
  Object.keys(ADP_FP).forEach(y=>{ const rows = ADP_FP[y]; if(!rows||!rows.length) return;
    const pre = EXTRAS.pre[y] = EXTRAS.pre[y] || {asOf:"", late:false, locked:true, players:[]};
    const idx = {}; pre.players.forEach(p=>{ idx[_exNorm(p.n)+"|"+p.pos] = p; idx[_exNorm(p.n)] = idx[_exNorm(p.n)]||p; });
    rows.forEach(r=>{ const k = _exNorm(r[0]); const pl = idx[k+"|"+r[1]] || idx[k];
      if(pl){ pl.adp = r[3]; pl.fpRank = r[4]; }
      else { const np = {n:r[0], pos:r[1], pro:r[2], pts:null, adp:r[3], fpRank:r[4], rkP:null, rkS:null}; pre.players.push(np); idx[k+"|"+r[1]] = np; } });
    pre.adpSource = "FantasyPros"; pre.late = false; });
})();
function exDate(d){ const [y,m,dd] = String(d||'').split('-').map(Number); return y ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+dd : ''; }

