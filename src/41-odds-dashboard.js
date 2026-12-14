/* ============ PAGE: ODDS ============ */

// Read-only odds board built from the same projection model as Championship
// Odds and the Dashboard win bars (teamBaseMean / teamScoreStdDev). Nothing here
// takes bets or tracks money; it is a display of what the model thinks.
//
// Lines: closed-form from two independent normals per game.
// Props, player props and futures: Monte Carlo, run once after first paint and
// cached (the cache key is the year + the last week played).
const _oddsCache = {};
const ODDS_TRACK_FROM = {2026: 6};               // tracker starts with these weeks and counts forward
const ODDS_WEEK_SIMS = 6000;
const ODDS_ESPN_WEIGHT = 1;                      // share of a week's projection that comes from ESPN when it is on file (1 = ESPN only)
function oddsEspn(year, week){
  return (typeof ESPN_PROJECTIONS!=="undefined" && ESPN_PROJECTIONS[year] && ESPN_PROJECTIONS[year][week]) || null;
}
const ODDS_FUTURE_SIMS = 5000;
const ODDS_ML_SHRINK = 0.6;                      // backtest on 2024-25: log-loss is lowest near 0.5-0.6

function oddsFmt(p){
  if(p < 0.002 || p > 0.998) return "\u2014";
  p = Math.min(0.99, Math.max(0.01, p));
  let a = p>=0.5 ? -(p/(1-p))*100 : ((1-p)/p)*100;
  a = Math.abs(a) >= 1000 ? Math.round(a/50)*50 : Math.abs(a) >= 200 ? Math.round(a/10)*10 : Math.round(a/5)*5;
  if(Math.abs(a) < 100) a = a<0 ? -100 : 100;
  return (a>0?"+":"") + a;
}

// Fantasy scoring is streaky, so prices for "who finishes first" markets are pulled
// toward an even split instead of following the raw simulation (which says a top team
// has a 1-in-300 shot at the low score). Square-root flattening, then a blend with even odds.
function oddsFluke(ps, keep){
  keep = keep==null ? 0.65 : keep;
  const q = ps.map(x=>Math.sqrt(Math.max(0,x))), tot = q.reduce((a,b)=>a+b,0) || 1, n = ps.length;
  return q.map(x=>keep*x/tot + (1-keep)/n);
}
function oddsPull(p, base, lam){ return (1-lam)*p + lam*base; }
function oddsHalf(x){ return Math.round(x*2)/2; }
function oddsSpreadTxt(l){ return l===0 ? "PK" : (l>0?"+":"") + l.toFixed(1).replace(/\.0$/,".0"); }
function oddsMedianLine(arr){            // nearest half-point line at the median, so over/under is about even
  const s = arr.slice().sort((a,b)=>a-b);
  const med = (s[Math.floor((s.length-1)/2)] + s[Math.ceil((s.length-1)/2)])/2;
  return Math.floor(med) + 0.5;
}
function oddsOver(arr, line){ let n=0; for(let i=0;i<arr.length;i++) if(arr[i]>line) n++; return n/arr.length; }

// Run fn with only the weeks before `week` visible for `year`, so a line can be
// rebuilt from the data that existed before that week was played.
function oddsWithDataBefore(year, week, fn){
  const saved = MATCHUPS[year];
  MATCHUPS[year] = (saved||[]).filter(w=>w.playoff || w.w < week);
  const off = LIVE_OFF; LIVE_OFF = true;
  try{ return fn(); } finally { MATCHUPS[year] = saved; LIVE_OFF = off; }
}

// One game's lines from two teams' projected mean/SD.
// Projected points per team, recentered so the league-wide average projection
// equals the league's actual average PPG this season. The shared model blends in
// roster strength, which runs high; this keeps each team's relative strength but
// stops totals from drifting above what the league really scores.
function oddsMeansMap(year, week){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const raw = {}; owners.forEach(id=>{ raw[id] = teamBaseMean(id, year); });
  const rows = computeCurrentStandings(year).filter(r=>r.games>0);
  let shift = 0;
  if(rows.length >= 6){
    const actual = rows.reduce((a,r)=>a+r.pf/r.games,0)/rows.length;
    const proj = owners.reduce((a,id)=>a+raw[id],0)/owners.length;
    shift = proj - actual;
  }
  const out = {}; owners.forEach(id=>{ out[id] = raw[id] - shift; });
  // ESPN's projected total for the week, when on file, carries most of the weight.
  const espn = week ? oddsEspn(year, week) : null;
  if(espn && espn.teams){
    Object.entries(espn.teams).forEach(([team, pts])=>{
      const id = ownerForTeam(year, team);
      if(id && out[id]!=null) out[id] = ODDS_ESPN_WEIGHT*pts + (1-ODDS_ESPN_WEIGHT)*out[id];
    });
  }
  return out;
}
function oddsGameLine(oA, oB, year, means){
  means = means || oddsMeansMap(year);
  const mA = means[oA], mB = means[oB];
  const sdA = teamScoreStdDev(oA, year), sdB = teamScoreStdDev(oB, year);
  return oddsBuildLine(oA, oB, mA, mB, sdA, sdB);
}
function oddsBuildLine(oA, oB, mA, mB, sdA, sdB){
  const comb = Math.sqrt(sdA*sdA + sdB*sdB) || 1;
  const diff = mA - mB;
  const pA = 0.5 + ODDS_ML_SHRINK*(normalCDF(diff/comb)-0.5);   // weekly fantasy results are streaky: pull win odds toward even
  const favIsA = diff >= 0;
  const spreadLine = oddsHalf(Math.abs(diff));              // favorite lays this many
  const pFavCover = 1 - normalCDF((spreadLine - Math.abs(diff))/comb);
  const total = mA + mB;
  const totalLine = oddsHalf(total) % 1 === 0 ? oddsHalf(total)+0.5 : oddsHalf(total);
  const pOver = 1 - normalCDF((totalLine - total)/comb);
  return {oA, oB, mA, mB, sdA, sdB, comb, diff, pA, favIsA, spreadLine, pFavCover, total, totalLine, pOver};
}
function oddsWeekLines(year, week){
  const wk = (FULL_SCHEDULE[year]||[]).find(w=>w.w===week);
  if(!wk) return [];
  const means = oddsMeansMap(year, week);
  return wk.g.map(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    return (oA && oB) ? oddsGameLine(oA, oB, year, means) : null;
  }).filter(Boolean);
}
// Lines as they stood before a played week: the frozen copy in ODDS_LOCKED
// when one exists, otherwise rebuilt from the data that came before the week.
function oddsLinesBefore(year, week){
  if(typeof ODDS_LOCKED!=="undefined" && ODDS_LOCKED[year] && ODDS_LOCKED[year][week]){
    return ODDS_LOCKED[year][week].map(r=>oddsBuildLine(r.a, r.b, r.mA, r.mB, r.sdA, r.sdB));
  }
  return oddsWithDataBefore(year, week, ()=>oddsWeekLines(year, week));
}

