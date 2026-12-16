/* ============ PHASE 7: PARTNER MAP, SLOT HISTORY, DIRECTORY, RIVALRY FLAGS, SEASON RACE, HOLIDAY SKINS ============ */
// ---- Trade partner map ----
function renderTradePartnerMapHtml(){
  const ids = allOwnerIdsSorted().filter(i=>i!=="rm2");
  const m = {}; ids.forEach(a=>{ m[a] = {}; ids.forEach(b=>{ m[a][b] = 0; }); });
  TRADES.forEach(tr=>{ const a = tr.teamA, b = tr.teamB; if(a!==b && m[a] && m[a][b]!=null){ m[a][b]++; m[b][a]++; } });
  let max = 0, pairs = [], never = 0;
  ids.forEach((a,i)=>ids.forEach((b,j)=>{ if(j>i){ const n = m[a][b]; if(n>max) max = n; if(n) pairs.push({a,b,n}); else never++; } }));
  pairs.sort((x,y)=>y.n-x.n);
  const short = id=>{ const n = currentTeamName(id); return n.length>13 ? n.slice(0,12)+"…" : n; };
  const tot = id=>ids.reduce((s,b)=>s+m[id][b],0);
  return `<div class="table-wrap"><table class="tpm"><thead><tr><th></th>${ids.map(b=>`<th class="tpm-h" title="${currentTeamName(b)}"><span>${short(b)}</span></th>`).join("")}<th class="num-cell">Total</th></tr></thead><tbody>
    ${ids.map(a=>`<tr><th class="tpm-r">${currentTeamName(a)}</th>${ids.map(b=>{ const n = m[a][b]; if(a===b) return `<td class="tpm-self"></td>`; const k = max? n/max : 0; return `<td class="tpm-c" style="background:${n?`rgba(136,110,76,${(0.14+0.62*k).toFixed(2)})`:"transparent"};color:${k>.55?"#fff":"inherit"}" title="${currentTeamName(a)} and ${currentTeamName(b)}: ${n} trade${n===1?"":"s"}">${n||""}</td>`; }).join("")}<td class="num-cell"><b>${tot(a)}</b></td></tr>`).join("")}
  </tbody></table></div>
  <p class="note" style="margin-top:6px">${pairs.length ? `Most frequent partners: ${pairs.slice(0,3).map(p=>`${currentTeamName(p.a)} and ${currentTeamName(p.b)} (${p.n})`).join("; ")}. ` : ""}${never} of ${ids.length*(ids.length-1)/2} possible pairs have never traded.</p>`;
}
// ---- Draft slot history ----
function renderDraftSlotHistoryHtml(){
  const years = Object.keys(DRAFTS).map(Number).sort((a,b)=>a-b);
  const n = Math.max(...years.map(y=>(DRAFTS[y].order||[]).length));
  const finish = (y,id)=>{ const s = (SEASONS[y]||[]).find(x=>x.owner===id); return s ? s.rank : null; };
  const ord = k=>k+(["th","st","nd","rd"][(k%100>10&&k%100<14)?0:Math.min(k%10,4)%4]||"th");
  const sums = {}, counts = {};
  const rows = []; 
  for(let s=1;s<=n;s++){
    const cells = years.map(y=>{
      const o = (DRAFTS[y].order||[])[s-1]; if(!o) return `<td></td>`;
      const pk = (DRAFTS[y].picks||[]).find(p=>p.round===1 && p.pick===s);
      const f = finish(y,o);
      if(f){ sums[s] = (sums[s]||0)+f; counts[s] = (counts[s]||0)+1; }
      return `<td><div class="team-name">${currentTeamName(o)}</div><div class="note" style="font-size:11px">${pk?`${pk.player} <span class="aw-pos">${pk.position}</span>`:""}</div><div class="note" style="font-size:11px">${f?`finished ${ord(f)}`:"season in progress"}</div></td>`;
    });
    rows.push(`<tr><th class="num-cell">${s}</th>${cells.join("")}<td class="num-cell">${counts[s]?`<b>${(sums[s]/counts[s]).toFixed(1)}</b> <span class="note">(${counts[s]} yr${counts[s]===1?"":"s"})</span>`:"&mdash;"}</td></tr>`);
  }
  return `<div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell" data-tip="First-round pick position">Slot</th>${years.map(y=>`<th>${y}</th>`).join("")}<th class="num-cell" data-tip="Average final standing of the teams that held this slot, completed seasons only">Avg finish</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>
  <p class="note" style="margin-top:6px">Each cell shows who held the slot, their first-round pick, and where that team finished. Draft slots are set by the March Madness pool (Bylaws, Article VII).</p>`;
}
/* ---- Ask the League: plain-English questions answered from the league's own data ---- */
let _askGames = null, _askAlias = null;
const _askNorm = s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function askGames(){
  if(_askGames) return _askGames;
  const out = [];
  Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b).forEach(year=>{
    (MATCHUPS[year]||[]).slice().sort((a,b)=>a.w-b.w).forEach(wk=>{
      (wk.g||[]).forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!oA || !oB || sA==null || sB==null) return;
        out.push({year, wk:wk.w, po:!!wk.playoff, label:(wk.playoff||('Week '+wk.w)), oA, oB, sA, sB});
      });
    });
  });
  return (_askGames = out);
}
// every game from one owner's point of view
function askOwnerGames(id){
  const r = [];
  askGames().forEach(g=>{
    if(g.oA===id) r.push({...g, me:g.oA, opp:g.oB, pf:g.sA, pa:g.sB});
    else if(g.oB===id) r.push({...g, me:g.oB, opp:g.oA, pf:g.sB, pa:g.sA});
  });
  r.forEach(g=>{ g.win = g.pf>g.pa; g.tie = g.pf===g.pa; });
  return r;
}
function askAliases(){
  if(_askAlias) return _askAlias;
  const map = {};
  const add = (a,id)=>{ a = _askNorm(a); if(a.length<3 || ['team','the','and','for','who','wide','use','josh'].includes(a)) return; (map[a] = map[a] || new Set()).add(id); };
  allOwnerIdsSorted().forEach(id=>{
    add(currentTeamName(id), id);
    try{ teamHistory(id).forEach(n=>add(n,id)); }catch(e){}
    const nm = ownerName(id); add(nm, id);
    const parts = String(nm).split(/\s+/); if(parts.length>1){ add(parts[0], id); add(parts[parts.length-1], id); }
  });
  const list = Object.keys(map).filter(a=>map[a].size===1).map(a=>({a, id:[...map[a]][0]})).sort((x,y)=>y.a.length-x.a.length);
  return (_askAlias = list);
}
function askEntities(q){
  let s = ' '+_askNorm(q)+' ';
  const found = [];
  askAliases().forEach(({a,id})=>{
    const k = ' '+a+' ';
    let i = s.indexOf(k);
    while(i>=0){ found.push({id, pos:i}); s = s.slice(0,i)+' '.repeat(k.length)+s.slice(i+k.length); i = s.indexOf(k); }
  });
  found.sort((x,y)=>x.pos-y.pos);
  const ids = []; found.forEach(f=>{ if(!ids.includes(f.id)) ids.push(f.id); });
  return ids;
}

// ---- Ask the League: extra data sources (player scoring, projections, odds, bench, injuries, acquisition) ----
let _askPlayerIdx = null;
function askPlayerRows(){
  if(_askPlayerIdx) return _askPlayerIdx;
  const rows = [];
  Object.keys(PLAYER_SCORES).map(Number).sort((a,b)=>a-b).forEach(y=>{
    const wks = PLAYER_SCORES[y];
    Object.keys(wks).map(Number).sort((a,b)=>a-b).forEach(w=>Object.keys(wks[w]).forEach(team=>{
      const o = ownerForTeam(y,team); if(!o || o==='rm2') return;
      wks[w][team].forEach(p=>{ if(p.pts==null) return; rows.push({y,w,o,n:p.name,k:_askNorm(p.name),pos:p.pos,pts:p.pts,bench:!!p.bench}); });
    }));
  });
  return (_askPlayerIdx = rows);
}
let _askPlayerNames = null;
function askFindPlayer(q){
  if(!_askPlayerNames){ const m = new Map(); askPlayerRows().forEach(r=>{ if(!m.has(r.k)) m.set(r.k,r.n); }); _askPlayerNames = [...m.entries()].filter(([k])=>k.length>=7).sort((a,b)=>b[0].length-a[0].length); }
  const nq = ' '+_askNorm(q)+' ';
  for(const [k,n] of _askPlayerNames){ if(nq.includes(' '+k+' ')) return {k,n}; }
  return null;
}
function askLatestOdds(){
  if(typeof ODX==="undefined" || !ODX) return null;
  const ys = Object.keys(ODX).map(Number).sort((a,b)=>b-a); if(!ys.length) return null;
  const wk = Object.keys(ODX[ys[0]]).map(Number).sort((a,b)=>b-a); if(!wk.length) return null;
  return {year:ys[0], week:wk[0], data:ODX[ys[0]][wk[0]]};
}

