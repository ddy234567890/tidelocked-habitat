import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { choiceData, placeAt, overlaySpot, surfaceSpot, floorAt, findSpot, isClear, occupancy, siteLetter, overlayDef } from './choices.js';
import { buildCaveSeal } from './lavaTube.js';
import { toneColors, cream, blue, orange, gray } from './palette.js';
import { PLANET } from './planets/index.js';
import modelSizes from './modelSizes.json' with { type: 'json' };
import { mulberry32 } from './terrain.js';
import { growMotion, fillMotion } from './motion.js';
// 1주차 건물·산소 장치는 가벼운 Kenney Space Kit 모델(CC0, 모두 삼각형 500개 이하)로 바꿨다.
// 메인 게임 public/models 에서 복사했다. 출처·라이선스는 저장소 루트 ASSETS.md "1주차 와이어프레임용" 표.
import hangarRound from './models/hangar-round.glb';
import hangarRoundGlass from './models/hangar-round-glass.glb';
import hangarSmall from './models/hangar-small.glb';
import hangarLarge from './models/hangar-large.glb';
import mound from './models/mound.glb';
import gateAirlock from './models/gate-airlock.glb';
import gateComplex from './models/gate-complex.glb';
import tunnelEntrance from './models/tunnel-entrance.glb';
import corridor from './models/corridor.glb';
import corridorCorner from './models/corridor-corner.glb';
import corridorSplit from './models/corridor-split.glb';
import corridorWindow from './models/corridor-window.glb';
import platformLow from './models/platform-low.glb';
import platformHigh from './models/platform-high.glb';
import stairs from './models/stairs.glb';
import structure from './models/structure.glb';
import structureClosed from './models/structure-closed.glb';
import structureDetailed from './models/structure-detailed.glb';
import supportsHigh from './models/supports-high.glb';
import generatorLarge from './models/generator-large.glb';
import tankLarge from './models/tank-large.glb';
import recycler from './models/recycler.glb';
import pipeStraight from './models/pipe-straight.glb';
import pipeSplit from './models/pipe-split.glb';
import pipeRing from './models/pipe-ring.glb';
import generatorSmall from './models/generator-small.glb';
import airUnitSmall from './models/air-unit-small.glb';
import rockLarge from './models/rock-large.glb';
import rocksSmall from './models/rocks-small.glb';
const definitions = PLANET.sites;
import solarPanel from './models/solar-panel.glb';
import battery from './models/battery.glb';
import machine from './models/machine.glb';
import waterTowerB from './models/water-tower-b.glb';
import barrelB from './models/barrel-b.glb';
import glassCylinder from './models/glass-cylinder.glb';
import landerB from './models/lander-b.glb';
import spaceTruck from './models/space-truck.glb';
import drill from './models/drill.glb';
import oven from './models/oven.glb';
import shelf from './models/shelf.glb';
import cabbage from './models/cabbage.glb';
import wheat from './models/wheat.glb';
import corn from './models/corn.glb';
import { COLD_MODELS } from './coldModels.js';
import astronaut from './models/astronaut.glb';
import spaceship from './models/spaceship.glb';

