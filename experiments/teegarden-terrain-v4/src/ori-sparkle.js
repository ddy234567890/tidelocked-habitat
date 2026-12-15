// ORI 별가루 (2026-12-13 사용자 요청, 2026-12-15부터 픽셀 점 · 네모 모양): 파닥파닥 · 빙글 돌 때는 ORI 둘레로 반짝이가 퍼지고,
// 글씨를 짚을 때는 그 줄 위에 별가루가 뿌려져 반짝이다 사라진다 (2026-12-15: ORI 에서 날아가는 줄기는 토하는 것 같아 뺐다).
// 화면 전체를 덮는 투명 캔버스 하나에 그리고(누르는 데 방해 없음), 반짝이가 다 사라지면 그리기를 멈춘다.
// 색은 화면 토큰: 크림 #E8DFC8 · 하이라이트 #8FC1FF · 밝은 파랑 #D1E6FF. 움직임 줄이기 설정이면 아무것도 하지 않는다.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['232,223,200', '143,193,255', '209,230,255'];
// 2026-12-15 사용자 요청: 별 대신 소개 홈페이지 배경과 같은 픽셀 점 · 네모 테두리 (게임 · 소개 홈페이지 모두). 색은 파랑 단계 세 가지
const PIXEL = () => true;
const PIX_COLORS = ['63,85,242', '127,162,250', '220,227,242'];
const G = 3; // 소개 홈페이지 배경의 한 점 크기(px)
function pixel(x, y, s, a, color, hollow) {
  const n = s > 7 ? 3 : s > 5 ? 2 : 1, z = n * G, X = Math.round(x / G) * G - (z >> 1), Y = Math.round(y / G) * G - (z >> 1);
  ctx.globalAlpha = a;
  if (hollow && n > 1) { ctx.strokeStyle = `rgb(${color})`; ctx.lineWidth = 1; ctx.strokeRect(X + .5, Y + .5, z + G - 1, z + G - 1); }
  else { ctx.fillStyle = `rgb(${color})`; ctx.fillRect(X, Y, z, z); }
  ctx.globalAlpha = 1;
}
let canvas = null, ctx = null, raf = 0, last = 0;
const sparks = [];

function ensure() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'ori-sparkle';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60' });
  document.body.append(canvas);
  ctx = canvas.getContext('2d');
}
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
/** 네 갈래 반짝이 (가운데가 밝고 끝이 가는 십자) */
function star(x, y, s, a, color, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.globalAlpha = a;
  ctx.shadowColor = `rgba(${color},.9)`; ctx.shadowBlur = s * 2.5;
  ctx.fillStyle = `rgb(${color})`;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const ang = k * Math.PI / 2;
    ctx.lineTo(Math.cos(ang) * s, Math.sin(ang) * s);
    ctx.lineTo(Math.cos(ang + Math.PI / 4) * s * 0.28, Math.sin(ang + Math.PI / 4) * s * 0.28);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  resize();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.t += dt;
    if (p.t < 0) continue; // 아직 출발 전 (차례로 날아가게)
    if (p.t > p.life) { sparks.splice(i, 1); continue; }
    const k = p.t / p.life;
    if (p.to) { // 짚기: ORI → 글 줄까지 휘어지며 날아간 뒤 그 자리에서 반짝
      const f = Math.min(1, p.t / p.fly), e = 1 - (1 - f) ** 3;
      const mx = (p.x0 + p.to.x) / 2, my = Math.min(p.y0, p.to.y) - p.arc;
      p.x = (1 - e) ** 2 * p.x0 + 2 * (1 - e) * e * mx + e * e * p.to.x;
      p.y = (1 - e) ** 2 * p.y0 + 2 * (1 - e) * e * my + e * e * p.to.y;
    } else { if (!p.soft) p.vy += 40 * dt; p.vx *= 0.97; p.vy *= 0.97; p.x += p.vx * dt; p.y += p.vy * dt; }
    const twinkle = 0.55 + 0.45 * Math.sin(p.t * p.tw + p.ph);
    const a = Math.min(1, p.t / 0.12) * (1 - k) ** 1.3 * twinkle;
    if (PIXEL()) pixel(p.x, p.y, p.s, a > 0.35 ? a : a * 0.6, PIX_COLORS[p.ci ?? 0], p.hollow);
    else star(p.x, p.y, p.s * (0.7 + 0.3 * twinkle), a, p.c, p.rot + p.t * p.spin);
  }
  if (sparks.length) raf = requestAnimationFrame(frame); else { raf = 0; ctx.clearRect(0, 0, canvas.width, canvas.height); }
}
function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
const rnd = (a, b) => a + Math.random() * (b - a);
function centerOf(el) {
  const r = el.getBoundingClientRect();
  return r.width ? { x: r.left + r.width / 2, y: r.top + r.height * 0.42, w: r.width, h: r.height } : null;
}

