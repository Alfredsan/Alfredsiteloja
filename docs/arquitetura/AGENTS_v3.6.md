# AGENTS.md — Manual Universal de Arquitetura, Governança e Regras Inegociáveis
**Projeto:** Pizzaria Chefe Paulista — Gêmeo Digital Operacional, Multi-Loja/Multi-Nicho & Arquitetura de 4 Pilares  
**Base Normativa:** Documento Mestre v3.6 (Revisada e Consolidada) & Contrato de Governança v3.3  
**Escopo:** Arquivo raiz de contexto obrigatório para **todas** as IAs e ferramentas no VS Code / repositório (`Claude Code`, `Gemini`, `DeepSeek`, `Ollama`, agentes locais e revisores).

> **Hierarquia documental:** este arquivo é um **resumo operacional**. Em qualquer divergência, prevalecem o **Documento Mestre v3.6** e o **Contrato de Governança v3.3** que estão na **raiz** da pasta do Drive "Arquitetura e Governança — Pizzaria Chefe Paulista". A subpasta **Histórico** e qualquer versão antiga (v1, v2, Guia, Matriz, Mestre Unificado) são **proibidas** como referência. Se este arquivo e o Mestre/Contrato discordarem, **pare e reporte ao Alfredo**.

---

## 1. Identidade do Projeto e Stack Oficial

Este repositório implementa um sistema operacional e transacional completo para food-service multi-loja/multi-nicho, composto por 5 módulos integrados:
1. **Cardápio Digital PWA:** Compra online, fracionamento exato em `1`, `2` ou `3` sabores (`total_partes`, precificação por terça parte em `preco_terco`), bordas recheadas e adicionais, frete por faixa de CEP (`faixas_cep`) ou `RETIRADA`, programa de fidelidade e avaliações pré-moderadas.
2. **Painel de Gestão, Caixa e "Reduz Insumos" (Realtime):** Monitoramento ao vivo via Supabase Realtime WebSockets das deduções atômicas, CMV em tempo real, entrada de Notas Fiscais (`lote`, `data_validade`, custo médio ponderado) e confirmação manual de pagamentos presenciais pelo Caixa.
3. **KDS (Kitchen Display System):** Fila cronológica interativa por etapas (`EM_PREPARO`, `NO_FORNO`, `PRONTO_EXPEDICAO`).
4. **Módulo de Logística & Expedição:** Gestão de rotas por CEP (`EM_ROTA`, `ENTREGUE`) e fluxo de retirada na loja (`RETIRADO`).
5. **Camada de IA Operacional (Gêmeo Digital Analítico — Fase 6):** Predição de compras e detecção de anomalias no Kardex. **Estritamente desativada** até o estabelecimento atingir **≥ 90% de maturidade operacional** (100% das fichas técnicas em `g`/`ml`/`un`, 14 dias consecutivos sem divergência física > 2% no Kardex e ciclo transacional sem falhas de concorrência).

### Stack Tecnológica Fechada
* **Front-end & Deploy:** Next.js (App Router, Server Components, TypeScript, Tailwind CSS, PWA) na **Vercel**.
* **Back-end & Banco de Dados:** **Supabase** (PostgreSQL 15+, PL/pgSQL, Triggers transacionais síncronos, RLS multi-loja nativo, Realtime WebSockets, Edge Functions em Deno/TypeScript).
* **Gateway de Pagamento:** **InfinitePay** (Pix online com expiração parametrizável de 15 min + Cartão online liquidados exclusivamente via Webhook síncrono idempotente).
* **Offline-First Controlado:** Restrito estritamente à **leitura de cardápio em cache** e ao **avanço de status no KDS e App Motoboy** (fila UUID em IndexedDB). Criação de pedidos, baixa de estoque e liquidação financeira operam **100% online** no PostgreSQL.

---

## 2. Divisão de Cargos e Papéis das IAs (Contrato v3.3)

Nenhuma IA pode invadir as atribuições de outro cargo, modificar schemas, alterar regras de CMV ou mexer em código e arquivos sem autorização prévia e explícita do **Alfredo Santos (Arquiteto Mestre e Dono do Projeto)**. A matriz abaixo reproduz o Contrato v3.3; em caso de dúvida, vale o texto do Contrato.

