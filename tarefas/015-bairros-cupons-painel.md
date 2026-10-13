# 015 — Painel de bairros e cupons (tela)

**Executor:** DeepSeek  
**Branch:** `deepseek/015` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 23 (tela)  
**Dependências:** 014

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar `EntregaAdmin` e `CuponsAdmin` do original usando as ações da tarefa 014.

## Contexto

Assinaturas no fim de `tarefas/014-bairros-cupons-servidor.md`.

## Passos

- Crie os dois componentes por porte literal.
- Crie `src/app/admin/entrega/page.tsx` e `src/app/admin/cupons/page.tsx` no padrão da página da loja.
- Acrescente as abas em `CabecalhoAdmin.tsx`.

## Pode alterar (somente estes)

- `src/components/admin/EntregaAdmin.tsx` (novo)
- `src/components/admin/CuponsAdmin.tsx` (novo)
- `src/app/admin/entrega/page.tsx` e `src/app/admin/cupons/page.tsx` (novos)
- `src/components/admin/CabecalhoAdmin.tsx` (só os links)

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
- `src/lib/validarEntrega.ts` e as `acoes.ts` da 014 — do Claude Code

## Critério de pronto

- Desativar um bairro tira ele do checkout.
- Cupom novo funciona num pedido de teste.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/015`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/015` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
