import assert from 'node:assert/strict';
globalThis.startParams = '?planet=' + process.argv[2];
const { WEEKS, availableChoices } = await import('../src/choices.js');
const { crewHistory, accumulated, createWear, updateWear, applyWear } = await import('../src/face/crewHistory.js');
const { gaugeState } = await import('../src/gauges.js');
const selection = {}, done = {};
const event = Object.freeze({ week: 2, now: { food: -6 }, weekly: { power: -1 } });
let last = [];
for (const [i, week] of WEEKS.entries()) {
  for (const { id } of week.steps) {
    selection[id] = availableChoices(id, selection)[0].id;
    assert.deepEqual(crewHistory(selection, done, i + 1, [event]), last);
    done[id] = true;
    const history = crewHistory(selection, done, i + 1, [event]);
    assert.deepEqual(history.slice(0, i), last.slice(0, i));
    assert.equal(history.length, i + 1);
    last = history;
  }
  assert.equal(last[i].fraction, 1);
}
assert.deepEqual(last[4].values, gaugeState(selection, done, 5, [{ ...event }]).values);
assert.deepEqual(crewHistory({}, {}, 1), []);
const severe = { fraction: 1, values: { food: 20, air: 42, water: 35, power: 42 }, stats: { tempC: -6, activityMET: 1 } };
const safe = { fraction: 1, values: { food: 80, air: 80, water: 80, power: 80 }, stats: {} };
const rough = [severe, severe, severe], recovery = [...rough, safe, safe];
for (const k of ['fatigue', 'hunger']) {
  assert.ok(accumulated(rough, 1)[k] > accumulated([severe], 1)[k]);
  assert.ok(accumulated(rough, 1)[k] > accumulated(recovery, 1)[k]);
  assert.ok(accumulated(rough, 1.9)[k] < accumulated(rough, .6)[k]);
}
const fast = { fit: 1, wear: createWear(2) }, slow = { fit: 1, wear: createWear(.6) };
for (const p of [fast, slow]) updateWear(p, rough, .5);
assert.ok(fast.wear.fatigue > slow.wear.fatigue);
for (let i = 0; i < 600; i++) updateWear(slow, rough, .1);
assert.ok(Math.abs(slow.wear.fatigue - accumulated(rough, 1).fatigue) < 1e-6);
const face = { weights: {}, fx: {}, pitch: 0 };
applyWear({ ...slow, status: 'down' }, face);
assert.deepEqual(face.weights, {});
applyWear(slow, face);
assert.ok(face.fx.tired > 0 && face.weights.shapeCheekHollow > 0);
console.log('PASS weekly crew history', process.argv[2], accumulated(last, 1));

function expression(fatigue, hunger) {
  const out = { weights: {}, fx: {}, pitch: 0 };
  applyWear({ wear: { fatigue, hunger }, status: 'ok' }, out);
  assert.ok(Object.values(out.weights).every(x => x >= 0 && x <= 1));
  return out;
}
const sleepy = expression(.7,0), hungry = expression(0,.7);
assert.ok(sleepy.weights.eyeBlinkLeft > hungry.weights.eyeBlinkLeft);
assert.ok(hungry.weights.shapeCheekHollow > sleepy.weights.shapeCheekHollow);
assert.ok(expression(1,1).weights.eyeBlinkLeft < .5);
assert.equal(expression(0,0).pitch, 0);

if (process.argv[2] === 'b') {
  const choices = WEEKS.flatMap(w => w.steps.flatMap(s => s.choices)).filter(c => !c.hidden);
  assert.equal(choices.length, 37);
  assert.ok(choices.filter(c => c.stats || c.faceStats).length === 31);
  const {createCabinExpression} = await import('../src/face/cabinExpression.js');
  function react(snapshot, place='home'){
    const p = {place, status:'ok', env:{tempC:26,activityMET:1.5},wear:{history:[snapshot]}};
    const out = {weights:{},fx:{}};
    createCabinExpression()(p,out,1,.1);
    return out;
  }
  const housing = WEEKS[0].steps[1].id;
  const withHome = id => crewHistory({...selection,[housing]:id},done,1)[0];
  assert.ok(react(withHome('A2')).fx.flush < react(withHome('A1')).fx.flush);
  assert.ok(react(withHome('A2')).weights.jawOpen > react(withHome('A1')).weights.jawOpen);
  assert.deepEqual(react(withHome('A1'),'outside'),react(withHome('A2'),'outside'));
  assert.ok(withHome('A2').stats.tempC < withHome('A1').stats.tempC);
  assert.ok(withHome('A2').stats.activityMET > withHome('A1').stats.activityMET);
}
