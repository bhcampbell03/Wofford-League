/* ===== ESPN league data (tools/espn_league.mjs -> espn_league.js) and saved weekly odds (odds_history.js) ===== */
const LGX = (typeof ESPN_LEAGUE!=="undefined" && ESPN_LEAGUE) ? ESPN_LEAGUE : {};
const ODX = (typeof ODDS_HISTORY!=="undefined" && ODDS_HISTORY) ? ODDS_HISTORY : {};
function lgxEsc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function lgxOwner(year,id){
  const b = LGX[year]; const t = b && b.teams && b.teams[id]; if(!t) return null;
  let o = ownerForTeam(year,t.name);
  if(!o && typeof TEAM_IDS!=="undefined" && TEAM_IDS[year] && TEAM_IDS[year][id]) o = ownerForTeam(year,TEAM_IDS[year][id]);
  return o || null;
}
function lgxLabel(year,id){ const o = lgxOwner(year,id); const t = (LGX[year]&&LGX[year].teams&&LGX[year].teams[id])||{}; return lgxEsc(o ? currentTeamName(o) : (t.name||('Team '+id))); }
function lgxSec(id,title,sub,icon){ return `<div id="${id}" class="section-title" style="margin-top:24px;">${icon?iconSvg(icon):''}${title} <span class="sub">${sub||''}</span></div>`; }

// Starters who are hurt or on bye in the week now being played, from the roster snapshot saved on each refresh.
function injuryByeHtml(year){
  const b = LGX[year]; if(!b || !b.rosters) return '';
  const wks = Object.keys(b.rosters).map(Number).sort((x,y)=>y-x); if(!wks.length) return '';
  const w = wks[0], snap = b.rosters[w], byes = b.byes||{};
  if((MATCHUPS[year]||[]).some(x=>x.w===w)) return '';                       // that week is already final: the snapshot is out of date
  const SEV = {OUT:3,INJURY_RESERVE:3,SUSPENSION:3,DOUBTFUL:2,QUESTIONABLE:1};
  const LAB = {OUT:'OUT',INJURY_RESERVE:'IR',SUSPENSION:'SUSP',DOUBTFUL:'DOUBTFUL',QUESTIONABLE:'QUESTIONABLE'};
  const rows = Object.keys(snap).map(id=>{
    const starters = snap[id].filter(p=>!p.bench);
    const now = [], nextBye = [];
    let score = 0;
    starters.forEach(p=>{
      if(byes[p.pro]===w){ now.push(`${lgxEsc(p.n)} <span class="note">${p.pos} &middot; BYE</span>`); score += 3; }
      else if(p.inj && SEV[p.inj]){ now.push(`${lgxEsc(p.n)} <span class="note">${p.pos} &middot; ${LAB[p.inj]||p.inj}</span>`); score += SEV[p.inj]; }
      if(byes[p.pro]===w+1) nextBye.push(`${lgxEsc(p.n)} <span class="note">${p.pos}</span>`);
    });
    return {id,now,nextBye,score};
  }).sort((a,b)=>b.score-a.score);
  const issues = rows.filter(r=>r.now.length), clean = rows.filter(r=>!r.now.length);
  const nb = rows.filter(r=>r.nextBye.length);
  const body = issues.length ? `<div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th>Starters at risk this week</th></tr></thead><tbody>${issues.map(r=>`<tr><td>${lgxLabel(year,r.id)}</td><td>${r.now.join('<br>')}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note" style="margin:0">No starter is hurt or on bye this week.</p>`;
  const extra = [
    clean.length && issues.length ? `<p class="note" style="margin:8px 0 0">Clean lineups: ${clean.map(r=>lgxLabel(year,r.id)).join(', ')}.</p>` : '',
    nb.length ? `<p class="note" style="margin:6px 0 0">Starters on bye in week ${w+1}: ${nb.map(r=>`${lgxLabel(year,r.id)} (${r.nextBye.join(', ')})`).join('; ')}.</p>` : ''
  ].join('');
  return lgxSec('jump-cs-injuries','Injury &amp; Bye Report',`week ${w} &middot; as of ${exDate(b.asOf)}`,'target') + `<div class="card" style="padding:12px 16px">${body}${extra}<p class="note" style="margin:8px 0 0">Injury status is ESPN's at the time of the last refresh. Check it again before kickoff.</p></div>`;
}

