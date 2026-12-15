// 엔딩 마지막 장면 도우미 (2026-12-01 사용자: 결과창에 사람들이 확대돼 나오면 재밌겠다).
// main.js 는 건드리지 않는다: people.js 가 건넨 장면 손잡이(window.people.stage)만 쓴다.
//  - cameraTo: 3D 화면의 카메라를 천천히 옮긴다. 회전 중심(OrbitControls target)은 main.js 안에 있어 바꿀 수 없으므로,
//    카메라를 조금 비켜 세웠을 때 바라보는 방향이 어떻게 바뀌는지로 회전 중심을 재고, 그 중심을 바라보는 자리로만 옮긴다.
// (정착지가 넓어지는 장면 · 마을 구역 · 동굴 그물은 2026-12-02 사용자 요청으로 모두 뺐다)
import * as THREE from 'three';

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

// ── 장면마다 천천히 다가가며 도는 카메라 (2026-12-15 사용자: 엔딩이 글만 바뀌어 지루하다) ──
// 자막 한 줄이 떠 있는 동안 지금 보는 곳(회전 중심)을 둘레로 조금 돌고(turn, 라디안) 조금 다가간다(push, 0~1).
// 장면 컷 카메라(main.js focus, 1.4초)가 끝난 뒤(delay)에 시작한다. 다음 줄이 오면 stopDrift 로 멈춘다
let driftId = 0;
export function stopDrift() { driftId++; }
export async function drift({ ms = 6000, turn = 0.14, push = 0.14, delay = 1500, reduced = false } = {}) {
  const id = ++driftId;
  if (reduced) return;
  await new Promise(resolve => setTimeout(resolve, delay));
  const camera = stage()?.camera, center = window.terrainEnding?.orbitTarget?.();
  if (id !== driftId || !camera || !center) return;
  const { up } = localAxes(), start = camera.position.clone().sub(center), t0 = performance.now(), off = new THREE.Vector3();
  for (;;) {
    if (id !== driftId) return;
    const k = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - k) * (1 - k);   // 처음엔 조금 빠르고 끝에서 멈추듯
    off.copy(start).applyAxisAngle(up, turn * e).multiplyScalar(1 - push * e);
    camera.position.copy(center).add(off);
    if (k >= 1) return;
    await frame();
  }
}
