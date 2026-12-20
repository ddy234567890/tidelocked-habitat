// 게임 결과 → 인스타 공동 계정 자동 게시 서버 (Cloudflare Worker, 2026-12-12 사용자 요청)
// 게임(GitHub Pages)이 결과 카드 JPEG 를 보내면: 잠깐 보관(KV) → 그 이미지 주소로 인스타 게시물 만들기 → 게시.
// 인스타 열쇠(IG_TOKEN)는 여기에만 있다. 게임 코드에는 열쇠가 없다. 설치 방법은 README.md.
//
//   POST /post            본문: image/jpeg · 머리글 X-Card: {"n":1~5,"name":"결말 이름","title":"제목","planet":"행성","nick":"연구원 이름(없어도 됨)"} (encodeURIComponent)
//   GET  /img/<id>.jpg    인스타가 가져갈 카드 이미지 (이틀 뒤 저절로 지워진다)
//
// 장난 방지: 허용한 사이트(ALLOWED_ORIGINS)에서 온 요청만 받는다 · JPEG 3MB 이하만 · 하루 DAILY_CAP 개까지 ·
// 게시 글은 서버가 정해진 틀로 만든다 (보낸 글자에서 @ # 주소는 지운다)
import { nickError } from '../public/web/nick-filter.js'; // 접속 화면과 같은 금칙어 목록: 카드 이미지에도 이름이 있어 게시 자체를 막는다

const MAX_BYTES = 3_000_000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Card', 'Access-Control-Max-Age': '86400' } });
    }
    const img = url.pathname.match(/^\/img\/([a-f0-9]{32})\.jpg$/);
    if (req.method === 'GET' && img) {
      const data = await env.CARDS.get(img[1], 'arrayBuffer');
      if (!data) return new Response('not found', { status: 404 });
      return new Response(data, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
    }
    if (req.method === 'POST' && url.pathname === '/post') {
      if (!cors['Access-Control-Allow-Origin']) return json({ ok: false, error: 'origin' }, 403, cors);
      try { return json(await post(req, env, url), 200, cors); } catch (err) { return json({ ok: false, error: String(err?.message || err).slice(0, 120) }, 400, cors); }
    }
    return new Response('tidelocked insta server', { status: 200 });
  },
};

async function post(req, env, url) {
  if (!env.IG_TOKEN || !env.IG_USER_ID) throw new Error('server-not-ready');
  const card = readCard(req.headers.get('X-Card'));
  const body = await req.arrayBuffer();
  const bytes = new Uint8Array(body);
  if (body.byteLength < 1000 || body.byteLength > MAX_BYTES) throw new Error('size');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Error('not-jpeg');

  // 하루 개수 제한 (인스타는 계정당 하루 게시 수가 정해져 있다)
  const day = new Date().toISOString().slice(0, 10), countKey = 'count:' + day;
  const count = Number(await env.CARDS.get(countKey)) || 0;
  if (count >= (Number(env.DAILY_CAP) || 40)) throw new Error('daily-limit');
  await env.CARDS.put(countKey, String(count + 1), { expirationTtl: 3 * 86400 });

  const id = crypto.randomUUID().replace(/-/g, '');
  await env.CARDS.put(id, body, { expirationTtl: 2 * 86400 });
  const imageUrl = `${url.origin}/img/${id}.jpg`;

  const api = env.GRAPH_API || 'https://graph.facebook.com/v23.0';
  const token = env.IG_TOKEN;
  const made = await graph(`${api}/${env.IG_USER_ID}/media`, { image_url: imageUrl, caption: caption(card, env), access_token: token });
  // 인스타가 이미지를 다 가져갈 때까지 기다린다
  for (let i = 0; i < 12; i++) {
    const s = await (await fetch(`${api}/${made.id}?fields=status_code&access_token=${encodeURIComponent(token)}`)).json();
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('instagram-media-' + s.status_code);
    await new Promise(r => setTimeout(r, 1500));
  }
  const done = await graph(`${api}/${env.IG_USER_ID}/media_publish`, { creation_id: made.id, access_token: token });
  let permalink = '';
  try { permalink = (await (await fetch(`${api}/${done.id}?fields=permalink&access_token=${encodeURIComponent(token)}`)).json()).permalink || ''; } catch { /* 주소 없이 */ }
  return { ok: true, permalink };
}

async function graph(endpoint, params) {
  const res = await fetch(endpoint, { method: 'POST', body: new URLSearchParams(params) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) throw new Error('instagram: ' + (data.error?.message || res.status));
  return data;
}

function clean(value, max) {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/https?:\/\/\S+/gi, '').replace(/[@#]/g, '').trim().slice(0, max);
}

function readCard(header) {
  let raw = {};
  try { raw = JSON.parse(decodeURIComponent(header || '')); } catch { throw new Error('card'); }
  const n = Number(raw.n);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error('card');
  if (raw.nick && nickError(raw.nick)) throw new Error('nick');
  return { n, name: clean(raw.name, 20), title: clean(raw.title, 60), planet: clean(raw.planet, 30), nick: clean(raw.nick, 10) };
}

function caption(card, env) {
  return [
    `결말 ${card.n} · ${card.name}`,
    card.title ? `「${card.title}」` : '',
    card.nick ? `${card.nick} 연구원의 탐사기록` : '',
    '',
    `${card.planet || 'Teegarden'} 이주 기록`,
    env.CAPTION_TAIL || '게임은 프로필 링크에서 해 볼 수 있어요.',
    env.CREDIT || '',
    '',
    hashtags(card, env),
  ].filter((line, i, all) => line || i === 3 || (i === all.length - 2 && all[i + 1])).join('\n');
}

// 모든 게시 글 끝에 붙는 해시태그 (2026-12-20 사용자 요청: 유입이 있게). 고치려면 wrangler.toml 의 HASHTAGS
function hashtags(card, env) {
  const base = String(env.HASHTAGS || '').split(/[\s,]+/).map(t => t.replace(/^#+/, '')).filter(Boolean);
  const planet = String(card.planet || '').replace(/[^0-9A-Za-z가-힣_]/g, '');
  const tags = [...new Set([...base, planet].filter(Boolean))].slice(0, 30); // 인스타는 30개까지
  return tags.map(t => '#' + t).join(' ');
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}
