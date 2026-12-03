# DDL de destino (Passo 1) — um schema só para o banco da pizzaria

> 02/12/2026 · Claude Code · **só documento**, nada aplicado no Supabase. Junta três fontes num destino único: o **Documento Mestre
> v3.6** (cópia em `docs/arquitetura/`), o **dicionário de dados da Produção** (`docs/dicionario_de_dados.md` do repositório
> `Alfredsan/chefe-paulista-producao`, autor DeepSeek, tag `base-2026-11-26`) e os **ADR-041 a ADR-055 (cofre)**. O ChatGPT
> audita antes de qualquer migration (GOV-01, seção 8). Ordem: Passo 2 (DeepSeek) → Fase 0 → migrations em homologação → ARQ-07.
> Pareceres do GOV-01 (02/12): sobre este documento, `docs/arquitetura/ddl-alvo-parecer-gov01.md`; sobre o contrato (revisão 2),
> `ddl-alvo-parecer-gov01-r2.md`. Contrato executável e testes pgTAP
> (seção 9): `ddl-alvo-contrato.sql` e `ddl-alvo-testes.sql`, na mesma pasta, **fora de `supabase/migrations`**.

**Como os ADRs são citados aqui** (três séries diferentes, nomes parecidos):

- **ADR 001 multi-loja (app)**: `docs/adr/001-multi-loja.md` deste repositório (papéis `dono` e `atendente`, cupons fora da leitura
  pública). Cópia para leitura em `docs/decisoes/app-ADR-001-multi-loja.md` da Produção.
- **ADR-048 (ex-ADR-001 da Produção)**: `docs/decisoes/ADR-001-decisoes-aprovadas.md` da Produção (decisões de dados D1–D14 e
  P1–P7), renumerado no cofre. **Não trata de papéis nem de RLS.** As emendas de 02/12 estão no fim do próprio arquivo.
- **ADR-0NN (cofre)**: os demais, só no cofre do Obsidian (`30 Decisões`).

Em conflito, vale o ADR mais novo; sem ADR, o dicionário (que já tem as decisões D1–D14 do ADR-048 (ex-ADR-001 da Produção)) vale sobre o v3.6, e o que o
app usa hoje continua até ter migração testada. Cada linha "Migração" é proposta.

## 1. Princípios

- **Multi-loja:** toda tabela tem `loja_id uuid` (ADR 001 multi-loja (app), ARQ-02). A loja de hoje é `CP-MATRIZ` (P7 do ADR-048 (ex-ADR-001 da Produção)).
- **Identidade:** `id uuid` interno + `codigo text` estável, `UNIQUE (loja_id, codigo)`. Os ids de texto do app (`combo-1`, ids das
  opções) viram `codigo`, ligados ao canônico pela `mapeamento_legado` com `sistema_origem = 'app'` (Passo 2).
- **Dinheiro:** `numeric(10,2)` em repouso; **centavos inteiros** na cotação e no pagamento (ADR-042 (cofre)). Custos: `numeric(12,6)`.
- **Esquemas:** as tabelas novas entram ao lado das atuais, em esquemas que a API **não expõe** (`catalogo`, `estoque`, `vendas`);
  o visitante lê só **views** de `public`. O app continua lendo as tabelas de hoje até a ponte (Passo 5), atrás de flag.
- **Só acrescentar:** nenhuma tabela atual é apagada na migração; a troca de leitura é por view e flag, com a equivalência verde.
- **Papel e loja do usuário:** lidos da tabela `membros_loja` (só `ativo`), pela `catalogo.fn_papel_na_loja`; do JWT vem só quem é o
  usuário (`auth.uid()`). Sem claims na `app_metadata` (v3.6) nem no topo do JWT (dicionário). Decisão do Alfredo em 02/12
  (ADR-056 (cofre)), resposta à pergunta 2.

## 2. Canal web/WhatsApp

**Decisão (02/12, ADR-041 (cofre)): canal novo, `WEB`** ("Cardápio digital: web e WhatsApp"), em `canais`, ao lado de `BALCAO`, `DELIVERY`,
`IFOOD_PROPRIO` e `IFOOD_PARCEIRO` do dicionário. Motivos:

