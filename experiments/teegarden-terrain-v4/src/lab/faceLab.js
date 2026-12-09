// 대원 얼굴 견본: 대원 얼굴 모델 11개에 게임과 같은 표정·고개 움직임을 넣어 한 화면에 늘어놓는다.
// 미리보기 창에서 화면이 멈춰도 볼 수 있게, 값을 미리 넣고 한 장씩 그려(snapshot) 옮긴다.
// 표정 값은 src/crew.js(LOOK·WINCE·headMotion)와 src/people.js(FACES)에서 옮겨 적은 것이다. 그쪽을 바꾸면 여기도 맞춘다.
import { createFacePanel } from '../face/facePanel.js';
import { CREW_FACES, creditLine } from '../crewFaces.js';
// 대원 01 은 원래 얼굴(2on "Face", 표정은 scanRig 가 합성), 나머지는 Rocketbox (crewFaces.js)
const ROWS = CREW_FACES.map((f, i) => ({ ...f, label: `대원 ${String(i + 1).padStart(2, '0')}`, bias: i % 10 }));

const DOWN = { eyeBlinkLeft: 0.78, eyeBlinkRight: 0.84, eyeSquintLeft: 0.5, eyeSquintRight: 0.5, cheekSquintLeft: 0.3, cheekSquintRight: 0.3,
  browInnerUp: 0.6, browDownLeft: 0.45, browDownRight: 0.45, noseSneerLeft: 0.2, noseSneerRight: 0.2,
  jawOpen: 0.26, mouthFrownLeft: 0.6, mouthFrownRight: 0.6, mouthStretchLeft: 0.35, mouthStretchRight: 0.35, mouthLowerDownLeft: 0.15, mouthLowerDownRight: 0.15 };
const WINCE = { eyeBlinkLeft: 0.2, eyeBlinkRight: 0.16, eyeSquintLeft: 0.4, eyeSquintRight: 0.4, cheekSquintLeft: 0.45, cheekSquintRight: 0.45, browDownLeft: 0.4, browDownRight: 0.4,
  noseSneerLeft: 0.45, noseSneerRight: 0.45, mouthUpperUpLeft: 0.4, mouthUpperUpRight: 0.4, mouthStretchLeft: 0.35, mouthStretchRight: 0.35, jawOpen: -0.1 };
const TIRED = { browDownLeft: 0.3, browDownRight: 0.3, eyeSquintLeft: 0.35, eyeSquintRight: 0.35, jawOpen: 0.15, browInnerUp: 0.2 };
const FACES = [   // people.js FACES (대원별 표정 버릇)
  { browDownLeft: 0.25, browDownRight: 0.25, mouthPressLeft: 0.3, mouthPressRight: 0.3 },
  { browOuterUpLeft: 0.35, eyeSquintRight: 0.2, mouthSmileLeft: 0.15 },
  { mouthSmileLeft: 0.35, mouthSmileRight: 0.35, cheekSquintLeft: 0.2, cheekSquintRight: 0.2 },
  { browInnerUp: 0.3, eyeWideLeft: 0.15, eyeWideRight: 0.15 },
  { eyeSquintLeft: 0.35, eyeSquintRight: 0.35, mouthStretchLeft: 0.15 },
  { mouthFrownLeft: 0.3, mouthFrownRight: 0.3, browInnerUp: 0.15 },
  { mouthDimpleLeft: 0.3, mouthDimpleRight: 0.3, browOuterUpRight: 0.25 },
  { noseSneerLeft: 0.2, browDownLeft: 0.3, mouthPressRight: 0.25 },
  { mouthSmileRight: 0.3, eyeWideLeft: 0.2, browOuterUpLeft: 0.2 },
  { eyeSquintLeft: 0.2, mouthFrownRight: 0.2, browDownRight: 0.25 },
];
const add = (...ws) => { const o = {}; for (const w of ws) for (const k in w) o[k] = Math.min(1, Math.max(0, (o[k] ?? 0) + w[k])); return o; };
const SHOTS = [
  ['기본 (버릇)', (i) => ({ weights: FACES[i] })],
  ['눈 감음', () => ({ weights: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } })],
  ['입 벌림', () => ({ weights: { jawOpen: 0.7 } })],
  ['입 최대 (1.0)', () => ({ weights: { jawOpen: 1, mouthStretchLeft: 0.4, mouthStretchRight: 0.4 } })],
  ['이 악물기', () => ({ weights: { mouthStretchLeft: 0.8, mouthStretchRight: 0.8, mouthUpperUpLeft: 0.6, mouthUpperUpRight: 0.6, mouthLowerDownLeft: 0.6, mouthLowerDownRight: 0.6, noseSneerLeft: 0.4, noseSneerRight: 0.4, browDownLeft: 0.5, browDownRight: 0.5, eyeSquintLeft: 0.6, eyeSquintRight: 0.6 } })],
  ['힘들어함', (i) => ({ weights: add(FACES[i], TIRED), head: { pitch: 0.06 }, fx: { tired: 0.5 } })],
  ['찡그림 (아픔)', () => ({ weights: WINCE })],
  ['쓰러짐 정면 (욱신)', () => ({ weights: add(DOWN, WINCE), head: { pitch: 0.1 }, fx: { pallor: 0.75, tired: 1 } })],
  ['쓰러짐 정면 (누워 있음)', () => ({ weights: DOWN, head: { pitch: 0.1 }, fx: { pallor: 0.75, tired: 1 } })],
  ['쓰러짐', () => ({ weights: add(DOWN, WINCE), head: { pitch: 0.32 + 0.12, roll: 0.32, yaw: 0.14, lift: -0.05 }, fx: { pallor: 0.75, tired: 1 } })],
  ['고개 (걷기·둘러보기)', () => ({ weights: { mouthSmileLeft: 0.2, mouthSmileRight: 0.2 }, head: { yaw: 0.35, roll: 0.06, pitch: -0.05 } })],
];

