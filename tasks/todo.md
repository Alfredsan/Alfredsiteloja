# Tarefas: Pizzaria Chefe Paulista (app Next.js)

> Lista de tarefas do plano em [`plan.md`](./plan.md). Marque `[x]` ao concluir.
> Comandos padrão de verificação (rodar na raiz do projeto, `C:\Users\alfre\Alfredsiteloja`):
> `npm test` · `npm run typecheck` · `npm run build`
>
> **Definição de pronto (vale para toda tarefa):** testes passam, nada que funcionava quebrou,
> comportamento conferido rodando (`npm run dev`), README atualizado se algo mudou para quem usa.
>
> **11/10/2026 — fonte da verdade trocada para a referência v5** (`SITE_ORIGEM\referencia\pizzaria-referencia.html`).
> Toda comparação visual passa a ser contra ela, nos dois temas. Ver a Fase 2.5 (Tasks V1–V5) e o `CLAUDE.md`.

---

## Fase 0: Fundação

## Task 1: Colocar o projeto no git
**Description:** Criar o repositório git em `app-next/`, conferir o `.gitignore` (`node_modules`, `.next`, `.env.local`, `public/fotos`) e fazer o primeiro commit com o estado do Sprint 1.

**Acceptance criteria:**
- [x] `git log` mostra o commit inicial (feito pelo Alfredo em 30/09)
- [x] `git status` limpo; `node_modules` e `.env.local` não aparecem

**Verification:**
- [x] Tests pass: `npm test`
- [x] Manual check: `git status` sem arquivos pendentes

**Dependencies:** None
**Files likely touched:** `.gitignore`
**Estimated scope:** XS

## Task 2: Camada de dados única `lib/dados.ts`
**Description:** Criar `carregarCardapio(): Promise<Cardapio>` que hoje lê o `cardapio.json`. `page.tsx` passa a usar essa função em vez de importar o JSON direto. No Sprint 4 só este arquivo muda.

**Acceptance criteria:**
- [x] `page.tsx` não importa mais `@/data/cardapio.json` (só `dados.ts` importa)
- [x] A página renderiza exatamente os mesmos 55 cards (teste novo + comparação visual aprovada)
- [x] Teste novo: `carregarCardapio()` retorna menu, loja, bairros e cupons (`tests/dados.test.ts`)

**Verification:**
- [x] Tests pass: `npm test` (11 de 11)
- [x] Build succeeds: `npm run build` (conferido na nuvem com as fontes desligadas, pois lá não há acesso ao Google Fonts; **rodar também no seu PC**)
- [ ] Manual check: `npm run dev` e ver a grade igual (no seu PC)

**Dependencies:** T1
**Files likely touched:** `src/lib/dados.ts` (novo), `src/app/page.tsx`, `tests/regras.test.ts`
**Estimated scope:** S

## Task 3: Tornar a comparação visual executável no Windows
**Description:** Os scripts `tools/sprint1_visual.mjs` e `sprint1_equivalencia.mjs` apontavam para `/home/claude/...` e para uma pasta de apoio que não existe no seu PC. Corrigidos na própria pasta `tools` (a pedido do Alfredo): dependências em `tools/package.json`, caminhos relativos, sem internet, e o visual agora compara os pixels sozinho e dá o veredito.

**Acceptance criteria:**
- [x] `npm run visual` (pasta `tools`) roda sem caminhos fixos, inclusive com espaços, parênteses e "Ç" no nome da pasta
- [x] A grade passa com a mesma tolerância do Sprint 1 (diferença máx. 4/255, no celular e no desktop)
- [x] Uma mudança proposital de cor faz o teste falhar (dourado 240→250: reprovou com 10/255)

**Verification:**
- [x] Tests pass: `npm run verificar` numa cópia limpa (instalação do zero pelo lockfile)
- [ ] Manual check: rodar `npm install`, `npm run preparar` e `npm run verificar` no seu Windows

**Dependencies:** T1
**Files touched:** `tools/sprint1_visual.mjs`, `tools/sprint1_equivalencia.mjs`, `tools/comum.mjs` (novo), `tools/package.json` (novo), `tools/package-lock.json` (novo), `tools/README.md` (novo), `tools/.gitignore` (novo)
**Estimated scope:** M

### Checkpoint 0: Fundação
- [x] `npm test` e `npm run typecheck` passam (app-next)
- [ ] `npm run build` passa no seu PC
- [x] `npm run verificar` (tools) aprovado
- [ ] Commit feito

---

## Fase 1 (Sprint 2a): o cliente monta e adiciona itens

## Task 4: Estado do carrinho (Context + localStorage)
**Description:** `CartProvider` com adicionar, alterar quantidade, remover e limpar, salvando em `localStorage` com a mesma chave `CART_KEY` do original (quem já tinha itens no carrinho não perde). Funções puras separadas do React para poder testar.

**Acceptance criteria:**
- [x] Adicionar o mesmo item duas vezes cria linhas separadas, igual ao original (conferir `uid`)
- [x] Recarregar a página mantém o carrinho
- [x] `localStorage` indisponível (aba anônima) não quebra: carrinho só fica em memória

**Verification:**
- [x] Tests pass: `npm test` (novos testes do reducer do carrinho)
- [x] Build succeeds: `npm run build`

**Dependencies:** T1
**Files likely touched:** `src/lib/carrinho.ts` (novo), `src/components/cart/CartProvider.tsx` (novo), `src/app/layout.tsx`, `tests/carrinho.test.ts` (novo)
**Estimated scope:** S

## Task 5: Modal do produto, produto sem opções
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar o `ProductModal` para produtos sem grupos (bebidas, extras): foto, descrição, quantidade (`Stepper`), observação e botão "Adicionar" usando `montarLinha`. Fecha com Esc, clique fora e botão; foco preso dentro do modal.

**Acceptance criteria:**
- [x] Clicar num card de bebida abre o modal; "Adicionar" coloca no carrinho com qtd e observação
- [x] Produto esgotado não abre o modal (o card já é desabilitado, como no original)
- [x] Acessível: `role="dialog"`, foco volta ao card ao fechar, Esc fecha

**Verification:**
- [x] Tests pass: `npm test` (20/20)
- [x] Build succeeds: `npm run build`
- [x] Manual check: no celular (DevTools 390 px), abrir, adicionar, fechar

**Dependencies:** T4
**Files likely touched:** `src/components/product/ProductModal.tsx` (novo), `src/components/ui/Stepper.tsx` (novo), `src/components/menu/CardapioCliente.tsx`
**Estimated scope:** M

## Task 6: Modal do produto com grupos (tamanho, meio a meio, adicionais)
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Completar o modal com os grupos de opções: seleção via `alternarOpcao`, frações do meio a meio, mensagens de `groupError`, preço ao vivo via `linePrice`, botão desabilitado enquanto `isValid` for falso. Suportar a seleção inicial vinda do card (sabor já escolhido) e o "Montar do zero".

**Acceptance criteria:**
- [x] Pizza grande meio atum / meio americana + cobertura mostra R$ 63,00 (mesmo caso do teste existente)
- [x] Mensagens "Escolha 1" / "No máximo 2" aparecem nos grupos certos
- [x] Combos abrem com as escolhas do combo e o preço bate com o original

**Verification:**
- [x] Tests pass: `npm test` (20/20)
- [x] Build succeeds: `npm run build`
- [x] Manual check: comparar com `docs/imagens/comparacao/modal-pizza-configurada.jpg`, `modal-combo.jpg`, `modal-combo-escolhido.jpg`; teste visual do modal no `npm run visual` (tools)

**Dependencies:** T5
**Files likely touched:** `src/components/product/ProductModal.tsx`, `src/components/menu/CardapioCliente.tsx`
**Estimated scope:** M

## Task 7: Cabeçalho com contador e status aberto/fechado
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar o `Header`: logo (`Marca`), nome, selo "Aberta / Fechada" (escondido no celular) via `statusLoja` (atualiza a cada minuto) e botão do carrinho com a quantidade de itens.

**Acceptance criteria:**
- [x] Contador reflete o carrinho ao adicionar e remover
- [x] Às 17:59 mostra fechado; às 18:00 aberto (fuso da loja, não do celular)
- [x] Visual igual a `mobile-hero.jpg` / `desktop-hero.jpg` na faixa do cabeçalho

**Verification:**
- [x] Tests pass: `npm test` (37/37)
- [x] Manual check: `npm run verificar` (tools) cabeçalho APROVADO

**Dependencies:** T4
**Files likely touched:** `src/components/layout/Header.tsx` (novo), `src/components/ui/Marca.tsx` (novo), `src/app/page.tsx`
**Estimated scope:** S

### Checkpoint 1: Montar e adicionar
- [ ] Todos os 55 cards abrem o modal e adicionam ao carrinho
- [ ] Testes, build e `npm run visual` (tools) passam
- [ ] **Revisão sua antes de seguir**

---

## Fase 2 (Sprint 2b): o cliente fecha o pedido

## Task 8: Gaveta do carrinho
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar a primeira parte do `CartDrawer`: gaveta lateral com as linhas (título, escolhas, observação, preço), alterar quantidade, remover, subtotal e estado vazio. Trava a rolagem do fundo quando aberta.

**Acceptance criteria:**
- [x] Linhas mostram escolhas e frações como no original (`carrinho-itens.jpg`)
- [x] Mínimo de quantidade é 1; remover pelo botão; carrinho vazio mostra mensagem e botão para voltar ao cardápio
- [x] Subtotal = soma de `unitPrice × qty`

**Verification:**
- [x] Tests pass: `npm test` (46/46)
- [x] Manual check: comparar com `carrinho-1-item.jpg` e `carrinho-itens.jpg`

**Dependencies:** T4, T7
**Files likely touched:** `src/components/cart/CartDrawer.tsx` (novo), `src/components/cart/LinhaCarrinho.tsx` (novo)
**Estimated scope:** M

## Task 9: Checkout até o WhatsApp
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Segunda parte do `CartDrawer`: escolher delivery ou retirada, bairro (taxa), endereço, nome, telefone, pagamento (`PAGAMENTOS`), cupom (`validarCupom`), totais (`calcularTotais`) e pedido mínimo. O botão final abre `linkWhatsApp(montarMensagem(...))`. Fora do horário o botão fica bloqueado com "Abre às 18h".

**Acceptance criteria:**
- [x] Cupom inválido mostra erro; cupom de frete zera a taxa só no delivery
- [x] Abaixo do pedido mínimo o botão fica bloqueado com o aviso do valor que falta
- [x] Fora de 18:00–23:30 não é possível enviar