- O canal diz **onde** a venda nasce e **qual tabela de preço** vale; a **modalidade** (entrega ou retirada) é outro campo do pedido.
  O app vende entrega e retirada com o **mesmo preço**, então não cabe em `DELIVERY` nem em `BALCAO`.
- `BALCAO` (venda presencial no caixa) e `DELIVERY` (pedido por telefone ou entregador próprio) ficam para os outros canais da
  pizzaria; hoje os dois copiam o preço do balcão, porque a planilha de origem não os separa.
- Carga inicial: preço do `WEB` = **preço atual do app** (que é igual ao `DELIVERY` da planilha nos produtos conferidos, por exemplo os
  4 combos). Taxas do canal: plataforma 0; pagamento conforme InfinitePay; ficam em `canais`, nunca públicas.
- O ADR-043 (cofre) (até 3 sabores) e o ADR-041 (cofre) (iFood à parte) passam a valer por `canal_id`. **Aprovado pelo Alfredo em 02/12** (ADR-041 (cofre)).

## 3. Governança e loja

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `lojas` | `id`, `codigo`, `nome`, `timezone`, `pedido_minimo`, `taxa_servico`, `atende_retirada`, `atende_delivery`, contatos, `ativo` | v3.6 (`lojas`) + dicionário (`codigo`, `timezone`) + ADR-046 (cofre) (taxa de serviço) | `loja` (linha única, `id boolean`) | Uma linha `CP-MATRIZ` com os valores de `loja`; os horários únicos do v3.6 **não** entram (ADR-049 (cofre)) |
| `membros_loja` | `loja_id`, `user_id`, `papel` (**`dono`, `atendente`**, com CHECK), `ativo`; `UNIQUE (loja_id, user_id)` | ADR 001 multi-loja (app) + ARQ-02 | `admins` (global) | Cada admin vira `dono` da `CP-MATRIZ`; `is_admin()` passa a olhar a loja. **Dono** edita cardápio, preços, horários, bairros, cupons e loja; **atendente** lê e atualiza os pedidos da loja e não edita cardápio nem preços (ADR 001 multi-loja (app)). Os papéis `caixa`, `cozinha` e `motoboy` do dicionário são **etapa futura, com ADR próprio** (KDS e app do motoboy) |
| `canais` | `loja_id`, `id` (`WEB`, `BALCAO`, `DELIVERY`, `IFOOD_PROPRIO`, `IFOOD_PARCEIRO`), taxas, `margem_minima_pct` | dicionário + ADR-041 (cofre) + seção 2 | não tem | Carga do canônico + o `WEB` |
| `horarios` | `loja_id`, `dia` 0–6, `posicao`, `inicio`, `fim` | app + ADR-049 (cofre) | `horarios` | Ganha `loja_id` |
| `parametros_custo` | `chave`, `valor`, `unidade`, vigência | dicionário (D13) | não tem | Carga do canônico |
| `mapeamento_legado` | `entidade`, `sistema_origem`, `codigo_legado`, `id_canonico` | dicionário | não tem | Carga + linhas `sistema_origem = 'app'` (Passo 2) |

## 4. Catálogo

