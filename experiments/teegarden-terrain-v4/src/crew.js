import { applyWear } from './face/crewHistory.js';
import { createCabinExpression } from './face/cabinExpression.js';
// 왼쪽 아래 대원 얼굴 + 누르면 가운데 팝업으로 세부 상태.
// 얼굴 엔진은 src/face (얼굴 반응 테스트 페이지에서 가져옴). 여기서는 화면 연결만 한다.
// 환경 값은 hud.json 에 정해진 것만 쓰고, 없는 값(산소·기압 등)은 얼굴 엔진 기본값(지구 해수면 공기)이다.
import { createBodyLoop } from './face/bodyLoop.js';
import { createFacePanel } from './face/facePanel.js';
import { whenQuiet } from './startGate.js';
import { LEVEL_NAMES } from './face/physiology.js';
import { STATUS_NAMES } from './peopleSim.js';
import { fromGameStats } from './face/envInput.js';
import { CREW_FACES, faceFor, creditLine } from './crewFaces.js';
import { PLANET } from './planets/index.js';
const { hud } = PLANET;

const $ = (s) => document.querySelector(s);
const SEVERITY = [['hypoxia', '호흡곤란'], ['heat', '열 스트레스'], ['cold', '추위'], ['pressure', '압력 불편'], ['fatigue', '피로']];
const f1 = (v) => v.toFixed(1);

// 지금 선택된 지점의 기온. 범위의 가운데 값을 쓴다 (지점을 고르기 전에는 평소 상태)
let siteTempC = null;
const extra = {}; // 개발용으로 덮어쓰는 값 (window.crew.setEnv)
// 산소 방식을 결정한 뒤에는 실내 기본값에 결정한 선지들의 stats(weeks/weekN.json)를 더한 값이 계속 유지된다
const INDOOR = { tempC: 22, oxygenPct: 20.9, activityMET: 1.5 };
const OUTSIDE_O2 = hud.outsideOxygen === null ? 20.9 : hud.outsideOxygen ?? 14; // 바깥 공기의 산소 %: 1주차 행성 강의와 같은 약 14% (지구보다 조금 부족해 숨이 찬 정도, 2026-11-13 사용자 요청). hud.json oxygen 이 정해지면 그 값이 먼저다
// 산소 방식을 정하기 전 대원은 바깥에서 기지 공사를 하고 있다: 활동량 4 MET (짐을 들고 빠르게 걷는 정도).
// 산소 14% 에서 이만큼 움직이면 호흡곤란·피로가 '경미'로 떠서 힘들어 보인다 (2026-11-13 사용자: 좀 더 힘들어 보이게). 얼굴 엔진 기준은 그대로 둔다
const OUTSIDE_MET = 4;
let decidedStats = null;
function currentEnv() {
  if (decidedStats) {
    const sum = key => INDOOR[key] + (decidedStats[key] ?? 0);
    return fromGameStats({ tempC: sum('tempC'), oxygenPct: hud.oxygen ?? sum('oxygenPct'), activityMET: sum('activityMET'), pressureKPa: decidedStats.pressureKPa ? 101.3 + decidedStats.pressureKPa : undefined }, extra);
  }
  // 산소 방식을 결정하기 전에는 바깥 공기(산소 약 14%)를 그대로 마신다: 숨이 찬 상태로 보인다 (가상의 대원으로 바깥 상태를 보여 준다)
  return fromGameStats({ tempC: siteTempC ?? undefined, oxygenPct: hud.oxygen ?? OUTSIDE_O2, activityMET: OUTSIDE_MET }, extra);
}
const body = createBodyLoop({ getEnv: currentEnv });

