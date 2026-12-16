// ===================== Team grades v3, draft-slot value, waiver timing, points sources =====================

// ---- Team (Franchise) Grades v4 ---------------------------------------------------------------
// Nine categories on a 100-point scale: Outcomes 60, Management 25, Roster and Health 15. Every category is
// scored against a FIXED baseline, the team-seasons of 2022-2025 (FG_BASE_YEARS), not against whoever is in the
// view. A category score is 76 + 11 z (clamped 45-100) where z measures a team-season against that baseline, so an
// average historical team-season sits at a C+ and the grade does not move when a new season is added.
//   Record and Finish  half win%, half regular-season finish. Luck only counts when it is large: wins above or
//                      below expectation beyond FG_LUCK_FREE are halved in the win% part.
//   Points Scored      points per game against that season's league average.
//   Playoffs           missed 0, made 0.4, round-1 exit 0.45, semifinal exit 0.65, runner-up 0.85, title 1.
//   Draft              how the drafted players performed that season against where they were picked (draftGradeByOwner).
//   Waivers, Trades    average points over replacement per move, shrunk toward the baseline average until a team
//                      has enough moves (FG_SHRINK), so activity alone neither helps nor hurts.
//   Roster Strength    weekly points above replacement from everyone on the roster, bench included.
//   Injury Handling    half "share of injured-player value kept out of the lineup", half points a team lost
//                      to starters who did not play.
//   Consistency        weekly score swing relative to its average. Lower swings grade higher.
// Score = 76 + FG_SPREAD x (weighted category average - 76). A career is the mean of its season scores plus a
// bonus for titles and elite seasons. The same code grades a provisional season while it is still being played.
const FG_CATS = [
  {key:'results',     label:'Record and Finish', w:20, grp:'Outcomes',        tip:'Win percentage and regular-season finish, half each. Luck is adjusted only when it is large.'},
  {key:'scoring',     label:'Points Scored',     w:20, grp:'Outcomes',        tip:'Points per game as a share of the league average that season.'},
  {key:'playoffs',    label:'Playoffs',          w:20, grp:'Outcomes',        tip:'Made it, reached the semifinals or final, or won the title.'},
  {key:'drafting',    label:'Draft',             w:12, grp:'Management',      tip:'How the drafted players performed that season against where they were picked.'},
  {key:'waivers',     label:'Waivers',           w:7,  grp:'Management',      tip:'Average points over replacement per pickup, pulled toward the baseline until a team has enough pickups.'},
  {key:'trades',      label:'Trades',            w:6,  grp:'Management',      tip:'Average net points per trade, pulled toward the baseline until a team has enough trades.'},
  {key:'roster',      label:'Roster Strength',   w:7,  grp:'Roster and Health', tip:'Weekly points above replacement from every player on the roster, bench included.'},
  {key:'injuries',    label:'Injury Handling',   w:4,  grp:'Roster and Health', tip:'How much of the injured players\' value stayed out of the lineup, and points lost to starters who did not play.'},
  {key:'consistency', label:'Consistency',       w:4,  grp:'Roster and Health', tip:'How steady the weekly score is. Lower swings grade higher.'}
];
const FG_BASE_YEARS = [2022, 2023, 2024, 2025];
const FG_SHRINK = {waivers:8, trades:3};   // moves at which a thin sample counts for half of what its raw number says
const FG_INJ_PRIOR = 40;                   // injured-player points at which the coverage share counts for half
const FG_LUCK_FREE = 1.5;                  // wins of luck ignored before the record is adjusted
const FG_SPREAD = 1.25;                    // grade points per weighted-average category point; fixed
const FG_BONUS = {title:2, elite:1, eliteScore:90, cap:8};
const fgOrd = k=>k+(["th","st","nd","rd"][(k%100>10&&k%100<14)?0:Math.min(k%10,4)%4]||"th");
let _fgCache = {}, _fgSeasonRaw = {}, _fgBaseCache = null;
function fgYears(){ return Object.keys(SEASONS).map(Number).sort((a,b)=>a-b); }
function fgPlayoffFlags(year, owner){
  const t = (SEASONS[year]||[]).find(x=>x.owner===owner); if(!t) return null;
  const made = PLAYOFF_QUALIFIERS[year] ? PLAYOFF_QUALIFIERS[year].includes(owner) : (t.titles>0 || (t.seed!=null && t.seed<=CURRENT_SEASON_PLAYOFF_SPOTS));
  let semi = t.titles>0;
  if(PLAYOFF_QUALIFIERS[year]){
    const {roundOut} = layoutChampionshipBracket(year);
    if(roundOut && roundOut.length>=2){
      const s = roundOut[roundOut.length-2];
      semi = s.games.some(g=>ownerForTeam(year,g.tA)===owner || ownerForTeam(year,g.tB)===owner);
    }
  }
  return {made, semi, title:t.titles>0?1:0};
}
function fgPlayoffValue(year, owner){
  const t = (SEASONS[year]||[]).find(x=>x.owner===owner); if(!t) return 0;
  if(!PLAYOFF_QUALIFIERS[year]) return t.seed!=null && t.seed<=CURRENT_SEASON_PLAYOFF_SPOTS ? 0.4 : 0;
  const code = playoffAdvancement(year, owner).code;
  return {champion:1, runnerup:0.85, exit1:0.65, exit0:0.45, qualified:0.4, missed:0}[code] || 0;
}
// Raw numbers for one season, before the baseline is applied. waivers/trades/injuries carry their sample sizes.
function fgSeasonRaw(y){
  if(_fgSeasonRaw[y]) return _fgSeasonRaw[y];
  const rows = (SEASONS[y]||[]).filter(t=>t.owner!=='rm2'), N = rows.length, out = {};
  const games = allGamesForLow().filter(g=>g.year===y && !g.playoff && typeof g.sA==='number' && typeof g.sB==='number' && g.sA>0 && g.sB>0);
  let ls = 0, ln = 0; games.forEach(g=>{ ls += g.sA+g.sB; ln += 2; }); const lgAvg = ln ? ls/ln : 1;
  const ratios = {}; games.forEach(g=>[[g.oA,g.sA],[g.oB,g.sB]].forEach(([o,s])=>{ if(o && o!=='rm2') (ratios[o] = ratios[o]||[]).push(s/lgAvg); }));
  const drafts = {}; try{ draftGradeByOwner(y).forEach(r=>{ drafts[r.owner] = r.score; }); }catch(e){}
  const wv = {}; waiverValueData().adds.forEach(a=>{ if(a.year!==y || !a.owner || a.owner==='rm2') return; const r = wv[a.owner] = wv[a.owner]||{n:0,par:0}; r.n++; r.par += a.par; });
  const tr = {}; TRADES.forEach(t=>{ if(t.year!==y) return; const g = gradeTradeByPoints(t); if(!g) return;
    [[t.teamA,g.aNet],[t.teamB,g.bNet]].forEach(([o,net])=>{ const r = tr[o] = tr[o]||{n:0,net:0}; r.n++; r.net += net; }); });
  const regWeeks = (MATCHUPS[y]||[]).filter(w=>!w.playoff).map(w=>w.w);
  const ros = {}, injE = {}, injD = {}, injG = {};
  regWeeks.forEach(w=>{
    const teams = (PLAYER_SCORES[y]||{})[w]; if(!teams) return; const line = tradeWeekRepl(y, w);
    Object.keys(teams).forEach(team=>{ const o = ownerForTeam(y, team); if(!o || o==='rm2') return; injG[o] = (injG[o]||0)+1;
      teams[team].forEach(p=>{ if(p.pos==='D/ST' || p.pts==null) return; const l = line[p.pos]; ros[o] = (ros[o]||0) + Math.max(0, p.pts - (l==null?0:l)); }); });
  });
  // injuries: a rostered QB/RB/WR/TE scoring 0 is out (hurt, held out or on bye); his value is his average when he did play
  const byPl = {};
  regWeeks.forEach(w=>{ const teams = (PLAYER_SCORES[y]||{})[w]; if(!teams) return;
    Object.keys(teams).forEach(team=>{ const o = ownerForTeam(y, team); if(!o || o==='rm2') return;
      teams[team].forEach(p=>{ if(!['QB','RB','WR','TE'].includes(p.pos) || p.pts==null) return; const k = o+'|'+p.name+'|'+p.pos, r = byPl[k] = byPl[k]||{o, pos:p.pos, play:[], out:[]};
        if(p.pts>0) r.play.push(p.pts); else r.out.push(!p.bench && p.slotId!==21); }); }); });
  Object.values(byPl).forEach(r=>{ if(r.play.length<2) return; const ppg = r.play.reduce((a,b)=>a+b,0)/r.play.length;
    r.out.forEach(started=>{ injE[r.o] = (injE[r.o]||0)+ppg; if(started) injD[r.o] = (injD[r.o]||0)+ppg; }); });
  rows.forEach(t=>{
    const o = t.owner, r = out[o] = {}, g = ratios[o]||[];
    const lk = (()=>{ try{ return luckRating(o,y).luck||0; }catch(e){ return 0; } })();
    const adj = Math.sign(lk)*Math.max(0, Math.abs(lk)-FG_LUCK_FREE)*0.5;
    r.results = 0.5*((t.w-adj)/((t.w+t.l)||1)) + 0.5*((N-t.rank)/Math.max(1,N-1));
    if(g.length){ const m = g.reduce((a,b)=>a+b,0)/g.length, sd = Math.sqrt(g.reduce((a,b)=>a+(b-m)*(b-m),0)/g.length); r.scoring = m; r.consistency = -(sd/m); }
    r.playoffs = fgPlayoffValue(y, o);
    if(drafts[o]!=null) r.drafting = drafts[o];
    r.wN = wv[o] ? wv[o].n : 0; if(wv[o]) r.wAvg = wv[o].par/wv[o].n;
    r.tN = tr[o] ? tr[o].n : 0; if(tr[o]) r.tAvg = tr[o].net/tr[o].n;
    if(injG[o]){ r.roster = (ros[o]||0)/injG[o]; r.injE = injE[o]||0; r.injLost = (injD[o]||0)/injG[o]; r.injCov = r.injE>0 ? 1-(injD[o]||0)/r.injE : null; }
  });
  return _fgSeasonRaw[y] = out;
}
// The fixed baseline: mean and spread of every metric over the base seasons' team-seasons, plus their scores.
function fgBase(){
  if(_fgBaseCache) return _fgBaseCache;
  const yrs = FG_BASE_YEARS.filter(y=>SEASONS[y]);
  const raws = []; yrs.forEach(y=>{ const R = fgSeasonRaw(y); Object.keys(R).forEach(o=>raws.push(R[o])); });
  const avg = a=>a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
  const mW = avg(raws.filter(r=>r.wN>0).map(r=>r.wAvg)), mT = avg(raws.filter(r=>r.tN>0).map(r=>r.tAvg)), mC = avg(raws.filter(r=>r.injCov!=null).map(r=>r.injCov));
  const stats = {};
  const base = {mW, mT, mC, stats, scores:[]};
  const metrics = r=>({results:r.results, scoring:r.scoring, playoffs:r.playoffs, drafting:r.drafting,
    waivers: mW + ((r.wAvg==null?mW:r.wAvg)-mW)*r.wN/(r.wN+FG_SHRINK.waivers), trades: mT + ((r.tAvg==null?mT:r.tAvg)-mT)*r.tN/(r.tN+FG_SHRINK.trades),
    roster:r.roster, consistency:r.consistency, injLost:r.injLost==null?null:-r.injLost,
    injCov: r.injCov==null ? null : mC + (r.injCov-mC)*r.injE/(r.injE+FG_INJ_PRIOR)});
  base.metrics = metrics;
  const keys = ['results','scoring','playoffs','drafting','waivers','trades','roster','consistency','injLost','injCov'];
  keys.forEach(k=>{ const v = raws.map(r=>metrics(r)[k]).filter(x=>x!=null && isFinite(x)); const m = avg(v); stats[k] = {m, sd: Math.sqrt(avg(v.map(x=>(x-m)*(x-m)))) || 1}; });
  _fgBaseCache = base;
  base.scores = []; yrs.forEach(y=>{ const R = fgSeasonRaw(y); Object.keys(R).forEach(o=>base.scores.push(fgSeasonScore(R[o]).score)); });
  base.scores.sort((a,b)=>a-b);
  return base;
}
function fgSeasonScore(r){
  const B = _fgBaseCache, m = B.metrics(r), cs = {};
  const z = k=>{ const v = m[k]; if(v==null || !isFinite(v)) return null; return 76 + 11*(v-B.stats[k].m)/B.stats[k].sd; };
  const clamp = v=>v==null ? null : Math.max(45, Math.min(100, v));
  ['results','scoring','playoffs','drafting','waivers','trades','roster','consistency'].forEach(k=>{ cs[k] = clamp(z(k)); });
  const a = z('injLost'), b = z('injCov'); cs.injuries = a==null && b==null ? null : clamp(((a==null?b:a)+(b==null?a:b))/2);
  let tw = 0, ts = 0; FG_CATS.forEach(c=>{ if(cs[c.key]!=null){ tw += c.w; ts += c.w*cs[c.key]; } });
  const total = tw ? ts/tw : 76;
  return {cs, score: Math.max(0, Math.min(100, 76 + FG_SPREAD*(total-76)))};
}
function fgPct(score){ const a = fgBase().scores; if(!a.length) return 50; let lo = 0, eq = 0; a.forEach(x=>{ if(x<score-1e-9) lo++; else if(Math.abs(x-score)<=1e-9) eq++; }); return Math.round(100*(lo+eq/2)/a.length); }
function fgGrades(view){
  const key = String(view);
  if(_fgCache[key]) return _fgCache[key];
  fgBase();
  const all = fgYears(), years = view==='career' ? all : [+view];
  const seasons = {}; years.forEach(y=>{ const R = fgSeasonRaw(y); Object.keys(R).forEach(o=>{ const s = fgSeasonScore(R[o]); (seasons[o] = seasons[o]||[]).push({y, cs:s.cs, score:s.score, owner:o}); }); });
  const ids = Object.keys(seasons), ent = {};
  ids.forEach(id=>{
    const ss = seasons[id], cs = {}, n = {};
    FG_CATS.forEach(c=>{ const v = ss.map(s=>s.cs[c.key]).filter(x=>x!=null); if(v.length) cs[c.key] = v.reduce((a,b)=>a+b,0)/v.length; });
    let bonus = 0, titles = 0, elite = 0;
    if(view==='career'){ ss.forEach(s=>{ const f = fgPlayoffFlags(s.y,id); if(f && f.title) titles++; if(s.score>=FG_BONUS.eliteScore) elite++; }); bonus = Math.min(FG_BONUS.cap, titles*FG_BONUS.title + elite*FG_BONUS.elite); }
    const mean = ss.reduce((a,s)=>a+s.score,0)/ss.length;
    ent[id] = {cs, score: Math.max(0, Math.min(100, mean+bonus)), bonus, titles, elite, ss};
    const R0 = view==='career' ? null : fgSeasonRaw(+view)[id]; if(R0){ n.waivers = R0.wN; n.trades = R0.tN; }
    ent[id].n = n;
  });
  const rankIn = {}, field = {};
  FG_CATS.forEach(c=>{ const have = ids.filter(id=>ent[id].cs[c.key]!=null).sort((a,b)=>ent[b].cs[c.key]-ent[a].cs[c.key]); have.forEach((id,i)=>{ rankIn[id+'|'+c.key] = i+1; }); field[c.key] = have.length; });
  const order = ids.slice().sort((a,b)=>ent[b].score-ent[a].score), byId = {};
  const luck = luckByOwner(view==='career'?undefined:view);
  ids.forEach(id=>{
    const e = ent[id];
    const parts = FG_CATS.filter(c=>e.cs[c.key]!=null).map(c=>({key:c.key,label:c.label,grp:c.grp,score:e.cs[c.key],letter:letterGrade(e.cs[c.key]),w:c.w,pts:FG_SPREAD*c.w/100*(e.cs[c.key]-76),rank:rankIn[id+'|'+c.key],of:field[c.key],n:e.n[c.key]}));
    const up = parts.slice().sort((a,b)=>b.pts-a.pts).filter(p=>p.pts>=1).slice(0,2), down = parts.slice().sort((a,b)=>a.pts-b.pts).filter(p=>p.pts<=-1).slice(0,2);
    const fmt = a=>a.map(p=>`${p.label} (${p.letter})`).join(' and '), vb = (a,s,pl)=>a.length>1?pl:s;
    let why;
    if(up.length && down.length) why = `${fmt(up)} ${vb(up,'carries','carry')} the grade; ${fmt(down)} ${vb(down,'holds','hold')} it back.`;
    else if(up.length) why = `${fmt(up)} ${vb(up,'lifts','lift')} the grade, and nothing drags it down.`;
    else if(down.length) why = `${fmt(down)} ${vb(down,'pulls','pull')} the grade down, with no category standing out as a strength.`;
    else why = 'Every category sits near the historical middle.';
    const sorted = parts.slice().sort((a,b)=>b.score-a.score);
    const pct = view==='career' ? Math.round(100*(order.filter(o=>ent[o].score<e.score).length + 0.5*order.filter(o=>ent[o].score===e.score).length)/order.length) : fgPct(e.score);
    byId[id] = {id, score:e.score, letter:letterGrade(e.score), pct, parts, bonus:e.bonus, titles:e.titles, elite:e.elite, why, rank:order.indexOf(id)+1, of:ids.length, best:sorted[0]||null, worst:sorted[sorted.length-1]||null};
    if(view==='career') byId[id].seasons = e.ss.map(s=>({y:s.y, score:s.score, letter:letterGrade(s.score), rank:fgGrades(s.y).byId[id].rank}));
  });
  return _fgCache[key] = {byId, order: order.map(id=>byId[id]), luck, view};
}
function franchiseGradesV2(){ return fgGrades('career'); }

