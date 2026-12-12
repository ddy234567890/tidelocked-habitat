// 결과 이미지 공유 카드 (2026-12-01 사용자: 행성 · 사람이 나오게, 예쁘게 → 글은 작게, 행성 구 · 잡다한 장식은 빼고 단순하게).
// 서버 없이 이 브라우저에서 1080×1350(인스타 4:5) 카드 한 장을 그린다.
//  - 위: 결말 마지막 장면(사람들 곁) 사진을 크게, 아래로 어둡게 녹아든다
//  - 아래: 결말 · 제목 · 한 줄 · 게이지 4개 · 게임 주소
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

const C = { bg: '#02040C', cream: '#E8DFC8', text: '#DCE6FF', sub: '#6A8CC8', hi: '#8FC1FF', gold: '#F2B84B' };

// 그림 넣기: 칸을 꽉 채우게 자른다
function cover(g, img, x, y, w, h, focusY = 0.5) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) * focusY, sw, sh, x, y, w, h);
}

/**
 * 카드를 그려 Blob 으로 돌려준다.
 * r: { planetName, code: { n, name }, title, line, values, labels, keys, lowest, url, researcher? }
 */
export async function drawCard(r) {
  const W = 1080, H = 1350, M = 80, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily;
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
  // 위: 결말 장면
  const HERO = 900;
  if (shot) { g.save(); g.filter = 'brightness(1.2)'; cover(g, shot, 0, 0, W, HERO, 0.55); g.restore(); }
  const fade = g.createLinearGradient(0, HERO * 0.5, 0, HERO);
  fade.addColorStop(0, 'rgba(2,4,12,0)'); fade.addColorStop(1, 'rgba(2,4,12,1)');
  g.fillStyle = fade; g.fillRect(0, 0, W, HERO);
  const top = g.createLinearGradient(0, 0, 0, 140);
  top.addColorStop(0, 'rgba(2,4,12,.7)'); top.addColorStop(1, 'rgba(2,4,12,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 140);
  text(r.planetName, M, 92, 22, C.hi);

  // 아래: 결말 · 제목 · 한 줄
  let y = 930;
  text(`결말 ${r.code.n} · ${r.code.name}`, M, y, 22, C.gold);
  y += 66;
  text(r.title, M, y, 50, C.cream);
  y += 50;
  y = wrap(r.line, M, y, 21, C.text, W - M * 2, 34);

  // 게이지 4개: 한 줄에 이름 · 값 · 가는 막대
  y += 30;
  const col = (W - M * 2) / 4;
  r.keys.forEach((k, i) => {
    const x = M + i * col, v = Math.max(0, Math.min(100, r.values[k])), warm = k === r.lowest;
    text(r.labels[k], x, y, 18, warm ? C.gold : C.sub);
    text(String(r.values[k]), x + col - 28, y, 20, warm ? C.gold : C.text, 'right');
    g.fillStyle = 'rgba(30,79,176,.5)'; g.fillRect(x, y + 14, col - 28, 4);
    g.fillStyle = warm ? C.gold : C.hi; g.fillRect(x, y + 14, (col - 28) * v / 100, 4);
  });

  // 인스타 카드: 주소 대신 연구원 이름을 또렷하게 (2026-12-13)
  if (r.researcher) text(`${r.researcher} 연구원의 탐사기록`, M, H - 64, 26, C.hi);
  else text(r.url, M, H - 64, 16, C.sub);
  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}
