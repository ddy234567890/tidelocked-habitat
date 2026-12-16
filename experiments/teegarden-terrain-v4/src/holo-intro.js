import { arcIn, clearArc, ARC_PARTS } from './panel-arc.js';
// 홀로그램 버전 시작 화면 · 안내 (2026-11-29, 사용자 요청). 모양은 holo-intro.css.
// 팀 디자인 캔버스 「조종석 홀로그램 HUD 시안」의 '행성 선택 → 이동 → 도착 브리핑' 을 게임에 옮긴 것.
//  · warp(ms): 이동 화면 위에 초공간 도약을 그린다 — 힘 모음(고리가 가운데로) → 도약 섬광 → 고속 터널(별줄기 · 속도선 · 조각 고리 · 소용돌이) → 감속.
//    (2026-12-02 사용자 요청: 그 사이로 스쳐 보내던 브리핑 메모 자료 카드는 없앴다 — 글씨는 도착한 뒤 ORI 브리핑에서만)
//  · 도착 브리핑 (2026-12-02 사용자 요청): 멈춘 망점 풍경 대신 오른쪽 → 왼쪽으로 흐르는 별 무리, 행성은 오른쪽에서 천천히 들어온다.
//    ORI 는 빈 우주에 떠다니며 말풍선(정보 창)을 빛줄기로 띄운다. '선택 시작'을 누르면 행성이 가운데로 떠올라 커지며
//    게임 화면의 행성 자리로 이어진다 (launchPlanet, intro.js 의 finish 가 부른다).
//    같은 날 수정: 행성은 그림이 아니라 선택지 화면의 3D 행성 그대로 — 브리핑 칸을 비워 창밖처럼 보이게 하고 main.js 가 카메라를 움직인다 (#intro.bs-window).
//  · 화면 안내(guide.js)가 뜨면 밝힌 칸 바깥을 흐리게 한다 (guide-spot 자리를 따라 구멍을 뚫음).

import { mountOriHolo } from './oriHolo.js';
import { qualityScale, onQuality } from './quality.js';
import oriModelUrl from './models/ori-droid.glb'; // ORI-07 홀로그램용: Meshy 원본(57MB)에서 모양과 밝기만 남겨 줄인 파일 (2.7MB)

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// ORI 대사의 느낌 → 표정 (2026-12-10). 놀람(!, 갑자기 …) > 걱정 · 웃음 중 낱말이 더 많은 쪽, 없으면 보통
const ORI_WORDS = {
  surprised: /!|놀라|갑자기|뜻밖|예상보다|발견|앗/g,
  worried: /부족|위험|바닥|줄고|줄어|약해|소용없|모자|고장|물러지|버텨야|어려|떨어|힘들|조심|주의|경고|적어요|숨이 차|못 /g,
  happy: /반가|좋아|좋은|잘했|훌륭|충분|성공|안정|다행|넉넉|축하|덕분|해냈|늘었|회복|괜찮|든든|여유/g,
};
const ORI_POINT = /[0-9]|관측 메모|꼭 |중요|기억|핵심|주의/; // 짚어 줄 줄: 숫자 · 관측 메모 · 꼭 · 중요 …
export function oriMood(text) {
  const count = key => (text.match(ORI_WORDS[key]) ?? []).length;
  if (count('surprised')) return 'surprised';
  const worried = count('worried'), happy = count('happy');
  return worried > happy ? 'worried' : happy ? 'happy' : 'neutral';
}
const rnd = i => { const h = Math.sin(i * 91.17 + 3.3) * 43758.5453; return h - Math.floor(h); };
const RING_COLORS = ['#D1E6FF', '#8FC1FF', '#73A8FF', '#3D8BFF', '#D1E6FF', '#8FC1FF', '#FF993D', '#73A8FF', '#D1E6FF', '#8FC1FF'];
const RING_DASH = ['14 4 3 9 22 6 2 12 9 19', '0.4 1.6 0.4 1.6 0.4 9 0.4 22', '30 8 6 14 20 22', '8 12 3 20 14 43', '2 3', '40 6 4 50', '6 94', '18 5 3 11 26 37', '3 7', '50 50'];
const RING_W = [1, 3, 1.4, 6, 1, 2, 1, 4, 1.2, 2.5];