// ---- player pool for the player props (last week's starters, shrunk to position averages)
function oddsPlayerPool(year, week){
  const weeks = Object.keys(PLAYER_SCORES[year]||{}).map(Number).sort((a,b)=>a-b);
  if(!weeks.length) return [];
  const last = weeks[weeks.length-1];
  const hist = {}, posScores = {};
  weeks.forEach(w=>{
    Object.entries(PLAYER_SCORES[year][w]).forEach(([team,list])=>{
      list.forEach(p=>{
        if(p.bench) return;
        (hist[p.name] = hist[p.name] || []).push(p.pts);
        (posScores[p.pos] = posScores[p.pos] || []).push(p.pts);
      });
    });
  });
  const posStat = {};
  Object.keys(posScores).forEach(pos=>{
    const a = posScores[pos], m = a.reduce((x,y)=>x+y,0)/a.length;
    const sd = Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/a.length);
    posStat[pos] = {mean:m, sd};
  });
  const pool = [];
  Object.entries(PLAYER_SCORES[year][last]).forEach(([team,list])=>{
    const owner = ownerForTeam(year, team);
    if(!owner) return;
    list.filter(p=>!p.bench).forEach(p=>{
      const ps = posStat[p.pos]; if(!ps) return;
      if(week && isOnByeWeek(year, week, p.name)) return;   // on a bye this week
      const h = hist[p.name] || [], n = h.length, k = 2;
      const mu = (h.reduce((x,y)=>x+y,0) + k*ps.mean) / (n + k);
      pool.push({name:p.name, pos:p.pos, owner, mu, sd:ps.sd});
    });
  });
  // ESPN's projected leaders replace the model's mean for those players (added to the
  // pool if they were benched last week); everyone else on that team is capped at
  // the team's third projected leader, since ESPN already named its top three.
  const espn = week ? oddsEspn(year, week) : null;
  if(espn && espn.leaders){
    Object.entries(espn.leaders).forEach(([team, leaders])=>{
      const owner = ownerForTeam(year, team); if(!owner) return;
      const roster = (PLAYER_SCORES[year][last] || {})[team] || [];
      const cap = Math.min(...leaders.map(l=>l[1]));
      const named = new Set();
      leaders.forEach(([abbr, pts])=>{
        const m = abbr.match(/^([A-Z])\.\s+(.+?)(?:\.\.\.)?$/); if(!m) return;
        const ini = m[1], rest = m[2].toLowerCase();
        let hit = roster.find(p=>{ const t = p.name.split(/\s+/); return t[0][0]===ini && t.slice(1).join(' ').toLowerCase().startsWith(rest); });
        const matches = p=>{ const t = p.name.split(/\s+/); return t[0][0]===ini && t.slice(1).join(' ').toLowerCase().startsWith(rest); };
        if(!hit){
          // not on last week's roster: look through this team's earlier weeks, then the whole league, then past years
          const scopes = [
            ()=>Object.values(PLAYER_SCORES[year]).flatMap(w=>w[team]||[]),
            ()=>Object.values(PLAYER_SCORES[year]).flatMap(w=>Object.values(w).flat()),
            ()=>Object.values(PLAYER_SCORES).flatMap(y=>Object.values(y).flatMap(w=>Object.values(w).flat()))
          ];
          for(const sc of scopes){ hit = sc().find(matches); if(hit) break; }
        }
        if(!hit) return;
        named.add(hit.name);
        const ps = posStat[hit.pos]; if(!ps) return;
        const cur = pool.find(p=>p.name===hit.name && p.owner===owner);
        if(cur){ cur.mu = ODDS_ESPN_WEIGHT*pts + (1-ODDS_ESPN_WEIGHT)*cur.mu; cur.espn = pts; }
        else pool.push({name:hit.name, pos:hit.pos, owner, mu:pts, sd:ps.sd, espn:pts});
      });
      // Rest of the lineup: ESPN's team total minus its three named leaders, split across
      // the other starters in proportion to their usual output. Lineup size comes from
      // espn.slots (default 9 starters).
      const total = espn.teams && espn.teams[team];
      const slots = (espn.slots && espn.slots[team]) || 9;
      const others = pool.filter(p=>p.owner===owner && !named.has(p.name)).sort((x,y)=>y.mu-x.mu);
      others.slice(Math.max(0, slots-named.size)).forEach(p=>{ pool.splice(pool.indexOf(p),1); });
      const kept = others.slice(0, Math.max(0, slots-named.size));
      const leaderSum = leaders.reduce((a,l)=>a+l[1],0);
      if(total!=null && kept.length){
        const rest = Math.max(0, total - leaderSum), w = kept.reduce((a,p)=>a+p.mu,0);
        if(w>0) kept.forEach(p=>{ p.mu = rest * p.mu / w; p.est = true; });
      } else {
        kept.forEach(p=>{ if(p.mu>cap) p.mu = cap; });
      }
    });
  }
  return pool;
}

// ---- weekly Monte Carlo for the props
function oddsSimWeek(year, lines, week){
  const nG = lines.length, nT = nG*2;
  const pool = oddsPlayerPool(year, week);
  const floor = 30;
  const hiCut = (()=>{ const avg = lines.reduce((a,l)=>a+l.mA+l.mB,0)/nT; const sd = lines.reduce((a,l)=>a+l.sdA+l.sdB,0)/nT; return Math.round((avg+1.5*sd)/5)*5; })();
  const loCut = (()=>{ const avg = lines.reduce((a,l)=>a+l.mA+l.mB,0)/nT; const sd = lines.reduce((a,l)=>a+l.sdA+l.sdB,0)/nT; return Math.round((avg-1.5*sd)/5)*5; })();
  const S = ODDS_WEEK_SIMS;
  const maxTeam = new Array(nT).fill(0), minTeam = new Array(nT).fill(0);
  const closestG = new Array(nG).fill(0), blowG = new Array(nG).fill(0);
  const closestM = [], blowM = [], highS = [], lowS = [], tot = [], upsets = [], under10 = [];
  let anyHi = 0, anyLo = 0;
  const pCount = new Array(pool.length).fill(0), posCount = {}, topPts = [];
  for(let s=0; s<S; s++){
    const sc = new Array(nT);
    let hi=-1, hiI=0, lo=1e9, loI=0, total=0, cM=1e9, cG=0, bM=-1, bG=0, up=0, u10=0;
    for(let g=0; g<nG; g++){
      const L = lines[g];
      const a = Math.max(floor, randNormal(L.mA, L.sdA)), b = Math.max(floor, randNormal(L.mB, L.sdB));
      sc[g*2]=a; sc[g*2+1]=b; total += a+b;
      const m = Math.abs(a-b);
      if(m<cM){cM=m;cG=g;} if(m>bM){bM=m;bG=g;} if(m<10) u10++;
      const aWon = a>b; if(aWon !== L.favIsA) up++;
    }
    for(let i=0;i<nT;i++){ if(sc[i]>hi){hi=sc[i];hiI=i;} if(sc[i]<lo){lo=sc[i];loI=i;} }
    maxTeam[hiI]++; minTeam[loI]++; closestG[cG]++; blowG[bG]++;
    closestM.push(cM); blowM.push(bM); highS.push(hi); lowS.push(lo); tot.push(total); upsets.push(up); under10.push(u10);
    if(hi>=hiCut) anyHi++; if(lo<=loCut) anyLo++;
    if(pool.length){
      let best=-1, bi=0;
      for(let i=0;i<pool.length;i++){ const p = pool[i]; const v = Math.max(0, randNormal(p.mu, p.sd)); if(v>best){best=v;bi=i;} }
      pCount[bi]++; posCount[pool[bi].pos] = (posCount[pool[bi].pos]||0)+1; topPts.push(best);
    }
  }
  return {S, lines, pool, hiCut, loCut, maxTeam, minTeam, closestG, blowG, closestM, blowM, highS, lowS, tot, upsets, under10,
          anyHi: anyHi/S, anyLo: anyLo/S, pCount, posCount, topPts};
}

