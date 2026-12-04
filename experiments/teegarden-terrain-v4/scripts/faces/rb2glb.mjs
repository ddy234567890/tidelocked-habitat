// 만드는 법: scripts/faces/README.md (Rocketbox 아바타 → 머리·목 .glb, 2026-12-05)
// Rocketbox *_facial.fbx -> head-and-neck GLB with the 52 ARKit blendshapes (+ nostrilDilate), landmarks and credit.
// usage: node rb2glb.mjs <projectDir> <fbx> <texDir> <outBase> <avatarName>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [proj, fbxFile, texDir, outBase, avatar] = process.argv.slice(2);
const THREE = await import(pathToFileURL(path.join(proj, 'node_modules/three/build/three.module.js')).href);
const { FBXLoader } = await import(pathToFileURL(path.join(proj, 'node_modules/three/examples/jsm/loaders/FBXLoader.js')).href);
class Dummy extends THREE.Loader { load() { return new THREE.Texture(); } }
const mgr = new THREE.LoadingManager(); mgr.addHandler(/.*/, new Dummy());
const buf = fs.readFileSync(fbxFile);
const root = new FBXLoader(mgr).parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
root.updateMatrixWorld(true);
let mesh = null; root.traverse(o => { if (o.isMesh && o.morphTargetDictionary && !mesh) mesh = o; });
const g = mesh.geometry;
if (g.index) throw new Error('indexed fbx geometry not expected');
const mats = [].concat(mesh.material).map(m => m.name);
const SCALE = 0.01;   // cm -> m
const M = mesh.matrixWorld.clone().premultiply(new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE));
const L = new THREE.Matrix3().setFromMatrix4(M), NM = new THREE.Matrix3().getNormalMatrix(M);

// ARKit names: blendShape1.AK_01_BrowDownLeft -> browDownLeft
const dict = mesh.morphTargetDictionary, want = [];
for (const [name, i] of Object.entries(dict)) {
  const m = /AK_\d+_(\w+)$/.exec(name);
  if (m) want.push([m[1][0].toLowerCase() + m[1].slice(1), i]);
  if (/HB_14_NosetrilInflated$/.test(name)) want.push(['nostrilDilate', i]);
}
if (!g.morphTargetsRelative) throw new Error('expected relative morphs');
const n = g.getAttribute('position').count;
const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), v = new THREE.Vector3();
const pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), uv = g.getAttribute('uv');
for (let i = 0; i < n; i++) {
  v.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(P, 3 * i);
  v.fromBufferAttribute(nrm, i).applyMatrix3(NM).normalize().toArray(N, 3 * i);
  UV[2 * i] = uv.getX(i); UV[2 * i + 1] = 1 - uv.getY(i);   // glTF: v down
}
const D = want.map(([name, i]) => {
  const a = g.morphAttributes.position[i], d = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) v.fromBufferAttribute(a, k).applyMatrix3(L).toArray(d, 3 * k);
  return { name, d };
});
const byName = Object.fromEntries(D.map(x => [x.name, x.d]));
const mag = (d, i) => Math.hypot(d[3 * i], d[3 * i + 1], d[3 * i + 2]);
const matOf = new Int32Array(n);
for (const gr of g.groups) for (let i = gr.start; i < gr.start + gr.count; i++) matOf[i] = gr.materialIndex;
const headMat = mats.findIndex(s => /head/i.test(s)), bodyMat = mats.findIndex(s => /body/i.test(s)), opMat = mats.findIndex(s => /opacity/i.test(s));

