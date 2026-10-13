# 011 — Editor de grupos de opções (tela)

**Executor:** DeepSeek  
**Branch:** `deepseek/011` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 21  
**Dependências:** 010

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar `GroupEditor`: grupos (min, max, modelo de preço soma/maior/média, fracionado) e opções (preço, esgotado), dentro do `ProdEditor`.

## Contexto

A gravação e a validação do servidor já existem (tarefa 009). A tela deve mostrar o erro antes de enviar (ex.: min > max), mas a validação do servidor continua sendo a final.

## Passos

- Crie `GroupEditor.tsx` por porte literal do original.
- Ligue o `GroupEditor` ao `ProdEditor` e envie pelas ações da 009.
- Crie testes novos da tela, se fizer sentido (e2e: criar um tamanho e ver no modal com o preço certo).

## Pode alterar (somente estes)

- `src/components/admin/GroupEditor.tsx` (novo)
- `src/components/admin/ProdEditor.tsx`
- testes e2e novos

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
- `src/lib/validarCardapio.ts` e `src/app/admin/cardapio/acoes.ts` — do Claude Code
- `src/lib/pricing.ts` e `src/lib/modal.ts` — o cálculo de preço do modal não muda

## Critério de pronto

- Criar um tamanho novo aparece no modal com o preço certo.
- min > max não salva e mostra o erro.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/011`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/011` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
