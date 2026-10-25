# 005a-2d — Cabeçalho e grade da referência nova (porte literal)

**Executor:** DeepSeek (OpenCode)
**Revisão:** 🧠 (Claude Code revisa o diff antes do merge)
**Branch:** `deepseek/005a-2d` (a partir da `main`)
**Origem:** auditoria de 25/10 da `claude/ui-polimento` contra a referência nova (itens NÃO EXISTE e PARCIAL do cabeçalho e da grade); PEN-11; índice em `tarefas/005a-2-tela-gaveta-v5.md`
**Dependências:** —
**Status:** criada em 25/10. **Não começada.**

> Leia o `AGENTS.md` antes de começar. Só tela: `src/components/layout/` e os componentes da grade.
> **Proibido:** `src/lib/**`, dados do cardápio e as ferramentas.

## 1. Objetivo

Trazer o cabeçalho e a grade do cardápio para as mesmas medidas, classes e animações da referência nova.
**Porte literal:** copie o JSX, as classes Tailwind e as animações de `SITE_ORIGEM\referencia\pizzaria-referencia.html`.

## 2. O que mudar (auditoria de 25/10)

| Item | Na referência | Hoje |
|---|---|---|
| Botão do carrinho | `h-11 w-11` (44 px) | `h-10 w-10` (40 px) |
| Linha do cabeçalho | `border-line/80 bg-bg/80 backdrop-blur-xl` | `bg-bg/95 backdrop-blur` |
| Grade | Sem a diferença de altura | **+226 / +258 px** de diferença; origem ainda não localizada |

## 3. Passos

1. Criar a branch `deepseek/005a-2d` a partir da `main`.
2. **Antes de portar a grade:** localizar a origem dos +226/+258 px (qual seção, cartão ou espaçamento soma a altura) e escrever no fim da tarefa. Se a origem estiver fora de `src/components/`, **pare** e avise.
3. Porte literal do cabeçalho e da grade, sem mudar lógica.
4. Rodar `npm test`, `npm run typecheck`, `npm run build` e `npm run test:e2e`.
5. Em `tools\`: `npm run cabecalho` e `npm run visual` (grade).
6. Parar e avisar o Claude Code para revisar o diff. **Não faça merge.**

## 4. Critério de pronto (trava)

- **Etapas cabecalho e visual do `verificar` APROVADAS.**
- Porte literal da referência nova (JSX, classes e animações); movimento reduzido respeitado.
- Só cores do tema.
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes.
- Nenhum teste existente removido ou enfraquecido.
- A seleção de bairro continua isolada num componente (não é tocada nesta tarefa).

## 5. Não faz parte desta tarefa

- Gaveta, checkout e modal (005a-2a, 2b, 2c).
- Mudar a referência, o `verificar` ou `--limite`.

## 6. Lista proibida do DeepSeek

A mesma da seção 7 de `tarefas/005a-2-tela-gaveta-v5.md` (e do `AGENTS.md`).
