/* ============ INTERACTIONS ============ */

// Generic click-to-sort for any <table class="sortable">. Click a header to sort
// by that column (numeric-aware, extracts the first number in each cell so
// things like "+8", "42-18", ".643", "Rd 3" all sort sensibly); click again to
// reverse. Non-numeric columns (like team names) sort alphabetically.

// League standings: click a header to sort. The default order is the playoff
// seeding (division leaders first) with the dashed playoff line; any other sort
// hides the line (it only means something in seed order). Clicking "#" or
// "Reset" restores the seeded order.
document.addEventListener("click", e=>{
  const th = e.target.closest && e.target.closest("#leagueTable thead th");
  if(!th) return;
  const table = th.closest("table"), tbody = table.querySelector("tbody");
  const ths = Array.from(table.querySelectorAll("thead th"));
  const col = ths.indexOf(th);
  if(!table._seed) table._seed = Array.from(tbody.children);
  const note = document.getElementById("leagueSortNote");
  const reset = ()=>{
    table._seed.forEach(r=>{ r.style.display=""; tbody.appendChild(r); });
    ths.forEach(t=>{ t.classList.remove("sorted-asc","sorted-desc"); t.removeAttribute("data-dir"); });
    if(note) note.innerHTML = "";
  };
  if(col===0){ reset(); return; }
  const dir = th.dataset.dir ? (th.dataset.dir==="desc"?"asc":"desc") : (col===1 ? "asc" : "desc");
  const val = r=>{
    const t = (r.children[col]||{}).textContent || "";
    if(col===1) return t.trim().toLowerCase();
    if(col===2){ const m = t.match(/(\d+)-(\d+)/); return m ? (+m[1])/(((+m[1])+(+m[2]))||1) : -1; }
    const sk = t.trim().match(/^([WL])(\d+)$/);
    if(sk) return sk[1]==="W" ? +sk[2] : -(+sk[2]);
    const rc = t.trim().match(/^(\d+)-(\d+)$/);
    if(rc) return (+rc[1])/(((+rc[1])+(+rc[2]))||1);
    const m = t.replace(/,/g,"").match(/[+-]?\d+\.?\d*/);
    return m ? parseFloat(m[0]) : -Infinity;
  };
  const rows = table._seed.filter(r=>!r.classList.contains("playoff-line-row"));
  rows.sort((a,b)=>{ const x=val(a), y=val(b); const c = typeof x==="string" ? x.localeCompare(y) : x-y; return dir==="asc"?c:-c; });
  table._seed.forEach(r=>{ if(r.classList.contains("playoff-line-row")) r.style.display="none"; });
  rows.forEach(r=>tbody.appendChild(r));
  ths.forEach(t=>{ t.classList.remove("sorted-asc","sorted-desc"); t.removeAttribute("data-dir"); });
  th.dataset.dir = dir; th.classList.add(dir==="asc"?"sorted-asc":"sorted-desc");
  if(note) note.innerHTML = 'Sorted by '+th.textContent.trim()+'; the playoff line is hidden. <a href="javascript:void(0)" onclick="document.querySelector(\'#leagueTable thead th\').click()">Reset to seed order</a>. ';
});

