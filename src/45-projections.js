// ===================== Site projections: players -> teams -> win probability =====================
// Every number here comes from the site's own data (PLAYER_SCORES, MATCHUPS) plus, when it exists, the NFL box
// score file nfl_model.js (built by tools/build_nfl_model.mjs from the scraped box scores). Without that file the
// model runs on scoring history alone; each box-score layer switches on by itself once its data is there.
const PROJ_CFG = {
  recentGames: 3, recentWeight: 0.6,      // 60% last three games, 40% full season
  shrinkK: 6,                             // games of evidence needed to trust a player's own average as much as his position's
  usageWeight: 0.3,
  trendWeight: 0.3,                       // how much a rise or drop in opportunity over the last three games moves a projection
  tdWeight: 0.5, tdCap: 3,                // how much of the gap between actual and expected touchdowns is expected to reverse                       // box-score usage (targets, carries) counts lightly
  off: ['opp','oppOffense','trend'],               // inputs the report-card test showed do not help, kept in code but switched off
  posDefPower: 0.5, posDefClip: 0.15,     // how far the opponent's points allowed to the position can move a projection
  biasWeight: 0.5, biasStrength: 40,      // report-card correction: half of the average miss, scaled by how many games back it
  totalPower: 0.4,                        // how much the betting line's implied team total moves a player
  playerSdScale: 1.0,                     // scale on the player-by-player team spread (fit by the report-card test)
  espnDefault: 0.7,                       // weight on ESPN's projection until enough saved weeks exist to fit it
  rho: 0.12,                              // correlation between two starters on the same NFL team (QB and his receivers)
  stack: null, winK: null, winW: 0,       // fitted layer weights and win-probability fit (from model_params.js)
  calibDefault: 0.6                       // win-probability stretch before there is enough history to fit
};
// Weights re-fit every week by tools/refit_model.mjs (model_params.js); without that file the values above stand.
if(typeof MODEL_PARAMS!=='undefined' && MODEL_PARAMS){ Object.assign(PROJ_CFG, MODEL_PARAMS.params||{}); if(MODEL_PARAMS.off) PROJ_CFG.off = MODEL_PARAMS.off.slice(); if(MODEL_PARAMS.stack) PROJ_CFG.stack = MODEL_PARAMS.stack; if(MODEL_PARAMS.win) Object.assign(PROJ_CFG, {winK:MODEL_PARAMS.win.k, winW:MODEL_PARAMS.win.w}); }
// The box-score model for a season: the current one (full) or an earlier one (usage rows and betting lines only). nflm() with no year is the current season.
const nflm = year => {
  const cur = (typeof NFL_MODEL !== 'undefined' && NFL_MODEL && NFL_MODEL.pl) ? NFL_MODEL : null;
  if(year==null || (cur && cur.year===year)) return cur;
  return (typeof NFL_HIST !== 'undefined' && NFL_HIST && NFL_HIST[year] && NFL_HIST[year].pl) ? NFL_HIST[year] : null;
};
const nflAll = () => { const out = []; const cur = nflm(); if(cur) out.push(cur); if(typeof NFL_HIST!=='undefined' && NFL_HIST) Object.keys(NFL_HIST).forEach(y=>{ if(NFL_HIST[y] && NFL_HIST[y].pl && !(cur && cur.year===+y)) out.push(NFL_HIST[y]); }); return out; };
const nflKey = () => nflAll().map(m=>m.year+':'+m.through).join(',');
const projKey = p => p.i != null ? 'i' + p.i : p.name + '|' + p.pos;
const projMean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const projClip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function projPhi(z){ const t = 1/(1+0.2316419*Math.abs(z)), d = 0.3989423*Math.exp(-z*z/2);
  const p = d*t*(0.3193815+t*(-0.3565638+t*(1.781478+t*(-1.821256+t*1.330274)))); return z>0 ? 1-p : p; }

// ---- history ----
const _projHist = {};
function projHistory(year){
  const weeks = Object.keys(PLAYER_SCORES[year]||{}).map(Number).sort((a,b)=>a-b);
  const k = year+':'+(weeks[weeks.length-1]||0);
  if(_projHist[k]) return _projHist[k];
  const map = {};
  weeks.forEach(w=>{ const teams = PLAYER_SCORES[year][w];
    Object.keys(teams).forEach(t=>teams[t].forEach(p=>{
      const e = map[projKey(p)] || (map[projKey(p)] = {key:projKey(p), name:p.name, pos:p.pos, i:p.i, g:[]});
      e.g.push({w, pts:p.pts, started:!p.bench}); })); });
  return _projHist[k] = map;
}
const _projPos = {};
function projPosMeans(year, before){
  const k = year+':'+before+':'+Object.keys(PLAYER_SCORES[year]||{}).length;
  if(_projPos[k]) return _projPos[k];
  const sum = {}, n = {};
  Object.keys(PLAYER_SCORES[year]||{}).map(Number).filter(w=>w<before).forEach(w=>Object.values(PLAYER_SCORES[year][w]).forEach(t=>t.forEach(p=>{
    if(p.bench) return; sum[p.pos] = (sum[p.pos]||0)+p.pts; n[p.pos] = (n[p.pos]||0)+1; })));
  const out = {}; Object.keys(sum).forEach(p=>{ out[p] = sum[p]/n[p]; });
  return _projPos[k] = out;
}
// Games that count as played: a zero for a skill player is a bye, an inactive or an injury, not a score.
function projGames(e, before){
  const skill = e.pos==='QB'||e.pos==='RB'||e.pos==='WR'||e.pos==='TE';
  return e.g.filter(g=>g.w<before && (!skill || g.pts!==0)).sort((a,b)=>a.w-b.w);
}
// 60% last three games, 40% season, pulled toward the position average by n/(n+K).
function projBaseline(e, before, means){
  const pm = means[e.pos] != null ? means[e.pos] : 8;
  const g = projGames(e, before); if(!g.length) return {base:pm, n:0, recent:pm, season:pm};
  const pts = g.map(x=>x.pts), recent = projMean(pts.slice(-PROJ_CFG.recentGames)), season = projMean(pts);
  const blend = PROJ_CFG.recentWeight*recent + (1-PROJ_CFG.recentWeight)*season, s = pts.length/(pts.length+PROJ_CFG.shrinkK);
  return {base: pm + s*(blend-pm), n:pts.length, recent, season};
}