/** 도약이 끝날 때 (2026-12-03 사용자 요청): 터널의 별줄기 · 고리가 점점 느려진다. u: 0(원래 속도) → 1(거의 멈춤) */
export function slowWarp(travel, u) {
  const e = 1 - (1 - Math.min(1, Math.max(0, u))) ** 2;
  travel.querySelector('.hw-hyper')?.getAnimations({ subtree: true }).forEach(a => {
    if (a.effect?.target?.classList?.contains('hw-hyper')) return; // 터널 전체가 나타나고 사라지는 흐름은 그대로
    a.playbackRate = 1 - 0.82 * e;
  });
}
/** 브리핑의 흐르는 별 무리를 빠르게 시작해 천천히 늦춘다 — 도약 감속이 그대로 이어지게 */
let starBoost = null;
export function boostStars(from = 7, ms = 2800) { starBoost = { from, ms, t0: performance.now() }; }

export function warp(travel, ms) {
  travel.querySelector('.hw')?.remove();
  const root = document.createElement('div');
  root.className = 'hw'; root.setAttribute('aria-hidden', 'true');
  root.style.setProperty('--hw-ms', ms + 'ms');
  // 2026-12-03 사용자 요청: 원이 너무 많고 세서 과하다 → 터널 고리는 절반(5개)만, 힘 모음 고리는 2개만
  const rings = RING_COLORS.map((c, i) => i % 2 ? '' : `<g class="hw-zoom" style="--dl:${(-i * 0.13).toFixed(2)}s;--t:${(0.9 + rnd(i) * 0.5).toFixed(2)}s;--rot:${Math.round((rnd(i + 9) - 0.5) * 60)}deg"><circle cx="800" cy="450" r="${80 + (i % 3) * 12}" stroke="${c}" stroke-width="${RING_W[i]}" pathLength="100" stroke-dasharray="${RING_DASH[i]}"/></g>`).join('');
  const spokes = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 + rnd(i) * 6) * Math.PI / 180;
    return `<path d="M${(800 + Math.cos(a) * 60).toFixed(0)} ${(450 + Math.sin(a) * 60).toFixed(0)}L${(800 + Math.cos(a) * 1000).toFixed(0)} ${(450 + Math.sin(a) * 1000).toFixed(0)}"/>`;
  }).join('');
  const streaks = Array.from({ length: 90 }, (_, i) => `<div class="hw-streak" style="transform:rotate(${(i * 4 + rnd(i) * 4).toFixed(1)}deg)"><span style="--dl:${(-rnd(i + 40) * 0.8).toFixed(2)}s;--t:${(0.35 + rnd(i + 80) * 0.4).toFixed(2)}s;width:${Math.round(120 + rnd(i + 120) * 380)}px"></span></div>`).join('');
  root.innerHTML = `
   <div class="hw-stage">
    <svg class="hw-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><g fill="none">
     <g class="hw-charge" style="--dl:0s"><circle cx="800" cy="450" r="160" stroke="#D1E6FF" stroke-width="1.4" pathLength="100" stroke-dasharray="20 5 3 12 30 30"/></g>
     <g class="hw-charge" style="--dl:.15s"><circle cx="800" cy="450" r="160" stroke="#8FC1FF" stroke-width="4" pathLength="100" stroke-dasharray="8 12 3 20 14 43"/></g>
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
   </div>`;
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

export let launchPlanet = () => 0;

/** 도착 스캔 (2026-12-02 사용자 요청): 가는 빛줄이 화면 아래에서 위로 올라가고, 줄이 지나간 자리부터 게임 창들이 나타난다.
 *  흐릿하던 행성(body.bs-dim)도 같은 시간에 또렷해진다. 창마다 줄이 닿는 때에 맞춰 아래부터 잘라 보이게(clip-path) 한다 */
