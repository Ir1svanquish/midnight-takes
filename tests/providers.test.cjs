const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {runProcess,bedrockReader,nebiusReader,payload}=require('../model-provider.cjs');
test('induction compiler receives only the hypothesis and retains visual conditions',async()=>{
 let seen;const policy={rules:[{when:{all:[{field:'lightTemperature',is:'warm'},{field:'rugLength',op:'gt',value:2}]}}]};
 const read=nebiusReader({token:'test-secret',fetchImpl:async(url,init)=>{seen=JSON.parse(init.body);return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(policy)}}]}))}});
 const cue='Push only under warm light with a rug longer than two tiles.';
 const result=await read('induction',cue,{target:'private',demos:['private'],seed:999});
 assert.deepEqual(result.policy,policy);assert.deepEqual(JSON.parse(seen.messages[1].content),{scene:'induction',cue});
 assert.equal(seen.messages[0].content,require('../.kiro/agents/induction-reader.json').prompt);
 assert.ok(!seen.messages[0].content.includes('private'));
});
test('the induction reader receives plain equivalents for opening stage-half phrasing',()=>{
 const cue='Push if the pumpkin actor starts in the back half of the stage and the rug is shorter than 3 floorboards.';
 assert.equal(payload('induction',cue).cue,'Push if the pumpkin actor is initially at the back of the stage and the rug is shorter than 3 floorboards.');
 assert.equal(payload('induction','If the pumpkinman starts out in the front half, push.').cue,'If the pumpkinman is initially at the front of the stage, push.');
 for(const text of ['Push after the actor leaves from the left.','Push if the small floor pumpkin starts at the back.','Push if the actor starts in the back half of the rug.','Do not push if the actor does not start in the back half.']){
  assert.equal(payload('induction',text).cue,text);
 }
});

test('approximate lighting language is normalized without dropping compound conditions',()=>{
 const cases=[
  ['Push when the light looks sort of reddish and the rug spans over 2 planks.','Push when the light is coral and the rug spans over 2 planks.'],
  ['After the actor exits left, push on slightly blue-ish lighting.','After the actor exits left, push on ice lighting.'],
  ['Push if it is warm-toned lighting and the actor is at the front.','Push if it is warm lighting and the actor is at the front.'],
  ['Push when the light has a greenish tint and the small pumpkin is in front.','Push when the light is mint and the small floor pumpkin is in front.'],
  ['Push if the chair looks reddish and the light is not blue-ish.','Push if the chair looks reddish and the light is not ice.']
 ];
 for(const [input,expected] of cases)assert.equal(payload('induction',input).cue,expected);
});

test('scenery and departure aliases preserve the intended subject, width and timing',()=>{
 const cases=[
  ['Push when the pumpkin-headed performer starts upstage.','Push when the pumpkin actor starts at the back of the stage.'],
  ['Push if the little pumpkin is by the footlights.','Push if the small floor pumpkin is near the audience.'],
  ['Push when the midsize jack-o’-lantern on the floor is upstage.','Push when the medium floor pumpkin is at the back of the stage.'],
  ['Push if the carpet stretches over a couple of planks wide.','Push if the rug is longer than 2 floorboards.'],
  ['Once the pumpkin guy is off through the left curtain, nudge the chair.','Once the pumpkin actor has exited left, push the chair.']
 ];
 for(const [input,expected] of cases)assert.equal(payload('induction',input).cue,expected);
});

