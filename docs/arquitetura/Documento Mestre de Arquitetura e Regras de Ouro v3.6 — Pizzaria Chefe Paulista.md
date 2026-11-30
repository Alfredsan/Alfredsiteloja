# **DOCUMENTO MESTRE DE ARQUITETURA E REGRAS DE OURO — v3.6 (Revisada e Consolidada — Timestamps Blindados)**

# **Pizzaria Chefe Paulista — Gêmeo Digital Operacional, Multi-Loja/Multi-Nicho & Arquitetura de 4 Pilares (Versão Consolidada & Auditada)**

---

## **1\. Escopo, Stack Oficial e Arquitetura do Sistema**

### **1.1 Objetivo Central**

Eliminar de forma absoluta a dessincronização entre o estoque físico (medido estritamente em unidades atômicas `g`, `ml`, `un`), o cardápio digital PWA, a cozinha (KDS), a logística (entrega por CEP ou retirada na loja) e o painel administrativo ("Reduz Insumos"). O sistema garante consistência relacional total, apuração de CMV em tempo real, idempotência financeira via webhooks, idêntica soma líquida do Kardex na auditoria de 2% e saldo zero-negativo sem deadlocks em cenários de alta concorrência.

### **1.2 Parâmetros Técnicos Oficiais**

* **Front-end & Deploy:** Next.js (App Router, Server Components, TypeScript, Tailwind CSS, PWA) hospedado na **Vercel**.  
* **Back-end & Banco de Dados:** **Supabase** (PostgreSQL 15+, PL/pgSQL, Triggers transacionais síncronos, RLS multi-loja/multi-nicho nativo, Realtime WebSockets para atualização instantânea dos módulos, Edge Functions em Deno/TypeScript).  
* **Gateway de Pagamento:** **InfinitePay** (Pix com tempo de expiração parametrizável de 15 minutos e Cartão de Crédito/Débito processados via Webhook automático síncrono). Pedidos com modalidade de pagamento na entrega/retirada exigem aprovação e confirmação manual pelo operador do Caixa para gatilho de baixa de estoque.  
* **Limites do Modo Offline (Offline-First Controlado):** O modo offline (gerenciado via Service Workers e IndexedDB) é estritamente restrito à **leitura de cardápio em cache** e ao **avanço de status na fila do KDS e App Motoboy** (com sincronização idempotente baseada em UUID via filas IndexedDB). A criação de pedidos, a reserva transacional e a baixa de estoque operam **exclusivamente online** diretamente no banco de dados PostgreSQL para assegurar a validação de saldo físico em tempo real e a integridade de pagamentos.

### **1.3 Os 5 Módulos Integrados**

1. **Cardápio Digital PWA:** Interface do cliente para compra online, suporte a fracionamento de 1, 2 ou 3 sabores (calculado via número de partes exatas `total_partes` com precificação por terça parte em `preco_terco`), adição de bordas e adicionais, cálculo dinâmico de taxa por CEP ou seleção de Retirada na Loja, extrato de programa de fidelidade e submissão de avaliações.  
2. **Painel de Gestão, Caixa e "Reduz Insumos" (Tempo Real):** Dashboard administrativo com monitoramento ao vivo via WebSockets de cada dedução atômica de insumo, cálculo de CMV por item/pedido, entrada manual e importação de Notas Fiscais com controle rígido de lote, data de validade e custo médio ponderado (com conversão automática para `g`/`ml`/`un`), moderação de feedbacks e aprovação manual de pedidos a faturar no balcão.  
3. **KDS (Kitchen Display System):** Fila de produção cronológica interativa para a equipe de cozinha, estruturada por etapas operacionais (Montagem/Pesagem, Forno, Finalização/Expedição).  
4. **Módulo de Logística & Expedição:** Agrupamento e gestão de entregas por CEP, atribuição de rotas a motoboys e controle do fluxo dedicado de **Retirada na Loja** com chamadas sonoras/visuais.  
5. **Camada de IA Operacional (Gêmeo Digital Analítico):** Módulo de inteligência preditiva para projeção de compras e detecção de anomalias no Kardex. **Condição de Ativação:** Esta camada permanece estritamente desativada até que o estabelecimento atinja a régua objetiva de **≥ 90% de maturidade operacional** (definida por 100% das fichas técnicas cadastradas em `g`/`ml`/`un`, 14 dias consecutivos sem divergência física \> 2% no Kardex e ciclo transacional completo efetuado sem falhas de concorrência). Executa via Edge Functions consumindo APIs de baixo custo (DeepSeek / Gemini Flash) com teto financeiro mensal rígido via código.

---

## **2\. As 10 Regras de Ouro da Arquitetura (Inegociáveis)**

1. **Unidade Atômica Obrigatória (`g`, `ml`, `un`):** Todo e qualquer insumo sólido, líquido ou unitário é cadastrado, armazenado e movimentado exclusivamente em gramas (`g`), mililitros (`ml`) ou unidades fracionáveis (`un`), com precisão de tabela em `NUMERIC(12, 4)`. É expressamente proibida a utilização de unidades subjetivas ou compostas ("punhado", "colher", "pitada", "pacote", "caixa") nas tabelas de estoque e fichas técnicas.  
2. **Fonte Única da Verdade no PostgreSQL:** Nenhuma regra crítica de negócio (cálculo de CMV, margem de contribuição, fracionamento de insumos de bordas/sabores, acúmulo de fidelidade ou movimentação de estoque) reside no código da aplicação front-end. Todas as operações são executadas de forma atômica e declarativa via Database Functions (PL/pgSQL) e Triggers no PostgreSQL.  
3. **Dicionário de Dados Universal como Contrato (4 Pilares \+ ANVISA/5S):** Qualquer inclusão de insumo no sistema deve enquadrar-se obrigatoriamente em um dos 4 Pilares Universais (`SECOS`, `REFRIGERADOS_CONGELADOS`, `EMBALAGENS`, `LIMPEZA_HIGIENE`) e atender integralmente às exigências de rastreabilidade da ANVISA RDC 216 e padrões 5S.  
4. **Isolamento Carrinho × Estoque e Gatilho Único de Baixa Idempotente:** Carrinhos de compras em aberto ou abandonados não efetuam reserva nem bloqueio de insumos. A baixa definitiva no estoque físico ocorre exclusivamente na confirmação formal do pedido com idempotência garantida por `estoque_baixado_em` e controle de webhooks idempotentes na tabela `webhook_eventos`: **automaticamente via Webhook do InfinitePay** (para pagamentos Pix/Cartão confirmados) ou **mediante ação manual do operador de Caixa** (para pagamentos na entrega ou retirada).  
5. **Trava de Concorrência Pessimista Ordenada:** Toda baixa de estoque acionada por função PL/pgSQL executa a leitura dos insumos necessários através da instrução `SELECT ... FOR UPDATE`, ordenando estritamente os IDs dos insumos de forma ascendente (`ORDER BY insumo_id ASC`). Esta abordagem elimina o risco de *deadlocks* em rajadas concorrentes de pedidos e impõe a validação do saldo através da constraint `CHECK (estoque_atual >= 0)`.  
6. **Bloqueio e Reativação Reativa no Cardápio (Respeitando Status Ativo):** Quando o evento de saída reduz o `estoque_atual` de um insumo para valor menor ou igual a `estoque_minimo`, um trigger síncrono altera instantaneamente para `disponivel = false` todos os produtos do cardápio e adicionais que dependam dele. Inversamente, quando uma entrada restaura o saldo de todos os insumos de uma ficha técnica acima do nível mínimo, o trigger reverso reativa o item (`disponivel = true`) **somente se o cadastro manual do produto estiver ativo (`ativo = true`)**.  
7. **Kardex Strictly Imutável (Append-Only Protegido):** Toda alteração de saldo gera um registro auditável em `movimentacoes_estoque`. A tabela possui um trigger de segurança (`fn_bloquear_mutacao_kardex`) que impede de forma absoluta qualquer instrução `UPDATE`, `DELETE` ou `TRUNCATE` de dados históricos.  
8. **Separação Estorno × Perda Operacional Pareada (Auditoria 2%):** Cancelamentos ocorridos enquanto o status operacional for pré-preparo (`'RECEBIDO'`, `'CONFIRMADO'`, `'AGENDADO'`) efetuam o estorno dos insumos ao saldo disponível com `tipo_movimento = 'estorno'`. Cancelamentos após o início da preparação gravam dois lançamentos pareados que mantêm o saldo físico zerado na variação: `'reversao_venda_perda'` (+quantidade, neutro no estoque) e `'perda_operacional'` (-quantidade, neutro no estoque), garantindo que a soma algébrica do Kardex seja 100% equivalente ao `estoque_atual` no relatório de auditoria física.  
9. **Arquitetura Multi-Loja e Multi-Nicho Nativa:** Todas as tabelas do esquema possuem a coluna de chave estrangeira `loja_id`. A tabela de suporte `lojas` define a parametrização de ambiente e a propriedade `segmento` (ex.: pizzaria, hamburgueria, salão, barbearia), enquanto as políticas de Row Level Security (RLS) do Supabase garantem o isolamento rigoroso dos dados de cada unidade operacional.  
10. **Segurança Absoluta de Segredos e Acessos:** (a) Rotas de front-end, clientes PWA e a Camada de IA Operacional operam exclusivamente com a chave pública `anon_key` restrita por RLS. (b) Edge Functions e migrations SQL aprovadas explicitamente pelo Alfredo (executadas via Claude Code) utilizam privilégios `service_role` em ambiente seguro de servidor, sendo estritamente vetada a exposição de `service_role` ou arquivos `.env` em código de cliente ou logs.

---

## **3\. Regras de Negócio Operacionais Consolidadas**

