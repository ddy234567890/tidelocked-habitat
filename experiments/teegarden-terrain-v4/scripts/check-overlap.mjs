// 에셋 겹침 점검: 실제 배치 코드(placement.js)를 화면 없이 돌려, 선택 조합마다 놓인 모델의 삼각형이 서로 파고드는지 잰다.
// 실행: node scripts/check-overlap.mjs b|c [조합 수=300] [check]   (check 면 겹침이 있을 때 실패로 끝난다)
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [planet = 'b', count = '300', mode = ''] = process.argv.slice(2);
globalThis.startParams = '?planet=' + planet;
registerHooks({
  load(url, context, next) {
    if (url.endsWith('.glb')) return { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify('data:;base64,' + readFileSync(fileURLToPath(url)).toString('base64')) };
    if (!url.endsWith('/src/placement.js')) return next(url, context);
    // 점 뿌리기는 점검에 필요 없고 느리다 → 건너뛰고, 대신 부품마다 놓인 삼각형을 받아 적는다
    const swap = (text, from, to) => { if (!text.includes(from)) throw new Error('placement.js 가 바뀌었어요: ' + from); return text.replace(from, to); };
    let source = readFileSync(fileURLToPath(url), 'utf8');
    source = swap(source, 'chunks.push(sampleEdges(root, matrix, spacing, random));', 'chunks.push({ positions: new Float32Array(3), colors: new Float32Array(3) });');
    source = swap(source, 'for (const v of collectFaces(root, matrix)) faces.push(v);', 'globalThis.placedParts.push({ asset: part.asset ?? "box", faces: collectFaces(root, matrix) });');
    return { format: 'module', shortCircuit: true, source };
  }
});
globalThis.placedParts = [];
const { buildModule, buildOverlay } = await import('../src/placement.js');
const { ALL_STEPS, availableChoices, choose, resolve, choiceData, floorAt, surfaceSpot, siteLetter } = await import('../src/choices.js');
const { mulberry32 } = await import('../src/terrain.js');
const { waterSources } = await import('../src/flows.js');

const EPS = 0.02; // 이보다 얕게 닿은 것(맞닿은 바닥·벽)은 겹침으로 치지 않는다
const boxOf = f => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < f.length; i++) { const k = i % 3; b[k] = Math.min(b[k], f[i]); b[k + 3] = Math.max(b[k + 3], f[i]); } return b; };
const meet = (a, b, e = 0) => [0, 1, 2].every(k => a[k] + e < b[k + 3] && b[k] + e < a[k + 3]);
/** 선분(p→q)이 삼각형(f 의 i 번째부터)을 뚫는 자리. 없으면 null */
function pierce(p, q, f, i) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], e1 = [f[i + 3] - f[i], f[i + 4] - f[i + 1], f[i + 5] - f[i + 2]], e2 = [f[i + 6] - f[i], f[i + 7] - f[i + 1], f[i + 8] - f[i + 2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-10) return null;
  const s = [p[0] - f[i], p[1] - f[i + 1], p[2] - f[i + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
  if (u < 0 || u > 1) return null;
  const c = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / det;
  if (v < 0 || u + v > 1) return null;
  const t = (e2[0] * c[0] + e2[1] * c[1] + e2[2] * c[2]) / det;
  return t > 0 && t < 1 ? p.map((x, k) => x + d[k] * t) : null;
}
/** 두 부품이 뚫고 만나는 선의 크기(상자 대각선). 안 만나면 0, 한쪽이 다른 쪽 상자에 통째로 들어가면 'in' */
function cross(A, B) {
  if (!meet(A.box, B.box, EPS)) return 0;
  const hits = [];
  for (const [a, b] of [[A, B], [B, A]]) {
    const near = [];
    for (let i = 0; i < b.faces.length; i += 9) if (meet(boxOf(b.faces.slice(i, i + 9)), a.box)) near.push(i);
    for (let i = 0; i < a.faces.length; i += 9) for (let k = 0; k < 3; k++) {
      const p = a.faces.slice(i + k * 3, i + k * 3 + 3), q = a.faces.slice(i + ((k + 1) % 3) * 3, i + ((k + 1) % 3) * 3 + 3);
      if (!meet([0, 1, 2].map(j => Math.min(p[j], q[j])).concat([0, 1, 2].map(j => Math.max(p[j], q[j]))), b.box)) continue;
      for (const j of near) { const h = pierce(p, q, b.faces, j); if (h) hits.push(...h); }
    }
  }
  // 같은 바닥에 나란히 놓여 바닥면만 맞닿은 것(온실 바닥 위 작물)은 겹침이 아니다
  const flat = hits.length && (b => b[4] - b[1] < EPS && [A.box[1], B.box[1]].some(y => Math.abs(y - b[1]) < EPS))(boxOf(hits));
  if (flat) return 'in';
  if (hits.length) { const b = boxOf(hits); return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]); }
  const inside = (a, b) => [0, 1, 2].every(k => a[k] >= b[k] - EPS && a[k + 3] <= b[k + 3] + EPS);
  return inside(A.box, B.box) || inside(B.box, A.box) ? 'in' : 0;
}
const take = () => globalThis.placedParts.splice(0).map(p => ({ ...p, box: boxOf(p.faces) }));
const layerOf = (id, data, parts) => ({ id, data, parts });
const worst = new Map(), inner = new Map(), ground = new Map();
const note = (map, key, size, where) => { const old = map.get(key) ?? { n: 0, size: 0 }; old.n++; const v = size === 'in' ? 99 : size; if (v > old.size) Object.assign(old, { size: v, where }); map.set(key, old); };

