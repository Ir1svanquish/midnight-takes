const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const D=require('../director-engine.js'),I=require('../induction.js');
const props=require('../pumpkin-props.js');
function renderer(){
 class Atlas{decode(){return Promise.resolve()}}
 const composites=[],labels=[],rects=[],paintOrder=[];
 function canvas(root=false){
  const cv={width:480,height:244,actor:false,curtain:false};
  const paint=new Proxy({globalAlpha:1,
   clearRect(){cv.actor=false},fill(){if(this.fillStyle==='#7d4654')cv.curtain=true},
   fillText(text,x,y){if(root)labels.push({text,x,y})},
   fillRect(x,y,width,height){if(root)rects.push({x,y,width,height,ink:this.fillStyle,afterLighting:composites.some(c=>c.light)})},
   drawImage(image){
    if(image instanceof Atlas){cv.actor=true;paintOrder.push('actor')}
    if(image.width===props.sprites.largePumpkin.width&&image.height===props.sprites.largePumpkin.height)paintOrder.push('largePumpkin');
    if(root)composites.push({actor:!!image.actor,curtain:!!image.curtain,light:!!image.light})
   },
   createRadialGradient(){cv.light=true;return {addColorStop(){}}},createLinearGradient:()=>({addColorStop(){}})
  },{get:(o,k)=>k in o?o[k]:()=>{}});
  cv.getContext=()=>paint;return cv;
 }
 const context={window:{},document:{createElement:()=>canvas()},Image:Atlas,matchMedia:()=>({matches:false}),MidnightDirector:D,MidnightPumpkinProps:props,MidnightGhostIdle:require('../ghost-idle.js')};
 vm.runInNewContext(fs.readFileSync(require.resolve('../stage.js'),'utf8'),context);
 return {stage:context.window.MidnightStage,canvas:canvas(true),composites,labels,rects,paintOrder};
}
for(const depth of [.1,.3,.6,.95])for(const side of ['left','right'])test(`actor crossing the ${side} wing respects curtain depth at ${depth}`,()=>{
 const r=renderer(),state=D.generate(18).initial;state.pumpkin={x:side==='left'?(40-96)/288:(440-96)/288,y:depth,facing:side==='left'?'right':'left'};
 r.stage.composition(r.canvas,state,2);
 const actor=r.composites.findIndex(c=>c.actor),curtain=r.composites.findIndex(c=>c.curtain);
 assert.ok(actor>=0&&curtain>=0);
 if(D.castGeometry('pumpkin',state.pumpkin).y>191)assert.ok(actor>curtain,'a foreground actor must not have its torso cut out by a rear curtain');
 else assert.ok(actor<curtain,'the rear crossing stays behind the fabric');
});
for(const mode of ['TIL departure','BTS direction'])test(`${mode} keeps the same occlusion throughout a horizontal pass`,()=>{
 const r=renderer();
 for(const facing of ['left','right'])for(const depthOffset of [-1,0,1]){
  const set=D.generate(18).initial,actorDepth=.625,startX=facing==='left'?300:180;
  set.pumpkin={x:(startX-96)/288,y:actorDepth,facing};
  const foot=D.castGeometry('pumpkin',set.pumpkin).y;
  set.largePumpkin={x:.5,y:(foot+depthOffset-174)/46};
  const prop=D.propGeometry('largePumpkin',set.largePumpkin);
  assert.equal(prop.y,foot+depthOffset);
  const depart={direction:facing,startAt:1,speed:60};
  const endX=facing==='left'?180:300,end={...set,pumpkin:{...set.pumpkin,x:(endX-96)/288}};
  for(const offset of [-12,0,12]){
   const x=prop.x+offset;
   r.paintOrder.length=0;
   if(mode==='TIL departure'){
    const time=depart.startAt+Math.abs(x-startX)/depart.speed;
    r.stage.draw(r.canvas,'studio',{set,departure:depart,pushAt:null},time);
   }else{
    r.stage.composition(r.canvas,end,2,set,(x-startX)/(endX-startX));
   }
   // At equal depth the fixed prop is in front on both sides of the pass.
   const expected=depthOffset>=0?['actor','largePumpkin']:['largePumpkin','actor'];
   assert.deepEqual(r.paintOrder,expected,`${facing}, x offset ${offset}, depth offset ${depthOffset}`);
  }
 }
});
test('TIL hand-drawn marks reach both frame edges without labels in all replay views',()=>{
 const take=I.scenarios(12)[0],main=renderer(),mini=renderer(),dressed=renderer();
 main.stage.draw(main.canvas,'studio',take,0);
 mini.stage.draw(mini.canvas,'studio',take,0,true);
 dressed.stage.composition(dressed.canvas,D.generate(18).initial,0);
 assert.deepEqual(main.labels,[]);
 const edgePaint=paint=>paint.rects.filter(r=>r.ink==='#ddba91'&&Math.abs(r.y-193)<=4&&(r.x<46||r.x>425));
 const marks=edgePaint(main);
 const left=marks.filter(mark=>mark.x<46),right=marks.filter(mark=>mark.x>425);
 assert.ok(left.some(mark=>mark.x===0));
 assert.ok(right.some(mark=>mark.x+mark.width===main.canvas.width));
 for(const stroke of [left,right]){
  assert.ok(stroke.every(mark=>mark.width<=3&&mark.height<=3),'each stroke is built from small pixel marks');
  assert.ok(new Set(stroke.map(mark=>mark.y)).size>=3,'the stroke should vary in height along the seam');
 }
 assert.ok(marks.every(mark=>mark.afterLighting));
 assert.deepEqual(edgePaint(mini),marks);
 assert.deepEqual(mini.labels,[]);
 assert.deepEqual(dressed.labels,[]);
 assert.deepEqual(edgePaint(dressed),[]);
 for(const t of I.scenarios(12)){
  const foot=D.castGeometry('pumpkin',t.set.pumpkin).y;
  assert.equal(foot>193,I.facts(t).actorDepth==='front');
 }
});
