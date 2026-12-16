// 무거운 계산을 나눠 하기 (2026-12-16 최적화). 계산은 제너레이터로 쓰고 중간중간 yield 한다.
//   drain(steps)  : 한 번에 끝까지 (전과 같음)
//   spread(steps) : 화면을 다 그리고 남는 시간에만 조금씩 한다 (쉴 틈이 없으면 WAIT_MS 마다 SLICE_MS 만큼). 순서와 값은 drain 과 완전히 같다
const SLICE_MS = 4, WAIT_MS = 120;
export function drain(steps) { let r; do r = steps.next(); while (!r.done); return r.value; }

// 브라우저가 한가할 때 부른다. 사파리처럼 그 기능이 없으면 잠깐씩 쉬어 가며 한다
const idle = () => new Promise(resolve => {
  if (globalThis.requestIdleCallback) requestIdleCallback(resolve, { timeout: WAIT_MS });
  else setTimeout(resolve, 12);
});
export async function spread(steps) {
  for (;;) {
    const deadline = await idle(), until = performance.now() + (deadline && !deadline.didTimeout ? Math.max(1, deadline.timeRemaining() - 2) : SLICE_MS);
    let r;
    do r = steps.next(); while (!r.done && performance.now() < until);
    if (r.done) return r.value;
  }
}