**Verification:**
- [x] Tests pass: `npm test` (46/46)
- [x] Build succeeds: `npm run build`
- [x] Manual check: comparar com `checkout-entrega.jpg`, `checkout-pagamento.jpg`, `pedido-pronto.jpg`, `retirada-pedido-pronto.jpg`

**Dependencies:** T8
**Files likely touched:** `src/components/cart/Checkout.tsx` (novo), `src/components/cart/CartDrawer.tsx`, `src/components/ui/Field.tsx` (novo)
**Estimated scope:** M

## Task 10: Teste ponta a ponta do pedido
**Description:** Teste Playwright que faz no navegador os pedidos reais gravados na Fase 3 (clicar, montar, preencher checkout) e confere que o link do WhatsApp gerado tem **exatamente** a mesma mensagem que o original gerava. O relógio é fixado em horário aberto e em horário fechado.

**Acceptance criteria:**
- [x] Pedido delivery com cupom e pedido de retirada geram mensagens idênticas às da Fase 3
- [x] Com o relógio em 15:00 o pedido sai como **agendado** (aviso de loja fechada antes do pagamento, escolha de horário, marcação na mensagem). Decisão de 03/10, substitui o bloqueio

**Verification:**
- [x] Tests pass: `npm run test:e2e`

**Dependencies:** T9, T3
**Files likely touched:** `tests/e2e/pedido.spec.ts` (novo), `package.json`
**Estimated scope:** M

> **04/10 — escrito e conferido aqui** (os mesmos passos rodados com a biblioteca do Playwright contra a página: as duas mensagens da Fase 3 saíram idênticas e o pedido agendado saiu marcado). **05/10 — confirmado no PC: 4 testes passaram (3.7m).**


### Checkpoint 2: Primeira versão utilizável
- [x] Fluxo completo no celular: card → modal → carrinho → checkout → WhatsApp
- [x] Todos os testes passam; commit feito
- [ ] **Decisão sua:** publicar prévia na Vercel agora? (plan.md, pergunta 1)

---

## Fase 2.5 (11/10/2026): realinhamento com a referência v5

> Decisão do Alfredo em 11/10: trocar a fonte da verdade agora, antes da vitrine, para a lógica, o carrinho e a
> paleta nova não divergirem lá na frente. Ordem: V1 → V2 → V3 → V4 (fecha também a verificação das T11–T13) →
> T17–T19 → V5.

## Task V1: Referência v5 local para comparação
**Description:** A v5 usa o cardápio de exemplo (`MENU_PADRAO`, `LOJA_PADRAO`, `BAIRROS_PADRAO`, `CUPONS_PADRAO`)
e busca logotipo, folha da montagem e fotos em `/_blob/<id>` (só existe no Claude). Criar `scripts/preparar-referencia.mjs`
que gera `SITE_ORIGEM\referencia\pizzaria-referencia-local.html` a partir da v5 **sem mudar o código dela**: injeta os
dados do `src/data/cardapio.json`, troca `/_blob/` pelos arquivos de `SITE_ORIGEM\assets` e aceita `?tema=claro|noturno`
(atributo `data-tema`). Apontar as ferramentas de `tools` para esse arquivo e acrescentar o tema às capturas
(mudança autorizada pelo Alfredo em 11/10; `--limite` continua o mesmo).

**Acceptance criteria:**
- [ ] A versão local mostra os mesmos 55 cards do app, com as fotos reais, nos dois temas
- [ ] Rodar o script de novo depois de um PODE ATUALIZAR regenera o arquivo sem edição manual
- [ ] `npm run verificar` (tools) roda contra a v5 local em `claro` e em `noturno`

**Verification:**
- [ ] Manual check: abrir a versão local no navegador nos dois temas
- [ ] Tests pass: um teste confere que o script não altera o `<script type="text/babel">` além dos dados e caminhos

**Status (12/10): feita com exceção.** Exceção aprovada pelo Alfredo: **verificar roda e reprova só pelos motivos esperados até a V4.** Rodou até o fim nos dois temas, sem erro do harness. Cada reprovação está atribuída abaixo:
- **Grade** (`sprint1_visual`, claro e noturno): altura diferente, v5 19.168 px × app 18.716 px no mobile (+452) e 7.678 × 7.420 no desktop. Cards 55/55 e fotos 36/36 batem. Motivo: layout e tema (**V4**, **V2**).
- **Modal** (`sprint2_modal`): texto e cores diferentes; o combo tem diferença máxima de 255/255. **V2** (cores) e **V4** (porte do texto e da janela).
- **Cabeçalho** (`sprint2_cabecalho`): cores diferentes, texto igual. **V2**.
- **Carrinho** (`sprint2_carrinho`): texto e cores diferentes. **V2** e **V4**.
- **Checkout** (`sprint2_checkout`): o seletor de bairro do harness espera `<select>` nativo, e a v5 usa uma lista própria. **V4** (ajuste do harness à v5).
- **Montagem** (conferida fora do `verificar`): o quadro em repouso é o mesmo nos dois lados (quadro 192, a pizza pronta, posição −3480px −2552px). Os selos "FORNO A LENHA" e "NA SUA PORTA" existem só na v5. **V4**.
- **Equivalência de regras**: passa contra a v5 (161.554 comparações idênticas). Não há regra diferente.
- **Pendência para a V4**: a v5 tem a validação de campos do passo de entrega (`erros`: "Diga como devemos chamar você.", "Escolha o bairro da entrega.", "Informe rua, número e complemento.") e o app não tem. Não altera regra de preço nem de cupom, mas é tela a portar.
- **Tailwind embutido × CDN**: equivalência aceita pelos estilos computados (1.554 elementos, sem diferença além de 6 transforms de animação do Framer). Pixels de borda de foto no desktop variam também entre duas execuções do mesmo CDN.
- **Pendência (não investigada):** numa execução, o mobile noturno no modo CDN saiu com 44.102 px de altura e 1 erro de JS. Nas execuções seguintes não reproduziu. Registrado para investigar depois.
- **Pendência do harness**: `sprint3_visual` ainda é do HTML antigo (procura `#hero-animation` e um SVG da montagem). Não está no `verificar`. Corrigir na V4.
- **Linha de base oficial do verificar em 14/10: 61 itens reprovados** (tabela por etapa), salva em `tools/linha-base/2026-10-14`. Escopo da tarefa 005.

| Etapa | Resultado | Itens reprovados |
|---|---|---|
| sprint1_equivalencia | APROVADO | 0 |
| sprint1_visual | REPROVADO | 4 |
| sprint2_modal | REPROVADO | 8 |
| sprint2_cabecalho | REPROVADO | 12 |
| sprint2_carrinho | REPROVADO | 16 |
| sprint2_checkout | REPROVADO (tema claro não rodou até o fim) | 21 |
| **Total** | | **61** |

**Dependencies:** nenhuma
**Files likely touched:** `scripts/preparar-referencia.mjs` (novo), `tools/comum.mjs`, `tools/README.md`
**Estimated scope:** M

## Task V2: Tokens e os dois temas
**Description:** Copiar da v5 os blocos `:root, :root[data-tema="claro"]` e `:root[data-tema="noturno"]` para o
`globals.css`, com os tokens novos (`--c-on-hot`, `--c-hot-mark`, `--c-pop`, `--c-pop-text`, `--c-shadow`/`--a-shadow`,
`--c-field`, `--c-brilho`, `--c-extra-*`, `--g-ember-*`, `--f-picker`); cores `onhot`, `hotmark`, `pop`, `popink` e a sombra
`card` no `tailwind.config.ts`; trocar as cores fixas que a v5 trocou (lista de bairros, fita, selos, sombra, brilho,
ilustração de adicional). `layout.tsx` entrega `<html data-tema>` (por enquanto fixo em `claro`, até a V5).

**Acceptance criteria:**
- [ ] Nenhuma cor fora do tema (regra 2); `grep` por `white`, `black`, `#` solto em componentes não acha nada
- [ ] Tema `noturno` continua pixel a pixel igual ao que já estava aprovado
- [ ] Tema `claro` igual à v5 local (comparação da V4)

**Verification:**
- [ ] Tests pass: `npm test`, `npm run typecheck`, `npm run build`

**Dependencies:** V1
**Files likely touched:** `src/app/globals.css`, `tailwind.config.ts`, `src/app/layout.tsx`, `src/components/cart/CartDrawer.tsx`, `src/components/home/*`, `src/components/ui/Arte.tsx`
**Estimated scope:** S

## Task V3: Janela do produto da v5 e trava de rolagem
**Description:** Portar a nova estrutura do `ProductModal` (barra de cima fixa de 56 px que não rola; foto e nome rolam
junto com as opções; miniatura e título na barra só quando a foto sai da tela) e criar `src/lib/rolagem.ts` com
`travarRolagem()` (body `position: fixed` guardando o `scrollY`, com contador para modal, carrinho e painel empilhados).
Usar no modal, na gaveta do carrinho e no painel.

**Acceptance criteria:**
- [ ] No iPhone (ou simulação de toque), arrastar sobre a foto do modal não rola o cardápio por trás
- [ ] Abrir o modal com o carrinho aberto e fechar um deles não destrava a página antes da hora
- [ ] Ao fechar, a página volta exatamente para onde estava
- [ ] Seleção, preço e validação do modal continuam iguais (testes da T6)

**Verification:**
- [ ] Tests pass: `npm test` (teste novo do contador da trava), `npm run test:e2e`
- [ ] Manual check: celular real ou DevTools com toque

**Dependencies:** V2
**Files likely touched:** `src/components/product/ProductModal.tsx`, `src/lib/rolagem.ts` (novo), `src/components/cart/CartDrawer.tsx`, `src/app/admin/*`
**Estimated scope:** M

## Task V6: Animações da v5 no app (framer-motion)
**Description:** A v5 anima a entrada da grade, do modal e de outros elementos com `framer-motion` 11.18.2 (`window.Motion`).
O app não tem o pacote, então essas animações não existem nele. Esta task é só para o app: adicionar `framer-motion`,
portar as animações de entrada da v5 e manter a comparação do `tools` depois que elas terminam (estado final).
Ainda não começada. Não adicionar `framer-motion` ao app antes desta task.
**Animações da v5 a portar (levantadas em 11/10, conferir na V6):** entrada dos cards da grade, entrada do modal do
produto, transições do carrinho e do painel (a conferir no código da v5 em `motion.` / `AnimatePresence`).
Nas ferramentas, a captura espera as animações de entrada terminarem; a montagem da pizza fica parada no quadro inicial,
como já é hoje (sem a classe `montagem--rodando`).

