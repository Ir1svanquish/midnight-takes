const test=require('node:test'), assert=require('node:assert/strict');
const {contract, nextSeed, judge}=require('../reels.js');
const {validPolicy,describePolicy}=require('../cue-policy.js');
test('a revision can fix one take and break another without changing the total',()=>{
 const {compareTakes}=require('../reels.js');
 const report=values=>values.map(ok=>({ok}));
 const before=report([false,true,true,false,false]);
 const after=report([true,true,false,false,false]);
 assert.deepEqual(compareTakes(before,after),{
   statuses:['fixed','still clean','new miss','still missed','still missed'],fixed:1,broken:1,focus:2
 });
 assert.equal(compareTakes(before,before).focus,0);
 assert.equal(compareTakes(before,report([false,true,true,false,true])).focus,4);
});
test('the next reel changes its instructions and every pair of contracts has an incompatible witness',()=>{
 for(const scene of ['studio','lost']){
  const variants=new Map();
  for(let seed=0;seed<360;seed++){
   const brief=contract(scene,seed);
   variants.set(brief.id,brief.policy);
   assert.notEqual(contract(scene,nextSeed(scene,seed,seed)).id,brief.id);
   const r=judge(scene,'test',seed,brief.policy);
   assert.equal(r.passed,5);assert.deepEqual(r,judge(scene,'test',seed,brief.policy));
  }
  assert.equal(variants.size,scene==='studio'?36:32);
  for(const target of variants.keys()) for(const [id,policy] of variants){
   if(id!==target) assert.ok(judge(scene,'test',target,policy).passed<5,scene+' '+target+'/'+id);
  }
 }
});

test('packed reels cover each contract before repeating and never repeat at the boundary',()=>{
 const {drawReel}=require('../reels.js');
 for(const [scene,count] of [['studio',36],['lost',32]]){
  const seen=new Set();let last=-1;
  for(let i=0;i<count*2;i++){
   const seed=drawReel(scene,17,seen,last);
   const id=contract(scene,seed).id;
   assert.notEqual(id,last);
   assert.equal(seen.size,i%count+1);
   last=id;
  }
 }
});
test('the first and last signals cross in both colours regardless of rehearsal slot',()=>{
 const slots=Array.from({length:5},()=>new Set());
 for(let seed=0;seed<200;seed++){
  const target=contract('studio',seed).policy;
  const r=judge('studio','test',seed,target);
  for(const color of ['amber','mint']){
   const shots=r.takes.filter(t=>t.lamp===color);
   assert.equal(new Set(shots.map(t=>t.bellAt<t.exitAt)).size,2);
  }
  r.takes.forEach((t,i)=>slots[i].add(t.lamp+(t.bellAt<t.exitAt)));
  for(const trigger of ['first','last']){
   const shots=judge('studio','test',seed,{on:trigger,delay:0,only:'all'}).takes;
   assert.ok(shots.every(t=>t.pushAt===(trigger==='first'?Math.min:Math.max)(t.exitAt,t.bellAt)));
  }
 }
 assert.ok(slots.every(slot=>slot.size===4));
});
test('policies are strictly typed, bounded and read back without using target rules',()=>{
 const p={on:'bell',delay:2,only:'mint'};
 assert.ok(validPolicy('studio',p)); assert.match(describePolicy('studio',p),/mint/i);
 for(const bad of [{...p,delay:-1},{...p,delay:'2'},{...p,only:'gold'},{...p,score:600},{unclear:true}])
  assert.equal(validPolicy('studio',bad),false);
 assert.equal(validPolicy('lost',{single:'give',duplicate:'give',unresolved:'hold'}),false);
});
test('an explicit random delay draws once per take and preserves the cast on a rewrite',()=>{
 const random={on:'start',delay:'random',only:'all'};
 assert.ok(validPolicy('studio',random));assert.match(describePolicy('studio',random),/random 0–4s/);
 const result=judge('studio','Move in random seconds.',37,random);
 assert.deepEqual(result,judge('studio','Move in random seconds.',37,random));
 assert.deepEqual(result.takes.map(t=>t.pushAt).sort(),[0,1,2,3,4]);
 const retake=judge('studio','Wait for the bell.',37,{on:'bell',delay:0,only:'all'});
 assert.deepEqual(result.takes.map(t=>[t.exitAt,t.bellAt,t.lamp,t.exitLeft,t.scarf]),retake.takes.map(t=>[t.exitAt,t.bellAt,t.lamp,t.exitLeft,t.scarf]));
});
