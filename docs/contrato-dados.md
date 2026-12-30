# Contrato de dados: cardápio, preço e checkout (fonte única da verdade)

> **Guardião:** Claude Code (repositório `alfredsiteloja`). Decisão do Alfredo em 15/12/2026.
> Toda mudança de schema, tabela, RLS ou regra de negócio do backend atualiza este arquivo **no mesmo commit/PR**.
> O Alfredo repassa a versão nova ao OpenBot (`test.referencia`). O OpenBot e os agentes dele, incluindo o Alfa,
> orquestrador do OpenBot, não editam este arquivo: pedido de mudança vai por relatório técnico (AGENTS.md §7.1 do
> `test.referencia`).

| Campo | Valor |
|---|---|
| Versão | 1.7 (21/12/2026) |
| Ambiente descrito | **Retrato da homologação conferido em 15/12, sujeito à reconciliação da deriva detectada depois** (card DRIFT-HOM-01): Supabase de homologação, esquema `public` (8 tabelas). A produção não é descrita aqui. |
| Conferido contra | catálogo do banco (`information_schema`, `pg_constraint`, `pg_policies`), em transação só leitura, em 15/12 |
| Regras de negócio | `src/lib/pricing.ts`, `src/lib/checkout.ts`, `src/lib/hours.ts`, `src/lib/menu.ts` (seguem a v5, ADR-038) |
| Leitura do app | `src/lib/cardapioSupabase.ts` |

Em caso de conflito entre este arquivo e o código de `src/lib`, **vale o código**, e este arquivo é corrigido.

> **Retrato de 15/12.** O que este arquivo diz sobre a homologação (tabelas, RLS, o que existe e o que não existe) vale
> para a conferência de 15/12. Depois dela foi detectada deriva na homologação (migrations aplicadas fora da `main`,
> 17/12). Objetos que apareceram depois não fazem parte deste contrato até a reconciliação (DRIFT-HOM-01) e um PR na
> `main` com versão nova deste arquivo.

---

## 1. Acesso

Comportamento do app atual (`src/lib/cardapioSupabase.ts` e `src/lib/dados.ts`), conferido em 17/12:

| Item | Regra |
|---|---|
| API | PostgREST: `${SUPABASE_URL}/rest/v1/<tabela>`, só `GET` |
| Onde lê | no servidor do app (Next.js), com cache de até 60 s; se o banco falhar ou vier vazio, o app usa o cardápio salvo no projeto |
| Chave | **só a chave pública** (publishable/anon), enviada no header `apikey` e também no `Authorization`; nenhuma outra chave |
| Proibido no front | chave de serviço, chave secreta, URL de conexão direta ao banco, URL ou chave da produção |
| Operações do visitante (`anon`) | **só leitura**. Nenhuma escrita. |
| Loja | hoje há uma loja só (`LOJA_ID = 00000000-0000-0000-0000-000000000001`, `uuid`); as consultas do app não filtram por loja. Com uma segunda loja, o filtro por `loja_id` passa a ser obrigatório em toda consulta |
| Ordenação | toda lista ordena por `posicao.asc` (horários: `dia.asc,posicao.asc`) |
| Limite | PostgREST devolve até 1000 linhas por padrão; hoje a maior tabela (`opcoes`) tem menos de 300 |

A URL e a chave pública vêm da configuração do app (variável de ambiente), nunca escritas no código ou no repositório.

## 2. RLS e o que o OpenBot pode usar (estado da homologação em 15/12)

Em todas as 8 tabelas a RLS está **habilitada**. Para o OpenBot, valem só estes recursos:

| Recurso | Papel | Operação permitida |
|---|---|---|
| `loja`, `categorias`, `produtos`, `grupos_opcoes`, `opcoes`, `bairros`, `horarios` | visitante (`anon`) | só leitura (`SELECT`), pelas consultas da seção 8 |
| view `vw_bairros_web` | visitante (`anon`) | só leitura (`SELECT`) |
| qualquer escrita (`INSERT`, `UPDATE`, `DELETE`) | — | nenhuma pela chave anon; escrita só pelo painel administrativo, com usuário administrador |

