// 엔딩 마지막 장면 도우미 (2026-12-01 사용자: 1억 명이 이주하는 이야기라 실제 이주 뒤에는 규모가 커져야 한다,
// 결과창에 사람들이 확대돼 나오면 재밌겠다). main.js 는 건드리지 않는다: people.js 가 건넨 장면 손잡이(window.people.stage)만 쓴다.
//  - growSettlement: 지금 지은 기지(주거 + 장치 점)를 지형 곳곳에 여러 벌 복제해 넓어진 정착지를 가까운 곳부터 퍼지게 그린다.
//    점은 같은 공통 점 머티리얼 하나, 색은 원래 기지 점의 색 그대로 (CLAUDE.md 렌더링 · 색 규칙)
//  - cameraTo: 3D 화면의 카메라를 천천히 옮긴다. 회전 중심(OrbitControls target)은 main.js 안에 있어 바꿀 수 없으므로,
//    카메라를 조금 비켜 세웠을 때 바라보는 방향이 어떻게 바뀌는지로 회전 중심을 재고, 그 중심을 바라보는 자리로만 옮긴다.
import * as THREE from 'three';
import { floorAt } from './choices.js';
import { blueStep, cream } from './palette.js';

// 복제 기지의 점 색: 밝기 → 파랑 단계, 가장 밝은 곳은 크림(창문 · 불빛) — palette.js 함수로만
const tone = level => (level > 0.92 ? cream(0.95) : blueStep(0.18 + 0.72 * level));

const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const stage = () => window.people?.stage;

/** 카메라가 늘 바라보는 회전 중심(월드 좌표)을 잰다: 두 자리에서 본 시선이 만나는 곳 */
export async function orbitCenter() {
  const s = stage();
  if (!s) return null;
  const camera = s.camera, p1 = camera.position.clone(), d1 = camera.getWorldDirection(new THREE.Vector3());
  const side = new THREE.Vector3().crossVectors(d1, camera.up).normalize();
  const step = Math.max(1e-4, p1.length() * 0.002);
  camera.position.addScaledVector(side, step);
  await frame(); await frame();
  const p2 = camera.position.clone(), d2 = camera.getWorldDirection(new THREE.Vector3());
  camera.position.copy(p1);
  await frame();
  // 두 직선 p1 + t·d1, p2 + u·d2 가 가장 가까워지는 점
  const r = p1.clone().sub(p2), a = d1.dot(d1), b = d1.dot(d2), c = d2.dot(d2), d = d1.dot(r), e = d2.dot(r), den = a * c - b * b;
  if (Math.abs(den) < 1e-10) return p1.clone().addScaledVector(d1, 1);
  const t = (b * e - c * d) / den, u = (a * e - b * d) / den;
  return p1.clone().addScaledVector(d1, t).add(p2.clone().addScaledVector(d2, u)).multiplyScalar(0.5);
}

/** 카메라를 to 자리로 ms 동안 부드럽게 옮긴다 (바라보는 곳은 회전 중심 그대로) */
export async function cameraTo(to, ms = 2400, reduced = false) {
  const camera = stage()?.camera;
  if (!camera) return;
  const from = camera.position.clone(), t0 = performance.now();
  if (reduced) { camera.position.copy(to); return; }
  for (;;) {
    const k = Math.min(1, (performance.now() - t0) / ms), e = k * k * (3 - 2 * k);
    camera.position.lerpVectors(from, to, e);
    if (k >= 1) return;
    await frame();
  }
}

/** 지역 좌표(기지 바닥 기준)의 '위' 방향과 한 단위 길이 (월드) */
function localAxes() {
  const parent = stage().parent;
  parent.updateMatrixWorld();
  const origin = parent.localToWorld(new THREE.Vector3()), up = parent.localToWorld(new THREE.Vector3(0, 1, 0)).sub(origin);
  return { origin, unit: up.length(), up: up.normalize() };
}

/** 서 있는 사람들의 가운데 (월드) — 없으면 null */
export function crewCenter() {
  const list = (window.people?.list ?? []).filter(p => p.view?.holder);
  if (!list.length) return null;
  const sum = new THREE.Vector3(), w = new THREE.Vector3();
  for (const p of list) sum.add(p.view.holder.getWorldPosition(w));
  return sum.multiplyScalar(1 / list.length);
}

/** 사람들을 크게: 회전 중심과 사람들을 잇는 선 바깥쪽 가까이에서, 조금 위에서 내려다본다 */
export async function closeUp(center, ms, reduced) {
  const people = crewCenter(), { up, unit } = localAxes();
  if (!people || !center) return false;
  const camera = stage().camera, flat = people.clone().sub(center).addScaledVector(up, -people.clone().sub(center).dot(up));
  if (flat.length() < unit * 1.5) flat.copy(camera.position).sub(center).addScaledVector(up, -camera.position.clone().sub(center).dot(up));   // 사람들이 회전 중심 가까이 있으면 지금 보는 방향 그대로 다가간다
  flat.normalize();
  const reach = Math.max(people.distanceTo(center), unit * 2) + unit * 3.2;   // 사람 키 0.5 → 화면에 크게 들어오는 거리
  await cameraTo(center.clone().addScaledVector(flat, reach).addScaledVector(up, unit * 1.6), ms, reduced);
  return true;
}

