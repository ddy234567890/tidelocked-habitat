// npm run build 후 Chrome과 playwright-core 환경에서 node tests/hiddenReplay.browser.mjs
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const server = await preview({preview:{host:'127.0.0.1',port:5286}});
let browser;
try {
  browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage();
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  async function open(planet, extra='') {
    await page.goto(base+'?intro=0&prologue=0&week=5&guest=1&planet='+planet+extra,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.hiddenSignal && window.ending);
  }
  async function skip(code) {
    await page.locator('.ending-skip').evaluate(el=>el.click());
    await page.locator('.ending-'+code+' #ending-title').waitFor();
  }
  await open('b');
  await page.evaluate(()=>{window.hiddenSignal.selection.module='B2';window.hiddenSignal.show()});
  assert.equal(await page.locator('.hx-signal').count(),0,'첫 판 신호 차단');
  await page.evaluate(()=>localStorage.setItem('tidelocked.endings.seen','["E5","EX"]'));
  await open('c');
  await page.evaluate(()=>{window.hiddenSignal.selection.location='B';window.hiddenSignal.show()});
  assert.equal(await page.locator('.hx-signal').count(),0,'기존 수집 기록은 해금에 사용하지 않음');
  await open('c','&ending=EX');
  await skip('EX');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tidelocked.c.endings.seen')),null);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tidelocked.hidden.completed.v1')),null);
  await open('b');
  await page.evaluate(()=>{document.querySelector('#fail').hidden=false});
  await skip('E1');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('tidelocked.endings.seen'))),['E5','EX','E1']);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tidelocked.hidden.completed.v1')),'1');
  for (const planet of ['b','c']) {
    await open(planet);
    await page.waitForFunction(()=>document.querySelectorAll('#brief-tabs .tab').length===5);
    await page.evaluate(id=>{
      const signal=window.hiddenSignal;
      const [stepId,choiceId]=id==='b'?['module','B2']:['location','B'];
      window.dispatchEvent(new CustomEvent('habitat-decided',{detail:{stepId,choiceId}}));
      if (!signal.isHiddenRoute()) throw Error('히든 경로 누락');
      document.querySelector('#intro').hidden=true;
      document.querySelector('#brief-tabs').innerHTML='<span class="tab on">2주차</span>';
      document.querySelector('#intro-brief').hidden=false;
      document.querySelector('#intro').hidden=false;
    },planet);
    await page.locator('.hx-respond').click();
    await page.locator('.hx-signal').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>window.hiddenSignal.isArmed()),true);
    // 5주차 입주 결정만 재현해 실제 판정과 저장까지 검사한다.
    await page.evaluate(id=>{
      document.querySelector('#intro').hidden=true;
      const arrival = document.createElement('button');
      arrival.className='hb-decide hb-node s-chosen';
      arrival.dataset.step='arrive';
      arrival.dataset.id=id==='b'?'M1':'full';
      document.body.append(arrival);
      arrival.click();
    },planet);
    await skip('EX');
    const key = planet==='b' ? 'tidelocked.endings.seen' : 'tidelocked.c.endings.seen';
    assert.ok(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).includes('EX'),key));
    console.log(planet,'재도전 신호 응답 및 히든 결말 저장 통과');
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
