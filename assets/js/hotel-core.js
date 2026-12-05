
(function(root){
 'use strict';
 const DAY=86400000;
 function parseDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))throw new Error('Selecione as datas de entrada e saída.');const d=new Date(value+'T12:00:00.000Z');if(!Number.isFinite(d.getTime())||iso(d)!==value)throw new Error('Data inválida.');return d;}
 function iso(d){return d.toISOString().slice(0,10);}
 function addDays(value,n){return iso(new Date(parseDate(value).getTime()+n*DAY));}
 function timeMinutes(s){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s||''))throw new Error('Informe o horário de saída.');return Number(s.slice(0,2))*60+Number(s.slice(3));}
 function money(n){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);}
 function dateLabel(s){return new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(parseDate(s));}
 function cents(n){if(!Number.isSafeInteger(n)||n<0)throw new Error('Valor da tabela do hotel inválido.');return n;}
 function validate(config){
  if(!config||config.dia_base!=='inicio_da_noite'||!/^\d{10,15}$/.test(config.whatsapp))throw new Error('Configuração do hotel inválida.');
  if(!Array.isArray(config.anos_cadastrados)||!config.anos_cadastrados.length||config.anos_cadastrados.some(y=>!Number.isInteger(y)||y<2000||y>2199))throw new Error('Revise os anos cadastrados.');
  const months=[];for(const season of [config.baixa_temporada,config.alta_temporada]){if(!season||!Array.isArray(season.meses)||!Array.isArray(season.descontos))throw new Error('Tabela da temporada incompleta.');cents(season.diaria_centavos);months.push(...season.meses);let prior=0;for(const tier of season.descontos){if(!Number.isInteger(tier.a_partir_de_noites)||tier.a_partir_de_noites<=prior||cents(tier.por_diaria_centavos)>season.diaria_centavos)throw new Error('Faixa de desconto inválida.');prior=tier.a_partir_de_noites;}}
  if(months.length!==12||new Set(months).size!==12||months.some(m=>!Number.isInteger(m)||m<1||m>12))throw new Error('Cada mês deve pertencer a uma temporada.');
  for(const key of ['gato_adicional_por_noite_centavos','checkout_apos_12h_centavos','adicional_domingo_centavos'])cents(config[key]);
  if(!config.horarios||!Array.isArray(config.horarios.dias_sem_entrada_saida))throw new Error('Horários do hotel inválidos.');
  const {abertura,fechamento,limite_sem_meia_diaria}=config.horarios;if(timeMinutes(abertura)>timeMinutes(limite_sem_meia_diaria)||timeMinutes(limite_sem_meia_diaria)>timeMinutes(fechamento))throw new Error('Horários inconsistentes.');
  if(!Array.isArray(config.datas_especiais)||!Array.isArray(config.periodos_ferias))throw new Error('Datas especiais inválidas.');
  for(const d of config.datas_especiais){parseDate(d.data);cents(d.acrescimo_centavos);}
  for(const p of config.periodos_ferias){parseDate(p.inicio);parseDate(p.fim);if(p.fim<p.inicio)throw new Error('Período de férias inválido.');cents(p.acrescimo_centavos);}
  return config;
 }
 function seasonFor(date,config){const month=parseDate(date).getUTCMonth()+1;return config.baixa_temporada.meses.includes(month)?{key:'baixa',label:'Baixa temporada',...config.baixa_temporada}:{key:'alta',label:'Alta temporada',...config.alta_temporada};}
 function discountFor(season,nights){let amount=0;for(const tier of season.descontos)if(nights>=tier.a_partir_de_noites)amount=tier.por_diaria_centavos;return amount;}
 function extrasFor(date,config){const items=[];if(parseDate(date).getUTCDay()===0)items.push({label:'Domingo',cents:config.adicional_domingo_centavos});const specials=config.datas_especiais.filter(x=>x.data===date);if(specials.length)items.push({label:[...new Set(specials.map(x=>x.nome))].join(' / '),cents:specials.reduce((a,x)=>a+x.acrescimo_centavos,0)});const vacations=config.periodos_ferias.filter(p=>date>=p.inicio&&date<=p.fim);if(vacations.length)items.push({label:'Férias',cents:vacations.reduce((a,x)=>a+x.acrescimo_centavos,0)});return items;}
 function quote(input,rawConfig){
  const config=validate(rawConfig),start=parseDate(input.start),end=parseDate(input.end),nights=Math.round((end-start)/DAY),cats=Number(input.cats);
  if(nights<1)throw new Error('A saída deve ser depois da entrada, com pelo menos uma noite de hospedagem.');
  if(!Number.isSafeInteger(cats)||cats<1)throw new Error('Informe a quantidade de gatos da mesma família.');
  if(!config.anos_cadastrados.includes(start.getUTCFullYear())||!config.anos_cadastrados.includes(end.getUTCFullYear()))throw new Error('Consulte a Feline para datas fora do calendário cadastrado.');
  if(config.horarios.dias_sem_entrada_saida.includes(start.getUTCDay())||config.horarios.dias_sem_entrada_saida.includes(end.getUTCDay()))throw new Error('Não realizamos check-in nem check-out aos domingos. Escolha uma data de segunda a sábado.');
  const outMinutes=timeMinutes(input.checkoutTime);if(outMinutes<timeMinutes(config.horarios.abertura)||outMinutes>timeMinutes(config.horarios.fechamento))throw new Error('A saída deve ser das 08:00 às 16:00, de segunda a sábado, com horário combinado previamente.');
  const days=[];let beforeCents=0,discountCents=0;for(let i=0;i<nights;i++){
   const nightStart=addDays(input.start,i),day=addDays(nightStart,1);if(!config.anos_cadastrados.includes(parseDate(day).getUTCFullYear()))throw new Error('Há datas sem tabela cadastrada.');
   const season=seasonFor(nightStart,config),extraCatsCents=(cats-1)*config.gato_adicional_por_noite_centavos,extras=extrasFor(nightStart,config),extraCents=extras.reduce((a,x)=>a+x.cents,0),reduction=discountFor(season,nights),before=season.diaria_centavos+extraCatsCents+extraCents;
   days.push({nightStart,date:day,billingDate:nightStart,season:season.key,seasonLabel:season.label,baseCents:season.diaria_centavos,extraCatsCents,extras,extraCents,beforeCents:before,discountCents:reduction,totalCents:before-reduction});beforeCents+=before;discountCents+=reduction;
  }
  const late=outMinutes>timeMinutes(config.horarios.limite_sem_meia_diaria),lateCents=late?config.checkout_apos_12h_centavos:0;beforeCents+=lateCents;const totalCents=beforeCents-discountCents;if(!Number.isSafeInteger(totalCents)||!Number.isSafeInteger(beforeCents))throw new Error('Revise a quantidade de gatos e o período.');
  return{start:input.start,end:input.end,checkoutTime:input.checkoutTime,cats,nights,late,lateCents,billableDays:nights+(late?.5:0),days,beforeCents,discountCents,totalCents};
 }
 function paymentPlans(serviceCents,cardSettings){
  const S=root.FelineSitterCore;if(!S)throw new Error('Configuração de pagamento indisponível.');
  const full=S.paymentPlans(serviceCents,cardSettings).filter(p=>p.method==='card'||p.id==='pix-full'),fullMaximum=Math.max(...full.filter(p=>p.method==='card').map(p=>p.count)),depositCents=Number((BigInt(serviceCents)+3n)/4n),balanceCents=serviceCents-depositCents;
  const plans=full.map(p=>({...p,id:'full-'+p.id,strategy:'full',serviceCents,depositCents:0,balancePrincipalCents:0,balanceTotalCents:0,payNowCents:p.totalCents,fullMaximum}));
  const pixBalanceCents=Number((BigInt(balanceCents)*95n+50n)/100n);
  plans.push({id:'deposit-pix',strategy:'deposit',method:'pix',title:'25% no Pix + restante no Pix no check-in, com 5% de desconto no restante',count:1,parts:[pixBalanceCents],serviceCents,depositCents,balancePrincipalCents:balanceCents,balanceTotalCents:pixBalanceCents,payNowCents:depositCents,totalCents:depositCents+pixBalanceCents,discountCents:balanceCents-pixBalanceCents,surchargeCents:0,fullMaximum});
  // O restante tem até uma parcela a menos que o pagamento integral, com mínimo de 1x.
  const balanceMaximum=Math.max(1,fullMaximum-1),balanceRules={...cardSettings,max_parcelas:balanceMaximum,parcela_base_minima:.01};
  for(const p of S.paymentPlans(balanceCents,balanceRules).filter(p=>p.method==='card'))plans.push({...p,id:'deposit-card-'+p.count,strategy:'deposit',title:'25% no Pix + restante no cartão em '+p.count+'x'+(p.surchargeCents===0?' sem juros':'')+' no check-in',serviceCents,depositCents,balancePrincipalCents:balanceCents,balanceTotalCents:p.totalCents,payNowCents:depositCents,totalCents:depositCents+p.totalCents,fullMaximum});
  return plans;
 }
 function whatsappUrl(result,config,paymentId,cardSettings){
  const plan=paymentPlans(result.totalCents,cardSettings).find(p=>p.id===paymentId);if(!plan)throw new Error('Escolha uma forma de pagamento para enviar sua cotação.');
  const i={home:String.fromCodePoint(0x1F3E1),calendar:String.fromCodePoint(0x1F5D3,0xFE0F),cat:String.fromCodePoint(0x1F431),check:String.fromCodePoint(0x2705),card:String.fromCodePoint(0x1F4B3),handshake:String.fromCodePoint(0x1F91D)};
  let payment;
  if(plan.strategy==='deposit'){
   const remaining=plan.method==='pix'?money(plan.balanceTotalCents)+' no Pix (5% de desconto sobre o restante)':root.FelineSitterCore.installmentCaption(plan)+' no cartão'+(plan.surchargeCents===0?' sem juros':'');
   payment='Sinal antecipado (25%) no Pix *'+money(plan.depositCents)+'* e restante até o dia do check-in: *'+remaining+'*';
  }else if(plan.method==='card'){
   payment='Total antecipado: *'+root.FelineSitterCore.installmentCaption(plan)+' no cartão'+(plan.surchargeCents===0?' sem juros':'')+'*';
  }else{
   payment='Total antecipado no Pix de *'+money(plan.totalCents)+' (5% de desconto)*';
  }
  const text=[
   '*Olá, equipe Feline! Gostaria de agendar a hospedagem '+(result.cats===1?'do meu gato':'dos meus gatos')+'!*','',
   i.home+' Serviço: Hotel para Gatos',
   i.calendar+' *Check-in: '+dateLabel(result.start)+' (horário a combinar)*',
   i.calendar+' *Check-out: '+dateLabel(result.end)+' às '+result.checkoutTime+'*',
   i.cat+' Gatos da mesma família: '+result.cats,
   i.check+' Estadia: '+result.nights+(result.nights===1?' noite':' noites')+(result.late?' + meia diária de saída':''),'',
   i.card+' Pagamento escolhido: '+payment,'',
   ...(config.politica_cancelamento?['Política de cancelamento: '+config.politica_cancelamento,'']:[]),
   i.handshake+' Aguardo o retorno da equipe Feline para confirmar a disponibilidade da acomodação e seguir com os próximos passos para reserva.'
  ];
  return'https://api.whatsapp.com/send?phone='+config.whatsapp+'&text='+encodeURIComponent(text.join('\n').normalize('NFC'));
 }


 root.FelineHotelCore=Object.freeze({DAY,parseDate,iso,addDays,timeMinutes,money,dateLabel,validate,seasonFor,discountFor,extrasFor,quote,paymentPlans,whatsappUrl});
})(typeof window==='object'?window:globalThis);

