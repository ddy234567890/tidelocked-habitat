// 조종석 홀로그램 장식 (시안 A+ · 2026-11-29, 사용자 요청). 모양은 cockpit-theme.css.
// 게임 동작은 건드리지 않고 장식과 '탐사 상태 큰 창'만 더한다:
//  · 조종석 틀(위 막대 · 두 기둥 · 아래 계기판 · LED 테두리 · 기둥 등)과 위 막대에 새긴 자원 이름
//  · 행성 양옆 온도 눈금자 (값은 행성 정보 칸의 낮 최고 · 밤 최저를 그대로 읽음)
//  · 화면 효과: 별빛 플레어 · 흐린 빛 방울 · 유리 반사 · 점 무늬 · 지나가는 밝은 띠 · 가장자리 번짐
//  · 대원 · 행성 큰 창의 얼굴/행성 둘레에 호마다 다른 방향 · 속도로 도는 홀로그램 고리
//  · 탐사 상태 큰 창: 왼쪽 칸의 □ 단추로 연다 (값은 왼쪽 칸에서 읽음, 주차 단추는 원래 탭을 대신 누름)
const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const hud = $('#hud');

// ── 조종석 틀 ──
const frame = document.createElement('div');
frame.className = 'ck-frame'; frame.setAttribute('aria-hidden', 'true');
frame.innerHTML = `
<svg viewBox="0 0 1600 900" preserveAspectRatio="none">
 <defs>
  <linearGradient id="ck-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060A1C"/><stop offset=".6" stop-color="#03050F"/><stop offset="1" stop-color="#010208"/></linearGradient>
  <linearGradient id="ck-side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#010208" stop-opacity=".96"/><stop offset=".9" stop-color="#03050F" stop-opacity=".94"/><stop offset="1" stop-color="#0A1230" stop-opacity=".94"/></linearGradient>
  <linearGradient id="ck-sideR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#010208" stop-opacity=".96"/><stop offset=".9" stop-color="#03050F" stop-opacity=".94"/><stop offset="1" stop-color="#0A1230" stop-opacity=".94"/></linearGradient>
  <filter id="ck-bloom" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>
 </defs>
 <path d="M0 0H1600V58L1270 98H330L0 58Z" fill="url(#ck-metal)"/>
 <path d="M520 0H1080L1050 40H550Z" fill="#0A1230" stroke="#1E4FB0" stroke-opacity=".7"/>
 <path d="M0 58L330 98L445 470L400 900H0Z" fill="url(#ck-side)"/>
 <path d="M1600 58L1270 98L1155 470L1200 900H1600Z" fill="url(#ck-sideR)"/>
 <path d="M0 900V720Q300 670 560 680L640 640H960L1040 680Q1300 670 1600 720V900Z" fill="url(#ck-metal)" opacity=".9"/>
 <g filter="url(#ck-bloom)" opacity=".85" stroke="#3D8BFF" stroke-width="4" fill="none">
  <path d="M330 98L445 470"/><path d="M1270 98L1155 470"/><path d="M330 98H1270"/><path d="M560 680L640 640H960L1040 680"/>
 </g>
 <g stroke="#8FC1FF" stroke-width="1.4" fill="none" vector-effect="non-scaling-stroke">
  <path d="M330 98L445 470" vector-effect="non-scaling-stroke"/><path d="M1270 98L1155 470" vector-effect="non-scaling-stroke"/>
  <path d="M330 98H1270" stroke-opacity=".7" vector-effect="non-scaling-stroke"/><path d="M560 680L640 640H960L1040 680" vector-effect="non-scaling-stroke"/>
  <path d="M0 720Q300 670 560 680M1040 680Q1300 670 1600 720" stroke-opacity=".45" vector-effect="non-scaling-stroke"/>
 </g>
 <g stroke="#1E4FB0" stroke-opacity=".8"><path d="M352 170l12 -3M366 215l12 -3M380 260l12 -3M394 305l12 -3"/><path d="M1248 170l-12 -3M1234 215l-12 -3M1220 260l-12 -3M1206 305l-12 -3"/></g>
</svg>
<span class="ck-lamp" style="left:24.6%;top:38%"></span><span class="ck-lamp" style="left:75.4%;top:38%"></span>
<div class="ck-engrave"></div>`;
hud.prepend(frame);
// 위 막대에 새긴 자원 이름 (게이지 이름을 그대로 읽음: 공기 · 물 | 식량 · 전력)
const engrave = frame.querySelector('.ck-engrave');
const EN = { 공기: 'AIR', 물: 'WATER', 식량: 'FOOD', 전력: 'POWER' };
function fillEngrave() {
  const names = [...document.querySelectorAll('#hud-gauges .g-name')].map(n => n.textContent.trim());
  if (!names.length) return false;
  const items = names.map(n => { const s = document.createElement('span'); s.textContent = (EN[n] ? EN[n] + ' · ' : '') + n; return s; });
  items.splice(Math.ceil(items.length / 2), 0, document.createElement('i'));
  engrave.replaceChildren(...items);
  return true;
}