| Tabela | Colunas principais | Origem | O que o app usa hoje | Migração |
|---|---|---|---|---|
| `categorias` | `codigo`, `titulo`, `blurb`, `ordem`, `tipo` (pizza, bebida, combo…) | app + ARQ-04 (`tipo`) | `categorias` | Ganha `loja_id`, `codigo` e `tipo` (no lugar do regex do título, ARQ-04) |
| `produtos` | `codigo`, `nome`, `descricao`, `categoria_id`, `categoria_produto` (`pizza`, `borda`, `bebida`, `adicional`, `combo`), `tipo`, `max_sabores`, `ativo`, `esgotado`, `disponivel_estoque`, `ativo_ifood`, `status_comercial`, `imagem_id`, `tag` | dicionário (`produtos_base`) + app (vitrine) + v3.6 (`produtos_cardapio`) | `produtos` (preço no próprio produto) | Uma tabela só. Cada sabor do canônico é um produto `pizza`; o produto "Pizza Comum" do app vira uma entrada de vitrine (seção 4.1). Bordas e bebidas avulsas são produtos (ADR-050 (cofre), ADR-051 (cofre)) |
| `variacoes` | `id` (`BR`, `MD`, `GR`, `UN`), `fatias`, `fator_insumo`, `gramatura_disco`, `caixa_insumo_id` | dicionário (D1–D3, D12) + v3.6 (`produto_variacoes`) | o tamanho é um grupo de opções | Carga do canônico; as opções do grupo "Tamanho" apontam para a variação |
| `precos_produto_canal` | `produto_id`, `variacao_id`, `canal_id`, `preco`, `status`, `excecao_aprovada`, vigência | dicionário (D6, D7) + ADR-041 (cofre) | preço em `produtos.preco_base` e `opcoes.preco` | **Única fonte do preço da pizza** (seção 4.2): uma linha por sabor × variação no canal `WEB`, com o preço de hoje. **Um preço vigente só** por (loja, produto, variação, canal): restrição de exclusão sobre o período de vigência (o UNIQUE do dicionário, com `vigente_de`, deixava duas linhas abertas). Também guarda o preço fechado de cada combo e o de bebidas, bordas e adicionais. **P3 revogada** (ADR-050 (cofre)): bebida avulsa tem preço; o check `PENDENTE_PRECO` deixa de travar a venda avulsa |
| `grupos_opcoes` | `codigo`, `produto_id`, `titulo`, `minimo`, `maximo`, `modelo_preco` (`max`, `sum`), `fracionado`, `posicao` | app + ADR-052 (cofre) | `grupos_opcoes` | Ganha `loja_id`; `avg` sai do check (ADR-044 (cofre)) |
| `opcoes` | `codigo`, `grupo_id`, `titulo`, `preco`, `esgotado`, `produto_ref_id` (sabor, borda, bebida), `variacao_id` | app + ADR-052 (cofre) | `opcoes` | Ganha `loja_id`, `produto_ref_id` e `variacao_id`. **Opção do grupo "Tamanho": só escolhe a `variacao_id`, `preco` = 0.** Opção de sabor: `produto_ref_id` do sabor, `preco` = 0. Quando a opção aponta para um produto, o preço vem **só** de `precos_produto_canal` (seção 4.2); `opcoes.preco` vale só para adicional sem produto próprio |
| `combos` | `produto_id`, `max_sabores`, `regra_preco` (`FECHADO`) | dicionário (D9) + ADR-046 (cofre), ADR-055 (cofre) | combo = produto com grupos | Carga; categorias de sabor podem se misturar (ADR-055 (cofre)) |
| `combo_itens` | `combo_produto_id`, `grupo`, `tipo_componente`, `produto_id`, `quantidade`, `min_escolhas`, `max_escolhas` | dicionário | grupos do combo | Combos do app: até 2 sabores por pizza (não 4 da planilha, que é do iFood); borda como componente (ADR-051 (cofre)) |
| `bairros` | `codigo`, `cidade`, `nome`, `taxa`, `polo_id` (bairro da **mesma loja**: FK composta), `ativo`; **internos:** `repasse_entregador`, `custo_logistico` | app + ADR-045 (cofre), ADR-054 (cofre) + staging da Produção (`09_fretes_por_bairro.csv`: repasse ao entregador e custo fixo logístico) | `bairros` (10) | Ganha `loja_id` e `polo_id`; taxa só no polo. Repasse ao entregador e custo logístico **nunca são públicos**: a view pública `vw_bairros_web` mostra só `nome`, `cidade`, `taxa` (a do polo) e `ativo` |
| `cupons` | `codigo`, `tipo` (`percentual`, `valor`, `frete`), `valor`, `ativo`, vigência | app + ADR-046 (cofre) + SEG-02 | `cupons` com leitura pública | Sai da leitura pública; validação só por `validar_cupom` no servidor (SEG-02) |

### 4.1 Vitrine × catálogo

O app mostra "Pizza Comum" com grupos "Tamanho" e "Escolha o sabor"; o canônico tem cada sabor como produto com preço por tamanho.
O destino guarda os **dois níveis**: o produto de vitrine (o que a tela mostra, com seus grupos) e as opções que apontam para os
produtos do catálogo (`opcoes.produto_ref_id`). Assim a cotação continua lendo grupos e opções, e a ficha técnica e a futura baixa de
estoque leem o produto real. A **view `vw_cardapio_web`** devolve o formato que o `src/lib/dados.ts` espera hoje (Passo 5).

