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
test('each difficulty can use or omit exit direction and new rounds only score push or still',()=>{
 const times=new Set(),sides=new Set(),directionCases=new Set(),otherCases=new Set(),layouts=new Set();
 for(const difficulty of ['first','standard','twisted'])for(let seed=1;seed<=35;seed++){
  const c=I.createCase(seed,difficulty),hard=difficulty==='twisted',atoms=I.atoms(c.target.rules[0].when);
  const exits=atoms.filter(a=>a.field==='exitDirection').length;
  assert.equal(atoms.some(a=>a.field==='actorFacing'),false);
  if(exits)directionCases.add(difficulty);else otherCases.add(difficulty);
  assert.ok(exits<=1);
  assert.equal(c.target.rules[0].phase,undefined);
  assert.doesNotMatch(I.describe(c.target),/\band not\b/);
  assert.equal(atoms.length,difficulty==='first'?1:difficulty==='standard'?2:3);
  for(const t of c.demos){assert.ok(t.departure);assert.equal(!!t.temporal,false);times.add(D.inductionTimeline(t).exitAt);sides.add(t.departure.direction);}
  if(hard){
   layouts.add(c.assistLayout);
   const when=c.target.rules[0].when;
   assert.equal(c.assistLayout==='flat',(when.all??when.any).length===3);
  }
 }
 assert.deepEqual(directionCases,new Set(['first','standard','twisted']));
 assert.deepEqual(otherCases,new Set(['first','standard','twisted']));
 assert.deepEqual(layouts,new Set(['left','right','flat']));
 assert.ok(times.size>30);assert.equal(sides.size,2);
});
test('Hard generates both operators in each layout, narrow rug bands and disjoint rug alternatives',()=>{
 const forms=new Set(),bands=new Set(),gaps=new Set(),fields=new Set(),rugPartners=new Set();
 for(let seed=0;seed<90;seed++){
  const c=I.createCase(seed,'twisted'),when=c.target.rules[0].when;
  const outer=when.all?'and':'or',children=when.all??when.any;
  forms.add(c.assistLayout+':'+outer);
  const atoms=I.atoms(when),rug=atoms.filter(a=>a.field==='rugLength');
  for(const a of atoms)fields.add(a.field);
  if(rug.length===2){
   rugPartners.add(atoms.find(a=>a.field!=='rugLength').field);
   const longer=rug.find(a=>a.op==='gt').value,shorter=rug.find(a=>a.op==='lt').value;
   if(longer<shorter){
    bands.add(longer+':'+shorter);
   }else{
    gaps.add(shorter+':'+longer);
    assert.ok(children.some(term=>term.any?.every(atom=>atom.field==='rugLength')));
   }
  }
 }
 assert.deepEqual(forms,new Set(['flat:and','flat:or','left:and','left:or','right:and','right:or']));
 assert.deepEqual(bands,new Set(['2:3','2:4','3:4']));
 assert.deepEqual(gaps,new Set(['2:3','2:4','3:4']));
 assert.deepEqual(fields,new Set(['lightTemperature','lightSide','rugLength','actorDepth','exitDirection',
  'largePumpkinDepth','mediumPumpkinDepth','smallPumpkinDepth','largeVsMedium','largeVsSmall','mediumVsSmall']));
 assert.ok([...rugPartners].some(field=>field!=='exitDirection'));
});
test('Hard still rejects a wrong exit side, and a stated time does not affect a correct cue',()=>{
 let testedExit=false;
 for(let seed=1;seed<=15;seed++){
  const c=I.createCase(seed,'twisted');
  const wrongSide=structuredClone(c.target),atom=I.atoms(wrongSide.rules[0].when).find(a=>a.field==='exitDirection');
  if(atom){
   testedExit=true;atom.is=atom.is==='left'?'right':'left';
   assert.ok(I.testCase(c,wrongSide,'Wrong exit').passed<5);
  }
  const correct=structuredClone(c.target);correct.rules[0].phase='after';
  const result=I.testCase(c,correct,'Correct conditions with an explicit push time');
  assert.equal(result.passed,5);
  assert.equal(result.policy.rules[0].phase,undefined);
  assert.ok(result.takes.every(t=>!t.temporal&&t.expectedAt===t.pushAt));
 }
 assert.ok(testedExit);
});
test('saved Hard rounds with timing keep their interpretation and score',()=>{
 const c=I.createCase(14,'twisted');
 c.target.rules[0].phase='before';
 c.demos=c.demos.map(t=>{const take={...t,temporal:true};return {...take,expectedAt:I.fire(c.target,take)}});
 assert.equal(I.publicCase(c).timingMatters,true);
 const late=structuredClone(c.target);late.rules[0].phase='after';
 const result=I.testCase(c,late,'Push after leaving when the conditions match');
 assert.ok(result.takes.some(t=>!t.ok&&t.expectedAt!==null&&t.pushAt!==null));
 assert.equal(I.testCase(c,c.target,'Correct').passed,5);
});
test('Hard assist offers only strict rug limits but can still explain legacy negated thresholds',()=>{
 const c=I.createCase(3,'twisted');
 const choices=I.publicCase(c).assist.suggestions;
 assert.ok(choices.includes('Rug spans less than 2 floorboards'));
 assert.ok(choices.includes('Rug spans more than 2 floorboards'));
 assert.ok(choices.every(text=>!/at (?:least|most)/.test(text)));
 const answer={conditions:['Warm lighting','Rug spans at most 2 floorboards','Actor exits right'],operators:['and-not','and'],phase:'before'};
 assert.equal(I.assistHypothesis(answer,'left'),null);
 const legacy=I.assistHypothesis({
  conditions:['Actor exits left','Light on the right','Rug spans less than 3 floorboards'],
  operators:['and','and-not'],phase:'before'
 },'right',true);
 const policy=legacy.combine(legacy.slots.map(slot=>slot.local));
 assert.equal(I.describe(policy),'Push before the actor leaves if actor exiting left and light on the right and the rug spans at least 3 floorboards. Otherwise, keep still.');
 const [take]=I.scenarios(44,true);
 take.departure.direction='left';take.set.light.x=.8;
 for(const span of [2.5,3,3.5]){
  take.set.rug.span=span;
  assert.equal(I.fire(policy,take)!==null,span>=3);
 }
});
