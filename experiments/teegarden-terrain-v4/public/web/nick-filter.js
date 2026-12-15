// 연구원 이름 금칙어 검사 (2026-12-13 사용자 요청: 이상한 단어가 들어간 이름은 접속 화면에서 안 넘어가게)
// 접속 화면(prologue-access.html)과 인스타 서버(insta-server/worker.js)가 같은 목록을 쓴다.
// 이름은 이미 한글 완성자 · 영문 · 숫자만 받으므로(ㅅㅂ 같은 자음은 못 씀), 여기서는 단어가 들어 있는지만 본다.
// 숫자를 끼워 넣거나(씨1발) 숫자로 글자를 바꾼(fuck → fu0k 아님, sh1t → shit) 경우도 잡는다.
// 목록에 단어를 더하려면 아래 배열에 넣기만 하면 된다 (한글은 KO, 영어는 EN · 소문자).

const KO = [
  '시발', '씨발', '씨바', '씨빨', '시빨', '씹', '쓰발', '쌍년', '썅', '개새', '개색', '개세', '개쌔', '새끼', '쌔끼', '색끼', '섀끼',
  '병신', '븅신', '빙신', '좆', '존나', '졸라', '지랄', '염병', '엠창', '니미', '느금', '니애미', '애미', '애비', '미친놈', '미친년',
  '닥쳐', '꺼져', '죽어', '자살', '섹스', '야동', '보지', '자지', '꼬추', '창녀', '창놈', '걸레', '강간', '성폭', '변태',
  '한남', '김치녀', '된장녀', '틀딱', '급식충', '맘충', '한남충', '일베', '메갈', '쪽바리', '짱깨', '흑형', '장애새',
];
const EN = [
  'fuck', 'fuk', 'fck', 'shit', 'bitch', 'btch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt', 'slut', 'whore',
  'nigger', 'nigga', 'faggot', 'retard', 'porn', 'sex', 'rape', 'nazi', 'hitler', 'suicide',
  'sibal', 'ssibal', 'shibal', 'byungsin', 'jot', 'jonna', 'jiral', 'gaesaeki', 'saekki', 'tlqkf', 'qudtls',
];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };

/** 금칙어가 들어 있으면 true */
export function isBadNick(name) {
  const raw = String(name ?? '').toLowerCase().replace(/\s+/g, '');
  const ko = raw.replace(/[^가-힣]/g, '');                         // 숫자 · 영문을 빼고 한글만 이어 붙여 본다
  const en = raw.replace(/[0-9]/g, d => LEET[d] ?? '').replace(/[^a-z]/g, '');
  const letters = raw.replace(/[^a-z]/g, '');
  return KO.some(w => ko.includes(w)) || EN.some(w => en.includes(w) || letters.includes(w));
}

// 실명과 짧은 호출 번호는 허용한다. 연락처·생년월일·학번 형태의 긴 숫자는 분리 입력도 차단한다.
export function nickError(name) {
  const value = String(name ?? '').trim();
  if (value.replace(/\D/g, '').length >= 6 || /[@+]|https?:|www\./i.test(value)) return '연락처·생년월일 입력은 자제해 주세요. 숫자는 5개까지 가능해요.';
  if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(value)) return '한글·영문·숫자 2~10자로 입력하세요.';
  if (isBadNick(value)) return '욕설이나 비하 표현은 사용할 수 없습니다.';
  return '';
}
