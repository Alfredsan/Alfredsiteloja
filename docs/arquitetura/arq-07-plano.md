# ARQ-07 — Preço oficial calculado no banco (plano v2, sem código)

> **Autor do plano:** Claude Code · **Parecer GOV-01:** ChatGPT (emitido e assinado; decisões do Alfredo em 02/12/2026) ·
> **Estado:** plano **sem implementação**. Nada foi criado no Supabase nem no app.
> v1: PR #61 (`15cfd17`, rota do Next com as funções de `src/lib`). v2: 02/12/2026, depois do parecer.
> Decisões: ADR-041 a ADR-055 no cofre (`30 Decisões`). Parecer integral: `docs/arquitetura/arq-07-parecer-gov01.md` (auditou a v1,
> `main` em `0117fa2`). DDL de destino: `docs/arquitetura/ddl-alvo.md`.
> **Integração no app (05/12):** `docs/arquitetura/arq-07-integracao-app.md` (plano, sem código).

## 1. Objetivo

O preço que vale para cobrar sai de uma **função PostgreSQL de cotação** (ADR-042), criada **sobre o schema atual**. O navegador
continua calculando, **só para mostrar**, sempre em centavos. A rota do Next valida o formato do pedido, chama a função e **nunca
recalcula**. O cliente manda só **ids, seleções, quantidades, cupom digitado, bairro, modalidade e (se houver) o agendamento**.
Preço vindo do navegador é ignorado (nem lido). Se o total da função diferir do que a tela mostrou, o pedido é recusado com o total
novo e o cliente confirma de novo.

## 2. Parecer GOV-01 e decisões

O parecer do ChatGPT (02/12, texto integral em `arq-07-parecer-gov01.md`) auditou a **v1** deste plano. A divergência principal era
arquitetural: a v1 punha a regra do preço em TypeScript (`src/lib`, rota do Next), e o Contrato v3.3 e o Mestre v3.6 põem a autoridade
no PostgreSQL. **Isso foi aceito** e é a base da v2. O resto do parecer comparou o plano com o **DDL do v3.6** como se ele fosse o
contrato vigente; nesses pontos o Alfredo decidiu de outro jeito, porque **o schema implantado é o antigo** (conferido por `count(*)`
em 28/11, AUD-005) e **o v3.6 é adotado por etapas** (ADR-036): o que o produto usa e o v3.6 não tem continua, por emenda.