// ---- season futures Monte Carlo (title, playoffs, 1-seed, division, last place, scoring title, win totals)
// Roster tilt from the NFL market: each fantasy team's starters (last week's lineup) are
// mapped to their NFL teams, and the average of (projected NFL wins - 8.5) nudges the
// team's rest-of-season scoring up or down by 1% per win of difference, capped at 2%.
const ODDS_NFL_TILT_PER_WIN = 0.01;
function oddsNflFactors(year){
  const out = {};
  if(typeof NFL_ODDS==="undefined") return out;
  const wins = {}; NFL_ODDS.rows.forEach(r=>{ wins[r[0]] = r[8]; });
  const weeks = Object.keys(PLAYER_SCORES[year]||{}).map(Number);
  if(!weeks.length) return out;
  const last = Math.max(...weeks), sums = {}, ns = {};
  Object.entries(PLAYER_SCORES[year][last]).forEach(([team,list])=>{
    const id = ownerForTeam(year, team); if(!id) return;
    list.filter(p=>!p.bench).forEach(p=>{
      const t = PLAYER_NFL_TEAM[p.name]; if(!t || wins[t]==null) return;
      sums[id] = (sums[id]||0) + (wins[t]-8.5); ns[id] = (ns[id]||0)+1;
    });
  });
  Object.keys(sums).forEach(id=>{
    const avg = sums[id]/ns[id];
    out[id] = Math.max(0.98, Math.min(1.02, 1 + ODDS_NFL_TILT_PER_WIN*avg));
  });
  return out;
}
// Byes and injuries over the rest of the season. Each starter (last week's lineup) who is on
// an NFL bye in a given week costs his team (1 - R) of his usual output that week, where R is
// what a replacement returns; a starter flagged as recently hurt is treated as missing 35% of
// the time. R = 0.6 and 35% are assumptions, not fitted values.
const ODDS_REPLACEMENT_SHARE = 0.6, ODDS_INJURY_MISS = 0.35;
function oddsWeekLoss(year, weeks){
  const pool = oddsPlayerPool(year);          // no week: plain history means, no ESPN overrides
  const loss = {}, avg = {};
  pool.forEach(p=>{
    const hurt = recentlyInjuredFlag(year, p.name);
    weeks.forEach(w=>{
      let l = 0;
      if(isOnByeWeek(year, w, p.name)) l = p.mu*(1-ODDS_REPLACEMENT_SHARE);
      else if(hurt) l = ODDS_INJURY_MISS*p.mu*(1-ODDS_REPLACEMENT_SHARE);
      if(l){ (loss[p.owner] = loss[p.owner] || {})[w] = ((loss[p.owner]||{})[w]||0) + l; }
    });
  });
  Object.keys(loss).forEach(id=>{ avg[id] = weeks.length ? Object.values(loss[id]).reduce((a,b)=>a+b,0)/weeks.length : 0; });
  return {loss, avg};
}
function oddsSimFutures(year, sims){
  const owners = allOwnerIdsSorted().filter(id=>id!=="rm2");
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const remaining = (FULL_SCHEDULE[year]||[]).filter(fw=>!played.has(fw.w) && !fw.playoff);
  const sdL = leagueScoreStdDev(year);
  const mean = {}, sdO = {};
  const cal = oddsMeansMap(year);
  const nflF = oddsNflFactors(year);
  const wl = oddsWeekLoss(year, remaining.map(fw=>fw.w));
  owners.forEach(id=>{ mean[id] = cal[id] * (nflF[id]||1); sdO[id] = teamScoreStdDev(id, year); });
  const base = {};
  computeCurrentStandings(year).forEach(r=>{ base[r.owner] = {w:r.w, l:r.l, pf:r.pf}; });
  owners.forEach(id=>{ if(!base[id]) base[id] = {w:0,l:0,pf:0}; });
  const z = ()=>owners.reduce((o,id)=>{ o[id]=0; return o; }, {});
  const c = {title:z(), playoff:z(), seed1:z(), div:z(), last:z(), pts:z(), winsSum:z()};
  const winsDist = {}; owners.forEach(id=>{ winsDist[id] = {}; });
  for(let s=0; s<sims; s++){
    const rec = {};
    owners.forEach(id=>{ rec[id] = {w:base[id].w, l:base[id].l, pf:base[id].pf}; });
    remaining.forEach(fw=>{
      fw.g.forEach(([tA,tB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        if(!oA || !oB || !rec[oA] || !rec[oB]) return;
        const lA = (wl.loss[oA]||{})[fw.w]||0, lB = (wl.loss[oB]||{})[fw.w]||0;
        const lv = liveScores(year, fw.w, oA, oB);
        const a = lv ? lv[0] : Math.max(30, randNormal(mean[oA]-lA, sdO[oA]||sdL)), b = lv ? lv[1] : Math.max(30, randNormal(mean[oB]-lB, sdO[oB]||sdL));
        rec[oA].pf += a; rec[oB].pf += b;
        if(a>b){ rec[oA].w++; rec[oB].l++; } else { rec[oB].w++; rec[oA].l++; }
      });
    });
    const q = selectPlayoffQualifiers(rec, Math.min(CURRENT_SEASON_PLAYOFF_SPOTS, owners.length));
    q.forEach(id=>{ c.playoff[id]++; });
    if(q[0]) c.seed1[q[0]]++;
    divisionLeadersFromRecords(rec).forEach(x=>{ c.div[x.owner]++; });
    let lastId = owners[0], ptsId = owners[0];
    owners.forEach(id=>{
      c.winsSum[id] += rec[id].w;
      winsDist[id][rec[id].w] = (winsDist[id][rec[id].w]||0)+1;
      if(rec[id].w<rec[lastId].w || (rec[id].w===rec[lastId].w && rec[id].pf<rec[lastId].pf)) lastId = id;
      if(rec[id].pf>rec[ptsId].pf) ptsId = id;
    });
    c.last[lastId]++; c.pts[ptsId]++;
    const champ = simulateBracket(q, mean, sdO, sdL);
    if(champ) c.title[champ]++;
  }
  const out = {};
  owners.forEach(id=>{
    const proj = c.winsSum[id]/sims;
    const line = Math.round(proj-0.5)+0.5;
    let over = 0; Object.entries(winsDist[id]).forEach(([w,n])=>{ if(+w>line) over += n; });
    out[id] = {drag:wl.avg[id]||0, nfl:(nflF[id]||1)-1, title:c.title[id]/sims, playoff:c.playoff[id]/sims, seed1:c.seed1[id]/sims, div:c.div[id]/sims,
               last:c.last[id]/sims, pts:c.pts[id]/sims, proj, line, pOver:over/sims};
  });
  return out;
}

function oddsGetSims(year){
  const played = (MATCHUPS[year]||[]).map(w=>w.w);
  const lastPlayed = played.length ? Math.max(...played) : 0;
  const key = year + ":" + lastPlayed;
  if(_oddsCache[key]) return _oddsCache[key];
  const nxt = nextUnplayedWeek();
  const res = {key, lastPlayed, week:null, props:null, futures:null, prior:null};
  if(nxt.week && nxt.year===year){
    res.week = nxt.week;
    const lines = oddsWeekLines(year, nxt.week);
    res.props = lines.length ? oddsSimWeek(year, lines, nxt.week) : null;
    res.futures = oddsSimFutures(year, ODDS_FUTURE_SIMS);
  }
  _oddsCache[key] = res;
  return res;
}

// ---- rendering helpers
function oddsChip(p, label){
  return `<span class="odds-chip">${label?`<span class="odds-lbl">${label}</span>`:''}${oddsFmt(p)}</span>`;
}
function oddsTeamCell(id){ return `<b>${currentTeamName(id)}</b>`; }
function oddsListCard(title, rows, note){
  // rows: [{label, p, right?}]
  return `<div class="card odds-card"><div class="rr-h">${title}</div>
    <table class="table-compact odds-tbl"><tbody>
    ${rows.map(r=>`<tr><td>${r.label}</td><td class="num-cell">${r.right||''}</td><td class="num-cell odds-val">${oddsFmt(r.p)}</td></tr>`).join('')}
    </tbody></table>${note?`<p class="note" style="font-size:10.5px;margin:6px 0 0">${note}</p>`:''}</div>`;
}
function oddsOUCard(title, line, pOver, note, unit){
  return `<div class="card odds-card"><div class="rr-h">${title}</div>
    <div class="odds-ou"><div><span class="odds-lbl">Over</span> <b>${line.toFixed(1)}${unit||''}</b><div class="odds-val">${oddsFmt(pOver)}</div></div>
    <div><span class="odds-lbl">Under</span> <b>${line.toFixed(1)}${unit||''}</b><div class="odds-val">${oddsFmt(1-pOver)}</div></div></div>
    ${note?`<p class="note" style="font-size:10.5px;margin:6px 0 0">${note}</p>`:''}</div>`;
}
function oddsYNCard(title, p, note){
  return `<div class="card odds-card"><div class="rr-h">${title}</div>
    <div class="odds-ou"><div><span class="odds-lbl">Yes</span><div class="odds-val">${oddsFmt(p)}</div></div>
    <div><span class="odds-lbl">No</span><div class="odds-val">${oddsFmt(1-p)}</div></div></div>
    ${note?`<p class="note" style="font-size:10.5px;margin:6px 0 0">${note}</p>`:''}</div>`;
}

function oddsLinesHtml(year, week){
  const lines = oddsWeekLines(year, week);
  if(!lines.length) return `<p class="note">No lines yet.</p>`;
  const rec = {}; computeCurrentStandings(year).forEach(r=>{ rec[r.owner] = `${r.w}-${r.l}`; });
  const body = lines.map(L=>{
    const favId = L.favIsA ? L.oA : L.oB;
    const row = (id, ou, first)=>{
      const sp = id===favId ? oddsSpreadTxt(-L.spreadLine) : oddsSpreadTxt(L.spreadLine);
      const spP = id===favId ? L.pFavCover : 1-L.pFavCover;
      const pWin = id===L.oA ? L.pA : 1-L.pA;
      const proj = id===L.oA ? L.mA : L.mB;
      return `<tr class="${first?'odds-gstart':''}"><td><b>${currentTeamName(id)}</b></td><td class="num-cell">${rec[id]||''}</td><td class="num-cell">${proj.toFixed(1)}</td>
        <td class="num-cell"><b>${sp}</b></td><td class="num-cell"><b>${oddsFmt(pWin)}</b></td>
        <td class="num-cell">${ou==='o'?'O':'U'} <b>${L.totalLine.toFixed(1)}</b></td></tr>`;
    };
    return `<tbody class="odds-game">${row(L.oA,'o',true)}${row(L.oB,'u',false)}</tbody>`;
  }).join('');
  return `<div class="card odds-card" style="padding:4px 12px"><div class="table-wrap"><table class="table-compact odds-tbl odds-lines"><thead><tr>
    <th>Team</th><th class="num-cell">Rec</th><th class="num-cell">Proj</th><th class="num-cell">Spread</th><th class="num-cell">Money</th><th class="num-cell">Total</th></tr></thead>${body}</table></div></div>
    <p class="note" style="margin-top:8px">The favorite lays the points. Total is both teams' projected scores added together. ${oddsEspn(year, week) ? `Projected scores are ESPN's week ${week} projections.` : 'Projected scores come from the site model.'} Money odds are pulled toward even, since a single fantasy week is streaky.</p>`;
}

function oddsPropsHtml(sim){
  if(!sim.props) return `<p class="note">No upcoming week on the schedule.</p>`;
  const P = sim.props, S = P.S;
  const nameOfSlot = i => { const L = P.lines[i>>1]; return (i&1) ? L.oB : L.oA; };
  const teamRows = (counts)=>{ const f = oddsFluke(counts.map(n=>n/S)); return counts.map((n,i)=>({label:oddsTeamCell(nameOfSlot(i)), p:f[i]})).sort((a,b)=>b.p-a.p); };
  const gameName = g => { const L = P.lines[g]; return `${currentTeamName(L.oA)} <span class="note">vs</span> ${currentTeamName(L.oB)}`; };
  const gameRows = (counts)=>{ const f = oddsFluke(counts.map(n=>n/S), 0.6); return counts.map((n,g)=>({label:gameName(g), p:f[g]})).sort((a,b)=>b.p-a.p); };
  const cl = oddsMedianLine(P.closestM), bl = oddsMedianLine(P.blowM);
  const hl = oddsMedianLine(P.highS), ll = oddsMedianLine(P.lowS), tl = oddsMedianLine(P.tot);
  const ul = 1.5, u10 = 2.5;
  return `<div class="grid cols-3 odds-grid">
    ${oddsListCard('Highest-Scoring Team', teamRows(P.maxTeam), 'Team with the most points on the week.')}
    ${oddsListCard('Lowest-Scoring Team', teamRows(P.minTeam), 'Team with the fewest points on the week.')}
    <div style="display:grid;gap:12px;align-content:start">
      ${oddsOUCard('Week High Score', hl, oddsOver(P.highS, hl), 'Points scored by the week\'s top team.')}
      ${oddsOUCard('Week Low Score', ll, oddsOver(P.lowS, ll), 'Points scored by the week\'s bottom team.')}
    </div>
    ${oddsListCard('Closest Game', gameRows(P.closestG), 'Matchup with the smallest margin.')}
    ${oddsListCard('Biggest Blowout', gameRows(P.blowG), 'Matchup with the largest margin.')}
    <div style="display:grid;gap:12px;align-content:start">
      ${oddsOUCard('Closest Margin', cl, oddsOver(P.closestM, cl), 'Margin of the closest game.', ' pts')}
      ${oddsOUCard('Biggest Blowout Margin', bl, oddsOver(P.blowM, bl), 'Margin of the largest blowout.', ' pts')}
    </div>
    ${oddsOUCard('League Total Points', tl, oddsOver(P.tot, tl), 'All 12 scores added together.')}
    ${oddsOUCard('Upsets', ul, oddsOver(P.upsets, ul), 'Games won by the underdog (out of ' + P.lines.length + ').')}
    ${oddsOUCard('Games Decided by Under 10', u10, oddsOver(P.under10, u10), 'Out of ' + P.lines.length + ' games.')}
    ${oddsYNCard('A Team Scores ' + P.hiCut + '+', P.anyHi, 'At least one score at or above ' + P.hiCut + '.')}
    ${oddsYNCard('A Team Scores ' + P.loCut + ' or Less', P.anyLo, 'At least one score at or below ' + P.loCut + '.')}
  </div>`;
}

function oddsPlayerPropsHtml(sim){
  if(!sim.props || !sim.props.pool.length) return `<p class="note">No box scores to project players from yet.</p>`;
  const P = sim.props, S = P.S;
  const fp = oddsFluke(P.pool.map((p,i)=>P.pCount[i]/S), 0.8);
  const rows = P.pool.map((p,i)=>({label:`<b>${p.name}</b> <span class="note">${p.pos}</span>`, right:`<span class="note" style="font-size:11px">${currentTeamName(p.owner)}</span>`, p:fp[i], mu:p.mu}))
    .sort((a,b)=>b.p-a.p).slice(0,10);
  const posEntries = Object.entries(P.posCount).filter(([pos,n])=>n/S>=0.01);
  const fpos = oddsFluke(posEntries.map(([pos,n])=>n/S), 0.7);
  const posRows = posEntries.map(([pos,n],i)=>({label:`<b>${pos}</b>`, p:fpos[i]})).sort((a,b)=>b.p-a.p);
  const tl = oddsMedianLine(P.topPts);
  return `<div class="grid cols-3 odds-grid">
    ${oddsListCard('Highest-Scoring Player', rows, 'Top 10 of ' + P.pool.length + ' starters. One player scores the most across all 12 lineups. Prices are pulled toward even; fantasy scoring is streaky.')}
    ${oddsListCard('Position of the Top Scorer', posRows, 'Which position produces the week\'s best individual score.')}
    ${oddsOUCard('Top Individual Score', tl, oddsOver(P.topPts, tl), 'Points scored by the week\'s highest-scoring starter.')}
  </div>
  <p class="note" style="margin-top:8px">Players are last week's starting lineups; each one's average is pulled toward his position's league average, and spread comes from position scoring variance. Where ESPN's data is on file for the week, its projected leaders are used as-is and the rest of each lineup is sized to ESPN's team total. It does not know about byes, injuries or lineup changes.</p>`;
}


function oddsFuturesHtml(sim){
  if(!sim.futures) return `<p class="note">No remaining regular-season games to simulate.</p>`;
  const F = sim.futures;
  const n = Object.keys(F).length, nDiv = Object.keys(CURRENT_DIVISIONS).length;
  // fantasy futures pulled toward an even split; the real NFL board is tighter than the raw simulation too
  const CFG = {title:[1/n,0.4], seed1:[1/n,0.4], div:[nDiv/n,0.3], pts:[1/n,0.4], last:[1/n,0.4], playoff:[CURRENT_SEASON_PLAYOFF_SPOTS/n,0.3]};
  // The pull toward even eases as the season fills in: backtest on 2024-25 playoff fields found ~50%
  // best after 5 games and ~30% after 8, so it scales with games played (floor 15%).
  const gp = Math.max(...computeCurrentStandings(+sim.key.split(':')[0]).map(r=>r.games), 0);
  const lamF = Math.max(0.15, Math.min(0.5, 0.5 - 0.0667*(gp-5)))/0.3;
  const adj = (p,k)=> oddsPull(p, CFG[k][0], Math.min(0.6, CFG[k][1]*lamF));
  const ids = Object.keys(F).sort((a,b)=>adj(F[b].title,'title')-adj(F[a].title,'title') || F[b].playoff-F[a].playoff);
  const rec = {}; computeCurrentStandings(+sim.key.split(':')[0]).forEach(r=>{ rec[r.owner] = `${r.w}-${r.l}`; });
  const cell = (id,k)=>`<td class="num-cell">${oddsFmt(adj(F[id][k],k))}</td>`;
  return `<div class="table-wrap"><table class="table-compact odds-tbl odds-fut"><thead><tr>
    <th>Team</th><th class="num-cell">Record</th><th class="num-cell">Win Title</th><th class="num-cell">Make Playoffs</th><th class="num-cell">#1 Seed</th><th class="num-cell">Win Division</th><th class="num-cell">Most Points</th><th class="num-cell">Last Place</th><th class="num-cell">Wins O/U</th><th class="num-cell" title="Scoring nudge from the NFL teams in this roster's lineup">NFL Adj</th><th class="num-cell" title="Average points per game lost to NFL byes and injured starters over the rest of the season">Bye/Inj</th></tr></thead><tbody>
    ${ids.map(id=>`<tr><td><b>${currentTeamName(id)}</b></td><td class="num-cell">${rec[id]||''}</td>
      ${cell(id,'title')}${cell(id,'playoff')}${cell(id,'seed1')}${cell(id,'div')}${cell(id,'pts')}${cell(id,'last')}
      <td class="num-cell"><b>${F[id].line.toFixed(1)}</b> O ${oddsFmt(F[id].pOver)}</td>
      <td class="num-cell">${F[id].nfl?((F[id].nfl>0?'+':'')+(F[id].nfl*100).toFixed(1)+'%'):'&mdash;'}</td>
      <td class="num-cell">${F[id].drag>0.05?'-'+F[id].drag.toFixed(1):'&mdash;'}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note" style="margin-top:8px">${ODDS_FUTURE_SIMS.toLocaleString()} simulated seasons with the Championship Odds rules (7-team field, division winners seeded first, one bye for the top seed). Each team's scoring is nudged by the NFL market: its starters' NFL teams, weighted by projected NFL wins from the FTN/DVOA model (1% per win above or below an average team, capped at 2%). Byes and starters who have recently missed games cost their team points in the weeks they matter (Bye/Inj column). Prices are then pulled toward an even split, because fantasy outcomes are streakier than a pure simulation says; a backtest on the 2024 and 2025 playoff fields put that pull near 50% after five games and 30% after eight, so it eases as the season goes on. Playoff games give the higher seed +5 points, per the bylaws.</p>
    ${oddsNflDetailsHtml()}`;
}
function oddsNflDetailsHtml(){
  if(typeof NFL_ODDS==="undefined") return '';
  const pr = x=> x==null ? '&mdash;' : (x>0?'+':'')+x;
  const pct = x=> '~' + oddsFmt(x/100);
  const rows = NFL_ODDS.rows.slice().sort((a,b)=>a[2]-b[2]);
  return `<details style="margin-top:12px"><summary class="note" style="cursor:pointer;font-weight:700">NFL odds used for the tilt (as of ${NFL_ODDS.asOf})</summary>
    <div class="table-wrap" style="margin-top:8px"><table class="table-compact odds-tbl"><thead><tr><th>Team</th><th class="num-cell">Super Bowl</th><th class="num-cell">Make Playoffs</th><th class="num-cell">Win Division</th><th class="num-cell">Proj Wins</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r[1]}</td><td class="num-cell">${pr(r[2])}</td><td class="num-cell">${r[3]!=null?pr(r[3]):pct(r[5])}</td><td class="num-cell">${r[4]!=null?pr(r[4]):pct(r[6])}</td><td class="num-cell">${r[8].toFixed(1)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note" style="margin-top:6px">Super Bowl: DraftKings, Oct 13 (FOX Sports). Make playoffs: DraftKings, Oct 7 (SI). Win division: consensus of major books, Oct 13 (SportsBettingDime). A "~" price is converted from the FTN/DVOA model probability because no book price was listed. Projected wins: FTN/DVOA model, Oct 13.</p></details>`;
}

// ---- tracker: lines as they stood before each week vs. what happened
function oddsTrackerHtml(year){
  const from = ODDS_TRACK_FROM[year];
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && from!=null && w.w>=from).map(w=>w.w).sort((a,b)=>a-b);
  if(!weeks.length){
    return `<p class="note">Tracking starts with week ${from||'?'}. Once those scores post, this section grades every line against the result: favorites straight up and against the spread, overs and unders, the biggest upset, and how far the projections were off.</p>`;
  }
  const rows = [], perTeam = {};
  const t = id => (perTeam[id] = perTeam[id] || {suW:0,suL:0,atsW:0,atsL:0,o:0,u:0});
  let favSU=0, favTot=0, favATS=0, ovr=0, undr=0, errM=0, errT=0, n=0, upset=null;
  weeks.forEach(w=>{
    const lines = oddsLinesBefore(year, w);
    const wk = MATCHUPS[year].find(x=>x.w===w);
    wk.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      const L = lines.find(l=>(l.oA===oA&&l.oB===oB)||(l.oA===oB&&l.oB===oA));
      if(!L) return;
      const sFav = L.favIsA===(L.oA===oA) ? sA : sB;       // result lined up so "A" is the line's A
      const aScore = L.oA===oA ? sA : sB, bScore = L.oA===oA ? sB : sA;
      const margin = aScore - bScore, favMargin = L.favIsA ? margin : -margin;
      const favId = L.favIsA ? L.oA : L.oB, dogId = L.favIsA ? L.oB : L.oA;
      const suFav = favMargin>0, cover = favMargin > L.spreadLine, total = aScore+bScore, over = total > L.totalLine;
      n++; favTot++; if(suFav) favSU++; if(cover) favATS++; if(over) ovr++; else undr++;
      errM += Math.abs(margin - L.diff); errT += Math.abs(total - L.total);
      t(favId)[suFav?'suW':'suL']++; t(dogId)[suFav?'suL':'suW']++;
      t(favId)[cover?'atsW':'atsL']++; t(dogId)[cover?'atsL':'atsW']++;
      t(L.oA)[over?'o':'u']++; t(L.oB)[over?'o':'u']++;
      if(!suFav){ const pDog = L.favIsA ? 1-L.pA : L.pA; if(!upset || pDog<upset.p) upset = {p:pDog, dog:dogId, fav:favId, w}; }
      rows.push({w, favId, dogId, spread:L.spreadLine, favMargin, total, totalLine:L.totalLine, suFav, cover, over});
    });
  });
  const pct = (a,b)=> b ? Math.round(a/b*100)+'%' : '&mdash;';
  const tiles = `<div class="grid cols-4" style="margin-bottom:12px">
    <div class="card" style="padding:9px 12px"><div class="rr-h">Favorites Straight Up</div><div class="odds-big">${favSU}&ndash;${favTot-favSU}</div><div class="note">${pct(favSU,favTot)}</div></div>
    <div class="card" style="padding:9px 12px"><div class="rr-h">Favorites vs. Spread</div><div class="odds-big">${favATS}&ndash;${favTot-favATS}</div><div class="note">${pct(favATS,favTot)}</div></div>
    <div class="card" style="padding:9px 12px"><div class="rr-h">Overs / Unders</div><div class="odds-big">${ovr}&ndash;${undr}</div><div class="note">${pct(ovr,ovr+undr)} overs</div></div>
    <div class="card" style="padding:9px 12px"><div class="rr-h">Avg Miss</div><div class="odds-big">${(errM/n).toFixed(1)}</div><div class="note">pts on margin &middot; ${(errT/n).toFixed(1)} on total</div></div>
  </div>`;
  const ids = Object.keys(perTeam).sort((a,b)=>(perTeam[b].atsW-perTeam[b].atsL)-(perTeam[a].atsW-perTeam[a].atsL));
  const teamTbl = `<div class="card" style="padding:10px 14px"><div class="rr-h">By Team</div><div class="table-wrap"><table class="table-compact odds-tbl"><thead><tr><th>Team</th><th class="num-cell">Straight Up</th><th class="num-cell">ATS</th><th class="num-cell">O/U</th></tr></thead><tbody>
    ${ids.map(id=>{ const x = perTeam[id]; return `<tr><td>${oddsTeamCell(id)}</td><td class="num-cell">${x.suW}&ndash;${x.suL}</td><td class="num-cell">${x.atsW}&ndash;${x.atsL}</td><td class="num-cell">${x.o}&ndash;${x.u}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  const gameTbl = `<div class="card" style="padding:10px 14px"><div class="rr-h">Every Graded Game</div><div class="table-wrap"><table class="table-compact odds-tbl"><thead><tr><th>Wk</th><th>Favorite</th><th class="num-cell">Line</th><th class="num-cell">Result</th><th class="num-cell">Total</th></tr></thead><tbody>
    ${rows.slice().sort((a,b)=>b.w-a.w).map(r=>`<tr><td>${r.w}</td><td>${oddsTeamCell(r.favId)} <span class="note">over ${currentTeamName(r.dogId)}</span></td>
      <td class="num-cell">-${r.spread.toFixed(1)}</td>
      <td class="num-cell" style="font-weight:700">${r.favMargin>0?'W':'L'} by ${Math.abs(r.favMargin).toFixed(1)} &middot; ${r.cover?'covered':'missed'}</td>
      <td class="num-cell">${r.total.toFixed(1)} <span class="note">(${r.totalLine.toFixed(1)}) ${r.over?'O':'U'}</span></td></tr>`).join('')}
    </tbody></table></div></div>`;
  const up = upset ? `<p class="note" style="margin:0 0 10px">Biggest upset so far: ${oddsTeamCell(upset.dog)} beat ${currentTeamName(upset.fav)} in week ${upset.w}, a ${Math.round(upset.p*100)}% shot.</p>` : '';
  return tiles + up + `<div class="grid cols-2" style="align-items:start">${teamTbl}${gameTbl}</div>
    <p class="note" style="margin-top:8px">Graded against the lines as they stood before each week. A line is frozen if a snapshot is saved in data.js; otherwise it is rebuilt from the scores that existed before that week, with rosters as they are today.</p>`;
}

