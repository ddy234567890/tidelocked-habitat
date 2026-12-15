// 엔딩 (2026-11-16 체험판 → 2026-11-23 결말 5개). 1~5주차는 가상 대원으로 준비하는 단계이고,
// 5주차 마지막 단계(입주 방법 M1/M2)를 결정하면 진짜 이주민이 들어와 엔딩이 시작된다.
// 결말은 src/endingJudge.js 가 팀 플레이테스트 기준(E1~E5)으로 정한다:
//   1 생존 실패(준비 중 게이지 0) · 2 수용 준비 미달(착륙 보류) · 3 시한부 정착(입주 후 바닥나 철수)
//   4 취약한 정착(버티지만 여유 없음) · 5 안정적 이주(첫 마을). 결말 1 은 게임의 '기지 운영 실패' 창이 뜰 때 대신 시작한다.
// 연출: 옆 창들이 사라지고 가운데 3D 기지만 남는다(교수님 제안). 위에는 시계(날짜 · 중심 게이지 값 · 기지 인원·쓰러진 수),
//   아래에는 그날 장면이 자막으로 뜨고 기지에서 그 장면이 벌어진다(이주민 도착, 힘들어함·쓰러짐·부축, 고장, 깜빡임 등).
//   마지막에는 카메라가 기지에서 조금 물러나고, 기지가 그 결말의 모습(밝음·빈 기지 등)으로 남은 채 오른쪽에 결말 칸이 뜬다. 그림은 없다.
// 지난 선택은 '몇 주차에 골랐다'고 말하지 않고 결과로만 보여 준다(사용자: 브리핑 느낌은 재미없다). 말투는 담담한 기록체.
// 이야기 문구는 src/planets/<행성>/ending-story.json. main.js 는 건드리지 않는다: 화면(DOM)에서 고른 선지·게이지를 읽고,
//   사람은 window.people 과 peopleSim.js 의 Person.step 에 끼워 넣은 환경 덮어쓰기로만 움직인다 (엔딩 때만 켜진다).
import { WEEKS } from './choices.js';
import { effectsFor, GAUGE_KEYS, GAUGE_LABELS } from './gauges.js';
import { Person, INDOOR } from './peopleSim.js';
import { judge, ENDINGS, strategy, ACCEPT } from './endingJudge.js';
import { stressEase } from './events.js';
import { PLANET, restartQuery } from './planets/index.js';
import { cameraTo, closeUp, drift, stopDrift } from './settlement.js';
import { snapshot, drawCard } from './shareCard.js';
import { isArmed, isGuest, HIDDEN } from './hiddenSignal.js'; // 히든 결말 (2026-12-12): 게스트가 기지 아래 신호에 응답했으면 결말 1~5 대신
import { archiveConfig, sendToArchive, nickname } from './archive.js';
import { instaConfig, postToInsta } from './instaPost.js';
import { ICONS, iconOf } from './hexIcons.js';
import { targetLayers } from './eventStage.js';
import './ending.css';

const STORY = PLANET.story;

const { leaveScene: SCENE, leaveMove: MOVE } = STORY; // 철수 장면 글
// 바닥난 게이지에 따라 사람들이 겪는 환경 (peopleSim 의 envFor 결과를 덮어쓴다). 수치는 게임용 근사값.
// 세기 1 이면 약 2초 뒤 힘들어하고 4~8초 사이에 저마다 다른 때 쓰러진다. 0.75 면 힘들어하기만 한다 (16초까지 확인)
const HARDSHIP = {
  air: env => ({ ...env, oxygenPct: Math.min(env.oxygenPct, 11) }),                                   // 산소가 묽어져 숨이 참
  power: env => ({ ...env, tempC: Math.max(env.tempC, 51) }),                                         // 냉방이 멈춰 찜통
  water: env => ({ ...env, tempC: Math.max(env.tempC, 45), activityMET: env.activityMET + 2.5 }),       // 물이 모자라 더위를 못 견딤
  food: env => ({ ...env, tempC: Math.max(env.tempC, 42), activityMET: env.activityMET + 4.5 }),      // 먹지 못해 쉽게 지침
};
// 추운 행성: 전력이 끊기면 난방이 멈춰 얼고, 물·식량이 모자라면 추위를 버티지 못한다
if (PLANET.climate === 'cold') Object.assign(HARDSHIP, {
  power: env => ({ ...env, tempC: Math.min(env.tempC, -12) }),
  water: env => ({ ...env, tempC: Math.min(env.tempC, -7) }),
  food: env => ({ ...env, tempC: Math.min(env.tempC, -7) }),
});
const ARRIVALS = { M1: 14, M2: 6, full: 14, elite: 8 };
// 히든 결말은 결말 1~5 (ENDINGS, 판정·테스트가 쓰는 목록)에 넣지 않고 따로 둔다
const HIDDEN_ENDING = { n: '?', name: HIDDEN?.name ?? '???' };
const endingInfo = code => ENDINGS[code] ?? HIDDEN_ENDING;
// 히든 결말 이름은 「초대받지 못한 ▒▒▒」 — 화면에서는 ▒▒▒ 가 아주 잠깐씩 진짜 말(hidden.reveal)로 비친다 (2026-12-13 사용자 요청, 모양은 hidden.css .hx-mask)
const endingNameHtml = code => { const n = esc(endingInfo(code).name); return code === 'EX' && HIDDEN?.reveal ? n.replace('▒▒▒', `<span class="hx-mask" data-real="${esc(HIDDEN.reveal)}">▒▒▒</span>`) : n; };

