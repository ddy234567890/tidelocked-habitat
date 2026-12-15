// npm run build 후 Chrome과 playwright-core가 있는 환경에서 node tests/travel.browser.mjs
// 행성 탐색까지 건너뛰고 실제 확인창, 페이지 전환, 오디오 재생을 검사한다.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';

function watchWarp() {
  window.sounds = [];
  // 새 페이지는 디코딩 전이라 HTML 오디오를 쓸 수 있다.
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (this.src.includes('sfx-warp')) {
      this.addEventListener('playing', () => window.sounds.push('media'), { once: true });
    }
    return play.apply(this, args);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (Math.abs(this.playbackRate.value - 0.9) < 0.001) window.sounds.push(this.context);
    return start.apply(this, args);
  };
}

const server = await preview({ preview: { host: '127.0.0.1', port: 5283 } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  for (const planet of ['c', 'b']) {
    const viewport = planet === 'c' ? { width: 390, height: 790 } : { width: 1200, height: 740 };
    const page = await browser.newPage({ viewport });
    await page.addInitScript(watchWarp);
    await page.route('**/prologue-access.html*', async route => {
      const response = await route.fetch();
      const pick = `window.pickTest=()=>{st.scene='${planet}';st.sel=null;renderInfo();document.querySelector('#pick').click()};`;
      const body = (await response.text()).replace('resize();buildMarks();renderInfo();raf=', pick + '$&');
      await route.fulfill({ response, body });
    });
    await page.goto(server.resolvedUrls.local[0] + '?video=0', { waitUntil: 'domcontentloaded' });
    const frame = page.frameLocator('iframe[src*="prologue-access"]');
    await frame.locator('#guest').waitFor({ state: 'attached' });
    await frame.locator('body').evaluate(() => window.pickTest());
    await frame.locator('#askYes').waitFor();
    assert.equal(await frame.locator('#info .r').count(), 1);
    assert.equal(await frame.locator('#info .r.lv .v').textContent(), planet === 'b' ? '쉬움' : '어려움');
    assert.match(await frame.locator('#ask').evaluate(el => getComputedStyle(el).backdropFilter), /blur\(10px\)/);
    assert.equal(await frame.locator('#askRows .r').count(), 4);
    assert.equal(await frame.locator('#askT').textContent(), '티가든 ' + planet + '로 출발할까요?');
    await frame.locator('#askNo').click();
    assert.equal(await frame.locator('#ask').isVisible(), false);
    await frame.locator('body').evaluate(() => window.pickTest());
    await frame.locator('#askYes').click();
    await page.locator('.hw-stage').waitFor();
    await page.waitForFunction(() => window.sounds.some(x => x === 'media' || x.state === 'running'), null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.sounds.length), 1);
    console.log(planet, '출발 확인 및 도약음 통과');
    await page.close();
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
