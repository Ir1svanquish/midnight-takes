const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');
test('late decisions reject small gains while worthwhile corrections can still pay',()=>{
 const net=(from,to,words,prior)=>D.score(to,0,30)-D.score(from,0,30)-D.cueCost(words,prior);
 assert.equal(D.cueCost(20,0),112,'leave the opening affordable');
 assert.ok(net(55.4,57.2,10,8)<0,'repeating small corrections cannot always farm points');
 assert.ok(net(83.4,89.3,8,9)>0,'a substantial final correction still pays');
 assert.ok(net(90,91,6,6)<0,'tiny polish above 90 should invite an early wrap');
 assert.ok(net(70,78,20,9)>0,'catching a missed object on the last turn remains useful');
 assert.equal(D.cueCost(10,9),360);
 assert.equal(D.roundRules.standard.directionLimit,10);
});