// 얼굴의 주인: 지역 화면의 대원 10명 중 마우스를 올린(또는 가장 최근에 올렸던) 사람 (people.js 가 'crew-focus' 로 알린다).
// 그 사람의 몸 상태를 그대로 보여 준다. 아직 대원이 없으면(행성 화면) 우주복 없이 바깥 공기를 마시는 가상의 대원 (진짜 대원은 바깥에서 우주복을 입는다, people.js SUIT_TIME)
let person = null;
// 마우스가 대원 위에 있으면 얼굴이 밝게, 떼면 마지막 대원 얼굴이 흐리게 남는다. 아직 아무도 가리키지 않았으면 안내 문구
let hovering = false, everHovered = false, pinned = null;
const hint = document.createElement('span'); hint.className = 'crew-hint-idle'; hint.textContent = '▲ 가운데 화면에서 걸어다니는 대원에게 마우스를 올려 보세요. 누르면 그 대원으로 고정돼요';
addEventListener('crew-pin', e => { pinned = e.detail.person; everHovered = true; renderIdle(); renderDetails(); });
addEventListener('crew-hover', e => { hovering = e.detail.on; if (hovering) everHovered = true; renderIdle(); renderDetails(); });
// 얼굴 위 왼쪽 위 글씨: 고정 여부와 상태 (제목줄은 좁아서 대원 이름만 둔다)
const caption = document.createElement('span'); caption.className = 'crew-caption'; caption.hidden = true;
queueMicrotask(() => { renderIdle(); renderDetails(); });   // 맨 처음(대원이 생기기 전)부터 대기 화면으로 시작한다
function renderIdle() {
  if (!caption.isConnected) $('#crew-slot').append(caption);
  const slot = $('#crew-slot'); if (!hint.isConnected) slot.append(hint);
  const live = hovering || (pinned && person === pinned);   // 마우스를 올렸거나, 고른 대원이면 밝게
  // 대기 화면(흐린 얼굴 + '대기'): 맨 처음 아직 대원이 없을 때부터, 대원이 생긴 뒤에는 마우스를 떼었을 때 (2026-11-23 사용자: 맨 처음부터 뜨게)
  slot.classList.toggle('crew-idle', !person || !live);
  slot.classList.toggle('crew-pinned', Boolean(pinned) && person === pinned);
  hint.hidden = !person || everHovered;
}
addEventListener('crew-focus', e => { person = e.detail.person; showFace(); renderIdle(); renderDetails(); if (e.detail.at) signalSwitch(e.detail.at); });
// 마우스로 대원을 바꾸면: 얼굴 창이 지지직 다시 그려지고, 그 대원 머리 위 이름표에서 얼굴 창까지 가는 선이 잠깐 이어진다
const link = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
link.classList.add('crew-link'); link.setAttribute('aria-hidden', 'true'); link.innerHTML = '<line/><circle r="4"/>';
document.body.append(link);
let switchTimer = null;
function signalSwitch(at) {
  const slot = $('#crew-slot'), r = slot.getBoundingClientRect();
  slot.classList.remove('crew-switch');
  if (!document.body.dataset.signalDepth) {
    void slot.offsetWidth; slot.classList.add('crew-switch');
  }
  const line = link.querySelector('line'), dot = link.querySelector('circle');
  line.setAttribute('x1', at.x); line.setAttribute('y1', at.y - 34);
  line.setAttribute('x2', r.left + r.width / 2); line.setAttribute('y2', r.top + 8);
  dot.setAttribute('cx', at.x); dot.setAttribute('cy', at.y - 34);
  link.classList.remove('on'); void link.getBoundingClientRect(); link.classList.add('on');
  clearTimeout(switchTimer); switchTimer = setTimeout(() => { slot.classList.remove('crew-switch'); link.classList.remove('on'); }, 1100);
}
const current = () => person?.state ?? body.state;

