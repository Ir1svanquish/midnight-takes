'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path');
const {validPolicy}=require('./cue-policy.js');
const D=require('./director-engine.js');
const I=require('./induction.js');
const {failure}=require('./readback-service.cjs');
const cuePrompt=require('./.kiro/agents/cue-reader.json').prompt;
const directorPrompt=require('./.kiro/agents/picture-reader.json').prompt;
const inductionPrompt=require('./.kiro/agents/induction-reader.json').prompt;
const promptFor=scene=>scene==='induction'?inductionPrompt:scene==='director'?directorPrompt:cuePrompt;
function payload(scene,cue,context={}){
 if(scene==='induction'){
  // These phrases locate the actor in the opening set; they do not set a push time.
  const openingHalf=/\b((?:pumpkin[ -]?(?:actor|man|person)|actor|character))\s+(?:starts|begins)(?:\s+out)?\s+(?:in|on|at)\s+(?:the\s+)?(front|back|rear)\s+half\b(?:\s+of\s+the\s+stage\b|(?!\s+of\b))/gi;
  const scenery=I.normalizeSceneryCue(cue).replace(openingHalf,(_,actor,half)=>actor+' is initially at the '+(half.toLowerCase()==='front'?'front':'back')+' of the stage');
  return {scene,cue:I.normalizeLightCue(scenery)};
 }
 if(scene!=='director')return {scene,cue};
 const checked=D.context(context.current,context.recent);
 const recent=checked.recent.map(r=>({...r,actualMoves:Object.keys(r.after).flatMap(entity=>{
  const delta={},halfBack={};for(const [field,value] of Object.entries(r.after[entity]))if(typeof value==='number'&&value!==r.before[entity][field]){delta['d'+field]=value-r.before[entity][field];halfBack['d'+field]=-delta['d'+field]/2}
  return Object.keys(delta).length?[{entity,delta,halfBack}]:[];
 })}));
 return {scene,current:checked.current,recent,cue};
}
function restoreExitConjunction(policy){
 if(!Array.isArray(policy?.rules)||policy.rules.length>4)return policy;
 return {...policy,rules:policy.rules.map(rule=>{
  const when=rule?.when;
  if(when?.field!=='exitDirection'||!['left','right'].includes(when.is)||Object.keys(when).length!==3||!Array.isArray(when.all)||when.all.length<1||when.all.length>2)return rule;
  // Some readbacks put the exit predicate alongside the AND array.
  return {...rule,when:{all:[...when.all,{field:'exitDirection',is:when.is}]}};
 })};
}
function parseResult(scene,text){
 const plain=text.replace(/\x1b\[[0-9;]*m/g,'').trim();const fence=/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i.exec(plain);
 let value;try{value=JSON.parse(fence?fence[1]:plain)}catch{throw failure('INVALID_RESPONSE','The crew returned an unreadable direction. Please try again.')}
 if(value?.unclear===true){const reason=scene==='director'&&['light-controls','unsupported','conflicting','ambiguous','pumpkin-ambiguous'].includes(value.reason)?value.reason:null;return reason?{unclear:true,reason}:{unclear:true}};
 if(scene==='director'&&Array.isArray(value?.commands))value.commands=value.commands.map(o=>{
  // Some readers use move for a lamp's position. This alias changes no intent.
  if(o?.op==='move'&&o.entity==='light'&&Object.keys(o).every(k=>['op','entity','x','y','dx','dy'].includes(k))){const {entity,...lamp}=o;return {...lamp,op:'light'}}
  return o;
 });
 if(scene==='director'&&value&&Object.keys(value).length===1&&D.validCommands(value.commands))return {commands:value.commands};
 if(scene==='induction'){
  const policy=restoreExitConjunction(value);
  if(I.validPolicy(policy))return {policy};
  throw failure('INVALID_RESPONSE','The ghost could not read the rule. Try rephrasing it.');
 }
 if(scene!=='director'&&validPolicy(scene,value))return {policy:value};
 throw failure('INVALID_RESPONSE','The crew returned an unsupported direction. Your set is unchanged.');
}
function stopTree(child){
 if(!child.pid)return;
 if(process.platform==='win32'){
  const killer=spawn('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore',shell:false});killer.on('error',()=>{try{child.kill()}catch{}});killer.unref();
 }else{try{process.kill(-child.pid,'SIGKILL')}catch{try{child.kill('SIGKILL')}catch{}}}
}
function runProcess(command,args,{signal,timeoutMs=65000,spawnImpl=spawn,stop=stopTree,cwd=__dirname,env=process.env,input}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(failure('CANCELLED','Readback cancelled.',499));
  let child,done=false,out='',err='';
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);if(error)stop(child);child.stdin?.destroy();error?reject(error):resolve(value)};
  const cancel=()=>finish(failure('CANCELLED','Readback cancelled.',499));
  try{child=spawnImpl(command,args,{cwd,env,windowsHide:true,detached:process.platform!=='win32',stdio:['pipe','pipe','pipe'],shell:false})}catch{return reject(failure('CLI_START','Kiro could not start. Check the local installation.'))}
  const timer=setTimeout(()=>finish(failure('READBACK_TIMEOUT','Kiro took too long. Try again.',504)),timeoutMs);
  signal?.addEventListener('abort',cancel,{once:true});
  child.stdout.on('data',part=>{out+=part;if(out.length>32768)finish(failure('RESPONSE_TOO_LARGE','The crew returned too much text. Please retry.'))});
  child.stderr.on('data',part=>{err=(err+part).slice(-4096)});
  child.on('error',()=>finish(failure('CLI_START','Kiro could not start. Check the local installation.')));
  child.on('close',code=>{
   if(code!==0){const text=out+' '+err;
    const message=/not logged|login required|not authenticated|sign in/i.test(text)?'Kiro needs a fresh sign-in on the host computer.':/INVALID_MODEL|model.+not available|Invalid model ID/i.test(text)?'The configured Kiro model is unavailable with this engine. Check the host configuration.':/throttl|rate.limit|quota|credits/i.test(text)?'Kiro is at its usage limit. Please try later.':'Kiro could not finish the readback. Please retry.';
    return finish(failure('CLI_FAILED',message));
   }
   finish(null,out);
  });
  child.stdin.on('error',()=>{});child.stdin.end(input||'');
 });
}
function kiroReader({model='minimax-m2.5',cli=process.env.MIDNIGHT_KIRO_CLI||(process.platform==='win32'?'kiro-cli.exe':'kiro-cli'),engine='v2'}={}){
 return async(scene,cue,context={},signal)=>{
  const agent=scene==='induction'?'induction-reader':scene==='director'?'picture-reader':'cue-reader';
  const args=['chat','--agent-engine',engine,'--agent',agent,'--model',model,'--no-interactive','--wrap','never'];
  const out=await runProcess(cli,args,{signal,input:JSON.stringify(payload(scene,cue,context))+'\n'});
  return parseResult(scene,out);
 };
}
function bedrockReader({region,model,token,fetchImpl=fetch}){
 if(!/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(region||''))throw Error('Set a valid AWS_REGION.');
 if(!model||!token)throw Error('Set MIDNIGHT_MODEL and AWS_BEARER_TOKEN_BEDROCK on the server.');
 const url=`https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/converse`;
 return async(scene,cue,context={},signal)=>{
  let res;
  try{res=await fetchImpl(url,{method:'POST',signal,redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({system:[{text:promptFor(scene)}],messages:[{role:'user',content:[{text:JSON.stringify(payload(scene,cue,context))}]}],inferenceConfig:{maxTokens:512,temperature:0}})})}
  catch(e){if(signal?.aborted)throw failure('CANCELLED','Readback cancelled.',499);throw failure('PROVIDER_NETWORK','The model service could not be reached. Try again.')}
  if(!res.ok){await res.body?.cancel();throw failure('PROVIDER_UNAVAILABLE',res.status===429?'The model service is busy. Please retry shortly.':'The model service is unavailable. Check its server configuration.',res.status===429?429:503)}
  let raw='';for await(const chunk of res.body){raw+=Buffer.from(chunk).toString('utf8');if(Buffer.byteLength(raw)>65536){await res.body.cancel().catch(()=>{});throw failure('RESPONSE_TOO_LARGE','The model returned too much text.')}}
  let data;try{data=JSON.parse(raw)}catch{throw failure('INVALID_RESPONSE','The model response was unreadable.')}
  const text=data.output?.message?.content?.filter(x=>typeof x.text==='string').map(x=>x.text).join('');
  if(!text)throw failure('INVALID_RESPONSE','The model returned no direction.');return parseResult(scene,text);
 };
}
function nebiusReader({model='zai-org/GLM-5.3-Flash',inductionModel,token,fetchImpl=fetch,reserveFallback=()=>true}){
 if(!token)throw Error('Set NEBIUS_API_KEY on the server.');
 return async(scene,cue,context={},signal)=>{
  const selected=scene==='induction'&&inductionModel?inductionModel:model;
  const send=requestedModel=>fetchImpl('https://api.tokenfactory.nebius.com/v1/chat/completions',{
   method:'POST',signal,redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
   body:JSON.stringify({model:requestedModel,messages:[{role:'system',content:promptFor(scene)},{role:'user',content:JSON.stringify(payload(scene,cue,context))}],temperature:0,max_tokens:scene==='director'?2560:1536,response_format:{type:'json_object'}})
  });
  let res;
  try{
   res=await send(selected);
   const fallback=res.status===403&&selected!==model?model:
    scene==='director'&&res.status>=500&&inductionModel!==selected?inductionModel:null;
   if(fallback&&!signal?.aborted&&reserveFallback()){
    await res.body?.cancel();
    res=await send(fallback);
   }
  }catch{if(signal?.aborted)throw failure('CANCELLED','Readback cancelled.',499);throw failure('PROVIDER_NETWORK','The crew could not connect. Try again.')}
  if(!res.ok){await res.body?.cancel();throw failure('PROVIDER_UNAVAILABLE',res.status===429?'The crew is busy. Please try again shortly.':res.status===401||res.status===403?'The model service needs attention on the server.':'The model service is unavailable. Please retry.',res.status===429?429:503)}
  let size=0;const chunks=[];for await(const chunk of res.body){size+=chunk.length;if(size>65536)throw failure('RESPONSE_TOO_LARGE','The model returned too much text.');chunks.push(Buffer.from(chunk))}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw failure('INVALID_RESPONSE','The model response was unreadable.')}
  const text=data.choices?.[0]?.message?.content;if(typeof text!=='string'||data.choices?.[0]?.finish_reason==='length')throw failure('INVALID_RESPONSE',scene==='induction'?'The ghost could not finish reading the rule. Try rephrasing it.':'The crew could not finish the direction. Retry or focus on fewer changes.');
  return parseResult(scene,text);
 };
}
module.exports={runProcess,stopTree,kiroReader,bedrockReader,nebiusReader,parseResult,payload,directorPrompt};
