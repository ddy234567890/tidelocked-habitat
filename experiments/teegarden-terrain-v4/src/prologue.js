
// 프롤로그: 영상(public/web/prologue.mp4) → 접속 화면(public/web/prologue-access.html) → 게임.
// 게임을 열면 영상부터 전체 화면으로 튼다. 영상은 63.2초에서 잘라 검은 화면으로 끝난다.
// 영상이 끝나면(또는 「건너뛰기」) 같은 검은 화면에서 접속 화면이 영상 속 전환과 똑같이 열린다:
//   0.2초 암전 → 가운데 가로 띠가 위아래로 벌어지며 0.6초 동안 화면이 열린다 (초당 10장으로 끊어서).
// 소리 있는 영상은 브라우저가 저절로 틀지 못하게 막는 일이 많다. 막히면 「화면을 누르면 시작」을 띄우고, 누르면 처음부터 소리와 함께 튼다.
// 영상 파일을 못 읽으면 영상 없이 바로 접속 화면으로 간다.
//
// 접속 화면은 게임 위에 iframe 으로 띄운다 (로그인 → 행성 선택).
// 영상이 끝나기 조금 전에 ?hold=1 로 미리 불러 두고, 열 때 PrologueLogin.start() 를 부른다.
// 목적지 확정 때 prologue:done { name, planet } 을 보낸다 → 닫고 onDone (로켓 이동 화면 → 1주차 브리핑).
// 이름·행성은 window.prologue 에 남기고, 게임 쪽 window 에도 같은 prologue:done 을 다시 보낸다.
// 고른 행성이 지금 불러온 행성과 다르면 ?planet=…&prologue=0 으로 새로 불러온다. 이름은 이 탭에만 잠깐 남겨(sessionStorage) 이어 쓴다.
// 주소 뒤 ?prologue=0 이면 영상·접속 화면 없이 바로 넘어간다. ?video=0 이면 영상만 건너뛴다.
import { planetSearch } from './planets/index.js';
import { setGameCovered } from './coverage.js';
import { afterStart, allowQuiet, prologueVideo, ahead } from './startGate.js';

const KEY = 'tidelocked.prologue';
const MUTE_KEY = 'tidelocked.prologue.muted';
const ACCESS = 'web/prologue-access.html?hold=1';
const BLACK_MS = 200;   // 영상 속 암전 길이
const OPEN_MS = 600;    // 영상 속 띠가 벌어지는 시간
const OPEN_STEPS = 6;   // 영상은 초당 10장으로 끊겨 움직인다 → 0.6초에 6단계
const PRELOAD_S = 2.5;  // 영상이 이만큼 남으면 접속 화면을 미리 불러 둔다
const STUCK_MS = 10000; // 영상이 이만큼 꼼짝하지 않으면(인터넷 끊김 등) 기다리지 않고 접속 화면으로 넘어간다
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFIRM_MS = 150; // 2026-12-03: '목적지 확정' 문구 화면을 없애 바로 넘어간다 (전엔 1.6초). 그 뒤 접속 화면이 0.5초에 걸쳐 걷히며 이동 화면으로

export function openPrologue(onDone) {
  const params = new URLSearchParams(window.startParams ?? location.search);
  if (params.get('prologue') === '0') {
    try { window.prologue = JSON.parse(sessionStorage.getItem(KEY)) ?? undefined; sessionStorage.removeItem(KEY); } catch { /* 이름 없이 시작 */ }
    return onDone();
  }
  addStyle();
  const stage = document.createElement('div');   // 검은 바탕. 영상이 이 위에서 돌고, 접속 화면은 이 위에서 열린다
  stage.className = 'pro-stage';
  document.body.append(stage);
  setGameCovered(true); // 덮여 있는 동안 뒤의 3D 화면은 가끔만 그린다 (coverage.js)
  const access = makeAccess(onDone, stage);
  if (params.get('video') === '0') return access.reveal();
  prologueVideo();   // 미리 받기 (launch.js 가 이미 시작했으면 그대로)
  afterStart().then(() => playVideo(stage, access)); // '탐사 전 확인'에서 누를 때까지 기다린다
}

