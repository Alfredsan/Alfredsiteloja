# 004 — Animações da v5 no app (framer-motion)

**Executor:** DeepSeek  
**Branch:** `deepseek/004` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V6  
**Dependências:** 003

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.
>
> **Autorização extra desta tarefa:** instalar `framer-motion@11.18.2` (só esse pacote).

## Objetivo

Adicionar as animações de entrada da v5 (grade, modal, carrinho) usando `framer-motion`, com o mesmo tempo e a mesma curva.

## Contexto

A v5 usa `framer-motion` 11.18.2 (`window.Motion`). Procure por `motion.` e `AnimatePresence` no `<script type="text/babel">` da v5 para listar cada animação. A montagem da pizza (`MontagemPizza`) **não** entra aqui.

## Passos

- Instale **apenas** `framer-motion@11.18.2` (`npm install framer-motion@11.18.2`).
- Liste no resumo cada animação encontrada na v5 (elemento, duração, curva).
- Porte cada uma para o componente correspondente, copiando os valores da v5.
- Respeite `prefers-reduced-motion`: com ele ligado, o elemento aparece direto no estado final.

## Pode alterar (somente estes)

- `package.json` e `package-lock.json` (só a entrada do `framer-motion`)
- `src/components/menu/*.tsx`
- `src/components/product/ProductModal.tsx`
- `src/components/cart/CartDrawer.tsx`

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
- `scripts/**`, `tools/**` e a pasta `SITE_ORIGEM` (referência, backup, migration) — são a referência e as ferramentas de verificação
- `next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano (só o Claude Code atualiza o todo)
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe
- `src/components/home/MontagemPizza.tsx` e `Hero.tsx` — a montagem tem regra própria
- `src/lib/rolagem.ts` — já aprovado na tarefa 003

## Critério de pronto

- Cada animação listada existe no app com a mesma duração e curva da v5.
- Com "reduzir movimento" ligado, o estado final é igual ao da captura.
- Nenhuma outra dependência foi adicionada.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/004`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/004` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