// 대원 상태(괜찮음 · 힘들어함 · 쓰러짐)를 얼굴에도: 장면의 사람과 같은 상태로 보이게 표정을 더한다 (2026-11-18 사용자 요청)
//  쓰러짐: 눈이 거의 감기고, 턱이 풀려 입이 벌어지고, 고개가 숙여지고, 창백하고 기운이 없다
//  힘들어함: 미간을 찌푸리고 눈을 가늘게, 입을 조금 벌려 숨을 쉰다
const LOOK = {
  // 2026-12-04 사용자: 쓰러질 땐 표정이 좀 안 좋아야 → 눈을 질끈 감고 미간을 모으고, 입꼬리가 처지고 옆으로 당겨진 괴로운 얼굴
  down: { weights: { eyeBlinkLeft: 0.78, eyeBlinkRight: 0.84, eyeSquintLeft: 0.5, eyeSquintRight: 0.5, cheekSquintLeft: 0.3, cheekSquintRight: 0.3,
    browInnerUp: 0.6, browDownLeft: 0.45, browDownRight: 0.45, noseSneerLeft: 0.2, noseSneerRight: 0.2,
    jawOpen: 0.26, mouthFrownLeft: 0.6, mouthFrownRight: 0.6, mouthStretchLeft: 0.35, mouthStretchRight: 0.35, mouthLowerDownLeft: 0.15, mouthLowerDownRight: 0.15 }, pitch: 0.32, fx: { pallor: 0.75, tired: 1 } },
  tired: { weights: { browDownLeft: 0.3, browDownRight: 0.3, eyeSquintLeft: 0.35, eyeSquintRight: 0.35, jawOpen: 0.15, browInnerUp: 0.2 }, pitch: 0.06, fx: { tired: 0.5 } },
};
const blend = { down: 0, tired: 0 }; let blendAt = null, blendWho = null;
const cabinExpression = createCabinExpression();
function faceBias() {
  const now = performance.now() / 1000, dt = blendAt === null ? 0 : Math.min(0.1, now - blendAt); blendAt = now;
  if (person !== blendWho) { blendWho = person; for (const k in blend) blend[k] = person?.status === k ? 1 : 0; }   // 사람을 바꾸면 그 사람 상태로 바로
  for (const k in blend) blend[k] += ((person?.status === k ? 1 : 0) - blend[k]) * (1 - Math.exp(-dt / (.6 * (person?.wear?.response ?? 1))));      // 상태가 바뀌면 0.6초쯤에 걸쳐 천천히
  const out = { weights: { ...(person?.face?.weights ?? {}) }, pitch: 0, fx: {}, skin: person?.face?.skin ?? 1 };
  for (const k in blend) {
    const a = blend[k], look = LOOK[k]; if (a < 0.01) continue;
    for (const w in look.weights) out.weights[w] = (out.weights[w] ?? 0) * (1 - a) + look.weights[w] * a;
    out.pitch += look.pitch * a;
    for (const f in look.fx) out.fx[f] = Math.max(out.fx[f] ?? 0, look.fx[f] * a);
  }
  cabinExpression(person, out, now, dt);
  applyWear(person, out);
  Object.assign(out, headMotion(person, dt, now));
  out.pitch += out.motionPitch; delete out.motionPitch;
  // 쓰러지는 순간과, 누워 있는 동안 몇 초마다: 아파서 얼굴을 확 찡그린다 (눈 꽉, 코 찡긋, 이를 드러내듯 입술이 당겨짐)
  if (blend.down > 0.01) {
    const f = motion.fall, hit = Math.exp(-((f - 0.35) ** 2) / 0.18);   // 쓰러지고 0.35초쯤 가장 세게
    const throb = Math.max(0, Math.sin(now * 1.4 + (person?.view?.phase ?? 0))) ** 6;   // 4~5초마다 한 번씩 욱신
    const pain = blend.down * Math.min(1, hit + 0.7 * throb);
    for (const [w, v] of Object.entries(WINCE)) out.weights[w] = clamp01((out.weights[w] ?? 0) + v * pain);
  }
  return out;
}
const WINCE = { eyeBlinkLeft: 0.2, eyeBlinkRight: 0.16, eyeSquintLeft: 0.4, eyeSquintRight: 0.4, cheekSquintLeft: 0.45, cheekSquintRight: 0.45, browDownLeft: 0.4, browDownRight: 0.4,
  noseSneerLeft: 0.45, noseSneerRight: 0.45, mouthUpperUpLeft: 0.4, mouthUpperUpRight: 0.4, mouthStretchLeft: 0.35, mouthStretchRight: 0.35, jawOpen: -0.1 };
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;

