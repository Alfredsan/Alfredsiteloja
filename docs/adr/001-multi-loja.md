# ADR 001 — Suporte a várias lojas

- **Status:** aceito (16/10, Alfredo). Nada foi aplicado no Supabase. A implementação é a ARQ-02.
- **Data:** 16/10/2026
- **Tarefa:** ARQ-01 (branch `claude/arq-01`)
- **Decide antes de:** 006 (aplicar a migração da loja), 014 e 016
- **Pendência:** o formato da URL de cada loja precisa ser decidido antes da 021 (QR codes).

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
| `cupons` tem leitura pública: o código de todos os cupons vai para o navegador | `cardapio.sql`, `CONSULTAS.cupons` em `cardapioSupabase.ts` |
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
| Regra de preço por grupo em código: `sum`, `max`, `avg` (`modelo_preco`) e `fracionado` | `src/lib/pricing.ts`, `src/lib/menu.ts`, `src/types/cardapio.ts`, CHECK em `grupos_opcoes.modelo_preco` |
| Taxa por bairro: `regiao.taxa` vem da tabela global `bairros` | `src/lib/checkout.ts` |
| Validação de cupom roda no navegador, com a lista completa de cupons | `src/lib/checkout.ts` (`validarCupom`) |
| Mensagem do WhatsApp usa o número da única linha `loja` | `src/components/cart/CartDrawer.tsx` |
| Painel: `admin/loja` faz `from('loja').limit(1)`, e `salvar_loja` grava a linha única | `src/app/admin/loja/` |
| Não há pedidos gravados (T27 ainda não existe), então não há tabela de pedidos a migrar | — |

## Decisão

1. **Tabela `lojas`** (uuid, nome, slug, fuso, whatsapp e demais campos da `loja` atual).
   A linha única `loja` vira a primeira linha de `lojas`.
2. **`loja_id` em todas as tabelas de dados da loja** (`categorias`, `produtos`, `grupos_opcoes`,
   `opcoes`, `horarios`, `bairros`, `cupons`, e depois `pedidos`). A chave primária passa a ser
   **uuid** em todas as tabelas. O id textual atual (ex.: `combo-1`, `promocoes`) vira `slug`,
   único por loja, e não é mais chave estrangeira. Assim `opcoes` referencia `grupos_opcoes` por uuid.
3. **`membros_loja`** (loja_id, user_id, papel: `dono` | `atendente`).
   A RLS deixa de usar `is_admin()` global e passa a checar o papel na loja da linha.
   - **Dono:** edita cardápio, preços, horários, bairros, cupons, loja e fotos da própria loja.
   - **Atendente:** lê e atualiza pedidos da própria loja. Não edita cardápio nem preços.
   - Leitura pública vale **só para o cardápio** (categorias, produtos, grupos, opções, loja, horários
     e bairros). **Cupons não têm leitura pública** (ver item 8). **Pedidos e dados de clientes nunca
     têm leitura pública**: só membros da própria loja leem.
4. **Dois motores, com base comum (descrição; só o motor de pedidos será construído na ARQ-02):**
   - **Motor de pedidos** (entrega, retirada, mesa): cria o pedido. O **pedido agendado** faz parte
     deste motor: é um pedido cujo horário é a próxima abertura da loja (regra atual de `hours.ts`),
     com o horário escolhido pelo cliente dentro dela.
   - **Motor de agendamentos** (serviço com hora marcada): não será construído agora. Vai ter
     **duração** do serviço, **profissional ou recurso**, **horários livres** calculados a partir da
     agenda, e **reserva sem conflito** garantida pelo Postgres com uma restrição de exclusão
     (`EXCLUDE USING gist`, sobre o recurso e o intervalo de tempo). Hoje a pizzaria não precisa disso.
   - Base comum aos dois: itens do catálogo, precificação, fuso da loja e texto da mensagem.
5. **Catálogo genérico:** cada item tem `tipo` = `produto` ou `servico`. Cada grupo de opções tem
   **regra de preço configurável** em duas colunas, que cobrem as quatro regras atuais sem perder nenhuma:
   - `modelo_preco`: `sum` (soma), `max` (vale o sabor mais caro) ou `avg` (média), como hoje;
   - `fracionado`: liga o rótulo "1/2 sabor" e o menu de meio a meio, como hoje.
   A regra fica no banco (em `grupos_opcoes`) e a função de preço só lê dela.
   **Os testes de preço atuais (`tests/pricing.test.ts`) continuam passando sem alteração.**
   A função `groupPrice(prices, model)` não muda de assinatura.