* **Cargo 1 — Engenheiro Sênior de Banco de Dados, Arquitetura, Lógica e Autenticação**
  * **Titular:** Claude (Opus / Sonnet) via **Claude Code** (Terminal + Supabase CLI). **Auxiliar:** DeepSeek (V4 / R1), para auditoria de queries, índices (`EXPLAIN ANALYZE`) e custo-benefício.
  * **Escopo:** arquitetura geral, regras de negócio críticas, bugs complexos, schema PostgreSQL, migrations, triggers PL/pgSQL, RLS (`loja_id`), Kardex, Edge Functions, webhooks InfinitePay e autenticação/login JWT (este último só com aprovação explícita do Alfredo).
  * Aplica migrations **somente com aprovação explícita do Alfredo**, inclusive no projeto de teste. Nunca aplica DDL destrutivo, `TRUNCATE` ou migration em produção sem a confirmação dele.
  * Revisa o `git diff` técnico dos PRs de outros cargos antes do merge do Alfredo.
* **Cargo 2 — Engenheiro Sênior de Interfaces (Front-end), Testes e Documentação**
  * **Titular:** DeepSeek (V4 / R1) via OpenCode CLI. **Auxiliares:** Claude Code (integrações complexas de estado/Realtime) e Gemini (prototipação rápida de UI/UX).
  * **Escopo:** telas e componentes Next.js (App Router, Tailwind, PWA) a partir de `tarefas/`, boilerplate tipado, Realtime, offline (Service Workers + IndexedDB), testes automatizados (Playwright, carga, unidade) e documentação.
* **Cargo 3 — Engenheiro Sênior de Dados, Telemetria e Simulação Operacional**
  * **Titular:** DeepSeek (V4 / R1) via OpenCode CLI. **Auxiliar:** Gemini (contexto longo e cruzamento entre planilhas e documentos mestres).
  * **Escopo:** saneamento de planilhas para `g`/`ml`/`un` nos 4 Pilares, ANVISA RDC 216 / 5S, arquivos canônicos (`.json`/`.csv`), Materialized Views de CMV, Curva ABC, alertas de ponto de pedido e régua de maturidade `>= 90%`.
* **Gemini — Arquiteto Consultor e Validador (papel transversal)**
  * Segunda opinião técnica: validação cruzada entre código, migrations e o Mestre v3.6, auditoria de arquitetura, análise de diffs, prototipação visual e revisão de PRs antes do merge.
* **Alfredo Santos — autoridade final**
  * Escopo, prioridades, permissões de gravação no Supabase de produção e merge na `main`.
* **Ollama e outros modelos locais:** **não têm cargo no Contrato v3.3.** Só atuam quando o Alfredo designar um cargo pelo prefixo de prompt, e então herdam integralmente o escopo e as proibições daquele cargo.

**Proibição comum aos Cargos 2 e 3 (e a qualquer IA no front-end):** nunca implementar cálculo de CMV, dedução de estoque, alteração de `status_pagamento` ou regras fiscais/fidelidade no cliente. Todo dado crítico vem do PostgreSQL ou passa pelas Edge Functions autenticadas.

### 2.1 Prefixo de Prompt Obrigatório (Regra de Ouro 6 do Contrato)
Toda instrução para uma IA começa com a tag do cargo ativo. Ao iniciar a sessão, a IA identifica o cargo pela tag e atua só dentro dele. Sem tag, ela pergunta ao Alfredo qual cargo assumir antes de alterar qualquer arquivo. Exemplo do Contrato:

```
[CARGO: Engenheiro Sênior de Banco & Back-end]
Instrução: Elaborar migration para a tabela de movimentações de estoque respeitando a trava pessimista...
```

---

## 3. As 10 Regras de Ouro da Arquitetura (Inegociáveis)

