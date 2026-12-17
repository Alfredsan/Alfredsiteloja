#!/usr/bin/env bash
# =====================================================================================================================
# Testes do scripts/banco-local/ensaio-restauracao.sh com um backup SINTÉTICO (só o que está no repositório: roles do
# Supabase sem senha, as migrations antigas e o supabase/seed.sql), mais um valor-canário. Nenhum dado real.
# Casos (seção 5 de docs/banco/ensaio-restauracao-03-12.md):
#   1. backup certo: restaura, conta, compara com um export sintético, roda o inventário e apaga tudo (saída 0);
#   2. lista de hashes com um hash trocado: para na etapa 1, antes de subir o container;
#   3. schema.sql sem a linha de versão: para na etapa 2;
#   4. data.sql que viola uma constraint: para na etapa 4, e a saída não traz o valor da linha (só o SQLSTATE);
#  4b. roles.sql no formato do Supabase (14/12; a 1ª rodada real parou em CREATE ROLE postgres, 42710): restaura com o
#      cluster nascido com supabase_admin, só o CREATE ROLE supabase_admin fica de fora; sem essa linha, para na etapa 4;
#  4c. lista fechada (ensaio-omissoes.conf, opção B do Alfredo, 14/12): o schema.sql sintético tem os 24 comandos do
#      Supabase que não rodam no postgres:17 (vault e event triggers), e eles falham com o SQLSTATE e a contagem da lista;
#      NEGATIVOS: comando extra fora da lista, lista incompleta, contagem errada, SQLSTATE errado, comando da lista que
#      passa, comando da lista ausente do dump e ENSAIO_OMISSOES com backup que não é o sintético;
#   5. depois de cada caso, nenhum container nem volume do ensaio sobra, e a cópia temporária sumiu;
#   6. o valor-canário nunca aparece na saída nem na pasta de evidência;
#   7. reconciliação (seção 8): tabela igual, diferença esperada, diferença NÃO explicada, coluna excluída do hash
#      (cupons.codigo com canário) e admins só com contagem;
#   8. disco sem cifragem confirmada: para na etapa 0, antes de copiar qualquer arquivo;
#   9. restos de um ensaio anterior (encerrado à força): para na etapa 0 com saída 3.
#  10. NEGATIVOS (parecer do ChatGPT, 10/12, tarde): os contornos não funcionam.
#      a. ENSAIO_DISCO_CMD com backup que não é o sintético: recusa. Inclui (parecer do ChatGPT, 11/12) uma cópia de dump
#         com o antigo comentário "-- ENSAIO-SINTETICO-SEM-DADO-REAL" acrescentado e uma fixture alterada em 1 byte;
#      b. ENSAIO_ICACLS com backup que não é o sintético: recusa;
#      c. ENSAIO_DOCKER_DADOS: recusada sempre (o local sai do próprio Docker);
#      d. disco dos dados do Docker (achado pelo Docker) sem cifragem: para, mesmo com o da cópia temporária cifrado;
#      e. icacls ausente, que falha, que devolve outra entrada na ACL ou saída que não dá para conferir: para
#         (falha fechada), antes de copiar qualquer arquivo.
#  11. VARIANTE EM MEMÓRIA (--memoria; escolha A do Alfredo, 10/12, noite): restaura com PGDATA num tmpfs de verdade,
#      sem volume e com o log desligado (conferidos pelo Docker); NEGATIVOS: stubs de volume/hibernação/paginação/
#      despejo/swap com backup que não é o sintético, volume que não é do VeraCrypt, volume que não dá para conferir
#      (falha fechada: nem com o aceite antigo no stdin, sem pergunta; 11/12), evidência ou cópia temporária fora do
#      volume, ENSAIO_TMP ausente, hibernação ligada, paginação em uso (11/12), despejo de memória ligado, com arquivo
#      dedicado, com LocalDumps ou ilegível (11/12), swap ligado (para na etapa 3), ENSAIO_DOCKER_DADOS e icacls que falha.
#      Parecer do ChatGPT (11/12, #99 91cc524): despejo AO VIVO do kernel ligado ou ilegível, pastas LiveKernelReports e
#      LiveKernelDumps ilegíveis (antes ou depois) ou mudadas durante o ensaio; container sem --ulimit core=0, sem
#      --read-only ou com swap (ENSAIO_SEM_CONTROLE, só com a fixture): cada controle tem o seu negativo.
#      Parecer de 11/12 ~09h (condições 2 e 3): a leitura do despejo ao vivo vem do ensaio-leitura-elevada.ps1 de verdade
#      (modo de teste: pastas e registro simulados) e o roteiro roda sem elevação. NEGATIVOS: FullLiveReportsMax ausente
#      ou 1, chave escrita depois do boot, LiveKernelReportsPath, outro boot, outro usuário, fase errada, sem antes.txt,
#      ENSAIO_ELEVADA ausente ou fora do volume, leitura velha, limite afrouxado, depois.txt de ensaio anterior, leitura
#      de teste com dump fora da lista, roteiro elevado; e, no depois (saída 3): arquivo trocado com o MESMO tamanho (só o
#      LastWriteTimeUtc muda), depois que não aparece (com stub e esperando de verdade), data da chave e fase diferentes.
#  15. COBERTURA (condição 4): relatório cobertura.txt com os arquivos de hash conferido (ou sem lista), o que foi
#      restaurado e reconciliado, e as exclusões (data-supabase-internos.sql não lido, metadados do contador, Auth, API e
#      Storage), sem valor de dado nem hash; nas duas variantes.
#  16. PREFLIGHT (condição 5): --memoria --preflight faz a etapa 0, o swap e a visão do volume pelo Docker e sai sem
#      copiar nem restaurar; com swap ligado, para.
#  14. RÓTULO (decisão [B] do Alfredo, 11/12): todo relatório diz "restauração PARCIAL: não cobre
#      data-supabase-internos.sql" (veredito e linha final, nas duas variantes).
#  12. FIXTURES (parecer do ChatGPT, 11/12): as fixtures são geradas aqui, de forma determinística (fim de linha
#      normalizado), e o trio de SHA-256 de cada uma precisa bater com a lista fixa scripts/banco-local/
#      ensaio-sinteticos.sha256, a mesma que o roteiro lê do commit. Só um backup cujo trio está nessa lista deixa
#      trocar as conferências por stubs; os casos saem como "ENSAIO DE TESTE", mas esse rótulo não é o freio.
#      A lista tem exatamente QTD_SINT linhas de hash (11/12): acrescentar um trio muda este arquivo, que está no CODEOWNERS.
#  13. MANIFEST.txt (11/12): sem lista pelo nome, o roteiro usa o MANIFEST.txt no formato do backup de 03/12 (texto e
#      seção "SHA-256:" com "<hash> *<arquivo>"): hashes certos conferem; um hash trocado para na etapa 1; manifesto sem
#      hashes fica "SEM lista" (integridade NÃO validada).
# Uso (Git Bash, Docker ligado): scripts/banco-local/testar-ensaio-restauracao.sh   → TAP; 0 só se tudo passar.
#      --hashes (sem Docker): imprime as linhas da lista fixa a partir das fixtures geradas agora (para revisar e
#      versionar quando o seed.sql ou as migrations usadas mudarem; a lista só vale depois de commitada).
# =====================================================================================================================
set -uo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../.."
S=scripts/banco-local/ensaio-restauracao.sh
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT
export ENSAIO_TMP="$TMP"; unset ENSAIO_DOCKER_DADOS ENSAIO_ICACLS
LISTA_SINT=scripts/banco-local/ensaio-sinteticos.sha256
CUPOM_CANARIO="CANARIOCUPOM7F3A"
CANARIO="canario-ensaio-7f3a9c@exemplo.invalid"
montar() {  # $1 = pasta: a fixture "base", determinística (fim de linha LF, nada que dependa da máquina ou da hora)
  mkdir -p "$1"
  # roles.sql no formato do pg_dumpall 17 do Supabase (14/12: o ensaio real parou na etapa 4 em CREATE ROLE postgres,
  # 42710): \restrict, a role postgres criada e rebaixada a NOSUPERUSER, supabase_admin, GRANT ... GRANTED BY. Sem senha.
  cat > "$1/roles.sql" <<'R'
--
-- PostgreSQL database cluster dump
--

\restrict EnsaioSinteticoSemDadoReal0000000000000000000000000000000000

SET default_transaction_read_only = off;

SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;

--
-- Roles
--

CREATE ROLE anon;
ALTER ROLE anon WITH NOSUPERUSER INHERIT NOCREATEROLE NOCREATEDB NOLOGIN NOREPLICATION NOBYPASSRLS;
CREATE ROLE authenticated;
ALTER ROLE authenticated WITH NOSUPERUSER INHERIT NOCREATEROLE NOCREATEDB NOLOGIN NOREPLICATION NOBYPASSRLS;
CREATE ROLE authenticator;
ALTER ROLE authenticator WITH NOSUPERUSER NOINHERIT NOCREATEROLE NOCREATEDB LOGIN NOREPLICATION NOBYPASSRLS;
CREATE ROLE postgres;
ALTER ROLE postgres WITH NOSUPERUSER INHERIT CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS;
CREATE ROLE service_role;
ALTER ROLE service_role WITH NOSUPERUSER INHERIT NOCREATEROLE NOCREATEDB NOLOGIN NOREPLICATION BYPASSRLS;
CREATE ROLE supabase_admin;
ALTER ROLE supabase_admin WITH SUPERUSER INHERIT CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS;

--
-- User Configurations
--

--
-- User Config "postgres"
--

ALTER ROLE postgres SET search_path TO E'\\$user', 'public', 'extensions';

--
-- Role memberships
--

GRANT anon TO authenticator WITH INHERIT TRUE GRANTED BY supabase_admin;
GRANT anon TO postgres WITH ADMIN OPTION, INHERIT TRUE GRANTED BY supabase_admin;
GRANT authenticated TO authenticator WITH INHERIT TRUE GRANTED BY supabase_admin;
GRANT authenticated TO postgres WITH ADMIN OPTION, INHERIT TRUE GRANTED BY supabase_admin;
GRANT service_role TO authenticator WITH INHERIT TRUE GRANTED BY supabase_admin;
GRANT service_role TO postgres WITH ADMIN OPTION, INHERIT TRUE GRANTED BY supabase_admin;

\unrestrict EnsaioSinteticoSemDadoReal0000000000000000000000000000000000

--
-- PostgreSQL database cluster dump complete
--

R
  { echo "-- Dumped from database version 17.6"; echo "-- Dumped by pg_dump version 17.6"
    echo "create schema auth; create table auth.users (id uuid primary key, email text unique);"
    echo 'create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;'
    # 14/12: formato do Supabase (schema.sql do backup de 03/12): storage mínimo, extensões, vault e event triggers
    cat <<'SUPA'
create schema storage; create table storage.buckets (id text primary key, name text not null);
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";
COMMENT ON EXTENSION "supabase_vault" IS 'Supabase Vault Extension';
SUPA
    for m in 20261005120000_cardapio.sql 20261005130000_visitante_so_le.sql 20261116112829_arq03_passo1_colunas_imagem_id_nova_sem_fundo.sql; do
      tr -d '\r' < "supabase/migrations/$m"; echo; done
    echo "create view public.vw_bairros_web as select nome, taxa from public.bairros;"
    cat <<'SUPA'
CREATE PUBLICATION "supabase_realtime" WITH (publish = 'insert, update, delete, truncate');
ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";
GRANT ALL ON FUNCTION "vault"."_crypto_aead_det_decrypt"("message" "bytea", "additional" "bytea", "key_id" bigint, "context" "bytea", "nonce" "bytea") TO "postgres" WITH GRANT OPTION;
GRANT ALL ON FUNCTION "vault"."_crypto_aead_det_decrypt"("message" "bytea", "additional" "bytea", "key_id" bigint, "context" "bytea", "nonce" "bytea") TO "service_role";
GRANT ALL ON FUNCTION "vault"."create_secret"("new_secret" "text", "new_name" "text", "new_description" "text", "new_key_id" "uuid") TO "postgres" WITH GRANT OPTION;
GRANT ALL ON FUNCTION "vault"."create_secret"("new_secret" "text", "new_name" "text", "new_description" "text", "new_key_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "vault"."update_secret"("secret_id" "uuid", "new_secret" "text", "new_name" "text", "new_description" "text", "new_key_id" "uuid") TO "postgres" WITH GRANT OPTION;
GRANT ALL ON FUNCTION "vault"."update_secret"("secret_id" "uuid", "new_secret" "text", "new_name" "text", "new_description" "text", "new_key_id" "uuid") TO "service_role";
GRANT SELECT,REFERENCES,DELETE,TRUNCATE ON TABLE "vault"."secrets" TO "postgres" WITH GRANT OPTION;
GRANT SELECT,DELETE ON TABLE "vault"."secrets" TO "service_role";
GRANT SELECT,REFERENCES,DELETE,TRUNCATE ON TABLE "vault"."decrypted_secrets" TO "postgres" WITH GRANT OPTION;
GRANT SELECT,DELETE ON TABLE "vault"."decrypted_secrets" TO "service_role";

--
-- Name: issue_graphql_placeholder; Type: EVENT TRIGGER; Schema: -; Owner: supabase_admin
--

CREATE EVENT TRIGGER "issue_graphql_placeholder" ON "sql_drop"
         WHEN TAG IN ('DROP EXTENSION')
   EXECUTE FUNCTION "extensions"."set_graphql_placeholder"();

ALTER EVENT TRIGGER "issue_graphql_placeholder" OWNER TO "supabase_admin";
CREATE EVENT TRIGGER "issue_pg_cron_access" ON "ddl_command_end"
         WHEN TAG IN ('CREATE EXTENSION')
   EXECUTE FUNCTION "extensions"."grant_pg_cron_access"();
ALTER EVENT TRIGGER "issue_pg_cron_access" OWNER TO "supabase_admin";
CREATE EVENT TRIGGER "issue_pg_graphql_access" ON "ddl_command_end"
         WHEN TAG IN ('CREATE EXTENSION')
   EXECUTE FUNCTION "extensions"."grant_pg_graphql_access"();
ALTER EVENT TRIGGER "issue_pg_graphql_access" OWNER TO "supabase_admin";
CREATE EVENT TRIGGER "issue_pg_net_access" ON "ddl_command_end"
         WHEN TAG IN ('CREATE EXTENSION')
   EXECUTE FUNCTION "extensions"."grant_pg_net_access"();
ALTER EVENT TRIGGER "issue_pg_net_access" OWNER TO "supabase_admin";
CREATE EVENT TRIGGER "pgrst_ddl_watch" ON "ddl_command_end"
   EXECUTE FUNCTION "extensions"."pgrst_ddl_watch"();
ALTER EVENT TRIGGER "pgrst_ddl_watch" OWNER TO "supabase_admin";
CREATE EVENT TRIGGER "pgrst_drop_watch" ON "sql_drop"
   EXECUTE FUNCTION "extensions"."pgrst_drop_watch"();
ALTER EVENT TRIGGER "pgrst_drop_watch" OWNER TO "supabase_admin";
SUPA
  } > "$1/schema.sql"
  { tr -d '\r' < supabase/seed.sql; echo
    echo "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', '$CANARIO');"
    echo "insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');"
  } > "$1/data.sql"
}
alterar() {  # $1 = nome da fixture, $2 = pasta já montada: as variações dos casos 2 a 4
  case "$1" in
    base) ;;
    caso2-hash-trocado) echo "-- mudou" >> "$2/data.sql" ;;
    caso3-sem-versao) sed -i '/^-- Dump/d' "$2/schema.sql" ;;
    caso4-constraint) echo "insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000bb', '$CANARIO');" >> "$2/data.sql" ;;
    caso4b-sem-supabase-admin) sed -i '/^CREATE ROLE supabase_admin;$/d' "$2/roles.sql" ;;
    caso4c-comando-extra) echo 'CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";' >> "$2/schema.sql" ;;
    *) echo "fixture desconhecida: $1" >&2; return 1 ;;
  esac
}
FIXTURES="base caso2-hash-trocado caso3-sem-versao caso4-constraint caso4b-sem-supabase-admin caso4c-comando-extra"
trio() { echo "$(sha256sum "$1/roles.sql" | cut -c1-64) $(sha256sum "$1/schema.sql" | cut -c1-64) $(sha256sum "$1/data.sql" | cut -c1-64)"; }
if [ "${1:-}" = --hashes ]; then
  echo "# trio de SHA-256 (roles.sql schema.sql data.sql) das fixtures do testar-ensaio-restauracao.sh; gerado com --hashes"
  for fx in $FIXTURES; do montar "$TMP/h-$fx" && alterar "$fx" "$TMP/h-$fx" && echo "$(trio "$TMP/h-$fx") $fx"; done
  exit 0