Fora desta tabela, nada é usado pelo OpenBot sem uma versão nova deste contrato. O front filtra `ativo=eq.true` onde a
coluna existe.

Há duas correções de segurança pendentes. Os detalhes ficam no registro interno do cofre; aqui, só o comportamento:

| Card | Estado atual | Correção prevista |
|---|---|---|
| SEG-02 | A validação de cupons ocorre no navegador. | Restringir a leitura pública aos cupons ativos na etapa parcial e migrar a validação para o servidor. |
| SEG-04 | A revisão dos privilégios de uma função administrativa está pendente. | Restringir a execução aos papéis previstos e preservar o fluxo administrativo. |

Cada uma, quando aplicada, gera uma nova versão deste arquivo.

## 3. Relações

```
loja (loja_id) ─┬─ categorias ── produtos ── grupos_opcoes ── opcoes
                ├─ bairros
                ├─ cupons
                └─ horarios
```

- `produtos.categoria_id → categorias.id` (ON DELETE CASCADE)
- `grupos_opcoes.produto_id → produtos.id` (ON DELETE CASCADE)
- `opcoes.grupo_id → grupos_opcoes.id` (ON DELETE CASCADE)
- `loja_id` de todas as 8 tabelas → `catalogo.lojas.id` (esquema não exposto pela API)

## 4. Tabelas

Tipos do Postgres. "Obrig." = `NOT NULL`. `numeric` chega no JSON como número (ex.: `54.99`); os valores em R$ são
`numeric(10,2)`.

### 4.1 `loja` (uma linha por loja)

Chave: `id boolean` (sempre `true`; restrição `CHECK (id)`). `loja_id` é `UNIQUE`. Use `loja_id` para filtrar.

| Coluna | Tipo | Obrig. | Padrão | Nota |
|---|---|---|---|---|
| id | boolean | sim | `true` | não usar como chave |
| loja_id | uuid | não | | filtro |
| nome | text | sim | | |
| tagline | text | sim | `''` | |
| endereco | text | sim | `''` | |
| telefone | text | sim | `''` | |
| whatsapp | text | sim | `''` | só dígitos, com DDI |
| instagram | text | sim | `''` | |
| logo_id | text | não | | id da imagem |
| atende_salao | boolean | sim | `true` | |
| atende_retirada | boolean | sim | `true` | |
| atende_delivery | boolean | sim | `true` | |
| cidades | text | sim | `''` | texto livre |
| pedido_minimo | numeric | sim | `0` | ≥ 0 |
| taxa_servico | numeric | sim | `0` | ≥ 0 |
| entrega_min / entrega_max | integer | sim | `30` / `60` | minutos |
| retirada_min / retirada_max | integer | sim | `0` / `30` | minutos |
| fuso | text | sim | `America/Sao_Paulo` | |

### 4.2 `categorias`

Chave: `id text`.

| Coluna | Tipo | Obrig. | Padrão | Nota |
|---|---|---|---|---|
| id | text | sim | | |
| ordem | integer | sim | `0` | **legado**: tem valor repetido (5) e não tem o 8. Não usar. |
| posicao | integer | sim | `0` | **ordenar por esta** |
| titulo | text | sim | | |
| blurb | text | sim | `''` | `''` = sem subtítulo |
| loja_id | uuid | não | | |

O app ordena por `ordem` e desempata por `posicao`; nos dados de hoje o resultado é idêntico a ordenar só por `posicao`
(conferido em 15/12). Se divergirem um dia, vale `posicao` e o app é corrigido.

### 4.3 `produtos`

Chave: `id text`.