const MODELS = {
  'hangar-round': hangarRound, 'hangar-round-glass': hangarRoundGlass, 'hangar-small': hangarSmall, 'hangar-large': hangarLarge,
  mound, 'gate-airlock': gateAirlock, 'gate-complex': gateComplex, 'tunnel-entrance': tunnelEntrance,
  corridor, 'corridor-corner': corridorCorner, 'corridor-split': corridorSplit, 'corridor-window': corridorWindow,
  'platform-low': platformLow, 'platform-high': platformHigh, stairs, structure, 'structure-closed': structureClosed,
  'structure-detailed': structureDetailed, 'supports-high': supportsHigh, 'generator-large': generatorLarge, 'tank-large': tankLarge,
  recycler, 'pipe-straight': pipeStraight, 'pipe-split': pipeSplit, 'pipe-ring': pipeRing, 'generator-small': generatorSmall,
  'air-unit-small': airUnitSmall, 'rock-large': rockLarge, 'rocks-small': rocksSmall,
  'solar-panel': solarPanel, battery,
  machine, 'water-tower-b': waterTowerB, 'barrel-b': barrelB, 'glass-cylinder': glassCylinder, 'lander-b': landerB, 'space-truck': spaceTruck, drill, oven, shelf, cabbage, wheat, corn, astronaut, spaceship, ...COLD_MODELS
};
// 와이어프레임: 모델의 면을 채우지 않고 모서리 선을 따라 점을 촘촘히 늘어놓는다. 머티리얼은 지형과 같은 하나 그대로다.
// EDGE_ANGLE 보다 덜 꺾인 모서리(둥근 면을 이루는 잔 선)는 그리지 않아 선이 뭉치지 않는다
// 가까이 가면 선 점이 작아지므로(main.js LINE_MIN) 간격도 그만큼 촘촘해야 끊기지 않는다
export const EDGE_SPACING = 0.01; // 선 위 점 간격 (지역 단위). 흔들림(최대 1.5칸) 을 더해도 가장 작아진 점(0.019)보다 작아서 끊기지 않은 선으로 보인다
const EDGE_ANGLE = 14; // 이 각도(도) 이상 꺾인 모서리만 선으로 그린다 (둥근 지붕의 마디는 남는다)
const LINE_FLOOR = 0.45; // 재질 색을 흰색 쪽으로 이만큼 당긴다
const ROOF_REACH = 1.4; // 집마다 두는 장치가 집 벽에서 이보다 멀어지면 지붕 위에 올린다
const LINE_MIN = 0.55; // 선 점의 가장 어두운 밝기 (파랑 단계 기준)
const MAX_POINTS = 60000; // 한 레이어의 상한
const GAIN = { module: 0.95, overlay: 1 }; // 선은 가늘어서 면보다 밝게 둔다
// 지형은 파랑. 방금 더한 선지는 크림(선이 겹쳐 흰색으로 보인다), 그 전 선지는 주황.
// range 는 [가장 어두운 밝기, 밝기 폭]. 한 점 기준이라 겹쳐 그려지면 약 2배로 밝아진다.
// weight 는 main.js lineWeight: 작을수록 선이 굵고 밝다. 방금 더한 선지는 또렷하게, 그 전 선지는 가늘고 연하게 둔다
export const TINT = { new: { color: cream, range: [0.3, 0.25], weight: 0.75 }, old: { color: orange, range: [0.22, 0.1], weight: 0.9 } };
export const LAYER_POINTS = { seal: 9000, coat: 1800 };
const DEVICE_GAP = 0.9, MIN_DEVICE_H = 0.6;
const SHRINK = [1, 0.85, 0.7, 0.55, 0.45, 0.35]; // 자리가 없을 때 장치를 줄여 보는 배율 차례

// 자리를 찾는 차례: [빈칸 지도, 줄여 볼 배율, 허용하는 비탈, 최소 틈]
// 완만한 땅(조금 줄여서라도) → 비탈진 땅 → 간격 없이 겹치지만 않는 자리 → 틈이 거의 없는 자리 (2026-12-16: 받침이 높아지지 않게 완만한 땅부터)
const SEARCHES = (cells, tight) => [[cells, [1, 0.85, 0.7], 0.5], [tight, [1, 0.85, 0.7], 0.5], [cells, SHRINK], [tight, SHRINK], [tight, SHRINK, undefined, 0.12]];

/** 점마다의 밝기(levels)를 role('new' 방금 더한 선지, 'old' 그 전 선지) 색으로 칠한다 */
export function tintLayer(levels, role) {
  const { color, range: [low, span] } = TINT[role], out = new Float32Array(levels.length * 3);
  for (let i = 0; i < levels.length; i++) out.set(color(low + span * levels[i]), i * 3);
  return out;
}

const loader = new GLTFLoader();
const models = new Map();
// 한 파일로 묶으면 모델이 데이터 주소로 들어온다. 공유 링크에서는 fetch 가 막히므로 직접 풀어서 읽는다
const loadGlb = url => {
  if (!url.startsWith('data:')) return loader.loadAsync(url);
  return loader.parseAsync(Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0)).buffer, '');
};
const loadModel = name => {
  if (!MODELS[name]) throw new Error(`placement: 모델 '${name}' 이 없어요`);
  if (!models.has(name)) models.set(name, loadGlb(MODELS[name]).then(gltf => gltf.scene));
  return models.get(name);
};

// asset 대신 box: [가로, 높이, 두께] 를 주면 바닥이 자리에 닿는 상자를 그린다 (방열판처럼 모델 없이 되는 단순한 모양)
const boxOf = ([w, h, d]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)), root = new THREE.Group();
  root.add(mesh);
  return root;
};
const partModel = part => (part.box ? boxOf(part.box) : loadModel(part.asset));

/** 모델의 실제 크기 배율: JSON scale × 원래 크기 비율 (modelSizes.json). 그래서 scale 1 이 원래 크기다. 상자는 box 값이 곧 크기다 */
export const realScale = part => (part.scale ?? 1) * (part.box ? 1 : (modelSizes.sizes[part.asset] ?? 1) * modelSizes.tile);

