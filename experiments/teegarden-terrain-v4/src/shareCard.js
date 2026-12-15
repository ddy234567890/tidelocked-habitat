// 결과 이미지 공유 카드 (2026-12-01 사용자: 행성 · 사람이 나오게, 예쁘게 → 글은 작게, 행성 구 · 잡다한 장식은 빼고 단순하게).
// 서버 없이 이 브라우저에서 1080×1350(인스타 4:5) 카드 한 장을 그린다.
//  - 위: 결말 마지막 장면(사람들 곁) 사진을 크게, 아래로 어둡게 녹아든다
//  - 아래: 결말 · 제목 · 한 줄 · 원인(또는 기댄 것) · 게이지 4개 · 연구원 이름(또는 게임 주소)
// 장면 사진은 3D 화면이 막 그려진 직후(requestAnimationFrame 안)에 복사해 둔다 (main.js 렌더러 설정은 그대로).
// 색은 CLAUDE.md 화면 토큰만 쓴다.

let shot = null;
/** 지금 3D 화면을 사진으로 남긴다 (결말 마지막 장면) */
export function snapshot() {
  return new Promise(resolve => requestAnimationFrame(() => {
    const gl = document.querySelector('#canvas-host canvas');
    if (!gl || !gl.width) return resolve(null);
    const c = document.createElement('canvas');
    c.width = gl.width; c.height = gl.height;
    try { c.getContext('2d').drawImage(gl, 0, 0); } catch { return resolve(null); }
    shot = c; resolve(c);
  }));
}

const C = { bg: '#02040C', cream: '#E8DFC8', text: '#DCE6FF', sub: '#6A8CC8', hi: '#8FC1FF', gold: '#F2B84B', orange: '#FF993D', line: '#1E4FB0' };

// 2026-12-13 사용자 요청: 결말 카드가 다 비슷해 보인다 → 결말마다 모습을 다르게.
//  zoom: 장면 사진을 얼마나 당기나 (1 = 그대로) · light: 밝기 · tint: 사진 위에 덮는 색 · dark: 가장자리를 얼마나 어둡게 · word: 사진 위 큰 한 단어
const LOOK = {
  1: { accent: C.orange, word: 'SIGNAL LOST',     zoom: 1.7,  light: 0.8,  tint: 'rgba(255,153,61,.10)',  dark: 0.95 },
  2: { accent: C.gold,   word: 'LANDING ON HOLD', zoom: 1.35, light: 1.05, tint: 'rgba(242,184,75,.05)',  dark: 0.6 },
  3: { accent: C.orange, word: 'EVACUATED',       zoom: 1.5,  light: 0.95, tint: 'rgba(255,153,61,.16)',  dark: 0.8 },
  4: { accent: C.gold,   word: 'HOLDING ON',      zoom: 1.2,  light: 1.15, tint: null,                    dark: 0.5 },
  5: { accent: C.cream,  word: 'SETTLED',         zoom: 1.0,  light: 1.35, tint: 'rgba(232,223,200,.07)', dark: 0.25 },
};

// 육각 토큰 그림(24×24 선 그림 SVG 조각)을 강조색 그림으로
function iconImage(svg, color) {
  if (!svg) return Promise.resolve(null);
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img); img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
  });
}

// 그림 넣기: 칸을 꽉 채우게 자른다 (zoom 만큼 가운데를 더 당긴다)
function cover(g, img, x, y, w, h, focusY = 0.5, zoom = 1) {
  const s = Math.max(w / img.width, h / img.height) * zoom, sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * focusY, sw, sh, x, y, w, h);
}

/**
 * 카드를 그려 Blob 으로 돌려준다.
 * r: { planetName, code: { n, name }, title, line, values, labels, keys, lowest, url, researcher?, focus?: { icon (SVG 조각), text }, photo? (canvas), empty? (바닥난 게이지 키, 결말 1 · 3), short? { key, value, need } (결말 2) }
 */
