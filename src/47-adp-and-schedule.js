// ===================== ADP vs finish (draft value) and the rest-of-season schedule =====================
// Both sections fill in the first time they open (MODEL_MOUNTS, see 46-model-pages.js).
function adpSeasonPoints(y){
  const tot = {}, wks = PLAYER_SCORES[y] || {};
  Object.keys(wks).forEach(w=>{ const teams = wks[w]; Object.keys(teams).forEach(t=>(teams[t]||[]).forEach(r=>{
    const k = _exNorm(r.name)+'|'+r.pos; const o = tot[k] || (tot[k] = {name:r.name, pos:r.pos, pts:0, g:0}); o.pts += r.pts||0; o.g += 1; })); });
  return tot;
}
// One row per draft pick with an ADP: where the player was expected to go, where the league took him, and where he finished.
function adpValueRows(y){
  const d = DRAFTS[y], adp = (typeof ADP_FP!=='undefined' && ADP_FP[y]) || [];
  if(!d || !d.picks || !adp.length) return null;
  const pts = adpSeasonPoints(y);
  const adpIdx = {}; adp.forEach(r=>{ adpIdx[_exNorm(r[0])+'|'+r[1]] = r; });
  const posAdpRank = {}; const byPos = {}; adp.forEach(r=>{ (byPos[r[1]] = byPos[r[1]] || []).push(r); });
  Object.keys(byPos).forEach(p=>byPos[p].sort((a,b)=>a[3]-b[3]).forEach((r,i)=>{ posAdpRank[_exNorm(r[0])+'|'+r[1]] = i+1; }));
  // finish rank among every rostered player at the position, by total points
  const finish = {}; const lists = {};
  Object.keys(pts).forEach(k=>{ const o = pts[k]; (lists[o.pos] = lists[o.pos] || []).push(o); });
  Object.keys(lists).forEach(p=>lists[p].sort((a,b)=>b.pts-a.pts).forEach((o,i)=>{ finish[_exNorm(o.name)+'|'+o.pos] = i+1; }));
  const rows = [];
  d.picks.forEach((p,i)=>{
    if(p.position==='D/ST' || p.position==='K') return;
    const k = _exNorm(p.player)+'|'+p.position, a = adpIdx[k]; if(!a) return;
    const pl = pts[k], fr = finish[k]; if(!pl || !fr) return;
    const pa = posAdpRank[k];
    rows.push({name:p.player, pos:p.position, owner:p.teamOwner, overall:i+1, adp:a[3], reach:+(a[3]-(i+1)).toFixed(1), posAdp:pa, posFinish:fr, jump:pa-fr, pts:pl.pts, g:pl.g});
  });
  return rows;
}
function adpValueHtml(y){
  const rows = adpValueRows(y);
  if(!rows || !rows.length) return `<p class="note">No FantasyPros ADP is on file for ${y}.</p>`;
  const ppg = r=>r.g ? r.pts/r.g : 0;
  const tr = r=>`<tr><td>${r.name} <span class="note">${r.pos}</span></td><td>${currentTeamName(r.owner)}</td><td class="num-cell">${r.overall}</td><td class="num-cell">${r.adp.toFixed(1)}</td><td class="num-cell">${r.pos}${r.posAdp}</td><td class="num-cell">${r.pos}${r.posFinish}</td><td class="num-cell ${r.jump>=0?'luck-pos':'luck-neg'}">${r.jump>0?'+':''}${r.jump}</td><td class="num-cell">${r.pts.toFixed(0)}</td></tr>`;
  const head = '<thead><tr><th>Player</th><th>Team</th><th>Pick</th><th>ADP</th><th>ADP rank</th><th>Finish</th><th>Jump</th><th>Pts</th></tr></thead>';
  const table = list=>`<div class="table-wrap"><table class="table-compact">${head}<tbody>${list.map(tr).join('')}</tbody></table></div>`;
  const sorted = rows.slice().sort((a,b)=>b.jump-a.jump), top = sorted.slice(0,10), bot = sorted.slice(-10).reverse();
  const reaches = rows.slice().sort((a,b)=>a.reach-b.reach).slice(0,6);
  // by team: average jump of picks, weighted equally
  const by = {}; rows.forEach(r=>{ const o = by[r.owner] || (by[r.owner] = {owner:r.owner, n:0, j:0, pts:0}); o.n++; o.j += r.jump; o.pts += r.pts; });
  const teams = Object.values(by).filter(o=>o.owner!=='rm2').sort((a,b)=>b.j/b.n-a.j/a.n);
  const partial = (currentSeasonInProgressYear()===+y) ? '<p class="note">This season is still being played, so finish ranks are through the weeks completed.</p>' : '';
  return `${partial}<p class="note">Jump is the player's rank among his position's ADP minus his rank among his position's finishers, so +10 means he finished ten spots better than the room expected. Finish compares total points among all rostered players at the position. Kickers and defenses are left out.</p>
    <h3 style="margin:14px 0 6px">Biggest hits</h3>${table(top)}
    <h3 style="margin:18px 0 6px">Biggest busts</h3>${table(bot)}
    <h3 style="margin:18px 0 6px">Team draft report by average jump</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th>Picks</th><th>Avg jump</th><th>Pts from picks</th></tr></thead><tbody>${teams.map(o=>`<tr><td>${currentTeamName(o.owner)}</td><td class="num-cell">${o.n}</td><td class="num-cell ${o.j>=0?'luck-pos':'luck-neg'}">${(o.j/o.n>0?'+':'')+(o.j/o.n).toFixed(1)}</td><td class="num-cell">${o.pts.toFixed(0)}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin:18px 0 6px">Biggest reaches (taken well before ADP)</h3>${table(reaches)}`;
}
function mountAdpValue(body){
  const ys = Object.keys(ADP_FP||{}).filter(y=>DRAFTS[y]&&DRAFTS[y].picks&&DRAFTS[y].picks.length).map(Number).sort((a,b)=>b-a);
  if(!ys.length){ body.innerHTML = '<p class="note">No ADP file is loaded.</p>'; return; }
  body.innerHTML = `<div style="margin-bottom:8px"><label class="note">Draft year <select id="adpYear">${ys.map(y=>`<option value="${y}">${y}</option>`).join('')}</select></label></div><div id="adpBody"></div>`;
  const draw = ()=>{ document.getElementById('adpBody').innerHTML = adpValueHtml(document.getElementById('adpYear').value); };
  document.getElementById('adpYear').addEventListener('change', draw); draw();
}

