@AGENTS.md

# CLAUDE.md — Protocolo de Execução Técnica (Cargo 1: Claude Code)
**Projeto:** Pizzaria Chefe Paulista — Gêmeo Digital Operacional  
**Versão de Referência:** Documento Mestre v3.6 (Revisada e Consolidada — Timestamps Blindados) & Contrato v3.3  
**Papel:** Engenheiro de Execução, Banco de Dados (Supabase/PostgreSQL), Migrations, Edge Functions e Testes Transacionais.

> **Leia `AGENTS.md` primeiro** (a linha `@AGENTS.md` acima faz o Claude Code carregá-lo junto). Este arquivo complementa `AGENTS.md` com os protocolos operacionais específicos do **Claude Code** para implantação no Supabase, desenvolvimento de Edge Functions e validação de qualidade. Em qualquer divergência, prevalecem o **Documento Mestre v3.6** e o **Contrato v3.3** da raiz da pasta do Drive.

---

## 1. Status Atual da Arquitetura (Baseline v3.6 Validada)

* O SQL completo das **Seções 5 e 6 do Documento Mestre v3.6** já foi auditado e aprovado nos testes isolados (schema único, `ts_recebido` blindado no `INSERT`, triggers ordenados `trg_01_*` e `trg_02_*`, Kardex imutável, RLS multi-loja e permissões RPC restritas ao `service_role`).
* **Regra de Ambiente:** Toda aplicação de migration ou teste de carga deve ocorrer **primeiramente em um projeto de teste/homologação do Supabase** (sugerido: `chefe-paulista-homolog`), nunca diretamente em produção sem validação ponta a ponta aprovada pelo Alfredo.
* **Trava contra produção:** o projeto de produção é `chefe-paulista`, ref `rlwmeirtxlocznbpfvff`, e ainda roda o **schema antigo** (`produtos`, `categorias`, `opcoes`, `loja`, `bairros`, `cupons`...). A v3.6 **não** pode ser aplicada nele. Antes de qualquer `supabase db push`, `supabase functions deploy` ou `supabase secrets set`, confira o ref ligado (`supabase/.temp/project-ref` ou `supabase projects list`) e **pare** se for `rlwmeirtxlocznbpfvff`.

---

## 2. Regras Rígidas de Trabalho para o Claude Code

0. **Aprovação Antes de Executar:** migration, DDL, deploy de Edge Function e mudança de auth só com **aprovação explícita do Alfredo**, dada para aquela execução, **inclusive no projeto de teste**. Escrever o arquivo e mostrar o plano não precisa de aprovação; aplicar precisa.
1. **Fidelidade ao SQL v3.6:** Ao gerar arquivos em `supabase/migrations/`, preserve integralmente os nomes de tabelas, colunas, constraints, triggers (`trg_01_*`, `trg_02_*`) e funções PL/pgSQL (`SECURITY DEFINER SET search_path = public, pg_temp`) definidos no Documento Mestre v3.6.
   * O texto copiado do Google Docs vem com barras de escape (`\_`, `\--`, `\>`). Remova-as antes de gravar o `.sql`.
2. **Idempotência em Migrations e Edge Functions:**
   * Toda Edge Function que recebe eventos externos (InfinitePay) ou ações de operadores (Caixa, Cancelamento, Nota Fiscal, Rotina 5S) deve ser **100% idempotente** diante de reenvios ou cliques duplos.
3. **Zero Segredos no Repositório (Regra de Ouro 5 do Contrato):**
   * Nunca escreva valores reais de `SUPABASE_SERVICE_ROLE_KEY`, tokens da **InfinitePay** ou senhas em arquivos `.ts`, `.sql`, `.md` ou `.env` versionados.
   * **Nunca leia, imprima, logue ou commite** arquivos `.env` / `.env.local`, mesmo para "conferir". Se precisar saber se uma variável existe, pergunte ao Alfredo.
   * Utilize exclusivamente `Deno.env.get(...)` nas Edge Functions. Os valores da InfinitePay são **digitados pelo Alfredo** no painel (Edge Functions > Secrets) ou por ele mesmo via `supabase secrets set`. O Claude Code só usa os **nomes** das variáveis.
4. **Validação de Autorização nas Edge Functions:**
   * Como as funções PL/pgSQL críticas (`fn_confirmar_pagamento_caixa`, `fn_processar_cancelamento_pedido`, `fn_processar_nota_entrada`, `fn_resgatar_fidelidade_pedido`, `fn_registrar_rotina_5s`) só aceitam execução via `service_role`, **toda Edge Function invocada pelo painel/PWA deve**:
     1. Extrair e validar o JWT do usuário (`supabase.auth.getUser()`).
     2. Verificar o `loja_id` do usuário (`user.app_metadata?.loja_id` ou vínculo do cliente) e confirmar que corresponde exatamente ao `loja_id` do pedido/nota/rotina alvo.
     3. Somente após essa validação, invocar o `.rpc(...)` usando o cliente administrativo (`service_role`).

