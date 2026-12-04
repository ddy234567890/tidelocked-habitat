// 게이지 증감 표시 (2026-12-05, 사용자 요청).
// 왼쪽 게이지 줄 바로 옆에 +n / −n 을 공기 → 물 → 식량 → 전력 차례로 하나씩 띄우고, 잠시 머문 뒤 함께 사라진다.
//  · 한 주 결산: 그 주 선택을 모두 결정하면(다음 주로 넘어가기 전) 그 주 동안의 합계 (main.js renderGauges)
//  · 돌발 사건: 대응을 고르면 바뀐 자원만 바로
// 자원마다 값이 뜨는 순간 onShow(key) 를 불러, 게이지 숫자 · 막대도 그때 새 값으로 바뀌게 한다.
// 게이지 칸이 가려져 있을 때(돌발 사건 카드 · 브리핑)는 다시 보일 때까지 기다렸다가 띄운다. 여러 개가 겹치면 차례로.
// 색: 늘면 하이라이트 파랑 #8FC1FF, 줄면 주황 #FF993D, 그대로면 보조 #6A8CC8 (CLAUDE.md: 빨강 · 초록 안 씀)
const STEP_MS = 420;     // 다음 값이 뜨기까지
const HOLD_MS = 3800;    // 마지막 값이 뜬 뒤 머무는 시간
const SETTLE_MS = 700;   // 가려졌던 게이지 칸이 다시 나타난 뒤 기다리는 시간
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const queue = [];
let layer = null, playing = false, waitTimer = 0;
const intro = document.querySelector('#intro');
const covered = () => (intro && !intro.hidden) || document.body.classList.contains('event-alert') || document.body.classList.contains('bs-hold')
  || !document.querySelector('#hud-gauges .gauge-row')?.getBoundingClientRect().width;

/** deltas: { 자원: 증감 }. order: 띄울 차례, labels: 이름, onShow(key): 그 자원 값이 뜰 때 */
export function queueDelta(deltas, { order, labels, onShow = () => {}, title = '' }) {
  queue.push({ deltas, order: order.filter(key => key in deltas), labels, onShow, title });
  next();
}

function next() {
  if (playing || !queue.length) return;
  clearTimeout(waitTimer);
  if (covered()) { waitTimer = setTimeout(next, 250); return; } // 가려져 있으면 보일 때까지
  // 방금 다시 보인 참이면 창이 자리 잡을 때까지 조금 기다린다
  const since = performance.now() - (next.visibleSince ??= performance.now());
  if (!reduced && since < SETTLE_MS) { waitTimer = setTimeout(next, SETTLE_MS - since); return; }
  play(queue.shift());
}
// 가려진 동안에는 '다시 보인 때'를 지워 둔다
setInterval(() => { if (covered()) next.visibleSince = null; }, 200);

function play({ deltas, order, labels, onShow, title }) {
  playing = true;
  layer ??= Object.assign(document.createElement('div'), { className: 'week-delta' });
  layer.setAttribute('role', 'status'); layer.setAttribute('aria-live', 'polite');
  if (!layer.isConnected) document.body.append(layer);
  layer.replaceChildren();
  const rows = [...document.querySelectorAll('#hud-gauges .gauge-row')], names = [...document.querySelectorAll('#hud-gauges .g-name')].map(n => n.textContent);
  const step = reduced ? 0 : STEP_MS;
  order.forEach((key, i) => setTimeout(() => {
    onShow(key);
    const row = rows[names.indexOf(labels[key])], r = row?.getBoundingClientRect();
    if (!r?.width) return;
    const v = deltas[key], chip = document.createElement('span');
    chip.className = 'wd-chip ' + (v > 0 ? 'up' : v < 0 ? 'down' : 'same');
    chip.textContent = v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '±0';
    chip.setAttribute('aria-label', `${title ? title + ': ' : ''}${labels[key]} ${v > 0 ? v + ' 늘었어요' : v < 0 ? Math.abs(v) + ' 줄었어요' : '그대로예요'}`);
    chip.style.left = Math.round(r.right + 10) + 'px';
    chip.style.top = Math.round(r.top + r.height / 2) + 'px';
    layer.append(chip);
  }, i * step));
  const end = order.length * step + HOLD_MS;
  setTimeout(() => layer.querySelectorAll('.wd-chip').forEach(c => c.classList.add('out')), end);
  setTimeout(() => { layer.replaceChildren(); playing = false; next(); }, end + 650);
}
