// 배경음악 (2026-12-02 사용자 요청, 사운드 담당). 곡은 모두 팀이 ChatGPT로 만들었다 (ASSETS.md).
//  ① 접속 곡 public/web/bgm-access.mp3 「Tidelocked Terminator Drift」 (2분 11초)
//     프롤로그 영상이 끝나고 접속 화면(로그인 → 우주 탐사 → 행성 선택)이 열릴 때부터 행성 이동(초공간 도약)까지.
//     (?prologue=0 으로 새로 불러온 경우엔 이동 화면이 시작될 때부터)
//  ② 플레이 곡 public/web/bgm-play.mp3 「Tidelocked Orbital Pulse」 (2분)
//     이동이 끝나고 도착 브리핑이 뜰 때(brief:planet) ①은 1.2초 만에 완전히 멈추고, ②가 이어서 1~5주차 내내.
//     엔딩이 시작되면(body.ending-mode) 서서히 줄어 멈춘다.
//   ?intro=0 으로 브리핑을 건너뛰면 처음 클릭하거나 키를 누를 때 ②를 시작한다.
// 소리 끄기: 오른쪽 아래 'BGM' 버튼 또는 M 키. 끈 상태는 이 탭에서만 기억한다.
// 끊김 없는 반복을 위해 Web Audio 로 재생하고, 파일로 열어 불러오지 못하면 <audio> 로 대신한다.
// 브라우저는 사용자가 한 번도 누르지 않은 페이지에서 소리를 막는다: 막히면 다음 클릭·키 입력 때 다시 튼다.

const MUTE_KEY = 'tidelocked.bgm.muted';
// 볼륨: 두 곡 크기가 달라(접속 곡 -12 LUFS, 플레이 곡 -22 LUFS) 귀에 비슷하게 들리도록 맞춘 값
const TRACKS = {
  access: { src: 'web/bgm-access.mp3', volume: 0.2 },
  play: { src: 'web/bgm-play.mp3', volume: 0.55 },
  // ③ 좋은 소식(긍정 돌발 상황) 곡 「Tidelocked Positive Impact 20s」 (2026-12-05 사용자 요청). 원본이 커서(-14 LUFS) 0.22 로 플레이 곡과 비슷하게(약 -27)
  good: { src: 'web/bgm-event-good.mp3', volume: 0.22 },
  // ④ 나쁜 사건 곡 「Tidelocked Negative Impact 20s」 (2026-12-05 사용자 요청). 원본 -16 LUFS → 0.28 로 플레이 곡과 비슷하게(약 -27)
  bad: { src: 'web/bgm-event-bad.mp3', volume: 0.28 },
  // ⑤ 엔딩 곡 (2026-12-12 사용자 요청). 결말 번호(E1~E5)마다 하나씩, 한 번만 튼다(반복 없음)
  //    E1 생존 실패 「Ending V2 01 Last Breath」 (1분). 원본 -12 LUFS → 0.2 로 약 -26 (플레이 곡보다 조금 또렷하게)
  E1: { src: 'web/bgm-ending-1.mp3', volume: 0.2, loop: false },
  //    볼륨은 다섯 곡 모두 약 -26 LUFS 로 맞춤 (원본 크기가 서로 달라 값이 다르다)
  //    E2 수용 준비 미달 「Ending V2 02 Departing Orbit」 (원본 -11.2) · E3 시한부 정착 「Ending V2 03 Borrowed Time」 (-16.8)
  //    E4 취약한 정착 「Ending V2 04 Fragile Habitat」 (-14.3) · E5 안정적 이주 「Ending V2 05 First Village」 (-12.5). 모두 1분
  E2: { src: 'web/bgm-ending-2.mp3', volume: 0.18, loop: false },
  E3: { src: 'web/bgm-ending-3.mp3', volume: 0.35, loop: false },
  E4: { src: 'web/bgm-ending-4.mp3', volume: 0.26, loop: false },
  E5: { src: 'web/bgm-ending-5.mp3', volume: 0.21, loop: false },
  //    EX 히든 결말 「Hidden Ending The Extra Name」 (2026-12-15 사용자 요청, 1분). 원본 -14.1 → 0.25 로 다른 엔딩 곡과 같은 약 -26
  EX: { src: 'web/bgm-ending-hidden.mp3', volume: 0.25, loop: false },
};
// 엔딩 곡을 준비한 뒤 기존 곡과 겹쳐 전환한다.
const ENDING_IN = 2;
// 돌발 상황 곡(좋은 소식 ③ · 나쁜 사건 ④): 사건 카드가 뜰 때 플레이 곡을 빨리 줄이고(EVENT_IN) 사건 곡을 처음부터 튼다.
// 대응을 고르면 사건 곡은 서서히 줄고 플레이 곡이 서서히 돌아온다(EVENT_BACK). 플레이 곡은 멈추지 않고 소리만 줄여 두어 하던 자리에서 이어진다.
// 제한 시간이 있든 없든 대응을 고를 때(시간 초과 포함)까지만. 곡이 20초라 제한 시간과 맞지만, 카드를 오래 두면(기록장을 보는 동안 등) 끊기지 않게 반복한다.
const EVENT_IN = 0.8, EVENT_BACK = 3;
const FADE_IN = 2.5, FADE_OUT = 3; // 초
const ACCESS_OUT = 1.2, PLAY_DELAY = 0.8; // 도착 브리핑: 접속 곡 1.2초에 꺼짐, 플레이 곡은 0.8초 뒤부터 커짐