// ── landmarks (owner's left = +X after checking) ──
function weighted(d, frac, pick = () => true) {
  let mx = 0; for (let i = 0; i < n; i++) if (pick(i)) mx = Math.max(mx, mag(d, i));
  let sx = 0, sy = 0, sz = 0, sw = 0, x0 = Infinity, x1 = -Infinity, dy = 0; const idx = [];
  for (let i = 0; i < n; i++) { if (!pick(i)) continue; const m = mag(d, i); if (m < frac * mx) continue; idx.push(i); sx += P[3 * i] * m; sy += P[3 * i + 1] * m; sz += P[3 * i + 2] * m; dy += d[3 * i + 1] * m; sw += m; x0 = Math.min(x0, P[3 * i]); x1 = Math.max(x1, P[3 * i]); }
  return { x: sx / sw, y: sy / sw, z: sz / sw, dy: dy / sw, x0, x1, idx, mx };
}
const onHead = (i) => matOf[i] === headMat;
const bl = weighted(byName.eyeBlinkLeft, 0.5, onHead), br = weighted(byName.eyeBlinkRight, 0.5, onHead);
const flip = bl.x < br.x;   // owner's left must be +X; if not, the model faces -Z
if (flip) { for (let i = 0; i < n; i++) { P[3 * i] *= -1; P[3 * i + 2] *= -1; N[3 * i] *= -1; N[3 * i + 2] *= -1; } for (const { d } of D) for (let i = 0; i < n; i++) { d[3 * i] *= -1; d[3 * i + 2] *= -1; } }
const eL = weighted(byName.eyeBlinkLeft, 0.5, onHead), eR = weighted(byName.eyeBlinkRight, 0.5, onHead);
const eyeY = (eL.y + eL.dy * 0.5 + eR.y + eR.dy * 0.5) / 2, E = eL.x - eR.x, cx = (eL.x + eR.x) / 2;
const sL = weighted(byName.mouthSmileLeft, 0.8, onHead), sR = weighted(byName.mouthSmileRight, 0.8, onHead);
const frontal = (i) => N[3 * i + 2] > 0.3 && Math.abs(P[3 * i] - cx) < 0.3 * E;
const jaw = byName.jawOpen; let jmx = 0; for (let i = 0; i < n; i++) if (onHead(i)) jmx = Math.max(jmx, mag(jaw, i));
let chinY = Infinity; for (let i = 0; i < n; i++) if (onHead(i) && frontal(i) && mag(jaw, i) > 0.5 * jmx) chinY = Math.min(chinY, P[3 * i + 1]);
const mouthY = (sL.y + sR.y) / 2;
let ni = -1; for (let i = 0; i < n; i++) if (onHead(i) && Math.abs(P[3 * i] - cx) < 0.3 * E && P[3 * i + 1] > mouthY && P[3 * i + 1] < eyeY && (ni < 0 || P[3 * i + 2] > P[3 * ni + 2])) ni = i;
const brow = weighted(byName.browInnerUp, 0.5, onHead);
// recentre: eye midpoint at x=0,y=0; nose tip at z=0
const O = [cx, eyeY, P[3 * ni + 2]];
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[3 * i + k] -= O[k];
const r = (x) => Math.round(x * 1e5) / 1e5;
const lm = {
  nose: [r(P[3 * ni]), r(P[3 * ni + 1]), r(P[3 * ni + 2])],
  eyeL: [r(eL.x - cx), 0], eyeR: [r(eR.x - cx), 0],
  eyeHalf: [r(0.178 * E), r(0.068 * E)],   // average proportions (scanRig estimateLandmarks); only scans use it
  browY: r(brow.y - eyeY), mouth: [r((sL.x + sR.x) / 2 - cx), r(mouthY - eyeY)], mouthHalfW: r((sL.x - sR.x) / 2),
  chinY: r(chinY - eyeY),
};