// Commissioner tool: the snippet that freezes this week's lines in data.js.
function oddsLockSnippet(year, week){
  const lines = oddsWeekLines(year, week);
  const r = x => +x.toFixed(3);
  const body = lines.map(L=>`{a:"${L.oA}",b:"${L.oB}",mA:${r(L.mA)},mB:${r(L.mB)},sdA:${r(L.sdA)},sdB:${r(L.sdB)}}`).join(",\n    ");
  return `ODDS_LOCKED[${year}] = ODDS_LOCKED[${year}] || {};\nODDS_LOCKED[${year}][${week}] = [\n    ${body}\n];`;
}

function oddsBodyHtml(){
  const nxt = nextUnplayedWeek(), year = nxt.year;
  const sim = _oddsCache[year + ":" + (nxt.lastPlayed||0)];
  const loading = `<p class="note">Running simulations&hellip;</p>`;
  const wkLbl = nxt.week ? `Week ${nxt.week}` : 'No upcoming week';
  const snippet = nxt.week ? oddsLockSnippet(year, nxt.week) : '';
  return `
    ${renderJumpNav([
      {id:'jump-odds-lines', label:'Lines'},
      {id:'jump-odds-futures', label:'Futures'},
      {id:'jump-odds-props', label:'Props'},
      {id:'jump-odds-players', label:'Player Props'},
      {id:'jump-odds-tracker', label:'Tracker'}
    ])}
    <div id="jump-odds-lines" class="section-title">${iconSvg('standings')}Lines <span class="sub">${wkLbl}</span></div>
    ${nxt.week ? oddsLinesHtml(year, nxt.week) : '<p class="note">The schedule has no unplayed week left.</p>'}

    <div id="jump-odds-futures" class="section-title" style="margin-top:30px">${iconSvg('timeline')}Futures <span class="sub">season-long</span></div>
    <div id="oddsFutures">${sim ? oddsFuturesHtml(sim) : loading}</div>

    <div id="jump-odds-props" class="section-title" style="margin-top:30px">${iconSvg('power')}Props <span class="sub">${wkLbl}</span></div>
    <div id="oddsProps">${sim ? oddsPropsHtml(sim) : loading}</div>

    <div id="jump-odds-players" class="section-title" style="margin-top:30px">${iconSvg('roster')}Player Props <span class="sub">${wkLbl}</span></div>
    <div id="oddsPlayers">${sim ? oddsPlayerPropsHtml(sim) : loading}</div>

    <div id="jump-odds-tracker" class="section-title" style="margin-top:30px">${iconSvg('percentile')}Line Tracker <span class="sub">week ${ODDS_TRACK_FROM[year]||'?'} onward</span></div>
    ${oddsTrackerHtml(year)}

    ${nxt.week ? `<details style="margin-top:22px"><summary class="note" style="cursor:pointer;font-weight:700">Commissioner: freeze ${wkLbl} lines</summary>
      <p class="note" style="margin:8px 0">Paste this at the bottom of data.js before the week's games start. The tracker then grades that week against these exact lines instead of rebuilding them.</p>
      <textarea readonly rows="${snippet.split('\n').length+1}" style="width:100%;font:11.5px/1.4 monospace" onclick="this.select()">${snippet}</textarea></details>` : ''}`;
}

