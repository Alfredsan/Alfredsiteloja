# ARQ-07: integração da cotação no app (plano, sem código)

> **Autor:** Claude Code. **Estado:** plano, **nada implementado**. 05/12/2026, pedido pelo Alfredo depois do fechamento da Fase 1 na
> homologação (ADR-065 do cofre). **Revisão de 06/12:** parecer do ChatGPT (GOV-01) e decisões D1–D6 do Alfredo aplicados (seção 11);
> D2 restrita (seção 4.1), D3 sem códigos de cupom em leitura pública, teste de vazamento com chave-canário (seção 8.1), limite de
> requisições pelo IP da plataforma (seção 3.1), paridade como artefato fechado (seção 8.2) e critérios PROD-01 atualizados (seção 10).
> **Parte de:** `docs/arquitetura/arq-07-plano.md` (v2, com o parecer GOV-01), `ddl-alvo.md` e o que foi provado na homologação
> (`lyxlfhoajxqsdxodlqph`).
>
> **Revisão de 11/12 (~06h30), decisão [A] do Alfredo (opção 1 da seção 2.4 g, implementada):**
> - O `cupons_campos_obrigatorios_check` da 200006 passa a exigir `categoria`, `pedido_minimo` e `valido_ate` **só para
>   cupom ativo** (`check (not ativo or (...))`) e nasce **validado** (sem `NOT VALID`; não haverá migration de `VALIDATE`).
> - A 200006 **desativa** os cupons ativos sem os três campos (hoje, os 3 da homologação) antes de criar o `CHECK`, e diz
>   quantos e quais ids (nunca o código). A `carga_staging.sql` grava cupom **sempre inativo** e nunca mexe em `ativo` no
>   `on conflict`. Classificar e ativar exige os três campos no mesmo `update` (painel, ADM-CUPONS).
> - **Nada fica "ativo e inutilizável":** o `CHECK` validado vale para toda linha, antiga ou nova. A cotação também
>   recusa cupom inativo ou sem os campos (`CUPOM_INVALIDO`, defesa em profundidade).
> - A 200006 **não foi aplicada em lugar nenhum** (homologação e produção): só no Postgres local descartável do roteiro.
>
> **Revisão de 11/12 (~05h), parecer do ChatGPT sobre o #100 e respostas do Alfredo (ADR-080 do cofre):**
> - **#100 liberado pelo ChatGPT** com o ajuste documental do `CHECK` de percentual (1 a 99, `2b6027e`).
> - **A rajada de "exatamente 30 permitidas" foi medida com commit assíncrono** (`synchronous_commit=off` só na sessão
>   do pgbench, no Postgres local). **O limite NÃO é rígido sob contenção com commit síncrono:** quando a espera pela
>   linha do balde passa do `lock_timeout` de 50 ms, a chamada cai em 55P03, que é falha passageira (503
>   `LIMITE_INDISPONIVEL`, a tela mostra "Estimativa" e o envio segue, seção 3.1.4). Então, com commit síncrono, uma
>   rajada pode ter **menos** de 30 cotações executadas e o resto em 503 (não 429). O que o L14 garante é **nunca mais
>   de 30** e nenhum `n` repetido; o "exatamente 30" vale só para o teste com commit assíncrono. O texto da seção 3.1.1
>   (testes) e a rajada E2E foram ajustados.
> - **55P03 mantido:** `lock_timeout` de 50 ms e 503, sem mudança na função.
> - **GATE antes da integração da rota (1):** medir a contenção do balde global **na homologação, com commit síncrono**
>   (rajada como a do L14, contando 55P03). A medição exige aplicar as migrations 200006 a 200008 na homologação, e isso
>   **não** está autorizado: depende de OK separado do Alfredo.
> - **GATE antes de habilitar a cotação (2):** conferir `catalogo.lojas.taxa_servico = 0,99` **na homologação e na
>   produção** (leitura). A coluna tem `default 0`: uma loja sem o valor gravado cotaria sem a taxa de R$ 0,99.
> - **Carga de staging × 200006:** a `carga_staging.sql` grava `catalogo.cupons` sem `categoria`, `pedido_minimo` e
>   `valido_ate`. Contagem e opções na seção 2.4 g. **Resolvido na revisão de ~06h30 (opção 1, decisão [A] do Alfredo).**
>
> **Revisão de 09/12 (tarde), decisões do Alfredo (ADR-077 do cofre):**
> - **relógio só do servidor**: nenhum campo da requisição escolhe "agora"; o `p_agora` sai da `fn_cotar_pedido_web`
>   (seção 2.2, D12);
> - **cupom parametrizável por loja** (**decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**): categoria, tipo,
>   valor, pedido mínimo e ativo entram na cotação; o **limite de uso fica fora do ARQ-07** (seção 2.3, D13);
> - perguntas 6 e 7 ao dono (seção 11.1).
>
> **Revisão de 10/12 (ajustes do parecer do ChatGPT, respostas do Alfredo; ADR-080 do cofre):**
> - **D13 atualizada** (seção 11): categoria **Bebida** (`categoria_produto = 'bebida'`, sem migration) e **validade obrigatória**,
>   conforme a seção 2.4;
> - `CUPOM_INVALIDO` e `CUPOM_PEDIDO_MINIMO` continuam **propostas de código** (seção 9); nenhum dos dois existe hoje no banco ou no app;
> - **GATE DA COBRANÇA REAL** (aceito pelo Alfredo): falta a confirmação da pizzaria e o tratamento contábil e fiscal da taxa de R$ 0,99. Não bloqueia o
>   desenvolvimento; bloqueia a primeira cobrança real (seção 2.5);
> - **Taxa confirmada (10/12, tarde): R$ 0,99 por pedido.** Fecha a contradição com "R$ 0,90 por pizza", que fica
>   descartado. Nada muda no valor nem na base, e o gate da cobrança real continua (seção 2.5);
> - **CI deste PR: instabilidade pendente.** Na rodada do head `bd193ea` (10/12), o E2E falhou uma vez no teste da mola da barra
>   de progresso (`tests/e2e/barra-progresso.spec.ts:62`, perfil celular, linha 67) e passou na repetição do job. **Causa não
>   determinada**; card **TEST-14** (estabilizar o teste, sem alterá-lo agora). A rodada **não** conta como aprovação limpa.
>
> **Revisão de 10/12 (manhã), decisões do Alfredo (ADR-080 do cofre); para revisão do ChatGPT:**
> - as regras de cupom passam a ser **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**. As perguntas 1, 2, 5, 6 e 7 ao dono ficam **fechadas como decididas**
>   (seção 11.1);
> - **padrão fixo:** as **regras** ficam fixas no sistema (uma pizza só, a de maior valor; sem item grátis; combos fora;
>   um cupom por pedido; taxa intocável; `CHECK` de 1 a 99). Os **números** (validade, pedido mínimo, valor) são campos
>   do cupom, editáveis pelo dono no painel. **30 dias, R$ 30,00 e 50 usos** são sugestões iniciais do painel, nunca
>   constantes. O Alfredo corrige se a leitura estiver errada;
> - **cupom sem item elegível:** `CUPOM_INVALIDO`, com mensagem fixa, sem desconto zero silencioso. **Pedido mínimo do cupom
>   não atingido:** mensagem própria (`CUPOM_PEDIDO_MINIMO`, seção 2.4 d);
> - **Refrigerante → categoria `bebida` (decisão do Alfredo, 10/12, madrugada; proposta do planejamento confirmada por
>   ele):** sem migration no `catalogo`. A categoria do cupom é `bebida`, igual à `categoria_produto`, com rótulo "Bebida"
>   no painel. Hoje isso equivale a refrigerante: no export da produção de 06/12 e na staging de 02/12, as 12 bebidas são
>   todas refrigerantes. **Gate:** antes de cadastrar qualquer bebida que não seja refrigerante, ou de haver tela de
>   produtos no painel, desenhar e aplicar um marcador próprio por migration nova (seção 2.4 b);
> - **taxa de 0,99:** **regra de produto**. É cobrada do cliente final no checkout, sem mensalidade ao lojista, e aparece
>   em linha separada. Não há **acordo escrito nem tratamento contábil definido nesta etapa** (decisão do Alfredo) (seção
>   2.5);
> - limite total de usos e limite por cliente continuam **fora do ARQ-07**. CPF continua fora do modelo.
>
> **Revisão de 10/12 (madrugada), parecer do ChatGPT e regras declaradas pelo Alfredo (ADR-079 do cofre; o rótulo
> "pendente" foi substituído na revisão de 10/12, manhã):**
> - **regras de cupom declaradas pelo Alfredo** (Pizza só na pizza de maior valor, Refrigerante só desconto, validade,
>   pedido mínimo, combos fora). Desde 10/12, manhã: **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)** (seção 2.4);
>   `CHECK` de 1 a 99 nos cupons de produto: proposto em 10/12, madrugada; **decidido** em 10/12, manhã (seção 2.4);
> - **fora do ARQ-07:** o limite total de usos e o limite por cliente, que dependem do modelo de pedidos e da
>   identidade do cliente (seção 2.4);
>   taxa de 0,99: virou regra de produto em 10/12, manhã. A conta do cupom não muda (seção 2.5).
>
> **Revisão de 09/12 (noite), decisões do Alfredo (ADR-078 do cofre):**
> - **categorias** (**decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**; em 09/12 eram proposta): **Pizza** (percentual),
>   **Refrigerante** e **Delivery** (frete grátis ou desconto fixo só no frete). A 10ª pizza grátis do fidelidade **não é
>   cupom**: é o card FID-01 (seção 2.3);
> - **regra própria do Alfredo, sem depender da pizzaria:** o desconto de entrega nunca passa do frete (antiga pergunta 3);
> - **nota:** a taxa de 0,99 e qualquer taxa de pagamento **nunca** são descontadas, seja qual for o nome da taxa
>   (antiga pergunta 4);
> - perguntas 1, 2, 5, 6 e 7 seguem **abertas**, agora em múltipla escolha (seção 11.1). CPF **não entra no modelo**;
> - "respostas" às perguntas 1 a 5 coladas em 09/12 são **texto não confirmado**, gerado por outra IA e não pela pizzaria.
>   A D13 **não muda** por causa delas (seção 11.1).
>
> **Revisão de 07/12:** a contradição entre as seções 4.1 e 8 foi corrigida (500 bloqueante para chave ausente ou recusada e
> para erro de banco não transitório; 503 só para as transitórias enumeradas). O limitador passa a ser o contador atômico no
> Postgres, em função e tabela separadas (seção 3.1), porque o plano Hobby da Vercel não tem regra de limite. O cabeçalho do IP é
> configurável por hospedagem, e a seção 13 mostra o que muda com a HOST-01.
> **Revisão de 07/12 (noite), decisão do Alfredo:**
> - **nenhum cabeçalho de IP é usado antes de passar num teste de falsificação** na hospedagem que serve o app. Isso vale
>   também para a Vercel;
> - entrou o **limitador sem IP** (seção 3.1.1): limite global mais limite por sessão, que não depende de hospedagem.
>
> **Revisão de 08/12 (tarde), classificação das falhas do limitador decidida pelo Alfredo:**
> - estouro do limite = **429** com "Estimativa";
> - falha **passageira** do limitador = **503** `LIMITE_INDISPONIVEL`, com a mesma tela "Estimativa";
> - erro de **configuração, permissão ou esquema** do limitador = **500** `COTACAO_BLOQUEADA`, que **bloqueia**, com log, e
>   sem itens nem total no WhatsApp;
> - o **429 não é usado para falha**.
>
> A D7 abaixo vale com essa precisão: "o limitador nunca impede o pedido" vale para o **estouro** e para a **falha
> passageira**. A tabela da seção 3.1.4 lista cada caso; as seções 3.1, 3.1.1, 4.1, 8, 9 e 11 foram alinhadas.
>
> **Revisão de 07/12 (fim da noite), D7 aprovada pelo Alfredo:** **o limitador nunca impede o pedido.** Quando o limite
> estoura, ou quando o próprio limitador falha:
> - a cotação **não** é chamada;
> - o app volta ao **aviso**, com o total marcado como **"Estimativa"**;
> - o pedido segue pelo WhatsApp, onde uma pessoa confirma o total.
>
> O bloqueio rígido fica só para erro de dados e de preço. Também entraram na seção 3.1: a limpeza dos contadores a cada
> chamada, com limite de tempo e sem depender de `pg_cron`; o teste com baldes esparsos; e o risco residual de saturação
> (seção 3.1.2).
>
> **Revisão de 08/12, pedido do Alfredo:** o **contrato de acesso do limitador** ficou fechado (seção 3.1.3):
> - quem é dono da tabela e da função;
> - privilégios e políticas explícitas para a função `SECURITY DEFINER` inserir, atualizar e apagar;
> - `search_path` fixo com `pg_temp` por último;
> - `EXECUTE` seletivo;
> - testes de acesso direto negado para `anon` e `authenticated`, e de execução e limpeza pela função.
>
> Na lista de cabeçalhos de IP, a Cloudflare (`CF-Connecting-IP`) passa a ser a candidata, sujeita ao teste de
> falsificação. O experimento também confere se o plano gratuito tem regra de limite de requisições. A Netlify foi
> descartada (HOST-01, 08/12).
>
>
> **Revisão de 09/12, decisões do Alfredo sobre a revisão do Gemini (D8, D9 e D10 na seção 11):**
> - **D8, cookie da sessão:** o `__Host-cotacao_sessao` sai de uma **rota dinâmica própria** (`POST /api/pedido/sessao`,
>   `Cache-Control: private, no-store`), nunca de uma página que pode ficar em cache. A página do cardápio não emite
>   cookie nenhum. Testes e verificação na seção 3.1.1;
> - **D9, limites fixos na função:** os limites (sessão, IP, `sem_sessao` e global) ficam como **constantes versionadas
>   dentro da `fn_limite_cotacao`**. A rota manda o **tipo** do balde, nunca um número. O ambiente não alimenta limite
>   nenhum (sai a `LIMITE_GLOBAL_COTACAO`). Mudar um limite é migration nova, com revisão prevista depois da primeira
>   medição de tráfego real (seções 3.1, 3.1.1 e 3.1.3). **Valor inicial do global: 300 por minuto** (Alfredo, 09/12,
>   manhã); sessão 30, IP 30 e `sem_sessao` 10;
> - **D10, tempo injetado nos testes:** a janela do contador sai de uma função única, `limites.janela_atual()`. Nos testes
>   do Postgres local ela é trocada por um relógio controlado pelo teste, e a rota recebe o relógio por parâmetro. Nenhum
>   teste depende do relógio da máquina nem da virada real do minuto (L14 a L17).
> - **D11, cupom maior que o subtotal (regra provisória, a confirmar com a pizzaria [decisão do produto desde 10/12]; corrigida pelo Alfredo em 09/12,
>   manhã):** o desconto nunca passa do subtotal dos itens; **frete e taxa de serviço (0,99) não são descontáveis**, e o
>   piso do total é frete + taxa de serviço, como no site de hoje. `CHECK`s em `catalogo.cupons` (percentual de 1 a 99,
>   valor fixo >= 0; corrigido em 11/12: não existe item grátis) **obrigatórios na fatia de cupons, junto com a SEG-02**. Card CUP-01: a mensagem do WhatsApp nunca
>   mostra desconto maior que o subtotal. Seção 2.1 e paridade (8.2).
>
> **Produção:** nada aqui toca a produção. A fase de produção do banco (PROD-01) só começa depois dos critérios da seção 10.

## 0. Resumo em cinco linhas

1. O navegador continua calculando o total **só para mostrar**. O total que vale sai do banco, por uma rota do servidor.
2. Uma função nova no banco (`fn_cotar_pedido_web`) junta a `fn_cotar_pedido`, que já existe e só cota os itens, com o frete, o
   cupom, a taxa de serviço, o pedido mínimo e o horário. O app faz **uma chamada só**.
3. O "Enviar no WhatsApp" passa a cotar antes de abrir o WhatsApp. Se o total do servidor for diferente do da tela, o cliente vê o
   total novo e confirma de novo.
4. O cardápio passa a ler do `catalogo` **por fatias**, cada uma com chave liga/desliga no servidor e volta atrás testada. As tabelas
   do `public` continuam existindo e servindo de reserva até a contração (fatia 9), **mas não ficam intocadas**: a carga da Fase 1
   preenche `loja_id` em 8 delas, a SEG-02 tira a leitura pública dos cupons e as views novas nascem no `public`. Nenhuma fatia
   apaga tabela ou coluna do `public` (expandir e depois contrair). *(Frase corrigida em 06/12: a versão anterior dizia "intacto".)*
5. A chave secreta do Supabase fica **só no servidor**, num único arquivo. Nunca no navegador, nunca no `.env.local` e nunca na
   prévia da Vercel apontando para a produção.

## 1. O que já está provado na homologação (05/12)

- **`public.fn_cotar_pedido(p_loja_id, p_canal, p_itens, p_agora)`**, migration `20261203200004`:
  - só a `service_role` executa: `revoke` de `public`, `anon` e `authenticated`;
  - lê só o `catalogo`, com `search_path` fixo;
  - recusa de negócio sai como `jsonb` `{ ok: false, codigo, indice }`, nunca como exceção.
- **Preço por canal:** só o canal `WEB`, lido de `catalogo.precos_produto_canal`, vigente na data da loja e com status diferente de
  `PENDENTE_PRECO`.
- **Pizza com sabores:** vale o **maior** preço entre os sabores, sem somar. Na re-carga (`298343d`), Atum + Frango com Cream Cheese
  deu 56,00 nas duas ordens.
- **Combo:** preço **fechado** (variação `UN`). Os sabores e componentes escolhidos não somam.
- **Adicionais:** somam por cima.
- **Limites:**
  - até 30 itens (`ITENS_DEMAIS`);
  - quantidade de 1 a 20 (`QUANTIDADE_INVALIDA`);
  - até 16 seleções por item (`SELECOES_DEMAIS`);
  - sabores até o limite do canal e do contexto (`SABORES_ACIMA_DO_LIMITE`).
