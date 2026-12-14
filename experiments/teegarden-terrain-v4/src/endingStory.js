// 화면과 분리해 실제 판정, 날짜, 인원, 문장을 함께 검증한다.
import { WEEKS } from './choices.js';
import { effectsFor, GAUGE_KEYS, GAUGE_LABELS } from './gauges.js';
import { judge, strategy, SHOCK } from './endingJudge.js';
import { PLANET } from './planets/index.js';

const STORY = PLANET.story, HIDDEN = STORY.hidden;
const DEFAULT_MOVE = PLANET.id === 'c' ? 'full' : 'M1';
const { leaveScene: SCENE, leaveMove: MOVE } = STORY; // 철수 장면 글
// 숫자형 미리보기와 이전 호출자의 입주 코드도 현재 행성의 선택지로 해석한다.
function arrivalMode(requested, selected) {
  if (Object.hasOwn(STORY.arrive, requested)) return requested;
  if (Object.hasOwn(STORY.arrive, selected)) return selected;
  return DEFAULT_MOVE;
}
const ARRIVALS = { M1: 14, M2: 7, full: 14, elite: 8 };
// 받침에 맞는 조사: 괄호 등 한글이 아닌 끝 글자는 건너뛰고 마지막 한글 글자로 정한다
function particle(word, yes, no) {
  const last = [...String(word)].reverse().find(ch => ch >= '가' && ch <= '힣');
  return word + (last && (last.charCodeAt(0) - 0xAC00) % 28 ? yes : no);
}
// {g} {g이} {g은} {g을} {g였} {name}{이} 같은 자리를 채운다
const PAIRS = { 이: ['이', '가'], 은: ['은', '는'], 을: ['을', '를'], 였: ['이었', '였'] };
function fill(text, values) {
  return String(text ?? '')
    .replace(/\{(\w+)\}\{(이|은|을|였)\}/g, (_, k, p) => particle(values[k] ?? '', ...PAIRS[p]))
    .replace(/\{(\w+?)(이|은|을|였)\}/g, (_, k, p) => particle(values[k] ?? '', ...PAIRS[p]))
    .replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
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
const dayLabel = d => d === 0 ? '입주 첫날' : d % 7 === 0 ? `입주 ${d / 7}주 차` : `입주 ${d}일째`;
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
export function planStory({ selection, start, ease = 0, failed = null, move: requested }) {
  const move = arrivalMode(requested, selection.arrive);
  if (!failed && selection.arrive !== move) selection = { ...selection, arrive: move };
  const j = judge(selection, start, failed, ease), key = j.key, g = GAUGE_LABELS[key] ?? '물';
  const label = id => choiceOf(id, selection)?.label ?? '';
  const beats = [];
  // 위 시계에 뜰 게이지 4개: 운영 검증 기록(trace)의 d 일째 값 (기록이 없으면 그날 값 그대로). 중심 게이지는 value, 고장 장면은 고장 난 게이지를 덮어쓴다
  const add = (day, value, parts, cue, d = null, over = {}) => {
    const text = parts.filter(Boolean).map(t => fill(t, { g, value: start[key] })).join(' ');
    const trace = j.H?.trace && d != null ? j.H.trace : null;
    const values = Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(trace ? valueAt(trace, k, d) : start[k]))]));
    Object.assign(values, over, { [key]: Math.max(0, Math.round(value)) });
    if (text) beats.push({ text, cue, day, elapsed: d, arrivals: cue === 'arrive' ? ARRIVALS[move] : 0, value: values[key], values });
  };
  const steady = selection.oxygen && selection.crop ? fill(STORY.steady, { oxygen: `「${label('oxygen')}」`, crop: `「${label('crop')}」` }) : null;
  const sym = symptomText(key, selection, g);
  // 입주 첫날의 고장 시험 결과를 그대로 재생한다. 음수는 화면에 0으로 표시한다.
  const test = j.B?.worst, tg = test ? GAUGE_LABELS[test.low] : '';
  const bmin = test ? Math.max(0, test.min) : 0;
  const testValues = { g, value: start[key], end: Math.max(0, Math.round(j.H?.trace?.at(-1)?.[key] ?? 0)), test: test?.name ?? '', tg, bmin, threshold: SHOCK, strategy: strategy(selection), week: j.week };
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
    add(dayLabel(days[3]), at(3), [STORY.ration[key], detail?.[1]], 'ration', days[3]);
    add(dayLabel(days[4]), at(4), [STORY.crisis[key], STORY.crisis[selection.pool]], 'crisis', days[4]);
    add(dayLabel(days[5]), 0, [STORY.end.lead, STORY.end[selection.fix], STORY.end.call], 'end', days[5]);
    const text = move === 'M2' && j.week <= 2 ? MOVE.early : MOVE[move] ?? MOVE.M1;
    final = { tag: `ORI · 입주 후 ${j.week}주 · 철수`, title: fill(STORY.final.E3.title, { g }), line: `${SCENE[key]} ${text.line}`, cost: text.cost };
  } else {   // E4 취약한 정착 · E5 안정적 이주: 4주를 버틴다. 입주 첫날 고장 대응을 보여 준다
    const trace = j.H.trace, at = d => valueAt(trace, key, d), E = STORY[j.code];
    const shocked = Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, test.S[k])]));
    add(dayLabel(0), start[key], [STORY.arrive[move], STORY.place[selection.module]], 'arrive', 0);
    const fragile = test.min < SHOCK;
    add('입주 첫날', shocked[key], [incident.open], fragile ? 'shock' : 'shockSmall', 0, shocked);
    Object.assign(beats.at(-1), { focus: test.low, status: test.name, value: bmin });
    add('몇 시간 뒤', shocked[key], [j.code === 'E5' ? E.shock : incident.restore], 'restore', 0, shocked);
    beats.at(-1).status = '복구 완료';
    add(dayLabel(3), at(3), [steady], 'calm', 3);
    if (j.code === 'E4') {
      const low = j.weakBy !== 'test';
      add(dayLabel(14), at(14), [fill(low ? E.weekLow : E.weekTest, testValues), low && sym.parts[1]], 'symptom', 14);
      add(dayLabel(21), at(21), [fill(low ? E.rationLow : E.rationTest, testValues)], low ? 'strain' : 'calm', 21);
      add(dayLabel(28), at(28), [fill(low ? E.endLow : E.endTest, testValues)], 'hold', 28);
      final = { tag: 'ORI · 입주 후 4주 · 정착 유지', title: STORY.final.E4.title[j.weakBy], line: fill(STORY.final.E4.line[j.weakBy], testValues), cost: STORY.final.E4.cost };
    } else {
      add(dayLabel(14), at(14), [fill(E.week, testValues)], 'calm', 14);
      add(dayLabel(21), at(21), [E.drill], 'calm', 21);
      add(dayLabel(28), at(28), [E.harvest[selection.crop], move === 'M2' && E.M2, E.end], 'thrive', 28);
      final = { tag: 'ORI · 입주 후 4주 · 정착 완료', title: STORY.final.E5.title, line: fill(STORY.final.E5.line, testValues), cost: STORY.final.E5.cost };
    }
  }
  // 2주 운영을 마치고도 여력이 있어야 다음 팀이 내린다. 14일째 고갈은 철수가 먼저다.
  if (move === 'M2' && j.H && j.code !== 'E2' && (j.H.ok || j.week > 2)) {
    const idx = beats.findIndex(b => b.elapsed >= 14);
    add(dayLabel(14), valueAt(j.H.trace, key, 14), [STORY.ration.M2], 'landing', 14);
    const landing = beats.pop();
    landing.arrivals = ARRIVALS.M2;
    beats.splice(idx, 0, landing);
  }
  // 이번 판 기록: 마지막 게이지 값과 버틴 날
  const lastTrace = j.H?.trace?.[j.H.trace.length - 1];
  const values = failed ? { ...start, [key]: 0 } : (j.code === 'E3' || j.code === 'E4' || j.code === 'E5') && lastTrace ? lastTrace : start;
  const span = { E1: `준비 ${j.week}주차`, E2: '착륙 보류', E3: `${(j.week ?? 4) * 7}일`, E4: '28일', E5: '28일' }[j.code];
  const report = { values: Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(values[k] ?? 0))])), span };
  return { j, code: j.code, key, beats, incident, cause: sym.cause, final, report };
}

