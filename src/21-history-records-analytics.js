/* ============ PAGE: HISTORY ============ */

// Extra per-team career stats for the "Extended" standings view.
function extendedStandingsStats(id){
  const games = allGames().filter(g => g.oA===id || g.oB===id);
  let blowoutW=0, blowoutL=0, playoffW=0, playoffL=0, playoffPF=0, playoffPA=0;
  games.forEach(g=>{
    const diff = Math.abs(g.sA-g.sB);
    const mine = g.oA===id;
    const won = mine ? g.sA>g.sB : g.sB>g.sA;
    if(diff>=30){ if(won) blowoutW++; else blowoutL++; }
    if(g.playoff){
      const qualifiers = PLAYOFF_QUALIFIERS[g.year]||[];
      if(qualifiers.includes(g.oA) && qualifiers.includes(g.oB)){
        if(won) playoffW++; else playoffL++;
        playoffPF += mine ? g.sA : g.sB; playoffPA += mine ? g.sB : g.sA;
      }
    }
  });
  let weeksFirst=0, xW=0, xL=0;
  Object.keys(MATCHUPS).map(Number).forEach(year=>{
    const sw = computeStandingsByWeek(year);
    if(sw.series[id]) weeksFirst += sw.series[id].filter(r=>r===1).length;
    const r = luckRating(id,year);
    if(r.actualW!=null){ xW+=r.xW; xL+=r.xL; }
  });
  return {blowoutW, blowoutL, weeksFirst, xW, xL, playoffW, playoffL, playoffPF, playoffPA};
}

// League parity, by season: the spread (max - min) of win% across all 12
// teams. Regular season uses SEASONS' final standings pct, available for
// every year 2022-2025. Playoff uses real bracket games only (PLAYOFF_
// QUALIFIERS teams, playoff-flagged games between two qualifiers), so it's
// only available for 2024-2025, the only years with weekly/bracket data.
// League parity, by season: standard deviation of win% across all 12 teams.
// Standard deviation (vs. a plain max-min range) still reflects the full
// spread of the league, but a single outlier team -- one blowout-bad or
// blowout-good season -- doesn't dominate the number the way it does with a
// two-point range.
function parityData(){
  const years = [2022,2023,2024,2025];
  const regular = years.map(y=>{
    const pcts = SEASONS[y].map(t=>t.pct);
    const mean = pcts.reduce((a,b)=>a+b,0)/pcts.length;
    const variance = pcts.reduce((a,p)=>a+(p-mean)**2,0)/pcts.length;
    return Math.sqrt(variance);
  });
  return {years, regular};
}

