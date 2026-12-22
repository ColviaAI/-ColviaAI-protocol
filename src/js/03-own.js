/* Own token (row #1). Pump.fun and DexScreener are fetched in parallel; neither waits for the other. */
(() => {
  const ca = C.reg.ca, stated = C.isStated(ca) && !!ca.value;
  const st = { dex: null, pump: null };
  const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; };
  const publish = () => {
    const d = st.dex, p = st.pump;
    C.emit('own:data', {
      symbol: (p && p.symbol) || (d && d.baseToken && d.baseToken.symbol) || null,
      name: (p && p.name) || (d && d.baseToken && d.baseToken.name) || null,
      logos: [p && C.safeUrl(p.image_uri), d && d.info && C.safeUrl(d.info.imageUrl)].filter(Boolean),
      price: d ? num(d.priceUsd) : null, ch: d ? num(d.priceChange && d.priceChange.h24) : null,
      vol: d ? num(d.volume && d.volume.h24) : null, liq: d ? num(d.liquidity && d.liquidity.usd) : null,
      url: d ? C.safeUrl(d.url) : null,
    });
  };
  async function cycle() {
    const dexBase = C.isStated(C.reg.market) ? C.reg.market.url.replace(/\/$/, '') : null;
    const pumpBase = C.isStated(C.reg.pump) ? C.reg.pump.url.replace(/\/$/, '') : null;
    const jobs = [];
    if (dexBase) jobs.push(C.getJSON(dexBase + '/latest/dex/tokens/' + encodeURIComponent(ca.value)).then((j) => {
      const pairs = ((j && j.pairs) || []).filter((x) => x.baseToken && x.baseToken.address === ca.value);
      const pool = pairs.length ? pairs : ((j && j.pairs) || []);
      st.dex = pool.sort((a, b) => ((b.volume && b.volume.h24) || 0) - ((a.volume && a.volume.h24) || 0))[0] || st.dex;
      publish(); return true;
    }));
    if (pumpBase) jobs.push(C.getJSON(pumpBase + '/coins/' + encodeURIComponent(ca.value), { tries: 2 }).then((j) => { st.pump = j || st.pump; publish(); return true; }));
    const res = await Promise.allSettled(jobs);          // independent: one failing never blocks the other
    return res.some((r) => r.status === 'fulfilled');
  }
  C.own = { stated, start: () => { if (stated) C.poller(cycle, 60000); } };
})();
