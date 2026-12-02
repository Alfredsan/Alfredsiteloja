# ARQ-07 — Preço oficial calculado no banco (plano v2, sem código)

> **Autor do plano:** Claude Code · **Parecer GOV-01:** ChatGPT (emitido e assinado; decisões do Alfredo em 02/12/2026) ·
> **Estado:** plano **sem implementação**. Nada foi criado no Supabase nem no app.
> v1: PR #61 (`15cfd17`, rota do Next com as funções de `src/lib`). v2: 02/12/2026, depois do parecer.
> Decisões: ADR-041 a ADR-047 no cofre (`30 Decisões`).

## 1. Objetivo

O preço que vale para cobrar sai de uma **função PostgreSQL de cotação** (ADR-042), criada **sobre o schema atual**. O navegador
continua calculando, **só para mostrar**, sempre em centavos. A rota do Next valida o formato do pedido, chama a função e **nunca
recalcula**. O cliente manda só **ids, seleções, quantidades, cupom digitado, bairro, modalidade e (se houver) o agendamento**.
Preço vindo do navegador é ignorado (nem lido). Se o total da função diferir do que a tela mostrou, o pedido é recusado com o total
novo e o cliente confirma de novo.

## 2. Parecer GOV-01 e decisões

O texto integral do parecer **não veio anexado a esta tarefa** (pendência 1, seção 9). Esta seção registra as decisões do Alfredo
sobre ele, que valem como conclusão.

**Aceito:**

- A autoridade do preço fica **no banco**, numa função de cotação somente leitura chamada só pelo servidor (ADR-042). Substitui a
  recomendação da v1 (rota do Next com as funções de `src/lib`).
- Saída **em centavos**, conversão única e determinística; a soma das linhas fecha com o total.
- A **SEG-02** vale já: validação restrita do cupom, sem enumerar códigos.
- O **OBS-01** ganha a regra de que a reserva (`cardapio.json`) serve só para a vitrine.
- Na **P3e**: idempotência, webhook sem duplicata, `payment_check` antes de "pago", limite de requisições distribuído.
- **CMV, rateios, preço mínimo e canais iFood** (seção 2 do parecer) são assunto real, mas **não entram na ARQ-07**: card separado
  de precificação (PRC-01), com a fórmula candidata como "proposta, não ratificada".

**Corrigido, e por quê:**

- **O schema implantado é o antigo** (`supabase/migrations/20261005120000_cardapio.sql`), não o do v3.6: conferido por `count(*)` em
  28/11 (AUD-005). A função é criada **sobre o schema atual**, com contrato de entrada e saída que já serve ao v3.6 (ADR-042). A
  SEG-02 também vale no schema atual, sem esperar o v3.6.
- **O v3.6 é adotado por etapas** (ADR-036): o que ele não modela e o produto usa continua, por emenda (cupons, combos, taxa de
  serviço: ADR-046; limite de sabores por canal: ADR-043; frete por bairro no lugar da faixa de CEP: ADR-045). As lacunas ficam no
  card ARQ-09 ("Reconciliação v3.6 × produto real").
- **Débito online:** o ADR-032 (D4, 30/11, regras definitivas) já decidiu: online é **só Pix e crédito até 12x**; débito não é
  aceito online. O texto do Mestre v3.6 que fala em "Crédito/Débito via Webhook" é divergência registrada (ADR-047).

**Decisões do Alfredo (02/12):** D1 cotação no Postgres (ADR-042); D2 sabores por canal (ADR-043); D3 mesma categoria e tamanho, vale
o maior, `avg` sai (ADR-044); D4 taxa fixa por bairro, CEP identifica o bairro (ADR-045, ADR-016 adiado); D5 cupons, combos e taxa
continuam (ADR-046); canais web/WhatsApp × iFood (ADR-041); `CARTAO_ONLINE` = crédito até 12x (ADR-047).

**Conferência da D3 (antes de registrar):** **nenhum grupo usa `avg`** (24 grupos e 278 opções no `cardapio.json` e no `seed.sql`:
11 `max`, 13 `sum`). Nas pizzas avulsas todo sabor custa R$ 0,00 e o grupo só tem sabores da categoria do produto: `avg` e maior dão
o mesmo valor em todos os casos; a tela não muda. **Ponto pendente:** os grupos de sabor dos Combos 1 a 3 misturam 4 categorias
(sem efeito no preço, que é fechado; com efeito no que a tela aceita). Ver ADR-044 e a seção 9.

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
  p_agora        timestamptz default null  -- só para testes; a rota NUNCA preenche (null = now())
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public;

