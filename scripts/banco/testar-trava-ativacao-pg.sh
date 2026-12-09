#!/usr/bin/env bash
# =====================================================================================================================
# Protótipo testável da TRAVA DE ATIVAÇÃO DENTRO DO BANCO (ADM-BAIRROS, PR #89; ajuste do parecer do ChatGPT, 09/12).
# Roda num Postgres 17 LOCAL e descartável (docker, sem porta publicada); não toca na homologação nem na produção.
# O que ele prova (desenho em docs/banco/adm-bairros.md, seção 2.5, "Trava no banco"):
#   - a catalogo.fn_ativar_bairro só muda `ativo` se existir o marco 'site_le_vw_bairros_web' em catalogo.marcos;
#   - ANTES do marco, um `authenticated` com papel `dono` NÃO ativa (P0001 "ativacao_travada"), e o bairro fica inativo;
#   - `authenticated` não grava o marco, não muda `ativo` direto, e a role da função também não grava o marco;
#   - DEPOIS do marco (gravado pela migration de corte, aqui o superusuário), o dono ativa; quem não é dono continua
#     recusado (42501); taxa confirmada diferente da gravada é recusada;
#   - o teto: CHECK de 0 a 50,00 (50,00 passa; 50,01 e -0,01 não).
# É um protótipo do desenho, não a migration: a migration de verdade (com RLS, histórico e as donas da seção 2.4) traz
# estes mesmos casos no pgTAP (B17 a B20).
# Uso (Git Bash, Docker ligado): scripts/banco/testar-trava-ativacao-pg.sh   → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
NOME="trava-ativacao-teste-$$"
trap 'docker rm -f "$NOME" >/dev/null 2>&1' EXIT
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local postgres:17 >/dev/null || { echo "Bail out! não subiu o postgres:17"; exit 1; }
pronto=0
for _ in $(seq 1 60); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || { echo "Bail out! o Postgres local não ficou pronto"; exit 1; }
sql() { docker exec -i "$NOME" psql -U postgres -X -q -A -t -v ON_ERROR_STOP=1 2>&1; }

DONO=11111111-1111-1111-1111-111111111111; OUTRO=22222222-2222-2222-2222-222222222222
LOJA=00000000-0000-0000-0000-000000000001; B=33333333-3333-3333-3333-333333333333

sql <<EOF >/dev/null || { echo "Bail out! não deu para montar o esquema"; exit 1; }
create role authenticated nologin;
create role fn_ativar_bairro_dono nologin noinherit;
create schema auth; create schema catalogo;
create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
grant usage on schema auth to authenticated, fn_ativar_bairro_dono;
grant execute on function auth.uid() to authenticated, fn_ativar_bairro_dono;
grant usage on schema catalogo to authenticated, fn_ativar_bairro_dono;
create table catalogo.bairros (
  id uuid primary key, loja_id uuid not null, nome text not null,
  taxa numeric(10,2) not null constraint bairros_taxa_faixa check (taxa >= 0 and taxa <= 50.00),
  ativo boolean not null default false);
create table catalogo.membros_loja (user_id uuid, loja_id uuid, papel text, ativo boolean);
-- O marco do corte: uma linha por marco conhecido, gravada só pela migration de corte (dona da migration).
create table catalogo.marcos (
  nome text primary key constraint marcos_conhecidos check (nome in ('site_le_vw_bairros_web')),
  registrado_em timestamptz not null default now(),
  evidencia text not null check (length(evidencia) between 10 and 500));
