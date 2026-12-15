// vite build 뒤에 돌린다 (npm run build). 게임 소개 홈페이지를 게임 옆에 따로 둔다 (2026-12-09 사용자 요청: 링크 따로)
//   dist/index.html (게임) 은 그대로 → 주소 …/tidelocked-habitat/
//   site/index.html (소개 홈페이지) → dist/home.html → 주소 …/tidelocked-habitat/home.html
// 같은 폴더라 소개 페이지 안의 상대 경로(./web, ./archive)는 그대로 맞는다.
import { copyFile, access, mkdir } from 'node:fs/promises';
const here = new URL('../', import.meta.url);
const dist = new URL('dist/', here);
await access(new URL('index.html', dist));
await copyFile(new URL('site/index.html', here), new URL('home.html', dist));
await copyFile(new URL('site/making.html', here), new URL('making.html', dist)); // 제작 노트 (2026-12-15) → …/making.html
console.log('dist/index.html (게임) · dist/home.html (소개 홈페이지) · dist/making.html (제작 노트)');

// 소개 페이지의 ORI-07 홀로그램 (2026-12-15): 게임과 같은 파일을 그대로 쓴다 (따로 고치지 않도록 복사만).
// three 는 소개 페이지의 importmap 이 게임과 같은 버전(0.180.0)을 CDN 에서 불러온다
const ori = new URL('web/ori/', dist);
await mkdir(ori, { recursive: true });
for (const [from, to] of [['src/oriHolo.js', 'oriHolo.js'], ['src/ori-sparkle.js', 'ori-sparkle.js'], ['src/models/ori-droid.glb', 'ori-droid.glb']])
  await copyFile(new URL(from, here), new URL(to, ori));
console.log('dist/web/ori/ (ORI-07 홀로그램: oriHolo.js · ori-sparkle.js · ori-droid.glb)');

// 정적 아카이브도 개발 서버와 같은 경로로 게임의 카드 모듈을 불러온다.
await mkdir(new URL('src/', dist), { recursive: true });
await copyFile(new URL('src/shareCard.js', here), new URL('src/shareCard.js', dist));
await copyFile(new URL('src/gameAccess.js', here), new URL('src/gameAccess.js', dist));