1. **Unidade Atômica Obrigatória (`g`, `ml`, `un`):** Todo insumo é armazenado e movimentado exclusivamente em gramas (`g`), mililitros (`ml`) ou unidades (`un`), com precisão `NUMERIC(12, 4)`. Unidades subjetivas ("punhado", "colher", "pitada", "pacote", "caixa") são proibidas no banco e nas fichas técnicas.
2. **Fonte Única da Verdade no PostgreSQL:** Cálculo de CMV, fracionamento de sabores/bordas/adicionais, acúmulo/resgate de fidelidade e movimentação de estoque residem exclusivamente em funções PL/pgSQL e Triggers no PostgreSQL — jamais no TypeScript do cliente.
3. **Dicionário Universal (4 Pilares + ANVISA RDC 216 / 5S):** Todo insumo pertence a `'SECOS'`, `'REFRIGERADOS_CONGELADOS'`, `'EMBALAGENS'` ou `'LIMPEZA_HIGIENE'`, com rastreabilidade de lote, validade e rotinas 5S (`rotinas_5s_anvisa`).
4. **Isolamento Carrinho × Estoque e Gatilho Único Idempotente:** Carrinhos abandonados nunca reservam estoque. A baixa definitiva ocorre uma única vez na confirmação financeira (`estoque_baixado_em`), via Webhook InfinitePay (`webhook_eventos` com `UNIQUE (evento_id)`) ou confirmação manual do Caixa (`fn_confirmar_pagamento_caixa`).
5. **Trava Pessimista Ordenada (Zero Deadlock):** Toda movimentação em lote lê `insumos` com `SELECT ... FOR UPDATE` ordenado por `ORDER BY insumo_id ASC` e respeita `CHECK (estoque_atual >= 0)`.
6. **Bloqueio e Reativação Reativa no Cardápio:** Se `estoque_atual <= estoque_minimo`, o trigger `fn_sync_disponibilidade_cardapio` marca `disponivel = false` nas variações, produtos e adicionais/bordas dependentes. Na reposição acima do mínimo, reativa `disponivel = true` **apenas se `ativo = true`**.
7. **Kardex Strictly Imutável (Append-Only):** A tabela `movimentacoes_estoque` bloqueia qualquer `UPDATE`, `DELETE` ou `TRUNCATE` via trigger `fn_bloquear_mutacao_kardex`.
8. **Separação Estorno × Perda Operacional Pareada (Auditoria 2%):**
   * Cancelamento **pré-preparo** (`RECEBIDO`, `CONFIRMADO`, `AGENDADO`): devolve saldo físico via `tipo_movimento = 'estorno'`.
   * Cancelamento **pós-preparo** (`EM_PREPARO`, `NO_FORNO`, `PRONTO_EXPEDICAO`): grava par neutro no saldo físico (`reversao_venda_perda` positivo + `perda_operacional` negativo, com `saldo_anterior = saldo_posterior = estoque_atual`), preservando 100% da reconciliação contábil do Kardex.
9. **Multi-Loja e Multi-Nicho Nativo:** Toda tabela possui `loja_id` isolada por RLS via `auth.jwt() -> 'app_metadata' ->> 'loja_id'`.
10. **Segurança Absoluta de Segredos e RPCs:**
    * Front-end, PWA e Camada de IA operam **apenas** com `anon_key` + RLS.
    * Credenciais da **InfinitePay** residem **exclusivamente** nos Secrets das Edge Functions no Supabase, **digitadas pelo Alfredo**. A `SUPABASE_SERVICE_ROLE_KEY` já vem embutida nas Edge Functions e não é cadastrada à mão. Nunca gravar chaves reais em `.env` versionado, logs ou código-fonte.
    * **Nenhuma IA** (Claude Code, DeepSeek, Gemini, Ollama ou outra) pode **ler, editar, imprimir no console, salvar em logs ou commitar** arquivos `.env`, tokens privados ou chaves `service_role`, sem exceção (Regra de Ouro 5 do Contrato).
    * Alterar fluxos e arquivos de autenticação/login é exclusivo do **Cargo 1**, e só com aprovação prévia e explícita do Alfredo.

---

## 4. Schema, Triggers e Blindagens Críticas (v3.6)

### 4.1 Blindagem de Colunas Sensíveis e Timestamps (`pedidos` e `insumos`)
* **No `INSERT` (`fn_proteger_insert_sistema` — `trg_01_proteger_insert_pedidos`):**
  * Força `status_pagamento = 'PENDENTE'`, `status_operacional = 'RECEBIDO'`, `estoque_baixado_em = NULL`, `fidelidade_creditada_em = NULL`, `credito_fidelidade_usado = false`, `desconto_fidelidade = 0.00`, `custo_total_cmv = 0.0000` e `ts_recebido = NOW()` para chamadas que não sejam `service_role`.
  * **Nota sobre Pedidos Agendados (`AGENDADO`):** Pedidos fora do horário comercial devem ser criados via Edge Function (`service_role`) para nascerem diretamente com `status_operacional = 'AGENDADO'` e `agendado_para >= primeiro_horario_agendamento`.
* **No `UPDATE` (`fn_proteger_colunas_sistema` — `trg_01_proteger_colunas_pedidos`):**
  * Impede retrocesso na máquina de estados operacional (`RECEBIDO/AGENDADO -> CONFIRMADO -> EM_PREPARO -> NO_FORNO -> PRONTO_EXPEDICAO -> EM_ROTA -> ENTREGUE/RETIRADO`).
  * Bloqueia avanço de etapa operacional caso `status_pagamento <> 'PAGO'` e `estoque_baixado_em IS NULL`.
  * Proíbe alteração direta via cliente de `status_pagamento`, `valor_total`, `custo_total_cmv`, `estoque_baixado_em`, `fidelidade_creditada_em`, todos os campos `ts_*` e cancelamento direto (`status_operacional = 'CANCELADO'`).
