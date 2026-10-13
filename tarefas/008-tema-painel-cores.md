# 008 — Aba Cores no painel (tela)

**Executor:** DeepSeek  
**Branch:** `deepseek/008` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V5 (tela)  
**Dependências:** 007

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar a aba **Cores** da v5 (`CoresAdmin`) para o painel, usando a ação `aplicarTema` criada na tarefa 007.

## Contexto

Na v5, a aba mostra cartões com prévia dos dois temas. Clicar só mostra a prévia; o botão "Aplicar no site" grava. Sair sem aplicar volta ao tema salvo.

## Passos

- Leia no fim de `tarefas/007-tema-banco-servidor.md` a assinatura de `aplicarTema`. Não altere essa ação.
- Crie `src/components/admin/CoresAdmin.tsx` por porte literal da v5.
- Crie `src/app/admin/cores/page.tsx` seguindo o padrão de `src/app/admin/loja/page.tsx` (a checagem de admin já existe lá; copie a mesma chamada, sem mudá-la).
- Acrescente a aba "Cores" em `CabecalhoAdmin.tsx`.

## Pode alterar (somente estes)

- `src/components/admin/CoresAdmin.tsx` (novo)
- `src/app/admin/cores/page.tsx` (novo)
- `src/components/admin/CabecalhoAdmin.tsx` (só o link da aba)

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
- `src/app/admin/cores/acoes.ts` — feito pelo Claude Code na 007
- `src/app/layout.tsx` e `src/app/globals.css` — tema já resolvido nas tarefas 002 e 007

## Critério de pronto

- Clicar num tema mostra a prévia sem gravar.
- "Aplicar no site" muda o site sem novo deploy.
- Sair sem aplicar volta ao tema salvo.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/008`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/008` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
