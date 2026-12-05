// 지난 선택 돌아보기 (전개도). 선지판(hexBoard)이 받은 단계 상태를 주차별로 적어 두었다가, 결과 화면의 '되짚어 보기' 창 안에 전개도로 보여 준다.
// 시간은 왼쪽 → 오른쪽, 영향을 주고받은 선택끼리 가까이 모이고 바닥을 흐르는 선으로 이어진다 (굵을수록 영향이 크다).
// 토큰이 클수록 중대한 선택, 파랑은 얻은 게 많은 선택 · 주황은 잃은 게 많은 선택. 토큰에 올리거나 누르면 아래에 정보가 뜬다.
// 기록은 이 판 안에서만 한다 (main.js 는 기록만 넘긴다). 새로고침하면 처음부터 다시 적는다.
// (2026-11-28 사용자 요청으로 거품 지도 보기는 지웠다)
// 2026-12-05 사용자 요청: 선지 밑 질문 문장('…골라 주세요')을 빼고 득 · 실만, 그 아래 '앞 선택에 따라 달라진 결과'를 크림색으로. 토큰은 반투명 홀로그램
// 2026-12-02 사용자 요청: 게임 중 '노드 보기' 단추를 없애고 결과 화면 '되짚어 보기' 안으로 옮겼다 (mount / unmount).
//   노트북마다 깨지던 것: 칸 크기를 실제로 재서 그리고(ResizeObserver), 토큰 크기 · 이름까지 넣어 화면에 맞춘다.
//   가벼워지게: 점 바닥과 쏟아지는 점은 SVG 원 수천 개 대신 캔버스 한 장에 그린다.
import { WEEKS } from './choices.js';
import { ICONS, iconOf } from './hexIcons.js';
import { relationsFor, weightsFor, balanceFor, conditionsFor } from './relations.js';
import './field-notes.css';

