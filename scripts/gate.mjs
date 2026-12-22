// Gate runner: verifies the built output ($COLVIA_OUT, default dist/) against the register ($COLVIA_REGISTER).
import sharp from 'sharp';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT, ADDR_SCAN, BASE58, paths, readRegister, isStated, readTokens, classifyAddress, handleOf, ICON_X, ICON_GH } from './lib.mjs';

const { out, reg: regPath } = paths();
const reg = readRegister(regPath), tokens = readTokens();
const read = (...p) => readFileSync(join(...p), 'utf8');
const html = existsSync(join(out, 'index.html')) ? read(out, 'index.html') : '';
const css = existsSync(join(out, 'assets/app.css')) ? read(out, 'assets/app.css') : '';
const js = existsSync(join(out, 'assets/app.js')) ? read(out, 'assets/app.js') : '';
const gates = [];
const gate = (name, fn) => gates.push({ name, fn });

const walk = (dir, skip = []) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); if (skip.includes(f)) return []; return statSync(p).isDirectory() ? walk(p, skip) : [p]; });
const srcFiles = walk(join(ROOT, 'src')).filter((p) => /\.(css|js|html|svg|json)$/.test(p));
const visibleText = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&middot;|&nbsp;/g, ' ');
const ca = isStated(reg.ca) ? reg.ca.value : null;

