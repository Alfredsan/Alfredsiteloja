-- =====================================================================================================================
-- SEG-02 parcial (só cupons inativos ocultos) (card SEG-02, opção (a); preparada em 12/12; NÃO aplicada em lugar nenhum):
-- a leitura pública de public.cupons passa a mostrar só cupom ATIVO; o admin logado continua vendo todos.
-- NÃO fecha a SEG-02: o card continua aberto. Ordem de fechamento: (1) validação do cupom no servidor (ARQ-07);
-- (2) códigos fora do cardapio.json; (3) bundles e caches sem códigos; (4) só então tirar a leitura do anon.
--
-- Risco que reduz: a política "leitura pública" de public.cupons é "using (true)" para anon e authenticated, então
-- qualquer visitante lê pela API também os cupons inativos.
-- O que NÃO fecha (impacto aceito até a cotação no servidor, ARQ-07): o site de hoje recebe a lista de cupons ATIVOS
-- pela chave pública (CONSULTAS.cupons em src/lib/cardapioSupabase.ts) e valida no navegador; os ativos continuam
-- legíveis pela API e pelo site, como hoje. O destino da SEG-02 é tirar o SELECT do anon e validar só no servidor.
-- Impacto no site: nenhum visível. Ele já ignorava cupom inativo (validarCupom); a consulta pede "ativo" e recebe true
-- em todas as linhas. O painel (admin logado) continua vendo e contando todos (src/app/admin/page.tsx).
--
-- Guarda (roda antes de qualquer alteração): a migration para sem mudar nada se (a) a RLS de public.cupons não estiver
-- habilitada, ou (b) as políticas que dão leitura em public.cupons (cmd SELECT ou ALL) não forem exatamente a "leitura
-- pública" da 20261005120000 (anon e authenticated, using true). Deriva: ver docs/banco/desvio-homolog-0912.md.
-- Testes: supabase/tests/seg_02_04_test.sql (pgTAP), por scripts/banco-local/testar-seg-02-04.sh.
-- Aplicação só com parecer do ChatGPT e OK do Alfredo, primeiro na homologação.
-- =====================================================================================================================
do $$
declare achadas text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.cupons'::regclass) then
    raise exception 'SEG-02: a RLS de public.cupons não está habilitada; nada foi mudado';
  end if;
  select string_agg(format('%s|%s|%s|%s|%s', policyname, cmd, permissive, roles::text, coalesce(qual, '')), '; ' order by policyname)
    into achadas
    from pg_policies where schemaname = 'public' and tablename = 'cupons' and cmd in ('SELECT', 'ALL');
  if achadas is distinct from 'leitura pública|SELECT|PERMISSIVE|{anon,authenticated}|true' then
    raise exception 'SEG-02: políticas de leitura (SELECT ou ALL) de public.cupons fora do esperado (deriva); nada foi mudado: %', achadas;
  end if;
end $$;

drop policy "leitura pública" on public.cupons;
create policy "leitura pública só de cupom ativo" on public.cupons
  for select to anon, authenticated using (ativo);
create policy "admin lê todos os cupons" on public.cupons
  for select to authenticated using ((select public.is_admin()));
