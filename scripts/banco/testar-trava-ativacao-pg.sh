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
#   - o teto: CHECK de 0 a 50,00 (50,00 passa; 50,01 e -0,01 não);
#   - (09/12, manhã, parecer do ChatGPT) a política de catalogo.marcos, com o Supabase modelado: roles anon,
#     authenticated e service_role (esta com BYPASSRLS, como no Supabase) e os privilégios padrão do Supabase no public
#     (e, por segurança, também no catalogo). Dona dedicada marcos_dono (NOLOGIN, NOBYPASSRLS), RLS ligada e FORÇADA,
#     ACL efetiva exata (inclusive TRUNCATE), nenhuma role da API nem da função é membro da dona (direto ou herdado),
#     escrita negada a anon, authenticated, service_role e à role da função; leitura só da role da função; gravação só
#     como marcos_dono (a migration de corte); reversão (B21) e corte repetido recusado.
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
-- Roles do Supabase (modelo): a service_role tem BYPASSRLS de verdade lá; aqui também.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role fn_ativar_bairro_dono nologin noinherit;
create role marcos_dono nologin noinherit nobypassrls;
-- Privilégios padrão do Supabase no public (iguais aos da referência da homologação, 2d) e, no pior caso, também no
-- catalogo: a migration não pode depender de eles não existirem.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create schema auth; create schema catalogo;
create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
grant usage on schema auth to authenticated, fn_ativar_bairro_dono;
grant execute on function auth.uid() to authenticated, fn_ativar_bairro_dono;
grant usage on schema catalogo to anon, authenticated, service_role, fn_ativar_bairro_dono, marcos_dono;
alter default privileges in schema catalogo grant all on tables to anon, authenticated, service_role;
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
-- Contrato da tabela (desenho em docs/banco/adm-bairros.md, seção 2.5): dona dedicada, RLS forçada, nenhum privilégio
-- além da leitura da role da função; a migration de corte grava com "set local role marcos_dono".
alter table catalogo.marcos owner to marcos_dono;
revoke all on catalogo.marcos from public, anon, authenticated, service_role;
grant select on catalogo.marcos to fn_ativar_bairro_dono;
alter table catalogo.marcos enable row level security;
alter table catalogo.marcos force row level security;
create policy marcos_ler on catalogo.marcos for select to fn_ativar_bairro_dono, marcos_dono using (true);
create policy marcos_corte on catalogo.marcos for insert to marcos_dono with check (nome = 'site_le_vw_bairros_web');
create policy marcos_reverter on catalogo.marcos for delete to marcos_dono using (nome = 'site_le_vw_bairros_web');
-- Toda tabela nova do catalogo começa com REVOKE explícito: com privilégio padrão no schema (o pior caso modelado
-- acima), a tabela nasceria com escrita para anon, authenticated e service_role (achado do protótipo, 09/12).
revoke all on catalogo.bairros, catalogo.membros_loja from public, anon, authenticated, service_role;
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

# ---- política de catalogo.marcos (09/12, manhã) ---------------------------------------------------------------------
confere() {  # descrição, sql (como superusuário), esperado exato
  local r; r="$(echo "$2" | sql)"
  [ "$r" = "$3" ] && ok "$1" || nok "$1" "esperado: $3 · veio: $r"
}
confere "modelo: o privilégio padrão está ativo (uma tabela nova SEM revoke nasce com escrita para a API)" \
  "create table catalogo.sem_revoke (x int); select has_table_privilege('authenticated', 'catalogo.sem_revoke', 'INSERT')||'|'||has_table_privilege('service_role', 'catalogo.sem_revoke', 'TRUNCATE'); drop table catalogo.sem_revoke;" \
  "true|true"
confere "marcos: dona marcos_dono, RLS ligada e forçada" \
  "select pg_get_userbyid(relowner)||'|'||relrowsecurity||'|'||relforcerowsecurity from pg_class where oid = 'catalogo.marcos'::regclass;" \
  "marcos_dono|true|true"
confere "marcos: ACL exata (dona e só SELECT da role da função; os padrões do Supabase não sobraram)" \
  "select relacl::text from pg_class where oid = 'catalogo.marcos'::regclass;" \
  "{marcos_dono=arwdDxtm/marcos_dono,fn_ativar_bairro_dono=r/marcos_dono}"
confere "marcos: ACL efetiva de anon, authenticated, service_role e da role da função (SELECT só a função; nenhuma escrita, TRUNCATE, REFERENCES nem TRIGGER)" \
  "select string_agg(r||':'||p||'='||has_table_privilege(r, 'catalogo.marcos', p)::text, ' ' order by r, p)
     from unnest(array['anon','authenticated','service_role','fn_ativar_bairro_dono']) r,
          unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
    where has_table_privilege(r, 'catalogo.marcos', p);" \
  "fn_ativar_bairro_dono:SELECT=true"
confere "marcos: políticas exatas (ler: função e dona; inserir e reverter: só a dona)" \
  "select string_agg(policyname||':'||cmd||':'||array_to_string(roles, ','), ' ' order by policyname) from pg_policies where schemaname = 'catalogo' and tablename = 'marcos';" \
  "marcos_corte:INSERT:marcos_dono marcos_ler:SELECT:fn_ativar_bairro_dono,marcos_dono marcos_reverter:DELETE:marcos_dono"
