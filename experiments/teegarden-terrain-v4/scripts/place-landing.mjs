// vite build 뒤에 돌린다 (npm run build). 게임 소개 홈페이지를 게임 옆에 따로 둔다 (2026-12-09 사용자 요청: 링크 따로)
//   dist/index.html (게임) 은 그대로 → 주소 …/tidelocked-habitat/
//   site/index.html (소개 홈페이지) → dist/home.html → 주소 …/tidelocked-habitat/home.html
// 같은 폴더라 소개 페이지 안의 상대 경로(./web, ./archive)는 그대로 맞는다.
import { copyFile, access } from 'node:fs/promises';
const here = new URL('../', import.meta.url);
const dist = new URL('dist/', here);
await access(new URL('index.html', dist));
await copyFile(new URL('site/index.html', here), new URL('home.html', dist));
console.log('dist/index.html (게임) · dist/home.html (소개 홈페이지)');