export async function drawCard(r) {
  const c = await renderCard(r);
  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}

export async function renderCard(r, width = 1080) {
  const W = 1080, H = 1350, M = 80, c = document.createElement('canvas');
  c.width = width; c.height = width * H / W;
  const g = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily;
  g.scale(width / W, width / W);
  const look = LOOK[r.code.n] ?? LOOK[4];
  try { await document.fonts.ready; } catch { /* 기본 글꼴 */ }
  const text = (str, x, y, size, color, align = 'left') => {
    g.font = `${size}px ${font}`; g.textAlign = align; g.fillStyle = color; g.fillText(str, x, y);
  };
  const wrap = (str, x, y, size, color, width, lh) => {
    g.font = `${size}px ${font}`; let line = '';
    for (const word of str.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width > width && line) { text(line, x, y, size, color); y += lh; line = word; } else line = next;
    }
    if (line) { text(line, x, y, size, color); y += lh; }
    return y;
  };

  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  // 위: 결말 장면 (결말마다 당기는 정도 · 밝기 · 덮는 색이 다르다)
  const HERO = 860;
  // r.photo: 원인이 된 건물을 가까이서 찍은 사진 (main.js terrainEnding.shotOf). 없으면 결말 마지막 장면을 결말마다 다르게 당겨 쓴다
  const photo = r.photo ?? shot;
  if (photo) {
    g.save(); g.filter = `brightness(${look.light})${r.code.n === 1 ? ' saturate(.55)' : ''}`;
    cover(g, photo, 0, 0, W, HERO, r.photo ? 0.5 : 0.55, r.photo ? 1 : look.zoom); g.restore();
  }
  if (look.tint) { g.fillStyle = look.tint; g.fillRect(0, 0, W, HERO); }
  // 바닥난 결말(1 · 3): 불이 꺼진 듯 사진을 한 번 더 어둡게 하고 가로 줄무늬(꺼진 화면)를 덮는다
  if (r.empty) {
    g.fillStyle = 'rgba(2,4,12,.38)'; g.fillRect(0, 0, W, HERO);
    g.fillStyle = 'rgba(2,4,12,.22)';
    for (let yy = 0; yy < HERO; yy += 6) g.fillRect(0, yy, W, 2);
  }
  const edge = g.createRadialGradient(W / 2, HERO * 0.5, HERO * 0.25, W / 2, HERO * 0.5, HERO * 0.85);
  edge.addColorStop(0, 'rgba(2,4,12,0)'); edge.addColorStop(1, `rgba(2,4,12,${look.dark})`);
  g.fillStyle = edge; g.fillRect(0, 0, W, HERO);
  const fade = g.createLinearGradient(0, HERO * 0.55, 0, HERO);
  fade.addColorStop(0, 'rgba(2,4,12,0)'); fade.addColorStop(1, 'rgba(2,4,12,1)');
  g.fillStyle = fade; g.fillRect(0, 0, W, HERO);
  const top = g.createLinearGradient(0, 0, 0, 160);
  top.addColorStop(0, 'rgba(2,4,12,.75)'); top.addColorStop(1, 'rgba(2,4,12,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 160);

  // 모서리 꺾쇠 (강조색): 관측 화면 느낌
  g.strokeStyle = look.accent; g.lineWidth = 3; g.globalAlpha = 0.85;
  for (const [x, y, dx, dy] of [[40, 40, 1, 1], [W - 40, 40, -1, 1], [40, H - 40, 1, -1], [W - 40, H - 40, -1, -1]]) {
    g.beginPath(); g.moveTo(x, y + dy * 46); g.lineTo(x, y); g.lineTo(x + dx * 46, y); g.stroke();
  }
  g.globalAlpha = 1;

  // 위 왼쪽 행성 이름 · 위 오른쪽 큰 결말 번호(테두리 글자) · 그 아래 한 단어
  text(r.planetName, M, 98, 22, C.hi);
  g.font = `200px ${font}`; g.textAlign = 'right'; g.lineWidth = 3; g.strokeStyle = look.accent;
  g.strokeText(String(r.code.n).padStart(2, '0'), W - M, 250);
  text(look.word, W - M, 300, 30, look.accent, 'right');

  // 표시 뒤 어두운 판: 복잡한 장면 위에서도 글자가 읽히게
  const plate = (x, y, w, h) => {
    const grad = g.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, 'rgba(2,4,12,.72)'); grad.addColorStop(0.8, 'rgba(2,4,12,.55)'); grad.addColorStop(1, 'rgba(2,4,12,0)');
    g.fillStyle = grad; g.fillRect(x, y, w, h);
  };
  // 바닥난 게이지 표시: 사진 왼쪽 아래에 '전력 0%' 와 빈 칸 10개 · 끊김 문구 (강조색)
  if (r.empty && r.labels?.[r.empty]) {
    const EMPTY_WORD = { power: 'POWER DEPLETED · 공급 끊김', water: 'WATER DEPLETED · 물 바닥남', food: 'FOOD DEPLETED · 식량 바닥남', air: 'OXYGEN DEPLETED · 산소 바닥남' };
    const bx = M, by = 650;
    plate(M - 30, 580, 560, 190);
    text(`${r.labels[r.empty]} 0%`, bx, by, 64, look.accent);
    g.strokeStyle = look.accent; g.lineWidth = 2;
    for (let i = 0; i < 10; i++) g.strokeRect(bx + i * 34, by + 22, 26, 34);
    g.fillStyle = look.accent; g.fillRect(bx, by + 22, 5, 34);   // 마지막 한 줄기만 남은 듯
    text(EMPTY_WORD[r.empty] ?? '', bx, by + 92, 20, look.accent);
  }

  // 모자란 게이지 표시 (결말 2): '물 32 / 40' 과 칸 막대(채운 만큼 · 필요한 자리에 금) · 착륙 보류 문구
  if (r.short && r.labels?.[r.short.key]) {
    plate(M - 30, 580, 560, 210);
    const bx = M, by = 650, cells = 10, cw = 34, filled = Math.round(r.short.value / 10), needAt = r.short.need / 10;
    text(`${r.labels[r.short.key]} ${r.short.value}`, bx, by, 64, look.accent);
    g.font = `64px ${font}`; const w = g.measureText(`${r.labels[r.short.key]} ${r.short.value}`).width;
    text(`/ ${r.short.need}`, bx + w + 18, by, 40, C.sub);
    g.lineWidth = 2;
    for (let i = 0; i < cells; i++) {
      g.strokeStyle = i < filled ? look.accent : 'rgba(106,140,200,.6)'; g.strokeRect(bx + i * cw, by + 22, 26, 34);
      if (i < filled) { g.fillStyle = look.accent; g.fillRect(bx + i * cw + 4, by + 26, 18, 26); }
    }
    const nx = bx + needAt * cw - 4;
    g.fillStyle = C.cream; g.fillRect(nx, by + 12, 3, 54);
    text('필요', nx - 2, by + 86, 16, C.cream, 'center');
    text('착륙 보류 · 이주민은 아직 궤도에서 기다린다', bx, by + 118, 20, look.accent);
  }

  // 아래: 결말 · 제목 · 한 줄
  let y = 900;
  text(`결말 ${r.code.n} · ${r.code.name}`, M, y, 22, look.accent);
  y += 66;
  text(r.title, M, y, 50, C.cream);
  y += 48;
  y = wrap(r.line, M, y, 21, C.text, W - M * 2, 34);

  // 원인(1~4) · 기댄 것(5): 육각 토큰 + 한 줄
  if (r.focus?.text && !r.focus.icon) { y += 22; text(r.focus.text, M, y + 12, 22, look.accent); y += 40; }
  else if (r.focus?.text) {
    y += 14;
    const HX = M + 30, HY = y + 22, R = 30;
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](HX + R * Math.cos(a), HY + R * Math.sin(a)); }
    g.closePath(); g.fillStyle = 'rgba(18,31,92,.85)'; g.fill(); g.lineWidth = 2; g.strokeStyle = look.accent; g.stroke();
    const icon = await iconImage(r.focus.icon, look.accent);
    if (icon) g.drawImage(icon, HX - 16, HY - 16, 32, 32);
    text(r.focus.text, HX + R + 22, HY + 8, 22, look.accent);
    y += 70;
  }

  // 게이지 4개: 한 줄에 이름 · 값 · 가는 막대 (가장 낮은 게이지는 강조색)
  y += 30;
  const col = (W - M * 2) / 4, warmColor = r.code.n === 5 ? C.hi : look.accent;
  r.keys.forEach((k, i) => {
    const x = M + i * col, v = Math.max(0, Math.min(100, r.values[k])), warm = k === r.lowest && r.code.n !== 5;
    text(r.labels[k], x, y, 18, warm ? warmColor : C.sub);
    text(String(r.values[k]), x + col - 28, y, 20, warm ? warmColor : C.text, 'right');
    g.fillStyle = 'rgba(30,79,176,.5)'; g.fillRect(x, y + 14, col - 28, 4);
    g.fillStyle = warm ? warmColor : C.hi; g.fillRect(x, y + 14, (col - 28) * v / 100, 4);
  });

  // 인스타 카드: 주소 대신 연구원 이름을 또렷하게 (2026-12-13)
  if (r.researcher) text(`${r.researcher} 연구원의 탐사기록`, M, H - 72, 26, C.hi);
  else text(r.url, M, H - 72, 16, C.sub);
  return c;
}

