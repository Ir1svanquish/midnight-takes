const test=require('node:test'),assert=require('node:assert/strict'),D=require('../director-engine.js');
test('a moved carpet keeps its physical dimensions and perpendicular edges',()=>{
 let reference;
 for(const x of [0,.5,1])for(const y of [0,.5,1])for(const skew of [0,.5,1]){
  const g=D.rugGeometry({width:.7,length:.6,x,y,skew}),p=g.corners.map(p=>g.unproject(...p));
  const a=p[1].map((v,i)=>v-p[0][i]),b=p[3].map((v,i)=>v-p[0][i]),size=[Math.hypot(...a),Math.hypot(...b)];
  reference??=size;size.forEach((v,i)=>assert.ok(Math.abs(v-reference[i])<1e-7));
  assert.ok(Math.abs(a[0]*b[0]+a[1]*b[1])<1e-7);
 }
});
test('floor pumpkin identity survives depth scaling and edits never move the actor',()=>{
 const s=D.generate(9).initial;
 for(const id of D.propIds){const n=D.apply(s,[{op:'move',entity:id,x:.5,y:1}]);assert.deepEqual(n.pumpkin,s.pumpkin);assert.equal(n[id].y,1);assert.ok(D.similarity(s,n)<100)}
 const near=D.propGeometry('smallPumpkin',{x:.5,y:1}),far=D.propGeometry('largePumpkin',{x:.5,y:0});
 assert.ok(near.width>far.width,'near small must be able to look bigger than far large');
 assert.ok(D.propGeometry('mediumPumpkin',{x:.5,y:1}).width>D.propGeometry('mediumPumpkin',{x:.5,y:0}).width);
});
test('each opening changes one or two props and keeps every prop legible',()=>{
 const counts=new Set();
 for(let seed=0;seed<1000;seed++){
  const {initial,target}=D.generate(seed),changed=D.propIds.filter(id=>JSON.stringify(initial[id])!==JSON.stringify(target[id]));
  assert.ok(changed.length>=1&&changed.length<=2);counts.add(changed.length);
  for(const s of [initial,target])assert.ok(D.propsClear(s),`overlap seed ${seed}`);
 }
 assert.deepEqual([...counts].sort(),[1,2]);
});
test('legacy rounds gain matching props without losing original positions or fees',()=>{
 const s=D.generate(5).initial,old=structuredClone(s);for(const id of D.propIds)delete old[id];
 const a=D.upgradeState(old),b=D.upgradeState({...old,chair:{x:.9,y:.9}});
 assert.ok(D.validState(a));for(const id of D.propIds)assert.deepEqual(a[id],b[id]);assert.deepEqual(a.pumpkin,old.pumpkin);
 assert.equal(D.cueCost(10,9),360);assert.equal(D.roundRules.standard.directionLimit,10);
});
test('prop artwork has distinct complete native grids sharing one palette',()=>{
 const art=require('../pumpkin-props.js'),identities=new Set();
 for(const id of D.propIds){const a=art.sprites[id];assert.equal(a.rows.length,a.height);assert.ok(a.rows.every(r=>r.length===a.width));assert.ok(a.rows.join('').split('').every(k=>k in art.palette));assert.deepEqual(a.pivot,[a.width/2,a.height]);identities.add(a.rows.join(''))}
 assert.equal(identities.size,3);
});
test('provider accepts floor props and clarification without conflating actor identity',()=>{
 const {parseResult,payload}=require('../model-provider.cjs'),before=D.generate(7).initial;
 for(const id of D.propIds)assert.deepEqual(parseResult('director',JSON.stringify({commands:[{op:'move',entity:id,dy:.1}]})).commands,[{op:'move',entity:id,dy:.1}]);
 assert.deepEqual(parseResult('director','{"unclear":true,"reason":"pumpkin-ambiguous"}'),{unclear:true,reason:'pumpkin-ambiguous'});
 const after=D.apply(before,[{op:'move',entity:'smallPumpkin',x:.9}]);
 const record=payload('director','Half back',{current:after,recent:[{cue:'Small pumpkin right',before,after}]}).recent[0];
 assert.equal(record.actualMoves.length,1);assert.equal(record.actualMoves[0].entity,'smallPumpkin');assert.equal(record.actualMoves[0].halfBack.dx,(before.smallPumpkin.x-after.smallPumpkin.x)/2);
});