// 받침에 맞는 조사: 괄호 등 한글이 아닌 끝 글자는 건너뛰고 마지막 한글 글자로 정한다
function particle(word, yes, no) {
  const last = [...String(word)].reverse().find(ch => ch >= '가' && ch <= '힣');
  return word + (last && (last.charCodeAt(0) - 0xAC00) % 28 ? yes : no);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// {g} {g이} {g은} {g을} {g였} {name}{이} 같은 자리를 채운다
const PAIRS = { 이: ['이', '가'], 은: ['은', '는'], 을: ['을', '를'], 였: ['이었', '였'] };
function fill(text, values) {
  return String(text ?? '')
    .replace(/\{(\w+)\}\{(이|은|을|였)\}/g, (_, k, p) => particle(values[k] ?? '', ...PAIRS[p]))
    .replace(/\{(\w+?)(이|은|을|였)\}/g, (_, k, p) => particle(values[k] ?? '', ...PAIRS[p]))
    .replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
}

// 고른 선지 → { 단계id: 선지id }. 육각형 판에는 지금 주차만 있어서, 지난 주차는 왼쪽 칸 W1~W5 주차 요약
// (단계 순서대로 선지 이름이 한 줄씩)을 하나씩 열어 읽는다. 다 읽으면 '현재' 탭으로 돌려놓는다
function readSelection() {
  const selection = {};
  const tabs = [...document.querySelectorAll('.p-left .tabs .tab')];
  tabs.slice(1).forEach((tab, w) => {
    if (tab.hidden || !WEEKS[w]) return;
    tab.click();
    [...document.querySelectorAll('#hud-week .week-rows li span')].forEach((span, i) => {
      const step = WEEKS[w].steps[i], text = span.textContent.trim();
      const choice = step?.choices?.find(c => text === c.label || text.endsWith(' ' + c.label));
      if (choice) selection[step.id] = choice.id;
    });
  });
  tabs[0]?.click();
  for (const node of document.querySelectorAll('.hb-node.s-chosen')) selection[node.dataset.step] = node.dataset.id;
  return selection;
}
// 왼쪽 게이지 칸의 지금 값 → { air, water, food, power }
function readGauges() {
  const byLabel = Object.fromEntries(GAUGE_KEYS.map(k => [GAUGE_LABELS[k], k])), values = {};
  for (const row of document.querySelectorAll('#hud-gauges .gauge-row')) {
    const key = byLabel[row.querySelector('.g-name')?.textContent]; if (key) values[key] = Number(row.querySelector('.g-val')?.textContent);
  }
  return values;
}
const choiceOf = (stepId, selection) => WEEKS.flatMap(w => w.steps).find(s => s.id === stepId)?.choices?.find(c => c.id === selection[stepId]);
// 그 게이지를 가장 많이 깎은 선지 (즉시 효과 + 매주 효과 × 남은 주)
function causeFor(key, selection) {
  let worst = null;
  WEEKS.forEach(({ steps }, w) => steps.forEach(step => {
    const id = selection[step.id]; if (!id) return;
    const hit = effectsFor(id, selection).reduce((sum, e) => sum + (e.now?.[key] ?? 0) + (e.weekly?.[key] ?? 0) * (WEEKS.length - w), 0);
    const choice = step.choices?.find(c => c.id === id);
    if (hit < 0 && (!worst || hit < worst.hit)) worst = { hit, id, week: w + 1, label: choice?.label ?? id };
  }));
  return worst;
}
// 그 게이지를 깎은 선지가 하나도 없을 때(식량·공기): 그 게이지를 만드는 선지를 '넉넉히 못 채운 것'으로 짚는다
const MAKER = { food: 'crop', air: 'oxygen', water: 'source', power: 'power' };
function makerFor(key, selection) {
  const stepId = MAKER[key], id = selection[stepId];
  const week = WEEKS.findIndex(w => w.steps.some(s => s.id === stepId)) + 1;
  return id ? { id, week, label: choiceOf(stepId, selection)?.label ?? id, lack: true } : null;
}
// 원인 선지의 결과를 현재형 한 줄로 (ending-story.json symptom)
function symptomText(key, selection, g) {
  const cause = causeFor(key, selection) ?? makerFor(key, selection), S = STORY.symptom;
  const parts = cause
    ? [cause.lack ? fill(S.lack, { label: `「${cause.label}」`, g }) : S.lead, S[`${cause.id}:${key}`] ?? S[cause.id]]
    : [S.none];
  return { cause, parts };
}

// 날짜 글: 0 → 입주 첫날, 7의 배수 → N주째, 그 밖 → N일째
const dayLabel = d => d === 0 ? '입주 D+0' : d % 7 === 0 ? `입주 ${d / 7}주 차` : `입주 ${d}일째`;
// 검증 기록(trace: 입주 날, 1주, 2주 …)에서 d 일째 그 게이지 값 (주 사이는 곧게 잇는다)
function valueAt(trace, key, d) {
  const w = d / 7, i = Math.min(Math.floor(w), trace.length - 1), j = Math.min(i + 1, trace.length - 1);
  const v = trace[i][key] + (trace[j][key] - trace[i][key]) * (w - i);
  return Math.max(0, Math.round(v));
}

/**
 * 결말 판정 + 이야기 → { j, code, key, beats: [{ text, cue, day, value }], cause, final: { tag, title, line, cost } }
 * selection: 고른 선지, start: 입주 날(또는 실패한 날) 게이지, failed: { key, week } | null, move: 'M1' | 'M2'
 */
export function buildStory({ selection, start, failed = null, move = selection.arrive ?? 'M1' }) {
  const j = judge(selection, start, failed, stressEase()), key = j.key, g = GAUGE_LABELS[key] ?? '물';
  const label = id => choiceOf(id, selection)?.label ?? '';
  const beats = [];
  // 위 시계에 뜰 게이지 4개: 운영 검증 기록(trace)의 d 일째 값 (기록이 없으면 그날 값 그대로). 중심 게이지는 value, 고장 장면은 고장 난 게이지를 덮어쓴다
  const add = (day, value, parts, cue, d = null, over = {}) => {
    const text = parts.filter(Boolean).map(t => fill(t, { g, value: start[key] })).join(' ');
    const trace = j.H?.trace && d != null ? j.H.trace : null;
    const values = Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(trace ? valueAt(trace, k, d) : start[k]))]));
    Object.assign(values, over, { [key]: Math.max(0, Math.round(value)) });
    if (text) beats.push({ text, cue, day, value: values[key], values });
  };
  const steady = selection.oxygen && selection.crop ? fill(STORY.steady, { oxygen: `「${label('oxygen')}」`, crop: `「${label('crop')}」` }) : null;
  const sym = symptomText(key, selection, g);
  // 고장 시험은 입주 날 값으로 판정한다. 이야기에서는 판정과 어긋나지 않게 입주 1주째에 같은 고장이 일어나고,
  // 그때 값에서 시험과 같은 만큼 떨어진 값을 보여 준다 (3주째로 미루면 이주민 소비로 이미 줄어 '안정적 이주'에서도 0 이 됐다)
  const test = j.B?.worst, tg = test ? GAUGE_LABELS[test.low] : '';
  const week1 = j.H?.trace ? valueAt(j.H.trace, test?.low ?? key, 7) : start[key];
  const bmin = test ? Math.max(0, Math.round(week1 - (start[test.low] - test.min))) : 0;
  const testValues = { g, value: start[key], end: Math.max(0, Math.round(j.H?.trace?.at(-1)?.[key] ?? 0)), test: test?.name ?? '', tg, bmin, strategy: strategy(selection), week: j.week };
  const incident = STORY.incidents[test?.name] ?? { step: 'module', resource: key, open: '설비가 멈춘다. 대원들이 점검에 나선다.', restore: '대원들이 수리를 마친다.' };
  let final;

  if (j.code === 'E1') {   // 준비 중 바닥: 이주민은 오지 않는다
    const wk = `${j.week}주차`;
    add(wk, 0, [fill(STORY.E1.start, { g, week: j.week }), ...sym.parts], 'symptom');
    add(`${wk} · 사흘 뒤`, 0, [STORY.E1.crisis], 'crisis');
    add('철수 결정', 0, [STORY.E1.end], 'end');
    final = { tag: `ORI · 준비 ${wk} · 이주 중단`, title: STORY.final.E1.title[key], line: fill(STORY.final.E1.line, testValues), cost: STORY.final.E1.cost };
  } else if (j.code === 'E2') {   // 착륙 보류: 이주민은 궤도에서 돌아간다
    const v = start[key];
    add('도착 당일', v, [fill(STORY.E2.orbit, { g, value: v })], 'calm');
    add('도착 1일째', v, [STORY.E2.check, ...sym.parts], 'symptom');
    add('도착 3일째', v, [STORY.E2.talk], 'strain');
    add('도착 7일째', v, [STORY.E2.hold, move === 'M2' && STORY.E2.M2], 'hold');
    final = { tag: 'ORI · 이주선 궤도 도착 · 착륙 보류', title: STORY.final.E2.title, line: fill(STORY.final.E2.line, testValues), cost: STORY.final.E2.cost };
  } else if (j.code === 'E3') {   // 입주 후 바닥나 철수. 바닥나는 주(j.week)에 맞춰 날짜를 줄인다
    const trace = j.H.trace, scale = j.week / 4;
    const days = [0, 3, 7, 14, 21, 28].map((d, i) => i === 0 ? 0 : Math.max(i, Math.round(d * scale)));
    for (let i = 1; i < days.length; i++) if (days[i] <= days[i - 1]) days[i] = days[i - 1] + 1;
    const at = i => valueAt(trace, key, days[i]);
    add(dayLabel(days[0]), start[key], [STORY.arrive[move], STORY.place[selection.module]], 'arrive', days[0]);
    add(dayLabel(days[1]), at(1), [steady], 'calm', days[1]);
    add(dayLabel(days[2]), at(2), [...sym.parts, STORY.symptom.tail], 'symptom', days[2]);
    const picks = new Set(Object.values(selection));
    const detail = Object.entries(STORY.detail).find(([k]) => { const [gauge, id] = k.split(':'); return gauge === key && picks.has(id) && id !== sym.cause?.id; });
    add(dayLabel(days[3]), at(3), [STORY.ration[key], detail?.[1], move === 'M2' && days[3] >= 14 && STORY.ration.M2], 'ration', days[3]);
    add(dayLabel(days[4]), at(4), [STORY.crisis[key], STORY.crisis[selection.pool]], 'crisis', days[4]);
    add(dayLabel(days[5]), 0, [STORY.end.lead, STORY.end[selection.fix], STORY.end.call], 'end', days[5]);
    const text = MOVE[move] ?? MOVE.M1;
    final = { tag: `ORI · 입주 후 ${j.week}주 · 철수`, title: fill(STORY.final.E3.title, { g }), line: `${SCENE[key]} ${text.line}`, cost: text.cost };
  } else {   // E4 취약한 정착 · E5 안정적 이주: 4주를 버틴다. 1주째에 고장 시험과 같은 고장이 실제로 일어난다
    const trace = j.H.trace, at = d => valueAt(trace, key, d), E = STORY[j.code];
    const shocked = test ? { [test.low]: bmin } : {};
    add(dayLabel(0), start[key], [STORY.arrive[move], STORY.place[selection.module]], 'arrive', 0);
    add(dayLabel(3), at(3), [steady], 'calm', 3);
    const severe = j.code === 'E4';
    const shockValue = test.low === key ? bmin : at(7);
    add(dayLabel(7), shockValue, [incident.open], severe ? 'shock' : 'shockSmall', 7, shocked);
    Object.assign(beats.at(-1), { focus: test.low, status: test.name });
    // 복구 시점에는 새 측정치가 없다. 마지막 관측값은 기록에만 남긴다.
    add('몇 시간 뒤', shockValue, [severe ? incident.restore : E.shock], 'restore', 7, shocked);
    beats.at(-1).status = '복구 완료';
    if (severe) {
      const low = j.weakBy !== 'test';
      add(dayLabel(14), at(14), [fill(low ? E.weekLow : E.weekTest, testValues), low && sym.parts[1]], 'symptom', 14);
      add(dayLabel(21), at(21), [fill(low ? E.rationLow : E.rationTest, testValues), move === 'M2' && STORY.ration.M2], low ? 'strain' : 'calm', 21);
      add(dayLabel(28), at(28), [fill(low ? E.endLow : E.endTest, testValues)], 'hold', 28);
      final = { tag: 'ORI · 입주 후 4주 · 정착 유지', title: STORY.final.E4.title[j.weakBy], line: fill(STORY.final.E4.line[j.weakBy], testValues), cost: STORY.final.E4.cost };
    } else {
      add(dayLabel(14), at(14), [fill(E.week, testValues)], 'calm', 14);
      add(dayLabel(21), at(21), [E.drill], 'calm', 21);
      add(dayLabel(28), at(28), [E.harvest[selection.crop], move === 'M2' && E.M2, E.end], 'thrive', 28);
      final = { tag: 'ORI · 입주 후 4주 · 정착 완료', title: STORY.final.E5.title, line: fill(STORY.final.E5.line, testValues), cost: STORY.final.E5.cost };
    }
  }
  // 이번 판 기록: 마지막 게이지 값과 버틴 날
  const lastTrace = j.H?.trace?.[j.H.trace.length - 1];
  const values = (j.code === 'E3' || j.code === 'E4' || j.code === 'E5') && lastTrace ? lastTrace : start;
  const span = { E1: `준비 ${j.week}주차`, E2: '착륙 보류', E3: `${(j.week ?? 4) * 7}일`, E4: '28일', E5: '28일' }[j.code];
  const report = { values: Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(values[k] ?? 0))])), span };
  return { j, code: j.code, key, beats, incident, cause: sym.cause, final, report };
}

