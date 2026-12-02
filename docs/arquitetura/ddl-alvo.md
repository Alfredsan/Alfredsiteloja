# DDL de destino (Passo 1) — um schema só para o banco da pizzaria

> 02/12/2026 · Claude Code · **só documento**, nada aplicado no Supabase. Junta três fontes num destino único: o **Documento Mestre
> v3.6** (cópia em `docs/arquitetura/`), o **dicionário de dados da Produção** (`docs/dicionario_de_dados.md` do repositório
> `Alfredsan/chefe-paulista-producao`, autor DeepSeek, tag `base-2026-11-26`) e os **ADR-041 a ADR-055** do cofre. O ChatGPT
> audita antes de qualquer migration (GOV-01, seção 8). Ordem: Passo 2 (DeepSeek) → Fase 0 → migrations em homologação → ARQ-07.

Em conflito, vale o ADR mais novo; sem ADR, o dicionário (que já tem as decisões D1–D14 do ADR-048) vale sobre o v3.6, e o que o
app usa hoje continua até ter migração testada. Cada linha "Migração" é proposta.

## 1. Princípios

- **Multi-loja:** toda tabela tem `loja_id uuid` (ADR 001, ARQ-02). A loja de hoje é `CP-MATRIZ` (P7 do ADR-048).
- **Identidade:** `id uuid` interno + `codigo text` estável, `UNIQUE (loja_id, codigo)`. Os ids de texto do app (`combo-1`, ids das
  opções) viram `codigo`, ligados ao canônico pela `mapeamento_legado` com `sistema_origem = 'app'` (Passo 2).
- **Dinheiro:** `numeric(10,2)` em repouso; **centavos inteiros** na cotação e no pagamento (ADR-042). Custos: `numeric(12,6)`.
- **Esquemas:** as tabelas novas entram ao lado das atuais, em esquemas que a API **não expõe** (`catalogo`, `estoque`, `vendas`);
  o visitante lê só **views** de `public`. O app continua lendo as tabelas de hoje até a ponte (Passo 5), atrás de flag.
- **Só acrescentar:** nenhuma tabela atual é apagada na migração; a troca de leitura é por view e flag, com a equivalência verde.
- **Claims:** papel e loja do usuário vêm de `auth.jwt() -> 'app_metadata'` (que só o servidor grava), como no v3.6. O dicionário usa
  claims no topo do JWT (`auth.jwt() ->> 'loja_id'`); ver a pergunta 2.

## 2. Canal web/WhatsApp

**Decisão (02/12, ADR-041): canal novo, `WEB`** ("Cardápio digital: web e WhatsApp"), em `canais`, ao lado de `BALCAO`, `DELIVERY`,
`IFOOD_PROPRIO` e `IFOOD_PARCEIRO` do dicionário. Motivos:

- O canal diz **onde** a venda nasce e **qual tabela de preço** vale; a **modalidade** (entrega ou retirada) é outro campo do pedido.
  O app vende entrega e retirada com o **mesmo preço**, então não cabe em `DELIVERY` nem em `BALCAO`.
- `BALCAO` (venda presencial no caixa) e `DELIVERY` (pedido por telefone ou entregador próprio) ficam para os outros canais da
  pizzaria; hoje os dois copiam o preço do balcão, porque a planilha de origem não os separa.
- Carga inicial: preço do `WEB` = **preço atual do app** (que é igual ao `DELIVERY` da planilha nos produtos conferidos, por exemplo os
  4 combos). Taxas do canal: plataforma 0; pagamento conforme InfinitePay; ficam em `canais`, nunca públicas.
- O ADR-043 (até 3 sabores) e o ADR-041 (iFood à parte) passam a valer por `canal_id`. **Aprovado pelo Alfredo em 02/12** (ADR-041).

