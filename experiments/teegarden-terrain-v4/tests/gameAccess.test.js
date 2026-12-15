import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canPlay } from '../src/gameAccess.js';

const home = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const buttons = home.match(/<a [^>]*data-game[^>]*>/g) ?? [];
assert.equal(buttons.length, 2);
assert.ok(buttons.every(a => !a.includes('href=')));
assert.match(home, /<section id="ori"[^]*?data-game/);
const pc = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 0 };
const mouse = q => q.includes('fine') || q.includes('hover:hover');
assert.equal(canPlay(pc, mouse), true);
for (const device of [
  { userAgent: 'iPhone' }, { userAgent: 'Linux Android' }, { userAgent: 'Instagram' },
  { userAgentData: { mobile: true } }, { userAgentData: { platform: 'Android' } },
  { maxTouchPoints: 5 }, { platform: 'iPad' },
]) assert.equal(canPlay({ ...pc, ...device }, mouse), false);
assert.equal(canPlay(pc, () => false), false);
assert.equal(canPlay(pc, () => true), false);
console.log('PASS PC-only game entry');
