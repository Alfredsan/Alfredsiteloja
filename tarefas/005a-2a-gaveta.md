# 005a-2a — Gaveta do carrinho da referência nova (porte literal)

**Executor:** DeepSeek (OpenCode)
**Revisão:** 🧠 (Claude Code revisa o diff antes do merge)
**Branch:** `deepseek/005a-2a` (a partir da `main`, **depois da 005a-1 com merge**)
**Origem:** auditoria de 25/10 da `claude/ui-polimento` contra a referência nova (itens NÃO EXISTE e PARCIAL da gaveta); índice em `tarefas/005a-2-tela-gaveta-v5.md`
**Dependências:** 005a-1 (regras da gaveta com merge na `main`)
**Status:** criada em 25/10. **Não começada.**

> Leia o `AGENTS.md` antes de começar.
>
> **Só tela:** pode mexer em `src/components/cart/` (CartDrawer e subcomponentes). As regras (pedido mínimo,
> sugestão de bebida, arrastar para remover) **já vêm prontas da 005a-1**: use-as, não reescreva.
> **Continua proibido:** `src/lib/**`, mensagem do WhatsApp, regras de preço, cupom e horário.

## 1. Objetivo

Trazer a gaveta do carrinho (etapa itens) para o mesmo texto, estrutura, layout e animações da referência nova.
**Porte literal:** copie o JSX, as classes Tailwind e as animações de `SITE_ORIGEM\referencia\pizzaria-referencia.html`
(a referência local usada pelo `verificar` é `pizzaria-referencia-local.html`); troque só `brl`, `useCart` e as funções de `src/lib`.

## 2. O que mudar (auditoria de 25/10)

| Item | Na referência | Hoje |
|---|---|---|
| Cabeçalho | "PIZZARIA CHEFE PAULISTA" / "SEU PEDIDO · N ITENS" | Só "Seu pedido" |
| Etapas | Ícones ligados por linha | Pílulas numeradas "1. Itens · 2. Entrega · 3. Pagamento" |
| Barra do mínimo | No topo, com "Pedido mínimo atingido" e o valor à direita | Não existe |
| Cards dos itens | Com lixeira | Parcial (texto e espaçamento diferentes) |
| Dica | "Arraste um item para a esquerda para remover" | Não existe |
| Sugestão | "Que tal uma bebida?" em grade | Parcial (regra da 005a-1, layout diferente) |
| Total | "TOTAL ▾" recolhível | Resumo aberto |
| Botão | "FALTAM R$ X" desabilitado abaixo do mínimo | Parcial (bloqueio vem da 005a-1; texto diferente) |

## 3. Passos

1. Confirmar que a 005a-1 está na `main`. Se não estiver, **pare** e escreva isto no fim da tarefa.
2. Criar a branch `deepseek/005a-2a` a partir da `main`.
3. Porte literal dos itens da seção 2, sem mudar lógica.
4. Rodar `npm test`, `npm run typecheck`, `npm run build` e `npm run test:e2e`.
5. Em `tools\`: `npm run carrinho` (etapa carrinho do `verificar`). Ver os `*-diferenca.png` do que sobrar.
6. Parar e avisar o Claude Code para revisar o diff. **Não faça merge.**

## 4. Critério de pronto (trava)

- **Etapa carrinho do `verificar` APROVADA.**
- Porte literal da referência nova (JSX, classes e animações); movimento reduzido respeitado.
- Só cores do tema (bg, surface, surface2, line, ink, muted, accent, hot, hot2, ok, closed).
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes (com a saída no relatório).
- Nenhum teste existente removido ou enfraquecido.
- **A seleção de bairro continua isolada num componente** em `src/components/cart/`; a taxa vem de `calcularTotais`, a tela não calcula.

## 5. Não faz parte desta tarefa

- Etapas entrega, pagamento e pronto (005a-2b).
- Regras de negócio (005a-1) e qualquer arquivo de `src/lib/`.
- Mudar a referência, o gerador, o `verificar` ou `--limite`.

## 6. Lista proibida do DeepSeek

A mesma da seção 7 de `tarefas/005a-2-tela-gaveta-v5.md` (e do `AGENTS.md`).
