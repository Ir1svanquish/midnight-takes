(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MidnightGhostFlight=api})(typeof window==='undefined'?globalThis:window,()=>{
 'use strict';
 class CueTrip{
  constructor(visual,onState=()=>{}){this.visual=visual;this.onState=onState;this.phase='idle';this.busy=false;this.serial=0;this.returningTo=null}
  state(phase){this.phase=phase;this.onState(phase)}
  cancel(){this.serial++;this.controller?.abort();this.controller=null;this.busy=false;this.returningTo=null;this.visual.reset();this.state('idle')}
  async run({read,valid,execute,onReply=()=>{},onInvalid=()=>{},onError=()=>{}}){
   if(this.busy)return false;
   const token=++this.serial,controller=new AbortController();this.controller=controller;this.busy=true;this.returningTo=null;
   const active=()=>token===this.serial&&!controller.signal.aborted;
   const abort=new Promise(resolve=>controller.signal.addEventListener('abort',()=>resolve({aborted:true}),{once:true}));
   const request=Promise.resolve().then(()=>read(controller.signal)).then(value=>({value}),error=>({error}));
   try{
    this.state('departing');await this.visual.depart(controller.signal);if(!active())return false;
    this.state('waiting');const result=await Promise.race([request,abort]);if(!active()||result.aborted)return false;
    await this.visual.finishReading?.(controller.signal);if(!active())return false;
    let accepted=false;
    if(result.error)onError(result.error);
    else{onReply(result.value);accepted=valid(result.value);if(!accepted)onInvalid(result.value)}
    if(accepted&&this.visual.perform){this.state('working');await this.visual.perform(result.value,controller.signal);if(!active())return false}
    this.returningTo=accepted?'destination':'source';this.state('returning');
    await this.visual.returnTo(this.returningTo,controller.signal);if(!active())return false;
    if(accepted){this.state('executing');execute(result.value)}
    return accepted;
   }finally{
    if(token===this.serial){this.busy=false;this.controller=null;this.returningTo=null;this.visual.reset();this.state('idle')}
   }
  }
 }
 function canvasBox(canvas,bounds){const r=canvas.getBoundingClientRect();return {x:r.left+(bounds.x+bounds.width/2)*r.width/canvas.width,y:r.top+(bounds.y+bounds.height/2)*r.height/canvas.height,size:bounds.width*r.width/canvas.width}}
 function mount({source,destination,sourceCanvas,destinationCanvas,onOpacity=()=>{},onState=()=>{},workTargets,onWorkProgress=()=>{}},modeSignal){
  const overlay=document.createElement('canvas');overlay.className='ghost-flight-overlay';overlay.setAttribute('aria-hidden','true');overlay.hidden=true;document.body.append(overlay);
  const c=overlay.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),turnMs=900;
  let raf=0,mode='idle',started=0,spinStarted=0,resolver=null,target='destination',opacity=1,settleTimer=0,travel=false,didWork=false;
  const smooth=t=>t*t*(3-2*t),clamp=v=>Math.max(0,Math.min(1,v));
  function visibility(n){if(Math.abs(n-opacity)>.005||n===0||n===1){opacity=n;onOpacity(n)}}
  function reveal(getCanvas,point){if(point.y<55||point.y>innerHeight-55)getCanvas?.()?.scrollIntoView({block:'center',behavior:reduced.matches?'auto':'smooth'})}
  function curve(a,b,t){const lift=Math.min(100,Math.abs(a.x-b.x)*.16+30);return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t-Math.sin(t*Math.PI)*lift}}
  function glow(x,y,size,alpha){c.globalAlpha=alpha;c.shadowColor='#fff';c.shadowBlur=size*1.6;c.fillStyle='#fff';c.fillRect(Math.round(x-size/2),Math.round(y-size/2),size,size);c.shadowBlur=0}
  function spinner(point,now,alpha=1,radius=23){
   const angle=reduced.matches?0:(now-spinStarted)*Math.PI*2/turnMs;
   for(let i=0;i<12;i++)for(let j=0;j<3;j++){
    const a=angle-i*Math.PI/6+j*.085;
    glow(point.x+Math.cos(a)*radius,point.y+Math.sin(a)*radius,4,alpha*(1-i*.065));
   }
  }
  function draw(now){
   if(mode==='idle')return;
   if(overlay.width!==innerWidth||overlay.height!==innerHeight){overlay.width=innerWidth;overlay.height=innerHeight}
   c.clearRect(0,0,overlay.width,overlay.height);c.imageSmoothingEnabled=false;
   const waiting=mode==='waiting',out=mode==='departing',working=mode==='working',duration=reduced.matches?120:working?1600:out?420:travel?700:360;
   const p=waiting?1:clamp((now-started)/duration),t=smooth(p),origin=source(),end=target==='source'?origin:destination();
   if(working){
    visibility(0);onWorkProgress(smooth(clamp((p-.24)/.52)));
    if(!reduced.matches)for(const [index,mark] of (workTargets?.()||[]).entries()){
     const position=q=>q<.24?curve(origin,mark.from,smooth(q/.24)):q<.76?{x:mark.from.x+(mark.to.x-mark.from.x)*smooth((q-.24)/.52),y:mark.from.y+(mark.to.y-mark.from.y)*smooth((q-.24)/.52)}:curve(mark.to,origin,smooth((q-.76)/.24));
     for(let i=15;i>=0;i--){const at=position(clamp(p-i*.009)),spread=(i/15)*5;glow(at.x+Math.sin(now*.009+i+index)*spread,at.y+Math.cos(now*.007+i)*spread,Math.max(2,6-i*.22),(1-i/18)*.8)}
     const at=position(p);glow(at.x,at.y,7,1);
    }
   }else if(waiting)spinner(origin,now);
   else if(out){
    const dissolve=smooth(clamp(p/.6)),open=smooth(clamp((p-.5)/.5));visibility(1-dissolve);
    if(!reduced.matches)for(let i=0;i<18;i++){const a=i*2.4,r=(origin.size||66)*.42*(1-dissolve);glow(origin.x+Math.cos(a)*r,origin.y+Math.sin(a)*r,3+i%3,Math.sin(p*Math.PI)*.65)}
    glow(origin.x,origin.y,5,dissolve*(1-open));spinner(origin,spinStarted,open,23*open);
   }else if(didWork){visibility(t);glow(origin.x,origin.y,7,1-t)}
   else if(!travel||reduced.matches){
    const close=smooth(clamp(p/.55));visibility(smooth(clamp((p-.4)/.6)));spinner(end,now,1-close,23*(1-close));glow(end.x,end.y,5,Math.sin(p*Math.PI)*.8);
   }else{
    visibility(smooth(clamp((p-.72)/.28)));
    for(let i=21;i>=0;i--){const q=clamp(t-i*.015),at=curve(origin,end,q),spread=Math.sin(q*Math.PI)*(3+i*.25),tail=(1-i/24)*Math.min(1,p*8,(1-p)*7);
     glow(at.x+Math.sin(now*.006+i*2.2)*spread,at.y+Math.cos(now*.005+i*1.7)*spread,Math.max(2,8-i*.25),tail*.78);
    }
    const head=curve(origin,end,t);glow(head.x,head.y,9,Math.min(1,p*8,(1-p)*6));
   }
   c.globalAlpha=1;
   if(!waiting&&p>=1){const done=resolver;if(out){resolver=null;mode='waiting';spinStarted=now;visibility(0);done?.()}else if(working){resolver=null;mode='idle';done?.()}else{mode='idle';visibility(1);c.clearRect(0,0,overlay.width,overlay.height);settleTimer=setTimeout(()=>{resolver=null;done?.()},reduced.matches?0:120)}}
   if(mode!=='idle')raf=requestAnimationFrame(draw);
  }
  function start(next,signal){
   cancelAnimationFrame(raf);mode=next;started=performance.now();if(next==='departing')spinStarted=started;overlay.hidden=false;
   return new Promise(resolve=>{let finished=false;const done=()=>{if(finished)return;finished=true;signal?.removeEventListener('abort',done);resolve()};resolver=done;signal?.addEventListener('abort',done,{once:true});if(signal?.aborted)done();else raf=requestAnimationFrame(draw)});
  }
  function finishReading(signal){
   const remaining=reduced.matches?0:Math.max(0,turnMs-(performance.now()-spinStarted));
   return new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve()};timer=setTimeout(done,remaining);signal.addEventListener('abort',done,{once:true});if(signal.aborted)done()});
  }
  const visual={
   depart:signal=>{reveal(sourceCanvas,source());return start('departing',signal)},finishReading,
   returnTo:(where,signal)=>{target=where;const a=source(),b=where==='source'?a:destination();travel=Math.hypot(a.x-b.x,a.y-b.y)>20;if(travel)reveal(destinationCanvas,b);return start('returning',signal)},
   reset:()=>{cancelAnimationFrame(raf);clearTimeout(settleTimer);mode='idle';didWork=false;resolver?.();resolver=null;overlay.hidden=true;c.clearRect(0,0,overlay.width,overlay.height);visibility(1)}
  };
  if(workTargets)visual.perform=(_reply,signal)=>{didWork=true;return start('working',signal)};
  const trip=new CueTrip(visual,phase=>{document.body.dataset.ghostTrip=phase;overlay.dataset.phase=phase;onState(phase)});
  addEventListener('pagehide',()=>trip.cancel(),{signal:modeSignal});
  modeSignal?.addEventListener('abort',()=>{trip.cancel();overlay.remove()},{once:true});
  return trip;
 }
 return {CueTrip,mount,canvasBox};
});
