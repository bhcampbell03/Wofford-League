/* ============ PAGE: GAMES ============ */
/* Mini-games built from the league's own data plus three arcade games.
   Everything runs in the browser; scores and streaks are saved per device
   in localStorage (wrapped in try/catch, so the page works without it). */
const GM = {};
GM.store = {
  get(k, d){ try{ const v = localStorage.getItem('wl_games_'+k); return v==null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('wl_games_'+k, JSON.stringify(v)); }catch(e){} }
};
GM._r = null; // when set, GM.rnd draws from this seeded generator so every player gets the same content
GM.rnd = n=>Math.floor((GM._r?GM._r():Math.random())*n);
GM.withSeed = (key, fn)=>{ GM._r = GM.mkrng(key+'-'+GM.dayKey()); try{ return fn(); } finally{ GM._r = null; } };
GM.pick = a=>a[GM.rnd(a.length)];
GM.shuffle = a=>{ a = a.slice(); for(let i=a.length-1;i>0;i--){ const j = GM.rnd(i+1); [a[i],a[j]] = [a[j],a[i]]; } return a; };
GM.owners = ()=>allOwnerIdsSorted().filter(id=>id!=="rm2");
GM.name = id=>currentTeamName(id);
GM.esc = s=>String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
GM.f1 = v=>(Math.round(v*10)/10).toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:1});
GM.f2 = v=>(Math.round(v*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
GM.initials = id=>{
  const n = GM.name(id).replace(/[^A-Za-z0-9 ]/g,'').trim().split(/\s+/);
  return ((n[0]||'?')[0] + ((n[1]||'')[0]||(n[0]||'  ')[1]||'')).toUpperCase();
};
GM.stopFns = [];
GM.stopAll = ()=>{ GM.stopFns.forEach(f=>{ try{ f(); }catch(e){} }); GM.stopFns = []; };

/* ---------- data helpers ---------- */
GM.seasonRows = ()=>{
  const rows = [];
  Object.keys(SEASONS).forEach(y=>SEASONS[y].forEach(t=>{
    if(t.owner==="rm2") return;
    rows.push({y:+y, owner:t.owner, team:t.team, w:t.w, l:t.l, pf:t.pf, pa:t.pa, rank:t.rank, games:t.w+t.l});
  }));
  return rows;
};
GM.careers = ()=>{
  const c = {};
  GM.seasonRows().forEach(r=>{
    const o = c[r.owner] = c[r.owner] || {owner:r.owner, w:0, l:0, pf:0, pa:0, games:0, titles:0, seasons:0, best:99, worst:0, bestY:0, worstY:0};
    o.w += r.w; o.l += r.l; o.pf += r.pf; o.pa += r.pa; o.games += r.games; o.seasons++;
    if(r.rank===1) o.titles++;
    if(r.rank<o.best){ o.best = r.rank; o.bestY = r.y; }
    if(r.rank>o.worst){ o.worst = r.rank; o.worstY = r.y; }
  });
  return c;
};
// every regular-season and playoff game, owners resolved, Methot's games left out
GM.allGames = ()=>{
  const out = [];
  Object.keys(MATCHUPS).forEach(y=>{
    (MATCHUPS[y]||[]).forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>{
      const a = ownerForTeam(+y,tA), b = ownerForTeam(+y,tB);
      if(!a || !b || a==="rm2" || b==="rm2") return;
      out.push({y:+y, w:wk.w, playoff:!!wk.playoff, a, sa:sA, b, sb:sB});
    }));
  });
  return out;
};
GM.weeklyScores = ()=>{
  const out = [];
  GM.allGames().forEach(g=>{ out.push({owner:g.a, s:g.sa, y:g.y, w:g.w}); out.push({owner:g.b, s:g.sb, y:g.y, w:g.w}); });
  return out;
};
GM.curRows = ()=>computeCurrentStandings(2026).filter(r=>r.owner!=="rm2");

/* ---------- shell: tiles + stage ---------- */
const GM_LIST = [
  {id:'wordle', title:'Owner Wordle', tag:'Daily', daily:true, desc:'Find the mystery team in five guesses. Tiles compare this season’s rank, wins, scoring and best week.'},
  {id:'orderit',title:'Order It', tag:'Daily', daily:true, desc:'Put five teams in order on a hidden stat. Three tries, and green squares show what you got right.'},
  {id:'grid',   title:'Immaculate Grid', tag:'Daily', daily:true, desc:'Name a player who fits both the team and the clue for each of nine squares. Nine guesses.'},
  {id:'pulse',  title:'Pulse Check', tag:'Daily', daily:true, desc:'A player\u2019s weekly scoring shows as a bar chart. Name him in five guesses.'},
  {id:'draft',  title:'Draft Day Time Machine', tag:'Daily', daily:true, desc:'You get a round, a pick and the drafting team. Name the player who went there.'},
  {id:'upset',  title:'Call the Upset', tag:'Daily', daily:true, desc:'Pick the winner of five real past matchups, using each team\u2019s record and scoring going in.'},
  {id:'trade',  title:'Trade Verdict', tag:'Daily', daily:true, desc:'Three real league trades. Say who came out ahead, then see who actually did.'},
  {id:'dhol',   title:'Daily Higher or Lower', tag:'Daily', daily:true, desc:'The same chain of team seasons for everyone. Ten guesses, and one miss ends it.'},
  {id:'kicker', title:'Field Goal Kicker', tag:'Arcade', arcade:true, desc:'Time the power and aim meters. Five kicks, longer each time, with a crosswind.'},
  {id:'dash',   title:'Gridiron Dash',   tag:'Arcade', arcade:true, desc:'Dodge the other eleven teams and grab footballs. Steer with arrows, swipes or taps.'},
  {id:'passer', title:'Pocket Passer',   tag:'Arcade', arcade:true, desc:'Lead your receivers and avoid the defenders. Eight throws to rack up yards.'},
  {id:'trivia', title:'League Trivia',   tag:'10 questions',     desc:'Champions, last places, record scores and more, generated from the league history.'},
  {id:'owner',  title:'Guess the Owner', tag:'5 rounds',         desc:'Clues about a mystery team appear one at a time. Fewer clues means more points.'},
  {id:'rank',   title:'Blind Ranking',   tag:'3 rounds',         desc:'Rank five teams from highest to lowest on a hidden stat.'}
];
let _gmSel = null;

function pageGames(){
  GM.stopAll();
  const tileHtml = g=>`<button type="button" class="gm-tile${_gmSel===g.id?' active':''}" data-game="${g.id}">
        <span class="gm-tile-tag">${g.tag}</span><span class="gm-tile-title">${g.title}</span><span class="gm-tile-desc">${g.desc}</span>
        <span class="gm-tile-best" data-best="${g.id}"></span></button>`;
  return `
    <div class="section-title">${iconSvg('star')}Games <span class="sub">daily puzzles, arcade games and league trivia</span></div>
    <p class="gm-status"><span id="gmWho">${GM.whoText()}</span> <button type="button" class="gm-link" id="gmLogout" ${GM.identity()?'':'hidden'}>Log out</button> <span id="gmStatus"></span></p>
    <h4 class="gm-sub">Daily puzzles <span>one attempt per day &middot; same puzzle for everyone</span></h4>
    <div class="gm-grid" id="gmGrid">
      ${GM_LIST.filter(g=>g.daily).map(tileHtml).join('')}
    </div>
    <h4 class="gm-sub">Arcade <span>one run per day &middot; same course for everyone</span></h4>
    <div class="gm-grid" id="gmGrid3">
      ${GM_LIST.filter(g=>g.arcade).map(tileHtml).join('')}
    </div>
    <h4 class="gm-sub">Trivia and rankings <span>one attempt per day &middot; same questions for everyone</span></h4>
    <div class="gm-grid" id="gmGrid2">
      ${GM_LIST.filter(g=>!g.daily && !g.arcade).map(tileHtml).join('')}
    </div>
    <div class="gm-stage card" id="gmStage" ${_gmSel?'':'hidden'}></div>
    <div class="gm-stage card" id="gmBoard"></div>
    <p class="note">${GM.api?'Scores post to the shared league leaderboard under the team tied to your login. Streaks stay in this browser.':'Scores and streaks are stored in this browser only.'} History-based games leave out Team Methot, like the rest of the analytics.</p>`;
}

function gamesInit(){
  const grid = document.getElementById('gmGrid');
  if(!grid) return;
  { const idn = GM.identity(); if(idn) GM.cur = idn.owner; const lo = document.getElementById('gmLogout'); if(lo) lo.onclick = ()=>{ GM.store.set('identity', null); GM.cur = null; GM.stopAll(); _gmSel = null; const st = document.getElementById('gmStage'); if(st){ st.hidden = true; st.innerHTML = ''; } GM.refreshWho(); GM.refreshBest(); }; }
  GM.refreshBest();
  GM.initBoard();
  document.querySelectorAll('.gm-tile').forEach(b=>b.addEventListener('click', ()=>gmOpen(b.dataset.game, true)));
  if(_gmSel && GM.cur) gmOpen(_gmSel, false, true); else _gmSel = null;
}
GM.cur = null; // the team playing right now, chosen at the start of every game
function gmRun(id, stage){
  const g = GM_LIST.find(x=>x.id===id);
  if(!g.daily){
    const a = GM.attempt(id);
    if(a){ GM.usedPanel(stage, id, a); return; }
  }
  const fn = {trivia:gmTrivia, wordle:gmWordle, orderit:gmOrderIt, grid:gmImmaculate, pulse:gmPulse, draft:gmDraftDay, upset:gmUpset, trade:gmTradeVerdict, dhol:gmDailyHol, owner:gmGuessOwner, rank:gmBlindRank, kicker:gmKicker, dash:gmDash, passer:gmPasser}[id];
  stage.innerHTML = '';
  try{ fn(stage); }catch(e){ stage.innerHTML = '<p class="note">This game hit an error: '+GM.esc(e.message)+'</p>'; }
}
function gmOpen(id, scroll, skipPrompt){
  GM.stopAll();
  _gmSel = id;
  const stage = document.getElementById('gmStage');
  document.querySelectorAll('.gm-tile').forEach(t=>t.classList.toggle('active', t.dataset.game===id));
  stage.hidden = false;
  if(skipPrompt && GM.cur) gmRun(id, stage);
  else gmPrompt(id, stage);
  if(scroll) stage.scrollIntoView({block:'start', behavior:'smooth'});
}
function gmPrompt(id, stage){
  const g = GM_LIST.find(x=>x.id===id), idn = GM.identity();
  if(idn){ GM.cur = idn.owner; gmRun(id, stage); return; }   // team is locked once claimed
  GM.loginFlow(stage, g, ()=>{ GM.refreshBest(); GM.refreshWho(); gmRun(id, stage); });
}
GM.refreshBest = ()=>{
  document.querySelectorAll('[data-best]').forEach(el=>{
    const g = GM_LIST.find(x=>x.id===el.dataset.best); if(!g) return;
    if(g.daily){ el.textContent = GM.dailyBadge(g.id); return; }
    const a = GM.attempt(g.id);
    el.textContent = a ? 'Played today: '+a.score : (GM.prog(g.id) ? 'In progress \u2013 pick up where you left off' : 'Play today');
  });
};