## 3. Governança e loja

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `lojas` | `id`, `codigo`, `nome`, `timezone`, `pedido_minimo`, `taxa_servico`, `atende_retirada`, `atende_delivery`, contatos, `ativo` | v3.6 (`lojas`) + dicionário (`codigo`, `timezone`) + ADR-046 (taxa de serviço) | `loja` (linha única, `id boolean`) | Uma linha `CP-MATRIZ` com os valores de `loja`; os horários únicos do v3.6 **não** entram (ADR-049) |
| `membros_loja` | `loja_id`, `user_id`, `papel` (**`dono`, `atendente`**) | ADR 001 + ARQ-02 | `admins` (global) | Cada admin vira `dono` da `CP-MATRIZ`; `is_admin()` passa a olhar a loja. **Dono** edita cardápio, preços, horários, bairros, cupons e loja; **atendente** lê e atualiza os pedidos da loja e não edita cardápio nem preços (ADR 001). Os papéis `caixa`, `cozinha` e `motoboy` do dicionário são **etapa futura, com ADR próprio** (KDS e app do motoboy) |
| `canais` | `loja_id`, `id` (`WEB`, `BALCAO`, `DELIVERY`, `IFOOD_PROPRIO`, `IFOOD_PARCEIRO`), taxas, `margem_minima_pct` | dicionário + ADR-041 + seção 2 | não tem | Carga do canônico + o `WEB` |
| `horarios` | `loja_id`, `dia` 0–6, `posicao`, `inicio`, `fim` | app + ADR-049 | `horarios` | Ganha `loja_id` |
| `parametros_custo` | `chave`, `valor`, `unidade`, vigência | dicionário (D13) | não tem | Carga do canônico |
| `mapeamento_legado` | `entidade`, `sistema_origem`, `codigo_legado`, `id_canonico` | dicionário | não tem | Carga + linhas `sistema_origem = 'app'` (Passo 2) |

## 4. Catálogo

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `categorias` | `codigo`, `titulo`, `blurb`, `ordem`, `tipo` (pizza, bebida, combo…) | app + ARQ-04 (`tipo`) | `categorias` | Ganha `loja_id`, `codigo` e `tipo` (no lugar do regex do título, ARQ-04) |
| `produtos` | `codigo`, `nome`, `descricao`, `categoria_id`, `categoria_produto` (`pizza`, `borda`, `bebida`, `adicional`, `combo`), `tipo`, `max_sabores`, `ativo`, `esgotado`, `disponivel_estoque`, `ativo_ifood`, `status_comercial`, `imagem_id`, `tag` | dicionário (`produtos_base`) + app (vitrine) + v3.6 (`produtos_cardapio`) | `produtos` (preço no próprio produto) | Uma tabela só. Cada sabor do canônico é um produto `pizza`; o produto "Pizza Comum" do app vira uma entrada de vitrine (seção 4.1). Bordas e bebidas avulsas são produtos (ADR-050, ADR-051) |
| `variacoes` | `id` (`BR`, `MD`, `GR`, `UN`), `fatias`, `fator_insumo`, `gramatura_disco`, `caixa_insumo_id` | dicionário (D1–D3, D12) + v3.6 (`produto_variacoes`) | o tamanho é um grupo de opções | Carga do canônico; as opções do grupo "Tamanho" apontam para a variação |
| `precos_produto_canal` | `produto_id`, `variacao_id`, `canal_id`, `preco`, `status`, `excecao_aprovada`, vigência | dicionário (D6, D7) + ADR-041 | preço em `produtos.preco_base` e `opcoes.preco` | **Única fonte do preço da pizza** (seção 4.2): uma linha por sabor × variação no canal `WEB`, com o preço de hoje. Também guarda o preço fechado de cada combo e o de bebidas, bordas e adicionais. **P3 revogada** (ADR-050): bebida avulsa tem preço; o check `PENDENTE_PRECO` deixa de travar a venda avulsa |
| `grupos_opcoes` | `codigo`, `produto_id`, `titulo`, `minimo`, `maximo`, `modelo_preco` (`max`, `sum`), `fracionado`, `posicao` | app + ADR-052 | `grupos_opcoes` | Ganha `loja_id`; `avg` sai do check (ADR-044) |
| `opcoes` | `codigo`, `grupo_id`, `titulo`, `preco`, `esgotado`, `produto_ref_id` (sabor, borda, bebida), `variacao_id` | app + ADR-052 | `opcoes` | Ganha `loja_id`, `produto_ref_id` e `variacao_id`. **Opção do grupo "Tamanho": só escolhe a `variacao_id`, `preco` = 0.** Opção de sabor: `produto_ref_id` do sabor, `preco` = 0. Quando a opção aponta para um produto, o preço vem **só** de `precos_produto_canal` (seção 4.2); `opcoes.preco` vale só para adicional sem produto próprio |
| `combos` | `produto_id`, `max_sabores`, `regra_preco` (`FECHADO`) | dicionário (D9) + ADR-046, ADR-055 | combo = produto com grupos | Carga; categorias de sabor podem se misturar (ADR-055) |
| `combo_itens` | `combo_produto_id`, `grupo`, `tipo_componente`, `produto_id`, `quantidade`, `min_escolhas`, `max_escolhas` | dicionário | grupos do combo | Combos do app: até 2 sabores por pizza (não 4 da planilha, que é do iFood); borda como componente (ADR-051) |
| `bairros` | `codigo`, `cidade`, `nome`, `taxa`, `polo_id`, `ativo`; **internos:** `repasse_entregador`, `custo_logistico` | app + ADR-045, ADR-054 + staging da Produção (`09_fretes_por_bairro.csv`: repasse ao entregador e custo fixo logístico) | `bairros` (10) | Ganha `loja_id` e `polo_id`; taxa só no polo. Repasse ao entregador e custo logístico **nunca são públicos**: a view pública `vw_bairros_web` mostra só `nome`, `cidade`, `taxa` (a do polo) e `ativo` |
| `cupons` | `codigo`, `tipo` (`percentual`, `valor`, `frete`), `valor`, `ativo`, vigência | app + ADR-046 + SEG-02 | `cupons` com leitura pública | Sai da leitura pública; validação só por `validar_cupom` no servidor (SEG-02) |

