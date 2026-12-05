# Configuração de DNS — `felineespecialidades.com.br` no GitHub Pages

Este guia é para **quem tem acesso à conta do domínio no Registro.br**. O objetivo é apontar o domínio para o site hospedado no GitHub Pages, com HTTPS, usando o **domínio raiz (apex) como endereço principal** e redirecionando o `www` para ele.

## Resultado esperado

| Endereço | Comportamento |
|---|---|
| `https://felineespecialidades.com.br` | Site publicado (endereço principal) |
| `https://www.felineespecialidades.com.br` | Redireciona (301) para `https://felineespecialidades.com.br` |
| `http://...` | Redireciona para `https://...` |

## O que o CNAME do `www` faz

O CNAME **não é um redirecionamento**. Ele é um apelido de DNS: diz que `www.felineespecialidades.com.br` é outro nome para `feline-especialidades.github.io`.

- Sem o CNAME, o `www` não chega aos servidores do GitHub Pages — e, portanto, nem existe redirecionamento.
- Com o CNAME, a requisição do `www` chega ao GitHub Pages; como o domínio personalizado configurado é o apex, o **próprio GitHub Pages responde com um 301** para `https://felineespecialidades.com.br`.
- O DNS sozinho não faz redirecionamento HTTP; quem redireciona é o servidor do GitHub Pages.
- O CNAME no apex não é permitido por DNS; por isso o apex usa registros `A`/`AAAA`.

## Dados do site

| Item | Valor |
|---|---|
| Domínio | `felineespecialidades.com.br` |
| Endereço principal | `felineespecialidades.com.br` (apex) |
| `www` | alias via CNAME, redirecionado pelo GitHub |
| Destino no GitHub Pages | `feline-especialidades.github.io` |
| Publicação | GitHub Actions (artefato estático) |

> **Importante:** não inclua `https://`, barras ou caminhos nos valores de DNS. Use exatamente os valores das tabelas abaixo.

---

## Ordem recomendada

1. **Responsável pelo GitHub** adiciona o domínio personalizado nas configurações do Pages.
2. **Responsável pelo domínio** cria os registros DNS (seções 2 e 3).
3. Aguardar a propagação (normalmente minutos; pode levar até 24h).
4. **Responsável pelo GitHub** ativa o HTTPS.
5. Testar o redirecionamento do `www`.

> O GitHub recomenda cadastrar o domínio no Pages **antes** de criar os registros DNS, para evitar *domain takeover*.

---

## 1. No GitHub (responsável pelo repositório)

1. Acesse o repositório `feline-especialidades/feline-website`.
2. Vá em **Settings → Pages**.
3. Em **Custom domain**, digite **`felineespecialidades.com.br`** (sem `www`) e clique em **Save**.
   - Se aparecer opção de **verificar domínio** (Verify domain), faça a verificação na conta/organização. Isso é recomendado por segurança.
4. **Não ative "Enforce HTTPS" ainda.** Ative somente depois que o DNS estiver propagado e o certificado emitido.
5. Confirme que a origem de publicação está em **GitHub Actions** (não em branch).

> Com deploy via GitHub Actions **não é necessário criar arquivo `CNAME`** no repositório. Se existir, o GitHub ignora.

---

## 2. No Registro.br (responsável pelo domínio)

O domínio está com os nameservers `a.auto.dns.br` / `b.auto.dns.br`, ou seja, usando o **DNS do próprio Registro.br**. Nesse caso, basta editar a zona DNS:

1. Acesse <https://registro.br> com a conta titular do domínio.
2. Em **Meus domínios**, selecione `felineespecialidades.com.br`.
3. Abra a aba **DNS** e clique em **Editar zona** (ou **Configurar zona DNS**).
4. Adicione os registros da seção 3.
5. Salve e aguarde o status indicar que a zona foi publicada.

Se o domínio estiver em outro provedor de DNS (Cloudflare, GoDaddy, etc.), use a tabela da seção 3 no painel desse provedor.

---

## 3. Registros DNS a criar

### 3.1 Domínio raiz (apex) — endereço principal

Crie **os quatro** registros A:

| Nome / Host | Tipo | Valor / Destino | TTL |
|---|---|---|---|
| `@` (ou em branco) | `A` | `185.199.108.153` | 3600 |
| `@` (ou em branco) | `A` | `185.199.109.153` | 3600 |
| `@` (ou em branco) | `A` | `185.199.110.153` | 3600 |
| `@` (ou em branco) | `A` | `185.199.111.153` | 3600 |

### 3.2 Subdomínio `www` — alias para o GitHub

| Nome / Host | Tipo | Valor / Destino | TTL |
|---|---|---|---|
| `www` | `CNAME` | `feline-especialidades.github.io` | 3600 (ou padrão) |

### 3.3 IPv6 (opcional, recomendado)

| Nome / Host | Tipo | Valor / Destino |
|---|---|---|
| `@` (ou em branco) | `AAAA` | `2606:50c0:8000::153` |
| `@` (ou em branco) | `AAAA` | `2606:50c0:8001::153` |
| `@` (ou em branco) | `AAAA` | `2606:50c0:8002::153` |
| `@` (ou em branco) | `AAAA` | `2606:50c0:8003::153` |

### Regras importantes