// ESPN's projection for each lineup next to what it scored, every week on file.
function projAccuracyData(year){
  const out = {};                                                           // owner -> [{w, proj, act}]
  const wk = MATCHUPS[year]||[]; if(!wk.length) return out;
  const b = LGX[year]||{}, pp = b.proj||{};
  wk.forEach(week=>{
    const pre = (typeof ESPN_PROJECTIONS!=="undefined" && ESPN_PROJECTIONS[year] && ESPN_PROJECTIONS[year][week.w] && ESPN_PROJECTIONS[year][week.w].teams) || null;
    const fromPull = {}; Object.keys(pp[week.w]||{}).forEach(id=>{ const o = lgxOwner(year,id); if(o) fromPull[o] = pp[week.w][id].proj; });
    week.g.forEach(g=>{
      [[g[0],g[1]],[g[2],g[3]]].forEach(([name,score])=>{
        const o = ownerForTeam(year,name); if(!o || o==='rm2' || typeof score!=="number") return;
        let proj = pre && pre[name]!=null ? pre[name] : fromPull[o];
        if(proj==null) return;
        (out[o] = out[o]||[]).push({w:week.w, proj, act:score});
      });
    });
  });
  return out;
}
function projAccuracyHtml(year){
  const d = projAccuracyData(year); const owners = Object.keys(d);
  const all = owners.flatMap(o=>d[o].map(r=>({...r,o})));
  if(all.length < 12) return '';
  const f1 = n=>n.toFixed(1), sgn = n=>(n>=0?'+':'')+n.toFixed(1);
  const rows = owners.map(o=>{ const a = d[o]; const n = a.length; const diff = a.reduce((s,r)=>s+r.act-r.proj,0)/n; return {o,n,proj:a.reduce((s,r)=>s+r.proj,0)/n,act:a.reduce((s,r)=>s+r.act,0)/n,diff,mae:a.reduce((s,r)=>s+Math.abs(r.act-r.proj),0)/n,beat:a.filter(r=>r.act>r.proj).length}; }).sort((x,y)=>y.diff-x.diff);
  const lgDiff = all.reduce((s,r)=>s+r.act-r.proj,0)/all.length, lgMae = all.reduce((s,r)=>s+Math.abs(r.act-r.proj),0)/all.length;
  const best = all.slice().sort((x,y)=>(y.act-y.proj)-(x.act-x.proj))[0], worst = all.slice().sort((x,y)=>(x.act-x.proj)-(y.act-y.proj))[0];
  const wkCount = new Set(all.map(r=>r.w)).size;
  return lgxSec('jump-cs-proj','Projection Accuracy',`${wkCount} week${wkCount===1?'':'s'} with ESPN projections on file`,'target') +
    `<div class="card" style="padding:12px 16px"><p style="margin:0 0 8px;font-size:13px;line-height:1.5">Across ${all.length} team-games, lineups scored <b>${sgn(lgDiff)}</b> points a game against ESPN's projection, with a typical miss of <b>${f1(lgMae)}</b>. Biggest beat: <b>${currentTeamName(best.o)}</b>, week ${best.w}, ${f1(best.act)} against ${f1(best.proj)} (${sgn(best.act-best.proj)}). Biggest miss: <b>${currentTeamName(worst.o)}</b>, week ${worst.w}, ${f1(worst.act)} against ${f1(worst.proj)} (${sgn(worst.act-worst.proj)}).</p>
    <div class="table-wrap"><table class="sortable table-compact"><thead><tr><th>Team</th><th class="num-cell">Games</th><th class="num-cell">Avg projected</th><th class="num-cell">Avg scored</th><th class="num-cell" data-tip="Average points scored minus ESPN's projection. Positive means the team beats its projection.">Vs. projection</th><th class="num-cell">Beat it</th><th class="num-cell" data-tip="Average size of the miss in either direction.">Typical miss</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${currentTeamName(r.o)}</td><td class="num-cell">${r.n}</td><td class="num-cell">${f1(r.proj)}</td><td class="num-cell">${f1(r.act)}</td><td class="num-cell ${r.diff>=0?'luck-pos':'luck-neg'}">${sgn(r.diff)}</td><td class="num-cell">${r.beat}/${r.n}</td><td class="num-cell">${f1(r.mae)}</td></tr>`).join('')}
    </tbody></table></div><p class="note" style="margin:8px 0 0">Projection is ESPN's pre-game team total when it was saved that week, otherwise the sum of ESPN's starting-lineup projections from the refresh. Scores are the official matchup totals.</p></div>`;
}

const _nnm = n=>String(n||'').toLowerCase().replace(/\s*\(.*?\)\s*/g,'').replace(/[^a-z]/g,'');
// How each owner got each player this season: draft, waiver/free agent, trade. Built from the site's own DRAFTS, WAIVER_MOVES and TRADES.
function acquisitionEvents(year){
  const ev = {};
  const add = (o,name,w,src)=>{ if(!o) return; const k=_nnm(name); if(!k) return; ((ev[o]=ev[o]||{})[k]=ev[o][k]||[]).push({w,src}); };
  const d = DRAFTS[year]; if(d && d.picks) d.picks.forEach(pk=>add(pk.teamOwner,pk.player,0,'draft'));
  (typeof WAIVER_MOVES!=="undefined"?WAIVER_MOVES:[]).filter(m=>m.year===year).forEach(m=>(m.add||[]).forEach(n=>add(m.owner,n,m.week||1,'add')));
  TRADES.filter(t=>t.year===year).forEach(t=>{ let w=null; try{ w = tradeStartWeek(t); }catch(e){} if(w==null) return;
    (t.sentA||[]).forEach(n=>add(t.teamB,n,w,'trade')); (t.sentB||[]).forEach(n=>add(t.teamA,n,w,'trade')); });
  Object.keys(ev).forEach(o=>Object.keys(ev[o]).forEach(k=>ev[o][k].sort((x,y)=>x.w-y.w)));
  return ev;
}
function pointsBySourceData(year){
  const weeks = PLAYER_SCORES[year]; if(!weeks) return null;
  const ev = acquisitionEvents(year); const out = {}; let wk = 0;
  Object.keys(weeks).map(Number).sort((a,b)=>a-b).forEach(w=>{
    wk++;
    Object.keys(weeks[w]).forEach(team=>{
      const o = ownerForTeam(year,team); if(!o || o==='rm2') return;
      const r = out[o] = out[o]||{draft:0,add:0,trade:0,other:0};
      weeks[w][team].forEach(p=>{ if(p.bench||p.pts==null) return;
        const list = (ev[o]||{})[_nnm(p.name)]||[]; let src='other';
        for(const e of list){ if(e.w<=w) src=e.src; else break; }
        r[src==='add'?'add':src]+=p.pts; });
    });
  });
  return {owners:out, weeks:wk};
}
function pointsBySourceHtml(year){
  const d = pointsBySourceData(year); if(!d) return '';
  const rows = Object.keys(d.owners).map(o=>{ const r=d.owners[o]; return {o,...r,tot:r.draft+r.add+r.trade+r.other}; }).filter(r=>r.tot>0).sort((x,y)=>(y.add/y.tot)-(x.add/x.tot));
  if(rows.length<6) return '';
  const pc = (n,t)=>t?Math.round(100*n/t)+'%':'&mdash;';
  const tot = rows.reduce((a,r)=>({draft:a.draft+r.draft,add:a.add+r.add,trade:a.trade+r.trade,other:a.other+r.other,tot:a.tot+r.tot}),{draft:0,add:0,trade:0,other:0,tot:0});
  return lgxSec('jump-cs-source','Points by Source',`${d.weeks} week${d.weeks===1?'':'s'} of started players`,'target') +
    `<div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="sortable table-compact"><thead><tr><th>Team</th><th class="num-cell">Draft pts</th><th class="num-cell">Waiver / FA pts</th><th class="num-cell">Trade pts</th><th class="num-cell">Draft %</th><th class="num-cell">Waiver / FA %</th><th class="num-cell">Trade %</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${currentTeamName(r.o)}</td><td class="num-cell">${Math.round(r.draft)}</td><td class="num-cell">${Math.round(r.add)}</td><td class="num-cell">${Math.round(r.trade)}</td><td class="num-cell">${pc(r.draft,r.tot)}</td><td class="num-cell">${pc(r.add,r.tot)}</td><td class="num-cell">${pc(r.trade,r.tot)}</td></tr>`).join('')}
    </tbody><tfoot><tr><td><b>League</b></td><td class="num-cell">${Math.round(tot.draft)}</td><td class="num-cell">${Math.round(tot.add)}</td><td class="num-cell">${Math.round(tot.trade)}</td><td class="num-cell">${pc(tot.draft,tot.tot)}</td><td class="num-cell">${pc(tot.add,tot.tot)}</td><td class="num-cell">${pc(tot.trade,tot.tot)}</td></tr></tfoot></table></div>
    <p class="note" style="margin:8px 0 0">Points from players in a starting slot, grouped by how the owner last got each one: the draft, a waiver or free-agent add, or a trade. Players the site has no acquisition record for (${pc(tot.other,tot.tot)} of points) are left out of the three columns.</p></div>`;
}