| Coluna | Tipo | Obrig. | Padrão | Nota |
|---|---|---|---|---|
| id | text | sim | | |
| categoria_id | text | sim | | FK |
| posicao | integer | sim | `0` | ordem dentro da categoria |
| titulo | text | sim | | |
| descricao | text | sim | `''` | |
| preco_base | numeric | sim | `0` | ≥ 0. **Entra no cálculo** (seção 5) |
| preco_a_partir | numeric | sim | `0` | ≥ 0. **Só exibição no card** (seção 5.4) |
| arte | text | sim | `pizza-classic` | desenho de reserva quando não há foto |
| imagem_id | text | não | | foto antiga |
| imagem_id_nova | text | não | | foto nova; tem prioridade |
| sem_fundo | boolean | não | | foto recortada |
| esgotado | boolean | sim | `false` | card desabilitado, não abre o modal |
| tag | text | sim | `''` | selo |
| loja_id | uuid | não | | |

Produto sem grupos é compra direta (ausência de grupos não é erro).

### 4.4 `grupos_opcoes`

Chave: `id text`.

| Coluna | Tipo | Obrig. | Padrão | Restrição |
|---|---|---|---|---|
| id | text | sim | | |
| produto_id | text | sim | | FK |
| posicao | integer | sim | `0` | ordem das etapas no modal |
| titulo | text | sim | | |
| minimo | integer | sim | `0` | ≥ 0 |
| maximo | integer | sim | `1` | ≥ 1 e `minimo ≤ maximo` |
| modelo_preco | text | sim | `sum` | **`sum`, `max` ou `avg`** (CHECK) |
| fracionado | boolean | sim | `false` | sabores divididos (meio a meio) |
| loja_id | uuid | não | | |

### 4.5 `opcoes`

Chave composta: **(`grupo_id`, `id`)**. O `id` se repete entre grupos (o mesmo sabor em vários produtos): nunca use só
`id` como chave ou `key` de lista.

| Coluna | Tipo | Obrig. | Padrão | Restrição |
|---|---|---|---|---|
| grupo_id | text | sim | | FK |
| id | text | sim | | |
| posicao | integer | sim | `0` | |
| titulo | text | sim | | |
| descricao | text | sim | `''` | |
| preco | numeric | sim | `0` | ≥ 0 |
| esgotado | boolean | sim | `false` | opção desabilitada |
| imagem_id | text | não | | |
| imagem_id_nova | text | não | | |
| sem_fundo | boolean | não | | |
| loja_id | uuid | não | | |

### 4.6 `bairros`

Chave: `id text`.

| Coluna | Tipo | Obrig. | Padrão | Restrição |
|---|---|---|---|---|
| id | text | sim | | |
| posicao | integer | sim | `0` | |
| cidade | text | sim | `''` | agrupar por cidade |
| nome | text | sim | | |
| taxa | numeric | sim | `0` | ≥ 0; taxa de entrega em R$ |
| ativo | boolean | sim | `true` | listar só `ativo=eq.true` |
| loja_id | uuid | não | | |

### 4.7 `cupons`

Chave: `codigo text`.

| Coluna | Tipo | Obrig. | Padrão | Restrição |
|---|---|---|---|---|
| codigo | text | sim | | `codigo = upper(codigo)` |
| posicao | integer | sim | `0` | |
| tipo | text | sim | | `percentual`, `valor` ou `frete` |
| valor | numeric | sim | `0` | ≥ 0 (`frete`: 0) |
| rotulo | text | sim | `''` | texto pronto para exibir |
| ativo | boolean | sim | `true` | |
| loja_id | uuid | não | | |

### 4.8 `horarios`

Chave composta: (`dia`, `posicao`).

| Coluna | Tipo | Obrig. | Restrição | Nota |
|---|---|---|---|---|
| dia | smallint | sim | 0 a 6 | **0 = domingo**, 1 = segunda … 6 = sábado (igual a `Date.getDay()`) |
| posicao | integer | sim | | várias faixas no mesmo dia |
| inicio | text | sim | `HH:MM` 24 h | |
| fim | text | sim | `HH:MM` 24 h | `fim ≤ inicio` = a faixa passa da meia-noite |
| loja_id | uuid | não | | |

## 5. Preço do item (`modelo_preco`)

Fonte: `src/lib/pricing.ts` (`groupPrice`, `linePrice`, `groupError`, `isValid`, `alternarOpcao`).

### 5.1 Preço de um grupo

