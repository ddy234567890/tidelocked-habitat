// node tests/making.browser.mjs http://127.0.0.1:4181/
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  const url = new URL('making.html', process.argv[2]);
  await page.route('**/*', route => route.request().url().startsWith(url.origin) ? route.continue() : route.abort());
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440,320,360,390,430,480,600,760,768,820,821,1024,1920,2560]) {
    await page.setViewportSize({width,height:840});
    const result = await page.evaluate(() => {
      const intro = document.querySelector('main>header p');
      const range = document.createRange();
      const rows = new Map();
      const walker = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode);
        for (const rect of range.getClientRects()) {
          if (!rect.width) continue;
          const y = Math.round(rect.top);
          rows.set(y, Math.max(rows.get(y) || 0, Math.round(rect.right - intro.getBoundingClientRect().left)));
        }
      }
      const lines = [...rows.values()];
      const overflow = [...document.querySelectorAll('main, .sc, .toc a, .idc, .cred li, .log ol, .mk-flow, .parts button, .legend')]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className || el.tagName);
      const overlap = document.querySelector('.ftabs').getBoundingClientRect().right > document.querySelector('#site-music').getBoundingClientRect().left;
      return {lines,overflow,overlap};
    });
    console.log(width,result);
    assert.equal(result.lines.length, width >= 600 ? 2 : 3);
    assert.ok(Math.min(...result.lines) > 100);
    assert.deepEqual(result.overflow,[]);
    assert.equal(result.overlap,false);
  }
} finally { await browser.close(); }