function renderParityChart(){
  renderStaticChart('chartParity', canvas=>{
    const {years, regular} = parityData();
    return new Chart(canvas, {
      type:'line',
      data:{
        labels: years.map(String),
        datasets:[
          {label:'Regular Season Win% Std. Dev.', data:regular, borderColor:'#8F6B0D', backgroundColor:'#8F6B0D', tension:0.25, pointRadius:4, borderWidth:2}
        ]
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false},
          tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${pctFmt(c.raw)}`}} },
        scales:{ y:{title:{display:true,text:'Spread of team win% (lower = more balanced league)'}, min:0}, x:{title:{display:true,text:'Season'}} }
      }
    });
  });
}

// League History Timeline events: champions (every year), franchise changes
// (manually curated, see FRANCHISE_CHANGES), and the single all-time-high
// single-game score, pulled from the shared computeRecordBook() the Records
// & Awards page also uses. Trades are deliberately excluded from this
// timeline.
function computeTimelineEvents(){
  const events = [];
  [2022,2023,2024,2025].forEach(year=>{
    const roster = SEASONS[year];
    const champ = roster.find(t=>t.titles>0) || roster.find(t=>t.rank===1);
    events.push({year, order:0, type:'champion', title:`${champ.team} wins the League`, detail:`${champ.w}-${champ.l} regular season`});
    if(commissionersCupYears().includes(year)){
      const cupWinner = commissionersCupStandings(year).standings[0];
      if(cupWinner) events.push({year, order:0.5, type:'cup', title:`${currentTeamName(cupWinner.owner)} wins the Commissioner's Cup`, detail:`${cupWinner.points.toFixed(1)} Cup points`});
    }
    divisionChampions(year).forEach(d=>{
      events.push({year, order:0.75, type:'division', title:`${currentTeamName(d.owner)} wins the ${d.division} Division`, detail:`${d.w}-${d.l} regular season`});
    });
  });
  FRANCHISE_CHANGES.forEach(f=>events.push({year:f.year, order:1, type:'franchise', title:f.title, detail:f.detail}));

  const {highGame} = computeRecordBook();
  events.push({year:highGame.year, order:2, type:'record', title:'Highest single-game score', detail:`${currentTeamName(highGame.o)} \u2014 ${highGame.s} pts, Wk ${highGame.week}`});

  return events.sort((x,y)=> x.year-y.year || x.order-y.order);
}

// Distinct marker shapes per timeline event type, so the eye can tell them
// apart at a glance without reading the label: a banner for championships,
// a diamond for franchise changes, a star for records.
function timelineMarkerSvg(type, color){
  if(type==='champion'){
    return `<svg width="26" height="28" viewBox="0 0 24 26" xmlns="http://www.w3.org/2000/svg"><path d="M3 2h18v14l-9 9-9-9V2z" fill="${color}" stroke="var(--panel)" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  if(type==='franchise'){
    return `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="18" height="18" rx="2" transform="rotate(45 12 12)" fill="${color}" stroke="var(--panel)" stroke-width="2"/></svg>`;
  }
  if(type==='cup'){
    return `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M6 3h12v3a6 6 0 0 1-6 6 6 6 0 0 1-6-6V3z" fill="${color}" stroke="var(--panel)" stroke-width="2" stroke-linejoin="round"/><rect x="10" y="11" width="4" height="5" fill="${color}" stroke="var(--panel)" stroke-width="1"/><rect x="6.5" y="16.5" width="11" height="2.5" rx="1" fill="${color}" stroke="var(--panel)" stroke-width="1"/></svg>`;
  }
  if(type==='division'){
    return `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 2l9 4.5v6c0 5-3.6 8-9 9.5-5.4-1.5-9-4.5-9-9.5v-6L12 2z" fill="${color}" stroke="var(--panel)" stroke-width="2" stroke-linejoin="round"/></svg>`;
  }
  return `<svg width="26" height="26" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 2l2.9 6.6 7.1.9-5.2 4.9 1.4 7-6.2-3.6-6.2 3.6 1.4-7L2 9.5l7.1-.9L12 2z" fill="${color}" stroke="var(--panel)" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

function renderTimelineHtml(){
  const events = computeTimelineEvents();
  const dotColor = {champion:'#8F6B0D', franchise:'#2F5D8A', record:'#B23B3B', cup:'#6B3FA0', division:'#3D6E96'};
  const typeLabel = {champion:'Champion', franchise:'Franchise', record:'Record', cup:"Commissioner's Cup", division:'Division'};
  return `
    <div class="timeline-scroll" style="display:flex;gap:0;overflow-x:auto;padding:24px 8px 20px;margin-bottom:8px">
      ${events.map((e,i)=>`
        <div style="flex:0 0 220px;position:relative;padding:0 14px;">
          <div style="height:3px;background:${i===0?'transparent':'var(--line)'};position:absolute;top:13px;left:0;width:50%;"></div>
          <div style="height:3px;background:${i===events.length-1?'transparent':'var(--line)'};position:absolute;top:13px;right:0;width:50%;"></div>
          <div style="height:28px;display:flex;align-items:center;justify-content:center;position:relative;z-index:1;margin:0 auto 10px;">
            ${timelineMarkerSvg(e.type, dotColor[e.type])}
          </div>
          <div class="card" style="padding:10px 12px;min-height:110px">
            <div class="note" style="font-weight:700;color:${dotColor[e.type]}">${e.year} &middot; ${typeLabel[e.type]}</div>
            <div style="font-weight:700;font-size:13px;margin:4px 0 4px">${e.title}</div>
            <div class="note" style="font-size:12px">${e.detail}</div>
          </div>
        </div>`).join("")}
    </div>
  `;
}

// Top three finishers for a season's podium. Where a playoff bracket is on file
// this follows the real results: the championship game gives 1st and 2nd, and the
// third-place game between the two semifinal losers gives 3rd. SEASONS[].rank is the
// regular-season finish, which can differ (a #2 seed that loses in round 1 is not
// the runner-up). Years without bracket data fall back to that rank order.
function playoffPodium(year){
  const roster = [...SEASONS[year]].sort((a,b)=>a.rank-b.rank);
  const fallback = roster.slice(0,3);
  if(!PLAYOFF_QUALIFIERS[year]) return fallback;
  const {rounds, placementGames} = buildChampionshipPath(year);
  if(!rounds.length) return fallback;
  const last = rounds[rounds.length-1];
  const fin = last.games.find(g=>g.isChamp) || last.games[0];
  if(!fin) return fallback;
  const champ = fin.sA>fin.sB ? fin.oA : fin.oB, runner = fin.sA>fin.sB ? fin.oB : fin.oA;
  const semiLosers = rounds.length>1 ? rounds[rounds.length-2].games.map(g=>g.sA>g.sB ? g.oB : g.oA) : [];
  const tp = placementGames.find(g=>g.label===last.label && semiLosers.includes(g.oA) && semiLosers.includes(g.oB));
  const third = tp ? (tp.sA>tp.sB ? tp.oA : tp.oB) : (roster.find(t=>![champ,runner].includes(t.owner))||{}).owner;
  const byOwner = {}; roster.forEach(t=>{ byOwner[t.owner]=t; });
  const out = [byOwner[champ], byOwner[runner], byOwner[third]];
  return out.every(Boolean) ? out : fallback;
}

// The same podium visual the Home page's Year-by-Year Podium uses, reused
// here for a single season's final standings inside its History recap card.
function renderSeasonPodiumHtml(roster){
  const [first,second,third] = roster;
  if(!first || !second || !third) return '';
  return `
    <div class="podium-bars" style="margin:12px 0 4px;">
      <div class="podium-col"><div class="podium-bar p2">2</div></div>
      <div class="podium-col"><div class="podium-bar p1">1</div></div>
      <div class="podium-col"><div class="podium-bar p3">3</div></div>
    </div>
    <div class="podium-bars" style="height:auto;margin-bottom:16px;">
      <div class="podium-col" style="height:auto"><div class="podium-name">${second.team}</div></div>
      <div class="podium-col" style="height:auto"><div class="podium-name"><b>${first.team}</b></div></div>
      <div class="podium-col" style="height:auto"><div class="podium-name">${third.team}</div></div>
    </div>
  `;
}

function fmtPts(n){ return n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}); }
// ===================== QUEUE PACK 1: waiver value, worst beats, dynasty, franchise grades v2 =====================
let _wvdCache = null;
function waiverValueData(){
  if(_wvdCache) return _wvdCache;
  const idx = {};
  askPlayerRows().forEach(r=>{ const key = r.o+'|'+r.y+'|'+r.k; (idx[key]=idx[key]||[]).push(r); });
  Object.values(idx).forEach(a=>a.sort((x,y)=>x.w-y.w));
  const adds = [];
  WAIVER_MOVES.forEach(m=>{
    if(!m.owner || m.owner==='rm2') return;
    (m.add||[]).forEach(name=>{
      const list = idx[m.owner+'|'+m.year+'|'+_askNorm(name)] || [];
      let par=0, pts=0, starts=0, weeks=0, best=null, lastW=null;
      for(const r of list){
        if(r.w < m.week) continue;
        if(lastW!=null && r.w-lastW>1) break;
        lastW = r.w; weeks++;
        if(!r.bench){
          starts++; pts += r.pts;
          const line = tradeWeekRepl(r.y, r.w)[r.pos];
          if(line!=null) par += r.pts - line;
          if(!best || r.pts>best.pts) best = r;
        }
      }
      adds.push({owner:m.owner, year:m.year, week:m.week, name, found:list.length>0, weeks, starts, pts, par, best});
    });
  });
  const by = {};
  adds.forEach(a=>{ const r = by[a.owner] = by[a.owner]||{owner:a.owner, adds:0, hits:0, par:0, pts:0, starts:0, top:null}; r.adds++; if(a.starts>0) r.hits++; r.par+=a.par; r.pts+=a.pts; r.starts+=a.starts; if(!r.top||a.par>r.top.par) r.top=a; });
  const matched = adds.filter(a=>a.found).length;
  return _wvdCache = {adds, owners:Object.values(by), matchRate: adds.length ? matched/adds.length : 0};
}
function waiverValueHtml(yr){
  const d = waiverValueData();
  const adds = d.adds.filter(a=>!yr||a.year===yr);
  if(!adds.length) return '';
  const by = {};
  adds.forEach(a=>{ const r = by[a.owner] = by[a.owner]||{owner:a.owner, adds:0, hits:0, par:0, top:null}; r.adds++; if(a.starts>0) r.hits++; r.par+=a.par; if(!r.top||a.par>r.top.par) r.top=a; });
  const rows = Object.values(by).sort((a,b)=>b.par-a.par);
  const f1 = v=>v.toFixed(1);
  const tbl = rows.map((r,i)=>`<tr><td>${i+1}. ${currentTeamName(r.owner)}</td><td class="num-cell">${r.adds}</td><td class="num-cell">${r.hits}</td><td class="num-cell">${Math.round(r.hits/r.adds*100)}%</td><td class="num-cell" style="font-weight:700">${r.par>=0?'+':''}${f1(r.par)}</td><td class="num-cell">${r.par/r.adds>=0?'+':''}${f1(r.par/r.adds)}</td><td>${r.top&&r.top.par>0?`${r.top.name} <span class="note">(${r.top.year} wk ${r.top.week}, +${f1(r.top.par)})</span>`:'&mdash;'}</td></tr>`).join('');
  const top = adds.slice().sort((a,b)=>b.par-a.par).slice(0,10).map(a=>`<tr><td>${a.name}</td><td>${currentTeamName(a.owner)}</td><td>${a.year} wk ${a.week}</td><td class="num-cell">${a.starts}</td><td class="num-cell">${f1(a.pts)}</td><td class="num-cell" style="font-weight:700">+${f1(a.par)}</td></tr>`).join('');
  const lead = rows[0];
  return `<div class="section-title">${iconSvg('trade')}Waiver Value <span class="sub">what each pickup produced after the add</span></div>
    <div class="card" style="padding:12px 16px">
      <p style="margin:0 0 8px"><b>${currentTeamName(lead.owner)}</b> has the best waiver record${yr?' in '+yr:''} at <b>+${f1(lead.par)}</b> points over replacement from ${lead.adds} adds.</p>
      <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Adds</th><th class="num-cell">Started</th><th class="num-cell">Hit rate</th><th class="num-cell" data-tip="Started points minus what a replacement-level player at that position scored the same week, summed over every start after the add.">Pts over repl.</th><th class="num-cell">Per add</th><th>Best pickup</th></tr></thead><tbody>${tbl}</tbody></table></div>
      <div class="section-title minor" style="margin-top:14px">Ten best pickups</div>
      <div class="table-wrap"><table class="table-compact"><thead><tr><th>Player</th><th>Team</th><th>Added</th><th class="num-cell">Starts</th><th class="num-cell">Started pts</th><th class="num-cell">Over repl.</th></tr></thead><tbody>${top}</tbody></table></div>
      <p class="note" style="margin:8px 0 0">Counts every start after the add week, until the player left that roster. Replacement level is the same weekly position baseline the WAR and trade grades use. ${Math.round(d.matchRate*100)}% of added players could be matched to box scores; the rest count as zero. Team Methot is left out.</p>
    </div>`;
}

function luckGamesData(){
  const games = allGamesForLow().filter(g=>g.oA&&g.oB&&g.oA!=='rm2'&&g.oB!=='rm2'&&!g.playoff&&typeof g.sA==='number'&&typeof g.sB==='number'&&g.sA!==g.sB&&g.sA>0&&g.sB>0);
  const wk = {};
  games.forEach(g=>{ const k = g.year+'|'+g.week; (wk[k]=wk[k]||[]).push(g.sA, g.sB); });
  Object.values(wk).forEach(a=>a.sort((x,y)=>y-x));
  const rows = games.map(g=>{
    const aw = g.sA>g.sB;
    const wS = aw?g.sA:g.sB, lS = aw?g.sB:g.sA, k = g.year+'|'+g.week, all = wk[k];
    return {year:g.year, week:g.week, win:aw?g.tA:g.tB, lose:aw?g.tB:g.tA, wo:aw?g.oA:g.oB, lo:aw?g.oB:g.oA, wS, lS, lRank:all.indexOf(lS)+1, wRank:all.indexOf(wS)+1, n:all.length};
  });
  return {worst: rows.slice().sort((a,b)=>b.lS-a.lS).slice(0,8), steals: rows.slice().sort((a,b)=>a.wS-b.wS).slice(0,8)};
}
function luckGamesHtml(){
  const d = luckGamesData(); const f1 = v=>v.toFixed(1);
  const ord = k=>k+(["th","st","nd","rd"][(k%100>10&&k%100<14)?0:Math.min(k%10,4)%4]||"th");
  const w = d.worst.map(r=>`<tr><td>${r.year} wk ${r.week}</td><td>${currentTeamName(r.lo)} <span class="note">lost</span></td><td class="num-cell" style="font-weight:700">${f1(r.lS)}</td><td class="num-cell">${ord(r.lRank)} of ${r.n}</td><td>${currentTeamName(r.wo)} <span class="note">${f1(r.wS)}</span></td></tr>`).join('');
  const s = d.steals.map(r=>`<tr><td>${r.year} wk ${r.week}</td><td>${currentTeamName(r.wo)} <span class="note">won</span></td><td class="num-cell" style="font-weight:700">${f1(r.wS)}</td><td class="num-cell">${ord(r.wRank)} of ${r.n}</td><td>${currentTeamName(r.lo)} <span class="note">${f1(r.lS)}</span></td></tr>`).join('');
  return `<div id="jump-luckgames" class="section-title" style="margin-top:32px">${iconSvg('target')}Worst Beats &amp; Best Steals <span class="sub">the highest score that lost and the lowest that won</span></div>
  <div class="card" style="padding:12px 16px">
    <p style="margin:0 0 8px"><b>${currentTeamName(d.worst[0].lo)}</b> scored ${f1(d.worst[0].lS)} in ${d.worst[0].year} week ${d.worst[0].week} and still lost, the worst beat on record. <b>${currentTeamName(d.steals[0].wo)}</b> won with only ${f1(d.steals[0].wS)} in ${d.steals[0].year} week ${d.steals[0].week}, the best steal.</p>
    <div class="section-title minor">Worst beats</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>When</th><th>Loser</th><th class="num-cell">Score</th><th class="num-cell">Week rank</th><th>Beaten by</th></tr></thead><tbody>${w}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">Best steals</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>When</th><th>Winner</th><th class="num-cell">Score</th><th class="num-cell">Week rank</th><th>Beat</th></tr></thead><tbody>${s}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">Regular season only. Week rank is where the score finished among every team's score that week. 2024 week 18 and Team Methot are left out.</p>
  </div>`;
}

function dynastyData(){
  const years = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const ids = allOwnerIdsSorted().filter(id=>id!=='rm2' && years.some(y=>SEASONS[y].some(t=>t.owner===id)));
  return ids.map(id=>{
    const per = years.map(y=>{ const t = SEASONS[y].find(x=>x.owner===id); if(!t) return {y,none:true};
      const made = PLAYOFF_QUALIFIERS[y] ? PLAYOFF_QUALIFIERS[y].includes(id) : (t.titles>0);
      return {y, made, champ:t.titles>0, rank:t.rank, last:t.rank===SEASONS[y].length}; });
    const played = per.filter(p=>!p.none);
    let cur=0; for(let i=played.length-1;i>=0;i--){ if(played[i].made) cur++; else break; }
    let longest=0, run=0; played.forEach(p=>{ if(p.made){ run++; longest=Math.max(longest,run); } else run=0; });
    const titles = played.filter(p=>p.champ).length;
    const lastTitle = played.filter(p=>p.champ).map(p=>p.y).pop();
    const lastYear = years[years.length-1];
    const drought = lastTitle ? lastYear-lastTitle : null;
    return {id, per, played:played.length, trips:played.filter(p=>p.made).length, cur, longest, titles, lastTitle, drought, lastPlace:played.filter(p=>p.last).length};
  }).sort((a,b)=>(b.titles-a.titles)||(b.cur-a.cur)||(b.trips-a.trips));
}
function dynastyHtml(){
  const d = dynastyData(); if(!d.length) return '';
  const years = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const dot = p=> p.none ? '<span class="dy dy-none" title="not in league">&middot;</span>' : p.champ ? `<span class="dy dy-champ" title="${p.y}: champion">&#127942;</span>` : p.made ? `<span class="dy dy-in" title="${p.y}: made playoffs (finished #${p.rank})">&#9679;</span>` : p.last ? `<span class="dy dy-last" title="${p.y}: last place">&#9660;</span>` : `<span class="dy dy-out" title="${p.y}: missed playoffs (finished #${p.rank})">&#9675;</span>`;
  const rows = d.map(r=>`<tr><td class="team-name">${currentTeamName(r.id)}</td><td class="num-cell">${r.titles}</td><td class="num-cell">${r.lastTitle?r.lastTitle:'&mdash;'}</td><td class="num-cell">${r.drought==null?'never won':r.drought===0?'reigning':r.drought+' yr'+(r.drought>1?'s':'')}</td><td class="num-cell">${r.cur}</td><td class="num-cell">${r.longest}</td><td class="num-cell">${r.trips}/${r.played}</td><td><span class="dy-strip">${r.per.map(dot).join('')}</span></td></tr>`).join('');
  const streak = d.slice().sort((a,b)=>b.cur-a.cur)[0], drought = d.filter(r=>r.drought!=null).sort((a,b)=>b.drought-a.drought)[0], never = d.filter(r=>r.titles===0 && r.played===years.length);
  return `<div id="jump-dynasty" class="section-title" style="margin-top:32px">${iconSvg('timeline')}Dynasty Tracker <span class="sub">playoff streaks and title droughts, ${FINAL_YEARS}</span></div>
  <div class="card" style="padding:12px 16px">
    <p style="margin:0 0 8px">${streak.cur>0?`<b>${currentTeamName(streak.id)}</b> has the longest active playoff run at ${streak.cur} season${streak.cur>1?'s':''}. `:''}${drought?`<b>${currentTeamName(drought.id)}</b> last won a title in ${drought.lastTitle}, ${drought.drought===0?'the most recent season':drought.drought+' season'+(drought.drought>1?'s':'')+' ago'}. `:''}${never.length?`${never.length} team${never.length>1?'s have':' has'} played every season without a title.`:''}</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Titles</th><th class="num-cell">Last title</th><th class="num-cell">Drought</th><th class="num-cell">Active streak</th><th class="num-cell">Longest streak</th><th class="num-cell">Playoffs</th><th>${years.join(' ')}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">&#127942; champion &nbsp; &#9679; playoffs &nbsp; &#9675; missed &nbsp; &#9660; last place. Completed seasons only; ${currentSeasonInProgressYear()||'the current season'} joins once it ends.</p>
  </div>`;
}

// ---- Franchise Grade v2: eight graded categories on a curve, with a plain-language reason ----
const FG_CATS = [
  {key:'results',  label:'Results',     w:22, tip:'Win percentage and average finish.'},
  {key:'playoffs', label:'Playoffs',    w:20, tip:'Playoff trips, semifinals and titles.'},
  {key:'scoring',  label:'Scoring',     w:14, tip:'Average points per game.'},
  {key:'consistency', label:'Consistency', w:6, tip:'How steady the weekly score is. Lower swings grade higher.'},
  {key:'drafting', label:'Drafting',    w:10, tip:'Draft class grade.'},
  {key:'waivers',  label:'Waivers',     w:6, tip:'Points over replacement from pickups.'},
  {key:'trades',   label:'Trades',      w:6, tip:'Net points over replacement from trades.'},
  {key:'lineup',   label:'Lineup',      w:10, tip:'Share of the best possible lineup actually started.'}
];
let _fgCache = null;
function luckByOwner(){
  const out = {}, wk = {};
  allGamesForLow().filter(g=>!g.playoff&&typeof g.sA==='number'&&typeof g.sB==='number'&&g.sA>0&&g.sB>0).forEach(g=>{ const k=g.year+'|'+g.week; (wk[k]=wk[k]||[]).push(g); });
  Object.values(wk).forEach(gs=>{
    const all = []; gs.forEach(g=>{ all.push(g.sA, g.sB); });
    gs.forEach(g=>[[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([o,s,opp])=>{ if(!o||o==='rm2') return; const exp = all.filter(x=>x<s).length/(all.length-1); const act = s>opp?1:s===opp?0.5:0; out[o] = (out[o]||0) + act - exp; }));
  });
  return out;
}
function franchiseGradesV2(){
  if(_fgCache) return _fgCache;
  const years = Object.keys(SEASONS).map(Number);
  const ids = allOwnerIdsSorted().filter(id=>id!=='rm2' && years.some(y=>SEASONS[y].some(t=>t.owner===id)));
  const games = allGamesForLow().filter(g=>!g.playoff&&typeof g.sA==='number'&&typeof g.sB==='number'&&g.sA>0&&g.sB>0);
  const sc = {}; games.forEach(g=>{ if(g.oA) (sc[g.oA]=sc[g.oA]||[]).push(g.sA); if(g.oB) (sc[g.oB]=sc[g.oB]||[]).push(g.sB); });
  const draftRows = draftGradeByOwner(); const wv = waiverValueData(); const bench = {}; benchPointsLeftByOwner().forEach(r=>{ bench[r.owner]=r; });
  const raw = {};
  ids.forEach(id=>{
    const seasons = years.map(y=>SEASONS[y].find(t=>t.owner===id)).filter(Boolean);
    const w = seasons.reduce((a,t)=>a+t.w,0), l = seasons.reduce((a,t)=>a+t.l,0);
    const avgRank = seasons.reduce((a,t)=>a+t.rank,0)/seasons.length;
    const titles = seasons.reduce((a,t)=>a+t.titles,0);
    const r = {};
    r.results = 0.55*(w/(w+l||1)) + 0.45*((12-avgRank)/11);
    r.playoffs = 0.45*playoffAppearanceRate(id) + 0.25*semifinalAppearanceRate(id) + 0.30*Math.min(titles,2)/2;
    const s = sc[id]||[];
    if(s.length){ const m = s.reduce((a,b)=>a+b,0)/s.length; const sd = Math.sqrt(s.reduce((a,b)=>a+(b-m)*(b-m),0)/s.length); r.scoring = m; r.consistency = -(sd/m); }
    if(draftRows.some(x=>x.owner===id)){ const dg = franchiseDraftGradeFor(id); if(dg && isFinite(dg.score)) r.drafting = dg.score; }
    const wo = wv.owners.find(x=>x.owner===id); if(wo) r.waivers = wo.par;
    const ts = teamTradeSummary(id); if(ts && ts.trades>0) r.trades = ts.netValue;
    const b = bench[id]; if(b && b.optimal>0) r.lineup = b.actual/b.optimal;
    raw[id] = r;
  });
  const comp = {};
  ids.forEach(id=>{ comp[id] = {}; });
  FG_CATS.forEach(c=>{
    const vals = ids.filter(id=>raw[id][c.key]!=null).map(id=>raw[id][c.key]);
    if(vals.length<3) return;
    const m = vals.reduce((a,b)=>a+b,0)/vals.length, sd = Math.sqrt(vals.reduce((a,b)=>a+(b-m)*(b-m),0)/vals.length) || 1;
    ids.forEach(id=>{ if(raw[id][c.key]!=null) comp[id][c.key] = Math.max(45, Math.min(100, 76 + 11*(raw[id][c.key]-m)/sd)); });
  });
  const wavg = {};
  ids.forEach(id=>{ let tw=0, ts=0; FG_CATS.forEach(c=>{ if(comp[id][c.key]!=null){ tw+=c.w; ts+=c.w*comp[id][c.key]; } }); wavg[id] = tw? ts/tw : 76; });
  const vals = ids.map(id=>wavg[id]); const mean = vals.reduce((a,b)=>a+b,0)/vals.length; const sd = Math.sqrt(vals.reduce((a,b)=>a+(b-mean)*(b-mean),0)/vals.length) || 1;
  const k = Math.max(1, Math.min(2.6, 8.5/sd));
  const byId = {}; const rank = ids.slice().sort((a,b)=>wavg[b]-wavg[a]);
  const luck = luckByOwner();
  ids.forEach(id=>{
    const score = Math.max(0, Math.min(100, 76 + k*(wavg[id]-mean)));
    const parts = FG_CATS.filter(c=>comp[id][c.key]!=null).map(c=>({key:c.key,label:c.label,score:comp[id][c.key],letter:letterGrade(comp[id][c.key]),w:c.w}));
    const up = parts.slice().sort((a,b)=>(b.score-76)*b.w-(a.score-76)*a.w).filter(p=>p.score>=82).slice(0,2);
    const down = parts.slice().sort((a,b)=>(a.score-76)*a.w-(b.score-76)*b.w).filter(p=>p.score<=70).slice(0,2);
    const fmt = a=>a.map(p=>`${p.label} (${p.letter})`).join(' and '); const vb = (a,s,pl)=>a.length>1?pl:s;
    let why;
    if(up.length && down.length) why = `${fmt(up)} ${vb(up,'carries','carry')} the grade; ${fmt(down)} ${vb(down,'holds','hold')} it back.`;
    else if(up.length) why = `${fmt(up)} ${vb(up,'lifts','lift')} the grade, and nothing drags it down.`;
    else if(down.length) why = `${fmt(down)} ${vb(down,'pulls','pull')} the grade down, with no category standing out as a strength.`;
    else why = 'Every category sits near the league middle.';
    byId[id] = {id, score, letter:letterGrade(score), parts, why, rank:rank.indexOf(id)+1, of:ids.length};
  });
  return _fgCache = {byId, order: rank.map(id=>byId[id]), luck};
}
function franchiseGradesHtml(){
  const g = franchiseGradesV2(); if(!g.order.length) return '';
  const hue = s=>Math.max(0, Math.min(120, (s-55)*2.4));
  const cards = g.order.map(r=>`<div class="fg-card"><div class="fg-head"><div class="fg-badge" style="background:hsl(${hue(r.score)} 55% 38%)">${r.letter}</div><div><div class="fg-name">${currentTeamName(r.id)}</div><div class="fg-score">${r.score.toFixed(1)} &middot; ${r.rank} of ${r.of}</div></div></div><div class="fg-luck">Luck ${g.luck[r.id]==null?'n/a':(g.luck[r.id]>=0?'+':'')+g.luck[r.id].toFixed(1)+' wins vs expected'} <span class="note">(not graded)</span></div><div class="fg-why">${r.why}</div><div class="fg-bars">${r.parts.map(p=>`<div class="fg-row" title="${(FG_CATS.find(c=>c.key===p.key)||{}).tip||''}"><span class="fg-lab">${p.label}</span><span class="fg-track"><span class="fg-fill" style="width:${Math.max(4,Math.min(100,(p.score-45)/55*100)).toFixed(0)}%;background:hsl(${hue(p.score)} 55% 42%)"></span></span><span class="fg-let">${p.letter}</span></div>`).join('')}</div></div>`).join('');
  return `<div id="jump-franchisegrades" class="section-title">${iconSvg('standings')}Franchise Grades <span class="sub">eight categories, graded on a curve across the league</span></div>
  <div class="fg-grid">${cards}</div>
  <p class="note" style="margin:6px 0 14px">Each category is scored against the other teams (an average team lands near a C+), then weighted: Results 22, Playoffs 20, Scoring 14, Drafting 10, Lineup 10, Consistency 6, Waivers 6, Trades 6. A category with no data for a team (no trades yet, say) is left out and the rest are re-weighted. Luck is not graded. The overall number is stretched so the league spans a normal range of letters. Team Methot is left out.</p>`;
}

function pageHistory(){
  const years = [2025,2024,2023,2022];
  const cs = careerStats();
  const standingIds = allOwnerIdsSorted().filter(id=>id!=="rm2" && cs[id].years>0);
  const benchById = {};
  benchPointsLeftByOwner().forEach(r=>{ benchById[r.owner] = r; });
  const liveYr = currentSeasonInProgressYear();
  const livePfPa = {};
  if(liveYr) computeCurrentStandings(liveYr).forEach(r=>{ if(r.games>0) livePfPa[r.owner] = {pf:r.pf, pa:r.pa}; });
  const standingRows = standingIds.map(id=>{
    const s = {...cs[id]};
    if(livePfPa[id]){ s.pf += livePfPa[id].pf; s.pa += livePfPa[id].pa; s.pfYears = (s.pfYears||0) + 1; }
    const avgRank = s.ranks.reduce((a,b)=>a+b,0)/s.ranks.length;
    const pct = s.w/(s.w+s.l);
    const grade = teamGrade(id);
    const playoffs = PLAYOFF_APPEARANCES[id]||0;
    return {id, ...s, avgRank, pct, grade, playoffs};
  }).sort((a,b)=> b.grade-a.grade);

  return `
    ${franchiseGradesHtml()}
    <div class="section-title">${iconSvg('timeline')}League History Timeline <span class="sub">champions, franchise changes, and all-time records</span></div>
    ${renderTimelineHtml()}

    <div class="section-title">${iconSvg('grid')}All-Time Results <span class="sub">${FINAL_YEARS}${currentSeasonInProgressYear()?` &middot; W-L and Win% include ${currentSeasonInProgressYear()} to date`:''}</span></div>
    <div class="view-toggle" style="margin-bottom:12px">
      <button type="button" id="stdViewBtn" class="toggle-btn active">Standard</button>
      <button type="button" id="extViewBtn" class="toggle-btn">Extended</button>
    </div>
    <div class="view-toggle" id="recScopeToggle" style="margin-bottom:12px">
      <button type="button" class="toggle-btn active" data-scope="reg">Regular season</button>
      <button type="button" class="toggle-btn" data-scope="all">Including playoffs</button>
    </div>
    <div class="table-wrap freeze-col">
    <table id="standingsTable" class="sortable">
      <thead><tr>
        <th>Team</th><th class="num-cell">Grade</th><th class="num-cell">W</th><th class="num-cell">L</th>
        <th class="num-cell">Win%</th><th class="num-cell">Titles</th><th class="num-cell">Avg. finish</th>
        <th class="num-cell">Playoff W-L*</th><th class="num-cell" data-tip="All-time points for, regular season only (2022 on, current season to date). Switch to Including playoffs to add points from real playoff-bracket games.">PF</th><th class="num-cell" data-tip="All-time points against, regular season only (2022 on, current season to date). Switch to Including playoffs to add points against in real playoff-bracket games.">PA</th>
        <th class="num-cell ext-col">Blowout W</th><th class="num-cell ext-col">Blowout L</th>
        <th class="num-cell ext-col" data-tip="Weeks in 1st place: regular-season weeks this team sat first in the standings after that week's games.">Weeks in 1st</th><th class="num-cell ext-col">xW</th><th class="num-cell ext-col">xL</th>
        <th class="num-cell ext-col">Bench Left**</th>
      </tr></thead>
      <tbody>
        ${standingRows.map(r=>{
          const ext = extendedStandingsStats(r.id);
          const bench = benchById[r.id];
          return `<tr>
          <td class="team-name">${currentTeamName(r.id)}</td>
          <td class="num-cell" style="font-weight:700;color:var(--gold-deep)">${r.grade.toFixed(1)}</td>
          <td class="num-cell" data-reg="${r.w}" data-all="${r.w+ext.playoffW}">${r.w}</td>
          <td class="num-cell" data-reg="${r.l}" data-all="${r.l+ext.playoffL}">${r.l}</td>
          <td class="num-cell" data-reg="${pctFmt(r.pct)}" data-all="${pctFmt((r.w+ext.playoffW)/((r.w+ext.playoffW+r.l+ext.playoffL)||1))}">${pctFmt(r.pct)}</td>
          <td class="num-cell">${r.titles || 0}</td>
          <td class="num-cell">${r.avgRank.toFixed(1)}</td>
          <td class="num-cell">${ext.playoffW}-${ext.playoffL}</td>
          <td class="num-cell" data-reg="${r.pfYears? fmtPts(r.pf) : '&mdash;'}" data-all="${r.pfYears? fmtPts(r.pf+ext.playoffPF) : '&mdash;'}">${r.pfYears? fmtPts(r.pf) : '&mdash;'}</td>
          <td class="num-cell" data-reg="${r.pfYears? fmtPts(r.pa) : '&mdash;'}" data-all="${r.pfYears? fmtPts(r.pa+ext.playoffPA) : '&mdash;'}">${r.pfYears? fmtPts(r.pa) : '&mdash;'}</td>
          <td class="num-cell ext-col">${ext.blowoutW}</td>
          <td class="num-cell ext-col">${ext.blowoutL}</td>
          <td class="num-cell ext-col">${ext.weeksFirst}</td>
          <td class="num-cell ext-col">${ext.xW}</td>
          <td class="num-cell ext-col">${ext.xL}</td>
          <td class="num-cell ext-col">${bench? bench.left.toFixed(1) : '&mdash;'}</td>
        </tr>`;
        }).join("")}
      </tbody>
    </table>
    </div>
    <p class="note" style="margin-top:6px">**Bench Left is career total points left on the bench, ${DATA_YEARS} only (see the Records &amp; Awards page for the full explanation and per-week rate).${currentSeasonInProgressYear()?` Grade, Titles, Avg. finish, and Avg. PF/PA are season-final stats and don't include ${currentSeasonInProgressYear()} until it's complete.`:''}</p>

    ${renderDivisionChampionsHtml()}

    ${renderCommissionersCupHistoryHtml()}

    ${dynastyHtml()}

    <div class="section-title" style="margin-top:32px">League Parity Over Time <span class="sub">how evenly matched the league was each year; lower means more balanced</span></div>
    <div class="chart-wrap" style="height:320px"><div class="chart-skeleton" id="skel-chartParity"></div><canvas id="chartParity"></canvas></div>

    <div class="section-title" style="margin-top:32px">Playoff Bracket Heat Map <span class="sub">how far each team advanced, by year</span></div>
    ${renderBracketHeatmapHtml()}

    <div class="section-title" style="margin-top:32px">Best &amp; Worst Teams of All Time <span class="sub">every completed team-season, ${FINAL_YEARS}, ranked</span></div>
    ${renderSeasonGradesSection('history')}

    <div class="section-title" style="margin-top:32px">Season by Season <span class="sub">final standings for every year</span></div>
    ${years.map(year=>{
      const roster = [...SEASONS[year]].sort((a,b)=>a.rank-b.rank);
      const champ = roster.find(t=>t.titles>0) || roster[0];
      const hasWeekly = !!MATCHUPS[year];
      const hasConf = roster[0].conf!=null;
      const gbs = gbSplit(roster, gbSpotsFor(year), PLAYOFF_QUALIFIERS[year]);
      const sos = hasWeekly ? computeSOS(year) : null;
      const sosById = {};
      if(sos) sos.forEach((r,i)=>{ sosById[r.id] = {rank:i+1, index:r.index}; });
      let highlightsHtml = "";
      if(hasWeekly){
        let closest=null, biggest=null;
        MATCHUPS[year].forEach(week=>{
          week.g.forEach(([tA,sA,tB,sB])=>{
            const diff = Math.abs(sA-sB);
            const rec = {week:week.w, playoff:week.playoff, tA,sA,tB,sB,diff};
            if(!closest || diff<closest.diff) closest=rec;
            if(!biggest || diff>biggest.diff) biggest=rec;
          });
        });
        highlightsHtml = `
          <div class="highlights">
            <span class="pill">Closest game: <b>${closest.tA} ${closest.sA} &ndash; ${closest.sB} ${closest.tB}</b> (Wk ${closest.week}${closest.playoff?', '+closest.playoff:''})</span>
            <span class="pill">Biggest blowout: <b>${biggest.tA} ${biggest.sA} &ndash; ${biggest.sB} ${biggest.tB}</b> (Wk ${biggest.week}${biggest.playoff?', '+biggest.playoff:''})</span>
          </div>`;
      } else {
        highlightsHtml = `<p class="note">Weekly scores not available for ${year} &mdash; only final standings.</p>`;
      }
      return `
      <div class="season-card">
        <div class="season-head" data-year="${year}">
          <div>
            <div class="yr">${year}</div>
            <div class="champ-line">🏆 ${champ.team}</div>
          </div>
          <div class="toggle">expand <span class="expand-glyph">&#9662;</span></div>
        </div>
        <div class="season-body" id="season-${year}">
          <div class="report-section">
            <h4>Recap</h4>
            <div class="recap-body" style="font-size:14px;line-height:1.6;margin:0 0 14px">${generateRecap(year)}</div>
          </div>
          ${highlightsHtml}
          <table class="sortable">
            <thead><tr><th>#</th><th>Team</th>${hasConf?'<th>Div</th>':''}<th class="num-cell">W</th><th class="num-cell">L</th><th class="num-cell">Win%</th>${gbHeadHtml(gbs)}${roster[0].pf!=null?'<th class="num-cell">PF</th><th class="num-cell">PA</th>':''}${sos?'<th class="num-cell">SOS Rank</th><th class="num-cell">SOS</th>':''}</tr></thead>
            <tbody>
              ${roster.map(t=>`<tr>
                <td><span class="rank-badge ${t.rank===1?'gold':''}">${t.rank}</span></td>
                <td class="team-name">${t.team}</td>
                ${hasConf?`<td>${t.conf}</td>`:''}
                <td class="num-cell">${t.w}</td>
                <td class="num-cell">${t.l}</td>
                <td class="num-cell">${pctFmt(t.pct)}</td>
                ${gbCellsHtml(gbs, t.owner)}
                ${t.pf!=null?`<td class="num-cell">${t.pf.toFixed(1)}</td><td class="num-cell">${t.pa.toFixed(1)}</td>`:''}
                ${sos?`<td class="num-cell">${sosById[t.owner]?sosById[t.owner].rank:'&mdash;'}</td><td class="num-cell">${sosById[t.owner]?sosById[t.owner].index.toFixed(1):'&mdash;'}</td>`:''}
              </tr>`).join("")}
            </tbody>
          </table>
          ${PLAYOFF_QUALIFIERS[year] ? `
          <div class="report-section" style="margin-top:14px">
            <h4>Playoff Info</h4>
            <select onchange="
              const body = this.closest('.season-body');
              body.querySelectorAll('.playoff-info-panel').forEach(el=>el.style.display='none');
              const target = body.querySelector('#playoffinfo-${year}-'+this.value);
              if(target) target.style.display='block';
            ">
              <option value="">Select a view&hellip;</option>
              <option value="bracket">Playoff Bracket</option>
              <option value="picture">Playoff Picture</option>
              <option value="race">Final Week Race</option>
            </select>
            <div class="playoff-info-panel" id="playoffinfo-${year}-bracket" style="display:none;margin-top:10px">${renderBracketHtml(year)}</div>
            <div class="playoff-info-panel" id="playoffinfo-${year}-picture" style="display:none;margin-top:10px">${renderPlayoffPictureHtml(year)}</div>
            <div class="playoff-info-panel" id="playoffinfo-${year}-race" style="display:none;margin-top:10px">${renderFinalWeekRaceHtml(year)}</div>
          </div>` : ''}
          ${DRAFTS[year] && DRAFTS[year].picks ? `
          <div class="report-section" style="margin-top:14px">
            <h4>Draft Roster</h4>
            <select onchange="
              const body = this.closest('.season-body');
              body.querySelectorAll('.draft-roster-panel').forEach(el=>el.style.display='none');
              const target = body.querySelector('#draftroster-${year}-'+this.value);
              if(target) target.style.display='block';
            ">
              <option value="">Select a team&hellip;</option>
              ${roster.map(t=>`<option value="${t.owner}">${t.team}</option>`).join("")}
            </select>
            ${roster.map(t=>{
              const picks = DRAFTS[year].picks.filter(p=>p.teamOwner===t.owner).sort((a,b)=>a.round-b.round);
              return `<div class="draft-roster-panel" id="draftroster-${year}-${t.owner}" style="display:none;margin-top:10px">
                ${picks.map(p=>`<div style="display:flex;justify-content:space-between;font-size:13px;padding:2px 0;"><span>Round ${p.round}</span><span>${p.player} <span class="note">(${p.position})</span></span></div>`).join("")}
              </div>`;
            }).join("")}
          </div>` : ''}
          ${hasWeekly ? (()=>{
            const seasonWeeks = [...MATCHUPS[year]].sort((a,b)=>b.w-a.w);
            const defWeek = seasonWeeks[0].w;
            return `
          <div class="report-section" style="margin-top:14px">
            <h4>Weekly Report</h4>
            <select class="season-week-pick" data-year="${year}">
              ${seasonWeeks.map(w=>`<option value="${w.w}">Week ${w.w}${w.playoff?' &middot; '+w.playoff:''}</option>`).join("")}
            </select>
            <div class="section-title minor" style="margin-top:12px;">Box Scores <span class="sub">click a matchup to expand</span></div>
            <div id="boxScoresWrap-${year}">${renderBoxScoresHtml(year, defWeek)}</div>
            <div class="section-title minor" style="margin-top:14px;">Busts <span class="sub">Round 1&ndash;3 starters, single-digit week</span></div>
            <div id="weeklyBustsWrap-${year}">${renderWeeklyBustsHtml(year, defWeek)}</div>
            <div class="section-title minor" style="margin-top:14px;">Superlatives</div>
            <div id="weeklyReportWrap-${year}">${renderWeeklyReportHtml(year, defWeek)}</div>
          </div>`;
          })() : ''}
        </div>
      </div>`;
    }).join("")}

    <div class="footnotes">
      <p>League Parity is the standard deviation of final-standings win% across all 12 teams that year, regular season only &mdash; a smaller number means a more competitively balanced league that year. Standard deviation is used instead of a simple best-minus-worst spread so one outlier team (a blowout-good or blowout-bad season) doesn't single-handedly set the number.</p>
      <p>The League History Timeline's Record entry is the current all-time highest single-game score, placed at the year it was set &mdash; not a full history of every time that record changed hands. See the Records &amp; Awards page for the complete Record Book.</p>
      <p>*Playoff W-L is real bracket games only, 2022&ndash;2025 (2022 and 2023 were 4-team brackets). PF and PA are all-time totals across every season with scoring on record, including the current season to date. Team Grade blends win%, average finish, rings, and scoring margin into one 0&ndash;100 number. Blowout W/L (30+ point margin), Weeks in 1st (weeks sitting in 1st place in the standings), and xW/xL cover every year with weekly matchup data on record, including the current season in progress. Team Methot (Ryan Methot, 2022&ndash;2023 only) isn't shown here, separate from Reid Mario's 2024&ndash;2025 tenure in the same roster slot.</p>
      <p>SOS Rank and SOS are Strength of Schedule &mdash; how well every other team would have done on that team's schedule, indexed to that season's league average (100). Available for every season with weekly matchup data (2022 onward).</p>
      <p>Playoff Info (Bracket / Playoff Picture / Final Week Race) is available on any season card with real playoff qualifiers on record (2022&ndash;2025). Playoff Picture and Final Week Race reflect that season's actual result.</p>
      <p>Final Week Race compares each team's cumulative rank right before the season's last regular-season week to the real playoff cutoff line. It's a straightforward positional read, not a full win-probability or tiebreaker simulation.</p>
      <p>Luckiest Win / Unluckiest Loss compare a team's score to others in the same result group that week (lowest-scoring winner, highest-scoring loser) &mdash; not a full win-probability model.</p>
      <p>Standings Boost/Drop compares each team's cumulative rank (regular season only) right before and right after that week, as a simple proxy for how much that week's results reshuffled the race. It isn't a true playoff-odds simulation.</p>
      <p>Best Player by Position isn't available &mdash; it needs individual roster and lineup data broken out by player, which isn't part of this dataset.</p>
      <p>Busts are drafted-round based, not price/ADP based: any starter taken in the first 3 rounds who scored under 10 points that week. It uses whoever actually started them that week, which can differ from who drafted them if the player was traded or picked up off waivers.</p>
    </div>
  `;
}

/* ============ PAGE: MANAGERS ============ */

/* ============ PAGE: RECORDS (head to head, incl. rivalries) ============ */

// A "rivalry" here means a lopsided series, not a competitive one: at least
// 4 meetings, and one side's all-time head-to-head win% is under .400 or
// over .600. Milestones (10th/20th meeting, a 5-5 tie ever reached, longest
// win streak in the series, first meeting since a trade between the two
// teams) only compute and display for pairs that clear that threshold.
function computeRivalries(){
  const games = allGames().filter(g=>g.oA&&g.oB);
  const pairGames = {};
  games.forEach(g=>{
    const key = [g.oA,g.oB].sort().join("|");
    (pairGames[key]=pairGames[key]||[]).push(g);
  });
  const rivalries = [];
  Object.keys(pairGames).forEach(key=>{
    const [a,b] = key.split("|");
    if(a==="rm2" || b==="rm2") return; // Methot's franchise stays out of rivalries
    const meetings = pairGames[key].slice().sort((x,y)=>x.year-y.year||x.week-y.week);
    if(meetings.length<4) return;

    let aWins=0, bWins=0;
    meetings.forEach(g=>{
      const aWon = (g.oA===a) ? g.sA>g.sB : g.sB>g.sA;
      if(aWon) aWins++; else bWins++;
    });
    const pctA = aWins/(aWins+bWins);
    if(!(pctA<0.400 || pctA>0.600)) return;
    const domId = pctA>0.600 ? a : b, domPct = pctA>0.600 ? pctA : 1-pctA;

    const milestones = [];
    if(meetings.length>=10){ const m=meetings[9]; milestones.push({label:"10th meeting", detail:`${m.year} Wk ${m.week}`}); }
    if(meetings.length>=20){ const m=meetings[19]; milestones.push({label:"20th meeting", detail:`${m.year} Wk ${m.week}`}); }

    let ca=0, cb=0, tied55=false, tiedGame=null;
    let curTeam=null, curLen=0, bestStreak={len:0};
    meetings.forEach(g=>{
      const aWon = (g.oA===a) ? g.sA>g.sB : g.sB>g.sA;
      const winner = aWon ? a : b;
      if(aWon) ca++; else cb++;
      if(ca===5 && cb===5){ tied55=true; tiedGame=g; }
      if(winner===curTeam) curLen++; else { curTeam=winner; curLen=1; }
      if(curLen>bestStreak.len) bestStreak = {len:curLen, team:winner, end:g};
    });
    if(tied55) milestones.push({label:"Series tied 5-5", detail:`${tiedGame.year} Wk ${tiedGame.week}`});
    if(bestStreak.len>=3) milestones.push({label:"Longest win streak", detail:`${currentTeamName(bestStreak.team)} won ${bestStreak.len} straight (through ${bestStreak.end.year} Wk ${bestStreak.end.week})`});

    const pairTrades = TRADES.filter(t=>(t.teamA===a&&t.teamB===b)||(t.teamA===b&&t.teamB===a));
    if(pairTrades.length){
      const lastTradeYear = Math.max(...pairTrades.map(t=>t.year));
      const nextMeeting = meetings.find(g=>g.year>lastTradeYear);
      if(nextMeeting) milestones.push({label:"First meeting since a trade", detail:`${nextMeeting.year} Wk ${nextMeeting.week} (traded in ${lastTradeYear})`});
    }

    rivalries.push({a,b,meetings,aWins,bWins,pctA,domId,domPct,milestones});
  });
  return rivalries.sort((x,y)=>y.domPct-x.domPct || y.meetings.length-x.meetings.length);
}

// Rivalry network graph -- one node per team, arranged in a circle, with an
// edge for every pair that's played at least once. Edge thickness scales with
// games played; edge color flags how lopsided the series is (green = close,
// gold = a real edge, red = dominant). Positions/edges are computed once here
// and rendered as static SVG, so no layout engine or client-side physics sim
// is needed for a graph this small (11 nodes).
// Wraps a team name onto up to 3 short lines so it fits inside a node circle
// -- greedy word-wrap by character count, not measured text width (good
// enough at a fixed font-size/circle-size pairing).
function wrapTeamLabel(name, maxCharsPerLine){
  const words = name.split(" ");
  const lines = [];
  let cur = "";
  words.forEach(w=>{
    const next = cur ? cur + " " + w : w;
    if(next.length > maxCharsPerLine && cur){ lines.push(cur); cur = w; }
    else cur = next;
  });
  if(cur) lines.push(cur);
  if(lines.length > 3){
    const head = lines.slice(0,2);
    head.push(lines.slice(2).join(" "));
    return head;
  }
  return lines;
}

function renderRivalryNetworkSvg(ids){
  const n = ids.length;
  const size = 640, radius = 258, cx = size/2, cy = size/2, nodeR = 52;
  const positions = {};
  ids.forEach((id,i)=>{
    const angle = (2*Math.PI*i/n) - Math.PI/2;
    positions[id] = { x: cx + radius*Math.cos(angle), y: cy + radius*Math.sin(angle) };
  });
  const edges = [];
  let maxGames = 1;
  for(let i=0;i<ids.length;i++){
    for(let j=i+1;j<ids.length;j++){
      const idA = ids[i], idB = ids[j];
      const rec = h2hRecord(idA, idB);
      const games = rec.aWins + rec.bWins;
      if(!games) continue;
      maxGames = Math.max(maxGames, games);
      edges.push({idA, idB, games, aWins:rec.aWins, bWins:rec.bWins});
    }
  }
  const edgesSvg = edges.map(e=>{
    const p1 = positions[e.idA], p2 = positions[e.idB];
    const width = 1.5 + (e.games/maxGames)*5.5;
    const diff = Math.abs(e.aWins - e.bWins);
    const color = diff>=4 ? 'var(--red-muted)' : diff>=2 ? 'var(--gold)' : 'var(--green)';
    const leaderId = e.aWins>=e.bWins ? e.idA : e.idB;
    const tip = e.aWins===e.bWins
      ? `${currentTeamName(e.idA)} and ${currentTeamName(e.idB)} are tied ${e.aWins}-${e.bWins}`
      : `${currentTeamName(leaderId)} leads ${Math.max(e.aWins,e.bWins)}-${Math.min(e.aWins,e.bWins)}`;
    return `<line class="rn-edge" data-a="${e.idA}" data-b="${e.idB}" data-base-width="${width.toFixed(1)}" x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${color}" stroke-width="${width.toFixed(1)}" stroke-linecap="round" opacity="0.7" data-tip="${tip} (${e.games} meeting${e.games===1?'':'s'})"></line>`;
  }).join("");
  const nodesSvg = ids.map(id=>{
    const p = positions[id];
    const lines = wrapTeamLabel(currentTeamName(id), 10);
    const lineHeight = 14.5;
    const startY = p.y - ((lines.length-1)*lineHeight)/2;
    const tspans = lines.map((line,i)=>`<tspan x="${p.x.toFixed(1)}" y="${(startY+i*lineHeight).toFixed(1)}">${line}</tspan>`).join("");
    return `<g class="rn-node" data-owner="${id}" tabindex="0" role="button" aria-label="${currentTeamName(id)}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${nodeR}" fill="var(--panel)" stroke="var(--gold-deep)" stroke-width="2"></circle><text text-anchor="middle" dominant-baseline="central" font-family="var(--font-display)" font-weight="700" font-size="12.5" fill="var(--text)">${tspans}</text></g>`;
  }).join("");
  return `<svg viewBox="0 0 ${size} ${size}" class="rivalry-network-svg" role="img" aria-label="Rivalry network graph"><g>${edgesSvg}</g><g>${nodesSvg}</g></svg>`;
}

// Click a node in the rivalry network to isolate that team's rivalries --
// its own edges and the teams on the other end stay lit, everything else
// dims. Clicking the same node again (or the background) clears it.
function setupRivalryNetworkClicks(){
  const svg = document.querySelector(".rivalry-network-svg");
  if(!svg) return;
  const nodes = [...svg.querySelectorAll(".rn-node")];
  const edges = [...svg.querySelectorAll(".rn-edge")];
  let selected = null;

  function clear(){
    selected = null;
    nodes.forEach(n=>n.classList.remove("rn-dim","rn-selected"));
    edges.forEach(e=>e.classList.remove("rn-dim","rn-active"));
  }
  function select(ownerId){
    selected = ownerId;
    nodes.forEach(n=>{
      const connected = n.dataset.owner === ownerId || edges.some(e=>
        (e.dataset.a===ownerId && e.dataset.b===n.dataset.owner) ||
        (e.dataset.b===ownerId && e.dataset.a===n.dataset.owner));
      n.classList.toggle("rn-selected", n.dataset.owner===ownerId);
      n.classList.toggle("rn-dim", !connected);
    });
    edges.forEach(e=>{
      const involved = e.dataset.a===ownerId || e.dataset.b===ownerId;
      e.classList.toggle("rn-active", involved);
      e.classList.toggle("rn-dim", !involved);
    });
  }
  nodes.forEach(n=>{
    n.addEventListener("click", ev=>{
      ev.stopPropagation();
      const id = n.dataset.owner;
      if(selected === id) clear(); else select(id);
    });
    n.addEventListener("keydown", ev=>{
      if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); n.dispatchEvent(new Event("click", {bubbles:true})); }
    });
  });
  svg.addEventListener("click", ()=>{ if(selected) clear(); });
}

