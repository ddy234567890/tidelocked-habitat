import { PLANET } from './planets/index.js';
import { lecture } from './planet-brief.js';
import { pale } from './palette.js';
import { drawPlanet, drawStar, drawAir, drawOrbit, drawLead, drawGlyph } from './pixelPlanet.js';

// 1주차 ORI 강의의 설명 그림 (2026-12-12 사용자 요청: 인강처럼 대사 위에 그림으로 설명).
// 2026-12-15 사용자 요청: 테두리 창을 없애고 소개 홈페이지 같은 도트 행성으로. 색은 페일블루 단색, 글은 이름과 숫자만 (나머지는 ORI 대사가 말한다).
// 첫 장(ORI 소개)에는 그림이 없다. 장(page)의 art 종류마다 그림이 하나씩 있고,
// ORI 가 대사를 한 줄씩 찍을 때마다('ori:line' 의 index: 0 = 첫마디, 1~ = 설명 줄) 그 줄에 맞는 부분이 점 무늬로 맺힌다.
// 다 찍히거나 눌러서 넘기면('ori:talk-end') 전부 보인다. 숫자는 planet-brief.json 의 글에서만 가져온다.
const NS = 'http://www.w3.org/2000/svg';
const W = 680, H = 230;          // 그림 좌표. 글(svg)과 도트(canvas)가 같은 좌표를 쓴다
const FADE = 0.7;                // 한 부분이 맺히는 시간(초)
const NAME = 'Teegarden ' + PLANET.id;
const ALL = 99;

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}
/** 글 한 줄. step 번째 대사가 찍힐 때 나타나고, until 번째부터는 다시 숨는다 */
function label(step, x, y, value, { big = false, anchor = 'middle', until } = {}) {
  const node = svgEl('text', { x, y, 'text-anchor': anchor, class: 'bd-part bd-t' + (big ? ' bd-big' : ''), 'data-step': step }, value);
  if (until != null) node.dataset.until = until;
  return node;
}
const pick = (text, pattern) => String(text ?? '').match(pattern)?.[0];

// ── 장마다 { labels: 글, paint(p): 도트 } ──
// p.show(step, until) = 그 부분이 맺힌 정도 0~1, p.x · p.y · p.s = 그림 좌표 → 캔버스 픽셀, p.t = 초

/** 크기 · 낮과 밤 · 1년: 첫마디가 지구 이야기면 지구와 나란히 → 별 둘레를 도는 행성 (늘 같은 면이 별을 본다) */
function sides(page) {
  const R = 88, cy = 98, xa = 170, xb = 490, vsEarth = /지구/.test(page.say);
  const year = pick(page.lines.join(' '), /약 [\d.]+일/), yearStep = page.lines.findIndex(l => /1년/.test(l)) + 1;
  return {
    labels: [
      ...(vsEarth ? [label(0, xa, 222, '지구', { until: 1 })] : []),
      label(0, xb, 222, NAME),
      ...(year ? [label(yearStep, xa, 222, '1년 ' + year)] : []),
    ],
    paint(p) {
      if (vsEarth) drawPlanet(p.img, p.x(xa), p.y(cy), p.s(R), 'earth', { rot: p.t * .12, show: p.show(0, 1) });
      const orbit = p.show(1), a = -p.t * .7, orbitR = 80, ox = xa + Math.cos(a) * orbitR, oy = cy + Math.sin(a) * orbitR;
      drawOrbit(p.img, p.x(xa), p.y(cy), p.s(orbitR), orbit);
      drawStar(p.img, p.x(xa), p.y(cy), p.s(24), orbit);
      drawPlanet(p.img, p.x(ox), p.y(oy), p.s(17), PLANET.id, { light: [-Math.cos(a), Math.sin(a), .15], show: orbit });
      drawPlanet(p.img, p.x(xb), p.y(cy), p.s(R), PLANET.id, { show: p.show(0) });
    },
  };
}

