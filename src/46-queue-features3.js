/* ============ ANALYTICS ADDITIONS (2): parity report, wins Sankey, market inefficiency, roster construction ============ */
// Ryan Methot (rm2) is left out of every table. Everything here reads data already on the site.

// Started points by owner, year and player: QF_PTS[year][owner][normalized name] = {name, pos, wk:{week: points}}; bench points kept apart for the bench-regret measure.
let _qfPts = null;
function qfPts(){
  if(_qfPts) return _qfPts;
  const out = {};
  Object.keys(PLAYER_SCORES).map(Number).forEach(y=>{
    const yo = out[y] = {};
    Object.keys(PLAYER_SCORES[y]).forEach(w=>{ const teams = PLAYER_SCORES[y][w];
      Object.keys(teams).forEach(t=>{ const o = ownerForTeam(y,t); if(!o || o==='rm2') return; const oo = yo[o] || (yo[o] = {});
        (teams[t]||[]).forEach(p=>{ const k = _exNorm(p.name)+'|'+p.pos, r = oo[k] || (oo[k] = {name:p.name, pos:p.pos, wk:{}, bn:{}});
          if(p.bench) r.bn[w] = (r.bn[w]||0) + (p.pts||0); else r.wk[w] = (r.wk[w]||0) + (p.pts||0); }); }); });
  });
  return _qfPts = out;
}
const qfStartedTotal = (y,o,key,fromWeek)=>{ const r = (qfPts()[y]||{})[o] && qfPts()[y][o][key]; if(!r) return 0; let t = 0; Object.keys(r.wk).forEach(w=>{ if(+w>=(fromWeek||0)) t += r.wk[w]; }); return t; };
const qfKeyOf = (raw, posGuess)=>{ const m = String(raw).match(/\((?:[A-Z0-9]+)\s+([A-Z\/]+)\)\s*$/); return _exNorm(raw)+'|'+(m?m[1]:posGuess||''); };
const qfSum = a=>a.reduce((t,x)=>t+x,0), qfMean = a=>a.length?qfSum(a)/a.length:0;
const qfCorr = (xs,ys)=>{ const mx = qfMean(xs), my = qfMean(ys); let sxy = 0, sxx = 0, syy = 0; xs.forEach((x,i)=>{ sxy += (x-mx)*(ys[i]-my); sxx += (x-mx)**2; syy += (ys[i]-my)**2; }); return sxx&&syy ? sxy/Math.sqrt(sxx*syy) : 0; };

// One row per owner-season: record, points and the all-play expectation.
let _qfOY = null;
function qfOwnerYears(){
  if(_qfOY) return _qfOY;
  const out = [];
  qfYears().forEach(y=>{
    const games = qfRegularGames(y), weeks = {};
    (MATCHUPS[y]||[]).filter(wk=>!wk.playoff).forEach(wk=>{ const sc = {}; wk.g.forEach(([ta,sa,tb,sb])=>{ const a = ownerForTeam(y,ta), b = ownerForTeam(y,tb); if(a&&a!=='rm2'&&!(sa===0&&sb===0)) sc[a] = sa; if(b&&b!=='rm2'&&!(sa===0&&sb===0)) sc[b] = sb; }); weeks[wk.w] = sc; });
    const rec = {};
    games.forEach(g=>{ [[g.a,g.sa,g.sb],[g.b,g.sb,g.sa]].forEach(([o,pf,pa])=>{ const r = rec[o] || (rec[o] = {o, y, g:0, w:0, pf:0, pa:0, xw:0}); r.g++; r.pf += pf; r.pa += pa; if(pf>pa) r.w++; else if(pf===pa) r.w += 0.5; }); });
    Object.values(weeks).forEach(sc=>{ const os = Object.keys(sc); os.forEach(o=>{ if(!rec[o]) return; const beat = os.filter(x=>x!==o && sc[x]<sc[o]).length + 0.5*os.filter(x=>x!==o && sc[x]===sc[o]).length; if(os.length>1) rec[o].xw += beat/(os.length-1); }); });
    Object.values(rec).forEach(r=>out.push(r));
  });
  return _qfOY = out;
}