// ---- box-score layers ----
let _usageFit = null;
// Points per target and per carry by position, fit across every player-week in the box score file.
function projUsageFit(){
  const Ms = nflAll(); if(!Ms.length) return null; const key = nflKey(); if(_usageFit && _usageFit.key===key) return _usageFit;
  const acc = {};
  Ms.forEach(M=>Object.values(M.pl).forEach(p=>{ if(!['RB','WR','TE'].includes(p.pos)) return; const a = acc[p.pos] || (acc[p.pos] = {tt:0,tc:0,cc:0,tp:0,cp:0});
    p.u.forEach(([w,tg,ca,pts])=>{ a.tt+=tg*tg; a.tc+=tg*ca; a.cc+=ca*ca; a.tp+=tg*pts; a.cp+=ca*pts; }); }));
  const fit = {key};
  Object.keys(acc).forEach(pos=>{ const a = acc[pos], det = a.tt*a.cc-a.tc*a.tc;
    fit[pos] = Math.abs(det)<1e-6 ? {t:1.4,c:0.7} : {t:(a.tp*a.cc-a.cp*a.tc)/det, c:(a.cp*a.tt-a.tp*a.tc)/det}; });
  return _usageFit = fit;
}
function projUsageRecent(p, before){ return (p&&p.u||[]).filter(r=>r[0]<before).slice(-4); }
function projOppPoints(p, before){   // expected points from opportunity alone (targets and carries at league rates)
  const fit = projUsageFit(), f = fit && fit[p.pos]; const rows = projUsageRecent(p, before);
  if(!f || rows.length<3) return null;
  return projMean(rows.map(r=>Math.max(0, f.t*r[1]+f.c*r[2])));
}
function projPosAllowed(M, opp, pos, before){
  const d = M.dp && M.dp[opp] && M.dp[opp][pos]; if(!d) return null;
  const rows = d.filter(r=>r[0]<before); if(!rows.length) return null;
  const lg = []; Object.values(M.dp).forEach(t=>{ const x = t[pos]; if(x) x.filter(r=>r[0]<before).forEach(r=>lg.push(r[1])); });
  if(!lg.length) return null;
  const s = rows.length/(rows.length+4);
  return {factor: 1 + s*(projMean(rows.map(r=>r[1]))/projMean(lg)-1), n:rows.length};
}
// Expected points a defense scores from the league's tier tables, spread over a bell curve (ported from tools/nfl_model.mjs).
const PROJ_PA = [[0,0,5],[1,6,4],[7,13,3],[14,17,1],[18,27,0],[28,34,-1],[35,45,-3],[46,999,-5]];
const PROJ_YA = [[0,99,5],[100,199,3],[200,299,2],[300,349,0],[350,399,-1],[400,449,-3],[450,499,-5],[500,549,-6],[550,9999,-7]];
function projTierExpect(tiers, mean, sd){
  let tot = 0, mass = 0;
  tiers.forEach(([lo,hi,pts])=>{ const a = lo<=0?-Infinity:lo-0.5, b = hi>=9000?Infinity:hi+0.5, pr = projPhi((b-mean)/sd)-projPhi((a-mean)/sd); tot += pr*pts; mass += pr; });
  return mass>0 ? tot/mass : 0;
}
function projDefenseDelta(M, defId, oppId, before, implied){
  // Points the defense gains or loses against this opponent compared with a league-average offense.
  const T = M.tm || {}, d = T[defId], o = T[oppId]; if(!d || !o) return null;
  const rows = (t,k)=>(t[k]||[]).filter((v,i)=>t.wk[i]<before);
  const pa = rows(d,'pa'), ya = rows(d,'ya'), pf = rows(o,'pf'), yd = rows(o,'yds');
  if(pa.length<3 || pf.length<3) return null;
  const LG = {pts:22.5, yds:330};
  const sh = (n,k)=>n/(n+k);
  const pts = (impl)=>{ const m = LG.pts + sh(pf.length,6)*(projMean(pf)-LG.pts) + sh(pa.length,6)*(projMean(pa)-LG.pts); return impl==null?m:0.6*impl+0.4*m; };
  const yds = LG.yds + sh(yd.length,6)*(projMean(yd)-LG.yds) + sh(ya.length,6)*(projMean(ya)-LG.yds);
  const f = (p,y)=>projTierExpect(PROJ_PA, Math.max(6,p), 9.6)+projTierExpect(PROJ_YA, Math.max(150,y), 75);
  return projClip(f(pts(implied), yds) - f(LG.pts, LG.yds), -4, 4);
}

