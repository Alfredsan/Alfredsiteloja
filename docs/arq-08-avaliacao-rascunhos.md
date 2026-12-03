# ARQ-08: avaliação dos rascunhos v3.6 e v3.3, item por item

Card ARQ-08 do `KANBAN.md` (27/11/2026, só o card). Os rascunhos são o **Documento Mestre de Arquitetura v3.6**, o
**Contrato de Governança v3.3** e os `CLAUDE.md` e `AGENTS.md` propostos junto com eles. Eram proposta do Alfredo.
**Desde 28/11/2026 são a arquitetura-alvo**, isto é, o destino do projeto (ADR-036 no cofre), com cópia em
`docs/arquitetura/`. A adoção é por etapas, cada item por ADR próprio. Até lá, o dia a dia continua governado pelo
`CLAUDE.md` da raiz e pelos ADRs vigentes, e o site publicado não pode quebrar na transição. O plano de transição está
no fim deste arquivo.

A tabela lista só o que **contradiz** o `CLAUDE.md` ou um ADR. Cada linha é uma recomendação; quem decide é o Alfredo.
Recomendação "aceitar" vira ADR e entra no `CLAUDE.md`; "adaptar" diz o que entra e como; "rejeitar" não entra.
Os textos dos rascunhos não foram enviados ao Gemini.

