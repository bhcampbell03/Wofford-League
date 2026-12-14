/* ============ PAGE: PLAYOFFS (appears only once a playoff spot can be clinched) ============ */
// The page is hidden until it matters: a team has already clinched, a team is within reach of
// clinching before the regular season ends (a week can move a magic number by up to 2: the team
// wins and the bubble team loses), or real playoff games exist.
function playoffPageVisible(){
  try{
    const years = Object.keys(MATCHUPS).map(Number); if(!years.length) return false;
    const year = Math.max(...years);
    if((MATCHUPS[year]||[]).some(w=>w.playoff)) return true;
    const reg = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).length;
    const played = (MATCHUPS[year]||[]).filter(w=>!w.playoff).length;
    const left = Math.max(0, reg-played);
    const mg = computeMagicNumbers(year);
    return Object.values(mg).some(m=>m.status==='in' && (m.clinched || m.value <= 2*left));
  }catch(e){ return false; }
}
function renderClinchTableHtml(year){
  const st = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const pic = playoffPictureFor(st), mg = computeMagicNumbers(year);
  const rec = {}; st.forEach(r=>{ rec[r.owner]=r; });
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const label = id=>{ const m = mg[id]; if(!m) return ''; 
    if(m.status==='in') return m.clinched ? '<b style="color:var(--green)">Clinched</b>' : `In position &middot; magic number ${m.value}`;
    return m.eliminated ? '<b style="color:var(--red)">Eliminated</b>' : `Out &middot; needs help, ${m.value} win${m.value===1?'':'s'} of margin`; };
  return `<table><thead><tr><th>Seed</th><th class="team-col">Team</th><th class="num-cell">W-L</th><th class="num-cell" data-tip="Points for. Breaks ties in seeding.">PF</th><th>Division</th><th>Status</th></tr></thead><tbody>
    ${pic.order.map((id,i)=>{ const r = rec[id]; if(!r) return '';
      return `${i===spots?`<tr><td colspan="6" style="border-top:2px dashed var(--line);padding:2px 0;font-size:9px;font-weight:700;letter-spacing:.08em;color:var(--muted);text-transform:uppercase">Playoff line &middot; top ${spots}</td></tr>`:''}
      <tr><td>${i<spots?i+1:'&ndash;'}</td><td class="team-name">${currentTeamName(id)}</td><td class="num-cell">${r.w}-${r.l}</td><td class="num-cell">${r.pf.toFixed(1)}</td><td>${pic.leaders[id]?`<span title="Division leaders take the top seeds">${pic.leaders[id]} leader</span>`:''}</td><td>${label(id)}</td></tr>`; }).join('')}
  </tbody></table>`;
}
// Groups of teams level on wins around the playoff cutoff, with who the PF tiebreaker favors.
function renderTiebreakerLiveHtml(year){
  const st = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const pic = playoffPictureFor(st), spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const rec = {}; st.forEach(r=>{ rec[r.owner]=r; });
  const byW = {}; pic.order.forEach((id,i)=>{ (byW[rec[id].w] = byW[rec[id].w]||[]).push({id,i}); });
  const ties = Object.values(byW).filter(g=>g.length>1 && g.some(x=>x.i<spots) && g.some(x=>x.i>=spots));
  if(!ties.length) return `<p class="note">No team outside the field is level on wins with a team inside it right now, so the tiebreaker is not deciding anything today.</p>`;
  return ties.map(g=>`<div class="tb-live"><b>${rec[g[0].id].w}-${rec[g[0].id].l} cutoff tie.</b> ${g.map(x=>`${currentTeamName(x.id)} (${rec[x.id].pf.toFixed(1)} PF, ${x.i<spots?'in':'out'})`).join(' &middot; ')}.
    Total points for decides it, so ${currentTeamName(g.find(x=>x.i>=spots).id)} would need to pass ${currentTeamName(g.filter(x=>x.i<spots).slice(-1)[0].id)} by ${Math.max(0,(rec[g.filter(x=>x.i<spots).slice(-1)[0].id].pf - rec[g.find(x=>x.i>=spots).id].pf)).toFixed(1)} points to take the spot, if records stay level.</div>`).join('');
}
/* ---- Home-field edge: did the +5 bonus matter? Only 2025 on, when it began ---- */
function playoffSeeds(year){
  const q = PLAYOFF_QUALIFIERS[year]||[], rec = {};
  askGames().filter(g=>g.year===year && !g.po).forEach(g=>{ [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([o,pf,pa])=>{ const r = rec[o] = rec[o]||{w:0,pf:0}; if(pf>pa) r.w++; r.pf += pf; }); });
  const order = q.slice().sort((a,b)=>((rec[b]||{w:0}).w-(rec[a]||{w:0}).w)||((rec[b]||{pf:0}).pf-(rec[a]||{pf:0}).pf));
  const seed = {}; order.forEach((o,i)=>seed[o]=i+1); return seed;
}
const HOME_FIELD_START = 2025; // the +5 bonus was added for the 2025 season
function homeFieldEdgeHtml(){
  const rows = [];
  Object.keys(PLAYOFF_QUALIFIERS).map(Number).filter(y=>y>=HOME_FIELD_START).sort((a,b)=>a-b).forEach(y=>{
    let seed; try{ seed = playoffSeeds(y); }catch(e){ return; }
    const path = buildChampionshipPath(y);
    path.rounds.forEach(r=>r.games.forEach(g=>{
      if(!seed[g.oA] || !seed[g.oB] || seed[g.oA]===seed[g.oB]) return;
      const hiA = seed[g.oA] < seed[g.oB];
      const hi = hiA?g.oA:g.oB, lo = hiA?g.oB:g.oA, sh = hiA?g.sA:g.sB, sl = hiA?g.sB:g.sA;
      rows.push({y, round:r.label, hi, lo, sh, sl, hs:seed[hi], ls:seed[lo], m:sh-sl});
    }));
  });
  if(!rows.length) return '';
  const hiWon = rows.filter(r=>r.m>0).length;
  const closeHi = rows.filter(r=>r.m>0 && r.m<5), closeLo = rows.filter(r=>r.m<0 && r.m>-5);
  const nm = id=>currentTeamName(id);
  const body = rows.map(r=>{
    const flag = r.m>0 && r.m<5 ? '<span class="hfe-a">Higher seed won by under 5</span>' : r.m<0 && r.m>-5 ? '<span class="hfe-b">Lower seed won by under 5</span>' : '';
    return `<tr><td>${r.y} ${r.round}</td><td>#${r.hs} ${nm(r.hi)} <span class="note">${r.sh.toFixed(2)}</span></td><td>#${r.ls} ${nm(r.lo)} <span class="note">${r.sl.toFixed(2)}</span></td><td class="num-cell">${r.m>0?'+':''}${r.m.toFixed(2)}</td><td>${flag}</td></tr>`;
  }).join('');
  return `<div id="jump-homefield" class="section-title" style="margin-top:24px">Home-Field Edge <span class="sub">${rows.length} playoff games, ${Math.min(...rows.map(r=>r.y))}&ndash;${Math.max(...rows.map(r=>r.y))}</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="ask-lead">The higher seed won <b>${hiWon} of ${rows.length}</b> bracket games. <b>${closeHi.length}</b> higher-seed win${closeHi.length===1?'':'s'} came by fewer than 5 points, and <b>${closeLo.length}</b> lower-seed win${closeLo.length===1?'':'s'} did.</p>
    <p class="note" style="margin:4px 0 8px">How to read it: seeds here come from regular-season wins, then points for, among that year's qualifiers (division placement is not in the data). Margin is the higher seed's recorded score minus the lower seed's. The data does not say whether the recorded scores already contain the +5. If they do, a higher-seed win by under 5 is a game the bonus decided. If they do not, a lower-seed win by under 5 is a game the bonus would have flipped. Games in either band are flagged, and those two counts are the most the bonus could have changed.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Game</th><th>Higher seed</th><th>Lower seed</th><th class="num-cell">Margin</th><th>Within the bonus</th></tr></thead><tbody>${body}</tbody></table></div>
  </div>`;
}

