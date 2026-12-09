// ===================== Ask the League, third round: season records, ties, medians, league loser, managers,
// draft steals against ADP, FAAB honesty, eliminations, league facts, bylaw and glossary lookups =====================
function askAllGames(){
  const out = [];
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).forEach(y=>(MATCHUPS[y]||[]).forEach(w=>w.g.forEach(([a,sa,b,sb])=>{
    if(!(sa>0||sb>0)) return; out.push({y, w:w.w, po:!!w.playoff, oA:ownerForTeam(y,a), sA:sa, oB:ownerForTeam(y,b), sB:sb}); })));
  return out;
}
// Every drafted player with a preseason ADP loaded, as overall pick minus ADP (positive = lasted longer than expected).
function askDraftAdpRows(year){
  const rows = [];
  Object.keys(DRAFTS).map(Number).filter(y=>!year||y===year).forEach(y=>{
    const pre = EXTRAS.pre[y], d = DRAFTS[y]; if(!pre || !pre.adpSource || !d || !d.picks || !d.order) return;
    const n = d.order.length, idx = {}; pre.players.forEach(p=>{ if(p.adp!=null) idx[_exNorm(p.n)] = p; });
    d.picks.forEach(pk=>{ const p = idx[_exNorm(pk.player)]; if(!p || !pk.teamOwner || pk.teamOwner==='rm2') return;
      const overall = (pk.round-1)*n + pk.pick; rows.push({y, overall, name:pk.player, pos:pk.position||p.pos, owner:pk.teamOwner, adp:p.adp, diff:overall-p.adp}); });
  });
  return rows;
}
function askIntentsV3(raw, t, ctx){
  const {oneEnt, year, nm, out, table, f1, listN} = ctx;
  const ex = id=>id!=='rm2';
  const done = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const lastDone = done[done.length-1];
  // FAAB: this league's transaction log records no amounts, so say so instead of ranking $0 bids
  if(/(bid|faab|claim)/.test(t) && /(biggest|most|highest|largest|spent|spend|expensive)/.test(t) && !WAIVER_MOVES.some(m=>m.bid>0))
    return out('This league\'s ESPN transaction log does not record FAAB amounts (every claim shows $0), so there is no bid ranking to give.', '', 'Waiver activity by team, pickup value and adds and drops are all available: ask "who has made the most waiver moves" or "who has the best waiver pickups".');
  // season totals: most or fewest points in a season
  if(/(points|pf|scoring)/.test(t) && /(most|highest|fewest|lowest|least|best|worst)/.test(t) && /(in a (single )?season|in one season|single season|season total|per season|in a year)/.test(t)){
    const hi = /(most|highest|best)/.test(t); const rows = [];
    done.forEach(y=>SEASONS[y].forEach(x=>{ const o = ownerForTeam(y, x.team); if(o && ex(o) && x.pf!=null) rows.push({y, o, team:x.team, pf:x.pf}); }));
    rows.sort((a,b)=>hi?b.pf-a.pf:a.pf-b.pf); const r = rows[0];
    return out(`${hi?'Most':'Fewest'} regular-season points in a season: <b>${nm(r.o)}</b> with <b>${f1(r.pf)}</b> in ${r.y}.`, table(['Team','Season','Points'], rows.slice(0,listN).map(x=>[nm(x.o), x.y, f1(x.pf)])), 'Completed seasons only.');
  }
  // single-game scores for a season: "highest score this season", "lowest score in 2025"
  if(/(highest|top|best|lowest|worst|fewest)/.test(t) && /\bscores?\b/.test(t) && /(this season|this year|current season|in 20\d\d|20\d\d season)/.test(t) && !/(player|quarterback|running|receiver|\bqb\b|\brb\b|\bwr\b|\bte\b)/.test(t)){
    const y = year || currentSeasonInProgressYear() || lastDone; const hi = /(highest|top|best)/.test(t);
    const g = []; askAllGames().filter(x=>x.y===y && x.w<18 && (!oneEnt || x.oA===oneEnt || x.oB===oneEnt)).forEach(x=>{ if(ex(x.oA)) g.push({o:x.oA, s:x.sA, opp:x.oB, os:x.sB, w:x.w, po:x.po}); if(ex(x.oB)) g.push({o:x.oB, s:x.sB, opp:x.oA, os:x.sA, w:x.w, po:x.po}); });
    const rows = (oneEnt ? g.filter(x=>x.o===oneEnt) : g).sort((a,b)=>hi?b.s-a.s:a.s-b.s); if(!rows.length) return null;
    return out(`${hi?'Highest':'Lowest'} score of ${y}: <b>${nm(rows[0].o)}</b> with <b>${f1(rows[0].s)}</b> in week ${rows[0].w} (${rows[0].s>rows[0].os?'beat':'lost to'} ${nm(rows[0].opp)} ${f1(rows[0].os)}).`, table(['Team','Score','Week','Opponent'], rows.slice(0,listN).map(x=>[nm(x.o), f1(x.s), x.w, `${nm(x.opp)} (${f1(x.os)})`])), `${y} games through the latest completed week; week 18 is ignored.`);
  }
  // ties and medians
  if(/\bties\b|\btied\b|\bdraws?\b/.test(t) && /(how many|most|number of|count|ever)/.test(t) && !/(tiebreak|tie.?break)/.test(t)){
    const ties = askAllGames().filter(g=>g.sA===g.sB);
    return out(ties.length ? `There ${ties.length===1?'has been':'have been'} <b>${ties.length}</b> tied game${ties.length===1?'':'s'} in league history.` : 'There has never been a tied game in league history.', ties.length ? table(['Season','Week','Teams','Score'], ties.map(g=>[g.y, g.w, `${nm(g.oA)} vs ${nm(g.oB)}`, f1(g.sA)])) : '');
  }
  if(/\bmedian\b/.test(t) && /(score|points)/.test(t)){
    const v = askAllGames().filter(g=>g.w<18 && ex(g.oA) && ex(g.oB)).flatMap(g=>[g.sA,g.sB]).sort((a,b)=>a-b); const m = v.length%2 ? v[(v.length-1)/2] : (v[v.length/2-1]+v[v.length/2])/2;
    const mean = v.reduce((a,b)=>a+b,0)/v.length;
    return out(`The median team score is <b>${f1(m)}</b> across ${v.length} team-games (the average is ${f1(mean)}).`, '', 'All completed weeks since 2022 except week 18, without Team Methot.');
  }
  // league loser / wall of shame
  if(/(league loser|loser of the league|wall of shame|last place finishers|every last place|all the losers)/.test(t) || (/who (is|was) the (league )?loser/.test(t))){
    const rows = done.filter(y=>seasonLoser(y)).map(y=>{ const l = seasonLoser(y); return [y, nm(l.owner), `${l.w}-${l.l}`]; });
    const last = seasonLoser(lastDone);
    return out(`The ${lastDone} league loser is <b>${nm(last.owner)}</b> (${last.w}-${last.l}).`, table(['Season','League loser','Record'], rows.reverse()), 'League loser is the worst regular-season record, with ties settled as the bylaws say.');
  }
  // best and worst manager / franchise overall (the Franchise Grade)
  if(/(best|worst|top|greatest|strongest|weakest)/.test(t) && /(manager|owner|gm\b|general manager|franchise overall|team overall|overall team)/.test(t) && !/(draft|waiver|trade)/.test(t)){
    const hi = !/(worst|weakest)/.test(t);
    const rows = allOwnerIdsSorted().filter(ex).map(id=>({id, g:teamGrade(id)})).filter(r=>typeof r.g==='number'&&isFinite(r.g)).sort((a,b)=>hi?b.g-a.g:a.g-b.g);
    return out(`${hi?'Best':'Weakest'} franchise by overall grade: <b>${nm(rows[0].id)}</b> (${letterGrade(rows[0].g)}, ${Math.round(rows[0].g)}).`, table(['Team','Grade','Score'], rows.map(r=>[nm(r.id), letterGrade(r.g), Math.round(r.g)])), 'Eight categories graded against the rest of the league; see Franchise Grades on the History page.');
  }
  // who drafts best or worst
  if(/(best|worst|top|strongest|weakest)/.test(t) && /(drafter|drafting|at drafting|drafts best|drafts worst|draft grade|draft class)/.test(t)){
    const hi = !/(worst|weakest)/.test(t);
    const rows = allOwnerIdsSorted().filter(ex).map(id=>{ const d = franchiseDraftGradeFor(id); return {id, s:d&&d.score, l:d&&d.letter}; }).filter(r=>typeof r.s==='number'&&isFinite(r.s)).sort((a,b)=>hi?b.s-a.s:a.s-b.s);
    if(rows.length) return out(`${hi?'Best':'Weakest'} drafter: <b>${nm(rows[0].id)}</b> (${rows[0].l}, ${Math.round(rows[0].s)}).`, table(['Team','Draft grade','Score'], rows.map(r=>[nm(r.id), r.l, Math.round(r.s)])));
  }
  // draft steals and reaches against preseason ADP
  if(/(draft|pick|adp|reach)/.test(t) && /(best|worst|biggest|steal|reach|value|bust|vs adp|against adp)/.test(t) && !/(trade|waiver|bench|player of|grade)/.test(t)){
    const rows = askDraftAdpRows(year); if(rows.length){
      const reach = /(worst|reach|bust)/.test(t) && !/(steal|best|value)/.test(t);
      const sorted = rows.slice().sort((a,b)=>reach?a.diff-b.diff:b.diff-a.diff), r = sorted[0];
      return out(reach ? `Biggest reach${year?' of '+year:' on record'}: <b>${r.name}</b>, taken by ${nm(r.owner)} at pick ${r.overall} in ${r.y} against an ADP of ${f1(r.adp)} (${Math.round(-r.diff)} picks early).` : `Biggest steal${year?' of '+year:' on record'}: <b>${r.name}</b>, taken by ${nm(r.owner)} at pick ${r.overall} in ${r.y} against an ADP of ${f1(r.adp)} (${Math.round(r.diff)} picks late).`,
        table(['Pick','Player','Team','Season','ADP','Diff'], sorted.slice(0,listN).map(x=>[x.overall, x.name, nm(x.owner), x.y, f1(x.adp), (x.diff>0?'+':'')+f1(x.diff)])), 'ADP is FantasyPros\' preseason average draft position. "Early" and "late" compare this league\'s pick number with it, not how the player performed.');
    }
  }
  // how many teams make the playoffs
  if(/how many (teams|owners|organizations).*(make|qualify|get in|are in|reach).*(playoff|postseason)|how many (make|qualify for) the (playoffs|postseason)|playoff spots|how many playoff/.test(t))
    return out(`<b>${CURRENT_SEASON_PLAYOFF_SPOTS}</b> of the 12 teams make the playoffs.`, '', 'Article V of the bylaws. Seeding and tiebreakers are explained on the Playoffs page.');
  // eliminated and clinched, from the same magic-number logic as the Playoffs page
  if(/(eliminated|mathematically out|out of the playoff|out of playoff|no chance|clinch|clinched)/.test(t) && simYear()){
    const y = simYear(), mg = computeMagicNumbers(y), ids = Object.keys(mg).filter(ex);
    const cl = ids.filter(i=>mg[i].status==='in' && mg[i].clinched), el = ids.filter(i=>mg[i].status!=='in' && mg[i].eliminated), alive = ids.filter(i=>!cl.includes(i) && !el.includes(i));
    if(oneEnt && mg[oneEnt]){ const m = mg[oneEnt];
      return out(cl.includes(oneEnt) ? `${nm(oneEnt)} has clinched a ${y} playoff spot.` : el.includes(oneEnt) ? `${nm(oneEnt)} is eliminated from the ${y} playoffs.` : m.status==='in' ? `${nm(oneEnt)} holds a playoff spot but has not clinched (magic number ${m.value}).` : `${nm(oneEnt)} is outside the field but not eliminated.`, '', 'Same logic as the Clinching Picture on the Playoffs page.'); }
    const list = a=>a.length ? a.map(nm).join(', ') : 'none yet';
    return out(`${y} playoff picture: clinched <b>${list(cl)}</b>; eliminated <b>${list(el)}</b>.`, `<p class="note" style="margin:6px 0 0">Still in play: ${list(alive)}.</p>`, 'Same logic as the Clinching Picture on the Playoffs page.');
  }
  // league facts
  if(/(how many (people|owners|teams|members|managers)|league size|how big is the league)/.test(t) && /(league|in the|are there)/.test(t)){
    return out('The league has <b>12</b> teams.', '', 'Team Methot also ran a team in 2022 and 2023 before the franchise changed hands.');
  }
  if(/(when|what year).*(league|it).*(found|start|began|begin|created|established)|league (was )?(founded|started|established)/.test(t)){
    const ys = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b);
    return out(`The league started in <b>${ys[0]}</b>, and ${done.length} season${done.length===1?'':'s'} (${done[0]}–${lastDone}) are complete.`);
  }
  return null;
}
// Fallback just before "could not match": a bylaws lookup and glossary definitions.
function askFallbackV3(raw, t){
  const strip = s=>String(s).replace(/<[^>]+>/g,'').replace(/&ndash;/g,'-').replace(/&times;/g,'x').replace(/&divide;/g,'/').replace(/&sup2;/g,'2').replace(/&amp;/g,'&').replace(/&[a-z]+;/g,' ');
  const clean = t.trim();
  // glossary: "what does X mean", "define X", "what is X"
  const gm = clean.match(/(?:what does|what is|what's|define|meaning of|explain)\s+(?:an?\s+|the\s+)?(.+?)(?:\s+mean)?$/);
  if(gm){ const q = gm[1].trim().replace(/[^a-z0-9% /&+-]/g,''); if(q.length>=2){
    const hit = GLOSSARY.find(g=>{ const term = strip(g.term).toLowerCase(); return term===q || term.startsWith(q+' ') || term.startsWith(q+' (') || term.split(/[ (]/)[0]===q; });
    if(hit) return {lead:`<b>${strip(hit.term)}</b>: ${hit.def}`, extra:''}; } }
  // bylaws: keyword search on rule-style questions
  if(/(\brules?\b|bylaw|format|how does|how do|how is|how are|when is|when are|when do|scoring|commissioner|deadline|payout|buy.?in|tiebreak|tie break|keeper|draft order|who is the committee)/.test(clean)){
    const stop = new Set('the a an of is are do does how what when who which in on for to and or my our league this that it be can will with by at as from about'.split(' '));
    const toks = clean.replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2 && !stop.has(w)).map(w=>w.replace(/(ing|es|s)$/,''));
    if(toks.length){ const hits = [];
      BYLAWS.forEach(a=>a.items.forEach(it=>{ const txt = almRuleTxt(it), low = txt.toLowerCase(); let sc = 0; toks.forEach(w=>{ if(low.includes(w)) sc++; if(a.title.toLowerCase().includes(w)) sc += 0.5; });
        if(sc>0) hits.push({sc, art:a.title.replace(/–/g,'-'), txt}); }));
      hits.sort((a,b)=>b.sc-a.sc);
      if(hits.length && hits[0].sc>=1){ const top = hits.filter(h=>h.sc>=Math.max(1, hits[0].sc-0.5)).slice(0,4);
        return {lead:`From the league bylaws (${top[0].art}):`, extra:`<ul class="alm-facts">${top.map(h=>`<li>${h.txt}${h.art!==top[0].art?` <span class="note">(${h.art})</span>`:''}</li>`).join('')}</ul>`}; } }
  }
  return null;
}
