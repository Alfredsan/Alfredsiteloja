# Acerto do histórico de migrations do Supabase — SÓ ESCRITO, NÃO EXECUTAR

> **Quem executa (GOVERNANCE v3.2, seção 0, item 3(c)):** toda escrita e todo dump em banco remoto são executados **só pelo
> Alfredo**, em terminal próprio, sem agente na sessão, um OK por etapa. Onde este documento sugerir outra coisa, vale a
> GOVERNANCE.

> 03/12/2026 · Claude Code · etapa 4 · card MIG-01. **Nenhum comando abaixo foi rodado.**
> Escrever no histórico de migrations de qualquer projeto (produção ou homologação), aplicar migration ou rodar a carga
> exige o **OK explícito do Alfredo na hora**; as migrations da Fase 1 só vão para a homologação depois da auditoria do
> ChatGPT (GOV-01).

## Regra: sempre conexão explícita, nunca projeto ligado

Tudo passa por `scripts/banco/supabase-alvo.sh <alvo> <ação>`, que:

- lê a conexão **só de variáveis da sessão** (`HOMOLOG_DB_URL` ou `PROD_DB_URL`; desde 29/12). O `.env.local` é ignorado.
  A senha nunca é argumento nem aparece na saída, e **nenhum container é usado** (a senha ficaria na configuração dele): o
  CLI do Supabase (3.5.0) recebe `--remote=<url sem a senha>` e a senha por `PGPASSWORD`; o `psql` (18, instalado nesta
  máquina) recebe `PGHOST`, `PGUSER`, `PGPASSWORD` etc. Nada é baixado na hora: os dois executáveis têm caminho fixo e só
  rodam se o SHA-256 for o fixado no roteiro. As variáveis `PG*` que já estiverem na sessão são ignoradas, e os
  dois só conectam com TLS (`PGSSLMODE=require`). **Nunca usa `supabase link`** nem `--remote`
  sem URL (que iria para o projeto ligado);
- **recusa** se houver projeto ligado (`supabase/.temp/project-ref`);
- **recusa** push, repair ou carga se a URL tiver o ref da produção (`rlwmeirtxlocznbpfvff`), com uma exceção: o repair
  da produção, que exige `CONFIRMO_REPAIR_PRODUCAO=rlwmeirtxlocznbpfvff` no ambiente. Push e carga na produção são
  recusados sempre;
