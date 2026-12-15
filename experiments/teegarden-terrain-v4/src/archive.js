// 엔딩 → 엔딩 아카이브로 이번 판 기록 보내기 (2026-12-06 사용자 요청)
// 보낼 곳은 public/archive/config.json 의 endpoint (구글 시트 Apps Script 웹 앱, archive-server/README.md).
// 비어 있으면 단추를 숨긴다. 개인정보는 보내지 않는다: 접속 화면의 닉네임 · 행성 · 고른 선지 · 결말 판정만.
import { archiveRecord } from './archiveRecord.js';

const CONFIG_URL = './archive/config.json';
let config;

/** { endpoint, showSamples } · 못 읽으면 null */
export async function archiveConfig() {
  if (config !== undefined) return config;
  try { config = await (await fetch(CONFIG_URL, { cache: 'no-store' })).json(); } catch { config = null; }
  return config;
}

export function nickname() {
  if (window.prologue?.name) return window.prologue.name;
  try { return JSON.parse(sessionStorage.getItem('tidelocked.prologue') ?? 'null')?.name ?? ''; } catch { return ''; }
}

/** 기록을 보내고 아카이브에서 그 카드를 여는 id 를 돌려준다. 실패하면 오류를 던진다 */
export async function sendToArchive({ selection, j, decorate }) {
  const c = await archiveConfig();
  if (!c?.endpoint) throw new Error('no-endpoint');
  const rec = archiveRecord({ selection, j, nick: '익명' });
  // 장면 캡처가 불가능해도 선택 기록은 보낸다.
  try { decorate?.(rec); } catch { /* 기본 기록 사용 */ }
  const body = JSON.stringify(rec);
  const res = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, keepalive:true });
  if (!res.ok) throw Error('archive-http');
  const data = await res.json();
  if (!data.ok || data.id !== rec.id) throw Error('archive-unconfirmed');
  return rec.id;
}