**Os 2 sabores de diferença** (35 no app, 33 no canônico): o catálogo do app é a referência; a pizzaria confirma antes do CSV final.

### 4.2 Preço da pizza: uma fonte só

Para a cotação **nunca somar duas fontes**, o preço da pizza avulsa sai de um lugar só:

- **Preço = `precos_produto_canal.preco` do canal `WEB`, para o sabor (`produto_id`) e a variação (`variacao_id`), pelo MAIOR entre os
  sabores escolhidos** (ADR-044 (cofre)).
- A opção do grupo **"Tamanho" só escolhe a `variacao_id`**; não tem preço (`opcoes.preco` = 0). O `produtos.preco_base` da pizza de
  vitrine é 0. A opção de sabor também tem `preco` = 0: ela só aponta para o sabor.
- Adicionais ("Quer turbinar?") e bordas somam por cima (`sum`), cada um pelo seu preço no canal `WEB`.
- **Combo:** preço fechado do combo em `precos_produto_canal`; os sabores e bebidas escolhidos dentro dele não somam (ADR-046 (cofre),
  ADR-055 (cofre)).
- Hoje o app põe o preço no grupo "Tamanho" (por exemplo, Pizza Comum: R$ 36, R$ 38 e R$ 48) e os sabores a R$ 0. Na migração, cada
  sabor da categoria recebe, em cada variação, o preço do tamanho correspondente de hoje.

**Teste de equivalência (antes da carga, no Passo 4; já existe em forma executável, seção 9):** para **cada pizza avulsa e cada tamanho do app**, e para cada sabor do grupo,
o preço novo (`precos_produto_canal` `WEB`, sabor × variação) é **igual** ao preço de hoje (`preco_base` + opção do tamanho). O mesmo
para meio a meio (o maior dos dois sabores dá o valor de hoje) e para cada combo (preço fechado novo = `preco_base` de hoje).
Qualquer diferença reprova a carga.

### 4.3 Limite de sabores: uma tabela só

O limite vale **por canal e por contexto** (pizza avulsa ou pizza dentro de combo). No banco é a tabela `limites_sabores`
(`canal_id`, `contexto`, `max_sabores`); a cotação aplica o **menor** entre este teto e o `maximo` do grupo de sabores, e recusa com
`SABORES_ACIMA_DO_LIMITE` quando passa do teto (ADR-043 (cofre)). Canal sem linha nesta tabela não aceita sabor nenhum.

| Canal | Contexto | Teto | Hoje no cardápio | De onde vem |
|---|---|---|---|---|
| `WEB` (site e WhatsApp) | Pizza avulsa | **3** | Grupos com máximo **2** (24 grupos); o 3 é só o teto do canal, nada muda na tela | ADR-043 (cofre) e decisão de 02/12 registrada nele |
| `WEB` | Combo | **2 por pizza** | 2 por pizza (Combos 1 a 3); categorias podem se misturar | ADR-043 (cofre), decisão de 02/12; mistura: ADR-055 (cofre) |
| `IFOOD_PROPRIO`, `IFOOD_PARCEIRO` | Pizza avulsa e combo | **4** | Não vende pelo app (canal recusado na cotação) | ADR-043 (cofre); D10 e P6 do ADR-048 (ex-ADR-001 da Produção); iFood à parte: ADR-041 (cofre) |
| `BALCAO`, `DELIVERY` | — | sem linha | Não vendem pelo app | Entram com ADR próprio, se um dia cotarem pelo banco |

**Harmonização com o ADR-048 (ex-ADR-001 da Produção):** o D10 e a P6 ("1, 2, 3 ou 4 sabores") valem **só para o iFood**. A emenda está
registrada no fim do próprio arquivo da Produção (seção "Emendas (ADR-048 no cofre)") e no ADR-048 do cofre. O "preço = maior sabor"
do D10 vale para a pizza avulsa; no combo o preço é fechado (ADR-044 (cofre), ADR-055 (cofre)).

### 4.4 Decisões de catálogo (Alfredo, 02/12; ADR-057 (cofre))

