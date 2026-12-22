/* Live market: boosted Solana tokens -> per-token detail. Driven ONLY by the `market` register record. */
(() => {
  const rec = C.reg.market;
  const base = C.isStated(rec) ? rec.url.replace(/\/$/, '') : null;
  const last = new Map();                       // address -> last good token (kept when a refresh fails)
  let haveData = false;

  const pick = (pairs, addr) => {
    const mine = (pairs || []).filter((p) => p && p.chainId === 'solana' && p.baseToken && p.baseToken.address === addr);
    const pool = mine.length ? mine : (pairs || []).filter((p) => p && p.chainId === 'solana');
    return pool.sort((a, b) => ((b.liquidity && b.liquidity.usd) || 0) - ((a.liquidity && a.liquidity.usd) || 0))[0] || null;
  };
  const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) ? n : null; };

  async function cycle() {
    if (!base) { C.emit('market:error', { fatal: !haveData, reason: 'market source not stated' }); return false; }
    try {
      const boosts = await C.getJSON(base + '/token-boosts/top/v1');
      const seen = new Map();
      (Array.isArray(boosts) ? boosts : []).filter((b) => b && b.chainId === 'solana' && b.tokenAddress).forEach((b) => {
        const o = seen.get(b.tokenAddress);
        if (!o || (b.totalAmount || 0) > (o.totalAmount || 0)) seen.set(b.tokenAddress, b);
      });
      const top = [...seen.values()].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0)).slice(0, 10);
      if (!top.length) throw new Error('empty');
      let fresh = 0;
      const list = await Promise.all(top.map(async (b) => {
        const addr = b.tokenAddress;
        try {
          const p = pick(await C.getJSON(base + '/tokens/v1/solana/' + encodeURIComponent(addr)), addr);
          if (!p) throw new Error('no pair');
          fresh++;
          const t = {
            address: addr,
            symbol: (p.baseToken.symbol || '').trim() || addr.slice(0, 4),
            name: (p.baseToken.name || '').trim() || addr.slice(0, 8),
            logo: C.safeUrl((p.info && p.info.imageUrl) || b.icon),
            price: num(p.priceUsd), ch: num(p.priceChange && p.priceChange.h24),
            vol: num(p.volume && p.volume.h24), liq: num(p.liquidity && p.liquidity.usd),
            url: C.safeUrl(p.url || b.url),
          };
          last.set(addr, t); return t;
        } catch {
          return last.get(addr) || { address: addr, symbol: addr.slice(0, 4), name: addr.slice(0, 8), logo: C.safeUrl(b.icon), price: null, ch: null, vol: null, liq: null, url: C.safeUrl(b.url) };
        }
      }));
      if (!fresh && haveData) throw new Error('detail failed');   // keep last good board
      haveData = true;
      C.emit('market:data', list);
      return true;
    } catch (e) {
      C.emit('market:error', { fatal: !haveData, reason: String((e && e.message) || e) });
      return false;
    }
  }
  C.market = { start: () => C.poller(cycle, 60000) };
})();
