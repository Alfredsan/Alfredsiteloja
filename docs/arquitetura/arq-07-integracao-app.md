# ARQ-07: integração da cotação no app (plano, sem código)

> **Autor:** Claude Code. **Estado:** plano, **nada implementado**. 05/12/2026, pedido pelo Alfredo depois do fechamento da Fase 1 na
> homologação (ADR-065 do cofre).
> **Parte de:** `docs/arquitetura/arq-07-plano.md` (v2, com o parecer GOV-01), `ddl-alvo.md` e o que foi provado na homologação
> (`lyxlfhoajxqsdxodlqph`).
> **Produção:** nada aqui toca a produção. A fase de produção do banco (PROD-01) só começa depois dos critérios da seção 10.

## 0. Resumo em cinco linhas

1. O navegador continua calculando o total **só para mostrar**. O total que vale sai do banco, por uma rota do servidor.
2. Uma função nova no banco (`fn_cotar_pedido_web`) junta a `fn_cotar_pedido`, que já existe e só cota os itens, com o frete, o
   cupom, a taxa de serviço, o pedido mínimo e o horário. O app faz **uma chamada só**.
3. O "Enviar no WhatsApp" passa a cotar antes de abrir o WhatsApp. Se o total do servidor for diferente do da tela, o cliente vê o
   total novo e confirma de novo.
4. O cardápio passa a ler do `catalogo` **por fatias**, cada uma com chave liga/desliga no servidor e volta atrás testada. O `public`
   continua lá, intacto, até a última fatia (expandir e depois contrair).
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

**Proposta (D1):** uma função nova, que **não muda** a `fn_cotar_pedido` já aplicada e auditada:

```sql
-- Proposta, não aplicada. Primeiro em Postgres local (pgTAP), depois na homologação, pelo wrapper.
public.fn_cotar_pedido_web(
  p_itens        jsonb,        -- ids do APP: [{ produto_id, quantidade, selecoes: [{ grupo_id, opcao_id }] }]
  p_modalidade   text,         -- 'ENTREGA' | 'RETIRADA'
  p_bairro_id    text,         -- id do app; obrigatório na entrega
  p_cupom        text,         -- digitado ou null
  p_agendamento  timestamptz,  -- null = agora
  p_agora        timestamptz default null  -- só testes; a rota nunca preenche
) returns jsonb
-- security definer, search_path fixo, stable; EXECUTE só para service_role (igual à fn_cotar_pedido)
```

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
     `CUPOM_INVALIDO`;
   - taxa de serviço da `catalogo.lojas`, só se houver linha;
   - horário e agendamento pelas faixas de `catalogo.horarios`, no fuso da loja (`LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`);
   - modalidade que a loja não atende dá `MODALIDADE_INDISPONIVEL`.
5. **Devolve** `{ ok, linhas, subtotal_centavos, desconto_centavos, frete_centavos, taxa_servico_centavos, total_centavos,
   versao_dados }`. As linhas voltam com os **ids do app**, para a tela casar linha a linha.

**Por que no banco, e não na rota:** é a decisão do ADR-042 (a autoridade do preço é do PostgreSQL), e a tradução e a soma ficam na
mesma transação de leitura. Quando o cardápio todo vier do `catalogo` (seção 5), o app passa a mandar os códigos canônicos, e o passo
2 vira identidade. Ele sai por migration, com ADR.

**Alternativa recusada:** a rota traduzir os ids lendo o `mapeamento_legado` com a chave secreta e chamar a `fn_cotar_pedido`. Seriam
duas idas ao banco, a regra do frete e do cupom em TypeScript (contra o ADR-042) e mais superfície para a chave secreta.

## 3. Onde o app chama (só no servidor)

