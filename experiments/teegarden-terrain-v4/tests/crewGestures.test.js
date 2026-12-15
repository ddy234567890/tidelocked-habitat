import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AnimationMixer, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGestures, canGesture, endingGesture, gestureWeight } from '../src/crewGestures.js';

assert.equal(canGesture({ act: 'idle', status: 'down' }), false);
assert.equal(canGesture({ act: 'carry', status: 'ok' }), false);
assert.equal(gestureWeight(0), 0);
assert.equal(gestureWeight(3.6), 0);
const bytes = fs.readFileSync(new URL('../src/models/human.glb', import.meta.url));
const { scene, animations } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
const mixer = new AnimationMixer(scene);
mixer.clipAction(animations.find(a => a.name === 'Idle_Loop')).play();
mixer.update(.2);
const bones = [];
scene.traverse(b => { if (b.isBone) bones.push(b); });
const snapshot = () => bones.flatMap(b => b.quaternion.toArray());
const neutral = snapshot();
const apply = createGestures(scene);
const pos = name => scene.getObjectByName(name).getWorldPosition(new Vector3());
const foot = pos('foot_l');
const signatures = new Set();
const gestures = ['air','water','food','power'].map(k => endingGesture('ration', k))
  .concat(['thrive','restore','hold','hx-stars','shock'].map(c => endingGesture(c)));
for (const kind of gestures) {
  apply(kind, 1, () => {
    const current = snapshot();
    assert.ok(current.every(Number.isFinite));
    assert.notDeepEqual(current, neutral);
    signatures.add(current.join());
    assert.ok(pos('foot_l').distanceTo(foot) < .0001);
    if (kind === 'cheer') for (const side of ['l','r']) assert.ok(pos('hand_' + side).y > pos('Head').y);
  });
  assert.deepEqual(snapshot(), neutral);
}
assert.equal(signatures.size, 9);


function sample(kind, t, bone) {
  let result;
  apply(kind, t, () => { result = pos(bone); });
  assert.deepEqual(snapshot(), neutral);
  return result;
}
assert.ok(sample('hunger', 1, 'Head').y < pos('Head').y - .13);
const shoulder = Array.from({length: 24}, (_, i) => sample('chill', .6 + i / 50, 'upperarm_l'));
assert.ok(Math.max(...shoulder.map(p => p.y)) - Math.min(...shoulder.map(p => p.y)) > .01);
console.log('PASS nine gestures including hunger posture and shoulder tremor');
