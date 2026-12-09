-- =====================================================================================================================
-- contar-bairros (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12): três contagens de catalogo.bairros, SÓ LEITURA.
-- Roda só por: scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]   ("producao contar-bairros" recusa)
-- O SHA-256 deste arquivo (com LF) está em supabase/conferencia/SHA256SUMS; o wrapper roda o conteúdo do commit.
-- psql: -X -q -A -t -F '|' -v ON_ERROR_STOP=1. Saída: UMA linha "com_polo|vizinhos_a_materializar|com_taxa".
-- Nenhum nome, código, taxa ou id sai. Esperado em 09/12: 0|0|10.
-- Leitura garantida pelo próprio Postgres: a transação é READ ONLY (escrita dá "cannot execute ... in a read-only
-- transaction", provado em scripts/banco/testar-contagem-pg.sh) e termina em ROLLBACK.
-- =====================================================================================================================
set default_transaction_read_only = on;
begin transaction read only;
set local statement_timeout = '10s';
set local lock_timeout = '2s';
set local idle_in_transaction_session_timeout = '15s';
select count(*) filter (where polo_id is not null)                  as com_polo,
       count(*) filter (where polo_id is not null and taxa is null) as vizinhos_a_materializar,
       count(*) filter (where taxa is not null)                     as com_taxa
  from catalogo.bairros;
rollback;
