# Estado atual da arquitetura (gabarito para a migração à v3.6)

- **Base:** `main` em `4144fc1`, lida em 30/11/2026. Só leitura do código; nada foi aplicado no banco nem no app.
- **O que é:** a fotografia do que existe hoje. O destino é a v3.6 (os outros documentos desta pasta, ADR-036) e o
  caminho é o plano em [`docs/arq-08-avaliacao-rascunhos.md`](../arq-08-avaliacao-rascunhos.md). Este arquivo não muda
  regra: quem governa é o `CLAUDE.md` da raiz.
- **Como ler:** cada afirmação traz o arquivo de origem. **Não confirmado** é o que o repositório não prova (por
  exemplo, o que está configurado nos painéis da Vercel e do Supabase). "ADR-NNN" está no cofre do Obsidian, salvo
  `docs/adr/001-multi-loja.md`. Nenhum valor de `.env` foi lido ou copiado.
- **Banco:** a seção (g) descreve as **migrations do repositório**. O banco de produção não foi consultado para este
  documento.

## Pontos que merecem atenção

O que a leitura encontrou e que pesa na migração. Nada foi corrigido aqui.

1. **O modal não usa `montarLinha`.** O `ProductModal` repete a montagem da linha do carrinho
   (`src/components/product/ProductModal.tsx:135-152`). A função `montarLinha` (`src/lib/pricing.ts`) só é chamada pela
   sugestão de bebidas (`CartDrawer.tsx:383`). A equivalência compara a função, não a cópia do modal. Pesa na ARQ-07.
2. **A validação de hoje não basta para o servidor.** `isValid` e `groupError` só contam quantas opções foram escolhidas;
   `linePrice` dá preço 0 a uma opção que não existe (`src/lib/pricing.ts:17-35`). Nenhuma das três confere opção
   repetida, item esgotado ou opção de outro grupo. Na tela, o modal impede isso (`o.soldOut`, `ProductModal.tsx:274` e
   `309`). A rota da ARQ-07 precisa conferir por conta própria.
3. **A equivalência compara com a v5, não com o HTML original do backup.** Em `tools/sprint1_equivalencia.mjs`,
   `ORIGINAL = REFERENCIA_V5`. O `CLAUDE.md` diz que a referência das regras é o HTML original de `backup\fase-3\original\`.
   O trecho de CEP da v5 fica neutralizado na comparação. Decidir qual dos dois textos vale é do Alfredo. Histórico e
   medição contra as duas fontes: [`docs/equivalencia-fontes.md`](../equivalencia-fontes.md).
4. **A queda para o cardápio salvo não aparece para ninguém na tela.** Sem as variáveis do Supabase não há nem log
   (seção f). Uma lista vazia de `horarios`, `bairros` ou `cupons` não aciona a reserva.
5. **Todos os cupons chegam ao navegador,** inclusive os inativos (seção g, SEG-02 / AUD-003).
6. **A v3.6 não traz tudo o que o site já faz.** O schema do Mestre não tem tabela de cupons, PicPay em
   `metodo_pagamento`, horário por dia da semana nem cargos de usuário no banco (seção k).
7. **Código sem uso:** `deveRecolherFoto` (`src/lib/modal.ts`) só aparece em teste. `pedirCupom`/`cupomPedido` não têm
   quem os chame desde a P1b (TODO em `CartProvider.tsx:12-14`), e nenhum componente lê `cupomAplicado`.

## Visão geral

```mermaid
flowchart LR
  subgraph Navegador
    UI["Site: React e src/lib<br/>preço, cupom, totais, mensagem"]
    LS[("localStorage<br/>chefepaulista/cart/v1")]
    ADM["Painel /admin"]
  end
  subgraph Vercel["Next.js 15 na Vercel"]
    HOME["Página / (estática, revalida em 60 s)<br/>carregarCardapio()"]
    SRV["/admin: páginas dinâmicas,<br/>Server Actions e middleware"]
    JSON["cardapio.json (reserva)"]
  end
  subgraph Supabase
    DB[("Postgres com RLS")]
    AUTH["Auth (e-mail e senha)"]
  end
  WA["WhatsApp (wa.me)"]
  IP["InfinitePay (futuro, P3e)"]

  HOME -->|"HTML e cardápio"| UI
  UI <--> LS
  UI -->|"link com a mensagem do pedido"| WA
  HOME -->|"REST, chave pública"| DB
  HOME -.->|"se a leitura falhar"| JSON
  ADM --> SRV
  SRV -->|"sessão em cookie"| AUTH
  SRV -->|"RPC is_admin e salvar_loja"| DB
  UI -.->|"futuro"| IP
  IP -.->|"futuro: webhook (local a decidir)"| DB
