// 엔딩 아카이브 기록: 시트(archive-server/Code.gs)가 받는 모양인지, 아카이브 지도에 필요한 것이 다 들어 있는지
import assert from 'node:assert/strict';
globalThis.startParams = '?planet=' + (process.argv[2] ?? 'b');
const { ALL_STEPS, availableChoices, choose } = await import('../src/choices.js');
const { gaugeState } = await import('../src/gauges.js');
const { judge } = await import('../src/endingJudge.js');
const { archiveRecord, ARCHIVE_END } = await import('../src/archiveRecord.js');

const decided = Object.fromEntries(ALL_STEPS.map(s => [s.id, true]));
for (let n = 0; n < 40; n++) {
  let sel = {};
  for (const st of ALL_STEPS) { const o = st.id === 'location' ? st.choices : availableChoices(st.id, sel); if (o.length) sel = choose(sel, st.id, o[n % o.length].id); }
  const g = gaugeState(sel, decided, 5), j = judge(sel, g.values, g.failed);
  const r = archiveRecord({ selection: { ...sel, junk: 'x' }, j, nick: '  아주아주긴닉네임입니다요  ' });
  assert.match(r.id, /^r[0-9a-f]{8}$/);
  assert.ok(['b', 'c'].includes(r.planet));
  assert.match(r.code, /^E[1-5]$/);
  assert.equal(r.end, ARCHIVE_END[r.code]);
  assert.ok(r.nick.length <= 10);
  assert.ok(!('junk' in r.sel), '단계가 아닌 값은 보내지 않는다');
  assert.ok(Object.keys(r.sel).length <= 30 && r.sel.location);
  assert.ok(JSON.stringify(r).length < 20000, '시트가 받는 크기 안');
  for (const id of Object.keys(r.sel)) { assert.ok(Array.isArray(r.bal[id])); assert.ok(typeof r.w[id] === 'number'); }
  assert.ok(r.rel.length <= 8 && r.rel.every(x => r.sel[x.f] && r.sel[x.t]));
}
console.log('archive ok');

const { archiveCardData } = await import('../src/shareCard.js');
const old = { code: 'E2', end: 1 };
const fallback = { title: '궤도 위의 편지', line: '입주 날' };
assert.equal(archiveCardData(old, fallback).code.n, 2);
assert.deepEqual(archiveCardData(old, fallback).keys, []);
const values = { air: 40, water: 31, food: 60, power: 80 };
const restored = archiveCardData({ ...old, card: { title: '기록', line: '설명', values } }, fallback);
assert.equal(restored.title, '기록');
assert.deepEqual(restored.values, values);
assert.equal(restored.keys.length, 4);

// 이전 기록도 해당 행성·결말의 인게임 캡처를 사용한다.
const { readFileSync, existsSync } = await import('node:fs');
const archive = readFileSync(new URL('../public/archive/index.html', import.meta.url), 'utf8');
const prologue = readFileSync(new URL('../public/web/prologue-access.html', import.meta.url), 'utf8');
const logo = prologue.split('<div id="titleLogo"')[1].match(/<svg[^]*?<\/svg>/)[0];
assert.ok(archive.includes(logo), '게임 접속 화면과 같은 타이틀');
for (let n = 1; n <= 5; n++) {
  const planet = process.argv[2] || 'b';
  assert.ok(existsSync(new URL(`../public/archive/scenes/${planet}E${n}.webp`, import.meta.url)));
}
