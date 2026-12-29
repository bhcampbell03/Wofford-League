/* ============ DASHBOARD: PLAYOFF PANEL ============ */
// Once the regular season is over the Playoff Race strip has nothing left to say, so the
// Dashboard shows the playoff weeks instead: each round's results as they stand, then the
// next round's pairings. Recorded playoff scores already include the higher seed's +5.
function renderDashPlayoffsHtml(year){
  const seeds = motionSeeds(year);
  if(!seeds) return null;
  const seedOf = {}; seeds.forEach((o,i)=>{ seedOf[o] = i+1; });
  const weeks = (MATCHUPS[year]||[]).filter(w=>w.playoff).sort((a,b)=>a.w-b.w);
  const sched = (FULL_SCHEDULE[year]||[]).filter(w=>w.playoff).sort((a,b)=>a.w-b.w);
  const lastPlayed = weeks.length ? weeks[weeks.length-1].w : 0;
  const next = sched.find(w=>w.w>lastPlayed);
  const alive = new Set(seeds);
  const nm = (t)=>currentTeamName(ownerForTeam(year,t));
  const tag = (o)=>seedOf[o] ? `<span class="dpo-seed">#${seedOf[o]}</span>` : '';
  const rowFor = (tA,sA,tB,sB)=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(oA==='rm2' || oB==='rm2') return '';
    const title = alive.has(oA) && alive.has(oB);
    const played = typeof sA==='number' && typeof sB==='number';
    const aWin = played && sA>sB, bWin = played && sB>sA;
    const cell = (o,t,s,win)=>`<span class="dpo-t${win?' win':''}">${tag(o)} ${nm(t)}</span><span class="dpo-s${win?' win':''}">${played?s.toFixed(1):''}</span>`;
    if(played && title){ alive.delete(aWin?oB:oA); }
    return `<div class="dpo-g${title?' title':''}">${cell(oA,tA,sA,aWin)}${cell(oB,tB,sB,bWin)}</div>`;
  };
  const block = (label, wk, games)=>`<div class="dpo-wk"><div class="dpo-h">Week ${wk} &middot; ${label}</div>${games}</div>`;
  const played = weeks.map(w=>block(w.playoff, w.w, w.g.map(([tA,sA,tB,sB])=>rowFor(tA,sA,tB,sB)).join('')));
  const upcoming = next ? block((next.playoff||'Playoffs')+' &middot; next', next.w, next.g.map(([tA,tB])=>rowFor(tA,null,tB,null)).join('')) : '';
  if(!played.length && !upcoming) return null;
  const css = `<style>
    .dpo-wk{margin-bottom:10px}.dpo-h{font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-bottom:3px}
    .dpo-g{display:grid;grid-template-columns:1fr auto;gap:0 10px;padding:4px 0;border-top:1px solid var(--line);font-size:12.5px}
    .dpo-g.title{border-left:3px solid var(--gold-deep);padding-left:8px}
    .dpo-t.win,.dpo-s.win{font-weight:800}.dpo-s{text-align:right;font-variant-numeric:tabular-nums}
    .dpo-seed{display:inline-block;min-width:20px;font-size:10.5px;font-weight:700;color:var(--muted)}
  </style>`;
  return css + played.join('') + upcoming + `<p class="note" style="margin:2px 0 0;font-size:10.5px">Gold bar = championship bracket. Scores include the +5 for the higher seed.</p>`;
}
