(function(root){
 'use strict';
 const DAY=86400000;
 function parseISO(value){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!m)return '';
  const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),date=new Date(Date.UTC(y,mo-1,d,12));
  return y>=1900&&y<=2099&&date.getUTCFullYear()===y&&date.getUTCMonth()===mo-1&&date.getUTCDate()===d?m[0]:'';
 }
 function parseText(value){
  const text=String(value||'').trim();if(parseISO(text))return text;
  const m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(text)||/^(\d{2})(\d{2})(\d{4})$/.exec(text);
  return m?parseISO(m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')):'';
 }
 function display(iso){return parseISO(iso)?iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4):'';}
 function date(iso){return new Date(iso+'T12:00:00Z');}
 function add(iso,n){return new Date(date(iso).getTime()+n*DAY).toISOString().slice(0,10);}
 function today(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');}
 function bind(hidden,options={}){
  const input=document.getElementById(hidden.id+'-text'),error=document.getElementById(hidden.id+'-error');
  function message(){const iso=parseText(input.value);return !input.value.trim()?'Informe a data.':!iso?'Digite uma data válida no formato dd/mm/aaaa.':options.validate?.(iso)||'';}
  function sync(notify=true){
   const iso=parseText(input.value),issue=iso?options.validate?.(iso)||'':'';
   hidden.value=iso&&!issue?iso:'';input.removeAttribute('aria-invalid');error.textContent='';
   if(notify){options.onEdit?.();if(hidden.value)options.onChange?.(hidden.value);}
  }
  function validate(){sync(false);const issue=message();error.textContent=issue;input.setAttribute('aria-invalid',String(!!issue));return !issue;}
  input.addEventListener('input',()=>sync());
  input.addEventListener('change',()=>sync());
  input.addEventListener('blur',()=>{sync(false);if(hidden.value)input.value=display(hidden.value);if(input.value.trim())validate();});
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){sync(false);if(hidden.value)input.value=display(hidden.value);}});
  sync(false);return {input,hidden,validate,get value(){return hidden.value;},set(iso,notify=true){if(!parseISO(iso))throw new Error('Data inválida.');input.value=display(iso);sync(notify);return !!hidden.value;},clear(notify=true){input.value='';sync(notify);},focus(){input.focus();}};
 }
 function calendar(container,options){
  const min=()=>typeof options.min==='function'?options.min():options.min||'1900-01-01',max=()=>typeof options.max==='function'?options.max():options.max||'2099-12-31';
  let current=today(),viewYear=date(current).getUTCFullYear(),viewMonth=date(current).getUTCMonth();
  const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'long'}).format(new Date(Date.UTC(2026,i,1))));
  container.innerHTML='<div class="fc-nav"><button type="button" data-fc-prev aria-label="Mês anterior">‹</button><p class="fc-month" aria-live="polite"></p><button type="button" data-fc-next aria-label="Próximo mês">›</button></div><div class="fc-selects"><label><span class="sr-only">Mês do calendário</span><select data-fc-month aria-label="Mês do calendário"></select></label><label><span class="sr-only">Ano do calendário</span><select data-fc-year aria-label="Ano do calendário"></select></label></div><div class="fc-weekdays" aria-hidden="true"><span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span></div><div class="fc-days" role="group"></div>';
  const $=s=>container.querySelector(s),grid=$('.fc-days'),monthSelect=$('[data-fc-month]'),yearSelect=$('[data-fc-year]');
  const disabled=iso=>iso<min()||iso>max()||!!options.disabled?.(iso);
  function render(focusDate,keepScroll=false){
   const first=viewYear+'-'+String(viewMonth+1).padStart(2,'0')+'-01',last=new Date(Date.UTC(viewYear,viewMonth+1,0,12)).toISOString().slice(0,10),selected=options.selected();
   $('.fc-month').textContent=months[viewMonth]+' de '+viewYear;grid.setAttribute('aria-label',months[viewMonth]+' de '+viewYear);
   monthSelect.replaceChildren();yearSelect.replaceChildren();
   months.forEach((label,i)=>{const o=document.createElement('option');o.value=i;o.textContent=label;o.selected=i===viewMonth;const a=new Date(Date.UTC(viewYear,i,1,12)).toISOString().slice(0,10),b=new Date(Date.UTC(viewYear,i+1,0,12)).toISOString().slice(0,10);o.disabled=b<min()||a>max();monthSelect.append(o);});
   for(let y=Number(min().slice(0,4));y<=Number(max().slice(0,4));y++){const o=document.createElement('option');o.value=y;o.textContent=y;o.selected=y===viewYear;yearSelect.append(o);}
   $('[data-fc-prev]').disabled=first.slice(0,7)<=min().slice(0,7);$('[data-fc-next]').disabled=last.slice(0,7)>=max().slice(0,7);
   grid.replaceChildren();for(let i=0;i<date(first).getUTCDay();i++){const empty=document.createElement('span');empty.setAttribute('aria-hidden','true');grid.append(empty);}
   let preferred=null,firstEnabled=null;
   for(let n=1;n<=date(last).getUTCDate();n++){
    const iso=first.slice(0,8)+String(n).padStart(2,'0'),button=document.createElement('button');button.type='button';button.className='fc-day';button.dataset.date=iso;button.textContent=n;button.disabled=disabled(iso);button.tabIndex=-1;button.setAttribute('aria-pressed',String(selected.has(iso)));
    button.setAttribute('aria-label',new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(date(iso)));if(iso===today())button.setAttribute('aria-current','date');
    if(!button.disabled){firstEnabled||=button;if(iso===(focusDate||current))preferred=button;}
    button.addEventListener('click',()=>{current=iso;options.select(iso);render(options.multi?iso:undefined,true);});grid.append(button);
   }
   const target=preferred||firstEnabled;if(target){target.tabIndex=0;if(focusDate)target.focus({preventScroll:keepScroll});}
  }
  function show(iso){if(!parseISO(iso))iso=today();if(iso<min())iso=min();if(iso>max())iso=max();current=iso;viewYear=date(iso).getUTCFullYear();viewMonth=date(iso).getUTCMonth();render();}
  function shift(n,focus=false){const d=new Date(Date.UTC(viewYear,viewMonth+n,1,12));viewYear=d.getUTCFullYear();viewMonth=d.getUTCMonth();render(focus?d.toISOString().slice(0,10):undefined);}
  $('[data-fc-prev]').addEventListener('click',()=>shift(-1));$('[data-fc-next]').addEventListener('click',()=>shift(1));
  monthSelect.addEventListener('change',()=>{viewMonth=Number(monthSelect.value);render();});yearSelect.addEventListener('change',()=>{viewYear=Number(yearSelect.value);render();});
  grid.addEventListener('keydown',event=>{
   const button=event.target.closest('[data-date]');if(!button)return;const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];let target;
   if(step)target=add(button.dataset.date,step);
   else if(event.key==='Home'||event.key==='End'){const weekday=date(button.dataset.date).getUTCDay();target=add(button.dataset.date,event.key==='Home'?-weekday:6-weekday);}
   else if(event.key==='PageUp'||event.key==='PageDown'){event.preventDefault();shift(event.key==='PageUp'?-1:1,true);return;}
   if(target){event.preventDefault();for(let i=0;i<7&&disabled(target);i++)target=add(target,step&&step<0?-1:1);if(disabled(target))return;current=target;viewYear=date(target).getUTCFullYear();viewMonth=date(target).getUTCMonth();render(target);}
  });
  show(current);return {show,render,focus(){grid.querySelector('[tabindex="0"]')?.focus();}};
 }
 root.FelineDates=Object.freeze({parseISO,parseText,display,add,today,bind,calendar});
})(typeof window==='object'?window:globalThis);
