# 018 — Reduzir a folha de sprites da montagem

**Executor:** DeepSeek  
**Branch:** `deepseek/018` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 15  
**Dependências:** 017

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Deixar a folha de sprites da montagem (1,47 MB) com até 500 KB ou fora do carregamento inicial, sem mudar a animação.

## Contexto

O Alfredo mede o Lighthouse mobile antes e depois (LCP alvo ≤ 2,5 s em 4G simulado).

## Passos

- Recomprima a folha (WebP/AVIF) ou carregue só quando o hero estiver visível.
- Não mude quadros, posições nem o tempo da animação.
- Registre no resumo o tamanho antes e depois.

## Pode alterar (somente estes)

- `src/components/home/MontagemPizza.tsx` (só o carregamento da imagem)
- a folha de sprites em `public/`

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
- `src/components/home/Hero.tsx` — o layout do topo não muda
- `src/lib/fotos.ts`

## Critério de pronto

- Folha ≤ 500 KB ou fora do carregamento inicial.
- Montagem visualmente igual.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`

## Precisa do Alfredo

Lighthouse mobile antes e depois (manual).

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/018`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/018` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
