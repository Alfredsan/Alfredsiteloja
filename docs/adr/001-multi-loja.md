# ADR 001 — Suporte a várias lojas

- **Status:** proposto (aguarda OK do Alfredo). Nada foi aplicado no Supabase.
- **Data:** 16/10/2026
- **Tarefa:** ARQ-01 (branch `claude/arq-01`)
- **Decide antes de:** 006 (aplicar a migração da loja)

## Contexto

O app foi escrito para uma loja só: a Pizzaria Chefe Paulista. Hoje o banco e o código
assumem isso em vários pontos. Lista feita lendo `supabase/migrations/`, `supabase/seed.sql`,
`src/lib/` e `src/app/admin/`:

### No banco (`supabase/migrations/`)

| O que assume uma loja só | Onde |
|---|---|
| `loja` é linha única (`id boolean primary key default true check (id)`) | `20261005120000_cardapio.sql` |
| `salvar_loja` atualiza "a" loja sem filtro (`where id`) e apaga todos os `horarios` (`delete … where true`) | `20261009120000_salvar_loja.sql` |
| `horarios` tem chave `(dia, posicao)`, sem loja | `cardapio.sql` |
| `categorias`, `produtos`, `grupos_opcoes` e `opcoes` têm chave `text` global (ex.: `promocoes`, `combo-1`): dois restaurantes com o mesmo id colidem | `cardapio.sql` |
| `bairros` (taxa por bairro) e `cupons` (`codigo` é chave) são globais | `cardapio.sql` |
| `is_admin()` é global: quem é admin é admin de tudo | `cardapio.sql` |
| RLS dá escrita a todo admin; não há papel por loja | `cardapio.sql` |
| `seed.sql` é gerado de `src/data/cardapio.json`, sem loja | `scripts/gerar-seed.mjs` |

### No código (`src/lib/`, `src/app/admin/`)

| O que assume uma loja só | Onde |
|---|---|
| `carregarCardapio()` não recebe loja: sempre lê a linha `loja` e o cardápio global | `src/lib/dados.ts` |
| `buscarCardapioSupabase` pega `r.loja[0]` e espera exatamente uma loja | `src/lib/cardapioSupabase.ts` |
| Fallback `cardapio.json` é o cardápio de uma loja só | `src/lib/dados.ts` |
| Fuso `America/Sao_Paulo` fixo como padrão | `src/lib/hours.ts`, `src/lib/validarLoja.ts` (2 lugares) |
| Horário de funcionamento é global (`horarios`) | `src/lib/hours.ts` |
| Pedido agendado: regra "próxima abertura" é só da loja única | `src/lib/hours.ts` (`proximaAbertura`) |
| Regra de meio a meio em código: `sum`, `max`, `avg` e `fracionado` | `src/lib/pricing.ts`, `src/types/cardapio.ts`, CHECK em `grupos_opcoes.modelo_preco` |
| Taxa por bairro: `regiao.taxa` vem da tabela global `bairros` | `src/lib/checkout.ts` |
| Mensagem do WhatsApp usa o número da única linha `loja` | `src/components/cart/CartDrawer.tsx` |
| Painel: `admin/loja` faz `from('loja').limit(1)`, e `salvar_loja` grava a linha única | `src/app/admin/loja/` |
| Não há pedidos gravados (T27 ainda não existe), então não há tabela de pedidos a migrar | — |

## Decisão proposta

1. **Tabela `lojas`** (id uuid, nome, slug, fuso, whatsapp e demais campos da `loja` atual).
   A linha única `loja` vira a primeira linha de `lojas`.
2. **`loja_id` em todas as tabelas de dados da loja** (`categorias`, `produtos`, `grupos_opcoes`,
   `opcoes`, `horarios`, `bairros`, `cupons`, e depois `pedidos`). A chave primária passa a ser
   **uuid** em todas as tabelas. O id textual atual (ex.: `combo-1`, `promocoes`) vira `slug`,
   único por loja, e não é mais chave estrangeira. Assim `opcoes` referencia `grupos_opcoes` por uuid.
3. **`membros_loja`** (loja_id, user_id, papel: `dono` | `gerente` | `atendente`).
   A RLS deixa de usar `is_admin()` global e passa a checar o papel na loja da linha.
   Leitura pública vale **só para o cardápio** (categorias, produtos, grupos, opções, loja,
   horários, bairros, cupons). **Pedidos e dados de clientes nunca têm leitura pública:**
   só membros da própria loja leem, e a RLS de cada tabela checa `loja_id` contra `membros_loja`.
   Escrita exige papel na loja.