// ── keep head, hair/lashes and the neck/collar above the cut ──
const CUT = -3.6 * E;   // below the eyes (the panel frames down to about -2.5 E)
const parts = [
  { name: 'Head', mat: headMat, tex: 'head.jpg' },
  { name: 'Body', mat: bodyMat, tex: 'body.jpg' },
  { name: 'Hair', mat: opMat, tex: 'opacity.png', alpha: true },
].filter(p => p.mat >= 0);
for (const part of parts) {
  const map = new Map(), verts = [], idx = [];
  for (let t = 0; t < n; t += 3) {
    if (matOf[t] !== part.mat) continue;
    if (P[3 * t + 1] < CUT || P[3 * (t + 1) + 1] < CUT || P[3 * (t + 2) + 1] < CUT) continue;
    for (let k = t; k < t + 3; k++) {
      const key = [P[3 * k], P[3 * k + 1], P[3 * k + 2], UV[2 * k], UV[2 * k + 1], N[3 * k], N[3 * k + 1], N[3 * k + 2]].map(x => Math.round(x * 1e5)).join(',');
      let j = map.get(key); if (j === undefined) { j = verts.length; map.set(key, j); verts.push(k); }
      idx.push(j);
    }
  }
  part.verts = verts; part.idx = idx;
}
// ── GLB writer ──
const chunks = []; let off = 0; const views = [], accessors = [];
function view(bytes, target) { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } views.push({ buffer: 0, byteOffset: off, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); chunks.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)); off += bytes.byteLength; return views.length - 1; }
function acc(arr, type, comp, count, extra = {}) { accessors.push({ bufferView: view(arr, extra.target), componentType: comp, count, type, ...(extra.minmax ? minmax(arr, type === 'VEC3' ? 3 : 2) : {}) }); delete accessors.at(-1).target; return accessors.length - 1; }
function minmax(a, k) { const mn = Array(k).fill(Infinity), mx = Array(k).fill(-Infinity); for (let i = 0; i < a.length; i += k) for (let j = 0; j < k; j++) { mn[j] = Math.min(mn[j], a[i + j]); mx[j] = Math.max(mx[j], a[i + j]); } return { min: mn, max: mx }; }
const images = [], textures = [], materials = [], meshes = [], nodes = [];
const targetNames = D.map(x => x.name);
for (const part of parts) {
  const m = part.verts.length, p = new Float32Array(m * 3), q = new Float32Array(m * 3), t = new Float32Array(m * 2);
  part.verts.forEach((k, j) => { p.set(P.subarray(3 * k, 3 * k + 3), 3 * j); q.set(N.subarray(3 * k, 3 * k + 3), 3 * j); t.set(UV.subarray(2 * k, 2 * k + 2), 2 * j); });
  const attributes = { POSITION: acc(p, 'VEC3', 5126, m, { minmax: true, target: 34962 }), NORMAL: acc(q, 'VEC3', 5126, m, { target: 34962 }), TEXCOORD_0: acc(t, 'VEC2', 5126, m, { target: 34962 }) };
  const ix = m < 65536 ? new Uint16Array(part.idx) : new Uint32Array(part.idx);
  const indices = acc(ix, 'SCALAR', m < 65536 ? 5123 : 5125, ix.length, { target: 34963 });
  const targets = D.map(({ d }) => {
    const si = [], sv = [];
    part.verts.forEach((k, j) => { if (mag(d, k) > 1e-6) { si.push(j); sv.push(d[3 * k], d[3 * k + 1], d[3 * k + 2]); } });
    const values = new Float32Array(sv.length ? sv : [0, 0, 0]), ind = new Uint32Array(si.length ? si : [0]);
    const mm = sv.length ? minmax(values, 3) : { min: [0, 0, 0], max: [0, 0, 0] };
    accessors.push({ componentType: 5126, count: m, type: 'VEC3', min: mm.min.map(x => Math.min(0, x)), max: mm.max.map(x => Math.max(0, x)),
      sparse: { count: ind.length, indices: { bufferView: view(ind), componentType: 5125 }, values: { bufferView: view(values) } } });
    return { POSITION: accessors.length - 1 };
  });
  let material;
  const texFile = path.join(texDir, part.tex);
  const mat = { name: part.name, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: part.alpha ? 0.7 : 0.62 } };
  if (fs.existsSync(texFile)) {
    const bytes = fs.readFileSync(texFile);
    images.push({ bufferView: view(new Uint8Array(bytes)), mimeType: part.tex.endsWith('.png') ? 'image/png' : 'image/jpeg' });
    textures.push({ source: images.length - 1 });
    mat.pbrMetallicRoughness.baseColorTexture = { index: textures.length - 1 };
  } else if (part.alpha) continue;   // hair cards without their texture would be opaque slabs
  if (part.alpha) { mat.alphaMode = 'MASK'; mat.alphaCutoff = 0.45; mat.doubleSided = true; }
  materials.push(mat); material = materials.length - 1;
  meshes.push({ name: part.name, primitives: [{ attributes, indices, material, targets }], extras: { targetNames } });
  nodes.push({ name: part.name, mesh: meshes.length - 1 });
  console.log(part.name, 'verts', m, 'tris', part.idx.length / 3);
}
const credit = { title: avatar, author: 'Microsoft Rocketbox (Microsoft Research / Rocketbox Studios; ARKit blendshapes by Fang Ma, Matias Volonte)', licenseName: 'MIT', license: 'MIT (https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md)', source: `https://github.com/microsoft/Microsoft-Rocketbox/tree/master/Assets/Avatars/Adults/${avatar}` };
const json = { asset: { version: '2.0', generator: 'rb2glb (tidelocked-habitat)', extras: credit }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, textures, images, accessors, bufferViews: views, buffers: [{ byteLength: off }] };
const bin = new Uint8Array(off + ((4 - (off % 4)) % 4)); let o2 = 0; for (const c of chunks) { bin.set(c, o2); o2 += c.byteLength; }
let js = Buffer.from(JSON.stringify(json)); const jpad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(jpad, 0x20)]);
const total = 12 + 8 + js.length + 8 + bin.byteLength, h = Buffer.alloc(12); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8);
const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.writeUInt32LE(0x4E4F534A, 4);
const c2 = Buffer.alloc(8); c2.writeUInt32LE(bin.byteLength, 0); c2.writeUInt32LE(0x004E4942, 4);
fs.writeFileSync(outBase + '.glb', Buffer.concat([h, c1, js, c2, Buffer.from(bin)]));
fs.writeFileSync(outBase + '.landmarks.json', JSON.stringify(lm, null, 2) + '\n');
fs.writeFileSync(outBase + '.credit.json', JSON.stringify(credit, null, 2) + '\n');
console.log('mats', mats, 'flip', flip, 'E', E.toFixed(4), 'targets', targetNames.length, 'lm', JSON.stringify(lm), 'bytes', total);
