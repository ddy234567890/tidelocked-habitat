import { crewHistory } from './face/crewHistory.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './planet-ui.js';
import { buildPlain } from './plain.js';
import { buildBasin, buildRift, buildShore } from './coldLands.js';
import { buildLavaTube } from './lavaTube.js';
import { buildRidge } from './ridge.js';
import { buildSurroundings, joinPoints } from './surroundings.js';
import { availableChoices, lockedChoices, choose, resolve, siteLetter, choiceData, WEEKS, ALL_STEPS, textsFor, flowsFor, roomAirFor, floorAt, surfaceSpot } from './choices.js';
import { buildFlowPoints, pairSpots, outSpots, waterSources } from './flows.js';
import { PLANET, restartQuery } from './planets/index.js';
import { openBriefing } from './intro.js';
import { createHexBoard, shortName } from './hexBoard.js';
import { setCrewSite, setCrewStats } from './crew.js';
import { createPeople } from './people.js';
import { gaugeState, GAUGE_KEYS, GAUGE_LABELS, GAUGE_WARN } from './gauges.js';
import { createEvents } from './events.js'; // 돌발 사건 (체험판)
import { queueDelta } from './weekDelta.js'; // 게이지 증감 +n / −n (한 주 결산 · 돌발 사건)
import { createEventStage } from './eventStage.js'; // 돌발 사건 3D 연출 (2026-11-27)
import { buildModule, buildOverlay, tintLayer, TINT, faceColors } from './placement.js';
import { buildPlanet, PLANET_SUN, PLANET_RADIUS } from './planet.js';
import { smooth, clamp, mulberry32 } from './terrain.js';
import { orange } from './palette.js';
import { renderGate, gameCovered } from './coverage.js';
import { qualityTick, qualityScale, onQuality } from './quality.js'; // 버거운 컴퓨터에서만 해상도를 낮춘다
import { siteFrame, surfacePose, LOCAL_SCALE, poseQuaternion, prepareFlight, flightSample } from './navigation.js';
import { buildStarfield, buildTransitSurface, transitionTiming, assemblyBrightness } from './effects.js';
const definitions = PLANET.sites;
const { hud } = PLANET;

const POINT_COUNT = 30000;
const POINT_SIZE = 0.075;
const LINE_NEAR = 16; // 에셋 선 점: 카메라가 이 거리(지역 단위)보다 가까우면 점을 거리에 비례해 줄인다
const LINE_BASE = 0.5; // 에셋 선 점은 지형 점의 이 비율로 늘 가늘게 그린다
const LINE_MIN = 0.5; // 가까이에서 더 줄이는 가장 작은 비율. LINE_BASE × LINE_MIN × POINT_SIZE 가 placement.js EDGE_SPACING 의 1.5배보다 커야 선이 끊기지 않는다
const BUILDERS = { plain: buildPlain, lavaTube: buildLavaTube, ridge: buildRidge, basin: buildBasin, rift: buildRift, shore: buildShore };
const COPY = PLANET.siteCopy;
const $ = selector => document.querySelector(selector);
const host = $('#canvas-host'), stage = $('#stage');

// 선지 글은 weeks/week1.json 에서 읽어 카드에 채운다: 이름 · 한 줄 설명 · 얻는 것 · 감수할 것
function fillCard(button, choice, selection = {}) {
  button.querySelector('.name').textContent = choice.label;
  button.querySelector('.line').textContent = [choice.line ?? '', ...textsFor(choice.extra, selection)].join(' ');
  button.querySelector('.effects').replaceChildren(...[['gain', '얻는 것', choice.gain], ['cost', '감수', choice.cost]].filter(row => row[2]).map(([kind, tag, text]) => {
    const item = document.createElement('li'), mark = document.createElement('i');
    item.className = kind; mark.textContent = tag; item.append(mark, text);
    return item;
  }));
}
for (const step of choiceData.steps) {
  const title = step.id === 'location' ? $('#step-location-text') : document.querySelector('#step-' + step.id + ' .step-title span');
  if (title) title.textContent = step.label;
}
for (const choice of choiceData.steps[0].choices) {
  const button = document.querySelector('.site[data-site="' + choice.site + '"]');
  if (button) fillCard(button, choice);
}
$('#hud-year').textContent = 'YEAR ' + hud.year;
if ($('#fact-day')) $('#fact-day').textContent = hud.temperature.day + '°C';
if ($('#fact-night')) $('#fact-night').textContent = hud.temperature.night + '°C';
let mode = 'planet', currentSite = null, transition = null, localPoints = null, localSection = false, caveInterior = false;
const cache = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