let muted = false;
// 끈 상태는 이 탭에서만 기억한다 (2026-12-02: 예전처럼 브라우저에 계속 남기면, 한 번 꺼 둔 뒤 다시 들어와도 소리가 안 나 고장처럼 보였다)
try { localStorage.removeItem(MUTE_KEY); muted = sessionStorage.getItem(MUTE_KEY) === '1'; } catch { /* 저장이 막혀 있으면 켬 */ }

let ctx = null;
function context() {
  if (ctx !== null) return ctx;
  try { const AC = window.AudioContext || window.webkitAudioContext; ctx = AC ? new AC() : false; } catch { ctx = false; }
  return ctx;
}

/** 곡 하나: 불러오기 · 반복 재생 · 서서히 키우고 줄이기.
 *  2026-12-02 수정: Safari 에서 접속 곡이 플레이 곡과 겹쳐 계속 들렸다 → 소리 크기를 브라우저 예약 기능(automation)에 맡기지 않고
 *  직접 조금씩 바꾸고, 곡이 끝나면(kill) 재생을 멈추고 연결을 끊어 다시는 소리가 나지 않게 한다 */
const decoded = {}; // 같은 곡을 여러 번 틀 때(돌발 상황 곡) 다시 받지 않게 풀어 둔 소리를 모아 둔다
function makeTrack({ src, volume, loop = true }) {
  let wanted = false, dead = false, held = false, gain = null, source = null, buffer = null, loading = null, fallback = null, timer = 0, current = 0;
  const load = () => loading ??= (async () => {
    try {
      const ac = context();
      if (!ac) throw new Error('no web audio');
      buffer = await (decoded[src] ??= fetch(src).then(response => {
        if (!response.ok) throw new Error('fetch ' + response.status);
        return response.arrayBuffer();
      }).then(data => ac.decodeAudioData(data)).catch(error => { delete decoded[src]; throw error; }));
      gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination);
    } catch {
      buffer = null; gain = null;
      fallback = new Audio(src); fallback.loop = loop; fallback.preload = 'auto'; fallback.volume = 0;
    }
  })();
  const level = () => wanted && !dead && !held && !muted && !document.hidden ? volume : 0;
  const set = v => { current = v; if (gain) gain.gain.value = v; if (fallback) fallback.volume = Math.max(0, Math.min(1, v)); };
  /** 완전히 끝낸다: 소리 0, 재생 멈춤, 연결 끊기. 다시 틀지 않는다 */
  function kill() {
    dead = true; wanted = false; clearInterval(timer); set(0);
    if (source) { try { source.stop(); } catch { /* 이미 멈춤 */ } try { source.disconnect(); } catch { /* 이미 끊김 */ } source = null; }
    if (fallback) { try { fallback.pause(); } catch { /* 이미 멈춤 */ } }
  }
  async function apply(seconds) {
    if (dead || (!wanted && !source && !fallback)) return; // 끝났거나 한 번도 안 틀었다
    await load();
    if (dead) return;
    const to = level();
    if (gain && to > 0 && !source) {
      source = ctx.createBufferSource(); source.buffer = buffer; source.loop = loop;
      source.connect(gain); source.start();
    }
    if (gain && to > 0 && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    if (fallback && to > 0 && fallback.paused) fallback.play().catch(() => {});
    clearInterval(timer);
    const from = current, begin = performance.now();
    const step = () => {
      const t = seconds > 0 ? Math.min((performance.now() - begin) / (seconds * 1000), 1) : 1;
      set(from + (to - from) * t);
      if (t >= 1) {
        clearInterval(timer);
        if (!wanted) kill();                          // 이 곡의 차례가 끝났다
        else if (to === 0 && fallback) fallback.pause(); // 잠깐 끔 (소리 끄기 · 다른 탭)
      }
    };
    timer = setInterval(step, 40); step();
  }
  return {
    load, kill,
    start(seconds = FADE_IN) { if (wanted || dead) return; wanted = true; apply(seconds); },
    stop(seconds = FADE_OUT) { if (dead) return; wanted = false; if (!source && !fallback) { kill(); return; } apply(seconds); },
    /** 잠깐 소리만 줄여 두기 (곡은 계속 흐른다): 돌발 상황 곡이 나오는 동안 */
    hold(on, seconds) { if (held === on) return; held = on; apply(seconds); },
    apply,
    unlock() { if (wanted && !dead && !muted && fallback?.paused) fallback.play().catch(() => {}); },
    get level() { return dead ? 'stopped' : gain ? ctx.state + ' ' + gain.gain.value.toFixed(2) : fallback ? 'audio ' + fallback.volume.toFixed(2) : 'not loaded'; },
  };
}

