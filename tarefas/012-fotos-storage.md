# 012 — Armazenamento das fotos (parte do servidor)

**Executor:** Claude Code  
**Branch:** `claude/012` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 22 (bucket e política)  
**Dependências:** 009

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Criar o bucket de fotos no Supabase Storage com política "só admin envia" e a ação que salva o endereço da foto no produto.

## Contexto

Também resolve a decisão pendente da T24: `public/fotos` está no `.gitignore`, e as fotos precisam vir do Storage (ou ser versionadas) antes do deploy.

## Passos

- Migração: bucket público para leitura, escrita só para admin.
- `src/app/admin/fotos/acoes.ts` com a ação de salvar o endereço da foto no produto.
- Documentar no fim desta tarefa a assinatura e o caminho de envio para o DeepSeek.
- Propor ao Alfredo como migrar as fotos atuais (Storage ou versionar).

## Pode alterar (somente estes)

- `supabase/migrations/*_fotos.sql` (novo)
- `src/app/admin/fotos/acoes.ts` (novo)
- testes novos

## PROIBIDO alterar nesta etapa

- - `.env*` — nunca
- - telas do painel — tarefa 013
- - `src/components/product/Foto.tsx` — tarefa 017

## Critério de pronto

- Visitante e não-admin não conseguem enviar (teste da política).
- Assinatura documentada abaixo.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`

## Precisa do Alfredo

OK para criar o bucket e decisão sobre as fotos atuais.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/012`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/012` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_
