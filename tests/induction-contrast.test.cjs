const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../induction.js');
function differences(a,b,prefix=''){
 return Object.keys(a).flatMap(k=>typeof a[k]==='object'&&a[k]!==null?differences(a[k],b[k],prefix+k+'.'):a[k]!==b[k]?[prefix+k]:[]);
}
for(const difficulty of ['first','standard','twisted'])test(`${difficulty} helps once after repeated low scores without removing fresh counterexamples`,()=>{
 for(let seed=1;seed<=12;seed++){
  const c=I.createCase(seed,difficulty),seen=new Set(c.demos.map(I.fingerprint));
  for(let n=1;n<=6;n++){
   const a=I.testCase(c,{rules:[]},'Keep still '+n),pair=a.takes.filter(t=>t.comparison);
   assert.equal(a.takes.length,5);assert.equal(pair.length,n===3?2:0,'help follows three stalled low scores, not the chosen difficulty');
   assert.ok(a.passed<5,'ordinary tests must still expose an incorrect rule');
   if(pair.length){
   assert.equal(pair[0].comparison,pair[1].comparison);
   assert.equal(differences({set:pair[0].set,departure:pair[0].departure},{set:pair[1].set,departure:pair[1].departure}).length,1);
   assert.notEqual(pair[0].expectedAt===null,pair[1].expectedAt===null);
   assert.ok(a.passed<5);assert.ok(pair.some(t=>!t.ok),'the pair explains a current miss');
   assert.equal(a.takes.indexOf(pair[1]),a.takes.indexOf(pair[0])+1);
   }
   for(const t of a.takes){const key=I.fingerprint(t);assert.ok(!seen.has(key));seen.add(key);assert.ok(I.sceneClear(t.set));}
  }
 }
});

function history(scores,help=false){return scores.map((passed,i)=>({passed,takes:help&&i===0?[{comparison:'paired'}]:[]}));}
test('comparison help waits for sustained low progress and remains useful before the final guess',()=>{
 for(const scores of [[2],[2,2],[0,1,2],[2,2,3],[3,3,3],[4,2,2,2],[1,2,3,4],[0,1,2,3,3,3]]){
  assert.equal(I.needsComparison(history(scores.slice(0,-1)),scores.at(-1)),false,'no help for '+scores);
 }
 for(const scores of [[2,2,2],[2,1,1],[1,2,2],[3,3,3,3],[2,3,3,3]]){
  assert.equal(I.needsComparison(history(scores.slice(0,-1)),scores.at(-1)),true,'stalled '+scores);
 }
 assert.equal(I.needsComparison(history([2,2],true),2),false,'existing comparison prevents another one');
});
test('three consecutive near misses earn one comparison before the round ends',()=>{
 assert.equal(I.needsComparison(history([4,4]),4),true);
 assert.equal(I.needsComparison(history([1,3,4,4]),4),true);
 assert.equal(I.needsComparison(history([4,4],true),4),false);
 assert.equal(I.needsComparison(history([1,2,3,4,4]),4),false);
 assert.equal(I.needsComparison(history([4,4]),5),false);
});
test('a correct policy wins without getting an unnecessary comparison',()=>{
 const c=I.createCase(73,'twisted'),a=I.testCase(c,c.target,'Correct');
 assert.equal(a.passed,5);assert.equal(a.takes.filter(t=>t.comparison).length,0);
 const publicAttempt=I.publicCase(c).attempts[0];assert.ok(!('policy' in publicAttempt));
 for(const t of publicAttempt.takes)assert.ok(!('changedField' in t),'comparison must not name the secret condition');
});
