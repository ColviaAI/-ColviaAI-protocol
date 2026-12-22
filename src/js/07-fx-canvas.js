/* Hero constellation: palette-coloured particles with pointer attraction. One rAF loop; stops when the
   tab is hidden or the hero is off-screen; static single frame under reduced motion. */
(() => {
  const cv = $('#fx-canvas'), hero = $('.hero');
  if (!cv || !hero || !cv.getContext) return;
  const ctx = cv.getContext('2d'), cs = getComputedStyle(document.documentElement);
  const colA = cs.getPropertyValue('--c-accent').trim(), colB = cs.getPropertyValue('--c-accent-2').trim();
  let W = 0, H = 0, pts = [], running = false, visible = true, mx = 0, my = 0, near = false;
  const LINK = 120, PULL = 170;

  function layout() {
    const r = hero.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cap = W < 700 ? 34 : W < 1100 ? 56 : 84, n = Math.round(C.clamp(W / 16, 20, cap));
    while (pts.length < n) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, r: 1.1 + Math.random() * 1.4, b: Math.random() < 0.5 });
    pts.length = n; pts.forEach((p) => { p.x = Math.min(p.x, W); p.y = Math.min(p.y, H); });
  }
  function step() {
    for (const p of pts) {
      if (near) { const dx = mx - p.x, dy = my - p.y, d = Math.hypot(dx, dy); if (d < PULL && d > 1) { const f = (1 - d / PULL) * 0.06; p.vx += (dx / d) * f; p.vy += (dy / d) * f; } }
      p.vx *= 0.985; p.vy *= 0.985;
      const sp = Math.hypot(p.vx, p.vy); if (sp > 1.4) { p.vx = (p.vx / sp) * 1.4; p.vy = (p.vy / sp) * 1.4; }
      if (sp < 0.08) { p.vx += (Math.random() - 0.5) * 0.02; p.vy += (Math.random() - 0.5) * 0.02; }
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x += W; else if (p.x > W) p.x -= W; if (p.y < 0) p.y += H; else if (p.y > H) p.y -= H;
    }
  }
  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j], dx = a.x - b.x, dy = a.y - b.y; if (dx > LINK || dx < -LINK || dy > LINK || dy < -LINK) continue;
        const d = Math.hypot(dx, dy); if (d < LINK) { ctx.globalAlpha = (1 - d / LINK) * 0.35; ctx.strokeStyle = a.b ? colA : colB; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      if (near) { const d = Math.hypot(mx - a.x, my - a.y); if (d < PULL) { ctx.globalAlpha = (1 - d / PULL) * 0.5; ctx.strokeStyle = colA; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mx, my); ctx.stroke(); } }
    }
    for (const p of pts) { ctx.globalAlpha = 0.85; ctx.fillStyle = p.b ? colA : colB; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function loop() { if (!visible || document.hidden) { running = false; return; } step(); draw(); requestAnimationFrame(loop); }
  function kick() { if (!running && visible && !document.hidden) { running = true; requestAnimationFrame(loop); } }

  layout();
  if (C.reduced()) { draw(); addEventListener('resize', () => { layout(); draw(); }); return; }   // instant, motionless fallback
  hero.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = hero.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; near = true; }, { passive: true });
  hero.addEventListener('pointerleave', () => { near = false; });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  kick();
})();
