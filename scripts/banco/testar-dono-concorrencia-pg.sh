#!/usr/bin/env bash
# =====================================================================================================================
# Protótipo do passo 2.6 do ADM-BAIRROS (provisionar o dono ativo na homologação), parecer do ChatGPT de 09/12, manhã:
# o script de correção pega um LOCK TRANSACIONAL POR LOJA (pg_advisory_xact_lock) antes de conferir "não há dono
# ativo", para duas rodadas ao mesmo tempo não criarem dois donos. Roda num Postgres 17 LOCAL e descartável (docker,
# sem porta publicada); não toca na homologação nem na produção. O script de verdade (supabase/correcoes/…) só é
# escrito depois da auditoria do ChatGPT e do OK do Alfredo; este teste prova o mecanismo.
# Casos: com o lock, duas sessões com uids diferentes → exatamente 1 dono, a segunda para com "ja_ha_dono_ativo";
# sem o lock (controle), as mesmas duas sessões → 2 donos (a corrida existe e o teste a enxerga); uid inexistente e
# linha existente param sem mudar nada; lojas diferentes não se bloqueiam.
# Uso (Git Bash, Docker ligado): scripts/banco/testar-dono-concorrencia-pg.sh   → TAP; 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
NOME="dono-concorrencia-teste-$$"; TMP="$(mktemp -d)"
trap 'docker rm -f "$NOME" >/dev/null 2>&1; rm -rf "${TMP:?}"' EXIT
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local postgres:17 >/dev/null || { echo "Bail out! não subiu o postgres:17"; exit 1; }
pronto=0
for _ in $(seq 1 60); do
  if docker logs "$NOME" 2>&1 | grep -q "PostgreSQL init process complete" \
     && docker exec "$NOME" psql -U postgres -XtAc "select 1" >/dev/null 2>&1; then pronto=1; break; fi
  sleep 1
done
[ $pronto = 1 ] || { echo "Bail out! o Postgres local não ficou pronto"; exit 1; }
sql() { docker exec -i "$NOME" psql -U postgres -X -q -A -t -v ON_ERROR_STOP=1 "$@" 2>&1; }

LOJA=00000000-0000-0000-0000-000000000001; LOJA2=00000000-0000-0000-0000-000000000002
U1=11111111-1111-1111-1111-111111111111; U2=22222222-2222-2222-2222-222222222222; U3=33333333-3333-3333-3333-333333333333
sql <<EOF >/dev/null || { echo "Bail out! não deu para montar o esquema"; exit 1; }
create schema auth; create schema catalogo;
create table auth.users (id uuid primary key);
create table catalogo.lojas (id uuid primary key);
create table catalogo.membros_loja (loja_id uuid not null references catalogo.lojas, user_id uuid not null references auth.users,
  papel text not null check (papel in ('dono', 'gerente', 'atendente')), ativo boolean not null default true, unique (loja_id, user_id));
insert into auth.users values ('$U1'), ('$U2'), ('$U3');
insert into catalogo.lojas values ('$LOJA'), ('$LOJA2');
EOF