const access = makeTrack(TRACKS.access), play = makeTrack(TRACKS.play);
let stage = 'before'; // before → access → play → ended (앞으로만 간다)

function toAccess() {
  if (stage !== 'before') return;
  stage = 'access'; button.hidden = false;
  access.start();
  play.load(); // 도착하자마자 이어받을 수 있게 미리 불러 둔다
}
function toPlay() {
  if (stage === 'play' || stage === 'ended') return;
  stage = 'play'; button.hidden = false;
  // 접속 곡은 빨리 줄여 끝내고, 플레이 곡은 조금 늦게 커지게 해 두 곡이 겹치는 시간을 줄인다
  access.stop(ACCESS_OUT);
  setTimeout(access.kill, ACCESS_OUT * 1000 + 300); // 어떤 경우에도 여기서 접속 곡은 완전히 멈춘다
  setTimeout(() => { if (stage === 'play') play.start(FADE_IN); }, PLAY_DELAY * 1000);
  setTimeout(() => { makeTrack(TRACKS.good).load(); makeTrack(TRACKS.bad).load(); }, 8000); // 사건 곡을 미리 받아 풀어 둔다 (사건이 뜨자마자 나오게)
}
// ── 돌발 상황 곡 (events.js 가 bgm.eventStart(종류) · bgm.eventEnd() 를 부른다) ──
let eventTrack = null;
function eventStart(kind) {
  const info = TRACKS[kind];
  if (!info || stage !== 'play' || eventTrack) return;
  play.hold(true, EVENT_IN);
  eventTrack = makeTrack(info);
  eventTrack.start(EVENT_IN);
}
function eventEnd() {
  if (!eventTrack) return;
  eventTrack.stop(EVENT_BACK); eventTrack = null;
  if (stage === 'play') play.hold(false, EVENT_BACK);
}
function toEnding() {
  if (stage === 'ended') return;
  stage = 'ended'; button.hidden = true;
  access.kill();
  if (endingCode) startEndingTrack();
  else fadeGameplay();
}
// 경보·복구·신호음과 결과 화면의 순환기 소리는 동일한 음소거 설정을 따른다.
let soundBus, roomTone;
function syncBus() {
  if (soundBus) soundBus.gain.setTargetAtTime(muted || document.hidden ? 0 : 1, ctx.currentTime, .03);
}
function output() {
  if (!ctx || ctx.state === 'closed') return null;
  if (!soundBus) {
    soundBus = ctx.createGain();
    soundBus.connect(ctx.destination);
    soundBus.gain.value = muted || document.hidden ? 0 : 1;
  }
  return soundBus;
}
function cue(name, step) {
  const tones = {
    shock: [245, 164], shockSmall: [245, 196], restore: [330, 495],
    landing: [294, 370, 440], 'hx-pulse': [94, 94, 141], 'hx-count': [141, 94],
    'hx-stars': [188, 282, 141], 'hx-end': [94, 47]
  }[name];
  if (!tones || muted || document.hidden || !output()) return;
  tones.forEach((frequency, i) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    const t = ctx.currentTime + i * .26;
    osc.frequency.value = frequency * (step === 'heat' ? .75 : step === 'source' ? 1.25 : 1);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.045, t + .04);
    gain.gain.exponentialRampToValueAtTime(.0001, t + .5);
    osc.connect(gain).connect(soundBus);
    osc.start(t);
    osc.stop(t + .52);
  });
}
function ambience() {
  if (roomTone || !output()) return;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  filter.frequency.value = endingCode === 'EX' ? 155 : 370;
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(.085, ctx.currentTime, 1.6);
  roomTone = ctx.createBufferSource();
  roomTone.buffer = noise;
  roomTone.loop = true;
  roomTone.connect(filter).connect(gain).connect(soundBus);
  roomTone.start();
}
document.addEventListener('visibilitychange', syncBus);
function fadeGameplay() {
  play.stop(FADE_OUT);
  eventTrack?.stop(FADE_OUT);
  eventTrack = null;
}
let endingCode = null, endingTrack = null;
function ending(code) {
  if (endingCode) return;
  endingCode = code;
  if (stage === 'ended') startEndingTrack();
}
async function startEndingTrack() {
  if (endingTrack) return;
  // 결말마다 전용 곡 (EX 히든 결말도 2026-12-15 부터 전용 곡). 모르는 결말 번호면 Last Breath
  const info = TRACKS[endingCode] ?? TRACKS.E1;
  endingTrack = makeTrack(info);
  button.hidden = false;
  await endingTrack.load();
  ctx?.addEventListener?.('statechange', show);
  show();
  endingTrack.start(ENDING_IN);
  fadeGameplay();
}

