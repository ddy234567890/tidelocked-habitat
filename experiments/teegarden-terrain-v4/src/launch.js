import { canPlay } from './gameAccess.js';
import { mountLaunchBackdrop } from './launchBackdrop.js';
import { holdStart, prologueVideo, videoReady, canDraw3D } from './startGate.js';
import { setGameCovered } from './coverage.js';
import './launch.css';

window.gameLaunched = true; // index.html 의 여는 감시에 '코드가 돌기 시작했다'고 알린다

// 게임 본체. 받다가 끊기면 한 번 더 시도하고, 그래도 안 되면 새로 배포돼 파일 이름이 바뀐 경우일 수 있어 화면을 한 번 새로 불러온다 (index.html bootFail)
const load = () => import('./gameEntry.js');
function start() {
  return load().catch(() => new Promise(resolve => setTimeout(resolve, 1200)).then(load)).catch(error => {
    console.error(error);
    window.bootFail?.();
    throw error;
  });
}
const nextFrames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const NO_3D = '<b>3D 화면을 켤 수 없어요</b>이 브라우저에서 그래픽 가속(WebGL 2)이 꺼져 있어요.<br>'
  + '① 크롬 · 엣지 <i>설정 → 시스템</i>에서 <i>가능한 경우 그래픽 가속 사용</i>을 켜고 브라우저를 다시 시작해 주세요.<br>'
  + '② 그래도 안 되면 크롬 · 엣지를 최신 버전으로 업데이트하거나 다른 브라우저로 열어 주세요.';

// 행성 전환·다시 하기·개발용 미리보기는 접속 절차를 반복하지 않는다.
const params = new URLSearchParams(window.startParams ?? location.search);
const direct = params.get('video') === '0' || params.get('prologue') === '0' || params.get('intro') === '0' || params.has('ending') || params.has('cards');
if (!canPlay()) {
  document.body.hidden = true;
  location.replace(import.meta.env.DEV ? './site/index.html?pc-only' : './home.html?pc-only');
} else {
  const ready3D = canDraw3D();
  if (direct && ready3D) start().catch(() => {});
  else openCheck(ready3D);
}

function openCheck(ready3D) {
  const check = document.getElementById('launch-check'), button = check.querySelector('button');
  check.addEventListener('cancel', event => event.preventDefault());
  const backdrop = mountLaunchBackdrop();
  check.showModal();
  if (!ready3D) {
    check.querySelector('#launch-tech').innerHTML = NO_3D;
    button.textContent = '다시 확인';
    button.onclick = () => location.reload();
    return;
  }
  let ori, video = null;
  const open = holdStart();
  setGameCovered(true); // 이 화면이 덮고 있는 동안 뒤의 3D 화면은 가끔만 그린다
  // ORI 를 먼저 띄우고, 그다음 영상과 게임을 뒤에서 준비한다
  const shown = import('./oriHolo.js').then(({ mountOriHolo }) => new Promise(resolve => {
    if (!check.open) return resolve();
    ori = mountOriHolo(check.querySelector('.launch-ori'), new URL('./models/ori-droid.glb', import.meta.url).href, { groundRings: false, onReady: resolve });
  })).catch(() => {});
  const ready = Promise.race([shown, new Promise(resolve => setTimeout(resolve, 1500))])
    .then(() => { video = prologueVideo(); return nextFrames(); }).then(start).then(nextFrames);
  ready.catch(() => {});
  button.onclick = async () => {
    button.onclick = null;
    const label = button.textContent, slow = setTimeout(() => { button.textContent = '영상과 화면을 준비하는 중…'; button.setAttribute('aria-busy', 'true'); }, 150);
    // 사파리는 누른 순간에 한 번 튼 영상만 나중에 소리와 함께 틀 수 있다 → 틀자마자 멈춰 둔다
    video ??= prologueVideo();
    video.play().catch(() => {}); video.pause();
    try { await ready; await videoReady(video); } catch { clearTimeout(slow); button.textContent = label; return; }
    clearTimeout(slow);
    ori?.dispose();
    check.close();
    check.remove();
    open();
    await nextFrames();
    backdrop.remove();
  };
}
