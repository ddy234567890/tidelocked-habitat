// 미리보기에서 게시를 확인하면 이름이 들어간 카드와 게시물 정보를 전송한다.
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