// 막혔던 소리는 다음 클릭·키 입력 때 다시 튼다 (사용자 동작 안에서 resume/play 해야 풀린다)
// 2026-12-02 수정: Safari 는 pointerdown 을 '사용자 동작'으로 치지 않아 소리가 계속 막혀 있었다 →
//   Safari 가 인정하는 click·mousedown·touchend·keydown 에서도 풀고, BGM 을 꺼 둔 상태나 프롤로그 중에도 소리 장치(효과음용)는 늘 풀어 둔다
function unlock(event) {
  // 재생 버튼 자체는 click에서 처리한다. pointerdown에서 먼저 재개하면 click이 다시 음소거한다.
  if (event?.target?.closest?.('.bgm-toggle')) return;
  if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
  if (muted || stage === 'before' || (stage === 'ended' && !endingTrack)) return;
  access.unlock(); play.unlock(); eventTrack?.unlock(); endingTrack?.unlock();
}
const UNLOCK_EVENTS = ['pointerdown', 'mousedown', 'touchend', 'click', 'keydown'];
function listenFor(win) { for (const type of UNLOCK_EVENTS) win.addEventListener(type, unlock, true); }
listenFor(window);

// ── ① 접속 곡: 접속 화면이 열릴 때 (prologue.js 가 prologue:access 를 보낸다) ──
//    접속 화면은 iframe 이라 그 안의 클릭은 바깥에 오지 않는다 → 안쪽에도 귀를 단다
window.addEventListener('prologue:access', e => {
  try { if (e.detail?.frame?.contentWindow) listenFor(e.detail.frame.contentWindow); } catch { /* 다른 주소면 못 단다 */ }
  toAccess();
});
// 접속 화면 없이 바로 이동 화면부터면 그때 시작 (intro.js 가 brief:travel 을 보낸다)
document.addEventListener('brief:travel', toAccess);
// ── ② 플레이 곡: 이동이 끝나고 도착 브리핑이 뜰 때 ──
document.addEventListener('brief:planet', toPlay);
// 브리핑을 건너뛴 주소(?intro=0)는 처음 누를 때 시작
if (new URLSearchParams(window.startParams ?? location.search).get('intro') === '0') {
  const first = () => { removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true); toPlay(); };
  addEventListener('pointerdown', first, true);
  addEventListener('keydown', first, true);
}
// ── 끝: 엔딩이 시작되면 (ending.js 의 clearScreen 이 body 에 ending-mode 를 붙인다) ──
new MutationObserver(() => { if (document.body.classList.contains('ending-mode')) toEnding(); })
  .observe(document.body, { attributes: true, attributeFilter: ['class'] });

// 다른 탭으로 가면 잠깐 줄이고, 돌아오면 다시 키운다
document.addEventListener('visibilitychange', () => { const s = document.hidden ? 0.4 : 1.2; access.apply(s); play.apply(s); eventTrack?.apply(s); endingTrack?.apply(s); });