try {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const pixelRatio = () => Math.min(devicePixelRatio, 1.7);
  renderer.setPixelRatio(pixelRatio() * qualityScale());
  renderer.setClearColor(0, 0);
  let hostW = host.clientWidth, hostH = host.clientHeight; // 매 프레임 화면 배치를 다시 재지 않게 크기를 적어 둔다 (아래 ResizeObserver 가 고친다)
  renderer.setSize(hostW, hostH);
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43, host.clientWidth / host.clientHeight, 0.0005, 200);
  let controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.autoRotate = false;
  // 행성·지역·별에 같은 머티리얼 하나만 사용한다. 전환도 좌표와 색 버퍼로 처리한다.
  const material = new THREE.PointsMaterial({ size: POINT_SIZE, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  // 선지 에셋의 선 점(lineWeight 1)은 카메라에 가까울수록 원근만큼 커지지 않게 줄여, 다가가면 선이 가늘고 또렷해진다.
  // 같은 머티리얼에 attribute 하나와 uniform 두 개만 더한다. 지형·별(lineWeight 0)은 그대로다
  // 선 점은 서로 겹쳐 그려져 더하기 블렌딩으로 밝아지므로, 점이 작아진 만큼만 밝게 해 멀리서나 가까이서나 같은 밝기로 보이게 한다
  const lineUniforms = { uLineNear: { value: LINE_NEAR * LOCAL_SCALE }, uLineMin: { value: LINE_MIN }, uLineBase: { value: LINE_BASE } };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, lineUniforms);
    shader.vertexShader = 'attribute float lineWeight;\nuniform float uLineNear;\nuniform float uLineMin;\nuniform float uLineBase;\n' + shader.vertexShader.replace('#include <fog_vertex>',
      '#include <fog_vertex>\nfloat lineSize = uLineBase * clamp(-mvPosition.z / uLineNear, uLineMin, 1.0);\n'
      + 'gl_PointSize *= mix(1.0, lineSize, lineWeight);\nvColor.rgb *= mix(1.0, uLineBase * uLineMin / lineSize, lineWeight);');
  };
  // 지난 주차 건물만 점·선 대신 면(로우 폴리)으로 그린다. 면 머티리얼도 이것 하나만 쓴다 (2026-11-07, CLAUDE.md 예외).
  // 존재감 없게 무채색 반투명: 색은 faceColors(회색 밝기 단계), 깊이를 남기지 않고 점들 뒤에 마지막으로 얹는다
  const FACE_OPACITY = 0.22;
  const faceMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: FACE_OPACITY, depthWrite: false });
  const color = new THREE.Color();
  function geometryFrom(data, lineWeight = 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    const linear = new Float32Array(data.colors.length);
    for (let i = 0; i < linear.length; i += 3) {
      color.setRGB(data.colors[i], data.colors[i + 1], data.colors[i + 2], THREE.SRGBColorSpace);
      color.toArray(linear, i);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(linear, 3));
    geometry.setAttribute('aColor', geometry.getAttribute('color'));
    geometry.setAttribute('shake', new THREE.BufferAttribute(data.shake ?? new Float32Array(data.positions.length / 3), 1));
    geometry.setAttribute('lineWeight', new THREE.BufferAttribute(new Float32Array(data.positions.length / 3).fill(lineWeight), 1));
    geometry.userData.baseColor = linear.slice();
    const seeded = mulberry32(44701);
    geometry.userData.revealSeeds = Float32Array.from({ length: linear.length / 3 }, () => seeded());
    geometry.computeBoundingSphere();
    return geometry;
  }
  function fadePoints(object, amount) {
    const attribute = object.geometry.getAttribute('color'), original = object.geometry.userData.baseColor;
    for (let i = 0; i < original.length; i++) attribute.array[i] = original[i] * amount;
    attribute.needsUpdate = true;
  }
  const projection = new THREE.Matrix4(), assemblyMatrix = new THREE.Matrix4();
  function assemblePoints(object, progress, direction) {
    assemblyMatrix.multiplyMatrices(projection, object.matrixWorld);
    const m = assemblyMatrix.elements, positions = object.geometry.getAttribute('position').array;
    const attribute = object.geometry.getAttribute('color'), base = object.geometry.userData.baseColor;
    const seeds = object.geometry.userData.revealSeeds;
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      const screenY = clamp((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / (w || 1e-8)) * 0.5);
      const brightness = w > 0 ? assemblyBrightness(screenY, progress, direction, seeds[i / 3]) : progress;
      attribute.array[i] = base[i] * brightness;
      attribute.array[i + 1] = base[i + 1] * brightness;
      attribute.array[i + 2] = base[i + 2] * brightness;
    }
    attribute.needsUpdate = true;
  }
  const planet = new THREE.Points(geometryFrom(buildPlanet(POINT_COUNT)), material);
  scene.add(planet);
  const localGroup = new THREE.Group();
  localGroup.scale.setScalar(LOCAL_SCALE); localGroup.visible = false; scene.add(localGroup);
  // 선지로 고른 주거 모듈·산소 장치. 지형과 같은 지역 좌표·같은 머티리얼을 쓴다
  const assetGroup = new THREE.Group(); localGroup.add(assetGroup);
  let livingHistory = [];
  let summaryWeek = null; // 왼쪽 칸에 요약을 띄운 주차 (null = 요약 닫힘)
  let selection = {}, decided = {}, week = 1, moduleLayer = null, assetToken = 0, focusTween = null;
  // 돌발 사건 (events.js, 체험판): 대응을 고르면 게이지를 다시 그린다. eventBusy 는 사건 창이 떠 있는 동안 '다음 주로'를 두 번 누르지 않게 막는다
  const events = createEvents({ onChange: () => { renderGauges.eventChange = true; renderGauges(true); } });
  window.gameEvents = { selection: () => ({ ...selection }), settled: () => events.settled() }; // 엔딩(ending.js)이 마지막 사건이 끝나길 기다린다
  let eventBusy = false;
  // 육각 토큰 선지판 (src/hexBoard.js). 기존 글 카드·결정 버튼은 숨긴 채 그대로 돌고, 판은 그 상태를 보여 주며 같은 함수를 부른다.
  // 주소에 ?cards=1 을 붙이면 예전 글 카드 화면으로 본다 (비교용)
  const hexMode = !new URLSearchParams(location.search).has('cards');
  $('.p-decision').classList.toggle('hex-mode', hexMode);
  $('#hex-board').hidden = !hexMode;
  const board = hexMode ? createHexBoard($('#hex-board'), {
    onPick(stepId, choiceId) {
      if (stepId === 'location') return selectSite(ALL_STEPS[0].choices.find(c => c.id === choiceId).site);
      pickChoice(stepId, choiceId);
    },
    onDecide() {
      const open = boardSteps(mode === 'local' && !transition).find(step => step.status === 'open');
      if (open) decideStep(open.id); else if (!$('#next-week').hidden) $('#next-week').click();
    }
  }) : null;
  // motions: 스스로 움직이며 나타나는 레이어 (data.animate, src/motion.js — 제자리에서 커지는 농장, 상자가 쌓이는 창고)
  const overlayLayers = new Map(), reveals = [], pastFades = new Set(), motions = new Map();
  const REVEAL_MS = 1600; // 새 건물 점이 아래에서 위로 채워지는 시간
  const PAST_FADE_MS = 1400; // 지난 주차 건물 선이 사라지며 회색 면으로 바뀌는 시간
  function dropLayer(layer) {
    if (!layer) return;
    pastFades.delete(layer); motions.delete(layer.points);
    if (layer === hovered) setHover(null);
    assetGroup.remove(layer.points); layer.points.geometry.dispose();
    if (layer.mesh) { assetGroup.remove(layer.mesh); layer.mesh.geometry.dispose(); }
  }
  // 지난 주차 레이어는 면으로 바꾸고 선 점은 숨긴다. 면이 없는 레이어(동굴 봉쇄막·벽 조류 점)는 주황 점 그대로 둔다
  function showPast(layer, past) {
    if (!layer) return;
    const faces = past && layer.data.faces?.length ? layer.data.faces : null;
    if (faces && !layer.mesh) {
      const geometry = new THREE.BufferGeometry(), srgb = faceColors(faces), linear = new Float32Array(srgb.length);
      for (let i = 0; i < srgb.length; i += 3) { color.setRGB(srgb[i], srgb[i + 1], srgb[i + 2], THREE.SRGBColorSpace); color.toArray(linear, i); }
      geometry.setAttribute('position', new THREE.BufferAttribute(faces, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(linear, 3));
      layer.mesh = new THREE.Mesh(geometry, faceMaterial);
      layer.mesh.renderOrder = 1;
      assetGroup.add(layer.mesh);
    }
    // 막 지난 주차가 된 건물은 브리핑을 닫은 뒤 선 점이 천천히 사라지며 회색 면으로 바뀐다 (frame 의 pastFades)
    if (faces && !layer.past && !reducedMotion) { layer.fade = { start: null }; pastFades.add(layer); }
    layer.past = Boolean(faces);
    if (layer.fade && faces) { layer.mesh.visible = layer.fade.start != null; layer.points.visible = true; return; }
    if (layer.mesh) layer.mesh.visible = Boolean(faces);
    layer.points.visible = !faces || layer === hovered; // 마우스를 올린 건물은 선(외곽선)도 함께 보인다
  }
  // 지난 주차 건물 호버: 선 점을 다시 켜 외곽선으로 보이고, 어떤 선지였는지 정보창을 건물 옆에 띄운다
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2(), tip = $('#past-tip');
  let hovered = null, pointerInside = false, pointerDown = false;
  host.addEventListener('pointermove', event => {
    const rect = host.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    pointerInside = true; pointerDown = event.buttons !== 0;
  });
  host.addEventListener('pointerleave', () => { pointerInside = false; });
  // 그 레이어를 만든 선지: 주차 · 단계 이름 · 선지 이름 · 한 줄 설명
  function choiceOf(layer) {
    for (const [w, { steps }] of WEEKS.entries()) for (const step of steps) {
      const choice = step.choices.find(c => c.id === selection[step.id]);
      if (!choice) continue;
      const id = layer === moduleLayer ? null : [...overlayLayers].find(([, l]) => l === layer)?.[0];
      if (id ? choice.overlays?.includes(id) : choice.module && layer === moduleLayer) {
        const short = step.boardName ?? { location: '위치', module: '건설 방식', oxygen: '산소 방식' }[step.id] ?? step.short ?? step.label;
        return { week: w + 1, short, label: choice.label, line: choice.line };
      }
    }
    return null;
  }
  function setHover(layer) {
    if (layer === hovered) return;
    const before = hovered;
    hovered = layer;
    if (before) showPast(before, before.week < week);
    if (!layer) { tip.hidden = true; return; }
    layer.points.visible = true;
    const info = choiceOf(layer);
    tip.replaceChildren(...[['small', info ? info.week + '주차 · ' + info.short : '지난 주차'], ['b', info?.label ?? ''], ['span', info?.line ?? '']]
      .filter(([, text]) => text).map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
    tip.hidden = false;
  }
  const corner = new THREE.Vector3();
  // 정보창 자리: 건물의 화면 범위(상자 8개 꼭짓점) 오른쪽 → 왼쪽 → 위 → 아래 중 들어가는 첫 곳. 창 밖으로 나가지 않게 맞춘다
  function placeTip() {
    const box = hovered.mesh.geometry.boundingBox ?? (hovered.mesh.geometry.computeBoundingBox(), hovered.mesh.geometry.boundingBox);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(hovered.mesh.matrixWorld).project(camera);
      const x = (corner.x + 1) * host.clientWidth / 2, y = (1 - corner.y) * host.clientHeight / 2;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const w = tip.offsetWidth, h = tip.offsetHeight, W = host.clientWidth, H = host.clientHeight, gap = 12, pad = 8;
    const middleY = (y0 + y1) / 2 - h / 2, middleX = (x0 + x1) / 2 - w / 2;
    const spots = [[x1 + gap, middleY, x1 + gap + w <= W - pad], [x0 - gap - w, middleY, x0 - gap - w >= pad], [middleX, y0 - gap - h, y0 - gap - h >= pad], [middleX, y1 + gap, y1 + gap + h <= H - pad]];
    const [x, y] = spots.find(spot => spot[2]) ?? [W - w - pad, pad];
    tip.style.left = Math.round(Math.min(Math.max(pad, x), W - w - pad)) + 'px';
    tip.style.top = Math.round(Math.min(Math.max(pad, y), H - h - pad)) + 'px';
  }
  function pickPast() {
    const meshes = mode === 'local' && !transition && pointerInside && !pointerDown
      ? [moduleLayer, ...overlayLayers.values()].filter(layer => layer?.mesh?.visible).map(layer => layer.mesh) : [];
    let found = null;
    if (meshes.length) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(meshes, false)[0];
      found = hit && [moduleLayer, ...overlayLayers.values()].find(layer => layer?.mesh === hit.object);
    }
    setHover(found ?? null);
    if (hovered) placeTip();
  }
  // 자원 흐름(물 등): 장치·집 사이를 잇는 관 위로 점이 흐른다. 선택이 바뀔 때마다 새로 만든다 (flows.js)
  let flowLayer = null;
  const FLOW_APPEAR_MS = 900;
  function dropFlows() {
    if (!flowLayer) return;
    assetGroup.remove(flowLayer.points); flowLayer.points.geometry.dispose(); flowLayer = null;
  }
  function syncFlows() {
    const homesOf = () => {
      const homes = moduleLayer?.data.homes;
      if (homes?.length) return homes.map(home => home.at);
      if (!moduleLayer) return [];
      const box = new THREE.Box3().setFromBufferAttribute(moduleLayer.points.geometry.getAttribute('position'));
      return [[(box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2]];
    };
    // 물이 나는 곳(물웅덩이·얼음·흙 물기)과, 그 장치에서 흐름이 시작할 자리 (오버레이의 water)
    const letter = siteLetter(currentSite), anchors = new Map(), sources = [];
    for (const [id, layer] of overlayLayers) {
      const def = choiceData.layers.overlay[id], water = waterSources(def, letter, layer.data.spots ?? [], moduleLayer?.data.homes ?? [], layer.data.shrink ?? 1);
      anchors.set(id, water.anchors);
      // 동굴 지대에서 굴 밖(outside)에 놓인 장치는 지표 높이를 따른다
      const surface = currentSite === 'lavaTube' && def.outside?.[letter] ? (x, z) => surfaceSpot('lavaTube', [x, z])[1] : undefined;
      sources.push(...water.sources.map(source => ({ ...source, ground: surface, past: layer.week < week })));
    }
    // 집 안 공기: 그 주에 열을 빼는 방법을 고르기 전에는 더운 공기(주황), 고르면 찬 공기(파랑)가 집 안에 아른거린다
    const air = roomAirFor(selection, week);
    if (air) for (const home of moduleLayer?.data.homes ?? []) sources.push({ type: 'room', air, r: home.r, center: home.at, top: home.top });
    const flows = [], drawn = new Set();
    for (const flow of flowsFor(selection)) {
      const lists = flow.nodes.map(node => node.id === 'homes' ? homesOf() : node.id === 'out' ? 'out' : anchors.get(node.overlay) ?? []);
      if (lists.some(list => !list.length)) continue;
      const all = lists.filter(list => list !== 'out').flat();
      const center = [0, 1, 2].map(j => all.reduce((sum, p) => sum + p[j], 0) / all.length);
      const segments = [];
      for (let i = 0; i + 1 < lists.length; i++) {
        const to = lists[i + 1] === 'out' ? outSpots(lists[i], center) : lists[i + 1], below = flow.nodes[i + 1].id === flow.below;
        // 같은 종류의 같은 구간은 한 번만 그린다 (발전 → 배터리는 집·산소 장치 흐름이 함께 지난다)
        for (const [a, b] of pairSpots(lists[i], to)) {
          const key = flow.kind + a.join() + b.join();
          if (drawn.has(key)) continue;
          drawn.add(key); segments.push(below ? [a, b, { below }] : [a, b]);
        }
      }
      if (!segments.length) continue;
      flows.push({ kind: flow.kind, amount: flow.amount, vary: flow.vary, past: flow.week < week, fadeEnd: lists.at(-1) === 'out', segments });
    }
    // 그리는 내용이 그대로면 다시 만들지 않는다 (다른 선지를 누를 때마다 물웅덩이·흐름이 꺼졌다 켜지며 깜빡이지 않게)
    const key = JSON.stringify([currentSite, flows, sources]);
    if (flowLayer?.key === key) return;
    dropFlows();
    if (!flows.length && !sources.length) return;
    const site = currentSite, ground = site === 'lavaTube' ? null : (x, z) => floorAt(site, x, z);
    const data = buildFlowPoints(flows, ground, sources);
    const geometry = geometryFrom(data);
    geometry.setAttribute('lineWeight', new THREE.BufferAttribute(data.weights, 1));
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false; // 흐르는 점이 움직이므로 처음 경계 구로 자르지 않는다
    assetGroup.add(points);
    flowLayer = { key, points, animate: data.animate, start: performance.now(), flows };
    if (window.terrainDiagnostics) window.terrainDiagnostics.flows = flows.map(f => ({ kind: f.kind, amount: f.amount, past: f.past, segments: f.segments.length }));
    if (window.terrainDiagnostics) window.terrainDiagnostics.sources = sources.map(source => ({ type: source.type, r: source.r, center: source.center }));
  }
  function clearAssets() {
    dropFlows();
    assetToken++; selection = {}; decided = {}; week = 1; focusTween = null; summaryWeek = null;
    events.reset();
    window.dispatchEvent(new Event('habitat-reset'));
    dropLayer(moduleLayer); moduleLayer = null;
    overlayLayers.forEach(dropLayer); overlayLayers.clear(); reveals.length = 0; motions.clear();
    $('#legend').hidden = true;
  }
  function addLayer(data) {
    const points = new THREE.Points(geometryFrom(data, TINT.new.weight), material);
    assetGroup.add(points); fadePoints(points, 0);
    if (data.animate) motions.set(points, { animate: data.animate, start: performance.now() });
    else reveals.push({ points, start: performance.now() });
    return points;
  }
  // 레이어 색만 바꾼다. 점이 채워지는 중이면 그 동작이 baseColor 를 읽어 알아서 새 색으로 그린다
  function paintLayer(layer, role) {
    if (!layer?.data.levels || layer.role === role) return;
    layer.role = role;
    const srgb = tintLayer(layer.data.levels, role), geometry = layer.points.geometry, base = geometry.userData.baseColor;
    for (let i = 0; i < base.length; i += 3) {
      color.setRGB(srgb[i], srgb[i + 1], srgb[i + 2], THREE.SRGBColorSpace);
      color.toArray(base, i);
    }
    const weight = geometry.getAttribute('lineWeight');
    weight.array.fill(TINT[role].weight); weight.needsUpdate = true;
    if (!reveals.some(reveal => reveal.points === layer.points) && !motions.has(layer.points)) fadePoints(layer.points, 1);
  }
  // 선택 상태에 맞춰 레이어를 맞춘다: 바뀐 것만 새로 만들고 점이 아래에서 위로 채워진다
  async function syncAssets() {
    const token = ++assetToken, site = currentSite, layers = resolve(selection);
    const view = site === 'lavaTube' && caveInterior && !localSection ? 'interior' : 'section';
    const moduleKey = layers.module && layers.module + ':' + view;
    let added = false;
    if (moduleLayer?.key !== moduleKey) {
      dropLayer(moduleLayer); moduleLayer = null;
      overlayLayers.forEach(dropLayer); overlayLayers.clear(); // 바깥벽 조류처럼 모듈을 따라가는 오버레이가 있다
      if (layers.module) {
        const data = await buildModule(site, layers.module, view);
        if (token !== assetToken) return;
        moduleLayer = { key: moduleKey, week: layers.weeks.module, data, points: addLayer(data) }; added = true;
      }
    }
    for (const [id, layer] of overlayLayers) if (!layers.overlays.includes(id)) { dropLayer(layer); overlayLayers.delete(id); }
    for (const id of layers.overlays) {
      if (overlayLayers.has(id)) continue;
      const data = await buildOverlay(site, id, moduleLayer?.data, [...overlayLayers.values()].map(layer => layer.data));
      if (token !== assetToken) return;
      if (data.positions.length || data.spots?.length) { overlayLayers.set(id, { week: layers.weeks[id], data, points: addLayer(data) }); added = true; }
      if (window.terrainDiagnostics) window.terrainDiagnostics.overlaySpots = { ...window.terrainDiagnostics.overlaySpots, [id]: data.spots ?? data.spot };
      if (window.terrainDiagnostics) window.terrainDiagnostics.overlayRadius = { ...window.terrainDiagnostics.overlayRadius, [id]: data.footprint?.r };
    }
    // 가장 최근에 더한 선지만 흰색으로, 그 전 선지는 주황으로 칠한다
    // 지난 주차 레이어는 '방금 추가'가 될 수 없다 (호버 외곽선은 모두 주황)
    const newest = [...overlayLayers.values()].filter(layer => layer.week >= week).at(-1);
    paintLayer(moduleLayer, newest || moduleLayer?.week < week ? 'old' : 'new');
    overlayLayers.forEach(layer => paintLayer(layer, layer === newest ? 'new' : 'old'));
    // 주차가 끝난 선지(앞 주차에 생긴 레이어)는 면으로 그린다
    const all = [moduleLayer, ...overlayLayers.values()].filter(Boolean);
    all.forEach(layer => showPast(layer, layer.week < week));
    syncFlows();
    $('#legend').hidden = !moduleLayer;
    $('#legend-old').hidden = !all.some(layer => layer.points.visible && layer.role === 'old');
    $('#legend-past').hidden = !all.some(layer => layer.mesh?.visible);
    // 카드를 누르면 먼저 지금까지 지은 기지 전체(물 흐름·물이 나는 곳 포함)가 들어오게 물러서서 보여 준다 (2026-11-11 사용자 요청)
    if (added) focusAssets(true);
  }
  // 엔딩(src/ending.js)이 부른다: 5주차까지 지은 건물을 모두 지난 주차처럼 면으로 바꾼다 (5주차에는 '다음 주로'가 없어 선으로 남았다).
  // 2026-11-23 사용자 허락으로 main.js 에 이 연결만 더함
  window.terrainEvents = { play: id => events.trial(id, week, selection), stage: () => eventStage.active }; // 확인용: 콘솔에서 terrainEvents.play('freeze') 로 돌발 사건 연출을 바로 본다
  // 결과 카드 사진 한 장: 지난 건물의 선 점을 잠깐 켜고 면을 진하게 해 그린 뒤 복사하고, 바로 원래대로 돌려 다시 그린다
  function crispShot(shotCamera, done) {
    const past = [moduleLayer, ...overlayLayers.values()].filter(l => l?.mesh?.visible);
    const saved = past.map(l => l.points.visible), opacity = faceMaterial.opacity;
    past.forEach(l => { l.points.visible = true; });
    faceMaterial.opacity = Math.max(opacity, FACE_OPACITY * 1.8);
    const out = document.createElement('canvas');
    renderer.setPixelRatio(pixelRatio()); // 해상도를 낮춰 둔 컴퓨터에서도 결과 카드는 또렷하게
    out.width = renderer.domElement.width; out.height = renderer.domElement.height;
    try {
      renderer.render(scene, shotCamera);
      out.getContext('2d').drawImage(renderer.domElement, 0, 0);
      return out;
    } catch { return null; } finally {
      done?.();   // 사진에만 세운 대원(people.js photoCrew)을 치운다
      past.forEach((l, i) => { l.points.visible = saved[i]; });
      faceMaterial.opacity = opacity;
      renderer.setPixelRatio(pixelRatio() * qualityScale());
      renderer.render(scene, camera);
    }
  }
  window.terrainEnding = {
    orbitTarget: () => controls.target.clone(),
    settleAll() { [moduleLayer, ...overlayLayers.values()].filter(Boolean).forEach(layer => showPast(layer, true)); },
    // 결과 카드 사진 (2026-12-13 사용자 허락으로 더함): 고른 레이어(ids, 'module' 이면 집)를 돌발 사건 때처럼 비스듬히 가까이서 본 한 장.
    // 화면 카메라는 그대로 두고 임시 카메라로 한 번 그려 복사한 뒤 바로 원래대로 다시 그린다 (한 작업 안이라 화면에 보이지 않는다)
    // ids 가 비었거나 못 찾으면 지금 화면 그대로 찍는다. 어느 쪽이든 사진에서만 지난 건물의 선(점 외곽선)을 켜고 면을 진하게 한다 (2026-12-13 사용자: 면이 희미하다)
    // stage({ center: [x, z], toward: [dx, dz] 카메라 쪽 바닥 방향, radius }) → 치우는 함수: 찍기 직전 건물 앞에 대원을 세운다 (ending.js)
    shotOf(ids = [], stage = null) {
      if (mode !== 'local' || transition) return null;
      const layer = ids.includes('module') && moduleLayer ? moduleLayer : ids.map(id => overlayLayers.get(id)).find(Boolean);
      const p = layer?.data?.positions;
      if (!p?.length) return crispShot(camera);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < p.length; i += 3) {
        x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]);
      }
      const radius = Math.max(x1 - x0, z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, up = sites[currentSite].normal;
      const flat = camera.position.clone().sub(controls.target); flat.addScaledVector(up, -flat.dot(up)).normalize();
      const direction = flat.clone().multiplyScalar(Math.cos(FOCUS_ELEVATION)).addScaledVector(up, Math.sin(FOCUS_ELEVATION));
      // 카메라 쪽 바닥 방향 (지역 좌표): 대원은 건물의 이쪽 앞에 선다
      const o = localGroup.worldToLocal(controls.target.clone()), f = localGroup.worldToLocal(controls.target.clone().add(flat));
      const fl = Math.hypot(f.x - o.x, f.z - o.z) || 1, tx = (f.x - o.x) / fl, tz = (f.z - o.z) / fl;
      // 대원이 있으면 건물과 대원 사이를 겨누고 더 다가간다 (대원이 사진 가운데 크게)
      const local = stage
        ? new THREE.Vector3(cx + tx * radius * 0.75, y0 + (y1 - y0) * 0.25, cz + tz * radius * 0.75)
        : new THREE.Vector3(cx, (y0 + y1) / 2, cz);
      const distance = stage ? Math.min(7, Math.max(4.2, radius * 2.4)) : Math.max(6, radius * 3.6);   // 큰 건물(집 전체)이어도 대원이 작아지지 않게
      const target = localGroup.localToWorld(local);
      const shot = camera.clone();
      shot.clearViewOffset(); shot.up.copy(up);
      shot.position.copy(target).addScaledVector(direction, distance * (FOCUS_ZOOM[currentSite] ?? 1) * LOCAL_SCALE);
      shot.lookAt(target); shot.updateProjectionMatrix(); shot.updateMatrixWorld();
      let done = null;
      try { done = stage?.({ center: [cx, cz], toward: [tx, tz], radius }) ?? null; } catch { done = null; }
      return crispShot(shot, done);
    },
  };
  // 단계별 선지: 1단계 위치(아래 A·B·C 카드) → 2단계 짓는 방식 → 3단계 숨 쉴 공기
  function renderStep(stepId, element, visible) {
    element.hidden = !visible;
    const nav = element.querySelector('nav');
    if (!visible) return nav.replaceChildren();
    nav.replaceChildren(...availableChoices(stepId, selection).map((choice, index) => {
      const button = document.createElement('button');
      button.className = 'site choice'; button.dataset.step = stepId; button.dataset.choice = choice.id;
      const active = selection[stepId] === choice.id;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
      // 이름표는 순서 번호만 쓴다. 선지 id(W1·O2 등)는 주차 탭 W1·산소 칸 O₂ 와 헷갈려서 화면에 내지 않는다
      const letter = document.createElement('b'); letter.textContent = index + 1;
      const name = document.createElement('span'), line = document.createElement('em'), effects = document.createElement('ul');
      name.className = 'name'; line.className = 'line'; effects.className = 'effects';
      button.append(letter, name, line, effects); fillCard(button, choice, selection);
      button.addEventListener('click', () => pickChoice(stepId, choice.id));
      return button;
    }));
  }
  // 선지 고르기 (글 카드와 육각 토큰이 같이 쓴다): 앞 단계를 바꾸면 뒤 단계 선택은 지운다
  function pickChoice(stepId, choiceId) {
    if (transition || selection[stepId] === choiceId) return;
    selection = choose(selection, stepId, choiceId); renderSteps(true); syncAssets();
  }
  const DECIDE_SHORT = { location: '위치', module: '건설 방식', oxygen: '산소 방식', ...Object.fromEntries(ALL_STEPS.filter(step => step.boardName).map(step => [step.id, step.boardName])) };
  function decideStep(stepId) {
    if (transition || !selection[stepId]) return;
    decided[stepId] = true; renderSteps(true);
    window.dispatchEvent(new CustomEvent('habitat-decided', { detail: { stepId, choiceId: selection[stepId] } }));
    events.afterDecide(week, stepId, selection).then(played => { if (played) renderSteps(true); }); // 돌발 사건은 단계를 결정한 뒤 무작위로 뜰 수 있다
    if (stepId !== 'location') focusAssets(true); // 결정하면 지금까지 지은 기지 전체가 화면에 알맞게 들어오게 물러선다
  }
  // 토큰판에 넘길 이번 주 단계들: 결정한 단계 'done', 지금 고를 단계 'open' (앞 단계를 결정해야 열린다), 그 뒤는 'locked'("?" 자리)
  function boardSteps(local) {
    const { steps } = WEEKS[week - 1];
    let opened = false;
    return steps.map((step, k) => {
      const done = Boolean(local && decided[step.id]);
      let status = done ? 'done' : 'locked';
      if (!done && !opened && (k === 0 || (local && decided[steps[k - 1].id]))) { status = 'open'; opened = true; }
      const isLocation = step.id === 'location';
      const choices = isLocation ? step.choices : status === 'locked' ? [] : availableChoices(step.id, selection);
      const locked = isLocation || status === 'locked' ? [] : lockedChoices(step.id, selection);
      const selected = isLocation ? (local ? selection.location : null) : selection[step.id] ?? null;
      return { id: step.id, label: step.label, short: shortName(step), status, selected, choices, locked };
    });
  }
  function updateBoard(local) {
    if (!board) return;
    const steps = boardSteps(local), open = steps.find(step => step.status === 'open');
    const nextWeek = !$('#next-week').hidden;
    board.update({
      steps, busy: Boolean(transition), history: { selection, decided }, // 메모장(지난 선택 돌아보기)이 지난 주차 선택을 읽는다
      decide: open ? { label: '▶ ' + (DECIDE_SHORT[open.id] ?? open.short) + ' 결정', disabled: !open.selected || (open.id === 'location' && !local) }
        : nextWeek ? { label: '▶ 다음 주로' } : { hidden: true }
    });
  }
  // 결정 버튼: 결정한 단계의 카드 줄은 접고 다음 단계를 연다. 화면이 복잡해지지 않게 결정한 항목은 한 줄 요약으로만 남긴다
  function decideButton(stepId) {
    const button = document.createElement('button');
    button.className = 'decide'; button.disabled = !selection[stepId];
    const short = DECIDE_SHORT[stepId] ?? ALL_STEPS.find(step => step.id === stepId).short;
    button.textContent = '▶ ' + short + ' 결정';
    button.addEventListener('click', () => decideStep(stepId));
    return button;
  }
  const choiceLabel = stepId => availableChoices(stepId, selection).find(c => c.id === selection[stepId])?.label;
  // 왼쪽 상태 칸: 기온(행성 전체 또는 고른 지대의 시나리오 범위) · 산소 · 결정 기록. 값이 없으면 '측정 중'이다
  // 값이 실제로 바뀔 때만 글자를 바꾸고 짧게 번쩍인다 (holo-boot.css .holo-flash). 글자만 슬쩍 바뀌어서 모르고 지나가는 일을 막는다
  function setText(element, text) {
    if (element.textContent === text) return;
    element.textContent = text;
    element.classList.remove('holo-flash'); void element.offsetWidth; element.classList.add('holo-flash');
  }
  // 결정한 선지의 stats(tempC·oxygenPct·activityMET 변화량)를 더한다. steps 를 주면 그 단계들만 더한다
  const stepStats = step => (decided[step.id] && step.choices.find(choice => choice.id === selection[step.id])?.stats) || {};
  function sumStats(steps = ALL_STEPS) {
    const total = {};
    for (const step of steps) for (const [key, value] of Object.entries(stepStats(step))) total[key] = (total[key] ?? 0) + value;
    return total;
  }
  // 왼쪽 칸에는 값이 어떻게 바뀌는지(선지 +4° 같은 변화량)를 적지 않는다 (2026-11-13 사용자 요청). 활동량은 대원 얼굴 계산에만 쓰인다
  // 실내 기본값 (crew.js INDOOR 와 같은 값): 산소 방식을 결정하면 기지 안 값에 선지 stats 를 더해 보여 준다
  const INDOOR = { tempC: 22, oxygenPct: 20.9, activityMET: 1.5 };
  function updateHud(local) {
    setCrewSite(local ? currentSite : null);
    // 대원 얼굴: 산소 방식을 결정하기 전에는 바깥 공기(숨 쉴 산소 없음)다.
    // 결정한 뒤에는 결정한 선지들의 stats 를 더해 넘긴다. 카드를 눌러 미리 보기만 할 때는 바뀌지 않는다
    const total = local ? sumStats() : {};
    const indoor = Boolean(local && decided.oxygen);
    setCrewStats(indoor ? total : null);
    // 왼쪽 상태 칸: 바깥 값(지역마다 고정)과 기지 안 값(실내 기본값 + 결정한 선지 stats)을 늘 함께 보여 준다.
    // 기지 안 값은 위치를 결정한 순간부터 보이고, 선지를 결정할 때마다 바뀐다. 산소만은 산소 방식을 정해야 채워진다
    const base = Boolean(local && decided.location);
    const value = key => Math.round((INDOOR[key] + (total[key] ?? 0)) * 10) / 10;
    const range = local ? hud.sites[currentSite]?.temperature : null;
    setText($('#hud-temp-out'), range ? range[0] + '° ~ ' + range[1] + '°' : hud.temperature.night + '° ~ ' + hud.temperature.day + '°');
    setText($('#hud-temp'), base ? value('tempC') + '°' : '—');
    // 바깥 산소: 1주차 행성 강의(planet-brief.json)와 같은 약 14% (지구 20.9% 보다 조금 부족해 숨이 찬 정도). hud.json outsideOxygen
    const outsideO2 = hud.outsideOxygen ?? '—';
    setText($('#hud-o2-out'), outsideO2 === '—' ? outsideO2 : outsideO2 + '%');
    setText($('#hud-o2'), indoor ? value('oxygenPct') + '%' : '—');
    renderGauges(local);
    renderWeekSummary(local);
    // 왼쪽 탭: '현재'(게이지 · 기온 · 산소) + 지난·이번 주차 요약 W1~W5
    const now = $('#hud .tab-now');
    now.classList.toggle('on', !summaryWeek); now.setAttribute('aria-selected', String(!summaryWeek));
    document.querySelectorAll('#hud .tab:not(.tab-now)').forEach((tab, i) => {
      tab.hidden = i >= week; // 아직 오지 않은 주차는 탭을 보이지 않는다
      tab.classList.toggle('on', i === summaryWeek - 1); tab.setAttribute('aria-selected', String(i === summaryWeek - 1));
    });
  }
  // 게이지 4개 (공기 · 물 · 식량 · 전력, gauges.js): '현재' 탭 맨 위. 값과 막대만 (매주 얼마 줄어드는지는 보여 주지 않는다, 2026-11-13 사용자 요청).
  // 20 이하면 주황(.low)이다 (빨강은 쓰지 않는다). 하나라도 0 이 되면 실패 창이 뜬다
  // 이름 뒤 조사: 받침이 있으면 '이', 없으면 '가' (물이 · 공기가)
  const subject = word => word + ((word.charCodeAt(word.length - 1) - 0xAC00) % 28 ? '이' : '가');
  // 증감 표시가 뜨기 전까지는 게이지를 예전 값으로 붙잡아 두고(held), 그 자원의 +n / −n 이 뜨는 순간 새 값으로 세어 올라가거나 내려간다
  const held = new Map();
  const hold = (deltas, last) => { for (const key of Object.keys(deltas)) if (!held.has(key)) held.set(key, last[key]); };
  function setGauge(row, value, animate = false) {
    const out = row.querySelector('.g-val'), bar = row.querySelector('.g-bar i');
    cancelAnimationFrame(row._tween);
    const draw = v => { setText(out, String(v)); bar.style.width = Math.min(100, v) + '%'; row.classList.toggle('low', v <= GAUGE_WARN); };
    const from = Number(out.textContent);
    if (!animate || reducedMotion || !Number.isFinite(from) || from === value) return draw(value);
    const start = performance.now();
    const step = now => { const t = Math.min(1, (now - start) / 650), e = 1 - (1 - t) ** 3; draw(Math.round(from + (value - from) * e)); if (t < 1) row._tween = requestAnimationFrame(step); };
    row.classList.add('g-moving'); setTimeout(() => row.classList.remove('g-moving'), 700);
    row._tween = requestAnimationFrame(step);
  }
  function release(key) {
    held.delete(key);
    const row = renderGauges.rows?.[key];
    if (row) setGauge(row, Number(row.dataset.target), true);
  }
  function renderGauges(local) {
    // 줄은 처음 부를 때 한 번만 만든다 (updateHud 가 이 함수보다 먼저 정의된 곳에서 불려도 되게)
    const rows = renderGauges.rows ??= Object.fromEntries(GAUGE_KEYS.map(key => {
      const row = document.createElement('div'); row.className = 'gauge-row';
      row.innerHTML = '<span class="g-name"></span><b class="g-val"></b><span class="g-bar" aria-hidden="true"><i></i></span>';
      row.querySelector('.g-name').textContent = GAUGE_LABELS[key];
      $('#hud-gauges').append(row);
      return [key, row];
    }));
    // 2026-12-05 사용자 요청: 한 주 선택을 다 끝내면(다음 주로 넘어가기 전) 그 주 결산(매주 변화 · 수확)을 바로 게이지에 반영하고
    // 증감을 +n / −n 으로 차례로 보여 준다 (weekDelta.js). 마지막 주는 엔딩이 읽으므로 그대로 둔다
    const weekDone = local && WEEKS[week] && WEEKS[week - 1].steps.every(step => decided[step.id]);
    const state = !local ? gaugeState({}, {}, 1) : gaugeState(selection, decided, weekDone ? week + 1 : week, events.effects());
    livingHistory = local ? crewHistory(selection, decided, week, events.effects()) : [];
    const shownValues = Object.fromEntries(GAUGE_KEYS.map(key => [key, Math.max(0, state.values[key])]));
    const last = renderGauges.last;
    if (local && last) {
      if (weekDone && renderGauges.doneWeek !== week) {
        renderGauges.doneWeek = week;
        const deltas = weekDelta(week);
        hold(deltas, last);
        queueDelta(deltas, { order: GAUGE_KEYS, labels: GAUGE_LABELS, onShow: release, title: week + '주차 결산' });
      } else if (renderGauges.eventChange) { // 돌발 사건 대응으로 바뀐 것: 바뀐 자원만 바로
        const deltas = Object.fromEntries(GAUGE_KEYS.map(key => [key, shownValues[key] - last[key]]).filter(([, v]) => v));
        if (Object.keys(deltas).length) { hold(deltas, last); queueDelta(deltas, { order: GAUGE_KEYS, labels: GAUGE_LABELS, onShow: release, title: '돌발 사건' }); }
      }
    }
    renderGauges.eventChange = false;
    renderGauges.last = shownValues;
    for (const key of GAUGE_KEYS) {
      const row = rows[key], value = shownValues[key];
      setGauge(row, held.has(key) ? held.get(key) : value);
      row.dataset.target = value;
      row.setAttribute('aria-label', GAUGE_LABELS[key] + ' ' + value + (value <= GAUGE_WARN ? ', 위험' : ''));
    }
    if (local && state.failed && !renderGauges.failShown) {
      renderGauges.failShown = true;
      const name = GAUGE_LABELS[state.failed.key];
      $('#fail-title').textContent = subject(name) + ' 바닥났어요';
      $('#fail-text').textContent = state.failed.week + '주차에 ' + name + ' 게이지가 0이 되어 기지를 더 운영할 수 없어요. 처음부터 다시 골라 보세요.';
      $('#fail').hidden = false; $('#fail-restart').focus();
    }
  }
  $('#fail-restart').addEventListener('click', () => { location.href = location.pathname + restartQuery; });
  // 왼쪽 주차 탭을 누르면 '현재' 칸 자리에 그 주 요약이 뜬다: 주제 · 목표 · 단계마다 고른 선지 (변화량은 적지 않는다).
  // '현재' 탭을 누르면 게이지·기온·산소 칸으로 돌아온다
  function renderWeekSummary(local) {
    const box = $('#hud-week'), data = summaryWeek && WEEKS[summaryWeek - 1];
    // 요약이 열려 있는 동안은 게이지·기온·산소 칸을 접어 요약이 왼쪽 칸 전체를 쓴다 (닫으면 그대로 돌아온다)
    box.hidden = !data;
    for (const el of document.querySelectorAll('#hud .p-left .stat, #hud-gauges')) el.hidden = Boolean(data);
    if (!data) { box.replaceChildren(); return; }
    const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text != null) el.textContent = text; return el; };
    const title = data.title ?? data.brief?.split('\n').at(-1) ?? '';
    const head = make('p', 'week-head'); head.append(make('b', null, 'W' + summaryWeek), ' ' + title);
    const rows = make('ul', 'week-rows');
    for (const step of data.steps) {
      const chosen = step.id === 'location'
        ? (local && decided.location ? siteLetter(currentSite) + ' ' + COPY[currentSite].title : null)
        : decided[step.id] ? choiceLabel(step.id) : null;
      const row = make('li', chosen ? '' : 'empty');
      row.append(make('small', null, shortName(step)), make('span', null, chosen ?? '아직 고르지 않았어요'));
      rows.append(row);
    }
    box.replaceChildren(head, ...(data.goal ? [make('p', 'week-goal', data.goal)] : []), rows);
  }
  // 1단계 지대 카드는 누르면 그 지역으로 날아가 둘러볼 수 있고, '지대 결정'을 눌러야 다음 단계가 열린다
  let lastStepKey, stepTimer;
  function renderSteps(local) {
    if (local) selection.location = siteLetter(currentSite);
    const sites = $('nav.sites');
    sites.querySelector('.decide')?.remove();
    if (local && !decided.location) sites.append(decideButton('location'));
    sites.hidden = $('#step-location-title').hidden = Boolean(local && decided.location);
    renderStep('module', $('#step-module'), local && decided.location && !decided.module);
    renderStep('oxygen', $('#step-oxygen'), local && decided.module && !decided.oxygen);
    for (const stepId of ['module', 'oxygen']) {
      const nav = $('#step-' + stepId + ' nav');
      if (nav.childElementCount) nav.append(decideButton(stepId));
    }
    // 2주차부터: 지금 주차에서 아직 결정하지 않은 첫 단계를 연다. 앞 주차 선택은 selection 에 그대로 남아 있다
    const { steps } = WEEKS[week - 1], open = local && week > 1 ? steps.find(step => !decided[step.id]) : null;
    renderStep(open?.id, $('#step-week'), Boolean(open));
    if (open) {
      $('#step-week .step-title b').textContent = steps.indexOf(open) + 1;
      $('#step-week .step-title span').textContent = open.label;
      $('#step-week nav').append(decideButton(open.id));
    }
    $('#next-week').hidden = !(local && WEEKS[week] && steps.every(step => decided[step.id]));
    $('#back').hidden = week > 1; // 결정은 되돌릴 수 없다. 2주차부터는 행성으로 돌아가 처음부터 고르지 않는다
    $('#hud').dataset.week = week; // 왼쪽 위 제목의 'WEEK N' (cosmic-fx.js)
    // 단계가 바뀌었으면(위치 → 방식 → 공기 → 주차 선지) 선택 영역이 홀로그램처럼 새로 투사된다
    const stepKey = [!sites.hidden && 'loc', !$('#step-module').hidden && 'module', !$('#step-oxygen').hidden && 'oxygen', open && week + ':' + open.id].filter(Boolean).join('/');
    if (lastStepKey !== undefined && stepKey !== lastStepKey && $('#intro').hidden) {
      const area = $('.p-decision');
      area.classList.remove('step-changing'); void area.offsetWidth; area.classList.add('step-changing');
      clearTimeout(stepTimer); stepTimer = setTimeout(() => area.classList.remove('step-changing'), 1500);
    }
    lastStepKey = stepKey;
    updateBoard(local);
    updateHud(local);
  }
  // 짓는 방식 선지를 누르는 순간부터 고른 에셋이 놓인 곳으로 다가가 천천히 오른쪽으로 돈다.
  // 공기 선지를 누르면 그 장치로, 공기 방식을 결정하면 주거와 산소 장치를 함께 담도록 다시 맞춘다.
  // FOCUS 는 모듈 점을 아직 못 만든 경우의 지대별 자리다 (지역 단위)
  const FOCUS = { plain: [[0, 0.6, 0], 4.2], lavaTube: [[3.6, -3.4, -1.1], 6.5], ridge: [[-1.6, -0.6, 0], 5.5] };
  const FOCUS_ELEVATION = 28 * Math.PI / 180;
  const FOCUS_ZOOM = { plain: 1, lavaTube: 0.6, ridge: 1 }; // 동굴 속은 더 가까이 (벽에 가리지 않게 거리만 줄인다)
  const LOCAL_MIN_DISTANCE = 2.5; // 지역에서 카메라가 다가갈 수 있는 가장 가까운 거리. 6 이면 기지 전체 보기가 이 거리에 막혀 건물이 작게 보였다
  const ORBIT_SPEED = 0.25; // OrbitControls 기준. 2.0 이면 30초에 한 바퀴, 0.25 면 약 4분
  function focusAssets(whole = false) {
    if (mode !== 'local' || transition) return;
    if (currentSite === 'lavaTube' && (caveInterior || localSection)) {
      // 동굴 안에서는 돌 수 없으므로 전체 보기로 나와서 다가간다
      caveInterior = false; localSection = false;
      $('#cave-view').textContent = '동굴 내부로'; $('#section').textContent = '단면 보기';
      buildLocal(currentSite); fadePoints(localPoints, 1); setPose(localPose());
      if (moduleLayer) return syncAssets(); // 봉쇄막은 보기마다 모양이 달라 다시 만든 뒤 그 범위로 다가간다
    }
    // 비출 레이어: 산소를 결정했으면 주거 + 산소, 산소 선지를 골랐으면 그 장치, 아니면 주거 모듈
    // 2주차부터는 방금 더한 장치만 비춘다
    const overlays = [...overlayLayers.values()].slice(week > 1 ? -1 : 0);
    const shown = whole ? [moduleLayer, ...overlayLayers.values()] : week > 1 && overlays.length ? overlays : decided.oxygen ? [moduleLayer, ...overlays] : selection.oxygen && overlays.length ? overlays : [moduleLayer];
    const [anchor, size] = FOCUS[currentSite] ?? FOCUS.plain, center = new THREE.Vector3(...anchor);
    let radius = size;
    const box = new THREE.Box3();
    for (const layer of shown) if (layer) box.union(new THREE.Box3().setFromBufferAttribute(layer.points.geometry.getAttribute('position')));
    if (whole && flowLayer) box.union(new THREE.Box3().setFromBufferAttribute(flowLayer.points.geometry.getAttribute('position')));
    if (!box.isEmpty()) {
      box.getCenter(center);
      radius = Math.max(shown === overlays ? 2.2 : 3, box.getSize(new THREE.Vector3()).length() * 0.75);
    }
    const target = localGroup.localToWorld(center);
    // 지금 보는 방위는 두고, 높이는 FOCUS_ELEVATION 만큼만 올려 비스듬히 내려다본다 (위에서 곧장 보면 모델이 납작해 보인다)
    const up = sites[currentSite].normal, flat = camera.position.clone().sub(controls.target);
    if (shown === overlays && moduleLayer) {
      // 산소 장치를 볼 때는 가까운 주거 모듈 점들의 반대편에서 본다: 모듈이 장치 뒤에 있어 가리지 않는다 (지역 좌표로 잰다)
      const device = localGroup.worldToLocal(target.clone()), p = moduleLayer.points.geometry.getAttribute('position').array;
      const near = new THREE.Vector3();
      let count = 0;
      for (let i = 0; i < p.length; i += 3) {
        if (Math.hypot(p[i] - device.x, p[i + 2] - device.z) > 4) continue;
        near.x += p[i]; near.z += p[i + 2]; count++;
      }
      if (count) {
        const away = new THREE.Vector3(device.x - near.x / count, 0, device.z - near.z / count);
        // 동굴은 절개면 쪽(+z)에서만 안이 보인다
        if (currentSite === 'lavaTube') away.z = Math.max(away.z, Math.hypot(away.x, away.z) * 0.8);
        if (away.lengthSq() > 1e-6) flat.copy(localGroup.localToWorld(device.clone().add(away)).sub(target));
      }
    }
    flat.addScaledVector(up, -flat.dot(up)).normalize();
    const direction = flat.multiplyScalar(Math.cos(FOCUS_ELEVATION)).addScaledVector(up, Math.sin(FOCUS_ELEVATION));
    // 기지 전체 보기: 감싸는 구가 세로·가로 시야 중 좁은 쪽에 여유 15% 를 두고 꼭 들어오는 거리 (멀리 빠져 작아지지 않게)
    const half = Math.min(camera.fov / 2, THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect))) * Math.PI / 180;
    const distance = whole && !box.isEmpty() ? Math.max(box.getSize(new THREE.Vector3()).length() / 2, 2) * 1.15 / Math.sin(half) : radius * 2.3;
    const position = target.clone().addScaledVector(direction, distance * (FOCUS_ZOOM[currentSite] ?? 1) * LOCAL_SCALE);
    focusTween = { fromPosition: camera.position.clone(), fromTarget: controls.target.clone(), position, target, start: performance.now() };
    controls.autoRotate = false;
  }

  // 주차 브리핑: 다음 주로 넘어갈 때 뜨고, 왼쪽 주차 탭이나 브리핑의 탭으로 지난 주 것을 다시 본다
  const showBrief = number => {
    const shown = WEEKS[number - 1];
    // 그 주 전까지 결정한 토큰 (브리핑 아래 칸 위에 보인다)
    const picks = WEEKS.slice(0, number - 1).flatMap(w => w.steps.map(s => ({ week: w.week, choice: decided[s.id] && s.choices.find(c => c.id === selection[s.id]) }))).filter(p => p.choice);
    openBriefing(shown, [...textsFor(shown.situation, selection), ...(number === week ? events.hintFor(week) : [])], week, showBrief, picks);
  };
  // 왼쪽 탭: '현재'는 게이지·기온·산소, W1·W2… 는 그 주차로 돌아가거나 브리핑을 띄우지 않고 그 주 요약을 보여 준다
  $('#hud .tab-now').addEventListener('click', () => { summaryWeek = null; updateHud(mode === 'local' && !transition); });
  document.querySelectorAll('#hud .tab:not(.tab-now)').forEach((tab, i) => tab.addEventListener('click', () => {
    summaryWeek = i + 1; updateHud(mode === 'local' && !transition);
  }));
  $('#next-week').addEventListener('click', async () => {
    if (eventBusy || events.busy()) return;
    eventBusy = true; await events.endOfWeek(week, selection); eventBusy = false; // 그 주 돌발 사건이 있으면 대응을 고른 뒤 넘어간다
    week++; renderSteps(true); syncAssets(); showBrief(week); // 그 주 결산 증감은 선택을 다 끝냈을 때 이미 보여 줬다 (renderGauges)
  });
  // 한 주(w) 동안 게이지가 얼마나 변했는지: (w+1 주 시작 값) − (w 주 시작 값).
  // 게이지는 결정한 선지 · 돌발 사건 · 주차로 매번 다시 계산되므로(gauges.js), w 주 시작 값은 w 주 이전 결정 · 사건만 넣어 다시 구한다
  function weekDelta(w) {
    const earlier = new Set(WEEKS.slice(0, w - 1).flatMap(W => W.steps.map(s => s.id)));
    const decidedBefore = Object.fromEntries(Object.entries(decided).filter(([id]) => earlier.has(id)));
    const start = gaugeState(selection, decidedBefore, w, events.effects().filter(e => e.week < w)).values;
    const end = gaugeState(selection, decided, w + 1, events.effects()).values;
    return Object.fromEntries(GAUGE_KEYS.map(key => [key, Math.max(0, end[key]) - Math.max(0, start[key])]));
  }

  // A와 B는 사용자 표시 위치, C는 기존 위치다. 실제 경위도 자료는 아니다.
  const sun = new THREE.Vector3(PLANET_SUN.x, PLANET_SUN.y, PLANET_SUN.z).normalize();
  const front = new THREE.Vector3(0, 0, 1).addScaledVector(sun, -sun.z).normalize();
  const around = new THREE.Vector3().crossVectors(sun, front).normalize();
  const sites = {};
  for (const name of Object.keys(COPY)) {
    sites[name] = { ...siteFrame(name, definitions[name]), pin: document.querySelector('.pin[data-site="' + name + '"]') };
  }
  // 항성은 시간과 무관하게 같은 세계 좌표에 머문다.
  const starData = { positions: new Float32Array(360 * 3), colors: new Float32Array(360 * 3) };
  const rng = mulberry32(8844), starCenter = sun.clone().multiplyScalar(65);
  for (let i = 0; i < 360; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.55;
    starCenter.clone().addScaledVector(front, Math.cos(a) * r).addScaledVector(around, Math.sin(a) * r).toArray(starData.positions, i * 3);
    starData.colors.set(orange(), i * 3);
  }
  const star = new THREE.Points(geometryFrom(starData), material); scene.add(star);
  const starfield = new THREE.Points(geometryFrom(buildStarfield()), material); scene.add(starfield);
  // 행성 뒤에 있는 배경 별은 가린다. 별빛이 행성 안에 비쳐 보이지 않게 한다.
  const starVector = new THREE.Vector3();
  function backgroundStars(amount) {
    starfield.visible = amount > 0;
    if (!starfield.visible) return;
    const p = starfield.geometry.getAttribute('position').array, c = starfield.geometry.getAttribute('color');
    const base = starfield.geometry.userData.baseColor, distanceSq = camera.position.lengthSq();
    for (let i = 0; i < p.length; i += 3) {
      starVector.set(p[i], p[i + 1], p[i + 2]).sub(camera.position).normalize();
      const towardCenter = -starVector.dot(camera.position);
      const hidden = towardCenter > 0 && distanceSq - towardCenter * towardCenter < 8.15 * 8.15;
      const light = hidden ? 0 : amount;
      c.array[i] = base[i] * light; c.array[i + 1] = base[i + 1] * light; c.array[i + 2] = base[i + 2] * light;
    }
    c.needsUpdate = true;
  }

  function overviewPose() {
    const mobile = hostW < 600;
    return {
      // 2026-11-18 사용자 요청: 데스크톱은 행성을 화면 가운데에, 이전(29)보다 살짝 크게 (전체 화면 배치)
      position: new THREE.Vector3(0, mobile ? 3 : 2, mobile ? 36 : 28),
      target: new THREE.Vector3(0, mobile ? 2.7 : -0.7, 0),
      up: new THREE.Vector3(0, 1, 0)
    };
  }
  function localPose(section = false) {
    return surfacePose(currentSite, sites[currentSite], camera.aspect, section, caveInterior);
  }
  function setPose(pose) {
    controls.dispose();
    camera.position.copy(pose.position); camera.up.copy(pose.up);
    // OrbitControls는 생성 시 위쪽 축을 기억하므로 지역 축이 바뀔 때 다시 연결한다.
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(pose.target);
    controls.enableDamping = true; controls.dampingFactor = 0.09;
    controls.autoRotate = false; controls.enablePan = mode === 'local';
    controls.minDistance = mode === 'local' ? LOCAL_MIN_DISTANCE * LOCAL_SCALE : 18;
    controls.maxDistance = mode === 'local' ? 65 * LOCAL_SCALE : 65;
    controls.update();
  }
  function uiMode(local) {
    document.body.classList.toggle('local', local);
    $('#local-nav').hidden = !local;
    $('#cave-view').hidden = !local || currentSite !== 'lavaTube';
    $('#cave-view').textContent = caveInterior ? '동굴 전체 보기' : '동굴 내부로';
    $('#planet-labels').hidden = local;
    $('#landmark').hidden = !local;
    if (local) {
      const text = COPY[currentSite];
      $('#landmark').replaceChildren(document.createTextNode(text.tag));
      if (text.sub) { const sub = document.createElement('small'); sub.textContent = text.sub; $('#landmark').appendChild(sub); }
      $('#interaction').textContent = '드래그 회전 · 휠 확대 · 우클릭 이동';
    } else {
      $('#interaction').textContent = '행성 위 A · B · C를 선택해 접근하세요';
      $('#build-time').textContent = '';
    }
    document.querySelectorAll('.site[data-site]').forEach(button => {
      const active = local && button.dataset.site === currentSite;
      button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
    });
    renderSteps(local && !transition);
  }
  function blockButtons(blocked) {
    document.querySelectorAll('[data-site], #back, #section, #cave-view, .choice, .decide').forEach(button => button.disabled = blocked);
  }
  function beginFlight(destination, returning = false, extras = {}) {
    controls.enabled = false;
    controls.enableDamping = false; controls.update(); controls.enableDamping = true;
    transition = prepareFlight({
      start: performance.now(), returning, destination, ...extras,
      fromPosition: camera.position.clone(), fromTarget: controls.target.clone(),
      fromQuaternion: camera.quaternion.clone(), toQuaternion: poseQuaternion(destination.position, destination.target, destination.up)
    });
    const incoming = returning ? planet : localPoints;
    incoming.visible = false;
    blockButtons(true); $('#travel-status').hidden = false;
    $('#travel-status').textContent = returning ? '궤도 시점으로 이동 중' : 'SITE ' + COPY[currentSite].letter + ' / 이동 중';
    $('#planet-labels').hidden = true; $('#landmark').hidden = true;
  }
  function buildLocal(name) {
    const start = performance.now();
    const inside = name === 'lavaTube' && caveInterior && !localSection;
    const key = name + (inside ? ':interior' : '');
    let data = cache.get(key), cached = Boolean(data);
    if (!data) {
      data = BUILDERS[name](POINT_COUNT, { ...definitions[name], view: inside ? 'interior' : 'section' });
      // 동굴 내부에서는 주변 지형이 보이지 않으므로 붙이지 않는다.
      const { animate } = data; // 얼음 해안처럼 스스로 움직이는 지형 (coldLands.js iceMotion)
      if (!inside) data = joinPoints(data, buildSurroundings(name, definitions[name])); // 동굴도 주변 땅은 앞쪽까지 다 그린다 (2026-11-11)
      if (animate) data.animate = animate;
      cache.set(key, data);
    }
    const total = data.positions.length / 3, elapsed = performance.now() - start;
    if (localPoints) { localGroup.remove(localPoints); localPoints.geometry.dispose(); }
    localPoints = new THREE.Points(geometryFrom(data), material); localGroup.add(localPoints);
    localPoints.userData.animate = data.animate;
    const site = sites[name]; localGroup.position.copy(site.position); localGroup.quaternion.copy(site.rotation);
    localGroup.visible = true; fadePoints(localPoints, 0);
    $('#build-time').textContent = '';
    window.terrainDiagnostics = { site: name, count: total, buildMs: elapsed, relief: definitions[name].relief, materialCount: 1, cached };
  }
  function selectSite(name) {
    if (transition) return;
    if (mode === 'local') {
      if (currentSite === name) return;
      return switchLocalSite(name);
    }
    clearAssets();
    currentSite = name; localSection = false; caveInterior = false; $('#section').textContent = '단면 보기'; // 용암동굴도 옆 단면(동굴 전체 보기)부터 (2026-12-01 사용자). '동굴 내부로'로 들어간다
    buildLocal(name); beginFlight(localPose());
  }
  function switchLocalSite(name) {
    clearAssets(); renderSteps(false);
    const startTarget = controls.target.clone();
    const outgoing = new THREE.Group();
    outgoing.position.copy(localGroup.position); outgoing.quaternion.copy(localGroup.quaternion); outgoing.scale.copy(localGroup.scale);
    outgoing.add(localPoints); scene.add(outgoing); localPoints = null;
    // 출발 지형은 제자리에 남겨 둔다. 카메라가 실제로 이동하며 시야에서 멀어진다.
    currentSite = name; localSection = false; caveInterior = false;
    $('#section').textContent = '단면 보기'; buildLocal(name);
    const destination = localPose();
    const transit = new THREE.Points(geometryFrom(buildTransitSurface(startTarget, destination.target)), material);
    scene.add(transit); fadePoints(transit, 0);
    planet.visible = false;
    beginFlight(destination, false, { kind: 'site', outgoing, transit });
  }
  function returnToPlanet() {
    if (transition || mode === 'planet') return;
    clearAssets(); renderSteps(false);
    fadePoints(planet, 0);
    beginFlight(overviewPose(), true);
  }
  document.querySelectorAll('[data-site]').forEach(button => button.addEventListener('click', () => selectSite(button.dataset.site)));
  $('#back').addEventListener('click', () => returnToPlanet());
  $('#brand-home').addEventListener('click', event => { event.preventDefault(); returnToPlanet(); });
  $('#section').addEventListener('click', () => {
    if (transition) return;
    localSection = !localSection;
    if (currentSite === 'lavaTube') { buildLocal(currentSite); fadePoints(localPoints, 1); syncAssets(); }
    setPose(localPose(localSection));
    $('#section').textContent = localSection ? '투시 보기' : '단면 보기';
  });
  $('#cave-view').addEventListener('click', () => {
    if (transition) return;
    caveInterior = !caveInterior; localSection = false;
    $('#section').textContent = '단면 보기';
    $('#cave-view').textContent = caveInterior ? '동굴 전체 보기' : '동굴 내부로';
    buildLocal(currentSite); fadePoints(localPoints, 1); syncAssets();
    setPose(localPose());
  });
  // 키보드: 아래 줄 안내(선택 ◀ ▶ · 확정 OK)대로 ◀ ▶ 로 지금 보이는 카드를 고르고 Enter 로 결정 버튼을 누른다
  const visibleNow = element => element && !element.disabled && element.offsetParent !== null;
  document.addEventListener('keydown', event => {
    const blocked = !$('#intro').hidden || !$('#crew-modal').hidden || !$('#fail').hidden || [...document.querySelectorAll('.data-modal')].some(modal => !modal.hidden);
    if (event.key === 'Escape') { if (!blocked) returnToPlanet(); return; }
    if (blocked || transition || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.('input, textarea, select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // 육각 토큰판이면 지금 고를 수 있는 토큰, 아니면 보이는 글 카드 사이를 옮겨 다닌다
      const tokens = [...document.querySelectorAll('#hex-board .hb-node.can')];
      const cards = tokens.length ? tokens : [...document.querySelectorAll('#hud .cards .site')].filter(visibleNow);
      if (!cards.length) return;
      event.preventDefault();
      const now = cards.findIndex(card => card.classList.contains('active') || card.classList.contains('s-chosen'));
      const next = now < 0 ? (event.key === 'ArrowRight' ? 0 : cards.length - 1) : (now + (event.key === 'ArrowRight' ? 1 : -1) + cards.length) % cards.length;
      const id = cards[next].dataset.id;
      cards[next].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      (id ? document.querySelector(`#hex-board .hb-node[data-id="${CSS.escape(id)}"]`) : cards[next])?.focus({ preventScroll: true });
    } else if (event.key === 'Enter') {
      const button = [...document.querySelectorAll('#hud .decide')].find(visibleNow);
      if (!button) return;
      event.preventDefault(); button.click();
    }
  });
  onQuality(scale => renderer.setPixelRatio(pixelRatio() * scale));
  new ResizeObserver(() => {
    const w = hostW = host.clientWidth, h = hostH = host.clientHeight;
    renderer.setPixelRatio(pixelRatio() * qualityScale());
    renderer.setSize(w, h); camera.aspect = w / h; camera.clearViewOffset(); camera.updateProjectionMatrix(); // 사건 연출 중 밀어 둔 시야도 창 크기가 바뀌면 푼다
    if (!transition) setPose(mode === 'planet' ? overviewPose() : localPose(localSection));
  }).observe(host);
  // 주소 뒤에 ?week=2&site=lavaTube 를 붙이면 그 주차부터 바로 본다. 앞 주차는 단계마다 첫 선지를 고른 것으로 친다
  const jump = new URLSearchParams(window.startParams ?? location.search);
  let startWeek = Number(jump.get('week')) || 1;
  function jumpToWeek() {
    for (const { steps } of WEEKS.slice(0, startWeek - 1)) for (const step of steps) {
      selection = choose(selection, step.id, step.id === 'location' ? siteLetter(currentSite) : availableChoices(step.id, selection)[0].id);
      decided[step.id] = true;
    }
    week = startWeek; startWeek = 1;
    renderSteps(true); syncAssets(); showBrief(week);
  }
  if (WEEKS[startWeek - 1] && startWeek > 1) selectSite(COPY[jump.get('site')] ? jump.get('site') : Object.keys(COPY)[0]);
  const projected = new THREE.Vector3(), temporary = new THREE.Vector3();
  function labels() {
    if (!transition && mode === 'planet') {
      for (const info of Object.values(sites)) {
        projected.copy(info.position).project(camera);
        const facing = temporary.copy(camera.position).sub(info.position).dot(info.normal) > 0;
        const x = (projected.x + 1) * hostW / 2, y = (1 - projected.y) * hostH / 2;
        const visible = facing && projected.z < 1 && x > 20 && x < hostW - 45 && y > 25 && y < hostH - 40;
        if (info.shown !== visible) info.pin.style.visibility = (info.shown = visible) ? 'visible' : 'hidden';
        if (info.x !== x || info.y !== y) { info.x = x; info.y = y; info.pin.style.left = x + 'px'; info.pin.style.top = y + 'px'; } // 움직였을 때만 쓴다
      }
    }
    if (!transition && mode === 'local') {
      temporary.set(...COPY[currentSite].position);
      localGroup.localToWorld(temporary); projected.copy(temporary).project(camera);
      const x = (projected.x + 1) * hostW / 2, y = (1 - projected.y) * hostH / 2, mark = $('#landmark');
      if (moduleLayer) { if (mark.style.display !== 'none') mark.style.display = 'none'; return; } // 건물이 서면 늘 숨는다 → 자리를 재지 않는다
      // 주거 모듈이 놓이면 지명 표지는 건물 위에 겹치므로 숨긴다. 왼쪽 위 제목·설명 글과 겹쳐도 숨긴다
      const head = $('.heading'), underHeading = !!head && x < head.offsetLeft + head.offsetWidth + 10 && y - 54 < head.offsetTop + head.offsetHeight;
      mark.style.display = !underHeading && projected.z < 1 && x > 30 && x < hostW - 150 && y > 160 ? 'block' : 'none';
      mark.style.left = x + 8 + 'px'; mark.style.top = y - 54 + 'px';
    }
  }
  controls.minDistance = 18; controls.maxDistance = 65;
  setPose(overviewPose()); uiMode(false);
  function prepareProjection() {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
  // 사람 배치 실험 (src/people.js, 2026-11-14 사용자 허락으로 main.js 에 연결만 더함): 장면·카메라·지금 지대·집 자리·결정한 선지·주차·세워진 장치 자리만 건넨다
  const people = createPeople({ host, camera, parent: localGroup, material, geometryFrom,
    getState: () => ({ site: currentSite, active: mode === 'local' && !transition, homes: moduleLayer?.data.homes ?? [], stats: sumStats(), decided, week, livingHistory,
      devices: [...overlayLayers].map(([id, layer]) => ({ id, week: layer.week, spots: layer.data.spots ?? [], radii: (layer.data.footprints ?? []).map(f => f.r) })) }) });
  // 돌발 사건 3D 연출 (src/eventStage.js, 2026-11-27): 장면 손잡이만 건네고, 사건 창(events.js)이 시작·대응·끝을 알린다
  let flowDim = 1, terrainDim = 1, stageReturn = null;
  const eventStage = createEventStage({
    reducedMotion,
    ready: () => mode === 'local' && !transition && Boolean(moduleLayer),
    // 사건 직전에 기다린다: 브리핑 창이 열려 있으면 닫힐 때까지(blocked), 카메라 이동·건물이 나타나는 중이면 멈출 때까지(idle)
    blocked: () => !$('#intro').hidden,
    idle: () => mode !== 'local' || (!transition && !focusTween && !reveals.length),
    layers: () => [moduleLayer && { id: 'module', ...moduleLayer }, ...[...overlayLayers].map(([id, layer]) => ({ id, ...layer }))].filter(Boolean),
    flows: () => flowLayer?.flows ?? [],
    ground: (x, z) => floorAt(currentSite, x, z),
    people: () => people.spots(),
    tint: tintLayer,
    linear(srgb) {
      const out = new Float32Array(srgb.length);
      for (let i = 0; i < out.length; i += 3) { color.setRGB(srgb[i], srgb[i + 1], srgb[i + 2], THREE.SRGBColorSpace); color.toArray(out, i); }
      return out;
    },
    addPoints(data, weight = 0) {
      const geometry = geometryFrom({ ...data, positions: data.positions.slice() }, weight);
      if (data.weights) geometry.setAttribute('lineWeight', new THREE.BufferAttribute(data.weights, 1));
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false; points.visible = false; assetGroup.add(points);
      return points;
    },
    removePoints(points) { assetGroup.remove(points); points.geometry.dispose(); },
    dimFlows(k) { flowDim = k; },
    dimFaces(k) { faceMaterial.opacity = FACE_OPACITY * k; },
    dimTerrain(k) {
      if (!localPoints || k === terrainDim || Math.abs(k - terrainDim) < 0.004 && k !== 1) return;
      terrainDim = k; fadePoints(localPoints, k);
    },
    // 고장 난 곳으로: 지금 보는 방위는 두고 비스듬히 내려다본다. 넓은 화면에서는 카드가 오른쪽을 가리므로 장면을 왼쪽으로 민다
    // centered: 옆에 카드가 없을 때 (엔딩) 장면을 밀지 않고 가운데에 둔다
    focus(center, distance, centered = false) {
      stageReturn ??= { position: camera.position.clone(), target: controls.target.clone() };
      const target = localGroup.localToWorld(new THREE.Vector3(...center)), up = sites[currentSite].normal;
      const flat = camera.position.clone().sub(controls.target); flat.addScaledVector(up, -flat.dot(up)).normalize();
      const direction = flat.multiplyScalar(Math.cos(FOCUS_ELEVATION)).addScaledVector(up, Math.sin(FOCUS_ELEVATION));
      const position = target.clone().addScaledVector(direction, distance * (host.clientWidth > 760 ? 1 : 1.5) * (FOCUS_ZOOM[currentSite] ?? 1) * LOCAL_SCALE);
      focusTween = { fromPosition: camera.position.clone(), fromTarget: controls.target.clone(), position, target, start: performance.now() };
      controls.autoRotate = false;
      if (centered) camera.clearViewOffset();
      else if (host.clientWidth > 760) camera.setViewOffset(host.clientWidth, host.clientHeight, Math.min(230, host.clientWidth * 0.17), 0, host.clientWidth, host.clientHeight);
      else camera.setViewOffset(host.clientWidth, host.clientHeight, 0, host.clientHeight * 0.18, host.clientWidth, host.clientHeight);
    },
    restore() {
      camera.clearViewOffset();
      if (stageReturn && mode === 'local' && !transition)
        focusTween = { fromPosition: camera.position.clone(), fromTarget: controls.target.clone(), position: stageReturn.position, target: stageReturn.target, start: performance.now() };
      stageReturn = null;
    },
    toward(local) { // 그 자리에서 카메라 쪽 (지역 좌표 바닥 방향). 낙석이 건물 뒤에 가려지지 않게
      const c = localGroup.worldToLocal(camera.position.clone()), dx = c.x - local[0], dz = c.z - local[2], l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    },
    project(local) {
      const v = localGroup.localToWorld(new THREE.Vector3(...local)).project(camera);
      if (v.z > 1) return null;
      const rect = host.getBoundingClientRect();
      return [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height];
    }
  });
  events.setStage(eventStage);
  window.terrainEnding.stage = eventStage; // 엔딩의 장면 컷 · 원인 장치 짚기 (src/ending.js, 2026-12-13 사용자 요청으로 연결만 더함)
  // ── 도착 브리핑: 창밖으로 다가오는 행성 (2026-12-02 사용자 요청) ──
  // 1주차 브리핑 동안 바로 이 게임 행성을, 우주선 창밖처럼 멀리 오른쪽에서 천천히 다가오게 보여 준다 (holo-intro.js 'brief:planet').
  // 같은 날 사용자 요청으로 멈출 자리를 바꿈: 게임 첫 화면과 같은 크기로, 화면 오른쪽 끝에 절반쯤 걸쳐 보인다.
  // '선택 시작'('brief:launch')이면 그 자리에서 그대로 옆으로 밀려 게임 첫 화면 자리(overviewPose)로 이어지고, 그 뒤 평소처럼 조작한다
  // 다시 수정 (사용자 요청): 축소 · 확대 느낌 없이 — 행성은 그대로 있고 우리 시야(카메라 방향)가 돈다.
  //   등장(14초): 시야가 왼쪽을 보고 있다가 아주 천천히 오른쪽으로 돌아, 행성이 오른쪽 끝에서 스르르 들어와 절반쯤 걸친 채 멈춘다 (크기는 4%만 다가옴).
  //   선택 시작: 시야가 행성 쪽으로 돌아가며(살짝 기울었다 펴짐) 행성이 가운데로 온다
  // 2026-12-06 사용자 요청: 행성을 더 크게, 다가오는 것처럼 — 멀리(거리 1.9배)서 시작해 첫 화면보다 가까이(0.6배, 사용자: 대사 뒤로 와도 괜찮음) 다가와 멈춘다. 선택 시작이면 원래 거리로 돌아간다
  const ENTER_MS = 10000, APPROACH_MS = 35000, LAUNCH_MS = 2200, ROLL = THREE.MathUtils.degToRad(4), FAR = 1.1, CLOSE = 0.45, EDGE_OUT = 1.1; // 12-06: 화면 안으로는 10초에 들어오고, 다가오기는 35초 동안, 처음부터 크게(1.1배) — 시야를 돌리면 이미 큰 행성이 서서히 보임 (대사 5장을 읽는 동안 천천히)
  let arrival = null;
  document.addEventListener('brief:planet', () => { arrival ??= { start: performance.now() }; });
  document.addEventListener('brief:launch', () => { if (arrival) arrival.launch ??= performance.now(); });
  const arrivalTarget = new THREE.Vector3(), arrivalLook = new THREE.Vector3(), worldUp = new THREE.Vector3(0, 1, 0);
  /** 브리핑 중 카메라. 배경 별(3D) 밝기를 돌려준다 (브리핑 동안은 흐르는 별 그림이 따로 있어 0) */
  function arrivalFrame(time) {
    const home = overviewPose(), near = home.position.distanceTo(home.target);
    const halfWide = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect); // 화면 가로 절반의 각도
    const since = time - arrival.start, ease = x => Math.sin(clamp(x) * Math.PI / 2); // 천천히 들어와 더 천천히 멈춘다
    const e = reducedMotion ? 1 : ease(since / ENTER_MS), a = reducedMotion ? 1 : ease(since / APPROACH_MS);
    const l = arrival.launch == null ? 0 : reducedMotion ? 1 : smooth(0, 1, (time - arrival.launch) / LAUNCH_MS);
    const dist = (FAR + (CLOSE - FAR) * a) * (1 - l) + l; // 다가오는 속도도 끝으로 갈수록 느려진다
    const edge = halfWide * EDGE_OUT, outside = halfWide + Math.asin(Math.min(1, (PLANET_RADIUS * 1.15) / (near * dist))); // 행성 가운데가 오른쪽 끝 / 행성이 완전히 화면 밖
    let yaw = outside + (edge - outside) * e, roll = 0, amount = 0; // 화면 안으로는 먼저 들어오고, 그 뒤로도 계속 다가온다
    camera.position.copy(home.position).sub(home.target).multiplyScalar(dist).add(home.target);
    if (arrival.launch != null) {
      yaw *= 1 - l; roll = -ROLL * Math.sin(Math.PI * l); amount = l;
      if (l >= 1) { arrival = null; setPose(home); return 1; }
    }
    // 행성 쪽 방향에서 yaw 만큼 왼쪽으로 돌린 곳을 본다 (행성은 그만큼 화면 오른쪽에)
    arrivalLook.copy(home.target).sub(camera.position).applyAxisAngle(worldUp, yaw).add(camera.position);
    camera.up.copy(worldUp); camera.lookAt(arrivalLook); camera.rotateZ(roll);
    controls.target.copy(home.target);
    return amount;
  }
  // ── 2주차부터의 브리핑: 시야가 뒤로 · 위로 물러나 현장을 넓게 비춘다 (2026-12-03 사용자 요청, intro.js 'brief:wide') ──
  // 물러난 뒤에는 아주 천천히 둘레를 돈다. 브리핑을 닫으면('brief:wide-end') 지금 자리에서 원래 시점으로 돌아온다
  const BRIEF_WIDE = 1.7, BRIEF_RISE = 0.4; // 2026-12-05 사용자: 2.6배는 너무 멀다 → 1.7배
  let briefWide = null;
  document.addEventListener('brief:wide', () => {
    if (transition || briefWide) return;
    focusTween = null;
    const target = controls.target.clone(), position = camera.position.clone(), away = position.clone().sub(target);
    const to = target.clone().addScaledVector(away, BRIEF_WIDE); to.y += away.length() * BRIEF_RISE;
    briefWide = { target, home: position, from: position.clone(), to, start: performance.now(), ms: reducedMotion ? 0 : 2400, back: false, max: controls.maxDistance, auto: controls.autoRotate };
    controls.maxDistance = Infinity; controls.enabled = false;
  });
  document.addEventListener('brief:wide-end', () => {
    if (!briefWide || briefWide.back) return;
    Object.assign(briefWide, { from: camera.position.clone(), to: briefWide.home, start: performance.now(), ms: reducedMotion ? 0 : 1500, back: true });
  });
  function briefWideFrame(time) {
    const b = briefWide, t = b.ms ? clamp((time - b.start) / b.ms) : 1, e = t * t * (3 - 2 * t);
    if (!b.back && t >= 1 && !reducedMotion) { // 물러난 뒤: 둘레를 천천히 돈다
      camera.position.copy(b.to).sub(b.target).applyAxisAngle(worldUp, (time - b.start - b.ms) * 0.00003).add(b.target);
    } else camera.position.lerpVectors(b.from, b.to, e);
    controls.target.copy(b.target); camera.lookAt(b.target);
    if (b.back && t >= 1) { controls.maxDistance = b.max; controls.enabled = true; controls.autoRotate = b.auto; briefWide = null; controls.update(); }
  }
  const drawNow = renderGate(); // 프롤로그에 가려진 동안은 1초에 한 번만 그린다 (coverage.js)
  function frame(time) {
    requestAnimationFrame(frame);
    let backgroundAmount = mode === 'planet' ? 1 : 0;
    if (transition) {
      const flight = transition;
      const timing = transitionTiming(time - flight.start, flight.kind, reducedMotion);
      const sample = flightSample(flight, timing.travel);
      camera.position.copy(sample.position); camera.quaternion.copy(sample.quaternion);
      controls.target.copy(sample.target);
      const incoming = flight.returning ? planet : localPoints;
      const outgoing = flight.kind === 'site' ? flight.outgoing.children[0] : flight.returning ? localPoints : planet;
      const localAmount = flight.kind === 'site' ? 1 : flight.returning ? 1 - timing.travel : timing.travel;
      material.size = POINT_SIZE * Math.exp(Math.log(LOCAL_SCALE) * smooth(0.25, 0.98, localAmount));
      backgroundAmount = flight.kind === 'site' ? 0 : flight.returning ? timing.travel : 1 - timing.travel;
      if (timing.phase === 'travel' || timing.phase === 'settle') {
        incoming.visible = false;
        fadePoints(outgoing, 1 - smooth(0.45, 0.98, timing.travel));
        if (flight.transit) fadePoints(flight.transit, smooth(0, 0.12, timing.travel) * (1 - smooth(0.8, 1, timing.travel)));
      } else {
        if (!flight.arrived) {
          flight.arrived = true;
          outgoing.visible = false; if (flight.transit) flight.transit.visible = false;
          incoming.visible = true;
          uiMode(!flight.returning); $('#landmark').hidden = true;
          $('#travel-status').textContent = flight.returning ? '행성 홀로그램 구성 중' : 'SITE ' + COPY[currentSite].letter + ' / 홀로그램 구성 중';
        }
        prepareProjection();
        assemblePoints(incoming, timing.render, flight.returning ? 'out' : 'in');
      }
      stage.dataset.phase = timing.phase;
      stage.dataset.render = timing.render.toFixed(3);
      stage.dataset.camera = camera.position.toArray().map(v => v.toFixed(6)).join(',');
      if (timing.phase === 'done') {
        mode = flight.returning ? 'planet' : 'local';
        planet.visible = mode === 'planet'; localGroup.visible = mode === 'local';
        material.size = POINT_SIZE * (mode === 'local' ? LOCAL_SCALE : 1);
        fadePoints(incoming, 1);
        if (flight.outgoing) { flight.outgoing.children[0].geometry.dispose(); scene.remove(flight.outgoing); }
        if (flight.transit) { flight.transit.geometry.dispose(); scene.remove(flight.transit); }
        setPose(flight.destination); controls.enabled = true;
        transition = null; blockButtons(false); uiMode(mode === 'local'); $('#travel-status').hidden = true;
        if (mode === 'local' && startWeek > 1) jumpToWeek();
      }
    } else {
      if (focusTween) {
        const t = clamp((time - focusTween.start) / 1400), e = t * t * (3 - 2 * t);
        camera.position.lerpVectors(focusTween.fromPosition, focusTween.position, e);
        controls.target.lerpVectors(focusTween.fromTarget, focusTween.target, e);
        if (t >= 1) { focusTween = null; controls.autoRotate = !reducedMotion; controls.autoRotateSpeed = ORBIT_SPEED; }
      }
      if (arrival && mode === 'planet') backgroundAmount = arrivalFrame(time); else if (briefWide) briefWideFrame(time); else controls.update();
      stage.dataset.phase = 'idle';
      if (pastFades.size && $('#intro').hidden) {
        for (const layer of pastFades) {
          layer.fade.start ??= time;
          if (layer.mesh) layer.mesh.visible = true;
          const progress = clamp((time - layer.fade.start) / PAST_FADE_MS);
          fadePoints(layer.points, 1 - smooth(0, 1, progress));
          if (progress >= 1) { pastFades.delete(layer); delete layer.fade; fadePoints(layer.points, 1); showPast(layer, true); }
        }
      }
      // 움직이는 지형 (얼음 해안의 빙산·유빙)
      if (mode === 'local' && localPoints?.userData.animate && !reducedMotion) {
        localPoints.userData.animate(localPoints.geometry.getAttribute('position').array, time / 1000);
        localPoints.geometry.getAttribute('position').needsUpdate = true;
      }
      if (flowLayer) {
        const geometry = flowLayer.points.geometry, position = geometry.getAttribute('position'), colorAttr = geometry.getAttribute('color');
        const appear = clamp((time - flowLayer.start) / FLOW_APPEAR_MS);
        flowLayer.animate(position.array, colorAttr.array, geometry.userData.baseColor, reducedMotion ? 0 : time / 1000, appear * flowDim);
        position.needsUpdate = true; colorAttr.needsUpdate = true;
      }
      for (const [points, motion] of motions) {
        const geometry = points.geometry, position = geometry.getAttribute('position'), colorAttr = geometry.getAttribute('color');
        const done = motion.animate(position.array, colorAttr.array, geometry.userData.baseColor, reducedMotion ? Infinity : time - motion.start);
        position.needsUpdate = true; colorAttr.needsUpdate = true;
        if (done) motions.delete(points);
      }
      if (reveals.length) {
        prepareProjection();
        for (let i = reveals.length - 1; i >= 0; i--) {
          const progress = clamp((time - reveals[i].start) / REVEAL_MS);
          assemblePoints(reveals[i].points, progress, 'in');
          if (progress >= 1) reveals.splice(i, 1);
        }
      }
    }
    backgroundStars(backgroundAmount);
    stage.dataset.mode = transition ? transition.kind === 'site' ? 'travelling' : 'flying' : mode;
    stage.dataset.site = currentSite ?? '';
    people.frame(time);
    eventStage.frame(time);
    if (drawNow(time)) { renderer.render(scene, camera); labels(); pickPast(); if (!gameCovered()) qualityTick(time); }
  }
  requestAnimationFrame(frame);
} catch (error) {
  $('#error').hidden = false;
  $('#error').textContent = '3D 모델을 시작할 수 없습니다. WebGL 지원을 확인해 주세요. ' + error.message;
  console.error(error);
}