/* ---- Playoff path calculator: every result of the remaining games, with the tiebreaker each route leans on ---- */
let _ppTeam = null;
function ppGames(year){
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const gs = [];
  (FULL_SCHEDULE[year]||[]).filter(f=>!f.playoff && !played.has(f.w)).forEach(f=>f.g.forEach(([a,b])=>{
    const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b);
    if(oa && ob && oa!=='rm2' && ob!=='rm2') gs.push({w:f.w, a:oa, b:ob});
  }));
  return gs;
}
function playoffPathCalc(year, id){
  const gs = ppGames(year), n = gs.length;
  if(!n || n>14) return null;
  const st = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const base = {}; st.forEach(r=>{ base[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  if(!base[id]) return null;
  const spots = Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, st.length);
  const mine = [], others = [];
  gs.forEach((g,i)=>{ (g.a===id||g.b===id ? mine : others).push(i); });
  const pats = {};
  const rootAll = others.map(()=>[{n:0,g:0},{n:0,g:0}]);
  let tot = {in:0, tb:0, out:0, n:0};
  for(let m=0;m<(1<<n);m++){
    const rec = {}; for(const k in base) rec[k] = {w:base[k].w, l:base[k].l, pf:base[k].pf};
    gs.forEach((g,i)=>{ const aw = (m>>i)&1; rec[aw?g.a:g.b].w++; rec[aw?g.b:g.a].l++; });
    const lo = {}, hi = {}; for(const k in rec){ lo[k] = {...rec[k]}; hi[k] = {...rec[k]}; }
    lo[id].pf -= 1e6; hi[id].pf += 1e6;
    const inLo = selectPlayoffQualifiers(lo, spots).includes(id);
    const inHi = inLo || selectPlayoffQualifiers(hi, spots).includes(id);
    const cls = inLo ? 'in' : inHi ? 'tb' : 'out';
    const key = mine.map(i=>{ const g = gs[i], aw = (m>>i)&1; return ((g.a===id)===!!aw) ? 'W' : 'L'; }).join('');
    const P = pats[key] = pats[key] || {in:0,tb:0,out:0,n:0,rivals:{},root:others.map(()=>[{n:0,s:0},{n:0,s:0}])};
    P[cls]++; P.n++; tot[cls]++; tot.n++;
    const score = cls==='in' ? 1 : cls==='tb' ? 0.5 : 0;
    others.forEach((gi,j)=>{ const b = (m>>gi)&1; P.root[j][b].n++; P.root[j][b].s += score; rootAll[j][b].n++; rootAll[j][b].g += score; });
    if(cls==='tb'){
      for(const k in rec){ if(k!==id && rec[k].w===rec[id].w) P.rivals[k] = (P.rivals[k]||0)+1; }
    }
  }
  const bestRoot = (arr)=>{
    let best = null;
    arr.forEach((pr,j)=>{
      const p1 = pr[1].n ? (pr[1].s!==undefined?pr[1].s:pr[1].g)/pr[1].n : 0, p0 = pr[0].n ? (pr[0].s!==undefined?pr[0].s:pr[0].g)/pr[0].n : 0;
      const d = p1-p0;
      if(!best || Math.abs(d)>Math.abs(best.d)) best = {j, d};
    });
    if(!best || Math.abs(best.d)<0.02) return null;
    const g = gs[others[best.j]];
    return {winner: best.d>0 ? g.a : g.b, loser: best.d>0 ? g.b : g.a, w:g.w, gain:Math.abs(best.d)};
  };
  const rows = Object.keys(pats).sort().reverse().map(key=>{
    const P = pats[key];
    const rv = Object.keys(P.rivals).sort((x,y)=>P.rivals[y]-P.rivals[x])[0] || null;
    return {key, in:P.in/P.n, tb:P.tb/P.n, out:P.out/P.n, rival:rv, root:bestRoot(P.root)};
  });
  return {gs, mine, rows, base, tot:{in:tot.in/tot.n, tb:tot.tb/tot.n, out:tot.out/tot.n}, root:bestRoot(rootAll.map(a=>[{n:a[0].n,s:a[0].g},{n:a[1].n,s:a[1].g}]))};
}
function playoffPathHtml(){
  const year = Math.max(...Object.keys(MATCHUPS).map(Number));
  const gs = ppGames(year);
  if(!gs.length) return '';
  const st = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const ids = st.map(r=>r.owner);
  if(!_ppTeam || !ids.includes(_ppTeam)) _ppTeam = ids[0];
  const nm = currentTeamName;
  const sel = `<select onchange="_ppTeam=this.value;renderPage()">${ids.map(i=>`<option value="${i}"${i===_ppTeam?' selected':''}>${nm(i)}</option>`).join('')}</select>`;
  let calc = null; try{ calc = playoffPathCalc(year,_ppTeam); }catch(e){}
  const head = `<div id="jump-pathcalc" class="section-title" style="margin-top:32px">Playoff Path Calculator <span class="sub">every result of the ${gs.length} games left</span></div>`;
  if(!calc) return head+`<div class="card"><p class="note" style="margin:0">Too many games left to list every path. This section switches on once the remaining schedule is small enough.</p></div>`;
  const pc = v=>Math.round(v*100)+'%';
  const base = calc.base[_ppTeam];
  const label = key=>calc.mine.map((gi,k)=>{ const g = calc.gs[gi], opp = g.a===_ppTeam?g.b:g.a; return `${key[k]==='W'?'Win over':'Loss to'} ${nm(opp)} <span class="note">(Wk ${g.w})</span>`; }).join('<br>');
  const body = calc.rows.map(r=>{
    const rec = (()=>{ const w = r.key.split('').filter(c=>c==='W').length; return `${base.w+w}-${base.l+r.key.length-w}`; })();
    let why;
    if(r.in>=0.999) why = 'In whatever else happens. Wins and division standing settle it.';
    else if(r.out>=0.999) why = 'Out no matter what the other games do.';
    else {
      const parts = [];
      if(r.tb>0.001 && r.rival){
        const rv = calc.base[r.rival], gap = rv.pf - base.pf;
        parts.push(`Often a tie on wins with ${nm(r.rival)} at the cut, settled by total points. ${gap>0?`${nm(r.rival)} leads by ${gap.toFixed(1)} PF today, so ${nm(_ppTeam)} has to outscore them by more than that over the final weeks`:`${nm(_ppTeam)} leads by ${(-gap).toFixed(1)} PF today and has to hold that margin`}.`);
      }
      if(r.root) parts.push(`Biggest outside swing: ${nm(r.root.winner)} beating ${nm(r.root.loser)} in Week ${r.root.w}.`);
      why = parts.join(' ') || 'Depends on how the other games fall.';
    }
    return `<tr><td style="white-space:nowrap">${label(r.key)}</td><td class="num-cell">${rec}</td><td class="num-cell"><b>${pc(r.in)}</b></td><td class="num-cell">${pc(r.tb)}</td><td class="num-cell">${pc(r.out)}</td><td style="font-size:12px;line-height:1.45;min-width:240px">${why}</td></tr>`;
  }).join('');
  const rt = calc.root ? `Across every path, the single result that moves ${nm(_ppTeam)} most is <b>${nm(calc.root.winner)} over ${nm(calc.root.loser)}</b> in Week ${calc.root.w}.` : `No single outside game moves ${nm(_ppTeam)} much.`;
  return head+`<div class="card" style="padding:12px 16px">
    <div style="margin:0 0 8px">${sel}</div>
    <p class="ask-lead">${nm(_ppTeam)} is ${base.w}-${base.l} with ${base.pf.toFixed(1)} PF. Overall they land in the field <b>${pc(calc.tot.in)}</b> of the time outright and a further <b>${pc(calc.tot.tb)}</b> only if total points break the tie. ${rt}</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Own results</th><th class="num-cell">Final record</th><th class="num-cell">In outright</th><th class="num-cell">In on points</th><th class="num-cell">Out</th><th>What it relies on</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">How it works: every remaining game is a coin flip, so each outside combination counts equally. "In outright" means the team makes it on wins and division standing even if it loses every points tiebreaker. "In on points" means it gets in only if it wins one. Scores are not simulated, so points-for stays at today's totals when sorting rivals.</p>
  </div>`;
}

/* ---- Seed-by-seed history ---- */
function seedHistoryHtml(){
  const years = Object.keys(PLAYOFF_QUALIFIERS).map(Number).sort((a,b)=>a-b);
  const S = {}; for(let i=1;i<=7;i++) S[i] = {seasons:0, byes:0, gw:0, gl:0, finals:0, titles:0};
  const hf = {pre:{n:0,hi:0}, post:{n:0,hi:0}};
  let used = [];
  years.forEach(y=>{
    let seed, path; try{ seed = playoffSeeds(y); path = buildChampionshipPath(y); }catch(e){ return; }
    if(!path.rounds.length) return;
    used.push(y);
    const first = new Set(); path.rounds[0].games.forEach(g=>{ first.add(g.oA); first.add(g.oB); });
    Object.keys(seed).forEach(o=>{ const s = S[seed[o]]; if(!s) return; s.seasons++; if(!first.has(o)) s.byes++; });
    path.rounds.forEach((r,ri)=>r.games.forEach(g=>{
      const sa = seed[g.oA], sb = seed[g.oB]; if(!sa || !sb) return;
      const aw = g.sA>g.sB;
      if(S[sa]){ aw ? S[sa].gw++ : S[sa].gl++; }
      if(S[sb]){ aw ? S[sb].gl++ : S[sb].gw++; }
      if(g.isChamp || ri===path.rounds.length-1){ if(S[sa]) S[sa].finals++; if(S[sb]) S[sb].finals++; if(S[aw?sa:sb]) S[aw?sa:sb].titles++; }
      if(sa!==sb){ const k = y>=HOME_FIELD_START ? 'post' : 'pre'; hf[k].n++; if((sa<sb)===aw) hf[k].hi++; }
    }));
  });
  if(!used.length) return '';
  const rows = Object.keys(S).filter(k=>S[k].seasons>0).map(k=>{ const s = S[k], g = s.gw+s.gl;
    return `<tr><td><b>#${k}</b></td><td class="num-cell">${s.seasons}</td><td class="num-cell">${s.byes||'&mdash;'}</td><td class="num-cell">${s.gw}-${s.gl}</td><td class="num-cell">${g?Math.round(s.gw/g*100)+'%':'&mdash;'}</td><td class="num-cell">${s.finals}</td><td class="num-cell">${s.titles}</td></tr>`; }).join('');
  const fmt = h=> h.n ? `${h.hi} of ${h.n} (${Math.round(h.hi/h.n*100)}%)` : 'no games yet';
  return `<div id="jump-seedhistory" class="section-title" style="margin-top:32px">Seed-by-Seed History <span class="sub">${used[0]}&ndash;${used[used.length-1]}, bracket games only</span></div>
  <div class="card" style="padding:12px 16px">
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Seed</th><th class="num-cell">Seasons</th><th class="num-cell">Byes</th><th class="num-cell">Game record</th><th class="num-cell">Win%</th><th class="num-cell">Finals</th><th class="num-cell">Titles</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="ask-lead" style="margin-top:10px">Before the +5 home-field bonus (${Math.min(...used)}&ndash;${HOME_FIELD_START-1}) the higher seed won <b>${fmt(hf.pre)}</b>. With it (${HOME_FIELD_START} on) the higher seed has won <b>${fmt(hf.post)}</b>.</p>
    <p class="note" style="margin:4px 0 0">Seeds come from regular-season wins, then points for, among each year's qualifiers (division placement is not in the data). Byes count seasons a seed skipped the opening round. A seed only exists in years with enough qualifiers, so lower seeds have fewer seasons, and every cell here rests on a small sample.</p>
  </div>`;
}

// ===================== QUEUE PACK 2: season simulator =====================
let _simForced = {}, _simBase = null, _simBusy = false;
function simYear(){ return currentSeasonInProgressYear(); }
function simRemaining(year){
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  return (FULL_SCHEDULE[year]||[]).filter(fw=>!fw.playoff && !played.has(fw.w)).sort((a,b)=>a.w-b.w);
}
function simRun(year, forced, sims){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const spots = Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, owners.length);
  const size = Math.pow(2, Math.ceil(Math.log2(spots))), byes = size - spots;
  const rem = simRemaining(year), sd = leagueScoreStdDev(year);
  const mean = {}, sds = {};
  owners.forEach(id=>{ mean[id] = teamBaseMean(id, year); sds[id] = teamScoreStdDev(id, year); });
  const base = {}; computeCurrentStandings(year).forEach(r=>{ base[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  owners.forEach(id=>{ if(!base[id]) base[id] = {w:0,l:0,pf:0}; });
  const seed = {}, champ = {}, wins = {}, last = {};
  owners.forEach(id=>{ seed[id] = new Array(spots).fill(0); champ[id]=0; wins[id]=0; last[id]=0; });
  for(let s=0;s<sims;s++){
    const rec = {}; owners.forEach(id=>{ rec[id] = {w:base[id].w, l:base[id].l, pf:base[id].pf}; });
    rem.forEach(fw=>fw.g.forEach(([tA,tB],gi)=>{
      const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB); if(!a||!b||!rec[a]||!rec[b]) return;
      const f = forced[fw.w+'-'+gi];
      const lv = liveScores(year, fw.w, a, b);
      let sA = lv ? lv[0] : Math.max(30, randNormal(mean[a]||110, sds[a]||sd)), sB = lv ? lv[1] : Math.max(30, randNormal(mean[b]||110, sds[b]||sd));
      if(f==='A' && sA<=sB){ const t=sA; sA=sB+0.1; sB=t; } else if(f==='B' && sB<=sA){ const t=sB; sB=sA+0.1; sA=t; }
      rec[a].pf += sA; rec[b].pf += sB;
      if(sA>sB){ rec[a].w++; rec[b].l++; } else { rec[b].w++; rec[a].l++; }
    }));
    const q = selectPlayoffQualifiers(rec, spots);
    q.forEach((id,i)=>{ seed[id][i]++; });
    owners.forEach(id=>{ wins[id] += rec[id].w; });
    const c = simulateBracket(q, mean, sds, sd); if(c) champ[c]++;
  }
  return {sims, byes, rows: owners.map(id=>({owner:id, playoff: seed[id].reduce((a,b)=>a+b,0)/sims, bye: seed[id].slice(0,byes).reduce((a,b)=>a+b,0)/sims, top: seed[id][0]/sims, title: champ[id]/sims, wins: wins[id]/sims, seeds: seed[id].map(v=>v/sims)})).sort((a,b)=>b.title-a.title||b.playoff-a.playoff)};
}
function seasonSimulatorHtml(){
  const year = simYear(); if(!year) return '';
  const rem = simRemaining(year);
  const games = rem.map(fw=>`<div class="sim-wk"><div class="sim-wkh">Week ${fw.w}</div>${fw.g.map(([tA,tB],gi)=>{ const a=ownerForTeam(year,tA), b=ownerForTeam(year,tB); if(!a||!b) return ''; return `<label class="sim-g"><span>${currentTeamName(a)} vs ${currentTeamName(b)}</span><select onchange="simSet('${fw.w}-${gi}',this.value)"><option value="">Simulate</option><option value="A">${currentTeamName(a)} win</option><option value="B">${currentTeamName(b)} win</option></select></label>`; }).join('')}</div>`).join('');
  return `<div id="jump-simulator" class="section-title" style="margin-top:24px">Season Simulator <span class="sub">${year} &middot; play out the rest of the schedule thousands of times</span></div>
  <div class="card" style="padding:12px 16px">
    ${rem.length ? `<p style="margin:0 0 8px">${rem.length} regular-season week${rem.length>1?'s remain':' remains'}. Leave a game on Simulate to let the model play it, or force a winner to see how odds move.</p>
    <details class="sim-det"${rem.length<=2?' open':''}><summary>Pick outcomes (${rem.reduce((a,w)=>a+w.g.length,0)} games)</summary><div class="sim-games">${games}</div></details>
    <div style="margin:10px 0"><button type="button" class="toggle-btn active" onclick="simGo()">Run 10,000 seasons</button> <button type="button" class="toggle-btn" onclick="simReset()">Reset picks</button> <span id="simStatus" class="note"></span></div>` : `<p style="margin:0">No regular-season games remain in ${year}. The odds below come from the playoff bracket model.</p><div style="margin:10px 0"><button type="button" class="toggle-btn active" onclick="simGo()">Run 10,000 seasons</button> <span id="simStatus" class="note"></span></div>`}
    <div id="simOut"></div>
    <p class="note" style="margin:8px 0 0">Each team scores a random game around its blended average (this season's pace and roster strength) with its own volatility, the same model behind Championship Odds. Seed grid shows the chance of finishing in each playoff seed. Team Methot is left out.</p>
  </div>`;
}
function simSet(k,v){ if(v) _simForced[k]=v; else delete _simForced[k]; }
function simReset(){ _simForced = {}; document.querySelectorAll('.sim-g select').forEach(s=>{ s.value=''; }); simGo(); }
function simGo(){
  const year = simYear(); if(!year || _simBusy) return;
  _simBusy = true; const st = document.getElementById('simStatus'); if(st) st.textContent = 'Running...';
  setTimeout(()=>{
    try{
      const hasPicks = Object.keys(_simForced).length>0;
      if(!_simBase) _simBase = simRun(year, {}, 10000);
      const res = hasPicks ? simRun(year, _simForced, 10000) : _simBase;
      const baseBy = {}; _simBase.rows.forEach(r=>{ baseBy[r.owner]=r; });
      const pc = v=>v>=0.995?'>99%':v<0.005?(v===0?'0%':'<1%'):Math.round(v*100)+'%';
      const dl = (v,b)=>{ if(!hasPicks) return ''; const d = Math.round((v-b)*100); return d===0?'':` <span class="note" style="color:${d>0?'#2e7d32':'#b23b3b'}">${d>0?'+':''}${d}</span>`; };
      const spots = res.rows[0].seeds.length;
      const heat = v=>`background:rgba(46,125,50,${(Math.min(1,v*1.4)).toFixed(2)});color:${v>0.45?'#fff':'inherit'}`;
      const rows = res.rows.map(r=>{ const b = baseBy[r.owner]; return `<tr><td class="team-name">${currentTeamName(r.owner)}</td><td class="num-cell">${pc(r.playoff)}${dl(r.playoff,b.playoff)}</td><td class="num-cell">${pc(r.bye)}${dl(r.bye,b.bye)}</td><td class="num-cell">${pc(r.title)}${dl(r.title,b.title)}</td><td class="num-cell">${r.wins.toFixed(1)}</td>${r.seeds.map(v=>`<td class="num-cell sim-cell" style="${heat(v)}">${v>=0.005?Math.round(v*100):''}</td>`).join('')}</tr>`; }).join('');
      document.getElementById('simOut').innerHTML = `<div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Playoffs</th><th class="num-cell">${res.byes>0?'Bye':'#1 seed'}</th><th class="num-cell">Title</th><th class="num-cell">Proj. W</th>${Array.from({length:spots},(_,i)=>`<th class="num-cell">#${i+1}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>${hasPicks?'<p class="note" style="margin:6px 0 0">Small numbers show the change from the no-picks baseline, in points.</p>':''}`;
      if(st) st.textContent = hasPicks ? `${Object.keys(_simForced).length} forced result${Object.keys(_simForced).length>1?'s':''}, 10,000 runs` : '10,000 runs, no forced results';
    }catch(e){ if(st) st.textContent = 'Simulation failed: '+e.message; }
    _simBusy = false;
  }, 30);
}

// ===================== QUEUE PACK 4: League Almanac =====================
let _alm = {q:'', type:'All', sel:null}, _almIdx = null, _almPlayers = null;
const _almF1 = v=>(+v).toFixed(1);
const _almOrd = k=>k+(["th","st","nd","rd"][(k%100>10&&k%100<14)?0:Math.min(k%10,4)%4]||"th");
function almL(type, id, label){ return `<a href="#" class="alm-link" data-alm="${type}:${String(id).replace(/"/g,'&quot;')}">${label}</a>`; }
document.addEventListener('click', e=>{ const a = e.target.closest && e.target.closest('[data-alm]'); if(!a) return; e.preventDefault(); const v = a.getAttribute('data-alm'), i = v.indexOf(':'); almanacOpen(v.slice(0,i), v.slice(i+1)); });
function almPlayerMap(){
  if(_almPlayers) return _almPlayers;
  const m = new Map();
  askPlayerRows().forEach(r=>{ let p = m.get(r.k); if(!p){ p = {k:r.k, n:r.n, pos:r.pos, starts:0, pts:0, rows:0}; m.set(r.k,p); } p.rows++; if(!r.bench){ p.starts++; p.pts+=r.pts; } });
  return _almPlayers = m;
}
function almYears(){ const ys = new Set(Object.keys(SEASONS).map(Number)); const c = currentSeasonInProgressYear(); if(c) ys.add(c); return [...ys].sort((a,b)=>b-a); }
function almPairGames(a,b){ return allGames().filter(g=>g.oA&&g.oB&&typeof g.sA==='number'&&g.sA!==g.sB&&((g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a))).sort((x,y)=>x.year-y.year||x.week-y.week); }
function almTable(heads, rows){ return `<div class="table-wrap"><table class="table-compact"><thead><tr>${heads.map((h,i)=>`<th${i?' class="num-cell"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="num-cell"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }

function almIndex(){
  if(_almIdx) return _almIdx;
  const idx = [];
  allOwnerIdsSorted().filter(i=>i!=='rm2').forEach(id=>idx.push({type:'owner', id, label:currentTeamName(id), sub:ownerName(id)+((typeof TEAM_LOCATIONS!=='undefined'&&TEAM_LOCATIONS[id])?' · '+TEAM_LOCATIONS[id].label:''), key:(currentTeamName(id)+' '+ownerName(id)).toLowerCase()}));
  almYears().forEach(y=>idx.push({type:'season', id:String(y), label:y+' season', sub:SEASONS[y]?'champion '+(SEASONS[y].find(t=>t.titles>0)||{}).team:'in progress', key:(y+' season').toLowerCase()}));
  const ids = allOwnerIdsSorted().filter(i=>i!=='rm2');
  for(let i=0;i<ids.length;i++) for(let j=i+1;j<ids.length;j++){ const a=ids[i], b=ids[j]; if(almPairGames(a,b).length) idx.push({type:'rivalry', id:a+'|'+b, label:currentTeamName(a)+' vs '+currentTeamName(b), sub:'rivalry', key:(currentTeamName(a)+' '+currentTeamName(b)+' rivalry').toLowerCase()}); }
  TRADES.forEach((t,i)=>{ if(t.teamA==='rm2'||t.teamB==='rm2') return; idx.push({type:'trade', id:String(i), label:`${t.year}: ${currentTeamName(t.teamA)} and ${currentTeamName(t.teamB)}`, sub:'trade', key:(t.year+' trade '+currentTeamName(t.teamA)+' '+currentTeamName(t.teamB)+' '+(t.sentA||[]).concat(t.sentB||[]).join(' ')).toLowerCase()}); });
  idx.push({type:'record', id:'book', label:'Record book', sub:'single-game and season marks', key:'record book records highs lows'});
  BYLAWS.forEach((a,i)=>idx.push({type:'rule', id:String(i), label:a.title.replace(/–/g,'-'), sub:'bylaws', key:(a.title+' '+a.items.map(almRuleTxt).join(' ')).toLowerCase()}));
  almPlayerMap().forEach(p=>{ if(p.starts>=1) idx.push({type:'player', id:p.k, label:p.n, sub:p.pos+' · '+p.starts+' starts', key:p.n.toLowerCase(), w:p.pts}); });
  return _almIdx = idx;
}

function almOwner(id){
  const cs = careerStats()[id]||{w:0,l:0,titles:0,years:0,ranks:[]};
  const g = franchiseGradesV2().byId[id];
  const S = Object.keys(SEASONS).sort().map(y=>({y, s:SEASONS[y].find(t=>t.owner===id)})).filter(x=>x.s);
  const gp = cs.w+cs.l;
  const dyn = dynastyData().find(r=>r.id===id);
  const loc = (typeof TEAM_LOCATIONS!=='undefined' && TEAM_LOCATIONS[id]) ? TEAM_LOCATIONS[id].label : null;
  const facts = [];
  facts.push(`${cs.w}-${cs.l}${gp?` (${pctFmt(cs.w/gp)})`:''} all-time over ${S.length} season${S.length===1?'':'s'}, ${cs.titles||0} title${(cs.titles||0)===1?'':'s'}.`);
  if(g) facts.push(`Franchise grade ${g.letter} (${g.score.toFixed(1)}), ${_almOrd(g.rank)} of ${g.of}. ${g.why}`);
  if(dyn) facts.push(dyn.titles? `Last title in ${dyn.lastTitle}${dyn.drought===0?' (reigning champion)':', '+dyn.drought+' season'+(dyn.drought>1?'s':'')+' ago'}.` : 'Has not won a title yet.');
  const ts = teamTradeSummary(id); if(ts && ts.trades) facts.push(`${ts.trades} graded trade${ts.trades>1?'s':''}, net ${ts.netValue>=0?'+':''}${_almF1(ts.netValue)} points over replacement.`);
  const wo = waiverValueData().owners.find(o=>o.owner===id); if(wo) facts.push(`${wo.adds} waiver adds, ${wo.par>=0?'+':''}${_almF1(wo.par)} points over replacement.`);
  const firsts = Object.keys(DRAFTS).sort().map(y=>({y, p:(DRAFTS[y].picks||[]).find(p=>p.teamOwner===id&&p.round===1)})).filter(x=>x.p);
  const top = {}; askPlayerRows().filter(r=>r.o===id&&!r.bench).forEach(r=>{ const e = top[r.k]=top[r.k]||{k:r.k,n:r.n,pts:0,g:0}; e.pts+=r.pts; e.g++; });
  const topL = Object.values(top).sort((a,b)=>b.pts-a.pts).slice(0,5);
  const h2h = allOwnerIdsSorted().filter(o=>o!=='rm2'&&o!==id).map(o=>{ const gs = almPairGames(id,o); let w=0,l=0; gs.forEach(x=>{ const win = (x.oA===id)===(x.sA>x.sB); if(win) w++; else l++; }); return {o,w,l,n:gs.length}; }).filter(r=>r.n>=3);
  const best = h2h.slice().sort((a,b)=>(b.w/b.n)-(a.w/a.n)||b.n-a.n)[0], worst = h2h.slice().sort((a,b)=>(a.w/a.n)-(b.w/b.n)||b.n-a.n)[0];
  if(best) facts.push(`Best head-to-head record against ${almL('owner',best.o,currentTeamName(best.o))} (${best.w}-${best.l}); toughest opponent ${almL('owner',worst.o,currentTeamName(worst.o))} (${worst.w}-${worst.l}).`);
  let html = `<div class="alm-grid">`;
  html += `<div><h4>Seasons</h4>${almTable(['Year','Team','Record','Finish','PF'], S.map(x=>[almL('season',x.y,x.y), x.s.team, `${x.s.w}-${x.s.l}`, '#'+x.s.rank+(x.s.titles>0?' &#127942;':''), x.s.pf!=null?_almF1(x.s.pf):'&mdash;']))}</div>`;
  if(topL.length) html += `<div><h4>Top players while starting</h4>${almTable(['Player','Started pts','Starts'], topL.map(p=>[almL('player',p.k,p.n), _almF1(p.pts), p.g]))}</div>`;
  if(firsts.length) html += `<div><h4>First-round picks</h4>${almTable(['Year','Pick'], firsts.map(x=>[almL('season',x.y,x.y), `${almL('player',_askNorm(x.p.player),x.p.player)} <span class="note">(#${x.p.pick}, ${x.p.position})</span>`]))}</div>`;
  html += `</div><p style="margin:10px 0 0"><button type="button" class="toggle-btn" onclick="goToTeamReport('${id}')">Open full team report</button></p>`;
  return {title:currentTeamName(id), sub:ownerName(id)+(loc?' · '+loc:''), lead:`${currentTeamName(id)} (${ownerName(id)}${loc?', '+loc:''}) is ${cs.w}-${cs.l} all-time with ${cs.titles||0} title${(cs.titles||0)===1?'':'s'}.`, facts, html};
}
function almPlayer(k){
  const rows = askPlayerRows().filter(r=>r.k===k); if(!rows.length) return null;
  const name = rows[0].n, pos = rows[0].pos;
  const by = {}; rows.forEach(r=>{ const e = by[r.o]=by[r.o]||{o:r.o,weeks:0,st:0,pts:0,first:r.y+' wk '+r.w}; e.weeks++; if(!r.bench){ e.st++; e.pts+=r.pts; } });
  const owners = Object.values(by).sort((a,b)=>b.pts-a.pts);
  const started = rows.filter(r=>!r.bench), tot = started.reduce((a,r)=>a+r.pts,0);
  const best = started.slice().sort((a,b)=>b.pts-a.pts)[0];
  const latest = rows.reduce((a,r)=>(r.y>a.y||(r.y===a.y&&r.w>a.w))?r:a, {y:0,w:0}), allLatest = askPlayerRows().reduce((a,r)=>(r.y>a.y||(r.y===a.y&&r.w>a.w))?r:a, {y:0,w:0});
  const drafts = []; Object.keys(DRAFTS).sort().forEach(y=>(DRAFTS[y].picks||[]).forEach(p=>{ if(_askNorm(p.player)===k) drafts.push({y,p}); }));
  const trades = []; TRADES.forEach((t,i)=>{ [...(t.sentA||[]),...(t.sentB||[])].forEach(raw=>{ const pr = parseTradeAssetLabel(raw); if(pr && _askNorm(pr.name)===k && !trades.some(x=>x.i===i)) trades.push({i,t}); }); });
  const adds = WAIVER_MOVES.filter(m=>(m.add||[]).some(n=>_askNorm(n)===k));
  const facts = [];
  facts.push(`${pos}. ${_almF1(tot)} points in ${started.length} starts across ${owners.length} team${owners.length>1?'s':''}.`);
  if(best) facts.push(`Best start: ${_almF1(best.pts)} for ${almL('owner',best.o,currentTeamName(best.o))} in ${best.y} week ${best.w}.`);
  facts.push(latest.y===allLatest.y&&latest.w===allLatest.w ? `Currently on ${almL('owner',rows.filter(r=>r.y===latest.y&&r.w===latest.w)[0].o,currentTeamName(rows.filter(r=>r.y===latest.y&&r.w===latest.w)[0].o))}'s roster (${latest.y} week ${latest.w}).` : `Last seen on a roster in ${latest.y} week ${latest.w}.`);
  if(drafts.length) facts.push('Drafted: '+drafts.map(d=>`${d.y} round ${d.p.round} pick ${d.p.pick} by ${almL('owner',d.p.teamOwner,currentTeamName(d.p.teamOwner))}`).join('; ')+'.');
  if(trades.length) facts.push(`Moved in ${trades.length} trade${trades.length>1?'s':''}: ${trades.map(x=>almL('trade',x.i,x.t.year)).join(', ')}.`);
  if(adds.length) facts.push(`Picked up on waivers ${adds.length} time${adds.length>1?'s':''}.`);
  const html = `<div class="alm-grid"><div><h4>Team history</h4>${almTable(['Team','First week','Weeks','Starts','Started pts'], owners.map(e=>[almL('owner',e.o,currentTeamName(e.o)), e.first, e.weeks, e.st, _almF1(e.pts)]))}</div></div>`;
  return {title:name, sub:pos, lead:`${name} (${pos}) has ${_almF1(tot)} started points in this league across ${started.length} starts.`, facts, html};
}
function almSeason(y){
  y = +y; const cur = currentSeasonInProgressYear();
  const S = SEASONS[y]; const facts = []; let html = '';
  const games = allGames().filter(g=>g.year===y&&g.oA&&g.oB&&typeof g.sA==='number'&&!g.playoff&&g.oA!=='rm2'&&g.oB!=='rm2');
  const hi = games.flatMap(g=>[{o:g.oA,s:g.sA,w:g.week},{o:g.oB,s:g.sB,w:g.week}]).sort((a,b)=>b.s-a.s)[0];
  const close = games.slice().sort((a,b)=>Math.abs(a.sA-a.sB)-Math.abs(b.sA-b.sB))[0];
  let lead;
  if(S){
    const champ = S.find(t=>t.titles>0), rows = S.slice().sort((a,b)=>a.rank-b.rank);
    lead = `${y}: ${champ?champ.team+' won the title':'no champion on record'}${PLAYOFF_QUALIFIERS[y]?` out of a ${PLAYOFF_QUALIFIERS[y].length}-team playoff field`:''}.`;
    if(champ) facts.push(`Champion: ${almL('owner',champ.owner,champ.team)} at ${champ.w}-${champ.l}.`);
    facts.push(`Last place: ${almL('owner',rows[rows.length-1].owner,rows[rows.length-1].team)} (${rows[rows.length-1].w}-${rows[rows.length-1].l}).`);
    html += `<h4>Final standings</h4>${almTable(['#','Team','Record','PF','PA'], rows.map(t=>[t.rank, almL('owner',t.owner,t.team)+(t.titles>0?' &#127942;':''), `${t.w}-${t.l}`, t.pf!=null?_almF1(t.pf):'&mdash;', t.pa!=null?_almF1(t.pa):'&mdash;']))}`;
  } else {
    const st = computeCurrentStandings(y).filter(r=>r.owner!=='rm2').sort((a,b)=>b.w-a.w||b.pf-a.pf);
    lead = `${y} is in progress${st[0]?`; ${currentTeamName(st[0].owner)} leads at ${st[0].w}-${st[0].l}`:''}.`;
    if(st[0]) facts.push(`Leader: ${almL('owner',st[0].owner,currentTeamName(st[0].owner))} (${st[0].w}-${st[0].l}, ${_almF1(st[0].pf)} PF).`);
    html += `<h4>Standings so far</h4>${almTable(['#','Team','Record','PF'], st.map((r,i)=>[i+1, almL('owner',r.owner,currentTeamName(r.owner)), `${r.w}-${r.l}`, _almF1(r.pf)]))}`;
  }
  if(hi) facts.push(`Highest score: ${_almF1(hi.s)} by ${almL('owner',hi.o,currentTeamName(hi.o))} in week ${hi.w}.`);
  if(close) facts.push(`Closest game: ${_almF1(Math.abs(close.sA-close.sB))} points, ${currentTeamName(close.oA)} and ${currentTeamName(close.oB)}, week ${close.week}.`);
  const d = DRAFTS[y]; if(d && d.picks && d.picks[0]) facts.push(`First pick of the draft: ${almL('player',_askNorm(d.picks[0].player),d.picks[0].player)} (${almL('owner',d.picks[0].teamOwner,currentTeamName(d.picks[0].teamOwner))}).`);
  const tr = TRADES.map((t,i)=>({t,i})).filter(x=>x.t.year===y); if(tr.length) facts.push(`${tr.length} trade${tr.length>1?'s':''}: ${tr.map(x=>almL('trade',x.i,currentTeamName(x.t.teamA)+'/'+currentTeamName(x.t.teamB))).join(', ')}.`);
  const wm = WAIVER_MOVES.filter(m=>m.year===y).length; if(wm) facts.push(`${wm} waiver and free-agent moves.`);
  return {title:y+' season', sub:S?'completed':'in progress', lead, facts, html};
}
function almTrade(i){
  const t = TRADES[+i]; if(!t) return null; const gr = gradeTrade(t);
  const side = (o,sent,got)=>`<div><h4>${almL('owner',o,currentTeamName(o))} sent</h4><ul>${(sent||[]).map(x=>`<li>${x}</li>`).join('')||'<li>nothing listed</li>'}</ul></div>`;
  const facts = [`${t.date||t.year}: ${currentTeamName(t.teamA)} and ${currentTeamName(t.teamB)}.`];
  if(gr){ const w = gr.aNet>gr.bNet?t.teamA:t.teamB; facts.push(`By points over replacement after the deal, ${almL('owner',w,currentTeamName(w))} came out ahead by ${_almF1(Math.abs(gr.aNet-gr.bNet))}${gr.inProgress?' so far (season still in progress)':''}.`); }
  return {title:`${t.year} trade`, sub:currentTeamName(t.teamA)+' and '+currentTeamName(t.teamB), lead:`${currentTeamName(t.teamA)} and ${currentTeamName(t.teamB)} traded on ${t.date||t.year}.`, facts, html:`<div class="alm-grid">${side(t.teamA,t.sentA)}${side(t.teamB,t.sentB)}</div>`};
}
function almRivalry(pair){
  const [a,b] = pair.split('|'); const gs = almPairGames(a,b); let aw=0, bw=0, pa=0, pb=0;
  gs.forEach(g=>{ const sa = g.oA===a?g.sA:g.sB, sb = g.oA===a?g.sB:g.sA; pa+=sa; pb+=sb; if(sa>sb) aw++; else bw++; });
  let n=0, who=null; for(let i=gs.length-1;i>=0;i--){ const g=gs[i], sa = g.oA===a?g.sA:g.sB, sb = g.oA===a?g.sB:g.sA, w = sa>sb?a:b; if(who==null) who=w; if(w===who) n++; else break; }
  const big = gs.slice().sort((x,y)=>Math.abs(y.sA-y.sB)-Math.abs(x.sA-x.sB))[0];
  const trades = TRADES.map((t,i)=>({t,i})).filter(x=>(x.t.teamA===a&&x.t.teamB===b)||(x.t.teamA===b&&x.t.teamB===a));
  const facts = [`${currentTeamName(a)} leads ${aw}-${bw}.`.replace(`${currentTeamName(a)} leads ${aw}-${bw}.`, aw===bw?`Series tied ${aw}-${bw}.`:`${currentTeamName(aw>bw?a:b)} leads ${Math.max(aw,bw)}-${Math.min(aw,bw)}.`), `${currentTeamName(who)} has won the last ${n}.`, `Average score: ${currentTeamName(a)} ${_almF1(pa/gs.length)}, ${currentTeamName(b)} ${_almF1(pb/gs.length)}.`];
  if(big) facts.push(`Biggest margin: ${_almF1(Math.abs(big.sA-big.sB))} points in ${big.year} week ${big.week}.`);
  if(trades.length) facts.push(`${trades.length} trade${trades.length>1?'s':''} between them: ${trades.map(x=>almL('trade',x.i,x.t.year)).join(', ')}.`);
  const html = `<h4>Every meeting</h4>${almTable(['When','Score','Winner'], gs.slice().reverse().map(g=>{ const sa = g.oA===a?g.sA:g.sB, sb = g.oA===a?g.sB:g.sA; return [`${g.year} wk ${g.week}${g.playoff?' (playoffs)':''}`, `${_almF1(sa)}-${_almF1(sb)}`, currentTeamName(sa>sb?a:b)]; }))}`;
  return {title:currentTeamName(a)+' vs '+currentTeamName(b), sub:`${gs.length} meetings`, lead:`${currentTeamName(a)} and ${currentTeamName(b)} have met ${gs.length} times.`, facts, html};
}
function almRecords(){
  const gs = allGamesForLow().filter(g=>g.oA&&g.oB&&g.oA!=='rm2'&&g.oB!=='rm2'&&typeof g.sA==='number'&&g.sA>0);
  const sc = gs.flatMap(g=>[{o:g.oA,s:g.sA,y:g.year,w:g.week},{o:g.oB,s:g.sB,y:g.year,w:g.week}]);
  const hi = sc.slice().sort((a,b)=>b.s-a.s).slice(0,5), lo = sc.slice().sort((a,b)=>a.s-b.s).slice(0,5);
  const mar = gs.slice().sort((a,b)=>Math.abs(b.sA-b.sB)-Math.abs(a.sA-a.sB)).slice(0,5), cl = gs.slice().sort((a,b)=>Math.abs(a.sA-a.sB)-Math.abs(b.sA-b.sB)).slice(0,5);
  const row = r=>[almL('owner',r.o,currentTeamName(r.o)), _almF1(r.s), `${r.y} wk ${r.w}`];
  const grow = g=>[`${currentTeamName(g.sA>g.sB?g.oA:g.oB)} over ${currentTeamName(g.sA>g.sB?g.oB:g.oA)}`, _almF1(Math.abs(g.sA-g.sB)), `${g.year} wk ${g.week}`];
  return {title:'Record book', sub:'regular season', lead:`The league record for a single game is ${_almF1(hi[0].s)} by ${currentTeamName(hi[0].o)}.`, facts:[`Highest score: ${_almF1(hi[0].s)}, ${currentTeamName(hi[0].o)}, ${hi[0].y} week ${hi[0].w}.`, `Lowest score: ${_almF1(lo[0].s)}, ${currentTeamName(lo[0].o)}, ${lo[0].y} week ${lo[0].w}.`, `Biggest margin: ${_almF1(Math.abs(mar[0].sA-mar[0].sB))} points, ${mar[0].year} week ${mar[0].week}.`, `Closest game: ${_almF1(Math.abs(cl[0].sA-cl[0].sB))} points, ${cl[0].year} week ${cl[0].week}.`],
    html:`<div class="alm-grid"><div><h4>Highest scores</h4>${almTable(['Team','Score','When'],hi.map(row))}</div><div><h4>Lowest scores</h4>${almTable(['Team','Score','When'],lo.map(row))}</div><div><h4>Biggest margins</h4>${almTable(['Game','Margin','When'],mar.map(grow))}</div><div><h4>Closest games</h4>${almTable(['Game','Margin','When'],cl.map(grow))}</div></div><p class="note">Regular season only. 2024 week 18 and Team Methot are left out.</p>`};
}
function almRuleTxt(x){ return typeof x==='string' ? x : (x.text||'')+((x.subs&&x.subs.length)?' ('+x.subs.join('; ')+')':''); }
function almRule(i){
  const a = BYLAWS[+i]; if(!a) return null;
  return {title:a.title.replace(/–/g,'-'), sub:'Bylaws', lead:`${a.title.replace(/–/g,'-')} of the league bylaws has ${a.items.length} provision${a.items.length>1?'s':''}.`, facts:a.items.map(almRuleTxt), html:`<p style="margin:10px 0 0"><button type="button" class="toggle-btn" onclick="currentPage='Bylaws';renderNav();renderPage();window.scrollTo(0,0)">Open the full bylaws</button></p>`};
}
function almEntry(type,id){
  try{
    if(type==='owner') return almOwner(id); if(type==='player') return almPlayer(id); if(type==='season') return almSeason(id);
    if(type==='trade') return almTrade(id); if(type==='rivalry') return almRivalry(id); if(type==='record') return almRecords(); if(type==='rule') return almRule(id);
  }catch(e){ console.error(e); }
  return null;
}
function almEntryHtml(){
  if(!_alm.sel) return '';
  const e = almEntry(_alm.sel.type, _alm.sel.id); if(!e) return `<div class="card"><p class="note" style="margin:0">That entry is not available.</p></div>`;
  const kick = {owner:'Team',player:'Player',season:'Season',trade:'Trade',rivalry:'Rivalry',record:'Records',rule:'Rules'}[_alm.sel.type];
  return `<div class="card alm-entry" id="almEntry"><div class="alm-kick">${kick}</div><h3 style="margin:2px 0 0">${e.title}</h3><div class="note" style="margin-bottom:8px">${e.sub||''}</div><ul class="alm-facts">${e.facts.map(f=>`<li>${f}</li>`).join('')}</ul>${e.html}</div>`;
}
function almResultsHtml(){
  const q = _alm.q.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  let list = almIndex().filter(x=>(_alm.type==='All'||x.type===_alm.type) && words.every(w=>x.key.includes(w)));
  if(!q && _alm.type==='All') list = list.filter(x=>x.type!=='player' && x.type!=='trade' && x.type!=='rivalry');
  list.sort((a,b)=>(b.w||0)-(a.w||0));
  const more = list.length>60; list = list.slice(0,60);
  if(!list.length) return `<p class="note">No entries match.</p>`;
  const typeName = {owner:'Team',player:'Player',season:'Season',trade:'Trade',rivalry:'Rivalry',record:'Records',rule:'Rules'};
  return `<div class="alm-list">${list.map(x=>`<a href="#" class="alm-item" data-alm="${x.type}:${String(x.id).replace(/"/g,'&quot;')}"><span class="alm-t">${typeName[x.type]}</span><span class="alm-l">${x.label}</span><span class="alm-s">${x.sub||''}</span></a>`).join('')}</div>${more?'<p class="note">Showing the first 60. Type more of the name to narrow the list.</p>':''}`;
}
function almSearch(v){ _alm.q = v; const r = document.getElementById('almRes'); if(r) r.innerHTML = almResultsHtml(); }
function almType(t){ _alm.type = t; document.querySelectorAll('.alm-chip').forEach(b=>b.classList.toggle('active', b.dataset.t===t)); const r = document.getElementById('almRes'); if(r) r.innerHTML = almResultsHtml(); }
function almanacOpen(type,id){
  _alm.sel = {type,id};
  if(currentPage!=='Almanac'){ currentPage='Almanac'; renderNav(); renderPage(); }
  else { const h = document.getElementById('almEntryWrap'); if(h) h.innerHTML = almEntryHtml(); }
  const el = document.getElementById('almEntryWrap'); if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
}
function pageAlmanac(){
  const types = ['All','owner','player','season','trade','rivalry','record','rule'], names = {All:'All',owner:'Teams',player:'Players',season:'Seasons',trade:'Trades',rivalry:'Rivalries',record:'Records',rule:'Rules'};
  return `<div class="section-title">League Almanac <span class="sub">every team, player, season, trade, rivalry and rule in one place</span></div>
  <p class="note" style="margin:0 0 8px">Entries are written from the league data and link to each other. Ask the bot the same questions on the Home page.</p>
  <div class="alm-bar"><input id="almQ" type="search" placeholder="Search a team, player, season, trade or rule" value="${_alm.q.replace(/"/g,'&quot;')}" oninput="almSearch(this.value)" autocomplete="off"><div class="alm-chips">${types.map(t=>`<button type="button" class="alm-chip toggle-btn${_alm.type===t?' active':''}" data-t="${t}" onclick="almType('${t}')">${names[t]}</button>`).join('')}</div></div>
  <div id="almEntryWrap">${almEntryHtml()}</div>
  <div id="almRes">${almResultsHtml()}</div>`;
}
// ---- bot bridge: a short answer from an Almanac entry, or null ----
function almanacBotAnswer(raw, t, oneEnt){
  let sel = null;
  const yM = t.match(/\b(20\d\d)\b/);
  const pl = askFindPlayer(raw);
  if(pl) sel = {type:'player', id:pl.k};
  else if(oneEnt) sel = {type:'owner', id:oneEnt};
  else if(yM && almYears().includes(+yM[1])) sel = {type:'season', id:yM[1]};
  else if(/\b(record book|records)\b/.test(t)) sel = {type:'record', id:'book'};
  else { const idx = BYLAWS.findIndex(a=>{ const ti = a.title.toLowerCase().replace(/article [ivx]+ – /,''); return ti.length>3 && t.includes(ti.split(' ')[0].toLowerCase()) && ti.split(' ')[0].length>4; }); if(idx>=0 && /(rule|bylaw|article|constitution)/.test(t)) sel = {type:'rule', id:String(idx)}; }
  if(!sel) return null;
  const e = almEntry(sel.type, sel.id); if(!e) return null;
  return {lead:e.lead, extra:`<ul class="alm-facts">${e.facts.slice((sel.type==='rule'||sel.type==='rivalry'||sel.type==='trade')?0:1, (sel.type==='rule')?6:5).map(f=>`<li>${f}</li>`).join('')}</ul><p style="margin:6px 0 0"><button type="button" class="toggle-btn" data-alm="${sel.type}:${sel.id}">Open in the Almanac</button></p>`};
}

// ===================== QUEUE PACK 5: bot upgrades (follow-ups, week ranges, charts) + Player Finder =====================
let _askCtx = null;
function askRunQuestion(q){
  const raw0 = String(q||'').trim();
  let rewritten = null; try{ rewritten = askFollowUp(raw0); }catch(e){}
  const res = askRunQuestionCore(rewritten || raw0);
  _askCtx = {raw: rewritten || raw0};
  if(rewritten) res.html = `<p class="note" style="margin:0 0 4px">Reading that as: ${rewritten.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</p>` + res.html;
  return res;
}
function askFollowUp(raw){
  if(!_askCtx) return null;
  const prev = _askCtx.raw, t = ' '+raw.toLowerCase().replace(/[?!.]+$/,'')+' ';
  const starts = /^\s*(and|what about|how about|same (for|question)|now|also|then|what of)\b/i.test(raw);
  const ents = askEntities(raw), pl = askFindPlayer(raw), yM = t.match(/\b(20\d\d)\b/);
  const lastYr = Math.max(...Object.keys(MATCHUPS).map(Number));
  const relYear = /\b(last year|previous season|last season)\b/.test(t) ? lastYr-1 : null;
  const pron = /\b(he|him|his|she|her|they|their|them|that team|this team|that player)\b/.test(t);
  const prevEnts = askEntities(prev), prevPl = askFindPlayer(prev);
  const esc = s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  // fragment test: once names, years and filler are removed, nothing question-like remains
  const skip = new Set(['and','what','about','how','same','for','question','in','the','of','now','also','then','s','last','year','season','previous','is','are','was','were','it','his','her','their','him','them','they','he','she']);
  askAliases().forEach(({a,id})=>{ if(ents.includes(id)) a.split(' ').forEach(w=>skip.add(w)); });
  if(pl) pl.n.toLowerCase().split(/\s+/).forEach(w=>skip.add(w.replace(/[^a-z0-9]/g,'')));
  const rest = _askNorm(raw).split(/\s+/).filter(w=>w && !skip.has(w) && !/^20\d\d$/.test(w));
  const fragment = starts ? rest.length<=1 : rest.length===0;
  if(!fragment && !(pron && !ents.length && !pl && rest.length<=6)) return null;
  const swap = (text, from, to)=>{ for(const {a,id} of askAliases()){ if(id!==from) continue; const re = new RegExp(a.split(' ').map(esc).join('[^a-z0-9]+'),'i'); if(re.test(text)) return text.replace(re, to); } return null; };
  if(ents.length && prevEnts.length){ const r = swap(prev, prevEnts[0], currentTeamName(ents[0])); if(r) return r; return prev.replace(/[?!.]+$/,'')+' for '+currentTeamName(ents[0]); }
  if(ents.length && !prevEnts.length) return prev.replace(/[?!.]+$/,'')+' for '+currentTeamName(ents[0]);
  if(pl && prevPl){ const re = new RegExp(esc(prevPl.n),'i'); if(re.test(prev)) return prev.replace(re, pl.n); }
  if(yM || relYear){ const y = yM ? +yM[1] : relYear; if(/\b20\d\d\b/.test(prev)) return prev.replace(/\b20\d\d\b/, String(y)); return prev.replace(/[?!.]+$/,'')+' in '+y; }
  if(pron){ const nameStr = prevPl ? prevPl.n : (prevEnts[0] ? currentTeamName(prevEnts[0]) : null); if(nameStr) return raw.replace(/[?!.]+$/,'')+' '+nameStr; }
  return null;
}
function askWeekRange(t, latestWk){
  let m;
  if((m = t.match(/weeks?\s*(\d{1,2})\s*(?:-|to|through|thru|and|–)\s*(\d{1,2})/))) return {from:Math.min(+m[1],+m[2]), to:Math.max(+m[1],+m[2])};
  if((m = t.match(/(?:since|from|after)\s+week\s*(\d{1,2})/))) return {from:+m[1], to:999};
  if((m = t.match(/(?:through|thru|until|up to|before)\s+week\s*(\d{1,2})/))) return {from:1, to:+m[1]};
  if((m = t.match(/(?:last|past|previous)\s+(\d{1,2})\s+weeks/))) return {from:Math.max(1,latestWk-(+m[1])+1), to:latestWk};
  if(/\b(first|opening)\s+(\d{1,2})\s+weeks/.test(t)){ m = t.match(/(?:first|opening)\s+(\d{1,2})\s+weeks/); return {from:1,to:+m[1]}; }
  return null;
}
const _ASK_COLORS = ['#2e6f9e','#c0572a','#4b8f3a','#8a5aa8'];
function askLineChart(title, labels, series){
  const W=340, H=170, L=34, R=10, T=22, B=30;
  const all = series.flatMap(s=>s.pts.filter(v=>v!=null)); if(!all.length) return '';
  let lo = Math.min(...all), hi = Math.max(...all); if(lo===hi){ lo-=1; hi+=1; } const pad=(hi-lo)*0.08; lo-=pad; hi+=pad;
  const x = i=>L+(labels.length<2?0:i*(W-L-R)/(labels.length-1)), y = v=>T+(hi-v)*(H-T-B)/(hi-lo);
  const grid = [0,0.5,1].map(f=>{ const v = lo+(hi-lo)*f; return `<line x1="${L}" x2="${W-R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#999" stroke-opacity=".25"/><text x="${L-4}" y="${(y(v)+3).toFixed(1)}" font-size="9" text-anchor="end" fill="#777">${Math.round(v)}</text>`; }).join('');
  const lines = series.map((s,si)=>{ const col = s.color||_ASK_COLORS[si%4]; let d=''; s.pts.forEach((v,i)=>{ if(v==null) return; d += (d?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1); });
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" ${s.dash?'stroke-dasharray="4 3"':''}/>`+s.pts.map((v,i)=>v==null||s.dash?'':`<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${col}"><title>${s.label}, ${labels[i]}: ${(+v).toFixed(1)}</title></circle>`).join(''); }).join('');
  const xl = labels.map((lb,i)=> (i===0||i===labels.length-1||labels.length<=8||i%2===0) ? `<text x="${x(i).toFixed(1)}" y="${H-B+13}" font-size="9" text-anchor="middle" fill="#777">${lb}</text>` : '').join('');
  const leg = series.map((s,si)=>`<span style="display:inline-block;margin-right:10px;font-size:11px"><span style="display:inline-block;width:10px;height:3px;background:${s.color||_ASK_COLORS[si%4]};vertical-align:middle;margin-right:4px"></span>${s.label}</span>`).join('');
  return `<div class="ask-chart"><div style="font-weight:700;font-size:12px;margin:4px 0">${title}</div><svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px" role="img" aria-label="${title}">${grid}${lines}${xl}</svg><div>${leg}</div></div>`;
}
function askIntentsV2(raw, t, ctx){
  const {oneEnt, ents, year, listN, nm, out, table, f1, latestY, posKey} = ctx;
  { const v3 = askIntentsV3(raw, t, ctx); if(v3) return v3; }
  const psYears = Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>b-a), psLatestY = psYears[0];
  const psLatestW = Math.max(...Object.keys(PLAYER_SCORES[psLatestY]||{}).map(Number));
  // week range: a player's points, or a leaderboard
  const rng = askWeekRange(t, psLatestW);
  if(rng && /(points|scored|score|most|best|top|leader|production|fantasy)/.test(t) && !/(team|owner).*(wins|record)/.test(t)){
    const y = year || psLatestY, to = Math.min(rng.to, 99);
    const rows = askPlayerRows().filter(r=>r.y===y && r.w>=rng.from && r.w<=to && (!posKey||r.pos===posKey) && (!oneEnt||r.o===oneEnt));
    const label = `${y} week${rng.from===to?' '+rng.from:'s '+rng.from+(rng.to>=999?' onward':'-'+rng.to)}`;
    const pl = askFindPlayer(raw);
    if(pl){ const pr = rows.filter(r=>r.k===pl.k).sort((a,b)=>a.w-b.w); if(!pr.length) return out(`${pl.n} has no box-score rows for ${label}.`);
      const st = pr.filter(r=>!r.bench), tot = st.reduce((a,r)=>a+r.pts,0), bn = pr.filter(r=>r.bench).reduce((a,r)=>a+r.pts,0);
      return out(`<b>${pl.n}</b> scored <b>${f1(tot)}</b> points over ${label} in starting slots (${st.length} start${st.length===1?'':'s'}).`, table(['Week','Team','Points','Slot'], pr.map(r=>[r.w, nm(r.o), f1(r.pts), r.bench?'Bench':'Started'])), bn>0?`${f1(bn)} more points came on the bench.`:'Box-score weeks only. Team Methot is left out.'); }
    if(rows.length){ const m = {}; rows.filter(r=>!r.bench).forEach(r=>{ const e = m[r.k]=m[r.k]||{n:r.n,pos:r.pos,pts:0,g:0,o:new Set()}; e.pts+=r.pts; e.g++; e.o.add(r.o); });
      const list = Object.values(m).sort((a,b)=>b.pts-a.pts).slice(0,listN);
      return out(`Top started points over ${label}${posKey?' at '+posKey:''}${oneEnt?' for '+nm(oneEnt):''}: <b>${list[0].n}</b> with <b>${f1(list[0].pts)}</b>.`, table(['Player','Pos','Started pts','Starts','Team(s)'], list.map(e=>[e.n,e.pos,f1(e.pts),e.g,[...e.o].map(nm).join(', ')])), 'Box-score weeks only. Team Methot is left out. The Player Finder on the Analytics page can search any range.'); }
  }
  // chart answers
  if(/\b(chart|graph|plot|trend|visuali[sz]e|draw)\b/.test(t) && /(scor|points|ppg|week)/.test(t)){
    const y = year || (psLatestY);
    const pl = askFindPlayer(raw);
    if(pl){ const rows = askPlayerRows().filter(r=>r.k===pl.k && r.y===y).sort((a,b)=>a.w-b.w);
      if(rows.length) return out(`${pl.n}'s weekly points in ${y}.`, askLineChart(`${pl.n}, ${y} (points per week)`, rows.map(r=>'W'+r.w), [{label:pl.n, pts:rows.map(r=>r.pts)}]), 'Includes weeks on the bench.'); }
    const sel = ents.slice(0,3);
    if(sel.length){
      const wks = (MATCHUPS[y]||[]).filter(w=>!w.playoff).slice().sort((a,b)=>a.w-b.w);
      if(wks.length){
        const ser = sel.map(o=>({label:nm(o), color:ownerColor(o), pts: wks.map(wk=>{ for(const [tA,sA,tB,sB] of wk.g){ if(ownerForTeam(y,tA)===o) return sA; if(ownerForTeam(y,tB)===o) return sB; } return null; })}));
        const avg = {label:'League average', dash:true, color:'#888', pts: wks.map(wk=>{ const a = wk.g.flatMap(g=>[g[1],g[3]]).filter(v=>typeof v==='number'); return a.length? a.reduce((x,z)=>x+z,0)/a.length : null; })};
        return out(`Weekly scoring in ${y}.`, askLineChart(`${sel.map(nm).join(' vs ')}, ${y} (points per week)`, wks.map(w=>'W'+w.w), [...ser, avg]), 'Regular season. Tap a point for the exact score.');
      }
    }
    return out('Name a team or a player to chart, for example "chart Team Keim scoring" or "graph Justin Jefferson points 2026".');
  }
  // storylines
  if(/(storyline|storylines|what.?s happening|whats happening|headlines|what.?s going on|any news|interesting)/.test(t) && !/(player|draft|trade)/.test(t)){
    const d = storylinesData(); if(d.items.length) return out(`Storylines for ${d.year} through week ${d.week}:`, `<ul class="alm-facts">${d.items.slice(0,8).map(i=>`<li><b>${i.tag}.</b> ${i.text}</li>`).join('')}</ul>`);
  }
  // season simulator
  if(/(simulat|what if|chance of making|make the playoffs|playoff chances|clinch)/.test(t) && simYear()){
    const y = simYear(), res = simRun(y, {}, 4000), r = oneEnt ? res.rows.find(x=>x.owner===oneEnt) : null;
    const pc = v=>v>=0.995?'over 99%':v<0.005?'under 1%':Math.round(v*100)+'%';
    if(r) return out(`${nm(oneEnt)} makes the ${y} playoffs in <b>${pc(r.playoff)}</b> of 4,000 simulated seasons, with a title chance of ${pc(r.title)} and ${r.wins.toFixed(1)} projected wins.`, `<p style="margin:6px 0 0"><button type="button" class="toggle-btn" onclick="goToPage('Playoffs')">Open the Season Simulator</button></p>`, 'Force game results on the Playoffs page to see how the odds move.');
    return out(`Playoff odds for ${y} from 4,000 simulated seasons:`, table(['Team','Playoffs','Title','Proj. W'], res.rows.map(x=>[nm(x.owner), pc(x.playoff), pc(x.title), x.wins.toFixed(1)])), 'Force game results on the Playoffs page to see how the odds move.');
  }
  // waiver value
  if(/(waiver|pickup|pick up|free agent)/.test(t) && /(best|worst|value|skill|produced|points|most valuable)/.test(t)){
    const d = waiverValueData();
    if(/(best|top|most valuable|biggest)/.test(t) && /(pickup|pick up|add|player)/.test(t)){ const top = d.adds.slice().sort((a,b)=>b.par-a.par).slice(0,listN); return out(`Best waiver pickup: <b>${top[0].name}</b> for ${nm(top[0].owner)} (${top[0].year} week ${top[0].week}), worth +${f1(top[0].par)} points over replacement.`, table(['Player','Team','Added','Starts','Over repl.'], top.map(a=>[a.name,nm(a.owner),`${a.year} wk ${a.week}`,a.starts,'+'+f1(a.par)]))); }
    const rows = d.owners.slice().sort((a,b)=>b.par-a.par);
    if(oneEnt){ const r = rows.find(x=>x.owner===oneEnt); if(r) return out(`${nm(oneEnt)} has ${r.adds} waiver adds worth ${r.par>=0?'+':''}${f1(r.par)} points over replacement, ${rows.indexOf(r)+1} of ${rows.length} in the league.`); }
    return out(`Best waiver record: <b>${nm(rows[0].owner)}</b> at +${f1(rows[0].par)} points over replacement.`, table(['Team','Adds','Started','Over repl.'], rows.map(r=>[nm(r.owner), r.adds, r.hits, (r.par>=0?'+':'')+f1(r.par)])), 'Points over replacement from every start after the add. Team Methot is left out.');
  }
  // dynasty
  if(/(drought|dynasty|playoff streak|consecutive playoff|straight playoff|last won)/.test(t)){
    const d = dynastyData();
    if(oneEnt){ const r = d.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)}: ${r.titles} title${r.titles===1?'':'s'}${r.lastTitle?`, last in ${r.lastTitle}`:''}; active playoff streak ${r.cur}, longest ${r.longest}; ${r.trips} playoff trips in ${r.played} seasons.`); }
    return out('Playoff streaks and title droughts:', table(['Team','Titles','Last title','Active streak','Longest'], d.map(r=>[nm(r.id), r.titles, r.lastTitle||'never', r.cur, r.longest])));
  }
  // grade breakdown
  if(/\bgrade/.test(t) && oneEnt && /(breakdown|why|explain|categor|reason|how)/.test(t)){
    const g = franchiseGradesV2().byId[oneEnt]; if(g) return out(`${nm(oneEnt)} holds a franchise grade of <b>${g.letter}</b> (${g.score.toFixed(1)}), ${g.rank} of ${g.of}. ${g.why}`, table(['Category','Grade','Score'], g.parts.map(p=>[p.label,p.letter,p.score.toFixed(0)])));
  }
  // closest games and biggest margins
  if(/(closest|narrowest|tightest|smallest margin|nail.?biter|biggest margin|largest margin|biggest blowout|widest margin|biggest win|most lopsided)/.test(t) && /(game|games|matchup|finish|margin|blowout|win|victory)/.test(t)){
    const big = /(biggest|largest|widest|blowout|lopsided)/.test(t);
    const gs = allGamesForLow().filter(g=>g.oA&&g.oB&&g.oA!=='rm2'&&g.oB!=='rm2'&&typeof g.sA==='number'&&g.sA>0&&(!year||g.year===year)&&(!oneEnt||g.oA===oneEnt||g.oB===oneEnt)).sort((a,b)=>big?Math.abs(b.sA-b.sB)-Math.abs(a.sA-a.sB):Math.abs(a.sA-a.sB)-Math.abs(b.sA-b.sB)).slice(0,listN);
    if(gs.length){ const g0 = gs[0], w0 = g0.sA>g0.sB?g0.oA:g0.oB, l0 = g0.sA>g0.sB?g0.oB:g0.oA;
      return out(`${big?'Biggest margin':'Closest game'}${year?' in '+year:''}${oneEnt?' for '+nm(oneEnt):''}: <b>${nm(w0)}</b> over ${nm(l0)} by <b>${f1(Math.abs(g0.sA-g0.sB))}</b> in ${g0.year} week ${g0.week}.`, table(['Game','Margin','When'], gs.map(g=>[`${nm(g.sA>g.sB?g.oA:g.oB)} over ${nm(g.sA>g.sB?g.oB:g.oA)}`, f1(Math.abs(g.sA-g.sB)), `${g.year} wk ${g.week}${g.playoff?' (playoffs)':''}`])), 'Includes playoff games. 2024 week 18 and Team Methot are left out.'); }
  }
  // worst beats and best steals
  if(/(worst beat|unlucky loss|highest score.*(lost|loss)|lost with|scored .* and lost|best steal|lowest score.*(won|win)|won with)/.test(t)){
    const d = luckGamesData(), steal = /(steal|lowest score.*(won|win)|won with)/.test(t), list = (steal?d.steals:d.worst).slice(0,listN);
    return out(steal ? `Best steal: <b>${nm(list[0].wo)}</b> won with only ${f1(list[0].wS)} in ${list[0].year} week ${list[0].week}.` : `Worst beat: <b>${nm(list[0].lo)}</b> scored ${f1(list[0].lS)} in ${list[0].year} week ${list[0].week} and still lost.`, table(['When','Team','Score','Opponent'], list.map(r=>[`${r.year} wk ${r.week}`, nm(steal?r.wo:r.lo), f1(steal?r.wS:r.lS), `${nm(steal?r.lo:r.wo)} ${f1(steal?r.lS:r.wS)}`])), 'Regular season only.');
  }
  return null;
}
// ---- Player Finder (Analytics): any player, any week range ----
function playerFinderHtml(){
  const ys = Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>b-a);
  const owners = allOwnerIdsSorted().filter(i=>i!=='rm2');
  return `<div id="jump-playerfinder" class="section-title" style="margin-top:32px">${iconSvg('target')}Player Finder <span class="sub">points for any player over any stretch of weeks</span></div>
  <div class="card" style="padding:12px 16px">
    <div class="pf-bar">
      <label>Player<input id="pfName" type="search" placeholder="Name contains" oninput="pfRun()"></label>
      <label>Season<select id="pfYear" onchange="pfRun()"><option value="">All</option>${ys.map(y=>`<option value="${y}">${y}</option>`).join('')}</select></label>
      <label>From week<input id="pfFrom" type="number" min="1" max="18" placeholder="1" oninput="pfRun()"></label>
      <label>To week<input id="pfTo" type="number" min="1" max="18" placeholder="18" oninput="pfRun()"></label>
      <label>Position<select id="pfPos" onchange="pfRun()"><option value="">All</option>${['QB','RB','WR','TE','K','D/ST'].map(p=>`<option>${p}</option>`).join('')}</select></label>
      <label>Team<select id="pfOwner" onchange="pfRun()"><option value="">All</option>${owners.map(o=>`<option value="${o}">${currentTeamName(o)}</option>`).join('')}</select></label>
    </div>
    <div id="pfOut"></div>
    <p class="note" style="margin:8px 0 0">Started points count only weeks the player sat in a starting slot. Rows split by team, so a traded player shows one line per owner. Team Methot is left out.</p>
  </div>`;
}
function pfRun(){
  const out = document.getElementById('pfOut'); if(!out) return;
  const v = id=>{ const e = document.getElementById(id); return e ? e.value : ''; };
  const name = v('pfName').trim().toLowerCase(), yr = v('pfYear'), from = +v('pfFrom')||1, to = +v('pfTo')||99, pos = v('pfPos'), own = v('pfOwner');
  const m = {};
  askPlayerRows().forEach(r=>{
    if(yr && r.y!==+yr) return; if(r.w<from || r.w>to) return; if(pos && r.pos!==pos) return; if(own && r.o!==own) return; if(name && !r.n.toLowerCase().includes(name)) return;
    const key = r.k+'|'+r.o+(yr?'':'|'+r.y); const e = m[key] = m[key]||{n:r.n,k:r.k,pos:r.pos,o:r.o,y:r.y,weeks:0,st:0,pts:0,bp:0,best:null};
    e.weeks++; if(r.bench){ e.bp += r.pts; } else { e.st++; e.pts += r.pts; if(!e.best||r.pts>e.best.pts) e.best = r; }
  });
  const list = Object.values(m).sort((a,b)=>b.pts-a.pts);
  if(!list.length){ out.innerHTML = '<p class="note">No players match those filters.</p>'; return; }
  const show = list.slice(0,50);
  out.innerHTML = `<p class="note" style="margin:6px 0">${list.length} result${list.length>1?'s':''}${list.length>50?', top 50 shown':''}.</p><div class="table-wrap"><table class="table-compact"><thead><tr><th>Player</th><th>Pos</th><th>Team</th>${yr?'':'<th class="num-cell">Season</th>'}<th class="num-cell">Weeks</th><th class="num-cell">Starts</th><th class="num-cell">Started pts</th><th class="num-cell">Per start</th><th class="num-cell">Bench pts</th><th class="num-cell">Best start</th></tr></thead><tbody>${show.map(e=>`<tr><td>${almL('player',e.k,e.n)}</td><td>${e.pos}</td><td>${currentTeamName(e.o)}</td>${yr?'':`<td class="num-cell">${e.y}</td>`}<td class="num-cell">${e.weeks}</td><td class="num-cell">${e.st}</td><td class="num-cell" style="font-weight:700">${e.pts.toFixed(1)}</td><td class="num-cell">${e.st?(e.pts/e.st).toFixed(1):'&mdash;'}</td><td class="num-cell">${e.bp.toFixed(1)}</td><td class="num-cell">${e.best?e.best.pts.toFixed(1)+' <span class="note">wk '+e.best.w+'</span>':'&mdash;'}</td></tr>`).join('')}</tbody></table></div>`;
}

// ===================== QUEUE PACK 6: interactive league map =====================
let _om = {mode:'home', sel:null};
function omIds(){ return allOwnerIdsSorted().filter(i=>i!=='rm2' && TEAM_LOCATIONS[i] && MAP_PTS[LOC_KEY[i]]); }
function omSeries(a,b){ const gs = almPairGames(a,b); let w=0,l=0; gs.forEach(g=>{ if((g.oA===a)===(g.sA>g.sB)) w++; else l++; }); return {w,l,n:gs.length}; }
function omToolbarHtml(){
  const ids = omIds();
  const b = (m,l)=>`<button type="button" class="toggle-btn om-mode${_om.mode===m?' active':''}" data-m="${m}" onclick="omSet('${m}')">${l}</button>`;
  return `<div class="om-bar">${b('home','Hometowns')}${b('trades','Trade partners')}${b('rivals','Tightest rivalries')}<select id="omPick" onchange="omPick(this.value)"><option value="">Pick a team</option>${ids.map(i=>`<option value="${i}"${_om.sel===i&&_om.mode==='team'?' selected':''}>${currentTeamName(i)}</option>`).join('')}</select></div>`;
}
function omSet(m){ _om.mode = m; if(m!=='team') { const p = document.getElementById('omPick'); if(p) p.value=''; } omRender(); }
function omPick(id){ if(!id){ omSet('home'); return; } _om.sel = id; _om.mode = 'team'; omRender(); }
function omSelect(list){
  const ids = list.split(' '); const cur = ids.indexOf(_om.sel); _om.sel = ids[(cur+1)%ids.length]; _om.mode = 'team';
  const p = document.getElementById('omPick'); if(p) p.value = _om.sel; omRender();
}
function omRender(){
  const g = document.getElementById('omLines'), panel = document.getElementById('omPanel'); if(!g||!panel) return;
  document.querySelectorAll('.om-mode').forEach(b=>b.classList.toggle('active', b.dataset.m===_om.mode));
  const ids = omIds(); const nm = i=>currentTeamName(i);
  const line = (a,b,col,w,tip)=>{ const A = MAP_PTS[LOC_KEY[a]], B = MAP_PTS[LOC_KEY[b]]; if(!A||!B||LOC_KEY[a]===LOC_KEY[b]) return ''; return `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-opacity=".75"><title>${tip}</title></line>`; };
  let lines = '', html = '<p class="note" style="margin:6px 0 0">Pick a view above, or click a city dot to see how far that team is from everyone else and how the series stand.</p>';
  if(_om.mode==='trades'){
    const cnt = {}; TRADES.forEach(t=>{ if(t.teamA==='rm2'||t.teamB==='rm2'||!TEAM_LOCATIONS[t.teamA]||!TEAM_LOCATIONS[t.teamB]) return; const k = [t.teamA,t.teamB].sort().join('|'); cnt[k]=(cnt[k]||0)+1; });
    const pairs = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
    pairs.forEach(k=>{ const [a,b]=k.split('|'); lines += line(a,b,'#2e6f9e',1+cnt[k]*1.6,`${nm(a)} and ${nm(b)}: ${cnt[k]} trade${cnt[k]>1?'s':''}`); });
    html = pairs.length ? `<h4>Most frequent trade partners</h4>${almTable(['Pair','Trades','Miles apart'], pairs.slice(0,8).map(k=>{ const [a,b]=k.split('|'); return [`${nm(a)} and ${nm(b)}`, cnt[k], Math.round(milesBetween(TEAM_LOCATIONS[a],TEAM_LOCATIONS[b])).toLocaleString()]; }))}<p class="note">Line width shows trade count. Teams in the same city have no line.</p>` : '<p class="note">No trades on record.</p>';
  } else if(_om.mode==='rivals'){
    const rows = []; for(let i=0;i<ids.length;i++) for(let j=i+1;j<ids.length;j++){ const s = omSeries(ids[i],ids[j]); if(s.n>=5) rows.push({a:ids[i],b:ids[j],...s,d:Math.abs(s.w-s.l)}); }
    rows.sort((x,y)=>x.d-y.d||y.n-x.n); const top = rows.slice(0,12);
    top.forEach(r=>{ lines += line(r.a,r.b,'#c0572a',2+(r.n-4)*0.5,`${nm(r.a)} ${r.w}-${r.l} ${nm(r.b)}`); });
    html = `<h4>Series that stay closest</h4>${almTable(['Pair','Series','Meetings','Miles apart'], top.slice(0,8).map(r=>[`${nm(r.a)} and ${nm(r.b)}`, r.w===r.l?`tied ${r.w}-${r.l}`:`${nm(r.w>r.l?r.a:r.b)} ${Math.max(r.w,r.l)}-${Math.min(r.w,r.l)}`, r.n, Math.round(milesBetween(TEAM_LOCATIONS[r.a],TEAM_LOCATIONS[r.b])).toLocaleString()]))}<p class="note">Series with at least five meetings, ranked by how close the win-loss gap is. Line width grows with meetings.</p>`;
  } else if(_om.mode==='team' && _om.sel){
    const s = _om.sel, S = TEAM_LOCATIONS[s];
    const rows = ids.filter(o=>o!==s).map(o=>({o, d:milesBetween(S,TEAM_LOCATIONS[o]), ...omSeries(s,o), tr:TRADES.filter(t=>(t.teamA===s&&t.teamB===o)||(t.teamA===o&&t.teamB===s)).length})).sort((a,b)=>a.d-b.d);
    rows.forEach(r=>{ lines += line(s,r.o, r.n? (r.w>r.l?'#2e7d32':r.w<r.l?'#b23b3b':'#888') : '#888', 2, `${nm(s)} vs ${nm(r.o)}: ${r.w}-${r.l}, ${Math.round(r.d)} miles`); });
    const home = rows.filter(r=>r.d<30);
    html = `<h4>${almL('owner',s,nm(s))} <span class="note">${ownerName(s)} &middot; ${S.label}</span></h4>${home.length?`<p class="note" style="margin:0 0 6px">Same city: ${home.map(r=>nm(r.o)).join(', ')}. Series against them: ${home.reduce((a,r)=>a+r.w,0)}-${home.reduce((a,r)=>a+r.l,0)}.</p>`:''}${almTable(['Opponent','Home','Miles','Series','Trades'], rows.map(r=>[nm(r.o), TEAM_LOCATIONS[r.o].label.split(',')[0].replace(/^Middle of Nowhere$/,'Vermont').replace(/^Kalihi-Palama$/,'Honolulu'), Math.round(r.d).toLocaleString(), r.n?`${r.w}-${r.l}`:'&mdash;', r.tr||'']))}<p class="note">Lines are green where ${nm(s)} leads the series and red where it trails.</p>`;
  }
  g.innerHTML = lines; panel.innerHTML = html;
}

// ===================== QUEUE PACK 7: season calendar + draft room (opens in the offseason) =====================
function nflOpener(y){ const d = new Date(Date.UTC(y,8,1)); while(d.getUTCDay()!==1) d.setUTCDate(d.getUTCDate()+1); d.setUTCDate(d.getUTCDate()+3); return d; }
function weekKickoff(y,w){ const d = new Date(nflOpener(y)); d.setUTCDate(d.getUTCDate()+7*(w-1)); return d; }
function etOffsetHours(d){ // US daylight time: second Sunday of March to first Sunday of November
  const y = d.getUTCFullYear(); const nth = (m,n)=>{ const x = new Date(Date.UTC(y,m,1)); while(x.getUTCDay()!==0) x.setUTCDate(x.getUTCDate()+1); x.setUTCDate(x.getUTCDate()+7*(n-1)); return x; };
  const start = nth(2,2), end = nth(10,1); return (d>=start && d<end) ? 4 : 5; }
function etTime(date, hh, mm){ const iso = date.toISOString().slice(0,10); const off = etOffsetHours(date); return new Date(Date.parse(`${iso}T00:00:00Z`) + ((hh+off)*60+mm)*60000); }
function seasonPhase(now){
  now = now || new Date();
  const cur = currentSeasonInProgressYear(), latest = Math.max(...Object.keys(MATCHUPS).map(Number));
  if(cur){
    const regW = (FULL_SCHEDULE[cur]||[]).filter(w=>!w.playoff), reg = regW.length, played = (MATCHUPS[cur]||[]).filter(w=>!w.playoff).length;
    if(played<reg) return {key:'regular', year:cur, week:played+1, reg, label:`Week ${played+1} of ${reg}`, sentence:`The ${cur} regular season has ${reg-played} week${reg-played>1?'s':''} left.`};
    return {key:'playoffs', year:cur, week:played+1, reg, label:'Playoffs', sentence:`The ${cur} playoffs are under way.`};
  }
  const next = latest+1;
  if(now.getTime() < Date.UTC(next,7,1)) return {key:'offseason', year:next, label:'Offseason', sentence:`${latest} is complete. The ${next} draft room is open for prep.`};
  if(now.getTime() < nflOpener(next).getTime()) return {key:'preseason', year:next, label:'Preseason', sentence:`The ${next} season kicks off ${nflOpener(next).toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})}.`};
  return {key:'regular', year:next, week:1, reg:14, label:'Week 1', sentence:`The ${next} season is starting.`};
}
function seasonEvents(now){
  now = now || new Date(); const ph = seasonPhase(now), ev = []; const fmt = d=>d.toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET';
  const add = (title, when, note)=>{ if(when.getTime()>=now.getTime()-3600000) ev.push({title, when, note:note||'', text:fmt(when)}); };
  if(ph.key==='regular' || ph.key==='playoffs'){
    const y = ph.year, playoffWk = (FULL_SCHEDULE[y]||[]).filter(w=>w.playoff).map(w=>w.w);
    const lastReg = ph.reg||14, weeks = []; for(let w=ph.week; w<=lastReg+3; w++) weeks.push(w);
    weeks.slice(0,4).forEach(w=>{ const k = weekKickoff(y,w); const isP = w>lastReg; add(`${isP?'Playoff round':'Week'} ${isP?w-lastReg:w}: lineups lock`, etTime(k,20,15), 'Thursday Night Football kickoff'); const tue = new Date(k); tue.setUTCDate(tue.getUTCDate()+5); add(`${isP?'Playoff round':'Week'} ${isP?w-lastReg:w}: scores final`, etTime(tue,9,0), 'Monday Night Football is done; the Gazette recap follows'); });
    if(ph.key==='regular'){ const po = weekKickoff(y,lastReg+1); add('Playoffs begin', etTime(po,20,15), `${CURRENT_SEASON_PLAYOFF_SPOTS} of 12 teams qualify`); }
  } else {
    const y = ph.year;
    add('Draft room open: prep and mock drafts', new Date(Math.max(now.getTime(), Date.UTC(y-1,11,1))), 'Draft position comes from the March Madness pool (Article VII)');
    add(`Draft position selection deadline (winner)`, etTime(new Date(Date.UTC(y,6,31)),23,59), 'Article VII: the pool winner must select by July 31, then 24 hours per pick');
    add(`NFL kickoff`, etTime(nflOpener(y),20,15), `${y} season opener`);
    add('New season setup', etTime(new Date(Date.UTC(y,8,1)),9,0), 'Season rollover and the first-week checklist');
  }
  return ev.sort((a,b)=>a.when-b.when);
}
function seasonIcs(){
  const ev = seasonEvents(); const z = d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Wofford League//Season Calendar//EN','CALSCALE:GREGORIAN'];
  ev.forEach((e,i)=>{ lines.push('BEGIN:VEVENT',`UID:wofford-${z(e.when)}-${i}@wofford-league`,`DTSTAMP:${z(new Date())}`,`DTSTART:${z(e.when)}`,`DTEND:${z(new Date(e.when.getTime()+1800000))}`,`SUMMARY:${e.title.replace(/[,;]/g,' ')}`,`DESCRIPTION:${e.note.replace(/[,;]/g,' ')}`,'END:VEVENT'); });
  lines.push('END:VCALENDAR'); return lines.join('\r\n');
}
function seasonDownloadIcs(){ const blob = new Blob([seasonIcs()], {type:'text/calendar'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wofford-league-calendar.ics'; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function draftRoomLive(){ const k = seasonPhase().key; return k==='offseason' || k==='preseason'; }
function draftRoomOpen(){ return true; }
function seasonBannerHtml(){
  let ph, ev; try{ ph = seasonPhase(); ev = seasonEvents(); }catch(e){ return ''; }
  const next = ev.slice(0,4);
  const act = ph.key==='regular' ? `<button type="button" class="toggle-btn" onclick="goToPage('Playoffs')">Season Simulator</button>` : (draftRoomOpen() ? `<button type="button" class="toggle-btn" onclick="_transactionsSubTab='Draft Room';currentPage='Transactions';renderNav();renderPage();window.scrollTo(0,0)">Draft Room</button>` : '');
  return `<div class="card cal-card"><div class="cal-top"><span class="cal-phase">${ph.label}</span><span class="note">${ph.sentence}</span></div>${next.length?`<ul class="cal-list">${next.map(e=>`<li><b>${e.title}</b><span class="note"> ${e.text}</span></li>`).join('')}</ul>`:''}<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${act}<button type="button" class="toggle-btn" onclick="seasonDownloadIcs()">Add to calendar</button></div></div>`;
}

// ---- Draft Room (static prep tools) ----
function draftPool(){
  const ys = Object.keys(EXTRAS.pre||{}).map(Number).sort((a,b)=>b-a); if(!ys.length) return [];
  return (EXTRAS.pre[ys[0]].players||[]).filter(p=>p.pts!=null).slice().sort((a,b)=>b.pts-a.pts).map((p,i)=>({...p, rank:i+1}));
}
function draftRoomSlotRows(){
  const rows = [];
  Object.keys(DRAFTS).map(Number).sort().forEach(y=>{ const d = DRAFTS[y]; (d.order||[]).forEach((o,i)=>{ const pk = (d.picks||[]).find(p=>p.round===1&&p.pick===i+1); const fin = SEASONS[y] ? (SEASONS[y].find(t=>t.owner===o)||{}).rank : null; rows.push({y,slot:i+1,o,pick:pk,fin}); }); });
  return rows;
}
function draftRoomHtml(){
  const pool = draftPool(), nextYear = seasonPhase().year;
  const byPos = {}; pool.forEach(p=>{ (byPos[p.pos]=byPos[p.pos]||[]).push(p); });
  const posOrder = ['QB','RB','WR','TE'].filter(p=>byPos[p]);
  const cheat = posOrder.map(pos=>`<div><h4>${pos}</h4>${almTable(['#','Player','Pts','Rank'], byPos[pos].slice(0,12).map((p,i)=>[i+1, almL('player',_askNorm(p.n),p.n)+` <span class="note">${p.pro||''}</span>`, p.pts.toFixed(0), p.rank]))}</div>`).join('');
  const slot = {}; draftRoomSlotRows().forEach(r=>{ (slot[r.slot]=slot[r.slot]||[]).push(r); });
  const slotRows = Object.keys(slot).map(Number).sort((a,b)=>a-b).map(s=>[s, slot[s].map(r=>`${r.y}: ${r.pick?r.pick.player+' ('+r.pick.position+')':'n/a'}${r.fin?`, finished #${r.fin}`:''}`).join('<br>')]);
  const rounds = {}; Object.keys(DRAFTS).forEach(y=>(DRAFTS[y].picks||[]).forEach(p=>{ const r = rounds[p.round]=rounds[p.round]||{n:0,QB:0,RB:0,WR:0,TE:0,K:0,'D/ST':0}; r.n++; if(r[p.position]!=null) r[p.position]++; }));
  const posShare = Object.keys(rounds).map(Number).sort((a,b)=>a-b).slice(0,10).map(r=>{ const x = rounds[r], pc = k=>Math.round(x[k]/x.n*100)+'%'; return [r, pc('QB'), pc('RB'), pc('WR'), pc('TE'), pc('K')+' / '+pc('D/ST')]; });
  return `<div class="section-title">Draft Room <span class="sub">${nextYear} draft prep, built from the three drafts on record</span></div>
    ${draftRoomLive()?'':'<div class="note" style="margin:6px 0 10px"><b>Preview.</b> The Draft Room is open to everyone from the offseason; until then the pool ranks players by their 2026 points.</div>'}
  <div class="card" style="padding:12px 16px">
    <p style="margin:0 0 6px">Draft position for ${nextYear} comes from the March Madness bracket pool (Article VII): the pool winner picks a slot first, then each team has 24 hours from the prior selection. Until it is set, use the tools below to plan for any slot.</p>
    <p class="note" style="margin:0">Player values below are ${pool.length?'the ' + Object.keys(EXTRAS.pre).sort().pop() + ' season points':'not loaded yet'}. Next year's ADP is added when ESPN opens the new season.</p>
  </div>
  <div class="section-title minor" style="margin-top:16px">Mock draft</div>
  <div class="card" style="padding:12px 16px">
    <div class="pf-bar"><label>Your slot<select id="mdSlot">${Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select></label><label>Rounds<select id="mdRounds">${[8,12,16].map(n=>`<option${n===16?' selected':''}>${n}</option>`).join('')}</select></label><label>Chaos<select id="mdChaos"><option value="1">Low</option><option value="2" selected>Normal</option><option value="3">High</option></select></label><label>&nbsp;<button type="button" class="toggle-btn active" onclick="mockDraftRun()">Run a mock</button></label></div>
    <div id="mdOut"><p class="note">Pick a slot and run a mock. Every run is different.</p></div>
  </div>
  <div class="section-title minor" style="margin-top:16px">Positional runs by round</div>
  <div class="card" style="padding:12px 16px">${almTable(['Round','QB','RB','WR','TE','K / D/ST'], posShare)}<p class="note" style="margin:6px 0 0">Share of each round's picks at each position across ${Object.keys(DRAFTS).length} drafts.</p></div>
  <div class="section-title minor" style="margin-top:16px">What each slot has produced</div>
  <div class="card" style="padding:12px 16px">${almTable(['Slot','First-round pick and team finish by year'], slotRows)}</div>
  <div class="section-title minor" style="margin-top:16px">Cheat sheet by position</div>
  <div class="card" style="padding:12px 16px"><div class="alm-grid">${cheat}</div><p class="note" style="margin:6px 0 0">Ranked by last season's points. "Rank" is the overall rank among all players.</p></div>
  <div class="section-title minor" style="margin-top:16px">After the draft</div>
  <div class="card" style="padding:12px 16px"><p style="margin:0">Draft grades, value against ADP and the class-by-class comparison appear on the Draft tab as soon as the picks are in.</p></div>`;
}
function mockDraftRun(){
  const pool = draftPool(); const out = document.getElementById('mdOut'); if(!out || !pool.length) return;
  const slot = +document.getElementById('mdSlot').value, rounds = +document.getElementById('mdRounds').value, chaos = +document.getElementById('mdChaos').value;
  const caps = {QB:3, RB:7, WR:7, TE:3}; const avail = pool.filter(p=>caps[p.pos]!=null).map(p=>({...p})); const n = 12;
  const roster = Array.from({length:n},()=>({QB:0,RB:0,WR:0,TE:0,picks:[]}));
  const board = [];
  for(let r=1;r<=rounds;r++){ const order = r%2? Array.from({length:n},(_,i)=>i) : Array.from({length:n},(_,i)=>n-1-i);
    order.forEach(t=>{
      const cand = avail.filter(p=>roster[t][p.pos]<caps[p.pos] && !(p.pos==='QB' && r<4 && roster[t].QB>=1) && !(p.pos==='TE' && r<3 && roster[t].TE>=1)).slice(0, 6+chaos*3);
      if(!cand.length) return;
      const w = cand.map((p,i)=>Math.exp(-i/(1+chaos*0.9)) * (p.pos==='QB'&&r<5?0.45:1) * (p.pos==='TE'&&r<4?0.55:1) * ((roster[t][p.pos]>=2&&r<8)?0.6:1));
      let x = Math.random()*w.reduce((a,b)=>a+b,0), k = 0; for(;k<w.length;k++){ x-=w[k]; if(x<=0) break; } const pick = cand[Math.min(k,cand.length-1)];
      avail.splice(avail.findIndex(a=>a.id===pick.id),1); roster[t][pick.pos]++; roster[t].picks.push({r,p:pick}); board.push({r,t,p:pick});
    }); }
  const mine = roster[slot-1].picks;
  const grid = Array.from({length:rounds},(_,i)=>`<tr><th>${i+1}</th>${Array.from({length:n},(_,t)=>{ const b = board.find(x=>x.r===i+1&&x.t===t); return `<td class="${t===slot-1?'md-me':''}">${b?`<span class="md-pos md-${b.p.pos}">${b.p.pos}</span> ${b.p.n.split(' ').slice(-1)[0]}`:''}</td>`; }).join('')}</tr>`).join('');
  out.innerHTML = `<h4 style="margin:4px 0">Your picks from slot ${slot}</h4>${almTable(['Round','Player','Pos','Last season pts'], mine.map(x=>[x.r, x.p.n, x.p.pos, x.p.pts.toFixed(0)]))}<h4 style="margin:12px 0 4px">Full board</h4><div class="table-wrap"><table class="md-grid"><thead><tr><th>Rd</th>${Array.from({length:n},(_,t)=>`<th class="${t===slot-1?'md-me':''}">${t+1}</th>`).join('')}</tr></thead><tbody>${grid}</tbody></table></div><p class="note" style="margin:6px 0 0">Snake draft. Each team picks near the top of the remaining pool with some randomness, and avoids early duplicates at quarterback and tight end. Kickers and defenses are left out.</p>`;
}

function pagePlayoffs(){
  const years = Object.keys(MATCHUPS).map(Number);
  const year = Math.max(...years);
  const hasReal = PLAYOFF_QUALIFIERS[year] && (MATCHUPS[year]||[]).some(w=>w.playoff);
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  return `
  <div class="section-title" style="margin-top:6px">Playoffs <span class="sub">${year} &middot; ${spots} of ${allOwnerIdsSorted().filter(i=>i!=='rm2').length} teams qualify</span></div>
  ${liveOddsPanelHtml(year) || asOfHtml()}
  ${seasonSimulatorHtml()}
  <div class="section-title minor" style="margin-top:14px">Clinching Picture</div>
  <div class="card" style="padding:10px 14px">${renderClinchTableHtml(year)}</div>
  <div class="section-title" style="margin-top:24px">Bracket <span class="sub">${hasReal?'as it has played out':'projected from the standings today'}</span></div>
  ${hasReal ? renderBracketHtml(year) : renderProjectedBracketHtml(year)}
  <div id="jump-tiebreakers" class="section-title" style="margin-top:24px">How Seeding and Ties Work</div>
  <div class="card tb-card" style="padding:12px 16px">
    <ol class="tb-steps">
      <li><b>Division winners take the top seeds.</b> The East leader and the West leader are seeded ahead of every wild card, whatever the records say. Between them, more wins comes first.</li>
      <li><b>Wild cards fill the remaining spots.</b> The next-best records league-wide get in until ${spots} teams are set.${amBadgeFor("playoff-spots")}</li>
      <li><b>Total points for breaks every tie.</b> Two teams on the same record are separated by points scored over the whole regular season (Bylaws, Article V). Head-to-head record is not used.${amBadgeFor("tiebreaker")}</li>
      <li><b>Higher seed gets +5 points</b> in each playoff round as home-field advantage.${amBadgeFor("home-field")}</li>
      <li><b>No reseeding after Round 1.</b> The bracket is fixed once the field is set.${amBadgeFor("reseed")}</li>
      <li><b>Last place is separate.</b> A tie for the worst record goes to the losers bracket (the consolation ladder), not to points.${amBadgeFor("last-place")}</li>
    </ol>
    <div class="section-title minor" style="margin:14px 0 6px">Ties that matter right now</div>
    ${renderTiebreakerLiveHtml(year)}
  </div>
  ${tiebreakerExplainerHtml()}
  ${playoffPathHtml()}
  ${seedHistoryHtml()}
  ${homeFieldEdgeHtml()}`;
}

