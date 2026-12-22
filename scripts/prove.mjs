// Mutation harness. Every anchor is state-independent: the register is parsed as JSON, the CURRENT
// record is read at runtime, and each branch is forced explicitly — nothing matches on "absent"/"stated" text.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readRegister } from './lib.mjs';

const base = readRegister(join(ROOT, 'src', 'register.json'));
const TEST_CA = 'So11111111111111111111111111111111111111112';           // well-known wrapped-SOL mint, syntactically valid
const tmp = join(ROOT, '.tmp'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
console.log(`runtime read: ca.state=${base.ca.state}  x.state=${base.x.state}  github.state=${base.github.state}  market.state=${base.market.state}`);

const branches = {
  'ca-absent  (x,github absent)': (r) => { r.ca = { state: 'absent', value: null }; r.x = { state: 'absent', url: null }; r.github = { state: 'absent', url: null }; },
  'ca-unconfirmed': (r) => { r.ca = { state: 'unconfirmed', value: null }; },
  'ca-stated  (x,github stated)': (r) => { r.ca = { state: 'stated', value: TEST_CA }; r.x = { state: 'stated', url: 'https://x.com/colvia_test' }; r.github = { state: 'stated', url: 'https://github.com/colvia-test/colvia' }; },
  'market-absent (ca stated)': (r) => { r.ca = { state: 'stated', value: TEST_CA }; r.market = { state: 'absent', url: null }; },
};
let bad = 0, n = 0;
for (const [name, mutate] of Object.entries(branches)) {
  const r = structuredClone(base); mutate(r);
  const id = 'b' + n++, reg = join(tmp, id + '.json'), out = join(tmp, 'dist-' + id);
  writeFileSync(reg, JSON.stringify(r, null, 2));
  const env = { ...process.env, COLVIA_REGISTER: reg, COLVIA_OUT: out };
  const b = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: ROOT, env, encoding: 'utf8' });
  const g = b.status === 0 ? spawnSync(process.execPath, ['scripts/gate.mjs'], { cwd: ROOT, env, encoding: 'utf8' }) : { status: 1, stdout: b.stderr };
  const html = b.status === 0 ? readFileSync(join(out, 'index.html'), 'utf8') : '';
  const facts = [
    `ca-button=${/<button[^>]*id="ca"/.test(html)}`, `ca-inert=${/class="ca is-inert"/.test(html)}`,
    `x-href=${/data-social="x"[^>]*href=/.test(html)}`, `gh-href=${/data-social="github"[^>]*href=/.test(html)}`,
    `own=${(html.match(/data-own="(\w+)"/) || [])[1]}`, `own-tag=${(html.match(/<(a|div) class="row own/) || [])[1]}`,
  ].join(' ');
  const last = g.stdout.trim().split('\n').slice(-1)[0];
  console.log(`\n[${name}]  build=${b.status}  gate=${g.status}\n  ${facts}\n  ${last}`);
  if (g.status !== 0) { bad++; console.log(g.stdout.split('\n').filter((l) => /FAIL|->/.test(l)).join('\n')); }
}
rmSync(tmp, { recursive: true, force: true });
console.log(`\nprove: ${Object.keys(branches).length - bad}/${Object.keys(branches).length} branches clean`);
process.exit(bad ? 1 : 0);
