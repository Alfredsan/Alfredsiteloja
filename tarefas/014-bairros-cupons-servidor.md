# 014 — Gravar bairros e cupons (parte do servidor)

**Executor:** Claude Code  
**Branch:** `claude/014` (criada a partir da `main` atualizada)  
**Origem no plano:** Task 23 (gravação)  
**Dependências:** 006

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Criar as ações que gravam bairros (taxa, ativo) e cupons (código, tipo, valor, ativo).

## Contexto

Cupom com código repetido não pode salvar. Desativar bairro tira ele do checkout.

## Passos

- Migração com as funções de gravação, se necessário.
- `src/lib/validarEntrega.ts` com testes (taxa ≥ 0, código de cupom único, valor válido).
- `src/app/admin/entrega/acoes.ts` e `src/app/admin/cupons/acoes.ts`, com `revalidateTag('cardapio')`.
- Documentar as assinaturas no fim desta tarefa.

## Pode alterar (somente estes)

- `supabase/migrations/*` (novo)
- `src/lib/validarEntrega.ts` (novo)
- `src/app/admin/entrega/acoes.ts` e `src/app/admin/cupons/acoes.ts` (novos)
- testes novos

## PROIBIDO alterar nesta etapa

- - `.env*` — nunca
- - `src/lib/checkout.ts` — o cálculo do cupom não muda
- - telas do painel — tarefa 015

## Critério de pronto

- Código de cupom repetido não salva (teste).
- Assinaturas documentadas abaixo.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- teste de RLS como anon

## Precisa do Alfredo

OK para aplicar a migração.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/014`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/014` e o Alfredo faz o merge.

## Resumo do executor

_(preencher ao terminar)_

## Nota (16/10, ADR 001 aceito)

- Bairros e cupons ganham `loja_id`; código de cupom é único por loja.
- **Cupons saem da leitura pública.** O cliente envia o código e o servidor responde se vale (`valido`, `desconto` ou `frete`, com motivo quando não vale). A lista de cupons não vai mais para o navegador. Hoje `CONSULTAS.cupons` carrega todos eles e `validarCupom` roda no navegador: isso muda aqui.
- Papel de gravação: só o **dono** (o atendente não edita bairros nem cupons).
