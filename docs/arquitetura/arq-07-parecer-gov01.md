# Pizzaria Chefe Paulista v3.6 — Parecer de auditoria e proposta ARQ-07 (v2)

> Cópia do parecer do ChatGPT (GOV-01), enviada pelo Alfredo em 02/12/2026, **sem alteração de conteúdo**. É opinião, não ordem:
> as decisões do Alfredo sobre ele estão no `arq-07-plano.md` (seção 2) e nos ADR-041 a ADR-055 do cofre. Vários pontos foram
> corrigidos por essas decisões (por exemplo, cupons, taxa de serviço, frete por bairro, horários por dia, combos e débito).

**Autoria deste parecer:** ChatGPT
**Data:** 02/12/2026
**Estado:** análise documental; nenhuma alteração em arquivo, banco ou card foi realizada.
**Fonte auditada:** ARQ-07 — “Preço recalculado no servidor (plano, sem código)”, datado de 02/12/2026, que registra leitura do código na `main` em `0117fa2`. O código desse commit não está na pasta local examinada; essa referência não foi verificada de forma independente.

## 1. Parecer e divergências bloqueantes

O objetivo de não aceitar preço enviado pelo navegador é coerente com segurança de cobrança. A implementação descrita no ARQ-07, porém, coloca o recálculo em `src/lib`/rota Next.js. Isso diverge do Contrato de Governança e do Documento Mestre v3.6: o PostgreSQL é a autoridade para regras críticas de preço, CMV, fracionamento e movimentação. A rota pode validar e orquestrar a solicitação; não deve manter a regra comercial canônica em TypeScript.

**Não liberar a codificação do recálculo até resolver as divergências abaixo e atualizar os cards.**

| Tema | ARQ-07 | Schema/documentação v3.6 | Tratamento exigido na v2 |
| --- | --- | --- | --- |
| Autoridade do cálculo | `recalcularPedido` em `src/lib`, chamado por rota Next.js | Regras críticas residem em funções PostgreSQL; o DDL apresenta `fn_baixar_estoque_pedido`, que baixa estoque e grava CMV, não uma função de cotação | Definir função PostgreSQL de cotação sem efeitos de estoque. A rota apenas valida/encaminha e apresenta o resultado do banco. |
| Produtos e opções | Modelo de `category`, grupos, opções, `priceModel` (`max`, `avg`, `sum`) e `soldOut` | `produtos_cardapio`, `produto_variacoes`, `fichas_tecnicas`, `adicionais_bordas` e `pedido_item_adicionais`; não há grupos/opções no DDL v3.6 | Definir um mapeamento explícito entre catálogo e schema. Não pressupor que os objetos de `src/lib` correspondam ao v3.6. |
| Fracionamento | Grupos `fractional`; referência a 1/n | `itens_pedido.total_partes` aceita somente 1, 2 ou 3; planilha `17_Divergencias` registra 1 a 4 sabores e preço pelo maior | Divergência bloqueante: ratificar 1–3 conforme DDL v3.6 ou aprovar migration para 4 e atualizar DDL, planilha e testes. Não codificar 4 sabores como se o schema atual aceitasse. |
| Preço de sabores fracionados | `max` ou `avg`, conforme grupo | `produto_variacoes.preco_venda` e `preco_terco`; a planilha registra regra de maior preço para sabores fracionados | A regra registrada na planilha é “maior sabor”; `avg` não está demonstrado como aprovado no v3.6. Remover `avg` da regra normativa até aprovação formal. |
| Cupons | Lê tabela `cupons`; propõe retirar leitura pública via SEG-02 | `cupons` não aparece entre as 20 tabelas do DDL v3.6. O guia descreve `cupons` no schema antigo de homologação | Bloquear integração de cupom até definir schema, `loja_id`, validade, limites, escopo por canal, RLS e operação de validação. Não usar a tabela antiga como contrato v3.6. |
| Entrega | `bairroId` e bairros ativos | v3.6 usa `faixas_cep` (`cep_inicio`, `cep_fim`, `bairro_regiao`, `taxa_entrega`) | Usar CEP e resolver a faixa ativa no banco, ou aprovar formalmente outro contrato. Não enviar `bairroId` como se fosse o identificador do v3.6. |
| Taxa de serviço | Usa `loja.taxaServico` | O DDL de `pedidos` contém `taxa_entrega`; não foi identificada coluna `taxaServico` | Excluir do cálculo até existir campo/decisão aprovada. Não confundir frete com taxa de serviço. |
| Horário e fuso | `loja.fuso`, `horariosAgendamento` | v3.6 declara `fuso_horario`, `horario_abertura`, `horario_fechamento`, `primeiro_horario_agendamento`; não há tabela `horarios` no DDL apresentado | Mapear para os campos oficiais; definir como tratar dias fechados, feriados e múltiplas janelas, se necessários. |
| Combos | ARQ-07 prevê cálculo por linhas e cita combos nos testes | A planilha contém 4 combos e 15 componentes; o DDL v3.6 não tem tabelas `combos`/`combo_itens` | Não liberar cotação de combo sem migration ou definição documentada de representação dos combos no catálogo oficial. |
| Pagamento | Proposta P3e aceita `pix` e `credito` | DDL aceita `PIX_ONLINE` e `CARTAO_ONLINE`; o Mestre descreve cartões de crédito/débito via webhook | Harmonizar métodos e mapeamento antes da P3e; o plano não deve restringir débito sem decisão comercial/técnica aprovada. |
| Idempotência de criação/cobrança | UUID de tentativa do navegador, `order_nsu` gerado no servidor; uma cobrança por pedido | `pedidos` tem `infinitepay_tx_id` único por loja e `estoque_baixado_em`; `webhook_eventos.evento_id` é único. O DDL não mostra `order_nsu` nem chave idempotente de criação | Definir migration/constraint de chave idempotente por loja e pedido. Mesmo pedido e mesma chave devem retornar a mesma cotação/cobrança; mesma chave com payload diferente deve recusar ou conflitar, nunca cobrar silenciosamente um novo total. |
| Fonte do catálogo | Rota pode ler dados com chave pública e `dados.ts` | Mestre restringe regras críticas ao PostgreSQL; credenciais privilegiadas só no servidor | Fazer cálculo/leitura autoritativa por operação de banco autorizada, com RLS e escopo de loja. Nunca expor `service_role` nem usar dados de fallback para autorizar cobrança. |