| # | Proposta do rascunho | Onde contradiz | Recomendação |
|---|---|---|---|
| 1 | **Hierarquia:** só o Mestre e o Contrato têm validade; o `CLAUDE.md` novo diz que eles prevalecem em caso de divergência | `CLAUDE.md` (é o único que governa), "Hierarquia das referências" (16/10), ADR-024 (v5 como ponto de partida), regras 1, 4, 5, 9 e 11, ADR-020. Os rascunhos não falam da v5, do porte literal, do `verificar` nem do PODE ATUALIZAR | **Adaptar.** O `CLAUDE.md` continua no topo. O Mestre vira a referência do domínio que ainda não existe (estoque, CMV, Kardex, Edge Functions), abaixo do `CLAUDE.md`. Cada parte aceita entra por ADR e por linha no `CLAUDE.md`, nunca porque o rascunho diz que prevalece |
| 2 | **Nada calculado no cliente** (Regra de Ouro 2): o PostgreSQL é a autoridade e o front só exibe | `src/lib` (preço, cupom, totais e horário rodam no navegador e foram provados iguais ao original); hierarquia de 16/10 (o HTML original é a referência das regras) | **Adaptar** (ARQ-07). A tela continua calculando com `src/lib`. O servidor recalcula com as **mesmas funções** e é a autoridade sobre o valor enviado ao meio de pagamento. CMV e baixa de estoque, que não existem hoje, nascem no servidor |
| 3 | **Frete por faixas de CEP** (`faixas_cep`, faixas sem sobreposição) | ADR-016 (frete por CEP e rota até o endereço; retirada pela localização do cliente); ADR-032 D1 (hoje o CEP acha o bairro e a taxa é por bairro, como na v5); ARQ-05 (rota real) | **Adaptar.** A faixa de CEP só serve se for uma forma de guardar a taxa por bairro de hoje. A rota real segue a ARQ-05 e o ADR-016. Se o Alfredo quiser a faixa como regra final, vira um ADR novo que substitui o 016 |
| 4 | **Fidelidade por pizza:** pontos por pizza com algum sabor elegível, resgate com 10 pizzas | ADR-018 (selo por **pedido** pago e entregue, contado no servidor ao marcar entregue, no máximo um selo por pedido) | **Adaptar.** Manter o que o ADR-018 já garante (só pago e entregue, contagem no servidor, idempotente). A unidade (pizza ou pedido) é regra de negócio: decide o Alfredo. Se mudar, é um ADR novo que substitui o 018, com teste |
| 5 | **Papéis:** o DeepSeek vira titular de todo o front-end; o Gemini faz "prototipação rápida de UI/UX" e revisa PRs antes do merge | `CLAUDE.md`, "Equipe de IAs e tarefas" (o DeepSeek só faz as tarefas marcadas para ele em `tarefas/`, e o Claude Code revisa o diff); "Revisão de design (Gemini): só ideias"; "Parceria com o Gemini" (é opinião, não ordem; redesenho é descartado) | **Rejeitar** o Gemini prototipando tela: ele continua só com ideias, que viram card. **Adaptar** o DeepSeek: continua por tarefa marcada em `tarefas/`, com revisão do Claude Code; ampliar o escopo dele é decisão do Alfredo, tarefa por tarefa |
| 6 | **Prefixo `[CARGO: …]` obrigatório** em toda mensagem às IAs (Regra de Ouro 6) | Não existe no `CLAUDE.md`; o papel já vem do campo "Quem" da tarefa e da seção "Equipe de IAs" | **Rejeitar como obrigatório.** O campo "Quem" de `tarefas/` já cumpre o papel. Pode ser opcional para o Alfredo, sem regra |
| 7 | **Schema multi-loja v3.6** (`produtos_cardapio`, `loja_id` em todas as tabelas, `lojas.segmento`, Kardex, triggers `trg_01_*`/`trg_02_*`) | Banco atual e produção (`produtos`, `categorias`, `opcoes`, `loja`, `bairros`, `cupons`), ADR 001 (`docs/adr/001-multi-loja.md`: uuid + slug, `membros_loja`, papéis dono e atendente), ARQ-02, ARQ-03 (migração por expandir/contrair, nada no Supabase sem OK) | **Adaptar.** Comparar a v3.6 com o ADR 001 antes da ARQ-02. A migração sai em passos de expandir/contrair, como na ARQ-03, testada primeiro no banco local (P4) e num projeto de homologação. **Nunca** aplicar a v3.6 inteira em produção. Para o Gemini, só um resumo próprio, sem o texto do rascunho, e só se o Alfredo liberar |
| 8 | **Segredos:** nenhuma IA lê o `.env`, nem para conferir se uma variável existe | Regra 7 (só proíbe chave secreta em `NEXT_PUBLIC_*`) | **Aceitar** (vira ADR), com um ajuste: listar só os **nomes** das variáveis, sem valores, quando o Alfredo pedir na mensagem |
| 9 | **Fluxo de 6 etapas** (dados → banco → SQL → front → telemetria → merge) para toda demanda | Regra 8 (um commit por tarefa) e a ordem de `tasks/plan.md` e `tarefas/` | **Adaptar.** Vale só para o módulo de estoque e CMV, quando ele entrar no plano. As telas atuais seguem `tasks/plan.md` |
| 10 | **Regras do pedido e do pagamento em Edge Functions do Supabase** (`criar-pedido`, `webhook-infinitepay` etc.) | O `CLAUDE.md` não decide onde roda; o recálculo da ARQ-07 depende de usar as mesmas funções de `src/lib` | **Decidir na ARQ-07.** Recomendação de lá: rota do Next na Vercel para o pedido, que importa `src/lib` sem cópia. A Edge Function fica para o que precisa estar perto do banco (webhook, baixa de estoque) |
| 11 | **Onde ficam as chaves:** `.env.local` só com chaves públicas; InfinitePay nos Secrets do Supabase com o nome `INFINITEPAY_API_KEY` | Não contradiz o `CLAUDE.md`, mas difere do que existe hoje: o `.env.local` local também tem a service role, a InfinitePay (com outro nome) e o Gemini, só para uso no servidor e nos scripts | **Adaptar** junto da ARQ-07: decidir se a chave da InfinitePay fica nas variáveis de servidor da Vercel ou nos Secrets do Supabase, e um nome só |
| 12 | **Módulos novos** (KDS, app do motoboy, offline com IndexedDB, 5S/ANVISA, CMV, IA operacional) | Fora do `tasks/plan.md`; não contradiz regra, mas muda o escopo | **Adiar.** Viram épicos no Kanban se o Alfredo aprovar o escopo |

## Plano de transição (28/11/2026)

O Alfredo pediu em 28/11, para cada item: o estado hoje, o estado na v3.6, a etapa em que entra, as dependências e o
risco para o site publicado (a `main` na Vercel). Nada daqui é aplicado. Cada etapa começa por card e ADR, com OK do
Alfredo, e nada é aplicado no Supabase (produção ou homologação) sem OK explícito.

