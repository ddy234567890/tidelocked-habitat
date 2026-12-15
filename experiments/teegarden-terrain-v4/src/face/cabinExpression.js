// 행성 C 실내의 체감 연출. 게임용 상대 강도이며 신체 판정·자원 수지에는 쓰지 않는다.
// 반응은 짧게 강조한 뒤 약한 지속 표정으로 돌아간다. 외부 우주복은 기존 엔진이 담당한다.
const unit = x => Math.min(1, Math.max(0, x));
export function cabinSignals(env) {
  return {
    cold: unit((20 - env.tempC) / 11),
    effort: unit((env.activityMET - 1.5) / 2.6),
  };
}

export function createCabinExpression() {
  let who = null, prev, start = 0;
  const values = { cold: 0, effort: 0 };
  return (person, out, t, dt) => {
    if (person !== who) {
      who = person;
      prev = null;
      for (const key in values) values[key] = 0;
    }
    const active = person?.place === 'home' && person.env && person.status === 'ok';
    const next = active ? cabinSignals(person.env) : null;
    if (next && (!prev || Object.keys(values).some(k => next[k] !== prev[k]))) start = t;
    prev = next;
    const response = person?.wear?.response ?? 1;
    const accent = .55 + .45 * Math.exp(-(t - start) / 2);
    for (const key in values) {
      const target = next ? next[key] * accent : 0;
      values[key] += (target - values[key]) * (1 - Math.exp(-dt / response / (target > values[key] ? .26 : .72)));
    }
    if (!person || person.status !== 'ok') return;
    const { cold, effort } = values;
    const pressure = active ? (person.state?.sev.pressure ?? 0) : 0;
    const add = (key, x) => { out.weights[key] = (out.weights[key] ?? 0) + x; };
    for (const side of ['Left','Right']) {
      add('eyeSquint' + side, .36 * cold + .14 * pressure);
      add('browDown' + side, .26 * cold);
      add('mouthPress' + side, .38 * cold * (1 - effort));
      add('mouthStretch' + side, .16 * effort);
    }
    add('browInnerUp', .24 * effort + .18 * pressure);
    add('jawOpen', .23 * effort);
    out.fx.pallor = Math.max(out.fx.pallor ?? 0, .28 * cold);
    out.fx.tired = Math.max(out.fx.tired ?? 0, .35 * effort);
  };
}
