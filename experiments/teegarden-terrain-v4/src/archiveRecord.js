// 엔딩 아카이브(public/archive)에 남기는 한 판의 기록 (2026-12-06 사용자 요청: 사람들이 받은 결과 카드를 우주에 모아 보기)
// 게임 엔딩(src/archive.js)과 예시 카드 만들기(scripts/build-archive-data.mjs)가 같이 쓴다. 화면(DOM)은 쓰지 않는다.
// 아카이브는 게임 코드를 불러오지 않으므로, 되돌아보기 지도에 필요한 득실 · 무게 · 조건 · 연결을 여기서 미리 계산해 담는다.
import { ALL_STEPS } from './choices.js';
import { relationsFor, weightsFor, balanceFor, conditionsFor } from './relations.js';
import { PLANET } from './planets/index.js';

/** 지도 토큰 아래 짧은 단계 이름 (src/hexBoard.js 의 SHORT 와 같다) */
export const SHORT = { location: '위치', module: '짓는 방식', oxygen: '산소', power: '발전', storage: '전기 저장', heat: '열 빼기', source: '물 구하기', reuse: '물 재사용', share: '물 나누기', farm: '농장', balance: '비축·확장', crop: '작물', fix: '보강', pool: '사고 대비', arrive: '입주' };
/** 게임 결말 5개 → 아카이브 은하 4개 (1·2 궤도 위의 편지 · 3 돌아가는 사람들 · 4 반만 켜진 마을 · 5 이름을 얻은 마을) */
export const ARCHIVE_END = { E1: 1, E2: 1, E3: 2, E4: 3, E5: 4 };

const hex8 = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('');

/** 한 판의 기록. j 는 endingJudge.judge 의 결과 */
export function archiveRecord({ selection, j, nick }) {
  const sel = {};
  for (const st of ALL_STEPS) if (selection[st.id]) sel[st.id] = selection[st.id];
  const bal = balanceFor(sel), w = weightsFor(sel), cond = conditionsFor(sel);
  return {
    v: 1, id: 'r' + hex8(), nick: String(nick ?? '').trim().slice(0, 10), planet: PLANET.id,
    sel, end: ARCHIVE_END[j.code] ?? 3, code: j.code, key: j.key ?? null, week: j.week ?? null,
    bal: Object.fromEntries(Object.entries(bal).map(([k, v]) => [k, [v.gain, v.loss]])),
    w: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +v.weight.toFixed(2)])),
    cond: Object.fromEntries(Object.entries(cond).map(([k, v]) => [k, v.slice(0, 2).map(x => x.text)])),
    rel: relationsFor(sel).slice(0, 8).map(r => ({ f: r.from.step, t: r.to.step, s: r.score, why: r.reasons.map(x => x.text) })),
  };
}
