/* ============ LINE HELPERS (used by Fun Facts) + DASHBOARD ============ */

const ODDS_ESPN_WEIGHT = 1;                      // share of a week's projection that comes from ESPN when it is on file (1 = ESPN only)
function oddsEspn(year, week){
  return (typeof ESPN_PROJECTIONS!=="undefined" && ESPN_PROJECTIONS[year] && ESPN_PROJECTIONS[year][week]) || null;
}
const ODDS_ML_SHRINK = 0.6;                      // backtest on 2024-25: log-loss is lowest near 0.5-0.6

function oddsHalf(x){ return Math.round(x*2)/2; }
// Run fn with only the weeks before `week` visible for `year`, so a line can be
// rebuilt from the data that existed before that week was played.
function oddsWithDataBefore(year, week, fn){
  const saved = MATCHUPS[year];
  MATCHUPS[year] = (saved||[]).filter(w=>w.playoff || w.w < week);
  const off = LIVE_OFF; LIVE_OFF = true;
  try{ return fn(); } finally { MATCHUPS[year] = saved; LIVE_OFF = off; }
}

// Projected points per team, recentered so the league-wide average projection
// equals the league's actual average PPG this season.
function oddsMeansMap(year, week){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const raw = {}; owners.forEach(id=>{ raw[id] = teamBaseMean(id, year); });
  const rows = computeCurrentStandings(year).filter(r=>r.games>0);
  let shift = 0;
  if(rows.length >= 6){
    const actual = rows.reduce((a,r)=>a+r.pf/r.games,0)/rows.length;
    const proj = owners.reduce((a,id)=>a+raw[id],0)/owners.length;
    shift = proj - actual;
  }
  const out = {}; owners.forEach(id=>{ out[id] = raw[id] - shift; });
  // ESPN's projected total for the week, when on file, carries most of the weight.
  const espn = week ? oddsEspn(year, week) : null;
  if(espn && espn.teams){
    Object.entries(espn.teams).forEach(([team, pts])=>{
      const id = ownerForTeam(year, team);
      if(id && out[id]!=null) out[id] = ODDS_ESPN_WEIGHT*pts + (1-ODDS_ESPN_WEIGHT)*out[id];
    });
  }
  return out;
}
function oddsGameLine(oA, oB, year, means){
  means = means || oddsMeansMap(year);
  const mA = means[oA], mB = means[oB];
  const sdA = teamScoreStdDev(oA, year), sdB = teamScoreStdDev(oB, year);
  return oddsBuildLine(oA, oB, mA, mB, sdA, sdB);
}
function oddsBuildLine(oA, oB, mA, mB, sdA, sdB){
  const comb = Math.sqrt(sdA*sdA + sdB*sdB) || 1;
  const diff = mA - mB;
  const pA = 0.5 + ODDS_ML_SHRINK*(normalCDF(diff/comb)-0.5);   // weekly fantasy results are streaky: pull win odds toward even
  const favIsA = diff >= 0;
  const spreadLine = oddsHalf(Math.abs(diff));              // favorite lays this many
  const pFavCover = 1 - normalCDF((spreadLine - Math.abs(diff))/comb);
  const total = mA + mB;
  const totalLine = oddsHalf(total) % 1 === 0 ? oddsHalf(total)+0.5 : oddsHalf(total);
  const pOver = 1 - normalCDF((totalLine - total)/comb);
  return {oA, oB, mA, mB, sdA, sdB, comb, diff, pA, favIsA, spreadLine, pFavCover, total, totalLine, pOver};
}
function oddsWeekLines(year, week){
  const wk = (FULL_SCHEDULE[year]||[]).find(w=>w.w===week);
  if(!wk) return [];
  const means = oddsMeansMap(year, week);
  return wk.g.map(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    return (oA && oB) ? oddsGameLine(oA, oB, year, means) : null;
  }).filter(Boolean);
}
// Lines as they stood before a played week: the frozen copy in ODDS_LOCKED
// when one exists, otherwise rebuilt from the data that came before the week.

/* ============ PAGE: DASHBOARD ============ */

