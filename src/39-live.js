// Live scores (live.js), live odds and the "as of" stamps.
let LIVE_OFF = false;                                   // set while replaying past weeks
function liveData(){ return (typeof LIVE!=="undefined" && LIVE) ? LIVE : null; }
function liveYear(){ return Math.max(...Object.keys(MATCHUPS).map(Number)); }
// The in-progress week, only while it is the next week not yet in data.js.
function liveState(year){
  const L = liveData(); if(LIVE_OFF || !L || !L.week || L.season!==year) return null;
  const last = Math.max(0, ...(MATCHUPS[year]||[]).map(w=>w.w));
  // A team name the site does not know would break the odds, so ignore the file in that case.
  return L.week===last+1 && L.games.every(g=>ownerForTeam(year,g.a) && ownerForTeam(year,g.b)) ? L : null;
}
// Season averages are slow to compute and the simulations ask for them thousands of times.
const _liveForm = {};
function liveForm(year, id){
  const k = year+':'+id+':'+(MATCHUPS[year]||[]).length;
  return _liveForm[k] || (_liveForm[k] = {mean: teamBaseMean(id, year) || 110, sd: teamScoreStdDev(id, year) || leagueScoreStdDev(year)});
}
function liveDraw(year, id, pts, rem){
  if(!(rem>0)) return pts;
  const {mean, sd} = liveForm(year, id);
  return pts + Math.max(0, randNormal(rem, sd*Math.sqrt(Math.min(1, rem/mean))));
}
// Simulated final scores for owners a and b if they are meeting in the live week, else null.
function liveScores(year, week, a, b){
  const L = liveState(year); if(!L || L.week!==week) return null;
  for(const g of L.games){
    const x = ownerForTeam(year,g.a), y = ownerForTeam(year,g.b);
    if(x===a && y===b) return [liveDraw(year,x,g.aPts,g.aRem), liveDraw(year,y,g.bPts,g.bRem)];
    if(x===b && y===a) return [liveDraw(year,y,g.bPts,g.bRem), liveDraw(year,x,g.aPts,g.aRem)];
  }
  return null;
}
// Winner of a playoff pairing that has been played or is being played. `a` is the higher seed.
function livePlayoffWinner(a, b, roundIndex){
  const year = liveYear();
  const reg = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).map(w=>w.w); if(!reg.length) return null;
  const week = Math.max(...reg)+1+roundIndex;
  const L = liveData(), bonus = (L && L.homeBonus) ? 0 : 5;
  const done = (MATCHUPS[year]||[]).find(w=>w.w===week && w.playoff);
  if(done) for(const g of done.g){
    const x = ownerForTeam(year,g[0]), y = ownerForTeam(year,g[2]);
    if((x===a&&y===b)||(x===b&&y===a)){ const sa = x===a?g[1]:g[3], sb = x===a?g[3]:g[1]; return sa+bonus>=sb ? a : b; }
  }
  const s = liveScores(year, week, a, b);
  return s ? (s[0]+bonus>=s[1] ? a : b) : null;
}

function liveStamp(iso){
  return new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
}
function asOfHtml(){
  const L = liveData(); return L && L.asOf ? `<div class="live-asof" style="font-size:12px;font-weight:700;color:var(--gold-deep);margin:0 0 8px">As of ${liveStamp(L.asOf)}</div>` : '';
}

// Regular-season odds during a live week, plus how each unfinished game moves them.
let _liveOddsCache = null;
function liveRegularOdds(year, L){
  if(_liveOddsCache && _liveOddsCache.key===L.asOf) return _liveOddsCache;
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2"), N = 8000;
  const base = {}; computeCurrentStandings(year).forEach(r=>{ base[r.owner] = {w:r.w,l:r.l,pf:r.pf}; });
  const later = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff && w.w>L.week);
  const open = L.games.map((g,i)=>({g,i,a:ownerForTeam(year,g.a),b:ownerForTeam(year,g.b)})).filter(x=>x.g.aRem>0 || x.g.bRem>0);
  const count = {}, cond = {};
  owners.forEach(id=>{ count[id]=0; cond[id] = L.games.map(()=>[[0,0],[0,0]]); });
  for(let s=0;s<N;s++){
    const rec = {}; owners.forEach(id=>{ const r = base[id]||{w:0,l:0,pf:0}; rec[id]={w:r.w,l:r.l,pf:r.pf}; });
    const play = (a,b,sa,sb)=>{ rec[a].pf+=sa; rec[b].pf+=sb; if(sa>sb){ rec[a].w++; rec[b].l++; } else { rec[b].w++; rec[a].l++; } return sa>sb?0:1; };
    const won = L.games.map(g=>{ const a=ownerForTeam(year,g.a), b=ownerForTeam(year,g.b); const v=liveScores(year,L.week,a,b); return play(a,b,v[0],v[1]); });
    later.forEach(w=>w.g.forEach(([tA,tB])=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); play(a,b,liveDraw(year,a,0,liveForm(year,a).mean),liveDraw(year,b,0,liveForm(year,b).mean)); }));
    const field = new Set(selectPlayoffQualifiers(rec, Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, owners.length)));
    owners.forEach(id=>{ const hit = field.has(id)?1:0; count[id]+=hit; open.forEach(x=>{ const c = cond[id][x.i][won[x.i]]; c[0]+=hit; c[1]++; }); });
  }
  return _liveOddsCache = {key:L.asOf, open, rows: owners.map(id=>({owner:id, p:count[id]/N, cond:cond[id]})).sort((a,b)=>b.p-a.p)};
}
function livePctText(p){ return p>=0.9995?'100%':p<=0.0005?'0%':p>0.99?'>99%':p<0.01?'<1%':Math.round(p*100)+'%'; }

