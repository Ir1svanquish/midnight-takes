const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js'),I=require('../induction.js');
test('TIL rug span changes the shared rug footprint while BTS geometry ignores that TIL-only field',()=>{
 const s={width:.5,span:1.6,length:.6,x:.5,y:.6,skew:.5},long={...s,span:3.2};
 const a=D.rugGeometry(s,'induction'),b=D.rugGeometry(long,'induction');
 assert.ok(Math.abs((b.corners[1][0]-b.corners[0][0])/(a.corners[1][0]-a.corners[0][0])-2)<1e-8);
 assert.deepEqual(D.rugGeometry(s).corners,D.rugGeometry(long).corners);
});
test('TIL rugs stay centered, level and equally deep across all lengths',()=>{
 for(const span of [1.5,2,3,5]){
  const [tl,tr,br,bl]=D.rugGeometry({span},'induction').corners;
  assert.equal(tl[1],tr[1]);assert.equal(bl[1],br[1]);
  assert.equal((tl[0]+tr[0])/2,240);assert.equal((bl[0]+br[0])/2,240);
  assert.ok(bl[1]>217&&bl[1]<230,'front weave should show in front of the cast');
  assert.deepEqual([tl[1],bl[1]],D.rugGeometry({span:3},'induction').corners.filter((_,i)=>i%2===0).map(p=>p[1]));
 }
});
test('chair push is continuous, touches the body and preserves original judged scenery',()=>{
 const t={...I.scenarios(8)[0],pushAt:I.pushTime,ok:true},before=JSON.stringify(t.set),start=D.inductionFrame(t,0),middle=D.inductionFrame(t,1.8),end=D.inductionFrame(t,2.2);
 assert.ok(start.set.chair.x<middle.set.chair.x&&middle.set.chair.x<end.set.chair.x);
 assert.equal(JSON.stringify(t.set),before);assert.deepEqual(start.set.rug,end.set.rug);assert.deepEqual(start.set.light,end.set.light);
 const contact=D.inductionFrame(t,I.pushTime),chair=D.castGeometry('chair',contact.set.chair);
 assert.ok(Math.abs(contact.ghost.x+54*contact.ghost.scale-(chair.x-16*chair.scale))<1);
 assert.ok(contact.ghost.angle>0);
});
test('every opening set and chair path keep the stationary props clear while the actor may pass them',()=>{
 for(const t of I.scenarios(3))for(const time of [0,1.8,2.2]){
  const frame=D.inductionFrame({...t,pushAt:I.pushTime},time);
  assert.ok(D.propsClear({...frame.set,pumpkin:t.set.pumpkin}));
  assert.equal(frame.set.pumpkin.y,t.set.pumpkin.y);
 }
});
test('straight rug span agrees with the visible floorboards at both its front and back edges',()=>{
 for(const span of [1.5,2,2.5,3,4,5]){
  const g=D.rugGeometry({span},'induction');
  for(const v of [0,1]){const a=g.project(0,v),b=g.project(1,v),board=54*(.47+.53*(a[1]-166)/78);assert.ok(Math.abs((b[0]-a[0])/board-span)<1e-8);}
 }
});
test('relative pumpkin order always has a visible separation of at least ten floor pixels',()=>{
 for(const t of I.scenarios(1)){const a=D.propGeometry('largePumpkin',t.set.largePumpkin),b=D.propGeometry('smallPumpkin',t.set.smallPumpkin);assert.ok(Math.abs(a.y-b.y)>=10);}
});
test('every floor pumpkin can occupy the middle of the stage as well as both sides',()=>{
 const shots=I.scenarios(9);
 for(const id of D.propIds){
  const positions=shots.map(t=>t.set[id].x);
  assert.ok(positions.some(x=>x<.15)&&positions.some(x=>x>.85),id);
  assert.ok(positions.some(x=>x>=.25&&x<=.75),id+' should also visibly move into the stage');
  assert.ok(new Set(positions.map(x=>Math.floor(x*10))).size>=6,id);
 }
 for(const t of shots){const xs=D.propIds.map(id=>t.set[id].x).sort((a,b)=>a-b);assert.ok(xs[1]-xs[0]>=.1&&xs[2]-xs[1]>=.1);}
});
