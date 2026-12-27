/* ============ Quadrant charts: every team as its own icon on a four-zone scatter ============ */
// One engine, several charts. Each chart names an x metric, a y metric, the four zone labels and the
// midlines (league average of the plotted teams unless a chart fixes one). Regular season only,
// weeks with a real score only, Team Methot never shown.
const QC_YEARS = ()=>Object.keys(MATCHUPS).map(Number).filter(y=>(MATCHUPS[y]||[]).some(w=>!w.playoff && w.g.some(x=>x[1]>0||x[3]>0))).sort((a,b)=>b-a);

function qcStats(years){
  const S = {};
  years.forEach(year=>{
    const weeks = (MATCHUPS[year]||[]).filter(w=>!w.playoff && w.w<=17 && w.g.some(x=>x[1]>0||x[3]>0));
    weeks.forEach((wk,wi)=>{
      const half = wi < weeks.length/2 ? 'a' : 'b';
      const scores = [];
      wk.g.forEach(([tA,sA,tB,sB])=>{
        const oA = ownerForTeam(year,tA), oB = ownerForTeam(year,tB);
        [[oA,sA,sB],[oB,sB,sA]].forEach(([o,pf,pa])=>{
          if(!o || o==='rm2') return;
          const s = S[o] = S[o] || {owner:o, pf:[], pa:[], w:0, g:0, apW:0, apG:0, h1:[], h2:[]};
          s.pf.push(pf); s.pa.push(pa); s.g++; s.w += pf>pa?1:pf===pa?.5:0;
          (half==='a'?s.h1:s.h2).push(pf); scores.push({o,pf});
        });
      });
      scores.forEach(me=>scores.forEach(ot=>{ if(me===ot) return; S[me.o].apG++; S[me.o].apW += me.pf>ot.pf?1:me.pf===ot.pf?.5:0; }));
    });
  });
  const mean = a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  const sd = a=>{ if(a.length<2) return 0; const m=mean(a); return Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/(a.length-1)); };
  let eff = {}; try{ benchPointsLeftByOwner(years).forEach(r=>{ eff[r.owner] = r.optimal ? r.actual/r.optimal : null; }); }catch(e){}
  return Object.values(S).filter(s=>s.g>=3).map(s=>({
    owner:s.owner, g:s.g, pf:mean(s.pf), pa:mean(s.pa), win:s.w/s.g, ap:s.apG?s.apW/s.apG:0.5, sd:sd(s.pf),
    h1:mean(s.h1), h2:mean(s.h2), eff:eff[s.owner]
  }));
}

const QC_PCT = v=>(v*100).toFixed(0)+'%', QC_PCT1 = v=>(v*100).toFixed(1)+'%', QC_PTS = v=>v.toFixed(1);
const QC_CHARTS = {
  luck:    {pill:'Record vs. Strength', title:'Record vs. Points Strength',
            sub:'Win% against All-Play%: the share of the league you would beat every week',
            x:{k:'ap', label:'All-Play Win% (strength)', f:QC_PCT}, y:{k:'win', label:'Actual Win%', f:QC_PCT}, mid:{x:0.5, y:0.5},
            zones:{tl:'RECORD FRAUDS?', tr:'LEGIT CONTENDERS', bl:'GETTING BULLIED', br:'SNAKE-BITTEN'},
            how:'Above the diagonal a team has won more than its scoring earns; below it, fewer.', diag:true},
  offdef:  {pill:'Offense vs. Defense', title:'Points For vs. Points Against',
            sub:'Per game. Up is better on defense: fewer points allowed',
            x:{k:'pf', label:'Points For per game', f:QC_PTS}, y:{k:'pa', label:'Points Against per game (fewer is up)', f:QC_PTS, inv:true},
            zones:{tl:'SOFT SCHEDULE', tr:'THE COMPLETE PACKAGE', bl:'STRUGGLING ON BOTH SIDES', br:'SHOOTOUT SPECIALISTS'},
            how:'Points against is mostly the opponent\'s scoring, so the top-left is as much schedule as skill.'},
  consist: {pill:'Consistency', title:'Scoring Level vs. Volatility',
            sub:'Average score against the week-to-week spread of that score',
            x:{k:'pf', label:'Average score', f:QC_PTS}, y:{k:'sd', label:'Standard deviation (higher is wilder)', f:QC_PTS},
            zones:{tl:'CHAOS AGENTS', tr:'BOOM OR BUST', bl:'FLAT AND STEADY', br:'MACHINES'},
            how:'A high average with a low spread is the safest way to win a playoff game.'},
  pace:    {pill:'First Half vs. Second', title:'First-Half vs. Second-Half Scoring',
            sub:'Average score in the first half of the played weeks against the second half',
            x:{k:'h1', label:'First-half average', f:QC_PTS}, y:{k:'h2', label:'Second-half average', f:QC_PTS},
            zones:{tl:'LATE BLOOMERS', tr:'ALWAYS ROLLING', bl:'STUCK IN THE MUD', br:'FADING FAST'},
            how:'Teams above the diagonal are scoring more now than they did early.', diag:true},
  lineup:  {pill:'Lineup Efficiency', title:'Lineup Efficiency vs. Scoring',
            sub:'Share of the best possible lineup actually started, against points per game',
            x:{k:'eff', label:'Lineup efficiency', f:QC_PCT1}, y:{k:'pf', label:'Points For per game', f:QC_PTS},
            zones:{tl:'THE ROSTER DOES THE WORK', tr:'ELITE MANAGERS', bl:'LEAVING POINTS BEHIND', br:'MAKING IT COUNT'},
            how:'Best lineup means the top scorers at each position among everyone rostered that week.'}
};
const QC_TINT = {tl:'rgba(52,92,150,.10)', tr:'rgba(56,142,60,.11)', bl:'rgba(176,40,48,.10)', br:'rgba(184,134,11,.13)'};
const QC_INK  = {tl:'#345c96', tr:'#1b6b30', bl:'#a82830', br:'#8a6414'};

