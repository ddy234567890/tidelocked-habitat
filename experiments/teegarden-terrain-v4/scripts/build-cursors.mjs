// 마우스 포인터 묶음 만들기 (2026-12-02, 사용자 레퍼런스 이미지 모양을 게임 색으로)
// src/cursors/*.svg 를 데이터 주소로 바꿔 src/cursor.css 와 접속 화면(public/web/prologue-access.html)에 넣는다.
// 데이터 주소로 넣는 이유: GitHub Pages 하위 경로 · 독립 HTML(deliver.mjs) · iframe 어디서든 같은 그림이 뜨게.
// 그림을 고치면: node scripts/build-cursors.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
// 이름: [파일, 가리키는 점 x y, 그림을 못 쓸 때 대신 쓸 기본 모양]
const SET = {
  default: ['default', 10, 9, 'default'],        // 기본 (일반 상태)
  pointer: ['pointer', 10, 9, 'pointer'],        // 호버 (누를 수 있는 곳 위)
  click: ['click', 10, 9, 'pointer'],            // 클릭 (누르는 중)
  'not-allowed': ['not-allowed', 10, 9, 'not-allowed'], // 비활성 (지금은 못 누름)
  crosshair: ['crosshair', 16, 16, 'crosshair'],  // 선택 (자리 고르기)
  wait: ['wait', 16, 16, 'wait'],               // 작업 중
  ew: ['ew', 16, 16, 'ew-resize'],
};
const uri = svg => 'data:image/svg+xml,' + encodeURIComponent(svg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, ' ').trim()).replace(/'/g, '%27');
const vars = Object.entries(SET).map(([name, [file, x, y, fb]]) =>
  `  --cur-${name}: url("${uri(readFileSync(new URL(`src/cursors/${file}.svg`, root), 'utf8'))}") ${x} ${y}, ${fb};`).join('\n');

const css = `/* 마우스 포인터 (홀로그램 HUD). 자동 생성 — 그림은 src/cursors/*.svg, 다시 만들기: node scripts/build-cursors.mjs */
:root {
${vars}
}
html, body { cursor: var(--cur-default); }
/* 누르는 동안은 어디서나 '클릭' 모양 (3D 화면을 끌어 돌릴 때도) — 못 누르는 단추는 '비활성' */
html:active, html :active { cursor: var(--cur-click); }
button:disabled:active { cursor: var(--cur-not-allowed); }  /* 못 누르는 단추는 누를 때도 비활성 모양 (탭 · 단계 표시는 기본 모양 그대로) */
`;
writeFileSync(new URL('src/cursor.css', root), css);

const page = new URL('public/web/prologue-access.html', root);
const html = readFileSync(page, 'utf8');
const block = `<style id="cursors">/* 자동 생성: scripts/build-cursors.mjs */\n:root{\n${vars}\n}\nhtml,body{cursor:var(--cur-default)}\nhtml:active,html :active{cursor:var(--cur-click)}\nbutton:disabled:active{cursor:var(--cur-not-allowed)}\n</style>`;
const next = /<style id="cursors">[\s\S]*?<\/style>/.test(html)
  ? html.replace(/<style id="cursors">[\s\S]*?<\/style>/, block)
  : html.replace('</head>', block + '\n</head>');
writeFileSync(page, next);
console.log('cursor.css + prologue-access.html 갱신');