fi
printf '#!/bin/sh\necho 1\n' > "$TMP/disco-cifrado"; printf '#!/bin/sh\necho 2\n' > "$TMP/disco-sem-cifra"
printf '#!/bin/sh\ncase "$1" in *docker_data.vhdx) echo 0;; *) echo 1;; esac\n' > "$TMP/disco-docker-sem-cifra"
printf '#!/bin/sh\nexit 1\n' > "$TMP/icacls-falha"
printf '#!/bin/sh\n[ "$2" = /inheritance:r ] && exit 0\necho "$1 Todos:(OI)(CI)(R)"\n' > "$TMP/icacls-todos"
printf '#!/bin/sh\n[ "$2" = /inheritance:r ] && exit 0\necho "Processados com sucesso 1 arquivos"\n' > "$TMP/icacls-mudo"
chmod +x "$TMP"/disco-* "$TMP"/icacls-*
export ENSAIO_DISCO_CMD="$TMP/disco-cifrado"
docker version >/dev/null 2>&1 || { echo "Bail out! Docker não está rodando"; exit 1; }
n=0; falhas=0
ok()  { n=$((n+1)); echo "ok $n - $1"; }
nok() { n=$((n+1)); falhas=$((falhas+1)); echo "not ok $n - $1"; [ -n "${2:-}" ] && sed 's/^/# /' <<<"$2" | tail -8; }
echo "TAP version 13"

sobrou() { docker ps -aq --filter "name=^ensaio-0312-" | grep -q . || docker volume ls -q --filter "name=^ensaio-0312-" | grep -q . \
           || ls -d "$TMP"/ensaio-0312-* >/dev/null 2>&1; }
canario_em() { grep -rqF "$CANARIO" "$@" 2>/dev/null; }

# ---- caso 12: as fixtures geradas agora batem com a lista fixa versionada (a que o roteiro lê do commit) ----------
# QTD_SINT fixa quantos trios a lista tem: um trio a mais (um novo "sintético") obriga a mudar esta linha, no diff.
QTD_SINT=6
ESPERADO="$(git show "HEAD:$LISTA_SINT" 2>/dev/null | tr -d '\r' | grep -v '^#')"
GERADO="$(for fx in $FIXTURES; do montar "$TMP/f-$fx" && alterar "$fx" "$TMP/f-$fx" && echo "$(trio "$TMP/f-$fx") $fx"; done)"
if [ -n "$ESPERADO" ] && [ "$ESPERADO" = "$GERADO" ] && git diff --quiet HEAD -- "$LISTA_SINT"; then
  ok "caso 12: as $(wc -l <<<"$GERADO") fixtures geradas batem com a lista fixa do commit ($LISTA_SINT), sem mudança local na lista"
else nok "caso 12: fixtures diferentes da lista fixa do commit (ou lista mudada sem commit); revise com --hashes" "$(diff <(echo "$ESPERADO") <(echo "$GERADO"))"; fi
QTD="$(git show "HEAD:$LISTA_SINT" 2>/dev/null | tr -d '\r' | grep -cE '^[0-9a-f]{64} [0-9a-f]{64} [0-9a-f]{64} [a-z0-9-]+$')"
[ "$QTD" = "$QTD_SINT" ] && [ "$(wc -w <<<"$FIXTURES")" = "$QTD_SINT" ] \
  && ok "caso 12: a lista fixa tem exatamente $QTD_SINT trios (o mesmo número de fixtures)" || nok "caso 12: a lista tem $QTD trios; o teste fixa $QTD_SINT"
