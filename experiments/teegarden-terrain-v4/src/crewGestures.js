// Quaternius Universal Animation Library (CC0), src/models/human.glb
// https://quaternius.com/packs/universalanimationlibrary.html
// 원본 클립 위에 상체만 합성한다. 좌표는 대원의 정면 +Z, 왼쪽 +X, 위 +Y.
import { Quaternion, Vector3 } from 'three';

const strain = { air: 'breath', water: 'thirst', food: 'hunger', power: 'chill' };
export function endingGesture(cue, key) {
  if (['symptom', 'ration', 'strain', 'crisis', 'balance'].includes(cue)) return strain[key];
  return ({ thrive: 'cheer', restore: 'relief', hold: 'bow', end: 'bow', gather: 'bow',
    'hx-stars': 'signal', shock: 'brace', shockSmall: 'brace' })[cue];
}

const standing = new Set(['idle','walk','talk','home','out','movein','look','inspect','tend','operate']);
export function canGesture(p) {
  return standing.has(p.act) && p.status === 'ok' && !p.carrying && !p.carriedBy && !p.helping && !p.pause;
}

const smooth = t => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
export function gestureWeight(t) {
  return smooth(t / 0.48) * smooth((3.6 - t) / 0.75);
}

export function createGestures(rig) {
  const joints = {};
  for (const name of ['spine_01', 'spine_02', 'spine_03', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r']) {
    const bone = rig.getObjectByName(name);
    if (!bone) return null;
    joints[name] = { bone, saved: new Quaternion() };
  }
  const changed = [], parent = new Quaternion(), rot = new Quaternion(), identity = new Quaternion();
  const origin = new Vector3(), dir = new Vector3(), goal = new Vector3();
  function rotate(joint, weight) {
    const { bone, saved } = joint;
    saved.copy(bone.quaternion);
    changed.push(joint);
    bone.parent.getWorldQuaternion(parent);
    rot.slerp(identity, 1 - weight).multiply(parent).premultiply(parent.invert());
    bone.quaternion.premultiply(rot);
  }
  function tilt(name, x, weight) {
    rot.setFromAxisAngle(dir.set(1, 0, 0), x);
    rotate(joints[name], weight);
  }
  function aim(name, end, x, y, z, weight) {
    joints[name].bone.getWorldPosition(origin);
    joints[end].bone.getWorldPosition(dir);
    rot.setFromUnitVectors(dir.sub(origin).normalize(), goal.set(x, y, z).normalize());
    rotate(joints[name], weight);
  }
  function pose(kind, t, w) {
    const beat = Math.sin(t * 5);
    // 허리는 아래부터 말고, 추위는 떨림이 어깨에 집중되도록 머리에서 일부 상쇄한다.
    const tremor = kind === 'chill'
      ? (.7 + .3 * Math.sin(6 * t)) * (Math.sin(29 * t) + .35 * Math.sin(43 * t)) : 0;
    if (kind === 'hunger') {
      tilt('spine_01', .26, w);
      tilt('spine_02', .32 + .045 * beat, w);
    }
    if (kind === 'chill') {
      rot.setFromAxisAngle(dir.set(0, 0, 1), .046 * tremor);
      rotate(joints.spine_02, w);
    }
    const lean = { hunger: .33, breath: .28 + .08 * beat, thirst: -.1, chill: .31 + .085 * tremor, bow: .42,
      cheer: -.15, brace: .32, signal: -.12, relief: -.08 }[kind];
    if (lean == null) return;
    tilt('spine_03', lean, w);
    tilt('Head', ({ hunger: .35, chill: .22 - .05 * tremor, signal: -.52, thirst: -.36, cheer: -.22, bow: .42, breath: -.4, relief: .14 * beat })[kind] ?? .18, w);
    for (const s of [-1, 1]) {
      const side = s === 1 ? '_l' : '_r';
      const arm = (x, y, z, a, b, c) => {
        aim('upperarm' + side, 'lowerarm' + side, x * s, y, z, w);
        aim('lowerarm' + side, 'hand' + side, a * s, b, c, w);
      };
      if (kind === 'cheer') arm(.7, .65 + .24 * beat, .2, .12, 1, .22);
      if (kind === 'chill') {
        rot.setFromAxisAngle(dir.set(0, 0, 1), s * (.14 + .105 * tremor));
        rotate(joints['clavicle' + side], w);
      }
      if (kind === 'chill') arm(.08, -.78 + .11 * tremor, .54, -1, .61 + .13 * tremor, .18);
      if (kind === 'hunger') arm(.08, -1, .08, -.88, .3 + s * .14, .24);
      if (kind === 'breath') arm(.22, -.56, .78, -.78, .94, -.35);
      if (kind === 'brace') arm(.42, .05, 1, -.62, .85, -.1);
      if (kind === 'thirst' && s < 0) arm(.15, -.15, 1, -.65, .9, -.45);
      if (kind === 'relief' && s > 0) arm(.25, -.8, .65, -.85, .78, .05);
    }
  }
  return function skinGesture(kind, t, skin, array) {
    const w = gestureWeight(t);
    try {
      if (w > 0) pose(kind, t, w);
      skin(array);
    } finally {
      // AnimationMixer는 이전과 같은 값이면 덮어쓰지 않으므로 매번 원래 자세로 복원한다.
      for (const j of changed) j.bone.quaternion.copy(j.saved);
      changed.length = 0;
    }
  };
}