/* ============ 2. LEAGUE TRIVIA ============ */
GM.triviaBank = ()=>{
  const rows = GM.seasonRows(), careers = GM.careers(), years = Object.keys(SEASONS).map(Number).sort();
  const qs = [];
  const opts = (correct, pool, n)=>{
    const d = GM.shuffle(pool.filter(x=>x!==correct)).slice(0, (n||4)-1);
    const all = GM.shuffle([correct, ...d]);
    return {options: all, answer: all.indexOf(correct)};
  };
  years.forEach(y=>{
    const yr = rows.filter(r=>r.y===y), teamNames = yr.map(r=>r.team);
    const champ = yr.find(r=>r.rank===1);
    if(champ) qs.push({q:`Which team won the ${y} championship?`, ...opts(champ.team, teamNames), note:`${champ.team} finished ${champ.w}-${champ.l} and won the ${y} title.`});
    const last = seasonLoser(y);
    if(last && last.owner!=="rm2") qs.push({q:`Which team had the worst regular-season record in ${y}?`, ...opts(last.team, teamNames), note:`${last.team} went ${last.w}-${last.l}.`});
    const topPf = yr.slice().sort((a,b)=>b.pf-a.pf)[0];
    qs.push({q:`Which team scored the most points in the ${y} regular season?`, ...opts(topPf.team, teamNames), note:`${topPf.team} scored ${GM.f1(topPf.pf)}.`});
    const topW = yr.slice().sort((a,b)=>(b.w-a.w)||(b.pf-a.pf))[0];
    qs.push({q:`Which team had the best regular-season record in ${y}?`, ...opts(topW.team, teamNames), note:`${topW.team} went ${topW.w}-${topW.l}.`});
    const lowPa = yr.slice().sort((a,b)=>a.pa-b.pa)[0];
    qs.push({q:`Which team gave up the fewest points in ${y}?`, ...opts(lowPa.team, teamNames), note:`${lowPa.team} allowed ${GM.f1(lowPa.pa)}.`});
  });
  // titles
  const champIds = [...new Set(rows.filter(r=>r.rank===1).map(r=>r.owner))];
  const nonChamps = GM.owners().filter(id=>!champIds.includes(id));
  if(champIds.length>=3 && nonChamps.length){
    const nc = GM.pick(nonChamps);
    const three = GM.shuffle(champIds).slice(0,3).map(GM.name);
    const all = GM.shuffle([GM.name(nc), ...three]);
    qs.push({q:'Which of these teams has never won a league title?', options:all, answer:all.indexOf(GM.name(nc)), note:`${GM.name(nc)} has not won a title (2022–2025).`});
  }
  rows.filter(r=>r.rank===1).forEach(r=>{
    const yrs = years.map(String);
    qs.push({q:`In which season did ${r.team} win the title?`, ...opts(String(r.y), yrs), note:`${r.team} won it all in ${r.y}.`});
  });
  // career leaders
  const cs = Object.values(careers);
  const best = (f)=>cs.slice().sort((a,b)=>f(b)-f(a));
  const byPf = best(c=>c.pf), byW = best(c=>c.w), byPpg = best(c=>c.pf/c.games), byPa = best(c=>-c.pa);
  const names = cs.map(c=>GM.name(c.owner));
  qs.push({q:'Who has scored the most total points since 2022?', ...opts(GM.name(byPf[0].owner), names), note:`${GM.name(byPf[0].owner)} has ${Math.round(byPf[0].pf).toLocaleString()}.`});
  if(byW[0].w > byW[1].w) qs.push({q:'Who has the most regular-season wins since 2022?', ...opts(GM.name(byW[0].owner), names), note:`${GM.name(byW[0].owner)} has ${byW[0].w}.`});
  qs.push({q:'Who has the best points-per-game average since 2022?', ...opts(GM.name(byPpg[0].owner), names), note:`${GM.name(byPpg[0].owner)} averages ${GM.f1(byPpg[0].pf/byPpg[0].games)}.`});
  qs.push({q:'Which team has allowed the fewest total points since 2022?', ...opts(GM.name(byPa[0].owner), names), note:`${GM.name(byPa[0].owner)} has allowed ${Math.round(byPa[0].pa).toLocaleString()}.`});
  // single-game records
  const all = GM.allGames();
  const hi = all.flatMap(g=>[{o:g.a,s:g.sa,g},{o:g.b,s:g.sb,g}]).sort((a,b)=>b.s-a.s)[0];
  const lo = all.flatMap(g=>[{o:g.a,s:g.sa,g},{o:g.b,s:g.sb,g}]).sort((a,b)=>a.s-b.s)[0];
  const numOpts = (v, step)=>{ const set = new Set([v]); while(set.size<4){ set.add(Math.round((v + (GM.rnd(7)-3)*step)*100)/100); } const arr = GM.shuffle([...set]); return {options:arr.map(GM.f2), answer:arr.indexOf(v)}; };
  qs.push({q:'What is the highest single-game score in league history (2022 onward)?', ...numOpts(hi.s, 4), note:`${GM.name(hi.o)} scored ${GM.f2(hi.s)} in Week ${hi.g.w}, ${hi.g.y}.`});
  qs.push({q:`Who scored the highest single-game total of ${GM.f2(hi.s)}?`, ...opts(GM.name(hi.o), names), note:`${GM.name(hi.o)}, Week ${hi.g.w} of ${hi.g.y}.`});
  qs.push({q:'What is the lowest single-game score in league history (2022 onward)?', ...numOpts(lo.s, 4), note:`${GM.name(lo.o)} scored ${GM.f2(lo.s)} in Week ${lo.g.w}, ${lo.g.y}.`});
  const blow = all.slice().sort((a,b)=>Math.abs(b.sa-b.sb)-Math.abs(a.sa-a.sb))[0];
  qs.push({q:'What is the biggest margin of victory in league history?', ...numOpts(Math.abs(blow.sa-blow.sb), 4), note:`Week ${blow.w} of ${blow.y}: ${GM.name(blow.sa>blow.sb?blow.a:blow.b)} won by ${GM.f2(Math.abs(blow.sa-blow.sb))}.`});
  const close = all.slice().sort((a,b)=>Math.abs(a.sa-a.sb)-Math.abs(b.sa-b.sb))[0];
  qs.push({q:'What is the closest game ever played, by points?', ...numOpts(Math.abs(close.sa-close.sb), 1.5), note:`Week ${close.w} of ${close.y}, decided by ${GM.f2(Math.abs(close.sa-close.sb))}.`});
  // this season
  try{
    const cur = GM.curRows();
    if(cur.length>5){
      const topPpg = cur.slice().sort((a,b)=>b.pf/b.games-a.pf/a.games)[0];
      qs.push({q:'Who leads the league in points per game so far in 2026?', ...opts(GM.name(topPpg.owner), cur.map(r=>GM.name(r.owner))), note:`${GM.name(topPpg.owner)} is averaging ${GM.f1(topPpg.pf/topPpg.games)}.`});
      const topW = cur.slice().sort((a,b)=>(b.w-a.w)||(b.pf-a.pf))[0];
      qs.push({q:'Who has the best record in the league so far in 2026?', ...opts(GM.name(topW.owner), cur.map(r=>GM.name(r.owner))), note:`${GM.name(topW.owner)} is ${topW.w}-${topW.l}.`});
    }
  }catch(e){}
  return qs;
};
function gmTrivia(el){
  let qs = GM.withSeed('trivia', ()=>GM.shuffle(GM.triviaBank()).slice(0,10)), i = 0, score = 0, answered = false;
  const prog = GM.prog('trivia') || {a:[]};
  i = prog.a.length; score = prog.a.filter((k,x)=>qs[x] && k===qs[x].answer).length;
  const render = ()=>{
    if(i>=qs.length){
      const best = GM.store.get('trivia_best', null);
      if(best==null || score>best){ GM.store.set('trivia_best', score); GM.refreshBest(); }
      GM.finishAttempt('trivia', score);
      el.innerHTML = `<div class="gm-head"><h3>League Trivia</h3></div>
        <p class="gm-final">${score}<span>/10</span></p><p class="gm-prompt">${score>=9?'League historian.':score>=7?'You know this league.':score>=4?'Decent. Some gaps.':'Time to read the History tab.'}</p>
        <p class="note">That was today\u2019s attempt. A new set of questions unlocks tomorrow.</p>`;
      return;
    }
    const q = qs[i];
    el.innerHTML = `<div class="gm-head"><h3>League Trivia</h3><span class="gm-hud-inline">Question ${i+1} of 10 &middot; Score ${score}</span></div>
      <p class="gm-prompt big">${GM.esc(q.q)}</p>
      <div class="gm-opts">${q.options.map((o,k)=>`<button class="gm-opt" data-k="${k}">${GM.esc(o)}</button>`).join('')}</div>
      <div id="trFeedback"></div>`;
    answered = false;
    el.querySelectorAll('.gm-opt').forEach(b=>b.onclick = ()=>{
      if(answered) return; answered = true;
      const k = +b.dataset.k, ok = k===q.answer;
      if(ok) score++;
      prog.a.push(k); GM.setProg('trivia', prog);
      el.querySelectorAll('.gm-opt').forEach(x=>{ x.disabled = true; if(+x.dataset.k===q.answer) x.classList.add('good'); });
      if(!ok) b.classList.add('bad');
      el.querySelector('#trFeedback').innerHTML = `<p class="gm-result ${ok?'good':'bad'}">${ok?'Correct.':'Not quite.'} ${GM.esc(q.note||'')}</p><button class="gm-btn" id="trNext">${i===qs.length-1?'See score':'Next'}</button>`;
      el.querySelector('#trNext').onclick = ()=>{ i++; render(); };
    });
  };
  render();
}