/** 히든 결말 이야기 (planets/<행성>/ending-story.json hidden). 게이지는 입주 날 값에서 한 번도 움직이지 않는다 (아무것도 쓰지 않은 것처럼) */
export function buildHiddenStory({ selection, start, move: requested }) {
  const move = arrivalMode(requested, selection.arrive);
  const key = GAUGE_KEYS.reduce((a, b) => start[a] <= start[b] ? a : b);
  const values = Object.fromEntries(GAUGE_KEYS.map(k => [k, Math.max(0, Math.round(start[k] ?? 0))]));
  const beats = HIDDEN.beats.map(beat => {
    return { arrivals: beat.cue === 'arrive' ? ARRIVALS[move] : 0, day: beat.day, cue: beat.cue, text: fill(beat.text, { arrive: STORY.arrive[move] ?? '' }), value: values[key], values };
  });
  if (move === 'M2') {
    const idx = beats.findIndex(b => b.cue === 'hx-stars');
    beats.splice(idx, 0, { day: dayLabel(14), cue: 'landing', arrivals: ARRIVALS.M2, text: STORY.ration.M2, value: values[key], values });
  }
  return { j: { code: 'EX', key }, code: 'EX', key, beats, cause: null, final: { ...HIDDEN.final }, report: { values, span: '∞' } };
}