- **Códigos de erro fixos:** `PRECO_AUSENTE`, `PRECO_DUPLICADO` (a função nunca escolhe um dos dois), `CATEGORIAS_MISTURADAS` (só na
  pizza avulsa), `PRODUTO_INEXISTENTE`, `PRODUTO_ESGOTADO`, `GRUPO_INVALIDO`, `OPCAO_INEXISTENTE`, `OPCAO_REPETIDA`,
  `OPCAO_ESGOTADA`, `SELECAO_INVALIDA`, `ENTRADA_INVALIDA`, `LOJA_INVALIDA` e `CANAL_INVALIDO`.
- **Mapa de ids do app** (`catalogo.mapeamento_legado`, `sistema_origem = 'app'`), conferido em 05/12, só leitura: **todos** os itens
  do `public` da homologação têm correspondente.
  - 23 produtos, 24 grupos, 10 bairros, 3 cupons e as 278 opções.
  - A chave da opção é `grupo|opção`, porque o id da opção só é único dentro do grupo.
- **Ainda não existe:** o total do pedido. A `fn_cotar_pedido` devolve as linhas e o `subtotal_centavos`. O frete, o cupom, a taxa de
  serviço, o pedido mínimo, o horário e o agendamento ficaram para "a assinatura da ARQ-07", como o próprio cabeçalho da migration
  diz. É a seção 2.

## 2. A função que o app chama: `fn_cotar_pedido_web` (migration nova)

**D1 decidida (Alfredo, 06/12): sim.** Uma função nova, na **migration `20261203200006`**, que **não muda** a `fn_cotar_pedido` já
aplicada e auditada:

```sql
-- Proposta, não aplicada. Primeiro em Postgres local (pgTAP), depois na homologação, pelo wrapper.
public.fn_cotar_pedido_web(
  p_itens        jsonb,        -- ids do APP: [{ produto_id, quantidade, selecoes: [{ grupo_id, opcao_id }] }]
  p_modalidade   text,         -- 'ENTREGA' | 'RETIRADA'
  p_bairro_id    text,         -- id do app; obrigatório na entrega
  p_cupom        text,         -- digitado ou null
  p_agendamento  timestamptz   -- null = o quanto antes; validado contra o relógio do SERVIDOR (seção 2.2)
) returns jsonb
-- sem p_agora (D12, 09/12): "agora" vem só de public.fn_cotacao_agora(), dentro da função
-- security definer, stable; search_path especificado (abaixo); EXECUTE só para service_role
```

**Regras da migration 200006 (decisão D1 e parecer GOV-01, 06/12):**
- **`search_path` especificado e testado:** `set search_path = pg_catalog, catalogo, public, pg_temp`, com **`pg_temp` por último**
  (sem ele explícito no fim, o Postgres o procura primeiro e uma tabela temporária com o mesmo nome sequestraria a leitura). Todo
  objeto citado no corpo é qualificado pelo schema mesmo assim. O pgTAP prova: `proconfig` igual ao texto acima, e uma tabela
  temporária `pg_temp.precos_produto_canal` (ou `cupons`) criada pela sessão que chama **não** muda o resultado.
- **Dono sem `LOGIN` e sem `BYPASSRLS`:** role dedicada (`fn_cotacao_web_dono`, `NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS
  NOCREATEDB NOCREATEROLE NOREPLICATION`), no padrão da `vw_bairros_web_dono` (ADR-060): a migration recusa se a role já existir
  com membro; recebe só `USAGE` no `catalogo`, `SELECT` nas colunas que a função lê, políticas RLS de leitura próprias e `EXECUTE`
  na `fn_cotar_pedido`; o vínculo automático do criador entra na trava `3e` como no ADR-060.
- **`REVOKE` e `GRANT` na mesma transação:** `revoke all on function … from public, anon, authenticated` e `grant execute … to
  service_role` na mesma migration (uma transação), **antes** do `commit`, para não existir janela com o `EXECUTE` padrão de
  `PUBLIC`. O pgTAP confere `has_function_privilege` para `public`, `anon`, `authenticated` (falso) e `service_role` (verdadeiro).
- **Sem idempotência:** a função só lê (`stable`, nenhuma escrita; o pgTAP compara as tabelas antes e depois), então não há chave
  de idempotência. Repetir a cotação dá o mesmo resultado para os mesmos dados.
- **`versao_dados`:** SHA-256 (hex) do JSON canônico de **tudo** o que pode mudar o total, lido na mesma transação da cotação:
  preços `WEB` vigentes (produto, variação, valor, vigência, status), fichas do que foi pedido (produtos, grupos e opções: ativo,
  esgotado, limites de sabores e seleções), cupons (código só dentro do hash, nunca na resposta), frete (bairros, polos, taxas,
  ativo), horários e agendamento (faixas, fuso) e a taxa de serviço e o mínimo da loja. Ordem fixa (`order by` das chaves, `collate
  "C"`). Rejeitado: `max(atualizado_em)`, que não vê remoção nem mudança sem gatilho. O pgTAP prova que mudar **cada** uma dessas
  fontes muda a `versao_dados`, e que mudar algo de fora (por exemplo, um custo) não muda.

O que ela faz, nesta ordem:
1. **Fixa a loja e o canal:** `CP-MATRIZ` e `WEB`. O app não escolhe nenhum dos dois, e isso fecha um parâmetro a menos para
   adulterar.
2. **Traduz os ids do app para os códigos canônicos** pelo `mapeamento_legado` (opção = `grupo|opção`). Id sem correspondente
   devolve o mesmo código de "não existe" da função (`PRODUTO_INEXISTENTE`, `GRUPO_INVALIDO` ou `OPCAO_INEXISTENTE`), com o
   `indice`. Assim a tradução não vira um caminho novo de erro.
3. **Chama a `fn_cotar_pedido`** para os itens. Se ela recusar, devolve a recusa como veio.
4. **Soma por cima, em centavos e em inteiros** (regras da seção 4 do `arq-07-plano.md`):
   - pedido mínimo sobre o subtotal, antes do desconto (`PEDIDO_MINIMO`);
   - frete do bairro, ou do polo (ADR-045 e ADR-054); 0 na retirada; bairro ausente ou inativo na entrega dá `BAIRRO_INVALIDO`;
   - cupom `percentual`, `valor` ou `frete`, lido de `catalogo.cupons`; inexistente, inativo e frete na retirada dão o **mesmo**
     `CUPOM_INVALIDO`. Com as regras das seções 2.3 e 2.4 (decisão do produto, 10/12), entram também a categoria, o
     pedido mínimo do cupom e a validade;
   - **teto do desconto (D11, provisória):** `desconto_centavos = least(desconto calculado, subtotal_centavos)`, para os
     três tipos; o desconto **nunca** toca o frete nem a taxa de serviço, e o total nunca fica abaixo de frete + taxa de
     serviço (seção 2.1);
   - taxa de serviço da `catalogo.lojas`, só se houver linha;
   - horário e agendamento pelas faixas de `catalogo.horarios`, no fuso da loja (`LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`),
     sempre contra o **relógio do servidor** (seção 2.2);
   - modalidade que a loja não atende dá `MODALIDADE_INDISPONIVEL`.
5. **Devolve** `{ ok, linhas, subtotal_centavos, desconto_centavos, frete_centavos, taxa_servico_centavos, total_centavos,
   versao_dados }`. As linhas voltam com os **ids do app**, para a tela casar linha a linha.

### 2.1 Cupom maior que o subtotal (D11; regra do Alfredo, 09/12; decisão do produto em 10/12)

**Regra (corrigida pelo Alfredo em 09/12, manhã; **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**):** o desconto **nunca passa do
subtotal dos itens**. **Frete e taxa de serviço (0,99) não são descontáveis**, o que preserva o piso do site de hoje:
`total >= frete + taxa de serviço`. (A frase anterior, "o total mínimo é o frete", fica substituída.)

**O que existe hoje (lido no código em 09/12):**

| Onde | Percentual | Valor | Frete | Piso do total |
|---|---|---|---|---|
| Site (`src/lib/checkout.ts`, `calcularTotais`) | `subtotal × valor/100`, **sem teto**: com `valor > 100`, o desconto passa do subtotal | `min(valor, subtotal)`: já tem teto | frete vira 0 | `max(0, subtotal − desconto) + frete + serviço` |
| `public.fn_cotar_pedido` (migration `20261203200004`) | não trata cupom: só cota os itens e devolve o subtotal | idem | idem | não calcula total |
| `fn_cotar_pedido_web` (este plano, seção 2) | ainda não escrita | idem | idem | idem |

**Divergências com a regra:**
1. **Percentual sem teto no site.** O total sai certo, porque o `max(0, …)` corta. Mas o `descontoProdutos` sem teto vai
   para a mensagem do WhatsApp (`Desconto (CODIGO): -R$ …`), que pode mostrar um desconto **maior que o subtotal**. Pela
   regra, o desconto exibido também tem teto.
2. **Taxa de serviço: resolvida (09/12).** O site já tem o piso **frete + taxa de serviço** (0,99 no `cardapio.json`),
   e a regra corrigida o mantém: frete e taxa não são descontáveis. Não é mais divergência; a cotação faz igual ao site.
3. **Sem `CHECK` no `catalogo.cupons`.** O `public.cupons` tem `valor >= 0`. O `catalogo.cupons`
   (`20261203200001_catalogo_base.sql`) não tem nem esse nem `valor <= 100` para o percentual. **Exigido pelo Alfredo
   (09/12):** os `CHECK`s entram **na fatia de cupons, junto com a SEG-02** (não na migration da cotação):
   percentual de 1 a 99 e valor fixo >= 0 (corrigido em 11/12: era "0 a 100"; não existe item grátis), na migration
   200006 como `check (valor >= 0 and (tipo <> 'percentual' or valor between 1 and 99))`,
   com pré-checagem das linhas atuais (hoje 3 cupons: percentual 20, valor 5 e frete 0). Até essa fatia, o teto na
   cotação (`least(…, subtotal)`) cobre um percentual acima de 100.
4. **Mensagem do WhatsApp (card CUP-01, 09/12):** a mensagem nunca pode mostrar desconto maior que o subtotal. O
   conserto do site (teto no `descontoProdutos` exibido) é PR próprio, com teste, pela regra 3; é mudança de regra de
   negócio em `src/lib`, então só com o OK do card.

**Testes (pgTAP e equivalência):**
- percentual de 100 e de 150 (este só no banco local, sem o `CHECK`): o desconto é igual ao subtotal;
- cupom de valor maior que o subtotal: o desconto é igual ao subtotal;
- o total é igual a frete + taxa de serviço, nunca menor (frete e taxa nunca descontados);
- cupom `frete` com subtotal pequeno: frete 0 e o desconto dos itens é 0;
- a mensagem do WhatsApp nunca mostra um desconto maior que o subtotal;
- meio centavo no percentual, igual ao site.

### 2.2 Relógio só do servidor (D12, decisão do Alfredo, 09/12, tarde)

**Regra:** **nenhum campo da requisição escolhe "agora".** Nem corpo, nem query, nem cabeçalho (`Date` inclusive), nem
cookie. Loja aberta ou fechada, validade do agendamento, vigência de preço e validade de cupom são julgadas pelo relógio do
servidor do banco.

**Como fica no desenho:**
- **A `fn_cotar_pedido_web` não tem `p_agora`.** Antes, ele estava na assinatura "só para testes". Um parâmetro que só a
  rota não preenche ainda é um parâmetro que um erro da rota poderia preencher; então ele sai.
- **"Agora" vem de uma função só:** `public.fn_cotacao_agora()` (`select now()`; dona dedicada, `EXECUTE` só para a dona
  da `fn_cotar_pedido_web`, `REVOKE` de `PUBLIC`), no padrão da `limites.janela_atual()` (D10). A `fn_cotar_pedido_web`
  a chama uma vez e passa o valor para a `fn_cotar_pedido` já aplicada, que tem o próprio `p_agora`. **Esse `p_agora`
  só recebe o valor da `fn_cotacao_agora()`**, nunca um valor vindo de fora.
- **Testes (sem relógio da máquina):**
  - no Postgres local, o teste troca o corpo da `fn_cotacao_agora()` por um valor de tabela do próprio teste, como a
    L15 faz com a janela;
  - na homologação e na produção, o pgTAP e a `deriva` conferem que o corpo é o da migration (`md5(prosrc)`), sem relógio
    injetado, como a L17.
- **Na rota (`POST /api/pedido/cotar`):**
  - o esquema de entrada é **estrito**: campo desconhecido dá 400 (`agora`, `p_agora`, `now`, `data_hora` etc.);
  - a rota não repassa nenhum cabeçalho de tempo;
  - o `agora: () => Date` da rota é injeção **do código de teste** (para o `Retry-After`, D10), não da requisição.
- **`p_agendamento` não é "agora":** é o horário que o cliente **pede**. Ele é validado contra o relógio do servidor (no
  passado, fora das faixas ou além da antecedência máxima dá `AGENDAMENTO_INVALIDO`).

**Testes a escrever antes do código:**
- pgTAP:
  - a assinatura da `fn_cotar_pedido_web` não tem parâmetro de tempo além do `p_agendamento`;
  - com o relógio local parado às 23:59, `LOJA_FECHADA` muda conforme o relógio do teste, e não conforme o `p_agendamento`;
  - na homologação, o `md5(prosrc)` da `fn_cotacao_agora()` é igual ao da migration;
- unitário da rota:
  - corpo com `agora` ou `p_agora` dá 400;
  - um cabeçalho `Date` adulterado não muda a cotação (a chamada ao banco é igual com e sem ele).

### 2.3 Cupom parametrizável por loja (D13; **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**)

**Regras de cupom do Alfredo** (especificação de 09/12; **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**):
- **três categorias de cupom** (nomes de 09/12, noite):
  - **Pizza:** percentual sobre o valor das pizzas. Se vale sobre todas as pizzas do pedido ou sobre uma só é a
    pergunta 1 (seção 11.1). A **10ª pizza grátis** do fidelidade **não é cupom**: é o card FID-01;
  - **Bebida** (era "Refrigerante"; 10/12, madrugada): só desconto no valor do item, sem item grátis; vale para
    `categoria_produto = 'bebida'`, que hoje só tem refrigerantes (seção 2.4 b, com o gate);
  - **Delivery:** frete grátis ou desconto fixo **só no frete**. O desconto **nunca passa do frete**: regra do Alfredo,
    que não depende da pizzaria;
- **um cupom por pedido**;
- **o desconto incide só no valor da categoria do cupom** (a soma das linhas daquela categoria), nunca no resto do pedido;
- **frete e taxa de serviço (0,99) nunca são descontados** por cupom de categoria de produto;
- **a taxa de 0,99 e qualquer taxa de pagamento nunca são descontadas, por nenhum cupom**, Delivery incluído. Se o 0,99
  é chamado de taxa de serviço ou de taxa de pagamento não muda a regra (nota da antiga pergunta 4);
- **o cupom Delivery abate só o frete**;
- **teto (D11):** o desconto nunca passa do valor sobre o qual incide. É o subtotal da categoria, no cupom de categoria,
  e o frete, no Delivery. O piso do total continua frete + taxa de serviço, menos o frete abatido pelo Delivery.

**Texto do Alfredo (**decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**):** cupons **parametrizáveis por loja**, com:
- restrição por categoria;
- valor mínimo de pedido;
- checagem de ativo.

**O que entra na cotação (`fn_cotar_pedido_web`):**

| Campo | Hoje em `catalogo.cupons` | Uso na cotação |
|---|---|---|
| `loja_id` | existe | o cupom só vale na loja da cotação (`CP-MATRIZ`) |
| `categoria` | **não existe** | escolhe o valor sobre o qual o desconto incide (categoria de produto) ou o frete (Delivery) |
| `tipo` | existe (`percentual`, `valor`, `frete`) | como calcula. Pizza: `percentual`. Delivery: `frete` (frete grátis) ou `valor` (desconto fixo, com teto no frete). Bebida: `percentual` ou `valor`, sem item grátis (seção 2.4 b) |
| `valor` | existe | percentual ou valor fixo, com os `CHECK`s da D11 |
| `pedido_minimo` | **não existe** | abaixo dele, `CUPOM_PEDIDO_MINIMO`, com mensagem própria (decisão de 10/12; seção 2.4 d) |
| `ativo` | existe | inativo dá `CUPOM_INVALIDO` |
| `validade` (`valido_ate`) | **não existe**; hoje há `vigente_de` (coluna da staging); **obrigatória** (decisão do produto, 10/12) | fora da validade, `CUPOM_INVALIDO`, julgado pelo relógio do servidor (seção 2.2) |

- As colunas novas (`categoria`, `pedido_minimo` e a validade `valido_ate`, obrigatória desde 10/12) entram por migration **na fatia de
  cupons, junto com a SEG-02 e os `CHECK`s da D11**, não na migration 200006.
- Tudo o que muda o resultado entra na `versao_dados` (seção 2).

**Fora do ARQ-07: limite de uso (total ou por cliente).**
- A cotação é **sem memória**: só lê, não grava (`stable`; o pgTAP compara as tabelas antes e depois). Ela **não consome
  cupom**. Então ela não pode contar usos.
- **Dependências:**
  - o limite de uso depende do **modelo de pedidos** (um pedido confirmado é o que consome o cupom) e do **ADM-CUPONS**
    (onde o dono configura o limite);
  - o **limite por cliente** depende também da **identificação do cliente** e da **LGPD**: que dado identifica, com que
    base legal e por quanto tempo fica guardado;
  - **CPF não entra no modelo** (decisão do Alfredo, 09/12, noite): é dado pessoal e exigiria uma decisão de LGPD própria.