**Acceptance criteria:**
- [ ] Cada animação da v5 listada acima existe no app, com a mesma duração e curva
- [ ] Com "reduzir movimento" ligado, o estado final é o mesmo da captura (sem animação)
- [ ] `cd tools && npm run verificar` passa nas telas que dependem da animação, nos dois temas

**Verification:**
- [ ] Tests pass: `npm test`, `npm run typecheck`, `npm run build`
- [ ] Manual check: abrir o cardápio no navegador e ver a entrada

**Dependencies:** V3
**Files likely touched:** `package.json` (framer-motion), `src/components/menu/*`, `src/components/product/ProductModal.tsx`, `src/components/cart/CartDrawer.tsx`
**Estimated scope:** M

## Task V4: Refazer as comparações das Tasks 5 a 13 contra a v5
**Description:** Rodar as comparações do `tools` contra a v5 local, **em `claro` e em `noturno`**: grade,
modal (bebida, sabor, Combo 1 e 2), cabeçalho, carrinho, checkout, topo com a montagem, barra de categorias, destaques,
banner e seção da loja. Corrigir o que divergir (porte literal da v5). Fecha também a verificação pendente das T11–T13.
As exceções do `CLAUDE.md` (agendamento, mesa, barra de categorias) são conferidas por teste, não por pixel.

**Acceptance criteria:**
- [ ] Todas as comparações APROVADAS nos dois temas, com o mesmo `--limite` de antes
- [ ] Mensagem do WhatsApp idêntica à dos testes e2e da T10
- [ ] Critérios pendentes das T11, T12 e T13 marcados
- [x] 005a-1, regras da gaveta (pedido mínimo, sugestão de bebida, arrastar para remover): merge `9f99253` em 25/10. Verificar de carrinho e checkout com diferença esperada (referência redesenhada em 25/10); porte na 005a-2a e 005a-2b
- [x] 005a-2a, gaveta do carrinho da referência nova (etapa Itens): PR #2, merge `e48d30c` em 26/10. Carrinho APROVADO 16/16 em 26/10; ✕ com text-sm leading-normal pelo invólucro do Artifact (PEN-21); testado pelo Alfredo no computador e no celular
- [x] 005a-2b, checkout da referência nova (Entrega, Pagamento e Pronto): PR #3, merge `9ef12ba` em 28/10. Checkout APROVADO 48/48 em 28/10; loja fechada como divergência aceita (AGEND-*); PEN-22 alterna em até 1 caso. Correção da tela de carregamento no PR #4 (`e3e9ccb`)
- [x] 005a-2c, modal do combo da referência nova (barra do que falta, sabores em cards, botão do grupo pendente, Stepper da v5): PR #8, merge `63ea028` em 30/10. Modal APROVADO nos dois temas em 30/10; verificar completo aprovado
- [x] 005a-2d, cabeçalho, barra de categorias e grade de cards da referência nova: PR #11, merge `4d80b36` em 30/10. Cabeçalho APROVADO (6 casos, 0/255) e visual APROVADO (máscara da arte da pizza, decisão do Alfredo em 30/10), nos dois temas; ferramentas novas nos PRs #2 e #3 do tools. `verificar` inteiro APROVADO em 30/10 com a 005a-2c combinada; `npm test` 168/168, `typecheck` e `build` sem erros na `main`

**Verification:**
- [ ] Tests pass: `npm test`, `npm run typecheck`, `npm run build`, `cd tools && npm run verificar`, `npm run test:e2e`

**Dependencies:** V3
**Files likely touched:** componentes que divergirem; capturas em `tools/saida`
**Estimated scope:** M

## Task V5: Tema no banco e aba Cores no painel
**Description:** Migração que acrescenta `tema text not null default 'claro' check (tema in ('claro','noturno'))` à
tabela `loja` (a RLS da `loja` já cobre: leitura pública, escrita só admin). `carregarCardapio()` devolve o tema; o
`layout.tsx` usa no `<html data-tema>`. Portar a aba **Cores** da v5 (`CoresAdmin`): cartões com prévia dos dois temas,
clique só mostra a prévia, "Aplicar no site" grava e chama `revalidateTag('cardapio')`.

**Acceptance criteria:**
- [ ] Aplicar "Noturno" no painel muda o site para todos sem novo deploy
- [ ] Sair do painel sem aplicar volta ao tema salvo
- [ ] Visitante e logado não-admin não conseguem mudar o tema (teste de RLS)
- [ ] A página não pisca o tema errado ao carregar

**Verification:**
- [ ] Tests pass: `npm test`, `npm run test:e2e` (admin), teste de RLS como anon
- [ ] Manual check: trocar o tema no celular e no computador

**Dependencies:** T19, V2
**Files likely touched:** `supabase/migrations/*_tema_loja.sql`, `src/lib/cardapioSupabase.ts`, `src/lib/dados.ts`, `src/app/layout.tsx`, `src/app/admin/cores/*`, `src/components/admin/CoresAdmin.tsx`
**Estimated scope:** M

### Checkpoint 2.5: realinhado com a v5
- [ ] V1 a V4 feitas; todas as comparações aprovadas nos dois temas
- [ ] **Revisão sua antes de seguir** para as Tasks 17 a 19

---

## Fase 3 (Sprint 2c): vitrine

## Task 11: Hero com a montagem da pizza
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar `Hero` + `MontagemPizza` (animação com a folha de sprites e legenda), respeitando `prefers-reduced-motion`.

**Acceptance criteria:**
- [ ] Hero igual a `mobile-hero.jpg`, `tablet-hero.jpg`, `desktop-hero.jpg` (ignorando a legenda que muda com o tempo)
- [ ] Com "reduzir movimento" ligado, a montagem continua rodando (decisão do Alfredo em 04/10, igual ao original)

**Verification:**
- [ ] Manual check: `npm run visual` (tools) do hero com a animação pausada

**Dependencies:** T7
**Files likely touched:** `src/components/home/Hero.tsx` (novo), `src/components/home/MontagemPizza.tsx` (novo)
**Estimated scope:** M
> **03/10 — implementado, falta verificar no PC** (comparado aqui com o original: mesma altura no celular e no desktop. A montagem continua rodando com "reduzir movimento", confirmado pelo Alfredo em 04/10). Não marcado como feito: `npm run build` e `cd tools && npm run verificar` ainda não rodaram.

## Task 12: Barra de categorias, Destaques e banner de promoção
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar `CategoryRail` (fixa no topo, rola até a seção e marca a ativa), `Destaques` e `PromoBanner` (mostra só cupons ativos).

**Acceptance criteria:**
- [ ] Tocar numa categoria rola até ela sem ficar escondida atrás do cabeçalho
- [ ] A categoria visível fica marcada durante a rolagem
- [ ] Banner some quando não há cupom ativo
- [ ] Botão "Aplicar" no banner coloca o cupom no carrinho e mostra "Aplicado ✓" (pedido do Alfredo em 04/10)

**Verification:**
- [ ] Manual check: rolar no celular; `npm run visual` (tools) das seções

**Dependencies:** T5
**Files likely touched:** `src/components/menu/CategoryRail.tsx`, `src/components/home/Destaques.tsx`, `src/components/home/PromoBanner.tsx` (novos), `src/app/page.tsx`
**Estimated scope:** M
> **03/10 — implementado, falta verificar no PC** (barra dentro de `CardapioGrid.tsx`; ela rola só a si mesma, sem o defeito do original de rolar a página). Não marcado como feito: `npm run build` e `cd tools && npm run verificar` ainda não rodaram.

## Task 13: Seção da loja e rodapé
> **11/10 — refazer a comparação visual contra a referência v5, nos dois temas (Task V4).** O comportamento já aprovado continua valendo; só a referência visual mudou.
**Description:** Portar a seção `Loja`: endereço, horários da semana, telefone, WhatsApp, Instagram e link do Google Maps.

**Acceptance criteria:**
- [ ] Horários listados a partir de `loja.semana`
- [ ] Links de WhatsApp, telefone, Instagram e mapa abrem o destino certo no celular

**Verification:**
- [ ] Manual check: tocar em cada link no celular

**Dependencies:** T2
**Files likely touched:** `src/components/home/Loja.tsx` (novo), `src/app/page.tsx`
**Estimated scope:** S
> **03/10 — implementado, falta verificar no PC** (o original não tem link do Google Maps; não foi inventado. A nota de rodapé do protótipo ("dados de exemplo… não é canal oficial") ficou de fora de propósito. Tela "Acendendo o forno" e barra do carrinho no celular também entraram). Não marcado como feito: `npm run build` e `cd tools && npm run verificar` ainda não rodaram.

### Checkpoint 3: Página completa
- [ ] Página inteira comparada com `mobile-`, `tablet-`, `desktop-pagina-inteira.jpg`
- [ ] Todos os testes passam; commit feito

---

## Fase 4 (Sprint 3): imagens e desempenho

## Task 14: `next/image` no componente Foto
**Description:** Trocar `<img>` por `next/image` com `sizes` corretos para a grade (2/3/4 colunas), carregamento preguiçoso fora da primeira tela e AVIF/WebP automáticos.

**Acceptance criteria:**
- [ ] Grade continua visualmente igual (`npm run visual` (tools))
- [ ] Imagens abaixo da primeira tela só carregam ao rolar

**Verification:**
- [ ] Build succeeds: `npm run build`
- [ ] Manual check: aba Rede do DevTools no celular 4G

**Dependencies:** Checkpoint 3
**Files likely touched:** `src/components/product/Foto.tsx`, `next.config.mjs`
**Estimated scope:** S

## Task 15: Reduzir a folha de sprites da montagem (1,47 MB)
**Description:** Medir o Lighthouse mobile antes; depois recortar/recomprimir a folha de sprites ou carregá-la só quando o hero estiver visível. Medir de novo.

**Acceptance criteria:**
- [ ] Folha de sprites ≤ 500 KB ou fora do carregamento inicial
- [ ] LCP mobile ≤ 2,5 s (Lighthouse, 4G simulado)

**Verification:**
- [ ] Manual check: relatório Lighthouse antes/depois anexado ao commit

**Dependencies:** T11, T14
**Files likely touched:** `public/fotos/*`, `src/components/home/MontagemPizza.tsx`, `src/lib/fotos.ts`
**Estimated scope:** M

