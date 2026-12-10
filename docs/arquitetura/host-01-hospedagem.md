# HOST-01: para onde levar o site (comparação e experimento, só documento)

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi migrado, nenhuma conta foi criada e
> nenhuma configuração mudou. **Não é decisão:** a escolha da hospedagem é do Alfredo, por ADR.
>
> **Motivo:** o projeto está no plano **Hobby** da Vercel, e o Alfredo pretende sair dela (provavelmente para a Netlify).
>
> **Revisão de 07/12 (noite):** entrou a seção 6, com o protocolo do **experimento na Netlify**, autorizado pelo
> Alfredo. O experimento é reversível, sem produção, ainda não foi executado, e o plano B é a Vercel Pro. Também entrou
> na seção 4 o limitador sem IP do #87.
>
> **Revisão de 08/12 (decisões do Alfredo):**
> - **Netlify DESCARTADA.** O plano gratuito tem um teto rígido de 300 créditos por mês e, ao estourar, **pausa todos os
>   projetos** da conta. O protocolo da Netlify (versão de 07/12 da seção 6) saiu; fica no histórico do git.
> - **Direção candidata, PENDENTE DE EXPERIMENTO (não é decisão final): Cloudflare Workers**, com o adaptador
>   **OpenNext** (ou o **vinext**, que a documentação atual da Cloudflare recomenda para apps novos). **Não o Cloudflare
>   Pages:** o `next-on-pages` está obsoleto.
> - **A Vercel fica só para homologação e E2E, sem segredos de produção.** O **Vercel Pro** continua como **plano B**.
> - A seção 6 virou o **protocolo do experimento na Cloudflare**: reversível, apontado para a **homologação**, só com a
>   chave pública.
> - A seção 1 registra as cláusulas 2.2.1(h) e 2.6 dos termos da Cloudflare e a questão do iframe da InfinitePay.
>
> **Revisão de 08/12 (tarde), respostas do Alfredo:**
> - **Domínio:** ainda **não existe nem foi comprado**. O único site é o da Vercel, só para visualização. O domínio será
>   comprado no fim, com o DNS na Cloudflare. O experimento roda no `*.workers.dev`. "O que muda para domínio e DNS"
>   fica como **item de análise, não como pré-requisito** (seções 3 e 6).
> - **Pagamento: restrição do projeto.** Só **redirecionamento externo** para a InfinitePay (ou finalizar pelo
>   WhatsApp), sem coletar dado de cartão no nosso domínio. **Iframe está FORA** (seção 1.1).
> - As fontes do pagamento passam a ser a **documentação oficial da InfinitePay**. O artigo sobre o Lovable deixou de ser fonte (seção 1.1,
>   "Fontes").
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
| **Cloudflare Workers Free** | *Self-Serve Subscription Agreement* (`cloudflare.com/terms`, atualizado em 12/09/2025). **Cláusula 2.2.1(h):** proíbe *"process or collect personal or business credit card information on any web property that is receiving Free Services"*. **Cláusula 2.6:** nos serviços gratuitos, a Cloudflare **não assume responsabilidade** (o serviço é oferecido sem garantia e pode mudar ou parar). **Uso comercial no plano gratuito: a página não trata do assunto explicitamente** (nem permite, nem proíbe). | Ver "Pagamento e a cláusula 2.2.1(h)" abaixo. A 2.6 é risco de continuidade: sem garantia, o plano B (Vercel Pro) tem de estar pronto para ativar. |
| **Fly.io** | Não há plano gratuito no sentido usual: há um crédito de US$ 5 por mês na conta pessoal com cartão cadastrado. Não achei cláusula de "não comercial" nas páginas de preço e de plano. | **Não confirmado** nos termos. Na prática, é pago por uso. |
| **Vercel Pro** | US$ 20 por mês, com 1 assento e US$ 20 de crédito de uso (`vercel.com/docs/plans/pro`, atualizado em 15/09/2026). | É o plano da Vercel para uso comercial. |

### 1.1 Pagamento: restrição do projeto (decisão do Alfredo, 08/12)

