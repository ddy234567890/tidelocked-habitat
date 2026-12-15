import { ALL_STEPS, WEEKS, availableChoices } from './choices.js';
import { GAUGE_KEYS, GAUGE_LABELS, gaugeState } from './gauges.js';
import { judge, ENDINGS, ACCEPT, MARGIN, SHOCK, END_MIN } from './endingJudge.js';

const decided = Object.fromEntries(ALL_STEPS.map(step => [step.id, true]));
const minimum = values => Math.min(...GAUGE_KEYS.map(k => values[k]));

function simulate(selection) {
  const { values, failed } = gaugeState(selection, decided, WEEKS.length);
  const j = judge(selection, values, failed);
  return { values, code: j.code, low: minimum(values), shock: j.B?.B };
}

// 이전 선택이 바뀌면 뒤의 선택이 잠길 수 있으므로 매번 순서대로 확인한다.
function valid(selection) {
  const prefix = {};
  for (const { id } of ALL_STEPS) {
    if (!availableChoices(id, prefix).some(c => c.id === selection[id])) return false;
    prefix[id] = selection[id];
  }
  return true;
}

export function compareChoices(selection) {
  if (!valid(selection)) return null;
  const options = [], prefix = {};
  WEEKS.forEach(({ steps }, week) => {
    for (const { id } of steps) {
      const choices = availableChoices(id, prefix);
      const current = choices.find(c => c.id === selection[id]);
      for (const choice of choices) {
        if (choice === current) continue;
        const next = { ...selection, [id]: choice.id };
        if (!valid(next)) continue;
        options.push({ id, choice: choice.id, label: (week + 1) + '주 · ' + current.label + ' → ' + choice.label, ...simulate(next) });
      }
      prefix[id] = current.id;
    }
  });
  return { baseline: simulate(selection), options };
}

export function previousRun(key, code, values, preview, storage) {
  if (preview || !Object.hasOwn(ENDINGS, code)) return null;
  let previous;
  try {
    storage ??= window.localStorage;
    previous = JSON.parse(storage.getItem(key));
  } catch { /* 저장 제한 또는 손상된 기록 */ }
  try { storage.setItem(key, JSON.stringify({ code, values })); } catch { /* 저장 없이 계속 */ }
  return previous && Object.hasOwn(ENDINGS, previous.code) &&
    GAUGE_KEYS.every(k => Number.isFinite(previous.values?.[k])) ? previous : null;
}

const signed = n => n > 0 ? '+' + n : String(n);

function guidance({ j, code, key }) {
  const name = GAUGE_LABELS[key];
  if (code === 'E1') return '준비 ' + j.week + '주 차에 ' + name + ' 고갈. 그 전에 공급을 늘리거나 소비를 줄여 보세요.';
  if (code === 'E2') return name + ' 잔량 ' + j.M + ' · 착륙에 필요한 ' + ACCEPT + '까지 ' + (ACCEPT - j.M) + ' 부족합니다.';
  if (code === 'E3') return '입주 ' + j.week + '주 만에 ' + name + ' 고갈. 매주 들어오는 양을 늘려 보세요.';
  if (j.weakBy === 'test') return j.B.worst.name + ' 시험에서 ' + name + ' 잔량 ' + Math.max(0, j.B.B) + '. 고장 뒤에도 ' + SHOCK + ' 이상 남도록 대비하세요.';
  if (j.weakBy === 'low') return '입주 당시 ' + name + ' 잔량 ' + j.M + '. 안정적인 출발까지 ' + (MARGIN - j.M) + ' 더 필요합니다.';
  if (j.weakBy === 'end') return '28일 뒤 ' + name + ' 잔량이 안정 기준 ' + END_MIN + ' 미만입니다. 매주 소비량을 줄여 보세요.';
  return '첫 달을 안정적으로 넘겼습니다. 다른 입주 방식으로도 여유를 유지할 수 있을까요?';
}

export function renderAnalysis(panel, story, previous) {
  const { code, selection, j, report, preview } = story;
  const start = code === 'E1' ? report.values : j.H.trace[0];
  const strongest = GAUGE_KEYS.reduce((a, b) => start[a] >= start[b] ? a : b);
  const gap = start[strongest] - minimum(start);
  const style = gap < 10 ? '균형형' : GAUGE_LABELS[strongest] + ' 비축형';
  const line = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    panel.append(node);
    return node;
  };
  line('h3', style + ' · ' + ENDINGS[code].name);
  line('p', guidance(story));
  line('small', (code === 'E1' ? '준비 중단 당시' : '입주 심사 당시') +
    (gap < 10 ? ' 네 자원의 최댓값과 최솟값 차이가 ' + gap + '입니다.'
      : ' ' + GAUGE_LABELS[strongest] + ' 잔량이 ' + start[strongest] + '로 최저치보다 ' + gap + ' 많았습니다.'));
  const rows = line('table', '');
  const trend = ['E3', 'E4', 'E5'].includes(code);
  const header = rows.insertRow();
  for (const label of ['자원', ...(trend ? ['입주일'] : []), '종료', ...(previous ? ['직전 판 대비'] : [])]) {
    const th = document.createElement('th');
    th.textContent = label;
    header.append(th);
  }
  for (const k of GAUGE_KEYS) {
    const row = rows.insertRow();
    if (k === story.key) row.className = 'focus';
    row.insertCell().textContent = GAUGE_LABELS[k];
    if (trend) row.insertCell().textContent = start[k];
    row.insertCell().textContent = report.values[k];
    if (previous) row.insertCell().textContent = signed(report.values[k] - previous.values[k]);
  }
  line('small', preview ? '미리보기 · 기록 미저장' : previous
    ? '직전 판 · ' + ENDINGS[previous.code].name + ' / 같은 행성의 종료 시점끼리 비교합니다.'
    : '다음 판부터 같은 행성의 직전 종료 기록과 비교할 수 있습니다.');

  if (code === 'E1') return;
  line('h3', '선택 하나를 바꾼다면?');
  const example = { ...selection };
  let filled = false;
  if (preview) for (const { id } of ALL_STEPS) {
    if (example[id]) continue;
    example[id] = availableChoices(id, example)[0]?.id;
    filled = true;
  }
  const result = compareChoices(example);
  if (!result?.options.length) {
    line('p', '이후 선택을 유지하며 바꿀 수 있는 항목이 없습니다.');
    return;
  }
  line('small', (filled ? '미리보기의 빈칸은 첫 선택지로 채웠습니다. ' : '') +
    '두 설계 모두 돌발 사건 없이 다시 계산합니다. 실제 결말과 다를 수 있습니다.');
  const select = line('select', '');
  select.setAttribute('aria-label', '비교할 선택');
  for (const item of result.options) select.add(new Option(item.label));
  const output = line('output', '');
  output.setAttribute('aria-live', 'polite');
  const update = () => {
    const a = result.baseline, b = result.options[select.selectedIndex];
    output.textContent = ENDINGS[a.code].name + ' → ' + ENDINGS[b.code].name +
      '\n심사 최저치 ' + a.low + ' → ' + b.low +
      (a.shock != null && b.shock != null ? '\n고장 시험 최저치 ' + Math.max(0, a.shock) + ' → ' + Math.max(0, b.shock) : '') +
      '\n심사 시 변화\n' + GAUGE_KEYS.map(k => GAUGE_LABELS[k] + ' ' + signed(b.values[k] - a.values[k])).join('   ');
  };
  select.addEventListener('change', update);
  update();
}
