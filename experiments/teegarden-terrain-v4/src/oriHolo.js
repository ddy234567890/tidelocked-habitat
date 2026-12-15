// ORI-07 홀로그램 (2026-12-05): Meshy 3D 모델의 모양만 가져와 텍스처 대신 홀로그램 셰이더로 그린다.
// 가장자리가 밝게 빛나고(프레넬), 가는 스캔선이 위로 흐르고, 점 구름이 겹치고, 가끔 가로로 살짝 지직거린다.
// 움직임: 모델 파일의 부품 번호(_PART: 0 몸 · 1 왼쪽 패널 · 2 오른쪽 패널 · 3 왼쪽 눈 · 4 오른쪽 눈)로
//   양옆 패널은 위쪽 가장자리를 경첩 삼아 딱지날개처럼 펼쳐지고, 눈은 깜빡이고 좌우를 둘러본다.
//   mountOriHolo() 가 돌려주는 flap() · setWings(0~1) · blink() 로 밖에서도 움직일 수 있다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { burst, trail } from './ori-sparkle.js'; // 파닥 · 빙글 · 짚기 때 별가루 (2026-12-13)

const DEFORM = /* glsl */`
attribute float _part;
uniform vec2 uWing;      // 왼쪽 · 오른쪽 패널이 펼쳐진 각도 (라디안)
uniform float uBlink;    // 1 = 뜬 눈, 0 = 감은 눈
uniform float uTime, uGlitch;
const vec3 EYE_L = vec3(-0.100, 0.182, -0.425), EYE_R = vec3(0.119, 0.182, -0.419);
vec3 rotAxis(vec3 v, vec3 k, float a){ return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void deform(inout vec3 p, inout vec3 n, bool eyes){
  float part = floor(_part + 0.5);
  if (part == 1.0 || part == 2.0) {
    float s = part == 1.0 ? -1.0 : 1.0, ph = radians(62.0);
    vec3 hinge = vec3(s * sin(ph) * 0.47, 0.015, -cos(ph) * 0.47);  // 패널 위쪽 가장자리 가운데
    vec3 axis = normalize(vec3(cos(ph), 0.0, s * sin(ph)));        // 위쪽 가장자리를 따라가는 경첩 방향
    float a = (part == 1.0 ? uWing.x : uWing.y);
    p = hinge + rotAxis(p - hinge, axis, a);
    n = rotAxis(n, axis, a);
  } else if (part == 3.0 || part == 4.0) {
    // 2026-12-10: 원래 눈 조각을 제자리 중심으로 25% 키워 가리개와 겹치게 — 부품 사이 이음면을 지운 탓에 남던 1~2픽셀 틈(눈 테두리)을 덮는다
    vec3 c = part == 3.0 ? EYE_L : EYE_R;
    p = c + (p - c) * 1.25;
  }
  float slice = floor((p.y + 0.5) * 18.0);
  p.x += uGlitch * 0.04 * sin(slice * 12.9 + uTime * 60.0) * step(0.6, fract(sin(slice * 78.2) * 43758.5));
}`;
const VERT = DEFORM + /* glsl */`
varying vec3 vN, vV; varying float vY; varying float vL, vG, vEye;
void main(){
  bool isEye = _part > 2.5;
  vL = isEye ? 0.02 : color.r; vG = isEye ? 0.0 : color.g * 0.15; vEye = isEye ? 1.0 : 0.0; // 모델의 원래 눈은 검은 화면으로 덮고, 눈은 따로 만든 눈 패널이 그린다
  vec3 p = position, n = normal; deform(p, n, true);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * n);
  vV = normalize(cameraPosition - w.xyz);
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const DEPTH_VERT = DEFORM + /* glsl */`
void main(){ vec3 p = position, n = normal; deform(p, n, false); // 눈은 감아도 깊이는 그대로 둬서 뒤쪽이 비치지 않게
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0); }`;
const FRAG = /* glsl */`
uniform float uTime, uAlpha, uGlitch;
uniform vec3 uDeep, uMid, uHot;
varying vec3 vN, vV; varying float vY; varying float vL, vG, vEye;
void main(){
  // 2026-12-10 사용자 요청: 원래 눈 자리도 그린다 (전엔 건너뛰어 스캔선이 지날 때 가리개에 구멍처럼 보였다). 색은 검은 화면(vL)과 같아 가리개에 묻힌다
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float fres = pow(f, 2.4);
  float lines = smoothstep(0.55, 1.0, fract(vY * 90.0 - uTime * 0.8)) * 0.35;      // 가는 스캔선
  float sweep = smoothstep(0.06, 0.0, abs(fract(uTime * 0.18) * 1.6 - 0.8 - vY)) * 0.8; // 아래에서 위로 지나가는 빛 띠
  float flick = 0.92 + 0.08 * sin(uTime * 37.0) * sin(uTime * 11.0);
  float lum = smoothstep(0.1, 0.85, vL);                   // 원래 색의 밝기: 흰 외장은 밝게, 검은 화면 · 이음새는 어둡게
  float eye = smoothstep(0.15, 0.6, vG);                    // 눈처럼 혼자 빛나는 곳
  vec3 col = mix(uDeep, uMid, lum) + uHot * (fres * 0.8 + sweep + lum * lum * 0.35 + eye * 2.2);
  float a = (0.015 + lum * lum * 0.5 + fres * (0.25 + 0.5 * lum) + eye * 0.9 + lines * (0.2 + fres) + sweep * 0.5) * flick * uAlpha * (1.0 - uGlitch * 0.3);
  gl_FragColor = vec4(col * (1.0 + lines), a);
}`;

export function mountOriHolo(host, url, { onReady, groundRings = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'ori-holo-canvas';
  host.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: false });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 0.8, 0.1, 20);
  cam.position.set(0, 0.05, 3.35); cam.lookAt(0, 0, 0);
  const rig = new THREE.Group(); scene.add(rig);
  const U = { uTime: { value: 0 }, uAlpha: { value: 0 }, uGlitch: { value: 0 },
    uWing: { value: new THREE.Vector2() }, uBlink: { value: 1 },
    uDeep: { value: new THREE.Color('#1450D8') }, uMid: { value: new THREE.Color('#3D8BFF') }, uHot: { value: new THREE.Color('#D1E6FF') } };
  const holoMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, vertexColors: true });
  const depthMat = new THREE.ShaderMaterial({ uniforms: U, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, vertexShader: DEPTH_VERT, fragmentShader: 'void main(){gl_FragColor=vec4(0.);}', colorWrite: false }); // 뒤쪽 면이 비치지 않게 먼저 깊이만
  const ptsMat = new THREE.PointsMaterial({ color: '#8FC1FF', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  // 12-06: 몸통 점들이 제각각 불규칙하게 반짝인다 — 두 사인파를 곱해 가끔만 겹쳐 밝아지게 (점마다 박자 aTw 가 다름)
  ptsMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'attribute float aTw;\nuniform float uTime;\nvarying float vTw;\n' + sh.vertexShader.replace('#include <logdepthbuf_vertex>', `
      float twA = sin(uTime * (0.25 + aTw * 0.7) + aTw * 91.0);
      float twB = sin(uTime * (0.8 + fract(aTw * 7.3) * 1.2) + aTw * 17.0);
      float sp = max(0.0, twA * twB);
      vTw = 0.35 + 2.6 * sp * sp * sp;
      gl_PointSize *= 0.8 + 0.3 * min(vTw, 2.0);
      #include <logdepthbuf_vertex>`);
    sh.fragmentShader = 'varying float vTw;\n' + sh.fragmentShader.replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.rgb *= vTw;\n#include <premultiplied_alpha_fragment>');
  };
  // 패널이 펼쳐지면 드러나는 안쪽 몸통 (흐린 공)
  const coreMat = new THREE.MeshBasicMaterial({ color: '#1450D8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  // 아래 받침 빛 고리
  const ringMat = new THREE.MeshBasicMaterial({ color: '#8FC1FF', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const rings = (groundRings ? [0.34, 0.46] : []).map((r, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.008, 96), ringMat.clone()); m.rotation.x = -Math.PI / 2; m.position.y = -0.62 - i * 0.03; scene.add(m); return m; });

  let model = null, raf = 0, t0 = performance.now(), alive = true;
  // ── 눈 패널: 화면(가리개) 위에 붙은 빛나는 세로 타원 두 개. 화면 곡면을 따라 미끄러지듯 움직인다 ──
  const EYE_FRAG = /* glsl */`
uniform float uOpen, uAlpha, uTime, uSide;
uniform vec4 uMood;
uniform vec3 uFx;     // 장난 반응 (2026-12-10): x 어지러움 — 빙글빙글 도는 골뱅이 눈(@ @) · y 경고 — 깜빡이는 주황 삼각형 안 느낌표 · z 수신 오류 (2026-12-13, 히든 결말 복선) — 눈이 가로 띠로 찢겨 밀리고 짝짝이로 일그러진다
float hsh(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float triEq(vec2 p, float r){ const float k = 1.7320508; p.x = abs(p.x) - r; p.y = p.y + r / k; if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0; p.x -= clamp(p.x, -2.0 * r, 0.0); return -length(p) * sign(p.y); }   // 표정 비율: 보통 · 웃음(^ ^) · 놀람(O O) · 걱정 (2026-12-10). 모양 사이를 거리값으로 섞어 스르르 바뀐다
varying vec2 vUv;
float oval(vec2 q){ vec2 e = abs(vec2(q.x / 0.46, q.y / 0.78)); return pow(pow(e.x, 3.0) + pow(e.y, 3.0), 1.0 / 3.0); } // 위아래 끝이 둥근 세로 타원 (1 보다 작으면 안쪽)
void main(){
  vec2 q = (vUv - 0.5) * vec2(2.0, 2.0);
  float er = uFx.z, tick = floor(uTime * 12.0), band = floor(vUv.y * 10.0);
  q.x += (hsh(band + tick * 3.1 + uSide) - 0.5) * 0.9 * er * step(0.45, hsh(band * 1.7 + tick));   // 수신 오류: 가로 띠마다 옆으로 밀린다
  float lop = sign(hsh(floor(uTime * 3.0)) - 0.5) * uSide;                                           // 한쪽 눈은 납작한 줄, 다른 쪽은 커진다 (박자마다 바뀜)
  q.y *= mix(1.0, lop > 0.0 ? 3.4 : 0.6, er);
  vec2 qb = vec2(q.x, q.y / max(uOpen, 0.08));                // 감으면 세로로 납작해진다
  float dN = oval(qb);
  float dH = q.y < -0.28 ? 3.0 : abs(length(q - vec2(0.0, -0.28)) - 0.5) / 0.17;   // 웃음: 위로 볼록한 ^ 모양 띠
  float dS = abs(length(vec2(q.x / 0.6, qb.y / 0.74)) - 0.78) / 0.24;               // 놀람: 크고 동그란 O 테
  float cut = 1.0 + (q.y - (0.18 + 0.55 * q.x * uSide)) * 4.0;                      // 걱정: 바깥쪽 위가 비스듬히 잘려 처진 눈
  float dW = max(oval(qb * vec2(1.0, 1.1)), cut);
  float d = dot(uMood, vec4(dN, dH, dS, dW)) / max(0.001, dot(uMood, vec4(1.0)));
  vec2 qs = vec2(q.x, q.y * 1.545);                                                   // 눈 판은 세로로 길다 → 동그랗게 보이도록 맞춘 좌표
  float r = length(qs), ang = atan(qs.y, qs.x);
  float dSp = r > 0.95 ? 3.0 : abs(fract(r * 2.4 - (ang + uTime * 7.0) / 6.2832) - 0.5) / 0.16;   // 골뱅이: 안으로 감겨 들며 돈다
  vec2 pw = qs - vec2(0.0, -0.12);
  float bar = max(abs(pw.x) - 0.075, abs(pw.y - 0.18) - 0.3);                        // 느낌표 막대
  float dot_ = length(pw - vec2(0.0, -0.36)) - 0.09;                                  // 느낌표 점
  float dWarn = min(abs(triEq(pw, 0.92)) / 0.09, min(bar, dot_) / 0.05 + 1.0);
  d = mix(mix(d, dSp, uFx.x), dWarn, uFx.y);
  float core = smoothstep(1.0, 0.86, d);
  float glow = exp(-max(0.0, d - 0.9) * 3.2) * 0.55;
  float a = (core + glow * (1.0 - core)) * uAlpha * (0.94 + 0.06 * sin(uTime * 31.0));
  a *= mix(1.0, 0.2 + 0.8 * step(0.45, fract(uTime * 2.6)), uFx.y);                 // 경고는 깜빡깜빡
  a *= mix(1.0, step(0.22, hsh(band + tick * 5.0)), er);                            // 수신 오류: 띠가 듬성듬성 빠진다
  vec3 col = mix(vec3(0.56, 0.76, 1.0), vec3(0.96, 0.98, 1.0), core);
  col = mix(col, mix(vec3(1.0, 0.6, 0.24), vec3(1.0, 0.85, 0.6), core * 0.5), uFx.y); // 경고는 주황 #FF993D (경고는 주황으로: CLAUDE.md 색 규칙)
  col = mix(col, vec3(1.0, 0.6, 0.24), er * step(0.72, hsh(tick * 2.3 + band)));    // 오류 띠 일부는 주황 #FF993D
  gl_FragColor = vec4(col, a);
}`;
  const eyeU = { uOpen: { value: 1 }, uAlpha: U.uAlpha, uTime: U.uTime, uMood: { value: new THREE.Vector4(1, 0, 0, 0) }, uFx: { value: new THREE.Vector3() } };
  const eyeMatOf = side => new THREE.ShaderMaterial({ uniforms: { ...eyeU, uSide: { value: side } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: EYE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const EYES = [new THREE.Vector3(-0.100, 0.182, -0.425), new THREE.Vector3(0.119, 0.182, -0.419)];
  const eyeRig = new THREE.Group();
  const eyes = EYES.map((_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.17), eyeMatOf(i ? 1 : -1)); m.renderOrder = 4; eyeRig.add(m); return m; });
  const _v = new THREE.Vector3(), _e = new THREE.Euler();
  const placeEyes = open => {
    eyeU.uOpen.value = open;
    eyes.forEach((m, i) => {
      // 원래 눈 자리를 공 표면 위에서 (위아래 eyePitch, 좌우 eyeYaw) 만큼 돌린 곳. (12-05 수정: 좌우 부호가 반대라 커서 반대편을 보던 것 고침)
      _e.set(-S.eyePitch, S.eyeYaw + S.eyeX, 0, 'YXZ');
      _v.copy(EYES[i]).setLength(EYES[i].length() + 0.014).applyEuler(_e);
      m.position.copy(_v);
      const n = _v.clone().normalize(), up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), right = new THREE.Vector3().crossVectors(up, n);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n)); // 표면에서 바깥을 보고, 세로는 위를 향하게
    });
  };
  const onLoad = gltf => {
    if (!alive) return;
    const geo = gltf.scene.getObjectByProperty('type', 'Mesh').geometry;
    if (!geo.attributes._part) geo.setAttribute('_part', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    model = new THREE.Group();
    placeEyes(1);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.43, 48, 32), coreMat); core.scale.y = 0.95; core.renderOrder = 1;
    const d = new THREE.Mesh(geo, depthMat); d.renderOrder = 0;
    // 속을 막는 공 (깊이만): 부품 사이 틈으로 몸 안쪽 · 뒤쪽 면이 비쳐 원래 눈 자리에 테두리가 보이던 것 막기
    const plug = new THREE.Mesh(new THREE.SphereGeometry(0.435, 48, 32), new THREE.MeshBasicMaterial({ colorWrite: false })); plug.scale.y = 0.96; plug.renderOrder = 0;
    const h = new THREE.Mesh(geo, holoMat); h.renderOrder = 2;
    // 점 구름: 몸통의 밝은 외장에만 (움직이는 패널 · 눈에는 찍지 않는다)
    const all = geo.attributes.position.array, cl = geo.attributes.color?.array, pa = geo.attributes._part.array, sel = [];
    for (let v = 0; v < all.length / 3; v += 3) if ((!cl || cl[v * 3] > 0.4) && pa[v] < 0.5) sel.push(all[v * 3], all[v * 3 + 1], all[v * 3 + 2]);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(sel, 3));
    pg.setAttribute('aTw', new THREE.Float32BufferAttribute(Float32Array.from({ length: sel.length / 3 }, Math.random), 1)); // 점마다 반짝이는 박자를 다르게
    const pts = new THREE.Points(pg, ptsMat); pts.renderOrder = 3; pts.scale.setScalar(1.004);
    model.add(plug, d, core, h, pts, eyeRig); rig.add(model);
    onReady?.();
  };
  // url 은 주소 또는 이미 받아 둔 ArrayBuffer
  if (url instanceof ArrayBuffer) new GLTFLoader().parse(url, '', onLoad); else new GLTFLoader().load(url, onLoad);

  let shown = false, quality = 1; // 매 프레임 크기를 재면 화면 배치를 다시 계산하느라 느려진다 → 크기가 바뀔 때만 잰다
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; shown = w > 0 && h > 0; if (!shown) return; // 캔버스는 CSS 로 칸보다 크게 둔다 → 그 크기 그대로 그려야 늘어나 보이지 않는다
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1) * quality); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size); ro.observe(canvas); size();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 움직임 상태 ──
  const S = { flapAmp: 0.38, flapBeats: 4.4, flapLen: 0.9, eyeYaw: 0, eyePitch: 0, wing: 0, wingGoal: 0, flapT: -9, hopT: -9, blinkT: -9, nextBlink: 2.2, look: 0, lookGoal: 0, nextLook: 3.5, pitch: 0, mx: 0, my: 0, mouseT: -9, act: '', actT: -9, eyeX: 0, mood: 'neutral', moodT: -9, moodUntil: 0, pointUntil: 0, lean: 0, droop: 0, talk: 0, talkGoal: 0 };
  const MOODS = { neutral: [1, 0, 0, 0], happy: [0, 1, 0, 0], surprised: [0, 0, 1, 0], worried: [0, 0, 0, 1] };
  const moodNow = new THREE.Vector4(1, 0, 0, 0), moodGoal = new THREE.Vector4(1, 0, 0, 0);
  // 장난 반응 (2026-12-10 사용자 요청)
  //  · 어지러움: 커서로 로봇 둘레를 빙글빙글 돌리거나(같은 쪽으로 약 2바퀴 반) 좌우로 마구 흔들면 골뱅이 눈으로 휘청 (2.6초)
  //  · 경고: ORI 를 4초 안에 5번 누르면 눈 대신 주황 경고 표시가 깜빡이고 고개를 저으며, 그동안은 통 튀지 않는다 (2.4초)
  const FX = { spin: 0, shake: 0, lastAng: null, lastX: null, lastMove: 0, clicks: [], dizzyUntil: 0, warnUntil: 0, calmUntil: 0, errUntil: 0 };
  const fxNow = new THREE.Vector3(), fxGoal = new THREE.Vector3();
  const nowSec = () => (performance.now() - t0) / 1000;
  const fxActive = () => nowSec() < Math.max(FX.dizzyUntil, FX.warnUntil, FX.errUntil);
  // 12-06: ▶▶ 를 누를 때마다 고르는 동작 (바로 전과 같은 것은 빼고 무작위). 길이(초)는 아래 frame 의 ACTS 와 같다
  const MOVES = ['hop', 'spin', 'nod', 'tilt', 'bounce', 'flap', 'scan'];
  const onMove = e => { // 커서 위치를 로봇 기준 -1~1 로 (화면 끝까지 가도 너무 많이 돌지 않게)
    const r = host.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
    S.mx = Math.max(-1, Math.min(1, (e.clientX - cx) / (innerWidth * 0.45)));
    S.my = Math.max(-1, Math.min(1, (e.clientY - cy) / (innerHeight * 0.45)));
    S.mouseT = (performance.now() - t0) / 1000;
    // 어지러움 재기: 로봇 기준 커서 각도가 같은 쪽으로 쌓인 양(spin)과, 좌우로 오간 거리(shake). 둘 다 시간이 지나면 서서히 줄어든다
    const t = S.mouseT, gap = t - FX.lastMove; FX.lastMove = t;
    FX.spin *= Math.exp(-gap / 1.6); FX.shake *= Math.exp(-gap / 0.9);
    const dx = e.clientX - cx, dy = e.clientY - cy, ang = Math.atan2(dy, dx);
    if (FX.lastAng != null && Math.hypot(dx, dy) > 40) { let d = ang - FX.lastAng; d = Math.atan2(Math.sin(d), Math.cos(d)); FX.spin += d; }
    if (FX.lastX != null) FX.shake += Math.abs(S.mx - FX.lastX);
    FX.lastAng = ang; FX.lastX = S.mx;
    if (!reduced && t > FX.calmUntil && (Math.abs(FX.spin) > Math.PI * 5 || FX.shake > 9)) api.dizzy();
  };
  addEventListener('pointermove', onMove, { passive: true });
  const api = {
    canvas,
    setWings(v) { S.wingGoal = Math.max(0, Math.min(1, v)); },   // 0 닫힘 · 1 펼침
    flap() { S.flapT = (performance.now() - t0) / 1000; S.flapAmp = 0.38; S.flapBeats = 4.4; S.flapLen = 0.9; burst(host, 1); }, // 반가울 때 파닥파닥
    hop() { S.hopT = (performance.now() - t0) / 1000; },       // 다음으로 넘길 때: 붕 떠오르며 패널은 한 번만 천천히 들었다 내림 (파닥이지 않음)
    blink() { S.blinkT = (performance.now() - t0) / 1000; },
    // 표정 (2026-12-10): 'happy' 웃음 ^ ^ · 'surprised' 놀람 O O · 'worried' 걱정 · 'neutral'. hold 초 뒤 보통으로 돌아온다 (0 이면 계속)
    setMood(name = 'neutral', hold = 3.5) {
      if (!MOODS[name]) name = 'neutral';
      const t = (performance.now() - t0) / 1000;
      moodGoal.fromArray(MOODS[name]); S.mood = name; S.moodT = t; S.moodUntil = hold ? t + hold : Infinity;
      if (fxActive()) return;
      if (name === 'happy') { S.act = 'bounce'; S.actT = t; api.flap(); }        // 통통 튀며 파닥
      else if (name === 'surprised') { S.act = 'hop'; S.actT = t; api.hop(); }   // 흠칫 떠오름
    },
    // 짚어 줄 때 (2026-12-10): 기상 캐스터처럼 패널을 펼치고 몸을 글 쪽(오른쪽)으로 돌려 기울인다
    get fx() { return { spin: +FX.spin.toFixed(2), shake: +FX.shake.toFixed(2), clicks: FX.clicks.length, dizzy: nowSec() < FX.dizzyUntil, warn: nowSec() < FX.warnUntil }; }, // 개발용: 지금 어지러움 · 경고 상태
    dizzy(sec = 2.6) { const t = nowSec(); FX.dizzyUntil = t + sec; FX.calmUntil = t + sec + 1.5; FX.spin = 0; FX.shake = 0; },
    warn(sec = 2.4) { const t = nowSec(); FX.warnUntil = t + sec; FX.clicks = []; },
    // 수신 오류 (2026-12-13, 히든 결말 복선 · src/hiddenSignal.js): 표정이 통신 오류 난 듯 찢기고 짝짝이가 됐다가 돌아온다. 몸도 툭툭 끊기듯 떨린다
    signalError(sec = 1.8) { FX.errUntil = nowSec() + sec; },
    point(sec = 2.6, target) { S.pointUntil = (performance.now() - t0) / 1000 + sec; trail(host, target); }, // target: 짚는 글 줄 → 별가루가 그 줄까지 날아간다
    // 말하는 중 (2026-12-12 사용자 요청: 인강 선생님처럼 설명하며 살짝 움직인다) — 말 박자에 맞춰 끄덕이고, 패널을 손짓처럼 들썩이고, 위쪽 설명 판과 사람 쪽을 번갈아 본다
    talk(on = true) { S.talkGoal = on ? 1 : 0; },
    // 다음 장으로 넘길 때: 붕 떠오르기 · 한 바퀴 빙글 · 끄덕끄덕 · 고개 갸웃 · 통통 튀기 · 파닥파닥 · 두리번 중 하나
    // ORI 를 직접 눌렀을 때: 4초 안에 5번째부터는 경고, 아니면 평소처럼 통 튄다 (2026-12-10 사용자: 2.2초 안 7번은 너무 빨라야 나와서 완화)
    poke() {
      const t = nowSec();
      FX.clicks = FX.clicks.filter(c => t - c < 4); FX.clicks.push(t);
      if (FX.clicks.length >= 5) { api.warn(); return 'warn'; }
      return api.react();
    },
    react(name) {
      if (fxActive()) return null;                                 // 어지럽거나 경고 중엔 통 튀지 않는다
      const pool = MOVES.filter(m => m !== S.act), pick = name ?? pool[Math.floor(Math.random() * pool.length)];
      S.act = pick; S.actT = (performance.now() - t0) / 1000;
      if (pick === 'hop') api.hop(); else if (pick === 'flap') api.flap(); else if (pick === 'spin') burst(host, 1.5);
      if (pick === 'nod' || pick === 'bounce') api.blink();
      return pick;
    },
    setQuality(scale) { quality = scale; size(); }, // 버거운 컴퓨터에서 해상도 낮추기 (quality.js)
    dispose() { alive = false; removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); canvas.remove(); },
  };
  let glitchUntil = 0, nextGlitch = 2500, prev = 0;
  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (!shown) return; // 칸이 숨겨지면(좁은 휴대폰 화면 · 브리핑이 닫힘) 그리지 않는다
    const t = (now - t0) / 1000, dt = Math.min(0.05, t - prev); prev = t; const T = reduced ? 0 : t;
    U.uTime.value = T;
    const fade = Math.min(1, t / 1.2); U.uAlpha.value = fade; ptsMat.opacity = 0.45 * fade;
    if (!reduced && now - t0 > nextGlitch && window.hiddenSignal?.isHiddenRoute?.()) { glitchUntil = now + 140; nextGlitch = now - t0 + 3500 + Math.random() * 4000; }
    const erring = t < FX.errUntil;
    U.uGlitch.value = now < glitchUntil || (erring && !reduced && Math.random() < 0.5) ? 1 : 0;
    // 패널: 펼침 정도 + 파닥임(0.9초 동안 4번) + 평소에 아주 살짝 숨쉬듯
    const pointing = !reduced && t < S.pointUntil;
    if (t > S.moodUntil && S.mood !== 'neutral') { moodGoal.fromArray(MOODS.neutral); S.mood = 'neutral'; }
    moodNow.lerp(moodGoal, 1 - Math.exp(-dt * 7)); eyeU.uMood.value.copy(moodNow);
    const dizzy = t < FX.dizzyUntil, warning = t < FX.warnUntil;
    fxNow.lerp(fxGoal.set(dizzy && !warning && !erring ? 1 : 0, warning && !erring ? 1 : 0, erring ? 1 : 0), 1 - Math.exp(-dt * 9)); eyeU.uFx.value.copy(fxNow);
    S.droop += ((S.mood === 'worried' ? 0.14 : 0) - S.droop) * (1 - Math.exp(-dt * 3));   // 걱정이면 고개가 살짝 숙여진다
    S.lean += ((pointing ? 1 : 0) - S.lean) * (1 - Math.exp(-dt * 4));
    S.talk += ((reduced ? 0 : S.talkGoal) - S.talk) * (1 - Math.exp(-dt * 4));
    const tk = S.talk, gesture = tk * (0.1 + 0.12 * Math.abs(Math.sin(T * 2.6)) * (0.6 + 0.4 * Math.sin(T * 0.9)));   // 손짓: 패널이 말 박자로 들썩
    S.wing += (Math.max(S.wingGoal, pointing ? 0.85 : 0) - S.wing) * (1 - Math.exp(-dt * 5));
    const fe = t - S.flapT, flap = !reduced && fe < S.flapLen ? Math.abs(Math.sin(fe * Math.PI * S.flapBeats / S.flapLen * 0.9)) * S.flapAmp * (1 - fe / S.flapLen) : 0;
    const breathe = reduced ? 0 : (Math.sin(T * 1.4) * 0.5 + 0.5) * 0.04;
    const he0 = t - S.hopT, hopWing = he0 < 1.5 && !reduced ? Math.sin(Math.min(1, he0 / 1.5) * Math.PI) ** 2 * 0.14 : 0;
    const wa = S.wing * 0.7 + flap + breathe + hopWing + gesture;
    U.uWing.value.set(wa, wa);
    coreMat.opacity = fade * Math.min(1, wa * 2.5) * 0.18;
    // 눈: 4~6초마다 깜빡 (가끔 두 번), 가끔 좌우를 둘러봄
    if (!reduced && t > S.nextBlink) { S.blinkT = t; S.nextBlink = t + 3.6 + Math.random() * 2.6; if (Math.random() < 0.25) S.nextBlink = t + 0.32; }
    const be = t - S.blinkT; U.uBlink.value = be < 0.16 ? Math.abs(be / 0.08 - 1) : 1;
    // 시선: 마우스가 움직이면 몸 전체가 커서 쪽을 바라보고(머리와 몸이 하나라서), 3초 동안 가만있으면 다시 혼자 둘러본다
    // 2026-12-10 사용자 요청: 대사 중에도 눈은 늘 커서를 본다 — 커서가 한 번이라도 움직였으면 가만있어도 혼자 둘러보지 않고 마지막 커서 자리를 본다.
    // 짚어 줄 때(point)는 몸만 글 쪽으로 돌고, 눈은 몸이 돈 만큼을 빼고 커서 쪽으로 남는다
    const seen = S.mouseT > -9;
    if (!seen && !reduced && t > S.nextLook) { S.lookGoal = S.lookGoal ? 0 : (Math.random() < 0.5 ? -1 : 1) * 0.35; S.nextLook = t + (S.lookGoal ? 1.4 : 3 + Math.random() * 3); }
    const lookYaw = seen ? S.mx * 1.1 : S.lookGoal + Math.sin(T * 0.45) * 0.3, lookPitch = seen ? S.my * 0.5 : 0;
    const glance = tk * (Math.sin(T * 0.7) > 0.2 ? 0.32 : 0) * (pointing ? 0 : 1);             // 말하는 중엔 가끔 오른쪽 위 설명 판을 돌아본다
    const bodyYaw = pointing ? 0.75 : lookYaw + glance, bodyPitch = pointing ? 0.05 : lookPitch - glance * 0.35;
    const BODY_YAW = 0.42, BODY_PITCH = 0.18;                 // 몸은 여기까지만 돈다
    const clamp = (v, m) => Math.max(-m, Math.min(m, v));
    S.look += (clamp(bodyYaw, BODY_YAW) - S.look) * (1 - Math.exp(-dt * 3.5));
    S.pitch += (clamp(bodyPitch, BODY_PITCH) - S.pitch) * (1 - Math.exp(-dt * 3.5));
    // 눈: 커서 방향에서 몸이 돈 만큼을 뺀 나머지 (몸보다 빨리 따라가서 먼저 쳐다보는 느낌)
    S.eyeYaw += (clamp(lookYaw - S.look, 0.26) - S.eyeYaw) * (1 - Math.exp(-dt * 10));
    S.eyePitch += (clamp(lookPitch - S.pitch, 0.14) - S.eyePitch) * (1 - Math.exp(-dt * 10));
    // 넘길 때 고른 동작 (react). 몸이 돌고 기울고 튀는 만큼을 더한다
    const ae = t - S.actT, ease = x => x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
    let aY = 0, aRx = 0, aRy = 0, aRz = 0, aSq = 0; S.eyeX = 0;
    if (!reduced && ae >= 0) {
      if (S.act === 'spin' && ae < 1.3) { const k = ae / 1.3; aRy = ease(k) * Math.PI * 2; aY = Math.sin(k * Math.PI) * 0.08; }           // 한 바퀴 빙글
      else if (S.act === 'nod' && ae < 1.1) { aRx = Math.sin(ae / 1.1 * Math.PI * 4) * 0.26 * (1 - ae / 1.1); }                            // 끄덕끄덕 (두 번)
      else if (S.act === 'tilt' && ae < 1.8) { const k = Math.sin(Math.min(1, ae / 1.8) * Math.PI); aRz = k * 0.34; S.eyeX = k * 0.12; aY = k * 0.03; } // 고개 갸웃
      else if (S.act === 'bounce' && ae < 1.1) { const k = ae / 1.1, b = Math.abs(Math.sin(k * Math.PI * 2)); aY = b * 0.11 * (1 - k * 0.5); aSq = (1 - b) * 0.07 * (1 - k); } // 통통 두 번, 내려앉을 때 살짝 납작
      else if (S.act === 'flap' && ae < 0.9) { aY = Math.sin(ae / 0.9 * Math.PI) * 0.06; }                                                // 파닥이며 살짝 뜸
      else if (S.act === 'scan' && ae < 1.6) { const k = ae / 1.6; aRy = Math.sin(k * Math.PI * 2) * 0.45 * Math.sin(k * Math.PI); S.eyeX = Math.sin(k * Math.PI * 2 + 0.5) * 0.2; } // 두리번
    }
    placeEyes(U.uBlink.value);
    // 붕 떠오르기 (다음으로 넘길 때): 0.35초 만에 위로 솟았다가 1.3초 동안 출렁이며 내려앉는다
    const he = t - S.hopT, hop = he < 1.6 && !reduced ? (he < 0.35 ? Math.sin(he / 0.35 * Math.PI / 2) : Math.cos((he - 0.35) * 7) * Math.exp(-(he - 0.35) * 2.6)) * 0.22 : 0;
    if (model) {
      // 부유: 느리고 큰 오르내림 + 작은 흔들림을 겹치고, 몸은 움직임을 살짝 늦게 따라 기운다 (물에 뜬 듯)
      const bob = Math.sin(T * 0.9) * 0.075 + Math.sin(T * 2.3 + 1.1) * 0.012;
      const vel = Math.cos(T * 0.9) * 0.9 * 0.075;
      model.position.y = bob + 0.03 + hop + aY + tk * Math.abs(Math.sin(T * 3.4)) * 0.018;   // 말할 때 살짝 들썩
      model.scale.set(1 + aSq * 0.6, 1 - aSq, 1 + aSq * 0.6);
      const jolt = erring && !reduced && Math.random() < 0.3 ? (Math.random() - 0.5) * 0.06 : 0;   // 수신 오류: 툭툭 끊기듯 옆으로 튄다
      model.position.x = Math.sin(T * 0.37) * 0.025 + fxNow.y * Math.sin(T * 38) * 0.012 + jolt; // 경고: 부르르
      model.rotation.y = Math.PI + S.look + aRy + fxNow.y * Math.sin(T * 9) * 0.32 + fxNow.x * Math.sin(T * 3.1) * 0.25; // 경고: 도리도리 · 어지러움: 휘청 // 모델은 -Z 쪽이 얼굴이라 반 바퀴 돌려 정면을 본다
      model.rotation.x = -vel * 1.1 + S.pitch - hop * 0.6 + aRx + S.droop + tk * Math.sin(T * 6.8) * Math.sin(T * 1.3 + 0.4) * 0.05; // 말 박자로 끄덕
      model.rotation.z = Math.sin(T * 0.37 + 0.6) * 0.06 + tk * Math.sin(T * 1.9) * 0.05 + aRz - S.lean * 0.16 + fxNow.x * Math.sin(T * 4.3) * 0.22; // 짚어 줄 때 글 쪽으로 기운다
      // 바닥 빛 고리: 높이 뜨면 작고 흐려지고, 내려오면 커지고 진해진다
      const h = Math.min(1.6, (bob + hop + aY + 0.09) / 0.18);
      rings.forEach((r, i) => { r.scale.setScalar(1.08 - h * 0.18 + 0.03 * Math.sin(T * 2 + i)); r.material.opacity = 0.55 * fade * (1.1 - h * 0.6); });
    }
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(frame);
  return api;
}