grep -qE '^/scripts/banco-local/ensaio-sinteticos\.sha256 ' .github/CODEOWNERS && grep -qE '^/scripts/banco-local/testar-ensaio-restauracao\.sh ' .github/CODEOWNERS \
  && grep -qE '^/scripts/banco-local/ensaio-restauracao\.sh ' .github/CODEOWNERS && ok "caso 12: a lista, o gerador das fixtures e o roteiro estão no .github/CODEOWNERS" \
  || nok "caso 12: falta entrada no .github/CODEOWNERS"
grep -qE '^/scripts/banco-local/ensaio-omissoes\.conf ' .github/CODEOWNERS && ok "caso 4c: a lista de omissões (ensaio-omissoes.conf) está no .github/CODEOWNERS" || nok "caso 4c: falta o ensaio-omissoes.conf no .github/CODEOWNERS"
grep -qE '^/scripts/banco-local/ensaio-leitura-elevada\.ps1 ' .github/CODEOWNERS && ok "caso 12: o passo elevado (ensaio-leitura-elevada.ps1) está no .github/CODEOWNERS" || nok "caso 12: falta o ensaio-leitura-elevada.ps1 no .github/CODEOWNERS"
! grep -vE '^[[:space:]]*#' scripts/banco-local/ensaio-leitura-elevada.ps1 | grep -qiE 'Set-ItemProperty|New-ItemProperty|Remove-Item|New-Item|reg(\.exe)? +(add|delete)|Set-Content|Out-File|Add-Content|docker|Invoke-WebRequest|Start-Process' \
  && [ "$(grep -c 'IO.File\]::Open' scripts/banco-local/ensaio-leitura-elevada.ps1)" = 1 ] && grep -q "FileMode\]::CreateNew" scripts/banco-local/ensaio-leitura-elevada.ps1 \
  && ok "caso 11: o passo elevado só lê (nenhum comando que muda registro, apaga, cria pasta, grava outro arquivo ou chama o Docker; uma única gravação, CreateNew)" \
  || nok "caso 11: o passo elevado tem comando de escrita" "$(grep -niE 'Set-ItemProperty|New-Item|Remove-Item|reg |Set-Content|Out-File|docker|IO.File' scripts/banco-local/ensaio-leitura-elevada.ps1)"
! grep -qE 'read -r ACEITE|digite exatamente' "$S" && ok "caso 11: o roteiro não tem mais aceite digitado (nenhum read de confirmação)" || nok "caso 11: o aceite digitado ainda está no roteiro"

# ---- caso 1: backup certo ---------------------------------------------------------------------------------------
B="$TMP/b1"; E="$TMP/e1"; X="$TMP/x1"; montar "$B"; mkdir -p "$X"
(cd "$B" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS)
printf "INSERT INTO public.produtos (id, titulo) VALUES ('p1', 'A (1)'), ('p2', 'B'');(x'), ('p3', 'C');\n" > "$X/produtos_rows.sql"
printf "INSERT INTO public.admins (user_id) VALUES ('u1');\n" > "$X/admins_rows.sql"
juntar() {  # $1 = tabela: as linhas do seed.sql num INSERT só, no formato do export do painel
  local cab; cab="$(tr -d '\r' < supabase/seed.sql | grep -m1 "^insert into public.$1 " | sed -E 's/\) values \(.*$/)/; s/^insert into/INSERT INTO/')"
  printf '%s VALUES %s;\n' "$cab" "$(tr -d '\r' < supabase/seed.sql | grep "^insert into public.$1 " | sed -E 's/^.*\) values //; s/;[[:space:]]*$//' | paste -sd, -)"
}
juntar bairros > "$X/bairros_rows.sql"                                                       # igual
juntar categorias | sed "s/'Super Promoção'/'Super Promoção (troca)'/" > "$X/categorias_rows.sql"   # esperada
juntar cupons | sed "s/'PIZZA20'/'$CUPOM_CANARIO'/" > "$X/cupons_rows.sql"                   # codigo fora do hash: igual
(cd "$X" && sha256sum *_rows.sql > hashes_sql_sha256.txt)
printf 'public.categorias|titulo|teste: título trocado de propósito\r\n' > "$TMP/esperadas.conf"   # CRLF de propósito
SAIDA="$(ENSAIO_DIFERENCAS="$TMP/esperadas.conf" bash "$S" "$B" "$E" "$X" 2>&1)"; COD=$?
printf "%s\n" "$SAIDA" > "$TMP/saida-caso1.txt"   # caso 4b
if [ $COD = 0 ] && grep -q "ENSAIO DE TESTE" <<<"$SAIDA" && ! grep -q "ENSAIO APROVADO" <<<"$SAIDA" \
   && grep -q "hashes conferidos contra o manifesto recebido (SHA256SUMS)" <<<"$SAIDA" && grep -qx "integridade histórica do backup: hashes conferidos contra o manifesto recebido (o roteiro não confere a data do manifesto)" "$E/veredito.txt" \
   && grep -q "major 17" <<<"$SAIDA" && grep -qE '^public\.produtos\|[0-9]+$' "$E/contagens-backup.txt" \
   && grep -qx 'public.produtos|3' "$E/contagens-export.txt" && grep -qx 'public.admins|1' "$E/contagens-export.txt" \
   && grep -qx 'public.admins|1|1|0|contagem|só contagem (igual)' "$E/reconciliacao.txt" \
   && grep -q '^12 impressao-digital · [0-9a-f]\{64\}$' "$E/inventario-hashes.txt" && [ -s "$E/inventario-secao-90.txt" ]; then
  ok "caso 1: backup sintético certo restaura, conta, compara com o export (aspas e parênteses dentro de valores) e roda o inventário"
else nok "caso 1 (saída $COD)" "$SAIDA"; fi
R="$E/reconciliacao.txt"
if grep -qx 'public.bairros|10|10|0|hash|igual (contagem e hash)' "$R" \
   && grep -qE '^public\.categorias\|[0-9]+\|[0-9]+\|0\|hash\|diferente, ESPERADA \(titulo: teste: título trocado de propósito\)$' "$R" \
   && grep -qE '^public\.produtos\|[0-9]+\|3\|-?[0-9]+\|hash\|diferente, NÃO EXPLICADA: linhas,' "$R" \
   && grep -qx 'public.cupons|3|3|0|hash|igual (contagem e hash)' "$R" \
   && grep -q '^reconciliação: 2 iguais, 1 diferentes esperadas, 1 NÃO explicadas, 1 só contagem$' "$R" \
   && grep -q "hashes conferidos com hashes_sql_sha256.txt" "$E/export-origem.txt" \
   && grep -qE '^public\.bairros\|\*\|[0-9a-f]{64}\|[0-9a-f]{64}$' "$E/reconciliacao-hashes.txt" \
   && ! grep -q '^public\.cupons|codigo|' "$E/reconciliacao-hashes.txt" && ! grep -q '^public\.admins|' "$E/reconciliacao-hashes.txt"; then
  ok "caso 1: reconciliação distingue igual, esperada e NÃO explicada; cupons.codigo fora do hash; admins só contagem"
else nok "caso 1: reconciliação" "$(cat "$R" "$E/export-origem.txt" 2>&1)"; fi
if ! grep -rqF "$CUPOM_CANARIO" "$E" && ! grep -qF "$CUPOM_CANARIO" <<<"$SAIDA"; then ok "caso 1: o código de cupom (canário) não aparece na saída nem na evidência"; else nok "caso 1: código de cupom vazou"; fi
sobrou && nok "caso 1: sobrou container, volume ou cópia" || ok "caso 1: nada sobrou (container, volume, cópia)"
grep -qF "restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin)" "$E/veredito.txt" \
  && grep -qF "== ENSAIO DE TESTE (conferência de disco substituída; restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin))" <<<"$SAIDA" \
  && ok "caso 14: o relatório diz \"restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin)\" (veredito e linha final)" || nok "caso 14: rótulo PARCIAL" "$(cat "$E/veredito.txt")"
grep -qx "arquivos com hashes conferidos contra o manifesto recebido (SHA256SUMS): roles.sql, schema.sql, data.sql" "$E/cobertura.txt" \
  && grep -qx "reconciliados com o export de 06/12: as tabelas de public do export (etapa 7, reconciliacao.txt)" "$E/cobertura.txt" \
  && grep -qx -- "- data-supabase-internos.sql (ausente da pasta do backup): sem hash conferido, não copiado, não restaurado e não reconciliado (restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin))" "$E/cobertura.txt" \
  && grep -q -- "^- serviços do Supabase que uma restauração local não valida: Auth" "$E/cobertura.txt" && ! grep -qF "$CANARIO" "$E/cobertura.txt" && ! grep -qF "$CUPOM_CANARIO" "$E/cobertura.txt" \
  && ok "caso 15: relatório de cobertura (ensaio com lista e export): hash conferido, reconciliação e exclusões, sem valor" || nok "caso 15: cobertura" "$(cat "$E/cobertura.txt")"
if ! canario_em "$E" && ! grep -qF "$CANARIO" <<<"$SAIDA"; then ok "caso 1: o canário (que está no data.sql) não aparece na saída nem na evidência"; else nok "caso 1: canário vazou"; fi
if grep -rqE 'INSERT|insert into|@' "$E"; then nok "caso 1: a evidência tem comando SQL ou e-mail"; else ok "caso 1: a evidência não tem comando SQL nem e-mail"; fi
EU="$("${SYSTEMROOT:-C:/Windows}/System32/whoami.exe" | tr -d '\r')"
ACL="$("${SYSTEMROOT:-C:/Windows}/System32/icacls.exe" "$(cygpath -m "$E")" | tr -d '\r' | grep -E ':\(' | sed -E "s|^$(cygpath -m "$E")||I; s/^[[:space:]]+//; s/:\(.*$//")"
if [ -n "$ACL" ] && ! grep -viFxq "$EU" <<<"$ACL" && grep -q "PGDATA no volume" <<<"$SAIDA" && grep -q "dados do Docker em .*docker_data.vhdx" <<<"$SAIDA" \
   && grep -q "^evidência RESTRITA: hash de campo de baixa entropia" "$E/veredito.txt"; then
  ok "caso 1: evidência com ACL só do usuário (conferida pelo icacls), local do Docker achado pelo Docker, PGDATA no volume, aviso de baixa entropia"
