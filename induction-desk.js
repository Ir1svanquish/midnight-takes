((mount)=>{
 if(globalThis.MidnightPreparation?.registerMode)MidnightPreparation.registerMode('til',mount);else mount();
})(modeSignal=>{
 'use strict';
 const $=id=>document.getElementById(id),Stage=MidnightStage,screen=$('screen'),prompt=$('prompt');
 const assistForm=$('rule-assist'),assistToggle=$('rule-assist-toggle'),assistPhase=$('assist-phase'),assistFields=['assist-first','assist-second','assist-third'].map($);
 const assistOperators=['assist-operator-first','assist-operator-second'].map($),assistPair=$('assist-pair');
 const assistSlots=['first','second','third'];
 const assistClauses=assistSlots.map(name=>$('assist-clause-'+name)),assistLists=assistSlots.map(name=>$('assist-options-'+name));
 const previousTake=$('previous-take'),nextTake=$('next-take'),takePosition=$('take-position');
 const labels={first:'First call · Easy',standard:'Mixed details · Medium',twisted:'Exit cues · Hard'};
 const difficultyNotes={
  first:'One condition decides whether the chair moves.',
  standard:'Two conditions linked by AND or OR.',
  twisted:'Three conditions, including which way the actor exits. Conditions can be grouped.'
 };
 const results=MidnightResults.mount(modeSignal,$('replay-rule'));
 let shownResult;
 let state=null,batch=null,group='demo',index=0,example=true,at=0,duration=6,running=false,raf=0,last=0,pending=false,canceling=false,committed=false,ready=false,ghostOpacity=1,preparing=false,opening=false,changingRound=false;
 let building=false,buildTime=null,buildRaf=0,awaitingPlay=false,roundRevealed=false,staged=false;
 const page=document.querySelector('main'),header=document.querySelector('header');
 const startedCases=new Set(),prep=$('preparation');let arriving=MidnightPreparation.arrival;
 const introKey='midnight.til.intro',tutorialDoneKey='midnight.til.tutorial-complete';
 const readLocal=key=>{try{return localStorage.getItem(key)}catch{return null}};
 const writeLocal=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
 let useAssist=false,invalidAssist=false;
 const assistKey=()=>state?'midnight.til.assist.'+state.id:null;
 const assistAnswer=()=>({conditions:assistFields.map(field=>field.value),operators:assistOperators.map(field=>field.value),...(state.timingMatters?{phase:assistPhase.value}:{})});
 function layOutAssist(layout){
  const [first,second,third]=assistClauses,[firstOp,secondOp]=assistOperators,conditions=$('assist-conditions');
  if(layout==='right'){
   assistPair.replaceChildren(second,secondOp,third);
   conditions.replaceChildren(first,firstOp,assistPair);
  }else{
   assistPair.replaceChildren(first,firstOp,second);
   conditions.replaceChildren(assistPair,secondOp,third);
  }
 }
 function showAssistBrackets(operators){
  const {layout}=state.assist,[first,second]=operators;
  if(layout==='flat'&&(!state.timingMatters||!first||!second||first===second&&first!=='and-not')){
   assistPair.removeAttribute('role');
   assistPair.removeAttribute('aria-label');
   return;
  }
  assistPair.setAttribute('role','group');
  assistPair.setAttribute('aria-label',layout==='right'?'Evaluate conditions 2 and 3 first':'Evaluate conditions 1 and 2 first');
 }
 function updateAssistSuggestions(){
  const {conflicts=[],coverage=[],branches={}}=state.assist;
  const selected=assistFields.map(field=>field.value.trim().replace(/\s+/g,' ').replace(/\.$/,'').toLowerCase());
  const operators=assistOperators.map(field=>field.value);
  const matchBranches=branches[operators.map(op=>op||'or').join(',')]??[[]];
  const missBranches=branches[operators.map(op=>op==='or'?'and':'or').join(',')]??[[]];
  const includesGroup=(labels,groups)=>groups.some(group=>group.every(value=>labels.includes(value)));
  const canMatch=choices=>matchBranches.some(branch=>!includesGroup(branch.map(index=>choices[index]),conflicts));
  const inner=state.assist.layout==='right'?1:0;
  const coversEveryValue=choices=>operators[inner]==='or'&&includesGroup(choices.slice(inner,inner+2),coverage)
   ||missBranches.every(branch=>includesGroup(branch.map(index=>choices[index]),coverage));
  const duplicateSlots=selected.map(value=>!!value&&selected.indexOf(value)!==selected.lastIndexOf(value));
  const repeated=duplicateSlots.includes(true),impossible=!canMatch(selected),unconditional=coversEveryValue(selected);
  invalidAssist=repeated||impossible||unconditional;
  const notice=$('assist-conflict');
  const message=repeated?'Choose a different condition in each box.':impossible?'No set can match this combination. Change a condition or operator.':'These alternatives cover every possibility. Change a condition or operator.';
  if(notice.textContent!==message)notice.textContent=message;
  notice.hidden=!invalidAssist;
  assistLists.forEach((list,index)=>{
   const choices=[...selected];choices[index]='';
   const otherChoicesCanMatch=canMatch(choices);
   const otherChoicesAreConditional=!coversEveryValue(choices);
   const otherConditions=choices.filter(Boolean);
   for(const option of list.children){
    choices[index]=option.value.toLowerCase();
    const reason=otherConditions.includes(choices[index])?'Already selected':
     otherChoicesCanMatch&&!canMatch(choices)?'Cannot match':
     otherChoicesAreConditional&&coversEveryValue(choices)?'Would always match':'';
    option.disabled=Boolean(reason);
    const note=option.lastElementChild;
    note.textContent=reason;
    note.hidden=!reason;
    if(reason)option.setAttribute('aria-description',reason);else option.removeAttribute('aria-description');
   }
   if(duplicateSlots[index]||impossible&&otherChoicesCanMatch||unconditional&&otherChoicesAreConditional)assistFields[index].setAttribute('aria-invalid','true');
   else assistFields[index].removeAttribute('aria-invalid');
  });
 }
 function closeAssistList(index){
  const field=assistFields[index],list=assistLists[index];
  list.hidden=true;
  field.setAttribute('aria-expanded','false');
  field.removeAttribute('aria-activedescendant');
 }
 function openAssistList(index,text=''){
  const field=assistFields[index],list=assistLists[index],query=text.trim().toLowerCase();
  let hasMatches=false;
  for(const option of list.children){
   option.hidden=!option.value.toLowerCase().includes(query);
   option.removeAttribute('aria-selected');
   hasMatches||=!option.hidden;
  }
  if(!hasMatches){closeAssistList(index);return}
  list.hidden=false;list.scrollTop=0;
  field.setAttribute('aria-expanded','true');
  field.removeAttribute('aria-activedescendant');
 }
 function assistListKey(event,index){
  if(event.isComposing)return;
  const list=assistLists[index],field=assistFields[index],key=event.key,wasOpen=!list.hidden;
  if(key==='Escape'&&wasOpen){event.preventDefault();closeAssistList(index);return;}
  if(key!=='ArrowDown'&&key!=='ArrowUp'&&key!=='Enter')return;
  if(!wasOpen){
   if(key==='Enter')return;
   openAssistList(index);
  }
  const options=Array.from(list.children).filter(option=>!option.disabled&&!option.hidden);
  const active=options.findIndex(option=>option.id===field.getAttribute('aria-activedescendant'));
  if(key==='Enter'){if(active!==-1){event.preventDefault();options[active].click();}return;}
  event.preventDefault();
  if(!options.length)return;
  const next=active===-1?(key==='ArrowDown'?0:options.length-1):Math.max(0,Math.min(options.length-1,active+(key==='ArrowDown'?1:-1)));
  options[active]?.removeAttribute('aria-selected');
  const choice=options[next];
  choice.setAttribute('aria-selected','true');
  field.setAttribute('aria-activedescendant',choice.id);
  choice.scrollIntoView({block:'nearest'});
 }
 function restoreAssist(){
  useAssist=false;invalidAssist=false;
  if(!state.assist)return;
  let draft;
  try{draft=JSON.parse(readLocal(assistKey()))}catch{}
  layOutAssist(state.assist.layout);
  assistLists.forEach((list,index)=>{
   closeAssistList(index);
   list.replaceChildren(...state.assist.suggestions.map((label,position)=>{
    const option=document.createElement('button');
    option.type='button';option.tabIndex=-1;option.id=list.id+'-'+position;
    option.setAttribute('role','option');option.setAttribute('aria-label',label);option.value=option.textContent=label;
    const note=document.createElement('span');note.className='assist-option-note';note.hidden=true;option.append(note);
    option.onclick=()=>{
     const field=assistFields[index];field.value=label;
     closeAssistList(index);field.focus();saveAssist();
    };
    return option;
   }));
  });
  assistFields.forEach((field,index)=>field.value=draft?.conditions?.[index]??'');
  assistOperators.forEach((field,index)=>{
   const negative=Array.from(field.options??[]).find(option=>option.value==='and-not');
   if(negative)negative.hidden=negative.disabled=!state.timingMatters;
   field.value=draft?.operators?.[index]??'';
  });
  assistPhase.value=draft?.phase??'';
  useAssist=draft?.active===true;
  showAssistBrackets(assistOperators.map(field=>field.value));
  updateAssistSuggestions();
 }
 function saveAssist(event){
  const answer=assistAnswer();
  showAssistBrackets(answer.operators);
  updateAssistSuggestions();
  writeLocal(assistKey(),JSON.stringify({active:useAssist,...answer}));
  controls();
  const index=assistFields.indexOf(event?.target);
  if(index!==-1)openAssistList(index,answer.conditions[index]);
 }
 function savedBeat(beat,id){
  const key='midnight.til.'+beat;
  if(readLocal(key)===id)return true;
  try{if(sessionStorage.getItem(key)===id){writeLocal(key,id);return true}}catch{}
  return false;
 }
 function rememberBeat(beat,id){
  const key='midnight.til.'+beat;
  writeLocal(key,id);try{sessionStorage.setItem(key,id)}catch{}
 }
 const played=id=>savedBeat('played',id);
 const hasStarted=id=>startedCases.has(id)||savedBeat('started',id);
 let intro=readLocal(introKey);
 const completedIntro=value=>value==='done'||value?.startsWith('done:');
 let tutorialUnlocked=readLocal(tutorialDoneKey)==='1'||completedIntro(intro);
 const guided=()=>!!state&&intro===state.id;
 const fixedTutorial=()=>guided()&&state.tutorial===true;
 const introEnded=()=>!!state&&intro==='done:'+state.id;
 function rememberIntro(value){
  if(completedIntro(value)){tutorialUnlocked=true;writeLocal(tutorialDoneKey,'1')}
  intro=value;writeLocal(introKey,value);
 }
 function saveResult(next){
  if(!next.solved&&!next.exhausted)return;
  if(next.tutorial||intro===next.id)writeLocal(tutorialDoneKey,'1');
  globalThis.MidnightProgress?.record({mode:'til',id:next.id,difficulty:next.difficulty,tutorial:next.tutorial===true,
   solved:next.solved,attempts:next.attempts.length,match:next.attempts.at(-1)?.passed});
 }
 {
  const choices=$('prep-intro-difficulty'),tip=document.createElement('span');
  tip.id='prep-intro-difficulty-tip';tip.className='tutorial-lock-tip';tip.setAttribute('role','tooltip');
  tip.textContent='Finish the tutorial to unlock this difficulty.';
  const easy=document.createElement('span');easy.textContent='Easy';easy.className='tutorial-selected';easy.setAttribute('aria-current','true');
  const lockedPair=document.createElement('span');lockedPair.className='tutorial-locked-pair';
  for(const level of ['Medium','Hard']){
   const button=document.createElement('button');button.type='button';button.textContent=level;
   button.setAttribute('aria-disabled','true');button.setAttribute('aria-describedby',tip.id);
   lockedPair.append(button);
  }
  choices.replaceChildren(easy,lockedPair,tip);
 }
 const canChooseOpeningDifficulty=()=>!!state&&!guided()&&preparing&&!staged&&!hasStarted(state.id)&&!state.attempts.length&&!state.solved&&!state.exhausted;
 const canReplayTutorial=()=>!!state&&preparing&&!guided()&&(!state.attempts.length||state.solved||state.exhausted);
 function prepareRound(){
  $('prep-difficulty').value=state.difficulty;
  $('prep-level-note').textContent=guided()?'Learn to write and revise a rule in your first round. Finish it to unlock Medium and Hard.':
   state.timingMatters&&state.difficulty==='twisted'?'Three conditions, including exit direction. This older round also checks push timing.':difficultyNotes[state.difficulty];
  if(preparing){stop();if(!prep.open)MidnightPreparation.show()}
 }
 const watched=new Set(),openedExamples=new Set();let lastSaved='';
 const watchedKey='midnight.til.watched',demoSeconds=[];
 const draftKey=()=>state?'midnight.til.hypothesis.'+state.id:'';
 const examplesKey=id=>'midnight.til.examples.'+id;
 const starterCue='Push the chair when the light is amber. Otherwise, keep still.';
 function openExample(i){
  if(!guided()||openedExamples.has(i))return;
  openedExamples.add(i);
  writeLocal(examplesKey(state.id),Array.from(openedExamples).join(','));
 }
 function restoreWatched(next){
  watched.clear();demoSeconds.length=0;
  let saved;try{saved=JSON.parse(readLocal(watchedKey))}catch{}
  if(saved?.id===next.id&&Array.isArray(saved.indices))for(const i of saved.indices)if(Number.isInteger(i)&&i>=0&&i<next.demos.length)watched.add(i);
 }
 function countPlayback(seconds){
  if(group!=='demo'||watched.has(index)||seconds<=0)return;
  demoSeconds[index]=(demoSeconds[index]??0)+seconds;
  if(demoSeconds[index]<duration/2)return;
  watched.add(index);
  writeLocal(watchedKey,JSON.stringify({id:state.id,indices:[...watched]}));
  renderCards();caption();
 }
 function guide(){
  let kicker='CALL SHEET',step='THE HIDDEN RULE',title='Watch. Guess. Revise.';
  let copy='Study which sets make the ghost push — and which make it wait. Describe the rule you think it follows.';
  let hint='',starter=false,review=false;
  if(fixedTutorial()){
   kicker='FIRST ROUND';
   const last=state.attempts.at(-1);
   if(last){
    const miss=last.takes.find(t=>!t.ok);
    step='4 / 4';title='Revise your hypothesis.';review=!!miss;
    copy=(miss?.expectedAt===null?'In the missed take, your ghost pushed while the example ghost stayed still.':'In the missed take, the example ghost pushed while yours stayed still.')+
     ' Compare Example ghost with Your cue. Revise your rule, then test it on five more takes.';
    hint='The first two test takes differ only in the light’s color. Amber and coral are warm. Ice blue and mint are cool. Try describing the color family your rule should cover.';
   }else if(!roundRevealed){
    step='1 / 4';title='Press Play.';
    copy='Start the first demonstration. The badge at the top of the stage shows whether the ghost pushes the chair or leaves it still.';
   }else if(openedExamples.size<state.demos.length){
    step='2 / 4';title='Compare the examples.';
    copy='Open all three examples below. Compare the light in Examples 01 and 02, then check what Example 03 has in common with the other Push take.';
   }else{
    step='3 / 4';title='Write your hypothesis.';
    copy='Name one visible condition that would explain the two Push takes. Use “Push the chair when … Otherwise, keep still.” Then test whether your rule holds on new sets.';
    hint='Here’s a hypothesis that fits these three examples. '+starterCue+' See what happens when you test it.';
    starter=true;
   }
  }else if(guided()){
   kicker='FIRST ROUND';
   if(state.attempts.length){
    step='3 / 3';title='Review a miss.';
    const last=state.attempts.at(-1);
    copy=last.trainingPassed===3&&last.passed===0?'Your rule fits all three rehearsals. Look at a Push and a Still in the new takes to see where that pattern breaks.':'Compare Example ghost with Your cue below the replay, then revise your rule and test again.';
   }else if(openedExamples.size===state.demos.length&&roundRevealed){
    step='2 / 3';title='Write your rule.';
    copy='Describe one thing the push examples have in common: “Push when … Otherwise, keep still.” Then test your guess.';
   }else{
    step='1 / 3';title=roundRevealed?'Watch the examples.':'Press Play.';
    copy=roundRevealed?'Open all three examples below. Compare the sets where the ghost pushes with those where it stays still.':'Press Play below the stage to reveal three examples.';
   }
  }else if(introEnded()){
   kicker='FIRST ROUND';step='COMPLETE';title='Pick your next difficulty.';
   copy='Select View results to choose your next difficulty.';
  }
  for(const [id,text] of [['lesson-kicker',kicker],['lesson-step',step],['lesson-title',title],['lesson-copy',copy]])if($(id).textContent!==text)$(id).textContent=text;
  if($('lesson-hint-copy').textContent!==hint){$('lesson-hint-copy').textContent=hint;$('lesson-hint').open=false}
  $('lesson-hint').hidden=!hint;
  $('lesson-starter').hidden=!starter;
  $('lesson-starter').disabled=prompt.disabled||!!prompt.value.trim();
  $('lesson-review').hidden=!review;
  $('lesson-review').disabled=pending||canceling||building||preparing;
 }
 function take(){const t=group==='demo'?state?.demos[index]:batch?.takes[index];return t?{...t,pushAt:example?t.expectedAt:t.pushAt,ok:example?true:t.ok}:null}
 function say(text){$('readback').textContent=text;$('readback-panel').hidden=!text}
 function showResult(auto=false){
  if(!ready||pending||canceling||building||preparing||prep.open||$('screening-record')?.open||!(state?.solved||state?.exhausted)||auto&&shownResult===state.id)return;
  stop();
  const credits=[['Difficulty',labels[state.difficulty].split(' · ').at(-1)],['Guesses used',state.attempts.length+' / '+state.limit]];
  if(state.previousPumpkinRules)credits.push(['Rule set','Previous pumpkin rules']);
  if(state.rank)credits.push([state.rank.label,state.rank.stars+' / '+state.limit+' stars']);
  shownResult=state.id;
  results.show({
   ending:state.solved?'success':'failure',title:state.solved?'Rule Found':'Case Closed',mode:'Take It Literally',
   scoreLabel:'Final test match',
   credits,answer:state.answer,answerNote:state.answerNote,reviewLabel:'Review takes',values:state.attempts.map(a=>a.passed),
   first:1,max:5,limit:state.limit,axis:'Guess',axisLabel:'Guesses used',chartTitle:'Matches by guess',valueUnit:' / 5'
  });
 }
 function controls(){
  const finished=state?.solved||state?.exhausted,locked=pending||canceling||preparing||building,n=Array.from(prompt.value).length,w=prompt.value.trim().match(/\S+/g)?.length||0;
  const tutorial=guided();
  $('replay-rule').hidden=!finished||!state.answer;
  $('lesson-sheet').hidden=!!finished;
  $('guess-editor').hidden=!!finished;
  $('observation-help').hidden=!!finished;
  $('prep-difficulty').hidden=tutorial;$('prep-difficulty-label').hidden=tutorial;$('prep-intro-difficulty').hidden=!tutorial;
  $('prep-replay-tutorial').hidden=!canReplayTutorial();
  $('prep-replay-tutorial').disabled=!ready||pending||canceling||opening||building;
  MidnightPreparation.update({pending:!ready||pending||canceling,resume:!!state&&(hasStarted(state.id)||state.attempts.length>0)});$('prep-difficulty').disabled=!ready||pending||canceling||opening||!canChooseOpeningDifficulty();
  $('count').textContent=w+(w===1?' word':' words')+(n>500?' · '+n+'/600':'');
  const unchanged=state?.attempts.at(-1)?.cue.trim()===prompt.value.trim();
  const incomplete=useAssist?invalidAssist||[...assistFields,...assistOperators].some(field=>!field.value.trim())||state.timingMatters&&!assistPhase.value:!prompt.value.trim()||n>600||unchanged;
  $('test-cue').disabled=!ready||locked||finished||incomplete;
  $('test-cue').textContent=pending?'Reading your rule…':'Test on 5 new takes';
  $('test-cue').hidden=!!finished;
  prompt.disabled=!ready||locked||awaitingPlay||!!finished;$('test-cue').disabled||=awaitingPlay;
  prompt.hidden=useAssist;$('count').hidden=useAssist;
  $('hypothesis-label').htmlFor=useAssist?assistFields[0].id:prompt.id;
  assistToggle.hidden=!state?.assist||!!finished;assistToggle.disabled=prompt.disabled;
  assistToggle.setAttribute('aria-expanded',String(useAssist));assistToggle.textContent=useAssist?'Write instead':'Rule assist';
  assistForm.hidden=!useAssist;assistForm.disabled=prompt.disabled;
  if(assistForm.hidden||assistForm.disabled)assistLists.forEach((list,index)=>{if(!list.hidden)closeAssistList(index)});
  $('assist-timing').hidden=!state?.timingMatters;
  $('cancel-read').hidden=!pending||committed||canceling||changingRound;$('new-case').disabled=!ready||locked||!finished;$('difficulty').disabled=!ready||locked||!finished;
  $('round-results').hidden=!finished;results.busy(changingRound);
  $('reconnect').disabled=locked;
  for(const id of ['play','scrub','replay','your-action','example-action'])$(id).disabled=!state||locked||awaitingPlay&&id!=='play';
  const total=group==='demo'?state?.demos.length:batch?.takes.length;
  $('take-navigation').hidden=!roundRevealed||!total;
  previousTake.disabled=locked||!total||index===0;
  nextTake.disabled=locked||!total||index>=total-1;
  const position=total?`${group==='demo'?'Example':'Take'} ${index+1} / ${total}`:'';
  if(takePosition.textContent!==position)takePosition.textContent=position;
  document.querySelectorAll('.film-card,.hypothesis-history button').forEach(b=>b.disabled=locked);
  guide();showResult(true);
 }
 const trip=MidnightGhostFlight.mount({sourceCanvas:()=>screen,destinationCanvas:()=>screen,
  source:()=>MidnightGhostFlight.canvasBox(screen,Stage.ghostBounds('studio',take(),at)),destination:()=>MidnightGhostFlight.canvasBox(screen,Stage.ghostBounds('studio',take(),at)),
  onOpacity:a=>{ghostOpacity=a;draw()},onState:phase=>{if(pending){$('test-cue').textContent=phase==='returning'?'Back to the set…':phase==='departing'?'Focusing…':'Reading your rule…'}}
 },modeSignal);
 function entranceSettings(){const t=take(),actor=MidnightDirector.castGeometry('pumpkin',t.set.pumpkin),from=t.set.pumpkin.facing==='left'?545:-65;return {actorDistance:Math.abs(actor.x-from),actorSpeed:t.departure?.speed||80}}
 function draw(){
  const t=take(),footfall=Stage.draw(screen,'studio',t,at,false,false,{ghostOpacity,...(buildTime!==null?{entrance:MidnightOpening.openingFrame(buildTime,false,entranceSettings()),entranceTime:buildTime}:{})});
  $('clock').textContent=at.toFixed(1)+'s';$('scrub').value=Math.round(at/duration*1000);$('play').textContent=running?'Pause':'Play';if(buildTime!==null){$('film-title').textContent='Setting the stage';$('film-role').textContent='Places, everyone';$('take-outcome').replaceChildren()}if(t)screen.setAttribute('aria-label',`${group==='demo'?'Demonstration':'Test take'} ${index+1}. Study the stage dressing. ${example?'Example ghost':'Your cue'}.`);
  return footfall;
 }
 function stop(){running=false;cancelAnimationFrame(raf);globalThis.MidnightAudio?.setChairMoving?.(false);$('play').textContent='Play'}
 function play(){
  if(!take()||pending||preparing||building)return;if(awaitingPlay){awaitingPlay=false;roundRevealed=true;openExample(index);rememberBeat('played',state.id);page.classList.remove('awaiting-first-play');$('demo-panel').hidden=false;$('demo-panel').classList.add('reels-enter');caption();controls()}if(at>=duration)at=0;running=true;last=0;
  const pushAt=take().pushAt,trackSteps=globalThis.MidnightAudio?.footsteps?.();
  const tick=now=>{if(!running)return;const previous=at;if(last)at=Math.min(duration,at+(now-last)/1000);last=now;
   globalThis.MidnightAudio?.setChairMoving?.(Number.isFinite(pushAt)&&at>=pushAt&&at<pushAt+MidnightDirector.chairPushSeconds);
   const footfall=draw();trackSteps?.(footfall);
   countPlayback(at-previous);
   if(at>=duration){stop();caption();return}raf=requestAnimationFrame(tick)};
  raf=requestAnimationFrame(tick);draw();
 }
 const when=(x,t)=>x===null?'keeps still':'pushes the chair'+(t?.temporal?' '+MidnightDirector.inductionPhase(t,x)+' the actor leaves':'');
 function actionBadge(pushAt,actor='Example ghost'){
  const pushed=Number.isFinite(pushAt),badge=document.createElement('span'),svgNS='http://www.w3.org/2000/svg',icon=document.createElementNS(svgNS,'svg'),label=document.createElement('span');
  badge.className='take-action '+(pushed?'push':'still');badge.setAttribute('role','img');badge.setAttribute('aria-label',actor+' '+when(pushAt));badge.title=badge.getAttribute('aria-label');
  icon.setAttribute('viewBox','0 0 24 20');icon.setAttribute('shape-rendering','crispEdges');icon.setAttribute('aria-hidden','true');
  for(const [fill,d] of [['#e9d6ac','M2 2h3v8h7v3h-1v5H9v-5H5v5H3v-5H2z'],[pushed?'#a7dcc5':'#d9bb87',pushed?'M18 5h1v1h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v1h-1v-3h-4V8h4z':'M16 5h2v10h-2zM20 5h2v10h-2z']]){const shape=document.createElementNS(svgNS,'path');shape.setAttribute('fill',fill);shape.setAttribute('d',d);icon.append(shape)}
  label.textContent=pushed?'Push':'Still';badge.append(icon,label);return badge;
 }
 function caption(){
  const t=take();if(!t)return;$('compare-actions').hidden=awaitingPlay||group==='demo';if(awaitingPlay){$('film-title').textContent='The stage is yours';$('film-role').textContent='Ready';$('take-outcome').replaceChildren();$('film-caption').textContent='Press Play to begin the round.';$('film-caption').classList.remove('miss');return}
  $('film-title').textContent=(group==='demo'?'Demonstration ':'Test '+batch.number+' · take ')+String(index+1).padStart(2,'0');
  $('film-role').textContent=example?'Example ghost':'Your cue';
  $('take-outcome').replaceChildren(actionBadge(t.pushAt,example?'Example ghost':'Your cue'));
  $('compare-actions').hidden=group==='demo';$('your-action').setAttribute('aria-pressed',String(!example));$('example-action').setAttribute('aria-pressed',String(example));
  const matched=group==='demo'||batch.takes[index].ok;
  const timingMiss=!matched&&Number.isFinite(t.expectedAt)&&Number.isFinite(batch?.takes[index].pushAt);
  const outcome=group==='demo'?(watched.has(index)?'The example ghost '+when(t.expectedAt,t)+'.':'Watch the take. What makes the ghost push — or wait?'):(matched?'Match. ':timingMiss?'Timing differs. ':'Different. ')+ 'Your cue '+when(batch.takes[index].pushAt,t)+'; the example '+when(t.expectedAt,t)+'.';
  $('film-caption').textContent=outcome;$('film-caption').classList.toggle('miss',!matched);
 }
 function select(nextGroup,nextIndex,auto=true){
  stop();group=nextGroup;index=nextIndex;example=true;at=0;
  const t=take();duration=MidnightDirector.inductionTimeline(t).duration;caption();draw();renderCards();controls();if(auto&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
 }
 function stepTake(offset){
  const next=index+offset;
  if(group==='demo')openExample(next);
  select(group,next);
 }
 previousTake.onclick=()=>{if(!previousTake.disabled)stepTake(-1)};
 nextTake.onclick=()=>{if(!nextTake.disabled)stepTake(1)};
 $('lesson-review').onclick=()=>{
  const latest=state?.attempts.at(-1),miss=latest?.takes.findIndex(t=>!t.ok);
  if(miss===undefined||miss<0)return;
  showBatch(latest);select('test',miss,false);
  screen.scrollIntoView({block:'center',behavior:'auto'});$('your-action').focus({preventScroll:true});
 };
 const cardSets=new WeakMap();
 $('demo-panel').addEventListener('animationend',e=>{if(e.target===$('demo-panel'))$('demo-panel').classList.remove('reels-enter')});
 function cards(container,takes,kind){
  if(cardSets.get(container)===takes){
   Array.from(container.children).forEach((b,i)=>{b.disabled=pending;b.setAttribute('aria-pressed',String(group===kind&&index===i));if(kind==='demo'){const result=b.children[1].children[1];result.className=watched.has(i)?'':'unwatched';result.textContent=watched.has(i)?'Watched':'▶ Watch'}});return;
  }
  cardSets.set(container,takes);
  container.replaceChildren();takes.forEach((t,i)=>{
   const b=document.createElement('button');b.className='film-card';b.disabled=pending;b.setAttribute('aria-pressed',String(group===kind&&index===i));b.setAttribute('aria-label',(kind==='demo'?'Watch demonstration ':'Review test take ')+(i+1));
   const cv=document.createElement('canvas');cv.width=240;cv.height=122;cv.setAttribute('aria-hidden','true');
   const visual={...t,pushAt:kind==='demo'?t.expectedAt:t.pushAt,ok:kind==='demo'?true:t.ok};Stage.draw(cv,'studio',visual,0,true);
   const row=document.createElement('span');row.className='film-label';const name=document.createElement('span');name.textContent=(kind==='demo'?'Example ':'Take ')+String(i+1).padStart(2,'0');if(t.comparison){b.classList.add('comparison-card');b.title='Compare the opening sets: one detail changes.';name.textContent+=' · Compare'}
   const result=document.createElement('em');result.className=kind==='demo'?(watched.has(i)?'':'unwatched'):t.ok?'good':'bad';result.textContent=kind==='demo'?(watched.has(i)?'Watched':'▶ Watch'):t.ok?'✓ Match':'× Miss';
   const frame=document.createElement('span');frame.className='film-frame';frame.append(cv,actionBadge(t.expectedAt));b.setAttribute('aria-description','Example ghost '+when(t.expectedAt)+'.');
   row.append(name,result);b.append(frame,row);b.onclick=()=>{if(kind==='demo')openExample(i);select(kind,i);screen.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};container.append(b);
  });
 }
 function renderCards(){if(!state)return;cards($('demos'),state.demos,'demo');if(batch)cards($('tests'),batch.takes,'test')}
 function showBatch(a){batch=a;$('tests-panel').hidden=!a;if(a){$('tests-title').textContent='Test '+a.number+' · unseen takes';$('tests-summary').textContent=a.passed+' / 5 matched';renderCards()}}
 function renderHistory(){
  $('history-panel').hidden=!state.attempts.length;$('history-count').textContent=state.attempts.length+(state.attempts.length===1?' test':' tests');$('history').replaceChildren();
  for(const a of state.attempts){const li=document.createElement('li'),meta=document.createElement('small'),cue=document.createElement('p'),read=document.createElement('small'),view=document.createElement('button');
   meta.textContent='Test '+a.number+' · demonstrations '+a.trainingPassed+'/3 · unseen '+a.passed+'/5';cue.textContent=a.cue;read.textContent=a.readback;view.textContent='Review takes';view.onclick=()=>{showBatch(a);select('test',Math.max(0,a.takes.findIndex(t=>!t.ok)));screen.scrollIntoView({block:'center',behavior:'smooth'})};li.append(meta,view,cue);if(a.cue!==a.readback)li.append(read);$('history').append(li);
  }
 }
 function accept(next,submitted=false,inPlace=false){
  const showLesson=submitted&&next.id===state?.id&&guided()&&next.attempts.length>state.attempts.length&&(next.attempts.length===1||next.solved||next.exhausted);
  if(state?.id!==next.id){
   openedExamples.clear();
   restoreWatched(next);
   if(intro===next.id)for(const i of readLocal(examplesKey(next.id))?.split(',')??[])if(/^[012]$/.test(i))openedExamples.add(Number(i));
  }
  if(intro===next.id&&(next.solved||next.exhausted))rememberIntro('done:'+next.id);
  saveResult(next);
  $('reconnect').hidden=true;
  document.body.classList.add('stage-loaded');const changed=state?.id!==next.id;state=next;if(changed){$('demo-panel').classList.remove('reels-enter');lastSaved='';awaitingPlay=false;roundRevealed=played(state.id)||state.attempts.length>0;staged=roundRevealed||savedBeat('staged',state.id);$('demo-panel').hidden=!roundRevealed;page.classList.remove('awaiting-first-play','building-stage');preparing=!inPlace&&(arriving||!state.attempts.length&&!state.solved&&!state.exhausted&&!staged);$('difficulty').value=state.difficulty}
  if(changed)restoreAssist();
  $('case-level').textContent=state.tutorial?'Tutorial · Easy':labels[state.difficulty]+(state.previousPumpkinRules?' · Previous rules':'');$('exit-help').hidden=!state.timingMatters;prepareRound();
  const latest=state.attempts.at(-1),finished=state.solved||state.exhausted;showBatch(latest);renderHistory();$('batch-result').hidden=!latest;
  $('guess-budget').textContent=state.attempts.length+' / '+state.limit+' guesses';$('guess-marks').replaceChildren();for(let n=0;n<state.limit;n++){const mark=document.createElement('span'),a=state.attempts[n];mark.className='guess-mark'+(a?(a.passed===5?' won':' used'):'');if(a){mark.tabIndex=0;mark.setAttribute('role','img');mark.setAttribute('aria-label','Guess '+(n+1)+': '+a.passed+'/5 matched');mark.dataset.result=a.passed+'/5'}else mark.setAttribute('aria-hidden','true');$('guess-marks').append(mark)}
  if(latest){$('result-count').textContent=latest.passed+' / 5';$('result-detail').textContent='new takes matched · demos '+latest.trainingPassed+'/3';say(latest.readback)}else say('');
  if(!submitted){try{prompt.value=localStorage.getItem(draftKey())??latest?.cue??''}catch{prompt.value=latest?.cue??''}}
  if(!roundRevealed){awaitingPlay=true;page.classList.add('awaiting-first-play')}select(latest?'test':'demo',latest?Math.max(0,latest.takes.findIndex(t=>!t.ok)):0,submitted&&!finished);controls();
  if(showLesson&&!finished)$('lesson-sheet').scrollIntoView({block:'start',behavior:'auto'});
 }
 async function caseRequest(path,body){const timeout=AbortSignal.timeout(10000),signal=modeSignal?AbortSignal.any([modeSignal,timeout]):timeout;const res=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-Midnight-Readback':'1'}:{},body:body?JSON.stringify(body):undefined,signal});const data=await res.json();if(!res.ok)throw Error(data.error||'The film could not load.');return data.case}
 async function loadCase(){
  intro=readLocal(introKey)??intro;
  if(completedIntro(intro)&&readLocal(tutorialDoneKey)!=='1')rememberIntro(intro);
  tutorialUnlocked||=readLocal(tutorialDoneKey)==='1';
  const next=await caseRequest('/api/til');
  if(next.tutorial){rememberIntro((next.solved||next.exhausted?'done:':'')+next.id);return next}
  if(tutorialUnlocked)return next;
  if(next.attempts.length||hasStarted(next.id)||played(next.id)||readLocal('midnight.til.hypothesis.'+next.id)){
   // Keep a round already in progress when a player updates the game.
   if(intro!==next.id)rememberIntro('done');return next;
  }
  const first=await caseRequest('/api/til/new',{difficulty:'first',tutorial:true});
  rememberIntro(first.id);return first;
 }
 async function connect(){
  $('reconnect').hidden=true;$('service').textContent='Connecting…';
  try{await Promise.all([Stage.ready,document.fonts.ready,MidnightReadback.status()]);const locks=globalThis.navigator?.locks;
   if(modeSignal?.aborted)return;
   const next=locks?await locks.request('midnight.til.open',loadCase):await loadCase();
   if(modeSignal?.aborted)return;
   ready=true;accept(next);$('service').textContent='';if(arriving&&preparing)startGame();arriving=false}
  catch(e){if(modeSignal?.aborted)return;ready=false;$('service').textContent=e.message;$('reconnect').hidden=false;MidnightPreparation.error(e.message)}controls();
 }
 const unclearReplies={
  'subject-mismatch':'I mixed up which pumpkin you meant. Please retry. No test used.',
  'pumpkin-relative-depth':'Use the front or back of the stage for one floor pumpkin, or compare two pumpkins left to right. No test used.',
  'exit-omitted':'I missed the exit direction in your cue. Please retry. No test used.',
  'exit-timing':'I missed when to push in relation to the actor’s exit. Please retry. No test used.',
  'unchanged-rule':'I read the same rule as a previous guess. Revise the rule to try again. No test used.',
  'assist-slot-1':'I could not read condition 1. Put one scenery or exit clue in each box. No test used.',
  'assist-slot-2':'I could not read condition 2. Put one scenery or exit clue in each box. No test used.',
  'assist-slot-3':'I could not read condition 3. Put one scenery or exit clue in each box. No test used.',
  'assist-conflict':'No set can match this combination. Change a condition or operator. No test used.',
  'assist-duplicate':'Choose a different condition in each box. No test used.',
  'assist-tautology':'These alternatives cover every possibility. Change a condition or operator. No test used.',
  'rug-depth':'Describe how many floorboards the rug spans across the stage. No test used.'
 };
 $('test-cue').onclick=async()=>{
  if($('test-cue').disabled)return;
  const input=useAssist?{assist:{...assistAnswer(),layout:state.assist.layout}}:{cue:prompt.value},id=state.id,attempt=state.attempts.length;stop();pending=true;committed=false;controls();say('Reading your hypothesis. The next five takes are still hidden.');
  $('reconnect').hidden=true;
  const waiting=setTimeout(()=>{if(pending&&!committed&&trip.phase==='waiting')say('Still reading your rule. You can cancel this test.')},6000);
  try{await trip.run({read:async signal=>{const result=await MidnightReadback.read({scene:'induction',...input,caseId:id,attempt},signal);if(result.case){saveResult(result.case);if(!modeSignal?.aborted){committed=true;controls()}}return result},valid:r=>!!r.case,
   onInvalid:r=>say(unclearReplies[r.reason]||'I could not turn that into a rule. Describe which scenery should make the ghost push. No test used.'),
   onError:e=>{const needsRewording=e.code==='INVALID_RESPONSE';say(needsRewording?'The ghost could not read the rule. Try rephrasing it. No test used.':e.code==='READBACK_TIMEOUT'?'The ghost ran out of time. Your guess is still here. No test used.':e.message+' No result received. Reconnect if this persists.');$('reconnect').hidden=needsRewording},
   execute:r=>{pending=false;accept(r.case,true);if(r.case.solved)globalThis.MidnightAudio?.play('finish')}
  })}finally{clearTimeout(waiting);if(!modeSignal?.aborted){pending=false;committed=false;controls();draw()}}
 };
 $('cancel-read').onclick=async()=>{
  if(committed||canceling)return;canceling=true;const count=state.attempts.length,id=state.id;trip.cancel();pending=false;controls();say('Stopping the read…');
  try{const next=await caseRequest('/api/til/cancel',{caseId:id});if(modeSignal?.aborted)return;accept(next,true);stop();say(next.attempts.length>count?'The test finished just before cancellation. Its results have been kept.':'Read cancelled. No test used. Your hypothesis is still here.')}
  catch(e){if(!modeSignal?.aborted){say(e.message+' Reconnect to check the last test.');$('reconnect').hidden=false}}
  finally{if(!modeSignal?.aborted){canceling=false;controls();draw()}}
 };
 function saveDraft(){
  if(draftKey()&&prompt.value!==lastSaved){writeLocal(draftKey(),prompt.value);lastSaved=prompt.value}
  controls();
 }
 prompt.addEventListener('input',saveDraft);
 assistToggle.onclick=()=>{useAssist=!useAssist;saveAssist();(useAssist?assistFields[0]:prompt).focus()};
 assistForm.addEventListener('input',saveAssist);
 assistFields.forEach((field,index)=>{
  const pick=$('assist-pick-'+assistSlots[index]),list=assistLists[index];
  const keepFocus=event=>event.preventDefault();
  pick.addEventListener('pointerdown',keepFocus);
  list.addEventListener('pointerdown',event=>{if(event.target!==list)keepFocus(event)});
  pick.onclick=()=>{
   field.focus();
   if(list.hidden)openAssistList(index);
   else closeAssistList(index);
  };
  field.addEventListener('blur',()=>closeAssistList(index));
  field.addEventListener('keydown',event=>assistListKey(event,index));
 });
 $('lesson-starter').onclick=()=>{
  if($('lesson-starter').disabled||$('lesson-starter').hidden)return;
  prompt.value=starterCue;saveDraft();prompt.focus();
 };
 prompt.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('test-cue').click()}});
 $('play').onclick=()=>running?(stop(),draw()):play();$('replay').onclick=()=>{stop();at=0;play()};$('scrub').oninput=()=>{stop();at=Number($('scrub').value)/1000*duration;draw();caption()};
 $('your-action').onclick=()=>{stop();example=false;at=0;caption();draw();play()};$('example-action').onclick=()=>{stop();example=true;at=0;caption();draw();play()};
 async function changeRound(difficulty,beforeOpening=false,tutorial=false){
  const allowed=beforeOpening?(tutorial?canReplayTutorial():canChooseOpeningDifficulty()):state?.solved||state?.exhausted;
  if(pending||canceling||opening||building||!allowed)return;
  stop();pending=true;changingRound=true;$('prep-status').textContent='';$('poster-error').hidden=true;controls();
  try{
   const next=await caseRequest('/api/til/new',tutorial?{difficulty,tutorial:true}:{difficulty});if(modeSignal?.aborted)return;if(!beforeOpening)buildTime=0;
   if(tutorial)rememberIntro(next.id);
   results.close();accept(next,false,!beforeOpening);pending=false;$('service').textContent='';
   if(!beforeOpening){markStarted();assemble();screen.scrollIntoView({block:'center',behavior:'auto'})}
  }catch(e){if(!modeSignal?.aborted){
   if(beforeOpening){$('prep-status').textContent=e.message;$('prep-difficulty').value=state.difficulty}
   else{$('poster-error').textContent=e.message;$('poster-error').hidden=false}
  }}
  finally{if(!modeSignal?.aborted){pending=false;changingRound=false;controls()}}
 }
 $('round-results').onclick=()=>showResult();
 $('new-case').onclick=()=>{if(!$('new-case').disabled)changeRound($('difficulty').value)};
 $('difficulty').onchange=()=>{if($('difficulty').disabled&&state)$('difficulty').value=state.difficulty};
 $('prep-difficulty').onchange=()=>{if(!$('prep-difficulty').disabled&&canChooseOpeningDifficulty())return changeRound($('prep-difficulty').value,true);if(state)$('prep-difficulty').value=state.difficulty};
 $('prep-replay-tutorial').onclick=()=>{if(!$('prep-replay-tutorial').disabled)return changeRound('first',true,true)};
 document.addEventListener('preparation:show',()=>{preparing=true;stop();controls()},{signal:modeSignal});
 document.addEventListener('preparation:switching',stop,{signal:modeSignal});
 document.addEventListener('preparation:opening',()=>{if(!staged){buildTime=0;page.classList.remove('awaiting-first-play');page.classList.add('building-stage');page.dataset.buildBeat='0';draw()}},{signal:modeSignal});
 document.addEventListener('preparation:revealed',()=>showResult(true),{signal:modeSignal});
 document.addEventListener('stats:open',stop,{signal:modeSignal});
 document.addEventListener('stats:close',()=>showResult(true),{signal:modeSignal});
 function assemble(){
  cancelAnimationFrame(buildRaf);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,end=MidnightOpening.openingLength(entranceSettings());building=true;buildTime=0;awaitingPlay=false;at=0;stop();page.classList.remove('awaiting-first-play');page.classList.add('building-stage');page.dataset.buildBeat='0';page.inert=true;if(header)header.inert=true;controls();draw();
  const trackSteps=globalThis.MidnightAudio?.footsteps?.();
  let began=null;const tick=now=>{
   const previousTime=buildTime;
   began??=now;buildTime=reduced?end:Math.min(end,(now-began)/1000);
   page.dataset.buildBeat=buildTime>=end-.4?'3':buildTime>=end-.9?'2':buildTime>=end-1.6?'1':'0';
   const footfall=draw();trackSteps?.(footfall);
   if(!reduced&&MidnightOpening.floorPropLanded(previousTime,buildTime))globalThis.MidnightAudio?.play('propLanding');
   if(buildTime<end){buildRaf=requestAnimationFrame(tick);return}
   building=false;buildTime=null;staged=true;rememberBeat('staged',state.id);awaitingPlay=true;page.inert=false;if(header)header.inert=false;page.classList.remove('building-stage');page.classList.add('awaiting-first-play');$('demo-panel').hidden=true;caption();controls();draw();$('play').focus({preventScroll:true});
  };buildRaf=requestAnimationFrame(tick);
 }
 function markStarted(){startedCases.add(state.id);rememberBeat('started',state.id)}
 function startGame(){
  if($('start-game').disabled||!preparing)return;if(MidnightPreparation.navigate())return;
  opening=true;$('prep-difficulty').disabled=true;markStarted();
  MidnightPreparation.reveal(()=>{opening=false;preparing=false;if(!staged)assemble();else{controls();draw();$('play').focus({preventScroll:true})}});
 }
 $('start-game').onclick=startGame;
 let refreshOnReturn=false;
 addEventListener('pageshow',e=>{
  if(!e.persisted)return;
  opening=false;
  if(refreshOnReturn){refreshOnReturn=false;ready=false;controls();connect();return}
  if(building)assemble();else{controls();draw()}
 },{signal:modeSignal});
 const halt=()=>{stop();cancelAnimationFrame(buildRaf);trip.cancel()};
 $('reconnect').onclick=connect;document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal:modeSignal});
 addEventListener('pagehide',()=>{refreshOnReturn=trip.busy||committed||canceling;halt()},{signal:modeSignal});
 modeSignal?.addEventListener('abort',halt,{once:true});connect();
});