```
groupPrice(precos, modelo):
  precos vazio  → 0
  'sum'         → soma dos preços das opções escolhidas
  'max'         → o maior preço entre as opções escolhidas
  'avg'         → média dos preços das opções escolhidas
  outro valor   → ERRO DE DADOS (não calcular; tratar como falha do cardápio)
```

O banco impede outro valor (CHECK). O erro é uma trava do front contra dado inesperado. (O app de hoje cai em `sum`
nesse caso, que o CHECK torna impossível.)

### 5.2 Preço unitário e da linha

```
unitario = preco_base + Σ (para cada grupo do produto) groupPrice(preços das opções escolhidas no grupo, modelo_preco)
linha    = unitario × qtd
```

- `preco_base` **sempre** entra, mesmo quando o produto tem grupos (as opções somam ao preço base).
- `preco_a_partir` **nunca** entra no cálculo.
- `qtd` mínima é 1 (o "−" para no 1; o item sai pelo botão remover).
- Cada "adicionar" cria uma **linha nova** no carrinho, sem juntar com uma igual.

### 5.3 Seleção válida

- Para cada grupo: `minimo ≤ escolhidas ≤ maximo`. Mensagens do app: `Escolha N` (quando `minimo = maximo`),
  `Escolha ao menos N`, `No máximo N`.
- O item só entra no carrinho com **todos** os grupos válidos.
- Grupo com `maximo = 1`: escolher outra opção **troca** a anterior. Grupo cheio: a escolha a mais é ignorada.
  Tocar numa opção já escolhida a desmarca.
- Opção ou produto `esgotado` não pode ser escolhido.
- `fracionado = true` com 2 ou mais escolhas: cada sabor sai no pedido como `1/n <título>` (ex.: `1/2 Calabresa`).
  Com `modelo_preco = max`, cobra o sabor mais caro.

### 5.4 Preço exibido no card (só exibição)

```
preco_a_partir > 0  →  "a partir de " + preco_a_partir
senão               →  preco_base
```

## 6. Totais do pedido

Fonte: `src/lib/checkout.ts` (`calcularTotais`, `validarCupom`).

```
subtotal  = Σ linhas
frete     = modo = delivery ? taxa do bairro escolhido : 0        (retirada e salão: 0)
desconto  = cupom 'percentual' → subtotal × valor / 100
            cupom 'valor'      → min(valor, subtotal)
            cupom 'frete'      → 0, e o frete vira 0
servico   = carrinho com ao menos 1 linha ? loja.taxa_servico : 0
total     = max(0, subtotal − desconto) + frete + servico
falta     = max(0, loja.pedido_minimo − subtotal)                 (pedido mínimo: compara o subtotal ANTES do desconto)
```

- O desconto vale só sobre os itens: **frete e taxa de serviço não são descontáveis**.
- Cupom: o código digitado passa por `trim()` e `toUpperCase()` e é comparado com `codigo`. Só cupom `ativo`.
  Mensagens do app: `Cupom não encontrado ou expirado.` (inexistente **ou** inativo, mesma mensagem) e
  `Este cupom só vale para entrega.` (cupom `frete` fora do delivery).
- Um cupom por pedido.

### 6.1 Arredondamento (regra única)

1. **Nenhum arredondamento no meio do cálculo.** Somas, `max`, `avg`, percentual e total são calculados com o valor
   cheio.
2. **Arredonda só na exibição**, com 2 casas: `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`
   (é o `brl()` do app).
3. Quem quiser calcular em centavos inteiros pode, desde que **não arredonde** o resultado do percentual nem da média
   antes do total (guarde a fração até exibir).

Hoje só o percentual pode gerar fração de centavo (`avg` não está em uso). Caso raro e conhecido: num empate exato de
meio centavo, duas implementações podem diferir em R$ 0,01. Até existir cálculo no servidor (ARQ-07), **o valor que vale
é o da mensagem do WhatsApp gerada pelo app**.

## 7. Horário de funcionamento

Fonte: `src/lib/hours.ts` (`statusLoja`).

