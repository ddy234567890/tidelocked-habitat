import assert from 'node:assert/strict';
globalThis.startParams = '?planet=c';
const { ALL_STEPS } = await import('../src/choices.js');
const { Person, envFor } = await import('../src/peopleSim.js');
const { createCabinExpression } = await import('../src/face/cabinExpression.js');
const choices = ALL_STEPS.flatMap(s => s.choices);
assert.equal(choices.filter(c => c.stats).length, 30);
function cabin(ids, place = 'home') {
  const stats = {};
  for (const id of ids) {
    const choice = choices.find(c => c.id === id);
    for (const [k,v] of Object.entries(choice.stats ?? {})) stats[k] = (stats[k] ?? 0) + v;
  }
  return envFor({ site: 'shore', place, stats, decided: { oxygen: true } });
}
const cold = cabin(['C','stilt','stdp']);
const warm = cabin(['C','stilt','stdp','resist']);
assert.equal(cold.tempC, 9);
assert.equal(warm.tempC, 14);
assert.deepEqual(cabin(['lowp'],'outside'), cabin(['stdp'],'outside'));
const p = new Person(0,0);
p.place = 'home';
p.step(cabin(['lowp']));
assert.equal(p.state.eff.pressureKPa, 97.3);
assert.equal(p.state.eff.o2Pct, 21.9);
const face = createCabinExpression();
let t = 0;
function show(env) {
  let out;
  for (let i = 0; i < 40; i++) {
    p.step(env,.05);
    out = {weights:{},fx:{}};
    face(p,out,t+=.05,.05);
  }
  return out;
}
const coldFace = show(cold);
const warmFace = show(warm);
assert.ok(coldFace.weights.eyeSquintLeft > warmFace.weights.eyeSquintLeft);
const light = show(cabin(['closed']));
const heavy = show(cabin(['mine']));
assert.ok(heavy.weights.jawOpen > light.weights.jawOpen);
p.status = 'down';
const out = { weights:{},fx:{} };
face(p,out,t,.05);
assert.deepEqual(out.weights,{});
console.log('PASS C indoor temperature, pressure, effort and face');

const pressureFace = createCabinExpression();
const bias = () => ({weights:{},fx:{},pitch:0});
const early = bias(), late = bias();
const testCrew = new Person(0,0);
testCrew.place = 'home';
testCrew.step(cabin(['stdp']),.05);
const low = cabin(['lowp']);
for (let i=0;i<20;i++) testCrew.step(low,.05);
pressureFace(testCrew,early,1,.05);
for (let i=0;i<300;i++) testCrew.step(low,.05);
pressureFace(testCrew,late,16,.05);
assert.ok(early.weights.eyeBlinkLeft > early.weights.eyeBlinkRight);
assert.ok(late.weights.eyeBlinkLeft < early.weights.eyeBlinkLeft);
assert.ok(coldFace.weights.mouthPressLeft > heavy.weights.mouthPressLeft);
