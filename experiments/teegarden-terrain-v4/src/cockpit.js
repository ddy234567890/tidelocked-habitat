// 조종석 홀로그램 장식 (시안 A+ · 2026-11-29, 사용자 요청). 모양은 cockpit-theme.css.
// 게임 동작은 건드리지 않고 장식과 '탐사 상태 큰 창'만 더한다:
//  · 조종석 틀(위 막대 · 두 기둥 · 아래 계기판 · LED 테두리 · 기둥 등), 실제 칸 위치에 맞춰 그림
//  · 화면 효과: 별빛 플레어 · 흐린 빛 방울 · 유리 반사 · 점 무늬 · 지나가는 밝은 띠 · 가장자리 번짐
//  · 대원 · 행성 큰 창의 얼굴/행성 둘레에 호마다 다른 방향 · 속도로 도는 홀로그램 고리
//  · 탐사 상태 큰 창: 왼쪽 칸의 □ 단추로 연다 (값은 왼쪽 칸에서 읽음, 주차 단추는 원래 탭을 대신 누름)
const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const hud = $('#hud');

// ── 조종석 틀 ──
// 2026-11-29 정리: 틀을 화면 비율대로 늘리면 작은 화면에서 기둥이 글 칸을 덮었다.
// 이제는 실제 칸 위치(px)를 재서 그린다: 유리창 = 왼쪽 칸 오른쪽 ~ 오른쪽 칸 왼쪽,
// 아래 계기판 = 선지판 바로 위부터. 화면 크기가 바뀌면 다시 그린다.
const frame = document.createElement('div');
frame.className = 'ck-frame'; frame.setAttribute('aria-hidden', 'true');
frame.innerHTML = `<svg><defs>
  <linearGradient id="ck-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060A1C"/><stop offset="1" stop-color="#010208"/></linearGradient>
  <linearGradient id="ck-dash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#03081A" stop-opacity=".55"/><stop offset=".35" stop-color="#02040C" stop-opacity=".82"/><stop offset="1" stop-color="#010208" stop-opacity=".92"/></linearGradient>
  <filter id="ck-bloom" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
 </defs><g class="ck-shape"></g></svg>
<span class="ck-lamp"></span><span class="ck-lamp"></span>`;
hud.prepend(frame);
const rect = s => $(s)?.getBoundingClientRect();
function drawFrame() {
  const W = innerWidth, H = innerHeight;
  if (W <= 960) return;
  const left = rect('.p-left'), right = rect('.p-right'), dec = rect('.p-decision');
  if (!left || !right || !dec) return;
  const T = 30;                                   // 위 막대 높이
  const L = Math.round(left.right + 10), R = Math.round(right.left - 10);
  const B = Math.round(dec.top - 12);             // 아래 계기판 윗선
  const S = 18;                                   // 기둥이 안쪽으로 들어오는 정도
  const svg = frame.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const cx = W / 2;
  frame.querySelector('.ck-shape').innerHTML = `
   <path d="M0 0H${W}V${T}H0Z" fill="url(#ck-metal)"/>
   <path d="M${cx - 160} 0H${cx + 160}L${cx + 146} ${T - 8}H${cx - 146}Z" fill="#0A1230" stroke="#1E4FB0" stroke-opacity=".7"/>
   <path d="M0 ${T}H${L}L${L + S} ${B}H0Z" fill="url(#ck-metal)" opacity=".94"/>
   <path d="M${W} ${T}H${R}L${R - S} ${B}H${W}Z" fill="url(#ck-metal)" opacity=".94"/>
   <path d="M0 ${B}H${W}V${H}H0Z" fill="url(#ck-dash)"/>
   <g filter="url(#ck-bloom)" opacity=".7" stroke="#3D8BFF" stroke-width="3" fill="none">
    <path d="M${L} ${T}L${L + S} ${B}H${R - S}L${R} ${T}Z"/>
   </g>
   <g stroke="#8FC1FF" stroke-width="1.2" fill="none">
    <path d="M${L} ${T}L${L + S} ${B}"/><path d="M${R} ${T}L${R - S} ${B}"/>
    <path d="M${L} ${T}H${R}" stroke-opacity=".55"/><path d="M0 ${B}H${W}" stroke-opacity=".45"/>
    <path d="M${cx - 90} ${B}h180" stroke-width="2"/>
   </g>`;
  const lamps = frame.querySelectorAll('.ck-lamp'), mid = T + (B - T) * 0.42;
  lamps[0].style.cssText = `left:${L + S * 0.42}px;top:${mid}px`;
  lamps[1].style.cssText = `left:${R - S * 0.42}px;top:${mid}px`;
  flare.style.left = `${L + 6}px`; flare.style.top = `${T - 34}px`;
  streak.style.top = `${T + 4}px`; streak.style.left = `${L}px`;
  // 선지판 아래 빛 받침을 육각판(지도) 가운데에 맞춘다
  const map = rect('.hb-map') || rect('#hex-board');
  const c = map && map.width ? map.left + map.width / 2 : cx;
  $('.p-decision').style.setProperty('--ck-cx', `${Math.round(c - dec.left)}px`);
}