- Calcular "aberto agora" no fuso de `loja.fuso`, nunca no fuso do aparelho.
- Aberta se o horário atual está dentro de alguma faixa de hoje, **ou** dentro de uma faixa de ontem que passa da
  meia-noite (`fim ≤ inicio` e agora ≤ `fim`).
- Com a loja fechada, o pedido é aceito como **agendado** para a próxima abertura.

## 8. Consultas de leitura

As consultas que o app faz hoje, todas por `GET`, com a chave pública (seção 1):

```text
loja        loja?select=nome,tagline,endereco,telefone,whatsapp,instagram,logo_id,atende_salao,atende_retirada,
              atende_delivery,cidades,pedido_minimo,taxa_servico,entrega_min,entrega_max,retirada_min,retirada_max,fuso
cardapio    categorias?select=id,ordem,posicao,titulo,blurb,
              produtos(id,posicao,titulo,descricao,preco_base,preco_a_partir,arte,imagem_id,imagem_id_nova,sem_fundo,esgotado,tag,
                grupos_opcoes(id,posicao,titulo,minimo,maximo,modelo_preco,fracionado,
                  opcoes(id,posicao,titulo,descricao,preco,esgotado,imagem_id,imagem_id_nova,sem_fundo)))
            &order=posicao.asc&produtos.order=posicao.asc
            &produtos.grupos_opcoes.order=posicao.asc&produtos.grupos_opcoes.opcoes.order=posicao.asc
bairros     bairros?select=id,posicao,cidade,nome,taxa,ativo&order=posicao.asc
horarios    horarios?select=dia,posicao,inicio,fim&order=dia.asc,posicao.asc
```

- Peça sempre a lista explícita de campos (nunca `select=*`).
- **Bairros:** a consulta traz ativos e inativos; o app mostra só os ativos.
- **Cupons:** comportamento atual mantido sem alteração até a SEG-02 (o app lê a lista de cupons e a validação acontece
  no navegador). Não é um recurso para o OpenBot usar (seção 2); o destino é a validação no servidor (seção 9).
- Quando houver uma segunda loja, cada consulta ganha `&loja_id=eq.<LOJA_ID>` (no embed, também nos níveis internos).

## 8a. Painel administrativo

Comportamento do painel do app (`/admin`), só com usuário **administrador autenticado**:

- Entrada por e-mail e senha no Supabase Auth; sem sessão, ou sem papel de administrador conferido no banco, o painel não
  abre.
- Leituras com a sessão do administrador: dados da loja, horários, categorias, produtos, bairros e cupons.
- Alterações só pelo painel, com administrador, por rotina do banco que confere o papel; nunca pela chave pública.
- Nada do painel é usado pelo front público nem pelo OpenBot sem uma versão nova deste contrato.

## 8b. Pedidos e pagamentos: estrutura interna (não é recurso do OpenBot)

Descreve o que as migrations da `main` criam, não uma leitura nova da homologação (o retrato de 15/12 continua valendo
para o resto deste arquivo). **Nada muda para o front público, para o painel nem para o OpenBot:** nenhuma leitura ou
escrita nova fica disponível pela chave pública nem com a sessão de administrador.

**Tabelas** (migration `20261215090001`), no esquema `catalogo`, que a API não expõe:

| Tabela | Guarda |
|---|---|
| `catalogo.pedidos` | pedido: modalidade (`ENTREGA` ou `RETIRADA`), totais em centavos, status e dados do cliente |
| `catalogo.itens_pedido` | itens do pedido, com quantidade de 1 a 20 e valores em centavos |
| `catalogo.tentativas_pagamento` | cada tentativa de pagamento de um pedido, com o status |
| `catalogo.eventos_pagamento` | avisos recebidos do provedor de pagamento, sem repetição (`evento_id` único) |

- **Acesso:** RLS habilitada e forçada, sem nenhuma política; `anon`, `authenticated` e `service_role` não têm privilégio
  direto nas quatro tabelas.
- **Funções internas** (`catalogo.criar_pedido`, `registrar_tentativa_pagamento`, `registrar_evento_pagamento`,
  `atualizar_status_pagamento`): só o `service_role` executa, ou seja, só o servidor.