else nok "caso 1: ACL, local do Docker, PGDATA ou aviso" "$ACL"; fi

# ---- caso 2: hash trocado ----------------------------------------------------------------------------------------
B="$TMP/b2"; E="$TMP/e2"; montar "$B"; (cd "$B" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS); alterar caso2-hash-trocado "$B"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 1: o hash de data.sql não confere" <<<"$SAIDA" && ! grep -q "== 3" <<<"$SAIDA" \
  && ok "caso 2: hash trocado para na etapa 1, antes do container" || nok "caso 2 (saída $COD)" "$SAIDA"
sobrou && nok "caso 2: sobrou algo" || ok "caso 2: nada sobrou"

# ---- caso 3: sem linha de versão ---------------------------------------------------------------------------------
B="$TMP/b3"; E="$TMP/e3"; montar "$B"; alterar caso3-sem-versao "$B"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 2" <<<"$SAIDA" && grep -q "SEM lista de hashes da época" <<<"$SAIDA" \
  && grep -q "PACOTE RECEBIDO" <<<"$SAIDA" && grep -q "NÃO validam a integridade histórica" <<<"$SAIDA" \
  && ok "caso 3: sem a linha de versão para na etapa 2 (e sem lista, o hash vale como ensaio do pacote recebido, não da integridade histórica)" || nok "caso 3 (saída $COD)" "$SAIDA"
sobrou && nok "caso 3: sobrou algo" || ok "caso 3: nada sobrou"

# ---- caso 4: constraint violada, sem vazar o valor ---------------------------------------------------------------
B="$TMP/b4"; E="$TMP/e4"; montar "$B"; alterar caso4-constraint "$B"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -qE "PAROU na etapa 4: data.sql falhou \(psql:/b/data.sql:[0-9]+: ERROR: +23505\)" <<<"$SAIDA" \
  && ok "caso 4: constraint violada para na etapa 4 com arquivo:linha:SQLSTATE" || nok "caso 4 (saída $COD)" "$SAIDA"
! grep -qF "$CANARIO" <<<"$SAIDA" && ! canario_em "$E" && ok "caso 4: o valor da linha não aparece (nem na evidência)" || nok "caso 4: vazou" "$SAIDA"
sobrou && nok "caso 4: sobrou algo" || ok "caso 4: nada sobrou"

# ---- caso 4b (14/12): roles.sql do Supabase; o cluster nasce com supabase_admin e só o CREATE ROLE dela não roda ---
grep -q "^roles.sql: 1 linha não executada (CREATE ROLE supabase_admin" "$TMP/saida-caso1.txt" && grep -qx "ok: roles.sql" "$TMP/saida-caso1.txt" \
  && ok "caso 4b: roles.sql no formato do Supabase (CREATE ROLE postgres, GRANTED BY supabase_admin) restaura; só o CREATE ROLE supabase_admin fica de fora" \
  || nok "caso 4b: roles.sql do Supabase" "$(cat "$TMP/saida-caso1.txt")"
B="$TMP/b4b"; E="$TMP/e4b"; montar "$B"; alterar caso4b-sem-supabase-admin "$B"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 4: o roles.sql tem 0 linhas CREATE ROLE supabase_admin (esperada exatamente 1)" <<<"$SAIDA" && ! grep -q "ok: roles.sql" <<<"$SAIDA" \
  && ok "caso 4b: roles.sql sem o CREATE ROLE supabase_admin para na etapa 4, antes de restaurar" || nok "caso 4b (saída $COD)" "$SAIDA"
sobrou && nok "caso 4b: sobrou algo" || ok "caso 4b: nada sobrou"

# ---- caso 4c (14/12, opção B): lista fechada e exata do que não roda no postgres:17 (ensaio-omissoes.conf) --------
grep -qx "schema.sql: 24 comando(s) da lista fechada falharam com o SQLSTATE esperado e ficaram de fora (scripts/banco-local/ensaio-omissoes.conf, $(git rev-parse --short HEAD))" "$TMP/saida-caso1.txt" \
  && grep -qx "ok: schema.sql" "$TMP/saida-caso1.txt" \
  && ok "caso 4c: formato do Supabase (vault ausente, event triggers para funções ausentes, auth e storage mínimos): os 24 comandos da lista falham como esperado e o resto restaura" \
  || nok "caso 4c: lista de omissões no caso 1" "$(grep -E 'schema|PAROU' "$TMP/saida-caso1.txt")"
C1="$TMP/e1/cobertura.txt"
[ "$(grep -c '^  - schema.sql|' "$C1")" = 24 ] && grep -qx -- '  - schema.sql|0A000|1|CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";' "$C1" \
  && grep -qx -- '  - schema.sql|42883|1|CREATE EVENT TRIGGER "pgrst_drop_watch" ON "sql_drop"' "$C1" \
  && grep -qx -- "- roles.sql: 1 linha omitida (CREATE ROLE supabase_admin;): supabase_admin é o superusuário do bootstrap local, como no Supabase" "$C1" \
  && ok "caso 15: a cobertura lista os 24 comandos omitidos (com SQLSTATE e contagem) e a linha omitida do roles.sql" || nok "caso 15: comandos omitidos na cobertura" "$(cat "$C1")"
omineg() {  # $1 = descrição, $2 = texto esperado (regex) depois de "PAROU na etapa 4: ", $3 = backup, $4 = lista ("" = a do commit)
  local desc="$1" esp="$2" b="$3" l="$4" e="$TMP/eo-$RANDOM"
  if [ -n "$l" ]; then SAIDA="$(ENSAIO_OMISSOES="$l" bash "$S" "$b" "$e" 2>&1)"; else SAIDA="$(bash "$S" "$b" "$e" 2>&1)"; fi; COD=$?
  if [ $COD = 2 ] && grep -qE "PAROU na etapa 4: $esp" <<<"$SAIDA" && grep -qx "ok: roles.sql" <<<"$SAIDA" && ! grep -qx "ok: schema.sql" <<<"$SAIDA" \
     && ! grep -q "ok: data.sql" <<<"$SAIDA" && ! sobrou && ! grep -qF "$CANARIO" <<<"$SAIDA" && ! canario_em "$e"; then ok "caso 4c: $desc"
  else nok "caso 4c: $desc (saída $COD)" "$SAIDA"; fi
}
B="$TMP/b4c"; montar "$B"; alterar caso4c-comando-extra "$B"
omineg "comando EXTRA que falha e não está na lista: para na etapa 4 (ON_ERROR_STOP)" 'schema.sql falhou \(psql:/b/schema-ensaio.sql:[0-9]+: ERROR: +0A000\)' "$B" ""
B="$TMP/b4m"; montar "$B"; OMI="$(git show HEAD:scripts/banco-local/ensaio-omissoes.conf | tr -d '\r')"
grep -vF 'COMMENT ON EXTENSION "supabase_vault"' <<<"$OMI" > "$TMP/omi-incompleta.conf"
omineg "lista INCOMPLETA (sem o COMMENT ON EXTENSION supabase_vault): para na etapa 4" 'schema.sql falhou \(psql:/b/schema-ensaio.sql:[0-9]+: ERROR: +42704\)' "$B" "$TMP/omi-incompleta.conf"
sed 's/^schema.sql|42883|1|CREATE EVENT TRIGGER "pgrst_ddl_watch"/schema.sql|42883|2|CREATE EVENT TRIGGER "pgrst_ddl_watch"/' <<<"$OMI" > "$TMP/omi-contagem.conf"
omineg "CONTAGEM errada na lista (2 em vez de 1): para na etapa 4, antes de restaurar o schema.sql" 'schema.sql: lista de omissões: o comando da linha [0-9]+ aparece 1 vez\(es\) em schema.sql; a lista fixa 2' "$B" "$TMP/omi-contagem.conf"
sed 's/^schema.sql|0A000|1|CREATE EXTENSION IF NOT EXISTS "supabase_vault"/schema.sql|42P01|1|CREATE EXTENSION IF NOT EXISTS "supabase_vault"/' <<<"$OMI" > "$TMP/omi-sqlstate.conf"
omineg "SQLSTATE errado na lista (42P01 em vez de 0A000): para na etapa 4" 'schema.sql falhou \(psql:/b/schema-ensaio.sql:[0-9]+: ERROR: +0A000\)' "$B" "$TMP/omi-sqlstate.conf"
{ echo "$OMI"; echo 'schema.sql|0A000|1|CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";'; } > "$TMP/omi-passa.conf"
omineg "comando da lista que PASSA (pg_stat_statements): para na etapa 4" 'schema.sql falhou \(psql:/b/schema-ensaio.sql:[0-9]+: ERROR: +ENS02\)' "$B" "$TMP/omi-passa.conf"
{ echo "$OMI"; echo 'schema.sql|0A000|1|CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";'; } > "$TMP/omi-ausente.conf"
omineg "comando da lista que NÃO está no dump (contagem 0): para na etapa 4" 'schema.sql: lista de omissões: o comando da linha [0-9]+ aparece 0 vez\(es\)' "$B" "$TMP/omi-ausente.conf"

# ---- caso 5: evidência dentro do repositório é recusada ----------------------------------------------------------
B="$TMP/b5"; montar "$B"
SAIDA="$(bash "$S" "$B" "$(pwd)/tmp-evidencia-teste" 2>&1)"; COD=$?; rm -rf tmp-evidencia-teste
[ $COD = 2 ] && grep -q "dentro do repositório" <<<"$SAIDA" && ok "caso 5: evidência dentro do repositório é recusada" || nok "caso 5" "$SAIDA"

