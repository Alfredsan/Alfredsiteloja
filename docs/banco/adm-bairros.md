# ADM-BAIRROS: bairros e taxas no painel, mais o script de ativação (só desenho)

> **Autor:** Claude Code, 07/12/2026, a pedido do Alfredo. **Só documento:** nada foi implementado, nenhuma migration foi
> escrita e nada mudou no Supabase.
>
> **Decisão do Alfredo (07/12):** aprovado o **mínimo** proposto no cofre
> (`10 Produto/especificacoes/bairros-v2.0-comparacao-e-precondicoes.md`, seção da tarde de 07/12):
> - **taxa entre zero e o teto de R$ 50,00**, no banco e no servidor;
> - **histórico de quem mudou e quando**;
> - **bairro nasce inativo**, e a **ativação é uma ação própria, com confirmação**.
>
> A tela entra **depois das fatias da cotação** (ARQ-07, PR #87). Até lá, a ativação dos 33 bairros da expansão é feita
> **pelo Alfredo, por script auditado, a pedido do proprietário** (seção 3, só desenho).
>
> **Decisões do Alfredo (08/12), aplicadas nesta revisão:**
> - **taxa PRÓPRIA e obrigatória (`NOT NULL`)** em todo bairro. A condição de polo sai do `CHECK`, e o **polo fica fora
>   desta fatia** (seção 2.1);
> - a **role dona da tabela de histórico é separada** da role das funções, e um teste prova que a dona não faz `UPDATE`
>   nem `DELETE` (seção 2.1);
> - **controles completos das funções `SECURITY DEFINER`** (seção 2.4);
> - **proposta para fechar o caminho antigo de escrita** em `public.bairros` por `public.admins` (seção 2.5).
>
> **Decisões do Alfredo (08/12, tarde):**
> - **esperar a mudança de leitura do site** (seção 2.5);
> - **trava:** a ativação de bairros (a tela e o script dos 33) **só entra depois que o site ler a `vw_bairros_web`**
>   (seções 2.5 e 3);
> - a pergunta "se os 10 bairros atuais não têm polo, o que a materialização faz?" está respondida na seção 2.1, com o
>   teste B16 (taxa bairro a bairro, antes e depois).
>
> Continua **só documento**: nada foi implementado nem aplicado.

## 1. O que existe hoje (lido em 07/12, sem mudar nada)

- **Painel:** não há tela de bairros. A aba "Bairros e taxas" do `CabecalhoAdmin` aparece apagada, e as tarefas 014
  (servidor) e 015 (tela) estão sem código.
- **Banco:**
  - `public.bairros` tem `taxa >= 0` sem teto e `ativo` com default `true`;
  - `catalogo.bairros` não tem nenhum `check` na taxa e também tem `ativo` com default `true`;
  - não há coluna de autoria nem histórico.
- **Quem é admin na homologação** (contagem feita em 07/12, só leitura, **sem e-mails**):

  | Fonte | Linhas | Com usuário do Auth existente |
  |---|---|---|
  | `public.admins` | 1 | 1 |
  | `catalogo.membros_loja` ativos (qualquer papel) | 0 | — |
  | `auth.users` (total) | 1 | — |

  Ou seja, a homologação tem **um** usuário no Auth, e ele é o admin. Pelo `public.admins`, ele pode alterar
  `public.bairros` direto pela API (RLS "admin altera / insere / apaga"). **Nenhum usuário tem papel `dono` no `catalogo`**,
  então a `salvar_loja` e as funções futuras com o padrão dela hoje recusariam todo mundo na homologação. Isso precisa ser
  resolvido (por migration ou seed revisado, com OK) antes do item 2.3.
  A **produção não foi lida.**
- **Bairros:** a homologação tem 10 em cada tabela, todos ativos. Os 33 da expansão (v2.0) **ainda não existem** no banco.

## 2. O mínimo aprovado (vira migration e código só com OK, primeiro na homologação)

### 2.1 Banco (`catalogo.bairros`, o modelo que a cotação lê)

**Taxa própria, obrigatória (decisão de 08/12).**
- Hoje o `catalogo.bairros` tem o `CHECK bairros_taxa_so_no_polo`: o bairro **sem** polo tem taxa, e o **vizinho** (com
  `polo_id`) tem `taxa` nula e herda a do polo. A `vw_bairros_web` faz `coalesce(p.taxa, b.taxa)`, que dá **preferência à
  taxa do polo**.
- A migration nova, numa transação só:
  1. **pré-checagem, sem conserto silencioso:** se algum bairro (ou polo) tiver taxa fora de 0 a 50,00, ela para com
     a lista dos códigos. Nada é cortado para caber;
  2. **materializa a taxa herdada:** cada vizinho com `taxa` nula recebe a taxa **atual** do polo dele (o preço que o
     cliente já vê não muda). Cada linha grava uma entrada no histórico com `origem = 'migration'` e
     `autor = 'migration:<nome do arquivo>'`;
  3. `drop constraint bairros_taxa_so_no_polo`;
  4. `alter column taxa set not null` e `add constraint bairros_taxa_faixa check (taxa >= 0 and taxa <= 50.00)`. O teto
     fica numa constante da migration; mudar o teto é por PR;
  5. `ativo boolean not null default false`. Os bairros que já existem mantêm o valor de hoje;
  6. colunas `atualizado_por uuid` e `atualizado_em timestamptz`, preenchidas **só pelas funções** (2.4).

**E se os 10 bairros atuais não têm polo? (pergunta do Alfredo, 08/12)**
- **Evidência medida 1 (08/12, noite, leitura autorizada pelo Alfredo de um único arquivo local, a exportação
  `bairros_rows.sql` do `public.bairros`, de 06/12):**
  - **colunas:** `id, posicao, cidade, nome, taxa, ativo, loja_id`. **Não há coluna de polo** no `public.bairros`;
  - **10 bairros**, todos `ativo = true`, todos da mesma loja (`…0001`);
  - **taxas** (R$): r1 Bela Aurora 3,00 · r2 Alto Boa Vista 8,00 · r3 Bandeirantes 7,00 · r4 Campo Grande 8,00 · r5 Itacibá
    9,00 (Cariacica); r6 Glória 12,00 · r7 Praia da Costa 15,00 · r8 Itapuã 15,00 (Vila Velha); r9 Jardim da Penha 18,00 ·
    r10 Praia do Canto 18,00 (Vitória). Todas dentro de 0 a 50,00.
  - **Leitura:** a fonte da carga não tem polo, e todos os 10 têm taxa própria. Isso não prova o estado do `catalogo`
    na homologação: para isso, a evidência 2.
- **Evidência medida 2 (ação `contar-bairros`, OK do Alfredo em 09/12):** as contagens no `catalogo.bairros` da
  homologação, pela ação descrita logo abaixo. Resultado na seção "Resultado da contagem (09/12)".
- **Nesse caso, o passo 2 (materializar) não muda nenhuma linha:** o `update … where polo_id is not null and taxa is null`
  afeta 0 linhas e não grava nada no histórico. O passo existe para o caso de haver algum vizinho (por exemplo, se os 33
  da expansão entrarem antes desta migration com polo). Hoje ele é um passo vazio, e isso tem de aparecer no relatório.
- **Passo 0, novo (pré-checagem que informa, dentro da migration):** antes de tudo, a migration conta e mostra:
  quantos bairros há, quantos têm `polo_id`, quantos têm `taxa` nula. Ela **para** se:
  - houver bairro **sem** polo e com `taxa` nula (o `CHECK` atual não deixa, mas a migration não confia nisso);
  - houver vizinho cujo polo tenha `taxa` nula ou esteja em outra loja;
  - a contagem de linhas materializadas no passo 2 for diferente da contagem de vizinhos com `taxa` nula do passo 0.
- **Ação `contar-bairros` (implementada em 09/12 com o OK do Alfredo; rodar UMA vez na homologação):**
  - `scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]`, **só homologação** (`producao contar-bairros`
    recusa antes de ler qualquer coisa), sem ref digitado (só lê);
  - **travas antes de conectar** (recusa = código 9): `origin` = repositório oficial (as duas formas da URL); HEAD num
    ramo, igual ao `origin/<ramo>` e ao remoto (`git ls-remote`), depois de um `git fetch`; árvore limpa; o SQL e o
    `SHA256SUMS` no git; o SHA-256 do SQL **no commit** igual ao da linha única do `SHA256SUMS`; registro gravável.
    **Desvio da proposta de 08/12 (que pedia o ramo `main`):** a ação roda antes do merge, então a trava exige o ramo
    **publicado** (HEAD = remoto), não a `main`; o commit e o ramo vão para o registro. Depois do merge, o mesmo vale
    para a `main`;
  - roda uma **cópia tirada do commit** (`git show HEAD:…`), não a cópia de trabalho, por
    `psql -X -q -A -t -F '|' -v ON_ERROR_STOP=1`; o próprio SQL abre `begin transaction read only`, com
    `statement_timeout` de 10 s, e termina em `rollback`;
  - imprime **só** as três contagens e o SHA-256 do SQL. Saída do psql fora do formato `n|n|n` = código 11, e nada dela
    aparece; falha do psql = o código dele, com a URL mascarada; uma linha no registro (`REGISTRO_CORRECOES`, fora do
    repositório) com ramo, commit, SHA-256 do SQL e do wrapper, contagens e código;
  - **testes:** `scripts/banco/testar-contagem.sh` (docker falso, 29 casos: produção recusada, travas de git e do hash,
    flags do psql, saídas fora do formato, senha nunca impressa) e `scripts/banco/testar-contagem-pg.sh` (Postgres 17
    **local** e descartável, 6 casos: o arquivo de verdade dá `0|0|10` e `1|1|10`; **INSERT, UPDATE e DELETE dentro da
    transação do arquivo falham** com "cannot execute … in a read-only transaction" e a tabela fica igual; o
    `statement_timeout` cancela uma consulta longa);
  - **SQL versionado** (`supabase/conferencia/contar-bairros.sql`, SHA-256
    `7b43693545c92aebb65333be7c192c81ac02c5e7f4b8c224c6847399783f2379`, LF):
    ```sql
    -- =====================================================================================================================
    -- contar-bairros (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12): três contagens de catalogo.bairros, SÓ LEITURA.
    -- Roda só por: scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]   ("producao contar-bairros" recusa)
    -- O SHA-256 deste arquivo (com LF) está em supabase/conferencia/SHA256SUMS; o wrapper roda o conteúdo do commit.
    -- psql: -X -q -A -t -F '|' -v ON_ERROR_STOP=1. Saída: UMA linha "com_polo|vizinhos_a_materializar|com_taxa".
    -- Nenhum nome, código, taxa ou id sai. Esperado em 09/12: 0|0|10.
    -- Leitura garantida pelo próprio Postgres: a transação é READ ONLY (escrita dá "cannot execute ... in a read-only
    -- transaction", provado em scripts/banco/testar-contagem-pg.sh) e termina em ROLLBACK.
    -- =====================================================================================================================
    set default_transaction_read_only = on;
    begin transaction read only;
    set local statement_timeout = '10s';
    set local lock_timeout = '2s';
    set local idle_in_transaction_session_timeout = '15s';
    select count(*) filter (where polo_id is not null)                  as com_polo,
           count(*) filter (where polo_id is not null and taxa is null) as vizinhos_a_materializar,
           count(*) filter (where taxa is not null)                     as com_taxa
      from catalogo.bairros;
    rollback;
    ```
    **Esperado: `0|0|10`.** Se der outra coisa, a fase para: relatar e não corrigir nada (decisão de 09/12).
- O resultado entra no PR e no B16 (abaixo).
- **Resultado da contagem (09/12, rodada única autorizada): NÃO houve contagem.** A rodada passou todas as travas
  (`--simular` antes, ok) e parou na **conexão**: o pooler da homologação (`aws-0-us-west-2.pooler.supabase.com:5432`,
  usuário `postgres.<ref da homologação>`) respondeu `FATAL: password authentication failed`; psql código 2. O SQL não
  chegou a rodar; nada foi lido nem escrito. Registro (sem segredo):
  `20261209T053633Z contar-bairros alvo=homolog ramo=docs/adm-bairros commit=5fec2a9727d8fd5b812bd572dc80377e4f44da98
  sql_sha256=7b43693545c92aebb65333be7c192c81ac02c5e7f4b8c224c6847399783f2379
  wrapper_sha256=76e91ad8f8680fbec6a534de8dd3f321ceb092615ede4f442154390beb762a9e contagens=- codigo=2`.
  **Como o resultado não é `0|0|10`, a fase parou (decisão de 09/12): nada foi corrigido e a ação não foi repetida.**
  Hipótese, não conferida (o `.env.local` não foi lido): a senha do banco da homologação na `HOMOLOG_DB_URL` do
  `.env.local` não é mais a vigente (as credenciais foram separadas no KeePassXC em 09/12). Nova rodada só com novo OK
  do Alfredo, depois de ele atualizar a URL.

**Teste B16 (taxa bairro a bairro, antes e depois):** dentro da transação da migration, e no pgTAP local em **dois
cenários**:
- **retrato real (evidência 1):** exatamente os 10 bairros de hoje, com os ids, nomes, cidades e taxas listados acima,
  `polo_id` nulo, todos ativos. Esperado depois da migration: as **mesmas 10 taxas**, bairro a bairro, iguais às da lista;
  **0 linhas materializadas** e **0 linhas no histórico** com `origem = 'migration'`; a `vw_bairros_web` com os mesmos 10,
  mesma taxa. Se a evidência 2 mostrar outra coisa (por exemplo, `com_polo > 0`), o retrato é atualizado antes de
  escrever a migration;
- **cenário sintético:** os 10 mais um polo e um vizinho plantados, para exercitar a materialização.

Em cada cenário:
1. antes do passo 1, guardar numa tabela temporária, para **cada** bairro, `(id, codigo, taxa_efetiva)`, onde a taxa
   efetiva é a que a `vw_bairros_web` mostra hoje: `coalesce(p.taxa, b.taxa)`. Bairros fora da view (inativos, ou com
   polo inativo) entram também, com a mesma expressão, sem o filtro de visibilidade;
2. depois do passo 6, comparar com `b.taxa` de cada linha: um `full join` por `id` tem de dar **zero diferenças** e
   **zero linhas sem par**; qualquer diferença faz `raise exception` com o `codigo`, e a transação volta;
3. comparar também a `vw_bairros_web` antes e depois: o mesmo conjunto de `(id, nome, cidade, taxa)`, linha a linha;
4. no pgTAP, um caso negativo: alterar de propósito a taxa de um bairro entre o antes e o depois, e o teste tem de
   reprovar com o código dele.
- **O polo fica fora desta fatia.** A coluna `polo_id` e a FK `bairros_polo_mesma_loja` ficam como estão, mas **não
  decidem mais a taxa**. O que muda junto:
  - a `vw_bairros_web` passa a mostrar `b.taxa` (taxa própria), no lugar do `coalesce`. A condição de visibilidade
    do vizinho (`b.polo_id is null or p.id is not null`) **não muda** nesta fatia;
  - a troca da view muda o contrato do ADR-060. Por isso a migration troca também a referência da `deriva`
    (`referencia-homolog.txt`), no mesmo PR, com a evidência da seção 8 do `acao-deriva.md`;
  - a `fn_cotar_pedido_web` (ARQ-07) lê a taxa própria do bairro, nunca a do polo.
- O `public.bairros` antigo recebe o mesmo teto (`check (taxa >= 0 and taxa <= 50.00)`, com a mesma pré-checagem)
  **enquanto existir**, para as duas tabelas não divergirem.

**Histórico: `catalogo.bairros_historico`, só de inserção, com dona própria (08/12).**
- Colunas: `id`, `bairro_id`, `campo` (`taxa`, `ativo`, `nome`), `valor_antigo`, `valor_novo`, `autor` (uid,
  `script:<nome>` ou `migration:<nome>`), `origem` (`painel`, `script` ou `migration`), `pedido_ref`, `em`. Sem dado
  de cliente. (O `polo_id` sai da lista de campos nesta fatia.)
- **Dona:** a role `bairros_hist_dono` (`NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE
  NOREPLICATION`, vínculo de administração só o do ADR-060). Ela é **separada** das roles das funções (2.4), que
  **não** são donas de nada além da própria função.
- **Por que a dona não consegue `UPDATE` nem `DELETE`** (três camadas, cada uma testada sozinha):
  1. **privilégio:** a migration tira da própria dona `UPDATE`, `DELETE` e `TRUNCATE` (`REVOKE … FROM
     bairros_hist_dono`). A dona de uma tabela pode revogar os próprios privilégios. Ela poderia dar-se de novo, mas é
     `NOLOGIN` e ninguém tem `SET ROLE` para ela (vínculo com `set = false`, como na `vw_bairros_web_dono`);
  2. **RLS com `FORCE`:** a tabela tem `ENABLE` e `FORCE ROW LEVEL SECURITY`, e **não há** política de `UPDATE` nem de
     `DELETE` para ninguém. A única política é de `INSERT`, só para as roles das funções;
  3. **gatilho:** `before update or delete` (por linha) e `before truncate` (por comando) chamam uma função que só
     levanta exceção (`historico é só de inserção`). O gatilho vale também para a dona e para quem receber o privilégio
     de volta. A exceção a esta camada é só quem pode desligar gatilho (`session_replication_role`, que exige
     superusuário; no Supabase, só a própria plataforma). Fica registrado como risco residual.
- Privilégios: `REVOKE ALL … FROM PUBLIC, anon, authenticated, service_role`; `GRANT INSERT` (sem `SELECT`, sem
  `UPDATE`, sem `DELETE`) às duas roles de função da seção 2.4. A leitura do histórico pela tela vem depois, por função
  própria só de leitura.

### 2.2 Servidor
- `validarEntrega.ts` (tarefa 014) recusa taxa negativa, acima de R$ 50,00 ou com mais de 2 casas, com mensagem clara.
- Toda escrita passa por **funções `SECURITY DEFINER`** que checam o papel `dono` (no padrão da `salvar_loja`). A escrita
  nunca passa pela RLS de `public.admins`:
  - `fn_salvar_bairro`: cria ou edita nome e taxa (o polo fica fora desta fatia). **Nunca mexe em `ativo`**, e um bairro
    novo nasce inativo;
  - `fn_ativar_bairro(p_bairro, p_taxa_confirmada, p_ativar boolean, p_pedido_ref text)`:
    - ativa ou desativa **um** bairro;
    - recusa se a taxa confirmada for diferente da taxa gravada. Assim, quem ativa viu a taxa certa;
    - grava o histórico na mesma transação.
- Toda mudança de taxa ou de `ativo` entra na `versao_dados` da cotação e invalida o cache do cardápio (ARQ-07).

### 2.3 Tela (card ADM-BAIRROS; entra depois das fatias da cotação)
- Uma lista com nome, taxa e estado (o polo fica fora desta fatia).
- Para editar um bairro, um formulário que **não tem** o campo "ativo".
- O botão **"Ativar"** abre uma confirmação: "Ativar *Bairro X* com taxa *R$ Y*?". Há o mesmo botão para desativar.
- Não há ativação em massa.
- O histórico de cada bairro aparece na própria tela.
- É preciso um usuário com papel `dono` na homologação (seção 1).
- Os testes são escritos antes do código:
  - pgTAP do `check`, do default, do histórico só de inserção e da recusa sem papel `dono`;
  - unitários do `validarEntrega.ts`;
  - E2E: criar → nasce inativo → ativar com confirmação → aparece no site → histórico mostra quem e quando.

### 2.4 Controles das funções `SECURITY DEFINER` (08/12)

**Uma role dona por função**, para o banco garantir o que cada uma pode mudar (não só o código da função):
| Função | Dona | Pode no `catalogo.bairros` | No histórico |
|---|---|---|---|
| `catalogo.fn_salvar_bairro` | `fn_salvar_bairro_dono` | `SELECT`; `INSERT` (política: `ativo = false` e taxa de 0 a 50); `UPDATE` **só das colunas** `nome`, `taxa`, `atualizado_por`, `atualizado_em` | `INSERT` |
| `catalogo.fn_ativar_bairro` | `fn_ativar_bairro_dono` | `SELECT`; `UPDATE` **só das colunas** `ativo`, `atualizado_por`, `atualizado_em` | `INSERT` |

- Com isso, "a `fn_salvar_bairro` nunca mexe em `ativo`" e "a `fn_ativar_bairro` nunca mexe na taxa" são garantidos
  pelo **privilégio de coluna**: mesmo com um erro no corpo da função, o `UPDATE` da coluna errada falha.
- **Roles:** as duas com `NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION`, vínculo só
  o do ADR-060, **sem `CREATE`** em schema nenhum depois da migration. O `CREATE` no `catalogo` é dado só durante a
  troca de dono e tirado na mesma transação, como na `20261203200003_vw_bairros_web.sql`. Nenhum `DELETE` em bairro.
- **Leitura de que precisam:** `USAGE` em `catalogo`; `SELECT (user_id, loja_id, papel, ativo)` em
  `catalogo.membros_loja`; `EXECUTE` em `auth.uid()`. Nada mais. O pgTAP lista os privilégios efetivos de cada role e
  compara com esta tabela.
- **Políticas** no `catalogo.bairros`, todas `TO` a role da função (sem política = negado): leitura `USING (true)`;
  inserção `WITH CHECK (ativo = false AND taxa BETWEEN 0 AND 50)`; atualização `USING (true) WITH CHECK (taxa BETWEEN 0
  AND 50)`. No histórico, só `INSERT` com `WITH CHECK (origem = 'painel' OR origem = 'script')` (a `migration` grava
  como dona da migration, antes da troca de dono).
- **Em cada função:**
  - `SECURITY DEFINER`, `VOLATILE`, `PARALLEL UNSAFE`;
  - **`SET search_path = pg_catalog, pg_temp`** (`pg_temp` por último), com **todo** nome qualificado (`catalogo.…`,
    `auth.uid()`);
  - `SET statement_timeout = '2s'` e `SET lock_timeout = '500ms'`;
  - **`EXECUTE` seletivo:** `REVOKE ALL … FROM PUBLIC, anon, service_role`; `GRANT EXECUTE … TO authenticated`. O papel
    é conferido **dentro** da função: `auth.uid()` não nulo e linha ativa com `papel = 'dono'` em
    `catalogo.membros_loja` para a loja do bairro. Senão, `raise exception` com `errcode = '42501'`;
  - **entrada validada:** taxa com no máximo 2 casas, de 0 a 50,00; nome sem espaço nas pontas, de 2 a 60 caracteres;
    `p_pedido_ref` de até 200 caracteres. Entrada fora disso = exceção;
  - a linha do bairro é travada com `select … for update` antes de comparar a taxa confirmada (`fn_ativar_bairro`);
  - sem SQL dinâmico (`execute`), sem `format` com identificador vindo de fora;
  - o histórico é gravado **na mesma transação**; se ele falhar, nada muda;
  - devolve só `{ ok, bairro_id, ativo, taxa }`, nunca dado de outro bairro nem de membro.
- **Testes (pgTAP, Postgres local, escritos antes da migration):**
  | # | Caso | Esperado |
  |---|---|---|
  | B1 | `anon` executa as duas funções | `permission denied` |
  | B2 | `authenticated` sem linha em `membros_loja`, ou com papel diferente de `dono`, ou de outra loja | `42501`, nada gravado, histórico igual |
  | B3 | `dono` salva bairro novo | nasce `ativo = false`; histórico com `origem = 'painel'` e o uid |
  | B4 | `SET ROLE fn_salvar_bairro_dono`: `update … set ativo = true` | `permission denied` (coluna) |
  | B5 | `SET ROLE fn_ativar_bairro_dono`: `update … set taxa = 1` | `permission denied` (coluna) |
  | B6 | `fn_ativar_bairro` com a taxa confirmada diferente da gravada | exceção, nada muda |
  | B7 | Taxa `-0,01`, `50,01`, `10,005`, nula | recusada pelo `CHECK` e pela função |
  | B8 | **Histórico, dona:** `SET ROLE bairros_hist_dono`: `UPDATE`, `DELETE`, `TRUNCATE` | `permission denied` nos três (o privilégio foi revogado da própria dona) |
  | B9 | **Histórico, cada camada sozinha** (o teste age como superusuário no Postgres local): (a) devolve à dona `UPDATE, DELETE, TRUNCATE` → `UPDATE`/`DELETE` como a dona; (b) além disso, cria uma política permissiva temporária de `UPDATE`/`DELETE` → de novo; (c) `TRUNCATE` como a dona | (a) nenhuma linha muda (a RLS com `FORCE` filtra tudo: 0 linhas, sem erro); (b) exceção do gatilho; (c) exceção do gatilho de `TRUNCATE` (o `TRUNCATE` não passa pela RLS). Em todos, a contagem e o hash do histórico ficam iguais |
  | B10 | Histórico: `UPDATE`/`DELETE` como as roles das funções, `authenticated`, `service_role` | todos falham |
  | B11 | `proconfig`, `prosecdef`, dona e `proacl` explodido de cada função | `search_path` termina em `pg_temp`; `EXECUTE` só `authenticated` (e a dona); nenhum `PUBLIC` |
  | B12 | `search_path` sequestrado (`pg_temp.bairros` criado pelo chamador, `search_path = pg_temp, public`) | a função grava no `catalogo.bairros` de verdade |
  | B13 | Roles: atributos, vínculos, `CREATE` em schema | conforme a tabela acima; nenhum `CREATE` |
  | B14 | Migration: vizinho com taxa nula | recebe a taxa atual do polo, com uma linha no histórico (`origem = 'migration'`); polo com taxa acima de 50 faz a migration parar |
  | B15 | `vw_bairros_web` depois da migration | mostra a taxa própria; a visibilidade do vizinho é a de antes |
  | B16 | Taxa bairro a bairro, antes e depois da migration (seção 2.1), no **retrato real** (os 10 da evidência 1, com as taxas listadas) e no cenário sintético | zero diferenças e zero linhas sem par; no retrato real, as 10 taxas iguais às da lista; com os 10 de hoje sem polo, o passo 2 muda 0 linhas e o histórico não ganha linhas; o caso negativo reprova com o código |

### 2.5 Fechar o caminho antigo de escrita em `public.bairros` (proposta, 08/12)

**O que existe:** a migration `20261005120000_cardapio.sql` criou, para as 8 tabelas do cardápio do `public`, as
políticas "admin insere", "admin altera" e "admin apaga" (`using (public.is_admin())`, que olha o `public.admins`) e deu
`insert, update, delete` a `authenticated`. Na homologação, o usuário de teste está no `public.admins`: ele pode mudar
`public.bairros` direto pela API, **sem** teto, sem histórico e sem a regra "nasce inativo".

**Quem usa hoje (lido no código em 08/12):** o app **só lê** `public.bairros` (`src/lib/cardapioSupabase.ts`, o site;
`src/app/admin/page.tsx`, a contagem do painel). Nenhum código do `src/` escreve nela.

**Proposta, em dois passos:**
1. **Na mesma migration do 2.1 (fecha a escrita):**
   - `drop policy "admin insere" | "admin altera" | "admin apaga" on public.bairros`;
   - `revoke insert, update, delete, truncate on public.bairros from authenticated, anon`;
   - a leitura pública fica como está;
   - **antes de aplicar**, uma leitura dos logs da API da homologação (e da produção, na PROD-01) no mesmo dia: nenhum
     `POST`, `PATCH` ou `DELETE` em `/rest/v1/bairros`. Se houver, parar e ver de onde vem;
   - **teste:** com a sessão do admin de teste, `PATCH /rest/v1/bairros` dá `42501` (sem privilégio), na homologação; e
     pgTAP no local.
2. **Leitura do site passa ao `catalogo`** (seção 5 do plano da ARQ-07): o site lê a `vw_bairros_web` no lugar do
   `public.bairros`. Depois disso, o `public.bairros` fica congelado e sai num PR de limpeza próprio.

**Decisão do Alfredo (08/12): esperar a leitura do site pela view.** A escrita é só no `catalogo`, e um bairro ativado
só aparece no site depois do passo 2. Por isso:
- **Dependência:** a ativação de bairros depende do passo 2 (o site lendo a `vw_bairros_web`).
- **Trava:** a **tela de bairros (2.3)** e o **script de ativação dos 33 (seção 3)** só entram **depois** que o site ler a
  view. A trava é conferida de dois jeitos:
  - **no PR:** o PR da tela e o do script citam o PR (mesclado) da troca de leitura; sem ele, o revisor recusa;
  - **na execução:** o script, antes de qualquer escrita, confere que a versão publicada do site lê a view (por exemplo,
    um teste do `src/lib/cardapioSupabase.ts` na `main` que falha se ele ler `public.bairros`) e **para** se não ler.
- Nenhuma função grava em `public.bairros`; o caminho antigo é fechado no passo 1.

**As outras 7 tabelas do `public`** (categorias, produtos, opções, loja, horários, cupons) têm o mesmo caminho pelo
`public.admins`. Elas ficam fora desta fatia. O mesmo fechamento vale para cada uma quando a tela dela passar ao
`catalogo`. A `salvar_loja` já escreve no `catalogo` com o papel `dono`.

## 3. Script de ativação dos 33 (só desenho; o Alfredo roda, a pedido do proprietário)

**Por que um script:** a tela só chega depois das fatias da cotação. O proprietário pode pedir a ativação de bairros da
expansão antes disso. **Não há SQL direto no banco** (ADR-064), **não há service role** e **não há "ativar todos"**.

**Pré-requisitos (cada um com OK próprio):**
1. As migrations do item 2.1 e as funções do 2.2, aplicadas na homologação e depois na produção, pela fase de produção
   (PROD-01).
2. Os 33 bairros **inseridos inativos**, com taxa e polo, por migration ou seed revisado. A origem dos dados fica
   registrada: o documento v2.0 e a confirmação do proprietário.
3. O Alfredo com papel `dono` no ambiente em que o script roda.
4. **Trava (decisão de 08/12):** o site lendo os bairros da `vw_bairros_web` (seção 2.5, passo 2), já publicado. Sem
   isso, o script não roda.

**Entrada:** um arquivo `pedidos/bairros/AAAA-MM-DD-ativacao.csv`, guardado fora do repositório do app (pasta
`pedidos/` local, no `.gitignore`). Ele tem **uma linha por bairro**, com estas colunas:
- `codigo`;
- `taxa_confirmada` (em reais, com duas casas);
- `acao` (`ativar` ou `desativar`);
- `pedido_ref`: a referência ao pedido do proprietário, por exemplo "pedido do proprietário de 10/12, mensagem de
  WhatsApp". **Sem telefone e sem conteúdo pessoal.**

Não existe curinga, intervalo nem "todos".

**Como roda (desenho):**
1. `node scripts/bairros/ativar.mjs --arquivo <csv> --projeto homolog|producao`:
   - o ref do projeto vem de uma **lista fechada no script**;
   - para a `producao`, o Alfredo **digita o ref** para confirmar, como no `deriva`.
2. **Login como usuário `dono`:** a senha vem do KeePassXC pelo lançador, no padrão do TEST-4. Ela nunca vai para
   arquivo, argumento ou log. O script usa só a chave pública e a sessão desse usuário: as funções do 2.2 fazem a
   checagem do papel e gravam o histórico. **Sem chave secreta.**
3. **Primeiro, ensaio (o padrão):** o script lê o estado atual de cada bairro do arquivo e imprime uma tabela com o
   código, o nome, a taxa gravada, a taxa confirmada, o estado atual, a ação e o resultado esperado.
   **Recusa o arquivo inteiro** se:
   - um código não existir;
   - um código estiver repetido;
   - uma taxa confirmada for diferente da gravada;
   - uma taxa estiver fora de 0 a 50 ou for nula;
   - um bairro já estiver no estado pedido;
   - o arquivo tiver mais de 33 linhas.
4. **Aplicar:** só com `--aplicar` e com o Alfredo digitando o número de linhas. Cada linha é uma chamada à
   `fn_ativar_bairro`. Se uma falhar, o script para. As linhas já aplicadas ficam no histórico e no relatório; o script
   não desfaz sozinho. Para desfazer, roda um arquivo com `desativar`.
5. **Relatório:** um arquivo `pedidos/bairros/AAAA-MM-DD-resultado.txt` com:
   - o hash SHA-256 do CSV;
   - a hora;
   - o projeto;
   - o resultado de cada linha;
   - uma releitura do estado final.

   Um resumo de uma linha vai para o cofre (30 Decisões ou 60 Entregas), sem dados pessoais.
6. **Ordem:** primeiro na homologação, com os 33 inseridos lá, e depois na produção.

**Testes do script (escritos antes do código):** recusa de arquivo inválido em cada caso do passo 3; o ensaio não
escreve nada (contagem do histórico igual antes e depois); recusa de projeto fora da lista e de ref digitado errado; uma
falha no meio para o script e o relatório mostra o que foi aplicado; nada de senha no relatório nem na saída.

## 4. O que fica aberto
- ~~Se os 33 herdam a taxa por `polo_id` ou têm taxa própria~~ **Decidido em 08/12: taxa própria, obrigatória.** O
  papel do polo (visibilidade, agrupamento) fica para uma fatia própria.
- **Evidência 2 ainda sem número:** a rodada de 09/12 parou na autenticação do banco da homologação (seção 2.1). Nova
  rodada só com novo OK do Alfredo.
- Como o bairro do cliente é descoberto (lista ou CEP) e onde ficam os polígonos (pendências da v2.0).
- Um usuário `dono` na homologação (seção 1).
