const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const D=require('../director-engine.js'),I=require('../induction.js'),Opening=require('../opening-sequence.js');
const Progress=require('../progress.js');
const {CueTrip}=require('../ghost-flight.js');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

// Execute the shipped scripts unchanged. Time, navigation and canvas painting are
// controlled here so lifecycle events can be tested without a running service.
async function mount({arrival=false,direct=false,mode='til',staged=false,played=false,started=false,reduced=false,desk=true,finish=null,difficulty='standard',seed=17,intro='done',tried=false,tutorial=false,local=null,trip=null}={}){
 const internal=tutorial?I.createTutorialCase():I.createCase(seed,difficulty);if(finish==='solved')I.testCase(internal,internal.target,'The right rule');if(finish==='exhausted')for(let n=0;n<6;n++)I.testCase(internal,{rules:[]},'Still '+n);if(tried)I.testCase(internal,{rules:[]},'Keep still');
 const current=I.publicCase(internal);current.id='opening-lifecycle-case';const requests=[];
 const storage=new Map(),saved=local??new Map(intro===null?[]:[['midnight.til.intro',intro]]);
 const localStorage={get length(){return saved.size},key:index=>Array.from(saved.keys())[index],getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,String(value))};
 for(const [key,value] of [['midnight.prep.enter',arrival?'til':null],['midnight.til.staged',staged?current.id:null],['midnight.til.played',played?current.id:null],['midnight.til.started',started?current.id:null]])if(value)storage.set(key,value);
 const elements=new Map(),all=[],frames=new Map(),timers=new Map(),draws=[],posters=[],windowEvents=new Map(),documentEvents=new Map();
 let serial=0,now=0,navigation=null,focus=null;
 const add=(events,name,fn,{signal}={})=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);signal?.addEventListener('abort',()=>events.set(name,events.get(name).filter(handler=>handler!==fn)),{once:true})};
 const dispatch=(events,event)=>{for(const fn of events.get(event.type)||[])fn(event)};
 function element(id=''){
  const events=new Map(),classes=new Set(),attributes=new Map();
  const e={id,value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,inert:false,open:false,dataset:{},children:[],parentElement:null,
   get lastElementChild(){return this.children.at(-1)??null},
   classList:{add(...names){names.forEach(n=>classes.add(n))},remove(...names){names.forEach(n=>classes.delete(n))},contains:n=>classes.has(n),toggle(n,value){const on=value===undefined?!classes.has(n):!!value;on?classes.add(n):classes.delete(n);return on}},
   setAttribute:(name,value)=>attributes.set(name,String(value)),getAttribute:name=>attributes.get(name)??null,removeAttribute:name=>attributes.delete(name),
   append(...children){for(const child of children){child.parentElement=this;this.children.push(child)}},prepend(child){child.parentElement=this;this.children.unshift(child)},
   replaceChildren(...children){this.children=[];this.append(...children)},
   addEventListener:(name,fn)=>add(events,name,fn),dispatchEvent:event=>dispatch(events,event),
   click(){for(let p=this;p;p=p.parentElement)if(p.inert)return;if(!this.disabled){const event={type:'click',preventDefault(){}};this.onclick?.(event);dispatch(events,event)}},
   focus(){focus=this.id},scrollIntoView(){},showModal(){this.open=true},close(){this.open=false},
   querySelector:selector=>el(selector),querySelectorAll:selector=>selector==='[data-prep-select]'?modeButtons:[]};
  all.push(e);return e;
 }
 const el=id=>{if(!elements.has(id))elements.set(id,element(id));return elements.get(id)};
 const modeButtons=[el('select-til'),el('select-bts')];modeButtons[0].dataset.prepSelect='til';modeButtons[1].dataset.prepSelect='bts';
 el('.prep-content').append(...modeButtons,el('start-game'),el('prep-difficulty'));
 el('main').append(el('play'),el('scrub'),el('prompt'),el('demo-panel'));
 el('header').append(el('.wordmark'));el('demo-panel').hidden=true;el('start-game').disabled=true;
 const body=el('body');body.dataset.gameMode=mode;body.insertAdjacentHTML=()=>{};
 const document={body,documentElement:el('html'),fonts:{ready:Promise.resolve()},
  getElementById:el,querySelector:el,createElement:()=>element(),createElementNS:()=>element(),
  querySelectorAll:()=>all.filter(e=>e.className==='film-card'),addEventListener:(name,fn,options)=>add(documentEvents,name,fn,options),dispatchEvent:event=>dispatch(documentEvents,event)};
 const context={document,console,CustomEvent:function(type){this.type=type},AbortController,AbortSignal,
  sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},localStorage,
  MidnightProgress:Progress.create(()=>localStorage),
  matchMedia:()=>({matches:reduced}),addEventListener:(name,fn,options)=>add(windowEvents,name,fn,options),scrollTo(){},
  setTimeout(fn,delay=0){const id=++serial;timers.set(id,{fn,at:now+delay});return id},clearTimeout:id=>timers.delete(id),
  requestAnimationFrame(fn){const id=++serial;frames.set(id,fn);return id},cancelAnimationFrame:id=>frames.delete(id),
  location:{hash:direct?'#stage-entry':'',pathname:mode==='til'?'/rehearsal.html':'/index.html',search:'',assign:url=>{navigation=url},reload(){}},
  history:{replaceState(){context.location.hash=''}},
  MidnightDirector:D,MidnightOpening:Opening,MidnightStage:{ready:Promise.resolve(),draw(canvas,scene,take,time,mini,preview,effects){draws.push({canvas,scene,take,time,effects});return null},ghostBounds(){}},
  MidnightGhostFlight:{mount:()=>trip??{cancel(){}}},MidnightReadback:{status:async()=>({ready:true})},
  fetch:async(url,options)=>{requests.push({url,body:options?.body});let next=current;if(url==='/api/til/new'){
   const request=JSON.parse(options.body);next={...I.publicCase(request.tutorial?I.createTutorialCase():I.createCase(18,request.difficulty)),id:'next-round'};
  }return {ok:true,json:async()=>({case:structuredClone(next)})}}};
 context.window=context;vm.createContext(context);vm.runInContext(read('preparation.js'),context);
 context.MidnightResults={mount:()=>({show:poster=>posters.push(poster),busy(){},close(){}})};
 if(desk)vm.runInContext(read('induction-desk.js'),context);
 await settle();
 return {el,storage,saved,current,draws,posters,context,frames,requests,
  get navigation(){return navigation},get focus(){return focus},
  event(type,properties={}){dispatch(windowEvents,{type,...properties})},
  timers(until=Infinity){let remaining=30;while(timers.size){assert.ok(remaining-->0,'timer queue must settle');const [id,task]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(task.at>until)break;timers.delete(id);now=task.at;task.fn()}},
  frame(time){now=time;const batch=[...frames];frames.clear();for(const [,fn] of batch)fn(time)},
  stageDraws(){return draws.filter(d=>d.canvas===el('screen'))}
 };
}

