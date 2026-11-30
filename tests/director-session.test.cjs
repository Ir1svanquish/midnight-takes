const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const D=require('../director-engine.js'),{CueTrip}=require('../ghost-flight.js'),code=fs.readFileSync(path.join(__dirname,'../director.js'),'utf8');
const Progress=require('../progress.js');let roundSequence=0;
const tick=()=>new Promise(r=>setImmediate(r)),defer=()=>{let resolve,reject;return {promise:new Promise((a,b)=>{resolve=a;reject=b}),resolve:v=>resolve(v),reject:e=>reject(e)}};
function mount(store=new Map(),visual={depart:async()=>{},returnTo:async()=>{},reset(){}},audio){
 const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{id,value:'',textContent:'',disabled:false,classList:{toggle(){},add(){}},setAttribute(name,value){this[name]=value},replaceChildren(){},append(){},addEventListener(n,f){this[n]=f}});return els.get(id)};
 let config,trip,read=async()=>({commands:[{op:'move',entity:'chair',dx:.1}]}),frames=[],events={};
 const localStorage={get length(){return store.size},key:i=>Array.from(store.keys())[i],getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const progress=Progress.create(()=>localStorage);
 vm.runInNewContext(code,{document:{getElementById:el,querySelector:el,createElement:el,fonts:{ready:Promise.resolve()}},MidnightAudio:audio,MidnightPreparation:{update(){}},MidnightDirector:D,MidnightStage:{composition(cv,state,time,old,progress,effects){frames.push({cv,state,old,progress,time,effects})},compositionGhostBounds(){},ready:Promise.resolve()},MidnightGhostFlight:{mount(o){config=o;trip=new CueTrip(visual,o.onState);return trip}},MidnightReadback:{status:async()=>({ready:true}),read:(...a)=>read(...a)},localStorage,MidnightProgress:progress,crypto:{getRandomValues:a=>{a[0]=123;a[1]=++roundSequence;return a}},performance,addEventListener:(name,handler)=>{events[name]=handler},matchMedia:()=>({matches:true}),requestAnimationFrame(){},setTimeout,clearTimeout});
 return {el,store,progress,frames,pagehide:()=>events.pagehide?.(),cancelTrip:()=>trip.cancel(),config:()=>config,setRead:f=>read=f,state:()=>JSON.parse(store.get('midnight.behind-scene.v7')||store.get('midnight.behind-scene.v6')||store.get('midnight.behind-scene.v5')),cue(s){el('prompt').value=s;el('prompt').input();return el('read-cue').onclick()}};
}
test('a finished scene records its final score locally and keeps the record in the next scene',async()=>{
 const a=mount();await tick();
 a.setRead(async()=>({commands:[{op:'move',entity:'chair',...a.state().target.chair}]}));
 await a.cue('Chair far left.');
 a.setRead(async()=>({unclear:true}));await a.cue('vague cue');
 const final=D.grade(a.state().current,a.state().target,a.state().history[0].cost,a.state().openingSimilarity).score;
 assert.ok(final>0);assert.equal(a.store.has('midnight.behind-scene.high-score.v1'),false);
 a.el('wrap').onclick();
 assert.equal(Number(a.store.get('midnight.behind-scene.high-score.v1')),final);
 assert.equal(a.el('best-score').textContent,a.el('score').textContent);
 assert.equal(a.el('new-reference').hidden,false);
 assert.equal(a.el('wrap').hidden,true);
 const b=mount(a.store);await tick();b.el('new-reference').onclick();
 assert.equal(b.el('score').textContent,'0');
 assert.equal(b.el('best-score').textContent,a.el('score').textContent);
 b.el('wrap').onclick();assert.equal(Number(b.store.get('midnight.behind-scene.high-score.v1')),final);
});
test('an older finished scene seeds the local best as soon as it is restored',async()=>{
 const a=mount();await tick();a.setRead(async()=>({commands:[{op:'move',entity:'chair',...a.state().target.chair}]}));
 await a.cue('Chair far left.');a.el('wrap').onclick();
 a.store.delete('midnight.behind-scene.high-score.v1');
 const b=mount(a.store);await tick();
 assert.equal(b.el('best-score').textContent,a.el('score').textContent);
 assert.ok(Number(b.store.get('midnight.behind-scene.high-score.v1'))>0);
});
test('director drafts survive a close and only distinct wrapped scenes count toward averages',async()=>{
 const a=mount();await tick();await a.cue('Move the chair.');
 a.el('prompt').value='Now the lamp.';a.el('prompt').input();
 assert.equal(a.progress.report().bts.rounds,0);
 const b=mount(a.store);await tick();
 assert.equal(b.el('prompt').value,'Now the lamp.');
 b.el('wrap').onclick();
 const first=b.progress.report().bts.averageScore;
 const c=mount(b.store);await tick();
 assert.equal(c.progress.report().bts.rounds,1);
 c.el('new-reference').onclick();assert.equal(c.el('prompt').value,'');
 c.el('wrap').onclick();
 assert.deepEqual(c.progress.report().bts,{rounds:2,averageScore:first/2,bestScore:first,averageDirections:.5});
});
test('forward-only rounds retain every direction across reload and allow a new scene only after wrap',async()=>{
 const store=new Map([['midnight.behind-scene.v3','old saved round']]),a=mount(store);await tick();
 assert.equal(a.el('undo').onclick,undefined);assert.equal(a.el('reset').onclick,undefined);
 for(let i=0;i<7;i++){a.setRead(async()=>({commands:[{op:'move',entity:'chair',x:i%2?.3:.7}]}));await a.cue('chair '+i)}
 const s=a.state();assert.equal(s.history.length,7);assert.equal(s.memory.length,3);assert.ok(s.history.every(h=>h.status==='applied'));
 a.el('new-reference').onclick();assert.deepEqual(a.state(),s);
 const b=mount(store);await tick();assert.deepEqual(b.state().history,s.history);assert.equal(b.state().reads,7);b.el('wrap').onclick();const final=b.state();await b.cue('chair left');assert.deepEqual(b.state(),final);
 const c=mount(store);await tick();assert.equal(c.el('read-cue').disabled,true);assert.equal(store.get('midnight.behind-scene.v3'),'old saved round');
 c.el('new-reference').onclick();assert.equal(c.state().history.length,0);assert.equal(c.state().wrapped,false);
 for(let i=0;i<a.frames.length;i+=2)assert.equal(a.frames[i].time,a.frames[i+1].time);
});

