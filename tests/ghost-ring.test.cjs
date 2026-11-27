const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('waiting ring uses only light and never draws a rotating portrait',async()=>{
 let time=0,id=0,images=0,lights=0;const frames=new Map();
 const ink=new Proxy({},{get:(o,k)=>o[k]||((...args)=>{if(k==='drawImage')images++;if(k==='fillRect')lights++}),set:(o,k,v)=>(o[k]=v,true)});
 const canvas=()=>({width:0,height:0,hidden:false,dataset:{},setAttribute(){},getContext:()=>ink});
 const context={module:{exports:{}},document:{body:{append(){},dataset:{}},createElement:()=>canvas()},MidnightStage:{portrait(){}},matchMedia:()=>({matches:false}),innerWidth:800,innerHeight:600,performance:{now:()=>time},requestAnimationFrame:f=>{frames.set(++id,f);return id},cancelAnimationFrame:n=>frames.delete(n),addEventListener(){},AbortController,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ghost-flight.js'),'utf8'),context);
 const trip=context.module.exports.mount({source:()=>({x:150,y:200,size:70}),destination:()=>({x:150,y:200,size:70})});
 const task=trip.run({read:()=>new Promise(()=>{}),valid:()=>true,execute:()=>assert.fail()});
 for(const now of [0,200,500,700]){time=now;const batch=[...frames.values()];frames.clear();batch.forEach(f=>f(time));await Promise.resolve()}
 assert.equal(trip.phase,'waiting');assert.ok(lights>0);assert.equal(images,0);trip.cancel();await task;
});
