/* ============ ANALYTICS ADDITIONS (3): owner profiles, season replay, similar seasons ============ */

/* ---------- owner personality profiles ---------- */
function ownerProfileData(){
  const owners = QF_OWNERS(), styles = draftStyleRows(), wv = waiverValueData(), P = qfPts(), out = {};
  const years = qfYears();
  owners.forEach(o=>{
    const ys = years.filter(y=>qfOwnerYears().some(r=>r.o===o&&r.y===y)); if(!ys.length) return;
    const mine = styles.filter(s=>s.owner===o), counts = {}; mine.forEach(s=>{ counts[s.style] = (counts[s.style]||0)+1; });
    const topStyle = Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0] || null;
    const adds = (wv.adds||[]).filter(a=>a.owner===o && a.pos!=='K' && a.pos!=='D/ST');
    const trades = TRADES.filter(t=>t.teamA===o||t.teamB===o), partners = {};
    trades.forEach(t=>{ const q = t.teamA===o?t.teamB:t.teamA; partners[q] = (partners[q]||0)+1; });
    const topPartner = Object.keys(partners).sort((a,b)=>partners[b]-partners[a])[0] || null;
    // weekly scores, volatility and bench regret
    const weekly = []; let regret = 0, regretWeeks = 0;
    ys.forEach(y=>{ (MATCHUPS[y]||[]).filter(wk=>!wk.playoff).forEach(wk=>wk.g.forEach(([ta,sa,tb,sb])=>{ if(sa===0&&sb===0) return; if(ownerForTeam(y,ta)===o) weekly.push(sa); else if(ownerForTeam(y,tb)===o) weekly.push(sb); }));
      const teamId = Object.keys((PLAYER_SCORES[y]&&PLAYER_SCORES[y][1])||{}).find(t=>ownerForTeam(y,t)===o);
      Object.keys(PLAYER_SCORES[y]||{}).forEach(w=>{ const t = Object.keys(PLAYER_SCORES[y][w]).find(t=>ownerForTeam(y,t)===o); if(!t) return; const rows = PLAYER_SCORES[y][w][t]||[]; let wr = 0;
        ['QB','RB','WR','TE'].forEach(pos=>{ const st = rows.filter(r=>!r.bench&&r.pos===pos&&r.slotId!==21&&r.pts!=null).map(r=>r.pts), bn = rows.filter(r=>r.bench&&r.pos===pos&&r.slotId!==21&&r.pts!=null).map(r=>r.pts);
          if(st.length&&bn.length){ const d = Math.max(...bn)-Math.min(...st); if(d>0) wr += d; } });
        regret += wr; regretWeeks++; }); });
    const m = qfMean(weekly), sd = Math.sqrt(qfMean(weekly.map(x=>(x-m)**2)));
    out[o] = {o, seasons:ys.length, topStyle, styleCount:topStyle?counts[topStyle]:0, drafts:mine.length, reach:qfMean(adpReachFor(o)),
      addsPer:adds.length/ys.length, faShare:adds.length?adds.filter(a=>a.type==='Free agent').length/adds.length:0, addWeek:adds.length?qfMean(adds.map(a=>a.week)):null, addPts:adds.length?qfMean(adds.map(a=>a.pts||0)):null,
      tradesPer:trades.length/ys.length, partners:Object.keys(partners).length, topPartner, topPartnerN:topPartner?partners[topPartner]:0, cv:m?sd/m:0, sd, regret:regretWeeks?regret/regretWeeks:0};
  });
  return out;
}
function adpReachFor(o){ const r = []; Object.keys(ADP_FP||{}).map(Number).forEach(y=>{ (adpValueRows(y)||[]).forEach(x=>{ if(x.owner===o) r.push(x.reach); }); }); return r; }
function ownerProfilesHtml(){
  const d = ownerProfileData(), os = Object.keys(d); if(!os.length) return '';
  const med = k=>{ const a = os.map(o=>d[o][k]).filter(x=>x!=null).sort((x,y)=>x-y); return a.length?a[Math.floor(a.length/2)]:0; };
  const mTr = med('tradesPer'), mAd = med('addsPer'), mCv = med('cv'), mRg = med('regret'), mRe = med('reach');
  const tag = o=>{ const x = d[o], t = []; if(x.tradesPer>=mTr*1.3 && x.tradesPer>=1) t.push('active trader'); else if(x.tradesPer<=mTr*0.5) t.push('rarely trades');
    if(x.addsPer>=mAd*1.3) t.push('works the wire'); else if(x.addsPer<=mAd*0.7) t.push('stands pat on waivers');
    if(x.cv>=mCv*1.1) t.push('boom and bust'); else if(x.cv<=mCv*0.9) t.push('steady scorer');
    if(x.reach>=mRe+3) t.push('reaches in drafts'); else if(x.reach<=mRe-3) t.push('waits for value');
    if(x.regret>=mRg*1.2) t.push('leaves points on the bench'); return t.length?t.join(', '):'close to the league norm'; };
  const f1 = x=>x==null?'&mdash;':x.toFixed(1);
  return `<div id="jump-owners" class="section-title" style="margin-top:32px;">${iconSvg('target')}Owner Personality Profiles <span class="sub">how each owner drafts, shops the wire, trades and sets a lineup</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Every figure is counted from the league's own records. Draft style is the owner's most common label (see Draft Strategy Styles) and reach is how many spots ahead of ADP the owner takes players on average. Waiver numbers skip kickers and defenses. Spread is the standard deviation of weekly points, and the boom-bust measure divides it by the average score, so a higher number is a streakier team. Bench regret is the weekly total, over QB, RB, WR and TE, of the best bench player's score minus the lowest starter's at that position, when the bench player scored more; it overstates what a perfect lineup could have gained, because it is only knowable after the games. The description column flags figures well away from the league median.</p>
    <div class="table-wrap"><table><thead><tr><th>Team</th><th>Seasons</th><th>Usual draft style</th><th>Average reach (spots)</th><th>Waiver pickups per season</th><th>Share from free agency</th><th>Average week of a pickup</th><th>Trades per season</th><th>Trade partners</th><th>Most frequent partner</th><th>Weekly points spread</th><th>Boom-bust</th><th>Bench regret per week</th><th>In short</th></tr></thead><tbody>
    ${os.sort((a,b)=>currentTeamName(a).localeCompare(currentTeamName(b))).map(o=>{ const x = d[o]; return `<tr><td>${currentTeamName(o)}</td><td>${x.seasons}</td><td>${x.topStyle?x.topStyle+' ('+x.styleCount+' of '+x.drafts+')':'&mdash;'}</td><td>${x.drafts?(x.reach>=0?'+':'')+x.reach.toFixed(1):'&mdash;'}</td><td>${f1(x.addsPer)}</td><td>${Math.round(x.faShare*100)}%</td><td>${f1(x.addWeek)}</td><td>${f1(x.tradesPer)}</td><td>${x.partners}</td><td>${x.topPartner?currentTeamName(x.topPartner)+' ('+x.topPartnerN+')':'&mdash;'}</td><td>${f1(x.sd)}</td><td>${x.cv.toFixed(2)}</td><td>${f1(x.regret)}</td><td>${tag(o)}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}

