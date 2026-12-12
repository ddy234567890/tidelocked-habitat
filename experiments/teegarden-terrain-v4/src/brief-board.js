import { PLANET } from './planets/index.js';
import { lecture } from './planet-brief.js';
import { temperatureColor } from './palette.js';

// 1주차 ORI 강의의 "설명 판" (2026-12-12 사용자 요청: 인강처럼 대사 위에 그림으로 설명).
// 대사 칸(.bx-say) 바로 위에 뜨는 홀로그램 판. 장(page)의 art 종류마다 그림이 하나씩 있고,
// ORI 가 대사를 한 줄씩 찍을 때마다('ori:line' 의 index: 0 = 첫마디, 1~ = 설명 줄) 그 줄에 맞는 부분이 그려진다.
// 다 찍히거나 눌러서 넘기면('ori:talk-end') 전부 보인다. 글은 planet-brief.json 의 글(art · notes · say)만 쓰고 새 숫자를 넣지 않는다.
// 색은 화면 토큰(파랑 #8FC1FF · #3D8BFF, 크림 #E8DFC8, 경고 주황 #FF993D)과 palette.js 의 temperatureColor.
const NS = 'http://www.w3.org/2000/svg';
const W = 680, H = 230;
const TEMP_RANGE = [12, 66]; // CLAUDE.md: 밤 쪽 최저 12°C ↔ 낮 쪽 최고 66°C
const hex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const num = text => { const m = String(text ?? '').replace('−', '-').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}
/** 줄(step)이 찍힐 때 나타나는 묶음. delay 는 같은 줄 안에서 차례로 나타나게 */
function part(step, children, delay = 0, cls = '', until) {
  const g = svgEl('g', { class: 'bd-part ' + cls, 'data-step': step, style: `--d:${delay}ms` });
  if (until != null) g.dataset.until = until; // 이 줄부터는 다시 숨는다 (자리를 메모에 내준다)
  g.append(...children);
  return g;
}
const text = (x, y, value, cls = '', anchor = 'middle') => svgEl('text', { x, y, 'text-anchor': anchor, class: 'bd-t ' + cls }, value);

let board = null, current = -1;
function ensureBoard() {
  if (board) return board;
  const bubble = document.querySelector('#intro-brief .bubble.bx-say');
  if (!bubble) return null;
  board = document.createElement('div');
  board.className = 'brief-board';
  board.setAttribute('aria-hidden', 'true'); // 같은 내용을 대사 글이 말해 준다
  board.hidden = true;
  bubble.append(board);
  return board;
}

// ── 장마다 그림 ──
function dotsPattern(id, cls) {
  const p = svgEl('pattern', { id, width: 5, height: 5, patternUnits: 'userSpaceOnUse' });
  p.append(svgEl('rect', { width: 2, height: 2, class: cls }));
  return p;
}

/** 첫 장 (그림 없음): ORI 소개 + 앞으로 이야기할 것 (뒤 장들의 첫마디를 차례로) */
function drawIntro(pages, svg) {
  const items = pages.slice(1).map(p => p.say);
  svg.append(
    part(0, [
      svgEl('circle', { cx: 92, cy: 108, r: 58, class: 'bd-ring' }),
      svgEl('circle', { cx: 92, cy: 108, r: 46, class: 'bd-ring dim' }),
      svgEl('rect', { x: 62, y: 92, width: 60, height: 26, rx: 12, class: 'bd-visor' }),
      svgEl('rect', { x: 74, y: 98, width: 7, height: 14, rx: 3.5, class: 'bd-eye' }),
      svgEl('rect', { x: 103, y: 98, width: 7, height: 14, rx: 3.5, class: 'bd-eye' }),
      text(92, 196, 'ORI-07', 'bd-big'),
    ]),
    ...items.map((say, i) => part(2, [
      svgEl('rect', { x: 196, y: 26 + i * 46, width: 30, height: 30, class: 'bd-num-box' }),
      text(211, 47 + i * 46, String(i + 1), 'bd-num'),
      text(240, 47 + i * 46, say, 'bd-item', 'start'),
    ], 220 * i)),
  );
}

