// 1주차 동행. 게임의 실제 입력과 결과를 관찰하며, 시간이나 배경 클릭으로 진행하지 않는다.
import { PLANET } from './planets/index.js';
import './guide.css';

const $ = selector => document.querySelector(selector);
const cold = PLANET.climate === 'cold';
// 결정하기 전까지 육각형을 몇 번이든 눌러 보며 현장 모습을 견준다 (2026-12-16 사용자 요청). 그동안 현장 화면을 돌려 보거나 단면으로도 볼 수 있다
const choose = (choice, title, say) => ({
  choice, title, say, target: '.hb-body', tried: new Set(),
  allow: `.hb-node.can[data-step="${choice}"], .hb-decide, #canvas-host, #section, #cave-view`,
  todo: '아래 육각형을 마음껏 눌러 보세요. 누를 때마다 현장 모습이 바뀌어요. 결정하기 전까지 몇 번이든 바꿀 수 있어요.',
});
const STEPS = [
  { target: '.p-left', title: '첫 기지를 같이 지어 볼까요?',
    say: '이번 주엔 땅을 고르고 집을 지은 뒤, 숨 쉴 공기를 마련해요. 제가 옆에서 하나씩 안내할게요.',
    todo: '왼쪽의 공기·물·식량·전력을 봐 주세요. 하나라도 0이 되면 탐사가 끝나요.',
    next: '위치 고르기 ▶' },
  choose('location', '어디에 집을 지을까요?', cold
    ? '추위를 막으려면 열을 어디서 얻을지가 중요해요. 후보지마다 쓸 수 있는 열원이 달라요.'
    : '넓은 곳은 짓기 편하지만 그늘이 부족해요. 세 곳의 빛과 온도를 비교해 보세요.'),
  { target: '#canvas-host', person: true, tried: new Set(), allow: '#canvas-host',
    title: '먼저 도착한 대원들이에요', say: '아직 집이 없어서 우주복을 입고 기다리고 있어요. 대원마다 얼굴이 달라요. 누르면 그 사람의 얼굴이 왼쪽 아래에 나와요.',
    todo: '여러 명을 눌러 얼굴을 살펴보세요. 마지막에 누른 대원이 고정되니, 마음에 드는 사람을 고르면 돼요.' },
  { target: '#crew-open', allow: '#crew-open', result: '#crew-modal:not([hidden])', title: '대원의 얼굴을 살펴볼까요?',
    say: () => (window.people?.pinned()?.name ?? '대원') + '의 얼굴이 왼쪽 아래에 보여요. 표정만으로 알기 어려운 몸 상태도 확인할 수 있어요.',
    todo: '왼쪽 아래 얼굴을 눌러 상태창을 열어 보세요.' },
  { target: '.crew-card', allow: '#crew-close', result: '#crew-modal[hidden]', title: '숨은 잘 쉬고 있나요?',
    say: 'SpO₂는 혈액에 산소가 얼마나 차 있는지 보여 줘요. 체온과 호흡도 함께 살펴보세요.',
    todo: '다 봤다면 상태창 오른쪽 위의 X를 눌러 주세요.' },
  choose('module', '이제 집을 지어 봐요', cold
    ? '같은 땅에서도 열을 모으거나 지키는 방식이 달라요. 어느 집이 추위를 버티기 좋을까요?'
    : '방금 정한 땅에 지을 수 있는 집들이에요. 집을 바꿔 가며 현장에서 모양과 배치를 살펴보세요.'),
  choose('oxygen', cold ? '집 안의 공기를 맞춰요' : '숨 쉴 공기를 마련해요', cold
    ? '기압과 산소의 비율에 따라 대원이 느끼는 부담이 달라져요. 각 방식의 차이를 읽어 보세요.'
    : '집이 생겨도 산소는 따로 필요해요. 공기를 얻는 데 물이나 전력이 얼마나 드는지 비교해 보세요.'),
  { target: '.p-left', allow: '.p-left .tab:not(.tab-now)', result: '#hud-week:not([hidden])', title: '첫 주의 세 가지 결정',
    say: '기지의 첫 모습이 완성됐어요. 나중에 무엇을 골랐는지 궁금할 때는 주차별 기록을 열면 돼요.',
    todo: '왼쪽 상태창 위의 ‘1주’를 눌러 보세요.' },
  { target: '.p-left', allow: '.tab-now', result: '#hud-week[hidden]', title: '우리가 지은 기지예요',
    say: '고른 위치와 집, 공기를 마련한 방법이 여기에 남아요. 다음 주에도 이 기록을 볼 수 있어요.',
    todo: '‘현재’를 눌러 남은 자원을 확인해 보세요.' },
  { target: '.p-left', title: '첫 주를 마쳤어요!',
    say: resourceTip,
    todo: '안내를 마쳐도 바로 출발하지 않아요. 준비되면 오른쪽 아래 ‘다음 주로’를 눌러 주세요.',
    next: '안내 마치기' },
];
let root, spot, card, marker, current, index = 0, frame, candidate;
const step = () => STEPS[index];

