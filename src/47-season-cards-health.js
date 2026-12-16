// ===================== Season report cards (Team page) and League Health (Analytics) =====================
const _tscYear = {};
function tscLuckGrades(y){
  const L = luckByOwner(y), ids = Object.keys(L); if(ids.length<4) return {};
  const v = ids.map(o=>L[o]), m = v.reduce((a,b)=>a+b,0)/v.length, sd = Math.sqrt(v.reduce((a,b)=>a+(b-m)*(b-m),0)/v.length) || 1;
  const out = {}; ids.sort((a,b)=>L[b]-L[a]).forEach((o,i)=>{ out[o] = {luck:L[o], score:Math.max(45, Math.min(100, 76 + 11*(L[o]-m)/sd)), rank:i+1, of:ids.length}; }); return out;
}
function tscEvidence(id, y){
  const ev = {}, t = (SEASONS[y]||[]).find(x=>x.owner===id); if(!t) return ev;
  const all = SEASONS[y], g = t.w+t.l, lg = all.reduce((a,x)=>a+(x.pf||0),0)/all.reduce((a,x)=>a+x.w+x.l,0);
  ev.results = `${t.w}&ndash;${t.l}, finished ${fgOrd(t.rank)}`;
  const pf = fgPlayoffFlags(y, id); ev.playoffs = pf ? (pf.title ? 'Won the title' : pf.made ? (pf.semi ? 'Reached the semifinals' : 'Made the playoffs') : 'Missed the playoffs') : '';
  if(t.pf!=null) ev.scoring = `${(t.pf/g).toFixed(1)} per game against a league average of ${lg.toFixed(1)}`;
  try{ const rows = adpValueRows(y); if(rows){ const mine = rows.filter(r=>r.owner===id).sort((a,b)=>b.jump-a.jump); if(mine.length){ const avg = mine.reduce((a,r)=>a+r.jump,0)/mine.length; ev.drafting = `Average ADP jump ${avg>=0?'+':''}${avg.toFixed(1)}; best pick ${mine[0].name} (${mine[0].pos}${mine[0].posFinish}, +${mine[0].jump})`; } } }catch(e){}
  try{ const w = waiverValues().filter(r=>r.year===y&&r.owner===id); if(w.length){ const net = w.reduce((a,r)=>a+r.net,0), top = w.slice().sort((a,b)=>b.net-a.net)[0]; ev.waivers = `${w.length} claims, ${net>=0?'+':''}${net.toFixed(0)} net started points; best was ${top.name} (+${top.net.toFixed(0)})`; } else ev.waivers = 'No scored claims'; }catch(e){}
  try{ let net = 0, n = 0, bestT = null; TRADES.filter(x=>x.year===y&&(x.teamA===id||x.teamB===id)).forEach(x=>{ const r = gradeTradeByPoints(x); if(!r) return; const v = x.teamA===id ? r.aNet : r.bNet; net += v; n++; if(!bestT||v>bestT.v) bestT = {v}; });
    ev.trades = n ? `${n} trade${n>1?'s':''}, ${net>=0?'+':''}${net.toFixed(0)} net points since the deals` : 'No trades'; }catch(e){}
  try{ const b = benchPointsLeftByOwner([y]).find(r=>r.owner===id); if(b && b.optimal>0) ev.lineup = `Started ${(100*b.actual/b.optimal).toFixed(1)}% of the best possible lineup, ${(b.optimal-b.actual).toFixed(0)} points left on the bench`; }catch(e){}
  try{ const R = fgSeasonRaw(y)[id]; if(R){ if(R.roster!=null) ev.roster = `${R.roster.toFixed(1)} points a week above replacement from the full roster, bench included`; if(R.injCov!=null) ev.injuries = `${(100*R.injCov).toFixed(0)}% of injured players' value kept out of the lineup; ${R.injLost.toFixed(1)} points a week lost to starters who did not play`; if(R.consistency!=null) ev.consistency = `Weekly score swings about ${(-100*R.consistency).toFixed(0)}% around its average`; } }catch(e){}
  return ev;
}
function tscEvidenceCareer(id){
  const ys = fgYears().filter(y=>fgGrades(y).byId[id]), ev = {}; if(!ys.length) return ev;
  const ts = ys.map(y=>(SEASONS[y]||[]).find(x=>x.owner===id)).filter(Boolean);
  if(ts.length){ const w = ts.reduce((a,t)=>a+t.w,0), l = ts.reduce((a,t)=>a+t.l,0), av = ts.reduce((a,t)=>a+t.rank,0)/ts.length;
    ev.results = `${w}&ndash;${l} across ${ts.length} finished seasons, average finish ${av.toFixed(1)}`;
    const pfs = ys.map(y=>fgPlayoffFlags(y,id)).filter(Boolean); ev.playoffs = `${pfs.filter(f=>f.made).length} playoff trips in ${pfs.length} seasons, ${pfs.filter(f=>f.title).length} title${pfs.filter(f=>f.title).length===1?'':'s'}`;
    const g = w+l, pf = ts.reduce((a,t)=>a+(t.pf||0),0); if(g) ev.scoring = `${(pf/g).toFixed(1)} per game over ${ts.length} seasons`; }
  try{ let n = 0, tot = 0; ys.forEach(y=>{ (adpValueRows(y)||[]).filter(r=>r.owner===id).forEach(r=>{ n++; tot += r.jump; }); }); if(n) ev.drafting = `Average ADP jump ${tot/n>=0?'+':''}${(tot/n).toFixed(1)} spots across ${n} picks`; }catch(e){}
  try{ let n = 0, net = 0; ys.forEach(y=>waiverValues().filter(r=>r.year===y&&r.owner===id).forEach(r=>{ n++; net += r.net; })); if(n) ev.waivers = `${n} claims, ${net>=0?'+':''}${net.toFixed(0)} net points above what was dropped`; }catch(e){}
  try{ let n = 0, net = 0; TRADES.filter(x=>x.teamA===id||x.teamB===id).forEach(x=>{ const r = gradeTradeByPoints(x); if(!r) return; net += x.teamA===id ? r.aNet : r.bNet; n++; }); ev.trades = n ? `${n} trade${n>1?'s':''}, ${net>=0?'+':''}${net.toFixed(0)} net points since the deals` : 'No trades'; }catch(e){}
  try{ const b = benchPointsLeftByOwner(ys).find(r=>r.owner===id); if(b && b.optimal>0) ev.lineup = `Started ${(100*b.actual/b.optimal).toFixed(1)}% of the best possible lineup, ${(b.optimal-b.actual).toFixed(0)} points left on the bench`; }catch(e){}
  try{ const Rs = ys.map(y=>fgSeasonRaw(y)[id]).filter(Boolean), av = k=>{ const v = Rs.map(r=>r[k]).filter(x=>x!=null); return v.length ? v.reduce((a,b)=>a+b,0)/v.length : null; };
    const ro = av('roster'), ic = av('injCov'), il = av('injLost'), cn = av('consistency');
    if(ro!=null) ev.roster = `${ro.toFixed(1)} points a week above replacement from the full roster, averaged over ${Rs.length} seasons`;
    if(ic!=null) ev.injuries = `${(100*ic).toFixed(0)}% of injured players' value kept out of the lineup; ${il.toFixed(1)} points a week lost to starters who did not play`;
    if(cn!=null) ev.consistency = `Weekly score swings about ${(-100*cn).toFixed(0)}% around its average`; }catch(e){}
  return ev;
}
function tscHtml(id, y){
  const career = y==='career';
  const g = fgGrades(y), me = g.byId[id]; if(!me) return '<p class="note">No grade for this season.</p>';
  const ev = career ? tscEvidenceCareer(id) : tscEvidence(id, y), lk = career ? null : tscLuckGrades(y)[id], hue = s=>Math.max(0, Math.min(120, (s-55)*2.4));
  const rows = me.parts.map(p=>({label:p.label, score:p.score, letter:p.letter, rank:p.rank, of:p.of, text:ev[p.key]||''}));
  if(lk){ const wk = lk.luck; rows.push({label:'Luck', score:lk.score, letter:letterGrade(lk.score), rank:lk.rank, of:lk.of, text:`${wk>=0?'+':''}${wk.toFixed(1)} wins against expectation (not part of the overall grade)`}); }
  const bar = r=>`<div style="height:6px;background:var(--panel2);border-radius:3px;min-width:70px"><div style="height:6px;border-radius:3px;width:${Math.round((r.score-45)/55*100)}%;background:hsl(${hue(r.score)} 55% 42%)"></div></div>`;
  const season = (fgGrades('career').byId[id]||{}).seasons || [];
  const trend = season.length>1 ? `<span class="note" style="margin-left:8px">${fgSpark(season)}</span>` : '';
  return `<div class="card" style="padding:12px 14px">
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px">
      <div class="fg-badge" style="background:hsl(${hue(me.score)} 55% 38%);width:46px;height:46px;font-size:22px">${me.letter}</div>
      <div><div style="font-weight:700">${career?'Career':y+' season'} grade ${me.score.toFixed(1)}</div><div class="note">${fgOrd(me.rank)} of ${me.of} teams. ${me.why}</div></div>${trend}
    </div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Area</th><th>Grade</th><th></th><th>Rank</th><th>What it came from</th></tr></thead><tbody>${rows.map(r=>`<tr><td><b>${r.label}</b></td><td class="num-cell">${r.letter}</td><td>${bar(r)}</td><td class="num-cell">${r.rank}/${r.of}</td><td class="note" style="font-size:12px">${r.text}</td></tr>`).join('')}</tbody></table></div></div>${career && window._careerExtras && window._careerExtras[id] ? `<div style="margin-top:14px">${window._careerExtras[id]}</div>` : ''}`;
}
function tscSet(id, y){ y = y==='career' ? 'career' : +y; _tscYear[id] = y; const w = document.getElementById('tscWrap'); if(w) w.innerHTML = tscHtml(id, y); document.querySelectorAll('#tscToggle .toggle-btn').forEach(b=>b.classList.toggle('active', b.dataset.v===String(y))); }
function seasonCardSectionHtml(id){
  const ys = fgYears().filter(y=>fgGrades(y).byId[id]).sort((a,b)=>b-a); if(!ys.length) return '';
  const y0 = _tscYear[id]==='career' ? 'career' : (_tscYear[id] && ys.includes(_tscYear[id]) ? _tscYear[id] : ys[0]);
  return `<div id="jump-th-seasoncard" class="section-title" style="margin-top:28px">${iconSvg('grade')}Season Report Card <span class="sub">every area graded against the league, by season or across the whole career</span></div>
    <div class="view-toggle" id="tscToggle" style="margin-bottom:10px"><button type="button" class="toggle-btn${y0==='career'?' active':''}" data-v="career" onclick="tscSet('${id}','career')">Career</button>${ys.map(y=>`<button type="button" class="toggle-btn${y===y0?' active':''}" data-v="${y}" onclick="tscSet('${id}',${y})">${y}</button>`).join('')}</div>
    <div id="tscWrap">${tscHtml(id, y0)}</div>`;
}

