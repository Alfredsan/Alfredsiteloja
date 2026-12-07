# HOST-01: para onde levar o site (comparação, só documento)

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi migrado, nenhuma conta foi criada e
> nenhuma configuração mudou. **Não é decisão:** a escolha da hospedagem é do Alfredo, por ADR.
>
> **Motivo:** o projeto está no plano **Hobby** da Vercel, e o Alfredo pretende sair dela (provavelmente para a Netlify).
>
> **Revisão de 07/12 (noite):** entrou a seção 6, com o protocolo do **experimento na Netlify**, autorizado pelo
> Alfredo. O experimento é reversível, sem produção, ainda não foi executado, e o plano B é a Vercel Pro. Também entrou
> na seção 4 o limitador sem IP do #87.
>
> **Fontes:** documentação e termos oficiais de cada empresa, lidos em 07/12/2026, com a data de atualização de cada página
> quando ela mostra uma. Onde a página não diz, está escrito **"não confirmado"**. Preços em dólar, sem impostos, sujeitos
> a mudança.

## 0. O que o app precisa (medido no código em 07/12)

- **Next.js `^15.5`**, React 19, App Router:
  - `src/middleware.ts` (sessão do painel);
  - **Server Actions** (`src/app/admin/acoes.ts`, `src/app/admin/loja/acoes.ts`);
  - leitura no servidor com `fetch` e `next: { revalidate: 60, tags: ['cardapio'] }`, e `revalidateTag('cardapio')` ao
    salvar a loja;
  - `next/image` (`Foto.tsx`).