**Etapas propostas pelo Alfredo:**
1. ARQ-07: preço recalculado no servidor, antes do pagamento.
2. Fase 0: backup com teste de restauração, projeto de homologação `chefe-paulista-homolog`, credenciais separadas e
   trava contra migration no projeto principal.
   **Concluída em 03/12/2026 (Alfredo):** backup da produção (roles, schema e dados, MANIFEST com SHA-256, fora do git)
   restaurado num Postgres local descartável com as contagens e as 33 políticas certas; homologação
   `chefe-paulista-homolog` com o `public` igual ao da produção (catálogo comparado: 0 diferenças), só os dados do
   cardápio e um admin de teste próprio, sem nada do `auth` da produção; nenhuma integração (GitHub, Actions, Vercel)
   aplica migration no merge (conferido pelo Alfredo); `salvar_loja` fora de `supabase/migrations` (PR #71). Falta
   só separar as credenciais do E2E (proposta de `.env.homolog`).
3. Schema multi-loja e cargos na homologação.
4. Migração da produção.

A v5 segue como referência visual até o site do cliente ficar completo.

**Comentário do Claude Code: concordo com a ordem, com dois ajustes.**
- **A Fase 0 vale para qualquer migration, não só para o schema multi-loja.** Antes da etapa 3, duas coisas já mexem no
  banco: a correção dos cupons (SEG-02, AUD-003) e as tabelas de que a P3e precisa para guardar a cobrança e a
  confirmação do webhook (idempotência). As duas passam primeiro pela homologação, então a Fase 0 tem de estar pronta antes.
- **A ARQ-07 pode vir antes da Fase 0, porque não precisa de migration.** A rota lê o cardápio pelo mesmo
  `carregarCardapio()`. Quando a SEG-02 tirar os cupons da leitura pública, a rota passa a lê-los no servidor (por uma
  função `security definer` ou pela chave de servidor). Por isso a SEG-02 entra junto da ARQ-07 ou logo depois, já na
  homologação.

**Ordem resultante (aceita pelo Alfredo em 28/11; a SEG-02 entra junto da ARQ-07, depois da Fase 0):**
1. ARQ-07.
2. Fase 0.
3. SEG-02 e tabelas da P3e, na homologação.
4. P3e: Pix real de valor baixo, na produção, atrás da flag.
5. Schema multi-loja e cargos, na homologação.
6. Migração da produção.

| # | Item | Hoje | Na v3.6 | Etapa | Dependências | Risco para o site publicado |
|---|---|---|---|---|---|---|
| 1 | Hierarquia | O `CLAUDE.md` da raiz governa; a v5 é a referência visual | O Mestre e o Contrato prevalecem | Decidido em 28/11: a v3.6 é o destino e a adoção é por ADR (ADR-036) | Cada item abaixo | Nenhum (só documentação) |
| 2 | Nada calculado no cliente | O `src/lib` calcula no navegador; o pedido sai pelo WhatsApp | O servidor é a autoridade | **1** (ARQ-07) | Nenhuma migration; testes contra a equivalência | Baixo: a rota é nova e a tela não muda; se a rota falhar, o checkout pelo WhatsApp continua |
| 3 | Frete por faixa de CEP | Taxa por bairro (o CEP acha o bairro, como na v5) | Tabela `faixas_cep` | Depois da 4, por ADR que substitui ou complementa o ADR-016 | ARQ-05 e decisão do Alfredo | Médio: muda o frete cobrado; só entra com caso de divergência na equivalência |
| 4 | Fidelidade por pizza | ADR-018: um selo por pedido pago e entregue | Pontos por pizza | Depois da P4 (precisa de pedidos reais) | Decisão do Alfredo sobre a unidade, com ADR novo | Nenhum enquanto a fidelidade não estiver no ar |
| 5 | Papéis das IAs | DeepSeek só nas tarefas marcadas; Gemini só com ideias | DeepSeek titular do front; Gemini prototipa | Fora das etapas: decisão de governança, item por item | GOV-01 (papel do ChatGPT) | Nenhum direto; há risco de regressão se o front mudar de dono sem revisão |
| 6 | Prefixo `[CARGO]` | Não existe | Obrigatório | Fora das etapas (recomendação: opcional) | — | Nenhum |
| 7 | Schema multi-loja | Tabelas de uma loja só, `id` em texto, RLS de leitura pública | `loja_id` em tudo, uuid, Kardex e triggers | **3** (homologação) e **4** (produção) | Fase 0, ADR 001, ARQ-02, AUD-001 e AUD-002 | **Alto:** o site lê o cardápio do banco. A migração é por expandir/contrair, com o app velho e o novo funcionando juntos, e nunca a v3.6 inteira de uma vez. **Descrições e fotos (30/11):** `produtos_cardapio` não tem colunas para descrição, foto, arte, ordem e etiqueta, que o site mostra ou usa hoje (nas opções: descrição, foto e ordem). Elas precisam de lugar no schema antes da etapa 3 |
| 8 | Segredos sem ler `.env` | Regra 7 (só proíbe chave em `NEXT_PUBLIC_*`) | Nenhuma IA lê `.env` | Pode entrar já, por ADR (só nomes, sem valores, quando o Alfredo pedir) | — | Nenhum |
| 9 | Fluxo de 6 etapas | Um commit por tarefa, na ordem de `tasks/plan.md` | Seis etapas por demanda | Com o módulo de estoque (depois da 4) | Escopo do estoque | Nenhum |
| 10 | Pedido e pagamento em Edge Functions | Não existe | `criar-pedido` e `webhook-infinitepay` | Decidido na **1** (recomendação: pedido na rota do Next, webhook perto do banco) | ARQ-07 e Fase A da P3e | Médio: o webhook precisa alcançar o ambiente certo (ver P3e) |
| 11 | Onde ficam as chaves | `.env.local` na máquina; variáveis da Vercel no ar | Secrets do Supabase, `INFINITEPAY_API_KEY` | Decidido na **1** ou na P3e: um lugar e um nome só | ARQ-07 e P3e | Alto se ficar errado: a chave nunca vai para `NEXT_PUBLIC_*`, para o navegador nem para os logs |
| 12 | Módulos novos (KDS, motoboy, CMV…) | Fora do plano | Previstos | Depois da 4, como épicos | Escopo aprovado | Nenhum até entrarem |

**Lacunas que não tinham linha (30/11).** Vieram da seção (k) de
[`arquitetura/estado-atual.md`](arquitetura/estado-atual.md). Incluídas com o OK do Alfredo. As etapas abaixo são
proposta; cada solução depende de decisão do Alfredo e de ADR, e nada foi aplicado.

| # | Lacuna | Hoje | Na v3.6 | Etapa | Dependências | Risco para o site publicado |
|---|---|---|---|---|---|---|
| L1 | Cupons | Tabela `cupons` (percentual, valor ou frete), validada no navegador | Não há tabela de cupons | Leitura pública: SEG-02. Destino no schema: decidir antes da **3** | SEG-02 e ARQ-07 | Alto: sem a tabela, os cupons deixam de funcionar |
| L2 | PicPay e formas de pagamento | Cinco formas, só como texto na mensagem. Regras definitivas no ADR-032 | `metodo_pagamento` não tem PicPay e junta crédito e débito em "cartão" | Antes das **tabelas do pagamento** (entre a 2 e a 3) | P3e e ADR-032 | Médio: a tabela recusaria pedidos válidos e não separaria o débito, que não é pago online |
| L3 | Horários por dia | Tabela `horarios`: várias faixas por dia, inclusive depois da meia-noite | Uma abertura e um fechamento por loja | Decidir antes da **3** | ADR 001 e agendamento (`hours.ts`) | Alto: status de aberta ou fechada e agendamento errados |
| L4 | Cargos de usuário | Só `admins`, sem níveis | Acesso separado por loja, sem cargos no banco. Os "cargos" do Contrato são papéis das IAs | **3** e **4** (com o AUD-002) | Conciliar com `membros_loja` (ADR 001) | Médio: sem cargos, o atendente teria o mesmo acesso do dono na loja |
| L5 | Taxa de serviço | `loja.taxa_servico`, somada ao total | Não há coluna em `lojas` nem em `pedidos` | Decidir antes das **tabelas do pagamento** e da **3** | ARQ-07 e P3e | Alto: total cobrado diferente do mostrado |
| L6 | Pedido mínimo | `loja.pedido_minimo`, conferido na tela sobre o subtotal, antes do desconto | Não há coluna em `lojas` | Regra no servidor na **1** (lê a tabela atual). Coluna: decidir antes da **3** | ARQ-07 | Médio: pedidos abaixo do mínimo seriam aceitos |

**Itens do relatório do ChatGPT** (AUD-001/2026). O relatório é opinião, não ordem. Os itens foram conferidos só pela
leitura do repositório.

| Item | Achado do relatório | Conferência no repositório (28/11) | Etapa | Risco para o site publicado |
|---|---|---|---|---|
| AUD-001 | Multi-loja | O banco é de uma loja só; o ADR 001 e a ARQ-02 já preveem a migração | **3** e **4** (item 7) | Alto (item 7) |
| AUD-002 | Cargos | Hoje só existe a tabela `admins`, com um login (o dono); o ADR 001 prevê dono e atendente em `membros_loja` | **3** e **4** | Médio: uma RLS nova errada pode bloquear o painel; testar na homologação |
| AUD-003 | Cupons inativos expostos | **Confirmado.** A política "leitura pública" de `cupons` é `using (true)` para `anon` (`20261005120000_cardapio.sql`, linha 150) e devolve todos os cupons, inclusive os com `ativo = false`. O app filtra no navegador (`CartDrawer.tsx`, `checkout.ts`). Isso contraria o ADR 001 ("cupons fora da leitura pública"). Card **SEG-02** | Junto da **1** (ARQ-07), aplicado só depois da **2** (homologação primeiro) | Médio: se a leitura pública sumir antes de o servidor validar o cupom, o cupom para de funcionar no site |
| AUD-004 | Login por senha | **Usado.** O painel do dono entra por e-mail e senha (`src/app/admin/acoes.ts`, `signInWithPassword`); os clientes vão entrar com Google (ADR-018). Ativar a proteção contra senha vazada (SEG-01) e não desligar o login por senha enquanto o painel o usar | Configuração do projeto, antes da P5 | Baixo: é só uma configuração no painel do Supabase |
| AUD-005 (alta) | Preservar os dados existentes antes de qualquer migration da v3.6: backup, versionamento e plano de transformação dos dados | Hoje há um banco em produção (`chefe-paulista`) que o site lê, com migrations em `supabase/migrations/` (4 arquivos) e o passo 2 da ARQ-03 em `supabase/pendentes/`; não há backup testado nem plano de transformação. Entra na **Fase 0** (backup com teste de restauração) e em cada migration da etapa 3 (plano de transformação: de `id` texto para uuid + slug, `loja_id`, sem perder linha **nem coluna em uso, inclusive as descrições e as fotos (`imagem_id`, `imagem_id_nova` e `sem_fundo`) de produtos e opções**; contagem `count(*)` antes e depois, e comparação campo a campo, porque a contagem não acusa coluna perdida). **28/11, contagem real (o Alfredo rodou `count(*)` no Supabase):** categorias 10, produtos 23, grupos_opcoes 24, opcoes 278, loja 1, horarios 7, bairros 10, cupons 3, igual ao `seed.sql`. **O banco de produção está completo**; o 0 do relatório externo era a estatística do Postgres, não a contagem (ver a linha "Contagem" e o GOV-01). Esses números são a contagem "antes" da primeira migration | **2** e **3** | Alto: migration sem backup testado pode perder o cardápio no ar |
| AUD-006 (alta) | No schema atual não existem pedidos, fichas técnicas, insumos nem movimentações de estoque; o motor transacional e o Kardex da v3.6 não estão implementados; a documentação é especificação, não implantação | **Confirmado** pela leitura das migrations: só existem `admins`, `categorias`, `produtos`, `grupos_opcoes`, `opcoes`, `loja`, `horarios`, `bairros` e `cupons`. `docs/arquitetura/` é tratada como especificação (ADR-036) | Pedidos: P3e/P4; estoque e Kardex: depois da **4** (item 12) | Nenhum enquanto for só documentação |
| Contagem | Tabelas com 0 registros e `opcoes` com 278 | **Resolvido em 28/11.** O Alfredo rodou `count(*)` no Supabase: categorias 10, produtos 23, grupos_opcoes 24, opcoes 278, loja 1, horarios 7, bairros 10 e cupons 3, **igual ao `seed.sql`**. O banco de produção está completo. O 0 do relatório era a **estatística** do Postgres (`reltuples`, que o autoanalyze só atualiza depois de 50 linhas mais 10%; por isso só `opcoes` tinha número), não a contagem real. Exemplo registrado no GOV-01 (contagem só por consulta direta) | — | Nenhum: o cardápio no ar vem do banco, não do `cardapio.json` |