Para a carga do Passo 2 (conciliação do DeepSeek entre o app e a Produção):

- **Frango com Cream Cheese** e **À Moda da Patroa** ganham código canônico, com ficha `PENDENTE_FICHA`.
- **Nomes diferentes para o mesmo sabor** ("Caleto's" × "Galetos", "Frango com Mussarela" × "Frango c/ Mussarela" e "À Moda do Freguês" × "À Moda do Freguês (6 ing.)"): é o mesmo sabor, um código só;
  **na tela vale o nome do app**.
- **À Moda do Freguês** continua ativa no `WEB`, com ficha pendente: emenda à D11 do ADR-048 (ex-ADR-001 da Produção).
- **"Turbine a sua pizza" e "Molhos"** são da referência, não do app: entram com status `FUTURO` e **sem preço `WEB` ativo**. O recurso
  no app é o card CAT-02.
- **Sem bairros-polo por enquanto:** `polo_id` vazio em todos; cada bairro tem a própria taxa.
- **Borda avulsa:** o preço do balcão entra como `ESTIMATIVA` (status de `precos_produto_canal`) até a pizzaria confirmar.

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
| `pedidos` | `id` (gerado **no servidor**), `canal_id`, `modalidade` (`ENTREGA`, `RETIRADA`), `bairro_id`, `endereco`, `agendado_para`, valores em centavos, `versao_dados`, `idempotency_key`, `status` | dicionário + v3.6 + ADR-042 (cofre), P3e | não tem (pedido vai pelo WhatsApp) | Nova, na P3e. O dicionário gera o `id` no cliente (offline-first, que o app não tem): no destino, o servidor gera |
| `pedido_itens` + `pedido_item_sabores` + `pedido_item_componentes` | item, `qtd_sabores` (limite por canal, ADR-043 (cofre)), preço unitário, componentes de combo | dicionário (D9, D10, P6) | linha do carrinho no navegador | Substituem `itens_pedido` com `sabor_1_id`…`sabor_3_id` e `total_partes` do v3.6 |
| `pagamentos` | `metodo`, `valor_centavos`, `status`, `order_nsu`, `transaction_nsu`, `invoice_slug`, `idempotency_key` | dicionário + P3e | não tem | Nova, na P3e. Métodos: `PIX_ONLINE`, `CARTAO_ONLINE` (crédito até 12x, ADR-047 (cofre)), `PIX_ENTREGA`, `CARTAO_ENTREGA`, `DINHEIRO_ENTREGA`, `PICPAY_WHATSAPP` (ADR-053 (cofre)) |
| `webhook_eventos` | `evento_id` único, `payload`, `recebido_em` | v3.6 + P3e | não tem | Nova, na P3e: sem duplicata por `evento_id` |
| `clientes`, `entregas`, `pedido_eventos` | PII, entrega, histórico | dicionário + v3.6 | não tem | Depois da P3e; PII só com papel autorizado (LGPD) |

**Fora do destino agora:** `faixas_cep` (sai, ADR-045 (cofre)); `fidelidade_saldos`, `avaliacoes_clientes` e `rotinas_5s_anvisa` (v3.6, etapas
futuras com ADR próprio); `adicionais_bordas` do v3.6 (substituída por produtos `borda` e `adicional`, ADR-051 (cofre)).

## 7. RLS planejada

| O quê | Visitante (`anon`) | Cliente logado | Atendente | Dono da loja | Servidor (chave secreta) |
|---|---|---|---|---|---|
| Cardápio **ativo do canal `WEB`** (`vw_cardapio_web`: categorias, produtos de vitrine, grupos, opções, preços `WEB`, variações) | lê | lê | lê | tudo | tudo |
| `lojas` (colunas públicas), `horarios`, `vw_bairros_web` (só `loja_id`, `nome`, `cidade`, `taxa` do polo e `ativo`; só bairros ativos de lojas ativas) | lê | lê | lê | tudo | tudo |
| `bairros` completos (`repasse_entregador`, `custo_logistico`, `polo_id`) | **nunca** | **nunca** | não | tudo | tudo |
| `cupons` | **não** | **não** | não | tudo | `validar_cupom` |
| Preços do **iFood** e de outros canais, `canais` (taxas e margens) | **nunca** | **nunca** | não | tudo | tudo |
| **Custos**: `insumos` (colunas de custo), **fichas**, **fornecedores**, **`parametros_custo`**, produção, compras, estoque | **nunca** | **nunca** | não (cozinha e caixa são etapa futura, com ADR próprio) | tudo | tudo |
| `mapeamento_legado` | não | não | não | tudo | tudo |
| `pedidos`, `pedido_itens`, `pagamentos` | só por função do servidor | os próprios | a própria loja | tudo | tudo |
| `fn_cotar_pedido`, `validar_cupom` | **não executa** | **não executa** | não executa | não executa | executa (ADR-042 (cofre)) |

