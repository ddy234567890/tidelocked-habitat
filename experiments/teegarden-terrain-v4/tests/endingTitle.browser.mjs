// npm run build 후 Chrome과 playwright-core 환경에서 node tests/endingTitle.browser.mjs
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:5285}});
let browser;
try {
  browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1246,height:938}});
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  await page.goto(base+'?week=5&intro=0&prologue=0&planet=c&ending=5',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.people?.list.length && window.ending);
  await page.locator('.event-preview').filter({hasText:'결말 5'}).evaluate(e=>e.click());
  await page.locator('.ending-skip').evaluate(e=>e.click());
  const title = page.locator('#ending-title');
  await title.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await title.textContent(),'가장 추운 행성의 첫 마을');
  for (const [width,height] of [[1246,938],[1920,1080],[768,1024],[560,800],[390,844],[320,568],[844,390]]) {
    await page.setViewportSize({width,height});
    const result = await title.evaluate(el=>{
      const box = el.getBoundingClientRect(), style = getComputedStyle(el);
      const range = new Range();
      range.selectNodeContents(el);
      const lines = [...range.getClientRects()].map(rect=>Math.round(rect.width));
      const split = [...el.textContent.matchAll(/\S+/gu)].some(([word],i,all)=>{
        const start = all[i].index;
        range.setStart(el.firstChild,start);
        range.setEnd(el.firstChild,start+word.length);
        return range.getClientRects().length > 1;
      });
      return {lines,split,fit:box.left>=0 && box.right<=innerWidth && el.scrollWidth<=el.clientWidth+1,font:style.fontSize};
    });
    console.log(width,result);
    assert.ok(result.fit && !result.split);
    assert.ok(result.lines.length <= (width>=560 ? 1 : 2));
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