test('the opening programme focuses its title instead of choosing a game button',async()=>{
 for(const mode of ['til','bts']){
  const a=await mount({mode,desk:mode==='til'});
  assert.equal(a.el('preparation').open,true);
  assert.equal(a.el('prep-title').tabIndex,-1);
  assert.equal(a.focus,'prep-title');
 }
});

test('the opening always shows a note or difficulty controls beside Start game',async()=>{
 const visibleControls=a=>['prep-level-controls','prep-til-note','prep-bts-note'].filter(id=>!a.el(id).hidden);
 const bts=await mount({mode:'bts',desk:false});
 assert.deepEqual(visibleControls(bts),['prep-bts-note']);
 bts.el('select-til').click();
 assert.deepEqual(visibleControls(bts),['prep-til-note']);
 bts.el('select-bts').click();
 assert.deepEqual(visibleControls(bts),['prep-bts-note']);

 const til=await mount();
 assert.deepEqual(visibleControls(til),['prep-level-controls']);
 til.el('select-bts').click();
 assert.deepEqual(visibleControls(til),['prep-bts-note']);
 til.el('select-til').click();
 assert.deepEqual(visibleControls(til),['prep-level-controls']);
});

test('the difficulty notes describe the current condition counts and Hard grouping',async()=>{
 for(const [difficulty,opening] of [['first','One condition'],['standard','Two conditions'],['twisted','Three conditions']]){
  const a=await mount({difficulty});
  const note=a.el('prep-level-note').textContent;
  assert.ok(note.startsWith(opening));
  if(difficulty==='twisted'){
   assert.match(note,/which way the actor exits/);
   assert.match(note,/grouped/);
   assert.doesNotMatch(note,/before|after|timing/);
  }
 }
});

test('an arrival into a staged but unplayed round still waits for Play to reveal demonstrations',async()=>{
 const a=await mount({arrival:true,staged:true,started:true});a.timers();
 assert.equal(a.el('preparation').open,false);assert.equal(a.el('main').inert,false);
 assert.equal(a.el('demo-panel').hidden,true);assert.equal(a.el('prompt').disabled,true);assert.equal(a.el('play').disabled,false);
 assert.ok(a.el('main').classList.contains('awaiting-first-play'));assert.equal(a.frames.size,0,'resume must skip assembly');
 a.el('play').click();assert.equal(a.el('demo-panel').hidden,false);assert.equal(a.el('demos').children.length,3);
 assert.equal(a.el('prompt').disabled,false);assert.equal(a.storage.get('midnight.til.played'),a.current.id);
});

test('Hard demonstration badges only say Push or Still',async()=>{
 const a=await mount({difficulty:'twisted',played:true,started:true});
 const badges=a.el('demos').children.map(card=>card.children[0].children[1]);
 assert.deepEqual(new Set(badges.map(badge=>badge.children[1].textContent)),new Set(['Push','Still']));
 assert.ok(badges.every(badge=>!/before|after/.test(badge.getAttribute('aria-label'))));
});

test('take navigation stays within its reel and restores the example ghost',async()=>{
 const a=await mount({played:true,started:true,tried:true,reduced:true});
 const next=a.el('next-take'),previous=a.el('previous-take'),position=a.el('take-position');
 assert.equal(a.el('take-navigation').hidden,false);
 a.el('tests').children[0].click();
 assert.equal(previous.disabled,true);assert.equal(position.textContent,'Take 1 / 5');
 a.el('your-action').click();
 next.click();
 assert.equal(position.textContent,'Take 2 / 5');assert.equal(a.el('film-role').textContent,'Example ghost');
 for(let i=0;i<4;i++)next.click();
 assert.equal(next.disabled,true);assert.equal(position.textContent,'Take 5 / 5');
 a.el('demos').children[1].click();
 assert.equal(position.textContent,'Example 2 / 3');
 previous.click();assert.equal(previous.disabled,true);assert.equal(position.textContent,'Example 1 / 3');
});

test('reopening the browser restores a playing round and its draft from local storage',async()=>{
 const a=await mount({reduced:true});
 a.el('start-game').click();a.timers();a.frame(1000);a.el('play').click();
 a.el('prompt').value='Push under warm light.';a.el('prompt').dispatchEvent({type:'input'});
 const b=await mount({intro:null,local:a.saved,reduced:true});
 assert.equal(b.el('preparation').open,false);
 assert.equal(b.el('demo-panel').hidden,false);
 assert.equal(b.el('demos').children.length,3);
 assert.equal(b.el('prompt').value,'Push under warm light.');
});

test('a demonstration counts after half of real playback and restores its own watched mark',async()=>{
 const a=await mount({played:true,started:true,reduced:true});
 const label=(round,i)=>round.el('demos').children[i].children[1].children[1].textContent;
 const half=D.inductionTimeline(a.current.demos[0]).duration*500;
 a.el('scrub').value=750;a.el('scrub').oninput();
 assert.equal(label(a,0),'▶ Watch');
 a.el('replay').click();a.frame(1000);a.frame(999+half);
 assert.equal(label(a,0),'▶ Watch');
 a.frame(1001+half);
 assert.equal(label(a,0),'Watched');
 assert.equal(label(a,1),'▶ Watch');
 const b=await mount({intro:null,local:a.saved,reduced:true});
 assert.equal(label(b,0),'Watched');assert.equal(label(b,1),'▶ Watch');
});