function askRunQuestionCore(q){
  const raw = String(q||'').trim();
  const t = ' '+raw.toLowerCase().replace(/[?!.]+$/,'')+' ';
  const ents = askEntities(raw);
  const nm = id=>currentTeamName(id);
  const ex = id=>id!=='rm2';
  const f2 = v=>v.toFixed(2), f1 = v=>v.toFixed(1);
  const yearM = t.match(/\b(20\d\d)\b/); const year = yearM ? +yearM[1] : null;
  const numM = t.match(/(\d+(?:\.\d+)?)/g);
  const when = g=>`${g.year} ${g.label}`;
  const table = (heads, rows)=>`<div class="table-wrap"><table class="table-compact"><thead><tr>${heads.map((h,i)=>`<th${i?' class="num-cell"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="num-cell"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const out = (lead, extra, note)=>({html:`<p class="ask-lead">${lead}</p>${extra||''}${note?`<p class="note">${note}</p>`:''}`});
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b);
  const span = years.length ? `${years[0]}–${years[years.length-1]}` : '';
  const methotNote = 'Team Methot is left out of league-wide stat answers, and week 18 is ignored for low scores, as in the rest of the site.';
  const oneEnt = ents[0] || null;
  // ================= expanded intents =================
  const ordn = k=>k+(["th","st","nd","rd"][(k%100>10&&k%100<14)?0:Math.min(k%10,4)%4]||"th");
  const wkM = t.match(/\bweek\s*(\d{1,2})\b/); const weekN = wkM ? +wkM[1] : null;
  const allOwners = allOwnerIdsSorted().filter(ex);
  const tradesAll = (typeof TRADES!=='undefined' ? TRADES : []);
  // ================= second expansion: luck, score lists, all-play, schedule and more =================
  const latestY = years[years.length-1];
  const nM = t.match(/(?:top|bottom|lowest|highest|best|worst|fewest)\s*(\d{1,2})\b|\b(\d{1,2})\s+(?:lowest|highest|best|worst|fewest|top)/);
  const listN = nM ? Math.min(25, +(nM[1]||nM[2])) : 5;
  const allPlayYear = y=>{ const rec = {}; (MATCHUPS[y]||[]).filter(w=>!w.playoff).forEach(wk=>{ const sc = []; wk.g.forEach(([a,sa,b,sb])=>{ const oa = ownerForTeam(y,a), ob = ownerForTeam(y,b); if(oa&&sa!=null) sc.push([oa,sa]); if(ob&&sb!=null) sc.push([ob,sb]); }); sc.forEach(([o,s])=>{ const r = rec[o] = rec[o]||{w:0,l:0,t:0}; sc.forEach(([o2,s2])=>{ if(o2===o) return; if(s>s2) r.w++; else if(s<s2) r.l++; else r.t++; }); }); }); return rec; };

  // ================= "where is ..." : a player's roster, a team's home and standing, or a page on the site =================
  if(/\bwhere\b/.test(t) && /\bwhere\s+(is|are|was|were|can i|do i|would i|did|does|do|am i|to find|might)\b|^\s*where\b/.test(t)){
    // a named player: which roster he is on
    { const pl = askFindPlayer(raw);
      if(pl){
        const rs = askPlayerRows().filter(r=>r.k===pl.k && ex(r.o)); 
        if(rs.length){
          const last = rs.reduce((a,r)=>(r.y>a.y||(r.y===a.y&&r.w>a.w))?r:a, rs[0]);
          const latestRows = askPlayerRows().reduce((a,r)=>(r.y>a.y||(r.y===a.y&&r.w>a.w))?r:a, {y:0,w:0});
          const here = (last.y===latestRows.y && last.w===latestRows.w);
          const slot = last.bench ? 'on the bench' : 'in the starting lineup';
          const hist = {}; rs.forEach(r=>{ hist[r.o]=(hist[r.o]||0)+1; });
          const histList = Object.keys(hist).sort((a,b)=>hist[b]-hist[a]).map(o=>`${nm(o)} (${hist[o]} wk)`).join(', ');
          return out(here
            ? `<b>${pl.n}</b> is on <b>${nm(last.o)}</b>'s roster as of ${last.y} week ${last.w}, ${slot}.`
            : `<b>${pl.n}</b> is not on any roster in the latest data. The last team to carry him was <b>${nm(last.o)}</b> (${last.y} week ${last.w}).`,
            '', `Teams that have rostered him: ${histList}. Box-score data only, so a player added after the latest scored week will not show yet.`);
        }
      }
    }
    // a team or owner: home city and where the team stands
    if(oneEnt){
      const wantsRank = /(rank|ranked|standing|standings|place|placed|stand|stands|sit|sits|seed|seeded|finish|finished)/.test(t);
      const y0 = latestY; const tot = seasonTotalsFromGames(oneEnt,y0);
      let stand = '';
      if(tot){
        const order = allOwners.filter(o=>seasonTotalsFromGames(o,y0)).sort((a,b)=>{ const A=seasonTotalsFromGames(a,y0), B=seasonTotalsFromGames(b,y0); return (B.w-A.w)||(B.pf-A.pf); });
        const k = order.indexOf(oneEnt)+1; if(k) stand = `${nm(oneEnt)} sits <b>${ordn(k)}</b> of ${order.length} in ${y0} at ${tot.w}-${tot.l}${tot.t?'-'+tot.t:''}, with ${f1(tot.pf)} points for.`;
      }
      const home = (typeof TEAM_LOCATIONS!=='undefined' && TEAM_LOCATIONS[oneEnt]) ? `${ownerName(oneEnt)} (${nm(oneEnt)}) is from <b>${TEAM_LOCATIONS[oneEnt].label}</b>.` : '';
      if(wantsRank && stand) return out(stand);
      if(home || stand) return out([home, stand].filter(Boolean).join(' '));
    }
    // a page or section of the site
    { const words = t.replace(/\bwhere\s+(is|are|can i find|can i see|do i find|do i see|would i find|would i see|to find)\b/g,' ').replace(/\b(the|a|an|my|our|section|page|tab|on|site|website)\b/g,' ').replace(/[^a-z0-9&\/ ]/g,' ').replace(/\s+/g,' ').trim();
      if(words.length>=3 && typeof FEATURE_INDEX!=='undefined'){
        let best = null, bestScore = 0;
        FEATURE_INDEX.forEach(f=>{
          const cands = [f.label.toLowerCase(), ...(f.keywords||[]).map(k=>k.toLowerCase())];
          cands.forEach(c=>{ if(c.length<3) return; const hit = words.includes(c) || (c.split(' ').length>1 && c.split(' ').every(w=>words.includes(w))); if(hit && c.length>bestScore){ best = f; bestScore = c.length; } });
        });
        if(best){
          const where = `${best.page}${best.subTab?' &rsaquo; '+best.subTab:''}`;
          const btn = `<button type="button" class="toggle-btn" style="margin-top:6px" onclick='goToPage(${JSON.stringify(best.page)},null,${JSON.stringify(best.subTab||null)})'>Open ${best.label}</button>`;
          return out(`<b>${best.label}</b> is on the <b>${where}</b> page.`, btn);
        }
      }
    }
  }
  const _lgY = (typeof LGX!=="undefined" && LGX) ? Object.keys(LGX).map(Number).sort((a,b)=>b-a)[0] : null;
  const _posM = t.match(/\b(qbs?|rbs?|wrs?|tes?|ks|kickers?|quarterbacks?|running backs?|wide receivers?|tight ends?|d\/st|defenses?)\b/);
  const _posKey = _posM ? ({qb:'QB',qbs:'QB',quarterback:'QB',quarterbacks:'QB',rb:'RB',rbs:'RB','running back':'RB','running backs':'RB',wr:'WR',wrs:'WR','wide receiver':'WR','wide receivers':'WR',te:'TE',tes:'TE','tight end':'TE','tight ends':'TE',k:'K',ks:'K',kicker:'K',kickers:'K','d/st':'D/ST',defense:'D/ST',defenses:'D/ST'})[_posM[1]] : null;
  { const v2 = askIntentsV2(raw, t, {oneEnt, ents, year, listN, nm, out, table, f1, latestY, posKey:_posKey}); if(v2) return v2; }
  // ================= almanac: "tell me about ..." =================
  if(/\b(tell me about|who is|who was|who are|what is|what was|what are|what do you know about|describe|profile of|summary of|summarize|about|almanac|background on|bio)\b/.test(t) && !/\b(highest|lowest|most|least|best|worst|average|how many|how much|when|where)\b/.test(t)){
    const al = almanacBotAnswer(raw, t, oneEnt); if(al) return out(al.lead, al.extra);
  }
  // ================= third expansion: players, projections, odds, bench, sources, injuries =================
  // a named player: points scored for each owner
  { const pl = askFindPlayer(raw);
    if(pl && /(points|scored|score|how (many|much)|stats|production|best game|started|owned|had him|rostered)/.test(t) && !/(draft|traded|trade)/.test(t)){
      const rs = askPlayerRows().filter(r=>r.k===pl.k && (!year||r.y===year));
      if(rs.length){
        const by = {}; rs.forEach(r=>{ const b = by[r.o] = by[r.o]||{st:0,g:0,bp:0,best:null}; if(r.bench){ b.bp+=r.pts; } else { b.st+=r.pts; b.g++; if(!b.best||r.pts>b.best.pts) b.best=r; } });
        const list = Object.keys(by).sort((a,b)=>by[b].st-by[a].st);
        const tot = list.reduce((a,o)=>a+by[o].st,0), gm = list.reduce((a,o)=>a+by[o].g,0);
        return out(`<b>${pl.n}</b> has scored <b>${f1(tot)}</b> points in starting slots across ${gm} starts${year?' in '+year:''}.`, table(['Owner','Started pts','Starts','Best start','Bench pts'], list.map(o=>[nm(o),f1(by[o].st),by[o].g,by[o].best?`${f1(by[o].best.pts)} (${by[o].best.y} wk ${by[o].best.w})`:'&mdash;',f1(by[o].bp)])), 'Counts weeks with box-score data. Team Methot is left out.');
      }
    } }
  // top scorers (players), optionally by owner, year, position
  if(/(top|best|leading|highest|most).*(scorer|scorers|player|players|starter|starters|rb|wr|qb|te|kicker|defense)|which player.*(most|scored)|player.*(most points|scored the most)/.test(t) && !/(single|game|week|performance)/.test(t) && !/(draft|pick|trade|team|owner|season record|win)/.test(t.replace(/\bplayers? on\b/,'')) || (/(who is|who was|who has).*(best|top).*(player|scorer)/.test(t))){
    const rs = askPlayerRows().filter(r=>!r.bench && (!year||r.y===year) && (!oneEnt||r.o===oneEnt) && (!_posKey||r.pos===_posKey));
    if(rs.length){
      const m = {}; rs.forEach(r=>{ const k = r.k+'|'+r.y; const e = m[k] = m[k]||{n:r.n,y:r.y,pos:r.pos,pts:0,g:0,owners:new Set()}; e.pts+=r.pts; e.g++; e.owners.add(r.o); });
      const list = Object.values(m).sort((a,b)=>b.pts-a.pts).slice(0,listN);
      return out(`Top started-points ${year?'in '+year+' ':''}${_posKey?'at '+_posKey+' ':''}${oneEnt?'for '+nm(oneEnt)+' ':''}: <b>${list[0].n}</b> with <b>${f1(list[0].pts)}</b> (${list[0].y}).`, table(['Player','Pos','Season','Started pts','Starts','Owner(s)'], list.map(e=>[e.n,e.pos,e.y,f1(e.pts),e.g,[...e.owners].map(nm).join(', ')])), 'Points a player scored while in a starting slot. Team Methot is left out.');
    }
  }
  // best single player game
  if(/(best|highest|biggest|top|most).*(player|individual).*(game|week|performance|score)|(best|highest|biggest).*(game|week|performance) by a (player|rb|wr|qb|te)/.test(t)){
    const rs = askPlayerRows().filter(r=>!r.bench && (!year||r.y===year) && (!oneEnt||r.o===oneEnt) && (!_posKey||r.pos===_posKey)).sort((a,b)=>b.pts-a.pts).slice(0,listN);
    if(rs.length) return out(`Best single game by a started player${year?' in '+year:''}: <b>${rs[0].n}</b> with <b>${f1(rs[0].pts)}</b> for ${nm(rs[0].o)} (${rs[0].y} week ${rs[0].w}).`, table(['Player','Pos','Points','Owner','Game'], rs.map(r=>[r.n,r.pos,f1(r.pts),nm(r.o),`${r.y} wk ${r.w}`])));
  }
  // projections vs actual
  if(/\b(project|projected|projection|projections)\b|beat (the )?(espn|projection)|espn.?s? (forecast|number)/.test(t) && _lgY && typeof projAccuracyData==='function'){
    const d = projAccuracyData(year && LGX[year] ? year : _lgY); const rows = Object.keys(d).filter(ex).map(o=>{ const a = d[o]; if(!a.length) return null; const diff = a.reduce((s,r)=>s+(r.act-r.proj),0);
      return {o,n:a.length,diff,per:diff/a.length,beat:a.filter(r=>r.act>r.proj).length}; }).filter(Boolean);
    if(rows.length){
      const y0 = year && LGX[year] ? year : _lgY;
      if(oneEnt){ const r = rows.find(x=>x.o===oneEnt); if(r) return out(`${nm(oneEnt)} has beaten ESPN's projection in <b>${r.beat} of ${r.n}</b> games in ${y0}, averaging <b>${r.per>=0?'+':''}${f1(r.per)}</b> points a game against the projection.`); }
      const worst = /(worst|miss|under|below|disappoint|fall short|least)/.test(t) && !/(best|most|beat)/.test(t);
      rows.sort((a,b)=>worst?a.per-b.per:b.per-a.per);
      return out(`${worst?'Furthest below':'Most above'} ESPN's projection in ${y0}: <b>${nm(rows[0].o)}</b>, averaging ${rows[0].per>=0?'+':''}${f1(rows[0].per)} a game.`, table(['Team','Avg vs proj','Total vs proj','Games beat','Games'], rows.map(r=>[nm(r.o),(r.per>=0?'+':'')+f1(r.per),(r.diff>=0?'+':'')+f1(r.diff),r.beat,r.n])), `Uses ESPN's team projection for each week it was recorded (${y0}).`);
    }
  }
  // playoff, bye and title odds
  if(/\b(odds|chances?|probability|probabilities|clinch|projected wins|bye|first.?round bye|favorite to win|favourite)\b/.test(t) && !/(upset|beaten|bye week of)/.test(t)){
    const od = askLatestOdds();
    if(od){
      const pc = v=>(v>=0.995?'>99%':v<0.005?(v>0?'<1%':'0%'):Math.round(v*100)+'%');
      const keys = Object.keys(od.data).filter(ex);
      if(oneEnt && od.data[oneEnt]){ const r = od.data[oneEnt]; return out(`After week ${od.week} of ${od.year}, ${nm(oneEnt)} has a <b>${pc(r.p)}</b> chance to make the playoffs, <b>${pc(r.b)}</b> for a first-round bye and <b>${pc(r.t)}</b> to win the title, with ${f1(r.w)} projected wins.`, '', 'From the weekly season simulation (thousands of simulated finishes).'); }
      const sortKey = /\bbye\b/.test(t) ? 'b' : /(playoff|make|clinch)/.test(t) && !/(title|champion|win it all|favorite|favourite)/.test(t) ? 'p' : 't';
      keys.sort((a,b)=>od.data[b][sortKey]-od.data[a][sortKey]);
      const lab = {t:'title',b:'first-round bye',p:'playoff'}[sortKey];
      return out(`Best ${lab} odds after week ${od.week} of ${od.year}: <b>${nm(keys[0])}</b> at ${pc(od.data[keys[0]][sortKey])}.`, table(['Team','Playoffs','Bye','Title','Proj. wins'], keys.map(o=>[nm(o),pc(od.data[o].p),pc(od.data[o].b),pc(od.data[o].t),f1(od.data[o].w)])), 'From the weekly season simulation (thousands of simulated finishes).');
    }
  }
  // bench points and lineup efficiency
  if(/\b(bench|benched|optimal|efficien\w*|best possible lineup|perfect lineup|lineup (mistakes?|decisions?)|left on the bench|set(ting)? (their|the) lineup)\b/.test(t) && !/(bench).*(player|who)/.test(t)){
    const yrs = year ? [year] : undefined; const be = benchPointsLeftByOwner(yrs).filter(r=>ex(r.owner));
    if(be.length){
      const pct = r=>(100*r.actual/r.optimal);
      if(oneEnt){ const r = be.find(x=>x.owner===oneEnt); if(r) return out(`${nm(oneEnt)} started <b>${f1(pct(r))}%</b> of its best possible points${year?' in '+year:''}, leaving <b>${f1(r.leftPerWeek)}</b> points a week on the bench (rank ${be.findIndex(x=>x.owner===oneEnt)+1} of ${be.length} by total points left).`); }
      const best = !/(worst|most|bad|terrible|costly|waste)/.test(t);
      const rows = be.slice().sort((a,b)=>best?a.leftPerWeek-b.leftPerWeek:b.leftPerWeek-a.leftPerWeek);
      return out(`${best?'Most efficient lineups':'Most points left on the bench'}${year?' in '+year:''}: <b>${nm(rows[0].owner)}</b>, ${f1(rows[0].leftPerWeek)} a week.`, table(['Team','Started %','Left per week','Total left','Weeks'], rows.map(r=>[nm(r.owner),f1(pct(r))+'%',f1(r.leftPerWeek),f1(r.left),r.weeks])), 'Compares started points with the best lineup possible from the same roster, position by position.');
    }
  }
  // where points came from: draft, waiver, trade
  if(/(points|production|scoring).*(from|via|by).*(draft|waiver|free agent|trade|pickups?)|(draft|waiver|trade).*(points|production)|who (relies|relied|depends) on (the )?(draft|waiver|trade)|(best|most).*(waiver|pickups?).*(points|production)/.test(t) && _lgY && typeof pointsBySourceData==='function'){
    const y0 = year && PLAYER_SCORES[year] ? year : _lgY; const d = pointsBySourceData(y0);
    if(d){ const rows = Object.keys(d.owners).filter(ex).map(o=>{ const r = d.owners[o]; return {o,...r,tot:r.draft+r.add+r.trade+r.other}; }).filter(r=>r.tot>0);
      const key = /(trade)/.test(t) ? 'trade' : /(draft)/.test(t) ? 'draft' : 'add'; const lab = {trade:'trades',draft:'the draft',add:'waivers and free agents'}[key];
      rows.sort((a,b)=>b[key]-a[key]);
      if(oneEnt){ const r = rows.find(x=>x.o===oneEnt); if(r) return out(`${nm(oneEnt)}'s starters in ${y0}: <b>${Math.round(100*r.draft/r.tot)}%</b> of points from the draft, <b>${Math.round(100*r.add/r.tot)}%</b> from waivers and free agents, <b>${Math.round(100*r.trade/r.tot)}%</b> from trades.`); }
      return out(`Most started points from ${lab} in ${y0}: <b>${nm(rows[0].o)}</b> with ${Math.round(rows[0][key])}.`, table(['Team','Draft','Waiver / FA','Trade'], rows.map(r=>[nm(r.o),Math.round(r.draft),Math.round(r.add),Math.round(r.trade)])), 'Started points only, grouped by how the owner last acquired each player.'); }
  }
  // roster construction: position shares
  if(/(position (share|breakdown|mix|split)|roster (build|construction)|rely|relies|reliant|depend|heavy|(share|percent|percentage) of (their |its )?points)/.test(t) && _lgY && typeof rosterConstructionData==='function'){
    const y0 = year && PLAYER_SCORES[year] ? year : _lgY; const d = rosterConstructionData(y0);
    if(d){ const owners = Object.keys(d.by).filter(ex);
      if(oneEnt && d.by[oneEnt]){ const b = d.by[oneEnt]; const rows = d.poss.map(p=>[p,f1(b.pos[p]||0),f1(100*(b.pos[p]||0)/b.tot)+'%']); return out(`${nm(oneEnt)}'s ${y0} starting points by position:`, table(['Position','Points','Share'], rows)); }
      if(_posKey && d.poss.includes(_posKey)){ const rows = owners.map(o=>({o,sh:(d.by[o].pos[_posKey]||0)/d.by[o].tot,pts:d.by[o].pos[_posKey]||0})).sort((a,b)=>b.sh-a.sh);
        return out(`Biggest ${_posKey} share of starting points in ${y0}: <b>${nm(rows[0].o)}</b> at ${f1(100*rows[0].sh)}%.`, table(['Team','Share','Points'], rows.map(r=>[nm(r.o),f1(100*r.sh)+'%',f1(r.pts)]))); }
    }
  }
  // injuries and byes on the latest roster snapshot
  if(/\b(injur\w*|hurt|questionable|doubtful|out for|on ir|injured reserve|bye week|byes?)\b/.test(t) && _lgY && LGX[_lgY] && LGX[_lgY].rosters){
    const b = LGX[_lgY]; const w = Object.keys(b.rosters).map(Number).sort((x,y)=>y-x)[0]; const snap = b.rosters[w]; const byes = b.byes||{};
    if(!(MATCHUPS[_lgY]||[]).some(x=>x.w===w)){
      const SEV = {OUT:3,INJURY_RESERVE:3,SUSPENSION:3,DOUBTFUL:2,QUESTIONABLE:1};
      const rows = Object.keys(snap).map(id=>{ const o = lgxOwner(_lgY,id); const st = snap[id].filter(p=>!p.bench); const hurt = st.filter(p=>p.inj&&SEV[p.inj]); const onBye = st.filter(p=>byes[p.pro]===w);
        return {o,hurt,onBye,score:hurt.reduce((s,p)=>s+SEV[p.inj],0)+3*onBye.length}; }).filter(r=>r.o&&ex(r.o));
      const line = r=>[...r.hurt.map(p=>`${p.n} (${p.pos}, ${String(p.inj).replace('INJURY_RESERVE','IR').toLowerCase()})`),...r.onBye.map(p=>`${p.n} (${p.pos}, bye)`)].join('; ')||'none';
      if(oneEnt){ const r = rows.find(x=>x.o===oneEnt); if(r) return out(`Starters for ${nm(oneEnt)} in week ${w} with an injury tag or a bye: ${line(r)}.`); }
      rows.sort((a,b)=>b.score-a.score);
      return out(`Most injury and bye trouble in week ${w}: <b>${nm(rows[0].o)}</b>.`, table(['Team','Starters affected'], rows.filter(r=>r.score>0).map(r=>[nm(r.o),line(r)])), 'From the latest ESPN roster snapshot, starters only.');
    }
  }
  // luck
  if(/\b(luck|lucky|unlucky|luckiest|unluckiest|fluke|robbed|got screwed|screwed)\b/.test(t) && !/(loss|lost|win|won)\b.*\b(points|score)/.test(t)){
    const rows = []; years.filter(y=>!year||y===year).forEach(y=>allOwners.forEach(id=>{ if(oneEnt&&id!==oneEnt) return; const r = luckRating(id,y); if(r.actualW==null) return; rows.push({y,id,luck:r.luck,w:r.actualW,xw:r.xW,g:r.xW+r.xL}); }));
    if(rows.length){
      const good = /\b(luckiest|most lucky|best luck|lucky)\b/.test(t) && !/(unlucky|unluckiest|worst|screwed|robbed|fluke)/.test(t);
      rows.sort((a,b)=>good?b.luck-a.luck:a.luck-b.luck);
      const r = rows[0];
      if(oneEnt && !year && !/(season|ever|single)/.test(t)){ const c = combinedLuck(oneEnt); return out(`${nm(oneEnt)} has won <b>${c.w}</b> games against an expected <b>${f1(c.xW)}</b>, a luck score of <b>${c.luck>0?'+':''}${f1(c.luck)}</b> wins.`, table(['Season','Wins','Expected','Luck'], rows.slice().sort((a,b)=>a.y-b.y).map(x=>[x.y,x.w,f1(x.xw),(x.luck>0?'+':'')+f1(x.luck)])), 'Expected wins are what each score earned on that season\'s bell curve, the same measure as the Luck tile. Negative luck means bad luck. '+methotNote); }
      return out(`${good?'Luckiest':'Unluckiest'} ${year?year+' ':''}season${oneEnt?' for '+nm(oneEnt):''}: <b>${nm(r.id)}</b> in ${r.y}, with ${r.w} wins against an expected ${f1(r.xw)} (${r.luck>0?'+':''}${f1(r.luck)}).`, table(['Season','Team','Wins','Expected','Luck'], rows.slice(0,listN).map(x=>[x.y,nm(x.id),x.w,f1(x.xw),(x.luck>0?'+':'')+f1(x.luck)])), 'Luck is actual wins minus expected wins, where each score earns part of a win on that season\'s bell curve. Negative means bad luck. '+methotNote);
    }
  }
  // tough-luck losses and cheap wins
  if(/(most points|highest score|scored the most|best score|biggest score).*(loss|lost|lose|and lost|in a loss)|\b(worst|unluckiest|toughest) loss|lost despite|lost even though/.test(t)){
    let rows = []; allOwners.forEach(id=>askOwnerGames(id).forEach(g=>{ if(oneEnt&&id!==oneEnt) return; if(year&&g.year!==year) return; if(!g.win&&!g.tie&&ex(g.opp)) rows.push(g); }));
    rows.sort((a,b)=>b.pf-a.pf); const g = rows[0]; if(!g) return out('No losses found.');
    return out(`Most points in a loss${year?' in '+year:''}${oneEnt?' by '+nm(oneEnt):''}: <b>${f2(g.pf)}</b> by ${nm(g.me)} (${when(g)}), beaten ${f2(g.pa)}-${f2(g.pf)} by ${nm(g.opp)}.`, table(['Team','Scored','Lost to','Game'], rows.slice(0,listN).map(x=>[nm(x.me),f2(x.pf),`${nm(x.opp)} ${f2(x.pa)}`,when(x)])), methotNote);
  }
  if(/(fewest|lowest|least|worst|smallest).*(in a win|and won|winning|to win|in a victory)|(cheapest|ugliest|luckiest|flukiest) win|won (with|despite) (only|just)/.test(t)){
    let rows = []; allOwners.forEach(id=>askOwnerGames(id).forEach(g=>{ if(oneEnt&&id!==oneEnt) return; if(year&&g.year!==year) return; if(g.win&&g.wk<18&&ex(g.opp)) rows.push(g); }));
    rows.sort((a,b)=>a.pf-b.pf); const g = rows[0]; if(!g) return out('No wins found.');
    return out(`Fewest points in a win${year?' in '+year:''}${oneEnt?' by '+nm(oneEnt):''}: <b>${f2(g.pf)}</b> by ${nm(g.me)} (${when(g)}), beating ${nm(g.opp)} ${f2(g.pf)}-${f2(g.pa)}.`, table(['Team','Scored','Beat','Game'], rows.slice(0,listN).map(x=>[nm(x.me),f2(x.pf),`${nm(x.opp)} ${f2(x.pa)}`,when(x)])), methotNote);
  }
  // top-N score lists, with any mix of team, year, week and playoff filters
  if(/(highest|best|top|biggest|lowest|worst|fewest|smallest).*(scores?|scoring games?|games?|weeks?|performances?)/.test(t) && !/(season|career|total|average|avg|blowout|margin|streak|combined|win\b|wins\b|loss|lost|luck|record|finish|draft|trade|streak)/.test(t) && (nM || /\bscores\b|\bweeks\b|\bperformances\b|playoff/.test(t) || oneEnt)){
    const low = /(lowest|worst|fewest|smallest)/.test(t), po = /playoff/.test(t) ? true : /regular/.test(t) ? false : null;
    let rows = []; allOwners.forEach(id=>askOwnerGames(id).forEach(g=>{ if(oneEnt&&id!==oneEnt) return; if(year&&g.year!==year) return; if(weekN&&g.wk!==weekN) return; if(po!==null&&g.po!==po) return; if(low&&g.wk>=18) return; rows.push(g); }));
    if(rows.length){ rows.sort((a,b)=>low?a.pf-b.pf:b.pf-a.pf); const top = rows.slice(0,listN), g = top[0];
      return out(`${low?'Lowest':'Highest'} ${listN>1?listN+' scores':'score'}${oneEnt?' for '+nm(oneEnt):''}${year?' in '+year:''}${weekN?' in week '+weekN:''}${po===true?' in the playoffs':''}. The ${low?'lowest':'best'} is <b>${f2(g.pf)}</b> by ${nm(g.me)} (${when(g)}).`, table(['#','Team','Score','Game'], top.map((x,i)=>[i+1,nm(x.me),f2(x.pf),`${when(x)} vs ${nm(x.opp)}`])), low?methotNote:''); }
  }
  // combined-score games
  if(/(combined|both teams|shootout|snoozefest|highest scoring game|lowest scoring game|most points in a game|fewest points in a game)/.test(t)){
    const low = /(lowest|fewest|snoozefest)/.test(t);
    const rows = askGames().filter(g=>ex(g.oA)&&ex(g.oB)&&g.wk<18&&(!year||g.year===year)&&(!oneEnt||g.oA===oneEnt||g.oB===oneEnt)).map(g=>({...g,tot:g.sA+g.sB})).sort((a,b)=>low?a.tot-b.tot:b.tot-a.tot).slice(0,listN);
    const g = rows[0]; if(g) return out(`${low?'Lowest':'Highest'} combined score${year?' in '+year:''}: <b>${f2(g.tot)}</b> between ${nm(g.oA)} and ${nm(g.oB)} (${when(g)}).`, table(['Game','Score','Total'], rows.map(x=>[when(x),`${nm(x.oA)} ${f2(x.sA)}, ${nm(x.oB)} ${f2(x.sB)}`,f2(x.tot)])), methotNote);
  }
  // season points leaders
  if(year && /(most|fewest|least|highest|lowest|top).*(points|scoring|scored)/.test(t) && /(season|in 20|who)/.test(t) && !/(game|week|score of)/.test(t)){
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id).filter(x=>x.year===year&&!x.po); return {id,pf:g.reduce((s,x)=>s+x.pf,0),pa:g.reduce((s,x)=>s+x.pa,0),n:g.length}; }).filter(r=>r.n);
    if(rows.length){ const low = /(fewest|least|lowest)/.test(t); rows.sort((a,b)=>low?a.pf-b.pf:b.pf-a.pf);
      return out(`${low?'Fewest':'Most'} points in ${year}: <b>${nm(rows[0].id)}</b> with ${f1(rows[0].pf)} in ${rows[0].n} games.`, table(['Team','PF','PA','Per game'], rows.map(r=>[nm(r.id),f1(r.pf),f1(r.pa),f1(r.pf/r.n)])), 'Regular season only. '+methotNote); }
  }
  // all-play record
  if(/(all.?play|everyone played everyone|play everyone|true record|true talent|truly the best)/.test(t)){
    const ys = year ? [year] : years; const tot = {};
    ys.forEach(y=>{ const r = allPlayYear(y); Object.keys(r).forEach(o=>{ const x = tot[o] = tot[o]||{w:0,l:0,t:0}; x.w+=r[o].w; x.l+=r[o].l; x.t+=r[o].t; }); });
    const rows = Object.keys(tot).filter(ex).map(o=>({o,...tot[o],p:tot[o].w/Math.max(1,tot[o].w+tot[o].l+tot[o].t)})).sort((a,b)=>b.p-a.p);
    if(rows.length){ if(oneEnt){ const r = rows.find(x=>x.o===oneEnt); if(r) return out(`${nm(oneEnt)}'s all-play record${year?' in '+year:''} is <b>${r.w}-${r.l}${r.t?'-'+r.t:''}</b> (${pctFmt(r.p)}), as if it had played every team every week.`); }
      return out(`Best all-play record${year?' in '+year:' all-time'}: <b>${nm(rows[0].o)}</b> at ${rows[0].w}-${rows[0].l} (${pctFmt(rows[0].p)}). Each week, every team is counted against every other team's score.`, table(['Team','All-play','Win %'], rows.map(r=>[nm(r.o),`${r.w}-${r.l}${r.t?'-'+r.t:''}`,pctFmt(r.p)])), 'Regular season only. '+methotNote); }
  }
  // point differential
  if(/(point differential|point diff|scoring margin|differential)/.test(t)){
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id).filter(x=>!x.po&&(!year||x.year===year)); const d = g.reduce((s,x)=>s+x.pf-x.pa,0); return {id,d,n:g.length}; }).filter(r=>r.n).sort((a,b)=>b.d-a.d);
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)} has a point differential of <b>${r.d>0?'+':''}${f1(r.d)}</b>${year?' in '+year:''} over ${r.n} games (${r.d>0?'+':''}${f1(r.d/r.n)} per game).`); }
    return out(`Best point differential${year?' in '+year:''}: <b>${nm(rows[0].id)}</b> at +${f1(rows[0].d)}.`, table(['Team','Differential','Per game'], rows.map(r=>[nm(r.id),(r.d>0?'+':'')+f1(r.d),(r.d>0?'+':'')+f1(r.d/r.n)])), 'Regular season only. '+methotNote);
  }
  // consistency
  if(/(consisten|volatil|boom|bust|erratic|steady|reliable|swingy|variance|std|standard deviation)/.test(t)){
    const rows = allOwners.map(id=>{ const s = askOwnerGames(id).filter(x=>!x.po&&x.wk<18&&(!year||x.year===year)).map(x=>x.pf); if(s.length<4) return null; const m = s.reduce((a,b)=>a+b,0)/s.length, sd = Math.sqrt(s.reduce((a,b)=>a+(b-m)*(b-m),0)/s.length); return {id,m,sd,n:s.length}; }).filter(Boolean).sort((a,b)=>a.sd-b.sd);
    if(rows.length){ const wild = /(volatil|boom|bust|erratic|swingy|variance)/.test(t); const list = wild?rows.slice().reverse():rows;
      return out(`${wild?'Most volatile':'Most consistent'} scorer${year?' in '+year:''}: <b>${nm(list[0].id)}</b>, with a typical swing of ${f1(list[0].sd)} points around a ${f1(list[0].m)} average.`, table(['Team','Average','Swing (std dev)','Games'], list.map(r=>[nm(r.id),f1(r.m),f1(r.sd),r.n])), 'Lower swing means steadier scoring. '+methotNote); }
  }
  // close games
  if(/(close game|close loss|close win|one score|by (less than|under|fewer than|within) \d+|decided by|nail.?biter|clutch)/.test(t)){
    const lim = (()=>{ const m = t.match(/(?:less than|under|fewer than|within|by)\s*(\d+)/); return m ? +m[1] : 10; })();
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id).filter(x=>!x.tie&&Math.abs(x.pf-x.pa)<lim&&(!year||x.year===year)); return {id,w:g.filter(x=>x.win).length,l:g.filter(x=>!x.win).length}; }).filter(r=>r.w+r.l).sort((a,b)=>(b.w/(b.w+b.l))-(a.w/(a.w+a.l))||(b.w-a.w));
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); return out(r?`${nm(oneEnt)} is <b>${r.w}-${r.l}</b> in games decided by fewer than ${lim} points${year?' in '+year:''}.`:`${nm(oneEnt)} has no games decided by fewer than ${lim} points.`); }
    return out(`Best record in games decided by fewer than ${lim} points: <b>${nm(rows[0].id)}</b> at ${rows[0].w}-${rows[0].l}.`, table(['Team','Record','Games'], rows.map(r=>[nm(r.id),`${r.w}-${r.l}`,r.w+r.l])), 'Regular season and playoffs. '+methotNote);
  }
  // upsets
  if(/(upset|bad team beat|worst team beat|david)/.test(t)){
    const rk = {}; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).forEach(s=>{ rk[y+'|'+s.owner] = s.rank; }));
    const rows = askGames().filter(g=>ex(g.oA)&&ex(g.oB)&&rk[g.year+'|'+g.oA]&&rk[g.year+'|'+g.oB]&&g.sA!==g.sB).map(g=>{ const w = g.sA>g.sB?g.oA:g.oB, l = g.sA>g.sB?g.oB:g.oA, ws = Math.max(g.sA,g.sB), ls = Math.min(g.sA,g.sB); return {g,w,l,ws,ls,gap:rk[g.year+'|'+w]-rk[g.year+'|'+l]}; }).filter(x=>x.gap>0).sort((a,b)=>b.gap-a.gap||(b.ws-b.ls)-(a.ws-a.ls)).slice(0,listN);
    if(rows.length){ const x = rows[0]; return out(`Biggest upset by final standing: <b>${nm(x.w)}</b> (finished #${rk[x.g.year+'|'+x.w]}) beat <b>${nm(x.l)}</b> (finished #${rk[x.g.year+'|'+x.l]}) in ${when(x.g)}, ${f2(x.ws)}-${f2(x.ls)}.`, table(['Game','Winner','Loser','Gap'], rows.map(r=>[when(r.g),`${nm(r.w)} (#${rk[r.g.year+'|'+r.w]}) ${f2(r.ws)}`,`${nm(r.l)} (#${rk[r.g.year+'|'+r.l]}) ${f2(r.ls)}`,r.gap])), 'Upset size is the gap between the two teams\' final standings that season, completed seasons only.'); }
  }
  // playoff field, seeds, runner-up
  if(year && /(runner.?up|lost in the final|lost the final|finalist|second place|silver)/.test(t)){
    const wk = (MATCHUPS[year]||[]).filter(w=>w.playoff); let fin = null; wk.forEach(w=>w.g.forEach(g=>{ if(g[4]) fin = g; }));
    if(fin){ const a = ownerForTeam(year,fin[0]), b = ownerForTeam(year,fin[2]), w = fin[1]>fin[3]?a:b, l = w===a?b:a; return out(`<b>${nm(l)}</b> was the ${year} runner-up, losing the final ${f2(Math.max(fin[1],fin[3]))}-${f2(Math.min(fin[1],fin[3]))} to ${nm(w)}.`); }
  }
  if(year && PLAYOFF_QUALIFIERS[year] && /(who made|made the playoffs|playoff (field|teams|bracket)|qualif|seed)/.test(t)){
    const seed = playoffSeeds(year); const list = PLAYOFF_QUALIFIERS[year].slice().sort((a,b)=>seed[a]-seed[b]);
    { const sm = t.match(/(?:#|number |no\.? ?)?(\d)\s*(?:st|nd|rd|th)?\s*seed|(top|first|one|1st) seed|number one seed/); if(sm){ const n = sm[1]?+sm[1]:1; const o = list[n-1]; if(o) return out(`<b>${nm(o)}</b> was the #${n} seed in ${year}.`); } }
    if(oneEnt) return out(PLAYOFF_QUALIFIERS[year].includes(oneEnt)?`${nm(oneEnt)} made the ${year} playoffs as the #${seed[oneEnt]} seed.`:`${nm(oneEnt)} missed the ${year} playoffs.`);
    return out(`${year} playoff field, seeded by wins and then points for:`, table(['Seed','Team'], list.map(o=>[seed[o],nm(o)])), 'Seeds here come from regular-season record and points for. Division placement is not in the data.');
  }
  // current streak
  if(/(current|active|right now|currently|now on|on a).*(streak|run)|streak.*(right now|currently)|(winning|losing) streak right now/.test(t)){
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id); if(!g.length) return null; let n=0, kind=null; for(let i=g.length-1;i>=0;i--){ const k = g[i].win?'W':g[i].tie?'T':'L'; if(kind===null) kind=k; if(k!==kind) break; n++; } return {id,n,kind}; }).filter(Boolean);
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)} is on a <b>${r.n}-game ${r.kind==='W'?'winning':r.kind==='L'?'losing':'tying'} streak</b>.`); }
    const w = rows.filter(r=>r.kind==='W').sort((a,b)=>b.n-a.n), l = rows.filter(r=>r.kind==='L').sort((a,b)=>b.n-a.n);
    return out(`Longest active winning streak: <b>${w.length?nm(w[0].id)+' ('+w[0].n+')':'none'}</b>. Longest active losing streak: <b>${l.length?nm(l[0].id)+' ('+l[0].n+')':'none'}</b>.`, table(['Team','Streak'], rows.sort((a,b)=>(b.kind==='W'?b.n:-b.n)-(a.kind==='W'?a.n:-a.n)).map(r=>[nm(r.id),r.kind+r.n])));
  }
  // schedule and scores
  if(oneEnt && /(play next|next game|next opponent|who do|who does|upcoming|this week|schedule)/.test(t) && !year){
    const L = latestY, full = (FULL_SCHEDULE[L]||[]), played = new Set((MATCHUPS[L]||[]).map(w=>w.w));
    const rest = full.filter(w=>!played.has(w.w)).sort((a,b)=>a.w-b.w), mine = [];
    rest.forEach(w=>w.g.forEach(([a,b])=>{ const oa = ownerForTeam(L,a), ob = ownerForTeam(L,b); if(oa===oneEnt) mine.push([w.w,ob]); else if(ob===oneEnt) mine.push([w.w,oa]); }));
    if(!mine.length) return out(`${nm(oneEnt)} has no regular-season games left in ${L}.`);
    return out(`${nm(oneEnt)} plays <b>${nm(mine[0][1])}</b> next, in week ${mine[0][0]}.`, mine.length>1?table(['Week','Opponent'], mine.map(m=>[m[0],nm(m[1])])):'');
  }
  if(/(last week|latest week|this week.?s (scores|results)|recent (scores|results)|latest scores|scores from)/.test(t)){
    const rs = homeRecentScores(); if(rs) return out(`${rs.playoff||('Week '+rs.week)}, ${rs.year}:`, table(['Away','Score','Home','Score'], rs.games.map(g=>[nm(g.oA),f2(g.sA),nm(g.oB),f2(g.sB)])));
  }
  if(/(how many (games|weeks)|weeks (left|remaining)|what week|how far into)/.test(t)){
    const L = latestY, played = new Set((MATCHUPS[L]||[]).filter(w=>!w.playoff).map(w=>w.w)), total = (FULL_SCHEDULE[L]||[]).filter(w=>!w.playoff).length;
    if(/(left|remaining|what week|how far)/.test(t)) return out(`${L} is through week <b>${Math.max(0,...played)}</b> of ${total}, with <b>${Math.max(0,total-played.size)}</b> regular-season week${total-played.size===1?'':'s'} left.`);
    return out(`The data holds <b>${askGames().length.toLocaleString()}</b> games across ${span} (${askGames().filter(g=>!g.po).length.toLocaleString()} regular season, ${askGames().filter(g=>g.po).length} playoff).`);
  }
  // league scoring trends
  if(/(league average|average score|scoring by year|scoring trend|has scoring|points per team|scoring environment|over the years)/.test(t) && !oneEnt){
    const rows = years.map(y=>{ const g = askGames().filter(x=>x.year===y&&!x.po&&x.wk<18); const n = g.length*2; const tot = g.reduce((s,x)=>s+x.sA+x.sB,0); return n?[y,f1(tot/n),g.length]:null; }).filter(Boolean);
    return out(`Average team score per game, regular season:`, table(['Year','Average','Games'], rows));
  }
  // who has never beaten whom
  if(oneEnt && /(never beaten|never beat|winless against|never lost to|never won against|hasn.t beaten|haven.t beaten)/.test(t)){
    const by = {}; askOwnerGames(oneEnt).forEach(g=>{ if(!ex(g.opp)) return; const r = by[g.opp] = by[g.opp]||{w:0,l:0}; if(g.win) r.w++; else if(!g.tie) r.l++; });
    const never = /(never lost to)/.test(t); const hit = Object.keys(by).filter(o=>never?by[o].l===0:by[o].w===0).sort((a,b)=>(never?by[b].w-by[a].w:by[b].l-by[a].l));
    return out(hit.length?`${nm(oneEnt)} has ${never?'never lost to':'never beaten'}: ${hit.map(o=>`<b>${nm(o)}</b> (${by[o].w}-${by[o].l})`).join(', ')}.`:`${nm(oneEnt)} has ${never?'lost to':'beaten'} every team it has played at least once.`);
  }
  // grades
  if(/\b(grade|grades|graded|gpa)\b/.test(t)){
    try{ const rows = allOwners.map(id=>{ const g = teamGrade(id), d = franchiseDraftGradeFor(id); return {id,g,gl:letterGrade(g),dl:d.letter,ds:d.score}; }).sort((a,b)=>b.g-a.g);
      if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)} grades out at <b>${r.gl}</b> as a team (${Math.round(r.g)}) and <b>${r.dl}</b> in the draft (${Math.round(r.ds)}).`); }
      return out(`Highest team grade: <b>${nm(rows[0].id)}</b> (${rows[0].gl}, ${Math.round(rows[0].g)}).`, table(['Team','Team grade','Draft grade'], rows.map(r=>[nm(r.id),`${r.gl} (${Math.round(r.g)})`,`${r.dl} (${Math.round(r.ds)})`]))); }catch(e){}
  }
  // draft positions
  if(/(draft|drafted|drafts|pick|picks)/.test(t) && /(position|\bqbs?\b|\brbs?\b|\bwrs?\b|\btes?\b|quarterback|running back|wide receiver|tight end|kicker|defense|d\/st)/.test(t)){
    const pos = /(\bqbs?\b|quarterback)/.test(t)?'QB':/(\brbs?\b|running back)/.test(t)?'RB':/(\bwrs?\b|wide receiver)/.test(t)?'WR':/(\btes?\b|tight end)/.test(t)?'TE':/(kicker)/.test(t)?'K':/(defense|d\/st)/.test(t)?'D/ST':null;
    const r1 = /(first.round|round (1|one)|1st round)/.test(t);
    const cnt = {}, tot = {}; Object.keys(DRAFTS).forEach(y=>{ if(year&&+y!==year) return; (DRAFTS[y].picks||[]).forEach(p=>{ if(r1&&p.round!==1) return; if(oneEnt&&p.teamOwner!==oneEnt) return; tot[p.position]=(tot[p.position]||0)+1; if(pos&&p.position===pos) cnt[p.teamOwner]=(cnt[p.teamOwner]||0)+1; }); });
    if(pos && !oneEnt){ const rows = Object.keys(cnt).filter(ex).sort((a,b)=>cnt[b]-cnt[a]); if(rows.length) return out(`Most ${pos}s drafted${r1?' in round 1':''}${year?' in '+year:''}: <b>${nm(rows[0])}</b> with ${cnt[rows[0]]}.`, table(['Team',pos+'s'], rows.map(o=>[nm(o),cnt[o]]))); }
    const rows = Object.keys(tot).sort((a,b)=>tot[b]-tot[a]); if(rows.length) return out(`${oneEnt?nm(oneEnt)+"'s":'League'} draft picks${r1?' in round 1':''}${year?' in '+year:''} by position:`, table(['Position','Picks'], rows.map(p=>[p||'?',tot[p]])));
  }
  // owner lookups
  if(/(who owns|who runs|who is the owner|owner of|who manages)/.test(t) && oneEnt) return out(`<b>${ownerName(oneEnt)}</b> runs ${nm(oneEnt)}.`);
  // most wins / losses in a season
  if(/(most|fewest) (wins|losses) in a season|most losses|fewest wins|most wins in a season/.test(t) && !year){
    const rows = []; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).filter(s=>ex(s.owner)).forEach(s=>rows.push({y,...s})));
    const losses = /loss/.test(t) || /fewest wins/.test(t), fewest = /fewest/.test(t);
    rows.sort((a,b)=> losses ? ((fewest&&/wins/.test(t))?a.w-b.w:b.l-a.l) : b.w-a.w);
    const r = rows[0]; return out(`${losses?'Most losses':'Most wins'} in a season: <b>${nm(r.owner)}</b> in ${r.y} at ${r.w}-${r.l}.`, table(['Season','Team','Record'], rows.slice(0,listN).map(s=>[s.y,nm(s.owner),`${s.w}-${s.l}`])));
  }
  // waivers and free agents
  if(/(waiver|faab|free agent|pickup|picked up|claimed|claim)/.test(t)){
    if(!WAIVER_MOVES.length) return out('No waiver data is loaded yet. Run the ESPN drafts, trades and waivers workflow on GitHub, then ask again.');
    const mv = WAIVER_MOVES.filter(m=>ex(m.owner)&&(!year||m.year===year));
    if(/(biggest|highest|most expensive|largest).*(bid|claim|faab)|most faab/.test(t)){ const r = mv.filter(m=>m.bid!=null).sort((a,b)=>b.bid-a.bid).slice(0,listN); if(r.length) return out(`Biggest FAAB bid${year?' in '+year:''}: <b>$${r[0].bid}</b> by ${nm(r[0].owner)} for ${r[0].add.join(', ')} (${r[0].year} week ${r[0].week}).`, table(['Team','Player','Bid','When'], r.map(m=>[nm(m.owner),m.add.join(', '),'$'+m.bid,m.year+' wk '+m.week]))); }
    const cnt = {}; mv.forEach(m=>{ if(oneEnt&&m.owner!==oneEnt) return; cnt[m.owner]=(cnt[m.owner]||0)+1; });
    const rows = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
    if(oneEnt) return out(`${nm(oneEnt)} has made <b>${cnt[oneEnt]||0}</b> waiver or free-agent move${(cnt[oneEnt]||0)===1?'':'s'}${year?' in '+year:''}.`);
    return out(`<b>${nm(rows[0])}</b> has made the most waiver and free-agent moves${year?' in '+year:''}: ${cnt[rows[0]]}.`, table(['Team','Moves'], rows.map(o=>[nm(o),cnt[o]])));
  }
  // what can you do
  if(/(what can (you|i)|help|what do you know|what (kind|type) of|capabilit)/.test(t) && !oneEnt){
    return out('Here is what I can answer from the league data:', `<ul class="ask-caps"><li>Records, titles, finishes, droughts and team names for any team</li><li>Where things are: a player's roster, a team's hometown and standing, or which page holds a feature</li><li>Players: how many points a named player scored and for whom, top scorers by position, best single games</li><li>ESPN projections, playoff, bye and title odds, injuries and byes, bench points and lineup efficiency</li><li>Where a team's points came from (draft, waivers, trades) and its position mix</li><li>Head-to-head series and side-by-side comparisons ("Team Tully vs Team Moore", "compare Keim and Campbell")</li><li>Streaks, blowouts, close games, high and low scores, by league, team, year or week</li><li>Drafts: who held a pick, what a team took, who drafted a player, and where a player went in trades</li><li>Best and worst seasons, average finish, last-place finishes, playoff appearances</li><li>Luck ("unluckiest season"), all-play records, point differential, consistency, close games and upsets</li><li>Top-N lists of scores with team, year, week and playoff filters ("10 lowest scores in 2024"), and combined-score games</li><li>Playoff fields and seeds, runner-ups, current streaks, schedules, last week's scores and league scoring by year</li><li>Team and draft grades, draft picks by position, trades, hometowns and who lives where</li></ul>`);
  }
  // player lookups: drafts and trades
  if(!/(trade)/.test(t) || true){
    const nq = ' '+_askNorm(raw)+' ';
    const hits = []; const seen = new Set();
    Object.keys(DRAFTS).forEach(y=>(DRAFTS[y].picks||[]).forEach(pk=>{
      const pn = _askNorm(pk.player||''); if(pn.length<6 || seen.has(y+pn)) return;
      if(nq.includes(' '+pn+' ')){ seen.add(y+pn); hits.push({y:+y, pk, pn}); }
    }));
    if(hits.length){
      const pn = hits[0].pn, name = hits[0].pk.player;
      const dr = hits.filter(h=>h.pn===pn).sort((a,b)=>a.y-b.y);
      const trs = tradesAll.filter(x=>[...(x.sentA||[]),...(x.sentB||[])].some(n=>_askNorm(n).includes(pn)));
      const lines = dr.map(h=>`<b>${nm(h.pk.teamOwner)}</b> drafted ${name} in ${h.y}: round ${h.pk.round}, pick ${h.pk.pick}${h.pk.position?' ('+h.pk.position+')':''}.`).join(' ');
      const trTxt = trs.length ? trs.map(x=>{ const fromA = (x.sentA||[]).some(n=>_askNorm(n).includes(pn)); const from = fromA?x.teamA:x.teamB, to = fromA?x.teamB:x.teamA; return `${x.date||x.year}: ${nm(from)} sent him to ${nm(to)}`; }).join('; ')+'.' : 'He does not appear in any trade on record.';
      return out(lines, `<p class="ask-lead"><b>Trades:</b> ${trTxt}</p>`);
    }
  }
  // players seen only in trades
  { const nq = ' '+_askNorm(raw)+' ', names = new Set(); tradesAll.forEach(x=>[...(x.sentA||[]),...(x.sentB||[])].forEach(n=>{ const k=_askNorm(n); if(k.length>=7) names.add(k); }));
    const hit = [...names].filter(k=>nq.includes(' '+k+' ')); if(hit.length){ const k = hit[0];
      const trs = tradesAll.filter(x=>[...(x.sentA||[]),...(x.sentB||[])].some(n=>_askNorm(n)===k));
      return out(`<b>${trs.length}</b> trade${trs.length===1?'':'s'} on record involve that player:`, table(['Date','From','To'], trs.map(x=>{ const fromA = (x.sentA||[]).some(n=>_askNorm(n)===k); return [x.date||x.year, nm(fromA?x.teamA:x.teamB), nm(fromA?x.teamB:x.teamA)]; }))); } }
  // draft questions
  if(/(draft|drafted|pick|picked|\bfirst overall\b|\b1\.01\b)/.test(t)){
    const ys = Object.keys(DRAFTS).map(Number).sort((a,b)=>a-b);
    const y = year && DRAFTS[year] ? year : (year ? null : ys[ys.length-1]);
    if(year && !DRAFTS[year]) return out(`No draft is on file for ${year}. Drafts on file: ${ys.join(', ')}.`);
    const D = DRAFTS[y];
    const pickM = t.match(/(?:#|pick\s*|\bno\.?\s*)(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+pick/);
    const rdM = t.match(/\bround\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+round/);
    if(/(first overall|top pick|number one pick|#1 pick|no\.? 1 pick|first pick|1st pick|first round pick one|who had the first)/.test(t) && !oneEnt){
      const pk = (D.picks||[]).find(p=>p.round===1&&p.pick===1);
      if(pk) return out(`<b>${nm(pk.teamOwner)}</b> held the first pick in ${y} and took <b>${pk.player}</b> (${pk.position}).`);
    }
    if(oneEnt){
      const mine = (D.picks||[]).filter(p=>p.teamOwner===oneEnt).sort((a,b)=>a.round-b.round);
      if(!mine.length) return out(`No ${y} draft picks found for ${nm(oneEnt)}.`);
      const slot = (D.order||[]).indexOf(oneEnt)+1;
      const show = rdM ? mine.filter(p=>p.round===+(rdM[1]||rdM[2])) : mine.slice(0,rdM?99:6);
      return out(`${nm(oneEnt)} drafted ${slot?`from slot <b>${slot}</b> `:''}in ${y}. ${rdM?'':'First six picks:'}`, table(['Round','Pick','Player','Pos'], show.map(p=>[p.round,p.pick,p.player,p.position||''])));
    }
    if(pickM && D){
      const n = +(pickM[1]||pickM[2]); const rd = rdM ? +(rdM[1]||rdM[2]) : 1;
      const pk = (D.picks||[]).find(p=>p.round===rd&&p.pick===n);
      if(pk) return out(`${y}, round ${rd}, pick ${n}: <b>${nm(pk.teamOwner)}</b> took <b>${pk.player}</b> (${pk.position}).`);
    }
    if(rdM && D){
      const rd = +(rdM[1]||rdM[2]); const rows = (D.picks||[]).filter(p=>p.round===rd).sort((a,b)=>a.pick-b.pick);
      if(rows.length) return out(`${y} round ${rd}:`, table(['Pick','Team','Player','Pos'], rows.map(p=>[p.pick,nm(p.teamOwner),p.player,p.position||''])));
    }
    if(/(best|worst).*(slot|spot|position)|slot/.test(t) && D){
      const cnt = (D.order||[]).map((o,i)=>[i+1,nm(o)]);
      return out(`${y} first-round order:`, table(['Slot','Team'], cnt));
    }
  }
  // best / worst season ever
  if(/(best|worst|highest scoring|lowest scoring|top|greatest).*\bseasons?\b|\bseasons?\b.*(best|worst)/.test(t) && !year){
    let rows = []; Object.keys(SEASONS).forEach(y=>(SEASONS[y]||[]).filter(s=>ex(s.owner)&&(!oneEnt||s.owner===oneEnt)).forEach(s=>rows.push({y,...s})));
    const worst = /(worst|lowest)/.test(t), byPf = /(scoring|points)/.test(t);
    rows.sort((a,b)=> byPf ? (worst?a.pf-b.pf:b.pf-a.pf) : (worst?(a.w-b.w)||(a.pf-b.pf):(b.w-a.w)||(b.pf-a.pf)));
    const r = rows[0]; if(!r) return out('No seasons found.');
    return out(`${worst?'Worst':'Best'} ${byPf?'scoring ':''}season${oneEnt?' for '+nm(oneEnt):''}: <b>${nm(r.owner)}</b> in ${r.y}, ${r.w}-${r.l} with ${f1(r.pf)} points, finishing #${r.rank}.`, table(['Season','Team','Record','PF','Finish'], rows.slice(0,6).map(s=>[s.y,nm(s.owner),`${s.w}-${s.l}`,f1(s.pf),'#'+s.rank])));
  }
  // a team's record in a given year
  if(oneEnt && year && /(record|how did|how.s|do in|go in|season)/.test(t) && !/(finish|place|rank)/.test(t) && SEASONS[year]){
    const s = SEASONS[year].find(x=>x.owner===oneEnt);
    if(s){ const gs = askOwnerGames(oneEnt).filter(g=>g.year===year); const po = gs.filter(g=>g.po);
      return out(`${nm(oneEnt)} went <b>${s.w}-${s.l}</b> in ${year}, scoring ${f1(s.pf)} and finishing #${s.rank}.${po.length?` Playoffs: ${po.filter(g=>g.win).length}-${po.filter(g=>!g.win).length}.`:''}`); }
  }
  // high / low score by year or week
  if(/(highest|best|top|lowest|worst|fewest).*(score|scoring|points|game)/.test(t) && (year||weekN) && !/(season|career|total|average)/.test(t)){
    const low = /(lowest|worst|fewest)/.test(t);
    let rows = []; allOwners.forEach(id=>askOwnerGames(id).forEach(g=>{ if(oneEnt&&id!==oneEnt) return; if(year&&g.year!==year) return; if(weekN&&g.wk!==weekN) return; if(low&&g.wk>=18) return; rows.push(g); }));
    rows.sort((a,b)=>low?a.pf-b.pf:b.pf-a.pf); rows = rows.slice(0,5);
    if(!rows.length) return out('No games match that.');
    const g = rows[0];
    return out(`${low?'Lowest':'Highest'} score${year?' in '+year:''}${weekN?' in week '+weekN:''}: <b>${f2(g.pf)}</b> by ${nm(g.me)} (${when(g)}, against ${nm(g.opp)}).`, table(['Team','Score','Game'], rows.map(x=>[nm(x.me),f2(x.pf),`${when(x)} vs ${nm(x.opp)}`])), low?methotNote:'');
  }
  // playoff appearances and record
  if(/playoff/.test(t) && /(appearance|made|make|qualif|how many|most|times)/.test(t)){
    const cnt = {}; Object.values(PLAYOFF_QUALIFIERS).forEach(l=>l.forEach(o=>{ cnt[o]=(cnt[o]||0)+1; }));
    const n = Object.keys(PLAYOFF_QUALIFIERS).length;
    if(oneEnt){ const yrs = Object.keys(PLAYOFF_QUALIFIERS).filter(y=>PLAYOFF_QUALIFIERS[y].includes(oneEnt)); return out(`${nm(oneEnt)} has made the playoffs <b>${yrs.length}</b> time${yrs.length===1?'':'s'} in ${n} seasons${yrs.length?` (${yrs.join(', ')})`:''}.`); }
    const order = allOwners.slice().sort((a,b)=>(cnt[b]||0)-(cnt[a]||0));
    return out(`<b>${nm(order[0])}</b> has the most playoff appearances with ${cnt[order[0]]||0} in ${n} seasons.`, table(['Team','Appearances'], order.map(o=>[nm(o),cnt[o]||0])));
  }
  if(/playoff/.test(t) && /(record|wins|win)/.test(t)){
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id).filter(x=>x.po); return {id,w:g.filter(x=>x.win).length,l:g.filter(x=>!x.win).length}; }).filter(r=>r.w+r.l>0).sort((a,b)=>b.w-a.w||a.l-b.l);
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); return out(r?`${nm(oneEnt)} is <b>${r.w}-${r.l}</b> in playoff games.`:`${nm(oneEnt)} has no playoff games on record.`); }
    return out(`<b>${nm(rows[0].id)}</b> has the most playoff wins with ${rows[0].w}. Playoff records:`, table(['Team','Record'], rows.map(r=>[nm(r.id),`${r.w}-${r.l}`])), 'Includes every posted playoff-week game, consolation games too.');
  }
  // last-place finishes / average finish
  if(/(last place|finished last|finish last|bottom|worst finish|last-place)/.test(t) && !year){
    const cnt = {}; Object.keys(SEASONS).forEach(y=>{ const S = (SEASONS[y]||[]).filter(s=>ex(s.owner)); if(!S.length) return; const mx = Math.max(...S.map(s=>s.rank)); S.filter(s=>s.rank===mx).forEach(s=>{ (cnt[s.owner] = cnt[s.owner]||[]).push(y); }); });
    const order = Object.keys(cnt).sort((a,b)=>cnt[b].length-cnt[a].length);
    if(oneEnt){ const l = cnt[oneEnt]||[]; return out(`${nm(oneEnt)} has finished last <b>${l.length}</b> time${l.length===1?'':'s'}${l.length?` (${l.join(', ')})`:''}.`); }
    return out(`Last-place finishes by team:`, table(['Team','Times','Years'], order.map(o=>[nm(o),cnt[o].length,cnt[o].join(', ')])));
  }
  if(/(average|avg|mean|typical).*(finish|place|rank|standing)/.test(t)){
    const rows = allOwners.map(id=>{ const r = Object.keys(SEASONS).map(y=>(SEASONS[y]||[]).find(s=>s.owner===id)).filter(Boolean).map(s=>s.rank); return {id, n:r.length, avg:r.length?r.reduce((a,b)=>a+b,0)/r.length:99}; }).filter(r=>r.n).sort((a,b)=>a.avg-b.avg);
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)} averages a finish of <b>${f1(r.avg)}</b> over ${r.n} season${r.n===1?'':'s'}.`); }
    return out(`Best average finish: <b>${nm(rows[0].id)}</b> at ${f1(rows[0].avg)}.`, table(['Team','Avg finish','Seasons'], rows.map(r=>[nm(r.id),f1(r.avg),r.n])), 'Completed seasons only.');
  }
  // who has beaten X the most / X's toughest opponent / best matchup
  if(oneEnt && /(beaten|beat|owns|owned|toughest|nemesis|worst matchup|best matchup|rival|victim|dominat)/.test(t) && ents.length===1){
    const by = {}; askOwnerGames(oneEnt).forEach(g=>{ if(!ex(g.opp)) return; const r = by[g.opp] = by[g.opp]||{w:0,l:0}; if(g.win) r.w++; else if(!g.tie) r.l++; });
    const rows = Object.keys(by).map(o=>({o,...by[o],d:by[o].w-by[o].l})).sort((a,b)=>a.d-b.d);
    const goodSide = /(victim|best matchup|dominat|owns|owned)/.test(t) || (/\bbeat\b|beaten/.test(t) && /(has|have) .* beat/.test(t)===false && /who.*(did|has) .* beat/.test(t));
    const list = goodSide ? rows.slice().reverse() : rows;
    const r = list[0];
    return out(`${goodSide?nm(oneEnt)+' has the best record against':'The toughest opponent for '+nm(oneEnt)+' is'} <b>${nm(r.o)}</b>: ${goodSide?`${r.w}-${r.l}`:`${r.l}-${r.w} in their favor`}.`, table(['Opponent','W-L'], list.map(x=>[nm(x.o),`${x.w}-${x.l}`])), 'Regular season and playoffs.');
  }
  // team name history
  if(oneEnt && /(team names?|old name|former|previous|used to be|called|renamed|name history)/.test(t)){
    let h = []; try{ h = teamHistory(oneEnt)||[]; }catch(e){}
    const past = h.filter(n=>n!==nm(oneEnt));
    return out(past.length?`${ownerName(oneEnt)} now runs <b>${nm(oneEnt)}</b>, and has also been ${past.map(n=>'<b>'+n+'</b>').join(', ')}.`:`${ownerName(oneEnt)} has only run <b>${nm(oneEnt)}</b>.`);
  }
  // hometowns
  if(/(where|from|live|lives|hometown|city|located|closest|farthest|furthest)/.test(t) && !/\b(game|games|matchup|matchups|score|scores|margin|blowout|finish)\b/.test(t) && (oneEnt || /(who lives|hometown|farthest|furthest|closest|where)/.test(t))){
    if(typeof TEAM_LOCATIONS!=='undefined'){
      if(/(farthest|furthest|closest|nearest)/.test(t)){ const m = ownerMapData(); const far = /(farthest|furthest)/.test(t); const p = far?m.far:m.near; if(p) return out(`${far?'Farthest apart':'Closest together'}: <b>${nm(p.a)}</b> (${TEAM_LOCATIONS[p.a].label}) and <b>${nm(p.b)}</b> (${TEAM_LOCATIONS[p.b].label}), about ${Math.round(p.d).toLocaleString()} miles.`); }
      if(oneEnt && TEAM_LOCATIONS[oneEnt]) return out(`${ownerName(oneEnt)} (${nm(oneEnt)}) is from <b>${TEAM_LOCATIONS[oneEnt].label}</b>.`);
      const cityHit = Object.keys(TEAM_LOCATIONS).filter(i=>ex(i)&&_askNorm(TEAM_LOCATIONS[i].label).split(' ').some(w=>w.length>3 && ` ${_askNorm(raw)} `.includes(' '+w+' ')));
      if(cityHit.length) return out(`Owners from there: ${cityHit.map(i=>`<b>${nm(i)}</b> (${TEAM_LOCATIONS[i].label})`).join(', ')}.`);
    }
  }
  // title drought
  if(oneEnt && /(drought|since|how long)/.test(t) && /(title|champion|won it all|ring)/.test(t)){
    const wins = CHAMPIONS.filter(c=>c.owner===oneEnt).map(c=>c.year);
    if(!wins.length) return out(`${nm(oneEnt)} has never won a title.`);
    const last = Math.max(...wins), n = Object.keys(SEASONS).filter(y=>+y>last).length;
    return out(n===0 && CHAMPIONS[CHAMPIONS.length-1].owner===oneEnt ? `${nm(oneEnt)} is the reigning champion (${last}).` : `${nm(oneEnt)} last won a title in <b>${last}</b>, <b>${n}</b> finished season${n===1?'':'s'} ago.`);
  }
  // compare two teams side by side
  if(ents.length>=2 && /(compare|comparison|better|who.s better|stack up)/.test(t)){
    const cs = careerStats(); const [a,b] = ents;
    const row = id=>{ const c = cs[id]||{w:0,l:0,titles:0}; const gs = askOwnerGames(id).filter(g=>!g.po); const pf = gs.length?gs.reduce((s,g)=>s+g.pf,0)/gs.length:0; return [`${c.w}-${c.l}`, c.w+c.l?pctFmt(c.w/(c.w+c.l)):'—', c.titles||0, f1(pf), String(Object.values(PLAYOFF_QUALIFIERS).filter(l=>l.includes(id)).length)]; };
    const A = row(a), B = row(b), h = askOwnerGames(a).filter(g=>g.opp===b);
    const hw = h.filter(g=>g.win).length, hl = h.filter(g=>!g.win&&!g.tie).length;
    return out(`${nm(a)} against ${nm(b)}:`, table(['',nm(a),nm(b)], [['Record',A[0],B[0]],['Win %',A[1],B[1]],['Titles',A[2],B[2]],['Points per game',A[3],B[3]],['Playoff trips',A[4],B[4]],['Head to head',`${hw}-${hl}`,`${hl}-${hw}`]]));
  }
  // who allows the most points
  if(/(points against|allow|allowed|defen[cs]e|gave up|give up)/.test(t)){
    const rows = allOwners.map(id=>{ const g = askOwnerGames(id).filter(x=>!x.po); const tot = g.reduce((s,x)=>s+x.pa,0); return {id,tot,avg:g.length?tot/g.length:0,n:g.length}; }).filter(r=>r.n).sort((a,b)=>b.avg-a.avg);
    const least = /(fewest|least|stingiest|best)/.test(t); const list = least?rows.slice().reverse():rows;
    return out(`${least?'Fewest':'Most'} points allowed per game: <b>${nm(list[0].id)}</b> at ${f1(list[0].avg)}.`, table(['Team','Per game','Total'], list.map(r=>[nm(r.id),f1(r.avg),f1(r.tot)])), 'Regular season only.');
  }

  // ---- when did X last ... (win / lose / beat Y) ----
  if(oneEnt && /(last|latest|most recent)/.test(t) && /(win|won|beat|lose|lost|loss|defeat)/.test(t) && !/(score|scored|points)/.test(t)){
    const lose = /(lose|lost|loss|lose to|defeat\w* by)/.test(t);
    let gs = askOwnerGames(oneEnt);
    if(ents[1]) gs = gs.filter(g=>g.opp===ents[1]);
    gs = gs.filter(g=> lose ? (!g.win && !g.tie) : g.win);
    if(!gs.length) return out(`No ${lose?'loss':'win'} found.`);
    const g = gs[gs.length-1];
    return out(`${nm(oneEnt)} last ${lose?'lost'+(ents[1]?' to '+nm(ents[1]):''):'beat '+nm(g.opp)} in <b>${when(g)}</b>, ${f2(g.pf)}-${f2(g.pa)}.`);
  }
  // ---- head to head ----
  if(ents.length>=2 && /(\bvs\b|versus|against|head to head|h2h|\bbeat\b|between|played|rivalry|matchup)/.test(t)){
    const [a,b] = ents;
    const gs = askOwnerGames(a).filter(g=>g.opp===b);
    if(!gs.length) return out(`${nm(a)} and ${nm(b)} have not played each other in the data on file (${span}).`);
    const wa = gs.filter(g=>g.win).length, wb = gs.filter(g=>!g.win && !g.tie).length, ti = gs.filter(g=>g.tie).length;
    const last = gs[gs.length-1];
    const bigA = gs.slice().sort((x,y)=>(y.pf-y.pa)-(x.pf-x.pa))[0], bigB = gs.slice().sort((x,y)=>(x.pf-x.pa)-(y.pf-y.pa))[0];
    return out(`${wa===wb?'The series is tied':nm(wa>wb?a:b)+' leads the series'} <b>${Math.max(wa,wb)}-${Math.min(wa,wb)}${ti?'-'+ti:''}</b> over ${gs.length} games (${span}).`,
      `<p class="ask-lead"><b>Last meeting:</b> ${when(last)}, ${nm(a)} ${f2(last.pf)} and ${nm(b)} ${f2(last.pa)}.</p>
       <p class="ask-lead"><b>Biggest ${nm(a)} win:</b> ${bigA.pf>bigA.pa ? `${when(bigA)}, ${f2(bigA.pf)}-${f2(bigA.pa)}` : 'none'}.</p>
       <p class="ask-lead"><b>Biggest ${nm(b)} win:</b> ${bigB.pf<bigB.pa ? `${when(bigB)}, ${f2(bigB.pa)}-${f2(bigB.pf)}` : 'none'}.</p>`);
  }
  // ---- titles / champions ----
  if(/(who won|champion|winner).*(20\d\d)|(20\d\d).*(champion|title|won it all)/.test(t) && year){
    const c = CHAMPIONS.find(x=>x.year===year);
    return c ? out(`<b>${nm(c.owner)}</b> won the ${year} championship.`) : out(`No champion is on file for ${year}.`);
  }
  if(/\b(titles?|championships?|champions?|rings?|trophy|trophies)\b/.test(t) && /(how many|most|count|\bhas\b|\bhave\b|list|\ball\b)/.test(t)){
    const cnt = {}; CHAMPIONS.forEach(c=>{ cnt[c.owner] = (cnt[c.owner]||0)+1; });
    if(oneEnt && !/\bmost\b/.test(t)){
      const yrs = CHAMPIONS.filter(c=>c.owner===oneEnt).map(c=>c.year);
      return out(`${nm(oneEnt)} has <b>${yrs.length}</b> title${yrs.length===1?'':'s'}${yrs.length?` (${yrs.join(', ')})`:''}.`);
    }
    const rows = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]).map(o=>[nm(o), cnt[o]]);
    const order = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]), tops = order.filter(o=>cnt[o]===cnt[order[0]]);
    return out(rows.length?`${tops.length>1?'Tied for the most titles at <b>'+cnt[order[0]]+'</b>: <b>'+tops.map(nm).join(', ')+'</b>.':'<b>'+nm(order[0])+'</b> has the most titles with <b>'+cnt[order[0]]+'</b>.'} Every champion:`:'No champions on file.', rows.length?table(['Team','Titles'],rows):'');
  }
  // ---- finish in a year ----
  if(year && /(finish|place|last place|first place|came in|ranked|who was last|who was first|worst|best record|top seed)/.test(t) && SEASONS[year]){
    const S = SEASONS[year].filter(s=>ex(s.owner)).slice().sort((a,b)=>a.rank-b.rank);
    if(oneEnt){ const s = S.find(x=>x.owner===oneEnt); if(s) return out(`${nm(oneEnt)} finished <b>#${s.rank}</b> in ${year} at ${s.w}-${s.l}, with ${f1(s.pf)} points for.`); }
    if(/(last|worst|bottom)/.test(t)){ const s = S[S.length-1]; return out(`<b>${nm(s.owner)}</b> finished last in ${year} at ${s.w}-${s.l}.`); }
    if(/(first|best|top|won)/.test(t)){ const s = S[0]; return out(`<b>${nm(s.owner)}</b> finished first in ${year} at ${s.w}-${s.l}.`); }
    return out(`Final standings for ${year}:`, table(['#','Team','Record','PF'], S.map(s=>[s.rank, nm(s.owner), `${s.w}-${s.l}`, f1(s.pf)])));
  }
  // ---- streaks ----
  if(/streak|in a row|straight/.test(t)){
    const wantLoss = /(los|loss|losing)/.test(t) && !/(win|winning)/.test(t);
    const best = [];
    allOwnerIdsSorted().filter(ex).forEach(id=>{
      if(oneEnt && id!==oneEnt) return;
      let cur = 0, start = null, top = {n:0};
      askOwnerGames(id).forEach(g=>{
        const hit = wantLoss ? (!g.win && !g.tie) : g.win;
        if(hit){ if(!cur) start = g; cur++; if(cur>top.n) top = {n:cur, start, end:g}; } else cur = 0;
      });
      if(top.n) best.push({id, ...top});
    });
    best.sort((a,b)=>b.n-a.n);
    if(!best.length) return out('No streaks found.');
    const b = best[0];
    return out(`${oneEnt?nm(oneEnt)+"'s longest":"The league's longest"} ${wantLoss?'losing':'winning'} streak: <b>${b.n} games</b>${oneEnt?'':' by '+nm(b.id)} (${when(b.start)} to ${when(b.end)}).`,
      oneEnt?'':table(['Team','Streak','From','To'], best.slice(0,6).map(x=>[nm(x.id), x.n, when(x.start), when(x.end)])), 'Counts regular-season and playoff games in order.');
  }
  // ---- score thresholds ----
  const cm = t.match(/\b(under|below|less than|fewer than|lower than|over|above|more than|at least|at most|exceed\w*|higher than)\s*(\d+(?:\.\d+)?)/);
  if(cm && /(scor|points|put up|had|reach|hit|top)/.test(t)){
    const n = parseFloat(cm[2]), low = /(under|below|less|fewer|lower|at most)/.test(cm[1]);
    const test = s=> /at least/.test(cm[1]) ? s>=n : /at most/.test(cm[1]) ? s<=n : low ? s<n : s>n;
    let gs = [];
    allOwnerIdsSorted().filter(ex).forEach(id=>{ if(oneEnt && id!==oneEnt) return; askOwnerGames(id).forEach(g=>{ if(low && g.wk>=18) return; if(test(g.pf)) gs.push(g); }); });
    const dir = `${cm[1]} ${n}`;
    if(/(how many|count|number of|times)/.test(t) || (!/(when|last|latest|most recent)/.test(t) && !oneEnt)){
      if(oneEnt) return out(`${nm(oneEnt)} has scored ${dir} in <b>${gs.length}</b> games.`, '', low?methotNote:'');
      const cnt = {}; gs.forEach(g=>{ cnt[g.me] = (cnt[g.me]||0)+1; });
      const rows = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]).map(o=>[nm(o), cnt[o]]);
      return out(rows.length?`Teams with the most games scoring ${dir}:`:`Nobody has scored ${dir}.`, rows.length?table(['Team','Games'],rows):'', methotNote);
    }
    gs.sort((a,b)=>a.year-b.year||a.wk-b.wk);
    if(!gs.length) return out(`${oneEnt?nm(oneEnt)+' has':'Nobody has'} never scored ${dir}.`);
    const g = gs[gs.length-1];
    return out(`${oneEnt?nm(oneEnt):nm(g.me)} last scored ${dir} in <b>${when(g)}</b>${oneEnt?'':' (' +nm(g.me)+')'}: ${f2(g.pf)} against ${nm(g.opp)}.`, '', low?methotNote:'');
  }
  // ---- single-game superlatives ----
  const gameRows = ()=>{ let r = []; allOwnerIdsSorted().filter(ex).forEach(id=>askOwnerGames(id).forEach(g=>{ if(oneEnt && id!==oneEnt) return; r.push(g); })); return r; };
  if(/(closest|tightest|narrowest)/.test(t)){
    let r = askGames().filter(g=>ex(g.oA)&&ex(g.oB)&&(!oneEnt||g.oA===oneEnt||g.oB===oneEnt)).slice().sort((a,b)=>Math.abs(a.sA-a.sB)-Math.abs(b.sA-b.sB)).slice(0,5);
    const g = r[0]; return out(`The closest game: <b>${when(g)}</b>, ${nm(g.oA)} ${f2(g.sA)} and ${nm(g.oB)} ${f2(g.sB)} (margin ${f2(Math.abs(g.sA-g.sB))}).`, table(['Game','Score','Margin'], r.map(x=>[when(x), `${nm(x.oA)} ${f2(x.sA)}, ${nm(x.oB)} ${f2(x.sB)}`, f2(Math.abs(x.sA-x.sB))])));
  }
  if(/(biggest|largest|worst).*(blowout|margin|win|beating|loss|defeat|thrashing)|blowout/.test(t)){
    let r = askGames().filter(g=>ex(g.oA)&&ex(g.oB)&&g.wk<18&&(!oneEnt||g.oA===oneEnt||g.oB===oneEnt)).slice().sort((a,b)=>Math.abs(b.sA-b.sB)-Math.abs(a.sA-a.sB)).slice(0,5);
    const g = r[0], w = g.sA>g.sB?g.oA:g.oB, l = g.sA>g.sB?g.oB:g.oA, ws = Math.max(g.sA,g.sB), ls = Math.min(g.sA,g.sB);
    return out(`The biggest blowout: <b>${nm(w)} ${f2(ws)}, ${nm(l)} ${f2(ls)}</b> in ${when(g)}, a margin of ${f2(ws-ls)}.`, table(['Game','Score','Margin'], r.map(x=>{ const ww = x.sA>x.sB?x.oA:x.oB, ll = x.sA>x.sB?x.oB:x.oA; return [when(x), `${nm(ww)} ${f2(Math.max(x.sA,x.sB))}, ${nm(ll)} ${f2(Math.min(x.sA,x.sB))}`, f2(Math.abs(x.sA-x.sB))]; })), methotNote);
  }
  if(/(highest|best|top|biggest|most).*(score|scoring|week|game|points)/.test(t) && !/(season|career|total|all.time points|average|per game)/.test(t) && !/who has (scored )?the most points/.test(t)){
    const r = gameRows().slice().sort((a,b)=>b.pf-a.pf).slice(0,5), g = r[0];
    return out(`${oneEnt?nm(oneEnt)+"'s":"The league's"} highest single-game score: <b>${f2(g.pf)}</b> by ${nm(g.me)} in ${when(g)}, against ${nm(g.opp)}.`, table(['Team','Score','Game'], r.map(x=>[nm(x.me), f2(x.pf), `${when(x)} vs ${nm(x.opp)}`])), methotNote);
  }
  if(/(lowest|worst|fewest|least).*(score|scoring|week|game|points)/.test(t) && !/(season|career|total|average)/.test(t)){
    const r = gameRows().filter(g=>g.wk<18).slice().sort((a,b)=>a.pf-b.pf).slice(0,5), g = r[0];
    return out(`${oneEnt?nm(oneEnt)+"'s":"The league's"} lowest single-game score: <b>${f2(g.pf)}</b> by ${nm(g.me)} in ${when(g)}, against ${nm(g.opp)}.`, table(['Team','Score','Game'], r.map(x=>[nm(x.me), f2(x.pf), `${when(x)} vs ${nm(x.opp)}`])), methotNote);
  }
  // ---- trades ----
  if(/trade/.test(t)){
    const tr = (typeof TRADES!=='undefined' ? TRADES : []).filter(x=>ex(x.teamA)&&ex(x.teamB));
    if(ents.length>=2){
      const a = ents[0], b = ents[1], m = tr.filter(x=>(x.teamA===a&&x.teamB===b)||(x.teamA===b&&x.teamB===a));
      return out(`${nm(a)} and ${nm(b)} have made <b>${m.length}</b> trade${m.length===1?'':'s'} with each other${m.length?` (${m.map(x=>x.year).join(', ')})`:''}.`);
    }
    if(oneEnt){
      const m = tr.filter(x=>x.teamA===oneEnt||x.teamB===oneEnt).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
      if(/(last|latest|most recent)/.test(t) && m.length){ const x = m[m.length-1], other = x.teamA===oneEnt?x.teamB:x.teamA, gave = x.teamA===oneEnt?x.sentA:x.sentB, got = x.teamA===oneEnt?x.sentB:x.sentA; return out(`${nm(oneEnt)}'s latest trade was with <b>${nm(other)}</b> (${x.date}): sent ${gave.join(', ')}, received ${got.join(', ')}.`); }
      return out(`${nm(oneEnt)} has made <b>${m.length}</b> trade${m.length===1?'':'s'} on record.`);
    }
    const cnt = {}; tr.forEach(x=>{ cnt[x.teamA] = (cnt[x.teamA]||0)+1; cnt[x.teamB] = (cnt[x.teamB]||0)+1; });
    const rows = Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]).map(o=>[nm(o), cnt[o]]);
    return out(`<b>${nm(Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0])}</b> has made the most trades. All teams:`, table(['Team','Trades'], rows));
  }
  // ---- career points / averages / records ----
  if(/(average|avg|per game|ppg|scoring average)/.test(t) || /who has scored the most points|most points (all.time|ever|in league history|career)|total points/.test(t)){
    const rows = [];
    allOwnerIdsSorted().filter(ex).forEach(id=>{ const gs = askOwnerGames(id).filter(g=>!g.po); if(!gs.length) return; const tot = gs.reduce((s,g)=>s+g.pf,0); rows.push({id, tot, avg:tot/gs.length, n:gs.length}); });
    const byAvg = /(average|avg|per game|ppg)/.test(t); rows.sort((a,b)=>byAvg?b.avg-a.avg:b.tot-a.tot);
    if(oneEnt){ const r = rows.find(x=>x.id===oneEnt); if(r) return out(`${nm(oneEnt)} has scored <b>${f1(r.tot)}</b> regular-season points in ${r.n} games, <b>${f1(r.avg)}</b> per game.`); }
    return out(`${byAvg?'Highest scoring average':'Most regular-season points'}: <b>${nm(rows[0].id)}</b> (${byAvg?f1(rows[0].avg)+' per game':f1(rows[0].tot)}).`, table(['Team','Points','Per game'], rows.map(x=>[nm(x.id), f1(x.tot), f1(x.avg)])), 'Regular-season games only, '+span+'. '+'Team Methot is left out.');
  }
  if(/(record|win percentage|win pct|winning percentage|best record|worst record|how is .* doing|how has .* done)/.test(t) || (oneEnt && /(doing|done|career)/.test(t))){
    const cs = careerStats();
    if(oneEnt){
      const c = cs[oneEnt]||{w:0,l:0,titles:0}, g = c.w+c.l;
      const S = Object.keys(SEASONS).sort().map(y=>({y, s:(SEASONS[y]||[]).find(x=>x.owner===oneEnt)})).filter(x=>x.s);
      return out(`${nm(oneEnt)} is <b>${c.w}-${c.l}</b>${g?` (${pctFmt(c.w/g)})`:''} all-time with ${c.titles||0} title${(c.titles||0)===1?'':'s'}.`, table(['Season','Record','Finish','PF'], S.map(x=>[x.y, `${x.s.w}-${x.s.l}`, '#'+x.s.rank, f1(x.s.pf)])));
    }
    const rows = allOwnerIdsSorted().filter(ex).map(id=>{ const c = cs[id]||{w:0,l:0}; return {id, w:c.w, l:c.l, p:(c.w+c.l)?c.w/(c.w+c.l):0}; }).sort((a,b)=>b.p-a.p);
    const worst = /worst/.test(t);
    const ordered = worst ? rows.slice().reverse() : rows;
    return out(`${worst?'Worst':'Best'} all-time record: <b>${nm(ordered[0].id)}</b> at ${ordered[0].w}-${ordered[0].l} (${pctFmt(ordered[0].p)}).`, table(['Team','Record','Win %'], ordered.map(x=>[nm(x.id), `${x.w}-${x.l}`, pctFmt(x.p)])));
  }
  if(/(standings|first place|in first|leading|who is winning|who leads)/.test(t)){
    const y = years[years.length-1]; const rec = {};
    askGames().filter(g=>g.year===y && !g.po).forEach(g=>{ [[g.oA,g.sA,g.sB],[g.oB,g.sB,g.sA]].forEach(([o,pf,pa])=>{ const r = rec[o] = rec[o]||{w:0,l:0,pf:0}; if(pf>pa) r.w++; else if(pf<pa) r.l++; r.pf += pf; }); });
    const rows = Object.keys(rec).filter(ex).sort((a,b)=>(rec[b].w-rec[a].w)||(rec[b].pf-rec[a].pf));
    return out(`<b>${nm(rows[0])}</b> leads the ${y} season at ${rec[rows[0]].w}-${rec[rows[0]].l}.`, table(['#','Team','Record','PF'], rows.map((o,i)=>[i+1, nm(o), `${rec[o].w}-${rec[o].l}`, f1(rec[o].pf)])), 'Points for breaks ties, as in the league bylaws.');
  }
  { const al = almanacBotAnswer(raw, t, oneEnt); if(al) return out(al.lead, al.extra); }
  { const fb = askFallbackV3(raw, t); if(fb) return out(fb.lead, fb.extra); }
  return {html:`<p class="ask-lead">I could not match that to a question the data can answer.</p><p class="note">Name a team or owner and ask about its record, titles, trades, streaks, or when it last scored over or under a number. Or ask about league-wide highs and lows, blowouts, close games, titles by year, or head-to-head series. Ask "what can you ask" for the full list, or use the Finder for exact filters.</p>`};
}
const ASK_EXAMPLES = ["When did Team Keim last score under 90?","Who has the most titles?","Highest score ever","Team Tully vs Team Moore","Longest win streak","Who finished last in 2025?","Who had the first pick in 2025?","Who has beaten Team Campbell the most?","Best season ever","Unluckiest season ever","10 lowest scores","Who has the best all-play record?","Who has the best title odds?","Where is the Hall of Fame?","Where is Team Tully from?","Top scorer at RB in 2026","Who leaves the most points on the bench?","Who beats ESPN's projection most?","What can you ask?"];
function askLeagueRun(q){
  const inp = document.getElementById('askInput'), log = document.getElementById('askLog'); if(!inp||!log) return;
  const v = (q!=null ? q : inp.value).trim(); if(!v) return;
  inp.value = '';
  const esc = v.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  { const em = log.querySelector('.ask-empty'); if(em) em.remove(); }
  log.insertAdjacentHTML('beforeend', `<div class="ask-msg me">${esc}</div><div class="ask-msg bot typing"><span></span><span></span><span></span></div>`);
  log.scrollTop = log.scrollHeight;
  const chips = document.getElementById('askChips'); if(chips) chips.style.display = 'none';
  setTimeout(()=>{
    let a; try{ a = askRunQuestion(v); }catch(e){ a = {html:'<p class="ask-lead">Something went wrong answering that. Try rewording the question.</p>'}; }
    const t = log.querySelector('.typing'); if(!t) return;
    t.classList.remove('typing'); t.innerHTML = a.html;
    try{ wrapBareTables(t); }catch(e){}
    log.scrollTop = Math.max(0, t.offsetTop - 8);
  }, 450);
}
function initAskCard(){
  const inp = document.getElementById('askInput'); if(!inp) return;
  inp.addEventListener('keydown', e=>{ if(e.key==='Enter') askLeagueRun(); });
}

