import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nickError } from '../public/web/nick-filter.js';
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

for (const name of ['홍길동', '주여원', 'ORI7777', '게스트']) assert.equal(nickError(name), '');
for (const name of ['01012345678','0101234','2000년0101','name@abc','010가1234','씨1발','f1uck','sh1t']) assert.ok(nickError(name));
console.log('PASS public name checks');