window.RIVTAB = window.RIVTAB || 'compare';
window.rivTab = function(k){
  window.RIVTAB = k;
  document.querySelectorAll('.riv-pane').forEach(p=>{ p.hidden = p.dataset.pane!==k; });
  document.querySelectorAll('#rivTabs button').forEach(b=>b.classList.toggle('active', b.dataset.riv===k));
};
function pageRecords(){
  const ids = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const games = allGames().filter(g=>g.oA&&g.oB);

  let closest=null, biggest=null, highest=null, lowest=null;
  games.forEach(g=>{
    const diff = Math.abs(g.sA-g.sB);
    const total = g.sA+g.sB;
    if(!closest||diff<closest.diff) closest={...g,diff};
    if(!biggest||diff>biggest.diff) biggest={...g,diff};
    if(!highest||total>highest.total) highest={...g,total};
    if(!lowest||total<lowest.total) lowest={...g,total};
  });

  function gameLine(g){
    return `${g.tA} ${g.sA} &ndash; ${g.sB} ${g.tB} <span class="note">(${g.year}, Wk ${g.week}${g.champ?' · Championship':g.playoff?' · '+g.playoff:''})</span>`;
  }

  return `
    <div class="section-title">${iconSvg('h2h')}Rivalries <span class="sub">${DATA_YEARS} matchup data</span></div>
    <div class="riv-tabs"><span class="seg" id="rivTabs">${[['compare','Head-to-Head'],['network','Network'],['grid','Full Grid'],['series','All Series']].map(([k,l])=>`<button type="button" data-riv="${k}" class="${window.RIVTAB===k?'active':''}" onclick="rivTab('${k}')">${l}</button>`).join('')}</span></div>
    <div class="riv-pane" data-pane="compare"${window.RIVTAB==='compare'?'':' hidden'}>
    <p class="note">Pick two teams to see their record against each other and how they compare career-wide.</p>
    <div class="grid cols-2" style="margin:14px 0 24px">
      <select id="ownerA">${ids.map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}</select>
      <select id="ownerB">${ids.map((id,i)=>`<option value="${id}" ${i===1?'selected':''}>${currentTeamName(id)}</option>`).join("")}</select>
    </div>
    <div id="h2h-result"></div>
    <div id="rivalryReport"></div>

    </div>
    <div class="riv-pane" data-pane="network"${window.RIVTAB==='network'?'':' hidden'}>
    <p class="note" style="margin-bottom:10px">Every team that's played every other team at least once, as a network &mdash; hover a line for the series record, or click a team to isolate its rivalries. Green lines are close series, gold is a real edge, red is dominance.</p>
    <div class="rivalry-network-wrap">${renderRivalryNetworkSvg(ids)}</div>

    </div>
    <div class="riv-pane" data-pane="grid"${window.RIVTAB==='grid'?'':' hidden'}>
    <div class="h2h-wrap freeze-col">
    <table>
      <thead><tr><th></th>${ids.map(id=>`<th>${abbrev(currentTeamName(id))}</th>`).join("")}</tr></thead>
      <tbody>
        ${ids.map(rowId=>`<tr>
          <td class="team-name">${currentTeamName(rowId)}</td>
          ${ids.map(colId=>{
            if(rowId===colId) return `<td class="num-cell">&mdash;</td>`;
            const rec = h2hRecord(rowId,colId);
            if(rec.aWins+rec.bWins===0) return `<td class="num-cell" style="color:var(--muted)">0-0</td>`;
            const pct = rec.aWins/(rec.aWins+rec.bWins);
            return `<td class="num-cell" style="background:${gradientColor(pct)}">${rec.aWins}-${rec.bWins}</td>`;
          }).join("")}
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
    </div>
    <div class="riv-pane" data-pane="series"${window.RIVTAB==='series'?'':' hidden'}>
      <p class="note" style="margin-bottom:10px">Every pairing with 3+ meetings. Pairs flagged <b>Rivalry</b> have met at least 4 times with one side's win% under .400 or over .600; hover the flag for milestones.</p>
      ${renderRivalryIndexHtml()}
    <div class="section-title" style="margin-top:28px">Notable Games</div>
    <div class="grid cols-4">
      <div class="card"><div class="rv-nh">Closest margin ever</div>${gameLine(closest)}</div>
      <div class="card"><div class="rv-nh">Biggest blowout</div>${gameLine(biggest)}</div>
      <div class="card"><div class="rv-nh">Highest combined score</div>${gameLine(highest)}</div>
      <div class="card"><div class="rv-nh">Lowest combined score</div>${gameLine(lowest)}</div>
    </div>

    </div>

    <div class="footnotes">
      <p>Head-to-Head, Full Grid, All Series, and Notable Games cover every season with matchup data (${DATA_YEARS}). Full Grid rows show the row team's record against the column team. Ryan Methot (2022&ndash;2023 only) isn't listed as a team here; his games still count in each opponent's records.</p>
      <p>A pairing counts as a Rivalry once they've met at least 4 times and one side's all-time head-to-head win% is under .400 or over .600 &mdash; this flags lopsided series, not close ones, so a pairing with a near-even record never shows here even with many meetings. Milestones only compute for flagged pairs: 10th/20th meeting, a point in the series where it was tied 5-5, the longest win streak either side has put together in the matchup (3+ games), and the first meeting after the two teams last made a trade with each other. "Series tied 5-5" and "First meeting since a trade" only show when the series' own history actually produced that moment &mdash; a lopsided series won't always have passed through a 5-5 tie, and "first meeting since a trade" only checks whether a later season's meeting followed a trade year, not same-season sequencing (matchup data has no calendar dates, only week numbers).</p>
    </div>
  `;
}

// ---- Rivalries: expanded rivalry report for any two teams -------------------
// Everything below is computed from MATCHUPS / PLAYER_SCORES / TRADES /
// FULL_SCHEDULE for the two picked teams: series stats and streaks, margin by
// meeting, season-by-season record, position production against each other vs.
// their usual, best individual games, trades between them, and next meeting.
function rrRoster(year, week, teamName){
  const wk = PLAYER_SCORES[year] && PLAYER_SCORES[year][String(week)];
  if(!wk) return null;
  if(wk[teamName]) return wk[teamName];
  const norm = s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
  const key = Object.keys(wk).find(k=>norm(k)===norm(teamName));
  return key ? wk[key] : null;
}
function rrPosTotals(list){
  const out = {QB:0,RB:0,WR:0,TE:0,K:0,'D/ST':0};
  (list||[]).forEach(p=>{ if(!p.bench && p.pos in out) out[p.pos]+=p.pts; });
  return out;
}
function computeRivalryReport(a, b){
  const all = allGames().filter(g=>g.oA&&g.oB);
  const meetings = all.filter(g=>(g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a))
    .sort((x,y)=>x.year-y.year||x.week-y.week).map(g=>{
      const aIsA = g.oA===a;
      return {year:g.year, week:g.week, playoff:g.playoff, champ:g.champ,
        sa:aIsA?g.sA:g.sB, sb:aIsA?g.sB:g.sA, ta:aIsA?g.tA:g.tB, tb:aIsA?g.tB:g.tA};
    });
  meetings.forEach(m=>{ m.margin = m.sa-m.sb; m.winner = m.margin>0?a:b; });
  const n = meetings.length;
  const aWins = meetings.filter(m=>m.margin>0).length, bWins = n-aWins;
  const sum = f=>meetings.reduce((t,m)=>t+f(m),0);
  // streaks
  let cur = null, longest = {[a]:0,[b]:0}, run = 0, prev = null;
  meetings.forEach(m=>{ run = m.winner===prev ? run+1 : 1; prev = m.winner; if(run>longest[m.winner]) longest[m.winner]=run; });
  if(n) cur = {owner:prev, n:run};
  // season splits
  const byYear = {};
  meetings.forEach(m=>{ const y = byYear[m.year] = byYear[m.year]||{year:m.year,a:0,b:0,pa:0,pb:0,g:0}; if(m.margin>0) y.a++; else y.b++; y.pa+=m.sa; y.pb+=m.sb; y.g++; });
  // position production vs this opponent, and usual
  const posKeys = ['QB','RB','WR','TE','K','D/ST'];
  const pos = {};
  [a,b].forEach(id=>{
    const vs = {QB:0,RB:0,WR:0,TE:0,K:0,'D/ST':0}, usual = {QB:0,RB:0,WR:0,TE:0,K:0,'D/ST':0};
    let nVs = 0, nUs = 0;
    const opp = id===a ? b : a;
    all.filter(g=>(g.oA===id||g.oB===id) && !(g.year===2024 && g.week===18)).forEach(g=>{
      const isA = g.oA===id, name = isA?g.tA:g.tB, other = isA?g.oB:g.oA;
      const r = rrRoster(g.year, g.week, name); if(!r) return;
      const t = rrPosTotals(r);
      if(other===opp){ posKeys.forEach(k=>vs[k]+=t[k]); nVs++; } else { posKeys.forEach(k=>usual[k]+=t[k]); nUs++; }
    });
    pos[id] = {nVs, nUs, vs:Object.fromEntries(posKeys.map(k=>[k, nVs?vs[k]/nVs:null])), usual:Object.fromEntries(posKeys.map(k=>[k, nUs?usual[k]/nUs:null]))};
  });
  // best individual games in the series
  const best = {[a]:[], [b]:[]};
  meetings.forEach(m=>{
    [[a,m.ta],[b,m.tb]].forEach(([id,name])=>{
      const r = rrRoster(m.year, m.week, name); if(!r) return;
      r.filter(p=>!p.bench).forEach(p=>best[id].push({name:p.name,pos:p.pos,pts:p.pts,year:m.year,week:m.week}));
    });
  });
  [a,b].forEach(id=>{ best[id].sort((x,y)=>y.pts-x.pts); best[id] = best[id].slice(0,3); });
  // trades between the two
  const trades = TRADES.filter(t=>(t.teamA===a&&t.teamB===b)||(t.teamA===b&&t.teamB===a));
  // next meeting
  const year = Math.max(...Object.keys(FULL_SCHEDULE).map(Number));
  const played = new Set((MATCHUPS[year]||[]).map(w=>w.w));
  let next = null;
  (FULL_SCHEDULE[year]||[]).filter(w=>!played.has(w.w)).sort((x,y)=>x.w-y.w).some(w=>w.g.some(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if((oA===a&&oB===b)||(oA===b&&oB===a)){ next = {year, week:w.w, p:matchupWinProb(a,b,year)}; return true; }
    return false;
  }));
  if(next && next.p){ /* pA is for owner a */ }
  const closest = n ? meetings.slice().sort((x,y)=>Math.abs(x.margin)-Math.abs(y.margin))[0] : null;
  const bigA = meetings.filter(m=>m.margin>0).sort((x,y)=>y.margin-x.margin)[0] || null;
  const bigB = meetings.filter(m=>m.margin<0).sort((x,y)=>x.margin-y.margin)[0] || null;
  return {a,b,meetings,n,aWins,bWins, avgAbs: n?sum(m=>Math.abs(m.margin))/n:null, avgTotal: n?sum(m=>m.sa+m.sb)/n:null,
    ppgA: n?sum(m=>m.sa)/n:null, ppgB: n?sum(m=>m.sb)/n:null,
    close: meetings.filter(m=>Math.abs(m.margin)<10).length, blow: meetings.filter(m=>Math.abs(m.margin)>=30).length,
    cur, longest, byYear:Object.values(byYear), pos, posKeys, best, trades, next, closest, bigA, bigB};
}

function renderRivalryReportHtml(a, b){
  if(a===b) return '';
  const r = computeRivalryReport(a, b);
  const A = currentTeamName(a), B = currentTeamName(b), cA = ownerColor(a), cB = ownerColor(b);
  const gl = m=>`${m.year} Wk ${m.week}${m.champ?' &middot; Championship':m.playoff?' &middot; '+m.playoff:''}`;
  const tile = (label, big, sub)=>`<div class="card rv-tile">
      <div class="rv-tl">${label}</div>
      <div class="rv-tv">${big}</div>
      <div class="rv-ts">${sub}</div></div>`;
  const head = `<div class="section-title" style="margin-top:28px">${iconSvg('h2h')}Rivalry Report <span class="sub">${A} vs ${B}</span></div>`;
  if(!r.n) return head + `<p class="note">No meetings on record yet.</p>`;
  const leadId = r.aWins===r.bWins ? null : (r.aWins>r.bWins?a:b);
  const verdict = `${leadId ? `${currentTeamName(leadId)} leads ${Math.max(r.aWins,r.bWins)}&ndash;${Math.min(r.aWins,r.bWins)}` : `Series tied ${r.aWins}&ndash;${r.bWins}`}, `
    + `${r.n} meeting${r.n===1?'':'s'} averaging a ${r.avgAbs.toFixed(1)}-point margin. `
    + (r.cur ? `${currentTeamName(r.cur.owner)} has won the last ${r.cur.n===1?'meeting':r.cur.n+' straight'}. ` : '')
    + (r.close ? `${r.close} of ${r.n} decided by under 10.` : `None decided by under 10.`);
  const tiles = `<div class="grid cols-3 rv-tiles" style="margin-top:14px">
    ${tile('Series', `${r.aWins}&ndash;${r.bWins}`, `${A} &ndash; ${B}`)}
    ${tile('Current Streak', r.cur ? `${r.cur.n} ${r.cur.n===1?'win':'wins'}` : '&mdash;', r.cur ? currentTeamName(r.cur.owner) : '')}
    ${tile('Longest Streaks', `${r.longest[a]} &ndash; ${r.longest[b]}`, `${A} &ndash; ${B}`)}
    ${tile('Avg Margin', r.avgAbs.toFixed(1), `${r.blow} game${r.blow===1?'':'s'} decided by 30+`)}
    ${tile('Closest Game', Math.abs(r.closest.margin).toFixed(2), `${gl(r.closest)} &middot; ${currentTeamName(r.closest.winner)}`)}
    ${tile('Biggest Win', r.bigA||r.bigB ? Math.max(r.bigA?r.bigA.margin:0, r.bigB?-r.bigB.margin:0).toFixed(1) : '&mdash;',
      (()=>{ const m = (r.bigA && (!r.bigB || r.bigA.margin>=-r.bigB.margin)) ? r.bigA : r.bigB; return m ? `${currentTeamName(m.winner)} &middot; ${gl(m)}` : ''; })())}
  </div>`;
  // margin chart
  const maxM = Math.max(...r.meetings.map(m=>Math.abs(m.margin)), 10);
  const bars = r.meetings.map(m=>{
    const h = Math.abs(m.margin)/maxM*100, up = m.margin>0;
    return `<div style="flex:1;min-width:26px;display:flex;flex-direction:column;align-items:center" title="${gl(m)}: ${A} ${m.sa.toFixed(2)} &ndash; ${m.sb.toFixed(2)} ${B}">
      <div style="height:70px;display:flex;align-items:flex-end;width:100%"><div style="width:100%;height:${up?h:0}%;background:${cA};border-radius:3px 3px 0 0"></div></div>
      <div style="height:1px;width:100%;background:var(--muted)"></div>
      <div style="height:70px;display:flex;align-items:flex-start;width:100%"><div style="width:100%;height:${up?0:h}%;background:${cB};border-radius:0 0 3px 3px"></div></div>
      <div style="font-size:9.5px;color:var(--muted);margin-top:3px;white-space:nowrap">${String(m.year).slice(2)} W${m.week}</div>
      <div style="font-size:10px;font-weight:700">${Math.abs(m.margin).toFixed(0)}</div></div>`;
  }).join('');
  const chart = `<div class="card dash-panel" style="border-left:3px solid var(--gold);padding:10px 14px">
    <div class="rr-h">Margin by Meeting</div>
    <div style="display:flex;gap:6px;align-items:stretch;overflow-x:auto">${bars}</div>
    <p class="note" style="font-size:10.5px;margin-top:4px"><span style="color:${cA};font-weight:700">above the line: ${A} won</span> &middot; <span style="color:${cB};font-weight:700">below: ${B} won</span></p></div>`;
  const seasons = `<div class="card dash-panel" style="border-left:3px solid var(--green);padding:10px 14px">
    <div class="rr-h">By Season</div>
    <table class="table-compact"><thead><tr><th>Year</th><th class="num-cell">${A}</th><th class="num-cell">${B}</th></tr></thead><tbody>
    ${r.byYear.map(y=>`<tr><td>${y.year}</td><td class="num-cell"><b>${y.a}</b></td><td class="num-cell"><b>${y.b}</b></td></tr>`).join('')}
    </tbody></table></div>`;
  const log = `<div class="card" style="padding:10px 14px"><div class="rr-h">Every Meeting</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Game</th><th class="num-cell">${A}</th><th class="num-cell">${B}</th><th class="num-cell">Margin</th></tr></thead><tbody>
    ${r.meetings.slice().reverse().map(m=>`<tr><td>${gl(m)}</td><td class="num-cell" style="${m.margin>0?'font-weight:800':''}">${m.sa.toFixed(2)}</td><td class="num-cell" style="${m.margin<0?'font-weight:800':''}">${m.sb.toFixed(2)}</td><td class="num-cell">${Math.abs(m.margin).toFixed(2)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
  return head
    + `<blockquote class="rv-verdict">${verdict}</blockquote>`
    + tiles
    + `<div class="grid cols-2" style="margin-top:10px;align-items:start">${chart}${seasons}</div>`
    + rivalryExtrasHtml(a,b)
    + `<div style="margin-top:10px">${log}</div>`;
}

function renderH2HResult(){
  const a = document.getElementById("ownerA").value;
  const b = document.getElementById("ownerB").value;
  const box = document.getElementById("h2h-result");
  const rrBox = document.getElementById("rivalryReport");
  if(rrBox) rrBox.innerHTML = renderRivalryReportHtml(a,b);
  if(a===b){ box.innerHTML = `<p class="note">Pick two different teams.</p>`; return; }
  const rec = h2hRecord(a,b);
  const games = allGames().filter(g=>(g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a)).sort((x,y)=>x.year-y.year||x.week-y.week);
  const initA = currentTeamName(a).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");
  const initB = currentTeamName(b).split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");
  const last = games.length ? games[games.length-1] : null;
  const nMeet = rec.aWins+rec.bWins;
  box.innerHTML = `
    <div class="rv-hero">
      <div class="rv-team${rec.aWins>rec.bWins?' lead':''}" style="--tc:${ownerColor(a)}">
        ${teamIcon(a,104)}
        <div class="rv-name">${currentTeamName(a)}</div>
        <div class="rv-sub">${nMeet?Math.round(rec.aWins/nMeet*100):0}% of meetings &middot; ${nMeet?(rec.aPts/nMeet).toFixed(1):'0.0'} pts a game</div>
      </div>
      <div class="rv-score">
        <div class="rv-vs">Series</div>
        <div class="rv-nums"><span class="${rec.aWins>rec.bWins?'on':''}">${rec.aWins}</span><i>&ndash;</i><span class="${rec.bWins>rec.aWins?'on':''}">${rec.bWins}</span></div>
        <div class="rv-bar"><b style="flex:${rec.aWins||0.0001};background:${ownerColor(a)}"></b><b style="flex:${rec.bWins||0.0001};background:${ownerColor(b)}"></b></div>
        <div class="rv-meet">${nMeet} meeting${nMeet===1?'':'s'}${rec.aWins===rec.bWins&&nMeet?' &middot; dead even':''}</div>
      </div>
      <div class="rv-team${rec.bWins>rec.aWins?' lead':''}" style="--tc:${ownerColor(b)}">
        ${teamIcon(b,104)}
        <div class="rv-name">${currentTeamName(b)}</div>
        <div class="rv-sub">${nMeet?Math.round(rec.bWins/nMeet*100):0}% of meetings &middot; ${nMeet?(rec.bPts/nMeet).toFixed(1):'0.0'} pts a game</div>
      </div>
    </div>
    ${last?`<p class="note" style="text-align:center;margin:10px 0 0">Last meeting: ${last.tA} ${last.sA} &ndash; ${last.sB} ${last.tB} (${last.year}, Wk ${last.week}${last.champ?' · Championship':last.playoff?' · '+last.playoff:''})</p>`:''}
    <div class="draft-board-head" style="margin-top:14px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--panel-alt,#F1E9D2);border-radius:8px;font-weight:700;font-size:13px;" onclick="const b=this.nextElementSibling; const open=b.style.display==='block'; b.style.display=open?'none':'block'; const a=this.querySelector('.draft-board-arrow'); a.style.transform=open?'rotate(0deg)':'rotate(180deg)';">
      <span>Full Meeting Log (${games.length})</span>
      <span class="draft-board-arrow" style="transition:transform .15s">&#9662;</span>
    </div>
    <div style="display:none;margin-top:10px">
    <div class="card">
      ${games.length? games.map(g=>{
        const aIsA = g.oA===a;
        const scoreA = aIsA?g.sA:g.sB, scoreB = aIsA?g.sB:g.sA;
        return `<div class="matchup-row">
          <div class="side">${currentTeamName(a)}</div>
          <div class="score ${scoreA>scoreB?'win':''}">${scoreA}</div>
          <div class="vs">${g.year} · Wk${g.week}${g.champ?' · Championship':g.playoff?' · '+g.playoff:''}</div>
          <div class="score ${scoreB>scoreA?'win':''}">${scoreB}</div>
          <div class="side" style="text-align:right">${currentTeamName(b)}</div>
        </div>`;
      }).join("") : '<p class="note">No meetings on record.</p>'}
    </div>
    </div>
  `;
}

/* ============ PAGE: SCORING ============ */

/* ============ PAGE: ANALYTICS (Scoring + Charts combined) ============ */

// Stats Lab (Analytics page query builder) -- each entry pulls one
// season-level number for a given team/year from data already computed
// elsewhere on the site, so the query builder stays a thin filter+chart
// layer over the same numbers rather than its own calculation engine.
// buildPercentileProfileSeason(year) computes every team's raw value for
// several of these metrics at once, so it's cached per year here rather
// than re-run once per team per metric.
const _statsLabProfileCache = {};
function statsLabProfileSeason(year){
  if(!_statsLabProfileCache[year]) _statsLabProfileCache[year] = buildPercentileProfileSeason(year);
  return _statsLabProfileCache[year];
}
const STATS_LAB_METRICS = {
  pf: { label:'Points For', higherBetter:true, format:v=>v.toFixed(1),
    get:(id,year)=>{ const t=seasonTotalsFromGames(id,year); return t ? t.pf : null; } },
  pa: { label:'Points Against', higherBetter:false, format:v=>v.toFixed(1),
    get:(id,year)=>{ const t=seasonTotalsFromGames(id,year); return t ? t.pa : null; } },
  margin: { label:'Point Margin', higherBetter:true, format:v=>(v>0?'+':'')+v.toFixed(1),
    get:(id,year)=>{ const t=seasonTotalsFromGames(id,year); return t ? (t.pf-t.pa) : null; } },
  winpct: { label:'Win %', higherBetter:true, format:v=>v.toFixed(1)+'%',
    get:(id,year)=>{ const t=seasonTotalsFromGames(id,year); return (t && (t.w+t.l)>0) ? (t.w/(t.w+t.l))*100 : null; } },
  allplaywinpct: { label:'All-Play Win %', higherBetter:true, format:v=>v.toFixed(1)+'%',
    get:(id,year)=>{ const r = statsLabProfileSeason(year).raw[id]; return r && r.allPlayWinPct!=null ? r.allPlayWinPct*100 : null; } },
  vsplayoff: { label:'Win % vs. Playoff Teams', higherBetter:true, format:v=>v.toFixed(1)+'%',
    get:(id,year)=>{ const r = statsLabProfileSeason(year).raw[id]; return r && r.vsPlayoffTeams!=null ? r.vsPlayoffTeams*100 : null; } },
  luck: { label:'Luck (xW Delta)', higherBetter:true, format:v=>(v>0?'+':'')+v.toFixed(1),
    get:(id,year)=>{ const r = statsLabProfileSeason(year).raw[id]; return r ? r.luck : null; } },
  consistency: { label:'Scoring Consistency (std. dev.)', higherBetter:false, format:v=>v.toFixed(1),
    get:(id,year)=>{ const r = statsLabProfileSeason(year).raw[id]; return r ? r.consistencyDisplay : null; } },
  benchleft: { label:'Bench Points Left / Week', higherBetter:false, format:v=>v.toFixed(2),
    get:(id,year)=>{ const r = statsLabProfileSeason(year).raw[id]; return r ? r.benchLeftPerWeek : null; } },
  sos: { label:'SOS Index', higherBetter:true, format:v=>v.toFixed(1),
    get:(id,year)=>{ const row = computeSOS(year).find(r=>r.id===id); return row ? row.index : null; } },
  power: { label:'Power Ranking Score', higherBetter:true, format:v=>Math.round(v).toString(),
    get:(id,year)=>{ const row = computePowerRankingsV2(year).find(r=>r.owner===id); return row ? row.powerScore : null; } }
};

// Single-season Stats Lab view: a percentile-rank strip in the same visual
// language as the Franchise page's Percentile Rankings (blue-to-red track,
// Baseball-Savant style) -- one row per team, sorted best to worst, with the
// percentile computed among whichever teams are currently selected.
function buildStatsLabPercentileRows(teamIds, year, metricKey){
  const metric = STATS_LAB_METRICS[metricKey];
  const vals = teamIds.map(id=>({id, v: metric.get(id,year)})).filter(r=>r.v!=null);
  if(!vals.length) return [];
  const sorted = vals.map(r=>r.v).slice().sort((a,b)=>a-b);
  const n = sorted.length;
  return vals.map(r=>{
    const rankAsc = sorted.indexOf(r.v);
    let pct = n>1 ? Math.round((rankAsc/(n-1))*100) : 50;
    if(!metric.higherBetter) pct = 100-pct;
    pct = Math.max(1, Math.min(99, pct));
    return {label: currentTeamName(r.id), percentile:pct, display: metric.format(r.v), _raw:r.v};
  }).sort((a,b)=>b._raw-a._raw);
}

// Shared percentile-among-the-selected-set helper -- every Stats Lab display
// below ranks teams against only the teams currently picked (not the full
// league), so a 3-team comparison still spreads across the full color scale.
function statsLabPercentiles(teamIds, year, metricKey){
  const metric = STATS_LAB_METRICS[metricKey];
  const vals = teamIds.map(id=>({id, v: metric.get(id,year)})).filter(r=>r.v!=null);
  const sorted = vals.map(r=>r.v).slice().sort((a,b)=>a-b);
  const n = sorted.length;
  const byId = {};
  vals.forEach(r=>{
    const rankAsc = sorted.indexOf(r.v);
    let pct = n>1 ? Math.round((rankAsc/(n-1))*100) : 50;
    if(!metric.higherBetter) pct = 100-pct;
    byId[r.id] = Math.max(1, Math.min(99, pct));
  });
  return byId;
}

// Stats Lab -- Leaderboard view: gradient-colored bars, like Savant's Sprint
// Speed leaderboard. Bar width tracks the raw value (so magnitude reads at a
// glance, not just rank); bar color tracks percentile against the selected
// teams on the same blue/tan/red scale as the rest of the site.
function buildStatsLabLeaderboardRows(teamIds, year, metricKey){
  const metric = STATS_LAB_METRICS[metricKey];
  const vals = teamIds.map(id=>({id, v: metric.get(id,year)})).filter(r=>r.v!=null);
  if(!vals.length) return [];
  const pctById = statsLabPercentiles(teamIds, year, metricKey);
  const raws = vals.map(r=>r.v);
  const min = Math.min(...raws), max = Math.max(...raws);
  return vals.map(r=>({
    label: currentTeamName(r.id), value:r.v, display: metric.format(r.v),
    percentile: pctById[r.id], widthPct: Math.max(4, max>min ? ((r.v-min)/(max-min))*100 : 100)
  })).sort((a,b)=> metric.higherBetter ? b.value-a.value : a.value-b.value);
}
function renderStatsLabLeaderboard(rows){
  if(!rows.length) return '<p class="note">No data for this stat in that season yet.</p>';
  return `<div class="lb-chart">${rows.map(r=>`
    <div class="lb-row">
      <div class="lb-label">${r.label}</div>
      <div class="lb-bar-wrap"><div class="lb-bar" style="width:${r.widthPct}%;background:${percentileColor(r.percentile)}"></div></div>
      <div class="lb-value">${r.display}</div>
    </div>`).join("")}</div>`;
}

// Stats Lab -- Heat Map view: every stat at once, cells shaded by
// percentile-among-the-selected-teams -- Savant's Statcast grid leaderboard.
function buildStatsLabHeatmapRows(teamIds, year){
  const metricKeys = Object.keys(STATS_LAB_METRICS);
  const pctByMetric = {};
  metricKeys.forEach(key=>{ pctByMetric[key] = statsLabPercentiles(teamIds, year, key); });
  return teamIds.map(id=>({
    label: currentTeamName(id),
    cells: metricKeys.map(key=>{
      const metric = STATS_LAB_METRICS[key];
      const v = metric.get(id, year);
      const pct = pctByMetric[key][id];
      return { label: metric.label, display: v!=null ? metric.format(v) : '—', pct: v!=null ? pct : null };
    })
  })).sort((a,b)=>a.label.localeCompare(b.label));
}
function renderStatsLabHeatmap(rows){
  if(!rows.length) return '<p class="note">No data for this season yet.</p>';
  const metricKeys = Object.keys(STATS_LAB_METRICS);
  return `<div class="table-wrap"><table class="heatmap-table">
    <thead><tr><th>Team</th>${metricKeys.map(k=>`<th>${STATS_LAB_METRICS[k].label}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r=>`<tr><td class="heatmap-rowlabel">${r.label}</td>${r.cells.map(c=>`<td class="heatmap-cell" style="background:${c.pct!=null?percentileColor(c.pct):'transparent'}">${c.display}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

// Stats Lab -- Compare Two Stats view: a quadrant scatter plotting any two
// metrics against each other, Savant's Exit Velocity-vs-Launch Angle style.
function buildStatsLabCompareRows(teamIds, year, metricKeyX, metricKeyY){
  const mx = STATS_LAB_METRICS[metricKeyX], my = STATS_LAB_METRICS[metricKeyY];
  return teamIds.map(id=>{
    const x = mx.get(id,year), y = my.get(id,year);
    if(x==null || y==null) return null;
    return {id, label: currentTeamName(id), x, y};
  }).filter(Boolean);
}
function renderStatsLabCompareChart(teamIds, year, metricKeyX, metricKeyY){
  const mx = STATS_LAB_METRICS[metricKeyX], my = STATS_LAB_METRICS[metricKeyY];
  renderStaticChart('chartStatsLabCompare', canvas=>{
    const rows = buildStatsLabCompareRows(teamIds, year, metricKeyX, metricKeyY);
    if(!rows.length){
      return new Chart(canvas, { type:'scatter', data:{datasets:[]},
        options:{ maintainAspectRatio:false, plugins:{ legend:{display:false},
          title:{display:true,text:'No data for this combination yet.',font:{size:13}} } } });
    }
    const avgX = rows.reduce((a,r)=>a+r.x,0)/rows.length;
    const avgY = rows.reduce((a,r)=>a+r.y,0)/rows.length;
    // Pad both axes well past the highest (and below the lowest) point on
    // record, rather than letting Chart.js fit the scale tight to the data
    // -- otherwise the outermost dots and the quadrant corner labels crowd
    // right up against the chart edge.
    function paddedRange(min, max){
      const range = max - min;
      const pad = range > 0 ? range*0.18 : Math.max(Math.abs(max)*0.18, 1);
      return { min: min - pad, max: max + pad };
    }
    const xs = rows.map(r=>r.x), ys = rows.map(r=>r.y);
    const xRange = paddedRange(Math.min(...xs), Math.max(...xs));
    const yRange = paddedRange(Math.min(...ys), Math.max(...ys));
    const quadrantPlugin = makeQuadrantPlugin(avgX, avgY, {
      tl:[`Low ${mx.label}`,`High ${my.label}`], tr:[`High ${mx.label}`,`High ${my.label}`],
      bl:[`Low ${mx.label}`,`Low ${my.label}`], br:[`High ${mx.label}`,`Low ${my.label}`]
    });
    const labelPlugin = makeTeamLabelPlugin(rows);
    return new Chart(canvas, {
      type:'scatter',
      data:{ datasets:[{ label:'Teams', data: rows.map(r=>({x:r.x,y:r.y,label:r.label})),
        backgroundColor: rows.map(r=>ownerColor(r.id)), pointRadius:7, pointHoverRadius:9 }] },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false},
          tooltip:{callbacks:{label:c=>{ const tv=(m,v)=>/win/i.test(m.label)?pctFmt(v/100):((m.label.indexOf('Margin')>=0||m.label.indexOf('Luck')>=0)&&v>0?'+':'')+(+v).toFixed(2); return `${c.raw.label}: ${mx.label} ${tv(mx,c.raw.x)}, ${my.label} ${tv(my,c.raw.y)}`; }}},
          datalabels:{ display:false } },
        scales:{
          x:{title:{display:true,text:mx.label}, min:xRange.min, max:xRange.max},
          y:{title:{display:true,text:my.label}, min:yRange.min, max:yRange.max}
        }
      },
      plugins:[quadrantPlugin, labelPlugin]
    });
  });
}

// Stats Lab -- Weekly Trend view: one team's points scored/allowed/margin by
// week within the selected season, with each line segment colored by that
// week's percentile against the rest of the league -- Savant's rolling
// percentile charts, where the line's color is the trend.
function seasonWeeklyPFPA(id, year){
  const rows = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
      if(oA===id) rows.push({week:week.w, pf:sA, pa:sB});
      if(oB===id) rows.push({week:week.w, pf:sB, pa:sA});
    });
  });
  return rows.sort((a,b)=>a.week-b.week);
}
function weeklyLeagueValues(year, statKey){
  const byWeek = {};
  ownersForYears([year]).forEach(id=>{
    seasonWeeklyPFPA(id,year).forEach(r=>{
      const val = statKey==='pf' ? r.pf : statKey==='pa' ? r.pa : r.pf-r.pa;
      (byWeek[r.week] = byWeek[r.week]||[]).push({id, val});
    });
  });
  return byWeek;
}
function renderStatsLabWeeklyChart(teamId, year, statKey){
  renderStaticChart('chartStatsLabWeekly', canvas=>{
    const byWeek = weeklyLeagueValues(year, statKey);
    const weeks = Object.keys(byWeek).map(Number).sort((a,b)=>a-b);
    const statLabel = statKey==='pf' ? 'Points Scored' : statKey==='pa' ? 'Points Allowed' : 'Margin';
    if(!weeks.length){
      return new Chart(canvas, { type:'line', data:{datasets:[]},
        options:{ maintainAspectRatio:false, plugins:{ legend:{display:false},
          title:{display:true,text:'No weekly data for this season yet.',font:{size:13}} } } });
    }
    const higherBetter = statKey !== 'pa';
    const pctForWeek = (w, id)=>{
      const entry = (byWeek[w]||[]).find(r=>r.id===id);
      if(!entry) return null;
      const vals = byWeek[w].map(r=>r.val).slice().sort((a,b)=>a-b);
      const n = vals.length;
      let pct = n>1 ? Math.round((vals.indexOf(entry.val)/(n-1))*100) : 50;
      if(!higherBetter) pct = 100-pct;
      return Math.max(1, Math.min(99, pct));
    };
    const data = weeks.map(w=>{
      const entry = (byWeek[w]||[]).find(r=>r.id===teamId);
      return entry ? entry.val : null;
    });
    return new Chart(canvas, {
      type:'line',
      data:{ labels: weeks.map(w=>'Wk '+w),
        datasets:[{ label: currentTeamName(teamId), data, borderWidth:3, pointRadius:4, spanGaps:true,
          pointBackgroundColor: weeks.map(w=>{ const p = pctForWeek(w,teamId); return p!=null ? percentileColor(p) : '#8A6E4B'; }),
          segment:{ borderColor: ctx=>{
            const w = weeks[ctx.p0DataIndex];
            const p = pctForWeek(w, teamId);
            return p!=null ? percentileColor(p) : '#8A6E4B';
          } }
        }]
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false},
          tooltip:{callbacks:{label:c=>{ const p=pctForWeek(weeks[c.dataIndex],teamId); return `${statLabel}: ${c.raw!=null?c.raw.toFixed(2):'—'}${p!=null?` (${p}th percentile that week)`:''}`; }}} },
        scales:{ y:{title:{display:true,text:statLabel}}, x:{title:{display:true,text:'Week'}} }
      }
    });
  });
}

// Team Scoring & Luck table (Analytics page) -- combines whichever years are
// passed in (the page's shared season selector). Lifted to global scope,
// rather than nested in pageAnalytics(), so the season selector's change
// handler can re-run it after first render without rebuilding the page.
function renderScoringLuckTable(years){
  const apByIdByYear = {};
  years.forEach(year=>{
    const m = {}; computeAllPlayRecord(year).forEach(r=>{ m[r.owner]=r; });
    apByIdByYear[year] = m;
  });
  const rows = ownersForYears(years).map(id=>{
    let w=0,l=0,pf=0,pa=0,xW=0,xL=0,apW=0,apL=0,apT=0,any=false;
    years.forEach(year=>{
      const t = seasonTotalsFromGames(id, year);
      if(t){
        w+=t.w; l+=t.l; pf+=t.pf; pa+=t.pa; any=true;
        const r = luckRating(id,year);
        xW+=r.xW; xL+=r.xL;
        const ap = apByIdByYear[year][id];
        if(ap){ apW+=ap.w; apL+=ap.l; apT+=ap.t; }
      }
    });
    if(!any) return null;
    return {id,w,l,pf,pa,diff:pf-pa,xW,xL,luck:w-xW,apW,apL,apT};
  }).filter(Boolean).sort((a,b)=>b.luck-a.luck);

  return `
    <div class="table-wrap">
    <table class="sortable">
      <thead><tr>
        <th>Team</th><th class="num-cell">W</th><th class="num-cell">L</th>
        <th class="num-cell">PF</th><th class="num-cell">PA</th><th class="num-cell">Diff</th>
        <th class="num-cell">xW</th><th class="num-cell">xL</th><th class="num-cell">Luck</th>
        <th class="num-cell">All-Play</th>
      </tr></thead>
      <tbody>
        ${rows.length ? rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.id)}</td>
          <td class="num-cell">${r.w}</td>
          <td class="num-cell">${r.l}</td>
          <td class="num-cell">${r.pf.toFixed(1)}</td>
          <td class="num-cell">${r.pa.toFixed(1)}</td>
          <td class="num-cell">${r.diff>0?'+':''}${r.diff.toFixed(1)}</td>
          <td class="num-cell">${r.xW}</td>
          <td class="num-cell">${r.xL}</td>
          <td class="num-cell ${r.luck>0?'luck-pos':r.luck<0?'luck-neg':''}">${r.luck>0?'+':''}${r.luck}</td>
          <td class="num-cell">${r.apW}-${r.apL}${r.apT?'-'+r.apT:''}</td>
        </tr>`).join("") : `<tr><td colspan="10" class="note" style="padding:14px 0">No weekly data for this range.</td></tr>`}
      </tbody>
    </table>
    </div>
  `;
}

// Sums computePrimetimeSplits(year) across a multi-year range (the Analytics
// page's shared season selector can pick a range, not just one year) --
// recomputes pct/avg/diff off the summed raw counts rather than averaging
// per-year percentages, same convention as the rest of the site.
function computePrimetimeSplitsRange(years){
  const owners = ownersForYears(years);
  const agg = {};
  owners.forEach(id=>{ agg[id] = { pt:{w:0,l:0,pf:0,g:0}, reg:{w:0,l:0,pf:0,g:0} }; });
  years.forEach(year=>{
    computePrimetimeSplits(year).forEach(r=>{
      const a = agg[r.owner]; if(!a) return;
      a.pt.g+=r.ptGames; a.pt.w+=r.ptW; a.pt.l+=r.ptL; a.pt.pf+=r.ptPf;
      a.reg.g+=r.regGames; a.reg.w+=r.regW; a.reg.l+=r.regL; a.reg.pf+=r.regPf;
    });
  });
  return owners.map(id=>{
    const s = agg[id];
    const ptPct = s.pt.g ? s.pt.w/s.pt.g : null;
    const regPct = s.reg.g ? s.reg.w/s.reg.g : null;
    return {
      owner:id,
      ptGames:s.pt.g, ptW:s.pt.w, ptL:s.pt.l, ptPf:s.pt.pf, ptAvg: s.pt.g ? s.pt.pf/s.pt.g : null, ptPct,
      regGames:s.reg.g, regW:s.reg.w, regL:s.reg.l, regPf:s.reg.pf, regAvg: s.reg.g ? s.reg.pf/s.reg.g : null, regPct,
      diff: (s.pt.g && s.reg.g) ? (s.pt.pf/s.pt.g) - (s.reg.pf/s.reg.g) : null,
      diffPct: (ptPct!=null && regPct!=null) ? ptPct - regPct : null
    };
  });
}

// Primetime Scoring view of the Analytics page's Team Scoring table dropdown --
// same Primetime/Non-Primetime/Difference layout as the Current Season page's
// Primetime Performance table, but driven by the Analytics page's own season
// selector (single year or a combined range) instead of always "this season".
function renderPrimetimeScoringTable(years){
  const rows = [...computePrimetimeSplitsRange(years)].sort((a,b)=>(b.diff??-999)-(a.diff??-999));
  const hasAny = rows.some(r=>r.ptGames>0 || r.regGames>0);
  if(!hasAny) return `<p class="note">No primetime data tracked for this range.</p>`;
  return `
    <p class="note" style="margin-bottom:10px">Primetime = tracked Thursday/Sunday/Monday Night slots, plus any playoff game still on the championship path (winners bracket). Non-Primetime = every other tracked week, plus any playoff game after elimination from the title (losers bracket).</p>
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
          <th class="num-cell">GP</th><th class="num-cell">Record</th><th class="num-cell">W%</th><th class="num-cell">PF</th><th class="num-cell">PF Avg</th>
          <th class="num-cell col-divider">GP</th><th class="num-cell">Record</th><th class="num-cell">W%</th><th class="num-cell">PF</th><th class="num-cell">PF Avg</th>
          <th class="num-cell col-divider" data-tip="Primetime PF Avg minus Non-Primetime PF Avg. Positive = scores more in primetime.">PF per Game</th>
          <th class="num-cell" data-tip="Primetime W% minus Non-Primetime W%. Positive = wins more in primetime.">W%</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r=>`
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
    </div>
  `;
}

// Margin-of-victory/defeat and blowout/nail-biter counts, scoped to whichever
// years are passed in (the Analytics page's shared season selector).
function computeMarginSplits(years){
  const owners = ownersForYears(years);
  const stats = {};
  owners.forEach(id=>{ stats[id] = {winMarginSum:0,winCount:0,lossMarginSum:0,lossCount:0,blowoutW:0,blowoutL:0,nailW:0,nailL:0}; });
  allGames().filter(g=>years.includes(g.year)).forEach(g=>{
    [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([owner,pf,pa])=>{
      if(!owner || !stats[owner]) return;
      const margin = pf-pa;
      const s = stats[owner];
      if(margin>0){ s.winMarginSum+=margin; s.winCount++; if(margin>=30) s.blowoutW++; if(margin<=5) s.nailW++; }
      else if(margin<0){ s.lossMarginSum += -margin; s.lossCount++; if(-margin>=30) s.blowoutL++; if(-margin<=5) s.nailL++; }
    });
  });
  return owners.map(id=>{
    const s = stats[id];
    return {
      owner:id,
      avgMarginW: s.winCount ? s.winMarginSum/s.winCount : null,
      avgMarginL: s.lossCount ? s.lossMarginSum/s.lossCount : null,
      blowoutW:s.blowoutW, blowoutL:s.blowoutL,
      nailW:s.nailW, nailL:s.nailL
    };
  });
}

function renderMarginsTable(years){
  const rows = [...computeMarginSplits(years)].sort((a,b)=>(b.avgMarginW??-999)-(a.avgMarginW??-999));
  return `
    <p class="note" style="margin-bottom:10px">Blowout = 30+ point margin. Nail-biter = 5 points or fewer. Regular season and playoffs, this range only.</p>
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead><tr>
        <th>Team</th>
        <th class="num-cell" data-tip="Average margin in games this team won.">Avg Margin (W)</th>
        <th class="num-cell" data-tip="Average margin in games this team lost.">Avg Margin (L)</th>
        <th class="num-cell">Blowout W</th>
        <th class="num-cell">Blowout L</th>
        <th class="num-cell">Nail-biter W</th>
        <th class="num-cell">Nail-biter L</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.avgMarginW!=null ? '+'+r.avgMarginW.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell">${r.avgMarginL!=null ? '-'+r.avgMarginL.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell">${r.blowoutW}</td>
          <td class="num-cell">${r.blowoutL}</td>
          <td class="num-cell">${r.nailW}</td>
          <td class="num-cell">${r.nailL}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

// Each team's single-game season high and low, scoped to whichever years are
// passed in. Low excludes 2024 Week 18 (see allGamesForLow) -- same site-wide
// convention used everywhere else low-score records are computed.
function computeScoringExtremes(years){
  const owners = ownersForYears(years);
  const highByOwner = {}, lowByOwner = {};
  allGames().filter(g=>years.includes(g.year)).forEach(g=>{
    [[g.oA,g.sA],[g.oB,g.sB]].forEach(([owner,pf])=>{
      if(!owner) return;
      if(!highByOwner[owner] || pf>highByOwner[owner].pf) highByOwner[owner] = {pf, year:g.year, week:g.week};
    });
  });
  allGamesForLow().filter(g=>years.includes(g.year)).forEach(g=>{
    [[g.oA,g.sA],[g.oB,g.sB]].forEach(([owner,pf])=>{
      if(!owner) return;
      if(!lowByOwner[owner] || pf<lowByOwner[owner].pf) lowByOwner[owner] = {pf, year:g.year, week:g.week};
    });
  });
  return owners.map(id=>({owner:id, high:highByOwner[id]||null, low:lowByOwner[id]||null})).filter(r=>r.high||r.low);
}

function renderScoringExtremesTable(years){
  const rows = [...computeScoringExtremes(years)].sort((a,b)=>(b.high?b.high.pf:-999)-(a.high?a.high.pf:-999));
  return `
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead><tr>
        <th>Team</th>
        <th class="num-cell">Season High</th>
        <th>High Week</th>
        <th class="num-cell">Season Low</th>
        <th>Low Week</th>
        <th class="num-cell">Range</th>
      </tr></thead>
      <tbody>
        ${rows.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.high ? r.high.pf.toFixed(2) : '&mdash;'}</td>
          <td class="note">${r.high ? `${r.high.year} Wk ${r.high.week}` : '&mdash;'}</td>
          <td class="num-cell">${r.low ? r.low.pf.toFixed(2) : '&mdash;'}</td>
          <td class="note">${r.low ? `${r.low.year} Wk ${r.low.week}` : '&mdash;'}</td>
          <td class="num-cell">${(r.high && r.low) ? (r.high.pf-r.low.pf).toFixed(2) : '&mdash;'}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

function renderBenchLeftTable(years){
  const rows = benchPointsLeftByOwner(years);
  if(!rows.length) return `<p class="note">No weekly roster data tracked for this range.</p>`;
  const sorted = [...rows].sort((a,b)=>a.leftPerWeek-b.leftPerWeek);
  return `
    <p class="note" style="margin-bottom:10px">Actual vs. the best lineup that team could have started each week, at the same per-position starter counts actually used. Lower "Left/Week" is better -- it means less points sat on the bench.</p>
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead><tr>
        <th>Team</th>
        <th class="num-cell">Weeks</th>
        <th class="num-cell">Actual PF</th>
        <th class="num-cell">Optimal PF</th>
        <th class="num-cell">Total Left</th>
        <th class="num-cell">Left / Week</th>
      </tr></thead>
      <tbody>
        ${sorted.map(r=>`<tr>
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.weeks}</td>
          <td class="num-cell">${r.actual.toFixed(1)}</td>
          <td class="num-cell">${r.optimal.toFixed(1)}</td>
          <td class="num-cell">${r.left.toFixed(1)}</td>
          <td class="num-cell">${r.leftPerWeek.toFixed(2)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

// Each team's playoff performance vs. its own regular season, scoped to
// whichever years are passed in (the Analytics page's shared season
// selector) -- and, within the playoffs, split into winners-bracket games
// (the championship-elimination path -- still alive, still playing for the
// title) vs. losers-bracket games (placement/consolation, already
// eliminated from the title). Regular season uses seasonTotalsFromGames
// (already excludes playoff weeks); the bracket split reuses
// buildChampionshipPath, same source as the Primetime split's bracket rule.
function computePlayoffVsRegularSplits(years){
  const owners = ownersForYears(years);
  const stats = {};
  owners.forEach(id=>{ stats[id] = { reg:{w:0,l:0,pf:0,g:0}, wb:{w:0,l:0,pf:0,g:0}, lb:{w:0,l:0,pf:0,g:0}, appearances:0 }; });
  years.forEach(year=>{
    owners.forEach(id=>{
      const t = seasonTotalsFromGames(id, year);
      if(t){ stats[id].reg.w+=t.w; stats[id].reg.l+=t.l; stats[id].reg.pf+=t.pf; stats[id].reg.g+=t.w+t.l; }
    });
    if(PLAYOFF_QUALIFIERS[year]){
      const {rounds, placementGames} = buildChampionshipPath(year);
      rounds.forEach(r=>{
        r.games.forEach(g=>{
          [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([owner,pf,pa])=>{
            if(!owner || !stats[owner]) return;
            const s = stats[owner].wb;
            s.g++; s.pf+=pf; if(pf>pa) s.w++; else s.l++;
          });
        });
      });
      placementGames.forEach(g=>{
        [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([owner,pf,pa])=>{
          if(!owner || !stats[owner]) return;
          const s = stats[owner].lb;
          s.g++; s.pf+=pf; if(pf>pa) s.w++; else s.l++;
        });
      });
      owners.forEach(id=>{ if(PLAYOFF_QUALIFIERS[year].includes(id)) stats[id].appearances++; });
    }
  });
  return owners.map(id=>{
    const s = stats[id];
    const regPct = s.reg.g ? s.reg.w/s.reg.g : null;
    const wbPct = s.wb.g ? s.wb.w/s.wb.g : null;
    const lbPct = s.lb.g ? s.lb.w/s.lb.g : null;
    const regAvg = s.reg.g ? s.reg.pf/s.reg.g : null;
    const wbAvg = s.wb.g ? s.wb.pf/s.wb.g : null;
    const lbAvg = s.lb.g ? s.lb.pf/s.lb.g : null;
    return {
      owner:id, appearances:s.appearances,
      regGames:s.reg.g, regW:s.reg.w, regL:s.reg.l, regPf:s.reg.pf, regAvg, regPct,
      wbGames:s.wb.g, wbW:s.wb.w, wbL:s.wb.l, wbPf:s.wb.pf, wbAvg, wbPct,
      lbGames:s.lb.g, lbW:s.lb.w, lbL:s.lb.l, lbPf:s.lb.pf, lbAvg, lbPct,
      diff: (wbAvg!=null && regAvg!=null) ? wbAvg-regAvg : null,
      diffPct: (wbPct!=null && regPct!=null) ? wbPct-regPct : null
    };
  });
}

function renderPlayoffScoringTable(years){
  const rows = [...computePlayoffVsRegularSplits(years)].sort((a,b)=>(b.diff??-999)-(a.diff??-999));
  const hasAny = rows.some(r=>r.wbGames>0 || r.lbGames>0 || r.regGames>0);
  if(!hasAny) return `<p class="note">No weekly data tracked for this range.</p>`;
  return `
    <p class="note" style="margin-bottom:10px">How each team's real scoring and results in the playoffs compare to their own regular season, this range -- split by bracket. Winners Bracket is the championship-elimination path (still alive, still playing for the title); Losers Bracket is placement/consolation games after elimination. Difference compares Winners Bracket to Regular Season, since that's the bracket that's actually still contending. Regular season excludes playoff weeks entirely; 2022&ndash;2023 have no weekly data on record, so they don't contribute to any side.</p>
    <div class="table-wrap">
    <table class="sortable table-compact">
      <thead>
        <tr>
          <th rowspan="2">Team</th>
          <th rowspan="2" class="num-cell" data-tip="Seasons in this range this team made the playoff bracket.">Trips</th>
          <th class="group-head" colspan="5">Regular Season</th>
          <th class="group-head col-divider" colspan="5">Winners Bracket</th>
          <th class="group-head col-divider" colspan="5">Losers Bracket</th>
          <th class="group-head col-divider" colspan="2" data-tip="Regular Season vs. Winners Bracket only -- Losers Bracket games aren't part of this comparison.">Difference (Reg. Season vs. Winners Bracket)</th>
        </tr>
        <tr>
          <th class="num-cell">GP</th><th class="num-cell">Record</th><th class="num-cell">W%</th><th class="num-cell">PF</th><th class="num-cell">PF Avg</th>
          <th class="num-cell col-divider" data-tip="Games still on the championship path (hasn't lost yet in the bracket).">GP</th><th class="num-cell">Record</th><th class="num-cell">W%</th><th class="num-cell">PF</th><th class="num-cell">PF Avg</th>
          <th class="num-cell col-divider" data-tip="Placement/consolation games after elimination from the title.">GP</th><th class="num-cell">Record</th><th class="num-cell">W%</th><th class="num-cell">PF</th><th class="num-cell">PF Avg</th>
          <th class="num-cell col-divider" data-tip="Winners Bracket PF Avg minus Regular Season PF Avg. Positive = scores more when it's for the title.">PF per Game</th>
          <th class="num-cell" data-tip="Winners Bracket W% minus Regular Season W%. Positive = wins more when it's for the title.">W%</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r=>`
        <tr data-owner="${r.owner}" class="focus-row-target">
          <td class="team-name">${currentTeamName(r.owner)}</td>
          <td class="num-cell">${r.appearances}</td>
          <td class="num-cell">${r.regGames}</td>
          <td class="num-cell">${r.regGames ? `${r.regW}-${r.regL}` : '&mdash;'}</td>
          <td class="num-cell">${r.regPct!=null ? pctFmt(r.regPct) : '&mdash;'}</td>
          <td class="num-cell">${r.regGames ? r.regPf.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell">${r.regAvg!=null ? r.regAvg.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell col-divider">${r.wbGames}</td>
          <td class="num-cell">${r.wbGames ? `${r.wbW}-${r.wbL}` : '&mdash;'}</td>
          <td class="num-cell">${r.wbPct!=null ? pctFmt(r.wbPct) : '&mdash;'}</td>
          <td class="num-cell">${r.wbGames ? r.wbPf.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell">${r.wbAvg!=null ? r.wbAvg.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell col-divider">${r.lbGames}</td>
          <td class="num-cell">${r.lbGames ? `${r.lbW}-${r.lbL}` : '&mdash;'}</td>
          <td class="num-cell">${r.lbPct!=null ? pctFmt(r.lbPct) : '&mdash;'}</td>
          <td class="num-cell">${r.lbGames ? r.lbPf.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell">${r.lbAvg!=null ? r.lbAvg.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell col-divider" style="font-weight:700;${r.diff==null?'':r.diff>=0?'color:var(--green)':'color:var(--red)'}">${r.diff!=null ? (r.diff>=0?'+':'')+r.diff.toFixed(1) : '&mdash;'}</td>
          <td class="num-cell" style="font-weight:700;${r.diffPct==null?'':r.diffPct>=0?'color:var(--green)':'color:var(--red)'}">${r.diffPct!=null ? (r.diffPct>=0?'+':'&minus;')+pctFmt(Math.abs(r.diffPct)) : '&mdash;'}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
  `;
}

// Dispatcher for the Analytics page's Team Scoring table dropdown.
function renderScoringTableBody(type, years){
  if(type==="primetime") return renderPrimetimeScoringTable(years);
  if(type==="margins") return renderMarginsTable(years);
  if(type==="extremes") return renderScoringExtremesTable(years);
  if(type==="benchleft") return renderBenchLeftTable(years);
  if(type==="playoffs") return renderPlayoffScoringTable(years);
  return renderScoringLuckTable(years);
}


// ---- Schedule What-If: replay a season on another team's schedule ----------
// Every team keeps its own weekly scores but plays the opponents the chosen
// team actually faced. In the week the chosen team played team X, X plays the
// chosen team instead (it can't play itself). Regular season only.
function whatIfYears(){
  return Object.keys(MATCHUPS).map(Number).filter(y=>MATCHUPS[y].some(w=>!w.playoff && w.g.length)).sort((a,b)=>b-a);
}
function computeScheduleWhatIf(year, sched){
  const sc = {}, opp = {};
  const weeks = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(w=>{
    weeks.push(w.w);
    w.g.forEach(([a,sa,b,sb])=>{
      const A = ownerForTeam(year,a), B = ownerForTeam(year,b); if(!A||!B) return;
      (sc[A]=sc[A]||{})[w.w]=sa; (sc[B]=sc[B]||{})[w.w]=sb;
      (opp[A]=opp[A]||{})[w.w]=B; (opp[B]=opp[B]||{})[w.w]=A;
    });
  });
  weeks.sort((a,b)=>a-b);
  if(!sc[sched]) return null;
  const rows = Object.keys(sc).filter(x=>x!=='rm2').map(x=>{
    let w=0,l=0,t=0,aw=0,al=0,at=0,pf=0;
    weeks.forEach(wk=>{
      const mine = sc[x][wk]; if(mine==null) return; pf += mine;
      const ao = opp[x][wk]; const as = ao!=null ? sc[ao][wk] : null;
      if(as!=null){ if(mine>as) aw++; else if(mine<as) al++; else at++; }
      let o = opp[sched][wk]; if(o===x) o = sched;
      const theirs = o!=null ? sc[o][wk] : null; if(theirs==null) return;
      if(mine>theirs) w++; else if(mine<theirs) l++; else t++;
    });
    return {owner:x, w, l, t, aw, al, at, pf};
  }).sort((a,b)=>b.w-a.w || b.pf-a.pf);
  const others = rows.filter(r=>r.owner!==sched);
  const avgDelta = others.length ? others.reduce((n,r)=>n+(r.w-r.aw),0)/others.length : 0;
  return {rows, weeks, opps: weeks.map(wk=>({wk, opp:opp[sched][wk]})), avgDelta};
}
window.WHATIF = window.WHATIF || {};
function renderScheduleWhatIfHtml(){
  const years = whatIfYears(); if(!years.length) return '<p class="note">No weekly results yet.</p>';
  const st = window.WHATIF;
  if(!st.year || !years.includes(st.year)) st.year = years[0];
  const ids = allOwnerIdsSorted().filter(i=>i!=='rm2' && ownerForTeam && true);
  const inYear = ids.filter(i=>{ try{ return MATCHUPS[st.year].some(w=>w.g.some(g=>ownerForTeam(st.year,g[0])===i||ownerForTeam(st.year,g[2])===i)); }catch(e){return false;} });
  if(!st.sched || !inYear.includes(st.sched)){
    const standing = (st.year===Math.max(...Object.keys(MATCHUPS).map(Number))) ? computeCurrentStandings(st.year).slice().sort((a,b)=>a.w-b.w||a.pf-b.pf) : null;
    const rosterY = SEASONS[st.year], lastT = rosterY && rosterY.find(t=>t.rank===rosterY.length);
    st.sched = (standing && standing[0] && inYear.includes(standing[0].owner)) ? standing[0].owner
             : (lastT && inYear.includes(lastT.owner)) ? lastT.owner : inYear[0];
  }
  const res = computeScheduleWhatIf(st.year, st.sched);
  const nm = id => { try{ return currentTeamName(id); }catch(e){ return id; } };
  const pos = id => { const n = nm(id); return /s$/i.test(n) ? n+"'" : n+"'s"; };
  const rec = (w,l,t)=>`${w}-${l}${t?'-'+t:''}`;
  const sel = (idn, opts, val, fn)=>`<select id="${idn}" onchange="${fn}">${opts}</select>`;
  const yOpts = years.map(y=>`<option value="${y}"${y===st.year?' selected':''}>${y}${y===years[0]&&years[0]===Math.max(...Object.keys(MATCHUPS).map(Number))?' (current)':''}</option>`).join('');
  const sOpts = inYear.map(i=>`<option value="${i}"${i===st.sched?' selected':''}>${nm(i)}</option>`).join('');
  const body = !res ? '<p class="note">No schedule on file.</p>' : `
    <div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell">Record on ${pos(st.sched)} schedule</th><th class="num-cell">Actual record</th><th class="num-cell">Change</th></tr></thead><tbody>
    ${res.rows.map((r,i)=>{ const d = r.w-r.aw; const you = r.owner===st.sched;
      return `<tr${you?' style="background:rgba(176,138,46,.16)"':''}><td class="num-cell">${i+1}</td><td class="team-name">${nm(r.owner)}${you?' <span class="note">(schedule owner)</span>':''}</td><td class="num-cell"><b>${rec(r.w,r.l,r.t)}</b></td><td class="num-cell">${rec(r.aw,r.al,r.at)}</td><td class="num-cell" style="font-weight:800;color:${d>0?'var(--green)':d<0?'var(--red)':'var(--muted)'}">${d>0?'+'+d:d<0?'&minus;'+Math.abs(d):'0'} ${Math.abs(d)===1?'win':'wins'}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="note" data-keep="1" style="margin-top:6px">${pos(st.sched)} schedule is ${res.avgDelta<-0.05?`<b>harder</b> than average: the other teams average ${Math.abs(res.avgDelta).toFixed(1)} fewer wins on it than they actually won`:res.avgDelta>0.05?`<b>easier</b> than average: the other teams average ${res.avgDelta.toFixed(1)} more wins on it than they actually won`:'about average difficulty'}.</p>
    <details style="margin-top:6px"><summary class="note" style="cursor:pointer">Show ${pos(st.sched)} opponents by week</summary>
      <p class="note" data-keep="1" style="margin:6px 0">${res.opps.map(o=>`Wk ${o.wk}: ${o.opp?nm(o.opp):'bye'}`).join(' &middot; ')}</p></details>`;
  return `<div id="whatifWrap">
    <div class="chart-toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <label class="note">Season ${sel('whatifYear', yOpts, st.year, 'whatIfSet()')}</label>
      <label class="note">Play the schedule of ${sel('whatifSched', sOpts, st.sched, 'whatIfSet()')}</label>
    </div>
    ${body}
    <p class="note" data-keep="1" style="margin-top:6px">Every team keeps its own weekly scores and plays the opponents this team faced each week. The week this team played team X, X plays this team. Regular season only.</p>
  </div>`;
}
window.whatIfSet = function(){
  const y = document.getElementById('whatifYear'), s = document.getElementById('whatifSched');
  const prevY = window.WHATIF.year;
  if(y) window.WHATIF.year = +y.value;
  if(s && window.WHATIF.year===prevY) window.WHATIF.sched = s.value; else if(window.WHATIF.year!==prevY) window.WHATIF.sched = null;
  const w = document.getElementById('whatifWrap'); if(w) w.outerHTML = renderScheduleWhatIfHtml();
};

function pageAnalytics(){
  const radarIds = allOwnerIdsSorted().filter(o=>o!=="rm2" && careerStats()[o].years>0);
  const allAnalyticsYears = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b);
  const currentAnalyticsYear = Math.max(...allAnalyticsYears);

  return `
    ${storylinesCardHtml(8)}
    ${renderJumpNav([
      {id:'jump-charts', label:'Charts'},
      {id:'jump-scoringluck', label:'Scoring & Luck'},
      {id:'jump-leaderboards', label:'Leaderboards'},
      {id:'jump-statslab', label:'Stats Lab'},
      {id:'jump-finder', label:'Finder'},
      {id:'jump-pickvalue', label:'Draft Value'},
      {id:'jump-pickrank', label:'Best/Worst All Time'},
      {id:'jump-curve', label:'Value Curve'},
      {id:'jump-skill', label:'Draft Skill'},
      {id:'jump-slots', label:'Draft Slots'},
      {id:'jump-phase', label:'By Phase'},
      {id:'jump-position', label:'By Position'},
      {id:'jump-injury', label:'Injury Impact'},
      {id:'jump-bestworst', label:'Best/Worst'},
      {id:'jump-teamreports', label:'Team Reports'},
      {id:'jump-oddscalc', label:'Playoff Odds by Start'},
      {id:'jump-whatif', label:'Schedule What-If'},
      {id:'jump-slotcurve', label:'Draft Position Curve'},
      {id:'jump-halves', label:'First vs Second Half'},
      {id:'jump-luckgames', label:'Worst Beats & Steals'},
      {id:'jump-playerfinder', label:'Player Finder'},
      {id:'jump-war', label:'Player WAR'},
      {id:'jump-warteam', label:'Team WAR'},
      ...analyticsProjJump()
    ])}
    <div class="section-title">${iconSvg('chart')}Analytics <span class="sub">scoring, luck, charts, leaderboards, and draft value</span></div>

    <div class="statslab-controls" style="margin-bottom:6px">
      <div class="statslab-group">
        <div class="statslab-group-label">Season</div>
        <select id="analyticsYearSingle">
          <option value="career" data-tip="Every season on record combined (${allAnalyticsYears[0]}&ndash;${allAnalyticsYears[allAnalyticsYears.length-1]})">Career (All Years)</option>
          ${allAnalyticsYears.map(y=>`<option value="${y}" ${y===currentAnalyticsYear?'selected':''}>${y}</option>`).join("")}
        </select>
      </div>
      <div class="statslab-group">
        <div class="statslab-group-label">Or a range of seasons</div>
        <div class="statslab-range">
          <select id="analyticsYearFrom">
            <option value="">From year</option>
            ${allAnalyticsYears.map(y=>`<option value="${y}">${y}</option>`).join("")}
          </select>
          <span class="statslab-range-to">to</span>
          <select id="analyticsYearTo">
            <option value="">To year</option>
            ${allAnalyticsYears.map(y=>`<option value="${y}">${y}</option>`).join("")}
          </select>
        </div>
      </div>
    </div>
    <p class="note" style="margin:0 0 24px">These pickers drive every chart and table below. Choose one season, <b>Career</b> for every season combined, or a From and To year for a range. Picking a range clears the single-season choice, and the other way around. Defaults to the current season.</p>

    <div id="jump-charts" class="section-title">Charts</div>
    <div class="chart-toolbar">
      <div class="chart-pills" id="analyticsChartPills">
        <button type="button" class="chart-pill" data-chart="luck">Schedule Merchants</button>
        <button type="button" class="chart-pill" data-chart="standings">Standings by Week</button>
        <button type="button" class="chart-pill" data-chart="power">Power Rankings</button>
        <button type="button" class="chart-pill" data-chart="pfpa">Points For vs. Against</button>
      </div>
      <select id="analyticsChartType" style="min-width:200px">
        <optgroup label="Featured">
          <option value="luck">Schedule Merchants (Wins Over/Under Expected)</option>
          <option value="standings">Standings by Week</option>
          <option value="power">Power Rankings Over Time</option>
          <option value="pfpa">Points For vs. Points Against</option>
        </optgroup>
        <optgroup label="Explore more">
          <option value="range">Team Scoring Range (boom/bust)</option>
          <option value="allplaywin">All-Play Win% vs. Actual Win%</option>
          <option value="radar">Team Profile (Radar)</option>
          <option value="draftpos">Draft Position, Skill &amp; Final Standing</option>
          <option value="hist">League-Wide Scoring Histogram</option>
          <option value="primetime">Primetime PPG Differential</option>
        </optgroup>
      </select>
      <div id="analyticsRadarControls" style="display:none">
        <select id="radarTeam">${radarIds.map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}</select>
        <select id="radarTeam2">
          <option value="">+ Overlay another team&hellip;</option>
          ${radarIds.map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}
        </select>
      </div>
      <div id="powerAnimControls" style="display:none">
        <button type="button" id="powerPlayBtn" class="selector" style="cursor:pointer">&#9654; Slomo Progression</button>
      </div>
      <span id="analyticsChartYearBadge" class="chart-year-badge"></span>
    </div>
    <div class="chart-wrap" id="chartWrapMain" style="height:400px"><div class="chart-skeleton" id="skel-chartAnalyticsMain"></div><canvas id="chartAnalyticsMain"></canvas><div id="powerBumpWrap" style="display:none;width:100%;height:100%"></div></div>
    <p class="note" id="analyticsChartNote" style="margin:10px 0 28px"></p>

    <div id="jump-scoringluck" class="section-title">Team Scoring &amp; Luck</div>
    <div class="chart-toolbar">
      <select id="scoringTableType" style="min-width:280px">
        <option value="scoringluck">Scoring &amp; Luck</option>
        <option value="primetime">Primetime Scoring</option>
        <option value="playoffs">Playoffs vs. Regular Season</option>
        <option value="margins">Margins &amp; Blowouts</option>
        <option value="extremes">Weekly Highs &amp; Lows</option>
        <option value="benchleft">Bench Points Left</option>
      </select>
      <span id="scoringTableYearBadge" class="chart-year-badge"></span>
    </div>
    <div id="scoringLuckWrap">${renderScoringTableBody('scoringluck', [currentAnalyticsYear])}</div>

    ${renderLeaderboardsSectionHtml()}

    <div id="jump-statslab" class="section-title" style="margin-top:32px;">${iconSvg('chart')}Stats Lab <span class="sub">build your own chart</span></div>
    <p class="note" style="margin-bottom:8px">Pick teams, a stat, and a display. It follows the season picker at the top of the page. One season gives four displays (leaderboard, heat map, scatter, weekly trend); a range of seasons draws one trend line per team.</p>
    <div class="chip-row" id="statslabPresets" style="margin-bottom:14px;align-items:center">
      <span class="note" style="margin-right:4px">Try one:</span>
      <span class="filter-chip chip-sm" data-preset="luck" title="Leaderboard of wins above or below expectation">Who's been lucky?</span>
      <span class="filter-chip chip-sm" data-preset="offdef" title="Scatter of points for vs. points against">Offense vs. defense</span>
      <span class="filter-chip chip-sm" data-preset="boombust" title="Scatter of points for vs. scoring consistency">Boom or bust?</span>
    </div>
    <div class="statslab-controls">
      <div class="statslab-group" id="statslabViewGroup">
        <div class="statslab-group-label">Display</div>
        <select id="statslabView">
          <option value="leaderboard">Leaderboard (gradient bars)</option>
          <option value="heatmap">Heat Map (every stat at once)</option>
          <option value="compare">Compare Two Stats (scatter)</option>
          <option value="weekly">Weekly Trend (one team)</option>
        </select>
      </div>
      <div class="statslab-group" id="statslabTeamsGroup">
        <div class="statslab-group-label">Teams</div>
        <div class="chip-row" id="statslabTeams">
          <span class="filter-chip chip-sm active" data-all-teams="1">All Teams</span>
          ${allOwnerIdsSorted().filter(o=>o!=="rm2").map(id=>`<span class="filter-chip chip-sm" data-team="${id}">${currentTeamName(id)}</span>`).join("")}
        </div>
      </div>
      <div class="statslab-group" id="statslabWeeklyTeamGroup" style="display:none">
        <div class="statslab-group-label">Team</div>
        <select id="statslabWeeklyTeam">
          ${allOwnerIdsSorted().filter(o=>o!=="rm2").map(id=>`<option value="${id}">${currentTeamName(id)}</option>`).join("")}
        </select>
      </div>
      <div class="statslab-group" id="statslabMetricGroup">
        <div class="statslab-group-label" id="statslabMetricLabel">Stat</div>
        <select id="statslabMetric">
          <option value="pf">Points For</option>
          <option value="pa">Points Against</option>
          <option value="margin">Point Margin</option>
          <option value="winpct">Win %</option>
          <option value="allplaywinpct">All-Play Win %</option>
          <option value="vsplayoff">Win % vs. Playoff Teams</option>
          <option value="luck">Luck (xW Delta)</option>
          <option value="consistency">Scoring Consistency (std. dev.)</option>
          <option value="benchleft">Bench Points Left / Week</option>
          <option value="sos">SOS Index</option>
          <option value="power">Power Ranking Score</option>
        </select>
      </div>
      <div class="statslab-group" id="statslabMetric2Group" style="display:none">
        <div class="statslab-group-label">vs. Stat</div>
        <select id="statslabMetric2">
          <option value="pf">Points For</option>
          <option value="pa" selected>Points Against</option>
          <option value="margin">Point Margin</option>
          <option value="winpct">Win %</option>
          <option value="allplaywinpct">All-Play Win %</option>
          <option value="vsplayoff">Win % vs. Playoff Teams</option>
          <option value="luck">Luck (xW Delta)</option>
          <option value="consistency">Scoring Consistency (std. dev.)</option>
          <option value="benchleft">Bench Points Left / Week</option>
          <option value="sos">SOS Index</option>
          <option value="power">Power Ranking Score</option>
        </select>
      </div>
      <div class="statslab-group" id="statslabWeeklyStatGroup" style="display:none">
        <div class="statslab-group-label">Stat</div>
        <select id="statslabWeeklyStat">
          <option value="pf">Points Scored</option>
          <option value="pa">Points Allowed</option>
          <option value="margin">Margin</option>
        </select>
      </div>
      <span id="statslabYearBadge" class="chart-year-badge" style="align-self:flex-start;height:auto"></span>
    </div>
    <div id="statslabResultWrap"></div>
    <p class="note" id="statslabNote" style="margin:10px 0 28px"></p>

    <div id="jump-finder" class="section-title" style="margin-top:32px;">${iconSvg('target')}Finder <span class="sub">filter every game, streak, or trade in league history</span></div>
    ${renderFinderHtml()}


    ${renderDraftValueHtml()}

    <div id="jump-oddscalc" class="section-title" style="margin-top:32px;">${iconSvg('odds')}Playoff Odds by Start</div>
    <div class="chart-toolbar">
      <select id="oddsWins">${Array.from({length:9},(_,i)=>i).map(n=>`<option value="${n}" ${n===1?'selected':''}>${n} win${n===1?'':'s'}</option>`).join("")}</select>
      <select id="oddsLosses">${Array.from({length:9},(_,i)=>i).map(n=>`<option value="${n}">${n} loss${n===1?'':'es'}</option>`).join("")}</select>
    </div>
    <div id="oddsResult">${renderPlayoffOddsHtml(1,0)}</div>

    <div id="jump-whatif" class="section-title" style="margin-top:32px;">${iconSvg('trade')}Schedule What-If <span class="sub">replay a season on another team's schedule</span></div>
    ${renderScheduleWhatIfHtml()}

    ${slotCurveHtml()}
    ${halvesHtml()}
    ${luckGamesHtml()}
    ${playerFinderHtml()}
    <div id="jump-war" class="section-title" style="margin-top:32px;">${iconSvg('power')}Player WAR <span class="sub">wins above replacement by player season</span></div>
    ${renderWarPlayersHtml()}

    <div id="jump-warteam" class="section-title" style="margin-top:32px;">${iconSvg('standings')}Team WAR <span class="sub">roster wins above replacement, built up week by week</span></div>
    ${renderWarTeamsHtml()}
    ${analyticsProjectionsHtml()}

    <div class="footnotes">
      <p>Lowest single-game score excludes Week 18 &mdash; rosters sit starters that week, which skews low scores.</p>
      <p>xW/xL is how many wins/losses a team "should" have had if every week it scored at or above that week's league average counted as a win, regardless of actual opponent. Luck is actual wins minus xW &mdash; positive means winning more than the scoring pace suggests. All-Play is a finer-grained version: each week, it's the record a team would have against all 11 other teams, not just their actual opponent &mdash; summed across the season. PF/PA/xW/xL/Luck/All-Play follow the season selector above (combined across a range, if one's picked); Career Team Grade (which also factors in rings and finishes) lives on the History and Franchise pages. 2022&ndash;2023 have no PF/PA or weekly data on record, so they're not selectable here.</p>
      <p><b>Points For vs. Points Against:</b> divided at that season's league-wide average PF and PA. Dot color marks the quadrant: green = high scoring &amp; lucky, red = low scoring &amp; unlucky, amber = high scoring but unlucky, blue = low scoring but lucky.</p>
      <p><b>Standings by Week:</b> cumulative rank after each regular-season week (ties broken by points for). Rank 1 is the top of the chart. The current top three teams are shown by default &mdash; click a name in the legend to add or hide a line.</p>
      <p><b>Team Profile:</b> each axis is scaled 0&ndash;100 relative to the other 11 teams (100 = best in the league on that measure). Reg. Season W% covers all four seasons (2022&ndash;2025); Playoff W%, High Scoring, Luck, Consistency, and Record vs. Playoff Teams now cover all four seasons. Consistency rewards a lower week-to-week scoring swing, not higher scoring.</p>
      <p><b>Draft Position, Skill &amp; Final Standing:</b> one point per team-season (2024&ndash;2025), not averaged by slot. Horizontal position is draft slot, vertical position is final standing, and color is that team's own average draft value-over-baseline that year (red=below the league baseline, green=above). Lets you compare draft position against draft skill as predictors of where a team actually finished.</p>
      <p><b>Playoff Odds by Start:</b> checks every team, in every season with weekly data on record, that had exactly the picked record after that many games, and shows how many went on to make the playoffs. Small samples (especially past 2-3 games) can swing hard on just one or two teams &mdash; the sample size shown lets you judge how much to trust it.</p>
      <p><b>Leaderboards:</b> scope is Career, a single season, or a custom multi-season range. Team Grade, Draft Grade, and Manager Grade are career-spanning formulas with no multi-season-subset version, so they're Career-only.</p>
      <p><b>Draft Value:</b> every stat is scored against the league's own draft history, not a national ranking or ADP service (no such data exists for this dataset) &mdash; a pick "wins" if it outperformed what picks at that same slot have actually returned in the Wofford League across 2024&ndash;2025. A player's PPG only counts weeks real scoring data exists for them, regardless of which team's roster they sat on that week. Where a pick's value comes from a small number of games (shown as "Xgm"), treat it with extra caution &mdash; it may reflect an injury or a short stint more than the pick itself.</p>
      <p><b>League-Wide Draft Value Curve:</b> average points-per-game returned by picks at each draft slot, pooled across both drafts &mdash; the baseline every other number on this page is measured against. Color scales from red (lowest PPG) to green (highest).</p>
      <p><b>Draft Skill by Team:</b> Round 1 hit rate is whether a team's Round 1 pick(s) beat the Round 1 baseline (max 2 picks per team, both drafts combined), shown with their average value in PPG. Steal/bust rate and value gained are whole-draft measures &mdash; steal/bust uses a &plusmn;3 PPG threshold against that pick's round baseline; value gained is the average PPG-over-baseline across every pick a team made.</p>
      <p><b>Value by Draft Phase/Position:</b> average value-over-baseline (in PPG) for each team's picks within each stretch of the draft, or grouped by position instead of round. Top 3 and bottom 3 shown by default &mdash; expand for the full ranking.</p>
      <p><b>Injury / Missed Games Impact:</b> for every player who held a roster spot for at least 3 weeks, the gap weeks inside that player's own run on the roster &mdash; bounded to his first through last week on that specific owner's team, so a guy who gets traded away doesn't rack up "missed" weeks after he's gone. Each missed week is priced at that player's own season PPG. Pooled across every season on file, including the current one in progress.</p>
    </div>
  `;
}

// Combined 2024-2025 luck/scoring totals for one owner.
// Combined career luck/scoring totals for one owner -- every year with weekly
// matchup data on record, not hardcoded to 2024-25, so an in-progress season
// (2026's Week 1) contributes too.
function combinedLuck(id){
  let w=0,l=0,pf=0,pa=0,xW=0,xL=0;
  Object.keys(MATCHUPS).map(Number).forEach(year=>{
    const t = seasonTotalsFromGames(id, year);
    if(t){
      w+=t.w; l+=t.l; pf+=t.pf; pa+=t.pa;
      const r = luckRating(id,year);
      if(r.actualW!=null){ xW+=r.xW; xL+=r.xL; }
    }
  });
  return {w,l,pf,pa,xW,xL,luck:w-xW};
}

// All regular-season weekly scores for one owner, for a consistency measure.
// Covers every year with weekly matchup data on record (not hardcoded to
// 2024-25), since this only needs MATCHUPS and ownerForTeam -- no year-end
// standings required.
function weeklyScores(id){
  const scores = [];
  Object.keys(MATCHUPS).map(Number).forEach(year=>{
    (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(oA===id) scores.push(sA);
        if(oB===id) scores.push(sB);
      });
    });
  });
  return scores;
}
function stddev(arr){
  if(arr.length<2) return 0;
  const mean = arr.reduce((a,b)=>a+b,0)/arr.length;
  return Math.sqrt(arr.reduce((a,b)=>a+(b-mean)**2,0)/arr.length);
}

// 0-100 normalized (relative to the rest of the league) profile across 6 measures.
function buildRadarProfile(){
  const ids = allOwnerIdsSorted().filter(o=>o!=="rm2" && careerStats()[o].years>0);
  const raw = {};
  ids.forEach(o=>{
    const cs = careerStats()[o];
    const cl = combinedLuck(o);
    const ext = extendedStandingsStats(o);
    const vpt = recordVsPlayoffTeams(o);
    const sd = stddev(weeklyScores(o));
    raw[o] = {
      regSeasonWinPct: cs.w/(cs.w+cs.l),
      playoffWinPct: (ext.playoffW+ext.playoffL)>0 ? ext.playoffW/(ext.playoffW+ext.playoffL) : 0,
      highScoring: cs.pfYears ? cs.pf/cs.pfYears : 0,
      luck: cl.luck,
      consistency: -sd,
      consistencyDisplay: sd,
      vsPlayoffTeams: (vpt.totalW+vpt.totalL)>0 ? vpt.totalW/(vpt.totalW+vpt.totalL) : 0
    };
  });
  const axes = ["regSeasonWinPct","playoffWinPct","highScoring","luck","consistency","vsPlayoffTeams"];
  const norm = {};
  ids.forEach(o=>{ norm[o]={}; });
  axes.forEach(ax=>{
    const vals = ids.map(o=>raw[o][ax]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    ids.forEach(o=>{ norm[o][ax] = hi>lo ? ((raw[o][ax]-lo)/(hi-lo))*100 : 50; });
  });
  return {ids, raw, norm, axes};
}

// One point per team-season (not averaged by slot) so draft position and
// draft skill can be seen together: x is where they drafted, y is where they
// finished, and color is how well they actually drafted that year (their
// average PPG-over-baseline that draft, red=worse, green=better) -- lets you
// see whether position or skill tracks final standing more closely.
function buildDraftPositionSkillScatter(years){
  const all = allDraftPicksWithValue();
  const points = [];
  const draftYears = Object.keys(DRAFTS).map(Number);
  const useYears = years ? draftYears.filter(y=>years.includes(y)) : draftYears;
  useYears.forEach(year=>{
    const d = DRAFTS[year];
    if(!d || !d.picks) return;
    if(!SEASONS[year]) return;   // season still in progress: no final standing to plot against yet
    d.order.forEach((owner,i)=>{
      const t = SEASONS[year].find(s=>s.owner===owner);
      if(!t) return;
      const picks = all.filter(p=>p.year===year && p.teamOwner===owner);
      if(!picks.length) return;
      const avgValue = picks.reduce((a,p)=>a+p.value,0)/picks.length;
      points.push({x:i+1, y:t.rank, value:avgValue, team:t.team, year});
    });
  });
  const values = points.map(p=>p.value);
  const min = Math.min(...values), max = Math.max(...values);
  return points.map(p=>({...p, color: ppgGradientColor(p.value, min, max)}));
}

function buildScatterPFPA(yearSel){
  const years = Array.isArray(yearSel) ? yearSel : [yearSel];
  if(years.length>1){
    // Multi-season / career: points per game across every picked season, so franchises with
    // different numbers of seasons (e.g. 5 vs 3) stay comparable.
    return ownersForYears(years).map(id=>{
      let pf=0, pa=0, g=0;
      years.forEach(y=>{ const t = seasonTotalsFromGames(id,y); if(t){ pf+=t.pf; pa+=t.pa; g+=t.w+t.l; } });
      if(!g) return null;
      const name = currentTeamName(id);
      return {label:name, fullLabel:name, x:pf/g, y:pa/g, color:ownerColor(id), games:g};
    }).filter(Boolean);
  }
  const year = years[0];
  if(SEASONS[year]) return SEASONS[year].filter(t=>t.owner!=="rm2").map(t=>({label:t.team, fullLabel:t.team, x:t.pf, y:t.pa, color:ownerColor(t.owner)}));
  // No SEASONS entry yet (a season still in progress, e.g. 2026) -- compute
  // PF/PA directly from games played so far instead.
  return ownersForYears([year]).map(id=>{
    const t = seasonTotalsFromGames(id, year);
    if(!t) return null;
    const name = currentTeamName(id);
    return {label:name, fullLabel:name, x:t.pf, y:t.pa, color:ownerColor(id)};
  }).filter(Boolean);
}

// Rank (1=best) after each regular-season week, ties broken by cumulative points for.
function computeStandingsByWeek(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const ids = allOwnerIdsSorted().filter(id=>{
    if(id==="rm2") return false;
    if(SEASONS[year]) return SEASONS[year].some(t=>t.owner===id);
    // No SEASONS entry yet (a season still in progress) -- fall back to
    // whoever actually shows up in that year's games.
    return weeks.some(week=>week.g.some(([tA,,tB])=>ownerForTeam(year,tA)===id || ownerForTeam(year,tB)===id));
  });
  const cumW={}, cumL={}, cumPF={};
  ids.forEach(id=>{ cumW[id]=0; cumL[id]=0; cumPF[id]=0; });
  const series={}; ids.forEach(id=>series[id]=[]);
  const weekLabels=[];
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA=ownerForTeam(year,tA), oB=ownerForTeam(year,tB);
      if(oA in cumW){ cumPF[oA]+=sA; if(sA>sB) cumW[oA]++; else cumL[oA]++; }
      if(oB in cumW){ cumPF[oB]+=sB; if(sB>sA) cumW[oB]++; else cumL[oB]++; }
    });
    const ranked = ids.slice().sort((a,b)=>{
      const pctA = cumW[a]/((cumW[a]+cumL[a])||1), pctB = cumW[b]/((cumW[b]+cumL[b])||1);
      if(pctB!==pctA) return pctB-pctA;
      return cumPF[b]-cumPF[a];
    });
    ranked.forEach((id,i)=>{ series[id].push(i+1); });
    weekLabels.push(week.w);
  });
  return {weekLabels, series, ids};
}

// Strength of schedule = how well EVERY OTHER team would have done on this team's
// schedule. Each other team replays this team's opponents week by week using the
// real scores of that week (when this team's opponent was the other team itself,
// that team plays this team instead). The share of those games the others win is
// the schedule's "others' win rate": lower = harder schedule. Indexed so 100 = the
// league-average schedule, with +1.5 points for every 1% the others' win rate drops,
// so tough and soft schedules separate clearly (roughly 75-125 in a 12-team year).
// This captures both who a team played and when it played them.
function computeSOS(year){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff);
  const owners = ownersForYears([year]);
  const wk = weeks.map(week=>{
    const m = {};
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA) m[oA] = {s:sA, opp:oB, os:sB};
      if(oB) m[oB] = {s:sB, opp:oA, os:sA};
    });
    return m;
  });
  const raw = [];
  owners.forEach(X=>{
    let wins = 0, games = 0;
    owners.forEach(T=>{
      if(T===X) return;
      wk.forEach(m=>{
        if(!m[X] || !m[T]) return;
        const oppScore = m[X].opp===T ? m[X].s : m[X].os;
        const mine = m[T].s;
        games++;
        if(mine>oppScore) wins++; else if(mine===oppScore) wins += 0.5;
      });
    });
    if(games) raw.push({id:X, othersWinPct: wins/games});
  });
  if(!raw.length) return [];
  const leagueMean = raw.reduce((a,r)=>a+r.othersWinPct,0)/raw.length;
  return raw
    .map(r=>({id:r.id, othersWinPct:r.othersWinPct, index: 100 + (leagueMean - r.othersWinPct)*150}))
    .sort((a,b)=>b.index-a.index);
}
function buildLuckBars(years){
  const useYears = years || Object.keys(MATCHUPS).map(Number);
  const rows = [];
  ownersForYears(useYears).forEach(id=>{
    let total = 0, any = false;
    useYears.forEach(year=>{
      const r = luckRating(id,year);
      if(r.actualW!=null){ total += r.luck; any = true; }
    });
    if(any) rows.push({label:currentTeamName(id), val:total});
  });
  return rows.sort((a,b)=>b.val-a.val);
}
function teamScoringRange(yearSel){
  const years = Array.isArray(yearSel) ? yearSel : [yearSel];
  const byOwner = {};
  years.forEach(year=>{
    (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{
        [[tA,sA],[tB,sB]].forEach(([t,sc])=>{
          const o = ownerForTeam(year,t);
          if(!o || o==="rm2") return;
          (byOwner[o]=byOwner[o]||[]).push(sc);
        });
      });
    });
  });
  function percentile(sorted, p){
    const idx = (sorted.length-1)*p;
    const lo = Math.floor(idx), hi = Math.ceil(idx);
    if(lo===hi) return sorted[lo];
    return sorted[lo] + (sorted[hi]-sorted[lo])*(idx-lo);
  }
  return Object.keys(byOwner).map(owner=>{
    const scores = byOwner[owner].slice().sort((a,b)=>a-b);
    const n = scores.length;
    const median = n%2 ? scores[(n-1)/2] : (scores[n/2-1]+scores[n/2])/2;
    return {
      ownerId: owner,
      min: scores[0], max: scores[n-1], median,
      q1: percentile(scores,0.25), q3: percentile(scores,0.75)
    };
  }).sort((a,b)=>b.median-a.median);
}

if(typeof Chart !== "undefined"){
  Chart.defaults.font.family = "'Source Serif 4', serif";
  Chart.defaults.color = (getComputedStyle(document.documentElement).getPropertyValue('--muted').trim()||'#746B58');
  Chart.defaults.borderColor = (getComputedStyle(document.documentElement).getPropertyValue('--line').trim()||'#E0CD86');
  Chart.defaults.plugins.legend.labels.color = (getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||(getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A'));
  Chart.defaults.plugins.legend.labels.font = {family:"'Avenir Next','Avenir','Nunito Sans',Arial,sans-serif", weight:700, size:11};
  Chart.defaults.plugins.tooltip.backgroundColor = (getComputedStyle(document.documentElement).getPropertyValue('--tipbg').trim()||'#1C1C1D');
  Chart.defaults.plugins.tooltip.titleColor = (getComputedStyle(document.documentElement).getPropertyValue('--gold').trim()||'#DBA514');
  Chart.defaults.plugins.tooltip.titleFont = {family:"'Avenir Next','Avenir','Nunito Sans',Arial,sans-serif", weight:700};
  Chart.defaults.plugins.tooltip.bodyColor = "#F7F3E8";
  Chart.defaults.plugins.tooltip.borderColor = (getComputedStyle(document.documentElement).getPropertyValue('--gold-deep').trim()||'#8F6B0D');
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 6;
  Chart.defaults.plugins.tooltip.displayColors = false;
  // Default tooltip line: cap decimals at 3 for win percentages, 2 for everything else.
  const _tipLabel = function(c){
    const lab = (c.dataset && c.dataset.label) ? c.dataset.label : '';
    let v = c.parsed;
    if(v && typeof v==='object') v = (c.chart.options.indexAxis==='y') ? v.x : v.y;
    if(typeof v!=='number' || !isFinite(v)) return (lab ? lab+': ' : '') + c.formattedValue;
    const dp = /win\s*%|w%|win pct|win percentage/i.test(lab) ? 3 : 2;
    const txt = (+v.toFixed(dp)).toString();
    return (lab ? lab+': ' : '') + txt;
  };
  Chart.register({id:'tipDecimals', beforeInit:function(chart){
    const o = chart.config.options = chart.config.options || {};
    o.plugins = o.plugins || {};
    const t = o.plugins.tooltip = o.plugins.tooltip || {};
    t.callbacks = t.callbacks || {};
    if(!t.callbacks.label) t.callbacks.label = _tipLabel;
  }});
  // Loading skeletons: every chart-wrap gets a shimmering placeholder (see the
  // .chart-skeleton CSS + the skel-<canvasId> divs next to each <canvas>) that's
  // removed here once that chart's own draw animation finishes.
  Chart.defaults.animation = Chart.defaults.animation || {};
  Chart.defaults.animation.onComplete = function(ctx){
    const chart = (ctx && ctx.chart) || this;
    const canvas = chart && chart.canvas;
    if(!canvas) return;
    const skel = document.getElementById('skel-'+canvas.id);
    if(skel) skel.remove();
  };
}

const _chartInstances = {};
// A quick jump-nav bar for long pages -- items: [{id, label}, ...].
function renderJumpNav(items){
  return `<div class="jump-nav">
    ${items.map(i=>`<a href="#${i.id}" onclick="event.preventDefault();var e=document.getElementById('${i.id}');if(e){if(window.openSection)openSection(e);e.scrollIntoView({behavior:'smooth',block:'start'});}">${i.label}</a>`).join("")}
  </div>`;
}

function renderStaticChart(canvasId, buildFn){
  const canvas = document.getElementById(canvasId);
  if(!canvas || typeof Chart==="undefined") return;
  if(_chartInstances[canvasId]){ _chartInstances[canvasId].destroy(); }
  _chartInstances[canvasId] = buildFn(canvas);
}

// Shared quadrant-chart plugin: a bold dashed crosshair at the (avgX, avgY)
// midpoint plus four corner label boxes. cornerLabels = {tl,tr,bl,br}, each
// a 2-line [string,string] array. Pixel positions come from the chart's own
// scales, so this works whether or not an axis is reversed.
// Shared "team name near each scatter dot" label plugin -- tries a handful
// of offset positions around each point and picks the first that doesn't
// collide with an already-placed label. Full team names run longer than
// the old abbreviations, so every scatter chart on the site routes its
// labels through this one collision-avoiding placer rather than drawing
// them at a fixed spot, which is how two names used to overlap on a
// crowded chart.
function makeTeamLabelPlugin(rows, datasetIndex){
  datasetIndex = datasetIndex || 0;
  return {
    id:'teamLabels',
    afterDatasetsDraw(chart){
      const {ctx} = chart;
      const meta = chart.getDatasetMeta(datasetIndex);
      ctx.save();
      ctx.font = '700 9px "Avenir Next","Nunito Sans",Arial,sans-serif';
      ctx.fillStyle = (getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A');
      const placed = [];
      function overlaps(a,b){ return !(a.x+a.w<b.x || b.x+b.w<a.x || a.y+a.h<b.y || b.y+b.h<a.y); }
      rows.forEach((r,i)=>{
        const pt = meta.data[i];
        if(!pt) return;
        const px = pt.x, py = pt.y;
        const w = ctx.measureText(r.label).width, h = 11;
        const candidates = [
          {tx:px, ty:py-9, align:'center', bx:px-w/2, by:py-9-h},
          {tx:px, ty:py+18, align:'center', bx:px-w/2, by:py+9},
          {tx:px+9, ty:py+3, align:'left', bx:px+9, by:py-h/2},
          {tx:px-9, ty:py+3, align:'right', bx:px-9-w, by:py-h/2},
          {tx:px, ty:py-22, align:'center', bx:px-w/2, by:py-22-h},
          {tx:px, ty:py+31, align:'center', bx:px-w/2, by:py+22}
        ];
        let chosen = candidates[0];
        for(const c of candidates){
          const rect = {x:c.bx-2, y:c.by-2, w:w+4, h:h+4};
          if(!placed.some(p=>overlaps(rect,p))){ chosen=c; break; }
        }
        placed.push({x:chosen.bx-2, y:chosen.by-2, w:w+4, h:h+4});
        ctx.textAlign = chosen.align;
        ctx.fillText(r.label, chosen.tx, chosen.ty);
      });
      ctx.restore();
    }
  };
}

function makeQuadrantPlugin(avgX, avgY, cornerLabels){
  return {
    id:'quadrants',
    beforeDraw(chart){
      const {ctx, chartArea:{left,right,top,bottom}, scales:{x,y}} = chart;
      ctx.save();
      const xMid = x.getPixelForValue(avgX), yMid = y.getPixelForValue(avgY);
      ctx.strokeStyle = '#8F6B0D';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7,5]);
      ctx.beginPath(); ctx.moveTo(xMid,top); ctx.lineTo(xMid,bottom); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(left,yMid); ctx.lineTo(right,yMid); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    },
    afterDraw(chart){
      const {ctx, chartArea:{left,right,top,bottom}} = chart;
      ctx.save();
      ctx.font = '700 11px "Avenir Next","Nunito Sans",Arial,sans-serif';
      ctx.textBaseline = 'top';
      const W = 118, H = 34;
      function place(x,y,align,lines){
        const bx = align==='left' ? x : x-W;
        ctx.fillStyle = '#F7F3E8'; ctx.strokeStyle = (getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A'); ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bx,y,W,H,4) : ctx.rect(bx,y,W,H);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = (getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A'); ctx.textAlign = 'center';
        ctx.fillText(lines[0], bx+W/2, y+6);
        ctx.fillText(lines[1], bx+W/2, y+20);
      }
      place(left+8, top+8, 'left', cornerLabels.tl);
      place(right-8, top+8, 'right', cornerLabels.tr);
      place(left+8, bottom-8-H, 'left', cornerLabels.bl);
      place(right-8, bottom-8-H, 'right', cornerLabels.br);
      ctx.restore();
    }
  };
}

function renderPFPAChart(yearSel){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const multi = Array.isArray(yearSel) && yearSel.length>1;
    const rows = buildScatterPFPA(yearSel);
    const xs = rows.map(r=>r.x), ys = rows.map(r=>r.y);
    const padX = multi ? 4 : 100, padY = multi ? 3 : 40;
    const xLo = Math.floor(Math.min(...xs)-padX), xHi = Math.ceil(Math.max(...xs)+padX);
    const yLo = Math.floor(Math.min(...ys)-padY), yHi = Math.ceil(Math.max(...ys)+padY);
    const avgX = rows.reduce((a,r)=>a+r.x,0)/rows.length;
    const avgY = rows.reduce((a,r)=>a+r.y,0)/rows.length;
    rows.forEach(r=>{
      const highScore = r.x>=avgX, highAgainst = r.y>=avgY;
      if(highScore && !highAgainst) r.color = '#3D7A4E';      // green: high scoring, lucky
      else if(!highScore && highAgainst) r.color = '#B23B3B'; // red: low scoring, bad luck
      else r.color = '#9A927E';                                // gray: mixed
    });

    // Team name labels: greedy placement that tries a few offsets around each point
    // and picks the first that doesn't collide with an already-placed label.
    const teamLabelPlugin = makeTeamLabelPlugin(rows);

    // Points Against is lower-is-better, so the y-axis is reversed (see
    // scales.y.reverse below) -- low PA/"lucky schedule" sits at the top,
    // high PA/"bad luck" at the bottom, the same up-right-is-best
    // convention as a typical efficiency-vs-volume quadrant chart.
    const quadrantPlugin = makeQuadrantPlugin(avgX, avgY, {
      tl:['Low Scorers','Lucky Schedule'],
      tr:['High Scorers','Lucky Schedule'],
      bl:['Low Scorers','Bad Luck'],
      br:['High Scorers','Bad Luck']
    });
    return new Chart(canvas, {
      type:'scatter',
      data:{ datasets:[{label:'Teams', data:rows.map(r=>({x:r.x,y:r.y,label:r.label,fullLabel:r.fullLabel})), backgroundColor:rows.map(r=>r.color), pointRadius:6, pointHoverRadius:8}] },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>c.raw.fullLabel?`${c.raw.fullLabel}: PF ${(+c.raw.x).toFixed(2)}, PA ${(+c.raw.y).toFixed(2)}`:''}},
          datalabels:{ display:false } },
        scales:{ x:{title:{display:true,text:multi?'Points For per game (all-time)':'Points For'}, min:xLo, max:xHi}, y:{title:{display:true,text:(multi?'Points Against per game (all-time)':'Points Against')+' (reversed — lower is better, up = good)'}, min:yLo, max:yHi, reverse:true} }
      },
      plugins:[quadrantPlugin, teamLabelPlugin]
    });
  });
}

// All-play win% (record vs. every team every week, not just the actual
// schedule) on the y-axis against actual win% on the x-axis. A team above
// the diagonal-ish crosshair midpoint on both is legitimately good; a team
// with a strong all-play mark but a weak actual record has been unlucky
// with matchup timing, and the reverse means the schedule has been kind.
function buildScatterAllPlayWinPct(yearSel){
  const years = Array.isArray(yearSel) ? yearSel : [yearSel];
  const acc = {};
  years.forEach(y=>{
    const apById = {};
    computeAllPlayRecord(y).forEach(r=>{ apById[r.owner] = r; });
    computeCurrentStandings(y).filter(s=>s.games>0).forEach(st=>{
      const a = acc[st.owner] = acc[st.owner] || {w:0,l:0,t:0,apW:0,apG:0};
      a.w += st.w; a.l += st.l; a.t += (st.t||0);
      const ap = apById[st.owner];
      if(ap){ a.apW += ap.w + 0.5*ap.t; a.apG += ap.games; }
    });
  });
  const ids = ownersForYears(years);
  return ids.filter(id=>acc[id] && (acc[id].w+acc[id].l+acc[id].t)>0).map(id=>{
    const a = acc[id], g = a.w+a.l+a.t;
    const name = currentTeamName(id);
    return {label:name, fullLabel:name, x:(a.w+0.5*a.t)/g*100, y:(a.apG ? a.apW/a.apG : 0)*100, color:ownerColor(id)};
  });
}

function renderAllPlayWinPctChart(yearSel){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const rows = buildScatterAllPlayWinPct(yearSel);
    const xLo = 0, xHi = 100, yLo = 0, yHi = 100;
    const avgX = rows.reduce((a,r)=>a+r.x,0)/rows.length;
    const avgY = rows.reduce((a,r)=>a+r.y,0)/rows.length;
    rows.forEach(r=>{
      const highActual = r.x>=avgX, highAllPlay = r.y>=avgY;
      if(highActual && highAllPlay) r.color = '#3D7A4E';        // green: winning and deserving it
      else if(!highActual && !highAllPlay) r.color = '#B23B3B'; // red: losing and deserving it
      else r.color = '#9A927E';                                  // gray: record and process disagree
    });

    const teamLabelPlugin = makeTeamLabelPlugin(rows);

    const quadrantPlugin = makeQuadrantPlugin(avgX, avgY, {
      tl:['Unlucky','Process > Record'],
      tr:['Elite','Winning It All'],
      bl:['Struggling','Earned It'],
      br:['Lucky','Record > Process']
    });

    return new Chart(canvas, {
      type:'scatter',
      data:{ datasets:[{label:'Teams', data:rows.map(r=>({x:r.x,y:r.y,label:r.label,fullLabel:r.fullLabel})), backgroundColor:rows.map(r=>r.color), pointRadius:6, pointHoverRadius:8}] },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>c.raw.fullLabel?`${c.raw.fullLabel}: Actual ${pctFmt(c.raw.x/100)}, All-Play ${pctFmt(c.raw.y/100)}`:''}},
          datalabels:{ display:false } },
        scales:{ x:{title:{display:true,text:'Actual Win%'}, min:xLo, max:xHi}, y:{title:{display:true,text:'All-Play Win%'}, min:yLo, max:yHi} }
      },
      plugins:[quadrantPlugin, teamLabelPlugin]
    });
  });
}

function renderRadarChart(id, id2){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const {ids, raw, norm, axes} = buildRadarProfile();
    const useId = (id && ids.includes(id)) ? id : ids[0];
    const useId2 = (id2 && ids.includes(id2) && id2!==useId) ? id2 : null;
    const labels = ["Reg. Season W%","Playoff W%","High Scoring","Luck","Consistency","vs. Playoff Teams"];

    function tooltipLine(teamId, axIdx){
      const r = raw[teamId];
      const vals = {
        regSeasonWinPct: pctFmt(r.regSeasonWinPct),
        playoffWinPct: pctFmt(r.playoffWinPct),
        highScoring: r.highScoring.toFixed(2)+' PF/season',
        luck: (r.luck>0?'+':'')+(+r.luck).toFixed(2),
        consistency: r.consistencyDisplay.toFixed(2)+' pt weekly swing',
        vsPlayoffTeams: pctFmt(r.vsPlayoffTeams)
      };
      return `${currentTeamName(teamId)} \u2014 ${labels[axIdx]}: ${vals[axes[axIdx]]}`;
    }

    const datasets = [{
      label: currentTeamName(useId),
      data: axes.map(ax=>norm[useId][ax]),
      backgroundColor:'rgba(219,165,20,0.25)',
      borderColor:'#DBA514',
      borderWidth:2,
      pointBackgroundColor:'#DBA514',
      pointRadius:4
    }];
    if(useId2){
      datasets.push({
        label: currentTeamName(useId2),
        data: axes.map(ax=>norm[useId2][ax]),
        backgroundColor:'rgba(47,93,138,0.25)',
        borderColor:'#2F5D8A',
        borderWidth:2,
        pointBackgroundColor:'#2F5D8A',
        pointRadius:4
      });
    }

    return new Chart(canvas, {
      type:'radar',
      data:{ labels, datasets },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display: !!useId2, position:'bottom'},
          tooltip:{ callbacks:{ label:c=> tooltipLine(c.datasetIndex===0?useId:useId2, c.dataIndex) } } },
        scales:{ r:{ min:0, max:100, ticks:{stepSize:25, showLabelBackdrop:false}, pointLabels:{font:{size:10}} } }
      }
    });
  });
}

function renderDraftPositionChart(years){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const points = buildDraftPositionSkillScatter(years);
    if(!points.length){
      return new Chart(canvas, { type:'scatter', data:{datasets:[]},
        options:{ maintainAspectRatio:false, plugins:{ legend:{display:false},
          title:{display:true,text:'No draft on record for this season yet.',font:{size:13}} },
          scales:{ x:{display:false}, y:{display:false} } } });
    }
    return new Chart(canvas, {
      type:'scatter',
      data:{ datasets:[{
        label:'Draft slot vs. final standing, colored by draft skill',
        data:points,
        backgroundColor: points.map(p=>p.color),
        pointRadius:7, pointHoverRadius:9
      }] },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>{
          const p = points[c.dataIndex];
          return `${p.team} (${p.year}): drafted #${p.x} &rarr; finished #${p.y} · draft value ${p.value>0?'+':''}${p.value.toFixed(2)} PPG-over-baseline`;
        }}} },
        scales:{
          x:{ title:{display:true,text:'Draft Position'}, min:0.5, max:12.5,
              afterBuildTicks:axis=>{ axis.ticks = Array.from({length:12},(_,i)=>({value:i+1})); } },
          y:{ title:{display:true,text:'Final Standing'}, min:0.5, max:12.5, reverse:true,
              afterBuildTicks:axis=>{ axis.ticks = Array.from({length:12},(_,i)=>({value:i+1})); } }
        }
      }
    });
  });
}

