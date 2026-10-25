# 005a-1 — Regras da gaveta (pedido mínimo, bebida, arrastar)

**Executor:** Claude Code
**Branch:** `claude/005a-1` (a partir da `main`, depois da 005)
**Origem:** seção 4 da antiga `005a` (regras decididas pelo Alfredo em 16/10; arquivo original no histórico, commit `28f42e7`)
**Dependências:** 005 (já na `main` em `28f42e7`)
**Revisão:** 🧠 + 💎 (mexe em `src/lib/`)
**Status:** criada em 16/10. **Não começada.**
**Vem antes da 005a-2:** a tela (porte visual) pega os componentes já com as regras.

> Tarefa do **Claude Code**. Muda comportamento (regra de negócio), não só aparência.
> **Testes primeiro:** cada regra entra com teste que falha antes da implementação.

## 1. Objetivo

Implementar as três regras que a v5 tem e o nosso site não tem (ou tem diferente):

1. **Pedido mínimo de R$ 15,00** com o botão de fechar pedido bloqueado.
2. **Sugestão de bebida** no carrinho, só quando não há bebida no pedido.
3. **Arrastar para remover** a linha do item, mantendo a lixeira.

Não há mudança visual de layout nesta tarefa além do necessário para cada regra (o layout da gaveta vem na 005a-2).

## 2. Arquivos envolvidos

- `src/lib/checkout.ts` — **somente leitura**. `calcularTotais` já devolve `falta` (subtotal − mínimo, mínimo 0).
  Não mudar este arquivo: a mensagem do WhatsApp é conferida pelo `verificar` (link idêntico).
- `src/lib/sugestoes.ts` — **arquivo novo** (decisão de arquitetura: a função de sugestão fica fora do componente, para ter teste de unidade). Função pura: recebe o cardápio e as linhas do carrinho, devolve até 6 bebidas que ainda não estão no pedido.
- `src/data/cardapio.json` — **somente leitura** para descobrir a categoria de refrigerantes (ver "Pontos a conferir").
- `src/components/cart/CartDrawer.tsx` — botão de fechar (bloqueio), aviso de pedido mínimo, seção de sugestão de bebida, arraste da linha (`drag="x"`, `onDragEnd`), lixeira.
- `tests/sugestoes.test.ts` — **novo**.
- `tests/minimo.test.ts` — **novo** (ou acrescentar em `tests/checkout.test.ts` sem remover nada).
- `tests/e2e/gaveta.spec.ts` — **novo**: arrastar no celular e o botão bloqueado.
- **Não mexer** em `tests/e2e/pedido.spec.ts` nem em testes existentes (regra 3 do CLAUDE.md).

## 3. Regras e critérios de pronto

### 3.1 Pedido mínimo de R$ 15,00

- O valor vem de `loja.pedidoMinimo` (`src/data/cardapio.json`, hoje 15), igual à v5.
- O mínimo conta o **subtotal dos itens**, sem entrega e sem taxa de serviço (é o `falta` de `calcularTotais`).
- **Abaixo de R$ 15:** o botão de fechar pedido fica desabilitado e o aviso é "Faltam R$ … para o pedido mínimo" com o valor que falta (texto da v5).
- **No valor exato (R$ 15,00) ou acima:** o botão avança.
- **Pronto quando:** teste unitário cobre R$ 14,99 (bloqueia), R$ 15,00 (libera) e carrinho vazio; teste e2e confirma que o botão não avança abaixo do mínimo.

### 3.2 Sugestão de bebida

- Aparece no carrinho **só quando não há nenhuma bebida** no pedido.
- Mostra **até 6** bebidas do cardápio (categoria de refrigerantes) que ainda não estão no pedido.
- Com bebida no carrinho, **a seção some** (não é só esconder: não renderiza).
- **Pronto quando:** `tests/sugestoes.test.ts` cobre: carrinho sem bebida (mostra, até 6); carrinho com bebida (lista vazia); cardápio sem bebidas (lista vazia); nunca repete uma bebida já no pedido.