| Peça | Arquivo (novo) | Regra |
|---|---|---|
| Cliente com a chave secreta | `src/lib/servidor/supabaseSecreto.ts` | `import 'server-only'`; **único** arquivo que lê `SUPABASE_SECRET_KEY`; exporta só `cotarPedido(entrada)`, que chama o RPC `fn_cotar_pedido_web` com `p_agora` sempre nulo; sem sessão, sem cookie, `cache: 'no-store'` |
| Rota | `src/app/api/pedido/cotacao/route.ts` | `POST`; valida o corpo como na seção 5 do `arq-07-plano.md` (32 KB lidos com limite, esquema estrito, inteiros finitos, preço, total ou taxa no corpo → 400); chama `cotarPedido`; responde 200 (`ok: true`), 422 (`ok: false` + código), 503 (sem chave, rede ou erro do banco: "cotação indisponível", sem vazar a mensagem do banco), 429 (limite por IP) |
| Limite por IP | tabela e função no Supabase (seção 5 do plano v2) | 30 cotações por minuto por IP, antes da P3e |
| Chave liga/desliga | `src/lib/servidor/flags.ts` | lê `COTACAO_MODO` e `CARDAPIO_FONTE` (seção 6), **sem** `NEXT_PUBLIC_` |

- **Travas no código:**
  - um teste falha se algum arquivo fora de `src/lib/servidor/` citar `SUPABASE_SECRET_KEY` ou `service_role`;
  - outro procura o **prefixo e o valor** da chave em `.next/static/**` depois do `build` e falha se achar.
- **Logs** só com o código de recusa, a quantidade de itens, o `total_centavos`, a duração e o modo da flag. Sem nome, telefone,
  endereço nem cupom digitado.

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
6. **503 (cotação fora):**
   - no modo `aviso`, segue como hoje (total da tela), com a linha "total sujeito a confirmação da loja" na mensagem e um log;
   - no modo `obrigatoria` (necessário para a P3e), o pagamento online não sai, e o WhatsApp sai **sem total**, com "a loja confirma
     o total".
   - Ninguém fica sem conseguir pedir.
7. O **"Copiar mensagem"** segue a mesma regra: copia depois da cotação, com o total do servidor.

**Testes existentes que mudam:**
- `tests/e2e/passos.ts` lê o `href` do link "Enviar no WhatsApp" sem clicar. Com o botão, esse passo passa a interceptar a
  navegação para `wa.me` e ler a URL.
- **Regra 3:** é troca de mecanismo, não afrouxamento. Vai avisada no PR, com a mesma conferência do texto da mensagem.

## 5. O cardápio lendo do `catalogo` sem quebrar o que existe

**Hoje:**
- `carregarCardapio()` (`src/lib/dados.ts`) lê o `public` pelo PostgREST, com a chave pública. Com erro, cai no `cardapio.json`
  (OBS-01).
- O `catalogo` **não é exposto** pela API (406 `PGRST106`), e deve continuar assim.

**Proposta:** views de leitura no `public`, no padrão da `vw_bairros_web` (ADR-060):
- dono dedicado sem `BYPASSRLS`, só colunas da vitrine, só itens ativos e só o preço `WEB` vigente;
- nenhum custo, repasse ou preço de outro canal;
- `SELECT` para `anon` e `authenticated`;
- exemplos: `vw_categorias_web`, `vw_produtos_web` (com `preco_a_partir` já calculado pela regra da função), `vw_grupos_web`,
  `vw_opcoes_web`, `vw_cupons_web` (só o que a tela precisa; ver SEG-02) e `vw_loja_web`.

**No app:** `src/lib/cardapioCatalogo.ts` (novo) lê as views e monta o **mesmo tipo `Cardapio`** do `cardapio.json`. Nenhum
componente muda. O `carregarCardapio()` escolhe a fonte pela flag `CARDAPIO_FONTE` (seção 6).

**Regra da troca:** uma fatia só liga quando o **teste de equivalência** dela der zero diferença:
- o `Cardapio` montado do `public` é comparado com o montado do `catalogo`, na mesma homologação;
- as diferenças aceitas ficam numa lista fechada, por ADR. Exemplo: preço por sabor e tamanho, onde o `catalogo` é a fonte nova.

**O que não muda:** o `cardapio.json` continua como reserva da **vitrine**, mas **nunca** serve para cotar (seção 3: cotação sem
banco = 503).

## 6. Migração em fatias, com chave liga/desliga e volta atrás

