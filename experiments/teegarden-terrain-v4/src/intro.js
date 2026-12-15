// 다른 행성으로 다시 로드하면 openPrologue가 즉시 startTravel을 호출한다. 도약음과 brief:travel 리스너를 먼저 준비한다.
import './bgm.js';
import { loadLesson } from './replay.js';
const lastLesson = loadLesson();
import { PLANET } from './planets/index.js';
import { WEEKS } from './choices.js';
import { lecture, showPlanetMarks, resetPlanetMarks } from './planet-brief.js';
import { openPrologue } from './prologue.js';
import { showBoard, hideBoard } from './brief-board.js'; // 1주차 강의: 대사 위 설명 판 (2026-12-12)
import { ICONS, iconOf } from './hexIcons.js';
import { warp, slowWarp, boostStars, launchPlanet, scanReveal } from './holo-intro.js'; // 이동 화면의 초공간 도약 · 안내 흐림 (2026-11-29 홀로그램 버전)
import { arcOut, arcIn } from './panel-arc.js'; // 옆 창 포물선 등장 · 퇴장 (2026-12-05)
const { hud } = PLANET;

// 시작 화면: ⓪ 이동 중 → ① 브리핑(탐사 로봇 보고) → 결정 화면. 팀 디자인 캔버스 「1주차 화면 3종」을 따른다.
// 브리핑은 주차마다 다시 뜨고, 주차 탭으로 지난 주 브리핑을 다시 본다 (openBriefing).
// 1주차 브리핑은 ORI 의 행성 강의다 (planet-brief.json pages). 한 장은 두 박자다:
//   ① ORI 설명: 로봇 옆에 첫마디(say)가 한 글자씩 찍히고 설명(lines)이 한 줄씩 떠오른다. 행성 위 표시는 planet-brief.js.
//   ② ▶▶·Enter → 아래 칸에 그 장의 메모(notes)가 대원이 받아 적듯 천천히 타자로 찍힌다. 다시 ▶▶ → 다음 장.
//   움직이는 중에 누르면 그 움직임을 바로 끝낸다. ◀ 키는 앞 장(메모까지 다 적힌 상태). 마지막 메모 뒤 버튼으로 선지로 간다.
// 주소 뒤에 ?intro=0 을 붙이면 건너뛴다. 움직임 줄이기 설정이면 이동 화면을 거의 바로 넘기고 글도 바로 보인다.
const $ = selector => document.querySelector(selector);
const intro = $('#intro'), travel = $('#intro-travel'), brief = $('#intro-brief');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TRAVEL_MS = reduced ? 400 : 6800; // 초공간 도약을 다 보여 주려고 3.4초 → 6.8초 (2026-11-29)
const SAY_MS = 34;   // ORI 가 한 글자 찍는 시간
const LINE_MS = 280; // 설명 줄 사이
const MEMO_MS = 62;  // 메모 한 글자 (사람이 치듯 들쭉날쭉: MEMO_RHYTHM 를 곱한다)
const MEMO_RHYTHM = [1, 0.7, 1.3, 0.9, 1.6, 0.8, 1.1, 0.6];
const nextButton = $('#intro-next');
const NEXT_HINT = '▶▶ 빈 곳을 눌러 다음으로', NEXT_HINT_START = '빈 곳을 눌러 선택 시작 ▶▶';

let pages = null, page = 0, phase = 'talk'; // 강의 중이면 pages 가 있다
let timers = [], settle = null; // 진행 중인 움직임과, 바로 끝낼 때 부르는 함수

