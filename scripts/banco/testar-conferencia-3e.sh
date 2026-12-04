#!/usr/bin/env bash
# =====================================================================================================================
# Testes da trava da seção 3e de supabase/conferencia/pos-aplicacao.sql (ADR-060, decisão do Alfredo em 04/12).
# Sobe Postgres 17 DESCARTÁVEIS no Docker (nada de Supabase, nada de .env) e monta só o que a conferência lê:
# roles anon e authenticated, esquema catalogo, a role vw_bairros_web_dono e a view public.vw_bairros_web.
# Em cada cenário, roda a conferência inteira e confere se ela PASSA (sai 0 com "3e veredito: OK") ou FALHA
# (sai diferente de 0 com "3e FALHOU").
#   1) Cluster "local": superusuário de bootstrap = postgres, que cria a role (como o roteiro local, passo 3).
#      Passa só com 0 membros, mesmo com uma role supabase_admin comum (o roles.sql da produção cria uma).
#   2) Cluster "Supabase": superusuário de bootstrap = supabase_admin; postgres é CREATEROLE sem superusuário e cria a
#      role, e o Postgres 16+ dá a ele o vínculo automático (concedido por supabase_admin, admin=t, inherit=f, set=f),
#      igual ao que a homologação mostrou em 04/12. Passa só com exatamente esse membro; a role não pode ser membro de
#      nada; anon e authenticated não são membros dela, nem indiretamente; dono da view = vw_bairros_web_dono. (Outro concedente sozinho não dá para montar: o Postgres registra toda
#      concessão de superusuário em nome do de bootstrap. A regra compara o concedente mesmo assim.)
# Uso (Git Bash, com o Docker ligado): scripts/banco/testar-conferencia-3e.sh → TAP; sai 0 só se tudo passar.
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
RAIZ_W="$(pwd -W 2>/dev/null || pwd)"
NOMES=()
trap 'for c in "${NOMES[@]}"; do docker rm -f "$c" >/dev/null 2>&1; done' EXIT

subir() {  # subir <nome> <superusuário de bootstrap>
  NOMES+=("$1")
  docker run -d --rm --name "$1" -e POSTGRES_USER="$2" -e POSTGRES_DB=postgres -e POSTGRES_PASSWORD=teste \
    -v "$RAIZ_W:/repo:ro" postgres:17 >/dev/null || { echo "Bail out! docker"; exit 1; }
  for _ in $(seq 60); do docker exec "$1" pg_isready -U "$2" -d postgres -q 2>/dev/null && sleep 1 && break; sleep 1; done
}
sql() {  # sql <container> <usuário>   (SQL no stdin)
  docker exec -i -e PGPASSWORD=teste "$1" psql -h 127.0.0.1 -U "$2" -d postgres -X -q -v ON_ERROR_STOP=1 >/dev/null
}

n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -8; }
caso() {  # caso <container> <usuário> <passa|falha> <descrição>
  local saida codigo
  saida="$(docker exec -e PGPASSWORD=teste "$1" psql -h 127.0.0.1 -U "$2" -d postgres -X -At -v ON_ERROR_STOP=1 \
             -f /repo/supabase/conferencia/pos-aplicacao.sql 2>&1)"
  codigo=$?
  if [ "$3" = passa ]; then
    if [ $codigo -eq 0 ] && grep -q '^3e veredito: OK' <<<"$saida"; then ok "$4"; else nok "$4 (esperado: passa; saída $codigo)" "$saida"; fi
  else
    if [ $codigo -ne 0 ] && grep -q '3e FALHOU' <<<"$saida" && ! grep -q '^3e veredito: OK' <<<"$saida"; then ok "$4"
    else nok "$4 (esperado: falha; saída $codigo)" "$saida"; fi
  fi
}

