# KANBAN — Pizzaria Chefe Paulista

> **Objetivo final:** cardápio digital no celular (QR code na mesa e delivery) com pedido saindo pelo
> WhatsApp da pizzaria, painel do dono com login para editar o cardápio, visual idêntico à referência v5,
> publicado na Vercel.
>
> **Última atualização:** 28/10/2026 — por Claude Code (28/10: INF-04 criada, piloto do Plandex (painel Kanban automático); tela de carregamento sai do DOM mesmo sem transitionend, PR #4 com merge em `e3e9ccb`; 005a-2b com checkout APROVADO 48/48 e PR #3 pronto para revisão; ideias de design DES-06 a DES-08 registradas. 27/10: PEN-22 criada, máscara do botão "Remover" do ticket do cupom na etapa checkout do tools; divergência aceita do agendamento com a loja fechada no CLAUDE.md, merge `f3aff6d`. 26/10: 005a-2a concluída, PR #2 com merge em `e48d30c`, carrinho APROVADO 16/16 com o ✕ em `text-sm leading-normal`; PEN-19 com merge no tools; PEN-20 com a correção das variáveis da Vercel; PEN-21 e ideias de design DES-01 a DES-05 registradas. 25/10: referência v5 trocada por PODE ATUALIZAR em 25/10: carrinho e checkout redesenhados, `verificar` vermelho até o porte; linha de base `tools/saida/linha-base-25-10.log`; PEN-13 a PEN-16 criadas; épicos EPI-01 (taxa de entrega por CEP) e EPI-02 (mapa da entrega) registrados, sem implementar; critério do bairro isolado na 005a-2; 005a-2 dividida em 2a, 2b, 2c e 2d pela auditoria da `claude/ui-polimento`; PEN-17 e PEN-18 criadas; PEN-13 com a alternância no tema claro; 005a-1 concluída, merge `9f99253`).

## Como este quadro funciona

- **Quem atualiza:** o agente que mexe na tarefa (Claude Code ou DeepSeek), no mesmo commit do trabalho.
  - Ao **começar**: mover o cartão de "A Fazer" para "Em Andamento" e preencher `Início` e `Branch`.
  - Ao **terminar** (merge na `main` feito pelo Alfredo): mover para "Concluído" com a data e o commit.
  - Ao descobrir algo novo: criar um cartão em "A Fazer" com a origem.
  - Sempre atualizar a linha **Última atualização** acima.
  - Depois de atualizar este quadro, rode `npm run kanban` para refazer o `painel-kanban.html`.
- Quando uma tarefa marcada com 💎 terminar, o Claude Code registra no cartão o que o Gemini apontou, o que foi aceito e o que foi rejeitado.
- **Detalhes de cada tarefa:** em `tarefas/NNN-*.md`. O plano completo continua em `tasks/plan.md` e `tasks/todo.md`.
- **Legenda:** 🤖 DeepSeek · 🧠 Claude Code · 🛠 Plandex (piloto) · 👤 Alfredo · 💎 Gemini (revisor, chamado pelo Claude Code) · 🔴 prioridade alta · ⏸ aguardando decisão/OK

---

## 🟡 Em Andamento

| ID | Tarefa | Quem | Início | Branch | Situação |
|---|---|---|---|---|---|
| 005 | Comparações visuais contra a v5 nos dois temas (zerar a linha de base de 61 itens) | 🧠 | 16/10 | `claude/005` · **merge na `main` em `28f42e7` (16/10)**, só régua, documentos e scripts; visual do site não mudou · continua aberta: C8, C9, C10, PEN-11 | Fichas feitas (`tools/fichas-005.html`). C4 (logo) corrigido no gerador, com teste. Hierarquia das referências no CLAUDE.md. **Cabeçalho:** a captura mostrava a gaveta fora da tela; corrigida na ferramenta (esconde a gaveta só na captura, nos dois lados; aplicada). **Fontes (feito em 16/10):** a régua usa as mesmas fontes do site, servidas localmente (`preparar-fontes.mjs` gera `referenciaontesontes.css`; a `/novo/` usa o mesmo CSS), e o `verificar` falha se Anton, Barlow ou Barlow Condensed não carregarem. **Linha de base OFICIAL de 16/10** (`tools/linha-base/2026-10-16`): equivalência APROVADA; grade, modal, cabeçalho, gaveta e checkout REPROVADOS pelas pendências C1–C10 (grade: C10, causa é o número e filete da seção, não fonte). Pendente na 005: C8, C9, C10 (classe A), o cabeçalho (PEN-11) e as diferenças de fonte da 005a (TOTAL e preço). Linha de base de 14/10 é histórica (sem fontes). Linha de base de 16/10 anterior foi descartada. |

---

## 📋 A Fazer

### Agora (antes da 005)

| ID | Tarefa | Quem | Depende de | Observação |
|---|---|---|---|---|
| 004b | Animação de saída do modal (`AnimatePresence` em `CardapioCliente.tsx`) | 🤖 | 004 | Arquivo estava fora da lista da 004. |
| INF-01 | Unificar as duas pastas `tools` (SITE_ORIGEM e repositório) | 🧠 | — | Sem enfraquecer o teste de `preparar-referencia`. Critério: versionar a pasta `referencia` (`pizzaria-referencia.html`, `README.md`, `CHANGELOG.md`) no repositório de ferramentas, com `pizzaria-referencia-local.html` e `fontes\` no `.gitignore`; ajustar `REFERENCIA_V5` e `preparar-referencia.mjs` ao novo caminho, com teste. |
| INF-03 | Rodar o `verificar` no GitHub Actions (o PC tem 3,8 GB de RAM) | 🧠 | Parte B: INF-01 | **Parte A feita (typecheck, testes, build, e2e)** em `claude/inf-03-ci` (`.github/workflows/ci.yml`, CI verde). **Parte B (verificar) depende da INF-01.** Motivo: rodadas do `verificar` no PC caem por falta de memória (ver PEN-08). |
| INF-04 | Painel Kanban automático — piloto do Plandex (`kanban:watch` com `node --watch-path`, ganchos `post-checkout`/`post-merge` em `.githooks/`, ativação por `npm run hooks:instalar`; sem dependência nova) | 🛠 + revisão 🧠 | — | **Executor:** Plandex (piloto). **Revisor:** Claude Code. **Merge:** só o Alfredo, pelo GitHub. Branch `plandex/inf-04-kanban-auto`, PR com CI. Detalhes e critérios: `tarefas/INF-04-kanban-automatico.md`. Métricas do piloto (o Claude Code anota aqui): tempo total · idas e voltas · correções do Claude Code · CI verde na 1ª tentativa · modelo(s) |

### Fila principal (ordem de `tarefas/README.md`)

| ID | Tarefa | Quem | Depende de |
|---|---|---|---|
| ARQ-02 | Migração multi-loja (lojas, `loja_id`, uuid + slug, `membros_loja` com RLS, Storage por loja) com testes de RLS: visitante, atendente, dono de outra loja | 🧠 💎 ⏸ | 005 · antes da 006 |
| 005a-2b | Checkout da referência nova (frase do pagamento, "PEDIDO PRONTO!" com selo, resumo, "VER A MENSAGEM ▾", WhatsApp com ícone, "← VOLTAR E EDITAR"). **Trava:** etapa checkout APROVADA; teste do link do WhatsApp sem alteração; taxa de `calcularTotais` | 🧠 | 005a-2a com merge · `tarefas/005a-2b-checkout.md` · **28/10:** PR #3 pronto para revisão (sem merge); com a correção da tela de carregamento (PR #4, `e3e9ccb`), checkout APROVADO 48/48 nos dois temas na 1ª rodada, links do WhatsApp idênticos (12/12); 💎 revisão de design: 5 ideias, aceitas DES-06 a DES-08; rejeitadas a rotação do ticket do cupom (já existe: é a mola `CUPOM` do PEN-22) e o acordeão do resumo (repete a DES-04) |
| 005a-2c | Modal do combo da referência nova ("Falta escolher: sabores da pizza 0/2", sabores em cards com borda, botão que mostra o que falta). **Trava:** etapa modal APROVADA; `isValid` não muda | 🧠 | PEN-14 decidida e aplicada no tools (`claude/pen-14-gaveta`, `a4c46fc`) · **liberada em 25/10** · `tarefas/005a-2c-modal-combo.md` |
| 005a-2d | Cabeçalho e grade da referência nova (carrinho `h-11 w-11`; `border-line/80 bg-bg/80 backdrop-blur-xl`; localizar a origem dos +226/+258 px da grade antes de portar). **Trava:** etapas cabecalho e visual APROVADAS | 🤖 + revisão 🧠 | — · `tarefas/005a-2d-cabecalho-grade.md` |
| 006 | Aplicar a migração da loja + conferir T17–T19 no PC + corrigir as 2 falhas do `admin.spec.ts` | 🧠 💎 ⏸ OK do Supabase | 005 · **falha da senha errada (dois `role=alert`) resolvida em `056d431`; continua 1 pulado (faltam `E2E_ADMIN_EMAIL`/`E2E_ADMIN_SENHA`)** · **a `salvar_loja` de loja única não será aplicada; vem pela ARQ-02** |
| 007 | Tema salvo no banco (servidor) | 🧠 💎 ⏸ | 002, 006 |
| 008 | Aba Cores no painel (tela) | 🤖 | 007 |
| 009 | Gravar categorias, produtos e grupos (servidor) | 🧠 💎 ⏸ | 006 |
| 010 | Painel de categorias e produtos (tela) | 🤖 | 009 |
| 011 | Editor de grupos de opções (tela) | 🤖 | 010 |
| 012 | Armazenamento das fotos (Supabase Storage) | 🧠 💎 ⏸ | 009 |
| 013 | Envio de foto no painel (tela) | 🤖 | 012 |
| 014 | Gravar bairros e cupons (servidor) | 🧠 💎 ⏸ | 006 · 💎 perguntar sobre o esquema do Supabase e validar bairros e cupons · **cupons saem da leitura pública (validação pelo servidor, ADR 001)** |
| 015 | Painel de bairros e cupons (tela) | 🤖 | 014 |
| 016 | Revisão de segurança do painel (+ as 9 vulnerabilidades do `npm audit`) | 🧠 💎 | 008, 011, 013, 015 · 💎 segunda opinião de segurança · **revisar: cupons sem leitura pública; atendente sem gravar cardápio (ADR 001)** |
| 017 | Fotos com `next/image` | 🤖 | 016 |
| 018 | Desempenho: folha de sprites, tela "Acendendo o forno", +38 kB do framer-motion | 🤖 | 017 |
| 019 | Pedido na mesa pelo QR code (`?mesa=N`) | 🧠 💎 | 005 · 💎 revisar, mexe em checkout |
| 020 | Publicar na Vercel | 🧠 + 👤 ⏸ domínio e variáveis | 016, 018, 019 |
| 021 | QR codes das mesas e plano de volta atrás | 🤖 + 👤 teste real | 020 |

### Pendências registradas (pequenas, sem data)

| ID | Pendência | Quem | Origem |
|---|---|---|---|
| PEN-01 | `src/lib/modal.ts` sem uso no código (o teste ainda usa) | 🧠 | Revisão da 003 |
| PEN-02 | O prebuild regenera `supabase/seed.sql` com quebra de linha diferente | 🧠 | Revisão da 003 |
| PEN-03 | Ao clicar num produto, um `scrollIntoView` pula a página antes do modal | 🧠 | Teste da trava (003) → conferir na 005 |
| PEN-04 | `sprint2_checkout` no tema claro não abre a gaveta da referência | 🧠 | `verificar` de 14/10 → na 005 · **na 004 a gaveta do tema claro já abre; confirmar e fechar na 005** · **16/10: 5 rodadas no claro, gaveta abriu sempre; ver PEN-08** |
| PEN-06 | Tarefa 001 (README do projeto) nunca foi concluída | 🤖 | Piloto de 12/10 |
| PEN-07 | Modal, COMBO 1: "Falta escolher: sabores da pizza 0/2" aparece na linha de base (nos dois temas), não é regressão da 004 | 🧠 | Linha de base de 14/10 → conferir na 005 |
| PEN-08 | `sprint2_checkout` no tema claro às vezes não abre a gaveta do lado original (1ª rodada de 16/10). Investigar antes ou no começo da 005, junto com a PEN-04 | 🧠 | Rodada de 16/10 (2ª rodada passou) · **16/10: 5 rodadas seguidas no tema claro, 0 gavetas não abertas; causa provável: espera da ferramenta (ver o mapa)**  · **16/10 (tarde, pouca memória):** nas rodadas do `carrinho` do dia, 2 não abriram a gaveta (`Não consegui abrir a gaveta`), 1 caiu com OOM do Node e 1 deu timeout no `page.goto`. Todas foram repetidas e passaram. Sintoma de ambiente, não de regra. |
| PEN-09 | Atualizar tailwindcss 3.4.17→3.4.19, autoprefixer e postcss numa tarefa própria, com `verificar` antes e depois (não misturar com a 005) | 🧠 | Pedido do Alfredo em 16/10, após instalação indevida que foi desfeita |
| PEN-11 | Cabeçalho: pílula de navegação, "ABERTA" e carrinho 2–4 px fora de posição (texto igual, pixel diferente). Não é fonte: as fontes já batem nos dois lados | 🧠 | 16/10 | Achado na linha de base oficial de 16/10 (`sprint2_cabecalho`) → cabeçalho da 005 |
| PEN-12 | **Migrar para Next 16 + React 19.3** (`next` ^16.4.3, `react`/`react-dom` ^19.3.1), em tarefa e branch próprias. Patch do Alfredo com `package.json` e `package-lock.json`: `C:\Projetos.Sites\_backup\deps-next16-alfredo.patch`. **Risco (versão major):** build com Turbopack, `middleware` → `proxy`, paridade visual com a v5. **Critério:** CI verde, `verificar` aprovado e revisão do 💎 | 🧠 💎 | Atualização feita pelo Alfredo em 24/10 por segurança; adiada para tarefa própria (agora fica o 15.5.x) |
| PEN-13 | `sprint2_checkout` no tema noturno instável: o número de pixels de alguns casos alterna entre duas leituras a cada execução, sem mudar o código (ex.: `entrega-mobile-pagamento` 722685 ↔ 796535 px, `entrega-desktop-pagamento` 117549 ↔ 144070 px). Investigar a causa (espera, animação, foco) sem afrouxar `--limite`. Até lá vale a regra do Alfredo de 25/10: caso que alterna precisa reproduzir os números da linha de base em ao menos uma rodada · **25/10 (auditoria da `claude/ui-polimento`):** a alternância apareceu também no tema claro (`entrega-mobile-pagamento` 759099 → 690163 px). Hipótese: captura no meio da animação do item 6 | 🧠 | `verificar` da `claude/deps-next-15-5-28` em 25/10, repetido 2× na mesma branch |
| PEN-14 | Na referência nova (25/10), a gaveta do carrinho fica sempre montada e só sai da tela pelo `transform` do Framer Motion. Com o Framer bloqueado (padrão das ferramentas), a gaveta vazia cobre o modal na captura da referência; hoje o modal só compara de verdade com `npm run modal -- --com-animacoes`. Decidir: esconder a gaveta fechada na captura (mexe na ferramenta, com OK do Alfredo) ou passar o modal a rodar com animações no `verificar` · **Decisão do Alfredo (25/10): opção 1.** As ferramentas escondem a gaveta (`aside[aria-label="Seu pedido"]`, mesmo seletor nos dois lados) nas etapas que não a abrem: modal e visual via `esconderGaveta()` em `comum.mjs`; o cabecalho já escondia. Carrinho e checkout não mudam; `--limite` intocado. Antes, a captura do modal da referência mostrava "CARRINHO VAZIO"; depois, mostra o modal. Nova linha de base: `tools/saida/linha-base-25-10-b.log` (mesmos veredictos; só os números do modal mudaram) | 🧠 | Diagnóstico de 25/10 (`aside` em `x=0` sem Framer; `translateX(409.5px)` com Framer) · tools: commit `a4c46fc`, **merge na `main` do tools em `a006a03` (25/10)**; KANBAN em `73dffb7` · **linha de base vigente: `tools/saida/linha-base-25-10-b.log`** |
| PEN-15 | Normalizar `SITE_ORIGEM` nas ferramentas: `path.resolve` no valor lido e erro claro se a pasta ou `referencia\` não existir. Com barras `/` no `.env.local`, `arquivoDaRaiz` (`tools/comum.mjs`) devolvia `null` e o servidor respondia 404 sem erro na página. Fazer junto com a INF-01, com teste | 🧠 | 25/10: `verificar` reprovou tudo com "não mostrou o cardápio"; contornado trocando o `.env.local` para barras invertidas · liga com INF-01 |
| PEN-16 | Vulnerabilidades restantes do `npm audit` depois do next 15.5.28: `postcss` interno do `next` (alta; só sai no next 16) e `postcss-selector-parser`/`postcss-nested` via `tailwindcss` 3 (moderadas; só saem no tailwind 4). **Aceitas** até a PEN-12 (next 16) e a PEN-09 (tailwind/postcss) | 🧠 | merge `d71dbd8` (25/10): a crítica do `next` saiu; 5 itens → 1 alta e 4 moderadas |
| PEN-17 | Branch `claude/ui-polimento` (10 commits de animação e interação): **em espera até o porte** (005a-2a a 2d); reaproveitar depois só o que a referência não cobre (ex.: item 7) | 🧠 ⏸ | Auditoria de 25/10 contra a referência nova |
| PEN-18 | Revisar 6 stashes antigos (só leitura, sem apagar): `stash@{0}` a `stash@{5}` (`deepseek/003`, `deepseek/001`, `main`) | 🧠 | Conferência após o reinício do PC em 25/10 |
| PEN-19 | Na etapa carrinho, a ferramenta bloqueia o Framer só na referência; o app anima (barra do mínimo, linha das etapas, pizza girando, ✕). Investigar tratamento igual nos dois lados e propor; **não implementar sem OK** | 🧠 ⏸ | 25/10: 4 diferenças repetidas no `carrinho` da `deepseek/005a-2a` vêm disso. 26/10: experimento em `claude/pen-19-movimento-reduzido` (tools): com `reducedMotion` nos dois lados, a v5 deixa os itens da gaveta fora da tela (`translate3d(-470.4px)`, carrinho salvo), então o experimento usa Framer normal nos dois lados e espera a tela estabilizar. O app não copia o defeito: `tests/e2e/reduzido.spec.ts` (`ca36a0a`, RED provado injetando o deslocamento) e nota no CLAUDE.md. Pizza girando (giro contínuo decorativo) mascarada nos dois lados, só na etapa carrinho (tools `d100414`). Linha de base da `main`: `tools\saida\linha-base-26-10.log`. Na `deepseek/005a-2a` sobra só o ✕ nos 16 casos (228/244 px no celular, 65/70 no desktop): a referência tem 14px herdados do invólucro do Artifact (linha 1, `body{font:14px …}`), o app 16px; mesma fonte (Segoe UI Symbol). Decidir onde corrigir. Sem merge · **26/10: decisão do Alfredo, `text-sm` no ✕ do app** (`deepseek/005a-2a`, `ce9e6f9`). O tamanho passou a bater, mas o `carrinho` continua REPROVADO nos 16 casos (236 px no celular, 72 no desktop, só no ✕): o glifo fica ~1 px CSS acima. Causa: o atalho `font:` do invólucro também zera o `line-height` para `normal`; o `text-sm` traz 20px. Experimento sem commit com `text-sm leading-normal`: tema claro 8/8 APROVADO (maior diferença 0–4/255). Desfeito · **26/10: decisão do Alfredo, `text-sm leading-normal`** (`dcb7722`): carrinho APROVADO 16/16; tools com merge na `main` em `e58a2a8` |
| PEN-20 | Vercel: 3 projetos ligados ao repo (`alfredsiteloja`, `-ghea`, `-rsw3`); `-ghea` e `-rsw3` falham até na `main`. Limpar antes do deploy | 🧠 ⏸ | 25/10: falham em `1978bed` e `04effe0`; no PR #2 (rascunho da 005a-2a) os 3 falharam, inclusive `alfredsiteloja` (0 s, log não lido) · 26/10: o projeto principal falhava só na 2a; Alfredo adicionou NEXT_PUBLIC_SUPABASE_ANON_KEY (publishable) na Vercel; variáveis precisam estar em Production e Preview (com as duas marcadas também para Preview, `alfredsiteloja` ficou verde no PR #2 e na `main`). Pendente: padronizar o nome da chave entre Vercel (ANON_KEY) e CI (PUBLISHABLE_KEY) |
| PEN-21 | Invólucro do Artifact define body 14px na referência; em 2b, 2c e 2d, conferir elementos sem tamanho explícito. O mesmo atalho (`body{font:14px …}`, linha 1 da referência) também põe `line-height: normal`: conferir os dois | 🧠 | 26/10: ✕ da gaveta na 005a-2a (PEN-19) |
| PEN-22 | Diagnóstico quadro a quadro da mola do ticket do cupom (onde o tempo real ainda entra); se resolvido, remover a máscara | 🧠 | 27/10: na etapa checkout (tools `claude/pen-19-checkout`), mesmo com o tempo controlado (`clock.install`, quadro a quadro) e sem Web Animations (`Element.prototype.animate` escondido), a mola de rotação do ticket (`rotate -2° → 0`) para em `transform: none` ou em `rotate(-0.00126deg)` conforme a rodada; o texto do "Remover" sai com outro serrilhado (até ~1.500 px, 234/255). Decisão do Alfredo: máscara só do botão "Remover" (`.ticket button`), nos dois lados (tools `f49693d`, README "Máscaras"). Próximo passo: registrar o `transform` do ticket a cada quadro, nos dois lados, do clique em "Aplicar" até parar, e achar o primeiro quadro em que divergem |

### Ideias de design (etiqueta `design`; só ideias, nada implementado; viram tarefa com "OK <id>")

| ID | Tarefa | Quem | Etiqueta | O que muda | Onde | Esforço | Risco | Referência na Designr |
|---|---|---|---|---|---|---|---|---|
| DES-01 | Pulso ao bater o pedido mínimo | 🧠 💎 | design | Quando `falta` chega a 0, a barra dá um pulso curto (escala 1 → 1,03 → 1) e a borda brilha em `ok` uma vez. Movimento reduzido: só a troca de cor, que já existe | Barra do pedido mínimo (`CartDrawer`, etapa 0) | P | Baixo; estado final igual à v5 (só transição) | motion.dev (exemplo da galeria) |
| DES-02 | Etapas entrando pelo lado certo | 🧠 💎 | design | Hoje o miolo sempre entra com `x: 28`; ao voltar de etapa, entrar pela esquerda (`custom` no `AnimatePresence`). Movimento reduzido: troca direta | `motion.div` do miolo da gaveta | M | Baixo; muda a animação copiada da v5, não o estado final | motion.dev, gsap.com/showcase |
| DES-03 | Confirmação ao adicionar bebida sugerida | 🧠 💎 | design | O "+" já gira no hover; falta retorno ao tocar: destaque breve do card em `accent` que volta sozinho ao normal. Movimento reduzido: sem animação, a linha nova no carrinho é o retorno | Cards de `sugestoes` (`CartDrawer`, etapa 0) | P | Baixo; estado final igual à v5 | reactbits, skiper-ui |
| DES-04 | Resumo do rodapé abrindo com mola | 🧠 💎 | design | Trocar `duration .22` + `EASE` por `MOLA_MACIA` na altura do resumo e no ▾ | Rodapé, `resumoAberto` | P | Baixo; animar `height: auto` pode engasgar em celular fraco; muda a animação da v5 | motion.dev |
| DES-05 | Mostrar qual campo falta na etapa de dados | 🧠 💎 | design | O botão já treme quando não dá para avançar; marcar também o campo vazio (nome, bairro, endereço) com borda `closed`. Movimento reduzido: só a borda | Etapa 1 (`nome`, `bairro`, `endereco`) | M | **Exige mudar a v5** (PODE ATUALIZAR): estado visível novo. Ganho de acessibilidade, com texto do erro ligado ao campo | spell.sh, originkit.dev |
| DES-06 | Pílula de Entrega/Retirada com efeito líquido | 🧠 💎 | design | O fundo que desliza entre Entrega e Retirada (`layoutId="modo-fundo"`, já com `MOLA`) ganha um achatamento curto no meio do caminho (`scaleY` 1 → 0,94 → 1), como uma pílula líquida. Movimento reduzido: troca direta, como hoje (`duration: 0`) | Etapa de entrega, `motion.span` `modo-fundo` (`CartDrawer`) | P | Baixo; estado final igual à v5 (só transição) | motion.dev (react-gallery-fruit-drinks) |
| DES-07 | Faixa da taxa do bairro caindo com mola | 🧠 💎 | design | A faixa "Entrega em {bairro}: R$ X" hoje entra com `y: -6` e a transição padrão; trocar por mola amortecida (`stiffness 300`, `damping 20`). Movimento reduzido: aparece direto, como hoje | `motion.p` da região, abaixo do `SeletorBairro` (`CartDrawer`) | P | Baixo; estado final igual à v5. Ganho pequeno: avaliar junto com DES-06 | pro.reactbits.dev |
| DES-08 | Pedido pronto entrando em cascata | 🧠 💎 | design | Hoje título, frase, selo "Agendado ·", aviso da loja fechada e botões entram juntos num bloco (`delay .6`, `y: 12`). Fazer entrar em sequência (stagger curto) depois do traço do `CheckDesenhado`, terminando no botão do WhatsApp. Movimento reduzido: tudo junto e parado, como hoje | Tela "Pedido pronto" (`enviado`, `CartDrawer`) | M | Baixo; estado final igual à v5. Atenção: o `tools` fotografa com o relógio controlado; conferir o checkout APROVADO depois | gsap.com/showcase, motionsites.ai |

### Épicos (planejados, sem implementar)

| ID | Épico | Quem | Depende de | Escopo e critérios |
|---|---|---|---|---|
| EPI-01 | **Taxa de entrega automática por bairro.** O cliente digita o CEP → endereço (ViaCEP ou equivalente) → bairro → valor cadastrado no Supabase. A escolha manual do bairro continua como alternativa (CEP não encontrado, bairro sem cadastro ou serviço fora do ar) | 🧠 💎 ⏸ | 005a-2 (bairro isolado em componente, taxa numa função de `src/lib`) · 014 (bairros gravados no Supabase) | **Abrir antes:** escolher o serviço de CEP (ViaCEP x equivalente: limite de uso, disponibilidade, chamada pelo navegador ou pelo servidor) e como casar o nome do bairro do CEP com o bairro cadastrado (grafia, acento, bairro com nome diferente). **Mensagem do WhatsApp:** mostrar o impacto (CEP e bairro no texto?) e só mudar o formato com OK do Alfredo; o teste do link continua valendo. **Obrigatório:** `/gemini-validar` nos dados de bairros; testes primeiro em `src/lib` (CEP → bairro → taxa, bairro não cadastrado, falha do serviço, escolha manual). Nenhuma chave em `NEXT_PUBLIC_*` |
| EPI-02 | **Mapa de acompanhamento da entrega.** App web simples do entregador enviando a localização (Supabase Realtime) e mapa para o cliente acompanhar | 🧠 💎 ⏸ | **Depois do Sprint 4** · T27 (pedido gravado no Supabase) | **Avaliar antes:** Leaflet + OpenStreetMap x Google Maps, com custo estimado por mês (cota grátis, preço por carregamento do mapa, regras de uso dos tiles do OSM). **LGPD:** consentimento do entregador antes de enviar a localização; aviso ao cliente sobre o rastreio; apagar o histórico de localização depois da entrega. Acesso por RLS: o cliente vê só a entrega do próprio pedido, enquanto ela estiver em andamento. Esquema do banco com OK do Alfredo antes de aplicar no Supabase |

### Depois do lançamento (Fase 7)

| ID | Tarefa | Quem |
|---|---|---|
| T27 | Gravar o pedido no Supabase | 🧠 |
| T28 | Pedidos no painel (confirmar, cancelar, balcão) | 🧠 + 🤖 |
| T29 | Relatórios no painel (sem IA) | 🧠 |
| T30 | Assistente do dono (chat com IA) | 🧠 |
| PES-01 | Pesquisa de modelagem para pedidos, carrinho e chatbot: API pública do iFood para lojistas, sistemas de delivery open source e o comportamento público do Anota Aí e do Deeliv (só como cliente comum, sem decompilar apps, sem contornar login, sem coletar dados de terceiros) | 🧠 💎 |

---

## ✅ Concluído

| ID | Tarefa | Quem | Data | Commit / observação | Gemini |
|---|---|---|---|---|---|
| 005a-2a | Gaveta do carrinho da referência nova (cabeçalho "SEU PEDIDO · N ITENS", etapas com ícones, barra do mínimo, lixeira, dica de arrastar, bebidas em grade, "TOTAL ▾", "FALTAM R$ X"). Só tela, com as regras da 005a-1 | 🤖 + revisão 🧠 | 26/10 | PR #2, merge `e48d30c` · CI e Vercel `alfredsiteloja` verdes na `main` · carrinho APROVADO 16/16 em 26/10; ✕ com text-sm leading-normal pelo invólucro do Artifact (PEN-21); testado pelo Alfredo no computador e no celular · `verificar`: cabeçalho, grade e modal idênticos à `linha-base-25-10-b.log`; checkout com diferença esperada (005a-2b); links do WhatsApp idênticos (12/12) · nova base do carrinho: `tools\saida\linha-base-26-10-b.log` | 💎 revisão de design da gaveta: ideias DES-01 a DES-05 (só ideias) |
| 005a-1 | Regras da gaveta: pedido mínimo R$ 15 com botão bloqueado; sugestão de bebida só sem bebida no carrinho; arrastar para remover mantendo a lixeira | 🧠 | 25/10 | merge `9f99253` (branch `claude/005a-1-regras`, testes `abf48fd`) · CI verde · `verificar`: cabeçalho, grade e modal iguais à linha de base de 25/10; link do WhatsApp idêntico (12/12) · **verificar de carrinho e checkout com diferença esperada (referência redesenhada em 25/10); porte na 005a-2a e 005a-2b** | 💎 no PC antigo: aceito `touch-pan-y` na linha arrastável; rejeitados desduplicar bebidas por id (b1–b12 são únicos), casar pelo título e a preocupação com bebidas em grupo obrigatório · 💎 em 25/10 (`/gemini-revisar` em `arraste.ts` e `sugestoes.ts`): APROVADO, sem problemas; dúvida: o `filter` de `sugestoes.ts:22` é redundante depois do `if` da linha 21, mantido (inofensivo e deixa explícita a regra "nunca repete") |
| INF-02 | Repositório `tools` publicado num GitHub privado (`Alfredsiteloja-tools`) | 👤 cria · 🧠 publica | 16/10 | `dbb0f95` em `main` (tools) · remote `origin` novo; o antigo `pizzaria-ferramentas` ficou como remote extra · `.env` deixou de ser rastreado (só tinha `PROJECT_ROOT`) · conferência de segredos sem achados |
| PEN-10 | Arquivos de configuração (`tailwind.config.ts`, `postcss.config.mjs`, `tsconfig.json`) sumidos da pasta do projeto | 🧠 | 16/10 | Causa: movidos por engano para a pasta Downloads do Alfredo. Conteúdo conferido com o git (idêntico, sem diferença de conteúdo; só fim de linha). Restaurados na raiz; `npm test` 144/144, typecheck e build OK. | — |
| ARQ-01 | Decidir o esquema multi-loja antes da 006 (ADR 001) | 🧠 | 16/10 | merge `25efa94` (branch `claude/arq-01`) · ADR aceito pelo Alfredo (papéis dono e atendente; regra de preço por grupo; cupons fora da leitura pública; URL decidida antes da 021) · nenhuma migração | 💎 revisou o ADR: aceitos leitura de pedidos restrita, uuid + slug e Storage por loja; rejeitado manter ids globais com sufixo |
| 🔴 BUG-02 | Link do WhatsApp do pedido agendado com a loja fechada | 🧠 | 16/10 | merge `61de613` (branch `claude/bug-02`) · 16/10: formato da v5 (agendamento antes do título); 6 links do WhatsApp passam nos dois temas | — |
| PEN-05 | Ponte do Gemini recuperada (`ai/gemini_bridge.py`) + atalhos `/gemini-*` | 🧠 | 15/10 | merge `7067729` (branch `claude/pen-05`, correções `e8a4df8`, `4d8334c`) · teste real "responda só OK" OK · `npm test` 137/137, typecheck e build OK na `main` | 💎 revisou o diff: aceitos stdin em UTF-8, `.env*` completo, stdin vazio, BOM, bloqueio por pasta; rejeitado: dúvida sobre pricing do Router (opcional, fora do caminho do Gemini) |
| — | Equipe de IAs organizada (`tarefas/`, `AGENTS.md`, `CLAUDE.md`) | 🧠 | 12/10 | 100d24a | não se aplica |
| 002 | Tokens de cor e os dois temas | 🤖 | 13/10 | d9bf883 · *marcar no todo só após a 005* | não se aplica |
| — | Correção do teste `preparar-referencia` | 🧠 | 13/10 | ceb0d04 | não se aplica |
| 003 | Janela do produto da v5 e trava de rolagem | 🤖 | 14/10 | c72fbd0…231d239 · trava testada no Chrome | não se aplica |
| — | Referência v5 registrada pelo link do Artifact | 🧠 | 14/10 | 28702f1, c91c31e | não se aplica |
| — | Arrumação da pasta (uma pasta só, na `main`) + backup | 🧠 | 14/10 | backup até 21/10 | não se aplica |
| — | Ferramentas (`tools`) recuperadas + linha de base do `verificar` (61 itens) | 👤 + 🧠 | 14/10 | tools 1ae334a, 344542d · main 225d6f7 | não se aplica |
| — | `@supabase/ssr` 0.12.7 declarado no `package.json` | 🧠 | 15/10 | claude/deps-supabase | não se aplica |
| — | `npm audit` levantado (9 itens, nenhum do Supabase) | 🧠 | 15/10 | 23a614e → tarefa 016 | não se aplica |
| 004 | Animações da v5 (grade, modal, carrinho) | 🤖 + 🧠 | 15/10 | merge `547f830` (branch `deepseek/004`) · sem reprovação nova vs linha de base 14/10 · *marcar no todo só após a 005* | — |
| 🔴 BUG-01 | Teste de ENTREGA (`pedido.spec.ts`) que falhava na `main` | 🧠 | 15/10 | não reproduzido (8/8 passou); a falha antiga era timeout do overlay do dev server | — |
| T1–T3, T16, V1 | Fundação, Supabase criado, referência v5 local | 🧠 | até 12/10 | ver `tasks/todo.md` | não se aplica |