// 모델 모서리를 따라 점을 깐다. 색은 메시 재질 색(밝기만 쓰고 toneColors 가 파랑 단계로 바꾼다)
const va = new THREE.Vector3(), vb = new THREE.Vector3();
function sampleEdges(root, matrix, spacing, random) {
  const positions = [], colors = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.getAttribute('position')) return;
    // 어두운 재질(바위·흙 등)은 가는 선이 배경에 묻히므로 밝기 바닥을 올린다 (밝은 쪽 순서는 그대로)
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const base = (material?.color ?? new THREE.Color(1, 1, 1)).clone().lerp(new THREE.Color(1, 1, 1), LINE_FLOOR);
    const edges = new THREE.EdgesGeometry(mesh.geometry, EDGE_ANGLE), line = edges.getAttribute('position');
    for (let s = 0; s < line.count; s += 2) {
      va.fromBufferAttribute(line, s).applyMatrix4(mesh.matrixWorld).applyMatrix4(matrix);
      vb.fromBufferAttribute(line, s + 1).applyMatrix4(mesh.matrixWorld).applyMatrix4(matrix);
      const n = Math.max(1, Math.ceil(va.distanceTo(vb) / spacing)), jitter = random() * 0.5;
      for (let k = 0; k <= n; k++) {
        const t = Math.min(1, (k + (k && k < n ? jitter : 0)) / n);
        positions.push(va.x + (vb.x - va.x) * t, va.y + (vb.y - va.y) * t, va.z + (vb.z - va.z) * t);
        colors.push(base.r, base.g, base.b);
      }
    }
    edges.dispose();
  });
  return { positions: Float32Array.from(positions), colors: Float32Array.from(colors) };
}
// 여러 모델이 같은 선을 겹쳐 그린 곳(맞닿은 벽 등)은 한 칸에 점 하나만 남긴다
function thin(positions, colors, spacing) {
  const seen = new Set(), keep = [];
  for (let i = 0; i < positions.length / 3; i++) {
    const key = [0, 1, 2].map(k => Math.floor(positions[i * 3 + k] / spacing)).join(',');
    if (!seen.has(key)) { seen.add(key); keep.push(i); }
  }
  const step = Math.max(1, keep.length / MAX_POINTS), out = empty(Math.min(keep.length, MAX_POINTS));
  for (let j = 0; j < out.shake.length; j++) {
    const i = keep[Math.floor(j * step)];
    out.positions.set(positions.subarray(i * 3, i * 3 + 3), j * 3); out.colors.set(colors.subarray(i * 3, i * 3 + 3), j * 3);
  }
  return out;
}

// 지난 주차 건물은 선 대신 면(로우 폴리)으로 그린다: 모델 삼각형을 지역 좌표로 옮겨 그대로 모은다
const fa = new THREE.Vector3();
function collectFaces(root, matrix) {
  const out = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.geometry.getAttribute('position')) return;
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      fa.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(matrix);
      out.push(fa.x, fa.y, fa.z);
    }
    if (geometry !== mesh.geometry) geometry.dispose();
  });
  return out;
}
const FACE_LIGHT = new THREE.Vector3(0.45, 1, 0.3).normalize(); // 면 밝기를 정하는 고정 빛 방향 (지역 좌표)
export const FACE_RANGE = [0.35, 0.3]; // 지난 건물 면의 [가장 어두운 밝기, 밝기 폭]. 반투명(main.js FACE_OPACITY)이라 실제로는 더 흐리다
/** 삼각형 목록(faces)의 면마다 하나의 회색 밝기를 준다. 면이 빛을 향할수록 밝아 각진 로우 폴리로 보인다 */
export function faceColors(faces) {
  const out = new Float32Array(faces.length), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const [low, span] = FACE_RANGE;
  for (let i = 0; i < faces.length; i += 9) {
    a.fromArray(faces, i); b.fromArray(faces, i + 3); c.fromArray(faces, i + 6);
    const normal = c.sub(b).cross(a.sub(b)).normalize();
    const color = gray(low + span * Math.abs(normal.dot(FACE_LIGHT)));
    for (let k = 0; k < 9; k += 3) out.set(color, i + k);
  }
  return out;
}

// 와이어프레임은 속이 비어 있어서, 장치 자리를 찾을 때 쓰는 '차지한 자리'는 점 대신 모델 상자로 만든다:
// 상자 바닥 넓이를 칸(0.2)마다 덮는 기둥의 아래·위 두 점
function blockOf(root, matrix) {
  const box = new THREE.Box3().setFromObject(root).applyMatrix4(matrix), out = [];
  for (let x = box.min.x; x <= box.max.x + 0.1; x += 0.2) for (let z = box.min.z; z <= box.max.z + 0.1; z += 0.2)
    out.push(Math.min(x, box.max.x), box.min.y, Math.min(z, box.max.z), Math.min(x, box.max.x), box.max.y, Math.min(z, box.max.z));
  return out;
}

const empty = n => ({ positions: new Float32Array(n * 3), colors: new Float32Array(n * 3), shake: new Float32Array(n) });
/** 그 부품이 놓일 지대 좌표. spot 이 있으면 그 자리 기준 상대 위치(offset), lift 는 바닥에서 띄우는 높이 */
function partSpot(site, part, spot) {
  if (!spot) {
    const [x, y, z] = placeAt(site, part.position ?? [0, 0], part.crest);
    return [x, y + (part.lift ?? 0), z];
  }
  const [dx, dz] = part.offset ?? [0, 0];
  return [spot[0] + dx, spot[1] + (part.lift ?? 0), spot[2] + dz];
}
// rotation 은 세로축으로 도는 각, tilt 는 모델 앞(+z)이 위로 들리도록 옆축(x)으로 세우는 각 (도)
const placement = (site, part, spot) => new THREE.Matrix4().compose(
  new THREE.Vector3(...partSpot(site, part, spot)),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(part.rotation ?? 0))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(part.tilt ?? 0))),
  new THREE.Vector3().setScalar(realScale(part)));

