((mount)=>{
 if(globalThis.MidnightPreparation?.registerMode)MidnightPreparation.registerMode('bts',mount);else mount();
})(modeSignal=>{
 'use strict';
 const $=id=>document.getElementById(id),D=MidnightDirector,Stage=MidnightStage,copy=x=>JSON.parse(JSON.stringify(x)),length=s=>Array.from(s).length;
 const storage='midnight.behind-scene.v7',grading='close-match-v7',scoring='opening-progress-v1',prompt=$('prompt');
 const directionLimit=D.roundRules.standard.directionLimit;
 const bestKey='midnight.behind-scene.high-score.v1';
 let best=0;
 function say(message){$('readback').textContent=message;$('readback-panel').hidden=!message}
 const wrapReply=()=>reads>=directionLimit?`That's a wrap. All ${directionLimit} directions used. Your final picture is locked.`:"That's a wrap. This is the picture you chose to keep.";
 let seed,roundId,round,current,spent=0,words=0,reads=0,takes=0,memory=[],history=[],wrapped=false,last=null,openingSimilarity=0;
 let pending=false,revision=0,serviceReady=false,before=false,prior=null,workFrom=null,workNext=null,workEntities=[],workProgress=0,lastDraw=0,ghostOpacity=1,chargedRead=false;
 let trackSteps;
 const totalFees=()=>history.reduce((n,h)=>n+(h.status==='applied'?h.cost:0),0);
 const rating=()=>D.grade(current,round.target,totalFees(),openingSimilarity);
 const points=n=>(n/D.scoreRules.unitsPerPoint).toLocaleString('en-US',{maximumFractionDigits:1});
 const signed=n=>(n>0?'+':'')+points(n);
 const signedQuality=n=>(n>0?'+':'')+n.toFixed(1)+' pp';
 function syncBest(final=0){
  best=Math.max(best,final);
  try{
   const raw=Number(localStorage.getItem(bestKey));
   const saved=Number.isSafeInteger(raw)&&raw>=0&&raw<=D.scoreRules.maxPoints*D.scoreRules.unitsPerPoint?raw:0;
   best=Math.max(best,saved);
   if(best>saved)localStorage.setItem(bestKey,String(best));
  }catch{}
  $('best-score').textContent=points(best);
 }
 const trip=MidnightGhostFlight.mount({
  sourceCanvas:()=>$('working'),destinationCanvas:()=>$('working'),
  source:()=>MidnightGhostFlight.canvasBox($('working'),Stage.compositionGhostBounds(current,performance.now()/1000)),
  destination:()=>MidnightGhostFlight.canvasBox($('working'),Stage.compositionGhostBounds(current,performance.now()/1000)),
  workTargets:()=>workEntities.map(entity=>({from:MidnightGhostFlight.canvasBox($('working'),Stage.compositionItemBounds(workFrom,entity)),to:MidnightGhostFlight.canvasBox($('working'),Stage.compositionItemBounds(workNext,entity))})),
  onWorkProgress:p=>{
   const chairMoving=p>0&&p<1&&workFrom&&workNext&&(workFrom.chair.x!==workNext.chair.x||workFrom.chair.y!==workNext.chair.y);
   globalThis.MidnightAudio?.setChairMoving?.(Boolean(chairMoving));
   workProgress=p;if(round){const footfall=render();trackSteps?.(footfall)}
  },
  onOpacity:alpha=>{ghostOpacity=alpha;if(round)render()},
  onState:phase=>{document.querySelector('.readback').setAttribute('aria-busy',String(trip.busy));if(phase==='waiting')say('The ghost is reading…');if(phase==='working')say('Setting the scene…');if(round){controls();render()}}
 },modeSignal);
 function persist(){try{localStorage.setItem(storage,JSON.stringify({grading,pricing:'late-directions-v5',scoring,scoreUnit:'words',seed,roundId,draft:prompt.value,target:round.target,openingSimilarity,current,spent,words,reads,takes,memory,history,wrapped,last,prior}))}catch{}}
 function load(){try{
  const raw=localStorage.getItem(storage),v6=localStorage.getItem('midnight.behind-scene.v6'),v5=localStorage.getItem('midnight.behind-scene.v5'),s=JSON.parse(raw||v6||v5||localStorage.getItem('midnight.behind-scene.v4'));
  if(!s||!Number.isInteger(s.seed)||!['spent','reads','takes'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0))return false;
  const upgraded=D.upgradeState(s.current),target=D.upgradeState(s.target)||(!raw&&!v6&&!v5?D.legacyTarget(s.seed):null);if(!upgraded||!target)return false;
  const reprice=!['refinement-v1','refinement-v2','tiered-words-v3','double-penalty-v4','late-directions-v5'].includes(s.pricing)||s.scoreUnit!=='words',priceChanged=s.pricing!=='late-directions-v5',regrade=s.grading!==grading;seed=s.seed;round={target};current=upgraded;
  roundId=typeof s.roundId==='string'?s.roundId:'legacy-'+seed;
  prompt.value=typeof s.draft==='string'?s.draft:'';
  memory=D.context(current,(s.memory||[]).map(r=>({cue:r.cue,before:D.upgradeState(r.before),after:D.upgradeState(r.after)})).filter(r=>r.before&&r.after).slice(-3)).recent;
  history=Array.isArray(s.history)?s.history.filter(h=>h&&typeof h.cue==='string'&&['delta','quality','cost','similarity'].every(k=>Number.isFinite(h[k]))&&typeof h.status==='string'):[];
  prior=D.upgradeState(s.prior);wrapped=s.wrapped===true;let refunded=0;
  const first=history.find(h=>h.status==='applied'&&!/^No visible change/.test(h.reply));
  const opening=first?D.upgradeState(first.before):current;
  const recordedOpening=Number.isFinite(s.openingSimilarity)&&s.openingSimilarity>=0&&s.openingSimilarity<=100;
  if(opening&&(regrade||!recordedOpening))openingSimilarity=D.grade(opening,target).similarity;
  else if(recordedOpening)openingSimilarity=s.openingSimilarity;
  else openingSimilarity=Math.max(0,Math.min(100,first.similarity-first.quality));
  const rescore=regrade||reprice||s.scoring!==scoring||!recordedOpening;
  words=reads=spent=0;let previous=0,paid=0,previousSimilarity=openingSimilarity;
  for(const h of history){
   if(h.before)h.before=D.upgradeState(h.before);if(h.after)h.after=D.upgradeState(h.after);
   if(['reading','read'].includes(h.status)){h.status='interrupted';h.reply='The page closed before execution. No points spent.'}
   if(h.status==='applied'&&/^No visible change/.test(h.reply))h.status='unchanged';
   const charged=h.status==='applied',w=D.countWords(h.cue),cost=charged?(!reprice&&Number.isSafeInteger(h.cost)&&h.cost>=0?h.cost:D.cueCost(w,reads)):0;
   if(reprice&&!charged&&h.cost>0){refunded+=h.cost;h.reply+=' Previous charge refunded.'}
   if(charged){words+=w;spent+=length(h.cue);reads++}
   h.cost=cost;paid+=cost;
   if(regrade){
    if(charged&&h.after)h.similarity=D.grade(h.after,target).similarity;
    else if(!charged)h.similarity=previousSimilarity;
    if(charged&&!h.after||s.grading!=='stage-depth-v6')h.earlierScoring=true;
    h.quality=Math.round((h.similarity-previousSimilarity)*10)/10;
    previousSimilarity=h.similarity;
   }
   if(rescore){h.score=D.score(h.similarity,paid,openingSimilarity);h.delta=charged?h.score-previous:0;previous=h.score;if(!charged)h.quality=0}
  }
  takes=reads;if(reads>=directionLimit)wrapped=true;const h=history.at(-1);
  last=reprice||regrade||priceChanged?{kind:'balance',refund:refunded,delta:0,quality:0,cost:0}:s.last?.kind==='balance'?s.last:h?{delta:h.delta,quality:h.quality,cost:h.cost,kind:'direction'}:null;return true;
 }catch{return false}}
 function create(){
  const entropy=crypto.getRandomValues(new Uint32Array(4));
  seed=entropy[0];roundId=entropy.join('-');prompt.value='';
  round=D.generate(seed);current=copy(round.initial);openingSimilarity=D.grade(current,round.target).similarity;
  spent=words=reads=takes=0;memory=[];history=[];prior=null;before=false;wrapped=false;last=null;persist();
 }
 function controls(){
  MidnightPreparation.update({pending});
  $('working-label').textContent=before?'Previous set':'Your set';
  $('working').setAttribute('aria-label',(before?'Previous':'Current')+' arrangement on the working stage');
  const n=length(prompt.value),w=D.countWords(prompt.value);$('count').textContent=w+(w===1?' word':' words')+(n>200?' · '+n+' / 240 chars':'');$('count').classList.toggle('over',n>240);
  $('cue-cost').textContent=wrapped?'Round complete':pending&&chargedRead?'Applying · cost locked':n?'If applied: '+points(D.cueCost(w,reads))+' pts':points(D.cueCost(0,reads))+' pts + tiered word cost';
  $('cue-cost').hidden=!n||wrapped||before;
  $('cue-hint').textContent=wrapped?'Round complete':before?'Choose Show current to send a direction.':`${Math.max(0,directionLimit-reads)} ${directionLimit-reads===1?'direction':'directions'} left`;
  const locked=pending||wrapped;
  $('read-cue').disabled=!serviceReady||locked||before||!prompt.value.trim()||n>240;
  $('read-cue').textContent=pending?(trip.phase==='departing'?'Focusing…':trip.phase==='working'?'Setting the scene…':trip.phase==='returning'?'Reforming…':'Reading…'):'Read cue';
  $('cancel').hidden=!pending||chargedRead;prompt.disabled=locked;
  $('new-reference').disabled=!wrapped||pending;$('new-reference').hidden=!wrapped||pending;
  $('wrap').disabled=locked||before;$('wrap').textContent=wrapped?'Picture locked':"That's a wrap";
  $('wrap').hidden=wrapped&&!pending;
  $('before').disabled=!prior||pending;$('before').hidden=!prior;$('before').setAttribute('aria-pressed',String(before));$('before').textContent=before?'Show current':'Show previous';
 }
 function invalidate(){revision++;workNext=workFrom=null;workEntities=[];globalThis.MidnightAudio?.setChairMoving?.(false);trip.cancel();pending=false;before=false;controls()}
 function review(){
  const r=rating();
  const preview=before?D.grade(prior,round.target,totalFees()-(history.findLast(h=>h.status==='applied')?.cost??0),openingSimilarity):r;
  $('similarity-label').textContent=before?'Previous similarity':'Similarity';
  $('similarity').textContent=preview.similarity.toFixed(1)+'%';$('score').textContent=points(preview.score);
  syncBest(wrapped?r.score:0);
  if(wrapped)globalThis.MidnightProgress?.record({mode:'bts',id:roundId,attempts:reads,score:r.score/D.scoreRules.unitsPerPoint,similarity:r.similarity});
  $('score-label').textContent=before?'Previous score':wrapped?'Final score':'Score';
  const refund=$('delta-refund'),delta=$('delta');
  refund.hidden=before||!(last?.kind==='balance'&&last.refund);
  refund.textContent=refund.hidden?'':points(last.refund)+' pts refunded';
  delta.hidden=before||!(last?.kind==='direction'&&(last.cost||last.delta));
  if(!delta.hidden){
   $('delta-quality').textContent=signedQuality(last.quality);
   $('delta-fee').textContent=points(last.cost)+' pts';
   $('delta-net').textContent=signed(last.delta)+' pts';
   $('delta-quality').className=last.quality>0?'positive':last.quality<0?'negative':'';
   $('delta-net').className=last.delta>0?'positive':last.delta<0?'negative':'';
  }
  document.querySelector('.judgement').classList.toggle('wrapped',wrapped);
  $('history').replaceChildren();$('journal').hidden=!history.length;
  for(const [i,h] of history.entries()){
   const li=document.createElement('li'),b=document.createElement('b'),cue=document.createElement('p'),reply=document.createElement('p'),result=document.createElement('span');
   b.textContent=String(i+1).padStart(2,'0')+' · '+h.status[0].toUpperCase()+h.status.slice(1);cue.textContent=h.cue;reply.textContent=h.reply||'Reading…';reply.className='journal-reply';
   result.textContent=D.countWords(h.cue)+' words · '+(h.cost?signedQuality(h.quality)+' similarity · '+points(h.cost)+' pts fee · '+signed(h.delta)+' pts net':h.status==='reading'?'Awaiting reply': 'Free · no points spent')+(Number.isFinite(h.similarity)?' · '+h.similarity.toFixed(1)+'% similarity':'')+(h.earlierScoring?' · earlier scoring':'');result.className='journal-result';
   li.append(b,cue,reply,result);$('history').append(li);
  }
  $('log-caption').textContent=history.length+(history.length===1?' entry':' entries');
  controls();
 }
 function render(now=performance.now()){
  Stage.composition($('reference'),round.target,now/1000,null,1,{ghostOpacity:0});
  return Stage.composition($('working'),workNext||(before&&prior?prior:current),now/1000,workNext?workFrom:null,workNext?workProgress:1,{ghostOpacity});
 }
 function loop(now){if(modeSignal?.aborted)return;if(!document.hidden&&now-lastDraw>55){render(now);lastDraw=now}requestAnimationFrame(loop)}
 prompt.addEventListener('input',()=>{if(wrapped||pending)return;controls();persist();say('');render()});
 $('read-cue').onclick=async()=>{
  if($('read-cue').disabled)return;invalidate();const version=revision,cue=prompt.value,sceneBefore=copy(current),baseline=rating(),recent=copy(memory),cost=D.cueCost(D.countWords(cue),reads);chargedRead=false;pending=true;
  let noChange=false;const entry={cue,status:'reading',reply:'',delta:0,quality:0,cost:0,similarity:baseline.similarity,score:baseline.score};history.push(entry);persist();review();render();
  say('The ghost is focusing…');
  const waiting=setTimeout(()=>{if(pending&&version===revision&&trip.phase==='waiting')say('Still thinking… You can cancel without changing the picture.')},6000);
  function report(status,reply=''){
   const r=rating();Object.assign(entry,{status,reply,cost:chargedRead?cost:0,delta:r.score-baseline.score,quality:Math.round((r.similarity-baseline.similarity)*10)/10,similarity:r.similarity,score:r.score});
   last={delta:entry.delta,quality:entry.quality,cost:entry.cost,kind:'direction'};persist();
  }
  try{await trip.run({
   read:signal=>MidnightReadback.read({scene:'director',cue,current:sceneBefore,recent},signal),
   valid:reply=>{
    if(reply.unclear||!D.validCommands(reply.commands))return false;
    const next=D.apply(sceneBefore,reply.commands,{seed,imperfect:true});
    if(D.similarity(sceneBefore,next)===100){noChange=true;return false}
    workFrom=sceneBefore;workNext=next;workProgress=0;workEntities=[...new Set(reply.commands.map(o=>o.op==='face'?'pumpkin':o.op==='light'?'light':o.entity))];
    trackSteps=globalThis.MidnightAudio?.footsteps?.();
    // Accept the visible edit atomically. Animation is playback, not a free preview.
    prior=sceneBefore;current=next;spent+=length(cue);words+=D.countWords(cue);reads++;takes++;chargedRead=true;entry.status='applied';entry.cost=cost;if(reads>=directionLimit)wrapped=true;
    memory=[...recent,{cue,before:sceneBefore,after:copy(current)}].slice(-3);entry.before=sceneBefore;entry.after=copy(current);
    report('applied',D.describe(sceneBefore,current));review();return true;
   },
   onInvalid:reply=>{
    const reasons={'pumpkin-ambiguous':'Which pumpkin: the actor, or the large, medium or small floor decoration?','light-controls':'The light has color and position controls; its brightness stays fixed.','unsupported':'That part of the set cannot be changed.','conflicting':'Those directions pull in different directions. Try one adjustment.','ambiguous':'I could not tell which adjustment you meant.'};
    say((noChange?'That would leave the visible picture unchanged.':reasons[reply.reason]||'I could not place that change. Try naming the object and what feels off.')+' No points spent.');
    report(noChange?'unchanged':'unclear',$('readback').textContent);
   },
   onError:e=>{say(e.message+' No points spent.');report('failed',$('readback').textContent)},
   execute:()=>{if(version!==revision)return;workNext=workFrom=null;workEntities=[];pending=false;say(wrapped?wrapReply():entry.reply);if(wrapped)globalThis.MidnightAudio?.play('finish');review();render();if(wrapped)$('new-reference').focus?.({preventScroll:true})}
  })}finally{clearTimeout(waiting);if(version===revision){
   globalThis.MidnightAudio?.setChairMoving?.(false);
   workNext=workFrom=null;workEntities=[];workProgress=0;pending=false;
   if(['reading','read'].includes(entry.status)){const message='Interrupted before execution. No points spent.';report('interrupted',message);say(message)}
   if(chargedRead)say(wrapped?wrapReply():entry.reply);review();render()
  }}
 };
 function cancelRead(interrupted=false){
  if(!pending||chargedRead&&!interrupted)return;invalidate();const entry=history.at(-1);if(entry&&['reading','read'].includes(entry.status)){entry.status=interrupted?'interrupted':'cancelled';const action=interrupted?'Interrupted':'Cancelled';entry.reply=action+' before execution. No points spent.'}
  if(entry)last={delta:entry.delta,quality:entry.quality,cost:entry.cost,kind:'direction'};
  persist();say(entry?.reply||'Cancelled.');review();render();
 }
 $('cancel').onclick=()=>cancelRead();
 addEventListener('pagehide',()=>cancelRead(true),{signal:modeSignal});
 modeSignal?.addEventListener('abort',()=>cancelRead(true),{once:true});
 $('before').onclick=()=>{if(!prior||pending)return;before=!before;review();render()};
 $('wrap').onclick=()=>{if(pending||wrapped||before)return;wrapped=true;persist();say(wrapReply());globalThis.MidnightAudio?.play('finish');review();render();$('new-reference').focus?.({preventScroll:true})};
 $('new-reference').onclick=()=>{if(!wrapped||pending)return;invalidate();create();say('');review();render();prompt.focus?.({preventScroll:true})};
 addEventListener('storage',event=>{if(event.key===bestKey&&event.newValue!==null)syncBest()},{signal:modeSignal});
 prompt.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(!$('read-cue').disabled)$('read-cue').click()}});
 async function init(){
  if(!load())create();persist();review();if(wrapped)say(wrapReply());
  try{await Promise.all([Stage.ready,document.fonts.ready]);if(modeSignal?.aborted)return;render();controls();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(loop)}catch{if(modeSignal?.aborted)return;$('service').textContent='The artwork did not load. Reload the page.';$('service').hidden=false;return}
  try{const info=await MidnightReadback.status();if(modeSignal?.aborted)return;serviceReady=info.ready===true;$('service').hidden=serviceReady;$('service').textContent=serviceReady?'':'The ghost is unavailable. Reload to reconnect.';if(!serviceReady)$('service').classList.add('offline');controls()}catch{if(modeSignal?.aborted)return;$('service').hidden=false;$('service').textContent='The ghost is unavailable. Reload to reconnect.';$('service').classList.add('offline')}
 }init();
});