let _fgView = 'career';
function fgSetView(v){
  _fgView = v==='career' ? 'career' : +v;
  const w = document.getElementById('fgWrap'); if(w) w.innerHTML = withProvisionalSeason(()=>fgInnerHtml());
}
function fgSpark(seasons){
  if(!seasons || seasons.length<2) return '';
  const W = 84, H = 26, lo = 50, hi = 100;
  const pts = seasons.map((s,i)=>[3+i*(W-6)/(seasons.length-1), H-3-(Math.max(lo,Math.min(hi,s.score))-lo)/(hi-lo)*(H-6)]);
  const d = pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  const last = seasons[seasons.length-1], prev = seasons[seasons.length-2], diff = last.score-prev.score;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="vertical-align:middle"><path d="${d}" fill="none" stroke="var(--gold-deep,#a07a1c)" stroke-width="1.6"/>${pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i===pts.length-1?2.6:1.6}" fill="var(--gold-deep,#a07a1c)"><title>${seasons[i].y}: ${seasons[i].letter} (${seasons[i].score.toFixed(1)})</title></circle>`).join('')}</svg> <span class="note" style="font-size:11px">${diff>=0?'&#9650;':'&#9660;'} ${Math.abs(diff).toFixed(1)} vs ${prev.y}</span>`;
}
function fgInnerHtml(){
  const view = _fgView;
  const g = fgGrades(view); if(!g.order.length) return '';
  const hue = s=>Math.max(0, Math.min(120, (s-55)*2.4));
  const sumLine = r=>{ const cat = r.parts.reduce((a,p)=>a+p.pts,0); return `<div class="fg-why" style="margin-top:6px"><span class="note" style="font-size:11px">76.0 baseline ${cat>=0?'+':'\u2212'} ${Math.abs(cat).toFixed(1)} from the categories${r.bonus?` + ${r.bonus.toFixed(0)} for ${r.titles?r.titles+' title'+(r.titles>1?'s':''):''}${r.titles&&r.elite?' and ':''}${r.elite?r.elite+' elite season'+(r.elite>1?'s':''):''}`:''} = ${r.score.toFixed(1)}</span></div>`; };
  const cards = g.order.map(r=>{
    const seasonsLine = view==='career' && r.seasons && r.seasons.length ? `<div class="fg-why" style="margin-top:4px">${fgSpark(r.seasons)}<br><span class="note" style="font-size:11px">${r.seasons.map(s=>`${s.y} ${s.letter}`).join(' &middot; ')}</span></div>` : '';
    const ends = r.best && r.worst && r.best!==r.worst ? `<div class="fg-why" style="margin-top:4px"><span class="note" style="font-size:11px">Best: ${r.best.label} ${r.best.letter}, ${fgOrd(r.best.rank)} of ${r.best.of}. Weakest: ${r.worst.label} ${r.worst.letter}, ${fgOrd(r.worst.rank)} of ${r.worst.of}.</span></div>` : '';
    return `<div class="fg-card"><div class="fg-head"><div class="fg-badge" style="background:hsl(${hue(r.score)} 55% 38%)">${r.letter}</div><div><div class="fg-name">${currentTeamName(r.id)}</div><div class="fg-score">${r.score.toFixed(1)} &middot; ${fgOrd(r.rank)} of ${r.of} &middot; ${fgOrd(r.pct)} percentile</div></div></div><div class="fg-luck">Luck ${g.luck[r.id]==null?'n/a':(g.luck[r.id]>=0?'+':'')+g.luck[r.id].toFixed(1)+' wins vs expected'} <span class="note">(not graded)</span></div><div class="fg-why">${r.why}</div>${seasonsLine}<div class="fg-bars">${r.parts.map(p=>`<div class="fg-row" title="${((FG_CATS.find(c=>c.key===p.key)||{}).tip||'').replace(/"/g,'&quot;')}${p.n!=null?' Based on '+p.n+(p.key==='trades'?' trade'+(p.n>1?'s':''):' pickup'+(p.n>1?'s':''))+'.':''}"><span class="fg-lab">${p.label}${p.n!=null?` <span class="note" style="font-size:10px">(${p.n})</span>`:''}</span><span class="fg-track"><span class="fg-fill" style="width:${Math.max(4,Math.min(100,(p.score-45)/55*100)).toFixed(0)}%;background:hsl(${hue(p.score)} 55% 42%)"></span></span><span class="fg-let">${p.letter}</span><span class="note" style="font-size:10px;margin-left:4px;min-width:30px;display:inline-block;vertical-align:middle;text-align:right">${Math.abs(p.pts)<0.05?'0.0':(p.pts>0?'+':'\u2212')+Math.abs(p.pts).toFixed(1)}</span><span class="note" style="font-size:10px;margin-left:4px;min-width:22px;display:inline-block;vertical-align:middle">${fgOrd(p.rank)}</span></div>`).join('')}</div>${sumLine(r)}${ends}</div>`;
  }).join('');
  // compact table up front, the full cards behind an expander (its open state survives a view change)
  const was = document.getElementById('fgMore'), open = was ? was.open : false;
  const hdr = FG_CATS.map(c=>`<th class="num-cell" title="${c.tip.replace(/"/g,'&quot;')}">${c.label}</th>`).join('');
  const rows = g.order.map(r=>{ const by = {}; r.parts.forEach(p=>{ by[p.key] = p; });
    return `<tr><td class="num-cell">${r.rank}</td><td>${currentTeamName(r.id)}</td><td class="num-cell"><span class="fg-badge sm" style="background:hsl(${hue(r.score)} 55% 38%)">${r.letter}</span></td><td class="num-cell">${r.score.toFixed(1)}</td><td class="num-cell">${r.pct}</td>${FG_CATS.map(c=>`<td class="num-cell">${by[c.key]?by[c.key].letter:'<span class="note">&mdash;</span>'}</td>`).join('')}</tr>`; }).join('');
  return `<div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell">Grade</th><th class="num-cell">Score</th><th class="num-cell" title="Season views: share of the 46 team-seasons of 2022-2025 this score beats. Career view: share of owners it beats.">Percentile</th>${hdr}</tr></thead><tbody>${rows}</tbody></table></div>
  <details class="th-collapse" id="fgMore"${open?' open':''} style="margin-top:8px"><summary>Full breakdown by team</summary><div class="fg-grid" style="margin-top:8px">${cards}</div></details>`;
}
function franchiseGradesHtml(){ const pvY = (provisionalSeason()||{}).year; return withProvisionalSeason(()=>franchiseGradesInner(pvY)); }
function franchiseGradesInner(pvY){
  const years = fgYears(); if(!years.length) return '';
  const g = fgGrades('career'); if(!g.order.length) return '';
  const btn = (v,l)=>`<button type="button" class="toggle-btn${String(_fgView)===String(v)?' active':''}" onclick="fgSetView('${v}');document.querySelectorAll('#fgToggle .toggle-btn').forEach(b=>b.classList.toggle('active',b.dataset.v==='${v}'))" data-v="${v}">${l}</button>`;
  return `<div id="jump-franchisegrades" class="section-title" style="margin-top:32px">${iconSvg('standings')}Franchise Grades <span class="sub">nine categories against fixed standards from the league's history</span></div>
  <div class="view-toggle" id="fgToggle" style="margin-bottom:10px">${btn('career','Career')}${years.slice().reverse().map(y=>btn(y,y===pvY?y+'*':y)).join('')}</div>
  <div id="fgWrap">${fgInnerHtml()}</div>
  <p class="note" style="margin:6px 0 14px">The grade is out of 100 and splits into Outcomes (60: Record and Finish 20, Points Scored 20, Playoffs 20), Management (25: Draft 12, Waivers 7, Trades 6) and Roster and Health (15: Roster Strength 7, Injury Handling 4, Consistency 4). Every category is measured against a fixed baseline, the team-seasons of 2022 to 2025, so a team is not graded on a curve against whoever shares its view and the bars do not move when a season is added. An average historical team-season is a C+ (76). The +/- figure beside each category is how many points it added to or took from that 76. Percentile is the share of those 46 baseline team-seasons a score beats; in the Career view it is the share of owners. Luck only changes Record and Finish when it is large (more than 1.5 wins from expectation, and then half of the excess is removed). Waivers and Trades are averages per move, pulled toward the baseline until a team has enough moves (the number beside each is how many it is based on). Roster Strength counts every rostered player's weekly points above replacement, bench included. Injury Handling combines the share of injured players' value kept out of the lineup with points lost to starters who did not play. A career is the average of its season scores plus 2 for each title and 1 for each season of 90 or better, capped at 8. Team Methot is left out.${pvY?` *${pvY} is graded on its regular season only, and the Career view includes it; the playoffs are still to come.`:''}</p>`;
}