const SVG = 'http://www.w3.org/2000/svg';
// 선지판 토큰과 같은 육각형 (꼭짓점이 위)
const hex = r => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const esc = text => String(text ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// 득실 → 색 이름
const sideOf = b => (Math.abs(b.net) < 2 ? 'even' : b.net > 0 ? 'gain' : 'loss');

export function createFieldNotes() {
  const log = new Map();   // 주차 번호 → [{ short, step, done, choice }]

  const panel = document.createElement('section');
  panel.className = 'fn-panel';
  panel.setAttribute('aria-label', '지난 선택 돌아보기');
  panel.innerHTML = `
    <p class="fn-legend"></p>
    <div class="fn-rows"><canvas class="fn-canvas" aria-hidden="true"></canvas><div class="fn-stage"></div></div>
    <ol class="fn-rank" aria-label="연관 순위"></ol>
    <svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
      ${Object.entries(ICONS).map(([id, d]) => `<symbol id="fn-ic-${id}" viewBox="0 0 24 24">${d}</symbol>`).join('')}
      ${/* 2026-12-05 홀로그램 토큰: 반투명 몸통 + 가로 주사선 + 비스듬히 스쳐 가는 빛 */''}
      <linearGradient id="fn-holo-gain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#73A8FF" stop-opacity=".42"/><stop offset=".55" stop-color="#2E4DBD" stop-opacity=".2"/><stop offset="1" stop-color="#121F5C" stop-opacity=".12"/></linearGradient>
      <linearGradient id="fn-holo-loss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF993D" stop-opacity=".4"/><stop offset=".55" stop-color="#FF993D" stop-opacity=".14"/><stop offset="1" stop-color="#3A1D06" stop-opacity=".1"/></linearGradient>
      <linearGradient id="fn-holo-even" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#AEB9D6" stop-opacity=".32"/><stop offset=".55" stop-color="#6A8CC8" stop-opacity=".14"/><stop offset="1" stop-color="#0B1124" stop-opacity=".1"/></linearGradient>
      <pattern id="fn-scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#D1E6FF" fill-opacity=".16"/></pattern>
      <linearGradient id="fn-shine" x1="0" y1="0" x2="1" y2="0" gradientTransform="rotate(25)">
        <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#F2EBDB" stop-opacity=".55"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
        <animate attributeName="x1" values="-1.2;1.2;1.2" keyTimes="0;.45;1" dur="3.6s" repeatCount="indefinite"/><animate attributeName="x2" values="0;2.4;2.4" keyTimes="0;.45;1" dur="3.6s" repeatCount="indefinite"/>
      </linearGradient>
    </defs></svg>
    <div class="fn-tip" role="tooltip"></div>`;
  const rows = panel.querySelector('.fn-rows'), stage = panel.querySelector('.fn-stage'), canvas = panel.querySelector('.fn-canvas');
  const tip = panel.querySelector('.fn-tip'), rankList = panel.querySelector('.fn-rank'), legend = panel.querySelector('.fn-legend');
  const ctx = canvas.getContext('2d');
  let active = false, pinned = null, links = [], nodes = [], size = [0, 0];
  const LEGEND = '<span class="fn-key gain">파랑</span> 얻은 게 더 많은 선택 · <span class="fn-key loss">주황</span> 잃은 게 더 많은 선택 · <span class="fn-key even">회색</span> 비슷함 · <span class="fn-key cond">↳ 크림</span> 앞 선택에 따라 달라진 결과. 왼쪽에서 오른쪽으로 고른 차례예요. 좌우로 끌어 둘러보고, 아이콘을 누르거나 휠·방향키로 주차마다 당겨 볼 수 있어요. <b>선</b>은 앞 선택이 뒤 선택에 준 영향이고 <b>굵을수록</b> 영향이 커요. <b>토큰이 클수록</b> 중대한 선택이에요. 토큰에 올리면 그 선택의 영향만 보이고, 정보는 왼쪽 아래에 떠요.';

  // ---- 기록: 선지판이 update 받을 때마다 부른다 ----
  // history: 게임의 선택 전체 { selection, decided }. 있으면 지난 주차도 그것으로 다시 적는다 (바로가기로 건너뛴 주차도 채워진다)
  function record(steps, history) {
    const ids = steps.map(s => s.id).join('/');
    const k = WEEKS.findIndex(w => w.steps.map(s => s.id).join('/') === ids);
    if (k < 0) return;
    if (history) for (let w = 0; w < k; w++) log.set(w + 1, WEEKS[w].steps.map(s => {
      const c = history.decided[s.id] ? s.choices.find(x => x.id === history.selection[s.id]) : null;
      return { short: s.boardName ?? s.short ?? s.label, step: s.id, done: Boolean(c), choice: c && { id: c.id, label: c.label, line: c.line, gain: c.gain, cost: c.cost } };
    }));
    for (const w of [...log.keys()]) if (w > k + 1) log.delete(w); // 처음부터 다시 시작했으면 뒤 주차 기록을 지운다
    const prev = log.get(k + 1);
    log.set(k + 1, steps.map((s, i) => {
      const done = s.status === 'done';
      if (!done && prev?.[i]?.done) return prev[i];   // 한 번 결정한 단계는 이동 중 잠깐 들어오는 빈 상태로 덮이지 않게
      const c = done ? s.choices.find(x => x.id === s.selected) : null;
      return { short: s.short, step: s.id, done, choice: c && { id: c.id, label: c.label, line: c.line, gain: c.gain, cost: c.cost } };
    }));
  }

  // ---- 그리기 ----
  // instant: 창 크기만 바뀐 경우 등장 움직임 없이 바로 다 그린 상태로
  function render(instant = false) {
    unpin(); stopFlow();
    const selection = {}, info = new Map();
    for (const wk of [...log.keys()].sort((a, b) => a - b)) log.get(wk).forEach((s, i) => {
      if (s.done && s.choice) { selection[s.step] = s.choice.id; info.set(s.step, { ...s, week: wk, order: i }); }
    });
    links = relationsFor(selection).filter(l => info.has(l.from.step) && info.has(l.to.step));
    const weights = weightsFor(selection), degree = {};
    for (const l of links) for (const s of [l.from.step, l.to.step]) degree[s] = (degree[s] ?? 0) + l.score;
    const bal = balanceFor(selection), cond = conditionsFor(selection);
    nodes = [...info.values()].map(s => ({ ...s, w: (weights[s.step]?.weight ?? 1) + 0.12 * (degree[s.step] ?? 0), parts: weights[s.step], bal: bal[s.step] ?? { gain: 0, loss: 0, net: 0 }, cond: cond[s.step] ?? [] }));
    legend.innerHTML = LEGEND;
    if (!nodes.length) { stage.innerHTML = '<p class="fn-empty">아직 결정한 선택이 없어요.</p>'; rankList.hidden = true; clearCanvas(); return; }
    rankList.innerHTML = links.slice(0, 3).map((l, k) => `<li data-k="${k}"><b>${k + 1}</b><span>W${l.from.week} ${esc(l.from.label)} → W${l.to.week} ${esc(l.to.label)}</span><small>${esc(l.reasons[0].text)}${l.reasons.length > 1 ? ` 외 ${l.reasons.length - 1}가지` : ''}</small></li>`).join('');
    rankList.hidden = !links.length;
    size = [rows.clientWidth, rows.clientHeight];
    renderNodes(Math.max(300, size[0]), Math.max(240, size[1]), instant);
  }
  function clearCanvas() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); }
  // ---- 전개도 보기 (2026-11-28 기본, 투시): 비스듬히 내려다보는 점 바닥 위에 토큰을 세운다 ----
  // 시간은 왼쪽 → 오른쪽 (고른 차례마다 한 칸), 앞뒤(깊이)는 영향을 주고받은 선택끼리 가까워지게 잡는다. 선은 영향뿐이고 셀수록 굵다.
  // 바닥은 작은 점들이고, 중대한 토큰 아래는 언덕처럼 솟는다. 열면: 점 바닥이 깔리고 → 토큰마다 위에서 점이 쏟아져 육각형으로 모이고 → 영향 선이 그려진다.
  // 휠 · 손가락으로 밀기 · 방향키 · 오른쪽 아래 단추로 주차 단위로 당겨 확대된다 (전체 → W1 → W2 …).
  const TILT = 38 * Math.PI / 180, FOCAL = 1000, ZOOM_MS = 950;
  const smooth01 = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  let flow = null;
  function stopFlow() { if (flow) cancelAnimationFrame(flow.raf); flow = null; }
  function renderNodes(W, H, instant) {
    stopFlow();
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const list = nodes.slice().sort((a, b) => a.week - b.week || a.order - b.order), n = list.length, STEP = 150;
    const lo = Math.min(...list.map(p => p.w)), hi = Math.max(...list.map(p => p.w));
    // 평면 자리 (X 시간, Z 깊이: 앞쪽이 +)
    const pts = list.map((p, i) => ({ ...p, X: i * STEP, Z: ((i * 7) % 5 - 2) * 70, r: 15 + 13 * Math.pow((p.w - lo) / (hi - lo || 1), 0.8) }));
    const at = new Map(pts.map(p => [p.step, p]));
    const edges = links.map((l, k) => ({ l, k, a: at.get(l.from.step), b: at.get(l.to.step) })).filter(e => e.a && e.b);
    const sMin = Math.min(...links.map(l => l.score)), sMax = Math.max(...links.map(l => l.score));
    const widthOf = score => 1.2 + 6.3 * Math.pow((score - sMin) / (sMax - sMin || 1), 1.2);
    for (let it = 0; it < 360; it++) {
      for (const { a, b, l } of edges) { const d = (b.Z - a.Z) * 0.006 * l.score; a.Z += d; b.Z -= d; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = pts[i], b = pts[j], dx = Math.abs(b.X - a.X);
        if (dx > 190) continue;
        const need = 90 + a.r + b.r - dx * 0.3, dz = b.Z - a.Z;
        if (Math.abs(dz) < need) { const push = (need - Math.abs(dz)) * 0.25 * (dz >= 0 ? 1 : -1) || 0.5; a.Z -= push; b.Z += push; }
      }
      for (const p of pts) { p.Z *= 0.998; p.Z = Math.max(-300, Math.min(300, p.Z)); }
    }
    const minX = pts[0].X, maxX = pts.at(-1).X, minZ = Math.min(...pts.map(p => p.Z)), maxZ = Math.max(...pts.map(p => p.Z));
    // 바닥 높이: 중대한 토큰 아래가 솟는다
    const hill = (X, Z) => pts.reduce((h, p) => h + p.r * 2.4 * Math.exp(-((X - p.X) ** 2 + (Z - p.Z) ** 2) / (2 * 75 * 75)), 0);
    pts.forEach(p => { p.ground = hill(p.X, p.Z); p.Y = p.ground + p.r * 1.6 + 10; });
    // 점 바닥 (캔버스에 그린다)
    const floor = [];
    for (let X = minX - 300; X <= maxX + 300; X += 48) for (let Z = minZ - 260; Z <= maxZ + 260; Z += 48) { const Y = hill(X, Z); floor.push({ X, Z, Y, a: 0.35 + Math.min(0.65, Y / 60) }); }
    // 영향 선: 바닥에 붙어 흐르는 곡선. 앞 토큰 그림자 가장자리에서 나가 뒤 토큰 그림자 가장자리로 들어간다.
    const curves = edges.map(e => {
      const dx = e.b.X - e.a.X, dz = e.b.Z - e.a.Z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      const A = [e.a.X + ux * e.a.r * 1.25, e.a.Z + uz * e.a.r * 1.25], B = [e.b.X - ux * e.b.r * 1.25, e.b.Z - uz * e.b.r * 1.25];
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]), bend = Math.min(0.35, 40 / (len || 1)) * (e.k % 2 ? 1 : -1); // 겹치지 않게 번갈아 살짝 휜다
      const C = [(A[0] + B[0]) / 2 - uz * len * bend, (A[1] + B[1]) / 2 + ux * len * bend], samples = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, u = 1 - t, X = u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], Z = u * u * A[1] + 2 * u * t * C[1] + t * t * B[1];
        samples.push([X, hill(X, Z) + 3, Z]);
      }
      return { ...e, samples };
    });
    const weeks = [...new Set(pts.map(p => p.week))].map(wk => {
      const row = pts.filter(p => p.week === wk);
      return { wk, x0: row[0].X - STEP / 2, x1: row.at(-1).X + STEP / 2, cx: row.reduce((s, p) => s + p.X, 0) / row.length, cz: row.reduce((s, p) => s + p.Z, 0) / row.length };
    });

    // ---- 그리기 요소 ----
    const svg = [];
    svg.push(`<g class="fn-bands">${weeks.map(w => `<polygon class="fn-band${w.wk % 2 ? '' : ' alt'}"/><text class="fn-wkl">W${w.wk}</text>`).join('')}</g>`);
    svg.push(`<g class="fn-shadows">${pts.map(() => '<polygon class="fn-shadow"/><line class="fn-stem"/>').join('')}</g>`);
    svg.push(`<g class="fn-wires">${curves.slice().reverse().map(({ l, k }) => `<path class="fn-wire${k < 3 ? ' top' : ''}" data-a="${esc(l.from.step)}" data-b="${esc(l.to.step)}" data-k="${k}"/>`).join('')}</g>`);
    svg.push(`<g class="fn-badges">${curves.filter(c => c.k < 3).map(({ k }) => `<g class="fn-badge" data-k="${k}"><circle r="10"/><text y="4">${k + 1}</text></g>`).join('')}</g>`);
    // 토큰: 위에서 쏟아지는 점(불꽃, 캔버스)이 육각형 자리로 모인 뒤 몸체가 나타난다
    const sparkOf = r => {
      const out = [];
      for (let i = 0; i < 40; i++) {
        let tx, ty;
        if (i < 32) { const k = i / 32 * 6, side = Math.floor(k), f = k - side, a0 = Math.PI / 3 * side - Math.PI / 2, a1 = a0 + Math.PI / 3; tx = r * (Math.cos(a0) * (1 - f) + Math.cos(a1) * f); ty = r * (Math.sin(a0) * (1 - f) + Math.sin(a1) * f); }
        else { const a = Math.random() * 6.28, d = Math.random() * r * 0.6; tx = Math.cos(a) * d; ty = Math.sin(a) * d; }
        out.push({ tx, ty, sx: tx + (Math.random() - 0.5) * 70, sy: -160 - Math.random() * 220, lag: Math.random() * 0.35 });
      }
      return out;
    };
    pts.forEach(p => { p.sparks = sparkOf(p.r); });
    for (const p of pts) svg.push(`<g class="fn-n ${sideOf(p.bal)}" data-step="${esc(p.step)}" tabindex="0" role="button" aria-label="W${p.week} ${esc(p.short)}: ${esc(p.choice.label)}">
        <g class="fn-body" style="opacity:0"><circle class="hit" r="${(p.r + 6).toFixed(1)}"/><polygon class="halo" points="${hex(p.r + 6)}"/><polygon class="tok-glow" points="${hex(p.r + 2)}"/><polygon class="tok" points="${hex(p.r)}" fill="url(#fn-holo-${sideOf(p.bal)})"/><polygon class="tok-scan" points="${hex(p.r - 1)}"/><polygon class="tok-shine" points="${hex(p.r - 1)}"/><polygon class="tok-in" points="${hex(p.r - 4)}"/>
        <use href="#fn-ic-${iconOf(p.choice.id)}" x="${(-p.r * 0.55).toFixed(1)}" y="${(-p.r * 0.55).toFixed(1)}" width="${(p.r * 1.1).toFixed(1)}" height="${(p.r * 1.1).toFixed(1)}" class="ic"/>
        <g class="fn-sign" transform="translate(${(p.r * 0.8).toFixed(1)} ${(-p.r * 0.8).toFixed(1)})"><circle r="7"/><text y="4">${p.bal.net > 1 ? '+' : p.bal.net < -1 ? '−' : '='}</text></g></g>
        <g class="fn-labels" style="opacity:0"><text class="lab">${esc(p.choice.label)}</text><text class="sub"><tspan class="g">득 +${p.bal.gain}</tspan>   <tspan class="l">실 −${p.bal.loss}</tspan></text>${p.cond.length ? `<text class="cond">↳ ${esc(p.cond[0].text)}${p.cond.length > 1 ? ` 외 ${p.cond.length - 1}` : ''}</text>` : ''}</g>
      </g>`);
    const pager = `<nav class="fn-pager" aria-label="주차 보기"><button type="button" data-f="-1">전체</button>${weeks.map((w, i) => `<button type="button" data-f="${i}">W${w.wk}</button>`).join('')}<span class="fn-hint">휠 · 밀기 · ←→ 로 주차 넘기기</span></nav>`;
    stage.innerHTML = `<svg class="fn-map nodes flow3d" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="${SVG}">${svg.join('')}</svg>${pager}`;
    const map = stage.querySelector('.fn-map');
    const el = {
      bands: [...map.querySelectorAll('.fn-band')], wkl: [...map.querySelectorAll('.fn-wkl')],
      shadows: [...map.querySelectorAll('.fn-shadow')], stems: [...map.querySelectorAll('.fn-stem')], wires: new Map([...map.querySelectorAll('.fn-wire')].map(w => [Number(w.dataset.k), w])),
      badges: new Map([...map.querySelectorAll('.fn-badge')].map(b => [Number(b.dataset.k), b])), nodes: [...map.querySelectorAll('.fn-n')]
    };
    el.nodes.forEach((g, i) => { pts[i].g = g; pts[i].body = g.querySelector('.fn-body'); pts[i].labels = g.querySelector('.fn-labels'); pts[i].lab = g.querySelector('.lab'); pts[i].sub = g.querySelector('.sub'); pts[i].cnd = g.querySelector('.cond'); });
    // 이름 칸 너비 (화면 px): 글자 수로 어림한다. 화면에 맞출 때 이름이 잘리지 않게 쓴다
    pts.forEach(p => { const c = p.cond[0] ? p.cond[0].text.length + 4 : 0; p.half = Math.max(String(p.choice.label).length * 7.5, 16 * 3.4, c * 5.6); });

    // ---- 카메라 ----
    const pager0 = stage.querySelector('.fn-pager');
    const pagerOnTop = pager0.offsetTop < H / 2; // 좁은 화면에서는 주차 단추가 위에 있다
    const top = pagerOnTop ? pager0.offsetHeight + 20 : 26;
    const bottom = Math.max(pagerOnTop ? 20 : pager0.offsetHeight + 16, rankList.offsetHeight ? rankList.offsetHeight + 16 : 20), cx = W / 2, cy = top + (H - top - bottom) / 2;
    const project = (X, Y, Z, cam) => {
      const dx = (X - cam.tx) * cam.s, dy = Y * cam.s, dz = (Z - cam.tz) * cam.s;
      const up = dy * Math.cos(TILT) - dz * Math.sin(TILT), depth = -dy * Math.sin(TILT) - dz * Math.cos(TILT), k = FOCAL / Math.max(120, FOCAL + depth);
      return [cx + cam.ox + dx * k, cy + cam.oy - up * k, k];
    };
    // 토큰 + 이름이 차지하는 화면 상자. labels 가 false 면 토큰만 (전체 보기는 이름을 숨긴다)
    const boxOf = (sel, cam, labels = true) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of sel) {
        const [x, y, k] = project(p.X, p.Y, p.Z, cam), g = cam.s * k, rr = (p.r + 8) * g, ls = Math.max(1, 0.9 / g);
        const half = labels ? Math.max(rr, p.half) : rr;
        x0 = Math.min(x0, x - half); x1 = Math.max(x1, x + half);
        y0 = Math.min(y0, y - rr); y1 = Math.max(y1, labels ? y + (p.r + 6) * g + (p.cond.length ? 47 : 32) * Math.max(1, ls * g) : y + rr);
      }
      return { x0, x1, y0, y1 };
    };
    // sel 이 칸 안에 꽉 차게 크기 · 가운데를 맞춘다
    const fit = (sel, cam, maxS, labels = true) => {
      const availW = Math.max(120, W - 24), availH = Math.max(100, H - top - bottom); // 칸이 아주 작아도 0 이나 음수로 접히지 않게
      for (let it = 0; it < 6; it++) {
        const b = boxOf(sel, cam, labels);
        const k = Math.min(availW / (b.x1 - b.x0 || 1), availH / (b.y1 - b.y0 || 1));
        if (!Number.isFinite(k) || k <= 0) break;
        cam.s = Math.max(0.05, Math.min(maxS, cam.s * k));
        const b2 = boxOf(sel, cam, labels);
        cam.ox += cx - (b2.x0 + b2.x1) / 2;
        cam.oy += cy - (b2.y0 + b2.y1) / 2;
      }
      return cam;
    };
    // 2026-12-02 사용자: 전체 보기에서는 이름이 다 겹치니 아이콘만 (이름은 주차를 당겨 보면 나온다)
    const home = fit(pts, { tx: (minX + maxX) / 2, tz: (minZ + maxZ) / 2, s: 1, ox: 0, oy: 0 }, 2.4, false);
    map.classList.add('overview');
    // 주차 보기: 그 주 토큰들이 화면 가운데에 크게
    const weekCam = i => fit(pts.filter(p => p.week === weeks[i].wk), { tx: weeks[i].cx, tz: weeks[i].cz, s: home.s * 2, ox: 0, oy: 0 }, 2.4);
    flow = { raf: 0, t0: performance.now(), focus: -1, cam: { ...home }, from: null, to: null, tw: 0, weeks, pager: pager0 };
    const calm = reduced() || instant;
    if (calm) flow.t0 -= 60000;
    const setFocus = f => {
      if (!flow) return;
      f = Math.max(-1, Math.min(weeks.length - 1, f));
      flow.focus = f; unpin();
      map.classList.toggle('overview', f < 0);
      flow.from = { ...flow.cam }; flow.to = f < 0 ? { ...home } : weekCam(f); flow.tw = performance.now();
      if (reduced()) flow.cam = { ...flow.to };
      flow.pager.querySelectorAll('button').forEach(b => b.classList.toggle('on', Number(b.dataset.f) === f));
      kick();
    };
    flow.setFocus = setFocus;
    // 좌우로 밀기: 카메라 중심을 시간 줄 위에서 옮긴다 (판 양끝을 조금 넘어서까지)
    flow.pan = tx => { flow.to = null; flow.cam.tx = Math.max(minX - STEP, Math.min(maxX + STEP, tx)); kick(); };
    flow.pager.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { e.stopPropagation(); setFocus(Number(b.dataset.f)); } });
    flow.pager.querySelector('[data-f="-1"]').classList.add('on');

    const ease = u => 1 - Math.pow(1 - u, 3);
    function tick(now) {
      if (!flow || !active) { if (flow) flow.raf = 0; return; }
      const t = (now - flow.t0) / 1000;
      let moving = false;
      if (flow.to) {
        const u = Math.min(1, (now - flow.tw) / ZOOM_MS), e = ease(u);
        for (const key of ['tx', 'tz', 's', 'ox', 'oy']) flow.cam[key] = flow.from[key] + (flow.to[key] - flow.from[key]) * e;
        if (u >= 1) flow.to = null; else moving = true;
      }
      const cam = flow.cam;
      // 캔버스: 점 바닥 (왼쪽부터 깔린다, 멀수록 흐리다) + 쏟아지는 점
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#8FC1FF';
      const dotR = Math.sqrt(cam.s) * 1.15;
      for (const d of floor) {
        const [x, y, k] = project(d.X, d.Y, d.Z, cam);
        if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
        const show = smooth01(0, 0.7, t - (d.X - minX + 300) / (maxX - minX + 600) * 0.8);
        const a = show * Math.min(1, 0.25 + 0.75 * k * k) * d.a;
        if (a < 0.02) continue;
        const r = Math.max(0.4, Math.min(2.6, dotR * k));
        ctx.globalAlpha = a; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      if (t < 0.35 + n * 0.09 + 1.6) moving = true;
      weeks.forEach((w, i) => {
        const z0 = minZ - 200, z1 = maxZ + 200, q = [[w.x0, z0], [w.x1, z0], [w.x1, z1], [w.x0, z1]].map(([X, Z]) => project(X, 0, Z, cam));
        el.bands[i].setAttribute('points', q.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '));
        el.bands[i].style.opacity = smooth01(0.2, 0.9, t);
        const lp = project((w.x0 + w.x1) / 2, 0, z0, cam);
        el.wkl[i].setAttribute('x', lp[0].toFixed(1)); el.wkl[i].setAttribute('y', Math.max(14, lp[1] - 8).toFixed(1)); el.wkl[i].style.opacity = smooth01(0.3, 1, t) * (flow.focus < 0 || flow.focus === i ? 1 : 0.35);
      });
      // 토큰
      const lastIn = 0.35 + (n - 1) * 0.09 + 1.1;
      ctx.fillStyle = '#DCE6FF';
      pts.forEach((p, i) => {
        const [x, y, k] = project(p.X, p.Y, p.Z, cam), g = cam.s * k, start = 0.35 + i * 0.09;
        p.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${g.toFixed(3)})`);
        const sh = [...Array(6)].map((_, j) => { const a = Math.PI / 3 * j - Math.PI / 2; return project(p.X + Math.cos(a) * p.r * 1.25, p.ground + 1, p.Z + Math.sin(a) * p.r * 1.25, cam); });
        el.shadows[i].setAttribute('points', sh.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '));
        el.shadows[i].style.opacity = smooth01(start + 0.5, start + 1, t);
        const foot = project(p.X, p.ground + 1, p.Z, cam), stem = el.stems[i]; // 그림자에서 토큰까지 가는 기둥
        stem.setAttribute('x1', foot[0].toFixed(1)); stem.setAttribute('y1', foot[1].toFixed(1)); stem.setAttribute('x2', x.toFixed(1)); stem.setAttribute('y2', (y + p.r * g * 0.9).toFixed(1));
        stem.style.opacity = smooth01(start + 0.7, start + 1.05, t);
        p.body.style.opacity = smooth01(start + 0.7, start + 1.05, t);
        p.labels.style.opacity = smooth01(start + 0.8, start + 1.2, t);
        // 이름은 화면에서 읽을 만한 크기로 (토큰이 작아져도)
        const ls = Math.max(1, 0.9 / g), base = (p.r + 6) / ls + 14; // 이름 줄 단위 (글자 크기와 같은 단위라 겹치지 않는다)
        p.labels.setAttribute('transform', `scale(${ls.toFixed(3)})`);
        p.lab.setAttribute('y', base.toFixed(1)); p.sub.setAttribute('y', (base + 15).toFixed(1)); p.cnd?.setAttribute('y', (base + 30).toFixed(1));
        if (t < start + 1.6) for (const s of p.sparks) {
          if (t < start + s.lag) continue;
          const u = smooth01(start + s.lag, start + s.lag + 0.75, t), fade = 1 - smooth01(start + 1.05, start + 1.5, t);
          if (fade <= 0) continue;
          ctx.globalAlpha = fade;
          ctx.fillRect(x + (s.sx + (s.tx - s.sx) * u) * g - 1.4 * g, y + (s.sy + (s.ty - s.sy) * u) * g - 1.4 * g, 2.8 * g, 2.8 * g);
        }
      });
      ctx.globalAlpha = 1;
      // 영향 선: 토큰이 다 나온 뒤 차례로 그려진다
      curves.forEach(cv => {
        const path = el.wires.get(cv.k), q = cv.samples.map(([X, Y, Z]) => project(X, Y, Z, cam));
        path.setAttribute('d', 'M' + q.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'));
        const mid = q[12], width = widthOf(cv.l.score) * Math.max(0.6, Math.min(1.3, Math.sqrt(cam.s * mid[2])));
        path.style.setProperty('--w', width.toFixed(2) + 'px');
        const begin = lastIn + (cv.l.from.week - 1) * 0.12 + cv.k * 0.05, draw = smooth01(begin, begin + 0.8, t);
        if (draw < 1) { const len = path.getTotalLength(); path.style.strokeDasharray = `${(len * draw).toFixed(1)} ${len.toFixed(1)}`; moving = true; }
        else if (path.style.strokeDasharray) path.style.strokeDasharray = '';
        const b = el.badges.get(cv.k);
        if (b) { b.setAttribute('transform', `translate(${mid[0].toFixed(1)} ${mid[1].toFixed(1)})`); b.style.opacity = smooth01(begin + 0.7, begin + 1, t); }
      });
      flow.raf = moving ? requestAnimationFrame(tick) : 0;
    }
    function kick() { if (flow && !flow.raf && active) flow.raf = requestAnimationFrame(tick); }
    flow.kick = kick;
    kick();
  }
  // 주차 넘기기: 휠 · 손가락으로 밀기 · 방향키
  let wheelAt = 0, swipe = null;
  rows.addEventListener('wheel', e => {
    if (!flow?.setFocus) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt < 520 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 4) return;
    wheelAt = now; flow.setFocus(flow.focus + ((e.deltaY || e.deltaX) > 0 ? 1 : -1));
  }, { passive: false });
  rows.addEventListener('pointerdown', e => { if (flow && e.pointerType !== 'mouse') swipe = [e.clientX, e.clientY]; });
  // 마우스로 끌어 둘러보기: 좌우로 끌면 시간 줄을 따라 판이 옆으로 밀린다
  let drag = null, dragged = false;
  rows.addEventListener('pointerdown', e => {
    if (!flow?.pan || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.fn-pager')) return;
    drag = { x: e.clientX, tx: flow.cam.tx, moved: false }; dragged = false;
  });
  addEventListener('pointermove', e => {
    if (!drag || !flow?.pan) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 4) return;
    drag.moved = true; dragged = true; rows.classList.add('dragging');
    flow.pan(drag.tx - dx / (flow.cam.s || 1));
    if (pinned) unpin();
  });
  addEventListener('pointerup', () => { if (drag) { drag = null; rows.classList.remove('dragging'); setTimeout(() => { dragged = false; }, 0); } });
  rows.addEventListener('pointerup', e => {
    if (!flow?.setFocus || !swipe) return;
    const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1]; swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 40) flow.setFocus(flow.focus + ((Math.abs(dx) > Math.abs(dy) ? -dx : -dy) > 0 ? 1 : -1));
  });
  addEventListener('keydown', e => {
    if (!active || !flow?.setFocus) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); flow.setFocus(flow.focus + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); flow.setFocus(flow.focus - 1); }
    else if (e.key === 'Home') { e.preventDefault(); flow.setFocus(-1); }
  });
  // 토큰이나 순위에 올리면 그와 이어진 토큰·선만 밝게 (나머지는 물러난다)
  function focusOn(steps) {
    const map = stage.querySelector('.fn-map');
    if (!map) return;
    map.classList.toggle('focus', Boolean(steps));
    map.querySelectorAll('[data-step]').forEach(n => n.classList.toggle('lit', Boolean(steps) && steps.includes(n.dataset.step)));
    map.querySelectorAll('.fn-wire').forEach(p => p.classList.toggle('lit', Boolean(steps) && steps.includes(p.dataset.a) && steps.includes(p.dataset.b)));
  }
  // ---- 정보: 마우스를 올리면 뜨고, 한 번 누르면 고정(다시 누르거나 다른 곳을 누르면 풀림). 칸 왼쪽 아래에 뜬다 ----
  function showTip(el) {
    if (el.dataset.k != null) return showLink(el);
    const n = nodes.find(x => x.step === el.dataset.step);
    if (!n) return;
    const c = n.choice, mine = links.filter(l => l.from.step === n.step || l.to.step === n.step), parts = n.parts ?? {};
    focusOn([n.step, ...mine.flatMap(l => [l.from.step, l.to.step])]);
    const weight = [parts.effect ? `게이지 효과 ${parts.effect}` : '', parts.events ? `얽힌 사건 ${parts.events}개` : '', parts.tests ? `엔딩 시험 ${parts.tests}개` : ''].filter(Boolean).join(' · ');
    tip.innerHTML = `<div class="t-step">W${n.week} · ${esc(n.short)}</div><div class="t-name">${esc(c.label)}</div>
      ${c.line ? `<p>${esc(c.line)}</p>` : ''}
      ${c.gain ? `<div class="t-row"><span>얻은 것</span><span>${esc(c.gain)}</span></div>` : ''}
      ${c.cost ? `<div class="t-row cost"><span>감수</span><span>${esc(c.cost)}</span></div>` : ''}
      ${n.bal ? `<div class="t-bal ${sideOf(n.bal)}"><span>득 +${n.bal.gain}</span><i><b style="width:${(100 * n.bal.gain / (n.bal.gain + n.bal.loss || 1)).toFixed(0)}%"></b></i><span>실 −${n.bal.loss}</span><em>${sideOf(n.bal) === 'gain' ? '얻은 게 더 많은 선택' : sideOf(n.bal) === 'loss' ? '잃은 게 더 많은 선택' : '얻고 잃은 게 비슷한 선택'}</em></div>` : ''}
      ${n.cond?.length ? `<ul class="t-cond">${n.cond.map(c => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}
      ${weight ? `<div class="t-links">무게 · ${weight}</div>` : ''}
      ${mine.length ? `<ul class="t-why">${mine.slice(0, 3).map(l => `<li class="${l.reasons[0].kind}">${esc(l.from.step === n.step ? l.to.label : l.from.label)} · ${l.score}점</li>`).join('')}</ul>` : ''}`;
    showDock();
  }
  function showLink(el) {
    const l = links[Number(el.dataset.k)];
    if (!l) return;
    focusOn([l.from.step, l.to.step]);
    tip.innerHTML = `<div class="t-step">연관 ${Number(el.dataset.k) + 1}위 · 영향 ${l.score}점</div>
      <div class="t-name">W${l.from.week} ${esc(l.from.label)} → W${l.to.week} ${esc(l.to.label)}</div>
      <ul class="t-why">${l.reasons.map(r => `<li class="${r.kind}">${esc(r.text)}</li>`).join('')}</ul>`;
    showDock();
  }
  function showDock() { tip.classList.add('on'); panel.classList.add('tip-on'); } // 순위 목록은 잠시 숨긴다
  const hideTip = () => { if (!pinned) { tip.classList.remove('on'); panel.classList.remove('tip-on'); focusOn(null); } };
  function unpin() { pinned?.classList.remove('pinned'); pinned = null; tip.classList.remove('on'); panel.classList.remove('tip-on'); focusOn(null); }
  const nodeOf = e => e.target.closest?.('.fn-n[data-step], .fn-wire, .fn-badge, .fn-rank li');
  for (const box of [rows, rankList]) {
    box.addEventListener('pointerover', e => { const n = nodeOf(e); if (!n || n.contains(e.relatedTarget)) return; if (!pinned) showTip(n); });
    box.addEventListener('pointerout', e => { const n = nodeOf(e); if (n && !n.contains(e.relatedTarget)) hideTip(); });
  }
  rows.addEventListener('focusin', e => { const n = nodeOf(e); if (n && !pinned) showTip(n); });
  rows.addEventListener('focusout', hideTip);
  function toggle(n) {
    // 2026-12-02 사용자: 전체 보기에서 아이콘을 누르면 그 주차로 당겨 확대하고, 그 선택의 정보를 띄운다 (W 단추까지 손이 잘 안 가서)
    if (flow?.setFocus && flow.focus < 0 && n.dataset.step) {
      const wk = nodes.find(x => x.step === n.dataset.step)?.week, i = flow.weeks.findIndex(w => w.wk === wk);
      if (i >= 0) { flow.setFocus(i); pinned = n; n.classList.add('pinned'); showTip(n); return; }
    }
    if (pinned === n) return unpin();
    unpin(); pinned = n; n.classList.add('pinned'); showTip(n);
  }
  panel.addEventListener('click', e => {
    if (dragged) return; // 둘러보느라 끈 것은 클릭이 아니다
    const n = nodeOf(e);
    if (n) return toggle(n);
    unpin();
  });
  rows.addEventListener('keydown', e => { const n = nodeOf(e); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(n); } });
  // 고정된 정보가 있으면 Esc 는 그것만 푼다 (창은 닫지 않음)
  panel.addEventListener('keydown', e => { if (e.key === 'Escape' && pinned) { e.stopPropagation(); unpin(); } });

  // ---- 넣고 빼기: 결과 화면 되짚어 보기 칸에 넣는다 ----
  // 칸 크기가 바뀌면(창 크기 · 화면 회전) 움직임 없이 다시 맞춘다
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    if (!active) return;
    const w = rows.clientWidth, h = rows.clientHeight;
    if (!w || !h || (Math.abs(w - size[0]) < 8 && Math.abs(h - size[1]) < 8)) return;
    clearTimeout(resizeTimer); resizeTimer = setTimeout(() => render(!flow || performance.now() - flow.t0 > 3000), 150);
  });
  function mount(host) {
    if (panel.parentNode !== host) host.append(panel);
    active = true;
    ro.observe(rows);
    // 칸이 화면에 놓인 뒤에야 크기를 잴 수 있다
    const go = (tries = 0) => { if (!active) return; if (rows.clientWidth && rows.clientHeight) render(); else if (tries < 20) requestAnimationFrame(() => go(tries + 1)); };
    requestAnimationFrame(() => go());
  }
  function unmount() {
    active = false;
    ro.unobserve(rows);
    unpin(); stopFlow();
  }
  const hasData = () => [...log.values()].some(list => list.some(s => s.done));

  return { record, mount, unmount, hasData };
}