// ── 몸 움직임에 따라 고개도 움직인다 (2026-12-04 사용자: 걸을 때 얼굴이 고정돼 있지 않잖아, 쓰러질 때도) ──
// 걷기·뛰기: 장면의 걷는 동작(클립)과 박자를 맞춰 한 걸음마다 머리가 오르내리고, 한 보폭마다 좌우로 살짝 흔들린다.
// 쓰러짐: 고개가 툭 떨어지며 옆으로 꺾였다가 살짝 튕기고, 누운 채 약하게 숨 쉰다. 움찔·밀림: 고개가 순간 젖혀진다.
// 값은 라디안(고개 각도)과 얼굴 높이 대비 비율(오르내림)이다.
const GAIT = {   // stride: 클립이 없을 때 쓰는 1초당 보폭 수 / bob: 오르내림 / roll·yaw·nod: 흔들림 / pitch: 늘 숙이는 정도
  // 2026-12-04 사용자: 너무 리듬 타는 것 같다 → 좌우 흔들림(roll·yaw)을 1/4 정도로 줄이고 위아래·끄덕임도 조금 줄였다
  walk:   { stride: 0.95, bob: 0.012, roll: 0.008, yaw: 0.008, nod: 0.014, pitch: 0.02 },
  carry:  { stride: 0.55, bob: 0.015, roll: 0.012, yaw: 0.006, nod: 0.018, pitch: 0.08 },
  run:    { stride: 1.30, bob: 0.026, roll: 0.012, yaw: 0.010, nod: 0.032, pitch: 0.06 },
  sprint: { stride: 1.50, bob: 0.034, roll: 0.015, yaw: 0.012, nod: 0.042, pitch: 0.10 },
  crawl:  { stride: 0.60, bob: 0.010, roll: 0.020, yaw: 0.012, nod: 0.022, pitch: 0.22 },
  carried:{ stride: 0.45, bob: 0.008, roll: 0.050, yaw: 0.020, nod: 0.050, pitch: 0.30 },   // 부축받으면 고개가 축 늘어져 흔들린다
};
const GAIT_OF = { walk: 'walk', home: 'walk', out: 'walk', tend: 'walk', inspect: 'walk', movein: 'walk', help: 'run', run: 'run', sprint: 'sprint', crawl: 'crawl', carry: 'carry', carried: 'carried' };
const STILL = {   // 서 있을 때: pitch 숙임 · look 둘러보기 · nod 끄덕임(이야기)
  idle: { look: 0.10 }, talk: { look: 0.06, nod: 0.05 }, look: { look: 0.22, pitch: 0.05 }, work: { pitch: 0.16, look: 0.04 },
  fix: { pitch: 0.22, look: 0.04 }, operate: { pitch: 0.14, look: 0.05 }, door: { pitch: 0.04, look: 0.03 }, rest: { pitch: 0.12, look: 0.03 },
  help: { pitch: 0.30, look: 0.05 }, getup: { pitch: 0.18, look: 0.03 },
};
const KEYS = ['bob', 'roll', 'yaw', 'nod', 'pitch', 'look', 'talkNod'];
const motion = { who: null, act: null, phase: 0, g: Object.fromEntries(KEYS.map(k => [k, 0])), fall: 99, up: 99, side: 1, kick: 0, kickRoll: 0 };
const sm = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function headMotion(p, dt, t) {
  const M = motion;
  if (!p) return { motionPitch: 0, yaw: 0, roll: 0, lift: 0 };
  const act = p.act, moving = Boolean(p.target) || act === 'carried';
  const gait = moving ? GAIT[GAIT_OF[act]] : null, still = !gait ? STILL[act] ?? STILL.idle : null;
  if (M.who !== p) {   // 다른 사람으로 바꾸면 그 사람 상태로 바로 (쓰러지는 장면을 다시 틀지 않는다)
    M.who = p; M.act = act; M.side = (p.name?.charCodeAt(0) ?? 0) % 2 ? 1 : -1; M.fall = 99; M.up = 99; M.kick = 0;
    for (const k of KEYS) M.g[k] = 0;
  }
  if (act !== M.act) {   // 동작이 바뀌는 순간
    if (act === 'down') { M.fall = 0; M.side = Math.random() < 0.5 ? 1 : -1; }
    if (act === 'getup' && (M.act === 'down' || M.act === 'carried')) M.up = 0;
    if (act === 'flinch') { M.kick = -0.22; M.kickRoll = 0.06 * M.side; }   // 숨이 막혀 고개가 뒤로 젖혀짐
    if (act === 'shoved') { M.kick = -0.10; M.kickRoll = 0.20 * (Math.random() < 0.5 ? 1 : -1); }   // 밀려서 옆으로 휘청
    if (act === 'shove') { M.kick = 0.10; M.kickRoll = 0; }
    M.act = act;
  }
  // 걸음 박자: 장면의 걷는 동작 클립 시간에 맞춘다 (한 번 돌면 한 보폭 = 두 걸음)
  const a = p.view?.action, clip = a?.getClip?.();
  if (gait && clip?.duration) M.phase = (a.time / clip.duration) % 1;
  else if (gait) M.phase = (M.phase + dt * gait.stride * (p.pace ?? 1) * (p.status === 'tired' ? 0.6 : 1)) % 1;
  // 동작 사이 세기는 0.3초쯤에 걸쳐 바뀐다 (뚝 끊기지 않게)
  const tired = p.status === 'tired' ? 1.25 : 1;   // 힘들면 더 휘청인다
  const want = { bob: (gait?.bob ?? 0) * tired, roll: (gait?.roll ?? 0) * tired, yaw: gait?.yaw ?? 0, nod: (gait?.nod ?? 0) * tired, pitch: gait?.pitch ?? still?.pitch ?? 0, look: still?.look ?? 0, talkNod: still?.nod ?? 0 };
  if (act === 'down') for (const k of KEYS) want[k] = 0;
  const k = 1 - Math.exp(-dt / 0.3);
  for (const key of KEYS) M.g[key] += (want[key] - M.g[key]) * k;
  const G = M.g, TAU = Math.PI * 2, ph = M.phase * TAU;
  let pitch = G.pitch + G.nod * Math.cos(2 * ph + 0.6) + G.talkNod * Math.max(0, Math.sin(t * 4.1)) * Math.sin(t * 0.7 + 1) ** 2;
  let roll = G.roll * Math.sin(ph);
  let yaw = -G.yaw * Math.sin(ph + 0.4) + G.look * (Math.sin(t * 0.37 + 1.3) * 0.7 + Math.sin(t * 0.83) * 0.3);
  let lift = -G.bob * (0.5 + 0.5 * Math.cos(2 * ph));   // 발이 땅에 닿을 때 가장 낮다
  // 쓰러짐: 0.25초 만에 고개가 툭 떨어지며 옆으로 꺾이고, 0.6초쯤 살짝 튕겼다가 가라앉는다. 그 뒤로는 느린 숨에 따라 조금 오르내린다
  M.fall += dt; M.up += dt;
  if (act === 'down') {
    const f = M.fall, drop = sm(f / 0.25), bounce = f > 0.25 ? Math.exp(-(f - 0.25) * 5) * Math.sin((f - 0.25) * 14) : 0;
    pitch += 0.12 * drop - 0.05 * bounce; roll += M.side * (0.32 * drop - 0.06 * bounce); yaw += M.side * 0.14 * drop;
    lift += -0.05 * drop + 0.006 * Math.sin(t * TAU * 0.28);
  } else if (act === 'getup') {
    roll += M.side * 0.12 * Math.max(0, 1 - M.up / 1.2);   // 일어나며 꺾였던 고개가 천천히 바로 선다
  }
  // 움찔·밀림 충격: 순간 젖혀졌다가 0.4초쯤에 제자리로
  M.kick *= Math.exp(-dt / 0.18); M.kickRoll *= Math.exp(-dt / 0.22);
  pitch += M.kick; roll += M.kickRoll;
  return { motionPitch: pitch, yaw, roll, lift };
}

