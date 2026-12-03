-- =====================================================================================================================
-- Cotação: preço dos itens (fn_cotar_pedido; ARQ-07, ADR-042 do cofre). Cópia SEM MUDANÇA da seção 8 do contrato
-- executável (docs/arquitetura/ddl-alvo-contrato.sql, revisão 2 + limites confirmados em 02/12; GOV-01 r3).
-- Lê só o esquema `catalogo`. Só o servidor executa (service_role).
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. (e) Cotação: preço dos itens (parte do preço da fn_cotar_pedido da ARQ-07; ADR-042, cofre)
--
--    Regra (seção 4.2), sem somar duas fontes:
--      - pizza avulsa: UM preço por sabor, de precos_produto_canal (canal, sabor, variação do tamanho escolhido), vigente
--        na data da loja; vale o MAIOR entre os sabores. Não lê opcoes.preco do tamanho nem do sabor, nem produtos.preco_base.
--      - adicional: soma por cima (produto apontado: precos_produto_canal; sem produto: opcoes.preco).
--      - combo: preço FECHADO do combo (variação 'UN'); sabores e componentes escolhidos não somam.
--      - bebida e outro produto sem sabor: precos_produto_canal (variação 'UN').
--      - preço que falta: PRECO_AUSENTE; mais de uma linha vigente: PRECO_DUPLICADO. Nunca escolhe uma das duas.
--    Contrato parcial: esta assinatura cobre os itens. A da ARQ-07 acrescenta modalidade, bairro, cupom e agendamento
--    (frete, desconto, taxa de serviço e horário), que somam por cima do subtotal daqui.
--    Recusa de negócio sai como jsonb {ok:false, codigo, indice}, nunca como exceção. Códigos novos deste contrato:
--    PRECO_AUSENTE e PRECO_DUPLICADO (ratificados em 02/12, emenda ao ADR-042 do cofre).
--    Limites (revisão 2; códigos ITENS_DEMAIS e SELECOES_DEMAIS ratificados em 02/12, ADR-042 do cofre):
--      - até 30 itens por cotação: ITENS_DEMAIS (sem indice; conferido antes de ler qualquer tabela). Aprovado; pedido maior
--        vai pelo WhatsApp.
--      - quantidade de 1 a 20 por item: QUANTIDADE_INVALIDA. Aprovado.
--      - até 16 seleções por item: SELECOES_DEMAIS (antes de olhar seleção por seleção); o máximo de cada grupo continua
--        valendo (SELECAO_INVALIDA). Conta (cardapio.json = seed.sql, 02/12): o item com mais escolhas é o Combo 3, com
--        8 (3 pizzas × 2 sabores + 2 refrigerantes); com uma borda por pizza como componente (ADR-051), 11. Pizza avulsa:
--        5 hoje, 7 com o teto de 3 sabores do WEB e a borda. Folga +5 (16), confirmada pelo Alfredo em 02/12, que cabe um combo de 4 pizzas com
--        borda (4 × 3 + 2 = 14). Nunca abaixo do que um combo exige: o teste de catálogo confere.
--
--    Entrada p_itens: [{ "produto_id": "<codigo>", "quantidade": 1,
--                        "selecoes": [{ "grupo_id": "<codigo do grupo>", "opcao_id": "<codigo da opção>" }] }]
-- ---------------------------------------------------------------------------------------------------------------------
create function public.fn_cotar_pedido(
  p_loja_id text,                    -- codigo da loja ('CP-MATRIZ')
  p_canal   text,                    -- 'WEB'; os outros canais são recusados por enquanto (ADR-041, cofre)
  p_itens   jsonb,
  p_agora   timestamptz default null -- só para testes; a rota nunca preenche (null = now(), no fuso da loja)
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_loja_id  uuid;
  v_hoje     date;
  v_item     jsonb;
  v_idx      int := -1;
  v_prod     catalogo.produtos%rowtype;
  v_qtd      int;
  v_codigo   text;
  v_var      text;
  v_unit     numeric(10,2);
  v_soma_ad  numeric(10,2);
  v_n        int;
  v_preco    numeric(10,2);
  v_r        record;
  v_linhas   jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_unit_c   bigint;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA');
  end if;
  if jsonb_array_length(p_itens) > 30 then
    return jsonb_build_object('ok', false, 'codigo', 'ITENS_DEMAIS');
  end if;

  select l.id, (coalesce(p_agora, now()) at time zone l.timezone)::date
    into v_loja_id, v_hoje
    from catalogo.lojas l
   where l.codigo = p_loja_id and l.ativo;
  if v_loja_id is null then
    return jsonb_build_object('ok', false, 'codigo', 'LOJA_INVALIDA');
  end if;

  if p_canal is distinct from 'WEB'
     or not exists (select 1 from catalogo.canais c where c.loja_id = v_loja_id and c.id = p_canal and c.ativo) then
    return jsonb_build_object('ok', false, 'codigo', 'CANAL_INVALIDO');
  end if;

  for v_item in select value from jsonb_array_elements(p_itens) loop
    v_idx := v_idx + 1;

    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'produto_id') is distinct from 'string'
       or (v_item ? 'selecoes' and jsonb_typeof(v_item -> 'selecoes') <> 'array') then
      return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', v_idx);
    end if;
    if jsonb_array_length(coalesce(v_item -> 'selecoes', '[]')) > 16 then
      return jsonb_build_object('ok', false, 'codigo', 'SELECOES_DEMAIS', 'indice', v_idx);
    end if;
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                   where jsonb_typeof(s) <> 'object'
                      or jsonb_typeof(s -> 'grupo_id') is distinct from 'string'
                      or jsonb_typeof(s -> 'opcao_id') is distinct from 'string') then
      return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', v_idx);
    end if;

    if jsonb_typeof(v_item -> 'quantidade') is distinct from 'number'
       or (v_item ->> 'quantidade') !~ '^[0-9]+$'
       or (v_item ->> 'quantidade')::numeric not between 1 and 20 then
      return jsonb_build_object('ok', false, 'codigo', 'QUANTIDADE_INVALIDA', 'indice', v_idx);
    end if;
    v_qtd := (v_item ->> 'quantidade')::int;

    v_codigo := v_item ->> 'produto_id';
    select * into v_prod from catalogo.produtos p
     where p.loja_id = v_loja_id and p.codigo = v_codigo and p.ativo and p.vitrine;
    if not found then
      return jsonb_build_object('ok', false, 'codigo', 'PRODUTO_INEXISTENTE', 'indice', v_idx);
    end if;
    if v_prod.esgotado then
      return jsonb_build_object('ok', false, 'codigo', 'PRODUTO_ESGOTADO', 'indice', v_idx);
    end if;

    -- Validação das seleções, na ordem dos códigos de recusa.
    -- 1) grupo que não é do produto
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                where not exists (select 1 from catalogo.grupos_opcoes g
                                   where g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id')) then
      return jsonb_build_object('ok', false, 'codigo', 'GRUPO_INVALIDO', 'indice', v_idx);
    end if;
    -- 2) opção que não existe no grupo
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id'
                where not exists (select 1 from catalogo.opcoes o where o.grupo_id = g.id and o.codigo = s ->> 'opcao_id')) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_INEXISTENTE', 'indice', v_idx);
    end if;
    -- 3) opção repetida
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                group by s ->> 'grupo_id', s ->> 'opcao_id' having count(*) > 1) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_REPETIDA', 'indice', v_idx);
    end if;
    -- 4) opção esgotada
    if exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id'
                join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
                where o.esgotado) then
      return jsonb_build_object('ok', false, 'codigo', 'OPCAO_ESGOTADA', 'indice', v_idx);
    end if;
    -- 5) teto de sabores do canal e contexto (ADR-043, cofre), antes do máximo do grupo
    if exists (select 1 from catalogo.grupos_opcoes g
                where g.produto_id = v_prod.id and g.papel = 'sabor'
                  and (select count(*) from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                        where s ->> 'grupo_id' = g.codigo)
                      > coalesce((select l.max_sabores from catalogo.limites_sabores l
                                   where l.loja_id = v_loja_id and l.canal_id = p_canal
                                     and l.contexto = case when v_prod.categoria_produto = 'combo' then 'COMBO' else 'AVULSA' end),
                                 0)) then
      return jsonb_build_object('ok', false, 'codigo', 'SABORES_ACIMA_DO_LIMITE', 'indice', v_idx);
    end if;
    -- 6) mínimo e máximo de cada grupo do produto
    if exists (select 1 from catalogo.grupos_opcoes g
                where g.produto_id = v_prod.id
                  and (select count(*) from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                        where s ->> 'grupo_id' = g.codigo) not between g.minimo and g.maximo) then
      return jsonb_build_object('ok', false, 'codigo', 'SELECAO_INVALIDA', 'indice', v_idx);
    end if;

    if v_prod.categoria_produto = 'combo' then
      -- Combo: preço fechado. Sabores podem misturar categorias (ADR-055, cofre). Nada das escolhas soma.
      select count(*), max(pc.preco) into v_n, v_preco
        from catalogo.precos_produto_canal pc
       where pc.loja_id = v_loja_id and pc.produto_id = v_prod.id and pc.variacao_id = 'UN' and pc.canal_id = p_canal
         and pc.status <> 'PENDENTE_PRECO'
         and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje);
      if v_n = 0 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx); end if;
      if v_n > 1 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx); end if;
      v_unit := v_preco;
      v_var := 'UN';

    elsif exists (select 1 from catalogo.grupos_opcoes g where g.produto_id = v_prod.id and g.papel = 'sabor') then
      -- Pizza avulsa. Variação: a da opção de tamanho escolhida (o mínimo/máximo do grupo já garantiu uma só).
      select o.variacao_id into v_var
        from jsonb_array_elements(v_item -> 'selecoes') s
        join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'tamanho'
        join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id';
      if v_var is null then
        return jsonb_build_object('ok', false, 'codigo', 'GRUPO_INVALIDO', 'indice', v_idx);
      end if;

      -- Mesma categoria na pizza avulsa (ADR-044; nos combos pode misturar, ADR-055).
      if (select count(distinct sp.categoria_sabor)
            from jsonb_array_elements(v_item -> 'selecoes') s
            join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'sabor'
            join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
            join catalogo.produtos sp on sp.id = o.produto_ref_id) > 1 then
        return jsonb_build_object('ok', false, 'codigo', 'CATEGORIAS_MISTURADAS', 'indice', v_idx);
      end if;

      -- Um preço por sabor escolhido; vale o maior. Conta as linhas vigentes de cada sabor para pegar falta e duplicata.
      v_unit := null;
      for v_r in
        select o.produto_ref_id as sabor_id,
               count(pc.id) as n,
               max(pc.preco) as preco
          from jsonb_array_elements(v_item -> 'selecoes') s
          join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'sabor'
          join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
          left join catalogo.precos_produto_canal pc
                 on pc.loja_id = v_loja_id and pc.produto_id = o.produto_ref_id and pc.variacao_id = v_var
                and pc.canal_id = p_canal and pc.status <> 'PENDENTE_PRECO'
                and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje)
         group by o.produto_ref_id
      loop
        if v_r.sabor_id is null or v_r.n = 0 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx);
        end if;
        if v_r.n > 1 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx);
        end if;
        v_unit := greatest(coalesce(v_unit, v_r.preco), v_r.preco);
      end loop;
      if v_unit is null then   -- grupo de sabor com mínimo 0 e nada escolhido: não há preço de onde tirar
        return jsonb_build_object('ok', false, 'codigo', 'SELECAO_INVALIDA', 'indice', v_idx);
      end if;

    else
      -- Produto sem sabor (bebida, borda ou adicional avulsos): preço da variação 'UN'.
      select count(*), max(pc.preco) into v_n, v_preco
        from catalogo.precos_produto_canal pc
       where pc.loja_id = v_loja_id and pc.produto_id = v_prod.id and pc.variacao_id = 'UN' and pc.canal_id = p_canal
         and pc.status <> 'PENDENTE_PRECO'
         and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje);
      if v_n = 0 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx); end if;
      if v_n > 1 then return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx); end if;
      v_unit := v_preco;
      v_var := 'UN';
    end if;

    -- Adicionais (não em combo): somam por cima. Com produto: preço dele na variação da opção ou na da pizza.
    if v_prod.categoria_produto <> 'combo' then
      v_soma_ad := 0;
      for v_r in
        select o.codigo, o.preco as preco_opcao, o.produto_ref_id,
               count(pc.id) as n, max(pc.preco) as preco
          from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
          join catalogo.grupos_opcoes g on g.produto_id = v_prod.id and g.codigo = s ->> 'grupo_id' and g.papel = 'adicional'
          join catalogo.opcoes o on o.grupo_id = g.id and o.codigo = s ->> 'opcao_id'
          left join catalogo.precos_produto_canal pc
                 on o.produto_ref_id is not null
                and pc.loja_id = v_loja_id and pc.produto_id = o.produto_ref_id
                and pc.variacao_id = coalesce(o.variacao_id, v_var) and pc.canal_id = p_canal
                and pc.status <> 'PENDENTE_PRECO'
                and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje)
         group by o.id, o.codigo, o.preco, o.produto_ref_id
      loop
        if v_r.produto_ref_id is null then
          v_soma_ad := v_soma_ad + v_r.preco_opcao;
        elsif v_r.n = 0 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_AUSENTE', 'indice', v_idx);
        elsif v_r.n > 1 then
          return jsonb_build_object('ok', false, 'codigo', 'PRECO_DUPLICADO', 'indice', v_idx);
        else
          v_soma_ad := v_soma_ad + v_r.preco;
        end if;
      end loop;
      v_unit := v_unit + v_soma_ad;
    end if;

    v_unit_c := round(v_unit * 100)::bigint;
    v_subtotal := v_subtotal + v_unit_c * v_qtd;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'indice', v_idx, 'produto_id', v_prod.codigo, 'variacao_id', v_var, 'quantidade', v_qtd,
      'unitario_centavos', v_unit_c, 'total_centavos', v_unit_c * v_qtd));
  end loop;

  return jsonb_build_object('ok', true, 'linhas', v_linhas, 'subtotal_centavos', v_subtotal);
end
$$;

-- Só o servidor executa (ADR-042, cofre): nem visitante, nem cliente logado, nem membro da loja.
revoke all on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) to service_role;
