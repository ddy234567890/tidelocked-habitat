// 홀로그램 버전 시작 화면 · 안내 (2026-11-29, 사용자 요청). 모양은 holo-intro.css.
// 팀 디자인 캔버스 「조종석 홀로그램 HUD 시안」의 '행성 선택 → 이동 → 도착 브리핑' 을 게임에 옮긴 것.
//  · warp(ms): 이동 화면 위에 초공간 도약을 그린다 — 힘 모음(고리가 가운데로) → 도약 섬광 → 고속 터널(별줄기 · 속도선 · 조각 고리 · 소용돌이) → 감속.
//    그 사이로 이 행성 브리핑 메모(planet-brief.json notes)를 자료 카드로 스쳐 보낸다. 숫자는 자료에 있는 것만 쓴다.
//  · 화면 안내(guide.js)가 뜨면 밝힌 칸 바깥을 흐리게 한다 (guide-spot 자리를 따라 구멍을 뚫음).
import { PLANET } from './planets/index.js';

const rnd = i => { const h = Math.sin(i * 91.17 + 3.3) * 43758.5453; return h - Math.floor(h); };
const RING_COLORS = ['#D1E6FF', '#8FC1FF', '#73A8FF', '#3D8BFF', '#D1E6FF', '#8FC1FF', '#FF993D', '#73A8FF', '#D1E6FF', '#8FC1FF'];
const RING_DASH = ['14 4 3 9 22 6 2 12 9 19', '0.4 1.6 0.4 1.6 0.4 9 0.4 22', '30 8 6 14 20 22', '8 12 3 20 14 43', '2 3', '40 6 4 50', '6 94', '18 5 3 11 26 37', '3 7', '50 50'];
const RING_W = [1, 3, 1.4, 6, 1, 2, 1, 4, 1.2, 2.5];

/** 브리핑 메모를 ' · ' 로 나눠 스쳐 갈 자료 카드로 (예: '1년 약 4.9일') */
function facts() {
  const notes = (PLANET.brief?.pages ?? []).flatMap(p => p.notes ?? []).flatMap(n => n.split(' · '));
  return [...new Set(notes.map(s => s.trim()).filter(Boolean))].slice(0, 8);
}

export function warp(travel, ms) {
  travel.querySelector('.hw')?.remove();
  const root = document.createElement('div');
  root.className = 'hw'; root.setAttribute('aria-hidden', 'true');
  root.style.setProperty('--hw-ms', ms + 'ms');
  const rings = RING_COLORS.map((c, i) => `<g class="hw-zoom" style="--dl:${(-i * 0.13).toFixed(2)}s;--t:${(0.9 + rnd(i) * 0.5).toFixed(2)}s;--rot:${Math.round((rnd(i + 9) - 0.5) * 60)}deg"><circle cx="800" cy="450" r="${80 + (i % 3) * 12}" stroke="${c}" stroke-width="${RING_W[i]}" pathLength="100" stroke-dasharray="${RING_DASH[i]}"/></g>`).join('');
  const spokes = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 + rnd(i) * 6) * Math.PI / 180;
    return `<path d="M${(800 + Math.cos(a) * 60).toFixed(0)} ${(450 + Math.sin(a) * 60).toFixed(0)}L${(800 + Math.cos(a) * 1000).toFixed(0)} ${(450 + Math.sin(a) * 1000).toFixed(0)}"/>`;
  }).join('');
  const streaks = Array.from({ length: 90 }, (_, i) => `<div class="hw-streak" style="transform:rotate(${(i * 4 + rnd(i) * 4).toFixed(1)}deg)"><span style="--dl:${(-rnd(i + 40) * 0.8).toFixed(2)}s;--t:${(0.35 + rnd(i + 80) * 0.4).toFixed(2)}s;width:${Math.round(120 + rnd(i + 120) * 380)}px"></span></div>`).join('');
  const angles = [-150, -28, 160, 18, -112, 128, -62, 74];
  const cards = facts().map((t, i) => {
    const a = angles[i % angles.length] * Math.PI / 180;
    return `<div class="hw-fly" style="--x:${Math.round(Math.cos(a) * 46)}vw;--y:${Math.round(Math.sin(a) * 46)}vh;--dl:calc(var(--hw-ms) * ${(0.16 + i * 0.085).toFixed(3)})"><b></b></div>`;
  }).join('');
  root.innerHTML = `
   <div class="hw-stage">
    <svg class="hw-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><g fill="none">
     <g class="hw-charge" style="--dl:0s"><circle cx="800" cy="450" r="160" stroke="#D1E6FF" stroke-width="1.4" pathLength="100" stroke-dasharray="20 5 3 12 30 30"/></g>
     <g class="hw-charge" style="--dl:.15s"><circle cx="800" cy="450" r="160" stroke="#8FC1FF" stroke-width="4" pathLength="100" stroke-dasharray="8 12 3 20 14 43"/></g>
     <g class="hw-charge" style="--dl:.3s"><circle cx="800" cy="450" r="160" stroke="#73A8FF" stroke-dasharray="2 5"/></g>
    </g></svg>
    <div class="hw-hyper">
     <div class="hw-vortex"></div>
     <svg class="hw-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <g class="hw-speed" stroke="#73A8FF" stroke-opacity=".35" stroke-dasharray="4 80">${spokes}</g>
      <g fill="none">${rings}</g>
     </svg>
     <div class="hw-streaks">${streaks}</div>
     <div class="hw-core"></div>
     <div class="hw-edge"></div>
    </div>
    <div class="hw-jump"></div>
    <div class="hw-arrive"></div>
   </div>
   <div class="hw-cards">${cards}</div>`;
  facts().forEach((t, i) => { root.querySelectorAll('.hw-fly b')[i].textContent = t; });
  travel.prepend(root);
  return root;
}