/** 모델 여러 개를 각자 자리에 놓고 모서리 선을 점으로 그린다. 색은 프로젝트 규칙으로 바꾼 뒤 kind 에 맞게 밝기를 맞춘다 */
async function sampleParts(site, parts, kind, spot, seed, { spacing = EDGE_SPACING, gain = GAIN[kind] } = {}) {
  const random = mulberry32(seed), chunks = [], blocks = [], faces = [];
  for (const part of parts) {
    const root = await partModel(part), matrix = placement(site, part, spot);
    if (part.tilt) {
      // 세운 모델이 땅에 파묻히지 않게, 가장 낮은 곳이 자리 높이에 닿도록 올린다
      root.updateWorldMatrix(true, true);
      const low = new THREE.Box3().setFromObject(root).applyMatrix4(matrix).min.y, floor = partSpot(site, part, spot)[1];
      if (low < floor) matrix.premultiply(new THREE.Matrix4().makeTranslation(0, floor - low, 0));
    }
    root.updateWorldMatrix(true, true);
    chunks.push(sampleEdges(root, matrix, spacing, random));
    blocks.push(...blockOf(root, matrix));
    for (const v of collectFaces(root, matrix)) faces.push(v);
  }
  const total = chunks.reduce((sum, c) => sum + c.positions.length, 0);
  const positions = new Float32Array(total), colors = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) { positions.set(c.positions, offset); colors.set(c.colors, offset); offset += c.positions.length; }
  const out = thin(positions, colors, spacing * 0.7);
  toneColors(out.positions, out.colors);
  // 가는 선은 어두우면 배경에 묻힌다: 파랑 단계 LINE_MIN 보다 어두운 점은 그 밝기까지 올린다
  const floor = blue(LINE_MIN), lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], min = lum(floor);
  out.levels = new Float32Array(out.shake.length);
  for (let i = 0; i < out.colors.length; i += 3) {
    const c = out.colors.subarray(i, i + 3), l = lum(c);
    if (l < min) for (let j = 0; j < 3; j++) c[j] = Math.max(c[j] * (min / (l || 1)), floor[j] * (1 - l / min));
    for (let j = 0; j < 3; j++) c[j] = Math.min(1, c[j] * gain);
    // 색은 선택 순서에 따라 바뀌므로(tintLayer) 밝기 차이만 남긴다.
    // 선 점은 촘촘해서 더하기 블렌딩으로 겹쳐 밝아지므로, 한 점은 어둡게 둬야 주황이 흰색으로 날아가지 않는다
    out.levels[i / 3] = Math.min(1, lum(c) / (lum(blue(1)) || 1));
  }
  out.colors.set(tintLayer(out.levels, 'new'));
  out.blocks = Float32Array.from(blocks);
  out.faces = Float32Array.from(faces);
  return out;
}

/** 주거 모듈 레이어 (지대 좌표). view 는 용암동굴 보기('interior' 면 봉쇄막 양쪽 반).
 * home: true 인 부품 자리는 homes 로 돌려준다 (O-3 처럼 집마다 장치를 두는 산소 선지가 쓴다) */
export async function buildModule(site, id, view) {
  const def = choiceData.layers.module[id];
  if (def.parts[0].special === 'caveSeal') return buildCaveSeal(LAYER_POINTS.seal, definitions.lavaTube, view !== 'interior');
  const out = await sampleParts(site, def.parts, 'module', null, 7001, def);
  out.homes = [];
  for (const part of def.parts.filter(p => p.home)) {
    const box = new THREE.Box3().setFromObject(await loadModel(part.asset)).applyMatrix4(placement(site, part));
    const at = partSpot(site, { ...part, lift: 0 });
    out.homes.push({ at, top: box.max.y, r: Math.max(at[0] - box.min.x, box.max.x - at[0], at[2] - box.min.z, box.max.z - at[2]) });
  }
  return out;
}

// 장치(부품 묶음)의 바닥 반지름·높이: 부품마다 실제 크기 상자를 offset 자리에 놓고 합친다
async function footprintOf(parts) {
  if (!parts.length) return { r: 0, h: 0.3 }; // 모델 없이 점으로만 그리는 장치 (평원 물웅덩이)
  const all = new THREE.Box3();
  // 돌려 놓은 부품은 돌린 모양 그대로 잰다 (2026-12-16: 돌리기 전 크기로 재서 옆 장치와 겹치는 일이 있었다)
  for (const part of parts) all.union(new THREE.Box3().setFromObject(await partModel(part)).applyMatrix4(placement(null, part, [0, 0, 0])));
  return { r: Math.max(Math.abs(all.min.x), all.max.x, Math.abs(all.min.z), all.max.z) * 1.05, h: all.max.y };
}