// ---- Draft-slot value ------------------------------------------------------------------------
// What a pick at each spot has been worth in this league across every finished draft. A pick's value is the player's
// season points per game above the replacement player at his position (QB12, RB30, WR30, TE12), scaled by the share of
// the season he was on a roster, so a player who missed half the year counts for half. Slot expectation for the
// steal/bust list is the average value of picks within six spots of it, across all drafts.
let _slotCache = null;
function draftSlotPicks(){
  if(_slotCache) return _slotCache;
  const cfg = PICK_SCORE_CFG, out = [];
  draftValueYears().forEach(year=>{
    if(!PLAYER_SCORES[year]) return;
    const seen = {};
    Object.keys(PLAYER_SCORES[year]).forEach(w=>Object.keys(PLAYER_SCORES[year][w]).forEach(t=>PLAYER_SCORES[year][w][t].forEach(p=>{
      if(p.pos==='K'||p.pos==='D/ST'||p.pts==null) return;
      const k = p.name+'|'+p.pos, r = seen[k] = seen[k]||{pts:0,g:0,ppg:0,pos:p.pos}; r.pts += p.pts; r.g++;
    })));
    const maxG = Object.keys(PLAYER_SCORES[year]).length;
    const minG = Math.max(6, Math.round(maxG*cfg.minGameShare));
    const byPos = {};
    Object.values(seen).forEach(r=>{ if(r.g>=minG) (byPos[r.pos]=byPos[r.pos]||[]).push(r.pts/r.g); });
    const repl = {};
    Object.keys(cfg.replRank).forEach(pos=>{ const a = (byPos[pos]||[]).sort((x,y)=>y-x); repl[pos] = a.length ? a[Math.min(cfg.replRank[pos], a.length)-1] : null; });
    draftPicksWithPPG(year).forEach(p=>{
      if(p.ppg==null || repl[p.position]==null) return;
      const value = (p.ppg - repl[p.position]) * (p.games/maxG);
      out.push({year, round:p.round, pick:p.pick, overall:(p.round-1)*12+p.pick, pos:p.position, player:p.player, owner:p.teamOwner, ppg:p.ppg, games:p.games, value, hit: p.ppg>repl[p.position] && p.games>=minG});
    });
  });
  out.forEach(a=>{ const near = out.filter(b=>b!==a && Math.abs(b.overall-a.overall)<=6); a.exp = near.length ? near.reduce((s,b)=>s+b.value,0)/near.length : 0; a.vsSlot = a.value - a.exp; });
  return _slotCache = out;
}
function draftSlotValueHtml(){
  const all = draftSlotPicks(); if(all.length<24) return '';
  const f2 = v=>(v>=0?'+':'−')+Math.abs(v).toFixed(2);
  const yrs = [...new Set(all.map(p=>p.year))].sort();
  const maxR = Math.max(...all.map(p=>p.round));
  const rounds = []; for(let r=1;r<=maxR;r++){ const a = all.filter(p=>p.round===r); if(a.length) rounds.push({r, a}); }
  const maxAbs = Math.max(0.5, ...rounds.map(x=>Math.abs(x.a.reduce((s,p)=>s+p.value,0)/x.a.length)));
  const roundRows = rounds.map(({r,a})=>{
    const avg = a.reduce((s,p)=>s+p.value,0)/a.length, hit = a.filter(p=>p.hit).length/a.length;
    const mix = {}; a.forEach(p=>{ mix[p.pos]=(mix[p.pos]||0)+1; });
    const mixTxt = ['QB','RB','WR','TE'].filter(k=>mix[k]).map(k=>`${k} ${Math.round(mix[k]/a.length*100)}%`).join(' &middot; ');
    const best = a.slice().sort((x,y)=>y.value-x.value)[0];
    const bar = `<span style="display:inline-block;height:9px;width:${Math.round(Math.abs(avg)/maxAbs*70)+2}px;background:${avg>=0?'hsl(140 50% 40%)':'hsl(0 55% 48%)'};border-radius:2px;vertical-align:middle"></span>`;
    return `<tr><td>Round ${r}</td><td class="num-cell">${a.length}</td><td class="num-cell" style="font-weight:700">${f2(avg)}</td><td>${bar}</td><td class="num-cell">${Math.round(hit*100)}%</td><td class="note" style="font-size:11px">${mixTxt}</td><td>${best.player} <span class="note">(${best.year}, #${best.overall})</span></td></tr>`;
  }).join('');
  // Round-1 draft slot: the player taken at that spot, and everything that owner got in rounds 1-4.
  const slotRows = [];
  for(let s=1;s<=12;s++){
    const r1 = all.filter(p=>p.round===1 && p.pick===s);
    if(!r1.length) continue;
    const early = []; r1.forEach(p=>all.filter(q=>q.year===p.year && q.owner===p.owner && q.round<=4).forEach(q=>early.push(q)));
    const avg1 = r1.reduce((a,p)=>a+p.value,0)/r1.length, avgE = early.length ? early.reduce((a,p)=>a+p.value,0)/early.length : 0;
    const best = r1.slice().sort((x,y)=>y.value-x.value)[0], worst = r1.slice().sort((x,y)=>x.value-y.value)[0];
    slotRows.push(`<tr><td>Slot ${s}</td><td class="num-cell">${r1.length}</td><td class="num-cell" style="font-weight:700">${f2(avg1)}</td><td class="num-cell">${f2(avgE)}</td><td>${best.player} <span class="note">(${best.year})</span></td><td>${worst.player} <span class="note">(${worst.year})</span></td></tr>`);
  }
  const steals = all.slice().sort((a,b)=>b.vsSlot-a.vsSlot).slice(0,10), busts = all.slice().sort((a,b)=>a.vsSlot-b.vsSlot).slice(0,10);
  const row = a=>`<tr><td>${a.player} <span class="note">${a.pos}</span></td><td>${currentTeamName(a.owner)}</td><td>${a.year} &middot; ${a.round}.${a.pick} <span class="note">(#${a.overall})</span></td><td class="num-cell">${f2(a.value)}</td><td class="num-cell">${f2(a.exp)}</td><td class="num-cell" style="font-weight:700">${f2(a.vsSlot)}</td></tr>`;
  const head = '<th>Player</th><th>Team</th><th>Pick</th><th class="num-cell">Value</th><th class="num-cell" data-tip="What picks within six spots of this one averaged, across every draft.">Slot expects</th><th class="num-cell">vs slot</th>';
  return `<div id="jump-draftslot" class="section-title" style="margin-top:32px">${iconSvg('draft')}Draft-Slot Value <span class="sub">what each spot has been worth, ${yrs.join(', ')}</span></div>
  <div class="card" style="padding:12px 16px">
    <p style="margin:0 0 8px">Value is season points per game above the replacement player at that position, scaled by the share of the season on a roster (so a player who missed half the year counts half). Positive means the pick beat a free replacement.</p>
    <div class="section-title minor">By round</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Round</th><th class="num-cell">Picks</th><th class="num-cell" data-tip="Average value per pick, in points per week above replacement.">Avg value</th><th></th><th class="num-cell" data-tip="Share of picks that played at least 60% of the season and out-scored the replacement player.">Hit rate</th><th>Positions taken</th><th>Best pick</th></tr></thead><tbody>${roundRows}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">Round 1 by draft position</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Slot</th><th class="num-cell">Drafts</th><th class="num-cell">Avg 1st-round value</th><th class="num-cell" data-tip="Average value of every pick that owner made in rounds 1-4.">Avg rounds 1-4</th><th>Best 1st-rounder</th><th>Worst 1st-rounder</th></tr></thead><tbody>${slotRows.join('')}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">Biggest steals against the slot</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr>${head}</tr></thead><tbody>${steals.map(row).join('')}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">Biggest busts against the slot</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr>${head}</tr></thead><tbody>${busts.map(row).join('')}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">K and D/ST are left out. Each slot has only one pick per draft, so single rows are noisy; read the round and position trends before any one slot. Drafts included: ${yrs.join(', ')}.</p>
  </div>`;
}