/* ---------- parity and competitive balance report ---------- */
function parityReportHtml(){
  const rows = qfYears().map(y=>{
    const rs = qfOwnerYears().filter(r=>r.y===y); if(rs.length<6) return null;
    const G = qfMean(rs.map(r=>r.g)), pct = rs.map(r=>r.w/r.g), obs = Math.sqrt(qfMean(pct.map(p=>(p-qfMean(pct))**2)));
    const ideal = Math.sqrt(0.25/G), skill = Math.sqrt(Math.max(0, obs*obs-ideal*ideal));
    const ap = rs.map(r=>r.xw/r.g), apSd = Math.sqrt(qfMean(ap.map(p=>(p-qfMean(ap))**2)));
    const ppg = rs.map(r=>r.pf/r.g), ppgSd = Math.sqrt(qfMean(ppg.map(p=>(p-qfMean(ppg))**2)));
    const near = rs.filter(r=>Math.abs(r.w-r.g/2)<=1.5).length, sorted = pct.slice().sort((a,b)=>b-a);
    const luckSwing = Math.max(...rs.map(r=>Math.abs(r.w-r.xw)));
    return {y, n:rs.length, obs, ideal, ratio:obs/ideal, skill, share:obs?skill*skill/(obs*obs):0, apSd, ppgSd, near, gap:sorted[0]-sorted[sorted.length-1], luckSwing, prov:isProvisionalYear(y)};
  }).filter(Boolean);
  if(!rows.length) return '';
  const f2 = x=>x.toFixed(3), f1 = x=>x.toFixed(1);
  return `<div class="card" style="padding:12px 16px;margin-top:8px">
    <p class="note" style="margin:0 0 8px">Parity splits the spread of win percentages into what pure luck would produce and what is left. With ${rows[0].n} teams and a season of coin flips, win percentage would still vary by about ${f2(rows[0].ideal)} (the luck-only column). The ratio of the real spread to that figure is the Noll-Scully ratio: 1.00 means results look like coin flips, higher means real skill gaps. Skill share is the part of the variance beyond luck. The all-play spread uses only points scored, so it shows how far apart the teams are without any schedule luck. Teams near .500 are those within a game and a half of an even record.</p>
    <div class="table-wrap"><table><thead><tr><th>Season</th><th>Win % spread</th><th>Luck-only spread</th><th>Noll-Scully ratio</th><th>Skill share of the spread</th><th>All-play spread (points only)</th><th>Points per game spread</th><th>Teams near .500</th><th>Best minus worst win %</th><th>Biggest luck swing (wins)</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r.y}${r.prov?'*':''}</td><td>${f2(r.obs)}</td><td>${f2(r.ideal)}</td><td>${r.ratio.toFixed(2)}</td><td>${Math.round(r.share*100)}%</td><td>${f2(r.apSd)}</td><td>${f1(r.ppgSd)}</td><td>${r.near} of ${r.n}</td><td>${(r.gap*100).toFixed(0)} points</td><td>${f1(r.luckSwing)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

/* ---------- wins sankey: what a team's wins above .500 came from ---------- */
// Strength wins (all-play wins above .500) are split into the points scored by drafted players, waiver pickups and trade acquisitions, each against the league average
// for that source in that season, converted to wins at the league-wide rate of all-play wins per point. Luck is actual wins minus all-play wins. What is left is "everything else".
const WF_ROUNDS = [1,2,3,4,5,6,7,8,9,10].map(i=>'Round '+i).concat(['Round 11 and later']);
const wfRoundBucket = rd => rd>=11 ? 10 : Math.max(1, rd) - 1;
let _qfWF = null;
function waterfallData(){
  if(_qfWF) return _qfWF;
  const oy = qfOwnerYears(), P = qfPts(), adds = waiverValueData().adds || [];
  const rows = oy.map(r=>({...r, draft:0, waiver:0, trade:0, dr:Array(11).fill(0)}));
  const idx = {}; rows.forEach(r=>{ idx[r.o+'|'+r.y] = r; });
  Object.keys(DRAFTS).map(Number).forEach(y=>{ const d = DRAFTS[y]; if(!d||!d.picks) return;
    d.picks.forEach(p=>{ const r = idx[p.teamOwner+'|'+y]; if(!r) return; const v = qfStartedTotal(y,p.teamOwner,_exNorm(p.player)+'|'+p.position,0); r.draft += v; r.dr[wfRoundBucket(p.round)] += v; }); });
  adds.forEach(a=>{ const r = idx[a.owner+'|'+a.year]; if(r) r.waiver += a.pts||0; });
  TRADES.forEach(t=>{ if(!PLAYER_SCORES[t.year]) return; const sw = tradeStartWeek(t); if(sw==null) return;
    [[t.teamB,t.sentA],[t.teamA,t.sentB]].forEach(([recv,assets])=>{ const r = idx[recv+'|'+t.year]; if(!r) return; (assets||[]).forEach(raw=>{ if(!/\(/.test(raw)) return; r.trade += qfStartedTotal(t.year,recv,qfKeyOf(raw),sw); }); }); });
  const byYear = {}; rows.forEach(r=>{ (byYear[r.y] = byYear[r.y]||[]).push(r); });
  rows.forEach(r=>{ const ys = byYear[r.y], m = k=>qfMean(ys.map(x=>x[k])); r.dPF = r.pf - m('pf'); r.dDraft = r.draft - m('draft'); r.dWaiver = r.waiver - m('waiver'); r.dTrade = r.trade - m('trade'); });
  // wins per point: least squares through the origin of (all-play wins above .500) on points above the season average
  let sxy = 0, sxx = 0; rows.forEach(r=>{ sxy += r.dPF*(r.xw-r.g/2); sxx += r.dPF*r.dPF; });
  const b = sxx ? sxy/sxx : 0;
  rows.forEach(r=>{ r.strength = r.xw-r.g/2; r.luck = r.w-r.xw; r.cDraft = b*r.dDraft; r.cWaiver = b*r.dWaiver; r.cTrade = b*r.dTrade; r.cOther = r.strength-r.cDraft-r.cWaiver-r.cTrade; r.total = r.w-r.g/2; });
  return _qfWF = {rows, b};
}
// Sankey: all of a team's wins on the left, split to the right by where the production came from: the draft, moves (which split again into trades and waivers) and everything else.
// Each team-season's wins are shared out in proportion to the started points each source produced.
const WF_COLORS = {'Even record':'#9ca3af','Luck of the schedule':'#7c6cc4','Draft picks':'hsl(210 55% 45%)','Moves':'#c27c2c','Waiver pickups':'hsl(140 50% 38%)','Trade acquisitions':'hsl(35 85% 50%)','Unaccounted for':'#4b5563'};
const WF_RC = ['#08306b','#2455a4','#3f7fd9','#5fa8f5','#8ecbff','#1b9aaa','#4b3fa0','#7a6fd0','#0d5d8c','#9fb4e6','#b8d8f0'];
function waterfallSvg(d){
  let H = 500; const W = 800, T = 22, B = 14, GAP = 10, NW = 14, LX = 140, MX = 380, RX = 590, SLOT = 20;
  const leaves = [...WF_ROUNDS.map((k,i)=>({k, v:d.rounds[i], grp:'d', c:WF_RC[i]})), {k:'Trade acquisitions', v:d.trade, grp:'m', c:WF_COLORS['Trade acquisitions']}, {k:'Waiver pickups', v:d.waiver, grp:'m', c:WF_COLORS['Waiver pickups']}, {k:'Unaccounted for', v:d.other, c:WF_COLORS['Unaccounted for']}];
  const tot = leaves.reduce((a,n)=>a+n.v,0); if(tot<=0) return '<p class="note">Not enough games yet.</p>';
  const sc = (H-T-B-(leaves.length-1)*GAP)/tot, hh = w=>Math.max(2,w*sc);
  let y = T; leaves.forEach(n=>{ n.h = hh(n.v); n.slot = Math.max(n.h,SLOT); n.y = y+(n.slot-n.h)/2; y += n.slot+GAP; });
  H = y-GAP+B;
  const rootH = leaves.reduce((a,n)=>a+n.h,0), root = {y:T+Math.max(0,(y-GAP-T-rootH))/2, h:rootH};
  const band = (x0,y0,x1,y1,h,col)=>{ const c = (x1-x0)*0.5; return `<path d="M${x0} ${y0} C${x0+c} ${y0} ${x1-c} ${y1} ${x1} ${y1} L${x1} ${y1+h} C${x1-c} ${y1+h} ${x0+c} ${y0+h} ${x0} ${y0+h} Z" fill="${col}" opacity="0.4"/>`; };
  const grp = g=>{ const m = leaves.filter(n=>n.grp===g); return {m, y:m[0].y, h:m.reduce((a,n)=>a+n.h,0), v:m.reduce((a,n)=>a+n.v,0)}; };
  const G = {d:Object.assign(grp('d'),{k:'Draft picks',c:'hsl(210 55% 45%)'}), m:Object.assign(grp('m'),{k:'Moves',c:WF_COLORS.Moves})};
  let flows = '', nodes = '', oy = root.y, done = {};
  leaves.forEach(n=>{
    if(n.grp){ if(!done[n.grp]){ done[n.grp] = 1; const g = G[n.grp]; g.ny = (oy+g.y)/2; flows += band(LX+NW, oy, MX, g.ny, g.h, g.c); oy += g.h; } return; }
    flows += band(LX+NW, oy, RX, n.y, n.h, n.c); oy += n.h;
  });
  ['d','m'].forEach(k=>{ const g = G[k]; let my = g.ny; g.m.forEach(n=>{ flows += band(MX+NW, my, RX, n.y, n.h, n.c); my += n.h; });
    nodes += `<rect x="${MX}" y="${g.ny}" width="${NW}" height="${g.h}" fill="${g.c}" rx="2"/><text x="${MX+NW/2}" y="${g.ny-6}" text-anchor="middle" font-size="12" font-weight="600" fill="#1f2937">${g.k} <tspan font-weight="400" fill="#4b5563">${g.v.toFixed(1)}</tspan></text>`; });
  leaves.forEach(n=>{ nodes += `<rect x="${RX}" y="${n.y}" width="${NW}" height="${n.h}" fill="${n.c}" rx="2"/><text x="${RX+NW+8}" y="${n.y+n.h/2+4}" font-size="12" font-weight="600" fill="#1f2937">${n.k} <tspan font-weight="400" fill="#4b5563">${n.v.toFixed(1)}</tspan></text>`; });
  nodes += `<rect x="${LX}" y="${root.y}" width="${NW}" height="${root.h}" fill="#1f2937" rx="2"/><text x="${LX-8}" y="${root.y+root.h/2-2}" text-anchor="end" font-size="13" font-weight="700" fill="#1f2937">Wins</text><text x="${LX-8}" y="${root.y+root.h/2+14}" text-anchor="end" font-size="13" fill="#4b5563">${d.wins.toFixed(1)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Sankey of where wins came from" style="max-width:${W}px">${flows}${nodes}</svg>`;
}
let _wfOwner = null, _wfYear = 'career';
function waterfallBodyHtml(){
  const {rows, b} = waterfallData(), owners = QF_OWNERS().filter(o=>rows.some(r=>r.o===o));
  if(!_wfOwner || !owners.includes(_wfOwner)) _wfOwner = owners[0];
  const mine = rows.filter(r=>r.o===_wfOwner && (_wfYear==='career' || r.y===+_wfYear));
  const sum = k=>qfSum(mine.map(r=>r[k]));
  const share = r=>{ const known = r.draft+r.waiver+r.trade, oth = Math.max(0, r.pf-known), tot = known+oth || 1; return {draft:r.draft/tot, waiver:r.waiver/tot, trade:r.trade/tot, other:oth/tot, ...Object.fromEntries(r.dr.map((v,i)=>['r'+i, v/tot]))}; };
  const wSum = (rs,k)=>qfSum(rs.map(r=>r.w*share(r)[k]));
  const yrs = [...new Set(rows.filter(r=>r.o===_wfOwner).map(r=>r.y))].sort();
  return `<div class="chart-toolbar" style="margin-bottom:8px"><label>Team <select onchange="wfSet('o',this.value)">${owners.map(o=>`<option value="${o}" ${o===_wfOwner?'selected':''}>${currentTeamName(o)}</option>`).join('')}</select></label>
    <label>Season <select onchange="wfSet('y',this.value)"><option value="career" ${_wfYear==='career'?'selected':''}>All seasons</option>${yrs.map(y=>`<option value="${y}" ${String(y)===String(_wfYear)?'selected':''}>${y}</option>`).join('')}</select></label></div>
    ${waterfallSvg({wins:mine.reduce((t,r)=>t+r.w,0), rounds:WF_ROUNDS.map((_,i)=>wSum(mine,'r'+i)), waiver:wSum(mine,'waiver'), trade:wSum(mine,'trade'), other:wSum(mine,'other')})}
    <p class="note" style="margin:6px 0 8px">${currentTeamName(_wfOwner)}, ${_wfYear==='career'?'all seasons':_wfYear}: ${mine.reduce((t,r)=>t+r.w,0).toFixed(1)} wins in ${mine.reduce((t,r)=>t+r.g,0)} games. Each season's wins are shared out by the points that season's started players produced: the share from drafted players, from waiver pickups, from players acquired by trade, and the unaccounted-for remainder.</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>Games</th><th>Wins</th><th>Draft picks</th><th>Waiver pickups</th><th>Trade acquisitions</th><th>Unaccounted for</th></tr></thead><tbody>
    ${owners.map(o=>{ const m = rows.filter(r=>r.o===o && (_wfYear==='career' || r.y===+_wfYear)); if(!m.length) return ''; const w = qfSum(m.map(r=>r.w)), c = k=>wSum(m,k), f = x=>`${x.toFixed(1)} <span class="note" style="margin:0">(${w?Math.round(100*x/w):0}%)</span>`;
      return `<tr><td>${currentTeamName(o)}</td><td>${qfSum(m.map(r=>r.g))}</td><td>${w.toFixed(1)}</td><td title="${WF_ROUNDS.map((n,i)=>n+': '+c('r'+i).toFixed(1)).join(', ')}">${f(c('draft'))}</td><td>${f(c('waiver'))}</td><td>${f(c('trade'))}</td><td>${f(c('other'))}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
function waterfallHtml(){
  return `<div id="jump-waterfall" class="section-title" style="margin-top:32px;">${iconSvg('timeline')}Where the Wins Came From <span class="sub">draft by round, trades, waivers and unaccounted for</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Read left to right: all of the team's wins flow to the right and split by where the production came from: drafted players (which split again into rounds 1 through 10 and round 11 and later), moves (which split again into trades and waivers) and the unaccounted-for remainder. Each season's wins are shared out by the started points each source produced, so a team that got 60% of its started points from drafted players is credited with 60% of that season's wins. Free agents who were never added through the waiver log, kickers and defenses picked up late, and lineup choices land in unaccounted for. Hover a team's Draft picks figure in the table for its round-by-round split. A player drafted and later traded counts under the draft while on the drafting team and under trades afterward.</p><div id="wfBody">${waterfallBodyHtml()}</div></div>`;
}
function wfSet(k,v){ if(k==='o') _wfOwner = v; else _wfYear = v; const el = document.getElementById('wfBody'); if(el) el.innerHTML = waterfallBodyHtml(); }

/* ---------- market inefficiency ---------- */
function marketInefficiencyHtml(){
  const curve = draftForecastCurve(), rows = [];
  Object.keys(ADP_FP||{}).map(Number).sort().forEach(y=>{ const rs = adpValueRows(y); if(!rs) return;
    rs.forEach(r=>{ if(!r.g) return; const e = curve(r.pos)(r.posAdp); if(e==null) return; rows.push({...r, y, round:Math.ceil(r.overall/12), ppg:r.pts/r.g, sur:r.pts/r.g-e}); }); });
  if(rows.length<60) return '';
  const grp = (keyFn,order)=>{ const m = {}; rows.forEach(r=>{ const k = keyFn(r); (m[k] = m[k]||[]).push(r); }); return (order||Object.keys(m).sort()).filter(k=>m[k]).map(k=>({k, n:m[k].length, reach:qfMean(m[k].map(r=>r.reach)), sur:qfMean(m[k].map(r=>r.sur)), hit:m[k].filter(r=>r.sur>0).length/m[k].length})); };
  const bin = r=> r.reach>=15 ? 'Reached 15 or more spots early' : r.reach>=5 ? 'Reached 5 to 15 spots early' : r.reach>-5 ? 'Taken at ADP (within 5)' : 'Value pick (5 or more spots after ADP)';
  const f = x=>(x>=0?'+':'')+x.toFixed(1);
  const tbl = (head,data)=>`<div class="table-wrap"><table><thead><tr><th>${head}</th><th>Picks</th><th>Average reach (spots)</th><th>Points per game vs. expected</th><th>Beat expectation</th></tr></thead><tbody>${data.map(d=>`<tr><td>${d.k}</td><td>${d.n}</td><td>${f(d.reach)}</td><td>${f(d.sur)}</td><td>${Math.round(d.hit*100)}%</td></tr>`).join('')}</tbody></table></div>`;
  // waiver timing
  const adds = waiverValueData().adds || [], bucket = a=> a.week<=3?'Weeks 1 to 3':a.week<=6?'Weeks 4 to 6':a.week<=9?'Weeks 7 to 9':'Week 10 and later', order = ['Weeks 1 to 3','Weeks 4 to 6','Weeks 7 to 9','Week 10 and later'];
  const wm = {}; adds.forEach(a=>{ if(a.pos==='K'||a.pos==='D/ST') return; (wm[bucket(a)] = wm[bucket(a)]||[]).push(a); });
  return `<div id="jump-market" class="section-title" style="margin-top:32px;">${iconSvg('target')}Market Inefficiency <span class="sub">where the league's drafts and pickups systematically miss</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Expected points per game for a pick come from the average of players at the same position and ADP rank across all ${[...new Set(rows.map(r=>r.y))].length} drafts. A pick that beats expectation is a good price; a group that falls short is overpaid. Reach is the ADP minus the pick number: positive means the owner took him earlier than the market did. ${rows.length} picks with an ADP and a season of games are included; kickers and defenses are left out. Because the curve is built from these same drafts, the overall average sits near zero and only the differences between groups mean something.</p>
    <h3 style="margin:6px 0">By reach</h3>${tbl('Pick type',grp(bin,['Reached 15 or more spots early','Reached 5 to 15 spots early','Taken at ADP (within 5)','Value pick (5 or more spots after ADP)']))}
    <h3 style="margin:12px 0 6px">By position</h3>${tbl('Position',grp(r=>r.pos,['QB','RB','WR','TE']))}
    <h3 style="margin:12px 0 6px">By round</h3>${tbl('Round',grp(r=>'Round '+r.round,[...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b).slice(0,12).map(n=>'Round '+n)))}
    <h3 style="margin:12px 0 6px">Waiver pickups by time of season</h3>
    <div class="table-wrap"><table><thead><tr><th>When</th><th>Pickups</th><th>Average points in the lineup per pickup</th><th>Share that started at least once</th></tr></thead><tbody>${order.filter(k=>wm[k]).map(k=>`<tr><td>${k}</td><td>${wm[k].length}</td><td>${qfMean(wm[k].map(a=>a.pts||0)).toFixed(1)}</td><td>${Math.round(wm[k].filter(a=>a.starts>0).length/wm[k].length*100)}%</td></tr>`).join('')}</tbody></table></div>
  </div>`;
}

/* ---------- roster construction explorer ---------- */
const QF_POS = ['QB','RB','WR','TE','K','D/ST'];
function rosterConstructionRows(){
  const P = qfPts(), oy = qfOwnerYears(), out = [];
  oy.forEach(r=>{ const mine = (P[r.y]||{})[r.o]; if(!mine) return;
    const tot = {}, players = []; QF_POS.forEach(p=>{ tot[p] = 0; });
    Object.values(mine).forEach(p=>{ const s = qfSum(Object.values(p.wk)); if(s<=0) return; if(tot[p.pos]!=null) tot[p.pos] += s; players.push(s); });
    const all = qfSum(Object.values(tot)); if(!all) return; players.sort((a,b)=>b-a);
    out.push({o:r.o, y:r.y, pct:r.w/r.g, pf:r.pf/r.g, share:Object.fromEntries(QF_POS.map(p=>[p,tot[p]/all*100])), top3:qfSum(players.slice(0,3))/all*100, prov:isProvisionalYear(r.y)}); });
  return out;
}
function rosterConstructionHtml(){
  const rows = rosterConstructionRows(); if(rows.length<20) return '';
  const mean = {}; QF_POS.forEach(p=>{ mean[p] = qfMean(rows.map(r=>r.share[p])); });
  const label = r=>{ const d = {QB:r.share.QB-mean.QB, RB:r.share.RB-mean.RB, WR:r.share.WR-mean.WR, TE:r.share.TE-mean.TE}, need = {QB:2.5, RB:4, WR:4, TE:1.5};
    const hit = Object.keys(d).filter(k=>d[k]>=need[k]).sort((a,b)=>d[b]/need[b]-d[a]/need[a])[0]; return hit ? hit+' heavy' : 'Balanced'; };
  rows.forEach(r=>{ r.label = label(r); });
  const labels = ['QB heavy','RB heavy','WR heavy','TE heavy','Balanced'];
  const sum = labels.map(l=>{ const a = rows.filter(r=>r.label===l); if(!a.length) return null; const fin = a.filter(r=>!r.prov);
    return {l, n:a.length, win:qfMean(a.map(r=>r.pct)), pf:qfMean(a.map(r=>r.pf)), po:fin.length?fin.filter(r=>(PLAYOFF_QUALIFIERS[r.y]||[]).includes(r.o)).length/fin.length:null, ti:fin.filter(r=>SEASONS[r.y] && SEASONS[r.y].some(t=>t.owner===r.o&&t.rank===1)).length}; }).filter(Boolean);
  const cors = QF_POS.map(p=>({p, c:qfCorr(rows.map(r=>r.share[p]), rows.map(r=>r.pct)), m:mean[p]}));
  const t3 = qfCorr(rows.map(r=>r.top3), rows.map(r=>r.pct));
  return `<div id="jump-construction" class="section-title" style="margin-top:32px;">${iconSvg('target')}Roster Construction Explorer <span class="sub">which mixes of positions have won in this league</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Each team-season is described by the share of its started points that came from each position. A team is labeled heavy at a position when its share is well above the league norm (QB 2.5 points, RB and WR 4, TE 1.5), and balanced otherwise. The correlation column asks whether a bigger share at a position went with a better record across all ${rows.length} team-seasons; positive means yes. Top-three share is the part of a team's points from its three best players.</p>
    <div class="table-wrap"><table><thead><tr><th>Construction</th><th>Team-seasons</th><th>Win %</th><th>Points per game</th><th>Made playoffs</th><th>Titles</th></tr></thead><tbody>${sum.map(s=>`<tr><td>${s.l}</td><td>${s.n}</td><td>${(s.win*100).toFixed(1)}%</td><td>${s.pf.toFixed(1)}</td><td>${s.po==null?'&mdash;':Math.round(s.po*100)+'%'}</td><td>${s.ti}</td></tr>`).join('')}</tbody></table></div>
    <div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Position</th><th>League average share of points</th><th>Correlation of share with win %</th></tr></thead><tbody>${cors.map(c=>`<tr><td>${c.p}</td><td>${c.m.toFixed(1)}%</td><td>${c.c>=0?'+':''}${c.c.toFixed(2)}</td></tr>`).join('')}<tr><td>Top three players</td><td>${qfMean(rows.map(r=>r.top3)).toFixed(1)}%</td><td>${t3>=0?'+':''}${t3.toFixed(2)}</td></tr></tbody></table></div>
    <p class="note" style="margin:8px 0 0">Share of points is partly an outcome: a team that wins with a hot running back will show a high RB share. Read it as a description of how winners were built, not a drafting rule.</p></div>`;
}