// ---- League Health ----
function healthRows(){
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b), rows = [], prev = {};
  years.forEach(y=>{
    const regs = (MATCHUPS[y]||[]).filter(w=>!w.playoff && !w.live && w.g.length);
    const stat = {}, games = []; 
    regs.forEach(w=>w.g.forEach(([tA,sA,tB,sB])=>{ if(typeof sA!=='number'||typeof sB!=='number') return; const a = ownerForTeam(y,tA), b = ownerForTeam(y,tB); if(!a||!b||a==='rm2'||b==='rm2') return;
      [[a,sA,sB],[b,sB,sA]].forEach(([o,s,p])=>{ const r = stat[o] || (stat[o] = {w:0,l:0,pf:0,g:0}); r.pf += s; r.g++; if(s>p) r.w++; else if(s<p) r.l++; });
      games.push({a:sA,b:sB}); }));
    const ids = Object.keys(stat); if(ids.length<8) return;
    const done = !!(SEASONS[y]&&SEASONS[y].length), n = Math.max(...ids.map(o=>stat[o].g));
    const sd = v=>{ const m = v.reduce((a,b)=>a+b,0)/v.length; return Math.sqrt(v.reduce((a,b)=>a+(b-m)*(b-m),0)/v.length); };
    const pct = ids.map(o=>stat[o].w/Math.max(1,stat[o].w+stat[o].l)), ppg = ids.map(o=>stat[o].pf/stat[o].g);
    const parity = sd(pct)/Math.sqrt(0.25/n);
    const margins = games.map(g=>Math.abs(g.a-g.b));
    const close = margins.filter(m=>m<10).length/margins.length, blow = margins.filter(m=>m>=40).length/margins.length;
    const rank = (v,desc)=>{ const s = v.map((x,i)=>[x,i]).sort((p,q)=>desc?q[0]-p[0]:p[0]-q[0]); const r = []; s.forEach((p,i)=>{ r[p[1]] = i+1; }); return r; };
    const rw = rank(pct,true), rp = rank(ppg,true); const mean = a=>a.reduce((x,y)=>x+y,0)/a.length;
    const d2 = rw.reduce((acc,r,i)=>acc+(r-rp[i])*(r-rp[i]),0), spear = 1 - 6*d2/(ids.length*(ids.length*ids.length-1));
    let persist = null; if(Object.keys(prev).length){ const co = ids.filter(o=>prev[o]!=null); if(co.length>=8){ const a = co.map(o=>prev[o]), b = co.map(o=>stat[o].w/Math.max(1,stat[o].w+stat[o].l)); const ma = mean(a), mb = mean(b); let sab=0,saa=0,sbb=0; co.forEach((_,i)=>{ sab+=(a[i]-ma)*(b[i]-mb); saa+=(a[i]-ma)**2; sbb+=(b[i]-mb)**2; }); persist = saa&&sbb ? sab/Math.sqrt(saa*sbb) : null; } }
    ids.forEach(o=>{ prev[o] = stat[o].w/Math.max(1,stat[o].w+stat[o].l); });
    const q = PLAYOFF_QUALIFIERS[y] || [], pq = (rows.length && PLAYOFF_QUALIFIERS[rows[rows.length-1].year]) || [];
    const returning = q.length && pq.length ? q.filter(o=>pq.includes(o)).length : null;
    const champ = (CHAMPIONS.find(c=>c.year===y)||{}).owner;
    const moves = (typeof WAIVER_MOVES!=='undefined' ? WAIVER_MOVES : []).filter(m=>m.year===y).length, trades = TRADES.filter(t=>t.year===y).length;
    rows.push({year:y, done, ppg:mean(ppg), ppgSd:sd(ppg), parity, close, blow, spear, persist, returning, nq:q.length, champ, moves, trades, avgMargin:mean(margins)});
  });
  return rows;
}
function healthHtml(){
  const R = healthRows(); if(R.length<2) return '<p class="note">Not enough seasons on file.</p>';
  const f1 = v=>v==null?'&mdash;':v.toFixed(1), f2 = v=>v==null?'&mdash;':v.toFixed(2), pc = v=>v==null?'&mdash;':Math.round(v*100)+'%';
  const mk = (label, note, get, fmt)=>`<tr><td><b>${label}</b><div class="note" style="font-size:11px">${note}</div></td>${R.map(r=>`<td class="num-cell">${fmt(get(r))}</td>`).join('')}</tr>`;
  const head = `<thead><tr><th>Measure</th>${R.map(r=>`<th class="num-cell">${r.year}${r.done?'':'*'}</th>`).join('')}</tr></thead>`;
  const first = R.filter(r=>r.done)[0], last = R.filter(r=>r.done).slice(-1)[0];
  const sent = [];
  if(first && last && first!==last){
    const pv = R.filter(r=>r.done).map(r=>r.parity), lo = Math.min(...pv), hi = Math.max(...pv);
    sent.push(`Parity index ran between ${f2(lo)} and ${f2(hi)} across finished seasons (1.00 is what coin-flip games would give), ${Math.abs(last.parity-first.parity) < 0.25*(hi-lo) ? 'with no steady drift toward a more even or a more lopsided league' : last.parity<first.parity ? 'ending lower than it began, so records are bunching closer together' : 'ending higher than it began, so the gap between good and bad teams is widening'}.`);
    sent.push(`The average team scored ${f1(first.ppg)} per game in ${first.year} and ${f1(last.ppg)} in ${last.year}.`);
  }
  const ps = R.map(r=>r.persist).filter(v=>v!=null);
  if(ps.length) sent.push(`Win percentage carries over from one season to the next with a correlation of ${f2(ps.reduce((a,b)=>a+b,0)/ps.length)} on average, so last year's record ${Math.abs(ps.reduce((a,b)=>a+b,0)/ps.length)<0.3?'says little':'says something'} about this year's.`);
  const champs = R.filter(r=>r.champ).map(r=>r.champ), rep = champs.length - new Set(champs).size;
  sent.push(rep>0 ? `${rep} champion${rep>1?'s have':' has'} repeated or returned to the title among ${champs.length} seasons.` : `All ${champs.length} champions are different teams.`);
  return `<p>${sent.join(' ')}</p>
    <div class="table-wrap"><table class="table-compact">${head}<tbody>
    ${mk('Parity index','Spread of win percentages divided by what pure luck would give. Lower is more even.',r=>r.parity,f2)}
    ${mk('Skill link','How closely final record follows points scored (rank correlation). Higher means the better team usually wins.',r=>r.spear,f2)}
    ${mk('Year-to-year carryover','Correlation of win percentage with the season before.',r=>r.persist,f2)}
    ${mk('Playoff teams returning','Teams in this year\'s field that were in last year\'s.',r=>r.returning,v=>v==null?'&mdash;':v)}
    ${mk('Scoring per team','League average points per game.',r=>r.ppg,f1)}
    ${mk('Scoring spread','Standard deviation of team points per game.',r=>r.ppgSd,f1)}
    ${mk('Average margin','Points between the two teams in a typical game.',r=>r.avgMargin,f1)}
    ${mk('Games within 10','Share of games decided by under ten points.',r=>r.close,pc)}
    ${mk('Blowouts of 40+','Share of games decided by forty or more.',r=>r.blow,pc)}
    ${mk('Waiver moves','Claims and free-agent adds on file.',r=>r.moves,v=>v)}
    ${mk('Trades','Executed trades on file.',r=>r.trades,v=>v)}
    </tbody></table></div><p class="note">* season still in progress. Regular season only, and the unowned team slot is left out.</p>`;
}
function healthSectionsHtml(){ return `<div id="jump-health" class="section-title" style="margin-top:28px">League Health <span class="sub">is the league getting more even, and does skill show up in the standings</span></div><div id="jump-health-body" class="model-body"><p class="note">Loading&hellip;</p></div>`; }
Object.assign(MODEL_MOUNTS, {'jump-health':body=>{ body.innerHTML = healthHtml(); }});
