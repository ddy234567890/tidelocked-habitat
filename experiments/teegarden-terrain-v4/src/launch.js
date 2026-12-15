import { canPlay } from './gameAccess.js';
import './launch.css';

function start() {
  import('./gameEntry.js').catch(error => {
    const boot = document.getElementById('boot');
    if (boot) boot.textContent = '불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.';
    console.error(error);
  });
}

// 행성 전환·다시 하기·개발용 미리보기는 접속 절차를 반복하지 않는다.
const params = new URLSearchParams(window.startParams ?? location.search);
if (!canPlay()) {
  document.body.hidden = true;
  location.replace(import.meta.env.DEV ? './site/index.html?pc-only' : './home.html?pc-only');
} else if (params.get('video') === '0' || params.get('prologue') === '0' || params.get('intro') === '0' || params.has('ending') || params.has('cards')) {
  start();
} else {
  const check = document.getElementById('launch-check');
  check.addEventListener('cancel', event => event.preventDefault());
  check.querySelector('button').onclick = () => {
    check.close();
    check.remove();
    start();
  };
  check.showModal();
}