- **Dado pessoal:** nome e endereço do cliente ficam em `catalogo.pedidos`. Nunca vão para o front, para relatório nem para
  dado de teste.
- **Status do pedido:** `aguardando_pagamento`, `pago`, `recusado`, `cancelado`, `expirado`, `estornado`. **Da tentativa:**
  `pendente`, `pago`, `recusado`, `cancelado`, `expirado`, `estornado`, `em_analise`.
- **Cupons do esquema `catalogo`** (não é a tabela `cupons` da seção 4.7, que não muda): cupom ativo passa a exigir
  categoria, pedido mínimo e validade; os ativos sem algum desses campos são desativados pela migration.
- O fluxo de checkout de pagamento continua não existindo para o front (seção 9).

**Funções no esquema `public`** (migration `20261215234239`): `criar_pedido`, `registrar_tentativa_pagamento`,
`registrar_evento_pagamento`, `atualizar_status_pagamento` e `ler_pedido_por_external_reference`.

- São pontes para o servidor chamar as funções internas do esquema `catalogo` pela API.
- **Só o `service_role` executa.** `anon` e `authenticated` (inclusive o administrador) recebem erro de permissão.
- Estar no esquema `public` **não** faz delas recurso do OpenBot: a lista de funções liberadas continua vazia
  (`GOVERNANCE.md`, seção 2).
- **Duplicidade intencional:** a migration `20261216000001` repete este mesmo SQL, byte a byte. As duas ficam porque as duas
  estão no histórico do banco; aplicar a segunda depois desta não muda nenhuma função.
- **Repetição registrada** (migrations `20261216000001` e `20261216000002`): a `20261216000001` é a duplicidade
  descrita acima. A `20261216000002` não cria nem altera objeto e passa mesmo se faltar alguma das 5 funções do `catalogo`:
  não vale como prova de que a sequência está completa. A prova é o teste `supabase/tests/onda_pontes_acl_test.sql`,
  que reprova se faltar qualquer uma das funções.

**Dono dedicado e leitura restrita** (migration `20261221120001`, card ONDA-ACL-01; **ainda não aplicada**: só depois de
fechada a DRIFT-HOM-01 e com OK do Alfredo):

- As 10 funções (as 5 do `catalogo` e as 5 pontes do `public`) passam a pertencer a um papel próprio, sem login e sem
  atributo de poder. Quem pode executá-las não muda: só o `service_role`.
- Esse papel deixa de ler todas as tabelas do `catalogo`. Fica só com as colunas que as funções usam nas quatro tabelas
  acima, e com o identificador e o código da loja, que as políticas usam. Nenhuma exclusão.
- **Políticas de RLS novas, só para esse papel:** pedidos só da loja matriz do MVP; itens e tentativas só de pedido
  visível; avisos do provedor só de tentativa visível ou sem tentativa. Nenhuma política libera todas as linhas.
- Para o front, o painel e o OpenBot nada muda: as quatro tabelas continuam sem acesso pela chave pública nem pela
  sessão de administrador.

## 9. Fora deste contrato (ausente do retrato de 15/12)

Esta seção se limita ao retrato de 15/12: lista o que não existia na homologação naquela conferência. Não afirma nada
sobre o estado atual da homologação, que tem deriva posterior a reconciliar (DRIFT-HOM-01); objeto que exista lá hoje
sem estar na `main` continua fora deste contrato.

- Cálculo do preço no servidor (`fn_cotar_pedido_web`, card ARQ-07). Hoje o preço é calculado só no front.
- Validação de cupom no servidor (destino da SEG-02). Hoje o cupom é validado no front.
- "Cupom de uso único por aparelho": estado atual, regra só do front, sem garantia no servidor; correção prevista,
  limite de uso no servidor (card ADM-CUPONS), depois do modelo de pedidos.