- Nada disso entra na migration 200006 nem na rota da cotação.

**Multi-tenant:** é **só** o `loja_id` que as tabelas já usam. A tese SaaS continua **hipótese** (ADR-071 do cofre),
sem decisão; este plano não cria nada para ela.

**Paridade com o site (8.2):** o site de hoje não tem categoria nem pedido mínimo de cupom. A cotação com a
especificação acima **diverge de propósito** do site atual. Essa divergência entra na paridade como P-CUP-4, quando a
especificação for confirmada, e a troca do site é decisão do Alfredo, com ADR e teste (regra de negócio em `src/lib`).

**Por que no banco, e não na rota:** é a decisão do ADR-042 (a autoridade do preço é do PostgreSQL), e a tradução e a soma ficam na
mesma transação de leitura. Quando o cardápio todo vier do `catalogo` (seção 5), o app passa a mandar os códigos canônicos, e o passo
2 vira identidade. Ele sai por migration, com ADR.

**Alternativa recusada:** a rota traduzir os ids lendo o `mapeamento_legado` com a chave secreta e chamar a `fn_cotar_pedido`. Seriam
duas idas ao banco, a regra do frete e do cupom em TypeScript (contra o ADR-042) e mais superfície para a chave secreta.

### 2.4 Regras de cupom (**decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**)

**O que são estas regras:**
- o Alfredo as declarou em 10/12, de madrugada, e as confirmou como **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)** em 10/12, de manhã;
- valem para o desenho e os testes da fatia de cupons;
- **nenhuma migration** entra neste PR: a fatia de cupons vem em PR próprio, com a SEG-02.

**Padrão fixo (leitura do Claude Code; o Alfredo corrige se estiver errada):**
- as **regras** ficam fixas no sistema, na função e nos `CHECK`s: uma pizza só, a de maior valor; sem item grátis;
  combos fora; um cupom por pedido; taxa intocável; `CHECK` de 1 a 99 nos cupons de produto;
- os **números** são campos do cupom, editáveis pelo dono no painel: validade, pedido mínimo e valor;
- **30 dias, R$ 30,00 e 50 usos** são **sugestões iniciais do painel** (ADM-CUPONS), nunca constantes.

**Regras próprias do Alfredo** (não dependem da pizzaria): o teto do Delivery no frete e a taxa de 0,99 intocável
(seção 2.5).

**(a) Pizza: percentual sobre UMA só pizza do pedido, a de maior valor.**
- **"Valor" (proposta):** o preço de **uma unidade** daquela linha de pizza avulsa, como a cotação já calcula:
  - o maior preço entre os sabores (ADR-044);
  - mais a borda e os adicionais **da mesma linha**.
  - É o que o cliente paga por aquela pizza.
- **Empate:** com duas linhas de mesmo valor, o desconto é o mesmo. A cotação escolhe a **primeira linha na ordem da
  requisição**, só para dizer em qual linha o desconto aparece.
- **Quantidade maior que 1:** o desconto vale para **uma unidade**, nunca para a linha inteira.
- **Meio a meio:** uma pizza de dois sabores é **uma pizza**. O valor dela é o da linha, pela regra do maior sabor.
- **Teto:** o desconto **nunca passa do preço dessa unidade**. Com o `CHECK` proposto em (b), ele é sempre menor.
- **Pizza dentro de combo não conta** (regra e).

**(b) Bebida (era "Refrigerante"): só desconto no valor do item, sem item grátis.**
- O desconto incide no valor das bebidas do pedido (soma das linhas de `categoria_produto = 'bebida'` fora de combo). Não
  existe "bebida grátis".
- **Decisão do Alfredo (10/12, madrugada; proposta do planejamento, confirmada por ele):**
  - **sem migration no `catalogo`.** A categoria do cupom é `bebida`, igual à `categoria_produto` (valores permitidos
    pelo `CHECK` da `20261203200001_catalogo_base.sql`: `pizza`, `borda`, `bebida`, `adicional` e `combo`), com rótulo
    **"Bebida"** no painel;
  - substitui a decisão de 10/12, manhã ("só `categoria_produto = 'refrigerante'`"), que estava bloqueada porque esse
    valor não existe.
- **Hoje `bebida` equivale a refrigerante:**
  - **export da produção de 06/12** (`produtos_rows.sql`, só esse arquivo, SHA-256 conferido com o ADR-062 do cofre;
    `public.produtos`, só cadastro): 23 produtos, **12 bebidas, todas refrigerantes**, nas categorias `c-lata` (3),
    `c-15` (4) e `c-2l` (5):
    - Coca-Cola 350 ml, Coca-Cola 600 ml, Coca-Cola Zero 600 ml;
    - Coca-Cola 1,5 L, Coca-Cola Zero 1,5 L, Guaraná Antarctica 1,5 L, Guaraná Coroa 1,5 L;
    - Coca-Cola 2 L, Coca-Cola Zero 2 L, Guaraná Antarctica 2 L, Guaraná Coroa / UAI 2 L, Coca-Cola 2,5 L;
  - **staging de 02/12** (`07_produtos.csv`): as mesmas 12 `bebida`, todas refrigerantes. Não há suco nem água.
- **Gate (antes de qualquer bebida que não seja refrigerante):** antes de cadastrar qualquer bebida que não seja
  refrigerante (suco, água, cerveja…), **ou** de haver tela de produtos no painel, **desenhar e aplicar um marcador
  próprio de refrigerante por migration nova** (valor novo no `CHECK`, outra coluna ou outro desenho, por ADR). Sem
  isso, o cupom "Bebida" passaria a dar desconto também nessas bebidas. **Proposta, para a revisão do ChatGPT:** um teste da
  fatia de cupons trava a lista de bebidas da seed, e uma bebida nova reprova até o gate ser cumprido.
- **`CHECK` de 1 a 99 nos cupons de produto (Pizza e Bebida):** decisão do produto (10/12, manhã; antes era
  proposta).
  - Gratuidade total da pizza é do **FID-01**.
  - Frete grátis é o tipo `frete` do **Delivery**.
  - Nenhum cupom de produto zera um item.
  - O `CHECK` vale para todo cupom percentual (Pizza e Bebida; o Delivery não tem percentual): de 1 a 99. O "0 a 100"
    que aparecia na D11 e no adendo do SEG-02 foi corrigido em 11/12 (Alfredo: não existe item grátis).

**(c) Validade.**
- O cupom tem **data de expiração** (proposta: coluna `valido_ate`, obrigatória).
- A cotação julga a data pelo relógio do servidor (D12). Expirado dá `CUPOM_INVALIDO`.
- **"30 dias", "50 usos" e "R$ 30,00"** são **valores sugeridos pelo painel** na criação do cupom (ADM-CUPONS). **Não são
  constantes** no schema nem na função: nenhum `default` nem número fixo no SQL.

**(d) Pedido mínimo.**
- É um campo do cupom (`pedido_minimo`).
- **Base:** o **subtotal de produtos**, sem frete, sem taxa e **antes do desconto**. É a soma de todas as linhas de
  produto, combos incluídos (combo é produto, mesmo sem receber desconto).
- **Abaixo do mínimo (decisão do Alfredo, 10/12, manhã; para revisão do ChatGPT):** uma **mensagem própria** é aceita.
  Proposta: o código `CUPOM_PEDIDO_MINIMO` (422), separado do `PEDIDO_MINIMO` da loja, com texto fixo e o valor mínimo
  do cupom.
- Revelar esse motivo não abre enumeração: o código do cupom já precisa existir para chegar aqui, e o limitador (seção
  3.1) cobre tentativa em massa. Inexistente, inativo, vencido e sem item elegível continuam no mesmo `CUPOM_INVALIDO`.

**(e) Combos: o cupom não vale para combos nem para itens dentro de combos.**
- **Como o app identifica um combo hoje:**
  - a linha do carrinho (`LinhaCarrinho`) traz `productId` e `art`;
  - os combos são os produtos `combo-1`, `combo-2` e `combo-3`, com `art: "combo"` e a categoria "Combos" no
    `cardapio.json`;
  - a pizza e o refrigerante de um combo **não são linhas próprias**: são escolhas (`choices`) da linha do combo.
- **Na função web:**
  - a função **não confia no `art` do cliente**: traduz o `productId` (`mapeamento_legado`, seção 2) e usa o
    `catalogo.produtos.categoria_produto = 'combo'`, que a `fn_cotar_pedido` já usa para o preço fechado;
  - linha de combo **fica fora da base** de qualquer cupom de produto;
  - as escolhas dentro dela nunca viram linha de pizza ou de refrigerante.
- **Cupom sem item elegível (decisão do Alfredo, 10/12, manhã; para revisão do ChatGPT):** um pedido com cupom de Pizza
  ou de Bebida e nenhuma linha elegível dá `CUPOM_INVALIDO`, com **mensagem fixa**. **Nunca** há desconto zero
  silencioso. Vale também para o Delivery na retirada.
- **Testes:**
  - pgTAP: só combo + cupom Pizza dá `CUPOM_INVALIDO`;
  - pgTAP: combo + pizza avulsa: o desconto vai só na pizza avulsa, mesmo se o combo custar mais;
  - pgTAP: combo + refrigerante avulso: o desconto vai só no refrigerante avulso;
  - E2E na homologação: um caso por regra.
- **Paridade (8.2):**
  - o site de hoje aplica o percentual sobre o subtotal inteiro, combos incluídos;
  - a diferença entra na lista fechada como **P-CUP-5 (combos fora da base)**, junto com a P-CUP-4 (categoria e pizza
    de maior valor);
  - as duas só entram quando as regras forem confirmadas. Até lá, a paridade compara o site com a cotação **sem cupom
    de categoria**.

**(f) FORA do ARQ-07.**
- **Limite total de usos:**
  - os pedidos saem pelo WhatsApp, e o sistema **não registra pedido confirmado**. Então não há o que contar;
  - o contador e a **concorrência no último uso** (dois pedidos disputando o 50º uso) dependem do **modelo de pedidos**.
- **Limite de 1 uso por cliente:**
  - o Alfredo propôs ID interno + Conta Google + telefone;
  - isso exige **contas de cliente**, **login Google**, **telefone verificado** e **base legal de LGPD**;
  - e ainda pode ser contornado com outro número ou outra conta.
- Os dois ficam como **dependência do modelo de pedidos e do FID-01 / identidade do cliente**.
- **CPF fora do modelo.**
- A cotação continua **sem memória** (seção 2.3).

**(g) Carga de staging × migration 200006 (11/12; achado de ~05h, resolvido pela opção 1, decisão [A] do Alfredo às ~06h30).**

- **O problema:** a `supabase/carga/carga_staging.sql` (linha 295) faz `insert ... on conflict (loja_id, codigo) do update`
  em `catalogo.cupons` sem `categoria`, `pedido_minimo` e `valido_ate`. Com a 200006 aplicada antes da carga, o insert e o
  update falham no `cupons_campos_obrigatorios_check`: o `NOT VALID` só poupa as linhas que já existiam; toda linha nova
  ou alterada é conferida.
- **O `CHECK` da 200006 não depende de `ativo`:** `cupons_campos_obrigatorios_check` exige os três campos em toda linha
  nova ou alterada, ativa ou não. O `cupons_valor_check` (percentual de 1 a 99, valor >= 0) é validado já na aplicação,
  com a pré-checagem.
- **Export da produção de 06/12** (`cupons_rows.sql`, 396 B, SHA-256 `ddf4cd18…524f` igual ao do ADR-062 do cofre; lido
  por contagem, **sem imprimir códigos**): `public.cupons` com as colunas `codigo, posicao, tipo, valor, rotulo, ativo,
  loja_id`.
  - **3 cupons:** 1 `percentual`, 1 `valor`, 1 `frete`;
  - **3 ativos**, 0 inativos;
  - **nenhum tem data:** a tabela não tem coluna de vigência nem de validade (0 com data, 3 sem);
  - os 3 passam no `cupons_valor_check` (o percentual está entre 1 e 99; os valores são >= 0).
- **Opções:**
  1. **(recomendada; é também a proposta do Alfredo para a auditoria)** o `CHECK` exige `categoria`, `pedido_minimo` e
     `valido_ate` **só para cupom ativo** (`check (not ativo or (categoria is not null and pedido_minimo is not null and
     valido_ate is not null))`), e a carga grava os cupons existentes **como inativos** (`ativo = false` fixo na carga, e o
     `on conflict` nunca reativa) até o Alfredo classificá-los no painel (ADM-CUPONS). Por quê: o `CHECK` pode nascer
     validado (sem `NOT VALID` nem migration de `VALIDATE` depois); a carga não inventa regra de produto; um cupom sem
     regra nunca fica ativo; reativar exige preencher os três campos no mesmo `update`. Custo: muda a 200006 e a carga
     (com pgTAP: ativo sem os campos falha, inativo sem os campos passa, reativar sem os campos falha, a carga não
     reativa) e, depois da troca, os 3 cupons de hoje deixam de valer na cotação até a classificação. Não muda o site no
     ar, que lê `public.cupons`.
  2. **staging com os três campos:** o Alfredo classifica os 3 cupons antes da carga (categoria, mínimo, validade) e a
     staging leva as colunas. Fecha o problema na origem, mas a carga passa a depender de uma decisão de produto por
     cupom, e o `CHECK` continua `NOT VALID` até uma migration de `VALIDATE`.
  3. **carga não atualiza cupom existente e a 200006 roda depois da carga:** as linhas carregadas ficam poupadas pelo
     `NOT VALID` e a cotação as trata como `CUPOM_INVALIDO`. Frágil: uma segunda carga (ou uma correção pelo `on conflict`)
     falha, e a ordem migration × carga vira regra escondida.
  4. **cupons fora da carga:** o Alfredo cria os cupons no painel depois. Simples, mas perde o histórico da staging e
     depende do ADM-CUPONS pronto.
- **Recomendação do Claude Code:** opção 1.
- **Decisão do Alfredo (11/12, ~06h30, [A]): opção 1, implementada no #100.** O texto acima ("o problema", "o `CHECK` não
  depende de `ativo`") descreve a 200006 **antes** da decisão. Como ficou:
  - **`CHECK`:** `cupons_campos_obrigatorios_check check (not ativo or (categoria is not null and pedido_minimo is not null
    and valido_ate is not null))`, criado **validado**. Não há `NOT VALID` nem migration de `VALIDATE` depois: a
    classificação de cada cupom é um `update` comum (os três campos + `ativo = true` juntos), conferido pelo `CHECK` na hora.
  - **Linhas que já existem:** a 200006, depois de criar as colunas e antes do `CHECK`, faz `update ... set ativo = false`
    nos cupons ativos sem os três campos e avisa (`raise notice`) quantos e quais ids, nunca o código. Na homologação, são os
    3 cupons da carga de 04/12. O site no ar lê `public.cupons` e não muda.
  - **Carga:** o trecho entre `[cupons:inicio]` e `[cupons:fim]` grava `ativo = false` fixo e o `on conflict` não mexe em
    `ativo`, `categoria`, `pedido_minimo` nem `valido_ate`: uma segunda carga não ativa nada nem desfaz a classificação. Se a
    staging mudar tipo ou valor de um cupom já classificado para algo que os `CHECK`s recusam, a carga para inteira.
  - **Nada fica "ativo e inutilizável":** não existe linha ativa sem os três campos (o `CHECK` validado vale para todas), e a
    cotação recusa inativo e sem campos com o mesmo `CUPOM_INVALIDO`.
  - **Testes** (`scripts/banco-local/testar-arq07-fatia-a.sh` e `supabase/tests/arq07_fatia_a_test.sql`): ativo sem os
    campos recusado ao inserir, ao atualizar (apagar validade, categoria ou mínimo) e ao ativar (sem nenhum ou com só dois);
    inativo sem os campos aceito ao inserir e ao alterar; classificar e ativar no mesmo `update` aceito; `CHECK` validado e
    com `NOT ativo` no texto; nenhuma linha ativa sem os campos; a 200006 sobre dois cupons antigos sintéticos (um ativo, um
    inativo) desativa o ativo, avisa só o id e não deixa reativar sem os campos; o trecho da carga, executado como está,
    grava inativo, não ativa na segunda carga e não desfaz a classificação; a cotação dá `CUPOM_INVALIDO` para inativo (com
    e sem os campos) e, sem o `CHECK` (só no banco local), para ativo sem os campos. `fase1_carga_test.sql` ganhou "0 cupons
    ativos depois da carga" (roda no `rodar-etapa4.sh`, com a staging real; **não** rodado nesta revisão).
  - **Custo aceito:** até a classificação no painel, nenhum cupom vale na cotação (`CUPOM_INVALIDO`); o ADM-CUPONS passa a
    ser pré-requisito para ter cupom na cotação.
  - **Gate antes de ligar a cotação (pedido do Alfredo, 11/12 ~09h):**
    - usar a **lista e a quantidade efetivamente reconciliadas no alvo** (homologação ou produção), lidas no momento, sem
      presumir 3;
    - **cada** cupom classificado e ativo com os três campos (categoria, pedido mínimo, validade) **ou** explicitamente
      inativo;
    - **nenhum** cupom ativo sem os campos (a constraint garante; a conferência confirma por `count(*)`);
    - testar a cotação com os **dados reais da homologação**, depois da classificação.
    - **códigos novos** ao classificar (decisão do Alfredo, 11/12 ~11h40): os códigos atuais já são públicos (site
      publicado e janela pública do repositório em 11/12, ADR-081); nenhum código atual é reaproveitado.

### 2.5 Taxa de R$ 0,99 (regra de produto, decisão do Alfredo, 10/12)

**Regra de produto (decisão do Alfredo, 10/12, manhã):**
- a taxa é de **R$ 0,99 por pedido** (base e valor confirmados pelo Alfredo em 10/12, à tarde; "R$ 0,90 por pizza" fica
  descartado);