- As tabelas-base ficam em esquemas **não expostos** pela API; o visitante só alcança as views de `public`, que já filtram
  `ativo`, `canal_id = 'WEB'` e a loja.
- Papéis: só `dono` e `atendente` (ADR 001 multi-loja (app)); `caixa`, `cozinha` e `motoboy` entram com ADR próprio (KDS e app do motoboy).
- Toda tabela tem `ENABLE ROW LEVEL SECURITY` e política por `loja_id`, com o papel lido de `membros_loja` (ADR-056 (cofre)); nenhuma
  política `using (true)` (o padrão de hoje no cardápio não é copiado).
- **Integridade entre lojas:** toda referência entre tabelas do catálogo (preço → produto, grupo → produto, opção → grupo e produto,
  ficha → produto e insumo, bairro → polo) é FK composta `(loja_id, …)`: uma linha nunca aponta para outra loja. O combo é produto
  com grupos e opções, então as mesmas FKs cobrem `combos` e `combo_itens`.
- Testes pgTAP por papel (visitante, cliente, atendente, dono, dono de **outra** loja), um por linha da tabela acima; um teste confere
  que nenhuma view pública tem coluna de custo, de repasse ou preço de outro canal. Os de cupons, custos e bairros já existem
  (seção 9).
- **`vw_bairros_web` com `security_invoker = false` (explícito) e `security_barrier = true`:** o visitante não tem acesso ao esquema
  nem à tabela `bairros`; a view é a única porta, com 5 colunas fixas (`loja_id` para o cliente filtrar a loja dele). Com
  `security_invoker = true` seria preciso abrir a tabela ao visitante (esquema, colunas e política), e um GRANT errado depois vazaria
  repasse e custo. O linter do Supabase avisa "security definer view": o aviso é esperado e fica registrado.
- **Dono da view:** role dedicada `vw_bairros_web_dono`, sem login, sem `BYPASSRLS`, sem superusuário, com `SELECT` só nas colunas que
  a view usa e política RLS própria (só linhas ativas). Nunca o `postgres`. Só bairros ativos de lojas ativas; vizinho de polo
  desativado sai da lista. O `security_barrier` só evita que o otimizador reordene predicados; não é controle de acesso.

## 8. Perguntas para a auditoria (GOV-01)

1. **Canal `WEB` novo** (aprovado, seção 2): há risco em ter o mesmo preço em `WEB` e `DELIVERY` até a pizzaria separar?
2. **Claims:** loja e papel em `app_metadata` (v3.6) ou no topo do JWT por hook (dicionário)? Qual é mais seguro com o Supabase Auth?
   **Respondida (Alfredo, 02/12, ADR-056 (cofre)):** nenhum dos dois. O papel é lido da tabela `membros_loja` (só `ativo`): desligar
   um membro vale na hora, enquanto um token com o papel pode ficar velho por até 1 h.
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

## 9. Contrato executável (pedido do Alfredo em 02/12, depois do parecer do GOV-01)

Dois arquivos nesta pasta, **fora de `supabase/migrations`** (nada os aplica por engano). Nunca rodam no projeto do Supabase; só num
Postgres local descartável.

