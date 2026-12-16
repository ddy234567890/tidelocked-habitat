// 여는 과정 최적화 (2026-12-16): 얼굴 계산을 나눠 해도 값이 같은지 · 해상도 조절 판정 · 터치 노트북 허용
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { rigScan, rigScanSteps, estimateLandmarks } from '../src/face/scanRig.js';
import { spread } from '../src/face/spread.js';
import { createGovernor } from '../src/quality.js';
import { canPlay } from '../src/gameAccess.js';

const head = () => { const g = new THREE.SphereGeometry(1, 48, 36); g.scale(0.8, 1.1, 0.9); return new THREE.Mesh(g, new THREE.MeshBasicMaterial()); };
const one = head(), two = head(), lm = estimateLandmarks(one.geometry);
rigScan(one, lm);
let turns = 0; const steps = rigScanSteps(two, lm), count = { next() { turns++; return steps.next(); } };
await spread(count);
assert.ok(turns > 100, '계산이 잘게 나뉜다');
for (const kind of ['position', 'normal']) one.geometry.morphAttributes[kind].forEach((a, i) => assert.deepEqual(a.array, two.geometry.morphAttributes[kind][i].array));
assert.deepEqual(one.geometry.getAttribute('fxMask').array, two.geometry.getAttribute('fxMask').array);

const feed = (g, ms, n) => { for (let i = 0; i < n; i++) g.push(ms); return g.step; };
assert.equal(feed(createGovernor(), 16.7, 2000), 0, '60fps 면 그대로');
assert.equal(feed(createGovernor(), 33.4, 2000), 0, '낮춰도 안 빨라지면(30Hz 화면 등) 원래대로 돌아온다');
const g = createGovernor(), cost = [60, 42, 30, 22];
for (let i = 0; i < 2000; i++) g.push(cost[g.step]);
assert.equal(g.step, 3, '픽셀이 무거운 컴퓨터는 낮춘 채로 남는다');

const all = () => true, none = () => false;
const win = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', platform: 'Win32' };
assert.equal(canPlay({ ...win, maxTouchPoints: 10 }, all), true, '터치스크린 윈도우 노트북');
assert.equal(canPlay({ ...win, maxTouchPoints: 0 }, none), true, '원격 접속처럼 마우스가 안 잡히는 윈도우');
assert.equal(canPlay({ userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)', platform: 'Linux x86_64', maxTouchPoints: 10 }, all), true, '크롬북');
assert.equal(canPlay({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', platform: 'MacIntel', maxTouchPoints: 5 }, all), false, '아이패드 데스크톱 모드');
assert.equal(canPlay({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140', platform: 'Linux armv81', maxTouchPoints: 5 }, all), false, '안드로이드 데스크톱 모드');
assert.equal(canPlay({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Linux armv8l', maxTouchPoints: 5 }, all), false, '윈도우로 속인 안드로이드');
console.log('PASS: 얼굴 계산 나누기 · 해상도 조절 · PC 판별');
