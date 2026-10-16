# 005a — Portar a gaveta do carrinho e o checkout da v5

**Executor:** Claude Code
**Branch:** `claude/005a` (criada a partir da `main` atualizada, depois da 005)
**Origem:** fichas da 005 (`tools/fichas-005.html`), causas C1, C2, C3 (parte visual), C5, C6 e C7
**Dependências:** 005
**Status:** criada em 16/10. **Não começada.** Aguarda o OK do Alfredo para as três regras de negócio (ver seção 4).

> Tarefa do **Claude Code**: mexe em UI do carrinho e do checkout. Regra 1 do CLAUDE.md (porte literal):
> copiar o JSX e as classes da v5, trocando só o que já existe no projeto (`brl`, `useCart`, funções de `src/lib`).
> Mesmo método da 003 (modal): porte literal, depois verificar contra a referência local.

## 1. Objetivo

Trazer a gaveta do carrinho e as etapas do checkout (itens, entrega, pagamento, pronto) para o mesmo texto,
estrutura e layout da v5. Hoje o nosso site tem a gaveta de outra geração: o cabeçalho, os passos e os textos
de cada etapa são diferentes do original.

## 2. Diferenças (das fichas da 005, tema claro, celular)

| Causa | O que a v5 mostra | O que o nosso site mostra | Itens (claro + noturno) |
|---|---|---|---|
| C1 — cabeçalho e passos | Título "PIZZARIA CHEFE PAULISTA", contagem "4 ITENS" / "1 ITEM" / "3 ITENS", passos "ITENS · ENTREGA · PAGAMENTO" sem número | Passos numerados "1. ITENS · 2. ENTREGA · 3. PAGAMENTO", sem contagem de itens | 52 (carrinho 16 + checkout 36) |
| C2 — resumo do pedido | Resumo colapsado: "TOTAL ▾ R$ 38,99" (abre ao tocar) | Resumo aberto: subtotal, taxa de serviço e total | 16 |
| C3 — tela de agendamento (parte visual) | Mesmo layout da entrega, com o aviso de loja fechada na linha de agendamento | Layout de resumo e aviso diferentes | 12 (só a parte visual; o texto depende da decisão D da ficha C3) |
| C5 — passo "pronto" | "PEDIDO PRONTO!" + "Abra no WhatsApp com o texto já preenchido e toque em enviar." + resumo "4 ITENS · ENTREGA R$ … VER A MENSAGEM ▾"; botões: ENVIAR NO WHATSAPP, COPIAR MENSAGEM, ← VOLTAR E EDITAR | "PEDIDO MONTADO" + "Toque em “Enviar no WhatsApp”…"; botões em outra ordem (VER A MENSAGEM no meio) | 8 |
| C6 — passo "pagamento" | Título "FORMA DE PAGAMENTO" + "O pagamento é feito na entrega ou pelo WhatsApp." | Sem o título e sem a frase | 8 |
| C7 — seletor de bairro | Seletor fechado com o bairro escolhido: "Alto Boa Vista — R$ 8,00 ▾" | Lista aberta com "Selecione o bairro" e todos os bairros | 4 |

Os números de pixel e de texto estão nas fichas (`tools/fichas-005.html`) e nos `resultado.json` de
`tools/saida/sprint2-carrinho/` e `tools/saida/sprint2-checkout/`.

## 3. Arquivos envolvidos

- `src/components/cart/CartDrawer.tsx` — gaveta, passos, resumo, seletor de bairro, pagamento, pronto (é o único
  arquivo que contém os textos das etapas).
- `src/components/cart/` — qualquer subcomponente que o CartDrawer usar para resumo ou seletor (a conferir no início).
- Testes: `tests/e2e/pedido.spec.ts` (confere a mensagem e as etapas; o texto esperado pode precisar de ajuste
  **somente no texto**, com o mesmo método da 005 do BUG-02, e sem remover asserções).
- **Não mexer** em `src/lib/checkout.ts` (mensagem do WhatsApp; já conferida pelo `verificar`, com link idêntico).

## 4. Regras de negócio: separadas, NÃO implementar sem OK

Estas três diferenças da v5 mudam o comportamento, não só o visual. Por isso ficam fora do porte literal
e precisam da sua confirmação antes de qualquer código:

1. **Pedido mínimo:** a v5 mostra o pedido mínimo de **R$ 15,00** no carrinho ("Faltam R$ … para o pedido mínimo").
   O valor está em `src/data/cardapio.json` (`pedidoMinimo: 15`), então o número bate. O que muda é o texto e a
   regra de bloqueio do botão no carrinho. **Confirmar:** o botão continua bloqueado abaixo de R$ 15 (como hoje)
   e o aviso é o da v5?
2. **Sugestão de bebida:** a v5 mostra "Sugestões de bebida" no carrinho (até 6 bebidas que ainda não estão no
   pedido). O nosso site não tem essa seção. **Confirmar:** quer a sugestão? Se sim, de onde vêm as bebidas
   (categoria "Refrigerantes" do cardápio) e a sugestão aparece sempre ou só com pedido aberto?
3. **Arrastar para remover:** a v5 tem arrastar horizontal no carrinho (`drag="x"` com `onDragEnd`). O nosso não
   tem. **Confirmar:** quer o arrastar para remover, além do botão "Remover" que já existe? Arrastar para
   remover é só gesto (sem mudança de regra), mas mexe no toque e precisa de teste no celular.

Enquanto o Alfredo não confirmar as três, a 005a faz **só** o porte visual e textual (C1, C2, C3 visual, C5, C6, C7).

## 5. Passos (quando começar)

1. Criar a branch `claude/005a` a partir da `main`.
2. Porte literal da gaveta e das etapas a partir do JSX da v5 (referência local em `tools`), sem mudar lógica de pedido.
3. Rodar `npm test`, `npm run typecheck`, `npm run build`, `sprint2_carrinho` e `sprint2_checkout`, uma etapa por vez.
4. Confirmar que o link do WhatsApp continua idêntico (`sprint2_checkout`, linhas "link do WhatsApp").
5. Consultar o Gemini (`/gemini-revisar` no diff de `src/components/cart/`).
6. Parar e levar o resultado ao Alfredo antes do merge.

## 6. Não faz parte desta tarefa

- Mudar o texto de agendamento (C3, parte de texto): decisão D, depende do Alfredo.
- Mudar a referência, o gerador ou o `verificar`.
- Mudar `--limite` ou o HTML original.
