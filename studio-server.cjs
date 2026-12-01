/* Stateless, bounded readback service. Credentials stay on the server. */
'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const crypto=require('node:crypto'),net=require('node:net');
const {validPolicy}=require('./cue-policy.js'),D=require('./director-engine.js');
const I=require('./induction.js');
const {Scheduler,Limiter,failure}=require('./readback-service.cjs');
const {kiroReader,bedrockReader,nebiusReader,openrouterBackup}=require('./model-provider.cjs');
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const {files,contentSecurityPolicy}=require('./public-files.cjs');
const loopback=host=>['localhost','127.0.0.1','::1','[::1]'].includes(host);
const historicalSubjects=new Map([
 ['chair','chair'],['actor','pumpkin'],['pumpkin actor','pumpkin'],['pumpkinman','pumpkin'],
 ...D.propIds.flatMap(id=>{
  const size=id.replace('Pumpkin','');
  return [[size+' pumpkin',id],[size+' floor pumpkin',id]];
 })
]);
function halfwayToPreviousSpot(cue,{current,recent}){
 const phrase=/^(?:move|slide|bring) (?:the )?(.+?) half[ -]?way back (?:to|towards?) (?:its |the )?(?:previous|old) (?:spot|position)[.!]?$/i.exec(cue.trim().replace(/\s+/g,' '));
 const entity=historicalSubjects.get(phrase?.[1].toLowerCase());
 if(!entity)return null;
 const lastMove=recent.findLast(({before,after})=>before[entity].x!==after[entity].x||before[entity].y!==after[entity].y);
 if(lastMove){
  const dx=(lastMove.before[entity].x-current[entity].x)/2,dy=(lastMove.before[entity].y-current[entity].y)/2;
  if(dx||dy)return {commands:[{op:'move',entity,...(dx?{dx}:{}),...(dy?{dy}:{})}]};
 }
 return {unclear:true,reason:'ambiguous'};
}
function pumpkinSubjectMismatch(cue,policy){
 // Guard explicit single-size references without trying to parse the rule.
 // Multiple sizes or anaphora such as "the small one" still go to the reader.
 const groups={large:/\b(?:large|big|largest|biggest)\b/i,medium:/\b(?:medium(?:[ -]sized)?|middle[ -]sized)\b/i,small:/\b(?:small|little|smallest|tiny)\b/i};
 const mentioned=Object.keys(groups).filter(k=>groups[k].test(cue));
 if(mentioned.length!==1||!new RegExp(groups[mentioned[0]].source+'(?:\\s+(?:floor|decorative|decoration)){0,2}\\s+pumpkins?\\b','i').test(cue))return false;
 const allowed=mentioned[0]+'PumpkinDepth';
 return policy.rules.some(r=>I.atoms(r.when).some(a=>/^(large|medium|small)PumpkinDepth$/.test(a.field)&&a.field!==allowed||a.field==='largeAheadOfSmall'||a.field.includes('Vs')));
}
function exitReadbackIssue(cue,policy,checkTiming){
 const directionalExit=/\b(?:(after|once|before|as|while)\s+(?:the\s+)?(?:pumpkin[ -]?(?:actor|man|person)|actor|character|performer|he|they)\s+(?:has\s+)?)?(?:exit(?:s|ed|ing)?|leav(?:e|es|ing)|walk(?:s|ing)?\s+off|depart(?:s|ing)?)(?:\s+(?:to|towards?|on|via|through))?(?:\s+the)?\s+(left|right)\b/gi;
 const cues=[...cue.matchAll(directionalExit)];
 if(cues.length!==1)return null;
 const [,timing,side]=cues[0];
 const matches=policy.rules.filter(rule=>I.atoms(rule.when).some(a=>a.field==='exitDirection'&&a.is===side.toLowerCase()));
 if(!matches.length)return 'exit-omitted';
 if(!timing||!checkTiming)return null;
 const phase=/^(after|once)$/i.test(timing)?'after':'before';
 return matches.some(rule=>(rule.phase??'before')===phase)?null:'exit-timing';
}
const rugDepth=/\brug(?:['’]s)?\b(?:(?!\b(?:and|or|otherwise|with|but|while|when|actor|pumpkins?|chair|light|lighting)\b)[^.!?,;]){0,90}\b(?:thick(?:ness)?|deep|depth|fore[- ]aft|front[- ]to[- ]back)\b|\b(?:thickness|depth|front[- ]to[- ]back)\s+of\s+(?:the\s+)?rug\b/i;
function integer(env,key,otherwise,min,max){const raw=env[key];if(raw===undefined||raw==='')return otherwise;const n=Number(raw);if(!Number.isInteger(n)||n<min||n>max)throw Error(key+' is outside its allowed range.');return n}
function configuration(env=process.env){
 const provider=env.MIDNIGHT_PROVIDER||'kiro',port=integer(env,'MIDNIGHT_PORT',8767,1,65535),bind=env.MIDNIGHT_BIND||'127.0.0.1';
 if(!['kiro','bedrock','nebius'].includes(provider))throw Error('Unknown MIDNIGHT_PROVIDER.');
 const origin=env.MIDNIGHT_ORIGIN||'http://127.0.0.1:'+port,u=new URL(origin);
 if(u.origin!==origin||u.username||u.password)throw Error('MIDNIGHT_ORIGIN must be an exact origin without a path.');
 const external=!loopback(bind)||!loopback(u.hostname);
 if(external&&(provider==='kiro'||u.protocol!=='https:'||!env.MIDNIGHT_SESSION_SECRET||env.MIDNIGHT_SESSION_SECRET.length<32))throw Error('Public hosting requires an API provider, HTTPS origin and a session secret of at least 32 characters.');
 const timeoutMs=integer(env,'MIDNIGHT_TIMEOUT_MS',provider==='kiro'?65000:25000,1000,120000);
 return {provider,port,bind,origin,secret:env.MIDNIGHT_SESSION_SECRET,model:env.MIDNIGHT_MODEL||(provider==='kiro'?'minimax-m2.5':provider==='nebius'?'zai-org/GLM-5.3-Flash':''),
  concurrency:integer(env,'MIDNIGHT_CONCURRENCY',provider==='kiro'?2:8,1,32),maxQueue:integer(env,'MIDNIGHT_MAX_QUEUE',24,0,200),timeoutMs,primaryTimeoutMs:Math.min(11000,Math.floor(timeoutMs/2)),queueMs:integer(env,'MIDNIGHT_QUEUE_MS',15000,1000,30000),
  perPlayer:integer(env,'MIDNIGHT_PLAYER_PER_MINUTE',12,1,120),perAddress:integer(env,'MIDNIGHT_IP_PER_MINUTE',120,1,1000),hourly:integer(env,'MIDNIGHT_HOURLY_CALLS',300,1,100000),trustProxy:env.MIDNIGHT_TRUST_PROXY==='loopback'};
}
function makeServer(reader,endpoint='http://127.0.0.1:8767',options={}){
 const config={provider:'custom',concurrency:2,maxQueue:12,timeoutMs:65000,queueMs:15000,perPlayer:12,perAddress:120,hourly:300,...options};
 if(!reader)reader=kiroReader();
 const scheduler=new Scheduler(config),cache=new Map(),secret=config.secret||crypto.randomBytes(32).toString('hex');
 const cases=options.caseStore||new Map(),pendingReads=new Map();
 function getCase(player,create=false,difficulty='standard',tutorial=false){
  const now=Date.now(),old=cases.get(player);
  if(old&&old.until>now&&!create){old.until=now+21600000;cases.set(player,old);return old}
  if(options.caseStore)cases.prune(now,player);
  else{
   if(old)cases.delete(player);
   for(const [key,value] of cases)if(value.until<=now)cases.delete(key);
   if(cases.size>=500)cases.delete(cases.keys().next().value);
  }
  const c=tutorial?I.createTutorialCase():I.createCase(crypto.randomBytes(4).readUInt32LE(),difficulty);c.id=crypto.randomUUID();c.until=Date.now()+21600000;cases.set(player,c);return c;
 }
 const players=new Limiter(config.perPlayer,60000),addresses=new Limiter(config.perAddress,60000),budget=options.budget||new Limiter(config.hourly,3600000,1);
 const secure=new URL(endpoint).protocol==='https:';
 const signature=text=>crypto.createHmac('sha256',secret).update(text).digest('base64url');
 function session(req,res,create=false){
  const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('midnight_session='))?.slice(17);
  if(cookie&&cookie.length<200){const parts=cookie.split('.');if(parts.length===3){const raw=parts[0]+'.'+parts[1],sig=signature(raw),a=Buffer.from(parts[2]),b=Buffer.from(sig);if(/^[a-f0-9]{32}$/.test(parts[0])&&Number(parts[1])>Date.now()&&a.length===b.length&&crypto.timingSafeEqual(a,b))return parts[0]}}
  if(!create)return null;
  const id=crypto.randomBytes(16).toString('hex'),raw=id+'.'+(Date.now()+86400000);
  res.setHeader('Set-Cookie','midnight_session='+raw+'.'+signature(raw)+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400'+(secure?'; Secure':''));return id;
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
  const json=(status,data)=>{if(res.destroyed||res.writableEnded)return;if(status===429)res.setHeader('Retry-After','5');res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
  if(req.headers.host!==new URL(endpoint).host)return json(403,{error:'Use the configured game address.'});
  if(req.method==='GET'&&req.url==='/api/status'){
   session(req,res,true);return json(200,{ready:true,reader:config.provider==='kiro'?'kiro':'cloud',...scheduler.stats(),deadlineMs:config.timeoutMs+config.queueMs+3000});
  }
  if(req.method==='GET'&&req.url==='/api/til'){
   try{return json(200,{case:I.publicCase(getCase(session(req,res,true)))})}
   catch{return json(503,{error:'The studio could not load this round. Please retry.',code:'CASE_UNAVAILABLE'})}
  }
  if(req.method==='POST'&&['/api/readback','/api/til/new','/api/til/cancel'].includes(req.url)){
   if(req.headers.origin!==endpoint||req.headers['x-midnight-readback']!=='1'||req.headers['content-type']!=='application/json')return json(403,{error:'Use the director console.'});
   const player=session(req,res);if(!player)return json(401,{error:'Your session expired. Reload the page to continue.'});
   let address=options.addressFor?.(req)||req.socket.remoteAddress;
   if(config.trustProxy&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(address)){const forwarded=req.headers['x-forwarded-for'];if(typeof forwarded==='string'&&net.isIP(forwarded.trim()))address=forwarded.trim()}
   if(!addresses.take(address)||!players.take(player))return json(429,{error:'Too many readbacks. Give the crew a moment.',code:'RATE_LIMIT'});
   try{
    let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)return json(413,{error:'Cue context too long.'});chunks.push(chunk)}
    let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(400,{error:'Invalid request.'})}
    if(req.url==='/api/til/cancel'){
     const c=cases.get(player);if(!c||c.id!==data?.caseId)return json(409,{error:'This case changed. Reconnect to continue.'});
     const pending=pendingReads.get(player);if(pending?.caseId===c.id)pending.controller.abort();
     return json(200,{case:I.publicCase(c)});
    }
    if(req.url==='/api/til/new'){
     if(!['first','standard','twisted'].includes(data?.difficulty))return json(400,{error:'Choose a difficulty.'});
     const tutorial=data.tutorial===true,current=cases.get(player);
     if(tutorial&&data.difficulty!=='first')return json(400,{error:'The tutorial is on Easy.'});
     if(current&&current.until>Date.now()&&!current.solved&&!I.publicCase(current).exhausted){
      if(current.tutorial&&tutorial)return json(200,{case:I.publicCase(getCase(player))});
      if(current.tutorial||current.attempts.length>0)return json(409,{error:'Finish this round before starting another.'});
     }
     return json(200,{case:I.publicCase(getCase(player,true,data.difficulty,tutorial))});
    }
    const cap=data?.scene==='induction'?600:data?.scene==='director'?240:100;
    const useAssist=data?.scene==='induction'&&Object.hasOwn(data,'assist');
    if(!data||!['studio','lost','director','induction'].includes(data.scene)||!useAssist&&(typeof data.cue!=='string'||!data.cue.trim()||Array.from(data.cue).length>cap))return json(400,{error:'Write a cue of 1–'+cap+' characters.'});
    let inductionCase,assisted;
    if(data.scene==='induction'){
     inductionCase=cases.get(player);
     if(!inductionCase||inductionCase.until<=Date.now()||inductionCase.id!==data.caseId)return json(409,{error:'This case has changed or expired. Reload to continue.'});
     if(useAssist){
      if(inductionCase.difficulty!=='twisted')return json(400,{error:'Rule assist is available on Hard.'});
      const layout=inductionCase.assistLayout??'left';
      if((data.assist?.layout??'left')!==layout)return json(409,{error:'Reload to use this round’s rule layout.'});
      const timingMatters=I.judgesTiming(inductionCase);
      assisted=I.assistHypothesis(data.assist,layout,timingMatters);
      if(!assisted)return json(400,{error:'Fill each condition and choose both operators'+(timingMatters?' and when to push.':'.')});
      data.cue=assisted.cue;
     }
     const last=inductionCase.attempts.at(-1);
     if(last&&last.number===data.attempt+1&&last.cue===data.cue)return json(200,{case:I.publicCase(inductionCase),replayed:true});
     if(!Number.isInteger(data.attempt)||data.attempt!==inductionCase.attempts.length)return json(409,{error:'A newer test is ready. Reload to continue.'});
     if(inductionCase.solved||I.publicCase(inductionCase).exhausted)return json(409,{error:'This round is complete. Start a new round.'});
     if(!useAssist&&last?.cue.trim()===data.cue.trim())return json(400,{error:'Revise your rule before testing five new takes.'});
    }
    if(data.scene==='director'&&!D.validState(data.current))return json(400,{error:'The working set is invalid. Reload the page.'});
    const {scene,cue}=data;let context={};
    const checkTiming=inductionCase&&I.judgesTiming(inductionCase);
    const sceneryCue=inductionCase?I.normalizeSceneryCue(cue):'';
    if(inductionCase&&(assisted?assisted.slots.some(slot=>rugDepth.test(slot.text)):rugDepth.test(sceneryCue)))return json(200,{unclear:true,reason:'rug-depth'});
    const assistIssue=assisted?.conditionIssue(assisted.slots.map(slot=>slot.local),inductionCase.halfRugs);
    if(assistIssue)return json(200,{unclear:true,reason:assistIssue,cached:false});
    if(scene==='director')try{context=D.context(data.current,data.recent)}catch{return json(400,{error:'The previous scene context is invalid. Reload the page.'})}
    if(scene==='director'){
     const correction=halfwayToPreviousSpot(cue,context);
     if(correction)return json(200,{...correction,cached:false});
    }
    const key=JSON.stringify([player,scene,cue,context]);const hit=cache.get(key);
    if(scene!=='induction'&&hit&&hit.until>Date.now())return json(200,{...hit.result,cached:true});
    if(inductionCase&&pendingReads.has(player))return json(429,{error:'Your previous readback is still running.',code:'PLAYER_BUSY'});
    const controller=new AbortController();const cancel=()=>{if(!res.writableEnded)controller.abort()};res.on('close',cancel);
    if(inductionCase)pendingReads.set(player,{caseId:inductionCase.id,controller});
    try{
     const localPolicy=assisted?assisted.combine(assisted.slots.map(slot=>slot.local)):inductionCase&&(I.simpleColorPolicy(sceneryCue)||I.simpleExitPolicy(sceneryCue)||I.simplePumpkinOrderPolicy(sceneryCue)||I.simpleSceneryPolicy(sceneryCue));
     const result=localPolicy?{policy:localPolicy}:await scheduler.run(player,async signal=>{
      const read=text=>{
       if(!budget.take('model'))throw failure('BUDGET_LIMIT','The studio has reached its hourly readback budget. Try later.',429);
       return reader(scene,text,context,signal);
      };
      if(assisted){
       const conditions=[];
       for(const slot of assisted.slots){
        let condition=slot.local;
        if(!condition){
         const {policy}=await read(slot.cue);
         if(policy?.rules?.length===1&&!pumpkinSubjectMismatch(slot.text,policy)&&!exitReadbackIssue(slot.text,policy,checkTiming))condition=I.assistAtom(policy.rules[0]);
         if(!condition)return {unclear:true,reason:'assist-slot-'+(conditions.length+1)};
        }
        conditions.push(condition);
       }
       const reason=assisted.conditionIssue(conditions,inductionCase.halfRugs);
       if(reason)return {unclear:true,reason};
       return {policy:assisted.combine(conditions)};
      }
      const r=await read(cue);
      if(r?.unclear===true)return scene==='director'&&['light-controls','unsupported','conflicting','ambiguous','pumpkin-ambiguous'].includes(r.reason)?{unclear:true,reason:r.reason}:{unclear:true};
      if(scene==='director'&&D.validCommands(r?.commands))return {commands:r.commands};
      if(scene==='induction'&&I.validPolicy(r?.policy)){
       if(pumpkinSubjectMismatch(sceneryCue,r.policy))return {unclear:true,reason:'subject-mismatch'};
       const reason=exitReadbackIssue(sceneryCue,r.policy,checkTiming);
       if(reason)return {unclear:true,reason};
       return {policy:r.policy};
      }
      if(scene!=='director'&&validPolicy(scene,r?.policy))return {policy:r.policy};
      throw failure('INVALID_RESPONSE','The crew returned an unsupported direction. Please retry.');
     },controller.signal);
     if(scene==='induction'&&!result.unclear){
      if(controller.signal.aborted||cases.get(player)?.id!==inductionCase.id)throw failure('STALE_CASE','This case changed while the cue was being read. Reload to continue.',409);
      if(!I.previousPumpkinRules(inductionCase)&&result.policy.rules.some(rule=>I.atoms(rule.when).some(atom=>atom.field==='largeAheadOfSmall')))return json(200,{unclear:true,reason:'pumpkin-relative-depth'});
      const temporal=I.judgesTiming(inductionCase),halfRugs=inductionCase.halfRugs;
      if(inductionCase.attempts.some(a=>I.validPolicy(a.policy)&&I.equivalentHypotheses(a.policy,result.policy,temporal,halfRugs)))return json(200,{unclear:true,reason:'unchanged-rule'});
      I.testCase(inductionCase,result.policy,cue);inductionCase.until=Date.now()+21600000;
      cases.set(player,inductionCase);
      return json(200,{case:I.publicCase(inductionCase)});
     }
     if(!result.unclear){if(cache.size>=500)cache.delete(cache.keys().next().value);cache.set(key,{result,until:Date.now()+300000})}
     return json(200,{...result,cached:false});
    }finally{res.removeListener('close',cancel);if(pendingReads.get(player)?.controller===controller)pendingReads.delete(player)}
   }catch(e){return json(e.status||503,{error:e.code?e.message:'Readback unavailable. Please retry.',code:e.code||'READBACK_FAILED'})}
  }
  const pathname=req.url.split('?',1)[0];
  const name=pathname==='/'?'rehearsal.html':pathname.slice(1);
  if(req.method!=='GET'||!files.has(name))return json(404,{error:'Not found.'});
  try{const bytes=await fs.readFile(path.join(__dirname,name));res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-cache','Content-Security-Policy':contentSecurityPolicy});res.end(bytes)}catch{json(404,{error:'Missing game asset.'})}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 return server;
}
const invoke=kiroReader();
module.exports={makeServer,invoke,configuration};
if(require.main===module){
 const config=configuration(),budget=new Limiter(config.hourly,3600000,1);
 const reader=config.provider==='nebius'?nebiusReader({
  model:config.model,inductionModel:process.env.MIDNIGHT_INDUCTION_MODEL,token:process.env.NEBIUS_API_KEY,
  openrouter:openrouterBackup(process.env),primaryTimeoutMs:config.primaryTimeoutMs,reserveFallback:()=>budget.take('model'),
 }):config.provider==='bedrock'?bedrockReader({region:process.env.AWS_REGION,model:config.model,token:process.env.AWS_BEARER_TOKEN_BEDROCK}):kiroReader({model:config.model,engine:process.env.MIDNIGHT_KIRO_ENGINE||'v2'});
 makeServer(reader,config.origin,{...config,budget}).listen(config.port,config.bind,()=>console.log('Midnight Takes: '+config.origin+' ('+config.concurrency+' readback slots)'));
}

