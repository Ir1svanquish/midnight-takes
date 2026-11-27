/* A separate show clock: no rehearsal events run during stage assembly. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MidnightOpening=api})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const openingLength=({actorDistance=240,actorSpeed=80}={})=>2.85+Math.max(0,actorDistance)/Math.max(1,actorSpeed)+.85;
 const openingDuration=openingLength();
 function openingFrame(seconds,reduced=false,settings={}){
  const end=openingLength(settings),walkEnd=end-.85,walkDuration=walkEnd-2.85;
  const t=reduced?end:Math.max(0,Number(seconds)||0),props={};
  for(const [id,start] of [['chandelier',.12],['rug',.4],['chair',.75],['largePumpkin',1.1],['mediumPumpkin',1.4],['smallPumpkin',1.7]]){
   const age=t-start,p=clamp(age/.55),bounce=age>.55&&age<.86?Math.sin((age-.55)/.31*Math.PI)*5:0;
   props[id]={visible:age>0,y:p<1?-280*(1-p*p):bounce?-bounce:0};
  }
  return {props,light:smooth((t-2.4)/.35),actor:clamp((t-2.85)/Math.max(.01,walkDuration)),ghost:smooth((t-walkEnd-.1)/.65),done:t>=end};
 }
 return {openingFrame,openingDuration,openingLength};
});
