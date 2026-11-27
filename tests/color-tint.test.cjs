const test=require('node:test'),assert=require('node:assert/strict');
const D=require('../director-engine.js');
test('relative tint is an actual small blend and does not move the light or other objects',()=>{
 const before=D.generate(17).initial;before.light.color='#50dfff';
 const after=D.apply(before,[{op:'light',tint:'#48ff97',mix:.15}]);
 assert.equal(after.light.color,'#54f3ff');
 assert.deepEqual({...after,light:before.light},before);
 assert.equal(after.light.x,before.light.x);assert.equal(after.light.y,before.light.y);
 assert.ok(parseInt(after.light.color.slice(5,7),16)>230,'a hint greener cyan stays cyan');
});
test('relative tint validates complete, bounded pairs and cannot conflict with absolute color',()=>{
 for(const op of [{op:'light',tint:'#48ff97'},{op:'light',mix:.2},{op:'light',tint:'#48ff97',mix:1.1},{op:'light',tint:'#000000',mix:.2},{op:'light',tint:'#48ff97',mix:.2,color:'#ffffff'}])assert.equal(D.validCommands([op]),false);
 assert.ok(D.validCommands([{op:'light',tint:'#48ff97',mix:.2,dx:.05}]));
});