// 시트의 20,000자 제한 안에서 장면만 압축한다. 글자와 수치는 열 때 다시 그린다.
export function attachCard(record, r, icons) {
  const { title, line, values, lowest, empty, short, focus } = r;
  const icon = focus && Object.keys(icons).find(k => icons[k] === focus.icon);
  record.card = { title, line, values, lowest, empty, short, focus: focus && { text: focus.text, icon } };
  const budget = 19950 - JSON.stringify(record).length;
  if (budget < 0) { delete record.card; return; }
  const photo = r.photo ?? shot;
  if (!photo) return;
  const c = document.createElement('canvas');
  for (const width of [648, 432, 324, 270, 216, 162, 108]) {
    c.width = width; c.height = Math.round(width * 860 / 1080);
    cover(c.getContext('2d'), photo, 0, 0, width, c.height,
      r.photo ? 0.5 : 0.55, r.photo ? 1 : LOOK[r.code.n].zoom);
    let image = c.toDataURL('image/webp', 0.68);
    // WebP 인코더가 없는 브라우저에서는 PNG 대신 JPEG로 용량을 맞춘다.
    if (image.startsWith('data:image/png')) image = c.toDataURL('image/jpeg', 0.65);
    if (image.length < budget) { record.card.image = image; break; }
  }
}

export function archiveCardData(path, fallback, icons = {}) {
  const n = /^E[1-5]$/.test(path.code) ? Number(path.code[1]) : [0, 1, 3, 4, 5][path.end];
  const code = { n, name: ['', '생존 실패', '수용 준비 미달', '시한부 정착', '취약한 정착', '안정적 이주'][n] };
  const labels = { air: '공기', water: '물', food: '식량', power: '전력' };
  const card = path.card ?? {};
  const keys = Object.keys(labels);
  const complete = keys.every(k => Number.isFinite(card.values?.[k]));
  return {
    code, labels, keys: complete ? keys : [], values: card.values, lowest: card.lowest,
    title: typeof card.title === 'string' ? card.title : fallback.title,
    line: typeof card.line === 'string' ? card.line : fallback.line,
    empty: card.empty ?? ([1, 3].includes(n) ? path.key : null), short: card.short,
    focus: card.focus && { text: card.focus.text, icon: icons[card.focus.icon] },
  };
}
