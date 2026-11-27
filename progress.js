(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MidnightProgress=api.create(()=>root.localStorage,()=>root.dispatchEvent(new Event('stats:recorded')));
})(globalThis,()=>{
 'use strict';
 const prefix='midnight.results.v1.';
 const range=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
 const mean=(entries,field)=>entries.length?entries.reduce((sum,entry)=>sum+entry[field],0)/entries.length:null;
 function valid(entry){
  if(!entry||typeof entry.id!=='string'||!/^[\w-]{1,90}$/.test(entry.id)||!Number.isInteger(entry.attempts))return false;
  if(entry.mode==='til')return entry.attempts>=1&&entry.attempts<=6&&range(entry.match,5)&&typeof entry.solved==='boolean'&&['first','standard','twisted'].includes(entry.difficulty);
  if(entry.mode==='bts')return range(entry.attempts,10)&&range(entry.score,1000)&&range(entry.similarity,100);
  return false;
 }
 function create(storage,onRecord=()=>{}){
  // A key per round lets different tabs save different results independently.
  function record(entry){
   if(!valid(entry))return;
   try{
    const store=storage(),key=prefix+entry.mode+'.'+entry.id;
    if(!store.getItem(key)){
     store.setItem(key,JSON.stringify({...entry,endedAt:Date.now()}));
     onRecord();
    }
   }catch{}
  }
  function report(){
   const entries=[];let available=true,oldBest=0;
   try{
    const store=storage(),rawBest=Number(store.getItem('midnight.behind-scene.high-score.v1'))/10;
    if(range(rawBest,1000))oldBest=rawBest;
    for(let i=0;i<store.length;i++){
     const key=store.key(i);if(!key?.startsWith(prefix))continue;
     try{
      const entry=JSON.parse(store.getItem(key));
      if(valid(entry)&&range(entry.endedAt,8.64e15))entries.push(entry);
     }catch{}
    }
   }catch{available=false}
   const til=entries.filter(entry=>entry.mode==='til'),bts=entries.filter(entry=>entry.mode==='bts');
   const solved=til.filter(entry=>entry.solved).length;
   const best=bts.reduce((max,entry)=>Math.max(max,entry.score),oldBest);
   return {available,
    til:{rounds:til.length,solved,unsolved:til.length-solved,averageGuesses:mean(til,'attempts'),averageMatch:mean(til,'match')},
    bts:{rounds:bts.length,averageScore:mean(bts,'score'),bestScore:bts.length||oldBest>0?best:null,averageDirections:mean(bts,'attempts')},
    recent:entries.sort((a,b)=>b.endedAt-a.endedAt).slice(0,8)
   };
  }
  return {record,report,prefix};
 }
 return {create};
});
