/* Chain slot (rpc register) + contract-address copy (ca register). */
(() => {
  const el = $('#stat-slot'), health = $('#stat-rpc'), rpc = C.reg.rpc;
  async function cycle() {
    if (!C.isStated(rpc)) return false;
    try {
      const j = await C.getJSON(rpc.url, { init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSlot', params: [{ commitment: 'finalized' }] }) } });
      if (typeof j.result !== 'number') throw new Error('bad result');
      C.countTo(el, j.result, C.fmt.int, 900); if (health) health.textContent = 'Reachable';
      return true;
    } catch { if (el) { el._v = undefined; el.textContent = '—'; } if (health) health.textContent = 'Unreachable'; return false; }
  }
  C.chain = { start: () => { if (el && C.isStated(rpc)) C.poller(cycle, 30000); } };

  /* Click-to-copy — armed only when the register states a CA (header bar and token section) */
  const live = $('#ca-live');
  if (!C.isStated(C.reg.ca) || !C.reg.ca.value) return;
  const fallbackCopy = (t) => { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok; };
  $$('button.ca').forEach((btn) => {
    const label = $('.ca-label', btn), addr = $('.ca-addr', btn); let timer = 0;
    btn.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(C.reg.ca.value); ok = true; } catch { ok = fallbackCopy(C.reg.ca.value); }
      clearTimeout(timer);
      btn.classList.toggle('is-copied', ok); label.textContent = ok ? 'Copied' : 'Press Ctrl+C';
      if (!ok) { const r = document.createRange(); r.selectNodeContents(addr); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      if (live) live.textContent = ok ? 'Contract address copied to clipboard' : 'Copy failed, address selected';
      timer = setTimeout(() => { btn.classList.remove('is-copied'); label.textContent = 'Copy'; if (live) live.textContent = ''; }, 1800);
    });
  });
})();
