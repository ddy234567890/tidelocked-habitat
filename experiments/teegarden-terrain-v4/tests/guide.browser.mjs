// Playwright를 사용할 수 있는 환경에서 빌드 미리보기 주소를 전달한다.
// node tests/guide.browser.mjs http://127.0.0.1:4173/
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const planet of ['b', 'c']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const url = new URL(process.argv[2]);
    url.search = new URLSearchParams({ intro: 0, prologue: 0, guide: 1, planet });
    await page.goto(url.href);
    const title = page.locator('#guide-title');
    const start = await title.innerText();
    await page.mouse.click(12, 12);
    assert.equal(await title.innerText(), start);
    await page.click('.guide-next');
    for (const id of ['location', 'module', 'oxygen']) {
      await page.waitForSelector(`.hb-node.can[data-step="${id}"]`);
      const prompt = await title.innerText();
      await page.locator(`.hb-node.can[data-step="${id}"]`).first().click();
      await page.waitForSelector('body.guide-ready');
      // 예전 안내의 650ms 자동 전환을 재현한다.
      await page.waitForTimeout(1100);
      assert.equal(await title.innerText(), prompt);
      await page.click('.hb-decide');
      if (id === 'location') {
        await page.waitForSelector('.guide-person:not([hidden])');
        const point = await page.locator('.guide-person').boundingBox();
        await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
        await page.click('#crew-open.guide-target');
        await page.waitForSelector('#crew-modal:not([hidden])');
        await page.click('#crew-close.guide-target');
      }
    }
    await page.click('.p-left .tab:not(.tab-now).guide-target');
    await page.waitForSelector('#hud-week:not([hidden])');
    await page.click('.tab-now.guide-target');
    await page.click('.guide-next');
    assert.ok(await page.locator('.guide').isHidden());
    assert.equal(await page.locator('.hb-steps .ok:not([data-k="all"])').count(), 3);
    await page.click('.hb-decide');
    await page.waitForSelector('#intro:not([hidden])');
    await page.goto(url.href);
    await page.click('.guide-next');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.guide').isHidden());
    assert.equal(await page.locator('.hb-steps .ok').count(), 0);
    await page.close();
  }
} finally {
  await browser.close();
}
