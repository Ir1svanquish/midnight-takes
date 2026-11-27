(()=>{
 'use strict';
 const progress=globalThis.MidnightProgress;
 document.body.insertAdjacentHTML('beforeend',`
  <dialog id="screening-record" class="screening-record" aria-labelledby="record-title">
   <div class="record-heading">
    <h2 id="record-title">Screening record</h2>
    <form method="dialog"><button type="submit" class="record-close" autofocus>Close</button></form>
   </div>
   <div class="record-modes">
    <section class="record-mode" aria-labelledby="record-til-title">
     <h3 id="record-til-title">Take It Literally</h3>
     <dl id="record-til"></dl>
    </section>
    <section class="record-mode" aria-labelledby="record-bts-title">
     <h3 id="record-bts-title">Behind the Scene</h3>
     <dl id="record-bts"></dl>
    </section>
   </div>
   <section class="record-recent" aria-labelledby="record-recent-title">
    <h3 id="record-recent-title">Recent rounds</h3>
    <p id="record-empty">Finish a round to add it to your record.</p>
    <table id="record-table" hidden>
     <thead><tr><th scope="col">Round</th><th scope="col">Result</th><th scope="col">Used</th><th scope="col">Score</th></tr></thead>
     <tbody></tbody>
    </table>
   </section>
   <p class="record-note" id="record-note">Completed rounds are saved in this browser.</p>
  </dialog>`);
 const dialog=document.getElementById('screening-record');
 const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
 const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'});
 const levels={first:'Easy',standard:'Medium',twisted:'Hard'};
 const format=(n,suffix='')=>n===null?'—':number.format(n)+suffix;
 function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
 function metrics(id,rows){
  document.getElementById(id).replaceChildren(...rows.map(([label,value,tone])=>{
   const field=document.createElement('div'),amount=node('dd',value);
   if(tone)amount.className=tone;
   field.append(node('dt',label),amount);return field;
  }));
 }
 function refresh(){
  const {available,til,bts,recent}=progress.report();
  metrics('record-til',[
   ['Solved',format(til.solved),'record-good'],['Unsolved',format(til.unsolved)],
   ['Avg. guesses',format(til.averageGuesses)],['Avg. final match',format(til.averageMatch,' / 5')],
  ]);
  metrics('record-bts',[
   ['Wrapped',format(bts.rounds)],['Best score',format(bts.bestScore),'record-accent'],
   ['Avg. directions',format(bts.averageDirections)],['Avg. score',format(bts.averageScore,' / 1,000')],
  ]);
  document.getElementById('record-empty').hidden=recent.length>0;
  document.getElementById('record-table').hidden=recent.length===0;
  document.getElementById('record-note').textContent=available?'Completed rounds are saved in this browser.':'Browser storage is unavailable.';
  dialog.querySelector('tbody').replaceChildren(...recent.map(entry=>{
   const til=entry.mode==='til',row=document.createElement('tr'),round=document.createElement('td');
   const detail=entry.tutorial?'Tutorial':levels[entry.difficulty];
   const result=node('td',til?(entry.solved?'Solved':'Unsolved'):'Wrapped');
   if(til&&entry.solved)result.className='record-good';
   round.append(node('span',til?'Take It Literally':'Behind the Scene'),node('small',(til?detail+' · ':'')+date.format(entry.endedAt)));
   const score=node('td',format(til?entry.match:entry.score,til?' / 5':''));
   if(!til)score.append(node('small',format(entry.similarity,'% match')));
   row.append(round,result,node('td',entry.attempts+(til?' / 6':' / 10')),score);
   return row;
  }));
 }
 for(const selector of ['header .mode-controls','.prep-mode-row']){
  const button=node('button','Stats');button.type='button';button.className='studio-stats';
  button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls',dialog.id);
  button.onclick=()=>{
   refresh();dialog.showModal();document.dispatchEvent(new Event('stats:open'));
  };
  document.querySelector(selector).append(button);
 }
 dialog.addEventListener('close',()=>document.dispatchEvent(new Event('stats:close')));
 addEventListener('stats:recorded',()=>{if(dialog.open)refresh()});
 addEventListener('storage',event=>{if(dialog.open&&(event.key===null||event.key.startsWith(progress.prefix)))refresh()});
})();
