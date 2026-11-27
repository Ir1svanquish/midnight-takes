/* A contract is public; its seeded witness takes make policy differences observable. */
(() => {
  const base = globalThis.MidnightEngine || require('./engine.js');
  const policies = () => globalThis.MidnightPolicy || require('./cue-policy.js');
  const colors = ['none','red','blue','gold'];
  const counts={studio:36,lost:32};
  const props=['locket','key','umbrella','music box','pocket watch'];
  const marks=['crescent','star','thorn','comet','crown'];
  function shuffle(deck,rng){
    for(let i=deck.length-1;i>0;i--){
      const j=rng.int(0,i);[deck[i],deck[j]]=[deck[j],deck[i]];
    }
    return deck;
  }
  function contract(scene, seed) {
    const key=seed>>>0;
    if(scene==='studio'){
      const id=key%counts.studio;
      const on=(id<18?['exit','bell']:['first','last'])[id%2];
      const delay=Math.floor(id/2)%3;
      const only=['all','amber','mint'][Math.floor(id/6)%3];
      const cue={exit:'the actor exits',bell:'the bell rings',first:'the first signal (bell or exit)',last:'both signals have happened (bell and exit)'}[on];
      const window=delay===0?'within half a second after '+cue:delay+' to '+(delay+.5)+' seconds after '+cue;
      const filter=only==='all'?'Shoot every lamp colour.':'Move only on '+only+' takes; on the other colour, keep the chair still.';
      return {id,policy:{on,delay,only},brief:'Move the chair '+window+'. '+filter};
    }
    if(scene!=='lost')throw Error('Unknown scene');
    const id=key%counts.lost, mode=id%4, single=id<16?'give':'verify', holdColor=colors[Math.floor(id/4)%4];
    const duplicate=['give','hold','verify','verify'][mode], unresolved=['give','hold','hold','verify'][mode];
    const notes=['For matching tickets, release to the first claimant, even without a mark.',
      'Keep all duplicate-ticket props at the desk, even if the mark matches.',
      'For duplicate tickets, check the mark. Keep the prop if the claim is still unclear.',
      'Inspect the mark on every duplicate, even an unreadable one. Release only on a match.'];
    return {id,policy:{single,duplicate,unresolved,holdColor},
      brief:(single==='give'?'Release unique tickets. ':'Inspect the mark even on a unique ticket. ')+notes[mode]+' '+(holdColor==='none'?'All ticket colours follow this rule.':'Override: hold every '+holdColor+' ticket.')};
  }
  function drawReel(scene,entropy,seen,last){
    const count=counts[scene];
    if(seen.size===count)seen.clear();
    const pool=Array.from({length:count},(_,i)=>i).filter(id=>!seen.has(id)&&id!==last);
    const id=pool[(entropy>>>0)%pool.length];
    seen.add(id);
    const seed=Math.floor((entropy>>>0)/count)*count+id;
    return seed<=0xffffffff?seed:id;
  }
  function nextSeed(scene,oldSeed,draw){
    let seed=draw>>>0;
    while(contract(scene,seed).id===contract(scene,oldSeed).id)seed=(seed+1)>>>0;
    return seed;
  }
  function judge(scene,text,seed,rule){
    if(typeof text!=='string'||!text.trim()||Array.from(text).length>100||!policies().validPolicy(scene,rule))throw Error('Invalid cue or decision');
    const target=contract(scene,seed).policy;
    const takes=film(scene,seed,rule,target,false,.5);
    const passed=takes.filter(t=>t.ok).length;
    return {valid:true,interpretation:policies().describePolicy(scene,rule),passed,score:passed?100*passed+100-Array.from(text).length:0,takes};
  }
  function film(scene,seed,rule,target,isPremiere,window){
    // Avalanche adjacent reel numbers before drawing the first few cards.
    const mixed=Math.imul(seed^(seed>>>16),0x21f0aaad);
    const spread=Math.imul(mixed^(mixed>>>15),0x735a2d97);
    const rng=new base.SeededRNG((spread^(spread>>>15))>>>0);
    let takes;
    if(scene==='studio'){
      const cast=new base.StudioScene(seed);
      // Rehearsal records are tenths of a second. New cast members also use
      // disjoint timing bands, so even a coincidental seed cannot repeat one.
      const exits=isPremiere?[1.6+rng.float(0,.3),3.2+rng.float(0,.35),4.4+rng.float(0,.35)].map(t=>+t.toFixed(1)):cast.exitTimes;
      if(isPremiere)shuffle(exits,rng);
      const extra=[rng.int(0,1)?'amber':'mint',!!rng.int(0,1)];
      const swap=!!rng.int(0,1);
      const cues=shuffle(isPremiere?[['amber',swap],['mint',!swap],extra]:
        [['amber',true],['amber',false],['mint',true],['mint',false],extra],rng);
      const lots=shuffle([0,1,2,3,4],rng);
      takes=exits.map((exitAt,i)=>{
        const [lamp,early]=cues[i];
        const bellAt=Number((early?Math.max(.1,exitAt-rng.float(.8,2.5)):exitAt+rng.float(2.8,4.4)).toFixed(1));
        const signals={start:0,exit:exitAt,bell:bellAt,first:Math.min(bellAt,exitAt),last:Math.max(bellAt,exitAt)};
        function fire(policy){if(policy.on==='never'||(policy.only!=='all'&&policy.only!==lamp))return null;
          const delay=policy.delay==='random'?lots[i]:policy.delay;
          return Number((signals[policy.on]+delay).toFixed(3));}
        const pushAt=fire(rule), want=fire(target);
        const ok=want===null?pushAt===null:pushAt!==null&&pushAt>=want&&pushAt<=want+window;
        const reason=(ok?'Clean take. ':'Missed cue. ')+lamp[0].toUpperCase()+lamp.slice(1)+' lamp. Exit '+exitAt+'s, bell '+bellAt+'s. '+
          (pushAt===null?'Chair stayed still.':'Chair moved at '+pushAt+'s.')+
          (ok?'':want===null?' It had to stay still.':' Required window '+want.toFixed(1)+'–'+(want+window).toFixed(1)+'s.');
        return {ok,lamp,exitAt,bellAt,pushAt,expectedAt:want,drawnDelay:lots[i],reason,exitLeft:!!rng.int(0,1),scarf:rng.int(0,2)};
      });
    }else{
      const usable=colors.slice(1).filter(c=>c!==target.holdColor);
      const samples=isPremiere?
        [['single',target.holdColor==='none'?usable[rng.int(0,2)]:target.holdColor],['duplicate',usable[rng.int(0,usable.length-1)]],['unresolved',usable[rng.int(0,usable.length-1)]]]:
        [['single','red'],['single','blue'],['single','gold'],['duplicate',usable[rng.int(0,usable.length-1)]],['unresolved',usable[rng.int(0,usable.length-1)]]];
      shuffle(samples,rng);
      const items=shuffle([...props],rng);
      const names={give:'release by ticket',verify:'check the mark and attempt release',hold:'keep at the desk'};
      takes=samples.map(([kind,color],i)=>{
        const pick=p=>p.holdColor===color?'hold':p[kind];
        const action=pick(rule),expected=pick(target),ok=action===expected;
        const ticketId=(isPremiere?1200:100)+rng.int(0,790)+i;
        const mark=kind==='unresolved'?'unreadable':marks[rng.int(0,marks.length-1)];
        const evidence=kind==='single'?'sole claimant':'matching tickets, mark '+mark;
        const item=items[i];
        return {kind,color,mark,ticketId,item,action,expected,ok,scarf:rng.int(0,2),reason:(ok?'Clean take. ':'Wrong handoff. ')+item+', '+color+' ticket #'+ticketId+', '+evidence+'. Crew: '+names[action]+'.'+(ok?'':' Required: '+names[expected]+'.')};
      });
    }
    return takes;
  }
  function premiere(scene,text,seed,rule,offline=false){
    if(!text?.trim()||Array.from(text).length>100||!policies().validPolicy(scene,rule))throw Error('Invalid final cut');
    const target=offline?(scene==='studio'?{on:'exit',delay:0,only:'all'}:{single:'give',duplicate:'verify',unresolved:'hold',holdColor:'none'}):contract(scene,seed).policy;
    const takes=film(scene,(seed^0x5c11e)>>>0,rule,target,true,offline?1:.5);
    return {takes,passed:takes.filter(t=>t.ok).length};
  }
  function markCall(scene,take,choice){
    const actual=scene==='studio'?(take.pushAt===null?'still':take.pushAt<take.exitAt?'in':'out'):take.action;
    return choice===actual;
  }
  function decisionFrame(scene,t){
    if(scene==='lost')return t.action==='verify'?1.65:2.45;
    // A stationary chair can miss a cue too. Show the end of its required window.
    return (t.pushAt??((t.expectedAt??Math.max(t.exitAt,t.bellAt||0))+.5))+.22;
  }
  function compareTakes(before,after){
    const statuses=after.map((take,i)=>{
      if(before[i].ok===take.ok)return take.ok?'still clean':'still missed';
      return take.ok?'fixed':'new miss';
    });
    const fixed=statuses.filter(status=>status==='fixed').length;
    const broken=statuses.filter(status=>status==='new miss').length;
    const priority=['new miss','fixed','still missed','still clean'];
    const focus=statuses.indexOf(priority.find(status=>statuses.includes(status)));
    return {statuses,fixed,broken,focus};
  }
  globalThis.MidnightReels={contract,nextSeed,drawReel,judge,premiere,markCall,decisionFrame,compareTakes};
  if(typeof module!=='undefined')module.exports=globalThis.MidnightReels;
})();