function pageOdds(){
  return `
    <div class="odds-disclaimer" role="note"><span class="odds-disclaimer-tag">NOT REAL BETTING</span><div><b>These lines are for fun only.</b> No bets are taken, no money is wagered, and nothing on this page can be bought or sold. Spreads, moneylines and totals are generated from ESPN's projections for our league games.</div></div>
    <div id="oddsBody">${oddsBodyHtml()}</div>
    <p class="note" style="margin-top:14px;text-align:center"><b>Reminder:</b> these are not real bets. No money is involved.</p>`;
}

// Fill the simulation-backed sections after first paint.
function fillOddsSims(){
  const nxt = nextUnplayedWeek();
  if(!nxt.week) return;
  setTimeout(()=>{
    if(currentPage!=="Odds") return;
    const sim = oddsGetSims(nxt.year);
    const set = (id, html)=>{ const el = document.getElementById(id); if(el) el.innerHTML = html; };
    set("oddsProps", oddsPropsHtml(sim));
    set("oddsPlayers", oddsPlayerPropsHtml(sim));
    set("oddsFutures", oddsFuturesHtml(sim));
    wrapBareTables(document.getElementById("app"));
  }, 30);
}

/* ============ PAGE: DASHBOARD ============ */

// Standard normal CDF via the Abramowitz-Stegun erf approximation -- turns
// two teams' projected mean/SD (the same model behind Championship Odds)
// into a single win probability for one upcoming game, without running a
// fresh Monte Carlo just for a two-team matchup.
function normalCDF(z){
  const sign = z < 0 ? -1 : 1;
  z = Math.abs(z) / Math.sqrt(2);
  const t = 1/(1+0.3275911*z);
  const y = 1 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*Math.exp(-z*z);
  return 0.5*(1+sign*y);
}

