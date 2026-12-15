// 여는 순서 (2026-12-16 최적화, 사용자: 첫 영상이 멈추지 않게 · 어떤 PC 에서도 열리게).
// 전: 「프롤로그 시작」을 누르면 → 게임 전체를 불러오며 동시에 영상을 틀었다 → 준비 계산이 몰려 영상이 몇 초씩 멈췄다.
// 지금: '탐사 전 확인' 화면을 읽는 동안 뒤에서 게임을 준비하고 영상도 미리 받는다 → 누르면 준비가 끝난 상태에서 영상만 튼다.
//   ① launch.js 가 holdStart() 로 문을 닫고 gameEntry.js 를 불러온다
//   ② prologue.js 는 afterStart() 를 기다렸다가 영상을 튼다
//   ③ 얼굴 · 사람 모델처럼 급하지 않은 파일은 whenQuiet() 뒤에 받는다 (영상을 다 받았거나, 영상이 끝났거나, 영상이 없을 때)
let started = Promise.resolve(), openGate = () => {};
/** 문을 닫는다. 돌려주는 함수를 부르면 열린다 */
export function holdStart() { started = new Promise(resolve => { openGate = resolve; }); return () => openGate(); }
export const afterStart = () => started;

let quiet = Promise.resolve(), makeQuiet = () => {};
/** 영상이 인터넷과 컴퓨터를 먼저 쓰게 한다. 다 받거나 영상이 끝나면 allowQuiet() */
function holdQuiet() { quiet = new Promise(resolve => { makeQuiet = resolve; }); }
export const allowQuiet = () => makeQuiet();
export const whenQuiet = () => quiet;

const VIDEO = 'web/prologue.mp4';
let video = null;
/** 프롤로그 영상 (하나만 만든다). 처음 부를 때부터 미리 받기 시작한다 */
export function prologueVideo() {
  if (video) return video;
  holdQuiet();
  video = document.createElement('video');
  video.className = 'pro-video';
  video.preload = 'auto';
  video.playsInline = true;
  video.setAttribute('aria-label', '프롤로그 영상');
  const check = () => { if (ahead(video) >= (video.duration || Infinity) - video.currentTime - 0.5) allowQuiet(); };
  for (const type of ['progress', 'canplaythrough', 'timeupdate']) video.addEventListener(type, check);
  video.addEventListener('error', allowQuiet);
  // 브라우저가 앞부분만 받고 쉬는 동안(suspend)에는 인터넷이 비어 있다 → 나머지 파일을 받아도 된다
  video.addEventListener('suspend', () => { if (ahead(video) > 15) allowQuiet(); });
  video.src = VIDEO;
  video.load();
  return video;
}
/** 지금 자리부터 끊김 없이 받아 둔 길이 (초) */
export function ahead(v) {
  const t = v.currentTime;
  for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t + 0.1 && v.buffered.end(i) >= t) return v.buffered.end(i) - t;
  return 0;
}
/** 틀어도 끊기지 않을 만큼 받을 때까지 (못 받아도 max 밀리초 뒤에는 넘어간다) */
export function videoReady(v, max = 8000) {
  return new Promise(resolve => {
    const ok = () => v.error || v.readyState >= 4 || ahead(v) >= 10;
    if (ok()) return resolve();
    const types = ['canplaythrough', 'progress', 'error'];
    const finish = () => { clearTimeout(timer); types.forEach(t => v.removeEventListener(t, look)); resolve(); };
    const look = () => { if (ok()) finish(); };
    const timer = setTimeout(finish, max);
    types.forEach(t => v.addEventListener(t, look));
  });
}

/** 3D(WebGL 2)를 켤 수 있는 브라우저인가. 확인에 쓴 자리는 바로 돌려준다 */
export function canDraw3D() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch { return false; }
}