confere "marcos: nenhuma role da API nem a da função é membro da dona (direto ou herdado), e a dona não é membro de nada" \
  "select coalesce(string_agg(r, ','), '')||'|'||(select count(*) from pg_auth_members where member = 'marcos_dono'::regrole)
     from unnest(array['anon','authenticated','service_role','fn_ativar_bairro_dono']) r where pg_has_role(r, 'marcos_dono', 'MEMBER');" \
  "|0"
confere "marcos: atributos da dona (sem login, sem BYPASSRLS, sem superusuário)" \
  "select rolcanlogin||'|'||rolbypassrls||'|'||rolsuper from pg_roles where rolname = 'marcos_dono';" \
  "false|false|false"
for papel in anon authenticated service_role fn_ativar_bairro_dono; do
  for cmd in "insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'tentativa de escrita')" \
             "update catalogo.marcos set evidencia = 'tentativa de escrita'" "delete from catalogo.marcos" "truncate catalogo.marcos"; do
    S="$(printf "set role %s; %s;\n" "$papel" "$cmd" | sql)"
    grep -qF "permission denied for table marcos" <<<"$S" && ok "marcos: $papel recusado em ${cmd%% *}" || nok "marcos: $papel em ${cmd%% *}" "$S"
  done
done
S="$(printf "set role anon; select count(*) from catalogo.marcos;\n" | sql)"
grep -qF "permission denied for table marcos" <<<"$S" && ok "marcos: anon não lê" || nok "marcos: anon lê" "$S"
S="$(printf "set role service_role; select count(*) from catalogo.marcos;\n" | sql)"
grep -qF "permission denied for table marcos" <<<"$S" && ok "marcos: service_role não lê (o BYPASSRLS não vence a falta de GRANT)" || nok "marcos: service_role lê" "$S"
S="$(printf "set role fn_ativar_bairro_dono; select count(*) from catalogo.marcos;\n" | sql)"
[ "$S" = 0 ] && ok "marcos: a role da função lê (0 linhas antes do corte)" || nok "marcos: a função não lê" "$S"
S="$(printf "begin; set local role marcos_dono; insert into catalogo.marcos (nome, evidencia) values ('outro_marco', 'nome fora da lista conhecida'); commit;\n" | sql)"
grep -qE "marcos_conhecidos|row-level security" <<<"$S" && ok "marcos: nem a dona grava nome fora da lista (CHECK e política)" || nok "marcos: dona grava nome fora da lista" "$S"

# Corte: a migration de corte grava o marco COMO A DONA (set local role marcos_dono), com a evidência.
S="$(printf "begin; set local role marcos_dono; insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'PR da troca de leitura mesclado e publicado (teste)'); commit;\n" | sql)"
[ -z "$S" ] && ok "corte: a migration grava o marco como marcos_dono" || nok "corte como marcos_dono" "$S"
S="$(printf "begin; set local role marcos_dono; insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'corte repetido por engano'); commit;\n" | sql)"
grep -qF "duplicate key" <<<"$S" && ok "B21: reaplicar o corte com o marco gravado para com erro, sem duplicar" || nok "corte repetido" "$S"
S="$(como $OUTRO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "DEPOIS do marco: quem não é dono continua recusado (42501)" "$S" "sem_papel_dono" f
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 17.00, true);")"
espera "DEPOIS do marco: taxa confirmada diferente da gravada é recusada" "$S" "taxa_confirmada_diferente" f
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "DEPOIS do marco: o dono ativa com a taxa confirmada" "$S" '"ativo": true' t

# B21: reversão do corte (migration de reversão, como a dona) volta a travar ativar e desativar.
S="$(printf "begin; set local role marcos_dono; delete from catalogo.marcos where nome = 'site_le_vw_bairros_web'; commit;\n" | sql)"
[ -z "$S" ] && ok "B21: a reversão apaga o marco como marcos_dono" || nok "B21 reversão" "$S"
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, false);")"
espera "B21: depois da reversão, desativar volta a ser travado (o bairro ativado antes continua ativo)" "$S" "ativacao_travada" t
S="$(como $DONO "select catalogo.fn_ativar_bairro('$B', 18.00, true);")"
espera "B21: depois da reversão, ativar volta a ser travado" "$S" "ativacao_travada" t
S="$(printf "begin; set local role marcos_dono; insert into catalogo.marcos (nome, evidencia) values ('site_le_vw_bairros_web', 'corte reaplicado depois da reversao'); commit;\n" | sql)"
[ -z "$S" ] && ok "B21: depois da reversão, o corte pode ser reaplicado uma vez" || nok "B21 reaplicar" "$S"

# Teto duro (decisão de 09/12): CHECK de 0 a 50,00.
for caso in "50.01:bairros_taxa_faixa" "-0.01:bairros_taxa_faixa" "50.00:UPDATE"; do
  v="${caso%%:*}"; t="${caso#*:}"
  S="$(echo "update catalogo.bairros set taxa = $v where id = '$B'; select 'UPDATE';" | sql)"
  grep -qF -- "$t" <<<"$S" && ok "teto: taxa $v → ${t/UPDATE/aceita}" || nok "teto: taxa $v" "$S"
done

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n testes passaram" || echo "# $falhas de $n falharam"
exit $(( falhas > 0 ))