**Chaves**, variáveis só do servidor na Vercel, por ambiente:
- `COTACAO_MODO` = `desligada` | `sombra` | `aviso` | `obrigatoria`;
- `CARDAPIO_FONTE` = `public` | `catalogo:<fatias>`, por exemplo `catalogo:bairros,bebidas`.

| Fatia | O que liga | Como se vê que deu certo | Volta atrás |
|---|---|---|---|
| 0 | Função, rota e views na homologação; flags `desligada` e `public` | pgTAP local verde; E2E da homologação 127/127 + os novos | Nada a voltar: não muda a tela |
| 1. Sombra | `COTACAO_MODO=sombra`: o botão segue como hoje, e a cotação roda em paralelo, sem bloquear; o servidor registra igual ou diferente | Uma semana sem diferença entre tela e servidor (log só com códigos e totais) | Flag `desligada` |
| 2. Bairros | `CARDAPIO_FONTE=catalogo:bairros` (`vw_bairros_web`, já existente) | Equivalência dos 10 bairros; frete igual | Flag `public` |
| 3. Cupons | Vem com a **SEG-02**: a lista de cupons sai da leitura pública, e a validação passa à cotação | Cupom inativo não aparece em lugar nenhum; mesmo código para inexistente e inativo | Flag e migration de volta testada |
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
- **No `.env.local`: nunca.** O `npm run dev` lê o `.env.local`, que aponta para a produção (TEST-6). Sem chave secreta ali, a cotação
  local fica 503, e é o esperado. Para usar a cotação localmente:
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
   agendamento, com `p_agora` fixo.
3. Segurança:
   - `anon` e `authenticated` não executam;
   - `search_path` fixo;
   - nenhuma escrita (tabelas iguais antes e depois);
   - a saída não tem custo, repasse nem preço de outro canal.

**Equivalência TypeScript × SQL** (o teste 1 do plano v2):
- carrinhos de semente fixa mais os casos-limite;
- a tela (centavos) e a função dão o mesmo em cada linha e no total;
- roda contra o Postgres local com a staging, e também na homologação pela rota.

**Unitários da rota**, com o `cotarPedido` falso:
- 400 para corpo inválido e para preço no corpo;
- 422 repassado;
- 503 sem chave, sem rede ou com erro do banco, sem vazar a mensagem;
- a resposta só tem as chaves permitidas;
- o limite de 32 KB.

**E2E novos, só contra a homologação** (`tests/e2e-homolog/` ou `tests/e2e/` pulados sem a flag):
| Caso | O que prova |
|---|---|
| Pizza de 2 sabores (Atum + Frango com Cream Cheese, o caso medido na re-carga) | A mensagem do WhatsApp sai com 56,00: o maior, não a soma |
| Combo com sabores e bordas | Preço fechado; as escolhas não somam |
| Bebida, entrega com frete do bairro, retirada com frete 0 | Total igual ao da tela |
| Cupom percentual, valor e frete; cupom inativo | `CUPOM_INVALIDO` igual para inexistente e inativo |
| Preço adulterado no `localStorage` do carrinho | O servidor ignora: a mensagem sai com o total certo, e a tela mostra "o total mudou" |
| 31 itens; 21 unidades | Aviso antes de enviar, sem chamar a rota (e a rota recusa se chamada direto) |
| POST direto à rota com `preco`/`total` no corpo | 400 |
| Chamada direta ao RPC com a chave pública | Recusa (`anon` não executa) |
| Código servido ao navegador | Sem `sb_secret_` e sem o valor da chave (estende o `conferir-ref.ts`) |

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
| `PEDIDO_MINIMO`, `BAIRRO_INVALIDO`, `MODALIDADE_INDISPONIVEL`, `LOJA_FECHADA`, `AGENDAMENTO_INVALIDO`, `CUPOM_INVALIDO` | Regras da loja | As mensagens que a tela já tem para esses casos | Log comum |
| `ENTRADA_INVALIDA`, `LOJA_INVALIDA`, `CANAL_INVALIDO`, 400 | Defeito do app ou adulteração | "Não deu para conferir o pedido. Recarregue a página." | Log de alerta |
| 503, 429 | Infra ou limite | Seção 4, passo 6; 429 = "Muitas tentativas, aguarde um minuto." | Log |

