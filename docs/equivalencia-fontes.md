# Equivalência das regras: v5 e HTML original

> **02/12/2026, decisão do Alfredo (ADR-038):** equivalência = v5. As regras de negócio seguem a v5 com o ADR-032 por cima; o HTML
> original fica como histórico. A comparação contra as duas fontes **não é mais necessária**: esta medição fica como registro. O
> `CLAUDE.md` (hierarquia de 16/10) e o README do `tools` (PR #23) foram corrigidos.

Medição de 30/11/2026, pedida pelo Alfredo: só leitura, sem mudar a ferramenta. O app usado foi o `4144fc1`; o `src/` é
idêntico na `main` em `8dd3436`. **As regras de pagamento do ADR-032 prevalecem sobre as duas fontes.**

## Desde quando a ferramenta usa a v5, e por quê

| Data | O que aconteceu | Onde está |
|---|---|---|
| 30/09 | A ferramenta compara com o HTML original | `tools`, commit `2ec53e5` |
| 11/10 | O Alfredo decide trocar a fonte da verdade pela v5, para a lógica, o carrinho e a paleta não divergirem depois | `tasks/todo.md`, Fase 2.5 |
| 12/10 | `sprint1_equivalencia.mjs` passa a usar a v5. O comentário diz "fonte da verdade desde 11/10" | `tools`, commit `d4e455c` |
| 16/10 | O `CLAUDE.md` define o HTML original como referência das regras e a v5 como referência visual. A ferramenta **não volta** ao original | app, commit `649ce77` |
| 13/11 | A ferramenta acompanha a v5 nova, com a parte do CEP neutralizada | `tools`, commit `ba7eeab` |

O README do `tools` dizia que a comparação era com o original em `backup\` (corrigido no PR #23 do `tools`, 02/12). Nenhum registro
encontrado explica por que a ferramenta não mudou em 16/10. Decidido em 02/12: vale a v5 (ADR-038).

## Como foi medido

- **v5:** `sprint1_equivalencia.mjs`, sem mudança.
- **HTML original:** cópia temporária da versão anterior à troca (`d4e455c^`), já apagada. O SHA-256 do arquivo
  confere com o `SHA256SUMS.txt`: `d24a3cc9bf66befe8741a259ce1a03c73ead0199f8c1da1ac07390335df7f644`.
- São 161.554 comparações em cada execução. Os trechos de regra das duas fontes também foram comparados no texto, sem
  contar comentários e espaços.

## Resultado contra `src/lib`

| Função | Comparações | v5 | HTML original |
|---|---|---|---|
| `linePrice`, `isValid`, `montarLinha` | 20.000 cada | iguais | iguais |
| `groupError` | 21.522 | igual | igual |
| `groupPrice` | 15.000 | igual | igual |
| `calcularTotais`, `montarMensagem` | 20.000 cada | iguais | iguais |
| `validarCupom` | 5.000 | igual | igual |
| `statusLoja` | 20.000 | igual | igual |
| `toMin`, `hhmm`, `partirTitulo` | 5 cada | iguais | iguais |
| `brl` | 7 | igual | igual |
| `entradasDaCategoria` | 10 | igual | **10 diferenças** |

As 10 diferenças vêm **só do campo `semFundo`**, que é visual (indica foto sem fundo) e não existe no original. Sem esse
campo, as 161.554 comparações também são idênticas ao original. **Nenhuma regra de preço, cupom, total ou horário comparada
diferiu.**

## O que a execução não compara

A ferramenta não cobre filtro de formas de pagamento, CEP nem agendamento, e testa a mensagem sem os dois últimos. Também
não testa a cópia de `montarLinha` no modal (REF-01). Estas diferenças vêm da leitura do código:

| Regra | HTML original | v5 | App (`main`) |
|---|---|---|---|
| **Preço e cupom** | — | igual ao original | igual às duas |
| **Aberta ou fechada** (`statusLoja`) | — | igual ao original | igual às duas |
| **Lista de pagamentos** (`PAGAMENTOS`) | 5 formas | 5 formas, com os mesmos textos | 5 formas, com os mesmos textos |
| **Formas disponíveis** | sempre as 5 | dinheiro e PicPay só na retirada com a loja aberta | sempre as 5 |
| **Agendamento** | não existe; com a loja fechada, o checkout segue | obrigatório com a loja fechada; horários fixos das 18h às 23h, de 30 em 30 min | horários da próxima abertura cadastrada, de 30 em 30 min; o primeiro já vem escolhido |
| **Mensagem: agendamento** | não existe | última linha: `*Agendado para …* (pedido feito com a loja fechada)` | primeira linha: `*PEDIDO AGENDADO para …* (enviado com a loja fechada)`, seguida de uma linha vazia |
| **Mensagem: endereço** | endereço e bairro | rua, número e complemento, bairro e CEP, se houver | endereço e bairro |
| **Dados para avançar na entrega** | nome, bairro e endereço | também o número | nome, bairro e endereço (nome e endereço aceitam só espaços) |
| **Pedido mínimo** | conferido na etapa Itens | conferido na etapa Itens | conferido em todas as etapas |

- **Agendamento:** o formato do app segue uma versão anterior da v5 (decisão de 16/10, em `checkout.ts`). Mudar a linha
  da mensagem é a D5(ii), ainda aberta.
- **CEP na mensagem:** aprovado na D5(i) do ADR-032, para a P3d.
- **Campos só com espaços:** o original e a v5 recusam (`trim()`). No app, `podeAvancar` testa o texto sem `trim()`
  (`CartDrawer.tsx`), embora a mensagem de erro do campo use. Foi visto na leitura e não testado na tela; nada foi
  corrigido.

## Pagamento: o ADR-032 prevalece

Nenhuma das duas fontes segue as regras definitivas de 30/11, e o app também não, porque nada foi implementado:

| Regra definitiva | v5 e HTML original |
|---|---|
| Online: só Pix e crédito; débito não | não há pagamento online no checkout |
| Agendado: Pix, crédito e débito | v5: as mesmas três formas; original: não tem agendamento e mostra as cinco |
| Loja aberta: as cinco formas, com dinheiro na entrega e na retirada | v5: sem dinheiro e PicPay na entrega; original: as cinco |
| Visa, Mastercard, Elo e Amex; sem Maestro e RedeShop | as duas mostram "Mastercard, Elo, American Express" no crédito e "Maestro e RedeShop" no débito |
| PicPay pelo WhatsApp | as duas dizem "Na entrega" |

Quando essas regras forem implementadas, os casos de divergência serão **acrescentados** à equivalência, sem afrouxar
nenhum teste. A lista do que muda está no card P3e.

<!-- Piloto do CI-MIN (12/12): linha de teste do caminho leve; o PR piloto é fechado sem merge. -->
