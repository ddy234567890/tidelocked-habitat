// Chrome + playwright-core, npm run build 후 node tests/hiddenEcho.browser.mjs
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:5287}});
let browser;
try {
  browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const base=server.resolvedUrls.local[0];
  await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await page.addInitScript(()=>{
    localStorage.setItem('tidelocked.hidden.completed.v1','1');
    window.low=[];
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args) {
      if (Math.abs(this.frequency.value-61.735)<.01) low.push(this.frequency.value);
      return start.apply(this,args);
    };
  });
  await page.goto(base+'?week=5&intro=0&prologue=0&guest=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.people?.list?.length>1 && document.querySelectorAll('#brief-tabs .tab').length===5);
  const counts=await page.evaluate(()=>{
    const play=g=>{window.sfx.granted(g);return window.low.length};
    return [play(false),play(true),play(true)];
  });
  assert.deepEqual(counts,[0,1,1]);
  const tab=n=>page.locator('#brief-tabs .tab').nth(n-1).evaluate(el=>el.click());
  await tab(2);
  await page.evaluate(()=>{window.hiddenSignal.selection.module='B2';window.hiddenSignal.show()});
  await page.locator('.hx-respond').click();
  await page.locator('.hx-signal').waitFor({state:'detached'});
  await tab(4);
  assert.equal(await page.locator('#intro-brief .bx-ori[data-echo]').count(),0);
  const ori = page.locator('#intro-brief .bx-ori canvas');
  await ori.waitFor({state:'visible'});
  assert.equal(await ori.evaluate(el=>getComputedStyle(el).filter.includes('grayscale')),false);
  await tab(5);
  await page.waitForSelector('#intro-brief.hx-offline .bx-ori[data-echo*="끊김"]',{state:'attached',timeout:5000});
  await page.waitForFunction(()=>document.querySelector('#brief-bubble').textContent.includes('게스트'));
  await tab(3);
  assert.equal(await page.locator('#intro-brief.hx-offline').count(),0);
  await page.evaluate(()=>{document.querySelector('#intro').hidden=true});
  const focus=i=>page.evaluate(n=>dispatchEvent(new CustomEvent('crew-focus',{detail:{person:window.people.list[n]}})),i);
  await focus(0);
  await page.waitForTimeout(1200);
  await page.evaluate(()=>{
    window.transitions=[];
    document.addEventListener('animationstart',e=>{
      if (e.animationName.startsWith('hx-')) window.transitions.push(e.animationName);
    });
  });
  await focus(1);
  await page.waitForSelector('.hx-reconnect',{state:'attached',timeout:8000});
  await page.waitForSelector('.hx-reconnect',{state:'detached',timeout:4000});
  assert.deepEqual(await page.evaluate(()=>window.transitions.filter(n=>['hx-static','hx-reconnect'].includes(n)).sort()),['hx-reconnect','hx-static']);
  assert.equal(await page.locator('#face-stage canvas').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS 접속 저음 0/1/1, 4·5주차 송신자 전환, 이전 주 복원, 화면 잡음 및 재연결');
} finally {
  await browser?.close();
  server.httpServer.close();
}
