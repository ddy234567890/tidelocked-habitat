/**
 * 기록 남기기 → 인스타그램 자동 업로드 서버 (구글 Apps Script, 2026-12-09)
 *
 * 게임(엔딩 화면)이 결과 카드 JPEG 를 보내면:
 *   1) 구글 드라이브 폴더에 저장하고 '링크가 있는 누구나 보기'로 연다 (인스타가 이미지를 가져갈 수 있게)
 *   2) 인스타 API 로 게시물 틀(컨테이너)을 만들고, 준비되면 게시한다
 *   3) (선택) 구글 시트에 한 줄 기록
 *
 * ⚙️ 프로젝트 설정 > 스크립트 속성 에 넣을 값 (코드에 직접 쓰지 않는다!)
 *   IG_TOKEN      인스타 접속 키 (Meta 개발자 앱에서 발급, 60일짜리 긴 토큰)
 *   IG_USER_ID    인스타 계정 번호 (숫자)
 *   FOLDER_ID     이미지를 모아 둘 드라이브 폴더 ID
 *   SHEET_ID      (선택) 기록을 남길 구글 시트 ID
 *   DAILY_CAP     (선택) 하루 최대 업로드 수, 기본 40
 */
const API = 'https://graph.instagram.com/v25.0';
const props = PropertiesService.getScriptProperties();

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return reply({ ok: false, error: '사람이 몰려서 잠시 후 다시 눌러 주세요' });
  try {
    const body = JSON.parse(e.postData.contents);
    // --- 기본 검사 ---
    if (!body.image || typeof body.image !== 'string') return reply({ ok: false, error: '이미지가 없어요' });
    if (body.image.length > 11000000) return reply({ ok: false, error: '이미지가 너무 커요 (8MB 이하)' });
    const bytes = Utilities.base64Decode(body.image);
    if (bytes[0] !== -1 || bytes[1] !== -40) return reply({ ok: false, error: 'JPEG 이미지만 받아요' }); // JPEG 시작 표시 FF D8
    const caption = String(body.caption || '').slice(0, 2000);

    // --- 너무 자주 올라가지 않게 (장난 연타 · 하루 한도 보호) ---
    const cache = CacheService.getScriptCache();
    if (cache.get('cooldown')) return reply({ ok: false, error: '방금 다른 기록이 올라갔어요. 20초 뒤에 다시 눌러 주세요' });
    const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
    const count = Number(props.getProperty('count_' + today) || 0);
    if (count >= Number(props.getProperty('DAILY_CAP') || 40)) return reply({ ok: false, error: '오늘 올릴 수 있는 수를 다 채웠어요' });

    // --- 1) 드라이브에 저장 + 공개 링크 ---
    const name = 'ending-' + today + '-' + Date.now() + '.jpg';
    const file = DriveApp.getFolderById(props.getProperty('FOLDER_ID'))
      .createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const imageUrl = 'https://lh3.googleusercontent.com/d/' + file.getId();   // 이미지 파일 자체를 바로 주는 주소

    // --- 2) 인스타 게시 ---
    const token = props.getProperty('IG_TOKEN'), igId = props.getProperty('IG_USER_ID');
    const made = api('post', '/' + igId + '/media', { image_url: imageUrl, caption: caption, access_token: token });
    for (let i = 0; i < 10; i++) {                                // 인스타가 이미지를 가져갈 때까지 기다린다 (최대 약 20초)
      const st = api('get', '/' + made.id + '?fields=status_code&access_token=' + token);
      if (st.status_code === 'FINISHED') break;
      if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error('인스타가 이미지를 가져오지 못했어요 (' + st.status_code + ')');
      Utilities.sleep(2000);
    }
    const posted = api('post', '/' + igId + '/media_publish', { creation_id: made.id, access_token: token });
    const info = api('get', '/' + posted.id + '?fields=permalink&access_token=' + token);

    props.setProperty('count_' + today, String(count + 1));
    cache.put('cooldown', '1', 20);

    // --- 3) (선택) 시트에 기록 ---
    const sheetId = props.getProperty('SHEET_ID');
    if (sheetId) {
      const end = body.ending || {};
      SpreadsheetApp.openById(sheetId).getSheets()[0].appendRow([
        new Date(), end.n || '', end.name || '', end.title || '', JSON.stringify(end.values || {}), info.permalink || '', file.getUrl(),
      ]);
    }
    return reply({ ok: true, permalink: info.permalink || '' });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: '업로드 중 문제가 생겼어요: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

// 인스타 API 부르기
function api(method, path, payload) {
  const opt = { method: method, muteHttpExceptions: true };
  if (payload) opt.payload = payload;
  const res = UrlFetchApp.fetch(API + path, opt);
  const json = JSON.parse(res.getContentText());
  if (json.error) throw new Error(json.error.message);
  return json;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 60일짜리 토큰을 새로 연장한다. '트리거'에서 이 함수를 '매주 1번' 돌게 걸어 두면 만료 걱정이 없다. */
function refreshToken() {
  const res = UrlFetchApp.fetch('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token='
    + props.getProperty('IG_TOKEN'), { muteHttpExceptions: true });
  const json = JSON.parse(res.getContentText());
  if (json.access_token) props.setProperty('IG_TOKEN', json.access_token);
  else console.error('토큰 연장 실패', json);
}

/** 처음 설정할 때 한 번 눌러 보는 테스트: 계정 이름이 나오면 토큰과 계정 번호가 맞는 것 */
function testConnection() {
  const t = props.getProperty('IG_TOKEN');
  console.log(api('get', '/me?fields=user_id,username&access_token=' + t));
}