test('a successful retry clears the reconnect button after a read timeout',async()=>{
 const trip=new CueTrip({depart:async()=>{},returnTo:async()=>{},reset(){}});
 const a=await mount({played:true,started:true,trip});
 a.el('prompt').value='Push if the rug is long.';a.el('prompt').dispatchEvent({type:'input'});
 a.context.MidnightReadback.read=async()=>{throw Object.assign(Error('Timed out'),{code:'READBACK_TIMEOUT'})};
 await a.el('test-cue').onclick();
 assert.equal(a.el('reconnect').hidden,false);
 const updated=I.createCase(17,'standard');I.testCase(updated,{rules:[]},'Keep still');
 a.context.MidnightReadback.read=async()=>({case:{...I.publicCase(updated),id:a.current.id}});
 await a.el('test-cue').onclick();
 assert.equal(a.el('guess-budget').textContent,'1 / 6 guesses');
 assert.equal(a.el('reconnect').hidden,true);
});

test('browser Back restores a guess that committed while the ghost was returning',async()=>{
 const trip=new CueTrip({depart:async()=>{},returnTo:(_destination,signal)=>new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true})),reset(){}});
 const a=await mount({played:true,started:true,trip});
 const updated=I.createCase(17,'standard');I.testCase(updated,{rules:[]},'Keep still');
 a.context.MidnightReadback.read=async()=>{
  a.current.attempts=I.publicCase(updated).attempts;
  return {case:structuredClone(a.current)};
 };
 a.el('prompt').value='Keep still';a.el('prompt').dispatchEvent({type:'input'});
 const test=a.el('test-cue').onclick();await settle();
 assert.equal(trip.phase,'returning');assert.equal(a.el('guess-budget').textContent,'0 / 6 guesses');
 a.event('pagehide',{persisted:true});await test;
 a.event('pageshow',{persisted:true});await settle();
 assert.equal(a.el('guess-budget').textContent,'1 / 6 guesses');
 assert.equal(a.el('tests-panel').hidden,false);
});

test('a finished tutorial survives an interrupted replay and is counted only once after reopening',async()=>{
 const a=await mount({tutorial:true,finish:'solved',intro:'opening-lifecycle-case'});
 const b=await mount({tutorial:true,finish:'solved',local:a.saved});
 const stats=b.context.MidnightProgress?.report();
 assert.equal(stats?.til.rounds,1);
 assert.equal(stats.til.solved,1);
 assert.equal(stats.til.averageGuesses,1);
 assert.equal(stats.til.averageMatch,5);
 b.saved.set('midnight.til.intro','expired-tutorial-replay');
 const c=await mount({local:b.saved});
 assert.equal(c.requests.filter(r=>r.url==='/api/til/new').length,0);
 assert.equal(c.el('prep-intro-difficulty').hidden,true);
});

test('an exhausted round adds a loss and six guesses to the local record',async()=>{
 const a=await mount({finish:'exhausted'}),stats=a.context.MidnightProgress.report().til;
 assert.equal(stats.rounds,1);
 assert.equal(stats.solved,0);
 assert.equal(stats.unsolved,1);
 assert.equal(stats.averageGuesses,6);
});

test('the game header closes the curtain and switches modes without visiting preparation',async()=>{
 const a=await mount({staged:true,played:true,started:true});
 const dialog=a.el('preparation');
 a.el('.mode-nav a[href="index.html"]').dispatchEvent({type:'click',button:0,preventDefault(){}});
 assert.equal(dialog.open,true);assert.equal(a.el('.prep-content').inert,true);
 assert.ok(dialog.classList.contains('mode-switch'));assert.ok(dialog.classList.contains('closing'));
 a.frame(10);a.frame(20);
 assert.equal(dialog.classList.contains('closing'),false);assert.equal(a.navigation,null);
 a.timers();assert.equal(a.navigation,'index.html#stage-entry');
 a.event('pagehide');a.event('pageshow',{persisted:true});
 assert.equal(dialog.open,false);assert.equal(a.el('.prep-content').inert,false);
 assert.equal(a.el('demo-panel').hidden,false);
});

test('switching stages in the same page keeps the original music source playing',async()=>{
 const a=await mount({staged:true,played:true,started:true}),{sources}=recordAudio(a);
 const sound=a.el('header .mode-controls').children[0];sound.click();sound.click();
 const music=sources.find(source=>source.loop);assert.ok(music);
 const document=a.context.document;
 const main=a.el('main');main.cloneNode=()=>main;main.replaceWith=()=>{};
 a.el('link[href="director.css"]').sheet={};
 a.context.DOMParser=class {parseFromString(){return {title:'Behind the Scene',querySelector:()=>main}}};
 document.importNode=node=>node;
 a.context.fetch=async()=>({ok:true,text:async()=>'<main></main>'});
 a.context.history.pushState=(_state,_title,path)=>{a.context.location.pathname=path};
 a.context.MidnightPreparation.registerMode('bts',()=>{});
 a.el('.mode-nav a[href="index.html"]').dispatchEvent({type:'click',button:0,preventDefault(){}});
 a.frame(10);a.frame(20);a.timers();await settle();
 a.frame(1000);a.frame(1010);a.timers();
 assert.equal(a.navigation,null);assert.equal(a.context.location.pathname,'index.html');
 assert.equal(document.body.dataset.gameMode,'bts');assert.equal(a.el('preparation').open,false);
 assert.deepEqual(sources.filter(source=>source.loop),[music]);assert.equal(music.stopAt,undefined);
});

test('back from Behind the Scene to the homepage restores Take It Literally',async()=>{
 const a=await mount({mode:'bts',desk:false});
 a.context.location.pathname='/';
 a.event('popstate');
 assert.equal(a.navigation,'rehearsal.html#stage-entry');
});

