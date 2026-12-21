/* ============ MOBILE POLISH: chart defaults for phones and edge fades on scrolling tables ============ */
(function(){
  const phone = ()=>window.matchMedia && matchMedia('(max-width:640px)').matches;
  // Charts: bottom legends, smaller type, fewer ticks, taps that pick the nearest point.
  try{
    if(phone() && typeof Chart!=='undefined'){
      const d = Chart.defaults;
      d.font.size = 11;
      d.plugins.legend.position = 'bottom';
      Object.assign(d.plugins.legend.labels, {boxWidth:10, boxHeight:10, padding:8});
      d.interaction = Object.assign(d.interaction||{}, {mode:'nearest', intersect:false});
      d.elements.point.hitRadius = 14; d.elements.point.radius = Math.min(d.elements.point.radius||3, 3);
      d.plugins.tooltip.padding = 8; d.plugins.tooltip.caretSize = 6;
      ['category','linear'].forEach(k=>{ const sc = d.scales && d.scales[k]; if(sc){ sc.ticks = Object.assign(sc.ticks||{}, {maxTicksLimit:7, autoSkip:true, autoSkipPadding:10}); } });
    }
  }catch(e){}
  // Tables that scroll sideways get a fade on the side that has more.
  function wire(w){
    if(w.dataset.fade) return; w.dataset.fade = '1';
    const upd = ()=>{ const max = w.scrollWidth - w.clientWidth; w.classList.toggle('fade-r', max>4 && w.scrollLeft < max-4); w.classList.toggle('fade-l', max>4 && w.scrollLeft > 4); };
    w.addEventListener('scroll', upd, {passive:true}); w._fadeUpd = upd; upd();
  }
  function run(){
    if(!phone()) return;
    document.querySelectorAll('#app .table-wrap').forEach(w=>{ wire(w); w._fadeUpd && w._fadeUpd(); });
  }
  let q = false;
  const app = document.getElementById('app');
  if(app && window.MutationObserver) new MutationObserver(()=>{ if(!q){ q = true; setTimeout(()=>{ q = false; run(); }, 200); } }).observe(app,{childList:true,subtree:true});
  window.addEventListener('resize', ()=>setTimeout(run,100));
  window.addEventListener('load', ()=>setTimeout(run,400));
})();