/* ---------- season replay ---------- */
let _rpYear = null, _rpMode = 'flip', _rpPick = '';
function replayYears(){ return qfYears().filter(y=>PLAYER_SCORES[y]); }
// every regular-season game of a year with owners: [{w, a, b, sa, sb}] in file order
function replayOptions(y, mode){
  if(mode==='flip') return qfRegularGames(y).map((g,i)=>({v:String(i), t:`Week ${g.w}: ${currentTeamName(g.a)} ${g.sa.toFixed(1)} vs ${currentTeamName(g.b)} ${g.sb.toFixed(1)}`}));
  if(mode==='add') return (waiverValueData().adds||[]).filter(a=>a.year===y && (a.pts||0)>0).sort((a,b)=>b.pts-a.pts).slice(0,40).map(a=>({v:String((waiverValueData().adds).indexOf(a)), t:`${currentTeamName(a.owner)} added ${a.name} in week ${a.week} (${a.pts.toFixed(1)} points in the lineup)`}));
  return TRADES.filter(t=>t.year===y && gradeTrade(t)).map(t=>({v:String(TRADES.indexOf(t)), t:`${currentTeamName(t.teamA)} sent ${(t.sentA||[]).join(', ')} to ${currentTeamName(t.teamB)} for ${(t.sentB||[]).join(', ')||'nothing'}`}));
}
function replayRun(y, mode, pick){
  const games = qfRegularGames(y).map(g=>({...g})), base = games.map(g=>({...g})), notes = [];
  const dock = (o, key, from, sign, to)=>{ // change owner o's weekly scores by the started points of one player from week `from`
    const r = (qfPts()[y]||{})[o] && qfPts()[y][o][key]; if(!r) return 0; let tot = 0;
    Object.keys(r.wk).forEach(w=>{ if(+w<from) return; const v = r.wk[w]*sign; tot += v; games.forEach(g=>{ if(g.w!==+w) return; if(g.a===o) g.sa += v; else if(g.b===o) g.sb += v; }); }); return tot; };
  if(mode==='flip'){ const g = games[+pick]; if(g){ const t = g.sa; g.sa = g.sb; g.sb = t; notes.push(`Week ${g.w} reversed: ${currentTeamName(g.a)} now scores ${g.sa.toFixed(1)} and ${currentTeamName(g.b)} ${g.sb.toFixed(1)}.`); } }
  else if(mode==='add'){ const a = waiverValueData().adds[+pick]; if(a){ const lost = dock(a.owner, _exNorm(a.name)+'|'+a.pos, a.week, -1); notes.push(`${currentTeamName(a.owner)} never adds ${a.name}: ${lost.toFixed(1)} points leave its scores from week ${a.week} on, and nobody replaces them in the lineup.`); } }
  else { const t = TRADES[+pick]; if(t){ const sw = tradeStartWeek(t) || 1;
    // players that went to B come off B and score for A as they did for B, and the reverse
    [[t.teamA,t.teamB,t.sentA],[t.teamB,t.teamA,t.sentB]].forEach(([from,to,assets])=>{ (assets||[]).forEach(raw=>{ if(!/\(/.test(raw)) return; const key = qfKeyOf(raw), r = (qfPts()[y]||{})[to] && qfPts()[y][to][key]; if(!r) return;
        Object.keys(r.wk).forEach(w=>{ if(+w<sw) return; games.forEach(g=>{ if(g.w!==+w) return; if(g.a===to) g.sa -= r.wk[w]; else if(g.b===to) g.sb -= r.wk[w]; if(g.a===from) g.sa += r.wk[w]; else if(g.b===from) g.sb += r.wk[w]; }); }); }); });
    notes.push(`The trade never happens. Each player's points after week ${sw} move back to the team that traded him away, and come off the team that received him, with no lineup changes beyond that.`); } }
  const table = gs=>{ const rec = {}; gs.forEach(g=>{ [[g.a,g.sa,g.sb],[g.b,g.sb,g.sa]].forEach(([o,f,a])=>{ const r = rec[o] || (rec[o] = {o, w:0, l:0, pf:0}); r.pf += f; if(f>a) r.w++; else if(f<a) r.l++; else { r.w += 0.5; r.l += 0.5; } }); });
    const spots = (PLAYOFF_QUALIFIERS[y]||[]).length || CURRENT_SEASON_PLAYOFF_SPOTS, ord = Object.values(rec).sort((a,b)=>(b.w-a.w)||(b.pf-a.pf)); ord.forEach((r,i)=>{ r.rank = i+1; r.in = i<spots; }); return {ord, spots}; };
  return {before:table(base), after:table(games), notes, changed:games.map((g,i)=>[g,base[i]]).filter(([g,b])=>(g.sa>g.sb)!==(b.sa>b.sb))};
}
function replayBodyHtml(){
  const ys = replayYears(); if(!ys.length) return '';
  if(!_rpYear || !ys.includes(_rpYear)) _rpYear = ys[ys.length-1];
  const opts = replayOptions(_rpYear, _rpMode); if(!opts.some(o=>o.v===_rpPick)) _rpPick = opts.length?opts[0].v:'';
  return `<div class="chart-toolbar" style="margin-bottom:8px"><label>Season <select onchange="rpSet('y',this.value)">${ys.map(y=>`<option ${y===_rpYear?'selected':''}>${y}</option>`).join('')}</select></label>
    <label>Change <select onchange="rpSet('m',this.value)"><option value="flip" ${_rpMode==='flip'?'selected':''}>Reverse one game's result</option><option value="add" ${_rpMode==='add'?'selected':''}>Undo a waiver pickup</option><option value="trade" ${_rpMode==='trade'?'selected':''}>Undo a trade</option></select></label></div>
    <div class="chart-toolbar" style="margin-bottom:8px"><select style="max-width:100%" onchange="rpSet('p',this.value)">${opts.map(o=>`<option value="${o.v}" ${o.v===_rpPick?'selected':''}>${o.t.replace(/</g,'&lt;')}</option>`).join('')||'<option>Nothing to change in this season</option>'}</select> <button type="button" class="toggle-btn" onclick="rpGo()">Replay the season</button></div><div id="rpOut"></div>`;
}
function replayHtml(){
  if(!replayYears().length) return '';
  return `<div id="jump-replay" class="section-title" style="margin-top:32px;">${iconSvg('timeline')}Season Replay <span class="sub">change one thing and replay the standings</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Pick a season and one change. Every regular-season game is rescored with that change and the standings are rebuilt, so the result is exact for the regular season given the change. Undoing a waiver pickup removes the points he scored in the lineup from then on with no replacement. Undoing a trade moves each player's points back to the team that sent him. The playoffs are not replayed; the table shows whether the playoff field changes if the same number of teams qualified by wins, then points scored.</p><div id="rpBody">${replayBodyHtml()}</div></div>`;
}
function rpSet(k,v){ if(k==='y') _rpYear = +v; else if(k==='m') _rpMode = v; else _rpPick = v; if(k!=='p'){ _rpPick = ''; const el = document.getElementById('rpBody'); if(el) el.innerHTML = replayBodyHtml(); } }
function rpGo(){
  const out = document.getElementById('rpOut'); if(!out || _rpPick==='') return;
  const r = replayRun(_rpYear, _rpMode, _rpPick), a = {}; r.after.ord.forEach(x=>{ a[x.o] = x; });
  const rec = x=>x.w%1?`${x.w-0.5}-${x.l-0.5}-1`:`${x.w}-${x.l}`, fld = x=>x.in?'in':'out';
  const moved = r.before.ord.filter(b=>a[b.o].in!==b.in);
  out.innerHTML = `<p class="note" style="margin:6px 0">${r.notes.join(' ')} ${r.changed.length?`${r.changed.length} game result${r.changed.length===1?'':'s'} changed: ${r.changed.map(([g])=>`week ${g.w}, ${currentTeamName(g.a)} vs ${currentTeamName(g.b)}`).join('; ')}.`:'No game result changes, so the standings do not move.'} ${moved.length?`<b>The playoff field changes:</b> ${moved.map(b=>`${currentTeamName(b.o)} ${a[b.o].in?'gets in':'drops out'}`).join(', ')}.`:'The playoff field stays the same.'}</p>
    <div class="table-wrap"><table class="no-sort"><thead><tr><th>Team</th><th>Record before</th><th>Place before</th><th>Record after</th><th>Place after</th><th>Change</th><th>Playoffs after</th></tr></thead><tbody>${r.before.ord.map(b=>{ const x = a[b.o], d = b.rank-x.rank; return `<tr${x.in!==b.in?' style="font-weight:600"':''}><td>${currentTeamName(b.o)}</td><td>${rec(b)}</td><td>${b.rank}</td><td>${rec(x)}</td><td>${x.rank}</td><td>${d===0?'&mdash;':(d>0?'+':'')+d}</td><td>${fld(x)}${x.in!==b.in?' (was '+fld(b)+')':''}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- similar seasons for a player ---------- */
const QF_SIM_FEATURES = {
  QB:['age','ppg','patt','pyds','ptd','int','ratt','ryds'], RB:['age','ppg','ratt','ryds','rtd','tgt','rec','recyds'],
  WR:['age','ppg','tgt','rec','recyds','rectd','ratt'], TE:['age','ppg','tgt','rec','recyds','rectd']
};
let _qfSimPool = {};
function simPool(pos){
  if(_qfSimPool[pos]) return _qfSimPool[pos];
  const feats = QF_SIM_FEATURES[pos]; if(!feats) return null;
  const keys = new Set([...Object.keys(typeof NFL_SEASONS!=='undefined'?NFL_SEASONS:{}), ...Object.keys(PFR_STATS)].filter(k=>k.endsWith('|'+pos))), rows = [];
  keys.forEach(k=>{ const name = k.split('|')[0]; pfrRows(name,pos).forEach(r=>{ if(r.g>=6 && r.age) { const v = {}; feats.forEach(f=>{ v[f] = f==='age'?r.age : f==='ppg'?r.ppr/r.g : (r[f]||0)/r.g; }); rows.push({k, name, y:r.y, g:r.g, tm:r.tm, v, ppg:r.ppr/r.g}); } }); });
  const mean = {}, sd = {}; feats.forEach(f=>{ const a = rows.map(r=>r.v[f]); mean[f] = qfMean(a); sd[f] = Math.sqrt(qfMean(a.map(x=>(x-mean[f])**2)))||1; });
  const next = {}; rows.forEach(r=>{ next[r.k+'|'+r.y] = r; });
  rows.forEach(r=>{ r.z = feats.map(f=>(r.v[f]-mean[f])/sd[f]); r.nx = next[r.k+'|'+(r.y+1)] || null; });
  return _qfSimPool[pos] = {rows, feats};
}
function similarSeasonsHtml(name,pos){
  const pool = simPool(pos); if(!pool) return '';
  const mine = pool.rows.filter(r=>r.k===name+'|'+pos).sort((a,b)=>b.y-a.y)[0]; if(!mine) return '';
  const d = r=>Math.sqrt(r.z.reduce((t,z,i)=>t+(z-mine.z[i])**2,0)), best = pool.rows.filter(r=>r.k!==mine.k).map(r=>({r, d:d(r)})).sort((a,b)=>a.d-b.d).slice(0,5);
  const withNext = best.filter(x=>x.r.nx);
  const dd = x=>(x>=0?'+':'')+x.toFixed(1);
  return `<div class="section-title minor" style="margin-top:22px">Most similar seasons</div><p class="note" style="margin:0 0 8px">The five past seasons at ${pos} closest to ${name}'s ${mine.y} (${mine.ppg.toFixed(1)} points per game at age ${mine.v.age}) on age, scoring rate and usage per game, among every ${pos} on file with at least six games. The last column is what that player did the next year.${withNext.length?` Those with a next season averaged ${qfMean(withNext.map(x=>x.r.nx.ppg)).toFixed(1)} points per game the year after, ${dd(qfMean(withNext.map(x=>x.r.nx.ppg-x.r.ppg)))} against their similar season.`:''}</p>
    <div class="table-wrap"><table class="table-compact no-sort"><thead><tr><th>Player</th><th>Season</th><th class="num-cell">Age</th><th class="num-cell">PPR points per game</th><th class="num-cell">Match (100 is identical)</th><th class="num-cell">Next season, points per game</th></tr></thead><tbody>
    ${best.map(x=>`<tr><td>${plLink(x.r.name,pos)}</td><td>${x.r.y}</td><td class="num-cell">${x.r.v.age}</td><td class="num-cell">${x.r.ppg.toFixed(1)}</td><td class="num-cell">${Math.max(0,Math.round(100-x.d*12))}</td><td class="num-cell">${x.r.nx?x.r.nx.ppg.toFixed(1)+' ('+dd(x.r.nx.ppg-x.r.ppg)+')':'&mdash;'}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- model monitor: this week's projection error against the model's own history ---------- */
function modelMonitorRun(el){
  const y = modelYear(), years = Object.keys(MATCHUPS).map(Number).filter(v=>modelPlayedWeeks(v).some(w=>w>=3)).sort((a,b)=>a-b), rows = [];
  years.forEach(v=>{ const ws = modelPlayedWeeks(v).filter(w=>w>=3); if(!ws.length) return; let d; try{ d = reportCardData(v, ws[ws.length-1]); }catch(e){ return; } d.perWeek.forEach(p=>{ if(p.mae!=null) rows.push({y:v, w:p.w, mae:p.mae, brier:p.brier, right:p.n?p.right/p.n:null}); }); });
  const cur = rows.filter(r=>r.y===y).sort((a,b)=>a.w-b.w), hist = rows.filter(r=>r.y!==y);
  if(cur.length<1 || hist.length<8){ el.innerHTML = '<p class="note">Not enough weeks yet to compare.</p>'; return; }
  const stat = k=>{ const a = hist.map(r=>r[k]), m = qfMean(a), sd = Math.sqrt(qfMean(a.map(x=>(x-m)**2))); return {m, sd}; };
  const sm = stat('mae'), sb = stat('brier'), last = cur[cur.length-1], z = (x,s)=>s.sd?(x-s.m)/s.sd:0;
  const flag = (x,s)=>{ const v = z(x,s); return v>=1.5?'<b>worse than usual</b>':v<=-1.5?'better than usual':'normal range'; };
  const trail = cur.slice(-4);
  el.innerHTML = `<p class="note" style="margin:6px 0">Week ${last.w} of ${y} against ${hist.length} weeks from earlier seasons. Typical points missed per team score is ${sm.m.toFixed(2)} (spread ${sm.sd.toFixed(2)}); typical Brier score ${sb.m.toFixed(3)} (lower is better). A week is flagged when it sits 1.5 spreads or more away from the usual.</p>
    <div class="table-wrap"><table class="no-sort"><thead><tr><th>Week</th><th>Points missed per team score</th><th>Versus usual</th><th>Brier score</th><th>Versus usual</th><th>Winners called</th></tr></thead><tbody>${trail.map(r=>`<tr><td>${r.w}</td><td>${r.mae.toFixed(2)}</td><td>${flag(r.mae,sm)}</td><td>${r.brier==null?'&mdash;':r.brier.toFixed(3)}</td><td>${r.brier==null?'&mdash;':flag(r.brier,sb)}</td><td>${r.right==null?'&mdash;':Math.round(r.right*100)+'%'}</td></tr>`).join('')}</tbody></table></div>
    <p class="note" style="margin:6px 0 0">${trail.some(r=>z(r.mae,sm)>=1.5)?'At least one recent week missed by more than the model\'s history suggests; a likely cause is an injury cluster, weather, or a lineup-slot change that the inputs did not see.':'The last few weeks are inside the model\'s normal error range.'}</p>`;
}
function modelMonitorHtml(){ return `<h3 style="margin:18px 0 6px">Model monitor</h3><div id="mmBody"><button type="button" class="toggle-btn" onclick="modelMonitorRun(document.getElementById('mmBody'))">Check this week against the model's history</button></div>`; }

/* ---------- source reconciliation report ---------- */
function reconcileHtml(){
  if(typeof RECONCILE==='undefined' || !RECONCILE.years) return '';
  const R = RECONCILE, ys = Object.keys(R.years), f2 = x=>x.toFixed(2), dst = R.dst || {};
  return `<div id="jump-reconcile" class="section-title" style="margin-top:32px;">${iconSvg('target')}Source Reconciliation <span class="sub">league scoring checked against the public NFL stats</span></div>
  <div class="card" style="padding:12px 16px"><p class="note" style="margin:0 0 8px">Every QB, RB, WR and TE line in the league's weekly files is compared with the same player and week in the public nflverse stats, scored as standard PPR. A line counts as matching when it is within one point. Defense/special teams are checked separately by rebuilding each score from the team's game stats under the league's rules. Updated ${R.generated}.</p>
    <div class="table-wrap"><table class="no-sort"><thead><tr><th>Season</th><th>Player lines</th><th>Matched to NFL stats</th><th>Within 1 point</th><th>Average gap (points)</th><th>Scoring points with no match</th><th>D/ST games checked</th><th>D/ST exact</th><th>D/ST within 1 point</th></tr></thead><tbody>${ys.map(y=>{ const s = R.years[y], d = dst[y]; return `<tr><td>${y}</td><td>${s.n}</td><td>${s.matched}</td><td>${s.matched?Math.round(s.within1/s.matched*1000)/10+'%':'&mdash;'}</td><td>${f2(s.meanAbs)}</td><td>${s.missing}</td><td>${d?d.games:'&mdash;'}</td><td>${d?Math.round(d.exact/d.games*100)+'%':'&mdash;'}</td><td>${d?Math.round(d.withinOne/d.games*100)+'%':'&mdash;'}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="table-wrap" style="margin-top:10px"><table class="no-sort"><thead><tr><th>Position</th><th>Lines compared</th><th>Average difference (league minus NFL)</th><th>Average gap</th></tr></thead><tbody>${['QB','RB','WR','TE'].filter(p=>R.pos[p]).map(p=>`<tr><td>${p}</td><td>${R.pos[p].n}</td><td>${R.pos[p].bias>=0?'+':''}${f2(R.pos[p].bias)}</td><td>${f2(R.pos[p].meanAbs)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note" style="margin:8px 0 6px">${R.total?`${R.total} line${R.total===1?'':'s'} differ by 3 points or more${R.rows.length<R.total?' (the largest '+R.rows.length+' are listed)':''}. Stat corrections after the games and a changed player name are the usual causes.`:'No line differs by 3 points or more.'}</p>
    ${R.rows.length?`<div class="table-wrap"><table class="no-sort"><thead><tr><th>Season</th><th>Week</th><th>Player</th><th>Position</th><th>League points</th><th>NFL stats PPR</th><th>Difference</th></tr></thead><tbody>${R.rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${(r[4]-r[5]>=0?'+':'')+(r[4]-r[5]).toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`:''}</div>`;
}

/* ---------- share link: the preview-card stub for the page being viewed ---------- */
function shareThisPage(ev){
  const base = 'https://bhcampbell03.github.io/Wofford-League/share/', h = (location.hash||'#/home').replace(/^#\//,'').split('/'), page = h[0];
  const slug = page==='franchise' && h[1] ? 'team-'+h[1] : ({home:'home','current-season':'standings',dashboard:'standings',games:'matchups',analytics:'analytics',history:'history',rivalries:'rivalries',transactions:h[1]==='trades'?'trades':'home','hall-of-fame':'hall-of-fame'})[page] || 'home';
  const url = base+slug+'.html', a = ev && ev.target; const done = ()=>{ if(a){ const t = a.textContent; a.textContent = 'Copied'; setTimeout(()=>{ a.textContent = t; }, 1600); } };
  if(navigator.clipboard) navigator.clipboard.writeText(url).then(done, ()=>{ prompt('Share link', url); }); else prompt('Share link', url);
  return false;
}