---

## 3. Especificação das Edge Functions Prioritárias (Fase 3 / Fase 4)

Ao implementar `supabase/functions/`, siga esta arquitetura obrigatória:

### 3.1 `criar-pedido` (Checkout Online & Agendamento)
* **Objetivo:** Criar pedido, `itens_pedido` e `pedido_item_adicionais` de forma atômica, validar horário de funcionamento da loja (`horario_abertura`, `horario_fechamento`, `primeiro_horario_agendamento`), calcular/validar `taxa_entrega` via `faixas_cep` (ou zerar se `RETIRADA`) e aplicar resgate de fidelidade se solicitado.
* **Ponto Crítico v3.6:** Se o pedido for feito fora do horário comercial, esta Edge Function (operando com `service_role`) deve gravar `status_operacional = 'AGENDADO'` e validar `agendado_para >= primeiro_horario_agendamento`.
* **Pagamento Online:** Se `metodo_pagamento IN ('PIX_ONLINE', 'CARTAO_ONLINE')`, gera a cobrança na API da **InfinitePay** (com expiração de `expiracao_pix_minutos`, padrão 15 min) e salva `infinitepay_tx_id`.

### 3.2 `webhook-infinitepay` (Liquidação Automática & Estorno)
* **Objetivo:** Receber notificações da InfinitePay sem JWT de usuário (deploy com `--no-verify-jwt`), autenticando a requisição via assinatura/secret do webhook (`INFINITEPAY_WEBHOOK_SECRET`).
* **Formato não verificado:** os nomes dos campos do payload e o método de assinatura da InfinitePay ainda **não foram conferidos na documentação oficial**. Confirme antes de implementar; até lá, use payload simulado no projeto de teste.
* **Por que a ordem mudou em relação à versão anterior:** gravar o evento em `webhook_eventos` **antes** de processar faz um retry ser ignorado se a baixa falhar no meio (ex.: insumo sem saldo), deixando o pedido `PAGO` sem baixa e sem nova tentativa. Além disso, `webhook_eventos.loja_id` é `NOT NULL`, então o pedido precisa ser localizado antes do `INSERT`.
* **Fluxo Idempotente:**
  1. Validar a assinatura/secret. Se inválida, responder `401` e não tocar no banco.
  2. Localizar o pedido pelo `infinitepay_tx_id` (isso fornece o `loja_id`). Se não existir, responder `404` e registrar só no log da função, sem dados sensíveis. O índice único do Mestre é `(loja_id, infinitepay_tx_id)`, então o `tx_id` só é único dentro de cada loja: se vier mais de um pedido, não processar e responder `5xx` (de preferência, mande também o `pedido_id` ou o `loja_id` nos metadados da cobrança criada pela `criar-pedido`).
  3. **Já processado:** se `estoque_baixado_em IS NOT NULL` ou `status_pagamento = 'ESTORNADO'`, responder `200 OK` sem fazer nada (o mesmo vale se o `evento_id` já estiver em `webhook_eventos`).
  4. **Exceção de Pedido Cancelado:** se `status_operacional = 'CANCELADO'`, **não** baixar estoque; marcar `status_pagamento = 'ESTORNADO'` (via `service_role`) e chamar a API de estorno da InfinitePay (no teste, com `INFINITEPAY_MODO = simulado`, só registrar o que faria).
  5. **Aprovação Normal:** marcar `status_pagamento = 'PAGO'` e invocar `fn_baixar_estoque_pedido(pedido_id)`. A própria função trava o pedido, é idempotente por `estoque_baixado_em` e recusa pedido online sem `PAGO`.
  6. **Só depois do sucesso**, inserir o evento em `public.webhook_eventos` (`loja_id`, `provedor = 'INFINITEPAY'`, `evento_id`, `pedido_id`, `payload`) e responder `200 OK`. Violação de `unq_webhook_evento` nesse ponto também é `200 OK`.
  7. **Em qualquer falha** nos passos 4 a 6, responder `5xx` para a InfinitePay reenviar. Nunca responder `200` antes de a baixa ou o estorno terem sido gravados.
