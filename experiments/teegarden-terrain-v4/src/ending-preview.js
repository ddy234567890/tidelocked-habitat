// 엔딩 미리보기 (2026-12-13 사용자 요청: 개발할 때 5주를 처음부터 하지 않고 엔딩 장면만 바로 확인한다).
// 주소 뒤에 ?ending=menu 를 붙이면 5주차 화면에서 결말 고르기 칸이 뜨고, 고르면 그 결말 엔딩이 바로 재생된다.
//   ?ending=E3 처럼 결말 이름을 바로 넣으면 고르기 없이 재생된다 (E1 생존 실패 ~ E5 안정적 이주, EX 히든 결말).
//   앞 주차 선지는 ?week= 와 같이 단계마다 첫 선지를 고른 것으로 치고, 결말이 나오도록 시작 게이지만 골라 넣는다.
// 평소 게임에는 아무 영향이 없다 (ending= 가 없으면 아무것도 하지 않는다). main.js 는 건드리지 않는다.
import { ENDINGS } from './endingJudge.js';
import { GAUGE_KEYS } from './gauges.js';

const params = new URLSearchParams(window.startParams ?? location.search);
// ?ending=1 ~ 5 (숫자)는 팀원이 만든 소리 확인용 미리보기(src/event-preview.js)가 쓴다 → 여기서는 E1~E5 · EX · menu 만 받는다
const raw = params.get('ending');
const asked = raw && !/^\d+$/.test(raw) ? raw : null;
const CODES = ['E1', 'E2', 'E3', 'E4', 'E5', 'EX'];
const NAMES = { ...Object.fromEntries(Object.entries(ENDINGS).map(([code, e]) => [code, `${e.n} ${e.name}`])), EX: '히든 결말' };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// 5주차 화면 주소로 다시 연다 (엔딩은 한 번 보면 끝나서, 다른 결말은 새로 불러온다)
function urlFor(code) {
  const next = new URLSearchParams(location.search);
  next.set('intro', '0'); next.set('prologue', '0'); next.set('week', '5'); next.set('ending', code);
  return `${location.pathname}?${next}`;
}
if (asked && (params.get('week') !== '5' || params.get('intro') !== '0' || params.get('prologue') !== '0') && window.startParams == null) {
  location.replace(urlFor(asked));
} else if (asked) start();

// 그 결말이 나오는 시작 게이지를 찾는다 (선지·행성마다 판정이 달라 미리 정해 두지 않고 window.ending.story 로 시험한다)
function findStart(code, selection) {
  const tries = [];
  for (let base = 30; base <= 100; base += 2) for (let low = 0; low < GAUGE_KEYS.length; low++) for (const dip of [0, 6, 12, 20]) {
    tries.push(Object.fromEntries(GAUGE_KEYS.map((k, i) => [k, Math.min(100, i === low ? base - dip : base)])));
  }
  const variant = code === 'E4' && params.get('weak');
  return tries.find(start => {
    const result = window.ending.story({ selection, start });
    return result.code === code && (!variant || result.j.weakBy === variant);
  });
}

async function start() {
  // 3D 화면 · 5주차 · 엔딩 준비가 다 될 때까지 기다린다
  for (let i = 0; i < 120 && !(window.ending && window.terrainEnding?.stage && document.querySelector('.p-left .tabs .tab')); i++) await wait(250);
  // 5주차로 건너뛰면 행성에서 현장으로 날아간 뒤 브리핑이 열린다. 열릴 때까지 기다렸다가 닫는다
  for (let i = 0; i < 100 && !document.body.classList.contains('bs-wide'); i++) await wait(200);
  await wait(2600);   // 브리핑 시야가 물러나는 움직임(main.js briefWide 2.4초)이 끝난 뒤
  closeBriefing();
  if (!CODES.includes(asked)) return menu();
  play(asked);
}

// 5주차 브리핑을 닫는다 (브리핑이 엔딩 위를 덮지 않게)
function closeBriefing() {
  const intro = document.getElementById('intro');
  document.dispatchEvent(new CustomEvent('brief:wide-end'));
  if (intro) { intro.hidden = true; intro.classList.remove('bs-window', 'bs-wide', 'leaving'); }
  document.body.classList.remove('bs-hold', 'bs-dim', 'bs-wide');
}

function play(code) {
  closeBriefing();
  if (code === 'E1') return window.ending.show({ preview: true, start: Object.fromEntries(GAUGE_KEYS.map(k => [k, k === 'water' ? 0 : 50])), failed: { key: 'water', week: 3 } });
  if (code === 'EX') {
    if (!window.hiddenSignal) return note('이 행성에는 히든 결말이 없어요');
    window.hiddenSignal.arm();
  }
  const selection = window.ending.selection();   // 화면에서 고른 칸 (엔딩이 읽는 것과 같다)
  const start = findStart(code === 'EX' ? 'E5' : code, selection) ?? (code === 'EX' ? findStart('E4', selection) : null);
  if (!start) return note(`이 선택으로는 「${NAMES[code]}」이 나오는 시작값을 못 찾았어요`);
  window.ending.show({ preview: true, move: selection.arrive ?? (params.get('planet') === 'c' ? 'full' : 'M1'), start, selection });
}

function note(text) {
  const box = panel();
  box.innerHTML = `<p>${text}</p>`;
}
function panel() {
  let box = document.querySelector('.ending-preview');
  if (box) return box;
  const style = document.createElement('style');
  style.textContent = `
.ending-preview{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9500;display:grid;gap:8px;min-width:280px;color:#DCE6FF;background:#03081A;border:1px solid #3D8BFF;padding:18px 22px;box-shadow:0 0 24px rgba(30,110,255,.45)}
.ending-preview p{margin:0 0 6px;font-size:14px;color:#6A8CC8}
.ending-preview button{font:inherit;font-size:16px;text-align:left;color:#DCE6FF;background:#03081A;border:1px solid #1E4FB0;padding:8px 14px;cursor:var(--cur-pointer,pointer)}
.ending-preview button:hover,.ending-preview button:focus-visible{border-color:#8FC1FF;background:#0A1A44;outline:none}`;
  document.head.append(style);
  box = document.createElement('div');
  box.className = 'ending-preview'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '엔딩 미리보기');
  document.body.append(box);
  return box;
}
function menu() {
  const box = panel();
  box.innerHTML = '<p>엔딩 미리보기 · 볼 결말을 고르세요</p>';
  for (const code of CODES) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = `▶ ${NAMES[code]}`;
    button.addEventListener('click', () => { box.remove(); play(code); history.replaceState(null, '', urlFor(code)); });
    box.append(button);
  }
  box.querySelector('button').focus();
}