// ── 소리 끄기 버튼 · M 키 ──
const button = document.createElement('button');
button.type = 'button'; button.className = 'bgm-toggle'; button.hidden = true;
const needsGesture = () => endingTrack && !muted && (ctx?.state === 'suspended' || ctx?.state === 'interrupted');
const show = () => {
  if (needsGesture()) {
    button.textContent = '▶ BGM 재생';
    button.setAttribute('aria-pressed', 'false');
    button.title = '배경음악 재생 (M)';
    button.setAttribute('aria-label', button.title);
    return;
  }
  button.textContent = muted ? 'BGM 꺼짐' : 'BGM 켜짐';
  button.setAttribute('aria-pressed', String(!muted));
  button.setAttribute('aria-label', muted ? '배경음악 켜기 (M)' : '배경음악 끄기 (M)');
  button.title = muted ? '배경음악 켜기 (M)' : '배경음악 끄기 (M)';
};
function toggle() {
  if (needsGesture()) { unlock(); return; }
  muted = !muted;
  syncBus();
  try { sessionStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* 저장 안 됨 */ }
  show(); access.apply(0.6); play.apply(0.6); eventTrack?.apply(0.6); endingTrack?.apply(0.6);
}
button.addEventListener('click', toggle);
addEventListener('keydown', e => {
  if (stage === 'before' || (stage === 'ended' && !endingTrack) || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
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

// ── 효과음 (2026-12-02 사용자 요청) ──
// 선택지 육각형 버튼과 확정 버튼을 마우스로 눌렀을 때만: public/web/sfx-confirm.mp3 「Holo Confirm True Echo Subtle」 (hexBoard.js 가 sfx.confirm() 을 부른다)
// 그 밖의 버튼 클릭(접속 화면 안까지)은 public/web/sfx-ping.mp3 「Tidelocked 02 Holo Ping」 (2026-12-02 요청).
//   2026-12-03 사용자 요청: 빈 곳 · 글자 · 배경을 누른 건 소리 없음. 실제로 누를 수 있는 버튼 · 탭 · 표시를 눌렀을 때만 (pressable).
//   같은 클릭에서 확인음이 났으면 ping 은 내지 않는다. 끌어서 돌리기(드래그)는 클릭이 아니라 소리 없음.
// BGM 끄기와는 따로 늘 켜져 있다. 바로 나도록 미리 불러 둔다
// 볼륨 0.25 (2026-12-02 조절): 0.6 은 배경음악보다 훨씬 컸다. 효과음 원본이 -14 LUFS 로 커서, 배경음악(약 -27)보다 살짝만 들리게 맞춤
// ping 0.35: 그 밖의 모든 클릭. 자주 나는 소리라 확인음보다 조금 작게 (짧은 소리 기준 확인음 약 -22, ping 약 -28 LUFS)
const SFX = {
  confirm: { src: 'web/sfx-confirm.mp3', volume: 0.25, rate: 0.7 }, // rate: 재생 빠르기 = 높낮이. 2026-12-04 사용자 요청으로 낮게 (약 6음 아래)
  ping: { src: 'web/sfx-ping.mp3', volume: 0.35 },
  type: { src: 'web/sfx-type.mp3', volume: 0.8 },
  wind: { src: 'web/sfx-wind.mp3', volume: 0.085 }, // 탐사 화면 이동 '슈욱' (아래 whoosh)
  // 행성을 확정하고 본편으로 넘어가는 초공간 도약 (2026-12-05 사용자 요청, 팀이 ChatGPT로 만든 「Planet Warp Vortex」 3초).
  // 원본이 커서(짧은 소리 기준 약 -11 LUFS) 0.22 로 약 -24 LUFS: 큰 장면이라 ping 보다는 크게, 배경음악과 비슷하거나 살짝 위.
  // 0.9배로 조금 늘려(약 3.4초) 힘 모음 → 도약 섬광 → 터널이 느려지기 시작할 때(약 3.7초)까지 이어지게 한다. intro.js 의 startTravel 이 부른다
  warp: { src: 'web/sfx-warp.mp3', volume: 0.22, rate: 0.9 },
  // 2026-12-04 사용자 요청: 육각형 선택지를 누를 땐 확인음 대신 차분한 '달칵' (코드로 한 번 만들어 둔 파일, 외부 음원 아님)
  select: { src: 'web/sfx-select.wav', volume: 0.4, rate: 0.7 },
};
const sfxBuffers = {}, sfxAudio = {};
for (const [name, { src }] of Object.entries(SFX)) {
  fetch(src).then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); })
    .then(data => { const ac = context(); if (!ac) throw new Error(); return ac.decodeAudioData(data); })
    .then(buffer => { sfxBuffers[name] = buffer; })
    .catch(() => { sfxAudio[name] = new Audio(src); sfxAudio[name].preload = 'auto'; });
}
function playSfx(name, { rate = 1, gain = 1 } = {}) {
  const volume = SFX[name].volume * gain;
  rate *= SFX[name].rate ?? 1;
  const ac = context(), buffer = sfxBuffers[name];
  if (ac && buffer) {
    if (ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});
    const node = ac.createBufferSource(), level = ac.createGain();
    node.buffer = buffer; node.playbackRate.value = rate; level.gain.value = volume;
    node.connect(level); level.connect(ac.destination); node.start();
    node.onended = () => { node.disconnect(); level.disconnect(); };
  } else {
    const audio = (sfxAudio[name] ?? new Audio(SFX[name].src)).cloneNode();
    audio.volume = volume; audio.preservesPitch = false; audio.playbackRate = rate; audio.play().catch(() => {});
  }
}
// ── 타자 소리 (2026-12-02 요청): 접속 화면 이름 칸(#nick)에서 키를 하나 칠 때마다 한 번 ──
// 한글은 자모 하나가 키 하나라 '홍길동' = ㅎㅗㅇㄱㅣㄹㄷㅗㅇ = 9번. 글자 조합(IME) 중에도 keydown 은 키마다 한 번 온다.
// 소리: public/web/sfx-type.mp3 「Keyboard Single Click Fixed」 (팀이 ChatGPT로 만든 음원, 2026-12-02 교체. 전엔 코드로 만든 소리).
// 크기 0.8: 짧은 소리 기준 약 -31 LUFS 로 ping 보다 조금 작게. 키마다 높낮이·크기를 조금씩 달리해 실제 타자처럼 들리게 한다
function typeKey(level = 1) { playSfx('type', { rate: 0.94 + Math.random() * 0.12, gain: (0.9 + Math.random() * 0.1) * level }); }
// ── 글자가 저절로 찍히는 연출의 타자 소리 (2026-12-04 사용자 요청) ──
// 접속 화면 안내 줄 · 접속 승인 뒤 영어 줄 · 지구 자막 · ORI 첫마디가 한 글자 찍힐 때마다 부른다 (sfx.tick(글자)).
// 빈칸은 소리 없음. 글자가 아주 빨리 찍혀도(18ms) 소리가 겹쳐 '지이익' 되지 않게 50~80ms 에 한 번만 → 타닥타닥 · 뜨르륵.
// 사람이 직접 친 소리보다 조금 작게 (0.7)
let lastTick = -1;
function typeTick(char) {
  if (char !== undefined && !String(char).trim()) return;
  const now = performance.now();
  if (now - lastTick < 50 + Math.random() * 30) return;
  lastTick = now;
  typeKey(0.7);
}
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', 'HangulMode', 'HanjaMode', 'Hangul', 'Hanja', 'Lang1', 'Lang2']);
function listenTyping(win) {
  let last = { code: '', at: -1 };
  win.addEventListener('keydown', e => {
    if (!e.isTrusted || e.repeat || e.target?.id !== 'nick') return; // 이름 칸에서만, 꾹 누르고 있을 땐 한 번만
    if (MODIFIERS.has(e.key) || MODIFIERS.has(e.code)) return;      // Shift·한영 키 같은 보조 키는 소리 없음
    const now = performance.now();
    if (e.code && e.code === last.code && now - last.at < 25) return; // 브라우저가 한 키에 두 번 보내는 경우(Safari 한글 조합) 막기
    last = { code: e.code, at: now };
    typeKey();
  }, true);
}
window.addEventListener('prologue:access', e => { try { if (e.detail?.frame?.contentWindow) listenTyping(e.detail.frame.contentWindow); } catch { /* 다른 주소면 못 단다 */ } });