// Weather: the effect sizes are from the fantasypoints.com study of NFL games 2001-2026 (percent change in a player's points against his own average).
// Columns: QB, RB, WR, TE, K. D/ST is left alone (the study measures offenses). Domes and closed roofs are the last row.
const PROJ_DOMES = ['ATL','DET','MIN','NO','LV','DAL','HOU','IND','ARI','LAR','LAC'];
const PROJ_WX_PCT = {
  rain:    {QB:-10.2, RB:-4.2, WR:-8.4, TE:-8.3, K:-5.6},   // any rain
  snow:    {QB:-5.9,  RB:8.1,  WR:-5.2, TE:-8.6, K:-16.2},  // any measured snow
  wind:    {QB:-4.8,  RB:-0.9, WR:-4.5, TE:-2.2, K:-5.7},   // 10+ mph sustained
  cold:    {QB:-4.2,  RB:2.9,  WR:-4.2, TE:-2.8, K:-8.3},   // 39F or colder, dry
  heat:    {QB:2.0,   RB:-8.0, WR:-0.4, TE:-6.3, K:0.3},    // above 85F, dry
  perfect: {QB:1.8,   RB:0.2,  WR:0.3,  TE:2.5,  K:1.4},    // no rain or snow, wind under 10 mph, 40-85F
  dome:    {QB:3.1,   RB:2.2,  WR:4.1,  TE:-0.3, K:4.6}
};
const PROJ_WX_LABEL = {rain:'Rain', snow:'Snow', wind:'Wind (10+ mph)', cold:'Cold (39F or colder)', heat:'Heat (above 85F)', perfect:'Perfect outdoor', dome:'Dome or closed roof'};
// The study's condition for a game: the stadium record {t,w,g,p,s} from tools/weather_scrape.mjs (or ESPN's {t,d} text when there is no record).
// Precedence when conditions overlap: snow, rain, wind, cold, heat, perfect.
function projWxClass(wx, homeAbbr){
  if(PROJ_DOMES.includes(homeAbbr) || (wx && wx.dome)) return 'dome';
  if(!wx || wx.t==null) return null;
  const txt = wx.d || '', legacy = wx.w==null;
  const snow = (+wx.s||0)>=0.1 || /snow|flurr/i.test(txt), rain = !snow && ((+wx.p||0)>=0.2 || (legacy && (/rain|shower|storm|drizzle/i.test(txt))));
  const wind = legacy ? (+wx.g||0)*0.65 : (+wx.w||0);
  if(snow) return 'snow'; if(rain) return 'rain'; if(wind>=10) return 'wind';
  if(wx.t<=39) return 'cold'; if(wx.t>85) return 'heat'; return 'perfect';
}
function projWeather(pos, wx, homeAbbr){
  const c = projWxClass(wx, homeAbbr), row = c && PROJ_WX_PCT[c]; if(!row || row[pos]==null) return 1;
  return 1 + row[pos]/100;
}

// The weather a week's games have, read off any NFL team playing in them: {cls, label, wx, hab} or null.
function projGameWx(year, week, teamId){
  const M = nflm(year); if(!M || teamId==null) return null;
  const slate = (M.next && M.next.week===week) ? M.next.g : (M.lines && M.lines[week]) || null, g = slate && slate[teamId]; if(!g) return null;
  const cls = projWxClass(g.wx, g.hab); return cls ? {cls, label:PROJ_WX_LABEL[cls], wx:g.wx||null, hab:g.hab} : null;
}
// A readable line: "Rain, 41F, wind 12 mph".
function projWxText(w){
  if(!w) return ''; const x = w.wx||{}, bits = [w.label];
  if(w.cls!=='dome'){ if(x.t!=null) bits.push(x.t+'F'); if(x.w!=null) bits.push('wind '+Math.round(x.w)+' mph'); if((+x.p||0)>=0.2) bits.push(x.p+' mm rain'); if((+x.s||0)>=0.1) bits.push(x.s+' cm snow'); }
  return bits.join(', ');
}
// The team a player was on going into `week` (players get traded; the file's top-level team is only the latest).
function projTeamAt(rec, week){ const r = (rec.u||[]).filter(x=>x[0]<week && x[6]!=null).pop() || (rec.u||[]).find(x=>x[6]!=null); return r ? String(r[6]) : rec.t; }
// Touchdowns per target and per carry across the league, then what a player's recent opportunity should have produced.
let _tdRate = null;
function projTdRate(){
  const Ms = nflAll(); if(!Ms.length) return null; const key = nflKey(); if(_tdRate && _tdRate.key===key) return _tdRate;
  const a = {}; Ms.forEach(M=>Object.values(M.pl).forEach(p=>{ if(!['RB','WR','TE'].includes(p.pos)) return; const x = a[p.pos] || (a[p.pos] = {tg:0,rt:0,ca:0,ct:0});
    p.u.forEach(r=>{ x.tg+=r[1]; x.ca+=r[2]; x.rt+=(r[4]||0); x.ct+=(r[5]||0); }); }));
  const out = {key}; Object.keys(a).forEach(k=>{ out[k] = {rec:a[k].tg?a[k].rt/a[k].tg:0, rush:a[k].ca?a[k].ct/a[k].ca:0}; }); return _tdRate = out;
}
// Touchdown regression: points owed back (or owed forward) from the last four games' touchdown luck.
function projTdLuck(rec, pos, before){
  const R = projTdRate(), r = R && R[pos], rows = projUsageRecent(rec, before).filter(x=>x[4]!=null);
  if(!r || rows.length<3) return null;
  const exp = projMean(rows.map(x=>x[1]*r.rec + x[2]*r.rush)), act = projMean(rows.map(x=>(x[4]||0)+(x[5]||0)));
  return projClip(PROJ_CFG.tdWeight*6*(exp-act), -PROJ_CFG.tdCap, PROJ_CFG.tdCap);
}
// Usage trend: opportunity points over the last three games against every earlier game, independent of what those games scored.
function projUsageTrend(rec, pos, before){
  const f = projUsageFit() && projUsageFit()[pos], rows = (rec&&rec.u||[]).filter(r=>r[0]<before);
  if(!f || rows.length<5) return null;
  const op = r=>Math.max(0, f.t*r[1]+f.c*r[2]), recent = rows.slice(-3), earlier = rows.slice(0,-3);
  return projMean(recent.map(op)) - projMean(earlier.map(op));
}

