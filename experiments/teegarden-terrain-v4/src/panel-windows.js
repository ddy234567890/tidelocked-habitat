import { PLANET } from './planets/index.js';
import { planetDiagram } from './planet-data-viz.js';
// 칸의 창 버튼 (PLANET_DATA, CREW_LINK): _ · × 는 칸을 접고 펴고, □ 는 자세한 내용을 큰 창으로 띄운다.
// CREW_LINK 의 큰 창은 crew.js 의 대원 상태 창을 그대로 연다.
// PLANET_DATA 의 수치는 칸(#planet-facts)의 값을 읽고, MEANING 은 그 뜻을 쉬운 말로 적은 것이다.
const $ = selector => document.querySelector(selector);

/** 칸 하나에 접기·펴기 버튼을 건다 */
function collapsible(panel, buttons, name) {
  buttons.forEach(button => button.addEventListener('click', () => {
    const collapsed = !panel.classList.contains('collapsed');
    panel.classList.toggle('collapsed', collapsed);
    buttons.forEach(b => b.setAttribute('aria-expanded', String(!collapsed)));
    buttons[0].setAttribute('aria-label', name + (collapsed ? ' 펴기' : ' 접기'));
  }));
}
collapsible($('.p-right'), [$('#planet-min'), $('#planet-close')], '행성 정보');
collapsible($('.p-crew'), [$('#crew-min'), $('#crew-close-panel')], '대원 상태');
$('#crew-max').addEventListener('click', () => $('#crew-open').click());

// PLANET_DATA 큰 창
const MEANING = PLANET.ui?.meaning ?? {
  '최소질량': '지구 질량(M⊕)의 1.16배 이상이에요. 관측으로는 가장 작은 값만 알 수 있어요.',
  '추정 반지름': '지구 반지름(R⊕)의 약 1.04배예요. 크기는 지구와 거의 같아요.',
  '공전주기': '별을 한 바퀴 도는 시간, 곧 이 행성의 1년이에요.',
  '낮 최고': '늘 별을 향한 낮 쪽에서 가장 더운 기온이에요.',
  '밤 최저': '별 반대편 밤 쪽에서 가장 추운 기온이에요.',
};
const dialog = document.createElement('div');
dialog.className = 'data-modal'; dialog.hidden = true;
dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'data-title');
dialog.innerHTML = `
 <div class="data-card">
  <div class="titlebar"><span id="data-title">${PLANET.ui?.target ?? "TEEGARDEN'S STAR b"} · 행성 정보</span><span class="wbtns"><button type="button" class="wbtn" id="data-close" aria-label="큰 창 닫기">×</button></span></div>
  <div class="data-body pd-body"></div>
 </div>`;
document.body.append(dialog);

// 2026-12-03 사용자 요청: 글 · 설명이 많아 어지럽다 → 가운데 행성 하나, 그 둘레에 짧은 수치 표시만 (planet-data-viz.js).
// 쉬운 설명(MEANING)은 화면에 늘어놓지 않고 화면 읽기 프로그램용 목록으로만 둔다
function fill() {
  const facts = [...$('#planet-facts').querySelectorAll('li')].map(item => [item.querySelector('span').textContent.trim(), item.querySelector('b').textContent.trim()]);
  dialog.querySelector('.pd-body').replaceChildren(planetDiagram(facts, MEANING));
}
let opener = null;
const open = () => { fill(); opener = document.activeElement; dialog.hidden = false; $('#data-close').focus(); };
const close = () => { dialog.hidden = true; opener?.focus?.(); };
$('#planet-max').addEventListener('click', open);
$('#planet-info')?.addEventListener('click', open); // 2026-12-03: 행성 정보 칸 대신 화면 오른쪽 버튼 하나로
// 행성 정보 단추와 현장 화면 버튼들(← 행성으로 · 단면 보기 …)을 한 줄(flex)에 묶는다.
// 따로 자리를 잡으면 버튼 수 · 글자 길이에 따라 겹쳤다 (2026-12-03 사용자 제보) → 한 줄이면 늘 옆으로 비켜 선다
{
  let front = $('#stage-ui');
  if (!front) { front = document.createElement('div'); front.id = 'stage-ui'; document.body.append(front); }
  const tools = document.createElement('div');
  tools.className = 'right-tools';
  front.append(tools);
  const nav = $('#local-nav');
  if (nav) tools.append(nav); // hexBoard.js 가 먼저 옮겨 둔 경우. 나중이면 hexBoard.js 가 이 줄 맨 앞에 넣는다
  if ($('#planet-info')) tools.append($('#planet-info'));
}
$('#data-close').addEventListener('click', close);
dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.hidden) close(); });