| Ponto do parecer | Decisão | Por quê | ADR |
|---|---|---|---|
| Autoridade do cálculo: função PostgreSQL de cotação, sem efeito em estoque; a rota só valida e encaminha | **Aceito** | Regra crítica no banco (Contrato v3.3); a v1 tinha a regra em TypeScript | ADR-042 |
| Credencial privilegiada só no servidor; nada de reserva (`cardapio.json`) para autorizar cobrança | **Aceito**, com o detalhe da credencial | A chave secreta fica num único módulo do servidor; `EXECUTE` só para o papel dela. Um papel próprio exigiria guardar o segredo que assina os JWT | ADR-042 |
| Remover `avg`; vale o maior sabor | **Aceito** | Nenhum grupo usa `avg` hoje (24 grupos: 11 `max`, 13 `sum`); na pizza avulsa `avg` e maior dão o mesmo valor | ADR-044 |
| Mapear grupos e opções do app para o v3.6 | **Corrigido:** o modelo de grupos e opções continua; o DDL de destino faz o mapeamento | O cardápio inteiro (pizza, tamanho, sabores, adicionais, combos, bebidas) usa esse modelo | ADR-052, `ddl-alvo.md` |
| Fracionamento 1–3 (v3.6) × 1–4 (planilha) | **Decidido:** até 3 no web/WhatsApp, até 4 no iFood; no site os grupos continuam com 2 | O 4 vem do iFood (Pizzaria Marcetes) | ADR-041, ADR-043 |
| Cupons: bloquear até existir no v3.6 | **Corrigido:** cupons continuam; a segurança (SEG-02) vale já, no schema atual | O produto usa cupons; esperar o v3.6 deixaria a leitura pública aberta | ADR-046 |
| Entrega por `faixas_cep` em vez de `bairroId` | **Corrigido:** taxa fixa por bairro; o CEP identifica o bairro; vizinhos pagam a taxa do polo (`polo_id`) | É como a pizzaria cobra; a faixa de CEP sai do v3.6 | ADR-045, ADR-054 |
| Taxa de serviço: excluir do cálculo | **Corrigido:** a taxa de serviço continua | O produto cobra R$ 0,99 por pedido | ADR-046 |
| Horário: campos únicos do v3.6 | **Corrigido:** horários por dia continuam | A loja tem faixas por dia; o campo único não representa isso | ADR-049 |
| Combos: não cotar sem tabela no v3.6 | **Corrigido:** combos continuam e são cotados; podem misturar categorias (preço fixo) | O produto vende 4 combos | ADR-046, ADR-055 |
| Débito: não restringir sem decisão | **Corrigido:** a decisão já existe | O ADR-032 (30/11) já decidiu: online só Pix e crédito até 12x | ADR-032, ADR-047 |
| Idempotência, `order_nsu` persistido, conflito para payload diferente, `evento_id`, valor confirmado = gravado, sem baixa de estoque | **Aceito**, na P3e | Previne cobrança duplicada e valor trocado | P3e (card) |
| Ambiente de destino (schema antigo × v3.6) | **Decidido:** função e SEG-02 sobre o schema atual; o destino de longo prazo está no `ddl-alvo.md` | O site publicado não pode quebrar na transição | ADR-036, ADR-042 |
| CMV, rateios, preço mínimo e taxas do iFood (seção 2 do parecer) | **Fora da ARQ-07:** card PRC-01, com a fórmula candidata como "proposta, não ratificada" | Não muda o preço do canal web | PRC-01 |
| "ADR citado ausente" (ADR-001 da planilha) | **Resolvido:** renumerado para ADR-048 no cofre, autor DeepSeek, ratificado em 26/11 | Série única de ADR | ADR-048 |

**Conferência da D3 (antes de registrar):** **nenhum grupo usa `avg`** (24 grupos e 278 opções no `cardapio.json` e no `seed.sql`:
11 `max`, 13 `sum`). Nas pizzas avulsas todo sabor custa R$ 0,00 e o grupo só tem sabores da categoria do produto: `avg` e maior dão
o mesmo valor em todos os casos; a tela não muda. Os combos misturam 4 categorias, o que continua valendo (ADR-055).

## 3. O que existe hoje (lido do código, `main` em `76f2b5c`)

| Peça | Onde | Observação |
|---|---|---|
| Preço do item | `src/lib/pricing.ts`: `linePrice` = `basePrice` + soma de `groupPrice(preços, priceModel)` por grupo | `max`, `avg`, `sum`; valores em reais (`number`) |
| Seleção | `isValid` → `groupError` (`min`/`max`) | Não confere id existente, repetição nem esgotado |
| Totais | `src/lib/checkout.ts`: `calcularTotais`, `validarCupom` | Cupom `percentual`, `valor` (até o subtotal), `frete`; taxa de serviço se houver linha; `falta` do mínimo |
| Horário | `src/lib/hours.ts` | Faixas por dia (`horarios`), fuso da loja |
| Dados | `src/lib/dados.ts`: `carregarCardapio()` | Supabase com chave pública; sem variável ou com erro, cai no `cardapio.json` (OBS-01) |
| Banco | `cardapio.sql`: `categorias`, `produtos`, `grupos_opcoes`, `opcoes`, `loja` (linha única), `horarios`, `bairros`, `cupons` | Preços `numeric(10,2)`; ids `text`; `cupons` com leitura pública (SEG-02) |
| Rota de API | não existe `src/app/api/` | `wip/codex-mapa` é rascunho, NÃO MERGEAR |

## 4. A função de cotação (assinatura proposta)