// ---- a single player ----
// Returns {proj, base, layers:{...}} for `week`, using only information from before that week.
function projectPlayerChain(year, week, p, ctx){
  ctx = ctx || {};
  const hist = projHistory(year), means = projPosMeans(year, week);
  const e = hist[projKey(p)] || {key:projKey(p), name:p.name, pos:p.pos, i:p.i, g:[]};
  const b = projBaseline(e, week, means);
  let proj = b.base; const layers = {};
  const M = nflm(year), S = !!ctx.stack;
  // stack mode computes every layer on its own so the fitted weights can scale them; ESPN, bias, injuries and byes are handled outside
  const on = k => { const kk = k==='teammates' ? 'injury' : k; if(S) return !['espn','bias','injury','bye'].includes(k);
    return (ctx.force && ctx.force.has(kk)) || (!PROJ_CFG.off.includes(kk) && !(ctx.skip && ctx.skip.has(kk))); };
  // the week's slate: next week's line and weather, or the line each past week had (so history can test the same inputs)
  const nx = (!ctx.noFuture && M && M.next && M.next.week===week) ? M.next : null;
  const slate = ctx.noFuture || !M ? null : (nx ? nx.g : (M.lines && M.lines[week]) || null);
  const pid = p.i != null ? String(p.i) : null, rec = M && pid ? M.pl[pid] : null;
  const teamId = rec ? projTeamAt(rec, week) : (p.pos==='D/ST' && p.i<0 ? String(-p.i-16000) : null);
  const g = slate && teamId ? slate[teamId] : null;
  // usage, light weight
  if(on('usage') && M && rec){ const op = projOppPoints({pos:p.pos, u:rec.u}, week); if(op!=null){ const w = PROJ_CFG.usageWeight; layers.usage = w*(op-proj); proj += layers.usage; } }
  if(on('tdreg') && M && rec && ['RB','WR','TE'].includes(p.pos)){ const d = projTdLuck(rec, p.pos, week); if(d!=null){ layers.tdreg = d; proj += d; } }
  if(on('trend') && M && rec && ['RB','WR','TE'].includes(p.pos)){ const d = projUsageTrend(rec, p.pos, week); if(d!=null){ layers.trend = PROJ_CFG.trendWeight*d; proj += layers.trend; } }
  // opponent against the position (2)
  if(on('opp') && M && g && ['QB','RB','WR','TE'].includes(p.pos)){
    const a = projPosAllowed(M, g.opp, p.pos, week);
    if(a){ const f = projClip(Math.pow(a.factor, PROJ_CFG.posDefPower), 1-PROJ_CFG.posDefClip, 1+PROJ_CFG.posDefClip); layers.opp = proj*(f-1); proj *= f; }
  }
  if(on('oppOffense') && M && g && p.pos==='D/ST'){
    const imp = g.ou!=null && g.sp!=null ? g.ou/2 - g.sp/2 : null;   // the opponent's implied total (sp = this team's spread, positive when favored)
    const d = projDefenseDelta(M, teamId, g.opp, week, imp);
    if(d!=null){ layers.oppOffense = d; proj += d; }
  }
  // the team's implied total from the betting line: a high-scoring game lifts everyone on the offense
  if(on('total') && g && g.ou!=null && g.sp!=null && ['QB','RB','WR','TE','K'].includes(p.pos)){
    const f = projClip(Math.pow((g.ou/2+g.sp/2)/22.5, PROJ_CFG.totalPower), 0.9, 1.12); layers.total = proj*(f-1); proj *= f; }
  // weather: the study's percent change by position (rain, snow, wind, cold, heat, perfect, dome)
  if(on('weather') && g && (g.wx || PROJ_DOMES.includes(g.hab))){ const f = projWeather(p.pos, g.wx, g.hab); if(f!==1){ layers.weather = proj*(f-1); proj *= f; } }
  // game script from the spread (5): favorites run, underdogs throw
  if(on('script') && g && g.sp!=null){ const s = projClip(g.sp, -14, 14); const k = {RB:0.006, WR:-0.003, TE:-0.003, QB:-0.002}[p.pos];
    if(k){ layers.script = proj*k*s; proj += layers.script; } }
  // injuries (4): the player himself, then his teammates' targets and carries
  const injRaw = nx && pid && M.inj ? M.inj[pid] : null, injF = injRaw && {Out:0, Doubtful:0.3, Questionable:0.92}[injRaw.s] != null ? {Out:0, Doubtful:0.3, Questionable:0.92}[injRaw.s] : 1;
  const inj = on('injury') ? injRaw : null;
  if(inj && injF!==1){ layers.injury = proj*(injF-1); proj *= injF; }
  if(on('teammates') && nx && rec && ['RB','WR','TE'].includes(p.pos)){
    const mates = Object.keys(M.pl).filter(id=>M.pl[id].t===rec.t && M.pl[id].pos===p.pos);
    const load = id => { const rows = projUsageRecent(M.pl[id], week); return rows.length ? projMean(rows.map(r=>r[1]+0.6*r[2])) : 0; };
    let lost = 0, rest = 0;
    mates.forEach(id=>{ const st = M.inj && M.inj[id] ? M.inj[id].s : null; const l = load(id);
      if(st==='Out') lost += l; else rest += l; });
    const mine = load(pid);
    if(lost>0 && rest>0 && mine>0){ const op = projOppPoints({pos:p.pos,u:rec.u}, week)||proj; const per = op/Math.max(1,mine); layers.teammates = 0.45*lost*(mine/rest)*per*0.5; proj += layers.teammates; }
  }
  // ESPN's own projection already counts the matchup, byes, injuries and volume; blend it in by how well it has done
  const eRaw = ctx.noEspn ? null : projEspn(year, week, p);
  if(on('espn') && !ctx.noEspn){ const e = eRaw; if(e!=null){ layers.espn = projEspnWeight(year, week)*(e-proj); proj += layers.espn; } }
  // calibration (9): half of the position's average miss so far this season
  if(on('bias') && !ctx.noBias){ const bias = projBias(year, week)[p.pos]; if(bias && !(inj && inj.s==='Out')){ layers.bias = bias; proj += bias; } }
  // a team on its bye scores nothing: the slate lists every team playing that week
  const byeF = !!(slate && teamId && Object.keys(slate).length>=20 && !slate[teamId]);
  if(on('bye') && byeF){ layers.bye = -proj; proj = 0; }
  return {proj: Math.max(0, proj), base:b.base, n:b.n, layers, pos:p.pos, name:p.name, meta:{injF, bye:byeF, espn:eRaw, teamId}};
}