test('direct arrival reveals either game without a preparation screen or a second clapper',async()=>{
 for(const mode of ['til','bts']){
  const a=await mount({direct:true,mode,desk:mode==='til'}),dialog=a.el('preparation');
  assert.equal(a.context.location.hash,'');assert.equal(dialog.open,true);
  a.frame(10);a.frame(20);
  assert.ok(dialog.classList.contains('mode-switch'));assert.ok(dialog.classList.contains('opening'));
  assert.equal(dialog.classList.contains('clapping'),false);
  a.timers();assert.equal(dialog.open,false);assert.equal(dialog.classList.contains('mode-switch'),false);
  if(mode==='til')assert.equal(a.el('main').inert,true,'the first TIL visit still assembles the stage');
 }
});

test('a played round resumes its selected frame without assembly or hiding demonstrations',async()=>{
 const a=await mount({played:true,started:true});
 a.el('scrub').value=500;a.el('scrub').oninput();const before=a.stageDraws().at(-1).time;
 a.context.MidnightPreparation.show();a.el('start-game').click();a.timers();
 assert.equal(a.stageDraws().at(-1).time,before);assert.equal(a.el('demo-panel').hidden,false);
 assert.equal(a.el('main').inert,false);assert.equal(a.frames.size,0);assert.equal(a.el('play').textContent,'Play');
});

test('selecting and completing a replay preserves card nodes and keyboard targets',async()=>{
 const a=await mount({played:true,started:true}),cards=[...a.el('demos').children];
 cards[1].click();assert.equal(a.el('demos').children[1],cards[1]);
 assert.equal(cards[1].getAttribute('aria-pressed'),'true');
 a.frame(1000);a.frame(30000);
 assert.equal(a.el('demos').children[1],cards[1]);
 assert.equal(cards[1].children[1].children[1].textContent,'Watched');
 cards[2].click();assert.equal(a.el('demos').children[2],cards[2]);
 assert.equal(cards[1].getAttribute('aria-pressed'),'false');
});

test('persisted pageshow unlocks preparation after mode-switch navigation',async()=>{
 const a=await mount({desk:false});a.context.MidnightPreparation.show();a.el('select-bts').click();
 assert.equal(a.context.MidnightPreparation.navigate(),true);a.timers(220);
 assert.equal(a.navigation,null);assert.ok(a.el('preparation').classList.contains('handoff'),'fade begins on the source page at the strike');
 a.timers();assert.equal(a.navigation,'index.html');
 assert.equal(a.el('.prep-content').inert,true);assert.equal(a.el('start-game').disabled,true);
 a.event('pageshow',{persisted:true});assert.equal(a.el('.prep-content').inert,false);
 assert.equal(a.el('preparation').classList.contains('handoff'),false);
 assert.equal(a.el('preparation').getAttribute('aria-busy'),'false');assert.equal(a.el('start-game').disabled,false);
 a.el('select-til').click();a.context.MidnightPreparation.reveal();a.timers();assert.equal(a.el('preparation').open,false);
});

test('restoring preparation cancels a suspended mode-switch callback',async()=>{
 const a=await mount({desk:false});a.context.MidnightPreparation.show();a.el('select-bts').click();
 a.context.MidnightPreparation.navigate();
 // Browser navigation can interrupt the clap before its navigation timeout runs.
 a.event('pagehide');a.event('pageshow',{persisted:true});a.el('select-til').click();a.timers();
 assert.equal(a.navigation,null,'Back restoration must not be followed by an obsolete navigation');
 assert.equal(a.storage.get('midnight.prep.enter'),undefined);
 assert.equal(a.el('preparation').open,true);assert.equal(a.el('.prep-content').inert,false);
});

test('persisted pageshow restarts interrupted assembly and releases both input locks',async()=>{
 const a=await mount();a.el('start-game').click();a.timers();a.frame(2000);a.frame(4000);
 assert.equal(a.el('main').inert,true);assert.equal(a.el('header').inert,true);
 a.event('pagehide');assert.equal(a.frames.size,0);
 a.event('pageshow',{persisted:true});assert.ok(a.frames.size>0);
 a.frame(5000);a.frame(30000);
 assert.equal(a.el('main').inert,false);assert.equal(a.el('header').inert,false);
 assert.equal(a.el('clock').textContent,'0.0s');assert.equal(a.el('demo-panel').hidden,true);
 assert.equal(a.el('play').disabled,false);assert.equal(a.focus,'play');assert.equal(a.frames.size,0);
 assert.equal(a.storage.get('midnight.til.staged'),a.current.id);
});

test('reloading an interrupted first opening does not mistake started for staged',async()=>{
 const a=await mount({started:true});assert.equal(a.el('preparation').open,true);
 a.el('start-game').click();a.timers();assert.equal(a.el('main').inert,true);
 assert.ok(a.frames.size>0);assert.equal(a.storage.get('midnight.til.staged'),undefined);
});

test('arrival skips the clapper once and the next manual opening claps normally',async()=>{
 const a=await mount({arrival:true,desk:false});const prep=a.context.MidnightPreparation;
 prep.show();assert.ok(a.el('preparation').classList.contains('slated'),'arrive with the slate closed');
 assert.ok(a.el('preparation').classList.contains('handoff'),'do not show the old slate on the destination page');
 prep.reveal();assert.equal(a.el('preparation').classList.contains('clapping'),false);
 assert.equal(a.el('preparation').classList.contains('opening'),true);a.timers();
 prep.show();assert.equal(a.el('preparation').classList.contains('handoff'),false);
 prep.reveal();assert.equal(a.el('preparation').classList.contains('clapping'),true);
 assert.equal(a.el('preparation').classList.contains('opening'),false);a.timers();assert.equal(a.el('preparation').open,false);
});

function recordAudio(a){
 const dialog=a.el('preparation'),sources=[],gain={value:1,setTargetAtTime(value){this.value=value}};
 a.context.AudioContext=class {
  sampleRate=48000;
  state='running';
  destination={};
  currentTime=0;
  resume(){return Promise.resolve()}
  createGain(){return {gain,connect(){}}}
  createBuffer(channelCount,length){
   const samples=new Float32Array(length);
   return {getChannelData:()=>samples};
  }
  createBufferSource(){return {
   connect(){},
   start(){this.record={loop:!!this.loop,opening:dialog.classList.contains('opening'),clapping:dialog.classList.contains('clapping'),samples:this.buffer.getChannelData(0)};sources.push(this.record)},
   stop(at){this.record.stopAt=at}
  }}
 };
 return {sources,gain};
}