**Restrição:** o pagamento acontece **só por redirecionamento externo** para a página da InfinitePay, ou o pedido é
finalizado pelo WhatsApp. **Nenhum campo de cartão e nenhuma coleta de dado de cartão no nosso domínio. Iframe e modal
estão FORA.** Isso vale para qualquer hospedagem e qualquer plano, e só muda por ADR.

**O que a documentação da InfinitePay diz** (`infinitepay.io/checkout-documentacao`, lida em 08/12; a página não mostra
data de atualização):
- o servidor do lojista cria o link (`POST https://api.checkout.infinitepay.io/links`) e *"Leve o comprador até a URL do
  link que vem na resposta"*. Na página da InfinitePay, o comprador *"só precisa preencher os dados de pagamento"*;
- **iframe:** *"Por segurança, a página não pode ser embutida em iframe ou modal."* E: *"Não existe API que devolva o
  código Pix ou QR Code, nem checkout transparente, SDK ou tokenização de cartão."* Então o iframe nem é tecnicamente
  possível, além de estar fora por decisão;
- **volta e confirmação:** `redirect_url` opcional (o cliente clica em "Continuar" e volta com `receipt_url`,
  `order_nsu`, `slug`, `capture_method` e `transaction_nsu`); `webhook_url` com os eventos `created`, `paid`, `settled`,
  `canceled`, `refunded` e `payment_failed`;
- **Requisitos da futura fatia de pagamento (P3e), registrados pelo Alfredo em 08/12 (noite):**
  1. **Webhook sem assinatura:** a documentação diz *"O webhook não tem assinatura."* Então o webhook é só um **aviso**:
     o servidor **confirma cada pagamento pela consulta de status** (`POST https://api.checkout.infinitepay.io/payment_check`)
     antes de marcar o pedido como pago. Nunca marca como pago só pelo corpo do webhook. A consulta e a chave ficam só
     no servidor.
  2. **Sem ambiente de testes:** *"Não existe ambiente de testes (sandbox)"*; o botão de teste da documentação cria um
     link real. O plano de teste da fatia inclui um **pagamento real de valor mínimo, seguido de reembolso**, com data,
     valor e comprovante do reembolso registrados (sem dados do cartão), e OK do Alfredo antes.

**Taxa de R$ 0,99 e repasse (regra de produto, decisão do Alfredo, 10/12):**
- **Regra:** a taxa de R$ 0,99 é cobrada do cliente final no checkout, **sem mensalidade** ao lojista, em linha separada,
  e nunca é descontada. **Não há acordo escrito nem tratamento contábil definido nesta etapa** (decisão do Alfredo).
  Isto não é orientação jurídica nem fiscal.
- **O que isso muda no pagamento:** com o redirecionamento acima, o pagamento pela InfinitePay cai **inteiro na conta da
  pizzaria, sem divisão**. Então o **repasse ao desenvolvedor fica fora do app**: nenhuma hospedagem nem fatia de
  pagamento divide valores.
- **No pedido:** a taxa aparece separada na cotação, no pedido, na mensagem e no comprovante (ARQ-07, seção 2.5).

**Cláusula 2.2.1(h) da Cloudflare:** com só redirecionamento, a coleta do cartão acontece na propriedade da InfinitePay,
fora da nossa. A cláusula não se coloca. (Um iframe na nossa página é que poderia ser alcançado pela leitura literal;
como ele está fora, o ponto fica encerrado.) Não é parecer jurídico.

**Fontes desta seção e para que serviram:**
- **documentação oficial da InfinitePay** (acima): é a fonte do fluxo, do iframe, do webhook e do sandbox;
- **Self-Serve Subscription Agreement da Cloudflare**, cláusulas 2.2.1(h) e 2.6;
- **o artigo do blog da InfinitePay sobre o Lovable** (`infinitepay.io/blog/pix-no-lovable`): foi usado **só** na
  revisão de 08/12 (manhã), como **indício indireto** de que o checkout não abre dentro de um iframe, porque a prévia do
  Lovable roda em iframe. Ele **não** é fonte de nenhuma regra e foi **substituído** pela frase da documentação oficial.
  O projeto **não** usa o Lovable.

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

**Leitura (não é decisão; atualizada em 08/12):**
- **Netlify: DESCARTADA em 08/12** (teto rígido de 300 créditos que pausa todos os projetos). O texto abaixo fica como
  histórico.