### 4.1 Vitrine × catálogo

O app mostra "Pizza Comum" com grupos "Tamanho" e "Escolha o sabor"; o canônico tem cada sabor como produto com preço por tamanho.
O destino guarda os **dois níveis**: o produto de vitrine (o que a tela mostra, com seus grupos) e as opções que apontam para os
produtos do catálogo (`opcoes.produto_ref_id`). Assim a cotação continua lendo grupos e opções, e a ficha técnica e a futura baixa de
estoque leem o produto real. A **view `vw_cardapio_web`** devolve o formato que o `src/lib/dados.ts` espera hoje (Passo 5).

**Os 2 sabores de diferença** (35 no app, 33 no canônico): o catálogo do app é a referência; a pizzaria confirma antes do CSV final.

### 4.2 Preço da pizza: uma fonte só

Para a cotação **nunca somar duas fontes**, o preço da pizza avulsa sai de um lugar só:

- **Preço = `precos_produto_canal.preco` do canal `WEB`, para o sabor (`produto_id`) e a variação (`variacao_id`), pelo MAIOR entre os
  sabores escolhidos** (ADR-044).
- A opção do grupo **"Tamanho" só escolhe a `variacao_id`**; não tem preço (`opcoes.preco` = 0). O `produtos.preco_base` da pizza de
  vitrine é 0. A opção de sabor também tem `preco` = 0: ela só aponta para o sabor.
- Adicionais ("Quer turbinar?") e bordas somam por cima (`sum`), cada um pelo seu preço no canal `WEB`.
- **Combo:** preço fechado do combo em `precos_produto_canal`; os sabores e bebidas escolhidos dentro dele não somam (ADR-046,
  ADR-055).
- Hoje o app põe o preço no grupo "Tamanho" (por exemplo, Pizza Comum: R$ 36, R$ 38 e R$ 48) e os sabores a R$ 0. Na migração, cada
  sabor da categoria recebe, em cada variação, o preço do tamanho correspondente de hoje.

