/* FAQ accordion (smooth height via grid-rows transition) and intro sequence control. */
(() => {
  $$('.faq-q').forEach((b) => {
    const panel = document.getElementById(b.getAttribute('aria-controls')), item = b.closest('.faq-item');
    if (panel) panel.inert = true;
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!open)); item.classList.toggle('open', !open); if (panel) panel.inert = open;
    });
  });
  /* Intro: class `intro` is set by a head script; finite CSS animations (<= token budget). Skippable by any input. */
  const root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  const end = () => { root.classList.remove('intro'); ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => removeEventListener(ev, end)); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, end, { passive: true }));
  setTimeout(end, Math.min(C.tok('--intro-total-ms', 1500), 1600));
})();
