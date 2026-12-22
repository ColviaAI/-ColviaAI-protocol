/* Core: register access, event bus, formatting, spring solver, retry, poller. */
const C = { handlers: {} };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
C.reg = JSON.parse(document.getElementById('colvia-register').textContent);
C.isStated = (rec) => !!rec && rec.state === 'stated';
C.logoPath = document.documentElement.getAttribute('data-logo') || '';
const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
C.reduced = () => mqReduce.matches;
C.on = (n, f) => { (C.handlers[n] = C.handlers[n] || []).push(f); };
C.emit = (n, d) => { (C.handlers[n] || []).forEach((f) => { try { f(d); } catch (e) { console.error(e); } }); };
C.tok = (n, d) => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)); return isFinite(v) ? v : d; };
C.fine = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
C.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
C.safeUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
C.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Number formatting */
const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
C.fmt = {
  usd(n) {
    if (n == null || !isFinite(n)) return '—';
    if (n >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (n >= 1) return '$' + n.toFixed(2);
    if (n === 0) return '$0';
    const dp = Math.min(12, Math.max(2, 3 - Math.floor(Math.log10(n))));
    return '$' + n.toFixed(dp);
  },
  big(n) { return n == null || !isFinite(n) ? '—' : '$' + compactFmt.format(n); },
  pct(n) { return n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%'; },
  int(n) { return n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('en-US'); },
};

/* Damped spring solver (semi-implicit Euler, fixed 1/240 s sub-steps). */
C.spring = ({ from, to, k = 170, c = 22, m = 1, onUpdate, onDone }) => {
  let x = from, v = 0, last = performance.now(), raf = 0;
  const step = (now) => {
    let acc = Math.min((now - last) / 1000, 0.05); last = now;
    while (acc > 0) { const s = Math.min(1 / 240, acc); v += ((-k * (x - to) - c * v) / m) * s; x += v * s; acc -= s; }
    if (Math.abs(x - to) < 0.0008 && Math.abs(v) < 0.0008) { onUpdate(to); if (onDone) onDone(); return; }
    onUpdate(x); raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
};

/* JSON fetch with timeout + exponential backoff (base * 2^n + jitter). */
C.getJSON = async (url, opt = {}) => {
  const { tries = 3, base = 700, timeout = 10000, init } = opt;
  let err;
  for (let i = 0; i < tries; i++) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
    try {
      const r = await fetch(url, { ...init, signal: ac.signal, headers: { accept: 'application/json', ...((init && init.headers) || {}) } });
      clearTimeout(t);
      if (r.ok) return await r.json();
      err = new Error('HTTP ' + r.status);
      if (r.status !== 429 && r.status < 500) throw err;
    } catch (e) { clearTimeout(t); err = e; if (e && e.message && /^HTTP 4(?!29)/.test(e.message)) break; }
    if (i < tries - 1) await C.sleep(base * 2 ** i + Math.random() * 250);
  }
  throw err;
};

/* Poller: runs now, repeats every `ms`, doubles the wait after each failed cycle (cap x4),
   pauses while the tab is hidden, fires immediately on becoming visible. */
C.poller = (fn, ms = 60000, cap = 4) => {
  let timer = 0, running = false, streak = 0;
  const sched = () => { clearTimeout(timer); if (document.hidden) return; timer = setTimeout(run, ms * Math.min(2 ** streak, cap)); };
  const run = async () => {
    if (running || document.hidden) return;
    clearTimeout(timer); running = true;
    let ok = false; try { ok = (await fn()) !== false; } catch { ok = false; }
    running = false; streak = ok ? 0 : streak + 1; sched();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else run(); });
  run();
  return { run };
};

/* Count-up with flash on change. First paint counts up from zero; later updates tween from the old value. */
C.countTo = (el, to, fmt, dur = 700) => {
  if (to == null || !isFinite(to)) { el._v = undefined; el.textContent = '—'; return; }
  const from = el._v; el._v = to;
  if (el._stop) el._stop();
  if (from === to) { el.textContent = fmt(to); return; }
  const dir = from === undefined ? 0 : to > from ? 1 : -1;
  if (C.reduced()) { el.textContent = fmt(to); return; }
  const start = from === undefined ? 0 : from, t0 = performance.now();
  if (dir) { el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add(dir > 0 ? 'flash-up' : 'flash-down'); }
  let raf = 0;
  const tick = (now) => {
    const p = C.clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(start + (to - start) * e);
    if (p < 1) raf = requestAnimationFrame(tick); else el.textContent = fmt(to);
  };
  el._stop = () => cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
};
