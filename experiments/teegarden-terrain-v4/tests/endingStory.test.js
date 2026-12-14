import assert from 'node:assert/strict';
const planet = process.argv[2] ?? 'b';
globalThis.startParams = '?planet=' + planet;
const { planStory, buildHiddenStory } = await import('../src/endingStory.js');
const { GAUGE_KEYS, gaugeState } = await import('../src/gauges.js');
const { ALL_STEPS, availableChoices, choose } = await import('../src/choices.js');
const { SHOCK } = await import('../src/endingJudge.js');
const decided = Object.fromEntries(ALL_STEPS.map(step => [step.id, true]));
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
  for (const base of [39,40,49,50,75,100]) {
    const start = Object.fromEntries(GAUGE_KEYS.map(k => [k, base]));
    check(planStory({ selection, start, ease: i % 2 ? 8 : 0 }));
  }
  for (const key of GAUGE_KEYS) check(planStory({ selection, start: values, failed: { key, week: 3 } }));
}
assert.equal(codes.size, 6);
assert.equal(incidents.size, 2);
console.log(planet, checked, 'stories', [...codes], [...stages], [...incidents]);