function qcNiceTicks(lo, hi, n){
  const span = hi-lo, raw = span/n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1,2,2.5,5,10].map(m=>m*mag).find(s=>s>=raw) || raw;
  const out = []; for(let v=Math.ceil(lo/step)*step; v<=hi+1e-9; v+=step) out.push(+v.toFixed(6));
  return out;
}

function qcSvg(chartKey, years){
  const C = QC_CHARTS[chartKey], rows = qcStats(years).filter(r=>r[C.x.k]!=null && r[C.y.k]!=null);
  if(rows.length < 3) return '<p class="note">Not enough played weeks yet for this chart.</p>';
  const W=760, H=560, L=62, R=18, T=16, B=52, pw=W-L-R, ph=H-T-B;
  const ext = (k, mid)=>{ const v = rows.map(r=>r[k]); let lo=Math.min(...v, mid), hi=Math.max(...v, mid); const pad=(hi-lo)*0.2||1; return [lo-pad, hi+pad]; };
  const mean = k=>rows.reduce((a,r)=>a+r[k],0)/rows.length;
  const mx = C.mid&&C.mid.x!=null ? C.mid.x : mean(C.x.k), my = C.mid&&C.mid.y!=null ? C.mid.y : mean(C.y.k);
  let [x0,x1] = ext(C.x.k, mx), [y0,y1] = ext(C.y.k, my);
  if(C.diag){ const lo=Math.min(x0,y0), hi=Math.max(x1,y1); x0=y0=lo; x1=y1=hi; }   // same scale both ways so the diagonal means something
  const X = v=>L+(v-x0)/(x1-x0)*pw;
  const Y = v=>C.y.inv ? T+(v-y0)/(y1-y0)*ph : T+(1-(v-y0)/(y1-y0))*ph;
  const cx = X(mx), cy = Y(my);
  let s = `<svg class="qc-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${C.title}" style="display:block;max-width:100%;height:auto;font-family:inherit"><defs>`;
  rows.forEach(r=>{ s += `<clipPath id="qcc-${chartKey}-${r.owner}"><circle cx="0" cy="0" r="17"/></clipPath>`; });
  s += `</defs>`;
  // zone fills. "top" is up on screen; for an inverted y axis the low values sit at the top
  const topIsGood = true;
  s += `<rect x="${L}" y="${T}" width="${cx-L}" height="${cy-T}" fill="${QC_TINT.tl}"/><rect x="${cx}" y="${T}" width="${L+pw-cx}" height="${cy-T}" fill="${QC_TINT.tr}"/>`;
  s += `<rect x="${L}" y="${cy}" width="${cx-L}" height="${T+ph-cy}" fill="${QC_TINT.bl}"/><rect x="${cx}" y="${cy}" width="${L+pw-cx}" height="${T+ph-cy}" fill="${QC_TINT.br}"/>`;
  // grid + ticks
  qcNiceTicks(x0,x1,6).forEach(v=>{ const x=X(v); s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${T+ph}" stroke="#8a7f6a" stroke-opacity=".22" stroke-dasharray="1 4"/><text x="${x}" y="${T+ph+18}" text-anchor="middle" font-size="12" fill="#5d5546">${C.x.f(v)}</text>`; });
  qcNiceTicks(y0,y1,6).forEach(v=>{ const y=Y(v); s += `<line x1="${L}" x2="${L+pw}" y1="${y}" y2="${y}" stroke="#8a7f6a" stroke-opacity=".22" stroke-dasharray="1 4"/><text x="${L-8}" y="${y+4}" text-anchor="end" font-size="12" fill="#5d5546">${C.y.f(v)}</text>`; });
  if(C.diag){ s += `<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="#6b6250" stroke-opacity=".45" stroke-dasharray="2 5"/>`; }
  s += `<line x1="${cx}" x2="${cx}" y1="${T}" y2="${T+ph}" stroke="#5a5a64" stroke-width="1.4" stroke-dasharray="6 4"/><line x1="${L}" x2="${L+pw}" y1="${cy}" y2="${cy}" stroke="#5a5a64" stroke-width="1.4" stroke-dasharray="6 4"/>`;
  s += `<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#2b2418" stroke-opacity=".55"/>`;
  // zone labels (corners)
  const zl = (txt, x, y, anchor, col)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="13" font-weight="800" letter-spacing=".4" fill="${col}">${txt}</text>`;
  s += zl(C.zones.tl, L+10, T+20, 'start', QC_INK.tl) + zl(C.zones.tr, L+pw-10, T+20, 'end', QC_INK.tr) + zl(C.zones.bl, L+10, T+ph-10, 'start', QC_INK.bl) + zl(C.zones.br, L+pw-10, T+ph-10, 'end', QC_INK.br);
  // axis titles
  s += `<text x="${L+pw/2}" y="${H-10}" text-anchor="middle" font-size="14" font-weight="700" fill="#2b2418">${C.x.label}</text>`;
  s += `<text transform="translate(16 ${T+ph/2}) rotate(-90)" text-anchor="middle" font-size="14" font-weight="700" fill="#2b2418">${C.y.label}</text>`;
  // points: icon + name, with a simple collision pass for the labels
  const R_ICON = 17, pts = rows.map(r=>({r, x:X(r[C.x.k]), y:Y(r[C.y.k]), name:currentTeamName(r.owner)}));
  // icons that would sit on top of each other are eased apart (the tooltip keeps the real numbers)
  const minD = R_ICON*2+5;
  for(let it=0; it<40; it++){ let moved=false;
    for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
      let dx=pts[j].x-pts[i].x, dy=pts[j].y-pts[i].y, d=Math.hypot(dx,dy);
      if(d<minD){ if(d<0.01){ dx=1; dy=0; d=1; } const push=(minD-d)/2, ux=dx/d, uy=dy/d;
        pts[i].x-=ux*push; pts[i].y-=uy*push; pts[j].x+=ux*push; pts[j].y+=uy*push; moved=true; } }
    pts.forEach(p=>{ p.x=Math.min(L+pw-R_ICON-4, Math.max(L+R_ICON+4, p.x)); p.y=Math.min(T+ph-R_ICON-4, Math.max(T+R_ICON+4, p.y)); });
    if(!moved) break; }
  const boxes = pts.map(p=>({x1:p.x-R_ICON,y1:p.y-R_ICON,x2:p.x+R_ICON,y2:p.y+R_ICON}));
  const hit = (a,b)=>!(a.x2<b.x1||a.x1>b.x2||a.y2<b.y1||a.y1>b.y2);
  const zoneBox = (txt,x,y,anchor)=>{ const w=txt.length*8.4; return {x1:anchor==='end'?x-w:x, y1:y-14, x2:anchor==='end'?x:x+w, y2:y+4}; };
  const placed = [zoneBox(C.zones.tl,L+10,T+20,'start'), zoneBox(C.zones.tr,L+pw-10,T+20,'end'), zoneBox(C.zones.bl,L+10,T+ph-10,'start'), zoneBox(C.zones.br,L+pw-10,T+ph-10,'end')];
  pts.forEach((p,i)=>{
    const w = p.name.length*5.9+6, h = 13;
    const cands = [
      {dx:0, dy:R_ICON+12, a:'middle'}, {dx:0, dy:-R_ICON-5, a:'middle'},
      {dx:R_ICON+4, dy:4, a:'start'}, {dx:-R_ICON-4, dy:4, a:'end'},
      {dx:0, dy:R_ICON+26, a:'middle'}, {dx:0, dy:-R_ICON-19, a:'middle'}
    ];
    let pick = cands[0];
    for(const c of cands){
      const bx = c.a==='middle'? p.x+c.dx-w/2 : c.a==='start' ? p.x+c.dx : p.x+c.dx-w;
      const bb = {x1:bx, y1:p.y+c.dy-h+2, x2:bx+w, y2:p.y+c.dy+3};
      const inside = bb.x1>=L && bb.x2<=L+pw && bb.y1>=T && bb.y2<=T+ph;
      const clash = boxes.some((b,j)=>j!==i && hit(bb,b)) || placed.some(q=>hit(bb,q)) || hit(bb, boxes[i]);
      if(inside && !clash){ pick = c; p.box = bb; break; }
    }
    if(!p.box){ const c = pick, bx = c.a==='middle'? p.x+c.dx-w/2 : c.a==='start' ? p.x+c.dx : p.x+c.dx-w; p.box = {x1:bx,y1:p.y+c.dy-h+2,x2:bx+w,y2:p.y+c.dy+3}; }
    placed.push(p.box); p.lab = pick;
  });
  pts.forEach(p=>{
    const col = ownerColor(p.r.owner), src = TEAM_ICONS[p.r.owner];
    const tip = `${p.name}\n${C.x.label.split(' (')[0]}: ${C.x.f(p.r[C.x.k])}\n${C.y.label.split(' (')[0]}: ${C.y.f(p.r[C.y.k])}\n${p.r.g} games`;
    s += `<g><title>${tip.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</title><g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"><circle r="${R_ICON+2}" fill="#fff" stroke="${col}" stroke-width="2.2"/>`
       + (src ? `<image href="${src}" x="-${R_ICON}" y="-${R_ICON}" width="${R_ICON*2}" height="${R_ICON*2}" clip-path="url(#qcc-${chartKey}-${p.r.owner})" preserveAspectRatio="xMidYMid slice"/>` : `<text text-anchor="middle" y="4" font-size="11" font-weight="700" fill="${col}">${p.name.slice(0,2)}</text>`)
       + `</g><text x="${(p.x+p.lab.dx).toFixed(1)}" y="${(p.y+p.lab.dy).toFixed(1)}" text-anchor="${p.lab.a}" font-size="11" font-weight="700" fill="${col}" stroke="#fbf8ef" stroke-width="3" paint-order="stroke">${p.name.replace(/&/g,'&amp;')}</text></g>`;
  });
  return s + '</svg>';
}

function qcBody(chartKey, yearKey){
  const C = QC_CHARTS[chartKey], years = yearKey==='all' ? QC_YEARS() : [+yearKey];
  const label = yearKey==='all' ? 'all seasons combined' : `${yearKey}, regular season`;
  return `<div class="qc-title" style="margin:2px 0 8px"><b>${C.title}</b> <span class="note">${C.sub} &middot; ${label}</span></div>${qcSvg(chartKey, years)}
    <p class="note" style="margin:6px 0 0">Dashed lines mark the league average of the plotted teams${C.mid&&C.mid.x===0.5?' (50% on both axes)':''}. ${C.how} Hover or tap an icon for the numbers.</p>`;
}
function quadrantSection(id, opts){
  opts = opts || {};
  const years = QC_YEARS(); if(!years.length) return '';
  const year = opts.year!=null ? opts.year : years[0];
  const pills = Object.keys(QC_CHARTS).map((k,i)=>`<button type="button" class="chart-pill${i===0?' active':''}" data-qc-chart="${k}">${QC_CHARTS[k].pill}</button>`).join('');
  const sel = opts.picker ? `<select class="qc-year" aria-label="Season" style="margin-left:6px">${years.map(y=>`<option value="${y}">${y}</option>`).join('')}<option value="all">All seasons</option></select>` : '';
  return `<div id="${id}" class="section-title" style="margin-top:${opts.top||24}px;">${iconSvg('target')}Quadrant Charts <span class="sub">every team on one chart, split into four zones</span></div>
  <div class="qc-root" data-year="${year}" data-chart="luck">
    <div class="chart-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><div class="chart-pills">${pills}</div>${sel}</div>
    <div class="qc-body">${qcBody('luck', year)}</div>
  </div>`;
}
document.addEventListener('click', e=>{
  const b = e.target.closest && e.target.closest('[data-qc-chart]'); if(!b) return;
  const root = b.closest('.qc-root'); if(!root) return;
  root.dataset.chart = b.dataset.qcChart;
  root.querySelectorAll('[data-qc-chart]').forEach(x=>x.classList.toggle('active', x===b));
  root.querySelector('.qc-body').innerHTML = qcBody(root.dataset.chart, root.dataset.year);
});
document.addEventListener('change', e=>{
  if(!e.target.classList || !e.target.classList.contains('qc-year')) return;
  const root = e.target.closest('.qc-root'); root.dataset.year = e.target.value;
  root.querySelector('.qc-body').innerHTML = qcBody(root.dataset.chart, root.dataset.year);
});