const FOOTING = 0.12; // 자리의 높낮이 차이가 이보다 크면 장치 밑에 받침을 둔다
/** 비탈에 놓인 장치가 땅에 파묻히지 않게 한다 (2026-12-16): 장치를 바닥 중 가장 높은 곳에 맞춰 올리고, 낮은 쪽에 생긴 틈은 받침 상자 하나로 메운다.
 * 부품의 ground: 'own' 은 저마다 제 자리 땅에 맞추고(따로 떨어진 천막·거울), 'stand' 는 받침 없이 제 자리 땅에 선다(사람).
 * 반환: { spot, parts, deep } (deep 은 자리 높이에서 받침 바닥까지의 깊이) */
async function levelOn(heightAt, parts, spot) {
  const boxes = new Map();
  for (const part of parts) boxes.set(part, new THREE.Box3().setFromObject(await partModel(part)).applyMatrix4(placement(null, { ...part, lift: 0 }, [0, 0, 0])));
  // 상자 바닥 아래 땅의 가장 낮은 곳과 높은 곳
  const range = box => {
    let low = Infinity, high = -Infinity;
    for (let i = 0; i <= 6; i++) for (let k = 0; k <= 6; k++) {
      const y = heightAt(spot[0] + box.min.x + (box.max.x - box.min.x) * i / 6, spot[2] + box.min.z + (box.max.z - box.min.z) * k / 6);
      if (Number.isFinite(y)) { low = Math.min(low, y); high = Math.max(high, y); }
    }
    return { low, high };
  };
  const base = parts.filter(p => !p.ground && !p.lift), all = base.reduce((box, p) => box.union(boxes.get(p)), new THREE.Box3());
  const under = base.length ? range(all) : null, top = under && Number.isFinite(under.high) ? under.high : spot[1], out = [];
  let deep = 0;
  const footing = (box, low, y, part) => {
    deep = Math.max(deep, top - low);
    if (y - low <= FOOTING) return;
    // 부품 하나의 받침은 그 부품과 같은 방향으로 돌려 놓는다 (비스듬히 늘어선 거울·패널의 받침끼리 겹치지 않게)
    if (part) out.push({ box: [part.size.x, y - low, part.size.z], offset: part.offset, rotation: part.rotation, lift: low - top });
    else out.push({ box: [box.max.x - box.min.x, y - low, box.max.z - box.min.z], offset: [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2], lift: low - top });
  };
  for (const part of parts) {
    const [dx, dz] = part.offset ?? [0, 0];
    if (part.ground === 'stand') out.push({ ...part, lift: heightAt(spot[0] + dx, spot[2] + dz) - top });
    else if (part.ground === 'own') {
      const { low, high } = range(boxes.get(part));
      out.push({ ...part, lift: high - top });
      const size = new THREE.Box3().setFromObject(await partModel(part)).getSize(new THREE.Vector3()).multiplyScalar(realScale(part));
      footing(null, low, high, { size, offset: part.offset, rotation: part.rotation });
    } else out.push(part);
  }
  if (under) footing(all, under.low, top);
  return { spot: [spot[0], top, spot[2]], parts: out, deep };
}

/** 산소 오버레이 레이어. moduleData 는 지금 주거 모듈 레이어({ positions, homes, blocks }).
 * parts 는 찾은 자리를 기준으로 offset 만큼 떨어져 놓이는 장치 묶음.
 * perHome 이면 주거 모듈의 집(homes)마다 그 옆 빈자리에 같은 장치를 하나씩 둔다.
 * wallCoat 는 지금 주거 모듈 겉면을 덮는 크림 점이라 모듈 점이 필요하다.
 * placed 는 앞서 놓은 오버레이 레이어들이다. 주차가 쌓여도 장치가 서로 겹치지 않게 그 자리를 비워 둔다 */
// 장치마다 마지막으로 놓은 자리. 키운 장치(like)는 원래 장치 자리에서 그대로 커진다
const lastSpots = new Map();
// stage 가 있는 부품(창고에 쌓는 상자)은 단계마다 따로 점을 만들어, 점마다 몇 번째로 나타날지(stages) 붙인다
async function sampleStaged(site, parts, spot, seed, def) {
  const groups = new Map();
  for (const part of parts) groups.set(part.stage ?? 0, [...(groups.get(part.stage ?? 0) ?? []), part]);
  if (groups.size < 2) return sampleParts(site, parts, 'overlay', spot, seed, def);
  const pieces = [];
  for (const [stage, group] of [...groups].sort((a, b) => a[0] - b[0])) pieces.push([stage, await sampleParts(site, group, 'overlay', spot, seed + stage * 31, def)]);
  const n = pieces.reduce((sum, [, c]) => sum + c.shake.length, 0), out = empty(n);
  out.levels = new Float32Array(n); out.stages = new Float32Array(n);
  let at = 0;
  for (const [stage, c] of pieces) {
    out.positions.set(c.positions, at * 3); out.colors.set(c.colors, at * 3); out.levels.set(c.levels, at);
    out.stages.fill(stage, at, at + c.shake.length); at += c.shake.length;
  }
  out.faces = Float32Array.from(pieces.flatMap(([, c]) => [...c.faces]));
  return out;
}

