/* ============ MATCHUP CENTER: the games on deck, with history, model odds, key players and what is at stake ============ */
// Returns {year, label, kind:'reg'|'playoff', games:[{a,b,week,pa,projA,projB,seedA,seedB,stake,state,sa,sb}]} or null.
// Game-time weather and how much it moves each lineup, from the study's position effects (a forecast until kickoff).
function wxLine(g, year){
  const tid = (g.rowsA.concat(g.rowsB).find(r=>r.tid)||{}).tid, w = tid ? projGameWx(year, g.week, tid) : null; if(!w) return '';
  const mv = rows => rows.reduce((a,r)=>a+((r.layers&&r.layers.weather)||0),0), a = mv(g.rowsA), b = mv(g.rowsB), f = n=>(n>=0?'+':'')+n.toFixed(1);
  return `<div style="font-size:12px;color:var(--muted);margin-top:2px">Weather: ${projWxText(w)}${Math.abs(a)+Math.abs(b)>=0.05?` &middot; moves ${currentTeamName(g.a)} ${f(a)} and ${currentTeamName(g.b)} ${f(b)} points`:''}.</div>`;
}
function matchupSlate(year){
  const sched = FULL_SCHEDULE[year] || [], regWeeks = sched.filter(w=>!w.playoff).map(w=>w.w);
  if(!regWeeks.length) return null;
  const lastReg = Math.max(...regWeeks), played = (MATCHUPS[year]||[]).filter(w=>w.g.some(g=>g[1]>0||g[3]>0)).map(w=>w.w);
  const nextReg = regWeeks.filter(w=>!played.includes(w)).sort((a,b)=>a-b)[0];
  const magic = computeMagicNumbers(year), st = {}; computeCurrentStandings(year).forEach((r,i)=>{ st[r.owner] = Object.assign({rank:i+1}, r); });
  if(nextReg){
    const games = (projWeek(year, nextReg)||[]).map(g=>({a:g.a, b:g.b, week:nextReg, pa:g.pa, projA:g.projA, projB:g.projB, rowsA:g.rowsA, rowsB:g.rowsB,
      stake: stakeText(g.a, g.b, magic, st), state:'pre'}));
    return {year, kind:'reg', label:`Week ${nextReg}`, games};
  }
  const q = motionSeeds(year); if(!q) return null;
  const first = lastReg+1, seed = o=>q.indexOf(o)+1, w = p=>p.res.winner;
  const pair = (a,b,r)=>{ const hi = q.indexOf(a)<q.indexOf(b), A = hi?a:b, B = hi?b:a; return {A,B,r,res:motionPair(year,A,B,r,first)}; };
  const p45 = pair(q[3],q[4],0), p27 = pair(q[1],q[6],0), p36 = pair(q[2],q[5],0);
  const s1 = w(p45) ? pair(q[0],w(p45),1) : null, s2 = (w(p27)&&w(p36)) ? pair(w(p27),w(p36),1) : null;
  const fin = (s1&&s2&&w(s1)&&w(s2)) ? pair(w(s1),w(s2),2) : null;
  const rounds = [["Wild Card", [p45,p27,p36], g=>`Winner advances to the semifinal; the loser's season ends.`],
                  ["Semifinal", [s1,s2].filter(Boolean), g=>`Winner plays for the title.`],
                  ["Championship", fin?[fin]:[], g=>`Winner is the ${year} champion.`]];
  for(let i=0;i<3;i++){
    const [name, list, why] = rounds[i], open = list.filter(p=>p.res.state!=='final');
    if(!list.length || !open.length) continue;
    return {year, kind:'playoff', label:name, games: list.map(p=>{
      const A = projTeamCached(year, first+i, p.A), B = projTeamCached(year, first+i, p.B);
      return {a:p.A, b:p.B, week:first+i, pa:p.res.pa==null?0.5:p.res.pa, projA:A.proj, projB:B.proj, rowsA:A.rows, rowsB:B.rows, seedA:seed(p.A), seedB:seed(p.B),
        stake: why(), state:p.res.state, sa:p.res.sa, sb:p.res.sb}; })};
  }
  return null;
}
function stakeText(a, b, magic, st){
  const note = o=>{ const m = magic[o], r = st[o]; if(!m||!r) return ''; const nm = currentTeamName(o);
    if(m.status==='in') return m.clinched ? `${nm} have clinched a playoff spot.` : `${nm} are in the field; ${m.value} more win${m.value===1?'':'s'} (or a rival loss) clinches.`;
    return m.eliminated ? `${nm} are eliminated.` : `${nm} are outside the field and need ${m.value} win${m.value===1?'':'s'} to stay alive.`; };
  const both = [note(a), note(b)].filter(Boolean).join(' ');
  return both || 'Regular-season game.';
}
function mcHistory(a, b){
  const h = h2hRecord(a,b), games = allGames().filter(g=>(g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a)).filter(g=>typeof g.sA==='number'&&(g.sA>0||g.sB>0));
  games.sort((x,y)=>y.year-x.year||y.week-x.week);
  const last = games[0], n = games.length;
  const lastTxt = last ? (()=>{ const mine = last.oA===a ? [last.sA,last.sB] : [last.sB,last.sA]; const wn = mine[0]===mine[1]?null:(mine[0]>mine[1]?a:b);
    return `${last.year} week ${last.week}: ${wn?currentTeamName(wn)+' won':'tied'} ${Math.max(...mine).toFixed(1)}&ndash;${Math.min(...mine).toFixed(1)}`; })() : 'Have not met yet.';
  const playoff = games.filter(g=>g.playoff).length;
  return {h, n, lastTxt, playoff, avg: n ? (h.aPts-h.bPts)/n : 0};
}
function matchupCenterHtml(year){
  const S = matchupSlate(year); if(!S || !S.games.length) return '';
  const top = rows=>(rows||[]).slice().sort((x,y)=>y.proj-x.proj).slice(0,3).map(r=>`${r.name} <span class="note" style="margin:0">${r.pos} ${fm1(r.proj)}</span>`).join(', ');
  const rows = S.games.map(g=>{
    const H = mcHistory(g.a,g.b), pa = g.pa;
    const seed = s=>s?`<span class="note" style="margin:0">#${s}</span> `:'';
    const done = g.state==='final' ? ` &middot; final ${fm1(g.sa)}&ndash;${fm1(g.sb)}` : g.state==='live' ? ` &middot; live ${fm1(g.sa)}&ndash;${fm1(g.sb)}` : '';
    const series = H.n ? `${H.h.aWins===H.h.bWins ? `Series tied ${H.h.aWins}&ndash;${H.h.bWins}` : `${currentTeamName(H.h.aWins>H.h.bWins?g.a:g.b)} lead ${Math.max(H.h.aWins,H.h.bWins)}&ndash;${Math.min(H.h.aWins,H.h.bWins)}`}, last ${H.lastTxt}` : 'First meeting';
    return `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
      <div style="display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center">
        <div style="flex:1 1 280px;font-size:15px">${seed(g.seedA)}<b>${currentTeamName(g.a)}</b> <span style="color:var(--muted)">vs</span> ${seed(g.seedB)}<b>${currentTeamName(g.b)}</b><span style="font-size:12px;color:var(--muted)"> &middot; proj ${fm1(g.projA)}&ndash;${fm1(g.projB)}${done}</span></div>
        <div style="flex:0 0 190px"><div style="display:flex;height:8px;background:var(--line)"><div style="width:${pa*100}%;background:var(--gold)"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:1px"><span>${pct0(pa)}</span><span>${pct0(1-pa)}</span></div></div>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-top:2px">${g.stake} ${series}.</div>${wxLine(g, S.year)}
      <details style="font-size:12px;margin-top:2px"><summary style="cursor:pointer;color:var(--muted)">Players to watch</summary>
        <div style="margin-top:3px"><b>${currentTeamName(g.a)}:</b> ${top(g.rowsA)}<br><b>${currentTeamName(g.b)}:</b> ${top(g.rowsB)}</div></details>
    </div>`; }).join('');
  return `<div id="jump-matchups" class="section-title" style="margin-top:24px;">${iconSvg('standings')}Matchup Center <span class="sub">${S.label}${S.kind==='playoff'?' &middot; playoffs':''} &middot; model win chance</span></div>${asOfHtml()}<div class="card" style="padding:4px 16px">${rows}</div>`;
}