// ---- Rivalry flags ----
let _rivalCache = null;
function rivalPairs(){
  if(_rivalCache) return _rivalCache;
  const idx = computeRivalryIndex(4), per = {};
  idx.forEach(p=>{ const s = p.games*(1-p.winPctGap); (per[p.ownerA] = per[p.ownerA]||[]).push({o:p.ownerB, s, p}); (per[p.ownerB] = per[p.ownerB]||[]).push({o:p.ownerA, s, p}); });
  const pairs = {};
  Object.keys(per).forEach(a=>per[a].sort((x,y)=>y.s-x.s).slice(0,2).forEach(x=>{ pairs[[a,x.o].sort().join("|")] = x.p; }));
  return (_rivalCache = pairs);
}
const FLAME_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 2c1 3.5-1.5 5-1.5 7.5 0 1.3.8 2.2 1.8 2.2 1.3 0 1.7-1.3 1.5-2.7 2.3 1.6 3.7 4 3.7 6.2A5.6 5.6 0 0112 21a5.6 5.6 0 01-5.7-5.8c0-2.8 1.8-4.4 3-6.1C10.7 7.3 11.7 4.9 12 2z" fill="#C8501E"/></svg>';
function rivalFlagHtml(oA, oB){
  const p = rivalPairs()[[oA,oB].sort().join("|")]; if(!p) return "";
  const lead = p.winsA===p.winsB ? `series tied ${p.winsA}-${p.winsB}` : (p.winsA>p.winsB ? `${currentTeamName(p.ownerA)} leads ${p.winsA}-${p.winsB}` : `${currentTeamName(p.ownerB)} leads ${p.winsB}-${p.winsA}`);
  return `<span class="rival-flame" title="Rivalry: ${lead} over ${p.games} games all-time">${FLAME_SVG}</span>`;
}
function renderSeasonScheduleHtml(year){
  const weeks = (FULL_SCHEDULE[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  if(!weeks.length) return `<p class="note">No schedule on file.</p>`;
  const played = {}; (MATCHUPS[year]||[]).forEach(w=>{ played[w.w] = w.g; });
  const nxt = nextUnplayedWeek();
  return `<div class="sch-grid">${weeks.map(w=>`<div class="sch-wk${nxt.week===w.w?" now":""}"><div class="sch-h">Week ${w.w}${nxt.week===w.w?` <span class="sch-next">next</span>`:""}</div>
    ${w.g.map(([tA,tB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      const r = (played[w.w]||[]).find(g=>{ const a = ownerForTeam(year,g[0]), b = ownerForTeam(year,g[2]); return (a===oA&&b===oB)||(a===oB&&b===oA); });
      let score = "";
      if(r){ const aFirst = ownerForTeam(year,r[0])===oA; const sA = aFirst?r[1]:r[3], sB = aFirst?r[3]:r[1]; score = `<span class="sch-score">${sA.toFixed(1)}&ndash;${sB.toFixed(1)}</span>`; }
      return `<div class="sch-g"><span class="sch-t${r&&((ownerForTeam(year,r[0])===oA?r[1]>r[3]:r[3]>r[1]))?" w":""}">${currentTeamName(oA)}</span><span class="sch-vs">${rivalFlagHtml(oA,oB)||"vs"}</span><span class="sch-t sch-r${r&&((ownerForTeam(year,r[0])===oB?r[1]>r[3]:r[3]>r[1]))?" w":""}">${currentTeamName(oB)}</span>${score}</div>`; }).join("")}</div>`).join("")}</div>
    <p class="note" style="margin-top:6px">${FLAME_SVG} marks a rivalry: each owner's two closest, most-played opponents (4+ meetings). Hover the flame for the all-time series.</p>`;
}
// ---- Season race (animated bars) ----
let _raceYear = null, _raceMetric = "wins", _raceWeek = 0, _raceTimer = null;
function raceData(year, metric){
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const ids = allOwnerIdsSorted().filter(i=>i!=="rm2" && seasonTotalsFromGames(i,year));
  const cum = ids.reduce((o,i)=>(o[i]=0,o),{}), frames = [{w:0, v:{...cum}}];
  weeks.forEach(w=>{ w.g.forEach(([tA,sA,tB,sB])=>{ const a = ownerForTeam(year,tA), b = ownerForTeam(year,tB);
    if(metric==="wins"){ if(sA>sB&&a in cum) cum[a]++; else if(sB>sA&&b in cum) cum[b]++; }
    else { if(a in cum) cum[a]+=sA; if(b in cum) cum[b]+=sB; } });
    frames.push({w:w.w, v:{...cum}}); });
  return {ids, frames};
}
function raceStop(){ if(_raceTimer){ clearInterval(_raceTimer); _raceTimer = null; } const b = document.getElementById("raceBtn"); if(b) b.textContent = "Play"; }
function raceDraw(){
  const D = raceData(_raceYear, _raceMetric), f = D.frames[Math.min(_raceWeek, D.frames.length-1)];
  const rows = document.querySelectorAll(".race-row"); if(!rows.length) return;
  const order = D.ids.slice().sort((a,b)=>f.v[b]-f.v[a]); const max = Math.max(1, ...Object.values(f.v));
  rows.forEach(r=>{ const id = r.dataset.o, rank = order.indexOf(id);
    r.style.transform = `translateY(${rank*30}px)`;
    r.querySelector(".race-fill").style.width = (f.v[id]/max*100)+"%";
    r.querySelector(".race-val").textContent = _raceMetric==="wins" ? f.v[id] : f.v[id].toFixed(1); });
  const lab = document.getElementById("raceWeekLabel"); if(lab) lab.textContent = f.w ? "After week "+f.w : "Before week 1";
  const sl = document.getElementById("raceSlider"); if(sl) sl.value = _raceWeek;
}
function raceToggle(){
  if(_raceTimer){ raceStop(); return; }
  const D = raceData(_raceYear, _raceMetric); if(_raceWeek >= D.frames.length-1) _raceWeek = 0;
  document.getElementById("raceBtn").textContent = "Pause"; raceDraw();
  _raceTimer = setInterval(()=>{ _raceWeek++; raceDraw(); if(_raceWeek >= D.frames.length-1) raceStop(); }, 1000);
}
function pageSeasonRace(){
  raceStop();
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a);
  if(!_raceYear || !years.includes(_raceYear)) _raceYear = years[0];
  const D = raceData(_raceYear, _raceMetric); if(_raceWeek > D.frames.length-1) _raceWeek = D.frames.length-1;
  setTimeout(raceDraw, 30);
  return `<div class="section-title">${iconSvg('rise')}Season Race <span class="sub">regular season, week by week</span></div>
  <div class="race-controls">
    <label class="note">Season <select onchange="_raceYear=+this.value;_raceWeek=0;renderPage()">${years.map(y=>`<option value="${y}" ${y===_raceYear?"selected":""}>${y}</option>`).join("")}</select></label>
    <label class="note">Race <select onchange="_raceMetric=this.value;renderPage()"><option value="wins" ${_raceMetric==="wins"?"selected":""}>Wins</option><option value="pf" ${_raceMetric==="pf"?"selected":""}>Points scored</option></select></label>
    <button type="button" class="toggle-btn active" id="raceBtn" onclick="raceToggle()">Play</button>
    <input type="range" id="raceSlider" min="0" max="${D.frames.length-1}" value="${_raceWeek}" oninput="raceStop();_raceWeek=+this.value;raceDraw()">
    <span class="note" id="raceWeekLabel"></span>
  </div>
  <div class="race" style="height:${D.ids.length*30}px">${D.ids.map(id=>`<div class="race-row" data-o="${id}"><span class="race-name">${currentTeamName(id)}</span><span class="race-bar"><span class="race-fill" style="background:${ownerColor(id)}"></span></span><span class="race-val"></span></div>`).join("")}</div>`;
}
// ---- Event modes: playoffs, championship week, offseason (plus crown and drought) ----
const PLAYOFF_ROUNDS = 3;
const OFFSEASON_DRAFT_DATE = null;   // e.g. "2027-08-28" to show a draft countdown on the Home page
const CROWN_SVG = '<svg viewBox="0 0 24 18" width="100%" height="100%" aria-hidden="true"><path d="M2 15 1 4l6 5 5-7 5 7 6-5-1 11z" fill="#E8B84B" stroke="#7A5A12" stroke-width="1.2" stroke-linejoin="round"/><rect x="2" y="15" width="20" height="2.4" fill="#C79A28" stroke="#7A5A12"/></svg>';
function eventModeState(){
  const years = Object.keys(MATCHUPS).map(Number); if(!years.length) return {mode:null};
  const y = Math.max(...years);
  if(SEASONS[y]) return {mode:"offseason", year:y};
  const weeks = (MATCHUPS[y]||[]).filter(w=>w.g.some(g=>g[1]>0||g[3]>0));
  if(!weeks.length) return {mode:"offseason", year:y-1, pre:true};
  const reg = weeks.filter(w=>!w.playoff).length;
  const sched = (typeof FULL_SCHEDULE!=="undefined" && FULL_SCHEDULE[y]) || [];
  const totalReg = sched.filter(w=>!w.playoff).length || 14;
  const po = weeks.filter(w=>w.playoff).sort((a,b)=>a.w-b.w);
  if(!po.length && reg<totalReg) return {mode:null, year:y};
  if(po.length>=PLAYOFF_ROUNDS-1) return {mode:"champ", year:y, po};
  return {mode:"playoffs", year:y, po};
}
function nflKickoff(y){ const d = new Date(y,8,1); while(d.getDay()!==1) d.setDate(d.getDate()+1); d.setDate(d.getDate()+3); return d; }
function daysUntil(d){ return Math.ceil((d - new Date())/86400000); }
function reigningChampion(){ return CHAMPIONS.slice().sort((a,b)=>b.year-a.year)[0] || null; }
function trophyArt(){
  return '<svg viewBox="0 0 120 150" width="170" height="210" aria-hidden="true"><path d="M30 14h60v38c0 20-14 34-30 34S30 72 30 52z" fill="#E8B84B" stroke="#4a3510" stroke-width="3"/><path d="M30 24H12c0 22 8 34 22 38M90 24h18c0 22-8 34-22 38" fill="none" stroke="#E8B84B" stroke-width="7" stroke-linecap="round"/><rect x="54" y="86" width="12" height="28" fill="#C79A28" stroke="#4a3510" stroke-width="2.5"/><rect x="36" y="114" width="48" height="12" rx="2" fill="#E8B84B" stroke="#4a3510" stroke-width="3"/><rect x="28" y="126" width="64" height="14" rx="2" fill="#7A5A12" stroke="#4a3510" stroke-width="3"/><path d="M42 24c0 16 4 30 12 40" stroke="#fff6c8" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/></svg>';
}
// Years since the team last won a title (or since it joined, if it never has). Counts finished seasons only.
function droughtFor(id){
  const done = Object.keys(SEASONS).map(Number).sort((a,b)=>a-b);
  const mine = done.filter(y=>(SEASONS[y]||[]).some(t=>t.owner===id));
  if(!mine.length) return {n:0, never:true, v:"0", l:"drought"};
  const titles = CHAMPIONS.filter(c=>c.owner===id).map(c=>c.year);
  const last = titles.length ? Math.max(...titles) : null;
  const n = mine.filter(y=>last==null || y>last).length;
  if(last!=null && n===0) return {n:0, never:false, last, v:"0", l:"reigning"};
  return {n, never:last==null, last, v:n+(n===1?" yr":" yrs"), l:last==null?"no ring yet":"since "+last};
}
function modeStageLabel(st){
  const po = st.po||[];
  return po.length ? po[po.length-1].playoff : "Field is set";
}
function finalistsHtml(st){
  try{
    const po = st.po||[]; if(po.length<PLAYOFF_ROUNDS-1) return null;
    const wk = po[po.length-1];
    const w = wk.g.filter(g=>g[1]>0||g[3]>0).map(g=>ownerForTeam(st.year, g[1]>g[3]?g[0]:g[2])).filter(Boolean);
    return w.length>=2 ? w : null;
  }catch(e){ return null; }
}
function applyEventMode(){
  const q = new URLSearchParams(location.search).get("mode");
  let st = eventModeState();
  if(q==="off") st = {mode:null};
  else if(q==="playoffs"||q==="champ"||q==="offseason") st = Object.assign({}, st, {mode:q, preview:true});
  window._eventMode = st;
  if(!st.mode) return;
  document.documentElement.setAttribute("data-mode", st.mode);
  const bar = document.createElement(st.mode==="offseason"?"div":"a"); bar.className = "mode-ribbon";
  if(st.mode==="playoffs"){ bar.href = "#/playoffs"; bar.innerHTML = "Playoffs <i>&middot;</i> "+modeStageLabel(st)+" <i>&middot;</i> Win or go home <u>See the bracket &rarr;</u>"; }
  else if(st.mode==="champ"){ bar.href = "#/playoffs"; bar.innerHTML = "Championship week <i>&middot;</i> One game, one trophy <u>See the bracket &rarr;</u>"; }
  else { const ny = (st.year||new Date().getFullYear())+1; const d = daysUntil(nflKickoff(ny)); bar.innerHTML = "Offseason <i>&middot;</i> "+(d>0?d+" days to the "+ny+" kickoff":"Kickoff week")+" <i>&middot;</i> See you in September"; }
  const anchor = document.querySelector(".holiday-ribbon") || document.querySelector("header.top");
  if(anchor) anchor.insertAdjacentElement("afterend", bar);
  if(st.mode==="champ") try{ champFx(); }catch(e){}
  if(st.mode==="offseason"){
    const run = ()=>{ cancelAnimationFrame(window._crownRaf); window._crownRaf = requestAnimationFrame(crownApply); };
    const app = document.getElementById("app"); if(app){ new MutationObserver(run).observe(app,{childList:true,subtree:true}); run(); }
  }
}
function champFx(){
  const beams = document.createElement("div"); beams.className = "mode-beams"; beams.innerHTML = "<i></i><i></i><i></i>"; document.body.appendChild(beams);
  const cols = ["#E8B84B","#B3302B","#1D8A99","#fff","#8338EC","#2A9D8F"];
  const burst = ()=>{
    document.querySelectorAll(".mode-fx").forEach(n=>n.remove());
    if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fx = document.createElement("div"); fx.className = "mode-fx";
    for(let i=0;i<46;i++){ const c = document.createElement("span"); c.className = "cf";
      c.style.cssText = "left:"+(Math.random()*100)+"%;background:"+cols[i%cols.length]+";animation-duration:"+(2.2+Math.random()*1.6)+"s;animation-delay:"+(Math.random()*.9)+"s;transform:rotate("+(Math.random()*360)+"deg)";
      fx.appendChild(c); }
    document.body.appendChild(fx); setTimeout(()=>fx.remove(), 4500);
  };
  burst(); window.addEventListener("hashchange", burst);
}
function crownApply(){
  const em = window._eventMode; if(!em || em.mode!=="offseason") return;
  const last = reigningChampion(); if(!last) return;
  const name = currentTeamName(last.owner), app = document.getElementById("app"); if(!app) return;
  const w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT), hits = []; let n;
  while((n = w.nextNode())){
    if(n.nodeValue.trim()!==name) continue;
    const pe = n.parentElement; if(!pe || /^(SCRIPT|STYLE|OPTION|SELECT|TEXTAREA|TITLE|TEXT|TSPAN)$/i.test(pe.tagName)) continue;
    if(pe.querySelector(":scope > .crown")) continue;
    hits.push(n);
  }
  hits.forEach(t=>{ const sp = document.createElement("span"); sp.className = "crown"; sp.title = "Reigning champion"; sp.innerHTML = CROWN_SVG; t.parentNode.insertBefore(sp, t); });
}
function offseasonStripHtml(){
  const em = window._eventMode || {}, ny = (em.year||new Date().getFullYear())+1;
  const kick = nflKickoff(ny), d = daysUntil(kick), last = reigningChampion();
  const draft = OFFSEASON_DRAFT_DATE ? new Date(OFFSEASON_DRAFT_DATE+"T12:00:00") : null;
  const dd = draft ? daysUntil(draft) : null;
  const fmt = x=>x.toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"});
  return `<div class="hc-strip"><div class="hc-strip-in">
    <div class="hc-sel">Offseason<small>${em.year||""} complete</small></div>
    <div class="hc-gm hc-off"><b>${d>0?d:0}</b><span>days to NFL kickoff</span><small>${fmt(kick)}</small></div>
    <div class="hc-gm hc-off"><b>${dd!=null?Math.max(dd,0):"TBD"}</b><span>${dd!=null?"days to the league draft":"league draft date not set"}</span><small>${draft?fmt(draft):"the commissioner has not set one"}</small></div>
    <div class="hc-gm hc-off"><b class="hc-off-champ">${last?`<span class="crown">${CROWN_SVG}</span>${currentTeamName(last.owner)}`:"No champion yet"}</b><span>reigning champion</span><small>crown stays until kickoff</small></div>
    <div class="hc-gm hc-off"><b class="hc-off-sep">See you in September</b><span>the next season starts here</span><small>history below keeps you busy</small></div>
  </div></div>`;
}
function offseasonSlides(){
  const out = [], last = reigningChampion();
  if(last){ const t = (SEASONS[last.year]||[]).find(x=>x.owner===last.owner);
    out.push({tag:`${last.year} &middot; League champion`, head:`${currentTeamName(last.owner)} Wears the Crown`, deck: t?`${t.w}-${t.l} in ${last.year}. The crown stays on the name until the next kickoff.`:"The crown stays on the name until the next kickoff.", href:"#/history/season-recap", owner:last.owner, art:trophyArt()}); }
  try{ const P = previewRows(); if(P && P.rows.length) out.push({tag:`${P.next} &middot; Preview`, head:`${currentTeamName(P.rows[0].id)} Opens ${P.next} as the Favorite`, deck:`Preview power rankings built from the ${P.year} finish. Draft prep is open.`, href:"#/transactions/draft-room", owner:P.rows[0].id, art:trophyArt()}); }catch(e){}
  const H = homeHistoryStories(), day = Math.floor(Date.now()/86400000), seen = new Set();
  for(let i=0;i<H.length && out.length<6;i++){ const x = H[(day+i)%H.length]; if(seen.has(x.head)) continue; seen.add(x.head); out.push(x); }
  return out;
}
function champSlide(){
  const st = window._eventMode || {}; const f = finalistsHtml(st);
  const head = f ? `${currentTeamName(f[0])} vs ${currentTeamName(f[1])} for the Title` : "Championship Week Is Here";
  return {tag:"Championship week", head, deck:"One game left. Whoever wins takes the trophy and the crown.", href:"#/playoffs", owner:(f&&f[0])||(reigningChampion()||{}).owner, art:trophyArt()};
}

// ---- Tiebreaker explainer (Playoffs page) ----
let _tbYear = null;
function tiebreakerExplainerBody(year){
  const rows = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  const games = allGames().filter(g=>g.year===year && !g.playoff);
  const byW = {}; rows.forEach(r=>{ (byW[r.w] = byW[r.w]||[]).push(r); });
  const q = PLAYOFF_QUALIFIERS[year];
  const ranked = rows.slice().sort((a,b)=>(b.w-a.w)||(b.pf-a.pf));
  const spots = q ? q.length : CURRENT_SEASON_PLAYOFF_SPOTS;
  const inField = id => q ? q.includes(id) : ranked.findIndex(r=>r.owner===id) < spots;
  const groups = Object.keys(byW).map(Number).sort((a,b)=>b-a).map(w=>byW[w]).filter(g=>g.length>1);
  const nm = id=>currentTeamName(id);
  if(!groups.length) return `<p class="note">No two teams finished level on wins in ${year}, so no tiebreaker was needed.</p>`;
  const h2h = (a,b)=>{ let wa=0, wb=0; games.forEach(g=>{ if((g.oA===a&&g.oB===b)||(g.oA===b&&g.oB===a)){ const sa = g.oA===a?g.sA:g.sB, sb = g.oA===a?g.sB:g.sA; if(sa>sb) wa++; else if(sb>sa) wb++; } }); return {wa,wb}; };
  return groups.map(g=>{
    const ord = g.slice().sort((a,b)=>b.pf-a.pf);
    const decides = ord.some(r=>inField(r.owner)) && ord.some(r=>!inField(r.owner));
    const lines = ord.slice(0,-1).map((r,i)=>{ const n = ord[i+1], gap = r.pf-n.pf, h = h2h(r.owner,n.owner);
      const hs = (h.wa+h.wb)===0 ? 'They did not meet in the regular season.' : (h.wa===h.wb ? `They split their meetings ${h.wa}-${h.wb}.` : `${nm(h.wa>h.wb?r.owner:n.owner)} won the head-to-head ${Math.max(h.wa,h.wb)}-${Math.min(h.wa,h.wb)}.`);
      const against = (h.wa<h.wb);
      return `<li><b>${nm(r.owner)}</b> ranks above <b>${nm(n.owner)}</b> on total points for, ${r.pf.toFixed(1)} to ${n.pf.toFixed(1)} (${gap.toFixed(1)} apart). ${hs}${against?` <span class="tbx-flag">Head-to-head would have gone the other way, and it does not count.</span>`:' Head-to-head agrees here, but it is not part of the rule.'}</li>`; }).join('');
    return `<div class="tbx-group${decides?' decisive':''}">
      <div class="tbx-head"><b>${g[0].w}-${g[0].l}</b> &middot; ${g.length} teams tied${decides?' &middot; <span class="tbx-cut">this tie decided who made the playoffs</span>':''}</div>
      <div class="tbx-teams">${ord.map(r=>`<span class="tbx-chip" style="--oc:${ownerColor(r.owner)}">${nm(r.owner)}<small>${r.pf.toFixed(1)} PF${inField(r.owner)?' &middot; in':' &middot; out'}</small></span>`).join('')}</div>
      <ol class="tbx-lines">${lines}</ol>
    </div>`; }).join('');
}
function tiebreakerExplainerHtml(){
  const years = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a);
  if(!_tbYear || !years.includes(_tbYear)) _tbYear = years[0];
  return `<div id="jump-tbexplain" class="section-title" style="margin-top:24px">Tiebreaker Explainer <span class="sub">which rule separated each tie</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 10px">Pick a season. Every group of teams level on wins is listed, with the rule that put one ahead of the other and the head-to-head result that was ignored.</p>
    <label class="note">Season <select onchange="_tbYear=+this.value;document.getElementById('tbExplain').innerHTML=tiebreakerExplainerBody(_tbYear)">${years.map(y=>`<option value="${y}"${y===_tbYear?' selected':''}>${y}</option>`).join('')}</select></label>
    <div id="tbExplain" style="margin-top:10px">${tiebreakerExplainerBody(_tbYear)}</div>
  </div>`;
}

