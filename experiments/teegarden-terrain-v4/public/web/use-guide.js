// 소개·제작 노트에서 같은 이용 안내를 연다.
const guide = document.createElement('dialog');
guide.id = 'use-guide';
guide.setAttribute('aria-labelledby', 'use-title');
guide.innerHTML = `
  <header><div><small>ORI-07　/　FIELD GUIDE</small><h2 id="use-title">탐사 이용 안내</h2></div><form method="dialog"><button aria-label="안내 닫기">✕</button></form></header>
  <div class="use-list">
  <details><summary><span>01</span>접속 환경</summary><div>
    <p>마우스와 키보드가 있는 PC에서 접속하세요.<br>터치 기기는 지원하지 않습니다.<br>3D 화면에는 WebGL&nbsp;2가 필요합니다.</p>
    <p>연결 상태에 따라 로딩이 길어질 수 있습니다.<br>화면이 뜨지 않으면 브라우저 업데이트와 그래픽 가속 설정을 확인하세요.</p></div></details>
  <details><summary><span>02</span>화면과 소리</summary><div>
    <p>화면 점멸과 빠른 이동, 효과음이 있습니다. 불편하면 플레이를 멈추세요. 프롤로그는 건너뛸 수 있습니다.</p></div></details>
  <details><summary><span>03</span>선택과 저장</summary><div>
    <p>선택지를 비교한 뒤 결정하세요. 확정하면 되돌릴 수 없습니다. 돌발 사건에는 제한 시간이 있습니다.</p>
    <p>새로고침하면 진행 중인 탐사는 초기화됩니다. 지난 선택 일부와 도감·결말 기록, 소리 설정은 브라우저에 남을 수 있습니다.</p></div></details>
  <details><summary><span>04</span>기록 공개</summary><div>
    <p>실명도 사용할 수 있습니다. 연락처, 생년월일, 타인의 정보와 욕설은 입력하지 마세요. 이름을 남기지 않으려면 게스트로 접속하세요.</p>
    <p>아카이브 공개 버튼을 누르면 이름·행성·선택·결말·자원 수치와 게임 장면이 Google 시트에 저장되고 누구나 열람·다운로드할 수 있습니다. 타인의 기록을 무단으로 재게시하지 마세요.</p>
    <p>인스타그램에는 미리보기에서 게시를 확인한 경우에만 이름과 결과 카드가 올라갑니다. 브라우저 기록을 지워도 공개한 기록은 남습니다.</p>
    <p><a href="https://www.instagram.com/nowhere.left.to.go_7777/" target="_blank" rel="noopener noreferrer">삭제 요청 · 공식 인스타그램 ↗</a><br>카드 또는 게시물 링크를 DM으로 보내 주세요.</p></div></details>
  <details><summary><span>05</span>자료와 설정</summary><div>
    <p>행성 정보는 관측 자료와 기후 모델을 참고했습니다. 자원 소모, 대원 상태와 생존 판정은 게임용 설정입니다.</p></div></details>
  </div>`;
document.body.append(guide);
document.querySelectorAll('[data-use-guide]').forEach(button => {
  button.addEventListener('click', () => {
    guide.querySelectorAll('details').forEach((item,index) => { item.open = index === 0; });
    guide.showModal();
    guide.querySelector('.use-list').scrollTop = 0;
  });
});
