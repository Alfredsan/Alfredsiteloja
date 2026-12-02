# ARQ-07 — Preço recalculado no servidor (plano, sem código)

> 02/12/2026 · Claude Code · **só o plano**. Nada implementado. O Alfredo leva este plano ao ChatGPT (GOV-01, ponto de controle
> ARQ-07) antes de qualquer implementação. Lido do código na `main` em `0117fa2`.

## 1. Objetivo

O navegador continua calculando o preço **para mostrar**. Antes de qualquer cobrança, o servidor recalcula o pedido inteiro a
partir do cardápio do **Supabase**, com **as mesmas funções de `src/lib`**, e é a única autoridade sobre o valor. O cliente manda só
**ids, seleções, quantidades, cupom digitado, bairro, modo e (se houver) o horário agendado**. Qualquer preço que venha do navegador
é **ignorado** (nem lido). Se o total do servidor for diferente do que a tela mostrou, o pedido é recusado com o total novo e o cliente
confirma de novo; nada é cobrado com o valor do cliente.

## 2. O que existe hoje (lido do código)

| Peça | Onde | Observação |
|---|---|---|
| Preço do item | `src/lib/pricing.ts`: `linePrice(product, sel)` = `basePrice` + soma, por grupo, de `groupPrice(preços escolhidos, priceModel)` | `priceModel`: `max` (meio a meio cobra o mais caro), `avg` (média), `sum` (soma; adicionais) |
| Validade da seleção | `isValid(product, sel)` → `groupError` por grupo (`min`/`max`) | Não confere se o id da opção existe no grupo, nem repetição, nem esgotado |
| Linha do carrinho | `montarLinha(product, sel, qty, note)` | Grava `unitPrice` e `choices` (com `fraction` "1/n" nos grupos `fractional`). O `ProductModal` tem uma **cópia** dessa montagem (REF-01) |
| Totais | `src/lib/checkout.ts`: `calcularTotais({ lines, modo, regiao, cupom, cfg })` | Usa `l.unitPrice` **vindo da linha**. Cupom `percentual`, `valor` (limitado ao subtotal) ou `frete`; taxa de serviço se houver linha; `falta` para o pedido mínimo |
| Cupom | `validarCupom(input, cupons, modo)` | Código sem diferença de maiúsculas; `ativo`; `frete` só na entrega |
| Horário | `src/lib/hours.ts`: `statusLoja`, `proximaAbertura`, `horariosAgendamento` | Fuso da loja (`loja.fuso`) |
| Dados | `src/lib/dados.ts`: `carregarCardapio()` | Supabase com a chave pública (`buscarCardapioSupabase`); **sem variável ou com erro, cai no `cardapio.json` sem aviso** (OBS-01) |
| Cupons no banco | `cupons` com leitura pública (`CONSULTAS.cupons`) | A SEG-02 tira os cupons da leitura pública |
| Rota de API | não existe `src/app/api/` na `main` | A `wip/codex-mapa` tem rotas da InfinitePay: **rascunho, NÃO MERGEAR** |

Valores em **reais**, como `number` de ponto flutuante. `avg` e cupom percentual podem gerar frações de centavo.

## 3. Como o servidor recalcula

Entrada (JSON, validada antes de qualquer conta, com limites de tamanho):

```ts
type EntradaPedido = {
  modo: 'delivery' | 'retirada';
  bairroId?: string;                 // obrigatório na entrega
  cupom?: string;                    // texto digitado, até 40 caracteres
  agendamento?: { quando: string; horario: string } | null;
  linhas: { productId: string; qty: number; escolhas: { groupId: string; optionId: string }[] }[];  // 1 a 30 linhas
  // NUNCA: unitPrice, price, total, subtotal, taxa (se vierem, são ignorados)
};
```

Passos, numa função pura `recalcularPedido(cardapio, entrada, agora)` em `src/lib` (testável sem rede):

1. **Itens.** Para cada linha: o produto existe, não está `soldOut` e está numa categoria do cardápio; `qty` inteiro entre 1 e 20.
   Monta a `Selecao` a partir de `escolhas` e recusa: grupo que não é do produto, opção que não é do grupo, opção repetida, opção
   `soldOut`, e `!isValid(product, sel)` (mínimo e máximo de cada grupo).
2. **Opções, meia a meia e adicionais.** O preço sai de `montarLinha(product, sel, qty, '')`, que chama `linePrice`: o meia a meia
   é um grupo `fractional` com o `priceModel` do grupo (`max` ou `avg`); adicionais são grupos `sum`. Nenhuma regra nova: as mesmas
   funções que a tela usa. A linha montada **no servidor** substitui a do cliente.
3. **Cupom.** `validarCupom(cupom, cuponsDoServidor, modo)`. Cupom inexistente, inativo ou `frete` na retirada: recusa com a mesma
   mensagem da tela. Os cupons vêm do servidor (com a SEG-02, fora da leitura pública).
