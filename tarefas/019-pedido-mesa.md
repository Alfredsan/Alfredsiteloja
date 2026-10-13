# 019 — Pedido na mesa pelo QR code (`?mesa=N`)

**Executor:** Claude Code  
**Branch:** `claude/019` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 26  
**Dependências:** 005

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Com `?mesa=N` no endereço, o checkout oferece "Na mesa" (sem bairro, endereço nem taxa) e a mensagem do WhatsApp sai com "Mesa N".

## Contexto

Mexe na mensagem do WhatsApp (`checkout.ts`), que é regra de negócio crítica: precisa de `/gemini-revisar`. O teste e2e novo pode virar tarefa do DeepSeek depois.

## Passos

- Ler e validar `?mesa` (só número inteiro positivo).
- Ajustar `checkout.ts` e o passo do checkout no `CartDrawer`.
- Teste e2e novo com `?mesa=7`.

## Pode alterar (somente estes)

- `src/lib/checkout.ts`
- `src/components/cart/CartDrawer.tsx`
- `tests/e2e/pedido.spec.ts` (só acrescentar casos)

## PROIBIDO alterar nesta etapa

- - `.env*`, `supabase/**`, autenticação
- - casos e2e existentes de delivery e retirada — não alterar

## Critério de pronto

- `/?mesa=7` mostra a mesa e a mensagem sai com "Mesa 7".
- Sem `?mesa`, as mensagens continuam idênticas.
- `?mesa=abc` é ignorado.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/019`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/019` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