// ---- the fitted stack ----
// Each layer's contribution is scaled by a weight fit on every graded player-week (model_params.js). Where no fit exists,
// or a position has none, the hand-built chain above runs as before.
const PROJ_STACK_LAYERS = ['usage','tdreg','trend','opp','oppOffense','total','weather','script','teammates'];
function projectPlayer(year, week, p, ctx){
  ctx = ctx || {};
  if(!PROJ_CFG.stack || ctx.noStack || ctx.stack) return projectPlayerChain(year, week, p, ctx);
  const r = projectPlayerChain(year, week, p, Object.assign({}, ctx, {stack:true}));
  const skip = ctx.skip || null, drop = k => skip && skip.has(k);
  if(r.meta.bye && !drop('bye')) return Object.assign(r, {proj:0, layers:{bye:-r.base}});
  const e = ctx.noEspn || drop('espn') ? null : r.meta.espn, pm = PROJ_CFG.stack[p.pos], m = pm && (e!=null ? pm.esp : pm.no);
  if(!m) return projectPlayerChain(year, week, p, ctx);
  let pred = m.b0 + m.a*r.base, got = r.base; const layers = {};
  PROJ_STACK_LAYERS.forEach(k=>{ const d = r.layers[k]; if(d==null || drop(k)) return; const c = m.c[k]!=null ? m.c[k] : 1; layers[k] = c*d; pred += c*d; got += d; });
  if(e!=null){ layers.espn = m.g*(e-got); pred += layers.espn; }
  if(r.meta.injF!==1 && !drop('injury')){ layers.injury = pred*(r.meta.injF-1); pred *= r.meta.injF; }
  return {proj:Math.max(0,pred), base:r.base, n:r.n, layers, pos:p.pos, name:p.name, meta:r.meta, stack:true};
}

// ---- ESPN's projections (saved before each game by tools/espn_projections.mjs) ----
function projEspn(year, week, p){
  if(typeof ESPN_PROJ==='undefined' || !ESPN_PROJ[year] || !ESPN_PROJ[year][week] || p.i==null) return null;
  const v = ESPN_PROJ[year][week].p[String(p.i)]; return v==null ? null : v;
}
const _projEw = {};
// Weight on ESPN's number, fit on the weeks already saved: the slope that best moves our own projection toward what happened.
function projEspnWeight(year, week){
  const k = year+':'+week; if(_projEw[k]!=null) return _projEw[k];
  let num = 0, den = 0, n = 0;
  Object.keys((typeof ESPN_PROJ!=='undefined' && ESPN_PROJ[year]) || {}).map(Number).filter(w=>w<week && PLAYER_SCORES[year] && PLAYER_SCORES[year][w]).forEach(w=>{
    Object.values(PLAYER_SCORES[year][w]).forEach(t=>t.forEach(p=>{ if(p.bench) return; const e = projEspn(year,w,p); if(e==null) return;
      const h = projectPlayer(year, w, p, {noEspn:true, noBias:true, noFuture:true}).proj; num += (p.pts-h)*(e-h); den += (e-h)*(e-h); n++; })); });
  return _projEw[k] = n>=150 && den>0 ? projClip(num/den, 0.3, 0.95) : PROJ_CFG.espnDefault;
}

// ---- report-card calibration of the baseline ----
const _projBias = {};
function projBias(year, week){
  const k = year+':'+week; if(_projBias[k]) return _projBias[k];
  const out = {}, sum = {}, n = {};
  const done = Object.keys(PLAYER_SCORES[year]||{}).map(Number).filter(w=>w>=3 && w<week);
  done.forEach(w=>Object.values(PLAYER_SCORES[year][w]).forEach(t=>t.forEach(p=>{
    if(p.bench) return;
    const r = projectPlayer(year, w, p, {noBias:true, noFuture:true});
    sum[p.pos] = (sum[p.pos]||0)+(p.pts-r.proj); n[p.pos] = (n[p.pos]||0)+1; })));
  Object.keys(sum).forEach(pos=>{ out[pos] = PROJ_CFG.biasWeight*(sum[pos]/n[pos])*(n[pos]/(n[pos]+PROJ_CFG.biasStrength)); });
  return _projBias[k] = out;
}

