const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../induction.js'),D=require('../director-engine.js');
const policy=when=>({rules:[{when}]}),eq=(field,is)=>({field,is});
test('plain descriptions of a tint or color family become the corresponding light condition',()=>{
 const examples=[
  ['Push the chair when the light looks a little reddish, otherwise, don’t.','lightColor','coral'],
  ['If the lighting seems blue-ish, push the chair.','lightColor','ice'],
  ['Push when there is a golden glow.','lightColor','amber'],
  ['Move the chair on a kinda greenish light.','lightColor','mint'],
  ['Push whenever the stage light feels warm-toned.','lightTemperature','warm'],
  ['Push when the light has a cool tint.','lightTemperature','cool']
 ];
 for(const [cue,field,color] of examples)assert.deepEqual(I.simpleColorPolicy(cue),policy(eq(field,color)),cue);
 assert.deepEqual(I.simpleColorPolicy('Push when the light is reddish or golden.'),policy({any:[eq('lightColor','coral'),eq('lightColor','amber')]}));
 assert.deepEqual(I.simpleColorPolicy('Push when the light is not pinkish.'),policy({not:eq('lightColor','coral')}));
 for(const cue of ['Push when the light is purple.','Push when the chair looks red.','Push when the lighting is reddish and the rug is short.','Push when the light is teal, otherwise move it left.'])assert.equal(I.simpleColorPolicy(cue),null,cue);
});
test('the fixed tutorial teaches a first hypothesis and a revision on fresh staged takes',()=>{
 const guessed=policy(eq('lightColor','amber')),revised=policy(eq('lightTemperature','warm'));
 const a=I.createTutorialCase(),b=I.createTutorialCase();
 assert.deepEqual(a.demos,b.demos);
 assert.deepEqual(a.demos.map(t=>[I.facts(t).lightColor,t.expectedAt!==null]),[['amber',true],['ice',false],['amber',true]]);
 assert.equal(I.publicCase(a).answer,undefined);
 assert.equal(I.publicCase(a).tutorial,true);
 const first=I.testCase(a,guessed,'Try the exact color');
 const correctFirst=I.testCase(b,revised,'Try the color family');
 assert.equal(first.trainingPassed,3);
 assert.equal(first.passed,4);
 assert.equal(correctFirst.passed,5,'a correct first hypothesis wins without a forced miss');
 assert.deepEqual(first.takes.map(I.fingerprint),correctFirst.takes.map(I.fingerprint));
 const [coral,ice]=first.takes;
 assert.equal(I.facts(coral).lightColor,'coral');assert.equal(I.facts(ice).lightColor,'ice');
 assert.deepEqual({...coral.set,light:{...coral.set.light,color:ice.set.light.color}},ice.set);
 const next=I.testCase(a,revised,'Revise the condition');
 assert.equal(next.passed,5);
 assert.equal(I.publicCase(a).solved,true);
 const shown=[...a.demos,...first.takes,...next.takes];
 assert.ok(shown.every(t=>I.sceneClear(t.set)));
 assert.equal(new Set(shown.map(I.fingerprint)).size,shown.length);
});
test('medium floor pumpkin conditions preserve identity independently of large and small props',()=>{
 const t=I.scenarios(12)[0],p=policy(eq('mediumPumpkinDepth','back'));
 assert.ok(I.validPolicy(p));
 t.set.mediumPumpkin.y=.2;t.set.smallPumpkin.y=.8;t.set.largePumpkin.y=.8;
 assert.equal(I.fire(p,t),I.pushTime);
 t.set.mediumPumpkin.y=.8;t.set.smallPumpkin.y=.2;
 assert.equal(I.fire(p,t),null);
 assert.match(I.describe(p),/medium floor pumpkin at the back/);
});
test('each floor pumpkin pair can change its left-right order independently of depth',()=>{
 const scenes=I.scenarios(12);
 for(const [field,a,b] of [['largeVsMedium','largePumpkin','mediumPumpkin'],['largeVsSmall','largePumpkin','smallPumpkin'],['mediumVsSmall','mediumPumpkin','smallPumpkin']]){
  assert.deepEqual(new Set(scenes.map(t=>I.facts(t)[field])),new Set(['left','right']));
  const t=structuredClone(scenes[0]),p=policy(eq(field,'left'));
  assert.ok(I.validPolicy(p));
  Object.assign(t.set[a],{x:.1,y:.9});Object.assign(t.set[b],{x:.8,y:.1});
  assert.equal(I.fire(p,t),I.pushTime);
  Object.assign(t.set[a],{x:.8});Object.assign(t.set[b],{x:.1});
  assert.equal(I.fire(p,t),null);
 }
 assert.match(I.describe(policy(eq('mediumVsSmall','right'))),/medium floor pumpkin is right of the small floor pumpkin/);
});
test('a saved round with the previous pumpkin order can still be completed',()=>{
 const c=I.createCase(12,'first');
 delete c.shuffledPumpkins;
 delete c.openingStyle;
 c.target=policy(eq('largeAheadOfSmall',true));
 c.demos=I.scenarios(12,false,'fixed').slice(0,3).map(t=>({...t,expectedAt:I.fire(c.target,t)}));
 c.used=new Set(c.demos.map(I.fingerprint));
 const attempt=I.testCase(c,c.target,'The big floor pumpkin is closer than the small one.');
 assert.equal(attempt.passed,5);
 for(const take of attempt.takes)assert.equal(I.facts(take).largeVsSmall,'left');
});
test('warm light AND rug longer than two floorboards judges the original visible set',()=>{
 const t=I.scenarios(12)[0],s=structuredClone(t.set);
 s.light.color='#ffb04e';s.rug.span=2.6;
 const p=policy({all:[eq('lightTemperature','warm'),{field:'rugLength',op:'gt',value:2}]});
 assert.equal(I.fire(p,{...t,set:s}),I.pushTime);
 s.rug.span=2;assert.equal(I.fire(p,{...t,set:s}),null);
 s.rug.span=2.6;s.light.color='#76b9ff';assert.equal(I.fire(p,{...t,set:s}),null);
 const inclusive=policy({field:'rugLength',op:'gte',value:2});s.rug.span=2;
 assert.equal(I.fire(inclusive,{...t,set:s}),I.pushTime);assert.equal(I.fire({rules:[]},t),null);
});
test('facts use real color and intrinsic prop identity, never signal labels',()=>{
 const t=I.scenarios(10)[0],s=t.set;s.largePumpkin.y=.9;s.smallPumpkin.y=.1;
 const f=I.facts(t);assert.equal(f.largeAheadOfSmall,true);assert.equal(f.largePumpkinDepth,'front');
 s.largePumpkin.y=.1;s.smallPumpkin.y=.9;assert.equal(I.facts(t).largeAheadOfSmall,false);
 assert.equal(I.fire(policy(eq('largeAheadOfSmall',false)),t),I.pushTime);
 for(const key of ['lamp','sigil','bells','exitAt','exitLeft'])assert.ok(!(key in t));
});
test('validation rejects obsolete triggers, invented facts, nonfinite numbers and deep nesting',()=>{
 assert.ok(I.validPolicy(policy(true)));
 for(const p of [{rules:[{on:'bell',when:true,delay:0}]},policy(eq('sigil','moon')),policy(eq('rugTilt','left')),policy({field:'rugLength',op:'gt',value:NaN}),{...policy(true),answer:true}])assert.ok(!I.validPolicy(p));
 let e=true;for(let i=0;i<8;i++)e={not:e};assert.ok(!I.validPolicy(policy(e)));
});
test('generated scenery has clear cast and rug spans in visible half-board steps',()=>{
 const scenes=I.scenarios(9);
 assert.deepEqual([...new Set(scenes.map(t=>t.set.rug.span))].sort((a,b)=>a-b),[1.5,2,2.5,3,3.5,4,4.5,5]);
 assert.deepEqual(new Set(scenes.map(t=>I.facts(t).lightTemperature)),new Set(['warm','cool']));
 for(const t of scenes){assert.ok(I.sceneClear(t.set));assert.ok(D.propsClear(t.set));assert.deepEqual(Object.keys(t.set.rug),['span']);}
});
test('three varied demonstrations fit a misleading shortcut and include push and hold',()=>{
 for(const difficulty of ['first','standard','twisted'])for(let seed=1;seed<=30;seed++){
  const c=I.createCase(seed,difficulty);assert.equal(c.demos.length,3);assert.ok(I.validPolicy(c.target));
  assert.equal(new Set(c.demos.map(I.fingerprint)).size,3);
  assert.ok(c.demos.some(t=>t.expectedAt!==null));assert.ok(c.demos.some(t=>t.expectedAt===null));
  assert.ok(c.demos.every(t=>I.matches(I.fire(c.shortcut,t),t.expectedAt)));
  assert.ok(c.pool.some(t=>I.fire(c.shortcut,t)!==I.fire(c.target,t)));
 }
});
test('fitting demos alone fails fresh tests; the target passes five new sets',()=>{
 for(const difficulty of ['first','standard','twisted'])for(let seed=1;seed<=20;seed++){
  const c=I.createCase(seed,difficulty),target=JSON.stringify(c.target),before=JSON.stringify(c.demos);
  const wrong=I.testCase(c,c.shortcut,'A shortcut.');assert.ok(wrong.passed<5);assert.equal(wrong.takes.length,5);
  const right=I.testCase(c,c.target,'The correct rule.');assert.equal(right.passed,5);assert.equal(c.solved,true);
  const keys=[...c.demos,...wrong.takes,...right.takes].map(I.fingerprint);assert.equal(new Set(keys).size,keys.length);
  assert.equal(JSON.stringify(c.target),target);assert.equal(JSON.stringify(c.demos),before);
 }
});