function playVideo(stage, access) {
  const video = prologueVideo();
  const bar = document.createElement('div');
  bar.className = 'pro-bar';
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.className = 'pro-sound';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'pro-skip';
  skip.textContent = '건너뛰기 ▸';
  bar.append(sound, skip);
  // 영상이 아직 받아지는 중이면 왼쪽 아래에 '불러오는 중' (중간에 멈칫할 때도 0.4초 넘게 멈추면 다시 보인다)
  const wait_ = document.createElement('div');
  wait_.className = 'pro-wait';
  wait_.innerHTML = '불러오는 중<span>…</span>';
  stage.append(video, bar, wait_);
  let waitT = 0;
  const showWait = on => { clearTimeout(waitT); if (on) waitT = setTimeout(() => wait_.classList.add('on'), 400); else wait_.classList.remove('on'); };
  wait_.classList.add('on');
  video.addEventListener('playing', () => showWait(false));
  video.addEventListener('waiting', () => showWait(true));
  // 소리 켜고 끄기 (M 키도 된다). 고른 값은 이 브라우저에 남긴다
  try { video.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* 저장이 막혀 있으면 소리 켬 */ }
  const showSound = () => {
    sound.textContent = video.muted ? '소리 꺼짐' : '소리 켜짐';
    sound.setAttribute('aria-pressed', String(!video.muted));
    sound.setAttribute('aria-label', video.muted ? '소리 켜기' : '소리 끄기');
  };
  const toggleSound = () => {
    video.muted = !video.muted;
    try { localStorage.setItem(MUTE_KEY, video.muted ? '1' : '0'); } catch { /* 저장 안 됨 */ }
    showSound();
  };
  sound.addEventListener('click', toggleSound);
  video.addEventListener('volumechange', showSound);
  showSound();

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(watch);
    try { video.pause(); video.muted = true; video.removeAttribute('src'); video.load(); } catch { /* 이미 멈춤 */ } // 남은 영상은 더 받지 않는다
    allowQuiet();
    removeEventListener('keydown', onKey, true);
    access.reveal(() => video.remove(), () => bar.remove());
  };
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
    else if ((e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') && !e.repeat) { e.preventDefault(); toggleSound(); }
  };
  addEventListener('keydown', onKey, true);
  skip.addEventListener('click', finish);
  video.addEventListener('ended', finish);
  // 꼼짝 않는 영상을 지켜본다: 받는 양도 재생 자리도 STUCK_MS 동안 그대로면 접속 화면으로. 다른 탭을 보는 동안과 멈춰 둔 동안은 세지 않는다
  let mark = '', since = performance.now();
  const watch = setInterval(() => {
    const now = video.currentTime.toFixed(1) + '/' + ahead(video).toFixed(1);
    if (now !== mark || document.hidden || video.paused) { mark = now; since = performance.now(); }
    else if (performance.now() - since > STUCK_MS) finish();
  }, 500);
  // 절전 · 이어폰 빼기 · 키보드의 멈춤 키로 영상이 멈추면 다시 누를 수 있게 안내를 띄운다 (전엔 멈춘 채로 남았다)
  video.addEventListener('pause', () => setTimeout(() => {
    if (!done && video.paused && !video.ended && video.currentTime > 0.1 && !stage.querySelector('.pro-gate')) askToStart(stage, video, skip, true);
  }, 300));
  video.addEventListener('error', finish);   // 파일이 없으면 영상 없이 접속 화면으로
  video.addEventListener('timeupdate', () => {
    if (video.duration && video.duration - video.currentTime < PRELOAD_S) access.load();
  });

  // 소리를 꺼 둔 사람은 막힐 일이 없으니 바로 튼다
  if (video.error) return finish(); // 미리 받는 동안 이미 실패했다 (위 error 알림은 지나갔다)
  video.play().then(() => skip.focus(), () => { if (video.error) finish(); else if (!done) askToStart(stage, video, skip); });
}

// 소리 있는 자동 재생이 막혔을 때: 한 번 누르면 처음부터 소리와 함께 튼다
function askToStart(stage, video, skip, resume = false) {
  const gate = document.createElement('button');
  gate.type = 'button';
  gate.className = 'pro-gate';
  gate.innerHTML = '<span class="pro-gate-mark">▶</span><span>화면을 누르면 시작</span><small>프롤로그 · 소리 있음</small>';
  if (resume) { gate.querySelector('span:nth-child(2)').textContent = '화면을 누르면 이어서 재생'; gate.style.background = 'rgba(0,0,0,.55)'; }
  stage.append(gate);
  gate.focus();
  gate.addEventListener('click', () => {
    gate.remove();
    if (!resume) video.currentTime = 0;
    video.play().then(() => skip.focus(), () => { video.muted = true; video.play().catch(() => {}); });
  }, { once: true });
}

// 접속 화면 (iframe). load(): 미리 불러 두기, reveal(): 암전에서 열기
function makeAccess(onDone, stage) {
  let frame = null, loaded = null, revealed = false;
  function load() {
    if (frame) return loaded;
    frame = document.createElement('iframe');
    frame.src = ACCESS;
    frame.title = '탐사 접속';
    frame.className = 'pro-access';
    frame.setAttribute('allow', 'autoplay');
    frame.tabIndex = -1;
    loaded = new Promise(resolve => frame.addEventListener('load', () => { wire(frame, onDone); resolve(); }, { once: true }));
    document.body.append(frame);
    return loaded;
  }
  // beforeOpen: 띠가 벌어지기 직전(영상 감추기), afterBlack: 암전에 들어가자마자(버튼 감추기)
  async function reveal(beforeOpen = () => {}, afterBlack = () => {}) {
    if (revealed) return;
    revealed = true;
    afterBlack();
    beforeOpen();               // 영상을 내리면 검은 바탕만 남는다 (영상 끝도 검은 화면이라 이어진다)
    await load();
    window.dispatchEvent(new CustomEvent('prologue:access', { detail: { frame } })); // 접속 곡을 튼다 (bgm.js)
    const inner = frame.contentWindow;
    // 접속 화면은 0.2초 검게 있다가 밝아진다. 그 0.2초를 암전으로 쓰고, 밝아지는 동안 띠가 벌어진다 (영상 속 전환과 같은 순서)
    try { inner.PrologueLogin?.start(); } catch { /* 접속 화면이 다른 판이면 스스로 시작한다 */ }
    await wait(BLACK_MS);
    frame.classList.add(reduced ? 'pro-open-now' : 'pro-open');
    await wait(reduced ? 0 : OPEN_MS + 50);
    stage.remove();
    frame.tabIndex = 0;
    inner.focus();
  }
  return { load, reveal };
}

