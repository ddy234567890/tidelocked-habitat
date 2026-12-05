// 대원 얼굴 모델 (2026-12-05 시험: 대원마다 다른 무료 얼굴 에셋).
// 대원 01 = 원래 얼굴(2on "Face", CC BY 4.0, 블렌드셰이프 없는 스캔이라 scanRig 가 표정을 합성) — 2026-12-05 사용자: 이전 대머리 친구는 빼지 말고 넣어 줘.
// 나머지 10개는 Microsoft Rocketbox 아바타(MIT)에서 머리·목만 잘라 낸 것이다. ARKit 표정 52개가 들어 있어 표정 이름을 그대로 쓴다.
// 만드는 법·출처는 scripts/faces/README.md, ASSETS.md. 라이선스 전문은 src/assets/face/crew/LICENSE-Microsoft-Rocketbox.md.
// 순서 = 대원 번호 (대원 01 = 0번). 대원이 11명보다 많으면 처음부터 다시 돈다.
import origUrl from './assets/face/face.glb';
import origLandmarks from './assets/face/face.landmarks.json' with { type: 'json' };
import origCredit from './assets/face/face.credit.json' with { type: 'json' };
const glbs = import.meta.glob('./assets/face/crew/*.glb', { eager: true, import: 'default' });
const lms = import.meta.glob('./assets/face/crew/*.landmarks.json', { eager: true, import: 'default' });
const credits = import.meta.glob('./assets/face/crew/*.credit.json', { eager: true, import: 'default' });

// 대원 01~10 이 남녀 5명씩이 되도록 원래 얼굴(남) 뒤에 여·남을 번갈아 둔다. 11번째 사람부터 Male_Adult_07, 그다음 다시 원래 얼굴
const ORDER = ['Female_Adult_11', 'Male_Adult_14', 'Female_Adult_13', 'Male_Adult_10', 'Female_Adult_03',
  'Male_Adult_12', 'Female_Adult_09', 'Male_Adult_05', 'Female_Adult_05', 'Male_Adult_07'];

// Rocketbox 표정 과장 배율 (2026-12-05 사용자: 다른 에셋들도 표정을 좀 더 과장되게). 원래 얼굴은 scanRig 가 이미 2배로 합성해서 그대로 둔다.
// 표정 변형량(morph)을 키우는 배율이다 (facePanel gainMorphs). 눈 감기는 1 이면 딱 감기므로 키우지 않고, 시선(눈알 돌리기)도 그대로 둔다.
// 모델마다 바꿀 때는 EXPR_GAIN_BY 에 { 기준 이름: 배율 } 을 더한다.
// 2026-12-06 사용자: 쓰러짐 때 아래턱이 벌어지는 게 어색하다 → 턱·입 옆으로 당김·아랫입술 내림·입꼬리 처짐은 덜 키운다.
// (쓰러짐 표정에서 이 넷이 겹쳐 1.7배가 되면 아랫니가 드러난 네모난 입이 됐다). 같은 날 윗입술·입꼬리도 어색해서 윗입술 올림·코 찡그림까지 낮췄다
const EXPR_GAIN = { '*': 1.7, eyeBlinkLeft: 1, eyeBlinkRight: 1,
  jawOpen: 1.25, mouthStretchLeft: 0.3, mouthStretchRight: 0.3, mouthLowerDownLeft: 0.5, mouthLowerDownRight: 0.5, mouthFrownLeft: 0.5, mouthFrownRight: 0.5, mouthUpperUpLeft: 0.6, mouthUpperUpRight: 0.6, noseSneerLeft: 0.8, noseSneerRight: 0.8,
  eyeLookUpLeft: 1, eyeLookUpRight: 1, eyeLookDownLeft: 1, eyeLookDownRight: 1, eyeLookInLeft: 1, eyeLookInRight: 1, eyeLookOutLeft: 1, eyeLookOutRight: 1 };
const EXPR_GAIN_BY = {};

const face = (id, url, landmarks, credit, exprGain) => ({ id, url, landmarks, credit, exprGain, options: { landmarks, credit, exprGain } });
export const CREW_FACES = [
  face('face', origUrl, origLandmarks, origCredit, null),
  ...ORDER.map(id => {
    const at = `./assets/face/crew/${id}`;
    return face(id, glbs[`${at}.glb`], lms[`${at}.landmarks.json`], credits[`${at}.credit.json`], { ...EXPR_GAIN, ...EXPR_GAIN_BY[id] });
  }),
];

/** 사람(people.js 의 대원) → 얼굴. 대원이 없으면(행성 화면의 가상의 대원) 첫 얼굴 */
export function faceFor(person) {
  const i = person?.crewIndex ?? 0;
  return CREW_FACES[((i % CREW_FACES.length) + CREW_FACES.length) % CREW_FACES.length];
}

/** 얼굴 창 아래 출처 표기 한 줄 */
export function creditLine(credit) {
  if (!credit) return '';
  const lic = credit.licenseName ?? (/CC-?BY-?4/i.test(credit.license ?? '') ? 'CC BY 4.0' : credit.license);
  return `얼굴 모델 "${credit.title}" · ${String(credit.author).replace(/ \(.*\)$/, '')} · ${lic}`;
}