let finishing = false;
function finish() {
  if (finishing) return;
  document.removeEventListener('keydown', onKey);
  const hud = $('#hud');
  const wide = intro.classList.contains('bs-wide');
  if (wide) document.dispatchEvent(new CustomEvent('brief:wide-end')); // 시야가 원래 자리로 돌아온다 (main.js)
  if (reduced) { launchPlanet(); intro.hidden = true; intro.classList.remove('bs-window', 'bs-wide'); document.body.classList.remove('bs-hold', 'bs-dim', 'bs-wide'); }
  else if (wide) {
    // 2주차부터: 어두운 막과 브리핑이 걷히고, 시야가 돌아오면 스캔선이 지나가며 창들이 다시 뜬다 (1주차와 같은 방식)
    finishing = true;
    intro.classList.add('leaving'); document.body.classList.remove('bs-wide');
    setTimeout(() => { intro.hidden = true; intro.classList.remove('leaving', 'bs-wide'); }, 700);
    setTimeout(() => { scanReveal(); finishing = false; }, 1500);
  } else if (intro.classList.contains('bs-window')) {
    // 2026-12-02 (1주차 첫 브리핑): ORI 는 이미 빠져 있고, 시야가 행성 쪽으로 돈다(main.js). 그동안 브리핑 화면이 걷히고,
    // 행성이 가운데 오면 스캔선이 아래에서 위로 올라가며 선택지 창들이 뜨고 흐릿하던 행성이 또렷해진다 (holo-intro.js scanReveal)
    finishing = true;
    const lift = launchPlanet();
    setTimeout(() => intro.classList.add('leaving'), lift * 0.55);
    setTimeout(() => { intro.hidden = true; intro.classList.remove('leaving', 'bs-window'); }, lift * 0.55 + 700);
    setTimeout(() => { scanReveal(); finishing = false; }, lift);
  } else {
    // 다른 주차 브리핑: 로딩 화면이 서서히 사라지며 그 뒤에서 메인 창들이 홀로그램처럼 투사된다 (holo-boot.css)
    finishing = true;
    intro.classList.add('leaving'); hud.classList.add('booting'); arcIn();
    setTimeout(() => { intro.hidden = true; intro.classList.remove('leaving'); finishing = false; }, 700);
    setTimeout(() => hud.classList.remove('booting'), 2300);
  }
  hud.querySelector('.site')?.focus({ preventScroll: true });
}
function later(ms, run) { timers.push(setTimeout(run, ms)); }
// 브리핑 등장 (2026-12-10 사용자 요청): 화면이 넘어오면 바로 뜨지 않고 잠깐 텀 → ORI 가 왼쪽 아래에서 날아와 떠오르고
// → WEEK 탭 · 대사 칸 · 버튼이 오른쪽에서 샥샥 들어온 뒤 글자가 찍힌다 (holo-intro.css .bs-enter). 글자 찍기를 시작할 때(ms)를 돌려준다
let typeDelay = 0;
function enter(wait) {
  if (reduced) return 0;
  brief.style.setProperty('--enter', wait + 'ms');
  brief.classList.remove('bs-enter'); void brief.offsetWidth; brief.classList.add('bs-enter');
  clearTimeout(enter.timer); enter.timer = setTimeout(() => brief.classList.remove('bs-enter'), wait + 2400);
  return wait + 1650;
}
function stopMotion() { timers.forEach(clearTimeout); timers = []; const done = settle; settle = null; done?.(); }
// 2026-12-01: 한 장에 한 번만 누르게. 설명이 끝나면 메모는 저절로 적히고,
// 아직 움직이는 중에 누르면 그 장(설명 + 메모)을 한꺼번에 끝까지 보여 준다
function completePage() {
  stopMotion();
  if (phase === 'talk') { writeMemo(); stopMotion(); }
}
function forward() {
  if (!pages) return settle ? stopMotion() : finish(); // 2주차부터: 글이 찍히는 중이면 먼저 다 보여 준다
  if (settle || phase === 'talk') return completePage();
  if (page < pages.length - 1) return showPage(page + 1);
  finish();
}
function showBrief() {
  if (travel.hidden || travel.classList.contains('leaving')) return; // 이미 브리핑이다
  // 2026-12-02: 검은 화면으로 끊기지 않게, 브리핑을 먼저 깔고 이동 화면이 그 위에서 서서히 걷힌다
  intro.classList.add('bs-window'); document.body.classList.add('bs-hold', 'bs-dim'); // 브리핑 칸 너머로 게임의 3D 행성이 창밖처럼 다가온다 (holo-intro.js · main.js)
  brief.hidden = false;
  if (reduced) travel.hidden = true;
  else { travel.classList.add('leaving'); setTimeout(() => { travel.hidden = true; travel.classList.remove('leaving'); }, 900); }
  typeDelay = enter(900); // 이동 화면이 걷히고 잠깐 뒤 ORI 등장
  if (pages) showPage(page); // 보이고 나서야 행성 위치를 잴 수 있다
  else showPlanetMarks($('#brief-art'), undefined);
  nextButton.focus();
}
function onKey(event) {
  if (brief.hidden) return;
  if (event.key === 'Enter') { event.preventDefault(); forward(); }
  else if (event.key === 'ArrowLeft' && pages && page > 0) { event.preventDefault(); showPage(page - 1, { instant: true }); }
}

