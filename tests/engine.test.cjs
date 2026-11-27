const test = require('node:test');
const assert = require('node:assert/strict');
const {run} = require('../engine.js');
test('different speeds expose a fixed delay while the exit cue works on every take', () => {
  const a=run('studio','Wait 3 seconds then push the chair.',42), b=run('studio','Push the chair after the actor exits.',42);
  assert.equal(a.valid,true); assert.equal(b.valid,true);
  assert.ok(a.passed>0 && a.passed<5); assert.equal(b.passed,5);
  assert.equal(b.takes.length,5);
  assert.deepEqual(a.takes.map(t=>t.exitAt), b.takes.map(t=>t.exitAt));
  assert.ok(b.takes.every(t=>t.pushAt>=t.exitAt && t.pushAt<=t.exitAt+1));
  assert.deepEqual(b,run('studio','Push the chair after the actor exits.',42));
});
test('ticket policy must handle both ambiguous and unresolved claims', () => {
  const a=run('lost','Return by ticket.',42), b=run('lost','Return by ticket; check marks on duplicates; hold if unclear.',42);
  assert.ok(a.passed>0 && a.passed<5); assert.equal(b.passed,5);
  assert.ok(b.takes.every(t=>typeof t.reason==='string' && t.reason.length));
});
test('score prioritises success then counts original characters including spaces', () => {
  const prompt='Push the chair after the actor exits.', a=run('studio',prompt,7), b=run('studio',prompt+'  ',7);
  assert.equal(a.score,600-Array.from(prompt).length); assert.equal(b.score,a.score-2);
  for(const p of ['', '  ', 'hula hoop', 'a'.repeat(101)]) assert.equal(run('studio',p,7).valid,false);
});
test('actions reflect the actual seconds typed, and observation runs never depend on wall time',()=>{
  for(const seed of [0,7,19,2147483647]){
    const r=run('studio','Wait 3 seconds then push the chair.',seed);
    assert.ok(r.takes.every(t=>t.pushAt===3));
    assert.ok(r.passed>=1 && r.passed<5);
    assert.equal(new Set(r.takes.map(t=>t.exitAt)).size,5);
    assert.equal(run('studio','Push the chair 2 seconds after the actor exits.',seed).passed,0);
  }
});
test('unsupported, negated or wrong-scene cues do not silently turn into rewarded actions',()=>{
  for(const p of ['Do not push the chair.','Never push before exit.','Give candy after exit.','Return by ticket.','Wait 3 seconds then push the chair.'+' '.repeat(100)])
    assert.equal(run('studio',p,1).valid,false,p);
  assert.equal(run('lost','Return by ticket; check marks on duplicates.',1).passed,4);
});
test('decimal timings and wording printed in the brief are interpreted literally',()=>{
  assert.ok(run('studio','Wait 1.5 seconds then push the chair.',9).takes.every(t=>t.pushAt===1.5));
  assert.equal(run('studio','Once the actor leaves the frame, push the chair.',9).passed,5);
});
test('a direct instruction to retain ambiguous claims keeps them at the desk',()=>{
  const r=run('lost','Return by ticket; hold if unclear.',2);
  assert.equal(r.takes.find(t=>t.kind==='unresolved').action,'hold');
  assert.equal(r.takes.filter(t=>t.kind==='duplicate').every(t=>t.action==='hold'),true);
});
test('a concise English cue earns more for the same takes and rejects extra instructions',()=>{
  const short=run('studio','Push after exit.',5);
  const long=run('studio','Push the chair after the actor exits.',5);
  assert.equal(short.passed,5);
  assert.deepEqual(short.takes,long.takes);
  assert.ok(short.score>long.score);
  for(const [scene,cue] of [
    ['studio','Push after exit then give candy.'],
    ['lost','Return by ticket; do not check marks on duplicates.'],
    ['lost','Push the chair after the actor exits.']
  ]) assert.equal(run(scene,cue,5).valid,false,cue);
});