## 2. Decisões registradas na planilha e limites da evidência

A planilha informa `APROVADO COM ALERTAS: 0 bloqueios, 9 alertas V8, 40 alertas V9`. Ela registra como `RATIFICADO` vários critérios, mas a ausência do ADR citado impede confirmar a aprovação formal fora da própria planilha.

- **Custos/CMV:** v3.6 calcula CMV sobre quantidade consumida, `custo_unitario_medio` e `fator_correcao`, e grava `custo_historico_calculado` no item e `custo_total_cmv` no pedido. A planilha traz 43 insumos, todos com status `ESTIMATIVA_SEM_NF`; custos atuais não devem ser apresentados como confirmados por NF.
- **Tamanhos e fichas:** planilha registra massa Grande de 360 g, fatores Broto 0,50 e Média 0,75, e fichas do modelo `Gestao_Custos` como padrão. O conflito 1–3 versus 1–4 sabores permanece aberto apesar dessas decisões de gramatura.
- **Canais:** `02_Canais` registra margem mínima de 15% para os quatro canais: Balcão e Delivery próprio têm taxa de plataforma 0%, pagamento 2,5%, imposto 4%; iFood própria, 12%, 3,5%, 4%; iFood parceira, 25%, 0%, 4%. Os preços iFood ajustados para não ficar abaixo do balcão são registrados em 9 linhas; catálogo iFood de 18 SKUs continua `PROVISORIO`.
- **Rateios:** `03_Parametros_Custo` registra `RATEIO_GAS_PIZZA = R$ 2,20/pizza`, `CUSTO_FIXO_MENSAL = R$ 4.900`, `VOLUME_PIZZAS_MES = 900`, `RATEIO_FIXO_PIZZA = R$ 5,444444`, calculado como custo fixo/volume, e 220 horas produtivas/mês. O rateio de gás/energia foi movido para parâmetro, não insumo físico. A planilha não demonstra de forma inequívoca se os dois rateios já estão incorporados em cada CMV exibido: não somá-los novamente sem reconciliar os componentes.
- **Preço mínimo:** o workbook contém as taxas e a margem mínima, mas não uma regra inequívoca de inclusão dos rateios no piso nem uma regra de arredondamento formalmente aprovada. A fórmula abaixo é uma proposta para registrar/ratificar, não uma decisão cuja aprovação eu tenha conseguido comprovar.

**Fórmula candidata para o ADR de precificação:**

`base_precificacao = CMV_direto + rateios_aprovados_aplicáveis`
`preco_minimo = base_precificacao / (1 − taxa_plataforma − taxa_pagamento − imposto − margem_minima)`

