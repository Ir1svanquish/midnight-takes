const test=require('node:test'),assert=require('node:assert/strict');
const {Scheduler}=require('../readback-service.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test('different players run concurrently; overflow queues in order',async()=>{
 const s=new Scheduler({concurrency:2,maxQueue:2,timeoutMs:300,queueMs:200});
 let active=0,peak=0;const order=[];
 const job=id=>s.run(id,async()=>{active++;peak=Math.max(peak,active);order.push(id);await delay(20);active--;return id});
 assert.deepEqual(await Promise.all(['a','b','c','d'].map(job)),['a','b','c','d']);
 assert.equal(peak,2);assert.deepEqual(order,['a','b','c','d']);
});
test('a stalled reader times out independently of its completion and frees its slot',async()=>{
 const s=new Scheduler({concurrency:1,maxQueue:2,timeoutMs:25,queueMs:100});
 let aborted=false;
 const first=s.run('a',signal=>{signal.addEventListener('abort',()=>aborted=true);return new Promise(()=>{})});
 const next=s.run('b',async()=>42);
 await assert.rejects(first,e=>e.code==='READBACK_TIMEOUT');assert.equal(await next,42);assert.equal(aborted,true);
 assert.deepEqual(s.stats(),{active:0,queued:0,capacity:1});
});
test('one player cannot occupy multiple slots, and the queue is bounded',async()=>{
 const s=new Scheduler({concurrency:1,maxQueue:1,timeoutMs:100,queueMs:50});
 let release;const a=s.run('a',()=>new Promise(r=>release=r));
 await assert.rejects(s.run('a',async()=>0),e=>e.code==='PLAYER_BUSY');
 const b=s.run('b',async()=>2);await assert.rejects(s.run('c',async()=>3),e=>e.code==='QUEUE_FULL');
 release(1);assert.deepEqual(await Promise.all([a,b]),[1,2]);
});
test('queued disconnect and queue expiry do not consume a model call',async()=>{
 const s=new Scheduler({concurrency:1,maxQueue:3,timeoutMs:100,queueMs:15});let release,calls=0;
 const a=s.run('a',()=>new Promise(r=>release=r));const controller=new AbortController();
 const b=s.run('b',async()=>calls++,controller.signal);controller.abort();await assert.rejects(b,e=>e.code==='CANCELLED');
 await assert.rejects(s.run('c',async()=>calls++),e=>e.code==='QUEUE_TIMEOUT');
 release();await a;assert.equal(calls,0);
});
