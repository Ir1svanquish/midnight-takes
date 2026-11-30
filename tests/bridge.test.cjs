const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {makeServer,configuration}=require('../studio-server.cjs');
const D=require('../director-engine.js');
const origin='http://127.0.0.1:8767';
async function fixture(t,reader,options={}){
 const server=makeServer(reader,origin,options);await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 function request(method,path,cookie,data,extra={}){return new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port:server.address().port,path,method,headers:{Host:new URL(origin).host,Origin:origin,'x-midnight-readback':'1','content-type':'application/json',...(cookie?{Cookie:cookie}:{}),...extra}},res=>{let text='';res.on('data',b=>text+=b);res.on('end',()=>resolve({status:res.statusCode,body:res.headers['content-type']==='application/json'?JSON.parse(text):text,headers:res.headers}))});req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
 })}
 return {server,request,session:async()=>(await request('GET','/api/status')).headers['set-cookie'][0].split(';')[0],post:(cookie,data,extra)=>request('POST','/api/readback',cookie,data,extra)};
}
const cue='Wait for the bell.',policy={on:'bell',delay:0,only:'all'};
async function wrongExitRound(t){
 const I=require('../induction.js'),round=I.createCase(9,'twisted');
 const cases=new Map();let calls=0;
 const caseStore={get(id){return cases.get(id)},set(id,value){cases.set(id,value)},prune(){}};
 const f=await fixture(t,async()=>{
  const exit=I.atoms(round.target.rules[0].when).find(a=>a.field==='exitDirection');
  const wrongSide={field:'exitDirection',is:exit.is==='left'?'right':'left'};
  const clauses=[
   wrongSide,
   ...[1.5,2.5,3.5,4.5].map(value=>({all:[{field:'rugLength',op:'gt',value},wrongSide]})),
   {all:[{field:'lightSide',is:'right'},wrongSide]},
  ];
  return {policy:{rules:[{when:clauses[calls++]}]}};
 },{caseStore});
 const player=await f.session(),id=player.split('=')[1].split('.')[0];
 round.id='wrong-exit-round';round.until=Date.now()+60000;cases.set(id,round);
 const c=(await f.request('GET','/api/til',player)).body.case;
 return {f,player,c,calls:()=>calls};
}
test('a durable case store preserves the tutorial and a prior guess across service instances',async t=>{
 const rows=new Map(),secret='fixed signing secret for deployment tests';
 const caseStore={
  get(id){return rows.has(id)?structuredClone(rows.get(id)):undefined},
  set(id,value){rows.set(id,structuredClone(value))},
  prune(){},
 };
 const options={secret,caseStore};
 const reader=async()=>({policy:{rules:[{when:{field:'lightTemperature',is:'warm'}}]}});
 const first=await fixture(t,reader,options),player=await first.session();
 const opened=(await first.request('POST','/api/til/new',player,{difficulty:'first',tutorial:true})).body.case;
 const attempt=await first.post(player,{scene:'induction',cue:'Push the chair if the light is amber.',caseId:opened.id,attempt:0});
 assert.equal(attempt.status,200);
 assert.equal(attempt.body.case.attempts.length,1);
 assert.equal(attempt.body.case.solved,false);
 const second=await fixture(t,reader,options);
 const resumed=(await second.request('GET','/api/til',player)).body.case;
 assert.deepEqual(resumed,attempt.body.case);
 const final=await second.post(player,{scene:'induction',cue:'Push when the scene has a warm glow.',caseId:opened.id,attempt:1});
 assert.equal(final.status,200);
 assert.equal(final.body.case.solved,true);
 assert.equal(final.body.case.attempts.length,2);
});

