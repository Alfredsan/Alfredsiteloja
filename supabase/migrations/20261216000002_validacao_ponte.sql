-- Validacao: funcoes de catalogo usadas pelas pontes em public existem.
do $$
declare v_missing text;
begin
  select string_agg(p.proname, ', ') into v_missing
  from (values ('criar_pedido'), ('registrar_tentativa_pagamento'),
               ('registrar_evento_pagamento'), ('atualizar_status_pagamento'),
               ('ler_pedido_por_external_reference')) f(nome)
  left join pg_proc p on p.proname = f.nome
  join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'catalogo'
  where p.oid is null;
  if v_missing is not null then
    raise exception 'VALIDACAO FALHOU: faltam em catalogo: %', v_missing;
  end if;
  raise notice 'VALIDACAO: todas as 5 funcoes de catalogo existem OK';
end $$;