As mensagens são texto novo na gaveta. A tela segue o porte da gaveta, e texto novo entra por card aprovado (regra da hierarquia).

## 10. Critérios para liberar a fase de produção (PROD-01)

A PROD-01 (plano no PR #78, ADR-062) **só começa** quando tudo isto estiver cumprido na homologação:
1. `fn_cotar_pedido_web`, rota e views mergeadas.
   - pgTAP local verde, equivalência verde e auditoria GOV-01 do diff.
   - Aplicadas na homologação pelo wrapper, com `conferir` igual à referência nova, por PR.
2. **Ação `deriva` implementada** (hoje só desenho, PR #83) e rodada no começo de cada etapa.
3. **Fatias 0 a 7** ligadas numa prévia da Vercel **apontando para a homologação** (seção 7), com E2E verde, inclusive os da seção 8,
   e uma semana do modo `sombra` sem diferença.
4. **Volta atrás ensaiada:** flag de volta e Instant Rollback, os dois testados na prévia.
5. **Chave secreta:** a da homologação girada depois dos testes. As travas de código e de bundle verdes. A Preview da Vercel separada
   da produção.
6. **TEST-6 resolvido:** o `npm run test:e2e` não roda mais contra a produção sem alvo explícito.
7. **SEG-02 pronta na homologação:** cupons fora da leitura pública.
8. **Inventário da produção**, só de leitura, feito e comparado (ADR-062), e a **pergunta do backup da plataforma respondida**.
9. **OK do Alfredo** para a PROD-01, por escrito.

## 11. Decisões pedidas ao Alfredo

| # | Pergunta | Recomendação |
|---|---|---|
| D1 | Função nova `fn_cotar_pedido_web` (tradução de ids + frete, cupom, taxa e horário), sem mexer na `fn_cotar_pedido`? | Sim (seção 2) |
| D2 | Cotação fora (503) no modo `aviso`: o pedido pelo WhatsApp segue com "total sujeito a confirmação"? | Sim; ninguém fica sem pedir |
| D3 | Cardápio do `catalogo` por views no `public`, com dono dedicado (padrão `vw_bairros_web`), e não lido pelo servidor com a chave secreta? | Views (privilégio mínimo; a vitrine não precisa da chave secreta) |
| D4 | Ordem das fatias da seção 6 | Como está; cupons junto com a SEG-02 |
| D5 | Separar as variáveis da Preview da Vercel (homologação) da Production (produção) antes de qualquer chave secreta | Sim; card novo (VERCEL-ENV), antes da fatia 0 |
| D6 | Texto das mensagens de erro (seção 9) | Card de texto/design, aprovado como os outros |

## 12. PRs previstos (cada um sem merge até o OK)

1. Card VERCEL-ENV (só documento) e decisões D1 a D6 registradas.
2. `fn_cotar_pedido_web` + pgTAP local + equivalência (migration **não aplicada**) → GOV-01 → aplicar na homologação pelo wrapper.
3. `supabaseSecreto.ts` + rota + unitários + travas de código e de bundle (flag `desligada`).
4. Lançador: entrada "servidor" do KeePassXC com as travas da seção 7; DEV-HOMOLOG junto.
5. Botão de envio com cotação (modos `sombra`/`aviso`), `passos.ts` adaptado (regra 3, avisado), E2E da seção 8.
6. Views do `catalogo` + `cardapioCatalogo.ts` + equivalência por fatia; uma fatia por PR.
7. Modo `obrigatoria`, pronto para a P3e.

**Riscos principais:**
- **A tela e o banco divergirem num caso que a equivalência não cobriu.** Mitigação: o modo `sombra` antes de qualquer bloqueio.
- **Popup bloqueado no celular.** Mitigação: `location.assign` e um E2E no perfil de celular.
- **A chave secreta escapar para o navegador.** Mitigação: um só arquivo, `server-only` e a varredura do bundle.
- **Uma prévia falar com a produção.** Mitigação: D5.