test('new rounds start at zero and existing rounds recover their own opening similarity',async()=>{
 const a=mount();await tick();const opening=a.state();
 assert.equal(a.el('score').textContent,'0');
 assert.equal(opening.openingSimilarity,D.grade(opening.current,opening.target).similarity);
 await a.cue('chair right');const legacy=a.state();
 delete legacy.scoring;delete legacy.openingSimilarity;
 legacy.openingScore=1672;legacy.history[0].score=2000;legacy.history[0].delta=328;
 const b=mount(new Map([['midnight.behind-scene.v7',JSON.stringify(legacy)]]));await tick();
 const result=b.state();assert.equal(result.openingSimilarity,opening.openingSimilarity);
 assert.deepEqual(result.current,legacy.current);assert.deepEqual(result.target,legacy.target);
 assert.equal(result.history[0].cost,legacy.history[0].cost);
 const score=D.grade(result.current,result.target,result.history[0].cost,result.openingSimilarity).score;
 assert.equal(result.history[0].score,score);assert.equal(result.history[0].delta,score);
 assert.equal(Number(b.el('score').textContent),score/10);
 b.el('wrap').onclick();b.el('new-reference').onclick();assert.equal(b.el('score').textContent,'0');
});

test('an applied direction shows its fee and similarity change even at zero score, and labels both comparison views',async()=>{
 const a=mount();await tick();
 const s=a.state(),rank=x=>D.grade(x,s.target,0,s.openingSimilarity).similarity;
 const ops=[0,1].map(x=>[{op:'move',entity:'chair',x}]);
 const distant=ops.find(commands=>rank(D.apply(s.current,commands,{seed:s.seed,imperfect:true}))<rank(s.current));
 assert.ok(distant);
 a.setRead(async()=>({commands:distant}));await a.cue('Move the chair all the way.');
 const entry=a.state().history[0];
 assert.equal(a.el('score').textContent,'0');
 assert.equal(a.el('delta-quality').textContent,entry.quality.toFixed(1)+' pp');
 assert.equal(a.el('delta-fee').textContent,(entry.cost/10).toString()+' pts');
 assert.equal(a.el('delta-net').textContent,'0 pts');
 a.el('before').onclick();assert.equal(a.el('working')['aria-label'],'Previous arrangement on the working stage');
 assert.equal(a.el('similarity-label').textContent,'Previous similarity');
 assert.equal(a.el('similarity').textContent,rank(s.current).toFixed(1)+'%');
 assert.equal(a.el('delta').hidden,true);
 await a.cue('A new draft');
 assert.equal(a.el('read-cue').disabled,true);assert.equal(a.el('wrap').disabled,true);
 assert.equal(a.state().history.length,1);
 assert.equal(a.el('working')['aria-label'],'Previous arrangement on the working stage');
 a.el('before').onclick();assert.equal(a.el('working')['aria-label'],'Current arrangement on the working stage');
 assert.equal(a.el('similarity').textContent,rank(a.state().current).toFixed(1)+'%');
 assert.equal(a.el('read-cue').disabled,false);assert.equal(a.el('wrap').disabled,false);
});

