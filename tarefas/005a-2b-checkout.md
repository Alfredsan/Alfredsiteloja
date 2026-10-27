# 005a-2b — Etapas do checkout da referência nova (porte literal)

**Executor:** Claude Code
**Branch:** `claude/005a-2b` (a partir da `main`, **depois da 005a-2a com merge**: as duas mexem no `CartDrawer`)
**Origem:** auditoria de 25/10 da `claude/ui-polimento` contra a referência nova (itens NÃO EXISTE e PARCIAL do checkout); índice em `tarefas/005a-2-tela-gaveta-v5.md`
**Dependências:** 005a-2a
**Status:** criada em 25/10. **Não começada.**

## 1. Objetivo

Trazer as etapas entrega, pagamento e pronto para o mesmo texto, estrutura, layout e animações da referência nova.
**Porte literal:** copie o JSX, as classes Tailwind e as animações de `SITE_ORIGEM\referencia\pizzaria-referencia.html`;
troque só `brl`, `useCart` e as funções de `src/lib`. Sem mudar `src/lib/checkout.ts` nem a mensagem do WhatsApp.

## 2. O que mudar (auditoria de 25/10)

| Etapa | Na referência |
|---|---|
| Pagamento | Frase "O pagamento é feito na entrega ou pelo WhatsApp" |
| Pronto | "PEDIDO PRONTO!" com selo |
| Pronto | Resumo "N ITENS · ENTREGA R$ X" |
| Pronto | "VER A MENSAGEM ▾" recolhível |
| Pronto | Botão do WhatsApp com ícone |
| Pronto | "← VOLTAR E EDITAR" |

## 3. Passos

1. Confirmar que a 005a-2a está na `main`. Se não estiver, **pare**.
2. Criar a branch `claude/005a-2b` a partir da `main`.
3. Porte literal dos itens da seção 2, sem mudar lógica.
4. Rodar `npm test`, `npm run typecheck`, `npm run build` e `npm run test:e2e`.
5. Em `tools\`: `npm run checkout` (etapa checkout do `verificar`). Na alternância de pixels, vale a regra da PEN-13.
6. Revisão de design pelo Gemini (só ideias, ver CLAUDE.md). Parar e levar ao Alfredo antes do merge.

## 4. Critério de pronto (trava)

- **Etapa checkout do `verificar` APROVADA.**
- **O teste do link do WhatsApp passa sem nenhuma alteração.**
- **A taxa continua saindo de `calcularTotais`**; a tela não calcula a taxa.
- Porte literal da referência nova (JSX, classes e animações); movimento reduzido respeitado.
- Só cores do tema.
- `npm run typecheck`, `npm test`, `npm run build`, e2e e CI verdes.
- Nenhum teste existente removido ou enfraquecido.
- **A seleção de bairro continua isolada num componente** em `src/components/cart/`.

## 4a. Divergência aceita da v5 (decisão do Alfredo em 27/10)

**Agendamento com loja fechada:** o app mantém a escolha de horário; a v5 agenda só para a abertura. Não igualar
(registrado no CLAUDE.md, seção "Divergências aceitas da v5"). Os e2e de 03/10 e os 12 links do WhatsApp não mudam.
Na etapa checkout do `verificar`, essas diferenças nos casos `loja-fechada-*` (seletor de horário, "Agendar pedido",
selo "Agendado ·") serão marcadas como DIVERGÊNCIA ACEITA por uma lista explícita no tools; o resto continua comparado.
Proposta pendente de OK; até lá, o `verificar` segue igual.

## 5. Não faz parte desta tarefa

- Etapa itens da gaveta (005a-2a).
- Texto do agendamento: depende de PODE ATUALIZAR.
- Mudar `src/lib/checkout.ts`, a mensagem do WhatsApp, a referência, o `verificar` ou `--limite`.
