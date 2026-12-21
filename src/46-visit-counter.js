/* ============ VISIT COUNTER: cookie-free page and tab counts through GoatCounter (off until a site code is set) ============ */
// GoatCounter sets no cookies and stores no personal data. To turn it on, create a free site at goatcounter.com and put its code here
// (the part before ".goatcounter.com"). Page changes and Analytics hub tabs are counted as paths such as /history/records-and-awards
// and /analytics/draft/jump-waiver, so the dashboard shows which pages and tabs get opened.
const VISIT_COUNTER = {goatcounter: ''};
(function(){
  let ready = false, queue = [];
  const send = path=>{ try{ window.goatcounter.count({path, title:document.title}); }catch(e){} };
  window.visitCount = function(path){ if(!VISIT_COUNTER.goatcounter) return; if(ready) send(path); else queue.push(path); };
  if(!VISIT_COUNTER.goatcounter) return;
  window.goatcounter = {no_onload:true, allow_local:false};
  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = 'https://'+VISIT_COUNTER.goatcounter+'.goatcounter.com/count';
  s.onload = ()=>{ ready = true; queue.splice(0).forEach(send); window.visitCount((location.hash||'#/').slice(1) || '/'); };
  document.head.appendChild(s);
  let last = '';
  window.addEventListener('hashchange', ()=>{ const p = (location.hash||'#/').slice(1) || '/'; if(p!==last){ last = p; window.visitCount(p); } });
})();
