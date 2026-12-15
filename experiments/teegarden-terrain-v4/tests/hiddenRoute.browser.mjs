// npm run build 후 node tests/hiddenRoute.browser.mjs
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:5288}});
let browser;
try {
  browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage({reducedMotion:'reduce'});
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  await page.addInitScript(()=>localStorage.setItem('tidelocked.hidden.completed.v1','1'));
  for (const planet of ['b','c']) {
    await page.goto(base+'?intro=0&prologue=0&guest=1&planet='+planet,{waitUntil:'domcontentloaded'});
    const route=()=>page.evaluate(()=>window.hiddenSignal.isHiddenRoute());
    async function decide(step,id) {
      const node=page.locator('.hb-node.can[data-step="'+step+'"][data-id="'+id+'"]');
      await node.dispatchEvent('click');
      await page.waitForSelector('.hb-decide:enabled',{state:'attached'});
      assert.equal(await route(),false,'확정 전 복선 금지');
      await page.locator('.hb-decide').evaluate(el=>el.click());
      assert.equal(await page.evaluate(k=>window.hiddenSignal.selection[k],step),id);
    }
    await decide('location',planet==='b'?'B':'A');
    if (planet==='b') await decide('module','B1');
    await page.evaluate(()=>{
      window.found=[];
      new MutationObserver(()=>{
        const effect=document.querySelector('.hx-ori-glitch,.hx-ori-gone,.hx-err-text,.hx-signal,.hx-whisper');
        if(effect) window.found.push(effect.className);
      }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
    });
    for (const week of [2,3]) {
      await page.evaluate(n=>{
        document.querySelector('#brief-tabs').innerHTML='<span class="tab on">'+n+'주차</span>';
        document.querySelector('#intro-brief').hidden=false;
        document.querySelector('#intro').hidden=false;
      },week);
      await page.waitForTimeout(2400);
      await page.evaluate(()=>{document.querySelector('#intro').hidden=true});
    }
    assert.deepEqual(await page.evaluate(()=>[...new Set(window.found)]),[],planet+' 일반 경로 2·3주차');
    assert.equal(await page.evaluate(()=>window.hiddenSignal.isHiddenRoute()),false);
    await page.reload({waitUntil:'domcontentloaded'});
    await decide('location','B');
    if (planet==='b') await decide('module','B2');
    assert.equal(await route(),true);
    await page.evaluate(()=>window.dispatchEvent(new Event('habitat-reset')));
    assert.equal(await route(),false);
    console.log(planet,'일반 경로 브리핑 및 히든 선택·초기화 통과');
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
