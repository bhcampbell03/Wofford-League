/* ============ RENDER: NAV ============ */

// Set SHOW_ODDS to true to bring the Odds tab (and its menu, directory and search entries) back.
const SHOW_ODDS = false;
const PAGES = ["Home","Dashboard","Current Season","Odds","Analytics","History","Rivalries","Transactions","Franchise","Bylaws","Glossary","Playoffs","Hall of Fame"].filter(p=>SHOW_ODDS || p!=="Odds");
// Shorter label for the nav bar only -- the page id (routing, search index,
// PLAYOFF_QUALIFIERS lookups, etc.) stays "Records & Awards" everywhere else.
const NAV_LABELS = {};
let currentPage = "Home";
// Sub-tab state for the two merged nav tabs -- History now holds the old
// Records & Awards page as a second sub-tab, Transactions holds Draft and
// Trades as two sub-tabs. The page id itself (routing, search index, sitemap)
// still stays "History"/"Records & Awards" and "Draft"/"Trades" everywhere
// those named pages' own content and icons are referenced.
let _historySubTab = "Timeline";
let _transactionsSubTab = "Draft";
let _heroRotateTimer = null;

const NAV_ICONS = {
  "Games": '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5"/><circle cx="16" cy="11.5" r="1"/><circle cx="18.5" cy="14" r="1"/>',
  "Home": '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  "Dashboard": '<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4-6"/><circle cx="12" cy="18" r="1.5"/>',
  "Current Season": '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18"/><path d="M8 2v4M16 2v4"/>',
  "Odds": '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="16" cy="16" r="1.3"/><circle cx="16" cy="8" r="1.3"/><circle cx="8" cy="16" r="1.3"/>',
  "Analytics": '<path d="M4 20V10M12 20V4M20 20v-7"/>',
  "History": '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2"/><path d="M9 2h6"/>',
  "Rivalries": '<path d="M6 3l7 7-4 4-7-7 4-4z"/><path d="M18 21l-7-7 4-4 7 7-4 4z"/><path d="M13 10l-3 3"/>',
  "Records & Awards": '<circle cx="12" cy="8" r="6"/><path d="M9 13.5L7 22l5-3 5 3-2-8.5"/>',
  "Draft": '<path d="M9 4h11v3H9z"/><path d="M4 12l5-5 5 5-5 5z"/><path d="M9 17h11"/>',
  "Trades": '<path d="M7 8h13l-4-4"/><path d="M17 16H4l4 4"/>',
  "Transactions": '<path d="M4 4h16v6H4z"/><path d="M4 14h16v6H4z"/><path d="M8 10v4M16 10v4"/>',
  "Bylaws": '<path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5v-17z"/><path d="M20 19H6.5a2.5 2.5 0 00-2.5 2.5"/>',
  "Franchise": '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  "Glossary": '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M9 9h6M9 13h6"/>',
  "Hall of Fame": '<circle cx="12" cy="8" r="6"/><path d="M9 13.5L7 22l5-3 5 3-2-8.5"/>',
  "Playoffs": '<path d="M3 5h5v4H3zM3 15h5v4H3zM16 10h5v4h-5z"/><path d="M8 7h3v10H8M11 12h5"/>',
  "Guide": '<path d="M4 4.5A2.5 2.5 0 016.5 2H20v17H6.5A2.5 2.5 0 004 21.5v-17z"/><path d="M20 19H6.5a2.5 2.5 0 00-2.5 2.5"/>'
};

// Section-title icon set -- same visual language as NAV_ICONS (24x24 viewBox,
// stroke-only), used to give recurring stat categories a consistent glyph
// wherever their section appears across the site.
const ICONS = {
  standings: NAV_ICONS["Current Season"],
  power: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  sos: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/>',
  scout: NAV_ICONS["Rivalries"],
  bench: '<circle cx="9" cy="7" r="3"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><path d="M17 8a3 3 0 100-6"/><path d="M22 20c0-2.7-1.8-4.9-4.3-5.7"/>',
  schedule: NAV_ICONS["Current Season"],
  roster: '<circle cx="9" cy="7" r="3"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><path d="M17 8a3 3 0 100-6"/><path d="M22 20c0-2.7-1.8-4.9-4.3-5.7"/>',
  print: '<path d="M6 9V2h12v7"/><rect x="4" y="9" width="16" height="8" rx="1"/><path d="M6 17h12v5H6z"/>',
  grade: NAV_ICONS["Records & Awards"],
  percentile: NAV_ICONS["Analytics"],
  careerReport: NAV_ICONS["Guide"],
  chart: NAV_ICONS["Analytics"],
  odds: '<path d="M2 12h4l3-9 4 18 3-9h6"/>',
  h2h: NAV_ICONS["Rivalries"],
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  trade: NAV_ICONS["Trades"],
  draft: NAV_ICONS["Draft"],
  timeline: NAV_ICONS["History"],
  rise: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  star: '<path d="M12 2l2.9 6.9L22 10l-5.5 5 1.5 7-6-3.5L6 22l1.5-7L2 10l7.1-1.1L12 2z"/>',
  spotlight: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l4-4 4 4"/><circle cx="12" cy="13.5" r="3"/>',
  dashboard: NAV_ICONS["Dashboard"],
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
};
function iconSvg(key, size){
  size = size || 16;
  if(!key || !ICONS[key]) return '';
  return `<svg class="section-icon" width="${size}" height="${size}" viewBox="0 0 24 24">${ICONS[key]}</svg>`;
}

// A within-page toggle bar for a tab that now holds two merged sub-pages
// (History/Records & Awards, Transactions/Draft/Trades) -- same toggle-btn
// look used everywhere else on the site, just switching which sub-page's
// content renders underneath instead of leaving/reloading the page.
function renderSubTabBarHtml(groupClass, options, active){
  return `
    <div class="chart-toolbar" style="margin-bottom:20px">
      ${options.map(o=>`<button type="button" class="toggle-btn ${groupClass}-subtab-btn${o===active?' active':''}" data-tab="${o}">${o}</button>`).join("")}
    </div>
  `;
}

function wireSubTabBar(groupClass, getActive, setActive){
  document.querySelectorAll(`.${groupClass}-subtab-btn`).forEach(btn=>{
    btn.addEventListener("click", ()=>{
      if(btn.dataset.tab===getActive()) return;
      setActive(btn.dataset.tab);
      renderPage();
      window.scrollTo(0,0);
    });
  });
}

function pageHistoryHub(){
  return `
    ${renderSubTabBarHtml("history", ["Timeline","Records & Awards","Season Awards","Season Race"], _historySubTab)}
    ${_historySubTab==="Timeline" ? pageHistory() : _historySubTab==="Season Awards" ? pageSeasonAwards() : _historySubTab==="Season Race" ? pageSeasonRace() : pageAwards()}
  `;
}

function pageTransactions(){
  return `
    ${renderSubTabBarHtml("transactions", draftRoomOpen() ? ["Draft","Trades","Waivers","Draft Room"] : ["Draft","Trades","Waivers"], _transactionsSubTab)}
    ${_transactionsSubTab==="Draft Room" ? "" : `    <div id="jump-gmrisk" class="section-title">${iconSvg('draft')}GM Risk Archetype <span class="sub">draft-pick volatility &times; trade activity, relative to the league</span></div>
    ${renderGMRiskArchetypeHtml()}`}
    ${_transactionsSubTab==="Draft Room" && draftRoomOpen() ? draftRoomHtml() : _transactionsSubTab==="Draft" || _transactionsSubTab==="Draft Room" ? pageDraftTrades() : _transactionsSubTab==="Waivers" ? pageWaivers() : pageTrades()}
  `;
}

function renderNav(){
  const tabs = document.getElementById("tabs");
  tabs.innerHTML = PAGES.map(p=>`<button data-page="${p}" class="${p===currentPage?'active':''}"><svg class="nav-icon" viewBox="0 0 24 24">${NAV_ICONS[p]||''}</svg>${NAV_LABELS[p]||p}</button>`).join("");
  tabs.querySelectorAll("button").forEach(btn=>{
    btn.addEventListener("click",()=>{ currentPage=btn.dataset.page; renderNav(); renderPage(); window.scrollTo(0,0); });
  });
  renderMobileTabbar();
  try{ renderMobileChips(); }catch(e){}
}