- O **CNAME do `www` é obrigatório** para que o `www` chegue ao GitHub e possa ser redirecionado.
- **Não use curinga** (`*.felineespecialidades.com.br`): risco de sequestro de subdomínios.
- **Não aponte** o `www` para `feline-especialidades.github.io/feline-website` nem para `*.pages.github.io`. O destino é só `feline-especialidades.github.io`.
- Remova registros antigos que conflitem (por exemplo, um CNAME no apex ou A antigos apontando para outra hospedagem).
- No apex **não existe CNAME**; por isso usamos os quatro registros A.
- Em provedores com proxy/CDN (ex.: Cloudflare), deixe os registros como **"DNS only" (nuvem cinza)**, não proxied. O proxy pode impedir a emissão do certificado do GitHub Pages e o redirecionamento correto.
- TTL: o padrão serve. Se quiser testar mais rápido, use 300 durante a configuração e aumente depois.

---

## 4. Verificação

### Pelo terminal (Linux/macOS)

```bash
# Deve retornar o CNAME do GitHub Pages
dig +short www.felineespecialidades.com.br CNAME

# Deve retornar os quatro IPs do GitHub Pages
dig +short felineespecialidades.com.br A

# Opcional: IPv6
dig +short felineespecialidades.com.br AAAA

# Testar o redirecionamento do www (depois do HTTPS ativo)
curl -I https://www.felineespecialidades.com.br
```

Resultados esperados:

- `www` → `feline-especialidades.github.io.`
- apex → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- `curl -I` do `www` → status `301` (ou `308`) com `Location: https://felineespecialidades.com.br/...`
- `curl -I` do apex → status `200`

### Pela web

- <https://dnschecker.org> → consultar `www.felineespecialidades.com.br` (CNAME) e `felineespecialidades.com.br` (A).
- No GitHub: **Settings → Pages** deve indicar que a verificação de DNS foi concluída.

---

## 5. Ativar HTTPS (responsável pelo GitHub)

1. Depois que o DNS estiver correto, volte em **Settings → Pages**.
2. Marque **Enforce HTTPS**.
3. O certificado pode levar até 24h para ficar disponível. Se a opção estiver cinza, aguarde e recarregue.

> O certificado do GitHub Pages cobre o domínio configurado (apex) e o `www`, então o redirecionamento `www → apex` funciona em HTTPS.

---

## 6. Checklist final

- [ ] Custom domain configurado como `felineespecialidades.com.br` (sem `www`)
- [ ] Quatro registros A no apex
- [ ] Registros AAAA no apex (opcional)
- [ ] CNAME `www` → `feline-especialidades.github.io`
- [ ] `dig` retornando os valores esperados
- [ ] `https://felineespecialidades.com.br` abrindo o site
- [ ] `https://www.felineespecialidades.com.br` redirecionando para o apex
- [ ] **Enforce HTTPS** ativado
- [ ] Nenhum registro curinga ou proxy ativo

---

## 7. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| "Domain's DNS record could not be retrieved" | Registros ainda não propagaram ou com erro de digitação | Aguardar, revisar nome/tipo/valor e remover conflitos |
| `www` não redireciona | CNAME do `www` ausente/errado ou custom domain configurado como `www` | Criar o CNAME e manter o custom domain no apex |
| Site abre em `http` mas não em `https` | Certificado ainda não emitido | Aguardar até 24h e conferir se não há proxy/CDN ativo |
| 404 no domínio | Deploy do GitHub Actions falhou ou `_site` sem `index.html` | Verificar a aba Actions e o artefato publicado |
| Loop de redirecionamento | `www` apontando para o apex por CNAME, ou dois domínios personalizados conflitantes | Apontar o CNAME para `feline-especialidades.github.io` e manter um único custom domain |
| Certificado não emite | Registros AAAA/A antigos ou proxy Cloudflare | Remover registros conflitantes e desativar o proxy |
| "Domain is already taken" no GitHub | Domínio configurado em outro repositório/conta | Remover o domínio do outro local ou verificar a titularidade |

---

## 8. Para o responsável pelo site (SEO após trocar o domínio principal)

Se o endereço principal passar de `www.` para o apex, atualize as URLs absolutas do site para evitar canônico apontando para o endereço redirecionado:

- `canonical` de todas as páginas;
- `og:url`;
- `og:image` (imagem social);
- `url`/`image` do JSON-LD;
- `sitemap.xml`;
- `robots.txt` (linha do Sitemap);
- `llms.txt`.

Troque `https://www.felineespecialidades.com.br` por `https://felineespecialidades.com.br` nesses pontos. Os links internos relativos (`index.html`, `assets/...`) não precisam mudar.

---

## Observações

- O **GitHub Pages não tem custo** para repositórios públicos. O domínio tem custo de registro/renovação, que é separado e continua sob responsabilidade do titular.
- O domínio está registrado no Registro.br e expira em **24/11/2027**. Mantenha a renovação em dia; se expirar, o site sai do ar e o domínio pode ser liberado.
- Alterações de DNS podem levar até **24 horas** para propagar, embora normalmente levem poucos minutos.
- Se no futuro a decisão mudar para usar `www` como endereço principal, inverta: configure o custom domain como `www` e mantenha o CNAME; o GitHub passará a redirecionar o apex para o `www`.
