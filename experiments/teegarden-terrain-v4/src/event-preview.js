// 돌발 상황 미리보기 (2026-12-05 사운드 담당 요청): 그 상황의 플레이 화면과 소리만 바로 확인한다.
// 주소 뒤에 ?intro=0&week=3&event=flare 처럼 붙이면 3주차 화면에서 시작해, 가운데 버튼을 누르면
// 플레이 곡이 잠깐 나온 뒤(사건 전 분위기) 그 사건이 뜬다. event=good · event=bad 는 그 행성의 첫 좋은 소식 · 첫 나쁜 사건.
// 버튼을 거치는 이유: 브라우저는 한 번 누르기 전엔 소리를 막는다. 다시 보려면 버튼이 또 뜨니 한 번 더 누르면 된다.
// 평소 게임에는 아무 영향이 없다 (event= · ending= 이 없으면 아무것도 하지 않는다).
import { EVENTS } from './events.js';

// 2026-12-12: 주소로 바로 들어오면 그 주 브리핑(ORI · 안내 문장)이 열린 채라, 미리보기를 눌러도 브리핑이 남아 있다가
//   사건·엔딩이 시작될 때 갑자기 사라져 깜빡이듯 보였다 → 미리보기 버튼을 누르면 브리핑부터 평소처럼 닫고 게임 화면에서 시작한다
import { closeBriefing } from './intro.js';
const closeBrief = () => closeBriefing();

const params = new URLSearchParams(window.startParams ?? location.search);
const asked = params.get('event');
const pick = () => (asked === 'good' || asked === 'bad') ? EVENTS.find(event => event.kind === asked) : EVENTS.find(event => event.id === asked);

if (asked) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'event-preview';
  const style = document.createElement('style');
  style.textContent = `
.event-preview{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9500;font:inherit;font-size:18px;letter-spacing:.04em;color:#DCE6FF;background:#03081A;border:1px solid #3D8BFF;padding:18px 28px;line-height:1.6;cursor:var(--cur-pointer,pointer);box-shadow:0 0 24px rgba(30,110,255,.45)}
.event-preview small{display:block;font-size:13px;color:#6A8CC8}
.event-preview:hover,.event-preview:focus-visible{border-color:#8FC1FF;outline:none}
.event-preview[hidden]{display:none}`;
  document.head.append(style);

  const label = () => {
    const event = pick();
    button.innerHTML = event
      ? `▶ ${event.kind === 'good' ? '좋은 소식' : '나쁜 사건'} 「${event.name}」 미리보기<small>누르면 플레이 곡이 잠깐 나온 뒤 사건이 뜹니다 · 소리 켜짐</small>`
      : `'${asked}' 사건을 못 찾았어요<small>event= 뒤에 사건 이름(id) · good · bad 중 하나를 넣어 주세요</small>`;
  };
  label();
  document.body.append(button);
  button.addEventListener('click', () => {
    const event = pick();
    if (!event || !window.terrainEvents) return;
    button.hidden = true; closeBrief();
    // 플레이 곡이 커진 뒤(약 3초) 사건을 띄워, 곡이 바뀌는 순간까지 들리게 한다
    setTimeout(() => {
      Promise.resolve(window.terrainEvents.play(event.id)).finally(() => { setTimeout(() => { label(); button.hidden = false; }, 3500); });
    }, 3000);
  });
  window.eventPreview = { list: () => EVENTS.map(event => `${event.id} (${event.kind}) ${event.name}`) }; // 콘솔에서 사건 이름 목록 보기
}

// 엔딩 미리보기 (2026-12-12): ?intro=0&week=3&ending=1 → 버튼을 누르면 플레이 곡이 잠깐 나온 뒤 그 결말이 시작된다 (곡이 넘어가는 순간까지 확인).
//   ending=1 은 3주차에 물이 바닥난 생존 실패. 2~5 는 입주 날 게이지를 그 결말이 나오기 쉬운 값으로 넣어 본다 (선택에 따라 다른 결말이 나올 수 있다)
const endingAsked = Number(params.get('ending'));
const ENDING_TRY = {
  1: { start: { air: 34, water: 0, food: 41, power: 28 }, failed: { key: 'water', week: 3 } },
  2: { move: 'M1', start: { air: 45, water: 30, food: 50, power: 45 } },
  3: { move: 'M1', start: { air: 45, water: 42, food: 44, power: 41 } },
  4: { move: 'M1', start: { air: 60, water: 46, food: 60, power: 60 } },
  5: { move: 'M2', start: { air: 90, water: 90, food: 90, power: 90 } },
};
if (ENDING_TRY[endingAsked]) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'event-preview';
  button.innerHTML = `▶ 결말 ${endingAsked} 미리보기<small>누르면 플레이 곡이 잠깐 나온 뒤 엔딩이 시작됩니다 · 소리 켜짐 · 다시 보려면 새로고침</small>`;
  if (!asked) {
    const style = document.createElement('style');
    style.textContent = `.event-preview{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9500;font:inherit;font-size:18px;letter-spacing:.04em;color:#DCE6FF;background:#03081A;border:1px solid #3D8BFF;padding:18px 28px;line-height:1.6;cursor:var(--cur-pointer,pointer);box-shadow:0 0 24px rgba(30,110,255,.45)}.event-preview small{display:block;font-size:13px;color:#6A8CC8}.event-preview[hidden]{display:none}`;
    document.head.append(style);
  }
  document.body.append(button);
  button.addEventListener('click', () => {
    button.hidden = true; closeBrief();
    setTimeout(() => window.ending?.show({ ...ENDING_TRY[endingAsked], preview: true }), 3000);
  });
}
