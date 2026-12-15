// 얼굴 패널 (Three.js). 신체 상태를 받아 얼굴에 그려요.
//   - 실제 모델: modelUrl(.glb)을 먼저 찾고, 없으면 임시 모델로 대신해요.
//   - 블렌드셰이프 이름은 자동 매핑 + 직접 고치기 가능.
//   - 땀(물방울)과 피부 광택은 블렌드셰이프와 따로 조절해요.
//   - 블렌드셰이프가 없는 스캔은 얼굴 기준점(<모델>.landmarks.json, 없으면 추정)으로 표정을 만들어 넣어요.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createTempHead } from './tempHead.js';
import { autoMap, collectMorphMeshes, applyWeights, CANONICAL } from './blendshapeMap.js';
import { createFaceController } from './faceController.js';
import { rigScanSteps, estimateLandmarks } from './scanRig.js';
import { drain, spread } from './spread.js';
import { buildPointGeometry, createPointMaterial } from './pointCloud.js';
import { renderGate } from '../coverage.js';
import { qualityScale, onQuality } from '../quality.js';
import { whenQuiet } from '../startGate.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function dropTexture() {
  // 피부 위 물방울: 가운데는 거의 투명(피부가 비침), 가장자리는 살짝 어둡고, 위쪽에 밝은 반사점 [GAME]
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const body = g.createRadialGradient(32, 34, 4, 32, 34, 28);
  body.addColorStop(0, 'rgba(255,240,232,0.45)'); body.addColorStop(0.6, 'rgba(230,200,190,0.5)'); body.addColorStop(0.85, 'rgba(90,45,38,0.7)'); body.addColorStop(1, 'rgba(90,45,38,0)');
  g.fillStyle = body; g.beginPath(); g.arc(32, 34, 28, 0, Math.PI * 2); g.fill();
  const hl = g.createRadialGradient(24, 22, 0, 24, 22, 10);
  hl.addColorStop(0, 'rgba(255,255,255,0.8)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.beginPath(); g.arc(24, 22, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(40, 46, 3, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** 메시의 정점 위치·법선을 장면 좌표로 */
function worldPN(mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry, pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), n = pos.count;
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).toArray(p, 3 * i);
    if (nrm) v.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize().toArray(q, 3 * i); else q[3 * i + 2] = 1;
  }
  return { p, n: q };
}

/** 실제 모델에 땀·홍조·입술 영역 표시가 없을 때, 얼굴 위치와 입 블렌드셰이프로 대략 만들어요 */
function deriveMasks(mesh, map) {
  const g = mesh.geometry; if (g.getAttribute('fxMask')) return;
  const alt = g.getAttribute('_fxmask'); if (alt) { g.setAttribute('fxMask', alt); return; }
  const pos = g.getAttribute('position'), n = pos.count, dict = mesh.morphTargetDictionary;
  if (!dict || !g.morphAttributes.position) { g.setAttribute('fxMask', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return; } // 목·몸 등은 효과 없음
  // 모델마다 내부 좌표축이 달라서(눕혀 둔 모델 등) 장면 기준(위 +Y, 정면 +Z)으로 바꿔서 재요
  const W = worldPN(mesh), P = W.p, N = W.n;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[3 * i]); x1 = Math.max(x1, P[3 * i]); y0 = Math.min(y0, P[3 * i + 1]); y1 = Math.max(y1, P[3 * i + 1]); }
  const cx = (x0 + x1) / 2, w = x1 - x0 || 1, h = y1 - y0 || 1;
  const lipT = ['mouthFunnel', 'jawOpen'].map(k => map[k] ? dict[map[k]] : undefined).find(i => i !== undefined);
  const lipD = lipT !== undefined ? g.morphAttributes.position[lipT] : null; let lipMax = 1e-9;
  if (lipD) for (let i = 0; i < n; i++) lipMax = Math.max(lipMax, Math.hypot(lipD.getX(i), lipD.getY(i), lipD.getZ(i)));
  const fx = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = (P[3 * i] - cx) / w, v = (P[3 * i + 1] - y0) / h, front = clamp((N[3 * i + 2] - 0.2) / 0.6);
    const forehead = clamp(1 - Math.abs(v - 0.78) / 0.12) * clamp(1 - Math.abs(u) / 0.35) * front;
    const cheeks = clamp(1 - Math.abs(v - 0.5) / 0.12) * clamp(1 - Math.abs(Math.abs(u) - 0.22) / 0.12) * front;
    const lip = lipD ? clamp(Math.hypot(lipD.getX(i), lipD.getY(i), lipD.getZ(i)) / lipMax * 1.6 - 0.4) * clamp(1 - Math.abs(u) / 0.2) : 0;
    fx[i * 3] = Math.max(cheeks, forehead * 0.4); fx[i * 3 + 1] = lip; fx[i * 3 + 2] = forehead;
  }
  g.setAttribute('fxMask', new THREE.BufferAttribute(fx, 3));
}