// Standard normal CDF via the Abramowitz-Stegun erf approximation -- turns
// two teams' projected mean/SD (the same model behind Championship Odds)
// into a single win probability for one upcoming game, without running a
// fresh Monte Carlo just for a two-team matchup.
function normalCDF(z){
  const sign = z < 0 ? -1 : 1;
  z = Math.abs(z) / Math.sqrt(2);
  const t = 1/(1+0.3275911*z);
  const y = 1 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*Math.exp(-z*z);
  return 0.5*(1+sign*y);
}

// Win probability for one upcoming matchup, from the same projected
// mean/SD each team gets in Championship Odds (teamBaseMean/teamScoreStdDev
// -- this season's own scoring blended with roster strength, and each
// team's own volatility). The difference of two independent normals is
// itself normal, so this is the closed-form version of simulating that one
// game thousands of times.
function matchupWinProb(oA, oB, year){
  const meanA = teamBaseMean(oA, year), meanB = teamBaseMean(oB, year);
  const sdA = teamScoreStdDev(oA, year), sdB = teamScoreStdDev(oB, year);
  const combinedSd = Math.sqrt(sdA*sdA + sdB*sdB) || 1;
  const pA = normalCDF((meanA-meanB)/combinedSd);
  return {pA, pB: 1-pA, meanA, meanB};
}

// The next week on the schedule nobody's played yet -- same "last played
// week + 1, looked up in FULL_SCHEDULE" rule the weekly newsletter uses, so
// the dashboard and the email always agree on which week is "upcoming."
function nextUnplayedWeek(){
  const year = Math.max(...Object.keys(FULL_SCHEDULE).map(Number));
  const playedWeeks = (MATCHUPS[year]||[]).map(w=>w.w);
  const lastPlayed = playedWeeks.length ? Math.max(...playedWeeks) : 0;
  const full = FULL_SCHEDULE[year] || [];
  const wk = full.find(w=>w.w===lastPlayed+1);
  return wk ? {year, week:wk.w, games:wk.g, lastPlayed} : {year, week:null, games:[], lastPlayed};
}

// Picks the single most compelling storyline among one week's real
// matchups -- prefers a lopsided head-to-head series (3+ meetings, one side
// clearly ahead) between two teams actually playing each other that week;
// falls back to the biggest current luck swing among teams playing that
// week if no matchup has a notable series skew yet.
function pickFeaturedGame(year, weekGames){
  let best = null;
  weekGames.forEach(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(!oA || !oB) return;
    const r = h2hRecord(oA,oB);
    const total = r.aWins+r.bWins;
    if(total<3) return;
    const skew = Math.abs(r.aWins-r.bWins)/total;
    if(skew<0.5) return;
    const leader = r.aWins>=r.bWins ? oA : oB;
    const trailer = r.aWins>=r.bWins ? oB : oA;
    const leaderWins = Math.max(r.aWins, r.bWins), trailerWins = Math.min(r.aWins, r.bWins);
    const score = skew*10 + total;
    if(!best || score>best.score){
      best = {type:"h2h", leader, trailer, leaderWins, trailerWins, total, score};
    }
  });
  if(best) return best;
  const playingOwners = new Set();
  weekGames.forEach(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(oA) playingOwners.add(oA); if(oB) playingOwners.add(oB);
  });
  let swingPick = null;
  playingOwners.forEach(id=>{
    const lr = luckRating(id, year);
    if(lr && lr.luck!=null && (!swingPick || Math.abs(lr.luck)>Math.abs(swingPick.luck))){
      swingPick = {id, luck:lr.luck, xW:lr.xW, xL:lr.xL, actualW:lr.actualW};
    }
  });
  if(swingPick && Math.abs(swingPick.luck)>=1) return {type:"luck", ...swingPick};
  return null;
}

