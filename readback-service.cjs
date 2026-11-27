'use strict';
function failure(code,message,status=503){return Object.assign(new Error(message),{code,status})}
class Scheduler {
 constructor({concurrency=2,maxQueue=12,timeoutMs=65000,queueMs=20000}={}){
  Object.assign(this,{concurrency,maxQueue,timeoutMs,queueMs});this.active=0;this.queue=[];this.players=new Set();
 }
 stats(){return {active:this.active,queued:this.queue.length,capacity:this.concurrency}}
 run(player,task,external){
  if(external?.aborted)return Promise.reject(failure('CANCELLED','Readback cancelled.',499));
  if(this.players.has(player))return Promise.reject(failure('PLAYER_BUSY','Your previous readback is still running.',429));
  if(this.active>=this.concurrency&&this.queue.length>=this.maxQueue)return Promise.reject(failure('QUEUE_FULL','The crew is busy. Try again in a moment.',429));
  this.players.add(player);
  return new Promise((resolve,reject)=>{
   const item={player,task,resolve,reject,controller:new AbortController(),started:false,done:false,external};
   item.cancel=()=>this.finish(item,failure('CANCELLED','Readback cancelled.',499));
   external?.addEventListener('abort',item.cancel,{once:true});
   if(this.active<this.concurrency)this.start(item);
   else{this.queue.push(item);item.timer=setTimeout(()=>this.finish(item,failure('QUEUE_TIMEOUT','The queue took too long. Please try again.',429)),this.queueMs)}
  });
 }
 start(item){
  clearTimeout(item.timer);item.started=true;this.active++;
  item.timer=setTimeout(()=>this.finish(item,failure('READBACK_TIMEOUT','The crew took too long. Your set is unchanged. Try again.',504)),this.timeoutMs);
  Promise.resolve().then(()=>item.task(item.controller.signal)).then(v=>this.finish(item,null,v),e=>this.finish(item,e));
 }
 finish(item,error,value){
  if(item.done)return;item.done=true;clearTimeout(item.timer);item.external?.removeEventListener('abort',item.cancel);
  if(error)item.controller.abort();
  if(item.started)this.active--;else this.queue=this.queue.filter(x=>x!==item);
  this.players.delete(item.player);error?item.reject(error):item.resolve(value);
  while(this.active<this.concurrency&&this.queue.length)this.start(this.queue.shift());
 }
}
// Bounded fixed-window counters. Used separately for browser sessions and network addresses.
class Limiter {
 constructor(limit,windowMs,maxKeys=10000){Object.assign(this,{limit,windowMs,maxKeys});this.items=new Map()}
 take(key,now=Date.now()){
  let v=this.items.get(key);if(v&&v.until>now){if(v.n>=this.limit)return false;v.n++;return true}
  if(this.items.size>=this.maxKeys){for(const [k,x] of this.items)if(x.until<=now)this.items.delete(k);if(this.items.size>=this.maxKeys)return false}
  this.items.set(key,{n:1,until:now+this.windowMs});return true;
 }
}
module.exports={Scheduler,Limiter,failure};