- ela é **cobrada do cliente final no checkout**;
- **não há mensalidade** ao lojista;
- ela aparece **em linha separada** na cotação, no comprovante e no resumo do WhatsApp;
- é **intocável**: nunca entra na base de desconto.

**Sem acordo escrito nem tratamento contábil definido nesta etapa** (decisão do Alfredo). Este plano não dá orientação
jurídica nem fiscal.

**GATE DA COBRANÇA REAL (10/12, parecer do ChatGPT aceito pelo Alfredo):** a taxa de R$ 0,99 **não é cobrada de cliente real**
antes de haver (1) **confirmação da pizzaria** registrada e (2) **tratamento contábil** definido para ela. O gate **não bloqueia o
desenvolvimento**: a cotação, os testes e a homologação seguem com a taxa como está. Ele entra nos critérios da PROD-01 (seção 10)
como item a conferir antes da primeira cobrança real.

**No desenho:**
- a cotação **continua devolvendo a taxa como componente separado**, e a conta do cupom **não muda**;
- o futuro **modelo de pedidos** guarda a taxa em **linha própria**;
- o pagamento pela **InfinitePay** cai na conta da pizzaria **sem divisão**, e o **repasse fica fora do app** (HOST-01
  §1.1);
- **SaaS multi-tenant continua hipótese** (ADR-071). O código usa o `loja_id` como hoje.

## 3. Onde o app chama (só no servidor)

| Peça | Arquivo (novo) | Regra |
|---|---|---|
| Cliente com a chave secreta | `src/lib/servidor/supabaseSecreto.ts` | `import 'server-only'`; **único** arquivo que lê `SUPABASE_SECRET_KEY`; exporta só `cotarPedido(entrada)`, que chama o RPC `fn_cotar_pedido_web`, que não tem parâmetro de tempo (D12, seção 2.2); sem sessão, sem cookie, `cache: 'no-store'` |
| Rota | `src/app/api/pedido/cotacao/route.ts` | `POST`; **primeiro o limitador** (seção 3.1, modo `ip`, ou 3.1.1, modo `sem_ip`, mais o limite global); depois valida o corpo como na seção 5 do `arq-07-plano.md` (32 KB lidos com limite, esquema estrito, inteiros finitos, preço, total ou taxa no corpo → 400); chama `cotarPedido`; responde 200 (`ok: true`), 422 (`ok: false` + código de negócio), 429 (limite), e para as falhas, **só** pela tabela de classificação da seção 4.1 (503 só para indisponibilidade transitória comprovada; o resto é 500 que bloqueia), sem vazar a mensagem do banco |
| Limitador | seções 3.1 e 3.1.1 | 30 cotações por minuto por IP (modo `ip`, só com cabeçalho aprovado no teste de falsificação) ou por sessão (modo `sem_ip`), mais o limite global; contador atômico no Postgres em função e tabela **separadas** da cotação, chamado **antes** da cotação |
| Chave liga/desliga | `src/lib/servidor/flags.ts` | lê `COTACAO_MODO` e `CARDAPIO_FONTE` (seção 6), **sem** `NEXT_PUBLIC_` |

- **Travas no código:**
  - um teste falha se algum arquivo fora de `src/lib/servidor/` citar `SUPABASE_SECRET_KEY` ou `service_role`;
  - outro procura o **prefixo e o valor** da chave em `.next/static/**` depois do `build` e falha se achar.
- **Logs** só com o código de recusa, a quantidade de itens, o `total_centavos`, a duração e o modo da flag. Sem nome, telefone,
  endereço nem cupom digitado.

### 3.1 Limite de requisições pelo IP da plataforma

*(Revisão de 07/12: o plano da Vercel do projeto é **Hobby**, sem regra de limite no firewall, e a hospedagem pode sair da Vercel
(HOST-01). O contador no Postgres passa a ser o **caminho principal**, e o cabeçalho do IP passa a ser configurável por hospedagem.)*

- **De onde vem o IP: um cabeçalho fixado por hospedagem, nunca escolhido pelo pedido.**
  - Variável do servidor `IP_CABECALHO_CONFIAVEL` (sem `NEXT_PUBLIC_`), com valor de uma **lista fechada no código**, uma entrada
    por hospedagem documentada. Valor fora da lista ou ausente = a rota **recusa** (500 `COTACAO_BLOQUEADA`, log de alerta).
  - **Vercel:** `x-vercel-forwarded-for` (documentação `docs/headers/request-headers`, conferida em 06/12). A Vercel sobrescreve o
    `x-forwarded-for` e não repassa IPs externos; o `x-vercel-forwarded-for` continua confiável mesmo com um proxy na frente.
    **Mesmo documentado, só entra na lista depois do teste de falsificação** numa prévia da Vercel (decisão do Alfredo,
    07/12). O roteiro é o mesmo do teste 1 da HOST-01, seção 6.4.
  - **Outra hospedagem (HOST-01):** o cabeçalho que a documentação **dela** garante ser escrito pela plataforma:
    - **Cloudflare (Workers), candidata desde 08/12 (HOST-01):** `CF-Connecting-IP`, documentado como escrito pela
      Cloudflare na borda. **Candidato, não aprovado:** só entra na lista depois do teste de falsificação no experimento da
      HOST-01 (seção 6). O teste inclui pedido com `CF-Connecting-IP`, `X-Forwarded-For` e `True-Client-IP` forjados pelo
      cliente, de duas redes e com IPv6. O experimento também confere se o **plano gratuito tem regra de limite de
      requisições** no WAF e com que limites (quantas regras, período, chave de contagem). Se tiver, ela entra como camada
      **extra**; o contador no Postgres continua sendo o caminho principal;
    - **Fly.io:** `Fly-Client-IP`, documentado, mas vira o IP do proxy se houver outro na frente;
    - **Netlify:** **descartada como hospedagem** (08/12, HOST-01). Não entra na lista.
    
    **Regra (decisão do Alfredo, 07/12): nenhum cabeçalho de IP é usado antes de passar num teste de falsificação.** Cada
    um entra na lista fechada só depois de dois passos:
    - conferido na documentação oficial;
    - aprovado num **teste de falsificação** na prévia daquela hospedagem. O cabeçalho forjado pelo cliente não pode mudar o
      valor, testado de duas redes e com IPv6 se houver. O roteiro está na HOST-01, seção 6.4, teste 6 (Cloudflare, desde 08/12).

    A entrada da lista guarda a data e o PR do teste. Sem teste aprovado, a hospedagem usa o **limitador sem IP**
    (seção 3.1.1).
  - **Cabeçalho configurado faltando no pedido = recusa** (500 bloqueante, log de alerta). Nunca cai em `x-forwarded-for`,
    `x-real-ip` ou outro cabeçalho que o cliente controla.
  - Do valor, vale o **primeiro** endereço da lista, validado como IPv4 ou IPv6. Inválido = recusa. IPv6 é agrupado por `/64`,
    para um cliente não trocar de balde a cada endereço.
  - **Fora da hospedagem** (dev e E2E locais), um IP fixo de teste vindo da configuração do servidor, nunca de um cabeçalho do
    pedido.