gate('G01 dist has index.html, assets/app.css, assets/app.js, favicon.svg', () => {
  for (const f of ['index.html', 'assets/app.css', 'assets/app.js', 'favicon.svg']) if (!existsSync(join(out, f))) throw new Error('missing ' + f);
});
gate('G02 original logo file copied into dist/brand and byte-identical', () => {
  const a = readFileSync(join(ROOT, 'brand', 'LOGO COLVIA PNG...png')), b = readFileSync(join(out, 'brand', 'colvia-logo.png'));
  if (!a.equals(b)) throw new Error('dist/brand/colvia-logo.png differs from source');
});
gate('G03 index.html references logo with correct relative path; every local ref resolves in dist', () => {
  if (!/<img src="brand\/logo-128\.png"/.test(html)) throw new Error('header logo not referenced as brand/logo-128.png');
  if (!/<img src="brand\/logo-512\.png"/.test(html)) throw new Error('hero logo not referenced');
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((r) => !/^(https?:|mailto:|data:)/.test(r));
  for (const r of refs) { if (r.startsWith('/')) throw new Error('absolute path: ' + r); if (!existsSync(join(out, r))) throw new Error('unresolved ref: ' + r); }
  if (/\{\{[A-Z0-9_]+\}\}/.test(html)) throw new Error('unfilled placeholder');
});
gate('G04 derived logos: square RGBA, premultiplied resize leaves no dark fringe', async () => {
  for (const n of [512, 128]) {
    const { data, info } = await sharp(join(out, 'brand', `logo-${n}.png`)).raw().toBuffer({ resolveWithObject: true });
    if (info.width !== n || info.height !== n || info.channels !== 4) throw new Error(`logo-${n} wrong shape ${info.width}x${info.height}x${info.channels}`);
    let sum = 0, cnt = 0;
    for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; if (a > 40 && a < 215) { sum += Math.max(data[i], data[i + 1], data[i + 2]); cnt++; } }
    if (cnt && sum / cnt < 90) throw new Error(`logo-${n} fringe too dark (mean max-channel ${(sum / cnt).toFixed(1)})`);
  }
});
gate('G05 favicon is 32x32 SVG, linked, and matches the logo pixel grid (IoU >= 0.88)', async () => {
  const svg = read(out, 'favicon.svg');
  if (!/width="32" height="32" viewBox="0 0 32 32"/.test(svg)) throw new Error('not 32x32');
  if (!/<link rel="icon" type="image\/svg\+xml" href="favicon\.svg">/.test(html)) throw new Error('favicon not linked');
  const A = await sharp(Buffer.from(svg), { density: 288 }).resize(128, 128).ensureAlpha().raw().toBuffer();
  const logo = await sharp(join(ROOT, 'brand', 'LOGO COLVIA PNG...png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = logo.info.width; let x0 = W, y0 = W, x1 = 0, y1 = 0;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (logo.data[(y * W + x) * 4 + 3] >= 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const B = await sharp(join(ROOT, 'brand', 'LOGO COLVIA PNG...png')).ensureAlpha().extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).resize(128, 128).raw().toBuffer();
  let inter = 0, uni = 0; for (let i = 3; i < A.length; i += 4) { const a = A[i] >= 128, b = B[i] >= 128; if (a && b) inter++; if (a || b) uni++; }
  const iou = inter / uni; if (iou < 0.88) throw new Error('IoU ' + iou.toFixed(3)); return 'IoU ' + iou.toFixed(3);
});
gate('G06 colour literals live only in src/tokens.css', () => {
  const bad = [];
  for (const f of srcFiles) { if (f.endsWith('tokens.css')) continue; const t = readFileSync(f, 'utf8'); if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])|\brgba?\(|\bhsla?\(/.test(t.replace(/#(?:ca|add)\b/g, ''))) bad.push(relative(ROOT, f)); }
  if (bad.length) throw new Error('literals in: ' + bad.join(', '));
  const need = ['accent', 'accent-mid', 'accent-2', 'bg', 'bg-raised', 'bg-deep', 'text', 'text-body', 'warm'];
  for (const k of need) if (!tokens[k]) throw new Error('token missing: ' + k);
  if (!new RegExp(`name="theme-color" content="${tokens.bg}"`).test(html)) throw new Error('theme-color not from tokens');
});
gate('G07 no ch units anywhere in CSS/inline styles', () => { if (/[\d.]ch\b/.test(css + html)) throw new Error('ch unit found'); });
gate('G08 zero dates/timestamps/"as of"/"checked" in visible copy and runtime strings', () => {
  const pats = [/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d/i, /\b(19|20)\d{2}\b/, /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/, /\b\d{1,2}:\d{2}/, /\bas of\b|\bchecked\b|\bupdated\b|\blast (refresh|sync)/i, /new Date\(|toLocale(Date|Time)String|Date\.now\(/];
  for (const p of pats) { if (p.test(visibleText)) throw new Error('date-like in copy: ' + p); if (p.test(js)) throw new Error('date-like in runtime: ' + p); }
});
gate('G09 repo hygiene: no CLAUDE.md, no .claude/, no AI attribution', () => {
  for (const f of ['CLAUDE.md', '.claude']) if (existsSync(join(ROOT, f))) throw new Error(f + ' present');
  const skip = ['node_modules', 'brand', 'reference', '.tmp', 'package-lock.json', 'dist'];
  const attr = /co-authored-by|generated (with|by)|\bclaude\b|anthropic|\bchatgpt\b|openai|ai-generated|written by ai/i;
  for (const f of walk(ROOT, skip)) { if (!/\.(md|json|mjs|js|css|html|svg|txt)$|LICENSE$|\.gitignore$/.test(f)) continue; if (f.endsWith('gate.mjs')) continue; if (attr.test(readFileSync(f, 'utf8'))) throw new Error('attribution string in ' + relative(ROOT, f)); }
});
gate('G10 address scanner: address-shaped strings match the stated registry; CA exempt; 0x never blanket-rejected', () => {
  const probeOx = '0x' + 'ab'.repeat(20);
  if (classifyAddress(probeOx, { t: { state: 'stated', value: probeOx } }) !== 'registered') throw new Error('stated 0x address wrongly rejected');
  if (classifyAddress(probeOx, { t: { state: 'absent', value: probeOx } }) !== 'unregistered') throw new Error('unstated 0x address wrongly accepted');
  const hits = new Set();
  for (const [name, t] of [['index.html', html.replace(/<script type="application\/json"[\s\S]*?<\/script>/, '')], ['app.js', js], ['app.css', css], ...srcFiles.filter((f) => !f.endsWith('register.json')).map((f) => [relative(ROOT, f), readFileSync(f, 'utf8')])]) {
    for (const m of t.matchAll(ADDR_SCAN)) { if (m[0] === ca) continue; if (classifyAddress(m[0], reg) !== 'registered') hits.add(name + ': ' + m[0]); }
  }
  if (hits.size) throw new Error('unregistered address-shaped strings: ' + [...hits].join('; '));
});
gate('G11 social links: stated -> real href + derived handle; absent/unconfirmed -> inert, zero href', () => {
  for (const [k, label, d] of [['x', 'X', ICON_X], ['github', 'GitHub', ICON_GH]]) {
    const m = html.match(new RegExp(`<(a|span) class="social[^"]*" data-social="${k}"[^>]*>`));
    if (!m) throw new Error(k + ' icon missing');
    if (!html.includes(d)) throw new Error(k + ' official path missing');
    if (isStated(reg[k])) { if (m[1] !== 'a' || !m[0].includes(`href="${reg[k].url}"`)) throw new Error(k + ' stated but not linked'); const h = handleOf(reg[k].url); if (h && !m[0].includes(h)) throw new Error('handle not derived'); }
    else if (m[1] !== 'span' || /href=/.test(m[0]) || !/is-inert/.test(m[0])) throw new Error(k + ' not inert');
  }
  const hdr = html.match(/<div class="hdr-right">[\s\S]*?<div class="socials">([\s\S]*?)<\/div>\s*<\/div>/);
  if (!hdr || (hdr[1].match(/data-social=/g) || []).length !== 2) throw new Error('both icons must sit in header top-right');
  if (/<a[^>]+href="https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|github\.com)/.test(html) && !isStated(reg.x) && !isStated(reg.github)) throw new Error('stray social href');
});
gate('G12 CA slot: first block under the header, large font, stated -> copy button, absent -> inert (no button, no address)', () => {
  if (html.indexOf('id="ca"') > html.indexOf('<main')) throw new Error('CA slot not at top');
  if (!/\.ca-addr\s*\{[^}]*clamp\([^;]*24px\)/.test(css)) throw new Error('CA font not large');
  const full = (html.match(new RegExp(ca || '__none__', 'g')) || []).length;
  if (ca) { if (!/<button type="button" class="ca" id="ca"/.test(html)) throw new Error('stated but no copy button'); if (!html.includes(`<span class="ca-addr">${ca}</span>`)) throw new Error('full address not rendered'); if (!/navigator\.clipboard\.writeText/.test(js) || !/Copied/.test(js)) throw new Error('copy feedback missing'); }
  else { if (/<button[^>]*id="ca"/.test(html)) throw new Error('absent but button rendered'); if (!/class="ca is-inert"[^>]*aria-disabled="true"/.test(html)) throw new Error('slot not inert'); if (full) throw new Error('address leaked'); }
});
gate('G13 own token row #1: branch matches CA state; brand logo (not tile); ownPulse; reduced-motion off', () => {
  const m = html.match(/<(a|div) class="row own[^"]*" id="own-row"[^>]*>/);
  if (!m) throw new Error('own row missing');
  if (!html.includes('class="logo-box is-brand"><img src="brand/logo-128.png"')) throw new Error('own row must use brand logo');
  if ((html.match(/· · · · ·/g) || []).length < 4) throw new Error('placeholder dots missing');
  if (ca) { if (m[1] !== 'a' || /href=/.test(m[0])) throw new Error('stated row must be an anchor with no href until data'); if (!/data-own="stated"/.test(m[0])) throw new Error('state attr'); }
  else if (m[1] !== 'div' || /href=|tabindex/.test(m[0]) || !/aria-disabled="true"/.test(m[0]) || !/is-placeholder/.test(m[0])) throw new Error('absent row must be non-clickable placeholder');
  if (!/\.row\.own\s*\{[^}]*border-left:\s*2px solid var\(--color-accent\)[^}]*animation:\s*ownPulse/.test(css)) throw new Error('own style');
  if (!/@keyframes ownPulse/.test(css)) throw new Error('ownPulse missing');
  if (!/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.row\.own\s*\{\s*animation:\s*none/.test(css)) throw new Error('own reduced-motion');
  if (!/img\.onerror = next/.test(js) || !/class = 'tile/.test(js.replace(/\s+/g, ' ').replace(/className = 'tile t'/, "class = 'tile"))) throw new Error('logo/tile fallback chain missing');
});
gate('G14 pump.fun fetched in parallel with DexScreener (never blocked on one another); dedup of own token in trending', () => {
  const own = read(ROOT, 'src/js/03-own.js'), board = read(ROOT, 'src/js/04-board.js');
  if (!/Promise\.allSettled\(jobs\)/.test(own) || /await\s+C\.getJSON\(pumpBase/.test(own) || !/frontend-api\.pump\.fun/.test(readFileSync(regPath, 'utf8'))) throw new Error('parallel fetch contract');
  if (!/latest\/dex\/tokens\//.test(own) || !/volume && a\.volume\.h24|b\.volume && b\.volume\.h24/.test(own)) throw new Error('dex pair selection by volume.h24');
  if (!/t\.address === ownCA/.test(board)) throw new Error('dedupe missing');
});
gate('G15 market module is independent of CA state; polls 60s, pauses hidden, immediate on visible, backoff, last-good kept', () => {
  const m = read(ROOT, 'src/js/02-market.js');
  if (/\.ca\b|reg\.ca|C\.own|ownCA/.test(m)) throw new Error('market touches CA state');
  if (!/chainId === 'solana'/.test(m) || !/slice\(0, 10\)/.test(m) || !/totalAmount/.test(m) || !/token-boosts\/top\/v1/.test(m) || !/tokens\/v1\/solana\//.test(m)) throw new Error('market contract');
  if (!/60000/.test(m) || !/visibilitychange/.test(js) || !/document\.hidden/.test(js) || !/2 \*\* i/.test(js) || !/last\.get\(addr\)/.test(m)) throw new Error('polling contract');
  if (!/\.sk\b/.test(css) || !/@keyframes shimmer/.test(css) || !/is-error/.test(css)) throw new Error('skeleton/dash states');
});
gate('G16 motion: scroll progress, spring solver, parallax, spotlight, count-up flash, live pill, marquee', () => {
  const need = [[html, /id="progress"/], [js, /C\.spring = /], [js, /data-depth/], [js, /--mx/], [js, /flash-up/], [css, /@keyframes livePulse/], [css, /@keyframes tickerMove/], [css, /\.spot::after/], [css, /position: fixed;[^}]*height: 3px/], [html, /class="live-dot"/]];
  for (const [src, re] of need) if (!re.test(src)) throw new Error('missing ' + re);
});
gate('G17 prefers-reduced-motion: global animation/transition kill + JS bypass', () => {
  if (!/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*, \*::before, \*::after\s*\{[^}]*animation: none !important[^}]*transition: none !important/.test(css)) throw new Error('global fallback');
  if (!/prefers-reduced-motion: reduce/.test(js) || !/C\.reduced\(\)/.test(js)) throw new Error('JS bypass');
});
gate('G18 tap targets >= 44px declared for social, buttons, nav, CA, footer links', () => {
  for (const re of [/\.social\s*\{[^}]*width: 44px; height: 44px/, /\.btn\s*\{[^}]*min-height: 44px/, /\.hdr-nav a\s*\{[^}]*min-height: 44px/, /\.ca\s*\{[^}]*min-height: 44px/, /\.foot-nav a\s*\{[^}]*min-height: 44px/, /\.brand\s*\{[^}]*min-height: 44px/]) if (!re.test(css)) throw new Error('missing ' + re);
});
gate('G19 repo docs: README, whitepaper, MIT LICENSE (COLVIA, 2026)', () => {
  for (const f of ['README.md', 'docs/whitepaper.md', 'LICENSE']) if (!existsSync(join(ROOT, f))) throw new Error('missing ' + f);
  if (!/MIT License/.test(read(ROOT, 'LICENSE')) || !/Copyright \(c\) 2026 COLVIA/.test(read(ROOT, 'LICENSE'))) throw new Error('LICENSE content');
  const rd = read(ROOT, 'README.md'); if (!/colvia\.xyz/.test(rd) || !/Solana/.test(rd) || !/badge/i.test(rd)) throw new Error('README content');
});
gate('G20 no external scripts/fonts; deploy output is dist/', () => {
  if (/<script[^>]+src="https?:/.test(html) || /@import|fonts\.googleapis/.test(css + html)) throw new Error('external asset');
  if (!(process.env.COLVIA_OUT) && out !== join(ROOT, 'dist')) throw new Error('out is not dist/');
});

gate('G21 every @keyframes is applied to an element and covered by the reduced-motion kill; values match studied reference', () => {
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  for (const n of names) { const used = new RegExp('animation:[^;]*\\b' + n + '\\b').test(css) || (n.startsWith('flash') && /flash-up|flash-down/.test(js) && /\.flash-(up|down)\s*\{[^}]*animation/.test(css)); if (!used) throw new Error('keyframes not applied: ' + n); }
  if (!/animation: shimmer 1\.5s infinite/.test(css)) throw new Error('shimmer must be 1.5s');
  if (!/animation: titleShimmer 9s linear infinite/.test(css) || !/animation: livePulse 2s ease-in-out infinite/.test(css) || !/animation: pageIn 0\.3s ease-out/.test(css) || !/animation: rowIn 0\.3s ease-out both/.test(css) || !/calc\(var\(--i, 0\) \* 40ms\)/.test(css)) throw new Error('reference timing mismatch');
  if (!/a\.row:hover \{[^}]*translateY\(-1px\)/.test(css) || !/scroll-snap-type: x proximity/.test(css)) throw new Error('hover lift / snap mismatch');
  return names.length + ' keyframes';
});

const allCss = () => ['tokens.css', 'css/base.css', 'css/layout.css', 'css/sections.css', 'css/fx.css'].map((f) => read(ROOT, 'src', f)).join('\n');
gate('G22 new sections present: features(8 cards), how(4 steps + draw lines), live pulse, token, FAQ, CTA, two opposite marquee bands', () => {
  for (const id of ['features', 'how', 'pulse', 'token', 'faq']) if (!html.includes('id="' + id + '"')) throw new Error('missing #' + id);
  if ((html.match(/class="fcard /g) || []).length !== 8) throw new Error('need 8 feature cards');
  const icons = [...html.matchAll(/<span class="ficon"><svg[^>]*>(.*?)<\/svg>/g)].map((m) => m[1]); if (new Set(icons).size !== 8) throw new Error('feature icons must be distinct');
  if ((html.match(/class="step spot"/g) || []).length !== 4 || !/how-line how-h draw/.test(html) || !/how-line how-v draw/.test(html)) throw new Error('how-it-works structure');
  if ((html.match(/aria-expanded="false" aria-controls="fa\d"/g) || []).length < 5) throw new Error('faq buttons');
  if (!/class="band" data-pause/.test(html) || !/class="band rev" data-pause/.test(html) || !/animation: tickerMoveRev/.test(css)) throw new Error('opposite bands');
  if (!/id="cta-title"/.test(html)) throw new Error('cta');
});
gate('G23 live pulse strip uses only fetched market data (no typed figures)', () => {
  const sec = html.match(/<section class="section" id="pulse"[\s\S]*?<\/section>/)[0];
  if (/\d/.test(sec.replace(/id="[^"]*"|class="[^"]*"|aria-labelledby="[^"]*"/g, '').replace(/<[^>]+>/g, ''))) throw new Error('digits typed into pulse section');
  if (!/renderPulse\(list\)/.test(js) || !/market:data/.test(js)) throw new Error('pulse not driven by market:data');
});
gate('G24 trade/chart button: no href and inert while CA absent; derived link only when stated', () => {
  if (ca) { if (!new RegExp('<a class="btn btn-primary" href="https://dexscreener\\.com/solana/' + ca + '"').test(html)) throw new Error('stated chart link'); }
  else { const m = html.match(/<button[^>]*id="chart-btn"[^>]*>/); if (!m || !/disabled/.test(m[0]) || /href=/.test(m[0])) throw new Error('chart button must be disabled with no href'); if (/<a[^>]*>\s*Open chart/.test(html)) throw new Error('chart anchor while absent'); }
  if (/\b(buy|swap)\b/i.test(visibleText)) throw new Error('buy/swap wording present');
  const socs = [...html.matchAll(/<(a|div) class="soc-card[^"]*" data-social-card="(\w+)"[^>]*>/g)]; if (socs.length !== 2) throw new Error('social cards missing');
  for (const [m, tag, k] of socs) { if (isStated(reg[k])) { if (tag !== 'a' || !/href=/.test(m)) throw new Error(k + ' card'); } else if (tag !== 'div' || /href=/.test(m) || !/aria-disabled="true"/.test(m)) throw new Error(k + ' card must be inert'); }
  if (!html.includes('id="ca2"')) throw new Error('token-section CA slot missing');
});
gate('G25 intro <= 1.6s, skippable, never blocks; canvas capped, paused off-screen/hidden, single rAF loop, static under reduced motion', () => {
  const tk = read(ROOT, 'src/tokens.css'), intro = +(tk.match(/--intro-total-ms:\s*(\d+)/) || [])[1]; if (!(intro > 0 && intro <= 1600)) throw new Error('intro budget ' + intro);
  const cssAll = allCss(); const durs = [...cssAll.matchAll(/\.intro[^{]*\{[^}]*animation:\s*[\w-]+\s+([\d.]+)s/g)].map((m) => +m[1]); if (!durs.length || Math.max(...durs) > 1.3) throw new Error('intro animation too long');
  const fi = read(ROOT, 'src/js/10-faq-intro.js'); if (!/pointerdown/.test(fi) || !/keydown/.test(fi) || !/setTimeout\(end/.test(fi)) throw new Error('intro not skippable/timed');
  const cv = read(ROOT, 'src/js/07-fx-canvas.js');
  if (!/const cap = W < 700 \? \d+/.test(cv) || !/IntersectionObserver/.test(cv) || !/document\.hidden/.test(cv) || (cv.match(/requestAnimationFrame\(loop\)/g) || []).length !== 2 || !/C\.reduced\(\)/.test(cv)) throw new Error('canvas contract');
  if (!/pointerType !== 'mouse'/.test(cv)) throw new Error('canvas pointer: touch must skip attraction');
});
gate('G26 reduced motion: every new effect (intro, canvas, glow, magnet, tilt, split, draw, parallax, bands, borders, FAQ) has a zero-motion fallback', () => {
  const cssAll = allCss(), m = cssAll.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*?\.cursor-glow[\s\S]*?\n\}/); if (!m) throw new Error('fx reduced block missing');
  for (const s of ['.cursor-glow', '.bg-mesh', '.band', '.gb::before', '.iw', '.fcard', '.faq-a', '.sec-title .w', '.how-line line']) if (!m[0].includes(s)) throw new Error('not covered: ' + s);
  for (const f of ['08-fx-pointer.js', '09-fx-scroll.js', '07-fx-canvas.js']) if (!/C\.reduced\(\)|reduced\)/.test(read(ROOT, 'src/js', f))) throw new Error(f + ' lacks reduced-motion bypass');
  if (!/matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches/.test(html)) throw new Error('intro head script must honour reduced motion');
  if (!/@media \(hover: none\), \(pointer: coarse\) \{ \.cursor-glow \{ display: none/.test(cssAll)) throw new Error('touch skip for glow');
  if (!/C\.fine\(\)/.test(read(ROOT, 'src/js/08-fx-pointer.js'))) throw new Error('pointer effects must be fine-pointer only');
});
gate('G27 motion tokens live in tokens.css only (no cubic-bezier or literal spring numbers elsewhere in CSS)', () => {
  for (const f of ['css/base.css', 'css/layout.css', 'css/sections.css', 'css/fx.css']) if (/cubic-bezier\(/.test(read(ROOT, 'src', f))) throw new Error('cubic-bezier outside tokens in ' + f);
  for (const t of ['--ease-spring', '--ease-out', '--spring-k', '--spring-c', '--stagger-ms', '--tilt-max', '--magnet-px', '--intro-total-ms']) if (!read(ROOT, 'src/tokens.css').includes(t + ':')) throw new Error('token missing ' + t);
});
gate('G28 new keyframes animate transform/opacity only (documented exceptions: paint-only legacy + gbSpin ring)', () => {
  const ok = new Set(['shimmer', 'titleShimmer', 'livePulse', 'ownPulse', 'flashUp', 'flashDown', 'gbSpin', 'bgDriftA', 'bgDriftB', 'meshA', 'meshB', 'meshC', 'pageIn', 'rowIn', 'spin', 'floaty', 'tickerMove', 'tickerMoveRev', 'wordIn', 'logoIn', 'meshSettle', 'copyPop']);
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n?\}\s*(?=@|\.|\/\*|$|\n)/g)) { if (!ok.has(m[1])) throw new Error('unreviewed keyframes ' + m[1]); }
  for (const n of ['wordIn', 'logoIn', 'meshSettle', 'copyPop', 'bgDriftA', 'bgDriftB', 'tickerMoveRev']) { const b = css.match(new RegExp('@keyframes ' + n + '\\s*\\{[^@]*?\\}\\s*\\}|@keyframes ' + n + '[^\\n]*')); if (b && /\b(width|height|top|left|margin|padding|box-shadow)\s*:/.test(b[0])) throw new Error(n + ' animates layout props'); }
});
gate('G29 every referenced asset (img/css url/icon) is local and copied into dist; no external image or font', () => {
  for (const m of (html + css).matchAll(/url\(\s*["']?([^"')]+)/g)) { if (/^data:|^#|^%23/.test(m[1])) continue; if (/^(https?:)?\/\//.test(m[1])) throw new Error('external url() ' + m[1]); if (!existsSync(join(out, 'assets', m[1])) && !existsSync(join(out, m[1]))) throw new Error('unresolved url() ' + m[1]); }
  if (/<img[^>]+src="https?:/.test(html) || /<link[^>]+href="https?:/.test(html) || /@font-face|fonts\.g/.test(css)) throw new Error('external image/font');
});
gate('G30 no horizontal overflow primitives; page weight reported', () => {
  if (!/body \{[^}]*overflow-x: hidden/.test(css) || !/main \{[^}]*overflow-x: clip/.test(css) || /width:\s*100vw/.test(css)) throw new Error('overflow guard (body hidden + main clip: orbs/bands must not widen the layout viewport)');
  if (!/\.foot-nav a\s*\{[^}]*min-width: 44px/.test(css)) throw new Error('footer link min-width 44');
  const kb = (n) => (n / 1024).toFixed(1), gz = (s) => gzipSync(Buffer.from(s)).length;
  const imgs = walk(join(out, 'brand')).reduce((a, f) => a + statSync(f).size, 0), srcLogo = statSync(join(out, 'brand', 'colvia-logo.png')).size;
  const note = 'JS ' + kb(js.length) + ' KB (' + kb(gz(js)) + ' gz), CSS ' + kb(css.length) + ' KB (' + kb(gz(css)) + ' gz), HTML ' + kb(html.length) + ' KB (' + kb(gz(html)) + ' gz), brand assets ' + kb(imgs) + ' KB (of which unused-by-page original logo ' + kb(srcLogo) + ' KB)';
  if (gz(js) + gz(css) + gz(html) > 150 * 1024) throw new Error('code weight over 150 KB gz: ' + note);
  return note;
});

let failed = 0;
for (const g of gates) {
  try { const note = await g.fn(); console.log(`  PASS  ${g.name}${note ? '  [' + note + ']' : ''}`); }
  catch (e) { failed++; console.log(`  FAIL  ${g.name}\n        -> ${e.message}`); }
}
console.log(`gates: ${gates.length - failed}/${gates.length} passed  (ca=${reg.ca.state}, x=${reg.x.state}, github=${reg.github.state})`);
process.exit(failed ? 1 : 0);
