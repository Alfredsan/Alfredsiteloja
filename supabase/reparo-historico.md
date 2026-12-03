# Acerto do histórico de migrations do Supabase — SÓ ESCRITO, NÃO EXECUTAR

> 03/12/2026 · Claude Code · etapa 4 · card MIG-01. **Nenhum comando abaixo foi rodado.**
> Escrever no histórico de migrations de qualquer projeto (produção ou homologação), aplicar migration ou rodar a carga
> exige o **OK explícito do Alfredo na hora**; as migrations da Fase 1 só vão para a homologação depois da auditoria do
> ChatGPT (GOV-01).

## Regra: sempre conexão explícita, nunca projeto ligado

Tudo passa por `scripts/banco/supabase-alvo.sh <alvo> <ação>`, que:

- lê a conexão do `.env.local` (`HOMOLOG_DB_URL` ou `PROD_DB_URL`) sem imprimi-la e a passa ao CLI por
  `--remote="<url>"` (CLI v3, versão fixa `supabase@3.5.0`) ou ao `psql`. **Nunca usa `supabase link`** nem `--remote`
  sem URL (que iria para o projeto ligado);
- **recusa** se houver projeto ligado (`supabase/.temp/project-ref`);
- **recusa** push, repair ou carga se a URL tiver o ref da produção (`rlwmeirtxlocznbpfvff`), com uma exceção: o repair
  da produção, que exige `CONFIRMO_REPAIR_PRODUCAO=rlwmeirtxlocznbpfvff` no ambiente. Push e carga na produção são
  recusados sempre;
- recusa `homolog` com a URL da produção colada por engano;
- aceita `--simular`: confere as travas e mostra o comando com a conexão como variável, sem conectar.

O próprio CLI v3 ainda pede confirmação no terminal antes de escrever no histórico ("Confirmation required").

**Estado em 03/12:** o CLI do Supabase não está instalado nesta máquina (nem no PATH, nem como dependência do projeto) e
**não há projeto ligado** (não existe `supabase/.temp/project-ref` no app nem na Produção). O roteiro chama
`npx --yes supabase@3.5.0`. Conferido num Postgres local: `migration list --remote=<url local>` funciona sem
`config.toml` e sem link.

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

```sh
scripts/banco/supabase-alvo.sh homolog list              # guardar a saída
scripts/banco/supabase-alvo.sh homolog repair            # applied: 20261005120000 20261005130000 20261116112829
scripts/banco/supabase-alvo.sh homolog list              # as 5 da Fase 1 pendentes; nada mais
# depois da auditoria do GOV-01 e do OK:
scripts/banco/supabase-alvo.sh homolog push              # aplica 20261203200001 … 005, em ordem
STAGING_DIR=C:/caminho/da/staging-db5986f scripts/banco/supabase-alvo.sh homolog carga   # psql -1, uma transação
scripts/banco/supabase-alvo.sh homolog conferir          # só leitura: checklist da seção abaixo
```

### Conferência depois do push na homologação (parecer GOV-01, 03/12) — só escrito, não rodado

Roda depois do `homolog push` (e de novo depois da `carga`), com o OK do Alfredo. `homolog conferir` executa
`supabase/conferencia/pos-aplicacao.sql`: transação READ ONLY que termina em ROLLBACK e só lê o catálogo do Postgres.
O **gabarito** é a mesma consulta no Postgres local (`rodar-etapa4.sh`, passo 9, arquivo `conferencia-local.txt`
anexado ao PR). Guardar a saída da homologação e comparar linha a linha; qualquer diferença fora das esperadas abaixo
para tudo e volta para o Alfredo.

1. **Esquemas expostos pelo PostgREST: `catalogo` fora da lista.**
   - Painel da homologação: Settings > API > *Exposed schemas* = só `public` e `graphql_public` (o padrão). **Não**
     acrescentar `catalogo`: o site lê só `public.vw_bairros_web` e as tabelas do `public`.
   - Pela API, com a chave pública da homologação (lida do `.env.homolog` do card do E2E, sem imprimir):
     `curl -s -o /dev/null -w '%{http_code}' -H "apikey: $CHAVE" -H "Accept-Profile: catalogo" "$URL/rest/v1/lojas?select=id"`
     tem de dar **406** (erro `PGRST106`, esquema não exposto). E `"$URL/rest/v1/vw_bairros_web?select=nome&limit=1"`
     com `Accept-Profile: public` tem de dar 200.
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
   - `3c`: no gabarito local, **0 vínculos**. **Diferença esperada no Supabase:** 1 vínculo, `postgres membro de
     vw_bairros_web_dono (admin=true, inherit=false, set=false)`, que o Postgres 16+ cria sozinho quando um usuário
     sem superusuário (o `postgres` do Supabase) cria a role. Com `inherit=false` e `set=false`, ele não herda nem
     vira a role. Qualquer outro vínculo, ou esse com `inherit` ou `set` `true`, é problema;
   - `3d`: SELECT só nas colunas `id, loja_id, nome, cidade, polo_id, taxa, ativo` de `catalogo.bairros` e
     `id, ativo` de `catalogo.lojas`, `tabelas inteiras no catalogo = 0`, e as duas políticas `*_view_publica` (`ativo`).

**Rodar a migration da view de novo** com a role já criada (por exemplo, criada à mão antes; uma falha no meio da migration desfaz o CREATE ROLE junto) recusa por causa
desse vínculo automático do `postgres`: é o comportamento pedido no parecer (a migration não tira membro sozinha).
Nesse caso, quem decide o `REVOKE` é o Alfredo.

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

## O que NÃO fazer

- `supabase link`, `supabase db push`, `db reset` ou `migration repair` direto, fora do roteiro.
- `--remote` sem URL (vai para o projeto ligado) ou `db push --include-all` (reaplicaria as de outubro).
- Recriar `20261009120000_salvar_loja`: ela saiu de `supabase/migrations` de propósito (ADR 001; `docs/historico/`).
