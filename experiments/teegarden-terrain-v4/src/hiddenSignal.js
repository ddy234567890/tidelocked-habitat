// 히든 결말의 복선과 계기 (2026-12-12 사용자 요청: 코스믹 호러 히든 엔딩, 게스트 접속은 복선만 주고 발동은 플레이 중 행동으로).
//   1) 게스트로 접속하면(접속 화면 prologue-access.html 이 guest: true 를 보낸다) 접속 화면에 '신원 미상 · 확인 불가'가 뜨고,
//      히든 경로를 확정하면 가끔 ORI 기록에 이상한 한 줄이 섞인다. 엔딩 위 시계의 기지 인원도 가끔 한 명 많게 보인다 (ending.js).
//   2) (히든 경로만) 2주차부터 브리핑에서 한 번, 잘 설명하던 ORI 가 말 도중에 지직거리며 사라졌다가 몇 초 뒤 아무 일 없던 듯 돌아온다.
//      그다음 브리핑에서 한 번 더, ORI 표정이 통신 오류 난 듯 깨졌다가 돌아온다 (2026-12-13 사용자 요청, glitchOri).
//      (2026-12-12 사용자: 신호 창만으로는 애매하다 → ORI 가 갑자기 사라지게)
//   3) 한 판을 마친 뒤 다음 판에서 게스트가 땅속 깊은 곳(planets/<행성>/ending-story.json hidden.requires)을 골랐으면, 다음 브리핑에서 ORI 가 사라진 자리에
//      기지 아래에서 온 신호가 뜬다. '응답하기'를 누른 채 입주까지 가면 결말 1~5 대신 히든 결말이 나온다 (ending.js).
//      '무시'하면 다음 주 브리핑에서 다시 온다 (세 번까지).
// main.js에서 확정한 결정만 기록한다. 위치를 다시 고르면 기록도 초기화한다.
// 개발용: 주소 뒤 ?guest=1 이면 게스트로 친다. 콘솔에서 hiddenSignal.vanish() 로 ORI 사라짐을, hiddenSignal.show() 로 신호를 바로 띄우고,
//   hiddenSignal.arm() 으로 응답한 것으로 친다.
import { PLANET } from './planets/index.js';
import './hidden.css';
import { hasCompletedRun } from './replay.js';

const H = PLANET.story.hidden;
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, reducedMotion ? Math.min(ms, 300) : ms));
const meets = (requires, selection) => Object.entries(requires ?? {}).every(([step, ids]) => ids.includes(selection[step]));
const $ = selector => document.querySelector(selector);

export const isGuest = () => Boolean(window.prologue?.guest) || params.get('guest') === '1';
// 판 시작 때 고정해 이번 결말이나 다른 탭에서 생긴 기록은 다음 판부터 반영한다.
const unlocked = hasCompletedRun();
let armed = false;
let responseWeek = 0;
const currentWeek = () => Number($('#brief-tabs .tab.on')?.textContent.replace(/\D/g, '') || 0);

// 대원 화면 잡음은 단계적으로 길어지고 5주차에 송신자가 바뀐다. 이미 지난 주의 기록은 그대로 둔다.
function updateEcho() {
  if (!armed) return;
  const week = currentWeek(), depth = week - responseWeek;
  const slot = $('#intro-brief .bx-ori');
  if (!slot) return;
  delete slot.dataset.echo;
  if (depth < 0) return;
  const level = week >= 5 ? 3 : Math.min(2, depth + 1);
  document.body.dataset.signalDepth = Math.max(level, Number(document.body.dataset.signalDepth || 0));
  if (depth > 0 && week >= 5) slot.dataset.echo = 'ORI-07 · 연결 끊김';
}

export const isArmed = () => armed && unlocked && isHiddenRoute();
export const HIDDEN = H;

const selection = {};
export const isHiddenRoute = () => Boolean(H?.requires && isGuest() && meets(H.requires, selection));
let decisions = 0, signals = 0, whispered = 0, vanished = false, errored = false, box = null, running = false;
const WHISPER_AT = [2, 6, 10];     // 몇 번째 결정 뒤에 이상한 한 줄이 섞이나
const MAX_SIGNALS = 3;
const handledWeeks = new Set();    // 브리핑은 주차 탭으로 다시 열 수 있어서, 한 주에 한 번만

const busy = () => document.body.classList.contains('ending-mode') || document.body.classList.contains('event-alert') || Boolean(box);
const signalDue = () => unlocked && isHiddenRoute() && !armed && signals < MAX_SIGNALS;

// 화면 아래쪽 ORI 기록 한 줄. 몇 초 뒤 사라진다
function whisper(text) {
  const line = document.createElement('p');
  line.className = 'hx-whisper'; line.setAttribute('role', 'status');
  line.textContent = text;
  document.body.append(line);
  setTimeout(() => line.classList.add('out'), reducedMotion ? 4000 : 5200);
  setTimeout(() => line.remove(), reducedMotion ? 4400 : 6400);
}

