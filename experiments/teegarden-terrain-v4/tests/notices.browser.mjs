// node tests/notices.browser.mjs http://127.0.0.1:4181/
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.argv[2];
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  page.setDefaultTimeout(30000);
  const posted = [];
  // 로컬 빌드만 읽고 외부 요청은 모두 차단한다.
  await page.route('**/*',route=>{
    const r=route.request();
    if(r.url()===base+'archive/config.json')return route.fulfill({json:{endpoint:base+'mock/archive'}});
    if(r.url()===base+'insta/config.json')return route.fulfill({json:{endpoint:base+'mock/instagram',account:'test_account'}});
    if(r.method()==='POST'){
      posted.push(r);
      return route.fulfill({json:{ok:true,id:r.url().endsWith('/archive')?r.postDataJSON().id:undefined},headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if(r.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    return r.url().startsWith(base)?route.continue():route.abort();
  });
  for(const path of ['home.html','making.html']){
    await page.goto(base+path,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.use-link');
    await page.evaluate(()=>document.fonts.ready);
    for (const width of [320,341,360,390,411,768,821,1280]){
      await page.setViewportSize({width,height:800});
      const fits=await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        return rect('.ftabs').right<=rect('.use-link').left && rect('.use-link').right<=rect('#site-music').left;
      });
      assert.ok(fits,path+' '+width);
      await page.click('.use-link');
      await page.waitForSelector('#use-guide[open]');
      assert.ok(await page.locator('#use-guide').evaluate(el=>el.scrollWidth<=el.clientWidth));
      const sections = page.locator('#use-guide details');
      assert.equal(await sections.count(),5);
      if (width===320 || width===1280) {
        await sections.nth(3).locator('summary').click();
        assert.ok(await sections.nth(3).locator('a').isVisible());
      }
      await page.keyboard.press('Escape');
    }
  }
  console.log('PASS notices');
  await page.goto(base);
  await page.waitForSelector('#launch-check[open]');
  assert.equal(await page.locator('.pro-video').count(),0);
  await page.click('#launch-check button');
  await page.click('.pro-skip');
  const login=page.frameLocator('.pro-access');
  await login.locator('#nick').waitFor();
  for(const value of ['01012345678','20000101','씨1발','a@b.com']){
    await login.locator('#nick').fill(value);
    await login.locator('#go').click();
    assert.ok(await login.locator('#err').innerText());
  }
  await login.locator('#nick').fill('홍길동');
  await login.locator('#go').click();
  await login.locator('#go:disabled').waitFor({state:'attached'});
  console.log('PASS login');
  await page.evaluate(()=>sessionStorage.setItem('tidelocked.prologue',JSON.stringify({name:'홍길동'})));
  await page.goto(base+'?intro=0&prologue=0&guide=0');
  await page.waitForFunction(()=>window.ending);
  await page.evaluate(()=>document.querySelector('#fail').hidden=false);
  await page.click('.ending-skip');
  await page.click('#ending-insta-preview');
  await page.waitForSelector('.ei-dialog[open]');
  assert.match(await page.locator('.ei-hint').innerText(),/홍길동/);
  await page.click('#ei-cancel');
  assert.equal(posted.length,0);
  await page.click('#ending-archive');
  await page.waitForSelector('a.ending-archive',{state:'attached',timeout:25000}).catch(async error=>{
    console.log('archive',posted.length,await page.locator('.ending-archive').innerText());
    throw error;
  });
  assert.equal(posted.length,1);
  assert.equal(posted[0].postDataJSON().nick,'홍길동');
  await page.click('#ending-insta-preview');
  await page.click('#ending-insta-post');
  await page.waitForSelector('.ei-dialog[open]',{state:'hidden'});
  assert.equal(posted.length,2);
  assert.equal(JSON.parse(decodeURIComponent(posted[1].headers()['x-card'])).nick,'홍길동');
  console.log('PASS archive and Instagram (mock)');
} finally {await browser.close()}
