/* Motion: scroll progress, header state, spring reveal, spotlight, hero parallax. */
(() => {
  const bar = $('#progress > i'), header = $('#siteHeader');
  let ticking = false;
  const onScroll = () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement, max = h.scrollHeight - h.clientHeight;
      if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? C.clamp(h.scrollTop / max, 0, 1) : 0) + ')';
      if (header) header.classList.toggle('is-scrolled', h.scrollTop > 8);
      ticking = false;
    });
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();

  /* Spring-driven scroll reveal with batch stagger */
  const items = $$('[data-reveal]');
  if (!C.reduced() && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('js-motion');
    let queue = [], flushing = false;
    const flush = () => {
      flushing = false; const batch = queue; queue = [];
      batch.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      batch.forEach((el, i) => { const done = () => { el.style.opacity = ''; el.style.transform = ''; el.removeAttribute('data-reveal'); }; setTimeout(done, 2600 + i * 70); setTimeout(() => {
        C.spring({ from: 1, to: 0, k: C.tok('--spring-k', 170), c: C.tok('--spring-c', 20), onUpdate: (p) => { el.style.opacity = String(C.clamp(1 - p, 0, 1)); el.style.transform = 'translateY(' + (p * 24).toFixed(2) + 'px)'; }, onDone: done });
      }, i * C.tok('--stagger-ms', 70)); });
    };
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); queue.push(e.target); } });
      if (queue.length && !flushing) { flushing = true; setTimeout(flush, 30); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach((el) => io.observe(el));
  } else items.forEach((el) => el.removeAttribute('data-reveal'));

  /* Spotlight: delegated pointer tracking */
  let raf = 0, pending = null;
  document.addEventListener('pointermove', (e) => {
    const t = e.target.closest && e.target.closest('.spot'); if (!t) return;
    pending = { t, x: e.clientX, y: e.clientY };
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; const r = pending.t.getBoundingClientRect(); pending.t.style.setProperty('--mx', (pending.x - r.left) + 'px'); pending.t.style.setProperty('--my', (pending.y - r.top) + 'px'); });
  }, { passive: true });

  /* Hero parallax: pointer + scroll, smoothed */
  const hero = $('.hero'); if (!hero || C.reduced()) return;
  const layers = $$('[data-depth]', hero).map((el) => ({ el, d: parseFloat(el.getAttribute('data-depth')) || 0 }));
  let tx = 0, ty = 0, cx = 0, cy = 0, visible = true, running = false;
  hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5; kick(); }, { passive: true });
  hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
  addEventListener('scroll', () => kick(), { passive: true });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); }).observe(hero);
  function kick() { if (!running && visible) { running = true; requestAnimationFrame(loop); } }
  function loop() {
    cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
    const r = hero.getBoundingClientRect(), sy = C.clamp(-r.top / Math.max(r.height, 1), -1, 1);
    layers.forEach(({ el, d }) => { el.style.transform = 'translate3d(' + (-cx * d * 40).toFixed(2) + 'px,' + (-cy * d * 28 + sy * d * 70).toFixed(2) + 'px,0)'; });
    if (visible && (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001)) requestAnimationFrame(loop); else running = false;
  }
  kick();
})();
