/* ============ ANALYTICS HUB CLEANUP: merged tiles with tabs, question blurbs with a live example, "How to read this" boxes, glossary links ============ */
// The hub registry (AH_FEATURES in 48-interactions-boot.js) lists every section as its own tile. This pass folds related ones into one tile whose sections become tabs.
// Section ids (jump-...) do not change, so jump links, the mobile chips and analyticsHubFor() keep working.
const AH_MERGES = [
  {key:'scoring', title:'Scoring & Results', icon:'standings', order:['charts','scoring','plus','boards','halves'], q:'Who scored, who won and how did the season change?',
   how:'Charts and Scoring & Luck follow the season picker; the other tabs cover every season at once. Win % and points per game are the base measures; Luck compares a team\'s record with the wins its weekly scores earned against everyone (<a class="gloss-link" data-g="luck-xw-xl">xW</a>). PF+ and PA+ index points for and against to the league average (<a class="gloss-link" data-g="pf-and-pa">PF+ and PA+</a>). Close-game records and the other single-game lists are on History under Records & Awards.'},
  {key:'health', title:'League Health', icon:'standings', order:['health'], q:'Is the league getting more even?',
   how:'Parity asks whether talent gaps are real or just luck. The <a class="gloss-link" data-g="noll-scully-ratio">Noll-Scully ratio</a> compares the real spread of win percentages with coin-flip results (1.00 is pure chance). The table under the Parity chart gives it for every season, along with how much of the spread is skill.'},
  {key:'owners', title:'Owners & Rosters', icon:'target', order:['owners','construction','strength'], q:'How does each owner play the game, and who has been strongest over time?',
   how:'Profiles count what each owner has done: draft style, waiver volume, trades, scoring spread and <a class="gloss-link" data-g="bench-regret">bench regret</a>. Roster Construction shows the share of started points by position and how each mix finished. All-Time Strength draws one <a class="gloss-link" data-g="elo-rating">Elo rating</a> line per owner: it rises with wins over strong teams and falls with losses to weak ones. All three describe the past; they do not prescribe a strategy.'},
  {key:'luck', title:'Luck & Schedule', icon:'target', order:['luck','swing','beats','whatif'], q:'Who got robbed, who got help, and what would a different schedule have done?',
   how:'Negative luck means fewer wins than the weekly scores earned. <a class="gloss-link" data-g="schedule-swing">Schedule Swing</a> measures the opponents drawn, a separate effect. Tough Beats lists losses as the model\'s favorite and Closest Finishes the smallest margins. Schedule What-If replays a season on another team\'s schedule. Worst beats, best steals and turning-point games are on History under Records & Awards.'},
  {key:'pfinder', title:'Search & Stats Lab', icon:'target', order:['pfinder','csearch','finder','lab'], q:'Which players, games or seasons match what I am looking for?',
   how:'Player Finder totals one player over any stretch of weeks. Conditional Search lists every team-season or player-season that meets conditions you set, such as 120 points per game and a missed playoff. Finder filters games, streaks and trades. Stats Lab draws a chart from any team and stat you pick. Results are the matching rows, nothing is projected.'},
  {key:'war', title:'Players', icon:'power', order:['war','agecurve','stacks'], q:'Which players actually moved the standings?',
   how:'<a class="gloss-link" data-g="war-wins-above-replacement">WAR</a> counts the wins a starter added over a free replacement at his position, for players and for whole rosters. Age Curves and Team Stacks show how production changes with age and with same-team pairings.'},
  {key:'injury', title:'Injuries & Games Missed', icon:'bench', order:['injury','missed'], q:'What did injuries and missed games cost?',
   how:'Both tabs count points lost to starters who did not play. Injury Impact is by team and season; Games Missed Cost lists the individual starters.'},
  {key:'draft', title:'Draft, Waivers & Wins', icon:'draft', order:['draft','waiver','market','waterfall','pointsfrom','pickvalue','slotcurve','dstyle'], q:'Who builds a roster well, and where do the wins come from?',
   first:['jump-pickrank','jump-waiver','jump-market','jump-waterfall'],
   how:'Draft views compare a player\'s season with where he went (<a class="gloss-link" data-g="adp-average-draft-position">ADP</a> is the market\'s expected pick). Waiver Value counts started points after each add against the player dropped. Market Inefficiency checks which early picks (<a class="gloss-link" data-g="reach">reaches</a>) paid off. The Sankey and Where the Points Come From split a team\'s wins and started points by source: draft round, waivers, trades. The other tabs under More cover draft slots, styles and forecasts.'},
  {key:'model', title:'Model & Projections', icon:'chart', order:['model','proj','ros'], q:'How good are the projections, and what does the rest of the schedule look like?',
   how:'The report card grades the model week by week: points missed per team score and the <a class="gloss-link" data-g="brier-score">Brier score</a> of its win probabilities (lower is better; 0.250 is a coin flip). The tune-up log, input check and model monitor sit under "Details for the model builder". The projection tab compares lineups with ESPN\'s numbers, and Rest of Season lists each rostered player\'s bye and opponents through week 18.'},
  {key:'reconcile', title:'Data Checks', icon:'target', order:['reconcile'], q:'Do the league\'s numbers agree with the NFL\'s?',
   how:'Compares every league QB, RB, WR and TE line with the public nflverse stats, scored as <a class="gloss-link" data-g="ppr-points-per-reception">PPR</a>, and rebuilds each defense score. Lines more than 3 points apart are listed. This is an upkeep check, reached from the "Data checks" link in the page footer.'}
];
const AH_GROUPS_NEW = [
  {name:'Scoring & Results',    keys:['scoring','health','owners']},
  {name:'Luck & Schedule',      keys:['luck']},
  {name:'Players & Search',     keys:['war','injury','pfinder']},
  {name:'Draft, Waivers & Wins', keys:['draft']},
  {name:'Projections',          keys:['model']}
];
// A live line for each tile, computed when the hub opens. Anything that fails or has no data just shows no line.
const AH_EXAMPLES = {
  scoring(){ const y = qfYears().slice(-1)[0], r = qfOwnerYears().filter(x=>x.y===y).sort((a,b)=>b.pf-a.pf)[0]; return r ? `${currentTeamName(r.o)} leads ${y} in points scored with ${r.pf.toFixed(0)}.` : ''; },
  health(){ const ys = qfYears().filter(y=>!isProvisionalYear(y)), y = ys.slice(-1)[0], rs = qfOwnerYears().filter(r=>r.y===y); if(!rs.length) return ''; const pc = rs.map(r=>r.w/r.g), m = qfMean(pc), obs = Math.sqrt(qfMean(pc.map(p=>(p-m)**2))), G = qfMean(rs.map(r=>r.g)); return `In ${y} the Noll-Scully ratio was ${(obs/Math.sqrt(0.25/G)).toFixed(2)} (1.00 is pure chance).`; },
  strength_unused(){ const m = {}; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).forEach(t=>{ if(t.owner==='rm2') return; const o = m[t.owner] || (m[t.owner] = {w:0,l:0,n:0}); o.w += t.w||0; o.l += t.l||0; o.n++; })); const top = Object.entries(m).filter(([,o])=>o.n>=2).sort((a,b)=>b[1].w/(b[1].w+b[1].l)-a[1].w/(a[1].w+a[1].l))[0]; return top ? `${currentTeamName(top[0])} has the best career record at ${top[1].w}-${top[1].l}.` : ''; },
  owners(){ const d = ownerProfileData(), top = Object.values(d).sort((a,b)=>b.tradesPer-a.tradesPer)[0]; return top ? `${currentTeamName(top.o)} makes the most trades: ${top.tradesPer.toFixed(1)} a season.` : ''; },
  luck(){ let best = null; QF_OWNERS().forEach(o=>{ let t = 0; qfYears().forEach(y=>{ try{ const r = luckRating(o,y); if(r && r.luck!=null) t += r.luck; }catch(e){} }); if(!best || t<best.t) best = {o,t}; }); return best ? `${currentTeamName(best.o)} has lost ${Math.abs(best.t).toFixed(1)} wins to luck over its career.` : ''; },
  pfinder(){ return `${plNameMap().size} players are searchable.`; },
  war(){ const y = qfYears().filter(v=>!isProvisionalYear(v)).slice(-1)[0], P = (qfPts()[y]||{}); let best = null; Object.keys(P).forEach(o=>Object.values(P[o]).forEach(p=>{ const s = qfSum(Object.values(p.wk)); if(!best || s>best.s) best = {s, p, o}; })); return best ? `${best.p.name} gave ${currentTeamName(best.o)} the most started points of ${y}: ${best.s.toFixed(0)}.` : ''; },
  injury(){ return ''; },
  draft(){ const rows = draftStyleRows(), c = {}; rows.forEach(r=>{ c[r.style] = (c[r.style]||0)+1; }); const top = Object.entries(c).sort((a,b)=>b[1]-a[1])[0]; return top ? `${top[1]} of ${rows.length} team drafts were "${top[0]}", the most common style.` : ''; },
  waiver(){ const a = (waiverValueData().adds||[]); return a.length ? `${a.length} claims on record; ${Math.round(a.filter(x=>x.starts>0).length/a.length*100)}% started at least once.` : ''; },
  model(){ try{ const c = MODEL_PARAMS.cv.all; return `Held-out games: the model picked ${Math.round(c.right/c.n*100)}% of winners.`; }catch(e){ return ''; } },
  ros(){ return ''; },
  reconcile(){ try{ const ys = Object.values(RECONCILE.years), m = qfSum(ys.map(y=>y.matched)), w = qfSum(ys.map(y=>y.within1)); return `${(w/m*100).toFixed(1)}% of ${m.toLocaleString()} player lines match the NFL stats within a point.`; }catch(e){ return ''; } }
};
(function mergeAnalyticsHub(){
  const byKey = k=>AH_FEATURES.find(f=>f.key===k);
  AH_MERGES.forEach(m=>{
    const target = byKey(m.key); if(!target) return;
    const parts = m.order.map(byKey).filter(Boolean), secs = [], secYears = {};
    parts.forEach(f=>{
      const about = AH_ABOUT[f.key] && AH_ABOUT[f.key].text;
      f.secs.forEach((s,i)=>{ secs.push(f.secs.length===1 ? [s[0], f.title===m.title?s[1]:f.title] : s); secYears[s[0]] = !!f.years; if(about && i===0 && !AH_SUB_ABOUT[s[0]]) AH_SUB_ABOUT[s[0]] = about; });
    });
    parts.forEach(f=>{ if(f!==target){ const i = AH_FEATURES.indexOf(f); if(i>=0) AH_FEATURES.splice(i,1); } });
    if(m.first){ const rk = id=>{ const k = m.first.indexOf(id); return k<0 ? 99 : k; }; secs.sort((a,b)=>rk(a[0])-rk(b[0])); }
    target.secs = secs; target.secYears = secYears; target.years = secs.some(s=>secYears[s[0]]);
    target.title = m.title; target.icon = m.icon; target.q = m.q; target.blurb = secs.length>6 ? secs.slice(0,5).map(s=>s[1]).join(', ')+` and ${secs.length-5} more` : secs.length>1 ? secs.map(s=>s[1]).join(', ') : (m.key==='reconcile' ? '' : target.blurb);
    AH_ABOUT[m.key] = {text:m.how, merged:true};
  });
  AH_GROUPS.length = 0; AH_GROUPS_NEW.forEach(g=>AH_GROUPS.push(g));
  AH_FEATURES.sort((a,b)=>{ const r = k=>{ const i = AH_GROUPS.findIndex(g=>g.keys.includes(k)); return i<0?99:i*100+AH_GROUPS[i].keys.indexOf(k); }; return r(a.key)-r(b.key); });
})();
// Terms in the "How to read this" boxes link to the glossary entry.
document.addEventListener('click', e=>{
  const a = e.target.closest && e.target.closest('.gloss-link'); if(!a) return; e.preventDefault();
  const slug = a.dataset.g; goToPage('Glossary');
  setTimeout(()=>{ const el = document.querySelector(`.gloss-item[data-slug="${slug}"]`); if(el){ el.scrollIntoView({behavior:'smooth', block:'center'}); el.style.transition = 'background .6s'; el.style.background = 'rgba(184,137,43,.25)'; setTimeout(()=>{ el.style.background = ''; }, 2200); } }, 120);
});

