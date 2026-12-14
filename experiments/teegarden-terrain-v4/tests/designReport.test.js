import assert from 'node:assert/strict';
globalThis.startParams = '?planet=' + process.argv[2];
const { compareChoices, previousRun } = await import('../src/designReport.js');
const { ALL_STEPS, availableChoices } = await import('../src/choices.js');
const { gaugeState } = await import('../src/gauges.js');
const { judge } = await import('../src/endingJudge.js');
const decided = Object.fromEntries(ALL_STEPS.map(step => [step.id, true]));
assert.equal(compareChoices({}), null);
for (const index of [0, -1]) {
  const selection = {};
  for (const { id } of ALL_STEPS) selection[id] = availableChoices(id, selection).at(index).id;
  Object.freeze(selection);
  const { baseline, options } = compareChoices(selection);
  assert.ok(options.length > 1);
  assert.deepEqual(baseline.values, gaugeState(selection, decided, 5).values);
  for (const option of options) {
    const next = {};
    for (const { id } of ALL_STEPS) {
      const value = option.id === id ? option.choice : selection[id];
      assert.ok(availableChoices(id, next).some(c => c.id === value));
      next[id] = value;
    }
    assert.notEqual(selection[option.id], option.choice);
    const { values, failed } = gaugeState(next, decided, 5);
    assert.deepEqual(option.values, values);
    assert.equal(option.code, judge(next, values, failed).code);
  }
  const data = new Map([['run', '{']]);
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  const save = (code, preview = false) => previousRun('run', code, baseline.values, preview, storage);
  assert.equal(save('E3'), null);
  assert.equal(previousRun('other', 'E2', baseline.values, false, storage), null);
  data.set('invalid', JSON.stringify({ code: 'E1', values: {} }));
  assert.equal(previousRun('invalid', 'E4', baseline.values, false, storage), null);
  assert.equal(save('E5', true), null);
  assert.equal(save('EX'), null);
  assert.equal(save('E4').code, 'E3');
  assert.equal(previousRun('run', 'E1', baseline.values, false, {}), null);
}
console.log('Design report OK', process.argv[2]);
