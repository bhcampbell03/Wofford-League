/* ============ ANALYTICS ADDITIONS: close games, turning points, draft styles, draft-day forecast, conditional search ============ */
// Every section here reads only data already on the site. Ryan Methot (rm2) is left out of every table, like everywhere else.

const QF_OWNERS = () => allOwnerIdsSorted().filter(id=>id!=='rm2');
// Played regular-season games of one year: [{w, a, b, sa, sb}] with real owners on both sides.
function qfRegularGames(year, withRm2){
  const out = [];
  (MATCHUPS[year]||[]).filter(wk=>!wk.playoff).forEach(wk=>wk.g.forEach(([ta,sa,tb,sb])=>{
    const a = ownerForTeam(year,ta), b = ownerForTeam(year,tb);
    if(!a || !b || (!withRm2 && (a==='rm2' || b==='rm2')) || (sa===0 && sb===0)) return;
    out.push({w:wk.w, a, b, sa, sb});
  }));
  return out;
}
const qfYears = () => Object.keys(MATCHUPS).map(Number).filter(y=>qfRegularGames(y).length).sort((a,b)=>a-b);
const qfSignedPct = x => (x>=0?'+':'')+(x*100).toFixed(1)+'%';

/* ---------- close-game record ---------- */
let _qfCloseMargin = 10;
function closeGamesData(margin){
  const by = {}; QF_OWNERS().forEach(o=>{ by[o] = {close:{w:0,l:0}, other:{w:0,l:0}, seasons:{}}; });
  qfYears().forEach(y=>qfRegularGames(y).forEach(g=>{
    const close = Math.abs(g.sa-g.sb) <= margin;
    [[g.a,g.sa,g.sb],[g.b,g.sb,g.sa]].forEach(([o,pf,pa])=>{
      const r = by[o]; if(!r || pf===pa) return;
      const bucket = close ? r.close : r.other, win = pf>pa; if(win) bucket.w++; else bucket.l++;
      if(close){ const s = r.seasons[y] || (r.seasons[y] = {w:0,l:0}); if(win) s.w++; else s.l++; }
    });
  }));
  return by;
}
function closeGamesHtml(){
  const margin = _qfCloseMargin, d = closeGamesData(margin), years = qfYears();
  const pct = b => b.w+b.l ? b.w/(b.w+b.l) : null;
  const rows = Object.keys(d).map(o=>({o, r:d[o], pc:pct(d[o].close), po:pct(d[o].other)})).filter(x=>x.r.close.w+x.r.close.l>0)
    .sort((x,y)=>(y.pc-x.pc)||((y.r.close.w+y.r.close.l)-(x.r.close.w+x.r.close.l)));
  const tot = rows.reduce((t,x)=>({w:t.w+x.r.close.w, l:t.l+x.r.close.l}),{w:0,l:0});
  return `<div id="jump-closegames" class="section-title" style="margin-top:32px;">${iconSvg('target')}Close-Game Record <span class="sub">games decided by ${margin} points or fewer</span></div>
  <div class="card" style="padding:12px 16px">
    <div class="chart-toolbar" style="margin-bottom:8px"><label>Decided by <select id="closeMargin" onchange="closeGamesSet(+this.value)">${[3,5,10,15,20].map(n=>`<option value="${n}" ${n===margin?'selected':''}>${n} points or fewer</option>`).join('')}</select></label></div>
    <p class="note" style="margin:0 0 8px">Regular-season games from every season on file. Each game counts once for each side, so the league total is ${tot.w} wins and ${tot.l} losses on ${tot.w} games. Close win % compares an owner's record in these games with every other game; the gap shows who wins the tight ones more than the rest of the season suggests. Season columns show the close-game record that year.</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>Close record</th><th>Close games</th><th>Close win %</th><th>Other games win %</th><th>Gap</th>${years.map(y=>`<th>${y}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(x=>`<tr><td>${currentTeamName(x.o)}</td><td>${x.r.close.w}-${x.r.close.l}</td><td>${x.r.close.w+x.r.close.l}</td><td>${pctFmt(x.pc)}</td><td>${x.po==null?'&mdash;':pctFmt(x.po)}</td><td>${x.po==null?'&mdash;':qfSignedPct(x.pc-x.po)}</td>${years.map(y=>{ const s = x.r.seasons[y]; return `<td>${s?s.w+'-'+s.l:'&mdash;'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>
  </div>`;
}
function closeGamesSet(n){ _qfCloseMargin = n; const el = document.getElementById('jump-closegames'); if(!el) return;
  const tmp = document.createElement('div'); tmp.innerHTML = closeGamesHtml();
  const card = el.nextElementSibling; el.replaceWith(tmp.children[0]); if(card) card.replaceWith(tmp.children[0]); }

/* ---------- turning-point game ---------- */
// Playoff odds after each week from a small simulation: the games left (from the real schedule) are played at each team's points per game so far,
// pulled toward the league mean. Every simulation uses the same random draws for the same game, so differences between weeks are not noise.
function qfRng(seed){ let a = seed>>>0; return ()=>{ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a>>>15, 1|a); t = t + Math.imul(t ^ t>>>7, 61|t) ^ t; return ((t ^ t>>>14)>>>0)/4294967296; }; }
const _qfTurn = {};
function turningPointData(year){
  const key = year+':'+Object.keys(MATCHUPS[year]||{}).length+':'+(MATCHUPS[year]||[]).length; if(_qfTurn[key]) return _qfTurn[key];
  const games = qfRegularGames(year).sort((x,y)=>x.w-y.w); if(games.length<24) return _qfTurn[key] = null;
  const owners = [...new Set(games.flatMap(g=>[g.a,g.b]))], weeks = [...new Set(games.map(g=>g.w))].sort((a,b)=>a-b);
  const spots = (PLAYOFF_QUALIFIERS[year]||[]).length || CURRENT_SEASON_PLAYOFF_SPOTS;
  const lg = games.reduce((t,g)=>t+g.sa+g.sb,0)/(games.length*2);
  const SIMS = 500, rng = qfRng(year*7919), U = games.map(()=>Array.from({length:SIMS},rng));
  // playoff odds of every team after week `wk`; `flip` is the index of one played game whose result is reversed
  const oddsAfter = (wk, flip)=>{
    const base = {}, pf = {}, n = {}; owners.forEach(o=>{ base[o] = 0; pf[o] = 0; n[o] = 0; });
    const left = [];
    games.forEach((g,i)=>{
      if(g.w>wk){ left.push([g,i]); return; }
      const aWon = i===flip ? g.sb>g.sa : g.sa>g.sb;   // a flipped game keeps its scores and gives the win to the other side
      if(g.sa!==g.sb){ if(aWon) base[g.a]++; else base[g.b]++; } pf[g.a] += g.sa; pf[g.b] += g.sb; n[g.a]++; n[g.b]++; });
    const mean = {}; owners.forEach(o=>{ mean[o] = (pf[o]+3*lg)/(n[o]+3); });
    const hit = {}; owners.forEach(o=>{ hit[o] = 0; });
    for(let s=0;s<SIMS;s++){
      const w = Object.assign({}, base), p = Object.assign({}, pf);
      left.forEach(([g,i])=>{ const pw = projPhi((mean[g.a]-mean[g.b])/24); w[U[i][s] < pw ? g.a : g.b]++; p[g.a] += mean[g.a]; p[g.b] += mean[g.b]; });
      owners.slice().sort((a,b)=>(w[b]-w[a])||(p[b]-p[a])).slice(0,spots).forEach(o=>{ hit[o]++; });
    }
    const out = {}; owners.forEach(o=>{ out[o] = hit[o]/SIMS; }); return out;
  };
  // leverage of each game: each side's odds after its week with the real result, against the odds had the result been reversed
  const rows = [], real = {}; weeks.forEach(w=>{ real[w] = oddsAfter(w, -1); });
  const startOdds = oddsAfter(0, -1);
  games.forEach((g,i)=>{ if(g.w<3 || g.sa===g.sb) return;
    const flip = oddsAfter(g.w, i), cur = real[g.w], prev = real[weeks[weeks.indexOf(g.w)-1]] || startOdds, win = g.sa>g.sb ? g.a : g.b, lose = win===g.a ? g.b : g.a;
    rows.push({w:g.w, a:g.a, b:g.b, sa:g.sa, sb:g.sb, win, lose, dw:cur[win]-flip[win], dl:cur[lose]-flip[lose], ow:prev[win], ol:prev[lose], nw:cur[win], nl:cur[lose]}); });
  const made = new Set(PLAYOFF_QUALIFIERS[year]||[]);
  rows.forEach(r=>{ r.swing = Math.max(Math.abs(r.dw), Math.abs(r.dl)); });
  const seen = new Set(), top = rows.slice().sort((x,y)=>y.swing-x.swing).filter(r=>{ if(seen.has(r.w)) return false; seen.add(r.w); return true; });
  return _qfTurn[key] = {year, spots, top:top.slice(0,3), made, final:real[weeks[weeks.length-1]]};
}
function turningPointHtml(){
  return `<div id="jump-turning" class="section-title" style="margin-top:32px;">${iconSvg('timeline')}Turning-Point Games <span class="sub">the games that moved playoff odds the most each season</span></div>
  <div class="card" style="padding:12px 16px"><div id="turningBody"><p class="note" style="margin:0 0 8px">Runs a few thousand season simulations, so it loads when asked (a couple of seconds).</p><button type="button" class="toggle-btn" onclick="turningPointRun()">Find the turning points</button></div></div>`;
}
function turningPointRun(){
  const box = document.getElementById('turningBody'); if(!box) return;
  box.innerHTML = '<p class="note">Simulating&hellip;</p>';
  setTimeout(()=>{ box.innerHTML = turningPointInner(); if(typeof sbAttach==='function') box.querySelectorAll('table').forEach(sbAttach); }, 30);
}
function turningPointInner(){
  const years = qfYears(), rows = years.map(y=>{ try{ return turningPointData(y); }catch(e){ return null; } }).filter(Boolean);
  if(!rows.length) return '<p class="note">No season has enough games yet.</p>';
  const name = o=>currentTeamName(o), p0 = x=>Math.round(x*100)+'%', d0 = x=>(x>=0?'+':'')+Math.round(x*100);
  const body = rows.map(t=>t.top.map((r,i)=>`<tr>${i===0?`<td rowspan="${t.top.length}"><b>${t.year}</b></td>`:''}<td>Week ${r.w}</td><td>${name(r.win)} beat ${name(r.lose)} ${fm1(Math.max(r.sa,r.sb))}&ndash;${fm1(Math.min(r.sa,r.sb))}</td><td>${name(r.win)}: ${p0(r.ow)} before, ${p0(r.nw)} after (the win was worth ${d0(r.dw)} points)</td><td>${name(r.lose)}: ${p0(r.ol)} before, ${p0(r.nl)} after (the loss cost ${Math.abs(Math.round(r.dl*100))} points)</td></tr>`).join('')).join('');
  return `
    <p class="note" style="margin:0 0 8px">After every week of each season, a simulation plays out the rest of the real schedule 500 times, scoring each team at its points per game so far (pulled toward the league average), and counts how often each team makes the field. A game's swing compares each side's odds after its week with the odds if that one result had been reversed, so only that game is measured. The three biggest swings of each season, one per week, are listed; the first is that season's turning point. Odds before the week and after it are shown for both sides, with the points of odds the game itself moved. Weeks 1 and 2 are skipped because every team starts near even. The field is the size that season's playoffs had, picked by wins then points for, which can differ from the real field in years when division winners were guaranteed a spot. Games against Ryan Methot's team are left out, so some records are a game or two short.</p>
    <div class="table-wrap"><table class="no-sort"><thead><tr><th>Season</th><th>Week</th><th>Game</th><th>Winner's playoff odds</th><th>Loser's playoff odds</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

/* ---------- draft strategy styles ---------- */
// Style from the first rounds of the draft: early QB or TE (rounds 1-4), then the running-back and wide-receiver counts in rounds 1-4.
function draftStyleOf(picks){
  const early = picks.filter(p=>p.round<=4), cnt = pos=>early.filter(p=>p.position===pos).length;
  if(early.some(p=>p.position==='QB')) return 'Early QB';
  if(early.some(p=>p.position==='TE')) return 'Early TE';
  if(!picks.filter(p=>p.round<=5).some(p=>p.position==='RB')) return 'Zero RB';
  if(cnt('RB')>=3) return 'RB heavy';
  if(cnt('WR')>=3) return 'WR heavy';
  return 'Balanced';
}
function draftStyleRows(){
  const rows = [];
  Object.keys(DRAFTS).map(Number).sort().forEach(y=>{
    const d = DRAFTS[y]; if(!d || !d.picks || d.picks.length<60) return;
    const finish = {}, madeSet = new Set(PLAYOFF_QUALIFIERS[y]||[]);
    if(SEASONS[y]) SEASONS[y].forEach(t=>{ finish[t.owner] = t.rank; });
    else { const st = computeCurrentStandings(y).filter(r=>r.owner!=='rm2').sort((a,b)=>(b.w-a.w)||(b.pf-a.pf)); if(!st.some(r=>r.w+r.l>0)) return; st.forEach((r,i)=>{ finish[r.owner] = i+1; }); }
    QF_OWNERS().forEach(o=>{ const picks = d.picks.filter(p=>p.teamOwner===o); if(picks.length<5 || finish[o]==null) return;
      rows.push({year:y, owner:o, style:draftStyleOf(picks), finish:finish[o], champ:finish[o]===1 && !!SEASONS[y], playoffs:SEASONS[y] ? madeSet.has(o) : null, live:!SEASONS[y]}); });
  });
  return rows;
}
function draftStylesHtml(){
  const rows = draftStyleRows(); if(!rows.length) return '';
  const styles = [...new Set(rows.map(r=>r.style))];
  const sum = styles.map(s=>{ const a = rows.filter(r=>r.style===s), fin = a.filter(r=>r.playoffs!=null);
    return {s, n:a.length, avg:a.reduce((t,r)=>t+r.finish,0)/a.length, titles:a.filter(r=>r.champ).length, po:fin.length?fin.filter(r=>r.playoffs).length/fin.length:null}; }).sort((x,y)=>x.avg-y.avg);
  const live = rows.some(r=>r.live);
  return `<div id="jump-draftstyles" class="section-title" style="margin-top:32px;">${iconSvg('draft')}Draft Strategy Styles <span class="sub">how each team drafted and where it finished</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Each draft is labeled from the first rounds. Early QB or Early TE means one was taken in rounds 1&ndash;4. Zero RB means no running back through round 5. RB heavy and WR heavy mean three or more of that position in rounds 1&ndash;4. Anything else is Balanced; the labels are checked in that order, so a draft with an early QB is Early QB whatever else it did. Finish is the final standing (1 is the champion)${live?', and the current season uses its standing so far':''}. With ${rows.length} drafts split across ${styles.length} styles, the groups are small, so treat gaps of a place or two as noise.</p>
    <div class="table-wrap"><table><thead><tr><th>Style</th><th>Drafts</th><th>Average finish</th><th>Titles</th><th>Made playoffs</th></tr></thead><tbody>
    ${sum.map(x=>`<tr><td>${x.s}</td><td>${x.n}</td><td>${x.avg.toFixed(1)}</td><td>${x.titles}</td><td>${x.po==null?'&mdash;':pctFmt(x.po)}</td></tr>`).join('')}
    </tbody></table></div>
    <details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px">Every draft</summary><div class="table-wrap"><table><thead><tr><th>Season</th><th>Team</th><th>Style</th><th>Finish</th></tr></thead><tbody>
    ${rows.slice().sort((a,b)=>b.year-a.year||a.finish-b.finish).map(r=>`<tr><td>${r.year}</td><td>${currentTeamName(r.owner)}</td><td>${r.style}</td><td>${r.finish}${r.champ?' (champion)':''}${r.live?'*':''}</td></tr>`).join('')}
    </tbody></table></div></details>
  </div>`;
}

/* ---------- draft-day forecast vs finish ---------- */
// Expected points per game for a drafted player, from where his position's ADP ranked him (average PPG of every drafted player at that position and ADP rank, all seasons).
function draftForecastCurve(){
  const buckets = {}, all = [];
  Object.keys(ADP_FP||{}).map(Number).forEach(y=>{ const rows = adpValueRows(y); if(!rows) return;
    rows.forEach(r=>{ if(!r.g) return; const b = Math.ceil(r.posAdp/4); const k = r.pos+':'+b; (buckets[k] = buckets[k]||[]).push(r.pts/r.g); all.push([r.pos, r.posAdp, r.pts/r.g]); }); });
  return pos=>rank=>{ const b = Math.ceil(rank/4); for(const k of [pos+':'+b, pos+':'+(b-1), pos+':'+(b+1)]){ const a = buckets[k]; if(a && a.length>=3) return a.reduce((t,x)=>t+x,0)/a.length; } return null; };
}
const QF_SLOTS = {QB:1, RB:2, WR:2, TE:1};
function draftForecastRows(){
  const curve = draftForecastCurve(), out = [];
  Object.keys(ADP_FP||{}).map(Number).sort().forEach(y=>{
    const rows = adpValueRows(y); if(!rows || !rows.length) return;
    const finish = {};
    if(SEASONS[y]) SEASONS[y].forEach(t=>{ finish[t.owner] = t.rank; });
    else { const st = computeCurrentStandings(y).filter(r=>r.owner!=='rm2').sort((a,b)=>(b.w-a.w)||(b.pf-a.pf)); if(!st.some(r=>r.w+r.l>0)) return; st.forEach((r,i)=>{ finish[r.owner] = i+1; }); }
    const team = {};
    QF_OWNERS().forEach(o=>{
      const mine = rows.filter(r=>r.owner===o).map(r=>({pos:r.pos, e:curve(r.pos)(r.posAdp)})).filter(r=>r.e!=null).sort((a,b)=>b.e-a.e);
      if(mine.length<6) return;
      const used = new Set(); let tot = 0;
      Object.keys(QF_SLOTS).forEach(pos=>{ mine.filter(r=>r.pos===pos).slice(0,QF_SLOTS[pos]).forEach(r=>{ used.add(r); tot += r.e; }); });
      const flex = mine.filter(r=>!used.has(r) && ['RB','WR','TE'].includes(r.pos))[0]; if(flex) tot += flex.e;
      team[o] = tot;
    });
    const ord = Object.keys(team).sort((a,b)=>team[b]-team[a]);
    ord.forEach((o,i)=>{ if(finish[o]!=null) out.push({year:y, owner:o, score:team[o], fRank:i+1, finish:finish[o], n:ord.length, live:!SEASONS[y]}); });
  });
  return out;
}
function draftForecastHtml(){
  const rows = draftForecastRows(); if(rows.length<12) return '';
  const mx = rows.reduce((t,r)=>t+r.fRank,0)/rows.length, my = rows.reduce((t,r)=>t+r.finish,0)/rows.length;
  const sxy = rows.reduce((t,r)=>t+(r.fRank-mx)*(r.finish-my),0), sxx = rows.reduce((t,r)=>t+(r.fRank-mx)**2,0), syy = rows.reduce((t,r)=>t+(r.finish-my)**2,0);
  const corr = sxx&&syy ? sxy/Math.sqrt(sxx*syy) : 0, yrs = [...new Set(rows.map(r=>r.year))];
  const byTeam = {}; rows.forEach(r=>{ const o = byTeam[r.owner] || (byTeam[r.owner] = {n:0, d:0}); o.n++; o.d += r.fRank-r.finish; });
  const teams = Object.keys(byTeam).map(o=>({o, n:byTeam[o].n, d:byTeam[o].d/byTeam[o].n})).sort((a,b)=>b.d-a.d);
  const hit = rows.slice().sort((a,b)=>(b.fRank-b.finish)-(a.fRank-a.finish)).slice(0,6), bust = rows.slice().sort((a,b)=>(a.fRank-a.finish)-(b.fRank-b.finish)).slice(0,6);
  const tr = r=>`<tr><td>${r.year}</td><td>${currentTeamName(r.owner)}</td><td>${r.fRank}</td><td>${r.finish}${r.live?'*':''}</td><td>${r.fRank-r.finish>=0?'+':''}${r.fRank-r.finish}</td></tr>`;
  const head = '<thead><tr><th>Season</th><th>Team</th><th>Draft-day rank</th><th>Final finish</th><th>Places gained</th></tr></thead>';
  return `<div id="jump-draftforecast" class="section-title" style="margin-top:32px;">${iconSvg('draft')}Draft-Day Forecast vs Finish <span class="sub">how well the draft predicted the standings</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">On draft day each pick is valued at what players at his position and ADP rank have averaged per game across the league's drafts. A team's forecast adds the best QB, two RBs, two WRs, a TE and a flex from its picks. Teams are ranked by that total within each season (${yrs.join(', ')}), then set against where they finished. The correlation between the two ranks is <b>${corr.toFixed(2)}</b> over ${rows.length} team-seasons (1.00 means the draft-day order was the final order). The curve is built from the same drafts it grades, so it flatters the early years a little. Places gained is forecast rank minus finish: positive means the team beat its draft.${rows.some(r=>r.live)?' The current season uses its standing so far (*).':''}</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>Seasons</th><th>Average places gained</th></tr></thead><tbody>${teams.map(t=>`<tr><td>${currentTeamName(t.o)}</td><td>${t.n}</td><td>${t.d>=0?'+':''}${t.d.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin:14px 0 6px">Biggest beats of the draft-day forecast</h3><div class="table-wrap"><table class="table-compact no-sort">${head}<tbody>${hit.map(tr).join('')}</tbody></table></div>
    <h3 style="margin:14px 0 6px">Biggest letdowns</h3><div class="table-wrap"><table class="table-compact no-sort">${head}<tbody>${bust.map(tr).join('')}</tbody></table></div>
  </div>`;
}

/* ---------- conditional search over team-seasons and player-seasons ---------- */
const CS_TEAM_FIELDS = [
  ['year','Season','n'],['wins','Wins','n'],['losses','Losses','n'],['ppg','Points for per game','n'],['papg','Points against per game','n'],['pf','Points for','n'],['pa','Points against','n'],
  ['finish','Final finish','n'],['playoffs','Made playoffs (yes or no)','b'],['title','Won the title (yes or no)','b'],['grade','Team grade score','n'],['team','Team name contains','s']
];
const CS_PLAYER_FIELDS = [
  ['year','Season','n'],['pos','Position','s'],['pts','Points started','n'],['ppg','Points per game started','n'],['starts','Games started','n'],['games','Games rostered','n'],['age','Age (on September 1)','n'],['name','Player name contains','s'],['owner','Team that started him most','s']
];
let _csTeamRows = null, _csPlayerRows = null, _csMode = 'team';
function csTeamRows(){
  if(_csTeamRows) return _csTeamRows;
  return _csTeamRows = computeSeasonGrades(false).filter(r=>r.owner!=='rm2').map(r=>{
    const g = Math.max(1, qfRegularGames(r.year).filter(x=>x.a===r.owner||x.b===r.owner).length)||1;
    return {key:r.owner+'|'+r.year, owner:r.owner, year:r.year, team:currentTeamName(r.owner), wins:r.w, losses:r.l, pf:r.pf, pa:r.pa, ppg:r.pf/g, papg:r.pa/g,
      finish:typeof r.rank==='number'?r.rank:null, playoffs:r.madePlayoffs?'yes':'no', title:(r.titles>0 && r.rank===1)?'yes':'no', grade:r.grade, prov:!!r.prov};
  });
}
function csPlayerRows(){
  if(_csPlayerRows) return _csPlayerRows;
  const rows = [];
  Object.keys(PLAYER_SCORES).map(Number).forEach(y=>{
    const idx = {};
    Object.keys(PLAYER_SCORES[y]).forEach(w=>{ const teams = PLAYER_SCORES[y][w];
      Object.keys(teams).forEach(t=>(teams[t]||[]).forEach(p=>{
        const k = p.name+'|'+p.pos, o = idx[k] || (idx[k] = {name:p.name, pos:p.pos, pts:0, starts:0, games:0, own:{}});
        o.games++; if(!p.bench){ o.pts += p.pts||0; o.starts++; const ow = ownerForTeam(y,t) || t; o.own[ow] = (o.own[ow]||0)+1; } })); });
    Object.keys(idx).forEach(k=>{ const o = idx[k]; if(!o.starts) return;
      const top = Object.keys(o.own).sort((a,b)=>o.own[b]-o.own[a])[0], b = (typeof PLAYER_BIRTHS!=='undefined' && PLAYER_BIRTHS[k]) || null;
      rows.push({key:k+'|'+y, name:o.name, pos:o.pos, year:y, pts:o.pts, starts:o.starts, games:o.games, ppg:o.pts/o.starts, owner:top, age:b ? Math.floor((Date.parse(y+'-09-01')-Date.parse(b))/31557600000*10)/10 : null}); });
  });
  return _csPlayerRows = rows;
}
let _csConds = [{f:'ppg',op:'>=',v:''}];
function csFields(){ return _csMode==='team' ? CS_TEAM_FIELDS : CS_PLAYER_FIELDS; }
function condSearchHtml(){
  const f = csFields(), ops = ['>=','<=','>','<','='];
  const row = (c,i)=>`<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0">
      <select onchange="csSet(${i},'f',this.value)">${f.map(x=>`<option value="${x[0]}" ${x[0]===c.f?'selected':''}>${x[1]}</option>`).join('')}</select>
      <select onchange="csSet(${i},'op',this.value)">${ops.map(o=>`<option ${o===c.op?'selected':''}>${o}</option>`).join('')}</select>
      <input type="text" value="${String(c.v).replace(/"/g,'&quot;')}" placeholder="value" size="10" oninput="csSet(${i},'v',this.value)" onkeydown="if(event.key==='Enter')csRun()">
      <button type="button" class="toggle-btn" onclick="csRemove(${i})" aria-label="Remove condition">Remove</button></div>`;
  return `<div id="jump-condsearch" class="section-title" style="margin-top:32px;">${iconSvg('target')}Conditional Search <span class="sub">find team-seasons or player-seasons that meet every condition</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Pick what to search, add conditions, and every row that meets all of them comes back, linked to its team or player page. For text fields (position, team, player, owner) the condition is a contains match whatever symbol is chosen; yes or no fields take <i>yes</i> or <i>no</i>. Player-seasons count started games only and include every season on file; age needs a public birth date, so a few players have none.</p>
    <div class="chart-toolbar" style="margin-bottom:6px"><label>Search <select id="csMode" onchange="csMode(this.value)"><option value="team" ${_csMode==='team'?'selected':''}>Team-seasons</option><option value="player" ${_csMode==='player'?'selected':''}>Player-seasons</option></select></label></div>
    <div id="csRows">${_csConds.map(row).join('')}</div>
    <div style="margin:6px 0"><button type="button" class="toggle-btn" onclick="csAdd()">Add condition</button> <button type="button" class="toggle-btn" onclick="csRun()">Search</button></div>
    <div id="csResult"></div>
  </div>`;
}
function csRefreshRows(){ const el = document.getElementById('jump-condsearch'); if(!el) return; const tmp = document.createElement('div'); tmp.innerHTML = condSearchHtml(); const box = tmp.querySelector('#csRows'), old = document.getElementById('csRows'); if(old&&box) old.innerHTML = box.innerHTML; }
function csSet(i,k,v){ if(_csConds[i]) _csConds[i][k] = v; if(k==='f') csRefreshRows(); }
function csAdd(){ _csConds.push({f:csFields()[0][0],op:'>=',v:''}); csRefreshRows(); }
function csRemove(i){ _csConds.splice(i,1); if(!_csConds.length) _csConds.push({f:csFields()[0][0],op:'>=',v:''}); csRefreshRows(); }
function csMode(m){ _csMode = m; _csConds = [{f:csFields().find(x=>x[2]==='n'&&x[0]!=='year')[0],op:'>=',v:''}]; csRefreshRows(); const r = document.getElementById('csResult'); if(r) r.innerHTML = ''; }
function csMatch(row, c){
  const def = csFields().find(x=>x[0]===c.f); if(!def || String(c.v).trim()==='') return true;
  const a = row[c.f];
  if(def[2]==='s' || def[2]==='b') return a!=null && String(a).toLowerCase().includes(String(c.v).trim().toLowerCase());
  const v = parseFloat(c.v); if(isNaN(v)) return true; if(a==null) return false;
  return c.op==='>=' ? a>=v : c.op==='<=' ? a<=v : c.op==='>' ? a>v : c.op==='<' ? a<v : Math.abs(a-v)<1e-9;
}
function csRun(){
  const out = document.getElementById('csResult'); if(!out) return;
  const rows = (_csMode==='team' ? csTeamRows() : csPlayerRows()).filter(r=>_csConds.every(c=>csMatch(r,c)));
  const limit = 200, shown = rows.slice(0,limit), f = n=>n==null?'&mdash;':n.toFixed(1);
  const summary = `<p class="note" style="margin:8px 0">${rows.length} match${rows.length===1?'':'es'}${rows.length>limit?`; the first ${limit} are shown`:''}. Click a column heading to sort.</p>`;
  if(!rows.length){ out.innerHTML = summary; return; }
  out.innerHTML = summary + (_csMode==='team'
    ? `<div class="table-wrap"><table><thead><tr><th>Season</th><th>Team</th><th>Record</th><th>Points for per game</th><th>Points against per game</th><th>Final finish</th><th>Made playoffs</th><th>Team grade score</th></tr></thead><tbody>${shown.map(r=>`<tr><td>${r.year}${r.prov?'*':''}</td><td><a href="#" onclick="goToTeamReport('${r.owner}');return false;">${currentTeamName(r.owner)}</a></td><td>${r.wins}-${r.losses}</td><td>${f(r.ppg)}</td><td>${f(r.papg)}</td><td>${r.finish==null?'&mdash;':r.finish}</td><td>${r.playoffs}</td><td>${f(r.grade)}</td></tr>`).join('')}</tbody></table></div>`
    : `<div class="table-wrap"><table><thead><tr><th>Season</th><th>Player</th><th>Position</th><th>Points started</th><th>Points per game started</th><th>Games started</th><th>Games rostered</th><th>Age</th><th>Team that started him most</th></tr></thead><tbody>${shown.map(r=>`<tr><td>${r.year}</td><td>${plLink(r.name,r.pos)}</td><td>${r.pos}</td><td>${f(r.pts)}</td><td>${f(r.ppg)}</td><td>${r.starts}</td><td>${r.games}</td><td>${r.age==null?'&mdash;':r.age.toFixed(1)}</td><td>${currentTeamName(r.owner)}</td></tr>`).join('')}</tbody></table></div>`);
  if(typeof sbAttachAll==='function') sbAttachAll(out);
}