# O script do passo 2.6 (protótipo). Uma transação; o lock por loja vem ANTES de qualquer conferência. A linha
# "-- ESPERA" só existe no teste: ela segura a transação aberta para a outra sessão chegar no meio.
script() {  # script <loja> <uid> <com_lock 1|0> <espera em s>
  local lock="select pg_advisory_xact_lock(hashtextextended('catalogo.membros_loja:dono:' || '$1', 0));"
  [ "$3" = 1 ] || lock="-- (controle: sem lock)"
  cat <<EOF
begin;
set local lock_timeout = '10s';
$lock
do \$\$
declare v_loja uuid := '$1'; v_uid uuid := '$2'; antes int; depois int;
begin
  if (select count(*) from auth.users where id = v_uid) <> 1 then raise exception 'uid_inexistente'; end if;
  if not exists (select 1 from catalogo.lojas where id = v_loja) then raise exception 'loja_inexistente'; end if;
  if exists (select 1 from catalogo.membros_loja where loja_id = v_loja and papel = 'dono' and ativo) then
    raise exception 'ja_ha_dono_ativo: nada a fazer';
  end if;
  if exists (select 1 from catalogo.membros_loja where loja_id = v_loja and user_id = v_uid) then
    raise exception 'linha_existente: o usuário já tem linha nessa loja (inativa ou outro papel); parar e relatar';
  end if;
  select count(*) into antes from catalogo.membros_loja;
  insert into catalogo.membros_loja (loja_id, user_id, papel, ativo) values (v_loja, v_uid, 'dono', true);
  select count(*) into depois from catalogo.membros_loja;
  if depois <> antes + 1 or (select count(*) from catalogo.membros_loja where loja_id = v_loja and papel = 'dono' and ativo) <> 1 then
    raise exception 'assercao_depois_falhou';
  end if;
end \$\$;
-- ESPERA
select pg_sleep($4);
commit;
EOF
}
donos() { echo "select count(*) from catalogo.membros_loja where loja_id = '$1' and papel = 'dono' and ativo;" | sql; }
limpar() { echo "delete from catalogo.membros_loja;" | sql >/dev/null; }
corrida() {  # corrida <com_lock> → $A e $B (saídas das duas sessões)
  script "$LOJA" "$U1" "$1" 3 | sql > "$TMP/a" & local pa=$!
  sleep 1
  script "$LOJA" "$U2" "$1" 0 | sql > "$TMP/b" & local pb=$!
  wait $pa; wait $pb; A="$(cat "$TMP/a")"; B="$(cat "$TMP/b")"
}

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2"; }
echo "TAP version 13"

corrida 0
[ "$(donos "$LOJA")" = 2 ] && ok "controle SEM lock: duas sessões ao mesmo tempo criam 2 donos (a corrida existe)" || nok "controle sem lock" "donos=$(donos "$LOJA"); A=$A; B=$B"
limpar
corrida 1
if [ "$(donos "$LOJA")" = 1 ] && grep -qF "ja_ha_dono_ativo" <<<"$B" && ! grep -q "ERROR" <<<"$A"; then
  ok "COM lock por loja: a segunda sessão espera, vê o dono e para (ja_ha_dono_ativo); exatamente 1 dono"
else nok "com lock" "donos=$(donos "$LOJA"); A=$A; B=$B"; fi
S="$(script "$LOJA" "$U3" 1 0 | sql)"
grep -qF "ja_ha_dono_ativo" <<<"$S" && [ "$(donos "$LOJA")" = 1 ] && ok "terceira rodada com dono já ativo: para, nada muda" || nok "rodada repetida" "$S"
limpar
S="$(script "$LOJA" 44444444-4444-4444-4444-444444444444 1 0 | sql)"
grep -qF "uid_inexistente" <<<"$S" && [ "$(donos "$LOJA")" = 0 ] && ok "uid inexistente: para, nada muda" || nok "uid inexistente" "$S"
echo "insert into catalogo.membros_loja values ('$LOJA', '$U1', 'atendente', true);" | sql >/dev/null
S="$(script "$LOJA" "$U1" 1 0 | sql)"
grep -qF "linha_existente" <<<"$S" && [ "$(donos "$LOJA")" = 0 ] && ok "usuário já com linha (atendente): para e relata, nada muda" || nok "linha existente" "$S"
limpar
inicio=$(date +%s)
script "$LOJA" "$U1" 1 3 | sql > "$TMP/a" & pa=$!
sleep 1
S="$(script "$LOJA2" "$U2" 1 0 | sql)"; fim=$(date +%s); wait $pa
[ -z "$S" ] && [ $((fim - inicio)) -lt 3 ] && [ "$(donos "$LOJA2")" = 1 ] && ok "lojas diferentes não se bloqueiam (o lock é por loja)" || nok "lojas diferentes" "S=$S; tempo=$((fim - inicio))"

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n testes passaram" || echo "# $falhas de $n falharam"
exit $(( falhas > 0 ))