test('depth rendering upgrade preserves the actual old pictures and already paid directions',async()=>{
 const a=mount();await tick();await a.cue('chair a little forward');const saved=a.state();
 saved.grading='shallow-rug-v5';const raw=JSON.stringify(saved),b=mount(new Map([['midnight.behind-scene.v7',raw]]));await tick();
 const reloaded=b.state();
 for(const key of ['seed','target','current','memory','prior','reads','takes','words','spent'])assert.deepEqual(reloaded[key],saved[key],key);
 assert.equal(reloaded.grading,'close-match-v7');
 assert.deepEqual(reloaded.history.map(h=>[h.cue,h.cost,h.status]),saved.history.map(h=>[h.cue,h.cost,h.status]));
 assert.equal(reloaded.history[0].earlierScoring,true);
 assert.equal(Number(b.el('score').textContent.replaceAll(',','')),D.grade(saved.current,saved.target,saved.history[0].cost,saved.openingSimilarity).score/10);
});
test('a saved round regrades the opening and each recorded change with the new tolerance',async()=>{
 const a=mount();await tick();
 a.setRead(async()=>({commands:[{op:'light',dx:.04},{op:'dress',entity:'rug',dwidth:.08}]}));
 await a.cue('Light right, rug wider');
 a.setRead(async()=>({unclear:true}));
 await a.cue('vague');
 const saved=a.state();
 saved.grading='stage-depth-v6';
 saved.openingSimilarity=1;
 saved.history.forEach(h=>{h.similarity=2;h.score=3;h.delta=4});
 const b=mount(new Map([['midnight.behind-scene.v7',JSON.stringify(saved)]]));await tick();
 const result=b.state(),[move,unclear]=result.history;
 const opening=D.grade(move.before,result.target).similarity;
 const updated=D.grade(move.after,result.target,move.cost,opening);
 assert.equal(result.openingSimilarity,opening);
 assert.deepEqual(result.current,saved.current);
 assert.equal(result.reads,1);
 assert.equal(move.cost,saved.history[0].cost);
 assert.equal(move.similarity,updated.similarity);
 assert.equal(move.score,updated.score);
 assert.equal(move.delta,updated.score);
 assert.equal(unclear.similarity,updated.similarity);
 assert.equal(unclear.score,updated.score);
 assert.equal(unclear.cost,0);
 assert.equal(Number(b.el('score').textContent.replaceAll(',','')),updated.score/10);
});
test('unaccepted replies and pre-execution cancellation are free',async()=>{
 const a=mount(new Map(),{depart:async()=>{},finishReading:signal=>new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true})),returnTo:async()=>{},reset(){}});await tick();
 const task=a.cue('chair right');await tick();assert.equal(a.state().reads,0);assert.equal(a.state().words,0);a.el('cancel').onclick();await task;assert.equal(a.state().takes,0);assert.equal(a.state().history[0].cost,0);
});
test('unclear, invalid and invisible edits never spend points or raise the next price',async()=>{
 const a=mount();await tick();const original=a.state().current,baseline=a.el('score').textContent;
 for(const reply of [{unclear:true,reason:'light-controls'},{unclear:true,reason:'pumpkin-ambiguous'},{commands:[{op:'light',intensity:.4}]},{commands:[{op:'move',entity:'chair',dx:.00001}]}]){a.setRead(async()=>reply);await a.cue('make the light a little dimmer');assert.equal(a.state().words,0);assert.equal(a.state().reads,0);assert.equal(a.el('score').textContent,baseline)}
 assert.deepEqual(a.state().current,original);assert.deepEqual(a.state().history.map(h=>h.cost),[0,0,0,0]);assert.equal(a.state().history.at(-1).status,'unchanged');
});
test('stale replies after cancellation and failed requests never charge or apply changes',async()=>{
 const reply=defer(),a=mount();await tick();a.setRead(()=>reply.promise);const task=a.cue('chair right');await tick();a.el('cancel').onclick();reply.resolve({commands:[{op:'move',entity:'chair',dx:.1}]});await task;
 assert.equal(a.state().reads,0);assert.equal(a.state().takes,0);a.setRead(async()=>{throw Error('offline')});await a.cue('chair right');assert.equal(a.state().reads,0);
 assert.equal(a.state().history.length,2);assert.equal(a.state().history[0].status,'cancelled');assert.equal(a.state().history[1].status,'failed');
});
test('cancelling a later direction reports its own zero cost rather than an earlier change',async()=>{
 const a=mount();await tick();await a.cue('chair right');assert.ok(a.state().last.cost>0);
 const reply=defer();a.setRead(()=>reply.promise);const task=a.cue('chair left');await tick();a.el('cancel').onclick();await task;
 assert.equal(a.state().last.delta,0);assert.equal(a.state().last.cost,0);
});
test('reloading during a request summarizes the interrupted direction rather than the previous result',async()=>{
 const a=mount();await tick();await a.cue('chair right');const reply=defer();a.setRead(()=>reply.promise);
 const task=a.cue('chair left');await tick();const b=mount(new Map(a.store));await tick();
 a.el('cancel').onclick();await task;
 assert.equal(b.state().history.at(-1).status,'interrupted');assert.equal(b.state().last.delta,0);assert.equal(b.state().last.cost,0);
});
test('character-priced saves migrate their full journal without restarting the round',async()=>{
 const a=mount();await tick();await a.cue('chair right');const saved=a.state();saved.scoreUnit='characters';delete saved.words;saved.history[0].cost=20.5;
 const store=new Map([['midnight.behind-scene.v4',JSON.stringify(saved)]]),b=mount(store);await tick();
 assert.deepEqual(b.state().current,saved.current);assert.equal(b.state().seed,saved.seed);assert.equal(b.state().words,2);assert.equal(b.state().history[0].cost,56);assert.equal(b.state().history[0].score,D.score(saved.history[0].similarity,56,saved.openingSimilarity));assert.equal(b.state().scoreUnit,'words');
});
test('v4 light migration keeps the actual old target, progress, costs and full journal',async()=>{
 const fixture=require('./fixtures/director-v4.json'),raw=JSON.stringify(fixture.save),store=new Map([['midnight.behind-scene.v4',raw]]),a=mount(store);await tick();
 assert.deepEqual(a.state().current,D.upgradeState(fixture.save.current));assert.deepEqual(a.state().target,D.upgradeState(fixture.target));
 assert.equal(a.state().history.length,fixture.save.history.length);assert.equal(a.state().history[0].cue,fixture.save.history[0].cue);assert.equal(a.state().history[0].cost,56);assert.equal(a.state().words,2);assert.equal(a.state().takes,1);assert.equal(store.get('midnight.behind-scene.v4'),raw);
 assert.equal(a.config().sourceCanvas().id,'working');assert.equal(a.config().destinationCanvas().id,'working');
 await a.cue('chair right');assert.equal(a.config().sourceCanvas().id,'working');
 for(const f of a.frames)if(f.cv.id==='reference')assert.equal(f.effects.ghostOpacity,0);
});
test('accepted visible change commits and charges once before its visual playback; no free cancel preview',async()=>{
 const held=defer(),a=mount(new Map(),{depart:async()=>{},perform:()=>held.promise,returnTo:async()=>{},reset(){}});await tick();const before=a.state().current;
 const task=a.cue('chair right');await tick();assert.notDeepEqual(a.state().current,before);assert.equal(a.state().takes,1);assert.equal(a.state().history.at(-1).cost,56);assert.equal(a.el('cancel').hidden,true);
 a.el('cancel').onclick();held.resolve();await task;assert.equal(a.state().takes,1);assert.equal(a.state().reads,1);assert.equal(a.state().history.at(-1).status,'applied');
});
for(const phase of ['working','returning'])test('pagehide during '+phase+' retains exactly one accepted change and clears animation',async()=>{
 const held=defer(),visual={depart:async()=>{},perform:async()=>{},returnTo:async()=>{},reset(){}};
 visual[phase==='working'?'perform':'returnTo']=()=>held.promise;
 let chairMoving;const a=mount(new Map(),visual,{setChairMoving:value=>chairMoving=value});await tick();const task=a.cue('chair right');await tick();const accepted=a.state().current;
 a.config().onWorkProgress(0);assert.equal(chairMoving,false);
 a.config().onWorkProgress(.2);a.config().onWorkProgress(.92);assert.equal(chairMoving,true);
 a.config().onWorkProgress(1);assert.equal(chairMoving,false);
 a.config().onWorkProgress(.6);a.pagehide();assert.equal(chairMoving,false);held.resolve();await task;
 assert.deepEqual(a.state().current,accepted);assert.equal(a.state().takes,1);assert.equal(a.state().reads,1);assert.equal(a.state().history.at(-1).status,'applied');
 const frame=a.frames.at(-1);assert.deepEqual(JSON.parse(JSON.stringify(frame.state)),accepted);assert.equal(frame.old,null);assert.equal(a.el('working-label').textContent,'Your set');
});
test('external trip cancellation cleans animation but cannot undo a charged change',async()=>{
 const held=defer(),a=mount(new Map(),{depart:async()=>{},perform:()=>held.promise,returnTo:async()=>{},reset(){}});await tick();
 const task=a.cue('chair right');await tick();const accepted=a.state().current;a.cancelTrip();held.resolve();await task;
 assert.deepEqual(a.state().current,accepted);assert.equal(a.state().history.at(-1).status,'applied');assert.equal(a.frames.at(-1).old,null);
});
test('v5 refund migration preserves picture and journal while removing every unperformed charge',async()=>{
 const a=mount();await tick();await a.cue('chair right');const saved=a.state();delete saved.pricing;
 saved.history.push({cue:'make the light a little dimmer',status:'unclear',reply:'Could not place it.',delta:-27,quality:0,cost:27,similarity:saved.history[0].similarity,score:0});saved.reads++;saved.words+=6;
 const raw=JSON.stringify(saved),store=new Map([['midnight.behind-scene.v5',raw]]),b=mount(store);await tick();
 assert.deepEqual(b.state().current,saved.current);assert.deepEqual(b.state().target,saved.target);assert.equal(b.state().history.length,2);assert.equal(b.state().history[1].cost,0);assert.equal(b.state().history[1].delta,0);assert.equal(b.state().words,2);assert.equal(b.state().reads,1);assert.equal(store.get('midnight.behind-scene.v5'),raw);
 const c=mount(store);await tick();assert.deepEqual(c.state(),b.state());
});