function paragraphs(texts, cls) {
  return texts.map(text => {
    const line = document.createElement('p');
    if (cls) line.className = cls;
    line.textContent = text;
    return line;
  });
}
/** ORI 대사를 한 줄씩 타자로 찍는다 (2026-12-10 사용자 요청). 글자마다 ORI 전자음(bgm.js sfx.chirp),
 *  줄을 찍기 시작할 때마다 'ori:line' 을 보내 ORI 표정 · 짚기를 바꾼다 (holo-intro.js). 다 찍히면 onDone. 누르면 settle 로 바로 끝 */
function typeLines(items, onDone, startAt = 0) {
  let at = startAt;
  // 2026-12-16: 다 찍혔을 때의 높이를 미리 잡아 둔다 — 줄이 늘 때마다 위의 WEEK 탭 · 지난 선택 칸이 밀려 올라가지 않게
  items.forEach(({ el, text }) => { const now = el.textContent; el.textContent = text; el.style.minHeight = el.offsetHeight + 'px'; el.textContent = now; });
  const release = () => items.forEach(({ el }) => { el.style.minHeight = ''; });
  items.forEach(({ el, text }, n) => {
    const chars = [...text];
    later(at, () => {
      el.textContent = ''; el.classList.remove('wait'); el.classList.add('typing');
      document.dispatchEvent(new CustomEvent('ori:line', { detail: { text, el, index: n } }));
    });
    chars.forEach((char, i) => {
      at += SAY_MS * (char === ' ' ? 1.4 : /[.,!?·]/.test(char) ? 3 : 1);
      later(at, () => { el.textContent = chars.slice(0, i + 1).join(''); if (!brief.classList.contains('hx-offline')) window.sfx?.chirp?.(char); });
    });
    at += n === 0 ? 320 : 220;
    later(at, () => el.classList.remove('typing'));
  });
  // 다 찍히면(또는 눌러서 끝내면) 'ori:talk-end': ORI 는 말하는 몸짓을 멈추고, 설명 판은 다 그려진다 (holo-intro.js · brief-board.js)
  const talkEnd = () => document.dispatchEvent(new CustomEvent('ori:talk-end'));
  later(at, () => { settle = null; release(); talkEnd(); onDone?.(); });
  settle = () => { release(); items.forEach(({ el, text }) => { el.textContent = text; el.classList.remove('wait', 'typing'); }); talkEnd(); onDone?.(); };
}
function setButton(start) {
  nextButton.textContent = start ? NEXT_HINT_START : NEXT_HINT; // 2026-12-10: 버튼 대신 구석의 작은 안내 (빈 곳을 눌러 넘긴다)
  nextButton.classList.toggle('start', start);
  nextButton.setAttribute('aria-label', start ? lecture.button : '다음');
  // 설명이 다 끝나면 ORI 는 왼쪽 위로 빠져 시야 밖으로 (2026-12-02 사용자 요청). 앞 장으로 돌아가면 다시 들어온다
  brief.classList.toggle('bs-ori-out', start && intro.classList.contains('bs-window'));
}
function memoLine(text, cls = '') {
  const line = document.createElement('p');
  line.className = 'note ' + cls;
  line.append(Object.assign(document.createElement('span'), { textContent: text }));
  return line;
}