/** 넓게: 회전 중심에서 지금 방향으로 멀리, 높이 올라가 지형 전체를 내려다본다 */
export async function pullBack(center, ms, reduced) {
  const camera = stage().camera, { up, unit } = localAxes();
  const flat = camera.position.clone().sub(center);
  flat.addScaledVector(up, -flat.dot(up)).normalize();
  const angle = 38 * Math.PI / 180, dist = unit * 60;   // OrbitControls 최대 거리(65)보다 조금 안쪽
  await cameraTo(center.clone().addScaledVector(flat, dist * Math.cos(angle)).addScaledVector(up, dist * Math.sin(angle)), ms, reduced);
}

// 기지 점 모으기: 지은 레이어(주거 · 장치)의 점을 지역 좌표로 (보이지 않게 접힌 점 레이어도 모양은 그대로 있다)
function baseCloud() {
  const parent = stage().parent, holder = parent.children.find(c => c.isGroup && c.children.some(o => o.isPoints && o.geometry.getAttribute('position')?.count > 500));
  if (!holder) return null;
  parent.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(parent.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const positions = [], colors = [];
  for (const layer of holder.children) {
    if (!layer.isPoints) continue;
    // 밝기만 읽는다 (주차마다 덧입힌 색: 지난 선택 주황 등은 버린다). 색은 아래에서 파랑 단계 · 크림으로 다시 칠한다
    const pos = layer.geometry.getAttribute('position'), col = layer.geometry.getAttribute('aColor') ?? layer.geometry.getAttribute('color');
    if (!pos || !col || pos.count === 0) continue;
    m.multiplyMatrices(inverse, layer.matrixWorld);
    let top = 1e-6;
    for (let i = 0; i < pos.count; i++) top = Math.max(top, col.getX(i), col.getY(i), col.getZ(i));
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      positions.push(v.x, v.y, v.z); colors.push(Math.max(col.getX(i), col.getY(i), col.getZ(i)) / top);
    }
  }
  return positions.length ? { positions, levels: colors, count: positions.length / 3 } : null;
}

/** 복제할 자리: 기지 둘레 격자(살짝 흔들림), 가까운 곳부터. 지형 밖과 기지 자리는 비운다 */
function plots(cx, cz, size, { spanX = 42, spanZ = 32, many = true } = {}) {
  const step = size * 1.08, out = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
    if (!gx && !gz) continue;
    const x = cx + gx * step + (rnd() - 0.5) * step * 0.25, z = cz + gz * step * 0.9 + (rnd() - 0.5) * step * 0.25;
    if (Math.abs(x) > spanX || Math.abs(z) > spanZ) continue;
    out.push({ x, z, turn: Math.floor(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.3, d: Math.hypot(x - cx, z - cz) });
  }
  out.sort((a, b) => a.d - b.d);
  return many ? out : out.slice(0, 4);
}

let grown = null;
/**
 * 넓어진 정착지를 더하고 가까운 곳부터 퍼지게 그린다.
 * scale: 'city'(결말 5: 지형 끝까지) · 'few'(결말 4: 둘레 몇 곳만)
 */
export async function growSettlement(scale = 'city', ms = 5200, reduced = false) {
  const s = stage();
  if (!s || grown) return null;
  const site = s.site?.();
  if (!site) return null;
  const base = baseCloud();
  if (!base) return null;
  if (site === 'lavaTube') return growCaves(base, scale, ms, reduced);   // 동굴은 땅 위가 아니라 땅속으로 갈래를 친다
  // 기지 가운데와 크기 (바닥 평면)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < base.count; i++) { const x = base.positions[i * 3], z = base.positions[i * 3 + 2]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, size = Math.max(maxX - minX, maxZ - minZ, 8);
  const spots = plots(cx, cz, size, { many: scale === 'city' });
  // 멀수록 점을 덜 쓴다 (복제 한 벌에 원래 점의 1/12 ~ 1/28)
  const ground = (x, z) => { const y = floorAt(site, x, z); return Number.isFinite(y) ? y : 0; };
  const baseGround = new Float32Array(base.count);
  for (let i = 0; i < base.count; i++) baseGround[i] = ground(base.positions[i * 3], base.positions[i * 3 + 2]);
  const pos = [], col = [];
  for (const spot of spots) {
    const every = Math.round(12 + Math.min(16, spot.d / 3)), c = Math.cos(spot.turn), sn = Math.sin(spot.turn);
    for (let i = (spot.x * 7 | 0) & 7; i < base.count; i += every) {
      const lx = base.positions[i * 3] - cx, lz = base.positions[i * 3 + 2] - cz;
      const x = spot.x + lx * c - lz * sn, z = spot.z + lx * sn + lz * c;
      pos.push(x, base.positions[i * 3 + 1] - baseGround[i] + ground(x, z), z);
      col.push(...tone(base.levels[i]));
    }
  }
  if (!pos.length) return null;
  return reveal(pos, col, ms, reduced, spots.length);
}

