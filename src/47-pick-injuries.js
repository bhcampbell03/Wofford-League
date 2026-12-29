/* ============ Draft pick injuries: weeks the early picks missed each season ============ */
// A week is missed when the player scored exactly 0 on every roster that week, or was on no roster at all
// (regular season only, week 18 left out per league rule). His NFL bye is taken off: from the real bye table
// for the season in progress, and as one week for finished seasons (every player has exactly one bye and the
// table only has teams for the current pool). A pick dropped early shows the weeks since as missed too.
function pickWeeksMissed(year, name){
  const data = PLAYER_SCORES[year] || {};
  const regular = (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<=17).map(w=>w.w).sort((a,b)=>a-b);
  if(!regular.length) return null;
  const lc = String(name).toLowerCase();
  const miss = [];
  regular.forEach(w=>{
    const teams = data[w]; if(!teams) return;
    let played = false;
    Object.keys(teams).some(t=> teams[t].some(p=>{ if(p.name===name || String(p.name).toLowerCase()===lc){ if(p.pts!==0) played = true; return true; } return false; }));
    if(!played) miss.push(w);
  });
  const last = regular[regular.length-1];
  let missed = miss.length, byeWk = null;
  const live = currentSeasonInProgressYear()===year;
  const team = live ? PLAYER_NFL_TEAM[name] : null, byes = NFL_BYE_WEEKS[year];
  if(team && byes && byes[team]){ byeWk = byes[team]; if(miss.includes(byeWk)) missed--; }
  else if(miss.length>=1 && last>=12) missed--;
  return {missed:Math.max(0,missed), weeks:regular.length};
}
function pickInjuryRows(year){
  const d = DRAFTS[year]; if(!d || !d.picks || !PLAYER_SCORES[year]) return [];
  const byOwner = {};
  d.picks.forEach(p=>{ if(p.teamOwner==='rm2' || p.round>5) return; (byOwner[p.teamOwner] = byOwner[p.teamOwner]||[]).push(p); });
  return Object.keys(byOwner).map(o=>{
    const picks = byOwner[o].sort((a,b)=>a.round-b.round).map(p=>{ const m = pickWeeksMissed(year,p.player); return {round:p.round, pick:p.pick, name:p.player, pos:p.position, missed:m?m.missed:null}; });
    const known = picks.filter(p=>p.missed!=null);
    return {owner:o, picks, r1:picks.find(p=>p.round===1), r2:picks.find(p=>p.round===2), total:known.reduce((a,p)=>a+p.missed,0)};
  }).sort((a,b)=>b.total-a.total);
}
function pickInjuryTableHtml(year){
  const rows = pickInjuryRows(year); if(!rows.length) return '';
  const wks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<=17 && PLAYER_SCORES[year] && PLAYER_SCORES[year][w]).length;
  const cell = p=> !p ? '&mdash;' : `${p.name} <b style="${p.missed>=4?'color:#a33':''}">${p.missed==null?'&mdash;':p.missed}</b>`;
  const tot = rows.reduce((a,r)=>a+r.total,0);
  const body = rows.map(r=>`<tr><td>${currentTeamName(r.owner)}</td><td>${cell(r.r1)}</td><td>${cell(r.r2)}</td><td class="num-cell"><b>${r.total}</b></td><td class="note">${r.picks.map(p=>`${p.name} ${p.missed==null?'&mdash;':p.missed}`).join(' &middot; ')}</td></tr>`).join('');
  return `<div class="table-wrap"><table class="table-compact sortable"><thead><tr><th>Team</th><th>Round 1 pick</th><th>Round 2 pick</th><th class="num-cell">Weeks missed, picks 1&ndash;5</th><th>Picks 1&ndash;5, weeks missed each</th></tr></thead><tbody>${body}</tbody></table></div>
  <p class="note" style="margin:6px 0 0">${year}: ${wks} regular-season weeks counted. League total for these picks: ${tot} weeks. Red marks 4 or more.</p>`;
}
const PICK_INJURY_NOTE = 'A week counts as missed when the player scored 0 on every roster or was on none, regular season only, with his NFL bye taken off. Picks 1&ndash;5 are each team\'s first five draft rounds. A player dropped early shows the weeks after the drop as missed too, so a cut is not told apart from an injury.';
function pickInjurySectionCS(year){
  const t = pickInjuryTableHtml(year); if(!t) return '';
  return `<div id="jump-cs-pickinj" class="section-title" style="margin-top:24px;">${iconSvg('bench')}Early Picks Injured <span class="sub">weeks missed by each team's top picks, ${year} to date</span></div>${t}<p class="note" style="margin:6px 0 0">${PICK_INJURY_NOTE}</p>`;
}
function pickInjurySectionHistory(){
  const years = Object.keys(DRAFTS).map(Number).filter(y=>DRAFTS[y] && DRAFTS[y].picks && PLAYER_SCORES[y]).sort((a,b)=>b-a);
  if(!years.length) return '';
  const blocks = years.map((y,i)=>`<details class="th-collapse" ${i===0?'open':''}><summary>${y}${currentSeasonInProgressYear()===y?' (to date)':''}</summary>${pickInjuryTableHtml(y)}</details>`).join('');
  return `<div id="jump-hist-pickinj" class="section-title" style="margin-top:32px;">${iconSvg('bench')}Early Picks Injured <span class="sub">weeks each team's round 1, round 2 and first five picks missed, by season</span></div>${blocks}<p class="note" style="margin:6px 0 0">${PICK_INJURY_NOTE}</p>`;
}