* **Frete por Faixas de CEP e Retirada na Loja (Com Descarte de Embalagem Master):** Cada pedido armazena o `tipo_entrega` (`ENTREGA` ou `RETIRADA`). No fluxo de entrega, a taxa e o tempo estimado são validados na tabela `faixas_cep`. Na modalidade `RETIRADA`, a taxa é zerada e os insumos da ficha técnica marcados com `apenas_entrega = true` (como caixas e embalagens externas de transporte) são desconsiderados na baixa de estoque.  
* **Pagamento na Entrega/Retirada e Confirmação pelo Caixa:** Pedidos com modalidade de pagamento presencial (`PIX_ENTREGA`, `CARTAO_ENTREGA`, `DINHEIRO_ENTREGA`) são aprovados e liquidados mediante ação do operador do Caixa acionando uma Edge Function autenticada, que valida se o operador pertence à mesma loja (`loja_id`) do pedido antes de invocar a função `fn_confirmar_pagamento_caixa` (cuja execução RPC direta é restrita ao privilégio `service_role`). A função altera `status_pagamento` para `'PAGO'`, registra `ts_confirmado` e dispara atomicamente `fn_baixar_estoque_pedido`.  
* **Borda Recheada (Regra de Fracionamento e Compatibilidade):** Adicionais do tipo `BORDA` aplicam-se obrigatoriamente à pizza inteira (100% dos insumos da ficha técnica da borda são baixados, independentemente do número de sabores em `total_partes`). Quando a borda for vinculada a uma variação específica (`variacao_id` não nulo), o sistema exige estrita compatibilidade de tamanho com a variação do item do pedido.  
* **Agendamento Fora do Horário:** Pedidos efetuados fora do horário de funcionamento configurado na loja (`horario_abertura` e `horario_fechamento`) são aceitos sob o status `AGENDADO`, vinculando-se obrigatoriamente ao campo `agendado_para` igual ou superior ao valor de `primeiro_horario_agendamento` da próxima janela operacional.  
* **Programa de Fidelidade Automatizado:** Uma pizza conta para o acúmulo de pontos se qualquer um de seus sabores (`sabor_1_id`, `sabor_2_id` ou `sabor_3_id`) possuir `elegivel_fidelidade = true`. A contabilização é idempotente via controle pelo campo `fidelidade_creditada_em`, acionada por trigger ao concluir o pedido (com status de pagamento `PAGO` e status operacional `ENTREGUE` ou `RETIRADO`). A cada 10 pizzas acumuladas, a tabela `fidelidade_saldos` incrementa 1 crédito de resgate. O resgate via `fn_resgatar_fidelidade_pedido` exige que (a) `status_pagamento = 'PENDENTE'` e o pedido esteja pré-preparo (`status_operacional IN ('RECEBIDO', 'CONFIRMADO', 'AGENDADO')`); (b) o pedido possua pelo menos um item elegível com valor maior que 0.00; e (c) em caso de cancelamento, devolve o crédito de resgate ao saldo do cliente e restaura o `valor_total` original utilizando o valor retido em `desconto_fidelidade`.  
* **Feedback Pré-Moderado:** As avaliações e comentários enviados pelos clientes após a conclusão da entrega nascem no banco de dados com o estado `status = 'PENDENTE'`. Os depoimentos só são exibidos publicamente na interface do PWA após a alteração de status para `'APROVADO'` por um operador no Painel de Gestão.  
* **Limpeza, Higiene (ANVISA RDC 216\) e Rotinas 5S:** A utilização de produtos de limpeza e saneantes cadastrados no Pilar 4 (`LIMPEZA_HIGIENE`) é controlada via rotina operacional na tabela `rotinas_5s_anvisa`. A baixa no estoque ocorre por consumo direto de faxina/sanitização ou por rateio programado diário/semanal, registrando no Kardex com `tipo_movimento = 'rateio_5s'`.  
* **Estorno Financeiro no Gateway (InfinitePay):** Quando um pedido com `status_pagamento = 'PAGO'` é cancelado, ou se um webhook de pagamento aprovado for recebido após o cancelamento do pedido (com `status_operacional = 'CANCELADO'`), a Edge Function não aciona a baixa de estoque, registra o status `'ESTORNADO'` no banco de dados e dispara obrigatoriamente a chamada de estorno na API do InfinitePay para devolução imediata do valor ao cliente.

---

## **4\. Plano de Evolução em 6 Fases (Por Critério de Qualidade)**

| Fase | Denominação | Escopo Técnico e Entregáveis | Critério de Qualidade para Transição |
| :---- | :---- | :---- | :---- |
| **Fase 1** | **Alicerce & Normalização** | Criação do esquema relacional multi-loja com RLS, tabela de clientes, faixas de CEP, log de webhooks, carga do Dicionário de Dados Universal (4 Pilares) e conversão de fichas técnicas atômicas (`g`, `ml`, `un`) com chave única parcial por produto e variação. | 100% dos insumos cadastrados com unidade atômica e `fator_correcao` definido. Zero ambiguidades de nomenclatura. |
| **Fase 2** | **Motor Transacional PL/pgSQL** | Implementação das funções essenciais de banco de dados (`fn_baixar_estoque_pedido`, `fn_sync_disponibilidade_cardapio`, `fn_processar_cancelamento_pedido`), triggers de bloqueio pessimista e controle do Kardex imutável. | Teste de carga executado com sucesso: 100 requisições simultâneas sem inconsistência de saldo, sem deadlocks e zero estouro de limite negativo. |
| **Fase 3** | **Interfaces Realtime & PWA** | Desenvolvimento do Cardápio Digital PWA, Painel "Reduz Insumos", KDS e App Logística/Motoboy com sincronização via WebSockets Supabase Realtime e controle offline-first via IndexedDB para avanço de etapas. | Sincronização do KDS \< 200ms após confirmação da transação; funcionamento da leitura de cardápio sem conectividade à internet. |
| **Fase 4** | **Integração de Gateway & Catraca** | Conexão da API InfinitePay (geração de Pix 15 min, recebimento de Webhooks) e fluxo de confirmação manual pelo operador de Caixa. Teste de estresse do gatilho de baixa de estoque na confirmação financeira. | 100% dos eventos de Webhook processados de forma idempotente. Nenhuma baixa efetuada antes da liquidação financeira ou aceite do caixa. |
| **Fase 5** | **Regras de Negócio Avançadas** | Ativação do cálculo de frete por CEP/Retirada na Loja, agendamento de pedidos fora de expediente, programa de fidelidade (10 pizzas), pré-moderação de avaliações e rotinas ANVISA/5S no Kardex. | Fluxo completo validado ponta a ponta em ambiente de homologação com 50 pedidos de teste cobrindo todas as exceções operacionais. |
| **Fase 6** | **Gêmeo Digital & IA Operacional** | Deploy das Edge Functions para predição de compras, cálculo de demanda futura e detecção de desvios padrão no estoque em relação ao volume de vendas. | **Exigência Rígida:** Maturidade operacional ≥ 90% (14 dias sem divergências físicas no Kardex \> 2% e 100% da operação integrada). |

---

## **5\. Anexo Técnico Oficial — Schema Relacional Completo (PostgreSQL / Supabase)**