// ── 화면 안내: 밝힌 칸 바깥만 흐리게 ──
function blurAround(guide) {
  const spot = guide.querySelector('.guide-spot');
  if (!spot || guide.querySelector('.ck-guide-blur')) return;
  const blur = document.createElement('div');
  blur.className = 'ck-guide-blur'; blur.setAttribute('aria-hidden', 'true');
  guide.prepend(blur);
  const place = () => {
    const r = spot.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    blur.style.clipPath = r.width
      ? `path(evenodd, 'M0 0H${W}V${H}H0Z M${r.left} ${r.top}H${r.right}V${r.bottom}H${r.left}Z')`
      : 'none';
  };
  place();
  new MutationObserver(place).observe(spot, { attributes: true, attributeFilter: ['style', 'class'] });
  spot.addEventListener('transitionend', place);
  addEventListener('resize', place);
}
new MutationObserver(list => {
  for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('guide')) blurAround(n);
}).observe(document.body, { childList: true });
document.querySelectorAll('.guide').forEach(blurAround);

// ── 도착 브리핑: 1비트 망점 행성 위에 홀로그램 행성을 겹친다 (자리는 planet-brief.js 와 같은 계산) ──
const view = document.querySelector('.brief-view');
if (view) {
  const holo = document.createElement('div');
  holo.className = 'hb-planet'; holo.setAttribute('aria-hidden', 'true');
  holo.innerHTML = '<i class="hb-dots"></i><i class="hb-term"></i><svg viewBox="-100 -100 200 200"><g class="hb-r1"><path d="M-96 -30A101 101 0 0 1 -30 -96M60 -82A101 101 0 0 1 98 20M40 92A101 101 0 0 1 -70 72" fill="none" stroke="#D1E6FF" stroke-width="1"/></g><g class="hb-r2"><circle r="92" fill="none" stroke="#8FC1FF" stroke-width="3" stroke-opacity=".45" pathLength="100" stroke-dasharray="14 4 3 9 22 6 2 12 9 19"/></g></svg>';
  const place = () => {
    const canvas = view.querySelector('canvas.scene');
    if (!canvas?.dataset.planet) return;
    const [px, py, pr] = canvas.dataset.planet.split(',').map(Number);
    const width = view.clientWidth, height = view.clientHeight;
    if (!width) return;
    const scale = Math.max(width / canvas.width, height / canvas.height);
    const left = (width - canvas.width * scale) / 2, top = (height - canvas.height * scale) / 2;
    const r = pr * scale * 1.02;
    Object.assign(holo.style, { left: left + px * scale - r + 'px', top: top + py * scale - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px' });
    placeOri();
  };
  // ORI: 1비트 망점 로봇 대신 선으로 그린 홀로그램 ORI (같은 자리 · 같은 크기)
  const ori = document.createElement('div');
  ori.className = 'hb-ori'; ori.setAttribute('aria-hidden', 'true');
  ori.innerHTML = `<svg viewBox="0 0 240 300"><defs><pattern id="hb-scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#8FC1FF" opacity=".35"/></pattern></defs>
   <g fill="none" stroke="#8FC1FF">
    <path d="M40 130Q40 30 120 30Q200 30 200 130Q200 210 120 220Q40 210 40 130Z" fill="rgba(61,139,255,.14)" stroke-width="1.8"/>
    <path d="M40 130Q40 30 120 30Q200 30 200 130Q200 210 120 220Q40 210 40 130Z" fill="url(#hb-scan)" stroke="none"/>
    <rect x="58" y="96" width="124" height="48" rx="22" fill="#02040C" stroke="#D1E6FF" stroke-width="1.8"/>
    <path class="hb-eyes" d="M80 120H106M134 120H160" stroke="#8FC1FF" stroke-width="6" stroke-linecap="round"/>
    <path d="M40 130H28V160H40M200 130H212V160H200" stroke-width="1.6"/>
    <path d="M110 220V244H130V220" stroke-width="1.4"/>
    <ellipse cx="120" cy="266" rx="66" ry="12" stroke="#D1E6FF" stroke-opacity=".85"/>
    <ellipse class="hb-pad" cx="120" cy="266" rx="86" ry="17" stroke-opacity=".4" stroke-dasharray="2 5"/>
   </g><path d="M70 280L120 240L170 280Z" fill="rgba(61,139,255,.14)"/></svg>`;
  view.append(ori);
  const placeOri = () => {
    const robot = view.querySelector('.robot');
    if (!robot) return;
    const vr = view.getBoundingClientRect(), rr = robot.getBoundingClientRect();
    if (!rr.width) return;
    const w = Math.min(rr.width * 0.9, vr.height * 0.34), h = w * 300 / 240;   // 화면에 비해 너무 크지 않게
    Object.assign(ori.style, { left: rr.left - vr.left + (rr.width - w) / 2 + 'px', top: rr.bottom - vr.top - h + 'px', width: w + 'px', height: h + 'px' });
    ori.classList.add('on'); // 자리를 잡은 뒤에만 보인다 (처음 한 번 엉뚱한 자리에 번쩍이던 것 수정)
  };
  const art = view.querySelector('#brief-art');
  (art ?? view.lastChild).before(holo);
  view.querySelector('canvas.scene')?.addEventListener('painted', place);
  addEventListener('resize', () => requestAnimationFrame(place));
  new MutationObserver(() => { if (document.querySelector('#intro-brief').hidden) ori.classList.remove('on'); requestAnimationFrame(place); }).observe(document.querySelector('#intro-brief'), { attributes: true, attributeFilter: ['hidden'] });
  requestAnimationFrame(place);
}
