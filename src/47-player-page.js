// ===================== Player pages (opened from the Hall of Fame page) =====================
// One page per player: career line, Hall status, a trophy case of the player awards and All-League teams he has won,
// a season table, a week-by-week points chart for each season, and his best games.
Object.assign(TROPHY_RULES, {title:'Started in the lineup of the team that won the league title.', mvp:'Fantasy MVP: the Player of the Year, by WAR and points.', roty:'Rookie of the Year: the top scorer with no earlier NFL game on file.', pmvp:"Playoff MVP: the top scorer in the champion's lineup during the playoffs.", scoring:'Scoring Champion: most regular-season points, kickers and defenses excluded.', breakout:'Breakout Player: the biggest jump in points per game over the season before.', comeback:'Comeback Player: back among the top at his position after a down year.', waiver:'Best Waiver Find: the claim that produced the most started points.', heist:'Draft Heist: a late pick who beat his ADP by 10 or more spots and finished in the top tier.', kicker:'Kicker of the Year: the top-scoring kicker.', dst:'Defense of the Year: the top-scoring team defense.', opoyQB:'Offensive Player of the Year at quarterback.', opoyRB:'Offensive Player of the Year at running back.', opoyWR:'Offensive Player of the Year at wide receiver.', opoyTE:'Offensive Player of the Year at tight end.', all1:'Named to the All-League First Team.', all2:'Named to the All-League Second Team.', all3:'Named to the All-League Third Team.'});
function plHonors(name,pos){
  const out = [], live = currentSeasonInProgressYear(), lbl = {kicker:'Kicker of the Year',dst:'Defense of the Year',opoyQB:'OPOY QB',opoyRB:'OPOY RB',opoyWR:'OPOY WR',opoyTE:'OPOY TE',roty:'Rookie of the Year',mvp:'Fantasy MVP',pmvp:'Playoff MVP',scoring:'Scoring Champion',breakout:'Breakout Player',comeback:'Comeback Player',waiver:'Best Waiver Find',heist:'Draft Heist'};
  paYears().forEach(y=>{
    (paAwardsFor(y)||[]).forEach(a=>{ if(!a.p||a.wait||a.p.name!==name||(a.p.pos&&pos&&a.p.pos!==pos)) return; const st = PA_STYLE[a.key]||['star','#C79A3C']; out.push({year:y, detail:a.detail+(y===live?' (so far)':''), type:{key:a.key,label:lbl[a.key]||a.key,color:st[1],shape:st[0]}}); });
    paAllLeague(y).forEach((tm,t)=>{ if(Object.values(tm).flat().some(p=>p&&p.name===name&&p.pos===pos)){ const st = PA_STYLE['all'+(t+1)]; out.push({year:y, detail:y===live?'so far':'', type:{key:'all'+(t+1),label:['All-League 1st','All-League 2nd','All-League 3rd'][t],color:st[1],shape:st[0]}}); } });
  });
  // league championships: started in a playoff game for the team that won the title
  paYears().forEach(y=>{
    const po = (MATCHUPS[y]||[]).filter(w=>w.playoff && !w.live); let champ = null;
    po.forEach(w=>(w.g||[]).forEach(g=>{ if(g[4]) champ = g[1]>g[3] ? g[0] : g[2]; })); if(!champ) return;
    let n = 0, pts = 0;
    po.forEach(w=>{ const rows = (PLAYER_SCORES[y]||{})[w.w] && PLAYER_SCORES[y][w.w][champ]; if(!rows || !(w.g||[]).some(g=>g[0]===champ||g[2]===champ)) return;
      rows.forEach(r=>{ if(r.name===name && r.pos===pos && !r.bench && r.slotId!==21 && r.pts!=null){ n++; pts += r.pts; } }); });
    if(n){ const o = ownerForTeam(y,champ); out.push({year:y, detail:`${o?currentTeamName(o):champ}, ${pts.toFixed(1)} points in ${n} playoff game${n===1?'':'s'}`, type:{key:'title',label:'League Champion',color:'#C79A3C',shape:'chalice'}}); }
  });
  return out.sort((a,b)=>b.year-a.year||a.type.key.localeCompare(b.type.key));
}
function plSeasons(name,pos){
  const rows = [];
  paYears().slice().reverse().forEach(y=>{
    const reg = paRegWeeks(y), wks = PLAYER_SCORES[y]||{}, weeks = [], teams = {};
    Object.keys(wks).map(Number).sort((a,b)=>a-b).forEach(w=>{ if(!reg.has(String(w))) return;
      Object.keys(wks[w]).forEach(team=>wks[w][team].forEach(r=>{ if(r.name!==name||r.pos!==pos||r.pts==null) return;
        const o = ownerForTeam(y,team), started = !r.bench && r.slotId!==21; weeks.push({w, pts:r.pts, started, owner:o}); if(started&&o) teams[o] = (teams[o]||0)+r.pts; })); });
    if(!weeks.length) return;
    const P = paPlayers(y).by[name+'|'+pos] || {};
    const owners = Object.keys(teams).filter(o=>o!=='rm2').sort((a,b)=>teams[b]-teams[a]);
    rows.push({y, weeks, owners, teams, pts:weeks.reduce((a,x)=>a+x.pts,0), g:weeks.length, st:weeks.filter(x=>x.started).reduce((a,x)=>a+x.pts,0), rank:P.rank, best:weeks.reduce((m,x)=>x.pts>m.pts?x:m, weeks[0])});
  });
  return rows;
}
function plBars(row, max){
  const n = Math.max(...row.weeks.map(x=>x.w), 14), W = n*22+30, H = 84, by = {}; row.weeks.forEach(x=>{ by[x.w] = x; });
  let bars = '';
  for(let w=1; w<=n; w++){ const x = by[w], bx = 24+(w-1)*22;
    if(x){ const h = Math.max(1, Math.round(x.pts/max*50)), fill = x.started ? '#2E7D32' : '#B8B1A0';
      bars += `<rect x="${bx}" y="${66-h}" width="16" height="${h}" fill="${fill}"><title>Week ${w}: ${x.pts.toFixed(1)} (${x.started?'started':'bench'}${x.owner?', '+currentTeamName(x.owner):''})</title></rect><text x="${bx+8}" y="${62-h}" text-anchor="middle" font-size="8" fill="#6B6B6B">${Math.round(x.pts)}</text>`; }
    else bars += `<line x1="${bx+3}" x2="${bx+13}" y1="66" y2="66" stroke="#D5CFC0" stroke-width="2"/>`;
    bars += `<text x="${bx+8}" y="78" text-anchor="middle" font-size="9" fill="#6B6B6B">${w}</text>`; }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" style="max-width:100%;height:auto"><line x1="22" x2="${W-4}" y1="66" y2="66" stroke="#CFC8B4"/>${bars}</svg>`;
}
// ---- NFL season lines from Pro Football Reference (pfr_stats.js): full-season NFL production, not just weeks on a league roster ----
function pfrRows(name,pos){ if(typeof PFR_STATS==='undefined') return []; const k = name+'|'+pos;
  // Pro Football Reference lines for the league's seasons, with earlier NFL seasons from the nflverse file (nfl_seasons.js) filling the years PFR does not cover
  const o = Object.assign({}, (typeof NFL_SEASONS!=='undefined' && NFL_SEASONS[k]) || {}, PFR_STATS[k] || {}); if(!Object.keys(o).length) return [];
  return Object.keys(o).map(Number).sort((a,b)=>a-b).map(y=>{ const r = {y, early:!(PFR_STATS[k] && PFR_STATS[k][y])}; PFR_COLS.forEach((c,i)=>{ r[c] = o[y][i]; }); return r; }); }