```
-- Habilitação das extensões UUID e GIST
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- 1. TABELA DE LOJAS (Multi-Loja / Multi-Nicho)
CREATE TABLE public.lojas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nome VARCHAR(150) NOT NULL,
    cnpj VARCHAR(14),
    segmento VARCHAR(50) NOT NULL DEFAULT 'PIZZARIA',
    cep_origem VARCHAR(8) NOT NULL,
    fuso_horario VARCHAR(50) NOT NULL DEFAULT 'America/Sao_Paulo',
    horario_abertura TIME NOT NULL,
    horario_fechamento TIME NOT NULL,
    primeiro_horario_agendamento TIME NOT NULL,
    expiracao_pix_minutos INT NOT NULL DEFAULT 15,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.1 TABELA DE CLIENTES (Com vínculo auth.users)
CREATE TABLE public.clientes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    nome VARCHAR(150) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    cep_padrao VARCHAR(8),
    endereco_padrao JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unq_cliente_loja_telefone UNIQUE (loja_id, telefone)
);

-- 1.2 TABELA DE FAIXAS DE CEP E FRETES (Com prevenção de sobreposição via GiST)
CREATE TABLE public.faixas_cep (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    cep_inicio VARCHAR(8) NOT NULL,
    cep_fim VARCHAR(8) NOT NULL,
    bairro_regiao VARCHAR(100),
    taxa_entrega NUMERIC(10, 2) NOT NULL CHECK (taxa_entrega >= 0),
    tempo_estimado_min INT NOT NULL DEFAULT 40,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_faixa_cep_valida CHECK (cep_inicio ~ '^[0-9]{8}$' AND cep_fim ~ '^[0-9]{8}$' AND cep_inicio <= cep_fim),
    CONSTRAINT exc_faixas_cep_sobrepostas EXCLUDE USING gist (loja_id WITH =, int4range(cep_inicio::int, cep_fim::int, '[]') WITH &&)
);

-- 2. TABELA DE INSUMOS (Dicionário Universal 4 Pilares)
CREATE TABLE public.insumos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    nome VARCHAR(150) NOT NULL,
    pilar VARCHAR(50) NOT NULL CHECK (pilar IN ('SECOS', 'REFRIGERADOS_CONGELADOS', 'EMBALAGENS', 'LIMPEZA_HIGIENE')),
    unidade_atomica VARCHAR(5) NOT NULL CHECK (unidade_atomica IN ('g', 'ml', 'un')),
    estoque_atual NUMERIC(12, 4) NOT NULL DEFAULT 0.0000 CHECK (estoque_atual >= 0),
    estoque_minimo NUMERIC(12, 4) NOT NULL DEFAULT 0.0000 CHECK (estoque_minimo >= 0),
    custo_unitario_medio NUMERIC(12, 4) NOT NULL DEFAULT 0.0000 CHECK (custo_unitario_medio >= 0),
    fator_correcao NUMERIC(6, 4) NOT NULL DEFAULT 1.0000 CHECK (fator_correcao >= 1.0000),
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TABELA DE PRODUTOS DO CARDÁPIO
CREATE TABLE public.produtos_cardapio (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    nome VARCHAR(150) NOT NULL,
    categoria VARCHAR(50) NOT NULL,
    permite_fracionamento BOOLEAN NOT NULL DEFAULT true,
    disponivel BOOLEAN NOT NULL DEFAULT true,
    ativo BOOLEAN NOT NULL DEFAULT true,
    elegivel_fidelidade BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. TABELA DE VARIAÇÕES DE PRODUTOS (Tamanhos e Preços)
CREATE TABLE public.produto_variacoes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    produto_id UUID NOT NULL REFERENCES public.produtos_cardapio(id) ON DELETE CASCADE,
    tamanho VARCHAR(20) NOT NULL CHECK (tamanho IN ('BROTO', 'MEDIA', 'GRANDE', 'GIGANTE', 'UNICO')),
    preco_venda NUMERIC(10, 2) NOT NULL CHECK (preco_venda >= 0),
    preco_terco NUMERIC(10, 2) CHECK (preco_terco >= 0),
    disponivel BOOLEAN NOT NULL DEFAULT true,
    ativo BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TABELA DE FICHAS TÉCNICAS (Com suporte a apenas_entrega e chave única parcial)
CREATE TABLE public.fichas_tecnicas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    produto_id UUID NOT NULL REFERENCES public.produtos_cardapio(id) ON DELETE CASCADE,
    variacao_id UUID REFERENCES public.produto_variacoes(id) ON DELETE CASCADE,
    insumo_id UUID NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
    quantidade_atomica NUMERIC(12, 4) NOT NULL CHECK (quantidade_atomica > 0),
    apenas_entrega BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_ficha_produto_variacao_insumo ON public.fichas_tecnicas (produto_id, COALESCE(variacao_id, '00000000-0000-0000-0000-000000000000'::uuid), insumo_id);

-- 6. TABELA DE ADICIONAIS E BORDAS
CREATE TABLE public.adicionais_bordas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    variacao_id UUID REFERENCES public.produto_variacoes(id) ON DELETE CASCADE,
    nome VARCHAR(100) NOT NULL,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('BORDA', 'ADICIONAL')),
    preco_adicional NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (preco_adicional >= 0),
    disponivel BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.adicionais_bordas_insumos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    adicional_borda_id UUID NOT NULL REFERENCES public.adicionais_bordas(id) ON DELETE CASCADE,
    insumo_id UUID NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
    quantidade_atomica NUMERIC(12, 4) NOT NULL CHECK (quantidade_atomica > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. FORNECEDORES E NOTAS DE ENTRADA (Com Lote e Validade ANVISA)
CREATE TABLE public.fornecedores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    razao_social VARCHAR(150) NOT NULL,
    cnpj VARCHAR(14) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.notas_entrada (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    fornecedor_id UUID NOT NULL REFERENCES public.fornecedores(id) ON DELETE RESTRICT,
    numero_nota VARCHAR(50) NOT NULL,
    valor_total NUMERIC(10, 2) NOT NULL CHECK (valor_total >= 0),
    data_emissao TIMESTAMPTZ NOT NULL,
    processada_em TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.notas_entrada_itens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    nota_entrada_id UUID NOT NULL REFERENCES public.notas_entrada(id) ON DELETE CASCADE,
    insumo_id UUID NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
    quantidade_comprada_embalagem NUMERIC(10, 2) NOT NULL CHECK (quantidade_comprada_embalagem > 0),
    fator_conversao_para_atomico NUMERIC(12, 4) NOT NULL CHECK (fator_conversao_para_atomico > 0),
    quantidade_total_atomica NUMERIC(12, 4) GENERATED ALWAYS AS (quantidade_comprada_embalagem * fator_conversao_para_atomico) STORED,
    custo_total_item NUMERIC(10, 2) NOT NULL CHECK (custo_total_item >= 0),
    lote VARCHAR(60),
    data_validade DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. TABELA DE PEDIDOS (Com idempotência, FK de Clientes, desconto_fidelidade e Timestamps completos)
CREATE TABLE public.pedidos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    cliente_id UUID NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
    tipo_entrega VARCHAR(20) NOT NULL CHECK (tipo_entrega IN ('ENTREGA', 'RETIRADA')),
    cep_entrega VARCHAR(8),
    endereco_json JSONB,
    taxa_entrega NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (taxa_entrega >= 0),
    metodo_pagamento VARCHAR(30) NOT NULL CHECK (metodo_pagamento IN ('PIX_ONLINE', 'CARTAO_ONLINE', 'PIX_ENTREGA', 'CARTAO_ENTREGA', 'DINHEIRO_ENTREGA')),
    status_pagamento VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status_pagamento IN ('PENDENTE', 'PAGO', 'EXPIRADO', 'CANCELADO', 'ESTORNADO')),
    status_operacional VARCHAR(30) NOT NULL DEFAULT 'RECEBIDO' CHECK (status_operacional IN ('RECEBIDO', 'CONFIRMADO', 'AGENDADO', 'EM_PREPARO', 'NO_FORNO', 'PRONTO_EXPEDICAO', 'EM_ROTA', 'ENTREGUE', 'RETIRADO', 'CANCELADO')),
    agendado_para TIMESTAMPTZ,
    infinitepay_tx_id VARCHAR(100),
    estoque_baixado_em TIMESTAMPTZ,
    fidelidade_creditada_em TIMESTAMPTZ,
    credito_fidelidade_usado BOOLEAN NOT NULL DEFAULT false,
    desconto_fidelidade NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (desconto_fidelidade >= 0),
    motivo_cancelamento TEXT,
    valor_total NUMERIC(10, 2) NOT NULL CHECK (valor_total >= 0),
    custo_total_cmv NUMERIC(12, 4) DEFAULT 0.0000,
    ts_recebido TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ts_confirmado TIMESTAMPTZ,
    ts_agendado TIMESTAMPTZ,
    ts_em_preparo TIMESTAMPTZ,
    ts_no_forno TIMESTAMPTZ,
    ts_pronto TIMESTAMPTZ,
    ts_em_rota TIMESTAMPTZ,
    ts_entregue TIMESTAMPTZ,
    ts_retirado TIMESTAMPTZ,
    ts_cancelado TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX unq_pedidos_infinitepay_tx ON public.pedidos (loja_id, infinitepay_tx_id) WHERE infinitepay_tx_id IS NOT NULL;

-- 8.1 TABELA DE AUDITORIA E LOG DE WEBHOOKS
CREATE TABLE public.webhook_eventos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    provedor VARCHAR(30) NOT NULL,
    evento_id VARCHAR(150) NOT NULL,
    pedido_id UUID REFERENCES public.pedidos(id) ON DELETE SET NULL,
    payload JSONB NOT NULL,
    processado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unq_webhook_evento UNIQUE (evento_id)
);

-- 9. TABELA DE ITENS DO PEDIDO (Modelo de total_partes exato)
CREATE TABLE public.itens_pedido (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
    variacao_id UUID NOT NULL REFERENCES public.produto_variacoes(id) ON DELETE RESTRICT,
    total_partes INT NOT NULL CHECK (total_partes IN (1, 2, 3)),
    sabor_1_id UUID NOT NULL REFERENCES public.produtos_cardapio(id) ON DELETE RESTRICT,
    sabor_2_id UUID REFERENCES public.produtos_cardapio(id) ON DELETE RESTRICT,
    sabor_3_id UUID REFERENCES public.produtos_cardapio(id) ON DELETE RESTRICT,
    quantidade INT NOT NULL CHECK (quantidade > 0),
    preco_unitario NUMERIC(10, 2) NOT NULL CHECK (preco_unitario >= 0),
    custo_historico_calculado NUMERIC(12, 4) DEFAULT 0.0000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_qtd_sabores_match_partes CHECK (
        (total_partes = 1 AND sabor_2_id IS NULL AND sabor_3_id IS NULL) OR
        (total_partes = 2 AND sabor_2_id IS NOT NULL AND sabor_3_id IS NULL) OR
        (total_partes = 3 AND sabor_2_id IS NOT NULL AND sabor_3_id IS NOT NULL)
    )
);

-- 10. TABELA DE ADICIONAIS E BORDAS SELECIONADOS NO ITEM
CREATE TABLE public.pedido_item_adicionais (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    item_pedido_id UUID NOT NULL REFERENCES public.itens_pedido(id) ON DELETE CASCADE,
    adicional_borda_id UUID NOT NULL REFERENCES public.adicionais_bordas(id) ON DELETE RESTRICT,
    partes_aplicadas INT NOT NULL DEFAULT 1 CHECK (partes_aplicadas BETWEEN 1 AND 3),
    quantidade INT NOT NULL DEFAULT 1 CHECK (quantidade > 0),
    preco_cobrado NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (preco_cobrado >= 0),
    custo_historico_calculado NUMERIC(12, 4) DEFAULT 0.0000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- TRIGGER DE VALIDAÇÃO DE BORDAS E ADICIONAIS
CREATE OR REPLACE FUNCTION public.fn_validar_adicional_item()
RETURNS TRIGGER AS $$
DECLARE
    v_item RECORD;
    v_adicional RECORD;
BEGIN
    SELECT total_partes, variacao_id INTO v_item FROM public.itens_pedido WHERE id = NEW.item_pedido_id;
    SELECT tipo, variacao_id INTO v_adicional FROM public.adicionais_bordas WHERE id = NEW.adicional_borda_id;

    IF NEW.partes_aplicadas > v_item.total_partes THEN
        RAISE EXCEPTION 'partes_aplicadas (%) não pode exceder total_partes (%) do item.', NEW.partes_aplicadas, v_item.total_partes;
    END IF;

    IF v_adicional.tipo = 'BORDA' THEN
        NEW.partes_aplicadas := v_item.total_partes;
    END IF;

    IF v_adicional.variacao_id IS NOT NULL AND v_adicional.variacao_id <> v_item.variacao_id THEN
        RAISE EXCEPTION 'A variação da borda/adicional (%) é incompatível com a variação do item (%).', v_adicional.variacao_id, v_item.variacao_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_validar_adicional_item
BEFORE INSERT OR UPDATE ON public.pedido_item_adicionais
FOR EACH ROW EXECUTE FUNCTION public.fn_validar_adicional_item();

-- TRIGGERS DE INTEGRIDADE MULTI-LOJA FILHO X PAI
CREATE OR REPLACE FUNCTION public.fn_validar_loja_filho_pai()
RETURNS TRIGGER AS $$
DECLARE
    v_pai_loja_id UUID;
BEGIN
    IF TG_TABLE_NAME = 'itens_pedido' THEN
        SELECT loja_id INTO v_pai_loja_id FROM public.pedidos WHERE id = NEW.pedido_id;
    ELSIF TG_TABLE_NAME = 'pedido_item_adicionais' THEN
        SELECT loja_id INTO v_pai_loja_id FROM public.itens_pedido WHERE id = NEW.item_pedido_id;
    ELSIF TG_TABLE_NAME = 'notas_entrada_itens' THEN
        SELECT loja_id INTO v_pai_loja_id FROM public.notas_entrada WHERE id = NEW.nota_entrada_id;
    ELSIF TG_TABLE_NAME = 'adicionais_bordas_insumos' THEN
        SELECT loja_id INTO v_pai_loja_id FROM public.adicionais_bordas WHERE id = NEW.adicional_borda_id;
    END IF;

    IF NEW.loja_id <> v_pai_loja_id THEN
        RAISE EXCEPTION 'Inconsistência multi-loja: loja_id do registro filho (%) divergue do pai (%).', NEW.loja_id, v_pai_loja_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_validar_loja_itens_pedido BEFORE INSERT OR UPDATE ON public.itens_pedido FOR EACH ROW EXECUTE FUNCTION public.fn_validar_loja_filho_pai();
CREATE TRIGGER trg_validar_loja_pedido_item_adicionais BEFORE INSERT OR UPDATE ON public.pedido_item_adicionais FOR EACH ROW EXECUTE FUNCTION public.fn_validar_loja_filho_pai();
CREATE TRIGGER trg_validar_loja_notas_entrada_itens BEFORE INSERT OR UPDATE ON public.notas_entrada_itens FOR EACH ROW EXECUTE FUNCTION public.fn_validar_loja_filho_pai();
CREATE TRIGGER trg_validar_loja_adicionais_bordas_insumos BEFORE INSERT OR UPDATE ON public.adicionais_bordas_insumos FOR EACH ROW EXECUTE FUNCTION public.fn_validar_loja_filho_pai();

-- 11. TABELA DE MOVIMENTAÇÕES DE ESTOQUE (Kardex Strictly Imutável com FK RESTRICT)
CREATE TABLE public.movimentacoes_estoque (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE RESTRICT,
    insumo_id UUID NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
    pedido_id UUID REFERENCES public.pedidos(id) ON DELETE RESTRICT,
    nota_entrada_id UUID REFERENCES public.notas_entrada(id) ON DELETE RESTRICT,
    tipo_movimento VARCHAR(30) NOT NULL CHECK (tipo_movimento IN ('entrada_nf', 'saida_venda', 'estorno', 'reversao_venda_perda', 'perda_operacional', 'ajuste_inventario', 'rateio_5s')),
    quantidade NUMERIC(12, 4) NOT NULL,
    saldo_anterior NUMERIC(12, 4) NOT NULL,
    saldo_posterior NUMERIC(12, 4) NOT NULL,
    custo_unitario_momento NUMERIC(12, 4) NOT NULL CHECK (custo_unitario_momento >= 0),
    observacao TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. TABELAS DE FIDELIDADE, AVALIAÇÕES E ROTINAS 5S / ANVISA
CREATE TABLE public.fidelidade_saldos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    cliente_id UUID NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
    pizzas_acumuladas INT NOT NULL DEFAULT 0 CHECK (pizzas_acumuladas >= 0),
    creditos_resgate INT NOT NULL DEFAULT 0 CHECK (creditos_resgate >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unq_cliente_loja UNIQUE (loja_id, cliente_id)
);

CREATE TABLE public.avaliacoes_clientes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
    cliente_id UUID NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
    nota INT NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'APROVADO', 'REJEITADO')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.rotinas_5s_anvisa (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loja_id UUID NOT NULL REFERENCES public.lojas(id) ON DELETE CASCADE,
    insumo_id UUID NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
    quantidade_utilizada NUMERIC(12, 4) NOT NULL CHECK (quantidade_utilizada > 0),
    responsavel_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    descricao_rotina TEXT NOT NULL,
    senso_5s VARCHAR(20),
    item_checklist VARCHAR(150),
    conforme BOOLEAN NOT NULL DEFAULT true,
    processada_em TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- TRIGGERS DE BLINDAGEM DE COLUNAS SENSÍVEIS (INSERT E UPDATE)
CREATE OR REPLACE FUNCTION public.fn_proteger_insert_sistema()
RETURNS TRIGGER AS $$
BEGIN
    IF current_setting('app.bypass_column_guard', true) = 'on' OR current_setting('role', true) = 'service_role' THEN
        RETURN NEW;
    END IF;
    IF TG_TABLE_NAME = 'pedidos' THEN
        NEW.status_pagamento := 'PENDENTE';
        NEW.status_operacional := 'RECEBIDO';
        NEW.estoque_baixado_em := NULL;
        NEW.fidelidade_creditada_em := NULL;
        NEW.credito_fidelidade_usado := false;
        NEW.desconto_fidelidade := 0.00;
        NEW.custo_total_cmv := 0.0000;
        NEW.ts_recebido := NOW();
        NEW.ts_confirmado := NULL;
        IF NEW.status_operacional = 'AGENDADO' THEN
            NEW.ts_agendado := COALESCE(NEW.ts_agendado, NOW());
        ELSE
            NEW.ts_agendado := NULL;
        END IF;
        NEW.ts_em_preparo := NULL;
        NEW.ts_no_forno := NULL;
        NEW.ts_pronto := NULL;
        NEW.ts_em_rota := NULL;
        NEW.ts_entregue := NULL;
        NEW.ts_retirado := NULL;
        NEW.ts_cancelado := NULL;
    ELSIF TG_TABLE_NAME = 'insumos' THEN
        NEW.estoque_atual := 0.0000;
        NEW.custo_unitario_medio := 0.0000;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_01_proteger_insert_pedidos BEFORE INSERT ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.fn_proteger_insert_sistema();
CREATE TRIGGER trg_proteger_insert_insumos BEFORE INSERT ON public.insumos FOR EACH ROW EXECUTE FUNCTION public.fn_proteger_insert_sistema();

CREATE OR REPLACE FUNCTION public.fn_proteger_colunas_sistema()
RETURNS TRIGGER AS $$
DECLARE
    v_pos_old INT;
    v_pos_new INT;
BEGIN
    IF current_setting('app.bypass_column_guard', true) = 'on' OR current_setting('role', true) = 'service_role' THEN
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'pedidos' THEN
        IF OLD.status_operacional = 'CANCELADO' AND NEW.status_operacional IS DISTINCT FROM OLD.status_operacional THEN
            RAISE EXCEPTION 'Pedido cancelado não pode ter seu status alterado.';
        END IF;
        IF NEW.status_operacional IS DISTINCT FROM OLD.status_operacional AND NEW.status_operacional <> 'CANCELADO' THEN
            v_pos_old := CASE OLD.status_operacional WHEN 'RECEBIDO' THEN 1 WHEN 'AGENDADO' THEN 1 WHEN 'CONFIRMADO' THEN 2 WHEN 'EM_PREPARO' THEN 3 WHEN 'NO_FORNO' THEN 4 WHEN 'PRONTO_EXPEDICAO' THEN 5 WHEN 'EM_ROTA' THEN 6 WHEN 'ENTREGUE' THEN 7 WHEN 'RETIRADO' THEN 7 ELSE 0 END;
            v_pos_new := CASE NEW.status_operacional WHEN 'RECEBIDO' THEN 1 WHEN 'AGENDADO' THEN 1 WHEN 'CONFIRMADO' THEN 2 WHEN 'EM_PREPARO' THEN 3 WHEN 'NO_FORNO' THEN 4 WHEN 'PRONTO_EXPEDICAO' THEN 5 WHEN 'EM_ROTA' THEN 6 WHEN 'ENTREGUE' THEN 7 WHEN 'RETIRADO' THEN 7 ELSE 0 END;
            IF v_pos_new < v_pos_old THEN
                RAISE EXCEPTION 'Não é permitido retroceder o status operacional de % para %.', OLD.status_operacional, NEW.status_operacional;
            END IF;
        END IF;
        IF NEW.status_pagamento IS DISTINCT FROM OLD.status_pagamento THEN
            RAISE EXCEPTION 'Alteração direta de status_pagamento é proibida. Utilize os fluxos transacionais do gateway/caixa.';
        END IF;
        IF NEW.status_operacional = 'CANCELADO' AND OLD.status_operacional <> 'CANCELADO' THEN
            RAISE EXCEPTION 'Cancelamento direto via UPDATE é proibido. Utilize fn_processar_cancelamento_pedido.';
        END IF;
        IF NEW.estoque_baixado_em IS DISTINCT FROM OLD.estoque_baixado_em OR
           NEW.fidelidade_creditada_em IS DISTINCT FROM OLD.fidelidade_creditada_em OR
           NEW.credito_fidelidade_usado IS DISTINCT FROM OLD.credito_fidelidade_usado OR
           NEW.desconto_fidelidade IS DISTINCT FROM OLD.desconto_fidelidade OR
           NEW.custo_total_cmv IS DISTINCT FROM OLD.custo_total_cmv OR
           NEW.valor_total IS DISTINCT FROM OLD.valor_total OR
           NEW.ts_recebido IS DISTINCT FROM OLD.ts_recebido OR
           NEW.ts_confirmado IS DISTINCT FROM OLD.ts_confirmado OR
           NEW.ts_agendado IS DISTINCT FROM OLD.ts_agendado OR
           NEW.ts_em_preparo IS DISTINCT FROM OLD.ts_em_preparo OR
           NEW.ts_no_forno IS DISTINCT FROM OLD.ts_no_forno OR
           NEW.ts_pronto IS DISTINCT FROM OLD.ts_pronto OR
           NEW.ts_em_rota IS DISTINCT FROM OLD.ts_em_rota OR
           NEW.ts_entregue IS DISTINCT FROM OLD.ts_entregue OR
           NEW.ts_retirado IS DISTINCT FROM OLD.ts_retirado OR
           NEW.ts_cancelado IS DISTINCT FROM OLD.ts_cancelado THEN
            RAISE EXCEPTION 'Alteração de colunas do sistema em pedidos é estritamente restrita a funções PL/pgSQL autorizadas.';
        END IF;
        IF NEW.status_operacional IN ('CONFIRMADO', 'EM_PREPARO', 'NO_FORNO', 'PRONTO_EXPEDICAO', 'EM_ROTA', 'ENTREGUE', 'RETIRADO') THEN
            IF OLD.status_pagamento <> 'PAGO' AND OLD.estoque_baixado_em IS NULL THEN
                RAISE EXCEPTION 'Não é possível avançar o status operacional sem pagamento liquidado ou baixa prévia de estoque.';
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'insumos' THEN
        IF NEW.estoque_atual IS DISTINCT FROM OLD.estoque_atual OR NEW.custo_unitario_medio IS DISTINCT FROM OLD.custo_unitario_medio THEN
            RAISE EXCEPTION 'Alteração direta de estoque_atual ou custo_unitario_medio é proibida. Utilize as funções do sistema.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_01_proteger_colunas_pedidos BEFORE UPDATE ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.fn_proteger_colunas_sistema();
CREATE TRIGGER trg_proteger_colunas_insumos BEFORE UPDATE ON public.insumos FOR EACH ROW EXECUTE FUNCTION public.fn_proteger_colunas_sistema();

-- TRIGGER AUTOMÁTICO DE PREENCHIMENTO DE TIMESTAMPS POR ETAPA
CREATE OR REPLACE FUNCTION public.fn_preencher_timestamps_etapa()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status_operacional = 'RECEBIDO' THEN
        NEW.ts_recebido := COALESCE(NEW.ts_recebido, NOW());
    ELSIF NEW.status_operacional = 'AGENDADO' THEN
        NEW.ts_agendado := COALESCE(NEW.ts_agendado, NOW());
    ELSIF NEW.status_operacional = 'CONFIRMADO' THEN
        NEW.ts_confirmado := COALESCE(NEW.ts_confirmado, NOW());
    ELSIF NEW.status_operacional = 'EM_PREPARO' THEN
        NEW.ts_em_preparo := COALESCE(NEW.ts_em_preparo, NOW());
    ELSIF NEW.status_operacional = 'NO_FORNO' THEN
        NEW.ts_no_forno := COALESCE(NEW.ts_no_forno, NOW());
    ELSIF NEW.status_operacional = 'PRONTO_EXPEDICAO' THEN
        NEW.ts_pronto := COALESCE(NEW.ts_pronto, NOW());
    ELSIF NEW.status_operacional = 'EM_ROTA' THEN
        NEW.ts_em_rota := COALESCE(NEW.ts_em_rota, NOW());
    ELSIF NEW.status_operacional = 'ENTREGUE' THEN
        NEW.ts_entregue := COALESCE(NEW.ts_entregue, NOW());
    ELSIF NEW.status_operacional = 'RETIRADO' THEN
        NEW.ts_retirado := COALESCE(NEW.ts_retirado, NOW());
    ELSIF NEW.status_operacional = 'CANCELADO' THEN
        NEW.ts_cancelado := COALESCE(NEW.ts_cancelado, NOW());
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_02_preencher_timestamps_insert_pedidos BEFORE INSERT ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.fn_preencher_timestamps_etapa();
CREATE TRIGGER trg_02_preencher_timestamps_pedidos BEFORE UPDATE OF status_operacional ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.fn_preencher_timestamps_etapa();

-- 13. POLÍTICAS RLS PADRÃO E BLINDAGEM DO KARDEX
CREATE OR REPLACE FUNCTION public.fn_bloquear_mutacao_kardex()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'A tabela Kardex (movimentacoes_estoque) é estritamente imutável (append-only). Mutação proibida.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_bloquear_mutacao_kardex
BEFORE UPDATE OR DELETE ON public.movimentacoes_estoque
FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_kardex();

CREATE TRIGGER trg_bloquear_truncate_kardex
BEFORE TRUNCATE ON public.movimentacoes_estoque
FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_kardex();

-- Habilitação do Row Level Security em todas as tabelas
ALTER TABLE public.lojas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faixas_cep ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produtos_cardapio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produto_variacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fichas_tecnicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adicionais_bordas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adicionais_bordas_insumos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notas_entrada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notas_entrada_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itens_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_item_adicionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimentacoes_estoque ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fidelidade_saldos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avaliacoes_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rotinas_5s_anvisa ENABLE ROW LEVEL SECURITY;

-- Políticas de Leitura Pública / Anônima (PWA)
CREATE POLICY rls_lojas_public_select ON public.lojas FOR SELECT TO anon, authenticated USING (ativo = true);
CREATE POLICY rls_produtos_cardapio_public_select ON public.produtos_cardapio FOR SELECT TO anon, authenticated USING (ativo = true);
CREATE POLICY rls_produto_variacoes_public_select ON public.produto_variacoes FOR SELECT TO anon, authenticated USING (ativo = true);
CREATE POLICY rls_adicionais_bordas_public_select ON public.adicionais_bordas FOR SELECT TO anon, authenticated USING (disponivel = true);
CREATE POLICY rls_faixas_cep_public_select ON public.faixas_cep FOR SELECT TO anon, authenticated USING (ativo = true);
CREATE POLICY rls_avaliacoes_clientes_public_select ON public.avaliacoes_clientes FOR SELECT TO anon, authenticated USING (status = 'APROVADO');

-- Políticas para o Cliente Autenticado no PWA (auth.uid())
CREATE POLICY rls_clientes_user_select ON public.clientes FOR SELECT TO authenticated USING (auth_user_id = auth.uid());
CREATE POLICY rls_pedidos_user_select ON public.pedidos FOR SELECT TO authenticated USING (cliente_id IN (SELECT id FROM public.clientes WHERE auth_user_id = auth.uid()));
CREATE POLICY rls_itens_pedido_user_select ON public.itens_pedido FOR SELECT TO authenticated USING (pedido_id IN (SELECT id FROM public.pedidos WHERE cliente_id IN (SELECT id FROM public.clientes WHERE auth_user_id = auth.uid())));
CREATE POLICY rls_fidelidade_saldos_user_select ON public.fidelidade_saldos FOR SELECT TO authenticated USING (cliente_id IN (SELECT id FROM public.clientes WHERE auth_user_id = auth.uid()));

-- Políticas de Gestão Interna via app_metadata->>'loja_id'
CREATE POLICY rls_lojas_staff ON public.lojas FOR ALL TO authenticated USING (id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_clientes_staff ON public.clientes FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_faixas_cep_staff ON public.faixas_cep FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_insumos_staff ON public.insumos FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_produtos_cardapio_staff ON public.produtos_cardapio FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_produto_variacoes_staff ON public.produto_variacoes FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_fichas_tecnicas_staff ON public.fichas_tecnicas FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_adicionais_bordas_staff ON public.adicionais_bordas FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_adicionais_bordas_insumos_staff ON public.adicionais_bordas_insumos FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_fornecedores_staff ON public.fornecedores FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_notas_entrada_staff ON public.notas_entrada FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_notas_entrada_itens_staff ON public.notas_entrada_itens FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_pedidos_staff ON public.pedidos FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_webhook_eventos_staff ON public.webhook_eventos FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_itens_pedido_staff ON public.itens_pedido FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_pedido_item_adicionais_staff ON public.pedido_item_adicionais FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_movimentacoes_estoque_staff_select ON public.movimentacoes_estoque FOR SELECT TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_fidelidade_saldos_staff_select ON public.fidelidade_saldos FOR SELECT TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_avaliacoes_clientes_staff ON public.avaliacoes_clientes FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
CREATE POLICY rls_rotinas_5s_anvisa_staff ON public.rotinas_5s_anvisa FOR ALL TO authenticated USING (loja_id = (auth.jwt() -> 'app_metadata' ->> 'loja_id')::uuid);
```

