// vite build 뒤에 돌린다 (npm run build). 게임 사이트 첫 화면을 소개 페이지로 바꾼다 (2026-12-06 사용자 요청)
//   dist/index.html (게임)      → dist/play.html   같은 폴더라 게임 안의 상대 경로(./assets, ./web, ./archive)는 그대로 맞는다
//   site/index.html (소개 페이지) → dist/index.html
// 게임 코드는 다시 시작할 때 location.pathname 을 쓰므로 play.html 에 그대로 머문다.
import { rename, copyFile, access } from 'node:fs/promises';
const here = new URL('../', import.meta.url);
const dist = new URL('dist/', here);
await access(new URL('index.html', dist));
await rename(new URL('index.html', dist), new URL('play.html', dist));
await copyFile(new URL('site/index.html', here), new URL('index.html', dist));
console.log('dist/play.html (게임) · dist/index.html (소개 페이지)');
