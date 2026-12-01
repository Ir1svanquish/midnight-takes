'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {nebiusReader}=require('../model-provider.cjs');
const D=require('../director-engine.js');
const NEBIUS='https://api.tokenfactory.nebius.com/v1/chat/completions';
const OPENROUTER='https://openrouter.ai/api/v1/chat/completions';
const direction={commands:[{op:'face',direction:'left'}]};
const context={current:D.generate(17).initial};
const reply=(value=direction,finish='stop')=>Response.json({choices:[{finish_reason:finish,message:{content:JSON.stringify(value)}}]});
function reader(fetchImpl,extra={}){
 return nebiusReader({model:'primary-model',token:'fake-nebius-token',openrouter:{model:'backup-model',token:'fake-openrouter-token'},fetchImpl,...extra});
}

for(const status of [401,402,403,404,408,429,500,502,503,504]){
 test(`OpenRouter handles a Nebius HTTP ${status} with one budgeted extra call`,async()=>{
  const calls=[];let reserved=0;
  const read=reader(async(url,init)=>{calls.push(url);assert.equal(reserved,calls.length-1);return url===NEBIUS?new Response('private diagnostic',{status}):reply()}, {reserveFallback:()=>{reserved++;return true}});
  assert.deepEqual(await read('director','Turn left.',context),direction);
  assert.deepEqual(calls,[NEBIUS,OPENROUTER]);assert.equal(reserved,1);
 });
}

test('OpenRouter receives its own credential and the same bounded, target-free prompt',async()=>{
 const calls=[];
 const read=reader(async(url,init)=>{calls.push({url,init,body:JSON.parse(init.body)});return calls.length===1?new Response('credit limit',{status:402}):reply()});
 assert.deepEqual(await read('director','Turn left.',{...context,target:'PRIVATE_TARGET',score:9999,seed:888,history:['PRIVATE_PLAYER']}),direction);
 assert.equal(calls.length,2);
 assert.equal(calls[0].init.headers.Authorization,'Bearer fake-nebius-token');
 assert.equal(calls[1].init.headers.Authorization,'Bearer fake-openrouter-token');
 assert.equal(calls[1].url,OPENROUTER);assert.equal(calls[1].init.redirect,'error');
 assert.equal(calls[1].body.model,'backup-model');assert.deepEqual(calls[1].body.messages,calls[0].body.messages);
 assert.deepEqual(calls[1].body.provider.ignore,['nebius']);
 assert.equal(calls[1].body.provider.require_parameters,true);
 assert.ok(calls[1].body.max_tokens>0&&calls[1].body.max_tokens<=4096);
 assert.ok(!JSON.stringify(calls.map(c=>c.body)).includes('PRIVATE_'));
});

const brokenReplies=[
 ['network exception',()=>{throw Error('private transport diagnostic')}],
 ['malformed envelope',()=>new Response('{broken')],
 ['missing choices',()=>Response.json({})],
 ['missing content',()=>Response.json({choices:[{message:{}}]})],
 ['truncated output',()=>reply(direction,'length')],
 ['invalid command',()=>reply({commands:[{op:'move',entity:'ghost',dx:.1}]})],
 ['unreadable command',()=>Response.json({choices:[{message:{content:'not JSON'}}]})],
 ['broken response stream',()=>new Response(new ReadableStream({start(c){c.error(Error('private stream diagnostic'))}}))]
];
for(const [name,broken] of brokenReplies){
 test(`OpenRouter recovers from Nebius ${name}`,async()=>{
  const calls=[];let reserved=0;
  const read=reader(async(url)=>{calls.push(url);return calls.length===1?broken():reply()}, {reserveFallback:()=>{reserved++;return true}});
  assert.deepEqual(await read('director','Turn left.',context),direction);
  assert.deepEqual(calls,[NEBIUS,OPENROUTER]);assert.equal(reserved,1);
 });
}

for(const status of [400,422]){
 test(`input rejection HTTP ${status} does not invoke OpenRouter`,async()=>{
  const calls=[];let reserved=0;
  const read=reader(async(url)=>{calls.push(url);return new Response('private rejected input',{status})},{reserveFallback:()=>{reserved++;return true}});
  await assert.rejects(read('director','Turn left.',context),e=>e.code==='PROVIDER_UNAVAILABLE'&&!e.message.includes('private'));
  assert.deepEqual(calls,[NEBIUS]);assert.equal(reserved,0);
 });
}

test('a valid unclear reply is final and does not consume fallback budget',async()=>{
 let calls=0,reserved=0;
 const read=reader(async()=>{calls++;return reply({unclear:true,reason:'ambiguous'})},{reserveFallback:()=>{reserved++;return true}});
 assert.deepEqual(await read('director','That thing.',context),{unclear:true,reason:'ambiguous'});
 assert.equal(calls,1);assert.equal(reserved,0);
});

