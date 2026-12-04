# Fase de produção do banco (Fase 1 no `chefe-paulista`) — PLANO, NÃO EXECUTAR

> **Só documento** (card PROD-01, 04/12). Nada aqui foi rodado. Cada etapa abaixo, **inclusive o inventário só de
> leitura**, exige OK explícito do Alfredo na hora, numa mensagem própria. O roteiro `scripts/banco/producao.sh`
> descrito na seção 3 **ainda não existe**: é desenho para revisão (ChatGPT/GOV-01) antes de ser escrito.
>
> Produção: `chefe-paulista`, ref `rlwmeirtxlocznbpfvff`. Homologação: `chefe-paulista-homolog`, ref `lyxlfhoajxqsdxodlqph`.

## 1. Critérios de entrada (parecer do ChatGPT)

A fase só começa com os três cumpridos e registrados no cofre:

| # | Critério | Situação em 04/12 |
|---|---|---|
| 1 | **Re-carga validada na homologação** com a staging corrigida | Feita em 04/12 com a staging do commit `298343d` do repositório Produção (MANIFEST `e7c860ae…`): mudou só `catalogo.produtos`, 7 linhas, só `categoria_sabor`; segunda carga com a mesma impressão digital; cotações, cardápio do app, `3e` e conferência inteira ok. **Falta o aceite do Alfredo.** |
| 2 | **"Maior dos dois" registrado** | ADR-061 e card TEST-5 (PR #77). Provado com dados sintéticos no pgTAP, nas duas ordens (`docs/arquitetura/ddl-alvo-testes.sql`, 48,00 + 50,00 = 50,00 e 50,00 + 48,00 = 50,00). Com dados reais, só "sem somar" (preços iguais). |
| 3 | **Privilégios padrão homologação × produção MEDIDOS** | **Não cumprido.** O lado da produção vem do backup de 03/12 restaurado no Postgres local (gabarito), não de uma medição no banco no ar. Cumpre-se com a etapa 0 (inventário só de leitura). |

## 2. Princípio: caminho próprio, separado do da homologação

- **Não reutiliza o `supabase-alvo.sh`.** Ele continua recusando `producao push` e `producao carga`, e o modo
  `producao repair` dele **deixa de ser usado** (o repair passa pelo roteiro novo, com as travas abaixo). O roteiro
  novo também não chama o `supabase-alvo.sh` nem lê o `homolog-env` de ninguém.
- **Credencial da produção fora do `.env.local` e do `.env.homolog*`:** fica só no KeePassXC e entra no ambiente do
  processo na hora de rodar. O roteiro nunca a imprime nem a grava (nem em log, nem em evidência).
- **Quem escreve é o Alfredo, no terminal dele.** O roteiro exige terminal interativo (`[ -t 0 ]`) para qualquer passo
  que escreve: confirmação por pipe ou arquivo é recusada. O Claude Code só roda o modo de leitura, e só com OK.
- **Um passo por execução.** Cada passo é um subcomando próprio; não há "rodar tudo".

## 3. Desenho do roteiro `scripts/banco/producao.sh` (a escrever depois da revisão)

```
scripts/banco/producao.sh inventario            # só leitura (etapa 0 e todas as conferências)
scripts/banco/producao.sh backup                # pg_dump do dia + manifesto de hashes (só lê o banco)
scripts/banco/producao.sh repair | push | carga # escrevem; Alfredo, terminal interativo, uma por vez
```

**Travas comuns (antes de abrir qualquer conexão):**
1. `PROD_DB_URL` presente; host do pooler de produção e usuário `postgres.rlwmeirtxlocznbpfvff`; **recusa** se o ref
   da homologação aparecer em qualquer variável do ambiente do processo, ou se a URL não tiver exatamente o ref da
   produção.
2. Árvore do git limpa e commit da `main` mergeado registrado na evidência (o SQL que roda é o do commit, não o da
   cópia de trabalho).
3. Pasta de evidência nova por execução (`C:\projetos\backups-supabase\producao-AAAA-MM-DD\<passo>\`), com
   `SHA256SUMS.txt` e varredura de segredos no fim.

**Modo `inventario` — estritamente só leitura:**
- Conexão com `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30s'`, e o arquivo SQL abre com
  `begin transaction read only;` e termina em `rollback;`. A primeira consulta confere
  `current_setting('transaction_read_only') = 'on'` e **aborta** se não for.
- O SQL do inventário é um arquivo versionado (`supabase/producao/inventario.sql`), revisado antes, só com `select`
  em catálogo do Postgres e contagens; **nenhum dado de cliente** (nada de `pedidos`, `auth.users` etc. além de
  `count(*)` quando preciso).
- O que lê:
  - **privilégios padrão** (`pg_default_acl`) por proprietário e por schema, de **todos** os schemas (não só `public` e
    `catalogo`), mais os globais;
  - **roles:** atributos (`pg_roles`) e vínculos (`pg_auth_members`, com concedente e admin/inherit/set) de `postgres`,
    `anon`, `authenticated`, `service_role`, `authenticator`, `supabase_admin`, e se `vw_bairros_web_dono` existe;
  - **schemas expostos:** `pgrst.db_schemas` do `authenticator` (e a chamada HTTP de leitura com a chave pública,
    como na homologação: `catalogo` tem de dar 406/PGRST106);
  - **extensões** (`pg_extension`: nome, versão, schema);
  - **histórico de migrations** (`supabase_migrations.schema_migrations`) e o local × remoto do `list`;
  - **collation e versão** (`datlocprovider`, `server_version`), para saber se a impressão digital da produção pode ser
    comparada com a da homologação;
  - as seções `1`, `2a`–`2d` do `pos-aplicacao.sql`;
  - a **impressão digital** do `public` (contagem + md5 por tabela, como na homologação) e uma segunda impressão **sem a
    coluna `loja_id`** (`to_jsonb(t) - 'loja_id'`). A coluna só nasce com o push (migration 200005, nas 8 tabelas que a
    carga preenche), então a impressão com a linha inteira muda no push e na carga por causa dela; a sem `loja_id` não
    pode mudar em etapa nenhuma;
  - depois do push: as contagens de `loja_id is null` nas 8 tabelas (todas as linhas, antes da carga; nenhuma, depois).

## 4. Passos da fase (cada um com OK separado do Alfredo, nesta ordem)

| Etapa | O que | Quem roda | Prova esperada |
|---|---|---|---|
| 0 | **Inventário só de leitura** | Claude Code, com OK na hora | Linhas `2d` da produção iguais às do gabarito local (backup de 03/12); diferenças medidas e registradas no cofre (critério 3). Histórico = o do MIG-01. Collation registrada. |
| 1 | **Backup do dia com restauração testada** | Claude Code (`backup` só lê) | `pg_dump` de roles, schema e dados; restaurado num Postgres 17 descartável; a impressão digital do restaurado = a do inventário. Cardápio do app lido da produção pela chave pública e SHA-256 registrado. |
| 2 | **MIG-01: repair do histórico** | Alfredo | `applied 20261005120000 20261005130000` e `reverted 20261115062110`; depois, `list` com só as 5 da Fase 1 (`2026120320000[1-5]`) pendentes. Só a tabela do histórico muda. |
| 3 | **`2d` antes do push** | Claude Code (`inventario`) | Igual à etapa 0 (nada mudou desde então). |
| 4 | **Push das 5 migrations da Fase 1** | Alfredo | `list` com local = remoto. |
| 5 | **Conferência depois do push** | Claude Code (`inventario` + `pos-aplicacao.sql`) | `3e veredito: OK` (vínculo aceito no ADR-060, a confirmar na produção); `2b`/`2c` só com os grants explícitos das migrations; **`2d` depois = `2d` antes**; impressão digital do `public` **sem `loja_id`** igual à do backup, e `loja_id` nulo em todas as linhas das 8 tabelas; cardápio do app com o mesmo SHA-256. |
| 6 | **Carga** da staging `298343d` (MANIFEST `e7c860ae…`, hash conferido na hora) | Alfredo | Numa transação (`psql -1`). Depois: tabelas do `catalogo` com a mesma impressão digital da homologação depois da re-carga de 04/12 (ids `uuid5` determinísticos; se a collation for a mesma); no `public`, a impressão sem `loja_id` igual à de antes, e `loja_id` preenchido em todas as linhas das 8 tabelas; cardápio do app com o mesmo SHA-256. **Sem segunda carga na produção** (a idempotência já foi provada na homologação), salvo pedido do Alfredo. |
| 7 | **Conferência final** | Claude Code (só leitura) | `pos-aplicacao.sql` inteiro e `3e`; cotações da homologação repetidas, só leitura (`set local role service_role`), com os mesmos valores; `2d` igual ao da etapa 0. |

## 5. Critérios de parada

Qualquer um destes: **parar, não repetir, não "consertar" na hora**, e levar ao Alfredo o erro completo e a evidência.

- O inventário não abre em modo só de leitura, ou mostra algo fora do esperado: `2d` diferente do gabarito sem
  explicação, role inesperada, `catalogo` já existente, `vw_bairros_web_dono` já existente, histórico diferente do
  MIG-01, extensão faltando.
- O backup não restaura, ou a impressão digital do restaurado difere da do banco.
- Depois do repair, `list` mostra pendente diferente das 5 da Fase 1.
- Qualquer erro no push ou na carga (a carga é uma transação; erro = nada fica).
- `3e FALHOU`, ou `2b`/`2c`/`2d` com privilégio além do grant explícito das migrations.
- Cardápio do app com SHA-256 diferente, ou impressão digital do `public` sem `loja_id` diferente da do backup.
- Site no ar com erro depois de qualquer etapa (conferir a página e os logs da Vercel).

## 6. Plano de volta atrás

O site no ar lê só o `public`; o `catalogo` ainda não é lido pelo app. Por isso a volta atrás vai do mais leve ao mais
pesado:

1. **Repair (etapa 2):** só a tabela do histórico muda; voltar = o repair inverso (`reverted 20261005120000
   20261005130000`, `applied 20261115062110`), com OK.
2. **Push (etapa 4):** script de **desfazer** escrito e **testado antes** no Postgres local com o backup do dia
   restaurado (etapa 1): retira a view `vw_bairros_web`, a role `vw_bairros_web_dono`, as funções `fn_cotar_pedido` e
   `salvar_loja`, o schema `catalogo` e as colunas `loja_id` (e a `unique` da `public.loja`) que a 200005 criou, e marca as 5 versões como `reverted`.
   Prova do teste local: impressão digital do `public` igual à do backup, e o `pos-aplicacao`/inventário igual ao de
   antes do push.
3. **Carga (etapa 6):** erro na carga não deixa nada (transação única). Se for preciso desfazer uma carga que deu certo:
   o mesmo script de desfazer: o `catalogo` sai inteiro e as colunas `loja_id` do `public` saem com ele (elas nasceram
   no push; antes não existiam).
4. **Último recurso:** restaurar o backup do dia (etapa 1). Só com OK do Alfredo, e sabendo que perde o que tiver sido
   escrito no `public` depois do backup (pedidos, mudanças no painel). Por isso a fase roda com a loja fechada e o painel
   sem uso.

## 7. Antes de escrever o roteiro

- Revisão deste desenho pelo ChatGPT (GOV-01).
- `inventario.sql` e o script de desfazer escritos e testados contra o Postgres local com o backup de 03/12, com testes
  das travas (ref da homologação no ambiente, URL de outro projeto, terminal não interativo, árvore suja), no estilo do
  `scripts/banco/testar-supabase-alvo.sh`.
- ADR próprio da fase de produção no cofre.