```sql
-- Proposta, não aplicada. Criada por migration, primeiro em chefe-paulista-homolog (seção 8).
create function public.fn_cotar_pedido(
  p_loja_id      text,         -- id da loja; hoje só a loja única é aceita (texto serve a uuid no v3.6)
  p_canal        text,         -- 'web' (web/WhatsApp); 'ifood' reservado, hoje recusado (ADR-041)
  p_itens        jsonb,        -- [{ "produto_id": text, "quantidade": int,
                               --    "selecoes": [{ "grupo_id": text, "opcao_id": text }] }]
  p_modalidade   text,         -- 'ENTREGA' | 'RETIRADA'
  p_bairro_id    text,         -- obrigatório na entrega; taxa lida do banco (ADR-045)
  p_cupom        text,         -- texto digitado ou null
  p_agendamento  timestamptz,  -- null = agora
  p_agora        timestamptz default null  -- SUPERADO em 09/12 (D12): sai da fn_cotar_pedido_web; "agora" só do servidor (arq-07-integracao-app.md, 2.2)
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public;

revoke execute on function public.fn_cotar_pedido(text, text, jsonb, text, text, text, timestamptz, timestamptz)
  from public, anon, authenticated;
-- grant execute só ao papel da chave secreta do servidor (ADR-042)
```

**Saída** (sempre `jsonb`, nunca exceção para recusa de negócio):

```json
{ "ok": true,
  "linhas": [{ "indice": 0, "produto_id": "…", "quantidade": 2, "unitario_centavos": 4500, "total_centavos": 9000 }],
  "subtotal_centavos": 9000, "desconto_centavos": 0, "frete_centavos": 300, "taxa_servico_centavos": 99,
  "total_centavos": 9399, "versao_dados": "md5 das linhas lidas" }

{ "ok": false, "codigo": "OPCAO_ESGOTADA", "indice": 0 }
```

- **Códigos de recusa estáveis** (contrato; mudar exige ADR): `ENTRADA_INVALIDA`, `LOJA_INVALIDA`, `CANAL_INVALIDO`,
  `QUANTIDADE_INVALIDA`, `PRODUTO_INEXISTENTE`, `PRODUTO_ESGOTADO`, `GRUPO_INVALIDO`, `OPCAO_INEXISTENTE`, `OPCAO_ESGOTADA`,
  `OPCAO_REPETIDA`, `SELECAO_INVALIDA` (mínimo/máximo do grupo), `SABORES_ACIMA_DO_LIMITE` (ADR-043), `CATEGORIAS_MISTURADAS`
  (ADR-044; só pizza avulsa, ADR-055), `MODELO_PRECO_INVALIDO` (grupo com `avg`), `MODALIDADE_INDISPONIVEL`, `BAIRRO_INVALIDO`, `CUPOM_INVALIDO` (um só código
  para inexistente, inativo e frete na retirada: não deixa enumerar), `PEDIDO_MINIMO`, `LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`,
  `PRECO_AUSENTE` (item sem preço vigente no canal) e `PRECO_DUPLICADO` (mais de um preço vigente; a função nunca escolhe um):
  ratificados pelo Alfredo em 02/12, vindos do contrato do `ddl-alvo` (emenda ao ADR-042 do cofre).
  `ITENS_DEMAIS` (mais de 30 itens) e `SELECOES_DEMAIS` (mais de 16 seleções num item): **ratificados pelo Alfredo em 02/12**
  (ADR-042 do cofre); quantidade acima de 20 continua `QUANTIDADE_INVALIDA`. São os números da rota (seção 5), repetidos na função
  para ela se proteger sozinha. O 16 é o máximo real do cardápio (Combo 3: 11 escolhas com uma borda por pizza) mais folga de 5
  (confirmada pelo Alfredo em 02/12; conta no `ddl-alvo.md`, seção 9). **Pedido acima de 30 itens ou de 20 unidades vai pelo WhatsApp: a tela avisa**
  (card ARQ-07).