/* ============ 4. GUESS THE OWNER ============ */
GM.ownerClues = id=>{
  const c = GM.careers()[id], clues = [];
  const rows = GM.seasonRows().filter(r=>r.owner===id);
  const wk = GM.weeklyScores().filter(x=>x.owner===id).sort((a,b)=>b.s-a.s);
  const names = [...new Set(rows.map(r=>r.team))];
  clues.push(c.titles ? `Has won ${c.titles} league title${c.titles>1?'s':''} since 2022.` : 'Has not won a league title since 2022.');
  clues.push(`Averages ${GM.f1(c.pf/c.games)} points per game across ${c.seasons} seasons (2022–2025).`);
  clues.push(`Career regular-season record since 2022: ${c.w}-${c.l}.`);
  clues.push(`Best finish: ${ordinal(c.best)} place in ${c.bestY}. Worst finish: ${ordinal(c.worst)} in ${c.worstY}.`);
  clues.push(`Highest single-game score: ${GM.f2(wk[0].s)} (Week ${wk[0].w}, ${wk[0].y}). Lowest: ${GM.f2(wk[wk.length-1].s)}.`);
  const cur = GM.curRows().find(r=>r.owner===id);
  const last = names[names.length-1];
  clues.push((cur?`Is ${cur.w}-${cur.l} in 2026. `:'')+`Current team name starts with "${last[0]}" and has ${last.replace(/[^A-Za-z0-9]/g,'').length} letters or digits.`);
  return clues;
};
function ordinal(n){ const s = ['th','st','nd','rd'], v = n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
function gmGuessOwner(el){
  const ids = GM.withSeed('owner', ()=>GM.shuffle(GM.owners().filter(id=>GM.careers()[id])).slice(0,5));
  let round = 0, total = 0, shown = 1, wrong = new Set(), done = false;
  { const pr = GM.prog('owner'); if(pr){ round = pr.round; total = pr.total; shown = pr.shown; wrong = new Set(pr.wrong); done = pr.done; } }
  const save = ()=>GM.setProg('owner', {round, total, shown, wrong:[...wrong], done});
  const render = ()=>{
    save();
    if(round>=ids.length){
      const best = GM.store.get('owner_best', null);
      if(best==null || total>best){ GM.store.set('owner_best', total); GM.refreshBest(); }
      GM.finishAttempt('owner', total);
      el.innerHTML = `<div class="gm-head"><h3>Guess the Owner</h3></div><p class="gm-final">${total}<span>/30</span></p>
        <p class="gm-prompt">${total>=24?'You know these teams cold.':total>=14?'Solid.':'Study the standings.'}</p><p class="note">That was today\u2019s attempt. New mystery teams unlock tomorrow.</p>`;
      return;
    }
    const id = ids[round], clues = GM.ownerClues(id);
    el.innerHTML = `<div class="gm-head"><h3>Guess the Owner</h3><span class="gm-hud-inline">Round ${round+1} of 5 &middot; Score ${total}</span></div>
      <p class="gm-prompt">Worth <b>${7-shown}</b> point${7-shown===1?'':'s'} right now. A wrong guess reveals the next clue.</p>
      <ol class="gm-clues">${clues.slice(0,shown).map(x=>`<li>${GM.esc(x)}</li>`).join('')}</ol>
      <div class="gm-opts cols">${GM.owners().map(o=>`<button class="gm-opt" data-o="${o}" ${wrong.has(o)||done?'disabled':''}>${GM.esc(GM.name(o))}</button>`).join('')}</div>
      <div id="goFeedback"></div>`;
    el.querySelectorAll('.gm-opt').forEach(b=>b.onclick = ()=>{
      const o = b.dataset.o;
      if(o===id){
        const pts = 7-shown; total += pts; done = true; save();
        el.querySelectorAll('.gm-opt').forEach(x=>{ x.disabled = true; if(x.dataset.o===id) x.classList.add('good'); });
        el.querySelector('#goFeedback').innerHTML = `<p class="gm-result good">Correct: ${GM.esc(GM.name(id))}. +${pts} points.</p><button class="gm-btn" id="goNext">Next</button>`;
        el.querySelector('#goNext').onclick = ()=>{ round++; shown = 1; wrong = new Set(); done = false; render(); };
      } else {
        wrong.add(o);
        if(shown>=clues.length){
          done = true; save();
          el.querySelectorAll('.gm-opt').forEach(x=>{ x.disabled = true; if(x.dataset.o===id) x.classList.add('good'); });
          el.querySelector('#goFeedback').innerHTML = `<p class="gm-result bad">Out of clues. It was ${GM.esc(GM.name(id))}.</p><button class="gm-btn" id="goNext">Next</button>`;
          el.querySelector('#goNext').onclick = ()=>{ round++; shown = 1; wrong = new Set(); done = false; render(); };
        } else { shown++; render(); }
      }
    });
  };
  render();
}

/* ============ 5. BLIND RANKING ============ */
GM.rankMetrics = ()=>{
  const m = [], rows = GM.seasonRows(), careers = Object.values(GM.careers());
  const years = [...new Set(rows.map(r=>r.y))];
  years.forEach(y=>{
    const yr = rows.filter(r=>r.y===y);
    m.push({q:`points scored in the ${y} regular season`, items:yr.map(r=>({label:r.team, v:r.pf})), fmt:GM.f1});
    m.push({q:`points against in ${y} (most first)`, items:yr.map(r=>({label:r.team, v:r.pa})), fmt:GM.f1});
    m.push({q:`regular-season wins in ${y}`, items:yr.map(r=>({label:r.team, v:r.w+r.pf/1e5})), fmt:v=>String(Math.floor(v)), tieOk:true});
  });
  m.push({q:'career points scored since 2022', items:careers.map(c=>({label:GM.name(c.owner), v:c.pf})), fmt:v=>Math.round(v).toLocaleString()});
  m.push({q:'career points per game since 2022', items:careers.map(c=>({label:GM.name(c.owner), v:c.pf/c.games})), fmt:GM.f1});
  m.push({q:'career wins since 2022', items:careers.map(c=>({label:GM.name(c.owner), v:c.w+c.pf/1e6})), fmt:v=>String(Math.floor(v)), tieOk:true});
  const best = {}; GM.weeklyScores().forEach(x=>{ if(!best[x.owner] || x.s>best[x.owner]) best[x.owner] = x.s; });
  m.push({q:'highest single-game score ever', items:Object.keys(best).map(o=>({label:GM.name(o), v:best[o]})), fmt:GM.f2});
  const cur = GM.curRows();
  if(cur.length>=8) m.push({q:'points per game so far in 2026', items:cur.map(r=>({label:GM.name(r.owner), v:r.pf/r.games})), fmt:GM.f1});
  return m;
};
function gmBlindRank(el){
  const metrics = GM.withSeed('rank', ()=>{ const ms = GM.shuffle(GM.rankMetrics()).slice(0,3); ms.forEach(m=>{ m.five = GM.shuffle(m.items).slice(0,5); }); return ms; });
  let round = 0, total = 0, restoredOrder = null;
  { const pr = GM.prog('rank'); if(pr){ total = pr.total; const ord = pr.order||[]; round = ord.length>=5 ? pr.round+1 : pr.round; restoredOrder = ord.length>=5 ? null : ord; } }
  const render = ()=>{
    if(round>=metrics.length){
      const best = GM.store.get('rank_best', null);
      if(best==null || total>best){ GM.store.set('rank_best', total); GM.refreshBest(); }
      GM.finishAttempt('rank', total);
      el.innerHTML = `<div class="gm-head"><h3>Blind Ranking</h3></div><p class="gm-final">${total}<span>/30</span></p><p class="gm-prompt">${total>=26?'Nearly perfect.':total>=18?'Good read on the league.':'Rough day.'}</p><p class="note">That was today\u2019s attempt. New rounds unlock tomorrow.</p>`;
      return;
    }
    const m = metrics[round];
    const five = m.five;
    let order = restoredOrder ? restoredOrder.slice() : [];
    restoredOrder = null;
    const paint = (revealed)=>{
      GM.setProg('rank', {round, total, order:order.slice()});
      el.innerHTML = `<div class="gm-head"><h3>Blind Ranking</h3><span class="gm-hud-inline">Round ${round+1} of 3 &middot; Score ${total}</span></div>
        <p class="gm-prompt">Tap the teams in order from <b>most</b> to <b>least</b>: ${GM.esc(m.q)}.</p>
        <div class="gm-opts">${five.map((t,i)=>{ const pos = order.indexOf(i); return `<button class="gm-opt${pos>=0?' picked':''}" data-i="${i}" ${revealed?'disabled':''}>${pos>=0?`<b class="gm-badge">${pos+1}</b>`:''}${GM.esc(t.label)}${revealed?`<span class="gm-val">${m.fmt(t.v)}</span>`:''}</button>`; }).join('')}</div>
        <div id="brFeedback"></div>
        ${revealed?'':`<div class="gm-actions"><button class="gm-btn small" id="brReset">Reset</button></div>`}`;
      if(revealed) return;
      el.querySelectorAll('.gm-opt').forEach(b=>b.onclick = ()=>{
        const i = +b.dataset.i; if(order.includes(i)) return; order.push(i);
        if(order.length<five.length){ paint(false); return; }
        // score: 10 pairs; each correctly ordered pair is 1 point (ties count as correct)
        let pts = 0; for(let a=0;a<5;a++) for(let b2=a+1;b2<5;b2++) if(five[order[a]].v >= five[order[b2]].v) pts++;
        total += pts;
        const truth = five.map((t,idx)=>idx).sort((a,b)=>five[b].v-five[a].v);
        paint(true);
        const exact = order.filter((o,p)=>o===truth[p]).length;
        el.querySelector('#brFeedback').innerHTML = `<p class="gm-result ${pts>=9?'good':pts>=6?'':'bad'}">${pts}/10 pairs in the right order, ${exact} in the exact spot. Correct order: ${truth.map(i=>GM.esc(five[i].label)).join(' &gt; ')}.</p><button class="gm-btn" id="brNext">${round===metrics.length-1?'See score':'Next round'}</button>`;
        el.querySelector('#brNext').onclick = ()=>{ round++; render(); };
      });
      const rs = el.querySelector('#brReset'); if(rs) rs.onclick = ()=>{ order = []; paint(false); };
    };
    paint(false);
  };
  render();
}

/* ============ ARCADE: shared canvas helpers ============ */
GM.arcadeShell = (el, title, extraControls)=>{
  const owners = GM.owners();
  const me = GM.cur || GM.me() || owners[0];
  el.innerHTML = `<div class="gm-head"><h3>${title}</h3>
      <div class="gm-controls"><span class="gm-lab">Playing as ${GM.esc(GM.name(me))}</span>${extraControls||''}</div></div>
    <div class="gm-hud" id="arcHud"></div>
    <div class="gm-canvas-wrap"><canvas id="arcCanvas"></canvas><div class="gm-overlay" id="arcOverlay"></div></div>
    <p class="note" id="arcHelp"></p>`;
  const canvas = el.querySelector('#arcCanvas');
  const wrap = el.querySelector('.gm-canvas-wrap');
  const W = Math.min(520, Math.max(260, (el.clientWidth||520)-34)), H = Math.round(W*1.25);
  const dpr = window.devicePixelRatio||1;
  canvas.width = W*dpr; canvas.height = H*dpr; canvas.style.width = W+'px'; canvas.style.height = H+'px';
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const api = {el, canvas, ctx, W, H, wrap, me, hud:el.querySelector('#arcHud'), overlay:el.querySelector('#arcOverlay'), help:el.querySelector('#arcHelp')};
  return api;
};
GM.field = (ctx, W, H, offset)=>{
  ctx.fillStyle = '#2f6b3a'; ctx.fillRect(0,0,W,H);
  for(let y=-40+((offset||0)%80); y<H; y+=80){ ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(0,y,W,40); }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for(let y=((offset||0)%80); y<H; y+=80){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
};
GM.badge = (ctx, id, x, y, r)=>{
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle = ownerColor(id); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(r*0.85)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(GM.initials(id), x, y+1);
};
GM.ball = (ctx, x, y, r, rot)=>{
  ctx.save(); ctx.translate(x,y); ctx.rotate(rot||0);
  ctx.beginPath(); ctx.ellipse(0,0,r*1.5,r,0,0,Math.PI*2); ctx.fillStyle = '#8a4b1f'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r*0.5,0); ctx.lineTo(r*0.5,0); ctx.stroke(); ctx.restore();
};
GM.loop = (api, update, draw)=>{
  let raf = 0, last = performance.now(), alive = true;
  const tick = now=>{
    if(!alive || !api.canvas.isConnected){ alive = false; return; }
    const dt = Math.min(0.05, (now-last)/1000); last = now;
    update(dt); draw();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const stop = ()=>{ alive = false; cancelAnimationFrame(raf); };
  GM.stopFns.push(stop);
  return stop;
};
GM.overlay = (api, html, onClick)=>{
  api.overlay.innerHTML = html ? `<div class="gm-overlay-in">${html}</div>` : '';
  api.overlay.style.display = html ? 'flex' : 'none';
  const b = api.overlay.querySelector('button'); if(b && onClick) b.onclick = onClick;
};

/* ============ 7. FIELD GOAL KICKER ============ */
function gmKicker(el){
  const api = GM.arcadeShell(el, 'Field Goal Kicker');
  const {ctx, W, H} = api;
  api.help.textContent = 'Tap, click or press Space to stop the power meter, then again to stop the aim meter. Land the power in the green zone and the aim between the posts. Crosswind pushes the ball.';
  let kick = 0, score = 0, streak = 0, phase = 'ready', t = 0, power = 0, aim = 0, wind = 0, target = 0.6, anim = null, msg = '';
  const KICKS = 5;
  const rr = GM.mkrng('kicker-'+GM.dayKey());
  const newKick = ()=>{ kick++; target = 0.45 + kick*0.09; wind = (rr()*2-1) * (0.05 + kick*0.025); phase = 'power'; t = 0; msg = ''; };
  const hudUpdate = ()=>{ api.hud.innerHTML = `<span>Kick <b>${Math.min(kick,KICKS)}/${KICKS}</b></span><span>Score <b>${score}</b></span><span>Streak <b>${streak}</b></span>`; };
  const begin = ()=>{ const pr = GM.prog('kicker'); kick = pr?pr.kick:0; score = pr?pr.score:0; streak = pr?pr.streak:0; for(let q=0;q<kick;q++) rr(); GM.overlay(api, ''); newKick(); hudUpdate(); };
  const press = ()=>{
    if(phase==='ready'){ begin(); return; } if(phase==='over') return;
    if(phase==='power'){ power = (Math.sin(t*3.4)+1)/2; phase = 'aim'; t = 0; }
    else if(phase==='aim'){
      aim = Math.sin(t*4.2); phase = 'flight'; t = 0;
      const zone = 0.07 + 0.03*(1-kick/KICKS);
      const powerOk = Math.abs(power-target) < zone + 0.02;
      const long = power > target + zone + 0.02;
      const drift = aim + wind*2.2;
      const ok = powerOk && Math.abs(drift) < 0.34;
      anim = {ok, powerOk, long, drift};
    }
  };
  const key = e=>{ if(e.code==='Space'){ e.preventDefault(); press(); } };
  document.addEventListener('keydown', key);
  GM.stopFns.push(()=>document.removeEventListener('keydown', key));
  api.canvas.addEventListener('pointerdown', e=>{ e.preventDefault(); press(); });
  GM.overlay(api, `<h4>Field Goal Kicker</h4><p>${GM.prog('kicker')?'Pick up where you left off.':'Five kicks, each longer than the last.'}</p><button class="gm-btn">${GM.prog('kicker')?'Resume':'Start'}</button>`, begin);
  hudUpdate();
  GM.loop(api, dt=>{
    t += dt;
    if(phase==='flight' && t>1.3){
      if(anim.ok){ streak++; const pts = 3 + (streak>1?streak-1:0); score += pts; msg = `Good! +${pts}`; }
      else { streak = 0; msg = !anim.powerOk ? (anim.long ? 'Too much leg — sailed over the uprights' : 'Short') : 'Wide'; }
      phase = 'result'; t = 0; hudUpdate();
    }
    if(phase==='result' && t>1.4){
      if(kick>=KICKS){
        phase = 'over'; const best = GM.store.get('kicker_best', null);
        if(best==null || score>best){ GM.store.set('kicker_best', score); GM.refreshBest(); }
        GM.finishAttempt('kicker', score);
        GM.overlay(api, `<h4>Final score ${score}</h4><p>${score>=22?'All-pro leg.':score>=12?'Solid kicker.':'Needs more practice.'} Come back tomorrow for another round.</p>`);
      } else { GM.setProg('kicker', {kick, score, streak}); newKick(); }
    }
  }, ()=>{
    GM.field(ctx, W, H, 0);
    // goalposts
    const gx = W/2, gy = 70, half = W*0.12;
    ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(gx-half,gy); ctx.lineTo(gx-half,gy-45); ctx.moveTo(gx+half,gy); ctx.lineTo(gx+half,gy-45); ctx.moveTo(gx-half,gy); ctx.lineTo(gx+half,gy); ctx.moveTo(gx,gy); ctx.lineTo(gx,gy+55); ctx.stroke();
    // wind
    ctx.fillStyle = '#fff'; ctx.font = '600 13px sans-serif'; ctx.textAlign = 'left';
    const wdir = wind>0?'→':'←'; ctx.fillText(`Wind ${wdir} ${Math.abs(wind*100).toFixed(0)}`, 12, 22);
    ctx.textAlign = 'right'; ctx.fillText(`${Math.round(20+target*60)} yd attempt`, W-12, 22);
    // ball position
    let bx = W/2, by = H-110, br = 9;
    if(phase==='flight'||phase==='result'){
      const p = Math.min(1, t/1.1), ease = 1-(1-p)*(1-p);
      const endx = gx + anim.drift*half*1.6, endy = gy + (anim.powerOk?0:(anim.long?-60:(120)));
      bx = W/2 + (endx-W/2)*ease; by = (H-110) + (endy-(H-110))*ease - Math.sin(p*Math.PI)*60; br = 9 - 4*ease;
    }
    GM.ball(ctx, bx, by, br, phase==='flight'? t*14 : 0);
    // meters
    if(phase==='power'||phase==='aim'){
      const mx = 20, mw = W-40, my = H-48;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(mx, my, mw, 18);
      if(phase==='power'){
        const zone = (0.07 + 0.03*(1-kick/KICKS)+0.02);
        ctx.fillStyle = '#35c25a'; ctx.fillRect(mx+(target-zone)*mw, my, zone*2*mw, 18);
        const v = (Math.sin(t*3.4)+1)/2; ctx.fillStyle = '#fff'; ctx.fillRect(mx+v*mw-2, my-5, 4, 28);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('POWER', W/2, my-10);
      } else {
        ctx.fillStyle = '#35c25a'; ctx.fillRect(mx+mw*0.5-0.34*mw*0.5-wind*2.2*mw*0.5*(-1)*0 , my, 0, 0);
        const zl = 0.5 - 0.34/2 - wind*2.2/2*0; // visual zone centered, shifted opposite to wind
        const zc = 0.5 - wind*2.2/2, zw = 0.34;
        ctx.fillStyle = '#35c25a'; ctx.fillRect(mx+(zc-zw/2)*mw, my, zw*mw, 18);
        const v = (Math.sin(t*4.2)+1)/2; ctx.fillStyle = '#fff'; ctx.fillRect(mx+v*mw-2, my-5, 4, 28);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('AIM', W/2, my-10);
      }
    }
    if(phase==='result'){ ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H/2-28, W, 56); ctx.fillStyle = '#fff'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(msg, W/2, H/2+2); }
    GM.badge(ctx, api.me, W-34, H-86, 16);
  });
}

/* ============ 8. GRIDIRON DASH ============ */
function gmDash(el){
  const api = GM.arcadeShell(el, 'Gridiron Dash');
  const {ctx, W, H} = api;
  api.help.textContent = 'Left/right arrow keys, swipe, or tap the left or right side of the field to change lanes. Dodge the other teams, grab footballs for bonus points.';
  const LANES = 4, laneW = W/LANES;
  const others = GM.owners().filter(id=>id!==api.me);
  const rr0 = GM.mkrng('dash-'+GM.dayKey());
  let rrN = 0; const rr = ()=>{ rrN++; return rr0(); };
  let snapT = 0, finished = false;
  let lane = 1, px = laneW*1.5, items = [], dist = 0, speed = 230, spawnT = 0, score = 0, over = true, off = 0, ballsGot = 0;
  const hudUpdate = ()=>{ api.hud.innerHTML = `<span>Score <b>${Math.floor(score)}</b></span><span>Footballs <b>${ballsGot}</b></span><span>Best <b>${GM.store.get('dash_best',0)}</b></span>`; };
  const begin = ()=>{ if(finished) return; const pr = GM.prog('dash'); if(pr){ lane = pr.lane; px = laneW*(lane+0.5); items = pr.items; dist = pr.dist; speed = pr.speed; spawnT = pr.spawnT; score = pr.score; ballsGot = pr.ballsGot; off = pr.off; for(let q=0;q<pr.rrN;q++) rr(); } else { lane = 1; px = laneW*1.5; items = []; dist = 0; speed = 230; spawnT = 0; score = 0; ballsGot = 0; } over = false; GM.overlay(api,''); hudUpdate(); };
  const move = d=>{ if(over) return; lane = Math.max(0, Math.min(LANES-1, lane+d)); };
  const key = e=>{ if(e.key==='ArrowLeft'||e.key==='a'){ e.preventDefault(); move(-1); } else if(e.key==='ArrowRight'||e.key==='d'){ e.preventDefault(); move(1); } else if(e.key===' '&&over){ e.preventDefault(); begin(); } };
  document.addEventListener('keydown', key); GM.stopFns.push(()=>document.removeEventListener('keydown', key));
  let sx = null;
  api.canvas.addEventListener('pointerdown', e=>{ e.preventDefault(); sx = e.clientX; });
  api.canvas.addEventListener('pointerup', e=>{
    e.preventDefault();
    const dx = e.clientX - (sx==null?e.clientX:sx);
    if(Math.abs(dx)>28) move(dx>0?1:-1);
    else { const r = api.canvas.getBoundingClientRect(); move((e.clientX-r.left) > r.width/2 ? 1 : -1); }
    sx = null;
  });
  GM.overlay(api, `<h4>Gridiron Dash</h4><p>${GM.prog('dash')?'Pick up where you left off.':'Run upfield without getting tackled.'}</p><button class="gm-btn">${GM.prog('dash')?'Resume':'Start'}</button>`, begin);
  hudUpdate();
  GM.loop(api, dt=>{
    if(over) return;
    const tx = laneW*(lane+0.5); px += (tx-px)*Math.min(1, dt*14);
    speed += dt*7; dist += speed*dt; score += speed*dt/40; off += speed*dt;
    spawnT -= dt;
    if(spawnT<=0){
      spawnT = Math.max(0.32, 0.85 - dist/18000);
      const l = Math.floor(rr()*LANES);
      if(rr()<0.2) items.push({type:'ball', lane:l, y:-30});
      else items.push({type:'def', lane:l, y:-30, id:others[Math.floor(rr()*others.length)]});
      if(rr()<0.25 && dist>1500){ let l2 = (l+1+Math.floor(rr()*(LANES-1)))%LANES; items.push({type:'def', lane:l2, y:-30, id:others[Math.floor(rr()*others.length)]}); }
    }
    items.forEach(it=>it.y += speed*dt*0.95);
    const py = H-90;
    items = items.filter(it=>{
      if(it.y>H+40) return false;
      const ix = laneW*(it.lane+0.5);
      if(Math.abs(it.y-py)<30 && Math.abs(ix-px)<laneW*0.36){
        if(it.type==='ball'){ ballsGot++; score += 25; hudUpdate(); return false; }
        over = true;
      }
      return true;
    });
    if(!over){ snapT += dt; if(snapT>0.5){ snapT = 0; GM.setProg('dash', {lane, items:items.map(i=>({...i})), dist, speed, spawnT, score, ballsGot, off, rrN}); } }
    if(over){
      finished = true;
      const sc = Math.floor(score); const best = GM.store.get('dash_best', null);
      if(best==null || sc>best){ GM.store.set('dash_best', sc); GM.refreshBest(); }
      GM.finishAttempt('dash', sc);
      hudUpdate();
      GM.overlay(api, `<h4>Tackled! ${sc} points</h4><p>${ballsGot} footballs collected. Come back tomorrow for another run.</p>`);
    } else if((Math.floor(score)%5)===0) hudUpdate();
  }, ()=>{
    GM.field(ctx, W, H, off);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.setLineDash([10,14]); for(let i=1;i<LANES;i++){ ctx.beginPath(); ctx.moveTo(laneW*i,0); ctx.lineTo(laneW*i,H); ctx.stroke(); } ctx.setLineDash([]);
    items.forEach(it=>{ const x = laneW*(it.lane+0.5); if(it.type==='ball') GM.ball(ctx, x, it.y, 10, 0.6); else GM.badge(ctx, it.id, x, it.y, 22); });
    GM.badge(ctx, api.me, px, H-90, 24);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0,0,W,26); ctx.fillStyle = '#fff'; ctx.font = '600 13px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`${Math.floor(dist/9)} yds`, 10, 14);
  });
}