// ── 접속 승인음 (2026-12-05 사용자 요청): 'ACCESS GRANTED' 줄이 찍히기 시작할 때 '띠로롱' ──
// 외부 음원 없이 코드로 만든다: 위로 올라가는 세 음(미 · 솔# · 시, E 장화음) + 맨 위 음을 한 옥타브 위에서 살짝 겹쳐 반짝임.
// 맑은 사인파에 삼각파를 조금 섞고, 음마다 빠르게 켜졌다 0.5초쯤에 걸쳐 사라진다. 크기는 ping 과 비슷하게
// 게스트 승인음 끝에 접속 곡의 시(B)를 한 번만 낮게 남긴다.
function guestEcho(ac, start) {
  const env = ac.createGain();
  env.gain.setValueAtTime(0, start);
  env.connect(ac.destination);
  for (const [at, level] of [[.12,.051],[.23,.045],[.27,.012],[.32,.034],[.52,.019],[1.12,0]]) {
    env.gain.linearRampToValueAtTime(level, start + at);
  }
  for (const [hz, volume] of [[61.735,1],[123.47,.46],[246.94,.12]]) {
    const osc = ac.createOscillator(), mix = ac.createGain();
    osc.frequency.value = hz;
    osc.detune.setValueAtTime(0,start+.21);
    osc.detune.linearRampToValueAtTime(-36,start+.27);
    osc.detune.linearRampToValueAtTime(0,start+.39);
    mix.gain.value = volume;
    osc.connect(mix).connect(env);
    osc.start(start); osc.stop(start+1.14);
    osc.onended = () => { osc.disconnect(); mix.disconnect(); };
  }
}
let guestEchoPlayed = false;
function accessGranted(guest = false, volume = 1) {
  const ac = context();
  if (!ac) return;
  if (ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});
  const t0 = ac.currentTime + 0.02, out = ac.createGain();
  if (guest && !guestEchoPlayed) {
    guestEchoPlayed = true;
    guestEcho(ac, t0 + .19);
  }
  out.gain.value = 0.16 * volume; out.connect(ac.destination);
  // 2026-12-05 사용자: 더 울렸으면 → 음을 길게(1.4초) 남기고, 메아리(0.17초 간격, 점점 작게)를 뒤에 겹친다
  const echo = ac.createDelay(1), back = ac.createGain(), wet = ac.createGain();
  echo.delayTime.value = 0.17; back.gain.value = 0.45; wet.gain.value = 0.5;
  out.connect(echo); echo.connect(back); back.connect(echo); echo.connect(wet); wet.connect(ac.destination);
  const NOTES = [[1318.5, 0], [1661.2, 0.09], [1975.5, 0.18], [3951.1, 0.18]]; // E6 · G#6 · B6 (+ B7 반짝임)
  NOTES.forEach(([freq, at], i) => {
    const start = t0 + at, len = i === 3 ? 0.8 : 1.4, peak = i === 3 ? 0.18 : 1;
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + len);
    env.connect(out);
    for (const [type, level] of [['sine', 1], ['triangle', 0.25]]) {
      const osc = ac.createOscillator(), mix = ac.createGain();
      osc.type = type; osc.frequency.value = freq; mix.gain.value = level;
      osc.connect(mix); mix.connect(env);
      osc.start(start); osc.stop(start + len + 0.05);
      osc.onended = () => { osc.disconnect(); mix.disconnect(); };
    }
  });
  setTimeout(() => { out.disconnect(); echo.disconnect(); back.disconnect(); wet.disconnect(); }, 3500);
}

