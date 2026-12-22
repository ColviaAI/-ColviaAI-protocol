// Colvia build: src/ + brand/ + reference/ -> dist/  (or $COLVIA_OUT).  Register override: $COLVIA_REGISTER.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, STATES, BASE58, paths, readRegister, isStated, readTokens, handleOf, ICON_X, ICON_GH } from './lib.mjs';

const { out, reg: regPath } = paths();
const reg = readRegister(regPath);
const tokens = readTokens();
const fail = (m) => { console.error('BUILD FAIL: ' + m); process.exit(1); };

for (const k of ['site', 'chain', 'rpc', 'market', 'pump', 'ca', 'x', 'github']) {
  if (!reg[k]) fail('register missing record: ' + k);
  if (!STATES.includes(reg[k].state)) fail(`register.${k}.state must be one of ${STATES.join('|')}`);
}
if (isStated(reg.ca) && !BASE58.test(reg.ca.value || '')) fail('register.ca is stated but value is not a base58 Solana address');
for (const k of ['x', 'github']) if (isStated(reg[k]) && !/^https:\/\//.test(reg[k].url || '')) fail(`register.${k} is stated but url is not https`);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
mkdirSync(join(out, 'brand'), { recursive: true });

/* ---------- Brand assets ---------- */
const LOGO_SRC = join(ROOT, 'brand', 'LOGO COLVIA PNG...png');          // RGBA, colourtype 6
const COVER_SRC = join(ROOT, 'reference', 'SAMPUL COLVIA JPG.jpg.jpeg');
copyFileSync(LOGO_SRC, join(out, 'brand', 'colvia-logo.png'));           // explicit copy of the original file into dist/

const raw = await sharp(LOGO_SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = raw.info.width;
let x0 = W, y0 = W, x1 = 0, y1 = 0;
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (raw.data[(y * W + x) * 4 + 3] >= 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
const size = Math.max(x1 - x0, y1 - y0) + 1, pad = Math.round(size * 0.06);
const crop = { left: Math.max(0, x0 - pad), top: Math.max(0, y0 - pad), width: size + pad * 2, height: size + pad * 2 };
// The source holds 3.5M pure-black transparent pixels; sharp/libvips premultiplies alpha before resampling,
// so no black fringe bleeds into the edge. The gate re-verifies this on the output.
for (const n of [512, 128]) await sharp(LOGO_SRC).ensureAlpha().extract(crop).resize(n, n, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toFile(join(out, 'brand', `logo-${n}.png`));
await sharp(LOGO_SRC).ensureAlpha().extract(crop).resize(140, 140).extend({ top: 20, bottom: 20, left: 20, right: 20, background: tokens.bg }).flatten({ background: tokens.bg }).png().toFile(join(out, 'brand', 'apple-touch-icon.png'));
await sharp(COVER_SRC).resize({ width: 1500 }).jpeg({ quality: 82, mozjpeg: true }).toFile(join(out, 'brand', 'cover.jpg'));

/* ---------- Favicon (geometry traced from the pixel grid; colours from tokens) ---------- */
let fav = readFileSync(join(ROOT, 'src', 'favicon.template.svg'), 'utf8');
fav = fav.replace(/\{\{([a-z0-9-]+)\}\}/g, (_, k) => tokens[k] || fail('favicon token missing: ' + k));
writeFileSync(join(out, 'favicon.svg'), fav);

/* ---------- CSS / JS ---------- */
const css = ['tokens', 'base', 'layout', 'sections', 'fx'].map((n) => readFileSync(join(ROOT, 'src', n === 'tokens' ? 'tokens.css' : `css/${n}.css`), 'utf8')).join('\n');
writeFileSync(join(out, 'assets', 'app.css'), css);
const jsDir = join(ROOT, 'src', 'js');
const js = readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort().map((f) => readFileSync(join(jsDir, f), 'utf8')).join('\n');
writeFileSync(join(out, 'assets', 'app.js'), `(() => {\n'use strict';\n${js}\n})();\n`);

/* ---------- HTML fragments (rendered per register state) ---------- */
const copySvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
const caInner = (id) => isStated(reg.ca)
  ? `<button type="button" class="ca" id="${id}" aria-label="Copy contract address"><span class="ca-tag">Contract address</span><span class="ca-act">${copySvg}<span class="ca-label">Copy</span></span><span class="ca-addr">${reg.ca.value}</span></button>`
  : `<div class="ca is-inert" id="${id}" role="group" aria-disabled="true" aria-label="Contract address ${reg.ca.state === 'unconfirmed' ? 'awaiting confirmation' : 'not announced yet'}"><span class="ca-tag">Contract address</span><span class="ca-act">${reg.ca.state === 'unconfirmed' ? 'Unconfirmed' : 'Pending'}</span><span class="ca-addr">${reg.ca.state === 'unconfirmed' ? 'Awaiting confirmation' : 'Not announced yet'} · · · · ·</span></div>`;

const caSlot = `<div class="gb ca-gb">${caInner('ca')}</div>`;
const tokenCa = `<div class="gb ca-gb">${caInner('ca2')}</div>`;
const social = (key, label, d, vb) => {
  const svg = `<svg viewBox="${vb}" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
  if (isStated(reg[key])) { const h = handleOf(reg[key].url); return `<a class="social" data-social="${key}" href="${reg[key].url}" target="_blank" rel="noopener noreferrer" aria-label="Colvia on ${label}${h ? ' (' + h + ')' : ''}">${svg}</a>`; }
  return `<span class="social is-inert" data-social="${key}" role="img" aria-disabled="true" aria-label="${label} — not published yet">${svg}</span>`;
};
const socials = social('x', 'X', ICON_X, '0 0 24 24') + social('github', 'GitHub', ICON_GH, '0 0 16 16');

const LOGO_128 = 'brand/logo-128.png', LOGO_512 = 'brand/logo-512.png';
const dots = '· · · · ·';
const ownCells = (cls) => `<span class="c-px ${cls}" data-lbl="">${dots}</span><span class="c-ch ${cls}">${dots}</span><span class="c-vol ${cls}" data-lbl="Vol">${dots}</span><span class="c-liq ${cls}" data-lbl="Liq">${dots}</span>`;
const ownInner = (name) => `<span class="c-rk">1</span><span class="c-tk"><span class="logo-box is-brand"><img src="${LOGO_128}" width="36" height="36" alt="" decoding="async"></span><span class="tk-txt"><span class="tk-sym">COLVIA<span class="tag">Home</span></span><span class="tk-name">${name}</span></span></span>${ownCells('dots')}`;
const ownRow = isStated(reg.ca)
  ? `<a class="row own spot" id="own-row" data-own="stated" aria-busy="true" aria-disabled="true">${ownInner('Loading market data')}</a>`
  : `<div class="row own spot is-placeholder" id="own-row" data-own="absent" aria-disabled="true">${ownInner('Awaiting launch')}</div>`;
const rowSk = '<div class="row is-sk" aria-hidden="true"><span class="c-rk sk"></span><span class="c-tk"><span class="logo-box sk"></span><span class="tk-txt"><span class="sk" style="width:90px"></span></span></span><span class="c-px sk"></span><span class="c-ch sk"></span><span class="c-vol sk"></span><span class="c-liq sk"></span></div>';
const tickSk = '<span class="tick sk-tick" aria-hidden="true"><span class="logo-box sk" style="width:22px;height:22px;border-radius:50%"></span><span class="sk" style="width:120px;height:14px"></span></span>';

const chartBtn = isStated(reg.ca)
  ? `<a class="btn btn-primary" href="https://dexscreener.com/solana/${reg.ca.value}" target="_blank" rel="noopener noreferrer">Open chart</a><span class="hint">Opens the public chart for this address.</span>`
  : `<button type="button" class="btn btn-ghost" id="chart-btn" disabled aria-disabled="true">Open chart</button><span class="hint">Locked until the address is stated.</span>`;
const socCard = (key, label, d, vb) => {
  const svg = `<span class="si"><svg viewBox="${vb}" aria-hidden="true" focusable="false"><path d="${d}"/></svg></span>`;
  if (isStated(reg[key])) { const h = handleOf(reg[key].url); return `<a class="soc-card" data-social-card="${key}" href="${reg[key].url}" target="_blank" rel="noopener noreferrer">${svg}<span><strong>${label}</strong><span class="d">${h || 'Open the account'}</span></span></a>`; }
  return `<div class="soc-card is-inert" data-social-card="${key}" aria-disabled="true">${svg}<span><strong>${label}</strong><span class="d">Not announced yet. This card becomes a link the moment the account is stated.</span></span></div>`;
};
const socCards = socCard('x', 'X', ICON_X, '0 0 24 24') + socCard('github', 'GitHub', ICON_GH, '0 0 16 16');

let html = readFileSync(join(ROOT, 'src', 'index.html'), 'utf8');
const map = {
  LOGO_128, LOGO_512, THEME_COLOR: tokens.bg, SITE_URL: reg.site.url,
  REGISTER_JSON: JSON.stringify(reg).replace(/</g, '\\u003c'),
  SOCIALS: socials, CA_SLOT: caSlot, TOKEN_CA: tokenCa, CHART_BTN: chartBtn, SOC_CARDS: socCards, OWN_ROW: ownRow,
  ROW_SKELETONS: rowSk.repeat(10), TICKER_SKELETON: tickSk.repeat(8),
};
html = html.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k) => (k in map ? map[k] : fail('template placeholder unfilled: ' + k)));
writeFileSync(join(out, 'index.html'), html);
console.log(`built -> ${out}  (ca=${reg.ca.state} x=${reg.x.state} github=${reg.github.state} market=${reg.market.state})`);