### Checkpoint 4: Desempenho
- [ ] Lighthouse mobile registrado; nenhuma regressão visual

---

## Fase 5 (Sprint 4): Supabase e painel admin

## Task 16: Projeto Supabase: tabelas, RLS e carga inicial
**Description:** Criar o projeto; **tabelas separadas** (decisão de 05/10): `categorias`, `produtos`, `grupos_opcoes`, `opcoes`, `loja`, `horarios`, `bairros`, `cupons`; RLS com leitura pública e escrita só para usuários da tabela `admins` (só o Alfredo); carga inicial gerada do `cardapio.json`.

> **05/10 — esquema e carga prontos e testados num Postgres 16 local** (`supabase/migrations/20261005120000_cardapio.sql`, `scripts/gerar-seed.mjs` → `supabase/seed.sql`): o cardápio remontado do banco bate 100% com o `cardapio.json`; visitante lê e não grava; logado que não é admin não grava; admin grava. 
>
> **05/10 — projeto criado e carregado:** `chefe-paulista` (ref `rlwmeirtxlocznbpfvff`, região São Paulo). As duas migrações foram aplicadas e o cardápio carregado; o cardápio remontado do Supabase tem o mesmo hash do banco local verificado (= `cardapio.json`). Visitante lê e não grava (0 linhas alteradas/apagadas; sem permissão de escrita); logado não-admin não altera nada; advisors de segurança e desempenho sem alertas.

**Acceptance criteria:**
- [x] Carga inicial reproduz o `cardapio.json` inteiro (comparação automática, Postgres local)
- [x] Usuário anônimo consegue ler e **não** consegue gravar (testado no Postgres local e no Supabase)

**Verification:**
- [x] Manual check: advisors de segurança do Supabase sem alertas (05/10)
- [x] Tests pass: teste de RLS como anon e como logado não-admin (05/10, via SQL no Supabase)

**Dependencies:** T2
**Files likely touched:** `supabase/migrations/*.sql` (novo), `scripts/gerar-seed.mjs` (novo), `supabase/seed.sql` (gerado), `.env.example`
**Estimated scope:** M

## Task 17: Site lê o cardápio do Supabase
**Description:** Trocar a implementação de `carregarCardapio()` para ler do Supabase, com revalidação (ex.: 60 s) e o JSON como reserva se o banco falhar.

**Acceptance criteria:**
- [ ] Site idêntico (`npm run visual` (tools) e `test:e2e` passam)
- [ ] Banco fora do ar → site mostra o cardápio de reserva, não uma tela de erro

**Verification:**
- [ ] Tests pass: `npm test`, `npm run test:e2e`

**Dependencies:** T16
**Files likely touched:** `src/lib/dados.ts`, `src/lib/supabase.ts` (novo)
**Estimated scope:** S

> **08/10 — código pronto** (`src/lib/cardapioSupabase.ts`, `src/lib/supabase/env.ts`, `src/lib/dados.ts`): lê as 5 tabelas pela API REST do Supabase com a chave pública (sem biblioteca nova), guarda por 60 s (etiqueta `cardapio`) e usa o `cardapio.json` se o Supabase falhar ou não estiver configurado. Testes: o cardápio montado das respostas do Supabase = `cardapio.json`; fora do ar → cardápio salvo (84/84). Falta rodar no PC com o `.env.local`.


## Task 18: Login do admin e rota `/admin` protegida
**Description:** Página `/admin/login` (e-mail + senha, Supabase Auth com `@supabase/ssr`), middleware que protege `/admin/*`, botão sair. Esqueleto do painel com as abas do original (Cardápio, Loja, Bairros, Cupons).

**Acceptance criteria:**
- [ ] Sem login, `/admin` redireciona para o login
- [ ] Usuário logado mas fora de `admins` não entra
- [ ] Nenhuma chave secreta no JavaScript do navegador (conferir o build)

**Verification:**
- [ ] Tests pass: teste e2e de acesso negado/permitido
- [ ] Build succeeds: `npm run build`

**Dependencies:** T16
**Files likely touched:** `src/middleware.ts`, `src/app/admin/login/page.tsx`, `src/app/admin/layout.tsx`, `src/lib/supabase-server.ts` (novos)
**Estimated scope:** M

> **08/10 — código pronto, falta instalar e testar no PC:** `npm install @supabase/ssr @supabase/supabase-js`. Login por ação no servidor (`src/app/admin/acoes.ts`), sessão em cookie renovada pelo `src/middleware.ts` (só em `/admin`), painel em `src/app/admin/page.tsx` (sem login → `/admin/login`; logado fora de `admins` → "Sem acesso"). O Alfredo (alfredsantos030@gmail.com) já está na tabela `admins`. Teste e2e em `tests/e2e/admin.spec.ts`. As abas de edição entram com as Tasks 19–23.


## Task 19: Admin da loja
**Description:** Portar `LojaAdmin`: nome, endereço, WhatsApp, telefone, horários por dia, pedido mínimo, taxa de serviço, tempos de entrega/retirada, modos atendidos.

**Acceptance criteria:**
- [ ] Mudar o horário no admin muda o status aberto/fechado do site
- [ ] Campos inválidos (WhatsApp sem dígitos, horário mal formatado) não salvam e mostram o erro

**Verification:**
- [ ] Manual check: editar, salvar, ver no site em até 60 s

**Dependencies:** T18
**Files likely touched:** `src/app/admin/loja/page.tsx`, `src/components/admin/LojaAdmin.tsx` (novos)
**Estimated scope:** M

**Notas (09/10/2026) — código pronto, falta conferir no PC:**
- `src/lib/validarLoja.ts` (12 testes em `tests/validarLoja.test.ts`): WhatsApp com 55+DDD, horário HH:MM, abrir ≠ fechar,
  valores ≥ 0, máximo ≥ mínimo, pelo menos um serviço, Instagram https. Os dois critérios de aceite têm teste.
- Migração `20261009120000_salvar_loja.sql`: grava loja + horários numa transação só (faixa errada = nada muda).
  Testada num Postgres local: visitante e logado não-admin são barrados. **Ainda não aplicada no Supabase.**
- Telas: `/admin/loja` (porte do LojaAdmin) e abas no cabeçalho do painel. Comparada com o original:
  igual, menos a caixa de envio do logotipo, que vem com as fotos (T22).
- Salvar chama `revalidateTag('cardapio')`: o site mostra na hora, sem esperar os 60 s.

## Task 20: Admin de categorias e produtos
**Description:** Portar `CardapioAdmin` + `ProdEditor` (sem grupos): criar/editar/apagar categoria e produto, preço, descrição, selo, esgotado, ordem.

**Acceptance criteria:**
- [ ] Marcar um produto como esgotado reflete no site e bloqueia no modal
- [ ] Apagar pede confirmação
- [ ] Salvar uma categoria não apaga as outras

**Verification:**
- [ ] Manual check: fluxo completo no celular

**Dependencies:** T18
**Files likely touched:** `src/components/admin/CardapioAdmin.tsx`, `src/components/admin/ProdEditor.tsx` (novos)
**Estimated scope:** M

## Task 21: Admin dos grupos de opções
**Description:** Portar `GroupEditor`: grupos (min, max, modelo de preço soma/maior/média, fracionado) e opções (preço, esgotado).

**Acceptance criteria:**
- [ ] Criar um tamanho novo aparece no modal com o preço certo
- [ ] min > max não salva

**Verification:**
- [ ] Tests pass: `npm test` (validação do grupo)
- [ ] Manual check: editar e testar no modal

**Dependencies:** T20
**Files likely touched:** `src/components/admin/GroupEditor.tsx` (novo), `src/components/admin/ProdEditor.tsx`
**Estimated scope:** M

## Task 22: Upload de foto do produto
**Description:** Portar `FotoUploader` com Supabase Storage: aceita JPG/PNG/WebP até 5 MB, redimensiona no navegador para no máx. 1200 px e salva o endereço no produto.

**Acceptance criteria:**
- [ ] Foto nova aparece no card e no modal
- [ ] Arquivo acima do limite ou de outro tipo é recusado com mensagem clara
- [ ] Só admin consegue enviar (política do bucket)

**Verification:**
- [ ] Manual check: enviar foto pelo celular

**Dependencies:** T20
**Files likely touched:** `src/components/admin/FotoUploader.tsx` (novo), `src/components/product/Foto.tsx`, `supabase/migrations/*`
**Estimated scope:** M

## Task 23: Admin de bairros e cupons
**Description:** Portar `EntregaAdmin` (bairros, taxa, ativo) e `CuponsAdmin` (código, tipo, valor, ativo).

**Acceptance criteria:**
- [ ] Desativar um bairro tira ele do checkout
- [ ] Cupom novo funciona no checkout; código repetido não salva

**Verification:**
- [ ] Manual check: criar cupom e usar num pedido de teste

**Dependencies:** T18
**Files likely touched:** `src/components/admin/EntregaAdmin.tsx`, `src/components/admin/CuponsAdmin.tsx` (novos)
**Estimated scope:** M

### Checkpoint 5: Admin completo
- [ ] Revisão de segurança (`security-and-hardening`): anônimo não grava; logado sem permissão não grava
- [ ] Alterar preço no admin aparece no site sem novo deploy
- [ ] Todos os testes passam; commit feito

---

## Fase 6: Lançamento

## Task 24: Publicar na Vercel
**Description:** Conectar o repositório à Vercel, configurar as variáveis de ambiente (a `service_role` só no servidor), domínio e HTTPS.

**Acceptance criteria:**
- [ ] Site acessível pelo endereço final com HTTPS
- [ ] Cada push na branch principal publica sozinho; cada PR gera prévia

**Verification:**
- [ ] Manual check: abrir no celular pela rede móvel (fora do Wi-Fi)

> **Decidido (24/10/2026, pendência de 11/10):** as 39 fotos de `public/fotos` (3,3 MB, bytes exatos da Fase 3, sem reencodar) foram versionadas e saíram do `.gitignore` (commit "build: versiona as fotos do cardápio"). O `copiar-fotos` continua igual e responde "já em dia" no CI e na Vercel, sem `SITE_ORIGEM`. Quando as tarefas 012/017 levarem as fotos de produto para o Supabase Storage, as versionadas ficam como padrão.

**Dependencies:** Checkpoint 2 (prévia) ou Checkpoint 5 (versão final)
**Files likely touched:** configuração na Vercel; `README.md`
**Estimated scope:** S