const stage = $('#face-stage');
// 대원마다 다른 얼굴 (2026-12-05 시험, src/crewFaces.js). 처음 얼굴을 띄운 뒤 나머지는 뒤에서 미리 불러 두어 바꿀 때 깜빡이지 않는다.
// 출처 표기(#crew-credit)는 지금 보이는 얼굴 모델의 것을 쓴다 (onModel)
const first = faceFor(null);
const panel = createFacePanel({
  container: stage, getBody: current, getBias: faceBias, modelUrl: first.url, modelOptions: first.options,
  style: 'surface', onModel: (info) => {
    $('#crew-credit').textContent = creditLine(info.credit);
    // 새 모델이 준비됐을 때만 전환한다. 이전 대원의 화상은 저장하지 않는다.
    if (document.body.dataset.signalDepth) {
      stage.classList.remove('hx-reconnect');
      void stage.offsetWidth;
      stage.classList.add('hx-reconnect');
    }
  },
});
stage.addEventListener('animationend', e => {
  if (e.animationName === 'hx-reconnect') stage.classList.remove('hx-reconnect');
});
whenQuiet().then(() => setTimeout(() => panel.preload(CREW_FACES.map(f => [f.url, f.options])), 1500)); // 프롤로그 영상이 먼저
let shownFace = first;
function showFace() {
  const f = faceFor(person); if (f === shownFace) return;
  shownFace = f; panel.loadUrl(f.url, f.options).catch(() => {});
}