# ---- caso 6: disco sem cifragem confirmada -------------------------------------------------------------------------
B="$TMP/b6"; E="$TMP/e6"; montar "$B"
SAIDA="$(ENSAIO_DISCO_CMD="$TMP/disco-sem-cifra" bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 0: o disco .* não tem cifragem confirmada (BitLockerProtection=2" <<<"$SAIDA" \
  && ! ls -d "$TMP"/ensaio-0312-* >/dev/null 2>&1 && [ ! -e "$E/hashes-backup.txt" ] \
  && ok "caso 6: disco sem cifragem para na etapa 0, antes de copiar qualquer arquivo" || nok "caso 6 (saída $COD)" "$SAIDA"
sobrou && nok "caso 6: sobrou algo" || ok "caso 6: nada sobrou"

# ---- caso 7: restos de um ensaio anterior --------------------------------------------------------------------------
B="$TMP/b7"; E="$TMP/e7"; montar "$B"; docker volume create ensaio-0312-resto-teste >/dev/null
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
docker volume rm -f ensaio-0312-resto-teste >/dev/null
[ $COD = 3 ] && grep -q "PAROU na etapa 0: restos de um ensaio anterior" <<<"$SAIDA" && grep -q "ensaio-0312-resto-teste" <<<"$SAIDA" \
  && [ ! -e "$E/hashes-backup.txt" ] && ok "caso 7: restos de ensaio anterior param na etapa 0 (saída 3)" || nok "caso 7 (saída $COD)" "$SAIDA"
sobrou && nok "caso 7: sobrou algo" || ok "caso 7: nada sobrou"

# ---- caso 10: NEGATIVOS, os contornos não funcionam -----------------------------------------------------------------
negativo() {  # $1 = descrição, $2 = texto esperado na saída, $3 = pasta do backup, resto = VAR=valor para o roteiro
  local desc="$1" esp="$2" b="$3" e="$TMP/e-neg-$n"; shift 3
  SAIDA="$(env "$@" bash "$S" "$b" "$e" 2>&1)"; COD=$?
  if [ $COD = 2 ] && grep -q "PAROU na etapa 0: .*$esp" <<<"$SAIDA" && [ ! -e "$e/hashes-backup.txt" ] && ! grep -q "== 1" <<<"$SAIDA" && ! sobrou; then
    ok "caso 10: $desc"
  else nok "caso 10: $desc (saída $COD)" "$SAIDA"; fi
}
REAL="$TMP/real"; montar "$REAL"; echo "insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000cc');" >> "$REAL/data.sql"   # "dump" fora da lista
COMENT="$TMP/coment"; cp -r "$REAL" "$COMENT"
for f in roles.sql schema.sql data.sql; do { echo "-- ENSAIO-SINTETICO-SEM-DADO-REAL"; cat "$REAL/$f"; } > "$COMENT/$f"; done   # o antigo marcador acrescentado
UMBYTE="$TMP/umbyte"; montar "$UMBYTE"; sed -i '0,/version 17\.6/s//version 17.7/' "$UMBYTE/schema.sql"                  # fixture "base" com 1 byte trocado
SINT="$TMP/sint"; montar "$SINT"
if [ "$(cmp -l "$SINT/schema.sql" "$UMBYTE/schema.sql" | wc -l)" = 1 ] && cmp -s "$SINT/data.sql" "$UMBYTE/data.sql"; then ok "caso 10: a fixture alterada difere da base em exatamente 1 byte"
else nok "caso 10: a fixture alterada não difere em exatamente 1 byte"; fi
negativo "ENSAIO_DISCO_CMD devolvendo 1 com um dump fora da lista fixa: recusa" "só valem com o backup sintético" "$REAL" ENSAIO_DISCO_CMD="$TMP/disco-cifrado"
negativo "dump com o antigo comentário de marcador acrescentado nos três arquivos: recusa" "só valem com o backup sintético" "$COMENT" ENSAIO_DISCO_CMD="$TMP/disco-cifrado"
negativo "fixture sintética alterada em 1 byte: recusa" "só valem com o backup sintético" "$UMBYTE" ENSAIO_DISCO_CMD="$TMP/disco-cifrado"
negativo "ENSAIO_ICACLS com backup fora da lista fixa: recusa" "só valem com o backup sintético" "$REAL" -u ENSAIO_DISCO_CMD ENSAIO_ICACLS="$TMP/icacls-todos"
negativo "ENSAIO_DOCKER_DADOS não é aceita por palavra" "ENSAIO_DOCKER_DADOS não é aceita" "$SINT" ENSAIO_DOCKER_DADOS="$TMP"
negativo "disco dos dados do Docker (achado pelo Docker) sem cifragem para, mesmo com a cópia temporária cifrada" "dados do Docker (volume do Postgres)) não tem cifragem confirmada (BitLockerProtection=0" "$SINT" ENSAIO_DISCO_CMD="$TMP/disco-docker-sem-cifra"
negativo "icacls ausente: falha fechada" "icacls não encontrado" "$SINT" ENSAIO_ICACLS="$TMP/nao-existe/icacls.exe"
negativo "icacls que falha: falha fechada" "o icacls não aplicou a ACL" "$SINT" ENSAIO_ICACLS="$TMP/icacls-falha"
negativo "ACL com outra entrada (Todos): para" "a ACL tem outras entradas além de .*Todos" "$SINT" ENSAIO_ICACLS="$TMP/icacls-todos"
negativo "ACL que não dá para conferir: falha fechada" "num formato que não dá para conferir" "$SINT" ENSAIO_ICACLS="$TMP/icacls-mudo"

# ---- caso 11: variante em memória (--memoria; escolha A do Alfredo, 10/12, noite) -----------------------------------
# Os stubs de volume, hibernação e swap só valem com o backup sintético (como o de disco); o tmpfs, o log desligado e a
# ausência de volume são conferidos pelo Docker de verdade.
cat > "$TMP/vol-veracrypt" <<'X'
#!/bin/sh
printf '\\Device\\VeraCryptVolume%s\n' "$(printf %s "$1" | cut -c1)"
X
cat > "$TMP/vol-comum" <<'X'
#!/bin/sh
printf '\\Device\\HarddiskVolume3\n'
X
printf '#!/bin/sh\necho "?"\n' > "$TMP/vol-desconhecido"
printf '#!/bin/sh\necho 0\n' > "$TMP/hib-desligada"; printf '#!/bin/sh\necho 1\n' > "$TMP/hib-ligada"
printf '#!/bin/sh\necho 0\n' > "$TMP/swap-zero"; printf '#!/bin/sh\necho 2097152\n' > "$TMP/swap-ligado"
printf '#!/bin/sh\necho 0\n' > "$TMP/desp-desligado"; printf '#!/bin/sh\necho "CrashDumpEnabled=7; DedicatedDumpFile=[]; LocalDumps=False; LocalDumps32=False"\n' > "$TMP/desp-ligado"
printf '#!/bin/sh\necho "CrashDumpEnabled=0; DedicatedDumpFile=[B:\\\\despejo.sys]; LocalDumps=False; LocalDumps32=False"\n' > "$TMP/desp-dedicado"
printf '#!/bin/sh\necho "CrashDumpEnabled=0; DedicatedDumpFile=[]; LocalDumps=True; LocalDumps32=False"\n' > "$TMP/desp-localdumps"
printf '#!/bin/sh\nexit 1\n' > "$TMP/desp-ilegivel"
# Leitura elevada (despejo ao vivo; condições 2 e 3 do ChatGPT, 11/12 ~09h): o ensaio-leitura-elevada.ps1 DE VERDADE, no
# modo de teste (pastas e registro simulados; a saída sai "teste=sim", que o roteiro só aceita com a fixture). Cada
# variante tem a sua pasta LKR (com um arquivo-canário) e a sua pasta ENSAIO_ELEVADA com o antes.txt.
PS1W="$(cygpath -w scripts/banco-local/ensaio-leitura-elevada.ps1)"; CHAVE_OK="2026-01-01T00:00:00.0000000Z"
LKR_CANARIO="CANARIOLKR7F3A"
leitura() {  # $1 = fase, $2 = saída, $3 = pasta LKR; LE_MAX, LE_CHAVE e LE_EXTRA trocam o padrão
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PS1W" -Fase "$1" -Saida "$(cygpath -w "$2")" -RaizLKR "$(cygpath -w "$3")" \
    -RaizTM "$(cygpath -w "$TMP/tm-ausente")" -SimularMax "${LE_MAX:-0}" -SimularChaveUtc "${LE_CHAVE:-$CHAVE_OK}" ${LE_EXTRA:-} >/dev/null 2>&1
}
variante() {  # $1 = nome: cria $TMP/v-<nome>/lkr (com um .dmp de 10 bytes) e $TMP/v-<nome>/elev/antes.txt
  mkdir -p "$TMP/v-$1/lkr/WATCHDOG" "$TMP/v-$1/elev"; printf '%s' "${LKR_CANARIO:0:10}" > "$TMP/v-$1/lkr/WATCHDOG/x.dmp"
  leitura antes "$TMP/v-$1/elev/antes.txt" "$TMP/v-$1/lkr"
}
cat > "$TMP/depois-stub" <<X
#!/bin/sh
# só testes: faz o papel do Alfredo rodando o .ps1 DEPOIS. DEP_ACAO = ok | nada | muda (arquivo trocado, mesmo tamanho) |
# chave (data da chave diferente) | fase (grava a fase errada). DEP_V = nome da variante.
d="$TMP/v-\$DEP_V"; ch="$CHAVE_OK"; fase=depois
case "\$DEP_ACAO" in nada) exit 0;; muda) printf 'YYYYYYYYYY' > "\$d/lkr/WATCHDOG/x.dmp";; chave) ch=2026-02-01T00:00:00.0000000Z;; fase) fase=antes;; esac
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PS1W" -Fase \$fase -Saida "\$1" -RaizLKR "\$(cygpath -w "\$d/lkr")" -RaizTM "$(cygpath -w "$TMP/tm-ausente")" -SimularMax 0 -SimularChaveUtc "\$ch" >/dev/null 2>&1
X
printf '#!/bin/sh\necho sim\n' > "$TMP/elevado-sim"
chmod +x "$TMP/depois-stub" "$TMP/elevado-sim"
variante base
printf '#!/bin/sh\necho 0\n' > "$TMP/pag-desligada"; printf '#!/bin/sh\necho "em uso neste boot: 1; configurados: 0; gerência automática: False; registro: []"\n' > "$TMP/pag-sem-reiniciar"
chmod +x "$TMP"/vol-* "$TMP"/hib-* "$TMP"/swap-* "$TMP"/pag-* "$TMP"/desp-*
MEM=(ENSAIO_VOLUME_CMD="$TMP/vol-veracrypt" ENSAIO_HIBERNACAO_CMD="$TMP/hib-desligada" ENSAIO_PAGINACAO_CMD="$TMP/pag-desligada" ENSAIO_DESPEJO_CMD="$TMP/desp-desligado" ENSAIO_SWAP_CMD="$TMP/swap-zero" ENSAIO_ELEVADA="$TMP/v-base/elev" ENSAIO_DEPOIS_CMD="$TMP/depois-stub" DEP_V=base DEP_ACAO=ok)
PARCIAL="restauração PARCIAL: não cobre data-supabase-internos.sql, a extensão supabase_vault nem os event triggers; roles.sql rodou com 1 linha omitida (CREATE ROLE supabase_admin)"
B="$TMP/bm"; E="$TMP/em"; montar "$B"; printf 'INSERT INTO auth.users VALUES (%s);\n' "'$CANARIO'" > "$B/data-supabase-internos.sql"
SAIDA="$(env "${MEM[@]}" bash "$S" --memoria "$B" "$E" 2>&1)"; COD=$?; rm -f "$TMP/v-base/elev/depois.txt"
V="$E/variante-memoria.txt"
if [ $COD = 0 ] && grep -q "ENSAIO DE TESTE" <<<"$SAIDA" && grep -q "PGDATA em tmpfs, sem volume, log desligado, swap 0" <<<"$SAIDA" \
   && grep -qE '^tmpfs em /var/lib/postgresql(/data)? \(docker inspect e stat -f\), PGDATA /var/lib/postgresql(/data)?, log do container: none' "$V" \
   && grep -q "volume VeraCrypt (.Device.VeraCryptVolumeC)" "$V" && grep -q "^variante em memória: paginação desligada e conferida" "$E/veredito.txt" && grep -q "paginação desligada, nenhum arquivo em uso desde o boot de" "$V" && grep -q "despejo de memória desligado (CrashDumpEnabled=0" "$V" \
   && grep -qE '^public\.produtos\|[0-9]+$' "$E/contagens-backup.txt" && ! grep -qF "$CANARIO" <<<"$SAIDA" && ! canario_em "$E"; then
  ok "caso 11: variante em memória restaura com PGDATA em tmpfs, sem volume, log desligado e swap 0 (conferidos pelo Docker), sem vazar o canário"
