const test=require('node:test'),assert=require('node:assert/strict');
const {openingFrame,openingDuration,openingLength}=require('../opening-sequence.js');
test('an empty stage assembles props before actor and ghost',()=>{
 const empty=openingFrame(0);assert.equal(empty.actor,0);assert.equal(empty.ghost,0);
 for(const p of Object.values(empty.props))assert.equal(p.visible,false);
 const dressed=openingFrame(2.8);for(const p of Object.values(dressed.props)){assert.equal(p.visible,true);assert.equal(p.y,0)}
 assert.equal(dressed.actor,0);assert.equal(dressed.ghost,0);
 assert.ok(openingFrame(3.4).actor>0);assert.equal(openingFrame(3.4).ghost,0);
 assert.equal(openingFrame(6.2).actor,1);assert.ok(openingFrame(6.2).ghost>0);
});
test('actor uses normal constant walking speed and the ghost waits for arrival',()=>{
 for(const actorDistance of [160,240,400]){const settings={actorDistance,actorSpeed:80},end=openingLength(settings),a=openingFrame(3.2,false,settings),b=openingFrame(3.7,false,settings);
  assert.ok(Math.abs((b.actor-a.actor)*actorDistance-40)<1e-8);
  assert.equal(openingFrame(end-.9,false,settings).ghost,0);assert.equal(openingFrame(end,false,settings).done,true);
 }
});
test('assembly settles exactly and stays bounded including reduced motion',()=>{
 const end=openingFrame(openingDuration);assert.equal(end.done,true);assert.equal(end.actor,1);assert.equal(end.ghost,1);assert.equal(end.light,1);
 assert.deepEqual(openingFrame(999),end);assert.deepEqual(openingFrame(0,true),end);
 for(let t=-1;t<7;t+=.013){const f=openingFrame(t);for(const v of [f.actor,f.ghost,f.light])assert.ok(v>=0&&v<=1);for(const p of Object.values(f.props))assert.ok(Number.isFinite(p.y)&&p.y<=0)}
});
