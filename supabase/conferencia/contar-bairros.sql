-- =====================================================================================================================
-- contar-bairros v2 (ADM-BAIRROS, PR #89; OK do Alfredo em 09/12, versão estendida): contagens e nome|taxa|ativo de
-- catalogo.bairros, SÓ LEITURA.
-- Roda só por: scripts/banco/supabase-alvo.sh homolog contar-bairros [--simular]   ("producao contar-bairros" recusa)
-- O SHA-256 deste arquivo (com LF) está em supabase/conferencia/SHA256SUMS; o wrapper roda o conteúdo do commit.
-- psql: -X -q -A -t -F '|' -v ON_ERROR_STOP=1. Saída:
--   1ª linha  C|com_polo|vizinhos_a_materializar|com_taxa        (esperado em 09/12: C|0|0|10)
--   demais    B|nome|taxa|ativo  (taxa com 2 casas, "-" se nula; ativo t/f), por nome. Sem id, código, cidade nem custo.
-- O wrapper mostra só as contagens e grava as linhas B num arquivo fora do repositório, ao lado do registro, para a
-- comparação local (scripts/banco/comparar-bairros.py) com a exportação de 06/12.
-- Leitura garantida pelo próprio Postgres: a transação é READ ONLY (escrita dá "cannot execute ... in a read-only
-- transaction", provado em scripts/banco/testar-contagem-pg.sh) e termina em ROLLBACK.
-- =====================================================================================================================
set default_transaction_read_only = on;
begin transaction read only;
set local statement_timeout = '10s';
set local lock_timeout = '2s';
set local idle_in_transaction_session_timeout = '15s';
select 'C',
       count(*) filter (where polo_id is not null),
       count(*) filter (where polo_id is not null and taxa is null),
       count(*) filter (where taxa is not null)
  from catalogo.bairros;
select 'B', nome, coalesce(to_char(taxa, 'FM999990.00'), '-'), case when ativo then 't' else 'f' end
  from catalogo.bairros
 order by nome, id;
rollback;