const cache = new Map(); // 앞 선택이 같으면 다시 놓지 않는다
async function play(seed) {
  const random = mulberry32(seed); let selection = {}, layers = [], path = '';
  for (const step of ALL_STEPS) {
    const options = availableChoices(step.id, selection), pick = options[Math.floor(random() * options.length)];
    selection = choose(selection, step.id, pick.id); path += '/' + pick.id;
    if (step.id === 'location') continue;
    const site = Object.keys(choiceData.sites).find(s => siteLetter(s) === selection.location), want = resolve(selection);
    let module = layers.find(l => l.id === 'module');
    if (!module) { const data = await buildModule(site, want.module, 'section'); module = layerOf('module', data, take()); layers = [module]; }
    layers = layers.filter(l => l === module || want.overlays.includes(l.id));
    for (const id of want.overlays) {
      if (layers.some(l => l.id === id)) continue;
      const data = await buildOverlay(site, id, module.data, layers.slice(1).map(l => l.data)), fresh = layerOf(id, data, take());
      fresh.water = waterSources(choiceData.layers.overlay[id], selection.location, data.spots ?? [], module.data.homes, data.shrink ?? 1).sources;
      layers.push(fresh);
    }
  }
  const at = selection.location, mod = selection.module;
  for (let i = 0; i < layers.length; i++) {
    const a = layers[i], name = a.id === 'module' ? 'module:' + mod : a.id;
    for (let j = i + 1; j < layers.length; j++) {
      const b = layers[j], anchor = choiceData.layers.overlay[b.id]?.anchor?.includes(a.id);
      for (const p of a.parts) for (const q of b.parts) { const size = cross(p, q); if (size && !(anchor && size === 'in')) note(worst, `${at} ${name}[${p.asset}] × ${b.id}[${q.asset}]${anchor ? ' (안에 넣은 것)' : ''}`, size, seed); }
    }
    for (let x = 0; x < a.parts.length; x++) for (let y = x + 1; y < a.parts.length; y++) { const size = cross(a.parts[x], a.parts[y]); if (size) note(inner, `${at} ${name}[${a.parts[x].asset}#${x} × ${a.parts[y].asset}#${y}]`, size, seed); }
    for (const w of a.water ?? []) if (['pool', 'ice'].includes(w.type)) for (const b of layers) for (const p of b.parts) {
      if (b === a) continue;
      const dx = Math.max(p.box[0] - w.center[0], 0, w.center[0] - p.box[3]), dz = Math.max(p.box[2] - w.center[2], 0, w.center[2] - p.box[5]), deep = w.r - Math.hypot(dx, dz);
      if (deep > 0.05 && p.box[1] < w.center[1] + 0.5) note(worst, `${at} ${a.id} 물·얼음 × ${b.id === 'module' ? 'module:' + mod : b.id}[${p.asset}]`, deep, seed);
    }
    // 땅: 부품 바닥 높이와 그 아래 지형의 차이 (+ 는 떠 있음, − 는 묻힘)
    const site = Object.keys(choiceData.sites).find(s => siteLetter(s) === at), out = choiceData.layers.overlay[a.id]?.outside?.[at] || a.water && a.id.startsWith('greenhouse') && at === 'B';
    for (const p of a.parts) {
      let hi = -Infinity, lo = Infinity;
      for (const x of [p.box[0], (p.box[0] + p.box[3]) / 2, p.box[3]]) for (const z of [p.box[2], (p.box[2] + p.box[5]) / 2, p.box[5]]) {
        const f = out ? surfaceSpot(site, [x, z])[1] : floorAt(site, x, z); hi = Math.max(hi, f); lo = Math.min(lo, f);
      }
      if (hi - p.box[1] > 0.25) note(ground, `${at} ${name}[${p.asset}] 땅에 묻힘`, hi - p.box[1], seed);
      if (p.box[1] - lo > 0.35 && p.box[1] - hi < 1) note(ground, `${at} ${name}[${p.asset}] 모서리가 뜸`, p.box[1] - lo, seed);
    }
  }
  return path;
}
for (let seed = 1; seed <= Number(count); seed++) await play(seed);
const print = (title, map) => { console.log(`\n== ${title}: ${map.size}`); for (const [key, v] of [...map].sort((a, b) => b[1].n - a[1].n)) console.log(`${String(v.n).padStart(5)}번  ${v.size === 99 ? '통째로' : v.size.toFixed(2)}  ${key}  (씨앗 ${v.where})`); };
print('서로 다른 장치끼리 겹침', worst);
if (mode !== 'check') { print('한 장치 안 부품끼리', inner); print('땅과 어긋남', ground); }
if (mode === 'check' && worst.size) process.exit(1);
console.log(`\nPASS overlap ${planet}: 조합 ${count}개`);
