-- =====================================================================================================================
-- pgTAP da 20261215234239_arq07_rpc_ponte_public (SQL registrado na homologação). DRIFT-HOM-01, PR 2.
-- Comportamento: o pagamento propaga para o pedido, e as pontes do public delegam para o catalogo. Os privilégios e o
-- search_path das pontes ficam no teste do PR 3 (onda_pontes_acl_test.sql).
-- Duplicidade intencional: a 20261216000001 (PR 3) tem o mesmo SQL, byte a byte; as duas estão no histórico do banco.
-- Precisa da 20261215090001 (PR 1). Só em Postgres local descartável (scripts/banco-local/testar-onda.sh, do PR 1).
-- Dados SINTÉTICOS (loja TESTE-PONTE). Termina em ROLLBACK.
-- =====================================================================================================================
begin;
create extension if not exists pgtap with schema public;
select no_plan();

insert into catalogo.lojas (id, codigo, nome) values ('00000000-0000-0000-0000-00000000da02', 'TESTE-PONTE', 'Loja sintética das pontes');
create temp table r (k text primary key, v text);
grant select, insert on r to service_role;

set local role service_role;
insert into r select 'pedido', public.criar_pedido('00000000-0000-0000-0000-00000000da02', 'RETIRADA', null, null, null, 'Cliente Sintético', null,
  1000, 0, 0, 0, 99, 1099, 99, 'v-teste', 'ref-teste-ponte',
  '[{"indice":0,"produto_id":"x","quantidade":1,"unitario_centavos":1000,"total_centavos":1000}]');
insert into r select 'tentativa', public.registrar_tentativa_pagamento((select v::uuid from r where k = 'pedido'), 'pref-ponte', 'https://exemplo.invalid', 1099, 'ref-teste-ponte');
select is(public.registrar_evento_pagamento('evt-ponte', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), true, 'ponte: evento novo registrado');
select is(public.registrar_evento_pagamento('evt-ponte', (select v::uuid from r where k = 'tentativa'), 'payment', '{}'), false, 'ponte: evento repetido recusado');

select is(public.ler_pedido_por_external_reference('ref-que-nao-existe'), '[]'::jsonb, 'ponte: referência inexistente devolve []');
select is(public.ler_pedido_por_external_reference('ref-teste-ponte') #>> '{pedido,status}', 'aguardando_pagamento', 'ponte: pedido novo aguardando pagamento');
select is(jsonb_array_length(public.ler_pedido_por_external_reference('ref-teste-ponte') -> 'itens'), 1, 'ponte: a leitura traz os itens');
select is(public.ler_pedido_por_external_reference('ref-teste-ponte'), catalogo.ler_pedido_por_external_reference('ref-teste-ponte'), 'ponte e função do catalogo devolvem o mesmo');

-- Estado que não encerra o pedido não mexe nele; os cinco finais propagam.
select lives_ok($$select public.atualizar_status_pagamento((select v::uuid from r where k = 'tentativa'), 'em_analise', null)$$, 'ponte: em_analise aceito');
select is(public.ler_pedido_por_external_reference('ref-teste-ponte') #>> '{pedido,status}', 'aguardando_pagamento', 'em_analise não muda o pedido');
create function pg_temp.propaga(s text) returns text language plpgsql as $$
begin
  perform public.atualizar_status_pagamento((select v::uuid from r where k = 'tentativa'), s, 'pay-ponte');
  return public.ler_pedido_por_external_reference('ref-teste-ponte') #>> '{pedido,status}';
end $$;
select is(pg_temp.propaga(s), s, 'o status ' || s || ' da tentativa passa para o pedido')
  from unnest(array['pago', 'recusado', 'cancelado', 'expirado', 'estornado']) s;
reset role;
select is((select status || '|' || provider_payment_id from catalogo.tentativas_pagamento where id = (select v::uuid from r where k = 'tentativa')),
          'estornado|pay-ponte', 'a tentativa guarda o último status e o id do pagamento');

select * from finish();
rollback;