test('v6 atmosphere save retains its round and journal while old dressing is retired',async()=>{
 const a=mount();await tick();await a.cue('chair right');const saved=a.state();
 function old(s){const out=structuredClone(s);out.rug={width:.6,skew:.7};out.banner={sag:.8,wear:.4};out.fog={density:.7,height:.9};return out}
 saved.current=old(saved.current);saved.target=old(saved.target);saved.prior=old(saved.prior);saved.memory=saved.memory.map(m=>({...m,before:old(m.before),after:old(m.after)}));
 const raw=JSON.stringify(saved),store=new Map([['midnight.behind-scene.v6',raw]]),b=mount(store);await tick();
 assert.equal(b.state().seed,saved.seed);assert.deepEqual(b.state().current,D.upgradeState(saved.current));assert.deepEqual(b.state().target,D.upgradeState(saved.target));assert.equal(b.state().history.length,1);assert.equal(b.state().words,saved.words);assert.equal(b.state().takes,1);assert.equal(store.get('midnight.behind-scene.v6'),raw);
 assert.ok(D.validState(b.state().memory[0].before));assert.equal('fog' in b.state().memory[0].before,false);
});

test('higher future fees preserve paid historical costs across reload and charge the displayed next price once',async()=>{
 const a=mount();await tick();await a.cue('chair right');const saved=a.state();
 saved.pricing='refinement-v1';saved.history[0].cost=22;
 const store=new Map([['midnight.behind-scene.v7',JSON.stringify(saved)]]),b=mount(store);await tick();
 assert.equal(b.state().history[0].cost,22,'do not retroactively raise an already paid fee');
 const expected=()=>{const s=b.state();return D.grade(s.current,s.target,s.history.reduce((sum,h)=>sum+h.cost,0),s.openingSimilarity).score/10};
 assert.equal(Number(b.el('score').textContent.replaceAll(',','')),expected());
 const nextCost=D.cueCost(2,1);await b.cue('chair right');
 assert.equal(b.state().history[1].cost,nextCost);assert.equal(Number(b.el('score').textContent.replaceAll(',','')),expected());
 const c=mount(store);await tick();assert.equal(c.el('score').textContent,b.el('score').textContent);assert.deepEqual(c.state().history.map(h=>h.cost),[22,nextCost]);
});