```

As linhas tracejadas são a reserva e o que ainda não existe. O navegador **não fala direto com o Supabase**: os únicos
clientes são os do servidor (`src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts`) e o `fetch` de
`src/lib/cardapioSupabase.ts`, chamado pela página no servidor.

## a) Stack e versões

"Pedida" é a faixa do `package.json`; "instalada" é a do `package-lock.json`, a que o `npm ci` instala.

**Produção**

| Pacote | Pedida | Instalada | Papel |
|---|---|---|---|
| `next` | ^15.5.28 | 15.5.28 | framework (App Router) |
| `react`, `react-dom` | ^19.1.0 | 19.3.0 | interface |
| `framer-motion` | 11.18.2 | 11.18.2 | animações |
| `@supabase/ssr` | 0.12.7 | 0.12.7 | cliente do Supabase com sessão em cookie (painel) |
| `@supabase/supabase-js` | ^2.117.2 | 2.118.0 | dependência *peer* do `@supabase/ssr`; `src/` não o importa direto |

**Desenvolvimento**

| Pacote | Pedida | Instalada | Papel |
|---|---|---|---|
| `typescript` | ^5.6.3 | 5.9.3 | tipos (`strict: true` no `tsconfig.json`) |
| `tailwindcss` | ^3.4.17 | 3.4.19 | CSS (tema em `tailwind.config.ts`) |
| `postcss` | ^8.4.49 | 8.5.28 | CSS |
| `autoprefixer` | ^10.4.20 | 10.6.1 | CSS |
| `tsx` | ^4.19.2 | 4.23.15 | roda os testes unitários em TypeScript (`node:test`) |
| `@playwright/test` | ^1.56.0 | 1.63.0 | testes e2e |
| `sharp` | ^0.35.5 | 0.35.5 | tratamento de imagens |
| `@types/node` | ^22.10.0 | 22.20.4 | tipos |
| `@types/react`, `@types/react-dom` | ^19.1.0 | 19.3.0 | tipos |

- **Lint: não há.** Nenhum ESLint, Prettier ou Biome no `package.json`, na raiz ou na CI. O que existe é o
  `npm run typecheck` (`tsc --noEmit`).
- **Node exigido:** o `package.json` não tem `engines`, e não há `.nvmrc` nem `.node-version`. A CI usa Node **24**
  (`.github/workflows/ci.yml`). Pelas dependências, o mínimo é **22** (`@supabase/supabase-js` 2.118.0 pede `>=22.0.0`;
  o Next aceita `>=20.0.0`, `^18.18` ou `^19.8`). Versão do Node na Vercel: **não confirmado**.
- **Fontes:** Anton, Barlow e Barlow Condensed por `next/font/google` (`src/app/layout.tsx`).
- **Configuração do Next:** só `reactStrictMode: true` (`next.config.mjs`). Não há `vercel.json`.
- **`tools/`** tem dependências próprias, com versões fixas (`tools/package.json`): `esbuild` 0.25.10, `playwright`
  1.56.1, `pngjs` 7.0.0, `postcss` 8.5.6, `react` e `react-dom` 18.3.1 (os da v5), `tailwindcss` 3.4.17 e
  `framer-motion` 11.18.2.

## b) Estrutura de pastas

| Pasta | O que tem |
|---|---|
| `src/app/` | rotas e layout: `/`, `/admin`, `/admin/login` e `/admin/loja`; `globals.css` (temas e animações CSS) |
| `src/components/` | componentes por área: `admin`, `bebidas`, `cart`, `home`, `layout`, `menu`, `product` e `ui`; na raiz, `useCelular.ts`, `useQuandoPerto.ts` e `useStatusLoja.ts` |
| `src/lib/` | regras de negócio, leitura de dados e cliente do Supabase (`supabase/`) |
| `src/data/` | `cardapio.json`: cardápio de reserva e fonte do seed |
| `src/types/` | `cardapio.ts`: tipos do cardápio, da loja e da linha do carrinho |
| `src/middleware.ts` | middleware do Next, só para `/admin` |
| `public/fotos/` | 87 arquivos de imagem, versionados (o mapa está em `src/lib/fotos.ts`) |
| `supabase/` | `migrations/` (4 arquivos), `pendentes/arq03-passo2.sql` (já aplicado, mantido como registro) e `seed.sql` (gerado) |
| `scripts/` | fotos, seed, referência v5, fontes, painel do Kanban, conferência do banco e valores esperados dos testes |
| `tests/` | unitários (`*.test.ts`), `e2e/` (Playwright) e `fixtures/` |
| `ai/` | ponte com o Gemini (`gemini_bridge.py`) e os prompts |
| `docs/` | `adr/001-multi-loja.md`, plano ARQ-08 e `arquitetura/` (v3.6 e este arquivo) |
| `tasks/`, `tarefas/` | plano e tarefas do projeto; tarefas por IA |
| `.github/workflows/` | `ci.yml` |
| `.githooks/` | `post-merge` e `post-checkout`, que regeneram o painel do Kanban; `instalar.mjs` liga os dois |
| `.claude/` | comandos, configurações e skills do Claude Code |
| `.agents/` | no git, só a skill `apple-design`; o resto da pasta não está no git |
| `tools/` | verificação visual e de regras; repositório git próprio, **ignorado** pelo git do app (`.gitignore`) |

`.codex/`, `.vscode/` e as demais skills de `.agents/skills/` existem só na máquina e não fazem parte do repositório.

## c) Rotas: servidor e navegador

A renderização vem da tabela do `next build` na CI da `main` em `4144fc1`.

| Rota | Arquivo | Renderização |
|---|---|---|
| `/` | `src/app/page.tsx` | estática, revalida em 1 min |
| `/admin` | `src/app/admin/page.tsx` | dinâmica (`force-dynamic`) |
| `/admin/login` | `src/app/admin/login/page.tsx` | dinâmica |
| `/admin/loja` | `src/app/admin/loja/page.tsx` | dinâmica (`force-dynamic`) |

- **Layout:** um só, `src/app/layout.tsx` (fontes, `data-tema="claro"` fixo no `<html>` e o `CartProvider`). O tema
  `noturno` existe em `globals.css`, mas nada em `src/` troca o atributo.
- **Rotas de API (`route.ts`): nenhuma.** Não há `src/app/api/`.
- **Server Actions** (`'use server'`): `entrar` e `sair` (`src/app/admin/acoes.ts`) e `salvarLoja`
  (`src/app/admin/loja/acoes.ts`).
- **Middleware:** `src/middleware.ts` chama `atualizarSessao` só em `/admin` e `/admin/:path*`. Ele renova a sessão e
  **não redireciona**; quem protege é a página. O cardápio público não passa por ele.
- **No servidor:** as páginas e o layout, as Server Actions, `exigirAdmin.ts`, o middleware, `dados.ts`,
  `cardapioSupabase.ts` e `supabase/*`.
- **No navegador** (`'use client'`): `page-client.tsx`, `FormLogin.tsx`, `LojaAdmin.tsx`, `campos.tsx` e todos os
  componentes com a diretiva em `bebidas`, `cart`, `home`, `layout`, `menu`, `product` e `ui`, além dos três hooks da
  raiz de `components`. O servidor também gera o HTML inicial deles.
- **Sem a diretiva:** `CabecalhoAdmin.tsx` (importado só por páginas do servidor), `Icone.tsx`, `faixas.tsx`, `Arte.tsx`,
  `Badge.tsx`, `Eyebrow.tsx`, `Marca.tsx` e `movimento.ts`. Importados por componentes cliente, rodam com eles.
- **`src/lib`:** sem diretiva. Preço, checkout, horário e carrinho rodam **no navegador**, importados por componentes
  cliente. `validarLoja` roda nos dois lados. Nenhum arquivo usa o pacote `server-only`.

## d) `src/lib`: módulos, funções e quem usa

"Quem usa" lista os arquivos de `src/`, fora os testes. Funções usadas só dentro do próprio módulo estão marcadas
"(interno)". Nem todos os tipos e interfaces aparecem.

| Módulo | Exporta | Quem usa |
|---|---|---|
| `pricing.ts` | `linePrice`, `isValid`, `groupError`, `alternarOpcao` | `ProductModal` |
| | `montarLinha` | `CartDrawer` (sugestões de bebida); o modal tem cópia própria |
| | `groupPrice` (interno) | `linePrice` |
| `checkout.ts` | `PAGAMENTOS`, `calcularTotais`, `validarCupom`, `montarMensagem`, `numeroWhatsApp`, `linkWhatsApp` | `CartDrawer` |
| `hours.ts` | `statusLoja` | `CartDrawer`, `Header`, `useStatusLoja` |
| | `horaLoja` | `useStatusLoja` |
| | `NOMES_DIA` | `LojaAdmin`, `Loja` |
| | `hhmm` | `CartDrawer`, `checkout.ts` |
| | `proximaAbertura`, `horariosAgendamento`, `quandoAgendado`, `rotuloAgendamento` | `CartDrawer` |
| | `toMin` (interno) | `hours.ts` |
| `menu.ts` | `entradasDaCategoria` | `CardapioGrid`, `bebidas.ts` |
| | `partirTitulo` | `ItemCard`, `CardBebida`, `BarrilBebidas`, `BarrilFace`, `BarrilGarrafa` |
| | `escolherDestaques` | `Destaques` |
| | `ordenarCategorias` | `src/app/page.tsx` |
| `carrinho.ts` | `adicionar`, `alterarQuantidade`, `remover`, `carregarDoStorage`, `salvarNoStorage` | `CartProvider` |
| | `gerarUid` (interno) | `adicionar` |
| `dados.ts` | `carregarCardapio` | `src/app/page.tsx` |
| | `CARDAPIO_SALVO` (interno) | `carregarCardapio` |
| `cardapioSupabase.ts` | `buscarCardapioSupabase` | `dados.ts` |
| | `montarCardapio` | `src/app/admin/loja/page.tsx` |
| | `CONSULTAS` (interno) | `buscarCardapioSupabase` |
| | `LojaDB`, `HorarioDB` (tipos) | `validarLoja.ts` |
| `validarLoja.ts` | `validarLoja` | `LojaAdmin`, `admin/loja/acoes.ts` |
| | `lojaParaBanco` | `admin/loja/acoes.ts` |
| `bebidas.ts` | `agruparBebidas`, `entradasDeBebida`, `ordenarPorVolume` | `CardapioGrid` |
| | `tierBebida` | `CardBebida`, `BarrilBebidas`, `BarrilFace` |
| | `FAIXAS` | `faixas.tsx` |
| | `ehBebida` (interno) | `bebidas.ts` |
| `barril.ts` | `medidasDoBarril`, `passoDoBarril`, `raioDoBarril`, `indiceDaFrente`, `alvoAoGirar`, `alvoAoTrazer`, `alvoAoEncaixar`, `alvoAoSoltar` | `BarrilBebidas` |
| | `anguloDaFace` | `BarrilFace`, `BarrilGarrafa` |
| | `proximidadeDaFace`, `senoDaFace`, `escalaDaFace`, `opacidadeDaFace`, `filtroDaFace`, `sombraDaFace`, `reflexoDaFace`, `opacidadeDoReflexo`, `toqueDaFace` | `BarrilFace` |
| | `distanciaDaGarrafa`, `DISTANCIAS_DA_GARRAFA`, `ESCALAS_DA_GARRAFA`, `OPACIDADES_DA_GARRAFA`, `toqueDaGarrafa` | `BarrilGarrafa` |
| `sugestoes.ts` | `sugerirBebidas` | `CartDrawer` |
| | `bebidasDoCardapio`, `LIMITE_SUGESTOES` (internos) | `sugerirBebidas` |
| `modal.ts` | `formaDoGrupo`, `capaDoSabor`, `nomeEspecifico`, `tituloDoGrupo` | `ProductModal` |
| | `deveRecolherFoto` | **ninguém em `src/`** (só `tests/modal.test.ts`) |
| `foto.ts` | `cantosTransparentes`, `semFundoInicial`, `precisaDetectar`, `LADO_AMOSTRA` | `Foto` |
| | `LIMITE_ALFA` (interno) | `cantosTransparentes` |
| `fotos.ts` | `fotoUrl` | `Carregando`, `MontagemPizza`, `PromoBanner`, `Header`, `CarrosselSabores`, `Foto`, `ProductModal`, `Marca` |
| | `LOGOTIPO` | `Carregando` |
| | `FOLHA_MONTAGEM` | `MontagemPizza`, `PromoBanner` |
| | `FOTOS` (interno) | `fotoUrl` |
| `format.ts` | `brl` | `checkout.ts`, `page-client.tsx` e os componentes que mostram preço |
| `arraste.ts` | `deveRemoverNoArraste` | `ItemCarrinho` |
| | `LIMITE_ARRASTE_PX`, `VELOCIDADE_ARRASTE` (internos) | `deveRemoverNoArraste` |
| `rolagem.ts` | `travarRolagem` | `CartDrawer`, `ProductModal` |
| `ocioso.ts` | `agendarOcioso` | `BarrilBebidas` |
| `marca.ts` | `dividirNomeMarca` | `Marca` |
| `supabase/env.ts` | `supabaseEnv` | `dados.ts`, `supabase/server.ts`, `supabase/middleware.ts` |
| `supabase/server.ts` | `criarClienteServidor` | `admin/acoes.ts`, `exigirAdmin.ts`, `admin/login/page.tsx` |
| `supabase/middleware.ts` | `atualizarSessao` | `src/middleware.ts` |

Há **dois critérios de "bebida"**. `bebidas.ts` olha só o título da categoria. `sugestoes.ts` olha também a arte do
produto (`can` ou `bottle`).

**Regras provadas iguais, e como:**

| Prova | O que cobre |
|---|---|
| `tools/sprint1_equivalencia.mjs` (código extraído da **v5**, casos aleatórios com semente fixa) | `groupPrice`, `linePrice`, `groupError`, `isValid`, `montarLinha`, `calcularTotais`, `montarMensagem` (sem agendamento e com o CEP neutralizado), `validarCupom`, `statusLoja`, `toMin`, `hhmm`, `entradasDaCategoria`, `partirTitulo` e `brl` |
| `tests/regras.test.ts` (na CI) | mensagens de entrega e de retirada iguais às gravadas do site original (Fase 3), preço meio a meio, limites dos grupos, cupons, mínimo e taxa |
| `tests/e2e/pedido.spec.ts` (na CI) | as mesmas mensagens, montadas pela tela, com o `ProductModal` de verdade |
| `tools/sprint2_checkout.mjs` | compara o link do WhatsApp dos dois lados; no agendamento, espera a diferença combinada. Está reprovado na v20: trava no lado da v5 |
| `tests/barril.test.ts` e `tests/bebidas.test.ts` | valores gerados pela execução da v5 (`tests/fixtures/*-v5.json`); a reexecução é pulada sem `SITE_ORIGEM`, como na CI |

**Fora da equivalência, só com testes próprios:** `alternarOpcao`, o agendamento (`proximaAbertura` e
`horariosAgendamento`), `escolherDestaques`, `sugerirBebidas`, as funções de `carrinho.ts`, `validarLoja` e
`lojaParaBanco`. `ordenarCategorias` não é importada por nenhum teste unitário; só por
`scripts/gerar-esperado-bebidas.ts` e pela página.

## e) Componentes, estado e animações

**Árvore da página `/`**

```text
RootLayout (servidor) › CartProvider
└─ Home: src/app/page.tsx (servidor; chama carregarCardapio)
   ├─ Carregando
   ├─ PageClient
   │  ├─ BarraProgresso
   │  ├─ Header › Marca
   │  ├─ EmBreveSheet (perfil ou favoritos, só quando aberta)
   │  ├─ botão flutuante do carrinho (celular, com itens e a gaveta fechada)
   │  ├─ BottomNav
   │  └─ CartDrawer
   │     ├─ PassosCheckout (etapas: Itens, Entrega e Pagamento)
   │     ├─ ItemCarrinho › Foto, Stepper, ValorAnimado
   │     ├─ TrilhoBebidas › Foto
   │     ├─ SeletorBairro
   │     ├─ CheckDesenhado (tela do pedido pronto)
   │     └─ Pizza (Arte), Icone, ValorAnimado
   └─ main
      ├─ Hero › Revela, MontagemPizza (reserva: Pizza), Icone, Fita
      ├─ CardapioCliente (dono do estado do modal)
      │  ├─ Destaques › TituloSecao, ItemCard › Foto, Badge
      │  ├─ ComoFunciona › TituloSecao, Icone
      │  ├─ PromoBanner (recebe só cupons ativos) › Pizza
      │  ├─ CardapioGrid › CategoryRail (mesmo arquivo)
      │  │  ├─ ItemCard › Foto, Badge
      │  │  └─ SecaoBebidas › ListaBebidas, BarrilBebidas ou GradeBebidas
      │  │     ├─ ListaBebidas e GradeBebidas › LegendaFaixas, CardBebida › Foto
      │  │     └─ BarrilBebidas › BarrilFace (desktop) ou BarrilGarrafa (celular) › Foto
      │  └─ ProductModal (só quando aberto)
      │     └─ Foto, CarrosselSabores › Marcador, Marcador, Stepper, ValorAnimado, Icone
      └─ Loja › TituloSecao, Icone
```

No painel: `/admin` usa `CabecalhoAdmin`; `/admin/loja` usa `CabecalhoAdmin` e `LojaAdmin` (com `campos.tsx`);
`/admin/login` usa `FormLogin`.

**Estado**

- **Contexto:** só um, o `CartContext` (`CartProvider.tsx`), lido por `useCart()` em `page-client`, `CartDrawer`,
  `Header` e `CardapioCliente`. Guarda o carrinho e os campos de cupom (ver o ponto de atenção 7).
- **`localStorage`:** só a chave **`chefepaulista/cart/v1`** (`src/lib/carrinho.ts`). O carrinho é lido depois de montar
  e gravado a cada mudança; vazio, a chave é removida. A leitura só confere `uid` e `qty`, e o **`unitPrice` salvo é usado
  como está**, sem recalcular. Não há uso de `sessionStorage` nem de `document.cookie` em `src/`.
- **Checkout:** vive em `useState` no `CartDrawer` (etapa, modo, bairro, nome, endereço, pagamento, troco, cupom e
  horário). Não é gravado e se perde ao recarregar. Fechar a gaveta volta à primeira etapa e limpa o troco, o texto
  digitado do cupom e o erro dele; nome, endereço, bairro, pagamento e cupom aplicado continuam na memória.
- **Horário da loja:** `useStatusLoja`, `Header` e `CartDrawer` recalculam a cada 60 s, pelo relógio do aparelho do
  cliente convertido para o fuso da loja.
- **Página:** `PageClient` guarda a gaveta, as folhas "Em breve" e a aba ativa. `CardapioCliente` guarda o produto
  aberto no modal.

**Animações**

- **framer-motion** em 28 arquivos (`page-client.tsx`, componentes e `ui/movimento.ts`). Usa molas, `AnimatePresence`,
  `LayoutGroup`, `useScroll` (`BarraProgresso`, `Hero`, `ComoFunciona`) e `useSpring` (`BarraProgresso`,
  `ComoFunciona`, `BarrilBebidas`).
- **CSS** (`src/app/globals.css`): `brilho`, `quadro-coluna` e `quadro-linha` (montagem da pizza), `carregando-some`,
  `marca-pulso`, `rise`, `sheet` e `brilho-passa`. Além delas, transições e classes do Tailwind.
- **Movimento reduzido:** `MotionConfig reducedMotion="user"` em `Destaques`, `ComoFunciona`, `PromoBanner`,
  `CardapioGrid`, `Loja` e `ProductModal`. Outros componentes usam `useReducedMotion`. O CSS desliga parte das animações
  e reduz as transições a 0,01 ms. A montagem da pizza continua (ADR-017).

## f) Dados: de onde vem o cardápio

1. `Home` chama `carregarCardapio()` (`src/lib/dados.ts`) no servidor.
2. `supabaseEnv()` procura a URL e a chave pública. **Se faltar uma delas, devolve o `cardapio.json`, sem log.**
3. `buscarCardapioSupabase()` faz **5 consultas REST em paralelo** (`categorias` com produtos, grupos e opções
   aninhados, `loja`, `horarios`, `bairros` e `cupons`). Cada resposta fica 60 s no cache do Next, com a etiqueta
   `cardapio`.
4. `montarCardapio()` converte as linhas para o formato do `cardapio.json`. A foto vem de `imagem_id_nova` e, se
   estiver vazia, de `imagem_id` (ARQ-03).
5. Ao salvar a loja no painel, `salvarLoja` chama `revalidateTag('cardapio')` e `revalidatePath('/')`.

| Situação | Usa a reserva? | Aviso |
|---|---|---|
| Falta a URL ou a chave pública | sim | nenhum |
| Erro de rede ou resposta de erro em qualquer consulta | sim, o cardápio inteiro | `console.error` no servidor |
| Resposta 400, em desenvolvimento | sim | `console.error` e um `console.warn` sobre esquema atrasado |
| `categorias` ou `loja` vazias | sim | `console.error` no servidor |
| `horarios`, `bairros` ou `cupons` vazios | **não** | nenhum; o site usa a lista vazia |

Em nenhum caso há aviso na tela. O `fetch` não define tempo limite próprio. Alerta automático a partir desse log:
**não confirmado** (nada no repositório).

O painel lê direto do banco com a sessão do dono, sem passar por `carregarCardapio()`: `/admin` faz contagens exatas e
`/admin/loja` lê `loja` e `horarios`.

## g) Banco de dados

Fonte: `supabase/migrations/`. Todas as tabelas ficam no schema `public`, com RLS ligada. Que o banco de produção seja
idêntico às migrations é **não confirmado** aqui. A contagem de linhas foi confirmada pelo Alfredo em 28/11 (AUD-005).

**Tabelas** (PK = chave primária, FK = chave estrangeira)

| Tabela | Colunas | Chaves e regras | Linhas |
|---|---|---|---|
| `admins` | `user_id` uuid, `criado_em` timestamptz | PK `user_id`; FK para `auth.users(id)`, apaga em cascata | não confirmado |
| `categorias` | `id` text, `ordem` int, `posicao` int, `titulo` text, `blurb` text | PK `id` | 10 |
| `produtos` | `id` text, `categoria_id` text, `posicao` int, `titulo` text, `descricao` text, `preco_base` numeric(10,2), `preco_a_partir` numeric(10,2), `arte` text, `imagem_id` text, `esgotado` bool, `tag` text, `imagem_id_nova` text, `sem_fundo` bool | PK `id`; FK para `categorias`, em cascata; preços ≥ 0; índice (`categoria_id`, `posicao`) | 23 |
| `grupos_opcoes` | `id` text, `produto_id` text, `posicao` int, `titulo` text, `minimo` int, `maximo` int, `modelo_preco` text, `fracionado` bool | PK `id`; FK para `produtos`, em cascata; `modelo_preco` é `sum`, `max` ou `avg`; `minimo` ≥ 0, `maximo` ≥ 1 e `minimo` ≤ `maximo`; índice (`produto_id`, `posicao`) | 24 |
| `opcoes` | `grupo_id` text, `id` text, `posicao` int, `titulo` text, `descricao` text, `preco` numeric(10,2), `esgotado` bool, `imagem_id` text, `imagem_id_nova` text, `sem_fundo` bool | PK (`grupo_id`, `id`); FK para `grupos_opcoes`, em cascata; `preco` ≥ 0; índice (`grupo_id`, `posicao`) | 278 |
| `loja` | `id` bool, `nome`, `tagline`, `endereco`, `telefone`, `whatsapp`, `instagram`, `logo_id`, `cidades` e `fuso` (text), `atende_salao`, `atende_retirada` e `atende_delivery` (bool), `pedido_minimo` e `taxa_servico` (numeric(10,2)), `entrega_min`, `entrega_max`, `retirada_min` e `retirada_max` (int) | PK `id`, que só aceita `true` (**uma linha só**); valores em dinheiro ≥ 0 | 1 |
| `horarios` | `dia` smallint, `posicao` int, `inicio` text, `fim` text | PK (`dia`, `posicao`); `dia` de 0 a 6 (0 = domingo); formato `HH:MM` | 7 |
| `bairros` | `id` text, `posicao` int, `cidade` text, `nome` text, `taxa` numeric(10,2), `ativo` bool | PK `id`; `taxa` ≥ 0 | 10 |
| `cupons` | `codigo` text, `posicao` int, `tipo` text, `valor` numeric(10,2), `rotulo` text, `ativo` bool | PK `codigo`, em maiúsculas; `tipo` é `percentual`, `valor` ou `frete`; `valor` ≥ 0 | 3 |

**Políticas RLS: 33.** Uma em `admins` e quatro em cada uma das outras 8 tabelas, todas criadas em
`20261005120000_cardapio.sql` (linhas 142-155). "Admin" significa `is_admin()` verdadeiro.

| Tabela | Política | Operação | Papéis | Condição |
|---|---|---|---|---|
| `admins` | admin vê a própria linha | select | authenticated | `user_id = auth.uid()` |
| `categorias` | leitura pública | select | anon, authenticated | `true` |
| `categorias` | admin insere | insert | authenticated | admin |
| `categorias` | admin altera | update | authenticated | admin (antes e depois) |
| `categorias` | admin apaga | delete | authenticated | admin |
| `produtos` | leitura pública | select | anon, authenticated | `true` |
| `produtos` | admin insere | insert | authenticated | admin |
| `produtos` | admin altera | update | authenticated | admin (antes e depois) |
| `produtos` | admin apaga | delete | authenticated | admin |
| `grupos_opcoes` | leitura pública | select | anon, authenticated | `true` |
| `grupos_opcoes` | admin insere | insert | authenticated | admin |
| `grupos_opcoes` | admin altera | update | authenticated | admin (antes e depois) |
| `grupos_opcoes` | admin apaga | delete | authenticated | admin |
| `opcoes` | leitura pública | select | anon, authenticated | `true` |
| `opcoes` | admin insere | insert | authenticated | admin |
| `opcoes` | admin altera | update | authenticated | admin (antes e depois) |
| `opcoes` | admin apaga | delete | authenticated | admin |
| `loja` | leitura pública | select | anon, authenticated | `true` |
| `loja` | admin insere | insert | authenticated | admin |
| `loja` | admin altera | update | authenticated | admin (antes e depois) |
| `loja` | admin apaga | delete | authenticated | admin |
| `horarios` | leitura pública | select | anon, authenticated | `true` |
| `horarios` | admin insere | insert | authenticated | admin |
| `horarios` | admin altera | update | authenticated | admin (antes e depois) |
| `horarios` | admin apaga | delete | authenticated | admin |
| `bairros` | leitura pública | select | anon, authenticated | `true`, inclusive os inativos |
| `bairros` | admin insere | insert | authenticated | admin |
| `bairros` | admin altera | update | authenticated | admin (antes e depois) |
| `bairros` | admin apaga | delete | authenticated | admin |
| `cupons` | leitura pública | select | anon, authenticated | `true`, **inclusive os inativos** (SEG-02) |
| `cupons` | admin insere | insert | authenticated | admin |
| `cupons` | admin altera | update | authenticated | admin (antes e depois) |
| `cupons` | admin apaga | delete | authenticated | admin |

**Permissões (grants), além da RLS:** nas 8 tabelas do cardápio, `anon` fica só com leitura e `authenticated` pode ler e
gravar (a RLS decide quem grava). Em `admins`, `anon` não tem acesso, e `authenticated` perde `insert`, `update`,
`delete`, `truncate`, `references` e `trigger`; fica com a leitura. Nenhuma política permite incluir um admin pela API.

**Funções**

| Função | O que faz | Segurança |
|---|---|---|
| `is_admin()` → boolean | diz se o usuário logado está em `admins` | `security invoker`, `search_path` vazio; `anon` e `authenticated` podem executar |
| `salvar_loja(dados jsonb, faixas jsonb)` → void | confere `is_admin()`, atualiza `loja` e **troca todos** os `horarios`, numa só transação | `security invoker`, `search_path` vazio; só `authenticated` recebe a permissão (revogada de `public` e `anon`) |

As migrations não criam triggers. Também não há Edge Functions no repositório (não existe `supabase/functions/`).
Edge Functions publicadas direto no painel: **não confirmado**.

**Migrations, em ordem**

1. `20261005120000_cardapio.sql`: tabelas, índices, `is_admin()`, RLS e grants.
2. `20261005130000_visitante_so_le.sql`: tira do `anon` a permissão de gravar e fecha `admins`.
3. `20261009120000_salvar_loja.sql`: função `salvar_loja`. **Saiu de `supabase/migrations` em 03/12** (agora em
   `docs/historico/`, com a nota do ADR 001): nunca foi aplicada e não deve ser.
4. `20261116112829_arq03_passo1_colunas_imagem_id_nova_sem_fundo.sql`: duas colunas novas em `produtos` e em `opcoes`.

Segundo os cabeçalhos dos arquivos, a migration 4 e o `pendentes/arq03-passo2.sql` (dados) foram aplicados em
16/11/2026. O passo 2 está fora de `migrations/`, então um banco criado só com as migrations e o seed não passa por ele.
O resultado é coberto pelo seed atual, que já preenche as colunas novas. Histórico de migrations no Supabase:
**não confirmado**.

**Conferido em 03/12/2026** (backup da produção restaurado num Postgres local descartável e comparado com um banco criado só
pelas migrations; fora do git, em `C:\projetos\backups-supabase\chefe-paulista-2026-12-03\`):

- O schema `public` da produção é igual ao das migrations 1, 2 e 4 (tabelas, colunas, restrições, índices, 33 políticas,
  permissões). A `is_admin()` difere só na quebra de linha.
- **A `salvar_loja` (migration 3) não existe na produção, de propósito:** o ADR 001 multi-loja (16/10) decidiu que a versão de
  loja única **não será aplicada** e que ela vem pela ARQ-02, já com `loja_id` (tarefa 006 e card 006 do KANBAN). Por isso o
  **painel `/admin/loja` não salva** na produção até a migration multi-loja (com `loja_id` e papel `dono` por `membros_loja`)
  ser aplicada.
- Histórico do Supabase: `20261115062110 remote_schema` (foto do schema em 15/11, sem arquivo no repositório) e
  `20261116112829` (migration 4). As migrations 1 e 2 foram aplicadas sem registro no histórico; card MIG-01.

**Seed:** `supabase/seed.sql` é gerado de `src/data/cardapio.json` por `scripts/gerar-seed.mjs`, a cada `npm run dev` e
`npm run build` (`predev` e `prebuild`). Não deve ser editado à mão. Só tem `insert`, numa transação (`begin` e
`commit`), **sem `on conflict`**: serve para banco vazio e não repõe dados num banco já preenchido. Não inclui `admins`.
As contagens do seed e do JSON batem com as de produção na tabela acima.

## h) Autenticação

- **Dono (existe):** e-mail e senha pelo Supabase Auth (`signInWithPassword` em `src/app/admin/acoes.ts`). O erro é o
  mesmo para e-mail ou senha errados; a resposta 429 tem mensagem própria.
- **Sessão:** em cookies, pelo `@supabase/ssr` (`server.ts` e `middleware.ts`). O middleware chama `getClaims()` a cada
  acesso a `/admin`. Duração da sessão: **não confirmado** (configuração do Supabase).
- **Autorização:** `exigirLogin()` (`exigirAdmin.ts`) manda quem não está logado para `/admin/login` e chama
  `is_admin()`. `/admin` mostra "Sem acesso" a quem não é admin, `/admin/loja` volta para `/admin` e `salvarLoja` recusa.
  A barreira final é a RLS, mais a checagem dentro de `salvar_loja`.
- **Cargos:** não há. Existe só "admin ou não", sem dono, atendente ou loja. O primeiro admin é inserido à mão no
  Supabase (comentário da migration 1).
- **O que o painel edita hoje:** só a loja e os horários (na produção, **não salva**: falta a `salvar_loja`, ver a seção (g)). Produtos, fotos, bairros e cupons ainda não têm tela
  (`src/app/admin/page.tsx`).
- **Clientes (planejado, sem código):** login com Google pelo Supabase Auth, com favoritos e fidelidade (ADR-018).
  Perfil e favoritos abrem a folha "Em breve" (`page-client.tsx`).
- **Não confirmado** (painel do Supabase): cadastro aberto ou fechado, proteção contra senha vazada (SEG-01), segundo
  fator e provedores ligados.

## i) Integrações e variáveis de ambiente

| Integração | Estado | Onde |
|---|---|---|
| WhatsApp | **em uso**, por link | `montarMensagem` gera o texto; `numeroWhatsApp` deixa só os dígitos do número da loja; `linkWhatsApp` monta `https://wa.me/<número>?text=<mensagem>` (`src/lib/checkout.ts`). O link "Enviar no WhatsApp" aparece na tela do pedido pronto e abre em outra aba (`CartDrawer.tsx:512-518`). Há também "copiar mensagem" e um link sem mensagem em `Loja.tsx:134`. Não usa a API do WhatsApp, e o app não sabe se o cliente enviou |
| Supabase | **em uso** | REST para o cardápio (seção f); Auth e RPC no painel. Realtime e Storage: sem uso em `src/` |
| Vercel | **em uso** | a `main` publica a produção (`CLAUDE.md`, regra 10). Não há `vercel.json`; domínio, região, Node e variáveis do painel: **não confirmado** |
| Google Fonts | **no build** | `next/font/google`; o site serve as fontes dele mesmo |
| Instagram | link | `Loja.tsx:145`, com o endereço cadastrado na loja |
| ViaCEP e BrasilAPI | **sem código** | planejado na P3 (ADR-032, D7). Hoje o cliente escolhe o bairro numa lista |
| InfinitePay | **sem código** | planejado na P3e, depois da ARQ-07 |
| Provedor de rota | **sem código** | ADR-016 e ARQ-05 |
| Gemini / Perplexity Router | só desenvolvimento | `ai/gemini_bridge.py`; não faz parte do site |

**Variáveis de ambiente (só os nomes).** "Pública" quer dizer que o prefixo `NEXT_PUBLIC_` permite que o valor vá para
o navegador.

| Nome | Onde é lida | Tipo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `src/lib/supabase/env.ts`, `scripts/conferir-banco-arq03.ts`, `scripts/gerar-esperado-bebidas.ts` | pública |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | os mesmos arquivos (tem prioridade) | pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | os mesmos arquivos (nome antigo, usado se faltar a anterior) | pública |
| `SUPABASE_SERVICE_ROLE_KEY` | **nenhum código a lê pelo nome**; só aparece no `.env.example` | secreta, de servidor |
| `NODE_ENV` | `src/lib/dados.ts` (definida pelo Next) | ambiente |
| `SITE_ORIGEM` | `scripts/site-origem.mjs`, usado pelos scripts e pelo `tools` | local |
| `PROJECT_ROOT` | `tools/comum.mjs` (opcional) | local |
| `SO` | `tools/fase3_testar.mjs` (opcional) | local |
| `CI` | `playwright.config.ts` (definida pelo GitHub Actions) | CI |
| `E2E_ADMIN_EMAIL`, `E2E_ADMIN_SENHA` | `tests/e2e/admin.spec.ts` (opcionais, só no terminal) | secretas, de teste |
| `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `PERPLEXITY_API_KEY` | `ai/gemini_bridge.py` | secretas, locais |
| `IA_PROVEDOR`, `GEMINI_MODEL`, `GEMINI_MODEL_RESERVA`, `ROUTER_BASE_URL`, `ROUTER_MODEL`, `ROUTER_MODEL_RESERVA` | `ai/gemini_bridge.py` | locais |

- **`conferir-banco-arq03.ts`, `gerar-esperado-bebidas.ts` e `gemini_bridge.py`** leem o `.env.local` inteiro para a memória e usam só os nomes que
  precisam.
- **CI:** recebe `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` das variáveis do GitHub
  (`ci.yml`). O projeto Supabase para o qual apontam é **não confirmado**.
- **Vercel:** quais variáveis estão cadastradas é **não confirmado**.

## j) Qualidade

**CI** (`.github/workflows/ci.yml`, Ubuntu 24.04, limite de 30 min). Roda em todo PR e em push na `main` e em
`claude/**`: checkout → Node 24 → `npm ci` → `typecheck` → testes unitários → build → Chromium do Playwright →
`npm run start` → e2e → envio do relatório. **Não roda** o `verificar` (o `tools` está em outro repositório) nem lint.

Na CI da `main` em `4144fc1`: unitários **296** (294 passaram, 2 pulados, nenhum falhou); e2e **121 passaram e 1 foi
pulado**.

**Testes unitários** (`npm test`, `tests/*.test.ts`, 24 arquivos)

| Arquivo | Cobre |
|---|---|
| `pricing`, `regras` | preço, grupos, linha do carrinho e mensagens iguais às do original |
| `checkout`, `minimo` | totais, cupom, taxa e pedido mínimo |
| `hours`, `agendamento`, `bug02-agendado-horarios` | loja aberta ou fechada e pedido agendado |
| `carrinho`, `arraste`, `sugestoes` | linhas e `localStorage`, gesto de remover e sugestões de bebida |
| `menu`, `destaques`, `bebidas`, `barril` | entradas do cardápio, destaques, faixas de volume e contas do Barril |
| `dados`, `cardapioSupabase` | cardápio de reserva e seus avisos; banco convertido igual ao JSON |
| `validarLoja` | validação, ida e volta com o banco |
| `modal`, `foto`, `fotos-sem-fundo`, `marca` | formas do modal, detecção e arquivos das fotos, nome da marca |
| `rolagem`, `ocioso` | trava de rolagem e tarefa em tempo ocioso |
| `preparar-referencia` | geração da referência local |

**Testes e2e** (`npm run test:e2e`, `tests/e2e/*.spec.ts`, 22 arquivos e as funções de apoio de `passos.ts`). O projeto
é um só, `celular` (Pixel 7); alguns testes mudam a tela para desktop. Localmente, usa 1 worker.

| Arquivo | Cobre |
|---|---|
| `pedido` | pedido completo e mensagem; loja fechada e agendamento |
| `gaveta`, `gaveta-itens`, `gaveta-cabecalho`, `gaveta-rodape`, `gaveta-trilho`, `gaveta-foco`, `gaveta-esc` | gaveta: mínimo e arraste, itens, cabeçalho, resumo, trilho de bebidas, foco e Esc |
| `modal`, `modal-combo`, `modal-formas` | modal: abertura, combo, tamanhos, sabores e adicionais |
| `bebidas`, `barril` | seção Bebidas: peso, esqueleto, Lista e Barril 3D |
| `cartao`, `como-funciona`, `promo-banner`, `loja`, `barra-progresso`, `carregando`, `p1-navegacao` | seções da página, navegação e tela de carregamento |
| `reduzido` | gaveta com movimento reduzido (outros arquivos também testam isso) |
| `admin` | acesso sem login e senha errada; a entrada do dono é pulada sem as variáveis `E2E_ADMIN_*` |

`admin.spec.ts` faz uma tentativa de login real, com senha errada, contra o Supabase configurado no ambiente.

**`verificar`** (`tools/verificar.mjs`, 8 etapas). As telas rodam nos temas claro e noturno, v5 local × app. A linha de
base é a **v20**, em `tools/saida/`. Essa pasta é **ignorada até pelo git do `tools`**: o log da v20 existe só na máquina
do Alfredo. `tools/linha-base/` só tem as de 14/10 e 16/10.

| # | Etapa | Compara | Limite padrão | v20 |
|---|---|---|---|---|
| 1 | `sprint1_equivalencia` | regras de negócio (v5 × `src/lib`) | igualdade exata | aprovada |
| 2 | `sprint1_visual` | grade do cardápio | 4/255 | reprovada |
| 3 | `sprint2_modal` | modal do produto | 6/255 | reprovada |
| 4 | `sprint2_bebidas` | seção Bebidas | 6/255 | aprovada |
| 5 | `sprint2_loja` | seção A loja | 6/255 | aprovada |
| 6 | `sprint2_cabecalho` | cabeçalho e outros casos da página | 6/255 | reprovada |
| 7 | `sprint2_carrinho` | gaveta, etapa Itens | 6/255 | reprovada |
| 8 | `sprint2_checkout` | checkout e link do WhatsApp | 6/255 | reprovada (trava na v5) |

A v20 é anterior à T3 da gaveta. Depois dela, a etapa 7 passou a aprovar, com oscilação em estudo (PEN-32). Ela usa só
`page.clock.setFixedTime` (`tools/sprint2_carrinho.mjs:202`, na `main` do `tools`); as etapas 3 a 6 e 8 usam também
`install`, `pauseAt` e `runFor`. O ADR-004 diz que o avanço quadro a quadro já vale no carrinho: **o código não faz isso**. Durante o
porte da v5, as reprovações são classificadas pelo ADR-020. O `npm test` do `tools` tem 34 testes próprios, e nenhuma
das 8 etapas roda na CI.

**Outras ferramentas**

- **Ponte com o Gemini:** `ai/gemini_bridge.py`, com os modos `perguntar`, `revisar`, `validar` e `modelos`. Recusa
  anexos com nomes de segredo (`.env*`, chaves), com exceção do `.env.example`. É só uma segunda opinião.
- **Kanban:** o oficial é o `KANBAN.md`. O `painel-kanban.html` é gerado (`npm run kanban` ou pelos hooks) e não vai
  para o git.

## k) Lacunas frente à v3.6

"Mestre" é o Documento Mestre v3.6. "Item" e "AUD" são as linhas do plano em
[`arq-08-avaliacao-rascunhos.md`](../arq-08-avaliacao-rascunhos.md). As **etapas** usam a numeração da tabela de itens:
1 = ARQ-07, 2 = Fase 0, 3 = schema na homologação, 4 = migração da produção. A ordem aceita encaixa a SEG-02, as
tabelas do pagamento e a P3e entre as etapas 2 e 3.

| Tema | Hoje | O que a v3.6 exige | Plano ARQ-08 |
|---|---|---|---|
| **Cálculo no servidor** | preço, cupom, frete e total são calculados no navegador (`src/lib`); nenhum servidor confere | nenhuma regra crítica no front (Mestre, regra 2); Edge Function `criar-pedido` (`CLAUDE_v3.6.md`, 3.1). As funções SQL do Mestre não montam o preço do pedido | item 2, etapa 1 (ARQ-07) |
| **Pedidos** | não são gravados; o pedido é uma mensagem de WhatsApp | `pedidos`, `itens_pedido` e `pedido_item_adicionais`, com status e horário de cada etapa | AUD-006 (P3e/P4); item 10 (onde roda) |
| **Pagamentos** | 5 formas, só como texto na mensagem; nada é cobrado pelo site | InfinitePay com Pix de 15 min e cartão, `webhook_eventos`, idempotência, estorno e confirmação pelo Caixa | item 10; item 11 (chaves); tabelas e P3e entre as etapas 2 e 3 |
| **Formas de pagamento** | Pix, dinheiro, crédito, débito e PicPay | `metodo_pagamento` só aceita Pix ou cartão online e Pix, cartão ou dinheiro na entrega. **Sem PicPay**, que está na decisão de 30/11, e sem separar crédito de débito | **sem linha própria**; mais próximo: item 10 (P3e). Decidir antes de criar a tabela |
| **Cupons** | tabela `cupons`, com leitura pública de todos e validação no navegador | **nenhuma tabela de cupons** no Mestre; em `pedidos`, o único desconto é o da fidelidade | AUD-003 (SEG-02) cobre a leitura pública. **Manter os cupons na v3.6: sem linha no plano** |
| **Estoque, CMV e Kardex** | não existem; há só `esgotado`, sem tela de edição no painel | `insumos`, `fichas_tecnicas`, `movimentacoes_estoque` (que só aceita inclusões), notas de entrada, baixa e bloqueio automáticos | AUD-006 e item 12, depois da etapa 4; item 9 (fluxo de trabalho) |
| **Multi-loja** | uma loja só; `id` em texto, sem `loja_id`; `salvar_loja` e `carregarCardapio()` não recebem a loja | `lojas`, `loja_id` em todas as tabelas filhas e ids em uuid | item 7, AUD-001 e AUD-005, etapas 3 e 4 (após a Fase 0); ADR 001 e ARQ-02 |
| **Cargos de usuário** | só `admins`, sem níveis | a RLS de equipe separa **por loja** (`loja_id` no `app_metadata`), com a mesma regra para todos. O Mestre cita o operador de Caixa, mas **não traz cargos no banco**. Os "cargos" do Contrato são papéis das IAs. O ADR 001 prevê dono e atendente em `membros_loja`, tabela que não existe no Mestre | AUD-002 e item 7, etapas 3 e 4. Conciliar o Mestre e o ADR 001 antes |
| **Modelo do cardápio** | categorias, produtos, grupos e opções; preço por `sum`, `max` ou `avg`; combos com vários grupos | `produtos_cardapio`, `produto_variacoes` (tamanho fixo e `preco_terco`) e `adicionais_bordas`; 1 a 3 sabores por item. **Equivalência com os combos e com a cobrança pelo sabor mais caro: não confirmada** | item 7 e AUD-005 (transformação dos dados) |
| **Descrições e fotos** | textos, ordem, etiqueta, arte e foto em `produtos`; descrição, foto e posição em `opcoes` | `produtos_cardapio` não tem colunas para descrição, ordem, etiqueta, arte ou foto | item 7 e AUD-005. Sem isso, **o site perde dados que mostra hoje** |
| **Frete** | taxa por bairro, escolhido numa lista | tabela `faixas_cep`, sem faixas sobrepostas | item 3, depois da etapa 4, por ADR (ADR-016 e ARQ-05) |
| **Taxa de serviço e pedido mínimo** | colunas da `loja`, usadas em `calcularTotais` | não há colunas para eles em `lojas` | **sem linha própria**; mais próximo: item 7 e AUD-005 |
| **Horário e agendamento** | faixas por dia da semana, várias por dia e passando da meia-noite; o agendamento só vai na mensagem | uma abertura e um fechamento por loja, `primeiro_horario_agendamento`, e pedido `AGENDADO` com `agendado_para` | **sem linha própria**; mais próximo: itens 7 e 10. A grade semanal não cabe nas colunas de `lojas` |
| **Login de clientes** | não existe | tabela `clientes`, ligada a `auth.users`, com RLS por usuário. `pedidos.cliente_id` é obrigatório; como fica o pedido sem login: **não confirmado** | AUD-004 cita o Google (ADR-018); **sem etapa própria** |
| **Login do painel** | e-mail e senha | o Mestre não define o método de login da equipe | AUD-004, antes da P5 |
| **Fidelidade** | não existe | pontos por pizza, crédito a cada 10 e resgate | item 4, depois da P4 (ADR-018) |
| **Avaliações** | não existem | `avaliacoes_clientes`, com aprovação prévia | **sem linha própria** (ADR-019 no cofre) |
| **Favoritos** | folha "Em breve" | não aparecem no Mestre | **sem linha própria** (ADR-018 no cofre) |
| **Segredos** | o site usa só a chave pública; a service role não é usada por nenhum código | `service_role` e InfinitePay só no servidor; nenhuma IA lê o `.env` (`CLAUDE_v3.6.md`) | itens 8 e 11 |
| **Backup e homologação** | **Fase 0 concluída em 03/12:** backup testado (fora do git) e homologação `chefe-paulista-homolog` com o `public` igual ao da produção, sem `auth` | homologação citada na Fase 5 do Mestre; a Fase 0 é acréscimo do nosso plano | AUD-005, etapa 2 (Fase 0) |
| **PWA, offline e Realtime** | não há manifest, service worker, IndexedDB nem Realtime em `src/` | PWA com cardápio offline e Realtime | item 12 cobre os módulos novos, inclusive o offline; **PWA e Realtime sem linha própria** |
| **KDS, motoboy, 5S e IA operacional** | não existem | módulos próprios | item 12, depois da etapa 4 |
| **Governança e papéis das IAs** | `CLAUDE.md` da raiz e equipe atual | Mestre e Contrato no topo, papéis e prefixo próprios | itens 1, 5 e 6 |

**Atualização de 30/11:** formas de pagamento (PicPay), cupons, grade semanal, cargos, taxa de serviço e pedido mínimo
entraram no ARQ-08 como L1 a L6; descrições e fotos estão no item 7 e no AUD-005. A coluna "Plano ARQ-08" acima mostra
o plano **antes** dessa inclusão. **Continuam sem linha própria:** etapa do login de clientes, avaliações, favoritos,
PWA e Realtime. Incluí-las no plano é decisão do Alfredo.

## Não confirmado: o que falta conferir fora do repositório

| O que | Onde conferir |
|---|---|
| Schema, políticas, funções, permissões e histórico de migrations do banco de produção iguais aos do repositório | Supabase, só leitura, com OK do Alfredo |
| Quantidade de admins, Edge Functions publicadas, backups e segundo projeto | Supabase |
| Cadastro aberto, senha vazada, segundo fator, provedores e duração da sessão | Supabase › Authentication |
| Node, região, domínio, variáveis e alertas | Vercel |
| Projeto Supabase usado pela CI | variáveis do GitHub Actions |
| Equivalência entre os preços de hoje (combos, meio a meio) e o modelo da v3.6 | comparação própria, antes da etapa 3 |
| Pedido sem login, já que `pedidos.cliente_id` é obrigatório na v3.6 | decisão de arquitetura, antes da etapa 3 |
