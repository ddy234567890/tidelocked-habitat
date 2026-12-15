import {buildSync} from 'esbuild';
import {preview} from 'vite';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const server=await preview({preview:{host:'127.0.0.1',port:5295}});
const base=server.resolvedUrls.local[0];
let browser;
try {
 browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 const p=await browser.newPage({reducedMotion:'reduce'});
 const posts=[];
 const three=buildSync({entryPoints:['three'],bundle:true,format:'iife',globalName:'THREE',write:false}).outputFiles[0].text;
 p.on('pageerror',e=>console.log(e.message.slice(0,130)));
 await p.route('**/*',r=>{
   const url=r.request().url();
   if(url.includes('cdnjs.cloudflare.com/ajax/libs/three.js/'))return r.fulfill({contentType:'application/javascript',body:three});
   if(url===base+'mock' && r.request().method()==='GET')return r.fulfill({json:{records:posts}});
   if(url===base+'archive/config.json')return r.fulfill({json:{endpoint:base+'mock',showSamples:false}});
   if(url===base+'mock'){const rec=r.request().postDataJSON();posts.push(rec);return r.fulfill({json:{ok:true,id:rec.id}});}
   return url.startsWith(base)?r.continue():r.abort();
 });
 for(const archive of [false,true]){
   await p.goto(base+'?week=5&intro=0&prologue=0&planet='+(archive?'c':'b'),{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.querySelectorAll('#brief-tabs .tab').length===5);
   await p.evaluate(archive=>{window.prologue={archive,name:'ORI7777'};document.querySelector('#fail').hidden=false},archive);
   await p.locator('.ending-skip').evaluate(el=>el.click());
   await p.locator('#book-open').click();
   for(const tab of await p.locator('.ending-book .el-tab').all()){
     await tab.click();
     assert.ok(await p.locator('.book-card.locked').count());
     assert.equal(await p.locator('.book-card.locked').first().textContent(),'');
   }
   await p.keyboard.press('Escape');
   await p.locator('#ending-log-open').click();
   await p.locator('.ending-log .el-close').click();
   await p.waitForFunction(()=>sessionStorage.getItem('tidelocked.lastPNG')?.startsWith('data:image/png'));
   assert.equal(posts.length,0);
   if(archive){
     await p.locator('#ending-archive').click();
     await p.locator('#archive-view.ending-archive').waitFor();
   }
   assert.equal(posts.length,Number(archive));
   if(archive)assert.equal(posts[0].nick,'ORI7777');
   await p.locator('#archive-view').click();
   const download=p.waitForEvent('download');
   await p.locator('#lastPNG').click();
   assert.equal(await (await download).failure(),null);
   if(archive){
     await p.locator('#cardPNG').click({trial:true});
     const card=p.waitForEvent('download');
     await p.locator('#cardPNG').click();
     assert.equal(await (await card).failure(),null);
   }
   console.log('PASS book, report, PNG, publish='+archive);
 }
}finally{await browser?.close();server.httpServer.close();}