test('explicit red-light guesses use coral and leave compound hypotheses to the reader',async t=>{
 let calls=0;
 const f=await fixture(t,async()=>{calls++;return {unclear:true}}),player=await f.session();
 const c=(await f.request('POST','/api/til/new',player,{difficulty:'first',tutorial:true})).body.case;
 const read=(cue,attempt)=>f.post(player,{scene:'induction',cue,caseId:c.id,attempt});
 const exact=await read("Push the chair when the light is red, otherwise, don't",0);
 assert.equal(exact.status,200);assert.match(exact.body.case.attempts[0].readback,/coral lighting/);assert.equal(calls,0);
 const compound=await read('Push the chair when the light is red and the rug is short.',1);
 assert.equal(compound.body.unclear,true);assert.equal(calls,1);
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,1);
});
test('unsupported rug depth is refused instead of being tested as rug width',async t=>{
 let calls=0;
 const f=await fixture(t,async()=>{calls++;return {policy:{rules:[{when:{field:'rugLength',op:'eq',value:3}}]}}}),player=await f.session();
 const c=(await f.request('GET','/api/til',player)).body.case;
 const read=cue=>f.post(player,{scene:'induction',cue,caseId:c.id,attempt:0});
 const depth=await read('Push if the carpet is three floorboards thick from front to back.');
 assert.equal(depth.body.reason,'rug-depth');assert.equal(calls,0);
 assert.equal((await read('Push if the rug spans exactly three floorboards.')).body.case.attempts.length,1);
});
test('an untimed curtain exit checks the stated side and ignores incidental push timing',async t=>{
 let when=true,phase='after';
 const f=await fixture(t,async()=>({policy:{rules:[{when,phase}]}})),player=await f.session();
 const c=(await f.request('GET','/api/til',player)).body.case;
 const read=()=>f.post(player,{scene:'induction',cue:'Once the pumpkin guy is off through the left curtain, nudge the chair if the rug is short.',caseId:c.id,attempt:0});
 assert.equal((await read()).body.reason,'exit-omitted');
 when={field:'exitDirection',is:'right'};
 assert.equal((await read()).body.reason,'exit-omitted');
 when={field:'exitDirection',is:'left'};phase='before';
 const answer=(await read()).body.case.attempts[0];
 assert.equal(answer.readback,'Push if actor exiting left. Otherwise, keep still.');
 assert.ok(answer.takes.every(take=>take.pushAt===null||take.pushAt===require('../induction.js').pushTime));
});
test('clear compound scenery guesses bypass a slow reader and preserve both conditions',async t=>{
 const f=await fixture(t,async()=>{throw Error('These supported guesses should be parsed locally')});
 for(const [cue,expected] of [
  ['Push the chair only when the light is cool and is on the left. Otherwise keep still.',/cool lighting and light on the left/],
  ['Push if the actor starts in the back half of the stage and the rug is longer than two floorboards. Otherwise keep still.',/actor initially at the back and the rug spans more than 2 floorboards/]
 ]){
  const player=await f.session(),c=(await f.request('GET','/api/til',player)).body.case;
  const reply=await f.post(player,{scene:'induction',cue,caseId:c.id,attempt:0});
  assert.equal(reply.status,200);
  assert.match(reply.body.case.attempts[0].readback,expected);
 }
});
test('standalone curtain cues keep the exit side and ignore timing in new Hard rounds',async t=>{
 let calls=0;
 const f=await fixture(t,async()=>{calls++;return {unclear:true}});
 for(const [cue,expected] of [
  ['Once the pumpkin guy is off through the left curtain, nudge the chair.',/Push if actor exiting left/],
  ['Give the chair a shove as the guy in the hat heads out through the right wing.',/Push if actor exiting right/]
 ]){
  const player=await f.session(),c=(await f.request('POST','/api/til/new',player,{difficulty:'twisted'})).body.case;
  const result=await f.post(player,{scene:'induction',cue,caseId:c.id,attempt:0});
  assert.match(result.body.case.attempts[0].readback,expected);
 }
 assert.equal(calls,0);
});
test('an explicit exit side cannot disappear from an accepted Hard cue',async t=>{
 const condition={any:[{field:'rugLength',op:'gt',value:2},{field:'largePumpkinDepth',is:'front'}]};
 let keepDirection=false;
 const f=await fixture(t,async()=>({policy:{rules:[{when:keepDirection?{all:[{field:'exitDirection',is:'left'},condition]}:condition,phase:'before'}]}})),player=await f.session();
 const c=(await f.request('POST','/api/til/new',player,{difficulty:'twisted'})).body.case;
 const data={scene:'induction',cue:'Before the actor exits left, push if the rug is longer than two floorboards OR the large floor pumpkin is at the front. Otherwise keep still.',caseId:c.id,attempt:0};
 const wrong=await f.post(player,data);assert.equal(wrong.status,200);assert.equal(wrong.body.unclear,true);assert.equal(wrong.body.reason,'exit-omitted');
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,0);
 keepDirection=true;const right=await f.post(player,data);assert.equal(right.body.case.attempts.length,1);assert.match(right.body.case.attempts[0].readback,/actor exiting left/);
});
test('a reader swapping a named pumpkin is refused without consuming a guess',async t=>{
 let field='smallPumpkinDepth';const f=await fixture(t,async()=>({policy:{rules:[{when:{field,is:'back'}}]}})),player=await f.session();
 const c=(await f.request('GET','/api/til',player)).body.case;
 const data={scene:'induction',cue:'Push when the medium floor pumpkin is at the back.',caseId:c.id,attempt:0};
 const wrong=await f.post(player,data);assert.equal(wrong.status,200);assert.equal(wrong.body.unclear,true);assert.equal(wrong.body.reason,'subject-mismatch');
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,0);
 field='mediumPumpkinDepth';const right=await f.post(player,data);
 assert.equal(right.status,200);assert.equal(right.body.case.attempts.length,1);assert.match(right.body.case.attempts[0].readback,/medium floor pumpkin/);
});
test('readback keeps floor pumpkin order distinct from opening depth and exit side',async t=>{
 let calls=0;const f=await fixture(t,async()=>{
  calls++;
  return {policy:{rules:[{when:{all:[{field:'smallPumpkinDepth',is:'front'},{field:'largeVsSmall',is:'right'},{field:'exitDirection',is:'left'}]},phase:'after'}]}};
 }),player=await f.session();
 const c=(await f.request('POST','/api/til/new',player,{difficulty:'twisted'})).body.case;
 const testCue=(cue,attempt)=>f.post(player,{scene:'induction',cue,caseId:c.id,attempt});
 const simple=await testCue('Push when the little pumpkin sits to the left of the big one.',0);
 assert.equal(simple.status,200);assert.equal(calls,0);
 assert.match(simple.body.case.attempts[0].readback,/large floor pumpkin is right of the small floor pumpkin/);
 const combined=await testCue('After the actor exits left, push if the little pumpkin starts at the front and sits to the left of the big one.',1);
 assert.equal(combined.status,200);assert.equal(calls,1);
 assert.match(combined.body.case.attempts[1].readback,/Push if .*small floor pumpkin at the front.*large floor pumpkin is right of the small floor pumpkin.*actor exiting left/);
});
test('saved rounds keep their original pumpkin rule, and new rounds reject relative depth for free',async t=>{
 const I=require('../induction.js'),stored=Object.assign(new Map(),{prune(){}});
 const policy={rules:[{when:{all:[{field:'largeAheadOfSmall',is:false},{field:'rugLength',op:'lt',value:4}]}}]};
 const cue='Push if the large floor pumpkin is behind the small one and the rug spans less than four floorboards.';
 const f=await fixture(t,async()=>({policy}),{caseStore:stored}),player=await f.session();
 const playerId=player.split('=')[1].split('.')[0],old=I.createCase(12,'standard');
 delete old.shuffledPumpkins;delete old.openingStyle;
 old.id='previous-pumpkin-rules';old.until=Date.now()+60000;old.target=policy;
 old.demos=I.scenarios(12,false,'fixed').slice(0,3).map(t=>({...t,expectedAt:I.fire(policy,t)}));
 old.used=new Set(old.demos.map(I.fingerprint));stored.set(playerId,old);
 const submit=(c,attempt=0)=>f.post(player,{scene:'induction',cue,caseId:c.id,attempt});
 const finished=(await submit(old)).body.case;
 assert.equal(finished.solved,true);
 assert.equal(finished.previousPumpkinRules,true);
 assert.match(finished.answer,/large floor pumpkin behind the small one/);
 const opened=await f.request('POST','/api/til/new',player,{difficulty:'standard'});
 assert.equal(opened.status,200);
 const next=opened.body.case;
 assert.notEqual(next.id,old.id);
 assert.ok(!next.previousPumpkinRules);
 assert.deepEqual((await submit(next)).body,{unclear:true,reason:'pumpkin-relative-depth'});
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,0);
});
test('difficulty can change before guessing but a started round cannot be replaced before completion',async t=>{
 const {f,player,c}=await wrongExitRound(t);
 assert.equal(c.difficulty,'twisted');
 await f.post(player,{scene:'induction',cue:'First rug theory',caseId:c.id,attempt:0});
 const blocked=await f.request('POST','/api/til/new',player,{difficulty:'first'});
 assert.equal(blocked.status,409);assert.match(blocked.body.error,/Finish/);
 assert.equal((await f.request('GET','/api/til',player)).body.case.id,c.id);
 for(let i=1;i<6;i++)await f.post(player,{scene:'induction',cue:'Revised rug theory '+i,caseId:c.id,attempt:i});
 const next=await f.request('POST','/api/til/new',player,{difficulty:'first'});
 assert.equal(next.status,200);assert.notEqual(next.body.case.id,c.id);assert.equal(next.body.case.attempts.length,0);
});
test('induction sessions hide answers, isolate players and commit each test only once',async t=>{
 const seen=[];const f=await fixture(t,async(scene,cue,context)=>{seen.push({scene,cue,context});return {policy:{rules:[]}}});
 const a=await f.session(),b=await f.session();
 const first=await f.request('GET','/api/til',a);assert.equal(first.status,200);
 const c=first.body.case;assert.equal(c.demos.length,3);assert.ok(!('target' in c));
 const other=(await f.request('GET','/api/til',b)).body.case;assert.notEqual(c.id,other.id);
 const data={scene:'induction',cue:'Never move the chair.',caseId:c.id,attempt:0,target:'do not send'};
 const result=await f.post(a,data);assert.equal(result.status,200);assert.equal(result.body.case.attempts.length,1);assert.equal(result.body.case.attempts[0].takes.length,5);
 assert.deepEqual(seen,[{scene:'induction',cue:data.cue,context:{}}]);
 assert.equal((await f.post(a,data)).body.case.attempts.length,1);assert.equal(seen.length,1);
 assert.equal((await f.post(b,data)).status,409);
 assert.equal((await f.post(a,{...data,attempt:1})).status,400);
 assert.equal((await f.request('GET','/api/til',a)).body.case.attempts.length,1);
});
test('a previously tested hypothesis cannot spend another guess just by changing wording',async t=>{
 const warm={field:'lightTemperature',is:'warm'},long={field:'rugLength',op:'gt',value:3};
 const f=await fixture(t,async(_scene,cue)=>({policy:{rules:[{when:{all:cue==='Second wording'?[long,warm]:[warm,long]},phase:'before'}]}}));
 const player=await f.session(),c=(await f.request('POST','/api/til/new',player,{difficulty:'twisted'})).body.case;
 const submit=(cue,attempt)=>f.post(player,{scene:'induction',cue,caseId:c.id,attempt});
 assert.equal((await submit('First wording',0)).body.case.attempts.length,1);
 assert.deepEqual((await submit('Second wording',1)).body,{unclear:true,reason:'unchanged-rule'});
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,1);
});
test('distributing an equivalent hypothesis is free, but changing a condition spends a guess',async t=>{
 const I=require('../induction.js'),stored=new Map();
 const warm={field:'lightTemperature',is:'warm'},left={field:'exitDirection',is:'left'};
 const long={field:'rugLength',op:'gt',value:3},longer={...long,value:4};
 const guesses=[{all:[left,{any:[warm,long]}]},{any:[{all:[left,warm]},{all:[left,long]}]},{any:[{all:[left,warm]},{all:[left,longer]}]}];
 let next=0;
 const f=await fixture(t,async()=>({policy:{rules:[{when:guesses[next++]}]}}),{caseStore:stored});
 const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(55,'twisted');
 round.until=Date.now()+60000;stored.set(id,round);
 const submit=(cue,attempt)=>f.post(player,{scene:'induction',cue,caseId:round.id,attempt});
 assert.equal((await submit('First grouping',0)).body.case.attempts.length,1);
 assert.deepEqual((await submit('Same grouping expanded',1)).body,{unclear:true,reason:'unchanged-rule'});
 assert.equal((await submit('Revised rug range',1)).body.case.attempts.length,2);
});
test('Hard assist applies left, right and flat layouts without a model call for listed conditions',async t=>{
 const I=require('../induction.js'),stored=new Map(),seen=[];
 const f=await fixture(t,async(...args)=>{seen.push(args);throw Error('Unexpected model call')},{caseStore:stored});
 for(const [seed,layout,conditions,operators] of [
  [0,'flat',['Large floor pumpkin at the back','Cool lighting','Actor initially at the front'],['or','or']],
  [2,'left',['Actor initially at the back','Light on the left','Medium floor pumpkin at the back'],['and','or']],
  [3,'left',['Actor initially at the back','Rug spans more than 3 floorboards','Warm lighting'],['or','and']],
  [4,'right',['Light on the left','Large floor pumpkin at the back','Rug spans less than 4 floorboards'],['and','or']],
  [6,'flat',['Medium floor pumpkin at the back','Large floor pumpkin is left of the medium floor pumpkin','Actor exits left'],['and','and']],
  [10,'right',['Rug spans less than 4 floorboards','Actor initially at the front','Light on the right'],['or','and']]
 ]){
  const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(seed,'twisted');
  round.until=Date.now()+60000;stored.set(id,round);
  const {body:{case:c}}=await f.request('GET','/api/til',player);
  assert.deepEqual(Object.keys(c.assist).sort(),['branches','conflicts','coverage','layout','suggestions']);
  assert.equal(c.assist.layout,layout);
  assert.ok(conditions.every(label=>c.assist.suggestions.includes(label)));
  assert.ok(!('target' in c));
  const data={scene:'induction',assist:{conditions,operators,layout},caseId:c.id,attempt:0};
  const stale=await f.post(player,{...data,assist:{...data.assist,layout:layout==='right'?'left':'right'}});
  assert.equal(stale.status,409);
  const reply=await f.post(player,data);
  assert.equal(reply.status,200);
  assert.equal(reply.body.case.attempts[0].passed,5);
  assert.equal(reply.body.case.attempts[0].trainingPassed,3);
  assert.equal(I.hypothesisKey(round.attempts[0].policy,false),I.hypothesisKey(round.target,false));
  if(seed===4){
   assert.match(reply.body.case.attempts[0].readback,/if light on the left and \(large floor pumpkin at the back or the rug spans less than 4 floorboards\)/);
   assert.deepEqual(reply.body.case.answerNote.conditions,['The light is on the left','Either the large floor pumpkin is in the back half of the stage or the rug spans less than 4 floorboards']);
  }
  if(layout==='flat'){
   assert.doesNotMatch(reply.body.case.attempts[0].cue,/[()]/);
   assert.equal(reply.body.case.answerNote.conditions.length,3);
  }
  assert.equal((await f.post(player,data)).body.replayed,true);
  assert.equal((await f.request('GET','/api/til',player)).body.case.assist.layout,layout);
 }
 assert.equal(seen.length,0);
});
test('Hard assist tests operator guesses even when their pattern differs from the hidden rule',async t=>{
 const I=require('../induction.js'),stored=new Map();
 const f=await fixture(t,async()=>{throw Error('Unexpected model call')},{caseStore:stored});
 const conditions=['Warm lighting','Rug spans more than 3 floorboards','Actor exits left'];
 for(const [seed,operators,shouldPush] of [
  [6,['and','or'],(warm,long,left)=>(warm&&long)||left],
  [3,['and','and'],(warm,long,left)=>warm&&long&&left],
  [4,['or','or'],(warm,long,left)=>warm||long||left]
 ]){
  const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(seed,'twisted');
  round.id='operator-guess-'+seed;round.until=Date.now()+60000;stored.set(id,round);
  const reply=await f.post(player,{scene:'induction',assist:{conditions,operators,layout:round.assistLayout},caseId:round.id,attempt:0});
  assert.equal(reply.status,200);
  assert.equal(reply.body.case.attempts.length,1);
  const [attempt]=reply.body.case.attempts;
  assert.equal(attempt.takes.length,5);
  for(const take of attempt.takes){
   const f=I.facts(take);
   assert.equal(take.pushAt!==null,shouldPush(f.lightTemperature==='warm',f.rugLength>3,f.exitDirection==='left'));
  }
 }
});
test('Hard assist rejects real conflicts for free and accepts a compatible 3.5-board band',async t=>{
 const I=require('../induction.js'),stored=new Map();let reads=0;
 const f=await fixture(t,async()=>{reads++;return {policy:{rules:[{when:{field:'lightColor',is:'ice'}}]}}},{caseStore:stored});
 const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(61,'twisted');
 round.id='half-board-round';round.until=Date.now()+60000;stored.set(id,round);
 const {body:{case:c}}=await f.request('GET','/api/til',player);
 const testRule=conditions=>f.post(player,{scene:'induction',assist:{conditions,operators:['and','and'],layout:'flat'},caseId:c.id,attempt:0});
 const conflicts=[
  ['Warm lighting','Cool lighting','Actor exits left'],
  ['Warm lighting','The illumination resembles a winter sky','Actor exits left'],
  ['Rug spans more than 3 floorboards','Rug spans less than 3 floorboards','Actor exits left'],
  ['Large floor pumpkin at the front','Large floor pumpkin at the back','Actor exits right'],
  ['Large floor pumpkin is left of the medium floor pumpkin','Medium floor pumpkin is left of the small floor pumpkin','Large floor pumpkin is right of the small floor pumpkin']
 ];
 for(const conditions of conflicts)assert.deepEqual((await testRule(conditions)).body,{unclear:true,reason:'assist-conflict',cached:false});
 assert.equal(reads,1);
 const answer=await testRule(['Rug spans more than 3 floorboards','Rug spans less than 4 floorboards','Warm lighting']);
 assert.equal(answer.body.case.attempts.length,1);
 const [attempt]=answer.body.case.attempts;
 assert.equal(attempt.passed,5);
 assert.ok(attempt.takes.filter(take=>take.expectedAt!==null).every(take=>take.set.rug.span===3.5));
});
test('Hard assist allows disjoint rug ranges under OR and checks grouped alternatives',async t=>{
 const I=require('../induction.js'),stored=new Map();
 const f=await fixture(t,async()=>{throw Error('Unexpected model call')},{caseStore:stored});
 for(const [seed,operators] of [[6,['or','and']],[4,['and','or']]]){
  const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(seed,'twisted');
  round.id='rug-alternatives-'+seed;round.until=Date.now()+60000;stored.set(id,round);
  const {body:{case:c}}=await f.request('GET','/api/til',player),layout=c.assist.layout;
  const conditions=layout==='right'
   ?['Actor exits left','Rug spans more than 4 floorboards','Rug spans less than 3 floorboards']
   :['Rug spans more than 4 floorboards','Rug spans less than 3 floorboards','Actor exits left'];
  const submit=(operations,clauses=conditions)=>f.post(player,{scene:'induction',assist:{conditions:clauses,operators:operations,layout},caseId:c.id,attempt:0});
  assert.equal((await submit(['and','and'])).body.reason,'assist-conflict');
  const tautology=conditions.map(value=>value.startsWith('Rug spans')?value.replace(/\d/,'2'):value);
  assert.equal((await submit(operators,tautology)).body.reason,'assist-tautology');
  const result=await submit(operators);
  assert.equal(result.body.case.attempts.length,1);
  for(const take of result.body.case.attempts[0].takes){
   const {rugLength,exitDirection}=I.facts(take);
   assert.equal(take.pushAt!==null,(rugLength>4||rugLength<3)&&exitDirection==='left');
  }
 }
});
test('Hard assist refuses duplicate conditions without spending a guess',async t=>{
 const I=require('../induction.js'),stored=new Map();let reads=0;
 const f=await fixture(t,async()=>{reads++;return {policy:{rules:[{when:{field:'lightTemperature',is:'warm'}}]}}},{caseStore:stored});
 const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(6,'twisted');
 round.id='duplicate-conditions';round.until=Date.now()+60000;stored.set(id,round);
 const testRule=middle=>f.post(player,{scene:'induction',assist:{conditions:['Warm lighting',middle,'Light on the left'],operators:['or','or'],layout:round.assistLayout},caseId:round.id,attempt:0});
 for(const middle of ['Warm lighting','The light is not cool','The light feels like late afternoon']){
  const reply=await testRule(middle);
  assert.deepEqual(reply.body,{unclear:true,reason:'assist-duplicate',cached:false});
 }
 assert.equal(reads,1);
 assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,0);
});
test('Hard assist reads a typed slot alone and refuses a compound reading for that slot',async t=>{
 const I=require('../induction.js'),stored=new Map(),seen=[];
 let split=true;
 const rug={field:'rugLength',op:'gt',value:3},warm={field:'lightTemperature',is:'warm'};
 const f=await fixture(t,async(scene,cue)=>{
  seen.push([scene,cue]);return {policy:{rules:[{when:split?{all:[rug,warm]}:rug}]}};
 },{caseStore:stored});
 const player=await f.session(),id=player.split('=')[1].split('.')[0],round=I.createCase(3,'twisted');
 delete round.assistLayout;
 round.until=Date.now()+60000;stored.set(id,round);
 assert.equal((await f.request('GET','/api/til',player)).body.case.assist.layout,'left');
 const data={scene:'induction',caseId:round.id,attempt:0,assist:{
  conditions:['The rug takes up over three boards','Actor initially at the back','Warm lighting'],operators:['or','and']
 }};
 const rejected=await f.post(player,data);
 assert.deepEqual(rejected.body,{unclear:true,reason:'assist-slot-1',cached:false});
 assert.equal(round.attempts.length,0);
 split=false;const answer=await f.post(player,data);
 assert.equal(answer.body.case.attempts[0].passed,5);
 assert.match(answer.body.case.attempts[0].cue,/takes up over three boards/);
 assert.deepEqual(seen,Array(2).fill(['induction','Push the chair if The rug takes up over three boards. Otherwise, keep still.']));
});
test('an incomplete Hard assist and assist on Medium leave the guess budget alone',async t=>{
 const f=await fixture(t,async()=>{throw Error('Unexpected model call')});
 for(const [difficulty,conditions] of [['twisted',['Cool lighting','','Actor exits right']],['standard',['Cool lighting','Rug spans more than 2 floorboards','Actor exits right']]]){
  const player=await f.session(),{body:{case:c}}=await f.request('POST','/api/til/new',player,{difficulty});
  const reply=await f.post(player,{scene:'induction',assist:{conditions,operators:['or','and'],phase:'after',layout:c.assist?.layout},caseId:c.id,attempt:0});
  assert.equal(reply.status,400);
  assert.match(reply.body.error,/Fill each condition and choose both operators|available on Hard/);
  assert.equal((await f.request('GET','/api/til',player)).body.case.attempts.length,0);
 }
});
test('a fixed tutorial resumes, retains separate player progress and unlocks the regular pool',async t=>{
 const f=await fixture(t,async(_,cue)=>({policy:{rules:[{when:cue.includes('warm')?{field:'lightTemperature',is:'warm'}:{field:'lightColor',is:'amber'}}]}}));
 const a=await f.session(),b=await f.session(),start=player=>f.request('POST','/api/til/new',player,{difficulty:'first',tutorial:true});
 const left=(await start(a)).body.case,right=(await start(b)).body.case;
 assert.equal(left.tutorial,true);assert.notEqual(left.id,right.id);assert.deepEqual(left.demos,right.demos);
 assert.equal((await f.request('POST','/api/til/new',a,{difficulty:'twisted'})).status,409);
 const guess=(cue,attempt)=>f.post(a,{scene:'induction',cue,caseId:left.id,attempt});
 assert.equal((await guess('Push if amber.',0)).body.case.attempts[0].passed,4);
 const resumed=(await start(a)).body.case;assert.equal(resumed.id,left.id);assert.equal(resumed.attempts.length,1);
 assert.equal((await start(b)).body.case.attempts.length,0);
 assert.equal((await guess('Push if warm.',1)).body.case.solved,true);
 const next=await f.request('POST','/api/til/new',a,{difficulty:'twisted'});
 assert.equal(next.status,200);assert.equal(next.body.case.difficulty,'twisted');assert.equal(next.body.case.tutorial,undefined);
});
test('unclear and failed induction reads do not consume tests; reset invalidates stale work',async t=>{
 let unclear=true;const f=await fixture(t,async()=>unclear?{unclear:true}:{policy:{rules:[]}}),p=await f.session();
 const c=(await f.request('GET','/api/til',p)).body.case;
 const data={scene:'induction',cue:'Move somehow.',caseId:c.id,attempt:0};
 assert.equal((await f.post(p,data)).body.unclear,true);
 assert.equal((await f.request('GET','/api/til',p)).body.case.attempts.length,0);
 const next=(await f.request('POST','/api/til/new',p,{difficulty:'twisted'})).body.case;
 assert.notEqual(c.id,next.id);assert.equal(next.difficulty,'twisted');
 unclear=false;assert.equal((await f.post(p,data)).status,409);
});
test('induction cancellation aborts pending reads and reconciles already completed tests',async t=>{
 let began;const started=new Promise(r=>began=r);let slow=true;
 const f=await fixture(t,async()=>{if(slow){began();return new Promise(()=>{})}return {policy:{rules:[]}}}),p=await f.session();
 const c=(await f.request('GET','/api/til',p)).body.case;
 const data={scene:'induction',cue:'Keep still.',caseId:c.id,attempt:0};
 const reading=f.post(p,data);await started;
 assert.equal((await f.request('POST','/api/til/cancel',p,{caseId:c.id})).body.case.attempts.length,0);
 assert.equal((await reading).body.code,'CANCELLED');
 slow=false;assert.equal((await f.post(p,data)).body.case.attempts.length,1);
 assert.equal((await f.request('POST','/api/til/cancel',p,{caseId:c.id})).body.case.attempts.length,1);
});
test('a rejected duplicate induction request cannot detach the active cancellation handle',async t=>{
 let began;const started=new Promise(r=>began=r);
 const f=await fixture(t,async()=>{began();return new Promise(()=>{})},{timeoutMs:200}),p=await f.session();
 const c=(await f.request('GET','/api/til',p)).body.case,data={scene:'induction',cue:'Keep still.',caseId:c.id,attempt:0};
 const first=f.post(p,data);await started;assert.equal((await f.post(p,data)).body.code,'PLAYER_BUSY');
 await f.request('POST','/api/til/cancel',p,{caseId:c.id});assert.equal((await first).body.code,'CANCELLED');
});
test('the homepage opens Take It Literally and the BTS address still opens Behind the Scene',async t=>{
 const {request}=await fixture(t,async()=>({policy}));
 for(const [path,mode] of [['/','til'],['/?from=judge','til'],['/rehearsal.html','til'],['/index.html','bts']]){
  const response=await request('GET',path);
  assert.equal(response.status,200,path);
  assert.match(response.body,new RegExp('data-game-mode="'+mode+'"'),path);
 }
});
test('both game modes can load shared styling and the theatre mark from the real asset boundary',async t=>{
 const f=await fixture(t,async()=>({policy}));
 for(const [name,type] of [['studio-ui.css','text/css'],['preparation.css','text/css'],['preparation.js','text/javascript'],['assets/ghostlight-mark.svg','image/svg+xml'],['assets/midnight-takes-wordmark.webp','image/webp']]){
  const response=await new Promise((resolve,reject)=>{http.get({host:'127.0.0.1',port:f.server.address().port,path:'/'+name,headers:{Host:new URL(origin).host}},res=>{let body='';res.on('data',b=>body+=b);res.on('end',()=>resolve({status:res.statusCode,type:res.headers['content-type'],body}))}).on('error',reject)});
  assert.equal(response.status,200);assert.equal(response.type,type);assert.ok(response.body.length>100);
 }
 assert.equal((await f.request('GET','/.kiro/agents/picture-reader.json')).status,404);
});
test('the sixth failed TIL guess reveals the rule and further submissions never call the model',async t=>{
 const {f,player,c,calls}=await wrongExitRound(t);
 for(let i=0;i<6;i++){const r=await f.post(player,{scene:'induction',cue:'Rug theory '+i,caseId:c.id,attempt:i});assert.equal(r.status,200);assert.equal(r.body.case.exhausted,i===5);if(i<5)assert.equal(r.body.case.answer,undefined)}
 const ended=(await f.request('GET','/api/til',player)).body.case;assert.ok(ended.answer);assert.equal(ended.attempts.length,6);
 assert.equal((await f.post(player,{scene:'induction',cue:'Try again',caseId:c.id,attempt:6})).status,409);assert.equal(calls(),6);
});
test('same-origin signed sessions; cached calls are isolated by player',async t=>{
 let calls=0;const f=await fixture(t,async()=>{calls++;return {policy}});const a=await f.session(),b=await f.session();
 assert.equal((await f.post(a,{scene:'studio',cue},{Origin:'https://invalid.example'})).status,403);
 assert.equal((await f.post('midnight_session=forged',{scene:'studio',cue})).status,401);
 assert.equal((await f.post(a,{scene:'studio',cue:'x'.repeat(101)})).status,400);
 assert.equal((await f.post(a,{scene:'studio',cue,seed:1})).body.cached,false);
 assert.equal((await f.post(a,{scene:'studio',cue,seed:2})).body.cached,true);
 assert.equal((await f.post(b,{scene:'studio',cue})).body.cached,false);assert.equal(calls,2);
});
test('20 separate players finish with bounded concurrency and no crossed results',async t=>{
 let active=0,peak=0;const f=await fixture(t,async(scene,cue)=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,8));active--;return {policy:{on:'bell',delay:Number(cue),only:'all'}}},{concurrency:4,maxQueue:24});
 const players=await Promise.all(Array.from({length:20},()=>f.session()));
 const result=await Promise.all(players.map((p,i)=>f.post(p,{scene:'studio',cue:String(i%15)})));
 result.forEach((r,i)=>{assert.equal(r.status,200);assert.equal(r.body.policy.delay,i%15)});assert.equal(peak,4);
});
test('timeout releases busy player and a queued player completes',async t=>{
 const f=await fixture(t,async(s,c)=>c==='stall'?new Promise(()=>{}):{policy},{concurrency:1,timeoutMs:30,queueMs:200});
 const a=await f.session(),b=await f.session();const first=f.post(a,{scene:'studio',cue:'stall'});await new Promise(r=>setTimeout(r,5));
 assert.equal((await f.post(a,{scene:'studio',cue:'again'})).body.code,'PLAYER_BUSY');
 const second=f.post(b,{scene:'studio',cue});assert.equal((await first).status,504);assert.equal((await second).status,200);
 assert.equal((await f.post(a,{scene:'studio',cue})).status,200);
});
test('target and seed never reach the reader; current state is part of cache identity',async t=>{
 const seen=[];const f=await fixture(t,async(s,c,context)=>{seen.push(context);return {commands:[{op:'face',direction:'left'}]}});const p=await f.session();const current=D.generate(8).initial;
 assert.equal((await f.post(p,{scene:'director',cue:'Turn left.',current,target:D.generate(8).target,seed:8})).status,200);
 assert.deepEqual(seen,[{current,recent:[]}]);
 const next=D.apply(current,[{op:'move',entity:'chair',dx:current.chair.x>.5?-.1:.1}]);
 assert.equal((await f.post(p,{scene:'director',cue:'Turn left.',current:next})).body.cached,false);assert.equal(seen.length,2);
});