/** 히든 결말 이야기 (planets/<행성>/ending-story.json hidden). 게이지는 입주 날 값에서 한 번도 움직이지 않는다 (아무것도 쓰지 않은 것처럼) */
export function buildHiddenStory({ selection, start, move = selection.arrive ?? 'M1' }) {
  const key = GAUGE_KEYS.reduce((a, b) => start[a] <= start[b] ? a : b);
  const values = Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(start[k] ?? 0))]));
  const beats = HIDDEN.beats.map(beat => {
    return { day: beat.day, cue: beat.cue, text: fill(beat.text, { arrive: STORY.arrive[move] ?? '' }), value: values[key], values };
  });
  return { j: { code: 'EX', key }, code: 'EX', key, beats, cause: null, final: { ...HIDDEN.final }, report: { values, span: '∞' } };
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, reducedMotion ? 0 : ms));

// ---- 기지에서 벌어지는 일 ----
let hardship = null, hardLevel = 0, inBase = false;   // 엔딩 때만 켜지는 환경 덮어쓰기와 그 세기 (0.75: 힘들어함, 1: 쓰러짐)
const baseStep = Person.prototype.step;
const mixEnv = (a, b, k) => ({ tempC: a.tempC + (b.tempC - a.tempC) * k, oxygenPct: a.oxygenPct + (b.oxygenPct - a.oxygenPct) * k, activityMET: a.activityMET + (b.activityMET - a.activityMET) * k });
// 세 명 중 한 명은 덜 겪는다(spared): 끝까지 버티며 쓰러진 사람에게 달려가 돌보고 부축한다 (people.js 의 돕기 동작)
// 엔딩 동안(inBase)은 서 있는 자리와 상관없이 모두 기지 안 공기(INDOOR)를 기준으로 한다: 새로 온 사람이 바깥에 서 있어도
// 입주 날부터 쓰러지지 않고, 바닥나는 정도(hardLevel)에 따라서만 힘들어하고 쓰러진다
Person.prototype.step = function (env, dt) {
  const base = inBase ? { ...INDOOR } : env;
  if (!hardship || hardLevel <= 0) return baseStep.call(this, base, dt);
  return baseStep.call(this, mixEnv(base, hardship(base), this.spared ? hardLevel * 0.3 : hardLevel), dt);
};

