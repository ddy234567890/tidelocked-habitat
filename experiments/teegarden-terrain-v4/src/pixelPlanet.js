import { pale } from './palette.js';

// 소개 홈페이지(site/index.html)의 도트 행성을 게임 브리핑용으로 옮긴 것 (2026-12-15 사용자 요청).
// 낮은 해상도 캔버스에 8×8 베이어 점 무늬로 그리고 픽셀 그대로 키운다. 홈페이지와 달리 색은 페일블루 한 색의 밝기 단계만 쓴다 (palette.js pale).
const LEVELS = 5;
const RAMP = Array.from({ length: LEVELS + 1 }, (_, i) => pale(i / LEVELS).map(v => Math.round(v * 255)));
const B8 = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map(v => (v + .5) / 64);
export const bayer = (x, y) => B8[(y & 7) * 8 + (x & 7)];

/** 밝기 v(0~1)를 점 무늬로 찍는다. solid 면 어두운 곳도 칠해 뒤의 별이 비치지 않게 (행성 몸), 아니면 빈 곳은 투명 */
export function dot(img, x, y, v, solid = false) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const t = Math.max(0, Math.min(.9999, v)) * LEVELS, k = Math.floor(t), level = t - k > bayer(x, y) ? k + 1 : k;
  if (!level && !solid) return;
  const i = (y * img.width + x) * 4, c = RAMP[level];
  img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
}

function hash(x, y, z) { let h = x * 374761393 + y * 668265263 + z * 1274126177; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => hash(X + i, Y + j, Z + k);
  return L(L(L(c(0,0,0), c(1,0,0), u), L(c(0,1,0), c(1,1,0), u), v), L(L(c(0,0,1), c(1,0,1), u), L(c(0,1,1), c(1,1,1), u), v), w);
}
function fbm(x, y, z, octaves) { let sum = 0, m = .5, f = 1; for (let i = 0; i < octaves; i++) { sum += m * noise3(x * f, y * f, z * f); f *= 2.03; m *= .5; } return sum; }

// 행성 지형(경도×위도)은 처음 쓸 때 한 번만 만든다. b · c 는 홈페이지와 같은 씨앗이라 같은 모양이다
const MW = 256, MH = 128, SEED = { b: 0, c: 57, earth: 23 }, maps = {};
function planetMap(kind) {
  if (maps[kind]) return maps[kind];
  const m = new Float32Array(MW * MH), seed = SEED[kind] ?? 0;
  for (let j = 0; j < MH; j++) {
    const la = (j / MH - .5) * Math.PI;
    for (let i = 0; i < MW; i++) {
      const lo = i / MW * Math.PI * 2, x = Math.cos(la) * Math.cos(lo), y = Math.sin(la), z = Math.cos(la) * Math.sin(lo);
      let h = fbm(x * 1.6 + seed, y * 1.6 + seed, z * 1.6, 6);
      if (kind === 'c') h = h * .8 + fbm(x * 6 + seed, y * 6, z * 6, 3) * .35;
      m[j * MW + i] = h;
    }
  }
  return (maps[kind] = m);
}

/** 도트 행성. light 는 빛이 오는 쪽 [x, y(위+), z(앞+)]. show(0~1)는 점 무늬로 맺히는 정도 */
export function drawPlanet(img, cx, cy, R, kind, { light = [-.95, .15, .2], rot = 0, show = 1 } = {}) {
  if (show <= 0) return;
  const len = Math.hypot(...light), [lx, ly, lz] = light.map(v => v / len), m = planetMap(kind), reach = R * 1.12;
  for (let y = Math.floor(cy - reach); y <= cy + reach; y++) for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
    const dx = (x + .5 - cx) / R, dy = (y + .5 - cy) / R, r2 = dx * dx + dy * dy;
    if (bayer(x + 3, y + 5) > show) continue;
    if (r2 > 1) { // 가장자리 빛
      const r = Math.sqrt(r2);
      if (r < 1.12) dot(img, x, y, (1 - (r - 1) / .12) ** 2 * (.14 + Math.max(0, (dx * lx - dy * ly) / r) * .4) * .7);
      continue;
    }
    const nz = Math.sqrt(1 - r2), ny = -dy, lo = Math.atan2(nz, dx) + rot, la = Math.asin(ny);
    const u = ((lo / (Math.PI * 2)) % 1 + 1) % 1;
    const h = m[Math.min(MH - 1, Math.floor((.5 - la / Math.PI) * MH)) * MW + Math.floor(u * MW) % MW];
    let albedo;
    if (kind === 'c') albedo = h > .62 || Math.abs(la) > .95 ? 1.1 : .45 + h * .7;
    else albedo = Math.abs(la) > 1.25 ? 1.05 : h < .5 ? .32 + h * .25 : h < .512 ? .95 : .55 + (h - .5) * 1.2;
    dot(img, x, y, Math.max(0, dx * lx + ny * ly + nz * lz) * albedo * 1.35 + .03 + (1 - nz) * .08, true);
  }
}

/** 별: 가운데가 밝고 가장자리로 갈수록 점이 성긴 원 */
export function drawStar(img, cx, cy, R, show = 1) {
  for (let y = Math.floor(cy - R * 1.7); y <= cy + R * 1.7; y++) for (let x = Math.floor(cx - R * 1.7); x <= cx + R * 1.7; x++) {
    const r = Math.hypot(x + .5 - cx, y + .5 - cy) / R;
    if (r < 1.7 && bayer(x + 3, y + 5) <= show) dot(img, x, y, r < 1 ? 1 - r * .2 : (1 - (r - 1) / .7) ** 2 * .4);
  }
}

/** 공기: 행성 둘레의 점. 바깥으로 갈수록 성기고, 전체 빽빽함은 amount(0~1)에 비례한다 */
export function drawAir(img, cx, cy, R, amount, show = 1) {
  const r0 = 1.02, r1 = 1.5;
  for (let y = Math.floor(cy - R * r1); y <= cy + R * r1; y++) for (let x = Math.floor(cx - R * r1); x <= cx + R * r1; x++) {
    const r = Math.hypot(x + .5 - cx, y + .5 - cy) / R;
    if (r > r0 && r < r1 && bayer(x, y) < amount * show * (1 - (r - r0) / (r1 - r0))) dot(img, x, y, .7);
  }
}

/** 점선 (궤도 · 이름표 선) */
export function drawOrbit(img, cx, cy, R, show = 1) {
  const n = Math.round(R * 2 * Math.PI / 4);
  for (let i = 0; i < n * show; i++) { const a = i / n * Math.PI * 2; dot(img, Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), .6); }
}
export function drawLead(img, x0, y0, x1, y1, show = 1) {
  const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 3);
  for (let i = 0; i <= n * show; i++) dot(img, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), .8);
}

/** 작은 도트 그림 (rows: '#' 는 밝은 점). 행성 위에서도 보이게 둘레 한 칸을 어둡게 비운다 */
export function drawGlyph(img, cx, cy, rows, show = 1) {
  if (show <= 0) return;
  const w = rows[0].length, x0 = Math.round(cx - w / 2), y0 = Math.round(cy - rows.length / 2), on = (i, j) => rows[j]?.[i] === '#';
  for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= w; i++) {
    if (on(i, j)) dot(img, x0 + i, y0 + j, show);
    else if ([[1,0],[-1,0],[0,1],[0,-1]].some(([a, b]) => on(i + a, j + b))) dot(img, x0 + i, y0 + j, 0, true);
  }
}