- **Netlify (07/12):** cobre o Next.js 15 do app com a menor mudança. Três pontos precisam ser fechados antes de escolher:
  - a cláusula de uso comercial do *Self-Serve Agreement*;
  - um **cabeçalho de IP confiável comprovado**;
  - o comportamento dos segredos nas prévias, com o mesmo isolamento do D5.
- **Vercel Pro:** é o caminho de menor risco técnico (nada muda no código nem no processo, e ganha o WAF e 1 dia de logs).
  Custa US$ 20 por mês.
- **Cloudflare Workers: direção candidata, pendente de experimento (08/12).** É barata e tem o cabeçalho de IP
  documentado. Os riscos reais, que o experimento mede (seção 6):
  - **10 ms de CPU por requisição no Free.** A própria documentação diz que um Worker comum usa cerca de 2,2 ms, mas
    que renderização no servidor e autenticação costumam usar de 10 a 20 ms. Ao estourar, o cliente recebe o **erro
    1102**. Esperar banco ou `fetch` não conta como CPU;
  - **tamanho do Worker:** a documentação é inconsistente. A página de limites atual diz **3 MB depois do gzip e 64 MB
    antes** no Free (10 MB comprimido no Paid); uma cópia anterior da mesma página citava só os 64 MiB. O experimento
    mede o pacote real;
  - se não couber no Free, o Paid custa **US$ 5 por mês** (CPU até 5 min, 30 s por padrão).
- **Middleware do app (lido em 08/12):** o `src/middleware.ts` **não** declara `runtime: 'nodejs'`, então roda no runtime
  **Edge**, que é o padrão. O middleware em **Node.js** (do Next 15.2) **não é suportado** pelo adaptador da Cloudflare,
  segundo a página dela; o app não depende dele, e o experimento confirma.
- **Fly.io (container):** dá controle total e roda o Next "de verdade". Em troca, cabem ao projeto o rollback por imagem,
  a falta de prévia por PR e o cache de cada máquina.

## 3. Plano de virada (qualquer destino)