- **Caminho principal: contador atômico no Postgres, em função e tabela SEPARADAS da cotação.**
  - **Por que separado:** a `fn_cotar_pedido_web` continua `stable` e **somente leitura** (seção 2, o pgTAP prova que nada muda). A
    escrita do contador fica em outro objeto, com outro dono e outra permissão.
  - **Migration própria** (depois da 200006, número no PR; entra na lista fechada de migrations do #78). Cria:
    - **tabela `limites.cotacao_janela`**, num schema `limites` não exposto pela API, com as colunas `chave bytea` (HMAC com prefixo do tipo de balde: `ip:`, `sessao:`, `sem_sessao`, `global`; seção 3.1.1),
      `janela timestamptz` (início do minuto) e `n integer`. Chave primária `(chave, janela)`. RLS ligada, sem política para
      `anon` e `authenticated`;
    - **função `public.fn_limite_cotacao(p_chave bytea, p_tipo text) returns jsonb`** (D9, 09/12: o limite de cada tipo é constante versionada dentro da função; a rota manda só o tipo), `volatile`, `security definer`, com `search_path =
      pg_catalog, limites, pg_temp` (`pg_temp` por último) e dono dedicado `fn_limite_cotacao_dono` (`NOLOGIN NOBYPASSRLS`, no
      padrão ADR-060). `EXECUTE` só para a `service_role`, com o `REVOKE` na mesma transação;
    - a função faz **uma única instrução**: `insert … values (p_chave, limites.janela_atual(), 1) on conflict (chave,
      janela) do update set n = cotacao_janela.n + 1 returning n`. Sem "ler e depois escrever", então não há corrida. Ela devolve
      `{ permitido: n <= limite do tipo, n, reinicia_em }`;
    - **`limites.janela_atual()` (D10, 09/12):** `stable`, **sem** `security definer`, `set search_path = pg_catalog, pg_temp`, corpo único
      `select date_trunc('minute', now())`, dona `limites_dono`, `EXECUTE` só para `fn_limite_cotacao_dono` (`REVOKE` de `PUBLIC`). É a **única** fonte da janela: a função e as políticas da
      seção 3.1.3 a usam, e ninguém mais escreve `date_trunc('minute', now())`. Os testes do Postgres local trocam o corpo
      por um relógio controlado (seção 3.1.3, L15); na homologação e na produção, o pgTAP e a `deriva` conferem que o corpo
      é exatamente o da migration (L17).
  - **IP só como hash:** HMAC-SHA-256 do endereço com um segredo do servidor (`LIMITE_IP_SEGREDO`, Sensitive, por ambiente), feito
    na rota. O banco nunca recebe o IP (LGPD).
  - **Limpeza a cada chamada, com limite de tempo, sem depender de `pg_cron`** (D7, 07/12):
    - depois do `insert … on conflict`, a própria `fn_limite_cotacao` apaga **no máximo 50** janelas com mais de 10
      minutos:
      ```
      delete from limites.cotacao_janela where ctid in (
        select ctid from limites.cotacao_janela
         where janela < limites.janela_atual() - interval '10 minutes'
         limit 50 for update skip locked)
      ```
      O `skip locked` faz duas chamadas simultâneas nunca esperarem uma pela outra;
    - **limite de tempo:** a função é criada com `set statement_timeout = '300ms'` e `set lock_timeout = '50ms'`. Estourar
      o tempo é uma falha **passageira** do limitador (503 `LIMITE_INDISPONIVEL`, seção 3.1.4): não bloqueia o pedido e
      não chama a cotação;
    - o índice em `janela` mantém a busca da limpeza barata;
    - **por que a tabela não cresce sem limite:** cada chamada cria no máximo **2** linhas (o balde do cliente e, no
      máximo, a do global de um minuto novo) e apaga até **50** velhas. A remoção supera a criação mesmo com tráfego de
      baldes todos diferentes;
    - um `pg_cron` diário (`fn_limpar_limite_cotacao`) é **opcional**, uma camada extra se o plano tiver. Nada depende
      dele.
  - **Ordem na rota:** limite **antes** de ler o corpo e antes da `fn_cotar_pedido_web`.
  - **Estourou (D7, aprovada em 07/12): o limitador NUNCA impede o pedido.**
    - A rota responde 429 com `Retry-After` e `{ ok: false, motivo: "LIMITE" }`, **sem chamar a cotação**. Assim, o
      banco fica protegido da cotação, que é a parte cara.
    - A tela trata o 429 como **aviso**, em qualquer modo (`sombra`, `aviso` ou `obrigatoria`):
      - mostra o total do TypeScript marcado como **"Estimativa"**;
      - a mensagem do WhatsApp diz "valor estimado — a loja confirma o total", o mesmo texto do D2 (seção 4);
      - o botão de envio continua ativo. Quem confirma o total é uma pessoa, no WhatsApp.
  - **Falha do próprio limitador (decidido em 08/12; a tabela completa está na seção 3.1.4):**
    - **passageira** (tempo, conexão, gateway, servidor reiniciando, lista fechada): a rota responde **503** com
      `{ ok: false, motivo: "LIMITE_INDISPONIVEL" }` e `Retry-After`, registra no log com a classe, **não** chama a
      cotação, e a tela mostra a mesma "Estimativa" do estouro, com o envio liberado;
    - **configuração, permissão ou esquema** (função ausente, `EXECUTE` negado, `p_tipo` fora da lista, `LIMITE_MODO`
      inválido, chave ausente ou recusada) e **qualquer erro não listado**: **500 `COTACAO_BLOQUEADA`**, que **bloqueia** o
      envio, com log de alerta. O WhatsApp não sai com itens nem total (como na tabela 4.1). Esconder um erro de
      configuração atrás da "Estimativa" o deixaria passar despercebido.
    - **O 429 é só para o estouro.** Nunca para falha.
    - A cotação nunca roda sem passar pelo limitador.
  - **No caminho do limitador, bloqueiam:** os erros de dados e de preço (422 e tabela 4.1) e o erro de configuração,
    permissão ou esquema do próprio limitador (500). O **estouro** (429) e a **falha passageira** (503) nunca bloqueiam.
  - **A D2 NÃO muda (confirmado pelo Alfredo em 07/12, noite).** A frase "bloqueio rígido só para erro de dados e de
    preço" fala **só do limitador**. Na cotação, erro de **configuração, schema, permissão ou desconhecido** (500)
    **continua BLOQUEANDO o envio**, como na tabela 4.1. O aviso com "Estimativa" vale para três casos: o estouro do
    limitador (429), a falha passageira do limitador (503 `LIMITE_INDISPONIVEL`) e a indisponibilidade transitória
    comprovada da cotação (503 `COTACAO_INDISPONIVEL`, tabela 4.1, com a diferença do modo `obrigatoria` descrita lá).
- **Regra de firewall da plataforma:** é camada **extra e opcional**, quando a hospedagem oferecer. Não substitui o contador.

#### 3.1.3 Contrato de acesso do limitador (08/12, pedido do Alfredo)

Fecha quem é dono de quê, quem pode o quê e como se prova. Vale para a migration do limitador (PR 3 da seção 12). **Nada
aqui foi aplicado**: é o contrato que a migration e o pgTAP têm de cumprir.

**Duas roles dedicadas, separadas** (padrão ADR-060; o vínculo de administração é o mesmo aceito na `vw_bairros_web_dono`):
| Role | Atributos | Dono de | Para quê |
|---|---|---|---|
| `limites_dono` | `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION`, sem membros além do vínculo ADR-060 | `limites.cotacao_janela` | só ser dona; nunca executa nada |
| `fn_limite_cotacao_dono` | os mesmos | `public.fn_limite_cotacao` | identidade da função `SECURITY DEFINER` |

- **Por que duas:** se a dona da tabela fosse a mesma role da função, a função passaria por cima da RLS como dona (sem
  `FORCE`) e teria todos os privilégios implícitos de dono (`TRUNCATE`, `ALTER`, `DROP`). Separadas, tudo o que a função
  pode fazer está escrito em `GRANT` e em política, e é testável.
- **Schema `limites`:** dono `postgres` (a mesma dona dos outros schemas do projeto). **Não** entra nos esquemas expostos
  pela API (Settings → API). `REVOKE ALL ON SCHEMA limites FROM PUBLIC, anon, authenticated, service_role`;
  `GRANT USAGE ON SCHEMA limites TO fn_limite_cotacao_dono`. Ninguém tem `CREATE` nele, além da dona do schema.
- **Troca de dono:** o Postgres exige que a nova dona tenha `CREATE` no schema do objeto. A migration dá `CREATE` **só
  durante a transação** (`GRANT CREATE ON SCHEMA limites TO limites_dono` → `ALTER TABLE … OWNER TO limites_dono` →
  `REVOKE CREATE …`; o mesmo para `fn_limite_cotacao_dono` no `public`) e o pgTAP prova que, no fim, nenhuma das duas
  tem `CREATE` em schema nenhum.

**Tabela `limites.cotacao_janela`:**
- `ALTER TABLE … ENABLE ROW LEVEL SECURITY` **e `FORCE ROW LEVEL SECURITY`** (a dona também passa pela RLS);
- `REVOKE ALL ON TABLE … FROM PUBLIC, anon, authenticated, service_role`, na mesma transação, **depois** de criar, para
  neutralizar privilégio padrão (`pg_default_acl`) que o projeto tenha para objetos novos;
- `GRANT SELECT, INSERT, DELETE ON TABLE … TO fn_limite_cotacao_dono` e **`GRANT UPDATE (n)`** (só a coluna do contador).
  Sem `TRUNCATE`, `REFERENCES` nem `TRIGGER`. O `SELECT` é exigido pelo `ON CONFLICT DO UPDATE … RETURNING` e pela busca da
  limpeza; o `UPDATE (n)`, pelo próprio contador e pelo `FOR UPDATE` da limpeza. Com o `UPDATE` só em `n`, nenhuma
  instrução consegue mudar a `chave` ou a `janela` de uma linha;
- **políticas explícitas, todas `TO fn_limite_cotacao_dono`** (nenhuma para outra role; sem política = negado):
  | Política | Comando | Regra |
  |---|---|---|
  | `lim_ler` | `SELECT` | `USING (true)` (a função precisa ver a linha do balde e as velhas) |
  | `lim_inserir` | `INSERT` | `WITH CHECK (n = 1 AND janela = limites.janela_atual())`: só nasce a janela do minuto atual, com 1 |
  | `lim_contar` | `UPDATE` | `USING (janela = limites.janela_atual() OR janela < limites.janela_atual() - interval '10 minutes')` e `WITH CHECK (janela = limites.janela_atual() AND n >= 1)` |
  | `lim_limpar` | `DELETE` | `USING (janela < limites.janela_atual() - interval '10 minutes')`: só apaga janela velha |

  O `now()` é o início da transação, igual na função e na política; a virada do minuto não separa as duas. Desde 09/12
  (D10), a função e as políticas leem a janela da mesma `limites.janela_atual()`; a limpeza da seção 3.1 também passa a
  comparar com `limites.janela_atual() - interval '10 minutes'`.

  **Por que o `USING` do `UPDATE` inclui as janelas velhas (correção da revisão própria de 08/12):** o `SELECT … FOR
  UPDATE` da limpeza aplica a política `USING` de **`UPDATE`**, não só a de `SELECT`. Com o `USING` só no minuto atual,
  a busca da limpeza não veria nenhuma janela velha e não apagaria nada. Incluir as velhas no `USING` não abre escrita
  nelas: o `WITH CHECK` exige a janela do minuto atual, e o privilégio de coluna não deixa mudar a `janela`. Na prática,
  uma linha velha só pode ser travada (para apagar), nunca recontada. O teste L9 prova a limpeza; o L10, que a linha
  velha não é recontada.

**Função `public.fn_limite_cotacao(p_chave bytea, p_tipo text) returns jsonb`:**
- `SECURITY DEFINER`, dona `fn_limite_cotacao_dono`, `VOLATILE`;
- **`SET search_path = pg_catalog, pg_temp`** (`pg_temp` por último), com **todo** nome qualificado
  (`limites.cotacao_janela`). O `limites` sai do `search_path` (antes estava na revisão de 07/12): com os nomes
  qualificados ele não é necessário, e um caminho menor é menos superfície;
- `SET statement_timeout = '300ms'`, `SET lock_timeout = '50ms'` (D7);
- **limites como constantes versionadas (D9, 09/12):** um `case p_tipo` dentro da função, e só ali:

  | `p_tipo` | Limite por minuto | Prefixo da chave |
  |---|---|---|
  | `sessao` | 30 | `sessao:` |
  | `ip` | 30 | `ip:` |
  | `sem_sessao` | 10 | `sem_sessao` |
  | `global` | **300** (valor inicial fixo, decidido pelo Alfredo em 09/12, manhã) | `global` |

  `p_tipo` fora da lista = `raise exception` (erro de **configuração**: 500 que bloqueia, seção 3.1.4). A rota não tem
  número de limite nenhum, e nenhuma variável de ambiente alimenta limite. Mudar um valor é **migration nova** (que troca
  a função), com pgTAP. **Revisão prevista:** depois da primeira medição de tráfego real (a semana em `sombra` ou a
  primeira semana com a cotação ligada), o Claude Code leva ao Alfredo o maior pico por minuto medido e uma proposta; o
  valor só muda com o OK dele, por migration;
  `p_chave` nulo ou fora do formato (32 bytes do HMAC + prefixo) = `raise exception`;
- **`EXECUTE` seletivo:** `REVOKE ALL ON FUNCTION … FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE … TO
  service_role`. Na mesma transação, para neutralizar o privilégio padrão do Supabase no `public`;
- nenhuma outra função nova de `SECURITY DEFINER` neste PR.

**Testes (pgTAP no Postgres local, mais a chamada HTTP na homologação):**
| # | Caso | Esperado |
|---|---|---|
| L1 | `anon` e `authenticated`: `has_schema_privilege(… 'limites', 'USAGE')`, e `has_table_privilege` de cada privilégio na tabela | todos `false` |
| L2 | `SET ROLE anon` / `authenticated` / `service_role`: `SELECT`, `INSERT`, `UPDATE`, `DELETE` e `TRUNCATE` direto na tabela | `permission denied` em todos (a `service_role` só usa a função) |
| L3 | `anon` e `authenticated`: `SELECT public.fn_limite_cotacao(…)` | `permission denied`; `service_role`: executa |
| L4 | `proacl` explodido da função | só `service_role` com `EXECUTE` (e a dona); nenhum `PUBLIC` |
| L5 | `prosecdef`, dona, `proconfig` | `true`; `fn_limite_cotacao_dono`; `search_path=pg_catalog, pg_temp` termina em `pg_temp`; os dois tempos presentes; assinatura `(bytea, text)`, sem parâmetro numérico de limite |
| L6 | Roles `limites_dono` e `fn_limite_cotacao_dono` | atributos da tabela acima; nenhuma com `CREATE` em schema; vínculos só os do ADR-060 (vê-se também na V7 da `deriva`) |
| L7 | Tabela: dona, `relrowsecurity`, `relforcerowsecurity`, `relacl` explodido | `limites_dono`; `true`; `true`; só `fn_limite_cotacao_dono` com `SELECT/INSERT/UPDATE/DELETE` |
| L8 | Execução pela função: 1ª chamada do balde, 2ª, 31ª com limite 30 | `n` = 1, 2, 31; `permitido` = true, true, false |
| L9 | Limpeza pela função: 120 linhas de janelas com 11 a 60 minutos (inseridas pelo teste como superusuário), depois 1 chamada; depois mais 2 | apaga exatamente 50 por chamada; linhas com menos de 10 minutos ficam |
| L10 | `SET ROLE fn_limite_cotacao_dono` direto (simula o corpo da função): apagar linha recente, inserir com `n = 5`, inserir janela de outro minuto, mudar a `janela` ou a `chave` num `UPDATE`, `UPDATE … set n = n + 1` numa janela velha, `TRUNCATE` | todos recusados: pela política (`WITH CHECK` ou `USING`) ou pela falta de privilégio (coluna, `TRUNCATE`) |
| L11 | `search_path` sequestrado: o chamador cria `pg_temp.cotacao_janela` e define `search_path = pg_temp, public` antes de chamar | a função grava na tabela de verdade; a temporária fica vazia |
| L12 | `p_tipo` fora da lista (inclusive nulo e maiúsculas), `p_chave` nulo ou curto | exceção na função (`P0001`; 500 na rota, seção 3.1.4) |
| L13 | Homologação, só leitura: `GET /rest/v1/cotacao_janela` com `Accept-Profile: limites` e a chave pública | 406 `PGRST106` (schema não exposto) |
| L14 | Concorrência real (já prevista acima: 200 chamadas em 20 conexões, 10 rodadas), **com o relógio injetado parado** no meio de uma janela (D10); cada rodada avança o relógio do teste um minuto | exatamente 30 permitidas por rodada **com commit assíncrono** (11/12; com commit síncrono, até 30 e o resto em 55P03/503 sob contenção, nunca mais de 30); nenhuma rodada depende da hora da máquina |
| L15 | Relógio injetado (D10): o teste troca o corpo de `limites.janela_atual()` pelo valor de uma tabela do próprio teste (só no banco local); 31 chamadas em `12:00`, avança para `12:01`, mais 1 chamada; depois avança para `12:11` e chama 1 vez | em `12:00`: 30 permitidas e a 31ª não; em `12:01`: balde novo com `n = 1`; em `12:11`: a limpeza apaga a janela de `12:00` e não a de `12:01` |
| L16 | Constantes da função (D9): para cada tipo da tabela acima, `limite + 1` chamadas na mesma janela injetada | permitidas exatamente `limite` (30, 30, 10 e o global); nada lido do ambiente nem de tabela |
| L17 | Corpo de `limites.janela_atual()` e da `fn_limite_cotacao` no banco de verdade (homologação; depois a `deriva`) | `md5(prosrc)` igual ao da migration: nenhum relógio de teste sobra fora do banco local |

Os casos L1 a L7 entram também na conferência da `deriva` quando ela for ampliada (seção 3 do `acao-deriva.md`, V3, V4 e V7).

#### 3.1.4 Classificação das falhas do limitador (decidida pelo Alfredo em 08/12)

O ponto aberto de 08/12 (a D7 mandava toda falha para 429 "Estimativa"; a tabela 4.1 mandava a não transitória para 500)
foi decidido assim. **Lista fechada: o que não está nas linhas "passageira" é bloqueante.**

| Situação na chamada à `fn_limite_cotacao` (como se reconhece) | Classe | Resposta da rota | No cliente |
|---|---|---|---|
| Contador acima do limite (a função devolve `permitido: false`, no balde do cliente ou no global) | **Estouro** | **429** `LIMITE`, `Retry-After` até o minuto virar | "Estimativa", envio liberado, "valor estimado — a loja confirma o total" (qualquer modo) |
| Tempo esgotado na chamada (o mesmo limite da rota), `57014` (o `statement_timeout` de 300 ms da função), `55P03` (o `lock_timeout` de 50 ms) | **Passageira** | **503** `LIMITE_INDISPONIVEL`, `Retry-After: 30` | Mesma tela do estouro: "Estimativa", envio liberado (qualquer modo) |
| Conexão recusada ou derrubada (`ECONNRESET`, `ECONNREFUSED`, `ETIMEDOUT`, `UND_ERR_*`), gateway 502/503/504 sem corpo | **Passageira** | idem | idem |
| `57P01`/`57P03`, `53300`, `40001`/`40P01` (depois de uma nova tentativa no servidor) | **Passageira** | idem | idem |
| Chave secreta ou URL ausente, chave recusada (401/403), ref diferente do esperado | Configuração | **500** `COTACAO_BLOQUEADA` | **Bloqueia** o envio; WhatsApp sem itens nem total. Log de alerta |
| `LIMITE_MODO` ausente ou fora da lista; `LIMITE_MODO=ip` sem cabeçalho aprovado; segredo do HMAC ausente | Configuração | idem | idem |
| Função ausente ou assinatura diferente (`PGRST202`, `42883`), schema ou tabela ausente (`PGRST106`, `42P01`, `42703`) | Esquema | idem | idem |
| `EXECUTE` negado ou RLS negando (`42501`, `PGRST301`) | Permissão | idem | idem |
| `raise exception` da própria função (`P0001`: `p_tipo` fora da lista, `p_chave` fora do formato) | Configuração | idem | idem |
| Resposta fora do esquema (sem `n`, `n` não inteiro) e qualquer erro não listado | Desconhecido | idem | idem |

- **O 429 nunca é usado para falha.** O 503 do limitador usa o motivo `LIMITE_INDISPONIVEL`, separado do
  `COTACAO_INDISPONIVEL` da tabela 4.1, porque o cliente trata os dois de forma diferente no modo `obrigatoria`: o do
  limitador mostra "Estimativa" em qualquer modo (D7); o da cotação, no `obrigatoria`, só deixa o WhatsApp sem total.
- A mensagem do banco nunca vai ao cliente; o log guarda a classe, o código e a duração.
- **Teste de classificação (unitário da rota, linha a linha):** com o cliente do limitador falso devolvendo o erro de
  cada linha acima, a rota responde exatamente o status e o motivo da linha, **não** chama a `fn_cotar_pedido_web`, e o
  unitário da tela prova o comportamento do cliente (estimativa com envio liberado, ou bloqueio sem itens nem total).
  Casos de borda obrigatórios:
  - `57014` e `55P03` dão 503 no limitador (mas o `57014` dá 500 na cotação, tabela 4.1);
  - um `08xxx` fora da lista, `XX000` e um erro sem código dão 500;
  - nenhum caminho de falha devolve 429 (o teste percorre todas as linhas e confere que só a de estouro dá 429).

#### 3.1.2 Risco residual: saturação do caminho até o banco (registrado pela D7, 07/12)

O limitador protege a **cotação**, mas **cada** chamada à rota ainda gasta uma invocação de função na hospedagem e uma ida
ao banco, para o contador. Ninguém chega ao banco sem passar pelo limitador, e o limitador mora no banco. Por isso, uma
enxurrada de requisições ainda pode:
- **esgotar a cota mensal de funções do plano Hobby da Vercel.** A Vercel pode pausar o projeto até o ciclo virar, e aí
  o site inteiro sai do ar, não só a cotação. Os números exatos do Hobby **não foram confirmados** aqui;
- **saturar as conexões do pooler ou a CPU do banco gratuito do Supabase**, o que deixa o cardápio e o painel lentos.
  Esse banco é o mesmo do cardápio;
- em todos os casos, **o pedido continua possível** pela regra da D7 (estimativa pelo WhatsApp), enquanto o site
  responder.

Mitigações previstas, **nenhuma elimina o risco**:
- um pré-filtro em memória, por instância da função (sessão e global), antes de ir ao banco. É barato, mas cada
  instância conta sozinha;
- a rota recusa corpo acima de 32 KB antes de qualquer trabalho;
- o alerta de mais de 3 estouros do global por hora;
- o firewall da plataforma, quando houver plano que o ofereça (Vercel Pro, Cloudflare; veja HOST-01).

**Aceite:** este risco fica **registrado e aceito** pela D7 enquanto o site estiver no Hobby. Ele volta à mesa na decisão
da HOST-01. O plano B, a Vercel Pro, traz o WAF com regra de limite.

#### 3.1.1 Limitador sem IP (alternativa independente de hospedagem; decisão do Alfredo, 07/12)

Vale quando nenhuma hospedagem tiver um cabeçalho de IP aprovado no teste de falsificação. Usa **dois limites**: um
**global** e um **por sessão**. Usa o mesmo contador atômico da seção 3.1, sem IP nenhum.

- **Escolha do modo:** a variável do servidor `LIMITE_MODO`, com lista fechada:
  - `ip`: só é aceito se a hospedagem tiver uma entrada aprovada em `IP_CABECALHO_CONFIAVEL`;
  - `sem_ip`.

  Valor fora da lista, ou `ip` sem cabeçalho aprovado, faz a rota **recusar** (500 `COTACAO_BLOQUEADA`). Nunca cai em
  outro modo sozinha.
- **Limite global (vale nos dois modos):**
  - uma chave fixa (`global`) no contador, com o limite do tipo `global` **fixo na função** (D9, 09/12; seção 3.1.3), sem
    variável de ambiente;
  - **revisão prevista** depois da primeira medição de tráfego real: a referência para a proposta é 3 vezes o maior pico
    por minuto medido, nunca menos de 60. A mudança é migration nova, com OK do Alfredo;
  - serve para proteger o banco e o custo, não para separar clientes;
  - uma única linha por minuto recebe todas as atualizações. No volume da pizzaria (poucas cotações por segundo), isso não
    é gargalo, e o teste de concorrência mede.
- **Limite por sessão (modo `sem_ip`):**
  - **quem emite a sessão (D8, 09/12):** uma **rota dinâmica própria**, `src/app/api/pedido/sessao/route.ts`, `POST`,
    `export const dynamic = 'force-dynamic'`, resposta com `Cache-Control: private, no-store` e corpo vazio. **A página do
    cardápio não emite cookie** (ela pode ser estática ou ficar em cache; um `Set-Cookie` numa resposta em cache sumiria
    ou seria o mesmo para todo mundo, e todos cairiam no `sem_sessao`);
  - o navegador chama essa rota uma vez, antes da primeira cotação, quando não tem sessão válida. Se a rota falhar, a
    cotação segue sem cookie e cai no balde `sem_sessao` (e no limite global), sem erro na tela;
  - a rota grava o cookie `__Host-cotacao_sessao` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`). O valor tem um id
    aleatório de 16 bytes, o instante de emissão e um HMAC-SHA-256 com `LIMITE_SESSAO_SEGREDO` (Sensitive, por ambiente).
    Ela também passa pelo limitador, num balde próprio por tipo, para não virar fábrica de sessões (tipo e número no PR da
    rota, pela regra da D9);
  - a sessão vale 12 horas;
  - a chave no contador é o HMAC do id, e o limite é de **30 cotações por minuto por sessão**;
  - **a rota da cotação nunca emite sessão.** Um pedido sem cookie válido (ausente, adulterado, vencido ou de outro
    ambiente) cai num balde comum `sem_sessao`, com **10 por minuto no total**;
  - o id é aleatório e não identifica a pessoa. É um cookie estritamente necessário ao pedido (LGPD).
- **Ordem na rota:** primeiro o balde da sessão (ou o do `sem_sessao`), depois o global. Se a sessão estourar, a rota
  **não** conta no global, para um cliente abusivo não gastar a cota de todos. A cotação só é chamada se os dois
  baldes permitirem.
- **Função:** a mesma `fn_limite_cotacao`, que recebe a chave do balde e o limite (seção 3.1). O balde fica na coluna `chave`, com o
  prefixo do tipo dentro do HMAC. Cada balde é uma chamada com uma única instrução `insert … on conflict … returning n`:
  primeiro o da sessão, depois o global, só se o primeiro permitir.
- **O que este modo NÃO protege (risco que o Alfredo precisa aceitar):**
  - quem joga fora o cookie e recarrega a página ganha sessão nova. O limite por sessão segura cliente honesto e robô
    ingênuo, não um atacante;
  - **um atacante consegue esgotar o limite global**, e aí a cotação de todos dá 429 até o minuto virar. **Pela D7
    (aprovada em 07/12), ninguém fica sem pedir:** durante o ataque, todos os pedidos seguem como **"Estimativa"** pelo
    WhatsApp, em qualquer modo. O custo do ataque é perder, por um tempo, o total conferido pelo servidor. A pessoa que
    atende no WhatsApp confere o valor.
- **Sinais e alertas:**
  - o log da rota registra quando o global estoura, sem dados pessoais;
  - mais de 3 estouros do global numa hora gera um alerta para o Alfredo (o canal do alerta é definido no PR da rota);
  - no 429 (global ou da sessão), o cliente **não** vê erro. Vê o total como "Estimativa" e o aviso de que a loja confirma
    o valor (texto final pelo D6).
- **Testes, além dos da seção 3.1:**
  - **Baldes esparsos (D7):**
    - 10.000 chamadas, cada uma com uma chave diferente, em 20 conexões e com janelas antigas plantadas;
    - a tabela termina com no máximo as linhas dos últimos 10 minutos mais 50;
    - nenhuma chamada passa de 300 ms;
    - repetir com 5.000 linhas velhas plantadas no início. Elas somem em até 100 chamadas, sem nenhum erro de bloqueio.
  - **Limpeza com limite de tempo:** com uma transação segurando linhas velhas, a chamada não espera, por causa do
    `skip locked`, e termina dentro do `lock_timeout`.
  - **Falha do limitador (seção 3.1.4):**
    - passageira (a função dormindo além do `statement_timeout`, num teste de banco local): a rota dá **503**
      `LIMITE_INDISPONIVEL`, **não** chama a cotação, e o E2E mostra "Estimativa" com o botão de envio ativo;
    - com o banco recusando a função (`EXECUTE` revogado num banco local): **500 `COTACAO_BLOQUEADA`**, não chama a
      cotação, e o E2E mostra o bloqueio, com o WhatsApp sem itens nem total.
  - **Estouro em modo `obrigatoria`:** a 31ª cotação da sessão dá 429, a tela mostra "Estimativa" e o pedido sai pelo
    WhatsApp com a frase de valor estimado.
  - **pgTAP:**
    - os baldes de tipos diferentes não se misturam;
    - a cotação continua sem escrita.
  - **Concorrência real:**
    - 400 chamadas em paralelo de **50 sessões diferentes** (8 por sessão), em 20 conexões, com o global fixo em 300:
      exatamente **300**
      permitidas e nenhuma sessão acima de 30;
    - 200 chamadas sem cookie: exatamente 10 permitidas.
    - **11/12:** os "exatamente" acima foram medidos com commit assíncrono na sessão do pgbench. Com commit síncrono, sob
      contenção na linha quente (o global é a mais quente), parte cai em 55P03 (503, "Estimativa") e o total fica **até** o
      limite, nunca acima. Medir na homologação antes da rota (gate da seção 10).
  - **Rota:**
    - cookie adulterado, vencido ou assinado com o segredo de outro ambiente cai em `sem_sessao`;
    - a rota da cotação não devolve `Set-Cookie`;
    - **sessão por rota dinâmica (D8):**
      - a resposta de `POST /api/pedido/sessao` tem `Cache-Control` com `no-store` e `private`, e um `Set-Cookie` com
        `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax` e `Path=/`, sem `Domain`;
      - duas chamadas seguidas devolvem ids diferentes (a resposta não foi servida de cache);
      - a resposta da página do cardápio (`GET /`) **não** tem `Set-Cookie`, no unitário e no E2E;
      - no `npm run build`, a rota aparece como dinâmica (`ƒ`), nunca como estática (`○`); o teste lê a saída do build;
      - na prévia da hospedagem, o cabeçalho de cache da plataforma (`x-vercel-cache` ou `cf-cache-status`) da rota nunca
        é `HIT`, em três chamadas seguidas;
      - E2E em `http://localhost:3100`: o Chromium aceita o cookie `__Host-` (localhost é contexto seguro). Se não
        aceitar, o PR da rota registra o desvio e o E2E local usa a prévia, sem afrouxar o prefixo;
    - a sessão estourada não conta no global;
    - `LIMITE_MODO=ip` sem cabeçalho aprovado dá 500;
    - `LIMITE_MODO` fora da lista dá 500.
  - **E2E de rajada na homologação:** igual ao da seção 3.1, com `LIMITE_MODO=sem_ip`.
- **Testes:**
  - **pgTAP:**
    - `anon` e `authenticated` não executam a função;
    - `search_path` com `pg_temp` por último;
    - a tabela fica fora da API;
    - a cotação continua sem escrita;
    - a limpeza apaga só janelas velhas.
  - **Concorrência real (Postgres local, conexões de verdade):**
    - **200 chamadas paralelas do mesmo balde, em 20 conexões ao mesmo tempo** (`pgbench` com script próprio, ou o
      `Promise.all` de um teste Node com pool de 20 conexões), repetidas 10 vezes;
    - exatamente **30 permitidas** em cada rodada, `n` final igual a 200, sem erro de chave duplicada nem número repetido
      (**medido com commit assíncrono**, `synchronous_commit=off` só na sessão do pgbench; 11/12). **Com commit síncrono o
      limite não é rígido sob contenção:** parte das chamadas pode cair em 55P03 (503 `LIMITE_INDISPONIVEL`, "Estimativa"),
      e a rodada fica com **até** 30 permitidas. O invariante em qualquer modo é nunca mais de 30 e nenhum `n` repetido;
    - **GATE (11/12, parecer do ChatGPT aceito pelo Alfredo):** antes da integração da rota, medir a contenção do balde
      global na homologação com commit síncrono. Exige aplicar 200006 a 200008 na homologação, que depende de OK separado;
    - outro balde em paralelo não é afetado;
    - a virada do minuto durante a rajada abre um balde novo, sem perder contagem. **Desde 09/12 (D10), com o relógio
      injetado**: o teste avança `limites.janela_atual()` no meio da rajada, em vez de esperar o minuto real (L15);
    - a rota recebe o relógio por parâmetro (`agora: () => Date`), e o `Retry-After` do 429 é calculado a partir dele; o
      unitário fixa o relógio em `12:00:59` e em `12:00:00`, e confere `Retry-After` 1 e 60.
  - **Rota (unitários e E2E da homologação):**
    - a 31ª chamada do mesmo IP no minuto dá 429, e a cotação **não** foi chamada;
    - `x-forwarded-for` forjado pelo cliente não muda o balde;
    - sem o cabeçalho configurado, a rota dá 500 e não chama o limitador nem a cotação;
    - com `IP_CABECALHO_CONFIAVEL` fora da lista, a rota dá 500.
  - **E2E de rajada na homologação:** 60 POSTs paralelos à rota numa prévia apontando para a homologação. No máximo 30 cotações
    executadas (contadas pelo log da rota) e o resto com 429 ou, sob contenção com commit síncrono, 503
    `LIMITE_INDISPONIVEL` (55P03); nunca mais de 30 cotações (11/12).

## 4. O que muda no fluxo do pedido e no total mostrado

**Hoje:** o "Enviar no WhatsApp" é um link (`<a href={linkWhatsApp(zap, mensagem)}>`) montado no navegador, com o total do
`calcularTotais`. O "Copiar mensagem" copia o mesmo texto.

**Depois (modo `aviso` ou `obrigatoria`):**
1. A tela continua mostrando o total do TypeScript enquanto o cliente monta o pedido. É estimativa, mas já é igual ao da função na
   equivalência (seção 8, teste 1).
2. O "Enviar no WhatsApp" vira **botão**:
   - ao tocar, chama `POST /api/pedido/cotacao` com ids, seleções, quantidades, modalidade, bairro, cupom e agendamento (**nunca
     preço**);
   - o botão mostra "Conferindo o total…" e fica desabilitado até a resposta, por no máximo 5 s.
3. **Total igual:** a mensagem do WhatsApp é montada com os **centavos do servidor** (`montarMensagem` passa a receber os totais da
   cotação) e abre por `window.location.assign(link)`.
   - Não usar `window.open` depois de um `await`: o Safari do iPhone bloqueia como janela de propaganda.
4. **Total diferente:** não abre o WhatsApp. Um aviso na gaveta diz "O total mudou de R$ X para R$ Y" (por exemplo, um preço mudou
   desde que a página abriu). A tela troca para os valores do servidor, e o cliente toca de novo.
   - Na segunda vez, se o total continuar igual ao confirmado, segue.
5. **Recusa (422):** mensagem por código (seção 7), no item do `indice` quando houver. O WhatsApp não abre.
6. **Falha da cotação:** só pela tabela de classificação da seção 4.1 (D2 restrita):
   - **indisponibilidade transitória comprovada** (503), no modo `aviso`: o pedido pelo WhatsApp segue, mas o total da tela
     **nunca aparece como confirmado**: a mensagem diz "valor estimado — a loja confirma o total" e a gaveta mostra "Estimativa"
     no lugar de "Total"; log de alerta;
   - no modo `obrigatoria` (necessário para a P3e), mesmo a transitória **bloqueia o pagamento online**; o WhatsApp sai **sem
     total**, com "a loja confirma o total";
   - **qualquer outra falha** (500 bloqueante) **bloqueia o envio** em todos os modos: "Não deu para conferir o pedido agora.
     Tente de novo em instantes ou fale com a loja." e o botão "Falar com a loja" abre o WhatsApp **sem itens e sem total** (só
     uma saudação), para não sair um pedido com preço não conferido.