// Mobile bottom tab bar -- a genuinely different nav for small screens rather
// than the desktop tab row squeezed down: 4 fixed destinations plus a "More"
// button that opens a sheet for the rest of the pages. Hidden above 640px
// (the desktop nav.tabs row is used there instead); see the CSS media query.
const MOBILE_PRIMARY_PAGES = ["Home","Current Season","Analytics","Franchise"];
const MOBILE_TABS = [
  {label:'Home', target:'Home', pages:['Home'], icon:'Home'},
  {label:'Season', target:'Current Season', pages:['Dashboard','Current Season','Odds','Playoffs'], icon:'Current Season'},
  {label:'Analytics', target:'Analytics', pages:['Analytics'], icon:'Analytics'},
  {label:'History', target:'History', pages:['History'], icon:'History'}
];
function mobileMenuPages(){ const used = MOBILE_TABS.flatMap(t=>t.pages); return PAGES.filter(p=>!used.includes(p)); }
function renderMobileTabbar(){
  const bar = document.getElementById("mobileTabbar");
  if(!bar) return;
  bar.innerHTML = MOBILE_TABS.map(t=>`<button data-mtab="${t.target}" class="${t.pages.includes(currentPage)?'active':''}"><svg class="nav-icon" viewBox="0 0 24 24">${NAV_ICONS[t.icon]||''}</svg><span>${t.label}</span></button>`).join("");
  bar.querySelectorAll("button[data-mtab]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      currentPage = btn.dataset.mtab;
      closeMobileMoreSheet();
      renderNav(); renderPage(); window.scrollTo(0,0);
    });
  });
  const mb = document.getElementById("mobileMenuBtn");
  if(mb) mb.classList.toggle("on", mobileMenuPages().includes(currentPage));
}
function toggleMobileMoreSheet(morePages){
  const sheet = document.getElementById("mobileMoreSheet");
  if(!sheet) return;
  if(sheet.classList.contains("open")){ closeMobileMoreSheet(); return; }
  sheet.innerHTML = `
    <div class="mms-backdrop"></div>
    <div class="mms-panel">
      <div class="mms-handle"></div>
      ${morePages.map(p=>`<button data-page="${p}" class="${p===currentPage?'active':''}"><svg class="nav-icon" viewBox="0 0 24 24">${NAV_ICONS[p]||''}</svg>${NAV_LABELS[p]||p}</button>`).join("")}
    </div>
  `;
  sheet.classList.add("open");
  sheet.querySelector(".mms-backdrop").addEventListener("click", closeMobileMoreSheet);
  sheet.querySelectorAll(".mms-panel button[data-page]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      currentPage = btn.dataset.page; if(currentPage==="Franchise") _hubOwnerId = null;
      closeMobileMoreSheet();
      renderNav(); renderPage(); window.scrollTo(0,0);
    });
  });
}
function closeMobileMoreSheet(){
  const sheet = document.getElementById("mobileMoreSheet");
  if(sheet){ sheet.classList.remove("open"); sheet.innerHTML = ""; }
}