/* ============ 9. POCKET PASSER ============ */
function gmPasser(el){
  const api = GM.arcadeShell(el, 'Pocket Passer');
  const {ctx, W, H} = api;
  api.help.textContent = 'Tap or click where you want the ball to land. It takes about half a second to arrive, so lead the receiver. Land it near a receiver for yards; land it near a defender and it is picked off.';
  const THROWS = 8;
  const others = GM.owners().filter(id=>id!==api.me);
  let thrown = 0, yards = 0, comps = 0, ints = 0, ball = null, t = 0, flash = '', flashT = 0, over = true, finished = false;
  let recs = [], defs = [];
  const qb = {x:W/2, y:H-60};
  const rr = GM.mkrng('passer-'+GM.dayKey());
  const setup = ()=>{
    const ids = GM.rshuffle(others, rr);
    recs = [0,1,2].map(i=>({id:ids[i], y:H*0.2+i*H*0.15, x:rr()*W, vx:(90+rr()*60)*(rr()<0.5?-1:1), r:20}));
    defs = [0,1,2].map(i=>({id:ids[3+i], y:H*0.27+i*H*0.15, x:rr()*W, vx:(70+rr()*50)*(rr()<0.5?-1:1), r:19}));
  };
  const hudUpdate = ()=>{ api.hud.innerHTML = `<span>Throw <b>${Math.min(thrown+1,THROWS)}/${THROWS}</b></span><span>Yards <b>${yards}</b></span><span>Comp <b>${comps}</b> &middot; Int <b>${ints}</b></span>`; };
  const begin = ()=>{ if(finished) return; const pr = GM.prog('passer'); thrown = pr?pr.thrown:0; yards = pr?pr.yards:0; comps = pr?pr.comps:0; ints = pr?pr.ints:0; ball = null; over = false; setup(); GM.overlay(api,''); hudUpdate(); };
  api.canvas.addEventListener('pointerdown', e=>{
    e.preventDefault(); if(over || ball) return;
    const r = api.canvas.getBoundingClientRect();
    const tx = (e.clientX-r.left)*(W/r.width), ty = (e.clientY-r.top)*(H/r.height);
    ball = {sx:qb.x, sy:qb.y, tx, ty:Math.min(ty, H-120), t:0, dur:0.55};
  });
  GM.overlay(api, `<h4>Pocket Passer</h4><p>${GM.prog('passer')?'Pick up where you left off.':'Eight throws. Lead your receivers.'}</p><button class="gm-btn">${GM.prog('passer')?'Resume':'Start'}</button>`, begin);
  hudUpdate();
  GM.loop(api, dt=>{
    if(over) return;
    [...recs, ...defs].forEach(p=>{ p.x += p.vx*dt; if(p.x<20){ p.x = 20; p.vx = Math.abs(p.vx); } if(p.x>W-20){ p.x = W-20; p.vx = -Math.abs(p.vx); } });
    if(flashT>0) flashT -= dt;
    if(ball){
      ball.t += dt;
      if(ball.t>=ball.dur){
        const hitR = recs.find(r=>Math.hypot(r.x-ball.tx, r.y-ball.ty)<r.r+14);
        const hitD = defs.find(d=>Math.hypot(d.x-ball.tx, d.y-ball.ty)<d.r+10);
        thrown++;
        if(hitD && (!hitR || Math.hypot(hitD.x-ball.tx,hitD.y-ball.ty) < Math.hypot(hitR.x-ball.tx,hitR.y-ball.ty))){ ints++; yards = Math.max(0, yards-10); flash = 'INTERCEPTED −10'; }
        else if(hitR){ const gain = Math.round((qb.y-hitR.y)/(H-60)*70)+5; comps++; yards += gain; flash = 'Complete +'+gain+' yds'; }
        else flash = 'Incomplete';
        flashT = 1.0; ball = null; hudUpdate();
        if(thrown<THROWS) GM.setProg('passer', {thrown, yards, comps, ints});
        if(thrown>=THROWS){
          over = true; finished = true;
          const best = GM.store.get('passer_best', null);
          if(best==null || yards>best){ GM.store.set('passer_best', yards); GM.refreshBest(); }
          GM.finishAttempt('passer', yards);
          setTimeout(()=>GM.overlay(api, `<h4>${yards} passing yards</h4><p>${comps} of ${THROWS} completed, ${ints} interception${ints===1?'':'s'}. Come back tomorrow for another round.</p>`), 700);
        }
      }
    }
  }, ()=>{
    GM.field(ctx, W, H, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.setLineDash([6,8]); ctx.beginPath(); ctx.moveTo(0,H-100); ctx.lineTo(W,H-100); ctx.stroke(); ctx.setLineDash([]);
    defs.forEach(d=>{ GM.badge(ctx, d.id, d.x, d.y, d.r); ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(d.x,d.y,d.r+4,0,Math.PI*2); ctx.stroke(); });
    recs.forEach(r=>{ GM.badge(ctx, r.id, r.x, r.y, r.r); ctx.strokeStyle = '#fff6b0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x,r.y,r.r+4,0,Math.PI*2); ctx.stroke(); });
    GM.badge(ctx, api.me, qb.x, qb.y, 22);
    if(ball){ const p = ball.t/ball.dur, x = ball.sx+(ball.tx-ball.sx)*p, y = ball.sy+(ball.ty-ball.sy)*p - Math.sin(p*Math.PI)*45; ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(ball.tx, ball.ty, 12, 0, Math.PI*2); ctx.fill(); GM.ball(ctx, x, y, 8, p*10); }
    if(flashT>0){ ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, H/2-24, W, 48); ctx.fillStyle = flash.startsWith('INT')?'#ff8080':'#fff'; ctx.font = '700 20px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(flash, W/2, H/2+1); }
    ctx.font = '600 12px sans-serif'; ctx.fillStyle = '#fff6b0'; ctx.textAlign = 'left'; ctx.fillText('Yellow ring = receiver', 10, H-10); ctx.fillStyle = '#ff9a9a'; ctx.textAlign = 'right'; ctx.fillText('Red ring = defender', W-10, H-10);
  });
}

/* ============ DAILY PUZZLE FRAMEWORK ============ */
GM.dayKey = ()=>{ const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
GM.puzNum = ()=>{ const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) - Date.UTC(2026,10,16))/864e5)+1; };
GM.mkrng = str=>{
  let h = 1779033703 ^ str.length;
  for(let i=0;i<str.length;i++){ h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h<<13)|(h>>>19); }
  let a = (()=>{ h = Math.imul(h ^ (h>>>16), 2246822507); h = Math.imul(h ^ (h>>>13), 3266489909); return (h ^= h>>>16)>>>0; })();
  return ()=>{ a |= 0; a = (a + 0x6D2B79F5)|0; let t = Math.imul(a ^ (a>>>15), 1|a); t = (t + Math.imul(t ^ (t>>>7), 61|t)) ^ t; return ((t ^ (t>>>14))>>>0)/4294967296; };
};
GM.rshuffle = (arr, rng)=>{ arr = arr.slice(); for(let i=arr.length-1;i>0;i--){ const j = Math.floor(rng()*(i+1)); [arr[i],arr[j]] = [arr[j],arr[i]]; } return arr; };
GM.who = ()=>GM.cur||GM.me()||'x';
GM.dget = g=>GM.store.get('daily_'+g+'_'+GM.dayKey()+'_'+GM.who(), null);
GM.dset = (g,v)=>GM.store.set('daily_'+g+'_'+GM.dayKey()+'_'+GM.who(), v);
GM.dstat = g=>GM.store.get('dstat_'+g+'_'+GM.who(), {last:'', count:0, max:0, played:0, wins:0});
GM.dfinish = (g, won)=>{
  const st = GM.dstat(g), today = GM.dayKey();
  if(st.last===today) return st;
  const y = new Date(); y.setDate(y.getDate()-1);
  const yk = y.getFullYear()+'-'+String(y.getMonth()+1).padStart(2,'0')+'-'+String(y.getDate()).padStart(2,'0');
  st.count = (st.last===yk) ? st.count+1 : 1;
  st.max = Math.max(st.max, st.count); st.played++; if(won) st.wins++; st.last = today;
  GM.store.set('dstat_'+g+'_'+GM.who(), st); GM.refreshBest();
  return st;
};
GM.dailyBadge = g=>{
  const d = GM.dget(g), st = GM.dstat(g);
  if(d && d.done) return 'Done today ✓' + (st.count>1 ? ' · '+st.count+'-day streak' : '');
  return st.count ? 'Streak '+st.count+' · play today' : 'Play today';
};
GM.dailyFooter = (el, g, shareText, score)=>{
  const st = GM.dstat(g);
  const box = document.createElement('div'); box.className = 'gm-daily-foot';
  box.innerHTML = `<pre class="gm-share">${GM.esc(shareText)}</pre>
    <div class="gm-actions"><button class="gm-btn" data-share>Copy result</button></div>
    <p class="note" data-sharemsg></p>
    <div class="gm-final-row"><div><span>Streak</span><b>${st.count}</b></div><div><span>Best streak</span><b>${st.max}</b></div><div><span>Played</span><b>${st.played}</b></div><div><span>Solved</span><b>${st.wins}</b></div></div>
    <p class="note">A new puzzle unlocks at midnight in your time zone.</p>`;
  el.appendChild(box);
  if(score!=null){ (async()=>{ await GM.postOnce(g, score, shareText.split('\n')[0]); GM.todayPanel(box, g); })(); }
  box.querySelector('[data-share]').onclick = ()=>{
    const m = box.querySelector('[data-sharemsg]');
    const fallback = ()=>{ m.textContent = 'Copy from the box above.'; };
    try{ navigator.clipboard.writeText(shareText).then(()=>{ m.textContent = 'Copied.'; }, fallback); }catch(e){ fallback(); }
  };
};