- Feedback e relatos de erro não passam pelo banco (AGENTS.md §7.5 do `test.referencia`).
- Fluxo de checkout de pagamento, com o gateway definido em ADR: ainda não existe rota no backend, só a estrutura interna
  da seção 8b e, desde a versão 1.5, módulos do servidor em `src/lib/payments` (tipos, validação da entrada e da
  cotação, conferência do aviso de pagamento), sem rota e sem gravação. O front não chama esses módulos nem o gateway.
  Regras já fixadas neles, para quando a rota existir: nenhum preço vem do cliente (o total é o da cotação do
  servidor, com a taxa de serviço de R$ 0,99 e mínimo de R$ 1,00); online, só Pix e crédito; o pedido só fica pago com
  o pagamento consultado no gateway e conferido (referência, valor, moeda, vendedor, meio e parcelas); um aviso repetido
  não é aplicado duas vezes.
- **Parcelamento no crédito** (desde a versão 1.6, nos mesmos módulos): 1x sempre; o máximo depende do **total
  efetivamente cobrado** (produtos, frete e taxa, menos descontos), sem contar os juros, que são do comprador:

  | Total cobrado | Máximo |
  |---|---|
  | abaixo de R$ 50,00 | 1x (sem parcelamento) |
  | de R$ 50,00 a R$ 150,00 | 3x |
  | de R$ 150,01 a R$ 300,00 | 5x |
  | acima de R$ 300,00 | 6x |

  A partir de R$ 50,00, as opções vão de 2x até o máximo da faixa, além do 1x. O total mínimo para parcelar é
  **R$ 50,00**, valor definitivo (decisão do Alfredo, 23/12/2026). O comportamento do gateway (limite respeitado e juros com o
  comprador) ainda será confirmado nos testes do card MP-04.

Quando qualquer um destes entrar, este arquivo ganha uma nova versão.

## Histórico

| Versão | Data | Mudança |
|---|---|---|
| 1 | 15/12/2026 | Primeira versão: schema da homologação conferido no catálogo, regras de `src/lib`, RLS de hoje, SEG-02 e SEG-04 como correções previstas; consultas com lista explícita de campos e sem consulta pronta de cupons. |
| 1.1 | 18/12/2026 | Parecer GOV-01 de 18/12: o arquivo se identifica como retrato da homologação conferido em 15/12, sujeito à reconciliação da deriva detectada depois (DRIFT-HOM-01); §9 delimitada a esse retrato. Sem mudança de schema, RLS ou regra. |
| 1.2 | 19/12/2026 | PR da `20261215090001`: seção 8b com as 4 tabelas internas de pedidos e pagamentos (RLS forçada sem política, funções só do `service_role`) e a regra nova dos cupons do `catalogo`. Nenhum recurso novo para o front, o painel ou o OpenBot. |
| 1.3 | 19/12/2026 | PR da `20261215234239`: seção 8b com as 5 funções-ponte no `public`, executáveis só pelo `service_role`, e a duplicidade intencional com a `20261216000001`. Nenhum recurso novo para o front, o painel ou o OpenBot. |
| 1.4 | 20/12/2026 | PR da `20261216000001` e da `20261216000002`: seção 8b registra a repetição da `20261215234239` e que a `20261216000002` não muda objeto nem prova que as funções existem (a prova é o teste pgTAP). Nenhum recurso novo para o front, o painel ou o OpenBot. |
| 1.5 | 21/12/2026 | Checkout, PR A: seção 9 registra os módulos do servidor em `src/lib/payments` (sem rota, sem gravação) e as regras que eles fixam. Sem mudança de schema nem de RLS. Nenhum recurso novo para o front, o painel ou o OpenBot. |
| 1.6 | 23/12/2026 | Checkout, PR A2: seção 9 troca o "até 12x" provisório pelo parcelamento por faixa do total cobrado (3x, 5x e 6x), com juros do comprador e total mínimo para parcelar de R$ 50,00. Sem mudança de schema nem de RLS. Nenhum recurso novo para o front, o painel ou o OpenBot. |
| 1.7 | 21/12/2026 | ONDA-ACL-01 (`20261221120001`, ainda não aplicada): seção 8b com o dono dedicado das 10 funções, a leitura restrita às colunas usadas e as políticas de RLS só desse papel, limitadas à loja matriz. Quem executa as funções não muda. Nenhum recurso novo para o front, o painel ou o OpenBot. |
