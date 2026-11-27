(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  function say(message){$('readback').textContent=message;$('readback-panel').hidden=!message}
  const scenes={
    studio:{num:'01',title:'Haunted Set',brief:'Make the chair move within one second after the actor exits. Each of your five actors walks at a different speed.',draft:'Wait 3 seconds then push the chair.',help:'Try “Wait 3 seconds then push the chair.” or “Push the chair after the actor exits.” Change the timing and watch the next cut.',idle:'Read a cue. Your ghost returns and starts Take 01.'},
    lost:{num:'02',title:'Lost & Found',brief:'Return each prop to its ticket holder. If tickets match more than one claimant, check the identifying mark. Hold the prop if the claim is still unclear.',draft:'Return by ticket.',help:'Start with “Return by ticket”. Add “check marks on duplicates” or “hold if unclear”, separating instructions with a semicolon.',idle:'A prop is waiting at the counter. The claimants have their tickets.'}
  };
  const MODEL=globalThis.MidnightEngine, draw=window.MidnightStage.draw;
  let scene='studio', seed=0, latest=null, previous=null, view=null, takeIndex=0, at=0, duration=5, running=false, raf=0, last=0;
  const stage=$('screen'), prompt=$('prompt');
  let live=false, compiled=null, pending=false, revision=0, requestController=null;
  const seenContracts={studio:new Set(),lost:new Set()}, lastContract={};
  let festival=null,ghostOpacity=1,readResume=null,idleAt=0;
  const visualTime=()=>currentTake()?at:idleAt;
  const trip=MidnightGhostFlight.mount({sourceCanvas:()=>stage,destinationCanvas:()=>stage,
    source:()=>MidnightGhostFlight.canvasBox(stage,MidnightStage.ghostBounds(scene,currentTake(),visualTime(),!!inPremiere()&&!festival.answered)),
    destination:()=>MidnightGhostFlight.canvasBox(stage,MidnightStage.ghostBounds(scene,currentTake(),visualTime())),
    onOpacity:alpha=>{ghostOpacity=alpha;frame()},
    onState:phase=>{document.querySelector('.readback').setAttribute('aria-busy',String(trip.busy));if(trip.busy)$('read-cue').textContent=phase==='departing'?'Focusing…':phase==='returning'?'Returning…':'Reading…';if(phase==='waiting')say('The ghost is reading your cue…');frame()}
  });
  const choices={studio:[['in','Push in frame'],['out','Push after exit'],['still','Keep still']],
    lost:[['give','Release by ticket'],['verify','Check the mark'],['hold','Hold at desk']]};
  function inPremiere(){return festival && !festival.closed}
  function currentTake(){return inPremiere()?festival.takes[festival.index]:view?.report.takes[takeIndex]}
  function resetTransport(t){
    duration=scene==='studio'&&t?Math.max(4,Math.max(t.exitAt||0,t.pushAt||0,t.bellAt||0,t.expectedAt||0)+1.3):4;
  }
  function setReviewButtons(){
    $('review-tools').hidden=!view||!!inPremiere();
    $('decision').disabled=pending||!view||!!inPremiere();
    $('revise').disabled=pending||!view||!!inPremiere();
  }
  function updateFestival(){
    const active=!!inPremiere(), f=festival;
    document.body.classList.toggle('premiere-active',active);
    $('contact').hidden=active||!view;
    $('transport').hidden=!currentTake()||(active&&!f.answered);
    $('prem-panel').hidden=!latest&&!f;
    if(active)$('prem-panel').open=true;
    setReviewButtons();
    $('prem-options').replaceChildren();
    $('prem-result').textContent='';
    if(!active){
      $('prem-title').textContent=f?'Premiere wrapped':'Ready for the final cut?';
      $('prem-copy').textContent=f?'Final cut: “'+f.cue+'” · '+f.clean+'/3 clean · '+f.calls+'/3 calls correct.':'Lock your cue, then predict what the ghost will do in three unseen takes.';
      $('prem-go').textContent=f?'Start a new reel':'Lock cue & premiere';
      $('prem-go').disabled=!f&&(!latest||view!==latest||prompt.value!==latest.prompt||pending);return;
    }
    const t=f.takes[f.index];
    $('prem-title').textContent='Premiere · take '+(f.index+1)+' of 3';
    const facts=scene==='studio'?t.lamp+' lamp. Bell at '+t.bellAt+'s. Actor exits at '+t.exitAt+'s.':
      'A '+t.item+' with a '+t.color+' ticket #'+t.ticketId+'. '+({single:'One claimant.',duplicate:'Two claimants; a '+t.mark+' mark identifies the owner.',unresolved:'Two claimants; the mark is unreadable.'}[t.kind]);
    const timingLot=scene==='studio'&&latest.rule.delay==='random'?' Timing draw: '+t.drawnDelay+'s.':'';
    $('prem-copy').textContent=facts+timingLot+' Your locked cue: “'+f.cue+'”';
    if(!f.answered){
      for(const [id,label] of choices[scene]){
        const b=document.createElement('button');b.textContent=label;b.onclick=()=>callTake(id);$('prem-options').append(b);
      }
    }else{
      $('prem-result').textContent=(f.lastCall?'Correct call. ':'Missed prediction. ')+t.reason;
    }
    $('prem-go').disabled=!f.answered;
    $('prem-go').textContent=f.index===2?'Wrap premiere':'Next unseen take';
  }
  function editLock(on){
    prompt.disabled=on;$('compare').disabled=on;
    $('shoot').disabled=on||(live?!compiled:!MODEL.run(scene,prompt.value,seed).valid);
    $('read-cue').disabled=on||pending;
    $('shoot').hidden=live&&!compiled;
    document.querySelectorAll('#frames button').forEach(b=>b.disabled=on||!view);
    setReviewButtons();
  }
  function setupPrediction(){
    stop();at=0;festival.answered=false;
    const t=currentTake();resetTransport(t);
    $('take-status').textContent='Premiere '+(festival.index+1)+' / 3';
    $('caption').textContent='Call the action before the camera rolls.';
    for(const id of ['play','scrub','rewind'])$(id).disabled=true;
    editLock(true);frame();updateFestival();
  }
  function callTake(id){
    if(!inPremiere()||festival.answered)return;
    const t=currentTake();festival.answered=true;
    festival.lastCall=MidnightReels.markCall(scene,t,id);
    festival.calls+=Number(festival.lastCall);festival.clean+=Number(t.ok);
    at=Math.min(duration,MidnightReels.decisionFrame(scene,t));
    for(const k of ['play','scrub','rewind'])$(k).disabled=false;
    $('caption').textContent=t.reason;frame();updateFestival();
  }
  $('prem-go').onclick=()=>{
    if(festival?.closed){newGroup();return}
    if(!festival){
      if(!latest||view!==latest||prompt.value!==latest.prompt)return;
      const result=MidnightReels.premiere(scene,latest.prompt,seed,latest.rule,!live);
      festival={takes:result.takes,cue:latest.prompt,index:0,calls:0,clean:0,closed:false};setupPrediction();return;
    }
    if(!festival.answered)return;
    if(festival.index===2){festival.closed=true;editLock(false);show(latest,true);updateFestival()}
    else{festival.index++;setupPrediction()}
  };
  $('decision').onclick=()=>{
    const t=currentTake();if(!t||inPremiere())return;stop();at=Math.min(duration,MidnightReels.decisionFrame(scene,t));frame();
  };
  $('revise').onclick=()=>{
    if(!view||inPremiere())return;
    stop();
    if(view===previous&&prompt.value!==view.prompt){prompt.value=view.prompt;readback()}
    prompt.focus();prompt.select();
  };
  const drafts={studio:'Slide the chair once our star is off camera.',lost:'Match the ticket. Keep anything doubtful at the desk.'};
  function freshSeed(){return Math.floor(Math.random()*0x7fffffff)}
  function bestKey(){return 'midnight-takes.en.'+(live?'live.v3.':'v1.')+scene+'.'+seed}
  function bestValue(){try{return Number(localStorage.getItem(bestKey())||0)}catch{return 0}}
  function refreshBest(){const val=bestValue();$('best').textContent=val?String(val):'—';$('best-wrap').hidden=!val}
  function keepBest(value){try{if(value>bestValue())localStorage.setItem(bestKey(),String(value))}catch{} refreshBest()}
  function stop(){running=false;cancelAnimationFrame(raf);$('play').textContent='▶';$('play').setAttribute('aria-label','Play');}
  function frame(){
    const hidden=!!inPremiere()&&!festival.answered;
    const t=currentTake();
    draw(stage,scene,t,visualTime(),false,hidden,{ghostOpacity});
    $('clock').textContent=at.toFixed(1)+'s';
    $('scrub').value=String(Math.round(at/duration*1000));
    stage.setAttribute('aria-label',scenes[scene].title+' · '+(hidden?'Awaiting your prediction':t?t.reason:'Standby'));
  }
  function tick(now){
    if(!running)return;
    at=Math.min(duration,at+Math.min(.1,(now-last)/1000));last=now;frame();
    if(at>=duration){stop();return}
    raf=requestAnimationFrame(tick);
  }
  function play(){
    if(!view)return;
    if(at>=duration)at=0;stop();running=true;$('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Pause');last=performance.now();raf=requestAnimationFrame(tick);
  }
  function readback(){
    revision++;compiled=null;requestController?.abort();trip.cancel();pending=false;readResume=null;readLock(false);
    updateFestival();
    const n=Array.from(prompt.value).length;
    $('count').textContent=n+' / 100';$('count').classList.toggle('over',n>100);
    if(live){
      $('shoot').disabled=true;
      $('read-cue').disabled=pending||!prompt.value.trim()||n>100;
      say(n>100?'Cut the cue to 100 characters.':'');
      return;
    }
    if(!MODEL){say('The scene rules could not load. Extract the full game folder.');$('shoot').disabled=true;return}
    const r=MODEL.run(scene,prompt.value,seed);
    $('shoot').disabled=!r.valid;
    say(r.valid?r.interpretation:(n>100?'Shorten your cue to 100 characters.':n===0?'':(r.error||r.interpretation||'I didn’t catch that. Try a cue from the examples.')));
  }
  function buildFrames(){
    const list=$('frames');list.replaceChildren();
    for(let i=0;i<5;i++){
      const t=view?.report.takes[i],btn=document.createElement('button'),cv=document.createElement('canvas'),label=document.createElement('label'),id=document.createElement('span'),mark=document.createElement('em');
      const change=view===latest&&view?.comparison?view.comparison.statuses[i]:null;
      const verdict=change||(t?(t.ok?'pass':'blooper'):'Unshot');
      btn.className='frame';btn.type='button';btn.disabled=!t;btn.setAttribute('aria-pressed',String(!!t&&i===takeIndex));btn.setAttribute('aria-label','Take '+(i+1)+' · '+verdict);
      cv.width=stage.width;cv.height=stage.height;cv.setAttribute('aria-hidden','true');
      draw(cv,scene,t,t?MidnightReels.decisionFrame(scene,t):i*.65,true);
      id.textContent='Take 0'+(i+1);mark.textContent=t?(t.ok?'✓ ':'× ')+(change||(t.ok?'pass':'flub')):'Unshot';mark.className=t?(t.ok?'pass':'fail'):'';
      label.append(id,mark);btn.append(cv,label);btn.addEventListener('click',()=>select(i,true));list.append(btn);
    }
  }
  function select(i,autoplay){
    stop();takeIndex=i;at=0;
    const t=view?.report.takes[i];
    resetTransport(t);
    for(const key of ['play','rewind','scrub'])$(key).disabled=!t;
    $('take-status').textContent=t?'Take 0'+(i+1)+' / 5':'Ready';
    $('caption').textContent=t?t.reason:'';$('caption').hidden=!t;$('transport').hidden=!t;
    buildFrames();frame();
    if(autoplay)play();
  }
  function show(run, sameTake=false,keepFrame=false){
    const playhead=at,wasPlaying=running;
    view=run;
    $('contact').hidden=!run;
    const isPast=!!run&&run===previous;
    $('summary').textContent=run?(isPast?'Previous cut':'Current cut')+' “'+run.prompt+'” · '+run.report.passed+'/5 passed · '+Array.from(run.prompt).length+' chars':live?'Read a cue to start Take 01, then choose any take to replay.':'Roll camera, then choose a take to replay.';
    const diff=!isPast&&run?.comparison;
    if(diff){
      const note=diff.fixed||diff.broken?diff.fixed+' fixed, '+diff.broken+' newly missed.':'The same takes passed and missed.';
      $('summary').textContent+=' · '+note;
    }
    $('score').textContent=run?run.report.score+' pts':'';
    $('compare').hidden=!previous;$('compare').textContent=isPast?'Latest cut':'Previous cut';
    const focus=diff?diff.focus:run?Math.max(0,run.report.takes.findIndex(t=>!t.ok)):0;
    select(sameTake?takeIndex:focus,!!run&&!keepFrame);
    if(keepFrame){
      at=Math.min(playhead,duration);frame();
      if(wasPlaying&&at<duration)play();
    }
    updateFestival();
  }
  function newGroup(){
    let next=freshSeed();
    if(live){
      next=MidnightReels.drawReel(scene,next,seenContracts[scene],lastContract[scene]);
      lastContract[scene]=MidnightReels.contract(scene,next).id;
    }
    else if(next===seed)next=(seed+1)>>>0;
    seed=next;latest=null;previous=null;festival=null;$('prem-panel').open=false;editLock(false);
    if(live)$('brief').textContent=MidnightReels.contract(scene,seed).brief;
    refreshBest();show(null);readback();
    startIdle();
  }
  function startIdle(){
    if(view||trip.busy||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    cancelAnimationFrame(raf);let lastDraw=0;
    function idle(now){if(view||trip.busy)return;if(now-lastDraw>115&&!document.hidden){idleAt=now/1000;draw(stage,scene,null,idleAt,false,false,{ghostOpacity});lastDraw=now}raf=requestAnimationFrame(idle)}
    raf=requestAnimationFrame(idle);
  }
  function setScene(id){
    scene=id;const s=scenes[id];$('scene-title').textContent=s.title;$('brief').textContent=s.brief;
    prompt.value=live?drafts[id]:s.draft;$('vocab').textContent=live?(id==='studio'?'The bell and the exit can switch order. You can cue either one, whichever comes first, or wait for both. Add a delay or a lamp colour if needed.':'Your ghost can release a prop, inspect a mark, or hold it. Give the crew your ticket policy and any colour exception.') :s.help;$('help').open=false;
    document.querySelectorAll('[data-scene]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scene===scene)));newGroup();
  }
  document.querySelectorAll('[data-scene]').forEach(b=>b.addEventListener('click',()=>{if(scene!==b.dataset.scene)setScene(b.dataset.scene)}));
  prompt.addEventListener('input',readback);
  function readLock(on){
    prompt.disabled=on;$('cancel-read').hidden=!on;
    $('shuffle').disabled=on;document.querySelectorAll('[data-scene]').forEach(b=>b.disabled=on);
    for(const id of ['play','scrub','rewind','decision','revise','compare','prem-go'])$(id).disabled=on||!view;
    document.querySelectorAll('#frames button').forEach(b=>b.disabled=on||!view);
    $('read-cue').disabled=on||!prompt.value.trim()||Array.from(prompt.value).length>100;
    $('read-cue').textContent=on?'Reading…':'Read cue';
    $('shoot').disabled=on||(live?!compiled:!MODEL.run(scene,prompt.value,seed).valid);
    $('shoot').hidden=live&&!compiled;
  }
  $('cancel-read').onclick=()=>{revision++;trip.cancel();pending=false;compiled=null;readLock(false);say('Your ghost is back. The cue was cancelled.');frame();updateFestival();readResume?.();readResume=null};
  $('read-cue').addEventListener('click',async()=>{
    if(pending||!live||inPremiere()||$('read-cue').disabled)return;
    const version=revision,cue=prompt.value,scope=scene,wasPlaying=running;stop();
    readResume=()=>{if(!view)startIdle();else if(wasPlaying)play()};
    pending=true;compiled=null;readLock(true);updateFestival();frame();
    say('The ghost is focusing on your cue…');
    let executed=false;
    try{executed=await trip.run({
      read:signal=>MidnightReadback.read({scene:scope,cue},signal),
      valid:reply=>MidnightPolicy.validPolicy(scope,reply.policy),
      onReply:reply=>{if(MidnightPolicy.validPolicy(scope,reply.policy))say(MidnightPolicy.describePolicy(scope,reply.policy))},
      onInvalid:()=>{say('I need a clearer direction. Name the action, signal or ticket rule you want me to follow.')},
      onError:e=>{say(e.message)},
      execute:reply=>{if(version!==revision)return;compiled=reply.policy;pending=false;shootCue(true)}
    })}finally{if(version===revision){pending=false;readLock(false);updateFestival();frame();if(!executed)readResume?.();readResume=null}}
  });
  function shootCue(first=false){
    if(live&&!compiled)return;
    const r=live?MidnightReels.judge(scene,prompt.value,seed,compiled):MODEL.run(scene,prompt.value,seed);if(!r.valid){readback();return}
    if(latest?.prompt!==prompt.value)previous=latest;
    let rule=compiled;
    if(!live){
      const parsed=new EnglishCueParser().parse(scene,prompt.value);
      rule=scene==='studio'?{on:parsed.afterExit?'exit':'start',delay:parsed.seconds,only:'all'}:
        {single:'give',duplicate:parsed.verify?'verify':parsed.hold?'hold':'give',unresolved:parsed.hold?'hold':'give',holdColor:'none'};
    }
    const comparison=previous?MidnightReels.compareTakes(previous.report.takes,r.takes):null;
    latest={prompt:prompt.value,report:r,rule,comparison};keepBest(r.score);if(first)takeIndex=0;show(latest,first);
  }
  $('shoot').addEventListener('click',()=>shootCue(true));
  $('compare').addEventListener('click',()=>show(view===latest?previous:latest,true,true));
  $('shuffle').addEventListener('click',newGroup);
  $('play').addEventListener('click',()=>running?stop():play());
  $('rewind').addEventListener('click',()=>{stop();at=0;frame()});
  $('scrub').addEventListener('input',()=>{stop();at=duration*Number($('scrub').value)/1000;frame()});
  async function openStudio(){
    try{await MidnightStage.ready}
    catch{
      $('caption').textContent='The pumpkin sprite could not load. Reload the page or extract the full game folder.';$('caption').hidden=false;
      $('shoot').disabled=true;return;
    }
    if(location.protocol==='http:'||location.protocol==='https:'){
      try{const info=await MidnightReadback.status();live=info.ready===true}catch{}
    }
    $('service').hidden=live;$('service').textContent=live?'':'Offline rehearsal · limited cue interpretation.';
    $('read-cue').hidden=!live;$('shoot').classList.toggle('primary',!live);if(live)$('shoot').textContent='Replay cue';setScene('studio');
  }
  openStudio();
})();
