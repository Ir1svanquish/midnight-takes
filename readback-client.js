window.MidnightReadback=(()=>{
 let deadline=45000;
 async function status(){const res=await fetch('/api/status',{signal:AbortSignal.timeout(6000)});if(!res.ok)throw Error('The crew service is unavailable.');const info=await res.json();deadline=Math.min(155000,Math.max(5000,info.deadlineMs||45000));return info}
 async function read(data,signal){
  const timeout=AbortSignal.timeout(deadline);let res;
  try{res=await fetch('/api/readback',{method:'POST',headers:{'Content-Type':'application/json','X-Midnight-Readback':'1'},body:JSON.stringify(data),signal:signal?AbortSignal.any([signal,timeout]):timeout})}
  catch(e){if(timeout.aborted)throw Error('The crew took too long. Your set is unchanged. Try again.');if(signal?.aborted)throw e;throw Error('Connection lost. Your set is unchanged. Please retry.')}
  const reply=await res.json();if(!res.ok)throw Object.assign(Error(reply.error||'Readback unavailable. Please retry.'),{code:reply.code});return reply;
 }
 return {status,read};
})();