async function typeInto(el, text, ms = 26) {
  if (reducedMotion) { el.textContent = text; return; }
  for (let i = 1; i <= text.length; i++) { el.textContent = text.slice(0, i); await wait(ms); }
}

/** 기지 아래에서 온 신호. 응답하면 히든 결말이 걸린다. 창이 닫히면 { responded } 로 끝나는 Promise */
export function showSignal() {
  if (!unlocked || !isHiddenRoute() || box) return Promise.resolve({ responded: false });
  const S = H.signal;
  signals += 1;
  box = document.createElement('section');
  box.className = 'hx-signal'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', S.tag);
  box.innerHTML = `
    <p class="hx-tag"></p>
    <p class="hx-where"></p>
    <p class="hx-pattern" aria-hidden="true"></p>
    <p class="hx-line"></p>
    <div class="hx-actions" hidden><button type="button" class="hx-respond"></button><button type="button" class="hx-ignore"></button></div>`;
  document.body.append(box);
  const q = s => box.querySelector(s), actions = q('.hx-actions');
  q('.hx-respond').textContent = S.respond; q('.hx-ignore').textContent = S.ignore;
  window.bgm?.eventStart?.('bad');
  // 신호 창이 떠 있는 동안 키보드(Enter · ◀ ▶)가 뒤의 브리핑을 넘기지 않게 막는다
  const guard = event => { if (box?.contains(event.target)) return; if (['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.stopImmediatePropagation(); };
  document.addEventListener('keydown', guard, true);
  return new Promise(resolve => {
    const close = async (lines, responded) => {
      actions.hidden = true;
      for (const text of lines) { const p = document.createElement('p'); p.className = 'hx-line'; box.append(p); await typeInto(p, text); await wait(900); }
      await wait(1400);
      box.classList.add('out'); window.bgm?.eventEnd?.();
      await wait(700);
      box.remove(); box = null;
      document.removeEventListener('keydown', guard, true);
      resolve({ responded });
    };
    q('.hx-respond').addEventListener('click', () => { armed = true; responseWeek = currentWeek(); updateEcho(); document.body.classList.add('hx-armed'); close([S.sent, S.reply], true); });
    q('.hx-ignore').addEventListener('click', () => close([S.erased], false));
    (async () => {
      await typeInto(q('.hx-tag'), S.tag, 18);
      await typeInto(q('.hx-where'), S.where, 22);
      q('.hx-pattern').textContent = S.pattern;
      await wait(700);
      await typeInto(q('.hx-line'), S.line, 30);
      actions.hidden = false;
      q('.hx-respond').focus({ preventScroll: true });
    })();
  });
}

/**
 * 브리핑 중 ORI 가 말 도중에 사라진다. withSignal 이면 그 자리에 신호가 뜨고, 신호 창이 닫힌 뒤에야 ORI 가 돌아온다.
 * 브리핑 칸(index.html #intro-brief): ORI 홀로그램 .bx-ori · 이름표 .bx-say .who · 첫마디 #brief-bubble · 설명 #brief-lines
 */
export async function vanishOri({ withSignal = false } = {}) {
  if (running || !H) return;
  running = true;
  const brief = $('#intro-brief'), slot = $('#intro-brief .bx-ori'), who = $('#intro-brief .bx-say .who'), bubble = $('#brief-bubble'), lines = $('#brief-lines');
  const label = who?.textContent, said = bubble?.textContent ?? '';
  try {
    await wait(2600);   // 평소처럼 잠깐 설명하다가
    if (!brief || brief.hidden || $('#intro')?.hidden || !bubble) return;
    // 말 도중에 끊긴다: 첫마디가 3분의 2 쯤에서 잘리고, ORI 가 지직거리다 사라진다
    const chars = [...said];
    bubble.textContent = chars.slice(0, Math.max(4, Math.floor(chars.length * 0.62))).join('') + '—';
    slot?.classList.add('hx-ori-glitch');
    window.ori?.signalError?.(0.9);   // 꺼지기 직전 표정도 찢긴다
    await wait(900);
    slot?.classList.add('hx-ori-gone');
    if (who) who.textContent = H.ori.lost;
    lines?.classList.add('hx-faded');
    await wait(withSignal ? 1800 : 3200);   // 아무 말도 없는 몇 초
    let after = H.ori.back;
    if (withSignal) {
      const { responded } = await showSignal();
      if (responded) after = H.ori.backAfter;
      await wait(600);
    }
    // 아무 일 없던 듯 돌아온다
    slot?.classList.remove('hx-ori-gone');
    await wait(500);
    slot?.classList.remove('hx-ori-glitch');
    if (who) who.textContent = label;
    if (bubble && !brief.hidden) { await typeInto(bubble, after, 34); await wait(2200); }
    if (bubble) bubble.textContent = said;
    lines?.classList.remove('hx-faded');
  } finally {
    slot?.classList.remove('hx-ori-glitch', 'hx-ori-gone');
    if (who && label) who.textContent = label;
    lines?.classList.remove('hx-faded');
    running = false;
  }
}

/**
 * 두 번째 수신 오류 (2026-12-13 사용자 요청: ORI 가 한 번 더 오류를 받는다). 사라졌던 다음 브리핑에서, 말하던 ORI 의 표정이
 * 통신 오류 난 듯 찢기고 짝짝이가 되며(oriHolo.js signalError) 이름표 · 첫마디가 깨졌다가, 아무렇지 않은 척 돌아온다
 */
export async function glitchOri() {
  if (running || !H?.ori?.error) return;
  running = true;
  const brief = $('#intro-brief'), who = $('#intro-brief .bx-say .who'), bubble = $('#brief-bubble');
  const label = who?.textContent, said = bubble?.textContent ?? '';
  try {
    await wait(3200);
    if (!brief || brief.hidden || $('#intro')?.hidden || !bubble) return;
    window.ori?.signalError?.(2.2);
    if (who) { who.textContent = H.ori.error; who.classList.add('hx-err-text'); }
    bubble.classList.add('hx-err-text'); bubble.textContent = H.ori.errorLine;
    await wait(2200);
    who?.classList.remove('hx-err-text'); bubble.classList.remove('hx-err-text');
    if (who) who.textContent = label;
    await wait(400);
    if (!brief.hidden) { await typeInto(bubble, H.ori.errorBack, 34); await wait(2200); }
    bubble.textContent = said;
  } finally {
    who?.classList.remove('hx-err-text'); bubble?.classList.remove('hx-err-text');
    if (who && label) who.textContent = label;
    running = false;
  }
}

// 히든 경로에서만 2주차부터 복선을 보여주고, 한 판을 마친 뒤에는 신호에 응답할 수 있다.
// 2주차부터는 브리핑 칸(#intro-brief)은 열린 채이고 바깥 화면(#intro)만 숨겼다 보였다 한다 (intro.js openBriefing) → 둘 다 지켜본다
const introEl = $('#intro'), briefEl = $('#intro-brief');
if (briefEl && H) {
  const tabs = $('#brief-tabs');
  if (tabs) new MutationObserver(updateEcho).observe(tabs, {childList:true});
  const watch = new MutationObserver(onBriefing);
  for (const el of [introEl, briefEl]) if (el) watch.observe(el, { attributes: true, attributeFilter: ['hidden'] });
}
function onBriefing() {
  if (introEl?.hidden || briefEl.hidden || !isHiddenRoute()) return;
  if (armed) { updateEcho(); return; }
  if (running) return;
  const week = currentWeek();
  if (week < 2 || handledWeeks.has(week)) return;
  handledWeeks.add(week);
  if (signalDue()) { vanished = true; vanishOri({ withSignal: true }); }
  else if (!vanished) { vanished = true; vanishOri(); }
  else if (!errored) { errored = true; glitchOri(); }   // 그다음 브리핑에서 한 번 더: 표정이 깨지는 수신 오류
}

let generation = 0;
window.addEventListener('habitat-reset', () => {
  generation++;
  for (const key of Object.keys(selection)) delete selection[key];
  decisions = signals = whispered = responseWeek = 0;
  armed = vanished = errored = false;
  handledWeeks.clear();
  document.body.classList.remove('hx-armed');
  delete document.body.dataset.signalDepth;
  document.querySelectorAll('.hx-whisper').forEach(el => el.remove());
});

window.addEventListener('habitat-decided', ({ detail: { stepId, choiceId } }) => {
  selection[stepId] = choiceId;
  decisions += 1;
  if (!isHiddenRoute() || selection.arrive) return;
  const run = generation;
  const line = WHISPER_AT[whispered] <= decisions ? H.whispers[whispered] : null;
  if (!line) return;
  setTimeout(async () => {
    await window.gameEvents?.settled?.();   // 돌발 사건이 끝난 뒤에
    await wait(1200);
    if (run !== generation || !isHiddenRoute() || selection.arrive || line !== H.whispers[whispered] || busy() || !$('#intro-brief')?.hidden) return;   // 브리핑 · 사건 · 엔딩 중에는 다음 차례로
    whispered += 1; whisper(line);
  }, 2400);
});

// 개발용
window.hiddenSignal = {
  show: showSignal, vanish: vanishOri, glitch: glitchOri, arm: () => { if (!unlocked || !isHiddenRoute()) return; armed = true; document.body.classList.add('hx-armed'); },
  isGuest, isArmed, isHiddenRoute, selection,
};
