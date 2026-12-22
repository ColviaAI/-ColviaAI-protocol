// Traces the favicon geometry from the real pixel grid of brand/LOGO COLVIA PNG...png
// (2000x2000 RGBA). Output: src/favicon.template.svg (geometry only; colours are
// injected from src/tokens.css at build time so no hex literal lives outside it).
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'brand', 'LOGO COLVIA PNG...png');
const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const on = (x, y) => data[(y * W + x) * 4 + 3] >= 128;
const runs = (get, n) => { const r = []; let s = -1; for (let i = 0; i < n; i++) { const v = get(i); if (v && s < 0) s = i; if (!v && s >= 0) { r.push([s, i - 1]); s = -1; } } if (s >= 0) r.push([s, n - 1]); return r; };

let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (on(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
const size = x1 - x0 + 1;                    // square bbox of the mark
const cx = x0 + size / 2, cy = y0 + (y1 - y0 + 1) / 2, R = size / 2;
const rowC = runs((x) => on(x, Math.round(cy)), W);                // ring-left [..], dot+bar [..]
const innerR = cx - (rowC[0][1] + 1);                                // inner edge of the ring
const colC = runs((y) => on(Math.round(cx), y), W);                  // ring-top, dot, ring-bottom
const dotTop = colC[1][0], dotBot = colC[1][1];
const dotR = (dotBot - dotTop + 1) / 2, dotCy = (dotTop + dotBot + 1) / 2, dotCx = rowC[1][0] + dotR;
const col1440 = runs((y) => on(x1 - 20, y), W);                      // bar only
const barTop = col1440[0][0], barBot = col1440[0][1] + 1;
const col1400 = runs((y) => on(x1 - 60, y), W);                      // top arm, bar, bottom arm
const cutTop = col1400[0][1] + 1, cutBot = col1400[col1400.length - 1][0];

const s = 32 / size, f = (v, o) => +((v - o) * s).toFixed(2);
const g = {
  cx: f(cx, x0), cy: f(cy, y0), R: +(R * s).toFixed(2), r: +(innerR * s).toFixed(2),
  dcx: f(dotCx, x0), dcy: f(dotCy, y0), dr: +(dotR * s).toFixed(2),
  barY: f(barTop, y0), barH: +((barBot - barTop) * s).toFixed(2),
  cutY: f(cutTop, y0), cutH: +((cutBot - cutTop) * s).toFixed(2),
};
// C-shaped ring as a single even-section path (no masks, no colour literals):
// outer arc (large, counter-clockwise) from the top cut to the bottom cut, flat cut, inner arc back.
const half = (y, r) => +(Math.sqrt(r * r - (y - g.cy) ** 2)).toFixed(2);
const yT = g.cutY, yB = +(g.cutY + g.cutH).toFixed(2);
const xoT = +(g.cx + half(yT, g.R)).toFixed(2), xoB = +(g.cx + half(yB, g.R)).toFixed(2);
const xiT = +(g.cx + half(yT, g.r)).toFixed(2), xiB = +(g.cx + half(yB, g.r)).toFixed(2);
const ring = `M${xoT} ${yT}A${g.R} ${g.R} 0 1 0 ${xoB} ${yB}L${xiB} ${yB}A${g.r} ${g.r} 0 1 1 ${xiT} ${yT}Z`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <defs>
    <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="4" y1="4" x2="28" y2="28">
      <stop offset="0" stop-color="{{accent}}"/>
      <stop offset="0.5" stop-color="{{accent-mid}}"/>
      <stop offset="1" stop-color="{{accent-2}}"/>
    </linearGradient>
  </defs>
  <path d="${ring}" fill="url(#g)"/>
  <circle cx="${g.dcx}" cy="${g.dcy}" r="${g.dr}" fill="url(#g)"/>
  <rect x="${g.dcx}" y="${g.barY}" width="${+(32 - g.dcx).toFixed(2)}" height="${g.barH}" fill="url(#g)"/>
</svg>
`;
writeFileSync(join(root, 'src', 'favicon.template.svg'), svg);
console.log('traced', JSON.stringify(g), 'bbox', x0, y0, x1, y1);