function wire(frame, onDone) {
  const inner = frame.contentWindow;
  inner.addEventListener('prologue:login', e => { window.prologue = { ...e.detail }; });
  inner.addEventListener('prologue:done', e => {
    window.prologue = { ...e.detail };
    window.dispatchEvent(new CustomEvent('prologue:done', { detail: { ...e.detail } }));
    // 다른 행성: 접속 화면(목적지 확정)을 띄운 채 새로 불러온다. 파일로 연 시안(startParams)은 주소가 없어 그대로 시작한다
    const next = window.startParams == null ? planetSearch(e.detail.planet, location.search) : null;
    if (next) try { sessionStorage.setItem(KEY, JSON.stringify(e.detail)); } catch { /* 저장이 막혀 있으면 이름 없이 */ }
    else setGameCovered(false); // 접속 화면이 걷히기 전에 뒤의 3D 화면을 다시 매 프레임 그린다
    setTimeout(() => {
      if (next) { location.href = location.pathname + next; return; }
      if (reduced) { frame.remove(); onDone(); return; }
      frame.style.transition = 'opacity .5s ease'; frame.style.opacity = '0';
      setTimeout(() => { frame.remove(); onDone(); }, 500);
    }, reduced ? 300 : CONFIRM_MS);
  }, { once: true });
}

const wait = ms => new Promise(r => setTimeout(r, ms));

function addStyle() {
  if (document.getElementById('pro-style')) return;
  const style = document.createElement('style');
  style.id = 'pro-style';
  // 띠: 가운데 6% 높이에서 시작해 위아래로 벌어진다 (영상 속 전환을 잰 값)
  style.textContent = `
.pro-stage{position:fixed;inset:0;z-index:999;background:#000}
.pro-video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;image-rendering:pixelated;image-rendering:crisp-edges}
.pro-bar{position:absolute;right:28px;bottom:24px;z-index:2;display:flex;gap:6px}
.pro-wait{position:absolute;left:32px;bottom:28px;z-index:2;font-size:14px;letter-spacing:.12em;color:#6A8CC8;opacity:0;transition:opacity .3s;pointer-events:none}
.pro-wait.on{opacity:1}.pro-wait span{animation:pro-blink 1.2s steps(2) infinite}
.pro-skip,.pro-sound{font:inherit;font-size:14px;letter-spacing:.08em;color:#6A8CC8;background:none;border:0;padding:6px 10px;cursor:var(--cur-pointer);opacity:.7}
.pro-skip:hover,.pro-skip:focus-visible,.pro-sound:hover,.pro-sound:focus-visible{opacity:1;color:#DCE6FF;outline:none;text-shadow:0 0 6px rgba(143,193,255,.7)}
.pro-sound::before{content:"";display:inline-block;width:6px;height:6px;margin-right:8px;vertical-align:2px;border-radius:50%;background:#8FC1FF;box-shadow:0 0 6px rgba(30,110,255,.9)}
.pro-sound[aria-pressed="false"]::before{background:none;box-shadow:0 0 0 1px currentColor}
.pro-gate{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;
  background:#000;border:0;color:#DCE6FF;font:inherit;font-size:16px;letter-spacing:.12em;cursor:var(--cur-pointer)}
.pro-gate small{font-size:13px;color:#6A8CC8;letter-spacing:.1em}
.pro-gate-mark{font-size:22px;color:#8FC1FF;text-shadow:0 0 10px rgba(61,139,255,.8);animation:pro-blink 1.4s steps(2) infinite}
.pro-gate:focus-visible{outline:none}.pro-gate:focus-visible span{text-shadow:0 0 8px rgba(143,193,255,.8)}
.pro-access{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:1000;background:#000;clip-path:inset(50% 0 50% 0)}
.pro-access.pro-open{animation:pro-open ${OPEN_MS}ms steps(${OPEN_STEPS},start) forwards}
.pro-access.pro-open-now{clip-path:none}
@keyframes pro-open{from{clip-path:inset(47% 0 47% 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes pro-blink{50%{opacity:.25}}
@media not all {.pro-gate-mark{animation:none}}`;
  document.head.append(style);
}
