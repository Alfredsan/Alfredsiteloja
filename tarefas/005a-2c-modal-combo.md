# 005a-2c — Modal do combo da referência nova (porte literal)

**Executor:** Claude Code
**Branch:** `claude/005a-2c` (a partir da `main`)
**Origem:** auditoria de 25/10 da `claude/ui-polimento` contra a referência nova (itens NÃO EXISTE e PARCIAL do modal); PEN-07; PEN-14; índice em `tarefas/005a-2-tela-gaveta-v5.md`
**Dependências:** **decisão da PEN-14 pelo Alfredo** (como o modal é capturado no `verificar`)
**Status:** criada em 25/10. **Não começada.**

## 1. Objetivo

Trazer o modal do combo para o mesmo texto, estrutura, layout e animações da referência nova.
**Porte literal:** copie o JSX, as classes Tailwind e as animações de `SITE_ORIGEM\referencia\pizzaria-referencia.html`;
troque só `brl`, `useCart` e as funções de `src/lib`.

## 2. O que mudar (auditoria de 25/10)

| Item | Na referência | Hoje |
|---|---|---|
| Barra de validação | "Falta escolher: sabores da pizza 0/2" no topo (e o estado "Tudo certo") | Só o selo de progresso no cabeçalho de cada grupo |
| Sabores | Em cards com borda | Lista |
| Botão | Mostra o que falta escolher | Texto fixo |

## 3. Passos

1. Confirmar que a PEN-14 foi decidida. Se não foi, **pare**.
2. Criar a branch `claude/005a-2c` a partir da `main`.
3. Porte literal dos itens da seção 2, usando `isValid` e `groupError` como estão.
4. Rodar `npm test`, `npm run typecheck`, `npm run build` e `npm run test:e2e`.
5. Em `tools\`: `npm run modal` (do jeito decidido na PEN-14).
6. Revisão de design pelo Gemini (só ideias, ver CLAUDE.md). Parar e levar ao Alfredo antes do merge.

## 4. Critério de pronto (trava)

- **Etapa modal do `verificar` APROVADA.**
- **`isValid` não muda** (nem a regra, nem o teste).
- Porte literal da referência nova (JSX, classes e animações); movimento reduzido respeitado.
- Só cores do tema.
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes.
- Nenhum teste existente removido ou enfraquecido.
- A seleção de bairro continua isolada num componente (não é tocada nesta tarefa).

## 5. Não faz parte desta tarefa

- Mudar `src/lib/` (regra de seleção, preço).
- Mudar a referência, o `verificar` ou `--limite` (a PEN-14 é decidida antes, à parte).