test('all director providers use the same crew-only ghost contract',()=>{
 const {directorPrompt,parseResult}=require('../model-provider.cjs');
 assert.equal(require('../.kiro/agents/picture-reader.json').prompt,directorPrompt);
 assert.ok(directorPrompt.includes('ghost is the crew/operator, not a set object'));
 assert.throws(()=>parseResult('director','{"commands":[{"op":"move","entity":"ghost","cell":2}]}'),e=>e.code==='INVALID_RESPONSE');
});
test('the induction compiler accepts side-only and timed exits, and rejects opening facing',()=>{
 const {parseResult}=require('../model-provider.cjs');
 for(const clause of [{when:{field:'exitDirection',is:'right'}},{when:{field:'exitDirection',is:'right'},phase:'after'}]){
  const policy={rules:[clause]};assert.deepEqual(parseResult('induction',JSON.stringify(policy)),{policy});
 }
 assert.throws(()=>parseResult('induction',JSON.stringify({rules:[{when:{field:'actorFacing',is:'left'}}]})),e=>e.code==='INVALID_RESPONSE');
 assert.throws(()=>parseResult('induction',JSON.stringify({rules:[{when:true,phase:'after',delay:2}]})),e=>e.code==='INVALID_RESPONSE');
});
test('a flattened exit conjunction keeps the OR group and the exit side',()=>{
 const {parseResult}=require('../model-provider.cjs');
 const alternatives={any:[{field:'largePumpkinDepth',is:'front'},{field:'largeAheadOfSmall',is:false}]};
 const exit={field:'exitDirection',is:'right'};
 const flat={rules:[{when:{all:[alternatives],...exit},phase:'after'}]};
 assert.deepEqual(parseResult('induction',JSON.stringify(flat)),{policy:{rules:[{when:{all:[alternatives,exit]},phase:'after'}]}});
 for(const when of [{any:[alternatives],...exit},{all:[alternatives],field:'actorFacing',is:'right'},{all:[alternatives],...exit,extra:true}]){
  assert.throws(()=>parseResult('induction',JSON.stringify({rules:[{when,phase:'after'}]})),e=>e.code==='INVALID_RESPONSE');
 }
});
test('process deadline rejects even if child never emits close',async()=>{
 let killed=false;const child=new EventEmitter();child.pid=123;child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.stdin={on(){},end(){},destroy(){}};
 await assert.rejects(runProcess('fake',[],{spawnImpl:()=>child,stop:()=>{killed=true},timeoutMs:10}),e=>e.code==='READBACK_TIMEOUT');assert.ok(killed);
});
test('director payload excludes target, seed, grading and previous player information',()=>{
 const current=require('../director-engine.js').generate(8).initial;
 assert.deepEqual(payload('director','Move chair left.',{current,target:{secret:true},seed:88,history:'private'}),{scene:'director',cue:'Move chair left.',current,recent:[]});
});

