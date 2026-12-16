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
      // 결정하기 전까지 모든 선지를 눌러 볼 수 있고, 다 눌러 보면 결정 버튼이 밝아진다
      const ids = await page.locator(`.hb-node.can[data-step="${id}"]`).evaluateAll(nodes => nodes.map(node => node.dataset.id));
      for (const choice of [...ids, ids[0]]) {
        await page.waitForSelector('.hb-decide', { state: 'attached' });
        await page.locator(`.hb-node.can[data-step="${id}"][data-id="${choice}"]`).click();
        await page.waitForSelector(`.hb-node.s-chosen[data-id="${choice}"].guide-tried`);
        await page.waitForSelector('body.guide-ready');
      }
      await page.waitForSelector('body.guide-all');
      // 예전 안내의 650ms 자동 전환을 재현한다.
      await page.waitForTimeout(1100);
      assert.equal(await title.innerText(), prompt);
      await page.click('.hb-decide');
      if (id === 'location') {
        await page.waitForSelector('.guide-person:not([hidden])');
        const point = await page.locator('.guide-person').boundingBox();
        await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
        // 한 명을 눌러도 넘어가지 않고, 다른 대원으로 바꿔 고정할 수 있다
        const first = await page.evaluate(() => window.people.pinned().name);
        const people = await title.innerText();
        await page.evaluate(() => window.people.pin(window.people.list.find(p => p !== window.people.pinned())));
        assert.equal(await title.innerText(), people);
        const second = await page.evaluate(() => window.people.pinned().name);
        assert.notEqual(second, first);
        assert.ok((await page.locator('.guide-todo').innerText()).includes(second));
        await page.click('.guide-next');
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
