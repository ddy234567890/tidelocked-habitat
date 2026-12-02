// 행성 정보 팝업 그림 (2026-12-03, 사용자 요청).
// 처음엔 수치마다 그림 카드를 만들었는데 "글 · 설명이 많아 어지럽다" → 가운데 행성 하나만 크게 띄우고,
// 그 둘레에 짧은 수치 표시(이름 · 큰 값 · 한 줄)를 가는 선으로 이어 단다. 행성은 조석 고정 그대로 왼쪽(별 쪽)이 낮, 오른쪽이 밤.
// 수치는 #planet-facts 의 값(행성마다 planet.json ui.facts)을 그대로 읽는다. 쉬운 설명(meaning)은 화면 읽기 프로그램용 목록으로만 둔다.
// 색은 화면 토큰(파랑 단계 · 크림 · 주황)과 palette.js 의 temperatureColor 만 쓴다.
import { temperatureColor } from './palette.js';

const NS = 'http://www.w3.org/2000/svg';
const num = text => { const m = String(text).replace(/−/g, '-').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
const css = rgb => `rgb(${rgb.map(v => Math.round(v * 255)).join(',')})`;
const tempCss = c => css(temperatureColor(c, [12, 66])); // CLAUDE.md: 밤 파랑(12°C) ↔ 낮 주황(66°C)
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const EARTH_YEAR = 365.25; // 일

const W = 1000, H = 560, CX = 500, CY = 282, R = 138;
// 표시 자리: 행성 둘레의 각도(a)와 글 기준점(x, y). L 은 글이 왼쪽(오른쪽 끝 맞춤), R 은 오른쪽(왼쪽 끝 맞춤)
const SLOTS = { ul: { a: -140, x: 300, y: 118, s: 'L' }, ur: { a: -40, x: 700, y: 118, s: 'R' }, lr: { a: 40, x: 700, y: 446, s: 'R' }, ll: { a: 140, x: 300, y: 446, s: 'L' }, mr: { a: 0, x: 712, y: 282, s: 'R' } };

/** 수치 → 짧은 표시 { label, value, sub, bar } */
function callouts(facts) {
  const get = label => facts.find(f => f[0] === label)?.[1];
  const out = [], used = new Set();
  const add = (slot, keys, make) => { const vals = keys.map(get); if (vals.some(v => v == null)) return; keys.forEach(k => used.add(k)); out.push({ slot, ...make(...vals) }); };
  add('ul', ['추정 반지름'], v => ({ label: '크기 · 지구 = 1', value: '×' + num(v).toFixed(2) }));
  add('ll', ['최소질량'], v => ({ label: '질량 · 지구 = 1', value: '×' + num(v).toFixed(2), sub: '최소값' }));
  add('ur', ['공전주기'], v => ({ label: '1년', value: +num(v).toFixed(1) + '일', sub: `지구 1년에 ${Math.round(EARTH_YEAR / num(v))}바퀴` }));
  add('lr', ['밤 최저', '낮 최고'], (lo, hi) => ({ label: '기온 · 밤 ↔ 낮', value: `${num(lo)}° ~ ${num(hi)}°`, bar: [num(lo), num(hi)] }));
  add('lr', ['평형 온도'], v => ({ label: '평형 온도', value: `${num(v)}°C`, bar: [num(v), num(v)] }));
  add('mr', ['받는 빛'], v => ({ label: '받는 빛 · 지구 = 1', value: '×' + num(v) }));
  const free = Object.keys(SLOTS).filter(k => !out.some(o => o.slot === k));
  for (const [label, value] of facts) if (!used.has(label) && free.length) out.push({ slot: free.shift(), label, value });
  return out;
}

function calloutSvg({ slot, label, value, sub, bar }, i) {
  const { a, x, y, s } = SLOTS[slot], rad = a * Math.PI / 180, left = s === 'L';
  const px = CX + Math.cos(rad) * (R + 8), py = CY + Math.sin(rad) * (R + 8), kx = x + (left ? 22 : -22);
  const anchor = left ? 'end' : 'start';
  let barSvg = '';
  if (bar) {
    const bx = left ? x - 170 : x, [lo, hi] = bar;
    barSvg = lo === hi
      ? `<rect class="pd-track" x="${bx}" y="${y + 40}" width="170" height="6" rx="3"/><circle cx="${bx + 85}" cy="${y + 43}" r="7" fill="${tempCss(lo)}" class="pd-dot"/>`
      : `<defs><linearGradient id="pd-bar${i}" x1="0" x2="1"><stop offset="0" stop-color="${tempCss(lo)}"/><stop offset="1" stop-color="${tempCss(hi)}"/></linearGradient></defs>
         <rect x="${bx}" y="${y + 37}" width="170" height="10" rx="5" fill="url(#pd-bar${i})" class="pd-bar"/>`;
  }
  return `<g class="pd-call" style="--i:${i}">
    <polyline class="pd-lead" points="${px.toFixed(1)},${py.toFixed(1)} ${kx},${y - 8} ${x + (left ? 4 : -4)},${y - 8}"/>
    <circle class="pd-pin" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4"/>
    <text class="pd-label" x="${x}" y="${y - 16}" text-anchor="${anchor}">${esc(label)}</text>
    <text class="pd-value" x="${x}" y="${y + 24}" text-anchor="${anchor}">${esc(value)}</text>
    ${sub ? `<text class="pd-sub" x="${x}" y="${y + (bar ? 70 : 48)}" text-anchor="${anchor}">${esc(sub)}</text>` : ''}${barSvg}
  </g>`;
}

/** 팝업 본문: 가운데 행성 + 둘레 표시. 화면 읽기용 목록을 함께 돌려준다 */
export function planetDiagram(facts, meaning = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'pd-wrap';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'pd-svg'); svg.setAttribute('aria-hidden', 'true');
  const ring = (r, cls) => `<circle class="${cls}" cx="${CX}" cy="${CY}" r="${r}"/>`;
  svg.innerHTML = `
   <defs>
    <radialGradient id="pd-star" cx="0" cy="${CY}" r="330" gradientUnits="userSpaceOnUse">
     <stop offset="0" stop-color="#FF993D" stop-opacity=".55"/><stop offset=".45" stop-color="#FF993D" stop-opacity=".14"/><stop offset="1" stop-color="#FF993D" stop-opacity="0"/></radialGradient>
    <radialGradient id="pd-base" cx=".38" cy=".45" r=".7"><stop offset="0" stop-color="#2E4DBD" stop-opacity=".75"/><stop offset=".7" stop-color="#121F5C" stop-opacity=".85"/><stop offset="1" stop-color="#02040C"/></radialGradient>
    <linearGradient id="pd-lit" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".44" stop-color="#fff" stop-opacity=".85"/><stop offset=".56" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
    <linearGradient id="pd-day" x1="0" x2="1"><stop offset="0" stop-color="#F2EBDB" stop-opacity=".5"/><stop offset=".5" stop-color="#73A8FF" stop-opacity=".18"/><stop offset=".62" stop-color="#73A8FF" stop-opacity="0"/></linearGradient>
    <pattern id="pd-dots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.3" fill="#D1E6FF"/></pattern>
    <mask id="pd-mask"><circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#pd-lit)"/></mask>
   </defs>
   <rect x="0" y="0" width="${W}" height="${H}" fill="url(#pd-star)"/>
   <text class="pd-star" x="26" y="${CY + 5}">◀ 별</text>
   <g class="pd-rings">${ring(R + 26, 'pd-ring a')}${ring(R + 40, 'pd-ring b')}</g>
   <circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#pd-base)" class="pd-globe"/>
   <circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#pd-day)"/>
   <circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#pd-dots)" mask="url(#pd-mask)" class="pd-points"/>
   <ellipse class="pd-term" cx="${CX}" cy="${CY}" rx="16" ry="${R}"/>
   <text class="pd-zone day" x="${CX - R * .52}" y="${CY + 6}">낮</text>
   <text class="pd-zone dusk" x="${CX}" y="${CY - R - 12}">황혼</text>
   <text class="pd-zone night" x="${CX + R * .52}" y="${CY + 6}">밤</text>
   <text class="pd-cap" x="${CX}" y="${CY + R + 62}">늘 같은 면이 별을 향해요</text>
   ${callouts(facts).map(calloutSvg).join('')}`;
  const list = document.createElement('ul');
  list.className = 'sr-only';
  list.append(...facts.map(([label, value]) => Object.assign(document.createElement('li'), { textContent: `${label} ${value}. ${meaning[label] ?? ''}` })),
    Object.assign(document.createElement('li'), { textContent: '조석 고정: 늘 같은 면이 별을 향해 낮 쪽은 계속 낮, 밤 쪽은 계속 밤이고 그 사이가 황혼 지대예요.' }));
  wrap.append(svg, list);
  return wrap;
}