4. **Frete por bairro.** Na entrega, `bairroId` tem de existir e estar `ativo`; a taxa é a do bairro **lido do banco** (D1 do ADR-032:
   frete por bairro hoje; rota real só com a ARQ-05). Na retirada, frete 0.
5. **Totais.** `calcularTotais({ lines: linhasDoServidor, modo, regiao, cupom, cfg: loja })`: desconto, frete final, taxa de serviço
   (`loja.taxaServico`, só se houver linha) e `falta`.
6. **Pedido mínimo.** `falta > 0` → recusa ("O pedido não atingiu o valor mínimo"), como a tela.
7. **Horário.** Loja aberta (`statusLoja(loja, agora)`) ou agendamento dentro de `horariosAgendamento(proximaAbertura(...))`; senão
   recusa. Fuso da loja.
8. **Forma de pagamento (para a P3e).** `aceitaPagamentoOnline(id)` (proposta da P3e): só `pix` e `credito`; dinheiro, PicPay, débito
   e id desconhecido são recusados para cobrança online.
9. **Centavos.** O total em reais vira **inteiro em centavos** numa única função (`paraCentavos`, arredondamento definido e testado;
   ver pergunta 3). Saída: `{ totais, totalCentavos, linhas }`, e o servidor nunca devolve nada calculado com valor do cliente.

**Comparação com a tela:** a resposta traz `totalCentavos`; o navegador compara com o que mostrou (convertido pela mesma
`paraCentavos`). Diferente → a tela mostra o total novo e pede confirmação.

### Fonte dos dados no servidor

- O servidor lê pelo `dados.ts`, que continua sendo o único lugar que lê o cardápio. Entra uma função nova ali (nome sugerido
  `carregarCardapioParaCobranca()`), que **não cai no `cardapio.json`**: se o Supabase falhar ou não estiver configurado, a cobrança
  online é recusada e o cliente segue pelo WhatsApp (recomendação do OBS-01). A vitrine continua com a reserva.
- Sem cache entre requisições na rota de cobrança (`cache: 'no-store'`), para a tela e o servidor não divergirem por cache velho.
- Cupons: leitura no servidor. Hoje a chave pública lê `cupons`; com a SEG-02, a rota lê com uma credencial só de servidor (nunca
  `NEXT_PUBLIC_*`). A SEG-02 é migration: só depois da **Fase 0**, primeiro na homologação (ARQ-08).

## 4. Arquivos que mudam

| Arquivo | Mudança |
|---|---|
| `src/lib/pedido.ts` (novo) | `recalcularPedido` (passos 1 a 8) e os tipos `EntradaPedido` e `ErroPedido`. Pura, sem rede |
| `src/lib/centavos.ts` (novo) | `paraCentavos(reais)` e, para a P3e, `repartirEmItens` (itens em centavos cuja soma fecha o total) |
| `src/lib/dados.ts` | `carregarCardapioParaCobranca()`, sem reserva; `carregarCardapio()` não muda |
| `src/lib/checkout.ts` | só o que a P3e já listou (`formasDePagamento`, `aceitaPagamentoOnline`). **Nenhuma regra de preço muda** |
| `src/app/api/pedido/preco/route.ts` (novo) | `POST`: valida a entrada, chama `recalcularPedido`, devolve `totalCentavos` e o resumo. `import 'server-only'`, `no-store`, limite de requisições, sem dado de cliente nos logs |
| `src/components/product/ProductModal.tsx` | REF-01 **antes**: usar `montarLinha` no lugar da cópia, sem mudar o comportamento |
| `src/components/cart/CartDrawer.tsx` | (depois, junto com a P3e) chamar a rota antes do "Pagar com InfinitePay" e tratar "total mudou". O caminho do WhatsApp não muda |

Nenhum teste existente é afrouxado. Mudar regra de `src/lib` continua exigindo ADR e teste.

## 5. Testes, nesta ordem (antes do código)

1. **REF-01:** teste de que `montarLinha` e a montagem do modal dão a mesma linha (pizza, meia a meia `max` e `avg`, combo, bebida,
   adicionais); depois troca a cópia pela função.
2. **`paraCentavos`** (unitário): casos com `avg` de 3 sabores, cupom percentual, valores como 0,1 + 0,2, total 0 e negativos recusados.
3. **`recalcularPedido`, equivalência** (unitário, `tsx --test`): para carrinhos aleatórios com semente fixa (o mesmo gerador da
   equivalência do `tools`), o total do servidor é **igual** ao `calcularTotais` da tela com as linhas de `montarLinha`.
4. **`recalcularPedido`, adulteração** (unitário): preço enviado pelo cliente é ignorado; `qty` 0, negativo, fracionário ou acima do
   limite; produto inexistente ou esgotado; opção esgotada, repetida, de outro grupo ou inexistente; grupo abaixo do mínimo ou acima do
   máximo; cupom inexistente, inativo ou `frete` na retirada; bairro inativo ou ausente na entrega; pedido abaixo do mínimo; loja
   fechada sem agendamento; agendamento fora dos horários; forma não online. Cada um com a mensagem esperada.