function renderFeaturedGameHtml(featured, year){
  if(!featured) return `<p class="note">Nothing standout in this week's slate yet.</p>`;
  if(featured.type==="h2h"){
    const leaderName = currentTeamName(featured.leader), trailerName = currentTeamName(featured.trailer);
    return `
      <div style="display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin:6px 0 4px">
        <span style="font-family:var(--font-display);font-weight:900;font-size:44px;line-height:1;color:var(--red)">${featured.leaderWins}&ndash;${featured.trailerWins}</span>
        <span style="font-size:14px;max-width:38ch">${leaderName} is ${featured.leaderWins}&ndash;${featured.trailerWins} all&#8209;time against ${trailerName}, and they play this week.</span>
      </div>`;
  }
  const name = currentTeamName(featured.id);
  const dir = featured.luck>0 ? "overperforming" : "underperforming";
  return `
    <div style="display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin:6px 0 4px">
      <span style="font-family:var(--font-display);font-weight:900;font-size:44px;line-height:1;color:var(--red)">${featured.luck>0?'+':''}${featured.luck.toFixed(1)}</span>
      <span style="font-size:14px;max-width:38ch">${name} is ${dir} its expected record the most this season (expected ${featured.xW.toFixed(1)}&ndash;${featured.xL.toFixed(1)}, actually ${featured.actualW}&ndash;${(featured.xW+featured.xL-featured.actualW).toFixed(0)}), and they play this week.</span>
    </div>`;
}

function renderDashboardMatchupCard(tA, tB, year){
  const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
  if(!oA || !oB) return `<div class="card"><div style="font-weight:700">${tA} vs. ${tB}</div></div>`;
  const {pA, pB} = matchupWinProb(oA, oB, year);
  const pctA = Math.round(pA*100), pctB = 100-pctA;
  return `
    <div class="card" style="padding:9px 12px">
      <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:5px">
        <span style="color:${ownerColor(oA)}">${currentTeamName(oA)} <span style="font-weight:400;color:var(--muted)">${pctA}%</span></span>
        <span style="color:${ownerColor(oB)}"><span style="font-weight:400;color:var(--muted)">${pctB}%</span> ${currentTeamName(oB)}</span>
      </div>
      <div class="winprob-bar">
        <div class="winprob-fill" style="width:${pctA}%;background:${ownerColor(oA)}"></div>
      </div>
    </div>`;
}

function renderDashboardStandingsTable(year){
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const pic = playoffPictureFor(standings);
  const byOwner = {}; standings.forEach(r=>{ byOwner[r.owner]=r; });
  const ordered = pic.order.map(id=>byOwner[id]);
  const gbs = gbSplit(standings, spots);
  return `
    <div class="table-wrap">
      <table class="table-compact">
        <thead><tr><th>#</th><th class="team-col">Team</th><th class="num-cell">W-L</th>${gbHeadHtml(gbs)}<th class="num-cell">PF</th><th class="num-cell">PA</th></tr></thead>
        <tbody>
          ${ordered.map((r,i)=>`
            ${i===spots ? `<tr><td colspan="7" style="padding:2px 0"><div style="border-top:2px dashed var(--gold-deep)" title="Playoff line"></div></td></tr>` : ''}
            <tr>
              <td class="num-cell">${i+1}</td>
              <td class="team-name">${currentTeamName(r.owner)}${divLeaderMarkHtml(pic.leaders[r.owner])}</td>
              <td class="num-cell">${r.w}-${r.l}</td>
              ${gbCellsHtml(gbs, r.owner)}
              <td class="num-cell">${r.pf.toFixed(1)}</td>
              <td class="num-cell">${r.pa.toFixed(1)}</td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <p class="note" style="margin-top:8px">Top ${spots} make the playoffs, and the two division leaders (${DIV_LEADER_MARK}) are always in, seeded first.</p>
  `;
}
const DIV_LEADER_MARK = '<span class="div-leader-mark">&#9733;</span>';
function divLeaderMarkHtml(divName){
  return divName ? `<span class="div-leader-mark" title="${divName} division leader &mdash; automatic playoff bid, seeded ahead of the wild cards">&#9733;</span>` : '';
}

// Each owner's live win/loss streak this season, counting back from the
// most recently played week -- "active" as opposed to seasonRuns()'s
// best-ever-within-a-season streak, so this can be measured against that
// all-time record while it's still unfolding.
function currentActiveStreaks(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const results = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA) (results[oA]=results[oA]||[]).push(sA>sB);
      if(oB) (results[oB]=results[oB]||[]).push(sB>sA);
    });
  });
  const out = {};
  owners.forEach(id=>{
    const r = results[id];
    if(!r || !r.length) return;
    const win = r[r.length-1];
    let len = 1;
    for(let i=r.length-2;i>=0;i--){ if(r[i]===win) len++; else break; }
    out[id] = {win, len};
  });
  return out;
}

