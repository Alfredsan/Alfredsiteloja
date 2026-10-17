# 005a — Portar a gaveta do carrinho e o checkout da v5

**Executor:** Claude Code
**Branch:** `claude/005a` (criada a partir da `main` atualizada, depois da 005)
**Origem:** fichas da 005 (`tools/fichas-005.html`), causas C1, C2, C3 (parte visual), C5, C6 e C7
**Dependências:** 005
**Status:** criada em 16/10. **Não começada.** As regras de negócio (seção 4) foram decididas pelo Alfredo em 16/10; falta só começar.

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
| C3 — tela de agendamento (parte visual) | Mesmo layout da entrega, com o aviso de loja fechada na linha de agendamento | Layout de resumo e aviso diferentes | 12 (só a parte visual; o texto está na seção 6) |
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
  **somente no texto**, com o mesmo método do BUG-02, e sem remover asserções).
- **Não mexer** em `src/lib/checkout.ts` (mensagem do WhatsApp; já conferida pelo `verificar`, com link idêntico).

## 4. Regras de negócio (decididas pelo Alfredo em 16/10)

Estas três diferenças mudam o comportamento, não só o visual. A decisão já está tomada; a implementação
entra no porte, com teste para cada uma.

1. **Pedido mínimo de R$ 15,00.** O valor já é o de `src/data/cardapio.json` (`pedidoMinimo: 15`), igual ao da v5.
   Regras:
   - o **botão de fechar pedido fica bloqueado** abaixo de R$ 15 (subtotal dos itens, sem contar entrega e taxa);
   - o **aviso é o da v5**: "Faltam R$ … para o pedido mínimo" (com o valor que falta), no lugar da linha atual;
   - o bloqueio precisa de teste: abaixo de R$ 15 o botão não avança; no valor exato ou acima, avança.
2. **Sugestão de bebida.** Aparece no carrinho com **as bebidas do cardápio** (categoria de refrigerantes) que
   ainda não estão no pedido, até 6 itens, **só quando o carrinho não tiver nenhuma bebida**. Com bebida no
   carrinho, a seção some. Teste: carrinho sem bebida mostra a sugestão; com bebida, não mostra.
3. **Arrastar para remover, mantendo a lixeira.** Arrastar a linha horizontalmente remove o item (como na v5, com
   `drag="x"` e `onDragEnd`). O botão de lixeira (já existente, "Remover") **continua** no lugar. Teste no
   celular: arrastar além do limiar remove; arrastar pouco volta; a lixeira remove do mesmo jeito.

Essas três regras entram no porte com teste próprio. Quando a 005a começar, a ordem é: porte visual primeiro
(C1, C2, C3 visual, C5, C6, C7), depois cada regra, cada uma com seu teste.

## 5. Passos (quando começar)

1. Criar a branch `claude/005a` a partir da `main`.
2. Porte literal da gaveta e das etapas a partir do JSX da v5 (referência local em `tools`), sem mudar lógica de pedido.
3. Implementar as três regras da seção 4, cada uma com teste.
4. Rodar `npm test`, `npm run typecheck`, `npm run build`, `sprint2_carrinho` e `sprint2_checkout`, uma etapa por vez.
5. Confirmar que o link do WhatsApp continua idêntico (`sprint2_checkout`, linhas "link do WhatsApp").
6. Consultar o Gemini (`/gemini-revisar` no diff de `src/components/cart/`).
7. Parar e levar o resultado ao Alfredo antes do merge.

## 6. Texto do agendamento (C3, parte de texto)

- **Texto válido:** o do nosso site, "Loja fechada. Abre hoje às 18h — dá para fazer o pedido agora como agendado."
  Ele descreve o que de fato acontece: o pedido vai agora, marcado como agendado.
- **Para a v5 ficar igual, a v5 precisa ser atualizada**, via PODE ATUALIZAR (o Artifact é somente leitura;
  só o Alfredo autoriza a mudança, e ela fica registrada com o motivo).
- **Proposta (não aplicada):** depois que a v5 for corrigida, remover as substituições fixas de
  `esperadoAgendado` em `tools/sprint2_checkout.mjs`, que hoje reescrevem o texto da v5 para o formato de agendamento.
  Assim a ferramenta compara direto com a v5. Isso mexe na ferramenta: precisa de OK.

## 6b. Diferenças de fonte (medidas em 16/10, navegador com internet)

Gaveta com um item, tema claro. Família calculada de cada elemento:

| Elemento | v5 (cópia do artifact) | Referência local | Nosso site |
|---|---|---|---|
| SEU PEDIDO | Anton | Anton | Anton |
| Nome do produto | Anton | Anton | Anton |
| Preço | Barlow 600 | Barlow 600 | Barlow 400 |
| TOTAL | Anton | Anton | **Barlow 700** |
| CONTINUAR | Anton | Anton | Anton |

- Nos três lados, Anton, Barlow e Barlow Condensed carregam (`document.fonts` em `loaded`).
- **Diferenças reais do nosso site para a v5 (ficam nesta tarefa):** TOTAL (Barlow 700 no nosso site, Anton na v5)
  e peso do preço (Barlow 400 no nosso site, Barlow 600 na v5). Entram na porta desta tarefa, junto com C1–C7.

**Feito na 005 (16/10), as duas propostas da fonte:**
- **(a) Mesmas fontes do site, servidas localmente.** `scripts/preparar-fontes.mjs` (no app) copia os `.woff2` do build
  (`.next/static/media`) para `referencia\fontes\` e grava `fontes.css`. O `npm run referencia` troca o `<link>` do
  Google pelo CSS local, e a página `/novo/` das ferramentas usa o mesmo CSS. Nenhum pedido ao Google Fonts sobra.
- **(b) Checagem no `verificar`.** Antes de cada comparação, `document.fonts` tem que mostrar Anton, Barlow e
  Barlow Condensed em `loaded`, nos dois lados; senão a etapa falha (`exigirFontes` em `tools/comum.mjs`).

## 7. Não faz parte desta tarefa

- Mudar a referência, o gerador ou o `verificar` (a correção do cabeçalho da captura é outra proposta, na 005).
- Mudar `--limite` ou o HTML original.