/** 강의 한 장의 ① ORI 설명. instant 면(앞 장으로 갈 때) 움직임 없이 메모까지 다 적힌 상태 */
function showPage(index, { instant = false } = {}) {
  stopMotion();
  page = index; phase = 'talk';
  const current = index === 0 && lastLesson
    ? { ...pages[index], say: lastLesson.summary + ' · ' + lastLesson.tip }
    : pages[index];
  const animate = !instant && !reduced;
  const say = $('#brief-bubble'), lines = paragraphs(current.lines, 'say-line');
  $('#brief-lines').replaceChildren(...lines);
  // 아래 칸: 앞 장까지 적은 메모
  $('#brief-report').replaceChildren(); // 2026-12-02: 메모 줄은 쓰지 않는다
  showPlanetMarks($('#brief-art'), current.art, { animate });
  showBoard(pages, index, { animate });
  $('#brief-page').hidden = false;
  $('#brief-page').textContent = `${index + 1} / ${pages.length}`;
  setButton(false);
  if (!animate) {
    say.textContent = current.say;
    if (instant) { phase = 'note'; setButton(index === pages.length - 1); }
    return;
  }
  // ORI 가 정보 창을 새로 띄우듯 말풍선이 빛줄기 쪽에서 펼쳐진다 (2026-12-02)
  const box = say.closest('.bubble');
  box.classList.remove('bs-proj'); void box.offsetWidth; box.classList.add('bs-proj');
  // 첫마디도 설명 줄도 한 글자씩 (2026-12-10: 설명 줄도 떠오르는 대신 타자로, 소리는 ORI 전자음). 다 찍히면 메모는 저절로
  say.textContent = '';
  lines.forEach(line => line.classList.add('wait'));
  typeLines([{ el: say, text: current.say }, ...lines.map((el, i) => ({ el, text: current.lines[i] }))], () => writeMemo(), typeDelay);
  typeDelay = 0;
}

/** 강의 한 장의 ② 메모. 2026-12-02: 안내 멘트가 아래 칸으로 들어가며 메모 줄은 쓰지 않는다 (사용자 요청) */
function writeMemo() {
  stopMotion();
  phase = 'note'; setButton(page === pages.length - 1);
}
function writeMemoTyped() {
  stopMotion();
  phase = 'note';
  const current = pages[page], last = page === pages.length - 1;
  const memos = current.notes.map(text => memoLine('', 'now'));
  const report = $('#brief-report'), follow = () => { report.scrollTop = report.scrollHeight; }; // 칸 안에서만 쌓이고, 새 메모가 보이게 따라 내려간다 (2026-12-02)
  report.append(...memos); follow();
  const done = () => { memos.forEach((line, i) => { line.firstChild.textContent = current.notes[i]; line.classList.remove('typing'); }); follow(); setButton(last); };
  if (reduced) return done();
  let at = 0;
  current.notes.forEach((text, n) => {
    const chars = [...text], target = memos[n];
    later(at, () => { target.classList.add('typing'); follow(); });
    chars.forEach((char, i) => {
      at += MEMO_MS * MEMO_RHYTHM[i % MEMO_RHYTHM.length] * (char === ' ' || char === '·' ? 1.8 : 1);
      later(at, () => { target.firstChild.textContent = chars.slice(0, i + 1).join(''); });
    });
    at += 380;
    later(at, () => target.classList.remove('typing'));
  });
  later(at, () => { settle = null; setButton(last); });
  settle = done;
}

$('#brief-year').textContent = 'YEAR ' + hud.year;
// 창 크기가 바뀌어 풍경을 다시 그리면 행성 칸·표시도 제자리로 (움직임 없이)
document.querySelector('.brief-view canvas.scene')?.addEventListener('painted', () => {
  if (!brief.hidden) showPlanetMarks($('#brief-art'), pages?.[page].art, { animate: false });
});

// 2026-12-02 (사용자 요청): 다음 주차 브리핑에서 아래 칸 바로 위에 지금까지 고른 토큰을 주차 차례대로 보인다
const HEX = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i + Math.PI / 6; return `${(26 * Math.cos(a)).toFixed(1)},${(26 * Math.sin(a)).toFixed(1)}`; }).join(' ');
// 2026-12-15 사용자 요청: 육각형이 화면에 흩어져 남는 공간·애매한 여백이 많았다 → 주차별로 묶은 칸(WEEK n)에 모아 한 줄로 놓는다
function showPicks(picks = []) {
  const box = $('#brief-picks');
  box.hidden = !picks.length;
  const weeks = [];
  picks.forEach(pick => { if (weeks.at(-1)?.week !== pick.week) weeks.push({ week: pick.week, items: [] }); weeks.at(-1).items.push(pick); });
  let i = 0;
  box.replaceChildren(...weeks.map(({ week, items }, w) => {
    const group = document.createElement('div');
    group.className = 'pick-week';
    group.style.setProperty('--w', w);
    const head = Object.assign(document.createElement('b'), { className: 'pw-head', textContent: 'WEEK ' + week });
    const row = document.createElement('div');
    row.className = 'pw-row';
    row.append(...items.map(({ choice }) => {
      const item = document.createElement('div');
      item.className = 'pick';
      item.style.setProperty('--i', i++);
      item.title = `WEEK ${week} · ${choice.label}`;
      item.innerHTML = `<svg viewBox="-30 -30 60 60" aria-hidden="true"><polygon points="${HEX}"/><g transform="translate(-12 -12)">${ICONS[iconOf(choice.id)]}</g></svg><span></span>`;
      item.querySelector('span').textContent = choice.label;
      return item;
    }));
    group.append(head, row);
    return group;
  }));
}