// Two "within reach" facts, both derived from data the site already
// computes elsewhere rather than anything new: (1) whichever team's career
// PF total sits closest to its next round-1000 milestone, summed from
// seasonTotalsFromGames across every year on record; (2) whichever team's
// current active streak (above) sits closest to tying the all-time
// win/loss streak record from computeAwards().
/* ---- Milestone watch ---- */
function computeMilestones(year){
  const items = [];
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const allYears = Object.keys(MATCHUPS).map(Number);
  const nm = currentTeamName;
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const left = (FULL_SCHEDULE[year]||[]).filter(f=>!f.playoff && !played.has(f.w)).length;
  const tot = {};
  owners.forEach(id=>{ let w=0,l=0,pf=0; allYears.forEach(y=>{ const t = seasonTotalsFromGames(id,y); if(t){ w+=t.w; l+=t.l; pf+=t.pf; } }); tot[id] = {w,l,pf,g:w+l}; });
  owners.forEach(id=>{
    const t = tot[id]; if(!t.g) return;
    const ppg = t.pf/t.g;
    const next = Math.ceil((t.pf+0.01)/1000)*1000, gap = next-t.pf;
    if(gap<=ppg*3) items.push({eta:gap/ppg, text:`<b>${nm(id)}</b> is <b>${gap.toFixed(1)} points</b> from ${next.toLocaleString()} career PF${left&&gap<=ppg*left?' &mdash; within reach this season':''}.`});
    const nw = Math.ceil((t.w+0.01)/10)*10, wg = nw-t.w;
    if(t.w>=10 && wg<=2) items.push({eta:wg, text:`<b>${nm(id)}</b> is <b>${wg===1?'one win':'two wins'}</b> from ${nw} career regular-season wins.`});
  });
  // season records
  const cur = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  let maxW = 0, maxPF = 0, mWho = '', pWho = '';
  Object.keys(SEASONS).forEach(y=>SEASONS[y].forEach(t=>{ if(t.owner==='rm2') return; if(t.w>maxW){ maxW = t.w; mWho = `${t.team}, ${y}`; } if(t.pf!=null && t.pf>maxPF){ maxPF = t.pf; pWho = `${t.team}, ${y}`; } }));
  cur.forEach(r=>{
    const g = maxW-r.w;
    if(maxW && g>=0 && g<=Math.min(2,left)) items.push({eta:g, text: g===0 ? `<b>${nm(r.owner)}</b> has matched the single-season wins record of ${maxW} (${mWho}).` : `<b>${nm(r.owner)}</b> is ${g===1?'one win':'two wins'} from the single-season wins record of ${maxW} (${mWho}).`});
    const gapPF = maxPF-r.pf;
    if(left && r.games && gapPF>0){ const ppg = r.pf/r.games; if(gapPF<=ppg*left*1.2) items.push({eta:gapPF/ppg, text:`<b>${nm(r.owner)}</b> is ${gapPF.toFixed(1)} points behind the single-season scoring record of ${maxPF.toLocaleString(undefined,{maximumFractionDigits:1})} (${pWho}) and needs ${(gapPF/left).toFixed(1)} a week to catch it.`}); }
  });
  // streaks
  try{
    const awards = computeAwards(), streaks = currentActiveStreaks(year);
    Object.keys(streaks).forEach(id=>{
      const s = streaks[id], rec = s.win ? awards.winStreak : awards.lossStreak;
      if(!rec || s.len<2) return;
      const gap = rec.len-s.len;
      if(gap<0 || gap>2) return;
      const kind = s.win ? 'winning' : 'losing';
      items.push({eta:gap, text: gap===0 ? `<b>${nm(id)}</b> has tied the league's longest ${kind} streak (${rec.len}).` : `<b>${nm(id)}</b> is on a ${s.len}-game ${kind} streak, ${gap===1?'one game':'two games'} short of the league record of ${rec.len}.`});
    });
  }catch(e){}
  return items.sort((a,b)=>a.eta-b.eta);
}
function milestoneWatchHtml(year, max){
  const it = computeMilestones(year).slice(0,max||10);
  const body = it.length ? `<div style="display:flex;flex-direction:column;gap:9px">${it.map(x=>`<div style="display:flex;gap:9px;align-items:baseline"><span style="color:var(--gold-deep);font-size:14px;line-height:1">&bull;</span><span style="font-size:13px;line-height:1.45">${x.text}</span></div>`).join('')}</div>` : `<p class="note" style="margin:0">Nothing is close to a career mark or league record right now. Items appear as games post.</p>`;
  return `<div id="jump-cs-milestones" class="section-title" style="margin-top:24px;">${iconSvg('target')}Milestone Watch <span class="sub">closest marks first, refreshed as games post</span></div><div class="card" style="padding:12px 16px">${body}</div>`;
}

