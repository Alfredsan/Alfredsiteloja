# 005 — Comparações visuais contra a v5 nos dois temas

**Executor:** Claude Code  
**Branch:** `claude/005` (criada a partir da `main` atualizada)  
**Origem no plano:** Task V4 (fecha também a verificação das T11–T13)  
**Dependências:** 002, 003, 004

> Tarefa do **Claude Code**: mexe em área restrita (banco, autenticação ou regra de negócio). Não aplique nada no Supabase de produção sem o **OK do Alfredo** no chat. Consulte o Gemini (`/gemini-perguntar` ou `/gemini-revisar`) antes de dar como pronta.

## Objetivo

Rodar todas as comparações do `tools` contra a v5 local, em `claro` e `noturno`, e corrigir o que divergir.

## Contexto

Exige julgamento: decidir se uma diferença é defeito, ajuste de harness permitido (ex.: o checkout da v5 usa lista própria em vez de `<select>`) ou exceção do `CLAUDE.md`. Inclui portar a validação de campos do passo de entrega da v5 (`erros` de nome, bairro e endereço).

## Passos

- Rodar `cd tools && npm run verificar` nos dois temas: grade, modal (bebida, sabor, Combo 1 e 2), cabeçalho, carrinho, checkout, topo, barra de categorias, destaques, banner e loja.
- Corrigir componentes por porte literal da v5. Pequenas correções de cor ou classe podem virar tarefas do DeepSeek.
- Portar a validação do passo de entrega.
- Atualizar `sprint3_visual` para a v5 (pendência registrada na V1).
- Marcar no `todo.md` os critérios das T11, T12, T13 e V1–V4.

## Pode alterar (somente estes)

- componentes que divergirem
- `tools/**` só para ajustar seletores à v5 (nunca o `--limite`)
- `tasks/todo.md`

## PROIBIDO alterar nesta etapa

- - `.env*`, `supabase/**`, autenticação e qualquer `acoes.ts` do painel — fora do escopo
- - `--limite` das comparações — regra 9 do `CLAUDE.md`
- - `src/lib/pricing.ts`, `checkout.ts` (exceto se a validação de entrega exigir, com `/gemini-revisar`)
- - a pasta `SITE_ORIGEM` (referência, backup, migration)

## Critério de pronto

- Todas as comparações APROVADAS nos dois temas com o mesmo `--limite`.
- Mensagem do WhatsApp idêntica à dos testes e2e da T10.

## Verificação (rode e cole a saída no resumo)

- `npm test` · `npm run typecheck` · `npm run build`
- `cd tools && npm run verificar`
- `npm run test:e2e`

## Precisa do Alfredo

Revisão do Alfredo no Checkpoint 2.5, antes de seguir para as tarefas 006 em diante.

## Ao terminar

1. Commits pequenos, em português, só na branch `claude/005`.
2. Escreva abaixo o resumo: o que foi feito, o que ficou pendente, problemas encontrados e a saída dos comandos de verificação.
3. Não faça merge. O revisor confere o `git diff main...claude/005` e o Alfredo faz o merge.

## Registros

- O `sprint2_checkout` no tema claro não abre a gaveta do carrinho da referência original (no noturno funciona). Suspeita: tempo de carregamento. Ajustar o harness, sem afrouxar o `--limite`.
- Linha de base oficial do verificar: `tools/linha-base/2026-10-14` (61 itens reprovados). Toda comparação usa essa linha de base.

## Resumo do executor

_(preencher ao terminar)_
