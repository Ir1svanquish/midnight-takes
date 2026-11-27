(()=>{
 'use strict';
 const $=id=>document.getElementById(id),S=MidnightStage,D=MidnightDirector,F=MidnightGhostFlight;
 const canvas=$('action-stage'),detail=$('action-detail'),copy=v=>JSON.parse(JSON.stringify(v));
 const demos={
  idle:{title:'Idle',description:'A soft float, a small tail sway and an occasional blink.',length:4.8},
  pumpkin:{title:'Pumpkin idle',description:'A quiet breath, a small coat-tail sway and planted boots. Head and shoulders move together.',length:4.8},
  walkRight:{title:'Walk right',description:'The full walk cycle, held in place for a closer look. Pause or use slow motion to inspect the shoulder and coat.',length:4.8},
  walkLeft:{title:'Walk left',description:'The same walk facing left. The close-up follows every step; no directions are spent.',length:4.8},
  push:{title:'Push chair',description:'Lean into the chair, push with the whole body, then ease upright. Drag the timeline to inspect the contact.',length:4.8},
  happy:{title:'Success',description:'The current success reaction: smiling eyes and a gentle float.',length:4.8},
  miss:{title:'Miss',description:'The current missed-take reaction: lowered brows and a gentle float.',length:4.8},
  guests:{title:'Guest ghosts',description:'Watch the scarfed guests wait, receive a prop and float away.',length:4.8},
  read:{title:'Read cue · Take It Literally',description:'Dissolve into light, spin in place, reform, then perform the cue. This uses a sample reply.',effect:true},
  magic:{title:'Stage magic · Behind the Scene',description:'Dissolve, read, guide the chair with light, then reform in place. This uses a sample reply.',effect:true}
 };
 const good={pushAt:1.8,expectedAt:1.8,exitAt:1.1,bellAt:.75,ok:true},bad={...good,ok:false};
 const guest={action:'give',color:'gold',ticketId:'17',scarf:1,item:'pocket watch',mark:'star',kind:'pair',ok:true};
 const initial=D.generate(21).initial,next=copy(initial);next.chair.x=initial.chair.x>.5?.24:.8;next.chair.y=.7;
 let selected='push',elapsed=0,last=0,lastPaint=0,paused=false,ready=false,serial=0,afterCue=false,progress=0,opacity=1,done=false;
 let tilTrip,btsTrip;
 const phaseName={departing:'Becoming light',waiting:'Reading',working:'Moving the chair',returning:'Reforming',executing:'Take 01',idle:'Ready'};
 function status(phase){$('phase').textContent=phaseName[phase]||phase}
 const fixedTil=()=>F.canvasBox(canvas,S.ghostBounds('studio',null,0));
 const fixedBts=()=>F.canvasBox(canvas,S.compositionGhostBounds(initial,0));
 function cropGhost(target,scene,bounds){const ctx=target.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,90,90);ctx.drawImage(scene,Math.round(bounds.x+bounds.width/2-45),Math.round(bounds.y+bounds.height/2-45),90,90,0,0,90,90)}
 function shot(id,t){
  if(id==='guests')return {scene:'lost',take:guest,time:t};
  if(id==='idle'||id==='pumpkin')return {scene:'studio',take:null,time:t};
  if(id==='happy'||id==='miss')return {scene:'studio',take:id==='happy'?good:bad,time:3+(t%1.8)};
  return {scene:'studio',take:good,time:t};
 }
 function render(){
  if(!ready)return;
  const demo=demos[selected],t=demo.effect?elapsed:elapsed%demo.length;
  let bounds;
  if(selected==='walkRight'||selected==='walkLeft'){
   bounds=S.pumpkinWalk(canvas,t,selected==='walkLeft');
  }else if(selected==='magic'){
   S.composition(canvas,done?next:initial,0,null,1,{ghostOpacity:opacity});
   if(progress>0&&!done)S.composition(canvas,next,0,initial,progress,{ghostOpacity:opacity});
   bounds=S.compositionGhostBounds(initial,0);
  }else{
   const state=selected==='read'?(afterCue?{scene:'studio',take:good,time:Math.min(elapsed,4.8)}:{scene:'studio',take:null,time:0}):shot(selected,t);
   S.draw(canvas,state.scene,state.take,state.time,false,false,{ghostOpacity:opacity});
   bounds=selected==='pumpkin'?{x:99,y:97,width:50,height:88}:selected==='guests'?{x:132-68*(t>2.45?Math.min(1,(t-2.45)/1.55):0),y:134,width:45,height:55}:S.ghostBounds(state.scene,state.take,state.time);
  }
  cropGhost(detail,canvas,bounds);
  $('time').textContent=(demo.effect&&(!afterCue||selected==='magic')?'':(selected==='read'?Math.min(t,4.8):t).toFixed(1)+' s');
  if(selected==='read'&&afterCue&&elapsed>=4.8)status('Take complete · replay anytime');
  if(!demo.effect)$('phase').textContent=paused?'Paused':'Looping';
  if(!demo.effect)$('timeline').value=t;
 }
 function controls(){const effect=demos[selected].effect;$('pause').disabled=effect;$('slow').disabled=effect;$('timeline').disabled=effect;$('timeline-wrap').hidden=effect;$('replay').disabled=!ready;$('pause').textContent=paused?'Resume':'Pause';$('detail-note').textContent=effect?'Light effects play across the full stage. The close-up follows the ghost as it fades and returns.':'The same in-game artwork, enlarged with crisp pixels.'}
 function choose(id){
  const token=++serial;tilTrip.cancel();btsTrip.cancel();selected=id;elapsed=0;paused=false;afterCue=false;progress=0;opacity=1;done=false;
  document.querySelectorAll('[data-action]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.action===id)));
  $('action-title').textContent=demos[id].title;$('action-description').textContent=demos[id].description;controls();render();
  if(!demos[id].effect)return;
  const trip=id==='read'?tilTrip:btsTrip;
  trip.run({read:signal=>new Promise(resolve=>{const timer=setTimeout(()=>resolve({preview:true}),1700);signal.addEventListener('abort',()=>{clearTimeout(timer);resolve({preview:true})},{once:true})}),valid:()=>true,execute:()=>{if(token!==serial)return;afterCue=true;done=true;elapsed=0;render()}}).then(()=>{if(token===serial){status(id==='read'?'Take 01 · playing':'Complete · replay anytime');render()}}).catch(()=>{if(token===serial)status('Preview interrupted · replay')});
 }
 S.ready.then(()=>{
  ready=true;
  const common={sourceCanvas:()=>canvas,destinationCanvas:()=>canvas,onOpacity:n=>{opacity=n;render()},onState:phase=>{status(phase);render()}};
  tilTrip=F.mount({...common,source:fixedTil,destination:fixedTil});
  btsTrip=F.mount({...common,source:fixedBts,destination:fixedBts,workTargets:()=>[{from:F.canvasBox(canvas,S.compositionItemBounds(initial,'chair')),to:F.canvasBox(canvas,S.compositionItemBounds(next,'chair'))}],onWorkProgress:p=>{progress=p;render()}});
  for(const [id,label,t] of [['idle','Idle',.5],['push','Push',1.95],['happy','Success',.2],['miss','Miss',.2]]){
   const f=document.createElement('figure'),cv=document.createElement('canvas'),caption=document.createElement('figcaption'),scene=document.createElement('canvas');cv.width=cv.height=90;scene.width=480;scene.height=244;
   const a=shot(id,t);S.draw(scene,a.scene,a.take,a.time);cropGhost(cv,scene,S.ghostBounds(a.scene,a.take,a.time));caption.textContent=label;f.append(cv,caption);$('expression-cards').append(f);
  }
  document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.action)));
  $('replay').onclick=()=>choose(selected);$('pause').onclick=()=>{paused=!paused;controls();render()};
  $('timeline').oninput=()=>{if(demos[selected].effect)return;elapsed=Number($('timeline').value);paused=true;controls();render()};
  function tick(now){if(!last)last=now;const dt=Math.min(.1,(now-last)/1000);last=now;if(!document.hidden&&!paused){elapsed+=dt*($('slow').checked && !demos[selected].effect ? .5 : 1);if(now-lastPaint>=60&&(!demos[selected].effect||afterCue)){render();lastPaint=now}}requestAnimationFrame(tick)}
  choose('push');requestAnimationFrame(tick);
 }).catch(()=>{status('Artwork unavailable · reload');$('action-description').textContent='The stage artwork did not load. Reload this preview to try again.'});
})();