/* ---- URL routing: #/page[/sub-tab-or-team] so refresh, back/forward, and shared links land on the right tab ---- */
const ROUTE_PAGES = [...PAGES];
const ROUTE_HISTORY_TABS = ["Timeline","Records & Awards","Season Awards","Season Race"];
const ROUTE_TRANSACTIONS_TABS = ["Draft","Trades","Waivers","Draft Room"];
function routeSlug(s){ return String(s).toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
let _hubOwnerId = null;
let _routeFirstPaint = true;
let _routeSuppressPush = false;
function currentRouteHash(){
  const parts = [routeSlug(currentPage)];
  if(currentPage==="History") parts.push(routeSlug(_historySubTab));
  else if(currentPage==="Transactions") parts.push(routeSlug(_transactionsSubTab));
  else if(currentPage==="Franchise" && _hubOwnerId) parts.push(_hubOwnerId);
  return '#/' + parts.join('/');
}
function syncRouteHash(){
  document.title = (currentPage==="Home" ? '' : (NAV_LABELS[currentPage]||currentPage) + ' \u00B7 ') + 'Wofford League';
  if(_routeSuppressPush) return;
  const h = currentRouteHash();
  try{
    if(_routeFirstPaint){ history.replaceState(null, '', h); }
    else if(location.hash !== h){ history.pushState(null, '', h); }
  }catch(e){ /* sandboxed preview: routing is a convenience, never required */ }
  _routeFirstPaint = false;
}
// Reads location.hash into page state; true if it named a real page.
function applyRouteFromHash(){
  const m = (location.hash||'').match(/^#\/([^/]+)(?:\/(.+))?$/);
  if(!m) return false;
  if(m[1]==="team-hub") m[1]="franchise"; // old links keep working
  if(m[1]==="history" && m[2]==="hall-of-fame"){ m[1]="hall-of-fame"; m[2]=undefined; }
  const page = ROUTE_PAGES.find(p=>routeSlug(p)===m[1]);
  if(!page) return false;
  currentPage = page;
  _hubOwnerId = null;
  if(page==="History" && m[2]){ const o = ROUTE_HISTORY_TABS.find(x=>routeSlug(x)===m[2]); if(o) _historySubTab = o; }
  if(page==="Transactions" && m[2]){ const o = ROUTE_TRANSACTIONS_TABS.find(x=>routeSlug(x)===m[2]); if(o) _transactionsSubTab = o; }
  if(page==="Franchise" && m[2] && allOwnerIdsSorted().includes(m[2])) _hubOwnerId = m[2];
  return true;
}
// Any <table> that isn't already in a scroll wrapper gets one, so wide tables
// scroll sideways on phones instead of squeezing or pushing the page wider.
function wrapBareTables(root){
  (root||document.getElementById("app")||document).querySelectorAll("table").forEach(tb=>{
    if(tb.closest(".table-wrap, .h2h-wrap, .print-recap")) return;
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    tb.parentNode.insertBefore(wrap, tb);
    wrap.appendChild(tb);
  });
}
function renderPage(){
  const app = document.getElementById("app");
  { const bl = document.getElementById("bylawsLink"); if(bl) bl.classList.toggle("on", currentPage==="Bylaws"); const gl = document.getElementById("glossaryLink"); if(gl) gl.classList.toggle("on", currentPage==="Glossary"); }
  if(currentPage==="Home") app.innerHTML = pageHome();
  else if(currentPage==="Dashboard") app.innerHTML = pageDashboard();
  else if(currentPage==="Current Season") app.innerHTML = pageLiveSeason();
  else if(currentPage==="Odds") app.innerHTML = pageOdds();
  else if(currentPage==="Analytics") app.innerHTML = pageAnalytics();
  else if(currentPage==="History") app.innerHTML = pageHistoryHub();
  else if(currentPage==="Rivalries") app.innerHTML = pageRecords();
  else if(currentPage==="Transactions") app.innerHTML = pageTransactions();
  else if(currentPage==="Franchise") app.innerHTML = _hubOwnerId ? pageTeamHub(_hubOwnerId) : pageTeamTiles();
  else if(currentPage==="Bylaws") app.innerHTML = pageBylaws();
  else if(currentPage==="Glossary") app.innerHTML = pageGlossary();
  else if(currentPage==="Playoffs") app.innerHTML = pagePlayoffs();
  else if(currentPage==="Hall of Fame") app.innerHTML = pageHallOfFame();
  { const hl = document.getElementById("hofLink"); if(hl) hl.classList.toggle("on", currentPage==="Hall of Fame"); }
  attachPageHandlers();
  if(document.getElementById('pfOut')){ try{ pfRun(); }catch(e){} }
  const brandText = document.getElementById("brandText");
  if(brandText) brandText.style.display = "inline";
  wrapBareTables(app);
  document.querySelectorAll('.jump-nav a').forEach(a=>{ if(!document.getElementById(a.getAttribute('href').slice(1))) a.remove(); });
  syncRouteHash();
}

/* ============ DATA COVERAGE LABELS ============ */
// Not every kind of data exists for every season (trades are rebuilt rather than logged for 2022-24, for instance). Section titles that depend on a kind of data get a small pill saying which
// seasons it covers, computed from the data itself so it never goes stale.
function dataCoverage(){
  const yrs = o=>Object.keys(o||{}).map(Number).sort((a,b)=>a-b);
  const draft = yrs(DRAFTS).filter(y=>DRAFTS[y] && DRAFTS[y].picks && DRAFTS[y].picks.length);
  const trades = [...new Set(TRADES.map(t=>t.year))].sort((a,b)=>a-b);
  const box = yrs(PLAYER_SCORES).filter(y=>Object.keys(PLAYER_SCORES[y]||{}).length);
  const scores = yrs(MATCHUPS).filter(y=>(MATCHUPS[y]||[]).length);
  const all = [...new Set([...yrs(SEASONS), ...scores])].sort((a,b)=>a-b);
  return {all, draft, trades, box, scores};
}
function coverageRange(ys){
  if(!ys.length) return "no seasons yet";
  const out = []; let s = ys[0], p = ys[0];
  for(let i=1;i<=ys.length;i++){
    if(ys[i] === p+1){ p = ys[i]; continue; }
    out.push(s===p ? String(s) : s + "–" + String(p).slice(-2)); s = ys[i]; p = ys[i];
  }
  return out.join(", ");
}
const COVERAGE_RULES = [
  {re:/draft|capital|steal|round 1 hit/i, key:"draft", what:"draft results"},
  {re:/trade/i, key:"trades", what:"the trade log"},
  {re:/bench|\bwar\b|wins above|dream lineup|peak performance|facing top weeks|leaders by position|busts|primetime|player/i, key:"box", what:"player box scores"}
];
function applyCoverageLabels(){
  const app = document.getElementById("app"); if(!app) return;
  const cov = dataCoverage();
  app.querySelectorAll(".section-title:not([data-cov])").forEach(el=>{
    el.setAttribute("data-cov","1");
    const label = el.textContent;
    const rule = COVERAGE_RULES.find(r=>r.re.test(label));
    if(!rule) return;
    const have = cov[rule.key];
    const missing = cov.all.filter(y=>!have.includes(y));
    if(!missing.length) return;
    const pill = document.createElement("span");
    pill.className = "cov-pill";
    pill.textContent = coverageRange(have) + " only";
    pill.title = "This section uses " + rule.what + ", which the site has for " + coverageRange(have) + ". " + coverageRange(missing) + " " + (missing.length>1?"are":"is") + " not included.";
    el.appendChild(pill);
  });
}
(function watchCoverage(){
  let timer = null;
  const start = ()=>{
    const app = document.getElementById("app"); if(!app) return;
    new MutationObserver(()=>{ clearTimeout(timer); timer = setTimeout(applyCoverageLabels, 60); }).observe(app, {childList:true, subtree:true});
    applyCoverageLabels();
  };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* ============ PAGE: TABLE OF CONTENTS ============ */

function renderSiteMapContent(){
  const sectionsAll = [
    {page:"Dashboard", blurb:"At-a-glance view: league KPIs, this week's most interesting game, records within reach, a rotating set of fun facts, and a mix of charts (scoring by position, weekly range, luck, margins).", items:[
      {id:'jump-dash-kpis', label:'League KPIs'},
      {id:'jump-dash-featured', label:'Most Interesting Game'},
      {id:'jump-dash-reach', label:'Records Within Reach'},
      {id:'jump-dash-panels', label:'Charts'},
      {id:'jump-dash-awards', label:'Weekly Awards'}
    ]},
    {page:"Current Season", blurb:"This year's live standings, SOS, rosters, full schedule, and league leaders.", items:[]},
    {page:"Odds", blurb:"Sportsbook-style board for the upcoming week: spreads, moneylines and totals, game and player props, season futures, and a tracker that grades every line. Display only; no bets.", items:[
      {id:'jump-odds-lines', label:'Lines'},
      {id:'jump-odds-futures', label:'Futures'},
      {id:'jump-odds-props', label:'Props'},
      {id:'jump-odds-players', label:'Player Props'},
      {id:'jump-odds-tracker', label:'Tracker'}
    ]},
    {page:"Analytics", blurb:"Scoring highs/lows, luck, the interactive chart selector, Stats Lab, team leaderboards, and draft value grades.", items:[
      {id:'jump-charts', label:'Charts'},
      {id:'jump-scoringluck', label:'Scoring & Luck'},
      {id:'jump-luck', label:'Luck'},
      {id:'jump-swing', label:'Schedule Swing'},
      {id:'jump-toughbeats', label:'Tough Beats'},
      {id:'jump-closest', label:'Closest Finishes'},
      {id:'jump-reportcard', label:'Model Report Card'},
      {id:'jump-projweek', label:'Projections This Week'},
      {id:'jump-projowner', label:'Projection vs. Actual'},
      {id:'jump-projpos', label:'Accuracy by Position'},
      {id:'jump-injodds', label:'Injury Impact on Odds'},
      {id:'jump-leaderboards', label:'Leaderboards'},
      {id:'jump-statslab', label:'Stats Lab'},
      {id:'jump-finder', label:'Finder'},
      {id:'jump-pickvalue', label:'Draft Value'},
      {id:'jump-pickrank', label:'Best/Worst All Time'},
      {id:'jump-curve', label:'Value Curve'},
      {id:'jump-skill', label:'Draft Skill'},
      {id:'jump-slots', label:'Draft Slots'},
      {id:'jump-phase', label:'By Phase'},
      {id:'jump-position', label:'By Position'},
      {id:'jump-injury', label:'Injury Impact'},
      {id:'jump-bestworst', label:'Best/Worst'},
      {id:'jump-teamreports', label:'Team Reports'},
      {id:'jump-oddscalc', label:'Playoff Odds by Start'},
      {id:'jump-whatif', label:'Schedule What-If'},
      {id:'jump-war', label:'Player WAR'},
      {id:'jump-warteam', label:'Team WAR'}
    ]},
    {page:"History", blurb:"League timeline, league parity over time, season-by-season recaps, career Team Grades, playoff brackets, and weekly box scores.", items:[]},
    {page:"Rivalries", blurb:"One page for head-to-head: compare any two teams, the rivalry network, the full grid, and every series with flagged rivalries.", items:[]},
    {page:"History", subTab:"Records & Awards", blurb:"Records & Awards sub-tab: league records, awards, and league leaders by position.", items:[]},
    {page:"Transactions", subTab:"Draft", blurb:"Draft sub-tab: the draft order and board for every year.", items:[]},
    {page:"Transactions", subTab:"Trades", blurb:"Trades sub-tab: leaderboard, Trade Grades, Trade Network, and every trade on record, filterable by year.", items:[]},
    {page:"Franchise", blurb:"Each franchise's full career page &mdash; grades, rank-over-time, draft history, trade history, and profile. Pick an owner from the dropdown once you're there.", items:[]},
    {page:"Bylaws", blurb:"The Wofford League constitution, article by article.", items:[]}
  ];
  const sections = sectionsAll.filter(sec=>SHOW_ODDS || sec.page!=="Odds");

  return `
    <p class="note" style="margin-bottom:20px">Every page on the site, one click away.</p>
    <div class="grid cols-2">
      ${sections.map(s=>`<div class="card">
        <div class="team-name" style="cursor:pointer" onclick="goToPage('${s.page}',null,'${s.subTab||''}')">${NAV_LABELS[s.page]||s.page}${s.subTab?` <span class="note" style="font-weight:400">&rsaquo; ${s.subTab}</span>`:''}</div>
        <p class="note" style="margin:6px 0 ${s.items.length?'10px':'0'}">${s.blurb}</p>
        ${s.items.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${s.items.map(i=>`<span style="cursor:pointer;font-size:12px;font-weight:700;color:var(--gold-deep);background:var(--panel2);border:1px solid var(--line);border-radius:14px;padding:3px 10px;" onclick="goToPage('${s.page}','${i.id}','${s.subTab||''}')">${i.label}</span>`).join("")}</div>` : ''}
      </div>`).join("")}
    </div>
  `;
}

/* ============ PAGE: HOME ============ */

function getLastWeekGames(){
  const dataYears = Object.keys(MATCHUPS).map(Number).sort((a,b)=>b-a);
  if(!dataYears.length) return null;
  const year = dataYears[0];
  const weeks = MATCHUPS[year];
  const maxWeek = Math.max(...weeks.map(w=>w.w));
  const weekObj = weeks.find(w=>w.w===maxWeek);
  if(!weekObj) return null;
  return {
    year, week: maxWeek, playoff: weekObj.playoff,
    items: weekObj.g.map(([tA,sA,tB,sB])=>{
      // Same display names as every table (ESPN's raw strings can be ALL CAPS).
      const nm = raw => { const o = ownerForTeam(year, raw); return o ? currentTeamName(o) : raw; };
      const winner = nm(sA>sB ? tA : tB), wScore = Math.max(sA,sB);
      const loser = nm(sA>sB ? tB : tA), lScore = Math.min(sA,sB);
      return `${winner} (${wScore.toFixed(2)}) def. ${loser} (${lScore.toFixed(2)})`;
    })
  };
}

// Data behind the hero's rotating "all-time record" panel -- one entry per
// active franchise (retired rm2 excluded), current team name + owner +
// career W-L/titles folded in from careerStats() (which itself already
// includes the in-progress season, so this stays current game to game).
function heroTeamRotationData(){
  const cs = careerStats();
  return allOwnerIdsSorted()
    .filter(id=>id!=="rm2" && cs[id].years>0)
    .map(id=>({ id, team: currentTeamName(id), owner: ownerName(id), w: cs[id].w, l: cs[id].l, titles: cs[id].titles }));
}
function renderHeroRotateCard(t){
  return `
    <div class="hr-label">League Members</div>
    <div class="hr-team">${t.team}</div>
    <div class="hr-owner">${t.owner}</div>
    <div class="hr-record">${t.w}-${t.l}</div>
    ${t.titles ? `<div class="hr-pct">${t.titles} title${t.titles>1?'s':''}</div>` : ''}
  `;
}
// Rotates one team into the hero panel every 15s. _heroRotateTimer is a
// module-level handle (declared with the other page-state globals) so
// attachPageHandlers() can clear it whenever the page changes -- otherwise
// leaving Home and coming back would stack up duplicate intervals.
function initHeroTeamRotation(){
  initHomeCarousel();
  const heroCrest = document.getElementById("heroCrest");
  const headerCrest = document.querySelector(".brand .crest");
  if(heroCrest && headerCrest) heroCrest.src = headerCrest.src;

  const data = heroTeamRotationData();
  const panel = document.getElementById("heroRotateInner");
  const dots = document.getElementById("heroRotateDots");
  if(!panel || !data.length) return;
  let idx = Math.floor(Math.random() * data.length);
  dots.innerHTML = data.map((_,i)=>`<span class="hr-dot${i===idx?' active':''}"></span>`).join("");
  function paint(i){
    panel.innerHTML = renderHeroRotateCard(data[i]);
    [...dots.children].forEach((d,j)=>d.classList.toggle("active", j===i));
  }
  paint(idx);
  _heroRotateTimer = setInterval(()=>{ idx = (idx+1) % data.length; paint(idx); }, 15000);
}

function hcHelmet(shell,dark,tint){return 'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="60" fill="'+tint+'"/><g transform="translate(8 6) scale(.88)" stroke="#1b1b1b" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M34 88 C20 62 30 28 64 24 C94 22 108 46 104 72 C102 84 94 90 84 90 H46 C40 90 36 90 34 88Z" fill="'+shell+'"/><path d="M40 62 C50 40 72 34 100 46" fill="none" stroke="'+dark+'" stroke-width="6"/><circle cx="70" cy="68" r="6" fill="#1b1b1b" stroke="none"/><path d="M36 64 H20 Q10 64 10 76 Q10 90 22 92 H46" fill="none"/><path d="M12 74 H38 M12 82 H40 M24 64 V92" fill="none" stroke-width="3"/><circle cx="56" cy="46" r="7" fill="#fff" stroke-width="3"/></g></svg>');}
function hcInitials(t,bg,fg){return 'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="60" fill="'+bg+'"/><text x="60" y="74" text-anchor="middle" font-size="40" font-weight="800" font-family="Arial" fill="'+fg+'">'+t+'</text></svg>');}
const TEAM_ICONS = Object.assign({"sk": "data:image/jpeg;base64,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", "fm": "data:image/jpeg;base64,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", "of": "data:image/jpeg;base64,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", "bc": "data:image/jpeg;base64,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", "mh": "data:image/jpeg;base64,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", "wy": "data:image/jpeg;base64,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", "rm": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCACgAKADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6pooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAornfGPxC8L+AIbabxNq8Wmx3TMkLSI7byoBIG0H1Fcv/wANIfCj/ocbT/vxN/8AEUAelUV5r/w0h8KP+hxtP+/E3/xFc144/al8N6VZW8ngz7N4qunkKzW6yyW5hTH38snPOBj3pNpasqMXJ2irs9vyPUUZHqK+MNU8dfFfxPfz61p+v6xpFpesZorGGZXS3U/wqeMgfSqv9vfGP/odNf8A+/if41yvHUE7OSPQWU4tq6h+R9s5HqKK+Jv7e+Mf/Q6a/wD9/E/xrvPBH7SuseHbjTvDfjDSy9vbP5V7r1zeEvtJJ3tGqHOMgYBq6eLo1HaMjKtl2JpR5pw0Pp2ivNf+GkfhR/0ONp/34m/+Io/4aQ+FH/Q42n/fib/4iug4j0qiuA0j49/DXXdUtdL03xVa3F7dyrDBEsMoLuxwACUA5Nd/QAUUUUAFFFFABRRRQAVy3xH+IOmfDjw+NV1NpB58wtbcJEXDTMrFA2Og+U5NdTXhv7Xn/JPdG/7D1t/6BLQBlaH4Iu/HEOp+PfiJMYYrmHzVs7SYTW9uY/kYxxvu2kqgJweSTVf/AIR74R/897//AMAov/iao/FJpP8AhSlkDIhTyrzao6ryetfNtnpVjPbW9w8E3CDzE3ndKT3Qelehl+W1cdJwpWulfUTklue/ePLLwBpOgm48Oo91fGZE2XVpGE2HOTwo56Vzvgzw/YxWIv8AyEaSYFGVo12gBu3HtXlmj2EdjrirG6sGiLDa2cZPQ+9e3aH/AMgyL6t/OvnOJaNXB1Pq03rvofU8PUIuLrPfb0Oj0CG4Ecq2dpaSKu0ESgDb16Vq+Vqn/QP039Kq+Fp4oUufNlRMlcbmAz1rowQQCCCDyCK+Qb1PbqztJ6GHcRakLeXfYaeq7DkrjIGO1cbf6TZ6lbTQTQx/vl2s4RS35kV6Lf3EKW06NNGr+W3ylgD09K4YdquEmtUa0PeTujjfBFn4fh8UtpWtW8a6YXl3zJbo0qlQduMjHJAzxXpn/CPfCP8A573/AP4BRf8AxNeGfEZQ0dwD03/+z1y40awY+aIJgjLtERc71bH3j/s1+lZFlmIzHD+0ptaaav8A4B8Nm1KNDEOMdnqfVNl8MfA/izT9Th8LXd9FqcEG6GXy4oGRzkKVcLkHI6jpW38KviTe6VrkPw18VhBqcJa10yWHdM1zFCjbnmkJI3/L6DNfP37OtubL4hSQRyxnZPbYcHK/eNek2hY/tUeHyzKzeZqOWXof3cnSsK1J0qkqct02vuOBH09RRRWYBRRRQAUUUUAFeG/tef8AJPdG/wCw9bf+gS17lXhv7Xn/ACT3Rv8AsPW3/oEtAHF/EuRG+EUSBgXWG7yPTrXgemk/YLZvtGdsajz8f8evt75r3b4kS7vhV5exRthuvmHU9eteC29wLPTLWWaNFPlqUjAysw9X9xX1fCf8epft+v8AX66GdTYnsl268n+j+TmHPX7/AD978a9k0u4itNF+0TyLHDEHd3boqgkkmvL9I8MakdNPiW4UfZxMLUHzAcEgEDHXvWxqVxqup3ljoMYES3FysNiI5CPtkz4Ail5wEJOOeK+M4qq0sfmDdCV1tf07H1+VSlhMI5VFZ/1v2O70rXdL10SnTb2G7EWBJ5eTtznGePY1uLrGoIoRbqQKowBxwPyrwmbRfF1348XwNptpBpetrO9s8FlciJJJAN3zMDg4AOD716roEWvWtnJZ+IbWC3vbV/IxFL5m8KACxOTySDXzOMy90Iqd9H06nfgcyjipOna7XW2n/ANW+vSyyXl5LwiFnkf+FQOp+grO0rX9K1wyjTL+G78rBk8sn5c5xnI9jXm3j7TfH2m2Nr4t1aNbLSru4FmkFve7o5HVSSpQNnBCnOetSQWeuaLp+g+JJLC106LWC76ZDayAJflGAZZgDkAZ4z6mtllT9lz3v6bf15mKzmPtvZpWs7We/wAu3p8hnxF+5cf7/wD7PWKCSA/n7sjb9qx9/j/VYrqbvQr/AMZ3UGnpEi3lzGZGRXAVWHzMAT261y2HWZoXiRbhAd0A/wBWijjeP9qv0vgPGUY0Z4Vy9+97eWx4Wf0puqqtvdtb8zs/gQVi+IF2Wh+zKstsTGTnbya9F0plf9p/w2ykFSdQII/65SV5t8C5EHjm9kjdp0EluQ0vVuT1r0bRG3/tNeGG2hc/bzgdB+6kryMx/wB7q/4pfmzx47H1NRRRXGMKKKKACiiigArw39rz/knujf8AYetv/QJa9yrw39rz/knujf8AYetv/QJaAOC+Iv8AyS9/+uFz/WvIdJ+HfiS+0S1aIW6wahEksQkV9zL1GPl/lmvXviL/AMkvf/rhc/1rq/hyZ9d8J+CbuS1ltF0fTI4UWTn7WGQfMhHQDFehl+Kq0Jv2fVanm5pifq9HnT16eZ5Dp1tt8IywTbj5V3yFPdVH+FGkfHPTdCsYrKTTrwSQsWG+2QsCTnqWzXSeLPDV54QSa3lV7mzuJzc/blTbEjsxxEc5+bj9a5mTwjomrlbu+07dOTkytIw+0Y4CDB4OK+KrUoU6ko4mL36H6JSxDxmHhVwU015/1ozsPCvxGh+IBuktES0KFVknuo0jILAkHeCcfd6130KeBViQXGn+IpZgoEjxMCjN3KnPQnpXj2n+HdL0u1vbWztVt4L3b54LMwt8dA2T71abxJ4t08Jbx608cKKFiXyU+4OFxx0wK5f3ab9kl/29r/Wp1Ro1eRe0evXl01/4ax3fiG/03REuNS0kP9gjiLG0vCJJ12gszbCeAccGvPD+0VpRCKbC6Kp90G2jwv0G7j8Ks7Lq8kubnV5Dd3t3CbafK7GWLGATjtisVfh/4ZHl/wDEsSTZ0Ilf/S/Zfm4xVQ+rNt1U/lt5kVqOJaXsmvnv5FjwtrUHiXXm1SGC5gO+QgSrsyGBPAB6c1zEvgbWdbn/ALUsTCsJfylMm7lgenAIP0rrtKElpqMVtp2nzXEsassVnEcvtAxgZ9B/KvWdE8D3ei+F7bTmvFmkt77+0CixkEj723GevbNfQ8PTq0cTKvRVklZHzXFuYwwuFp0ZTXtG/wAOrPG/hLp19pPxG1Wy1JFS7ie2EiqpUAnkcEA9CO1d3oP/ACcv4W+l/wD+ipKytP1WTW/j54n1CWzlsnmlsiYJTlkxGo5P4ZrV0H/k5fwt9L//ANFSV6FWbnOU5btnkU5KUU07n1PRRRWZYUUUUAFFFFABXhv7Xn/JPdG/7D1t/wCgS17lXhv7Xn/JPdG/7D1t/wCgS0AcF8Rf+SXv/wBcLn+td78Lcf8ACtvDR3HA02DL90+XtXBfEX/kl7/9cLn+tdp8MT/xbnw0P+odD/6DXThnZs+c4kV6MPX9B3xT0LUPEHhf7Hp0HmXC3EcxiDBRsXOWyTivH9O1FSijdvhbhWOf3Rz95R619ByL5iMjE4ZSpwexGK8D8S6ND4b8RXWk2izfY4UQxvLyWLKCRuwAeteVnmH5rVl6H0HAGZ2U8DL/ABL8nf8AC3zLFzY3WpwfY7Eubm4G232nabs+rE9PxqO1f4ZGMxa98S9VstQgPlSwDT5JBGwHzKGCkHDZH4VQFxILaW3DFVlABYEhl/3T2rQh8W63FEkUemaHIkahAz2YZiAMZJ7n1rwsPNU780VL52Pv8ZTrVLexly/K5Ha2kUsp1fTdYu9S0WceRBeSqUM8o+9GVPIHbJGKlu7r7MCgULOePLHS2P8AsH3qo+r3l1dy3k6W8cssflGKBNsSgd1XoG96o3EkixO0YLy4+UYySfp3rKa553St5G9HmhTSm7vqzr/hbpl7qHjGDV4IBPaWolhndmA2uyHAweT1617ZxtzuO3pv7k/3fpXIeAPD9roWgxS2xnEl+kd1MJGzhygyBwMD2rpCTjqa+2y+j7Cgo9dz8K4nzH+0MfKpHaPur0Xf5tnjNiCPj94oBUIfOs+B2+Ra1NB/5OX8LfS//wDRUlZOmc/HrxP/ANdrP/0Ba1tB/wCTl/C30v8A/wBFSVlU+Jn1GC/3en/hX5H1PRRRUHUFFFFABRRRQAV4b+15/wAk90b/ALD1t/6BLXuVeG/tef8AJPdG/wCw9bf+gS0AcF8Rf+SXv/1wuf612nwx/wCSdeGv+wdD/wCg1xfxF/5Je/8A1wuf61s/DvVNdi8BeHkg0ETRLYRBJPPA3jHXFdGH3Z8/xDFypQt3/Q9BrH8U+GrTxRpptrlQZYtz2zlmAilK4DEDrj0qv/bHiL/oXB/4ECj+2PEX/QuD/wACBXTOKmnGS0PmaEqtCoqtKVpLZ3R49faHqum3N/A9lc3MGnP5dzfxxEQr6MT/AAg+9IuupbKqWUqwpgbwWDbm7mvX4otQuY7uW50RFhkINxphkBj1P0Eh7beoqjb/AA90268ybQPC1jr0Mjlp2IEf2KU9YBk/MFBHPvXz1fJU5e67LzP1DAcac9H95Tcprflt9+/5HlflS6rNKdG066vBFH5kkduDIY0HV2x0HvXe/DfwTGyW3iLUcSSNtms4/mR7YgsDu7Nnit/S9D07SreW28LJE0QVi+rQJ5b36kndaup6LnAz7VLb6hrlrCkEHhhIokGFRbgAKPSuvBZXGi1OerPH4i4qqYqm8NhfdT3d1fzX+dvTY6Sg9K5/+2PEX/QuD/wIFB1jxF/0Lg/8CBXsHwXspeX3o820z/kvXif/AK7Wf/oC1r6D/wAnL+Fvpf8A/oqSsHw7NcT/ABv8RyXVv9mmaW03Rbt235R3re0H/k5fwt9L/wD9FSV50/iZ+hYNWw9NeS/I+p6KKKk6QooooAKKKKACvD/2uY3k+HujhEZiNdtidozgbJa9wqG8tIr+0ntJwTFPG0bgHBKsMHn6GgD5l8U6Jd+Ifhw9vYeU7iG4+84A5JArlNB8U/E7w9otjpFtpPh14LKBYI2kZyxVRgE4YDNdl4s8Ia/8FNQc+GdMvdV8PXhEVlZWFs91cWu0BnMrEdCzNjn27Vg/8LP8bf8AQh+Lv/BQ3+FVGTjsYV8NSrpKrG9iL/hYPxV/6A3hn85P/i6P+Fg/FX/oDeGfzk/+LqX/AIWf42/6EPxd/wCChv8ACj/hZ/jb/oQ/F3/gob/Cq9rPuc/9l4T/AJ9oi/4WD8Vf+gN4Z/76k/8Ai6zb3xN8U7uYSRWmj2Qx8yWk8kasc9SA3J961/8AhZ/jb/oQ/F3/AIKG/wAKP+Fn+Nv+hD8Xf+Chv8KXtJdyoZdhoO8YJEEfjz4owoEj0Pwuijsu8D9Gp3/Cwfir/wBAbwz+cn/xdS/8LP8AG3/Qh+Lv/BQ3+FH/AAs/xt/0Ifi7/wAFDf4U/az7k/2Xhf8An2iL/hYPxV/6A3hn85P/AIuj/hYPxV/6A3hn85P/AIupf+Fn+Nv+hD8Xf+Chv8KP+Fn+Nv8AoQ/F3/gob/Cj2s+4f2XhP+faIPh9ofibUvHereJtbt7CCS6aCSRbeQ7Rt44ByegHetfw8pf9pXww6Asq/bwzLyB+6k6ntVS28XeO/Fk6aDB4T8QabLqLC2S8vdLZYIC3G+Q7eFHevfvhd8NrP4d6PIi4fVNQ2T6nMkjNHNcBcMyA/dUknAwKzbudsIqEVGOyO0ooooKCiiigAooooAKKKKACjFFFABijFFFABijFFFABijFFFABijFFFABiiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/9k=", "ew": "data:image/jpeg;base64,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"}, {
  jt: hcHelmet('#BFE3C6','#2E8B57','#EAF6EC'),
  fa: hcHelmet('#5B3FA0','#2A1E66','#ECE6F7'),
  mm: hcHelmet('#E04141','#8E1D1D','#FBE7E7'),
  wg: hcHelmet('#C23FA6','#7A1E67','#F8E5F3'),
  rm2: hcInitials('TM','#6B6B6B','#fff')
});
const TEAM_CODES = {ew:'DSN',wy:'AZZ',of:'BEN',rm:'OJ',sk:'KEIM',mh:'BD',jt:'TUL',mm:'MOO',fa:'TPB',fm:'BBB',bc:'CAM',wg:'WRU',rm2:'MET'};
// Circular team icon; falls back to initials if an owner has no image.
function teamIcon(id, size, cls){
  const src = TEAM_ICONS[id] || hcInitials('?','#999','#fff');
  return '<img class="hc-ico '+(cls||'')+'" src="'+src+'" width="'+size+'" height="'+size+'" alt="" loading="lazy">';
}
function homeHistoryStories(){
  const out = [];
  const add = (fn)=>{ try{ const r = fn(); if(r) out.push(r); }catch(e){} };
  const G = allGames().filter(g=>g.sA>0||g.sB>0);
  const fmt = n=>Number(n).toFixed(1);
  const fmt2 = n=>Number(n).toFixed(2);
  const nm = o=>currentTeamName(o);
  const ord = g=>`${g.playoff?'a playoff game':'Week '+g.week}, ${g.year}`;
  add(()=>{ const t = bestTradeTrophies()[0]; if(!t) return null;
    return {tag:'Trades', owner:t.owner, href:'#/transactions/trades',
      head:`${currentTeamName(t.owner)} Pulls Off the Best Trade in League History`,
      deck:`${t.detail}. No other deal has paid off more for the side that made it.`}; });
  add(()=>{ const t = worstTradeTrophies()[0]; if(!t) return null;
    return {tag:'Trades', owner:t.owner, href:'#/transactions/trades', tone:'bad',
      head:`${currentTeamName(t.owner)} Owns the Worst Trade the League Has Seen`,
      deck:`${t.detail}. The deal is still the lowest mark on the board.`}; });
  add(()=>{ let best=null; G.forEach(g=>{ [[nm(g.oA),g.sA,g.oA,nm(g.oB)],[nm(g.oB),g.sB,g.oB,nm(g.oA)]].forEach(([tm,sc,ow,opp])=>{ if(!best||sc>best.sc) best={tm,sc,ow,opp,g}; }); });
    return best && {tag:'Records', owner:best.ow, href:'#/history/records-and-awards',
      head:`${best.tm} Sets the Scoring Mark at ${fmt(best.sc)}`,
      deck:`The league-record single-game score came in ${ord(best.g)}, against ${best.opp}.`}; });
  add(()=>{ let best=null; G.forEach(g=>{ const d=Math.abs(g.sA-g.sB); if(!best||d>best.d) best={d,g}; });
    if(!best) return null; const g=best.g, aw=g.sA>g.sB; const w=nm(aw?g.oA:g.oB), l=nm(aw?g.oB:g.oA);
    return {tag:'Records', owner:aw?g.oA:g.oB, href:'#/history/records-and-awards',
      head:`${w} Beats ${l} by ${fmt(best.d)}, the Biggest Blowout on File`,
      deck:`Final score ${fmt(Math.max(g.sA,g.sB))} to ${fmt(Math.min(g.sA,g.sB))}, ${ord(g)}.`}; });
  add(()=>{ let best=null; G.forEach(g=>{ const d=Math.abs(g.sA-g.sB); if(d>0 && (!best||d<best.d)) best={d,g}; });
    if(!best) return null; const g=best.g, aw=g.sA>g.sB; const w=nm(aw?g.oA:g.oB), l=nm(aw?g.oB:g.oA);
    return {tag:'Records', owner:aw?g.oA:g.oB, href:'#/history/records-and-awards',
      head:`${w} Escapes ${l} by ${fmt2(best.d)} in the Closest Game Ever`,
      deck:`${fmt2(Math.max(g.sA,g.sB))} to ${fmt2(Math.min(g.sA,g.sB))}, ${ord(g)}.`}; });
  add(()=>{ const st = allStreaks().filter(x=>x.type==='win').sort((a,b)=>b.len-a.len)[0]; if(!st) return null;
    return {tag:'Streaks', owner:ownerForTeam(st.year,st.team), href:'#/analytics',
      head:`${nm(ownerForTeam(st.year,st.team))} Wins ${st.len} Straight, the Longest Run in League History`,
      deck:`The streak ran from Week ${st.startWeek} to Week ${st.endWeek} of ${st.year}.`}; });
  add(()=>{ const st = allStreaks().filter(x=>x.type==='loss').sort((a,b)=>b.len-a.len)[0]; if(!st) return null;
    return {tag:'Streaks', owner:ownerForTeam(st.year,st.team), href:'#/analytics', tone:'bad',
      head:`${nm(ownerForTeam(st.year,st.team))} Drops ${st.len} in a Row to Set the Losing-Streak Record`,
      deck:`Weeks ${st.startWeek} through ${st.endWeek} of ${st.year}, with no wins in between.`}; });
  add(()=>{ const sc = scoringTitleChampions()[0]; if(!sc) return null;
    return {tag:'Scoring', owner:sc.owner, href:'#/history/records-and-awards',
      head:`${currentTeamName(sc.owner)} Led the League in Scoring in ${sc.year}`,
      deck:`${sc.detail} for the season, the most of any team.`}; });
  add(()=>{ const t = computeTopWeekFaced(); const rows = t.owners.map(o=>({o,n:t.counts[o].all})).sort((a,b)=>b.n-a.n);
    if(!rows[0]||!rows[0].n) return null;
    return {tag:'Analytics', owner:rows[0].o, href:'#/analytics',
      head:`${currentTeamName(rows[0].o)} Has Run Into More Top Weeks Than Anyone`,
      deck:`${rows[0].n} opponents have posted a top-3 week of their season against this team.`}; });
  add(()=>{ const tally = {}; TROPHY_TYPES.forEach(tt=>{ let list=[]; try{ list = tt.getAll(); }catch(e){} list.forEach(x=>{ if(['worst','worsttrade'].includes(tt.key)) return; tally[x.owner]=(tally[x.owner]||0)+1; }); });
    const top = Object.entries(tally).filter(([o])=>o!=='rm2').sort((a,b)=>b[1]-a[1])[0]; if(!top) return null;
    return {tag:'Trophy case', owner:top[0], href:'#/history/records-and-awards',
      head:`${currentTeamName(top[0])} Has the Fullest Trophy Case in the League`,
      deck:`${top[1]} trophies on the shelf, not counting the dubious ones.`}; });
  add(()=>{ const ids=allOwnerIdsSorted().filter(i=>i!=='rm2'); let best=null;
    for(let i=0;i<ids.length;i++) for(let j=i+1;j<ids.length;j++){ const h=h2hRecord(ids[i],ids[j]); const n=h.aWins+h.bWins; if(n<5) continue;
      const lead=Math.abs(h.aWins-h.bWins); if(!best||lead>best.lead) best={lead,h,a:ids[i],b:ids[j],n}; }
    if(!best) return null; const aw=best.h.aWins>=best.h.bWins; const w=aw?best.a:best.b, l=aw?best.b:best.a; const wn=Math.max(best.h.aWins,best.h.bWins), ln=Math.min(best.h.aWins,best.h.bWins);
    return {tag:'Rivalry', owner:w, href:'#/rivalries',
      head:`${currentTeamName(w)} Owns ${currentTeamName(l)} in the League's Most Lopsided Series`, deck:`${wn}-${ln} over ${best.n} meetings.`}; });
  return out;
}
function homeSeasonStories(){
  const out = [];
  const add = (fn)=>{ try{ const r = fn(); if(r) out.push(r); }catch(e){} };
  const L = currentSeasonInProgressYear() || Math.max(...Object.keys(MATCHUPS).map(Number));
  const reg = (MATCHUPS[L]||[]).filter(w=>!w.playoff);
  if(!reg.length) return out;
  const played = Math.max(...reg.map(w=>w.w));
  const nm = o=>currentTeamName(o);
  const st = computeCurrentStandings(L).filter(r=>r.owner!=='rm2');
  const fmt = n=>Number(n).toFixed(1), fmt2 = n=>Number(n).toFixed(2);
  const tag = t=>`${L} \u00B7 ${t}`;
  const games = [];
  reg.forEach(wk=>wk.g.forEach(([tA,sA,tB,sB])=>games.push({w:wk.w,oA:ownerForTeam(L,tA),oB:ownerForTeam(L,tB),sA,sB})));
  const ng = games.filter(g=>g.sA>0||g.sB>0);
  add(()=>{ if(st.length<2) return null; const a=st[0], b=st[1], lead=a.w-b.w;
    return {tag:tag('Standings'), owner:a.owner, href:'#/current-season',
      head:`${nm(a.owner)} Leads the League at ${a.w}\u2011${a.l}`,
      deck: lead>0 ? `${lead} ${lead===1?'game':'games'} clear of ${nm(b.owner)} after Week ${played}.` : `Level with ${nm(b.owner)} on wins, ahead on points, after Week ${played}.`}; });
  add(()=>{ const t=[...st].sort((a,b)=>b.pf-a.pf)[0];
    return {tag:tag('Scoring'), owner:t.owner, href:'#/current-season',
      head:`${nm(t.owner)} Is Putting Up the Most Points in ${L}`,
      deck:`${fmt(t.pf)} through Week ${played}, ${fmt(t.pf/t.games)} a game.`}; });
  add(()=>{ const a=currentActiveStreaks(L); const e=Object.entries(a).filter(([,v])=>v.win).sort((x,y)=>y[1].len-x[1].len)[0];
    if(!e||e[1].len<2) return null;
    return {tag:tag('Streaks'), owner:e[0], href:'#/current-season',
      head:`${nm(e[0])} Has Won ${e[1].len} Straight`, deck:`The longest active winning streak in the league.`}; });
  add(()=>{ const a=currentActiveStreaks(L); const e=Object.entries(a).filter(([,v])=>!v.win).sort((x,y)=>y[1].len-x[1].len)[0];
    if(!e||e[1].len<2) return null;
    return {tag:tag('Streaks'), owner:e[0], href:'#/current-season', tone:'bad',
      head:`${nm(e[0])} Has Lost ${e[1].len} in a Row`, deck:`The longest active losing streak in the league.`}; });
  add(()=>{ let b=null; ng.forEach(g=>[[g.oA,g.sA,g.oB],[g.oB,g.sB,g.oA]].forEach(([o,sc,opp])=>{ if(!b||sc>b.sc) b={o,sc,opp,w:g.w}; }));
    return b && {tag:tag('Top score'), owner:b.o, href:'#/current-season',
      head:`${nm(b.o)} Posts ${fmt(b.sc)}, the Best Score of ${L} So Far`, deck:`It came in Week ${b.w}, against ${nm(b.opp)}.`}; });
  add(()=>{ let best=null; ng.forEach(g=>{ const d=Math.abs(g.sA-g.sB); if(!best||d>best.d) best={d,g}; });
    if(!best) return null; const g=best.g, aw=g.sA>g.sB;
    return {tag:tag('Blowout'), owner:aw?g.oA:g.oB, href:'#/current-season',
      head:`${nm(aw?g.oA:g.oB)} Beats ${nm(aw?g.oB:g.oA)} by ${fmt(best.d)}`, deck:`The biggest margin of ${L}, ${fmt(Math.max(g.sA,g.sB))} to ${fmt(Math.min(g.sA,g.sB))} in Week ${g.w}.`}; });
  add(()=>{ let best=null; ng.forEach(g=>{ const d=Math.abs(g.sA-g.sB); if(d>0&&(!best||d<best.d)) best={d,g}; });
    if(!best) return null; const g=best.g, aw=g.sA>g.sB;
    return {tag:tag('Close call'), owner:aw?g.oA:g.oB, href:'#/current-season',
      head:`${nm(aw?g.oA:g.oB)} Edges ${nm(aw?g.oB:g.oA)} by ${fmt2(best.d)}`, deck:`The closest game of ${L}, ${fmt2(Math.max(g.sA,g.sB))} to ${fmt2(Math.min(g.sA,g.sB))} in Week ${g.w}.`}; });
  add(()=>{ let best=null; const P=PLAYER_SCORES[L]||{};
    Object.entries(P).forEach(([wk,teams])=>Object.entries(teams).forEach(([team,arr])=>arr.forEach(p=>{
      if(p.bench||p.pts==null||!['QB','RB','WR','TE'].includes(p.pos)) return;
      if(!best||p.pts>best.pts) best={...p,wk:+wk,team}; })));
    if(!best) return null; const o=ownerForTeam(L,best.team); if(!o) return null;
    return {tag:tag('Player of the year'), owner:o, href:'#/current-season',
      head:`${best.name} Goes for ${fmt(best.pts)} in Week ${best.wk}`, deck:`The biggest single-player week of ${L}, started by ${nm(o)}.`}; });
  add(()=>{ if(st.length<=CURRENT_SEASON_PLAYOFF_SPOTS) return null;
    const order = playoffPictureFor(st).order; const out1 = order[CURRENT_SEASON_PLAYOFF_SPOTS], last = order[CURRENT_SEASON_PLAYOFF_SPOTS-1];
    const r1 = st.find(x=>x.owner===out1), r2 = st.find(x=>x.owner===last); const gap = r2.w-r1.w;
    return {tag:tag('Playoff race'), owner:out1, href:'#/current-season',
      head:`${nm(out1)} Sits First Out of the Playoffs at ${r1.w}\u2011${r1.l}`,
      deck: gap>0 ? `${gap} ${gap===1?'game':'games'} behind ${nm(last)} for the final spot.` : `Level on wins with ${nm(last)}, who holds the final spot.`}; });
  add(()=>{ const t=st[st.length-1]; const left = (typeof FULL_SCHEDULE!=='undefined' && FULL_SCHEDULE[L]) ? Math.max(0, Object.keys(FULL_SCHEDULE[L]).length-played) : null;
    return {tag:tag('Basement'), owner:t.owner, href:'#/current-season', tone:'bad',
      head:`${nm(t.owner)} Is Stuck at the Bottom at ${t.w}\u2011${t.l}`, deck: left? `${left} ${left===1?'week':'weeks'} left to climb out.` : `The worst record in the league after Week ${played}.`}; });
  add(()=>{ const c=commissionersCupStandings(L).standings[0]; if(!c) return null;
    return {tag:tag("Commissioner's Cup"), owner:c.owner, href:'#/history/records-and-awards',
      head:`${nm(c.owner)} Leads the Commissioner's Cup Race`, deck:`${fmt(c.points)} points through Week ${played}.`}; });
  add(()=>{ const P=PLAYER_SCORES[L]||{}; const tot={};
    Object.values(P).forEach(teams=>Object.entries(teams).forEach(([team,arr])=>arr.forEach(p=>{
      if(p.bench||p.pts==null||!['QB','RB','WR','TE'].includes(p.pos)) return;
      const k=p.name+'|'+p.pos; (tot[k]=tot[k]||{name:p.name,pos:p.pos,pts:0,n:0,team}); tot[k].pts+=p.pts; tot[k].n++; tot[k].team=team; })));
    const top=Object.values(tot).sort((a,b)=>b.pts-a.pts)[0]; if(!top) return null; const o=ownerForTeam(L,top.team); if(!o) return null;
    return {tag:tag('Player milestone'), owner:o, href:'#/current-season',
      head:`${top.name} Leads All Started Players With ${fmt(top.pts)} Points`, deck:`${top.pos} for ${nm(o)}, ${top.n} starts in ${L} and ${fmt(top.pts/top.n)} a start.`}; });
  add(()=>{ const nx=(typeof FULL_SCHEDULE!=='undefined'?FULL_SCHEDULE[L]:null)||[]; const wk=nx.find(x=>x.w===played+1); if(!wk) return null;
    const rec={}; st.forEach(r=>{ rec[r.owner]=r; });
    let best=null; wk.g.forEach(([a,b])=>{ const oa=ownerForTeam(L,a), ob=ownerForTeam(L,b); if(!rec[oa]||!rec[ob]) return;
      const sc=rec[oa].w+rec[ob].w-Math.abs(rec[oa].w-rec[ob].w)*0.75; if(!best||sc>best.sc) best={oa,ob,sc}; });
    if(!best) return null; const A=rec[best.oA||best.oa], B=rec[best.ob]; const h=h2hRecord(best.oa,best.ob);
    return {tag:tag('Matchup of the week'), owner:best.oa, href:'#/current-season',
      head:`${nm(best.oa)} (${A.w}-${A.l}) Meets ${nm(best.ob)} (${B.w}-${B.l}) in Week ${played+1}`,
      deck: (h.aWins+h.bWins) ? `The series stands ${h.aWins}-${h.bWins} in favor of ${h.aWins>=h.bWins?nm(best.oa):nm(best.ob)}${h.aWins===h.bWins?' (tied)':''}.`.replace(`${h.aWins}-${h.bWins} in favor of ${h.aWins>=h.bWins?nm(best.oa):nm(best.ob)}`, h.aWins>=h.bWins?`${h.aWins}-${h.bWins} for ${nm(best.oa)}`:`${h.bWins}-${h.aWins} for ${nm(best.ob)}`) : 'The two have not met before.'}; });
  return out;
}
function homeCoverSlides(){
  const em = window._eventMode || {};
  if(em.mode==="offseason"){ const o = offseasonSlides(); if(o.length) return o; }
  const S = homeSeasonStories(), H = homeHistoryStories();
  const byTag = k=>S.find(x=>x.tag.includes(k));
  const first = [byTag('Standings'), byTag('Matchup of the week'), byTag('Player of the year')||byTag('Player milestone'), byTag('Streaks')].filter(Boolean);
  const rest = S.filter(x=>!first.includes(x));
  while(first.length<4 && rest.length) first.push(rest.shift());
  const day = Math.floor(Date.now()/86400000);
  if(H.length) first.push(H[day % H.length]);
  if(em.mode==="champ") return [champSlide()].concat(first).slice(0,5);
  return first.slice(0,5);
}
function homeStories(){
  const S = homeSeasonStories(), H = homeHistoryStories(), out = [];
  const pattern = ['s','s','h','s','s','h','s','s','h','s','h','s','h','s','h'];
  let si=0, hi=0;
  pattern.forEach(p=>{ const x = p==='s' ? S[si++] : H[hi++]; if(x) out.push(x); });
  while(si<S.length) out.push(S[si++]);
  while(hi<H.length) out.push(H[hi++]);
  return out;
}
function homeStoryHtml(s){
  return `<a class="hc-story${s.tone==='bad'?' bad':''}" href="${s.href}">
    ${teamIcon(s.owner,84)}
    <div><div class="hc-stag">${s.tag}</div><div class="hc-shead">${s.head}</div><div class="hc-sdeck">${s.deck}</div></div>
  </a>`;
}
function homeRecentScores(){
  const L = currentSeasonInProgressYear() || Math.max(...Object.keys(MATCHUPS).map(Number));
  const wks = (MATCHUPS[L]||[]).filter(w=>w.g.some(g=>g[1]>0||g[3]>0)).sort((a,b)=>a.w-b.w);
  const wk = wks[wks.length-1];
  return wk ? {year:L, week:wk.w, playoff:wk.playoff||null, games:wk.g.map(([tA,sA,tB,sB])=>({oA:ownerForTeam(L,tA),sA,oB:ownerForTeam(L,tB),sB}))} : null;
}
function pageHome(){
  const champs = CHAMPIONS.slice().sort((a,b)=>b.year-a.year);
  const latest = champs[0];
  const latestTeam = SEASONS[latest.year].find(x=>x.owner===latest.owner);
  const slides = homeCoverSlides();
  const rs = homeRecentScores();
  const code = id => TEAM_CODES[id] || String(id||'?').toUpperCase();
  return `
    <div class="hc">
      ${(window._eventMode&&window._eventMode.mode==="offseason") ? offseasonStripHtml() : rs ? `<div class="hc-strip"><div class="hc-strip-in">
        <div class="hc-sel">${rs.playoff||('Week '+rs.week)}<small>${rs.year}</small></div>
        ${rs.games.map(g=>{ const aw=g.sA>g.sB, bw=g.sB>g.sA; return `<div class="hc-gm">
          <div class="hc-tm${aw?' win':''}">${teamIcon(g.oA,38)}<span class="hc-nm">${currentTeamName(g.oA)}</span></div>
          <div class="hc-mid"><span class="${aw?'w':''}">${g.sA.toFixed(1)}</span><i>FINAL</i><span class="${bw?'w':''}">${g.sB.toFixed(1)}</span></div>
          <div class="hc-tm${bw?' win':''}">${teamIcon(g.oB,38)}<span class="hc-nm">${currentTeamName(g.oB)}</span></div>
        </div>`; }).join("")}
      </div></div>` : ''}
      <div class="hc-pg">
        <div>
          <div class="hc-car" id="hcCar">
            ${slides.map((s,i)=>`<a class="hc-slide${i===0?' on':''}${s.tone==='bad'?' bad':''}${s.owner&&LOC_KEY[s.owner]?' hs':''}" href="${s.href}">
              ${s.owner&&LOC_KEY[s.owner]?`<div class="hc-sketch">${stadSketch(s.owner,i)}</div>`:''}
              <div class="hc-pane">${s.art||teamIcon(s.owner,190)}</div>
              <div class="hc-body"><div class="hc-kick">${s.tag}</div><div class="hc-sh1">${s.head}</div><div class="hc-sd1">${s.deck}</div><span class="hc-read">Read the story &rarr;</span></div>
            </a>`).join("")}
            <div class="hc-ctl"><span class="hc-count" id="hcCount">1 / ${slides.length}</span><button type="button" class="hc-arr" id="hcPrev" aria-label="Previous story">&lsaquo;</button><button type="button" class="hc-arr" id="hcNext" aria-label="Next story">&rsaquo;</button></div>
            <div class="hc-dots" id="hcDots">${slides.map((_,i)=>`<span class="${i===0?'on':''}"></span>`).join("")}</div>
          </div>
          <div class="hc-wall"><div class="hc-sh">Recent Winners</div>
          <div class="hc-shame">
            ${champs.map(c=>{ const t = SEASONS[c.year].find(x=>x.owner===c.owner); return `<div class="hc-sc"><div class="y">${c.year}</div>${teamIcon(c.owner,64)}<div class="t">${t.team}</div><div class="r">league champion</div></div>`; }).join("")}
          </div></div>
        </div>
        <div class="hc-rail">
          <div class="hc-ask" id="askPanel">
            <div class="ask-head"><span>Ask the League</span></div>
            <div id="askLog" class="ask-log"><div class="ask-empty">Ask about anything in league history</div></div>
            <div class="ask-row"><input id="askInput" type="text" placeholder="Ask about anything in league history" autocomplete="off"><button type="button" onclick="askLeagueRun()">Ask</button></div>
          </div>
          ${seasonBannerHtml()}
          ${homeRecapCardHtml()}
        </div>
      </div>
    </div>
  `;
}
function fitHomeCover(){
  const pg = document.querySelector(".hc-pg"); if(!pg) return;
  const rail = pg.querySelector(".hc-rail"), extras = rail ? [...rail.children].filter(c=>c.id!=="askPanel").reverse() : [];
  if(window.innerWidth<=860){ pg.style.height=""; extras.forEach(c=>{ c.style.display=""; }); if(rail) rail.style.overflow=""; return; }
  const top = pg.getBoundingClientRect().top + window.scrollY;
  const f = document.querySelector("footer");
  pg.style.height = Math.max(window.innerHeight - top - (f?f.offsetHeight:0) - 26, 400) + "px";
  // Desktop Home never scrolls: the chatbot keeps its place and the cards under it drop out, last one first, when they do not fit.
  if(rail){ rail.style.overflow = "hidden"; extras.forEach(c=>{ c.style.display=""; });
    const ask = document.getElementById("askPanel");
    for(const c of extras){ if(rail.scrollHeight <= rail.clientHeight + 1) break; c.style.display = "none"; }
  }
}
if(!window._hcFitBound){ window._hcFitBound = true; window.addEventListener("resize",()=>{ if(currentPage==="Home") fitHomeCover(); }); }
function initHomeCarousel(){
  const car = document.getElementById("hcCar"); if(!car) return;
  initAskCard();
  fitHomeCover(); setTimeout(fitHomeCover,150); setTimeout(fitHomeCover,600);
  const slides = [...car.querySelectorAll(".hc-slide")], dots = [...car.querySelectorAll("#hcDots span")];
  if(slides.length<2) return;
  let i = 0, paused = false;
  const show = n=>{ i = (n+slides.length)%slides.length; slides.forEach((s,k)=>s.classList.toggle("on",k===i)); dots.forEach((d,k)=>d.classList.toggle("on",k===i)); const c=document.getElementById("hcCount"); if(c) c.textContent=(i+1)+" / "+slides.length; };
  document.getElementById("hcPrev").onclick = ()=>show(i-1);
  document.getElementById("hcNext").onclick = ()=>show(i+1);
  dots.forEach((d,k)=>{ d.onclick = ()=>show(k); });
  car.addEventListener("mouseenter",()=>{ paused=true; });
  car.addEventListener("mouseleave",()=>{ paused=false; });
  _heroRotateTimer = setInterval(()=>{ if(!paused) show(i+1); }, 7000);
}