// Red-gold-green heat strip painted behind the value-curve line, one band
// per round, colored by that round's own baseline PPG (same ppgGradientColor
// scale used on the Draft Report's pick-value tables) -- the footnote below
// the chart has always described this coloring; this plugin is what actually
// draws it, rather than leaving the line chart a single flat gold color.
function makeDraftCurveHeatPlugin(values){
  const real = values.filter(v=>v!=null);
  const min = Math.min(...real), max = Math.max(...real);
  return {
    id:'draftCurveHeat',
    beforeDatasetsDraw(chart){
      const {ctx, chartArea, scales} = chart;
      const xScale = scales.x;
      ctx.save();
      ctx.globalAlpha = 0.16;
      values.forEach((v,i)=>{
        if(v==null) return;
        const leftPx = i===0 ? chartArea.left : (xScale.getPixelForValue(i-1)+xScale.getPixelForValue(i))/2;
        const rightPx = i===values.length-1 ? chartArea.right : (xScale.getPixelForValue(i)+xScale.getPixelForValue(i+1))/2;
        ctx.fillStyle = ppgGradientColor(v, min, max);
        ctx.fillRect(leftPx, chartArea.top, rightPx-leftPx, chartArea.bottom-chartArea.top);
      });
      ctx.restore();
    }
  };
}