function computeRecordsWithinReach(year){
  try{ const m = computeMilestones(year).slice(0,4).map(x=>({label:x.text})); if(m.length) return m; }catch(e){}
  const items = [];
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const allYears = Object.keys(MATCHUPS).map(Number);

  const careerPF = owners.map(id=>{
    let total = 0, any = false;
    allYears.forEach(y=>{
      const t = seasonTotalsFromGames(id, y);
      if(t){ total += t.pf; any = true; }
    });
    return any ? {id, total} : null;
  }).filter(Boolean);
  if(careerPF.length){
    const withGap = careerPF.map(c=>{
      const nextMilestone = Math.ceil((c.total+1)/1000)*1000;
      return {...c, nextMilestone, gap: nextMilestone - c.total};
    });
    const closest = withGap.sort((a,b)=>a.gap-b.gap)[0];
    items.push({
      value: closest.gap.toFixed(1),
      label: `<b>${currentTeamName(closest.id)}</b> is <b>${closest.gap.toFixed(1)} points</b> from ${closest.nextMilestone.toLocaleString()} career PF`
    });
  }

  const awards = computeAwards();
  const streaks = currentActiveStreaks(year);
  let bestChase = null;
  Object.keys(streaks).forEach(id=>{
    const s = streaks[id];
    const record = s.win ? awards.winStreak : awards.lossStreak;
    if(!record) return;
    const gap = record.len - s.len;
    if(gap<0 || gap>2 || s.len<2) return; // only surface a streak chase when it's genuinely close -- within 2 games of the record
    if(!bestChase || gap<bestChase.gap) bestChase = {id, win:s.win, len:s.len, gap, record};
  });
  if(bestChase){
    const kind = bestChase.win ? "win" : "losing";
    const holder = currentTeamName(ownerForTeam(bestChase.record.year, bestChase.record.team));
    items.push({
      value: bestChase.gap===0 ? "Tied" : `${bestChase.gap} more`,
      label: bestChase.gap===0
        ? `<b>${currentTeamName(bestChase.id)}</b> has tied the all&#8209;time ${kind} streak record (<b>${bestChase.record.len}</b>, ${holder} ${bestChase.record.year})`
        : `<b>${currentTeamName(bestChase.id)}</b> is on a <b>${bestChase.len}&#8209;game ${kind} streak</b> &mdash; ${bestChase.gap} more ${bestChase.win ? (bestChase.gap===1?"win":"wins") : (bestChase.gap===1?"loss":"losses")} to tie the all&#8209;time ${kind} streak record of <b>${bestChase.record.len}</b> (${holder}, ${bestChase.record.year})`
    });
  }
  return items;
}

function renderRecordsWithinReachHtml(items){
  if(!items.length) return `<p class="note">Nothing within reach right now. This list fills in when a team gets close to a career milestone or a league streak record.</p>`;
  return `<div style="display:flex;flex-direction:column;gap:9px">
    ${items.map(it=>`
      <div style="display:flex;gap:9px;align-items:baseline">
        <span style="flex-shrink:0;line-height:1;color:var(--gold-deep);font-size:14px">&bull;</span>
        <span style="font-size:12.5px;line-height:1.4">${it.label}</span>
      </div>`).join("")}
    ${items.length<3?`<p class="note" style="margin:2px 0 0;font-size:10.5px">Only records and milestones within reach appear here. A team shows up once it is within about 300 career points of a milestone or a few games from a streak record.</p>`:''}
  </div>`;
}