### 3.3 Arrastar para remover, mantendo a lixeira

- Arrastar a linha **horizontalmente** além do limiar remove o item (`drag="x"` com `onDragEnd`, como na v5).
- Arrastar **pouco** volta para o lugar.
- O botão de lixeira ("Remover") **continua** e remove do mesmo jeito.
- **Pronto quando:** `tests/e2e/gaveta.spec.ts` (celular) cobre: arrastar além do limiar remove; arrastar pouco mantém; lixeira remove.

## 4. Passos

1. Criar a branch `claude/005a-1` a partir da `main`.
2. Escrever os testes novos (3.1, 3.2, 3.3) e ver que falham.
3. Implementar uma regra por vez, cada uma até o teste passar.
4. Rodar `npm test`, `npm run typecheck`, `npm run build`.
5. Rodar `SITE_ORIGEM\tools npm run verificar` (ou `sprint2_carrinho` e `sprint2_checkout`). Não é para o verificar passar nesta tarefa (a tela é da 005a-2); é para **não piorar** a linha de base de 16/10 e confirmar que o link do WhatsApp continua idêntico.
6. Consultar o Gemini: `/gemini-revisar` no diff de `src/lib/` e `src/components/cart/`. Registrar no KANBAN o que foi aceito e rejeitado.
7. Parar e levar o resultado ao Alfredo antes do merge.

## 5. Pontos a conferir no início

- A gaveta **já mostra** o aviso "Faltam … para o pedido mínimo" (CartDrawer, perto da linha 444). Confirmar o texto contra a v5 e trocar só se for diferente; o que falta é o **bloqueio** do botão.
- Identificar a categoria de refrigerantes em `src/data/cardapio.json` (há itens como "Refrigerantes — lata e 600 ml" e "Refrigerantes — 1,5 L"). Registrar no fim da tarefa qual critério foi usado para "é bebida".

## 6. Não faz parte desta tarefa

- Layout, fonte e textos da gaveta (vão para a 005a-2).
- Texto do agendamento (depende de atualizar a v5 por PODE ATUALIZAR).
- Mudar `src/lib/checkout.ts`, a mensagem do WhatsApp, `--limite` ou as ferramentas do `verificar`.

## 7. Critério de pronto (geral)

- Todos os testes novos passam; nenhum teste existente foi removido ou enfraquecido.
- `npm test`, `npm run typecheck` e `npm run build` passam (com saída mostrada).
- `verificar` não piorou frente à linha de base de 16/10; link do WhatsApp idêntico.
- Gemini revisou `src/lib/` e a revisão está registrada no KANBAN.
- Merge só com OK do Alfredo.

## 8. Registro (25/10)

- O `disabled={falta > 0}` do Fechar pedido é proteção de reserva para um estado que a tela não alcança; não tem e2e; o cálculo do `falta` é coberto por `tests/minimo.test.ts`.
- Motivo: o botão "Diminuir quantidade" só existe na etapa de itens, e o mínimo já bloqueia o avanço das etapas de itens e de entrega. O e2e confere o bloqueio do Continuar ao diminuir abaixo do mínimo e o desbloqueio ao aumentar de novo (`tests/e2e/gaveta.spec.ts`).
- Revisão do Gemini no PC antigo: aceito `touch-pan-y` na linha arrastável; rejeitados desduplicar bebidas por id (b1–b12 são únicos), casar pelo título e a preocupação com bebidas em grupo obrigatório.
- Revisão do Gemini em 25/10 (`/gemini-revisar` no diff de `src/lib/arraste.ts` e `src/lib/sugestoes.ts`, log `ai\logs\20261025-190206-revisar.md`): APROVADO, sem problemas. Dúvida: o `filter` de `sugestoes.ts:22` é redundante depois do `if` da linha 21. Conferido no código: é redundante, não muda o resultado. Mantido: inofensivo e deixa explícita a regra "nunca repete uma bebida já no pedido".
