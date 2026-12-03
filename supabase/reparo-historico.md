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
```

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