// ---- a team ----
function projRosterKey(year, week, owner){
  const w = PLAYER_SCORES[year] && PLAYER_SCORES[year][week]; if(!w) return null;
  return Object.keys(w).find(t=>ownerForTeam(year,t)===owner) || null;
}
// ---- lineups ----
// A finished week is graded on the lineup the owner could have set BEFORE it (best available starters by projection), not the one
// he actually used, so the forecast is not told who started. A week still in progress uses the lineup on file (it is locked).
const PROJ_SLOT = {0:'QB', 2:'RB', 4:'WR', 6:'TE', 16:'D/ST', 17:'K'}, PROJ_FLEX = 23, PROJ_IR = 21;
let _projMode = {lineup:'pregame', sd:'blend'};
const _projActual = {};
function projActualMap(year, week){   // player key -> points actually scored that week (any team)
  const k = year+':'+week; if(_projActual[k]) return _projActual[k];
  const m = {}, w = PLAYER_SCORES[year] && PLAYER_SCORES[year][week];
  if(w) Object.values(w).forEach(t=>t.forEach(p=>{ m[projKey(p)] = p.pts; }));
  return _projActual[k] = m;
}
function projWeekFinal(year, week){ return !!((MATCHUPS[year]||[]).find(w=>w.w===week && w.g && w.g.some(g=>g[1]!=null || g[3]!=null) && !w.live)); }
// Best lineup from the roster as it stood after last week, using last week's slots (1 QB, 2 RB, 2 WR, 1 TE, 1 FLEX, K, D/ST in this league).
function projPredictLineup(year, week, owner, ctx){
  for(let w=week-1; w>=1; w--){
    const key = projRosterKey(year, w, owner); if(!key) continue;
    const roster = PLAYER_SCORES[year][w][key].filter(p=>p.slotId!==PROJ_IR);
    const slots = {}; let flex = 0;
    roster.filter(p=>!p.bench).forEach(p=>{ if(p.slotId===PROJ_FLEX) flex++; else slots[p.pos] = (slots[p.pos]||0)+1; });
    const scored = roster.map(p=>({p, proj: projectPlayer(year, week, p, ctx).proj})).sort((x,y)=>y.proj-x.proj);
    const chosen = [], used = new Set();
    Object.keys(slots).forEach(pos=>{ let n = slots[pos]; scored.forEach(c=>{ if(n>0 && c.p.pos===pos && !used.has(c)){ used.add(c); chosen.push(c); n--; } }); });
    let f = flex; scored.forEach(c=>{ if(f>0 && !used.has(c) && ['RB','WR','TE'].includes(c.p.pos)){ used.add(c); chosen.push(c); f--; } });
    return {source:'predicted', from:w, players: chosen.map(c=>c.p), proj: new Map(chosen.map(c=>[c.p, c.proj]))};
  }
  return null;
}
function projLineup(year, week, owner, ctx){
  ctx = ctx || {};
  const key = projRosterKey(year, week, owner), mode = ctx.lineup || _projMode.lineup;
  const useActual = key && (mode==='actual' || !projWeekFinal(year, week));
  if(useActual) return {source:'week', players: PLAYER_SCORES[year][week][key].filter(p=>!p.bench)};
  if(mode==='last'){ for(let w=week-1; w>=1; w--){ const k = projRosterKey(year, w, owner); if(k) return {source:'last', players: PLAYER_SCORES[year][w][k].filter(p=>!p.bench)}; } }
  const pr = projPredictLineup(year, week, owner, ctx); if(pr) return pr;
  return {source:'none', players:[]};
}
function projTeam(year, week, owner, ctx){
  const L = projLineup(year, week, owner, ctx), am = L.source==='predicted' ? projActualMap(year, week) : null;
  const rows = L.players.map(p=>{ const r = projectPlayer(year, week, p, ctx);
    const actual = am ? (am[projKey(p)]!=null ? am[projKey(p)] : null) : p.pts;
    return {name:p.name, pos:p.pos, actual, proj:r.proj, layers:r.layers, id:p.i, tid:r.meta&&r.meta.teamId||null, sd:projPlayerSd(year, week, p)}; });
  // players on the same NFL team rise and fall together, so their spreads add with a positive correlation
  let cov = 0; for(let i=0;i<rows.length;i++) for(let j=i+1;j<rows.length;j++) if(rows[i].tid && rows[i].tid===rows[j].tid) cov += rows[i].sd*rows[j].sd;
  const sdP = Math.sqrt(Math.max(1, rows.reduce((a,r)=>a+r.sd*r.sd, 0) + 2*PROJ_CFG.rho*cov));
  return {owner, week, source:L.source, rows, proj: rows.reduce((a,r)=>a+r.proj,0), sdP};
}
// ---- spread ----
// One player's own week-to-week spread: his history, pulled toward his position's spread.
const PROJ_SD_DEFAULT = {QB:7.5, RB:6.5, WR:6.5, TE:4.8, K:3.6, 'D/ST':4.6};
const _projPosSd = {};
function projPosSd(year, before){
  const k = year+':'+before; if(_projPosSd[k]) return _projPosSd[k];
  const a = {}; const hist = projHistory(year);
  Object.values(hist).forEach(e=>{ const g = projGames(e, before).filter(x=>x.started); if(g.length<3) return;
    const m = projMean(g.map(x=>x.pts)); (a[e.pos] || (a[e.pos] = [])).push(...g.map(x=>(x.pts-m)*(x.pts-m))); });
  const out = {}; Object.keys(PROJ_SD_DEFAULT).forEach(pos=>{ const v = a[pos]; out[pos] = v && v.length>=30 ? Math.sqrt(projMean(v)) : PROJ_SD_DEFAULT[pos]; });
  return _projPosSd[k] = out;
}
function projPlayerSd(year, week, p){
  const pos = projPosSd(year, week)[p.pos] || 6, e = projHistory(year)[projKey(p)]; if(!e) return pos;
  const g = projGames(e, week).map(x=>x.pts); if(g.length<2) return pos;
  const m = projMean(g), v = projMean(g.map(x=>(x-m)*(x-m))), K = 4, n = g.length;
  return Math.sqrt((n*v + K*pos*pos)/(n+K));
}
const _projSd = {};
function projSdHistory(year, week, owner){
  const mine = [], all = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<week).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>{
    all.push(sa, sb); if(ownerForTeam(year,a)===owner) mine.push(sa); if(ownerForTeam(year,b)===owner) mine.push(sb); }));
  const sd = a => { const m = projMean(a); return Math.sqrt(projMean(a.map(x=>(x-m)*(x-m)))); };
  const lg = all.length>=12 ? sd(all) : 22, w = Math.min(1, mine.length/10);
  return Math.max(14, mine.length>=4 ? sd(mine)*w + lg*(1-w) : lg);
}
// Team spread: from the team's past scores, from its lineup's player spreads added in quadrature, or half of each.
function projSd(year, week, owner){
  const k = year+':'+week+':'+owner+':'+_projMode.sd+':'+_projMode.lineup+':'+PROJ_CFG.rho; if(_projSd[k]!=null) return _projSd[k];
  const hs = projSdHistory(year, week, owner); if(_projMode.sd==='team') return _projSd[k] = hs;
  const T = projTeamCached(year, week, owner), ps = T.sdP*PROJ_CFG.playerSdScale;
  return _projSd[k] = !T.rows.length ? hs : _projMode.sd==='players' ? ps : Math.sqrt(0.5*hs*hs + 0.5*ps*ps);
}
// Stretch (or shrink) the raw probability by how far past weeks' results followed it.
const _projCal = {};
function projCalibration(year, week){
  const k = year+':'+week+':'+_projMode.sd+':'+_projMode.lineup; if(_projCal[k]!=null) return _projCal[k];
  const xs = [], ys = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w>=4 && w.w<week).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>{
    const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b); if(!oa||!ob||sa===sb) return;
    const p = projRawWin(year, wk.w, oa, ob); xs.push(p-0.5); ys.push((sa>sb?1:0)-0.5); }));
  if(xs.length<12) return _projCal[k] = PROJ_CFG.calibDefault;
  let num = 0, den = 0; xs.forEach((x,i)=>{ num += x*ys[i]; den += x*x; });
  return _projCal[k] = projClip(den>0 ? num/den : PROJ_CFG.calibDefault, 0.2, 1);
}
const _projTeamCache = {};   // (cleared by tests; keys include the ESPN data present)
function projTeamCached(year, week, owner){
  const k = year+':'+week+':'+owner+':'+_projMode.lineup+':'+(nflm(year)?nflm(year).through:0)+':'+(PROJ_CFG.stack?1:0)+':'+((typeof ESPN_PROJ!=='undefined'&&ESPN_PROJ[year]&&ESPN_PROJ[year][week])?1:0); return _projTeamCache[k] || (_projTeamCache[k] = projTeam(year, week, owner));
}
function projRawWin(year, week, a, b){
  const A = projTeamCached(year, week, a), B = projTeamCached(year, week, b);
  const sd = Math.sqrt(projSd(year,week,a)**2 + projSd(year,week,b)**2);
  return projPhi((A.proj-B.proj)/sd);
}
// Pregame win probability of owner `a` against `b`.
// Average score of an owner's earlier regular-season games this year (the league average before three games exist).
function projPpg(year, week, owner){
  const mine = [], all = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<week).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>{ all.push(sa,sb); if(ownerForTeam(year,a)===owner) mine.push(sa); if(ownerForTeam(year,b)===owner) mine.push(sb); }));
  const lg = all.length ? projMean(all) : 100, n = mine.length;
  return n ? (n*projMean(mine)+3*lg)/(n+3) : lg;
}
// z-scores the win model works from: projected gap and season-average gap, each over the combined spread of the two teams.
function projWinFeatures(year, week, a, b, bonus){
  const A = projTeamCached(year, week, a), B = projTeamCached(year, week, b), sd = Math.sqrt(projSd(year,week,a)**2 + projSd(year,week,b)**2);
  return {z:(A.proj+(bonus||0)-B.proj)/sd, ppg:(projPpg(year,week,a)-projPpg(year,week,b))/sd};
}
// Pregame win probability of owner `a` against `b`: the fitted logistic when there is one, else the raw normal stretched by past results.
function projWinProb(year, week, a, b, bonus){
  if(PROJ_CFG.winK!=null){ const f = projWinFeatures(year, week, a, b, bonus); return 1/(1+Math.exp(-(PROJ_CFG.winK*f.z + (PROJ_CFG.winW||0)*f.ppg))); }
  const A = projTeamCached(year, week, a), B = projTeamCached(year, week, b), sd = Math.sqrt(projSd(year,week,a)**2 + projSd(year,week,b)**2);
  const p = projPhi((A.proj+(bonus||0)-B.proj)/sd); return 0.5 + projCalibration(year, week)*(p-0.5); }