function liveOddsPanelHtml(year){
  const L = liveState(year); if(!L) return '';
  const nm = t=>currentTeamName(ownerForTeam(year,t));
  const title = {}; simulateChampionshipOdds(year).forEach(r=>{ title[r.owner]=r; });
  const scores = L.games.map(g=>`<div style="flex:1 1 300px;font-size:13px">${nm(g.a)} <b>${g.aPts.toFixed(2)}</b> vs ${nm(g.b)} <b>${g.bPts.toFixed(2)}</b> <span style="color:#6B6B6B">${g.aLeft+g.bLeft?`(${g.aLeft+g.bLeft} still to play)`:'(done)'}</span></div>`).join('');
  let body, scen = '';
  if(!L.playoff){
    const o = liveRegularOdds(year, L);
    body = o.rows.map(r=>[r.owner, r.p, (title[r.owner]||{}).champPct||0]);
    const items = o.rows.filter(r=>r.p>0.0005 && r.p<0.9995).map(r=>{
      const moves = o.open.map(x=>{ const [a,b] = r.cond[x.i]; if(!a[1]||!b[1]) return null; const pa=a[0]/a[1], pb=b[0]/b[1];
        return {d:Math.abs(pa-pb), t:`${nm(x.g.a)} wins: ${livePctText(pa)} &middot; ${nm(x.g.b)} wins: ${livePctText(pb)}`}; })
        .filter(m=>m && m.d>=0.05).sort((a,b)=>b.d-a.d).slice(0,2);
      return `<li><b>${currentTeamName(r.owner)}</b> (${livePctText(r.p)}) ${moves.length?'&mdash; '+moves.map(m=>m.t).join('; '):'&mdash; comes down to total points'}</li>`;
    }).join('');
    if(items) scen = `<div style="margin-top:10px;font-weight:700">Scenarios</div><ul style="margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.7">${items}</ul>`;
  } else {
    body = Object.values(title).sort((a,b)=>b.champPct-a.champPct).filter(r=>r.playoffPct>0).map(r=>[r.owner, r.playoffPct, r.champPct]);
  }
  return `<div class="card dash-panel" id="jump-live-odds" style="padding:10px 14px;margin-bottom:14px">
    <div class="section-title minor" style="margin-bottom:8px">Live Odds, Week ${L.week}</div>${asOfHtml()}
    <div style="display:flex;flex-wrap:wrap;gap:4px 24px;margin-bottom:10px">${scores}</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Playoffs</th><th class="num-cell">Title</th></tr></thead><tbody>${body.map(([id,p,c])=>`<tr><td>${currentTeamName(id)}</td><td class="num-cell">${livePctText(p)}</td><td class="num-cell">${livePctText(c)}</td></tr>`).join('')}</tbody></table></div>${scen}</div>`;
}