// ---- Draft position curve and first-half vs second-half ----
function slotCurveData(){
  const pts = [];
  Object.keys(DRAFTS).map(Number).forEach(y=>{
    const ord = (DRAFTS[y]||{}).order; if(!ord || ord.length<2) return;
    let finish = {};
    if(SEASONS[y]) SEASONS[y].forEach(t=>{ finish[t.owner] = t.rank; });
    else { const st = computeCurrentStandings(y).filter(r=>r.owner!=='rm2').sort((a,b)=>(b.w-a.w)||(b.pf-a.pf)); st.forEach((r,i)=>{ finish[r.owner] = i+1; }); if(!st.some(r=>r.w+r.l>0)) return; }
    ord.forEach((o,i)=>{ if(o==='rm2' || finish[o]==null) return; pts.push({year:y, slot:i+1, owner:o, finish:finish[o], live:!SEASONS[y]}); });
  });
  return pts;
}
function slotCurveHtml(){
  const pts = slotCurveData(); if(!pts.length) return '';
  const n = Math.max(...pts.map(p=>p.slot)), W=640, H=260, L=44, B=34, T=14, R=14, maxF = 12;
  const x = sl=>L+(sl-1)*(W-L-R)/(n-1), y = f=>T+(f-1)*(H-T-B)/(maxF-1);
  const avg = []; for(let sl=1; sl<=n; sl++){ const a = pts.filter(p=>p.slot===sl); if(a.length) avg.push({slot:sl, v:a.reduce((t,p)=>t+p.finish,0)/a.length, n:a.length}); }
  const mx = pts.reduce((t,p)=>t+p.slot,0)/pts.length, my = pts.reduce((t,p)=>t+p.finish,0)/pts.length;
  const sxy = pts.reduce((t,p)=>t+(p.slot-mx)*(p.finish-my),0), sxx = pts.reduce((t,p)=>t+(p.slot-mx)**2,0), syy = pts.reduce((t,p)=>t+(p.finish-my)**2,0);
  const r = sxx&&syy ? sxy/Math.sqrt(sxx*syy) : 0, slope = sxx ? sxy/sxx : 0;
  const yrs = [...new Set(pts.map(p=>p.year))].sort();
  const grid = [1,3,6,9,12].map(f=>`<line x1="${L}" x2="${W-R}" y1="${y(f)}" y2="${y(f)}" stroke="#e3dccb"/><text x="${L-8}" y="${y(f)+4}" text-anchor="end" font-size="11" fill="#6b5f4e">${f}</text>`).join('');
  const xt = Array.from({length:n},(_,i)=>i+1).map(sl=>`<text x="${x(sl)}" y="${H-12}" text-anchor="middle" font-size="11" fill="#6b5f4e">${sl}</text>`).join('');
  const dots = pts.map(p=>`<circle cx="${x(p.slot)}" cy="${y(p.finish)}" r="4.5" fill="${ownerColor(p.owner)}" fill-opacity=".75" stroke="#fff"><title>${p.year}: ${currentTeamName(p.owner)} picked ${p.slot}, finished ${p.finish}${p.live?' (standing so far)':''}</title></circle>`).join('');
  const line = avg.length>1 ? `<polyline points="${avg.map(a=>`${x(a.slot)},${y(a.v)}`).join(' ')}" fill="none" stroke="#1C1C1D" stroke-width="2.5"/>` : '';
  const row = a=>`<tr><td>${a.slot}</td><td>${a.n}</td><td>${a.v.toFixed(1)}</td></tr>`;
  return `<div id="jump-slotcurve" class="section-title" style="margin-top:32px;">${iconSvg('draft')}Draft Position Curve <span class="sub">where each draft slot finished</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Each dot is one team in one season: its draft slot across, its final finish up the side (1 is first). The black line is the average finish for each slot. ${yrs.join(', ')}${yrs.some(y=>!SEASONS[y])?' (the latest season uses the standings so far)':''}.</p>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:760px;height:auto" role="img" aria-label="Final finish by draft slot">${grid}${xt}<text x="${(L+W-R)/2}" y="${H-1}" text-anchor="middle" font-size="11" fill="#6b5f4e">Draft slot</text><text transform="translate(12 ${(T+H-B)/2}) rotate(-90)" text-anchor="middle" font-size="11" fill="#6b5f4e">Final finish</text>${line}${dots}</svg>
    <p class="note" style="margin:8px 0">${pts.length} team-seasons. Correlation between slot and finish: <b>${r.toFixed(2)}</b>. The fitted line moves finish by <b>${slope>=0?'+':''}${slope.toFixed(2)}</b> places for each slot later in the draft. ${Math.abs(r)<.3?'That is a weak link, so slot alone says little about the final standings.':(r>0?'Later slots tend to finish lower.':'Later slots tend to finish higher.')}</p>
    <div class="table-wrap"><table><thead><tr><th>Slot</th><th>Seasons</th><th>Avg finish</th></tr></thead><tbody>${avg.map(row).join('')}</tbody></table></div>
  </div>`;
}
function halvesData(){
  const out = {};
  Object.keys(SEASONS).map(Number).forEach(y=>{
    const wks = (MATCHUPS[y]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w); if(wks.length<4) return;
    const cut = Math.ceil(wks.length/2);
    wks.forEach((wk,i)=>{ const half = i<cut?0:1;
      wk.g.forEach(([tA,sA,tB,sB])=>{ [[tA,sA,sB],[tB,sB,sA]].forEach(([t,pf,pa])=>{ const o = ownerForTeam(y,t); if(!o||o==='rm2') return;
        const r = out[o] = out[o]||[{w:0,l:0,pf:0,g:0},{w:0,l:0,pf:0,g:0}]; const h = r[half];
        h.g++; h.pf += pf; if(pf>pa) h.w++; else if(pf<pa) h.l++; }); }); });
  });
  return out;
}
// Season-by-season version of the same question: where a team sat after week 6 against where it ended the regular season.
function halvesMovers(){
  const out = [];
  Object.keys(SEASONS).map(Number).forEach(y=>{
    const d = computeStandingsByWeek(y), n = d.weekLabels.length; if(n<8) return;
    const at = d.weekLabels.findIndex(w=>w>=6); if(at<0) return;
    d.ids.forEach(id=>{ const a = d.series[id][at], b = d.series[id][n-1]; if(a!=null && b!=null) out.push({y, id, a, b, d:a-b}); });
  });
  return out;
}
function halvesMoversHtml(){
  const m = halvesMovers(); if(!m.length) return '';
  const up = m.slice().sort((x,y)=>y.d-x.d || x.b-y.b).slice(0,6), dn = m.slice().sort((x,y)=>x.d-y.d || y.b-x.b).slice(0,6);
  const t = (arr,title)=>`<div><div style="font-weight:700;margin-bottom:4px">${title}</div><div class="table-wrap"><table><thead><tr><th>Season</th><th>Team</th><th class="num-cell">After wk 6</th><th class="num-cell">Final</th><th class="num-cell">Change</th></tr></thead><tbody>${arr.map(r=>`<tr><td>${r.y}</td><td>${currentTeamName(r.id)}</td><td class="num-cell">${r.a}</td><td class="num-cell">${r.b}</td><td class="num-cell"><b>${r.d>0?'+':''}${r.d}</b></td></tr>`).join('')}</tbody></table></div></div>`;
  return `<div style="margin-top:16px"><p class="note" style="margin:0 0 8px">Single seasons: the standings spot after week 6 against the final regular-season spot, ranked by places gained or lost. Ties in the standings break by points scored.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">${t(up,'Biggest climbs')}${t(dn,'Biggest collapses')}</div></div>`;
}
function halvesHtml(){
  const d = halvesData(), ids = Object.keys(d); if(!ids.length) return '';
  const rows = ids.map(o=>{ const [a,b] = d[o]; const pa = a.g?a.w/(a.w+a.l||1):0, pb = b.g?b.w/(b.w+b.l||1):0, fa = a.g?a.pf/a.g:0, fb = b.g?b.pf/b.g:0;
    return {o,a,b,pa,pb,dp:pb-pa,fa,fb,df:fb-fa}; }).sort((x,y)=>y.dp-x.dp);
  const verdict = r=> r.dp>=.1 ? 'Surger' : r.dp<=-.1 ? 'Fader' : 'Steady';
  return `<div id="jump-halves" class="section-title" style="margin-top:32px;">${iconSvg('timeline')}First Half vs Second Half <span class="sub">who surges and who fades</span></div>
  <div class="card" style="padding:12px 16px">
    <p class="note" style="margin:0 0 8px">Every finished regular season is split at its midpoint. The table adds up each owner's games in both halves across all seasons, then sorts by the change in win percentage. A change of 10 points or more is a Surger or a Fader. Ryan Methot is excluded.</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>1st half</th><th>Win %</th><th>PPG</th><th>2nd half</th><th>Win %</th><th>PPG</th><th>Change in win %</th><th>Change in PPG</th><th>Verdict</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${currentTeamName(r.o)}</td><td>${r.a.w}-${r.a.l}</td><td>${pctFmt(r.pa)}</td><td>${r.fa.toFixed(1)}</td><td>${r.b.w}-${r.b.l}</td><td>${pctFmt(r.pb)}</td><td>${r.fb.toFixed(1)}</td><td>${r.dp>=0?'+':''}${(r.dp*100).toFixed(1)}</td><td>${r.df>=0?'+':''}${r.df.toFixed(1)}</td><td><b>${verdict(r)}</b></td></tr>`).join('')}
    </tbody></table></div>
    ${halvesMoversHtml()}
  </div>`;
}

// ---- Sortable tables: click any header to sort ----
function sbVal(txt){
  const t0 = String(txt||'').replace(/ /g,' ').trim();
  if(!t0) return {e:true};
  const g = {'A+':14,'A':13,'A-':12,'B+':11,'B':10,'B-':9,'C+':8,'C':7,'C-':6,'D+':5,'D':4,'D-':3,'F':1}[t0.split(/\s/)[0]];
  if(g!=null) return {n:g};
  const t = t0.replace(/[,$%]/g,'');
  const rec = t.match(/^(\d+)-(\d+)(?:-(\d+))?(\s|$)/);
  if(rec) return {n:(+rec[1])*1000-(+rec[2])};
  const m = t.match(/^[+\-−]?\s?\.?\d[\d.]*/);
  if(m){ const v = parseFloat(m[0].replace('−','-').replace(/\s/g,'')); if(!isNaN(v)) return {n:v}; }
  if(/^[—–\-]+$/.test(t0)) return {e:true};
  return {s:t0.toLowerCase()};
}
function sbAttach(tb){
  if(tb.dataset.sb) return; tb.dataset.sb = '1';
  if(tb.classList.contains('no-sort') || tb.classList.contains('tpm') || tb.id==='standingsTable') return;
  const head = tb.tHead && tb.tHead.rows[tb.tHead.rows.length-1]; const body = tb.tBodies[0];
  if(!head || !body || body.rows.length<3) return;
  if(tb.tHead.rows.length>1) return;
  const ths = [...head.cells];
  if(ths.some(h=>h.classList.contains('sortable')||h.hasAttribute('data-sort')||h.hasAttribute('onclick')||h.hasAttribute('data-key'))) return;
  const rows = [...body.rows];
  if(rows.some(r=>r.cells.length!==ths.length || [...r.cells].some(c=>c.colSpan>1))) return;
  ths.forEach((th,ci)=>{
    th.classList.add('sb-th'); th.title = th.title || 'Click to sort';
    th.addEventListener('click', ()=>{
      const dir = th.dataset.sbDir==='asc' ? 'desc' : 'asc';
      ths.forEach(h=>{ delete h.dataset.sbDir; h.classList.remove('sb-asc','sb-desc'); });
      th.dataset.sbDir = dir; th.classList.add(dir==='asc'?'sb-asc':'sb-desc');
      const rs = [...body.rows].map((r,i)=>({r,i,v:sbVal(r.cells[ci].textContent)}));
      const nums = rs.filter(x=>!x.v.e), isNum = nums.length && nums.filter(x=>x.v.n!=null).length >= nums.length*0.6;
      rs.sort((a,b)=>{
        if(a.v.e && b.v.e) return a.i-b.i; if(a.v.e) return 1; if(b.v.e) return -1;
        let c;
        if(isNum){ const x = a.v.n!=null?a.v.n:-Infinity, y = b.v.n!=null?b.v.n:-Infinity; c = x-y; }
        else c = String(a.v.s!=null?a.v.s:a.v.n).localeCompare(String(b.v.s!=null?b.v.s:b.v.n));
        if(c===0) return a.i-b.i;
        return dir==='asc' ? c : -c;
      });
      rs.forEach(x=>body.appendChild(x.r));
    });
  });
}
function sbScan(){ document.querySelectorAll('#app table').forEach(sbAttach); }
if(!window._sbObs){ window._sbObs = true; window.addEventListener('DOMContentLoaded', ()=>{ const app = document.getElementById('app'); if(!app) return; new MutationObserver(()=>{ cancelAnimationFrame(window._sbRaf); window._sbRaf = requestAnimationFrame(sbScan); }).observe(app,{childList:true,subtree:true}); sbScan(); }); if(document.readyState!=='loading'){ const app = document.getElementById('app'); if(app){ new MutationObserver(()=>{ cancelAnimationFrame(window._sbRaf); window._sbRaf = requestAnimationFrame(sbScan); }).observe(app,{childList:true,subtree:true}); sbScan(); } } }

// ---- Holiday skins ----
function holidayForDate(d){
  const m = d.getMonth(), day = d.getDate();
  if(m===9 && day>=24) return {id:"halloween", label:"Happy Halloween"};
  if(m===10 && day>=17) return {id:"thanksgiving", label:"Happy Thanksgiving"};      // last two weeks of November
  if(m===11 && day<=26) return {id:"christmas", label:"Merry Christmas"};             // December 1 to 26
  if((m===11 && day>=27) || (m===0 && day<=2)) return {id:"newyear", label:"Happy New Year"};
  return null;
}
function applyHolidaySkin(){
  const LABELS = {halloween:"Happy Halloween", thanksgiving:"Happy Thanksgiving", christmas:"Merry Christmas", newyear:"Happy New Year"};
  const q = new URLSearchParams(location.search).get("skin");
  let h = q==="off" ? null : (q && LABELS[q] ? {id:q, label:LABELS[q]} : holidayForDate(new Date()));
  if(!h) return;
  document.documentElement.setAttribute("data-holiday", h.id);
  let label = h.label;
  if(h.id==="newyear"){ const n = new Date(); label += " " + (n.getMonth()===0 ? n.getFullYear() : n.getFullYear()+1); }
  const bar = document.createElement("div"); bar.className = "holiday-ribbon"; bar.textContent = label;
  const hd = document.querySelector("header.top"); if(hd) hd.insertAdjacentElement("afterend", bar);
  try{ buildHolidayDecor(h.id, bar); }catch(e){}
}
/* Decorations: a strip hanging under the banner, ground scenery along the bottom edge (desktop),
   and drifting particles. Everything is inline SVG or CSS; nothing is fetched. */
function buildHolidayDecor(id, bar){
  const uri = s => 'url("data:image/svg+xml,'+encodeURIComponent(s)+'")';
  const svg = (w,h,inner) => '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+inner+'</svg>';
  const rnd = (a,b)=>a+Math.random()*(b-a);
  const pumpkin = (cx,cy,r,face,fill)=>{
    fill = fill||'#E8731A';
    let s = '<rect x="'+(cx-1.5)+'" y="'+(cy-r*0.95)+'" width="3" height="'+(r*0.35)+'" rx="1" fill="#4F6B2A"/>';
    s += '<ellipse cx="'+(cx-r*0.5)+'" cy="'+cy+'" rx="'+(r*0.55)+'" ry="'+(r*0.85)+'" fill="'+fill+'" stroke="#B4560C" stroke-width="1"/>';
    s += '<ellipse cx="'+(cx+r*0.5)+'" cy="'+cy+'" rx="'+(r*0.55)+'" ry="'+(r*0.85)+'" fill="'+fill+'" stroke="#B4560C" stroke-width="1"/>';
    s += '<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+(r*0.6)+'" ry="'+(r*0.9)+'" fill="'+fill+'" stroke="#B4560C" stroke-width="1"/>';
    if(face){
      s += '<path d="M'+(cx-r*0.45)+' '+(cy-r*0.3)+' l'+(r*0.25)+' 0 l-'+(r*0.12)+' -'+(r*0.3)+'z M'+(cx+r*0.2)+' '+(cy-r*0.3)+' l'+(r*0.25)+' 0 l-'+(r*0.12)+' -'+(r*0.3)+'z" fill="#FFE08A"/>';
      s += '<path d="M'+(cx-r*0.5)+' '+(cy+r*0.15)+' l'+(r*0.2)+' '+(r*0.25)+' l'+(r*0.15)+' -'+(r*0.15)+' l'+(r*0.15)+' '+(r*0.15)+' l'+(r*0.15)+' -'+(r*0.15)+' l'+(r*0.2)+' '+(r*0.15)+' l0 -'+(r*0.3)+'z" fill="#FFE08A"/>';
    }
    return s;
  };
  const leaf = (x,y,rot,col,sc)=>'<g transform="translate('+x+' '+y+') rotate('+rot+') scale('+(sc||1)+')"><path d="M0 0 C7 -5 13 5 0 20 C-13 5 -7 -5 0 0z" fill="'+col+'"/><path d="M0 1 L0 18" stroke="rgba(0,0,0,.28)" stroke-width="1"/></g>';
  const quadY = (px,w,y0,dip)=>{ const t=(px+2)/(w+4); return y0 + 4*dip*t*(1-t); };   // y on a quadratic swag with end height y0 and sag dip

  const strip = document.createElement("div"); strip.className = "holiday-strip"; strip.dataset.h = id;
  const fx = document.createElement("div"); fx.className = "holiday-fx"; fx.dataset.h = id;
  const ground = document.createElement("div"); ground.className = "holiday-ground"; ground.dataset.h = id;
  let tileW = 120, tileH = 40, bulbs = null, particles = null;

  if(id==="christmas"){
    tileW = 120; tileH = 44;
    const path = 'M-2 4 Q60 48 122 4';
    strip.style.backgroundImage = uri(svg(tileW,tileH,
      '<path d="'+path+'" fill="none" stroke="#14452A" stroke-width="10" stroke-linecap="round"/>'+
      '<path d="'+path+'" fill="none" stroke="#2F7D4A" stroke-width="6" stroke-dasharray="4 2"/>'+
      '<path d="'+path+'" fill="none" stroke="#5FA874" stroke-width="2" stroke-dasharray="1 6"/>'+
      [0.25,0.75].map(t=>{const x=-2+124*t, y=4+88*t*(1-t); return '<circle cx="'+(x-2)+'" cy="'+(y+1)+'" r="2.4" fill="#C62828"/><circle cx="'+(x+2.5)+'" cy="'+(y+2)+'" r="2.4" fill="#C62828"/><circle cx="'+(x+.5)+'" cy="'+(y-1.5)+'" r="2.4" fill="#E53935"/>';}).join('')+
      '<g><path d="M0 4 l-8 -5 l0 10z M0 4 l8 -5 l0 10z" fill="#B3302B"/><circle cx="0" cy="4" r="3" fill="#E5B84B"/></g>'+
      '<g><path d="M120 4 l-8 -5 l0 10z M120 4 l8 -5 l0 10z" fill="#B3302B"/><circle cx="120" cy="4" r="3" fill="#E5B84B"/></g>'));
    strip.style.backgroundSize = tileW+"px "+tileH+"px";
    bulbs = ()=>{
      strip.querySelectorAll(".hbulb").forEach(n=>n.remove());
      const cols = ["#E53935","#FDD835","#43A047","#1E88E5","#FB8C00"];
      const n = Math.min(80, Math.ceil(Math.max(innerWidth, 400)/30));
      for(let k=0;k<n;k++){
        const px = (k*30+15)%120, y = quadY(px,120,4,22)+5;
        const b = document.createElement("i"); b.className = "hbulb";
        b.style.cssText = "left:"+(k*30+15-4)+"px;top:"+y+"px;--c:"+cols[k%5]+";animation-delay:"+((k%5)*.35)+"s";
        strip.appendChild(b);
      }
    };
    particles = {n:48, mobile:26, make:(el,i)=>{
      const big = Math.random()<.45, s = big ? rnd(12,20) : rnd(4,8);
      el.className = big ? "hp flake" : "hp dot";
      el.style.cssText = "left:"+rnd(0,100)+"%;width:"+s+"px;height:"+s+"px;--sw:"+rnd(-60,60)+"px;--rot:"+(big?rnd(-200,200):0)+"deg;animation-duration:"+rnd(3,5)+"s;animation-delay:"+rnd(0,.8)+"s";
    }};
    fx.style.setProperty("--flake", uri(svg(24,24,'<g stroke="#7FB0DC" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M12 5l-2.5-2M12 5l2.5-2M12 19l-2.5 2M12 19l2.5 2M5 9.5l-.5-3M5 9.5l-3 .5M19 14.5l.5 3M19 14.5l3-.5M5 14.5l-.5 3M5 14.5l-3-.5M19 9.5l.5-3M19 9.5l3 .5" stroke-width="1.5"/></g>')));
    ground.style.backgroundImage = uri(svg(300,34,
      '<path d="M0 34 L0 22 Q25 6 55 20 Q90 4 130 19 Q165 7 200 20 Q245 3 280 19 Q292 15 300 20 L300 34z" fill="#FFFFFF" stroke="#B9CFE3" stroke-width="1.5"/>'+
      '<path d="M0 34 L0 29 Q40 21 80 28 Q130 20 170 28 Q220 21 260 28 Q285 24 300 28 L300 34z" fill="#EAF2FA"/>'));
    ground.style.backgroundSize = "300px 34px";
  }
  else if(id==="halloween"){
    tileW = 220; tileH = 52;
    strip.style.backgroundImage = uri(svg(tileW,tileH,
      // spider on a thread
      '<line x1="40" y1="0" x2="40" y2="26" stroke="#555" stroke-width="1"/><circle cx="40" cy="31" r="5" fill="#1B1B1B"/><circle cx="40" cy="25" r="2.6" fill="#1B1B1B"/>'+
      '<g stroke="#1B1B1B" stroke-width="1.2" fill="none"><path d="M36 29 l-8 -4 l-3 6M36 32 l-8 2 l-2 6M44 29 l8 -4 l3 6M44 32 l8 2 l2 6"/></g>'+
      '<circle cx="39" cy="24.5" r=".8" fill="#FF5A1F"/><circle cx="41.2" cy="24.5" r=".8" fill="#FF5A1F"/>'+
      // hanging bat
      '<line x1="110" y1="0" x2="110" y2="6" stroke="#2B1B12" stroke-width="2"/>'+
      '<ellipse cx="110" cy="19" rx="5" ry="9" fill="#2B1B12"/><ellipse cx="103" cy="19" rx="4.5" ry="8" fill="#3B2A20"/><ellipse cx="117" cy="19" rx="4.5" ry="8" fill="#3B2A20"/>'+
      '<path d="M106 8 l-2 -5 l5 3z M114 8 l2 -5 l-5 3z" fill="#2B1B12"/><circle cx="108.5" cy="11" r="1" fill="#FFB347"/><circle cx="111.5" cy="11" r="1" fill="#FFB347"/>'+
      // dangling ghost
      '<line x1="175" y1="0" x2="175" y2="12" stroke="#777" stroke-width="1"/>'+
      '<path d="M165 42 V25 a10 10 0 0 1 20 0 V42 l-3.3 -3.5 -3.4 3.5 -3.3 -3.5 -3.4 3.5 -3.3 -3.5z" fill="#FFFFFF" stroke="#B8B8B8" stroke-width="1.2"/>'+
      '<ellipse cx="171" cy="27" rx="1.8" ry="2.6" fill="#222"/><ellipse cx="179" cy="27" rx="1.8" ry="2.6" fill="#222"/><ellipse cx="175" cy="33" rx="2.4" ry="3" fill="#222"/>'));
    strip.style.backgroundSize = tileW+"px "+tileH+"px"; tileH = 52;
    const bat1 = svg(34,20,'<path d="M17 10 C13 2 5 1 1 5 C5 6 6 9 8 12 C10 10 13 11 14 14 L17 11 L20 14 C21 11 24 10 26 12 C28 9 29 6 33 5 C29 1 21 2 17 10z" fill="#2B1B12"/><circle cx="15.5" cy="9" r=".9" fill="#FF8A2B"/><circle cx="18.5" cy="9" r=".9" fill="#FF8A2B"/>');
    const bat2 = svg(34,20,'<path d="M17 10 C14 12 8 16 1 13 C6 12 8 10 9 8 C11 9 13 8 14 6 L17 9 L20 6 C21 8 23 9 25 8 C26 10 28 12 33 13 C26 16 20 12 17 10z" fill="#2B1B12"/><circle cx="15.5" cy="9" r=".9" fill="#FF8A2B"/><circle cx="18.5" cy="9" r=".9" fill="#FF8A2B"/>');
    fx.style.setProperty("--b1", uri(bat1)); fx.style.setProperty("--b2", uri(bat2));
    particles = {n:5, mobile:3, make:(el,i)=>{
      const s = rnd(34,56);
      el.className = "hp bat";
      el.style.cssText = "top:"+rnd(8,60)+"%;width:"+s+"px;height:"+(s*0.6)+"px;animation-duration:"+rnd(14,26)+"s,.45s;animation-delay:-"+rnd(0,24)+"s,0s;--dy:"+rnd(30,110)+"px";
    }};
    ground.style.backgroundImage = uri(svg(300,44,
      pumpkin(34,32,11,true)+pumpkin(86,36,7,false,'#F08A24')+
      '<path d="M130 44 V24 a12 12 0 0 1 24 0 V44z" fill="#8E9299" stroke="#5E6168" stroke-width="1.5"/><path d="M142 19 v13 M137 24 h10" stroke="#5E6168" stroke-width="2"/>'+
      pumpkin(190,31,13,true)+
      '<path d="M236 44 V30 a9 9 0 0 1 18 0 V44z" fill="#A3A7AE" stroke="#5E6168" stroke-width="1.5"/><text x="245" y="38" font-size="7" text-anchor="middle" fill="#5E6168" font-family="serif">RIP</text>'+
      pumpkin(278,37,6,false,'#F08A24')));
    ground.style.backgroundSize = "300px 44px";
  }
  else if(id==="thanksgiving"){
    tileW = 160; tileH = 44;
    const cols = ["#D2691E","#A52A2A","#DAA520","#B8541A","#8B3A1A"];
    let inner = '<path d="M-2 5 Q20 12 40 5 T82 5 T122 5 T162 5" fill="none" stroke="#6B4423" stroke-width="3.5" stroke-linecap="round"/>';
    [[14,6,10],[36,8,-14],[58,4,18],[80,6,-8],[104,8,14],[126,5,-18],[148,7,8]].forEach((p,i)=>{ inner += leaf(p[0],p[1],p[2]+180*0,cols[i%5],0.8+((i%3)*0.18)); });
    inner += '<g><circle cx="48" cy="20" r="0" /></g>';
    strip.style.backgroundImage = uri(svg(tileW,tileH,inner));
    strip.style.backgroundSize = tileW+"px "+tileH+"px";
    particles = {n:24, mobile:14, make:(el,i)=>{
      const s = rnd(16,28), c = i%4;
      el.className = "hp leaf l"+c;
      el.style.cssText = "left:"+rnd(0,100)+"%;width:"+s+"px;height:"+s+"px;--sw:"+rnd(-140,140)+"px;--rot:"+rnd(300,900)+"deg;animation-duration:"+rnd(10,19)+"s;animation-delay:-"+rnd(0,19)+"s";
    }};
    ["#D2691E","#A52A2A","#DAA520","#B8541A"].forEach((c,i)=>fx.style.setProperty("--leaf"+i, uri(svg(24,24,'<g transform="translate(12 2) scale(.85)"><path d="M0 0 C8 -2 14 6 0 20 C-14 6 -8 -2 0 0z" fill="'+c+'"/><path d="M0 1 L0 19 M0 8 l-4 -3 M0 12 l4 -3" stroke="rgba(0,0,0,.3)" stroke-width="1" fill="none"/></g>'))));
    ground.style.backgroundImage = uri(svg(300,40,
      pumpkin(30,30,12,false,'#E8821E')+pumpkin(70,34,8,false,'#C9661A')+
      // corn
      '<g><path d="M120 40 Q113 24 120 8 Q127 24 120 40z" fill="#E7B93C" stroke="#B4881C" stroke-width="1"/><path d="M120 38 Q104 30 108 14 Q116 24 120 38z M120 38 Q136 30 132 14 Q124 24 120 38z" fill="#6F8F3A"/><path d="M115 20 h10 M114 26 h12 M115 32 h10" stroke="#B4881C" stroke-width="1"/></g>'+
      pumpkin(170,31,11,false,'#D9731A')+
      leaf(205,40,-70,"#A52A2A",0.9)+leaf(222,40,-110,"#DAA520",0.8)+leaf(240,40,-80,"#D2691E",0.9)+
      pumpkin(272,35,9,false,'#E8821E')));
    ground.style.backgroundSize = "300px 40px";
  }
  else if(id==="newyear"){
    tileW = 120; tileH = 44;
    const w = tileW, cols = ["#1E2A44","#D4AF37","#C0C5CE","#B8913A"];
    let inner = '<path d="M-2 4 Q60 22 122 4" fill="none" stroke="#7A7F8C" stroke-width="1.6"/>';
    for(let k=0;k<4;k++){
      const x0 = 6+k*29, x1 = x0+22, ym = (x)=>quadY(x,w,4,9);
      inner += '<path d="M'+x0+' '+ym(x0)+' L'+x1+' '+ym(x1)+' L'+((x0+x1)/2)+' '+(ym((x0+x1)/2)+24)+'z" fill="'+cols[k]+'" stroke="rgba(0,0,0,.25)" stroke-width="1"/>';
    }
    strip.style.backgroundImage = uri(svg(tileW,tileH,inner));
    strip.style.backgroundSize = tileW+"px "+tileH+"px";
    bulbs = ()=>{
      strip.querySelectorAll(".hbulb").forEach(n=>n.remove());
      const n = Math.min(40, Math.ceil(Math.max(innerWidth, 400)/70));
      for(let k=0;k<n;k++){
        const b = document.createElement("i"); b.className = "hbulb star";
        b.style.cssText = "left:"+rnd(0,Math.max(innerWidth,400))+"px;top:"+rnd(2,34)+"px;animation-delay:-"+rnd(0,3)+"s;--sz:"+rnd(7,13)+"px";
        strip.appendChild(b);
      }
    };
    const cc = ["#D4AF37","#1E2A44","#C0C5CE","#E5484D","#F2D675","#3B5BA9"];
    particles = {n:55, mobile:30, make:(el,i)=>{
      const w = rnd(5,9);
      el.className = "hp conf";
      el.style.cssText = "left:"+rnd(0,100)+"%;width:"+w+"px;height:"+(w*1.7)+"px;background:"+cc[i%cc.length]+";--sw:"+rnd(-90,90)+"px;--rot:"+rnd(400,1100)+"deg;animation-duration:"+rnd(6,13)+"s;animation-delay:-"+rnd(0,13)+"s";
    }};
    ground.style.display = "none";
  }

  bar.insertAdjacentElement("afterend", strip);
  strip.style.height = tileH+"px";
  if(bulbs){ bulbs(); let rt; window.addEventListener("resize", ()=>{ clearTimeout(rt); rt = setTimeout(bulbs, 200); }); }
  const fill = ()=>{
    const mobile = innerWidth < 760, n = mobile ? particles.mobile : particles.n;
    fx.innerHTML = "";
    for(let i=0;i<n;i++){ const el = document.createElement("span"); particles.make(el,i); fx.appendChild(el); }
  };
  if(particles) fill();
  document.body.appendChild(fx);
  if(particles && id==="christmas"){
    // snow falls for 2.5 seconds each time a page loads (including in-site page changes), fading out over the last half second
    const burst = ()=>{
      clearTimeout(fx._t1); clearTimeout(fx._t2);
      fill(); fx.style.transition = "none"; fx.style.opacity = 1; fx.style.display = "";
      fx._t1 = setTimeout(()=>{ fx.style.transition = "opacity .5s"; fx.style.opacity = 0; }, 2000);
      fx._t2 = setTimeout(()=>{ fx.style.display = "none"; fx.innerHTML = ""; }, 2500);
    };
    burst(); window.addEventListener("hashchange", burst);
  }
  document.body.appendChild(ground);
}

