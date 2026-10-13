# 013 — Envio de foto no painel (tela)

**Executor:** DeepSeek  
**Branch:** `deepseek/013` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 22 (tela)  
**Dependências:** 012

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar o `FotoUploader`: aceita JPG/PNG/WebP até 5 MB, redimensiona no navegador para no máximo 1200 px e envia pela ação da tarefa 012.

## Contexto

Use a assinatura documentada no fim de `tarefas/012-fotos-storage.md`.

## Passos

- Crie `src/lib/redimensionar.ts` (função pura que calcula o novo tamanho) e `tests/redimensionar.test.ts`.
- Crie `FotoUploader.tsx` e coloque no `ProdEditor`.
- Mensagem clara para arquivo grande demais ou de outro tipo.

## Pode alterar (somente estes)

- `src/components/admin/FotoUploader.tsx` (novo)
- `src/lib/redimensionar.ts` (novo)
- `tests/redimensionar.test.ts` (novo)
- `src/components/admin/ProdEditor.tsx` (só para incluir o uploader)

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
- `src/app/admin/fotos/acoes.ts` — do Claude Code
- `src/components/product/Foto.tsx` — tarefa 017

## Critério de pronto

- Foto nova aparece no card e no modal.
- Arquivo acima de 5 MB ou de outro tipo é recusado com mensagem clara.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/013`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/013` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