4. **Dois motores, base comum:**
   - *Pedidos* (entrega, retirada, mesa): fluxo com o horário de agora.
   - *Agendamentos*: fluxo com "próxima abertura" e horário escolhido pelo cliente.
   - Base comum: mesma tabela de itens, mesma precificação, mesmo fuso da loja, mesmo texto de mensagem.
5. **Catálogo genérico:** cada item tem `tipo` = `produto` ou `servico`. Grupos de opções
   têm **regra de preço configurável por grupo** (`soma`, `maior`, `média`), no lugar do
   `fracionado`/`modelo_preco` fixo no código. A regra fica no banco e a função de preço lê dela.
6. **Cópia dos itens no pedido:** o pedido guarda nome, preço e opções como estavam no momento
   da compra. Mudar o cardápio depois não altera pedidos antigos.
7. **Fuso por loja:** `lojas.fuso` (padrão `America/Sao_Paulo`, só como valor inicial).
   Nenhum cálculo de horário usa o fuso da máquina ou da Vercel.

## O que NÃO será feito agora

- Nenhuma migração é criada ou aplicada. O banco continua como está.
- Nenhuma tela nova: a interface continua a da pizzaria.
- Não há seleção de loja pela URL (subdomínio ou `/slug`). Fica para quando houver a segunda loja.
- Não há cobrança, plano nem cadastro público de lojas.
- Não há migração de dados de produção: a loja atual vira a linha 1 quando a migração for feita.

## Consequências

- **Positivas:** a segunda loja não exige reescrever o código; relatórios por loja ficam simples.
- **Custo:** muda a chave primária de quase todas as tabelas. A migração de `loja` e de
  `salvar_loja` é a parte mais arriscada e precisa de testes de RLS (visitante, não-admin,
  admin de outra loja).
- **Custo:** o fallback `cardapio.json` continua sendo de uma loja só; aceitável enquanto
  o banco estiver no ar.
- **Custo:** `scripts/gerar-seed.mjs` passa a injetar o `loja_id` da loja padrão no seed.
- **Custo:** o Storage também precisa de política por loja (bucket com pasta `loja/<loja_id>/`),
  checada pelo papel em `membros_loja`.

## Como isso muda as tarefas

- **006 (aplicar a migração da loja):** depende deste ADR. Hoje a migração `salvar_loja` é
  de loja única. Se ela for aplicada antes, a migração multi-loja precisa refazer `salvar_loja`.
  Proposta: adiar a aplicação de `salvar_loja` até o OK do ADR, ou aplicá-la já com `loja_id`.
- **007 (tema no banco):** a coluna `tema` vai para `lojas`, não para a linha única `loja`.
  `aplicarTema` recebe a loja pelo papel do usuário.
- **009 (gravar categorias, produtos e grupos):** as funções `salvar_categoria`, `apagar_categoria`
  e `apagar_produto` recebem `loja_id` e checam papel nele. As chaves das categorias mudam.
  Este é o maior impacto.
- **012 (fotos no Storage):** o bucket e o caminho do arquivo ganham o `loja_id` (ex.: `loja/<loja_id>/...`),
  com política de Storage que checa o papel em `membros_loja`.
- **014 (bairros e cupons):** `bairros` e `cupons` ganham `loja_id`. Código de cupom passa a ser
  único por loja (não global). Taxa por bairro continua na loja.

## Perguntas abertas para o Alfredo

1. A regra de preço (soma, maior, média) deve ser configurável por grupo ou por loja?
2. Qual é o primeiro papel além do dono? Gerente e atendente fazem sentido?
3. Como o cliente escolhe a loja quando houver mais de uma (URL, QR code, escolha na tela)?

## Revisão do Gemini (16/10, `/gemini-perguntar`)

- **Aceito:** pedidos e dados de clientes sem leitura pública (RLS checa `loja_id` contra `membros_loja`).
- **Aceito, com ajuste:** chave primária em uuid; o id textual atual vira `slug`, único por loja.
- **Aceito:** Storage com caminho `loja/<loja_id>/` e política pelo papel na loja.
- **Aceito como nota:** `gerar-seed.mjs` precisa injetar `loja_id`.
- **Rejeitado:** "manter ids textuais globais com sufixo". Não foi proposto aqui, e o ADR já descarta essa alternativa.
- **Rejeitado:** banco por loja (database-per-tenant), que o Gemini também descartou: é mais do que o projeto precisa agora.