export function scanReveal(ms = reduced ? 0 : 1600) {
  const body = document.body, H = innerHeight;
  const arcs = new Set(ARC_PARTS.flatMap(sel => [...document.querySelectorAll(sel)]));
  const parts = [...document.querySelectorAll('#hud>:not(#stage), #stage>:not(.window-body), #stage .window-body>:not(#canvas-host), #stage-ui>*')]
    .filter(el => !arcs.has(el)).map(el => [el, el.getBoundingClientRect()]); // 숨김(visibility)이라도 자리는 잴 수 있다
  body.classList.remove('bs-hold', 'bs-dim');
  clearArc();
  if (!ms) return;
  arcIn(); // 2026-12-05: 양옆 창은 스캔 대신 아래 바깥에서 포물선을 그리며 들어온다 (panel-arc.js)
  body.classList.add('bs-scan');
  for (const [el, r] of parts) {
    const top = Math.max(0, r.top), bottom = Math.min(H, r.bottom);
    if (bottom <= top) continue;
    el.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: (bottom - top) / H * ms, delay: (H - bottom) / H * ms, easing: 'linear', fill: 'backwards' });
  }
  const line = document.createElement('div');
  line.className = 'bs-scanline'; line.setAttribute('aria-hidden', 'true');
  body.append(line);
  line.animate([{ transform: `translateY(${H}px)`, opacity: 1 }, { transform: 'translateY(-6px)', opacity: 1 }], { duration: ms, easing: 'linear' }).finished
    .then(() => { line.remove(); body.classList.remove('bs-scan'); });
}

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
    // 창밖 행성 (2026-12-02): 게임의 3D 행성이 다가오기 시작하라고 알린다 (main.js)
    if (document.querySelector('#intro').classList.contains('bs-window')) {
      document.dispatchEvent(new CustomEvent('brief:planet')); // 자리는 main.js 가 정한다 (화면 오른쪽 끝에 절반쯤 걸쳐)
    }
    placeOri();
  };
  // ORI: 3D 모델(Meshy AI, 팀 제작)을 홀로그램으로 그린다 (2026-12-05). 자리 · 크기는 전과 같다. 그리는 법은 oriHolo.js
  const ori = document.createElement('div');
  ori.className = 'hb-ori'; ori.setAttribute('aria-hidden', 'true');
  // 2026-12-05: 지금 브리핑은 ORI 를 대사 칸 왼쪽(.bx-ori, index.html)에 세운다 → 홀로그램은 그 자리에 그린다. 없으면 예전처럼 떠 있는 칸(.hb-ori)
  const oriSlot = document.querySelector("#intro-brief .bx-ori");
  if (oriSlot) oriSlot.classList.add("has-holo");
  const oriHolo = mountOriHolo(oriSlot ?? ori, oriModelUrl);
  oriHolo.setQuality(qualityScale()); onQuality(scale => oriHolo.setQuality(scale));
  window.ori = oriHolo; // 개발용 (콘솔): ori.dizzy() 어지러움 · ori.warn() 경고 · ori.setMood('happy' | 'surprised' | 'worried') · ori.point() // 눈 깜빡임 · 둘러보기 · 패널 숨쉬기는 알아서 한다
  // 다음 장(▶▶)으로 넘길 때마다 붕 떠오르며 패널을 파닥이고, 떠날 때(bs-launch · bs-ori-out)는 패널을 펼친다. 시선은 마우스 커서를 따라간다
  document.querySelector('#intro-next')?.addEventListener('click', () => oriHolo.react());
  document.addEventListener('ori:poke', () => oriHolo.poke()); // ORI 를 직접 누르면 (intro.js): 통 튀고, 너무 자주 누르면 경고 // 12-06: 매번 다른 동작 (oriHolo.js 의 MOVES)
  // ORI 표정 · 짚기 (2026-12-10 사용자 요청): 대사 한 줄이 찍히기 시작할 때마다(intro.js 'ori:line') 글의 느낌을 읽어 표정을 바꾸고,
  // 숫자 · '관측 메모' 처럼 짚어 볼 말이 있으면 패널을 펼치고 글 쪽으로 몸을 돌려 그 줄을 형광펜처럼 밝힌다 (기상 캐스터처럼)
  document.addEventListener('ori:line', ({ detail: { text, el } }) => {
    oriHolo.talk(true); // 말하는 몸짓 (2026-12-12) — 다 찍히면 'ori:talk-end' 로 멈춘다 (intro.js)
    oriHolo.setMood(oriMood(text), 4);
    // 이름의 숫자(ORI-07)는 짚을 거리가 아니어서 빼고 본다
    if (ORI_POINT.test(text.replace(/ORI-07/g, ''))) { el.classList.add('ori-point'); oriHolo.point(2.8, el); }
  });
  document.addEventListener('ori:talk-end', () => oriHolo.talk(false));
  const briefEl = document.querySelector('#intro-brief');
  if (briefEl) new MutationObserver(() => oriHolo.setWings(briefEl.classList.contains('bs-launch') || briefEl.classList.contains('bs-ori-out') ? 1 : 0)).observe(briefEl, { attributes: true, attributeFilter: ['class'] });
  view.append(ori);
  const placeOri = () => {
    const robot = view.querySelector('.robot');
    if (!robot) return;
    const vr = view.getBoundingClientRect(), rr = robot.getBoundingClientRect();
    if (!rr.width) return;
    const w = Math.min(rr.width * 1.3, vr.height * 0.48), h = w * 300 / 240;   // 2026-12-05: 3D ORI 는 더 크게 (너무 커지지 않게 화면 높이의 절반 아래로)
    Object.assign(ori.style, { left: rr.left - vr.left + (rr.width - w) / 2 + 'px', top: rr.bottom - vr.top - h + 'px', width: w + 'px', height: h + 'px' });
    ori.classList.add('on'); // 자리를 잡은 뒤에만 보인다 (처음 한 번 엉뚱한 자리에 번쩍이던 것 수정)
  };
  const art = view.querySelector('#brief-art');
  (art ?? view.lastChild).before(holo);
  view.querySelector('canvas.scene')?.addEventListener('painted', place);
  addEventListener('resize', () => requestAnimationFrame(place));
  // ── 흐르는 별 무리 (먼 별은 느리게, 가까운 별은 빠르게) ──
  const stars = document.createElement('canvas');
  stars.className = 'bs-stars'; stars.setAttribute('aria-hidden', 'true');
  // 12-06 사용자 요청: 창처럼 보이지 않게, 별은 브리핑 화면 전체(대사 뒤까지)에 흐른다
  const starHost = view.closest('#intro-brief') ?? view;
  starHost.prepend(stars);
  const beam = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  beam.classList.add('bs-beam'); beam.setAttribute('aria-hidden', 'true');
  beam.innerHTML = '<defs><linearGradient id="bs-beam-g" x1="0" x2="1"><stop offset="0" stop-color="#8FC1FF" stop-opacity=".45"/><stop offset="1" stop-color="#8FC1FF" stop-opacity=".04"/></linearGradient></defs><polygon fill="url(#bs-beam-g)"/><polyline fill="none" stroke="#8FC1FF" stroke-opacity=".5" stroke-dasharray="2 6"/>';
  holo.after(beam);
  const LAYERS = [{ per: 170, speed: 7, size: 0.7, alpha: 0.45 }, { per: 70, speed: 20, size: 1.1, alpha: 0.7 }, { per: 16, speed: 55, size: 1.6, alpha: 0.95 }];
  const TINTS = ['#D1E6FF', '#D1E6FF', '#8FC1FF', '#F2EBDB'];
  let dots = [], W = 0, H = 0, loop = 0, last = 0, seed = 1;
  const rand = () => rnd(seed++ + 300);
  const sizeStars = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = starHost.clientWidth; H = starHost.clientHeight;
    if (!W || !H) return false;
    stars.width = Math.round(W * dpr); stars.height = Math.round(H * dpr);
    stars.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    seed = 1;
    dots = LAYERS.flatMap(layer => Array.from({ length: Math.round(layer.per * W * H / 1e6) }, () => ({
      x: rand() * W, y: rand() * H, v: layer.speed * (0.8 + rand() * 0.4), r: layer.size * (0.7 + rand() * 0.6),
      a: layer.alpha * (0.6 + rand() * 0.4), c: TINTS[Math.floor(rand() * TINTS.length)], tw: rand() * 6.28,
    })));
    return true;
  };
  const drawStars = (dt, time, m = 1) => {
    const c = stars.getContext('2d');
    c.clearRect(0, 0, W, H);
    for (const d of dots) {
      d.x -= d.v * dt * m;
      if (d.x < -3) { d.x += W + 6; d.y = Math.random() * H; }
      c.globalAlpha = d.a * (0.8 + 0.2 * Math.sin(time / 700 + d.tw));
      c.fillStyle = c.strokeStyle = d.c;
      if (m > 1.3) { // 빠를 때는 짧은 줄로 끌린다
        c.lineWidth = d.r * 1.6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x + d.v * (m - 1) * 0.05, d.y); c.stroke();
      } else { c.beginPath(); c.arc(d.x, d.y, d.r, 0, 6.283); c.fill(); }
    }
    c.globalAlpha = 1;
  };
  // ORI 눈(가리개) → 말풍선 왼쪽 가장자리로 퍼지는 빛줄기 (넓은 화면에서만. 좁은 화면은 말풍선이 아래에 있다)
  const bubble = view.querySelector('.bubble');
  const drawBeam = () => {
    if (!bubble) return; // 2026-12-02: 말풍선이 아래 칸으로 옮겨 빛줄기는 쓰지 않는다
    const vr = view.getBoundingClientRect(), o = ori.getBoundingClientRect(), b = bubble.getBoundingClientRect();
    const ex = o.left - vr.left + o.width * 0.74, ey = o.top - vr.top + o.height * 0.4, bx = b.left - vr.left, top = b.top - vr.top + 8, bottom = b.bottom - vr.top - 8;
    const show = ori.classList.contains('on') && b.width > 0 && bx > ex + 24 && bottom > top;
    beam.classList.toggle('on', show);
    if (!show) return;
    beam.setAttribute('viewBox', `0 0 ${vr.width} ${vr.height}`);
    beam.firstElementChild.nextElementSibling.setAttribute('points', `${ex},${ey} ${bx},${top} ${bx},${bottom}`);
    beam.lastElementChild.setAttribute('points', `${bx},${top} ${ex},${ey} ${bx},${bottom}`);
  };
  let resized = true; // 크기는 바뀔 때만 잰다 (매 프레임 재면 화면 배치를 다시 계산한다)
  new ResizeObserver(() => { resized = true; }).observe(starHost);
  const frame = time => {
    const dt = Math.min(0.05, (time - (last || time)) / 1000); last = time;
    if (resized) { resized = false; sizeStars(); }
    let m = 1;
    if (starBoost) { const u = (performance.now() - starBoost.t0) / starBoost.ms; if (u >= 1) starBoost = null; else m = 1 + (starBoost.from - 1) * (1 - u) ** 2; }
    drawStars(reduced ? 0 : dt, reduced ? 0 : time, m);
    drawBeam();
    loop = reduced ? 0 : requestAnimationFrame(frame);
  };
  const introRoot = document.querySelector('#intro'), briefRoot = document.querySelector('#intro-brief');
  const onShow = () => {
    const visible = !introRoot.hidden && !briefRoot.hidden;
    if (!visible) { ori.classList.remove('on'); cancelAnimationFrame(loop); loop = 0; return; }
    requestAnimationFrame(place);
    if (loop) return;
    // 다시 보일 때마다: 떠오름 상태를 지우고, 행성이 오른쪽에서 들어오고 ORI 가 날아 들어온다
    briefRoot.classList.remove('bs-launch'); holo.style.transition = holo.style.transform = holo.style.opacity = '';
    if (!reduced) {
      view.classList.remove('bs-enter'); void view.offsetWidth; view.classList.add('bs-enter');
      setTimeout(() => view.classList.remove('bs-enter'), 8000);
    }
    last = 0; loop = requestAnimationFrame(frame);
  };
  const watch = new MutationObserver(onShow);
  watch.observe(briefRoot, { attributes: true, attributeFilter: ['hidden'] });
  watch.observe(introRoot, { attributes: true, attributeFilter: ['hidden'] });
  onShow();
  requestAnimationFrame(place);

  /** '선택 시작': 창밖 행성(게임의 3D 행성)이 게임 첫 화면 자리로 떠오르는 동안 나머지를 걷는다. 걸리는 시간(ms)을 돌려준다 */
  launchPlanet = () => {
    if (briefRoot.hidden || !introRoot.classList.contains('bs-window')) return 0;
    view.classList.remove('bs-enter');
    briefRoot.classList.add('bs-launch');
    document.dispatchEvent(new CustomEvent('brief:launch')); // 게임 행성이 첫 화면 자리로 떠오른다 (main.js)
    return reduced ? 0 : 2200;
  };
}