// Roster construction: where each team's starting points come from by position, against the league.
function rosterConstructionData(year){
  const weeks = PLAYER_SCORES[year]; if(!weeks) return null;
  const by = {}; const posSet = new Set();
  Object.keys(weeks).forEach(w=>Object.keys(weeks[w]).forEach(team=>{
    const o = ownerForTeam(year,team); if(!o||o==='rm2') return;
    const r = by[o] = by[o]||{tot:0,pos:{}};
    weeks[w][team].forEach(p=>{ if(p.bench||p.pts==null) return; r.tot+=p.pts; r.pos[p.pos]=(r.pos[p.pos]||0)+p.pts; posSet.add(p.pos); });
  }));
  const order = ['QB','RB','WR','TE','K','D/ST','DST'];
  const poss = [...posSet].sort((a,b)=>{ const x=order.indexOf(a), y=order.indexOf(b); return (x<0?99:x)-(y<0?99:y); });
  return {by,poss};
}
function rosterConstructionHtml(year){
  const d = rosterConstructionData(year); if(!d) return '';
  const owners = Object.keys(d.by).filter(o=>d.by[o].tot>0); if(owners.length<6) return '';
  const lgTot = owners.reduce((s,o)=>s+d.by[o].tot,0);
  const lg = {}; d.poss.forEach(p=>{ lg[p] = owners.reduce((s,o)=>s+(d.by[o].pos[p]||0),0)/lgTot; });
  const share = (o,p)=>(d.by[o].pos[p]||0)/d.by[o].tot;
  const corr = p=>{ const xs=owners.map(o=>share(o,p)), ys=owners.map(o=>d.by[o].tot); const mx=xs.reduce((a,b)=>a+b,0)/xs.length, my=ys.reduce((a,b)=>a+b,0)/ys.length;
    let sxy=0,sxx=0,syy=0; xs.forEach((x,i)=>{ sxy+=(x-mx)*(ys[i]-my); sxx+=(x-mx)**2; syy+=(ys[i]-my)**2; }); return sxx&&syy ? sxy/Math.sqrt(sxx*syy) : null; };
  const sorted = owners.slice().sort((a,b)=>d.by[b].tot-d.by[a].tot);
  const cell = (o,p)=>{ const dv = (share(o,p)-lg[p])*100; return `<td class="num-cell ${dv>=1.5?'luck-pos':dv<=-1.5?'luck-neg':''}" title="${dv>=0?'+':''}${dv.toFixed(1)} pts of share vs league">${(share(o,p)*100).toFixed(0)}%</td>`; };
  return lgxSec('jump-cs-build','Roster Construction',`share of starting points by position, ${year}`,'target') +
    `<div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="sortable table-compact"><thead><tr><th>Team</th><th class="num-cell">Starter pts</th>${d.poss.map(p=>`<th class="num-cell">${p}</th>`).join('')}</tr></thead><tbody>
    ${sorted.map(o=>`<tr><td>${currentTeamName(o)}</td><td class="num-cell">${Math.round(d.by[o].tot)}</td>${d.poss.map(p=>cell(o,p)).join('')}</tr>`).join('')}
    </tbody><tfoot><tr><td><b>League</b></td><td class="num-cell">&mdash;</td>${d.poss.map(p=>`<td class="num-cell"><b>${(lg[p]*100).toFixed(0)}%</b></td>`).join('')}</tr>
    <tr><td data-tip="Correlation between a position's share of a team's points and the team's total points. Twelve teams is a small sample.">Link to total points (r)</td><td></td>${d.poss.map(p=>{ const c=corr(p); return `<td class="num-cell">${c==null?'&mdash;':(c>=0?'+':'')+c.toFixed(2)}</td>`; }).join('')}</tr></tfoot></table></div>
    <p class="note" style="margin:8px 0 0">Green or red marks a share at least 1.5 points above or below the league. Teams are sorted by total starter points.</p></div>`;
}

// Draft value two ways: against ESPN's average draft position, and by season points over a replacement-level player.
function draftValueData(year){
  const pre = EXTRAS.pre && EXTRAS.pre[year]; const dr = DRAFTS[year];
  if(!pre || !pre.players || !dr || !dr.picks) return null;
  const idx = {}; pre.players.forEach(p=>{ idx[_nnm(p.n)] = p; });
  const byPos = {}; pre.players.forEach(p=>{ if(p.pts!=null) (byPos[p.pos]=byPos[p.pos]||[]).push(p.pts); });
  const slots = {QB:12,RB:30,WR:30,TE:12,K:12,'D/ST':12,DST:12};
  const repl = {}; Object.keys(byPos).forEach(pos=>{ const a = byPos[pos].sort((x,y)=>y-x); const n = slots[pos]||12; repl[pos] = a[Math.min(n,a.length)-1]; });
  const nTeams = (dr.order||[]).length || 12; const out = {};
  dr.picks.forEach(pk=>{ const o = pk.teamOwner; if(!o||o==='rm2') return; const pl = idx[_nnm(pk.player)]; if(!pl) return;
    const overall = (pk.round-1)*nTeams+pk.pick; const r = out[o] = out[o]||{n:0,adpN:0,adpGain:0,par:0,best:null,worst:null};
    r.n++;
    if(pl.adp!=null && pl.adp<900){ r.adpN++; r.adpGain += overall - pl.adp; }
    if(pl.pts!=null && repl[pl.pos]!=null){ const par = pl.pts - repl[pl.pos]; r.par += par; const rec={name:pk.player,par,round:pk.round};
      if(!r.best||par>r.best.par) r.best=rec; if(!r.worst||par<r.worst.par) r.worst=rec; }
  });
  return out;
}
function draftValueHtml(year){
  const d = draftValueData(year); if(!d) return '';
  const owners = Object.keys(d).filter(o=>d[o].n>=6); if(owners.length<6) return '';
  const rows = owners.sort((a,b)=>d[b].par-d[a].par);
  const sg = n=>(n>=0?'+':'')+n.toFixed(0);
  return lgxSec('jump-cs-draftval','Draft Value',`${year} class, two ways`,'draft') +
    `<div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="sortable table-compact"><thead><tr><th>Team</th><th class="num-cell" data-tip="Sum of (pick number minus ESPN's average draft position) over the owner's picks. Positive means players went later than ESPN expected.">Draft-day value vs ADP</th><th class="num-cell" data-tip="Season points minus the points of a replacement-level player at the same position (12th QB, TE, K, D/ST; 30th RB, WR), summed over every pick.">Season pts over replacement</th><th>Best pick</th><th>Worst pick</th></tr></thead><tbody>
    ${rows.map(o=>`<tr><td>${currentTeamName(o)}</td><td class="num-cell ${d[o].adpGain>=0?'luck-pos':'luck-neg'}">${d[o].adpN?sg(d[o].adpGain):'&mdash;'}</td><td class="num-cell ${d[o].par>=0?'luck-pos':'luck-neg'}">${sg(d[o].par)}</td><td>${d[o].best?`${lgxEsc(d[o].best.name)} <span class="note">(${sg(d[o].best.par)})</span>`:'&mdash;'}</td><td>${d[o].worst?`${lgxEsc(d[o].worst.name)} <span class="note">(${sg(d[o].worst.par)})</span>`:'&mdash;'}</td></tr>`).join('')}
    </tbody></table></div><p class="note" style="margin:8px 0 0">ADP is FantasyPros' preseason average draft position where loaded; season totals come from ESPN's player pool. Both views cover the ${year} draft only, because ESPN keeps average draft position for the current season.</p></div>`;
}

// Biggest beats and misses against ESPN's projection, single team-games.
function projBeatersHtml(year){
  const d = projAccuracyData(year); const all = Object.keys(d).flatMap(o=>d[o].map(r=>({...r,o})));
  if(all.length<12) return '';
  const diff = r=>r.act-r.proj; const f = n=>(n>=0?'+':'')+n.toFixed(1);
  const top = all.slice().sort((x,y)=>diff(y)-diff(x)).slice(0,5), low = all.slice().sort((x,y)=>diff(x)-diff(y)).slice(0,5);
  const li = r=>`<li>${currentTeamName(r.o)}, week ${r.w}: <b>${r.act.toFixed(1)}</b> against ${r.proj.toFixed(1)} projected (${f(diff(r))})</li>`;
  return lgxSec('jump-cs-beaters','Projection Beaters',`biggest single-game beats and misses`,'target') +
    `<div class="grid cols-2" style="align-items:start"><div class="card" style="padding:12px 16px"><div class="rr-h">Biggest beats</div><ol style="margin:6px 0 0 18px;padding:0;font-size:13px;line-height:1.6">${top.map(li).join('')}</ol></div>
    <div class="card" style="padding:12px 16px"><div class="rr-h">Biggest misses</div><ol style="margin:6px 0 0 18px;padding:0;font-size:13px;line-height:1.6">${low.map(li).join('')}</ol></div></div>`;
}

