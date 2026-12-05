
(function (root) {
  'use strict';
  const FALLBACK = 'Precisamos confirmar o valor para o seu endereço. Entre em contato com a Feline pelo WhatsApp.';
  const CONFIG_ID = 'feline-sitter-config';
  const defaultConfig = () => ({versao: 1, whatsapp: '5516992828309', geocodificacao: {provedor: 'geoapify', api_key: ''}, abreviacoes: [{abreviacao: 'Jd.', forma_completa: 'Jardim'}], tabela: []});
  const base = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  function moneyToCents(value) {
    if (typeof value === 'string') {
      let s = value.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
      if (/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
      else if (!/^\d+(?:\.\d{1,2})?$/.test(s)) throw new Error('Informe um valor válido com até duas casas decimais.');
      value = Number(s);
    }
    const cents = Math.round(value * 100);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || !Number.isSafeInteger(cents) || Math.abs(value * 100 - cents) > 0.000001) throw new Error('Informe um valor válido com até duas casas decimais.');
    return cents;
  }
  const formatPrice = cents => new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'}).format(cents / 100);
  function compile(input) {
    if (!input || input.versao !== 1 || !Array.isArray(input.tabela) || !Array.isArray(input.abreviacoes)) throw new Error('Configuração da calculadora inválida.');
    if (!/^\d{11,15}$/.test(String(input.whatsapp || ''))) throw new Error('Informe o WhatsApp com código do país e DDD, usando somente números.');
    if (!input.geocodificacao || input.geocodificacao.provedor !== 'geoapify' || typeof input.geocodificacao.api_key !== 'string') throw new Error('Configuração de busca de endereços inválida.');
    moneyToCents(input.acrescimo_domingo_feriado ?? 10);
    const extraRules=input.adicionais_por_visita;
    if(extraRules!==undefined && (!extraRules || typeof extraRules!=='object' || Array.isArray(extraRules) || !['domingo','feriado','ferias'].every(key=>extraRules[key]!==undefined)))throw new Error('Revise os adicionais por visita.');
    specialDayRates(input);
    if(input.periodos_ferias!==undefined) {
      if(!Array.isArray(input.periodos_ferias))throw new Error('Períodos de férias inválidos.');
      for(const p of input.periodos_ferias){if(!p || typeof p.nome!=='string' || !p.nome.trim())throw new Error('Informe o nome do período de férias.');const first=parseDate(p.inicio,'a data inicial das férias'),last=parseDate(p.fim,'a data final das férias');if(last<first)throw new Error('A data final das férias deve ser igual ou posterior à inicial.');}
    }
    if(input.pagamento_cartao!==undefined)validateCardRules(input.pagamento_cartao);
    if(input.feriados!==undefined) {
      const f=input.feriados;if(!f || !Array.isArray(f.fixos) || !Array.isArray(f.moveis) || !Array.isArray(f.adicionais))throw new Error('Calendário de feriados inválido.');
      for(const d of f.fixos){if(!/^\d{2}-\d{2}$/.test(d.mes_dia)||typeof d.nome!=='string'||!d.nome.trim())throw new Error('Revise os feriados fixos.');parseDate('2024-'+d.mes_dia,'a data do feriado');}
      for(const d of f.moveis)if(!['sexta_santa','corpus_christi','carnaval_domingo','carnaval_segunda','carnaval_terca'].includes(d.regra)||typeof d.nome!=='string'||!d.nome.trim())throw new Error('Feriado móvel inválido.');
      for(const d of f.adicionais){parseDate(d.data,'a data do feriado adicional');if(typeof d.nome!=='string'||!d.nome.trim())throw new Error('Informe o nome do feriado adicional.');}
    }
    if (input.regioes !== undefined) {
      if (!Array.isArray(input.regioes) || input.regioes.length !== 3 || new Set(input.regioes.map(r=>r.id)).size !== 3) throw new Error('Revise as três regiões do mapa.');
      for (const r of input.regioes) { if (!['tabela_1','tabela_2','tabela_3'].includes(r.id) || typeof r.nome!=='string' || !r.nome.trim()) throw new Error('Região de atendimento inválida.'); moneyToCents(r.valor_por_visita); }
    }
    if (input.mapa_aproximado !== undefined) {
      const m=input.mapa_aproximado;
      if (!m || !['largura','altura','margem_limite_px','x_lon_coef','x_offset','y_merc_coef','y_offset'].every(k=>Number.isFinite(m[k])) || m.largura<=0 || m.altura<=0 || m.margem_limite_px<0 || !['tabela_1','tabela_2'].every(k=>Array.isArray(m[k]) && m[k].length>=3 && m[k].every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite)))) throw new Error('Delimitações do mapa inválidas.');
    }
    const abbreviations = new Map();
    for (const entry of input.abreviacoes) {
      const from = base(entry.abreviacao), to = base(entry.forma_completa);
      if (!from || from.includes(' ') || !to || abbreviations.has(from)) throw new Error('Revise as abreviações: cada forma curta deve ser única e ter uma palavra.');
      abbreviations.set(from, to);
    }
    const normalize = value => base(value).split(' ').map(token => abbreviations.get(token) || token).join(' ');
    const seen = new Set(), index = new Map();
    if (input.tabela.length > 5000) throw new Error('A tabela excede o limite de 5.000 bairros.');
    const rows = input.tabela.map((item, i) => {
      const bairro = String(item.bairro ?? '').trim(), regiao = String(item.regiao_de_atendimento ?? '').trim();
      if (!bairro || bairro.length > 140 || !regiao || regiao.length > 140) throw new Error('Linha ' + (i + 1) + ': preencha bairro e região de atendimento.');
      const key = normalize(bairro);
      if (!key || seen.has(key)) throw new Error('Linha ' + (i + 1) + ': bairro repetido após normalizar acentos e abreviações: ' + bairro + '.');
      seen.add(key);
      const aliases = item.apelidos === undefined ? [] : item.apelidos;
      if (!Array.isArray(aliases) || aliases.some(a => typeof a !== 'string' || !a.trim() || a.length > 140)) throw new Error('Linha ' + (i + 1) + ': revise os apelidos do bairro.');
      const requiresAddress = item.consulta_por_endereco === true;
      let cents = null;
      if (!requiresAddress) try { cents = moneyToCents(item.valor_por_visita); } catch (e) { throw new Error('Linha ' + (i + 1) + ': ' + e.message); }
      return Object.freeze({id: i, bairro, regiao, cents, requiresAddress, referenceRegion:item.regiao_referencia || null, mapReference:item.referencia_mapa || null, mapBounds:item.limites_mapa || null, keys: [...new Set([bairro, ...aliases].map(normalize))]});
    });
    rows.forEach(row => row.keys.forEach(key => { if (!index.has(key)) index.set(key, []); index.get(key).push(row); }));
    return {rows, normalize, exact: value => index.get(normalize(value)) || [], suggest: value => {
      const query = normalize(value);
      return query ? rows.filter(row => row.keys.some(key => key.includes(query))).sort((a, b) => a.bairro.localeCompare(b.bairro, 'pt-BR')).slice(0, 12) : [];
    }};
  }
  function inSaoCarlos(city, state, country = 'br') { return base(city) === 'sao carlos' && ['sp', 'br sp', 'sao paulo'].includes(base(state)) && base(country) === 'br'; }
  function viaCepCandidates(data) {
    const records=Array.isArray(data)?data:[data];
    return records.filter(d=>d && !d.erro && inSaoCarlos(d.localidade,d.uf) && typeof d.bairro==='string' && d.bairro.trim()).map(d=>({bairro:d.bairro.trim(),logradouro:String(d.logradouro||''),cep:String(d.cep||''),complemento:String(d.complemento||''),descricao:[d.logradouro,d.complemento,d.cep,'São Carlos / SP'].filter(Boolean).join(' · '),fonte:'ViaCEP',endereco_tentado:true}));
  }
  function geoCandidates(data) {
    const candidates = [], seen = new Set();
    for (const p of Array.isArray(data?.results) ? data.results : []) {
      if (typeof p.country_code !== 'string' || !inSaoCarlos(p.city, p.state_code || p.state, p.country_code)) continue;
      if (p.state && base(p.state) !== 'sao paulo') continue;
      if (!['building', 'amenity', 'street'].includes(p.result_type)) continue;
      if (typeof p.rank?.confidence !== 'number' || p.rank.confidence < 0.85) continue;
      if (typeof p.rank.confidence_city_level === 'number' && p.rank.confidence_city_level < 0.9) continue;
      // Only the explicit neighborhood field is used. County, district and
      // commercial service regions are never substituted for a bairro.
      if (typeof p.suburb !== 'string' || !p.suburb.trim()) continue;
      const bairro = p.suburb.trim(), descricao = String(p.formatted || [p.street, p.postcode, p.city, p.state_code].filter(Boolean).join(' · '));
      const key = base(bairro) + '|' + base(descricao);
      if (seen.has(key)) continue;
      const ponto = Number.isFinite(p.lon) && Number.isFinite(p.lat) && Math.abs(p.lon) <= 180 && Math.abs(p.lat) <= 90 ? {lon:p.lon,lat:p.lat} : null;
      seen.add(key); candidates.push({bairro, descricao, fonte: 'Geoapify', ponto, endereco_preciso:p.result_type === 'building' && p.rank.confidence >= 0.9});
    }
    return candidates;
  }
  async function locate(query, config, options = {}) {
    const request = options.fetch || root.fetch.bind(root), signal = options.signal;
    if(query && typeof query==='object') {
      const street=String(query.street||'').trim(),number=String(query.number||'').trim(),cep=String(query.cep||'').replace(/\D/g,'');
      if(!cep && street.length<3)throw new Error('Informe o nome da rua ou um CEP válido.');
      if(cep && !/^\d{8}$/.test(cep))throw new Error('Informe um CEP com 8 números.');
      if(!cep && config.geocodificacao.api_key.trim()) {
        try {const found=await locate([street,number,'São Carlos','SP'].filter(Boolean).join(', '),config,options);if(found.length)return found.map(p=>({...p,endereco_tentado:true}));}catch(error){if(signal?.aborted)throw error;}
      }
      const url=cep ? 'https://viacep.com.br/ws/'+cep+'/json/' : 'https://viacep.com.br/ws/SP/'+encodeURIComponent('São Carlos')+'/'+encodeURIComponent(street)+'/json/';
      const response=await request(url,{signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin'});
      if(!response.ok)throw new Error('ADDRESS_SEARCH_FAILED');
      const data=await response.json(),records=Array.isArray(data)?data:[data];
      if(records.some(d=>d && !d.erro && d.localidade && d.uf) && !records.some(d=>d && inSaoCarlos(d.localidade,d.uf))) {const error=new Error('Endereço fora de São Carlos – SP.');error.code='OUTSIDE_SAO_CARLOS';throw error;}
      let found=viaCepCandidates(data);
      if(!cep) {const exact=found.filter(p=>streetKey(p.logradouro)===streetKey(street));if(exact.length)found=exact;}
      return filterAddressNumber(found,number);
    }
    query = String(query || '').trim();
    let url, parser;
    if (/^\d{5}-?\d{3}$/.test(query)) {
      url = 'https://viacep.com.br/ws/' + query.replace('-', '') + '/json/'; parser = viaCepCandidates;
    } else {
      if (query.length < 8 || !config.geocodificacao.api_key.trim()) throw new Error('ADDRESS_SEARCH_UNAVAILABLE');
      const params = new URLSearchParams({text: query, format: 'json', lang: 'pt', limit: '5', filter: 'countrycode:br', bias: 'countrycode:none', apiKey: config.geocodificacao.api_key.trim()});
      url = 'https://api.geoapify.com/v1/geocode/search?' + params.toString(); parser = geoCandidates;
    }
    const response = await request(url, {signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin'});
    if (!response.ok) throw new Error('ADDRESS_SEARCH_FAILED');
    return parser(await response.json());
  }
  function expandPlaces(places, compiled) {
    const results = [], seen = new Set();
    for (const place of places) {
      const matches = compiled.exact(place.bairro);
      for (const row of matches.length ? matches : [null]) {
        const item = {...place, bairro: row ? row.bairro : place.bairro, rowId: row ? row.id : null};
        const key = String(item.rowId) + '|' + compiled.normalize(item.bairro) + '|' + item.descricao;
        if (!seen.has(key)) { seen.add(key); results.push(item); }
      }
    }
    return results;
  }
  function addressNumberScore(place,number) {
    const n=Number.parseInt(number,10),text=base(place.complemento),numbers=(String(place.complemento||'').match(/\d+/g)||[]).map(Number);
    if(!Number.isFinite(n))return 1;
    if(/\bimpar(?:es)?\b/.test(text)&&n%2===0)return 0;if(/\bpar(?:es)?\b/.test(text)&&n%2!==0)return 0;
    if(!numbers.length)return 1;
    if(/^\d+$/.test(text))return n===numbers[0]?4:0;
    const parityBound=values=>values.length===2&&Math.abs(values[0]-values[1])===1?values.find(v=>v%2===n%2):null;
    if(text.includes('ate')){const max=parityBound(numbers)??Math.max(...numbers);return n<=max?2:0;}
    if(/\bde\b/.test(text)&&/\ba\b/.test(text)&&numbers.length>=2){const lower=numbers.length===4?(parityBound(numbers.slice(0,2))??Math.min(...numbers.slice(0,2))):Math.min(...numbers);const upper=numbers.length===4?(parityBound(numbers.slice(2))??Math.max(...numbers.slice(2))):Math.max(...numbers);return n>=lower&&n<=upper?3:0;}
    if(text.includes('ao fim')||text.includes('a partir')){const min=parityBound(numbers)??Math.min(...numbers);return n>=min?2:0;}
    return 1;
  }
  function filterAddressNumber(places,number) {
    const matches=places.filter(p=>addressNumberScore(p,number)>0);
    return (matches.length?matches:places.map(p=>({...p,numero_sem_faixa:true}))).sort((a,b)=>addressNumberScore(b,number)-addressNumberScore(a,number));
  }
  async function searchStreets(query,config,options={}) {
    const value=String(query||'').trim();if(streetKey(value).length<3)return [];
    return locate({street:value,number:'',cep:''},{...config,geocodificacao:{provedor:'geoapify',api_key:''}},options);
  }
  function streetOptions(places,query='') {
    const groups=new Map(),key=streetKey(query);
    for(const place of places){if(!place.logradouro?.trim())continue;const id=base(place.logradouro);if(!groups.has(id))groups.set(id,{id,logradouro:place.logradouro,places:[],bairros:[]});const group=groups.get(id);group.places.push(place);if(!group.bairros.includes(place.bairro))group.bairros.push(place.bairro);}
    return [...groups.values()].sort((a,b)=>Number(streetKey(b.logradouro)===key)-Number(streetKey(a.logradouro)===key)||Number(streetKey(b.logradouro).startsWith(key))-Number(streetKey(a.logradouro).startsWith(key))||a.logradouro.localeCompare(b.logradouro,'pt-BR')).slice(0,10);
  }
  function resolveVisitAddress(places,number,compiled,config) {
    const candidates=expandPlaces(filterAddressNumber(places,number),compiled);
    for(const candidate of candidates){const quoted=quote(candidate,compiled,config);if(quoted.ok)return {candidate,quoted};}
    return null;
  }
  function splitStreetAddress(value) {
    const match=/^(.+?)(?:,\s*|\s+n[ºo°.]*\s*)(\d+[a-z]?|s\s*\/?\s*n)\s*$/i.exec(String(value||'').trim());
    return match&&streetKey(match[1]).length>=3?{street:match[1].trim(),number:match[2].replace(/\s/g,'')}:{street:String(value||'').trim(),number:''};
  }
  function parseCsv(text) {
    text = String(text).replace(/^\uFEFF/, '');
    const header = text.split(/\r?\n/, 1)[0] || '';
    let delimiter = ';';
    if (!header.includes(';')) delimiter = header.includes('\t') ? '\t' : ',';
    const all = []; let row = [], value = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') { if (quoted && text[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
      else if (c === delimiter && !quoted) { row.push(value); value = ''; }
      else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(value); if (row.some(v => v.trim())) all.push(row); row = []; value = ''; }
      else value += c;
    }
    if (quoted) throw new Error('CSV com aspas sem fechamento.');
    row.push(value); if (row.some(v => v.trim())) all.push(row);
    if (!all.length) throw new Error('O CSV está vazio.');
    const columns = all.shift().map(base);
    const names = ['bairro', 'regiao de atendimento', 'valor por visita'];
    const positions = names.map(name => columns.indexOf(name));
    if (positions.includes(-1)) throw new Error('Use as colunas bairro;regiao_de_atendimento;valor_por_visita. A coluna apelidos é opcional.');
    if (new Set(columns).size !== columns.length) throw new Error('O CSV possui colunas repetidas.');
    const alias = columns.indexOf('apelidos'), varies = columns.indexOf('consulta por endereco');
    return all.map(values => {
      const requiresAddress = varies >= 0 && ['sim','true','1'].includes(base(values[varies] || ''));
      return {bairro: (values[positions[0]] || '').trim(), regiao_de_atendimento: (values[positions[1]] || '').trim(), valor_por_visita: requiresAddress ? null : (values[positions[2]] || '').trim(), apelidos: alias < 0 ? [] : String(values[alias] || '').split('|').map(s => s.trim()).filter(Boolean), ...(varies >= 0 ? {consulta_por_endereco:requiresAddress} : {})};
    });
  }
  function csvText(rows) {
    const quote = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    return '\uFEFFbairro;regiao_de_atendimento;valor_por_visita;apelidos;consulta_por_endereco\r\n' + rows.map(row => [row.bairro, row.regiao_de_atendimento, row.valor_por_visita, (row.apelidos || []).join(' | '), row.consulta_por_endereco ? 'sim' : 'não'].map(quote).join(';')).join('\r\n');
  }
  function inside(point, polygon) {
    let found = false; const [x,y] = point;
    for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
      const [a,b]=polygon[i], [c,d]=polygon[j];
      if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) found=!found;
    }
    return found;
  }
  function lineDistance(point, polygon) {
    const [x,y]=point; let closest=Infinity;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
      const [a,b]=polygon[i], [c,d]=polygon[j], dx=c-a, dy=d-b;
      const t=dx*dx+dy*dy ? Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy))) : 0;
      closest=Math.min(closest,Math.hypot(x-a-t*dx,y-b-t*dy));
    }
    return closest;
  }
  function mapRegion(point, map, approximate=false) {
    if (!point || !map || !Number.isFinite(point.lon) || !Number.isFinite(point.lat) || Math.abs(point.lat)>=90) return null;
    const x=map.x_lon_coef*point.lon+map.x_offset, y=map.y_merc_coef*Math.log(Math.tan(Math.PI/4+point.lat*Math.PI/360))+map.y_offset;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x<0 || x>map.largura || y<0 || y>map.altura) return null;
    const edge=Math.min(x,map.largura-x,y,map.altura-y,lineDistance([x,y],map.tabela_1),lineDistance([x,y],map.tabela_2));
    if (!approximate && edge<=map.margem_limite_px) return null;
    return inside([x,y],map.tabela_1) ? 'tabela_1' : inside([x,y],map.tabela_2) ? 'tabela_2' : 'tabela_3';
  }
  function streetKey(value) {
    const titles={dr:'doutor',dra:'doutora',prof:'professor',profa:'professora',mal:'marechal',cap:'capitao',cel:'coronel',eng:'engenheiro'};
    const tokens=base(value).split(' ');if(['rua','r','avenida','av','alameda','al','travessa','tv','estrada','est','rodovia','rod'].includes(tokens[0]))tokens.shift();
    return tokens.map(t=>titles[t]||t).join(' ');
  }
  function pixelRegion(point,map) {
    if(!map || point[0]<0 || point[0]>map.largura || point[1]<0 || point[1]>map.altura)return null;
    return inside(point,map.tabela_1)?'tabela_1':inside(point,map.tabela_2)?'tabela_2':'tabela_3';
  }
  function streetRegion(name,row,config) {
    const key=streetKey(name);if(!key || !config.mapa_aproximado)return null;
    const streets=(config.ruas||[]).filter(s=>[s.logradouro,...(s.apelidos||[])].some(n=>streetKey(n)===key));
    const reference=row?.mapReference,bounds=row?.mapBounds || (reference?[reference[0]-100,reference[1]-100,reference[0]+100,reference[1]+100]:null);
    const scores=new Map();
    for(const street of streets)for(const path of street.trechos)for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const steps=Math.max(1,Math.ceil(length/5));
      for(let j=0;j<steps;j++) {
        const t=(j+.5)/steps,point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        if(bounds && (point[0]<bounds[0] || point[0]>bounds[2] || point[1]<bounds[1] || point[1]>bounds[3]))continue;
        const region=pixelRegion(point,config.mapa_aproximado);if(region)scores.set(region,(scores.get(region)||0)+length/steps);
      }
    }
    return [...scores].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
  }
  function quote(candidate, table, config, specialDay=false) {
    if(!candidate)return {ok:false,reason:'unknown'};
    const row=table.rows.find(item=>item.id===candidate.rowId && table.exact(candidate.bairro).some(r=>r.id===item.id));
    const located=candidate.fonte==='ViaCEP' || candidate.fonte==='Geoapify';
    if(!row && !located)return {ok:false,reason:'unknown'};
    if(row?.requiresAddress && !candidate.endereco_tentado && !candidate.ponto)return {ok:false,reason:'address_required'};
    let regionId=candidate.ponto ? mapRegion(candidate.ponto,config.mapa_aproximado,config.estimativa_mapa_autorizada===true) : null;
    let method=regionId?'endereco':null;
    if(!regionId && candidate.logradouro) {regionId=streetRegion(candidate.logradouro,row,config);if(regionId)method='rua';}
    if(!regionId && row?.requiresAddress && config.estimativa_mapa_autorizada) {regionId=row.referenceRegion;method='bairro';}
    let cents=row?.cents,region=row?.regiao;
    if(regionId) {
      const rate=(config.regioes||[]).find(item=>item.id===regionId);if(!rate)return {ok:false,reason:'unknown'};
      cents=row && !row.requiresAddress && base(row.regiao)===base(rate.nome) ? row.cents : moneyToCents(rate.valor_por_visita);region=rate.nome;
    }
    if(cents===null || cents===undefined)return {ok:false,reason:'unknown'};
    const extra=specialDay?moneyToCents(config.acrescimo_domingo_feriado??10):0;
    return {ok:true,bairro:row?.bairro||candidate.bairro,region,baseCents:cents,extraCents:extra,totalCents:cents+extra,method:method||'bairro',addressLocated:located,approximate:true};
  }
  const DAY_MS=86400000;
  function parseDate(value,label='a data') {
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));if(!match)throw new Error('Informe '+label+'.');
    const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]),date=new Date(Date.UTC(year,month-1,day));
    if(year<1900 || year>2099 || date.getUTCFullYear()!==year || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day)throw new Error('Revise '+label+'.');
    return date;
  }
  const isoDate=date=>date.toISOString().slice(0,10);
  function easter(year) {
    const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
    return new Date(Date.UTC(year,month-1,day));
  }
  function holidaysForYear(year,config) {
    const data=config.feriados||{},holidays=new Map(),add=(date,name)=>{if(!holidays.has(date))holidays.set(date,[]);holidays.get(date).push(name);};
    for(const item of data.fixos||[]) {const date=year+'-'+item.mes_dia;try{parseDate(date);add(date,item.nome);}catch(_){}}
    const sunday=easter(year);
    for(const item of data.moveis||[]) {const offset=({sexta_santa:-2,corpus_christi:60,carnaval_domingo:-49,carnaval_segunda:-48,carnaval_terca:-47})[item.regra]??null;if(offset!==null)add(isoDate(new Date(sunday.getTime()+offset*DAY_MS)),item.nome);}
    for(const item of data.adicionais||[]) {if(parseDate(item.data).getUTCFullYear()===year)add(item.data,item.nome);}
    return holidays;
  }
  function specialDayRates(config) {
    const rates=config.adicionais_por_visita||{},legacy=config.acrescimo_domingo_feriado??10;
    return {sunday:moneyToCents(rates.domingo??legacy),holiday:moneyToCents(rates.feriado??legacy),vacation:moneyToCents(rates.ferias??legacy)};
  }
  function periodTotal(baseCents,start,end,visitsPerDay,config) {
    const first=parseDate(start,'a data inicial'),last=parseDate(end,'a data final'),visits=Number(visitsPerDay);
    if(last<first)throw new Error('A data final deve ser igual ou posterior à data inicial.');
    const count=Math.round((last-first)/DAY_MS)+1;if(count>366)throw new Error('Consulte um período de até 366 dias.');
    if(![1,2].includes(visits))throw new Error('Selecione 1 ou 2 visitas por dia.');
    if(!Number.isSafeInteger(baseCents) || baseCents<0)throw new Error('Valor por visita inválido.');
    const rates=specialDayRates(config),calendars=new Map(),days=[],vacations=config.periodos_ferias||[];
    let normalVisits=0,specialVisits=0,totalCents=0,additionalCents=0;
    for(let i=0;i<count;i++) {
      const date=new Date(first.getTime()+i*DAY_MS),year=date.getUTCFullYear(),iso=isoDate(date);
      if(!calendars.has(year))calendars.set(year,holidaysForYear(year,config));
      const names=calendars.get(year).get(iso)||[],sunday=date.getUTCDay()===0,extras=[];
      if(sunday)extras.push({type:'domingo',label:'Domingo',count:1,cents:rates.sunday});
      // Cada registro de feriado cobra seu adicional, inclusive registros idênticos.
      const holidayGroups=new Map();names.forEach(name=>holidayGroups.set(name,(holidayGroups.get(name)||0)+1));
      holidayGroups.forEach((quantity,label)=>extras.push({type:'feriado',label,count:quantity,cents:rates.holiday*quantity}));
      const vacationMatches=vacations.filter(p=>iso>=p.inicio&&iso<=p.fim);
      if(vacationMatches.length)extras.push({type:'ferias',label:'Férias',count:vacationMatches.length,cents:rates.vacation*vacationMatches.length});
      const extraCents=extras.reduce((sum,item)=>sum+item.cents,0),special=extras.length>0,price=baseCents+extraCents,subtotal=price*visits;
      if(special)specialVisits+=visits;else normalVisits+=visits;
      totalCents+=subtotal;additionalCents+=extraCents*visits;
      days.push({date:iso,holidayNames:[...names],sunday,special,extras,extraCents,vacationNames:vacationMatches.map(p=>p.nome),visits,priceCents:price,subtotalCents:subtotal});
    }
    if(!Number.isSafeInteger(totalCents))throw new Error('O total excede o limite da calculadora.');
    return {start,end,daysCount:count,visitsPerDay:visits,totalVisits:count*visits,normalVisits,specialVisits,baseCents,baseTotalCents:baseCents*count*visits,additionalCents,totalCents,days};
  }
  function scheduleTotal(baseCents,schedule,config) {
    const mode=String(schedule?.mode||'1');
    if(!['1','2','alternate','specific'].includes(mode))throw new Error('Escolha a frequência das visitas.');
    let start=schedule.start,end=schedule.end,selected;
    if(mode==='specific'){
      if(!Array.isArray(schedule.dates)||!schedule.dates.length)throw new Error('Marque pelo menos um dia no calendário.');
      selected=[...new Set(schedule.dates.map(value=>isoDate(parseDate(value,'um dos dias selecionados'))))].sort();
      if(selected.length>366)throw new Error('Selecione até 366 dias de visita.');
      start=selected[0];end=selected.at(-1);
    }
    const period=periodTotal(baseCents,start,end,mode==='2'?2:1,config);
    if(mode==='1'||mode==='2')return {...period,scheduleMode:'daily',dates:period.days.map(day=>day.date),frequencyLabel:mode==='1'?'1 visita por dia':'2 visitas por dia'};
    const chosen=selected?new Set(selected):null,days=period.days.filter((day,index)=>mode==='alternate'?index%2===0:chosen.has(day.date)),visits=days.reduce((sum,day)=>sum+day.visits,0);
    const sum=key=>days.reduce((value,day)=>value+day[key],0);
    return {...period,start:days[0].date,end:days.at(-1).date,periodStart:period.start,periodEnd:period.end,scheduleMode:mode,dates:days.map(day=>day.date),calendarDaysCount:period.daysCount,daysCount:days.length,totalVisits:visits,normalVisits:days.filter(day=>!day.special).length,specialVisits:days.filter(day=>day.special).length,baseTotalCents:baseCents*visits,additionalCents:sum('extraCents'),totalCents:sum('subtotalCents'),days,frequencyLabel:mode==='alternate'?'Dias alternados (dia sim, dia não) · 1 visita por dia de atendimento':'Dias específicos · 1 visita por dia selecionado'};
  }
  function validateCardRules(rules) {
    if(!rules||rules.prazo_recebimento_dias!==30||!Number.isInteger(rules.max_parcelas)||rules.max_parcelas<1||rules.max_parcelas>6||moneyToCents(rules.parcela_base_minima)<=0)throw new Error('Configuração das parcelas do cartão inválida.');
    const free=rules.parcelas_sem_juros??1;if(!Number.isInteger(free)||free<1||free>6)throw new Error('Revise o número de parcelas sem juros.');
    for(let n=1;n<=6;n++){const rate=rules.taxas_efetivas_bps?.[n];if(!Number.isInteger(rate)||rate<0||rate>=10000)throw new Error('Revise a taxa efetiva de '+n+'x no cartão.');}
  }
  function paymentPlans(totalCents,rules) {
    if(!Number.isSafeInteger(totalCents)||totalCents<0)throw new Error('Total inválido.');
    validateCardRules(rules);
    const baseTotal=BigInt(totalCents),pixTotal=Number((baseTotal*95n+50n)/100n),plans=[{id:'pix-full',method:'pix',title:'Pix à vista',count:1,parts:[pixTotal],totalCents:pixTotal,discountCents:totalCents-pixTotal,surchargeCents:0}];
    if(totalCents>50000){const first=Number((baseTotal+1n)/2n);plans.push({id:'pix-half',method:'pix',title:'Pix em duas etapas',count:2,parts:[first,totalCents-first],totalCents,discountCents:0,surchargeCents:0});}
    plans.push({id:'card-1',method:'card',title:'Cartão de crédito em 1x sem juros',count:1,parts:[totalCents],totalCents,discountCents:0,surchargeCents:0,rateBps:rules.taxas_efetivas_bps[1],netCents:Number((baseTotal*BigInt(10000-rules.taxas_efetivas_bps[1])+5000n)/10000n)});
    const max=Math.min(6,rules.max_parcelas,Math.floor(totalCents/moneyToCents(rules.parcela_base_minima)));
    for(let count=2;count<=max;count++){
      const rateBps=rules.taxas_efetivas_bps[count],retained=BigInt(10000-rateBps),denominator=retained*BigInt(count),free=count<=(rules.parcelas_sem_juros??1);
      const part=free?Math.floor(totalCents/count):Number((baseTotal*10000n+denominator-1n)/denominator),parts=Array.from({length:count},(_,i)=>part+(free&&i<totalCents%count?1:0)),financed=parts.reduce((sum,value)=>sum+value,0);
      if(!Number.isSafeInteger(part)||!Number.isSafeInteger(financed))throw new Error('Total parcelado inválido.');
      plans.push({id:'card-'+count,method:'card',title:'Cartão de crédito em '+count+'x'+(free?' sem juros':''),count,parts,totalCents:financed,discountCents:0,surchargeCents:financed-totalCents,rateBps,netCents:Number((BigInt(financed)*retained+5000n)/10000n)});
    }
    return plans;
  }

  function installmentCaption(plan) {
    const groups=new Map();for(const value of plan.parts)groups.set(value,(groups.get(value)||0)+1);
    return [...groups].map(([value,count])=>count+'x de '+formatPrice(value)).join(' + ');
  }
  function quoteWhatsAppUrl(whatsapp,details) {
    const phone=String(whatsapp||'');if(!/^\d{10,15}$/.test(phone))throw new Error('WhatsApp inválido.');
    const {query={},candidate={},quoted,total,paymentId,paymentSettings}=details,payment=paymentPlans(total.totalCents,paymentSettings).find(plan=>plan.id===paymentId);
    if(!payment)throw new Error('Selecione uma forma de pagamento válida.');
    const clean=value=>String(value||'').normalize('NFC').replace(/\s+/g,' ').trim(),formatDate=value=>new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(parseDate(value));
    const icon={home:String.fromCodePoint(0x1F3E1),calendar:String.fromCodePoint(0x1F5D3,0xFE0F),car:String.fromCodePoint(0x1F697),check:String.fromCodePoint(0x2705),card:String.fromCodePoint(0x1F4B3),handshake:String.fromCodePoint(0x1F91D)};
    const address=[clean(query.street||candidate.logradouro),clean(query.number)].filter(Boolean).join(', '),zip=clean(query.cep||candidate.cep).replace(/^(\d{5})(\d{3})$/,'$1-$2'),region=/^tabela ([123])$/.exec(base(quoted.region)),locality=region?'Localidades '+region[1]:clean(quoted.region);
    const paymentDetail=payment.id==='pix-half'
      ? '\n50% antecipados no Pix: *'+formatPrice(payment.parts[0])+'*.\nRestante de 50% no Pix até o último dia das visitas: *'+formatPrice(payment.parts[1])+'*.'
      : '';
    const lines=[
      '*Olá, equipe Feline! Gostaria de agendar os cuidados do meu pet!*','',
      icon.home+' Serviço: Atendimento a domicílio - Pet Sitter',
      icon.calendar+' Início das visitas: '+formatDate(total.start),
      icon.calendar+' Término das visitas: '+formatDate(total.end),
      icon.car+' Frequência: '+(total.frequencyLabel||total.visitsPerDay+(total.visitsPerDay===1?' visita por dia':' visitas por dia')),
      ...(['alternate','specific'].includes(total.scheduleMode)?[icon.calendar+' Dias das visitas: '+total.dates.map(formatDate).join(', ')]:[]),
      icon.check+' Total de visitas: '+total.totalVisits,'',
      icon.home+' Endereço: '+address+' - Bairro: '+clean(quoted.bairro)+' - CEP: '+(zip||'não informado'),
      icon.home+' Tabela: '+(locality||'conforme endereço')+' - Cidade: São Carlos - SP','',
      icon.card+' Valor do serviço: '+formatPrice(total.totalCents)+' - Pagamento escolhido: '+payment.title+' (valor total: '+formatPrice(payment.totalCents)+')'+paymentDetail,'',
      icon.handshake+' Aguardo o retorno da equipe Feline para confirmar a disponibilidade no atendimento e seguir com os próximos passos.'
    ];
    // Envio direto: preserva os bytes UTF-8 sem o redirecionamento do link curto.
    return 'https://api.whatsapp.com/send?phone='+phone+'&text='+encodeURIComponent(lines.join('\n').normalize('NFC'));
  }

  const configPattern = () => /(<script\b(?=[^>]*\bid=["']feline-sitter-config["'])[^>]*>)([\s\S]*?)(<\/script\s*>)/gi;
  const safeJson = data => JSON.stringify(data, null, 2).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  function extractConfig(source) {
    const matches = [...source.matchAll(configPattern())];
    if (matches.length !== 1) throw new Error('Abra o HTML da Feline que contém esta calculadora.');
    const config = JSON.parse(matches[0][2]); compile(config); return config;
  }
  function replaceConfig(source, config) {
    compile(config); extractConfig(source);
    return source.replace(configPattern(), (_, start, old, end) => start + '\n' + safeJson(config) + '\n' + end);
  }
  root.FelineSitterCore = Object.freeze({FALLBACK, CONFIG_ID, defaultConfig, base, moneyToCents, formatPrice, compile, inSaoCarlos, viaCepCandidates, geoCandidates, locate, expandPlaces, addressNumberScore, filterAddressNumber, searchStreets, streetOptions, resolveVisitAddress, splitStreetAddress, parseCsv, csvText, inside, lineDistance, mapRegion, streetKey, streetRegion, quote, parseDate, isoDate, easter, holidaysForYear, specialDayRates, periodTotal, scheduleTotal, paymentPlans, installmentCaption, quoteWhatsAppUrl, safeJson, extractConfig, replaceConfig});
})(typeof window === 'object' ? window : globalThis);

