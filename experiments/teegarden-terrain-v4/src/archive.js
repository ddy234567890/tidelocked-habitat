import { archiveRecord } from './archiveRecord.js';

// 공개 버튼을 누르면 이름, 선택, 판정, 자원과 게임 장면을 전송한다.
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
  const rec = archiveRecord({ selection, j, nick: nickname() || '익명' });
  // 장면 캡처가 불가능해도 선택 기록은 보낸다.
  try { decorate?.(rec); } catch { /* 기본 기록 사용 */ }
  const body = JSON.stringify(rec);
  const res = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, keepalive:true });
  if (!res.ok) throw Error('archive-http');
  const data = await res.json();
  if (!data.ok || data.id !== rec.id) throw Error('archive-unconfirmed');
  return rec.id;
}
