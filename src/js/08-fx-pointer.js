/* Pointer-only effects: cursor glow, magnetic buttons, 3D tilt. Skipped on touch and under reduced motion. */
(() => {
  if (C.reduced() || !C.fine()) return;
  const glow = $('#cursor-glow');
  if (glow) {
    let gx = 0, gy = 0, tx = 0, ty = 0, run = false;
    const loop = () => { gx += (tx - gx) * 0.16; gy += (ty - gy) * 0.16; glow.style.transform = 'translate3d(' + (gx - 180).toFixed(1) + 'px,' + (gy - 180).toFixed(1) + 'px,0)'; if (Math.abs(tx - gx) > 0.3 || Math.abs(ty - gy) > 0.3) requestAnimationFrame(loop); else run = false; };
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; tx = e.clientX; ty = e.clientY; if (!glow.classList.contains('on')) { gx = tx; gy = ty; glow.classList.add('on'); } if (!run) { run = true; requestAnimationFrame(loop); } }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => glow.classList.remove('on'));
  }
  const mag = C.tok('--magnet-px', 8);
  $$('.btn-primary, .btn-magnet').forEach((b) => {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); const x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); b.style.transform = 'translate3d(' + (x * mag).toFixed(1) + 'px,' + (y * mag).toFixed(1) + 'px,0)'; }, { passive: true });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
  const max = C.tok('--tilt-max', 8);
  $$('.tilt').forEach((card) => {
    let rx = 0, ry = 0, trx = 0, tryy = 0, run = false;
    const loop = () => {
      rx += (trx - rx) * 0.12; ry += (tryy - ry) * 0.12;
      card.style.transform = 'perspective(800px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
      if (Math.abs(trx - rx) > 0.02 || Math.abs(tryy - ry) > 0.02) requestAnimationFrame(loop); else { run = false; if (!trx && !tryy) card.style.transform = ''; }
    };
    const kick = () => { if (!run) { run = true; requestAnimationFrame(loop); } };
    card.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = card.getBoundingClientRect(); trx = -((e.clientY - r.top) / r.height - 0.5) * max * 2; tryy = ((e.clientX - r.left) / r.width - 0.5) * max * 2; kick(); }, { passive: true });
    card.addEventListener('pointerleave', () => { trx = 0; tryy = 0; kick(); });
  });
})();