function analyticsProjYear(){
  const ys = Object.keys(typeof LGX!=="undefined"?LGX:{}).map(Number).sort((a,b)=>b-a);
  return ys.find(y=>{ try{ return !!projAccuracyHtml(y); }catch(e){ return false; } }) || null;
}
function analyticsProjJump(){ return analyticsProjYear()==null ? [] : [{id:'jump-cs-proj',label:'Projections'},{id:'jump-cs-beaters',label:'Projection Beaters'}]; }
function analyticsProjectionsHtml(){
  const y = analyticsProjYear(); if(y==null) return '';
  return projAccuracyHtml(y) + projBeatersHtml(y);
}
// Home page: a short recap of the latest scored week.
// ===================== QUEUE PACK 3: anomaly and storyline detector =====================
function storylinesData(){
  const years = Object.keys(MATCHUPS).map(Number);
  const year = currentSeasonInProgressYear() || Math.max(...years);
  const wks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).slice().sort((a,b)=>a.w-b.w);
  if(wks.length<3) return {year, items:[]};
  const nm = id=>currentTeamName(id), f1 = v=>v.toFixed(1);
  const res = {}, items = [];
  const push = (tag, text, weight)=>items.push({tag, text, weight});
  wks.forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
    const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(!a||!b||a==='rm2'||b==='rm2'||typeof sA!=='number'||typeof sB!=='number') return;
    (res[a]=res[a]||[]).push({w:wk.w, s:sA, opp:sB, ob:b, win:sA>sB?1:sA<sB?0:0.5});
    (res[b]=res[b]||[]).push({w:wk.w, s:sB, opp:sA, ob:a, win:sB>sA?1:sB<sA?0:0.5});
  }));
  const owners = Object.keys(res);
  const lastW = wks[wks.length-1].w;
  // streaks
  owners.forEach(o=>{
    const a = res[o].slice().sort((x,y)=>x.w-y.w); let n = 0; const last = a[a.length-1];
    if(last.win===0.5) return;
    for(let i=a.length-1;i>=0 && a[i].win===last.win;i--) n++;
    if(n>=3) push(last.win?'Streak':'Skid', last.win ? `${nm(o)} has won ${n} straight.` : `${nm(o)} has lost ${n} in a row.`, n);
  });
  // last week's extremes
  const lastG = wks[wks.length-1].g.filter(([tA,sA,tB,sB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); return a&&b&&a!=='rm2'&&b!=='rm2'&&typeof sA==='number'; });
  if(lastG.length){
    const mar = g=>Math.abs(g[1]-g[3]);
    const close = lastG.slice().sort((x,y)=>mar(x)-mar(y))[0], blow = lastG.slice().sort((x,y)=>mar(y)-mar(x))[0];
    const wn = g=>g[1]>g[3]?g[0]:g[2], ln = g=>g[1]>g[3]?g[2]:g[0];
    if(mar(close)<3) push('Nail-biter', `${nm(ownerForTeam(year,wn(close)))} edged ${nm(ownerForTeam(year,ln(close)))} by ${f1(mar(close))} in week ${lastW}.`, 3);
    if(mar(blow)>=45) push('Blowout', `${nm(ownerForTeam(year,wn(blow)))} beat ${nm(ownerForTeam(year,ln(blow)))} by ${f1(mar(blow))} in week ${lastW}.`, 3);
  }
  // all-time score watch
  const all = allGamesForLow().filter(g=>g.oA&&g.oB&&typeof g.sA==='number').flatMap(g=>[g.sA,g.sB]).sort((x,y)=>y-x);
  const wkScores = []; wks[wks.length-1].g.forEach(([tA,sA,tB,sB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); if(a&&a!=='rm2') wkScores.push([a,sA]); if(b&&b!=='rm2') wkScores.push([b,sB]); });
  wkScores.forEach(([o,s])=>{ const rk = all.filter(x=>x>s).length+1; if(rk<=10) push('Record watch', `${nm(o)} scored ${f1(s)} in week ${lastW}, the ${rk===1?'highest':'No. '+rk+' score'} in league history.`, 6-rk*0.2); });
  // luck vs record
  const wkAll = {}; wks.forEach(wk=>{ wkAll[wk.w] = []; wk.g.forEach(([tA,sA,tB,sB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); if(a&&b&&a!=='rm2'&&b!=='rm2'){ wkAll[wk.w].push(sA,sB); } }); });
  owners.forEach(o=>{
    let act=0, exp=0; res[o].forEach(r=>{ const all2 = wkAll[r.w]; if(!all2||all2.length<4) return; act+=r.win; exp+= all2.filter(x=>x<r.s).length/(all2.length-1); });
    const d = act-exp, g = res[o].length;
    if(g>=6 && Math.abs(d)>=1.8) push(d>0?'Lucky':'Unlucky', d>0 ? `${nm(o)} has ${act} wins, but its scoring says about ${exp.toFixed(1)}. The schedule has been kind.` : `${nm(o)} has ${act} wins and scoring worth about ${exp.toFixed(1)}. The schedule has not helped.`, Math.abs(d));
  });
  // standings movers
  const rankAt = w=>{ const t = {}; owners.forEach(o=>{ t[o]={w:0,pf:0}; res[o].filter(r=>r.w<=w).forEach(r=>{ t[o].w+=r.win; t[o].pf+=r.s; }); }); return owners.slice().sort((a,b)=>t[b].w-t[a].w||t[b].pf-t[a].pf); };
  if(wks.length>=2){ const before = rankAt(wks[wks.length-2].w), after = rankAt(lastW);
    owners.forEach(o=>{ const d = before.indexOf(o)-after.indexOf(o); if(Math.abs(d)>=3) push(d>0?'Mover':'Slider', `${nm(o)} ${d>0?'climbed':'fell'} ${Math.abs(d)} spots to ${after.indexOf(o)+1}${[,'st','nd','rd'][(after.indexOf(o)+1)%10]&&![11,12,13].includes(after.indexOf(o)+1)?[,'st','nd','rd'][(after.indexOf(o)+1)%10]:'th'} after week ${lastW}.`, Math.abs(d)*0.8); }); }
  // outlier score
  owners.forEach(o=>{ const a = res[o]; if(a.length<6) return; const m = a.reduce((x,r)=>x+r.s,0)/a.length, sd = Math.sqrt(a.reduce((x,r)=>x+(r.s-m)*(r.s-m),0)/a.length)||1; const r = a.find(x=>x.w===lastW); if(!r) return; const z = (r.s-m)/sd; if(Math.abs(z)>=2) push(z>0?'Outlier high':'Outlier low', `${nm(o)} scored ${f1(r.s)} in week ${lastW}, ${Math.abs(z).toFixed(1)} standard deviations ${z>0?'above':'below'} its season average of ${f1(m)}.`, Math.abs(z)); });
  // head-to-head streak going into next week
  const next = simRemaining(year)[0];
  if(next){
    const gs = allGames().filter(g=>g.oA&&g.oB&&typeof g.sA==='number'&&g.sA!==g.sB).sort((x,y)=>x.year-y.year||x.week-y.week);
    next.g.forEach(([tA,tB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); if(!a||!b||a==='rm2'||b==='rm2') return;
      const h = gs.filter(g=>(g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a)); if(h.length<3) return;
      let n=0, who=null; for(let i=h.length-1;i>=0;i--){ const g=h[i], wo = g.sA>g.sB?g.oA:g.oB; if(who==null) who=wo; if(wo===who) n++; else break; }
      if(n>=3) push('Rivalry', `${nm(who)} has beaten ${nm(who===a?b:a)} ${n} straight times and they meet in week ${next.w}.`, n*0.9);
    });
  }
  items.sort((a,b)=>b.weight-a.weight);
  return {year, week:lastW, items};
}
function storylinesCardHtml(limit){
  let d; try{ d = storylinesData(); }catch(e){ return ''; }
  if(!d.items.length) return '';
  return `<div class="card sl-card"><h3 style="margin:0 0 6px">Storylines <span class="note">${d.year} through week ${d.week}</span></h3>${d.items.slice(0,limit||6).map(i=>`<div class="sl-it"><span class="sl-tag">${i.tag}</span> ${i.text}</div>`).join('')}</div>`;
}

