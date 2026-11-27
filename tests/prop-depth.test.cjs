const test=require('node:test'),assert=require('node:assert/strict'),D=require('../director-engine.js');

test('pumpkin depth reads clearly while native pixels stay grounded and change smoothly',()=>{
 for(const id of D.propIds){
  const far=D.propGeometry(id,{x:.5,y:0}),near=D.propGeometry(id,{x:.5,y:1});
  assert.ok(near.width/far.width>=2.1&&near.width/far.width<=2.4,id+' needs a clear but bounded depth range');
  assert.ok(far.width>=16&&far.height>=17,'stems must remain legible at the back');
  assert.ok(near.width<=48&&near.height<=46,'front props must fit the stage');
  let prior=far;
  for(let step=1;step<=46;step++){
   const p=D.propGeometry(id,{x:.5,y:step/46});
   assert.equal(p.top+p.height,p.y,'bottom pivot remains on the floor');
   assert.equal(p.x,prior.x);assert.equal(p.y-prior.y,1);
   assert.ok(p.width>=prior.width&&p.width-prior.width<=1);
   assert.ok(p.height>=prior.height&&p.height-prior.height<=1);prior=p;
  }
 }
});

test('fresh rounds visibly exercise depth without moving more than two decorations',()=>{
 for(let seed=0;seed<200;seed++){
  const {initial,target}=D.generate(seed),changed=D.propIds.filter(id=>JSON.stringify(initial[id])!==JSON.stringify(target[id]));
  assert.ok(changed.length>=1&&changed.length<=2);
  assert.ok(changed.some(id=>Math.abs(initial[id].y-target[id].y)>=.4),'missing depth contrast at seed '+seed);
  assert.ok(D.propsClear(initial)&&D.propsClear(target),'larger foreground props must not overlap at generation');
 }
});

test('cast, decorations and light share a grounded depth scale without changing their physical identity',()=>{
 for(const entity of ['pumpkin','chair']){
  const far=D.castGeometry(entity,{x:.5,y:0}),near=D.castGeometry(entity,{x:.5,y:1});
  assert.ok(near.width/far.width>1.85&&near.width/far.width<2.05);
  assert.equal(far.x,near.x);assert.equal(near.top+near.height,near.y);
  for(const depth of [0,.25,.5,.75,1]){
   const g=D.castGeometry(entity,{x:.5,y:depth});
   const p=D.propGeometry('largePumpkin',{x:.5,y:(g.y-174)/46});
   assert.ok(Math.abs(g.scale-p.scale)<1e-10,'equal foot lines must have equal scale');
   assert.equal(g.scale,D.lightGeometry({x:.5,y:depth}).scale);
  }
 }
 const far=D.lightGeometry({x:.5,y:0}),near=D.lightGeometry({x:.5,y:1});
 assert.ok(near.radius/far.radius>1.85);assert.equal(far.x,near.x);
});

test('moving the carpet forward enlarges its whole footprint and motifs while keeping a shallow floor plane',()=>{
 const s={width:.6,length:.6,x:.5,y:0,skew:.5},far=D.rugGeometry(s),near=D.rugGeometry({...s,y:1});
 const span=g=>Math.hypot(...g.corners[1].map((v,i)=>v-g.corners[0][i]));
 const motif=g=>Math.hypot(...g.project(.6,.5).map((v,i)=>v-g.project(.4,.5)[i]));
 assert.ok(span(near)/span(far)>1.3&&span(near)/span(far)<1.4);
 assert.ok(Math.abs(span(near)/span(far)-motif(near)/motif(far))<1e-10);
 assert.ok(near.y-far.y>=16);assert.equal(far.x,near.x);
 for(const g of [far,near])assert.equal(g.scale,D.depthScale(g.y));
});
