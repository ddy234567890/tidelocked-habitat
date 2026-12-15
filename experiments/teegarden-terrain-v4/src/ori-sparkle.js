// ORI 별가루 (2026-12-13 사용자 요청): 파닥파닥 · 빙글 돌 때는 ORI 둘레로 반짝이가 퍼지고,
// 글씨를 짚을 때는 ORI 에서 그 줄까지 별가루가 날아가 줄 위에서 반짝이다 사라진다.
// 화면 전체를 덮는 투명 캔버스 하나에 그리고(누르는 데 방해 없음), 반짝이가 다 사라지면 그리기를 멈춘다.
// 색은 화면 토큰: 크림 #E8DFC8 · 하이라이트 #8FC1FF · 밝은 파랑 #D1E6FF. 움직임 줄이기 설정이면 아무것도 하지 않는다.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['232,223,200', '143,193,255', '209,230,255'];
// 소개 홈페이지(<html data-spark="pixel">, 2026-12-15 사용자 요청): 별 대신 배경과 같은 픽셀 점 · 네모 테두리, 색도 배경 점 무늬의 파랑 단계로. 게임은 그대로 별
const PIXEL = () => document.documentElement.dataset.spark === 'pixel';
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
    } else { p.vy += 40 * dt; p.vx *= 0.97; p.vy *= 0.97; p.x += p.vx * dt; p.y += p.vy * dt; }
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
/** ORI 에서 글 줄(target)까지 별가루가 날아가고, 줄 위에 흩어져 반짝인다 */
export function trail(host, target) {
  if (reduced || !host || !target) return;
  const c = centerOf(host), r = target.getBoundingClientRect();
  if (!c || !r.width) return;
  ensure();
  const n = 34;
  for (let i = 0; i < n; i++) {
    const fly = rnd(0.55, 0.85);
    sparks.push({ x0: c.x + rnd(-14, 14), y0: c.y + rnd(-14, 14), x: c.x, y: c.y,
      to: { x: r.left + rnd(0, Math.min(r.width, 420)), y: r.top + r.height * rnd(0.15, 0.95) }, arc: rnd(30, 90), fly,
      t: -i * 0.03, life: fly + rnd(0.6, 1.1), s: rnd(4, 8), c: COLORS[i % 3], ci: i % 3, hollow: i % 4 === 0, tw: rnd(12, 24), ph: rnd(0, 6), rot: rnd(0, 1), spin: rnd(-2, 2) });
  }
  start();
}