// 새로 온 사람들: 기지 둘레 착륙선 쪽에서 무리 지어 나타난다
function arrive(count) {
  const crew = window.people?.list ?? [];
  if (!window.people || !crew.length) return;
  const cx = crew.reduce((s, p) => s + p.x, 0) / crew.length, cz = crew.reduce((s, p) => s + p.z, 0) / crew.length;
  let added = 0;
  for (let i = 0; added < count && i < 12; i++) {
    const a = 0.6 + i * 0.9, r = 2.2 + (i % 3) * 0.5;
    added += (window.people.addGroup(cx + Math.cos(a) * r, cz + Math.sin(a) * r) ?? []).length;
  }
}
// 철수할 때만 시선을 유지한 채 프레임마다 부드럽게 물러난다.
async function pullBack() {
  const center = window.terrainEnding?.orbitTarget?.(), camera = window.people?.stage?.camera;
  if (!center || !camera || reducedMotion) return;
  await cameraTo(camera.position.clone().sub(center).multiplyScalar(1.55).add(center), 1800);
}
// ── 장면 컷 (2026-12-13 사용자 요청: 엔딩을 줄글보다 화면으로) ──
// 자막 한 줄마다 카메라가 다른 곳을 비춘다. 돌발 사건 연출(src/eventStage.js, main.js 가 window.terrainEnding.stage 로 건넴)을 빌린다:
//   증상(symptom) → 원인이 된 내 선택의 장치로 다가가 그 장치만 주황
//   아끼며 버팀(strain · ration) → 사람들 곁 · 바닥(crisis) → 사람들, 누가 쓰러지면 그 사람
//   고장(shock · shockSmall) → 고장 난 장치 (사건과 같은 연출), 복구되면 원래 색으로
//   평온 · 버팀 · 끝(calm · hold · thrive · end) → 처음 자리로 물러남
const shots = () => window.terrainEnding?.stage;
const FLOW_OF = { air: ['oxygen'], water: ['water'], power: ['power'], food: [] };   // 그 게이지가 모자라면 함께 끊기는 흐름
const FX_OF = { air: 'powerdown', water: 'pipeBurst', power: 'powerdown', food: 'powerdown' };   // 고장 시험 연출 (eventFx.js)
const stepOf = id => WEEKS.flatMap(w => w.steps).find(s => s.choices?.some(c => c.id === id))?.id;
function showCause() {
  const step = story.cause && stepOf(story.cause.id);
  if (!step) return lookAtCrew(5);
  shots()?.spotlight({ step, selection: story.selection, flows: FLOW_OF[story.key] ?? [] });
}
function showShock() {
  const { step, resource } = story.incident;
  shots()?.spotlight({ step: story.selection[step] ? step : 'module', selection: story.selection,
    fx: FX_OF[resource], flows: FLOW_OF[resource] ?? [] });
}
function lookAtCrew(distance = 4.6) {
  const list = window.people?.list ?? [];
  if (!list.length) return shots()?.release();
  shots()?.look(list.reduce((s, p) => s + p.x, 0) / list.length, list.reduce((s, p) => s + p.z, 0) / list.length, distance);
}
// 첫 환자에게 카메라만 옮긴다. 대원 선택은 고정하지 않는다.
let watchDown = null;
function followFallen() {
  clearInterval(watchDown);
  watchDown = setInterval(() => {
    const fallen = window.people?.list.find(p => p.status === 'down');
    if (fallen) { shots()?.look(fallen.x, fallen.z, 3.6); clearInterval(watchDown); }
  }, 300);
}
// ── 자막에 맞는 움직임 (2026-12-15 사용자: 글만 바뀌어 지루하다 → 대상을 확대하고, 글에 맞는 동작을, 사람마다 · 결과마다 다르게) ──
// 자막 글에 들어 있는 말로 사람들에게 할 일을 시키고(people.js order), 카메라는 그 사람들 곁으로 다가가 천천히 돈다(settlement.js drift).
// 쓰러짐 · 부축 · 피하기는 원래 동작(hurt · people.js)이 하므로 여기서는 괜찮은 사람들만 움직인다
// 2026-12-15 사용자 다시: '식탁에 둘러앉아'인데 서서 움직이는 등 글과 화면이 어긋날 때가 있다 → 두 행성의 엔딩 문장을 모두 보고 동작을 맞췄다.
// 위에서부터 먼저 맞는 것을 쓴다 (한 줄에 여러 문장이 있으면 가장 눈에 보이는 동작이 앞에 오게 순서를 정했다)
const WORD_MOTIONS = [
  [/철수 명령|이주선으로 돌아간다|이주선에 오른다|걸어간다/, 'leave'],
  [/둘러앉|한 방에 모여 잔다/, 'sit'],
  [/줄이 선|줄지어|물통/, 'line'],
  [/주저앉|숨이 찬|기력이 떨어진/, 'rest'],
  [/첫 마을/, 'cheer'],
  [/말없이 서/, 'still'],
  [/거둔|거두|수확|자라고 있다|나온다|내놓는다/, 'harvest'],
  [/수리|보수|정비|보강|공사|교체|퍼내|밤을 새운다|밤을 새/, 'fix'],
  [/확인한다|점검|기록한다|계산|사용량을 정하|지킨다|작동한다|요청한다/, 'check'],
  [/궤도|기수를|방향을 돌린다|하늘|지평선/, 'gaze'],
  [/한 방에 모인다|모인다|호명/, 'gather'],
  [/들어선다|내려선다|옮겨 간다|자리를 비워|방으로 돌아간다|자리를 잡았다/, 'home'],
];
const crewMid = () => { const l = window.people?.list ?? []; return l.length ? { x: l.reduce((t, p) => t + p.x, 0) / l.length, z: l.reduce((t, p) => t + p.z, 0) / l.length } : null; };
const AWAY = { x: 7, z: 4 }, SKY = { x: -9, z: -6 };   // 떠나는 쪽 · 올려다보는 쪽 (사람들 가운데에서 이만큼)
const offsetFrom = d => { const m = crewMid(); return m ? { x: m.x + d.x, z: m.z + d.z } : null; };
function motionFor(beat, code) {
  if (['crisis', 'shock'].includes(beat.cue) || code === 'EX') return null;   // 쓰러짐 · 부축 · 고장은 원래 연출이 맡는다
  const found = WORD_MOTIONS.find(([re]) => re.test(beat.text))?.[1];
  return found ?? (beat.cue === 'thrive' ? 'cheer' : null);
}
// 동작마다 따르는 사람 비율 · 카메라 (그 사람들을 볼 거리 · 도는 정도 · 다가가는 정도). 2026-12-15 사용자: 사람에게 다가갈 때 너무 가깝다 → 넉넉히 떨어져서
const MOTION_SHOT = {
  sit: { share: 0.9, near: 5.2, turn: 0.18, push: 0.05 }, gather: { share: 0.8, near: 5.2, turn: 0.18, push: 0.05 },
  cheer: { share: 0.9, near: 5, turn: 0.28, push: 0.06 }, line: { share: 0.75, near: 5.4, turn: 0.1, push: 0.04 },
  rest: { share: 0.6, near: 5.2, turn: -0.1, push: 0.05 }, still: { share: 0.7, near: 5.4, turn: -0.06, push: 0.03 },
  harvest: { share: 0.6, near: 5.4, turn: -0.14, push: 0.05 }, fix: { share: 0.6, near: 5.6, turn: 0.12, push: 0.04 },
  check: { share: 0.6, near: 5.6, turn: 0.12, push: 0.04 }, gaze: { share: 0.9, near: 6, turn: -0.06, push: 0.02 },
  home: { share: 0.9, near: null, turn: 0.1, push: 0.03 }, leave: { share: 1, near: null, turn: 0.1, push: -0.1 },
};
let shotTurn = 1;   // 줄마다 도는 방향을 번갈아 (같은 쪽으로만 돌면 어지럽다)
function stageBeat(beat, hold) {
  stopDrift();
  const kind = motionFor(beat, story.code), shot = MOTION_SHOT[kind] ?? { turn: 0.1, push: beat.cue === 'crisis' ? 0.06 : 0.04 };
  // 원인 장치를 짚는 줄 · 고장 · 복구 · 끝은 장치 컷이나 넓은 화면 그대로 두고, 그 밖에는 움직이는 사람들 쪽을 비춘다
  const closeShot = shot.near && !['symptom', 'shockSmall', 'restore', 'end'].includes(beat.cue);
  if (kind) {
    const at = kind === 'leave' ? offsetFrom(AWAY) : kind === 'gaze' ? offsetFrom(SKY)
      : kind === 'line' || kind === 'still' ? (window.people?.devices?.()[0] ?? null) : null;
    setTimeout(() => {
      const got = window.people?.order?.(kind, { at, share: shot.share, seconds: hold / 1000 + 2 });
      if (closeShot && got?.n) shots()?.look(kind === 'gaze' ? crewMid().x : got.x, kind === 'gaze' ? crewMid().z : got.z, shot.near);
    }, beat.cue === 'arrive' ? 1600 : 400);
  }
  shotTurn = -shotTurn;
  drift({ ms: hold, turn: shot.turn * shotTurn, push: shot.push, delay: closeShot ? 2400 : 1600, reduced: reducedMotion });
}
let story = null;   // 지금 틀고 있는 이야기 (cue 가 결말·이주 방식·고장 게이지를 본다)
function cue(name) {
  const stage = document.body, key = story.key;
  const flash = () => { stage.classList.remove('ending-flash'); void stage.offsetWidth; stage.classList.add('ending-flash'); };
  const spare = () => (window.people?.list ?? []).forEach((p, i) => { p.spared = i % 3 === 1; });
  const hurt = (k, level) => { spare(); hardship = HARDSHIP[k] ?? HARDSHIP.water; hardLevel = level; };
  clearInterval(watchDown);
  if (name === 'arrive') arrive(ARRIVALS[story.move] ?? 8);
  if (name === 'symptom') { stage.dataset.endingDim = '1'; showCause(); }                             // 원인이 된 내 선택을 짚는다
  if (name === 'strain') { hurt(key, 0.75); stage.dataset.endingDim = '2'; lookAtCrew(); }             // 아끼며 버팀: 힘들어하지만 쓰러지지 않는다
  if (name === 'ration') { hurt(key, 0.75); stage.dataset.endingDim = '2'; lookAtCrew(); }
  if (name === 'crisis') { hurt(key, 1); flash(); lookAtCrew(4.2); followFallen(); }                  // 바닥: 하나둘 쓰러지고, 버티는 사람이 돕는다
  if (name === 'end') { stage.dataset.endingDim = '3'; stage.classList.add('ending-flicker'); shots()?.release(); }
  if (name === 'shock' || name === 'shockSmall') {
    const severe = name === 'shock';
    if (severe) hurt(story.j.B.worst.low, 1);
    stage.dataset.endingDim = severe ? '2' : '1';
    showShock();
  }
  if (name === 'restore') {
    shots()?.heal(1);
    hardLevel = story.code === 'E4' ? 0.2 : 0;
    stage.dataset.endingDim = hardLevel ? '1' : '0';
  }
  if (name === 'hold') { hardLevel = 0; stage.dataset.endingDim = '2'; shots()?.release(); }
  if (name === 'calm') shots()?.release();
  if (name === 'calm' && story.code === 'E5') { hardLevel = 0; stage.dataset.endingDim = '0'; }
  if (name === 'thrive') { hardLevel = 0; stage.dataset.endingDim = '0'; stage.classList.add('ending-bright'); shots()?.release(); }
  // 히든 결말: 아래에서 오던 박자로 기지가 숨 쉬고(hx-pulse), 인원이 자꾸 한 명 많게 보이고(hx-count, 시계), 더 빨리 숨 쉬다가(hx-stars),
  // 사람들이 모두 걸어 나가고(hx-walk), 주황빛으로 가라앉는다(hx-end)
  if (name === 'hx-pulse') { stage.classList.add('hx-pulse'); stage.dataset.endingDim = '1'; }
  if (name === 'hx-count') stage.dataset.endingDim = '2';
  if (name === 'hx-stars') { stage.classList.remove('hx-pulse'); stage.classList.add('hx-stars'); }
  if (name === 'hx-walk') { stage.dataset.endingDim = '3'; window.people?.order?.('leave', { at: offsetFrom(SKY) }); setTimeout(() => window.people?.evacuate(), reducedMotion ? 0 : 5200); }   // 밤 쪽으로 걸어가다 사라진다
  if (name === 'hx-end') { stage.classList.remove('hx-stars'); stage.classList.add('hx-final'); }
}

