
(function(){
 'use strict';
 const C=window.FelineHotelCore,S=window.FelineSitterCore,D=window.FelineDates,$=id=>document.getElementById(id),area=$('calculadora-hotel');if(!C||!D||!area)return;
 const status=$('hc-status'),result=$('hc-result'),dialog=$('hc-calendar'),start=$('hc-start'),end=$('hc-end'),cats=$('hc-cats'),time=$('hc-checkout-time'),checkout=$('hc-whatsapp');let config,cardSettings;
 try{config=C.validate(window.FelineConfig.hotel);cardSettings=window.FelineConfig.card;S.paymentPlans(10000,cardSettings);}catch(e){status.textContent='Consulte a Feline para confirmar o orçamento da hospedagem.';return;}
 document.querySelectorAll('[data-hotel-cancellation-policy]').forEach(node=>{node.textContent=config.politica_cancelamento;});
 const vacationNote=$('hc-vacation-note');
 if(config.periodos_ferias.length){vacationNote.textContent='Adicional de férias: '+config.periodos_ferias.map(p=>C.dateLabel(p.inicio)+' a '+C.dateLabel(p.fim)+' (inclusive), '+C.money(p.acrescimo_centavos)+' por diária').join(' · ')+'. Esse valor se soma aos adicionais de domingo e feriado.';vacationNote.hidden=false;}
 const todayParts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),today=['year','month','day'].map(t=>todayParts.find(p=>p.type===t).value).join('-'),years=[...config.anos_cadastrados].sort((a,b)=>a-b),minDate=[today,years[0]+'-01-01'].sort().at(-1),maxDate=years.at(-1)+'-12-31';
 const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,i,1))));let kind='start',viewYear=C.parseDate(minDate).getUTCFullYear(),viewMonth=C.parseDate(minDate).getUTCMonth(),currentQuote=null;let paymentOptions=[],paymentId=null,strategy='full';
 const dateInput=()=>kind==='start'?start:end,trigger=()=>$(kind==='start'?'hc-start-trigger':'hc-end-trigger');
 function showCalculator(){area.hidden=false;$('hc-open-calculator').setAttribute('aria-expanded','true');document.querySelectorAll('[data-open-hotel-calculator]').forEach(el=>el.setAttribute('aria-expanded','true'));area.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});$('hc-title').setAttribute('tabindex','-1');$('hc-title').focus({preventScroll:true});}
 $('hc-open-calculator').addEventListener('click',showCalculator);document.querySelectorAll('[data-open-hotel-calculator]').forEach(a=>a.addEventListener('click',event=>{event.preventDefault();showCalculator();}));
 function clearResult(){currentQuote=null;paymentId=null;paymentOptions=[];result.hidden=true;resetPayment();}
 function cell(text,label){const td=document.createElement('td');td.dataset.label=label;td.textContent=text;return td;}
 function renderQuote(q){
  currentQuote=q;status.textContent='';result.hidden=false;$('hc-before-total').textContent=C.money(q.beforeCents);$('hc-discount-heading').textContent='Total com desconto, pela duração de '+q.nights+(q.nights===1?' diária':' diárias');$('hc-total').textContent=C.money(q.totalCents);
  $('hc-result-start').textContent=C.dateLabel(q.start)+' · horário a combinar';$('hc-result-end').textContent=C.dateLabel(q.end)+' às '+q.checkoutTime;$('hc-result-cats').textContent=String(q.cats);$('hc-result-nights').textContent=q.nights+(q.nights===1?' noite':' noites')+(q.late?' + meia diária de saída ('+String(q.billableDays).replace('.',',')+' diárias)':'');
  const low=q.days.filter(d=>d.season==='baixa').length,high=q.nights-low;$('hc-season-summary').textContent=[low?low+(low===1?' noite em baixa temporada':' noites em baixa temporada'):'',high?high+(high===1?' noite em alta temporada':' noites em alta temporada'):''].filter(Boolean).join(' · ')+'.'+(q.late?' Inclui '+C.money(q.lateCents)+' pela saída após as 12h.':'');
  const rows=$('hc-daily-rows');rows.replaceChildren();for(const d of q.days){const tr=document.createElement('tr'),night=cell(C.dateLabel(d.nightStart)+' → '+C.dateLabel(d.date),'Noite'),info=document.createElement('small');info.textContent=d.seasonLabel;night.append(info);const composition=cell('Diária: '+C.money(d.baseCents),'Diária e adicionais');if(d.extraCatsCents){const p=document.createElement('div');p.textContent='Gatos adicionais: '+C.money(d.extraCatsCents);composition.append(p);}for(const extra of d.extras){const p=document.createElement('div');p.textContent=extra.label+': '+C.money(extra.cents);composition.append(p);}tr.append(night,composition,cell(d.discountCents?'− '+C.money(d.discountCents):C.money(0),'Desconto'),cell(C.money(d.totalCents),'Subtotal'));rows.append(tr);}
  if(q.late){const tr=document.createElement('tr');tr.append(cell(C.dateLabel(q.end)+' · saída após 12h','Período'),cell('Meia diária extra (0,5 diária)','Composição'),cell(C.money(0),'Desconto'),cell(C.money(q.lateCents),'Subtotal'));rows.append(tr);}
  renderPayments(q);
 }
 function resetPayment() {
  checkout.removeAttribute('href');
  checkout.setAttribute('aria-disabled','true');
  checkout.classList.add('is-disabled');
  $('hc-selected-payment').hidden=true;
  $('hc-payment-help').textContent='Escolha uma forma de pagamento acima para enviar sua cotação à equipe Feline.';
 }
 function updateDepositAmounts(plan,selected=false) {
  $('hc-deposit-now').textContent=C.money(plan.depositCents);
  $('hc-deposit-balance').textContent=C.money(selected?plan.balanceTotalCents:plan.balancePrincipalCents);
  $('hc-deposit-balance-title').textContent=!selected?'Restante da hospedagem':plan.method==='pix'?'Restante no Pix · 5% de desconto':'Restante no cartão';
  $('hc-deposit-balance-note').textContent=!selected
   ? '75% do valor da hospedagem. No Pix, há 5% de desconto somente sobre este restante. Escolha a forma abaixo.'
   : plan.method==='pix'?'5% de desconto aplicado apenas ao restante. O sinal de 25% permanece igual.':S.installmentCaption(plan)+' no cartão'+(plan.surchargeCents===0?', sem juros.':'.');
 }
 function updatePaymentSelection() {
  const p=paymentOptions.find(p=>p.id===paymentId&&p.strategy===strategy);
  area.querySelectorAll('[data-hc-payment]').forEach(el=>el.classList.toggle('is-selected',el.dataset.hcPayment===paymentId));
  if(!currentQuote||!p){resetPayment();return;}
  $('hc-selected-payment').hidden=false;
  $('hc-selected-payment-name').textContent='Você escolheu: '+p.title;
  $('hc-selected-payment-total').textContent=C.money(p.totalCents);
  const schedule=$('hc-selected-payment-schedule');schedule.replaceChildren();
  function paymentRow(label,value){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;row.append(dt,dd);schedule.append(row);}
  if(p.strategy==='deposit'){
   updateDepositAmounts(p,true);
   paymentRow('Pagar agora · sinal no Pix',C.money(p.depositCents));
   paymentRow('Pagar no check-in · restante',p.method==='pix'?C.money(p.balanceTotalCents)+' no Pix':S.installmentCaption(p)+' no cartão · restante total '+C.money(p.balanceTotalCents));
  }else if(p.method==='pix'){
   paymentRow('Pagar agora no Pix',C.money(p.totalCents)+' · 5% de desconto no pagamento antecipado');
  }else{
   paymentRow('Pagamento antecipado no cartão',S.installmentCaption(p)+(p.surchargeCents===0?' · sem juros':''));
  }
  checkout.href=C.whatsappUrl(currentQuote,config,p.id,cardSettings);
  checkout.setAttribute('aria-disabled','false');checkout.classList.remove('is-disabled');
  $('hc-payment-help').textContent='O WhatsApp abrirá com as datas, os valores e a forma de pagamento escolhida. Envie a mensagem para confirmar a disponibilidade com a Feline.';
 }
 function planInput(p) {
  const input=document.createElement('input');input.type='radio';input.name='hc-payment-plan';input.value=p.id;input.id='hc-plan-'+p.id;input.checked=p.id===paymentId;
  input.setAttribute('aria-label',p.title+' · total '+C.money(p.totalCents));
  input.addEventListener('change',()=>{paymentId=p.id;updatePaymentSelection();});return input;
 }
 function renderPayments(q) {
  paymentOptions=C.paymentPlans(q.totalCents,cardSettings);
  if(!paymentOptions.some(p=>p.id===paymentId&&p.strategy===strategy))paymentId=null;
  const isDeposit=strategy==='deposit';
  $('hc-method-title').textContent=isDeposit?'Opção 2 · Sinal agora e restante no check-in':'Opção 1 · Pagamento total antecipado';
  $('hc-method-help').textContent=isDeposit?'Primeiro, pague 25% no Pix para reservar. O restante será pago no check-in. Veja os dois valores e escolha como pagar o restante.':'Escolha uma das formas abaixo para pagar o valor total antecipadamente: Pix com 5% de desconto ou cartão de crédito.';
  $('hc-deposit-info').hidden=!isDeposit;
  if(isDeposit)updateDepositAmounts(paymentOptions.find(p=>p.id==='deposit-pix'));
  $('hc-pix-legend').textContent=isDeposit?'Restante no Pix · no check-in':'Pix · pagamento total';
  $('hc-card-legend').textContent=isDeposit?'Restante no cartão · no check-in':'Cartão · pagamento total';
  $('hc-card-help').textContent=(isDeposit?'As opções abaixo são apenas para o restante. O sinal de 25% é pago antes, no Pix.':'Escolha o parcelamento do valor total. Solicite o link de pagamento pelo WhatsApp.')+' Em 1x e 2x, sem juros; a partir de 3x, com juros. As opções disponíveis dependem do valor da hospedagem.';
  $('hc-card-total-heading').textContent=isDeposit?'Restante no cartão':'Total no cartão';
  const pix=$('hc-pix-options'),cards=$('hc-card-options');pix.replaceChildren();cards.replaceChildren();
  for(const p of paymentOptions.filter(p=>p.strategy===strategy)){
   if(p.method==='pix'){
    const label=document.createElement('label'),copy=document.createElement('span'),title=document.createElement('strong'),amount=document.createElement('span'),detail=document.createElement('small');
    label.className='hc-payment-option';label.dataset.hcPayment=p.id;
    title.textContent=isDeposit?'Restante no Pix · 5% de desconto no check-in':'Pagar o total no Pix · 5% de desconto';
    amount.className='hc-pix-amount';amount.textContent=C.money(isDeposit?p.balanceTotalCents:p.totalCents);
    detail.textContent=isDeposit?'5% de desconto apenas sobre o restante. O sinal de '+C.money(p.depositCents)+' é antecipado para a reserva.':'5% de desconto sobre o valor total da hospedagem, pago antecipadamente.';
    copy.append(title,amount,detail);label.append(planInput(p),copy);pix.append(label);
   }else{
    const tr=document.createElement('tr'),choice=document.createElement('td'),amount=document.createElement('td'),total=document.createElement('td'),label=document.createElement('label'),copy=document.createElement('span'),note=document.createElement('small');
    tr.dataset.hcPayment=p.id;copy.textContent=p.count+'x';note.textContent=p.surchargeCents===0?'sem juros':'com juros';copy.append(note);label.append(planInput(p),copy);choice.append(label);
    amount.dataset.label='Valor da parcela';total.dataset.label=isDeposit?'Restante no cartão':'Total no cartão';amount.textContent=new Set(p.parts).size===1?C.money(p.parts[0]):S.installmentCaption(p);total.textContent=C.money(isDeposit?p.balanceTotalCents:p.totalCents);
    tr.append(choice,amount,total);cards.append(tr);
   }
  }
  updatePaymentSelection();
 }
 area.querySelectorAll('[name="hc-payment-strategy"]').forEach(input=>input.addEventListener('change',()=>{strategy=input.value;paymentId=null;if(currentQuote)renderPayments(currentQuote);}));
 checkout.addEventListener('click',event=>{if(checkout.getAttribute('aria-disabled')==='true'){event.preventDefault();$('hc-payment-help').textContent='Escolha a forma de pagamento para preparar sua mensagem.';area.querySelector('[name="hc-payment-plan"]')?.focus();}});
 checkout.addEventListener('keydown',event=>{if(checkout.getAttribute('aria-disabled')==='true'&&(event.key==='Enter'||event.key===' ')){event.preventDefault();area.querySelector('[name="hc-payment-plan"]')?.focus();}});

 function calculate(focus=false){
  if(focus){const invalid=[dateFields.start,dateFields.end].filter(field=>!field.validate());if(invalid.length){clearResult();status.textContent='Confira as datas de entrada e saída.';invalid[0].focus();return;}}
  if(!start.value||!end.value){clearResult();if(focus){status.textContent='Digite ou selecione a data de entrada e a data de saída.';dateFields[!start.value?'start':'end'].focus();}return;}
  try{if(start.value<minDate||end.value>maxDate)throw new Error('Escolha datas disponíveis no calendário.');renderQuote(C.quote({start:start.value,end:end.value,cats:cats.value,checkoutTime:time.value},config));if(focus){$('hc-result-heading').setAttribute('tabindex','-1');$('hc-result-heading').focus({preventScroll:true});$('hc-result-heading').scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}}
  catch(e){clearResult();status.textContent=e.message;if(focus){if(time.value<'08:00'||time.value>'16:00'||!time.value)time.focus();else if(end.value<=start.value)dateFields.end.focus();}}
 }
 $('hc-form').addEventListener('submit',e=>{e.preventDefault();calculate(true);});for(const input of [cats,time])input.addEventListener('change',()=>calculate());
 function dateIssue(iso,which){if(iso<minDate||iso>maxDate||(which==='start'&&iso>=maxDate))return 'Escolha uma data disponível no calendário.';if(config.horarios.dias_sem_entrada_saida.includes(C.parseDate(iso).getUTCDay()))return 'Não realizamos check-in nem check-out aos domingos.';return '';}
 function dateEdited(){status.textContent='';clearResult();}
 const dateFields={start:D.bind(start,{validate:iso=>dateIssue(iso,'start'),onEdit:dateEdited,onChange:()=>calculate()}),end:D.bind(end,{validate:iso=>dateIssue(iso,'end'),onEdit:dateEdited,onChange:()=>calculate()})};
 function earliest(){let date=kind==='end'&&start.value?C.addDays(start.value,1):minDate;if(date<minDate)date=minDate;return date;}
 function disabled(date){const d=C.parseDate(date);return date<earliest()||date>maxDate||(kind==='start'&&date>=maxDate)||!years.includes(d.getUTCFullYear())||config.horarios.dias_sem_entrada_saida.includes(d.getUTCDay());}
 function bounds(){return{first:C.iso(new Date(Date.UTC(viewYear,viewMonth,1,12))),last:C.iso(new Date(Date.UTC(viewYear,viewMonth+1,0,12)))};}
 function renderCalendar(focusDate){
  $('hc-calendar-title').textContent=kind==='start'?'Data de entrada':'Data de saída';$('hc-calendar-month').textContent=months[viewMonth]+' de '+viewYear;$('hc-calendar-days').setAttribute('aria-label',months[viewMonth]+' de '+viewYear);
  const monthSelect=$('hc-month-select'),yearSelect=$('hc-year-select');monthSelect.replaceChildren();yearSelect.replaceChildren();for(let m=0;m<12;m++){const o=document.createElement('option');o.value=String(m);o.textContent=months[m];const first=C.iso(new Date(Date.UTC(viewYear,m,1,12))),last=C.iso(new Date(Date.UTC(viewYear,m+1,0,12)));o.disabled=last<earliest()||first>maxDate;o.selected=m===viewMonth;monthSelect.append(o);}for(const y of years){const o=document.createElement('option');o.value=String(y);o.textContent=String(y);o.disabled=y+'-12-31'<earliest();o.selected=y===viewYear;yearSelect.append(o);}
  const b=bounds();$('hc-prev-month').disabled=b.first.slice(0,7)<=earliest().slice(0,7);$('hc-next-month').disabled=b.last.slice(0,7)>=maxDate.slice(0,7);
  const grid=$('hc-calendar-days');grid.replaceChildren();const offset=C.parseDate(b.first).getUTCDay();for(let i=0;i<offset;i++){const empty=document.createElement('span');empty.setAttribute('aria-hidden','true');grid.append(empty);}
  const length=C.parseDate(b.last).getUTCDate(),selected=dateInput().value;let firstEnabled=null,preferred=null;for(let day=1;day<=length;day++){
   const date=C.iso(new Date(Date.UTC(viewYear,viewMonth,day,12))),button=document.createElement('button'),sunday=C.parseDate(date).getUTCDay()===0;button.type='button';button.className='hc-day'+(date===selected?' is-selected':'')+(date===today?' is-today':'')+(sunday?' is-sunday':'');button.dataset.date=date;button.textContent=String(day);button.disabled=disabled(date);button.tabIndex=-1;const full=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(C.parseDate(date));button.setAttribute('aria-label',full+(sunday?' · sem entrada ou saída aos domingos':''));if(date===selected)button.setAttribute('aria-pressed','true');if(date===today)button.setAttribute('aria-current','date');if(!button.disabled){firstEnabled||=button;if(date===(focusDate||selected))preferred=button;}button.addEventListener('click',()=>selectDate(date));grid.append(button);
  }
  const focus=preferred||firstEnabled;if(focus){focus.tabIndex=0;if(focusDate)focus.focus();}
 }
 function openCalendar(which){kind=which;const initial=dateInput().value&&dateInput().value>=earliest()?dateInput().value:earliest(),d=C.parseDate(initial);viewYear=d.getUTCFullYear();viewMonth=d.getUTCMonth();renderCalendar();trigger().setAttribute('aria-expanded','true');dialog.showModal();const focus=dialog.querySelector('.hc-day[tabindex="0"]');if(focus)focus.focus();}
 function closeCalendar(){dialog.close();trigger().setAttribute('aria-expanded','false');trigger().focus({preventScroll:true});}
 function selectDate(date){if(disabled(date))return;dateFields[kind].set(date);closeCalendar();}
 function shiftMonth(delta){const d=new Date(Date.UTC(viewYear,viewMonth+delta,1,12));viewYear=d.getUTCFullYear();viewMonth=d.getUTCMonth();renderCalendar();}
 $('hc-start-trigger').addEventListener('click',()=>openCalendar('start'));$('hc-end-trigger').addEventListener('click',()=>openCalendar('end'));$('hc-calendar-close').addEventListener('click',closeCalendar);dialog.addEventListener('cancel',e=>{e.preventDefault();closeCalendar();});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeCalendar();}});
 $('hc-prev-month').addEventListener('click',()=>shiftMonth(-1));$('hc-next-month').addEventListener('click',()=>shiftMonth(1));$('hc-month-select').addEventListener('change',e=>{viewMonth=Number(e.target.value);renderCalendar();});$('hc-year-select').addEventListener('change',e=>{viewYear=Number(e.target.value);const min=C.parseDate(earliest());if(viewYear===min.getUTCFullYear()&&viewMonth<min.getUTCMonth())viewMonth=min.getUTCMonth();renderCalendar();});
 $('hc-calendar-days').addEventListener('keydown',e=>{
  const button=e.target.closest('[data-date]');if(!button||button.disabled)return;const step={ArrowRight:1,ArrowLeft:-1,ArrowDown:7,ArrowUp:-7}[e.key];let target;
  if(step){e.preventDefault();target=C.addDays(button.dataset.date,step);for(let i=0;i<7&&disabled(target);i++)target=C.addDays(target,step>0?1:-1);}
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();const weekday=C.parseDate(button.dataset.date).getUTCDay();target=C.addDays(button.dataset.date,e.key==='Home'?1-weekday:6-weekday);}
  if(target&&!disabled(target)){const d=C.parseDate(target);viewYear=d.getUTCFullYear();viewMonth=d.getUTCMonth();renderCalendar(target);}
 });
if(location.hash==='#calculadora-hotel')showCalculator();
})();