7. O **"Copiar mensagem"** segue a mesma regra: copia depois da cotação, com o total do servidor.

### 4.1 Tabela de classificação das falhas (D2 restrita, 06/12)

Substitui o "503 amplo" da versão de 05/12. **Na dúvida, bloqueia.** (07/12, noite: o Alfredo confirmou que a D7 **não**
mexe nesta tabela. O limitador tem tabela própria, seção 3.1.4, decidida em 08/12; configuração, schema, permissão e erro
desconhecido seguem bloqueantes nas duas.) A classificação é feita no servidor, por lista fechada; tudo o
que não está na linha "transitória" é bloqueante.

| Situação (como se reconhece) | Classe | Resposta da rota | No cliente |
|---|---|---|---|
| Tempo esgotado na chamada ao Supabase (5 s), conexão recusada ou derrubada (`ECONNRESET`, `ECONNREFUSED`, `ETIMEDOUT`, `UND_ERR_*` do `fetch`) | **Transitória** | 503 `COTACAO_INDISPONIVEL`, `Retry-After: 30` | Modo `aviso`: segue com "valor estimado", nunca "confirmado". Modo `obrigatoria`: só WhatsApp sem total. |
| Gateway do Supabase com 502, 503 ou 504 (resposta sem corpo do PostgREST) | **Transitória** | idem | idem |
| Postgres `57P01`/`57P03` (servidor reiniciando), `53300` (conexões esgotadas), `40001`/`40P01` (conflito; uma nova tentativa no servidor antes) | **Transitória** | idem | idem |
| Chave secreta ou URL ausente, chave recusada (401/403), ref diferente do esperado | Configuração | 500 `COTACAO_BLOQUEADA` | **Bloqueia o envio.** Log de alerta. |
| Função inexistente ou assinatura diferente (`PGRST202`, `42883`), schema não exposto (`PGRST106`), coluna ou tabela ausente (`42703`, `42P01`) | Schema | 500 `COTACAO_BLOQUEADA` | **Bloqueia.** |
| Sem permissão (`42501`, `PGRST301`), RLS negando | Permissão | 500 `COTACAO_BLOQUEADA` | **Bloqueia.** |
| `PRECO_AUSENTE`, `PRECO_DUPLICADO` ou qualquer outro erro de preço; resposta fora do esquema esperado (campo faltando, total que não fecha com as linhas, centavos não inteiros) | Preço | 422 com o código (os dois primeiros) ou 500 `COTACAO_BLOQUEADA` (resposta inválida) | **Bloqueia.** Nunca usa o preço da tela no lugar. |
| Limitador (seção 3.1.4): estouro = 429 `LIMITE`; falha passageira = 503 `LIMITE_INDISPONIVEL`; configuração, permissão, esquema ou desconhecido | Configuração | 500 `COTACAO_BLOQUEADA` (só a última; as outras duas não bloqueiam) | **Bloqueia** (só a última). |
| Qualquer erro não listado acima (inclusive exceção do próprio código) | Desconhecido | 500 `COTACAO_BLOQUEADA` | **Bloqueia.** |

- A mensagem do banco **nunca** vai para o cliente; o log guarda só a classe, o código (`SQLSTATE`/`PGRST…`) e a duração.
- Os unitários da rota cobrem **cada linha** da tabela, com o `cotarPedido` falso devolvendo o erro daquela linha, e provam que o
  cliente recebe exatamente o status e o código previstos.

**Testes existentes que mudam:**
- `tests/e2e/passos.ts` lê o `href` do link "Enviar no WhatsApp" sem clicar. Com o botão, esse passo passa a interceptar a
  navegação para `wa.me` e ler a URL.
- **Regra 3:** é troca de mecanismo, não afrouxamento. Vai avisada no PR, com a mesma conferência do texto da mensagem.

## 5. O cardápio lendo do `catalogo` sem quebrar o que existe

**Hoje:**
- `carregarCardapio()` (`src/lib/dados.ts`) lê o `public` pelo PostgREST, com a chave pública. Com erro, cai no `cardapio.json`
  (OBS-01).
- O `catalogo` **não é exposto** pela API (406 `PGRST106`), e deve continuar assim.

**D3 decidida (Alfredo, 06/12): sim.** Views de leitura no `public`, **todas** no padrão do ADR-060 (como a `vw_bairros_web`):
- dono dedicado por view, `NOLOGIN` e sem `BYPASSRLS`, só colunas da vitrine, só itens ativos e só o preço `WEB` vigente;
  `security_invoker = false` e `security_barrier = true`, como a `vw_bairros_web`;
- nenhum custo, repasse ou preço de outro canal;
- `REVOKE` de tudo e `SELECT` para `anon` e `authenticated` na mesma migration;
- **toda view nova entra na conferência** (`pos-aplicacao.sql`, seções `2d` e `3e`, com o dono e o vínculo do criador conferidos
  como no ADR-060) **e na referência da `deriva`** (por PR, junto com a migration);
- exemplos: `vw_categorias_web`, `vw_produtos_web` (com `preco_a_partir` já calculado pela regra da função), `vw_grupos_web`,
  `vw_opcoes_web` e `vw_loja_web`.

**Cupons (D3 + SEG-02):** **não existe view pública de cupons com código.** Uma `vw_cupons_web`, se existir, não expõe código, não
lista cupons e não permite enumeração (nada de "existe o cupom X?"); no máximo um booleano "a loja tem cupom ativo", se a tela
precisar dele. A **validação do cupom fica só na cotação do servidor** (`fn_cotar_pedido_web`): cupom inexistente, inativo, vencido
ou de modalidade errada dá o **mesmo** `CUPOM_INVALIDO`, com o mesmo tempo de resposta, e o limitador (seções 3.1 e 3.1.1) segura a
tentativa em massa.

**No app:** `src/lib/cardapioCatalogo.ts` (novo) lê as views e monta o **mesmo tipo `Cardapio`** do `cardapio.json`. Nenhum
componente muda. O `carregarCardapio()` escolhe a fonte pela flag `CARDAPIO_FONTE` (seção 6).

**Regra da troca:** uma fatia só liga quando o **teste de equivalência** dela der zero diferença:
- o `Cardapio` montado do `public` é comparado com o montado do `catalogo`, na mesma homologação;
- as diferenças aceitas ficam numa lista fechada, por ADR. Exemplo: preço por sabor e tamanho, onde o `catalogo` é a fonte nova.

**O que não muda:** o `cardapio.json` continua como reserva da **vitrine**, mas **nunca** serve para cotar. Cotação sem banco
segue a tabela 4.1: 503 só para a falha transitória enumerada, e 500 bloqueante para todo o resto.

## 6. Migração em fatias, com chave liga/desliga e volta atrás

**Chaves**, variáveis só do servidor na Vercel, por ambiente:
- `COTACAO_MODO` = `desligada` | `sombra` | `aviso` | `obrigatoria`;
- `CARDAPIO_FONTE` = `public` | `catalogo:<fatias>`, por exemplo `catalogo:bairros,bebidas`.

| Fatia | O que liga | Como se vê que deu certo | Volta atrás |
|---|---|---|---|
| 0 | Função, rota e views na homologação; flags `desligada` e `public` | pgTAP local verde; E2E da homologação 127/127 + os novos | Nada a voltar: não muda a tela |
| 1. Sombra | `COTACAO_MODO=sombra`: o botão segue como hoje, e a cotação roda em paralelo, sem bloquear; o servidor registra igual ou diferente | Uma semana sem diferença entre tela e servidor (log só com códigos e totais) | Flag `desligada` |
| 2. Bairros | `CARDAPIO_FONTE=catalogo:bairros` (`vw_bairros_web`, já existente) | Equivalência dos 10 bairros; frete igual | Flag `public` |
| 3. Cupons | Vem com a **SEG-02**: a lista de cupons sai da leitura pública, e a validação passa só à cotação do servidor | Nenhum código de cupom em leitura pública (API, GraphQL, HTML); mesmo `CUPOM_INVALIDO` para inexistente, inativo e vencido; 429 na tentativa em massa | Flag e migration de volta testada |
| 4. Bebidas e produtos simples | Variação `UN` | Equivalência de preço e esgotado | Flag |
| 5. Pizzas | Sabores e tamanhos pelo `catalogo` ("o maior dos sabores") | Equivalência em todos os pares de sabores do mesmo tamanho | Flag |
| 6. Combos | Preço fechado | Equivalência dos 4 combos, com e sem bordas | Flag |
| 7. Aviso | `COTACAO_MODO=aviso` (seção 4) | E2E do "total mudou"; zero 503 numa semana | Flag `sombra` |
| 8. Obrigatória | `COTACAO_MODO=obrigatoria`; pré-requisito da P3e | Critérios da seção 10 | Flag `aviso` |
| 9. Contração | Só depois de tudo estável, por ADR próprio: o app para de ler o `public`, e as tabelas antigas saem em outra migration | | Backup e script de desfazer, testados |

- **Volta atrás na Vercel:** mudar uma variável exige um deploy novo, que leva minutos.
  - Para voltar na hora, use o **Instant Rollback** da Vercel para o deploy anterior.
  - As duas formas ficam no roteiro da fatia, testadas na prévia **contra a homologação** (seção 7).
- **Regra das fatias:** cada fatia é um PR, com typecheck, testes, build, `verificar` e o OK do Alfredo para ligar.
  - Nenhuma fatia apaga nada do `public`.

## 7. A chave secreta (service role)

- **Qual chave:** a **chave secreta nova** do Supabase (`sb_secret_…`), não a JWT `service_role` antiga. Ela pode ser revogada sem
  trocar o segredo dos JWT.
  - Uma chave por ambiente, criada no painel pelo Alfredo.
  - Variável `SUPABASE_SECRET_KEY`, **sem** `NEXT_PUBLIC_` (regra 7).