// ---- Waiver timing ---------------------------------------------------------------------------
// Uses the same pickups as Waiver Value (every add matched to box scores). "PAR per week held" divides by the weeks the
// player stayed on the roster, so a late pickup isn't penalized just for having fewer weeks left in the season.
function waiverTimingHtml(yr){
  const d = waiverValueData();
  const adds = d.adds.filter(a=>a.found && (!yr||a.year===yr));
  if(adds.length<20) return '';
  const f1 = v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1);
  const agg = list=>{
    const n = list.length, par = list.reduce((s,a)=>s+a.par,0), wk = list.reduce((s,a)=>s+a.weeks,0);
    return {n, hit:list.filter(a=>a.starts>0).length/(n||1), perAdd:par/(n||1), perWk:wk?par/wk:0, best:list.slice().sort((a,b)=>b.par-a.par)[0]};
  };
  const tr = (label, a)=>`<tr><td>${label}</td><td class="num-cell">${a.n}</td><td class="num-cell">${Math.round(a.hit*100)}%</td><td class="num-cell" style="font-weight:700">${f1(a.perAdd)}</td><td class="num-cell">${f1(a.perWk)}</td><td>${a.best?`${a.best.name} <span class="note">(${currentTeamName(a.best.owner)}, ${a.best.year} wk ${a.best.week})</span>`:'&mdash;'}</td></tr>`;
  const th = first=>`<thead><tr><th>${first}</th><th class="num-cell">Pickups</th><th class="num-cell" data-tip="Share of pickups that started at least once.">Started</th><th class="num-cell" data-tip="Average started points over replacement per pickup, after the add.">PAR / pickup</th><th class="num-cell" data-tip="Points over replacement per week the player stayed on the roster.">PAR / week held</th><th>Best pickup</th></tr></thead>`;
  const buckets = [[1,1,'Week 1'],[2,2,'Week 2'],[3,3,'Week 3'],[4,5,'Weeks 4-5'],[6,8,'Weeks 6-8'],[9,11,'Weeks 9-11'],[12,14,'Weeks 12-14'],[15,99,'Weeks 15+']];
  const wkRows = buckets.map(([lo,hi,l])=>{ const a = adds.filter(x=>x.week>=lo&&x.week<=hi); return a.length ? tr(l, agg(a)) : ''; }).join('');
  const dn = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const dayRows = dn.map((nm,i)=>{ const a = adds.filter(x=>x.date && /^\d{4}-\d\d-\d\d/.test(x.date) && new Date(x.date.slice(0,10)+'T12:00:00Z').getUTCDay()===i); return a.length>=5 ? tr(nm, agg(a)) : ''; }).join('');
  const typeRows = ['Waiver','Free agent'].map(t=>{ const a = adds.filter(x=>x.type===t); return a.length ? tr(t==='Waiver'?'Waiver claim':'Free agent', agg(a)) : ''; }).join('');
  const posRows = ['QB','RB','WR','TE','K','D/ST'].map(pos=>{ const a = adds.filter(x=>x.pos===pos); return a.length>=5 ? tr(pos, agg(a)) : ''; }).join('');
  const owners = [...new Set(adds.map(a=>a.owner))].filter(o=>o!=='rm2');
  const ownRows = owners.map(o=>{
    const a = adds.filter(x=>x.owner===o), early = a.filter(x=>x.week<=4), late = a.filter(x=>x.week>=5);
    const avgWk = a.reduce((s,x)=>s+x.week,0)/a.length, ag = agg(a);
    return {o, n:a.length, avgWk, earlyShare:early.length/a.length, e:early.length?agg(early).perAdd:null, l:late.length?agg(late).perAdd:null, perAdd:ag.perAdd};
  }).sort((a,b)=>b.perAdd-a.perAdd).map(r=>`<tr><td class="team-name">${currentTeamName(r.o)}</td><td class="num-cell">${r.n}</td><td class="num-cell">${r.avgWk.toFixed(1)}</td><td class="num-cell">${Math.round(r.earlyShare*100)}%</td><td class="num-cell">${r.e==null?'&mdash;':f1(r.e)}</td><td class="num-cell">${r.l==null?'&mdash;':f1(r.l)}</td><td class="num-cell" style="font-weight:700">${f1(r.perAdd)}</td></tr>`).join('');
  const bestB = buckets.map(([lo,hi,l])=>({l, a:agg(adds.filter(x=>x.week>=lo&&x.week<=hi))})).filter(x=>x.a.n>=10).sort((x,y)=>y.a.perWk-x.a.perWk)[0];
  return `<div id="jump-waivertiming" class="section-title" style="margin-top:24px">${iconSvg('trade')}Waiver Timing <span class="sub">when pickups pay off${yr?' in '+yr:''}</span></div>
  <div class="card" style="padding:12px 16px">
    <p style="margin:0 0 8px">${adds.length} pickups matched to box scores.${bestB?` Per week held, pickups made in <b>${bestB.l.toLowerCase()}</b> have been the most productive window at ${f1(bestB.a.perWk)} points over replacement.`:''}</p>
    <div class="section-title minor">By week of the season</div>
    <div class="table-wrap"><table class="table-compact">${th('Week added')}<tbody>${wkRows}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">By day of the week</div>
    <div class="table-wrap"><table class="table-compact">${th('Day')}<tbody>${dayRows}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">By type and position</div>
    <div class="table-wrap"><table class="table-compact">${th('Group')}<tbody>${typeRows}${posRows}</tbody></table></div>
    <div class="section-title minor" style="margin-top:14px">Who adds early and who adds late</div>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th class="num-cell">Pickups</th><th class="num-cell">Avg week added</th><th class="num-cell" data-tip="Share of pickups made in weeks 1-4.">Early share</th><th class="num-cell" data-tip="PAR per pickup, weeks 1-4.">PAR / early add</th><th class="num-cell" data-tip="PAR per pickup, week 5 on.">PAR / later add</th><th class="num-cell">PAR / pickup</th></tr></thead><tbody>${ownRows}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">Counts started weeks after the add, until the player left that roster. Pickups that could not be matched to box scores are left out. Late-season adds have fewer weeks to produce, which is why the per-week column is the fairer comparison. Days come from the move date (Eastern).</p>
  </div>`;
}