MONTAGEM='
create role anon nologin; create role authenticated nologin; create role outra nologin;
create schema catalogo;
create table catalogo.bairros (id int, nome text);
create role vw_bairros_web_dono nologin noinherit;
create view public.vw_bairros_web as select nome from catalogo.bairros;
grant vw_bairros_web_dono to current_user;                    -- mesma sequência da migration 20261203200003
grant create on schema public to vw_bairros_web_dono;
alter view public.vw_bairros_web owner to vw_bairros_web_dono;
revoke create on schema public from vw_bairros_web_dono;
revoke vw_bairros_web_dono from current_user;'

echo "TAP version 13"

# ---- 1) cluster local -----------------------------------------------------------------------------------------------
L="conf3e-local-$$"; subir "$L" postgres
sql "$L" postgres <<<"$MONTAGEM" || { echo "Bail out! montagem local"; exit 1; }
caso "$L" postgres passa "local: 0 membros"
sql "$L" postgres <<<'grant vw_bairros_web_dono to outra;'
caso "$L" postgres falha "local: 1 membro qualquer"
sql "$L" postgres <<<'revoke vw_bairros_web_dono from outra; alter view public.vw_bairros_web owner to outra;'
caso "$L" postgres falha "local: dono da view diferente"
# o roteiro local restaura o roles.sql da produção, que cria uma role supabase_admin (que não é a de bootstrap)
sql "$L" postgres <<<'alter view public.vw_bairros_web owner to vw_bairros_web_dono; create role supabase_admin superuser nologin;'
caso "$L" postgres passa "local com uma role supabase_admin que não é a de bootstrap: 0 membros"
sql "$L" postgres <<<'grant vw_bairros_web_dono to postgres with admin true, inherit false, set false granted by postgres;'
caso "$L" postgres falha "local com role supabase_admin: o vínculo do Supabase aqui é desvio"

# ---- 2) cluster "Supabase" ------------------------------------------------------------------------------------------
S="conf3e-supabase-$$"; subir "$S" supabase_admin
sql "$S" supabase_admin <<'SQL' || { echo "Bail out! roles supabase"; exit 1; }
create role postgres login createrole password 'teste';
grant create on database postgres to postgres;
alter schema public owner to postgres;
SQL
sql "$S" postgres <<<"$MONTAGEM" || { echo "Bail out! montagem supabase"; exit 1; }
SA() { sql "$S" supabase_admin; }
estado_aceito() {  # volta ao estado medido na homologação
  SA <<'SQL'
do $$ declare r record; begin
  for r in select m.roleid::regrole g, m.member::regrole u, m.grantor::regrole por from pg_auth_members m
            where 'vw_bairros_web_dono'::regrole in (m.roleid, m.member) loop
    execute format('revoke %s from %s granted by %s cascade', r.g, r.u, r.por);
  end loop;
end $$;
grant vw_bairros_web_dono to postgres with admin true, inherit false, set false;
alter view public.vw_bairros_web owner to vw_bairros_web_dono;
SQL
}
# antes de tudo, o vínculo automático tem de ter nascido sozinho (é o que a trava espera)
auto="$(docker exec -e PGPASSWORD=teste "$S" psql -h 127.0.0.1 -U supabase_admin -d postgres -X -At -c \
  "select format('%s/%s/%s/%s/%s', m.member::regrole, m.grantor::regrole, m.admin_option, m.inherit_option, m.set_option)
     from pg_auth_members m where m.roleid = 'vw_bairros_web_dono'::regrole")"
[ "$auto" = "postgres/supabase_admin/t/f/f" ] && ok "Supabase simulado: vínculo automático nasceu como na homologação ($auto)" \
                                            || nok "Supabase simulado: vínculo automático inesperado" "$auto"