// 옆 창을 숨기고 가운데 3D 화면만 남긴다 (CSS: body.ending-mode)
function clearScreen() {
  document.getElementById('fail')?.setAttribute('hidden', '');
  document.querySelectorAll('.crew-modal, .data-modal').forEach(el => { el.hidden = true; });
  // 2026-12-12: 주가 넘어가는 순간 게이지가 0 이 되면(결말 1) 그 주 브리핑(ORI · 안내 문장)이 열린 채 엔딩이 시작돼 결말 화면과 겹쳤다 → 브리핑을 닫는다
  const intro = document.getElementById('intro');
  if (intro && !intro.hidden) {
    if (intro.classList.contains('bs-wide')) document.dispatchEvent(new CustomEvent('brief:wide-end')); // 브리핑 때 물러난 시야를 되돌린다 (main.js)
    intro.hidden = true; intro.classList.remove('bs-window', 'bs-wide', 'leaving');
    document.body.classList.remove('bs-hold', 'bs-dim', 'bs-wide');
  }
  document.body.classList.add('ending-mode');
  if (!document.querySelector('.ending-bars')) document.body.append(Object.assign(document.createElement('div'), { className: 'ending-bars' }));   // 영화 같은 위아래 검은 띠 (2026-12-15)
  window.people?.pin(null);
  document.dispatchEvent(new Event('brief:wide-end'));   // 브리핑의 넓은 시야가 남아 있으면 끝낸다 (그대로면 장면 컷 카메라를 덮어쓴다, main.js briefWide)
  inBase = true;
  window.terrainEnding?.settleAll();   // 5주차 선지도 1~4주차처럼 면으로 (main.js)
}
// 마지막 장면 (2026-11-23 사용자: 행성으로 빠지면 그냥 공만 남아 심각하다 → 기지와 사람으로 끝낸다).
// 카메라는 기지에서 조금만 물러나고, 결말마다 기지가 그 결말의 모습으로 남는다. 결말 칸은 오른쪽에 붙어 기지를 가리지 않는다.
//   5 안정적 이주: 모두 서 있고 기지가 밝다 · 4 취약한 정착: 사람들은 남고 조금 어둡다 · 2 수용 준비 미달: 선발대만 남는다
//   3 시한부 정착: 불은 켜진 채 아무도 없다(모두 철수) · 1 생존 실패: 어둡고 아무도 없다
async function finale(code) {
  clearInterval(watchDown); window.people?.pin(null);
  if (shots()?.release()) await wait(reducedMotion ? 0 : 1500);   // 장면 컷을 풀고 처음 자리로 돌아온 뒤 마지막 장면
  const body = document.body;
  body.classList.remove('ending-flicker');
  if (code === 'E5' || code === 'E4' || code === 'E2') { hardship = null; hardLevel = 0; }   // 남은 사람들은 숨을 고르고 다시 일어난다
  if (code === 'EX') {   // 히든 결말: 불은 켜진 채 아무도 없고, 화면은 주황빛으로 가라앉아 있다
    await pullBack();
    window.people?.evacuate();
    body.dataset.endingDim = '2';
    await wait(1600);
    await snapshot();
  } else if (code === 'E3' || code === 'E1') {   // 철수: 사람들이 한 줄로 걸어 나가고(2026-12-15) 빈 기지만 남는다
    hardship = null; hardLevel = 0;
    window.people?.order?.('leave', { at: offsetFrom(AWAY) });
    await pullBack();
    await wait(2600);
    window.people?.evacuate();
    body.dataset.endingDim = code === 'E1' ? '3' : '1';
    await wait(1200);
    await snapshot();   // 빈 기지
  } else {
    body.dataset.endingDim = code === 'E5' ? '0' : '1';
    // 2026-12-15: 결말마다 남은 사람들의 모습이 다르다. 5 = 둘러서서 기뻐 뛴다 · 4 = 지쳐 주저앉거나 설비를 지킨다 · 2 = 떠나는 이주선 쪽 하늘을 올려다본다
    if (code === 'E5') window.people?.order?.('cheer', { share: 0.9, seconds: 14 });
    if (code === 'E4') { window.people?.order?.('rest', { share: 0.5, seconds: 14 }); window.people?.order?.('check', { share: 0.6, seconds: 14 }); }
    if (code === 'E2') window.people?.order?.('gaze', { at: offsetFrom(SKY), share: 1, seconds: 14 });
    // 결과창 뒤로 사람들이 크게 보이게 사람들 곁으로 다가간다 (2026-12-01). 정착지가 넓어지는 장면은 2026-12-02 사용자 요청으로 뺐다
    const center = window.terrainEnding?.orbitTarget?.();
    if (center) await closeUp(center, 3000, reducedMotion);   // 결과창 뒤로 사람들이 크게 보인다
    await wait(600);
    await snapshot();   // 공유 카드 위쪽 큰 사진
  }
  if (code === 'E5') body.classList.add('ending-bright');
  document.querySelector('.ending-bars')?.classList.add('out');   // 결과 칸이 뜰 때는 띠를 걷는다
  body.classList.add('ending-final');
}

// 위 시계: 날짜 · 게이지 4개(공기·물·식량·전력, 이야기의 중심 게이지는 주황 테두리) · 기지 인원
// (2026-11-23 사용자: 물만 떠서 궁금하다 → 4개 모두 보인다)
function makeClock(key) {
  const root = document.createElement('div');
  root.className = 'ending-clock'; root.setAttribute('aria-live', 'polite');
  root.innerHTML = `<b class="ec-day"></b><span class="ec-gauges">${GAUGE_KEYS.map(k => `<span class="ec-gauge${k === key ? ' key' : ''}" data-k="${k}"><small>${esc(GAUGE_LABELS[k])}</small><i><em></em></i><strong></strong></span>`).join('')}</span><span class="ec-people"></span>`;
  document.body.append(root);
  const day = root.querySelector('.ec-day'), ppl = root.querySelector('.ec-people');
  const slots = Object.fromEntries(GAUGE_KEYS.map(k => { const el = root.querySelector(`[data-k="${k}"]`); return [k, { el, bar: el.querySelector('em'), num: el.querySelector('strong') }]; }));
  let shown = null, anim = null;
  let tick = 0;
  const count = () => {
    const list = window.people?.list ?? [], down = list.filter(p => p.status === 'down').length;
    if (story) { story.peakDown = Math.max(story.peakDown ?? 0, down); story.headcount = list.length; }
    // 게스트면 인원이 가끔 한 명 많게 보인다 (히든 결말 복선). 히든 결말의 '인원 점검' 장면부터는 자주
    tick += 1;
    const ghost = isGuest() && list.length > 0 && (story?.code === 'EX' && document.body.dataset.endingDim >= '2' ? tick % 3 === 0 : tick % 17 === 0);
    ppl.classList.toggle('hx-ghost', ghost);
    ppl.textContent = `기지 인원 ${list.length + (ghost ? 1 : 0)}명${down ? ` · 쓰러짐 ${down}` : ''}`;
  };
  const people = setInterval(count, 500);   // 쓰러지는 사람 수가 바로 바뀐다
  return {
    root,
    stop: () => clearInterval(people),
    show(beat) {
      root.classList.toggle('incident', !!beat.focus);
      root.classList.toggle('restored', beat.cue === 'restore');
      for (const g of GAUGE_KEYS) slots[g].el.classList.toggle('key', g === (beat.focus ?? key));
      day.textContent = beat.day;
      day.classList.remove('tick'); void day.offsetWidth; day.classList.add('tick');
      const from = shown ?? beat.values, to = beat.values, t0 = performance.now();
      cancelAnimationFrame(anim);
      const step = now => {   // 숫자가 1.6초에 걸쳐 바뀐다
        const k = reducedMotion ? 1 : Math.min(1, (now - t0) / 1600);
        for (const g of GAUGE_KEYS) {
          const v = Math.round(from[g] + (to[g] - from[g]) * k), s = slots[g];
          s.num.textContent = v; s.bar.style.width = `${Math.max(0, Math.min(100, v))}%`;
          s.el.classList.toggle('low', v <= 20);
        }
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step); shown = to;
      count();
    },
  };
}

// 이야기를 자막처럼 한 줄씩 보여 주고, 줄마다 기지에서 그 장면을 벌인다. 글 길이에 맞춰 오래 머문다
// 글을 누르면 다음 줄로, '건너뛰기'는 바로 마지막으로 간다
const EXTRA_HOLD = { symptom: 3000, crisis: 5000, shock: 1100, ration: 1500, strain: 1500 };
// 자막 글자가 한 자씩 찍힌다 (누르면 바로 다 보인다)
let typing = 0;
function typeIn(el, text) {
  clearTimeout(typing);
  if (reducedMotion) { el.textContent = text; return; }
  const chars = [...text]; let n = 0;
  el.classList.add('typing');
  const step = () => { n = Math.min(chars.length, n + 2); el.textContent = chars.slice(0, n).join(''); if (n < chars.length) typing = setTimeout(step, 34); else el.classList.remove('typing'); };
  step();
}
function playSubtitles(beats, key) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'ending-subs'; box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<div class="ending-status"></div><p class="ending-sub"></p><div class="ending-subs-bar"><span class="ending-subs-dots"></span><button type="button" class="ending-skip">결과 바로 보기 ▸</button></div>';
    document.body.append(box);
    const clock = makeClock(key);
    const line = box.querySelector('.ending-sub'), dots = box.querySelector('.ending-subs-dots');
    dots.innerHTML = beats.map(() => '<i></i>').join('');
    let index = -1, timer = null, done = false;
    const finish = () => {
      if (done) return; done = true; clearTimeout(timer);
      clearInterval(watchDown); stopDrift(); clearTimeout(typing);
      clock.show(beats[beats.length - 1]); box.classList.add('out'); clock.root.classList.add('out');
      setTimeout(() => { clock.stop(); box.remove(); clock.root.remove(); }, 2400); resolve();
    };
    const next = () => {
      if (done) return;
      index += 1;
      if (index >= beats.length) return finish();
      const beat = beats[index];
      line.classList.remove('in'); void line.offsetWidth;
      box.querySelector('.ending-status').textContent = beat.status ?? '';
      box.classList.toggle('restored', beat.cue === 'restore');
      // 긴 기록은 문장 사이에서 나누되 카메라와 사건은 한 번만 실행한다.
      const limit = matchMedia('(max-width: 580px)').matches ? 42 : 74;
      const pages = [];
      for (const sentence of beat.text.split(/(?<=[.!?]) +/)) {
        if (!pages.length || pages.at(-1).length + sentence.length >= limit) pages.push(sentence);
        else pages[pages.length - 1] += ' ' + sentence;
      }
      line.textContent = ''; line.classList.add('in');
      dots.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('on', i <= index));
      cue(beat.cue); clock.show(beat);
      const hold = Math.max(4600, beat.text.length * 85) + (EXTRA_HOLD[beat.cue] ?? 0);
      stageBeat(beat, hold);
      typeIn(line, pages[0]);
      let page = 0;
      const advance = () => {
        if (done) return;
        if (++page >= pages.length) return next();
        typeIn(line, pages[page]);
        timer = setTimeout(advance, interval);
      };
      const interval = Math.max(3400, (reducedMotion ? 6000 : hold) / pages.length);
      line.onclick = () => {
        if (line.classList.contains('typing')) { clearTimeout(typing); line.textContent = pages[page]; line.classList.remove('typing'); return; }   // 찍히는 중이면 먼저 다 보이고
        clearTimeout(timer); advance();
      };
      timer = setTimeout(advance, interval);
    };
    box.querySelector('.ending-skip').addEventListener('click', finish);

    box.querySelector('.ending-skip').focus({ preventScroll: true });
    next();
  });
}

