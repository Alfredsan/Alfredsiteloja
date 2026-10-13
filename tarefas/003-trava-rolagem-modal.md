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

_(preencher ao terminar)_