caso "$S" postgres passa "Supabase: exatamente postgres por supabase_admin, admin=t inherit=f set=f"
estado_aceito; SA <<<'grant vw_bairros_web_dono to outra;'
caso "$S" postgres falha "Supabase: vínculo aceito + outro membro"
estado_aceito; SA <<<'revoke vw_bairros_web_dono from postgres;'
caso "$S" postgres falha "Supabase: 0 membros (diferente do aceito)"
estado_aceito; SA <<<'grant vw_bairros_web_dono to postgres with inherit true;'
caso "$S" postgres falha "Supabase: postgres com inherit=t"
estado_aceito; SA <<<'grant vw_bairros_web_dono to postgres with set true;'
caso "$S" postgres falha "Supabase: postgres com set=t"
estado_aceito; SA <<<'revoke admin option for vw_bairros_web_dono from postgres;'
caso "$S" postgres falha "Supabase: postgres com admin=f"
estado_aceito; SA <<<'grant outra to vw_bairros_web_dono;'
caso "$S" postgres falha "Supabase: vw_bairros_web_dono membro de outra role"
estado_aceito; SA <<<'alter view public.vw_bairros_web owner to outra;'
caso "$S" postgres falha "Supabase: dono da view diferente"
estado_aceito; SA <<<'grant vw_bairros_web_dono to anon;'
caso "$S" postgres falha "Supabase: anon membro direto"
estado_aceito; SA <<<'grant outra to authenticated; grant vw_bairros_web_dono to outra;'
caso "$S" postgres falha "Supabase: authenticated membro indireto (por outra role)"
# Pelo próprio postgres: os membros da vw_bairros_web_dono ficam iguais ao aceito, só a regra de anon/authenticated
# acusa. Aqui (como no Supabase) o postgres é membro de anon e authenticated, e o Postgres não aceita vínculo circular;
# por isso o caso tira antes esse vínculo, monta o indireto e depois devolve tudo.
for r in authenticated anon; do
  estado_aceito; SA <<<"revoke outra from authenticated; revoke $r from postgres cascade; grant postgres to $r;"
  caso "$S" postgres falha "Supabase: $r membro indireto pelo próprio postgres (membros da role iguais ao aceito)"
  SA <<<"revoke postgres from $r; grant $r to postgres with admin true, inherit false, set false;"
done

# ADR-060: o que o ADMIN do postgres permite e o que ele não consegue. A conferência é detectiva: não impede, acusa.
estado_aceito; sql "$S" postgres <<<'revoke vw_bairros_web_dono from postgres;' 2>/dev/null
resto="$(docker exec -e PGPASSWORD=teste "$S" psql -h 127.0.0.1 -U supabase_admin -d postgres -X -At -c \
  "select count(*) from pg_auth_members m where m.roleid = 'vw_bairros_web_dono'::regrole and m.member = 'postgres'::regrole
      and m.grantor = 'supabase_admin'::regrole")"
[ "$resto" = 1 ] && ok "ADR-060: o postgres NÃO consegue tirar sozinho o vínculo automático (o REVOKE dele não remove a concessão do supabase_admin)" \
                 || nok "ADR-060: o postgres tirou o vínculo automático" "$resto"
caso "$S" postgres passa "ADR-060: depois da tentativa do postgres, o estado continua o aceito"
sql "$S" postgres <<<'grant vw_bairros_web_dono to postgres with set true, inherit true;' \
  && ok "ADR-060: com o ADMIN, o postgres consegue se conceder SET e INHERIT" \
  || nok "ADR-060: o postgres não conseguiu se conceder SET e INHERIT"
caso "$S" postgres falha "ADR-060: postgres se concedeu SET e INHERIT: a trava acusa"
estado_aceito; sql "$S" postgres <<<'grant vw_bairros_web_dono to outra;' \
  && ok "ADR-060: com o ADMIN, o postgres consegue conceder a role a outra role" \
  || nok "ADR-060: o postgres não conseguiu conceder a role a outra role"
caso "$S" postgres falha "ADR-060: postgres concedeu a role a outra role: a trava acusa"

estado_aceito
caso "$S" postgres passa "Supabase: de volta ao estado aceito, passa de novo"

echo "1..$n"
[ $falhas -eq 0 ] && echo "# todos passaram" || echo "# $falhas falharam"
exit $(( falhas > 0 ))