revoke execute on function public.fn_cotar_pedido(text, text, jsonb, text, text, text, timestamptz, timestamptz)
  from public, anon, authenticated;
-- grant execute só ao papel que o servidor usa (seção 5 e pendência 3)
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
  (ADR-044), `MODELO_PRECO_INVALIDO` (grupo com `avg`), `MODALIDADE_INDISPONIVEL`, `BAIRRO_INVALIDO`, `CUPOM_INVALIDO` (um só código
  para inexistente, inativo e frete na retirada: não deixa enumerar), `PEDIDO_MINIMO`, `LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`.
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
- **Antes de chamar a função:** `Content-Type: application/json`; corpo com **tamanho máximo** (proposta: 16 KB, lido com limite, não
  pelo cabeçalho); JSON inválido → 400; esquema **estrito** (campo extra → 400; preço, total ou taxa no corpo → 400); números só
  inteiros finitos (`NaN`, infinito, string numérica e fração → 400); 1 a 30 itens, quantidade 1 a 20, até 10 seleções por item,
  cupom até 40 caracteres, ids até 64.
- Chama `fn_cotar_pedido` com a credencial do servidor (nunca `NEXT_PUBLIC_*`), com `p_agora` **sempre** nulo. Devolve a saída da
  função como está: 200 (`ok: true`) ou 422 (`ok: false` com o código).
- **Supabase fora ou sem variável → 503** ("cotação indisponível"); a tela manda o cliente para o WhatsApp. O `cardapio.json`
  **nunca** serve para cotar.
- **Logs:** só código de recusa, quantidade de itens, `total_centavos` e duração. Sem nome, telefone, endereço nem cupom digitado.
- Limite de requisições: distribuído (no Supabase), antes de ligar a flag da P3e (pendência 4).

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
5. **Sabores:** categorias diferentes recusadas (`CATEGORIAS_MISTURADAS`); **limite de 3** no canal web (4 recusado); maior preço;
   grupo `avg` recusado.
6. **Cupom:** percentual, valor e frete, com **pedido mínimo** (sobre o subtotal, antes do desconto); frete na retirada; inativo e
   inexistente com o **mesmo** código.
7. **Taxa e retirada:** taxa de serviço só com item; retirada com frete 0; bairro inativo ou ausente na entrega.
8. **Horário:** loja aberta e fechada; **fuso** da loja; **virada do dia** (faixa que passa da meia-noite); agendamento dentro e fora
   das faixas; `p_agora` fixo nos testes.
9. **Falha do Supabase:** rota responde 503 e não lê o `cardapio.json`.
10. **Segurança da função:** `anon` e `authenticated` não executam; `search_path` fixo; nenhuma escrita (teste que compara as
    tabelas antes e depois).

Os testes de gateway e webhook ficam na **P3e**.

## 8. Ordem proposta

1. **Fase 0** (antes de qualquer implementação, porque a ARQ-07 agora cria migration): backup com **teste de restauração** e projeto
   **`chefe-paulista-homolog`**, com credenciais separadas e trava contra migration no projeto principal.
2. **ARQ-07 na homologação:** testes primeiro (seção 7), depois a função e a rota; equivalência verde; parecer GOV-01 sobre o diff.
3. **SEG-02** (cupons fora da leitura pública, `validar_cupom` restrita), também na homologação primeiro.
4. Produção só com OK do Alfredo. Depois, a P3e.

A REF-01 (só app, sem banco) pode vir antes, em PR próprio.

## 9. Pendências para o Alfredo

1. **Texto integral do parecer:** não veio no prompt ("[cole aqui o parecer inteiro]"). Sem ele, a fórmula candidata da seção 2 do
   parecer não foi copiada para a PRC-01.
2. **Combos × D3:** aplicar "sem misturar categorias" aos Combos 1 a 3 (hoje 35 sabores de 4 categorias)? Não muda preço; muda o que a
   tela aceita e exige saber a categoria de cada sabor do combo.
3. **Credencial do servidor:** o PostgREST do Supabase só troca de papel por JWT (`anon`, `authenticated`, `service_role`). O menor
   acesso é um papel próprio só com `EXECUTE` na função (exige JWT assinado no servidor); o mais simples é a `service_role` só no
   servidor. Qual usar?
4. **Limite de requisições distribuído:** tabela no Supabase (proposta da P3e) e qual limite por minuto.
5. **3 sabores no site:** o limite do canal é 3, mas os grupos hoje têm máximo 2. Passar a oferecer 3 é mudança de cardápio.
