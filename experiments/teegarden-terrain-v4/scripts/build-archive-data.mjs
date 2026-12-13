// 엔딩 아카이브(public/archive)가 쓰는 고정 데이터를 만든다.
//   steps.json   : 행성별 선택 단계 · 선지 이름 · 아이콘 (되돌아보기 지도와 카드 그림용)
//   samples.json : 예시 카드. 게임의 실제 선지 · 게이지 · 결말 판정으로 무작위 경로를 돌린 기록
// 다시 만들기: node scripts/build-archive-data.mjs   (선지를 바꾸면 다시 돌린다)
// 행성은 모듈을 불러올 때 정해지므로(src/planets/index.js), 행성마다 따로 node 를 띄워 만든 뒤 합친다.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = new URL('../', import.meta.url);
const N = { b: 220, c: 110 };
const one = process.argv[2];

if (!one) {
  const out = { planets: {}, icons: {} }, samples = {};
  for (const id of ['b', 'c']) {
    const part = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { maxBuffer: 64 << 20 }).toString());
    out.planets[id] = part.planet; Object.assign(out.icons, part.icons); samples[id] = part.samples;
  }
  const dir = fileURLToPath(new URL('public/archive/', here));
  writeFileSync(dir + 'steps.json', JSON.stringify(out));
  writeFileSync(dir + 'samples.json', JSON.stringify(samples));
  console.log('steps.json · samples.json', Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, v.length])));
} else {
  globalThis.startParams = '?planet=' + one;
  const SRC = new URL('src/', here).href;
  const { ALL_STEPS, WEEKS, availableChoices, choose } = await import(SRC + 'choices.js');
  const { gaugeState } = await import(SRC + 'gauges.js');
  const { judge } = await import(SRC + 'endingJudge.js');
  const { ICONS, iconOf } = await import(SRC + 'hexIcons.js');
  const { archiveRecord, SHORT } = await import(SRC + 'archiveRecord.js');
  const { PLANET } = await import(SRC + 'planets/index.js');

  const planet = { name: PLANET.name ?? ('Teegarden ' + one),
    steps: WEEKS.flatMap((w, k) => w.steps.map(s => ({ id: s.id, week: k + 1, short: s.boardName ?? SHORT[s.id] ?? s.id, label: s.label,
      choices: Object.fromEntries(s.choices.map(c => [c.id, { label: c.label, icon: iconOf(c.id) }])) }))) };
  const icons = { _: ICONS._ };
  for (const s of planet.steps) for (const c of Object.values(s.choices)) icons[c.icon] = ICONS[c.icon];

  const decided = Object.fromEntries(ALL_STEPS.map(s => [s.id, true]));
  const samples = [];
  for (let n = 0; n < N[one]; n++) {
    let sel = {};
    for (const st of ALL_STEPS) {
      const o = st.id === 'location' ? st.choices : availableChoices(st.id, sel);
      if (o.length) sel = choose(sel, st.id, o[Math.floor(Math.random() * o.length)].id);
    }
    const g = gaugeState(sel, decided, 5), j = judge(sel, g.values, g.failed);
    const { id: _id, nick: _nick, ...rec } = archiveRecord({ selection: sel, j, nick: '' });
    samples.push(rec);
  }
  process.stdout.write(JSON.stringify({ planet, icons, samples }));
}