Com os percentuais da planilha, os denominadores são: Balcão `0,785`; Delivery próprio `0,785`; iFood própria `0,655`; iFood parceira `0,56`. Se o piso for aplicado ao preço cobrado, arredondar para cima ao centavo para não cair abaixo do mínimo. A inclusão de R$ 2,20 e R$ 5,444444 na base e o arredondamento ainda precisam de ratificação no ADR-001. O CMV histórico do pedido permanece congelado no banco; não deve ser recalculado com custo atual.

## 3. Texto consolidado para ARQ-07 (v2) — substituições propostas

### Cabeçalho e estado

> **ARQ-07 (v2) — Cotação autoritativa no PostgreSQL e cobrança idempotente**
> **Autoria do plano-fonte:** Claude Code, conforme arquivo recebido.
> **Parecer de auditoria GOV-01:** ChatGPT.
> **Estado:** proposta de arquitetura, sem implementação. Bloqueada até fechar as divergências de schema listadas neste parecer e ratificar as decisões pendentes. A rota Next.js pode orquestrar a cotação; o PostgreSQL v3.6 é a autoridade do preço final.

### Regra de cálculo e dados

1. O cliente envia somente identificadores e seleções permitidas, quantidades, modalidade, CEP quando entrega, cupom apenas após existir schema aprovado e horário agendado quando aplicável. O servidor ignora valores monetários enviados pelo cliente.
2. A rota valida formato e limites, identifica a loja e chama uma função PostgreSQL de cotação sem efeitos de estoque. A função consulta produtos/variações ativos, preços, adicionais, faixas de CEP, parâmetros de canal e custos aprovados. Ela devolve preço, composição, total e versão dos dados usados. A rota não recalcula preço em TypeScript.
3. A função de baixa `fn_baixar_estoque_pedido` não é usada para cotar: sua finalidade é processar a baixa após a condição de pagamento/caixa definida pelo Mestre. Carrinho ou cotação não reservam nem baixam estoque.
4. O cálculo fracionado deve obedecer ao limite de sabores e à regra de preço aprovados no schema vigente. Até decisão formal, há conflito entre `total_partes IN (1,2,3)` do Mestre e a planilha, que registra 1–4; não suportar quatro sabores implicitamente.
5. Frete é calculado por CEP contra `faixas_cep` e gravado em `taxa_entrega`. Retirada tem taxa de entrega zero. Não aplicar `taxaServico` nem cupom enquanto esses elementos não estiverem no schema e nas regras aprovadas.
6. CMV de venda usa custo médio e fator de correção do PostgreSQL; custo histórico é congelado no pedido/item. Custos `ESTIMATIVA_SEM_NF` permanecem identificados como estimativa. Rateios indiretos são parâmetros separados do estoque físico e só entram no preço mínimo conforme decisão registrada, uma única vez.
7. A margem mínima por canal é 15%, com as taxas da aba `02_Canais`. O piso seguirá a fórmula ratificada no ADR; a inclusão dos rateios e o arredondamento ao centavo são pendências documentais. Preços iFood marcados `PROVISORIO` não se tornam preço comercial confirmado por estarem no banco.
8. A resposta da cotação é apresentada ao cliente antes de cobrar. Se preço, frete ou disponibilidade mudar, o cliente confirma o novo valor; nenhuma cobrança é criada com o valor antigo ou enviado pelo navegador.
9. A cobrança usa valor em centavos derivado do valor aprovado pelo banco, com conversão única e determinística. Não usar `number` de ponto flutuante como autoridade monetária.

### Idempotência e pagamento

1. A chave de idempotência da criação/cotação é criada ou validada no servidor e vinculada a `loja_id`. A constraint e o armazenamento necessários devem ser aprovados e incluídos em migration; não presumir que `order_nsu` ou UUID de navegador já existam no schema.
2. Repetição da mesma chave e do mesmo payload retorna o mesmo pedido e resultado. Repetição da chave com payload diferente é recusada ou retorna conflito. Uma mudança de cardápio exige nova cotação confirmada e, conforme política aprovada, nova chave; nunca reutilizar uma chave para cobrar preço alterado.
3. Um pedido aceita uma cobrança ativa por vez. `order_nsu`, referência e valor vêm do servidor e são persistidos antes da chamada ao gateway. A criação de link e a gravação do pedido precisam ser transacionais ou recuperáveis por idempotência.
4. Eventos do gateway são deduplicados por `webhook_eventos.evento_id`; a transação é associada a `pedidos.infinitepay_tx_id`, respeitando a unicidade por loja. O valor confirmado pelo gateway deve corresponder ao valor persistido no pedido.
5. A baixa só ocorre pelo fluxo definido no Mestre: confirmação financeira via webhook para pagamento online ou confirmação manual de caixa para pagamento na entrega/retirada. `estoque_baixado_em` impede baixa repetida; locks permanecem ordenados por `insumo_id`.
6. Pagamento aprovado após cancelamento não baixa estoque e aciona o fluxo de estorno definido pelo Mestre. O modo online e os métodos aceitos devem corresponder a `PIX_ONLINE`/`CARTAO_ONLINE` e à decisão formal sobre débito.