test('the slate sounds once while the logo is clapping, before the curtain opens',async()=>{
 const a=await mount({desk:false}),dialog=a.el('preparation');
 const {sources}=recordAudio(a);
 a.context.MidnightPreparation.show();
 a.context.MidnightPreparation.reveal();
 a.timers();
 const strikes=sources.filter(source=>!source.loop);
 assert.equal(strikes.length,1);
 const [{opening,clapping,samples}]=strikes;
 assert.equal(opening,false);
 assert.equal(clapping,true);
 assert.equal(dialog.open,false);
 const rms=part=>Math.sqrt(part.reduce((sum,n)=>sum+n*n,0)/part.length);
 assert.ok(samples.length<=48000*.05,'the impact is under 50 ms');
 assert.ok(rms(samples.slice(0,192))>20*rms(samples.slice(-576)),'the crack decays quickly');
});

test('the score starts once on opening, stays quiet, and shares mute with stage effects',async()=>{
 const a=await mount({desk:false}),{sources,gain}=recordAudio(a);
 assert.equal(sources.length,0);
 for(let visit=0;visit<2;visit++){
  a.context.MidnightPreparation.show();a.context.MidnightPreparation.reveal();a.timers();
 }
 const music=sources.filter(source=>source.loop);
 assert.equal(music.length,1);
 const samples=music[0].samples;
 let peak=0,energy=0;
 for(const sample of samples){peak=Math.max(peak,Math.abs(sample));energy+=sample*sample}
 const rms=Math.sqrt(energy/samples.length);
 assert.ok(peak<.035&&rms>.0035&&rms<.007,'the music sits behind the stage effects');
 const edgeRms=part=>Math.sqrt(part.reduce((sum,sample)=>sum+sample*sample,0)/part.length);
 assert.ok(edgeRms(samples.slice(0,192))>.003,'the release carries into the next phrase');
 assert.ok(edgeRms(samples.slice(-192))>.003,'the pickup remains audible through the loop boundary');
 assert.ok(Math.abs(samples[0]-samples.at(-1))<.01,'no level discontinuity at the loop boundary');
 const header=a.el('header .mode-controls').children[0],prep=a.el('.prep-mode-row').children[0];
 prep.click();
 assert.equal(header.getAttribute('aria-pressed'),'false');assert.equal(header.children[0].textContent,'Sound off');assert.equal(gain.value,0);
 const count=sources.length;
 a.context.MidnightAudio.setChairMoving(true);
 a.context.MidnightPreparation.show();a.context.MidnightPreparation.reveal();a.timers();
 assert.equal(sources.length,count);
 header.click();
 assert.equal(prep.getAttribute('aria-pressed'),'true');assert.equal(prep.children[0].textContent,'Sound on');
 a.context.MidnightAudio.setChairMoving(true);
 assert.equal(sources.length,count+1);
});

test('chair sound lasts through the full push and stops for pauses, scrubs and still takes',async()=>{
 const a=await mount({played:true,started:true}),{sources}=recordAudio(a);
 const sound=a.el('header .mode-controls').children[0];sound.click();sound.click();
 const count=sources.length;
 const cards=a.el('demos').children;
 const pushIndex=a.current.demos.findIndex(demo=>demo.expectedAt!==null);
 const pushAt=a.current.demos[pushIndex].expectedAt,start=1000+pushAt*1000;
 cards[pushIndex].click();a.frame(1000);a.frame(start-10);
 assert.equal(sources.length,count);
 a.frame(start+20);a.frame(start+760);
 assert.equal(sources.length,count+1);
 const slide=sources.at(-1);
 assert.equal(slide.loop,true);assert.equal(slide.stopAt,undefined);
 assert.ok(slide.samples.slice(48000*.72,48000*.8).some(sample=>Math.abs(sample)>.006),'late movement still has audible texture');
 a.frame(start+810);assert.ok(Number.isFinite(slide.stopAt));
 a.el('replay').click();a.frame(5000);a.frame(5000+pushAt*1000+400);
 assert.equal(sources.length,count+2);
 const replay=sources.at(-1);assert.equal(replay.stopAt,undefined);
 a.el('play').click();assert.ok(Number.isFinite(replay.stopAt));
 const scrub=a.el('scrub');scrub.value=0;scrub.oninput();scrub.value=1000;scrub.oninput();
 cards.find((_,index)=>a.current.demos[index].expectedAt===null).click();a.frame(9000);a.frame(30000);
 assert.equal(sources.length,count+2);
});

test('footsteps are quiet, alternate between feet, and never catch up skipped steps',async()=>{
 const a=await mount({desk:false}),{sources}=recordAudio(a);
 a.context.MidnightPreparation.show();a.context.MidnightPreparation.reveal();a.timers();
 const track=a.context.MidnightAudio.footsteps(),count=sources.length;
 for(const step of [0,0,1,1,2,5,null,9])track(step);
 const steps=sources.slice(count).map(source=>source.samples);
 assert.equal(steps.length,2);assert.notEqual(steps[0],steps[1]);
 for(const samples of steps){
  assert.ok(samples.length<48000*.12);
  assert.ok(samples.some(value=>Math.abs(value)>.008));
  assert.ok(samples.every(value=>Math.abs(value)<.05));
 }
 a.el('header .mode-controls').children[0].click();track(10);
 assert.equal(sources.length,count+2,'footsteps honor the shared mute switch');
});

test('assembly advances its visual clock while the demonstration stays at zero',async()=>{
 const a=await mount();a.el('start-game').click();a.timers();a.frame(2000);a.frame(5200);a.frame(5700);
 const entering=a.stageDraws().filter(d=>d.effects?.entrance?.actor>0&&d.effects.entrance.actor<1);
 assert.ok(entering.length>=2);assert.ok(entering.every(d=>d.time===0));
 assert.ok(entering.at(-1).effects.entranceTime>entering.at(-2).effects.entranceTime);
 assert.ok(entering.at(-1).effects.entrance.actor>entering.at(-2).effects.entrance.actor);
 assert.equal(a.el('clock').textContent,'0.0s');assert.equal(a.el('demo-panel').hidden,true);
});