// Bracket at the top of the Playoffs page. Before any playoff week is on file it is projected from the
// standings (with a live week counted as it is projected to finish); after that it shows real results.
function playoffTopBracketHtml(year){
  const L = liveState(year);
  const real = PLAYOFF_QUALIFIERS[year] && (MATCHUPS[year]||[]).some(w=>w.playoff);
  const head = `<div id="jump-bracket" class="section-title">Bracket <span class="sub">${real?'as it has played out':'projected'}</span></div>${asOfHtml()}`;
  const seeds = motionSeeds(year), done = (MATCHUPS[year]||[]).filter(w=>w.playoff).length>=3;
  if(seeds && !(real && done)) return `<div id="jump-bracket" class="section-title">Bracket <span class="sub">${real||(L&&L.playoff)?'in motion':'seeded from the final standings'}</span></div>${asOfHtml()}` + motionBracketHtml(year, seeds) + (L ? liveOddsPanelHtml(year) : '');
  if(real || (L && L.playoff)) return head + (real ? renderBracketHtml(year) : '') + (L ? liveOddsPanelHtml(year) : '');
  const rec = {}; computeCurrentStandings(year).forEach(r=>{ rec[r.owner] = {w:r.w,l:r.l,pf:r.pf}; });
  if(L) L.games.forEach(g=>{
    const a = ownerForTeam(year,g.a), b = ownerForTeam(year,g.b), sa = g.aPts+g.aRem, sb = g.bPts+g.bRem;
    rec[a].pf += sa; rec[b].pf += sb;
    if(sa>sb){ rec[a].w++; rec[b].l++; } else { rec[b].w++; rec[a].l++; }
  });
  const q = selectPlayoffQualifiers(rec, CURRENT_SEASON_PLAYOFF_SPOTS);
  if(q.length!==7) return head + renderProjectedBracketHtml(year);
  const odds = {};
  if(L) liveRegularOdds(year, L).rows.forEach(r=>{ odds[r.owner] = r.p; });
  else simulateChampionshipOdds(year).forEach(r=>{ odds[r.owner] = r.playoffPct; });
  const row = (seed, note)=>{ const id = q[seed-1];
    return `<div class="tr"><span class="sd">${seed}</span>${teamIcon(id,40)}<div><div class="nm">${currentTeamName(id)}</div><div class="rc">${rec[id].w}-${rec[id].l}${note||''}</div></div><span class="od" title="Playoff odds">${livePctText(odds[id]||0)}</span></div>`; };
  const tbd = t=>`<div class="tr"><span class="tbd">${t}</span></div>`;
  const bx = (x,y,h)=>`<div class="bx" style="left:${x}px;top:${y}px">${h}</div>`;
  const join = (x1,y1,x2,y2)=>`<path d="M${x1} ${y1}H${(x1+x2)/2}V${y2}H${x2}" fill="none" style="stroke:var(--gold)" stroke-width="2"/>`;
  const first = Math.max(...(FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).map(w=>w.w))+1;
  const rounds = ['First Round','Semifinals','Championship'].map((t,i)=>`<div class="rh" style="left:${i*375}px"><b>${t}</b><span>Week ${first+i}</span></div>`).join('');
  return head + `<style>
    .bk-wrap{overflow-x:auto;padding-bottom:8px}.bk{position:relative;width:1080px;height:760px;margin:0 auto;zoom:.74}.bk svg.l{position:absolute;inset:0}
    .bk .bx{position:absolute;width:330px;background:linear-gradient(#fff,var(--panel2));border:1px solid var(--line);border-top:4px solid var(--gold);box-shadow:0 3px 10px rgba(0,0,0,.08)}
    .bk .tr{height:66px;display:flex;align-items:center;gap:10px;padding:0 14px;border-top:1px solid var(--line)}.bk .tr:first-child{border-top:0}
    .bk .sd{width:12px;font:700 14px var(--f-body);color:var(--gold-deep)}.bk .nm{font:italic 700 16px var(--f-title);line-height:1.2;white-space:nowrap}
    .bk .rc{font-size:12px;color:#6B6B6B}.bk .od{margin-left:auto;font:700 18px var(--f-body);color:var(--gold)}.bk .tbd{font-size:14px;color:#6B6B6B;padding-left:22px}
    .bk .rh{position:absolute;top:0;width:330px;text-align:center}.bk .rh b{display:block;font:italic 700 24px var(--f-title);color:var(--gold-deep)}
    .bk .rh span{font:700 11px var(--f-body);letter-spacing:.14em;color:var(--gold);text-transform:uppercase}</style>
  <div class="bk-wrap"><div class="bk">
    <svg class="l" width="1080" height="760">${join(330,103,375,183)}${join(330,236,375,249)}${join(330,446,375,561)}${join(330,686,375,627)}${join(705,216,750,395)}${join(705,594,750,461)}</svg>
    ${rounds}
    ${bx(0,68,row(1,' · first-round bye'))}${bx(0,168,row(4)+row(5))}${bx(0,378,row(2)+row(7))}${bx(0,618,row(3)+row(6))}
    ${bx(375,148,row(1)+tbd('Winner of 4 vs 5'))}${bx(375,526,tbd('Winner of 2 vs 7')+tbd('Winner of 3 vs 6'))}
    ${bx(750,360,tbd('Semifinal winner, top half')+tbd('Semifinal winner, bottom half'))}
  </div></div>` + (L ? liveOddsPanelHtml(year) : '');
}
