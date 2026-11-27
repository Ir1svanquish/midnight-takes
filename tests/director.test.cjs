const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');
test('continuous sets are repeatable, varied, separated and meaningfully different',()=>{
 const unique=new Set();
 for(let seed=0;seed<1000;seed++){
  const r=D.generate(seed);assert.deepEqual(r,D.generate(seed));assert.ok(D.validState(r.target)&&D.validState(r.initial));
  assert.ok(Math.abs(r.target.pumpkin.x-r.target.chair.x)>=.18);assert.ok(Math.abs(r.initial.pumpkin.x-r.initial.chair.x)>=.18);
  const q=D.similarity(r.initial,r.target);assert.ok(q>=20&&q<=48,`${seed}: ${q}`);
  assert.equal('ghost' in r.target,false);unique.add(JSON.stringify(r.target));
 }assert.equal(unique.size,1000);
});
test('intent validation rejects conflicting axes, non-finite values and crew edits atomically',()=>{
 const s=D.generate(7).initial,copy=JSON.stringify(s);
 for(const ops of [[{op:'move',entity:'ghost',dx:.1}],[{op:'move',entity:'chair',x:.2,dx:.1}],[{op:'light',intensity:NaN}],[{op:'move',entity:'chair',dx:2}],[{op:'move',entity:'chair',dx:.1},{op:'delete'}]]){
  assert.equal(D.validCommands(ops),false);assert.throws(()=>D.apply(s,ops));assert.equal(JSON.stringify(s),copy);
 }
 const moved=D.apply(s,[{op:'move',entity:'chair',dx:.05}]);assert.deepEqual(moved.pumpkin,s.pumpkin);assert.deepEqual(moved.light,s.light);assert.equal(moved.chair.y,s.chair.y);
});
test('crew tendencies are bounded, consistent across a round and cannot reroll an unchanged intent',()=>{
 const s=D.generate(1).initial;s.chair={x:.3,y:.5};const op=[{op:'move',entity:'chair',dx:.1}],gains=[];
 for(let seed=1;seed<80;seed++){
  const a=D.apply(s,op,{seed,imperfect:true});assert.deepEqual(a,D.apply(s,op,{seed,imperfect:true}));
  assert.ok(a.chair.x>.37&&a.chair.x<.44);gains.push(a.chair.x);
  const b=D.apply(a,op,{seed,imperfect:true});assert.ok(Math.abs((b.chair.x-a.chair.x)-(a.chair.x-s.chair.x))<.018);
 }assert.ok(new Set(gains).size>8);
});
test('fine directions and corrections work continuously without disturbing other objects',()=>{
 const s=D.generate(20).initial;s.chair={x:.6,y:.5};
 const large=D.apply(s,[{op:'move',entity:'chair',dx:-.15}],{seed:20,imperfect:true});
 const fine=D.apply(s,[{op:'move',entity:'chair',dx:-.015}],{seed:20,imperfect:true});
 assert.ok(s.chair.x-fine.chair.x<(s.chair.x-large.chair.x)/4);assert.ok(fine.chair.x<s.chair.x);
 const half=D.apply(large,[{op:'move',entity:'chair',dx:(s.chair.x-large.chair.x)/2}],{seed:20,imperfect:true});assert.ok(half.chair.x>large.chair.x&&half.chair.x<s.chair.x);
 assert.equal(D.apply(s,[{op:'move',entity:'chair',dx:1}]).chair.x,1);
});
test('very small forward and back moves survive a compound cue at stage precision',()=>{
 const source=D.visible({...D.generate(41).initial,pumpkin:{x:.45,y:.42,facing:'left'},smallPumpkin:{x:.78,y:.64},mediumPumpkin:{x:.64,y:.47}});
 const result=D.apply(source,[
  {op:'move',entity:'pumpkin',dy:.009},{op:'face',direction:'right'},
  {op:'move',entity:'smallPumpkin',dy:-.009},{op:'move',entity:'mediumPumpkin',dy:-.06}
 ],{seed:75,imperfect:true});
 assert.equal(result.pumpkin.y,source.pumpkin.y+1/40);
 assert.equal(result.pumpkin.facing,'right');
 assert.ok(Math.abs(result.smallPumpkin.y-(source.smallPumpkin.y-1/46))<1e-12);
 assert.ok(result.mediumPumpkin.y<source.mediumPumpkin.y);
 assert.deepEqual(result.largePumpkin,source.largePumpkin);
 assert.equal(result.pumpkin.x,source.pumpkin.x);
 const atEdge=D.visible({...source,smallPumpkin:{...source.smallPumpkin,y:0}});
 assert.deepEqual(D.apply(atEdge,[{op:'move',entity:'smallPumpkin',dy:-.009}],{seed:75,imperfect:true}),atEdge);
});
test('similarity is deterministic, continuous and ignores values below visible precision',()=>{
 const t=D.generate(12).target;assert.equal(D.similarity(t,t),100);
 const near=D.apply(t,[{op:'move',entity:'chair',dx:t.chair.x<.5?.02:-.02}]);
 const far=D.apply(t,[{op:'move',entity:'chair',dx:t.chair.x<.5?.3:-.3}]);
 assert.ok(D.similarity(t,near)>D.similarity(t,far));assert.ok(D.similarity(t,near)<100);
 const hidden=structuredClone(t);hidden.chair.x+=.000001;assert.equal(D.similarity(hidden,t),100);
 assert.equal(D.similarity(near,t),D.similarity(t,near));
});
test('quality reward diminishes near a match and subtracts exact paid costs',()=>{
 const opening=30;
 const score=(q,paid=0)=>D.score(q,paid,opening);
 assert.equal(score(opening),0);assert.equal(score(29.9,56),0);
 assert.equal(score(100),10000);assert.equal(score(100,38),9962);
 assert.equal(D.score(48,0,48),0);assert.ok(score(99.9)<10000);
 assert.equal(D.score(60,0,20),D.score(75,0,50),'closing the same fraction of the gap earns the same points');
 assert.ok(score(41,D.cueCost(12))>score(40));
 assert.ok(score(91)-score(90)<score(51)-score(50));
 assert.ok(score(99)-score(98)<score(91)-score(90));
 assert.equal(D.score(0,1000),0);
 let paid=0;for(let n=0;n<25;n++){paid+=D.cueCost(7,n);assert.equal(D.totalCost(Array(n+1).fill(7)),paid)}
});

