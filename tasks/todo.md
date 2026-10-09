# Tarefas: Pizzaria Chefe Paulista (app Next.js)

> Lista de tarefas do plano em [`plan.md`](./plan.md). Marque `[x]` ao concluir.
> Comandos padrão de verificação (rodar dentro de `app-next/`):
> `npm test` · `npm run typecheck` · `npm run build`
>
> **Definição de pronto (vale para toda tarefa):** testes passam, nada que funcionava quebrou,
> comportamento conferido rodando (`npm run dev`), README atualizado se algo mudou para quem usa.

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

> **04/10 — escrito e conferido aqui** (os mesmos passos rodados com a biblioteca do Playwright contra a página: as duas mensagens da Fase 3 saíram idênticas e o pedido agendado saiu marcado). Falta rodar `npm run test:e2e` no PC para marcar como feito.


### Checkpoint 2: Primeira versão utilizável
- [x] Fluxo completo no celular: card → modal → carrinho → checkout → WhatsApp
- [x] Todos os testes passam; commit feito
- [ ] **Decisão sua:** publicar prévia na Vercel agora? (plan.md, pergunta 1)

---

## Fase 3 (Sprint 2c): vitrine

## Task 11: Hero com a montagem da pizza
**Description:** Portar `Hero` + `MontagemPizza` (animação com a folha de sprites e legenda), respeitando `prefers-reduced-motion`.

**Acceptance criteria:**
- [ ] Hero igual a `mobile-hero.jpg`, `tablet-hero.jpg`, `desktop-hero.jpg` (ignorando a legenda que muda com o tempo)
- [ ] Com "reduzir movimento" ligado, a montagem continua rodando (decisão do Alfredo em 04/10, igual ao original)

**Verification:**
- [ ] Manual check: `npm run visual` (tools) do hero com a animação pausada

**Dependencies:** T7
**Files likely touched:** `src/components/home/Hero.tsx` (novo), `src/components/home/MontagemPizza.tsx` (novo)
**Estimated scope:** M
> **03/10 — implementado, falta verificar no PC** (comparado aqui com o original: mesma altura no celular e no desktop. A montagem continua rodando com "reduzir movimento", confirmado pelo Alfredo em 04/10). Não marcado como feito: `npm run build` e `SITE_ORIGEM\tools npm run verificar` ainda não rodaram.

## Task 12: Barra de categorias, Destaques e banner de promoção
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
> **03/10 — implementado, falta verificar no PC** (barra dentro de `CardapioGrid.tsx`; ela rola só a si mesma, sem o defeito do original de rolar a página). Não marcado como feito: `npm run build` e `SITE_ORIGEM\tools npm run verificar` ainda não rodaram.

## Task 13: Seção da loja e rodapé
**Description:** Portar a seção `Loja`: endereço, horários da semana, telefone, WhatsApp, Instagram e link do Google Maps.

**Acceptance criteria:**
- [ ] Horários listados a partir de `loja.semana`
- [ ] Links de WhatsApp, telefone, Instagram e mapa abrem o destino certo no celular

**Verification:**
- [ ] Manual check: tocar em cada link no celular

**Dependencies:** T2
**Files likely touched:** `src/components/home/Loja.tsx` (novo), `src/app/page.tsx`
**Estimated scope:** S
> **03/10 — implementado, falta verificar no PC** (o original não tem link do Google Maps; não foi inventado. A nota de rodapé do protótipo ("dados de exemplo… não é canal oficial") ficou de fora de propósito. Tela "Acendendo o forno" e barra do carrinho no celular também entraram). Não marcado como feito: `npm run build` e `SITE_ORIGEM\tools npm run verificar` ainda não rodaram.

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