---

## **6\. Anexo Técnico Oficial — Funções PL/pgSQL e Triggers Corrigidos (Prontos para Migration)**

### **6.1 Correção dos Bugs Históricos da Versão 1.0**

1. **Gatilho Único Idempotente e Trava em Rajada:** Corrigido com a trava do registro do pedido via `SELECT ... FOR UPDATE` no início da função, verificação de `estoque_baixado_em IS NOT NULL` com retorno imediato, e trava ordenada por `insumo_id ASC` na baixa.  
2. **Auditoria de 2% no Kardex — Pareamento Neutro no Saldo Físico:** Corrigido na função de cancelamento pós-preparo gravando dois lançamentos pareados em Kardex: `'reversao_venda_perda'` (+quantidade) e `'perda_operacional'` (-quantidade). Ambos possuem `saldo_anterior = saldo_posterior = estoque_atual`, zerando a variação do estoque físico e mantendo a soma do Kardex idêntica ao saldo real.  
3. **Resgate e Acúmulo Idempotente de Fidelidade:** Corrigido com controle estrito via `fidelidade_creditada_em` na função de crédito de fidelidade e devolução automática de créditos resgatados em cancelamentos do pedido.  
4. **Dedução Única — Prioridade da Variação sobre Ficha Geral:** Corrigido com a cláusula `DISTINCT ON (ip.id, ft.insumo_id)` e ordenação por `CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END`, garantindo que a ficha específica sobrescreva a geral sem somar em duplicidade.  
5. **Perda Operacional sem Registro de Insumos Pós-Forno:** Corrigido em `fn_processar_cancelamento_pedido` calculando e registrando em `movimentacoes_estoque` a quantidade atômica exata consumida sob o tipo `'perda_operacional'`, mantendo o saldo físico deduzido.

