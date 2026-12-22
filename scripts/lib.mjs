import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const STATES = ['stated', 'absent', 'unconfirmed'];
export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const ADDR_SCAN = /(?<![A-Za-z0-9])(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})(?![A-Za-z0-9])/g;

export const paths = () => ({
  out: process.env.COLVIA_OUT || join(ROOT, 'dist'),
  reg: process.env.COLVIA_REGISTER || join(ROOT, 'src', 'register.json'),
});
export const readRegister = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const isStated = (r) => !!r && r.state === 'stated';

/** tokens.css -> { accent: '#00eed3', 'accent-mid': ..., bg: ... } for every --c-* custom property. */
export const readTokens = () => {
  const css = readFileSync(join(ROOT, 'src', 'tokens.css'), 'utf8');
  const t = {};
  for (const m of css.matchAll(/--c-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) t[m[1]] = m[2];
  return t;
};

/** Derive a display handle from a stored URL (the URL is the only stored fact). */
export const handleOf = (url) => {
  try { const seg = new URL(url).pathname.split('/').filter(Boolean)[0]; return seg ? '@' + seg : null; } catch { return null; }
};

/** Address classifier: address-shaped strings are judged against the stated registry — never blanket-rejected. */
export const classifyAddress = (str, register) => {
  const stated = Object.values(register).filter((r) => r && r.state === 'stated').flatMap((r) => [r.value, r.address]).filter(Boolean);
  return stated.includes(str) ? 'registered' : 'unregistered';
};

export const ICON_X = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';
export const ICON_GH = 'M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z';
