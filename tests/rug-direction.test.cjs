const test=require('node:test'),assert=require('node:assert/strict'),D=require('../director-engine.js');
test('clockwise consistently brings the right end toward the audience, preserving size and center',()=>{
 const before=D.generate(27).initial;before.rug.skew=.5;
 for(const direction of ['clockwise','counterclockwise']){
  const after=D.apply(before,[{op:'rotate',entity:'rug',direction,amount:.2}],{seed:11,imperfect:true});
  const [left,right]=D.rugGeometry(after.rug).corners;
  assert.equal(right[1]>left[1],direction==='clockwise');
  assert.deepEqual({...after.rug,skew:before.rug.skew},before.rug);
  assert.deepEqual({...after,rug:before.rug},before);
 }
});
test('rotation accepts only the rug, recognized direction and bounded amount',()=>{
 for(const op of [{op:'rotate',entity:'chair',direction:'clockwise',amount:.2},{op:'rotate',entity:'rug',direction:'right',amount:.2},{op:'rotate',entity:'rug',direction:'clockwise',amount:1.1}])assert.equal(D.validCommands([op]),false);
});