**Teste de equivalência (antes da carga, no Passo 4):** para **cada pizza avulsa e cada tamanho do app**, e para cada sabor do grupo,
o preço novo (`precos_produto_canal` `WEB`, sabor × variação) é **igual** ao preço de hoje (`preco_base` + opção do tamanho). O mesmo
para meio a meio (o maior dos dois sabores dá o valor de hoje) e para cada combo (preço fechado novo = `preco_base` de hoje).
Qualquer diferença reprova a carga.

## 5. Custos, produção e estoque (nunca públicos)

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `fornecedores` | `nome`, `contato`, `dia_pedido`, `prazo_entrega_dias` | dicionário + v3.6 | não tem | Carga do canônico |
| `insumos` | `codigo`, `unidade_medida`, `preco_compra_ref`, `perda_pct`, `custo_medio`, `estoque_atual`, `estoque_minimo`, `bloqueia_venda`, `status_custo` | dicionário (D14) + v3.6 | não tem | Carga; `estoque_atual` só por movimento |
| `ficha_base` / `ficha_produto` | `variacao_id`, `insumo_id`, `quantidade`, `tipo_aplicacao`, vigência | dicionário (D1, D5, D8) | não tem | Carga. Substituem `fichas_tecnicas` do v3.6 |
| `receitas_producao`, `producoes`, `producao_itens` | lote da massa | dicionário (D1, P4) | não tem | Carga |
| `movimentacoes_estoque` | append-only (Kardex) | dicionário + v3.6 | não tem | Inventário inicial **só por movimento**; disponibilidade por estoque **desligada** até a contagem física (o estoque inicial é 0) |
| `compras`, `compra_itens`, `inventarios` | entradas e contagens | dicionário (v3.6: `notas_entrada`) | não tem | Pergunta 7 |

## 6. Pedidos e pagamento (P3e e depois)

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `pedidos` | `id` (gerado **no servidor**), `canal_id`, `modalidade` (`ENTREGA`, `RETIRADA`), `bairro_id`, `endereco`, `agendado_para`, valores em centavos, `versao_dados`, `idempotency_key`, `status` | dicionário + v3.6 + ADR-042, P3e | não tem (pedido vai pelo WhatsApp) | Nova, na P3e. O dicionário gera o `id` no cliente (offline-first, que o app não tem): no destino, o servidor gera |
| `pedido_itens` + `pedido_item_sabores` + `pedido_item_componentes` | item, `qtd_sabores` (limite por canal, ADR-043), preço unitário, componentes de combo | dicionário (D9, D10, P6) | linha do carrinho no navegador | Substituem `itens_pedido` com `sabor_1_id`…`sabor_3_id` e `total_partes` do v3.6 |
| `pagamentos` | `metodo`, `valor_centavos`, `status`, `order_nsu`, `transaction_nsu`, `invoice_slug`, `idempotency_key` | dicionário + P3e | não tem | Nova, na P3e. Métodos: `PIX_ONLINE`, `CARTAO_ONLINE` (crédito até 12x, ADR-047), `PIX_ENTREGA`, `CARTAO_ENTREGA`, `DINHEIRO_ENTREGA`, `PICPAY_WHATSAPP` (ADR-053) |
| `webhook_eventos` | `evento_id` único, `payload`, `recebido_em` | v3.6 + P3e | não tem | Nova, na P3e: sem duplicata por `evento_id` |
| `clientes`, `entregas`, `pedido_eventos` | PII, entrega, histórico | dicionário + v3.6 | não tem | Depois da P3e; PII só com papel autorizado (LGPD) |

**Fora do destino agora:** `faixas_cep` (sai, ADR-045); `fidelidade_saldos`, `avaliacoes_clientes` e `rotinas_5s_anvisa` (v3.6, etapas
futuras com ADR próprio); `adicionais_bordas` do v3.6 (substituída por produtos `borda` e `adicional`, ADR-051).

## 7. RLS planejada