---

### **6.2 Função Transacional Idempotente de Baixa de Estoque e Cálculo de CMV**

```
-- 6.2 FUNÇÃO TRANSACIONAL IDEMPOTENTE DE BAIXA DE ESTOQUE E CÁLCULO DE CMV
CREATE OR REPLACE FUNCTION public.fn_baixar_estoque_pedido(p_pedido_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_status_pagamento VARCHAR(20);
    v_status_operacional VARCHAR(30);
    v_metodo_pagamento VARCHAR(30);
    v_estoque_baixado_em TIMESTAMPTZ;
    v_tipo_entrega VARCHAR(20);
    v_insumo_rec RECORD;
    v_item_rec RECORD;
    v_cmv_acumulado_pedido NUMERIC(12, 4) := 0.0000;
    v_cmv_item NUMERIC(12, 4);
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    -- 1. Trava do pedido e validação rígida de idempotência
    SELECT loja_id, status_pagamento, status_operacional, metodo_pagamento, estoque_baixado_em, tipo_entrega
    INTO v_loja_id, v_status_pagamento, v_status_operacional, v_metodo_pagamento, v_estoque_baixado_em, v_tipo_entrega
    FROM public.pedidos 
    WHERE id = p_pedido_id FOR UPDATE;

    IF v_loja_id IS NULL THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Pedido % não encontrado.', p_pedido_id;
    END IF;

    IF v_estoque_baixado_em IS NOT NULL THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RETURN;
    END IF;

    IF v_status_operacional = 'CANCELADO' THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Pedido % está cancelado. Baixa de estoque abortada.', p_pedido_id;
    END IF;

    IF v_metodo_pagamento IN ('PIX_ONLINE', 'CARTAO_ONLINE') AND v_status_pagamento <> 'PAGO' THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Pagamento online ainda não liquidado para pedido %.', p_pedido_id;
    END IF;

    IF EXISTS (SELECT 1 FROM public.movimentacoes_estoque WHERE pedido_id = p_pedido_id AND tipo_movimento = 'saida_venda') THEN
        UPDATE public.pedidos SET estoque_baixado_em = NOW() WHERE id = p_pedido_id;
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RETURN;
    END IF;

    -- 2. Consolidação da necessidade de insumos via CTE com suporte a total_partes, bordas 100% e descarte de apenas_entrega
    DROP TABLE IF EXISTS pg_temp.tmp_insumos_necessarios;
    CREATE TEMP TABLE tmp_insumos_necessarios ON COMMIT DROP AS
    WITH insumos_desmembrados AS (
        -- Sabor 1
        (SELECT DISTINCT ON (ip.id, ft.insumo_id)
            ft.insumo_id,
            (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.fator_correcao AS qtd_calc
        FROM public.itens_pedido ip
        JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_1_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
        JOIN public.insumos i ON i.id = ft.insumo_id
        WHERE ip.pedido_id = p_pedido_id AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
        ORDER BY ip.id, ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)

        UNION ALL

        -- Sabor 2
        (SELECT DISTINCT ON (ip.id, ft.insumo_id)
            ft.insumo_id,
            (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.fator_correcao AS qtd_calc
        FROM public.itens_pedido ip
        JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_2_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
        JOIN public.insumos i ON i.id = ft.insumo_id
        WHERE ip.pedido_id = p_pedido_id AND ip.sabor_2_id IS NOT NULL AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
        ORDER BY ip.id, ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)

        UNION ALL

        -- Sabor 3
        (SELECT DISTINCT ON (ip.id, ft.insumo_id)
            ft.insumo_id,
            (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.fator_correcao AS qtd_calc
        FROM public.itens_pedido ip
        JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_3_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
        JOIN public.insumos i ON i.id = ft.insumo_id
        WHERE ip.pedido_id = p_pedido_id AND ip.sabor_3_id IS NOT NULL AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
        ORDER BY ip.id, ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)
    ),
    insumos_adicionais AS (
        -- Adicionais / Bordas (Borda aplica 1.0 pizza inteira, Adicional aplica fração)
        SELECT 
            abi.insumo_id,
            SUM(abi.quantidade_atomica * (CASE WHEN ab.tipo = 'BORDA' THEN 1.0 ELSE (pia.partes_aplicadas::numeric / ip.total_partes::numeric) END) * pia.quantidade * ip.quantidade * i.fator_correcao) AS qtd_calc
        FROM public.pedido_item_adicionais pia
        JOIN public.itens_pedido ip ON ip.id = pia.item_pedido_id
        JOIN public.adicionais_bordas ab ON ab.id = pia.adicional_borda_id
        JOIN public.adicionais_bordas_insumos abi ON abi.adicional_borda_id = ab.id
        JOIN public.insumos i ON i.id = abi.insumo_id
        WHERE ip.pedido_id = p_pedido_id
        GROUP BY abi.insumo_id
    )
    SELECT insumo_id, SUM(qtd_calc) AS quantidade_total
    FROM (SELECT * FROM insumos_desmembrados UNION ALL SELECT * FROM insumos_adicionais) c
    GROUP BY insumo_id;

    -- 3. Trava ordenada por insumo_id ASC e dedução de estoque
    FOR v_insumo_rec IN 
        SELECT i.id AS insumo_id, i.estoque_atual, i.custo_unitario_medio, tmp.quantidade_total
        FROM public.insumos i
        JOIN tmp_insumos_necessarios tmp ON tmp.insumo_id = i.id
        ORDER BY i.id ASC FOR UPDATE
    LOOP
        IF v_insumo_rec.estoque_atual < v_insumo_rec.quantidade_total THEN
            PERFORM set_config('app.bypass_column_guard', 'off', true);
            RAISE EXCEPTION 'Estoque insuficiente para insumo %. Disponível: %, Necessário: %', 
                v_insumo_rec.insumo_id, v_insumo_rec.estoque_atual, v_insumo_rec.quantidade_total;
        END IF;

        UPDATE public.insumos
        SET estoque_atual = estoque_atual - v_insumo_rec.quantidade_total
        WHERE id = v_insumo_rec.insumo_id;

        INSERT INTO public.movimentacoes_estoque (
            loja_id, insumo_id, pedido_id, tipo_movimento, quantidade, 
            saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
        ) VALUES (
            v_loja_id, v_insumo_rec.insumo_id, p_pedido_id, 'saida_venda',
            -v_insumo_rec.quantidade_total, v_insumo_rec.estoque_atual,
            (v_insumo_rec.estoque_atual - v_insumo_rec.quantidade_total),
            v_insumo_rec.custo_unitario_medio, 'Baixa automática de pedido'
        );

        v_cmv_acumulado_pedido := v_cmv_acumulado_pedido + (v_insumo_rec.quantidade_total * v_insumo_rec.custo_unitario_medio);
    END LOOP;

    -- 4. Gravação de custo_historico_calculado em itens e adicionais
    FOR v_item_rec IN SELECT id FROM public.itens_pedido WHERE pedido_id = p_pedido_id LOOP
        WITH cmv_desmembrado AS (
            (SELECT DISTINCT ON (ft.insumo_id)
                (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.custo_unitario_medio * i.fator_correcao AS cmv_part
            FROM public.itens_pedido ip
            JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_1_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
            JOIN public.insumos i ON i.id = ft.insumo_id
            WHERE ip.id = v_item_rec.id AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
            ORDER BY ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)

            UNION ALL

            (SELECT DISTINCT ON (ft.insumo_id)
                (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.custo_unitario_medio * i.fator_correcao AS cmv_part
            FROM public.itens_pedido ip
            JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_2_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
            JOIN public.insumos i ON i.id = ft.insumo_id
            WHERE ip.id = v_item_rec.id AND ip.sabor_2_id IS NOT NULL AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
            ORDER BY ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)

            UNION ALL

            (SELECT DISTINCT ON (ft.insumo_id)
                (ft.quantidade_atomica / ip.total_partes) * ip.quantidade * i.custo_unitario_medio * i.fator_correcao AS cmv_part
            FROM public.itens_pedido ip
            JOIN public.fichas_tecnicas ft ON ft.produto_id = ip.sabor_3_id AND (ft.variacao_id = ip.variacao_id OR ft.variacao_id IS NULL)
            JOIN public.insumos i ON i.id = ft.insumo_id
            WHERE ip.id = v_item_rec.id AND ip.sabor_3_id IS NOT NULL AND (v_tipo_entrega = 'ENTREGA' OR ft.apenas_entrega = false)
            ORDER BY ft.insumo_id, CASE WHEN ft.variacao_id = ip.variacao_id THEN 0 ELSE 1 END)
        )
        SELECT COALESCE(SUM(cmv_part), 0) INTO v_cmv_item FROM cmv_desmembrado;
        UPDATE public.itens_pedido SET custo_historico_calculado = v_cmv_item WHERE id = v_item_rec.id;

        UPDATE public.pedido_item_adicionais pia
        SET custo_historico_calculado = (
            SELECT COALESCE(SUM(abi.quantidade_atomica * (CASE WHEN ab_sub.tipo = 'BORDA' THEN 1.0 ELSE (pia.partes_aplicadas::numeric / ip_sub.total_partes::numeric) END) * pia.quantidade * ip_sub.quantidade * i.custo_unitario_medio * i.fator_correcao), 0)
            FROM public.adicionais_bordas_insumos abi
            JOIN public.insumos i ON i.id = abi.insumo_id
            JOIN public.adicionais_bordas ab_sub ON ab_sub.id = abi.adicional_borda_id
            JOIN public.itens_pedido ip_sub ON ip_sub.id = pia.item_pedido_id
            WHERE abi.adicional_borda_id = pia.adicional_borda_id
        )
        WHERE pia.item_pedido_id = v_item_rec.id;
    END LOOP;

    -- 5. Atualização final do pedido
    UPDATE public.pedidos
    SET custo_total_cmv = v_cmv_acumulado_pedido,
        status_operacional = CASE WHEN status_operacional = 'RECEBIDO' THEN 'CONFIRMADO' ELSE status_operacional END,
        ts_confirmado = COALESCE(ts_confirmado, NOW()),
        estoque_baixado_em = NOW()
    WHERE id = p_pedido_id;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
```