/** 기온: 행성의 밝은 쪽과 어두운 쪽에 온도. 온도가 하나뿐이면 행성 아래에 */
function temps(page) {
  const { art } = lecture, degree = /약 [−-]?[\d.]+°C/, day = pick(art.day, degree), night = pick(art.night, degree), mean = pick(art.mean, degree);
  const both = day && night, R = both ? 88 : 78, cx = W / 2, cy = both ? 110 : 96, nightStep = Math.min(2, page.lines.length);
  return {
    labels: both
      ? [label(1, cx - 170, cy + 9, day, { big: true, anchor: 'end' }), label(nightStep, cx + 170, cy + 9, night, { big: true, anchor: 'start' })]
      : mean ? [label(1, cx, 218, mean, { big: true })] : [],
    paint(p) {
      drawPlanet(p.img, p.x(cx), p.y(cy), p.s(R), PLANET.id, { show: p.show(0) });
      if (!both) return;
      drawLead(p.img, p.x(cx - R - 12), p.y(cy), p.x(cx - 158), p.y(cy), p.show(1));
      drawLead(p.img, p.x(cx + R + 12), p.y(cy), p.x(cx + 158), p.y(cy), p.show(nightStep));
    },
  };
}

/** 공기: 지구와 이 행성. 둘레 점의 빽빽함이 산소 비율 그대로다 */
function air(page) {
  const percent = (text, pattern) => Number(pick(pick(text, pattern), /[\d.]+/));
  const here = percent(lecture.art.air, /산소 약 [\d.]+/), earth = percent(page.notes?.join(' '), /지구 약 [\d.]+/);
  if (!here || !earth) return { labels: [], paint(p) { drawPlanet(p.img, p.x(W / 2), p.y(100), p.s(78), PLANET.id, { show: p.show(0) }); } };
  const R = 60, cy = 88, xa = 170, xb = 490, dense = 1;
  return {
    labels: [label(0, xa, 196, '지구'), label(0, xb, 196, NAME), label(1, xa, 224, `약 ${earth}%`, { big: true }), label(1, xb, 224, `약 ${here}%`, { big: true })],
    paint(p) {
      drawAir(p.img, p.x(xa), p.y(cy), p.s(R), dense, p.show(0));
      drawAir(p.img, p.x(xb), p.y(cy), p.s(R), dense * here / earth, p.show(0));
      drawPlanet(p.img, p.x(xa), p.y(cy), p.s(R), 'earth', { rot: p.t * .12, show: p.show(0) });
      drawPlanet(p.img, p.x(xb), p.y(cy), p.s(R), PLANET.id, { show: p.show(0) });
    },
  };
}

const GLYPH = {
  얼음: ['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'],
  호수: ['.........', '.##...##.', '#..###..#', '.........', '.##...##.', '#..###..#'],
  땅속: ['...#...', '..###..', '..###..', '.#####.', '.#####.', '..###..'],
};
/** 물: 낮 쪽 · 경계 · 밤 쪽 어디에 어떤 물이 있는지 행성 위에 짚는다 */
function water() {
  const R = 88, cx = W / 2, cy = 108;
  const spots = { day: { x: cx - 52, y: cy - 20, lx: cx - 158, ly: cy - 20, anchor: 'end' }, edge: { x: cx + 8, y: cy + 46, lx: cx + 128, ly: cy + 84, anchor: 'start' }, night: { x: cx + 54, y: cy - 20, lx: cx + 158, ly: cy - 20, anchor: 'start' } };
  const items = (lecture.art.water ?? []).map(({ at, text }) => ({ ...(spots[at] ?? spots.edge), name: text.split(' · ')[0] }));
  return {
    labels: items.map(({ lx, ly, anchor, name }) => label(1, lx + (anchor === 'end' ? -12 : 12), ly + 8, name, { big: true, anchor })),
    paint(p) {
      drawPlanet(p.img, p.x(cx), p.y(cy), p.s(R), PLANET.id, { show: p.show(0) });
      const show = p.show(1);
      items.forEach(({ x, y, lx, ly, name }) => {
        if (show > 0) drawLead(p.img, p.x(x), p.y(y), p.x(lx), p.y(ly), show);
        drawGlyph(p.img, p.x(x), p.y(y), GLYPH[name] ?? GLYPH.땅속, show);
      });
    },
  };
}