5. **Fonte dos dados** (unitário com `buscar` falso): Supabase falhando → a cobrança é recusada (sem cair no JSON).
6. **Rota** (teste do handler com `Request` montado): 400 para corpo inválido, 422 para pedido recusado com o motivo, 200 com
   `totalCentavos`; corpo grande demais recusado; nenhum campo de preço lido.
7. **e2e** (com a P3e): carrinho salvo no `localStorage` com preço mudado entre a montagem e o envio → a tela mostra o total novo.
8. **`tools`:** acrescentar à equivalência casos em que o total da rota (em teste, sem pagamento) é igual ao `calcularTotais`.

## 6. Como prepara a P3e (POST `/links` da InfinitePay)

- O `POST /links` recebe **valores em centavos** por item. A P3e chama `recalcularPedido` no servidor e monta `items` com
  `repartirEmItens`: um item por unidade (ou por linha), desconto repartido por centavo com a soma fechando exatamente o
  `totalCentavos`, frete e taxa de serviço como itens próprios.
- O `order_nsu` e o valor nascem **no servidor** e ficam gravados no pedido (tabela da P3e, depois da Fase 0), com chave de
  idempotência: um pedido, uma cobrança (como o ADR-018). A confirmação é pelo `payment_check` no servidor, comparando o valor pago
  com o `totalCentavos` gravado. A referência nova faz isso no navegador e com link fixo (ADR-039, falhas 2 e 3): o app não copia.
- A chave da InfinitePay fica só em variável de servidor (sem `NEXT_PUBLIC_`), atrás da flag desligada por padrão (critério 1 da P3e).

## 7. Riscos

- **Arredondamento:** `avg` e percentual geram frações; o centavo tem de ser decidido num lugar só (pergunta 3).
- **Cardápio diferente entre a tela e o servidor** (cache, painel editado no meio do pedido): recusa com total novo, nunca cobrança
  silenciosa.
- **Reserva do `cardapio.json`:** a cobrança nunca usa a reserva (OBS-01).
- **Carrinho antigo no `localStorage`** (`chefepaulista/cart/v1`) com produto que saiu ou mudou: a linha é recusada com motivo claro.
- **Fuso e virada do dia** no horário e no agendamento.
- **Abuso da rota:** limite de requisições no servidor, corpo com tamanho máximo, sem log de dado de cliente.

## 8. Perguntas para a auditoria do ChatGPT (GOV-01, ponto de controle ARQ-07)

1. **Onde roda:** rota do Next na Vercel (importa `src/lib` sem cópia) ou Edge Function do Supabase (exige empacotar `src/lib` para
   Deno, duas cópias da regra)? A recomendação aqui é a rota do Next. Há risco que justifique a Edge Function?
2. **Leitura no servidor:** a rota deve ler o cardápio com a chave pública (como a vitrine) e os cupons com credencial de servidor, ou
   tudo por uma função `SECURITY DEFINER` no Postgres que devolve só o necessário? Qual a menor credencial que resolve?
3. **Centavos:** calcular em reais com `src/lib` e arredondar uma vez no total (meio para cima), ou converter cada preço para centavos
   e fazer a conta inteira? Qual a regra para `avg` de 3 sabores e cupom percentual, e onde fica a sobra do centavo?
4. **Total diferente:** recusar e pedir confirmação (proposta) ou cobrar o valor do servidor direto? Há exigência do Código de Defesa
   do Consumidor sobre mostrar o valor final antes de cobrar?
5. **Reserva:** recusar a cobrança online quando o Supabase falha (proposta, OBS-01) é suficiente, ou é preciso também alerta ao dono?
6. **RLS e SEG-02:** com os cupons fora da leitura pública, a política proposta (leitura só por função ou credencial de servidor)
   deixa algum caminho para enumerar códigos de cupom?
7. **Limite de requisições:** em memória na função da Vercel (como o rascunho do Codex) não vale entre instâncias. Usar uma tabela no
   Supabase, um serviço externo ou só a proteção da Vercel?
8. **Idempotência (para a P3e):** a chave gerada no navegador (UUID por tentativa) e gravada com `UNIQUE` no pedido é suficiente? O que
   fazer se o cardápio muda entre duas tentativas com a mesma chave?
9. **Horário:** confiar no relógio do servidor da Vercel com o fuso da loja (`loja.fuso`) é aceitável, ou o horário deve vir do banco
   (`now()` do Postgres)?
10. **Dados de cliente:** a rota de preço não precisa de nome nem endereço. Confirmar que ela pode (e deve) não receber esses campos,
    e que o log guarda só ids de produto, total e motivo de recusa.
11. **Testes:** os testes da seção 5 cobrem a adulteração esperada para um checkout pequeno? Falta algum caso?

O parecer é opinião, não ordem (GOV-01): cada ponto é conferido no código antes de aceitar, e nada é aplicado no Supabase sem OK do
Alfredo.