1. **Preparar sem tocar no ar:**
   - criar o projeto na hospedagem nova, ligado ao mesmo repositório, com a **produção pausada** (sem domínio). Em
     08/12 **não há domínio**: ele será comprado no fim, com o DNS na Cloudflare;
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
4. **Domínio e DNS (item de análise, não pré-requisito; 08/12):** hoje **não há domínio** nem DNS para trocar. O site da
   Vercel é só para visualização. Quando o domínio for comprado (no fim), o DNS fica na Cloudflare desde o início, e não
   há "virada" de registro: o domínio nasce apontando para a hospedagem escolhida. Os passos abaixo só valem **se** um
   dia houver um domínio já em uso para trocar:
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
    **só é usado depois que o teste de falsificação passar** na hospedagem (teste 6 da seção 6, ou o equivalente de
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

## 5. Pendências antes de decidir (08/12)

1. **Experimento na Cloudflare (seção 6)**, com os nove testes aprovados.
2. ~~Iframe da InfinitePay~~ **Encerrado em 08/12:** iframe FORA por decisão do Alfredo, e a documentação da InfinitePay
   diz que a página não pode ser embutida (seção 1.1).
3. **Uso comercial no Workers Free:** a página não trata do assunto. Perguntar ao suporte da Cloudflare e registrar a
   resposta, ou decidir pelo Paid (US$ 5).
4. Para a Vercel Hobby, perguntar ao suporte se o uso atual é comercial (o texto dos termos indica que sim). Com a
   produção saindo da Vercel, o Hobby fica só com homologação e E2E, sem segredos de produção.
5. A decisão final, por ADR, só depois do experimento. O ADR-068 do cofre registra a **direção candidata**, não a
   decisão.

## 6. Experimento na Cloudflare Workers (protocolo; ainda não executado)

> **O que é:** um experimento **reversível e sem produção**. Um Worker de teste no endereço `*.workers.dev`, apontado para a
> **homologação**, só com a chave pública. **Não é a decisão de hospedagem.** Se a Cloudflare falhar num teste que a
> elimina (6.5), o **plano B é o Vercel Pro**. A execução começa quando o Alfredo der o OK para o passo 6.3.
>
> **Este texto é só o protocolo.** Nenhuma conta foi criada, nenhum código foi escrito e nada foi publicado.

### 6.1 Regras do experimento

- **Nenhum valor de produção na Cloudflare:** nem a URL e as chaves do projeto `rlwmeirtxlocznbpfvff`, nem chave secreta
  ou service role de projeto nenhum.
- Só duas variáveis reais: `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, da **homologação**
  (`lyxlfhoajxqsdxodlqph`). O Alfredo digita os valores direto no painel ou no `wrangler secret`/`vars`, e não os cola em
  conversa com nenhuma IA.
- **Sem domínio próprio** e **sem mexer no DNS:** só `*.workers.dev`. Em 08/12 a pizzaria **não tem domínio** (será
  comprado no fim).
- **Sem pedidos reais nem dados de clientes.** A homologação só tem dados de teste.
- **Branch própria** `exp/host01-cloudflare`, a partir da `main`, **nunca mesclada**. Ela leva o adaptador (OpenNext; o
  vinext entra como segunda tentativa se o OpenNext falhar no build), o `wrangler` e a rota de diagnóstico (6.4).
- **Plano Workers Free**, sem cartão. Se pedirem cartão ou upgrade para seguir, **parar** e anotar onde.
- **Prazo:** no máximo 7 dias corridos. Passado o prazo, desfazer (6.7) e registrar como inconclusivo.
- **Parada imediata:** um valor de produção em qualquer lugar da Cloudflare; a prévia escrever na homologação algo além
  de login e logout; a integração com o GitHub exigir acesso a todos os repositórios.

### 6.2 O que o Alfredo faz (conta e permissões, no menor escopo)

1. Criar a conta Cloudflare no plano **Free**, sem cartão, e ativar o subdomínio `*.workers.dev`.
2. **Deploy:** de preferência pelo `wrangler` no computador do Alfredo (`wrangler login`, que abre o navegador). Se for
   pelo **Workers Builds** ligado ao GitHub: instalar o app da Cloudflare com **"Only select repositories"**, só
   `Alfredsan/Alfredsiteloja`, e só a branch `exp/host01-cloudflare`. Anotar as permissões que a tela pedir; se houver
   escrita em conteúdo, administração ou segredos, parar e avisar.
3. **Ambientes no `wrangler.jsonc`** (sem valores no arquivo): um ambiente `exp` (o "produção" do teste) e um `exp-previa`
   (versão de prévia), com `vars` e `secrets` **separados**:
   | Variável | `exp` | `exp-previa` | Tipo |
   |---|---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL da homologação | URL da homologação | `vars` (pública) |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave pública da homologação | chave pública da homologação | `vars` (pública) |
   | `HOST01_SENTINELA` | texto **inventado**, que não é segredo de nada | **sem valor** | `secret` |
4. **Nenhum token de API da Cloudflare** é criado para o Claude Code. Se um dia for preciso, fica só no computador do
   Alfredo, nunca no repositório, no `.env` ou no cofre.

**Na homologação (Supabase):** nada muda. A recuperação de senha **não** é testada, para não acrescentar `*.workers.dev`
às URLs do Auth.

### 6.3 O que o Claude Code faz (depois do OK de execução)

- Criar a branch `exp/host01-cloudflare` com o adaptador, o `wrangler.jsonc` sem valores e a rota de diagnóstico, em PR
  **de rascunho, marcado "não mesclar"**.
- Rodar o build local do adaptador e medir o pacote (teste 1) **antes** de qualquer deploy.
- Ler os logs da **homologação**, nunca os da produção. Rodar os testes junto com o Alfredo.
- Registrar o resultado na 6.6 e no cofre.

### 6.4 Os testes

**Rota de diagnóstico (só na branch; regras do Alfredo, 08/12, noite):** `GET /api/host01-eco`.
- **Expõe só os cabeçalhos de IP testados**, por lista fechada: `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip`,
  `true-client-ip` e `forwarded`. **Nada de cookies, `authorization`** nem qualquer outro cabeçalho, nem a lista de nomes
  dos cabeçalhos recebidos. Um cabeçalho da lista que não veio aparece como `null`.
- Além disso, só dois campos que não são cabeçalhos: `sentinela_definida` (`true`/`false`, nunca o valor; teste 5) e o
  ambiente (`exp` ou `exp-previa`).
- **Sem cache:** `Cache-Control: no-store, private` e `CDN-Cache-Control: no-store`; a rota é dinâmica
  (`export const dynamic = 'force-dynamic'`). O teste 6 confere os dois cabeçalhos na resposta.
- **Tamanho limitado:** cada valor é cortado em 256 caracteres e a resposta inteira em 2 KB (acima disso, 413 sem corpo).
  Só aceita `GET`; o resto dá 405.
- Não lê banco, não usa chave, não guarda nada, não escreve log com os valores.
- **É removida ao fim do experimento** (seção 6.7, passo 4), aprovado ou não: a rota só existe na branch
  `exp/host01-cloudflare`, que nunca é mesclada e é apagada.

| # | Teste | Como | Aprova se |
|---|---|---|---|
| 1 | **Tamanho do pacote** | Build do adaptador; anotar o tamanho **comprimido (gzip)** e o **descomprimido** que o `wrangler deploy --dry-run` mostra. A documentação diz 3 MB comprimido / 64 MB descomprimido no Free; uma versão anterior citava só 64 MiB | cabe no limite que o próprio `wrangler` aplicar no deploy de verdade. Anotar os dois números e o limite que o `wrangler` mostrou |
| 2 | **CPU por página** (limite Free: 10 ms) | 20 chamadas de cada, frias e quentes: **página inicial** e **`/admin/login`**. **Cotação: medição por PROXY, rotulada como proxy no resultado.** A `fn_cotar_pedido` exige `service_role` e **não** é chamada no experimento (sem segredo nenhum na Cloudflare). O proxy mede, numa rota de teste da branch, o que roda no Worker na cotação: a renderização da página com o carrinho, a **leitura do cardápio público** da homologação (chave pública) e o **cálculo dos totais** em TypeScript (`src/lib`) para um pedido fixo de teste. CPU por invocação lida nos **Workers Logs** / métricas do painel | a **mediana e o pior caso** de cada uma ficam abaixo de 10 ms, sem nenhum erro **1102**. O número da cotação fica anotado como **"proxy"**: não prova a rota real. **A medição com a função real fica para a fatia de integração da cotação (ARQ-07)**, com segredo **só da homologação** e **OK separado** do Alfredo. Se passar de 10 ms, anotar: decide entre o Paid (US$ 5) e o plano B |
| 3 | **Server Actions** | Login inválido e login válido do admin (as duas usam a Server Action `entrar`); "salvar loja" **não** é testado (escreve) | as duas respondem como no local; o login inválido aparece nos logs da homologação |
| 4 | **Middleware** | Abrir `/admin` sem sessão (deve mandar ao login) e com sessão. Conferir no build que o middleware foi empacotado como Edge | igual ao local. O app **não** usa middleware em Node.js (não suportado pelo adaptador); se o build exigir, reprova |
| 5 | **Isolamento das variáveis (igual ao D5)** | Publicar `exp` e conferir `sentinela_definida: true`; publicar uma versão de prévia (`exp-previa`) e conferir `false`; o log do build não mostra o valor; o JS servido tem o ref da homologação e **não** o da produção; login inválido na prévia aparece nos logs da homologação em até 2 minutos | os cinco passam |
| 6 | **Cabeçalho de IP e falsificação** (ARQ-07, 3.1) | Do computador do Alfredo, de **duas redes** (Wi-Fi e 4G) e por IPv6 se houver: sem cabeçalho forjado; depois com `CF-Connecting-IP`, `X-Forwarded-For`, `X-Real-IP`, `True-Client-IP` e `Forwarded` forjados com `203.0.113.7`, um por vez e todos juntos, repetidos, e `X-Forwarded-For: 203.0.113.7, 198.51.100.9` | o `cf-connecting-ip` traz **sempre** o IP real e **nunca** os forjados. Então ele entra no `IP_CABECALHO_CONFIAVEL` com a data e o PR. Senão, vale o limitador sem IP (ARQ-07, 3.1.1). **Junto:** ler no painel (WAF → Rate limiting rules) se o **Free tem regra de limite de requisições** e com que limites (a documentação diz **1 regra, contando por IP, período fixo de 10 s**, e é contraditória sobre a ação *Block* no Free). Só registrar; não criar regra no experimento |
| 7 | **E2E contra a prévia** | Cópia da config (`playwright.cloudflare.config.ts`, na branch) com a URL do `*.workers.dev`, mesma trava e mesmo usuário de teste: páginas públicas, cardápio da homologação, carrinho e checkout até a mensagem do WhatsApp sem enviar, "dono entra" e "dono sai", `next/image` | o resultado é igual ao da homologação local (127/127 em 08/12, ou o total da época); cada diferença com a causa |
| 8 | **Logs e retenção** | Achar nos Workers Logs as chamadas dos testes 2, 3 e 6; anotar a retenção que o painel mostra. A documentação diz **3 dias** no Free até 01/12/2026 e, a partir de 01/12/2026, a cobrança de Observability com **7 dias** e 0,5 GB por dia (se estourar, para de gravar até 00:00 UTC) | os logs existem, sem segredo, e a retenção real fica anotada. Ela muda o prazo das conferências por log (#78, 7.7) |
| 9 | **Rollback** | Publicar duas versões (a segunda com um texto diferente na rota de diagnóstico) e voltar à primeira pelo `wrangler rollback` (ou pelo painel); medir o tempo até a rota devolver o texto antigo | volta em até 2 minutos. Anotar que o rollback **não** volta recursos ligados ao Worker (variáveis, bindings) |

**Domínio e DNS (item de análise, NÃO pré-requisito; só leitura de documentação, nada muda):** o domínio ainda não existe.
Anotar, para quando ele for comprado: como ligar um domínio próprio a um Worker (*Custom Domain* ou rota, com a zona DNS na
Cloudflare), o que precisa ser configurado no registro (nameservers da Cloudflare), o certificado automático, e os
registros de e-mail se o domínio tiver e-mail. O resultado do experimento **não depende** deste item.

### 6.5 O que cada resultado decide

| Resultado | Consequência |
|---|---|
| Todos aprovam | A Cloudflare continua candidata. Falta a pergunta do uso comercial no Free (pendência 3). A decisão é do Alfredo, por ADR. |
| Teste 1 ou 2 reprova no Free | Repetir os dois com o **Workers Paid (US$ 5)** só se o Alfredo autorizar o gasto; senão, plano B. |
| Teste 3, 4, 5 ou 7 reprova | A Cloudflare sai. **Plano B: Vercel Pro**, contratado quando a fase de produção do banco (#78) começar. |
| Teste 6 reprova | Só serve com o **limitador sem IP** (ARQ-07, 3.1.1). O Alfredo decide se aceita. |
| Teste 8 ou 9 reprova | Registrar. O Alfredo decide se é aceitável. |

### 6.6 Resultado (preencher na execução)

| Teste | Data e hora | Resultado | Evidência (sem segredos) |
|---|---|---|---|
| 1. Tamanho do pacote | — | — | — |
| 2. CPU por página | — | — | — |
| 3. Server Actions | — | — | — |
| 4. Middleware | — | — | — |
| 5. Isolamento | — | — | — |
| 6. IP e falsificação (+ regra do Free) | — | — | — |
| 7. E2E | — | — | — |
| 8. Logs e retenção | — | — | — |
| 9. Rollback | — | — | — |

### 6.7 Como desfazer (no fim, aprovado ou não)

1. **Cloudflare:** apagar o Worker (as versões, `vars` e `secrets` vão junto) e o subdomínio de teste. Se a conta não
   for mais usada, apagá-la. Conferir que nenhuma zona DNS foi criada.
2. **GitHub:** se o Workers Builds foi ligado, tirar o repositório do app da Cloudflare ou desinstalá-lo; conferir os
   *webhooks*.
3. **Computador do Alfredo:** `wrangler logout`.
4. **Branches:** apagar `exp/host01-cloudflare`, local e no GitHub, e fechar o PR de rascunho sem mesclar. Com isso a
   **rota de diagnóstico `/api/host01-eco` é removida**; conferir que ela não existe na `main` (`git grep host01-eco`
   vazio) e que o Worker apagado não responde mais.
5. **Homologação:** nada a desfazer. Os logins de teste ficam só no log.
6. Registrar no cofre a data em que o experimento foi desfeito.
