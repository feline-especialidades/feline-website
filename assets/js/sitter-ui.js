
(function () {
 'use strict';
 const C=window.FelineSitterCore,area=document.getElementById('calculadora-pet-sitter');if(!C||!area)return;
 const el=id=>document.getElementById(id),form=el('ps-calc-form'),street=el('ps-address'),number=el('ps-number'),cep=el('ps-cep');
 const start=el('ps-start'),end=el('ps-end'),frequency=el('ps-frequency'),status=el('ps-calc-status'),search=el('ps-calc-search');
 const result=el('ps-calc-result'),fallback=el('ps-calc-fallback'),list=el('ps-street-options'),streetStatus=el('ps-street-status');
 const openers=[...document.querySelectorAll('[data-open-sitter-calculator]')];openers.forEach(opener=>opener.addEventListener('click',()=>{area.hidden=false;openers.forEach(button=>button.setAttribute('aria-expanded','true'));area.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});const heading=el('ps-calculator-title');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}));
 let config,table,schedule,selectedStreet=null,currentCandidate=null,suggested=[],active=-1,revision=0,suggestRevision=0,controller=null,suggestController=null,streetTimer=0,numberTimer=0;
 const cache=new Map(),formatDate=iso=>new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(C.parseDate(iso));
 const query=()=>({street:street.value.trim(),number:number.value.trim(),cep:cep.value.replace(/\D/g,'')});
 try {
  config=window.FelineConfig.sitter;table=C.compile(config);
  const rates=C.specialDayRates(config);
  el('ps-special-rules').textContent='Os adicionais por visita são: '+C.formatPrice(rates.sunday)+' aos domingos, '+C.formatPrice(rates.holiday)+' por feriado do calendário da Feline e '+C.formatPrice(rates.vacation)+' durante os períodos de férias. Eles se somam quando as condições coincidem.';
  const vacationList=el('ps-vacation-periods');vacationList.replaceChildren();
  for(const p of config.periodos_ferias||[]){const item=document.createElement('li');item.textContent=formatDate(p.inicio)+' a '+formatDate(p.fim)+' — '+p.nome+' (datas incluídas).';vacationList.append(item);}
  if(!vacationList.children.length){const item=document.createElement('li');item.textContent='Nenhum período de férias cadastrado.';vacationList.append(item);}
  el('ps-fallback-contact').href='https://wa.me/'+config.whatsapp+'?text='+encodeURIComponent('Olá, Feline! Gostaria de confirmar o valor das visitas de pet sitter.');
 }catch(_){fallback.hidden=false;search.disabled=true;return;}
 function clearResult(){paymentContext=null;resetCheckout();result.hidden=true;el('ps-result-total').textContent='';el('ps-daily-rows').replaceChildren();el('ps-quote-whatsapp').removeAttribute('href');}
 const scheduledTotal=base=>C.scheduleTotal(base,schedule.value(),config);
 function scheduleEdited(){status.textContent='';clearResult();}
 function scheduleChanged(){if(!schedule?.ready())return;if(currentCandidate)calculate(currentCandidate);else if((number.value.trim()&&C.streetKey(street.value).length>=3)||query().cep.length===8)scheduleResolve();}
 function invalidate(){revision++;controller?.abort();controller=null;window.clearTimeout(numberTimer);form.removeAttribute('aria-busy');search.disabled=false;currentCandidate=null;fallback.hidden=true;status.textContent='';el('ps-calc-credit').hidden=true;clearResult();}
 function closeOptions(){suggested=[];active=-1;list.replaceChildren();list.hidden=true;street.setAttribute('aria-expanded','false');street.removeAttribute('aria-activedescendant');}
 function cancelSuggestions(){suggestRevision++;suggestController?.abort();suggestController=null;window.clearTimeout(streetTimer);street.removeAttribute('aria-busy');streetStatus.textContent='';}
 function contact(message='',outside=false){clearResult();closeOptions();const detail=el('ps-fallback-detail');detail.hidden=!message;detail.textContent=message;fallback.hidden=false;el('ps-calc-outside').hidden=!outside;el('ps-fallback-message').hidden=outside;el('ps-fallback-contact').hidden=outside;status.textContent='';if(outside){const notice=el('ps-calc-outside');notice.focus({preventScroll:true});notice.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});}}
 async function loadPlaces(value,isCep,signal){
  const key=(isCep?'cep:':'rua:')+C.base(value);if(cache.has(key))return cache.get(key);
  const places=isCep?await C.locate({cep:value},config,{signal}):await C.searchStreets(value,config,{signal});
  if(signal.aborted)throw new DOMException('Consulta cancelada','AbortError');
  if(places.length){cache.set(key,places);if(cache.size>24)cache.delete(cache.keys().next().value);}
  return places;
 }
 function showOptions(options){
  closeOptions();suggested=options;if(!options.length)return;
  options.forEach((option,i)=>{const li=document.createElement('li');li.id='ps-street-option-'+i;li.setAttribute('role','option');li.setAttribute('aria-selected','false');const title=document.createElement('span'),detail=document.createElement('span');title.className='ps-street-name';title.textContent=option.logradouro;detail.className='ps-street-description';detail.textContent='São Carlos – SP · '+option.bairros.slice(0,2).join(' / ')+(option.bairros.length>2?' / outros trechos':'');li.append(title,detail);li.addEventListener('pointerdown',event=>event.preventDefault());li.addEventListener('click',()=>chooseStreet(option));list.append(li);});
  list.hidden=false;street.setAttribute('aria-expanded','true');
 }
 async function suggestStreets(){
  cancelSuggestions();const value=street.value.trim();if(C.streetKey(value).length<3){closeOptions();return;}
  const request=suggestRevision;suggestController=new AbortController();const current=suggestController,timeout=window.setTimeout(()=>current.abort(),10000);street.setAttribute('aria-busy','true');streetStatus.textContent='Buscando ruas em São Carlos…';
  try{const places=await loadPlaces(value,false,current.signal);if(request!==suggestRevision)return;const options=C.streetOptions(places,value);showOptions(options);streetStatus.textContent=options.length?'Escolha sua rua e, em seguida, informe o número.':'Nenhuma rua encontrada. Complete o nome ou tente o CEP.';}
  catch(error){if(request!==suggestRevision)return;closeOptions();streetStatus.textContent='Não foi possível carregar as sugestões agora. Você pode informar o endereço completo ou tentar o CEP.';}
  finally{window.clearTimeout(timeout);if(request===suggestRevision){suggestController=null;street.removeAttribute('aria-busy');}}
 }
 function scheduleResolve(){window.clearTimeout(numberTimer);numberTimer=window.setTimeout(()=>resolveAddress(false),650);}
 function chooseStreet(option){cancelSuggestions();invalidate();selectedStreet=option;street.value=option.logradouro;cep.value='';closeOptions();streetStatus.textContent='Rua selecionada. Informe o número para calcular.';number.focus();if(number.value.trim())scheduleResolve();}
 street.addEventListener('input',()=>{
  cancelSuggestions();invalidate();selectedStreet=null;cep.value='';closeOptions();
  const split=C.splitStreetAddress(street.value);if(split.number){street.value=split.street;number.value=split.number;scheduleResolve();return;}
  if(C.streetKey(street.value).length>=3)streetTimer=window.setTimeout(suggestStreets,650);
 });
 street.addEventListener('focus',()=>{if(!selectedStreet&&list.hidden&&C.streetKey(street.value).length>=3){window.clearTimeout(streetTimer);streetTimer=window.setTimeout(suggestStreets,300);}});
 street.addEventListener('keydown',event=>{
  if(event.key==='Escape'||event.key==='Tab'){cancelSuggestions();closeOptions();return;}
  if(!suggested.length)return;
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();active=(active+(event.key==='ArrowDown'?1:-1)+suggested.length)%suggested.length;[...list.children].forEach((li,i)=>li.setAttribute('aria-selected',String(i===active)));street.setAttribute('aria-activedescendant','ps-street-option-'+active);list.children[active].scrollIntoView({block:'nearest'});}
  else if(event.key==='Enter'&&active>=0){event.preventDefault();chooseStreet(suggested[active]);}
 });
 document.addEventListener('pointerdown',event=>{if(!el('ps-street-field').contains(event.target)){cancelSuggestions();closeOptions();}});
 number.addEventListener('input',()=>{invalidate();if(number.value.trim()&&(selectedStreet||C.streetKey(street.value).length>=3||query().cep.length===8))scheduleResolve();});
 cep.addEventListener('input',()=>{cancelSuggestions();invalidate();selectedStreet=null;closeOptions();streetStatus.textContent='';if(query().cep.length===8)scheduleResolve();});
 form.addEventListener('submit',event=>{event.preventDefault();resolveAddress(true);});
 async function resolveAddress(focus=false){
  window.clearTimeout(numberTimer);cancelSuggestions();closeOptions();
  const details=query();
  if(focus)schedule.validate();
  try{scheduledTotal(0);}catch(error){clearResult();if(focus){status.textContent=error.message;schedule.focusInvalid();}return;}
  if(cep.value.trim()&&details.cep.length!==8){status.textContent='Informe um CEP com 8 números.';if(focus)cep.focus();return;}
  if(!details.cep&&C.streetKey(details.street).length<3){status.textContent='Informe o nome da rua ou um CEP válido.';if(focus)street.focus();return;}
  if(!details.cep&&!details.number){status.textContent='Informe o número do imóvel ou s/n para calcular.';if(focus)number.focus();return;}
  invalidate();const request=revision;controller=new AbortController();const current=controller,timeout=window.setTimeout(()=>current.abort(),14000);status.textContent='Calculando o valor para seu endereço…';form.setAttribute('aria-busy','true');search.disabled=true;
  try{
   let places=await loadPlaces(details.cep||selectedStreet?.logradouro||details.street,!!details.cep,current.signal);if(request!==revision)return;
   if(!places.length){contact('Não foi possível identificar este endereço. Confira os dados ou fale com a equipe.');return;}
   if(!details.cep){
    let groups=C.streetOptions(places,selectedStreet?.logradouro||details.street);const exact=groups.filter(g=>C.base(g.logradouro)===C.base(selectedStreet?.logradouro||details.street));if(exact.length)groups=exact;
    if(groups.length!==1){showOptions(groups);streetStatus.textContent='Escolha sua rua na lista para calcular com o número informado.';status.textContent='Selecione a rua correta nas sugestões acima.';return;}
    const group=groups[0];selectedStreet=group;street.value=group.logradouro;details.street=group.logradouro;
    places=await loadPlaces(group.logradouro,false,current.signal);if(request!==revision)return;places=places.filter(p=>C.base(p.logradouro)===group.id);
    if(config.geocodificacao.api_key.trim()){const precise=await C.locate(details,config,{signal:current.signal});if(request!==revision)return;if(precise.length)places=precise;}
   }
   const resolved=C.resolveVisitAddress(places,details.number,table,config);if(!resolved){contact();return;}
   if(details.cep&&resolved.candidate.logradouro){street.value=resolved.candidate.logradouro;selectedStreet=null;}
   currentCandidate=resolved.candidate;streetStatus.textContent='';el('ps-calc-credit').hidden=false;el('ps-calc-credit').textContent=resolved.candidate.fonte==='Geoapify'?'Busca de endereço: Geoapify e OpenStreetMap.':'Busca de rua e CEP: ViaCEP.';
   calculate(currentCandidate,focus);
  }catch(error){if(request!==revision)return;contact(error.code==='OUTSIDE_SAO_CARLOS'?'':'Não foi possível consultar o endereço agora. Confira os dados ou fale com a equipe.',error.code==='OUTSIDE_SAO_CARLOS');}
  finally{window.clearTimeout(timeout);if(request===revision){controller=null;search.disabled=false;form.removeAttribute('aria-busy');}}
 }
 let paymentId=null,paymentOptions=[],paymentContext=null;
 const checkout=el('ps-quote-whatsapp');
 function resetCheckout(){checkout.removeAttribute('href');checkout.setAttribute('aria-disabled','true');checkout.classList.add('is-disabled');el('ps-selected-payment').hidden=true;el('ps-payment-help').textContent='Selecione uma forma de pagamento acima. Depois, o botão abre o WhatsApp com sua cotação detalhada para você enviar à Feline.';}
 function planRadio(plan){
  const input=document.createElement('input');input.type='radio';input.name='ps-payment-plan';input.value=plan.id;input.id='ps-plan-'+plan.id;input.checked=paymentId===plan.id;
  input.setAttribute('aria-label',plan.title+' · '+C.installmentCaption(plan)+' · total '+C.formatPrice(plan.totalCents));
  input.addEventListener('change',()=>{paymentId=plan.id;updatePaymentSelection();});return input;
 }
 function updatePaymentSelection(){
  const plan=paymentOptions.find(p=>p.id===paymentId);if(!paymentContext||!plan){resetCheckout();return;}
  area.querySelectorAll('[data-payment-id]').forEach(node=>node.classList.toggle('is-selected',node.dataset.paymentId===plan.id));
  el('ps-selected-payment').hidden=false;el('ps-selected-payment-name').textContent='Você escolheu: '+plan.title;el('ps-selected-payment-total').textContent=C.formatPrice(plan.totalCents);
  el('ps-selected-payment-adjustment').textContent=plan.discountCents?'Economia de '+C.formatPrice(plan.discountCents)+' no Pix à vista.':'';
  el('ps-selected-payment-schedule').textContent=plan.id==='pix-half'?'50% antecipados: '+C.formatPrice(plan.parts[0])+'. Os outros 50%: '+C.formatPrice(plan.parts[1])+', até o último dia das visitas.':C.installmentCaption(plan)+(plan.method==='card'&&plan.surchargeCents===0?' no cartão, sem juros.':plan.method==='card'?' no cartão.':' via Pix.');
  checkout.href=C.quoteWhatsAppUrl(config.whatsapp,{...paymentContext,paymentId:plan.id,paymentSettings:config.pagamento_cartao});checkout.setAttribute('aria-disabled','false');checkout.classList.remove('is-disabled');
  el('ps-payment-help').textContent='Ao abrir o WhatsApp, envie a mensagem pronta com o serviço, as datas, o endereço, a cotação e a forma de pagamento escolhida.';
 }
 function renderPayments(context){
  paymentContext=context;paymentOptions=C.paymentPlans(context.total.totalCents,config.pagamento_cartao);if(!paymentOptions.some(p=>p.id===paymentId))paymentId=null;
  const pix=el('ps-pix-options'),cards=el('ps-card-options');pix.replaceChildren();cards.replaceChildren();
  for(const plan of paymentOptions){
   if(plan.method==='pix'){
    const label=document.createElement('label');label.className='ps-payment-option';label.dataset.paymentId=plan.id;const copy=document.createElement('span'),title=document.createElement('span'),value=document.createElement('span'),detail=document.createElement('span');
    title.className='ps-plan-title';title.textContent=plan.id==='pix-full'?'À vista · 5% de desconto':'50% agora + 50% até o último dia';value.className='ps-plan-total';value.textContent=C.formatPrice(plan.totalCents);detail.className='ps-plan-detail';detail.textContent=plan.id==='pix-full'?'Economia de '+C.formatPrice(plan.discountCents)+' no pagamento único via Pix.':C.formatPrice(plan.parts[0])+' antecipados e '+C.formatPrice(plan.parts[1])+' até o último dia das visitas.';
    copy.append(title,value,detail);label.append(planRadio(plan),copy);pix.append(label);
   }else{
    const tr=document.createElement('tr');tr.dataset.paymentId=plan.id;const choice=document.createElement('td'),amount=document.createElement('td'),total=document.createElement('td'),label=document.createElement('label'),title=document.createElement('span'),note=document.createElement('span');
    title.textContent=plan.count+'x';note.className='ps-card-note';note.textContent=plan.surchargeCents===0?'sem juros':'com juros';title.append(note);label.append(planRadio(plan),title);choice.append(label);amount.dataset.label='Valor da parcela';total.dataset.label='Total no cartão';amount.className='ps-card-amount';amount.textContent=new Set(plan.parts).size===1?C.formatPrice(plan.parts[0]):C.installmentCaption(plan);total.textContent=C.formatPrice(plan.totalCents);tr.append(choice,amount,total);cards.append(tr);
   }
  }

  updatePaymentSelection();
 }
 checkout.addEventListener('click',event=>{if(checkout.getAttribute('aria-disabled')==='true'){event.preventDefault();el('ps-payment-help').textContent='Escolha uma opção de pagamento para enviar sua cotação.';area.querySelector('[name="ps-payment-plan"]')?.focus();}});
 checkout.addEventListener('keydown',event=>{if(checkout.getAttribute('aria-disabled')==='true'&&(event.key==='Enter'||event.key===' ')){event.preventDefault();area.querySelector('[name="ps-payment-plan"]')?.focus();}});

 function calculate(candidate,focus=false){
  const quoted=C.quote(candidate,table,config,false);if(!quoted.ok){contact();return;}
  let total;
  try{total=scheduledTotal(quoted.baseCents);}
  catch(error){clearResult();if(focus){schedule.validate();status.textContent=error.message;schedule.focusInvalid();}return;}
  fallback.hidden=true;status.textContent='';result.hidden=false;
  el('ps-result-total').textContent=C.formatPrice(total.totalCents);
  el('ps-result-additions').textContent=total.additionalCents?'O total já inclui '+C.formatPrice(total.additionalCents)+' em adicionais de dias especiais. Abra o cálculo por dia para conferir.':'Nenhum adicional de dias especiais neste período.';
  el('ps-result-start').textContent=formatDate(total.start);el('ps-result-end').textContent=formatDate(total.end);el('ps-result-frequency').textContent=total.frequencyLabel;el('ps-result-visits').textContent=String(total.totalVisits);
  el('ps-scheduled-days').hidden=total.scheduleMode==='daily';el('ps-scheduled-summary').textContent='Ver '+(total.dates.length===1?'o dia de atendimento':'os '+total.dates.length+' dias de atendimento');el('ps-scheduled-list').textContent=total.dates.map(formatDate).join(' · ');
  const estimate=quoted.method==='rua'?'Valor aproximado pela localização da rua no mapa. O ponto exato do imóvel não foi confirmado.':quoted.method==='endereco'?'Valor estimado conforme a localização do endereço nas áreas aproximadas de atendimento da Feline.':'Valor aproximado pelo bairro identificado no endereço.';
  const rows=el('ps-daily-rows');rows.replaceChildren();
  total.days.forEach(day=>{
   const tr=document.createElement('tr'),dateCell=document.createElement('td'),extrasCell=document.createElement('td');dateCell.dataset.label='Data';extrasCell.dataset.label='Adicionais';dateCell.textContent=formatDate(day.date);
   if(day.extras.length){for(const extra of day.extras){const line=document.createElement('span');line.className='ps-day-addition';line.textContent=extra.label+(extra.count>1?' ('+extra.count+'x)':'')+': +'+C.formatPrice(extra.cents);extrasCell.append(line);}}
   else extrasCell.textContent='Sem acréscimos';
   tr.append(dateCell,extrasCell);
   [String(day.visits),C.formatPrice(day.priceCents),C.formatPrice(day.subtotalCents)].forEach((value,i)=>{const td=document.createElement('td');td.dataset.label=['Visitas','Valor por visita','Subtotal'][i];td.textContent=value;tr.append(td);});rows.append(tr);
  });
  renderPayments({query:query(),candidate,quoted,total,estimate});
  if(focus){result.setAttribute('tabindex','-1');result.focus();}
 }
 schedule=window.FelineSitterSchedule.create({config,onEdit:scheduleEdited,onChange:scheduleChanged});
if(location.hash==='#calculadora-pet-sitter')openers[0]?.click();
})();