| O quê | Visitante (`anon`) | Cliente logado | Atendente | Dono da loja | Servidor (chave secreta) |
|---|---|---|---|---|---|
| Cardápio **ativo do canal `WEB`** (`vw_cardapio_web`: categorias, produtos de vitrine, grupos, opções, preços `WEB`, variações) | lê | lê | lê | tudo | tudo |
| `lojas` (colunas públicas), `horarios`, `vw_bairros_web` (só `nome`, `cidade`, `taxa` do polo e `ativo`) | lê | lê | lê | tudo | tudo |
| `bairros` completos (`repasse_entregador`, `custo_logistico`, `polo_id`) | **nunca** | **nunca** | não | tudo | tudo |
| `cupons` | **não** | **não** | não | tudo | `validar_cupom` |
| Preços do **iFood** e de outros canais, `canais` (taxas e margens) | **nunca** | **nunca** | não | tudo | tudo |
| **Custos**: `insumos` (colunas de custo), **fichas**, **fornecedores**, **`parametros_custo`**, produção, compras, estoque | **nunca** | **nunca** | não (cozinha e caixa são etapa futura, com ADR próprio) | tudo | tudo |
| `mapeamento_legado` | não | não | não | tudo | tudo |
| `pedidos`, `pedido_itens`, `pagamentos` | só por função do servidor | os próprios | a própria loja | tudo | tudo |
| `fn_cotar_pedido`, `validar_cupom` | **não executa** | **não executa** | não executa | não executa | executa (ADR-042) |

- As tabelas-base ficam em esquemas **não expostos** pela API; o visitante só alcança as views de `public`, que já filtram
  `ativo`, `canal_id = 'WEB'` e a loja.
- Papéis: só `dono` e `atendente` (ADR 001); `caixa`, `cozinha` e `motoboy` entram com ADR próprio (KDS e app do motoboy).
- Toda tabela tem `ENABLE ROW LEVEL SECURITY` e política por `loja_id` da `app_metadata`; nenhuma política `using (true)` (o padrão de
  hoje no cardápio não é copiado).
- Testes pgTAP por papel (visitante, cliente, atendente, dono, dono de **outra** loja), um por linha da tabela acima; um teste confere
  que nenhuma view pública tem coluna de custo, de repasse ou preço de outro canal.

## 8. Perguntas para a auditoria (GOV-01)

1. **Canal `WEB` novo** (aprovado, seção 2): há risco em ter o mesmo preço em `WEB` e `DELIVERY` até a pizzaria separar?
2. **Claims:** loja e papel em `app_metadata` (v3.6) ou no topo do JWT por hook (dicionário)? Qual é mais seguro com o Supabase Auth?
3. **Esquemas não expostos** (`catalogo`, `estoque`, `vendas`) com views em `public`: as views devem ser `security_invoker`? Como evitar
   que uma view exponha coluna de custo por engano (teste automático das colunas de cada view pública)?
4. **Vitrine × catálogo** (seção 4.1): manter os dois níveis com `opcoes.produto_ref_id` é sólido, ou é melhor gerar a vitrine a partir
   do catálogo por view?
5. **P3 revogada:** o check `PENDENTE_PRECO` do dicionário vira só "sem preço não aparece no canal"? Basta para não vender sem preço?
6. **Disponibilidade por estoque** com estoque inicial 0: confirmar que o gatilho fica desligado por flag até a contagem física, sem
   esvaziar o cardápio.
7. **Compras:** `compras` e `compra_itens` (dicionário) ou `notas_entrada` (v3.6)? Qual guarda melhor a nota fiscal (D14)?
8. **`pedidos.id` no servidor** em vez de no cliente (offline-first do dicionário): algum caso da pizzaria precisa do offline?
9. **Migração "só acrescentar"** com o app lendo as tabelas antigas: como garantir que as duas fontes não divergem durante a ponte
   (view de comparação, equivalência no CI)?
10. **Valores:** `numeric(10,2)` em repouso e centavos só na cotação e no pagamento, ou centavos (`bigint`) em todas as tabelas de venda?
11. **RLS da seção 7:** falta alguma tabela? Com só `dono` e `atendente`, há algo que o atendente precise ler e não lê?
12. **Preço da pizza (seção 4.2):** a regra de uma fonte só e o teste de equivalência bastam para a cotação nunca somar tamanho e sabor?