const SCENES = { sides, temps, air, water };

// ── 판 ──
let board = null, canvas = null, scene = null, current = -1, since = [], frame = 0, last = 0;
function ensureBoard() {
  if (board) return board;
  const column = document.querySelector('#intro-brief .bx-col'); // WEEK 탭 · 대사와 같은 묶음 → 왼쪽 줄과 너비를 같이 쓴다
  if (!column) return null;
  board = document.createElement('div');
  board.className = 'brief-board';
  board.setAttribute('aria-hidden', 'true'); // 같은 내용을 대사 글이 말해 준다
  board.style.setProperty('--bd-pale', `rgb(${pale(1).map(v => Math.round(v * 255))})`);
  board.hidden = true;
  canvas = document.createElement('canvas');
  column.append(board);
  return board;
}

/** 강의 한 장의 설명 그림. 그림이 없는 장(첫 장)과 2주차부터는 숨긴다. animate 가 아니면 다 그려진 채로 */
export function showBoard(pages, index, { animate = true } = {}) {
  const el = ensureBoard();
  if (!el) return;
  const page = pages?.[index], make = SCENES[page?.art];
  if (!make) return hideBoard();
  scene = make(page);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bd-svg' });
  svg.append(...scene.labels);
  el.replaceChildren(canvas, svg);
  el.hidden = false;
  current = -1; since = [];
  if (!animate) { current = ALL; since = Array(10).fill(-Infinity); }
  reveal();
  cancelAnimationFrame(frame); last = 0; frame = requestAnimationFrame(loop);
}

function loop(now) {
  if (!scene || board.hidden) return;
  frame = requestAnimationFrame(loop);
  if (now - last < 66) return; // 홈페이지와 같은 초당 약 15장
  last = now;
  const bw = board.clientWidth, bh = board.clientHeight;
  if (!bw || !bh) return;
  const px = bh >= 240 ? 3 : 2, cw = Math.ceil(bw / px), ch = Math.ceil(bh / px); // 점 하나의 크기(화면 px)
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  canvas.style.width = cw * px + 'px'; canvas.style.height = ch * px + 'px';
  const scale = Math.min(bw / W, bh / H) / px, left = (bw / px - W * scale) / 2, top = (bh / px - H * scale) / 2; // svg 의 가운데 맞춤과 같은 자리
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(cw, ch), seconds = now / 1000;
  const done = step => step <= current ? Math.min(1, (now - (since[step] ?? -Infinity)) / 1000 / FADE) : 0;
  scene.paint({ img, t: seconds, x: v => left + v * scale, y: v => top + v * scale, s: v => v * scale,
    show: (step, until) => done(step) * (until == null ? 1 : 1 - done(until)) });
  ctx.putImageData(img, 0, 0);
}
function reveal() {
  board?.querySelectorAll('.bd-part').forEach(g => g.classList.toggle('on', Number(g.dataset.step) <= current && !(g.dataset.until && current >= Number(g.dataset.until))));
}
export function boardStep(step) {
  if (!board || board.hidden || step <= current) return;
  const now = performance.now();
  for (let i = Math.max(0, current + 1); i <= Math.min(step, 9); i++) since[i] = now;
  current = step; reveal();
}
export function boardAll() { boardStep(ALL); }
export function hideBoard() { cancelAnimationFrame(frame); scene = null; current = -1; if (board) board.hidden = true; }

document.addEventListener('ori:line', ({ detail }) => boardStep(detail?.index ?? 0));
document.addEventListener('ori:talk-end', boardAll);
