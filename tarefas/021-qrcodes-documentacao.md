# 021 — QR codes das mesas e plano de volta atrás

**Executor:** DeepSeek  
**Branch:** `deepseek/021` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 25  
**Dependências:** 020

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.
>
> **Autorização extra desta tarefa:** instalar **um** pacote de geração de QR code como dependência de desenvolvimento.

## Objetivo

Gerar os QR codes das mesas (`?mesa=N`) e documentar no README como voltar para a versão anterior em 1 clique.

## Contexto

O endereço final vem da tarefa 020. O teste real de pedido em Android e iPhone é feito pelo Alfredo.

## Passos

- Crie um script que gera um PNG por mesa em `docs/qrcodes/` (ex.: mesa-1.png … mesa-N.png).
- Escreva no `README.md` a seção "Como voltar atrás" (rollback da Vercel, passo a passo).
- Atualize no README as seções desatualizadas ("Sprint 1", caminhos antigos).

## Pode alterar (somente estes)

- `docs/qrcodes/**` (novo)
- `scripts/gerar-qrcodes.mjs` (novo)
- `README.md`
- `package.json` e `package-lock.json` (só para um pacote de QR code como dependência de desenvolvimento)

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
- `next.config.mjs`, `tailwind.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto
- `CLAUDE.md`, `AGENTS.md`, `tasks/plan.md`, `tasks/todo.md`, `.claude/**` — regras e plano (só o Claude Code atualiza o todo)
- arquivos de outras tarefas em `tarefas/` (só escreva no fim **desta** tarefa) — histórico da equipe
- outros scripts em `scripts/` (só o `gerar-qrcodes.mjs` é novo e liberado)
- `tools/**` e a pasta `SITE_ORIGEM` — ferramentas de verificação e referência

## Critério de pronto

- Um QR por mesa, abrindo o cardápio com a mesa certa.
- README explica como voltar atrás em 1 clique.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`

## Precisa do Alfredo

Número de mesas e teste real de pedido em Android e iPhone.

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/021`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/021` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
