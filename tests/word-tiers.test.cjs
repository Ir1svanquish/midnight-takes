const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');

test('word fees rise marginally, with no whole-prompt cliff at a tier boundary',()=>{
 for(const [words,fee] of [[0,0],[9,9],[10,10],[11,12],[20,30],[21,34],[30,70],[31,76],[40,130]])assert.equal(D.wordCost(words),fee);
 assert.equal(D.cueCost(10,0),72);assert.equal(D.cueCost(20,0),112);assert.equal(D.cueCost(30,0),192);
 assert.equal(D.cueCost(10,9),360);
});
test('ordinary combined directions remain cheaper than splitting to evade a word tier',()=>{
 for(const prior of [0,4,8])assert.ok(D.cueCost(20,prior)<D.cueCost(10,prior)+D.cueCost(10,prior+1));
 assert.ok(D.cueCost(30,0)<D.cueCost(15,0)+D.cueCost(15,1));
 // Extremely long directions are deliberately less economical.
 assert.ok(D.cueCost(40,0)>D.cueCost(20,0)+D.cueCost(20,1));
});
test('cost aggregation keeps each direction separate; quality subtracts the actual paid ledger',()=>{
 assert.equal(D.totalCost([10,20,30]),2*(36+64+112));
 assert.notEqual(D.totalCost([30,10]),D.totalCost([20,20]));
 assert.equal(D.score(100,212),9788);
 const t=D.generate(15).target;assert.equal(D.grade(t,t,212).cost,212);assert.equal(D.grade(t,t,212).score,9788);
});
test('useful late progress can pay while microscopic or long-winded polishing does not',()=>{
 const gain=(a,b,w,n)=>D.score(b,0,30)-D.score(a,0,30)-D.cueCost(w,n);
 assert.ok(gain(87,90,10,5)>0);
 assert.ok(gain(90,90.5,10,5)<0);
 assert.ok(gain(90,94,10,5)>0);
 assert.ok(gain(90,92,40,5)<0);
 assert.ok(gain(55.4,57.2,10,5)>0);
});