// Win probability for one upcoming matchup, from the same projected
// mean/SD each team gets in Championship Odds (teamBaseMean/teamScoreStdDev
// -- this season's own scoring blended with roster strength, and each
// team's own volatility). The difference of two independent normals is
// itself normal, so this is the closed-form version of simulating that one
// game thousands of times.
function matchupWinProb(oA, oB, year){
  const meanA = teamBaseMean(oA, year), meanB = teamBaseMean(oB, year);
  const sdA = teamScoreStdDev(oA, year), sdB = teamScoreStdDev(oB, year);
  const combinedSd = Math.sqrt(sdA*sdA + sdB*sdB) || 1;
  const pA = normalCDF((meanA-meanB)/combinedSd);
  return {pA, pB: 1-pA, meanA, meanB};
}

// The next week on the schedule nobody's played yet -- same "last played
// week + 1, looked up in FULL_SCHEDULE" rule the weekly newsletter uses, so
// the dashboard and the email always agree on which week is "upcoming."
function nextUnplayedWeek(){
  const year = Math.max(...Object.keys(FULL_SCHEDULE).map(Number));
  const playedWeeks = (MATCHUPS[year]||[]).map(w=>w.w);
  const lastPlayed = playedWeeks.length ? Math.max(...playedWeeks) : 0;
  const full = FULL_SCHEDULE[year] || [];
  const wk = full.find(w=>w.w===lastPlayed+1);
  return wk ? {year, week:wk.w, games:wk.g, lastPlayed} : {year, week:null, games:[], lastPlayed};
}

// Picks the single most compelling storyline among one week's real
// matchups -- prefers a lopsided head-to-head series (3+ meetings, one side
// clearly ahead) between two teams actually playing each other that week;
// falls back to the biggest current luck swing among teams playing that
// week if no matchup has a notable series skew yet.
function pickFeaturedGame(year, weekGames){
  let best = null;
  weekGames.forEach(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(!oA || !oB) return;
    const r = h2hRecord(oA,oB);
    const total = r.aWins+r.bWins;
    if(total<3) return;
    const skew = Math.abs(r.aWins-r.bWins)/total;
    if(skew<0.5) return;
    const leader = r.aWins>=r.bWins ? oA : oB;
    const trailer = r.aWins>=r.bWins ? oB : oA;
    const leaderWins = Math.max(r.aWins, r.bWins), trailerWins = Math.min(r.aWins, r.bWins);
    const score = skew*10 + total;
    if(!best || score>best.score){
      best = {type:"h2h", leader, trailer, leaderWins, trailerWins, total, score};
    }
  });
  if(best) return best;
  const playingOwners = new Set();
  weekGames.forEach(([tA,tB])=>{
    const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
    if(oA) playingOwners.add(oA); if(oB) playingOwners.add(oB);
  });
  let swingPick = null;
  playingOwners.forEach(id=>{
    const lr = luckRating(id, year);
    if(lr && lr.luck!=null && (!swingPick || Math.abs(lr.luck)>Math.abs(swingPick.luck))){
      swingPick = {id, luck:lr.luck, xW:lr.xW, xL:lr.xL, actualW:lr.actualW};
    }
  });
  if(swingPick && Math.abs(swingPick.luck)>=1) return {type:"luck", ...swingPick};
  return null;
}

function renderFeaturedGameHtml(featured, year){
  if(!featured) return `<p class="note">Nothing standout in this week's slate yet.</p>`;
  if(featured.type==="h2h"){
    const leaderName = currentTeamName(featured.leader), trailerName = currentTeamName(featured.trailer);
    return `
      <div style="display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin:6px 0 4px">
        <span style="font-family:var(--font-display);font-weight:900;font-size:44px;line-height:1;color:var(--red)">${featured.leaderWins}&ndash;${featured.trailerWins}</span>
        <span style="font-size:14px;max-width:38ch">${leaderName} is ${featured.leaderWins}&ndash;${featured.trailerWins} all&#8209;time against ${trailerName}, and they play this week.</span>
      </div>`;
  }
  const name = currentTeamName(featured.id);
  const dir = featured.luck>0 ? "overperforming" : "underperforming";
  return `
    <div style="display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin:6px 0 4px">
      <span style="font-family:var(--font-display);font-weight:900;font-size:44px;line-height:1;color:var(--red)">${featured.luck>0?'+':''}${featured.luck.toFixed(1)}</span>
      <span style="font-size:14px;max-width:38ch">${name} is ${dir} its expected record the most this season (expected ${featured.xW.toFixed(1)}&ndash;${featured.xL.toFixed(1)}, actually ${featured.actualW}&ndash;${(featured.xW+featured.xL-featured.actualW).toFixed(0)}), and they play this week.</span>
    </div>`;
}

function renderDashboardMatchupCard(tA, tB, year){
  const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
  if(!oA || !oB) return `<div class="card"><div style="font-weight:700">${tA} vs. ${tB}</div></div>`;
  const {pA, pB} = matchupWinProb(oA, oB, year);
  const pctA = Math.round(pA*100), pctB = 100-pctA;
  return `
    <div class="card" style="padding:9px 12px">
      <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:5px">
        <span style="color:${ownerColor(oA)}">${currentTeamName(oA)} <span style="font-weight:400;color:var(--muted)">${pctA}%</span></span>
        <span style="color:${ownerColor(oB)}"><span style="font-weight:400;color:var(--muted)">${pctB}%</span> ${currentTeamName(oB)}</span>
      </div>
      <div class="winprob-bar">
        <div class="winprob-fill" style="width:${pctA}%;background:${ownerColor(oA)}"></div>
      </div>
    </div>`;
}

function renderDashboardStandingsTable(year){
  const standings = computeCurrentStandings(year).filter(r=>r.games>0);
  const spots = CURRENT_SEASON_PLAYOFF_SPOTS;
  const pic = playoffPictureFor(standings);
  const byOwner = {}; standings.forEach(r=>{ byOwner[r.owner]=r; });
  const ordered = pic.order.map(id=>byOwner[id]);
  const gbs = gbSplit(standings, spots);
  return `
    <div class="table-wrap">
      <table class="table-compact">
        <thead><tr><th>#</th><th class="team-col">Team</th><th class="num-cell">W-L</th>${gbHeadHtml(gbs)}<th class="num-cell">PF</th><th class="num-cell">PA</th></tr></thead>
        <tbody>
          ${ordered.map((r,i)=>`
            ${i===spots ? `<tr><td colspan="7" style="padding:2px 0"><div style="border-top:2px dashed var(--gold-deep)" title="Playoff line"></div></td></tr>` : ''}
            <tr>
              <td class="num-cell">${i+1}</td>
              <td class="team-name">${currentTeamName(r.owner)}${divLeaderMarkHtml(pic.leaders[r.owner])}</td>
              <td class="num-cell">${r.w}-${r.l}</td>
              ${gbCellsHtml(gbs, r.owner)}
              <td class="num-cell">${r.pf.toFixed(1)}</td>
              <td class="num-cell">${r.pa.toFixed(1)}</td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <p class="note" style="margin-top:8px">Top ${spots} make the playoffs, and the two division leaders (${DIV_LEADER_MARK}) are always in, seeded first.</p>
  `;
}
const DIV_LEADER_MARK = '<span class="div-leader-mark">&#9733;</span>';
function divLeaderMarkHtml(divName){
  return divName ? `<span class="div-leader-mark" title="${divName} division leader &mdash; automatic playoff bid, seeded ahead of the wild cards">&#9733;</span>` : '';
}