test('stage assembly plays a quiet impact once as each floor prop first touches down',async()=>{
 const a=await mount(),{sources}=recordAudio(a);
 a.el('start-game').click();a.timers();a.frame(1000);
 const count=sources.length;
 a.frame(1671);
 assert.equal(sources.length,count,'the chandelier settles overhead');
 for(const [index,impact] of [1950,2300,2650,2950,3250].entries()){
  a.frame(impact-1);
  assert.equal(sources.length,count+index);
  a.frame(impact+1);a.frame(impact+20);a.frame(impact+200);
  assert.equal(sources.length,count+index+1,'the bounce is silent');
 }
 const {samples,loop}=sources.at(-1);
 assert.equal(loop,false);
 assert.ok(samples.length<48000*.12);
 assert.ok(samples.some(value=>Math.abs(value)>.008));
 assert.ok(samples.every(value=>Math.abs(value)<.05));
});

test('stage assembly keeps stale, muted and reduced-motion landings silent',async()=>{
 const a=await mount(),{sources}=recordAudio(a);
 const sound=a.el('.prep-mode-row').children[0];
 a.el('start-game').click();a.timers();a.frame(1000);a.frame(2210);
 const count=sources.length;
 assert.equal(count,2,'a skipped rug landing is not played late');
 sound.click();a.frame(2301);sound.click();a.frame(2350);
 assert.equal(sources.length,count,'unmuting does not replay the chair landing');
 a.frame(2651);
 assert.equal(sources.length,count+1);

 const still=await mount({reduced:true}),record=recordAudio(still);
 still.el('start-game').click();still.timers();still.frame(1000);
 assert.equal(record.sources.length,2,'reduced motion only plays the existing slate and score');
});

test('reduced motion settles assembly at zero and still requires the first Play',async()=>{
 const a=await mount({reduced:true});a.el('start-game').click();a.timers();a.frame(1000);
 assert.equal(a.el('main').inert,false);assert.equal(a.el('header').inert,false);assert.equal(a.frames.size,0);
 assert.equal(a.el('clock').textContent,'0.0s');assert.equal(a.el('demo-panel').hidden,true);assert.equal(a.el('prompt').disabled,true);
 a.el('play').click();assert.equal(a.el('demo-panel').hidden,false);
});

test('the actual stage renderer advances the actor atlas without advancing rule events or changing the set',()=>{
 const atlasFrames=[],ruleTimes=[];
 class Atlas {decode(){return Promise.resolve()}}
 function canvas(){
  const paint=new Proxy({globalAlpha:1,drawImage(image,...args){if(image instanceof Atlas)atlasFrames.push(args.slice(0,2).join(':'))},
   createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},
  {get:(target,key)=>key in target?target[key]:()=>{}});
  return {width:480,height:244,getContext:()=>paint};
 }
 const context={document:{createElement:canvas},Image:Atlas,matchMedia:()=>({matches:false}),
  MidnightDirector:{...D,inductionFrame(take,time){ruleTimes.push(time);return D.inductionFrame(take,time)}},
  MidnightPumpkinProps:require('../pumpkin-props.js'),MidnightGhostIdle:require('../ghost-idle.js')};
 context.window=context;vm.runInNewContext(read('stage.js'),context);
 const demo=I.publicCase(I.createCase(17,'standard')).demos[0],take={...demo,pushAt:demo.expectedAt};
 const before=JSON.stringify(take),actor=D.castGeometry('pumpkin',take.set.pumpkin);
 const settings={actorDistance:Math.abs(actor.x-(take.set.pumpkin.facing==='left'?545:-65)),actorSpeed:take.departure?.speed||80};
 for(const visualTime of [3.1,3.2,3.3,3.4,3.5])context.MidnightStage.draw(canvas(),'studio',take,0,false,false,{entrance:Opening.openingFrame(visualTime,false,settings),entranceTime:visualTime});
 assert.equal(ruleTimes.length,5);assert.ok(ruleTimes.every(time=>time===0));
 assert.ok(new Set(atlasFrames).size>1,'the entering actor must walk, not slide in a fixed sprite pose');
 assert.equal(JSON.stringify(take),before,'assembly is transient and must not mutate the take');
 const stage=context.MidnightStage,exit=D.inductionTimeline(take);
 const walk=Array.from({length:Math.ceil(exit.exitAt*50)},(_,index)=>stage.draw(canvas(),'studio',take,index/50));
 assert.equal(walk[0],null,'standing has no footfall');
 assert.ok(new Set(walk.filter(Number.isInteger)).size>1,'a moving actor advances the footfall index');
 assert.equal(stage.draw(canvas(),'studio',take,exit.exitAt),null,'offstage actors have no footfall');
});


test('difficulty is locked as soon as a round opens, even with zero guesses',async()=>{
 const a=await mount({staged:true,started:true});
 assert.equal(a.current.attempts.length,0);assert.equal(a.el('difficulty').disabled,true);assert.equal(a.el('new-case').disabled,true);
 a.el('difficulty').value='twisted';a.el('difficulty').onchange?.();await settle();
 assert.equal(a.requests.filter(r=>r.url==='/api/til/new').length,0);assert.equal(a.el('preparation').open,false);
 a.context.MidnightPreparation.show();assert.equal(a.el('prep-difficulty').disabled,true);
 a.el('prep-difficulty').value='first';a.el('prep-difficulty').onchange();await settle();
 assert.equal(a.requests.filter(r=>r.url==='/api/til/new').length,0);
});

test('first preparation can choose difficulty, but both selectors lock after Start',async()=>{
 const a=await mount({reduced:true});assert.equal(a.el('prep-difficulty').disabled,false);
 a.el('prep-difficulty').value='first';await a.el('prep-difficulty').onchange();await settle();
 assert.equal(a.requests.filter(r=>r.url==='/api/til/new').length,1);
 a.el('start-game').click();a.timers();a.frame(1000);
 assert.equal(a.el('difficulty').disabled,true);assert.equal(a.el('prep-difficulty').disabled,true);
});