function pfrLatest(name,pos){ const r = pfrRows(name,pos); return r.length ? r[r.length-1] : null; }
function pfrLine(r,pos){
  const f = n=>Math.round(n).toLocaleString();
  if(pos==='QB'){ const bits = [`${f(r.cmp)}/${f(r.patt)}, ${f(r.pyds)} yds, ${r.ptd} TD, ${r.int} INT`]; if(r.ratt>=15) bits.push(`${f(r.ratt)} rush, ${f(r.ryds)} yds, ${r.rtd} TD`); return bits.join(' &middot; '); }
  const bits = [];
  if(pos==='RB' || r.ratt>=10) bits.push(`${f(r.ratt)} rush, ${f(r.ryds)} yds, ${r.rtd} TD`);
  bits.push(`${f(r.rec)}/${f(r.tgt)} rec, ${f(r.recyds)} yds, ${r.rectd} TD`);
  return bits.join(' &middot; ');
}
function pfrSeasonsHtml(name,pos,seasons){
  const rows = pfrRows(name,pos); if(!rows.length) return '';
  const mine = {}; seasons.forEach(r=>{ mine[r.y] = r; });
  const body = rows.slice().reverse().map(r=>{ const m = mine[r.y];
    return `<tr><td>${r.y}${r.early?'<sup title="nflverse season">&dagger;</sup>':''}</td><td>${r.tm}</td><td class="num-cell">${r.age}</td><td class="num-cell">${r.g}${r.gs?' <span class="note">('+r.gs+' st)</span>':''}</td><td>${pfrLine(r,pos)}</td><td class="num-cell">${r.ppr.toFixed(1)}</td><td class="num-cell">${r.posrank?pos+r.posrank:'&mdash;'}</td><td class="num-cell">${r.ovrank||'&mdash;'}</td><td class="num-cell">${m?m.pts.toFixed(1):'<span class="note">never rostered</span>'}</td></tr>`; }).join('');
  return `<div class="section-title minor" style="margin-top:22px">NFL seasons</div><p class="note" style="margin:0 0 8px">Full regular-season NFL production. Seasons from 2022 on come from Pro Football Reference, scored with the league's PPR settings; earlier seasons (marked with a dagger) come from nflverse and use standard PPR scoring, so their point totals can differ slightly from the league's rules and games started are not shown. PFR counts the whole NFL season (through week 18); the league's regular season ends at week 14 or 15, so the last column, his points on Wofford rosters in those weeks, runs lower.</p><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th>Team</th><th class="num-cell">Age</th><th class="num-cell">Games</th><th>Stat line</th><th class="num-cell">PPR pts</th><th class="num-cell">Pos rank</th><th class="num-cell">Overall</th><th class="num-cell">League reg. season</th></tr></thead><tbody>${body}</tbody></table></div>`;
}
function playerPageHtml(pl){
  const {name,pos} = pl, seasons = plSeasons(name,pos), honors = plHonors(name,pos), live = currentSeasonInProgressYear();
  const back = `<button type="button" class="filter-chip chip-sm" onclick="hofPlayerClose()" style="margin-bottom:12px">&larr; Back</button>`;
  if(!seasons.length) return `${back}<p class="note">No lineup data on file for ${name}.</p>`;
  let hof = null; try{ hof = computeHallOfFame().list.find(p=>p.name===name&&p.pos===pos); }catch(e){}
  const cfg = HOF_CFG, tot = seasons.reduce((a,r)=>({pts:a.pts+r.pts,g:a.g+r.g,st:a.st+r.st}),{pts:0,g:0,st:0}), bestG = seasons.map(r=>({...r.best,y:r.y})).sort((a,b)=>b.pts-a.pts)[0];
  const status = pos==='D/ST' ? 'Team defenses are not eligible for the Hall of Fame.' : !hof ? '' : hof.classYear ? `Inducted, class of ${hof.classYear}.` : `Hall score ${hof.score.toFixed(0)} (${cfg.minScore} needed), ${hof.starterSeasons} of ${cfg.minSeasons} starter seasons. ${hof.eligibleYear>computeHallOfFame().lastYear?`Eligible ${hof.eligibleYear}${hof.active?' if he stays active until then':''}.`:'Eligible now.'}`;
  const stat = (v,l)=>`<div class="pl-stat"><div class="pl-v">${v}</div><div class="pl-l">${l}</div></div>`;
  const head = `<div class="card pl-head"><div><div class="pl-name">${name} <span class="aw-pos" style="font-size:13px">${pos}</span></div><div class="note">${(()=>{ const L = pfrLatest(name,pos); return L ? L.tm+' &middot; age '+L.age+' in '+L.y+' &middot; ' : ''; })()}${seasons[0].y===seasons[seasons.length-1].y?seasons[0].y:seasons[0].y+'&ndash;'+seasons[seasons.length-1].y} &middot; ${[...new Set(seasons.flatMap(r=>r.owners))].map(currentTeamName).join(', ')||'never started'}</div><div class="note" style="margin-top:6px;max-width:520px">${status}</div></div>
    <div class="pl-stats">${stat(tot.pts.toFixed(0),'Points rostered')}${stat(tot.st.toFixed(0),'Started points')}${stat(tot.g,'Games')}${stat(bestG.pts.toFixed(1),'Best week')}${stat(honors.length,'Honors')}</div></div>`;
  const cab = `<div class="section-title minor" style="margin-top:22px">Trophy Case</div>${honors.length?`<div class="trophy-cabinet"><div class="trophy-nameplate">${name} &middot; Trophy Case</div><div class="trophy-shelf"><div class="trophy-row">${trophyItemsHtml(honors,'pl')}</div><div class="trophy-shelf-floor"></div></div></div>`:'<p class="note">No player awards or All-League selections yet.</p>'}`;
  const hist = HOF_WAR_SEASONS(hof);
  const table = `<div class="section-title minor" style="margin-top:22px">Seasons</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th>Started for</th><th class="num-cell">Games</th><th class="num-cell">Points</th><th class="num-cell">Per game</th><th class="num-cell">${pos} rank</th><th class="num-cell">WAR</th><th class="num-cell">Best week</th></tr></thead><tbody>${seasons.slice().reverse().map(r=>`<tr><td>${r.y}${r.y===live?'*':''}</td><td>${r.owners.length?r.owners.map(o=>`${currentTeamName(o)} <span class="note">${r.teams[o].toFixed(0)}</span>`).join(', '):'<span class="note">bench only</span>'}</td><td class="num-cell">${r.g}</td><td class="num-cell">${r.pts.toFixed(1)}</td><td class="num-cell">${(r.pts/r.g).toFixed(1)}</td><td class="num-cell">${r.rank||'&mdash;'}</td><td class="num-cell">${hist[r.y]!=null?hist[r.y].toFixed(1):'&mdash;'}</td><td class="num-cell">${r.best.pts.toFixed(1)} <span class="note">wk ${r.best.w}</span></td></tr>`).join('')}</tbody></table></div>`;
  const max = Math.max(...seasons.flatMap(r=>r.weeks.map(x=>x.pts)), 1);
  const charts = `<div class="section-title minor" style="margin-top:22px">Week by week</div><p class="note" style="margin:0 0 8px">Green bars are weeks he started for a league owner, gray bars are weeks on a bench. A dash is a week on no roster. Hover a bar for the owner.</p>${seasons.slice().reverse().map(r=>`<div class="plp-chart"><div class="plp-chart-h"><b>${r.y}${r.y===live?'*':''}</b> <span class="note">${r.pts.toFixed(0)} points in ${r.g} games</span></div>${plBars(r,max)}</div>`).join('')}`;
  const games = seasons.flatMap(r=>r.weeks.map(x=>({...x,y:r.y}))).sort((a,b)=>b.pts-a.pts).slice(0,6);
  const bestHtml = `<div class="section-title minor" style="margin-top:22px">Best games</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Game</th><th class="num-cell">Points</th><th>Owner</th><th>Lineup spot</th></tr></thead><tbody>${games.map(g=>`<tr><td>${g.y} week ${g.w}</td><td class="num-cell">${g.pts.toFixed(1)}</td><td>${g.owner?currentTeamName(g.owner):''}</td><td>${g.started?'Started':'Bench'}</td></tr>`).join('')}</tbody></table></div>`;
  return `${back}${head}${cab}${table}${pfrSeasonsHtml(name,pos,seasons)}${(typeof similarSeasonsHtml==='function'?similarSeasonsHtml(name,pos):'')}${charts}${bestHtml}`;
}
function HOF_WAR_SEASONS(hof){ const o = {}; if(hof) Object.keys(hof.seasons).forEach(y=>{ o[y] = hof.seasons[y].war; }); return o; }