// ── 탐사 화면 이동 '슈욱' (2026-12-05 사용자 요청) ──
// 접속 화면(탐사)에서 시점이 다른 천체로 옮겨 갈 때 · 같은 항성계 행성 사이 · 지구 ↔ 티가든 이동 때 바람 소리.
// 목적지 확정 뒤 본편으로 넘어가는 이동에는 쓰지 않는다. prologue-access.html 이 parent.sfx.whoosh(이동 시간 ms) 를 부른다.
// 소리: public/web/sfx-wind.mp3 「Exploration Wind Smooth New 2s」 (팀이 ChatGPT로 만든 음원, 2초).
// 크기 0.085: 원본이 매우 커서(짧은 소리 기준 약 -8 LUFS) 약 -30 LUFS 로 줄여 ping 보다 조금 작게 (배경을 스치는 느낌).
// 긴 이동(3초 넘게)은 조금 느리게 틀어 길고 낮고 묵직하게 (0.75배 → 약 2.7초)
function whoosh(ms = 1800) {
  const long = ms > 3000;
  playSfx('wind', { rate: (long ? 0.75 : 1) * (0.97 + Math.random() * 0.06), gain: long ? 1.1 : 1 });
}

// ── ORI 전자음 (2026-12-10 사용자 요청): ORI 대사가 한 글자씩 찍힐 때 '삐빅' 하는 가벼운 로봇 소리 ──
// 외부 음원 없이 코드로 만든다: 짧은(45~70ms) 네모파를 부드럽게 깎아(저역 통과) 높낮이가 살짝 오르내리게. 글자마다 높이를 달리해 말하듯.
// 빈칸은 소리 없음, 70~110ms 에 한 번만 (너무 빨리 겹치지 않게). 타자 소리(tick)보다 작게
let lastChirp = -1;
function chirp(char) {
  if (char !== undefined && !String(char).trim()) return;
  const now = performance.now();
  if (now - lastChirp < 70 + Math.random() * 40) return;
  lastChirp = now;
  const ac = context();
  if (!ac) return;
  if (ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});
  const t = ac.currentTime + 0.005, len = 0.045 + Math.random() * 0.025;
  const f = 880 + Math.random() * 620, f2 = f * (Math.random() < 0.5 ? 1.25 : 0.82);
  const osc = ac.createOscillator(), lp = ac.createBiquadFilter(), env = ac.createGain();
  osc.type = 'square'; osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f2, t + len);
  lp.type = 'lowpass'; lp.frequency.value = 2600;
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.035, t + 0.006); env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(lp); lp.connect(env); env.connect(ac.destination);
  osc.start(t); osc.stop(t + len + 0.02);
  osc.onended = () => { osc.disconnect(); lp.disconnect(); env.disconnect(); };
}