// ---- Rest of season ----
// For every player on a team's latest roster: NFL team, bye week, and each remaining week's opponent with the line.
function rosRoster(y, owner){
  const wks = Object.keys(PLAYER_SCORES[y]||{}).map(Number).sort((a,b)=>b-a);
  for(const w of wks){ const t = PLAYER_SCORES[y][w]; const key = Object.keys(t).find(k=>ownerForTeam(y,k)===owner); if(key && t[key] && t[key].length) return {week:w, rows:t[key].slice()}; }
  return null;
}
function rosHtml(y, owner){
  const M = nflm(y), S = M && M.sched; if(!S) return '<p class="note">The schedule scrape has not run yet. It runs with the weekly box-score job.</p>';
  const R = rosRoster(y, owner); if(!R) return '<p class="note">No roster on file.</p>';
  const last = R.week, ws = Object.keys(S.weeks).map(Number).filter(w=>w>Math.max(last, M.through||0)).sort((a,b)=>a-b);
  const order = {QB:0,RB:1,WR:2,TE:3,'D/ST':4,K:5};
  const rows = R.rows.filter(r=>r.pos!=='D/ST' || true).sort((a,b)=>(order[a.pos]??9)-(order[b.pos]??9) || b.pts-a.pts);
  const teamOf = r=>{ if(r.pos==='D/ST'){ return r.i!=null ? String(-r.i-16000) : null; } const rec = M.pl[r.i]; return rec ? String(rec.t) : null; };
  const lineTxt = (g, tid)=>{ if(!g) return ''; const s = g.sp; return s==null ? '' : (s>0?'-':'+')+Math.abs(s).toFixed(1).replace(/\.0$/,''); };
  const head = `<thead><tr><th>Player</th><th>Team</th><th>Bye</th>${ws.map(w=>`<th class="num-cell"${w>=15&&w<=17?' style="background:var(--surface-2,#eef)"':''}>Wk ${w}${w>=15&&w<=17?'*':''}</th>`).join('')}</tr></thead>`;
  const byeCount = {};
  const body = rows.map(r=>{
    const tid = teamOf(r), ab = tid && S.abbr[tid], bye = tid && S.bye[tid];
    if(bye) byeCount[bye] = (byeCount[bye]||0) + (r.bench?0:1);
    const cells = ws.map(w=>{ const g = tid && S.weeks[w] && S.weeks[w][tid]; if(!g) return `<td class="num-cell note">${tid?'BYE':''}</td>`;
      return `<td class="num-cell" style="white-space:nowrap">${g.h?'':'@'}${S.abbr[g.o]||'?'} <span class="note">${lineTxt(g, tid)}</span></td>`; }).join('');
    return `<tr><td>${r.name} <span class="note">${r.pos}</span></td><td>${ab||''}</td><td class="num-cell">${bye||''}</td>${cells}</tr>`; }).join('');
  const byes = Object.keys(byeCount).sort((a,b)=>a-b).map(w=>`Wk ${w}: ${byeCount[w]} starters out`).join(' &middot; ');
  return `<p class="note">Roster as of week ${R.week}. Line is the betting spread for the player's team (minus means favored). Weeks marked * are the fantasy playoffs.${byes ? ' Byes among starters: '+byes+'.' : ''}</p>
    <div class="table-wrap"><table class="table-compact">${head}<tbody>${body}</tbody></table></div>`;
}
function mountRos(body){
  const y = modelYear(), owners = allOwnerIdsSorted().filter(o=>o!=='rm2');
  body.innerHTML = `<div style="margin-bottom:8px"><label class="note">Team <select id="rosOwner">${owners.map(o=>`<option value="${o}">${currentTeamName(o)}</option>`).join('')}</select></label></div><div id="rosBody"></div>`;
  const draw = ()=>{ document.getElementById('rosBody').innerHTML = rosHtml(y, document.getElementById('rosOwner').value); };
  document.getElementById('rosOwner').addEventListener('change', draw); draw();
}
function extrasSectionsHtml(){
  const sec = (id, title, sub) => `<div id="${id}" class="section-title" style="margin-top:28px">${title} <span class="sub">${sub}</span></div><div id="${id}-body" class="model-body"><p class="note">Loading&hellip;</p></div>`;
  return sec('jump-adpvalue','ADP vs Finish','what each pick cost against what the player scored') + sec('jump-ros','Rest of Season','byes and opponents for every rostered player');
}
Object.assign(MODEL_MOUNTS, {'jump-adpvalue':mountAdpValue, 'jump-ros':mountRos});