/** 낮과 밤 (2026-12-13 처음 하는 사람도 알아보게):
 *  왼쪽 = 별 둘레를 도는 행성. 행성이 돌아도 밝은 면(과 그 위 기지 점)은 늘 별 쪽 → "늘 같은 면이 별을 향해"
 *  가운데 = 그 행성을 크게: 해 표시가 있는 낮 쪽 · 경계 · 달 표시가 있는 밤 쪽
 *  오른쪽 = 첫마디(지구와 크기)가 나올 땐 지구와 나란히, 마지막 줄 뒤엔 메모 */
function drawSides(page, svg) {
  const { art } = lecture, sx = 112, sy = 110, orbit = 82, cx = 362, cy = 100, r = 60;
  const bits = (page.notes ?? []).flatMap(n => n.split(' · ')), year = bits.find(b => /1년/.test(b)), rest = bits.filter(b => b !== year).flatMap(b => b.split(', ')); // 긴 메모는 쉼표에서 줄을 나눈다
  const last = Math.max(1, page.lines.length);
  // 도는 행성: 별 중심을 축으로 통째로 돌린다 → 밝은 반쪽이 늘 별을 본다 (조석 고정)
  const spin = svgEl('g', { class: 'bd-orbit-spin', style: `transform-origin:${sx}px ${sy}px` });
  const px = sx + orbit;
  spin.append(
    svgEl('circle', { cx: px, cy: sy, r: 15, class: 'bd-night' }),
    svgEl('path', { d: `M${px} ${sy - 15} A15 15 0 0 0 ${px} ${sy + 15} Z`, class: 'bd-day' }),
    svgEl('circle', { cx: px - 9, cy: sy, r: 3, class: 'bd-base' }),
  );
  const sun = (x, y) => [svgEl('circle', { cx: x, cy: y, r: 6, class: 'bd-arrow' }),
    ...Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4; return svgEl('line', { x1: x + Math.cos(a) * 9, y1: y + Math.sin(a) * 9, x2: x + Math.cos(a) * 13, y2: y + Math.sin(a) * 13, class: 'bd-ray' }); })];
  const moon = (x, y) => [svgEl('path', { d: `M${x + 3} ${y - 9} A9 9 0 1 0 ${x + 3} ${y + 9} A7 7 0 1 1 ${x + 3} ${y - 9} Z`, class: 'bd-moon' })];
  svg.append(
    svgEl('defs', {}, null),
    // 가운데: 크게 본 행성 (첫마디 — 지구와 크기)
    part(0, [
      svgEl('circle', { cx, cy, r, class: 'bd-night' }),
      svgEl('path', { d: `M${cx} ${cy - r} A${r} ${r} 0 0 0 ${cx} ${cy + r} Z`, class: 'bd-day' }),
    ]),
    // 오른쪽: 지구와 나란히 (메모가 나오면 비킨다)
    part(0, [
      svgEl('circle', { cx: 525, cy: 92, r: 34, class: 'bd-earth' }),
      text(525, 150, '지구'),
      text(582, 99, '≈', 'bd-big'),
      svgEl('circle', { cx: 638, cy: 92, r: 34, class: 'bd-night' }),
      svgEl('path', { d: 'M638 58 A34 34 0 0 0 638 126 Z', class: 'bd-day' }),
      text(638, 150, PLANET.id),
    ], 300, 'bd-until', last),
    // 왼쪽: 별과 궤도, 도는 행성 (늘 같은 면이 별을 향해)
    part(1, [
      svgEl('circle', { cx: sx, cy: sy, r: orbit, class: 'bd-orbit' }),
      svgEl('circle', { cx: sx, cy: sy, r: 24, class: 'bd-sun', fill: 'url(#bd-sun-dots)' }),
      spin,
    ]),
    part(1, [
      svgEl('line', { x1: cx, y1: cy - r - 8, x2: cx, y2: cy + r + 8, class: 'bd-edge' }),
      ...sun(cx - r * 0.5, cy - r - 4), ...moon(cx + r * 0.5, cy - r - 4),
      text(cx - 52, cy + r + 28, art.daySide),
      text(cx, cy + r + 28, art.edge, 'bd-cream'),
      text(cx + 52, cy + r + 28, art.nightSide),
      svgEl('path', { d: `M${cx - r - 34} ${cy - 18} l14 18 l-14 18`, class: 'bd-chev' }), // 별 쪽에서 오는 빛
    ], 350),
    part(last, year ? [text(sx, sy + orbit + 26, year, 'bd-cream')] : [], 200),
    ...notesColumn(page, 470, rest),
  );
  svg.querySelector('defs').append(dotsPattern('bd-sun-dots', 'bd-sun-dot'));
}