function homeRecapCardHtml(){
  const rs = homeRecentScores(); if(!rs) return '';
  const gs = rs.games.filter(g=>g.oA&&g.oB); if(!gs.length) return '';
  const teams = gs.flatMap(g=>[{o:g.oA,s:g.sA},{o:g.oB,s:g.sB}]);
  const hi = teams.slice().sort((a,b)=>b.s-a.s)[0], lo = teams.slice().sort((a,b)=>a.s-b.s)[0];
  const marg = g=>Math.abs(g.sA-g.sB);
  const close = gs.slice().sort((a,b)=>marg(a)-marg(b))[0], blow = gs.slice().sort((a,b)=>marg(b)-marg(a))[0];
  const win = g=>g.sA>=g.sB?g.oA:g.oB;
  const lines = [
    `<b>High score:</b> ${currentTeamName(hi.o)}, ${hi.s.toFixed(1)}`,
    `<b>Low score:</b> ${currentTeamName(lo.o)}, ${lo.s.toFixed(1)}`,
    `<b>Closest:</b> ${currentTeamName(win(close))} by ${marg(close).toFixed(1)}`,
    `<b>Blowout:</b> ${currentTeamName(win(blow))} by ${marg(blow).toFixed(1)}`
  ];
  try{
    const wkRows = (PLAYER_SCORES[rs.year]||{})[rs.week]; let best=null;
    if(wkRows) Object.keys(wkRows).forEach(t=>wkRows[t].forEach(p=>{ if(!p.bench && p.pts!=null && (!best||p.pts>best.pts)) best={name:p.name,pts:p.pts,team:t}; }));
    if(best) lines.push(`<b>Top player:</b> ${lgxEsc(best.name)}, ${best.pts.toFixed(1)} for ${lgxEsc(best.team)}`);
  }catch(e){}
  try{
    const d = projAccuracyData(rs.year); const rows = Object.keys(d).flatMap(o=>d[o].filter(r=>r.w===rs.week).map(r=>({...r,o})));
    if(rows.length>=6){ const b = rows.slice().sort((x,y)=>(y.act-y.proj)-(x.act-x.proj))[0]; lines.push(`<b>Beat ESPN's projection most:</b> ${currentTeamName(b.o)}, +${(b.act-b.proj).toFixed(1)}`); }
  }catch(e){}
  return `<div class="hc-recap" style="margin:16px 0 4px;padding:10px 12px;border:1px solid rgba(0,0,0,.14);border-radius:8px;font-size:13px;line-height:1.6;text-align:left"><div style="font-weight:700;margin-bottom:4px">${rs.playoff||('Week '+rs.week)} recap, ${rs.year}</div>${lines.join('<br>')}</div>`;
}

// Owner profile: draft tendencies, waiver habits, trade record, lineup efficiency.
function ownerProfileHtml(id){
  const sec = (t,sub)=>`<div class="section-title" style="margin-top:28px">${iconSvg('target')}${t} <span class="sub">${sub}</span></div>`;
  const parts = [];
  // draft tendencies
  const dr = Object.keys(DRAFTS).map(Number).sort((a,b)=>a-b).map(y=>{
    const ps = (DRAFTS[y].picks||[]).filter(p=>p.teamOwner===id).sort((a,b)=>a.round-b.round||a.pick-b.pick); if(!ps.length) return null;
    const first = ps[0], firstOf = pos=>{ const k=ps.find(p=>p.position===pos); return k?k.round:null; };
    const early = ps.filter(p=>p.round<=5), n = pos=>early.filter(p=>p.position===pos).length;
    return {y,first:first.player+' ('+first.position+')',qb:firstOf('QB'),te:firstOf('TE'),rb:n('RB'),wr:n('WR')};
  }).filter(Boolean);
  if(dr.length) parts.push(sec('Draft Tendencies','what this owner takes and when')+`<div class="card" style="padding:10px 14px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th>First pick</th><th class="num-cell">First QB rd</th><th class="num-cell">First TE rd</th><th class="num-cell">RBs in rds 1-5</th><th class="num-cell">WRs in rds 1-5</th></tr></thead><tbody>${dr.map(r=>`<tr><td>${r.y}</td><td>${lgxEsc(r.first)}</td><td class="num-cell">${r.qb||'&mdash;'}</td><td class="num-cell">${r.te||'&mdash;'}</td><td class="num-cell">${r.rb}</td><td class="num-cell">${r.wr}</td></tr>`).join('')}</tbody></table></div></div>`);
  // waiver habits
  const mv = (typeof WAIVER_MOVES!=="undefined"?WAIVER_MOVES:[]).filter(m=>m.owner===id);
  if(mv.length){
    const ys = [...new Set(mv.map(m=>m.year))].sort(); const lgAvg = {};
    ys.forEach(y=>{ const all = WAIVER_MOVES.filter(m=>m.year===y&&m.owner!=='rm2'); const ow = new Set(all.map(m=>m.owner)); lgAvg[y] = all.length/(ow.size||1); });
    parts.push(sec('Waiver Habits','moves by season against the league average')+`<div class="card" style="padding:10px 14px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th class="num-cell">Moves</th><th class="num-cell">League avg</th><th class="num-cell">Waiver claims</th><th class="num-cell">Free agents</th><th class="num-cell">Players added</th></tr></thead><tbody>${ys.map(y=>{ const m = mv.filter(x=>x.year===y); return `<tr><td>${y}</td><td class="num-cell">${m.length}</td><td class="num-cell">${lgAvg[y].toFixed(1)}</td><td class="num-cell">${m.filter(x=>x.type==='Waiver').length}</td><td class="num-cell">${m.filter(x=>x.type!=='Waiver').length}</td><td class="num-cell">${m.reduce((s,x)=>s+(x.add||[]).length,0)}</td></tr>`; }).join('')}</tbody></table></div></div>`);
  }
  // trade record
  const tr = TRADES.filter(t=>t.teamA===id||t.teamB===id);
  if(tr.length){
    const partners = {}; tr.forEach(t=>{ const o = t.teamA===id?t.teamB:t.teamA; partners[o]=(partners[o]||0)+1; });
    const pl = Object.keys(partners).sort((a,b)=>partners[b]-partners[a]).map(o=>`${currentTeamName(o)} (${partners[o]})`).join(', ');
    let net = null, n = 0, best = null, worst = null;
    try{ tradeSideRows().filter(r=>r.owner===id && r.net!=null && !r.inProgress).forEach(r=>{ net=(net||0)+r.net; n++; if(!best||r.net>best.net) best=r; if(!worst||r.net<worst.net) worst=r; }); }catch(e){}
    parts.push(sec('Trade Record','partners and results')+`<div class="card" style="padding:10px 14px;font-size:13px;line-height:1.6"><b>${tr.length}</b> trade${tr.length===1?'':'s'} on file. Partners: ${pl}.`
      +(n?`<br>Across ${n} graded trade${n===1?'':'s'}, the points-over-replacement margin per game totals <b>${net>=0?'+':''}${net.toFixed(1)}</b>. Best: ${best.t.year} with ${currentTeamName(best.partner)} (${best.net>=0?'+':''}${best.net.toFixed(1)}). Worst: ${worst.t.year} with ${currentTeamName(worst.partner)} (${worst.net>=0?'+':''}${worst.net.toFixed(1)}).`:'')+`</div>`);
  }
  // lineup efficiency
  try{
    const be = benchPointsLeftByOwner(); const lg = be.reduce((a,r)=>({a:a.a+r.actual,o:a.o+r.optimal}),{a:0,o:0}); const me = be.find(r=>r.owner===id);
    if(me) parts.push(sec('Lineup Efficiency','started points against the best possible lineup')+`<div class="card" style="padding:10px 14px;font-size:13px;line-height:1.6">Across ${me.weeks} weeks with player data, this owner started <b>${(100*me.actual/me.optimal).toFixed(1)}%</b> of the best possible points, leaving <b>${me.leftPerWeek.toFixed(1)}</b> a week on the bench. League average: ${(100*lg.a/lg.o).toFixed(1)}%. Rank: ${be.findIndex(r=>r.owner===id)+1} of ${be.length} by points left.</div>`);
  }catch(e){}
  return parts.join('');
}