export async function buildOverlay(site, id, moduleData = {}, placed = []) {
  const def = overlayDef(id), { positions: modulePoints, homes = [], blocks } = moduleData;
  if (def.special === 'wallCoat') {
    if (!modulePoints) return empty(0);
    const m = modulePoints.length / 3, random = mulberry32(5150), n = Math.min(LAYER_POINTS.coat, Math.round(m * 0.3)), out = empty(n);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(random() * m) * 3;
      out.positions.set([0, 1, 2].map(j => modulePoints[k + j] + (random() - 0.5) * 0.06), i * 3);
      out.colors.set(cream(0.4 + random() * 0.35), i * 3);
    }
    return out;
  }
  // anchor: 앞서 놓은 이 장치들(id 목록) 안에 놓는다. 그 장치와 같은 자리·같은 배율 (작물은 고른 농장 안에)
  const hosts = def.anchor ? placed.filter(layer => def.anchor.includes(layer.id) && layer.spots?.length) : [];
  const host = hosts[0];
  // scaleAt: 지대마다 장치 묶음 크기 배율 (좁은 동굴에서는 작게 둬야 바닥에 들어간다). 기대는 장치가 있으면 그 배율을 따른다
  const letter = siteLetter(site), k0 = host?.scale ?? def.scaleAt?.[letter] ?? 1;
  const source = def.partsAt?.[letter] ?? def.parts ?? [def];
  const water = def.water?.type ? def.water : def.water?.[letter];
  // faceStar: 장치 묶음 전체를 항성 방위로 돌린다 (태양광 패널 앞면이 별을 향하게). 모델 앞면(+z)이 별 쪽으로 가고,
  // 옆으로 늘어선 줄(offset)도 함께 돌아 패널끼리 가리지 않는다
  const turn = def.faceStar ? definitions[site].star.azimuth : 0, c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  // 장치 묶음을 f 배로 줄여 만든다. 빈자리가 없으면(좁은 동굴) 조금씩 줄여 겹치지 않는 자리를 찾는다 (SHRINK)
  const shaped = async f => {
    const k = k0 * f;
    const parts = source.map(p => {
      const [dx, dz] = (p.offset ?? [0, 0]).map(v => v * k);
      // faceTilt: 모델 앞면이 원래 하늘로 들린 각. 별 높이만큼만 남도록 세워 앞면이 별을 똑바로 마주 보게 한다
      const tilt = def.faceStar && p.faceTilt != null ? p.faceTilt - definitions[site].star.elevation : p.tilt;
      // 쌓는 상자(stage)는 띄우는 높이도 함께 줄인다 (아래 상자 위에 얹혀야 한다)
      const lift = (p.stage || p.stack) && p.lift ? p.lift * k : p.lift;
      return { ...p, scale: (p.scale ?? 1) * k, offset: [dx * c + dz * s, -dx * s + dz * c], rotation: (p.rotation ?? 0) + turn, tilt, lift };
    });
    const footprint = await footprintOf(parts);
    // reserve·물웅덩이: 모델 없이 점으로 그리는 부분까지 자리를 비워 둔다
    footprint.r = Math.max(footprint.r, (def.reserve ?? 0) * k, water?.type === 'pool' ? water.r * k : 0);
    // 장치 옆으로 비켜 그리는 물웅덩이·얼음 자리도 함께 비운다 (2026-12-16: 얼음 위에 다른 장치가 놓였다)
    if (water?.offset && water.r) footprint.extra = [{ dx: water.offset[0] * k, dz: water.offset[1] * k, r: water.r * k }];
    // 납작한 장치(물웅덩이 등)도 옆 장치와 높이가 겹치는 것으로 쳐서, 같은 바닥에 포개지지 않게 한다
    footprint.h = Math.max(footprint.h, MIN_DEVICE_H);
    return { parts, footprint, f };
  };
  const cells = occupancy(blocks ?? modulePoints);
  // 장치 자리는 바닥 원 전체를 막는다 (큰 장치도 틈으로 다른 장치가 들어오지 않게)
  // DEVICE_GAP: 장치끼리 이만큼 더 떨어뜨린다 (붙어 보이지 않게, 2026-11-11 사용자 요청). 좁은 지대는 장치 배율만큼 줄인다
  // tight 은 간격 없이 장치 자리만 막은 칸이다. 간격까지 두고는 자리가 없을 때(꽉 찬 동굴) 겹치지만 않게 쓴다
  const tight = new Map(cells);
  const reserve = (spot, { r: r0, h, deep = 0, extra = [] }) => {
    for (const { dx, dz, r } of extra) reserve([spot[0] + dx, spot[1], spot[2] + dz], { r, h, deep });
    for (const [into, r] of [[cells, r0 + DEVICE_GAP * k0], [tight, r0]]) {
      // 아주 작은 장치(배터리·물통)도 가운데 점이 꼭 들어가게 가운데에서 양쪽으로 센다 (2026-12-16: 한 칸도 막지 못해 그 위에 배관이 놓였다)
      const disc = [], n = Math.ceil(r / 0.2), step = n ? r / n : 1;
      for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) { const x = i * step, z = k * step;
        if (Math.hypot(x, z) <= r + 1e-6) disc.push(spot[0] + x, spot[1] - deep, spot[2] + z, spot[0] + x, spot[1] + h, spot[2] + z); }
      for (const [key, range] of occupancy(Float32Array.from(disc))) {
        // 이미 찬 칸이면 높이 범위를 합친다 (2026-12-16: 덮어써서, 지붕에 올린 장치 밑의 집이 빈자리로 보였다)
        const old = into.get(key);
        into.set(key, old ? [Math.min(old[0], range[0]), Math.max(old[1], range[1])] : range);
      }
    }
  };
  for (const layer of placed) for (const [i, spot] of (layer.spots ?? []).entries()) reserve(spot, layer.footprints?.[i] ?? layer.footprint);
  // hold: 그 장치를 위해 처음부터 비워 두는 자리 (동굴 안쪽 방은 큰 물웅덩이 자리). 다른 장치는 그곳을 피한다
  for (const [other, od] of Object.entries(choiceData.layers.overlay)) {
    const hold = od.hold?.[letter];
    if (hold && other !== id) reserve(placeAt(site, hold.at), { r: hold.r, h: MIN_DEVICE_H + 1, deep: 1 });
  }
  // 집마다 하나씩: 집 자리에서 가장 가까운 빈자리. 앞서 놓은 장치 자리도 막아서 서로 겹치지 않게 한다.
  // 집 벽에서 ROOF_REACH 안에 평평한 빈자리가 없으면(동굴 비탈 등) 그 집 지붕 위에 올린다
  // 한 대만 두는 장치는 집들의 한가운데에서 가장 가까운 빈자리를 찾는다 (집이 없으면 지대 기본 자리)
  const middle = homes.length && [0, 1, 2].map(j => homes.reduce((sum, h) => sum + h.at[j], 0) / homes.length);
  const wanted = def.perHome && homes.length ? homes : [{ at: middle || overlaySpot(site, id) }];
  // outside: 그 지대에서는 집 근처 대신 정해진 땅 위 자리에 둔다 (태양광은 동굴 안에 둘 수 없다)
  const outside = def.outside?.[siteLetter(site)];
  // away: 집 근처 대신 이 자리에서 가장 가까운 빈자리 (멀리 있는 수원처럼). 다른 장치 자리는 피한다
  const away = def.away?.[siteLetter(site)];
  // near: 앞서 놓은 이 장치들 바로 옆 빈자리에 둔다 (비상식량 창고는 농장 옆)
  const neighbor = def.near ? placed.find(layer => def.near.includes(layer.id) && layer.spots?.length) : null;
  if (neighbor) wanted.splice(0, wanted.length, { at: neighbor.spot });
  // like: 키운 장치는 원래 장치가 있던 자리 그대로에서 커진다 (자리를 새로 찾지 않는다)
  const raw = choiceData.layers.overlay[id], grownFrom = raw.like && lastSpots.get(raw.like);
  const spots = [], chunks = [], footprints = [];
  // room: 나중에 제자리에서 커지는 장치(like)가 있으면 커질 자리까지 빈 곳을 먼저 찾는다 (농장 크게 키우기)
  const room = Math.max(1, ...Object.values(choiceData.layers.overlay).filter(d => d.like === id).map(d => d.grow));
  const heightAt = outside ? (x, z) => surfaceSpot(site, [x, z])[1] : (x, z) => floorAt(site, x, z);
  let shrink = 1, animate = null;
  if (grownFrom?.site === site) {
    const shape = await shaped(grownFrom.shrink);
    shrink = grownFrom.shrink;
    const { spot, parts, deep } = await levelOn(heightAt, shape.parts, grownFrom.spot);
    shape.footprint.deep = deep;
    spots.push(spot); footprints.push(shape.footprint);
    reserve(spot, shape.footprint);
    chunks.push(await sampleParts(site, parts, 'overlay', spot, 7002, def));
    animate = growMotion(spot, 1 / raw.grow);
  } else if (host) {
    // 기대는 장치마다 그 자리에 그대로 넣는다. 자리는 이미 그 장치가 차지했으니 따로 비워 두지 않는다
    const shape = await shaped(1);
    for (const [k, spot] of hosts.flatMap(h => h.spots).entries()) {
      spots.push(spot); footprints.push(shape.footprint);
      chunks.push(await sampleParts(site, shape.parts, 'overlay', spot, 7002 + k, def));
    }
  }
  if (!host && !chunks.length) for (const [k, home] of wanted.entries()) {
    const wish = away ? placeAt(site, away) : home.at;
    let fit = null;
    if (!outside) search: for (const grow of room > 1 ? [room, 1] : [1]) for (const [grid, sizes, steep, clear] of SEARCHES(cells, tight)) {
      for (const f of sizes) {
        const shape = await shaped(f), at = findSpot(site, wish, { ...shape.footprint, r: shape.footprint.r * grow, h: shape.footprint.h * grow, steep, clear }, grid, true);
        if (at) { fit = { ...shape, spot: at }; break search; }
      }
    }
    const found = Boolean(fit);
    if (!fit) { const shape = await shaped(1); fit = { ...shape, spot: outside ? surfaceSpot(site, outside) : findSpot(site, wish, shape.footprint, cells) }; }
    let { parts, footprint, spot } = fit, roofed = false;
    if (k === 0) shrink = fit.f;
    // 집 근처에 빈자리가 없으면(못 찾았거나 너무 멀면) 그 집 지붕 위에 올린다
    if (!away && !outside && home.top != null && (!found || Math.hypot(spot[0] - home.at[0], spot[2] - home.at[2]) > home.r + ROOF_REACH)) {
      // 지붕 안에서 앞서 올린 장치·더 높은 옆집과 겹치지 않는 자리를 가운데부터 찾는다. 좁으면 장치를 줄인다
      // (2026-12-16: 옆으로만 비켜서 지붕 밖으로 나가거나 옆집 속에 들어갔다)
      const roof = placed.flatMap(layer => (layer.spots ?? []).map((s, i) => [s, (layer.footprints?.[i] ?? layer.footprint).r])).filter(([s]) => Math.abs(s[1] - home.top) < 0.01);
      const roofSpot = r => {
        const reach = Math.max(0, Math.min(home.r - r, home.r * 0.6)), tries = [], house = occupancy(blocks);
        for (let x = -reach; x <= reach + 1e-6; x += 0.1) for (let z = -reach; z <= reach + 1e-6; z += 0.1) tries.push([x, z]);
        if (!reach) tries.push([0, 0]);
        tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        const free = tries.find(([dx, dz]) => {
          const x = home.at[0] + dx, z = home.at[2] + dz;
          return roof.every(([s, q]) => Math.hypot(s[0] - x, s[2] - z) >= q + r + 0.1) && isClear(house, x, home.top + 0.15, z, { r, h: MIN_DEVICE_H, clear: 0 });
        });
        return free && [home.at[0] + free[0], home.top, home.at[2] + free[1]];
      };
      for (const f of SHRINK) {
        const shape = await shaped(f), at = roofSpot(shape.footprint.r);
        if (at) { ({ parts, footprint } = shape); spot = at; roofed = true; if (k === 0) shrink = f; break; }
      }
    }
    if (!roofed) ({ spot, parts, deep: footprint.deep } = await levelOn(heightAt, parts, spot));
    spots.push(spot); footprints.push(footprint);
    reserve(spot, footprint);
    chunks.push(await sampleStaged(site, parts, spot, 7002 + k, def));
  }
  const n = chunks.reduce((sum, c) => sum + c.shake.length, 0), out = empty(n);
  let offset = 0;
  out.levels = new Float32Array(n);
  out.faces = new Float32Array(chunks.reduce((sum, c) => sum + c.faces.length, 0));
  chunks.reduce((at, c) => (out.faces.set(c.faces, at), at + c.faces.length), 0);
  if (chunks.some(c => c.stages)) out.stages = new Float32Array(n);
  for (const c of chunks) {
    out.positions.set(c.positions, offset * 3); out.colors.set(c.colors, offset * 3); out.levels.set(c.levels, offset);
    if (c.stages) out.stages.set(c.stages, offset);
    offset += c.shake.length;
  }
  // 나타나는 움직임 (main.js 가 data.animate 를 매 장면 부른다): 제자리에서 커지기, 또는 상자가 하나씩 떨어져 쌓이기
  out.animate = animate ?? (out.stages ? fillMotion(out.stages, 0.7 * k0 * shrink) : undefined);
  if (spots.length) lastSpots.set(id, { site, spot: spots[0], shrink });
  out.id = id; out.scale = k0 * shrink;
  out.spot = spots[0]; out.spots = spots; out.footprints = footprints; out.shrink = shrink;
  out.footprint = footprints.reduce((a, b) => (b.r > a.r ? b : a), footprints[0] ?? { r: 0, h: 0 });
  return out;
}
