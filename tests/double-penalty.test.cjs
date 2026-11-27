const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');
test('the existing doubled fee is retained before the final-direction surcharge',()=>{
 const oldWordFee=w=>Math.min(w,10)+Math.min(Math.max(0,w-10),10)*2+Math.min(Math.max(0,w-20),10)*4+Math.max(0,w-30)*6;
 for(let prior=0;prior<6;prior++)for(let words=0;words<=45;words++)assert.equal(D.cueCost(words,prior),2*(26+8*prior+oldWordFee(words)));
 assert.equal(D.cueCost(20,0),112);assert.equal(D.cueCost(13,5),164);
});
test('doubling changes the stop decision without changing similarity or rewarding extra turns',()=>{
 const score=q=>D.score(q,0,30);
 assert.equal(score(91.4)-score(90.3)-D.cueCost(13,5),-70);
 assert.ok(score(90.3)-score(88.7)-D.cueCost(13,4)<0);
 assert.ok(score(89.3)-score(83.4)-D.cueCost(8,9)>0);
 assert.equal(D.roundRules.standard.directionLimit,10);
});