else nok "caso 11: variante em memória (saída $COD)" "$SAIDA"; fi
lp="$(grep -n "despejo ao vivo: pastas iguais" <<<"$SAIDA" | head -1 | cut -d: -f1)"; lv="$(grep -n "^== ENSAIO DE TESTE" <<<"$SAIDA" | tail -1 | cut -d: -f1)"
[ $COD = 0 ] && [ -n "$lp" ] && [ -n "$lv" ] && [ "$lv" -gt "$lp" ] && tail -1 "$E/veredito.txt" | grep -q "^== ENSAIO DE TESTE" \
  && ! grep -qE "VEREDITO PROVISÓRIO|ENSAIO REPROVADO" "$E/veredito.txt" \
  && ok "caso 17: o veredito final só é escrito depois da limpeza e da comparação elevada posterior (e sem a linha provisória)" \
  || nok "caso 17: ordem do veredito" "$(cat "$E/veredito.txt")"
sobrou && nok "caso 11: sobrou container, volume ou cópia" || ok "caso 11: nada sobrou (container, cópia)"
grep -qE '^container: ulimit core=0 \(docker inspect e /proc/1/limits; core_pattern sem pipe\), raiz só leitura \(docker inspect e escrita recusada\), tmpfs em /var/run/postgresql e /tmp, --memory-swap = --memory \(([0-9]+)\|\1\)$' "$V" \
  && grep -q "sem core, raiz só leitura" <<<"$SAIDA" \
  && ok "caso 11: container com ulimit core=0, raiz só leitura e --memory-swap igual a --memory (conferidos pelo Docker e de dentro)" || nok "caso 11: controles do container" "$(cat "$V")"
cmp -s "$E/despejo-vivo-antes.txt" "$E/despejo-vivo-depois.txt" && grep -q '^LKR|dir$' "$E/despejo-vivo-antes.txt" \
  && grep -qE '^LKR.WATCHDOG.x\.dmp\|10\|[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$' "$E/despejo-vivo-antes.txt" \
  && grep -q "despejo ao vivo: pastas iguais antes e depois (nomes, tamanhos e LastWriteTimeUtc" <<<"$SAIDA" && grep -q "^despejo ao vivo desligado (FullLiveReportsMax=0, chave escrita antes do boot" "$V" \
  && [ -f "$E/leitura-elevada-antes.txt" ] && [ -f "$E/leitura-elevada-depois.txt" ] && grep -q "ensaio-leitura-elevada.ps1\" -Fase depois" <<<"$SAIDA" \
  && ! grep -rqF "$LKR_CANARIO" "$E" && ! grep -qF "${LKR_CANARIO:0:10}" <<<"$SAIDA" \
  && ok "caso 11: leitura elevada antes e depois (nome, tamanho e LastWriteTimeUtc; só metadados, nenhum conteúdo do .dmp)" || nok "caso 11: despejo ao vivo" "$SAIDA"
C="$E/cobertura.txt"
grep -qx "arquivos com hash calculado, SEM lista da época (integridade NÃO validada): roles.sql, schema.sql, data.sql" "$C" \
  && grep -qx "reconciliação com o export de 06/12: NÃO feita (sem a pasta do export)" "$C" \
  && grep -qx -- "- data-supabase-internos.sql (presente na pasta do backup): sem hash conferido, não copiado, não restaurado e não reconciliado ($PARCIAL)" "$C" \
  && grep -q -- "^- schemas e tabelas do data-supabase-internos.sql (auth, storage...): só como metadados" "$C" \
  && grep -q -- "^- serviços do Supabase que uma restauração local não valida: Auth (login, sessões, provedores), API (PostgREST, chaves, RLS vista pela API), Storage (buckets e objetos)" "$C" \
  && ! grep -qF "$CANARIO" "$C" && ! grep -qE "[0-9a-f]{64}|'" "$C" && [ "$(wc -l < "$C")" = 34 ] \
  && ok "caso 15: relatório de cobertura (variante): sem lista, exclusões (data-supabase-internos.sql presente e NÃO lido, metadados, Auth/API/Storage), sem valor nem hash" \
  || nok "caso 15: relatório de cobertura (variante)" "$(cat "$C")"
grep -qF "$PARCIAL" "$E/veredito.txt" && grep -qF "== ENSAIO DE TESTE (conferência de disco substituída; $PARCIAL)" <<<"$SAIDA" \
  && ok "caso 14: variante em memória: o relatório diz \"$PARCIAL\" (veredito e linha final)" || nok "caso 14: rótulo PARCIAL na variante" "$(cat "$E/veredito.txt")"
memneg() {  # $1 = descrição, $2 = etapa, $3 = texto esperado, $4 = backup, $5 = evidência, resto = VAR=valor
  local desc="$1" et="$2" esp="$3" b="$4" e="$5"; shift 5
  SAIDA="$(env "$@" bash "$S" --memoria "$b" "$e" </dev/null 2>&1)"; COD=$?; rm -f "$TMP"/v-*/elev/depois.txt
  if [ $COD = 2 ] && grep -q "PAROU na etapa $et: .*$esp" <<<"$SAIDA" && ! grep -q "ok: roles.sql" <<<"$SAIDA" && ! sobrou \
     && { [ "$et" != 0 ] || [ ! -e "$e/hashes-backup.txt" ]; }; then
    ok "caso 11: $desc"
  else nok "caso 11: $desc (saída $COD)" "$SAIDA"; fi
}
memneg "ENSAIO_VOLUME_CMD com backup fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en1" "${MEM[@]}"
memneg "stubs da variante com o antigo comentário de marcador acrescentado: recusa" 0 "só valem com o backup sintético" "$COMENT" "$TMP/en1b" "${MEM[@]}"
memneg "ENSAIO_PAGINACAO_CMD com backup fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en1c" -u ENSAIO_DISCO_CMD ENSAIO_PAGINACAO_CMD="$TMP/pag-desligada"
memneg "paginação desligada na configuração mas ainda em uso (Windows sem reiniciar): para" 0 "a paginação não está desligada neste boot (em uso neste boot: 1" "$SINT" "$TMP/en9b" "${MEM[@]}" ENSAIO_PAGINACAO_CMD="$TMP/pag-sem-reiniciar"
memneg "ENSAIO_HIBERNACAO_CMD com backup fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en2" -u ENSAIO_DISCO_CMD ENSAIO_HIBERNACAO_CMD="$TMP/hib-desligada"
memneg "ENSAIO_SWAP_CMD com backup fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en3" -u ENSAIO_DISCO_CMD ENSAIO_SWAP_CMD="$TMP/swap-zero"
memneg "volume que não é do VeraCrypt: para" 0 "não é do VeraCrypt (o Windows diz .Device.HarddiskVolume3)" "$SINT" "$TMP/en4" "${MEM[@]}" ENSAIO_VOLUME_CMD="$TMP/vol-comum"
memneg "volume que não dá para conferir: falha fechada (nenhuma variável aceita no lugar)" 0 "não deu para conferir se C: é um volume do VeraCrypt (falha fechada" "$SINT" "$TMP/en5" "${MEM[@]}" ENSAIO_VOLUME_CMD="$TMP/vol-desconhecido" ENSAIO_ACEITE=sim ACEITE="ACEITO: C: é o volume cifrado do VeraCrypt do ensaio"
# O aceite antigo digitado no stdin não faz efeito e o roteiro não pergunta nada (11/12).
SAIDA="$(printf 'ACEITO: C: é o volume cifrado do VeraCrypt do ensaio\n' | env "${MEM[@]}" ENSAIO_VOLUME_CMD="$TMP/vol-desconhecido" bash "$S" --memoria "$SINT" "$TMP/en5b" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 0: não deu para conferir se C: é um volume do VeraCrypt (falha fechada" <<<"$SAIDA" \
  && ! grep -qiE 'digite|aceito:' <<<"$SAIDA" && [ ! -e "$TMP/en5b/hashes-backup.txt" ] && ! sobrou \
  && ok "caso 11: volume que não dá para conferir, com o aceite antigo no stdin: sai com erro e não pergunta nada" || nok "caso 11: aceite no stdin (saída $COD)" "$SAIDA"
