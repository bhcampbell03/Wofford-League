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