test('a new player starts on Easy with guidance and cannot change the first difficulty',async()=>{
 const a=await mount({intro:null,reduced:true});
 const newRequests=()=>a.requests.filter(r=>r.url==='/api/til/new');
 assert.deepEqual(newRequests().map(r=>JSON.parse(r.body)),[{difficulty:'first',tutorial:true}]);
 assert.equal(a.el('prep-difficulty').value,'first');assert.equal(a.el('prep-difficulty').disabled,true);
 for(const id of ['prep-intro-difficulty']){
  const row=a.el(id);assert.equal(row.hidden,false);
  const [easy,pair,tip]=row.children;
  assert.equal(easy.textContent,'Easy');
  assert.deepEqual(pair.children.map(e=>e.textContent),['Medium','Hard']);
  assert.ok(pair.children.every(e=>e.getAttribute('aria-disabled')==='true'));
  assert.match(tip.textContent,/finish the tutorial/i);
 }
 assert.equal(a.el('prep-difficulty').hidden,true);
 assert.equal(a.el('round-results').hidden,true);
 assert.match(a.el('prep-level-note').textContent,/first round/i);
 a.el('prep-difficulty').value='twisted';await a.el('prep-difficulty').onchange();
 assert.equal(a.el('prep-difficulty').value,'first');assert.equal(newRequests().length,1);
 a.el('start-game').click();a.timers();a.frame(1000);
 assert.match(a.el('lesson-title').textContent,/play/i);
 assert.equal(a.el('lesson-step').textContent,'1 / 4');
 a.el('play').click();assert.match(a.el('lesson-copy').textContent,/three/i);
 assert.equal(a.el('lesson-step').textContent,'2 / 4');
 a.el('demos').children[1].click();a.el('demos').children[2].click();
 assert.match(a.el('lesson-title').textContent,/write/i);
 assert.equal(a.el('lesson-hint').hidden,false);
 assert.equal(a.el('lesson-step').textContent,'3 / 4');
 a.el('lesson-starter').click();assert.match(a.el('prompt').value,/amber.*Otherwise, keep still/);
 assert.equal(a.saved.get('midnight.til.hypothesis.next-round'),a.el('prompt').value);
 assert.equal(a.el('lesson-starter').disabled,true);
});

test('a resuming tutorial revisits its first miss with a revision hint',async()=>{
 const a=await mount({tutorial:true,intro:'opening-lifecycle-case',played:true,started:true,tried:true});
 assert.equal(a.el('lesson-step').textContent,'4 / 4');
 assert.match(a.el('lesson-copy').textContent,/Revise your rule/);
 assert.match(a.el('lesson-hint-copy').textContent,/Amber and coral are warm/);
 a.el('lesson-review').click();
 assert.equal(a.el('example-action').getAttribute('aria-pressed'),'true');
 assert.match(a.el('film-caption').textContent,/Different/);
 assert.equal(a.focus,'your-action');
});

test('replaying the tutorial replaces an untested regular round and restores its guidance',async()=>{
 const a=await mount({played:true,started:true,reduced:true});
 assert.equal(a.el('prep-replay-tutorial').hidden,true);
 a.context.MidnightPreparation.show();
 assert.equal(a.el('prep-replay-tutorial').hidden,false);
 a.el('prep-replay-tutorial').click();await settle();
 assert.deepEqual(JSON.parse(a.requests.at(-1).body),{difficulty:'first',tutorial:true});
 assert.equal(a.saved.get('midnight.til.intro'),'next-round');
 assert.equal(a.el('case-level').textContent,'Tutorial · Easy');
 assert.equal(a.el('lesson-step').textContent,'1 / 4');
 assert.equal(a.el('prep-replay-tutorial').hidden,true);
 assert.equal(a.el('preparation').open,true);
});

test('an active replay gets guidance even if the browser already completed a previous tutorial',async()=>{
 const a=await mount({tutorial:true,intro:'done:some-other-tutorial',played:true,started:true});
 assert.equal(a.el('lesson-step').textContent,'2 / 4');
 assert.equal(a.saved.get('midnight.til.intro'),a.current.id);
});

test('the guided round resumes at the failed test and unlocks difficulty after either ending',async()=>{
 const started={difficulty:'first',intro:'opening-lifecycle-case',played:true,started:true};
 const missed=await mount({...started,tried:true});
 assert.match(missed.el('lesson-title').textContent,/miss/i);assert.equal(missed.el('difficulty').disabled,true);
 for(const finish of ['solved','exhausted']){
  const ended=await mount({...started,finish});
  assert.equal(ended.el('difficulty').disabled,false);
  assert.equal(ended.el('difficulty').hidden,false);
  assert.equal(ended.el('round-results').hidden,false);
  assert.match(ended.el('lesson-title').textContent,/next difficulty/i);
  assert.match(ended.saved.get('midnight.til.intro'),/^done/);
 }
});

test('an existing active Medium round is not replaced by the new introduction',async()=>{
 const a=await mount({intro:null,played:true,started:true});
 assert.equal(a.el('difficulty').value,'standard');
 assert.equal(a.requests.filter(r=>r.url==='/api/til/new').length,0);
 assert.equal(a.el('lesson-title').textContent,'Watch. Guess. Revise.');
});

