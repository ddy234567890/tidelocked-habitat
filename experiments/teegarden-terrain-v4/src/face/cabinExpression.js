// 행성 B·C 실내의 체감 연출. 게임용 상대 강도이며 신체 판정·자원 수지에는 쓰지 않는다.
// 반응은 짧게 강조한 뒤 약한 지속 표정으로 돌아간다. 외부 우주복은 기존 엔진이 담당한다.
const unit = x => Math.min(1, Math.max(0, x));
export function cabinSignals(env, stats) {
  const temp = stats ? 22 + (stats.tempC ?? 0) : env.tempC;
  const met = stats ? 1.5 + (stats.activityMET ?? 0) : env.activityMET;
  return {
    cold: unit((20 - temp) / 11),
    heat: unit((temp - 22) / 7),
    effort: unit((met - 1.5) / 2.6),
  };
}

export function createCabinExpression() {
  let who = null, prev, start = 0;
  const values = { cold: 0, heat: 0, effort: 0 };
  return (person, out, t, dt) => {
    if (person !== who) {
      who = person;
      prev = null;
      for (const key in values) values[key] = 0;
    }
    const active = person?.place === 'home' && person.env && person.status === 'ok';
    const next = active ? cabinSignals(person.env, person.wear?.history?.at(-1)?.stats) : null;
    if (next && (!prev || Object.keys(values).some(k => next[k] !== prev[k]))) start = t;
    prev = next;
    const response = person?.wear?.response ?? 1;
    const accent = .68 + .32 * Math.exp(-(t - start) / 2);
    for (const key in values) {
      const target = next ? next[key] * accent : 0;
      values[key] += (target - values[key]) * (1 - Math.exp(-dt / response / (target > values[key] ? .26 : .72)));
    }
    if (!person || person.status !== 'ok') return;
    const { cold, heat } = values;
    const effort = values.effort * (1.55 - .55 * values.effort);
    const pressure = active ? (person.state?.sev.pressure ?? 0) : 0;
    const add = (key, x) => { out.weights[key] = (out.weights[key] ?? 0) + x; };
    for (const side of ['Left','Right']) {
      const ear = side === 'Left' ? pressure : pressure * .35;
      add('eyeBlink' + side, .47 * ear);
      add('eyeSquint' + side, .54 * cold + .22 * heat + .34 * ear);
      add('cheekSquint' + side, .25 * cold + .17 * ear);
      add('noseSneer' + side, .16 * cold + .22 * ear);
      add('browDown' + side, .41 * cold);
      add('mouthPress' + side, .62 * cold * (1 - effort));
      add('mouthStretch' + side, .27 * effort);
    }
    add('browInnerUp', .36 * effort + .24 * heat + .16 * pressure);
    add('jawOpen', .39 * effort);
    add('nostrilDilate', .33 * effort + .22 * heat);
    out.fx.flush = Math.max(out.fx.flush ?? 0, .68 * heat);
    out.fx.gloss = Math.max(out.fx.gloss ?? 0, .54 * heat);
    add('mouthShrugLower', .26 * cold * (1 - effort));
    out.pitch = (out.pitch ?? 0) + .073 * cold + .052 * effort;
    out.fx.pallor = Math.max(out.fx.pallor ?? 0, .39 * cold);
    out.fx.tired = Math.max(out.fx.tired ?? 0, .35 * effort);
  };
}
