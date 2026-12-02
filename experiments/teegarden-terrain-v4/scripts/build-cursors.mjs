// 마우스 포인터 묶음 만들기 (2026-12-02)
// src/cursors/*.svg 를 데이터 주소로 바꿔 src/cursor.css 와 접속 화면(public/web/prologue-access.html)에 넣는다.
// 데이터 주소로 넣는 이유: GitHub Pages 하위 경로 · 독립 HTML(deliver.mjs) · iframe 어디서든 같은 그림이 뜨게.
// 그림을 고치면: node scripts/build-cursors.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
// 이름: [파일, 가리키는 점 x y, 그림을 못 쓸 때 대신 쓸 기본 모양]
const SET = {
  default: ['default', 3, 2, 'default'],
  pointer: ['pointer', 3, 2, 'pointer'],
  rotate: ['rotate', 16, 16, 'grab'],
  grabbing: ['grabbing', 16, 16, 'grabbing'],
  crosshair: ['crosshair', 16, 16, 'crosshair'],
  wait: ['wait', 16, 16, 'wait'],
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
/* 3D 화면: 끌어서 돌리기 */
#canvas-host canvas { cursor: var(--cur-rotate); }
#canvas-host canvas:active { cursor: var(--cur-grabbing); }
`;
writeFileSync(new URL('src/cursor.css', root), css);

const page = new URL('public/web/prologue-access.html', root);
const html = readFileSync(page, 'utf8');
const block = `<style id="cursors">/* 자동 생성: scripts/build-cursors.mjs */\n:root{\n${vars}\n}\nhtml,body{cursor:var(--cur-default)}\n</style>`;
const next = /<style id="cursors">[\s\S]*?<\/style>/.test(html)
  ? html.replace(/<style id="cursors">[\s\S]*?<\/style>/, block)
  : html.replace('</head>', block + '\n</head>');
writeFileSync(page, next);
console.log('cursor.css + prologue-access.html 갱신');