// 주소 끝에 ?nogain 을 붙이면 표정 과장 배율 없이(원래 변형량으로) 그린다: 비교용
const Q = new URLSearchParams(location.search), NOGAIN = Q.has('nogain');
// ?only=쓰러짐 처럼 붙이면 그 글자가 든 칸만 크게 그린다
const $ = (s) => document.querySelector(s);
if (Q.get('only')) { const k = Q.get('only'); for (let j = SHOTS.length - 1; j >= 0; j--) if (!SHOTS[j][0].includes(k)) SHOTS.splice(j, 1); }
const grid = $('#fl-grid'), status = $('#fl-status');
$('#fl-tone').addEventListener('change', (e) => document.body.classList.toggle('tone', e.target.checked));
document.body.classList.add('tone');
const CELL = Q.get('only') ? 200 : 128;
grid.style.gridTemplateColumns = `150px repeat(${SHOTS.length}, ${CELL}px)`;
grid.append(Object.assign(document.createElement('div'), { className: 'h', textContent: '대원 · 모델' }));
for (const [label] of SHOTS) grid.append(Object.assign(document.createElement('div'), { className: 'h', textContent: label }));

const panel = createFacePanel({ container: $('#fl-stage'), modelUrl: null, style: 'surface', reducedMotion: true });
const report = [];
for (const [n, f] of ROWS.entries()) {
  const i = f.bias;
  status.textContent = `${n + 1} / ${ROWS.length} 그리는 중 · ${f.id}`;
  await panel.loadUrl(f.url, NOGAIN ? { ...f.options, exprGain: null } : f.options);
  const info = panel.info;
  const name = document.createElement('div'); name.className = 'n';
  name.innerHTML = `${f.label}<small>${f.id}</small><small>${creditLine(info.credit)}</small>`;
  grid.append(name);
  for (const [, make] of SHOTS) {
    const c = document.createElement('canvas'); c.width = c.height = 256; c.style.width = c.style.height = `${CELL}px`; grid.append(c);
    const src = panel.snapshot(make(i));
    c.getContext('2d').drawImage(src, 0, 0, 256, 256);
  }
  report.push({ id: f.id, unmapped: info.unmapped, meshes: info.meshes, credit: creditLine(info.credit) });
}
status.textContent = `얼굴 ${CREW_FACES.length}개 완료 · 표정 이름 못 찾은 것: ${report.filter(r => r.unmapped.length).map(r => r.id).join(', ') || '없음'}`;
window.faceLab = { report, panel };
