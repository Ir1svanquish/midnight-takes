const test=require('node:test'),assert=require('node:assert/strict');
const {CueTrip}=require('../ghost-flight.js');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const flush=()=>new Promise(r=>setImmediate(r));
function rig(){const out=deferred(),back=deferred(),calls=[];const visual={depart:async()=>{calls.push('depart');await out.promise},returnTo:async target=>{calls.push(target);await back.promise},reset:()=>calls.push('reset')};return {out,back,calls,trip:new CueTrip(visual)}}
test('fast reply waits for both journeys before exactly one execution',async()=>{
 const r=rig();let count=0;const task=r.trip.run({read:async()=>42,valid:()=>true,execute:v=>{assert.equal(v,42);count++}});
 await flush();assert.equal(count,0);assert.equal(r.trip.phase,'departing');
 r.out.resolve();await flush();assert.equal(r.trip.phase,'returning');assert.equal(r.trip.returningTo,'destination');assert.equal(count,0);
 r.back.resolve();assert.equal(await task,true);assert.equal(count,1);assert.equal(r.trip.busy,false);
});
test('duplicate clicks never start another read',async()=>{
 const r=rig();let reads=0;const opts={read:async()=>++reads,valid:()=>true,execute:()=>{}};
 const a=r.trip.run(opts);assert.equal(await r.trip.run(opts),false);r.out.resolve();await flush();r.back.resolve();await a;assert.equal(reads,1);
});
test('cancelled stale reply cannot execute or clear a newer trip',async()=>{
 const first=deferred(),r=rig();let n=0;
 const old=r.trip.run({read:()=>first.promise,valid:()=>true,execute:()=>n++});r.out.resolve();await flush();r.trip.cancel();
 const second=deferred();const newer=r.trip.run({read:()=>second.promise,valid:()=>true,execute:()=>n++});await flush();
 first.resolve(1);await old;assert.equal(n,0);assert.equal(r.trip.busy,true);
 second.resolve(2);await flush();r.back.resolve();await newer;assert.equal(n,1);assert.equal(r.trip.busy,false);
});
test('unclear and failed reads return to the source without execution',async()=>{
 for(const fails of [false,true]){const r=rig();let executed=false,error=false,unclear=false;
  const task=r.trip.run({read:async()=>{if(fails)throw Error('offline');return {}},valid:()=>false,execute:()=>executed=true,onError:()=>error=true,onInvalid:()=>unclear=true});
  r.out.resolve();await flush();assert.equal(r.trip.returningTo,'source');r.back.resolve();assert.equal(await task,false);
  assert.equal(executed,false);assert.equal(error,fails);assert.equal(unclear,!fails);assert.equal(r.trip.busy,false);
 }
});
test('cancel during departure aborts request and never starts return',async()=>{
 const r=rig();let signal;const task=r.trip.run({read:s=>{signal=s;return new Promise(()=>{})},valid:()=>true,execute:()=>assert.fail()});
 await flush();r.trip.cancel();assert.equal(signal.aborted,true);r.out.resolve();assert.equal(await task,false);assert.equal(r.calls.includes('destination'),false);
});
test('an immediate reply remains readable until the minimum spinner beat finishes',async()=>{
 const r=rig(),beat=deferred();r.trip.visual.finishReading=()=>beat.promise;let n=0;
 const task=r.trip.run({read:async()=>1,valid:()=>true,execute:()=>n++});r.out.resolve();await flush();
 assert.equal(r.trip.phase,'waiting');assert.equal(r.calls.includes('destination'),false);assert.equal(n,0);
 beat.resolve();await flush();assert.equal(r.trip.phase,'returning');r.back.resolve();await task;assert.equal(n,1);
});
test('optional work phase finishes before re-forming and committing; cancellation cannot commit',async()=>{
 for(const cancel of [false,true]){const r=rig(),work=deferred();let n=0;r.trip.visual.perform=async()=>{r.calls.push('work');await work.promise};
 const task=r.trip.run({read:async()=>1,valid:()=>true,execute:()=>n++});r.out.resolve();await flush();assert.equal(r.trip.phase,'working');assert.equal(n,0);assert.ok(!r.calls.includes('destination'));
 if(cancel)r.trip.cancel();work.resolve();await flush();r.back.resolve();await task;
 assert.equal(n,cancel?0:1);assert.equal(r.calls.includes('destination'),!cancel);
 }
});