// ---- Where each team's points come from -------------------------------------------------------
// Every started player-week is credited to the way that team got the player: drafted by that team, picked up (waiver or
// free agent) or acquired in a trade. The route in force is the latest one on or before that week, so a player drafted,
// dropped and later re-added counts as a pickup from the re-add on. Anything that can't be matched to one of the three
// (a name mismatch, a pre-Week-1 move missing from the log) lands in Untied Points.
let _psCache = null, _psYear = 'all', _psScope = 'reg';
function pointsSourceData(){
  if(_psCache) return _psCache;
  const ev = {}; const add = (o,y,name,w,route)=>{ const k = o+'|'+y+'|'+_askNorm(name); (ev[k]=ev[k]||[]).push({w,route}); };
  Object.keys(DRAFTS).forEach(y=>((DRAFTS[y]&&DRAFTS[y].picks)||[]).forEach(p=>{ if(p.teamOwner && p.player) add(p.teamOwner,+y,p.player,0,'draft'); }));
  WAIVER_MOVES.forEach(m=>{ if(!m.owner) return; (m.add||[]).forEach(n=>add(m.owner,m.year,n,m.week,'waiver')); });
  TRADES.forEach(t=>{
    const wk = tradeStartWeek(t) || 1;
    [[t.teamA,t.sentB],[t.teamB,t.sentA]].forEach(([o,list])=>(list||[]).forEach(raw=>{ const a = tradeAssetParse(raw); if(a) add(o,t.year,a.name,wk,'trade'); }));
  });
  Object.values(ev).forEach(l=>l.sort((a,b)=>a.w-b.w));
  // Which weeks were regular-season games and which were playoff-bracket games for each team (consolation and placement games
  // count toward neither), so the table can match the All-Time Results PF: regular season by default, playoffs optional.
  const cls = {};
  allGames().forEach(g=>{ if(typeof g.sA!=='number'||typeof g.sB!=='number') return; const q = PLAYOFF_QUALIFIERS[g.year]||[], bracket = g.playoff && q.includes(g.oA) && q.includes(g.oB);   // same rule as the All-Time Results table
    [g.oA,g.oB].forEach(o=>{ if(!o) return; const k = g.year+'|'+g.week+'|'+o; cls[k] = cls[k]||{}; if(!g.playoff) cls[k].reg = true; else if(bracket) cls[k].po = true; }); });
  const by = {};   // by[scope][year|'all'][owner] = {draft:{pts,par,n}, ...}
  const blank = ()=>({draft:{pts:0,par:0,n:0}, waiver:{pts:0,par:0,n:0}, trade:{pts:0,par:0,n:0}, other:{pts:0,par:0,n:0}});
  askPlayerRows().forEach(r=>{
    if(r.bench) return;
    const l = ev[r.o+'|'+r.y+'|'+r.k]; let route = 'other';
    if(l){ for(let i=l.length-1;i>=0;i--){ if(l[i].w<=r.w){ route = l[i].route; break; } } }
    const c = cls[r.y+'|'+r.w+'|'+r.o]; if(!c) return;
    const scopes = []; if(c.reg) scopes.push('reg'); if(c.reg||c.po) scopes.push('all');
    scopes.forEach(sc=>[r.y,'all'].forEach(k=>{ const m = (by[sc]=by[sc]||{}); const t = ((m[k]=m[k]||{})[r.o]=m[k][r.o]||blank())[route]; t.pts += r.pts; t.n++; }));
  });
  return _psCache = by;
}
function pointsSourceInner(){
  const d = (pointsSourceData()[_psScope]||{})[_psYear]; if(!d) return '';
  const owners = Object.keys(d).filter(o=>o!=='rm2');
  const tot = o=>d[o].draft.pts+d[o].waiver.pts+d[o].trade.pts+d[o].other.pts;
  owners.sort((a,b)=>tot(b)-tot(a));
  const C = {draft:'hsl(210 55% 45%)', waiver:'hsl(140 50% 38%)', trade:'hsl(35 85% 50%)', other:'hsl(0 0% 62%)'};
  const pct = (o,k)=>tot(o)? d[o][k].pts/tot(o)*100 : 0;
  const f0 = v=>Math.round(v).toLocaleString(), f1 = v=>(v>=0?'+':'−')+Math.abs(v).toFixed(0);
  const sum = {draft:0,waiver:0,trade:0,other:0}; owners.forEach(o=>Object.keys(sum).forEach(k=>{ sum[k]+=d[o][k].pts; }));
  const all = Object.values(sum).reduce((a,b)=>a+b,0)||1;
  const rows = owners.map(o=>`<tr><td class="team-name">${currentTeamName(o)}</td><td class="num-cell">${f0(tot(o))}</td><td style="min-width:170px"><div style="display:flex;height:14px;border-radius:3px;overflow:hidden">${['draft','waiver','trade','other'].map(k=>`<span title="${k==='waiver'?'Waivers / free agents':(k==='other'?'Untied points':k[0].toUpperCase()+k.slice(1))}: ${pct(o,k).toFixed(0)}%" style="width:${pct(o,k).toFixed(1)}%;background:${C[k]}"></span>`).join('')}</div></td><td class="num-cell">${pct(o,'draft').toFixed(0)}%</td><td class="num-cell">${pct(o,'waiver').toFixed(0)}%</td><td class="num-cell">${pct(o,'trade').toFixed(0)}%</td><td class="num-cell">${pct(o,'other').toFixed(0)}%</td></tr>`).join('');
  return `<p style="margin:0 0 8px">Across the league, <b>${(sum.draft/all*100).toFixed(0)}%</b> of started points came from drafted players, <b>${(sum.waiver/all*100).toFixed(0)}%</b> from waiver and free-agent pickups, and <b>${(sum.trade/all*100).toFixed(0)}%</b> from trades${sum.other/all>0.005?`. The other ${(sum.other/all*100).toFixed(0)}% could not be tied to a draft, pickup or trade on record`:''}.</p>
  ${mixLegendHtml([['Draft',C.draft],['Waivers / FA',C.waiver],['Trades',C.trade],['Untied',C.other]])}
  <div class="mixrows">${owners.map(o=>`<div class="mixrow"><div class="mixname">${currentTeamName(o)}</div>${mixBarHtml(['draft','waiver','trade','other'].map(k=>({k:k==='waiver'?'Waivers / FA':k==='other'?'Untied':k[0].toUpperCase()+k.slice(1),v:d[o][k].pts,c:C[k]})), tot(o))}<div class="mixnum">${f0(tot(o))}</div></div>`).join('')}</div>`;
}
function psSet(v){ _psYear = v==='all' ? 'all' : +v; const w = document.getElementById('psWrap'); if(w) w.innerHTML = pointsSourceInner(); }
function psScopeSet(v){ _psScope = v; const w = document.getElementById('psWrap'); if(w) w.innerHTML = pointsSourceInner(); document.querySelectorAll('#psScope .toggle-btn').forEach(b=>b.classList.toggle('active', b.dataset.s===v)); }
function pointsSourceHtml(){
  const by = pointsSourceData().all || {}; const years = Object.keys(by).filter(k=>k!=='all').map(Number).sort((a,b)=>b-a);
  if(!years.length) return '';
  const live = typeof currentSeasonInProgressYear==='function' ? currentSeasonInProgressYear() : null;
  return `<div id="jump-pointssource" class="section-title" style="margin-top:32px">${iconSvg('standings')}Where the Points Come From <span class="sub">started points by how the team got the player</span></div>
  <div class="card" style="padding:12px 16px">
    <div class="view-toggle" id="psScope" style="margin-bottom:10px"><button type="button" class="toggle-btn${_psScope==='reg'?' active':''}" data-s="reg" onclick="psScopeSet('reg')">Regular season</button><button type="button" class="toggle-btn${_psScope==='all'?' active':''}" data-s="all" onclick="psScopeSet('all')">Including playoffs</button></div>
    <div style="margin:0 0 8px"><select onchange="psSet(this.value)"><option value="all"${_psYear==='all'?' selected':''}>All seasons</option>${years.map(y=>`<option value="${y}"${_psYear===y?' selected':''}>${y}${y===live?' (to date)':''}</option>`).join('')}</select></div>
    <div id="psWrap">${pointsSourceInner()}</div>
    <p class="note" style="margin:8px 0 0">Started weeks only. Regular season matches PF on the All-Time Results table; including playoffs adds real bracket games. The latest route in force that week counts, so a player dropped and re-added counts as a pickup. Team Methot is left out.</p>
  </div>`;
}