// ── 온도 눈금자 (밤 · 낮) ──
function ladder(side) {
  const box = document.createElement('div');
  box.className = 'ck-ladder ' + side; box.setAttribute('aria-hidden', 'true');
  const ticks = [0, 25, 50, 75, 100, 125, 150, 175, 200].map((y, i) => {
    const long = i % 2 === 0, x1 = side === 'l' ? (long ? 0 : 6) : 4, x2 = side === 'l' ? 20 : (long ? 24 : 18);
    return `<path d="M${x1} ${y}H${x2}"/>`;
  }).join('');
  const spine = side === 'l' ? 'M20 0V200' : 'M4 0V200';
  const mark = side === 'l' ? 'M24 92L12 100L24 108Z' : 'M0 92L12 100L0 108Z';
  box.innerHTML = `<svg viewBox="0 0 24 200"><g stroke="#73A8FF" stroke-opacity=".8" fill="none">${ticks}<path d="${spine}"/></g><path d="${mark}" fill="${side === 'l' ? '#8FC1FF' : '#FF993D'}"/></svg><small>${side === 'l' ? 'NIGHT' : 'DAY'}</small><span></span>`;
  hud.append(box);
  return box.querySelector('span');
}
const nightVal = ladder('l'), dayVal = ladder('r');
function fillLadder() {
  const n = $('#fact-night')?.textContent.trim(), d = $('#fact-day')?.textContent.trim();
  nightVal.textContent = n ?? ''; dayVal.textContent = d ?? '';
}

// ── 화면 효과 (맨 위, 누르기를 막지 않음) ──
const fx = document.createElement('div');
fx.className = 'ck-fx'; fx.setAttribute('aria-hidden', 'true');
fx.innerHTML = `
<span class="ck-flare" style="left:19%;top:12%;width:80px;height:80px;background:radial-gradient(circle,#F2EBDB 0,rgba(255,153,61,.7) 18%,rgba(255,153,61,.15) 45%,transparent 70%)"></span>
<span class="ck-streak" style="top:calc(12% + 38px)"></span>
<span class="ck-bokeh" style="left:6%;top:66%;width:70px;height:70px;background:rgba(61,139,255,.2)"></span>
<span class="ck-bokeh" style="left:90%;top:58%;width:46px;height:46px;background:rgba(143,193,255,.18)"></span>
<span class="ck-bokeh" style="left:78%;top:13%;width:110px;height:110px;background:rgba(46,77,189,.22);filter:blur(16px)"></span>
<span class="ck-sheen"></span><span class="ck-dots"></span><span class="ck-band"></span><span class="ck-vig"></span>`;
document.body.append(fx);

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
let tries = 0;
(function wait() {
  fillLadder();
  if (!fillEngrave() && tries++ < 40) setTimeout(wait, 250);
})();