test('a one-pixel lighting mismatch stays minor while large lighting differences still matter',()=>{
 for(let seed=0;seed<12;seed++){
  const t=D.generate(seed).target;
  for(const axis of ['x','y']){
   const small=structuredClone(t);small.light[axis]+=(t.light[axis]>.5?-1:1)/(axis==='x'?288:40);
   const large=structuredClone(t);large.light[axis]=t.light[axis]>.5?.05:.95;
   assert.ok(D.grade(small,t).similarity>=98,`one-pixel ${axis} mismatch penalized too heavily`);
   assert.ok(D.grade(large,t).similarity<D.grade(small,t).similarity-8);
  }
 }
});
test('nearby light pools and slightly different rug sizes stay close without masking large edits',()=>{
 const target=D.visible({...D.generate(12).target,light:{x:.5,y:.5,color:'#65d4ff'},rug:{x:.5,y:.5,width:.5,length:.5,skew:.5}});
 const q=ops=>D.similarity(D.apply(target,ops),target);
 assert.ok(q([{op:'light',dx:.05,dy:.1}])>97);
 assert.ok(q([{op:'light',dx:.26}])<85);
 assert.ok(q([{op:'light',color:'#ffb548',dx:.02}])<88);
 assert.ok(q([{op:'dress',entity:'rug',dwidth:.12,dlength:.15}])>97);
 assert.ok(q([{op:'dress',entity:'rug',dwidth:.48,dlength:.45}])<82);
});
test('word cost ignores punctuation and word length while preserving English contractions',()=>{
 assert.equal(D.countWords('  Don\'t move the chair!  '),4);
 assert.equal(D.countWords('Don’t move the chair.'),4);
 assert.equal(D.countWords('left/right, back-forward; 0.25'),5);
 assert.equal(D.countWords('move the 2nd chair'),4);
 assert.equal(D.countWords('... —'),0);
 assert.equal(D.cueCost(D.countWords('Move it back.')),D.cueCost(D.countWords('Shift pumpkin backwards!')));
});
test('light exposes only position and color; hidden brightness cannot become a scoring dimension',()=>{
 const t=D.generate(123).target;assert.deepEqual(Object.keys(t.light).sort(),['color','x','y']);
 for(const fields of [{intensity:.2},{dintensity:.1},{width:.7},{dwidth:.1},{warmth:.5}])assert.equal(D.validCommands([{op:'light',...fields}]),false);
 const red=D.apply(t,[{op:'light',color:'#ff0000'}]),darkRed=D.apply(t,[{op:'light',color:'#800000'}]);assert.deepEqual(red.light,darkRed.light);assert.equal(D.similarity(red,darkRed),100);
 assert.ok(D.validCommands([{op:'light',color:'#5088ff',dx:.1}]));assert.equal(D.validCommands([{op:'light',color:'#000000'}]),false);
 assert.equal(D.validCommands([{op:'light',color:'url(secret)'}]),false);
 const moved=D.apply(red,[{op:'light',dx:.1}]);assert.equal(moved.light.color,red.light.color);
 const blue=D.apply(red,[{op:'light',color:'#5088ff'}]);assert.equal(blue.light.x,red.light.x);assert.ok(D.similarity(blue,red)<100);
 assert.deepEqual(D.visible(D.visible(blue)),D.visible(blue));
});
test('bounded conversational memory preserves actual changes and excludes target metadata',()=>{
 const before=D.generate(3).initial,after=D.apply(before,[{op:'move',entity:'chair',dx:.1}]);
 assert.deepEqual(D.context(before,[{cue:'A little right.',before,after,target:'secret',score:100}]),{current:before,recent:[{cue:'A little right.',before,after}]});
 assert.throws(()=>D.context(before,[{cue:'x',before,after:{}}]));assert.throws(()=>D.context(before,Array(4).fill({cue:'x',before,after})));
});

