const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Idle=require('../ghost-idle.js');
test('idle loop is periodic, finite and bounded without stretching the face',()=>{
 for(const t of [0,.1,.3,1.2,2.4,3.6,3.8,4.7,-.3]){
  assert.deepEqual(Idle.sample(t),Idle.sample(t+Idle.period));const m=Idle.sample(t);
  assert.equal(m.dx,0);assert.ok(Math.abs(m.dy)<=3&&Math.abs(m.tail)<=1);
 }
 assert.deepEqual(Idle.sample(NaN),Idle.sample(0));
 assert.equal(Idle.rows.length,33);assert.ok(Idle.rows.every(r=>r.length===27));
 for(let tick=0;tick<4800;tick+=80){const a=Idle.sample(tick/1000),b=Idle.sample((tick+80)/1000);
  for(let row=0;row<33;row++){
   const x=Idle.rowShift(row,a.tail),next=Idle.rowShift(row,b.tail);
   assert.ok(Math.abs(next-x)<=1,'Tail must not jump multiple stage pixels');
   if(row<=22)assert.equal(x,0,'Head and torso stay centered');
  }
 }
});
test('blink closes and opens in two steps, and reduced motion holds a still pose',()=>{
 assert.deepEqual([3.5,3.65,3.8,3.9,4.1].map(t=>Idle.sample(t).lid),['open','half','closed','half','open']);
 for(const t of [0,1.2,2.4,3.8,4.7])assert.deepEqual(Idle.sample(t,3,true),{dx:0,dy:0,tail:0,lid:'open'});
});
test('native silhouette stays connected beneath the spatial fade',()=>{
 for(const frame of [Idle.rows]){const cells=new Set();frame.forEach((r,y)=>[...r].forEach((c,x)=>{if(c!=='.')cells.add(y*27+x)}));
  const seen=new Set(),todo=[cells.values().next().value];
  while(todo.length){const n=todo.pop();if(seen.has(n)||!cells.has(n))continue;seen.add(n);const x=n%27,y=Math.floor(n/27);for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]])if(x+dx>=0&&x+dx<27&&y+dy>=0&&y+dy<33)todo.push((y+dy)*27+x+dx)}
  assert.equal(seen.size,cells.size,'No detached tail pixels');
 }
});
test('loading anchors follow the actual idle motion in both game modes',()=>{
 const context={window:{},MidnightGhostIdle:Idle,MidnightPumpkinProps:require('../pumpkin-props.js'),Image:class{decode(){return Promise.resolve()}},document:{createElement(){return {}}},matchMedia:()=>({matches:false})};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../stage.js'),'utf8'),context);const stage=context.window.MidnightStage;
 for(const t of [0,.6,1.8,3.8,4.7]){
  const a=Idle.sample(t+.5),b=Idle.sample(t),til=stage.ghostBounds('studio',null,t),bts=stage.compositionGhostBounds({},t);
  assert.equal(til.x,157+a.dx);assert.equal(til.y,123+a.dy);assert.equal(bts.x,412+b.dx);assert.equal(bts.y,161+b.dy);
 }
});
test('static portraits fit their canvas even when the idle loop starts above its anchor',()=>{
 const context={window:{},MidnightGhostIdle:Idle,MidnightPumpkinProps:require('../pumpkin-props.js'),Image:class{decode(){return Promise.resolve()}},document:{createElement(){return {}}},matchMedia:()=>({matches:false})};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../stage.js'),'utf8'),context);
 for(const pose of ['idle','clean','flub']){const boxes=[],ink={clearRect(){},fillRect(x,y,w,h){boxes.push([x,y,x+w,y+h])}};
  context.window.MidnightStage.portrait({width:54,height:66,getContext:()=>ink},pose);
  assert.ok(boxes.every(([x,y,r,b])=>x>=0&&y>=0&&r<=54&&b<=66),pose+' must not clip');
 }
});