* **Atomicidade (recomendação, precisa de aprovação):** com `supabase-js`, o `UPDATE` para `PAGO` e o `.rpc(...)` são transações separadas. O ideal é uma função PL/pgSQL única (ex.: `fn_processar_webhook_pagamento`) que faça os passos 3 a 6 numa transação só. Ela **não existe no Mestre v3.6**: só criar depois de o Alfredo aprovar e de ela entrar no Documento Mestre.
* **Decisão pendente do Alfredo — pago sem estoque:** se o pagamento online foi aprovado e `fn_baixar_estoque_pedido` falha por falta de saldo, o Mestre não diz o que fazer (estornar automaticamente, segurar o pedido para o Caixa resolver ou outro caminho). Até ele decidir, a função responde `5xx`, não grava o evento e o caso aparece no log para revisão manual.

### 3.3 `confirmar-pagamento-caixa` (Botão do Caixa — Pagamento Presencial)
* **Objetivo:** Atender o clique do operador no Painel do Caixa para pedidos `PIX_ENTREGA`, `CARTAO_ENTREGA` e `DINHEIRO_ENTREGA`.
* **Fluxo:** Valida JWT do operador + pertencimento à `loja_id` do pedido -> chama `fn_confirmar_pagamento_caixa(p_pedido_id)` via `service_role`.

### 3.4 `cancelar-pedido` (Cancelamento Pré/Pós-Preparo + Estorno Gateway)
* **Objetivo:** Validar permissão do operador/cliente -> executar `fn_processar_cancelamento_pedido(p_pedido_id, p_motivo)` via `service_role` -> caso o pedido estivesse `PAGO` via `PIX_ONLINE` ou `CARTAO_ONLINE`, disparar o estorno financeiro na API da InfinitePay (simulado no projeto de teste).
* **Ponto em aberto:** o Mestre v3.6 não diz se o **cliente** pode cancelar o próprio pedido, nem até qual etapa. Até o Alfredo confirmar, implemente só o cancelamento pelo operador da `loja_id`.

### 3.5 `processar-nota-entrada` & `registrar-rotina-5s`
* **Objetivo:** Validar operador da `loja_id` -> invocar `fn_processar_nota_entrada(p_nota_id)` ou `fn_registrar_rotina_5s(p_rotina_id)` via `service_role`.

---

## 4. Variáveis de Ambiente e Secrets Esperados

### Front-end (Vercel / `.env.local` — apenas chaves públicas)
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

O arquivo `.env.local` fica **fora do Git** (`.env*` no `.gitignore`) e não é lido por nenhuma IA.

### Edge Functions (Supabase Secrets — digitados pelo Alfredo)
```env
INFINITEPAY_API_KEY=
INFINITEPAY_WEBHOOK_SECRET=
INFINITEPAY_MODO=simulado   # no projeto de teste; o estorno só registra o que faria
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` **já vêm embutidas** em toda Edge Function. Não cadastre essas variáveis com `supabase secrets set`; leia com `Deno.env.get(...)`.

---

## 5. Protocolo de Testes de Aceitação (Antes de Avançar de Fase)

Sempre que implementar migrations ou Edge Functions no ambiente de teste, execute e reporte os resultados de:
1. **Teste de Concorrência (Rajada):** Simular múltiplos pedidos simultâneos disputando o mesmo insumo próximo ao estoque mínimo/zero — confirmar zero deadlocks, zero saldo negativo (`CHECK (estoque_atual >= 0)`) e bloqueio automático no cardápio.
2. **Teste de Idempotência de Webhook e Caixa:** Enviar o mesmo `evento_id` de webhook 2x seguidas e acionar `confirmar-pagamento-caixa` 2x seguidas — confirmar apenas 1 baixa no Kardex (`movimentacoes_estoque`).
3. **Teste de Auditoria Kardex (2%):** Validar cancelamento pré-preparo (`estorno`) e pós-preparo (`reversao_venda_perda` + `perda_operacional`) e conferir que `SUM(quantidade)` no Kardex bate exatamente com `estoque_atual`.
4. **Teste de Blindagem RLS / Colunas:** Tentar via cliente `authenticated` (sem `service_role`) alterar `status_pagamento`, `ts_recebido` ou fazer `UPDATE`/`DELETE` em `movimentacoes_estoque` — confirmar bloqueio por trigger/RLS.
5. **Teste de Falha na Baixa via Webhook:** enviar webhook aprovado para um pedido cujo insumo está sem saldo. Confirmar que a função responde `5xx`, **não** grava o evento em `webhook_eventos`, não deixa saldo negativo e que o reenvio do mesmo `evento_id` é processado de novo (e não ignorado em silêncio).
6. **Teste de Ambiente:** antes de cada bateria, registrar o ref do projeto usado e confirmar que **não** é `rlwmeirtxlocznbpfvff`.