/* ============ DAILY 1: OWNER WORDLE ============ */
GM.wordleAttrs = id=>{
  const cur = GM.curRows().slice().sort((x,y)=>(y.w-x.w)||(y.pf-x.pf));
  const r = cur.find(x=>x.owner===id), rank = cur.findIndex(x=>x.owner===id)+1;
  const g = r ? Math.max(1, r.games) : 1;
  const wk = GM.weeklyScores().filter(x=>x.owner===id && x.y===2026).map(x=>x.s);
  return [
    {k:'Rank',    v:r?rank:0,                    fmt:v=>ordinal(v), tol:0,   near:1},
    {k:'Wins',    v:r?r.w:0,                     fmt:v=>String(v),  tol:0,   near:1},
    {k:'PPG',     v:r?r.pf/g:0,                  fmt:GM.f1,         tol:1.5, near:5},
    {k:'PA/G',    v:r?r.pa/g:0,                  fmt:GM.f1,         tol:1.5, near:5},
    {k:'Best wk', v:wk.length?Math.max(...wk):0, fmt:GM.f1,         tol:3,   near:10}
  ];
};
function gmWordle(el){
  const ids = GM.owners().filter(id=>GM.careers()[id]);
  const rng = GM.mkrng('wordle-'+GM.dayKey());
  const target = ids.slice().sort()[Math.floor(rng()*ids.length)];
  const tAttrs = GM.wordleAttrs(target), MAX = 5;
  let state = GM.dget('wordle') || {guesses:[], done:false, won:false};
  const rowFor = g=>{
    const a = GM.wordleAttrs(g);
    return a.map((x,i)=>{
      const d = tAttrs[i].v - x.v, ad = Math.abs(d);
      const cls = ad<=x.tol ? 'g' : ad<=x.near ? 'y' : 'x';
      const arrow = ad<=x.tol ? '' : (d>0 ? '▲' : '▼');
      return {cls, txt:x.fmt(x.v), arrow};
    });
  };
  const emoji = g=>rowFor(g).map(t=>t.cls==='g'?'🟩':t.cls==='y'?'🟨':'⬛').join('');
  const render = ()=>{
    const left = ids.filter(i=>!state.guesses.includes(i));
    el.innerHTML = `<div class="gm-head"><h3>Owner Wordle <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${state.guesses.length}/${MAX} guesses</span></div>
      <p class="gm-prompt">Find the mystery owner using this season’s numbers (2026 standings rank, wins, points for and against per game, and best week). Green is a match, yellow is close, and the arrow points toward the answer.</p>
      <div class="wd-grid"><div class="wd-row wd-head"><span class="wd-name"></span>${tAttrs.map(a=>`<span>${a.k}</span>`).join('')}</div>
      ${state.guesses.map(g=>`<div class="wd-row"><span class="wd-name">${GM.esc(GM.name(g))}</span>${rowFor(g).map(t=>`<span class="wd-tile ${t.cls}">${t.txt}${t.arrow?`<i>${t.arrow}</i>`:''}</span>`).join('')}</div>`).join('')}
      </div>
      ${state.done ? '' : `<div class="gm-actions"><select id="wdPick">${left.map(i=>`<option value="${i}">${GM.esc(GM.name(i))}</option>`).join('')}</select><button class="gm-btn" id="wdGo">Guess</button></div>`}
      <div id="wdEnd"></div>`;
    if(state.done){
      const end = el.querySelector('#wdEnd');
      end.innerHTML = `<p class="gm-result ${state.won?'good':'bad'}">${state.won?'Solved in '+state.guesses.length+'.':'Out of guesses.'} The mystery owner was ${GM.esc(GM.name(target))}.</p>`;
      GM.dailyFooter(end, 'wordle', `Owner Wordle #${GM.puzNum()} ${state.won?state.guesses.length:'X'}/${MAX}\n`+state.guesses.map(emoji).join('\n'), state.won?6-state.guesses.length:0);
      return;
    }
    el.querySelector('#wdGo').onclick = ()=>{
      const g = el.querySelector('#wdPick').value; if(!g) return;
      state.guesses.push(g);
      if(g===target){ state.done = true; state.won = true; }
      else if(state.guesses.length>=MAX){ state.done = true; }
      GM.dset('wordle', state);
      if(state.done) GM.dfinish('wordle', state.won);
      render();
    };
  };
  render();
}

/* ============ DAILY 2: ORDER IT ============ */
function gmOrderIt(el){
  const rng = GM.mkrng('order-'+GM.dayKey());
  const metrics = GM.rankMetrics();
  const m = metrics[Math.floor(rng()*metrics.length)];
  // five items with distinct values, chosen deterministically
  const pool = GM.rshuffle(m.items, rng), five = [];
  for(const it of pool){ if(!five.some(x=>Math.abs(x.v-it.v)<1e-9 || m.fmt(x.v)===m.fmt(it.v))) five.push(it); if(five.length===5) break; }
  const truth = five.map((t,i)=>i).sort((a,b)=>five[b].v-five[a].v);
  const MAX = 3;
  let state = GM.dget('orderit') || {attempts:[], done:false, won:false};
  let order = [];
  const marks = at=>at.map((o,p)=>o===truth[p]);
  const render = ()=>{
    el.innerHTML = `<div class="gm-head"><h3>Order It <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${state.attempts.length}/${MAX} tries</span></div>
      <p class="gm-prompt">Tap the teams from <b>most</b> to <b>least</b>: ${GM.esc(m.q)}. After each try, green means the team sits in the right spot.</p>
      ${state.attempts.map(at=>`<div class="od-attempt">${at.map((o,p)=>`<span class="od-cell ${o===truth[p]?'g':'x'}">${GM.esc(five[o].label)}</span>`).join('')}</div>`).join('')}
      ${state.done ? '' : `<div class="gm-opts">${five.map((t,i)=>{ const pos = order.indexOf(i); return `<button class="gm-opt${pos>=0?' picked':''}" data-i="${i}">${pos>=0?`<b class="gm-badge">${pos+1}</b>`:''}${GM.esc(t.label)}</button>`; }).join('')}</div>
        <div class="gm-actions"><button class="gm-btn small" id="odReset">Reset</button></div>`}
      <div id="odEnd"></div>`;
    if(state.done){
      const end = el.querySelector('#odEnd');
      end.innerHTML = `<p class="gm-result ${state.won?'good':'bad'}">${state.won?'Solved in '+state.attempts.length+'.':'Not this time.'} Correct order: ${truth.map(i=>`${GM.esc(five[i].label)} (${m.fmt(five[i].v)})`).join(' &gt; ')}.</p>`;
      const sq = state.attempts.map(at=>marks(at).map(b=>b?'🟩':'⬛').join('')).join('\n');
      GM.dailyFooter(end, 'orderit', `Order It #${GM.puzNum()} ${state.won?state.attempts.length:'X'}/${MAX}\n`+sq, state.won?[0,5,3,1][state.attempts.length]:0);
      return;
    }
    el.querySelectorAll('.gm-opt').forEach(b=>b.onclick = ()=>{
      const i = +b.dataset.i; if(order.includes(i)) return; order.push(i);
      if(order.length<5){ render(); return; }
      state.attempts.push(order.slice());
      const won = order.every((o,p)=>o===truth[p]);
      if(won){ state.done = true; state.won = true; } else if(state.attempts.length>=MAX){ state.done = true; }
      order = []; GM.dset('orderit', state);
      if(state.done) GM.dfinish('orderit', state.won);
      render();
    });
    el.querySelector('#odReset').onclick = ()=>{ order = []; render(); };
  };
  render();
}

/* ============ DAILY 3: IMMACULATE GRID ============ */
GM.playerIndex = ()=>{
  if(GM._pidx) return GM._pidx;
  const idx = {};
  Object.keys(PLAYER_SCORES).forEach(y=>Object.keys(PLAYER_SCORES[y]).forEach(w=>{
    const wk = PLAYER_SCORES[y][w];
    Object.keys(wk).forEach(team=>{
      const o = ownerForTeam(+y, team);
      wk[team].forEach(p=>{
        const e = idx[p.name] = idx[p.name] || {name:p.name, pos:p.pos, owners:new Set(), max:-99, years:new Set(), round:99};
        if(o && o!=="rm2") e.owners.add(o);
        e.years.add(String(y)); if(p.pts>e.max) e.max = p.pts;
      });
    });
  }));
  try{ Object.keys(DRAFTS).forEach(y=>(DRAFTS[y].picks||[]).forEach(pk=>{ const e = idx[pk.player]; if(e && pk.round<e.round) e.round = pk.round; })); }catch(e){}
  return GM._pidx = idx;
};
GM.gridCriteria = [
  {id:'QB', label:'Quarterback', f:p=>p.pos==='QB'},
  {id:'RB', label:'Running back', f:p=>p.pos==='RB'},
  {id:'WR', label:'Wide receiver', f:p=>p.pos==='WR'},
  {id:'TE', label:'Tight end', f:p=>p.pos==='TE'},
  {id:'big', label:'Scored 30+ in a week', f:p=>p.max>=30},
  {id:'y22', label:'Rostered in 2022', f:p=>p.years.has('2022')},
  {id:'y26', label:'Rostered in 2026', f:p=>p.years.has('2026')},
  {id:'multi', label:'On 4+ different teams', f:p=>p.owners.size>=4},
  {id:'draft', label:'Drafted in rounds 1–3', f:p=>p.round<=3}
];
GM.buildGrid = rng=>{
  const idx = Object.values(GM.playerIndex()), owners = GM.owners();
  for(let tries=0; tries<800; tries++){
    const rows = GM.rshuffle(owners, rng).slice(0,3).map(o=>({kind:'owner', id:o, label:GM.name(o), f:p=>p.owners.has(o)}));
    const cols = GM.rshuffle(GM.gridCriteria, rng).slice(0,3);
    if(cols.filter(c=>['QB','RB','WR','TE'].includes(c.id)).length>1) continue;
    let ok = true; const answers = [];
    for(let r=0;r<3&&ok;r++){ answers[r] = []; for(let c=0;c<3;c++){ const a = idx.filter(p=>rows[r].f(p)&&cols[c].f(p)).map(p=>p.name); if(a.length<3){ ok = false; break; } answers[r][c] = a; } }
    if(ok) return {rows, cols, answers};
  }
  return null;
};
function gmImmaculate(el){
  const rng = GM.mkrng('grid-'+GM.dayKey());
  const puz = GM.buildGrid(rng);
  if(!puz){ el.innerHTML = '<p class="note">No grid could be built from the current data.</p>'; return; }
  const idx = GM.playerIndex(), names = Object.keys(idx).sort();
  const MAX = 9;
  let state = GM.dget('grid') || {cells:{}, used:[], wrong:[], done:false};
  let sel = null, msg = '';
  const filled = ()=>Object.keys(state.cells).length;
  const render = ()=>{
    const remaining = MAX - state.used.length;
    el.innerHTML = `<div class="gm-head"><h3>Immaculate Grid <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${remaining} guess${remaining===1?'':'es'} left &middot; ${filled()}/9 filled</span></div>
      <p class="gm-prompt">Pick a square, then name a player who fits <b>both</b> its team and its clue. The team list counts anyone who ever sat on that roster, bench included, from 2022 to now.</p>
      <div class="ig-wrap"><div class="ig-grid">
        <div class="ig-corner"></div>${puz.cols.map(c=>`<div class="ig-head">${c.label}</div>`).join('')}
        ${puz.rows.map((r,ri)=>`<div class="ig-head side">${GM.esc(r.label)}</div>${puz.cols.map((c,ci)=>{ const k = ri+'_'+ci, v = state.cells[k]; return `<button class="ig-cell${v?' ok':''}${sel===k?' sel':''}" data-k="${k}" ${v||state.done?'disabled':''}>${v?GM.esc(v):''}</button>`; }).join('')}`).join('')}
      </div></div>
      ${state.done ? '' : `<div class="ig-input"><input id="igName" list="igNames" placeholder="${sel?'Type a player name':'Select a square first'}" ${sel?'':'disabled'} autocomplete="off"><datalist id="igNames">${names.map(n=>`<option value="${GM.esc(n)}">`).join('')}</datalist><button class="gm-btn" id="igGo" ${sel?'':'disabled'}>Guess</button></div>`}
      <p class="gm-result ${msg.startsWith('Correct')?'good':msg?'bad':''}">${GM.esc(msg)}</p>
      <div id="igEnd"></div>`;
    if(state.done){
      const end = el.querySelector('#igEnd'); const f = filled();
      end.innerHTML = `<p class="gm-result ${f===9?'good':''}">${f} of 9 squares filled.</p>`;
      const sq = [0,1,2].map(r=>[0,1,2].map(c=>state.cells[r+'_'+c]?'🟩':'⬛').join('')).join('\n');
      GM.dailyFooter(end, 'grid', `Immaculate Grid #${GM.puzNum()} ${f}/9\n`+sq, Math.round(f*5/9));
      return;
    }
    el.querySelectorAll('.ig-cell').forEach(b=>b.onclick = ()=>{ sel = b.dataset.k; msg = ''; render(); const i = el.querySelector('#igName'); if(i) i.focus(); });
    const go = ()=>{
      const inp = el.querySelector('#igName'); const raw = inp.value.trim(); if(!raw||!sel) return;
      const name = names.find(n=>n.toLowerCase()===raw.toLowerCase());
      if(!name){ msg = 'That name is not in the player pool.'; render(); return; }
      if(Object.values(state.cells).includes(name)){ msg = name+' is already on the grid.'; render(); return; }
      const [r,c] = sel.split('_').map(Number);
      state.used.push(name);
      if(puz.rows[r].f(idx[name]) && puz.cols[c].f(idx[name])){ state.cells[sel] = name; msg = 'Correct: '+name+'.'; sel = null; }
      else { msg = name+' does not fit that square.'; }
      if(state.used.length>=MAX || filled()===9) state.done = true;
      GM.dset('grid', state);
      if(state.done) GM.dfinish('grid', filled()===9);
      render();
    };
    el.querySelector('#igGo').onclick = go;
    el.querySelector('#igName').addEventListener('keydown', e=>{ if(e.key==='Enter') go(); });
  };
  render();
}


