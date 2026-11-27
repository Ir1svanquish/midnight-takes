const test=require('node:test'),assert=require('node:assert/strict');
const {parseResult}=require('../model-provider.cjs');
test('an unambiguous move of the light is normalized without relaxing command validation',()=>{
 assert.deepEqual(parseResult('director',JSON.stringify({commands:[{op:'move',entity:'light',dx:-.2,dy:-.15}]})),{commands:[{op:'light',dx:-.2,dy:-.15}]});
 for(const operation of [{op:'move',entity:'light',dx:2},{op:'move',entity:'light',x:.5,dx:.2},{op:'move',entity:'ghost',dx:.2},{op:'move',entity:'light',dx:.2,unexpected:true}])assert.throws(()=>parseResult('director',JSON.stringify({commands:[operation]})));
});
