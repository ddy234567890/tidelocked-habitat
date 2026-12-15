/**
 * 엔딩 아카이브 기록 저장소 (구글 시트 + Apps Script, 2026-12-06)
 * 게임 엔딩의 '아카이브에 기록 남기기' 단추 → doPost 로 한 줄 저장
 * 아카이브 페이지(public/archive) → doGet 으로 최근 기록 목록을 받아 은하에 띄운다
 *
 * 설치: 시트 만들기 → 확장 프로그램 > Apps Script → 이 파일 내용 붙여넣기 → 저장
 *       → 배포 > 새 배포 > 유형 '웹 앱' · 실행: 나 · 액세스 권한: 모든 사용자 → 나온 주소(/exec)를
 *       public/archive/config.json 의 endpoint 에 넣는다. 자세한 순서는 README.md
 * 개인정보는 받지 않는다: 닉네임(10자) · 행성 · 고른 선지 · 결말 판정 · 관계 요약만.
 */
const SHEET = 'records';
const MAX_ROWS_RETURNED = 1500;     // 아카이브가 한 번에 받는 최근 기록 수
const MAX_PER_MINUTE = 40;          // 1분에 받는 기록 수 상한 (장난 방지)
const MAX_PAYLOAD = 20000;          // 한 기록 크기 상한 (글자 수)
const BANNED = ['시발', '씨발', 'ㅅㅂ', '병신', 'ㅂㅅ', '좆', '개새', 'fuck', 'shit'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(['받은 시각', 'id', '닉네임', '행성', '결말', '부족했던 것', '판정 주차', 'payload(JSON)']);
    sh.setFrozenRows(1);
  }
  return sh;
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function cleanNick_(s) {
  s = String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10);
  if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(s) || s.replace(/\D/g, '').length >= 6) return '익명';
  const low = s.toLowerCase();
  return BANNED.some(w => low.includes(w) || low.replace(/[0-9]/g, '').includes(w)) ? '익명' : s;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false, error: 'busy' });
  try {
    const raw = e && e.postData ? e.postData.contents : '';
    if (!raw || raw.length > MAX_PAYLOAD) return json_({ ok: false, error: 'size' });
    const r = JSON.parse(raw);
    if (!/^r[0-9a-f]{8}$/.test(r.id || '')) return json_({ ok: false, error: 'id' });
    if (['b', 'c'].indexOf(r.planet) < 0) return json_({ ok: false, error: 'planet' });
    if (!/^E[1-5]$/.test(r.code || '')) return json_({ ok: false, error: 'code' });
    if (!r.sel || typeof r.sel !== 'object' || Object.keys(r.sel).length > 30) return json_({ ok: false, error: 'sel' });
    const sh = sheet_();
    // 1분 안에 들어온 기록이 너무 많으면 잠시 받지 않는다
    const last = sh.getLastRow();
    if (last > 1) {
      const n = Math.min(MAX_PER_MINUTE, last - 1);
      const times = sh.getRange(last - n + 1, 1, n, 1).getValues();
      const recent = times.filter(t => Date.now() - new Date(t[0]).getTime() < 60000).length;
      if (recent >= MAX_PER_MINUTE) return json_({ ok: false, error: 'rate' });
      // 같은 id 는 한 번만
      const ids = sh.getRange(Math.max(2, last - 200), 2, Math.min(200, last - 1) + 1, 1).getValues().map(v => v[0]);
      if (ids.indexOf(r.id) >= 0) return json_({ ok: true, id: r.id, dup: true });
    }
    r.nick = cleanNick_(r.nick);
    sh.appendRow([new Date(), r.id, r.nick, r.planet, r.code, r.key || '', r.week || '', JSON.stringify(r)]);
    return json_({ ok: true, id: r.id });
  } catch (err) {
    return json_({ ok: false, error: 'bad' });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return json_({ records: [] });
  const n = Math.min(MAX_ROWS_RETURNED, last - 1);
  const rows = sh.getRange(last - n + 1, 1, n, 8).getValues();
  const records = [];
  rows.forEach(row => {
    try { const r = JSON.parse(row[7]); r.t = new Date(row[0]).getTime(); r.nick = row[2]; records.push(r); } catch (err) { /* 고장 난 줄은 건너뛴다 */ }
  });
  return json_({ records: records });
}