function makeSortable(table){
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");
  if(!thead || !tbody) return;
  // A colspan'd <th> is a group label (like Primetime Performance's
  // Primetime/Non-Primetime/Difference headers), not one real data column --
  // skip those so the remaining th's (one per actual column, including any
  // rowspan'd th like "Team" that only appears in the first header row) line
  // up with the tbody's <td> indices in document order.
  const ths = Array.from(thead.querySelectorAll("th")).filter(th=>th.colSpan<=1);
  function parseVal(v){
    const m = v.replace(/,/g,"").match(/[+-]?(?:\d+\.?\d*|\.\d+)/);
    return m ? parseFloat(m[0]) : null;
  }
  ths.forEach((th, colIdx)=>{
    th.addEventListener("click", ()=>{
      const rows = Array.from(tbody.querySelectorAll("tr"));
      const newDir = th.dataset.sortDir==="asc" ? "desc" : "asc";
      ths.forEach(t=>{ t.removeAttribute("data-sort-dir"); t.classList.remove("sorted-asc","sorted-desc"); });
      th.dataset.sortDir = newDir;
      th.classList.add(newDir==="asc"?"sorted-asc":"sorted-desc");
      function cellText(row){ const c = row.children[colIdx]; return c ? c.textContent.trim() : ""; }
      const isNumeric = rows.slice(0,6).some(r=>parseVal(cellText(r))!==null);
      rows.sort((a,b)=>{
        const va = cellText(a), vb = cellText(b);
        if(isNumeric){
          const na = parseVal(va), nb = parseVal(vb);
          const na2 = na===null?-Infinity:na, nb2 = nb===null?-Infinity:nb;
          return newDir==="asc" ? na2-nb2 : nb2-na2;
        }
        return newDir==="asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      });
      rows.forEach(r=>tbody.appendChild(r));
    });
  });
}

// ---- PNG export (every chart and hand-drawn graphic on the site) ----
function downloadDataUrl(dataUrl, filename){
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function exportCanvasToPng(canvas, filename){
  try{ downloadDataUrl(canvas.toDataURL('image/png'), filename); }catch(e){ /* tainted canvas etc -- nothing to do */ }
}

// Clones an <svg>, resolving every fill/stroke/stop-color/color (including
// ones set via CSS var(), since those only resolve inside the live page)
// to its computed value, then rasterizes the clone onto an offscreen canvas
// at 2x so the downloaded PNG looks right with no dependency on this page's
// stylesheet.
function exportSvgToPng(svg, filename, scale){
  scale = scale || 2;
  const vb = svg.viewBox && svg.viewBox.baseVal;
  const rect = svg.getBoundingClientRect();
  const w = Math.ceil((vb && vb.width) || rect.width || 640);
  const h = Math.ceil((vb && vb.height) || rect.height || 640);

  const clone = svg.cloneNode(true);
  const liveNodes = [svg, ...svg.querySelectorAll('*')];
  const cloneNodes = [clone, ...clone.querySelectorAll('*')];
  liveNodes.forEach((liveEl, i)=>{
    const cloneEl = cloneNodes[i];
    if(!cloneEl || !cloneEl.setAttribute) return;
    const cs = getComputedStyle(liveEl);
    ['fill','stroke','stop-color','color'].forEach(prop=>{
      const v = cs.getPropertyValue(prop);
      if(v) cloneEl.setAttribute(prop, v);
    });
  });
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if(!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const bgColor = (getComputedStyle(document.documentElement).getPropertyValue('--panel') || '#ffffff').trim() || '#ffffff';
  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w*scale;
    canvas.height = h*scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(scale,scale);
    ctx.drawImage(img, 0, 0, w, h);
    downloadDataUrl(canvas.toDataURL('image/png'), filename);
  };
  img.src = svgUrl;
}

// Best-effort filename: walk backward through siblings/ancestors for the
// nearest section-title text.
function guessGraphicName(el){
  let node = el;
  let hops = 0;
  while(node && hops<12){
    let sib = node.previousElementSibling;
    while(sib){
      if(sib.classList && sib.classList.contains('section-title')){
        return sib.textContent.trim().replace(/\s+/g,'-').replace(/[^\w-]/g,'').toLowerCase() || 'wofford-league-graphic';
      }
      sib = sib.previousElementSibling;
    }
    node = node.parentElement;
    hops++;
  }
  return 'wofford-league-graphic';
}

function makePngButton(onClick){
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'png-export-btn no-print';
  btn.title = 'Download PNG';
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 20h16"/></svg>PNG';
  btn.addEventListener('click', e=>{ e.stopPropagation(); onClick(); });
  return btn;
}

// Adds a small "PNG" button to every chart (Chart.js canvases) and every
// hand-drawn SVG graphic on the site. Safe to call repeatedly (skips
// anything that already has a button) so it's re-run after any partial
// re-render that swaps in a fresh chart or graphic.
function wirePngDownloads(){
  document.querySelectorAll('.chart-wrap').forEach(wrap=>{
    const canvas = wrap.querySelector('canvas');
    if(!canvas || !canvas.id || !_chartInstances[canvas.id] || canvas.offsetParent===null) return;
    if(wrap.querySelector('.png-export-btn')) return;
    wrap.appendChild(makePngButton(()=>exportCanvasToPng(canvas, guessGraphicName(wrap)+'.png')));
  });
  document.querySelectorAll('.rivalry-network-svg, .bump-svg, .franchise-timeline-svg, .trade-network-svg').forEach(svg=>{
    const host = svg.parentElement;
    if(!host || svg.offsetParent===null || host.querySelector('.png-export-btn')) return;
    if(getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.appendChild(makePngButton(()=>exportSvgToPng(svg, guessGraphicName(host)+'.png')));
  });
}

function attachPageHandlers(){
  if(_heroRotateTimer){ clearInterval(_heroRotateTimer); _heroRotateTimer = null; }
  if(currentPage === "Home") initHeroTeamRotation();
  if(currentPage === "Rivalries") setupRivalryNetworkClicks();

  document.querySelectorAll("table.sortable").forEach(makeSortable);
  try{ applyGlossaryTips(); }catch(e){}

  document.querySelectorAll(".season-head").forEach(head=>{
    head.addEventListener("click",()=>{
      const body = document.getElementById("season-"+head.dataset.year);
      body.classList.toggle("open");
      const glyph = head.querySelector(".expand-glyph");
      if(glyph) glyph.style.transform = body.classList.contains("open") ? "rotate(180deg)" : "rotate(0deg)";
    });
  });

  const stdBtn = document.getElementById("stdViewBtn");
  const extBtn = document.getElementById("extViewBtn");
  const stTable = document.getElementById("standingsTable");
  if(stdBtn && extBtn && stTable){
    stdBtn.addEventListener("click", ()=>{ stTable.classList.remove("extended"); stdBtn.classList.add("active"); extBtn.classList.remove("active"); });
    extBtn.addEventListener("click", ()=>{ stTable.classList.add("extended"); extBtn.classList.add("active"); stdBtn.classList.remove("active"); });
  }

  const recToggle = document.getElementById("recScopeToggle");
  if(recToggle && stTable){
    recToggle.addEventListener("click", e=>{
      const btn = e.target.closest("[data-scope]"); if(!btn) return;
      recToggle.querySelectorAll(".toggle-btn").forEach(b=>b.classList.toggle("active", b===btn));
      stTable.classList.toggle("scope-pl", btn.dataset.scope==="pl");
      const key = btn.dataset.scope==="all" ? "data-all" : btn.dataset.scope==="pl" ? "data-pl" : "data-reg";
      stTable.querySelectorAll("td[data-reg]").forEach(td=>{ td.innerHTML = td.getAttribute(key); });
    });
  }

  wireDraftYearCard();

  const draftYearSelect = document.getElementById('draftYearSelect');
  if(draftYearSelect){
    draftYearSelect.addEventListener('change', ()=>{
      const wrap = document.getElementById('draftYearWrap');
      if(wrap){
        wrap.innerHTML = renderDraftYearHtml(+draftYearSelect.value);
        wireDraftYearCard();
      }
    });
  }

  const cupHistoryYearSelect = document.getElementById('cupHistoryYearSelect');
  if(cupHistoryYearSelect){
    cupHistoryYearSelect.addEventListener('change', ()=>{
      const wrap = document.getElementById('cupHistoryYearWrap');
      if(wrap) wrap.innerHTML = renderCommissionersCupTabHtml(+cupHistoryYearSelect.value);
    });
  }

  document.querySelectorAll(".phase-toggle").forEach(toggle=>{
    toggle.addEventListener("click", ()=>{
      const target = document.getElementById(toggle.dataset.target);
      if(!target) return;
      const isOpen = target.style.display === "block";
      target.style.display = isOpen ? "none" : "block";
      toggle.innerHTML = isOpen ? toggle.dataset.showLabel : "Hide <span class=\"expand-glyph\" style=\"transform:rotate(180deg)\">&#9662;</span>";
    });
  });

  const reportViewBtn = document.getElementById("reportViewBtn");
  const cardViewBtn = document.getElementById("cardViewBtn");
  const reportView = document.getElementById("reportView");
  const cardView = document.getElementById("cardView");
  if(reportViewBtn && cardViewBtn && reportView && cardView){
    reportViewBtn.addEventListener("click", ()=>{ reportView.style.display="block"; cardView.style.display="none"; reportViewBtn.classList.add("active"); cardViewBtn.classList.remove("active"); });
    cardViewBtn.addEventListener("click", ()=>{ reportView.style.display="none"; cardView.style.display="block"; cardViewBtn.classList.add("active"); reportViewBtn.classList.remove("active"); });
  }

  const exportReportBtn = document.getElementById("exportReportBtn");
  if(exportReportBtn) exportReportBtn.addEventListener("click", ()=>window.print());

  const ownerA = document.getElementById("ownerA");
  const ownerB = document.getElementById("ownerB");
  if(ownerA && ownerB){
    ownerA.addEventListener("change",renderH2HResult);
    ownerB.addEventListener("change",renderH2HResult);
    renderH2HResult();
  }
  const firstSeason = document.querySelector(".season-body");
  if(firstSeason) firstSeason.classList.add("open");

  const hubOwner = document.getElementById("hubOwner");
  if(hubOwner){
    hubOwner.addEventListener("change",()=>{
      document.getElementById("app").innerHTML = pageTeamHub(hubOwner.value);
      attachPageHandlers();
      _hubOwnerId = hubOwner.value;
      wrapBareTables();
      syncRouteHash();
    });
  }

  const percentileScopeSelect = document.getElementById("percentileScopeSelect");
  if(percentileScopeSelect){
    percentileScopeSelect.addEventListener("change", ()=>{
      const scope = percentileScopeSelect.value;
      const owner = percentileScopeSelect.dataset.owner;
      const rows = buildTeamPercentiles(owner, scope);
      const container = document.getElementById("percentileChartContainer");
      if(container) container.innerHTML = rows ? renderPercentileChart(rows) : '<p class="note">No data for this scope yet.</p>';
      const sub = document.getElementById("percentileScopeSub");
      if(sub) sub.textContent = `vs. the rest of the league, ${scope==="career"?"career":scope}`;
    });
  }

  mountLuckChart();
  mountPlayoffExtras();

  // Analytics page: one shared Single Season / Multiple Seasons picker (top
  // of the page, Fangraphs-style) drives the Charts section, the Scoring &
  // Luck table, Stats Lab, and the Strength of Schedule table below it.
  // Single-season and range pickers are mutually exclusive -- changing one
  // clears the other, so there's never ambiguity about which is "live".
  const analyticsYearSingle = document.getElementById('analyticsYearSingle');
  if(analyticsYearSingle){
    const analyticsYearFrom = document.getElementById('analyticsYearFrom');
    const analyticsYearTo = document.getElementById('analyticsYearTo');
    const allAnalyticsYears = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b);

    const getAnalyticsYears = ()=>{
      if(analyticsYearFrom.value || analyticsYearTo.value){
        // One end left blank means "from there to the edge" instead of silently falling back to the latest year.
        const a = analyticsYearFrom.value ? +analyticsYearFrom.value : allAnalyticsYears[0], z = analyticsYearTo.value ? +analyticsYearTo.value : allAnalyticsYears[allAnalyticsYears.length-1];
        const lo = Math.min(a, z), hi = Math.max(a, z);
        return allAnalyticsYears.filter(y=>y>=lo && y<=hi);
      }
      if(analyticsYearSingle.value==="career") return allAnalyticsYears;
      return [+analyticsYearSingle.value || Math.max(...allAnalyticsYears)];
    };

    const analyticsChartType = document.getElementById('analyticsChartType');
    const radarControls = document.getElementById('analyticsRadarControls');
    const radarTeam = document.getElementById('radarTeam');
    const radarTeam2 = document.getElementById('radarTeam2');
    const noteEl = document.getElementById('analyticsChartNote');
    const powerAnimControls = document.getElementById('powerAnimControls');
    const powerPlayBtn = document.getElementById('powerPlayBtn');
    const chartWrapMain = document.getElementById('chartWrapMain');
    const powerBumpWrap = document.getElementById('powerBumpWrap');
    const yearBadgeText = years => years.length>1 ? `${years[0]}–${years[years.length-1]}` : `${years[0]}`;
    const analyticsChartYearBadge = document.getElementById('analyticsChartYearBadge');
    const updateAnalyticsChart = ()=>{
      stopPowerRankingsAnim();
      const type = analyticsChartType.value;
      const years = getAnalyticsYears();
      const year = years[years.length-1]; // most recent year in a range, for chart types that need exactly one
      // The badge names what is actually plotted: a few charts show one season only, one ignores the picker, and one needs a finished season.
      const oneSeasonOnly = type==="standings" || type==="power" || type==="allplaywin";
      let badge = `Showing: ${yearBadgeText(years)}`;
      if(type==="pfpa") badge = `Showing: All-time (${yearBadgeText(allAnalyticsYears)}), not set by the season picker`;
      else if(oneSeasonOnly && years.length>1) badge = `Showing: ${year} (latest of ${yearBadgeText(years)})`;
      else if(type==="draftpos"){ const fin = years.filter(y=>SEASONS[y] && DRAFTS[y] && DRAFTS[y].picks); badge = fin.length ? `Showing: ${yearBadgeText(fin)}${fin.length<years.length?' (finished seasons with a draft only)':''}` : `Showing: none yet (${yearBadgeText(years)} not finished)`; }
      if(analyticsChartYearBadge) analyticsChartYearBadge.textContent = badge;
      if(radarControls) radarControls.style.display = type==="radar" ? "flex" : "none";
      if(powerAnimControls) powerAnimControls.style.display = type==="power" ? "inline-block" : "none";
      const canvasEl = document.getElementById('chartAnalyticsMain');
      if(chartWrapMain) chartWrapMain.querySelectorAll(':scope > .png-export-btn').forEach(b=>{ b.style.display = type==="power" ? "none" : ""; });   // the power chart carries its own PNG button
      if(type==="power"){
        if(canvasEl) canvasEl.style.display = "none";
        if(powerBumpWrap) powerBumpWrap.style.display = "block";
      } else {
        if(canvasEl) canvasEl.style.display = "";
        if(powerBumpWrap) powerBumpWrap.style.display = "none";
        if(chartWrapMain){ chartWrapMain.style.height = "400px"; chartWrapMain.style.overflow = ""; }
      }
      const yearSuffix = years.length>1 ? ` (${year}, the most recent season in the picked range)` : ` (${year})`;
      if(type==="luck" || type==="range") renderScoringChart(type, year, years); // sets its own note
      else if(type==="primetime"){ renderPrimetimeChart(years); } // sets its own note
      else if(type==="hist"){
        if(noteEl) noteEl.textContent = `Every individual team-game score, regular season only, bucketed into 10-point bins, ${years.length>1 ? `${years[0]}–${years[years.length-1]}` : year}.`;
        renderHistogramChart(years.length>1 ? years : year);
      }
      else {
        if(noteEl) noteEl.textContent = type==="draftpos" ? `Each dot is one team's season: horizontal position is where they drafted, vertical position is where they finished, and color is how well they actually drafted that year (red = below the league's own baseline, green = above it). Compare the two to see whether draft position or draft skill tracks final standing more closely.${years.length>1 ? ` Showing ${years[0]}–${years[years.length-1]}.` : ` Showing ${year}.`}` : (type==="allplaywin" ? `All-Play Win% is each team's record if they'd played every other team every week, not just their actual opponent.${yearSuffix} A team above the dashed lines on both axes is legitimately good; one with a strong all-play mark but a weak actual record has run into tough matchup timing.` : (type==="power" ? `Power Rank is a composite of win% (40%), last-3 average PF (25%), Pythagorean win% (20%) and all-play win% (15%), recomputed as of each week${yearSuffix}. Hit Slomo Progression for a zoomed-in, panning replay of the whole league's movement week by week.` : (type==="pfpa" ? `Each dot is a team: points scored runs left to right, points allowed runs top to bottom (fewer allowed is higher). The dashed lines are league averages, so the corners separate high and low scorers who got lucky or unlucky schedules.${yearSuffix}` : (type==="standings" ? `Cumulative rank after each regular-season week, with rank 1 at the top${yearSuffix}. The current top three show by default. Click a team in the legend to add or hide its line.` : (type==="radar" ? `Each axis is scored 0 to 100 against the other 11 teams (100 = best in the league). Pick a second team to overlay for a head-to-head comparison. Playoff axes only use seasons with a bracket on record.` : "")))));
        if(type==="pfpa") renderPFPAChart(allAnalyticsYears);
        if(type==="pfpa" && noteEl) noteEl.textContent = "Each dot is a team: points scored per game runs left to right, points allowed per game runs top to bottom (fewer allowed is higher). All-time (every season on record, current season to date), whatever season is picked above. Per-game so franchises with different numbers of seasons compare fairly. The dashed lines are league averages, so the corners separate high and low scorers who got lucky or unlucky schedules.";
        else if(type==="allplaywin") renderAllPlayWinPctChart(years);
        else if(type==="standings") renderStandingsChart(year);
        else if(type==="power") renderPowerRankingsChart(year);
        else if(type==="radar") renderRadarChart(radarTeam?radarTeam.value:null, radarTeam2?radarTeam2.value:null, years);
        else if(type==="draftpos") renderDraftPositionChart(years);
        if(type==="radar" && noteEl) { noteEl.textContent += ` Seasons shown: ${yearBadgeText(years)}.`;
          const have = buildRadarProfile(years).ids;
          if(radarTeam && radarTeam.value && !have.includes(radarTeam.value)) noteEl.textContent += ` ${currentTeamName(radarTeam.value)} did not play in those seasons, so ${currentTeamName(have[0])} is shown instead.`;
          if(radarTeam2 && radarTeam2.value && !have.includes(radarTeam2.value)) noteEl.textContent += ` ${currentTeamName(radarTeam2.value)} did not play in those seasons and is not drawn.`; }
      }
      wirePngDownloads();
    };

    const scoringTableType = document.getElementById('scoringTableType');
    const scoringTableYearBadge = document.getElementById('scoringTableYearBadge');
    const refreshScoringLuckTable = ()=>{
      const wrap = document.getElementById('scoringLuckWrap');
      if(!wrap) return;
      const years = getAnalyticsYears();
      const type = scoringTableType ? scoringTableType.value : 'scoringluck';
      if(scoringTableYearBadge) scoringTableYearBadge.textContent = `Showing: ${yearBadgeText(years)}`;
      wrap.innerHTML = renderScoringTableBody(type, years);
      wrap.querySelectorAll('table.sortable').forEach(makeSortable);
    };

    const statslabTeams = document.getElementById('statslabTeams');
    const statslabMetric = document.getElementById('statslabMetric');
    const statslabMetric2 = document.getElementById('statslabMetric2');
    const statslabView = document.getElementById('statslabView');
    const statslabWeeklyTeam = document.getElementById('statslabWeeklyTeam');
    const statslabWeeklyStat = document.getElementById('statslabWeeklyStat');
    const statslabViewGroup = document.getElementById('statslabViewGroup');
    const statslabTeamsGroup = document.getElementById('statslabTeamsGroup');
    const statslabWeeklyTeamGroup = document.getElementById('statslabWeeklyTeamGroup');
    const statslabMetricGroup = document.getElementById('statslabMetricGroup');
    const statslabMetricLabel = document.getElementById('statslabMetricLabel');
    const statslabMetric2Group = document.getElementById('statslabMetric2Group');
    const statslabWeeklyStatGroup = document.getElementById('statslabWeeklyStatGroup');
    const statslabNote = document.getElementById('statslabNote');
    const resultWrap = document.getElementById('statslabResultWrap');
    const allTeamIds = allOwnerIdsSorted().filter(o=>o!=="rm2");
    const selectedTeams = ()=>{
      const picked = [...statslabTeams.querySelectorAll('.filter-chip[data-team].active')].map(c=>c.dataset.team);
      return picked.length ? picked : allTeamIds;
    };
    const statslabYearBadge = document.getElementById('statslabYearBadge');
    const updateStatsLab = ()=>{
      const teamIds = selectedTeams();
      const years = getAnalyticsYears();
      const metricKey = statslabMetric.value;
      const metric = STATS_LAB_METRICS[metricKey];
      const teamPhrase = teamIds.length===allTeamIds.length ? 'all 12 teams' : `${teamIds.length} team${teamIds.length===1?'':'s'}`;
      if(statslabYearBadge) statslabYearBadge.textContent = `Showing: ${yearBadgeText(years)}`;

      const isRange = years.length > 1;
      const view = statslabView.value;
      // Group visibility: a multi-season range always falls back to the
      // original per-team trend line, so the Display picker and the views
      // it controls only matter -- and only show -- for a single season.
      if(statslabViewGroup) statslabViewGroup.style.display = isRange ? 'none' : '';
      if(statslabWeeklyTeamGroup) statslabWeeklyTeamGroup.style.display = (!isRange && view==='weekly') ? '' : 'none';
      if(statslabTeamsGroup) statslabTeamsGroup.style.display = (!isRange && view==='weekly') ? 'none' : '';
      if(statslabMetricGroup) statslabMetricGroup.style.display = (!isRange && (view==='heatmap' || view==='weekly')) ? 'none' : '';
      if(statslabMetricLabel) statslabMetricLabel.textContent = (!isRange && view==='compare') ? 'Stat A' : 'Stat';
      if(statslabMetric2Group) statslabMetric2Group.style.display = (!isRange && view==='compare') ? '' : 'none';
      if(statslabWeeklyStatGroup) statslabWeeklyStatGroup.style.display = (!isRange && view==='weekly') ? '' : 'none';

      if(isRange){
        resultWrap.innerHTML = '<div class="chart-wrap" style="height:360px"><canvas id="chartStatsLab"></canvas></div>';
        renderStatsLabChart(teamIds, years, metricKey);
        if(statslabNote) statslabNote.textContent = `${metric.label} by season for ${teamPhrase}, ${years[0]}–${years[years.length-1]}.`;
        return;
      }

      const year = years[0];
      if(view === 'heatmap'){
        const rows = buildStatsLabHeatmapRows(teamIds, year);
        resultWrap.innerHTML = renderStatsLabHeatmap(rows);
        if(statslabNote) statslabNote.textContent = `Every stat, ${teamPhrase}, ${year} season — each column shaded by percentile against the teams shown.`;
      } else if(view === 'compare'){
        const metricKey2 = statslabMetric2.value;
        const metric2 = STATS_LAB_METRICS[metricKey2];
        resultWrap.innerHTML = '<div class="chart-wrap" style="height:420px"><canvas id="chartStatsLabCompare"></canvas></div>';
        renderStatsLabCompareChart(teamIds, year, metricKey, metricKey2);
        if(statslabNote) statslabNote.textContent = `${metric.label} vs. ${metric2.label}, ${teamPhrase}, ${year} season. The dashed lines mark the average of each stat among the teams shown.`;
      } else if(view === 'weekly'){
        const teamId = statslabWeeklyTeam.value;
        const statKey = statslabWeeklyStat.value;
        const statLabel = statKey==='pf' ? 'Points Scored' : statKey==='pa' ? 'Points Allowed' : 'Margin';
        resultWrap.innerHTML = '<div class="chart-wrap" style="height:360px"><canvas id="chartStatsLabWeekly"></canvas></div>';
        renderStatsLabWeeklyChart(teamId, year, statKey);
        if(statslabNote) statslabNote.textContent = `${currentTeamName(teamId)}'s ${statLabel.toLowerCase()} by week, ${year} season — each point/segment colored by that week's percentile across the league.`;
      } else {
        const rows = buildStatsLabLeaderboardRows(teamIds, year, metricKey);
        resultWrap.innerHTML = renderStatsLabLeaderboard(rows);
        if(statslabNote) statslabNote.textContent = `${metric.label}, ${teamPhrase}, ${year} season — bar length is the raw value, color is percentile against the teams shown (red = top of the group, blue = bottom).`;
      }
      wirePngDownloads();
    };

    const refreshEverything = ()=>{
      updateAnalyticsChart();
      refreshScoringLuckTable();
      updateStatsLab();
    };

    analyticsYearSingle.addEventListener('change', ()=>{
      if(analyticsYearSingle.value){ analyticsYearFrom.value = ''; analyticsYearTo.value = ''; }
      refreshEverything();
    });
    [analyticsYearFrom, analyticsYearTo].forEach(sel=>sel.addEventListener('change', ()=>{
      if(analyticsYearFrom.value || analyticsYearTo.value) analyticsYearSingle.value = '';
      refreshEverything();
    }));
    if(analyticsChartType) analyticsChartType.addEventListener("change", updateAnalyticsChart);
    const chartPills = document.querySelectorAll('#analyticsChartPills .chart-pill');
    const syncPills = ()=>{ chartPills.forEach(b=>b.classList.toggle('active', analyticsChartType && b.dataset.chart===analyticsChartType.value)); };
    chartPills.forEach(b=>b.addEventListener('click', ()=>{ if(!analyticsChartType) return; analyticsChartType.value=b.dataset.chart; analyticsChartType.dispatchEvent(new Event('change')); }));
    if(analyticsChartType){ analyticsChartType.addEventListener('change', syncPills); syncPills(); }
    if(scoringTableType) scoringTableType.addEventListener("change", refreshScoringLuckTable);
    if(radarTeam) radarTeam.addEventListener("change", updateAnalyticsChart);
    if(radarTeam2) radarTeam2.addEventListener("change", updateAnalyticsChart);
    if(powerPlayBtn) powerPlayBtn.addEventListener("click", ()=>{ playPowerRankingsSlomo(getAnalyticsYears()[getAnalyticsYears().length-1]); });
    if(statslabTeams) statslabTeams.addEventListener('click', e=>{
      const allChip = e.target.closest('[data-all-teams]');
      const teamChip = e.target.closest('[data-team]');
      if(allChip){
        statslabTeams.querySelectorAll('.filter-chip').forEach(c=>c.classList.remove('active'));
        allChip.classList.add('active');
      } else if(teamChip){
        teamChip.classList.toggle('active');
        const anyTeamActive = statslabTeams.querySelector('.filter-chip[data-team].active');
        statslabTeams.querySelector('[data-all-teams]').classList.toggle('active', !anyTeamActive);
      } else return;
      updateStatsLab();
    });
    const statslabPresets = document.getElementById('statslabPresets');
    if(statslabPresets) statslabPresets.addEventListener('click', e=>{
      const chip = e.target.closest('[data-preset]'); if(!chip) return;
      const presets = {
        luck:     {view:'leaderboard', a:'luck'},
        offdef:   {view:'compare', a:'pf', b:'pa'},
        boombust: {view:'compare', a:'pf', b:'consistency'}
      };
      const pr = presets[chip.dataset.preset]; if(!pr) return;
      // presets are single-season displays: drop any range and use the latest season
      const wasRange = analyticsYearFrom.value || analyticsYearTo.value || analyticsYearSingle.value==='career';
      if(wasRange){ analyticsYearFrom.value = ''; analyticsYearTo.value = ''; analyticsYearSingle.value = String(Math.max(...allAnalyticsYears)); }
      statslabView.value = pr.view; statslabMetric.value = pr.a; if(pr.b) statslabMetric2.value = pr.b;
      statslabTeams.querySelectorAll('.filter-chip').forEach(c=>c.classList.remove('active'));
      statslabTeams.querySelector('[data-all-teams]').classList.add('active');
      statslabPresets.querySelectorAll('.filter-chip').forEach(c=>c.classList.toggle('active', c===chip));
      if(wasRange) refreshEverything(); else updateStatsLab();
    });
    if(statslabMetric) statslabMetric.addEventListener('change', updateStatsLab);
    if(statslabMetric2) statslabMetric2.addEventListener('change', updateStatsLab);
    if(statslabView) statslabView.addEventListener('change', updateStatsLab);
    if(statslabWeeklyTeam) statslabWeeklyTeam.addEventListener('change', updateStatsLab);
    if(statslabWeeklyStat) statslabWeeklyStat.addEventListener('change', updateStatsLab);

    updateAnalyticsChart();
    refreshScoringLuckTable();
    updateStatsLab();
  }

  const fdType = document.getElementById('fdType');
  if(fdType){
    const fdGamesGroup = document.getElementById('fdGamesGroup');
    const fdStreaksGroup = document.getElementById('fdStreaksGroup');
    const fdTradesGroup = document.getElementById('fdTradesGroup');
    const fdCount = document.getElementById('fdCount');
    const fdResultsWrap = document.getElementById('fdResultsWrap');
    const fdShowAllWrap = document.getElementById('fdShowAllWrap');
    const fdShowAll = document.getElementById('fdShowAll');
    const LIMIT = 10;

    // Games fields
    const gfScope = document.getElementById('gfScope');
    const gfTeam = document.getElementById('gfTeam');
    const gfResult = document.getElementById('gfResult');
    const gfYearFrom = document.getElementById('gfYearFrom');
    const gfYearTo = document.getElementById('gfYearTo');
    const gfMinTotal = document.getElementById('gfMinTotal');
    const gfMaxTotal = document.getElementById('gfMaxTotal');
    const gfMinMargin = document.getElementById('gfMinMargin');
    const gfMaxMargin = document.getElementById('gfMaxMargin');
    const gfMinWinnerScore = document.getElementById('gfMinWinnerScore');
    const gfMaxWinnerScore = document.getElementById('gfMaxWinnerScore');
    const gfMinLoserScore = document.getElementById('gfMinLoserScore');
    const gfMaxLoserScore = document.getElementById('gfMaxLoserScore');
    const gfExcludeWk18 = document.getElementById('gfExcludeWk18');
    const allGfRows = gameFinderRows();

    // Streaks fields
    const sfType = document.getElementById('sfType');
    const sfTeam = document.getElementById('sfTeam');
    const sfYearFrom = document.getElementById('sfYearFrom');
    const sfYearTo = document.getElementById('sfYearTo');
    const sfMinLen = document.getElementById('sfMinLen');
    const sfMaxLen = document.getElementById('sfMaxLen');
    const sfPlayoffsOnly = document.getElementById('sfPlayoffsOnly');
    const allSfRows = allStreaks();

    // Trades fields
    const tfTeam = document.getElementById('tfTeam');
    const tfYearFrom = document.getElementById('tfYearFrom');
    const tfYearTo = document.getElementById('tfYearTo');
    const tfPlayer = document.getElementById('tfPlayer');
    const tfMinDiff = document.getElementById('tfMinDiff');
    const allTfRows = tradeFinderRows();

    const updateGroupVisibility = ()=>{
      fdGamesGroup.style.display = fdType.value === 'games' ? '' : 'none';
      fdStreaksGroup.style.display = fdType.value === 'streaks' ? '' : 'none';
      fdTradesGroup.style.display = fdType.value === 'trades' ? '' : 'none';
    };

    const refreshFinder = ()=>{
      updateGroupVisibility();
      let matches, total, renderTable, noun;

      if(fdType.value === 'games'){
        const filters = {
          scope: gfScope.value, team: gfTeam.value, result: gfResult.value,
          yearFrom: gfYearFrom.value, yearTo: gfYearTo.value,
          minTotal: gfMinTotal.value, maxTotal: gfMaxTotal.value,
          minMargin: gfMinMargin.value, maxMargin: gfMaxMargin.value,
          minWinnerScore: gfMinWinnerScore.value, maxWinnerScore: gfMaxWinnerScore.value,
          minLoserScore: gfMinLoserScore.value, maxLoserScore: gfMaxLoserScore.value,
          excludeWeek18: gfExcludeWk18.checked
        };
        matches = filterGameFinderRows(allGfRows, filters);
        total = allGfRows.length;
        renderTable = renderGameFinderTable;
        noun = 'game';
      } else if(fdType.value === 'streaks'){
        const filters = {
          type: sfType.value, team: sfTeam.value,
          yearFrom: sfYearFrom.value, yearTo: sfYearTo.value,
          minLen: sfMinLen.value, maxLen: sfMaxLen.value,
          playoffsOnly: sfPlayoffsOnly.checked
        };
        matches = filterStreakFinderRows(allSfRows, filters);
        total = allSfRows.length;
        renderTable = renderStreakFinderTable;
        noun = 'streak';
      } else {
        const filters = {
          team: tfTeam.value, yearFrom: tfYearFrom.value, yearTo: tfYearTo.value,
          player: tfPlayer.value, minAbsDiff: tfMinDiff.value
        };
        matches = filterTradeFinderRows(allTfRows, filters);
        total = allTfRows.length;
        renderTable = renderTradeFinderTable;
        noun = 'trade';
      }

      const showAll = fdShowAll.checked;
      const shown = showAll ? matches : matches.slice(0, LIMIT);
      fdCount.textContent = `${matches.length} ${noun}${matches.length===1?'':'s'} match${matches.length===1?'es':''} these filters (out of ${total} total)${!showAll && matches.length > LIMIT ? `, showing first ${LIMIT}` : ''}.`;
      fdResultsWrap.innerHTML = renderTable(shown);
      fdResultsWrap.querySelectorAll('table.sortable').forEach(makeSortable);
      fdShowAllWrap.style.display = matches.length > LIMIT ? 'flex' : 'none';
    };

    fdType.addEventListener('change', refreshFinder);
    fdShowAll.addEventListener('change', refreshFinder);

    [gfScope, gfTeam, gfResult, gfYearFrom, gfYearTo, gfMinTotal, gfMaxTotal,
     gfMinMargin, gfMaxMargin, gfMinWinnerScore, gfMaxWinnerScore,
     gfMinLoserScore, gfMaxLoserScore, gfExcludeWk18,
     sfType, sfTeam, sfYearFrom, sfYearTo, sfMinLen, sfMaxLen, sfPlayoffsOnly,
     tfTeam, tfYearFrom, tfYearTo, tfPlayer, tfMinDiff].forEach(el=>{
      el.addEventListener('input', refreshFinder);
      el.addEventListener('change', refreshFinder);
    });

    refreshFinder();
  }

  if(document.getElementById('chartDraftValueCurve')){
    renderDraftValueCurveChart();
    try{ renderWarWeeklyChart(); }catch(e){}
  }

  if(document.getElementById('chartParity')){
    renderParityChart();
  }

  function wireBoxScoreToggles(){
    document.querySelectorAll('.box-score-toggle').forEach(el=>{
      el.addEventListener('click', ()=>{
        const detail = document.getElementById(el.dataset.target);
        if(detail) detail.style.display = detail.style.display==='none' ? 'block' : 'none';
      });
    });
  }

  document.querySelectorAll('.season-week-pick').forEach(pick=>{
    pick.addEventListener('change', ()=>{
      const y = +pick.dataset.year, w = +pick.value;
      const wrap = document.getElementById('weeklyReportWrap-'+y);
      if(wrap) wrap.innerHTML = renderWeeklyReportHtml(y,w);
      const bsWrap = document.getElementById('boxScoresWrap-'+y);
      if(bsWrap) bsWrap.innerHTML = renderBoxScoresHtml(y,w);
      const bustsWrap = document.getElementById('weeklyBustsWrap-'+y);
      if(bustsWrap) bustsWrap.innerHTML = renderWeeklyBustsHtml(y,w);
      wireBoxScoreToggles();
      wirePngDownloads();
    });
  });

  const scheduleWeekPick = document.getElementById('scheduleWeekPick');
  if(scheduleWeekPick){
    scheduleWeekPick.addEventListener('change', ()=>{
      document.querySelectorAll('.schedule-week-panel').forEach(el=>{ el.style.display = 'none'; });
      const panel = document.getElementById('schedwk-'+scheduleWeekPick.value);
      if(panel) panel.style.display = '';
    });
  }

  // Current Season: defer the heaviest computation (Championship Odds, a
  // 2,000-sim Monte Carlo) until just after first paint so the skeleton-loading
  // Playoff Odds/Title Odds cells have a moment to show before filling in.
  const standingsBody = document.getElementById('standingsBody');
  if(standingsBody){
    setTimeout(()=>fillChampionshipOdds(+standingsBody.dataset.year), 30);
  }


  const scenarioWrap = document.getElementById('scenarioWrap');
  if(scenarioWrap && standingsBody && /Working out/.test(scenarioWrap.textContent)){
    setTimeout(()=>{
      const yr = +standingsBody.dataset.year;
      computePlayoffScenariosAsync(yr, f=>{
        if(scenarioWrap.isConnected && /Working out/.test(scenarioWrap.textContent)) scenarioWrap.innerHTML = `<p class="note">Working out every scenario&hellip; ${Math.round(f*100)}%</p>`;
      }).then(sc=>{ if(scenarioWrap.isConnected) scenarioWrap.innerHTML = renderPlayoffScenariosHtml(yr, sc); });
    }, 60);
  }

  const trajWrap = document.getElementById('oddsTrajectory');
  if(trajWrap && standingsBody && /Replaying/.test(trajWrap.textContent)){
    setTimeout(()=>loadOddsTrajectory(+standingsBody.dataset.year), 900);
  }

  // Current Season: Matchup Scouting Report generator
  const scoutGenerateBtn = document.getElementById('scoutGenerateBtn');
  if(scoutGenerateBtn && standingsBody){
    scoutGenerateBtn.addEventListener('click', ()=>{
      const a = document.getElementById('scoutTeamA').value;
      const b = document.getElementById('scoutTeamB').value;
      const wrap = document.getElementById('scoutReportWrap');
      if(wrap) wrap.innerHTML = buildScoutingReportHtml(+standingsBody.dataset.year, a, b);
    });
  }

  const oddsWins = document.getElementById('oddsWins');
  const oddsLosses = document.getElementById('oddsLosses');
  if(oddsWins && oddsLosses){
    const updateOdds = ()=>{
      const wrap = document.getElementById('oddsResult');
      if(wrap) wrap.innerHTML = renderPlayoffOddsHtml(+oddsWins.value, +oddsLosses.value);
      wirePngDownloads();
    };
    oddsWins.addEventListener('change', updateOdds);
    oddsLosses.addEventListener('change', updateOdds);
  }

  const lbMetric = document.getElementById('lbMetric');
  const lbScopeType = document.getElementById('lbScopeType');
  const lbYear = document.getElementById('lbYear');
  const lbRangeWrap = document.getElementById('lbRangeWrap');
  const lbFromYear = document.getElementById('lbFromYear');
  const lbToYear = document.getElementById('lbToYear');
  if(lbMetric && lbScopeType){
    const updateLb = ()=>{
      const type = lbScopeType.value;
      if(lbYear) lbYear.style.display = type==="single" ? "inline-block" : "none";
      if(lbRangeWrap) lbRangeWrap.style.display = type==="range" ? "inline-block" : "none";
      let scope;
      if(type==="career") scope = "career";
      else if(type==="single") scope = +lbYear.value;
      else {
        const from = +lbFromYear.value, to = +lbToYear.value;
        const lo = Math.min(from,to), hi = Math.max(from,to);
        scope = [];
        for(let y=lo; y<=hi; y++) scope.push(y);
      }
      const wrap = document.getElementById('lbResult');
      if(wrap) wrap.innerHTML = renderLeaderboardHtml(lbMetric.value, scope);
      wirePngDownloads();
    };
    lbMetric.addEventListener('change', updateLb);
    lbScopeType.addEventListener('change', updateLb);
    if(lbYear) lbYear.addEventListener('change', updateLb);
    if(lbFromYear) lbFromYear.addEventListener('change', updateLb);
    if(lbToYear) lbToYear.addEventListener('change', updateLb);
  }

  const llPos = document.getElementById('llPos');
  const llScopeType = document.getElementById('llScopeType');
  const llYear = document.getElementById('llYear');
  const llRangeWrap = document.getElementById('llRangeWrap');
  const llFromYear = document.getElementById('llFromYear');
  const llToYear = document.getElementById('llToYear');
  if(llPos && llScopeType){
    const updateLl = ()=>{
      const type = llScopeType.value;
      if(llYear) llYear.style.display = type==="single" ? "inline-block" : "none";
      if(llRangeWrap) llRangeWrap.style.display = type==="range" ? "inline-block" : "none";
      let scopeValue;
      if(type==="career") scopeValue = "career";
      else if(type==="single") scopeValue = +llYear.value;
      else {
        const from = +llFromYear.value, to = +llToYear.value;
        scopeValue = {from:Math.min(from,to), to:Math.max(from,to)};
      }
      const wrap = document.getElementById('llResult');
      if(wrap) wrap.innerHTML = renderLeagueLeadersHtml(llPos.value, type, scopeValue);
    };
    llPos.addEventListener('change', updateLl);
    llScopeType.addEventListener('change', updateLl);
    if(llYear) llYear.addEventListener('change', updateLl);
    if(llFromYear) llFromYear.addEventListener('change', updateLl);
    if(llToYear) llToYear.addEventListener('change', updateLl);
  }

  wireSeasonGradeLeaderboards();
  wireSubTabBar("history", ()=>_historySubTab, v=>{ _historySubTab = v; });
  wireSubTabBar("transactions", ()=>_transactionsSubTab, v=>{ _transactionsSubTab = v; });

  wireBoxScoreToggles();
  wirePngDownloads();

  document.querySelectorAll('input[type="file"][data-owner]').forEach(inp=>{
    inp.addEventListener('change', e=>{
      const file = e.target.files[0];
      if(!file) return;
      const reader = new FileReader();
      reader.onload = ev=>{
        const box = document.getElementById('photo-'+inp.dataset.owner);
        if(box) box.innerHTML = `<img src="${ev.target.result}" alt="">`;
      };
      reader.readAsDataURL(file);
    });
  });


}

// Seasonal skin -- the site's accent colors shift automatically with where the
// current season actually is: gold/black in the regular season (unchanged),
// a more intense red-gold once the playoffs start, and a cooler, muted
// silver "trophy room" look once the championship's been played and the
// league is in its offseason. Driven by the data already on the page (the
// most recent year's weeks and whether a champ game has been logged), not a
// manually-set flag, so it never needs updating by hand.
function computeSeasonState(){
  const years = Object.keys(MATCHUPS).map(Number);
  if(!years.length) return {state:"regular", year:null};
  const year = Math.max(...years);
  const weeks = MATCHUPS[year] || [];
  let champPlayed = false, anyPlayoff = false;
  weeks.forEach(w=>{
    if(w.playoff) anyPlayoff = true;
    (w.g||[]).forEach(g=>{ if(g[4]) champPlayed = true; });
  });
  const state = champPlayed ? "offseason" : anyPlayoff ? "playoffs" : "regular";
  return {state, year};
}
function applySeasonSkin(){
  const {state} = computeSeasonState();
  document.documentElement.setAttribute("data-season-skin", state);
}
applySeasonSkin();
// Trades and waiver moves pulled by tools/espn_drafts.mjs (transactions_extra.js).
const WAIVER_MOVES = [];
const IMPORT_ESPN_TRADES_FROM = 2026;
if(typeof TRANSACTIONS_EXTRA!=="undefined"){
  const _tn = n=>String(n).toLowerCase().replace(/\s*\(.*?\)\s*/g,'').replace(/[^a-z]/g,'');
  // Owner from the team name, or failing that from ESPN's team id (ids never change when a team is renamed).
  var _unmappedTx = 0;
  const _own = (y,name,id)=>{ name = String(name==null?'':name).replace(/\s+/g,' ').trim(); let o = ownerForTeam(y,name); if(!o && id!=null && typeof TEAM_IDS!=="undefined" && TEAM_IDS[y] && TEAM_IDS[y][id]) o = ownerForTeam(y,TEAM_IDS[y][id]); if(!o) _unmappedTx++; return o; };
  Object.keys(TRANSACTIONS_EXTRA).forEach(y=>{
    const e = TRANSACTIONS_EXTRA[y]||{};
    // 2024-2025 trades come only from the screenshots entered by hand in TRADES. ESPN's trade log is used for 2022-23 (nothing
    // entered by hand) and from 2026 on; a trade already in TRADES is skipped below.
    ((+y>=IMPORT_ESPN_TRADES_FROM || +y<=2023) && !(typeof ACTIVITY_TRADES!=="undefined" && ACTIVITY_TRADES[y]) ? (e.trades||[]) : []).forEach(t=>{
      const a = _own(+y,t.teamA,t.idA), b = _own(+y,t.teamB,t.idB); if(!a||!b) return;
      const names = new Set([...(t.sentA||[]),...(t.sentB||[])].map(_tn));
      const dup = TRADES.some(x=>x.year===+y && ((x.teamA===a&&x.teamB===b)||(x.teamA===b&&x.teamB===a)) && [...(x.sentA||[]),...(x.sentB||[])].some(n=>names.has(_tn(n))));
      if(!dup) TRADES.push({year:+y,date:t.date||String(y),teamA:a,teamB:b,sentA:t.sentA||[],sentB:t.sentB||[],note:"Imported from ESPN."});
    });
    (e.moves||[]).forEach(m=>{ const o = _own(+y,m.team,m.teamId); if(o) WAIVER_MOVES.push({year:+y,week:m.week,date:m.date,owner:o,type:m.type,add:m.add||[],drop:m.drop||[],bid:m.bid}); });
  });
}
// Executed trades from ESPN's Recent Activity feed (activity_trades.js, tools/espn_activity.mjs): full player lists and exact dates.
// For a season it covers, this replaces the (incomplete) trade log above. A trade already in TRADES (same owners, a shared player) is skipped.
if(typeof ACTIVITY_TRADES!=="undefined"){
  const _tn3 = n=>String(n).toLowerCase().replace(/\s*\(.*?\)\s*/g,'').replace(/[^a-z]/g,'');
  const _base3 = TRADES.slice();
  const _own3 = (y,name,id)=>{ let o = ownerForTeam(y,String(name==null?'':name).replace(/\s+/g,' ').trim()); if(!o && id!=null && typeof TEAM_IDS!=="undefined" && TEAM_IDS[y] && TEAM_IDS[y][id]) o = ownerForTeam(y,TEAM_IDS[y][id]); return o; };
  Object.keys(ACTIVITY_TRADES).forEach(y=>{
    (ACTIVITY_TRADES[y]||[]).forEach(t=>{
      const a = _own3(+y,t.teamA,t.idA), b = _own3(+y,t.teamB,t.idB); if(!a||!b) return;
      const names = new Set([...(t.sentA||[]),...(t.sentB||[])].map(_tn3));
      // Only trades entered before this block count as duplicates (the feed's own trades never match each other: the same two owners can trade
      // the same player back and forth). When both trades carry a full date and they are more than 4 days apart they are different trades.
      const dup = _base3.some(x=>x.year===+y && ((x.teamA===a&&x.teamB===b)||(x.teamA===b&&x.teamB===a)) && [...(x.sentA||[]),...(x.sentB||[])].some(n=>names.has(_tn3(n))) && !(/^\d{4}-\d\d-\d\d$/.test(x.date||"") && /^\d{4}-\d\d-\d\d$/.test(t.date||"") && Math.abs(Date.parse(x.date)-Date.parse(t.date))>4*864e5));
      if(!dup) TRADES.push({year:+y,date:t.date||String(y),teamA:a,teamB:b,sentA:t.sentA||[],sentB:t.sentB||[],note:(t.threeTeam?"Three-team trade. ":"")+"From ESPN Recent Activity."+((t.dropped||[]).length?" "+t.dropped.join("; ")+".":"")});
    });
  });
}
// Trades rebuilt from week-to-week rosters (trades_inferred.js, tools/infer_trades.mjs) for seasons where ESPN no longer lists the
// players in a trade. A trade already in TRADES (same two owners and a shared player) is not added again.
if(typeof TRADES_INFERRED!=="undefined"){
  const _tn2 = n=>String(n).toLowerCase().replace(/\s*\(.*?\)\s*/g,'').replace(/[^a-z]/g,'');
  Object.keys(TRADES_INFERRED).forEach(y=>{
    (TRADES_INFERRED[y]||[]).forEach(t=>{
      const a = ownerForTeam(+y, String(t.teamA).replace(/\s+/g,' ').trim()), b = ownerForTeam(+y, String(t.teamB).replace(/\s+/g,' ').trim()); if(!a||!b) return;
      const names = new Set([...(t.sentA||[]),...(t.sentB||[])].map(_tn2));
      const dup = TRADES.some(x=>x.year===+y && ((x.teamA===a&&x.teamB===b)||(x.teamA===b&&x.teamB===a)) && [...(x.sentA||[]),...(x.sentB||[])].some(n=>names.has(_tn2(n))));
      if(!dup) TRADES.push({year:+y,date:String(y),teamA:a,teamB:b,sentA:t.sentA||[],sentB:t.sentB||[],note:"Rebuilt from weekly rosters (week "+t.week+")."});
    });
  });
}
// Past drafts pulled by tools/espn_drafts.mjs (drafts_extra.js). A year already in DRAFTS is kept, unless ESPN's copy has more picks
// and agrees with every pick already there (the hand-entered 2022-23 drafts were missing late rounds): then ESPN's full draft replaces it.
if(typeof DRAFTS_EXTRA!=="undefined"){
  const _pn = n=>String(n==null?'':n).toLowerCase().replace(/[^a-z]/g,'');
  Object.keys(DRAFTS_EXTRA).forEach(y=>{
    const picks = ((DRAFTS_EXTRA[y]||{}).picks||[]).map(pk=>{ const tm = String(pk.team==null?'':pk.team).replace(/\s+/g,' ').trim();
      return {round:pk.round, pick:pk.pick, teamOwner:ownerForTeam(+y, tm) || (typeof TEAM_IDS!=="undefined" && TEAM_IDS[y] && pk.teamId!=null && TEAM_IDS[y][pk.teamId] ? ownerForTeam(+y, TEAM_IDS[y][pk.teamId]) : null), player:pk.player, position:pk.position}; }).filter(pk=>pk.teamOwner);
    if(!picks.length) return;
    if(DRAFTS[y]){
      const cur = DRAFTS[y].picks||[]; if(picks.length <= cur.length) return;
      const idx = {}; picks.forEach(pk=>{ idx[pk.round+'-'+pk.pick] = pk; });
      if(!cur.every(pk=>{ const e = idx[pk.round+'-'+pk.pick]; return e && _pn(e.player)===_pn(pk.player) && e.teamOwner===pk.teamOwner; })) return;
      DRAFTS[y] = {order: DRAFTS[y].order && DRAFTS[y].order.length ? DRAFTS[y].order : picks.filter(pk=>pk.round===1).sort((a,b)=>a.pick-b.pick).map(pk=>pk.teamOwner), picks};
      return;
    }
    const order = picks.filter(pk=>pk.round===1).sort((a,b)=>a.pick-b.pick).map(pk=>pk.teamOwner);
    DRAFTS[y] = {order, picks};
  });
}
applyHolidaySkin();
applyEventMode();

// "Last updated" footer note -- the most recent week actually on record
// (regular season or playoff) across every year in MATCHUPS, so it updates
// itself whenever a new week's scores get added, with no manual date to set.
function applyLastUpdated(){
  const el = document.getElementById("footerUpdated");
  if(!el) return;
  const years = Object.keys(MATCHUPS).map(Number);
  if(!years.length) return;
  const year = Math.max(...years);
  const weeks = MATCHUPS[year] || [];
  if(!weeks.length) return;
  const last = weeks.reduce((a,b)=> a.w>b.w ? a : b);
  el.textContent = `Updated through ${year} Week ${last.w}${last.playoff ? ' ('+last.playoff+')' : ''}`
    + (liveData() && liveData().asOf ? ` \u00b7 Last updated ${liveStamp(liveData().asOf)}` : '');
}
applyLastUpdated();

applyRouteFromHash();
renderNav();
renderPage();
// Browser back/forward (and hand-edited hashes) re-render without pushing a new history entry.
window.addEventListener("popstate", ()=>{
  if(!applyRouteFromHash()) return;
  _routeSuppressPush = true;
  renderNav();
  renderPage();
  _routeSuppressPush = false;
  window.scrollTo(0,0);
});
// Tables added later by in-place updates (e.g. filters) get wrapped too.
(function(){
  const app = document.getElementById("app");
  if(!app || !window.MutationObserver) return;
  let queued = false;
  new MutationObserver(()=>{
    if(queued) return; queued = true;
    requestAnimationFrame(()=>{ queued = false; wrapBareTables(app); try{ linkPlayersIn(app); }catch(e){} });
  }).observe(app, {childList:true, subtree:true});
})();

// Fade the app content in once the first render has actually painted, rather
// than at script-start, so there's no flash of an empty container.
requestAnimationFrame(()=>{
  requestAnimationFrame(()=>{
    const app = document.getElementById("app");
    if(app) app.classList.add("app-ready");
  });
});

function goToTeamReport(id){
  currentPage = "Franchise";
  renderNav();
  document.getElementById("app").innerHTML = pageTeamHub(id);
  attachPageHandlers();
  _hubOwnerId = id;
  wrapBareTables();
  syncRouteHash();
  const brandText = document.getElementById("brandText");
  if(brandText) brandText.style.display = "inline";
  window.scrollTo(0,0);
}

// Generic page navigation used by the Table of Contents -- switches tabs like
// a normal nav click, then (if given a section id) scrolls to that section
// once the new page has rendered instead of just jumping to the top.
function goToPage(pageName, anchorId, subTab){
  currentPage = pageName;
  if(subTab){
    if(pageName==="History") _historySubTab = subTab;
    else if(pageName==="Transactions") _transactionsSubTab = subTab;
  }
  renderNav();
  renderPage();
  if(anchorId){
    const el = document.getElementById(anchorId);
    if(el) el.scrollIntoView({block:"start"});
  } else {
    window.scrollTo(0,0);
  }
}

const FEATURE_INDEX = [
  {label:"Where the Wins Came From (Sankey)", page:"Analytics", keywords:["waterfall","sankey","draft","waivers","trades","wins by source"]},
  {label:"Market Inefficiency", page:"Analytics", keywords:["reach","value picks","adp","overpaid","waiver timing","draft rounds"]},
  {label:"Roster Construction", page:"Analytics", keywords:["roster construction","rb heavy","qb heavy","zero rb","balanced","position share"]},
  {label:"Owner Personality Profiles", page:"Analytics", keywords:["owner profile","personality","trade appetite","bench regret","boom bust"]},
  {label:"Source Reconciliation", page:"Analytics", keywords:["reconciliation","nflverse","espn","scoring check","data accuracy"]},
  {label:"Parity and Competitive Balance", page:"Analytics", keywords:["parity","noll scully","competitive balance","luck vs skill"]},
  {label:"Close-Game Record", page:"History", subTab:"Records & Awards", keywords:["close games","one score","clutch"]},
  {label:"Draft Strategy Styles", page:"Analytics", keywords:["draft styles","early qb","zero rb","draft strategy"]},
  {label:"Draft Room", page:"Transactions", subTab:"Draft Room", keywords:["draft room","mock draft","draft prep","cheat sheet"]},
  {label:"Season Calendar", page:"Home", keywords:["calendar","deadlines","lineup lock","schedule dates"]},
  {label:"Player Finder", page:"Analytics", keywords:["player finder","week range","points over weeks"]},
  {label:"Storylines", page:"Home", keywords:["storylines","storyline","streaks","what is happening"]},
  {label:"Season Simulator", page:"Playoffs", keywords:["simulator","simulate","season simulator","what if","playoff odds"]},
  {label:"Franchise Grades", page:"History", keywords:["franchise grades","team grades","grade breakdown"]},
  {label:"Where the Points Come From", page:"Analytics", keywords:["points source","points by route","draft waivers trades share","where points come from"]},
  {label:"Draft-Slot Value", page:"Transactions", subTab:"Draft", keywords:["draft slot","pick value","round value","steals and busts","draft position"]},
  {label:"Waiver Timing", page:"Transactions", subTab:"Waivers", keywords:["waiver timing","best week to add","pickup timing","early adds"]},
  {label:"Dynasty Tracker", page:"History", keywords:["dynasty","playoff streak","title drought"]},
  {label:"Waiver Value", page:"Transactions", subTab:"Waivers", keywords:["waiver value","best pickups","waiver skill"]},
  {label:"Worst Beats & Best Steals", page:"History", subTab:"Records & Awards", keywords:["worst beat","best steal","unlucky loss"]},
  {label:"Top 20 Scoring Games", page:"History", subTab:"Records & Awards", keywords:["highest scoring games","top scores","best games ever"]},
  {label:"Turning-Point Games", page:"History", subTab:"Records & Awards", keywords:["turning point","playoff odds swing","biggest swing"]},
  {label:"Milestones & Records at Risk", page:"History", subTab:"Records & Awards", keywords:["milestone","50th win","10,000 points","records at risk"]},
  {label:"Player Hall of Fame", page:"Hall of Fame", keywords:["hall of fame","hof","inducted","ballot"]},
  {label:"Season Awards", page:"History", subTab:"Season Awards", keywords:["awards","player of the year","all-league"]},
  {label:"Trades", page:"Transactions", keywords:["trade","trades","trade partner map"]},
  {label:"Waivers", page:"Transactions", keywords:["waiver","waivers","free agents","pickups"]},
  {label:"Projections", page:"Analytics", keywords:["projection accuracy","projections","beat espn"]},
  {label:"Roster Construction", page:"Current Season", keywords:["roster construction","position share","points by source"]},
  {label:"Owner Map", page:"Franchise", keywords:["owner map","hometowns","map"]},
  {label:"Champions & Recent Winners", page:"Home", keywords:["banner","champion","winners","recent winners"]},
  {label:"Season Recaps", page:"History", keywords:["recap","season by season"]},
  {label:"Draft Roster by Season", page:"History", keywords:["draft roster","who did they draft","team draft"]},
  {label:"All-Time Results", page:"History", keywords:["standings","all-time","combined"]},
  {label:"Head-to-Head Records", page:"Rivalries", keywords:["head to head","h2h"]},
  {label:"Full Grid", page:"Rivalries", keywords:["grid","matrix"]},
  {label:"Rivalries", page:"Rivalries", keywords:["rivalry","rivalries"]},
  {label:"Notable Games", page:"Rivalries", keywords:["blowout","closest game","combined score"]},
  {label:"Luck: Career Totals & Running Total", page:"Analytics", keywords:["luck","unlucky","luckiest","bad luck","running total"]},
  {label:"Team Scoring & Luck Table", page:"Analytics", keywords:["luck","xw","xl","expected wins"]},
  {label:"Highest/Lowest Single-Game Scores", page:"Analytics", keywords:["highest score","lowest score"]},
  {label:"Schedule Merchants (Wins Over/Under Expected)", page:"Analytics", keywords:["luck chart","wins over expected","schedule merchants"]},
  {label:"Team Scoring Range (Boom/Bust)", page:"Analytics", keywords:["boom","bust","range","variance","consistency"]},
  {label:"Points For vs. Points Against", page:"Analytics", keywords:["pf","pa","quadrant","scatter"]},
  {label:"Strength of Schedule", page:"History", keywords:["sos","schedule difficulty"]},
  {label:"Standings by Week", page:"Analytics", keywords:["weekly rank","rank over time"]},
  {label:"Team Profile Radar", page:"Analytics", keywords:["radar","win%","luck","sos","playoff wins"]},
  {label:"Draft Position, Skill & Final Standing", page:"Analytics", keywords:["draft position","draft slot","scatter","draft skill"]},
  {label:"Superlatives & Awards", page:"History", subTab:"Records & Awards", keywords:["award","superlative","most improved","streak","decline","lopsided"]},
  {label:"Best & Worst Teams of All Time", page:"History", subTab:"Records & Awards", keywords:["best team ever","worst team ever","season grade","best season","worst season"]},
  {label:"Record Book", page:"History", subTab:"Records & Awards", keywords:["all-time record","highest score","lowest score","biggest blowout"]},
  {label:"Team Leaderboards", page:"Analytics", keywords:["leaderboard","rank teams","by season","career stats","compare teams"]},
  {label:"League Leaders by Position", page:"History", subTab:"Records & Awards", keywords:["league leaders","top scorer","best qb","best rb","best wr","best te","season totals"]},
  {label:"Draft Order & Board", page:"Transactions", subTab:"Draft", keywords:["draft","pick"]},
  {label:"Draft Pick Value", page:"Analytics", keywords:["draft grade","steal rate","bust rate","value curve","hit rate"]},
  {label:"Trades", page:"Transactions", subTab:"Trades", keywords:["trade","traded"]},
  {label:"Trade Leaderboard", page:"Transactions", subTab:"Trades", keywords:["best trade","worst trade","trade margin","trade winner"]},
  {label:"Franchise", page:"Franchise", keywords:["manager grade","team grade","draft grade","team report","career record","photo","blurb","bio","map","location","where teams are","franchise","rank over time","draft history","trade history"]},
  {label:"Current Season Standings", page:"Current Season", keywords:["live standings","record","this year","sos","strength of schedule"]},
  {label:"Team Rosters", page:"Current Season", keywords:["roster","who's on the team","starters","bench","lineup"]},
  {label:"Season Schedule", page:"Current Season", keywords:["schedule","upcoming","who do i play next","remaining games","matchups"]},
  {label:"Playoff Bracket", page:"History", keywords:["bracket","playoffs","tree"]},
  {label:"Playoff Picture", page:"History", keywords:["who's in","who's out","clinched","eliminated"]},
  {label:"Final Week Race", page:"History", keywords:["controls their fate","playoff race","clinched"]},
  {label:"Weekly Report", page:"History", keywords:["best performer","worst performer","luckiest","unluckiest","standings swing"]},
  {label:"Box Scores", page:"History", keywords:["box score","top scorers","game detail"]},
];

function setupSearch(){
  const input = document.getElementById("teamSearch");
  const box = document.getElementById("searchResults");
  if(!input || !box) return;

  const teamEntries = allOwnerIdsSorted().filter(id=>id!=="rm2").map(id=>({
    type:"team", id, label: currentTeamName(id),
    search: [currentTeamName(id), ...teamHistory(id)].join(" ").toLowerCase()
  }));
  const featureEntries = FEATURE_INDEX.map(f=>({
    type:"page", page: f.page, subTab: f.subTab, label: f.label,
    search: [f.label, f.page, ...(f.keywords||[])].join(" ").toLowerCase()
  }));
  // Owners also match by real name; seasons by year; players and traded players by name.
  teamEntries.forEach(e=>{ try{ e.search += " " + String(ownerName(e.id)||"").toLowerCase(); }catch(_){} });
  const seasonEntries = awardsYears().map(y=>({type:"season", year:y, label:y+" season", search:(y+" season awards champion"), sub:"Season Awards"}));
  let playerEntries = null, tradeEntries = null;
  const lazy = ()=>{
    if(playerEntries) return;
    const m = plNameMap();
    playerEntries = [...m.keys()].map(n=>({type:"player", name:n, pos:m.get(n), label:n, search:n.toLowerCase()}));
    const seen = {};
    tradeEntries = [];
    TRADES.forEach(t=>[...(t.sentA||[]),...(t.sentB||[])].forEach(n=>{
      n = String(n).replace(/\s*\(.*\)\s*$/,'');
      const k = n+"|"+t.year; if(seen[k]) return; seen[k]=1;
      tradeEntries.push({type:"trade", year:t.year, name:n, label:n+" \u00b7 "+t.year+" trade", search:n.toLowerCase()+" trade"});
    }));
  };
  const index = [...teamEntries, ...seasonEntries, ...featureEntries];

  function goToResult(item){
    if(item.type==="team"){ goToTeamReport(item.id); }
    else if(item.type==="player"){ hofPlayerOpen(encodeURIComponent(item.name+"|"+item.pos)); }
    else if(item.type==="season"){ _awardsYear = item.year; goToPage("History", null, "Season Awards"); }
    else if(item.type==="trade"){ goToPage("Transactions", null, "Trades"); }
    else { goToPage(item.page, null, item.subTab); }
  }

  function show(matches){
    if(!matches.length){ box.innerHTML = '<div class="none">No matches</div>'; }
    else {
      const tag = m=> m.type==="page" ? ` &middot; ${m.page}${m.subTab?' &rsaquo; '+m.subTab:''}` : m.type==="player" ? ` &middot; ${m.pos} player page` : m.type==="season" ? " &middot; History &rsaquo; Season Awards" : m.type==="trade" ? " &middot; Transactions &rsaquo; Trades" : m.type==="team" ? " &middot; team page" : "";
      box.innerHTML = matches.map((m,i)=>`<button data-i="${i}">${m.label}<span class="note" style="margin:0">${tag(m)}</span></button>`).join("");
    }
    box.classList.add("open");
    box._matches = matches;
  }

  input.addEventListener("input", ()=>{
    const q = input.value.trim().toLowerCase();
    if(!q){ box.classList.remove("open"); box.innerHTML=""; return; }
    if(q.length>=2) lazy();
    const rank = m=> (m.search.startsWith(q)?0:1);
    const pick = list=>list.filter(m=>m.search.includes(q)).sort((a,b)=>rank(a)-rank(b));
    const matches = [...pick(index).slice(0,6), ...(playerEntries?pick(playerEntries).slice(0,5):[]), ...(tradeEntries?pick(tradeEntries).slice(0,2):[])].slice(0,12);
    show(matches);
  });

  input.addEventListener("keydown", e=>{
    if(e.key==="Enter"){
      const first = box._matches && box._matches[0];
      if(first){ goToResult(first); input.value=""; box.classList.remove("open"); box.innerHTML=""; input.blur(); }
    } else if(e.key==="Escape"){
      box.classList.remove("open"); input.blur();
    }
  });

  box.addEventListener("click", e=>{
    const btn = e.target.closest("button[data-i]");
    if(!btn || !box._matches) return;
    goToResult(box._matches[+btn.dataset.i]);
    input.value = "";
    box.classList.remove("open");
    box.innerHTML = "";
  });

  document.addEventListener("click", e=>{
    if(!e.target.closest(".search-wrap")) box.classList.remove("open");
  });
}
setupSearch();

// Hover tooltips for every [data-tip] element (table headers, etc). Built as a
// single fixed-position element appended to <body> and positioned in JS on
// hover, rather than a CSS ::after/::before pseudo-element anchored to the
// target -- a pseudo-element can't escape a scrollable ancestor's clipping
// (e.g. .table-wrap's overflow-x:auto, which forces overflow-y to clip too),
// so tooltips on table headers were getting cut off to a sliver. This version
// is appended to <body> and positioned with getBoundingClientRect, so it's
// never clipped by any container, and it flips below the target when there's
// no room above (e.g. a sticky table header near the top of the viewport).
function setupDataTipTooltips(){
  let tipEl = null;
  const _noTips = ()=>window.matchMedia && window.matchMedia('(max-width:640px)').matches;
  function ensureTip(){
    if(!tipEl){
      tipEl = document.createElement("div");
      tipEl.className = "jtooltip";
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }
  function showTip(target){
    const text = target.getAttribute("data-tip");
    if(!text) return;
    const tip = ensureTip();
    tip.textContent = text;
    tip.classList.remove("jtooltip-below");
    tip.style.left = "0px";
    tip.style.top = "0px";
    tip.style.display = "block";
    const r = target.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    let top = r.top - tr.height - 8;
    let below = false;
    if(top < 4){ top = r.bottom + 8; below = true; }
    let left = r.left + r.width/2 - tr.width/2;
    left = Math.max(4, Math.min(left, window.innerWidth - tr.width - 4));
    const arrowLeft = Math.max(8, Math.min(r.left + r.width/2 - left, tr.width - 8));
    tip.style.left = left + "px";
    tip.style.top = top + "px";
    tip.style.setProperty("--arrow-left", arrowLeft + "px");
    tip.classList.toggle("jtooltip-below", below);
  }
  function hideTip(){ if(tipEl) tipEl.style.display = "none"; }
  document.addEventListener("mouseover", e=>{
    if(_noTips()) return;
    const t = e.target.closest("[data-tip]");
    if(t) showTip(t);
  });
  document.addEventListener("mouseout", e=>{
    const t = e.target.closest("[data-tip]");
    if(t && !t.contains(e.relatedTarget)) hideTip();
  });
  document.addEventListener("focusin", e=>{
    const t = e.target.closest("[data-tip]");
    if(t) showTip(t);
  });
  document.addEventListener("focusout", e=>{
    const t = e.target.closest("[data-tip]");
    if(t) hideTip();
  });
  window.addEventListener("scroll", hideTip, true);
  window.addEventListener("resize", hideTip);
}
setupDataTipTooltips();


function setupBackToTop(){
  const btn = document.getElementById("backToTop");
  if(!btn) return;
  window.addEventListener("scroll", ()=>{
    btn.classList.toggle("show", window.scrollY > window.innerHeight);
  });
  btn.addEventListener("click", ()=>{
    window.scrollTo({top:0, behavior:"smooth"});
  });
}
setupBackToTop();
window.addEventListener("afterprint", ()=>{
  document.body.classList.remove("print-mode-week","print-mode-season");
});



// ---- Page polish: collapsible sections, wide-table column toggle, count-up numbers, sticky jump-nav scrollspy ----
const COLLAPSE_SECTION_IDS = ['jump-cs-bench','jump-cs-rosters','jump-phase','jump-position','jump-injury','jump-bestworst','jump-teamreports','jump-th-percentiles'];
function openSection(title){
  if(title && title.id && window.analyticsHubFor && document.querySelector('.ah-hub')) window.analyticsHubFor(title.id);
  if(!title || !title.classList || !title.classList.contains('sec-toggle')) return;
  const body = title.nextElementSibling;
  if(body && body.classList.contains('sec-body') && body.hidden){ body.hidden=false; title.classList.add('sec-open'); }
}
function collapseSections(app){
  COLLAPSE_SECTION_IDS.forEach(id=>{
    const t = document.getElementById(id);
    if(!t || !app.contains(t) || t.dataset.secDone || !t.classList.contains('section-title')) return;
    t.dataset.secDone="1";
    const body = document.createElement('div'); body.className='sec-body'; body.hidden=true;
    let n = t.nextElementSibling;
    while(n && !n.classList.contains('section-title') && !n.classList.contains('footnotes') && !n.classList.contains('th-sticky')){
      const nx = n.nextElementSibling; body.appendChild(n); n = nx;
    }
    t.after(body);
    t.classList.add('sec-toggle');
    t.addEventListener('click', e=>{
      if(e.target.closest('.info-i')) return;
      body.hidden = !body.hidden; t.classList.toggle('sec-open', !body.hidden);
      if(!body.hidden) window.dispatchEvent(new Event('resize'));
    });
  });
}

/* ---- Phone layout (640px and under): sub-page chips, stacked table cards, top-5 rows, tap popovers for chart points ---- */
const _isPhone = ()=>!!(window.matchMedia && window.matchMedia('(max-width:640px)').matches);
function renderMobileChips(){
  const el = document.getElementById('mChips'); if(!el) return;
  let html = '';
  if(_isPhone()){
    if(['Dashboard','Current Season','Playoffs'].includes(currentPage)){
      const items = [['Dashboard','Dashboard'],['Current Season','Current Season'],['Playoffs','Playoffs']];
      html = items.map(([pg,l])=>`<button type="button" class="m-chip${pg===currentPage?' on':''}" data-mpage="${pg}">${l}</button>`).join('');
    } else if(currentPage==='Analytics' && typeof AH_FEATURES!=="undefined"){
      const open = window.AH && window.AH.open;
      html = `<button type="button" class="m-chip${!open?' on':''}" data-mah="">All</button>` + AH_FEATURES.filter(f=>!['lab','finder','reconcile'].includes(f.key)).map(f=>`<button type="button" class="m-chip${open===f.key?' on':''}" data-mah="${f.key}">${f.title}</button>`).join('');
    }
  }
  el.innerHTML = html; el.style.display = html ? 'flex' : 'none';
}
document.addEventListener('click', e=>{
  const c = e.target.closest('.m-chip');
  if(c){
    if(c.dataset.mpage){ currentPage = c.dataset.mpage; renderNav(); renderPage(); window.scrollTo(0,0); return; }
    if(c.dataset.mah!==undefined){
      const key = c.dataset.mah;
      if(key==='') { const back = document.querySelector('.ah-back'); if(back) back.click(); }
      else { const tile = document.querySelector(`.ah-tile[data-ah="${key}"]`); if(tile) tile.click(); }
      window.scrollTo(0,0); setTimeout(renderMobileChips,60); return;
    }
  }
  if(e.target.closest('#mobileMenuBtn')){ toggleMobileMoreSheet(mobileMenuPages()); return; }
  // tap a chart point (SVG titles) to read its details
  if(_isPhone()){
    let txt = null; const svg = e.target.closest('svg');
    if(svg){ let n = e.target; while(n && n!==svg.parentNode){ const ti = [...(n.children||[])].find(x=>x.tagName && x.tagName.toLowerCase()==='title'); if(ti){ txt = ti.textContent; break; } n = n.parentNode; } }
    let pop = document.getElementById('mChartPop');
    if(!txt){ if(pop) pop.style.display='none'; return; }
    if(!pop){ pop = document.createElement('div'); pop.id='mChartPop'; document.body.appendChild(pop); }
    pop.textContent = txt; pop.style.display='block';
    const x = Math.min(Math.max(8, e.clientX-80), window.innerWidth-200);
    pop.style.left = x+'px'; pop.style.top = Math.max(8, e.clientY-64)+'px';
    clearTimeout(pop._t); pop._t = setTimeout(()=>{ pop.style.display='none'; }, 4000);
  }
});
function mobilizeTables(app){
  if(!_isPhone()) return;
  app.querySelectorAll('table').forEach(tb=>{
    if(tb.dataset.mob) return; tb.dataset.mob = '1';
    const heads = tb.querySelectorAll('thead tr');
    const rows = [...tb.querySelectorAll('tbody tr')];
    const n = heads.length ? heads[0].children.length : 0;
    const skip = tb.id==='standingsTable' || tb.closest('.heatmap-wrap, .no-collapse, .no-stack, .report-card, .trading-card, .tg-detail-panel')
      || tb.querySelector('.playoff-line-row, tr[class*="detail"], tr[class*="toggle"]');
    const spans = tb.querySelector('[colspan],[rowspan]');
    if(!skip && !spans && heads.length===1 && n>=2 && n<=9 && rows.length){
      const labels = [...heads[0].children].map(h=>h.textContent.trim());
      rows.forEach(r=>[...r.children].forEach((c,i)=>{ if(c.tagName==='TD') c.setAttribute('data-label', labels[i]||''); }));
      tb.classList.add('m-stack'); tb.dataset.colsDone = 'skip';
    } else if(n>9){ tb.classList.add('m-scroll'); }
    if(!skip && rows.length>6){
      tb.classList.add('m-cap');
      const wrap = tb.closest('.table-wrap') || tb;
      const btn = document.createElement('button'); btn.type='button'; btn.className='cols-toggle no-print m-more';
      const label = ()=> tb.classList.contains('m-cap') ? `Show all ${rows.length} rows` : 'Show top 5';
      btn.textContent = label();
      btn.addEventListener('click', ()=>{ tb.classList.toggle('m-cap'); btn.textContent = label(); });
      wrap.parentNode.insertBefore(btn, wrap.nextSibling);
    }
  });
}
(function(){ let q = false; const run = ()=>{ q = false; const app = document.getElementById('app'); if(app) mobilizeTables(app); };
  const app = document.getElementById('app'); if(app && window.MutationObserver) new MutationObserver(()=>{ if(!q){ q = true; requestAnimationFrame(run); } }).observe(app,{childList:true,subtree:true}); })();

function collapseWideTables(app){
  app.querySelectorAll('table.sortable, table.table-compact').forEach(tb=>{
    if(tb.dataset.colsDone) return;
    const heads = tb.querySelectorAll('thead tr');
    if(heads.length!==1 || [...tb.querySelectorAll('[colspan]')].some(c=>!c.closest('.playoff-line-row'))) { tb.dataset.colsDone="skip"; return; }
    if(tb.id==='standingsTable' || tb.closest('.heatmap-wrap, .no-collapse, .report-card, .trading-card')) { tb.dataset.colsDone="skip"; return; }
    const n = heads[0].children.length;
    if(n<=9){ tb.dataset.colsDone="skip"; return; }
    tb.dataset.colsDone="1";
    tb.classList.add('cols-collapsed');
    const wrap = tb.closest('.table-wrap') || tb;
    const btn = document.createElement('button'); btn.type='button'; btn.className='cols-toggle no-print';
    const label = ()=> tb.classList.contains('cols-collapsed') ? `Show all ${n} columns` : 'Show fewer columns';
    btn.textContent = label();
    btn.addEventListener('click', ()=>{ tb.classList.toggle('cols-collapsed'); btn.textContent = label(); });
    wrap.parentNode.insertBefore(btn, wrap);
  });
}
function animateNumbers(app){
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  app.querySelectorAll('.kpi-num:not([data-counted]), .odds-big:not([data-counted]), .report-stat .v:not([data-counted])').forEach(el=>{
    el.dataset.counted="1";
    if(el.children.length) return;
    const m = el.textContent.trim().match(/^([^0-9+\-−]*)([+\-−]?)([0-9][0-9,]*\.?[0-9]*)(.*)$/);
    if(!m) return;
    const target = parseFloat(m[3].replace(/,/g,'')); if(!isFinite(target)) return;
    const dec = (m[3].split('.')[1]||'').length, comma = m[3].includes(',');
    const fmt = v=>{ let t = v.toFixed(dec); if(comma){ const p=t.split('.'); p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,','); t=p.join('.'); } return m[1]+m[2]+t+m[4]; };
    const t0 = performance.now(), dur = 600;
    const tick = now=>{ const k=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-k,3); el.textContent = fmt(target*e); if(k<1) requestAnimationFrame(tick); else el.textContent = fmt(target); };
    requestAnimationFrame(tick);
  });
}
function updateJumpNavOffset(){
  const hdr = document.querySelector('header.top'), th = document.querySelector('.th-sticky');
  const hp = hdr ? getComputedStyle(hdr).position : 'sticky';
  const top = (hdr && hp==='sticky' ? hdr.offsetHeight : (hdr ? 0 : 93)) + (th?th.offsetHeight:0);
  document.documentElement.style.setProperty('--jn-top', top+'px');
}
function updateJumpNavSpy(){
  const nav = document.querySelector('.jump-nav'); if(!nav) return;
  const links = [...nav.querySelectorAll('a')]; if(!links.length) return;
  const line = nav.getBoundingClientRect().bottom + 24;
  let active = null;
  links.forEach(a=>{ const el=document.getElementById(a.getAttribute('href').slice(1)); if(el && el.getBoundingClientRect().top<=line) active=a; });
  links.forEach(a=>a.classList.toggle('active', a===active));
  if(active){ const nb=nav.getBoundingClientRect(), ab=active.getBoundingClientRect(); if(ab.left<nb.left||ab.right>nb.right) nav.scrollTo({left:active.offsetLeft-40,behavior:'smooth'}); }
}

/* ---- Analysis page: "pick a feature" hub. Every section stays in the DOM (so
   all the existing chart and table code keeps working); the hub just shows the
   tile grid first and reveals one feature at a time. ---- */
const AH_FEATURES = [
  {key:'charts',  icon:'chart',    title:'Charts',            blurb:'Season-long visuals: schedule luck, standings by week, power rankings, points for versus against, and a team radar. Compare teams at a glance.', years:true,  secs:[['jump-charts','Charts']]},
  {key:'scoring', icon:'standings',title:'Scoring & Luck',    blurb:'Where the points came from and how much was luck: expected wins, margins, primetime games, weekly highs and lows, and points left on the bench.', years:true,  secs:[['jump-scoringluck','Scoring & Luck']]},
  {key:'luck',    icon:'target',   title:'Luck',              blurb:'Who has been robbed and who has been gifted: career totals, the best and worst single seasons, and a running total week by week. Negative means bad luck.', years:false, secs:[['jump-luck','Luck']]},
  {key:'strength', icon:'timeline', title:'All-Time Strength', blurb:'One Elo line per owner across every week of every season: who built a dynasty, who collapsed, and when the gap opened.', years:false, secs:[['jump-strength','All-Time Strength']]},
  {key:'agecurve', icon:'chart', title:'Age Curves', blurb:'PPR points per game by age for QB, RB, WR and TE: where each position peaks and when production falls off.', years:false, secs:[['jump-agecurve','Age Curves']]},
  {key:'stacks', icon:'standings', title:'Team Stacks', blurb:'How often each team started two or more players from the same NFL team, and whether stacked starters outscored the rest.', years:false, secs:[['jump-stacks','Team Stacks']]},
  {key:'missed', icon:'target', title:'Games Missed Cost', blurb:'Starters who never took the field and the points that cost, by team and by player.', years:false, secs:[['jump-missed','Games Missed Cost']]},
  {key:'swing',   icon:'timeline', title:'Schedule Swing',    blurb:'Wins gained or lost to the opponents you drew, measured against the average opponent each week. Separate from luck.', years:false, secs:[['jump-swing','Schedule Swing']]},
  {key:'beats',   icon:'target',   title:'Beats & Close Calls', blurb:'Tough beats (losing as the model\'s favorite) and the closest finishes of each week, season and all time.', years:false, secs:[['jump-toughbeats','Tough Beats'],['jump-closest','Closest Finishes']]},
  {key:'model',   icon:'chart',    title:'Model',             blurb:"The site's own projections: report card, this week's players and win probability, how each team compares with its projection, accuracy by position, and what an injury would cost.", years:false, secs:MODEL_SECS},
  {key:'boards',  icon:'power',    title:'Leaderboards',      blurb:'Rank all twelve teams on any stat. Scope it to one season, a range of years or the full career.',                          years:true,  secs:[['jump-leaderboards','Leaderboards']]},
  {key:'lab',     icon:'chart',    title:'Stats Lab',         blurb:'A chart builder. Pick teams, pick a stat, pick how it is drawn, and compare trends the other pages do not show.',                           years:true,  secs:[['jump-statslab','Stats Lab']]},
  {key:'finder',  icon:'target',   title:'Finder',            blurb:'A search tool for league history. Filter every game, streak or trade by team, year, score or margin.',                             years:false, secs:[['jump-finder','Finder']]},
  {key:'draft',   icon:'draft',    title:'Draft Value',       blurb:'How well the league drafts: best and worst picks, draft skill by team, draft slot history, and a report for every team.', years:false,
     secs:[['jump-pickrank','Best & Worst All Time'],['jump-curve','Value Curve'],['jump-skill','Draft Skill'],['jump-slots','Draft Slots'],['jump-hitrate','Hit Rate by Round'],['jump-phase','By Phase'],['jump-position','By Position'],['jump-adpvalue','ADP vs Finish'],['jump-draftgrade','Draft Grade vs Finish'],['jump-bestworst','Best & Worst Picks'],['jump-teamreports','Team Reports']]},
  {key:'injury',  icon:'bench',    title:'Injury Impact',     blurb:'The points each team lost to missed games, and which teams were hurt most by injuries.',                                                 years:false, secs:[['jump-injury','Injury Impact']]},
  {key:'whatif',  icon:'trade',    title:'Schedule What-If',  blurb:'Replay a season on any other team\'s schedule and see which records came from the schedule and which from the team.', years:false, secs:[['jump-whatif','Schedule What-If']]},
  {key:'pickvalue', icon:'draft', title:'Pick Value Curve', blurb:'Expected points per game at every overall pick, fitted per position, with a calculator for pick-for-pick and pick-for-player trades.', years:false, secs:[['jump-pickvalue','Pick Value Curve']]},
  {key:'slotcurve', icon:'draft',  title:'Draft Position Curve', blurb:'Where each draft slot finished: every team-season as a dot, the average by slot, and how strongly slot predicts the standings.', years:false, secs:[['jump-slotcurve','Draft Position Curve']]},
  {key:'pfinder', icon:'target', title:'Player Finder', blurb:'Search any player and total his points over any stretch of weeks, by season, position or team.', years:false, secs:[['jump-playerfinder','Player Finder']]},
  {key:'dstyle',  icon:'draft',    title:'Draft Styles & Forecast', blurb:'Each draft labeled by strategy (early QB, Zero RB, RB heavy and so on) with its results, plus how well the draft-day forecast predicted the standings.', years:false, secs:[['jump-draftstyles','Draft Strategy Styles'],['jump-draftforecast','Draft-Day Forecast']]},
  {key:'csearch', icon:'target',   title:'Conditional Search', blurb:'Build conditions on team-seasons (points per game, finish, playoffs, grade) or player-seasons (position, points, starts, age) and list everything that matches.', years:false, secs:[['jump-condsearch','Conditional Search']]},
  {key:'plus', icon:'standings', title:'PF+ and PA+', blurb:'Points for and against indexed to the league average, 100 being average, for every team and season.', years:false, secs:[['jump-plusstats','PF+ and PA+']]},
  {key:'waterfall', icon:'timeline', title:'Where the Wins Came From', blurb:'Pick a team and season and see how many of its wins came from drafted players (round by round), trades and waiver pickups.', years:false, secs:[['jump-waterfall','Where the Wins Came From']]},
  {key:'market', icon:'target', title:'Market Inefficiency', blurb:'Where the league overpays or gets a bargain: early reaches, positions, rounds and the best weeks to pick up players.', years:false, secs:[['jump-market','Market Inefficiency']]},
  {key:'construction', icon:'target', title:'Roster Construction', blurb:'Which position mixes (QB heavy, RB heavy, balanced and so on) have actually won in this league.', years:false, secs:[['jump-construction','Roster Construction']]},
  {key:'owners', icon:'target', title:'Owner Personality Profiles', blurb:'How each owner drafts, shops the wire, trades and sets a lineup, with a one-line read on each.', years:false, secs:[['jump-owners','Owner Profiles']]},
  {key:'reconcile', icon:'target', title:'Source Reconciliation', blurb:'Does the league scoring agree with the public NFL stats? Every player-week and every defense, checked.', years:false, secs:[['jump-reconcile','Source Reconciliation']]},
  {key:'halves',  icon:'timeline', title:'First Half vs Second Half', blurb:'Which owners surge after the midpoint and which fade, by win percentage and points per game across every season.', years:false, secs:[['jump-halves','First Half vs Second Half']]},
  {key:'war',     icon:'power',    title:'WAR',               blurb:'Wins above replacement for every starter and every roster, on a baseball-style scale, with team totals built up week by week.', years:false, secs:[['jump-war','Player WAR'],['jump-warteam','Team WAR']]},
  {key:'health',  icon:'standings',title:'League Health',     blurb:'Whether the league is getting more even: parity, how closely records follow scoring, year-to-year carryover, margins and activity, season by season.', years:false, secs:[['jump-health','League Health']]},
  {key:'pointsfrom', icon:'standings', title:'Where the Points Come From', blurb:'Started points split by how the team got the player: draft, waivers, trades. Pick a season or all of them, regular season or with playoffs.', years:false, secs:[['jump-pointssource','Where the Points Come From']]},
  {key:'waiver',  icon:'trade',    title:'Waiver Value',      blurb:'What every waiver and free-agent claim was worth: started points after the add, set against the player cut, by claim and by team.', years:false, secs:[['jump-waiver','Waiver Pickup Value']]},
  {key:'ros',     icon:'timeline', title:'Rest of Season',    blurb:"Byes and opponents, with the betting line, for every player on a team's roster through week 18, with the fantasy playoff weeks marked.", years:false, secs:[['jump-ros','Rest of Season']]},
  {key:'proj',    icon:'target',   title:'Projections',       blurb:"How each lineup scored against ESPN's projection, with the biggest single-game beats and misses of the season.", years:false, secs:[['jump-cs-proj','Projection Accuracy'],['jump-cs-beaters','Projection Beaters']]}
];
// Hub tiles are shown under these headings (lab and finder stay hidden). Order here is the display order.
const AH_GROUPS = [
  {name:'Scoring & Results', keys:['charts','scoring','boards','halves','close','waterfall','construction','owners','replay','reconcile','milestones','injury','health','csearch']},
  {name:'Luck & Schedule',   keys:['luck','swing','strength','beats','turning','luckgames','whatif','odds']},
  {name:'Players & Sources', keys:['war','pfinder','pointsfrom','agecurve','stacks','missed']},
  {name:'Draft & Waivers',   keys:['draft','slotcurve','dstyle','market','waiver']},
  {name:'Projections',       keys:['model','proj','ros']}
];
{ const rank = k=>{ const i = AH_GROUPS.findIndex(g=>g.keys.includes(k)); return i<0 ? 99 : i*100+AH_GROUPS[i].keys.indexOf(k); };
  AH_FEATURES.sort((a,b)=>rank(a.key)-rank(b.key)); }

const AH_ABOUT = {
  strength:{text:"An Elo rating for every owner, updated after each regular-season game. Everyone starts at 100. A win over a strong team moves a rating more than a win over a weak one, and a blowout counts for a bit more than a one-point finish. Between seasons each rating slides a third of the way back to 100, so a hot finish carries over but does not last forever."},
  agecurve:{text:"Averages PPR points per game by age for every fantasy-relevant NFL season (QB1-24, RB1-36, WR1-48, TE1-18, 8 or more games) from Pro Football Reference. The table gives each position's peak age and the first age at least 10% below it. Five seasons is a small sample."},
  stacks:{text:"A stack is two or more starting QB/RB/WR/TE from the same NFL team in one regular-season week. A QB stack is a QB with a WR or TE from his own team. The table compares how often each team stacked and what stacked starters scored against the rest."},
  missed:{text:"A started player-week with no box-score line is a missed game. The cost is his average points in the games he did play that year, because the slot scored zero. Bye-week starts are counted separately. Kickers and defenses are left out."},
  milestones:{text:"Two lists. The first shows each owner's next round-number mark in wins (every 10), games (every 25) and career points (every 1,000), with a rough count of games away at that owner's career rate. The second shows league records the current season is close to: points or wins pace for a season, the single-game high score and the longest win streak. It reads the current standings, so it changes as each week is scored."},
  swing:{text:"Measures the opponents you drew, not your own scores. Each week your score is held against the average of the other eleven teams' scores, and Swing is your actual wins minus the wins you would have had against that average opponent. Positive means the schedule gave you wins."},
  beats:{text:"Tough Beats counts losses as the model's favorite, using the projected lineup and win probability from before each game. Closest Finishes lists the smallest margins by week, by season and all time."},
  model:{text:"The site's own projections. Each player is projected from a 60/40 mix of his last three games and his season, pulled toward his position's average, then adjusted for the opponent, usage, injuries, game script and the position's recent bias. Players add up to teams, and teams give win probability. The report card grades every week, and the other views show this week's projections, how each team compares with them, accuracy by position and what an injury would cost."},
  charts:{text:"Season-long visuals for comparing teams at a glance. Use it to see who has been lucky or unlucky with the schedule, how each team's standing has moved week by week, how the power rankings compare, how points scored stack up against points allowed, and how any team's strengths look on the radar. Every chart follows the season or year range chosen above, and hovering a point shows the exact number."},
  scoring:{text:"Where the points came from and how much luck was involved. It covers scoring averages and consistency, expected wins (what each score earned on the season's bell curve), margins of victory and defeat, primetime performance, each week's highs and lows, and points left on the bench. A team whose actual wins run well above its expected wins has been lucky, and one below has been unlucky. Follows the season or range chosen above."},
  boards:{text:"Rank all twelve teams on any stat, then switch the scope between a single season, a range of years or the full career. Pick a stat, choose how to scope it, and the table re-sorts. Good for settling questions such as who has scored the most points or who has the best record in a given stretch."},
  lab:{text:"A chart builder. Pick the teams, choose a stat for the vertical axis, and choose how it is drawn (lines over weeks, bars by team and so on). Use it for questions the other pages do not answer directly, like comparing two teams' scoring trends or overlaying several teams on one stat. Follows the season or range chosen above."},
  finder:{text:"A search tool for league history. Filter every game, every win or loss streak, or every trade by team, year, score or margin, and the matching rows come back in a table. Clear the Years boxes to search all seasons. Use it to settle arguments such as the last time a team scored 150 or how many trades two owners have made with each other."},
  draft:{text:"Everything about how well the league drafts, measured by what picks produced. The views run from single picks up to whole teams: how much value each pick slot returns, the best and worst picks ever made, how each team does against where it picked, and how value differs by round and position. It covers every draft on record, so the season picker does not apply. Open a view from the buttons at the top."},
  injury:{text:"Measures the points that missed games cost each team, counting weeks when a player on the roster was out of the lineup because of a gap in his own run. It covers all seasons on file, so the season picker does not apply. Use it to see which teams were hurt most by injuries and which dodged them."},
  odds:{text:"Looks up how often a given start leads to a playoff spot, using every completed season in the league. Enter a record after a number of weeks, such as 1-0 or 0-2, and see the share of teams that started that way and went on to make the playoffs. It covers all seasons, so the season picker does not apply."},
  whatif:{text:"Replays a season with a different team's schedule. Pick a season and a schedule, and every team's record is recalculated as if each had played those opponents in that order. The result shows which records came from the schedule, and which came from the team itself. It covers one season at a time, chosen on the page."},
  slotcurve:{text:"Plots every team-season by draft slot and final finish, with the average finish for each slot and the correlation between the two. Use it to see whether picking early actually leads to finishing high in this league. The season picker does not change it, because it uses every draft on file."},
  close:{text:"Counts games decided by the chosen margin (3 to 20 points) in every finished or played regular-season week on file. Each owner's record in those games is set against their record in every other game, and the season columns show how it went each year. A large gap in either direction can be luck as easily as skill, since close games are close to coin flips."},
  turning:{text:"After each week of a season, the rest of the real schedule is played out 1,200 times with every team scoring at its points per game so far, pulled toward the league average. A game's swing is how far its result moved the odds, measured against the same simulation with that one result reversed. The three largest swings of each season are listed."},
  dstyle:{text:"Labels each draft from its first rounds (early QB, early TE, Zero RB, RB heavy, WR heavy, balanced) and shows how each style finished. The forecast section values every pick at what players of his position and ADP rank have averaged per game, adds a lineup's worth for each team, and compares the resulting order to the final standings."},
  csearch:{text:"A condition builder for two lists: every team-season and every player-season on file. Add conditions such as points per game of 125 or more and finish of 4 or better, and all rows that meet every condition come back with links to the team or player page."},
  plus:{text:"PF+ is a team's points per game as a percentage of the league average that season; PA+ is the league average as a percentage of points allowed per game. 100 is average and above 100 is better on both."},
  waterfall:{text:"Shows how a team's wins split by where its started points came from: drafted players, trade acquisitions, waiver pickups, and everything else. Each season's wins are shared out in proportion to the points each source produced."},
  market:{text:"Compares what each draft pick returned with what players at the same position and ADP rank return on average. Shows whether early reaches paid off, which positions and rounds are overpaid, and how waiver pickups perform by time of season."},
  construction:{text:"Describes each team-season by the share of started points from each position, labels it QB heavy, RB heavy, WR heavy, TE heavy or balanced, and shows how each type finished. Descriptive only: a high share can be a result of winning as much as a cause."},
  owners:{text:"One row per owner: usual draft style, reach versus ADP, waiver volume and timing, trade appetite and partners, weekly scoring spread and bench regret, with a short description of where each sits against the league median."},
  replay:{text:"Reverse one game, undo a waiver pickup or undo a trade, and the regular season is rescored and the standings rebuilt. Shows who moves and whether the playoff field changes."},
  reconcile:{text:"Compares the league's weekly player points with the public nflverse stats scored as standard PPR, and rebuilds each defense score from team game stats. Shows how many lines match, the average gap by position and every line more than 3 points apart."},
  halves:{text:"Splits every finished regular season at its midpoint and compares each owner's first half to the second. A Surger gains ten points or more of win percentage after the break, a Fader loses that much. It covers every completed season, so the season picker does not change it. Below it, the biggest single-season climbs and collapses compare the standings spot after week 6 with the final regular-season spot."},
  pointsfrom:{text:"Splits every started point by how the owner got the player: drafted by that team that year, added off waivers or free agency, or acquired in a trade. Benched points don't count. Regular season matches PF on the All-Time Results table."},
  health:{text:"Measures the league itself rather than any team. The parity index compares the spread of win percentages with what coin-flip games would produce; the skill link shows how closely records follow points scored; carryover shows how much last year's record predicts this year's. Regular season only."},
  waiver:{text:"Every waiver and free-agent add since 2022, scored by the points the player produced in the owner's starting lineup after the claim, minus what the players cut in the same move scored in anyone's lineup over those weeks. Pick a season or all of them."},
  ros:{text:"Pick a team and see every rostered player's NFL team, bye week and each remaining opponent with the spread. Weeks 15 to 17 are marked because they are the fantasy playoffs. Needs the weekly schedule scrape; until it has run the page says so."},
  war:{text:"Wins Above Replacement for every starter and every roster. A player's WAR is how many wins his points added over a replacement-level starter at his position, shown on a baseball-style scale. Team WAR adds up its starters in actual wins. Only regular-season starts count here, and it covers every season on record, so the season picker does not apply."}
};
const AH_SUB_ABOUT = {
  'jump-draftgrade':"Ranks each team's draft by the average Jump of its picks and sets it against the regular-season finish, with a rank correlation for each season.",
  'jump-adpvalue':"Each pick set against FantasyPros ADP and the season that followed. Jump is the player's position rank in ADP minus his position rank in total points, so a positive number means he beat the room's expectation.",
  'jump-pickrank':"The best and worst individual picks ever made, ranked by how far a player's position rank jumped, plus points above replacement. Quarterbacks are discounted because they score more than other positions.",
  'jump-pickvalue':"Fits points per game against the logarithm of the overall pick for every scored pick, for all positions and for QB, RB, WR and TE separately. The calculator compares any two slots or finds the slot equal to a given points-per-game average.",
  'jump-curve':"The league-wide value curve: average value by pick number, which shows how fast value falls off between early and late picks.",
  'jump-skill':"Draft skill by team: value gained compared with where the team picked, so a good pick from a bad slot counts for more.",
  'jump-slots':"Draft Slot History: for every first-round slot, who held it each year, the pick they made, and where that team finished. The right-hand column averages the finish of everyone who held the slot.",
  'jump-hitrate':"How often a pick in each round finished in the top 12, 24 or 36 at his position, pooled across every completed draft, with a position split for the tier you choose.",
  'jump-phase':"Value by draft phase: average points per game above or below baseline for early, middle and late rounds, per team.",
  'jump-position':"Value by position: average points per game above or below baseline for QBs, RBs, WRs, TEs and kickers, per team.",
  'jump-bestworst':"The league's single best and single worst pick, with the player and the details of the pick.",
  'jump-teamreports':"A draft report for every team, with its best and worst picks. Each report expands to show the details.",
  'jump-warteam':"Team WAR: each team's roster WAR by season in actual wins, how many wins it had without that WAR, and a line chart showing how the total built week by week.",
  'jump-war':"Player WAR: the top 25 player-seasons by regular-season WAR, filterable by season and position."
};
window.AH = window.AH || {open:null, sub:null};
function analyticsHubInit(app){
  const first = document.getElementById('jump-charts');
  if(!first || first.parentNode!==app || app.querySelector('.ah-hub')) return;
  const kids = [...app.children];
  const firstIdx = kids.indexOf(first);
  const foot = kids.find(k=>k.classList && k.classList.contains('footnotes'));
  const footIdx = foot ? kids.indexOf(foot) : kids.length;
  const nav = kids.find(k=>k.classList && k.classList.contains('jump-nav'));
  const pre = kids.slice(0, firstIdx).filter(k=>k!==nav);            // title, season pickers, note
  const startIds = []; AH_FEATURES.forEach(f=>f.secs.forEach(x=>startIds.push(x[0])));
  const wraps = {};
  let cur = null;
  kids.slice(firstIdx, footIdx).forEach(k=>{
    if(k.id && startIds.includes(k.id)){
      cur = document.createElement('div'); cur.className='ah-sec'; cur.dataset.ahSec = k.id; cur.hidden = true;
      wraps[k.id] = cur; k.parentNode.insertBefore(cur, k);
    }
    if(cur) cur.appendChild(k);
  });
  const titleEl = pre.find(k=>k.classList.contains('section-title')) || null;
  const ctrlEl = pre.find(k=>k.classList.contains('statslab-controls')) || null;
  pre.forEach(k=>{ if(k!==titleEl && k!==ctrlEl) k.classList.add('ah-off'); });   // old long note, if still present
  const hintEl = document.createElement('p'); hintEl.className = 'note ah-hint'; hintEl.dataset.keep = '1'; hintEl.style.margin = '0 0 16px';
  if(ctrlEl) ctrlEl.after(hintEl);
  const pickers = [ctrlEl, hintEl].filter(Boolean);
  if(titleEl) titleEl.classList.add('ah-title');
  if(nav) nav.classList.add('ah-nav');
  const hub = document.createElement('div'); hub.className='ah-hub';
  hub.innerHTML = `<div class="section-title">${iconSvg('chart')}Analytics <span class="sub">pick a feature to open it</span></div>
    ${AH_GROUPS.map(g=>`<div class="ah-group"><h3 class="ah-gh">${g.name}</h3><div class="ah-grid">${g.keys.map(k=>AH_FEATURES.find(x=>x.key===k)).filter(Boolean).map(f=>`<button type="button" class="ah-tile" data-ah="${f.key}">
      <span class="ah-ic">${iconSvg(f.icon,22)}</span><span class="ah-t">${f.title}</span><span class="ah-b">${f.q?`<b>${f.q}</b><br>`:''}${f.blurb}</span>${(()=>{ let x = ''; try{ x = AH_EXAMPLES[f.key] ? AH_EXAMPLES[f.key]() : ''; }catch(e){ x = ''; } return x?`<span class="ah-ex">${x}</span>`:''; })()}${f.secs.length>1?`<span class="ah-n">${f.secs.length} tabs</span>`:''}</button>`).join('')}</div></div>`).join('')}`;
  const bar = document.createElement('div'); bar.className='ah-bar'; bar.hidden = true;
  const firstWrap = wraps[startIds[0]];
  firstWrap.parentNode.insertBefore(hub, firstWrap);
  hub.after(bar);
  const aboutEl = document.createElement('div'); aboutEl.className = 'ah-about'; aboutEl.hidden = true; bar.after(aboutEl);
  function show(key, sub){
    const f = AH_FEATURES.find(x=>x.key===key);
    window.AH.open = f ? key : null; window.AH.sub = null;
    hub.hidden = !!f; bar.hidden = !f;
    if(titleEl) titleEl.classList.add('ah-off');
    pickers.forEach(p=>{ p.classList.remove('ah-off'); });
    const hint = hintEl;
    const fSub = f && ((sub && f.secs.some(x=>x[0]===sub)) ? sub : f.secs[0][0]), fYears = f ? (f.secYears ? !!f.secYears[fSub] : f.years) : false;
    if(hint){
      const lbl = yearLabel();
      hint.textContent = !f ? `Every feature opens on ${lbl}. Change the season here, or pick a From and To year for a range, and it carries into the features below. Choose Career for every season combined.`
        : fYears ? `Showing ${lbl}. Change the season or pick a range here.`
        : (f.key==='finder' ? `The Finder starts on ${lbl}. Change the season or range here, or clear its Years boxes to search all of history.` : `${f.title} covers every season on record, so the season picker doesn't change it.`);
    }
    if(foot) foot.classList.toggle('ah-off', !f);
    if(nav) nav.classList.toggle('ah-nav-feature', !!f);
    Object.values(wraps).forEach(w=>{ w.hidden = true; });
    if(!f){ bar.innerHTML=''; aboutEl.hidden = true; aboutEl.innerHTML=''; setTimeout(fitAhHub,0); setTimeout(fitAhHub,250); return; }
    const subId = (sub && f.secs.some(x=>x[0]===sub)) ? sub : f.secs[0][0];
    window.AH.sub = subId;
    bar.innerHTML = `<button type="button" class="filter-chip chip-sm ah-back">&larr; All features</button><span class="ah-bt">${f.title}</span>`
      + (f.secs.length>1 ? (()=>{
          const chip = x=>`<span class="filter-chip chip-sm${x[0]===subId?' active':''}" data-sub="${x[0]}">${x[1]}</span>`;
          if(f.secs.length<=5) return `<div class="chip-row ah-subs">${f.secs.map(chip).join('')}</div>`;
          const shown = f.secs.slice(0,4), rest = f.secs.slice(4), inRest = rest.find(x=>x[0]===subId);
          return `<div class="chip-row ah-subs">${shown.map(chip).join('')}<span class="ah-more"><span class="filter-chip chip-sm ah-more-btn${inRest?' active':''}" role="button" aria-haspopup="true" aria-expanded="false">${inRest?inRest[1]:'More'} (${rest.length}) &#9662;</span><span class="ah-more-menu" hidden>${rest.map(chip).join('')}</span></span></div>`;
        })() : '');
    f.secs.forEach(x=>{ const w = wraps[x[0]]; if(w) w.hidden = (x[0]!==subId); });
    { const ab = AH_ABOUT[f.key], sa = f.secs.length>1 ? AH_SUB_ABOUT[subId] : null;
      aboutEl.innerHTML = (ab ? `<details class="ah-howto" open><summary>How to read this</summary><p>${ab.text}</p>${sa&&f.secs.length>1?`<p class="ah-subnote"><b>${(f.secs.find(x=>x[0]===subId)||[,''])[1]}:</b> ${sa}</p>`:''}</details>` : (sa ? `<p class="ah-subnote"><b>${(f.secs.find(x=>x[0]===subId)||[,''])[1]}:</b> ${sa}</p>` : ''));
      aboutEl.hidden = !aboutEl.innerHTML; }
    const t = document.getElementById(subId);
    if(t && t.classList.contains('sec-toggle')){
      const body = t.nextElementSibling;
      if(body && body.classList.contains('sec-body')){ body.hidden = false; t.classList.add('sec-open'); }
    }
    try{ if(window.visitCount) window.visitCount('/analytics/'+f.key+'/'+subId); }catch(e){}
    try{ if(window.modelOnShow) window.modelOnShow(subId); }catch(e){ console.error(e); }
    setTimeout(()=>{ try{ Object.values(_chartInstances).forEach(c=>c && c.resize && c.resize()); }catch(e){} window.dispatchEvent(new Event('resize')); }, 30);
  }
  hub.addEventListener('click', e=>{ const b = e.target.closest('.ah-tile'); if(b){ show(b.dataset.ah); window.scrollTo(0,0); } });
  bar.addEventListener('click', e=>{
    if(e.target.closest('.ah-back')){ show(null); window.scrollTo(0,0); return; }
    const mb = e.target.closest('.ah-more-btn');
    if(mb){ const m = mb.parentNode.querySelector('.ah-more-menu'); if(m){ m.hidden = !m.hidden; mb.setAttribute('aria-expanded', String(!m.hidden)); } return; }
    const c = e.target.closest('[data-sub]'); if(c) show(window.AH.open, c.dataset.sub);
  });
  document.addEventListener('click', e=>{ if(e.target.closest && e.target.closest('.ah-more')) return; document.querySelectorAll('.ah-more-menu').forEach(m=>{ m.hidden = true; }); });
  function fitAhHub(){ const h = document.querySelector('.ah-hub'); if(h) h.style.height = ''; }   // grouped hub takes its natural height
  window.addEventListener('resize', fitAhHub);
  window.analyticsHubShow = show;
  function pickedYears(){
    const all = Object.keys(MATCHUPS).map(Number).sort((a,b)=>a-b);
    const one = document.getElementById('analyticsYearSingle'), fr = document.getElementById('analyticsYearFrom'), to = document.getElementById('analyticsYearTo');
    if(fr && to && (fr.value || to.value)){ const a = fr.value ? +fr.value : all[0], z = to.value ? +to.value : all[all.length-1]; return {kind:'range', lo:Math.min(a,z), hi:Math.max(a,z)}; }
    if(one && one.value==='career') return {kind:'career', lo:all[0], hi:all[all.length-1]};
    const y = one && +one.value || all[all.length-1]; return {kind:'single', lo:y, hi:y};
  }
  function yearLabel(){ const p = pickedYears(); return p.kind==='career' ? 'every season (career)' : (p.kind==='range' ? `${p.lo}\u2013${p.hi}` : `the ${p.lo} season`); }
  const fire = (el, types)=>{ if(el) types.forEach(t=>el.dispatchEvent(new Event(t,{bubbles:true}))); };
  // Push the page-level season choice into the tools that have their own year controls
  function syncLinked(){
    const p = pickedYears();
    [['lbScopeType','lbYear','lbFromYear','lbToYear'],['llScopeType','llYear','llFromYear','llToYear']].forEach(([sc,yr,fr,to])=>{
      const scope = document.getElementById(sc); if(!scope) return;
      scope.value = p.kind==='career' ? 'career' : (p.kind==='range' ? 'range' : 'single');
      const y = document.getElementById(yr), a = document.getElementById(fr), b = document.getElementById(to);
      if(p.kind==='single' && y) y.value = String(p.lo);
      if(p.kind==='range'){ if(a) a.value = String(p.lo); if(b) b.value = String(p.hi); }
      fire(scope, ['change']);
    });
    [['gfYearFrom','gfYearTo'],['sfYearFrom','sfYearTo'],['tfYearFrom','tfYearTo']].forEach(([a,b])=>{
      const A = document.getElementById(a), B = document.getElementById(b); if(!A||!B) return;
      A.value = p.kind==='career' ? '' : String(p.lo); B.value = p.kind==='career' ? '' : String(p.hi);
      fire(A, ['input','change']); fire(B, ['input','change']);
    });
    const open = window.AH && window.AH.open, f = AH_FEATURES.find(x=>x.key===open);
    if(!f || f.key==='finder' || (f.secYears ? f.secYears[window.AH.sub] : f.years)) show(open, window.AH.sub);
  }
  ['analyticsYearSingle','analyticsYearFrom','analyticsYearTo'].forEach(id=>{ const el = document.getElementById(id); if(el) el.addEventListener('change', syncLinked); });
  window.analyticsHubFor = id=>{ const f = AH_FEATURES.find(x=>x.secs.some(y=>y[0]===id)); if(f) show(f.key, id); };
  show(null);
  syncLinked();
}
function polishPage(app){
  app.classList.toggle('wrap-wide', currentPage==='Current Season');
  collapseSections(app); if(currentPage==='Analytics') analyticsHubInit(app); if(typeof applyGlossaryFullTips==='function') applyGlossaryFullTips(app); mobilizeTables(app); collapseWideTables(app); renderMobileChips(); animateNumbers(app); updateJumpNavOffset(); updateJumpNavSpy();
}
(function(){
  let ticking=false;
  window.addEventListener('scroll', ()=>{ if(ticking) return; ticking=true; requestAnimationFrame(()=>{ ticking=false; updateJumpNavSpy(); }); }, {passive:true});
  window.addEventListener('resize', updateJumpNavOffset);
  const restore=[];
  window.addEventListener('beforeprint', ()=>{ document.querySelectorAll('.sec-body[hidden]').forEach(b=>{ b.hidden=false; restore.push(b); }); });
  window.addEventListener('afterprint', ()=>{ restore.splice(0).forEach(b=>{ b.hidden=true; }); });
})();

// Condense: descriptive subtitles and notes under a section title become an (i) hover tooltip on the title.
function condenseNotes(root){
  const app = root || document.getElementById("app"); if(!app) return;
  const mkTip = (host, text)=>{
    text = (text||"").replace(/\s+/g," ").trim(); if(!text) return;
    let ic = host.querySelector(":scope > .info-i");
    if(ic){ ic.setAttribute("data-tip", (ic.getAttribute("data-tip")+" "+text).slice(0,900)); return; }
    ic = document.createElement("span"); ic.className="info-i"; ic.innerHTML="&#9432;"; ic.setAttribute("data-tip", text.slice(0,900));
    host.appendChild(ic);
  };
  app.querySelectorAll(".section-title").forEach(t=>{
    t.querySelectorAll(":scope > .sub").forEach(sub=>{
      if(sub.id) return;
      mkTip(t, sub.textContent); sub.remove();
    });
  });
  app.querySelectorAll("p.note").forEach(p=>{
    if(p.id || p.querySelector("[id]") || p.classList.contains("no-print") || p.dataset.keep!==undefined) return;
    if(p.closest(".footnotes, .card, td, th, label, .odds-disclaimer, .hero, .statslab-controls, .chart-toolbar, .mgr-card, .report-card, details")) return;
    let host=null, between=0, el=p.previousElementSibling;
    while(el && between<=3){
      if(el.classList.contains("section-title")){ host=el; break; }
      between++; el=el.previousElementSibling;
    }
    if(!host){
      const pv=p.previousElementSibling;
      if(!pv || !pv.matches(".table-wrap,.chart-wrap,table,.heat-wrap,svg,canvas,div")) return;
      const all=[...app.querySelectorAll(".section-title, p.note")];
      const k=all.indexOf(p); let c=k-1;
      while(c>=0 && !all[c].classList.contains("section-title")){ c--; }
      if(c<0 || !all[c].parentElement.contains(p)) return;
      mkTip(all[c], p.textContent); p.remove(); return;
    }
    // leave the note if removing it would empty the section
    let n=p.nextElementSibling, other=false;
    while(n && !n.classList.contains("section-title")){ if(!(n.tagName==="P" && n.classList.contains("note"))){ other=true; break; } n=n.nextElementSibling; }
    let b=p.previousElementSibling; while(b && b!==host){ if(!(b.tagName==="P" && b.classList.contains("note"))) other=true; b=b.previousElementSibling; }
    if(!other) return;
    mkTip(host, p.textContent); p.remove();
  });
  app.querySelectorAll(".footnotes").forEach(f=>{
    if(f.dataset.wrapped) return; f.dataset.wrapped="1";
    const d=document.createElement("details"); d.className="th-collapse";
    const sm=document.createElement("summary"); sm.textContent="Notes & definitions"; d.appendChild(sm);
    while(f.firstChild) d.appendChild(f.firstChild);
    f.appendChild(d);
  });
}
(function(){
  const app = document.getElementById("app"); if(!app || typeof MutationObserver==="undefined") return;
  let t=null;
  new MutationObserver(()=>{ clearTimeout(t); t=setTimeout(()=>{ try{ condenseNotes(app); polishPage(app); }catch(e){} }, 120); }).observe(app,{childList:true,subtree:true});
})();
// Tables and notes that fill in after first paint (Analytics, simulations) get their hover definitions too.
(function(){
  const app = document.getElementById("app"); if(!app || typeof MutationObserver==="undefined") return;
  let t = null;
  new MutationObserver(()=>{ clearTimeout(t); t = setTimeout(()=>{ try{ applyGlossaryTips(app); }catch(e){} }, 150); }).observe(app, {childList:true, subtree:true});
})();