### Dependências e critérios de liberação

- Resolver se o ambiente de destino é o schema antigo ou o v3.6 e registrar plano de migração. O guia de homologação descreve o schema antigo e adverte que ele não é substituído automaticamente.
- Alinhar modelo de opções do app às tabelas v3.6.
- Resolver limites de sabores (1–3 ou 1–4), regra de preço fracionado e preço mínimo com rateios.
- Criar/aprovar schema e RLS de cupons e combos antes de cotá-los.
- Definir chave idempotente de criação e persistência de `order_nsu`/cotação.
- Revisar `SEG-02`, `OBS-01` e `P3e` conforme checklist abaixo.
- Liberar código somente depois de migration em homologação, revisão do Agente de Arquitetura/Governança e autorização explícita do Alfredo, conforme contrato.

## 4. Checklist de atualização dos cards no Claude Desktop

Texto sugerido para atualizar cada card; os cards originais não estavam na pasta auditada, portanto isto é uma proposta de conteúdo, não uma comparação linha a linha.

### SEG-02 — Cupons e leitura privada

- [ ] Registrar que `cupons` existe no schema antigo descrito pelo guia, mas não no DDL oficial v3.6.
- [ ] Bloquear remoção de leitura pública como migration v3.6 até aprovar tabela, campos, `loja_id`, RLS, vigência, canais, limites e uso idempotente.
- [ ] Definir validação por operação restrita no servidor/banco, sem endpoint que liste ou permita enumerar códigos.
- [ ] Manter chaves privilegiadas somente em ambiente servidor, sem `NEXT_PUBLIC_*`, cliente, logs ou respostas.
- [ ] Aplicar primeiro em homologação após identificar o schema do ambiente e seguir a governança de migration.

### OBS-01 — Fallback do cardápio e cotação

- [ ] Permitir `cardapio.json` apenas como fallback de exibição da vitrine.
- [ ] Proibir fallback local para cotação ou cobrança: falha/ausência do Supabase resulta em cotação recusada e opção de seguir pelo WhatsApp.
- [ ] Recalcular disponibilidade e preço no PostgreSQL; mudança de total exige apresentação e confirmação do cliente antes de cobrar.
- [ ] Não receber nome, telefone ou endereço na rota de cotação; não registrar PII nos logs.
- [ ] Mapear CEP para `faixas_cep`; remover a dependência implícita de `bairroId`/tabela `bairros` até migração aprovada.

### P3e — InfinitePay

- [ ] Fazer a rota de pagamento consumir cotação autoritativa persistida no pedido; não aceitar `unitPrice`, `total`, desconto, frete ou taxa do navegador.
- [ ] Persistir no servidor `order_nsu`, valor em centavos, método, referência e chave idempotente por loja/pedido antes de criar link.
- [ ] Repetição da mesma chave/payload reutiliza a mesma cobrança; payload divergente conflita; pedido não gera cobrança duplicada.
- [ ] Deduplicar webhooks por `webhook_eventos.evento_id`, validar transação/valor contra pedido e respeitar `estoque_baixado_em`.
- [ ] Não baixar estoque antes de pagamento online confirmado ou aceite manual do caixa; cancelamento e pagamento tardio seguem estorno do Mestre.
- [ ] Alinhar métodos aceitos com o DDL e decidir explicitamente se cartão de débito online está incluído.
- [ ] Manter flag de integração desligada até homologação, critérios de segurança e autorização explícita.

**Resultado:** parecer e texto de consolidação preparados. A divergência principal é arquitetural — cálculo em TypeScript/Next.js versus PostgreSQL como autoridade — e há incompatibilidades de contrato para sabores, cupons, combos, entrega, taxa de serviço e idempotência. Os cards devem refletir esses bloqueios antes de liberar a etapa de codificação.