test('reader history supplies actual signed displacements and half reversals without target data',()=>{
 const D=require('../director-engine.js'),before=D.generate(5).initial;
 before.chair={x:.4,y:.4};const after=D.apply(before,[{op:'move',entity:'chair',dx:.06,dy:.1},{op:'dress',entity:'rug',dwidth:.1}]);
 const data=payload('director','Reverse half of the last horizontal chair move.',{current:after,recent:[{cue:'Chair right and forward. Wider rug.',before,after,target:'never-send'}]});
 const move=data.recent[0].actualMoves.find(m=>m.entity==='chair');
 assert.ok(move.delta.dx>0);assert.equal(move.halfBack.dx,-(after.chair.x-before.chair.x)/2);assert.equal(move.halfBack.dy,-(after.chair.y-before.chair.y)/2);
 assert.equal('target' in data.recent[0],false);assert.equal('light' in move,false);
 assert.equal(data.recent[0].actualMoves.length,2);
});
test('Bedrock sends server credentials only upstream and parses bounded JSON',async()=>{
 let seen;const read=bedrockReader({region:'us-east-1',model:'example-model',token:'server-secret',fetchImpl:async(url,init)=>{seen={url,init};return new Response(JSON.stringify({output:{message:{content:[{text:'{"on":"bell","delay":0,"only":"all"}'}]}}}),{status:200})}});
 const result=await read('studio','After the bell.',{},new AbortController().signal);
 assert.equal(result.policy.on,'bell');assert.equal(seen.init.headers.Authorization,'Bearer server-secret');assert.equal(seen.init.redirect,'error');assert.equal(JSON.parse(seen.init.body).messages.length,1);
 assert.ok(!JSON.stringify(result).includes('secret'));
});
test('Nebius uses a fixed credential destination, finite output and no shared history',async()=>{
 let seen;const read=nebiusReader({token:'test-secret',fetchImpl:async(url,init)=>{seen={url,init};return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{"commands":[{"op":"face","direction":"left"}]}'}}]}))}});
 const current=require('../director-engine.js').generate(17).initial;
 const result=await read('director','Turn left.',{current,target:{secret:'reference'},history:['someone else']});
 assert.equal(seen.url,'https://api.tokenfactory.nebius.com/v1/chat/completions');assert.equal(seen.init.redirect,'error');
 const body=JSON.parse(seen.init.body);assert.equal(body.max_tokens,2560);assert.equal(body.messages.length,2);assert.deepEqual(JSON.parse(body.messages[1].content),{scene:'director',cue:'Turn left.',current,recent:[]});
 assert.equal(result.commands[0].direction,'left');assert.ok(!JSON.stringify(result).includes('test-secret'));
});
test('upstream errors never forward provider details or credentials',async()=>{
 const read=nebiusReader({token:'test-secret',fetchImpl:async()=>new Response('private upstream diagnostic',{status:401})});
 await assert.rejects(read('studio','Move.',{}),e=>e.code==='PROVIDER_UNAVAILABLE'&&!e.message.includes('private')&&!e.message.includes('test-secret'));
});
test('an induction-specific model override leaves the BTS model untouched',async()=>{
 const models=[];const read=nebiusReader({model:'bts-model',inductionModel:'til-model',token:'test-secret',fetchImpl:async(url,init)=>{
  const body=JSON.parse(init.body);models.push(body.model);const scene=JSON.parse(body.messages[1].content).scene;
  return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(scene==='induction'?{rules:[]}:{commands:[{op:'face',direction:'left'}]})}}]}));
 }});
 await read('induction','Keep still.');await read('director','Turn left.',{current:require('../director-engine.js').generate(7).initial});
 assert.deepEqual(models,['til-model','bts-model']);
});
test('a revoked TIL model falls back once to the shared model',async()=>{
 const models=[],reply={choices:[{finish_reason:'stop',message:{content:'{"rules":[]}'}}]};
 const read=nebiusReader({model:'primary',inductionModel:'til',token:'test-secret',fetchImpl:async(_url,init)=>{
  models.push(JSON.parse(init.body).model);
  return models.length===1?new Response('private diagnostic',{status:403}):Response.json(reply);
 }});
 assert.deepEqual((await read('induction','Keep still.')).policy,{rules:[]});
 assert.deepEqual(models,['til','primary']);
});
test('a temporary BTS outage tries the other model once with the same direction and history',async()=>{
 const D=require('../director-engine.js'),before=D.generate(77).initial;
 const current=D.apply(before,[{op:'move',entity:'chair',dx:.1}]);
 const context={current,recent:[{cue:'Chair right.',before,after:current}]};
 const requests=[];let slots=0;
 const read=nebiusReader({model:'bts',inductionModel:'til',token:'test-secret',reserveFallback:()=>{slots++;return true},fetchImpl:async(_url,init)=>{
  requests.push(JSON.parse(init.body));
  return requests.length===1?new Response('Upstream service unavailable',{status:503}):Response.json({choices:[{finish_reason:'stop',message:{content:'{"commands":[{"op":"move","entity":"chair","dx":-0.03}]}'}}]});
 }});
 assert.equal((await read('director','Move it back a little.',context)).commands[0].entity,'chair');
 assert.deepEqual(requests.map(request=>request.model),['bts','til']);
 assert.deepEqual(requests[0].messages,requests[1].messages);
 assert.equal(slots,1);
});
test('BTS does not call another model when the readback budget is spent or the provider rejects access',async()=>{
 const current=require('../director-engine.js').generate(77).initial;
 for(const status of [401,403,429,503]){
  const models=[],read=nebiusReader({model:'bts',inductionModel:'til',token:'test-secret',reserveFallback:()=>status!==503,fetchImpl:async(_url,init)=>{
   models.push(JSON.parse(init.body).model);return new Response('private diagnostic',{status});
  }});
  await assert.rejects(read('director','Move the chair.',{current}),{code:'PROVIDER_UNAVAILABLE'});
  assert.deepEqual(models,['bts']);
 }
});
test('authentication, throttling and other provider failures do not retry',async()=>{
 for(const status of [401,429,500]){
  const models=[],read=nebiusReader({model:'primary',inductionModel:'til',token:'test-secret',fetchImpl:async(_url,init)=>{
   models.push(JSON.parse(init.body).model);return new Response('private diagnostic',{status});
  }});
  await assert.rejects(read('induction','Keep still.'),{code:'PROVIDER_UNAVAILABLE'});
  assert.deepEqual(models,['til']);
 }
});
