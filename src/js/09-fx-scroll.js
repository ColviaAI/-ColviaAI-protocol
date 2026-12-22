/* Scroll effects: word-by-word titles, path that draws on scroll, extra parallax layers, off-screen pause. */
(() => {
  const reduced = C.reduced();
  /* Off-screen pause: CSS animations inside [data-pause] freeze while the block is out of view. */
  if ('IntersectionObserver' in window) {
    const po = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '80px' });
    $$('[data-pause]').forEach((el) => po.observe(el));
  }
  if (reduced) { $('.step').forEach((el) => el.classList.add('is-on')); return; }   // fully drawn, no motion

  /* Word reveal */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.4 });
  $$('[data-split]').forEach((el) => {
    const text = el.textContent.trim(), words = text.split(/\s+/);
    el.replaceChildren();
    const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = text; el.appendChild(sr);
    words.forEach((w, i) => { const o = document.createElement('span'); o.className = 'w'; o.setAttribute('aria-hidden', 'true'); const s = document.createElement('span'); s.style.setProperty('--i', String(i)); s.textContent = w; o.appendChild(s); el.appendChild(o); el.appendChild(document.createTextNode(' ')); });
    el.classList.add('is-split'); io.observe(el);
  });

  /* Draw-on-scroll path + parallax, one scroll handler, only for blocks currently in view */
  const how = $('[data-draw]'), steps = how ? $$('.step', how) : [], lines = how ? $$('.how-line.draw line', how) : [];
  const par = $$('[data-parallax]').map((el) => ({ el, s: parseFloat(el.getAttribute('data-parallax')) || 0, vis: el.classList.contains('bg-mesh') }));
  if (how) document.documentElement.classList.add('js-draw');
  const vis = new IntersectionObserver((es) => es.forEach((e) => { const p = par.find((x) => x.el === e.target); if (p) p.vis = e.isIntersecting; if (e.target === how) howVis = e.isIntersecting; }), { rootMargin: '100px' });
  let howVis = false, ticking = false;
  par.forEach((p) => { if (!p.el.classList.contains('bg-mesh')) vis.observe(p.el); }); if (how) vis.observe(how);
  function frame() {
    ticking = false; const vh = innerHeight;
    if (how && howVis) {
      const r = how.getBoundingClientRect(), p = C.clamp((vh * 0.8 - r.top) / (r.height * 0.9), 0, 1);
      lines.forEach((l) => { l.style.strokeDashoffset = String(1 - p); });
      steps.forEach((s, i) => s.classList.toggle('is-on', p >= (i + 0.35) / steps.length));
    }
    par.forEach((p) => { if (!p.vis) return; const r = p.el.getBoundingClientRect(); const off = p.el.classList.contains('bg-mesh') ? scrollY * p.s * -1 : (r.top + r.height / 2 - vh / 2) * p.s; p.el.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0)'; });
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true }); addEventListener('resize', req); req();
})();
