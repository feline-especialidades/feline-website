(function(root){
 'use strict';
 function create(options){
  const C=root.FelineSitterCore,D=root.FelineDates,$=id=>document.getElementById(id),frequency=$('ps-frequency'),dialog=$('ps-calendar');
  const selected=new Set();let activeKind='start';
  const notify=()=>{options.onEdit();options.onChange();},start=D.bind($('ps-start'),{onEdit:options.onEdit,onChange:options.onChange}),end=D.bind($('ps-end'),{onEdit:options.onEdit,onChange:options.onChange});
  function value(){return {mode:frequency.value,start:start.value,end:end.value,dates:[...selected].sort()};}
  function ready(){try{C.scheduleTotal(0,value(),options.config);return true;}catch(_){return false;}}
  function focusInvalid(){
   if(frequency.value==='specific'){$('ps-specific-heading').focus();return;}
   if(!start.validate())start.focus();else if(!end.validate()||end.value<start.value)end.focus();else start.focus();
  }
  function selectedSummary(){
   $('ps-specific-count').textContent=selected.size===1?'1 dia selecionado · 1 visita':selected.size+' dias selecionados · '+selected.size+' visitas';
   $('ps-specific-clear').disabled=!selected.size;
   const list=$('ps-selected-dates');list.replaceChildren();
   for(const iso of [...selected].sort()){
    const button=document.createElement('button');button.type='button';button.className='ps-selected-date';button.setAttribute('aria-label','Remover '+D.display(iso));button.textContent=D.display(iso)+' ×';
    button.addEventListener('click',()=>{selected.delete(iso);selectedSummary();multi.render();notify();(selected.size?$('ps-specific-clear'):$('ps-specific-heading')).focus({preventScroll:true});});list.append(button);
   }
  }
  function toggle(iso){
   $('ps-specific-status').textContent='';
   if(selected.has(iso))selected.delete(iso);
   else{const next=[...selected,iso];try{C.scheduleTotal(0,{mode:'specific',dates:next},options.config);}catch(error){$('ps-specific-status').textContent=error.message;return;}selected.add(iso);}
   selectedSummary();notify();
  }
  const multi=D.calendar($('ps-specific-calendar'),{multi:true,selected:()=>selected,select:toggle});
  const single=D.calendar($('ps-calendar-body'),{selected:()=>new Set([(activeKind==='start'?start:end).value].filter(Boolean)),min:()=>activeKind==='end'&&start.value?start.value:'1900-01-01',select:iso=>{(activeKind==='start'?start:end).set(iso);close();}});
  function close(){dialog.close();$('ps-'+activeKind+'-trigger').setAttribute('aria-expanded','false');$('ps-'+activeKind+'-trigger').focus({preventScroll:true});}
  function open(kind){activeKind=kind;const field=kind==='start'?start:end;$('ps-calendar-title').textContent=kind==='start'?'Data inicial das visitas':'Data final das visitas';single.show(field.value||(kind==='end'?start.value:'')||D.today());$('ps-'+kind+'-trigger').setAttribute('aria-expanded','true');dialog.showModal();single.focus();}
  $('ps-start-trigger').addEventListener('click',()=>open('start'));$('ps-end-trigger').addEventListener('click',()=>open('end'));$('ps-calendar-close').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}});
  const manual=D.bind($('ps-specific-date'),{onEdit(){}});
  $('ps-specific-add').addEventListener('click',()=>{if(!manual.validate()){manual.focus();return;}const iso=manual.value;if(!selected.has(iso))toggle(iso);multi.show(iso);if(selected.has(iso))manual.clear(false);});
  manual.input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('ps-specific-add').click();}});
  $('ps-specific-clear').addEventListener('click',()=>{selected.clear();$('ps-specific-status').textContent='';selectedSummary();multi.render();notify();});
  function changeFrequency(notifyChange=true){
   const specific=frequency.value==='specific';$('ps-date-range').hidden=specific;$('ps-specific-dates').hidden=!specific;
   $('ps-frequency-help').textContent=specific?'Uma visita em cada dia que você marcar. Clique novamente em uma data para desmarcar.':frequency.value==='alternate'?'Uma visita a cada dois dias, começando na data inicial. O cálculo considera somente os dias de atendimento.':frequency.value==='2'?'Duas visitas em cada dia do período, incluindo as datas inicial e final.':'Uma visita em cada dia do período, incluindo as datas inicial e final.';
   if(specific){multi.show([...selected].sort()[0]||start.value||D.today());selectedSummary();}
   if(notifyChange)notify();
  }
  frequency.addEventListener('change',()=>changeFrequency());changeFrequency(false);
  return {value,ready,focusInvalid,validate(){if(frequency.value==='specific')return ready();const first=start.validate(),last=end.validate();return first&&last&&ready();}};
 }
 root.FelineSitterSchedule=Object.freeze({create});
})(typeof window==='object'?window:globalThis);