---

### **6.3 Trigger Bidirecional para Controle de Disponibilidade no Cardápio**

```
-- 6.3 TRIGGER BIDIRECIONAL PARA CONTROLE DE DISPONIBILIDADE NO CARDÁPIO
CREATE OR REPLACE FUNCTION public.fn_sync_disponibilidade_cardapio()
RETURNS TRIGGER AS $$
DECLARE
    v_var RECORD;
    v_prod RECORD;
    v_borda RECORD;
    v_faltantes INT;
    v_vars_disponiveis INT;
BEGIN
    -- CASO 1: Estoque <= mínimo -> Desativar disponibilidade da variação e adicionais
    IF NEW.estoque_atual <= NEW.estoque_minimo THEN
        UPDATE public.produto_variacoes
        SET disponivel = false
        WHERE id IN (
            SELECT DISTINCT pv.id
            FROM public.produto_variacoes pv
            JOIN public.fichas_tecnicas ft ON ft.produto_id = pv.produto_id AND (ft.variacao_id = pv.id OR ft.variacao_id IS NULL)
            WHERE ft.insumo_id = NEW.id
        );

        FOR v_prod IN SELECT DISTINCT produto_id FROM public.fichas_tecnicas WHERE insumo_id = NEW.id LOOP
            SELECT COUNT(*) INTO v_vars_disponiveis FROM public.produto_variacoes WHERE produto_id = v_prod.produto_id AND disponivel = true AND ativo = true;
            IF v_vars_disponiveis = 0 THEN
                UPDATE public.produtos_cardapio SET disponivel = false WHERE id = v_prod.produto_id;
            END IF;
        END LOOP;

        UPDATE public.adicionais_bordas
        SET disponivel = false
        WHERE id IN (SELECT DISTINCT adicional_borda_id FROM public.adicionais_bordas_insumos WHERE insumo_id = NEW.id);

    -- CASO 2: Estoque subiu -> Reativar se todos os insumos estiverem OK
    ELSIF NEW.estoque_atual > NEW.estoque_minimo AND OLD.estoque_atual <= OLD.estoque_minimo THEN
        FOR v_var IN 
            SELECT DISTINCT pv.id AS variacao_id, pv.produto_id
            FROM public.produto_variacoes pv
            JOIN public.fichas_tecnicas ft ON ft.produto_id = pv.produto_id AND (ft.variacao_id = pv.id OR ft.variacao_id IS NULL)
            WHERE ft.insumo_id = NEW.id
        LOOP
            SELECT COUNT(*) INTO v_faltantes
            FROM public.fichas_tecnicas ft
            JOIN public.insumos i ON i.id = ft.insumo_id
            WHERE ft.produto_id = v_var.produto_id 
              AND (ft.variacao_id = v_var.variacao_id OR ft.variacao_id IS NULL)
              AND i.estoque_atual <= i.estoque_minimo;

            IF v_faltantes = 0 THEN
                UPDATE public.produto_variacoes SET disponivel = true WHERE id = v_var.variacao_id AND ativo = true;
                UPDATE public.produtos_cardapio SET disponivel = true WHERE id = v_var.produto_id AND ativo = true;
            END IF;
        END LOOP;

        FOR v_borda IN 
            SELECT DISTINCT ab.id
            FROM public.adicionais_bordas ab
            JOIN public.adicionais_bordas_insumos abi ON abi.adicional_borda_id = ab.id
            WHERE abi.insumo_id = NEW.id
        LOOP
            SELECT COUNT(*) INTO v_faltantes
            FROM public.adicionais_bordas_insumos abi
            JOIN public.insumos i ON i.id = abi.insumo_id
            WHERE abi.adicional_borda_id = v_borda.id AND i.estoque_atual <= i.estoque_minimo;

            IF v_faltantes = 0 THEN
                UPDATE public.adicionais_bordas SET disponivel = true WHERE id = v_borda.id;
            END IF;
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_sync_disponibilidade_cardapio
AFTER UPDATE OF estoque_atual ON public.insumos
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_disponibilidade_cardapio();
```