// Rivalry extras: trades between the pair and their playoff meetings.
function rivalryExtrasHtml(a,b){
  const tr = TRADES.filter(t=>(t.teamA===a&&t.teamB===b)||(t.teamA===b&&t.teamB===a));
  let po = []; try{ po = computeRivalryReport(a,b).meetings.filter(m=>m.playoff||m.champ); }catch(e){}
  if(!tr.length && !po.length) return '';
  const A = currentTeamName(a), B = currentTeamName(b);
  const trHtml = tr.length ? `<div class="card" style="padding:10px 14px"><div class="rr-h">Trades between them</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Year</th><th>${A} sent</th><th>${B} sent</th></tr></thead><tbody>${tr.map(t=>{ const aA = t.teamA===a; const sa = aA?t.sentA:t.sentB, sb = aA?t.sentB:t.sentA; return `<tr><td>${t.year}</td><td>${(sa||[]).map(lgxEsc).join(', ')}</td><td>${(sb||[]).map(lgxEsc).join(', ')}</td></tr>`; }).join('')}</tbody></table></div></div>` : '';
  const poHtml = po.length ? `<div class="card" style="padding:10px 14px"><div class="rr-h">Playoff meetings</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Game</th><th class="num-cell">${A}</th><th class="num-cell">${B}</th></tr></thead><tbody>${po.map(m=>`<tr><td>${m.year} Wk ${m.week}${m.champ?' &middot; Championship':m.playoff?' &middot; '+m.playoff:''}</td><td class="num-cell" style="${m.sa>m.sb?'font-weight:800':''}">${m.sa.toFixed(2)}</td><td class="num-cell" style="${m.sb>m.sa?'font-weight:800':''}">${m.sb.toFixed(2)}</td></tr>`).join('')}</tbody></table></div></div>` : '';
  return `<div class="grid cols-2" style="margin-top:10px;align-items:start">${trHtml}${poHtml}</div>`;
}