/** 피부 재질에 홍조·창백함·청색증·광택을 얹어요 (원래 재질은 그대로 쓰고 셰이더만 덧붙임) */
function patchSkin(mat, U) {
  if (mat.userData.facePatched) return; mat.userData.facePatched = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fxMask;\nattribute float mouthInner;\nattribute float fxEye;\nvarying vec3 vFx;\nvarying float vMouth;\nvarying float vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fxMask;\nvMouth = mouthInner;\nvEye = fxEye;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlush, uPallor, uCyan, uGloss, uTired;\nuniform vec3 uSkin;\nvarying vec3 vFx;\nvarying float vMouth;\nvarying float vEye;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // 사람마다 피부색 (2026-12-05 사용자: 대원끼리 달라 보이게, 인종 차이도 보이게)
        // 피부처럼 붉은 기가 있는 곳만 바꿔요: 흰자·치아처럼 무채색인 곳은 그대로
        float skinMask = smoothstep(0.02, 0.08, diffuseColor.r - diffuseColor.b);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uSkin, skinMask);
        // 열로 붉어짐(피부 혈관이 넓어짐): 얼굴 전체가 조금, 볼·귀·코는 더 붉게
        float fl = uFlush * (0.4 + 0.6 * vFx.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.38, 0.62, 0.55), fl * 0.8);
        // 피로: 눈 밑이 짙고 푸르스름하게 (수면 부족 얼굴 연구에서 보고된 특징)
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.60, 0.54, 0.73), uTired * vEye * 0.92);
        // 땀에 젖은 피부는 살짝 짙어 보여요
        diffuseColor.rgb *= 1.0 - 0.1 * uGloss * vFx.b;
        float gray = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gray) * vec3(0.96, 0.98, 1.03) + 0.03, uPallor * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.58, 0.95), uCyan * vFx.g * 0.75);   // 청색증: 입술이 어둡고 푸르스름하게 (하얗게 뜨지 않게)
        // 입술 안쪽 점막: 얕은 곳은 촉촉한 분홍, 깊을수록 어두운 붉은색 (선형 색 공간 값)
        vec3 muc = mix(vec3(0.24, 0.055, 0.06), vec3(0.04, 0.007, 0.01), smoothstep(0.35, 1.0, vMouth));
        diffuseColor.rgb = mix(diffuseColor.rgb, muc, smoothstep(0.0, 0.35, vMouth));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, clamp(uGloss * (0.3 + 0.7 * vFx.b), 0.0, 1.0));\nroughnessFactor = mix(roughnessFactor, 0.38, smoothstep(0.0, 0.35, vMouth));');
  };
  mat.needsUpdate = true;
}

/**
 * @param {{container:HTMLElement, getBody:()=>object|null, modelUrl?:string, style?:'surface'|'hologram',
 *          onModel?:(info:object)=>void, reducedMotion?:boolean}} o
 */
