# HOST-01: para onde levar o site (comparação, só documento)

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi migrado, nenhuma conta foi criada e
> nenhuma configuração mudou. **Não é decisão:** a escolha da hospedagem é do Alfredo, por ADR.
>
> **Motivo:** o projeto está no plano **Hobby** da Vercel, e o Alfredo pretende sair dela (provavelmente para a Netlify).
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
  - o cabeçalho do IP passa a ser `IP_CABECALHO_CONFIAVEL`, por hospedagem, com lista fechada (seção 3.1 de lá);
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
2. Comprovar na Netlify um IP do cliente que o cliente não consiga forjar (prévia de teste com cabeçalho forjado).
3. Confirmar na Netlify o isolamento das variáveis de prévia para o D5 (branch confiável, segredo fora de fork).
4. Se for a Cloudflare: provar o build do app com o OpenNext dentro de 3 MiB ou 10 MiB e as Server Actions funcionando.
5. Para a Vercel Hobby, perguntar ao suporte se o uso atual é comercial (o texto dos termos indica que sim).
