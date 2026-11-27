const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../induction.js'),D=require('../director-engine.js');
const rule=(when=true,phase='before')=>({rules:[{when,phase}]});
test('departure walks both ways without mutating initial scenery and stays outside after exit',()=>{
 const base=I.scenarios(61)[0];
 for(const direction of ['left','right']){
  const t={...base,departure:{direction,startAt:1.2,speed:80}},before=JSON.stringify(t.set),tl=D.inductionTimeline(t);
  const start=D.inductionFrame(t,0),mid=D.inductionFrame(t,(tl.startAt+tl.exitAt)/2),end=D.inductionFrame(t,tl.exitAt+.1);
  assert.equal(start.set.pumpkin.x,t.set.pumpkin.x);assert.equal(start.actor.distance,0);
  assert.ok(mid.actor.distance>30);assert.equal(mid.set.pumpkin.facing,direction);assert.equal(mid.actor.hidden,false);
  assert.equal(end.actor.hidden,true);assert.ok(direction==='left'?end.set.pumpkin.x<0:end.set.pumpkin.x>1);
  assert.equal(JSON.stringify(t.set),before);assert.deepEqual(I.facts(t),I.facts({...t,set:JSON.parse(before)}));
  assert.ok(tl.beforeAt>tl.startAt&&tl.beforeAt+.8<tl.exitAt);assert.ok(tl.afterAt>tl.exitAt);assert.ok(tl.duration>tl.afterAt+1);
 }
});
test('exit direction judges the side the actor leaves from, even when his opening pose faces the other way',()=>{
 const t={...I.scenarios(62)[0],temporal:true,departure:{direction:'right',startAt:1.3,speed:78}};t.set.pumpkin.facing='left';
 assert.equal(I.facts(t).exitDirection,'right');assert.ok(!('actorFacing' in I.facts(t)));
 const rightExit={field:'exitDirection',is:'right'};
 assert.ok(I.fire({rules:[{when:rightExit}]},{...t,temporal:false})!==null);
 assert.ok(!I.validPolicy(rule({field:'actorFacing',is:'left'})));
 const before=I.fire(rule(),t),after=I.fire(rule(true,'after'),t),tl=D.inductionTimeline(t);
 assert.ok(before<tl.exitAt&&after>tl.exitAt);assert.equal(I.matches(before,after,t),false);
 assert.equal(I.matches(before,after,{...t,temporal:false}),true);assert.equal(I.matches(null,after,t),false);
 assert.equal(I.fire(rule({field:'exitDirection',is:'left'}),t),null);
 assert.ok(!I.validPolicy(rule(true,'during')));assert.ok(!I.validPolicy({rules:[{when:true,phase:'after',delay:3}]}));
});
test('each difficulty can use the exit side instead of opening facing, and only Hard requires timing',()=>{
 const times=new Set(),sides=new Set(),phases=new Set(),directionCases=new Set();
 for(const difficulty of ['first','standard','twisted'])for(let seed=1;seed<=35;seed++){
  const c=I.createCase(seed,difficulty),hard=difficulty==='twisted',atoms=I.atoms(c.target.rules[0].when);
  const exits=atoms.filter(a=>a.field==='exitDirection').length;
  assert.equal(atoms.some(a=>a.field==='actorFacing'),false);
  if(exits)directionCases.add(difficulty);
  assert.ok(hard?exits===1:exits<=1);
  assert.equal(!!c.target.rules[0].phase,hard);
  assert.equal(atoms.length,difficulty==='first'?1:difficulty==='standard'?2:3);
  for(const t of c.demos){assert.ok(t.departure);assert.equal(!!t.temporal,hard);times.add(D.inductionTimeline(t).exitAt);sides.add(t.departure.direction);}
  if(hard){phases.add(c.target.rules[0].phase);assert.equal(new Set(c.demos.map(t=>t.departure.direction)).size,2);}
 }
 assert.deepEqual(directionCases,new Set(['first','standard','twisted']));
 assert.ok(times.size>30);assert.equal(sides.size,2);assert.deepEqual(phases,new Set(['before','after']));
});
test('wrong timing and wrong exit side each get an honest unseen counterexample',()=>{
 for(let seed=1;seed<=15;seed++){
  const c=I.createCase(seed,'twisted'),wrong=structuredClone(c.target);
  wrong.rules[0].phase=wrong.rules[0].phase==='after'?'before':'after';
  const a=I.testCase(c,wrong,'Same conditions, wrong timing');assert.ok(a.passed<5);
  assert.ok(a.takes.some(t=>!t.ok&&t.pushAt!==null&&t.expectedAt!==null));
  const wrongSide=structuredClone(c.target),atom=I.atoms(wrongSide.rules[0].when).find(a=>a.field==='exitDirection');atom.is=atom.is==='left'?'right':'left';
  assert.ok(I.testCase(c,wrongSide,'Wrong exit').passed<5);
  assert.equal(I.testCase(c,c.target,'Correct').passed,5);
 }
});