// ===================== Waiver pickup value =====================
// For every add: the points the player scored for that owner from the claim until he left the roster, and how many of those were started.
// Every drop is measured over the same weeks: what the dropped player scored in a lineup anywhere in the league.
let _wvCache = null;
function waiverIndex(y){
  const by = {}, wks = PLAYER_SCORES[y] || {};
  Object.keys(wks).forEach(w=>{ const t = wks[w]; Object.keys(t).forEach(team=>{ const o = ownerForTeam(y, team); (t[team]||[]).forEach(r=>{
    const k = _exNorm(r.name); ((by[k] = by[k] || {})[w] = by[k][w] || []).push({o, pts:r.pts||0, st:!r.bench && r.slotId!==21}); }); }); });
  return by;
}
function waiverValues(){
  if(_wvCache) return _wvCache;
  const out = [], idx = {};
  (typeof WAIVER_MOVES!=='undefined' ? WAIVER_MOVES : []).forEach(m=>{
    if(m.owner==='rm2') return; const y = m.year; if(!PLAYER_SCORES[y]) return; const I = idx[y] || (idx[y] = waiverIndex(y));
    const maxW = Math.max(...Object.keys(PLAYER_SCORES[y]).map(Number));
    (m.add||[]).forEach(name=>{
      const k = _exNorm(name), rows = I[k]; if(!rows) return;
      let w = m.week; if(!(rows[w]||[]).some(r=>r.o===m.owner)) w = m.week+1;
      let pts = 0, st = 0, n = 0, last = w;
      for(; w<=maxW; w++){ const r = (rows[w]||[]).find(x=>x.o===m.owner); if(!r) break; pts += r.pts; if(r.st) st += r.pts; n++; last = w; }
      if(!n) return;
      // the players dropped in the same move, over the same weeks, in anyone's starting lineup
      let lost = 0; const gone = [];
      (m.drop||[]).forEach(d=>{ const dr = I[_exNorm(d)]; let s = 0; if(dr) for(let x=last-n+1; x<=last; x++) (dr[x]||[]).forEach(r=>{ if(r.st) s += r.pts; }); lost += s; gone.push(d+' '+s.toFixed(0)); });
      out.push({year:y, week:m.week, owner:m.owner, name, bid:m.bid||0, weeks:n, pts, st, lost, net:st-lost, dropped:(m.drop||[]).join(', ')});
    });
  });
  return _wvCache = out;
}
function waiverHtml(y){
  const all = waiverValues().filter(r=>y==='all' || r.year===+y);
  if(!all.length) return '<p class="note">No claims on file.</p>';
  const tr = r=>`<tr><td>${r.name}${y==='all'?` <span class="note">${r.year}</span>`:''}</td><td>${currentTeamName(r.owner)}</td><td class="num-cell">${r.week}</td><td class="num-cell">${r.weeks}</td><td class="num-cell">${r.st.toFixed(1)}</td><td class="num-cell">${r.lost.toFixed(1)}</td><td class="num-cell ${r.net>=0?'luck-pos':'luck-neg'}">${r.net>=0?'+':''}${r.net.toFixed(1)}</td><td class="note">${r.dropped||''}</td></tr>`;
  const head = '<thead><tr><th>Added</th><th>Team</th><th>Week</th><th>Wks held</th><th>Started pts</th><th>Dropped player pts</th><th>Net</th><th>Dropped</th></tr></thead>';
  const tbl = list=>`<div class="table-wrap"><table class="table-compact">${head}<tbody>${list.map(tr).join('')}</tbody></table></div>`;
  const byNet = all.slice().sort((a,b)=>b.net-a.net);
  const own = {}; all.forEach(r=>{ const o = own[r.owner] || (own[r.owner] = {owner:r.owner, n:0, st:0, net:0, hit:0}); o.n++; o.st += r.st; o.net += r.net; if(r.st>=20) o.hit++; });
  const owners = Object.values(own).sort((a,b)=>b.net-a.net);
  return `<p class="note">Started pts counts only the weeks the player was in the owner's starting lineup after the claim, until he left the roster. Dropped player pts is what the players cut in the same move scored in anyone's starting lineup over those same weeks. Net is the difference. A claim that cost nothing to make still shows its points, since the roster spot was the price. Hit means 20 or more started points.</p>
    <h3 style="margin:14px 0 6px">Best pickups</h3>${tbl(byNet.slice(0,12))}
    <h3 style="margin:18px 0 6px">Worst swaps</h3>${tbl(byNet.slice(-8).reverse())}
    <h3 style="margin:18px 0 6px">By team</h3>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Team</th><th>Claims</th><th>Hits</th><th>Started pts</th><th>Net pts</th><th>Net per claim</th></tr></thead><tbody>${owners.map(o=>`<tr><td>${currentTeamName(o.owner)}</td><td class="num-cell">${o.n}</td><td class="num-cell">${o.hit}</td><td class="num-cell">${o.st.toFixed(0)}</td><td class="num-cell ${o.net>=0?'luck-pos':'luck-neg'}">${o.net>=0?'+':''}${o.net.toFixed(0)}</td><td class="num-cell">${(o.net/o.n).toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
}
function mountWaiver(body){
  const ys = [...new Set(waiverValues().map(r=>r.year))].sort((a,b)=>b-a);
  body.innerHTML = `<div style="margin-bottom:8px"><label class="note">Season <select id="wvYear"><option value="all">All seasons</option>${ys.map(y=>`<option value="${y}">${y}</option>`).join('')}</select></label></div><div id="wvBody"></div>`;
  const draw = ()=>{ document.getElementById('wvBody').innerHTML = waiverHtml(document.getElementById('wvYear').value); };
  document.getElementById('wvYear').addEventListener('change', draw); draw();
}

// ===================== Does the draft decide the season? =====================
function rankCorr(a, b){
  const rk = v=>{ const s = v.map((x,i)=>[x,i]).sort((p,q)=>p[0]-q[0]), r = []; let i = 0; while(i<s.length){ let j = i; while(j+1<s.length && s[j+1][0]===s[i][0]) j++; const m = (i+j)/2+1; for(let k=i;k<=j;k++) r[s[k][1]] = m; i = j+1; } return r; };
  const x = rk(a), y = rk(b), n = x.length, mx = x.reduce((p,c)=>p+c,0)/n, my = y.reduce((p,c)=>p+c,0)/n;
  let sxy = 0, sxx = 0, syy = 0; for(let i=0;i<n;i++){ sxy += (x[i]-mx)*(y[i]-my); sxx += (x[i]-mx)**2; syy += (y[i]-my)**2; }
  return sxx&&syy ? sxy/Math.sqrt(sxx*syy) : null;
}
function draftGradeRows(y){
  const rows = adpValueRows(y); if(!rows||!rows.length) return null;
  const sl = computeStandingsThroughWeek(y, 99).filter(r=>r.owner!=='rm2'), st = {}; sl.forEach(r=>{ st[r.owner] = r; }); const order = sl.map(r=>r.owner);
  const by = {}; rows.forEach(r=>{ const o = by[r.owner] || (by[r.owner] = {owner:r.owner, n:0, j:0, pts:0}); o.n++; o.j += r.jump; o.pts += r.pts; });
  const list = order.filter(o=>by[o]).map(o=>({owner:o, rank:order.indexOf(o)+1, w:st[o].w, l:st[o].l, avg:by[o].j/by[o].n, pts:by[o].pts, n:by[o].n}));
  return list;
}
function draftGradeHtml(){
  const ys = Object.keys(ADP_FP||{}).map(Number).filter(y=>DRAFTS[y]&&PLAYER_SCORES[y]).sort((a,b)=>b-a);
  const parts = [], corr = [];
  ys.forEach(y=>{ const L = draftGradeRows(y); if(!L||L.length<6) return;
    const done = !(currentSeasonInProgressYear()===y);
    const c1 = rankCorr(L.map(r=>-r.avg), L.map(r=>r.rank)), c2 = rankCorr(L.map(r=>-r.pts), L.map(r=>r.rank));
    corr.push({y, c1, c2, done});
    parts.push(`<h3 style="margin:18px 0 6px">${y}${done?'':' <span class="note">through the weeks played</span>'}</h3><div class="table-wrap"><table class="table-compact"><thead><tr><th>Finish</th><th>Team</th><th>Record</th><th>Avg jump</th><th>Pts from picks</th><th>Draft grade rank</th></tr></thead><tbody>${
      L.map(r=>`<tr><td class="num-cell">${r.rank}</td><td>${currentTeamName(r.owner)}</td><td class="num-cell">${r.w}&ndash;${r.l}</td><td class="num-cell ${r.avg>=0?'luck-pos':'luck-neg'}">${r.avg>=0?'+':''}${r.avg.toFixed(1)}</td><td class="num-cell">${r.pts.toFixed(0)}</td><td class="num-cell">${L.slice().sort((a,b)=>b.avg-a.avg).indexOf(r)+1}</td></tr>`).join('')}</tbody></table></div>`); });
  if(!parts.length) return '<p class="note">No drafts with ADP on file.</p>';
  const f = v=>v==null?'&mdash;':(v>=0?'+':'')+v.toFixed(2);
  const tot1 = corr.reduce((a,c)=>a+(c.c1||0),0)/corr.length, tot2 = corr.reduce((a,c)=>a+(c.c2||0),0)/corr.length;
  return `<p class="note">Draft grade is the average Jump of a team's picks (see ADP vs Finish). The correlations below are rank correlations between the draft measure and the regular-season finish: +1 means the better the draft, the better the finish, 0 means no link. Pts from picks is the season total of the players a team drafted, wherever they ended up. Twelve teams per year is a small sample, so one season can swing a lot.</p>
    <div class="table-wrap"><table class="table-compact"><thead><tr><th>Season</th><th>Avg jump vs finish</th><th>Pts from picks vs finish</th></tr></thead><tbody>${corr.map(c=>`<tr><td>${c.y}${c.done?'':' <span class="note">partial</span>'}</td><td class="num-cell">${f(c.c1)}</td><td class="num-cell">${f(c.c2)}</td></tr>`).join('')}<tr><td><b>Average</b></td><td class="num-cell"><b>${f(tot1)}</b></td><td class="num-cell"><b>${f(tot2)}</b></td></tr></tbody></table></div>${parts.join('')}`;
}
function extrasSectionsHtml2(){
  const sec = (id, title, sub) => `<div id="${id}" class="section-title" style="margin-top:28px">${title} <span class="sub">${sub}</span></div><div id="${id}-body" class="model-body"><p class="note">Loading&hellip;</p></div>`;
  return sec('jump-waiver','Waiver Pickup Value','points each claim produced against the player cut') + sec('jump-draftgrade','Draft Grade vs Finish','does a good draft show up in the standings');
}
Object.assign(MODEL_MOUNTS, {'jump-waiver':mountWaiver, 'jump-draftgrade':body=>{ body.innerHTML = draftGradeHtml(); }});

// ---- Hit rate by round: how often a pick in each round finished in the top 12, 24 or 36 at his position ----
let _hrTier = 12;
function hitRateRows(){
  const rows = [];
  draftValueYears().forEach(y=>{
    const pts = adpSeasonPoints(y), lists = {}, finish = {};
    Object.keys(pts).forEach(k=>{ const o = pts[k]; (lists[o.pos] = lists[o.pos] || []).push(o); });
    Object.keys(lists).forEach(ps=>lists[ps].sort((a,b)=>b.pts-a.pts).forEach((o,i)=>{ finish[_exNorm(o.name)+'|'+o.pos] = i+1; }));
    DRAFTS[y].picks.forEach(p=>{
      if(p.position==='D/ST' || p.position==='K') return;
      const fr = finish[_exNorm(p.player)+'|'+p.position];
      rows.push({year:y, round:p.round, pos:p.position, fin: fr || 999});   // a drafted player who never appears in a lineup log counts as a miss
    });
  });
  return rows;
}
function hitRateBodyHtml(){
  const rows = hitRateRows(), T = _hrTier, POS = ['QB','RB','WR','TE'];
  if(!rows.length) return '<p class="note">No completed drafts with weekly scoring are on file.</p>';
  const rounds = [...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b);
  const pct = (n,d)=>d ? Math.round(100*n/d)+'%' : '<span class="note">&ndash;</span>';
  const shade = (n,d)=>{ if(!d) return ''; const v = n/d; return ` style="background:rgba(176,138,60,${(v*0.5).toFixed(2)})"`; };
  const body = rounds.map(r=>{
    const all = rows.filter(x=>x.round===r), hit = x=>x.fin<=T;
    const cells = POS.map(ps=>{ const g = all.filter(x=>x.pos===ps), h = g.filter(hit).length;
      return `<td class="num-cell"${shade(h,g.length)} title="${h} of ${g.length}">${g.length?pct(h,g.length)+' <span class="note">('+g.length+')</span>':'<span class="note">&ndash;</span>'}</td>`; }).join('');
    const h12 = all.filter(x=>x.fin<=12).length, h24 = all.filter(x=>x.fin<=24).length, h36 = all.filter(x=>x.fin<=36).length;
    return `<tr><td class="num-cell"><b>${r}</b></td><td class="num-cell">${all.length}</td><td class="num-cell">${pct(h12,all.length)}</td><td class="num-cell">${pct(h24,all.length)}</td><td class="num-cell">${pct(h36,all.length)}</td>${cells}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="table-compact"><thead><tr><th class="num-cell">Round</th><th class="num-cell">Picks</th><th class="num-cell">Top 12</th><th class="num-cell">Top 24</th><th class="num-cell">Top 36</th>${POS.map(p=>`<th class="num-cell" title="Share of ${p} picks in this round that finished top ${T} at ${p}">${p} top ${T}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
    <p class="note">${rows.length} picks across ${draftValueYears().join(', ')}. Finish is the player's rank at his position by total points while on any league roster; the position columns use the tier you pick above, with the number of picks in parentheses.</p>`;
}
function hrSetTier(t){ _hrTier = t; const el = document.getElementById('hrBody'); if(el) el.innerHTML = hitRateBodyHtml(); document.querySelectorAll('[data-hrtier]').forEach(b=>b.classList.toggle('active', +b.dataset.hrtier===t)); }
function hitRateHtml(){
  return `<div class="chart-toolbar" style="margin-bottom:8px"><span class="note" style="margin:0">Position columns show</span>${[12,24,36].map(t=>`<button type="button" class="toggle-btn${t===_hrTier?' active':''}" data-hrtier="${t}" onclick="hrSetTier(${t})">Top ${t}</button>`).join('')}</div><div id="hrBody">${hitRateBodyHtml()}</div>`;
}