- **Centavos, uma vez só:** os preços do banco são `numeric(10,2)`, então `(preco * 100)::bigint` é exato; a conversão acontece
  **uma vez**, na leitura de cada preço, e toda a conta segue em inteiros. O único passo com fração é o **cupom percentual**:
  `desconto = (subtotal * pct + 50) / 100` em inteiros (meio centavo arredonda para cima), limitado ao subtotal. O cupom `valor` é
  limitado ao subtotal; o `frete` zera o frete.
- **Fechamento:** `soma(linhas.total_centavos) = subtotal_centavos`; `total = subtotal − desconto + frete + taxa_servico`.
- **Pedido mínimo** sobre o subtotal, antes do desconto (como a tela). **Taxa de serviço** só se houver linha. **Retirada:** frete 0.
- **Sabores:** limite do canal (3 no web) e máximo do grupo; vale o maior preço (`max`); `sum` para tamanho e adicionais.
- **Horário:** fuso da `loja`; faixas por dia de `horarios` (com a virada da meia-noite); agendamento dentro das faixas.
- **Somente leitura:** só `select`; nenhum `insert`, `update`, lock ou efeito em estoque.

## 5. A rota do Next (valida e chama; nunca recalcula)

- `src/app/api/pedido/cotacao/route.ts` (novo), `POST`, `import 'server-only'`, `cache: 'no-store'`.
- **Antes de chamar a função:** `Content-Type: application/json`; corpo com **tamanho máximo** (**32 KB**, aprovado pelo Alfredo em 02/12; lido com limite,
  não pelo cabeçalho; os 16 KB da v2 não cabem o pior carrinho real: 30 Combos 3 com bordas dão ~19,4 KB); JSON inválido → 400; esquema **estrito** (campo extra → 400; preço, total ou taxa no corpo → 400); números só
  inteiros finitos (`NaN`, infinito, string numérica e fração → 400); 1 a 30 itens, quantidade 1 a 20, até 16 seleções por item,
  cupom até 40 caracteres, ids até 64.
- Chama `fn_cotar_pedido` com a credencial do servidor (nunca `NEXT_PUBLIC_*`), com `p_agora` **sempre** nulo (superado em 09/12 pela D12: a função web nem tem `p_agora`; ver `arq-07-integracao-app.md`, 2.2). Devolve a saída da
  função como está: 200 (`ok: true`) ou 422 (`ok: false` com o código).
- **Supabase fora ou sem variável → 503** ("cotação indisponível"); a tela manda o cliente para o WhatsApp. O `cardapio.json`
  **nunca** serve para cotar.
- **Logs:** só código de recusa, quantidade de itens, `total_centavos` e duração. Sem nome, telefone, endereço nem cupom digitado.
- Limite de requisições distribuído (no Supabase): **30 cotações por minuto por IP**, antes de ligar a flag da P3e.

## 6. Arquivos que mudam (na implementação, não agora)

| Arquivo | Mudança |
|---|---|
| `supabase/migrations/<data>_arq07_cotacao.sql` (novo) | `fn_cotar_pedido`, `revoke`/`grant`; aplicada **primeiro na homologação** |
| `src/app/api/pedido/cotacao/route.ts` (novo) | Validação do corpo e chamada da função (seção 5) |
| `src/lib/centavos.ts` (novo) | Conversão para centavos da tela (mesma regra da função) e `repartirEmItens` para a P3e |
| `src/lib/pricing.ts`, `checkout.ts` | Tela em centavos; `avg` sai (ADR-044) com caso de divergência **acrescentado** na equivalência |
| `src/components/product/ProductModal.tsx` | REF-01: usar `montarLinha` no lugar da cópia (não depende da Fase 0) |
| `src/components/cart/CartDrawer.tsx` | Com a P3e: chamar a rota antes de "Pagar com InfinitePay" e tratar "total mudou" |

Nenhum teste existente é afrouxado. Mudar regra de `src/lib` exige ADR e teste.

## 7. Testes (escritos antes do código)

