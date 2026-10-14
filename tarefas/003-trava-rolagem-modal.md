# 003 — Janela do produto da v5 e trava de rolagem

**Executor:** DeepSeek  
**Branch:** `deepseek/003` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V3  
**Dependências:** 002

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar a nova estrutura do `ProductModal` da v5 e criar uma trava de rolagem única, usada pelo modal, pelo carrinho e pelo painel.

## Contexto

Na v5, a barra de cima do modal tem 56 px e fica fixa; a foto e o nome rolam junto com as opções; a miniatura e o título aparecem na barra só quando a foto sai da tela. No iPhone, arrastar sobre a foto hoje rola o cardápio por trás.

## Passos

- Crie `src/lib/rolagem.ts` com `travarRolagem()` que devolve uma função `destravar()`. Use `body { position: fixed }` guardando o `scrollY`, e um **contador** para modal, carrinho e painel abertos ao mesmo tempo (só destrava quando o último fechar).
- Crie `tests/rolagem.test.ts` cobrindo: travar 2x e destravar 1x mantém travado; destravar a última volta ao `scrollY` salvo.
- Porte a estrutura do modal da v5 em `ProductModal.tsx` (porte literal: copie JSX e classes da v5, regra 1 do `CLAUDE.md`).
- Use `travarRolagem()` no modal e na gaveta do carrinho. **Não** mude seleção, preço nem validação do modal.

## Pode alterar (somente estes)

- `src/lib/rolagem.ts` (novo)
- `tests/rolagem.test.ts` (novo)
- `src/components/product/ProductModal.tsx`
- `src/components/cart/CartDrawer.tsx` (só a chamada da trava)

## PROIBIDO alterar nesta etapa

- `.env`, `.env.*` e qualquer arquivo com chaves — segredos (área proibida)
- `supabase/**` (migrations e `seed.sql`) — banco de dados (área proibida)
- `src/middleware.ts` e `src/lib/supabase/**` — sessão e conexão (autenticação)
- `src/app/admin/login/**`, `src/app/admin/acoes.ts`, `src/app/admin/exigirAdmin.ts` — login do painel (autenticação)
- qualquer `acoes.ts` dentro de `src/app/admin/**` — ações que gravam no banco (são do Claude Code)
- `src/lib/cardapioSupabase.ts` e `src/lib/dados.ts` — leitura do banco
- `src/lib/pricing.ts`, `checkout.ts`, `carrinho.ts`, `hours.ts`, `menu.ts`, `validarLoja.ts` — regras de negócio já provadas iguais ao original
- `src/data/cardapio.json` e `src/types/cardapio.ts` — dados e tipos do cardápio
- testes que já existem em `tests/**` (você pode **criar** testes novos) — regra 3 do CLAUDE.md
- `package.json` e `package-lock.json` — nenhuma dependência nova sem autorização na tarefa
- `scripts/**`, `tools/**` e a pasta `SITE_ORIGEM` (referência, backup, migration) — são a referência e as ferramentas de verificação
- `next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano (só o Claude Code atualiza o todo)
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe
- `src/lib/modal.ts` — a lógica de seleção do modal não muda nesta etapa
- `src/components/admin/**` — a trava no painel entra quando o painel usar modal (tarefa 010)

## Critério de pronto

- Arrastar sobre a foto do modal não rola o cardápio por trás (simulação de toque no DevTools).
- Modal e carrinho abertos juntos: fechar um não destrava a página.
- Ao fechar, a página volta exatamente para onde estava.
- Testes antigos do modal (`tests/modal.test.ts`) continuam passando sem alteração.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/003`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/003` e o Alfredo faz o merge.

## Resumo do executor

Branch: `deepseek/003` (3 commits, sem merge).

**O que foi feito**

- `src/lib/rolagem.ts`: `travarRolagem()` com `body { position: fixed }`, guardando o `scrollY`, e um **contador** (`trava.n`) para modal + carrinho empilhados — só o último a fechar destrava e devolve a página ao lugar (`window.scrollTo({ top, behavior: 'instant' })`). Idêntico ao `travarRolagem` da v5.
- `tests/rolagem.test.ts`: cobre travar 2x/destravar 1x (segue travado), destravar a última (volta ao `scrollY` salvo) e chamada repetida ignorada.
- `src/components/product/ProductModal.tsx`: portada a **estrutura** da v5 — barra de cima fixa de 56 px (`h-14`, `shrink-0`, `touch-none`, que não rola) com a miniatura e o título aparecendo só quando a foto sai da tela (`heroRef`, limite da v5); a foto e o nome agora rolam junto com as opções, dentro da lista. A trava de rolagem entrou no lugar do `overflow:hidden` do body, e o foco usa `preventScroll: true`. Seleção, preço e validação (`alternarOpcao`, `linePrice`, `isValid`, `groupError`, `confirm`) **não** mudaram.
- `src/components/cart/CartDrawer.tsx`: a gaveta usa `travarRolagem()` (era `body.style.overflow`), mantendo os resets ao fechar.

**Verificação**

- `npm test` → **137 pass / 0 fail** (inclui `tests/rolagem.test.ts` e `tests/modal.test.ts` sem alteração).
- `npm run typecheck` → sem erros.
- `npm run build` → `✓ Compiled successfully` (5 páginas geradas).
- `npm run test:e2e` → **5 passou, 1 pulado, 1 falhou**. A falha é a `admin.spec.ts › senha errada: avisa e não entra` (`getByRole('alert')` casa 2 elementos: o erro do formulário e o `__next-route-announcer__` do Next). **É pré-existente**: rodei `npx playwright test tests/e2e/admin.spec.ts` com as minhas mudanças no stash e falha igual, sem relação com esta tarefa. Os 4 testes de pedido (`pedido.spec.ts`) passam.

**Pendências / problemas para o revisor**

1. **`src/lib/modal.ts` ficou sem uso.** A lógica de recolher a foto agora segue a v5 (`heroRef.offsetHeight - 12`), então `deveRecolherFoto` não é mais chamada pelo modal — mas `tests/modal.test.ts` continua passando (testa `modal.ts` direto). Como `src/lib/modal.ts` está na lista de "PROIBIDO alterar", não removi; o Claude Code decide se apaga o par `modal.ts`/`modal.test.ts`.
2. **Extras da v5 não portados de propósito:** barra de progresso dos grupos obrigatórios, indicadores animados das opções e `ValorAnimado` dependem de `framer-motion` (que o app não tem — **Task V6**) e não são exigidos pelo critério de pronto desta tarefa. Ficam para a V4/V6.
3. **Teste e2e do admin (`tests/e2e/admin.spec.ts`) falhando antes desta tarefa.** Está em `tests/**`, que não posso alterar nesta etapa — precisa de um ajuste (`getByRole('alert')` → seletor específico do erro, ex. `#erro`/`getByText`). Sugestão, não feito.
4. Bom lembrar: a verificação visual contra a v5 (`tools npm run verificar`) é da **Task V4**; esta tarefa pediu só `npm test`, `typecheck`, `build` e `test:e2e`.
