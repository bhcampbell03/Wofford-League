/* ============ ANALYTICS HUB CLEANUP: merged tiles with tabs, question blurbs with a live example, "How to read this" boxes, glossary links ============ */
// The hub registry (AH_FEATURES in 48-interactions-boot.js) lists every section as its own tile. This pass folds related ones into one tile whose sections become tabs.
// Section ids (jump-...) do not change, so jump links, the mobile chips and analyticsHubFor() keep working.
const AH_MERGES = [
  {key:'scoring', title:'Scoring & Results', icon:'standings', order:['charts','scoring','plus','boards','halves','close'], q:'Who scored, who won and how close was it?',
   how:'Charts and Scoring & Luck follow the season picker; the other tabs cover every season at once. Win % and points per game are the base measures; Luck compares a team\'s record with the wins its weekly scores earned against everyone (<a class="gloss-link" data-g="luck-xw-xl">xW</a>). PF+ and PA+ index points for and against to the league average (<a class="gloss-link" data-g="pf-and-pa">PF+ and PA+</a>). Pick a tab to see what its columns mean.'},
  {key:'health', title:'League Health', icon:'standings', order:['health'], q:'Is the league getting more even?',
   how:'Parity asks whether talent gaps are real or just luck. The <a class="gloss-link" data-g="noll-scully-ratio">Noll-Scully ratio</a> compares the real spread of win percentages with coin-flip results (1.00 is pure chance). The table under the Parity chart gives it for every season, along with how much of the spread is skill.'},
  {key:'strength', title:'Strength & Milestones', icon:'timeline', order:['strength','milestones'], q:'Who has been the best team over time, and what record is about to fall?',
   how:'Each owner\'s line is an <a class="gloss-link" data-g="elo-rating">Elo rating</a>: it starts at 1500, rises with wins over strong teams and falls with losses to weak ones. Milestones lists round-number marks owners are close to and records this season is chasing.'},
  {key:'owners', title:'Owners & Rosters', icon:'target', order:['owners','construction'], q:'How does each owner play the game, and what roster mix wins?',
   how:'Profiles count what each owner has done: draft style, waiver volume, trades, scoring spread and <a class="gloss-link" data-g="bench-regret">bench regret</a>. Roster Construction shows the share of started points by position and how each mix finished. Both describe the past; they do not prescribe a strategy.'},
  {key:'luck', title:'Luck & Close Calls', icon:'target', order:['luck','waterfall','swing','luckgames','beats','turning'], q:'Who got robbed, and who got help?',
   how:'Negative luck means fewer wins than the weekly scores earned. <a class="gloss-link" data-g="schedule-swing">Schedule Swing</a> measures the opponents drawn, a separate effect. The Sankey splits a team\'s wins by where its points came from (draft by round, waivers, trades and unaccounted for), and the turning-point tab lists the games that moved playoff odds most.'},
  {key:'whatif', title:'What-If Tools', icon:'trade', order:['whatif','replay','odds'], q:'What if one thing had gone the other way?',
   how:'Schedule What-If replays a season on another team\'s schedule. Season Replay reverses a game or undoes a waiver pickup or a trade and rebuilds the standings. Playoff Odds by Start counts how often teams with a given start reached the playoffs.'},
  {key:'pfinder', title:'Search Tools', icon:'target', order:['pfinder','csearch'], q:'Which players or seasons match what I am looking for?',
   how:'Player Finder totals one player over any stretch of weeks. Conditional Search lists every team-season or player-season that meets conditions you set, such as 120 points per game and a missed playoff. Results are the matching rows, nothing is projected.'},
  {key:'war', title:'Players', icon:'power', order:['war','pointsfrom','agecurve','stacks'], q:'Which players actually moved the standings?',
   how:'<a class="gloss-link" data-g="war-wins-above-replacement">WAR</a> counts the wins a starter added over a free replacement at his position. Where the Points Come From credits started points to draft, waivers or trades. Age Curves and Team Stacks show how production changes with age and with same-team pairings.'},
  {key:'injury', title:'Injuries & Games Missed', icon:'bench', order:['injury','missed'], q:'What did injuries and missed games cost?',
   how:'Both tabs count points lost to starters who did not play. Injury Impact is by team and season; Games Missed Cost lists the individual starters.'},
  {key:'draft', title:'Draft Value', icon:'draft', order:['draft','slotcurve','dstyle'], q:'Who drafts well, and does the pick number matter?',
   how:'Value compares a player\'s season with where he went. <a class="gloss-link" data-g="adp-average-draft-position">ADP</a> is the market\'s expected pick. The slot curve shows how finishes vary by draft position, and Draft Styles labels each draft (early QB, Zero RB and so on) with its results.'},
  {key:'waiver', title:'Waivers & Market', icon:'trade', order:['waiver','market'], q:'Are waiver pickups and early reaches worth it?',
   how:'Waiver Value counts started points after each add against the player dropped. Market Inefficiency compares each pick with the average player at the same position and ADP rank, so a positive number means a <a class="gloss-link" data-g="reach">reach</a> paid off or a value pick delivered.'},
  {key:'model', title:'Model & Projections', icon:'chart', order:['model','proj'], q:'How good are the projections?',
   how:'The report card grades the model week by week: points missed per team score and the <a class="gloss-link" data-g="brier-score">Brier score</a> of its win probabilities (lower is better; 0.250 is a coin flip). The Model monitor compares the latest week with the model\'s own history. The projection tab compares lineups with ESPN\'s numbers.'},
  {key:'ros', title:'Rest of Season', icon:'timeline', order:['ros'], q:'What does the rest of the schedule look like?',
   how:'Every player on a roster with byes and opponents through week 18, the betting line, and the fantasy playoff weeks marked.'},
  {key:'reconcile', title:'Data Checks', icon:'target', order:['reconcile'], q:'Do the league\'s numbers agree with the NFL\'s?',
   how:'Compares every league QB, RB, WR and TE line with the public nflverse stats, scored as <a class="gloss-link" data-g="ppr-points-per-reception">PPR</a>, and rebuilds each defense score. Lines more than 3 points apart are listed.'}
];
const AH_GROUPS_NEW = [
  {name:'Scoring & Results', keys:['scoring','health','strength','owners']},
  {name:'Luck & What-If',    keys:['luck','whatif']},
  {name:'Players & Data',    keys:['war','injury','pfinder','reconcile']},
  {name:'Draft & Waivers',   keys:['draft','waiver']},
  {name:'Projections',       keys:['model','ros']}
];
// A live line for each tile, computed when the hub opens. Anything that fails or has no data just shows no line.
const AH_EXAMPLES = {
  scoring(){ const y = qfYears().slice(-1)[0], r = qfOwnerYears().filter(x=>x.y===y).sort((a,b)=>b.pf-a.pf)[0]; return r ? `${currentTeamName(r.o)} leads ${y} in points scored with ${r.pf.toFixed(0)}.` : ''; },
  health(){ const ys = qfYears().filter(y=>!isProvisionalYear(y)), y = ys.slice(-1)[0], rs = qfOwnerYears().filter(r=>r.y===y); if(!rs.length) return ''; const pc = rs.map(r=>r.w/r.g), m = qfMean(pc), obs = Math.sqrt(qfMean(pc.map(p=>(p-m)**2))), G = qfMean(rs.map(r=>r.g)); return `In ${y} the Noll-Scully ratio was ${(obs/Math.sqrt(0.25/G)).toFixed(2)} (1.00 is pure chance).`; },
  strength(){ const m = {}; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).forEach(t=>{ if(t.owner==='rm2') return; const o = m[t.owner] || (m[t.owner] = {w:0,l:0,n:0}); o.w += t.w||0; o.l += t.l||0; o.n++; })); const top = Object.entries(m).filter(([,o])=>o.n>=2).sort((a,b)=>b[1].w/(b[1].w+b[1].l)-a[1].w/(a[1].w+a[1].l))[0]; return top ? `${currentTeamName(top[0])} has the best career record at ${top[1].w}-${top[1].l}.` : ''; },
  owners(){ const d = ownerProfileData(), top = Object.values(d).sort((a,b)=>b.tradesPer-a.tradesPer)[0]; return top ? `${currentTeamName(top.o)} makes the most trades: ${top.tradesPer.toFixed(1)} a season.` : ''; },
  luck(){ const {rows} = waterfallData(), m = {}; rows.forEach(r=>{ m[r.o] = (m[r.o]||0)+r.luck; }); const low = Object.entries(m).sort((a,b)=>a[1]-b[1])[0]; return low ? `${currentTeamName(low[0])} has lost ${Math.abs(low[1]).toFixed(1)} wins to schedule luck over its career.` : ''; },
  whatif(){ const adds = (waiverValueData().adds||[]).length; return `${TRADES.length} trades and ${adds} waiver claims in the record can be undone and the season replayed.`; },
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