/** 브리핑 글과 주차 탭을 채운다. 탭은 지금까지 온 주차(reached)까지만 만든다 */
function fillBrief(week, texts, reached, onTab, picks) {
  const offline = week.week === 5 && document.body.classList.contains('hx-armed');
  brief.classList.toggle('hx-offline', offline);
  showPicks(picks);
  if (week.week === 1) {
    pages = lecture.pages; page = 0;
    resetPlanetMarks();
    if (!brief.hidden) showPage(0);
  } else {
    pages = null; stopMotion(); hideBoard();
    const message = offline ? '발신자 · 게스트\n' + week.brief.split('\n').at(-1) : week.brief;
    $('#brief-bubble').textContent = message;
    // 2026-12-03 사용자 요청: 말이 너무 많다 → 목표(goal)는 첫마디(brief)와 겹쳐 빼고, 상황 문장은 두 줄까지
    // (넘치면 첫 상황 문장 + 마지막 줄 = 관측 메모가 있으면 그것)
    const shown = texts.filter(Boolean), lines = shown.length > 2 ? [shown[0], shown.at(-1)] : shown;
    const lineEls = paragraphs(lines, 'say-line');
    $('#brief-lines').replaceChildren(...lineEls);
    $('#brief-report').replaceChildren();
    if (!reduced && !brief.hidden) { // 2026-12-10: 2주차부터도 타자로 찍는다
      lineEls.forEach(line => line.classList.add('wait')); $('#brief-bubble').textContent = '';
      typeLines([{ el: $('#brief-bubble'), text: message }, ...lineEls.map((el, i) => ({ el, text: lines[i] }))], null, typeDelay);
      typeDelay = 0;
    }
    showPlanetMarks($('#brief-art'), undefined); $('#brief-page').hidden = true;
    nextButton.textContent = NEXT_HINT; nextButton.classList.remove('start'); nextButton.setAttribute('aria-label', '다음');
  }
  $('#brief-tabs').replaceChildren(...WEEKS.slice(0, reached).map(({ week: number }) => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.className = 'tab'; tab.textContent = 'WEEK ' + number;
    tab.setAttribute('role', 'tab');
    tab.classList.toggle('on', number === week.week); tab.setAttribute('aria-selected', String(number === week.week));
    tab.addEventListener('click', () => onTab(number));
    return tab;
  }));
}

/** 그 주 브리핑을 띄운다. texts 는 앞 선택에 맞는 상황 문장이다 */
/** 열린 브리핑을 평소처럼 닫는다 (창들이 다시 뜨는 연출 포함). 미리보기 주소(event-preview.js)가 쓴다 */
export function closeBriefing() { if (!intro.hidden) finish(); }

export function openBriefing(week, texts, reached, onTab, picks = []) {
  if (document.body.classList.contains('ending-mode')) return; // 2026-12-12: 엔딩이 시작된 뒤에는 브리핑을 열지 않는다 (결말 1 은 주가 넘어가는 순간 시작될 수 있다)
  // 2026-12-03 사용자 요청: 2주차부터는 행성 그림 칸 대신, 게임 화면의 창들이 걷히고 시야가 뒤로 물러나며(main.js 'brief:wide')
  // 현장을 넓게 비춘다. 어둡게 덮어(open-theme.css .bs-wide) 그 주까지 고른 토큰과 ORI 말이 잘 보이게
  const open = () => {
    if (document.body.classList.contains('ending-mode')) return; // 창이 휘어 나가는 사이 엔딩이 시작됐으면 열지 않는다
    if (intro.hidden) {
      intro.classList.add('bs-wide'); document.body.classList.add('bs-hold', 'bs-wide');
      document.dispatchEvent(new CustomEvent('brief:wide'));
      typeDelay = enter(2300); // 시야가 물러나는 2.4초가 거의 끝날 때 ORI 등장 (main.js briefWide)
    }
    intro.hidden = false; travel.hidden = true; brief.hidden = false;
    fillBrief(week, texts, reached, onTab, picks);
    document.addEventListener('keydown', onKey);
    nextButton.focus();
  };
  // 2026-12-05 사용자 요청: 결정 화면에서 넘어갈 때 양옆 창이 바깥 아래로 휘어 나간 뒤 브리핑이 열린다 (panel-arc.js)
  if (intro.hidden && !reduced) arcOut().then(open); else open();
}

