const test=require('node:test'), assert=require('node:assert/strict');
const {contract,judge,premiere,markCall,decisionFrame}=require('../reels.js');
test('premiere uses a locked policy, the same contract and three new takes',()=>{
  for(const scene of ['studio','lost']) for(let seed=0;seed<120;seed++){
    const rule=contract(scene,seed).policy, cue='My final cue';
    const rehearsal=judge(scene,cue,seed,rule), final=premiere(scene,cue,seed,rule);
    assert.equal(final.takes.length,3);assert.equal(final.passed,3);
    for(const t of final.takes){
      const key=scene==='studio'?'exitAt':'ticketId';
      assert.ok(rehearsal.takes.every(r=>r[key]!==t[key]));
    }
    assert.deepEqual(final,premiere(scene,cue,seed,rule));
  }
});
test('call matching distinguishes holding, releasing and checking, and event-dependent pushes',()=>{
  assert.ok(markCall('studio',{pushAt:null,exitAt:4},'still'));
  assert.ok(markCall('studio',{pushAt:2,exitAt:4},'in'));
  assert.ok(markCall('studio',{pushAt:4,exitAt:4},'out'));
  assert.equal(markCall('studio',{pushAt:4,exitAt:4},'still'),false);
  for(const action of ['give','verify','hold']) assert.ok(markCall('lost',{action},action));
});

test('premiere order does not disclose lamp colour or whether the bell precedes the exit',()=>{
  const observed=Array.from({length:3},()=>new Set());
  for(let seed=0;seed<120;seed++){
    const {takes}=premiere('studio','Listen for the bell.',seed,{on:'bell',delay:0,only:'all'});
    assert.equal(new Set(takes.map(t=>t.lamp)).size,2);
    assert.equal(new Set(takes.map(t=>t.bellAt<t.exitAt)).size,2);
    takes.forEach((t,slot)=>observed[slot].add(t.lamp+' '+(t.bellAt<t.exitAt)));
  }
  for(const outcomes of observed)assert.equal(outcomes.size,4);
});

test('a director can call a missed cue correctly, including in offline rehearsal',()=>{
  const missed=premiere('studio','Stay still.',0,{on:'never',delay:0,only:'all'});
  assert.equal(missed.passed,0);
  for(const t of missed.takes){
    assert.ok(markCall('studio',t,'still'));
    assert.ok(decisionFrame('studio',t)>t.expectedAt+.5);
  }
  const lost=premiere('lost','Give by ticket.',4,{single:'give',duplicate:'give',unresolved:'give',holdColor:'none'},true);
  assert.equal(lost.passed,1);
  for(const t of lost.takes)assert.ok(markCall('lost',t,'give'));
  const afterExit={on:'exit',delay:.8,only:'all'};
  assert.equal(premiere('studio','Wait briefly after exit.',0,afterExit,true).passed,3);
  assert.equal(premiere('studio','Wait briefly after exit.',0,afterExit).passed,0);
});
test('the counter freezes during the inspection or after the handoff, according to the action',()=>{
  assert.ok(decisionFrame('lost',{action:'verify'})>=.8&&decisionFrame('lost',{action:'verify'})<2);
  for(const action of ['give','hold'])assert.ok(decisionFrame('lost',{action})>=2.45);
});