// Each owner's live win/loss streak this season, counting back from the
// most recently played week -- "active" as opposed to seasonRuns()'s
// best-ever-within-a-season streak, so this can be measured against that
// all-time record while it's still unfolding.
function currentActiveStreaks(year){
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff).sort((a,b)=>a.w-b.w);
  const results = {};
  weeks.forEach(week=>{
    week.g.forEach(([tA,sA,tB,sB])=>{
      const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
      if(oA) (results[oA]=results[oA]||[]).push(sA>sB);
      if(oB) (results[oB]=results[oB]||[]).push(sB>sA);
    });
  });
  const out = {};
  owners.forEach(id=>{
    const r = results[id];
    if(!r || !r.length) return;
    const win = r[r.length-1];
    let len = 1;
    for(let i=r.length-2;i>=0;i--){ if(r[i]===win) len++; else break; }
    out[id] = {win, len};
  });
  return out;
}

// Two "within reach" facts, both derived from data the site already
// computes elsewhere rather than anything new: (1) whichever team's career
// PF total sits closest to its next round-1000 milestone, summed from
// seasonTotalsFromGames across every year on record; (2) whichever team's
// current active streak (above) sits closest to tying the all-time
// win/loss streak record from computeAwards().
/* ---- Milestone watch ---- */
function computeMilestones(year){
  const items = [];
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const allYears = Object.keys(MATCHUPS).map(Number);
  const nm = currentTeamName;
  const played = new Set((MATCHUPS[year]||[]).filter(w=>!w.playoff).map(w=>w.w));
  const left = (FULL_SCHEDULE[year]||[]).filter(f=>!f.playoff && !played.has(f.w)).length;
  const tot = {};
  owners.forEach(id=>{ let w=0,l=0,pf=0; allYears.forEach(y=>{ const t = seasonTotalsFromGames(id,y); if(t){ w+=t.w; l+=t.l; pf+=t.pf; } }); tot[id] = {w,l,pf,g:w+l}; });
  owners.forEach(id=>{
    const t = tot[id]; if(!t.g) return;
    const ppg = t.pf/t.g;
    const next = Math.ceil((t.pf+0.01)/1000)*1000, gap = next-t.pf;
    if(gap<=ppg*3) items.push({eta:gap/ppg, text:`<b>${nm(id)}</b> is <b>${gap.toFixed(1)} points</b> from ${next.toLocaleString()} career PF${left&&gap<=ppg*left?' &mdash; within reach this season':''}.`});
    const nw = Math.ceil((t.w+0.01)/10)*10, wg = nw-t.w;
    if(t.w>=10 && wg<=2) items.push({eta:wg, text:`<b>${nm(id)}</b> is <b>${wg===1?'one win':'two wins'}</b> from ${nw} career regular-season wins.`});
  });
  // season records
  const cur = computeCurrentStandings(year).filter(r=>r.owner!=='rm2');
  let maxW = 0, maxPF = 0, mWho = '', pWho = '';
  Object.keys(SEASONS).forEach(y=>SEASONS[y].forEach(t=>{ if(t.owner==='rm2') return; if(t.w>maxW){ maxW = t.w; mWho = `${t.team}, ${y}`; } if(t.pf!=null && t.pf>maxPF){ maxPF = t.pf; pWho = `${t.team}, ${y}`; } }));
  cur.forEach(r=>{
    const g = maxW-r.w;
    if(maxW && g>=0 && g<=Math.min(2,left)) items.push({eta:g, text: g===0 ? `<b>${nm(r.owner)}</b> has matched the single-season wins record of ${maxW} (${mWho}).` : `<b>${nm(r.owner)}</b> is ${g===1?'one win':'two wins'} from the single-season wins record of ${maxW} (${mWho}).`});
    const gapPF = maxPF-r.pf;
    if(left && r.games && gapPF>0){ const ppg = r.pf/r.games; if(gapPF<=ppg*left*1.2) items.push({eta:gapPF/ppg, text:`<b>${nm(r.owner)}</b> is ${gapPF.toFixed(1)} points behind the single-season scoring record of ${maxPF.toLocaleString(undefined,{maximumFractionDigits:1})} (${pWho}) and needs ${(gapPF/left).toFixed(1)} a week to catch it.`}); }
  });
  // streaks
  try{
    const awards = computeAwards(), streaks = currentActiveStreaks(year);
    Object.keys(streaks).forEach(id=>{
      const s = streaks[id], rec = s.win ? awards.winStreak : awards.lossStreak;
      if(!rec || s.len<2) return;
      const gap = rec.len-s.len;
      if(gap<0 || gap>2) return;
      const kind = s.win ? 'winning' : 'losing';
      items.push({eta:gap, text: gap===0 ? `<b>${nm(id)}</b> has tied the league's longest ${kind} streak (${rec.len}).` : `<b>${nm(id)}</b> is on a ${s.len}-game ${kind} streak, ${gap===1?'one game':'two games'} short of the league record of ${rec.len}.`});
    });
  }catch(e){}
  return items.sort((a,b)=>a.eta-b.eta);
}
function milestoneWatchHtml(year, max){
  const it = computeMilestones(year).slice(0,max||10);
  const body = it.length ? `<div style="display:flex;flex-direction:column;gap:9px">${it.map(x=>`<div style="display:flex;gap:9px;align-items:baseline"><span style="color:var(--gold-deep);font-size:14px;line-height:1">&bull;</span><span style="font-size:13px;line-height:1.45">${x.text}</span></div>`).join('')}</div>` : `<p class="note" style="margin:0">Nothing is close to a career mark or league record right now. Items appear as games post.</p>`;
  return `<div id="jump-cs-milestones" class="section-title" style="margin-top:24px;">${iconSvg('target')}Milestone Watch <span class="sub">closest marks first, refreshed as games post</span></div><div class="card" style="padding:12px 16px">${body}</div>`;
}

function computeRecordsWithinReach(year){
  try{ const m = computeMilestones(year).slice(0,4).map(x=>({label:x.text})); if(m.length) return m; }catch(e){}
  const items = [];
  const owners = allOwnerIdsSorted().filter(id=>id!=='rm2');
  const allYears = Object.keys(MATCHUPS).map(Number);

  const careerPF = owners.map(id=>{
    let total = 0, any = false;
    allYears.forEach(y=>{
      const t = seasonTotalsFromGames(id, y);
      if(t){ total += t.pf; any = true; }
    });
    return any ? {id, total} : null;
  }).filter(Boolean);
  if(careerPF.length){
    const withGap = careerPF.map(c=>{
      const nextMilestone = Math.ceil((c.total+1)/1000)*1000;
      return {...c, nextMilestone, gap: nextMilestone - c.total};
    });
    const closest = withGap.sort((a,b)=>a.gap-b.gap)[0];
    items.push({
      value: closest.gap.toFixed(1),
      label: `<b>${currentTeamName(closest.id)}</b> is <b>${closest.gap.toFixed(1)} points</b> from ${closest.nextMilestone.toLocaleString()} career PF`
    });
  }

  const awards = computeAwards();
  const streaks = currentActiveStreaks(year);
  let bestChase = null;
  Object.keys(streaks).forEach(id=>{
    const s = streaks[id];
    const record = s.win ? awards.winStreak : awards.lossStreak;
    if(!record) return;
    const gap = record.len - s.len;
    if(gap<0 || gap>2 || s.len<2) return; // only surface a streak chase when it's genuinely close -- within 2 games of the record
    if(!bestChase || gap<bestChase.gap) bestChase = {id, win:s.win, len:s.len, gap, record};
  });
  if(bestChase){
    const kind = bestChase.win ? "win" : "losing";
    const holder = currentTeamName(ownerForTeam(bestChase.record.year, bestChase.record.team));
    items.push({
      value: bestChase.gap===0 ? "Tied" : `${bestChase.gap} more`,
      label: bestChase.gap===0
        ? `<b>${currentTeamName(bestChase.id)}</b> has tied the all&#8209;time ${kind} streak record (<b>${bestChase.record.len}</b>, ${holder} ${bestChase.record.year})`
        : `<b>${currentTeamName(bestChase.id)}</b> is on a <b>${bestChase.len}&#8209;game ${kind} streak</b> &mdash; ${bestChase.gap} more ${bestChase.win ? (bestChase.gap===1?"win":"wins") : (bestChase.gap===1?"loss":"losses")} to tie the all&#8209;time ${kind} streak record of <b>${bestChase.record.len}</b> (${holder}, ${bestChase.record.year})`
    });
  }
  return items;
}