- recusa `homolog` com a URL da produção colada por engano;
- **exige `HOMOLOG_REF` na sessão** para qualquer ação na homologação (parecer GOV-01 sobre o #74, 04/12):
  não vazio, 20 letras minúsculas, diferente do ref da produção e igual ao ref conhecido da homologação
  (`lyxlfhoajxqsdxodlqph`, `chefe-paulista-homolog`, fixado no próprio script);
- **recusa a URL da homologação que não aponte para esse ref**: só passa o host `db.<ref>.supabase.co` com usuário
  `postgres`, ou um host `*.pooler.supabase.com` com usuário `postgres.<ref>`. O ref só na senha, no banco ou num
  pedaço do host não serve. A URL da produção passa pela mesma regra, com o ref dela;
- recusa a URL sem senha, com parâmetro (`?host=` trocaria o servidor depois da conferência) ou com caractere de controle;
- **`push` exige o commit e o conteúdo aprovados** (`--commit=<SHA completo>` e `--sha256=<64 dígitos>`) e confere por
  código, antes de conectar: `origin` oficial, HEAD igual ao commit aprovado, à `main` local do `origin` e à `main` do GitHub
  naquele momento, e árvore limpa. A migration é copiada do commit byte a byte, sem converter fim de linha; o SHA-256 da
  cópia é conferido antes de conectar e de novo logo antes da escrita;
- **`push` aplica uma migration por chamada**, a que for nomeada, e só se ela for a única pendente até a versão dela. Depois
  confere o histórico, roda o `conferir`, registra tudo e **para**. Sai com o código do CLI se ele falhar, e com 10 se a
  migration entrou mas a conferência não bate. Nos dois casos: não repetir, não corrigir à mão;
- **antes de escrever** (`repair`, `push`, `carga`): imprime o alvo (ref, host, usuário, porta e banco; nunca a
  senha) e o que está pendente, por consulta só de leitura (`db push --dry-run` no push; `migration list` no repair e
  na carga). Depois pede que se **digite o ref do alvo**. Qualquer outra resposta, ou nenhuma, cancela sem escrever;
- **sem `eval`**: cada comando é um array executado com argumentos diretos. A URL (sem a senha) e o `STAGING_DIR` chegam
  como um argumento só e nunca são lidos como sintaxe de shell;
- aceita `--simular`: confere as travas e **só mostra** os comandos, com a conexão como `<DB_URL>`, sem conectar. Não é o
  dry-run. O dry-run real acontece na aplicação: antes de pedir o ref, o `push` mostra o resultado validado e a migration
  exata (nome, SHA-256, tamanho e commit).

Testes das travas: `scripts/banco/testar-supabase-alvo.sh` (121 casos, TAP). Não conecta em nada: usa CLI e
`psql` falsos que só gravam o que receberam, e prova que `npx` e `docker` nunca são chamados. Inclui URL e `STAGING_DIR` com espaço, aspas, `;`, `$(...)` e
crase; nada disso é executado.

O próprio CLI do Supabase ainda pede confirmação no terminal antes de escrever ("Confirmation required"). **A opção `--yes`
do CLI do Supabase nunca é passada**, e o roteiro apaga `SUPABASE_YES` do ambiente, para essa confirmação não ser pulada. **Rodado por um agente, sem terminal, o CLI
recusa a escrita** e nada muda (medido em 29/12, num Postgres local): `repair` e `push` só andam num terminal com uma pessoa.

### Pôr a conexão na sessão (PowerShell 7)

O `Read-Host` esconde o que se digita e não deixa o valor no histórico. Nunca escreva a URL na linha de comando. O `finally`
limpa as variáveis também em erro ou cancelamento (Ctrl+C). Fechar a janela do terminal também as descarta.

```powershell
try {
  $env:HOMOLOG_REF = '<ref da homologação: REF_HOMOLOG_CONHECIDO no supabase-alvo.sh>'
  $env:HOMOLOG_DB_URL = Read-Host -MaskInput 'URL do banco da homologação'
  & 'C:\Program Files\Git\bin\bash.exe' scripts/banco/supabase-alvo.sh homolog list
  "código de saída: $LASTEXITCODE"
} finally {
  Remove-Item Env:HOMOLOG_DB_URL, Env:HOMOLOG_REF -ErrorAction SilentlyContinue
}
```

**Estado em 29/12:** o CLI do Supabase 3.5.0 já está nesta máquina, no cache do npm, e o SHA-512 do pacote foi conferido com o
do registro do npm. Se o cache for limpo, o roteiro recusa (não baixa outro): reinstalar a mesma versão e conferir de novo é
passo à parte. Em 03/12, **não havia projeto ligado** (não existe `supabase/.temp/project-ref` no app nem na Produção).
Conferido num Postgres local: `migration list --remote=<url local>` funciona sem `config.toml` e sem link.

## Por quê

O histórico do Supabase (`supabase_migrations.schema_migrations`) não bate com `supabase/migrations/`:

| Versão | No repositório | No histórico da produção | Situação real (comparação de 03/12, `estado-atual.md`, seção g) |
|---|---|---|---|
| `20261005120000_cardapio` | sim | **não** | aplicada (o `public` da produção é igual ao dela) |
| `20261005130000_visitante_so_le` | sim | **não** | aplicada |
| `20261115062110_remote_schema` | **não** | sim | foto do schema de 15/11 (`db pull`); o conteúdo é o das duas de cima |
| `20261116112829_arq03_passo1…` | sim | sim | aplicada |
| `20261203200001` a `…005` (Fase 1) | sim (PR da etapa 4) | não | **não aplicadas** (esperando o GOV-01) |

Sem o acerto, um push tentaria reaplicar as duas de outubro (tabelas que já existem).

## Homologação (`chefe-paulista-homolog`) — cada passo só com OK do Alfredo na hora

Montada em 03/12 a partir do backup, **sem** o CLI: o histórico dela está vazio.

Antes do primeiro comando, a conexão e o `HOMOLOG_REF` entram na sessão, como acima (o ref não é segredo; sem ele, o
roteiro recusa toda ação na homologação). Cada ação de escrita mostra o alvo e o pendente e pede
o ref digitado.

```sh
scripts/banco/supabase-alvo.sh homolog list              # guardar a saída
scripts/banco/supabase-alvo.sh homolog repair            # applied: 20261005120000 20261005130000 20261116112829
scripts/banco/supabase-alvo.sh homolog list              # as 5 da Fase 1 pendentes; nada mais
# depois da auditoria do GOV-01 e do OK:
scripts/banco/supabase-alvo.sh homolog push 20261203200001_….sql --commit=<SHA aprovado> --sha256=<hash aprovado>
#   uma por chamada, com OK e conferência entre elas
STAGING_DIR=C:/caminho/da/staging-db5986f scripts/banco/supabase-alvo.sh homolog carga   # psql -1, uma transação
scripts/banco/supabase-alvo.sh homolog conferir          # só leitura: checklist da seção abaixo
```

### Conferência depois do push na homologação (parecer GOV-01, 03/12; rodada na homologação em 04/12)

**Quando rodar (ADR-060, 04/12):** depois de **qualquer mudança de privilégios** (migration, GRANT/REVOKE, role nova ou
alterada, vínculo de role, política RLS, troca de dono, mudança dos esquemas expostos no painel) e **antes de cada
liberação** (antes de passar de uma etapa à seguinte, de pôr no ar uma rota ou tela que leia o banco e de levar
qualquer coisa da homologação para a produção). Em especial: depois do `homolog push` e de novo depois da `carga`.
A conferência é **detectiva**: ela não impede que alguém mude um privilégio, só acusa depois. Por isso tem de rodar
nesses momentos, e um `3e FALHOU` (ou qualquer diferença do esperado) para a liberação até o Alfredo decidir.

Roda com o OK do Alfredo. `homolog conferir` executa
`supabase/conferencia/pos-aplicacao.sql`: transação READ ONLY que termina em ROLLBACK e só lê o catálogo do Postgres.
O **gabarito** é a mesma consulta no Postgres local (`rodar-etapa4.sh`, passo 9, arquivo `conferencia-local.txt`
anexado ao PR). Guardar a saída da homologação e comparar linha a linha; qualquer diferença fora das esperadas abaixo
para tudo e volta para o Alfredo.

1. **Esquemas expostos pelo PostgREST: `catalogo` fora da lista.**
   - Painel da homologação: Settings > API > *Exposed schemas* = só `public` e `graphql_public` (o padrão). **Não**
     acrescentar `catalogo`: o site lê só `public.vw_bairros_web` e as tabelas do `public`.
   - Pela API, com a chave pública da homologação (lida do `.env.homolog` do card do E2E, sem imprimir). A chamada
     mostra o **corpo** da resposta e o status, para confirmar o código do erro, e não só o número:
     `curl -s -w '\nHTTP %{http_code}\n' -H "apikey: $CHAVE" -H "Accept-Profile: catalogo" "$URL/rest/v1/lojas?select=id"`
     tem de dar `HTTP 406` **e** um corpo JSON com `"code":"PGRST106"` (esquema não exposto; a mensagem lista os
     esquemas expostos, e `catalogo` não pode estar entre eles). Um 406 com outro código, ou sem corpo, não vale:
     parar e levar ao Alfredo. Guardar o corpo junto com a saída da conferência.
     E `curl -s -w '\nHTTP %{http_code}\n' -H "apikey: $CHAVE" -H "Accept-Profile: public" "$URL/rest/v1/vw_bairros_web?select=nome&limit=1"`
     tem de dar `HTTP 200` com um array JSON (uma linha, só com `nome`). **Antes da carga** o `catalogo` está vazio e o
     array vem `[]` (homologação, 04/12: `Content-Range: */0`). Nesse caso, as colunas da view são conferidas no
     catálogo do Postgres (só leitura; esperado `loja_id, nome, cidade, taxa, ativo`) e pedindo `repasse_entregador` e
     `custo_logistico` pela API, que tem de dar `HTTP 400` com `"code":"42703"` (coluna não existe).
   - Linha `1` da conferência: `pgrst.db_schemas` no `authenticator` (no Supabase costuma vir "não definido"; o valor
     de verdade é o do painel).
2. **Grants efetivos de `anon` e `authenticated` em `catalogo` e `public`** (linhas `2a` a `2d`):
   - `catalogo`: `anon` sem USAGE; `authenticated` com USAGE e nenhum CREATE. Nas tabelas, `anon` com `-` em todas e
     RLS ligada (`rls=true`) em todas. `authenticated`, como no gabarito (desenho do contrato: a RLS só deixa passar o
     **dono ativo** da loja da linha):
     - nada (`-`): `canais`, `limites_sabores`, `lojas`, `mapeamento_legado`, `variacoes`;
     - só SELECT: `membros_loja` (a própria linha), `movimentos_estoque` (razão só de acréscimo) e `vw_saldo_estoque`
       (`security_invoker`, passa pela RLS do razão);
     - SELECT, INSERT, UPDATE, DELETE: as outras 17 (`bairros`, `categorias`, `combo_itens`, `combos`, `cupons`,
       `ficha_base`, `ficha_produto`, `fornecedores`, `grupos_opcoes`, `horarios`, `insumos`, `inventario_inicial`,
       `opcoes`, `parametros_custo`, `precos_produto_canal`, `produtos`, `receitas_producao`);
   - `public`: as mesmas linhas do gabarito para as 8 tabelas do cardápio (o que o app usa hoje não pode mudar);
     `vw_bairros_web` com SELECT para `anon` e `authenticated` e nada mais;
   - funções (`2c`): exatamente 4 linhas: `catalogo.fn_papel_na_loja(uuid)` e `salvar_loja(uuid,jsonb,jsonb)` só para
     `authenticated`; `is_admin()` para os dois (já é assim na produção). `fn_cotar_pedido` para nenhum dos dois;
   - privilégios padrão (`2d`): **nenhuma linha do `catalogo`** (nada de objeto futuro do `catalogo` para `anon` ou
     `authenticated`). No `public`, as 6 do Supabase (`postgres` e `supabase_admin` dão tudo a `anon`, `authenticated`
     e `service_role` em tabela, sequência e função novas): é por isso que cada migration que cria algo no `public`
     faz `revoke all` antes do `grant` (a view, a `salvar_loja`, a `fn_cotar_pedido`). Linha a mais aqui é problema;
3. **Dono e permissões da `vw_bairros_web` depois da migration** (linhas `3a` a `3d`):
   - `3a`: dono `vw_bairros_web_dono`; opções `security_invoker=false,security_barrier=true`; ACL só com SELECT
     (`r`) para `anon`, `authenticated` e `service_role`, além do dono;
   - `3b`: tudo `false`, `connlimit=-1`, `validade=nenhuma`, `create_em_public=false`. A senha não aparece em
     `pg_roles` (sempre `********`) e o `postgres` do Supabase não lê `pg_authid`; com `login=false` nenhuma senha serve.
     A senha nula é conferida no pgTAP local;
   - `3c` e `3e` **no Supabase** (homologação e produção; ADR-060, decisão do Alfredo em 04/12): **exatamente 1 vínculo**,
     `3c postgres membro de vw_bairros_web_dono (admin=t, inherit=f, set=f)`, `3c total de vínculos = 1`,
     `3e membro: postgres (concedido por supabase_admin, admin=t, inherit=f, set=f)`, `3e total de membros = 1`,
     `3e dono da public.vw_bairros_web = vw_bairros_web_dono` e a linha
     `3e veredito: OK (Supabase: só o vínculo aceito no ADR-060, …)`. É o vínculo automático do criador sem superusuário
     (seção abaixo), medido na homologação e aceito. A seção 3e é uma **trava**: com qualquer outro membro, outro
     concedente, `admin=f`, `inherit=t`, `set=t`, sem o membro, com a role membro de outra role, com `anon` ou
     `authenticated` membro dela (direta ou indiretamente, por qualquer cadeia de roles: `pg_has_role(…, 'MEMBER')`;
     linhas `3e anon …` e `3e authenticated … = f`) ou com outro dono da view, ela imprime `3e FALHOU (…)` e a conferência para com erro (saída diferente de 0). Nesse caso: não tirar nada,
     levar ao Alfredo. "Supabase" = o superusuário de bootstrap (oid 10) é `supabase_admin`;
   - `3c` e `3e` **no Postgres local do roteiro** (bootstrap `postgres`, migration rodada por superusuário): 0 vínculos e
     nenhum membro, `3e veredito: OK (bootstrap postgres: nenhum membro; …)`. A migration se faz membro
     (`GRANT vw_bairros_web_dono TO current_user`) só para trocar o dono da view e termina com
     `REVOKE vw_bairros_web_dono FROM current_user`; o pgTAP local confere os 0 vínculos. A trava tem teste próprio:
     `scripts/banco/testar-conferencia-3e.sh` (Postgres descartável; simula o Supabase com `supabase_admin` de bootstrap e
     `postgres` CREATEROLE, e o vínculo nasce sozinho igual ao da homologação);
   - `3d`: SELECT só nas colunas `id, loja_id, nome, cidade, polo_id, taxa, ativo` de `catalogo.bairros` e
     `id, ativo` de `catalogo.lojas`, `tabelas inteiras no catalogo = 0`, e as duas políticas `*_view_publica` (`ativo`).

#### Vínculo automático de quem cria a role: confirmado na homologação e aceito (ADR-060, 04/12)

**Resultado (04/12):** a conferência da homologação mostrou exatamente
`3e membro: postgres (concedido por supabase_admin, admin=t, inherit=f, set=f)`. O Alfredo **aceitou** esse vínculo,
com a condição de a conferência esperar exatamente isso e falhar com qualquer outra coisa (seção `3e` acima). O texto
abaixo é o registro de antes da medição.

O "0 vínculos" acima foi medido com a migration rodada por **superusuário** (o Postgres local). No Supabase, quem roda
é o `postgres`, que **não** é superusuário. No Postgres 16+, quando um usuário com CREATEROLE e sem superusuário cria
uma role, o banco o torna membro dela sozinho, com ADMIN; esse vínculo é concedido pelo superusuário de bootstrap. O
`REVOKE ... FROM current_user` da migration tira só o vínculo que **ela** deu, não esse.

Medido no Postgres 17 local (roteiro, passo 8c: a mesma migration rodada por um usuário CREATEROLE sem superusuário):
sobra **1 vínculo**, `migrador membro (concedido por postgres, admin=t, inherit=f, set=f)`. Com `inherit=f` e
`set=f`, esse membro não herda os privilégios da role nem vira ela, mas continua com ADMIN sobre ela.

Não se sabe se o Supabase gerenciado faz igual (versão, `createrole_self_grant`, quem é o superusuário de bootstrap
lá). **Por isso não se presume nada:**

- se a homologação der `3e total de membros = 0`: igual ao esperado, segue;
- se der **1 membro** `postgres (concedido por supabase_admin ou outro superusuário, admin=t, inherit=f, set=f)`:
  é o risco acima confirmado. **Parar e levar ao Alfredo**, com a saída de `3c` e `3e`. Não tirar o vínculo por conta
  própria: o `postgres` provavelmente nem consegue (o vínculo foi dado por um superusuário), e decidir se ele é
  aceitável (é o que deixa o `postgres` administrar a role depois) é decisão do Alfredo, com ADR (foi o que aconteceu:
  ADR-060);
- qualquer outra linha `3e membro:`, ou um vínculo com `inherit=t` ou `set=t`: problema. Parar.

Consequência para **rodar a migration da view de novo** com a role já criada (por exemplo, criada à mão antes; uma
falha no meio da migration desfaz o CREATE ROLE junto): se esse vínculo existir, a migration o vê como membro
preexistente e **recusa**. É o comportamento pedido no parecer (a migration não tira membro sozinha); quem decide o
`REVOKE` é o Alfredo. **Com o vínculo aceito (ADR-060), isso vale sempre na homologação:** a 20261203200003 já está
aplicada lá e **recusa reexecução** enquanto a role existir (o `postgres` conta como membro preexistente). Reaplicar a
view exige decisão nova do Alfredo (tirar o vínculo, ou apagar a role e a view antes), nunca improviso.

**Na produção**, a mesma migration, rodada pelo `postgres` do Supabase, deve criar a role com o **mesmo estado
esperado** (1 membro, `postgres` concedido por `supabase_admin`, `admin=t, inherit=f, set=f`). Isso é presumido pela
homologação, **não confirmado**: confirmar pela conferência (`3e veredito: OK`) quando a produção chegar a essa etapa,
com OK próprio do Alfredo. Se a produção der outra coisa, a trava falha e a decisão volta ao Alfredo.

## Produção (`chefe-paulista`, ref `rlwmeirtxlocznbpfvff`) — só o repair, com OK do Alfredo na hora

```sh
scripts/banco/supabase-alvo.sh producao list             # só leitura; guardar a saída
CONFIRMO_REPAIR_PRODUCAO=rlwmeirtxlocznbpfvff scripts/banco/supabase-alvo.sh producao repair
#   applied:  20261005120000 20261005130000   (já aplicadas, sem registro; não roda o SQL delas)
#   reverted: 20261115062110                   (foto de 15/11, sem arquivo; mesmo conteúdo das de outubro)
scripts/banco/supabase-alvo.sh producao list             # local e remoto iguais até 20261116112829
```

`repair` só escreve na tabela de histórico; não cria, não altera e não apaga nenhum objeto do banco. Push e carga na
produção ficam fora deste roteiro (o roteiro recusa): entram depois da homologação, com ADR e OK próprios.

### Checklist da produção para push e carga (achados da etapa B na homologação, 04/12; decisões do Alfredo)

Vale quando o push e a carga da produção forem liberados (ADR e OK próprios; hoje o roteiro recusa). Registro no
ADR-061 do cofre.

1. **Privilégios padrão: a homologação não é igual à produção (seção `2d`).** Os privilégios padrão dos objetos que o
   `postgres` criar no `public` são mais restritos na homologação (04/12) do que na produção (backup de 03/12,
   reproduzido no gabarito local):

   | objeto novo do `postgres` no `public` | homologação | produção (gabarito local) |
   |---|---|---|
   | sequência (`S`) | só `postgres` | `postgres`, `anon`, `authenticated`, `service_role` (`rwU`) |
   | função (`f`) | só `postgres` | `postgres`, `anon`, `authenticated`, `service_role` (`X`) |
   | tabela (`r`) | `anon`, `authenticated`, `service_role` só `Dxtm` | os três com tudo (`arwdDxtm`) |

   As linhas do `supabase_admin` são iguais nos dois. Consequência: uma migration que **dependa** do privilégio padrão
   passaria na homologação com menos acesso do que terá na produção. Por isso:
   - **Regra: toda migration faz `REVOKE` explícito antes do `GRANT`** em cada objeto que cria no `public` (e no
     `catalogo`): `revoke all on <objeto> from public, anon, authenticated` (e `service_role`, quando ele também não deve
     ter tudo) e só depois o `grant` do que precisa. As cinco da Fase 1 já fazem: esquema, tabelas e `fn_papel_na_loja`
     do `catalogo` (001 e 002), a view (003), a `fn_cotar_pedido` (004) e a `salvar_loja` (005). Migration nova sem
     isso não passa na revisão;
   - **a seção `2d` do `pos-aplicacao.sql` entra no checklist da produção:** rodar a conferência na produção antes do
     push (só leitura, para registrar as linhas `2d` de lá) e depois; as linhas `2d` da produção têm de bater com o
     gabarito local, e as de objetos que a migration criou, com o `2b`/`2c` esperados (nada além do `grant` explícito).
2. **A carga escreve no `public` (primeira escrita em tabelas do `public`).** Além do `catalogo`, a
   `carga_staging.sql` preenche `loja_id` em **8 tabelas do `public`** (`loja`, `horarios`, `categorias`, `produtos`,
   `grupos_opcoes`, `opcoes`, `bairros`, `cupons`), só onde está nulo (`update public.<t> set loja_id = … where loja_id is
   null`). Na homologação: contagens iguais, o cardápio do app igual ao de antes (mesmo SHA-256), `admins` intocada.
   **Na produção isso pede atenção própria:** são as tabelas que o site no ar lê. Antes da carga: backup com teste de
   restauração do dia, e o cardápio do app registrado (como na homologação); depois: o cardápio do app comparado (tem de
   ser igual) e a impressão digital do `public` (só o `loja_id` muda). A carga roda numa transação só (`psql -1`): se
   falhar, nada fica.
3. **Regra do "maior dos dois" só provada com dados sintéticos.** Nos dados WEB de 04/12, sabores da mesma categoria
   têm o mesmo preço em cada tamanho, então a cotação real só mostrou "sem somar" (56,00 com dois sabores de 56,00). O
   "vale o maior" com preços diferentes está provado no pgTAP do contrato (`docs/arquitetura/ddl-alvo-testes.sql`,
   meio a meio de 48,00 e 50,00 dá 50,00). Repetir com dados reais: card TEST-5.
4. **`categoria_sabor` dos sabores novos do ADR-057 (achado 1, 04/12).** Vieram em minúsculas (`tradicionais`,
   `especiais`…), diferentes dos demais sabores do mesmo grupo (`Pizzas Tradicionais`…), e a cotação recusa a meia a meia
   entre eles (`CATEGORIAS_MISTURADAS`; por exemplo Atum + Frango com Cream Cheese). Correção na origem pelo DeepSeek;
   a staging nova volta à homologação (carga de novo, com OK próprio) antes de qualquer carga na produção.

## O que NÃO fazer

- `supabase link`, `supabase db push`, `db reset` ou `migration repair` direto, fora do roteiro.
- `--remote` sem URL (vai para o projeto ligado) ou `db push --include-all` (reaplicaria as de outubro).
- Recriar `20261009120000_salvar_loja`: ela saiu de `supabase/migrations` de propósito (ADR 001; `docs/historico/`).
