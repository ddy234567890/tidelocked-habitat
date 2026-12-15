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
  const rec = archiveRecord({ selection, j, nick: nickname() });
  // 장면 캡처가 불가능해도 선택 기록은 보낸다.
  try { decorate?.(rec); } catch { /* 기본 기록 사용 */ }
  const body = JSON.stringify(rec);
  // text/plain 으로 보내면 브라우저가 사전 확인 요청 없이 바로 보낸다 (Apps Script 웹 앱이 받을 수 있는 방식)
  try {
    const res = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
    const data = await res.json().catch(() => ({ ok: true }));
    if (data.ok === false) throw new Error(data.error || 'refused');
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
    // 응답을 읽지 못하는 경우(네트워크 · 교차 출처)에는 답을 안 보는 방식으로 한 번 더 보낸다. 같은 id 는 시트가 한 번만 저장한다
    await fetch(c.endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
  }
  return rec.id;
}