function resourceTip() {
  const rows = [...document.querySelectorAll('#hud-gauges .gauge-row')];
  const low = Math.min(...rows.map(row => Number(row.dataset.target)));
  const names = rows.filter(row => Number(row.dataset.target) === low).map(row => row.querySelector('.g-name').textContent);
  const summary = names.length === rows.length ? '네 자원이 모두 ' + low + '씩 남았어요.'
    : '가장 적게 남은 자원은 ' + names.join('·') + '(' + low + ')예요.';
  return summary + ' 다음 주에 전기를 마련할 때 이 숫자가 어떻게 달라지는지 지켜봐요.';
}

function build() {
  root = document.createElement('div');
  root.className = 'guide';
  root.setAttribute('role', 'dialog');
  root.tabIndex = -1;
  root.setAttribute('aria-labelledby', 'guide-title');
  root.innerHTML = `
   <div class="guide-spot" aria-hidden="true"></div>
   <button class="guide-person" type="button" hidden></button>
   <div class="guide-card">
    <div class="titlebar"><span>ORI-07　/　1주차 동행</span><span class="guide-count"></span></div>
    <div class="guide-body" aria-live="polite">
     <h2 id="guide-title"></h2>
     <div class="guide-say"></div>
     <p class="guide-todo"><b>지금 할 일</b><span></span></p>
     <div class="guide-actions">
      <button type="button" class="guide-skip">안내 건너뛰기</button>
      <button type="button" class="guide-next"></button>
     </div>
    </div>
   </div>`;
  document.body.append(root);
  spot = root.querySelector('.guide-spot');
  card = root.querySelector('.guide-card');

  marker = $('.guide-person');
  marker.onclick = () => { if (candidate) window.people.pin(candidate); };
  $('.guide-skip').onclick = close;
  $('.guide-next').onclick = () => { if (step().next || step().person) advance(); };
}

// 실제 대원의 화면 좌표를 따라간다. 시야 밖이거나 창에 가린 경우 다른 대원을 찾는다.
function trackPerson() {
  if (!step().person) return;
  const people = window.people;
  const point = person => {
    const pos = people.screenOf(person);
    if (pos.behind || pos.x < 24 || pos.x > innerWidth - 24 || pos.y < 46 || pos.y > innerHeight - 30) return null;
    const hit = document.elementFromPoint(pos.x, pos.y);
    return hit && (current.contains(hit) || marker.contains(hit)) ? pos : null;
  };
  // 아직 안 눌러 본 대원을 가리킨다. 한 명을 누르면 동그라미가 다음 대원으로 옮겨 간다
  const tried = step().tried, fresh = person => !tried.has(person) && point(person);
  if (!candidate || !fresh(candidate)) candidate = people?.list.find(fresh);
  marker.hidden = !candidate;
  if (candidate) {
    const { x, y } = people.screenOf(candidate);
    marker.style.left = x + 'px'; marker.style.top = y + 'px';
    marker.setAttribute('aria-label', candidate.name + ' 선택');
  }
  frame = requestAnimationFrame(trackPerson);
}