// ESPN's own view of each team: logo, owner name, division, record, seed.
function teamDirectoryHtml(year){
  const b = LGX[year]; if(!b || !b.teams) return '';
  const rows = Object.keys(b.teams).map(id=>({id,...b.teams[id]})).sort((x,y)=>(y.record.w-x.record.w)||(y.record.pf-x.record.pf));
  if(!rows.length) return '';
  return lgxSec('jump-cs-teams','Team Directory',`as ESPN lists the league &middot; ${exDate(b.asOf)}`,'target') +
    `<div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="sortable table-compact"><thead><tr><th></th><th>Team</th><th>ESPN owner name</th><th>Division</th><th class="num-cell">Record</th><th class="num-cell">PF</th><th class="num-cell">PA</th><th class="num-cell">Seed</th></tr></thead><tbody>
    ${rows.map(t=>`<tr><td style="width:30px">${t.logo?`<img src="${lgxEsc(t.logo)}" alt="" width="22" height="22" loading="lazy" referrerpolicy="no-referrer" style="border-radius:50%;object-fit:cover;vertical-align:middle" onerror="this.style.display='none'">`:''}</td><td>${lgxLabel(year,t.id)}${lgxEsc(t.name)!==lgxLabel(year,t.id)?` <span class="note">(ESPN: ${lgxEsc(t.name)})</span>`:''}</td><td>${lgxEsc((t.owners||[]).filter(n=>!/^espnfan/i.test(n)).join(', '))||'&mdash;'}</td><td>${lgxEsc(t.division)||'&mdash;'}</td><td class="num-cell">${t.record.w}-${t.record.l}${t.record.t?'-'+t.record.t:''}</td><td class="num-cell">${t.record.pf==null?'&mdash;':t.record.pf.toFixed(1)}</td><td class="num-cell">${t.record.pa==null?'&mdash;':t.record.pa.toFixed(1)}</td><td class="num-cell">${t.seed||'&mdash;'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

// The winners' bracket as ESPN has it: seeds, scores, winners, byes.
function playoffBracketHtml(year){
  const b = LGX[year]; if(!b || !b.bracket || !b.bracket.length) return '';
  const seeded = b.bracket.some(r=>r.games.some(g=>(g.home&&g.home.seed)||(g.away&&g.away.seed)));
  if(!seeded) return '';
  const firstWk = b.bracket[0].week, started = (MATCHUPS[year]||[]).some(w=>w.w>=firstWk);
  const side = (s,win)=>s ? `<div style="display:flex;justify-content:space-between;gap:10px;${win===true?'font-weight:700':win===false?'opacity:.6':''}"><span>${s.seed?`<span class="note">(${s.seed})</span> `:''}${lgxLabel(year,s.id)}</span><span>${s.score?s.score.toFixed(1):''}</span></div>` : `<div class="note">to be decided</div>`;
  const cols = b.bracket.map(r=>`<div style="min-width:210px;flex:1"><div class="note" style="margin-bottom:6px">Round ${r.round} &middot; week ${r.week}</div>${r.games.map(g=>`<div class="card" style="padding:8px 10px;margin:0 0 8px;font-size:13px">${g.bye?`${side(g.home)}<div class="note">bye</div>`:`${side(g.home,g.winner?g.winner==='HOME':undefined)}${side(g.away,g.winner?g.winner==='AWAY':undefined)}`}</div>`).join('')}</div>`).join('');
  return lgxSec('jump-cs-bracket',started?'Playoff Bracket':'Projected Playoff Bracket',`ESPN's bracket &middot; ${exDate(b.asOf)}`,'target') + `<div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:4px">${cols}</div>`;
}

// Playoff, bye and title odds as saved after each refresh (tools/snapshot_odds.mjs).
function oddsHistoryHtml(year){
  const h = ODX[year]; if(!h) return '';
  const wks = Object.keys(h).map(Number).sort((a,b)=>a-b); if(!wks.length) return '';
  const last = h[wks[wks.length-1]];
  const owners = Object.keys(last).filter(o=>o!=='rm2').sort((a,b)=>last[b].p-last[a].p);
  const shade = p=>`background:rgba(46,125,50,${(Math.max(0,Math.min(1,p))*0.55).toFixed(2)})`;
  const pct = p=>p==null?'&mdash;':(p>=0.995?'100':p<0.005?'0':(p*100).toFixed(p<0.01||p>0.99?1:0))+'%';
  return lgxSec('jump-cs-oddshist','Playoff Odds by Week',`saved after each refresh &middot; ${wks.length} snapshot${wks.length===1?'':'s'}`,'target') +
    `<div class="card" style="padding:12px 16px"><div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th>${wks.map(w=>`<th class="num-cell" data-tip="Chance of making the playoffs after week ${w}.">Wk ${w}</th>`).join('')}<th class="num-cell">Bye</th><th class="num-cell">Title</th></tr></thead><tbody>
    ${owners.map(o=>`<tr><td>${currentTeamName(o)}</td>${wks.map(w=>{ const v = h[w][o]; return `<td class="num-cell" style="${v?shade(v.p):''}">${v?pct(v.p):'&mdash;'}</td>`; }).join('')}<td class="num-cell">${pct(last[o].b)}</td><td class="num-cell">${pct(last[o].t)}</td></tr>`).join('')}
    </tbody></table></div><p class="note" style="margin:8px 0 0">Each column is the playoff chance the site's season simulation gave after that many weeks were played. Bye and title odds are from the latest snapshot.</p></div>`;
}
// Jump-nav entries for the sections above that actually have data.
function lgxJump(year){
  return [['jump-cs-bracket','Bracket',playoffBracketHtml],['jump-cs-oddshist','Odds by Week',oddsHistoryHtml],['jump-cs-source','Points by Source',pointsBySourceHtml],['jump-cs-build','Roster Build',rosterConstructionHtml],]
    .filter(([id,label,fn])=>{ try{ return !!fn(year); }catch(e){ return false; } }).map(([id,label])=>({id,label}));
}

// "Around the Wire": the latest seven days of trades and waiver moves on file.
function wireDigestHtml(){
  const moves = (typeof WAIVER_MOVES!=="undefined"?WAIVER_MOVES:[]).filter(m=>m.date && /^\d{4}-\d{2}-\d{2}$/.test(m.date));
  const trades = (typeof TRADES!=="undefined"?TRADES:[]).filter(t=>t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date));
  const dates = [...moves.map(m=>m.date),...trades.map(t=>t.date)].sort(); if(!dates.length) return '';
  const end = dates[dates.length-1], cut = new Date(new Date(end+'T12:00:00Z').getTime()-6*86400000).toISOString().slice(0,10);
  const wm = moves.filter(m=>m.date>=cut), wt = trades.filter(t=>t.date>=cut);
  if(!wm.length && !wt.length) return '';
  const busy = {}; wm.forEach(m=>{ busy[m.owner] = (busy[m.owner]||0)+1; });
  const topBusy = Object.keys(busy).sort((a,b)=>busy[b]-busy[a])[0];
  const bids = wm.filter(m=>m.bid>0).sort((a,b)=>b.bid-a.bid).slice(0,3);
  const li = [];
  if(wt.length) li.push(...wt.map(t=>`<b>Trade:</b> ${currentTeamName(t.teamA)} sent ${(t.sentA||[]).join(', ')||'nothing'} to ${currentTeamName(t.teamB)} for ${(t.sentB||[]).join(', ')||'nothing'}.`));
  li.push(`<b>${wm.length}</b> waiver and free-agent move${wm.length===1?'':'s'}${topBusy?`; busiest was ${currentTeamName(topBusy)} with ${busy[topBusy]}`:''}.`);
  bids.forEach(m=>li.push(`<b>$${m.bid}</b> bid: ${currentTeamName(m.owner)} added ${m.add.join(', ')||'a player'}${m.drop.length?`, dropped ${m.drop.join(', ')}`:''}.`));
  return `<div id="jump-digest" class="section-title">Around the Wire <span class="sub">${exDate(cut)} to ${exDate(end)}</span></div><div class="card" style="padding:12px 16px"><div style="display:flex;flex-direction:column;gap:7px">${li.map(x=>`<div style="font-size:13px;line-height:1.45">${x}</div>`).join('')}</div></div>`;
}
function faWireHtml(){
  const years = Object.keys(EXTRAS.fa).map(Number).sort((a,b)=>b-a);
  if(!years.length) return '';
  const y = years[0], weeks = Object.keys(EXTRAS.fa[y]).map(Number).sort((a,b)=>b-a);
  if(!weeks.length) return '';
  const snap = EXTRAS.fa[y][weeks[0]];
  const top = snap.players.slice().sort((a,b)=>(b.pts||0)-(a.pts||0)).slice(0,12);
  const f1 = v=>v==null?'&mdash;':v.toFixed(1);
  const hist = weeks.slice().sort((a,b)=>a-b).map(w=>{ const p = EXTRAS.fa[y][w].players.slice().sort((a,b)=>(b.pts||0)-(a.pts||0))[0]; return p ? `<tr><td>Week ${w}</td><td>${p.n}</td><td>${p.pos}</td><td class="num-cell">${f1(p.pts)}</td><td class="num-cell">${f1(p.wk)}</td></tr>` : ''; }).join('');
  return `<div id="jump-wire" class="section-title">Best on the Wire <span class="sub">${y} &middot; week ${weeks[0]} &middot; as of ${exDate(snap.asOf)}</span></div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Player</th><th>Pos</th><th>Team</th><th class="num-cell">Season pts</th><th class="num-cell">This week</th><th class="num-cell">Projected</th><th class="num-cell">Owned %</th></tr></thead><tbody>
    ${top.map(p=>`<tr><td>${p.n}</td><td>${p.pos}</td><td>${p.pro}</td><td class="num-cell">${f1(p.pts)}</td><td class="num-cell">${f1(p.wk)}</td><td class="num-cell">${f1(p.proj)}</td><td class="num-cell">${p.own==null?'&mdash;':Math.round(p.own)+'%'}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note" style="margin:6px 0 14px">Best players not on any roster when the weekly pull ran, ranked by season points. Owned % is ESPN's share of leagues rostering him.</p>
    ${weeks.length>1 ? `<div class="section-title minor">Top Free Agent, Week by Week</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>Snapshot</th><th>Player</th><th>Pos</th><th class="num-cell">Season pts then</th><th class="num-cell">That week</th></tr></thead><tbody>${hist}</tbody></table></div>` : ''}`;
}
// Preseason rankings and ADP against where each player was actually taken in this league's draft.
function draftAdpHtml(year){
  const pre = EXTRAS.pre[year], d = DRAFTS[year];
  if(!pre || !d || !d.picks || !d.order) return '';
  const n = d.order.length;
  const idx = {}; pre.players.forEach(p=>{ idx[_exNorm(p.n)] = p; });
  const rows = [];
  d.picks.forEach(pk=>{
    const p = idx[_exNorm(pk.player)]; if(!p) return;
    const ref = p.adp!=null ? p.adp : (pre.adpSource ? null : (p.rkP!=null ? p.rkP : p.rkS)); if(ref==null) return;
    const overall = (pk.round-1)*n + pk.pick;
    rows.push({overall, name:pk.player, pos:pk.position||p.pos, owner:pk.teamOwner, ref, usedAdp:p.adp!=null, rk:p.rkP!=null?p.rkP:p.rkS, diff:overall-ref});
  });
  if(rows.length<10) return '';
  if(pre.late && !rows[0].usedAdp) return `<div class="section-title minor" style="margin:14px 0 6px">Draft Day vs ESPN Rankings</div><p class="note" style="margin:0 0 10px">ESPN's preseason ADP for ${year} was not captured before the draft, and ESPN's own numbers after a draft are not draft positions, so this comparison is hidden rather than shown with wrong values. It returns for the next season when the preseason snapshot is taken before the draft.</p>`;
  const val = rows.slice().sort((a,b)=>b.diff-a.diff).slice(0,8), reach = rows.slice().sort((a,b)=>a.diff-b.diff).slice(0,8);
  const src = pre.adpSource || 'ESPN';
  const tbl = list=>`<table class="table-compact"><thead><tr><th>Pick</th><th>Player</th><th>Team</th><th class="num-cell">${src} ${rows[0].usedAdp?'ADP':'rank'}</th><th class="num-cell">Diff</th></tr></thead><tbody>${list.map(r=>`<tr><td>${r.overall}</td><td>${r.name} <span class="note">${r.pos}</span></td><td>${currentTeamName(r.owner)}</td><td class="num-cell">${r.ref.toFixed(1)}</td><td class="num-cell">${r.diff>0?'+':''}${r.diff.toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
  return `<div class="section-title minor" style="margin:14px 0 6px">Draft Day vs ${pre.adpSource?pre.adpSource+' ADP':'ESPN Rankings'} <span class="sub">${rows.length} picks matched</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px">
      <div><div class="note" style="margin-bottom:4px"><b>Biggest values</b> (taken later than ${src} ranked them)</div>${tbl(val)}</div>
      <div><div class="note" style="margin-bottom:4px"><b>Biggest reaches</b> (taken earlier than ${src} ranked them)</div>${tbl(reach)}</div>
    </div>
    <p class="note" style="margin:6px 0 0">Diff is this league's overall pick number minus ${pre.adpSource?pre.adpSource+'\'s preseason':'ESPN\'s'} ${rows[0].usedAdp?'average draft position':'preseason rank'}; a positive number means the player lasted longer than expected. ${pre.adpSource?'ADP is the average of the sources FantasyPros lists, taken before the draft.':pre.late?'These were saved after the draft, so ADP reflects the full season, not draft day. Seasons captured before the draft show true draft-day values.':'Saved '+exDate(pre.asOf)+', before the draft.'}</p>`;
}

function pageWaivers(){
  if(!WAIVER_MOVES.length){
    return `${wireDigestHtml()}${faWireHtml()}<div class="section-title">Waivers</div><div class="card"><p class="note" style="margin:0">No waiver or free-agent moves loaded yet. Run <b>ESPN drafts, trades and waivers</b> from the Actions tab on GitHub; it writes <code>transactions_extra.js</code>, and every claim, drop and FAAB bid shows up here after the next page load.</p></div>`;
  }
  const years = [...new Set(WAIVER_MOVES.map(m=>m.year))].sort((a,b)=>b-a);
  const yr = (_wvYear && years.includes(_wvYear)) ? _wvYear : null;
  const rows = WAIVER_MOVES.filter(m=>!yr||m.year===yr);
  const by = {}; rows.forEach(m=>{ const r = by[m.owner] = by[m.owner]||{n:0,adds:0,spent:0,bids:0}; r.n++; r.adds += m.add.length; if(m.bid!=null){ r.spent += m.bid; r.bids++; } });
  const hasBids = WAIVER_MOVES.some(m=>m.bid>0);
  const sum = Object.keys(by).filter(o=>o!=='rm2').sort((a,b)=>by[b].n-by[a].n).map(o=>`<tr><td>${currentTeamName(o)}</td><td class="num-cell">${by[o].n}</td><td class="num-cell">${by[o].adds}</td>${hasBids?`<td class="num-cell">${by[o].bids?'$'+by[o].spent:'&mdash;'}</td><td class="num-cell">${by[o].bids?'$'+(by[o].spent/by[o].bids).toFixed(1):'&mdash;'}</td>`:''}</tr>`).join('');
  const big = rows.filter(m=>m.bid!=null&&m.bid>0).sort((a,b)=>b.bid-a.bid).slice(0,10).map(m=>`<tr><td>${m.year} wk ${m.week}</td><td>${currentTeamName(m.owner)}</td><td>${m.add.join(', ')||'&mdash;'}</td><td>${m.drop.join(', ')||'&mdash;'}</td><td class="num-cell">$${m.bid}</td></tr>`).join('');
  const log = rows.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||b.week-a.week).map((m,i)=>`<tr${i>=10?' class="mv-extra" style="display:none"':''}><td>${m.date||m.year}</td><td>${currentTeamName(m.owner)}</td><td>${m.type}</td><td>${m.add.join(', ')||'&mdash;'}</td><td>${m.drop.join(', ')||'&mdash;'}</td>${hasBids?`<td class="num-cell">${m.bid!=null&&m.type==='Waiver'?'$'+m.bid:'&mdash;'}</td>`:''}</tr>`).join('');
  return `${wireDigestHtml()}${faWireHtml()}<div class="section-title">${iconSvg('trade')}Waivers <span class="sub">${rows.length} moves${yr?' in '+yr:' across '+years.length+' seasons'}</span></div>
    <div style="margin:0 0 8px"><select onchange="_wvYear=this.value?+this.value:null;renderPage()"><option value="">All seasons</option>${years.map(y=>`<option value="${y}"${y===yr?' selected':''}>${y}</option>`).join('')}</select></div>
    ${typeof _unmappedTx!=='undefined' && _unmappedTx ? `<p class="note" style="margin:0 0 8px">${_unmappedTx} ESPN moves or trades were skipped because their team could not be matched to an owner.</p>` : ''}
    ${waiverValueHtml(yr)}
    ${waiverTimingHtml(yr)}
    <div class="section-title minor">By team</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Moves</th><th class="num-cell">Players added</th>${hasBids?'<th class="num-cell">FAAB spent</th><th class="num-cell">Avg bid</th>':''}</tr></thead><tbody>${sum}</tbody></table></div>
    ${big?`<div class="section-title minor" style="margin-top:18px">Biggest bids</div><div class="table-wrap"><table class="table-compact"><thead><tr><th>When</th><th>Team</th><th>Added</th><th>Dropped</th><th class="num-cell">Bid</th></tr></thead><tbody>${big}</tbody></table></div>`:''}
    <div class="section-title minor" style="margin-top:18px">Every move <span class="sub">10 most recent shown</span></div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Date</th><th>Team</th><th>Type</th><th>Added</th><th>Dropped</th>${hasBids?'<th class="num-cell">Bid</th>':''}</tr></thead><tbody>${log}</tbody></table></div>
    ${rows.length>10?`<p style="margin:8px 0 0"><button type="button" class="toggle-btn" onclick="const x=document.querySelectorAll('.mv-extra'),h=x[0].style.display==='none';x.forEach(r=>r.style.display=h?'':'none');this.textContent=h?'Show only the 10 most recent':'Show all ${rows.length} moves'">Show all ${rows.length} moves</button></p>`:''}`;
}