// ---- a whole week ----
function projWeek(year, week){
  const sched = (FULL_SCHEDULE[year]||[]).find(w=>w.w===week); if(!sched) return null;
  const done = (MATCHUPS[year]||[]).find(w=>w.w===week);
  return sched.g.map(([ta,tb], i)=>{
    const a = ownerForTeam(year,ta), b = ownerForTeam(year,tb);
    const A = projTeamCached(year,week,a), B = projTeamCached(year,week,b), p = projWinProb(year,week,a,b);
    const g = done && done.g[i] && ownerForTeam(year,done.g[i][0])===a ? done.g[i] : done && done.g.find(x=>ownerForTeam(year,x[0])===a);
    return {a, b, ta, tb, pa:p, raw:projRawWin(year,week,a,b), projA:A.proj, projB:B.proj, source:A.source, actualA: g?g[1]:null, actualB: g?g[3]:null, rowsA:A.rows, rowsB:B.rows};
  });
}

// ---- live: win probability with part of the week banked ----
// g is a LIVE game ({a,b,aPts,aRem,bPts,bRem}). Spread of what is left scales with the share of the week still to play.
function projLiveGame(year, week, g){
  const a = ownerForTeam(year,g.a), b = ownerForTeam(year,g.b);
  const fa = Math.min(1, Math.max(0.02, g.aRem/Math.max(40, teamBaseMean(a,year)))), fb = Math.min(1, Math.max(0.02, g.bRem/Math.max(40, teamBaseMean(b,year))));
  const mu = (g.aPts+g.aRem) - (g.bPts+g.bRem);
  const sd = Math.sqrt(projSd(year,week,a)**2*fa + projSd(year,week,b)**2*fb);
  return {a, b, projA:g.aPts+g.aRem, projB:g.bPts+g.bRem, pa: sd>0 ? projPhi(mu/sd) : (mu>0?1:0)};
}

