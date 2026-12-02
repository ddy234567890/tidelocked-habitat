// 플레이 배경음악 (2026-12-02 사용자 요청, 사운드 담당).
// 곡: public/web/bgm-play.mp3 (팀이 ChatGPT로 만든 「Tidelocked Orbital Pulse」, 2분). 출처는 ASSETS.md.
// 언제 나오나: 행성 이동(초공간 도약)이 끝나고 도착 브리핑이 뜰 때(brief:planet) 서서히 커지고,
//   1~5주차 선택 내내 끊김 없이 반복한다. 엔딩이 시작되면(body.ending-mode) 서서히 줄어 멈춘다.
//   ?intro=0 으로 브리핑을 건너뛰면 처음 클릭하거나 키를 누를 때 시작한다.
// 소리 끄기: 오른쪽 아래 'BGM' 버튼 또는 M 키. 끈 상태는 이 브라우저에 기억한다.
// 끊김 없는 반복을 위해 Web Audio 로 재생하고, 파일로 열어 불러오지 못하면 <audio> 로 대신한다.
// 브라우저는 사용자가 한 번도 누르지 않은 페이지에서 소리를 막는다: 막히면 다음 클릭·키 입력 때 다시 튼다.

const SRC = 'web/bgm-play.mp3';
const VOLUME = 0.55;      // 곡 자체가 조용한 편(-22 LUFS)이라 효과음이 들어올 자리를 남기고 이 정도
const FADE_IN = 2.5;      // 초
const FADE_OUT = 3;       // 초
const MUTE_KEY = 'tidelocked.bgm.muted';

let muted = false;
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* 저장이 막혀 있으면 켬 */ }

let wanted = false;       // 지금 음악이 나와야 하는 때인가 (도착 ~ 엔딩 전)
let ended = false;        // 엔딩이 시작돼 다시 틀지 않는다
let ctx = null, gain = null, source = null, buffer = null, loading = null;
let fallback = null;      // Web Audio 를 못 쓸 때의 <audio>
let fallbackTimer = 0;

function target() { return wanted && !muted && !document.hidden ? VOLUME : 0; }

async function load() {
  if (loading) return loading;
  loading = (async () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('no web audio');
      const response = await fetch(SRC);
      if (!response.ok) throw new Error('fetch ' + response.status);
      const data = await response.arrayBuffer();
      ctx = new AC();
      gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
      buffer = await ctx.decodeAudioData(data);
    } catch {
      ctx = null; gain = null; buffer = null;
      fallback = new Audio(SRC); fallback.loop = true; fallback.preload = 'auto'; fallback.volume = 0;
    }
  })();
  return loading;
}

/** 지금 상태(wanted · muted · 탭 가림)에 맞게 소리를 키우거나 줄인다 */
async function apply(seconds = FADE_IN) {
  if (!wanted && !source && !fallback) return; // 아직 한 번도 안 틀었다
  await load();
  const to = target();
  if (ctx) {
    if (to > 0 && !source) {
      source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
      source.connect(gain); source.start();
    }
    if (ctx.state === 'suspended' && to > 0) ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(to, now + seconds);
    if (ended && to === 0 && source) {
      const old = source; source = null;
      setTimeout(() => { try { old.stop(); } catch { /* 이미 멈춤 */ } }, seconds * 1000 + 100);
    }
  } else if (fallback) {
    if (to > 0 && fallback.paused) fallback.play().catch(() => {});
    clearInterval(fallbackTimer);
    const from = fallback.volume, start = performance.now();
    fallbackTimer = setInterval(() => {
      const t = Math.min((performance.now() - start) / (seconds * 1000), 1);
      fallback.volume = from + (to - from) * t;
      if (t >= 1) { clearInterval(fallbackTimer); if (to === 0) fallback.pause(); }
    }, 50);
  }
}

function start() {
  if (wanted || ended) return;
  wanted = true; button.hidden = false;
  apply(FADE_IN);
}

// 막혔던 소리는 다음 클릭·키 입력 때 다시 튼다 (사용자 동작 안에서 resume/play 해야 풀린다)
function unlock() {
  if (!wanted || muted) return;
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (fallback && fallback.paused && target() > 0) fallback.play().catch(() => {});
}
addEventListener('pointerdown', unlock, true);
addEventListener('keydown', unlock, true);

// 접속 화면을 마치면(이동 화면 시작) 미리 불러와 도착하자마자 나오게 한다
addEventListener('prologue:done', () => { load(); });

// ── 시작: 행성 이동이 끝나고 도착 브리핑이 뜰 때 ──
document.addEventListener('brief:planet', start);
// 브리핑을 건너뛴 주소(?intro=0)는 처음 누를 때 시작
if (new URLSearchParams(window.startParams ?? location.search).get('intro') === '0') {
  const first = () => { removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true); start(); };
  addEventListener('pointerdown', first, true);
  addEventListener('keydown', first, true);
}

// ── 끝: 엔딩이 시작되면 서서히 줄인다 (ending.js 의 clearScreen 이 body 에 ending-mode 를 붙인다) ──
new MutationObserver(() => {
  if (!ended && document.body.classList.contains('ending-mode')) { ended = true; wanted = false; button.hidden = true; apply(FADE_OUT); }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// 다른 탭으로 가면 잠깐 줄이고, 돌아오면 다시 키운다
document.addEventListener('visibilitychange', () => apply(document.hidden ? 0.4 : 1.2));

// ── 소리 끄기 버튼 · M 키 ──
const button = document.createElement('button');
button.type = 'button'; button.className = 'bgm-toggle'; button.hidden = true;
const show = () => {
  button.textContent = muted ? 'BGM 꺼짐' : 'BGM 켜짐';
  button.setAttribute('aria-pressed', String(!muted));
  button.setAttribute('aria-label', muted ? '배경음악 켜기 (M)' : '배경음악 끄기 (M)');
  button.title = muted ? '배경음악 켜기 (M)' : '배경음악 끄기 (M)';
};
function toggle() {
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* 저장 안 됨 */ }
  show(); apply(0.6);
}
button.addEventListener('click', toggle);
addEventListener('keydown', e => {
  if (!wanted || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  if (e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') { e.preventDefault(); toggle(); }
});
show();
document.body.append(button);

const style = document.createElement('style');
style.textContent = `
.bgm-toggle{position:fixed;right:14px;bottom:12px;z-index:9000;font:inherit;font-size:12px;letter-spacing:.08em;color:#6A8CC8;background:rgba(3,8,26,.72);border:1px solid #1E4FB0;padding:4px 10px;cursor:var(--cur-pointer,pointer);opacity:.75}
.bgm-toggle:hover,.bgm-toggle:focus-visible{opacity:1;color:#DCE6FF;border-color:#3D8BFF;outline:none;text-shadow:0 0 6px rgba(143,193,255,.7)}
.bgm-toggle::before{content:"";display:inline-block;width:6px;height:6px;margin-right:7px;vertical-align:1px;border-radius:50%;background:#8FC1FF;box-shadow:0 0 6px rgba(30,110,255,.9)}
.bgm-toggle[aria-pressed="false"]::before{background:none;box-shadow:0 0 0 1px currentColor}
.bgm-toggle[hidden]{display:none}`;
document.head.append(style);

// 확인용: 콘솔에서 bgm.start() / bgm.toggle()
window.bgm = { start, toggle, get playing() { return wanted && !muted; }, get level() { return ctx ? ctx.state + ' ' + gain.gain.value.toFixed(2) : fallback ? 'audio ' + fallback.volume.toFixed(2) : 'not loaded'; } };