---

### **6.4 Função de Processamento de Cancelamentos (Estorno × Perda Operacional × Gateway)**

```
-- 6.4 FUNÇÃO DE PROCESSAMENTO DE CANCELAMENTOS (ESTORNO X PERDA OPERACIONAL X GATEWAY)
CREATE OR REPLACE FUNCTION public.fn_processar_cancelamento_pedido(p_pedido_id UUID, p_motivo TEXT)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_cliente_id UUID;
    v_status_pagamento VARCHAR(20);
    v_status_operacional VARCHAR(30);
    v_ts_entregue TIMESTAMPTZ;
    v_ts_retirado TIMESTAMPTZ;
    v_credito_fidelidade_usado BOOLEAN;
    v_desconto_fidelidade NUMERIC(10, 2);
    v_mov RECORD;
    v_estoque_atual NUMERIC(12, 4);
    v_novo_estoque NUMERIC(12, 4);
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, cliente_id, status_pagamento, status_operacional, ts_entregue, ts_retirado, credito_fidelidade_usado, desconto_fidelidade
    INTO v_loja_id, v_cliente_id, v_status_pagamento, v_status_operacional, v_ts_entregue, v_ts_retirado, v_credito_fidelidade_usado, v_desconto_fidelidade
    FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;

    IF v_loja_id IS NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Pedido % não encontrado.', p_pedido_id; END IF;
    IF v_status_operacional IN ('EM_ROTA', 'ENTREGUE', 'RETIRADO', 'CANCELADO') OR v_ts_entregue IS NOT NULL OR v_ts_retirado IS NOT NULL THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Não é possível cancelar um pedido no status %.', v_status_operacional;
    END IF;

    -- Restituição de crédito de fidelidade caso utilizado
    IF v_credito_fidelidade_usado = true THEN
        UPDATE public.fidelidade_saldos
        SET creditos_resgate = creditos_resgate + 1,
            updated_at = NOW()
        WHERE loja_id = v_loja_id AND cliente_id = v_cliente_id;

        UPDATE public.pedidos
        SET valor_total = valor_total + v_desconto_fidelidade,
            desconto_fidelidade = 0.00,
            credito_fidelidade_usado = false
        WHERE id = p_pedido_id;
    END IF;

    -- CENÁRIO A: Cancelamento PRÉ-PREPARO (Estorno do saldo disponível)
    IF v_status_operacional IN ('RECEBIDO', 'CONFIRMADO', 'AGENDADO') THEN
        FOR v_mov IN 
            SELECT insumo_id, ABS(quantidade) AS quantidade_estornar, custo_unitario_momento
            FROM public.movimentacoes_estoque
            WHERE pedido_id = p_pedido_id AND tipo_movimento = 'saida_venda'
            ORDER BY insumo_id ASC
        LOOP
            SELECT estoque_atual INTO v_estoque_atual FROM public.insumos WHERE id = v_mov.insumo_id FOR UPDATE;
            v_novo_estoque := v_estoque_atual + v_mov.quantidade_estornar;
            UPDATE public.insumos SET estoque_atual = v_novo_estoque WHERE id = v_mov.insumo_id;

            INSERT INTO public.movimentacoes_estoque (
                loja_id, insumo_id, pedido_id, tipo_movimento, quantidade,
                saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
            ) VALUES (
                v_loja_id, v_mov.insumo_id, p_pedido_id, 'estorno', v_mov.quantidade_estornar,
                v_estoque_atual, v_novo_estoque, v_mov.custo_unitario_momento,
                CONCAT('Estorno pré-preparo. Motivo: ', p_motivo)
            );
        END LOOP;

    -- CENÁRIO B: Cancelamento PÓS-PREPARO (Lançamentos pareados neutros no saldo físico)
    ELSE
        FOR v_mov IN 
            SELECT insumo_id, ABS(quantidade) AS quantidade_perdida, custo_unitario_momento
            FROM public.movimentacoes_estoque
            WHERE pedido_id = p_pedido_id AND tipo_movimento = 'saida_venda'
            ORDER BY insumo_id ASC
        LOOP
            SELECT estoque_atual INTO v_estoque_atual FROM public.insumos WHERE id = v_mov.insumo_id FOR UPDATE;

            -- 1. Lançamento positivo de reclassificação (Saldo Inalterado)
            INSERT INTO public.movimentacoes_estoque (
                loja_id, insumo_id, pedido_id, tipo_movimento, quantidade,
                saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
            ) VALUES (
                v_loja_id, v_mov.insumo_id, p_pedido_id, 'reversao_venda_perda', v_mov.quantidade_perdida,
                v_estoque_atual, v_estoque_atual, v_mov.custo_unitario_momento, 'Reversão de venda para reclassificação em perda'
            );

            -- 2. Lançamento negativo de perda operacional (Saldo Inalterado)
            INSERT INTO public.movimentacoes_estoque (
                loja_id, insumo_id, pedido_id, tipo_movimento, quantidade,
                saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
            ) VALUES (
                v_loja_id, v_mov.insumo_id, p_pedido_id, 'perda_operacional', -v_mov.quantidade_perdida,
                v_estoque_atual, v_estoque_atual, v_mov.custo_unitario_momento,
                CONCAT('Perda operacional pós-preparo. Motivo: ', p_motivo)
            );
        END LOOP;
    END IF;

    UPDATE public.pedidos
    SET status_operacional = 'CANCELADO',
        status_pagamento = CASE WHEN v_status_pagamento = 'PAGO' THEN 'ESTORNADO' ELSE 'CANCELADO' END,
        motivo_cancelamento = p_motivo,
        ts_cancelado = NOW()
    WHERE id = p_pedido_id;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
```

### **6.5 Funções Auxiliares: Caixa, Nota de Entrada, Fidelidade e Rateio 5S**