/** 점들을 한 덩어리로 더하고 앞에서부터(가까운 것부터) 차례로 그린다 */
async function reveal(pos, col, ms, reduced, copies) {
  const s = stage();
  const geometry = s.geometryFrom({ positions: new Float32Array(pos), colors: new Float32Array(col) });
  const points = new THREE.Points(geometry, s.material);
  points.frustumCulled = false;
  const total = pos.length / 3;
  geometry.setDrawRange(0, 0);
  s.parent.add(points);
  grown = points;
  const t0 = performance.now();
  for (;;) {
    const k = reduced ? 1 : Math.min(1, (performance.now() - t0) / ms);
    geometry.setDrawRange(0, Math.floor(total * k * k));
    if (k >= 1) break;
    await frame();
  }
  return { copies, points: total };
}

// 동굴 그물: 지금 동굴(벽 점 + 안에 지은 기지)을 땅속 갈래로 여러 벌 복제한다. 입구 쪽 끝을 중심으로 부채꼴로 뻗고,
// 갈래 끝에서 다시 갈라진다 (결말 5: 두 겹 갈래, 결말 4: 한 겹 몇 갈래). 땅 위 점은 빼고 땅속(벽 · 바닥)만 쓴다
function caveShell() {
  const parent = stage().parent, terrain = parent.children.find(c => c.isPoints && c.geometry.getAttribute('position')?.count > 20000);
  if (!terrain) return null;
  const pos = terrain.geometry.getAttribute('position'), col = terrain.geometry.getAttribute('aColor') ?? terrain.geometry.getAttribute('color');
  const positions = [], levels = [];
  let top = 1e-6;
  for (let i = 0; i < pos.count; i += 3) top = Math.max(top, col.getX(i), col.getY(i), col.getZ(i));
  for (let i = 0; i < pos.count; i += 2) {
    const y = pos.getY(i);
    if (y > -0.9) continue;   // 땅 위 · 지표는 뺀다
    positions.push(pos.getX(i), y, pos.getZ(i)); levels.push(Math.max(col.getX(i), col.getY(i), col.getZ(i)) / top);
  }
  return { positions, levels, count: positions.length / 3 };
}
async function growCaves(base, scale, ms, reduced) {
  const shell = caveShell();
  if (!shell) return null;
  // 동굴은 x 축을 따라 뻗는다 (입구는 -x 쪽). 갈래의 뿌리는 입구에서 조금 안쪽
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < shell.count; i++) { const x = shell.positions[i * 3]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
  const length = maxX - minX, hub = { x: minX + length * 0.35, z: 0 };
  const branches = [];
  const fan = scale === 'city' ? [-62, -34, 34, 62, 180 - 40, 180 + 40] : [-38, 38];
  for (const deg of fan) {
    const a = deg * Math.PI / 180;
    branches.push({ a, x: hub.x, z: hub.z, depth: -0.6, d: 1 });
    if (scale === 'city') {   // 갈래 끝에서 한 번 더 갈라진다
      const ex = hub.x + Math.cos(a) * length * 0.62, ez = hub.z + Math.sin(a) * length * 0.62;
      for (const turn of [-0.5, 0.5]) branches.push({ a: a + turn, x: ex, z: ez, depth: -1.2, d: 2 });
    }
  }
  const pos = [], col = [];
  const put = (src, levels, every, b, shrink, lift = 0) => {
    const c = Math.cos(b.a), sn = Math.sin(b.a);
    for (let i = 0; i < src.length / 3; i += every) {
      const lx = (src[i * 3] - hub.x) * shrink, lz = src[i * 3 + 2] * shrink, y = src[i * 3 + 1] * shrink + b.depth;
      if (lx < -0.5) continue;   // 갈래는 뿌리에서 바깥쪽으로만
      const x = b.x + lx * c - lz * sn, z = b.z + lx * sn + lz * c;
      if (Math.abs(x) > 44 || Math.abs(z) > 34) continue;
      pos.push(x, y, z); col.push(...tone(Math.min(1, levels[i] + lift)));
    }
  };
  for (const b of branches) {
    const shrink = b.d === 1 ? 0.8 : 0.62;
    put(shell.positions, shell.levels, b.d === 1 ? 3 : 5, b, shrink, 0.25);   // 굴 벽은 조금 밝게 해 갈래 모양이 보이게
    put(base.positions, base.levels, b.d === 1 ? 10 : 16, b, shrink);
  }
  return pos.length ? reveal(pos, col, ms, reduced, branches.length) : null;
}