function renderDraftValueCurveChart(){
  renderStaticChart('chartDraftValueCurve', canvas=>{
    const baseline = draftRoundBaseline();
    const rounds = Array.from({length:16},(_,i)=>i+1);
    const values = rounds.map(r=>baseline[r]!=null?Number(baseline[r].toFixed(2)):null);
    return new Chart(canvas, {
      type:'line',
      data:{
        labels: rounds.map(r=>'Rd '+r),
        datasets: [{ label:'Avg PPG', data: values, borderColor:'#8F6B0D', backgroundColor:'#8F6B0D', tension:0.25, pointRadius:3, borderWidth:2 }]
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false} },
        scales:{ y:{title:{display:true,text:'Avg PPG'}}, x:{title:{display:true,text:'Draft Round'}} }
      },
      plugins:[makeDraftCurveHeatPlugin(values)]
    });
  });
}

// Restrained line palette: gold accent first, then charcoal and neutral tones.
const LINE_PALETTE = ['#DBA514','#282829','#5E7186','#9A927E','#8F6B0D','#B8B2A2','#4A4A4C','#C9A94D','#7C8A99','#6B6455','#D8C58A','#A0A8B0'];
function renderStandingsChart(year){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const {weekLabels, series, ids} = computeStandingsByWeek(year);
    return new Chart(canvas, {
      type:'line',
      data:{
        labels: weekLabels.map(w=>'Wk '+w),
        datasets: (()=>{ const lastOf=id=>{ const a=series[id]||[]; return a.length?a[a.length-1]:99; }; const order=[...ids].sort((a,b)=>lastOf(a)-lastOf(b)); return ids.map(id=>{ const c=LINE_PALETTE[order.indexOf(id)%LINE_PALETTE.length]; return {id,c}; }); })().map(({id,c})=>({ label:currentTeamName(id), data:series[id], borderColor:c, backgroundColor:c, tension:0.15, pointRadius:3, borderWidth:2.5, hidden: !(series[id] && series[id].length && series[id][series[id].length-1]<=3) }))
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{position:'bottom', labels:{boxWidth:10, font:{size:10}}} },
        scales:{ y:{reverse:true, min:1, max:12, ticks:{stepSize:1}, title:{display:true,text:'Rank'}}, x:{title:{display:true,text:'Week'}} }
      }
    });
  });
}

