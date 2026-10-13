# 017 — Fotos com `next/image`

**Executor:** DeepSeek  
**Branch:** `deepseek/017` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 14  
**Dependências:** 016

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Trocar o `<img>` do componente `Foto` por `next/image`, com `sizes` corretos e carregamento preguiçoso fora da primeira tela.

## Contexto

A grade usa 2, 3 ou 4 colunas conforme a largura. A troca para a ilustração quando a foto falha (`onError`) precisa continuar funcionando.

## Passos

- Troque `<img>` por `next/image` em `Foto.tsx`, mantendo o `onError`.
- Configure `images` em `next.config.mjs` para o domínio do Supabase Storage (sem chaves).
- Confirme que a grade continua visualmente igual.

## Pode alterar (somente estes)

- `src/components/product/Foto.tsx`
- `next.config.mjs` (só a seção `images`)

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
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano (só o Claude Code atualiza o todo)
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe
- `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto (só o `next.config.mjs` está liberado aqui)
- `src/lib/fotos.ts` — o endereço das fotos não muda

## Critério de pronto

- Grade visualmente igual (`cd tools && npm run verificar`).
- Imagens abaixo da primeira tela só carregam ao rolar.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `cd tools && npm run verificar`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/017`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/017` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