// Glossary as hover text: table headers and the terms in "How to read this" boxes that match a glossary entry get its first sentences as a tooltip.
// The full searchable list stays at the Glossary link in the footer.
let _glossTips = null;
function glossTipMap(){
  if(_glossTips) return _glossTips;
  const m = {}, plain = h=>h.replace(/<[^>]*>/g,'').replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ').trim();
  GLOSSARY.forEach(g=>{
    const term = plain(g.term), def = plain(g.def), short = def.length>230 ? (def.slice(0,230).replace(/\s+\S*$/,'')+'...') : def;
    const slug = term.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    const keys = new Set([term.toLowerCase(), term.toLowerCase().split(/ \(/)[0]]);
    const ab = term.match(/\(([^)]+)\)/); if(ab) ab[1].split(/\/| or /).forEach(x=>keys.add(x.trim().toLowerCase()));
    keys.forEach(k=>{ if(k && k.length>1 && !m[k]) m[k] = short; });
    m['#'+slug] = short;
  });
  return _glossTips = m;
}
function applyGlossaryFullTips(root){
  try{
    const M = glossTipMap(); if(!root) return;
    root.querySelectorAll('.gloss-link[data-g]').forEach(a=>{ const t = M['#'+a.dataset.g]; if(t && !a.dataset.tip) a.dataset.tip = t; });
    root.querySelectorAll('th').forEach(th=>{
      if(th.dataset.tip) return;
      const k = th.textContent.replace(/[\u25B2\u25BC]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
      if(k && M[k]) th.dataset.tip = M[k];
    });
  }catch(e){}
}
function openDataChecks(){ goToPage('Analytics'); setTimeout(()=>{ if(window.analyticsHubFor) window.analyticsHubFor('jump-reconcile'); }, 120); return false; }
