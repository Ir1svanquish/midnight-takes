/* Private scenery rules. Only the public demonstration films leave the server. */
(function(root){
 'use strict';
 const D=typeof module==='object'?require('./director-engine.js'):root.MidnightDirector;
 const pushTime=1.4,limit=6;
 const pacing={first:{opening:7,focused:3},standard:{opening:52,focused:2},twisted:{opening:0,focused:1}};
 const colors={amber:'#ffb04e',coral:'#ff7963',ice:'#76b9ff',mint:'#72efcd'};
 const lightTemperature=color=>['amber','coral'].includes(color)?'warm':'cool';
 const rugSpans=[1.5,2,2.5,3,3.5,4,4.5,5];
 const rugThresholds=[2,3,4];
 const halfRugSpans=rugSpans.filter(span=>!Number.isInteger(span));
 const rugSpansFor=c=>c.halfRugs?halfRugSpans:rugSpans;
 const pumpkinPairs={largeVsMedium:['largePumpkin','mediumPumpkin'],largeVsSmall:['largePumpkin','smallPumpkin'],mediumVsSmall:['mediumPumpkin','smallPumpkin']};
 const pumpkinDepths=D.propIds.map(id=>id+'Depth'),pumpkinOrders=Object.keys(pumpkinPairs);
 const fields={lightTemperature:['warm','cool'],lightColor:Object.keys(colors),lightSide:['left','right'],exitDirection:['left','right'],actorDepth:['front','back'],largePumpkinDepth:['front','back'],mediumPumpkinDepth:['front','back'],smallPumpkinDepth:['front','back'],largeAheadOfSmall:[true,false]};
 for(const field of pumpkinOrders)fields[field]=['left','right'];
 const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 function validExpression(e,depth=0){
  if(depth>4)return false;if(typeof e==='boolean')return true;
  if(exact(e,['field','is']))return Object.hasOwn(fields,e.field)&&fields[e.field].includes(e.is);
  if(exact(e,['field','op','value']))return e.field==='rugLength'&&['gt','gte','lt','lte','eq'].includes(e.op)&&Number.isFinite(e.value)&&e.value>=.5&&e.value<=8;
  if(exact(e,['not']))return validExpression(e.not,depth+1);
  for(const op of ['all','any'])if(exact(e,[op]))return Array.isArray(e[op])&&e[op].length>=2&&e[op].length<=3&&e[op].every(x=>validExpression(x,depth+1));
  return false;
 }
 function validPolicy(p){return exact(p,['rules'])&&Array.isArray(p.rules)&&p.rules.length<=4&&p.rules.every(r=>(exact(r,['when'])||exact(r,['when','phase'])&&['before','after'].includes(r.phase))&&validExpression(r.when))}
 function conditionsOf(e,kind){return e[kind]?e[kind].flatMap(term=>conditionsOf(term,kind)):[e]}
 function expressionKey(e,spans){
  if(typeof e==='boolean')return String(e);
  if(e.field==='rugLength')return 'rug:'+spans.map(span=>Number(evaluate(e,{rugLength:span}))).join('');
  if(e.field)return JSON.stringify([e.field,e.is]);
  if(e.not!==undefined)return 'not('+expressionKey(e.not,spans)+')';
  const kind=e.all?'all':'any';
  const terms=conditionsOf(e,kind).map(term=>expressionKey(term,spans));
  return kind+'('+[...new Set(terms)].sort().join(',')+')';
 }
 function hypothesisKey(p,temporal,halfRugs=false){
  const rules=p.rules.map(r=>JSON.stringify([temporal?(r.phase??'before'):'push',expressionKey(r.when,rugSpansFor({halfRugs}))]));
  return JSON.stringify([...new Set(rules)].sort());
 }
 function equivalentHypotheses(first,second,temporal,halfRugs){
  if(hypothesisKey(first,temporal,halfRugs)===hypothesisKey(second,temporal,halfRugs))return true;
  const groups=new Set([...first.rules,...second.rules].flatMap(rule=>atoms(rule.when).map(atom=>conditionGroup(atom.field))));
  const domains=Array.from(groups,group=>conditionValues(group,halfRugs));
  const outcome=(policy,facts)=>{
   let after=false;
   for(const rule of policy.rules){
    if(!evaluate(rule.when,facts))continue;
    if(!temporal||rule.phase!=='after')return 'push';
    after=true;
   }
   return after?'after':'still';
  };
  // Compare all supported values of the clues used by either rule, including linked clues.
  const facts={};
  function agree(index){
   if(index===domains.length)return outcome(first,facts)===outcome(second,facts);
   return domains[index].every(values=>{
    Object.assign(facts,values);
    return agree(index+1);
   });
  }
  return agree(0);
 }
 function facts(t){
  const s=t.set,lightColor=Object.entries(colors).sort((a,b)=>distance(a[1],s.light.color)-distance(b[1],s.light.color))[0][0];
  const values={lightColor,lightTemperature:lightTemperature(lightColor),lightSide:s.light.x<.5?'left':'right',rugLength:s.rug.span,exitDirection:t.departure?.direction,actorDepth:s.pumpkin.y>.5?'front':'back',largePumpkinDepth:s.largePumpkin.y>.5?'front':'back',mediumPumpkinDepth:s.mediumPumpkin.y>.5?'front':'back',smallPumpkinDepth:s.smallPumpkin.y>.5?'front':'back',largeAheadOfSmall:s.largePumpkin.y>s.smallPumpkin.y};
  for(const field of pumpkinOrders){const [a,b]=pumpkinPairs[field];values[field]=s[a].x<s[b].x?'left':s[a].x>s[b].x?'right':null}
  return values;
 }
 function distance(a,b){return [1,3,5].reduce((n,i)=>n+(parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16))**2,0)}
 function evaluate(e,f){
  if(typeof e==='boolean')return e;
  if(Object.hasOwn(e,'field')){const v=f[e.field];if(Object.hasOwn(e,'is'))return v===e.is;return e.op==='gt'?v>e.value:e.op==='gte'?v>=e.value:e.op==='lt'?v<e.value:e.op==='lte'?v<=e.value:Math.abs(v-e.value)<1e-8}
  if(e.not!==undefined)return !evaluate(e.not,f);return e.all?e.all.every(x=>evaluate(x,f)):e.any.some(x=>evaluate(x,f));
 }
 function fire(p,t){
  if(!validPolicy(p))throw Error('Invalid scenery rule.');const f=facts(t),timeline=D.inductionTimeline(t);
  const times=p.rules.filter(r=>evaluate(r.when,f)).map(r=>r.phase==='after'?timeline.afterAt:t.temporal||r.phase==='before'?timeline.beforeAt:pushTime);
  return times.length?Math.min(...times):null;
 }
 const matches=(actual,wanted,t)=>t?(t.temporal?D.inductionPhase(t,actual)===D.inductionPhase(t,wanted):(actual!==null)===(wanted!==null)):actual===wanted;
 const judgesTiming=c=>c.demos[0]?.temporal===true;
 const fingerprint=t=>JSON.stringify([t.set,t.departure]);
 function rng(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
 const pick=(list,random)=>list[Math.floor(random()*list.length)];
 function shuffle(a,random){for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 const eq=(field,is)=>({field,is}),not=x=>({not:x}),and=(...all)=>({all}),or=(...any)=>({any}),policy=(when,phase)=>({rules:[{when,...(phase?{phase}:{})}]});
 const colorNames=new Map(Object.entries({
  amber:['amber','orange','orangey','orangish','orange-ish','gold','golden','goldish','golden yellow','yellow','yellowish','yellow-ish','yellow-orange','yellow orange'],
  coral:['coral','red','reddish','red-ish','pink','pinkish','pink-ish','rosy','salmon','salmon pink','red-orange','red orange','peach','peachy'],
  ice:['ice','blue','bluish','blueish','blue-ish','ice blue','icy blue','icy','pale blue','light blue','sky blue'],
  mint:['mint','minty','green','greenish','green-ish','mint green','teal','turquoise','aqua','seafoam','sea foam','cyan-green','blue-green','blue green'],
  warm:['warm','warmish','warm-ish','warmer','sunset'],
  cool:['cool','coolish','cool-ish','cooler','cold','coldish','cold-ish','colder']
 }).flatMap(([color,aliases])=>aliases.map(alias=>[alias,color])));
 const colorTerms=[...colorNames.keys()].sort((a,b)=>b.length-a.length).map(alias=>alias.replaceAll(' ',String.raw`\s+`)).join('|');
 const approximation=String.raw`(?:(?:a\s+(?:bit|little|hint|touch)(?:\s+of)?|kind\s+of|sort\s+of|kinda|slightly|somewhat|rather|fairly|pretty|mostly|quite|very)\s+)*`;
 const colorDescription=String.raw`${approximation}(${colorTerms})(?:[- ](?:colou?red|toned|hued|looking))?`;
 const lightNoun='lights?|lighting|glow';
 const colorAfterLight=new RegExp(String.raw`\b(${lightNoun})\s+(?:is|are|looks?|seems?|appears?|feels?|leans?(?:\s+towards?)?)\s+(not\s+)?${colorDescription}\b`,'gi');
 const lightWithTint=new RegExp(String.raw`\b(${lightNoun})\s+(?:has|gives(?:\s+off)?)\s+(?:a\s+)?${colorDescription}\s+(?:tint|hue|cast|tone|glow)\b`,'gi');
 const colorBeforeLight=new RegExp(String.raw`\b${colorDescription}(?=\s+(?:stage\s+)?(?:${lightNoun})\b)`,'gi');
 const wholeColorDescription=new RegExp('^'+colorDescription+'$','i');
 const canonicalColor=alias=>colorNames.get(alias.toLowerCase().replace(/\s+/g,' '));
 function normalizeLightCue(cue){
  const lightIs=noun=>noun+(noun.toLowerCase()==='lights'?' are ':' is ');
  return cue.replace(colorAfterLight,(_,noun,negative,alias)=>lightIs(noun)+(negative??'')+canonicalColor(alias))
   .replace(lightWithTint,(_,noun,alias)=>lightIs(noun)+canonicalColor(alias))
   .replace(colorBeforeLight,(_,alias)=>canonicalColor(alias));
 }
 const actorAlias=/\b(?:pumpkin(?:[- ]headed)? (?:guy|performer|character)|hatted performer|(?:guy|man|performer) in the (?:witch['’]s )?hat)\b/gi;
 const sizeAliases={
  large:['large','largest','big','biggest'],medium:['medium','medium-size','medium-sized','medium sized','midsize','mid-size','mid-sized','middle-sized'],small:['small','smallest','little','tiny']
 };
 const pumpkinSizes=new Map(Object.entries(sizeAliases).flatMap(([size,names])=>names.map(name=>[name,size])));
 const sizeWords=[...pumpkinSizes.keys()].sort((a,b)=>b.length-a.length).join('|');
 const floorPumpkin=new RegExp(String.raw`\b(${sizeWords})\s+(?:(?:floor|decorative)\s+)?(?:pumpkin(?!\s+(?:actor|man|person|guy|performer)\b)|gourd(?:\s+ornament)?|jack[- ]+o['’]?[- ]+lantern)(?:\s+on\s+the\s+floor)?\b`,'gi');
 const departureThroughWing=/\b(is off|has (?:left|exited|gone off)|exits?|leaves?|walks? off|walks? out|goes off|goes out|heads out)\s+(?:via|through|out of)\s+(?:the\s+)?(left|right)(?:[- ]hand)?\s+(?:side\s+)?(?:wing|curtain)\b/gi;
 const acrossUnits='floorboards?|boards?|planks?|tiles?|squares?';
 const coupleOfBoards=new RegExp(String.raw`\ba couple(?: of)?(?=\s+(?:${acrossUnits})\b)`,'gi');
 const measuredRug=new RegExp(String.raw`\brug\s+(?:stretches|extends|runs|covers|spans|is)\s+(over|more than|longer than|wider than|under|less than|shorter than|narrower than|at least|at most)\s+(\d+(?:\.\d+)?)\s+(?:${acrossUnits})\s+(?:wide|across)\b`,'gi');
 const rugComparators={'over':'longer than','more than':'longer than','wider than':'longer than','under':'shorter than','less than':'shorter than','narrower than':'shorter than'};
 function normalizeSceneryCue(cue){
  return cue.replace(actorAlias,'pumpkin actor')
   .replace(floorPumpkin,(_,size)=>pumpkinSizes.get(size.toLowerCase())+' floor pumpkin')
   .replace(/\b(?:farther|further|more)\s+downstage\b/gi,'closer to the audience')
   .replace(/\bdownstage\b|\b(?:by|at|near)\s+(?:the\s+)?footlights\b/gi,'near the audience')
   .replace(/\bupstage\b/gi,'at the back of the stage')
   .replace(departureThroughWing,(_,verb,side)=> (/^(?:is off|has )/i.test(verb)?'has exited ':'exits ')+side.toLowerCase())
   .replace(/\b(?:carpet|mat)\b/gi,'rug').replace(coupleOfBoards,'2')
   .replace(measuredRug,(_,comparison,boards)=>'rug is '+(rugComparators[comparison.toLowerCase()]??comparison)+' '+boards+' floorboards')
   .replace(/\b(?:give the chair a (?:little )?(?:nudge|shove|push)|(?:nudge|scoot|shove) the chair)\b/gi,'push the chair');
 }
 const pushPhrase='(?:only )?(?:push|move)(?: the chair| it)?';
 const pushThenCondition=new RegExp('^'+pushPhrase+' (?:only )?(?:if|when|whenever|on) (.+)$');
 const conditionThenPush=new RegExp('^(?:if|when|whenever|on) (.+), (?:then )?'+pushPhrase+'$');
 const timedExit='(before|after|once|as|while) (?:the )?(?:pumpkin[ -]?(?:actor|man|person)|actor|performer|character|he|they) (?:has )?exit(?:s|ed)? (left|right)';
 const timedExitThenPush=new RegExp('^'+timedExit+', (?:then )?'+pushPhrase+'$');
 const pushThenTimedExit=new RegExp('^'+pushPhrase+' '+timedExit+'$');
 function simplePushText(cue){
  const text=cue.toLowerCase().trim().replaceAll('’',"'").replace(/\s+/g,' ').replace(/[.!]$/,'');
  const [condition,otherwise,...extra]=text.split(/[.,;]?\s+otherwise,?\s+/);
  if(extra.length||otherwise&&!/^(?:don't|do not|(?:don't|do not) (?:push|move)(?: the chair)?|keep still|keep the chair still|stay still|leave the chair still|hold)$/.test(otherwise))return '';
  return condition;
 }
 function simpleExitPolicy(cue){
  const text=simplePushText(cue);
  const match=timedExitThenPush.exec(text)??pushThenTimedExit.exec(text);
  if(!match)return null;
  const [,timing,direction]=match;
  return policy(eq('exitDirection',direction),timing==='after'||timing==='once'?'after':'before');
 }
 function simpleColorPolicy(cue){
  const condition=simplePushText(normalizeLightCue(cue));
  const phrase=(pushThenCondition.exec(condition)??conditionThenPush.exec(condition))?.[1];
  if(!phrase)return null;
  const subject=/^(?:the )?(?:stage )?(?:lights?|lighting|glow) (?:is|are) (not )?(.+)$/.exec(phrase);
  const noun=/^(?:(?:there is|there's|it is|it's) )?(?:a |an |some )?(.+) (?:stage )?(?:lights?|lighting|glow)$/.exec(phrase);
  const terms=(subject?.[2]??noun?.[1])?.split(' or ');
  if(!terms||terms.length>3||(subject?.[1]&&terms.length>1))return null;
  const predicates=[];
  for(const term of terms){
   const alias=wholeColorDescription.exec(term)?.[1];
   if(!alias)return null;
   const color=canonicalColor(alias);
   predicates.push(eq(fields.lightTemperature.includes(color)?'lightTemperature':'lightColor',color));
  }
  const when=predicates.length>1?or(...predicates):predicates[0];
  return policy(subject?.[1]?not(when):when);
 }
 const pumpkinOrderPhrase=new RegExp(`^(?:the )?(large|medium|small) floor pumpkin (?:(?:is|sits|starts)(?: initially| out)? )?(?:to the |on the )?(left|right)(?: side)? of (?:the )?(${sizeWords})(?: floor pumpkin| one)$`);
 function simplePumpkinOrderPolicy(cue){
  const text=simplePushText(normalizeSceneryCue(cue));
  const phrase=(pushThenCondition.exec(text)??conditionThenPush.exec(text))?.[1]??'';
  const match=pumpkinOrderPhrase.exec(phrase);
  if(!match)return null;
  const [,a,side,b]=match,subject=a+'Pumpkin',object=pumpkinSizes.get(b)+'Pumpkin';
  if(subject===object)return null;
  const field=pumpkinOrders.find(key=>pumpkinPairs[key].includes(subject)&&pumpkinPairs[key].includes(object));
  const canonicalSide=pumpkinPairs[field][0]===subject?side:side==='left'?'right':'left';
  return policy(eq(field,canonicalSide));
 }
 const numberWords=['zero','one','two','three','four','five','six','seven','eight'];
 const rugLengthPhrase=new RegExp('^(?:the )?rug (?:is|spans|stretches|covers) (more than|longer than|less than|shorter than|at least|at most) (\\d+(?:\\.\\d+)?|'+numberWords.join('|')+') (?:'+acrossUnits+')$');
 const rugLengthOps={'more than':'gt','longer than':'gt','less than':'lt','shorter than':'lt','at least':'gte','at most':'lte'};
 function sceneryAtom(phrase){
  const light=/^(?:the )?(?:stage )?light(?:ing)? (?:is )?(?:on|to) the (left|right)$/.exec(phrase);
  if(light)return eq('lightSide',light[1]);
  const actor=/^(?:the )?(?:pumpkin )?(?:actor|performer) (?:starts|is initially) (?:in|at) the (front|back)(?: half)?(?: of the stage)?$/.exec(phrase);
  if(actor)return eq('actorDepth',actor[1]);
  const rug=rugLengthPhrase.exec(phrase);
  if(rug){
   const value=numberWords.includes(rug[2])?numberWords.indexOf(rug[2]):Number(rug[2]);
   if(value>=.5&&value<=8)return {field:'rugLength',op:rugLengthOps[rug[1]],value};
  }
  const cue='Push if '+phrase;
  return assistAtom((simpleColorPolicy(cue)||simplePumpkinOrderPolicy(cue))?.rules[0]);
 }
 function simpleSceneryPolicy(cue){
  const text=simplePushText(cue);
  const expression=(pushThenCondition.exec(text)??conditionThenPush.exec(text))?.[1];
  if(!expression)return null;
  const parts=expression.split(/ (and|or) /),join=parts[1];
  if(!join||parts.length>5||parts.length===5&&parts[3]!==join)return null;
  const clauses=parts.filter((_,i)=>i%2===0);
  const predicates=clauses.map((clause,i)=>{
   const previous=clauses[i-1];
   const inheritedLight=previous&&/^(?:the )?(?:stage )?light(?:ing)?\b/.test(previous)&&/^is (?:on|to) the (left|right)$/.test(clause);
   return sceneryAtom(inheritedLight?'light '+clause:clause);
  });
  return predicates.every(Boolean)?policy(join==='and'?and(...predicates):or(...predicates)):null;
 }
 function sceneClear(s){
  if(Math.abs(D.propGeometry('largePumpkin',s.largePumpkin).y-D.propGeometry('smallPumpkin',s.smallPumpkin).y)<10)return false;
  if(!D.propsClear(s)||![1.8,2.2].every(time=>D.propsClear(D.inductionFrame({set:s,pushAt:pushTime},time).set)))return false;
  const g=D.inductionFrame({set:s,pushAt:null},0).ghost;
  const box={left:g.x,top:g.y,width:54*g.scale,height:66*g.scale};
  const clear=(a,b)=>a.left+a.width+4<b.left||b.left+b.width+4<a.left||a.top+a.height+3<b.top||b.top+b.height+3<a.top;
  return ['pumpkin',...D.propIds].every(id=>clear(box,D.propIds.includes(id)?D.propGeometry(id,s[id]):D.castGeometry(id,s[id])))&&box.left>45;
 }
 // Alternate the cast's marks so the decorations can occupy different parts of
 // the floor without hiding behind the actor or blocking the chair's slide.
 const pumpkinBlocking=[
  {actor:[.1,.17],chair:[.53,.59],marks:[[0,.07],[.8,.86],[.96,1]]},
  {actor:[.08,.11],chair:[.43,.47],marks:[[0,.05],[.68,.76],[.92,1]]},
  {actor:[.26,.34],chair:[.66,.71],marks:[[0,.09],[.15,.24],[.93,1]]},
 ];
 function scenarios(seed,temporal=false,pumpkinLayout='spread',spans=rugSpans){
  const random=rng(seed),out=[],round=n=>+n.toFixed(3),between=(a,b)=>round(a+(b-a)*random());
  const depth=()=>random()<.5?between(.06,.38):between(.62,.94);
  for(let attempt=0;out.length<400&&attempt<16000;attempt++){
   const hue=pick(Object.keys(colors),random),span=pick(spans,random);
   const set={pumpkin:{x:between(.1,.17),y:depth(),facing:pick(['left','right'],random)},chair:{x:between(.53,.59),y:between(.23,.6)},
    largePumpkin:{x:between(0,.06),y:depth()},smallPumpkin:{x:between(.94,1),y:depth()},mediumPumpkin:{x:between(.83,.88),y:depth()},
    light:{x:random()<.5?between(.17,.33):between(.67,.83),y:between(.4,.8),color:colors[hue]},
    rug:{span}};
   if(pumpkinLayout==='spread'){
    const {actor,chair,marks}=pick(pumpkinBlocking,random);
    set.pumpkin.x=between(...actor);set.chair.x=between(...chair);
    const xs=marks.map(mark=>between(...mark)),order=shuffle([...D.propIds],random);
    if(xs[1]-xs[0]<.11||xs[2]-xs[1]<.11)continue;
    order.forEach((id,i)=>{set[id].x=xs[i]});
   }else if(pumpkinLayout==='lanes'){
    const [left,innerRight,outerRight]=shuffle([...D.propIds],random);
    set[left].x=between(0,.04);set[innerRight].x=between(.81,.85);set[outerRight].x=between(.97,1);
   }
   if(sceneClear(set))out.push({induction:true,set,temporal,departure:{direction:pick(['left','right'],random),startAt:between(1.1,1.7),speed:between(72,88)}});
  }
  if(out.length<400)throw Error('Could not compose enough clear scenery.');
  return out;
 }
 function atoms(e){return typeof e==='boolean'?[]:e.field?[e]:e.not?atoms(e.not):(e.all||e.any).flatMap(atoms)}
 const atomFamily=field=>pumpkinDepths.includes(field)?'pumpkinDepth':pumpkinOrders.includes(field)?'pumpkinOrder':field;
 function atomOptions(shuffledPumpkins=true,inclusive=false){
  const pumpkinFields=shuffledPumpkins?[...pumpkinDepths,...pumpkinOrders]:['largePumpkinDepth','largeAheadOfSmall'];
  const comparisons=inclusive?['gt','lt','gte','lte']:['gt','lt'];
  return [eq('lightTemperature','warm'),eq('lightTemperature','cool'),
   ...rugThresholds.flatMap(value=>comparisons.map(op=>({field:'rugLength',op,value}))),
   ...['exitDirection','actorDepth',...pumpkinFields,'lightSide'].flatMap(field=>fields[field].map(value=>eq(field,value)))];
 }
 const rugBounds=rugThresholds.flatMap((lower,index)=>rugThresholds.slice(index+1).map(upper=>[lower,upper]));
 const rugBands=rugBounds.map(([lower,upper])=>[{field:'rugLength',op:'gt',value:lower},{field:'rugLength',op:'lt',value:upper}]);
 const rugAlternatives=rugBounds.map(([lower,upper])=>[{field:'rugLength',op:'gt',value:upper},{field:'rugLength',op:'lt',value:lower}]);
 const groupedRules=(a,b,c)=>[and(or(a,b),c),or(and(a,b),c)];
 function hardRules(a,b,c){
  return [and(a,b,c),or(a,b,c),...groupedRules(a,b,c)];
 }
 const candidateRules=new Map();
 function ruleOptions(difficulty,shuffledPumpkins=true,temporal=false){
  const key=difficulty+':'+shuffledPumpkins+':'+temporal;
  if(candidateRules.has(key))return candidateRules.get(key);
  const choices=atomOptions(shuffledPumpkins).filter(a=>difficulty!=='twisted'||!temporal||a.field!=='exitDirection'),options=[];
  const add=(...expressions)=>options.push(...expressions.map(when=>({when})));
  if(difficulty==='first')options.push(...choices.map(when=>({when})));
  for(let i=0;difficulty!=='first'&&i<choices.length;i++)for(let j=i+1;j<choices.length;j++){
   const a=choices[i],b=choices[j];if(atomFamily(a.field)===atomFamily(b.field))continue;
   if(difficulty==='standard'){add(and(a,b),or(a,b));continue;}
   if(temporal){
    // Previously started timed cases still use their original rule space.
    for(const side of fields.exitDirection){
     const exit=eq('exitDirection',side);
     for(const phase of ['before','after'])for(const group of [and(a,not(b)),and(b,not(a)),or(a,b)])options.push({when:and(group,exit),phase});
    }
    continue;
   }
   for(let k=j+1;k<choices.length;k++){
    const c=choices[k],family=atomFamily(c.field);
    if(family===atomFamily(a.field)||family===atomFamily(b.field))continue;
    add(...hardRules(a,b,c),...groupedRules(a,c,b),...groupedRules(b,c,a));
   }
  }
  if(difficulty==='twisted'&&!temporal)for(const c of choices.filter(a=>a.field!=='rugLength')){
   for(const [a,b] of rugBands)add(and(a,b,c),or(and(a,b),c));
   for(const [a,b] of rugAlternatives)add(and(or(a,b),c));
  }
  candidateRules.set(key,options);return options;
 }
 function observation(t,at){return {take:t,facts:facts(t),outcome:at===null?'still':t.temporal?D.inductionPhase(t,at):'push'};}
 function agrees(rule,row){return evaluate(rule.when,row.facts)?row.outcome===(rule.phase||'push'):row.outcome==='still';}
 function chooseClue(rows,rules,cap,preferContrast=false){
  let best=null,bestScore=-Infinity;
  for(const row of rows){
   const count=rules.reduce((sum,r)=>sum+Number(agrees(r,row)),0);
   const score=preferContrast?-count:count;
   if(score>bestScore){best=row;bestScore=score;if(score>=cap)break;}
  }
  return best;
 }
 function targetRule(seed,difficulty,pool){
  const random=rng(seed^0xaba59),hard=difficulty==='twisted',count=hard?3:difficulty==='first'?1:2;
  const shape=rng(seed^0x79fb021);
  const rugDraw=hard?shape():1;
  const band=rugDraw<.15?pick(rugBands,shape):null;
  const alternatives=rugDraw>=.15&&rugDraw<.23?pick(rugAlternatives,shape):null;
  const rugPair=band??alternatives;
  const form=alternatives?2:pick(band?[0,3]:[0,1,2,3],shape);
  // Sample a size and a pair within their respective clue families so adding
  // more pumpkin identities does not make those families more common.
  const depth=pick(pumpkinDepths,random),order=pick(pumpkinOrders,random);
  const options=atomOptions().filter(a=>!pumpkinDepths.includes(a.field)&&!pumpkinOrders.includes(a.field)||a.field===depth||a.field===order);
  const families=[...new Set(options.map(a=>atomFamily(a.field)))].filter(family=>!rugPair||family!=='rugLength');
  const groups=families.map(family=>options.filter(a=>atomFamily(a.field)===family));
  const observations=pool.map(facts);
  for(let attempt=0;attempt<300;attempt++){
   const selected=rugPair?[...rugPair]:[];
   if(hard){
    for(const group of shuffle([...groups],random).slice(0,count-selected.length))selected.push(pick(group,random));
   }else for(const a of shuffle([...options],random))if(!selected.some(b=>atomFamily(b.field)===atomFamily(a.field))){selected.push(a);if(selected.length===count)break}
   const [a,b,c]=selected;
   const expression=hard?hardRules(a,b,c)[form]:count===1?a:random()<.7?and(a,b):or(a,b);
   const rows=observations.map(f=>({f,yes:evaluate(expression,f)})),positive=rows.filter(t=>t.yes).length;
   // Every input must matter, and neither outcome should be vanishingly rare.
   const meaningful=selected.every(atom=>rows.some(r=>evaluate(expression,{...r.f,[atom.field]:flip(atom,r.f[atom.field])})!==r.yes));
   if(positive>=35&&positive<=pool.length-35&&meaningful)return policy(expression);
  }
  throw Error('Could not compose a meaningful rule.');
 }
 function flip(atom,value){if(atom.field==='rugLength'){const current=evaluate(atom,{rugLength:value});return halfRugSpans.find(span=>evaluate(atom,{rugLength:span})!==current)}const values=fields[atom.field];return values.find(v=>v!==value)}
 function createCase(seed,difficulty='standard'){
  if(!['first','standard','twisted'].includes(difficulty))throw Error('Unknown difficulty.');
  const random=rng(seed),pool=scenarios(seed,false,'spread',halfRugSpans),target=targetRule(seed,difficulty,pool);
  const shortcuts=shuffle([...atoms(target.rules[0].when).map(a=>policy(a)),...atomOptions().map(a=>policy(a)),...Object.keys(colors).map(c=>policy(eq('lightColor',c)))],random);
  const rows=pool.map(t=>observation(t,fire(target,t)));
  let shortcut,agree,positives;
  for(const s of shortcuts){
   const good=rows.filter(row=>agrees(s.rules[0],row));
   if(good.length===rows.length||!good.some(row=>row.outcome==='still'))continue;
   const pushRows=good.filter(row=>row.outcome!=='still');
   if(pushRows.length){shortcut=s;agree=good;positives=pushRows;break}
  }
  if(!agree)throw Error('No ambiguous demonstrations.');
  const cap=pacing[difficulty].opening;
  let fitting=cap?ruleOptions(difficulty):[];
  const positive=chooseClue(positives,fitting,cap),selected=[positive.take];
  fitting=fitting.filter(rule=>agrees(rule,positive));
  const movesPumpkin=(a,b)=>D.propIds.some(id=>Math.abs(a.set[id].x-b.set[id].x)>=.16);
  const negatives=agree.filter(r=>r.outcome==='still');
  const movedNegatives=negatives.filter(r=>movesPumpkin(r.take,positive.take));
  const negative=chooseClue(movedNegatives.length?movedNegatives:negatives,fitting,cap);
  selected.push(negative.take);fitting=fitting.filter(rule=>agrees(rule,negative));
  const remaining=agree.filter(r=>!selected.includes(r.take));remaining.sort((a,b)=>diversity(b.take,selected)-diversity(a.take,selected));
  const movedRemaining=remaining.filter(r=>selected.every(t=>movesPumpkin(r.take,t)));
  selected.push(chooseClue(movedRemaining.length?movedRemaining:remaining,fitting,cap).take);
  const demos=shuffle(selected,random).map(t=>({...t,expectedAt:fire(target,t)}));
  const openingStyle=rng(seed^0x15fee3)()<.3?'familiar':'challenge';
  const conditions=target.rules[0].when.all??target.rules[0].when.any;
  const assistLayout=difficulty==='twisted'?(conditions.length===3?'flat':pick(['left','right'],rng(seed^0x6a4d79))):undefined;
  if(assistLayout==='right')conditions.reverse();
  return {seed,difficulty,shuffledPumpkins:true,halfRugs:true,openingStyle,assistLayout,target,shortcut,pool,demos,attempts:[],solved:false,used:new Set(demos.map(fingerprint))};
 }
 let tutorialLayouts;
 function tutorialScenes(){return tutorialLayouts??=scenarios(50913,false,'fixed').slice(0,3+limit*4)}
 function tutorialTake(layout,color,halfRugs){
  const take=structuredClone(layout);
  take.set.light.color=colors[color];
  if(halfRugs&&Number.isInteger(take.set.rug.span))take.set.rug.span-=.5;
  return take;
 }
 function createTutorialCase(){
  // The first two demonstrations differ only in hue. The exact-color
  // hypothesis also fits the third, leaving room to learn from a miss.
  const layouts=tutorialScenes();
  const target=policy(eq('lightTemperature','warm'));
  const demos=[tutorialTake(layouts[0],'amber',true),tutorialTake(layouts[0],'ice',true),tutorialTake(layouts[2],'amber',true)]
   .map(t=>({...t,expectedAt:fire(target,t)}));
  return {difficulty:'first',tutorial:true,halfRugs:true,target,demos,attempts:[],solved:false,used:new Set(demos.map(fingerprint))};
 }
 function tutorialTests(c,p,number){
  const offset=3+(number-1)*4;
  const [contrast,amber,mint,blue]=tutorialScenes().slice(offset,offset+4);
  // Use the same fresh batch for every hypothesis. The first two films
  // isolate hue, and each batch shows all four hues seen in the tutorial.
  return [[contrast,'coral'],[contrast,'ice'],[amber,'amber'],[mint,'mint'],[blue,'ice']]
   .map(([layout,color])=>tutorialTake(layout,color,c.halfRugs))
   .map(t=>{
    const expectedAt=fire(c.target,t),pushAt=fire(p,t);
    return {...t,expectedAt,pushAt,ok:matches(pushAt,expectedAt,t)};
   });
 }
 function diversity(t,others){const f=facts(t);return others.reduce((n,o)=>{const g=facts(o);return n+Object.keys(f).filter(k=>f[k]!==g[k]).length},0)}
 function contrastPair(c,p,pool,random,needsMatch=false){
  const guessed=new Set(p.rules.flatMap(rule=>atoms(rule.when).map(a=>a.field)));
  const clues=shuffle([...new Set(atoms(c.target.rules[0].when).map(a=>a.field))],random).sort((a,b)=>Number(guessed.has(a))-Number(guessed.has(b)));
  const edits={
   lightTemperature:['set','light','color',Object.values(colors)],lightColor:['set','light','color',Object.values(colors)],lightSide:['set','light','x',[.23,.77]],
   rugLength:['set','rug','span',rugSpansFor(c)],
   actorDepth:['set','pumpkin','y',[.12,.26,.72,.88]],
   largePumpkinDepth:['set','largePumpkin','y',[.08,.26,.72,.92]],mediumPumpkinDepth:['set','mediumPumpkin','y',[.08,.26,.72,.92]],smallPumpkinDepth:['set','smallPumpkin','y',[.08,.26,.72,.92]],
   largeAheadOfSmall:['set','largePumpkin','y',[.06,.22,.38,.62,.78,.94]],exitDirection:['departure','direction',['left','right']]
  };
  const failed=pool.filter(t=>!t.ok),anchors=failed.length?failed:pool;
  const lateralMarks=[0,.035,.17,.25,.35,.5,.65,.75,.83,.95,1];
  // Prefer a single independent observation even when moving a pumpkin.
  for(const strict of [true,false])for(const field of clues)for(const a of anchors){
   const routes=Object.hasOwn(pumpkinPairs,field)?pumpkinPairs[field].map(id=>['set',id,'x',lateralMarks]):[edits[field]];
   const af=facts(a);
   for(const route of routes)for(const value of route.at(-1)){
    const keys=route.slice(0,-1);
    const b={...a,set:JSON.parse(JSON.stringify(a.set)),departure:{...a.departure}};let dest=b;
    for(const key of keys.slice(0,-1))dest=dest[key];if(dest[keys.at(-1)]===value)continue;dest[keys.at(-1)]=value;
    if(Object.hasOwn(pumpkinPairs,field)&&D.propIds.some(id=>id!==keys[1]&&Math.abs(b.set[id].x-value)<.07))continue;
    if(c.used.has(fingerprint(b))||!sceneClear(b.set))continue;
    const bf=facts(b),aliases=field.startsWith('light')&&field!=='lightSide'?['lightColor','lightTemperature']:[field];
    if(strict&&Object.keys(af).some(k=>!(c.shuffledPumpkins&&k==='largeAheadOfSmall')&&!aliases.includes(k)&&af[k]!==bf[k]))continue;
    b.expectedAt=fire(c.target,b);if((a.expectedAt===null)===(b.expectedAt===null))continue;
    b.pushAt=fire(p,b);b.ok=matches(b.pushAt,b.expectedAt,b);
    if(needsMatch&&a.ok===b.ok)continue;
    return [{...a,comparison:'paired'},{...b,comparison:'paired'}];
   }
  }
  return [];
 }
 function needsComparison(attempts,nextPassed){
  const scores=[...attempts.map(a=>a.passed),nextPassed];
  if(scores.length>=limit||attempts.some(a=>a.takes.some(t=>t.comparison)))return false;
  const recent=scores.slice(-3),stalled=recent.length===3&&recent[2]<=recent[1];
  if(recent.length===3&&recent.every(n=>n===4))return true;
  if(scores.some(n=>n>=4))return false;
  if(stalled&&recent.every(n=>n<=2))return true;
  return scores.length>=4&&scores.slice(-4).every(n=>n<=3)&&stalled&&recent[1]<=recent[0];
 }
 function selectTests(pool,pair,random){
  const failed=pool.filter(t=>!t.ok),selected=[...pair];
  const unique=t=>!selected.some(s=>fingerprint(s)===fingerprint(t));
  if(failed.length&&!selected.some(t=>!t.ok))selected.push(failed[0]);
  const positiveCount=failed.length&&failed[0].expectedAt!==null?3:2;
  for(const wantsPush of [true,false])for(const t of pool){
   const quota=wantsPush?positiveCount:5-positiveCount;
   if(selected.filter(s=>(s.expectedAt!==null)===wantsPush).length>=quota)break;
   if((t.expectedAt!==null)===wantsPush&&unique(t)&&selected.length<5)selected.push(t);
  }
  for(const t of pool){if(selected.length>=5)break;if(unique(t))selected.push(t)}
  if(pair.length){const tail=shuffle(selected.splice(2),random);shuffle(selected,random);selected.push(...tail)}else shuffle(selected,random);
  return selected;
 }
 function openingCounterexamples(pool,ordinary,random){
  const missed=shuffle(pool.filter(t=>!t.ok),random);
  if(!missed.length)return ordinary;
  const matches=ordinary.filter(t=>t.ok).length;
  // In a challenging opening, show more actual disagreements than the ordinary batch.
  const goal=Math.min(matches>=3?4:5,7-matches+Number(random()<.45));
  const batch=missed.slice(0,goal),matched=pool.filter(t=>t.ok),contrastOptions=[...missed,...matched];
  // Keep examples of both Push and Still available for deduction.
  for(const wantsPush of [true,false])if(!batch.some(t=>(t.expectedAt!==null)===wantsPush)){
   const contrast=contrastOptions.find(t=>(t.expectedAt!==null)===wantsPush);
   if(contrast){if(batch.length===5)batch.pop();batch.push(contrast)}
  }
  for(const t of [...matched,...missed]){if(batch.length===5)break;if(!batch.includes(t))batch.push(t)}
  return shuffle(batch,random);
 }
 function pacedTests(c,pool,random,preferContrast,repairLimit=0){
  const samples=[...c.demos,...c.attempts.flatMap(a=>a.takes)].map(t=>observation(t,t.expectedAt));
  let fitting=ruleOptions(c.difficulty,!!c.shuffledPumpkins,judgesTiming(c)).filter(r=>samples.every(s=>agrees(r,s)));
  if(fitting.length<2&&!repairLimit)return null;
  const rows=pool.map(t=>observation(t,t.expectedAt));
  const witness=chooseClue(rows.filter(r=>!r.take.ok),fitting,Infinity,preferContrast);
  if(!witness)return null;
  const prior=repairLimit?c.attempts.at(-1)?.policy:null;
  const repaired=new Set(prior?pool.filter(t=>t.ok&&!matches(fire(prior,t),t.expectedAt,t)):[]);
  const selected=[witness.take];fitting=fitting.filter(r=>agrees(r,witness));
  if(c.openingStyle==='challenge'&&c.attempts.length===1&&c.attempts[0].passed<=2){
   const others=rows.filter(r=>r!==witness&&!r.take.ok);
   const opposite=others.filter(r=>(r.outcome==='still')!==(witness.outcome==='still'));
   const followup=chooseClue(opposite.length?opposite:others,fitting,Infinity,preferContrast);
   if(followup){selected.push(followup.take);fitting=fitting.filter(r=>agrees(r,followup))}
  }
  // Include a fresh check of a repair and a counterexample for what still fails.
  for(const wantsPush of [true,false]){
   const quota=wantsPush?(witness.outcome==='still'?2:3):(witness.outcome==='still'?3:2);
   while(selected.filter(t=>(t.expectedAt!==null)===wantsPush).length<quota){
    const eligible=rows.filter(r=>(r.outcome!=='still')===wantsPush&&!selected.includes(r.take));
    const fixes=repairLimit?eligible.filter(r=>repaired.has(r.take)):[];
    const next=chooseClue(fixes.length?fixes:eligible,fitting,Infinity,preferContrast);
    if(!next)return null;
    if(fixes.length)repairLimit--;
    selected.push(next.take);fitting=fitting.filter(r=>agrees(r,next));
   }
  }
  return shuffle(selected,random);
 }
 function regularTests(c,p,number){
  const random=rng(c.seed^Math.imul(number,0x9e3779b1));
  const layout=c.openingStyle?'spread':c.shuffledPumpkins?'lanes':'fixed';
  const spans=rugSpansFor(c);
  const pool=scenarios((c.seed+Math.imul(number,0x9e3779b1))>>>0,judgesTiming(c),layout,spans).filter(t=>!c.used.has(fingerprint(t))).map(t=>({...t,expectedAt:fire(c.target,t),pushAt:fire(p,t)}));
  // Keep companion conditions while probing numeric distinctions. Randomly
  // sampling only a few boundary sets can miss the relevant conjunction.
  if(!pool.some(t=>!matches(t.pushAt,t.expectedAt,t))){
   boundary:for(const span of spans)for(const base of pool){
    const t={...base,set:{...base.set,rug:{...base.set.rug,span}}};
    if(c.used.has(fingerprint(t)))continue;
    t.expectedAt=fire(c.target,t);t.pushAt=fire(p,t);
    if(!matches(t.pushAt,t.expectedAt,t)){pool.unshift(t);break boundary}
   }
  }
  for(const t of pool)t.ok=matches(t.pushAt,t.expectedAt,t);
  const penultimate=number===limit-1;
  const repairLimit=c.openingStyle&&number>=2&&number<limit?(number===2?1:2):0;
  let selected=(repairLimit||number<=pacing[c.difficulty].focused||penultimate?pacedTests(c,pool,random,penultimate,repairLimit):null)||selectTests(pool,[],random);
  if(number===1&&c.openingStyle==='challenge')selected=openingCounterexamples(pool,selected,random);
  // Assess progress on an ordinary batch before deciding whether to help.
  // Good or improving hypotheses keep their full unsignposted challenge.
  const passed=selected.filter(t=>t.ok).length;
  if(needsComparison(c.attempts,passed)){
   const close=passed===4,pair=contrastPair(c,p,pool,random,close);
   if(pair.length){
    const paired=new Set(pair.map(fingerprint));
    selected=close?[...shuffle(pair,random),...selected.filter(t=>t.ok&&!paired.has(fingerprint(t))).slice(0,3)]:selectTests(pool,pair,random);
   }
  }
  return selected;
 }
 const untimedPolicy=p=>({rules:p.rules.map(({when})=>({when}))});
 function testCase(c,p,cue){
  if(!validPolicy(p))throw Error('Invalid scenery rule.');if(c.solved||c.attempts.length>=limit)throw Error('This case is complete.');
  if(!judgesTiming(c))p=untimedPolicy(p);
  const number=c.attempts.length+1,selected=c.tutorial?tutorialTests(c,p,number):regularTests(c,p,number);
  selected.forEach(t=>c.used.add(fingerprint(t)));
  const attempt={number,cue,readback:describe(p),policy:p,trainingPassed:c.demos.filter(t=>matches(fire(p,t),t.expectedAt,t)).length,passed:selected.filter(t=>t.ok).length,takes:selected};
  c.attempts.push(attempt);c.solved=attempt.passed===5;return attempt;
 }
 function rugComplement(e){
  const op=e.not?.field==='rugLength'&&{gt:'lte',gte:'lt',lt:'gte',lte:'gt'}[e.not.op];
  return op?{...e.not,op}:e;
 }
 function describeExpression(e,parent){
  if(e===true)return 'any set';if(e===false)return 'no set';
  if(e.not!==undefined){
   const complement=rugComplement(e);
   if(complement!==e)return describeExpression(complement,parent);
   const inner=describeExpression(e.not,'not');
   return 'not '+inner;
  }
  if(e.all||e.any){
   const operator=e.all?'and':'or';
   const text=(e.all||e.any).map(term=>describeExpression(term,operator)).join(' '+operator+' ');
   return parent&&parent!==operator?'('+text+')':text;
  }
  if(e.field==='rugLength')return 'the rug spans '+({gt:'more than',gte:'at least',lt:'less than',lte:'at most',eq:'exactly'})[e.op]+' '+e.value+' floorboards';
  if(Object.hasOwn(pumpkinPairs,e.field)){
   const [a,b]=pumpkinPairs[e.field].map(id=>id.replace('Pumpkin',' floor pumpkin'));
   return 'the '+a+' is '+e.is+' of the '+b;
  }
  const names={lightTemperature:e.is+' lighting',lightColor:e.is+' lighting',lightSide:'light on the '+e.is,exitDirection:'actor exiting '+e.is,actorDepth:'actor initially at the '+e.is,largePumpkinDepth:'large floor pumpkin at the '+e.is,mediumPumpkinDepth:'medium floor pumpkin at the '+e.is,smallPumpkinDepth:'small floor pumpkin at the '+e.is,largeAheadOfSmall:e.is?'large floor pumpkin closer than the small one':'large floor pumpkin behind the small one'};return names[e.field];
 }
 function describe(p){return p.rules.length?p.rules.map(r=>'Push'+(r.phase==='after'?' after the actor leaves':r.phase==='before'?' before the actor leaves':'')+' if '+describeExpression(r.when)+'.').join(' ')+' Otherwise, keep still.':'Keep the chair still.'}
 function answerNote({when,phase}){
  function phrase(e){
   if(e.any)return 'either '+e.any.map(phrase).join(' or ');
   if(e.all)return 'both '+e.all.map(phrase).join(' and ');
   return describeExpression(rugComplement(e))
    .replace(/^actor exiting (left|right)$/,'the actor exits $1')
    .replace(/^light on the (left|right)$/,'the light is on the $1')
    .replace(/^(\w+) lighting$/,'the lighting is $1')
    .replace(/^actor initially at the (front|back)$/,'the actor starts in the $1 half of the stage')
    .replace(/^(large|medium|small) floor pumpkin at the (front|back)$/,'the $1 floor pumpkin is in the $2 half of the stage');
  }
  const timing=phase?' '+phase+' the actor leaves':'';
  const required=when.all?'all of these are true':when.any?'any of these are true':'this is true';
  const conditions=conditionsOf(when,when.any?'any':'all').map(e=>{
   const label=phrase(e);return label[0].toUpperCase()+label.slice(1);
  });
  return {lead:'Push the chair'+timing+' when '+required,conditions,fallback:'Otherwise, keep the chair still.'};
 }
 const assistAtoms=new Map();
 const assistSuggestions=[],legacyAssistSuggestions=[];
 for(const atom of atomOptions(true,true)){
  const phrase=describeExpression(atom).replace(/^the /i,'').replace(/^actor exiting /,'actor exits ');
  const label=phrase[0].toUpperCase()+phrase.slice(1);
  assistAtoms.set(label.toLowerCase(),atom);
  legacyAssistSuggestions.push(label);
  if(atom.op!=='gte'&&atom.op!=='lte')assistSuggestions.push(label);
 }
 const conditionField=e=>(e.not??e).field;
 function conditionGroup(field){
  if(field==='lightTemperature')return 'lightColor';
  if(pumpkinOrders.includes(field))return 'pumpkinOrder';
  if(['largePumpkinDepth','smallPumpkinDepth','largeAheadOfSmall'].includes(field))return 'pumpkinDepthPair';
  return field;
 }
 const conditionDomains=Object.fromEntries(Object.entries(fields).map(([field,values])=>[field,values.map(value=>({[field]:value}))]));
 conditionDomains.lightColor=Object.keys(colors).map(color=>({lightColor:color,lightTemperature:lightTemperature(color)}));
 conditionDomains.pumpkinOrder=D.propIds.flatMap(a=>D.propIds.filter(b=>a!==b).map(b=>{
  const order=[a,b,D.propIds.find(c=>c!==a&&c!==b)];
  return Object.fromEntries(pumpkinOrders.map(field=>{
   const [first,second]=pumpkinPairs[field];
   return [field,order.indexOf(first)<order.indexOf(second)?'left':'right'];
  }));
 }));
 conditionDomains.pumpkinDepthPair=['front','back'].flatMap(large=>['front','back'].flatMap(small=>
  (large===small?[true,false]:[large==='front']).map(ahead=>({largePumpkinDepth:large,smallPumpkinDepth:small,largeAheadOfSmall:ahead}))
 ));
 const conditionValues=(group,halfRugs)=>group==='rugLength'?rugSpansFor({halfRugs}).map(rugLength=>({rugLength})):conditionDomains[group];
 function assistConflict(conditions,halfRugs){
  const byGroup=new Map();
  for(const e of conditions.filter(Boolean)){
   const group=conditionGroup(conditionField(e));
   if(!byGroup.has(group))byGroup.set(group,[]);
   byGroup.get(group).push(e);
  }
  for(const [group,terms] of byGroup){
   const values=conditionValues(group,halfRugs);
   if(!values.some(facts=>terms.every(e=>evaluate(e,facts))))return true;
  }
  return false;
 }
 const assistConflictsByRugs=new Map();
 function assistConflicts(halfRugs,negated=false){
  const key=Boolean(halfRugs)+':'+negated;
  if(assistConflictsByRugs.has(key))return assistConflictsByRugs.get(key);
  const names=(halfRugs?assistSuggestions:legacyAssistSuggestions).map(label=>label.toLowerCase());
  const conflicts=[];
  const impossible=conditions=>assistConflict(negated?conditions.map(not):conditions,halfRugs);
  for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){
   const a=assistAtoms.get(names[i]),b=assistAtoms.get(names[j]),group=conditionGroup(a.field);
   if(group!==conditionGroup(b.field))continue;
   if(impossible([a,b])){conflicts.push([names[i],names[j]]);continue;}
   // A cycle among three pumpkins can be impossible even if every pair fits.
   if(group==='pumpkinOrder')for(let k=j+1;k<names.length;k++){
    const c=assistAtoms.get(names[k]);
    if(pumpkinOrders.includes(c.field)&&c.field!==a.field&&c.field!==b.field&&impossible([a,b,c]))conflicts.push([names[i],names[j],names[k]]);
   }
  }
  assistConflictsByRugs.set(key,conflicts);
  return conflicts;
 }
 const assistOperators={'and':'and','or':'or','and-not':'and not'};
 const assistJoin=(operator,a,b)=>operator==='or'?or(a,b):and(a,operator==='and-not'?not(b):b);
 // Each list contains the groups of conditions that could make a guess true.
 const flatBranches={'and,and':[[0,1,2]],'or,or':[[0],[1],[2]]};
 const leftBranches={...flatBranches,'and,or':[[0,1],[2]],'or,and':[[0,2],[1,2]]};
 const rightBranches={...flatBranches,'and,or':[[0,1],[0,2]],'or,and':[[0],[1,2]]};
 const branchesFor=layout=>layout==='right'?rightBranches:leftBranches;
 function assistAtom(rule){
  const expression=rule?.when;
  return (expression?.field||expression?.not?.field)&&validExpression(expression)?expression:null;
 }
 function assistHypothesis(answer,layout,requireTiming=false){
  const {conditions,operators}=answer||{},phase=requireTiming?answer?.phase:undefined;
  if(!Array.isArray(conditions)||conditions.length!==3||conditions.some(c=>typeof c!=='string'||!c.trim()||Array.from(c).length>120))return null;
  if(!Array.isArray(operators)||operators.length!==2||operators.some(op=>typeof op!=='string'||!Object.hasOwn(assistOperators,op)||!requireTiming&&op==='and-not')||requireTiming&&!['before','after'].includes(phase))return null;
  const slots=conditions.map(value=>{
   const text=value.trim().replace(/\s+/g,' ').replace(/\.$/,'');
   const alias=assistAtoms.get(text.toLowerCase());
   const cue='Push the chair if '+text+'. Otherwise, keep still.';
   const local=alias||assistAtom((simpleColorPolicy(cue)||simplePumpkinOrderPolicy(cue))?.rules[0]);
   return {text:alias?describeExpression(alias):text,cue,local};
  });
  const [first,second,third]=slots.map(slot=>slot.text),[firstOp,secondOp]=operators;
  const joinText=(op,a,b)=>a+' '+assistOperators[op]+' '+b;
  const left=joinText(firstOp,first,second),right=joinText(secondOp,second,third);
  const homogeneous=firstOp===secondOp&&firstOp!=='and-not';
  const text=homogeneous?joinText(secondOp,left,third):layout==='right'?joinText(firstOp,first,'('+right+')'):joinText(secondOp,'('+left+')',third);
  const cue='Push'+(phase?' '+phase+' the actor leaves':'')+' if '+text+'. Otherwise, keep still.';
  const combine=([a,b,c])=>{
   if(!a||!b||!c)return null;
   const when=layout==='right'?assistJoin(firstOp,a,assistJoin(secondOp,b,c)):assistJoin(secondOp,assistJoin(firstOp,a,b),c);
   return policy(when,phase);
  };
  const conditionIssue=(conditions,halfRugs)=>{
   const seen=new Set();
   for(const condition of conditions.filter(Boolean)){
    const group=conditionGroup(conditionField(condition));
    const outcomes=conditionValues(group,halfRugs).map(facts=>Number(evaluate(condition,facts))).join('');
    const key=group+':'+outcomes;
    if(seen.has(key))return 'assist-duplicate';
    seen.add(key);
   }
   if(requireTiming)return null;
   const missesEveryBranch=(clauses,joins)=>branchesFor(layout)[joins.join(',')].every(branch=>assistConflict(branch.map(index=>clauses[index]),halfRugs));
   if(missesEveryBranch(conditions,operators))return 'assist-conflict';
   const opposites=conditions.map(condition=>condition&&(condition.not??not(condition)));
   const inner=layout==='right'?1:0;
   if(operators[inner]==='or'&&assistConflict(opposites.slice(inner,inner+2),halfRugs))return 'assist-tautology';
   if(missesEveryBranch(opposites,operators.map(op=>op==='and'?'or':'and')))return 'assist-tautology';
   return null;
  };
  return {cue,slots,combine,conditionIssue};
 }
 const previousPumpkinRules=c=>!c.tutorial&&!c.shuffledPumpkins;
 function publicCase(c){
  const exhausted=!c.solved&&c.attempts.length>=limit,rank=c.solved?{stars:limit-c.attempts.length+1,label:['A natural.','Sharp eye.','Great deduction.','Well reasoned.','Found the thread.','Just in time.'][c.attempts.length-1]}:null;
  const reveal=c.solved||exhausted;
  const timed=judgesTiming(c);
  const layout=c.assistLayout??'left';
  const assist=c.difficulty==='twisted'?{layout,suggestions:c.halfRugs?assistSuggestions:legacyAssistSuggestions,...(timed?{}:{conflicts:assistConflicts(c.halfRugs),coverage:assistConflicts(c.halfRugs,true),branches:branchesFor(layout)})}:undefined;
  const attempts=c.attempts.map(({policy,...a})=>{
   if(timed||!policy?.rules?.some(rule=>rule.phase))return a;
   return {...a,readback:describe(untimedPolicy(policy)),takes:a.takes.map(take=>take.pushAt===null?take:{...take,pushAt:pushTime})};
  });
  return {id:c.id,difficulty:c.difficulty,demos:c.demos,attempts,solved:c.solved,exhausted,limit,rank,...(previousPumpkinRules(c)?{previousPumpkinRules:true}:{}),...(timed?{timingMatters:true}:{}),...(assist?{assist}:{}),...(c.tutorial?{tutorial:true}:{}),...(reveal?{answer:describe(c.target),answerNote:answerNote(c.target.rules[0])}:{})};
 }
 const api={validPolicy,hypothesisKey,equivalentHypotheses,fire,matches,judgesTiming,fingerprint,createCase,createTutorialCase,testCase,publicCase,previousPumpkinRules,describe,assistAtom,assistHypothesis,scenarios,facts,atoms,sceneClear,pushTime,needsComparison,simpleColorPolicy,simpleExitPolicy,simplePumpkinOrderPolicy,simpleSceneryPolicy,normalizeLightCue,normalizeSceneryCue};
 if(typeof module!=='undefined')module.exports=api;root.MidnightInduction=api;
})(typeof globalThis!=='undefined'?globalThis:this);