6. **Cópia dos itens no pedido:** o pedido guarda nome, preço e opções como estavam no momento
   da compra. Mudar o cardápio depois não altera pedidos antigos.
7. **Fuso por loja:** `lojas.fuso` (padrão `America/Sao_Paulo`, só como valor inicial).
   Nenhum cálculo de horário usa o fuso da máquina ou da Vercel.
8. **Cupons fora da leitura pública:** o cliente envia o código e o servidor responde se o cupom vale
   para aquele pedido (`valido`, `desconto` ou `frete`, e motivo quando não vale). A lista de cupons
   nunca vai para o navegador. A validação é uma função no banco ou uma ação do servidor, com
   o código comparado sem diferença de maiúsculas e a loja vinda do próprio pedido.

## Decisões do Alfredo (16/10)

1. **Regra de preço:** configurável por grupo (item 5).
2. **Papéis:** só `dono` e `atendente` por enquanto. Atendente vê e atualiza pedidos, não edita
   cardápio nem preços.
3. **Escolha da loja:** fica para depois, mas o **formato da URL precisa ser decidido antes da 021**
   (QR codes das mesas).

## O que NÃO será feito agora

- Nenhuma migração é criada ou aplicada nesta tarefa. A implementação é a ARQ-02.
- Nenhuma tela nova: a interface continua a da pizzaria.
- **Motor de agendamentos:** só descrito (item 4). Não será construído agora.
- Não há seleção de loja pela URL (subdomínio ou `/slug`). Fica para antes da 021.
- Não há cobrança, plano nem cadastro público de lojas.
- Não há migração de dados de produção: a loja atual vira a linha 1 quando a migração for feita.

## Consequências

- **Positivas:** a segunda loja não exige reescrever o código; relatórios por loja ficam simples;
  cupons deixam de vazar para o navegador.
- **Custo:** muda a chave primária de quase todas as tabelas. A migração de `loja` e de
  `salvar_loja` é a parte mais arriscada e precisa de testes de RLS (visitante, atendente,
  dono de outra loja).
- **Custo:** o fallback `cardapio.json` continua sendo de uma loja só; aceitável enquanto
  o banco estiver no ar.
- **Custo:** `scripts/gerar-seed.mjs` passa a injetar o `loja_id` da loja padrão no seed.
- **Custo:** o Storage também precisa de política por loja (bucket com pasta `loja/<loja_id>/`),
  checada pelo papel em `membros_loja`.

## Como isso muda as tarefas

- **006 (aplicar a migração da loja):** a `salvar_loja` de loja única **não será aplicada**.
  Ela vem pela ARQ-02, já com `loja_id`.
- **007 (tema no banco):** a coluna `tema` vai para `lojas`, não para a linha única `loja`.
  `aplicarTema` recebe a loja pelo papel do usuário.
- **009 (gravar categorias, produtos e grupos):** as funções `salvar_categoria`, `apagar_categoria`
  e `apagar_produto` recebem `loja_id` e checam o papel de **dono** nela (o atendente não grava cardápio).
  As chaves das categorias mudam. Este é o maior impacto.
- **012 (fotos no Storage):** o bucket e o caminho do arquivo ganham o `loja_id` (ex.: `loja/<loja_id>/...`),
  com política de Storage que checa o papel de dono em `membros_loja`.
- **014 (bairros e cupons):** `bairros` e `cupons` ganham `loja_id`. Código de cupom passa a ser
  único por loja. **Cupons saem da leitura pública:** a validação passa a ser pelo servidor (item 8).
  Taxa por bairro continua na loja.
- **016 (revisão de segurança):** incluir a checagem de que cupons não são lidos pelo visitante e que
  o atendente não grava cardápio nem preços.
- **021 (QR codes):** a URL de cada loja precisa estar decidida antes.

## Revisão do Gemini (16/10, `/gemini-perguntar`)

- **Aceito:** pedidos e dados de clientes sem leitura pública (RLS checa `loja_id` contra `membros_loja`).
- **Aceito, com ajuste:** chave primária em uuid; o id textual atual vira `slug`, único por loja.
- **Aceito:** Storage com caminho e política por loja.
- **Aceito como nota:** `gerar-seed.mjs` precisa injetar `loja_id`.
- **Rejeitado:** "manter ids textuais globais com sufixo". Não foi proposto aqui.
- **Rejeitado:** banco por loja (database-per-tenant), que o Gemini também descartou: é mais do que o projeto precisa agora.