- **No app:** lida só em `src/lib/servidor/supabaseSecreto.ts` (seção 3), com as duas travas de teste.
- **Na Vercel:**
  - `SUPABASE_SECRET_KEY` marcada como **Sensitive**;
  - em **Production**, só a chave da produção, e só quando a PROD-01 for liberada (até lá, a Production fica sem ela, e a cotação
    fica `desligada`);
  - **em Preview, as variáveis da homologação** (URL, chave pública e chave secreta da homologação), nunca as da produção.
  - **Por quê:** em 05/12 um link da homologação levou a uma prévia da Vercel que falava com a produção (ADR-064). Com a chave
    secreta, a mesma confusão viraria cotação com a chave da produção num endereço de teste.
  - **Pré-requisito:** separar as variáveis da Preview (card novo, abaixo).
  - **Segredo de Preview só em branches confiáveis:** a chave secreta da homologação entra no Preview **presa a branches
    confiáveis** (variável de Preview com branch específica na Vercel, por exemplo as branches criadas pelo Alfredo e pelo Claude
    Code), nunca em "todas as branches de Preview". Branch de outra origem (DeepSeek, Codex, fork) builda **sem** a chave: a cotação
    fica `desligada` lá. A proteção de fork da Vercel continua ligada (PR de fork não recebe variáveis sem autorização). Card
    VERCEL-ENV.
- **No `.env.local`: nunca.** O `npm run dev` lê o `.env.local`, que aponta para a produção (TEST-6). Sem chave secreta ali, a cotação
  local fica bloqueada (500 `COTACAO_BLOQUEADA`, chave ausente pela tabela 4.1), e é o esperado. Para usar a cotação localmente:
  - o `npm run dev:homolog` (DEV-HOMOLOG) e o `npm run test:e2e:homolog` leem do KeePassXC, em memória;
  - numa **entrada separada** ("Supabase Homologação — servidor"), só com a chave secreta da homologação;
  - a entrada do E2E atual continua sem chave secreta (a lista fechada do TEST-4 recusa).
- **Travas novas do lançador** (as do TEST-4, mais):
  - a chave precisa começar com `sb_secret_`;
  - o ref da produção não pode aparecer em nada;
  - a chave tem de ser aceita **pela homologação**. A prova é uma chamada ao RPC `fn_cotar_pedido_web` com itens vazios, que precisa
    responder `ENTRADA_INVALIDA` da homologação; 401 recusa. É só leitura, sem dado;
  - a chave só vai para o processo do servidor, nunca para o Playwright nem para o navegador.
- **No CI:** sem chave secreta até o TEST-6 decidir o alvo do CI. Os testes de cotação ficam pulados no CI.

## 8. Testes (escritos antes do código)

**pgTAP, em Postgres local**, para a `fn_cotar_pedido_web`:
1. Tradução de ids: todos os ids do `public` traduzem, e id desconhecido dá o código certo, com o `indice`.
2. Frete, polo, retirada, cupom (os três tipos, mínimo antes do desconto, meio centavo), taxa de serviço, horário, virada do dia e
   agendamento, com o relógio injetado na `fn_cotacao_agora()` (só no banco local; D12, seção 2.2).
3. Segurança:
   - `anon` e `authenticated` não executam;
   - `search_path` fixo;
   - nenhuma escrita (tabelas iguais antes e depois);
   - a saída não tem custo, repasse nem preço de outro canal.

**Equivalência TypeScript × SQL** (o teste 1 do plano v2):
- carrinhos de semente fixa mais os casos-limite;
- a tela (centavos) e a função dão o mesmo em cada linha e no total;
- roda contra o Postgres local com a staging, e também na homologação pela rota.

