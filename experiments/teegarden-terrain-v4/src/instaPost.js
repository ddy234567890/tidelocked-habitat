// 기록 남기기 → 팀 인스타그램 자동 업로드 (2026-12-09 사용자 요청: 엔딩 결과 이미지를 '기록 남기기'로 인스타에 바로 올리기)
// 흐름: 결과 카드(shareCard.js, 1080×1350) → JPEG 로 바꿈(인스타 API 는 JPEG 만 받음) → 구글 Apps Script 로 보냄
//       → Apps Script 가 드라이브에 이미지를 올리고 인스타 API 로 게시 (토큰은 Apps Script 안에만 있다. 이 파일에는 비밀값 없음)
// 주소는 .env 의 VITE_INSTA_ENDPOINT 에 넣는다. 비어 있으면 '기록 남기기' 단추가 아예 안 보인다.
export const INSTA_ENDPOINT = import.meta.env?.VITE_INSTA_ENDPOINT ?? '';

// PNG Blob → JPEG base64 (앞의 'data:image/jpeg;base64,' 는 뗀다)
export async function toJpegBase64(pngBlob, quality = 0.9) {
  const bitmap = await createImageBitmap(pngBlob);
  const c = document.createElement('canvas');
  c.width = bitmap.width; c.height = bitmap.height;
  const g = c.getContext('2d');
  g.fillStyle = '#02040c'; g.fillRect(0, 0, c.width, c.height);   // JPEG 은 투명이 없어서 배경을 먼저 칠한다
  g.drawImage(bitmap, 0, 0);
  const jpeg = await new Promise(resolve => c.toBlob(resolve, 'image/jpeg', quality));
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(jpeg);
  });
  return String(dataUrl).split(',')[1];
}

// 인스타 글 (캡션)
export function makeCaption({ endingNo, endingName, title, line, url }) {
  return [
    `🪐 결말 ${endingNo} · ${endingName}`,
    title,
    line,
    '',
    `▶ 플레이하기: ${url}`,
    '',
    '#이제는더이상물러날곳이없다 #행성이주시뮬레이터 #Teegarden',
  ].join('\n');
}

// Apps Script 로 보낸다. Content-Type 을 text/plain 으로 두어야 브라우저가 사전 확인(CORS preflight)을 안 해서 막히지 않는다.
export async function postToInstagram({ imageBase64, caption, ending }) {
  if (!INSTA_ENDPOINT) throw new Error('업로드 주소(VITE_INSTA_ENDPOINT)가 비어 있어요');
  const res = await fetch(INSTA_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ image: imageBase64, caption, ending }),
  });
  const data = await res.json().catch(() => ({ ok: false, error: '응답을 읽지 못했어요' }));
  if (!data.ok) throw new Error(data.error || '업로드 실패');
  return data;   // { ok: true, permalink }
}
