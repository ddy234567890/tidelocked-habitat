import assert from 'node:assert/strict';
const planet = process.argv[2] ?? 'b';
globalThis.startParams = '?planet=' + planet;
const { planStory, buildHiddenStory } = await import('../src/endingStory.js');
const { GAUGE_KEYS, gaugeState } = await import('../src/gauges.js');
const { ALL_STEPS, availableChoices, choose } = await import('../src/choices.js');
const { ACCEPT, MARGIN, SHOCK, END_MIN } = await import('../src/endingJudge.js');
const { PLANET } = await import('../src/planets/index.js');
assert.deepEqual([ACCEPT, MARGIN, SHOCK, END_MIN], planet === 'b' ? [40,46,12,10] : [37,44,16,12]);
assert.ok(PLANET.story.hint.E2.includes(String(ACCEPT)));
for (const n of [MARGIN, SHOCK, END_MIN]) assert.ok(PLANET.story.hint.E5.includes(String(n)));
const decided = Object.fromEntries(ALL_STEPS.map(step => [step.id, true]));
const { fragileScene } = await import('../src/replay.js');
const codes = new Set(), stages = new Set(), incidents = new Set();
let checked = 0;
function check(r) {
  const { j, code, beats, final, report } = r;
  codes.add(code);
  checked++;
  assert.doesNotMatch(JSON.stringify([beats.map(b => b.text), ...Object.values(final)]), /undefined|NaN|\{[^}]+\}/);
  let day = 0;
  for (const b of beats) {
    assert.ok(b.text.trim());
    if (b.elapsed != null) {
      assert.ok(b.elapsed >= day);
      day = b.elapsed;
    }
    for (const k of GAUGE_KEYS) assert.ok(Number.isFinite(b.values[k]) && b.values[k] >= 0);
  }
  if (code === 'E4') {
    const path = fragileScene(j.weakBy === 'test' ? 'test' : j.key);
    assert.equal(final.title, path.title);
    assert.deepEqual(beats.filter(b => b.elapsed >= 14 && b.cue !== 'landing').map(b=>b.status),path.cuts.map(c=>c[0]));
    assert.doesNotMatch(PLANET.story.epilogue.E4,/두 번째 팀/);
    const cuts = { low: ['allocation','queue','gather'], test: ['inspect','repair','watch'], end: ['inventory','reserve','balance'] };
    assert.deepEqual(beats.slice(-3).filter(b => b.cue !== 'landing').map(b => b.cue), cuts[j.weakBy]);
    assert.ok(beats.at(-1).status);
  }
  const landings = beats.filter(b => b.arrivals);
  if (['E1','E2'].includes(code)) assert.equal(landings.length, 0);
  else {
    const first = landings[0].arrivals;
    assert.ok([7,8,14].includes(first));
    const second = first === 7 && !(code === 'E3' && j.week <= 2);
    assert.equal(landings.length, second ? 2 : 1);
    if (second) {
      assert.equal(landings[1].day, '입주 2주 차');
      assert.equal(landings[1].arrivals, 7);
    }
    if (code === 'E3' && first === 7) stages.add(j.week);
  }
  if (code === 'E1' || code === 'E3') assert.equal(report.values[j.key], 0);
  if (code !== 'EX') assert.deepEqual(beats.at(-1).values, report.values);
  if (code === 'E4' || code === 'E5') {
    const shock = beats.find(b => b.focus);
    incidents.add(shock.status);
    assert.equal(shock.elapsed, 0);
    assert.equal(shock.focus, j.B.worst.low);
    assert.equal(shock.value, Math.max(0, j.B.B));
    assert.equal(shock.values[shock.focus], shock.value);
    assert.equal(shock.cue === 'shock', j.B.B < SHOCK);
    if (j.weakBy === 'test') assert.ok(final.line.includes(String(shock.value)));
  }
}
let seed = 52;
const rand = n => (seed = seed * 16807 % 2147483647) % n;
for (let i = 0; i < 500; i++) {
  let selection = {};
  for (const step of ALL_STEPS) {
    const opts = availableChoices(step.id, selection);
    selection = choose(selection, step.id, opts[rand(opts.length)].id);
  }
  const { values, failed } = gaugeState(selection, decided, 5);
  check(planStory({ selection, start: values, failed }));
  check(buildHiddenStory({ selection, start: values }));
  for (const base of [ACCEPT-1,ACCEPT,MARGIN-1,MARGIN,75,100]) {
    const start = Object.fromEntries(GAUGE_KEYS.map(k => [k, base]));
    const result = planStory({ selection, start, ease: i % 2 ? 8 : 0 });
    assert.equal(result.code === 'E2', base < ACCEPT);
    if (base >= ACCEPT) assert.equal(result.code === 'E3', !result.j.H.ok);
    check(result);
  }
  for (const key of GAUGE_KEYS) check(planStory({ selection, start: values, failed: { key, week: 3 } }));
}
assert.equal(codes.size, 6);
assert.equal(incidents.size, 2);
console.log(planet, checked, 'stories', [...codes], [...stages], [...incidents]);

// 숫자형 소리 미리보기는 M1/M2를 전달한다. 서로 다른 행성의 코드와
// 오래된 선택 기록을 섞어도 입주 순서와 소비 판정이 같아야 한다.
const rich = Object.fromEntries(GAUGE_KEYS.map(k => [k, 90]));
const modes = planet === 'c' ? ['full','elite'] : ['M1','M2'];
const foreign = planet === 'c' ? 'M2' : 'elite';
for (const selected of [...modes, undefined, foreign]) {
  for (const requested of [...modes, undefined, foreign]) {
    const selection = { arrive: selected };
    const mode = modes.includes(requested) ? requested : modes.includes(selected) ? selected : modes[0];
    for (const plan of [planStory, buildHiddenStory]) {
      const actual = plan({ selection, move: requested, start: rich });
      const expected = plan({ selection: { arrive: mode }, start: rich });
      assert.deepEqual(actual, expected);
      assert.equal(actual.beats[0].cue, 'arrive');
      assert.equal(actual.beats.filter(b => b.cue === 'landing').length, Number(mode === 'M2' && (actual.code === 'EX' || actual.j.H?.ok || actual.j.week > 2)));
    }
    assert.equal(selection.arrive, selected);
  }
}
