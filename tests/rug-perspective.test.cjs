const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');
const rug={width:.6,length:.6,x:.5,y:.5,skew:.5};
function intersection(a,b,c,d){
 const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1],t=((c[0]-a[0])*v-(c[1]-a[1])*u)/(x*v-y*u);
 return [a[0]+t*x,a[1]+t*y];
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('turning a rug tilts its long edges on the floor instead of shearing horizontal rows',()=>{
 for(const skew of [0,1]){
  const [tl,tr,br,bl]=D.rugGeometry({...rug,skew}).corners;
  assert.ok(Math.abs(tr[1]-tl[1])>3,'rear edge remains horizontal');
  assert.ok(Math.abs(br[1]-bl[1])>3,'front edge remains horizontal');
  assert.equal(Math.sign(tr[1]-tl[1]),Math.sign(br[1]-bl[1]));
 }
 const [tl,tr,br,bl]=D.rugGeometry(rug).corners;near(tl[1],tr[1]);near(bl[1],br[1]);
});

test('the carpet keeps a shallow shared perspective instead of widening into a wedge',()=>{
 let floorVP;
 for(const x of [.1,.5,.9])for(const length of [.1,.9]){
  const [tl,tr,br,bl]=D.rugGeometry({...rug,x,length}).corners,vp=intersection(tl,bl,tr,br);
  floorVP??=vp;
  near(vp[0],floorVP[0]);near(vp[1],floorVP[1]);
  const rear=Math.hypot(tr[0]-tl[0],tr[1]-tl[1]),front=Math.hypot(br[0]-bl[0],br[1]-bl[1]);
  assert.ok(front>rear&&front/rear<1.12,`excessive taper: ${front/rear}`);
 }
});

test('motif and fringe coordinates share the rug plane perspective and center of rotation',()=>{
 for(const skew of [.1,.9]){
  const g=D.rugGeometry({...rug,x:.7,skew});assert.equal(typeof g.project,'function');
  const center=g.project(.5,.5),cross=intersection(g.corners[0],g.corners[2],g.corners[1],g.corners[3]);
  near(center[0],g.x);near(center[1],g.y);near(cross[0],center[0]);near(cross[1],center[1]);
  const edgeVP=intersection(g.project(0,0),g.project(1,0),g.project(0,1),g.project(1,1));
  const motifVP=intersection(g.project(.2,.3),g.project(.8,.3),g.project(.2,.7),g.project(.8,.7));
  near(edgeVP[0],motifVP[0]);near(edgeVP[1],motifVP[1]);
  const straight=D.rugGeometry({...rug,skew:.5}).corners;
  const horizon=intersection(straight[0],straight[3],straight[1],straight[2])[1];near(edgeVP[1],horizon);
  const a=g.project(.2,1),b=g.project(.2,1.04),c=g.project(.2,.8);
  near((b[0]-a[0])*(a[1]-c[1])-(b[1]-a[1])*(a[0]-c[0]),0);
 }
});

test('extreme rug sizes and rotations stay convex and wholly on the stage floor',()=>{
 for(let mask=0;mask<32;mask++){
  const s=Object.fromEntries(['width','length','x','y','skew'].map((k,i)=>[k,(mask>>i)&1]));
  const g=D.rugGeometry(s),p=g.corners;
  for(let i=0;i<4;i++){
   const [x,y]=p[i],a=p[(i+1)%4],b=p[(i+2)%4];
   assert.ok(x>=0&&x<=480&&y>=168&&y<=232,JSON.stringify({s,x,y}));
   assert.ok((a[0]-x)*(b[1]-a[1])-(a[1]-y)*(b[0]-a[0])>0,'folded or flipped rug');
  }
 }
});