/** ORI 둘레로 반짝이가 퍼진다. strength 1 = 보통 (파닥), 1.5 = 크게 (빙글) */
export function burst(host, strength = 1) {
  if (reduced || !host) return;
  const c = centerOf(host); if (!c) return;
  ensure();
  const n = Math.round(36 * strength), rad = Math.min(c.w, c.h) * 0.42;
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, Math.PI * 2), sp = rnd(60, 170) * strength;
    sparks.push({ x: c.x + Math.cos(ang) * rad * rnd(0.6, 1), y: c.y + Math.sin(ang) * rad * rnd(0.5, 0.9), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40,
      t: -rnd(0, 0.25), life: rnd(0.9, 1.6), s: rnd(5, 11), c: COLORS[i % 3], ci: i % 3, hollow: i % 4 === 0, tw: rnd(10, 22), ph: rnd(0, 6), rot: rnd(0, 1), spin: rnd(-3, 3) });
  }
  start();
}
/** 글 줄(target)을 짚을 때: 별가루가 줄 위에 왼쪽부터 차례로 내려앉아 반짝인다.
 *  2026-12-15 사용자: ORI 얼굴 가운데에서 줄줄이 뿜어져 나가 '토하는 것' 같다 → ORI 에서 날아가는 줄기를 없앴다.
 *  ORI 쪽은 팔(옆 날개) 끝에서 작게 반짝이기만 하고, 가루는 글 위쪽에서 살살 뿌려지듯 떨어진다 */
export function trail(host, target) {
  if (reduced || !host || !target) return;
  const c = centerOf(host), r = target.getBoundingClientRect();
  if (!c || !r.width) return;
  ensure();
  // ORI 팔 끝 (글 쪽 옆구리)에서 작은 반짝임 몇 개
  const side = r.left + r.width / 2 >= c.x ? 1 : -1, hx = c.x + side * c.w * 0.4, hy = c.y + c.h * 0.08;
  for (let i = 0; i < 6; i++) {
    const ang = rnd(0, Math.PI * 2), sp = rnd(15, 45);
    sparks.push({ x: hx + rnd(-6, 6), y: hy + rnd(-6, 6), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 20,
      t: -rnd(0, 0.15), life: rnd(0.6, 0.9), s: rnd(3, 6), c: COLORS[i % 3], ci: i % 3, hollow: i % 4 === 0, tw: rnd(12, 22), ph: rnd(0, 6), rot: rnd(0, 1), spin: rnd(-2, 2) });
  }
  // 글 줄 위: 왼쪽에서 오른쪽으로 쓸듯이, 줄 조금 위에서 나타나 천천히 내려앉는다
  const width = Math.min(r.width, 420), n = 26;
  for (let i = 0; i < n; i++) {
    const u = (i + rnd(0, 1)) / n;
    sparks.push({ x: r.left + u * width, y: r.top + r.height * rnd(-0.2, 0.6), vx: rnd(-6, 6), vy: rnd(4, 14),
      t: -(0.15 + u * 0.55), life: rnd(0.8, 1.3), s: rnd(3.5, 7), c: COLORS[i % 3], ci: i % 3, hollow: i % 4 === 0, tw: rnd(12, 24), ph: rnd(0, 6), rot: rnd(0, 1), spin: rnd(-2, 2), soft: true });
  }
  start();
}
