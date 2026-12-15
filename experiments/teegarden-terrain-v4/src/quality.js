// 컴퓨터가 버거워할 때만 3D 화면의 해상도를 한 단계씩 낮춘다 (2026-12-16 최적화, 사용자: 사양 상관없이 쾌적하게).
// 넉넉한 컴퓨터에서는 아무것도 바뀌지 않는다. 점 · 건물 · 사람 · 연출은 그대로이고 그리는 픽셀 수만 달라진다.
// 낮춰도 빨라지지 않으면(그래픽이 아니라 다른 이유로 느리면) 원래 해상도로 되돌린다.
const STEPS = [1, 0.8, 0.64, 0.5];      // 원래 픽셀 비율에 곱하는 값
const SLOW_MS = 26, WINDOW = 40, WINDOW_MS = 2500; // 최근 40프레임(아주 느리면 2.5초 동안)의 가운데 값이 26ms(초당 약 38장)보다 느리면 버거운 것
const GAIN = 0.88;                      // 낮춘 뒤 이만큼(12%)도 빨라지지 않으면 효과가 없는 것

/** 판정만 하는 부분 (화면 없이 시험할 수 있게 나눠 둠). push(프레임 간격 ms) → 단계가 바뀌면 새 단계, 아니면 null */
export function createGovernor() {
  let step = 0, before = 0, gaps = [], sum = 0, skip = 10, rest = 0;
  return {
    get step() { return step; },
    push(ms) {
      if (ms > 1500 || ms <= 0) { gaps = []; sum = 0; skip = 3; return null; }   // 다른 탭을 보고 왔거나 한 번 크게 멈춘 것은 세지 않는다
      if (skip > 0) { skip--; return null; }
      if (rest > 0) { rest -= ms; return null; }
      gaps.push(ms); sum += ms;
      if (gaps.length < WINDOW && (sum < WINDOW_MS || gaps.length < 5)) return null;
      const now = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps = []; sum = 0;
      if (before && now > before * GAIN) { step--; before = 0; rest = 45000; return step; } // 소용없었다 → 되돌리고 한동안 그대로
      before = 0;
      if (now <= SLOW_MS || step >= STEPS.length - 1) return null;
      before = now; step++; skip = now > 100 ? 2 : 10;
      return step;
    },
  };
}

const governor = createGovernor(), listeners = new Set();
let last = 0;
export const qualityScale = () => STEPS[governor.step];
/** 단계가 바뀌면 부른다 (렌더러마다 하나씩) */
export function onQuality(run) { listeners.add(run); return () => listeners.delete(run); }
/** 본 화면이 실제로 그린 프레임마다 부른다 */
export function qualityTick(time) {
  const gap = time - last; last = time;
  if (document.hidden || governor.push(gap) === null) return;
  for (const run of listeners) run(qualityScale());
}