revoke all on catalogo.marcos from public;
grant select on catalogo.marcos to fn_ativar_bairro_dono;
grant select on catalogo.bairros, catalogo.membros_loja to fn_ativar_bairro_dono;
grant update (ativo) on catalogo.bairros to fn_ativar_bairro_dono;
grant select on catalogo.bairros to authenticated;   -- leitura; nenhuma escrita direta
create function catalogo.fn_ativar_bairro(p_bairro uuid, p_taxa_confirmada numeric, p_ativar boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as \$\$
declare v catalogo.bairros%rowtype;
begin
  select * into v from catalogo.bairros where id = p_bairro for update;
  if not found then raise exception 'bairro_inexistente' using errcode = 'P0002'; end if;
  if auth.uid() is null or not exists (select 1 from catalogo.membros_loja m
       where m.user_id = auth.uid() and m.loja_id = v.loja_id and m.papel = 'dono' and m.ativo) then
    raise exception 'sem_papel_dono' using errcode = '42501';
  end if;
  -- TRAVA DO CORTE: enquanto o site lê public.bairros, mudar "ativo" no catalogo não aparece no site.
  if not exists (select 1 from catalogo.marcos where nome = 'site_le_vw_bairros_web') then
    raise exception 'ativacao_travada: o site ainda não lê a vw_bairros_web' using errcode = 'P0001';
  end if;
  if p_taxa_confirmada is distinct from v.taxa then raise exception 'taxa_confirmada_diferente' using errcode = 'P0001'; end if;
  update catalogo.bairros set ativo = p_ativar where id = p_bairro;
  return jsonb_build_object('ok', true, 'bairro_id', p_bairro, 'ativo', p_ativar, 'taxa', v.taxa);
end \$\$;
alter function catalogo.fn_ativar_bairro(uuid, numeric, boolean) owner to fn_ativar_bairro_dono;
revoke all on function catalogo.fn_ativar_bairro(uuid, numeric, boolean) from public;
grant execute on function catalogo.fn_ativar_bairro(uuid, numeric, boolean) to authenticated;
insert into catalogo.membros_loja values ('$DONO', '$LOJA', 'dono', true), ('$OUTRO', '$LOJA', 'gerente', true);
insert into catalogo.bairros (id, loja_id, nome, taxa) values ('$B', '$LOJA', 'Bairro Teste', 18.00);
EOF

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
como() {  # como <uid> <sql> → saída (stdout+stderr) como authenticated com esse uid
  printf "set role authenticated; set request.jwt.claim.sub = '%s'; %s\n" "$1" "$2" | sql
}
ativo() { echo "select ativo from catalogo.bairros where id = '$B';" | sql; }
espera() {  # descrição, saída, trecho esperado, ativo esperado
  if grep -qF -- "$3" <<<"$2" && [ "$(ativo)" = "$4" ]; then ok "$1"; else nok "$1" "saída: $2; ativo: $(ativo)"; fi
}

echo "TAP version 13"
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "ANTES do marco: dono NÃO ativa (P0001 ativacao_travada); o bairro fica inativo" "$S" "ativacao_travada" f
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, false);")"
espera "ANTES do marco: desativar também é travado (nada muda no site enquanto ele lê public.bairros)" "$S" "ativacao_travada" f
S="$(como $DONO "insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'tentativa do authenticated');")"
espera "authenticated não grava o marco" "$S" "permission denied for table marcos" f
S="$(como $DONO "update catalogo.bairros set ativo = true where id = '$B';")"
espera "authenticated não muda ativo direto" "$S" "permission denied for table bairros" f
S="$(printf "set role fn_ativar_bairro_dono; insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'tentativa da role da funcao');\n" | sql)"
espera "a role dona da função também não grava o marco" "$S" "permission denied for table marcos" f
S="$(echo "insert into catalogo.marcos (nome, evidencia) values ('outro_marco', 'nome fora da lista conhecida');" | sql)"
espera "marco com nome fora da lista: CHECK recusa" "$S" "marcos_conhecidos" f

# Corte: a migration de corte (aqui, o superusuário local) grava o marco com a evidência.
echo "insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'PR da troca de leitura mesclado e publicado (teste)');" | sql >/dev/null
S="$(como $OUTRO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "DEPOIS do marco: quem não é dono continua recusado (42501)" "$S" "sem_papel_dono" f
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 17.00, true);")"
espera "DEPOIS do marco: taxa confirmada diferente da gravada é recusada" "$S" "taxa_confirmada_diferente" f
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "DEPOIS do marco: o dono ativa com a taxa confirmada" "$S" '"ativo": true' t

# Teto duro (decisão de 09/12): CHECK de 0 a 50,00.
for caso in "50.01:bairros_taxa_faixa" "-0.01:bairros_taxa_faixa" "50.00:UPDATE"; do
  v="${caso%%:*}"; t="${caso#*:}"
  S="$(echo "update catalogo.bairros set taxa = $v where id = '$B'; select 'UPDATE';" | sql)"
  grep -qF -- "$t" <<<"$S" && ok "teto: taxa $v → ${t/UPDATE/aceita}" || nok "teto: taxa $v" "$S"
done

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n testes passaram" || echo "# $falhas de $n falharam"
exit $(( falhas > 0 ))
