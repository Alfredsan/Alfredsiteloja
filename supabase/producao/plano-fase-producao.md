# Fase de produção do banco (Fase 1 no `chefe-paulista`) — PLANO, NÃO EXECUTAR

> **Só documento** (card PROD-01, 04/12; revisado em 04/12 com o parecer do ChatGPT sobre o PR #78; revisado em 06/12:
> produção sem backup da plataforma, salvaguardas próprias na seção 7, `vw_bairros_web` existente na seção 10). Nada aqui foi
> rodado. Cada etapa abaixo, **inclusive o inventário só de leitura**, exige OK explícito do Alfredo na hora, numa
> mensagem própria. O roteiro `scripts/banco/producao.sh` descrito na seção 3 **ainda não existe**: é desenho.
>
> Produção: `chefe-paulista`, ref `rlwmeirtxlocznbpfvff`. Homologação: `chefe-paulista-homolog`, ref `lyxlfhoajxqsdxodlqph`.

## 0. Decisão de calendário (Alfredo, 04/12, depois do parecer do ChatGPT)

- O parecer aprova **continuar o planejamento**. **Não** libera repair, push nem carga.
- **Decisão (e):** a aplicação na produção (etapas 3 em diante) **espera a cotação estar integrada ao app**. Até lá, a
  produção fica como está.
- O **inventário só de leitura** (etapa 1) pode acontecer antes, quando o procedimento estiver pronto (roteiro
  escrito, testado e revisado), com OK do Alfredo na hora.
- Nada é executado agora.

### 0.1 Fato novo de 06/12: produção sem backup da plataforma

- O Alfredo conferiu **Database → Backups** da produção: plano **gratuito**, **sem backup automático e sem PITR**. Não
  haverá upgrade agora (decisão dele, 06/12).
- A condição antiga "evidência de backup da plataforma" (seção 7.1 da versão de 04/12) **não pode ser cumprida**. Ela
  sai e é **substituída por salvaguardas próprias** (seção 7):
  1. **risco aceito em ADR** (ADR-066 do cofre): a produção não tem backup da plataforma; o risco residual é **perder o
     que for escrito entre o dump e uma falha**;
  2. **dump lógico completo** da produção, só de leitura, com SHA-256 e cópia fora da máquina (7.1);
  3. **ensaio de restauração** desse dump em Postgres local descartável, com contagens e hashes conferidos, como
     **condição para qualquer escrita** (7.2);
  4. **reexportação das 8 tabelas** do `public` imediatamente antes da carga, com escritas congeladas, e o roteiro de
     desfazer da carga (7.3 e 8);
  5. o banco local é **ensaio de restauração e validação de migrations, não backup da produção** (7.4).
- **Achado de 06/12:** já existe uma `public.vw_bairros_web` na produção, criada fora das migrations. Ela colide com a
  `20261203200003`. Leitura e proposta de decisão na seção 10; o `push` fica bloqueado até o ADR-067 decidir.

## 1. Critérios de entrada (parecer do ChatGPT)

A fase só começa com os três cumpridos e registrados no cofre:

| # | Critério | Situação em 04/12 |
|---|---|---|
| 1 | **Re-carga validada na homologação** com a staging corrigida | **Cumprido.** Feita em 04/12 com a staging do commit `298343d` do repositório Produção (MANIFEST `e7c860ae…`): mudou só `catalogo.produtos`, 7 linhas, só `categoria_sabor`; segunda carga com a mesma impressão digital; cotações, cardápio do app, `3e` e conferência inteira ok. **O Alfredo aceitou o resultado em 04/12.** |
| 2 | **"Maior dos dois" registrado** | **Cumprido.** ADR-061 e card TEST-5 (PR #77). Provado com dados sintéticos no pgTAP, nas duas ordens (`docs/arquitetura/ddl-alvo-testes.sql`, 48,00 + 50,00 = 50,00 e 50,00 + 48,00 = 50,00). Com dados reais, só "sem somar" (preços iguais). |
| 3 | **Privilégios padrão homologação × produção MEDIDOS** | **Não cumprido.** O lado da produção vem do backup de 03/12 restaurado no Postgres local (gabarito), não de uma medição no banco no ar. Cumpre-se com a etapa 1 (inventário só de leitura), pela regra de aceitação da seção 4. |

## 2. Princípio: caminho próprio, separado do da homologação

- **Não reutiliza o `supabase-alvo.sh`.** Ele continua recusando `producao push` e `producao carga`, e o modo
  `producao repair` dele **deixa de ser usado** (o repair passa pelo roteiro novo, com as travas abaixo). O roteiro
  novo também não chama o `supabase-alvo.sh` nem lê o `homolog-env` de ninguém.
- **Credencial da produção fora do `.env.local` e do `.env.homolog*`:** fica só no KeePassXC e entra no ambiente do
  processo na hora de rodar (mesmo mecanismo do `scripts/e2e-homolog.mjs`: `keepassxc-cli show`, senha mestra no
  terminal, valor só em memória). O roteiro nunca a imprime nem a grava (nem em log, nem em evidência).
- **Quem escreve é o Alfredo, no terminal dele.** O roteiro exige terminal interativo (`[ -t 0 ]` e leitura de
  `/dev/tty`) para qualquer passo que escreve: confirmação por pipe, arquivo ou variável de ambiente é recusada. O
  Claude Code só roda o modo de leitura, e só com OK.
- **Um passo por execução.** Cada passo é um subcomando próprio; não há "rodar tudo".

## 3. Desenho do roteiro `scripts/banco/producao.sh`

```
scripts/banco/producao.sh inventario            # só leitura (etapa 1 e todas as conferências)
scripts/banco/producao.sh backup                # dump lógico completo + manifesto de hashes (só lê o banco; seção 7.1)
scripts/banco/producao.sh ensaio-restauracao    # restaura o dump num Postgres local descartável e confere (não conecta na produção; 7.2)
scripts/banco/producao.sh reexportar            # as 8 tabelas do public, logo antes da carga, congelado (só lê; 7.3)
scripts/banco/producao.sh previa-push           # db push --dry-run (só lê; mostra o que seria aplicado)
scripts/banco/producao.sh repair | push | carga | desfazer-carga  # escrevem; Alfredo, terminal interativo, uma por vez
```

### 3.1 Travas comuns (antes de abrir qualquer conexão)

1. **Código exato, aprovado:**
   - a branch atual é `main`, a árvore está limpa (sem arquivo modificado nem não rastreado fora do `.gitignore`) e
     `git rev-parse HEAD` é **igual** ao `COMMIT_APROVADO` escrito na seção 3.4 deste plano;
   - a `main` local é igual à `origin/main` (depois de `git fetch`), para não rodar um commit que não está no GitHub;
   - o `COMMIT_APROVADO` é o merge que o Alfredo autorizar para a fase. Ele entra neste arquivo por PR próprio. Sem
     ele preenchido, o roteiro recusa todos os modos, inclusive o `inventario`.
2. **Hashes dos arquivos usados:** antes de qualquer passo, o roteiro calcula o SHA-256 de cada arquivo da seção 3.4
   (as migrations da lista fechada, `inventario.sql`, `conferencia/pos-aplicacao.sql`, os scripts de desfazer e os arquivos da carga) e compara com
   a lista. A lista de migrations é fechada em **conteúdo, ordem e quantidade**: uma diferença de hash, um arquivo
   faltando, um arquivo a mais na pasta de migrations (versão fora da lista), uma ordem diferente ou uma quantidade
   diferente = recusa. Não existe número "fixo" de migrations no roteiro: vale a lista da seção 3.4 do commit aprovado. A carga confere também o `MANIFEST` da staging (`e7c860ae…`) e o SHA-256 de cada arquivo listado nele.
3. **Alvo certo:** `PROD_DB_URL` (ou as variáveis `PG*` da seção 3.3) presente; host do pooler de produção e usuário
   `postgres.rlwmeirtxlocznbpfvff`; **recusa** se o ref da homologação aparecer em qualquer variável do ambiente do
   processo, ou se a URL não tiver exatamente o ref da produção.
4. **Evidência:** pasta nova por execução (`<pasta cifrada>\producao-AAAA-MM-DD\<passo>-<hora>\`, ver seção 7), com
   `SHA256SUMS.txt`, o commit, os hashes conferidos e a varredura de segredos no fim. A saída do terminal é gravada
   **depois** de passar por um filtro que apaga a URL e a senha (e o teste prova que o filtro funciona).

### 3.2 Confirmação de cada escrita

- Cada ação que escreve (`repair`, `push`, `carga`, e cada um dos dois comandos do `repair`) mostra, antes de rodar:
  o alvo (ref e host, **sem** senha), o commit, os hashes conferidos e o comando que vai executar, com a URL
  mascarada.
- Em seguida pede que o Alfredo **digite o ref da produção** (`rlwmeirtxlocznbpfvff`), lido de `/dev/tty`. Qualquer
  outra resposta, resposta vazia ou estouro de 60 s = recusa, sem executar nada.
- A confirmação vale para **um** comando. O `repair` tem dois comandos (`applied …` e `reverted …`): duas
  confirmações. Não há `--yes`, `SUPABASE_YES` nem variável de confirmação prévia (o `CONFIRMO_REPAIR_PRODUCAO` do
  `supabase-alvo.sh` não existe neste roteiro).

### 3.3 URL do banco fora da lista de processos

**O problema:** no Windows, a linha de comando de cada processo é visível a outros processos do mesmo usuário (e a
administradores), por exemplo pelo Gerenciador de Tarefas ou pelo `Get-CimInstance Win32_Process`. Hoje o
`supabase-alvo.sh` passa a URL como argumento (`--remote=$DB_URL` no CLI e `psql "$DB_URL"` dentro do container),
então ela aparece na lista de processos enquanto o comando roda.

**O que cada ferramenta permite** (conferido no `--help` do CLI `supabase@3.5.0`, a versão fixada no wrapper, em
04/12):

| Ferramenta | Como recebe a conexão | Sem argumento visível? |
|---|---|---|
| `psql`, `pg_dump`, `pg_dumpall` (libpq) | variáveis `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, `PGSSLMODE` e a senha por `PGPASSFILE` | **Sim.** O roteiro decompõe a URL em `PG*` no ambiente do processo e chama `psql` sem URL. A senha vai num arquivo de senhas temporário (`PGPASSFILE`), nunca em `PGPASSWORD` nem em argumento. |
| `supabase migration repair/list`, `db push` | `--remote=<url>`; ou `--remote=<ref>` com `--password` (também argumento); ou `--remote=<ref>` **sem** senha, com um token de acesso de escopo limitado (o help pede o escopo `database_write`) | **Só com o token.** A URL e a senha só entram como argumento. O token entra pela variável de ambiente `SUPABASE_ACCESS_TOKEN`, que não aparece na lista de processos. |
| Docker (`docker run -e`) | variável passada só pelo nome (`-e PGPASSWORD`, sem valor) | Não aparece na linha de comando, **mas** fica visível no `docker inspect` do container enquanto ele existir. Preferir o `psql` nativo, sem container. |

**Decisão de desenho:**
- Leitura (`inventario`, `backup`, `reexportar`): `psql`, `pg_dump` e `pg_dumpall` nativos (versão 17), só com `PG*` no
  ambiente e a senha por **`PGPASSFILE`** (decisão do Alfredo, 06/12). Regras do arquivo de senhas:
  - criado pelo wrapper **dentro do volume cifrado montado** (seção 7.5), com nome aleatório, a partir do KeePassXC
    (valor lido em memória e escrito direto no arquivo, sem passar por argumento, eco nem log);
  - uma linha só, presa ao host, porta, banco e usuário da produção (`host:6543:postgres:postgres.rlwmeirtxlocznbpfvff:…`),
    para a senha não servir a outro alvo;
  - ACL só do usuário do Alfredo (`icacls /inheritance:r`); no Windows a libpq **não** confere as permissões do arquivo,
    então quem garante é o wrapper, que confere a ACL antes de usar;
  - apagado no fim, **inclusive em erro ou Ctrl+C** (`trap … EXIT INT TERM`), e o wrapper confere que sumiu; se sobrar um
    de execução anterior, o wrapper recusa e avisa.
  - O teste do wrapper prova com senha-canário: o valor não aparece em argumento (lista de processos), stdout, stderr,
    log, evidência nem no ambiente (`PGPASSWORD` ausente).
- `repair` e `push` pelo CLI: `--remote=rlwmeirtxlocznbpfvff` com um **token de acesso criado para a fase**, de
  escopo mínimo e prazo curto, guardado no KeePassXC e revogado no fim. Se o Alfredo preferir não criar token, a
  alternativa é aceitar a URL como argumento **só durante** os comandos de escrita, com a máquina sem outros
  programas abertos; o plano registra a escolha.
- **A conferir antes de escrever o roteiro:** se o CLI 3.5.0 aceita a senha do banco por variável de ambiente (o
  `--help` não documenta). Teste só na homologação, sem confiar na documentação de outra versão.

### 3.4 Código aprovado e hashes (a preencher no PR que aprovar a fase)

```
COMMIT_APROVADO=<preencher>   # merge na main autorizado pelo Alfredo
# Lista FECHADA de migrations, na ordem de aplicação. A quantidade é a desta lista (o roteiro conta).
# Hoje: 200001–200005. Entram na mesma lista, se aprovadas antes da fase: a migration da decisão da vw_bairros_web
# existente (seção 10, ADR-067) e a 200006 da cotação (fn_cotar_pedido_web, PR #87, D1).
migration 1  supabase/migrations/<versão da seção 10, se houver>               <preencher>
migration 2  supabase/migrations/20261203200001_catalogo_base.sql            <preencher>
migration 3  supabase/migrations/20261203200002_catalogo_complementares.sql  <preencher>
migration 4  supabase/migrations/20261203200003_vw_bairros_web.sql           <preencher>
migration 5  supabase/migrations/20261203200004_fn_cotar_pedido.sql          <preencher>
migration 6  supabase/migrations/20261203200005_arq02_loja_id_e_salvar_loja.sql <preencher>
migration 7  supabase/migrations/20261203200006_<cotação web>.sql             <preencher, se aprovada>
total        <preencher: quantidade exata>
sha256  supabase/producao/inventario.sql                                <preencher>
sha256  supabase/conferencia/pos-aplicacao.sql                                <preencher>
sha256  supabase/producao/desfazer-fase1.sql                            <preencher>
sha256  supabase/producao/desfazer-carga.sql                            <preencher>
staging 298343d  MANIFEST e7c860ae…  (SHA-256 completo e lista de arquivos: <preencher>)
```

## 4. Inventário só de leitura

### 4.1 Como roda

- Conexão com `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s'`, e o arquivo SQL abre com
  `begin transaction read only;` e termina em `rollback;`. A primeira consulta confere
  `current_setting('transaction_read_only') = 'on'` e **aborta** se não for.
- O SQL é um arquivo versionado (`supabase/producao/inventario.sql`), revisado antes, só com `select` em catálogo do
  Postgres e contagens. **Nenhum dado de cliente** (nada de `pedidos`, `auth.users` etc. além de `count(*)` quando
  preciso).
- Roda igual nos **três lados**, com o mesmo arquivo: produção ao vivo, backup de 03/12 restaurado no Postgres local e
  homologação. A saída de cada lado é comparada linha a linha.

### 4.2 O que lê

1. **Roles e vínculos, completos:**
   - todas as roles (`pg_roles`): atributos (`rolsuper`, `rolinherit`, `rolcreaterole`, `rolcreatedb`, `rolcanlogin`,
     `rolreplication`, `rolbypassrls`, `rolconnlimit`, `rolvaliduntil` sim/não), **sem** senha;
   - todos os vínculos (`pg_auth_members`): membro, grupo, concedente e as opções `ADMIN`, `INHERIT` e `SET`;
   - os **caminhos indiretos**: para `anon`, `authenticated`, `service_role`, `authenticator`, `postgres` e
     `vw_bairros_web_dono`, a cadeia de grupos alcançável (consulta recursiva), marcando em cada degrau se herda
     privilégios (`INHERIT`) e se pode assumir o papel (`SET`).
2. **Privilégios padrão:** `pg_default_acl` de **todos** os schemas e os globais, por proprietário, schema e tipo de
   objeto (tabela, sequência, função, tipo, schema), com a ACL decomposta (`aclexplode`) em linhas
   (concedente, beneficiário, privilégio, `grantable`).
3. **ACLs de objetos existentes:** tabelas, views, **sequências** (`USAGE`, `SELECT`, `UPDATE`) e funções do `public`,
   decompostas como acima.
4. **RLS completa:** para cada tabela do `public`, `relrowsecurity` e `relforcerowsecurity`; cada política
   (`pg_policies`): nome, comando, `permissive`/`restrictive`, roles, `USING` e `WITH CHECK` em texto.
5. **Triggers nas 8 tabelas que a carga vai alterar** (`loja`, `horarios`, `categorias`, `produtos`,
   `grupos_opcoes`, `opcoes`, `bairros`, `cupons`): nome, momento, eventos, colunas do `UPDATE OF`, função chamada e se
   está ativo (`tgenabled`), **excluindo** os internos de chave estrangeira.
6. **Publicações de realtime:** `pg_publication` (incluindo `supabase_realtime`) e `pg_publication_tables`: quais das
   8 tabelas estão publicadas e com quais colunas e eventos.
7. **Objetos que as migrations vão criar ou mudar**, para provar que ainda não existem e que nada colide:
   - schema `catalogo`, view `public.vw_bairros_web`, role `vw_bairros_web_dono`. **A `vw_bairros_web` já existe na
     produção** (achado de 06/12): o inventário lê tudo dela pela seção 10.1, e a colisão é tratada pela seção 10, não
     pela regra geral de "objeto já existente";
   - coluna `loja_id` em cada uma das 8 tabelas e a constraint `loja_loja_id_key`, os índices `*_loja_idx`;
   - **assinaturas** existentes de `public.salvar_loja`, `public.fn_cotar_pedido`, `public.is_admin` e
     `catalogo.fn_papel_na_loja` (`pg_proc`: argumentos, retorno, `security definer`, `search_path`, dono). Hoje o app
     chama `salvar_loja(dados, faixas)`; a 200005 cria a sobrecarga `salvar_loja(p_loja_id, dados, faixas)`. Se a de
     três argumentos já existir, o push falha: parar;
   - extensão `btree_gist`: existe? Em que schema e versão? Quantos objetos dependem dela (`pg_depend`)? Esse estado
     inicial decide a volta atrás (seção 6).
8. **Extensões** (`pg_extension`: nome, versão, schema), **histórico de migrations**
   (`supabase_migrations.schema_migrations`) e o local × remoto do `list`.
9. **Collation e versão** (`datlocprovider`, `datcollate`, `server_version`), para saber se a impressão digital da
   produção pode ser comparada com a da homologação.
10. **Schemas expostos**, por três caminhos, que têm de concordar:
    - SQL: `pgrst.db_schemas` nas configurações do `authenticator` (`pg_db_role_setting`);
    - **painel** do Supabase (Settings → API → Exposed schemas), lido pelo Alfredo e anotado na evidência;
    - **API:** chamada HTTP de leitura com a chave pública pedindo o perfil `catalogo` (`Accept-Profile: catalogo`):
      tem de dar **406 com `PGRST106`**, como na homologação. Na produção, antes do push, o `catalogo` nem existe; a
      chamada repete-se depois do push.
    - **GraphQL** (`pg_graphql`, achado da deriva de 04/12, ADR-064 do cofre): a extensão está instalada? em que
      versão e schema (`pg_extension`)? `anon` e `authenticated` têm `USAGE` no `graphql_public` e `EXECUTE` em
      `graphql_public.graphql(...)`? `pg_graphql` reflete os schemas em que a role tem `USAGE` e as tabelas em que tem
      `SELECT`, então, se ela estiver ligada, qualquer privilégio do `anon` no `catalogo` vira exposição pelo
      `/graphql/v1`, independentemente do `pgrst.db_schemas`. Pela API: `POST /graphql/v1` com a chave pública e uma
      introspecção (`__schema { types { name } }`), só leitura: tem de responder "pg_graphql extension is not enabled"
      **ou** não listar nenhum tipo do `catalogo` (na homologação, em 04/12: extensão desligada). Nos três lados.
11. As seções `1`, `2a`–`2d` do `conferencia/pos-aplicacao.sql`.
12. **Impressão digital** do `public`, em duas versões: a linha inteira e **sem `loja_id`** (`to_jsonb(t) - 'loja_id'`).
    A coluna só nasce com o push (200005, nas 8 tabelas), então a impressão com a linha inteira muda no push e na
    carga por causa dela; a sem `loja_id` não pode mudar em etapa nenhuma. Depois do push: `loja_id is null` nas 8
    tabelas (todas as linhas antes da carga; nenhuma depois).

### 4.3 Hashes determinísticos (e seus limites)

- Cada consulta tem `order by` completo sobre colunas que identificam a linha (nunca só a ordem física), com
  `collate "C"` nos textos, para a ordem não depender da collation do banco.
- Cada seção sai em texto (`psql -X -A -t`, separador fixo, `null` explícito) e o roteiro calcula o SHA-256 por seção.
  A comparação entre lados é por seção: hash igual = seção igual; hash diferente = abrir o texto e listar as linhas.
- **Limites conhecidos:**
  - OIDs, nomes de constraint gerados automaticamente e a ordem interna de ACL mudam entre bancos: não entram no hash
    (usa-se nome, e a ACL é decomposta e ordenada);
  - `to_jsonb` normaliza números e a ordem das chaves, mas a impressão digital só é comparável entre bancos com a
    mesma versão maior do Postgres;
  - o texto de `USING`/`WITH CHECK` e de definição de view vem do `pg_get_expr`/`pg_get_viewdef`, que pode mudar de
    formatação entre versões: comparar só entre lados da mesma versão; entre versões, conferir à mão;
  - contagens de tabelas que o site escreve (pedidos, se houver, e `auth`) mudam com o uso: entram no relatório, mas
    **fora** da comparação, e o congelamento (seção 5) é o que as segura.

### 4.4 Regra de aceitação das diferenças

Comparação **produção ao vivo × backup de 03/12** (o que mudou desde o gabarito) e **produção × homologação antes da
Fase 1** (o que a homologação não representava):

| Diferença | Decisão |
|---|---|
| Nenhuma | Aceita. |
| Contagem de linhas de tabelas que o painel ou o site escrevem, entre o backup e hoje | **Aceita, se explicada** (mudança no painel, pedido) e registrada. Não entra em hash. |
| Versão menor de extensão ou do Postgres, sem mudança de objeto | Aceita, registrada. |
| `pg_default_acl`, ACL de objeto, ACL de sequência, role, atributo de role, vínculo ou caminho indireto que **dá mais** privilégio a `anon`, `authenticated` ou `PUBLIC` do que o gabarito | **Bloqueia.** |
| Qualquer diferença de role, vínculo (`ADMIN`/`INHERIT`/`SET`) ou caminho indireto que envolva `vw_bairros_web_dono`, `authenticator`, `service_role` ou `postgres` | **Bloqueia** até o Alfredo decidir, com ADR. |
| `pg_default_acl` diferente entre produção e homologação em qualquer proprietário, schema ou tipo usado pelas migrations (`postgres` em `public` e `catalogo`; tabela, sequência, função) | **Bloqueia.** O `pos-aplicacao` foi provado com os padrões da homologação; com outros, os `2b`/`2c` da produção não são previsíveis. |
| Diferença de `pg_default_acl` em proprietário ou schema que as migrations não usam | Aceita, registrada (é o que cumpre o critério 3). |
| Política RLS, `relrowsecurity`/`relforcerowsecurity` diferente do gabarito | **Bloqueia.** |
| Trigger ativo de `UPDATE` em qualquer uma das 8 tabelas, além dos de chave estrangeira | **Bloqueia** a carga até ser lido e decidido (ele roda no `UPDATE` de `loja_id`). |
| Qualquer uma das 8 tabelas numa publicação (realtime) | **Bloqueia** a carga até decidir (o `UPDATE` vira evento para os assinantes). |
| Objeto que as migrations criam já existente (schema, view, role, coluna, constraint, índice, assinatura de função) | **Bloqueia.** |
| `public.vw_bairros_web` existente (achado de 06/12) | **Bloqueia o `push`** até o ADR-067 decidir e a migration da decisão entrar na lista fechada (seção 10). Não bloqueia o inventário nem o backup. |
| `btree_gist` existente | Aceita, mas registrada: muda a volta atrás (não remover). |
| Histórico de migrations diferente do previsto no MIG-01 | **Bloqueia.** |
| Schemas expostos diferentes entre SQL, painel e API, ou `catalogo` sem `406 PGRST106` depois do push | **Bloqueia.** |
| `pg_graphql` ligado em um lado e desligado em outro | Não bloqueia sozinho; registrado, e a introspecção do `/graphql/v1` passa a ser conferida em toda etapa. |
| Algum tipo do `catalogo` na introspecção do `/graphql/v1` com a chave pública | **Bloqueia.** |
| Collation ou versão maior diferente da homologação | Não bloqueia sozinha; a impressão digital do `catalogo` deixa de ser comparável com a da homologação e a prova passa a ser só por contagem e pelas cotações. |

Uma diferença que não está na tabela **bloqueia** até ser classificada pelo Alfredo.

## 5. Passos da fase (cada um com OK separado do Alfredo, nesta ordem)

**Toda etapa começa pela ação `deriva`** (ADR-064 do cofre; desenho no card SEG-03): roda o `conferir` só de leitura e
compara com a saída de referência versionada daquele alvo. Qualquer diferença **para a etapa** antes de ela começar,
e vai ao Alfredo com o diff. A referência só muda por PR (o PR que muda o contrato traz a referência nova); nunca se
atualiza a referência para aceitar uma deriva. Na produção, a primeira referência é gerada pelo inventário da etapa 1 e
entra no repositório por PR; até lá, a `deriva` da produção não existe e a fase não passa da etapa 2.
Nenhuma alteração direta no banco (SQL Editor, `psql` à mão, painel de tabelas) acontece em etapa nenhuma.

**Congelamento de escrita**, do início da etapa 3 até o fim da etapa 9:
- **loja fechada** (site sem pedido; se o site não grava pedido no banco, registrar isso);
- **painel sem gravações** (ninguém entra no `/admin`; o Alfredo confirma que não há sessão aberta em outro aparelho);
- **outros escritores identificados e parados**: CI (nenhum workflow que escreva), DeepSeek/Codex/ChatGPT sem acesso de
  escrita, Vercel sem deploy em andamento, nenhuma automação externa (o inventário lista conexões ativas em
  `pg_stat_activity`, só usuário, aplicação e estado, sem texto de consulta);
- o congelamento é anotado na evidência com a hora de início e de fim.

| Etapa | O que | Quem roda | Prova esperada |
|---|---|---|---|
| 1 | **Inventário só de leitura** (pode rodar antes da decisão (e), com OK na hora) | Claude Code | `deriva` da homologação limpa (referência dela); três lados comparados pela seção 4.4; diferenças registradas no cofre (critério 3); a saída da produção vira a proposta de referência da `deriva` da produção (PR). |
| 2 | **Dump lógico completo + ensaio de restauração** (substitui o backup da plataforma, que não existe; ADR-066) | Claude Code (`backup` só lê; `ensaio-restauracao` é local) | Seções 7.1 e 7.2: dump com SHA-256 conferido e **cópia fora da máquina conferida pelo hash**; restaurado num Postgres 17 descartável; contagens e hashes do restaurado = os da produção. Cardápio do app lido da produção pela chave pública, SHA-256 registrado. **Sem esta prova, nenhuma etapa de escrita (4 em diante) roda.** |
| 3 | **Início do congelamento + inventário de novo** | Alfredo congela; Claude Code lê | Hashes iguais aos da etapa 1 (ou diferenças da tabela 4.4 aceitas). |
| 4 | **MIG-01: repair do histórico** | Alfredo (duas confirmações) | `applied 20261005120000 20261005130000` e `reverted 20261115062110`. Só a tabela do histórico muda. |
| 5 | **Prévia do push** (`previa-push`: `db push --dry-run`) | Claude Code (só lê) | A lista do que seria aplicado é **exatamente** a lista fechada da seção 3.4: mesmas versões, mesma ordem, mesma quantidade. Qualquer outra versão, a mais ou a menos = parar. |
| 6 | **Push da lista fechada** | Alfredo (uma confirmação) | `list` com local = remoto. |
| 7 | **Conferência completa depois do push** | Claude Code (`inventario` + `conferencia/pos-aplicacao.sql`) | **Todos** os controles da seção 4.2 comparados com a etapa 3, não só o `2d`: o que mudou tem de ser exatamente o que as migrations da lista fechada criam (lista fechada: schema `catalogo` e seus objetos, `vw_bairros_web`, `vw_bairros_web_dono` e o vínculo aceito no ADR-060, `fn_cotar_pedido`, `salvar_loja` de três argumentos, `loja_id` + constraint + índices nas 8 tabelas, grants explícitos). `3e veredito: OK`; `2d` igual; `catalogo` com `406 PGRST106`; impressão digital sem `loja_id` igual; `loja_id` nulo em todas as linhas; cardápio do app com o mesmo SHA-256. |
| 8 | **Gate da carga** | Claude Code lê; Alfredo decide | Triggers e publicações das 8 tabelas relidos (iguais aos da etapa 3 e aceitos pela 4.4); staging `298343d` com hashes conferidos; congelamento ainda de pé; **reexportação das 8 tabelas feita agora** (seção 7.3), com SHA-256 e cópia fora da máquina, e impressão sem `loja_id` igual à da etapa 7; `desfazer-carga.sql` testado no restaurado da etapa 2 (seção 8). Sem este OK, a carga não roda. |
| 9 | **Carga** | Alfredo (uma confirmação) | Numa transação (`psql -1`). Depois: `catalogo` com a mesma impressão digital da homologação depois da re-carga de 04/12 (se a collation for a mesma); no `public`, **só `loja_id` mudou** nas 8 tabelas (impressão sem `loja_id` igual à de antes, `loja_id` preenchido em todas as linhas) e nenhuma outra tabela mudou; cardápio do app com o mesmo SHA-256. **Sem segunda carga na produção**, salvo pedido do Alfredo. |
| 10 | **Conferência final e fim do congelamento** | Claude Code (só leitura) | `conferencia/pos-aplicacao.sql` inteiro e `3e`; cotações da homologação repetidas, só leitura (`set local role service_role`), com os mesmos valores; todos os controles da 4.2 iguais aos da etapa 7, exceto `loja_id`. Só então o Alfredo reabre a loja e o painel. |

## 6. Critérios de parada

Qualquer um destes: **parar, não repetir, não "consertar" na hora**, e levar ao Alfredo o erro completo e a evidência.

- Qualquer trava da seção 3.1 recusou (commit, hashes, alvo).
- O inventário não abre em modo só de leitura, ou mostra diferença que bloqueia pela tabela 4.4.
- O dump não restaura, ou as contagens e hashes do restaurado diferem dos da produção (seção 7.2).
- O SHA-256 do dump, da cópia fora da máquina ou da reexportação não confere, ou a cópia fora da máquina não existe.
- A reexportação das 8 tabelas não foi feita com o congelamento de pé, ou é mais velha que o início da etapa 8.
- A prévia do push mostra algo diferente da lista fechada da seção 3.4.
- A `vw_bairros_web` da produção difere do que foi lido no inventário (definição, dono, ACL ou dependentes) na hora da
  migration da seção 10.
- Qualquer erro no repair, no push ou na carga (a carga é uma transação; erro = nada fica).
- `3e FALHOU`, ou qualquer controle da etapa 7 mudou além da lista fechada.
- Cardápio do app com SHA-256 diferente, ou impressão digital do `public` sem `loja_id` diferente.
- Escrita detectada durante o congelamento (conexão inesperada, contagem mudando).
- Site no ar com erro depois de qualquer etapa (conferir a página e os logs da Vercel).

## 7. Backup e evidências

### 7.0 O que a credencial disponível exporta

A credencial do roteiro é a do usuário `postgres` do Supabase, que **não é superusuário**.

| Parte | Coberta pelo `pg_dump` com essa credencial? |
|---|---|
| Schema e dados do `public` (tabelas, views, funções, políticas, grants) | **Sim.** |
| Schema `supabase_migrations` (histórico) | **Sim.** |
| Schemas `auth`, `storage` e outros dos serviços | **Parcial:** tabelas legíveis saem, mas objetos de donos internos (`supabase_auth_admin`, `supabase_storage_admin`) podem sair sem permissão de recriar. Não é base para restaurar esses serviços. |
| **Roles** | **Não.** `pg_dump` não exporta roles. `pg_dumpall --roles-only --no-role-passwords` lista roles e vínculos **sem senha**; serve para comparar, não para restaurar logins. O inventário (4.2, item 1) já guarda isso. |
| Arquivos do Storage (fotos) | **Não.** Ficam fora do banco. |
| Configurações do projeto (API, Auth, schemas expostos, chaves) | **Não.** Ficam na plataforma. |

**Backup da plataforma: não existe** (06/12, plano gratuito, sem backup automático e sem PITR; ADR-066). A versão de
04/12 deste plano exigia "evidência de backup da plataforma" para passar da etapa 3; essa condição **sai** e é
substituída pelas salvaguardas próprias abaixo (7.1 a 7.4). O que só a plataforma guardaria e ninguém mais guarda
(senhas das roles internas, configurações do projeto, Storage) fica registrado como **risco aceito** no ADR-066.

### 7.1 Dump lógico completo da produção (etapa 2; só leitura)

Pelo wrapper (`producao.sh backup`), com a conexão da seção 3.3 (`PG*` + `PGPASSFILE`), em sessão só de leitura
(`PGOPTIONS='-c default_transaction_read_only=on'`) e com `pg_dump --serializable-deferrable` (retrato consistente,
sem bloquear escritas). Gera, na pasta da execução dentro do volume cifrado:

| Arquivo | Como | O que cobre |
|---|---|---|
| `roles.sql` | `pg_dumpall --roles-only --no-role-passwords` | Roles, atributos e vínculos, **sem senha** (o `postgres` do Supabase não lê `pg_authid`; sem senha é o que dá, e serve para recriar as roles no ensaio). |
| `schema.sql` | `pg_dump --schema-only` de **todos** os schemas que a credencial lê | Estrutura, **políticas RLS, grants (ACL), privilégios padrão, funções, triggers, views** (inclusive a `vw_bairros_web` existente), publicações. |
| `dados.dump` | `pg_dump --data-only -Fc` dos schemas `public`, `supabase_migrations` e **`auth`** | Dados, inclusive **os usuários do Auth** (`auth.users`, `auth.identities` e o que mais a credencial ler). |
| `ausencias.txt` | gerado pelo wrapper | Toda tabela que o `pg_dump` **não conseguiu ler** (erro de permissão), com o schema e o nome. Lista vazia = completo; lista não vazia = o Alfredo decide antes de seguir, e o que faltar entra no ADR-066 como risco. |
| `SHA256SUMS.txt` | `sha256sum` | Hash de cada arquivo acima. |

- **Os usuários do Auth são o ponto a provar:** no plano atual do Supabase, o `postgres` pode não ler todas as tabelas
  do `auth`. O ensaio 7.2 mostra se saíram: a contagem de `auth.users` restaurada tem de bater com a da produção (só
  `count(*)`, sem ler linha). Se não sair completo, para e o Alfredo decide (exportar pelo painel, aceitar o risco no
  ADR-066 ou upgrade).
- **Cópia fora da máquina:** o pacote inteiro (dump + `SHA256SUMS.txt`) vai cifrado (7-Zip AES-256, cabeçalho cifrado,
  senha no KeePassXC) para um lugar fora deste computador (por exemplo a pasta privada do Google Drive já usada em
  05/12, ou um disco externo guardado à parte). A prova é o SHA-256 da cópia, baixada de volta, igual ao do arquivo
  local. Sem a cópia conferida, a etapa 2 não fecha.
- O Claude Code **não abre** o dump: lê só `SHA256SUMS.txt`, `ausencias.txt` e os relatórios de contagem.

### 7.2 Ensaio de restauração (etapa 2; CONDIÇÃO para qualquer escrita)

- **Onde:** Postgres 17 local **descartável** (container novo, sem volume persistente, apagado no fim), sem rede para fora.
  Não conecta na produção. Mesmo caminho do `rodar-etapa4.sh` (roles, depois schema, depois dados).
- **Como:** restaura `roles.sql`, `schema.sql` e `dados.dump`, nessa ordem, com `ON_ERROR_STOP`. Qualquer erro de
  restauração é registrado; os esperados (objetos de donos internos do Supabase que não existem no Postgres puro) ficam
  numa **lista fechada**, revisada antes; erro fora dela = falha do ensaio.
- **Conferência (restaurado × produção, medida no mesmo dia pelo inventário):**
  - `count(*)` de **todas** as tabelas de `public`, `auth` e `supabase_migrations` iguais;
  - impressão digital do `public` (com e sem `loja_id`, seção 4.2 item 12) igual;
  - SHA-256 por seção do inventário (políticas, ACL, privilégios padrão, funções, triggers, views) igual, exceto as
    diferenças da lista fechada;
  - definição, dono e ACL da `vw_bairros_web` existente iguais (seção 10.1).
- **Resultado:** relatório sem dado pessoal (contagens e hashes) no cofre; o restaurado é apagado.
- **Regra:** sem ensaio aprovado **e** cópia fora da máquina conferida, **nenhuma** etapa que escreve (4, 6, 9) roda. Um
  dump novo (por exemplo, se a fase atrasar) exige novo ensaio.

### 7.3 Reexportação das 8 tabelas antes da carga (etapa 8; só leitura, congelado)

- **Quando:** com o congelamento de pé (seção 5), **imediatamente antes** da carga, depois do gate. Se passar mais de 1 h
  entre a reexportação e a carga, ou se o congelamento cair, refaz.
- **O quê:** `pg_dump --data-only -Fc` das 8 tabelas que a carga altera (`loja`, `horarios`, `categorias`, `produtos`,
  `grupos_opcoes`, `opcoes`, `bairros`, `cupons`), mais a impressão digital delas com e sem `loja_id` e as contagens.
- **Prova:** impressão sem `loja_id` igual à da etapa 7; `loja_id` nulo em todas as linhas; SHA-256 registrado e cópia
  fora da máquina conferida, como na 7.1.
- **Uso:** é a base do `desfazer-carga` (seção 8) e o ponto de comparação da conferência da etapa 10.

### 7.4 O banco local não é backup da produção

O Postgres local (o restaurado do backup de 03/12, o do ensaio 7.2 e os do pgTAP) serve para **ensaio de restauração e
validação de migrations**. Ele **não é backup da produção**: é descartável, fica na mesma máquina e é sempre mais velho
que a produção. O backup da fase é o dump 7.1 com a cópia fora da máquina, e só depois do ensaio 7.2 aprovado.

### 7.5 Guarda da pasta de evidências (terá dados pessoais)

O dump do `public` e do `auth` contém dados pessoais (e-mail do dono, e o que mais houver de clientes).

- **Fora do OneDrive e fora do repositório.** Nunca no cofre do Obsidian.
- **Cifrada:** volume ou arquivo cifrado (BitLocker num disco próprio, VeraCrypt ou 7-Zip com AES-256), com a senha no
  KeePassXC. O roteiro grava direto dentro do volume cifrado montado e recusa se ele não estiver montado.
- **Acesso restrito:** ACL da pasta só para o usuário do Alfredo (`icacls`, sem herança). O Claude Code lê só os
  relatórios do inventário e os `SHA256SUMS.txt`, nunca o dump.
- **Separação:** relatórios sem dado pessoal (hashes, inventário de catálogo, contagens) podem ir para o cofre; o dump,
  não.
- **Cópia fora da máquina (7.1):** só o pacote cifrado (7-Zip AES-256 com cabeçalho cifrado) sai do computador; nunca
  o dump aberto. Uma pasta sincronizada (Google Drive, OneDrive) só recebe o pacote cifrado.
- **Retenção:** sem backup da plataforma, o dump da fase **não** é apagado por prazo: fica até existir um dump mais
  novo com ensaio de restauração aprovado (7.2) e cópia fora da máquina conferida. Os relatórios sem dado pessoal
  ficam. O prazo final é decisão do Alfredo e entra no ADR-066.

## 8. Plano de volta atrás

**Só é realista antes de o app usar o `catalogo` e o `loja_id`.** Enquanto o site lê só o `public` sem `loja_id`,
desfazer não quebra nada no ar. Depois que o app passar a ler o `catalogo` ou a gravar `loja_id`, a volta atrás deixa
de ser o script abaixo e vira um plano novo (com ADR).

1. **Repair (etapa 4):** só a tabela do histórico muda; voltar = o repair inverso (`reverted 20261005120000
   20261005130000`, `applied 20261115062110`), com as mesmas confirmações.
2. **Só a carga (etapa 9): `supabase/producao/desfazer-carga.sql`** (modo `desfazer-carga`, Alfredo, uma confirmação),
   escrito e **testado antes** no restaurado do ensaio 7.2, com a carga da staging `298343d` aplicada por cima:
   - **falha fechado**, uma transação só (`psql -1`, `ON_ERROR_STOP`), sem `CASCADE`;
   - confere antes que o estado é o de depois da carga: `loja_id` preenchido nas 8 tabelas com a loja da carga, e a
     impressão sem `loja_id` das 8 tabelas **igual à da reexportação 7.3**; qualquer outra diferença = `raise
     exception` e nada muda (alguém escreveu depois da carga: não se desfaz por cima, vai ao Alfredo);
   - **`loja_id` volta a nulo** nas 8 tabelas (`update … set loja_id = null`, uma tabela por vez, conferindo a
     quantidade de linhas afetadas = contagem da reexportação);
   - apaga as linhas que a carga inseriu no `catalogo`, por `delete` explícito na ordem inversa das chaves estrangeiras
     (nada fora do `catalogo` e das 8 colunas `loja_id`);
   - prova: impressão do `public` **com** `loja_id` igual à da reexportação 7.3 (todos nulos), `catalogo` com as
     contagens de depois do push, e cardápio do app com o mesmo SHA-256.
3. **Push (etapa 6) e carga (etapa 9):** script `supabase/producao/desfazer-fase1.sql`, escrito e **testado antes** no
   Postgres local com o dump do dia restaurado (7.2). Roda **depois** do `desfazer-carga`, se a carga tiver acontecido. Regras do script:
   - **falha fechado:** uma transação só; começa conferindo que o estado é exatamente o de depois da Fase 1
     (objetos da lista fechada da etapa 7) e que **nenhum objeto de fora** depende deles (`pg_depend`); qualquer
     surpresa = `raise exception` e nada muda;
   - **sem `CASCADE`:** cada `drop` é explícito e na ordem inversa da criação (view, funções pela assinatura exata,
     constraint e índices de `loja_id`, colunas `loja_id`, objetos do `catalogo`, schema, role); se algum objeto
     tiver um dependente não previsto, o `drop` falha e a transação desfaz;
   - remove só a `salvar_loja(uuid, jsonb, jsonb)`; a `salvar_loja(jsonb, jsonb)` que o app usa fica;
   - **`btree_gist`:** só é removida se o inventário da etapa 1 mostrou que ela **não existia** antes **e** se, na hora,
     nada além do `catalogo` depende dela; se já existia, ou se tem outros dependentes, fica como está;
   - a `vw_bairros_web` volta ao estado decidido na seção 10 (por exemplo, a legada volta ao nome original, com a
     definição, o dono e a ACL lidos no inventário);
   - marca as versões da lista fechada como `reverted` no histórico (pelo roteiro, com confirmação).
   - Prova do teste local: inventário (todos os controles da 4.2) igual ao de antes do push, e impressão digital do
     `public` igual à do dump.
4. **Erro na carga** não deixa nada (transação única).
5. **Último recurso:** **não há backup da plataforma** (seção 7, ADR-066). O último recurso é restaurar **o dump
   próprio** da etapa 2 (7.1) e, para as 8 tabelas, a reexportação da etapa 8 (7.3), num projeto novo ou no mesmo,
   por procedimento escrito e ensaiado no local antes. Só com OK do Alfredo, e sabendo que **perde tudo o que foi
   escrito depois do dump** (risco residual aceito no ADR-066). Por isso o congelamento e a reexportação imediatamente
   antes da carga.

## 9. Próxima etapa, pronta para o Alfredo autorizar (não implementar ainda)

**Implementar o `scripts/banco/producao.sh` só no modo `inventario`**, num PR próprio, sem merge:
- os outros modos (`backup`, `ensaio-restauracao`, `reexportar`, `previa-push`, `repair`, `push`, `carga`,
  `desfazer-carga`) existem só como recusa explícita ("ainda não
  implementado");
- `supabase/producao/inventario.sql` com o conteúdo da seção 4.2, testado contra o Postgres local com o backup de
  03/12 e contra o banco descartável da homologação local, nunca contra a produção;
- travas da seção 3.1 (com um `COMMIT_APROVADO` de teste) e conexão só por `PG*` + `PGPASSFILE` (seção 3.3), com o
  arquivo de senhas apagado em sucesso, erro e interrupção;
- as consultas da seção 10.1 (`vw_bairros_web` existente) dentro do `inventario.sql`;
- testes no estilo do `scripts/banco/testar-supabase-alvo.sh` e do `tests/e2e-homolog-travas.test.ts`: credencial
  falsa (`psql` falso que registra os argumentos e o ambiente), **recusa de todo modo de escrita**, recusa com o ref
  da homologação no ambiente, commit diferente, árvore suja, hash de arquivo diferente, URL de outro projeto, sessão
  que não abre só de leitura; e **nenhum segredo** em stdout, stderr, log ou evidência (valor marcador procurado em
  tudo o que o roteiro escreveu);
- revisão do ChatGPT (GOV-01) antes de qualquer execução real.

Antes da execução real do inventário: ADR próprio da fase no cofre e OK do Alfredo na hora.

## 10. A `vw_bairros_web` que já existe na produção (achado de 06/12)

**O que se sabe:** a exportação do Alfredo de 05–06/12 (só leitura, pelo painel; hashes no ADR-062 do cofre) trouxe um
arquivo `vw_bairros_web_rows.sql`. Logo, existe uma relação `public.vw_bairros_web` na produção. Nenhuma migration do
repositório anterior à `20261203200003` a cria: foi criada **fora das migrations**. O `src/` do app não a usa.

**Por que bloqueia:** a 200003 faz `create view public.vw_bairros_web` (sem `if not exists`, sem `or replace`). No
`push` ela falharia com "já existe". Trocar por `or replace` está **proibido**: passaria por cima, em silêncio, de uma
view de definição, dono e privilégios desconhecidos. A 200003 também não muda: já está aplicada na homologação, e o
hash dela está na lista fechada.

### 10.1 O que o inventário lê (só leitura, junto com a etapa 1)

Tudo por catálogo do Postgres, sem ler as linhas da view:

1. **Tipo e definição:** `relkind` (view `v` ou materializada `m`), `pg_get_viewdef(oid, true)`, `reloptions`
   (`security_invoker`, `security_barrier`, `check_option`), colunas e tipos (`pg_attribute`), e o SHA-256 da definição.
2. **Dono:** `pg_get_userbyid(relowner)` e os atributos dessa role (`rolcanlogin`, `rolbypassrls`, `rolsuper`) e os
   vínculos dela (seção 4.2, item 1). Dono `postgres` com `security_invoker = false` = a view lê com os privilégios do
   `postgres` (ignora a RLS das tabelas-base): registrar como achado de segurança.
3. **Permissões:** `relacl` decomposta (`aclexplode`): concedente, beneficiário, privilégio, `grantable`; e as ACLs de
   coluna, se houver. Em especial: `anon`/`authenticated` têm `SELECT`? Algum privilégio de escrita?
4. **Dependências, nos dois sentidos** (`pg_depend` + `pg_rewrite`):
   - de quem ela depende: tabelas, colunas e funções que a definição usa (provavelmente `public.bairros`);
   - **quem depende dela:** outras views, funções (`prosrc` que cita o nome, porque `pg_depend` não vê dependência de
     função em SQL dinâmico), políticas e publicações (`pg_publication_tables`).
5. **Comentário** (`obj_description`) e se o PostgREST a expõe (está no `public`: sim, se `anon` tiver `SELECT`).
6. **Uso real, fora do banco (Alfredo, pelo painel, só leitura):** os logs da API do Supabase dos últimos dias
   filtrados por `/rest/v1/vw_bairros_web` (quantas chamadas, de onde vem o `User-Agent`), para saber se algo vivo a usa
   (o site HTML antigo, outra ferramenta). No repositório: `git log -S vw_bairros_web` em todo o histórico e nos
   repositórios irmãos (`Produção`, `test.referencia`).

O resultado (definição, dono, ACL, dependentes, SHA-256 da definição) vai para o cofre e vira a **referência** contra a
qual a migration da decisão confere na hora de rodar (seção 10.2).

### 10.2 Opções para o ADR-067 (proposta; decisão do Alfredo depois da leitura 10.1)

| Opção | O que é | A favor | Contra |
|---|---|---|---|
| **A. Renomear com guarda** (recomendada) | Migration nova, antes da 200003 na lista fechada: se `public.vw_bairros_web` existir **e** a definição, o dono e a ACL baterem com o SHA-256 lido na 10.1 **e** não houver dependente, faz `alter view … rename to vw_bairros_web_legado` e tira o `SELECT` de `anon` e `authenticated` dela; qualquer diferença = `raise exception`. Onde a view não existe (homologação, local), não faz nada. Depois de um período sem uso nos logs, outra migration a remove, por ADR. | Reversível na hora (renomear de volta, ACL lida no inventário); não perde a definição; a 200003 entra sem mudança. | Mais uma migration na lista fechada. Se algo vivo usar a view pelo nome, para de funcionar no `push` (por isso o item 6 da 10.1 antes). Na homologação, o remoto já está na 200005: aplicar uma versão anterior exige `db push --include-all` pelo wrapper, registrado (é no-op lá). |
| **B. Migrar o nome novo** | A view nova da Fase 1 passa a ter outro nome (ex.: `vw_bairros_web_v2`), por migration nova que renomeia na homologação; a legada fica como está. | Não toca a view legada. | Muda o contrato já provado (ADR-054, ADR-060, conferência `3e`, referência da `deriva`, testes) e deixa na produção uma view de dono e ACL desconhecidos, exposta, sem dono no processo. A 200003 ainda falharia no `push` com o nome antigo, então ela teria de sair da lista da produção: produção e homologação ficam com históricos diferentes. |
| **C. Recriar com guarda** | Migration nova, antes da 200003: com a mesma guarda da A, faz `drop view public.vw_bairros_web` (sem `CASCADE`); a 200003 cria a nova. | Estado final igual ao da homologação, sem resto. | Irreversível sem o dump (a definição fica só no dump 7.1 e no relatório 10.1). Mesma questão do `--include-all` da A. |

**Recomendação:** **A**, condicionada à leitura 10.1:
- se houver **dependente** no banco, nenhuma opção roda: volta ao Alfredo com a lista;
- se os logs mostrarem **uso vivo**, decidir primeiro quem usa e como migra (pode virar B);
- se a view legada estiver exposta ao `anon` com dono `postgres` e `security_invoker = false`, é achado de segurança
  independente da Fase 1: card próprio (SEG) e decisão do Alfredo se tira o `SELECT` do `anon` antes, por migration.

A migration escolhida segue o ADR-064 (nada direto no banco), passa por pgTAP local (com a view legada simulada, nos
casos "bate", "definição diferente", "dono diferente", "ACL diferente", "com dependente" e "não existe"), pela
auditoria do ChatGPT (GOV-01) e pela homologação pelo wrapper, e entra na lista fechada da seção 3.4 com o hash.
