# 002 — Tokens de cor e os dois temas (claro e noturno)

**Executor:** DeepSeek  
**Branch:** `deepseek/002` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V2 (`tasks/todo.md`)  
**Dependências:** nenhuma (V1 já feita)

> Leia o `AGENTS.md` e o `CLAUDE.md` antes de começar. Esta tarefa **autoriza escrever código de interface** apenas nos arquivos da seção "Pode alterar" (exceção combinada à regra "não altera a lógica de negócio" do `AGENTS.md`). Qualquer arquivo fora dessa lista: pare e anote a necessidade no fim desta tarefa.

## Objetivo

Copiar da referência v5 os tokens de cor dos dois temas para o app e trocar as cores fixas dos componentes pelas cores do tema, sem mudar layout.

## Contexto

A referência v5 fica em `SITE_ORIGEM\referencia\pizzaria-referencia.html` (só leitura). Ela define `:root, :root[data-tema="claro"]` e `:root[data-tema="noturno"]` com tokens novos: `--c-on-hot`, `--c-hot-mark`, `--c-pop`, `--c-pop-text`, `--c-shadow`/`--a-shadow`, `--c-field`, `--c-brilho`, `--c-extra-*`, `--g-ember-*`, `--f-picker`.

## Passos

- Copie os dois blocos de tokens da v5 para `src/app/globals.css`, sem mudar valores.
- Em `tailwind.config.ts`, acrescente as cores `onhot`, `hotmark`, `pop`, `popink` e a sombra `card`, apontando para os tokens.
- Em `src/app/layout.tsx`, coloque `data-tema="claro"` fixo no `<html>` (o tema vindo do banco é a tarefa 007).
- Troque as cores fixas que a v5 trocou: lista de bairros, fita, selos, sombra, brilho e ilustração de adicional.
- Rode `grep` por `white`, `black`, `gray-`, `orange-` e `#` solto em `src/components/**` e corrija o que achar.

## Pode alterar (somente estes)

- `src/app/globals.css`
- `tailwind.config.ts`
- `src/app/layout.tsx` (só o atributo `data-tema`)
- `src/components/cart/CartDrawer.tsx` (só classes de cor)
- `src/components/home/*.tsx` (só classes de cor)
- `src/components/ui/Arte.tsx` (só cores)
- `src/components/menu/*.tsx` e `src/components/product/*.tsx` (só classes de cor)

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
- `next.config.mjs`, `tsconfig.json`, `playwright.config.ts`, `.gitignore` — configuração do projeto (só o `tailwind.config.ts` está liberado aqui)
- qualquer mudança de layout, tamanho, espaçamento ou texto — esta etapa é **só cor**
- `src/components/admin/**` — o painel fica para as próximas tarefas

## Critério de pronto

- Nenhuma cor fora do tema nos componentes (regra 2 do `CLAUDE.md`).
- Tema `noturno` continua igual ao que já estava aprovado.
- Os testes, o typecheck e o build passam.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `grep -rnE "white|black|gray-|orange-" src/components` sem resultados

## Ao terminar

1. Commits pequenos, em português, só na branch `deepseek/002`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...deepseek/002` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
