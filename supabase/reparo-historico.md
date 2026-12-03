# Acerto do histórico de migrations do Supabase — SÓ ESCRITO, NÃO EXECUTAR

> 03/12/2026 · Claude Code · etapa 4 da Fase 0/1 · card MIG-01. **Nenhum comando abaixo foi rodado.**
> Escrever no histórico de migrations de qualquer projeto (produção ou homologação) exige o **OK explícito do Alfredo na
> hora**, e as migrations da Fase 1 só vão para a homologação depois da auditoria do ChatGPT (GOV-01).

## Por quê

O histórico do Supabase (`supabase_migrations.schema_migrations`) não bate com `supabase/migrations/`:

| Versão | No repositório | No histórico da produção | Situação real (comparação de 03/12, `estado-atual.md`, seção g) |
|---|---|---|---|
| `20261005120000_cardapio` | sim | **não** | aplicada (o `public` da produção é igual ao dela) |
| `20261005130000_visitante_so_le` | sim | **não** | aplicada |
| `20261115062110_remote_schema` | **não** | sim | foto do schema de 15/11 (`db pull`); o conteúdo é o das duas de cima |
| `20261116112829_arq03_passo1…` | sim | sim | aplicada |
| `20261203200001` a `…005` (Fase 1) | sim (PR da etapa 4) | não | **não aplicadas** (esperando o GOV-01) |

Sem o acerto, um `supabase db push` tentaria reaplicar as duas de outubro (tabelas que já existem) e trataria o
`remote_schema` como migration remota desconhecida.

## Produção (`chefe-paulista`, ref `rlwmeirtxlocznbpfvff`) — só com OK do Alfredo na hora

```sh
# 0) Conferir o projeto ligado ANTES (tem de ser o da produção, e só para este acerto):
supabase projects list
supabase migration list                       # mostra local × remoto; guardar a saída

# 1) As duas de outubro: já aplicadas, sem registro → marcar como aplicadas (não roda o SQL delas)
supabase migration repair --status applied 20261005120000 20261005130000

# 2) A foto de 15/11: sem arquivo no repositório e com o mesmo conteúdo das de outubro → tirar do histórico
supabase migration repair --status reverted 20261115062110

# 3) Conferir: local e remoto iguais até 20261116112829; as 5 da Fase 1 aparecem só no local (pendentes)
supabase migration list
```

`repair` só escreve na tabela de histórico; não cria, não altera e não apaga nenhum objeto do banco.

## Homologação (`chefe-paulista-homolog`) — só com OK do Alfredo na hora

A homologação foi montada em 03/12 a partir do backup (schema do `public` + cardápio), **sem** passar pelo CLI, então
o histórico dela está vazio. Antes do primeiro `db push` da Fase 1:

```sh
supabase migration repair --status applied 20261005120000 20261005130000 20261116112829
supabase migration list                       # as 5 da Fase 1 pendentes; nada mais
```

Depois disso (e só depois da auditoria do GOV-01 e do OK do Alfredo), `supabase db push` na homologação aplicaria
`20261203200001` a `20261203200005`, nesta ordem, cada uma numa transação. A carga (`supabase/carga/carga_staging.sql`)
é um passo separado, com `psql -1`.

## O que NÃO fazer

- `supabase db push`, `db reset` ou `migration repair` sem o OK do Alfredo na mensagem.
- `db push --include-all`: reaplicaria as de outubro.
- Recriar `20261009120000_salvar_loja`: ela saiu de `supabase/migrations` de propósito (ADR 001; `docs/historico/`).
