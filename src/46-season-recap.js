/* ============ SEASON RECAP: one page per season, built from the data ============ */
let _recapYear = null;
function recapYears(){ return awardsYears().filter(y=>(MATCHUPS[y]||[]).some(w=>w.g.some(g=>g[1]>0||g[3]>0))); }
const RECAP_ROUNDS = ["Wild Card","Semifinal","Championship"];
// The champion's road: each playoff game they played, with opponent and score (a bye shows as one line).
function recapTitlePath(y, champ){
  const po = (MATCHUPS[y]||[]).filter(w=>w.playoff).sort((a,b)=>a.w-b.w), out = [];
  po.forEach((wk,i)=>{
    const g = wk.g.find(x=>ownerForTeam(y,x[0])===champ || ownerForTeam(y,x[2])===champ);
    const name = RECAP_ROUNDS[i + (po.length<3 ? 3-po.length : 0)] || 'Round '+(i+1);
    if(!g){ out.push(`${name}: bye`); return; }
    const mine = ownerForTeam(y,g[0])===champ, opp = ownerForTeam(y,mine?g[2]:g[0]), ms = mine?g[1]:g[3], os = mine?g[3]:g[1];
    out.push(`${name}: ${ms>os?'beat':'lost to'} ${currentTeamName(opp)} ${Math.max(ms,os).toFixed(1)}&ndash;${Math.min(ms,os).toFixed(1)}`);
  });
  return out;
}
// Starter points per player for one owner across a season.
function recapTopPlayer(y, owner){
  const tot = {};
  Object.values(PLAYER_SCORES[y]||{}).forEach(wk=>Object.keys(wk).forEach(team=>{ if(ownerForTeam(y,team)!==owner) return;
    (wk[team]||[]).forEach(r=>{ if(r.bench) return; const k = r.name+'|'+r.pos; tot[k] = (tot[k]||0)+r.pts; }); }));
  const best = Object.keys(tot).sort((a,b)=>tot[b]-tot[a])[0]; if(!best) return null;
  const [name,pos] = best.split('|'); return {name,pos,pts:tot[best]};
}
function recapUpset(y){
  let best = null;
  const take = (p, week, win, lose, ws, ls, by)=>{ if(!best || p<best.p) best = {p, week, win, lose, ws, ls, by}; };
  const hasSched = !!(FULL_SCHEDULE[y]||[]).length;
  (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(w=>{
    if(hasSched){ try{ const gs = projWeek(y,w.w); if(gs){ gs.forEach(g=>{ if(g.actualA==null||g.actualA===g.actualB) return;
      const winA = g.actualA>g.actualB; take(winA?g.pa:1-g.pa, w.w, winA?g.a:g.b, winA?g.b:g.a, Math.max(g.actualA,g.actualB), Math.min(g.actualA,g.actualB), 'model'); }); return; } }catch(e){} }
    const R = computeEloRatingsThrough(y, w.w-1);
    w.g.forEach(([tA,sA,tB,sB])=>{ if(sA===sB) return; const a = ownerForTeam(y,tA), b = ownerForTeam(y,tB); if(R[a]==null||R[b]==null) return;
      const pa = 1/(1+Math.pow(10,(R[b]-R[a])/ELO_DIVISOR)), winA = sA>sB;
      take(winA?pa:1-pa, w.w, winA?a:b, winA?b:a, Math.max(sA,sB), Math.min(sA,sB), 'Elo'); });
  });
  return best;
}
function recapModel(y){
  try{ const weeks = modelPlayedWeeks(y).filter(w=>w>=3); if(!weeks.length) return null;
    const d = reportCardData(y, weeks[weeks.length-1]), calls = d.perWeek.reduce((s,p)=>s+p.calls,0), right = d.perWeek.reduce((s,p)=>s+p.right,0);
    const mae = projMean(d.perWeek.filter(p=>p.mae!=null).map(p=>p.mae)); return calls ? {calls, right, mae} : null; }catch(e){ return null; }
}
function pageSeasonRecap(){
  const years = recapYears(); if(!years.length) return '<div class="section-title">Season Recap</div><p class="note">No seasons on record yet.</p>';
  if(!_recapYear || !years.includes(_recapYear)) _recapYear = years[0];
  const y = _recapYear, A = computeSeasonAwards(y), fin = SEASONS[y], done = !!fin;
  const sel = `<label class="note">Season <select onchange="_recapYear=+this.value;renderPage()">${years.map(v=>`<option value="${v}" ${v===y?'selected':''}>${v}</option>`).join('')}</select></label>`;
  if(!A) return `<div class="section-title">Season Recap</div>${sel}<p class="note">No games on record for ${y}.</p>`;
  const nm = id=>currentTeamName(id), li = (k,v)=>v?`<li><b>${k}.</b> ${v}</li>`:'';
  const champ = A.champ, path = champ ? recapTitlePath(y, champ) : [];
  const banner = champ ? `<div class="card" style="padding:16px 20px;margin:12px 0;border-left:5px solid var(--gold)"><div class="note" style="margin:0">${y} champion</div>
      <div style="font:italic 700 28px var(--f-title)">${nm(champ)}</div>
      <div style="margin-top:4px">${A.runnerUp?`Runner-up: ${nm(A.runnerUp)}. `:''}${A.topSeed?`Regular-season #1: ${nm(A.topSeed)}.`:''}</div>
      ${path.length?`<ul style="margin:8px 0 0;padding-left:18px;font-size:14px">${path.map(p=>`<li>${p}</li>`).join('')}</ul>`:''}</div>`
    : `<p class="note" style="margin:10px 0">${y} is still in progress. This page fills in as the season finishes.</p>`;
  const mvp = A.mvp ? `${plLink(A.mvp.name,A.mvp.pos)} (${A.mvp.pos})` : '';
  const up = recapUpset(y), mod = recapModel(y);
  const tr = tradeSideRows().filter(r=>r.t.year===y && !r.inProgress).sort((a,b)=>b.net-a.net), bestT = tr[0], worstT = tr[tr.length-1];
  const trTxt = r=>r?`${nm(r.owner)} got ${r.got.join(', ')} for ${r.gave.join(', ')} (${r.net>0?'+':'−'}${Math.abs(r.net).toFixed(1)} PAR)`:'';
  const honors = `<ul style="margin:0;padding-left:18px;line-height:1.7">
    ${li('MVP',mvp)}${li('Scoring champion',A.scoringChamp?nm(A.scoringChamp):'')}${li('Best defense',A.bestDefense?nm(A.bestDefense):'')}
    ${li('Highest score',A.topWeek?`${nm(ownerForTeam(y,A.topWeek.team))}, ${A.topWeek.s.toFixed(1)} in week ${A.topWeek.wk}`:'')}
    ${li('Biggest blowout',A.blowout?`${currentTeamName(ownerForTeam(y,A.blowout.w))} over ${currentTeamName(ownerForTeam(y,A.blowout.l))}, ${A.blowout.ws.toFixed(1)}&ndash;${A.blowout.ls.toFixed(1)} (week ${A.blowout.wk})`:'')}
    ${li('Biggest upset',up?`${nm(up.win)} beat ${nm(up.lose)} ${up.ws.toFixed(1)}&ndash;${up.ls.toFixed(1)} in week ${up.week}, a ${pct0(up.p)} pregame chance by the ${up.by}`:'')}
    ${li('Luckiest / unluckiest',A.luckiest&&A.unluckiest?`${nm(A.luckiest.id)} / ${nm(A.unluckiest.id)}`:'')}
    ${li('Most improved',A.mostImproved?`${nm(A.mostImproved.id)} (${A.mostImproved.from} to ${A.mostImproved.to})`:'')}
    ${li('Best trade',trTxt(bestT))}${li('Worst trade',tr.length>1?trTxt(worstT):'')}
    ${li('Model record',mod?`picked ${mod.right} of ${mod.calls} games (${pct0(mod.right/mod.calls)}), average team-score miss ${mod.mae.toFixed(1)}`:'')}</ul>`;
  let allL = ''; try{ const T = paAllLeague(y)[0];
    allL = `<div class="section-title minor" style="margin-top:22px">All-League First Team</div><p style="margin:0">${['QB','RB','WR','TE','FLEX','K','D/ST'].map(k=>(T[k]||[]).filter(Boolean).map(p=>plLink(p.name,p.pos)+(p.pos==='D/ST'?'':` <span class="note" style="margin:0">${k==='FLEX'?'FLEX':p.pos}</span>`)).join(', ')).filter(Boolean).join(' &middot; ')}</p>`; }catch(e){}
  // Year-end card for every owner.
  const owners = (done ? fin.map(r=>r.owner) : computeCurrentStandings(y).map(r=>r.owner)).filter(id=>id!=='rm2');
  const stand = {}; computeCurrentStandings(y).forEach((r,i)=>{ stand[r.owner] = Object.assign({seed:i+1}, r); });
  const pfRank = {}; Object.values(stand).sort((a,b)=>b.pf-a.pf).forEach((r,i)=>{ pfRank[r.owner] = i+1; });
  const cards = owners.map((id,i)=>{
    const s = stand[id]; if(!s) return '';
    const finish = done ? (fin.find(r=>r.owner===id)||{}).rank : null;
    let best = null; (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(w=>w.g.forEach(g=>[[g[0],g[1]],[g[2],g[3]]].forEach(([t,sc])=>{ if(ownerForTeam(y,t)===id && (!best||sc>best.sc)) best = {sc,wk:w.w}; })));
    const tp = recapTopPlayer(y,id), lk = (()=>{ try{ return luckRating(id,y); }catch(e){ return null; } })();
    return `<div class="card" style="padding:10px 14px">
      <div style="display:flex;justify-content:space-between;gap:8px"><b>${nm(id)}</b><span class="note" style="margin:0">${finish?'Finished #'+finish:'Seed '+s.seed}${id===champ?' &middot; champion':''}</span></div>
      <div style="font-size:13px;line-height:1.7;margin-top:4px">Record ${s.w}-${s.l}${s.t?'-'+s.t:''} &middot; ${s.pf.toFixed(1)} PF (${pfRank[id]}${['th','st','nd','rd'][(pfRank[id]%100>10&&pfRank[id]%100<14)?0:Math.min(pfRank[id]%10,4)%4]||'th'})<br>
        ${best?`Best week: ${best.sc.toFixed(1)} (week ${best.wk})<br>`:''}${tp?`Top player: ${plLink(tp.name,tp.pos)}, ${tp.pts.toFixed(1)} starter points<br>`:''}${lk&&lk.luck!=null?`Luck: ${lk.luck>0?'+':''}${lk.luck.toFixed(1)} wins`:''}</div></div>`; }).join('');
  return `<div class="section-title">${iconSvg('trophy')||''}Season Recap <span class="sub">${y}${done?'':' &middot; in progress'}</span></div>${sel}${banner}${honors}${allL}
    <div class="section-title minor" style="margin-top:22px">Year-end cards</div><div class="grid cols-3" style="gap:10px">${cards}</div>`;
}