test('follow-up context is validated, stripped and part of each player cache identity',async t=>{
 const seen=[];const f=await fixture(t,async(s,c,context)=>{seen.push(context);return {commands:[{op:'move',entity:'chair',dx:-.02}]}});
 const p=await f.session(),before=D.generate(6).initial,current=D.apply(before,[{op:'move',entity:'chair',dx:.1}]);
 const cue='Half of that back.',recent=[{cue:'Move it right.',before,after:current,score:999,target:'secret'}];
 assert.equal((await f.post(p,{scene:'director',cue,current,recent})).status,200);
 assert.deepEqual(seen[0],D.context(current,recent));
 assert.equal((await f.post(p,{scene:'director',cue,current,recent})).body.cached,true);
 assert.equal((await f.post(p,{scene:'director',cue,current,recent:[]})).body.cached,false);
 assert.equal((await f.post(p,{scene:'director',cue,current,recent:[{cue:'x',before,after:{}}]})).status,400);
 assert.equal((await f.post(p,{scene:'director',cue,current,recent:Array(4).fill(recent[0])})).status,400);
});
test('a named move toward a previous spot follows the recorded axis',async t=>{
 const seen=[];const f=await fixture(t,async(_scene,request)=>{seen.push(request);return {commands:[{op:'move',entity:'chair',dy:-.03}]}});
 const player=await f.session(),before=D.generate(77).initial;
 const after=D.apply(before,[{op:'move',entity:'chair',dx:-.1}]);
 const current=D.apply(after,[{op:'light',color:'#ffbc65'}]);
 const recent=[{cue:'Move the chair left.',before,after},{cue:'Make the light amber.',before:after,after:current}];
 const cue='Move the chair halfway back toward its previous spot.';
 const submit=(cue,recent)=>f.post(player,{scene:'director',cue,current,recent});
 assert.deepEqual((await submit(cue,recent)).body.commands,[{op:'move',entity:'chair',dx:(before.chair.x-current.chair.x)/2}]);
 assert.deepEqual((await submit(cue,[])).body,{unclear:true,reason:'ambiguous',cached:false});
 assert.deepEqual(seen,[]);
 await submit('Move the chair halfway back from the audience.',recent);
 assert.deepEqual(seen,['Move the chair halfway back from the audience.']);
});
test('model budget and rate limits stay bounded; unsafe public configuration is rejected',async t=>{
 const f=await fixture(t,async()=>({policy}),{hourly:1});const p=await f.session();
 assert.equal((await f.post(p,{scene:'studio',cue})).status,200);
 assert.equal((await f.post(p,{scene:'studio',cue:'Another cue'})).body.code,'BUDGET_LIMIT');
 assert.throws(()=>configuration({MIDNIGHT_BIND:'0.0.0.0'}));assert.throws(()=>configuration({MIDNIGHT_CONCURRENCY:'0'}));
 assert.equal(configuration({MIDNIGHT_PROVIDER:'nebius'}).concurrency,8);
 assert.equal(configuration({MIDNIGHT_PROVIDER:'nebius',MIDNIGHT_BIND:'0.0.0.0',MIDNIGHT_ORIGIN:'https://game.example',MIDNIGHT_SESSION_SECRET:'s'.repeat(32)}).provider,'nebius');
});
test('a disconnected HTTP reader is aborted and does not block the next player',async t=>{
 let started,notifyAbort;const began=new Promise(r=>started=r),aborted=new Promise(r=>notifyAbort=r);
 const f=await fixture(t,async(s,c,context,signal)=>{if(c==='disconnect'){started();signal.addEventListener('abort',notifyAbort,{once:true});return new Promise(()=>{})}return {policy}},{concurrency:1,timeoutMs:500,queueMs:100});
 const cookie=await f.session();
 const rq=http.request({host:'127.0.0.1',port:f.server.address().port,path:'/api/readback',method:'POST',headers:{Host:new URL(origin).host,Origin:origin,'x-midnight-readback':'1','content-type':'application/json',Cookie:cookie}});
 rq.on('error',()=>{});rq.end(JSON.stringify({scene:'studio',cue:'disconnect'}));await began;rq.destroy();
 let timer;await Promise.race([aborted,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Disconnect did not cancel the reader.')),150)})]).finally(()=>clearTimeout(timer));
 assert.equal((await f.post(cookie,{scene:'studio',cue})).status,200);
});
test('safe rejection reasons survive the service boundary without arbitrary model text',async t=>{
 let reason='light-controls';const f=await fixture(t,async()=>({unclear:true,reason})),player=await f.session(),current=D.generate(6).initial;
 const read=()=>f.post(player,{scene:'director',cue:'make the light dimmer',current});
 assert.equal((await read()).body.reason,'light-controls');reason='secret arbitrary upstream text';assert.equal((await read()).body.reason,undefined);
});
