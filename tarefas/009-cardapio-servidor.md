# 009 — Gravar categorias, produtos e grupos (parte do servidor)

**Executor:** Claude Code  
**Branch:** `claude/009` (criada a partir da `main` atualizada)  
**Origem no plano:** Tasks 20 e 21 (gravação)  
**Dependências:** 006

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Criar as ações que gravam categorias, produtos e grupos de opções no Supabase, para as telas das tarefas 010 e 011.

## Contexto

Decisão de 05/10: tabelas separadas (`categorias`, `produtos`, `grupos_opcoes`, `opcoes`). O admin salva a categoria inteira, como o `saveCat` original. Salvar uma categoria não pode apagar as outras.

## Passos

- Migração com função transacional (padrão da `salvar_loja`): `salvar_categoria`, `apagar_categoria`, `apagar_produto`.
- `src/lib/validarCardapio.ts` com a validação no servidor (preço ≥ 0, min ≤ max do grupo, etc.) e testes.
- `src/app/admin/cardapio/acoes.ts` com `salvarCategoria`, `apagarCategoria`, `apagarProduto`, todas chamando `revalidateTag('cardapio')`.
- Documentar no fim desta tarefa as **assinaturas e tipos** de entrada/saída para o DeepSeek.
- Teste de RLS: visitante e não-admin não gravam.

## Pode alterar (somente estes)

- `supabase/migrations/*_salvar_cardapio.sql` (novo)
- `src/lib/validarCardapio.ts` (novo)
- `src/app/admin/cardapio/acoes.ts` (novo)
- testes novos

## PROIBIDO alterar nesta etapa

- - `.env*` — nunca
- - telas do painel — tarefas 010 e 011
- - `src/lib/pricing.ts` e `checkout.ts`

## Critério de pronto

- Salvar uma categoria não apaga as outras (teste).
- Grupo com min > max não salva (teste).
- Assinaturas documentadas abaixo.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- teste de RLS como anon e como logado não-admin

## Precisa do Alfredo

OK para aplicar a migração no Supabase.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/009`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/009` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