## Task 25: QR code das mesas, teste real e plano de volta atrás
**Description:** Gerar os QR codes (com `?mesa=N` se decidido), testar um pedido real em Android e iPhone até chegar no WhatsApp da pizzaria, e documentar como voltar para a versão anterior (rollback da Vercel; o HTML original continua guardado).

**Acceptance criteria:**
- [ ] Pedido de teste chegou no WhatsApp da pizzaria, nos dois sistemas
- [ ] QR impresso abre o cardápio direto
- [ ] README explica como voltar atrás em 1 clique

**Verification:**
- [ ] Manual check: pedido real de ponta a ponta

**Dependencies:** T24
**Files likely touched:** `README.md`, `docs/qrcodes/*` (novo)
**Estimated scope:** S

## Task 26: Pedido na mesa pelo QR code
**Description:** O QR de cada mesa abre o site com `?mesa=N`. Com mesa definida, o checkout oferece "Na mesa" (sem bairro/endereço/taxa de entrega) e a mensagem do WhatsApp sai com "Mesa N". Decisão do Alfredo em 05/10.

**Acceptance criteria:**
- [ ] `/?mesa=7` mostra a mesa no carrinho e a mensagem sai com "Mesa 7"
- [ ] Sem `?mesa`, delivery e retirada continuam com as mensagens idênticas às da Fase 3 (testes e2e)
- [ ] Valor de mesa inválido (`?mesa=abc`) é ignorado

**Verification:**
- [ ] Tests pass: teste e2e novo com `?mesa=7`

**Dependencies:** T10
**Files likely touched:** `src/lib/checkout.ts`, `src/components/cart/CartDrawer.tsx`, `tests/e2e/pedido.spec.ts`
**Estimated scope:** S

### Checkpoint final
- [ ] Todos os critérios de aceite atendidos
- [ ] Pronto para uso na pizzaria

---

## Fase 7 (depois do lançamento): pedidos no banco, relatórios e assistente com IA

> Origem: ideia do "Pizzaria Copilot" (PDF "NXT Companies", 09/10/2026). Ver `plan.md`, Fase 7, riscos e perguntas 7 e 8.

## Task 27: Gravar o pedido no Supabase
**Description:** Tabelas `pedidos` (número, criado_em, modo entrega/retirada/mesa, mesa, bairro, subtotal, desconto, frete, taxa, total, cupom, pagamento, agendado_para, status) e `pedido_itens` (produto, título, quantidade, preço unitário, escolhas, observação). Ao tocar em "Enviar no WhatsApp", uma ação no servidor grava o pedido com status `enviado`. **O servidor recalcula itens e totais a partir dos preços do banco** (o navegador pode ser adulterado). Gravação que falha não impede o cliente de mandar o WhatsApp.

**Acceptance criteria:**
- [ ] Pedido do site aparece no banco com os mesmos valores da mensagem do WhatsApp
- [ ] Preço alterado no navegador não muda o valor gravado
- [ ] Visitante não lê nem altera pedidos (RLS: só inserção pela ação do servidor; leitura só do admin)
- [ ] Dados pessoais do cliente seguem a decisão da pergunta 7 do plano
- [ ] Mensagem do WhatsApp continua idêntica (testes e2e da T10)

**Verification:**
- [ ] Tests pass: `npm test`, `npm run test:e2e`; teste de RLS como anon
- [ ] Manual check: advisors de segurança do Supabase sem alertas

**Dependencies:** T17, T24 (lançamento)
**Files likely touched:** `supabase/migrations/*_pedidos.sql`, `src/app/acoes-pedido.ts`, `src/components/cart/CartDrawer.tsx`
**Estimated scope:** M

## Task 28: Pedidos no painel
**Description:** Aba "Pedidos" no `/admin`: lista do dia (mais novos primeiro), detalhe do pedido, botões **Confirmar** e **Cancelar** (com motivo). Formulário rápido para registrar pedido feito por telefone/balcão (canal = telefone/balcão). Só pedido `confirmado` conta nos relatórios.

**Acceptance criteria:**
- [ ] Confirmar/cancelar muda o status e fica registrado quem e quando
- [ ] Pedido manual entra com canal diferente do site
- [ ] Logado que não é admin não vê pedidos

**Verification:**
- [ ] Tests pass: e2e do painel (com login do dono via variáveis de ambiente)

**Dependencies:** T27, T18
**Files likely touched:** `src/app/admin/pedidos/*`
**Estimated scope:** M

## Task 29: Relatórios no painel (sem IA)
**Description:** Funções no banco/servidor, no fuso `America/Sao_Paulo`, só com pedidos confirmados: `resumoVendas(periodo)` (faturamento, pedidos, ticket médio), `maisVendidos(periodo)`, `compararPeriodos(a, b)`, `resumoStatus(periodo)` (cancelados e motivos), vendas por dia da semana. Tela de relatórios no painel com esses números.

**Acceptance criteria:**
- [ ] Com um conjunto de pedidos conhecido, todos os números batem com a conta feita à mão (teste automático)
- [ ] "Hoje" e "esta semana" seguem o calendário da pizzaria (pedido às 23h50 conta no dia certo)
- [ ] Pedido cancelado ou só "enviado" não entra no faturamento
- [ ] Tela deixa claro quando o número é só do canal digital

**Verification:**
- [ ] Tests pass: testes das funções com pedidos de exemplo

**Dependencies:** T28
**Files likely touched:** `supabase/migrations/*_relatorios.sql`, `src/lib/relatorios.ts`, `src/app/admin/relatorios/*`
**Estimated scope:** M

## Task 30: Assistente do dono (chat com IA)
**Description:** Chat no painel ("Quanto vendemos hoje?", "Qual pizza vendeu mais no mês?", "Compare esta semana com a anterior"). A IA **não acessa o banco nem faz contas**: ela escolhe uma das funções da T29 (por chamada de ferramenta), o servidor valida os parâmetros, executa e devolve os números, e a IA só explica. Atalhos: "Resumir o dia", "Comparar semanas", "Mais vendidos". Cada resposta mostra de onde vieram os números.

**Acceptance criteria:**
- [ ] Só o admin usa o chat; chave da IA só no servidor (nunca `NEXT_PUBLIC_`)
- [ ] Nenhum nome, telefone ou endereço de cliente é enviado à IA
- [ ] Os números da resposta são exatamente os das funções da T29
- [ ] Limite de uso por dia e registro de custo

**Verification:**
- [ ] Tests pass: perguntas de exemplo → função certa com parâmetros certos (IA simulada)
- [ ] Manual check: 10 perguntas reais do dono conferidas com a tela de relatórios

**Dependencies:** T29; decisão da pergunta 8 do plano (provedor de IA)
**Files likely touched:** `src/app/admin/assistente/*`, `src/lib/assistente.ts`
**Estimated scope:** M

### Checkpoint 7
- [ ] Relatórios conferidos com conta manual
- [ ] Assistente responde só com números do servidor; nenhum dado pessoal vai para a IA
- [ ] **Revisão sua antes de seguir** para alertas, custos ou multiempresa

## Porte da v5 nova (ADR-020)