/** 메모(notes)를 ' · ' 로 나눠 오른쪽에 한 줄씩 — 마지막 설명 줄이 찍힐 때 차례로 */
function notesColumn(page, x, bits = (page.notes ?? []).flatMap(n => n.split(' · '))) {
  const step = Math.max(1, page.lines.length);
  bits = bits.slice(0, 3);
  return bits.map((bit, i) => part(step, [
    svgEl('rect', { x, y: 58 + i * 46 - 20, width: 4, height: 28, class: 'bd-num-box' }),
    text(x + 16, 58 + i * 46, bit, 'bd-cream', 'start'),
  ], 300 + 260 * i));
}

/** 기온: 낮 쪽 ↔ 밤 쪽 띠. 줄마다 표시가 그 자리로 옮겨 간다 */
function drawTemps(page, svg) {
  const { art } = lecture, x0 = 70, x1 = 610, y = 120;
  const dayT = num(art.day), nightT = num(art.night), meanT = num(art.mean);
  const [hot, cold] = [dayT ?? meanT ?? TEMP_RANGE[1], nightT ?? meanT ?? TEMP_RANGE[0]];
  const grad = svgEl('linearGradient', { id: 'bd-temp', x1: 0, x2: 1, y1: 0, y2: 0 });
  for (let k = 0; k <= 6; k++) grad.append(svgEl('stop', { offset: k / 6, 'stop-color': hex(temperatureColor(hot + (cold - hot) * k / 6, TEMP_RANGE)) }));
  const defs = svgEl('defs'); defs.append(grad);
  // 1번째 설명 줄은 낮 쪽, 2번째는 밤 쪽 (줄이 하나뿐이면 둘 다 그 줄에)
  const nightStep = page.lines.length >= 2 ? 2 : 1;
  svg.append(defs,
    part(0, [
      svgEl('rect', { x: x0, y, width: x1 - x0, height: 18, rx: 9, fill: 'url(#bd-temp)', class: 'bd-bar' }),
      ...standIcon(x0 + 10, y + 45, true), text(x0 + 26, y + 50, art.daySide, '', 'start'),
      ...standIcon(x1 - 10, y + 45, false), text(x1 - 26, y + 50, art.nightSide, '', 'end'),
    ]),
    part(1, [svgEl('path', { d: `M${x0 + 14} ${y - 8} l-9 -14 h18 Z`, class: 'bd-pin' }), text(x0, y - 34, art.day, 'bd-big', 'start')]),
    part(nightStep, [svgEl('path', { d: `M${x1 - 14} ${y - 8} l-9 -14 h18 Z`, class: 'bd-pin' }), text(x1, y - 34, art.night, 'bd-big', 'end')], 120),
    part(nightStep, [svgEl('line', { x1: (x0 + x1) / 2, y1: y - 4, x2: (x0 + x1) / 2, y2: y + 26, class: 'bd-tick' }), text((x0 + x1) / 2, y + 50, art.mean, 'bd-cream')], 700),
  );
}

