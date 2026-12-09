// 돌발 상황 미리보기 (2026-12-05 사운드 담당 요청): 그 상황의 플레이 화면과 소리만 바로 확인한다.
// 주소 뒤에 ?intro=0&week=3&event=flare 처럼 붙이면 3주차 화면에서 시작해, 가운데 버튼을 누르면
// 플레이 곡이 잠깐 나온 뒤(사건 전 분위기) 그 사건이 뜬다. event=good · event=bad 는 그 행성의 첫 좋은 소식 · 첫 나쁜 사건.
// 버튼을 거치는 이유: 브라우저는 한 번 누르기 전엔 소리를 막는다. 다시 보려면 버튼이 또 뜨니 한 번 더 누르면 된다.
// 평소 게임에는 아무 영향이 없다 (event= 가 없으면 아무것도 하지 않는다).
import { EVENTS } from './events.js';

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
    button.hidden = true;
    // 플레이 곡이 커진 뒤(약 3초) 사건을 띄워, 곡이 바뀌는 순간까지 들리게 한다
    setTimeout(() => {
      Promise.resolve(window.terrainEvents.play(event.id)).finally(() => { setTimeout(() => { label(); button.hidden = false; }, 3500); });
    }, 3000);
  });
  window.eventPreview = { list: () => EVENTS.map(event => `${event.id} (${event.kind}) ${event.name}`) }; // 콘솔에서 사건 이름 목록 보기
}
