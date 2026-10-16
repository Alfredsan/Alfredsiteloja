# 006 — Aplicar a migração da loja e conferir T17–T19 no PC

**Executor:** Claude Code  
**Branch:** `claude/006` (criada a partir da `main` atualizada)  
**Origem no plano:** Tasks 17, 18 e 19 (código pronto, falta conferir)  
**Dependências:** 005

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Fechar as tarefas 17 a 19: aplicar a migração `salvar_loja` no Supabase e conferir leitura do cardápio, login e painel da loja rodando no PC.

## Contexto

O código está pronto desde 08–09/10, mas `20261009120000_salvar_loja.sql` **ainda não foi aplicada** no Supabase (`chefe-paulista`). As chaves ficam no `.env.local` do Alfredo.

## Passos

- Mostrar ao Alfredo o SQL da migração e pedir o OK antes de aplicar.
- Aplicar a migração e rodar os advisors de segurança.
- Testar como visitante e como logado não-admin: nenhum dos dois grava.
- Rodar o site com o `.env.local`: cardápio vem do Supabase; com o Supabase fora, usa o JSON de reserva.
- Conferir login, "Sem acesso" para não-admin e salvar a loja refletindo no site.
- Conferir no build que nenhuma chave secreta foi para o navegador.
- Investigar e corrigir as 2 falhas do `tests/e2e/admin.spec.ts` (sem login: `ERR_ABORTED` em `/admin`; senha errada: `role=alert` não aparece). Já falham na `main` antes da 003.

## Pode alterar (somente estes)

- Supabase (com OK do Alfredo)
- `tasks/todo.md`
- correções pontuais nos arquivos das T17–T19, se algo falhar

## PROIBIDO alterar nesta etapa

- - `.env`, `.env.local` — o Alfredo cuida das chaves; nunca exibir valores
- - migrations já aplicadas (`20261005*`) — não editar, só criar novas se preciso
- - componentes visuais — não é tarefa de tela

## Critério de pronto

- Migração aplicada; advisors sem alertas.
- Critérios das T17, T18 e T19 marcados no `todo.md`.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `npm run test:e2e` (incluindo `admin.spec.ts`)

## Precisa do Alfredo

OK explícito para aplicar a migração no Supabase de produção.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/006`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/006` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_

## Nota (16/10, ADR 001 aceito)

A `salvar_loja` de loja única **não será aplicada**. Ela vem pela ARQ-02 (migração multi-loja), já com `loja_id`.
