// 엔딩 → 인스타 공동 계정에 결과 카드 올리기 (2026-12-12 사용자 요청: 매번 바로 · 체크박스로 동의 · 임시 카드)
// 보낼 곳은 public/insta/config.json 의 endpoint (Cloudflare Worker, insta-server/README.md). 비어 있으면 상자를 숨긴다.
// 인스타 열쇠는 서버에만 있다. 여기서는 카드 이미지(JPEG)와 결말 번호 · 이름 · 제목 · 행성만 보낸다 (닉네임 같은 개인정보는 보내지 않는다).

const CONFIG_URL = './insta/config.json';
let config;

/** { endpoint, account } · 못 읽으면 null */
export async function instaConfig() {
  if (config !== undefined) return config;
  try { config = await (await fetch(CONFIG_URL, { cache: 'no-store' })).json(); } catch { config = null; }
  return config;
}

// 인스타는 JPEG 만 받는다: PNG 카드를 JPEG 로 바꾼다
async function toJpeg(blob) {
  const bitmap = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bitmap.width; c.height = bitmap.height;
  const g = c.getContext('2d');
  g.fillStyle = '#02040C'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bitmap, 0, 0);
  return new Promise(resolve => c.toBlob(resolve, 'image/jpeg', 0.9));
}

/** 카드(PNG Blob)를 올리고 { permalink } 를 돌려준다. 실패하면 오류를 던진다 (message: daily-limit 등) */
export async function postToInsta(pngBlob, card) {
  const c = await instaConfig();
  if (!c?.endpoint) throw new Error('no-endpoint');
  const jpeg = await toJpeg(pngBlob);
  const res = await fetch(c.endpoint.replace(/\/$/, '') + '/post', {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg', 'X-Card': encodeURIComponent(JSON.stringify(card)) },
    body: jpeg,
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(data.error || 'failed');
  return { permalink: data.permalink || '' };
}
