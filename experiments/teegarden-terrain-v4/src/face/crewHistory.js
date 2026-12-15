import { WEEKS } from '../choices.js';
import { gaugeState } from '../gauges.js';
const unit = x => Math.max(0, Math.min(1, x));

// 결정한 선지와 사건을 주차별로 복원한다. 미확정 선지, 화면 갱신 횟수, 실제 대기 시간은 누적량에 영향을 주지 않는다.
export function crewHistory(selection, decided, week, events = []) {
  const history = [], picks = {}, done = {}, stats = {};
  for (const { steps } of WEEKS.slice(0, week)) {
    let count = 0;
    for (const step of steps) {
      if (!decided[step.id]) continue;
      const choice = step.choices.find(c => c.id === selection[step.id]);
      if (!choice) continue;
      count++;
      picks[step.id] = choice.id;
      done[step.id] = true;
      for (const [key, delta] of Object.entries(choice.stats ?? {})) stats[key] = (stats[key] ?? 0) + delta;
    }
    if (!count) break;
    const w = history.length + 1;
    const fraction = count / steps.length;
    // 본편처럼 마지막 주는 입주 심사 직전 수치를 쓴다.
    const end = fraction === 1 && w < WEEKS.length ? w + 1 : w;
    const extras = events.filter(e => e.week <= w).map(e => ({ ...e }));
    const { values } = gaugeState(picks, done, end, extras);
    history.push({ fraction, values, stats: { ...stats } });
  }
  return history;
}

// 게임 연출용 피로와 식량 부족의 흔적. 실제 생존 판정에는 돌려보내지 않는다.
export function accumulated(history, fit) {
  let fatigue = 0, hunger = 0;
  const resilience = .55 + .45 * fit;
  const shortage = v => unit((55 - v) / 40);
  for (const { fraction, values, stats } of history) {
    const coldOrHeat = unit((Math.abs(stats.tempC ?? 0) - 2) / 10);
    const work = unit((stats.activityMET ?? 0) / 2);
    const food = shortage(values.food);
    const strain = .24 * coldOrHeat + .3 * work + .24 * shortage(values.air)
      + .21 * shortage(values.water) + .15 * shortage(values.power) + .22 * food;
    const rest = unit(1 - strain * 3);
    fatigue = unit(fatigue * (1 - fraction * (.06 + .33 * rest * resilience))
      + fraction * (.045 + .45 * strain) / resilience);
    hunger = unit(hunger * (1 - fraction * .36 * (1 - food)) + fraction * food * .32 / resilience);
  }
  return { fatigue, hunger };
}

// 기존 대원별 난수 위상을 재사용한다. 게임 난수 순서가 바뀌지 않는다.
export function createWear(phase) {
  return { fatigue: 0, hunger: 0, response: .55 + .95 * (.5 + .5 * Math.sin(phase * 2.37)) };
}
export function updateWear(person, history, dt) {
  const wear = person.wear;
  if (wear.history !== history) {
    wear.history = history;
    wear.target = accumulated(history, person.fit);
  }
  for (const key of ['fatigue', 'hunger']) {
    const delta = wear.target[key] - wear[key];
    const tau = (delta > 0 ? .72 : 1.5) * wear.response;
    wear[key] += delta * (1 - Math.exp(-dt / tau));
  }
}

export function applyWear(person, out) {
  if (!person?.wear || person.status === 'down') return;
  const { fatigue, hunger } = person.wear;
  const add = (key, amount) => { out.weights[key] = unit((out.weights[key] ?? 0) + amount); };
  for (const side of ['Left', 'Right']) {
    add('eyeBlink' + side, .23 * fatigue);
    add('mouthFrown' + side, .14 * fatigue + .16 * hunger);
    add('mouthPress' + side, .14 * hunger);
  }
  add('browInnerUp', .23 * fatigue);
  add('shapeCheekHollow', .48 * hunger);
  out.pitch += .105 * fatigue;
  out.fx.tired = Math.max(out.fx.tired ?? 0, fatigue);
  out.fx.pallor = Math.max(out.fx.pallor ?? 0, .24 * fatigue + .24 * hunger);
}