memneg "despejo de memória ligado (CrashDumpEnabled diferente de 0): para" 0 "o Windows pode gravar despejo de memória (CrashDumpEnabled=7" "$SINT" "$TMP/en13" "${MEM[@]}" ENSAIO_DESPEJO_CMD="$TMP/desp-ligado"
memneg "arquivo de despejo dedicado configurado (mesmo em B:): para" 0 "o Windows pode gravar despejo de memória (CrashDumpEnabled=0; DedicatedDumpFile=.B:" "$SINT" "$TMP/en14" "${MEM[@]}" ENSAIO_DESPEJO_CMD="$TMP/desp-dedicado"
memneg "LocalDumps do Windows Error Reporting configurado: para" 0 "o Windows pode gravar despejo de memória (CrashDumpEnabled=0; DedicatedDumpFile=\[\]; LocalDumps=True" "$SINT" "$TMP/en15" "${MEM[@]}" ENSAIO_DESPEJO_CMD="$TMP/desp-localdumps"
memneg "despejo que não dá para ler: para (falha fechada)" 0 "o Windows pode gravar despejo de memória (não deu para conferir)" "$SINT" "$TMP/en16" "${MEM[@]}" ENSAIO_DESPEJO_CMD="$TMP/desp-ilegivel"
memneg "ENSAIO_DESPEJO_CMD com um dump fora da lista fixa: recusa (a injeção só vale com a fixture)" 0 "só valem com o backup sintético" "$REAL" "$TMP/en17" -u ENSAIO_DISCO_CMD ENSAIO_DESPEJO_CMD="$TMP/desp-desligado"
memneg "ENSAIO_DESPEJO_CMD com o antigo marcador acrescentado: recusa" 0 "só valem com o backup sintético" "$COMENT" "$TMP/en18" -u ENSAIO_DISCO_CMD ENSAIO_DESPEJO_CMD="$TMP/desp-desligado"
memneg "ENSAIO_DESPEJO_CMD com a fixture alterada em 1 byte: recusa" 0 "só valem com o backup sintético" "$UMBYTE" "$TMP/en19" -u ENSAIO_DISCO_CMD ENSAIO_DESPEJO_CMD="$TMP/desp-desligado"
memneg "evidência fora do volume do backup: para" 0 "a pasta de evidência não está no volume do backup" "$SINT" "/z/evidencia-ensaio" "${MEM[@]}"
memneg "cópia temporária fora do volume do backup: para" 0 "a cópia temporária (ENSAIO_TMP) não está no volume do backup" "$SINT" "$TMP/en7" "${MEM[@]}" ENSAIO_TMP="/z/tmp-ensaio"
memneg "ENSAIO_TMP ausente: para" 0 "ENSAIO_TMP é obrigatória" "$SINT" "$TMP/en8" -u ENSAIO_TMP "${MEM[@]}"
memneg "hibernação ligada: para" 0 "a hibernação está ligada" "$SINT" "$TMP/en9" "${MEM[@]}" ENSAIO_HIBERNACAO_CMD="$TMP/hib-ligada"
memneg "swap do WSL ligado: para na etapa 3, antes de restaurar" 3 "o swap do WSL está ligado (SwapTotal=2097152 kB)" "$SINT" "$TMP/en10" "${MEM[@]}" ENSAIO_SWAP_CMD="$TMP/swap-ligado"
elevneg() {  # $1 = descrição, $2 = texto esperado, $3 = nome da variante; LE_* (ambiente) mudam a leitura antes
  variante "$3" >/dev/null; memneg "$1" 0 "$2" "$SINT" "$TMP/en-$3" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-$3/elev" DEP_V="$3"
}
LE_MAX=ausente elevneg "despejo ao vivo ligado (sem FullLiveReportsMax, padrão 1): para" "leitura elevada ANTES (despejo ao vivo) inválida: FullLiveReportsMax=ausente (precisa ser 0, REG_DWORD)" vmax
LE_MAX=1 elevneg "FullLiveReportsMax=1: para" "FullLiveReportsMax=1 (precisa ser 0" vmax1
LE_CHAVE=2099-01-01T00:00:00.0000000Z elevneg "chave escrita DEPOIS do último boot (sem reiniciar): para" "a chave FullLiveKernelReports não foi escrita antes do último boot" vchave
LE_EXTRA="-SimularPath D:\despejos" elevneg "pasta desviada (LiveKernelReportsPath): para" "LiveKernelReportsPath definido (desvio da pasta)" vpath
LE_EXTRA="-SimularBootUtc 2026-12-01T00:00:00.0000000Z" elevneg "leitura de outro boot: para" "a leitura não é deste boot" vboot
memneg "ENSAIO_ELEVADA ausente: para" 0 "ENSAIO_ELEVADA é obrigatória" "$SINT" "$TMP/en-semelev" -u ENSAIO_ELEVADA "${MEM[@]}" ENSAIO_ELEVADA=
mkdir -p "$TMP/v-vazia/elev"; memneg "sem o antes.txt na pasta: para" 0 "leitura elevada ANTES (despejo ao vivo) inválida: não achei" "$SINT" "$TMP/en-vazia" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-vazia/elev"
variante vfase >/dev/null; cp "$TMP/v-vfase/elev/antes.txt" "$TMP/v-vfase/elev/x"; sed -i 's/^fase=antes$/fase=depois/' "$TMP/v-vfase/elev/antes.txt"
memneg "antes.txt com a fase errada: para" 0 "a leitura é da fase 'depois', não antes" "$SINT" "$TMP/en-vfase" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-vfase/elev"
variante vusr >/dev/null; sed -i 's/^usuario=.*/usuario=OUTRA\\outra/' "$TMP/v-vusr/elev/antes.txt"
memneg "leitura de outro usuário do Windows: para" 0 "a leitura é de outro usuário do Windows" "$SINT" "$TMP/en-vusr" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-vusr/elev" DEP_V=vusr
variante vidade >/dev/null; sleep 2
memneg "leitura antes mais velha que o limite: para" 0 "a leitura elevada ANTES tem mais de 1 s" "$SINT" "$TMP/en-vidade" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-vidade/elev" ENSAIO_ELEVADA_IDADE=1
memneg "ENSAIO_ELEVADA_IDADE acima de 7200 (afrouxar): recusa" 0 "ENSAIO_ELEVADA_IDADE só pode apertar o limite" "$SINT" "$TMP/en-vidade2" "${MEM[@]}" ENSAIO_ELEVADA_IDADE=99999
variante vdep >/dev/null; : > "$TMP/v-vdep/elev/depois.txt"
memneg "depois.txt de um ensaio anterior na pasta: para" 0 "já existe .*depois.txt" "$SINT" "$TMP/en-vdep" "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-vdep/elev" DEP_V=vdep
memneg "pasta da leitura elevada fora do volume do backup: para" 0 "a pasta da leitura elevada (ENSAIO_ELEVADA) não está no volume do backup" "$SINT" "$TMP/en-velz" "${MEM[@]}" ENSAIO_ELEVADA="/z/elev"
memneg "leitura de TESTE (teste=sim) com um dump fora da lista fixa, sem nenhum stub: recusa" 0 "leitura de TESTE (pastas ou registro simulados) só vale com o backup sintético" "$REAL" "$TMP/en-vreal" -u ENSAIO_DISCO_CMD ENSAIO_ELEVADA="$TMP/v-base/elev"
memneg "roteiro rodando ELEVADO: para (Docker e o resto sem elevação)" 0 "o roteiro precisa rodar SEM elevação" "$SINT" "$TMP/en-elev" "${MEM[@]}" ENSAIO_ELEVADO_CMD="$TMP/elevado-sim"
memneg "ENSAIO_ELEVADO_CMD com um dump fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en-elev2" -u ENSAIO_DISCO_CMD ENSAIO_ELEVADO_CMD="$TMP/elevado-sim"
memneg "ENSAIO_DEPOIS_CMD com um dump fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en-dep2" -u ENSAIO_DISCO_CMD ENSAIO_DEPOIS_CMD="$TMP/depois-stub"
memneg "ENSAIO_OMISSOES com backup fora da lista fixa: recusa (a lista de omissões só troca nos testes)" 0 "só valem com o backup sintético" "$REAL" "$TMP/en30" -u ENSAIO_DISCO_CMD ENSAIO_OMISSOES="$TMP/omi-passa.conf"
memneg "ENSAIO_SEM_CONTROLE com backup fora da lista fixa: recusa" 0 "só valem com o backup sintético" "$REAL" "$TMP/en26" -u ENSAIO_DISCO_CMD ENSAIO_SEM_CONTROLE=core
memneg "container sem --ulimit core=0: para na etapa 3, antes de restaurar" 3 "o container não tem --ulimit core=0" "$SINT" "$TMP/en27" "${MEM[@]}" ENSAIO_SEM_CONTROLE=core
memneg "container sem --read-only: para na etapa 3, antes de restaurar" 3 "a raiz do container não é só leitura" "$SINT" "$TMP/en28" "${MEM[@]}" ENSAIO_SEM_CONTROLE=ro
memneg "container com swap (--memory-swap diferente de --memory): para na etapa 3, antes de restaurar" 3 "o container pode usar swap" "$SINT" "$TMP/en29" "${MEM[@]}" ENSAIO_SEM_CONTROLE=swap
for cfg in "muda|as pastas mudaram durante o ensaio (nome, tamanho ou LastWriteTimeUtc|arquivo trocado com o MESMO tamanho (só o LastWriteTimeUtc muda): saída 3" \
           "nada|leitura elevada DEPOIS ausente ou inválida (não achei|leitura elevada DEPOIS que não aparece: saída 3" \
           "chave|o boot ou a data da chave FullLiveKernelReports mudaram|data da chave diferente no depois: saída 3" \
           "fase|leitura elevada DEPOIS ausente ou inválida (a leitura é da fase 'antes'|depois.txt com a fase errada: saída 3"; do
  IFS='|' read -r acao esp desc <<<"$cfg"
  variante "d$acao" >/dev/null
  SAIDA="$(env "${MEM[@]}" ENSAIO_ELEVADA="$TMP/v-d$acao/elev" DEP_V="d$acao" DEP_ACAO="$acao" bash "$S" --memoria "$SINT" "$TMP/en-d$acao" </dev/null 2>&1)"; COD=$?
  [ $COD = 3 ] && grep -qF "DESPEJO AO VIVO: $esp" <<<"$SAIDA" && ! grep -q "despejo ao vivo: pastas iguais" <<<"$SAIDA" && ! sobrou \
    && ok "caso 11: $desc" || nok "caso 11: $desc (saída $COD)" "$SAIDA"
  VD="$TMP/en-d$acao/veredito.txt"
  [ "$(tail -1 "$VD")" = "== ENSAIO REPROVADO: $(case $acao in muda) echo 'leitura elevada DEPOIS diverge da de antes';; chave) echo 'boot ou chave mudaram entre antes e depois';; *) echo 'leitura elevada DEPOIS ausente ou inválida';; esac)" ] \
    && ! grep -qE "ENSAIO APROVADO|ENSAIO DE TESTE|VEREDITO PROVISÓRIO" "$VD" \
    && ok "caso 17: veredito.txt REPROVADO com coleta posterior $acao (nenhuma linha de aprovado nem provisória)" || nok "caso 17: veredito com coleta posterior $acao" "$(cat "$VD")"
