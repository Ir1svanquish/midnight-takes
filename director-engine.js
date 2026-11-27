(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.MidnightDirector=api})(globalThis,()=>{
 'use strict';
 const propIds=Object.freeze(['largePumpkin','mediumPumpkin','smallPumpkin']),entities=['pumpkin','chair',...propIds],lightFields=['x','y'],dressFields={rug:['width','length','x','y','skew']};
 const propDefaults={largePumpkin:{x:.02,y:.4},mediumPumpkin:{x:.95,y:.5},smallPumpkin:{x:.12,y:.65}};
 const neutral={rug:{width:.55,length:2/3,x:.5,y:3/7,skew:.5}};
 const steps={rug:{width:158,length:24,x:116,y:14,skew:60}};
 const castSteps={x:288,y:40},propSteps={x:310,y:46};
 const positionSteps=entity=>propIds.includes(entity)?propSteps:castSteps;
 const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),clone=x=>JSON.parse(JSON.stringify(x));
 const keys=(v,required,optional=[])=>obj(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
 const range=(n,min=0,max=1)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 const clamp=n=>Math.max(0,Math.min(1,n)),quantize=(n,steps)=>Math.round(clamp(n)*steps)/steps;
 const validColor=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)&&s.toLowerCase()!=='#000000';
 const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
 const hex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
 function color(s){const a=rgb(s),peak=Math.max(...a);return hex(a.map(v=>Math.max(40,Math.round(v/peak*255))))}
 function validState(s){return keys(s,[...entities,'light',...Object.keys(dressFields)])&&entities.every(e=>keys(s[e],e==='pumpkin'?['x','y','facing']:['x','y'])&&range(s[e].x)&&range(s[e].y))&&['left','right'].includes(s.pumpkin.facing)&&keys(s.light,['x','y','color'])&&lightFields.every(k=>range(s.light[k]))&&validColor(s.light.color)&&Object.entries(dressFields).every(([e,fields])=>keys(s[e],fields)&&fields.every(k=>range(s[e][k])))}
 function visible(s){const n=clone(s);for(const e of [...entities,'light']){const precision=positionSteps(e);n[e].x=quantize(n[e].x,precision.x);n[e].y=quantize(n[e].y,precision.y)}n.light.color=color(n.light.color);for(const [e,fields] of Object.entries(dressFields))for(const k of fields)n[e][k]=quantize(n[e][k],steps[e][k]);return n}
 function upgradeState(s){
  if(!obj(s))return null;const n=clone(s);delete n.banner;delete n.fog;for(const id of propIds)if(!(id in n))n[id]=clone(propDefaults[id]);
  if(keys(n.rug,['width','skew'])){const skew=(n.rug.skew-.5)*60;n.rug={...n.rug,length:2/3,x:.5+skew/232,y:3/7}}
  for(const e of Object.keys(dressFields))if(!(e in n))n[e]=clone(neutral[e]);
  if(!validColor(n.light?.color)){
   const old=['x','y','width','warmth','intensity'];if(!keys(n.light,old)||!old.every(k=>range(n.light[k])))return null;
   const w=n.light.warmth;n.light={x:n.light.x,y:n.light.y,color:hex([112+143*w,225-44*w,211-122*w])};
  }
  return validState(n)?visible(n):null;
 }
 function validCommands(ops){return Array.isArray(ops)&&ops.length>0&&ops.length<=8&&ops.every(o=>{
  if(!obj(o))return false;
  if(o.op==='face')return keys(o,['op','direction'])&&['left','right'].includes(o.direction);
  if(o.op==='rotate')return keys(o,['op','entity','direction','amount'])&&o.entity==='rug'&&['clockwise','counterclockwise'].includes(o.direction)&&range(o.amount);
  const fields=o.op==='move'?['x','y']:o.op==='light'?lightFields:o.op==='dress'&&typeof o.entity==='string'&&Object.hasOwn(dressFields,o.entity)?dressFields[o.entity]:null;
  if(!fields||o.op==='move'&&!entities.includes(o.entity))return false;
  const names=fields.flatMap(k=>[k,'d'+k]);if(o.op==='light'){
   names.push('color','tint','mix');
   if('tint'in o||'mix'in o)if(!validColor(o.tint)||!range(o.mix)||'color'in o)return false;
  }
  return keys(o,['move','dress'].includes(o.op)?['op','entity']:['op'],names)&&names.some(k=>k in o)&&(!('color'in o)||validColor(o.color))&&fields.every(k=>!(k in o&&'d'+k in o)&&(!(k in o)||range(o[k]))&&(!('d'+k in o)||range(o['d'+k],-1,1)));
 })}
 function random(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
 function hash(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
 // One round has a learnable tendency; small context-dependent variation is repeatable.
 function apply(s,ops,{seed=0,imperfect=false}={}){
  if(!validState(s)||!validCommands(ops))throw Error('Unsupported direction.');
  const next=clone(s),profile=random((seed^0x724cb9)>>>0),moveGain=.84+profile()*.36,lightGain=.88+profile()*.28;
  const canonical=ops.map(o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]])));
  const jitter=random(hash(JSON.stringify([seed,visible(s),canonical])));
  for(const o of ops){
   if(o.op==='face'){next.pumpkin.facing=o.direction;continue}
   if(o.op==='rotate'){const gain=imperfect?lightGain+(jitter()-.5)*.07:1;next.rug.skew=clamp(next.rug.skew+(o.direction==='clockwise'?-1:1)*o.amount*gain);continue}
   const dst=o.op==='light'?next.light:next[o.entity],fields=o.op==='move'?['x','y']:o.op==='light'?lightFields:dressFields[o.entity];
   for(const k of fields){
    const relative='d'+k;
    if(!(k in o)&&!(relative in o))continue;
    const delta=k in o?o[k]-dst[k]:o[relative];
    const gain=imperfect?(o.op==='move'?moveGain:lightGain)+(jitter()-.5)*.07:1;
    let position=clamp(dst[k]+delta*gain);
    if(imperfect&&o.op==='move'&&relative in o){
     const precision=positionSteps(o.entity)[k],start=quantize(dst[k],precision);
     // Keep intentional nudges visible without promoting negligible deltas to paid edits.
     if(Math.abs(delta)*precision>=.25&&quantize(position,precision)===start)position=clamp(start+Math.sign(delta)/precision);
    }
    dst[k]=position;
   }
   if(o.op==='light'&&(o.color||o.tint)){const from=rgb(dst.color),to=rgb(color(o.color||o.tint)),gain=(imperfect?lightGain+(jitter()-.5)*.04:1)*(o.tint?o.mix:1);dst.color=hex(from.map((v,i)=>v+(to[i]-v)*gain))}
  }
  return visible(next);
 }
 function lightDifference(a,b){
  // Output is fixed; apparent pool size follows its place on the floor.
  const sample=(l,x,y)=>{
   const t=Math.hypot((x-l.x)*288,(y-l.y)*40/.42)/lightGeometry(l).radius;
   const alpha=t>=1?0:t<.6?.88-.16*t/.6:t<.86?.72-.44*(t-.6)/.26:.28*(1-t)/.14;
   return rgb(l.color).map(c=>c/255*alpha);
  };
  let difference=0,energy=0;
  for(let row=0;row<7;row++)for(let col=0;col<25;col++){const p=sample(a,col/24,row/6),q=sample(b,col/24,row/6);for(let k=0;k<3;k++){difference+=Math.abs(p[k]-q[k]);energy+=Math.max(p[k],q[k])}}
  return energy?difference/energy:0;
 }
 // A shared foot-line scale makes front/back readable at native pixel size.
 // The reference foot line (198) still renders each sprite at its native size.
 const floorCamera=Object.freeze({x:240,horizon:134,focal:520,height:100});
 // Broad fabric reads with the flatter perspective of the stage artwork.
 // Its local plane stays shallow; the complete footprint scales with depth.
 const rugCamera=Object.freeze({x:240,horizon:-160,focal:1500,height:100});
 // The fixed rehearsal view needs a clearer trapezoid along the floorboards.
 const rehearsalRugCamera=Object.freeze({x:240,horizon:64,focal:1500,height:100});
 const inductionRugCamera=Object.freeze({x:240,horizon:166-78*.47/.53,focal:1500,height:100});
 function depthScale(y){return (y-floorCamera.horizon)/(198-floorCamera.horizon)}
 function castGeometry(entity,s){
  const x=Math.round(96+s.x*288),y=Math.round(177+s.y*40),scale=depthScale(y);
  const [w,h]=entity==='pumpkin'?[56,86]:[32,44],width=Math.round(w*scale),height=Math.round(h*scale);
  return {x,y,scale,width,height,left:Math.round(x-width/2),top:y-height};
 }
 function lightGeometry(s){const x=Math.round(96+s.x*288),y=Math.round(177+s.y*40),scale=depthScale(y);return {x,y,scale,radius:70*scale}}
 function floorProject(x,z,c=floorCamera){return [c.x+c.focal*x/z,c.horizon+c.focal*c.height/z]}
 function floorUnproject(x,y,c=floorCamera){return [(x-c.x)*c.height/(y-c.horizon),c.focal*c.height/(y-c.horizon)]}
 function rugGeometry(s,view='dressed'){
  if(view==='induction'){
   // Match the floorboards. Keep the near edge in front of the chair and ghost.
   const camera=inductionRugCamera,x=240,y=209,depth=24,center=floorUnproject(x,y,camera);
   const halfWidth=s.span*54*camera.height/(244-camera.horizon)/2,c=y-camera.horizon;
   const halfDepth=center[1]*depth/(c+Math.hypot(c,depth));
   const project=(u,v)=>floorProject((u*2-1)*halfWidth,center[1]+(1-v*2)*halfDepth,camera);
   return {x,y,depth,width:s.span*54*(y-camera.horizon)/(244-camera.horizon),scale:depthScale(y),angle:0,project,unproject:(px,py)=>floorUnproject(px,py,camera),corners:[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>project(u,v))};
  }
  // Physical dimensions are set at one reference depth, never recalculated
  // after moving the rug. Both axes rotate rigidly in the world floor plane.
  const camera=view==='rehearsal'?rehearsalRugCamera:rugCamera;
  const width=130+s.width*158,depth=12+s.length*20,x=182+s.x*116,y=187+s.y*17,scale=depthScale(y);
  const unproject=(px,py)=>floorUnproject(240+(px-240)/scale,198+(py-y)/scale,camera);
  const c=198-camera.horizon,z=floorUnproject(240,198,camera)[1],q=depth/(c+Math.hypot(c,depth));
  const halfWidth=width*(1-q)/2*z/camera.focal,halfDepth=z*q,center=unproject(x,y);
  const angle=(s.skew-.5)*Math.PI/7,cos=Math.cos(angle),sin=Math.sin(angle);
  const project=(u,v)=>{const a=(u*2-1)*halfWidth,b=(1-v*2)*halfDepth,p=floorProject(center[0]+a*cos-b*sin,center[1]+a*sin+b*cos,camera);return [240+(p[0]-240)*scale,y+(p[1]-198)*scale]};
  return {x,y,width,depth,scale,angle,project,unproject,corners:[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>project(u,v))};
 }
 const propSizes={largePumpkin:[34,32],mediumPumpkin:[30,30],smallPumpkin:[26,28]};
 function propGeometry(id,s){
  const x=70+s.x*310,y=174+s.y*46,scale=depthScale(y),[w,h]=propSizes[id];
  const width=Math.round(w*scale),height=Math.round(h*scale);
  return {x:Math.round(x),y:Math.round(y),width,height,left:Math.round(x-width/2),top:Math.round(y-height),scale};
 }
 const castBounds=s=>['pumpkin','chair'].map(entity=>castGeometry(entity,s[entity]));
 const separate=(a,b)=>a.left+a.width+5<b.left||b.left+b.width+5<a.left||a.top+a.height+4<b.top||b.top+b.height+4<a.top;
 function propsClear(s){
  const props=propIds.map(id=>propGeometry(id,s[id]));
  const cast=castBounds(s);
  return separate(cast[0],cast[1])&&props.every((a,i)=>cast.every(b=>separate(a,b))&&props.slice(i+1).every(b=>separate(a,b)));
 }
 function propDifference(a,b){return propIds.reduce((sum,id)=>{const p=propGeometry(id,a[id]),q=propGeometry(id,b[id]);return sum+Math.hypot(p.x-q.x,(p.y-q.y)*1.4,(p.width-q.width)*2)/310},0)/3}
 function rugDifference(a,b){const x=rugGeometry(a).corners,y=rugGeometry(b).corners;return x.reduce((n,p,i)=>n+Math.hypot(p[0]-y[i][0],(p[1]-y[i][1])*2),0)/4/140}
 // Restore the full penalty smoothly as a near miss becomes an obvious mismatch.
 function nearbyWeight(pixels,fullWeightAt){
  const t=clamp(pixels/fullWeightAt);
  return .08+.92*t*t*(3-2*t);
 }
 function lightLoss(a,b){
  const sampled=Math.pow(lightDifference(a,b),1.5);
  const offset=Math.hypot((a.x-b.x)*288,(a.y-b.y)*40/.42);
  if(offset===0||offset>=73)return sampled;
  // An aligned pair shares its light mask, so only the channel differences remain.
  const x=rgb(a.color),y=rgb(b.color);
  const colorDelta=x.reduce((sum,c,i)=>sum+Math.abs(c-y[i]),0);
  const colorEnergy=x.reduce((sum,c,i)=>sum+Math.max(c,y[i]),0);
  const positionLoss=Math.max(0,sampled-Math.pow(colorDelta/colorEnergy,1.5));
  return sampled-(1-nearbyWeight(offset,73))*positionLoss;
 }
 function similarity(a,b){
  const x=visible(a),y=visible(b),distance=(p,q)=>Math.hypot(p.x-q.x,(p.y-q.y)*.6)/Math.hypot(1,.6);
  const relative=s=>({x:(s.pumpkin.x-s.chair.x)/2,y:(s.pumpkin.y-s.chair.y)/2});
  const rug=rugDifference(x.rug,y.rug);
  const loss=.24*distance(x.pumpkin,y.pumpkin)+.20*distance(x.chair,y.chair)+.04*distance(relative(x),relative(y))+.035*Number(x.pumpkin.facing!==y.pumpkin.facing)
   +.245*lightLoss(x.light,y.light)+.24*rug*nearbyWeight(rug*140,35)+.18*propDifference(x,y);
  return 100*Math.exp(-3.6*loss);
 }
 // Keep the ledger in tenths of a point so each word has an exact fee.
 const scoreRules=Object.freeze({unitsPerPoint:10,maxPoints:1000,earlyBonus:.55,wordRates:Object.freeze([1,2,4,6]),wordBand:10,base:26,step:8,stepCap:10,penaltyMultiplier:2,lateFees:Object.freeze([0,0,0,0,0,0,24,56,96,144])});
 const roundRules=Object.freeze({standard:Object.freeze({directionLimit:10})});
 function countWords(text){return (String(text).match(/\d+\.\d+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)||[]).length}
 function wordCost(words){let left=Math.max(0,words),cost=0;for(const [i,rate] of scoreRules.wordRates.entries()){const n=i===scoreRules.wordRates.length-1?left:Math.min(left,scoreRules.wordBand);cost+=n*rate;left-=n}return cost}
 function cueCost(words,changes=0){const prior=Math.max(0,Math.floor(changes));return scoreRules.penaltyMultiplier*(scoreRules.base+scoreRules.step*Math.min(scoreRules.stepCap,prior)+wordCost(words))+scoreRules.lateFees[Math.min(9,prior)]}
 // Tiering restarts for each direction; a round's total word count loses that information.
 function totalCost(wordCounts=[]){return wordCounts.reduce((sum,words,i)=>sum+cueCost(words,i),0)}
 function score(similarity,paid=0,openingSimilarity=0){
  if(openingSimilarity>=100)return 0;
  const progress=clamp((similarity-openingSimilarity)/(100-openingSimilarity));
  const gross=scoreRules.maxPoints*scoreRules.unitsPerPoint*progress*(1+scoreRules.earlyBonus*(1-progress));
  return Math.max(0,Math.floor(gross)-paid);
 }
 function grade(s,target,paid=0,openingSimilarity=0){const q=Math.round(similarity(s,target)*10)/10;return {similarity:q,score:score(q,paid,openingSimilarity),cost:paid}}
 function generate(seed){
  const rnd=random(seed),between=(a,b)=>a+(b-a)*rnd();
  const palette=['#ffb548','#ff634f','#ee64ce','#ab7cff','#598aff','#45cbed','#4ee3ad','#a9e86b'];
  function shade(){const n=rnd()*palette.length,i=Math.floor(n),a=rgb(palette[i]),b=rgb(palette[(i+1)%palette.length]);return hex(a.map((v,k)=>v+(b[k]-v)*(n-i)))}
  function scene(){const px=between(.06,.94),choices=Array.from({length:241},(_,i)=>.08+i*.0035).filter(x=>Math.abs(x-px)>.2);
   return visible({...clone(propDefaults),pumpkin:{x:px,y:between(.08,.92),facing:rnd()<.5?'left':'right'},chair:{x:choices[Math.floor(rnd()*choices.length)],y:between(.08,.92)},light:{x:between(.03,.97),y:between(.05,.95),color:shade()},rug:{width:between(.04,.96),length:between(.04,.96),x:between(.04,.96),y:between(.04,.96),skew:between(.04,.96)}})
  }
  function scatter(s,ids){
   // Reject immovable overlap immediately rather than resampling unrelated props.
   const fixed=propIds.filter(id=>!ids.includes(id));
   if(fixed.some(id=>castBounds(s).some(b=>!separate(propGeometry(id,s[id]),b))))return null;
   for(let attempt=0;attempt<80;attempt++){for(const id of ids)s[id]={x:between(.02,.98),y:between(.02,.98)};s=visible(s);if(propsClear(s))return s}return null;
  }
  let target;while(!target)target=scatter(scene(),propIds);
  const shuffled=[...propIds];for(let j=shuffled.length-1;j>0;j--){const k=Math.floor(rnd()*(j+1));[shuffled[j],shuffled[k]]=[shuffled[k],shuffled[j]]}
  const changed=shuffled.slice(0,rnd()<.5?1:2);let initial;
  function separated(a,b){const moved=e=>Math.hypot((a[e].x-b[e].x)*288,(a[e].y-b[e].y)*40)>48;
   const ac=rugGeometry(a.rug).corners,bc=rugGeometry(b.rug).corners;
   const rug=ac.reduce((n,p,i)=>n+Math.hypot(p[0]-bc[i][0],p[1]-bc[i][1]),0)/4>30;
   return [moved('pumpkin'),moved('chair'),lightDifference(a.light,b.light)>.55,rug].filter(Boolean).length>=3;
  }
  for(let i=0;i<2048;i++){initial=scene();for(const id of propIds)initial[id]=clone(target[id]);initial=scatter(initial,changed);if(!initial||changed.some(id=>Math.hypot((initial[id].x-target[id].x)*310,(initial[id].y-target[id].y)*46)<42)||changed.every(id=>Math.abs(initial[id].y-target[id].y)<.4))continue;const q=similarity(initial,target);if(q>=20&&q<=48&&separated(initial,target))return {target,initial}}
  // Continue a deterministic stream if this target has no clean contrast.
  return generate((seed+0x9e3779b9)>>>0);
 }
 function legacyTarget(seed){
  // v4 targets were always the first scene drawn from this random stream.
  const rnd=random(seed),between=(a,b)=>a+(b-a)*rnd(),px=between(.06,.94),choices=Array.from({length:241},(_,i)=>.08+i*.0035).filter(x=>Math.abs(x-px)>.2);
  const s={pumpkin:{x:px,y:between(.08,.92),facing:rnd()<.5?'left':'right'},chair:{x:choices[Math.floor(rnd()*choices.length)],y:between(.08,.92)},light:{x:between(.03,.97),y:between(.05,.95),width:between(.12,.9),warmth:rnd(),intensity:between(.55,.95)}};
  s.light.warmth=quantize(s.light.warmth,50);return upgradeState(s);
 }
 function context(current,recent=[]){
  if(!validState(current)||!Array.isArray(recent)||recent.length>3)throw Error('Invalid working context.');
  return {current:clone(current),recent:recent.map(r=>{if(!obj(r)||typeof r.cue!=='string'||Array.from(r.cue).length>240||!validState(r.before)||!validState(r.after))throw Error('Invalid previous change.');return {cue:r.cue,before:clone(r.before),after:clone(r.after)}})};
 }
 function describe(before,after){
  const lines=[];
  for(const e of entities){const dx=after[e].x-before[e].x,dy=after[e].y-before[e].y;
   const movement=[];if(Math.abs(dx)>.001)movement.push((Math.abs(dx)<.04?'a touch ':Math.abs(dx)<.10?'a little ':'')+(dx>0?'right':'left'));
   if(Math.abs(dy)>.001)movement.push(dy>0?'closer to the audience':'further back');if(movement.length)lines.push(`Moved the ${e==='pumpkin'?'pumpkin actor':e.replace('Pumpkin',' pumpkin decoration')} ${movement.join(' and ')}.`)
  }
  if(before.pumpkin.facing!==after.pumpkin.facing)lines.push(`Turned the pumpkin actor ${after.pumpkin.facing}.`);
  {const a=before.light,b=after.light,changes=[];if(a.x!==b.x||a.y!==b.y)changes.push('shifted');if(a.color!==b.color)changes.push('color changed');if(changes.length)lines.push('Light '+changes.join(', ')+'.')}
  for(const [e,fields] of Object.entries(dressFields))if(fields.some(k=>before[e][k]!==after[e][k])){const labels={rug:{width:['narrower','wider'],length:['shorter','longer'],x:['further left','further right'],y:['further back','closer to the audience'],skew:['rotated clockwise','rotated counterclockwise']}};lines.push('Adjusted the '+e+': '+fields.filter(k=>before[e][k]!==after[e][k]).map(k=>labels[e][k][Number(after[e][k]>before[e][k])]).join(', ')+'.')}
  return lines.join(' ')||'No visible change this time. Try describing the adjustment differently.';
 }
 function inductionTimeline(take){
  if(!take?.departure)return {startAt:Infinity,exitAt:Infinity,beforeAt:1.4,afterAt:1.4,duration:3.6};
  const g=castGeometry('pumpkin',take.set.pumpkin),{direction,startAt,speed}=take.departure;
  // Walk the whole sprite past the wing. Never remove a still-visible actor.
  const endX=direction==='left'?-44*g.scale:480+44*g.scale;
  const walkTime=Math.abs(endX-g.x)/speed,exitAt=startAt+walkTime;
  return {startAt,exitAt,endX,beforeAt:startAt+walkTime*.28,afterAt:exitAt+.35,duration:exitAt+1.85};
 }
 function inductionPhase(take,at){return !Number.isFinite(at)?'still':at<inductionTimeline(take).exitAt?'before':'after'}
 const chairPushSeconds=.8;
 function inductionFrame(take,time=0){
  const set=clone(take.set),chair=castGeometry('chair',set.chair),pushAt=take.pushAt;
  const active=Number.isFinite(pushAt),travel=active?clamp((time-pushAt)/chairPushSeconds):0;
  const effort=active?clamp((time-pushAt+.4)/.4)*clamp((pushAt+1.1-time)/.3):0;
  const motion=32*travel,scale=chair.scale;
  set.chair.x+=motion/288;
  const timeline=inductionTimeline(take),start=castGeometry('pumpkin',set.pumpkin);
  const progress=take.departure?clamp((time-timeline.startAt)/(timeline.exitAt-timeline.startAt)):0;
  const distance=take.departure?Math.abs(timeline.endX-start.x)*progress:0;
  if(progress>0){set.pumpkin.x+=(take.departure.direction==='left'?-distance:distance)/288;set.pumpkin.facing=take.departure.direction}
  const actor={distance:distance/start.scale,hidden:progress>=1};
  const resolvedAt=active?pushAt+1.1:(take.temporal?timeline.afterAt+1:2.5);
  return {set,travel,actor,ghost:{x:chair.x-76*scale+6*scale*effort+motion,y:chair.y-66*scale,scale,angle:.07*effort,pose:effort?'reach':time>resolvedAt?(take.ok?'clean':'flub'):'idle'}};
 }
 return {inductionFrame,inductionTimeline,inductionPhase,chairPushSeconds,depthScale,castGeometry,lightGeometry,propIds,propGeometry,propsClear,floorProject,floorUnproject,rugGeometry,lightDifference,generate,validState,validCommands,apply,similarity,score,grade,describe,context,visible,wordCost,cueCost,totalCost,scoreRules,roundRules,countWords,upgradeState,legacyTarget};
});