test('ten applied directions lock the round; refused replies are free and do not consume its limit',async()=>{
 const a=mount();await tick();
 for(let n=0;n<9;n++){
  a.setRead(async()=>({commands:[{op:'move',entity:'chair',x:n%2?.3:.7}]}));await a.cue('place chair');
 }
 a.setRead(async()=>({unclear:true,reason:'unsupported'}));await a.cue('change the costume');
 assert.equal(a.state().takes,9);assert.equal(a.state().wrapped,false);assert.equal(a.state().history.at(-1).cost,0);
 a.setRead(async()=>({commands:[{op:'move',entity:'chair',x:.3}]}));await a.cue('chair left');
 assert.equal(a.state().takes,10);assert.equal(a.state().wrapped,true);assert.equal(a.el('read-cue').disabled,true);
 const after=a.state();await a.cue('chair right');assert.deepEqual(a.state(),after);
 const b=mount(a.store);await tick();assert.equal(b.el('read-cue').disabled,true);assert.equal(b.state().history.length,11);
 b.el('new-reference').onclick();assert.equal(b.state().takes,0);assert.equal(b.state().wrapped,false);
});

test('tiered fees preview accurately, restart per cue and retain old paid fees through reload',async()=>{
 const a=mount();await tick();
 // This pricing fixture must stay away from an edge, where a further move is free.
 a.setRead(async()=>({commands:[{op:'move',entity:'chair',x:.2}]}));
 await a.cue('chair left');const old=a.state();old.pricing='tiered-words-v3';old.history[0].cost=28;
 const b=mount(new Map([['midnight.behind-scene.v7',JSON.stringify(old)]]));await tick();
 const long='Move the chair a little farther right and leave every other thing exactly where it is for this next small direction';
 assert.equal(D.countWords(long),21);
 b.el('prompt').value=long;b.el('prompt').input();assert.equal(b.el('cue-cost').textContent,'If applied: 13.6 pts');
 await b.cue(long);await b.cue('chair right');
 assert.deepEqual(b.state().history.map(h=>h.cost),[28,136,88]);
 const c=mount(b.store);await tick();assert.deepEqual(c.state().history.map(h=>h.cost),[28,136,88]);
 assert.equal(Number(c.el('score').textContent.replaceAll(',','')),D.grade(c.state().current,c.state().target,252,c.state().openingSimilarity).score/10);
});

test('late-round pricing preserves a six-turn old save and charges the new seventh fee once',async()=>{
 const a=mount();await tick();
 for(let n=0;n<6;n++){a.setRead(async()=>({commands:[{op:'move',entity:'chair',x:n%2?.3:.7}]}));await a.cue('chair right')}
 const saved=a.state();saved.pricing='double-penalty-v4';const paid=saved.history.map(h=>h.cost);
 const b=mount(new Map([['midnight.behind-scene.v7',JSON.stringify(saved)]]));await tick();
 assert.deepEqual(b.state().history.map(h=>h.cost),paid);
 b.setRead(async()=>({unclear:true}));await b.cue('move it somehow');
 assert.equal(b.state().reads,6);assert.equal(b.state().history.at(-1).cost,0);
 b.setRead(async()=>({commands:[{op:'move',entity:'chair',x:.8}]}));await b.cue('chair right');
 assert.equal(b.state().history.at(-1).cost,176);
 const c=mount(b.store);await tick();assert.deepEqual(c.state().history,b.state().history);
 assert.deepEqual(c.state().target,saved.target);assert.equal(c.state().reads,7);
});