// Stats Lab trend chart -- a line per team across a season range (2+ years).
// The single-season case doesn't use this; it draws a percentile strip
// instead (see buildStatsLabPercentileRows/renderPercentileChart).
function renderStatsLabChart(teamIds, years, metricKey){
  const metric = STATS_LAB_METRICS[metricKey] || STATS_LAB_METRICS.pf;
  renderStaticChart('chartStatsLab', canvas=>{
    return new Chart(canvas, {
      type:'line',
      data:{
        labels: years.map(String),
        datasets: teamIds.map(id=>({
          label: currentTeamName(id),
          data: years.map(y=>metric.get(id,y)),
          borderColor: LINE_PALETTE[teamIds.indexOf(id)%LINE_PALETTE.length], backgroundColor: LINE_PALETTE[teamIds.indexOf(id)%LINE_PALETTE.length],
          tension:0.2, pointRadius:3, borderWidth:2, spanGaps:true
        }))
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{position:'bottom', labels:{boxWidth:10, font:{size:10}}} },
        scales:{ y:{title:{display:true,text:metric.label}}, x:{title:{display:true,text:'Season'}} }
      }
    });
  });
}

// ---- Power Rankings bump chart (custom SVG, not Chart.js) ----
// A ranked "bump chart" in the style of a party-standings-over-time graphic:
// one S-curved line per team threading through its rank at each week, a
// colored badge + name parked at each line's current tip, rank numbers down
// the left edge, and week labels angled across the top. Built as raw SVG
// (rather than a Chart.js canvas) because the badges/labels need to track
// exact points along a curved path, which getPointAtLength gives for free.

