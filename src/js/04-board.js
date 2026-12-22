/* Market board + ticker + sidebar stats + own-token row #1. */
(() => {
  const rowsEl = $('#board-rows'), statusEl = $('#board-status'), statusTxt = $('#board-status-text');
  const track = $('#ticker-track'), tickerEl = $('#ticker'), own = $('#own-row');
  const ownCA = C.own.stated ? C.reg.ca.value : null;
  const rows = new Map();
  let tickKey = '';

  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  const letterOf = (s) => ((s || '?').replace(/[^A-Za-z0-9]/g, '')[0] || '?').toUpperCase();

  /* Logo chain: each url in order, then (optionally) the brand logo, then a letter tile. */
  function setLogo(box, urls, letter, withBrand) {
    const key = urls.join('|') + (withBrand ? '+b' : '');
    if (box._key === key) return; box._key = key;
    const chain = urls.filter(Boolean); if (withBrand && C.logoPath) chain.push(C.logoPath);
    const tile = document.createElement('span'); tile.className = 'tile t' + (hash(letter) % 3); tile.textContent = letter;
    box.replaceChildren(tile); box.classList.remove('is-brand');
    let i = 0;
    const next = () => {
      if (i >= chain.length) return;
      const u = chain[i++], img = new Image();
      img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onload = () => { if (box._key !== key) return; box.replaceChildren(img); box.classList.toggle('is-brand', u === C.logoPath); };
      img.onerror = next; img.src = u;
    };
    next();
  }

  function mkRow() {
    const a = document.createElement('a');
    a.className = 'row spot'; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.innerHTML = '<span class="c-rk"></span><span class="c-tk"><span class="logo-box"></span><span class="tk-txt"><span class="tk-sym"></span><span class="tk-name"></span></span></span><span class="c-px"></span><span class="c-ch"></span><span class="c-vol" data-lbl="Vol"></span><span class="c-liq" data-lbl="Liq"></span>';
    return a;
  }
  const q = (r, s) => r.querySelector(s);
  function setChange(el, v) { C.countTo(el, v, C.fmt.pct); el.classList.toggle('up', v != null && v > 0); el.classList.toggle('down', v != null && v < 0); }
  function fill(r, t, rank) {
    q(r, '.c-rk').textContent = String(rank);
    q(r, '.tk-sym').textContent = t.symbol; q(r, '.tk-name').textContent = t.name;
    setLogo(q(r, '.logo-box'), [t.logo], letterOf(t.symbol), false);
    C.countTo(q(r, '.c-px'), t.price, C.fmt.usd); setChange(q(r, '.c-ch'), t.ch);
    C.countTo(q(r, '.c-vol'), t.vol, C.fmt.big); C.countTo(q(r, '.c-liq'), t.liq, C.fmt.big);
    if (t.url) r.href = t.url; else r.removeAttribute('href');
  }

  /* Ticker (same live list) */
  function renderTicker(list) {
    if (!track) return;
    const key = list.map((t) => t.address).join(',');
    if (key !== tickKey) {
      tickKey = key; track.replaceChildren();
      for (let pass = 0; pass < 2; pass++) list.forEach((t) => {
        const el = document.createElement('span'); el.className = 'tick'; el.setAttribute('data-addr', t.address);
        if (pass) { el.setAttribute('data-dup', ''); el.setAttribute('aria-hidden', 'true'); }
        el.innerHTML = '<span class="logo-box"></span><span class="sym"></span><span class="px"></span><span class="chg"></span>';
        setLogo(q(el, '.logo-box'), [t.logo], letterOf(t.symbol), false);
        track.appendChild(el);
      });
      track.style.setProperty('--tick-dur', Math.max(30, list.length * 6) + 's');
    }
    const by = new Map(list.map((t) => [t.address, t]));
    $$('.tick', track).forEach((el) => {
      const t = by.get(el.getAttribute('data-addr')); if (!t) return;
      q(el, '.sym').textContent = t.symbol; q(el, '.px').textContent = C.fmt.usd(t.price);
      const c = q(el, '.chg'); c.textContent = C.fmt.pct(t.ch); c.className = 'chg ' + (t.ch > 0 ? 'up' : t.ch < 0 ? 'down' : '');
    });
  }

  function renderStats(list) {
    const s = (id) => $('#' + id);
    const sum = (k) => list.reduce((a, t) => a + (t[k] || 0), 0);
    C.countTo(s('stat-count'), list.length, C.fmt.int);
    C.countTo(s('stat-up'), list.filter((t) => t.ch > 0).length, C.fmt.int);
    C.countTo(s('stat-down'), list.filter((t) => t.ch < 0).length, C.fmt.int);
    C.countTo(s('stat-vol'), sum('vol'), C.fmt.big);
    C.countTo(s('stat-liq'), sum('liq'), C.fmt.big);
  }

  function renderPulse(list) {
    const best = (k, dir) => list.filter((t) => t[k] != null).sort((a, b) => dir * (b[k] - a[k]))[0];
    const set = (id, t, k, f) => { const w = $('#pl-' + id + '-who'), v = $('#pl-' + id + '-val'); if (!w || !v) return; if (!t) { w.textContent = '—'; v.textContent = '—'; return; } w.textContent = t.symbol; C.countTo(v, t[k], f); };
    set('gain', best('ch', 1), 'ch', C.fmt.pct); set('drop', best('ch', -1), 'ch', C.fmt.pct);
    set('vol', best('vol', 1), 'vol', C.fmt.big); set('liq', best('liq', 1), 'liq', C.fmt.big);
  }

  function renderBoard(list) {
    const items = list.filter((t) => !(ownCA && t.address === ownCA));   // own token never shown twice
    const first = !!$('.row.is-sk', rowsEl);
    const paint = () => {
      const keep = new Set();
      items.forEach((t, i) => {
        let r = rows.get(t.address), isNew = !r;
        if (isNew) { r = mkRow(); rows.set(t.address, r); r.style.setProperty('--i', String(i)); r.classList.add('is-in'); r.addEventListener('animationend', () => r.classList.remove('is-in'), { once: true }); }
        fill(r, t, i + 2); keep.add(t.address);
        if (rowsEl.children[i] !== r) rowsEl.insertBefore(r, rowsEl.children[i] || null);
      });
      rows.forEach((r, a) => { if (!keep.has(a)) { r.remove(); rows.delete(a); } });
    };
    if (first && !C.reduced()) {
      $$('.row.is-sk', rowsEl).forEach((r) => r.classList.add('is-out'));
      setTimeout(() => { $$('.row.is-sk', rowsEl).forEach((r) => r.remove()); paint(); }, 140);
    } else { $$('.row.is-sk', rowsEl).forEach((r) => r.remove()); paint(); }
  }

  function banner(msg) { if (!statusEl) return; statusEl.classList.toggle('is-on', !!msg); if (msg) statusTxt.textContent = msg; }

  C.on('market:data', (list) => { banner(''); renderBoard(list); renderTicker(list); renderStats(list); renderPulse(list); });
  C.on('market:error', ({ fatal }) => {
    if (fatal) {
      $$('.row.is-sk', rowsEl).forEach((r) => r.classList.add('is-error'));
      $$('.sk-tick', track).forEach((r) => r.classList.add('is-error'));
      ['stat-count', 'stat-up', 'stat-down', 'stat-vol', 'stat-liq', 'pl-gain-val', 'pl-drop-val', 'pl-vol-val', 'pl-liq-val'].forEach((id) => { const e = $('#' + id); if (e) e.textContent = '—'; });
      banner('Market source unreachable. Dashes show until it answers; retrying with backoff.');
    } else banner('The refresh missed. Showing the most recent healthy figures while retrying.');
  });

  /* Own row #1 */
  if (own && C.own.stated) {
    let ownSeen = false;
    C.on('own:data', (d) => {
      const sym = d.symbol || 'COLVIA';
      q(own, '.tk-sym').firstChild.nodeValue = sym; q(own, '.tk-name').textContent = d.name || 'Home token';
      setLogo(q(own, '.logo-box'), d.logos, letterOf(sym), true);
      const dash = '· · · · ·', put = (sel, v, f) => { const e = q(own, sel); if (v == null) { e._v = undefined; e.textContent = dash; e.classList.add('dots'); } else { e.classList.remove('dots'); C.countTo(e, v, f); } };
      put('.c-px', d.price, C.fmt.usd); put('.c-vol', d.vol, C.fmt.big); put('.c-liq', d.liq, C.fmt.big);
      const ch = q(own, '.c-ch'); if (d.ch == null) { ch._v = undefined; ch.textContent = dash; ch.classList.add('dots'); ch.classList.remove('up', 'down'); } else { ch.classList.remove('dots'); setChange(ch, d.ch); }
      if (d.url) { own.href = d.url; own.target = '_blank'; own.rel = 'noopener noreferrer'; own.removeAttribute('aria-disabled'); }
      own.removeAttribute('aria-busy'); ownSeen = true;
    });
  }
})();
