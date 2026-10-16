# 016 — Revisão de segurança do painel (Checkpoint 5)

**Executor:** Claude Code  
**Branch:** `claude/016` (criada a partir da `main` atualizada)  
**Origem no plano:** Checkpoint 5  
**Dependências:** 008, 011, 013, 015

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Conferir de verdade que visitante e logado sem permissão não gravam nada, e que nenhuma chave secreta vai para o navegador.

## Contexto

Usar a skill `security-and-hardening` e pedir `/gemini-revisar` no diff das tarefas 007 a 015.

## Passos

- Testar cada ação de gravação como anon e como logado não-admin.
- Conferir o JavaScript do build (nenhuma `service_role`, nenhum `NEXT_PUBLIC_` com segredo).
- Rodar os advisors do Supabase.
- Alterar um preço no painel e ver no site sem novo deploy.

## Pode alterar (somente estes)

- correções de segurança, com aviso ao Alfredo
- `tasks/todo.md`

## PROIBIDO alterar nesta etapa

- - `.env*` — nunca exibir valores
- - telas (correções visuais viram tarefa do DeepSeek)

## Critério de pronto

- Nenhuma gravação possível sem ser admin (testado).
- Checkpoint 5 marcado no `todo.md`.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e`

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/016`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/016` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_

## Nota (16/10, ADR 001 aceito)

Incluir na revisão:
- cupons não são lidos pelo visitante (leitura pública removida; validação pelo servidor);
- o atendente não grava cardápio nem preços (só pedidos);
- pedidos e dados de clientes sem leitura pública; RLS checa `loja_id` contra `membros_loja`.