- **`ddl-alvo-contrato.sql`:** esquema `catalogo` (não exposto), `membros_loja` com CHECK `dono`/`atendente`, `ativo` e
  `UNIQUE (loja_id, user_id)`; `precos_produto_canal` com **um preço vigente só** (exclusão sobre a vigência);
  `limites_sabores` (seção 4.3); `bairros`, `cupons`, `insumos`, `ficha_produto`, `fornecedores` e `parametros_custo` com RLS (só o
  **dono ativo** da loja da linha lê e grava) e sem nenhum privilégio para o visitante; `vw_bairros_web`; e a
  **`fn_cotar_pedido` na parte do preço dos itens**: um preço por sabor, de `precos_produto_canal` (`WEB`, sabor, variação), o maior
  entre os sabores, sem ler `opcoes.preco` do tamanho e do sabor nem `produtos.preco_base`; preço fechado no combo; códigos novos
  `PRECO_AUSENTE` e `PRECO_DUPLICADO` (ratificados em 02/12, na lista fixa da ARQ-07; emenda ao ADR-042 (cofre)). Só o servidor
  executa (`service_role`).
- **`ddl-alvo-testes.sql`:** 58 testes pgTAP. Visitante e atendente sem cupons e custos; visitante sem a tabela de bairros e sem as
  colunas de repasse e custo; dono lê e grava (controle positivo); dono de outra loja, cliente sem papel e dono com `ativo = false`
  não leem; papéis `caixa`, `cozinha` e `motoboy` recusados; segundo preço vigente recusado; **equivalência com o app em 631 casos**
  gerados do `src/data/cardapio.json` (37 sabores × 3 tamanhos, todos os pares meio a meio, adicionais, 4 combos e 12 bebidas), com o
  preço esperado calculado pela própria função do app (`linePrice`); maior sabor sem soma; 3 sabores aceitos e 4 recusados no `WEB`;
  combo com teto de 2 por pizza; categorias misturadas na pizza avulsa; preço ausente e duplicado (sabor e combo).
- **Resultado em 02/12/2026** (Postgres 16.16 em Docker, pgTAP do PGDG, container apagado no fim): **58 de 58 passaram**. Teste de
  mutação: trocando "o maior" por "soma dos sabores", 5 testes falham; somando o preço da opção de tamanho, 1 falha.
- **Diferença em relação ao Supabase:** num Postgres puro não existem os papéis `anon`, `authenticated` e `service_role` nem
  `auth.uid()`/`auth.jwt()`; a seção 0 do contrato cria cópias iguais às do Supabase só quando faltam.
- **Decidido em 02/12 (pergunta 2, ADR-056 (cofre)):** o contrato lê o papel em `membros_loja` (com `ativo`), e não do JWT
  (seção 1). Assim, desligar um membro vale na consulta seguinte, sem esperar o token expirar (até 1 h).
- **O que o contrato não cobre ainda:** frete, cupom, taxa de serviço e horário (o resto da ARQ-07), pedidos, pagamentos, estoque e a
  `vw_cardapio_web`. A ligação das bebidas escolhidas no combo ("coca", "guarana") aos produtos `b4` e `b6` é do Passo 2
  (`mapeamento_legado`).

### Revisão 2 (02/12, depois do segundo parecer do GOV-01)

O Alfredo aceitou todos os achados de `ddl-alvo-parecer-gov01-r2.md`. O que mudou no contrato e nos testes:

- **`vw_bairros_web`:** só bairros ativos de lojas ativas; `loja_id` na view; polo só da mesma loja (FK composta); vizinho de polo
  desativado sai. Dono: role `vw_bairros_web_dono` (sem login, sem `BYPASSRLS`, `SELECT` só nas colunas usadas, RLS própria). O
  `CREATE` em `public`, que o Postgres exige para trocar o dono, é dado e tirado na mesma hora.
- **FKs compostas por loja** em preços, grupos, opções (inclusive `produto_ref_id`, que cobre os itens dos combos), fichas e polo.
- **Limites da `fn_cotar_pedido`** (códigos ratificados em 02/12, ADR-042 (cofre)): até **30 itens** (`ITENS_DEMAIS`, aprovado;
  pedido maior vai pelo WhatsApp), quantidade de **1 a 20** (`QUANTIDADE_INVALIDA`, aprovado; antes era até 50), até **16
  seleções por item** (`SELECOES_DEMAIS`; o máximo de cada grupo continua com `SELECAO_INVALIDA`). O 16 é o máximo real mais folga:
  Combo 3 com 8 escolhas hoje (3 pizzas × 2 sabores + 2 refrigerantes), 11 com uma borda por pizza; folga +5 (confirmada pelo Alfredo em 02/12), que cabe
  um combo de 4 pizzas com borda (14). Pizza avulsa: 5 hoje, 7 com o teto de 3 sabores do `WEB` e a borda. O `cardapio.json` e o
  `seed.sql` dão o mesmo máximo; um teste de catálogo impede que o limite fique abaixo do maior item. Item sem `produto_id` passa a ser `ENTRADA_INVALIDA` (antes escapava do teste de tipo).
  `p_agora` continua só para testes.
