# 010 — Painel de categorias e produtos (tela)

**Executor:** DeepSeek  
**Branch:** `deepseek/010` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 20 (tela)  
**Dependências:** 009

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Portar `CardapioAdmin` e `ProdEditor` do original: criar, editar e apagar categoria e produto (preço, descrição, selo, esgotado, ordem), **sem** grupos de opções.

## Contexto

As ações de gravação já existem em `src/app/admin/cardapio/acoes.ts` (tarefa 009). Use exatamente as assinaturas documentadas no fim de `tarefas/009-cardapio-servidor.md`.

## Passos

- Crie `CardapioAdmin.tsx` e `ProdEditor.tsx` por porte literal do original, reaproveitando `campos.tsx`.
- Crie `src/app/admin/cardapio/page.tsx` no padrão de `src/app/admin/loja/page.tsx`.
- Apagar categoria ou produto pede confirmação antes.
- Use `travarRolagem()` (de `src/lib/rolagem.ts`) se abrir algum modal.
- Acrescente a aba "Cardápio" em `CabecalhoAdmin.tsx`.

## Pode alterar (somente estes)

- `src/components/admin/CardapioAdmin.tsx` (novo)
- `src/components/admin/ProdEditor.tsx` (novo)
- `src/app/admin/cardapio/page.tsx` (novo)
- `src/components/admin/campos.tsx` (só acrescentar campos novos)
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
- `src/app/admin/cardapio/acoes.ts` e `src/lib/validarCardapio.ts` — feitos pelo Claude Code na 009
- `src/lib/rolagem.ts` — só usar, não alterar
- grupos de opções — ficam para a tarefa 011

## Critério de pronto

- Marcar produto como esgotado reflete no site e bloqueia o card.
- Apagar pede confirmação.
- Salvar uma categoria não apaga as outras.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/010`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/010` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