/** 작은 행성 (왼쪽 반 = 낮) 위에 서 있는 자리 점: 낮 쪽이면 밝은 반, 밤 쪽이면 어두운 반 */
function standIcon(x, y, day) {
  return [svgEl('circle', { cx: x, cy: y, r: 10, class: 'bd-night' }), svgEl('path', { d: `M${x} ${y - 10} A10 10 0 0 0 ${x} ${y + 10} Z`, class: 'bd-day' }),
    svgEl('circle', { cx: x + (day ? -5 : 5), cy: y, r: 2.6, class: 'bd-base' })];
}

/** 공기: 지구와 이 행성의 산소 막대. 모자란 만큼은 주황 점선 칸 */
function drawAir(page, svg) {
  const { art } = lecture, note = page.notes?.join(' ') ?? '';
  const here = num((art.air ?? '').match(/산소 약 [\d.]+/)?.[0]), earth = num(note.match(/지구 약 [\d.]+/)?.[0]);
  if (here == null || earth == null) return drawFallback(page, svg);
  const base = 190, full = 140, bw = 70, xe = 110, xh = 270, hE = full, hH = full * here / earth;
  svg.append(
    part(0, [
      svgEl('line', { x1: 60, y1: base, x2: 390, y2: base, class: 'bd-ground' }),
      svgEl('rect', { x: xe, y: base - hE, width: bw, height: hE, class: 'bd-o2 earth' }),
      text(xe + bw / 2, base - hE - 12, `약 ${earth}%`, 'bd-big'),
      text(xe + bw / 2, base + 24, '지구'),
      svgEl('rect', { x: xh, y: base - hE, width: bw, height: hE, class: 'bd-o2 slot' }),
      text(xh + bw / 2, base + 24, 'TEEGARDEN ' + PLANET.id),
    ]),
    part(1, [
      svgEl('rect', { x: xh, y: base - hH, width: bw, height: hH, class: 'bd-o2 here' }),
      text(xh + bw / 2, base - hH - 12, `약 ${here}%`, 'bd-big bd-warn'),
      svgEl('rect', { x: xh + 4, y: base - hE + 4, width: bw - 8, height: hE - hH - 8, class: 'bd-gap' }),
    ], 200),
    // 오른쪽: 대기(1기압 · 산소) 와 메모의 나머지 (한 명 하루 …)
    ...notesColumn(page, 430, [art.air, ...(page.notes ?? []).flatMap(n => n.split(' · ')).slice(1)].filter(Boolean)),
  );
}