test('Rule assist leaves operator choices independent, keeps brackets fixed and filters conflicting conditions',async()=>{
 for(const seed of [6,17]){
  const options={difficulty:'twisted',seed,played:true,started:true};
  const a=await mount(options),pair=a.el('assist-pair'),form=a.el('rule-assist');
  const flat=a.current.assist.layout==='flat';
  const first=a.el('assist-operator-first'),second=a.el('assist-operator-second');
  const input=(field,value)=>{field.value=value;form.dispatchEvent({type:'input',target:field})};
  a.el('rule-assist-toggle').click();
  input(first,'and');
  assert.equal(second.value,'');
  const secondChoice=flat?'or':'and';
  input(second,secondChoice);
  assert.equal(first.value,'and');
  input(first,'or');
  assert.equal(second.value,secondChoice);
  input(first,'and');
  assert.equal(pair.getAttribute('role'),flat?null:'group');
  input(second,'and');
  const clause=a.el('assist-first');
  const option=text=>a.el('assist-options-second').children.find(item=>item.value===text);
  input(clause,'Warm lighting');
  const cool=option('Cool lighting');
  assert.equal(cool.getAttribute('role'),'option');
  assert.equal(cool.textContent,'Cool lighting');
  assert.equal(cool.disabled,true);
  assert.equal(cool.getAttribute('aria-description'),'Cannot match');
  cool.click();
  assert.equal(a.el('assist-second').value,'');
  assert.equal(option('Light on the left').disabled,false);
  option('Light on the left').click();
  assert.equal(a.el('assist-second').value,'Light on the left');
  input(clause,'Rug spans more than 3 floorboards');
  assert.equal(option('Cool lighting').disabled,false);
  assert.equal(option('Rug spans less than 3 floorboards').disabled,true);
  assert.equal(option('Rug spans less than 4 floorboards').disabled,false);
  input(clause,'Rug spans more than 4 floorboards');
  assert.equal(option('Rug spans less than 3 floorboards').disabled,true);
  input(first,'or');
  assert.equal(option('Rug spans less than 3 floorboards').disabled,false);
  assert.equal(option('Rug spans less than 4 floorboards').disabled,true);
  assert.equal(option('Rug spans less than 4 floorboards').lastElementChild.textContent,'Would always match');
  input(first,'and');
  input(second,secondChoice);
  const restored=await mount({...options,local:a.saved});
  assert.equal(restored.el('assist-operator-first').value,'and');
  assert.equal(restored.el('assist-operator-second').value,secondChoice);
  assert.equal(restored.el('assist-first').value,clause.value);
 }
});

test('Rule assist disables a selected condition in other boxes and flags a typed duplicate',async()=>{
 const a=await mount({difficulty:'twisted',seed:6,played:true,started:true});
 const form=a.el('rule-assist');
 const input=(id,value)=>{const field=a.el(id);field.value=value;form.dispatchEvent({type:'input',target:field})};
 const warmOption=slot=>a.el('assist-options-'+slot).children.find(option=>option.value==='Warm lighting');
 a.el('rule-assist-toggle').click();
 input('assist-first','Warm lighting');
 assert.equal(warmOption('first').disabled,false);
 assert.equal(warmOption('second').disabled,true);
 assert.equal(warmOption('second').getAttribute('aria-description'),'Already selected');
 assert.equal(warmOption('third').disabled,true);
 warmOption('second').click();
 assert.equal(a.el('assist-second').value,'');
 input('assist-operator-first','or');
 input('assist-operator-second','or');
 input('assist-third','Light on the left');
 input('assist-second',' WARM  lighting. ');
 assert.equal(a.el('test-cue').disabled,true);
 assert.equal(a.el('assist-conflict').hidden,false);
 assert.match(a.el('assist-conflict').textContent,/different condition/);
 input('assist-second','Actor exits left');
 assert.equal(a.el('test-cue').disabled,false);
 assert.equal(a.el('assist-conflict').hidden,true);
 input('assist-first','');
 assert.equal(warmOption('third').disabled,false);
});

for(const finish of ['solved','exhausted'])test(finish+' starts the next difficulty in place and waits for Play after assembly',async()=>{
 const a=await mount({finish,played:true,started:true});
 assert.equal(a.posters.length,1);
 const [poster]=a.posters;
 assert.equal(poster.ending,finish==='solved'?'success':'failure');
 assert.deepEqual(Array.from(poster.values),a.current.attempts.map(a=>a.passed));
 assert.equal(poster.max,5);assert.equal(poster.first,1);
 assert.equal(poster.answer,a.current.answer);
 assert.equal(a.el('test-cue').hidden,true);
 assert.equal(a.el('difficulty').disabled,false);assert.equal(a.el('new-case').disabled,false);
 a.el('difficulty').value='twisted';a.el('difficulty').onchange?.();await settle();
 assert.equal(a.requests.filter(r=>r.url==='/api/til/new').length,0);assert.equal(a.el('preparation').open,false);
 a.el('new-case').click();await settle();const calls=a.requests.filter(r=>r.url==='/api/til/new');
 assert.equal(calls.length,1);assert.equal(JSON.parse(calls[0].body).difficulty,'twisted');assert.equal(a.el('preparation').open,false);
 assert.equal(a.el('main').inert,true);assert.equal(a.el('header').inert,true);
 assert.equal(a.el('tests-panel').hidden,true);assert.equal(a.el('history-panel').hidden,true);assert.equal(a.el('compare-actions').hidden,true);
 assert.equal(a.el('demo-panel').hidden,true);assert.equal(a.el('prompt').value,'');
 assert.equal(a.storage.get('midnight.til.started'),'next-round');
 assert.ok(a.el('main').classList.contains('building-stage'));
 a.frame(1000);const empty=a.stageDraws().at(-1);assert.equal(empty.time,0);assert.equal(empty.effects.entrance.actor,0);assert.equal(empty.effects.entrance.props.chair.visible,false);
 a.frame(3000);const dressing=a.stageDraws().at(-1);assert.equal(dressing.effects.entrance.props.chair.visible,true);assert.equal(dressing.time,0);
 a.frame(30000);assert.equal(a.el('main').inert,false);assert.equal(a.el('header').inert,false);assert.equal(a.el('preparation').open,false);
 assert.equal(a.el('demo-panel').hidden,true);assert.equal(a.el('play').disabled,false);assert.equal(a.el('prompt').disabled,true);
 assert.equal(a.el('new-case').disabled,true);assert.equal(a.el('difficulty').disabled,true);
 a.el('play').click();assert.equal(a.el('demo-panel').hidden,false);assert.equal(a.el('demos').children.length,3);assert.equal(a.el('prompt').disabled,false);
});

test('in-place new round honors reduced motion without reopening preparation',async()=>{
 const a=await mount({finish:'exhausted',played:true,started:true,reduced:true});
 a.el('new-case').click();await settle();a.frame(1000);
 assert.equal(a.el('preparation').open,false);assert.equal(a.el('main').inert,false);assert.equal(a.el('header').inert,false);
 assert.equal(a.el('demo-panel').hidden,true);assert.equal(a.el('clock').textContent,'0.0s');assert.equal(a.el('play').disabled,false);
});
