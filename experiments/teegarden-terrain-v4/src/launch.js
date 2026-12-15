import { canPlay } from './gameAccess.js';

// 주소를 직접 열 때도 PC 판정 전에는 게임 모듈을 실행하지 않는다.
if (canPlay()) {
  import('./gameEntry.js');
} else {
  document.body.hidden = true;
  location.replace(import.meta.env.DEV ? './site/index.html?pc-only' : './home.html?pc-only');
}