/** 물: 낮 쪽 · 경계 · 밤 쪽 단면에 물이 있는 자리 (얼음 · 호수 · 땅속) */
function drawWater(page, svg) {
  const { art } = lecture, g = 150;
  const xs = { day: 130, edge: 340, night: 550 };
  const icon = (x, label) => {
    if (/얼음/.test(label)) return [0, 1, 2].map(i => svgEl('path', { d: hexPath(x - 22 + i * 22, g - 14 - (i % 2) * 14, 11), class: 'bd-ice' }));
    if (/호수/.test(label)) return [svgEl('path', { d: `M${x - 52} ${g} Q${x} ${g + 46} ${x + 52} ${g} Z`, class: 'bd-lake' }),
      ...[0, 1].map(i => svgEl('path', { d: `M${x - 28 + i * 8} ${g + 12 + i * 10} q8 -6 16 0 t16 0 t16 0`, class: 'bd-wave' }))];
    if (/땅속/.test(label)) return [svgEl('line', { x1: x - 70, y1: g + 40, x2: x + 70, y2: g + 40, class: 'bd-aquifer' }),
      ...[-30, 0, 30].map(dx => svgEl('path', { d: dropPath(x + dx, g + 28), class: 'bd-drop' }))];
    return [svgEl('path', { d: dropPath(x, g - 20), class: 'bd-drop' })];
  };
  svg.append(
    part(0, [
      svgEl('rect', { x: 20, y: g, width: 640, height: H - g - 6, class: 'bd-soil' }),
      svgEl('line', { x1: 20, y1: g, x2: 660, y2: g, class: 'bd-ground' }),
      svgEl('line', { x1: 235, y1: 36, x2: 235, y2: g, class: 'bd-split' }),
      svgEl('line', { x1: 445, y1: 36, x2: 445, y2: g, class: 'bd-split' }),
      text(xs.day, 46, art.daySide), text(xs.edge, 46, art.edge, 'bd-cream'), text(xs.night, 46, art.nightSide),
    ]),
    ...(art.water ?? []).map(({ at, text: label }, i) => {
      const x = xs[at] ?? xs.edge;
      return part(Math.min(1, page.lines.length), [...icon(x, label), text(x, /땅속|호수/.test(label) ? g + 72 : g + 30, label, 'bd-big')], 450 * i);
    }),
  );
}
const hexPath = (x, y, s) => Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 3 * k + Math.PI / 6; return `${k ? 'L' : 'M'}${(x + s * Math.cos(a)).toFixed(1)} ${(y + s * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
const dropPath = (x, y) => `M${x} ${y - 12} C${x + 9} ${y - 2} ${x + 9} ${y + 8} ${x} ${y + 8} C${x - 9} ${y + 8} ${x - 9} ${y - 2} ${x} ${y - 12} Z`;

/** 그림 종류를 모르는 장: 메모를 큰 글자로 */
function drawFallback(page, svg) {
  (page.notes ?? []).forEach((note, i) => svg.append(part(Math.min(i + 1, page.lines.length), [text(W / 2, 90 + i * 44, note, 'bd-big')], 200 * i)));
}

const DRAW = { sides: drawSides, temps: drawTemps, air: drawAir, water: drawWater };

/** 강의 한 장의 설명 판. pages 가 없으면(2주차부터) 판을 숨긴다. animate 가 아니면 다 그려진 채로 */
export function showBoard(pages, index, { animate = true } = {}) {
  const el = ensureBoard();
  if (!el) return;
  const page = pages?.[index];
  if (!page) { el.hidden = true; current = -1; return; }
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bd-svg' });
  if (index === 0 && !page.art) drawIntro(pages, svg);
  else (DRAW[page.art] ?? drawFallback)(page, svg);
  el.replaceChildren(svg);
  el.hidden = false;
  place();
  el.classList.remove('bd-in'); void el.offsetWidth; el.classList.add('bd-in');
  current = animate ? -1 : 99;
  reveal();
}
/** 판 아래끝을 WEEK 탭 위로: 대사 칸 위쪽에서 탭 위쪽까지 + 12px 만큼 띄운다 (대사 칸은 움직이는 중일 수 있어 칸 자리는 offsetTop 으로 잰다) */
function place() {
  const bubble = board?.parentElement, body = bubble?.offsetParent, tabs = document.querySelector('#intro-brief .tabs');
  if (!body || !tabs) return;
  const bubbleTop = body.getBoundingClientRect().top + bubble.offsetTop, tabsTop = tabs.getBoundingClientRect().top;
  if (tabsTop < bubbleTop) board.style.setProperty('--bd-lift', Math.round(bubbleTop - tabsTop + 12) + 'px');
}
addEventListener('resize', () => { if (board && !board.hidden) place(); });
function reveal() {
  board?.querySelectorAll('.bd-part').forEach(g => g.classList.toggle('on', Number(g.dataset.step) <= current && !(g.dataset.until && current >= Number(g.dataset.until))));
}
export function boardStep(step) { if (board && !board.hidden && step > current) { current = step; reveal(); } }
export function boardAll() { boardStep(99); }
export function hideBoard() { if (board) { board.hidden = true; current = -1; } }

document.addEventListener('ori:line', ({ detail }) => boardStep(detail?.index ?? 0));
document.addEventListener('ori:talk-end', boardAll);