/* ============ SHARED: player-name helpers ============ */
GM.norm = s=>String(s).toLowerCase().replace(/[.'’]/g,'').replace(/\b(jr|sr|ii|iii|iv|v)\b/g,'').replace(/\s+/g,' ').trim();
GM.allNames = ()=>{
  if(GM._names) return GM._names;
  const set = new Set(Object.keys(GM.playerIndex()));
  try{ Object.keys(DRAFTS).forEach(y=>(DRAFTS[y].picks||[]).forEach(p=>set.add(p.player))); }catch(e){}
  return GM._names = [...set].sort();
};
GM.seasonTotals = year=>{
  GM._st = GM._st || {};
  if(GM._st[year]) return GM._st[year];
  const m = {};
  const yr = PLAYER_SCORES[year] || {};
  Object.keys(yr).forEach(w=>Object.values(yr[w]).forEach(rows=>rows.forEach(p=>{
    const k = GM.norm(p.name); const e = m[k] = m[k] || {name:p.name, pos:p.pos, total:0, games:0};
    e.total += p.pts; e.games++;
  })));
  ['QB','RB','WR','TE','K','D/ST'].forEach(pos=>{
    Object.values(m).filter(e=>e.pos===pos).sort((a,b)=>b.total-a.total).forEach((e,i)=>e.rank = i+1);
  });
  return GM._st[year] = m;
};

/* generic "name the player" daily engine, used by Pulse Check and Draft Day */
GM.guessPlayer = (el, cfg)=>{
  const MAX = 5, names = GM.allNames();
  let state = GM.dget(cfg.key) || {guesses:[], done:false, won:false};
  let msg = '';
  const wrong = ()=>state.guesses.filter(g=>GM.norm(g)!==GM.norm(cfg.answer)).length;
  const render = ()=>{
    const hints = cfg.hints().slice(0, wrong());
    el.innerHTML = `<div class="gm-head"><h3>${cfg.title} <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${state.guesses.length}/${MAX} guesses</span></div>
      <p class="gm-prompt">${cfg.intro}</p>${cfg.visual}
      ${hints.length?`<ul class="gm-hints">${hints.map(h=>`<li>${h}</li>`).join('')}</ul>`:''}
      ${state.guesses.length?`<div class="gm-guesslist">${state.guesses.map(g=>`<span class="gm-chip ${GM.norm(g)===GM.norm(cfg.answer)?'g':'x'}">${GM.esc(g)}</span>`).join('')}</div>`:''}
      ${state.done?'':`<div class="ig-input"><input id="gpName" list="gpNames" placeholder="Type a player name" autocomplete="off"><datalist id="gpNames">${names.map(n=>`<option value="${GM.esc(n)}">`).join('')}</datalist><button class="gm-btn" id="gpGo">Guess</button></div>`}
      <p class="gm-result ${msg?'bad':''}">${GM.esc(msg)}</p><div id="gpEnd"></div>`;
    if(state.done){
      const end = el.querySelector('#gpEnd');
      end.innerHTML = `<p class="gm-result ${state.won?'good':'bad'}">${state.won?'Solved in '+state.guesses.length+'.':'Out of guesses.'} ${cfg.reveal}</p>`;
      const sq = state.guesses.map(g=>GM.norm(g)===GM.norm(cfg.answer)?'🟩':'🟥').join('');
      GM.dailyFooter(end, cfg.key, `${cfg.title} #${GM.puzNum()} ${state.won?state.guesses.length:'X'}/${MAX}\n${sq}`, state.won?6-state.guesses.length:0);
      return;
    }
    const go = ()=>{
      const raw = el.querySelector('#gpName').value.trim(); if(!raw) return;
      const hit = names.find(n=>n.toLowerCase()===raw.toLowerCase());
      if(!hit){ msg = 'That name is not in the player list.'; render(); return; }
      if(state.guesses.includes(hit)){ msg = 'You already guessed '+hit+'.'; render(); return; }
      msg = ''; state.guesses.push(hit);
      if(GM.norm(hit)===GM.norm(cfg.answer)){ state.done = true; state.won = true; }
      else if(state.guesses.length>=MAX) state.done = true;
      GM.dset(cfg.key, state);
      if(state.done) GM.dfinish(cfg.key, state.won);
      render();
    };
    el.querySelector('#gpGo').onclick = go;
    el.querySelector('#gpName').addEventListener('keydown', e=>{ if(e.key==='Enter') go(); });
  };
  render();
};

/* ============ DAILY: PULSE CHECK ============ */
GM.pulsePool = ()=>{
  if(GM._pulse) return GM._pulse;
  const out = [];
  ['2022','2023','2024','2025'].forEach(y=>{
    if(!PLAYER_SCORES[y]) return;
    const weeks = Object.keys(PLAYER_SCORES[y]).map(Number).sort((a,b)=>a-b), m = {};
    weeks.forEach(w=>{ const wk = PLAYER_SCORES[y][w]; Object.keys(wk).forEach(team=>wk[team].forEach(p=>{
      const e = m[p.name] = m[p.name] || {name:p.name, pos:p.pos, year:y, pts:{}, owners:{}};
      e.pts[w] = p.pts; const o = ownerForTeam(+y, team); if(o && o!=='rm2') e.owners[o] = (e.owners[o]||0)+1;
    })); });
    Object.values(m).forEach(e=>{
      const ws = Object.keys(e.pts); const tot = ws.reduce((s,w)=>s+e.pts[w],0);
      if(ws.length>=12 && tot/ws.length>=8 && e.pos!=='K' && e.pos!=='D/ST'){ e.total = tot; e.n = ws.length; e.weeks = weeks; out.push(e); }
    });
  });
  out.sort((a,b)=>(a.name+a.year<b.name+b.year?-1:1));
  return GM._pulse = out;
};
function gmPulse(el){
  const rng = GM.mkrng('pulse-'+GM.dayKey());
  const pool = GM.pulsePool(); const a = pool[Math.floor(rng()*pool.length)];
  const vals = a.weeks.map(w=>a.pts[w]); const mx = Math.max(1, ...vals.filter(v=>v!=null));
  const visual = `<div class="pl-chart">${a.weeks.map(w=>{ const v = a.pts[w]; return v==null ? `<div class="pl-col"><div class="pl-bar miss"></div><span>${w}</span></div>` : `<div class="pl-col"><div class="pl-bar" style="height:${Math.max(3, Math.round(Math.max(0,v)/mx*100))}%"></div><span>${w}</span></div>`; }).join('')}</div>`;
  const top = Object.keys(a.owners).sort((x,y)=>a.owners[y]-a.owners[x])[0];
  const parts = a.name.split(' ');
  GM.guessPlayer(el, {
    key:'pulse', title:'Pulse Check', answer:a.name, visual,
    intro:`This is one player’s week-by-week scoring in <b>${a.year}</b>. Each bar is a week, and the bar for a week he was on no roster is empty. Name him.`,
    hints:()=>[
      `Position: <b>${a.pos}</b>`,
      `Season total: <b>${GM.f1(a.total)}</b> points over ${a.n} weeks`,
      top ? `Rostered most often by <b>${GM.esc(GM.name(top))}</b>` : 'He spent almost no time on a league roster.',
      `Initials: <b>${parts.map(p=>p[0]).join('. ')}.</b>`
    ],
    reveal:`It was ${GM.esc(a.name)} in ${a.year}: ${GM.f1(a.total)} points, best week ${GM.f1(Math.max(...vals.filter(v=>v!=null)))}.`
  });
}

/* ============ DAILY: DRAFT DAY TIME MACHINE ============ */
function gmDraftDay(el){
  const rng = GM.mkrng('draft-'+GM.dayKey());
  const pool = [];
  Object.keys(DRAFTS).sort().forEach(y=>DRAFTS[y].picks.forEach(p=>{ if(p.round<=10) pool.push({y, ...p}); }));
  pool.sort((a,b)=>(a.y+String(a.round).padStart(2,'0')+String(a.pick).padStart(2,'0')<b.y+String(b.round).padStart(2,'0')+String(b.pick).padStart(2,'0'))?-1:1);
  const p = pool[Math.floor(rng()*pool.length)];
  const overall = (p.round-1)*12 + p.pick;
  const tot = GM.seasonTotals(p.y)[GM.norm(p.player)];
  const parts = p.player.split(' '), last = parts[parts.length-1].replace(/[^A-Za-z]/g,'') || parts[parts.length-1];
  const visual = `<div class="dd-card"><div class="dd-year">${p.y} draft</div><div class="dd-pick">Round ${p.round}, Pick ${p.pick}</div><div class="dd-sub">#${overall} overall &middot; taken by <b>${GM.esc(GM.name(p.teamOwner))}</b></div></div>`;
  GM.guessPlayer(el, {
    key:'draft', title:'Draft Day Time Machine', answer:p.player, visual,
    intro:'Which player did this team take with this pick?',
    hints:()=>[
      `Position: <b>${p.position}</b>`,
      tot ? `He finished as <b>${p.position}${tot.rank}</b> in this league’s scoring${p.y==='2026'?' so far in 2026':''}, with <b>${GM.f1(tot.total)}</b> points.` : 'No scoring is on file for him.',
      `His first name starts with <b>${parts[0][0]}</b> and his last name has <b>${last.length}</b> letters.`,
      `His last name starts with <b>${last[0]}</b>.`
    ],
    reveal:`${GM.esc(p.player)} (${p.position})${tot?`, ${GM.f1(tot.total)} points`:''}.`
  });
}

/* ============ DAILY: CALL THE UPSET ============ */
GM.upsetPool = ()=>{
  if(GM._ups) return GM._ups;
  const out = [];
  ['2022','2023','2024','2025'].forEach(y=>{
    const st = {}; const get = o=>st[o] = st[o] || {w:0,l:0,pf:0,g:0};
    (MATCHUPS[y]||[]).slice().sort((a,b)=>a.w-b.w).forEach(wk=>{
      const snap = {}; Object.keys(st).forEach(o=>snap[o] = {...st[o]});
      const rows = wk.g.map(([tA,sA,tB,sB])=>({a:ownerForTeam(+y,tA), sa:sA, b:ownerForTeam(+y,tB), sb:sB}));
      rows.forEach(r=>{
        if(wk.playoff || wk.w<4 || !r.a || !r.b || r.a==='rm2' || r.b==='rm2' || r.sa===r.sb) return;
        const A = snap[r.a], B = snap[r.b]; if(!A || !B || A.g<3 || B.g<3) return;
        const pa = A.pf/A.g, pb = B.pf/B.g; if(Math.abs(pa-pb)<3) return;
        const winner = r.sa>r.sb ? r.a : r.b, fav = pa>pb ? r.a : r.b;
        out.push({y, w:wk.w, a:r.a, b:r.b, sa:r.sa, sb:r.sb, A:{...A, ppg:pa}, B:{...B, ppg:pb}, winner, upset:winner!==fav});
      });
      if(!wk.playoff) rows.forEach(r=>{ if(!r.a||!r.b) return; const A = get(r.a), B = get(r.b); A.pf += r.sa; A.g++; B.pf += r.sb; B.g++; if(r.sa>r.sb){ A.w++; B.l++; } else if(r.sb>r.sa){ B.w++; A.l++; } });
    });
  });
  return GM._ups = out;
};
function gmUpset(el){
  const rng = GM.mkrng('upset-'+GM.dayKey());
  const pool = GM.upsetPool();
  const ups = GM.rshuffle(pool.filter(g=>g.upset), rng).slice(0,2), favs = GM.rshuffle(pool.filter(g=>!g.upset), rng).slice(0,3);
  const games = GM.rshuffle([...ups, ...favs], rng).map(g=>({...g, flip:rng()<0.5}));
  let state = GM.dget('upset') || {picks:[], done:false};
  const side = (g, who)=>{ const S = who===g.a ? g.A : g.B; return {id:who, rec:`${S.w}-${S.l}`, ppg:S.ppg}; };
  const render = ()=>{
    el.innerHTML = `<div class="gm-head"><h3>Call the Upset <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${state.picks.length}/5 picked</span></div>
      <p class="gm-prompt">Five real past matchups. Records and scoring averages are what each team had going into that week. Pick the winner of each.</p>
      <div class="up-list">${games.map((g,i)=>{
        const first = g.flip?g.b:g.a, second = g.flip?g.a:g.b, p = state.picks[i];
        const btn = who=>{ const s = side(g, who); const cls = state.done ? (who===g.winner?'good':(p===who?'bad':'')) : (p===who?'on':''); return `<button class="up-team ${cls}" data-i="${i}" data-w="${who}" ${(state.done||i>state.picks.length)?'disabled':''}><b>${GM.esc(GM.name(who))}</b><small>${s.rec} &middot; ${GM.f1(s.ppg)} PPG</small></button>`; };
        return `<div class="up-card"><div class="up-meta">Week ${g.w}, ${g.y}${state.done&&g.upset?' &middot; <b>upset</b>':''}</div><div class="up-row">${btn(first)}<span class="gm-vs">vs</span>${btn(second)}</div>${state.done?`<div class="up-score">${GM.esc(GM.name(g.a))} ${GM.f2(g.sa)} – ${GM.f2(g.sb)} ${GM.esc(GM.name(g.b))}</div>`:''}</div>`;
      }).join('')}</div><div id="upEnd"></div>`;
    if(state.done){
      const n = games.filter((g,i)=>state.picks[i]===g.winner).length;
      const end = el.querySelector('#upEnd');
      end.innerHTML = `<p class="gm-result ${n>=4?'good':n>=3?'':'bad'}">${n} of 5 correct. ${games.filter(g=>g.upset).length} of the five were upsets.</p>`;
      GM.dailyFooter(end, 'upset', `Call the Upset #${GM.puzNum()} ${n}/5\n`+games.map((g,i)=>state.picks[i]===g.winner?'🟩':'🟥').join(''), n);
      return;
    }
    el.querySelectorAll('.up-team').forEach(b=>b.onclick = ()=>{
      const i = +b.dataset.i; if(i!==state.picks.length) return;
      state.picks.push(b.dataset.w);
      if(state.picks.length===5){ state.done = true; }
      GM.dset('upset', state);
      if(state.done) GM.dfinish('upset', games.filter((g,k)=>state.picks[k]===g.winner).length>=3);
      render();
    });
  };
  render();
}

/* ============ DAILY: TRADE VERDICT ============ */
GM.tradePool = ()=>{
  if(GM._trp) return GM._trp;
  const out = [];
  TRADES.forEach((t,i)=>{
    if(t.teamA==='rm2' || t.teamB==='rm2') return;
    let g = null; try{ g = gradeTrade(t); }catch(e){}
    if(g && g.aGainedGames>0 && g.bGainedGames>0 && Math.abs(g.aDiff)>=1) out.push({t, i, g});
  });
  return GM._trp = out;
};
function gmTradeVerdict(el){
  const rng = GM.mkrng('trade-'+GM.dayKey());
  const picks3 = GM.rshuffle(GM.tradePool(), rng).slice(0,3);
  let state = GM.dget('trade') || {picks:[], done:false};
  const winnerOf = x=>x.g.aDiff>0 ? x.t.teamA : x.t.teamB;
  const render = ()=>{
    el.innerHTML = `<div class="gm-head"><h3>Trade Verdict <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">${state.picks.length}/3 called</span></div>
      <p class="gm-prompt">Three real league trades. Say which team came out ahead. The answer is based on how many points per started game each side’s incoming players actually scored after the deal.</p>
      <div class="up-list">${picks3.map((x,i)=>{
        const t = x.t, p = state.picks[i], w = winnerOf(x);
        const btn = who=>{ const cls = state.done ? (who===w?'good':(p===who?'bad':'')) : (p===who?'on':''); return `<button class="up-team ${cls}" data-i="${i}" data-w="${who}" ${(state.done||i>state.picks.length)?'disabled':''}><b>${GM.esc(GM.name(who))} came out ahead</b></button>`; };
        return `<div class="up-card"><div class="up-meta">${t.year}</div>
          <div class="tv-sides"><div><span>${GM.esc(GM.name(t.teamA))} sent</span>${t.sentA.map(n=>`<div>${GM.esc(n)}</div>`).join('')}</div><div><span>${GM.esc(GM.name(t.teamB))} sent</span>${t.sentB.map(n=>`<div>${GM.esc(n)}</div>`).join('')}</div></div>
          <div class="up-row">${btn(t.teamA)}${btn(t.teamB)}</div>
          ${state.done?`<div class="up-score">${GM.esc(GM.name(t.teamA))}: ${GM.f1(x.g.aValuePerGame)} per started game (${x.g.aGainedGames} games) &middot; ${GM.esc(GM.name(t.teamB))}: ${GM.f1(x.g.bValuePerGame)} (${x.g.bGainedGames} games)</div>`:''}</div>`;
      }).join('')}</div><div id="tvEnd"></div>`;
    if(state.done){
      const n = picks3.filter((x,i)=>state.picks[i]===winnerOf(x)).length;
      const end = el.querySelector('#tvEnd');
      end.innerHTML = `<p class="gm-result ${n>=2?'good':'bad'}">${n} of 3 correct.</p>`;
      GM.dailyFooter(end, 'trade', `Trade Verdict #${GM.puzNum()} ${n}/3\n`+picks3.map((x,i)=>state.picks[i]===winnerOf(x)?'🟩':'🟥').join(''), n);
      return;
    }
    el.querySelectorAll('.up-team').forEach(b=>b.onclick = ()=>{
      const i = +b.dataset.i; if(i!==state.picks.length) return;
      state.picks.push(b.dataset.w);
      if(state.picks.length===3) state.done = true;
      GM.dset('trade', state);
      if(state.done) GM.dfinish('trade', picks3.filter((x,k)=>state.picks[k]===winnerOf(x)).length>=2);
      render();
    });
  };
  render();
}

/* ============ DAILY: HIGHER OR LOWER ============ */
GM.holDaily = [
  {label:'wins', f:r=>r.w, fmt:v=>String(v)},
  {label:'points scored', f:r=>r.pf, fmt:GM.f1},
  {label:'points against', f:r=>r.pa, fmt:GM.f1},
  {label:'points per game', f:r=>r.pf/r.games, fmt:GM.f1},
  {label:'point differential', f:r=>r.pf-r.pa, fmt:v=>(v>0?'+':'')+GM.f1(v)},
  {label:'win percentage', f:r=>r.w/r.games, fmt:v=>(v*100).toFixed(1)+'%'}
];
function gmDailyHol(el){
  const rng = GM.mkrng('dhol-'+GM.dayKey());
  const stat = GM.holDaily[Math.floor(rng()*GM.holDaily.length)];
  const rows = GM.seasonRows().sort((a,b)=>(a.y+a.owner<b.y+b.owner?-1:1));
  const chain = [];
  GM.rshuffle(rows, rng).forEach(r=>{ if(chain.length<11 && (!chain.length || stat.f(r)!==stat.f(chain[chain.length-1]))) chain.push(r); });
  const label = r=>GM.name(r.owner)+' · '+r.y;
  let state = GM.dget('dhol') || {answers:[], done:false};
  const streak = ()=>state.answers.filter(x=>x).length;
  const render = ()=>{
    const i = state.answers.length, left = chain[Math.min(i, 9)], right = chain[Math.min(i+1, 10)];
    el.innerHTML = `<div class="gm-head"><h3>Daily Higher or Lower <span class="gm-hud-inline">#${GM.puzNum()}</span></h3><span class="gm-hud-inline">Streak ${streak()} of 10</span></div>
      <p class="gm-prompt">Which team season has more <b>${stat.label}</b>? A miss ends the run. Everyone gets the same chain today.</p>
      ${state.done ? `<div class="up-list">${chain.slice(0, Math.min(11, state.answers.length+2)).map((r,k)=>`<div class="up-card"><div class="up-row"><b>${GM.esc(label(r))}</b><span class="gm-vs"></span><b>${stat.fmt(stat.f(r))}</b></div></div>`).join('')}</div>` :
      `<div class="gm-duel"><div class="gm-duel-card"><div class="gm-duel-name">${GM.esc(label(left))}</div><div class="gm-duel-val">${stat.fmt(stat.f(left))}</div></div><div class="gm-vs">vs</div><div class="gm-duel-card"><div class="gm-duel-name">${GM.esc(label(right))}</div><div class="gm-duel-val">?</div></div></div>
      <div class="gm-actions"><button class="gm-btn" id="dhHi">Higher &#9650;</button><button class="gm-btn" id="dhLo">Lower &#9660;</button></div>`}
      <div id="dhEnd"></div>`;
    if(state.done){
      const n = streak(), end = el.querySelector('#dhEnd');
      end.innerHTML = `<p class="gm-result ${n>=7?'good':n>=4?'':'bad'}">Final streak: ${n} of 10.</p>`;
      GM.dailyFooter(end, 'dhol', `Daily Higher or Lower #${GM.puzNum()} ${n}/10\n`+state.answers.map(x=>x?'🟩':'🟥').join(''), Math.round(n/2));
      return;
    }
    const guess = hi=>{
      const ok = hi ? stat.f(right)>stat.f(left) : stat.f(right)<stat.f(left);
      state.answers.push(ok);
      if(!ok || state.answers.length>=10) state.done = true;
      GM.dset('dhol', state);
      if(state.done) GM.dfinish('dhol', streak()>=7);
      render();
    };
    el.querySelector('#dhHi').onclick = ()=>guess(true);
    el.querySelector('#dhLo').onclick = ()=>guess(false);
  };
  render();
}

/* ============ LOGIN + DAILY LEADERBOARD (Google Sheets via Apps Script) ============ */
GM.api = 'https://script.google.com/macros/s/AKfycbzd57phRA_NqO9sg5pVe-D3TeuQRjj70_WtL1eKilasqCRGx5_fasQ7-IOVnQbljvUc/exec'; // paste the Apps Script Web app URL between the quotes
GM.identity = ()=>{ const v = GM.store.get('identity', null); return (v && v.token && GM.owners().includes(v.owner)) ? v : null; };
GM.me = ()=>{ const v = GM.identity(); return v ? v.owner : null; };
GM.whoText = ()=>{ const i = GM.identity(); return i ? 'Signed in as '+i.email+' · playing as '+GM.name(i.owner)+'.' : 'Sign in with your league email to play.'; };
GM.refreshWho = ()=>{ const w = document.getElementById('gmWho'); if(w) w.textContent = GM.whoText(); const l = document.getElementById('gmLogout'); if(l) l.hidden = !GM.identity(); };
GM.DAILY = ['wordle','orderit','grid','pulse','draft','upset','trade','dhol'];
GM.COLS = [['wordle','Wordle'],['orderit','Order It'],['grid','Grid'],['pulse','Pulse'],['draft','Draft'],['upset','Upset'],['trade','Trade'],['dhol','H/L'],['kicker','Kicker'],['dash','Dash'],['passer','Passer'],['trivia','Trivia'],['owner','Owner'],['rank','Ranking']];
GM.status = msg=>{ const el = document.getElementById('gmStatus'); if(el) el.textContent = msg; };
GM.attKey = g=>'att_'+g+'_'+GM.dayKey()+'_'+GM.who();
GM.attempt = g=>{ const a = GM.store.get(GM.attKey(g), null); return (a && a.state==='done') ? a : null; };
GM.progKey = g=>'prog_'+g+'_'+GM.dayKey()+'_'+GM.who();
GM.prog = g=>GM.store.get(GM.progKey(g), null);
GM.setProg = (g,v)=>{ GM.store.set(GM.progKey(g), v); if(typeof GM.refreshBest==='function') GM.refreshBest(); };
GM.finishAttempt = (g, score)=>{ GM.store.set(GM.attKey(g), {state:'done', score}); GM.store.set(GM.progKey(g), null); GM.refreshBest(); GM.submit(g, score); };
GM.usedPanel = (stage, id, a)=>{
  const g = GM_LIST.find(x=>x.id===id);
  stage.innerHTML = `<div class="gm-head"><h3>${g.title}</h3></div><p class="gm-result good">You already played today and scored ${a.score}.</p><p class="note">Everyone gets one attempt per game per day. A new one unlocks at midnight in your time zone.</p>`;
  GM.todayPanel(stage, id);
};
GM.loginFlow = (stage, g, done)=>{
  if(!GM.api){ stage.innerHTML = `<div class="gm-head"><h3>${g.title}</h3></div><p class="gm-result bad">Sign-in is not set up yet, so the games are closed for now.</p>`; return; }
  let email = '';
  const post = body=>fetch(GM.api, {method:'POST', body:JSON.stringify(body)}).then(r=>r.json());
  const step1 = (msg)=>{
    stage.innerHTML = `<div class="gm-head"><h3>${g.title}</h3></div>
      <p class="gm-prompt big">Sign in to play</p>
      <p class="note">Use the email address the commissioner has on file for your team. We will email you a 6-digit code. Your email decides which team you play as.</p>
      <div class="ig-input"><input id="lgEmail" type="email" placeholder="you@example.com" autocomplete="email" value="${GM.esc(email)}"><button class="gm-btn" id="lgSend">Email me a code</button></div>
      <p class="gm-result bad" id="lgMsg">${GM.esc(msg||'')}</p>`;
    const send = async ()=>{
      email = stage.querySelector('#lgEmail').value.trim().toLowerCase(); const m = stage.querySelector('#lgMsg');
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ m.textContent = 'Enter a valid email address.'; return; }
      m.textContent = 'Sending…';
      try{
        const j = await post({action:'requestCode', email});
        if(j.ok) step2(); else m.textContent = j.error==='not on list' ? 'That email is not on the league list. Ask the commissioner to add it.' : j.error==='too many requests' ? 'Too many code requests. Wait a bit and try again.' : 'Could not send a code ('+(j.error||'error')+').';
      }catch(e){ m.textContent = 'Could not reach the server. Check your connection and try again.'; }
    };
    stage.querySelector('#lgSend').onclick = send;
    stage.querySelector('#lgEmail').addEventListener('keydown', e=>{ if(e.key==='Enter') send(); });
  };
  const step2 = ()=>{
    stage.innerHTML = `<div class="gm-head"><h3>${g.title}</h3></div>
      <p class="gm-prompt big">Check your email</p>
      <p class="note">We sent a 6-digit code to ${GM.esc(email)}. It expires in 10 minutes. Check spam if it does not show up.</p>
      <div class="ig-input"><input id="lgCode" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="one-time-code"><button class="gm-btn" id="lgGo">Sign in</button><button class="gm-btn small" id="lgBack">Use a different email</button></div>
      <p class="gm-result bad" id="lgMsg"></p>`;
    stage.querySelector('#lgBack').onclick = ()=>step1('');
    const go = async ()=>{
      const code = stage.querySelector('#lgCode').value.trim(), m = stage.querySelector('#lgMsg');
      if(!/^\d{6}$/.test(code)){ m.textContent = 'The code is 6 digits.'; return; }
      m.textContent = 'Checking…';
      try{
        const j = await post({action:'verify', email, code});
        if(j.ok && GM.owners().includes(j.owner)){ GM.store.set('identity', {email, owner:j.owner, token:j.token}); GM.cur = j.owner; GM._cache = null; done(); }
        else m.textContent = j.error==='bad code' ? 'That code is wrong or expired.' : j.error==='too many tries' ? 'Too many wrong codes. Request a new code.' : 'Could not sign in ('+(j.error||'error')+').';
      }catch(e){ m.textContent = 'Could not reach the server. Check your connection and try again.'; }
    };
    stage.querySelector('#lgGo').onclick = go;
    stage.querySelector('#lgCode').addEventListener('keydown', e=>{ if(e.key==='Enter') go(); });
  };
  step1('');
};
GM._cache = null;
GM.fetchBoard = async force=>{
  if(!GM.api) throw new Error('not connected');
  if(!force && GM._cache && Date.now()-GM._cache.t < 20000) return GM._cache.rows;
  const res = await fetch(GM.api+(GM.api.includes('?')?'&':'?')+'action=board&_='+Date.now());
  const j = await res.json(); if(!j.ok) throw new Error(j.error||'error');
  const rows = j.rows.map(r=>({day:String(r[0]), game:r[1], owner:r[2], score:Number(r[3]), detail:r[4]}));
  GM._cache = {t:Date.now(), rows}; return rows;
};
GM.post = async (game, score, detail, day)=>{
  const idn = GM.identity(); if(!GM.api || !idn) return {skipped:true};
  const res = await fetch(GM.api, {method:'POST', body:JSON.stringify({game, token:idn.token, score, detail:detail||'', day:day||GM.dayKey()})});
  const j = await res.json(); GM._cache = null;
  if(!j.ok && j.error==='login required'){ GM.store.set('identity', null); GM.cur = null; GM.refreshWho(); GM.status('Your sign-in expired. Sign in again the next time you start a game.'); }
  return j;
};
GM.flushPending = async ()=>{
  const q = GM.store.get('pending', []); if(!q.length || !GM.api || !GM.identity()) return;
  const keep = [];
  for(const it of q){ try{ const j = await GM.post(it.game, it.score, it.detail, it.day); if(j && !j.ok && /network|fetch/i.test(j.error||'')) keep.push(it); }catch(e){ keep.push(it); } }
  GM.store.set('pending', keep);
};
GM.submit = async (game, score, detail)=>{
  if(!GM.api || !(score>0) || !GM.identity()) return;
  try{
    const j = await GM.post(game, score, detail);
    if(j.ok){ GM.status(j.saved ? 'Score posted to the leaderboard.' : 'Score received.'); GM.renderBoard(); }
    else if(j.error!=='login required') GM.status('Leaderboard rejected the score ('+(j.error||'error')+').');
  }catch(e){
    const q = GM.store.get('pending', []); q.push({game, score, detail:detail||'', day:GM.dayKey()}); GM.store.set('pending', q.slice(-20));
    GM.status('Could not reach the leaderboard. The score will retry next time.');
  }
};
GM.postOnce = async (game, score, detail)=>{
  const flag = 'posted_'+game+'_'+GM.dayKey()+'_'+GM.who();
  if(!GM.api || !GM.identity() || GM.store.get(flag, false)) return;
  try{
    const j = await GM.post(game, score, detail);
    if(j.ok){ GM.store.set(flag, true); GM.status('Result posted to the leaderboard.'); GM.renderBoard(); }
    else if(j.error!=='login required') GM.status('Leaderboard rejected the result ('+(j.error||'error')+').');
  }catch(e){ GM.status('Could not reach the leaderboard.'); }
};
GM.todayPanel = async (box, game)=>{
  if(!GM.api) return;
  const div = document.createElement('div'); div.className = 'gm-today'; div.innerHTML = '<h4 class="gm-sub">Today’s results</h4><p class="note">Loading&hellip;</p>'; box.appendChild(div);
  try{
    const rows = (await GM.fetchBoard()).filter(r=>r.game===game && r.day===GM.dayKey()).sort((a,b)=>b.score-a.score);
    div.innerHTML = '<h4 class="gm-sub">Today’s results</h4>' + (rows.length ? `<table class="table-compact gm-table"><tbody>${rows.map(r=>`<tr><td>${GM.esc(GM.name(r.owner))}</td><td class="num-cell">${r.score}</td><td>${GM.esc(r.detail||'')}</td></tr>`).join('')}</tbody></table>` : '<p class="note">No results posted yet.</p>');
  }catch(e){ div.innerHTML = '<h4 class="gm-sub">Today’s results</h4><p class="note">Could not load results.</p>'; }
};
GM.initBoard = ()=>{ GM.flushPending(); GM.renderBoard(); };
GM.renderBoard = async ()=>{
  const el = document.getElementById('gmBoard'); if(!el) return;
  if(!GM.api){ el.hidden = true; return; }
  el.hidden = false;
  if(!el.dataset.ready){
    el.dataset.ready = '1';
    el.innerHTML = `<div class="gm-head"><h3>Today’s Leaderboard</h3><button class="gm-btn small" id="gmBoardRefresh">Refresh</button></div><div id="gmBoardBody"><p class="note">Loading&hellip;</p></div>`;
    el.querySelector('#gmBoardRefresh').onclick = ()=>{ GM._cache = null; GM.renderBoard(); };
  }
  const body = el.querySelector('#gmBoardBody');
  let rows; try{ rows = await GM.fetchBoard(); }catch(e){ body.innerHTML = '<p class="note">Could not load the leaderboard right now.</p>'; return; }
  const me = GM.me(), today = GM.dayKey();
  const todays = rows.filter(r=>r.day===today);
  // daily puzzles count at face value (0-5). Every other game turns into rank points among today's players:
  // 1st = 5, 2nd = 4, 3rd = 3, 4th = 2, everyone else who played = 1. Ties share the higher spot.
  const pts = {}; const add = (o,p)=>{ pts[o] = (pts[o]||0)+p; };
  const cell = {};
  todays.forEach(r=>{ (cell[r.owner] = cell[r.owner]||{})[r.game] = r.score; });
  todays.filter(r=>GM.DAILY.includes(r.game)).forEach(r=>add(r.owner, r.score));
  GM.COLS.filter(([g])=>!GM.DAILY.includes(g)).forEach(([g])=>{
    const rs = todays.filter(r=>r.game===g).sort((a,b)=>b.score-a.score);
    rs.forEach(r=>{ const rank = rs.filter(x=>x.score>r.score).length; add(r.owner, Math.max(1, 5-rank)); });
  });
  const owners = Object.keys(cell).sort((a,b)=>(pts[b]||0)-(pts[a]||0));
  if(!owners.length){ body.innerHTML = '<p class="note">Nobody has posted a score today. Be the first.</p>'; return; }
  const nameCell = o=>`<span class="gm-dot" style="background:${ownerColor(o)}"></span>${GM.esc(GM.name(o))}`;
  body.innerHTML = `<div class="table-wrap no-collapse"><table class="table-compact gm-table"><thead><tr><th>#</th><th>Team</th><th class="num-cell">Points</th>${GM.COLS.map(c=>`<th class="num-cell">${c[1]}</th>`).join('')}</tr></thead><tbody>${owners.map((o,i)=>`<tr${o===me?' class="gm-me-row"':''}><td>${i+1}</td><td>${nameCell(o)}</td><td class="num-cell">${pts[o]||0}</td>${GM.COLS.map(([g])=>`<td class="num-cell">${cell[o][g]!=null?cell[o][g]:'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="note">${owners.length} of ${GM.owners().length} teams have played today. Daily puzzles score 0 to 5 points (Trade Verdict 0 to 3). Arcade, trivia and ranking games pay 5, 4, 3 and 2 points to the top four scores and 1 point for everyone else who played. The board resets each day.</p>`;
};

function pageTrades(){
  if(!TRADES.length){
    return `
      <div class="section-title">Trades</div>
      <div class="card"><p class="note" style="margin:0">No trades entered yet. Send over the details of any trade worth tracking &mdash; date, teams involved, and who sent what &mdash; and I'll add it here.</p></div>
    `;
  }
  const years = [...new Set(TRADES.map(t=>t.year))].sort((a,b)=>b-a);
  const defaultYear = years[0];
  const sorted = [...TRADES].sort((a,b)=> new Date(b.date) - new Date(a.date));
  const defaultIndex = sorted.findIndex(t=>t.year===defaultYear);
  return `
    <div class="section-title">${iconSvg('trade')}Trades</div>

    <div class="section-title">${iconSvg('trade')}All-Time Trade Leaderboard <span class="sub">one row per team, Net Value in points above replacement</span></div>
    <div style="margin-bottom:24px">${renderTeamTradeLeaderboardHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Trade Partners <span class="sub">how often each pair of teams has traded</span></div>
    <div style="margin-bottom:24px">${renderTradePartnerMapHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Best &amp; Worst Trades <span class="sub">every side of every trade, ranked on Net Value</span></div>
    <div style="margin-bottom:24px">${renderBestWorstTradesHtml()}</div>

    <div class="section-title">${iconSvg('trade')}Trade Grades <span class="sub">points since the deal, with what the traded players had already done that season counted as part of the price &middot; 10 most recent shown</span></div>
    <div style="margin-bottom:8px">${renderTradeValueGradeHtml()}</div>
    <p class="note" style="margin:0 0 24px">Each player is worth the started points above replacement he scored for his new team after the trade, plus half of what he had scored earlier that same season. Got = worth of the players a team received; Gave Up = worth of the players it sent away; Net = Got minus Gave Up, so the two sides always mirror each other. Giving away a player who had been carrying a roster costs more than giving away one who was already cold. Draft picks are ignored. The leaderboard above counts after-trade points only.</p>

    <div class="section-title">Trade Network <span class="sub">line thickness = how often that pair has traded</span></div>
    <div class="card" style="margin-bottom:24px">${renderTradeNetworkSvg()}</div>

    <p class="note" style="margin:0 0 24px">Looking for a specific trade or a lopsided one? The <span class="team-name" style="cursor:pointer;display:inline" onclick="goToPage('Analytics',null,'')">Finder</span> on Analytics can filter every trade on record by team, player, year, and lopsidedness.</p>

    <div class="section-title">Trades by Year</div>
    <div style="margin-bottom:16px;display:flex;gap:10px;flex-wrap:wrap;">
      <select id="tradesYearPick" onchange="
        const y = +this.value;
        const picker = document.getElementById('tradesPickSelect');
        picker.innerHTML = renderTradePickerOptionsHtml(y);
        document.querySelectorAll('.trade-card').forEach(el=>{ el.style.display='none'; });
        if(picker.options.length){
          picker.selectedIndex = 0;
          const card = document.getElementById('tradecard-'+picker.value);
          if(card) card.style.display = '';
        }
        const wrap = document.getElementById('tradeLbWrap');
        if(wrap) wrap.innerHTML = renderTradeLeaderboardHtml(y);
      ">
        ${years.map(y=>`<option value="${y}" ${y===defaultYear?'selected':''}>${y}</option>`).join("")}
      </select>
      <select id="tradesPickSelect" onchange="
        document.querySelectorAll('.trade-card').forEach(el=>{ el.style.display='none'; });
        const card = document.getElementById('tradecard-'+this.value);
        if(card) card.style.display = '';
      ">
        ${renderTradePickerOptionsHtml(defaultYear)}
      </select>
    </div>

    <div class="section-title minor">Trade Leaderboard <span class="sub">this year's trades, best margin to closest</span></div>
    <div id="tradeLbWrap" style="margin-bottom:20px">${renderTradeLeaderboardHtml(defaultYear)}</div>

    ${sorted.map((t,i)=>{
      const grade = gradeTrade(t);
      const sg = v=>(v>0?'+':v<0?'\u2212':'')+Math.abs(v).toFixed(1);
      const sideLine = (owner, receivedList, net, recv, gave) => `<div><b>${currentTeamName(owner)}</b> got ${receivedList.join(", ")}${grade?` <span class="${net>0?'luck-pos':net<0?'luck-neg':''}" style="font-weight:700">(Net ${sg(net)} PAR</span><span class="note"> &middot; received ${recv.toFixed(1)}, gave up ${gave.toFixed(1)})</span>`:''}</div>`;
      const weekRows = (details, role) => details.flatMap(d => d.byWeek.map(w=>
        `<tr><td>${d.name}</td><td>${role}</td><td>${w.pos}</td><td class="num-cell">${w.year} Wk${w.week}</td><td class="num-cell">${w.bench?'bench':w.pts}</td><td class="num-cell">${w.bench?'0.0':sg(w.par)}</td></tr>`
      )).join("");
      return `
      <div class="card trade-card" id="tradecard-${i}" style="margin-bottom:8px;padding:9px 14px;border-top:2px solid var(--gold);${i===defaultIndex?'':'display:none'}">
        <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:11px;margin-bottom:3px">
          <span style="font-weight:800;letter-spacing:.5px;color:var(--gold-deep)">${t.year}</span>
          <span class="note" style="font-size:11px">${t.date}</span>
        </div>
        <div style="font-size:13px;line-height:1.5">
          ${sideLine(t.teamA, t.sentB, grade?grade.aNet:0, grade?grade.aRecvPar:0, grade?grade.aGivenPar:0)}
          ${sideLine(t.teamB, t.sentA, grade?grade.bNet:0, grade?grade.bRecvPar:0, grade?grade.bGivenPar:0)}
          ${grade&&grade.inProgress?`<div class="note" style="font-size:11px;margin-top:3px">In progress &mdash; still being graded as the season plays out.</div>`:''}
        </div>
        ${!grade?`<p class="note" style="margin-top:5px;font-size:12px">No weekly scoring data on record for ${t.year} to grade this trade.</p>`:''}
        ${t.note?`<p class="note" style="margin-top:5px;font-size:12px">${t.note}</p>`:''}
        ${grade?`
        <div style="cursor:pointer;font-size:11px;font-weight:700;color:var(--gold-deep);margin-top:6px;" onclick="
          const b=this.nextElementSibling; const open=b.style.display==='block'; b.style.display=open?'none':'block';
          this.querySelector('.tw-arrow').style.transform=open?'rotate(0deg)':'rotate(180deg)';
        ">Week-by-week <span class="tw-arrow" style="display:inline-block;transition:transform .15s">&#9662;</span></div>
        <div style="display:none;margin-top:6px">
          <div class="table-wrap"><table class="sortable">
            <thead><tr><th>Player</th><th>Role</th><th>Pos</th><th class="num-cell">Week</th><th class="num-cell">Pts</th><th class="num-cell" data-tip="Points minus that week's replacement line at his position.">PAR</th></tr></thead>
            <tbody>${weekRows(grade.aDetails,'Got (A)')}${weekRows(grade.bDetails,'Got (B)')}</tbody>
          </table></div>
          <div class="note" style="font-size:12px;margin-top:6px">Gave up (counted wherever they played afterward): ${[...grade.aGaveDetails.map(d=>`${currentTeamName(t.teamA)}: ${d.name} ${d.games} started gm, ${d.par>=0?'+':'\u2212'}${Math.abs(d.par).toFixed(1)} PAR`),...grade.bGaveDetails.map(d=>`${currentTeamName(t.teamB)}: ${d.name} ${d.games} started gm, ${d.par>=0?'+':'\u2212'}${Math.abs(d.par).toFixed(1)} PAR`)].join(' &middot; ')||'none'}</div>
        </div>`:''}
      </div>
    `;}).join("")}

    <div class="footnotes">
      <p><b>Net Value</b> is measured in points above replacement (PAR): a started week is worth the player's points minus that week's replacement line at his position (QB12, RB30, WR30, TE12, K12, the same lines as Player WAR). <b>Received:</b> PAR from the players a team got, counted while that team keeps them on its roster, starting the week the trade took effect. A benched week counts 0. <b>Given up:</b> PAR from the players a team sent away, counted whenever another team starts them after the trade, in this season and every later one. <b>Net Value</b> = received minus given up; positive means the team came out ahead. Because given-up players keep counting after they leave the other team and received players stop counting when they leave yours, most trades read negative. Compare teams with each other, not against zero. Draft picks are ignored.</p>
    </div>
  `;
}

function renderDraftBoard(picks){
  // picks: array of {round, pick, teamOwner, player, position}
  const rounds = [...new Set(picks.map(p=>p.round))].sort((a,b)=>a-b);
  return rounds.map(rnd=>`
    <div class="report-section" style="border-top:2px solid var(--gold);padding-top:10px;margin-top:10px;">
      <h4 style="margin-top:0">Round ${rnd}</h4>
      <table>
        <thead><tr><th class="num-cell" style="text-align:left">Pick</th><th>Team</th><th>Player</th></tr></thead>
        <tbody>
          ${picks.filter(p=>p.round===rnd).sort((a,b)=>a.pick-b.pick).map(p=>`<tr>
            <td>${p.pick}</td><td class="team-name">${currentTeamName(p.teamOwner)}</td><td>${p.player}${p.position?` <span class="note">(${p.position})</span>`:''}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `).join("");
}

// Poster-style "big board" alternative to the round-by-round table above --
// columns are teams (in draft-slot order), rows are rounds, one cell per
// pick. Reads off the same DRAFTS[year].picks/.order data, just laid out
// like a wall-chart draft board instead of a stacked table.
function renderDraftBigBoard(picks, order){
  const rounds = [...new Set(picks.map(p=>p.round))].sort((a,b)=>a-b);
  const byRoundTeam = {};
  picks.forEach(p=>{ byRoundTeam[`${p.round}-${p.teamOwner}`] = p; });
  return `
    <div class="table-wrap">
    <div style="display:grid;grid-template-columns:44px repeat(${order.length}, minmax(96px,1fr));gap:3px;min-width:${96*order.length+44}px">
      <div></div>
      ${order.map(id=>`<div style="text-align:center;font-weight:800;font-size:11px;color:${ownerColor(id)};padding:4px 2px;white-space:nowrap;">${currentTeamName(id)}</div>`).join("")}
      ${rounds.map(rnd=>`
        <div style="display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:var(--muted)">R${rnd}</div>
        ${order.map(id=>{
          const p = byRoundTeam[`${rnd}-${id}`];
          return `<div style="background:var(--panel2);border:1px solid var(--line);border-top:3px solid ${ownerColor(id)};border-radius:6px;padding:5px 6px;font-size:11px;min-height:36px;">
            ${p ? `<div style="font-weight:700">${p.player}</div><div class="note" style="font-size:10px">${p.position||''}</div>` : '<span class="note">&mdash;</span>'}
          </div>`;
        }).join("")}
      `).join("")}
    </div>
    </div>
  `;
}