test('a successful Nebius read never contacts OpenRouter or reserves a fallback slot',async()=>{
 const calls=[];let reserved=0;
 const read=reader(async(url)=>{calls.push(url);return reply()},{reserveFallback:()=>{reserved++;return true}});
 assert.deepEqual(await read('director','Turn left.',context),direction);
 assert.deepEqual(calls,[NEBIUS]);assert.equal(reserved,0);
});

test('denied fallback budget prevents the second upstream call',async()=>{
 let calls=0,reserved=0;
 const read=reader(async()=>{calls++;return new Response('private credit issue',{status:402})},{reserveFallback:()=>{reserved++;return false}});
 await assert.rejects(read('director','Turn left.',context));
 assert.equal(calls,1);assert.equal(reserved,1);
});

test('all extra attempts, including any intermediate model retry, reserve budget before sending',async()=>{
 const calls=[];let reservations=0;
 const read=reader(async(url,init)=>{
  calls.push({url,model:JSON.parse(init.body).model});assert.equal(reservations,calls.length-1);
  return url===OPENROUTER?reply():new Response('unavailable',{status:503});
 },{inductionModel:'alternate-nebius-model',reserveFallback:()=>{reservations++;return true}});
 assert.deepEqual(await read('director','Turn left.',context),direction);
 assert.equal(calls.at(-1).url,OPENROUTER);assert.equal(calls.filter(c=>c.url===OPENROUTER).length,1);
 assert.equal(reservations,calls.length-1);assert.ok(calls.length<=3);
});

test('OpenRouter failures remain sanitized and never start a retry loop',async()=>{
 for(const backup of [()=>new Response('private provider diagnostic',{status:401}),()=>reply({commands:[{op:'erase'}]}),()=>{throw Error('private fake-openrouter-token')}]){
  const calls=[];
  const read=reader(async(url)=>{calls.push(url);return calls.length===1?new Response('quota',{status:402}):backup()});
  await assert.rejects(read('director','Turn left.',context),e=>typeof e.code==='string'&&!/private|fake-openrouter-token/.test(e.message));
  assert.deepEqual(calls,[NEBIUS,OPENROUTER]);
 }
});

test('cancellation while Nebius is pending never invokes OpenRouter',async()=>{
 const controller=new AbortController();let calls=0,reserved=0;
 const read=reader(async(_url,init)=>{calls++;return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}))},{reserveFallback:()=>{reserved++;return true}});
 const task=read('director','Turn left.',context,controller.signal);controller.abort();
 await assert.rejects(task,{code:'CANCELLED'});assert.equal(calls,1);assert.equal(reserved,0);
});

test('cancellation between primary failure and fallback prevents another call',async()=>{
 const controller=new AbortController();let calls=0;
 const read=reader(async()=>{calls++;controller.abort();return new Response('quota',{status:402})});
 await assert.rejects(read('director','Turn left.',context,controller.signal),{code:'CANCELLED'});
 assert.equal(calls,1);
});

test('cancellation aborts an active OpenRouter read without further attempts',async()=>{
 const controller=new AbortController(),calls=[];
 const read=reader(async(url,init)=>{
  calls.push(url);if(url===NEBIUS)return new Response('quota',{status:402});
  return new Promise((resolve,reject)=>{
   init.signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true});
   queueMicrotask(()=>controller.abort());
  });
 });
 await assert.rejects(read('director','Turn left.',context,controller.signal),{code:'CANCELLED'});
 assert.deepEqual(calls,[NEBIUS,OPENROUTER]);
});

test('primary timeout aborts Nebius and permits OpenRouter without aborting the caller',async()=>{
 const controller=new AbortController(),calls=[];let primarySignal,guard;
 const read=reader(async(url,init)=>{
  calls.push(url);if(url===OPENROUTER)return reply();primarySignal=init.signal;
  return new Promise((resolve,reject)=>{
   guard=setTimeout(()=>reject(Error('test guard: primary timeout did not fire')),250);
   init.signal.addEventListener('abort',()=>{clearTimeout(guard);reject(new DOMException('aborted','AbortError'))},{once:true});
  });
 },{primaryTimeoutMs:10});
 try{assert.deepEqual(await read('director','Turn left.',context,controller.signal),direction);
  assert.deepEqual(calls,[NEBIUS,OPENROUTER]);assert.equal(primarySignal.aborted,true);assert.equal(controller.signal.aborted,false);
 }finally{clearTimeout(guard)}
});

test('OpenRouter also uses the induction contract and validates its returned policy',async()=>{
 const calls=[];const policy={rules:[]};
 const read=reader(async(url,init)=>{calls.push(JSON.parse(init.body));return url===NEBIUS?new Response('quota',{status:402}):reply(policy)});
 assert.deepEqual(await read('induction','Keep still.',{target:'PRIVATE_TARGET',demos:['PRIVATE_DEMO']}),{policy});
 assert.deepEqual(calls[0].messages,calls[1].messages);
 assert.deepEqual(JSON.parse(calls[1].messages[1].content),{scene:'induction',cue:'Keep still.'});
});