1. **Equivalência SQL × TypeScript:** carrinhos gerados com **semente fixa** + **casos-limite explícitos**; para cada um, a função e o
   TypeScript dão os mesmos centavos em todas as linhas, no desconto, no frete, na taxa e no total.
2. **Adulterações:** preço/total/taxa no corpo (400); produto, grupo ou opção inexistente; opção de outro grupo ou de outro produto;
   opção repetida; produto ou opção esgotados; mínimo e máximo do grupo; quantidade 0, negativa, fracionária, acima do limite.
3. **Arredondamento:** cupom percentual com **empate de meio centavo** (ex.: 10% de 12.345 centavos), soma das linhas = subtotal,
   total = subtotal − desconto + frete + taxa, desconto nunca maior que o subtotal.
4. **Entrada malformada:** `NaN`, infinito, string numérica, campos extras, JSON inválido, corpo acima do tamanho, tipos errados.
5. **Sabores:** categorias diferentes recusadas na pizza avulsa (`CATEGORIAS_MISTURADAS`) e aceitas nos combos (ADR-055); **limite de 3** no canal web (4 recusado); maior preço;
   grupo `avg` recusado.
6. **Cupom:** percentual, valor e frete, com **pedido mínimo** (sobre o subtotal, antes do desconto); frete na retirada; inativo e
   inexistente com o **mesmo** código.
7. **Taxa e retirada:** taxa de serviço só com item; retirada com frete 0; bairro inativo ou ausente na entrega.
8. **Horário:** loja aberta e fechada; **fuso** da loja; **virada do dia** (faixa que passa da meia-noite); agendamento dentro e fora
   das faixas; `p_agora` fixo nos testes.
9. **Falha do Supabase:** rota responde 503 e não lê o `cardapio.json`.
10. **Segurança da função:** `anon` e `authenticated` não executam; `search_path` fixo; nenhuma escrita (teste que compara as
    tabelas antes e depois).
11. **Endpoint (pedido do segundo parecer GOV-01, 02/12; fora do contrato SQL):** chave do servidor ausente → 503 sem chamar o banco;
    chave inválida (o Supabase recusa) → 503, sem vazar a mensagem do banco; chamada direta do navegador ao Supabase com a chave
    pública → a função recusa (`anon` não executa); resposta da rota sem custo, repasse, preço de outro canal nem campo que não esteja
    no contrato (teste que compara as chaves da resposta com a lista permitida).

Os testes de gateway e webhook ficam na **P3e**.

## 8. Ordem proposta (decisão do Alfredo, 02/12)

1. **Passos 0 e 1** (Claude Code): repositório da Produção (`Alfredsan/chefe-paulista-producao`) e o DDL de destino (`ddl-alvo.md`).
2. **Passo 2** (DeepSeek): completar o canônico (bebidas avulsas, bordas, "Turbine", bairros, cupons, horários, canal web).
3. **Fase 0:** backup com **teste de restauração** e projeto **`chefe-paulista-homolog`**, com credenciais separadas e trava contra
   migration no projeto principal.
4. **Migrations em homologação**, depois a **ARQ-07** na homologação: testes primeiro (seção 7), depois a função e a rota;
   equivalência verde; parecer GOV-01 sobre o diff.
5. **SEG-02** (cupons fora da leitura pública, `validar_cupom` restrita), também na homologação primeiro.
6. Produção só com OK do Alfredo. Depois, a P3e.

A REF-01 (só app, sem banco) pode vir antes, em PR próprio.

## 9. Pendências

Decididas em 02/12: combos podem misturar categorias (ADR-055); credencial = chave secreta num único módulo do servidor, `EXECUTE`
só para o papel dela (ADR-042); limites por IP: 30 cotações/min, 5 tentativas de cupom/min, 10 links de pagamento a cada 10 min (P3e);
no site os grupos continuam com 2 sabores (ADR-043). Ainda em aberto: o canal `WEB` novo (`ddl-alvo.md`, seção 2) e as perguntas
de auditoria do `ddl-alvo.md`.
