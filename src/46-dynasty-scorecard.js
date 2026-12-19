/* ============ DYNASTY SCORECARD : one combined score per owner, ranked, added to the Dynasty Tracker ============ */
// Score (0-100) = 35% titles + 25% playoff rate + 15% finish consistency + 25% Elo strength.
// Titles and strength are scaled against the best owner, so the leader sits at 100 on each. Completed seasons, like the tracker above it.
let _dsCache = null;
function dynastyEloBySeason(){
  if(_dsCache) return _dsCache;
  const S = strengthSeries(), out = {};
  S.years.forEach(y=>{ const last = S.pts.filter(p=>p.year===y).pop(); if(last) out[y] = last.r; });
  return _dsCache = out;
}
function dynastyScorecardData(d){
  const elo = dynastyEloBySeason(), eys = Object.keys(elo).map(Number).sort((a,b)=>a-b);
  const rows = d.map(r=>{
    const ranks = r.per.filter(p=>!p.none).map(p=>p.rank), mean = ranks.reduce((a,b)=>a+b,0)/(ranks.length||1);
    const sd = Math.sqrt(ranks.reduce((a,b)=>a+(b-mean)*(b-mean),0)/(ranks.length||1));
    const path = eys.map(y=>elo[y][r.id]).filter(v=>v!=null), now = path.length ? path[path.length-1] : null;
    return {id:r.id, d:r, titleRate:r.titles/(r.played||1), playoffRate:r.trips/(r.played||1), sd, avgRank:mean, path, now, peak:path.length?Math.max(...path):null, delta:path.length>1?path[path.length-1]-path[path.length-2]:null};
  });
  const maxTitle = Math.max(...rows.map(r=>r.titleRate), 0.0001), eMax = Math.max(...rows.map(r=>r.now||0)), eMin = Math.min(...rows.map(r=>r.now==null?Infinity:r.now));
  rows.forEach(r=>{
    r.sTitles = 100*r.titleRate/maxTitle;
    r.sPlayoffs = 100*r.playoffRate;
    r.sConsistency = Math.max(0, 100*(1 - r.sd/4.5));
    r.sStrength = r.now==null || eMax===eMin ? 50 : 100*(r.now-eMin)/(eMax-eMin);
    r.score = 0.35*r.sTitles + 0.25*r.sPlayoffs + 0.15*r.sConsistency + 0.25*r.sStrength;
  });
  return rows.sort((a,b)=>b.score-a.score);
}
function dynastySpark(path){
  if(path.length<2) return '';
  const W = 84, H = 22, lo = Math.min(...path), hi = Math.max(...path), X = i=>2+i*(W-4)/(path.length-1), Y = v=>hi===lo?H/2:H-3-(v-lo)*(H-6)/(hi-lo);
  const d = path.map((v,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="vertical-align:middle" aria-hidden="true"><path d="${d}" fill="none" stroke="#2e7d32" stroke-width="1.6"/><circle cx="${X(path.length-1).toFixed(1)}" cy="${Y(path[path.length-1]).toFixed(1)}" r="2.4" fill="#2e7d32"/></svg>`;
}
function dynastyScorecardHtml(d){
  const rows = dynastyScorecardData(d); if(!rows.length) return '';
  const bar = v=>`<span style="display:inline-block;width:46px;height:7px;background:#e6e6e6;border-radius:4px;vertical-align:middle;margin-right:5px"><span style="display:block;width:${Math.round(v)}%;height:7px;background:#2e7d32;border-radius:4px;opacity:.8"></span></span>${v.toFixed(0)}`;
  const arrow = x=>x==null?'':x>=0?`<span class="luck-pos">&#9650;${x.toFixed(0)}</span>`:`<span class="luck-neg">&#9660;${Math.abs(x).toFixed(0)}</span>`;
  const body = rows.map((r,i)=>`<tr><td class="num-cell">${i+1}</td><td class="team-name">${currentTeamName(r.id)}</td><td class="num-cell"><b>${r.score.toFixed(0)}</b></td><td>${bar(r.sTitles)}</td><td>${bar(r.sPlayoffs)}</td><td>${bar(r.sConsistency)}</td><td>${bar(r.sStrength)}</td><td class="num-cell">${r.avgRank.toFixed(1)} <span class="note" style="margin:0">&plusmn;${r.sd.toFixed(1)}</span></td><td class="num-cell">${r.now==null?'&mdash;':r.now.toFixed(0)} ${arrow(r.delta)}</td><td>${dynastySpark(r.path)}</td></tr>`).join('');
  return `<div class="section-title minor" style="margin-top:16px">Dynasty scorecard <span class="sub">one score per owner, 0 to 100</span></div>
    <div class="table-wrap"><table class="table-compact sortable"><thead><tr><th class="num-cell">#</th><th>Team</th><th class="num-cell" data-tip="35% titles, 25% playoff rate, 15% finish consistency, 25% current strength.">Score</th><th data-tip="Titles per season played, scaled so the best owner is 100.">Titles</th><th data-tip="Share of seasons that ended in the playoffs.">Playoffs</th><th data-tip="100 minus the spread of final finishes; a team that always lands in the same place scores high.">Steady</th><th data-tip="Elo rating after the latest regular-season games on record (2026 included), scaled from the lowest owner (0) to the highest (100).">Strength</th><th class="num-cell" data-tip="Average final finish, with the season-to-season spread after the plus-minus sign.">Avg finish</th><th class="num-cell" data-tip="Elo after the latest regular season played and its change from the end of the season before.">Elo</th><th data-tip="Elo at the end of each season.">Trend</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="note" style="margin:8px 0 0">Score = 35% titles + 25% playoff rate + 15% finish consistency + 25% end-of-season Elo. Titles and Elo are scaled against the league's best, so the leader on each reads 100. Elo is taken after each season's last regular-season week (the in-progress year counts), and the trend line runs oldest to newest.</p>`;
}
