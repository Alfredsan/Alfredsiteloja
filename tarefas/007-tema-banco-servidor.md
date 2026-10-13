# 007 — Tema salvo no banco (parte do servidor)

**Executor:** Claude Code  
**Branch:** `claude/007` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V5 (banco e servidor)  
**Dependências:** 002, 006

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Guardar o tema do site na tabela `loja` e entregar uma ação `aplicarTema()` pronta para a tela da tarefa 008.

## Contexto

A RLS da `loja` já garante leitura pública e escrita só do admin.

## Passos

- Migração nova: `tema text not null default 'claro' check (tema in ('claro','noturno'))` na tabela `loja`.
- `carregarCardapio()` passa a devolver o tema; `layout.tsx` usa no `<html data-tema>` sem piscar o tema errado.
- Criar `src/app/admin/cores/acoes.ts` com `aplicarTema(tema)`, que grava e chama `revalidateTag('cardapio')`. Retorno no mesmo padrão de `salvarLoja` (`{ ok: true } | { ok: false, erro }`).
- Escrever no fim desta tarefa a **assinatura exata** de `aplicarTema` para o DeepSeek usar na 008.
- Teste de RLS: visitante e não-admin não mudam o tema.

## Pode alterar (somente estes)

- `supabase/migrations/*_tema_loja.sql` (novo)
- `src/lib/cardapioSupabase.ts`
- `src/lib/dados.ts`
- `src/types/cardapio.ts`
- `src/app/layout.tsx`
- `src/app/admin/cores/acoes.ts` (novo)
- testes novos

## PROIBIDO alterar nesta etapa

- - `.env*` — nunca
- - telas do painel (`src/components/admin/**`) — são da tarefa 008
- - regras de preço, checkout e horário

## Critério de pronto

- Visitante e não-admin não conseguem mudar o tema (teste).
- A página não pisca o tema errado ao carregar.
- Assinatura de `aplicarTema` documentada abaixo.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- teste de RLS como anon

## Precisa do Alfredo

OK para aplicar a migração no Supabase.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/007`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/007` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