function teamInitials(name){
  const words = name.replace(/[^A-Za-z0-9 ]/g,'').trim().split(/\s+/).filter(Boolean);
  if(!words.length) return '?';
  if(words.length===1) return words[0].slice(0,2).toUpperCase();
  return (words[0][0]+words[1][0]).toUpperCase();
}

// Bump-chart S-curve between two points: a cubic bezier whose control points
// sit at the horizontal midpoint, which is the standard construction for the
// smooth sigmoid transitions these charts are known for.
function bumpSegment(x1,y1,x2,y2){
  return `L ${x2} ${y2}`;
}

let _powerBumpLayout = null; // cached layout from the last static render, reused by the animation

// Shared sizing for badges/labels -- kept small so a full 12-team season fits
// without crowding. `opts.weekSpacing` switches from the compact "whole
// season, fixed width" layout (used for the static view) to a fixed
// pixels-per-week layout that can run wider than the viewBox (used for the
// panning slomo animation below).
function buildPowerBumpLayout(year, opts){
  opts = opts || {};
  const {weekLabels, series, ids} = computePowerRankingsByWeek(year);
  const n = ids.length || 1;
  const leftPad = 26, topPad = 44, rightPad = 120, bottomPad = 14;
  const rowH = 29;
  const plotW = opts.weekSpacing
    ? Math.max(40, (weekLabels.length-1) * opts.weekSpacing)
    : 680; // fixed compact width for the static "whole season" view
  const width = leftPad + plotW + rightPad;
  const height = topPad + rowH*(n-1) + bottomPad;
  const xFor = i => weekLabels.length>1 ? leftPad + (i/(weekLabels.length-1))*plotW : leftPad + plotW/2;
  const yFor = rank => topPad + (rank-1)*rowH;
  const lines = ids.map(id=>{
    const raw = series[id];
    const pts = [];
    raw.forEach((rank,i)=>{ if(rank!=null) pts.push({x:xFor(i), y:yFor(rank), week:weekLabels[i], rank}); });
    let d = '';
    pts.forEach((p,i)=>{ d += (i===0? `M ${p.x} ${p.y} ` : bumpSegment(pts[i-1].x, pts[i-1].y, p.x, p.y)+' '); });
    // Forward-filled per-week-index rank lookup, so the animation's badge
    // number can show the rank as of whatever week is currently playing,
    // not just the season's final standing.
    const ranksByIndex = []; let last = null;
    raw.forEach(r=>{ if(r!=null) last = r; ranksByIndex.push(last); });
    return { id, color:ownerColor(id), name:currentTeamName(id), initials:teamInitials(currentTeamName(id)), pts, d, ranksByIndex };
  });
  return { weekLabels, ids, n, leftPad, topPad, rightPad, bottomPad, rowH, plotW, width, height, xFor, yFor, lines };
}