// ---- input check: does each input make the projections better? ----
// For every week that has box-score data, the same starters are projected with and without each input.
const PROJ_INPUTS = [['bye','Bye weeks'],['tdreg','Touchdown regression'],['trend','Usage trend'],['usage','Usage (targets, carries)'],['opp','Opponent by position'],['oppOffense','Opposing offense (D/ST)'],['total','Betting line: team total'],['weather','Weather'],['script','Game script (spread)'],['espn','ESPN projection'],['bias','Report-card correction']];
// Average starter miss over every week with box-score data, under the current settings (what the weekly refit minimizes).
function projFullMiss(year, fromWeek){
  const M = nflm(year); if(!M || !M.lines) return null;
  const weeks = Object.keys(M.lines).map(Number).filter(w=>w>=(fromWeek||3) && PLAYER_SCORES[year] && PLAYER_SCORES[year][w]).sort((a,b)=>a-b);
  let ae = 0, n = 0;
  weeks.forEach(w=>Object.values(PLAYER_SCORES[year][w]).forEach(t=>t.forEach(p=>{ if(p.bench) return; ae += Math.abs(projectPlayer(year, w, p, {}).proj-p.pts); n++; })));
  return n ? {miss:ae/n, n, weeks:weeks.length} : null;
}
const _projAbl = {};
function projAblation(year){
  const M = nflm(year); if(!M || !M.lines) return null;
  const k = year+':'+M.through+':'+(PROJ_CFG.stack?1:0)+':'+Object.keys((typeof ESPN_PROJ!=='undefined'&&ESPN_PROJ[year])||{}).length; if(_projAbl[k]) return _projAbl[k];
  const weeks = Object.keys(M.lines).map(Number).filter(w=>w>=3 && PLAYER_SCORES[year] && PLAYER_SCORES[year][w]).sort((a,b)=>a-b);
  if(!weeks.length) return null;
  const sets = {all:{}}; PROJ_INPUTS.forEach(([id])=>{ sets[id] = PROJ_CFG.off.includes(id) ? {force:new Set([id])} : {skip:new Set([id])}; });
  const acc = {}; Object.keys(sets).forEach(id=>{ acc[id] = {ae:0, n:0}; });
  weeks.forEach(w=>Object.values(PLAYER_SCORES[year][w]).forEach(t=>t.forEach(p=>{ if(p.bench) return;
    Object.keys(sets).forEach(id=>{ const r = projectPlayer(year, w, p, sets[id]); acc[id].ae += Math.abs(r.proj-p.pts); acc[id].n++; }); })));
  const full = acc.all.ae/acc.all.n;
  return _projAbl[k] = {weeks, n:acc.all.n, full, rows:PROJ_INPUTS.map(([id,label])=>{ const off = PROJ_CFG.off.includes(id), m = acc[id].ae/acc[id].n; return {id, label, off, miss:m, delta: off ? full-m : m-full}; })};
}

// ---- tests of the model's own choices (lineup guess, spread) ----
function projSetMode(m){ _projMode = Object.assign({}, _projMode, m);
  [_projSd,_projCal,_projTeamCache].forEach(o=>{ Object.keys(o).forEach(k=>delete o[k]); }); }
// Every graded game of a season under the current mode: probability, projected and actual scores.
function projGames_(year, fromWeek){
  const out = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w>=(fromWeek||3) && projWeekFinal(year, w.w)).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>{
    const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b); if(!oa||!ob) return;
    const A = projTeamCached(year,wk.w,oa), B = projTeamCached(year,wk.w,ob);
    out.push({w:wk.w, a:oa, b:ob, sa, sb, pa:projWinProb(year,wk.w,oa,ob), pA:A.proj, pB:B.proj}); }));
  return out;
}
// Graded games with the numbers the win model uses (projected gap and score-history gap, each in units of combined spread).
function projGameFeatures(year, fromWeek){
  const out = [];
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w>=(fromWeek||4) && projWeekFinal(year, w.w)).forEach(wk=>wk.g.forEach(([a,sa,b,sb])=>{
    const oa = ownerForTeam(year,a), ob = ownerForTeam(year,b); if(!oa||!ob||sa===sb) return;
    const f = projWinFeatures(year, wk.w, oa, ob), A = projTeamCached(year,wk.w,oa), B = projTeamCached(year,wk.w,ob);
    out.push({y:year, w:wk.w, z:f.z, ppg:f.ppg, win:sa>sb?1:0, miss:(Math.abs(A.proj-sa)+Math.abs(B.proj-sb))/2}); }));
  return out;
}
// Residual correlation between two starters on the same NFL team in the same fantasy lineup (graded weeks).
function projSameTeamRho(year, fromWeek){
  let num = 0, n = 0;
  (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w>=(fromWeek||4) && projWeekFinal(year, w.w)).forEach(wk=>{
    Object.keys(PLAYER_SCORES[year][wk.w]||{}).map(t=>ownerForTeam(year,t)).filter(Boolean).forEach(o=>{ const T = projTeam(year, wk.w, o);
      for(let i=0;i<T.rows.length;i++) for(let j=i+1;j<T.rows.length;j++){ const x = T.rows[i], y = T.rows[j]; if(!x.tid || x.tid!==y.tid || x.actual==null || y.actual==null) continue;
        num += (x.actual-x.proj)*(y.actual-y.proj)/(x.sd*y.sd); n++; } }); });
  return {rho:n?num/n:0, n};
}
function projScore(games){
  let right = 0, n = 0, br = 0, ll = 0, ae = 0;
  games.forEach(g=>{ if(g.sa===g.sb) return; const y = g.sa>g.sb ? 1 : 0, p = projClip(g.pa, 0.02, 0.98);
    n++; if((p>0.5)===(y===1)) right++; br += (p-y)*(p-y); ll -= y ? Math.log(p) : Math.log(1-p); ae += Math.abs(g.pA-g.sa)+Math.abs(g.pB-g.sb); });
  return {n, right, brier:br/n, logloss:ll/n, teamMiss:ae/(2*n)};
}
// Graded results from week 4 on, so every probability has at least a month of that season behind it.
function projLineupSdTest(year){
  const keep = Object.assign({}, _projMode), res = {};
  try{
    [['actual','blend'],['last','blend'],['pregame','team'],['pregame','players'],['pregame','blend']].forEach(([lineup,sd])=>{
      projSetMode({lineup, sd}); res[lineup+':'+sd] = projScore(projGames_(year, 4)); });
  } finally { projSetMode(keep); }
  return res;
}
