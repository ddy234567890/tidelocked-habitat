// 옆 창 포물선 등장 · 퇴장 (2026-12-05 사용자 요청)
// 결정 화면이 뜰 때(첫 도착 · 주차 브리핑이 끝난 뒤) 양옆 창이 화면 아래 바깥에서 포물선을 그리며 스윽 들어와 제자리에 앉는다.
// 결정 화면에서 브리핑으로 넘어갈 때는 같은 길을 거꾸로 — 바깥 아래로 휘어 빠져나간다.
//   왼쪽: 탐사 상태 창 · 대원 얼굴 창 / 오른쪽: 단계 표시 · 결정 단추 · 행성 단추
//   ?arc=demo 를 붙이면 들어오고 나가는 움직임을 계속 되풀이해 보여 준다 (확인용)
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEFT = ['.p-left', '.p-crew'];
const RIGHT = ['.hb-steps', '.right-tools', '.hb-decide'];
export const ARC_PARTS = [...LEFT, ...RIGHT];

const easeOut = u => 1 - Math.pow(1 - u, 3);
const easeIn = u => u * u * u;
// t: 1 = 제자리, 0 = 화면 바깥. s = 1 − t (제자리에서 바깥까지 간 정도)
// 2026-12-05 사용자 그림: 제자리에서 아래로 살짝 처졌다가(s≈0.45 에서 가장 낮음) 바깥 위로 휘어 올라가는 U자 포물선.
//   y(s) = −10R·s² + 9R·s → 가장 낮을 때 약 2R 아래, 끝(바깥)은 제자리보다 R 위. 들어올 때는 같은 길을 거꾸로
function frames(el, side, out) {
  const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const dx = side < 0 ? -(r.right + 60) : (W - r.left + 60), R = H * 0.06, rot = side * 5;
  // 창에 원래 걸린 기울기(조종석 테마의 rotateY 등)는 뒤에 붙여 그대로 둔다 — 끝날 때 툭 튀지 않게
  const base = getComputedStyle(el).transform, keep = base && base !== 'none' ? ' ' + base : '';
  const list = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14, t = out ? 1 - easeIn(u) : easeOut(u), s = 1 - t;
    list.push({ offset: u, transform: `translate(${(dx * s).toFixed(1)}px, ${(R * (9 * s - 10 * s * s)).toFixed(1)}px) rotate(${(rot * s).toFixed(2)}deg) scale(${(0.9 + 0.1 * t).toFixed(3)})${keep}`, opacity: Math.min(1, t * 2.2), filter: `blur(${(s * 4).toFixed(1)}px)` });
  }
  return list;
}
const live = new Map();
function run(out, ms) {
  if (reduced) return Promise.resolve();
  const jobs = [];
  [[LEFT, -1], [RIGHT, 1]].forEach(([sels, side]) => sels.forEach((sel, i) => {
    const el = document.querySelector(sel);
    if (!el || !el.getClientRects().length) return;
    live.get(el)?.cancel();
    const delay = (out ? sels.length - 1 - i : i) * 90;
    const a = el.animate(frames(el, side, out), { duration: ms, delay, fill: out ? 'forwards' : 'backwards', easing: 'linear' });
    a.id = 'panel-arc'; live.set(el, a);
    jobs.push(a.finished.catch(() => {}));
  }));
  return Promise.all(jobs);
}
/** 옆 창이 바깥 아래에서 포물선을 그리며 들어온다 */
export function arcIn(ms = 1150) { return run(false, ms); }
/** 옆 창이 바깥 아래로 휘어 나간다. 끝나면 창은 바깥에 머문다 (다음 arcIn 또는 clearArc 가 풀어 준다) */
export function arcOut(ms = 750) { return run(true, ms); }
export function clearArc() { live.forEach(a => a.cancel()); live.clear(); }

if (new URLSearchParams(location.search).get('arc') === 'demo') {
  const loop = async () => { await arcOut(); await new Promise(r => setTimeout(r, 700)); await arcIn(); setTimeout(loop, 1600); };
  setTimeout(loop, 2500);
}
