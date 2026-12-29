-- =====================================================================================================================
-- ONDA-ACL-01: comportamento das 10 funções depois da migration, com os papéis esperados e os acessos recusados.
--
-- NÃO É SÓ LEITURA, mas NADA FICA GRAVADO: tudo roda num único bloco que TERMINA SEMPRE EM ERRO, de propósito. O erro
-- desfaz o pedido sintético, e a mensagem dele é o resultado:
--     ERROR: ONDA-ACL-01, comportamento: 45 de 45 OK (nada foi gravado: este erro é o fim normal da prova)
-- Qualquer outra mensagem, ou "FALHOU", é reprovação: parar. Sem essa mensagem, a prova não terminou.
-- Não lê nem muda pedido real: só usa a referência sintética, criada e desfeita aqui. Na homologação, só com OK do Alfredo
-- e executada pelo Alfredo. Ensaio local: scripts/banco-local/testar-reversao-acl01.sh.
-- =====================================================================================================================
do $prova$
declare
  c_ref   constant text := 'prova-acl-01-' || gen_random_uuid();
  c_itens constant jsonb := '[{"indice":0,"produto_id":"sintetico","quantidade":1,"unitario_centavos":1000,"total_centavos":1000}]';
  v_loja  uuid; v_id uuid; v_ok boolean; v_j jsonb; v_estado text;
  v_n int := 0; v_ruins text[] := '{}';
  f record; r text; e text; t text;
begin
  set local lock_timeout = '5s';
  set local statement_timeout = '60s';
  select id into v_loja from catalogo.lojas where codigo = 'CP-MATRIZ';
  if v_loja is null then raise exception 'ONDA-ACL-01, comportamento: FALHOU, sem a loja CP-MATRIZ'; end if;

  -- 1. Dono e papéis recusados: anon e authenticated chamam de verdade cada uma das 10 (argumentos nulos) e levam 42501
  for f in select p.oid, p.pronamespace::regnamespace::text as esq, p.proname, p.pronargs, pg_get_userbyid(p.proowner) as dono,
                  (select string_agg('null::' || format_type(x, null), ', ' order by o) from unnest(p.proargtypes::oid[]) with ordinality u(x, o)) as args
             from pg_proc p
            where p.pronamespace in ('catalogo'::regnamespace, 'public'::regnamespace)
              and p.proname in ('criar_pedido', 'registrar_tentativa_pagamento', 'registrar_evento_pagamento',
                                'atualizar_status_pagamento', 'ler_pedido_por_external_reference')
            order by 2, 3 loop
    v_n := v_n + 1;
    if f.dono <> 'fn_pedido_repositorio_dono' then v_ruins := v_ruins || format('dono de %s.%s é %s', f.esq, f.proname, f.dono); end if;
    foreach r in array array['anon', 'authenticated'] loop
      v_n := v_n + 1; v_estado := 'executou';
      begin
        execute format('set local role %I', r);
        execute format('select %I.%I(%s)', f.esq, f.proname, f.args);
      exception when others then v_estado := sqlstate;
      end;
      reset role;
      if v_estado <> '42501' then v_ruins := v_ruins || format('%s em %s.%s: %s', r, f.esq, f.proname, v_estado); end if;
    end loop;
  end loop;
  if v_n <> 30 then v_ruins := v_ruins || format('funções encontradas: %s de 10', v_n / 3); end if;

  -- 2. service_role: o fluxo inteiro pelas 5 pontes do public e, separado, pelas 5 do catalogo
  foreach e in array array['public', 'catalogo'] loop
    begin
      set local role service_role;
      execute format('select %I.criar_pedido($1, ''RETIRADA'', null, null, null, ''Prova Sintética'', null, 1000, 0, 0, 0, 99, 1099, 99, ''prova'', $2, $3)', e)
         into v_id using v_loja, c_ref || e, c_itens;
      v_n := v_n + 1; if v_id is null then v_ruins := v_ruins || (e || '.criar_pedido sem id'); end if;
      execute format('select %I.registrar_tentativa_pagamento($1, $2, ''https://exemplo.invalid'', 1099, $3)', e)
         into v_id using v_id, c_ref || e, c_ref || e;
      v_n := v_n + 1; if v_id is null then v_ruins := v_ruins || (e || '.registrar_tentativa_pagamento sem id'); end if;
      execute format('select %I.registrar_evento_pagamento($1, $2, ''prova'', ''{}'')', e) into v_ok using c_ref || e, v_id;
      v_n := v_n + 1; if v_ok is not true then v_ruins := v_ruins || (e || '.registrar_evento_pagamento: evento novo não entrou'); end if;
      execute format('select %I.registrar_evento_pagamento($1, $2, ''prova'', ''{}'')', e) into v_ok using c_ref || e, v_id;
      v_n := v_n + 1; if v_ok is not false then v_ruins := v_ruins || (e || '.registrar_evento_pagamento: evento repetido entrou'); end if;
      execute format('select %I.atualizar_status_pagamento($1, ''pago'', $2)', e) using v_id, c_ref || e;
      execute format('select %I.ler_pedido_por_external_reference($1)', e) into v_j using c_ref || e;
      v_n := v_n + 1;
      if v_j -> 'pedido' ->> 'status' is distinct from 'pago' or jsonb_array_length(v_j -> 'itens') is distinct from 1 then
        v_ruins := v_ruins || (e || '.atualizar_status_pagamento ou ler_pedido_por_external_reference: ' || coalesce(v_j -> 'pedido' ->> 'status', 'nada'));
      end if;
      reset role;
    exception when others then
      reset role; v_ruins := v_ruins || format('fluxo do service_role em %s: %s %s', e, sqlstate, sqlerrm);
    end;
  end loop;

  -- 3. service_role não alcança as 4 tabelas direto, só pelas funções
  foreach t in array array['pedidos', 'itens_pedido', 'tentativas_pagamento', 'eventos_pagamento'] loop
    v_n := v_n + 1; v_estado := 'leu';
    begin
      set local role service_role;
      execute format('select 1 from catalogo.%I limit 1', t);
    exception when others then v_estado := sqlstate;
    end;
    reset role;
    if v_estado <> '42501' then v_ruins := v_ruins || format('service_role em catalogo.%s: %s', t, v_estado); end if;
  end loop;

  -- 4. Pedido de loja que não é a CP-MATRIZ: recusado pela política (42501), antes da chave estrangeira (23503)
  v_n := v_n + 1; v_estado := 'criou';
  begin
    set local role service_role;
    perform public.criar_pedido(gen_random_uuid(), 'RETIRADA', null, null, null, 'Prova Sintética', null, 1000, 0, 0, 0, 99, 1099, 99, 'prova', c_ref || 'outra', c_itens);
  exception when others then v_estado := sqlstate;
  end;
  reset role;
  if v_estado <> '42501' then v_ruins := v_ruins || format('pedido de outra loja: %s (esperado 42501)', v_estado); end if;

  if cardinality(v_ruins) = 0 and v_n = 45 then
    raise exception 'ONDA-ACL-01, comportamento: % de % OK (nada foi gravado: este erro é o fim normal da prova)', v_n, v_n;
  end if;
  raise exception 'ONDA-ACL-01, comportamento: FALHOU % (% conferidos; nada foi gravado): %', cardinality(v_ruins), v_n, array_to_string(v_ruins, ' | ');
end $prova$;
