-- =====================================================================================================================
-- SEG-04 (desenho de 09/12, noite; preparada em 12/12; NÃO aplicada em lugar nenhum): o visitante (anon) deixa de poder
-- executar public.is_admin().
--
-- Risco que fecha: a 20261005120000_cardapio.sql deu EXECUTE de is_admin() a anon. A função só diz se quem chama é
-- admin, mas não há motivo para o visitante chamá-la, e cada função exposta ao anon é superfície a mais na API.
-- Nenhuma política para anon chama is_admin(): as que chamam são todas "to authenticated" (referencia-politicas.csv).
-- O app só chama is_admin() depois do login (src/app/admin/exigirAdmin.ts): nada muda no app.
--
-- O que faz: revoga EXECUTE de PUBLIC e de anon e garante o de authenticated. O de service_role não muda.
-- Testes: supabase/tests/seg_02_04_test.sql (pgTAP), por scripts/banco-local/testar-seg-02-04.sh.
-- Aplicação só com parecer do ChatGPT e OK do Alfredo, primeiro na homologação (regra da PROD-01: lista fechada).
-- =====================================================================================================================
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