function updateChoice() {
  const id = step().choice;
  const chosen = $(`.hb-node.can.s-chosen[data-step="${id}"]`);
  const decide = $('.hb-decide');
  const ready = chosen && !decide.disabled;
  document.body.classList.toggle('guide-ready', Boolean(ready));
  // 아직 안 눌러 본 육각형만 반짝이고, 다 눌러 보면 결정 버튼을 밝힌다 (하나만 보고도 결정할 수는 있다)
  const nodes = [...document.querySelectorAll(`.hb-node.can[data-step="${id}"]`)], tried = step().tried;
  if (ready) tried.add(chosen.dataset.id);
  for (const node of nodes) node.classList.toggle('guide-tried', tried.has(node.dataset.id));
  const left = nodes.filter(node => !tried.has(node.dataset.id)).length;
  document.body.classList.toggle('guide-all', Boolean(ready) && !left);
  const label = chosen?.getAttribute('aria-label').replace(/ \(고름\)$/, '');
  const action = decide.textContent.replace('▶ ', '');
  const text = ready
    ? `지금 보는 모습: ‘${label}’. ` + (left
      ? `아직 안 본 것이 ${left}개 있어요. 다른 육각형도 눌러 모습을 견줘 보세요. 정했다면 오른쪽 아래 ‘${action}’을 누르면 돼요.`
      : `모두 살펴봤어요! 다시 눌러 비교해도 좋아요. 마음에 드는 것을 고른 뒤 오른쪽 아래 ‘${action}’을 눌러 주세요.`)
    : step().todo;
  const todo = $('.guide-todo span');
  if (!ready && tried.size) return; // 다른 곳으로 날아가는 동안에는 앞 글을 그대로 둔다
  if (todo.textContent !== text) { todo.textContent = text; place(); }
}
const boardWatch = new MutationObserver(() => {
  if (root.hidden || !step().choice) return;
  const k = PLANET.weeks[0].steps.findIndex(s => s.id === step().choice);
  if ($(`.hb-steps .ok[data-k="${k}"]`)) advance();
  else updateChoice();
});
function advance() {
  if (index + 1 === STEPS.length) return close();
  index++;
  show();
}
function show() {
  cancelAnimationFrame(frame);
  boardWatch.disconnect();
  marker.hidden = true;
  const s = step();
  current = $(s.target);
  document.body.classList.toggle('guide-modal', s.allow === '#crew-close');
  document.body.classList.toggle('guide-acting', Boolean(s.choice));
  document.body.classList.remove('guide-ready','guide-all');
  root.classList.toggle('guide-doing', Boolean(s.allow));
  $('.guide-target')?.classList.remove('guide-target');
  if (s.result) $(s.allow)?.classList.add('guide-target');
  spot.hidden = Boolean(s.person);
  $('#guide-title').textContent = s.title;
  $('.guide-say').textContent = typeof s.say === 'function' ? s.say() : s.say;
  $('.guide-todo span').textContent = s.todo;
  $('.guide-count').textContent = (index + 1) + ' / ' + STEPS.length;
  $('.guide-next').hidden = !s.next;
  $('.guide-next').textContent = s.next ?? '';
  if (s.choice) {
    boardWatch.observe($('#hex-board'), { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    updateChoice();
  }
  if (s.person) {
    trackPerson();
    // 모델이 늦거나 시야에 아무도 없을 때도 사용자가 직접 상태 확인을 이어갈 수 있다.
    setTimeout(() => {
      if (root.hidden || step() !== s || candidate || s.tried.size) return;
      $('.guide-todo span').textContent = '대원이 보이지 않나요? 화면을 드래그해 둘러보거나 얼굴 창으로 이동하세요.';
      $('.guide-next').textContent = '얼굴 창 보기 ▶';
      $('.guide-next').hidden = false;
      place();
    }, 4500);
  }
  place();
  (s.next ? $('.guide-next') : root).focus({ preventScroll: true });
}
function place() {
  if (!current || !root || root.hidden) return;
  const box = current.getBoundingClientRect(), pad = 5, gap = 18, edge = 12;
  Object.assign(spot.style, { left: box.left - pad + 'px', top: box.top - pad + 'px', width: box.width + 2 * pad + 'px', height: box.height + 2 * pad + 'px' });
  const w = card.offsetWidth, h = card.offsetHeight, W = innerWidth, H = innerHeight;
  const clampX = x => Math.min(Math.max(x, edge), W - w - edge), clampY = y => Math.min(Math.max(y, edge), H - h - edge);
  let x, y;
  if (step().person || step().choice) {
    x = W - w - edge * 2; y = Math.max(edge, H * .14);
  } else if (box.right + gap + w <= W - edge) { x = box.right + gap; y = clampY(box.top); }
  else if (box.left - gap - w >= edge) { x = box.left - gap - w; y = clampY(box.top); }
  else if (box.bottom + gap + h <= H - edge) { x = clampX(box.left); y = box.bottom + gap; }
  else if (box.top - gap - h >= edge) { x = clampX(box.left); y = box.top - gap - h; }
  else { x = clampX(box.right - w); y = H - h - edge; } // 자리가 없으면(좁은 화면의 큰 창) 화면 아래쪽에 겹쳐 둔다
  Object.assign(card.style, { left: x + 'px', top: y + 'px' });
}


function pinned(e) {
  const s = step(), person = e.detail.person;
  if (!s.person || !person) return;
  // 바로 넘어가지 않는다: 여러 명을 눌러 보고, 원하는 대원일 때 단추로 정한다 (2026-12-16 사용자 요청)
  s.tried.add(person);
  $('.guide-todo span').textContent = `지금 고정된 대원: ‘${person.name}’. ` + (s.tried.size < 3
    ? '다른 대원도 눌러 얼굴을 견줘 보세요. 언제든 다시 눌러 바꿀 수 있어요.'
    : '더 둘러봐도 좋아요. 마음에 드는 대원을 누른 뒤 아래 단추로 정해 주세요.');
  $('.guide-next').textContent = '이 대원으로 고정 ▶';
  $('.guide-next').hidden = false;
  place();
}
function guard(event) {
  const s = step();
  if (root.contains(event.target)) return;
  if (!s.allow || !event.target.closest(s.allow)) {
    event.preventDefault(); event.stopImmediatePropagation();
    return;
  }
  if (event.type === 'click' && s.result) {
    // 게임이 실제 창을 열거나 닫은 후에만 설명을 바꾼다.
    requestAnimationFrame(() => { if (!root.hidden && s === step() && $(s.result)) advance(); });
  }
}
function onKey(e) {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  const s = step();
  const allowed = s.person ? [marker] : s.allow ? [...document.querySelectorAll(s.allow)].filter(el => el.tabIndex >= 0) : [];
  const buttons = [...allowed, $('.guide-next'), $('.guide-skip')].filter(b => !b.disabled && b.getClientRects().length);
  const at = buttons.indexOf(document.activeElement);
  if (['Tab','ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const delta = e.shiftKey || e.key === 'ArrowLeft' ? -1 : 1;
    buttons[at < 0 ? 0 : (at + delta + buttons.length) % buttons.length].focus({ preventScroll: true });
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (e.repeat || at < 0) return;
    buttons[at].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
}

function open() {
  if (!root) build();
  root.hidden = false;
  for (const type of ['pointerdown','pointerup','click']) addEventListener(type, guard, true);
  addEventListener('crew-pin', pinned);
  addEventListener('keydown', onKey, true);
  addEventListener('resize', place);
  show();
}
function close() {
  cancelAnimationFrame(frame);
  boardWatch.disconnect();
  $('.guide-target')?.classList.remove('guide-target');
  root.hidden = true;
  document.body.classList.remove('guide-acting','guide-modal','guide-ready','guide-all');
  for (const type of ['pointerdown','pointerup','click']) removeEventListener(type, guard, true);
  removeEventListener('crew-pin', pinned);
  removeEventListener('keydown', onKey, true);
  removeEventListener('resize', place);
  if (!$('#crew-modal').hidden) $('#crew-close').click();
  if (!$('#hud-week').hidden) $('.tab-now').click();
  ($('.hb-node.can') ?? $('.hb-decide'))?.focus({ preventScroll: true });
}

/** 메인 창들이 홀로그램처럼 다 뜬 뒤(holo-boot.css 의 booting 이 끝난 뒤)에 연다 */
function openWhenReady() {
  const hud = $('#hud');
  const wait = () => (hud.classList.contains('booting') || document.body.classList.contains('bs-scan') || !$('#intro').hidden ? setTimeout(wait, 150) : setTimeout(open, 250)); // bs-scan: 도착 스캔선 (holo-intro.js)
  setTimeout(wait, 300);
}

const params = new URLSearchParams(window.startParams ?? location.search);
const intro = $('#intro');
const firstWeek = !params.has('cards') && !(Number(params.get('week')) > 1);
if (firstWeek && params.get('guide') === '1') openWhenReady();
else if (firstWeek && params.get('guide') !== '0' && !intro.hidden) {
  // 첫 브리핑(1주차 행성 강의)이 닫히는 순간 한 번만
  const watch = new MutationObserver(() => {
    if (!intro.hidden) return;
    watch.disconnect();
    openWhenReady();
  });
  watch.observe(intro, { attributes: true, attributeFilter: ['hidden'] });
}