- **Comentário do `security_barrier`** corrigido: evita reordenar predicados, não é controle de acesso.
- **Testes de endpoint** (chave ausente ou inválida, chamada do navegador, resposta sem custo nem repasse) foram para a lista da
  ARQ-07 (`arq-07-plano.md`, seção 7), não para o contrato.
- **Testes: 103** (eram 58; 101 na revisão 2 e mais 2 da conta das escolhas, 02/12). Novos: bairro desativado, vizinho de polo desativado, loja desativada, cada loja com os seus bairros;
  dono da view e privilégios dela (não lê repasse nem custo; a RLS vale para ela); membro desligado entre duas chamadas; 10
  referências entre lojas (9 recusadas e 1 controle positivo); array de 10.000 itens, 30 e 31 itens, 10 e 11 seleções, dois
  tamanhos, quantidade 20 e 21, item que não é objeto, item sem produto, produto de outra loja; `p_agora` nulo, fuso da loja (São
  Paulo e Manaus) e limites exatos de início e fim da vigência.
- **Testes antigos ajustados aos dados novos** (nenhum afrouxado): a leitura da view pelo visitante filtra `loja_id` da CP-MATRIZ;
  "dono de outra loja: 0 bairros" passou a "0 bairros da CP-MATRIZ", com um teste novo de que ele vê só o bairro da loja dele.
- **Resultado em 02/12/2026** (Postgres 16 em Docker, container apagado no fim): **101 de 101**; com o limite de 16 escolhas,
  **103 de 103**. Mutação: limite de volta a 10 → 2 falhas (16 escolhas e o item mais longo do catálogo). Mutações: dono da view de volta ao
  `postgres` → 1 falha; FK simples no preço → 1 falha; sem o teto de 30 itens → 2 falhas; sem o filtro de bairro ativo **e** sem a
  RLS da role da view → 3 falhas (só sem o filtro, a RLS da role ainda segura: são duas camadas).

## 10. Migrations reais da Fase 1 (etapa 4, 03/12; PR da etapa 4, sem aplicar)

O contrato virou cinco migrations em `supabase/migrations/` (`20261203200001` a `…005`), mais a carga
`supabase/carga/carga_staging.sql` e os testes `supabase/tests/fase1_*.sql`. Só acrescentam: o modelo novo fica no esquema
`catalogo`, e o `public` de hoje ganha apenas `loja_id` anulável (ARQ-02, primeira parte). Nada aplicado antes da auditoria
do GOV-01 e do OK do Alfredo; histórico, push e carga só pelo roteiro `scripts/banco/supabase-alvo.sh` (conexão explícita,
nunca `supabase link`; `supabase/reparo-historico.md`).

**Limite conhecido da fase de expandir (fica para a fase de contrair, com ADR e teste próprios):**

- `public.horarios` tem chave primária `(dia, posicao)`, **sem a loja**. Com o `loja_id` acrescentado, a primeira loja
  funciona, mas uma **segunda loja não consegue cadastrar o mesmo dia e posição** (a chave recusa). A `salvar_loja`
  multi-loja já apaga e grava só os horários da loja dela; o que falta é a chave virar `(loja_id, dia, posicao)`
  (`catalogo.horarios` já nasce com essa chave).
- Pelo mesmo motivo, `public.loja` continua com a linha única (`id boolean` com `check (id)`): uma segunda loja não cabe
  nela. O `loja_id` com `unique` só liga a linha de hoje à CP-MATRIZ.
- `loja_id` continua anulável e as políticas do `public` continuam por `is_admin()`; `NOT NULL`, chaves com a loja e
  políticas por loja entram juntos na fase de contrair.