// ── 팝업: 같은 얼굴 화면(표면 보기)을 팝업 안으로 옮겼다가 닫으면 제자리로 ──
const modal = $('#crew-modal'), openBtn = $('#crew-open'), slotSmall = $('#crew-slot'), slotBig = $('#crew-big');
function open() {
  slotBig.append(stage);
  modal.hidden = false; $('#crew-close').focus();
  renderDetails();
}
function close() {
  if (modal.hidden) return;
  slotSmall.append(stage);
  modal.hidden = true; openBtn.focus();
}
openBtn.addEventListener('click', open);
$('#crew-close').addEventListener('click', close);
modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
addEventListener('keydown', (e) => {
  if (modal.hidden) return;
  if (e.key === 'Escape') { e.stopPropagation(); close(); }
  else if (e.key === 'Tab') { // 팝업 밖으로 포커스가 나가지 않게
    const items = [...modal.querySelectorAll('button')];
    if (!items.length) return;
    e.preventDefault(); $('#crew-close').focus();
  }
}, true);

// ── 숫자 표시 (0.2초마다) ──
function worst(s) {
  return SEVERITY.map(([k, n]) => [n, s.level[k], s.sev[k]]).sort((a, b) => b[1] - a[1] || b[2] - a[2])[0];
}
function renderDetails() {
  const s = current(); if (!s) return;
  const [name, level] = worst(s);
  // 대원이 있으면 장면 정보창과 같은 말(괜찮음 · 힘들어함 · 쓰러짐 + 원인)을 쓴다
  const text = person ? STATUS_NAMES[person.status] + (person.status !== 'ok' && person.cause ? ` · ${person.cause}` : '')
    : level ? `${name} · ${LEVEL_NAMES[level]}` : '정상';
  const live = hovering || (pinned && person === pinned);
  $('#crew-state').textContent = person ? person.name : text;
  caption.hidden = false;
  caption.textContent = person ? (pinned === person ? '고정 · ' : '') + (live ? text : '대기') : '대기';
  caption.dataset.lv = person ? { ok: 0, tired: 1, down: 2 }[person.status] : 0;
  $('#crew-title').textContent = person ? `${person.name} 상태` : '대원 상태';
  for (const el of [$('#crew-status')]) { el.textContent = text; el.dataset.lv = person ? { ok: 0, tired: 1, down: 2 }[person.status] : level; }
  $('#c-spo2').textContent = `${s.spo2Pct.toFixed(0)}%`;
  $('#c-core').textContent = `${s.coreC.toFixed(1)}°`;
  $('#c-rr').textContent = `${s.breathsPerMin.toFixed(0)}/분`;
  if (modal.hidden) return;
  const e = s.eff;
  $('#crew-rows').innerHTML = [
    ['심박 (추정)', `${s.heartBpm.toFixed(0)} bpm`],
    ['느끼는 온도', `${f1(e.tempC)}°C`],
    ['습구온도', `${f1(s.wetBulbC)}°C`],
    ['숨 쉬는 공기', `O₂ ${f1(e.o2Pct)}% · ${f1(e.pressureKPa)} kPa`],
  ].map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
  $('#crew-bars').innerHTML = SEVERITY.map(([k, n]) =>
    `<li><span>${n}</span><span class="bar" data-lv="${s.level[k]}"><i style="width:${(s.sev[k] * 100).toFixed(0)}%"></i></span><em data-lv="${s.level[k]}">${LEVEL_NAMES[s.level[k]]}</em></li>`).join('');
}
setInterval(renderDetails, 200);

// main.js 가 지점을 바꿀 때 부른다 (null = 지점을 아직 안 고른 상태)
export function setCrewSite(id) {
  const range = id ? hud.sites[id]?.temperature : null;
  siteTempC = range ? (range[0] + range[1]) / 2 : null;
}
// main.js 가 결정할 때마다 부른다: 지금까지 결정한 선지 stats 의 합 (null = 산소 방식을 아직 결정하지 않아 바깥 공기)
export function setCrewStats(stats) { decidedStats = stats; }
// 기온을 직접 넣을 때 (null = 평소 상태)
export function setCrewTemperature(tempC) { siteTempC = Number.isFinite(tempC) ? tempC : null; }
// 개발용: 콘솔에서 window.crew.setEnv({ o2Pct: 10 }) 처럼 환경을 직접 넣어 볼 수 있다
window.crew = { body, panel, setEnv(next) { Object.assign(extra, next); } };