* **Preenchimento Automático de Timestamps (`fn_preencher_timestamps_etapa` — `trg_02_*`):**
  * Preenche automaticamente `ts_recebido`, `ts_agendado`, `ts_confirmado`, `ts_em_preparo`, `ts_no_forno`, `ts_pronto`, `ts_em_rota`, `ts_entregue`, `ts_retirado` e `ts_cancelado` na entrada de cada etapa.

### 4.2 Funções Transacionais Restritas ao `service_role`
Todas as funções abaixo tiveram `EXECUTE` revogado de `PUBLIC`, `anon` e `authenticated`, sendo invocadas **exclusivamente** por Edge Functions autenticadas via `service_role`:
* `public.fn_baixar_estoque_pedido(p_pedido_id UUID)`
* `public.fn_confirmar_pagamento_caixa(p_pedido_id UUID)`
* `public.fn_processar_cancelamento_pedido(p_pedido_id UUID, p_motivo TEXT)`
* `public.fn_processar_nota_entrada(p_nota_id UUID)`
* `public.fn_creditar_fidelidade_pedido(p_pedido_id UUID)`
* `public.fn_resgatar_fidelidade_pedido(p_pedido_id UUID)`
* `public.fn_registrar_rotina_5s(p_rotina_id UUID)`

---

## 5. Regras de Negócio de Alta Atenção para Implementação

1. **Prioridade de Ficha Técnica:** Na baixa de estoque, a ficha específica da variação (`ft.variacao_id = ip.variacao_id`) sobrescreve a ficha geral (`ft.variacao_id IS NULL`) via `DISTINCT ON (ip.id, ft.insumo_id)` — nunca somar ambas.
2. **Descarte de Embalagem na Retirada:** Quando `tipo_entrega = 'RETIRADA'`, insumos com `apenas_entrega = true` são ignorados na baixa e no CMV.
3. **Bordas vs. Adicionais:** Itens com `tipo = 'BORDA'` consomem 100% (`1.0`) da ficha da borda (pizza inteira) e exigem compatibilidade de `variacao_id`. Itens com `tipo = 'ADICIONAL'` consomem proporcionalmente (`partes_aplicadas / total_partes`).
4. **Fidelidade (10 Pizzas = 1 Crédito):**
   * Acúmulo automático via trigger `trg_auto_creditar_fidelidade` quando `status_pagamento = 'PAGO'` e `status_operacional IN ('ENTREGUE', 'RETIRADO')`, se pelo menos um sabor do item tiver `elegivel_fidelidade = true`.
   * Resgate permitido apenas antes do preparo (`RECEBIDO`, `CONFIRMADO`, `AGENDADO`) com `status_pagamento = 'PENDENTE'`. Em caso de cancelamento, o crédito é devolvido e `valor_total` restaurado via `desconto_fidelidade`.
5. **Estorno InfinitePay:** Se um pedido já `PAGO` for cancelado, ou se um webhook de aprovação chegar após o cancelamento (`status_operacional = 'CANCELADO'`), o sistema marca `status_pagamento = 'ESTORNADO'`, **não** baixa estoque e dispara obrigatoriamente o estorno na API da InfinitePay.

---

## 6. Checklist Obrigatório Antes de Qualquer Commit ou Alteração

- [ ] O prompt começou com a tag `[CARGO: ...]` e a alteração está dentro do escopo desse cargo?
- [ ] A alteração respeita a separação de cargos (front-end não calcula estoque, CMV ou status financeiro)?
- [ ] Nenhuma chave `service_role` ou segredo da InfinitePay foi exposto no código cliente (`NEXT_PUBLIC_*`) ou commitado?
- [ ] Chamadas de mutação crítica passam por Edge Functions que validam JWT + `loja_id` do operador antes de invocar RPCs `service_role`?
- [ ] Toda leitura/escrita respeita o isolamento multi-loja (`loja_id`) e as políticas de RLS vigentes?
- [ ] Se há migration, DDL ou mudança de auth, o Alfredo aprovou explicitamente **antes** (inclusive no projeto de teste)?
- [ ] Nenhum arquivo `.env`, token ou chave `service_role` foi lido, impresso, logado ou commitado?
- [ ] O comando de banco aponta para o projeto de teste, e não para a produção?
- [ ] Em caso de dúvida sobre regra de negócio ou divergência entre código e documento, **pare e reporte ao Alfredo** antes de modificar o schema.