export function createFacePanel({ container, getBody, modelUrl = 'models/face/face.glb', modelOptions = {}, style = 'surface', onModel, reducedMotion, getBias,
  points: pointOpts = {}, holoPose = { yaw: 0, pitch: 0 } } = {}) {
  pointOpts = { density: 1, size: 1.6, color: 0xe8eeff, ...pointOpts };
  if (reducedMotion === undefined) { try { reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { reducedMotion = false; } }
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  const ratio = () => Math.min(2, window.devicePixelRatio || 1) * qualityScale();
  renderer.setPixelRatio(ratio()); onQuality(() => renderer.setPixelRatio(ratio()));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xc4d2ff, 0x1c140e, 0.9));
  const key = new THREE.DirectionalLight(0xfff1e2, 2.4); key.position.set(-1.2, 1.4, 2.2); scene.add(key);
  const fill = new THREE.DirectionalLight(0x9db4ff, 0.6); fill.position.set(1.6, 0.2, 1.2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x8fc1ff, 2.2); rim.position.set(1.5, 1.2, -2.0); scene.add(rim);

  const U = { uFlush: { value: 0 }, uPallor: { value: 0 }, uCyan: { value: 0 }, uGloss: { value: 0 }, uTired: { value: 0 }, uSkin: { value: new THREE.Vector3(1, 1, 1) } };
  const pivot = new THREE.Group(); scene.add(pivot);
  const ctrl = createFaceController({ reducedMotion });
  let model = null, meshes = [], map = {}, info = null, drops = null, holo = [], baseY = 0, last = null, raf = 0, lastFace = null;
  let headMesh = null, faceSize = 1, refDist = 1, eyes = [];
  const EYE_YAW = 22 * Math.PI / 180, EYE_PITCH = 15 * Math.PI / 180;
  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();

  function frame(root) {
    const lm = root.userData.landmarks;
    if (lm) return frameFace(root, lm);
    const headMesh = meshes.reduce((a, m) => (!a || Object.keys(m.morphTargetDictionary).length > Object.keys(a.morphTargetDictionary).length ? m : a), null) || root;
    root.updateMatrixWorld(true);
    // 기본 얼굴 모양만으로 크기를 재요 (표정 변형까지 넣으면 상자가 부풀어요)
    const bb = headMesh.isMesh ? new THREE.Box3().setFromBufferAttribute(headMesh.geometry.getAttribute('position')).applyMatrix4(headMesh.matrixWorld) : new THREE.Box3().setFromObject(headMesh);
    const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    // 목 근처를 축으로 돌도록 피벗을 옮겨요
    const neck = new THREE.Vector3(c.x, bb.min.y + size.y * 0.12, c.z - size.z * 0.15);
    root.position.sub(neck); pivot.position.copy(neck); baseY = neck.y;
    // 머리 전체가 여유 있게 들어오게
    const fh = size.y * 1.1, dist = fh / 2 / Math.tan((camera.fov * Math.PI / 180) / 2), fy = c.y - size.y * 0.02;
    camera.position.set(c.x, fy + size.y * 0.03, c.z + dist + size.z * 0.5);
    camera.lookAt(c.x, fy, c.z); camera.near = dist * 0.05; camera.far = dist * 10; camera.updateProjectionMatrix();
    return { headMesh, height: size.y, dist };
  }
  /** 기준점이 있는 스캔: 목·어깨는 빼고 얼굴 위주로 맞춰요 */
  function frameFace(root, lm) {
    const head = meshes[0];
    const E = lm.eyeL[0] - lm.eyeR[0], cx = (lm.eyeL[0] + lm.eyeR[0]) / 2, ey = lm.eyeL[1];
    const neck = new THREE.Vector3(cx, lm.chinY - 0.35 * E, lm.nose[2] - 1.7 * E);
    root.position.sub(neck); pivot.position.copy(neck); baseY = neck.y;
    const fh = 4.3 * E, fy = ey - 0.3 * E, dist = fh / 2 / Math.tan((camera.fov * Math.PI / 180) / 2);
    camera.position.set(cx, fy + 0.15 * E, lm.nose[2] + dist);
    camera.lookAt(cx, fy, lm.nose[2] - 0.6 * E); camera.near = dist * 0.05; camera.far = dist * 10; camera.updateProjectionMatrix();
    return { headMesh: head, height: 3.2 * E, dist };
  }

  function setupDrops(headMesh, height) {
    const fx = headMesh.geometry.getAttribute('fxMask'), pos = headMesh.geometry.getAttribute('position'), nrm = headMesh.geometry.getAttribute('normal');
    const wn = worldPN(headMesh).n;
    const cand = []; for (let i = 0; i < pos.count; i++) if (fx.getZ(i) > 0.45 && wn[3 * i + 2] > 0.25) cand.push(i);   // 이마 가운데·관자놀이처럼 땀이 잘 맺히는 앞쪽 피부만
    // 메시 안쪽 좌표에서의 '아래' 방향과 크기 (눕혀 둔 모델도 땀이 아래로 흐르게)
    const inv = new THREE.Matrix4().copy(headMesh.matrixWorld).invert(), unit = 1 / headMesh.matrixWorld.getMaxScaleOnAxis();
    const down = new THREE.Vector3(0, -1, 0).transformDirection(inv);
    const N = 140, geo = new THREE.BufferGeometry(), arr = new Float32Array(N * 3), al = new Float32Array(N), ps = new Float32Array(N);
    for (let k = 0; k < N; k++) ps[k] = 0.45 + Math.random() * Math.random() * 1.1;   // 작은 방울이 많고 큰 방울은 드물게
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); geo.setAttribute('alpha', new THREE.BufferAttribute(al, 1)); geo.setAttribute('psize', new THREE.BufferAttribute(ps, 1));
    const mat = new THREE.PointsMaterial({ size: height * unit * 0.05, map: dropTexture(), transparent: true, depthWrite: false, sizeAttenuation: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float alpha;\nattribute float psize;\nvarying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = alpha;').replace('gl_PointSize = size;', 'gl_PointSize = size * psize;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.a *= vA;\n#include <premultiplied_alpha_fragment>');
    };
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.name = 'SweatDrops'; headMesh.add(pts);
    const d = Array.from({ length: N }, (_, k) => ({ v: cand.length ? cand[(k * 7919) % cand.length] : 0, life: Math.random(), speed: 0.4 + Math.random() * 0.8 }));
    // 2026-12-15 사용자: 추가된 대원 얼굴에서 땀이 이마에 붙지 않고 이상하게 떠 보임 → 땀방울도 얼굴 모양·표정 블렌드셰이프를 따라 움직이게
    const morphs = headMesh.geometry.morphAttributes.position ?? [], relative = headMesh.geometry.morphTargetsRelative;
    return { pts, d, pos, nrm, cand, height, arr, al, down, unit, morphs, relative, mesh: headMesh };
  }
  // 정점 v 의 지금 위치 (기본 모양 + 켜져 있는 블렌드셰이프만큼 옮긴 자리)
  const MORPH_MIN = 1e-3;
  function morphedAt(v, out) {
    const { pos, morphs, relative, mesh } = drops, inf = mesh.morphTargetInfluences;
    let x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    if (inf && morphs.length) {
      for (let i = 0; i < morphs.length; i++) {
        const w = inf[i]; if (!w || Math.abs(w) < MORPH_MIN) continue;
        const m = morphs[i];
        if (relative) { x += w * m.getX(v); y += w * m.getY(v); z += w * m.getZ(v); }
        else { x += w * (m.getX(v) - pos.getX(v)); y += w * (m.getY(v) - pos.getY(v)); z += w * (m.getZ(v) - pos.getZ(v)); }
      }
    }
    out[0] = x; out[1] = y; out[2] = z; return out;
  }
  const at = [0, 0, 0];
  function updateDrops(dt, amount) {
    if (!drops || !drops.cand.length) return;
    // 2026-12-15: 땀이 반짝이 점처럼 너무 많이 보여서, 같은 땀 정도에서 방울 수를 줄이고 이마 위주로 천천히 맺혔다 흘러내리게
    const { d, nrm, arr, al, height, cand, down, unit } = drops, active = Math.round(amount * d.length * 0.55);
    d.forEach((p, k) => {
      if (k >= active) { al[k] = 0; return; }
      p.life += dt * 0.08 * p.speed;
      if (p.life >= 1) { p.life = 0; p.v = cand[Math.floor(Math.random() * cand.length)]; p.speed = 0.4 + Math.random() * 0.8; }
      const slide = height * unit * 0.05 * Math.max(0, p.life - 0.45) ** 1.6;   // 처음엔 맺혔다가 천천히 흘러내림
      const o = height * unit * 0.004;   // 피부에 거의 붙어 있게 (떠 보이지 않게)
      morphedAt(p.v, at);
      arr[k * 3] = at[0] + nrm.getX(p.v) * o + down.x * slide; arr[k * 3 + 1] = at[1] + nrm.getY(p.v) * o + down.y * slide; arr[k * 3 + 2] = at[2] + nrm.getZ(p.v) * o + down.z * slide;
      al[k] = Math.min(1, p.life * 4) * (1 - Math.max(0, p.life - 0.8) / 0.2) * clamp(amount * 1.2) * 0.85;
    });
    drops.pts.geometry.attributes.position.needsUpdate = true; drops.pts.geometry.attributes.alpha.needsUpdate = true;
  }

  /** 블렌드셰이프가 없는 스캔: 가장 큰 메시를 장면 좌표로 굽고 표정을 만들어 넣어요 */
  function* prepareScan(root, landmarks) {
    let big = null;
    root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh && (!big || o.geometry.getAttribute('position').count > big.geometry.getAttribute('position').count)) big = o; });
    if (!big) return { root, rigged: false };
    big.geometry = big.geometry.clone(); big.geometry.applyMatrix4(big.matrixWorld);
    if (!big.geometry.getAttribute('normal')) big.geometry.computeVertexNormals();
    big.removeFromParent(); big.position.set(0, 0, 0); big.rotation.set(0, 0, 0); big.scale.set(1, 1, 1);
    const g = new THREE.Group(); g.add(big);
    const lm = landmarks || estimateLandmarks(big.geometry);
    yield* rigScanSteps(big, lm);
    g.userData.landmarks = lm;
    return { root: g, rigged: true, estimated: !!lm.estimated };
  }

  /**
   * 모델 하나를 얼굴로 쓸 수 있게 준비해요 (모델마다 한 번만). 표정 이름 매핑·피부 효과·눈알·(스캔이면) 표정 합성.
   * 결과는 root.userData.facePrep 에 남겨 두고, 대원을 바꿔 다시 쓸 때는 이 단계를 건너뛰어요 (2026-12-05 대원마다 다른 얼굴)
   */
  function prepare(root, extra = {}, done = null) {
    let scan = { rigged: false };
    if (!collectMorphMeshes(root).meshes.length) { scan = done ?? drain(prepareScan(root, extra.landmarks)); root = scan.root; }
    else if (extra.landmarks) root.userData.landmarks = extra.landmarks;   // 블렌드셰이프 모델도 기준점이 있으면 얼굴 위주로 맞춰요 (모델끼리 크기·구도가 같게)
    root.position.set(0, 0, 0);
    const { meshes: ms } = collectMorphMeshes(root);
    const names = [...new Set(ms.flatMap(m => Object.keys(m.morphTargetDictionary)))];
    const r = autoMap(names);
    if (extra.exprGain && !scan.rigged) gainMorphs(ms, r.map, extra.exprGain);
    const skin = new Set(ms);
    root.traverse(o => { if (o.isMesh && (o.name === 'Neck' || skin.has(o))) skin.add(o); });
    for (const m of skin) { deriveMasks(m, r.map); for (const mt of [].concat(m.material)) if (mt.isMeshStandardMaterial) patchSkin(mt, U); }
    // 눈알(이름이 eyeLeft·Eye_L 같은 노드)을 시선대로 돌려요. 쉬는 자세 기준으로 계산해 둬요
    root.updateMatrixWorld(true); const ey = [];
    root.traverse(o => {
      if (!/^eye[_\s-]?(left|right|l|r)$/i.test(o.name) || !o.parent) return;
      const pq = o.parent.getWorldQuaternion(new THREE.Quaternion());
      ey.push({ o, q0: o.quaternion.clone(), pq, pqi: pq.clone().invert() });
    });
    const S = { root, meshes: ms, names, r, eyes: ey, scan, drops: null, holo: null, density: null };
    root.userData.facePrep = S;
    return S;
  }

  /**
   * 블렌드셰이프가 원래 들어 있는 모델의 표정 변형량을 키워요 (2026-12-05 사용자: 다른 에셋들도 표정을 좀 더 과장되게).
   * 가중치는 1에서 잘리니 가중치 대신 변형(morph 델타) 자체를 배율만큼 늘려요. 점 구름은 이 뒤에 만들어서 같이 커져요.
   * gain: 숫자 하나, 또는 { '*': 기본 배율, 기준 이름: 그 표정만의 배율 } (예: 눈 감기는 1 = 그대로)
   */
  function gainMorphs(ms, map, gain) {
    const G = typeof gain === 'number' ? { '*': gain } : gain;
    const canon = new Map(Object.entries(map).filter(([, v]) => v).map(([c, v]) => [v, c]));
    for (const m of ms) {
      const geo = m.geometry; if (geo.userData.exprGain) continue; geo.userData.exprGain = G;
      for (const [name, i] of Object.entries(m.morphTargetDictionary)) {
        const c = canon.get(name), k = c !== undefined && G[c] !== undefined ? G[c] : /^(jaw|mouth)/.test(c) ? 1 : G['*'] ?? 1;
        if (k === 1) continue;
        for (const key of ['position', 'normal']) {
          const a = geo.morphAttributes[key]?.[i]; if (!a) continue;
          const arr = a.array; for (let j = 0; j < arr.length; j++) arr[j] *= k;
          a.needsUpdate = true;
        }
      }
      geo.boundingBox = null; geo.boundingSphere = null;
    }
  }

  function useModel(root, source, name, extra = {}) {
    const S = root.userData.facePrep ?? prepare(root, extra);
    root = S.root;
    if (model && model !== root) { pivot.remove(model); }
    model = root; pivot.add(root); root.position.set(0, 0, 0); pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0);
    meshes = S.meshes; map = { ...S.r.map }; eyes = S.eyes;
    for (const e of eyes) e.o.quaternion.copy(e.q0);
    const fr = frame(root); headMesh = fr.headMesh; faceSize = fr.height; refDist = fr.dist;
    // 땀방울·점 구름은 모델마다 만들어 두고 다시 쓴다 (머리 메시의 자식이라 모델과 같이 붙었다 떨어진다)
    if (!S.drops && headMesh.isMesh) S.drops = setupDrops(headMesh, fr.height);
    drops = S.drops;
    holo = S.holo ?? [];
    setStyle(style);   // 점 구름은 홀로그램 보기일 때만 만든다 (setStyle → ensureHolo)
    info = { source, name, names: S.names, map: { ...map }, unmapped: S.r.unmapped, unused: S.r.unused, meshes: meshes.map(m => m.name || '(이름 없음)'),
      synthesized: S.scan.rigged, landmarksEstimated: !!S.scan.estimated, credit: extra.credit || null };
    onModel && onModel(info);
  }

  /** 점 구름 다시 만들기 (모델·밀도가 바뀔 때) */
  function buildHolo() {
    holo.forEach(h => { h.parent && h.parent.remove(h); h.geometry.dispose(); h.material.dispose(); }); holo = [];
    if (!headMesh || !headMesh.isMesh) return;
    // 점 간격은 머리 기준으로 정하고, 눈알·치아 같은 다른 메시도 같은 간격으로 찍어요 (눈알 점은 시선 따라 같이 돌아요)
    const parts = [headMesh];
    model.traverse(o => { if (o.isMesh && o !== headMesh && !/^(MouthCavity|MouthInner|Neck)$/.test(o.name)) parts.push(o); });
    model.updateMatrixWorld(true);
    let spacing = null;
    for (const mesh of parts) {
      const mat0 = [].concat(mesh.material)[0];
      const g = buildPointGeometry(mesh.geometry, { density: pointOpts.density, map: mat0 && mat0.map, spacing, scale: mesh.matrixWorld.getMaxScaleOnAxis() });
      spacing = spacing || g.userData.spacing;
      const p = new THREE.Points(g, createPointMaterial({ color: pointOpts.color, size: pointOpts.size, faceSize }));
      // 아래쪽(목·어깨) 흩어짐 범위와 주사선 기준: 머리 메시 상자 (그 메시 좌표)
      const bb = new THREE.Box3().setFromBufferAttribute(headMesh.geometry.getAttribute('position')), H = bb.max.y - bb.min.y;
      const pu = p.material.uniforms; pu.uY1.value = bb.min.y; pu.uY0.value = bb.min.y + H * 0.32; pu.uTop.value = bb.max.y; pu.uFaceH.value = H;
      p.frustumCulled = false; p.renderOrder = 2; p.visible = style === 'hologram';
      mesh.add(p); p.updateMorphTargets(); holo.push(p);
    }
  }

  /** 지금 모델의 점 구름이 없거나 밀도가 바뀌었으면 만든다 (모델마다 기억) */
  function ensureHolo() {
    const S = model?.userData.facePrep; if (!S) return;
    if (S.holo && S.density === pointOpts.density) { holo = S.holo; return; }
    holo = S.holo ?? []; buildHolo(); S.holo = holo; S.density = pointOpts.density;
  }
  function setStyle(s) {
    style = s;
    const h = s === 'hologram';
    if (h) ensureHolo();
    container.dataset.style = s;
    holo.forEach(p => { p.visible = h; });
    if (drops) drops.pts.visible = !h;
    model && model.traverse(o => {
      if (!o.isMesh) return;
      // 홀로그램: 표면은 색 없이 깊이만 그려서, 뒤쪽 점을 가리는 데만 써요
      for (const mt of [].concat(o.material)) { mt.colorWrite = !h; mt.transparent = false; mt.opacity = 1; mt.depthWrite = true; mt.needsUpdate = true; }
    });
  }

  // 압축 모델(KTX2 텍스처, meshopt 메시)도 읽을 수 있게
  let ktx2 = null;
  const gltfLoader = () => {
    if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/basis/').detectSupport(renderer);
    return new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  };
  const sidecar = async (url, ext) => { try { const r = await fetch(url.replace(/\.glb(\.b64\.txt)?$/i, ext)); return r.ok ? await r.json() : null; } catch { return null; } };
  const creditOf = (gltf) => { const x = gltf.asset && gltf.asset.extras; return x && (x.author || x.license) ? { title: x.title, author: x.author, license: x.license, source: x.source } : null; };
  // .glb 또는 base64로 감싼 .glb.b64.txt (.glb를 바로 올릴 수 없는 곳에서 써요)
  // 한 번 불러온 모델은 주소별로 기억해 둔다: 대원을 바꿀 때 다시 받거나 다시 준비하지 않아 깜빡이지 않는다
  const cache = new Map();
  function fetchModel(url, { landmarks, credit: givenCredit, exprGain } = {}) {
    if (cache.has(url)) return cache.get(url);
    const job = (async () => {
      let gltf;
      if (/\.b64\.txt$/i.test(url)) {
        const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
        const bin = atob((await r.text()).trim()), buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        gltf = await gltfLoader().parseAsync(buf.buffer, '');
      } else gltf = await gltfLoader().loadAsync(url);
      // 같은 이름의 곁 파일: face.glb → face.landmarks.json (얼굴 기준점), face.credit.json (출처 표기)
      if (!landmarks) landmarks = await sidecar(url, '.landmarks.json');
      const credit = givenCredit || creditOf(gltf) || await sidecar(url, '.credit.json');
      // 표정을 만들어 넣는 계산은 얼굴 하나에 0.2~2초가 걸린다 → 몇 ms 씩 나눠 해서 영상 · 화면이 멈추지 않게 (2026-12-16 최적화). 결과는 한 번에 한 것과 같다
      const scan = collectMorphMeshes(gltf.scene).meshes.length ? null : await spread(prepareScan(gltf.scene, landmarks));
      const S = prepare(gltf.scene, { landmarks, credit, exprGain }, scan);
      // 텍스처를 미리 GPU 에 올려 둔다 (처음 보여 줄 때 멈칫하지 않게)
      S.root.traverse(o => { if (o.isMesh) for (const mt of [].concat(o.material)) if (mt.map) renderer.initTexture(mt.map); });
      return { root: S.root, name: url.split('/').pop().replace(/\.b64\.txt$/i, ''), landmarks, credit };
    })();
    cache.set(url, job);
    job.catch(() => cache.delete(url));
    return job;
  }
  let wanted = 0;
  async function loadUrl(url, opts = {}) {
    const ticket = ++wanted;
    const m = await fetchModel(url, opts);
    if (ticket !== wanted) return false;   // 그새 다른 얼굴을 골랐으면 늦게 도착한 얼굴은 버린다
    useModel(m.root, 'file', m.name, { landmarks: m.landmarks, credit: m.credit });
    return true;
  }
  /** 다음에 쓸 얼굴들을 뒤에서 차례로 미리 불러 둔다 */
  async function preload(list) {
    for (const [url, opts] of list) { try { await fetchModel(url, opts); } catch { /* 실패한 얼굴은 고를 때 다시 시도 */ } }
  }
  async function loadArrayBuffer(buf, name = 'model.glb', { landmarks } = {}) {
    const gltf = await gltfLoader().parseAsync(buf, '');
    useModel(gltf.scene, 'file', name, { landmarks, credit: creditOf(gltf) });
  }
  function useTemp() { useModel(createTempHead(), 'temp', '임시 모델 (자동 생성)'); }

  let shown = true; // 칸이 숨겨지면(크기 0) 그리지 않는다 (표정 계산은 그대로 돈다)
  const drawNow = renderGate(); // 프롤로그에 가려진 동안은 1초에 한 번만 그린다 (coverage.js)
  function resize() {
    shown = container.clientWidth > 0 && container.clientHeight > 0;
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  function loop(ms) {
    raf = requestAnimationFrame(loop);
    const now = ms / 1000, dt = last === null ? 0.016 : Math.min(0.1, now - last); last = now;
    if (!model) return;
    const body = getBody ? getBody() : null;
    const f = ctrl.update(dt, body); lastFace = f;
    // 사람마다 다른 기본 표정 (게임 연결부가 주면): 표정 값에 조금 더한다 (2026-11-18 사용자 요청)
    const bias = getBias ? getBias() : null;
    if (bias) for (const k in bias.weights ?? {}) f.weights[k] = clamp((f.weights[k] ?? 0) + bias.weights[k]);
    // 쓰러짐 같은 상태(게임 연결부가 주면): 고개가 숙여지고(pitch) 창백해지고(pallor) 기운이 없어 보인다(tired)
    if (bias?.pitch) f.head = { ...f.head, pitch: f.head.pitch + bias.pitch };
    // 걷기·뛰기·쓰러짐 같은 몸 움직임에 따른 고개 흔들림(게임 연결부가 주면): 좌우 돌림(yaw)·기울임(roll)·오르내림(lift)
    if (bias?.yaw || bias?.roll || bias?.lift) f.head = { ...f.head, yaw: f.head.yaw + (bias.yaw ?? 0), roll: f.head.roll + (bias.roll ?? 0), lift: f.head.lift + (bias.lift ?? 0) };
    if (bias?.fx) for (const k in bias.fx) f.fx[k] = clamp(Math.max(f.fx[k] ?? 0, bias.fx[k]));
    if (!map.nostrilDilate && f.weights.nostrilDilate) {   // 콧구멍 벌림(AU38)이 없는 모델은 코 찡그림을 조금 빌려 써요
      const k = 0.35 * f.weights.nostrilDilate;
      f.weights.noseSneerLeft = clamp(f.weights.noseSneerLeft + k); f.weights.noseSneerRight = clamp(f.weights.noseSneerRight + k);
    }
    applyWeights(meshes, map, f.weights);
    for (const e of eyes) {
      qTmp.setFromEuler(eTmp.set(-f.gaze.y * EYE_PITCH, f.gaze.x * EYE_YAW, 0, 'YXZ'));
      e.o.quaternion.copy(e.pqi).multiply(qTmp).multiply(e.pq).multiply(e.q0);
    }
    const sk = Array.isArray(bias?.skin) ? bias.skin : [bias?.skin ?? 1, bias?.skin ?? 1, bias?.skin ?? 1];   // 피부색 배율 (선형 RGB)
    const h = style === 'hologram';
    holo.forEach(p => {
      const src = p.parent; if (src && src.morphTargetInfluences) p.morphTargetInfluences = src.morphTargetInfluences;
      const u = p.material.uniforms;
      u.uRefDist.value = refDist; u.uPx.value = pointOpts.size * renderer.getPixelRatio();
      u.uFlush.value = f.fx.flush; u.uPallor.value = f.fx.pallor; u.uCyan.value = f.fx.cyanosis; u.uTime.value = now; if (u.uSkin) u.uSkin.value = 0.3 * sk[0] + 0.59 * sk[1] + 0.11 * sk[2];
    });
    const py = h ? holoPose.yaw : 0, pp = h ? holoPose.pitch : 0;
    pivot.rotation.set(f.head.pitch + pp, f.head.yaw + py, f.head.roll, 'YXZ'); pivot.position.y = baseY + f.head.lift * (drops ? drops.height : 1);
    U.uFlush.value = f.fx.flush; U.uPallor.value = f.fx.pallor; U.uCyan.value = f.fx.cyanosis; U.uGloss.value = f.fx.gloss; U.uTired.value = f.fx.tired || 0; U.uSkin.value.set(sk[0], sk[1], sk[2]);
    updateDrops(dt, f.fx.sweat);
    if (shown && drawNow(ms)) renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(loop);

  // 시작: 실제 모델이 있으면 그걸, 없으면 임시 모델
  (modelUrl ? whenQuiet().then(() => loadUrl(modelUrl, modelOptions)).catch(() => useTemp()) : Promise.resolve(useTemp()));

  return {
    get info() { return info; },
    get face() { return lastFace; },
    get mapping() { return { ...map }; },
    setMapping(next) { map = { ...map, ...next }; if (info) info.map = { ...map }; },
    setStyle, loadUrl, loadArrayBuffer, useTemp, preload,
    /** 점 구름 설정: density 0|1, size(px), color */
    setPoints(next) {
      const rebuild = next.density !== undefined && next.density !== pointOpts.density;
      pointOpts = { ...pointOpts, ...next };
      if (rebuild && style === 'hologram') ensureHolo();
      else holo.forEach(p => { p.material.uniforms.uColor.value.set(pointOpts.color); });
    },
    get points() { return { ...pointOpts, count: holo.reduce((s, p) => s + p.geometry.getAttribute('position').count, 0) }; },
    /**
     * 확인용 정지 화면: 정한 표정·고개·피부 효과로 한 번만 그리고 캔버스를 돌려준다 (돌려받은 즉시 drawImage 로 옮겨야 한다).
     * 움직임 루프와 상관없이 같은 모델 준비·구도(frame)를 거친 그림이라, 미리보기 창에서 화면이 멈춰 있어도 비교할 수 있다 (face-lab.html)
     */
    snapshot({ weights = {}, head = {}, fx = {} } = {}) {
      if (!model) return null;
      const w = Object.fromEntries(CANONICAL.map(k => [k, weights[k] ?? 0]));
      if (!map.nostrilDilate && w.nostrilDilate) { w.noseSneerLeft = clamp(w.noseSneerLeft + 0.35 * w.nostrilDilate); w.noseSneerRight = clamp(w.noseSneerRight + 0.35 * w.nostrilDilate); }
      applyWeights(meshes, map, w);
      holo.forEach(p => { const src = p.parent; if (src && src.morphTargetInfluences) p.morphTargetInfluences = src.morphTargetInfluences; });
      pivot.rotation.set(head.pitch ?? 0, head.yaw ?? 0, head.roll ?? 0, 'YXZ'); pivot.position.y = baseY + (head.lift ?? 0) * (drops ? drops.height : 1);
      U.uFlush.value = fx.flush ?? 0; U.uPallor.value = fx.pallor ?? 0; U.uCyan.value = fx.cyanosis ?? 0; U.uGloss.value = fx.gloss ?? 0; U.uTired.value = fx.tired ?? 0;
      if (drops) drops.pts.visible = false;
      renderer.render(scene, camera);
      if (drops) drops.pts.visible = style !== 'hologram';
      return renderer.domElement;
    },
    get model() { return model; },
    get camera() { return camera; },
    canonical: CANONICAL,
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