// 결말 모으기: 이 브라우저에서 본 결말을 남긴다 (저장이 막혀 있으면 이번 결말만 보인다)
const SEEN_KEY = PLANET.storage.endings;
function rememberEnding(code) {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { seen = []; }
  if (!Array.isArray(seen)) seen = [];
  if (!seen.includes(code)) seen.push(code);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* 저장 안 됨: 이번만 보인다 */ }
  return seen;
}
// 얻은 칭호: 결과로 얻는 것 먼저, 그다음 고른 선지로 얻는 것 (ending-story.json badges)
function badgesFor(selection, st) {
  const B = STORY.badges, out = [], code = st.code, down = st.peakDown ?? 0;
  if (down === 0 && code !== 'E1' && code !== 'E3') out.push(B.noDown);
  if (down > 0) out.push(B.helpers);
  if (code === 'E5') out.push(B.harvest);
  for (const rule of STORY.badgeRules) {
    if (rule.codes && !rule.codes.includes(code)) continue;
    if (Object.entries(rule.requires).every(([step, ids]) => ids.includes(selection[step]))) out.push(B[rule.badge]);
  }
  return out.filter(Boolean);
}
// 이번 판 기록의 숫자와 막대가 0 에서 차오른다
function countUp(root, delay = 2200) {
  const t0 = performance.now() + (reducedMotion ? 0 : delay);
  const targets = [...root.querySelectorAll('[data-to]')];
  const step = now => {
    const k = reducedMotion ? 1 : Math.max(0, Math.min(1, (now - t0) / 1400)), e = 1 - (1 - k) ** 3;
    for (const el of targets) {
      const v = Math.round(Number(el.dataset.to) * e);
      if (el.tagName === 'EM') el.style.width = `${Math.min(100, v)}%`; else el.textContent = v;
    }
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let shown = false;
async function showEnding({ move = 'M1', start, failed = null, selection = readSelection() }) {
  if (shown) return; shown = true;
  const hidden = !failed && isArmed();   // 히든 결말은 5주를 버티고 입주까지 갔을 때만
  story = { ...(hidden ? buildHiddenStory({ selection, start, move }) : buildStory({ selection, start, failed, move })), move, selection };
  const { j, code, key, beats, cause, final } = story;
  window.bgm?.ending(code); // 엔딩 곡 (bgm.js, 2026-12-12): 플레이 곡이 줄어든 뒤 이 결말의 곡이 있으면 시작
  clearScreen();
  await wait(1600);
  await playSubtitles(beats, key);
  await finale(code);
  await wait(1400);

  const name = GAUGE_LABELS[key] ?? '물';
  const verdict = j.H ? `입주 날 최저 ${j.M} · 입주 후 4주 검증 ${j.H.ok ? '통과' : `실패 (${j.H.week}주째 ${GAUGE_LABELS[j.H.key]} 0)`} · 고장 시험 최저 ${Math.max(0, j.B.B)} (${j.B.worst.name})` : '';
  const seen = rememberEnding(code);
  const badges = hidden ? [HIDDEN.badge] : badgesFor(selection, story).slice(0, 3);
  const rv = story.report.values, lowest = GAUGE_KEYS.reduce((a, b) => rv[a] <= rv[b] ? a : b);   // 가장 낮게 끝난 게이지를 주황으로
  const gauges = GAUGE_KEYS.map(k => `<li class="${k === lowest ? 'key' : ''}"><small>${esc(GAUGE_LABELS[k])}</small><i><em data-to="${story.report.values[k]}"></em></i><b data-to="${story.report.values[k]}">0</b></li>`).join('');
  const slots = Object.entries(ENDINGS).map(([c, e]) => seen.includes(c)
    ? `<li class="got${c === code ? ' now' : ''}"><b>${e.n}</b>${esc(e.name)}</li>`
    : `<li class="locked" title="${esc(STORY.hint[c])}"><b>${e.n}</b>???<small>${esc(STORY.hint[c])}</small></li>`).join('')
    // 여섯 번째 칸: 본 적 있으면 이름이, 게스트면 깨진 칸이 보인다. 그 밖에는 칸 자체가 없다
    + (!HIDDEN ? '' : seen.includes('EX')
      ? `<li class="got hx${code === 'EX' ? ' now' : ''}"><b>?</b>${endingNameHtml('EX')}</li>`
      : isGuest() ? `<li class="locked hx" title="${esc(HIDDEN.hint)}"><b>?</b>▒▒▒<small>${esc(HIDDEN.hint)}</small></li>` : '');
  const seenCount = seen.filter(c => ENDINGS[c]).length;
  const root = document.createElement('div');
  root.className = `ending ending-${code}`; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'ending-title');
  root.innerHTML = `
    <div class="ending-frame">
      <div class="ending-text">
        <p class="ending-tag rv" style="--d:.3s">${esc(final.tag)}</p>
        <p class="ending-code rv" style="--d:.7s">결말 ${endingInfo(code).n} · ${endingNameHtml(code)}</p>
        <h2 id="ending-title" class="rv" style="--d:1.1s">${esc(final.title)}</h2>
        <p class="ending-line rv" style="--d:1.7s">${esc(final.line)}</p>
        <p class="ending-cost rv" style="--d:2.3s">${esc(final.cost)}</p>
        <div class="ending-epilogue rv" style="--d:3.2s"><small>일주일 뒤</small><p>${esc(hidden ? HIDDEN.epilogue : STORY.epilogue[code])}</p></div>
      </div>
      <div class="ending-main">
        ${badges.length ? `<div class="ending-badges-box rv" style="--d:3.2s"><h3>얻은 칭호 <b>${badges.length}</b></h3><ul class="ending-badges">${badges.map(([title, why], n) => `<li class="rv" style="--d:${3.4 + n * 0.45}s"><span class="eb-medal" aria-hidden="true"><svg viewBox="0 0 40 44"><path d="M20 2L37 12V32L20 42L3 32V12Z"/><path d="M20 9L31 15.5V28.5L20 35L9 28.5V15.5Z"/><path d="M20 14L22.6 19.6L28.5 20.2L24 24.2L25.3 30L20 27L14.7 30L16 24.2L11.5 20.2L17.4 19.6Z"/></svg></span><span class="eb-text"><b>${esc(title)}</b><small>${esc(why)}</small></span></li>`).join('')}</ul></div>` : ''}
        <div class="ending-collect rv" style="--d:4.4s">
          <h3>결말 모으기 <b>${seenCount} / 5</b></h3>
          <ul>${slots}</ul>
        </div>
      </div>
      <div class="ending-actions" hidden>
        <button type="button" class="decide" id="ending-restart">▶ 다시 하기</button>
        <button type="button" class="ending-space ending-log-open" id="ending-log-open">설계 기록 보기 ▸</button>
        <button type="button" class="ending-space" id="ending-space">우주로 돌아가기</button>
        <button type="button" class="ending-space ending-share" id="ending-share">결과 이미지 공유</button>
        <button type="button" class="ending-space ending-archive" id="ending-archive" hidden>아카이브에 기록 남기기 ▸</button>
        <div class="ending-insta" hidden>
          <label class="ei-ok"><input type="checkbox" id="ending-insta-ok"> 인스타 공동 계정에 내 결과 올리기</label>
          <button type="button" class="ending-space" id="ending-insta-post" disabled>올리기</button>
          <small class="ei-hint"></small>
        </div>
      </div>
    </div>`;
  // 되짚어 보기 (2026-12-01 사용자 요청): 단추를 누르면 코딩 창 같은 기록 창이 뜬다. 맨 위에 이번 판 기록, 아래에 날짜별 이야기
  const log = document.createElement('div');
  log.className = 'ending-log'; log.hidden = true;
  log.setAttribute('role', 'dialog'); log.setAttribute('aria-modal', 'true'); log.setAttribute('aria-labelledby', 'ending-log-title');
  log.innerHTML = `
    <div class="el-win">
      <div class="el-bar"><i></i><i></i><i></i><span id="ending-log-title">ORI://LOG · 되짚어 보기 · 결말 ${endingInfo(code).n}</span><button type="button" class="el-close" aria-label="닫기">×</button></div>
      <div class="el-tabs" role="tablist" aria-label="되짚어 보기">
        <button type="button" role="tab" class="el-tab on" data-tab="log" aria-selected="true">날짜별 기록</button>
        <button type="button" role="tab" class="el-tab" data-tab="map" aria-selected="false">선택 지도</button>
      </div>
      <div class="el-map" hidden></div>
      <div class="el-body">
        <div class="ending-report" aria-label="이번 판 기록">
          <h3>이번 판 기록</h3>
          <ul class="ending-gauges">${gauges}</ul>
          <dl class="ending-facts">
            <div><dt>기지 인원</dt><dd data-to="${story.headcount ?? 0}">0</dd></div>
            <div><dt>쓰러진 사람</dt><dd data-to="${story.peakDown ?? 0}">0</dd></div>
            <div><dt>버틴 기간</dt><dd>${esc(story.report.span)}</dd></div>
          </dl>
        </div>
        <div class="el-code">
          <p class="el-c">// ${esc(endingInfo(code).name)} — ${esc(final.title)}</p>
          ${cause && code !== 'E5' ? `<p class="el-c">// 설계 검토 · ${cause.week}주 차 「${esc(cause.label)}」의 ${esc(name)} 수지를 다시 확인하세요.</p>` : ''}
          ${verdict ? `<p class="el-c el-dim">// ${esc(verdict)}</p>` : ''}
          <ol class="el-days">${beats.map((b, n) => `<li><span class="el-n">${String(n + 1).padStart(2, '0')}</span><b class="el-day">${esc(b.day)}</b><p>${esc([b.status, b.text].filter(Boolean).join(" · "))}</p></li>`).join('')}</ol>
          <p class="el-c el-end">// 기록 끝<span class="el-caret"></span></p>
        </div>
      </div>
    </div>`;
  root.append(log);
  const logOpen = root.querySelector('#ending-log-open');
  // 선택 지도 (2026-12-02 사용자 요청): 게임 중 '노드 보기'를 여기로 옮겼다. 고른 선택들이 서로 준 영향을 전개도로 (src/fieldNotes.js)
  const notes = window.fieldNotes, mapBox = log.querySelector('.el-map'), logBody = log.querySelector('.el-body'), win = log.querySelector('.el-win');
  const tabs = [...log.querySelectorAll('.el-tab')];
  if (!notes?.hasData()) log.querySelector('.el-tabs').hidden = true;   // 기록이 없으면 (개발용으로 바로 띄운 엔딩 등) 탭 없이 기록만
  const showTab = name => {
    tabs.forEach(tab => { const on = tab.dataset.tab === name; tab.classList.toggle('on', on); tab.setAttribute('aria-selected', String(on)); });
    const map = name === 'map';
    mapBox.hidden = !map; logBody.hidden = map; win.classList.toggle('el-wide', map);
    if (map) notes?.mount(mapBox); else notes?.unmount();
  };
  tabs.forEach(tab => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
  const closeLog = () => { notes?.unmount(); log.hidden = true; logOpen.focus({ preventScroll: true }); };
  logOpen.addEventListener('click', () => { log.hidden = false; showTab('log'); countUp(log, 0); log.querySelector('.el-close').focus(); });
  log.querySelector('.el-close').addEventListener('click', closeLog);
  log.addEventListener('click', event => { if (event.target === log) closeLog(); });
  log.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeLog(); } });
  document.body.append(root);
  // 다시 하기: 같은 행성을 접속 화면 없이 1주차부터 (이름은 이어 쓴다). 우주로 돌아가기: 접속 화면(우주)부터 새로
  root.querySelector('#ending-restart').addEventListener('click', () => {
    try { if (window.prologue) sessionStorage.setItem('tidelocked.prologue', JSON.stringify(window.prologue)); } catch { /* 이름 없이 */ }
    const params = new URLSearchParams(restartQuery);
    params.set('prologue', '0');
    location.href = location.pathname + '?' + params;
  });
  root.querySelector('#ending-space').addEventListener('click', () => { location.href = location.pathname; });
  root.querySelector('#ending-share').addEventListener('click', event => shareCard(event.currentTarget, { code, final, values: story.report.values, lowest }));
  // 인스타 공동 계정에 올리기 (2026-12-12 사용자 요청): 체크박스로 동의한 사람만, 단추를 누르면 바로 올린다. 주소가 없으면 상자를 숨긴다
  const insta = root.querySelector('.ending-insta'), instaOk = insta.querySelector('#ending-insta-ok'), instaBtn = insta.querySelector('#ending-insta-post');
  instaConfig().then(c => {
    if (!c?.endpoint) return;
    insta.querySelector('.ei-hint').textContent = `@${c.account} 에서 확인할 수 있어요!`;
    insta.hidden = false;
  });
  instaOk.addEventListener('change', () => { if (!instaBtn.dataset.done) instaBtn.disabled = !instaOk.checked; });
  instaBtn.addEventListener('click', async () => {
    if (!instaOk.checked) return;
    instaBtn.disabled = true; instaOk.disabled = true; instaBtn.textContent = '올리는 중…';
    try {
      // 인스타 카드에는 게임 주소 대신 접속 화면의 연구원 이름을 넣는다 (2026-12-13 사용자 요청: 주소는 안 떠도 된다)
      const nick = nickname().trim().slice(0, 10);
      const blob = await makeCard({ code, final, values: story.report.values, lowest }, { researcher: nick, url: '' });
      if (!blob) throw new Error('card');
      const { permalink } = await postToInsta(blob, { n: endingInfo(code).n, name: endingInfo(code).name, title: final.title, planet: PLANET.name ?? 'Teegarden', nick });
      instaBtn.dataset.done = '1';
      if (permalink) {
        const link = document.createElement('a');
        link.className = 'ending-space'; link.href = permalink; link.target = '_blank'; link.rel = 'noopener';
        link.textContent = '인스타에서 보기 ▸';
        instaBtn.replaceWith(link);
      } else instaBtn.textContent = '올렸어요';
    } catch (error) {
      instaOk.disabled = false; instaBtn.disabled = false;
      instaBtn.textContent = error?.message === 'daily-limit' ? '오늘은 더 올릴 수 없어요' : '올리지 못했어요 · 다시 올리기';
    }
  });
  // 엔딩 아카이브 (2026-12-06 사용자 요청): 이번 판 기록을 공개 아카이브(우주의 결과 카드 은하)에 남긴다. 주소가 없으면 단추를 숨긴다
  const archiveBtn = root.querySelector('#ending-archive');
  archiveConfig().then(c => { if (c?.endpoint) archiveBtn.hidden = false; });
  archiveBtn.addEventListener('click', async () => {
    archiveBtn.disabled = true; archiveBtn.textContent = '기록 보내는 중…';
    try {
      const id = await sendToArchive({ selection, j });
      const link = document.createElement('a');
      link.className = 'ending-space ending-archive'; link.href = './archive/#' + id; link.target = '_blank'; link.rel = 'noopener';
      link.textContent = '아카이브에서 내 카드 보기 ▸';
      archiveBtn.replaceWith(link);
    } catch {
      archiveBtn.disabled = false; archiveBtn.textContent = '보내지 못했어요 · 다시 보내기';
    }
  });
  // 글이 다 뜨고 약 5초 뒤 단추가 나타난다
  const actions = root.querySelector('.ending-actions');
  setTimeout(() => {
    actions.hidden = false;
    actions.querySelector('#ending-restart').focus({ preventScroll: true });
  }, reducedMotion ? 0 : 5000);
}

// 결과 이미지 공유 (2026-12-01 사용자: 사람들끼리 결과를 공유할 수 있게, 사람이 나오게, 단순하게).
// 카드는 src/shareCard.js 가 그린다 (결말 장면 사진 + 결말 · 제목 · 게이지). 휴대폰은 공유 창(카톡 · 인스타 등), 공유 창이 없으면 PNG 로 내려받는다
// 카드에 짚어 줄 한 가지 (2026-12-13 사용자: 결말 카드가 다 비슷해 보인다): 1~4 는 원인이 된 선지. 5 는 한 줄 글에 기댄 것이 이미 있어 넣지 않는다
function cardFocus(code) {
  const cause = story?.cause;
  if (code === 'E5' || !cause) return null;
  return { icon: ICONS[iconOf(cause.id)], text: `원인 · ${cause.week}주차 「${cause.label}」` };
}
// 원인이 된 선지의 건물을 가까이서 찍은 사진 (2026-12-13 사용자: 기지에서 가장 특징이던 곳을 확대). 결말 5 · 원인이 없으면 지금 장면
// 게이지가 바닥난 결말(1 · 3)은 그 게이지를 만들고 담는 건물을 찍는다 (2026-12-13 사용자: 3 이 전력 고갈 느낌이 안 든다).
// 앞에 있는 단계부터 고른 선지에 건물이 있으면 그것 (b · c 행성 단계 이름을 함께 적는다)
const EMPTY_SHOT = { power: ['storage', 'power'], water: ['keep', 'share', 'source'], food: ['balance', 'farm', 'crop'], air: ['oxygen'] };
// 사진 속 대원 (2026-12-13 사용자: 사람을 활용해 더 재밌게). 건물 앞(카메라 쪽)에 결말마다 다른 장면을 세운다. 게임 속 대원과는 상관없는 임시 대원이다.
//  f: 건물 앞쪽으로 얼마나 (건물 반지름에 더함) · s: 옆으로 · face: 'cam' 카메라를 봄 · 'bldg' 건물을 봄 · 'go' 카메라 쪽 오른편으로 걸어 나감 (왼쪽 아래는 '0%' 표시 자리) · 숫자면 그만큼 돈 방향
const PHOTO_CREW = {
  // 1 생존 실패: 한 사람이 쓰러지고, 곁에서 무릎 꿇고 살핀다. 뒤에서 한 사람이 주저앉아 있다
  E1: [{ f: 0.5, s: 0.5, clip: 'Death01', t: 0.98, tone: 'down', face: 'cam' }, { f: 0.45, s: 0.92, clip: 'Fixing_Kneeling', t: 0.3, tone: 'tired', face: -1.9 },
       { f: 0.1, s: 1.5, clip: 'Crouch_Idle_Loop', t: 0.5, tone: 'tired', face: 'cam' }],
  // 2 수용 준비 미달 (2026-12-13 사용자: 뭘 보여 주는지 모르겠다): 비어 있는 집 앞에서 선발대 셋만 집을 바라본다. 한 사람은 장치를 만진다(이주선과 교신).
  //   이주민은 궤도에서 내려오지 못하므로 땅에는 세우지 않는다. 무엇이 모자란지는 카드 위 '물 32 / 40' 표시가 알려 준다
  E2: [{ f: 0.35, s: 0.55, clip: 'Interact', t: 0.45, tone: 'ok', face: 'bldg' }, { f: 0.7, s: 1.05, clip: 'Idle_Loop', t: 0.3, tone: 'tired', face: 'bldg' },
       { f: 0.75, s: 1.5, clip: 'Idle_Loop', t: 0.7, tone: 'tired', face: 'bldg' }],
  // 3 시한부 정착: 짐을 진 듯 줄지어 떠나고, 한 사람만 건물을 돌아본다
  E3: [{ f: 0.3, s: 0.1, clip: 'Interact', t: 0.35, tone: 'ok', face: 'bldg' }, { f: 0.55, s: 0.7, clip: 'Walk_Loop', t: 0.1, tone: 'tired', face: 'go' },
       { f: 0.8, s: 1.2, clip: 'Walk_Loop', t: 0.45, tone: 'tired', face: 'go' }, { f: 1.05, s: 1.7, clip: 'Walk_Loop', t: 0.75, tone: 'tired', face: 'go' }],
  // 4 취약한 정착: 두 사람이 무릎 꿇고 고치고, 한 사람은 장치를 만지고, 한 사람은 지쳐 쉰다
  E4: [{ f: 0.15, s: -0.35, clip: 'Fixing_Kneeling', t: 0.2, tone: 'ok', face: 'bldg' }, { f: 0.15, s: 0.35, clip: 'Fixing_Kneeling', t: 0.65, tone: 'tired', face: 'bldg' },
       { f: 0.2, s: 0.9, clip: 'Interact', t: 0.5, tone: 'ok', face: 'bldg' }, { f: 0.8, s: -0.9, clip: 'Crouch_Idle_Loop', t: 0.3, tone: 'tired', face: 'cam' }],
  // 5 안정적 이주: 집 앞에서 단체 사진
  E5: [-1.2, -0.6, 0, 0.6, 1.2].map((s, i) => ({ f: 0.5, s, clip: i % 2 ? 'Idle_Talking_Loop' : 'Idle_Loop', t: 0.15 * i, tone: 'ok', face: 'cam' }))
    .concat([-0.9, -0.3, 0.3, 0.9].map((s, i) => ({ f: 0.15, s, clip: 'Idle_Loop', t: 0.3 + 0.1 * i, tone: 'ok', face: 'cam' }))),
};
function crewStage(code) {
  const list = PHOTO_CREW[code], crew = window.people?.photoCrew;
  if (!list || !crew) return null;
  return ({ center: [cx, cz], toward: [tx, tz], radius }) => {
    const sx = tz, sz = -tx, unit = Math.max(0.6, Math.min(1.4, radius * 0.35));   // 건물이 크면 사람 사이도 조금 넓게
    const cam = Math.atan2(tx, tz);
    return crew(list.map(p => {
      const x = cx + tx * (radius * 0.85 + p.f * unit) + sx * p.s * unit, z = cz + tz * (radius * 0.85 + p.f * unit) + sz * p.s * unit;
      const heading = p.face === 'cam' ? cam : p.face === 'bldg' ? cam + Math.PI : p.face === 'go' ? Math.atan2(tx + sx * 0.9, tz + sz * 0.9) : cam + p.face;
      return { x, z, heading, clip: p.clip, t: p.t, tone: p.tone };
    }));
  };
}
function causePhoto(code) {
  const cause = story?.cause, selection = story?.selection, shot = window.terrainEnding?.shotOf, stage = crewStage(code);
  if (!shot) return null;
  if ((code === 'E1' || code === 'E3') && selection) {
    for (const stepId of EMPTY_SHOT[story.key] ?? []) {
      if (!selection[stepId]) continue;
      const photo = shot(targetLayers(stepId, selection), stage);
      if (photo) return photo;
    }
  }
  if (code === 'E5' || code === 'E2' || !cause) return shot(['module'], stage) ?? shot([]) ?? null;   // 5: 집 앞 단체 사진 · 2: 비어 있는 집
  const step = WEEKS.flatMap(w => w.steps).find(s => s.choices?.some(c => c.id === cause.id));
  if (!step || !selection) return null;
  return shot(targetLayers(step.id, selection), stage) ?? null;
}
function makeCard(r, { url = location.host + location.pathname, researcher = '' } = {}) {
  return drawCard({ photo: causePhoto(r.code),
    planetName: PLANET.name ?? 'Teegarden', code: endingInfo(r.code), title: r.final.title, line: r.final.line,
    values: r.values, labels: GAUGE_LABELS, keys: GAUGE_KEYS, lowest: r.lowest, url, researcher, focus: cardFocus(r.code), empty: r.code === 'E1' || r.code === 'E3' ? story?.key : null,
    short: r.code === 'E2' && story?.j ? { key: story.key, value: Math.max(0, Math.round(story.j.M)), need: ACCEPT } : null,
  });
}
async function shareCard(button, r) {
  const old = button.textContent;
  button.textContent = '이미지 만드는 중…'; button.disabled = true;
  const blob = await makeCard(r);
  button.disabled = false; button.textContent = old;
  if (!blob) return;
  const file = new File([blob], `teegarden-ending-${r.code === 'EX' ? 'x' : ENDINGS[r.code].n}.png`, { type: 'image/png' });
  const words = `${endingInfo(r.code).name} — ${r.final.title}`;
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: words, text: `${words} · ${location.origin + location.pathname}` }); return; }
  } catch (error) { if (error?.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  button.textContent = '이미지를 저장했어요'; setTimeout(() => { button.textContent = old; }, 2400);
}

// 기록 남기기 (2026-12-09): 결과 카드를 팀 인스타그램에 올린다 (src/instaPost.js → 구글 Apps Script → 인스타 API).
// 실수로 올라가지 않게 두 번 누르게 한다: 처음 누르면 안내, 한 번 더 누르면 업로드. 한 판에 한 번만 올릴 수 있다.
function cardInfo(r) {
  return {
    planetName: PLANET.name ?? 'Teegarden', code: endingInfo(r.code), title: r.final.title, line: r.final.line,
    values: r.values, labels: GAUGE_LABELS, keys: GAUGE_KEYS, lowest: r.lowest, url: location.host + location.pathname,
  };
}

// 5주차 마지막 단계(입주) 결정 버튼: 고른 입주 방식과 게이지를 읽고, 게이지가 다시 그려진 뒤 엔딩을 띄운다
document.addEventListener('click', (event) => {
  if (!event.target.closest('.hb-decide')) return;
  const node = document.querySelector('.hb-node.s-chosen[data-step="arrive"]');
  if (!node) return;
  const move = node.dataset.id;
  // 2026-12-06: 마지막 결정 뒤에 돌발 사건이 잡혀 있으면, 그 사건을 끝까지 진행하고 결과가 게이지에 들어간 뒤에 엔딩을 띄운다
  setTimeout(async () => {
    await window.gameEvents?.settled?.();
    setTimeout(() => { if (document.getElementById('fail')?.hidden !== false && !shown) showEnding({ move, start: readGauges() }); }, 600); // 게이지가 다시 그려질 틈
  }, 1800);
}, true);
// 결말 1 생존 실패: 준비 중 게이지가 0 이 되어 게임의 '기지 운영 실패' 창이 뜨면, 그 창 대신 엔딩을 튼다
const failBox = document.getElementById('fail');
if (failBox) new MutationObserver(() => {
  if (failBox.hidden || shown) return;
  const start = readGauges(), key = GAUGE_KEYS.reduce((a, b) => start[a] <= start[b] ? a : b);
  const week = [...document.querySelectorAll('.p-left .tabs .tab')].slice(1).filter(t => !t.hidden).length || 1;
  showEnding({ start, failed: { key, week } });
}).observe(failBox, { attributes: true, attributeFilter: ['hidden'] });
// 개발용: window.ending.show({ move: 'M2', start: { air: 60, water: 20, food: 50, power: 40 } }), window.ending.story({ selection, start })
window.ending = { show: showEnding, story: buildStory, hiddenStory: buildHiddenStory, selection: readSelection, photo: (code, ids) => window.terrainEnding?.shotOf?.(ids, crewStage(code)) }; // selection: 엔딩 미리보기(src/ending-preview.js)가 판정에 쓴다 · photo: 확인용 (콘솔에서 결말 카드 사진만 찍어 본다)