**Unitários da rota**, com o `cotarPedido` falso. *(Corrigido em 07/12: a versão de 06/12 dizia "503 sem chave, sem rede ou com
erro do banco", o que contradizia a tabela 4.1. Os testes seguem a tabela, linha a linha.)*
- 400 para corpo inválido e para preço no corpo;
- 422 repassado;
- **500 `COTACAO_BLOQUEADA`** para:
  - chave ou URL **ausente**;
  - chave **recusada** (401/403) e ref diferente do esperado;
  - função ou schema ausente (`PGRST202`, `42883`, `PGRST106`, `42703`, `42P01`);
  - permissão (`42501`, `PGRST301`);
  - resposta fora do esquema;
  - erro de configuração, permissão, esquema ou desconhecido do **limitador** (seção 3.1.4);
  - qualquer erro de banco **não transitório** ou desconhecido.
- **503 `COTACAO_INDISPONIVEL` só** para as falhas transitórias **enumeradas** na tabela 4.1:
  - tempo esgotado de 5 s;
  - `ECONNRESET`, `ECONNREFUSED`, `ETIMEDOUT` e `UND_ERR_*`;
  - gateway 502, 503 ou 504 sem corpo;
  - `57P01`, `57P03`, `53300`, e `40001`/`40P01` depois da nova tentativa.
  
  Um código transitório fora dessa lista dá 500 (teste com `57014` e com um `08xxx` não listado).
- **Limitador, teste de classificação (seção 3.1.4, linha a linha):** 429 `LIMITE` só no estouro; 503
  `LIMITE_INDISPONIVEL` só nas passageiras enumeradas (inclusive `57014` e `55P03`, que no limitador são passageiras);
  500 `COTACAO_BLOQUEADA` no resto; nenhuma falha devolve 429; em nenhum caso a cotação é chamada.
- **Bloqueio do envio nos casos 500:** o cliente recebe só `{ ok: false, codigo: 'COTACAO_BLOQUEADA' }`, e o unitário da tela prova
  que o WhatsApp **não** abre com itens nem total (só a saudação do "Falar com a loja"). O "Copiar mensagem" também não copia itens
  nem total.
- nenhuma resposta 500 ou 503 traz a mensagem do banco;
- a resposta só tem as chaves permitidas;
- o limite de 32 KB.

**E2E novos, só contra a homologação** (`tests/e2e-homolog/` ou `tests/e2e/` pulados sem a flag):
| Caso | O que prova |
|---|---|
| Pizza de 2 sabores (Atum + Frango com Cream Cheese, o caso medido na re-carga) | A mensagem do WhatsApp sai com 56,00: o maior, não a soma |
| Combo com sabores e bordas | Preço fechado; as escolhas não somam |
| Bebida, entrega com frete do bairro, retirada com frete 0 | Total igual ao da tela |
| Cupom percentual, valor e frete; cupom inativo | `CUPOM_INVALIDO` igual para inexistente e inativo |
| Cupom sem item elegível; cupom abaixo do próprio pedido mínimo (10/12) | sem item elegível: `CUPOM_INVALIDO` com mensagem fixa, sem desconto zero; abaixo do mínimo: `CUPOM_PEDIDO_MINIMO`, com mensagem própria (seção 2.4) |
| Preço adulterado no `localStorage` do carrinho | O servidor ignora: a mensagem sai com o total certo, e a tela mostra "o total mudou" |
| 31 itens; 21 unidades | Aviso antes de enviar, sem chamar a rota (e a rota recusa se chamada direto) |
| POST direto à rota com `preco`/`total` no corpo | 400 |
| Chamada direta ao RPC com a chave pública | Recusa (`anon` não executa), na `fn_cotar_pedido_web` e na `fn_limite_cotacao` |
| Rajada: 60 POSTs paralelos do mesmo IP (ou da mesma sessão) | No máximo 30 cotações executadas; o resto, 429, e a tela mostra "Estimativa" com o envio liberado (D7) |
| Código servido ao navegador | Sem `sb_secret_` e sem o valor da chave (estende o `conferir-ref.ts`) |

### 8.1 Teste de vazamento com chave-canário

A chave secreta não pode aparecer em lugar nenhum fora do processo do servidor. Prova com um **valor-canário**: uma chave falsa com o
formato real (`sb_secret_` + sufixo aleatório gerado no teste), posta em `SUPABASE_SECRET_KEY` num build e numa execução de teste
(a cotação usa o `cotarPedido` falso; o canário nunca é uma chave válida). Depois, procura o canário (o valor inteiro **e** o
sufixo sozinho) em:
- **HTML e RSC:** as páginas servidas (`/`, `/admin/login`) e o payload RSC (`text/x-component`, cabeçalho `RSC: 1`);
- **respostas da API:** `/api/pedido/cotacao` em todos os status (200, 400, 422, 429, 500, 503), corpo e cabeçalhos;
- **compilado e sourcemaps:** `.next/static/**`, `.next/server/**` (fora do módulo do servidor esperado) e todo `*.map`;
- **logs:** a saída do servidor durante o teste (stdout e stderr) e o log estruturado;
- **artefatos de CI e E2E:** relatório do Playwright, traces, vídeos, capturas, `test-results/` e o que o CI publicaria.
Achou em qualquer lugar = teste vermelho. Roda no CI (com o canário, sem chave real) e no `test:e2e:homolog`.

### 8.2 Paridade com o cálculo atual: artefato fechado

A paridade TypeScript (`public`, cálculo atual) × cotação nova (`catalogo`) não é uma amostra: é um **artefato** versionado,
gerado por script e revisado no PR, com:
- **conjunto e contagem:** a lista de todos os casos, o total de casos e a **versão do cardápio** (SHA-256 do `Cardapio` montado e a
  `versao_dados` da cotação) em que foi gerado;
- **comparação em centavos**, caso a caso: TypeScript, servidor e diferença;
- **cobertura completa:** todos os produtos; todos os tamanhos; todos os pares de sabores do mesmo tamanho e categoria, **nas duas
  ordens**; os combos (com e sem borda); borda; adicionais; cupom (os três tipos, inclusive o meio centavo); frete (cada bairro, polo
  e retirada); taxa de serviço; pedido mínimo (abaixo, igual, acima); arredondamento;
- **diferenças intencionais registradas:** cada diferença aceita tem a regra e o ADR (exemplo: "maior dos dois sabores", ADR-044),
  numa lista fechada; uma diferença fora da lista reprova;
- **divergências conhecidas do cupom (D11, 09/12), já na lista fechada:**
  - **P-CUP-1, desconto exibido:** com percentual acima de 100 (ou que passe do subtotal), o TypeScript devolve
    `descontoProdutos` maior que o subtotal; a cotação devolve `desconto_centavos = subtotal_centavos`. O **total** é
    igual nos dois (o `max(0, …)` do site corta). A comparação do total segue exata; a do desconto aceita essa diferença
    só nesse caso, até o CUP-01 pôr o teto no site (aí a diferença sai da lista);
  - **P-CUP-2, piso:** nenhuma divergência; os dois lados terminam em frete + taxa de serviço. Casos obrigatórios:
    cupom de valor e de percentual que zeram os itens, com entrega e com retirada;
  - **P-CUP-3, `catalogo.cupons` sem `CHECK`:** casos com percentual de 150 e valor negativo só no banco local, até a
    fatia de cupons (SEG-02); depois dela, o caso vira "insert recusado";
- o artefato muda só por PR, e uma mudança de cardápio gera um artefato novo antes de ligar a fatia.

**`PRECO_AUSENTE`, `PRECO_DUPLICADO` e `CATEGORIAS_MISTURADAS` no E2E:**
- os dois primeiros dependem de **dados quebrados**, e criar isso na homologação seria escrita fora do processo (ADR-064). Ficam no
  pgTAP local e no unitário da tela, que recebe o 422 falso e mostra a mensagem;
- `CATEGORIAS_MISTURADAS` dá para provar com um POST direto à rota, com dois sabores de categorias diferentes numa pizza avulsa. A
  tela não deixa montar isso.

## 9. Erros: o que o cliente vê e o que o servidor faz

| Código | Quem errou | Mensagem na gaveta | Servidor |
|---|---|---|---|
| `PRECO_AUSENTE`, `PRECO_DUPLICADO` | **Dados**, não o cliente | "Este item está indisponível no momento. Tire-o do pedido ou chame a loja no WhatsApp." (no item do `indice`) | Log de **alerta** com o código e o `indice`; **nunca** usa o preço da tela no lugar |
| `PRODUTO_ESGOTADO`, `OPCAO_ESGOTADA` | Mudou desde que a página abriu | "Esgotou agora: …" | Log comum |
| `PRODUTO_INEXISTENTE`, `GRUPO_INVALIDO`, `OPCAO_INEXISTENTE` | Cardápio antigo na aba ou mapa incompleto | "O cardápio foi atualizado. Recarregue a página." | Log de alerta, se vier de id do `public` sem mapa |
| `CATEGORIAS_MISTURADAS` | A tela não deixa; se vier, é deriva de dados ou carrinho adulterado | "Essa combinação de sabores não está disponível." | Log de alerta |
| `SABORES_ACIMA_DO_LIMITE`, `SELECAO_INVALIDA`, `OPCAO_REPETIDA` | Idem | "Revise as escolhas deste item." | Log |
| `ITENS_DEMAIS`, `QUANTIDADE_INVALIDA`, `SELECOES_DEMAIS` | Pedido grande | "Pedidos com mais de 30 itens ou 20 unidades de um item são feitos direto com a loja." e botão "Falar com a loja" (WhatsApp sem total) | A tela já confere antes de chamar |
| `PEDIDO_MINIMO`, `BAIRRO_INVALIDO`, `MODALIDADE_INDISPONIVEL`, `LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`; `CUPOM_INVALIDO` (**proposta de código**, para revisão do ChatGPT: não existe hoje no banco nem no app) | Regras da loja | As mensagens que a tela já tem para esses casos | Log comum |
| `CUPOM_PEDIDO_MINIMO` (10/12, decisão do Alfredo; proposta de código, para revisão do ChatGPT) | Pedido abaixo do mínimo do cupom | Mensagem própria, de texto fixo, com o valor mínimo do cupom | Log comum |
| `ENTRADA_INVALIDA`, `LOJA_INVALIDA`, `CANAL_INVALIDO`, 400 | Defeito do app ou adulteração | "Não deu para conferir o pedido. Recarregue a página." | Log de alerta |
| 503 `COTACAO_INDISPONIVEL` (transitória), 500 `COTACAO_BLOQUEADA` (bloqueante) | Infra ou configuração, da cotação ou do limitador | Seção 4, passo 6, e tabelas 4.1 e 3.1.4 | Log com a classe |
| 429 `LIMITE` (estouro) e 503 `LIMITE_INDISPONIVEL` (falha passageira do limitador) | Limitador (D7, 08/12) | **Sem erro na tela:** total como "Estimativa", envio liberado, mensagem "valor estimado — a loja confirma o total" | Log com o motivo, sem dados pessoais |

As mensagens são texto novo na gaveta. A tela segue o porte da gaveta, e texto novo entra por card aprovado (regra da hierarquia).

## 10. Critérios para liberar a fase de produção (PROD-01)

A PROD-01 (plano no PR #78, ADR-062) **só começa** quando tudo isto estiver cumprido na homologação:
1. `fn_cotar_pedido_web` (200006), rota e views mergeadas.
   - pgTAP local verde (inclusive `search_path` com `pg_temp` por último, dono sem `LOGIN`/`BYPASSRLS`, `REVOKE`/`GRANT` e
     `versao_dados`), **paridade fechada** (8.2) verde e auditoria GOV-01 do diff.
   - Aplicadas na homologação pelo wrapper, com `conferir` igual à referência nova, por PR.
   - **Lista fechada de migrations** da produção no `producao.sh`: versões, **ordem, quantidade e hashes** (sai o "exatamente 5
     migrations" do plano de 04/12; a lista inclui a 200006 e a migration da decisão sobre a `vw_bairros_web` existente, ADR-067).
2. **Ação `deriva` implementada** (hoje só desenho, PR #83) e rodada no começo de cada etapa.
3. **Fatias 0 a 7** ligadas numa prévia da Vercel **apontando para a homologação** (seção 7), com E2E verde, inclusive os da seção 8,
   e uma semana do modo `sombra` sem diferença.
4. **Volta atrás ensaiada:** flag de volta e Instant Rollback, os dois testados na prévia.
5. **Chave secreta:** a da homologação girada depois dos testes. As travas de código e de bundle verdes, e o **teste de vazamento
   com chave-canário** (8.1) verde. A Preview da Vercel separada da produção, com o segredo limitado a branches confiáveis
   (VERCEL-ENV).
6. **TEST-6 resolvido:** o `npm run test:e2e` não roda mais contra a produção sem alvo explícito.
7. **SEG-02 pronta na homologação:** cupons fora da leitura pública.
8. **Inventário da produção**, só de leitura, feito e comparado (ADR-062). Backup: a pergunta foi respondida em 06/12 (**não há
   backup da plataforma**, ADR-066); no lugar, **dump lógico com ensaio de restauração aprovado** (plano PROD-01, seção 7).
9. **Erros internos com evidência de bloqueio:** para cada linha bloqueante da tabela 4.1 (configuração, schema, permissão, preço,
   desconhecido), um teste que prova que o envio foi **bloqueado** (o WhatsApp não abriu com itens e total, e o pagamento online não
   saiu), com a evidência guardada.
10. **Artefatos de E2E sem credenciais:** relatórios, traces, vídeos e capturas da homologação varridos (canário e chaves reais por
    prefixo), sem senha do painel (TEST-8) e sem chave secreta.
11. **Gates separados, cada um com OK próprio do Alfredo, nesta ordem:**
    - **deploy** do código da cotação na Production com `COTACAO_MODO=desligada` (nada muda para o cliente);
    - **chave de produção:** criar a `sb_secret_` da produção e pô-la só na Production (Sensitive), depois da PROD-01 aplicada;
    - **modo obrigatório:** `COTACAO_MODO=obrigatoria` na Production, só depois das fatias e da semana em `aviso`.
12. **Limitador (seção 3.1):** a migration do contador aplicada na homologação, com pgTAP, **teste de concorrência real** e
    rajada E2E verdes. E um dos dois:
    - **modo `ip`:** `IP_CABECALHO_CONFIAVEL` **aprovado no teste de falsificação** na hospedagem que vai servir a produção
      (HOST-01);
    - **modo `sem_ip`** (seção 3.1.1): limite global fixo na função (D9), com a revisão depois da primeira medição de
      tráfego real marcada no plano; sessão emitida pela rota dinâmica (D8), com os testes de cache verdes.

    Nos dois modos: teste de baldes esparsos verde; o estouro (429) e a falha passageira (503 `LIMITE_INDISPONIVEL`) levando
    à "Estimativa" sem bloquear o envio (D7); o erro de configuração do limitador bloqueando (500); teste de classificação
    da seção 3.1.4 verde.
13. **Gate da cobrança real (10/12):** antes da primeira cobrança real da taxa de R$ 0,99, confirmação da pizzaria registrada
    e tratamento contábil definido (seção 2.5). Não bloqueia o desenvolvimento nem a homologação.
14. **Gate da taxa (11/12, parecer do ChatGPT aceito pelo Alfredo):** `catalogo.lojas.taxa_servico = 0,99` conferido por
    leitura na homologação e na produção antes de habilitar a cotação (`default 0` cotaria sem a taxa).
15. **Gate da contenção (11/12):** contenção do balde global medida na homologação com commit síncrono, antes da integração
    da rota (seção 3.1.1, testes). Aplicar 200006 a 200008 na homologação para medir depende de OK separado.
16. **OK do Alfredo** para a PROD-01, por escrito.

## 11. Decisões pedidas ao Alfredo

Decididas pelo Alfredo em 06/12, depois do parecer do ChatGPT (GOV-01):

| # | Pergunta | Decisão (06/12) |
|---|---|---|
| D1 | Função nova `fn_cotar_pedido_web` (tradução de ids + frete, cupom, taxa e horário), sem mexer na `fn_cotar_pedido`? | **Sim**: migration 200006 com pgTAP; `search_path` especificado e testado, `pg_temp` por último; dono sem `LOGIN` e sem `BYPASSRLS`; `REVOKE` de `PUBLIC`/`anon`/`authenticated` na mesma transação do `GRANT` à `service_role`; `versao_dados` cobrindo preços, fichas, cupons, frete e horário; sem idempotência (só lê). Seção 2. |
| D2 | Cotação fora no modo `aviso`: o pedido pelo WhatsApp segue? | **Sim, restrito**: só indisponibilidade transitória comprovada aciona o aviso; configuração, schema, permissão, erro desconhecido e qualquer erro de preço bloqueiam o envio (**reconfirmado em 07/12: a D7 não muda isso**); na falha permitida o total da tela nunca aparece como confirmado. O 503 amplo vira a tabela de classificação. Seções 4 e 4.1. **08/12:** vale também para o limitador: o erro de configuração, permissão ou esquema dele é 500 que bloqueia (seção 3.1.4). |
| D3 | Cardápio do `catalogo` por views no `public`, com dono dedicado? | **Sim**: todas as views seguem o ADR-060 e entram na conferência e na `deriva`; nenhuma view expõe códigos de cupom nem permite enumeração; a validação do cupom fica só na cotação do servidor. Seção 5. |
| D4 | Ordem das fatias da seção 6 | **Sim**, como está; cupons junto com a SEG-02. |
| D5 | Separar as variáveis da Preview da Vercel (homologação) da Production (produção) antes de qualquer chave secreta | **Sim**; o Alfredo executa o passo a passo na Vercel e avisa; o Claude Code registra no ADR-064 e confere os logs da homologação. Card VERCEL-ENV. |
| D6 | Texto das mensagens de erro (seção 9) | **Sim**: card de texto/design, aprovado como os outros. |
| D7 | O que acontece quando o limitador estoura (ou falha)? | **Aprovada (07/12): o limitador NUNCA impede o pedido.** A cotação não é chamada, o app volta ao aviso com o total marcado como "Estimativa", e o pedido segue pelo WhatsApp, onde uma pessoa confirma. O bloqueio rígido fica só para erro de dados e de preço. Junto: limpeza dos contadores a cada chamada, com limite de tempo, sem `pg_cron`; teste com baldes esparsos; risco residual de saturação no Hobby registrado (3.1.2). Seções 3.1, 3.1.1 e 9. **A D2 não muda** (confirmado em 07/12, noite): a frase vale só para o limitador; erro de configuração, schema, permissão ou desconhecido na cotação continua bloqueando o envio (tabela 4.1). **Precisada em 08/12 (Alfredo):** estouro = 429 "Estimativa"; falha passageira = 503 `LIMITE_INDISPONIVEL` com a mesma "Estimativa"; configuração, permissão ou esquema do limitador = 500 que bloqueia, com log (seção 3.1.4). O 429 não é usado para falha. |
| D8 | (Gemini, 09/12) De onde sai o cookie da sessão do limitador? | **Decidida pelo Alfredo (09/12):** de uma **rota dinâmica** (`POST /api/pedido/sessao`) com `Cache-Control: private, no-store`; nunca de uma página que pode ficar em cache. Com teste ou verificação disso (seção 3.1.1). |
| D9 | (Gemini, 09/12) O limite global vem do ambiente ou fica na função? | **Decidida pelo Alfredo (09/12):** **fixo na função**, em constantes versionadas, como os outros limites; o ambiente não alimenta limites. **Global = 300 por minuto** (manhã de 09/12). Revisão prevista depois da primeira medição de tráfego real; mudança só por migration (seções 3.1.1 e 3.1.3). |
| D11 | (Gemini, 09/12) Cupom maior que o subtotal | **Regra do Alfredo (09/12, manhã, corrigida); **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**:** o desconto nunca passa do subtotal dos itens; frete e taxa de serviço (0,99) não são descontáveis (piso = frete + taxa, como hoje). `CHECK`s em `catalogo.cupons` (percentual 1 a 99, valor fixo >= 0; corrigido em 11/12) obrigatórios na fatia de cupons com a SEG-02. Card CUP-01 (mensagem do WhatsApp com teto). Seção 2.1 e paridade 8.2 (P-CUP-1 a 3). |
| D12 | (Alfredo, 09/12, tarde) De onde vem o "agora" da cotação? | **Só do servidor:** nenhum campo da requisição escolhe "agora". O `p_agora` sai da `fn_cotar_pedido_web`; o tempo vem de `public.fn_cotacao_agora()`, trocada só no banco local dos testes. A rota tem esquema estrito (campo desconhecido = 400). Seção 2.2. |
| D13 | (Alfredo, 09/12, tarde) Cupom parametrizável | **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada):** por loja, com categoria, pedido mínimo e ativo. Na cotação entram `categoria`, `tipo`, `valor`, `pedido_minimo`, `ativo` `valido_ate` (**validade obrigatória**, seção 2.4). **Categorias (09/12, noite; decisão do produto em 10/12; Bebida em 10/12, madrugada): Pizza (percentual), Bebida e Delivery (frete grátis ou desconto fixo só no frete, nunca acima do frete: regra própria do Alfredo).** **10/12, regras de cupom = decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada) (seção 2.4):** Pizza só na pizza de maior valor (uma unidade, teto no preço dela); Bebida só desconto, sem item grátis; `CHECK` de 1 a 99 nos cupons de produto; **Bebida = `categoria_produto = 'bebida'`, sem migration**, rótulo "Bebida" no painel (hoje as 12 bebidas são refrigerantes; gate de marcador próprio por migration nova antes de bebida que não seja refrigerante ou de tela de produtos, seção 2.4 b); sem item elegível = `CUPOM_INVALIDO` com mensagem fixa; pedido mínimo do cupom com mensagem própria; validade obrigatória, com 30 dias, 50 usos e R$ 30,00 só como sugestões do painel; pedido mínimo sobre o subtotal de produtos antes do desconto; combos e itens de combo fora; limites de uso fora do ARQ-07. Taxa de 0,99: regra de produto, cobrada do cliente final, sem mensalidade ao lojista, em linha separada e nunca descontada; sem acordo escrito nem tratamento contábil definido nesta etapa; **gate da cobrança real**, que não bloqueia o desenvolvimento (seção 2.5). Códigos `CUPOM_INVALIDO` e `CUPOM_PEDIDO_MINIMO`: **propostas** (seção 9). A 10ª pizza grátis é o FID-01, não cupom. Taxa de 0,99 e qualquer taxa de pagamento nunca descontadas. CPF fora do modelo. Um cupom por pedido; desconto só no valor da categoria; frete e taxa (0,99) nunca descontados por cupom de produto; o Delivery abate só o frete. **O limite de uso não entra no ARQ-07** (a cotação é sem memória e não consome cupom): depende do modelo de pedidos e do ADM-CUPONS, e o limite por cliente também da identificação do cliente e da LGPD. Multi-tenant = só `loja_id`; SaaS segue hipótese (ADR-071). Seção 2.3. |
| D10 | (Gemini, 09/12) O teste da virada do minuto depende do relógio? | **Decidida pelo Alfredo (09/12):** **não**; o teste injeta o tempo (`limites.janela_atual()` trocada no banco local, relógio por parâmetro na rota). L14 a L17. |

Decisão de 07/12 (Alfredo), já aplicada:
- nenhum cabeçalho de IP é usado sem um teste de falsificação aprovado;
- se nenhuma hospedagem tiver um cabeçalho confiável, vale o limitador sem IP (3.1.1), que não depende de hospedagem.

### 11.1 Perguntas ao dono da pizzaria (fechadas em 10/12)

**10/12, manhã:** as perguntas 1, 2, 5, 6 e 7 foram **fechadas como decididas**, por **decisão do produto (Alfredo, 10/12; sem confirmação da pizzaria registrada)**. As alternativas originais
ficam abaixo como histórico.

| Pergunta | Decisão (10/12) |
|---|---|
| 1. Pizza: sobre quais pizzas? | (b) **uma só, a de maior valor** (seção 2.4 a) |
| 2. Refrigerante: como é o desconto? | **só desconto no valor do item, sem item grátis**; categoria do cupom `bebida`, rótulo "Bebida", sem migration (10/12, madrugada); hoje só há refrigerantes; gate do marcador próprio antes de outra bebida ou da tela de produtos (seção 2.4 b) |
| 5. Validade, limite de usos, pedido mínimo | validade **obrigatória**; pedido mínimo é **campo do cupom**; os números são editáveis no painel (30 dias, R$ 30,00 e 50 usos são sugestões); **limites de uso fora do ARQ-07** |
| 6. Combos | (a) **combos e itens de combo fora** |
| 7. Identificação do cliente | **fora do ARQ-07**: depende do modelo de pedidos e de identificação com gate de LGPD (base legal, retenção, exclusão). **CPF fora do modelo** |

**Histórico: texto das perguntas (09/12, noite):**

**Eram abertas:**

- **1. Cupom de Pizza (percentual): vale sobre quais pizzas do pedido?**
  - (a) todas as pizzas do pedido;
  - (b) só uma pizza: a de maior valor;
  - (c) só uma pizza: a de menor valor;
  - (d) outra regra (qual?).
- **2. Cupom de Refrigerante: como é o desconto?**
  - (a) percentual sobre os refrigerantes do pedido;
  - (b) valor fixo em reais, nunca acima do valor dos refrigerantes;
  - (c) um refrigerante grátis (qual: o mais barato, um tamanho fixo ou outro?);
  - (d) outra forma (qual?).
- **5. Validade, limite de usos e pedido mínimo (uma resposta para cada):**
  - validade: (a) data de início e de fim; (b) só data de fim; (c) sem validade;
  - limite de usos: (a) total por cupom; (b) por cliente (ver a 7); (c) os dois; (d) sem limite;
  - pedido mínimo: (a) sim, um valor por cupom; (b) não.
- **6. O cupom de categoria vale para itens dentro de combos?**
  - (a) não: item de combo nunca recebe desconto de cupom;
  - (b) sim, só sobre a parte do preço do combo que é da categoria (a pizzaria diz como dividir);
  - (c) sim, sobre o combo inteiro, se ele tiver um item da categoria;
  - (d) outra regra (qual?).
- **7. Se houver limite por cliente, como identificar o cliente?**
  - (a) pelo telefone do WhatsApp do pedido;
  - (b) por uma conta (login) do cliente no site;
  - (c) não ter limite por cliente, só limite total por cupom;
  - (d) outro meio (qual?).
  - **CPF não é opção** (decisão do Alfredo): é dado pessoal e exige decisão de LGPD. As opções (a) e (b) também
    precisam de base legal, prazo de guarda e pedido de exclusão definidos antes (seção 2.3).

**Resolvidas sem a pizzaria:**

- **3. O desconto fixo de entrega nunca passa do frete?** Sim. É **regra do Alfredo**, aplicada na seção 2.3.
- **4. A taxa de R$ 0,99 é a taxa de pagamento?** Vira **nota**: seja qual for o nome, a taxa de 0,99 e qualquer taxa de
  pagamento **nunca** são descontadas (seção 2.3).

**Texto não confirmado (09/12, noite).** O Alfredo colou "respostas" às perguntas 1 a 5. Elas são um texto genérico
gerado por outra IA, **não da pizzaria**. Ficam registradas só como **texto não confirmado**:
- a D13 **não muda** por causa delas;
- o texto fala em **limite por CPF**, e CPF não entra no modelo (acima);
- o texto fala em **"multi-tenant SaaS"**, que continua **hipótese** (ADR-071 do cofre), não premissa. Multi-tenant aqui é
  só o `loja_id` (seção 2.3).

O texto integral não foi copiado para este documento, porque não vale como resposta.

Desde 10/12, as seções 2.3 e 2.4 são decisão do produto (Alfredo; sem confirmação da pizzaria registrada). Nenhuma
migration de cupom entra neste PR: a fatia de cupons vem em PR próprio, com a SEG-02, com a categoria `bebida` para o cupom
"Bebida" (decidida em 10/12, madrugada) e o gate da seção 2.4 b.

## 12. PRs previstos (cada um sem merge até o OK)

1. Card VERCEL-ENV (só documento) e decisões D1 a D6 registradas (este PR, revisão de 06/12).
2. Migration 200006 `fn_cotar_pedido_web` + pgTAP local + paridade fechada (8.2) (migration **não aplicada**) → GOV-01 → aplicar na
   homologação pelo wrapper.
3. Migration do limitador (`limites.cotacao_janela` com `chave` por tipo de balde + `fn_limite_cotacao` + limpeza; serve aos modos
   `ip` e `sem_ip`) + pgTAP + teste de concorrência real
   (migration **não aplicada**) → GOV-01 → homologação pelo wrapper.
4. `supabaseSecreto.ts` + rota + tabela de classificação (4.1) + limitador (3.1 e 3.1.1) + unitários + travas de código e de bundle +
   teste de vazamento com chave-canário (8.1) (flag `desligada`).
5. Lançador: entrada "servidor" do KeePassXC com as travas da seção 7; DEV-HOMOLOG junto.
6. Botão de envio com cotação (modos `sombra`/`aviso`), `passos.ts` adaptado (regra 3, avisado), E2E da seção 8.
7. Views do `catalogo` + `cardapioCatalogo.ts` + equivalência por fatia; uma fatia por PR.
8. Modo `obrigatoria`, pronto para a P3e.

**Riscos principais:**
- **A tela e o banco divergirem num caso que a equivalência não cobriu.** Mitigação: o modo `sombra` antes de qualquer bloqueio.
- **Popup bloqueado no celular.** Mitigação: `location.assign` e um E2E no perfil de celular.
- **A chave secreta escapar para o navegador.** Mitigação: um só arquivo, `server-only` e a varredura do bundle.
- **Uma prévia falar com a produção.** Mitigação: D5 (VERCEL-ENV) e segredo de Preview só em branches confiáveis.
- **Um erro interno virar pedido com preço não conferido.** Mitigação: D2 restrita (tabela 4.1, na dúvida bloqueia) e o critério 9
  da seção 10.
- **Cabeçalho de IP falsificável numa hospedagem nova.** Mitigação: lista fechada por hospedagem, recusa quando o cabeçalho falta, e
  teste na prévia da hospedagem antes de entrar na lista (seção 3.1).

## 13. Hospedagem (HOST-01, 07/12): o que muda neste plano

O Alfredo pretende sair da Vercel por causa do plano Hobby (comparação em `docs/arquitetura/host-01-hospedagem.md`). **08/12:**
a direção candidata, **pendente de experimento**, é o **Cloudflare Workers** (com OpenNext), a Vercel fica só para
homologação e E2E, e o Vercel Pro é o plano B. Neste plano:
- **Cabeçalho do IP:** `IP_CABECALHO_CONFIAVEL` por hospedagem (seção 3.1), **só depois do teste de falsificação aprovado**
  na hospedagem (o teste 6 do experimento da Cloudflare está na HOST-01, seção 6; a Netlify foi descartada em 08/12). Sem teste aprovado, vale o limitador sem
  IP (3.1.1). O valor da produção é conferido na hospedagem nova antes do critério 12 da seção 10.
- **Variáveis por ambiente (D5):** o isolamento produção × prévia exigido para a Vercel (VERCEL-ENV) vale igual na hospedagem nova:
  - a prévia aponta só para a homologação;
  - o segredo da prévia fica só em branches confiáveis;
  - a produção fica sem chave secreta até o gate da seção 10.
- **Volta atrás (seção 6):** o "Instant Rollback da Vercel" vira o mecanismo equivalente da hospedagem escolhida, ensaiado na
  prévia dela.
- **Gates de deploy (seção 10, critério 11):** valem para a hospedagem que estiver servindo a produção no dia. Uma troca de
  hospedagem no meio das fatias reinicia a semana de `sombra`.
- **Ordem:** a migração de hospedagem é **separada** da fase de produção do banco (PROD-01). Não acontecem no mesmo dia nem no
  mesmo PR.
