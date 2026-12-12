-- =====================================================================================================================
-- ARQ-07, fatia A (11/12): cupons parametrizáveis por loja (D11 e D13 do docs/arquitetura/arq-07-integracao-app.md,
-- seções 2.1, 2.3 e 2.4; decisão do produto do Alfredo em 10/12, sem confirmação da pizzaria registrada).
--
-- Colunas novas em catalogo.cupons (tipo e valor já existiam):
--   - categoria     'pizza' | 'bebida' | 'delivery' (rótulos do painel: Pizza, Bebida, Delivery). 'bebida' é o mesmo valor
--                   de catalogo.produtos.categoria_produto (decisão de 10/12, madrugada; gate da seção 2.4 b);
--   - pedido_minimo em reais, sobre o subtotal de produtos antes do desconto (seção 2.4 d);
--   - valido_ate    último dia de validade, inclusive, no fuso da loja (seção 2.4 c), julgado pelo relógio do servidor (D12).
-- Nenhum default nem número sugerido no SQL (30 dias, R$ 30,00 e 50 usos são sugestões do painel, ADM-CUPONS).
--
-- CHECKs (D11 com o aperto da seção 2.4 b):
--   - percentual de 1 a 99 (nenhum cupom de produto zera um item; gratuidade é do FID-01, frete grátis é o tipo 'frete');
--   - valor fixo (e o valor do tipo 'frete') >= 0;
--   - categoria x tipo: Pizza só 'percentual'; Bebida 'percentual' ou 'valor' (sem item grátis); Delivery 'frete' ou 'valor'.
-- Os três campos novos são OBRIGATÓRIOS para cupom ATIVO (decisão do Alfredo em 11/12, opção 1 da seção 2.4 g):
--   check (not ativo or (categoria, pedido_minimo e valido_ate preenchidos)), criado JÁ VALIDADO (sem NOT VALID e sem
--   migration de VALIDATE depois). Cupom inativo pode ficar sem os três campos; ativar exige os três no mesmo update.
--   As linhas que já existem (hoje 3 na homologação, carregadas pela carga_staging.sql de 04/12, ativas, sem categoria,
--   mínimo nem validade) são DESATIVADAS por esta migration antes do CHECK: ficam inativas até o Alfredo classificá-las
--   no painel (ADM-CUPONS). Nada fica "ativo e inutilizável": o CHECK vale para toda linha, inclusive as antigas.
--   A migration diz quantas desativou e quais ids (nunca o código do cupom). O site no ar lê public.cupons: não muda.
--
-- Pré-checagem: se alguma linha já existente violar os CHECKs validados, a migration para ANTES de mudar qualquer coisa e
-- diz quantas e quais ids (nunca o código do cupom).
-- Limite de uso (total ou por cliente) fica FORA do ARQ-07 (seção 2.4 f). A leitura pública de public.cupons é a SEG-02.
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

do $$
declare
  v_ruins text;
begin
  select string_agg(c.id::text, ', ' order by c.id)
    into v_ruins
    from catalogo.cupons c
   where c.valor < 0
      or (c.tipo = 'percentual' and c.valor not between 1 and 99);
  if v_ruins is not null then
    raise exception 'catalogo.cupons tem linha(s) fora dos CHECKs novos (percentual de 1 a 99, valor >= 0): ids %. Corrija pelo painel ou por migration antes desta', v_ruins;
  end if;
end $$;

alter table catalogo.cupons
  add column categoria     text,
  add column pedido_minimo numeric(10,2),
  add column valido_ate    date;

alter table catalogo.cupons
  add constraint cupons_valor_check
      check (valor >= 0 and (tipo <> 'percentual' or valor between 1 and 99)),
  add constraint cupons_categoria_check
      check (categoria in ('pizza', 'bebida', 'delivery')),
  add constraint cupons_categoria_tipo_check
      check (   (categoria = 'pizza'    and tipo = 'percentual')
             or (categoria = 'bebida'   and tipo in ('percentual', 'valor'))
             or (categoria = 'delivery' and tipo in ('frete', 'valor'))),
  add constraint cupons_pedido_minimo_check
      check (pedido_minimo >= 0),
  add constraint cupons_validade_depois_do_inicio_check
      check (vigente_de is null or valido_ate is null or valido_ate >= vigente_de);

-- Cupom ativo sem os três campos (as linhas que já existiam, sem classificação): desativado antes do CHECK.
do $$
declare
  v_ids text;
  v_n   integer;
begin
  with d as (
    update catalogo.cupons c
       set ativo = false
     where c.ativo and (c.categoria is null or c.pedido_minimo is null or c.valido_ate is null)
    returning c.id)
  select count(*), string_agg(d.id::text, ', ' order by d.id) into v_n, v_ids from d;
  if v_n > 0 then
    raise notice 'ARQ-07 200006: % cupom(ns) desativado(s) até a classificação no painel (ADM-CUPONS): ids %', v_n, v_ids;
  end if;
end $$;

-- Obrigatórios para cupom ATIVO; validado já na criação (todas as linhas, antigas e novas).
alter table catalogo.cupons
  add constraint cupons_campos_obrigatorios_check
      check (not ativo or (categoria is not null and pedido_minimo is not null and valido_ate is not null));

comment on column catalogo.cupons.categoria is
  'ARQ-07 D13: pizza | bebida | delivery. Pizza: percentual sobre UMA pizza avulsa, a de maior valor unitário. Bebida: sobre as linhas de categoria_produto = bebida fora de combo. Delivery: só o frete.';
comment on column catalogo.cupons.pedido_minimo is
  'ARQ-07 seção 2.4 d: subtotal de produtos (combos incluídos), sem frete e sem taxa, antes do desconto. Abaixo dele: CUPOM_PEDIDO_MINIMO.';
comment on column catalogo.cupons.valido_ate is
  'ARQ-07 seção 2.4 c: último dia válido, inclusive, no fuso da loja, pelo relógio do servidor (D12). Obrigatória para cupom ativo (decisão do produto, 10/12; só ativo, 11/12).';