- [x] **P1 (tema, cabeçalho, hero e barra inferior): feita** (PR #17, merge `1f017d8`; fecha com a P1b). Os 8 casos originais do `sprint2_cabecalho` (cabeçalho e barra inferior) aprovam nos dois temas, inclusive `barra-rolado-mobile` no claro (2/255), depois da P1b. Os casos do hero ficam classificados na linha de base v4: `hero-fechada-mobile` aprova (0/255); `hero-mobile` e `hero-desktop` só diferem no ponto "aberta" (`animate-ping`), divergência aceita no CLAUDE.md.
  - Pendências da P1: o selo "Na sua porta" oscila no app em 2 a 3 de 10 rodadas (PEN-27, não bloqueia); revisão de design (Gemini) **pendente do modelo principal** (`gemini-3.8-flash`, 503 em 13/11; o reserva não vale para criar cards).
- [x] **P1b (TituloSecao, Destaques em bento, Como funciona, faixa do cupom): feita** (PR do app depois do PR #7 do `tools`). `sprint1_equivalencia` 14/14; os 8 casos originais do `sprint2_cabecalho` aprovam; nenhuma etapa pior que a linha de base v3 (v4 em `tools\saida\linha-de-base-v5-nova-v4.json`). Os seis casos novos (Destaques, Como e Promoções) ficam reprovados, classificados por causa: cards pequenos no visual antigo até a P2, botão de favorito e linha do Google até a P4, e a posição do Como funciona, que vem do Destaques acima.
  - A causa do `barra-rolado-mobile` era a falta desses blocos acima do `#cardapio` (4446 px na v5 e 2855 px no app). A P2 vem depois.
  - Pendências: PEN-28 (imagens do PromoBanner), PEN-29 (**não publicar em produção antes da P3**: o passo 2 de "Como funciona" fala em CEP e o checkout ainda pede o bairro) e PEN-30 (equivalência do Destaques no `tools`).
- [x] **P2b (cartão novo, grade com caixa por categoria, trilho, Destaques com o cartão novo): feita** (PR #24, sem merge até o OK do Alfredo; 15/11). `ItemCard` da v5 (1537-1633) no lugar do `ProductCard`; `secao-cat` + `pilula-cat` + scrollspy da v5; `useCelular`/`FADE_CARD` seguros na hidratação; favorito = `TODO(P4)`. Saídas: `typecheck` ok, `npm test` 203/0, `build` ok, `referencia` ok, `test:e2e` completo 2 de 2 verdes a frio (33 passam, 1 pulado; `workers: 1` fora do CI, TEST-1). `verificar` v8 (`toolssaidalinha-de-base-v5-nova-v8.*`) e v10 (`-v10.*`, referência estável do `como-*`): `como-mobile` aprova (1-2/255) e `como-desktop` também com o PR #10 do `tools` (instável antes: 2, 11 e 29/255); `destaques-*` só diferem pelos 5 corações (P4); `sprint1_visual`: **0,0 px de diferença em todas as categorias comuns** (mobile 6686,0 e desktop 6318,3 px nos dois lados) e a diferença total (1901,4 px no celular, 1803,0 no desktop) é só as 3 seções de bebida, classificação (a) até a P2c; carrinho: variação sem causa provada (239→252), (a), reavaliar na P3. Peso: cardápio ~1,2 MB de fotos no 1º carregamento (teto de 1,5 MB aceito).
  - Pendências: **PERF-1** (otimizar a folha da montagem, 4,9 MB, **antes de publicar em produção**), TEST-2 (margem de 5 s do "senha errada"), DES-13 ("a partir de" de 9-10 px, é da v5), PR #9 do `tools` (casos do trilho, PEN-23) e #10 (como-desktop estável). Ordem de merge: app #24, depois tools #9 e #10. ADR-023 e o cofre só depois dos merges. Revisão de design do Gemini **pulada** (sem resposta do modelo principal).
- [x] **P2e (modal do produto da v5 nova: formas, carrossel de sabores, marcador, capa recortada): feita** (PR #25, merge `acc7e1e` em 16/11, com o `tools` #11 antes). Saídas em 16/11: `typecheck` ok, `npm test` 213/0, `build` ok (exit 0), e2e `modal-combo` 3/3 no celular; `verificar` v12 (`tools\saida\linha-de-base-v5-nova-v12.log`): `sprint1_equivalencia` APROVADO (14/14), as outras 5 etapas reprovam, todas classificadas pelo ADR-020, sem piora contra a v11. **Modal:** texto igual nos 4 casos nos dois temas e o `bebida` deixou de dar ERRO (tools #11); `bebida` (780×984 contra 780×952), `combo1` e `combo2` (245/255): favorito, (a) até a P4; `sabor` (239/231 de 255): favorito (linha do título 44 px contra 27,5 px, desloca o miolo 16–16,5 px CSS), (a) até a P4, mais o bloco Observação (161,5 contra 164 px), divergência aceita do invólucro (PEN-33, CLAUDE.md). Estilos computados do card marcado idênticos; alinhando as capturas, as bordas dos cards coincidem e sobram só 3 linhas de texto em posição fracionária, a confirmar com resto zero na P4. **Grade** (`sprint1_visual`, cards 55/43): seções de bebida, (a) até a P2c/P2d. **Cabeçalho:** `hero-*` = ponto `animate-ping` (divergência aceita); `destaques-*` = corações (P4); `promocoes-*` e `trilho-*` = (a), causas registradas (PEN-28, PEN-23). **Carrinho:** (a), reavaliar na P3. **Checkout:** (b) régua quebrada, o pedido `entrega-mobile` trava no original desde a v9.
  - Ordem de merge decidida pelo Alfredo: `tools` #11 primeiro, depois app #25. **O merge do #25 publica na produção** (Production Branch = `main`). Pendências: resposta do Alfredo sobre clientes reais no endereço (PEN-29), ARQ-03 (nada aplicado), revisão de design do Gemini não feita nesta rodada.
- [x] **ARQ-03 (colunas `imagem_id_nova` e `sem_fundo` no Supabase, passos 1 e 2): feita** (PR #27, merge `d503b17`, 16/11). Passo 1 (4 colunas) e passo 2 (12 produtos e 240 opções) aplicados com OK do Alfredo; `conferir-banco-arq03` = banco IGUAL (0 divergências); e2e local 39 passaram, 1 pulado; `npm test` 216/0 na `main`, `typecheck` e `build` ok. **Passo 3 (contração) não feito.** Pendências: PR #28 (aviso de 400 em desenvolvimento e SQL final), MIG-01 (migrações antigas x histórico; nenhum `db push`), SEG-01 (senha vazada antes da P5).
- **`verificar` v13 na `main` (16/11, `tools\saida\linha-de-base-v5-nova-v13.log`):** equivalência APROVADA (14/14); `sprint1_visual`, `sprint2_modal`, `sprint2_cabecalho`, `sprint2_carrinho` e `sprint2_checkout` reprovam, **idênticas à v12** (única diferença: `hero-desktop` claro 39→35/255, o ponto `animate-ping`). Classificação ADR-020: (a) esperado por escopo ou decisão: grade (bebidas P2c/P2d), modal (favorito P4 + divergência aceita do bloco Observação), `hero-*` (`animate-ping`, divergência aceita), `destaques-*` (corações P4), `promocoes-*` (PEN-28) e `trilho-*` (PEN-23), carrinho (P3); (b) régua quebrada: checkout (`entrega-mobile` trava no original desde a v9).
- [x] **P2c (seção Bebidas: Lista e "Ver todos", faixas de volume): feita** (app: PR #30, merge `0aa6080`; `tools`: PR #12, merge `2a8f7f7`; 17/11; o `tools` entrou primeiro). Pendências que seguem abertas: PEN-35 (até a P2d), PEN-37 (contraste), PEN-38 (checklist antes de divulgar o endereço), PEN-34, PEN-36, ARQ-04. Histórico da tarefa: Regras em `src/lib/bebidas.ts` (`ehBebida`, `tierBebida`, ordem por volume, agrupamento), com os valores esperados gerados executando o código da própria v5 (`scripts/gerar-esperado-bebidas.ts`; a v5 dá 3 pequenas, 4 médias, 4 grandes e 1 máxima). Componentes em `src/components/bebidas/` (porte literal de `CardBebida`, `ListaBebidas`, `GradeBebidas` e da caixa/seletor do `BarrilInterno`); as 3 categorias de refrigerante viram uma seção `#sec-bebidas` e uma pílula no trilho. Decisões do Alfredo (17/11): roda do mouse nativa, sem escala no hover com movimento reduzido, seletor só com Lista e "Ver todos" e padrão Lista no celular até a P2d, esqueleto de altura reservada, cores das faixas em classes `.faixa-*` (sem tokens novos). Saídas em 17/11: `typecheck` ok, `npm test` 235/0, `build` exit 0, e2e 49 passam e 1 pulado (o login do dono). Medidas: estilo computado dos 12 cards igual ao da v5 nos dois temas, celular e desktop (só difere o card sob o mouse, que a v5 escala e o app não, com movimento reduzido); caixa da Lista 1120×537,08 (desktop) e 380×567,08 (celular) nos dois lados; esqueleto com a mesma altura da seção pronta (537,08 e 567,08 px) e CLS 0,0000 nas seções a partir de Bebidas; 0 fotos de bebida no carregamento e 12 fotos, 539.302 bytes (0,51 MB), depois de rolar.
  - **`verificar` na branch (17/11, `tools\saida\p2c-bebidas\verificar-app-p2c.log`, `tools` na `main` `02f5101`):** equivalência APROVADA; as outras 5 etapas reprovam. Contra a v13: **grade** passou de cards 55/43 e fotos 52/40 para **43/43 e 40/40**; sobra a diferença de tamanho (780×13598 contra 780×14796 no celular, 1152×6479 contra 1152×7064 no desktop) porque o `sprint1_visual` bloqueia o framer e, sem ele, a v5 não desenha a seção Bebidas, enquanto o app desenha: classe (a) até o PR do `tools` (exclusão de `#sec-bebidas` no `sprint1_visual`, aprovada pelo Alfredo, e casos `bebidas-*` com o framer carregado). **`trilho-mobile` e `trilho-desktop` passaram a APROVAR** nos dois temas (1/255, texto igual; era a PEN-23, o trilho agora tem a pílula "Bebidas" como a v5). Modal, `hero-*`, `destaques-*`, `promocoes-*`, carrinho e checkout: iguais à v13, mesma classificação. Avisos: saiu o `desktop-novo: NÃO ESTABILIZOU em 5 fotos` e apareceu um `original: NÃO ESTABILIZOU em 3 s` (lado da v5, PEN-32).
  - **`verificar` v14 (17/11, `tools\saida\linha-de-base-v5-nova-v14.log`, app na `feat/p2c-bebidas` + `tools` na `feat/p2c-bebidas-casos`, PR #12 do `tools`):** equivalência e a etapa nova `sprint2_bebidas` **APROVADAS** (4 casos nos dois temas, 1–2/255, 12/12 cards e fotos). Reprovam, iguais à v13 na classificação ADR-020: `sprint1_visual` (agora 780×13598 e 1152×6479 nos dois lados, 43/43 cards e 40/40 fotos; sobram só os 43 corações de favorito, P4, e pixels isolados de borda), modal, cabeçalho, carrinho e checkout (b). **`bebidas-grade-mobile` aprova a 390 px** (caixas de 1965,75 px nos dois lados); os 50 px da PEN-35 foram medidos a 412 px e continuam registrados lá, classe (a), até a P2d. Prova de mutação: faixa média `#D99A7D`→`#C99A7D` reprova com 16/255; desfeita, aprova. ADR-025 no PR do `tools`; ADR da P2c e cofre depois dos merges (tools primeiro, app depois).
  - **`verificar` na `main` pós-merge (17/11, `tools\saida\linha-de-base-v5-nova-v14-main.log`; app `0aa6080`, `tools` `2a8f7f7`)** e tabela ADR-020 contra a v14 (e a v13): `npm test` 235/0, `typecheck` e `build` ok; e2e completo no CI 49 passam e 1 pulado (o do admin).

    | Etapa | Resultado | Classe (ADR-020) | Contra a v14 |
    |---|---|---|---|
    | `sprint1_equivalencia` | APROVADO (14/14) | n/a | igual |
    | `sprint1_visual` | reprova: 43/43 cards e 40/40 fotos, 780×13598 e 1152×6479 dos dois lados; sobram corações de favorito (P4) e pixels de borda | (a) | igual (só ruído de fração: 43,0042 → 43,0047%; aviso `desktop-original: NÃO ESTABILIZOU em 5 fotos`, lado da v5, PEN-32) |
    | `sprint2_modal` | reprova: `bebida` 780×984 contra 780×952, `sabor` 239/231, `combo1` e `combo2` 245 | (a) favorito (P4) + Observação (PEN-33) | igual |
    | `sprint2_bebidas` | **APROVADO** (4 casos, 2 temas, 1–2/255) numa 2ª rodada; **na rodada do `verificar` o `bebidas-lista-mobile` reprovou (86/255 claro, 22/255 noturno)** e em 3 rodadas isoladas e numa 2ª etapa inteira aprovou (2 e 1/255) | indeterminada | **pior numa rodada, ver nota** |
    | `sprint2_cabecalho` | reprova: `hero-*` (`animate-ping`), `destaques-*` (corações, P4), `promocoes-*` (PEN-28); `trilho-*` aprovam | (a) | igual (`hero-desktop` 39→35 e 45→17/255, o ponto `animate-ping`) |
    | `sprint2_carrinho` | reprova | (a), reavaliar na P3 | igual |
    | `sprint2_checkout` | reprova (`entrega-mobile` trava no original) | (b) régua quebrada | igual |

    Nota: o `bebidas-lista-mobile` da rodada do `verificar` ficou 86/255 (claro) e 22/255 (noturno) sem aviso de instabilidade e sem mudança de código entre a v14 e a `main` (só `playwright.config.ts`, `KANBAN.md` e o comentário do ADR do `tools`). Causa não provada; suspeita de carga na máquina (havia trabalho de cofre e PR do `tools` rodando durante a etapa). Pede uma rodada limpa do `verificar` antes de liberar a P2d.
  - Pendências: PR do `tools` aberto (#12, sem merge); ADR da P2c e o cofre depois do merge; PEN-34 (subtítulo), PEN-35 (máscara do seletor e os 50 px do `bebidas-grade-mobile` até a P2d), PEN-36 (título com volume, P5), PEN-37 (contraste herdado), ARQ-04 (campo de tipo). Revisão de design do Gemini feita: DES-32 a DES-36, só ideias.
- [x] **P2d (Barril 3D da seção Bebidas): feita** (app: PR #32, merge `6bfdfcb`; e2e do movimento reduzido: PR #33, `0005310`; `tools`: #15 e #16, casos `bebidas-barril-*`, ADR-027; 19/11). Verificada nas linhas de base v15 (main `0005310`) e v16 (depois dos #17, #18 e #34), registradas abaixo. Histórico da tarefa (19/11). Regras em `src/lib/barril.ts` (provadas iguais executando o código da v5, fixture `tests/fixtures/barril-v5.json`); componentes `BarrilBebidas`, `BarrilFace`, `BarrilGarrafa`; `SecaoBebidas` com 3 modos (padrão: Barril no celular, Lista no desktop; `aria-label` "Bebidas em galeria 3D"); só nasce perto da tela (`useQuandoPerto`) e pré-carrega em duas etapas. Saídas em 19/11: `typecheck` ok, `npm test` 296/0, `build` exit 0, e2e `barril` + `bebidas` 23/23 (mais o teste do peso no desktop). `sprint2_bebidas`, 6 casos nos dois temas: aprovados, 1–5/255 (desktop claro do Barril varia 3, 4, 5 em 3 rodadas; limite 6). Prova de mutação (anel `#F0C060`→`#C0F060`): 37/255 reprova; desfeito, 4/255. Peso: 0 fotos no carregamento; Barril do celular 5 fotos (0,23 MB) na 1ª etapa; Lista e Barril do desktop 12 fotos, 539.302 bytes (0,51 MB); teto 12 fotos e 0,6 MB. **Desempenho com CPU 4x (12 giros + 3 s parado, mesmo ambiente nos dois lados):** desktop v5 35,3 fps (61 quadros >33 ms de 294) × app 35,6 fps (50 de 300); celular v5 49,4 fps × app 54,2 fps; sem diferença de quadros que justifique mexer (tarefas longas: v5 0, app 2 no desktop, máx. 56 ms) (decisão C do Alfredo, 19/11), card PEN-39. Pendências: merges (tools #15, tools #16, depois o PR do app); `verificar` completo na `main` depois dos merges; ADR da P2d e cofre depois do merge.
- [x] **P1c (seção "A loja" da v5): feita** (PR #34, merge `1aaaf99`; `tools` #17 `16e6166` e #18 `6ede0bc`, mergeados antes do app) (etapa nova `sprint2_loja`, casos `loja-mobile` e `loja-desktop`)** (19/11). Antes: o `Loja.tsx` era o porte do HTML **original** (texto solto, sem cartão nem ícone, sem botão do WhatsApp nem rodapé). Agora é o porte literal da v5 (linhas 5519-5663): fundo `surface2`, `TituloSecao`, grade de 4 cartões (contato com pílula e ícones, horários com a linha de hoje, bairros em chips, chamadas com o botão "Chamar no WhatsApp" e o Instagram), rodapé "© 2026 …", movimento (`MotionConfig reducedMotion="user"`, hover e toque). Cinco commits: casca e cartões; bairros, WhatsApp, Instagram e rodapé; movimento; e2e; docs. **Prova no `tools`:** `sprint2_loja` reprovava no app antigo (1656,25 contra 1117 px no celular, 887,5 contra 575 no desktop, ícones 1/7, links e texto) e **aprova** no novo, dois temas, 0–1/255; mutação (`bg-surface2`→`bg-surface`) reprova com 46/255. Saídas em 19/11: `typecheck` ok, `npm test` 296/0, `build` exit 0, e2e `loja` 6/6 (altura da pílula, CLS 0,0000, links, movimento; mutação da reserva da pílula reprova com 29,1 px). Divergências aceitas: pílula com altura reservada no servidor, sem `animate-ping` nem deslize de seta com movimento reduzido, ano fixo 2026 (PEN-40). Achado fora do escopo: barra de progresso do topo (P1d).
- **`verificar` v15 (19/11, main `0005310` + `tools` main, `tools\saida\linha-de-base-v5-nova-v15.log`) e v16 (19/11, depois dos merges #17, #18 e #34, `tools\saida\linha-de-base-v5-nova-v16.log`, linha de base limpa):** equivalência APROVADA (14/14) nas duas. **v15:** `sprint2_bebidas` aprovada (6 casos); a única piora contra a v14 era o caso `bebida` do `sprint2_modal`, que virou ERRO (o app abre no Barril no celular e a etapa só trocava para a Lista no lado da v5), corrigida no `tools` #17. **v16:** `sprint2_bebidas` e a etapa nova `sprint2_loja` (`loja-mobile` e `loja-desktop`, 0–1/255) **APROVADAS**; reprovam `sprint1_visual`, `sprint2_modal`, `sprint2_cabecalho`, `sprint2_carrinho` e `sprint2_checkout`, sem piora contra a v15 (todas as linhas ✗ iguais, exceto `bebida`, que voltou de ERRO para o tamanho: 780×984 contra 780×952). Avisos "NÃO ESTABILIZOU" (PEN-32): 4 na v14, 6 na v15, 7 na v16. Classificação ADR-020 da v16: (a) esperado por escopo ou decisão: grade (corações, P4), modal (`bebida` tamanho e `sabor`/`combo1`/`combo2` por favorito, P4, e Observação, PEN-33), `hero-*` (`animate-ping`, divergência aceita), `destaques-*` (corações, P4), `promocoes-*` (PEN-28), `trilho-*` (PEN-23), carrinho (P3); (b) régua quebrada: checkout (`entrega-mobile` trava no original desde a v9).
- [x] **P1d (barra de progresso do topo da v5): feita** (app: PR #36, merge `dc074a9`; `tools`: #19, `32c9515`, casos `progresso-meio-*` e `progresso-fim-*` no `sprint2_cabecalho`; 19/11). Verificada na linha de base v18 (`tools\saida\linha-de-base-v5-nova-v18.log`, depois dos merges; v17 na branch): os 4 casos `progresso-*` aprovam nos dois temas (1/255) e os demais vereditos seguem como na v16. Histórico da tarefa (19/11). A v5 tem um fio de 3 px no topo (`BarraProgresso`, linhas 6914-6922) cuja largura segue a rolagem; o app não tinha. Porte literal montado antes do cabeçalho no `PageClient`, tokens `hot2`/`accent`, `top: env(safe-area-inset-top)` (o `layout.tsx` já tem `viewportFit: cover`). Divergências aceitas: movimento reduzido sem a mola (`reduzido ? scrollYProgress : suave`) e `pointer-events-none`. **Prova no `tools`:** os 4 casos reprovavam como AUSENTE (app sem barra) e **aprovam** agora, dois temas, 1/255; mutações: gradiente `from-hot2`→`from-accent` reprova os 4 com 14/255; largura fixa em 0,5 reprova `progresso-fim-*` com 182/255 e texto. e2e `barra-progresso` 4/4 (32/32 em 8 repetições); mutação (mola no movimento reduzido) reprova (0,147 contra 0,5).
- [x] **P3a (cabeçalho da gaveta da v5): feita no app** (PR #38, merge `34bcd48`; 20/11). Porte de `referencia.html:3698-3726` e `PassosCheckout` (3086): altura igual à v5 (0 px nos 8 casos; antes 4,5 px vazio e 10 px com itens; causa: o `<p>` da loja, não a fonte herdada), encolhe ao rolar, movimento reduzido sem transição, ouvinte passivo. `npm test` 296/296, `typecheck`, `build` ok, e2e `gaveta-cabecalho` 5/5. `verificar` v20 (`tools\saida\linha-de-base-v5-nova-v20.log`): carrinho vazio 240 → 0/255 nos dois temas; nenhuma etapa mudou de veredito. Resta na gaveta: P3b. Pendências: PR do `tools` do carrinho rolado; `.trilho-passos` aguarda OK do Alfredo (ADR-021 (b) por analogia); DES-37 a DES-39.
- [x] **P3b, T2 (rodapé da gaveta da v5): feita no app** (branch `feat/p3b-t2-rodape`, 22/11, [[ADR-034-p3b-decisoes]]). Porte de `referencia.html:4243`: a linha da entrega ("Entrega · a calcular", bairro ou "Retirada") só aparece com `step > 0`. O resumo "Total ▾" por `matchMedia` (≥ 768 px, lido depois de montar, estado inicial igual ao do servidor, v5 3438) **já estava portado** (`CartDrawer.tsx:106-109`); a T2 só o cobre com teste. e2e novo `gaveta-rodape` (4 testes: sem linha de entrega no passo Itens e com ela no passo Entrega, desktop aberto e celular recolhido, sem aviso de hidratação com carrinho salvo; mutação sem o `step > 0`: 3 reprovam). `npm test` 296/296, `typecheck`, `build` ok; e2e `gaveta`, `gaveta-cabecalho`, `gaveta-rodape`, `reduzido` e `pedido` 23/23. `verificar`: mesmo resumo da v20 (3 aprovados, 5 reprovados); no `sprint2_carrinho`, o texto que difere nos 12 casos passou de {"Bebidas sugeridas", "Entrega", "a calcular"} para só "Bebidas sugeridas" (T4); pixels do corpo (229 a 255/255) seguem até a T3 e a T4; `vazio` 0/255. Próximas: T3, T4.
- [x] **P3b, T4 (TrilhoBebidas da gaveta, porte literal da v5): feita no app** (branch `feat/p3b-t4-trilho`, 22/11, [[ADR-034-p3b-decisoes]], DES-42 aprovado). Componente novo `src/components/cart/TrilhoBebidas.tsx` (v5 2963-3054): `aria-label="Bebidas sugeridas"`, `touch-pan-x overscroll-x-contain scroll-px-4 snap-x snap-mandatory scroll-smooth`, `snap-start`, `pb-3 pt-1`, arraste por mouse (snap desligado durante o arraste, captura do ponteiro), botão com `whileHover`/`whileTap`/`whileFocus` em mola 400/28, `draggable={false}`; **roda vertical nativa (D3)**. DES-42: a marca do arraste é limpa ao soltar. Em movimento reduzido: sem cascata, sem escala e sem rolagem suave (como já era). `grade` e `subir` saíram do `CartDrawer`. e2e novo `gaveta-trilho` (13 testes: mouse real down/move/up, DES-42, roda nativa, Tab até cartão fora da vista, nenhum `aria-hidden` focável, toque por CDP horizontal e diagonal, efeito do `touch-pan-x`, movimento reduzido); mutações (sem `touch-pan-x`, sem a limpeza do DES-42): reprovam 3. `npm test` 296/296, `typecheck`, `build` ok; e2e `gaveta`, `gaveta-trilho`, `gaveta-rodape`, `reduzido`, `pedido` 36/36. `verificar`: mesmo resumo da v20; no `sprint2_carrinho` o **texto** passou a bater nos 12 casos (antes só faltava "Bebidas sugeridas"); pixels do corpo (229 a 255/255) até a T3; `vazio` 0/255. Próximas: T3, DES-41a/41c/41b, PEN-42, FER-02.
- [x] **P3b, T3 (corpo do passo Itens da gaveta): feita no app** (branch `feat/p3b-t3-itens`, 22/11, [[ADR-034-p3b-decisoes]]). Procurados antes nos ADRs, no KANBAN, no `todo.md`, no `CLAUDE.md` e em `tarefas/`: **nenhum dos três desvios foi aprovado** (vinham do porte de 26/10, `005a-2a`, feito sobre a referência de 25/10, antes da v5 nova). Porte de `referencia.html:3135-3146` (raio), `3758-3770` (barra) e `3735-3745` (`key`): `ItemCarrinho` com `--r-card` (22 px) no `li` e no fundo vermelho do arraste (o cartão de dentro segue `--r-md`, como na v5); barra do pedido mínimo sem caixa (`mb-4 px-1 py-1`); `key` do bloco animado `enviado ? 'pronto' : (carrinho.length ? step : 'vazio')`, que não remonta o bloco ao fechar e abrir a gaveta. e2e novo `gaveta-itens` (4 testes: raios 22/22/14 px, barra sem borda nem fundo com 4 px de padding, mesmo bloco depois de fechar e abrir e outro ao mudar de passo, vazio intacto); mutação (as 3 mudanças revertidas): 3 reprovam. `npm test` 296/296, `typecheck`, `build` ok; e2e `gaveta`, `gaveta-itens`, `gaveta-trilho`, `gaveta-rodape`, `gaveta-cabecalho`, `reduzido`, `pedido` 40/40 (o teste do `touch-pan-x` da T4 foi ajustado: a gaveta ficou ~30 px mais baixa; o cenário passou a duas linhas no carrinho, o gesto parte do meio do percurso e uma checagem garante que o dedo começa sobre o trilho; **o piso de 30 px foi restaurado**, e a prova de 0 px sobre a faixa não mudou). **`verificar`: `sprint2_carrinho` APROVADO pela primeira vez** (16 de 16 casos de corpo entre 0 e 4/255, `vazio` 0, `pizza-combo-rolado` incluído; limite 6/255 intacto); as outras 4 etapas reprovadas e as 3 aprovadas são as mesmas da v20. Próximas: DES-41a/41c/41b, DES-44, PEN-42, FER-02.
- [ ] **DES-41a (foco devolvido ao fechar a gaveta): implementada, aguardando `verificar` estável** (branch `feat/des-41a-foco-gatilho`, 23/11, [[ADR-034-p3b-decisoes]]; decisão do Alfredo em 23/11: só vira "feita" quando o `verificar` inteiro aprovar depois da correção da régua, sem exceção ao critério). `npm test` 296/296, `typecheck`, `build` e e2e 114 passaram (1 ignorado). O `sprint2_carrinho` oscila com e sem a mudança (3 rodadas de cada: 1 de 3 aprovou com ela, 0 de 3 sem ela), em casos diferentes a cada rodada.
- [ ] **DES-41c (Esc fecha a gaveta): implementada, aguardando `verificar` estável** (branch `feat/des-41c-esc`, 27/11, [[ADR-034-p3b-decisoes]]; escopo do Alfredo em 27/11; mesma regra da DES-41a: só vira "feita" quando o `verificar` inteiro aprovar depois da correção da régua, sem exceção). A v5 não fecha a gaveta com Esc. Ouvinte na captura do `window` (`CartDrawer.tsx`): não fecha com a lista de bairros aberta nem com outro diálogo `aria-modal` por cima (o modal do produto fecha sozinho); num campo de texto, fecha; o foco volta ao gatilho pela DES-41a. e2e novo `gaveta-esc` 7/7 (28/11: o 1º Esc com a lista de bairros aberta fecha só a lista e o foco volta ao botão do seletor; o 2º fecha a gaveta), 0 avisos de console; mutação: sem a captura, o modal e a gaveta fecham juntos (reprova); sem a trava da lista, o Esc da lista fecha a gaveta (reprova). `npm test` 296/296, `typecheck`, `build`, e2e 120 passaram (1 ignorado), `reduzido.spec.ts` intacto. `verificar` (app com a DES-41c, `tools` na `feat/carrinho-rolado`): 4 aprovadas (`sprint1_equivalencia`, `sprint2_bebidas`, `sprint2_loja`, `sprint2_carrinho`) e 4 reprovadas, as mesmas da v20 (`sprint1_visual`, `sprint2_modal`, `sprint2_cabecalho`, `sprint2_checkout` com o `entrega-mobile` travando no original, como na v20). Classificação (ADR-020, nomes corrigidos em 28/11): `sprint1_visual`, `sprint2_modal` e `sprint2_cabecalho` (destaques, promoções; hero só pelos pontos `animate-ping`, divergência aceita) = (a) esperado (novidade da v5 ainda não portada); `sprint2_checkout` = (b) régua quebrada (a ferramenta trava no lado da v5, fluxo novo do CEP); nenhuma (c) régua mais rigorosa. Regressão do app: nenhuma. A mudança de 28/11 é só no e2e; o `src/` é o mesmo da rodada do `verificar`.
- [ ] **DES-41b (foco entra na gaveta ao abrir pelo teclado): implementada, aguardando `verificar` estável** (branch `feat/des-41b-foco-ao-abrir`, 02/12, [[ADR-034-p3b-decisoes]]; liberada pelo "mergeei" do Alfredo em 02/12; mesma regra da DES-41a: só vira "feita" quando o `verificar` inteiro aprovar). A v5 deixa o foco no gatilho, fora da gaveta. No app, um clique com `detail === 0` (Enter ou Espaço no botão do cabeçalho ou na barra flutuante) marca a abertura pelo teclado (`page-client.tsx`); ao abrir, a gaveta põe o foco no próprio painel "Seu pedido" (`tabIndex={-1}`, sem anel, sem parada do Tab, sem rolar a página), e o Tab seguinte cai no ✕. Pelo mouse ou toque, nada muda. Ao fechar, a DES-41a devolve o foco ao gatilho. e2e: 5 casos novos em `gaveta-foco.spec.ts`; em `gaveta-esc.spec.ts`, o caso "Esc com o foco ainda no gatilho (sem a DES-41b)" virou "Esc logo depois de abrir pelo teclado (foco no painel)", com uma asserção a mais.


## Pendências registradas (a corrigir depois, sem mexer agora)

- [ ] `src/lib/modal.ts` está sem uso no app; o teste ainda o importa. Remover junto com o teste, sem enfraquecer a cobertura.
- [ ] O `prebuild` (`scripts/gerar-seed.mjs`) regenera `supabase/seed.sql` a cada build e deixa o arquivo modificado no Git. Decidir se o seed fica versionado ou se é gerado fora do repositório.
- [ ] Falha antiga do e2e `tests/e2e/admin.spec.ts` (já existia na `main` antes da 003): "sem login, /admin" dá `net::ERR_ABORTED` e estoura o timeout; "senha errada" não recebe o aviso `role="alert"`. Investigar antes de tratar o painel do dono como pronto.
- [ ] Ao clicar num produto, um `scrollIntoView` pula a página antes de abrir o modal (o `scrollY` muda sozinho). Conferir contra a v5 na tarefa 005.
- [ ] Pasta original `C:\Users\alfre\Alfredsiteloja` bagunçada: está no branch `claude/referencia-artifact`, com arquivos fora do Git (`src/app`, `src/components`, `src/lib/*`, `src/middleware.ts` etc.) e 4 scripts faltando no repositório. Organizar antes de qualquer merge a partir dela.
- [ ] Duas pastas tools (`SITE_ORIGEM\tools` com node_modules e `Alfredsiteloja\tools` com as ferramentas). Unificar em uma só antes da tarefa 005, sem enfraquecer o teste de preparar-referencia.
- [ ] **Tarefa 016 (revisão de segurança): `npm audit` em 2026-10-15, 9 vulnerabilidades (3 moderadas, 6 altas), nenhuma com `@supabase/*`; já existiam antes da 004/deps.** Não aplicado `npm audit fix` (o fix sugerido é trocar Tailwind 3 por 4, quebra de versão maior).
  - `next` 15.5.26 (dependência de produção, direta) · moderada · cache poisoning em SSG/ISR (GHSA-4jqv-mc3x-m676) e DoS persistente (GHSA-mcj8-r9…). Fix: `next@15.5.27+` (patch da mesma linha). Afeta produção se o site for servido por Next próprio (self-hosted); na Vercel depende da configuração de cache.
  - `postcss` 8.4.31 embutido no `next` · alta · XSS via `</style>` no stringify, leitura de arquivo via `sourceMappingURL` (GHSA-qx2v-qp2m-jg93 e outros). Roda no build/dev, não no navegador do cliente. Sobe junto com o `next`.
  - `tailwindcss` (devDependency, direta) · alta · cadeia `chokidar`/`fast-glob`/`micromatch`/`braces`/`postcss-nested`/`postcss-selector-parser` (moderada). Só ferramenta de desenvolvimento e de build de CSS. Fix só com Tailwind 4 (breaking).