// ── 화면 효과 (맨 위, 누르기를 막지 않음) ──
const fx = document.createElement('div');
fx.className = 'ck-fx'; fx.setAttribute('aria-hidden', 'true');
fx.innerHTML = `
<span class="ck-flare" style="width:68px;height:68px;background:radial-gradient(circle,#F2EBDB 0,rgba(255,153,61,.7) 18%,rgba(255,153,61,.15) 45%,transparent 70%)"></span>
<span class="ck-streak"></span>
<span class="ck-bokeh" style="left:6%;top:66%;width:70px;height:70px;background:rgba(61,139,255,.2)"></span>
<span class="ck-bokeh" style="left:90%;top:58%;width:46px;height:46px;background:rgba(143,193,255,.18)"></span>
<span class="ck-bokeh" style="left:78%;top:13%;width:110px;height:110px;background:rgba(46,77,189,.22);filter:blur(16px)"></span>
<span class="ck-sheen"></span><span class="ck-dots"></span><span class="ck-band"></span><span class="ck-vig"></span>`;
document.body.append(fx);
const flare = fx.querySelector('.ck-flare'), streak = fx.querySelector('.ck-streak');

// ── 큰 창의 도는 고리 ──
// 호마다 [반지름, 시작각, 끝각, 굵기, 색, 방향, 한 바퀴 초, 그리는 주기 초, 시작 늦춤 초]
const ARCS = [
  [96, -158, -104, 1.4, '#D1E6FF', 'ck-cw', 70, 7, 0], [96, 28, 64, 1.4, '#D1E6FF', 'ck-ccw', 55, 9, 1.2],
  [86, -34, -18, 2.4, '#FF993D', 'ck-cw', 8, 5.5, 1.6], [82, -80, 95, .8, '#3D8BFF', 'ck-cw', 34, 11, .8],
  [78, -40, 10, 2.2, '#D1E6FF', 'ck-ccw', 11, 6.5, .2], [78, 60, 85, 2.2, '#D1E6FF', 'ck-ccw', 11, 6.5, .9], [78, 150, 190, 2.2, '#D1E6FF', 'ck-ccw', 11, 6.5, 1.4],
  [72, 200, 330, 5, '#73A8FF', 'ck-cw', 44, 12, 3]
];
const pt = (r, a) => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
function rings() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-100 -100 200 200'); svg.setAttribute('class', 'ck-rings'); svg.setAttribute('aria-hidden', 'true');
  const ring = (r, w, color, dash, n, t) => `<g class="r" style="--n:${n};--t:${t}s"><circle r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity=".55" pathLength="100" stroke-dasharray="${dash}"/></g>`;
  svg.innerHTML = ring(91, .6, '#73A8FF', '0.3 1.1 0.3 1.1 0.3 6 0.3 1.1 0.3 14 0.3 2.4 0.3 2.4 0.3 9', 'ck-cw', 26)
    + ring(88, 3, '#8FC1FF', '17 3 4 7 23 4 2 11 6 14 9 0', 'ck-ccw', 15)
    + ARCS.map(([r, a0, a1, w, c, n, t, p, dl]) => `<g class="r" style="--n:${n};--t:${t}s"><path class="d" pathLength="100" style="--p:${p}s;--dl:${dl}s" d="M${pt(r, a0)}A${r} ${r} 0 ${(a1 - a0) % 360 > 180 ? 1 : 0} 1 ${pt(r, a1)}" fill="none" stroke="${c}" stroke-width="${w}"/></g>`).join('');
  return svg;
}
function wrapWithRings(el) {
  if (!el || el.parentElement?.classList.contains('ck-face-wrap')) return;
  const wrap = document.createElement('div'); wrap.className = 'ck-face-wrap';
  el.before(wrap); wrap.append(el, rings());
}
wrapWithRings($('#crew-big'));
wrapWithRings($('.data-globe'));