fillBrief(WEEKS[0], [], 1, () => {});
nextButton.addEventListener('click', forward);
// 2026-12-10 사용자 요청: 확인 버튼 대신 브리핑 화면의 빈 곳을 누르면 넘어간다 (구석의 작은 안내 = #intro-next, 키보드 Enter 도 그대로).
// 주차 탭 같은 다른 버튼을 누를 때는 넘기지 않는다. 안내를 누른 것처럼 처리해 ORI 동작(holo-intro.js)도 같이 일어난다
brief.addEventListener('click', event => {
  if (event.target.closest('button, a, input, select, textarea, [role="tab"]')) return;
  // 2026-12-10: ORI 를 누르면 넘기지 않고 ORI 가 반응한다 (holo-intro.js 'ori:poke'). 홀로그램은 클릭을 받지 않아 자리(타원)로 판단
  const robot = brief.querySelector('.bx-ori.has-holo');
  if (robot && onRobot(robot, event)) { document.dispatchEvent(new CustomEvent('ori:poke')); return; }
  nextButton.click();
});
/** 누른 곳이 ORI 몸 위인가: 로봇 칸 안의 타원 (몸통이 칸 가운데보다 조금 위에 있다) */
function onRobot(robot, { clientX: x, clientY: y }) {
  const r = robot.getBoundingClientRect();
  if (!r.width) return false;
  const dx = (x - (r.left + r.width / 2)) / (r.width * 0.5), dy = (y - (r.top + r.height * 0.46)) / (r.height * 0.44);
  return dx * dx + dy * dy <= 1;
}

document.getElementById('boot')?.remove(); // index.html 의 '불러오는 중' 첫 화면 (여기부터는 접속 영상 화면이 대신 덮는다)
if (new URLSearchParams(window.startParams ?? location.search).get('intro') === '0') {
  intro.hidden = true;
} else {
  // 맨 처음은 접속 화면(로그인 → 행성 선택). prologue:done 이면 로켓 이동 화면 → 1주차 브리핑
  openPrologue(startTravel);
}
function startTravel() {
  document.dispatchEvent(new CustomEvent('brief:travel')); // 접속 화면 없이 이동부터면 여기서 접속 곡을 튼다 (bgm.js)
  const fill = $('#travel-fill'), rocket = $('#travel-rocket'), pct = $('#travel-pct'), bar = $('#travel-bar');
  if (!reduced) { warp(travel, TRAVEL_MS); window.sfx?.warp(); } // 초공간 도약 소리 (bgm.js, 2026-12-05)
  const start = performance.now();
  // 2026-12-03 사용자 요청: 도약 끝에 행성이 뜨던 화면은 없애고, 터널이 점점 느려지다가(SLOW~END) 그대로 흐르는 별 무리(브리핑)로 넘어간다
  const SLOW = 0.55, END = 0.84;
  const step = time => {
    if (travel.hidden) return;
    const raw = (time - start) / TRAVEL_MS;
    if (!reduced && raw > SLOW) slowWarp(travel, (raw - SLOW) / (END - SLOW));
    if (raw >= END && !reduced) { fill.style.width = '100%'; pct.textContent = '100%'; boostStars(); showBrief(); return; }
    const t = Math.min(reduced ? raw : raw / END, 1), percent = Math.round(t * 100);
    fill.style.width = percent + '%';
    rocket.style.left = `calc(${percent}% - ${percent / 100 * 132}px)`; // 로켓이 끝에서 트랙 밖으로 나가지 않게
    pct.textContent = percent + '%'; bar.setAttribute('aria-valuenow', String(percent));
    $('#travel-eta').textContent = percent < 100 ? '행성 궤도 진입 준비 중' : '궤도 진입 완료';
    if (t < 1) requestAnimationFrame(step); else setTimeout(showBrief, 350);
  };
  requestAnimationFrame(step);
  $('#intro-skip').addEventListener('click', showBrief);
  document.addEventListener('keydown', onKey);
}