- **Depois (ARQ-07, PR #87):**
  - rota `POST /api/pedido/cotacao` com chave secreta só no servidor;
  - variáveis separadas por ambiente (D5);
  - **cabeçalho de IP confiável** para o limitador;
  - volta atrás rápida.
- **Uso comercial:** é o cardápio e os pedidos de uma pizzaria. Mesmo sem pagamento online (a P3e ainda não existe), é
  uso de negócio.

## 1. Uso comercial no plano gratuito (o ponto que motivou a troca)

| Hospedagem | O que os termos dizem (07/12) | Leitura |
|---|---|---|
| **Vercel Hobby** | Termos de Serviço (`vercel.com/legal/terms`, atualizados em 19/10/2026), seção 4, "Hobby Plan": *"You shall only use the Services under a Hobby plan for your personal or non-commercial use."* A página não define "non-commercial", e a documentação do Hobby e a de *fair use* não dão exemplos. | **O Hobby é para uso pessoal ou não comercial.** O site de uma pizzaria, pela leitura simples do texto, é uso comercial. O texto não traz definição nem exemplo, então não é parecer jurídico. Para confirmar, perguntar ao suporte da Vercel. |
| **Netlify Free** | Os Termos de Uso (`netlify.com/legal/terms-of-use`, atualizados em 14/10/2026) remetem ao *Self-Serve Subscription Agreement* (PDF). **Não consegui ler o PDF**, porque o extrator não leu o texto. Não achei cláusula de "não comercial" nas páginas lidas. | **Não confirmado.** Ler o *Self-Serve Subscription Agreement* antes de decidir. |
| **Cloudflare Workers Free** | O *Self-Serve Subscription Agreement* (`cloudflare.com/terms`, atualizado em 12/09/2025), seção 2.2.1, não traz cláusula de uso comercial, segundo a leitura do agente. Há uma restrição que importa: não *"process or collect personal or business credit card information on any web property that is receiving Free Services"*. | Uso comercial **não aparece proibido**. **Atenção para a P3e:** pagamento por link externo (InfinitePay) não coleta cartão no site, mas qualquer formulário de cartão no próprio site exigiria plano pago. |
| **Fly.io** | Não há plano gratuito no sentido usual: há um crédito de US$ 5 por mês na conta pessoal com cartão cadastrado. Não achei cláusula de "não comercial" nas páginas de preço e de plano. | **Não confirmado** nos termos. Na prática, é pago por uso. |
| **Vercel Pro** | US$ 20 por mês, com 1 assento e US$ 20 de crédito de uso (`vercel.com/docs/plans/pro`, atualizado em 15/09/2026). | É o plano da Vercel para uso comercial. |

## 2. Comparação pelos critérios do Alfredo

| Critério | **Netlify** | **Vercel Pro** | **Cloudflare Workers** (OpenNext) | **Container: Fly.io** (região `gru`, São Paulo) |
|---|---|---|---|---|
| **Uso comercial no gratuito** | Não confirmado (seção 1) | Não se aplica (pago); o Hobby **não** permite | Não aparece proibido; sem cartão no site gratuito | Não há gratuito de fato |
| **Next.js 15**: App Router, Server Actions, middleware, leitura no servidor | Documentação Next.js (atualizada em 04/02/2026): App Router, Server Actions, ISR, SSR, *Route Handlers* com **"Full Support"**. O middleware roda em Edge Functions, sem *addons* C++ nem sistema de arquivos. Revalidação "by path or by tag". | Nativo (é da Vercel) | OpenNext: "latest minor of Next.js 15", App Router, middleware, ISR e *Route Handlers*, só no runtime Node.js. **Server Actions e `revalidateTag` não estão na lista da página: não confirmado.** Limite do Worker: **3 MiB comprimido no Free** e 10 MiB no Paid. Suporte no Windows "not guaranteed". | Next.js em modo `standalone` num container: tudo do Next funciona como em `next start`. O cache de `revalidate` e as tags ficam no disco da máquina, e com mais de uma máquina o cache não é compartilhado. |
| **Prazo das funções** | Síncrona: **60 s** (página de configuração de funções) | 300 s por padrão, até 800 s (Fluid compute) | **CPU de 10 ms por requisição no Free** (tempo de CPU, não de relógio); no Paid, 30 s por padrão, até 5 min | Sem limite de função: é um processo contínuo |
| **Variáveis por ambiente** (produção × prévia, com o isolamento do D5) | Contextos Production, Deploy Previews e Branch deploys, e valor por branch (com curinga). "Contains secret values" marca o segredo. **Builds não confiáveis** (fork) **esperam aprovação por padrão**, e há a opção de não passar as variáveis sensíveis. Escopos por etapa (build e funções) só no Pro. | Production, Preview (com branch específica) e Development; Sensitive; proteção de fork | `vars` e *secrets* por ambiente no `wrangler`. Prévia por versão; **o isolamento da prévia não foi conferido** | Um app por ambiente (por exemplo `pizzaria-prod` e `pizzaria-homolog`), com `fly secrets` separados. O isolamento é total, mas não há prévia por PR pronta. |
| **Cabeçalho de IP confiável** (ARQ-07, 3.1) | **Não confirmado.** A documentação mostra só o `context.ip` das funções e diz *"Netlify doesn't add specific headers to edge function requests"*. Não achei o `x-nf-client-connection-ip` documentado como confiável. É preciso testar a falsificação na prévia antes de usar. | `x-vercel-forwarded-for` (documentado, 06/12) | **`CF-Connecting-IP`** (documentado: *"provides the client IP address connecting to Cloudflare"*) | **`Fly-Client-IP`** (documentado). Com outro proxy na frente, ele vira o IP do proxy. |
| **Logs** | Funções: "at least 24 hours", e 7 dias em alguns planos pagos | Hobby **1 hora**; Pro **1 dia** (30 dias com Observability Plus) | Workers Logs: até **7 dias**; o que vale no Free não foi confirmado | Busca de logs no Grafana com 7 dias |
| **Domínio e TLS** | Domínio próprio com HTTPS automático (Let's Encrypt) no Free | Incluído | Domínio próprio com certificado automático; exige a zona DNS na Cloudflare | `fly certs add` com certificado automático |
| **Volta atrás (rollback)** | "Publish Deploy" de um deploy anterior, **"instantaneous"**. Travar a publicação automática ("Lock to stop auto publishing") evita que um push novo desfaça a volta. | Instant Rollback (Hobby e Pro) | `wrangler rollback` ou pelo painel; últimas 100 versões, guardadas por 30 dias; não volta os recursos ligados ao Worker | Não há comando de rollback: `fly deploy --image` com a imagem anterior; a Fly "não promete" guardar imagens para sempre |
| **Custo estimado** (site pequeno) | Free: US$ 0 com 300 créditos por mês. Personal: US$ 9. Pro: US$ 20. Banda a 20 créditos por GB. | **US$ 20 por mês** + uso acima do crédito | Free: US$ 0 (100 mil requisições por dia). Paid: **mínimo de US$ 5 por mês** | Cerca de **US$ 3,54 por mês** (shared-cpu-1x, 256 MB, em `gru`) por máquina, mais a homologação. 256 MB pode ser pouco para o Next, e 512 MB (shared-cpu-2x) sai por volta de US$ 7 em `gru` (estimativa pelo multiplicador da região). |
| **Limite de requisições na plataforma** | Não verificado | **WAF Rate Limiting** em todos os planos (40 regras no Pro) | Regras de *rate limiting* da Cloudflare (não verificado para o Free) | Não tem; fica no app (ARQ-07, 3.1) |

**Leitura (não é decisão):**
- **Netlify:** cobre o Next.js 15 do app com a menor mudança. Três pontos precisam ser fechados antes de escolher:
  - a cláusula de uso comercial do *Self-Serve Agreement*;
  - um **cabeçalho de IP confiável comprovado**;
  - o comportamento dos segredos nas prévias, com o mesmo isolamento do D5.
- **Vercel Pro:** é o caminho de menor risco técnico (nada muda no código nem no processo, e ganha o WAF e 1 dia de logs).
  Custa US$ 20 por mês.
- **Cloudflare:** é barata e tem o cabeçalho de IP documentado. Mas o **limite de 10 ms de CPU no Free** e o **tamanho de
  3 MiB** são riscos reais para um app Next.js com Server Actions. Na prática, exigiria o Paid (US$ 5) e uma prova de
  build e de Server Actions.
- **Fly.io (container):** dá controle total e roda o Next "de verdade". Em troca, cabem ao projeto o rollback por imagem,
  a falta de prévia por PR e o cache de cada máquina.

## 3. Plano de virada (qualquer destino)

1. **Preparar sem tocar no ar:**
   - criar o projeto na hospedagem nova, ligado ao mesmo repositório, com a **produção pausada** (sem domínio);
   - variáveis por ambiente com o mesmo isolamento do D5:
     - prévia só com a homologação;
     - segredo da prévia só em branches confiáveis;
     - produção sem chave secreta até o gate da ARQ-07;
     - nomes das variáveis (nunca valores) anotados no ADR-064.
2. **Provar na prévia da hospedagem nova, contra a homologação:**
   - **E2E da homologação verde** (`test:e2e:homolog`, 127/127 ou o total da época);
   - `conferir-ref.ts` mostrando só o ref da homologação no código servido;
   - login inválido no `/admin` aparecendo **nos logs da homologação** (a mesma prova que o D5 pede);
   - teste de falsificação do cabeçalho de IP (seção 2, ARQ-07 3.1);
   - rollback ensaiado.
3. **A Vercel segue no ar** até o passo 2 estar todo verde, com evidência no cofre.
4. **Troca de DNS:**
   - **um dia antes,** baixar o TTL dos registros do domínio para 300 s e esperar o TTL antigo vencer;
   - **horário de baixo movimento,** fora do expediente da pizzaria (por exemplo, de manhã cedo num dia de semana), com o
     Alfredo presente;
   - trocar o registro, conferir a página, um pedido de teste pelo WhatsApp sem enviar e o HTTPS do domínio novo;
   - **volta atrás:** os valores antigos do DNS anotados antes da troca. Se algo falhar, os valores antigos voltam, e
     com TTL de 300 s o efeito vem em minutos. A Vercel continua com o deploy pronto até uma semana depois da troca;
   - depois de uma semana estável, o TTL volta ao normal e o projeto da Vercel é desligado (não apagado), por decisão do
     Alfredo.
5. **Separado da fase de produção do banco:** a migração de hospedagem **não** acontece no mesmo dia nem no mesmo PR da
   PROD-01 (#78), e nem durante o congelamento dela. Uma coisa de cada vez, cada uma com a sua volta atrás.

## 4. O que muda nos outros planos

- **#87 (ARQ-07, cotação):**
  - o cabeçalho do IP passa a ser `IP_CABECALHO_CONFIAVEL`, por hospedagem, com lista fechada (seção 3.1 de lá). Ele
    **só é usado depois que o teste de falsificação passar** na hospedagem (teste 1 da seção 6, ou o equivalente de
    outra hospedagem);
  - se nenhuma hospedagem tiver cabeçalho confiável, vale o **limitador sem IP** (limite global mais limite por
    sessão; ARQ-07, 3.1.1), que não depende de hospedagem;
  - o "Instant Rollback da Vercel" vira o mecanismo equivalente da hospedagem escolhida;
  - os gates de deploy (critério 11) valem para a hospedagem que estiver servindo a produção;
  - trocar de hospedagem no meio das fatias reinicia a semana de `sombra`.
- **#78 (PROD-01, banco):**
  - os critérios de parada citam os "logs da Vercel": passam a valer os logs da hospedagem que estiver no ar;
  - "Vercel sem deploy em andamento", no congelamento, vira "**nenhum deploy em andamento** na hospedagem no ar";
  - a migração de hospedagem não acontece durante o congelamento.
- **VERCEL-ENV (D5):** continua valendo enquanto a Vercel estiver no ar. Na hospedagem nova, o mesmo aceite (prévia
  falando só com a homologação, provado nos logs) é condição do passo 2.
- **CI e E2E:** os testes que leem o domínio da Vercel ou o `conferir-ref.ts` (que procura o ref no compilado) não
  dependem da Vercel. O lançador do E2E da homologação roda local. Conferir na implementação.

## 5. Pendências antes de decidir

1. Ler o *Self-Serve Subscription Agreement* da Netlify (uso comercial no Free).
2. Comprovar na Netlify um IP do cliente que o cliente não consiga forjar: **teste 1 da seção 6**.
3. Confirmar na Netlify o isolamento das variáveis de prévia para o D5: **teste 2 da seção 6**. Mais o E2E (teste 3) e os
   prazos (teste 4).
4. Se for a Cloudflare: provar o build do app com o OpenNext dentro de 3 MiB ou 10 MiB e as Server Actions funcionando.
5. Para a Vercel Hobby, perguntar ao suporte se o uso atual é comercial (o texto dos termos indica que sim).

## 6. Experimento na Netlify (protocolo; autorizado pelo Alfredo em 07/12, ainda não executado)

> **O que foi autorizado:** um experimento **reversível e sem produção**. É uma prévia na Netlify apontada para a
> **homologação**, só com a chave pública. **Não é a decisão de hospedagem.** A decisão continua sendo do Alfredo. Se a
> Netlify falhar em algum dos quatro testes, o **plano B é a Vercel Pro**, contratada quando a fase de produção do banco
> (#78) começar.
>
> **Este texto é só o protocolo.** Nenhuma conta foi criada, nenhum código foi escrito e nada foi publicado. A execução
> começa quando o Alfredo der o OK para o passo 6.3.

### 6.1 Regras do experimento

- **Nenhum valor de produção na Netlify.** Ficam de fora a URL e as chaves do projeto `rlwmeirtxlocznbpfvff`, a chave
  secreta e a service role de qualquer projeto.
- Só duas variáveis reais entram: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, da **homologação**
  (`lyxlfhoajxqsdxodlqph`). As duas são públicas por natureza. Mesmo assim, o Alfredo digita os valores direto no painel
  da Netlify e não os cola em conversa com nenhuma IA.
- **Sem domínio próprio.** Só o endereço `*.netlify.app`. O domínio da pizzaria não é tocado, e o DNS não muda.
- **Sem pedidos reais nem dados de clientes.** A homologação só tem dados de teste.
- **Branch própria:** `exp/host01-netlify`, criada a partir da `main`. **Nunca é mesclada.** Ela leva só a rota de
  diagnóstico da seção 6.4 e é apagada no fim.
- **Prazo:** no máximo 7 dias corridos, contados da criação do site na Netlify. Passado o prazo sem resultado, o
  experimento é desfeito (6.7) e registrado como inconclusivo.
- **Parada imediata** se acontecer qualquer um destes:
  - um valor de produção aparecer em qualquer lugar da Netlify;
  - a Netlify pedir cartão ou plano pago;
  - a prévia escrever na homologação algo além de login e logout;
  - a instalação no GitHub exigir acesso a todos os repositórios.

### 6.2 O que o Alfredo faz (conta e permissões, no menor escopo)

**Na Netlify:**
1. Criar a conta no plano **Free**, com o mesmo e-mail do GitHub, **sem cadastrar cartão**. Se pedirem cartão, parar
   (6.1).
2. Criar **um** site pelo caminho "Import an existing project", ligado ao GitHub:
   - **Production branch:** `exp/host01-netlify`. Assim a `main` nunca publica na Netlify.
   - **Branch deploys:** "None". **Deploy Previews:** desligadas. A Netlify só constrói a branch do experimento.
   - **Build command:** `npm run build`. A Netlify detecta o Next.js e aplica o adaptador dela sozinha.
   - **Node:** a mesma versão usada na Vercel, definida na variável `NODE_VERSION` do site.
3. Em **Site configuration → Environment variables**:

   | Variável | Contexto *Production* (da branch `exp/host01-netlify`) | Contexto *Deploy Previews* | Marcar "Contains secret values" |
   |---|---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL da homologação | URL da homologação | não |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave pública da homologação | chave pública da homologação | não |
   | `HOST01_SENTINELA` | um texto qualquer, **inventado**, que não é segredo de nada (por exemplo, 12 letras ao acaso) | **sem valor** | **sim** |

   A `HOST01_SENTINELA` é o teste do isolamento (6.4, teste 2). Ela faz o papel de um segredo que só a produção pode
   ver, sem ser um segredo de verdade.
4. Em **Build & deploy → Deploy notifications / Sensitive variable policy** (o nome exato da tela não foi confirmado):
   - deixar os **deploys não confiáveis (forks) esperando aprovação**, que é o padrão;
   - escolher **não passar variáveis sensíveis** para eles.
5. Ligar os **alertas de uso** da conta, se o Free oferecer. Anotar os créditos usados no começo e no fim do experimento.

**No GitHub (menor escopo possível):**
- O "Import from Git" instala o **Netlify GitHub App**. Na tela da instalação, escolher **"Only select repositories"** e
  marcar **só** `Alfredsan/Alfredsiteloja`. **Nunca "All repositories".**
- O app pede um conjunto fixo de permissões (pelo que a Netlify descreve: ler o conteúdo e os metadados, e escrever status
  de commit, *checks*, *deployments* e comentários de PR). **A lista exata não foi confirmada.** O Alfredo anota o que a
  tela mostrar. Se aparecer escrita em **conteúdo** (*Contents: write*), **administração** ou **segredos**, para e me
  avisa.
- Nenhuma permissão nova para o Claude Code: eu não preciso de acesso à conta da Netlify. O token pessoal da Netlify
  (*personal access token*) **não** é criado. Se um dia for preciso, ele fica só no computador do Alfredo, nunca no
  repositório, no `.env` ou no cofre.
- Conferir depois em **GitHub → Settings → Applications → Installed GitHub Apps → Netlify**: o acesso tem de mostrar
  "Only select repositories" com um único repositório.

**Na homologação (Supabase):** nada muda. Login com senha não precisa de URL de redirecionamento. A recuperação de senha
**não** é testada na Netlify, para não acrescentar o `*.netlify.app` às URLs permitidas do Auth.

### 6.3 O que o Claude Code faz (depois do OK de execução)

- Criar a branch `exp/host01-netlify` com a rota de diagnóstico (6.4), em commit separado e com PR **em rascunho, marcado
  "não mesclar"**. O PR serve só para o diff ficar visível.
- Ler os logs da **homologação**. Nunca os da produção.
- Rodar os testes 1 a 4 a partir do computador do Alfredo, junto com ele.
- Registrar o resultado na seção 6.6 e no cofre.

### 6.4 Os quatro testes

**Rota de diagnóstico (só na branch do experimento).** `GET /api/host01-eco` responde em JSON:
- os **nomes** de todos os cabeçalhos recebidos;
- os valores **só** destes: `x-forwarded-for`, `x-real-ip`, `x-nf-client-connection-ip`, `client-ip`,
  `true-client-ip`, `cf-connecting-ip`, `x-vercel-forwarded-for`, `forwarded`;
- `sentinela_definida`: `true` ou `false`. Nunca o valor;
- `contexto`: o valor de `CONTEXT` (variável da Netlify), se existir;
- a região e o tempo de resposta.

A rota não lê banco, não usa chave e não guarda nada. Ela devolve ao cliente só o que o próprio cliente mandou, mais o
IP dele.

**Teste 1: falsificação do cabeçalho de IP.**
1. Do computador do Alfredo, descobrir o IP público real dele (por exemplo, `curl https://api.ipify.org`).
2. Chamar a rota de diagnóstico sem cabeçalho forjado e depois com cada um destes, um por vez e todos juntos, com o
   valor `203.0.113.7` (endereço reservado para documentação):
   - `X-Forwarded-For`, `X-Real-IP`, `X-Nf-Client-Connection-Ip`, `Client-IP`, `True-Client-IP`, `CF-Connecting-IP`,
     `Forwarded: for=203.0.113.7`;
   - com o mesmo cabeçalho repetido duas vezes;
   - com `X-Forwarded-For: 203.0.113.7, 198.51.100.9`.
3. Repetir de **duas redes**: o Wi-Fi de casa e o 4G do celular, roteado para o computador. Se a rede tiver IPv6, testar
   também por IPv6.

**Aprova** se existir **um** cabeçalho que, em **todas** as chamadas, traga o IP real da rede usada e **nunca** contenha
`203.0.113.7` nem `198.51.100.9`. Também precisa ser um cabeçalho que a Netlify documente ou que eu consiga provar estar
sendo sobrescrito por ela. Esse cabeçalho vira o valor do `IP_CABECALHO_CONFIAVEL` da Netlify (ARQ-07, 3.1).
**Reprova** se nenhum cabeçalho passar. Nesse caso, a cotação na Netlify usa o **limitador sem IP** (ARQ-07, 3.1.1).

**Teste 2: isolamento das variáveis (o mesmo critério do D5).**
1. Publicar a branch do experimento (contexto *Production* do site de teste) e conferir `sentinela_definida: true`.
2. Abrir um PR de rascunho da branch `exp/host01-netlify-pr` contra a `exp/host01-netlify`, com Deploy Previews ligadas
   só durante este teste, e conferir:
   - `sentinela_definida: false`;
   - `contexto: deploy-preview`.
3. No log do build da prévia, a palavra `HOST01_SENTINELA` não pode aparecer com valor.
4. No JS servido pela prévia, o ref `lyxlfhoajxqsdxodlqph` tem de aparecer e o `rlwmeirtxlocznbpfvff` não pode aparecer.
5. **Login inválido** na prévia, com horário anotado. Nos logs da homologação, procurar um `POST /auth/v1/token` com
   status 400 e `invalid_credentials` até 2 minutos depois do horário anotado.
6. **Login válido** com o admin da homologação. Conferir que o "Last sign in" do usuário mudou no horário do teste.
   Para isso, conto só o horário, sem e-mail.
7. Desligar as Deploy Previews de novo.

**Aprova** se os passos 1 a 6 passarem. Um PR de fork não é testado: o repositório não recebe forks. Fica valendo a
configuração do 6.2, item 4.

**Teste 3: E2E contra a prévia.**
- O E2E da homologação (`playwright.homolog.config.ts`) hoje tem a URL fixa em `http://localhost:3100` e só roda com a
  trava `E2E_HOMOLOG_TRAVADO=1`. Para rodar contra a Netlify, a branch do experimento ganha uma **cópia** da configuração
  (`playwright.netlify.config.ts`), com a URL da prévia. Ela usa a mesma trava e o mesmo usuário de teste da homologação,
  e o arquivo de configuração atual não é alterado.
- Rodar o mesmo conjunto que passa hoje contra a homologação local:
  - páginas públicas;
  - cardápio vindo da homologação;
  - carrinho e checkout até a mensagem do WhatsApp, sem enviar;
  - "dono entra" e "dono sai" no painel;
  - `next/image` servindo as fotos.

**Aprova** se o resultado for igual ao da homologação local. Cada diferença é listada com a causa.

**Teste 4: prazo e limites das funções.**
- Medir 20 chamadas de cada, a partir de Cariacica, na prévia da Netlify e na prévia da Vercel, no mesmo horário:
  - a página inicial;
  - a rota de diagnóstico;
  - o login inválido.
  Anotar a mediana e o pior caso, e separar o primeiro acesso (função fria) dos seguintes.
- Ler no painel da Netlify a **região** das funções e se o Free permite escolher uma mais perto do Brasil. Ler também o
  prazo (60 s síncrono, seção 2), a memória e o limite do corpo da requisição. Conferir com o que a cotação precisa:
  menos de 2 s e um corpo pequeno.
- Anotar quantos créditos do Free o experimento gastou, para estimar o mês de uso real.

**Aprova** se a mediana da página inicial e do login inválido ficar até **1,5 vez** a da Vercel e nenhum limite cortar
o que o app precisa.

### 6.5 O que cada resultado decide

| Resultado | Consequência |
|---|---|
| Os 4 testes aprovam | A Netlify continua candidata. Falta a cláusula de uso comercial do Free (pendência 1). A decisão é do Alfredo, por ADR. |
| O teste 1 reprova e os demais aprovam | A Netlify só serve com o **limitador sem IP** (ARQ-07, 3.1.1). O Alfredo decide se aceita. |
| O teste 2 ou o 3 reprova | A Netlify sai. Plano B: **Vercel Pro** quando a fase de produção começar. |
| O teste 4 reprova | Registrar os números. O Alfredo decide se o atraso é aceitável. |

### 6.6 Resultado (preencher na execução)

| Teste | Data e hora | Resultado | Evidência (sem segredos) |
|---|---|---|---|
| 1. Falsificação do IP | — | — | — |
| 2. Isolamento | — | — | — |
| 3. E2E | — | — | — |
| 4. Prazo e limites | — | — | — |

### 6.7 Como desfazer (no fim, aprovado ou não)

1. **Netlify:** apagar o site (*Site configuration → Delete this site*). As variáveis vão junto. Se a conta não for mais
   usada, apagá-la também.
2. **GitHub:** em *Installed GitHub Apps → Netlify*, tirar o repositório ou desinstalar o app. Conferir que os *webhooks*
   da Netlify sumiram do repositório.
3. **Branches:** apagar `exp/host01-netlify` e `exp/host01-netlify-pr`, local e no GitHub, e fechar os PRs de rascunho
   sem mesclar.
4. **Homologação:** nada a desfazer, já que nenhuma URL de Auth foi acrescentada. Os logins de teste ficam só no log.
5. Registrar no cofre a data em que o experimento foi desfeito.
