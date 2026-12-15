import assert from 'node:assert/strict';
globalThis.startParams = '?planet=' + process.argv[2];
const { hasCompletedRun, saveLesson, loadLesson, fragileScene } = await import('../src/replay.js');
const { pickEvent, EVENTS } = await import('../src/events.js');
const { PLANETS } = await import('../src/planets/index.js');
for (const value of [null, 'bad', '{}', '[]', '["E0","E6",null]']) {
  assert.equal(hasCompletedRun({ getItem: () => value }), false);
}
assert.equal(hasCompletedRun({ getItem() { throw new Error('blocked'); } }), false);
for (const planet of Object.values(PLANETS)) {
  for (const code of ['E1','E2','E3','E4','E5','EX']) {
    assert.ok(hasCompletedRun({ getItem: id => id === planet.storage.endings ? JSON.stringify([code]) : 'bad' }));
  }
}
let raw;
const storage = { getItem:()=>raw, setItem:(_,v)=>{raw=v}, removeItem:()=>{raw=null} };
assert.equal(loadLesson(storage),null);
const {ALL_STEPS} = await import('../src/choices.js');
const crop = ALL_STEPS.find(s=>s.id==='crop').choices[0];
const story = {selection:{crop:crop.id},code:'E4', key:'food', report:{values:{food:9}}, j:{weakBy:'end'}};
saveLesson(story,storage);
assert.match(loadLesson(storage).summary,/식량 9/);
assert.equal(loadLesson(storage).previous.crop,crop.label);
assert.ok(loadLesson(storage).steps.includes('crop'));
saveLesson({...story,preview:true,code:'E5'},storage);
assert.match(loadLesson(storage).summary,/식량 9/);
saveLesson({...story,key:'water',j:{weakBy:'test',B:{B:-2}}},storage);
assert.match(loadLesson(storage).summary,/고장.*물 0/);
saveLesson({...story,code:'E5'},storage);
assert.equal(loadLesson(storage),null);
raw='{}';assert.equal(loadLesson(storage),null);
raw='{';assert.equal(loadLesson(storage),null);
const variants=['power','food','water','air','test'].map(k=>fragileScene(k));
assert.equal(new Set(variants.map(v=>v.title)).size,5);
for(const v of variants)assert.equal(v.cuts.length,3);
// 같은 추첨 구간에서 처음 나오는 사건의 비중을 비교한다.
const draw = (seen,x) => pickEvent({},new Set(),seen,()=>x).id;
const target = draw(new Set(),0);
const share = seen => {
  let count=0;
  for(let i=0;i<2000;i++) if(draw(seen,i/2000)===target)count++;
  return count/2000;
};
const initial=share(new Set()), repeated=share(new Set([target]));
assert.ok(initial>0 && initial<1);
assert.ok(Math.abs(repeated - initial/(4-3*initial)) < .002);
assert.equal(share(new Set(EVENTS.map(e=>e.id))),initial);
saveLesson({...story,j:{weakBy:'low',M:42}},storage);
assert.match(loadLesson(storage).summary,/식량 42/);
saveLesson({...story,code:'EX'},storage);
assert.equal(loadLesson(storage),null);
console.log('PASS replay',process.argv[2]);