test('rug supports length, width, position and skew; removed dressing cannot be edited',()=>{
 const s=D.generate(44).initial;
 assert.deepEqual(Object.keys(s).sort(),['chair','largePumpkin','light','mediumPumpkin','pumpkin','rug','smallPumpkin']);
 assert.deepEqual(Object.keys(s.rug).sort(),['length','skew','width','x','y']);
 for(const k of ['width','length','x','y','skew']){
  const op={op:'dress',entity:'rug',[k]:s.rug[k]>.5?.05:.95};
  assert.ok(D.validCommands([op]));const out=D.apply(s,[op]);assert.notDeepEqual(D.rugGeometry(out.rug),D.rugGeometry(s.rug));assert.ok(D.similarity(s,out)<100);
  for(const other of Object.keys(s))if(other!=='rug')assert.deepEqual(out[other],s[other]);
  for(const other of Object.keys(s.rug))if(other!==k)assert.equal(out.rug[other],s.rug[other]);
 }
 for(const op of [{op:'dress',entity:'rug',intensity:.2},{op:'dress',entity:'rug',length:.4,dlength:.1},{op:'dress',entity:'banner',sag:.4},{op:'dress',entity:'fog',density:.3},{op:'dress',entity:'ghost',height:.2},...['__proto__','constructor',['rug']].map(entity=>({op:'dress',entity,width:.5}))])assert.equal(D.validCommands([op]),false);
});
test('legacy dressing migrates to a visible rug without rerandomizing or retaining hidden props',()=>{
 const old={pumpkin:{x:.2,y:.4,facing:'right'},chair:{x:.7,y:.6},light:{x:.5,y:.5,color:'#ffffff'},rug:{width:.6,skew:.7},banner:{sag:.4,wear:.8},fog:{density:.7,height:.8}};
 const upgraded=D.upgradeState(old);assert.ok(D.validState(upgraded));assert.deepEqual(upgraded.pumpkin,D.visible(upgraded).pumpkin);assert.equal('fog' in upgraded,false);assert.equal('banner' in upgraded,false);
 assert.equal(upgraded.rug.width,Math.round(.6*158)/158);assert.equal(upgraded.rug.skew,.7);assert.deepEqual(D.upgradeState(upgraded),upgraded);
 const bare=structuredClone(old);delete bare.rug;delete bare.banner;delete bare.fog;assert.ok(D.validState(D.upgradeState(bare)));
 const altered=structuredClone(old);altered.fog.height=0;altered.banner.sag=1;assert.deepEqual(D.upgradeState(old),D.upgradeState(altered));
});
test('random openings differ visibly in at least three groups without repeating fixed presets',()=>{
 const widths=new Set(),lengths=new Set(),positions=new Set();
 for(let seed=0;seed<1000;seed++){
  const {initial:a,target:b}=D.generate(seed);
  const moved=e=>Math.hypot((a[e].x-b[e].x)*288,(a[e].y-b[e].y)*40)>48;
  const light=D.lightDifference(a.light,b.light)>.55;
  const ac=D.rugGeometry(a.rug),bc=D.rugGeometry(b.rug);
  const rug=ac.corners.reduce((n,p,i)=>n+Math.hypot(p[0]-bc.corners[i][0],p[1]-bc.corners[i][1]),0)/4>30;
  assert.ok([moved('pumpkin'),moved('chair'),light,rug].filter(Boolean).length>=3,`insufficient separation ${seed}`);
  for(const s of [a,b])for(const [x,y] of D.rugGeometry(s.rug).corners){assert.ok(x>=0&&x<=480);assert.ok(y>=168&&y<=232)}
  widths.add(b.rug.width);lengths.add(b.rug.length);positions.add(b.rug.x);
 }
 assert.ok(widths.size>90&&lengths.size>16&&positions.size>60);
});
