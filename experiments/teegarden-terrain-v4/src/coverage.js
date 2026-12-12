// 게임 화면이 프롤로그(영상 · 접속 화면)에 완전히 가려져 있는지 (2026-12-12 최적화).
// 프롤로그는 검은 바탕(.pro-stage)과 접속 화면(iframe)이 게임 전체를 덮는다. 그동안 뒤에 있는 3D 화면(main.js 본 화면,
// face/facePanel.js 대원 얼굴)은 보이지 않으니 1초에 한 번만 그린다 → 영상과 접속 화면이 노트북에서도 덜 버벅인다.
// 아예 안 그리지는 않는다: 처음 그릴 때 셰이더를 만들고 점을 GPU 에 올리느라 멈칫하는데, 그게 가림이 걷히는 순간에 몰리지 않게
// 가려진 동안에도 가끔 그려 둔다. 움직임 계산(카메라 · 사람 · 표정)은 그대로 매 프레임 돈다. 가림이 걷히면 바로 매 프레임 그린다.
// prologue.js 가 덮을 때 setGameCovered(true), 목적지를 확정해 접속 화면이 걷히기 시작할 때 setGameCovered(false) 를 부른다.
let covered = false;
const HIDDEN_EVERY_MS = 1000;

export function setGameCovered(on) { covered = !!on; }
export function gameCovered() { return covered; }

/** 이번 프레임에 그릴지: 보이면 늘 그리고, 가려져 있으면 1초에 한 번 */
export function renderGate() {
  let last = -Infinity;
  return time => {
    if (!covered) return true;
    if (time - last < HIDDEN_EVERY_MS) return false;
    last = time;
    return true;
  };
}