done
[ "$(stat -c %s "$TMP/v-dmuda/lkr/WATCHDOG/x.dmp")" = 10 ] && ok "caso 11: no caso do arquivo trocado, o tamanho ficou igual (10 bytes)" || nok "caso 11: o arquivo trocado mudou de tamanho"
variante despera >/dev/null
SAIDA="$(env "${MEM[@]}" ENSAIO_DEPOIS_CMD= ENSAIO_ESPERA_DEPOIS=1 ENSAIO_ELEVADA="$TMP/v-despera/elev" bash "$S" --memoria "$SINT" "$TMP/en-despera" </dev/null 2>&1)"; COD=$?
[ $COD = 3 ] && grep -q "Num PowerShell de ADMINISTRADOR, rode:" <<<"$SAIDA" && grep -q "esperando até" <<<"$SAIDA" && grep -qF "DESPEJO AO VIVO: leitura elevada DEPOIS ausente ou inválida (não achei" <<<"$SAIDA" && ! sobrou \
  && ok "caso 11: sem stub, o roteiro mostra o comando, espera (ENSAIO_ESPERA_DEPOIS=1) e reprova sem a leitura DEPOIS: saída 3" || nok "caso 11: espera pelo depois (saída $COD)" "$SAIDA"
VD="$TMP/en-despera/veredito.txt"
[ "$(tail -1 "$VD")" = "== ENSAIO REPROVADO: leitura elevada DEPOIS ausente ou inválida" ] && ! grep -qE "ENSAIO APROVADO|ENSAIO DE TESTE|VEREDITO PROVISÓRIO" "$VD" \
  && ok "caso 17: veredito.txt REPROVADO quando a coleta posterior não chega a tempo" || nok "caso 17: veredito sem coleta posterior" "$(cat "$VD")"
# ---- caso 16: preflight (condição 5 do ChatGPT, 11/12 ~09h) ---------------------------------------------------------
E="$TMP/epf"; rm -f "$TMP/v-base/elev/depois.txt"
SAIDA="$(env "${MEM[@]}" bash "$S" --memoria --preflight "$SINT" "$E" </dev/null 2>&1)"; COD=$?
P16="$E/preflight.txt"
[ $COD = 0 ] && grep -q "== PREFLIGHT OK (BACKUP SINTÉTICO: preflight de teste): o ensaio NÃO rodou" <<<"$SAIDA" \
  && grep -q "^ok: roteiro sem elevação; leitura elevada ANTES deste boot" "$P16" && grep -q "^ok: swap do WSL 0 kB; o Docker vê a pasta temporária em C:" "$P16" \
  && grep -q "^ok: hibernação desligada; paginação desligada" "$P16" && grep -q "^ok: volume C: = VeraCrypt" "$P16" && grep -q "^ok: cópia temporária e evidência só do usuário" "$P16" \
  && [ ! -e "$E/hashes-backup.txt" ] && [ ! -e "$E/contagens-backup.txt" ] && [ ! -e "$TMP/v-base/elev/depois.txt" ] && ! grep -q "== 1\." <<<"$SAIDA" && ! sobrou \
  && [ -z "$(docker ps -aq --filter 'name=^ensaio-0312-.*-pf$')" ] \
  && ok "caso 16: preflight: etapa 0, swap e visão do volume pelo Docker; nada copiado, restaurado nem esperado (sem depois), nada sobrou" \
  || nok "caso 16: preflight (saída $COD)" "$SAIDA"
SAIDA="$(env "${MEM[@]}" ENSAIO_SWAP_CMD="$TMP/swap-ligado" bash "$S" --memoria --preflight "$SINT" "$TMP/epf2" </dev/null 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 0: preflight: o swap do WSL está ligado (SwapTotal=2097152 kB)" <<<"$SAIDA" && ! grep -q "PREFLIGHT OK" <<<"$SAIDA" && ! sobrou \
  && ok "caso 16: preflight com o swap do WSL ligado: para" || nok "caso 16: preflight com swap (saída $COD)" "$SAIDA"
SAIDA="$(env "${MEM[@]}" bash "$S" --preflight --memoria "$SINT" "$TMP/epf3" </dev/null 2>&1)"; COD=$?
[ $COD = 2 ] && ! grep -q "PREFLIGHT OK" <<<"$SAIDA" && ok "caso 16: --preflight sem --memoria antes não vale (uso inválido, nada roda)" || nok "caso 16: ordem dos argumentos (saída $COD)" "$SAIDA"
memneg "ENSAIO_DOCKER_DADOS continua recusada na variante" 0 "ENSAIO_DOCKER_DADOS não é aceita" "$SINT" "$TMP/en11" "${MEM[@]}" ENSAIO_DOCKER_DADOS="$TMP"
memneg "icacls que falha continua falha fechada na variante" 0 "o icacls não aplicou a ACL" "$SINT" "$TMP/en12" "${MEM[@]}" ENSAIO_ICACLS="$TMP/icacls-falha"
[ ! -e /z/evidencia-ensaio ] && [ ! -e /z/tmp-ensaio ] && ok "caso 11: nada foi criado fora do volume (Z:)" || nok "caso 11: criou pasta fora do volume"

# ---- caso 13: MANIFEST.txt no formato do backup de 03/12 ----------------------------------------------------------
manifesto() {  # $1 = pasta: texto, ordem de restauração e a seção SHA-256 ("<hash> *<arquivo>"), como o do backup real
  { echo "Backup de teste (fixture sintética), 03/12/2026, pg_dump/pg_dumpall 17."
    echo "Contém dados de teste. Ordem de restauração: roles.sql, schema.sql e data.sql (com session_replication_role = replica)."
    echo; echo "SHA-256:"
    (cd "$1" && sha256sum -b roles.sql schema.sql data.sql)
    echo "0000000000000000000000000000000000000000000000000000000000000000 *data-supabase-internos.sql"; } > "$1/MANIFEST.txt"
}
B="$TMP/b13"; E="$TMP/e13"; montar "$B"; alterar caso3-sem-versao "$B"; manifesto "$B"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "lista de hashes encontrada na pasta: MANIFEST.txt" <<<"$SAIDA" && grep -q "hashes conferidos contra o manifesto recebido (MANIFEST.txt)" <<<"$SAIDA" \
  && grep -q "PAROU na etapa 2" <<<"$SAIDA" && ok "caso 13: MANIFEST.txt com os hashes certos confere na etapa 1 (integridade pela lista da época)" || nok "caso 13: MANIFEST certo (saída $COD)" "$SAIDA"
B="$TMP/b13b"; E="$TMP/e13b"; montar "$B"; manifesto "$B"; echo "-- mudou" >> "$B/data.sql"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "PAROU na etapa 1: o hash de data.sql não confere com a lista MANIFEST.txt" <<<"$SAIDA" && ! grep -q "== 3" <<<"$SAIDA" \
  && ok "caso 13: MANIFEST.txt com o hash de data.sql trocado para na etapa 1, antes do container" || nok "caso 13: MANIFEST trocado (saída $COD)" "$SAIDA"
B="$TMP/b13c"; E="$TMP/e13c"; montar "$B"; alterar caso3-sem-versao "$B"; echo "Backup de teste: roles.sql, schema.sql, data.sql (sem hashes)." > "$B/MANIFEST.txt"
SAIDA="$(bash "$S" "$B" "$E" 2>&1)"; COD=$?
[ $COD = 2 ] && grep -q "SEM lista de hashes da época" <<<"$SAIDA" && ! grep -q "encontrada na pasta: MANIFEST" <<<"$SAIDA" \
  && ok "caso 13: MANIFEST.txt sem hashes não vale como lista (integridade NÃO validada)" || nok "caso 13: MANIFEST sem hashes (saída $COD)" "$SAIDA"
sobrou && nok "caso 13: sobrou algo" || ok "caso 13: nada sobrou"

echo "1..$n"
[ $falhas = 0 ] && echo "# todos os $n passaram" || echo "# $falhas de $n falharam"
[ $falhas = 0 ]