function renderRecordsWithinReachHtml(items){
  if(!items.length) return `<p class="note">Nothing within reach right now. This list fills in when a team gets close to a career milestone or a league streak record.</p>`;
  return `<div style="display:flex;flex-direction:column;gap:9px">
    ${items.map(it=>`
      <div style="display:flex;gap:9px;align-items:baseline">
        <span style="flex-shrink:0;line-height:1;color:var(--gold-deep);font-size:14px">&bull;</span>
        <span style="font-size:12.5px;line-height:1.4">${it.label}</span>
      </div>`).join("")}
    ${items.length<3?`<p class="note" style="margin:2px 0 0;font-size:10.5px">Only records and milestones within reach appear here. A team shows up once it is within about 300 career points of a milestone or a few games from a streak record.</p>`:''}
  </div>`;
}

// League-wide KPIs, each reported two ways side by side: this season so
// far, and all-time (pooled across every year in MATCHUPS, or averaged
// per-season where a per-season figure is the natural unit -- competitive
// balance). Regular season only throughout, matching leagueScoreStdDev's
// own convention, so a playoff blowout week doesn't skew the volatility
// or blowout-rate figures.
function computeLeagueKPIs(){
  const years = Object.keys(MATCHUPS).map(Number);
  const year = Math.max(...years);
  const allRegGames = allGames().filter(g=>!g.playoff);
  const seasonGames = allRegGames.filter(g=>g.year===year);

  const avgPPG = games=>{
    const scores = games.flatMap(g=>[g.sA,g.sB]);
    return scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : null;
  };
  const stdDev = games=>{
    const scores = games.flatMap(g=>[g.sA,g.sB]);
    if(scores.length<2) return null;
    const mean = scores.reduce((a,b)=>a+b,0)/scores.length;
    const variance = scores.reduce((a,b)=>a+(b-mean)*(b-mean),0)/scores.length;
    return Math.sqrt(variance);
  };
  const blowoutRate = games=>{
    if(!games.length) return null;
    return games.filter(g=>Math.abs(g.sA-g.sB)>=30).length/games.length;
  };

  const avgMargin = games=> games.length ? games.reduce((a,g)=>a+Math.abs(g.sA-g.sB),0)/games.length : null;
  const closeRate = games=> games.length ? games.filter(g=>Math.abs(g.sA-g.sB)<5).length/games.length : null;
  const maxScore = games=> games.length ? Math.max(...games.flatMap(g=>[g.sA,g.sB])) : null;
  const lineupEff = yrs=>{
    const rows = benchPointsLeftByOwner(yrs.filter(y=>PLAYER_SCORES[y]));
    const act = rows.reduce((a,r)=>a+r.actual,0), opt = rows.reduce((a,r)=>a+r.optimal,0);
    return opt ? act/opt : null;
  };

  const KPI_BOOM = 140, KPI_BUST = 90;
  const scoresOf = games=>games.flatMap(g=>[g.sA,g.sB]);
  const medianScore = games=>{
    const s = scoresOf(games).sort((a,b)=>a-b); if(!s.length) return null;
    const m = Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2;
  };
  const boomRate = games=>{ const s = scoresOf(games); return s.length ? s.filter(x=>x>=KPI_BOOM).length/s.length : null; };
  const bustRate = games=>{ const s = scoresOf(games); return s.length ? s.filter(x=>x<KPI_BUST).length/s.length : null; };
  const pct0 = v => v==null ? "&mdash;" : Math.round(v*100)+"%";
  // Waiver churn, derived from weekly rosters: players on a team's roster this week who were
  // not on it the week before, averaged per team per week. Trades count too (no transaction
  // log is stored for waivers), so read it as roster turnover.
  const churn = yrs=>{
    let adds = 0, n = 0;
    yrs.forEach(y=>{
      const wk = PLAYER_SCORES[y]; if(!wk) return;
      const weeks = Object.keys(wk).map(Number).sort((a,b)=>a-b);
      for(let i=1;i<weeks.length;i++){
        const prev = {}, cur = wk[weeks[i]], before = wk[weeks[i-1]];
        Object.keys(before).forEach(t=>{ const o = ownerForTeam(y,t); if(o) prev[o] = new Set(before[t].map(p=>p.name)); });
        Object.keys(cur).forEach(t=>{ const o = ownerForTeam(y,t); if(!o || o==='rm2' || !prev[o]) return;
          adds += cur[t].filter(p=>!prev[o].has(p.name)).length; n++; });
      }
    });
    return n ? adds/n : null;
  };
  // Primetime (TNF/SNF/MNF) scoring: average team score in games listed in PRIMETIME_SCHEDULE
  // vs. all other regular-season games.
  const prime = (()=>{
    const slots = (y,w)=>{ const e = PRIMETIME_SCHEDULE[y] && PRIMETIME_SCHEDULE[y][w]; return e ? [e.tnf,e.snf,e.mnf].filter(x=>Array.isArray(x) && x.length===2) : []; };
    const split = games=>{
      const pt = [], other = [];
      games.forEach(g=>{
        const ps = slots(g.year, g.week);
        if(!(PRIMETIME_SCHEDULE[g.year] && PRIMETIME_SCHEDULE[g.year][g.week])) return;   // no primetime data for that week
        const isPt = ps.some(([a,b])=>{ const oa = ownerForTeam(g.year,a), ob = ownerForTeam(g.year,b);
          return (oa===g.oA && ob===g.oB) || (oa===g.oB && ob===g.oA); });
        (isPt?pt:other).push(g.sA, g.sB);
      });
      const avg = a=>a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
      return {pt:avg(pt), other:avg(other)};
    };
    const s = split(seasonGames), a = split(allRegGames);
    return {season:s.pt, all:a.pt, note: s.other==null ? "TNF/SNF/MNF average" : `vs ${s.other.toFixed(1)} in other slots`};
  })();

  const seasonStandings = computeCurrentStandings(year).filter(r=>r.games>0);
  const seasonBalance = seasonStandings.length
    ? Math.max(...seasonStandings.map(r=>r.pct)) - Math.min(...seasonStandings.map(r=>r.pct))
    : null;
  const completedYears = years.filter(y=>SEASONS[y]);
  const balances = completedYears.map(y=>{
    const pcts = SEASONS[y].map(t=>t.pct);
    return Math.max(...pcts) - Math.min(...pcts);
  });
  const allTimeBalance = balances.length ? balances.reduce((a,b)=>a+b,0)/balances.length : null;

  const pct1 = v => v==null ? "&mdash;" : (v*100).toFixed(1)+"%";
  const num1 = v => v==null ? "&mdash;" : v.toFixed(1);

  return [
    {label:"Avg PPG", icon:'chart', season:num1(avgPPG(seasonGames)), allTime:num1(avgPPG(allRegGames)), note:"per team per game"},
    {label:"Parity Gap", icon:'grid', season:pct1(seasonBalance), allTime:pct1(allTimeBalance), note:"win% spread, top to bottom"},
    {label:"Blowout Rate", icon:'odds', season:pct1(blowoutRate(seasonGames)), allTime:pct1(blowoutRate(allRegGames)), note:"games decided by 30+"},
    {label:"Avg Margin", icon:'grid', season:num1(avgMargin(seasonGames)), allTime:num1(avgMargin(allRegGames)), note:"avg winning margin"},
    {label:"Median Score", icon:'chart', season:num1(medianScore(seasonGames)), allTime:num1(medianScore(allRegGames)), note:"the typical team week"},
    {label:"Waiver Churn", icon:'trade', season:num1(churn([year])), allTime:num1(churn(Object.keys(PLAYER_SCORES).map(Number))), note:"new players per team per wk"}
  ];
}

function renderLeagueKPIsHtml(kpis){
  // Every metric uses the identical four-line cell: label, this-season value,
  // all-time value, one-line note. Same sizes, same decimals, same alignment.
  const cell = k=>`
    <div style="min-width:0" title="${k.label}: ${k.note}">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--muted);white-space:nowrap">${k.label}</div>
      <div class="kpi-num" style="font-family:var(--font-display);font-weight:900;font-size:24px;line-height:1.15;margin-top:3px">${k.season}</div>
      <div style="font-size:11px;color:var(--muted);line-height:1.3">${k.allTime} <span style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.03em">all-time</span></div>
      <div class="note" style="font-size:10px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${k.note}</div>
    </div>`;
  return `<div class="card" style="padding:9px 14px">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;color:var(--muted);margin-bottom:8px">${iconSvg('chart',12)}League Pulse <span style="margin-left:auto;font-weight:600;text-transform:none;letter-spacing:0">large = this season</span></div>
    <div class="kpi-grid">${kpis.map(cell).join("")}</div>
  </div>`;
}