let lastConfirm = -1;
window.sfx = { chirp, granted: accessGranted, whoosh, warp: () => playSfx('warp'), confirm: () => { lastConfirm = performance.now(); playSfx('confirm'); },
  select: () => { lastConfirm = performance.now(); playSfx('select'); }, // 같은 클릭에 ping 이 겹치지 않게 lastConfirm 도 적는다
  ping: () => playSfx('ping'), key: () => typeKey(), tick: typeTick };

// 그 밖의 클릭 → ping. 클릭을 먼저(capture) 듣고, 그 클릭 처리가 다 끝난 뒤 확인음이 안 났으면 ping 을 낸다
const DRAG = 6; // px: 이보다 많이 움직였다 뗀 것은 드래그
// 2026-12-02 수정: 예전엔 setTimeout 뒤에 냈는데, Safari 는 그때를 사용자 동작 밖으로 봐서 소리를 막았다 →
//   클릭 시작(capture)에 시각만 적고, 클릭이 다 퍼진 끝(bubble)에서 그 자리에서 바로 낸다
// 누를 수 있는 것: 버튼 · 링크 · 탭 · 버튼 역할을 하는 표시 · 접속 화면의 천체 이름표(.mk span). 꺼진(disabled) 버튼은 빼고.
// 접속 화면에서 3D 행성을 직접 누른 것은 그 화면이 __pressAt 에 시각을 적어 알려 준다 (prologue-access.html)
const PRESSABLE = 'button,a[href],summary,select,input[type="button"],input[type="submit"],input[type="checkbox"],input[type="radio"],[role="button"],[role="tab"],[role="link"],[role="option"],[role="menuitem"],[role="switch"],.mk span';
function pressable(target, win) {
  if (performance.now() - (win.__pressAt ?? -1e9) < 400) return true;
  const el = target?.closest?.(PRESSABLE);
  return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
}
function listenClicks(win) {
  let down = null, clickAt = -1;
  win.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }, true);
  win.addEventListener('click', e => { clickAt = performance.now(); }, true);
  win.addEventListener('click', e => {
    if (!e.isTrusted) return; // 코드가 대신 누른 클릭은 소리 없음
    if (down && e.detail > 0 && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > DRAG) return;
    if (lastConfirm >= clickAt) return; // 이 클릭에서 확인음이 났다
    if (!pressable(e.target, win)) return;   // 2026-12-03: 빈 곳 · 글자 · 화면을 누른 건 소리 없음. 누를 수 있는 버튼만
    playSfx('ping');
  });
}
listenClicks(window);
window.addEventListener('prologue:access', e => { try { if (e.detail?.frame?.contentWindow) listenClicks(e.detail.frame.contentWindow); } catch { /* 다른 주소면 못 단다 */ } });

// 확인용: 콘솔에서 bgm.stage, bgm.level, bgm.toggle()
window.bgm = { cue, ambience, toggle, eventStart, eventEnd, ending, get stage() { return stage; }, get playing() { return stage !== 'before' && (stage !== 'ended' || !!endingTrack) && !muted && !needsGesture(); },
  get level() { return 'access ' + access.level + ' / play ' + play.level + (eventTrack ? ' / event ' + eventTrack.level : '') + (endingTrack ? ' / ending ' + endingTrack.level : ''); } };
