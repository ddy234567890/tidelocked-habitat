import { PLANET } from './planets/index.js';
import { GAUGE_LABELS } from './gauges.js';

import { ALL_STEPS } from './choices.js';

// 수업용 해금은 두 행성이 공유한다. 이전 결말 수집 내역은 옮겨 오지 않는다.
const completedKey = 'tidelocked.hidden.completed.v1';
export function hasCompletedRun(storage) {
  try { return (storage ?? window.localStorage).getItem(completedKey) === '1'; }
  catch { return false; }
}
export function markCompletedRun(storage) {
  try { (storage ?? window.localStorage).setItem(completedKey, '1'); }
  catch { /* 저장 차단 시에도 결말 화면은 정상 진행한다. */ }
}

const key = PLANET.storage.endings + '.lesson.v1';
const advice = {
  power: ['발전량과 비상 전력을 비교해 보세요.', ['power','storage','heat']],
  food: ['수확량과 입주 인원을 함께 살펴보세요.', ['farm','crop','growTemp','balance','arrive']],
  water: ['물 공급량과 입주 후 소비량을 비교해 보세요.', ['source','reuse','melt','keep','share','arrive']],
  air: ['공기 공급과 입주 인원을 함께 살펴보세요.', ['oxygen','priority','arrive']],
};
const when = { E1:'준비 중 고갈', E2:'입주 심사', E3:'입주 후 고갈', low:'입주 첫날', end:'28일 뒤', test:'고장 시험' };

// 이전 판의 판정 근거만 남긴다. 고장 시험과 입주 첫날은 종료 화면의 수치와 다를 수 있다.
export function saveLesson(story, storage) {
  if (story.preview) return;
  try {
    storage ??= window.localStorage;
    const {code, key:resource, j} = story;
    const reason = code === 'E4' ? j.weakBy : code;
    if (!Object.hasOwn(when,reason)) { storage.removeItem(key); return; }
    const value = reason === 'test' ? Math.max(0,j.B.B) : reason === 'low' ? j.M : story.report.values[resource];
    const picks = {};
    for (const step of ALL_STEPS) {
      const id = story.selection?.[step.id];
      if (step.choices.some(c => c.id === id)) picks[step.id] = id;
    }
    storage.setItem(key, JSON.stringify({resource,reason,value,picks}));
  } catch { /* 저장이 차단돼도 결말은 재생한다. */ }
}

export function loadLesson(storage) {
  try {
    const {resource,reason,value,picks} = JSON.parse((storage ?? window.localStorage).getItem(key));
    if (!Object.hasOwn(advice,resource) || !Object.hasOwn(when,reason) || !Number.isFinite(value)) return null;
    const [tip,steps] = advice[resource];
    const summary = '지난 판 · ' + when[reason] + ' · ' + GAUGE_LABELS[resource] + ' ' + value;
    const previous = {};
    for (const step of ALL_STEPS) {
      const choice = step.choices.find(c => c.id === picks?.[step.id]);
      if (choice) previous[step.id] = choice.label;
    }
    return {summary, tip, previous, steps: reason === 'test' ? [...steps,'fix'] : steps};
  } catch { return null; }
}

// 각 장면은 입주 14일, 21일, 28일 순서. 실제 잔량과 판정 사유는 결말 카드에서 따로 보여 준다.
const scenes = {
  power: { title:'반만 켜진 마을', cost:'다음 달에도 난방과 조명을 번갈아 켜야 한다.', cuts:[
    ['전력 배분','대원들이 축전 장치 앞에서 구역별 사용량을 적는다.'],
    ['소등 시간','작업실의 불이 꺼지고, 대원들은 불이 남은 생활동으로 모인다.'],
    ['교대 점등','오늘 밤은 기지의 절반만 불을 밝힌다. 내일은 반대편 차례다.']] },
  food: { title:'한 끼를 나누는 식탁', cost:'다음 수확까지 한 사람 몫을 조금씩 덜어 둔다.', cuts:[
    ['수확량 확인','농장에 모인 대원들이 수확물을 다시 센다.'],
    ['배급 대기','식사 시간이 되자 농장 앞에 빈 그릇을 든 줄이 생긴다.'],
    ['작아진 한 끼','마지막 한 사람까지 그릇을 받았다. 더 달라는 말은 아무도 하지 않는다.']] },
  water: { title:'급수대 앞의 긴 줄', cost:'물을 받는 순서는 매일 한 칸씩 바뀐다.', cuts:[
    ['저장량 확인','대원들이 저장 시설을 돌며 남은 물의 양을 확인한다.'],
    ['제한 급수','급수대 앞에 줄이 늘어선다. 수도꼭지를 여는 시간은 한 사람에 몇 초뿐이다.'],
    ['내일의 물','급수가 끝났다. 빈 통 하나가 벌써 내일 줄의 맨 앞을 지킨다.']] },
  air: { title:'닫힌 복도 너머', cost:'공기 공급에 여유가 생길 때까지 한 구역은 비워 둔다.', cuts:[
    ['공기 점검','두 대원이 공기 공급 장치를 점검한다.'],
    ['구역 통합','사람들이 침구를 들고 중앙 생활동으로 옮겨 간다.'],
    ['격벽 폐쇄','마지막 대원이 건너오자 복도의 격벽이 닫힌다.']] },
  test: { title:'불이 꺼지지 않는 정비실', cost:'다음 고장에 대비해 야간 당직을 한 명 더 세웠다.', cuts:[
    ['재점검','첫날 멈췄던 설비 앞에 두 사람이 다시 무릎을 꿇는다.'],
    ['교대 정비','한 사람이 연결부를 조이는 동안 다른 한 사람이 계기판을 읽는다.'],
    ['야간 당직','숙소의 불이 꺼진 뒤에도 정비조는 설비 곁을 지킨다.']] },
};
export const fragileScene = variant => scenes[variant];