test('new opening styles mix friendly tests with stronger but truthful counterexamples',()=>{
 const styles=new Set();let stronger=0;
 for(let n=1;n<=20;n++){
  const seed=Math.imul(n,0x9e3779b1)>>>0,c=I.createCase(seed,'standard');
  const familiar={...c,openingStyle:'familiar',attempts:[],used:new Set(c.used)};
  const challenge={...c,openingStyle:'challenge',attempts:[],used:new Set(c.used)};
  styles.add(c.openingStyle);
  const easy=I.testCase(familiar,c.shortcut,'A reasonable first rule');
  const hard=I.testCase(challenge,c.shortcut,'A reasonable first rule');
  if(hard.passed<easy.passed)stronger++;
  assert.ok(hard.passed<=easy.passed);
  assert.equal(hard.takes.length,5);
  assert.ok(hard.takes.some(t=>t.expectedAt===null)&&hard.takes.some(t=>t.expectedAt!==null));
  for(const take of hard.takes)assert.equal(take.ok,I.matches(I.fire(c.shortcut,take),I.fire(c.target,take),take));
 }
 assert.deepEqual(styles,new Set(['familiar','challenge']));
 assert.ok(stronger>=14);
});
test('difficulty combines distinct conditions and every generated atom can be true or false',()=>{
 const pumpkinFields=new Set(['largePumpkinDepth','mediumPumpkinDepth','smallPumpkinDepth','largeVsMedium','largeVsSmall','mediumVsSmall']);
 const included=new Set();
 for(const difficulty of ['first','standard','twisted'])for(let seed=1;seed<=30;seed++){
  const c=I.createCase(seed,difficulty),atoms=I.atoms(c.target.rules[0].when);
  assert.equal(atoms.length,difficulty==='first'?1:difficulty==='standard'?2:3);
  const repeatedRug=atoms.filter(a=>a.field==='rugLength').length===2;
  assert.equal(new Set(atoms.map(a=>a.field)).size,atoms.length-Number(repeatedRug&&difficulty==='twisted'));
  assert.ok(atoms.every(a=>a.field!=='largeAheadOfSmall'),'new rounds compare horizontal order');
  assert.ok(atoms.filter(a=>a.field.endsWith('PumpkinDepth')).length<=1);
  assert.ok(atoms.filter(a=>a.field.includes('Vs')).length<=1);
  for(const a of atoms)if(pumpkinFields.has(a.field))included.add(a.field);
  for(const atom of atoms){assert.ok(c.pool.some(t=>I.fire(policy(atom),t)!==null));assert.ok(c.pool.some(t=>I.fire(policy(atom),t)===null));}
 }
 assert.deepEqual(included,pumpkinFields);
});
test('public cases hide policy and never-push faces multiple positive scenes',()=>{
 const c=I.createCase(71,'twisted'),a=I.testCase(c,{rules:[]},'Never push.');
 assert.ok(a.passed<=2);assert.ok(a.takes.filter(t=>t.expectedAt!==null).length>=3);
 const v=I.publicCase(c);for(const k of ['target','shortcut','pool','seed','used'])assert.ok(!(k in v));
 assert.ok(!('policy' in v.attempts[0]));assert.equal(I.matches(null,I.pushTime),false);
});
test('numeric counterexamples probe between hypothesis and target thresholds, including equality',()=>{
 const c=I.createCase(4,'first');c.target=policy({field:'rugLength',op:'lt',value:3});
 delete c.halfRugs; // Resume a round started before the half-board change.
 const a=I.testCase(c,policy({field:'rugLength',op:'lt',value:2.25}),'Shorter than 2.25');assert.ok(a.passed<5);assert.ok(a.takes.some(t=>t.set.rug.span===2.5&&!t.ok));
 const b=I.testCase(c,policy({field:'rugLength',op:'lte',value:3}),'At most three');assert.ok(b.passed<5);assert.ok(b.takes.some(t=>t.set.rug.span===3&&!t.ok));
});
test('numeric probes retain companion predicates for a conjunctive hidden rule',()=>{
 const c=I.createCase(40,'twisted');c.target=policy({all:[{field:'rugLength',op:'lt',value:4},eq('actorDepth','front'),eq('largeAheadOfSmall',true)]});
 delete c.halfRugs;
 const p=structuredClone(c.target);p.rules[0].when.all[0].op='lte';
 const a=I.testCase(c,p,'Inclusive boundary');assert.ok(a.passed<5);assert.ok(a.takes.some(t=>!t.ok&&t.set.rug.span===4));
});
test('numeric probes include the intervals outside the submitted thresholds',()=>{
 const c=I.createCase(1,'twisted');c.target=policy({all:[eq('lightSide','right'),eq('exitDirection','left')]});
 const p=structuredClone(c.target);
 p.rules[0].when={all:[p.rules[0].when,{field:'rugLength',op:'gte',value:1.75}]};
 const a=I.testCase(c,p,'Only with at least 1.75 boards');assert.ok(a.passed<5);assert.ok(a.takes.some(t=>t.set.rug.span===1.5&&!t.ok));
});
test('equivalent rug thresholds do not invent a length between playable sizes',()=>{
 const c=I.createCase(4,'first');c.target=policy({field:'rugLength',op:'lt',value:3});
 const a=I.testCase(c,policy({field:'rugLength',op:'lte',value:2.5}),'At most two and a half');assert.equal(a.passed,5);
});
test('new TIL rounds use half-board rugs in demonstrations and newly tested scenes',()=>{
 for(const c of [I.createTutorialCase(),...['first','standard','twisted'].map(level=>I.createCase(7,level))]){
  assert.ok((c.pool??c.demos).every(t=>t.set.rug.span%1===.5));
  assert.ok(c.demos.every(t=>t.set.rug.span%1===.5));
  assert.ok(I.testCase(c,{rules:[]},'Keep still').takes.every(t=>t.set.rug.span%1===.5));
 }
 const c=I.createCase(4,'first'),shorter=policy({field:'rugLength',op:'lt',value:3}),atMost=policy({field:'rugLength',op:'lte',value:3});
 c.target=shorter;
 assert.equal(I.hypothesisKey(shorter,false,c.halfRugs),I.hypothesisKey(atMost,false,c.halfRugs));
 assert.equal(I.testCase(c,atMost,'Three boards or shorter').passed,5);
});
test('six valid hypotheses exhaust a case and reveal its rule; earlier wins rank higher',()=>{
 const c=I.createCase(17);assert.equal(I.publicCase(c).limit,6);assert.equal(I.publicCase(c).answer,undefined);assert.equal(I.publicCase(c).answerNote,undefined);
 for(let i=0;i<6;i++)I.testCase(c,{rules:[]},'Never push '+i);
 const view=I.publicCase(c);assert.equal(view.exhausted,true);assert.equal(view.solved,false);assert.equal(view.answer,I.describe(c.target));
 assert.throws(()=>I.testCase(c,c.target,'Too late'),/complete/);
 const win=I.createCase(18);I.testCase(win,win.target,'A correct hypothesis');const victory=I.publicCase(win);
 assert.equal(victory.rank.stars,6);assert.equal(victory.exhausted,false);assert.equal(victory.answer,I.describe(win.target));assert.ok(victory.answerNote.conditions.length);
});