// viewW lets the caller draw content wider than what's actually visible --
// the svg's viewBox is clipped to viewW/height, so panning is just a matter
// of animating the viewBox's min-x afterward (see playPowerRankingsSlomo).
function renderPowerBumpSVG(layout, viewW){
  viewW = viewW || layout.width;
  const {weekLabels, n, leftPad, topPad, plotW, height, yFor, xFor, lines} = layout;
  const gridlines = Array.from({length:n},(_,i)=>i+1).map(rank=>
    `<line class="bump-gridline" x1="${leftPad}" y1="${yFor(rank)}" x2="${leftPad+plotW}" y2="${yFor(rank)}"/>
     <text class="bump-axis-label" x="${leftPad-8}" y="${yFor(rank)}" text-anchor="end" dominant-baseline="central">${rank}</text>`
  ).join('');
  const weekTicks = weekLabels.map((w,i)=>
    `<text class="bump-week-label" x="${xFor(i)}" y="${topPad-12}" text-anchor="start" transform="rotate(-32 ${xFor(i)} ${topPad-12})">Wk ${w}</text>`
  ).join('');
  const lineEls = lines.map(l=>{
    const tip = l.pts[l.pts.length-1];
    if(!tip) return '';
    return `
    <g data-owner="${l.id}">
      <path class="bump-line" d="${l.d}" style="stroke:${l.color};color:${l.color};filter:drop-shadow(0 0 4px ${l.color}66)"/>
      ${l.pts.map(p=>`<circle class="bump-dot" cx="${p.x}" cy="${p.y}" r="2" fill="${l.color}"/>`).join('')}
      <g class="bump-tip" transform="translate(${tip.x},${tip.y})">
        <circle class="bump-badge-circle" r="8" fill="${l.color}"/>
        <text class="bump-badge-text" x="0" y="1">${l.initials}</text>
        <text class="bump-rank-num" x="13" y="1" dominant-baseline="central" fill="${l.color}">${tip.rank}</text>
        <text class="bump-team-name" x="13" y="1" dx="12" dominant-baseline="central">${l.name}</text>
      </g>
    </g>`;
  }).join('');
  return `<svg class="bump-svg" viewBox="0 0 ${viewW} ${height}" width="${viewW}" height="${height}" preserveAspectRatio="xMinYMin meet">
    ${gridlines}${weekTicks}${lineEls}
  </svg>`;
}

function sizePowerBumpWrap(viewW, height){
  const chartWrapMain = document.getElementById('chartWrapMain');
  if(!chartWrapMain) return;
  // The SVG scales to the container's width (width:100%/height:auto tracking
  // the viewBox aspect ratio), so the wrap needs to size by that same ratio
  // rather than a fixed pixel height, or narrower screens would either clip
  // the chart or leave dead space below it.
  chartWrapMain.style.height = "auto";
  chartWrapMain.style.aspectRatio = `${viewW} / ${height}`;
  chartWrapMain.style.overflow = "visible";
}

function renderPowerRankingsChart(year){
  stopPowerRankingsAnim();
  const wrap = document.getElementById('powerBumpWrap');
  const chartWrapMain = document.getElementById('chartWrapMain');
  const skel = document.getElementById('skel-chartAnalyticsMain');
  if(skel) skel.remove();
  if(!wrap) return;
  const layout = buildPowerBumpLayout(year);
  _powerBumpLayout = layout;
  if(!layout.lines.length || !layout.weekLabels.length){
    wrap.innerHTML = '<p class="note">Not enough weeks played yet to chart a progression.</p>';
    if(chartWrapMain) chartWrapMain.style.height = "120px";
    return;
  }
  wrap.innerHTML = renderPowerBumpSVG(layout);
  sizePowerBumpWrap(layout.width, layout.height);
}

// Stops any in-progress Power Rankings slomo playback -- called whenever the
// chart type, year, or page changes out from under it so a stray animation
// frame doesn't keep mutating a chart that's no longer showing.
let _powerAnimFrame = null;
function stopPowerRankingsAnim(){
  if(_powerAnimFrame){ cancelAnimationFrame(_powerAnimFrame); _powerAnimFrame = null; }
  const btn = document.getElementById('powerPlayBtn');
  if(btn) btn.innerHTML = '&#9654; Slomo Progression';
}

// Redraws the bump chart as a panning "chase cam": each team's line grows
// along its curve at a deliberately slow, eased pace, with that team's
// initials badge riding the tip as it draws and its rank number updating to
// whatever week is currently playing (not the season's final standing),
// while the view itself pans right to track the current week -- so earlier
// weeks scroll off the left edge and stay bigger/readable instead of the
// whole season being squeezed thin to
// fit on one static screen.
function playPowerRankingsSlomo(year){
  const btn = document.getElementById('powerPlayBtn');
  if(_powerAnimFrame){ stopPowerRankingsAnim(); renderPowerRankingsChart(year); return; }
  const wrap = document.getElementById('powerBumpWrap');
  if(!wrap) return;
  const weekSpacing = 130;
  const layout = buildPowerBumpLayout(year, {weekSpacing});
  if(!layout.lines.length || layout.weekLabels.length<2) return;
  // How many weeks are visible in the panning window at once -- capped so a
  // long season stays zoomed in and readable, but never more than the
  // season actually has.
  const windowWeeks = Math.max(2, Math.min(6, layout.weekLabels.length-1));
  const viewW = layout.leftPad + windowWeeks*weekSpacing + layout.rightPad;
  wrap.innerHTML = renderPowerBumpSVG(layout, viewW);
  const svgEl = wrap.querySelector('svg');
  sizePowerBumpWrap(viewW, layout.height);
  const paths = wrap.querySelectorAll('.bump-line');
  const tips = wrap.querySelectorAll('.bump-tip');
  const rankNums = wrap.querySelectorAll('.bump-rank-num');
  const lens = [];
  paths.forEach((p,i)=>{
    const len = p.getTotalLength();
    lens.push(len);
    p.style.strokeDasharray = len;
    p.style.strokeDashoffset = len;
    if(tips[i]) tips[i].style.opacity = 0;
  });
  if(btn) btn.innerHTML = '&#10074;&#10074; Stop';
  // Paced per week rather than a flat total, so a full ~17-week season plays
  // out long enough to actually read the week-to-week trends instead of
  // rushing by -- a short 2-3 week start-of-season still gets a sensible
  // minimum runtime rather than finishing instantly.
  const weekCount = layout.weekLabels.length;
  const duration = Math.max(6000, weekCount*2600);
  const maxPanX = Math.max(0, layout.width - viewW);
  const chaseFrac = 0.6; // keep the play-head roughly this far across the visible window
  const start = performance.now();
  const lastWeekIdx = layout.weekLabels.length-1;
  function frame(now){
    const t = Math.min(1, (now-start)/duration); // linear: every week gets equal on-screen time
    // Which week is "current" is driven straight off elapsed time (t), not
    // off each line's drawn arc length -- arc length varies per team
    // depending on how much they moved in rank, so it wouldn't line up with
    // the actual week grid the way a direct time-to-week mapping does.
    const curWeekIdx = Math.min(lastWeekIdx, Math.floor(t*lastWeekIdx + 1e-6));
    paths.forEach((p,i)=>{
      const len = lens[i];
      const drawn = len*t;
      p.style.strokeDashoffset = len-drawn;
      const tip = tips[i];
      if(tip && drawn>0){
        tip.style.opacity = 1;
        const pt = p.getPointAtLength(drawn);
        tip.setAttribute('transform', `translate(${pt.x},${pt.y})`);
      }
      if(rankNums[i]){
        const ranks = layout.lines[i].ranksByIndex;
        const r = ranks[curWeekIdx] != null ? ranks[curWeekIdx] : ranks[ranks.length-1];
        if(r!=null) rankNums[i].textContent = r;
      }
    });
    const headX = layout.leftPad + t*layout.plotW;
    const panX = Math.max(0, Math.min(maxPanX, headX - viewW*chaseFrac));
    if(svgEl) svgEl.setAttribute('viewBox', `${panX} 0 ${viewW} ${layout.height}`);
    if(t<1){ _powerAnimFrame = requestAnimationFrame(frame); }
    else { _powerAnimFrame = null; stopPowerRankingsAnim(); renderPowerRankingsChart(year); }
  }
  _powerAnimFrame = requestAnimationFrame(frame);
}

// League-wide scoring histogram: every individual team-game score (not
// per-team averages) bucketed into 10-point bins, regular season only.
// "all" pools every year with weekly matchup data on record.
function scoringHistogramData(yearSel){
  const years = Array.isArray(yearSel) ? yearSel : (yearSel==="all" ? Object.keys(MATCHUPS).map(Number) : [Number(yearSel)]);
  const scores = [];
  years.forEach(year=>{
    (MATCHUPS[year]||[]).filter(w=>!w.playoff).forEach(week=>{
      week.g.forEach(([tA,sA,tB,sB])=>{ scores.push(sA,sB); });
    });
  });
  if(!scores.length) return {buckets:[], counts:[], n:0};
  const min = Math.floor(Math.min(...scores)/10)*10;
  const max = Math.ceil(Math.max(...scores)/10)*10;
  const buckets = [];
  for(let b=min; b<max; b+=10) buckets.push(b);
  const counts = buckets.map(b=>scores.filter(s=>s>=b && s<b+10).length);
  return {buckets, counts, n:scores.length};
}

function renderHistogramChart(yearSel){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const {buckets, counts, n} = scoringHistogramData(yearSel);
    const colors = buckets.map(b=>{
      const t = Math.max(0, Math.min(1, (b-60)/(120-60)));
      return `hsl(${Math.round(t*120)}, 65%, 50%)`;
    });
    return new Chart(canvas, {
      type:'bar',
      data:{
        labels: buckets.map(b=>`${b}-${b+9}`),
        datasets:[{label:`Team-games (n=${n})`, data:counts, backgroundColor:colors}]
      },
      options:{ maintainAspectRatio:false,
        plugins:{ legend:{display:false},
          tooltip:{callbacks:{label:c=>`${c.raw} team-games scored ${c.label}`}} },
        scales:{ x:{title:{display:true,text:'Points Scored'}}, y:{title:{display:true,text:'Team-Games'}, beginAtZero:true} }
      }
    });
  });
}

function renderScoringChart(type, year, years){
  years = years || [year];
  let rangeNote = null;
  renderStaticChart('chartAnalyticsMain', canvas=>{
    if(type==="range"){
      const rows = teamScoringRange(years);
      // With very few weeks played, a team's min/Q1/median/Q3/max are all
      // nearly (or exactly, at 1 game) the same score, so the box and
      // whiskers collapse to zero width and only the median tick was ever
      // visible -- not a rendering bug, just not enough data for a range
      // yet. Below that threshold we draw a single dot instead (so there's
      // still something to see) and explain why in the chart note.
      const weeksPlayed = years.reduce((n,y)=>n+(MATCHUPS[y]||[]).filter(w=>!w.playoff).length,0);
      if(weeksPlayed>0 && weeksPlayed<3){
        rangeNote = `Only ${weeksPlayed} week${weeksPlayed===1?'':'s'} played in ${year} so far &mdash; with that few games, each team's low/typical/high score are nearly identical, so the box and whiskers collapse to a single dot below. Pick a completed season above for the full boom/bust picture.`;
      }
      // The box, whiskers and median are all drawn by this plugin rather than
      // relying on Chart.js's native floating-bar renderer for the box (which
      // doesn't reliably draw across configs) -- the dataset below only exists
      // to give each row a y-position and establish the x scale, and is fully
      // transparent.
      const boxPlugin = {
        id:'boxplot',
        afterDatasetsDraw(chart){
          const {ctx, scales:{x}} = chart;
          const meta = chart.getDatasetMeta(0);
          ctx.save();
          rows.forEach((r,i)=>{
            const bar = meta.data[i];
            if(!bar) return;
            const cy = bar.y;
            const halfH = Math.min(14, (bar.height||28)/2);
            const xMin = x.getPixelForValue(r.min);
            const xQ1 = x.getPixelForValue(r.q1);
            const xMed = x.getPixelForValue(r.median);
            const xQ3 = x.getPixelForValue(r.q3);
            const xMax = x.getPixelForValue(r.max);
            if(xMax - xMin < 3){
              // Degenerate case: too few games for any spread. A zero-width
              // box/whiskers would be invisible, so draw a dot marking the
              // one score on record instead of leaving it blank.
              ctx.fillStyle = '#DBA514';
              ctx.strokeStyle = '#B23B3B'; ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(xMed, cy, Math.min(7, halfH*0.6), 0, Math.PI*2);
              ctx.fill();
              ctx.stroke();
              return;
            }
            ctx.strokeStyle = '#8A6E4B'; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(xMin, cy); ctx.lineTo(xQ1, cy);
            ctx.moveTo(xQ3, cy); ctx.lineTo(xMax, cy);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(xMin, cy-halfH*0.6); ctx.lineTo(xMin, cy+halfH*0.6);
            ctx.moveTo(xMax, cy-halfH*0.6); ctx.lineTo(xMax, cy+halfH*0.6);
            ctx.stroke();
            ctx.fillStyle = 'rgba(219,165,20,0.30)';
            ctx.strokeStyle = '#DBA514'; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.rect(xQ1, cy-halfH, Math.max(1,xQ3-xQ1), halfH*2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#B23B3B'; ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(xMed, cy-halfH); ctx.lineTo(xMed, cy+halfH);
            ctx.stroke();
          });
          ctx.restore();
        }
      };
      return new Chart(canvas, {
        type:'bar',
        data:{
          labels: rows.map(r=>currentTeamName(r.ownerId)),
          datasets:[{label:'IQR', data: rows.map(r=>r.max), backgroundColor:'transparent', borderWidth:0, barPercentage:0.6, categoryPercentage:0.8}]
        },
        options:{ indexAxis:'y', maintainAspectRatio:false,
          plugins:{ legend:{display:false},
            tooltip:{callbacks:{label:c=>{
              const r = rows[c.dataIndex];
              return `Min ${r.min.toFixed(2)} \u00b7 Q1 ${r.q1.toFixed(2)} \u00b7 Median ${r.median.toFixed(2)} \u00b7 Q3 ${r.q3.toFixed(2)} \u00b7 Max ${r.max.toFixed(2)}`;
            }}},
            datalabels:{ display:false }
          },
          scales:{ x:{title:{display:true,text:'Weekly score'}, min:50, max:225} }
        },
        plugins:[boxPlugin]
      });
    }
    const rows = buildLuckBars(years);
    // Standardized so the scale doesn't jump around as the season selector
    // changes -- a single season is naturally a smaller swing than a
    // career total, so it gets a tighter base scale (+/-5) than a
    // multi-season range (+/-10). Either one steps out to double its base
    // if a team's value pushes past it, rather than clipping the bar.
    const maxAbs = rows.length ? Math.max(...rows.map(r=>Math.abs(r.val))) : 0;
    const baseBound = years.length>1 ? 10 : 5;
    const axisBound = maxAbs > baseBound ? baseBound+5 : baseBound;
    return new Chart(canvas, {
      type:'bar',
      data:{ labels: rows.map(r=>r.label), datasets:[{label:'Luck', data:rows.map(r=>r.val), backgroundColor: rows.map(r=>r.val>=0?'#3D7A4E':'#B23B3B')}] },
      options:{ indexAxis:'y', maintainAspectRatio:false, plugins:{legend:{display:false},
          datalabels:{ display:true, anchor:'end', align:v=>v.dataset.data[v.dataIndex]>=0?'right':'left', formatter:v=>v>0?'+'+v:v, font:{size:10,weight:'700'}, color:(getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A') } },
        scales:{x:{title:{display:true,text:'Actual wins minus expected wins'}, min:-axisBound, max:axisBound, ticks:{stepSize:axisBound<=5?1:(axisBound<=10?2:5)}}} }
    });
  });
  const noteEl = document.getElementById('analyticsChartNote');
  if(noteEl){
    if(type==="range"){
      noteEl.innerHTML = rangeNote
        ? rangeNote
        : "Box-and-whisker plot of each team's weekly scores that regular season. The gold box spans the 25th-75th percentile (the typical week); the red line is the median; the whiskers reach out to the lowest and highest score.";
    } else {
      const yearPhrase = years.length>1 ? `${years[0]}–${years[years.length-1]} combined` : `the ${years[0]} season`;
      noteEl.textContent = `How many more (or fewer) games each team won than its weekly scoring pace suggested it should have, ${yearPhrase}. A week counts as an "expected win" if the team scored at or above that week's league average, regardless of who they played.`;
    }
  }
}

// Primetime PPG Differential chart: one horizontal bar per team, each
// team's primetime-weeks average PF minus its every-other-tracked-week
// average PF (see computePrimetimeSplits). Counting games wouldn't say
// anything useful here since teams land in primetime a different number of
// times, so the only fair comparison is the average, not a total or a
// count. Teams with no tracked weeks on one side or the other (nothing to
// compare against) are left off the chart.
// Takes the full selected year range (not just the latest year in it) so this
// matches the Primetime Scoring table option on the same page -- both are
// built from computePrimetimeSplitsRange, so a multi-year range always agrees
// between the chart and the table instead of the chart silently dropping back
// to a single year.
function renderPrimetimeChart(years){
  renderStaticChart('chartAnalyticsMain', canvas=>{
    const rows = computePrimetimeSplitsRange(years)
      .filter(r=>r.diff!=null)
      .map(r=>({label:currentTeamName(r.owner), val:r.diff}))
      .sort((a,b)=>b.val-a.val);
    const maxAbs = rows.length ? Math.max(...rows.map(r=>Math.abs(r.val))) : 0;
    const axisBound = Math.max(10, Math.ceil((maxAbs+5)/5)*5);
    return new Chart(canvas, {
      type:'bar',
      data:{ labels: rows.map(r=>r.label), datasets:[{label:'PPG Differential', data: rows.map(r=>r.val), backgroundColor: rows.map(r=>r.val>=0?'#3D7A4E':'#B23B3B')}] },
      options:{ indexAxis:'y', maintainAspectRatio:false,
        plugins:{ legend:{display:false},
          tooltip:{callbacks:{label:c=>`${c.raw>=0?'+':''}${c.raw.toFixed(2)} PPG in primetime vs. other weeks`}},
          datalabels:{ display:true, anchor:'end', align:v=>v.dataset.data[v.dataIndex]>=0?'right':'left', formatter:v=>(v>=0?'+':'')+v.toFixed(1), font:{size:10,weight:'700'}, color:(getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#221F1A') }
        },
        scales:{ x:{title:{display:true,text:'Primetime PPG minus non-primetime PPG'}, min:-axisBound, max:axisBound} }
      }
    });
  });
  const noteEl = document.getElementById('analyticsChartNote');
  if(noteEl){
    const trackedWeeks = [...new Set(years.flatMap(y=>Object.keys(PRIMETIME_SCHEDULE[y]||{}).map(Number)))].sort((a,b)=>a-b);
    const hasPlayoffBracket = years.some(y=>PLAYOFF_QUALIFIERS[y]);
    const yearLabel = years.length>1 ? `${years[0]}–${years[years.length-1]}` : `${years[0]}`;
    noteEl.textContent = (trackedWeeks.length || hasPlayoffBracket)
      ? `Each team's average real points scored in a tracked Thursday/Sunday/Monday Night week (plus any playoff game still on the championship path) minus its average in every other week (${yearLabel}). Positive = scores more in primetime; a team with no primetime games or no other games tracked isn't shown.`
      : `No primetime time-slot data tracked yet for ${yearLabel}.`;
  }
}