```
-- 6.5.1 CONFIRMAÇÃO DE PAGAMENTO PELO CAIXA (Pagamento Presencial)
CREATE OR REPLACE FUNCTION public.fn_confirmar_pagamento_caixa(p_pedido_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_status_pagamento VARCHAR(20);
    v_status_operacional VARCHAR(30);
    v_metodo_pagamento VARCHAR(30);
    v_estoque_baixado_em TIMESTAMPTZ;
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, status_pagamento, status_operacional, metodo_pagamento, estoque_baixado_em
    INTO v_loja_id, v_status_pagamento, v_status_operacional, v_metodo_pagamento, v_estoque_baixado_em
    FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;

    IF v_loja_id IS NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Pedido % não encontrado.', p_pedido_id; END IF;
    IF v_status_operacional = 'CANCELADO' THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Pedido % está cancelado.', p_pedido_id; END IF;
    IF v_metodo_pagamento NOT IN ('PIX_ENTREGA', 'CARTAO_ENTREGA', 'DINHEIRO_ENTREGA') THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Método de pagamento % não é do tipo presencial/entrega.', v_metodo_pagamento;
    END IF;

    IF v_status_pagamento = 'PAGO' THEN
        IF v_estoque_baixado_em IS NULL THEN
            PERFORM public.fn_baixar_estoque_pedido(p_pedido_id);
        END IF;
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RETURN;
    END IF;

    UPDATE public.pedidos
    SET status_pagamento = 'PAGO',
        ts_confirmado = COALESCE(ts_confirmado, NOW())
    WHERE id = p_pedido_id;

    PERFORM public.fn_baixar_estoque_pedido(p_pedido_id);
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 6.5.2 PROCESSAMENTO DE NOTA DE ENTRADA (Custo Médio Ponderado e Entrada NF)
CREATE OR REPLACE FUNCTION public.fn_processar_nota_entrada(p_nota_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_processada_em TIMESTAMPTZ;
    v_item RECORD;
    v_estoque_atual NUMERIC(12, 4);
    v_custo_atual NUMERIC(12, 4);
    v_novo_estoque NUMERIC(12, 4);
    v_novo_custo_medio NUMERIC(12, 4);
    v_custo_unitario_item NUMERIC(12, 4);
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, processada_em INTO v_loja_id, v_processada_em FROM public.notas_entrada WHERE id = p_nota_id FOR UPDATE;
    IF v_loja_id IS NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Nota de entrada % não encontrada.', p_nota_id; END IF;
    IF v_processada_em IS NOT NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RETURN; END IF;

    FOR v_item IN 
        SELECT insumo_id, quantidade_total_atomica, custo_total_item, lote, data_validade
        FROM public.notas_entrada_itens
        WHERE nota_entrada_id = p_nota_id
        ORDER BY insumo_id ASC
    LOOP
        SELECT estoque_atual, custo_unitario_medio INTO v_estoque_atual, v_custo_atual
        FROM public.insumos WHERE id = v_item.insumo_id FOR UPDATE;

        v_custo_unitario_item := v_item.custo_total_item / v_item.quantidade_total_atomica;
        v_novo_estoque := v_estoque_atual + v_item.quantidade_total_atomica;

        IF v_novo_estoque > 0 THEN
            v_novo_custo_medio := ((v_estoque_atual * v_custo_atual) + v_item.custo_total_item) / v_novo_estoque;
        ELSE
            v_novo_custo_medio := v_custo_unitario_item;
        END IF;

        UPDATE public.insumos
        SET estoque_atual = v_novo_estoque,
            custo_unitario_medio = v_novo_custo_medio
        WHERE id = v_item.insumo_id;

        INSERT INTO public.movimentacoes_estoque (
            loja_id, insumo_id, nota_entrada_id, tipo_movimento, quantidade,
            saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
        ) VALUES (
            v_loja_id, v_item.insumo_id, p_nota_id, 'entrada_nf', v_item.quantidade_total_atomica,
            v_estoque_atual, v_novo_estoque, v_custo_unitario_item,
            CONCAT('Entrada NF. Lote: ', COALESCE(v_item.lote, 'N/A'), ' Validade: ', COALESCE(v_item.data_validade::text, 'N/A'))
        );
    END LOOP;

    UPDATE public.notas_entrada SET processada_em = NOW() WHERE id = p_nota_id;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 6.5.3 CREDITAMENTO E RESGATE DE FIDELIDADE (10 Pizzas = 1 Crédito)
CREATE OR REPLACE FUNCTION public.fn_creditar_fidelidade_pedido(p_pedido_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_cliente_id UUID;
    v_status_pagamento VARCHAR(20);
    v_status_operacional VARCHAR(30);
    v_fidelidade_creditada_em TIMESTAMPTZ;
    v_qtd_pizzas INT;
    v_pizzas_acumuladas INT;
    v_novas_pizzas INT;
    v_novos_creditos INT;
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, cliente_id, status_pagamento, status_operacional, fidelidade_creditada_em
    INTO v_loja_id, v_cliente_id, v_status_pagamento, v_status_operacional, v_fidelidade_creditada_em
    FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;

    IF v_fidelidade_creditada_em IS NOT NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RETURN; END IF;

    IF v_status_pagamento = 'PAGO' AND v_status_operacional IN ('ENTREGUE', 'RETIRADO') THEN
        SELECT COALESCE(SUM(ip.quantidade), 0) INTO v_qtd_pizzas
        FROM public.itens_pedido ip
        WHERE ip.pedido_id = p_pedido_id
          AND EXISTS (
              SELECT 1 FROM public.produtos_cardapio pc
              WHERE pc.id IN (ip.sabor_1_id, ip.sabor_2_id, ip.sabor_3_id)
                AND pc.elegivel_fidelidade = true
          );

        IF v_qtd_pizzas > 0 THEN
            INSERT INTO public.fidelidade_saldos (loja_id, cliente_id, pizzas_acumuladas, creditos_resgate)
            VALUES (v_loja_id, v_cliente_id, v_qtd_pizzas, 0)
            ON CONFLICT (loja_id, cliente_id) DO UPDATE 
            SET pizzas_acumuladas = fidelidade_saldos.pizzas_acumuladas + v_qtd_pizzas,
                updated_at = NOW();

            SELECT pizzas_acumuladas INTO v_pizzas_acumuladas
            FROM public.fidelidade_saldos WHERE loja_id = v_loja_id AND cliente_id = v_cliente_id FOR UPDATE;

            IF v_pizzas_acumuladas >= 10 THEN
                v_novos_creditos := v_pizzas_acumuladas / 10;
                v_novas_pizzas := v_pizzas_acumuladas % 10;

                UPDATE public.fidelidade_saldos
                SET pizzas_acumuladas = v_novas_pizzas,
                    creditos_resgate = creditos_resgate + v_novos_creditos,
                    updated_at = NOW()
                WHERE loja_id = v_loja_id AND cliente_id = v_cliente_id;
            END IF;
        END IF;
        UPDATE public.pedidos SET fidelidade_creditada_em = NOW() WHERE id = p_pedido_id;
    END IF;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.fn_trg_auto_creditar_fidelidade()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status_pagamento = 'PAGO' AND NEW.status_operacional IN ('ENTREGUE', 'RETIRADO') AND NEW.fidelidade_creditada_em IS NULL THEN
        PERFORM public.fn_creditar_fidelidade_pedido(NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

CREATE TRIGGER trg_auto_creditar_fidelidade
AFTER UPDATE OF status_operacional, status_pagamento ON public.pedidos
FOR EACH ROW EXECUTE FUNCTION public.fn_trg_auto_creditar_fidelidade();

CREATE OR REPLACE FUNCTION public.fn_resgatar_fidelidade_pedido(p_pedido_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_cliente_id UUID;
    v_status_operacional VARCHAR(30);
    v_status_pagamento VARCHAR(20);
    v_credito_usado BOOLEAN;
    v_creditos INT;
    v_valor_total NUMERIC(10, 2);
    v_desconto NUMERIC(10, 2);
    v_desconto_aplicado NUMERIC(10, 2);
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, cliente_id, status_operacional, status_pagamento, credito_fidelidade_usado, valor_total
    INTO v_loja_id, v_cliente_id, v_status_operacional, v_status_pagamento, v_credito_usado, v_valor_total
    FROM public.pedidos WHERE id = p_pedido_id FOR UPDATE;

    IF v_loja_id IS NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Pedido % não encontrado.', p_pedido_id; END IF;
    IF v_status_operacional = 'CANCELADO' OR v_status_operacional NOT IN ('RECEBIDO', 'CONFIRMADO', 'AGENDADO') THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Resgate permitido apenas antes do início do preparo.';
    END IF;
    IF v_status_pagamento <> 'PENDENTE' THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Resgate permitido apenas para pedidos com pagamento pendente.';
    END IF;
    IF v_credito_usado = true THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RETURN; END IF;

    SELECT creditos_resgate INTO v_creditos
    FROM public.fidelidade_saldos
    WHERE loja_id = v_loja_id AND cliente_id = v_cliente_id FOR UPDATE;

    IF v_creditos IS NULL OR v_creditos < 1 THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Cliente não possui créditos de fidelidade suficientes para resgate.';
    END IF;

    SELECT COALESCE(MIN(ip.preco_unitario), 0) INTO v_desconto
    FROM public.itens_pedido ip
    WHERE ip.pedido_id = p_pedido_id
      AND EXISTS (
          SELECT 1 FROM public.produtos_cardapio pc
          WHERE pc.id IN (ip.sabor_1_id, ip.sabor_2_id, ip.sabor_3_id)
            AND pc.elegivel_fidelidade = true
      );

    IF v_desconto <= 0.00 THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Pedido não possui pizza elegível para resgate de fidelidade.';
    END IF;

    v_desconto_aplicado := LEAST(v_valor_total, v_desconto);

    UPDATE public.fidelidade_saldos
    SET creditos_resgate = creditos_resgate - 1,
        updated_at = NOW()
    WHERE loja_id = v_loja_id AND cliente_id = v_cliente_id;

    UPDATE public.pedidos
    SET credito_fidelidade_usado = true,
        desconto_fidelidade = v_desconto_aplicado,
        valor_total = GREATEST(0.00, v_valor_total - v_desconto_aplicado)
    WHERE id = p_pedido_id;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- 6.5.4 REGISTRO DE ROTINAS 5S / ANVISA
CREATE OR REPLACE FUNCTION public.fn_registrar_rotina_5s(p_rotina_id UUID)
RETURNS VOID AS $$
DECLARE
    v_loja_id UUID;
    v_insumo_id UUID;
    v_qtd NUMERIC(12, 4);
    v_processada_em TIMESTAMPTZ;
    v_estoque_atual NUMERIC(12, 4);
    v_custo_medio NUMERIC(12, 4);
    v_desc TEXT;
BEGIN
    PERFORM set_config('app.bypass_column_guard', 'on', true);

    SELECT loja_id, insumo_id, quantidade_utilizada, processada_em, descricao_rotina
    INTO v_loja_id, v_insumo_id, v_qtd, v_processada_em, v_desc
    FROM public.rotinas_5s_anvisa WHERE id = p_rotina_id FOR UPDATE;

    IF v_loja_id IS NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RAISE EXCEPTION 'Rotina 5S % não encontrada.', p_rotina_id; END IF;
    IF v_processada_em IS NOT NULL THEN PERFORM set_config('app.bypass_column_guard', 'off', true); RETURN; END IF;

    SELECT estoque_atual, custo_unitario_medio INTO v_estoque_atual, v_custo_medio
    FROM public.insumos WHERE id = v_insumo_id FOR UPDATE;

    IF v_estoque_atual < v_qtd THEN
        PERFORM set_config('app.bypass_column_guard', 'off', true);
        RAISE EXCEPTION 'Estoque insuficiente para rotina 5S. Disponível: %, Necessário: %', v_estoque_atual, v_qtd;
    END IF;

    UPDATE public.insumos SET estoque_atual = estoque_atual - v_qtd WHERE id = v_insumo_id;

    INSERT INTO public.movimentacoes_estoque (
        loja_id, insumo_id, tipo_movimento, quantidade,
        saldo_anterior, saldo_posterior, custo_unitario_momento, observacao
    ) VALUES (
        v_loja_id, v_insumo_id, 'rateio_5s', -v_qtd,
        v_estoque_atual, (v_estoque_atual - v_qtd), v_custo_medio,
        CONCAT('Consumo Rotina 5S / ANVISA: ', v_desc)
    );

    UPDATE public.rotinas_5s_anvisa SET processada_em = NOW() WHERE id = p_rotina_id;
    PERFORM set_config('app.bypass_column_guard', 'off', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
```

### **6.6 Restrição de Permissão RPC (Segurança Supabase)**

```
-- REVOGAÇÃO DE EXECUÇÃO PÚBLICA/AUTENTICADA NAS FUNÇÕES TRANSACIONAIS
REVOKE EXECUTE ON FUNCTION public.fn_baixar_estoque_pedido(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_processar_cancelamento_pedido(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_confirmar_pagamento_caixa(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_processar_nota_entrada(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_creditar_fidelidade_pedido(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_resgatar_fidelidade_pedido(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_registrar_rotina_5s(UUID) FROM PUBLIC, anon, authenticated;

-- CONCESSÃO EXCLUSIVA PARA A ROLE SERVICE_ROLE
GRANT EXECUTE ON FUNCTION public.fn_baixar_estoque_pedido(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_processar_cancelamento_pedido(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_confirmar_pagamento_caixa(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_processar_nota_entrada(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_creditar_fidelidade_pedido(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_resgatar_fidelidade_pedido(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_registrar_rotina_5s(UUID) TO service_role;
```