// ── 탐사 상태 큰 창 ──
const dialog = document.createElement('div');
dialog.className = 'data-modal status-modal'; dialog.hidden = true;   // data-modal: 열려 있는 동안 main.js 키보드 조작이 멈춘다
dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'st-title');
dialog.innerHTML = `
 <div class="data-card status-card">
  <div class="titlebar"><span id="st-title">탐사 상태</span><span class="live">STATUS · DETAIL</span><span class="wbtns"><button type="button" class="wbtn" id="st-close" aria-label="큰 창 닫기">×</button></span></div>
  <div class="st-body">
   <section><p class="st-h">기지 자원 · 하나라도 0 이 되면 실패</p><div class="st-bars"></div><p class="st-note">게이지가 하나라도 0이 되면 실패해요.</p></section>
   <section>
    <p class="st-h">TEMP · 기온</p><div class="st-pair" data-k="temp"></div>
    <p class="st-h">O₂ · 산소</p><div class="st-pair" data-k="o2"></div>
    <p class="st-h">주차 · 누르면 그 주에 고른 선지를 왼쪽 칸에 보여 줘요</p><div class="st-weeks"></div>
   </section>
  </div>
 </div>`;
document.body.append(dialog);
const pair = (out, base) => `<div><small>바깥</small><b>${out}</b></div><div><small>기지 안</small><b>${base}</b></div>`;
const text = s => $(s)?.textContent.trim() || '—';
function fillStatus() {
  dialog.querySelector('.st-bars').replaceChildren(...[...document.querySelectorAll('#hud-gauges .gauge-row')].map(row => {
    const col = document.createElement('div'), value = Number(row.querySelector('.g-val').textContent) || 0;
    col.className = 'st-col' + (row.classList.contains('low') ? ' low' : '');
    col.innerHTML = '<b></b><div class="st-bar"><i></i></div><span></span>';
    col.querySelector('b').textContent = String(value);
    col.querySelector('i').style.height = `calc(${Math.min(100, value)}% - 6px)`;
    col.querySelector('span').textContent = row.querySelector('.g-name').textContent;
    return col;
  }));
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  dialog.querySelector('[data-k="temp"]').innerHTML = pair(esc(text('#hud-temp-out')), esc(text('#hud-temp')));
  dialog.querySelector('[data-k="o2"]').innerHTML = pair(esc(text('#hud-o2-out')), esc(text('#hud-o2')));
  dialog.querySelector('.st-weeks').replaceChildren(...[...document.querySelectorAll('#hud .p-left .tab')].map(tab => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = tab.classList.contains('tab-now') ? '현재' : tab.textContent.trim();
    b.disabled = tab.disabled; b.classList.toggle('on', tab.classList.contains('on'));
    b.addEventListener('click', () => { tab.click(); close(); });
    return b;
  }));
}
let opener = null;
const open = () => { fillStatus(); opener = document.activeElement; dialog.hidden = false; $('#st-close').focus(); };
const close = () => { dialog.hidden = true; opener?.focus?.(); };
const maxBtn = document.createElement('button');
maxBtn.type = 'button'; maxBtn.className = 'ck-stat-max'; maxBtn.textContent = '□'; maxBtn.setAttribute('aria-label', '탐사 상태 크게 보기');
maxBtn.addEventListener('click', open);
$('.p-left')?.append(maxBtn);
$('#st-close').addEventListener('click', close);
dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });

// 값이 늦게 채워지므로 잠깐 기다렸다가 채운다 (행성 · 게이지 자료)
drawFrame();
addEventListener('resize', drawFrame);
const ro = new ResizeObserver(drawFrame);
['.p-left', '.p-right', '.p-decision', '#hex-board'].forEach(s => $(s) && ro.observe($(s)));
setTimeout(drawFrame, 1500);