// League-wide KPIs, each reported two ways side by side: this season so
// far, and all-time (pooled across every year in MATCHUPS, or averaged
// per-season where a per-season figure is the natural unit -- competitive
// balance). Regular season only throughout, matching leagueScoreStdDev's
// own convention, so a playoff blowout week doesn't skew the volatility
// or blowout-rate figures.
function computeLeagueKPIs(){
  const years = Object.keys(MATCHUPS).map(Number);
  const year = Math.max(...years);
  const allRegGames = allGames().filter(g=>!g.playoff);
  const seasonGames = allRegGames.filter(g=>g.year===year);

  const avgPPG = games=>{
    const scores = games.flatMap(g=>[g.sA,g.sB]);
    return scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : null;
  };
  const stdDev = games=>{
    const scores = games.flatMap(g=>[g.sA,g.sB]);
    if(scores.length<2) return null;
    const mean = scores.reduce((a,b)=>a+b,0)/scores.length;
    const variance = scores.reduce((a,b)=>a+(b-mean)*(b-mean),0)/scores.length;
    return Math.sqrt(variance);
  };
  const blowoutRate = games=>{
    if(!games.length) return null;
    return games.filter(g=>Math.abs(g.sA-g.sB)>=30).length/games.length;
  };

  const avgMargin = games=> games.length ? games.reduce((a,g)=>a+Math.abs(g.sA-g.sB),0)/games.length : null;
  const closeRate = games=> games.length ? games.filter(g=>Math.abs(g.sA-g.sB)<5).length/games.length : null;
  const maxScore = games=> games.length ? Math.max(...games.flatMap(g=>[g.sA,g.sB])) : null;
  const lineupEff = yrs=>{
    const rows = benchPointsLeftByOwner(yrs.filter(y=>PLAYER_SCORES[y]));
    const act = rows.reduce((a,r)=>a+r.actual,0), opt = rows.reduce((a,r)=>a+r.optimal,0);
    return opt ? act/opt : null;
  };

  const KPI_BOOM = 140, KPI_BUST = 90;
  const scoresOf = games=>games.flatMap(g=>[g.sA,g.sB]);
  const medianScore = games=>{
    const s = scoresOf(games).sort((a,b)=>a-b); if(!s.length) return null;
    const m = Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2;
  };
  const boomRate = games=>{ const s = scoresOf(games); return s.length ? s.filter(x=>x>=KPI_BOOM).length/s.length : null; };
  const bustRate = games=>{ const s = scoresOf(games); return s.length ? s.filter(x=>x<KPI_BUST).length/s.length : null; };
  const pct0 = v => v==null ? "&mdash;" : Math.round(v*100)+"%";
  // Waiver churn, derived from weekly rosters: players on a team's roster this week who were
  // not on it the week before, averaged per team per week. Trades count too (no transaction
  // log is stored for waivers), so read it as roster turnover.
  const churn = yrs=>{
    let adds = 0, n = 0;
    yrs.forEach(y=>{
      const wk = PLAYER_SCORES[y]; if(!wk) return;
      const weeks = Object.keys(wk).map(Number).sort((a,b)=>a-b);
      for(let i=1;i<weeks.length;i++){
        const prev = {}, cur = wk[weeks[i]], before = wk[weeks[i-1]];
        Object.keys(before).forEach(t=>{ const o = ownerForTeam(y,t); if(o) prev[o] = new Set(before[t].map(p=>p.name)); });
        Object.keys(cur).forEach(t=>{ const o = ownerForTeam(y,t); if(!o || o==='rm2' || !prev[o]) return;
          adds += cur[t].filter(p=>!prev[o].has(p.name)).length; n++; });
      }
    });
    return n ? adds/n : null;
  };
  // Primetime (TNF/SNF/MNF) scoring: average team score in games listed in PRIMETIME_SCHEDULE
  // vs. all other regular-season games.
  const prime = (()=>{
    const slots = (y,w)=>{ const e = PRIMETIME_SCHEDULE[y] && PRIMETIME_SCHEDULE[y][w]; return e ? [e.tnf,e.snf,e.mnf].filter(x=>Array.isArray(x) && x.length===2) : []; };
    const split = games=>{
      const pt = [], other = [];
      games.forEach(g=>{
        const ps = slots(g.year, g.week);
        if(!(PRIMETIME_SCHEDULE[g.year] && PRIMETIME_SCHEDULE[g.year][g.week])) return;   // no primetime data for that week
        const isPt = ps.some(([a,b])=>{ const oa = ownerForTeam(g.year,a), ob = ownerForTeam(g.year,b);
          return (oa===g.oA && ob===g.oB) || (oa===g.oB && ob===g.oA); });
        (isPt?pt:other).push(g.sA, g.sB);
      });
      const avg = a=>a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
      return {pt:avg(pt), other:avg(other)};
    };
    const s = split(seasonGames), a = split(allRegGames);
    return {season:s.pt, all:a.pt, note: s.other==null ? "TNF/SNF/MNF average" : `vs ${s.other.toFixed(1)} in other slots`};
  })();

  const seasonStandings = computeCurrentStandings(year).filter(r=>r.games>0);
  const seasonBalance = seasonStandings.length
    ? Math.max(...seasonStandings.map(r=>r.pct)) - Math.min(...seasonStandings.map(r=>r.pct))
    : null;
  const completedYears = years.filter(y=>SEASONS[y]);
  const balances = completedYears.map(y=>{
    const pcts = SEASONS[y].map(t=>t.pct);
    return Math.max(...pcts) - Math.min(...pcts);
  });
  const allTimeBalance = balances.length ? balances.reduce((a,b)=>a+b,0)/balances.length : null;

  const pct1 = v => v==null ? "&mdash;" : (v*100).toFixed(1)+"%";
  const num1 = v => v==null ? "&mdash;" : v.toFixed(1);

  return [
    {label:"Avg PPG", icon:'chart', season:num1(avgPPG(seasonGames)), allTime:num1(avgPPG(allRegGames)), note:"per team per game"},
    {label:"Parity Gap", icon:'grid', season:pct1(seasonBalance), allTime:pct1(allTimeBalance), note:"win% spread, top to bottom"},
    {label:"Blowout Rate", icon:'odds', season:pct1(blowoutRate(seasonGames)), allTime:pct1(blowoutRate(allRegGames)), note:"games decided by 30+"},
    {label:"Avg Margin", icon:'grid', season:num1(avgMargin(seasonGames)), allTime:num1(avgMargin(allRegGames)), note:"avg winning margin"},
    {label:"Median Score", icon:'chart', season:num1(medianScore(seasonGames)), allTime:num1(medianScore(allRegGames)), note:"the typical team week"},
    {label:"Waiver Churn", icon:'trade', season:num1(churn([year])), allTime:num1(churn(Object.keys(PLAYER_SCORES).map(Number))), note:"new players per team per wk"}
  ];
}

function renderLeagueKPIsHtml(kpis){
  // Every metric uses the identical four-line cell: label, this-season value,
  // all-time value, one-line note. Same sizes, same decimals, same alignment.
  const cell = k=>`
    <div style="min-width:0" title="${k.label}: ${k.note}">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--muted);white-space:nowrap">${k.label}</div>
      <div class="kpi-num" style="font-family:var(--font-display);font-weight:900;font-size:24px;line-height:1.15;margin-top:3px">${k.season}</div>
      <div style="font-size:11px;color:var(--muted);line-height:1.3">${k.allTime} <span style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.03em">all-time</span></div>
      <div class="note" style="font-size:10px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${k.note}</div>
    </div>`;
  return `<div class="card" style="padding:9px 14px">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--muted);margin-bottom:8px">${iconSvg('chart',12)}League Pulse <span style="margin-left:auto;font-weight:600;text-transform:none;letter-spacing:0">large = this season</span></div>
    <div class="kpi-grid">${kpis.map(cell).join("")}</div>
  </div>`;
}

