-- =====================================================================================================================
-- ARQ-07, fatia A (11/12): a função que o app vai chamar, public.fn_cotar_pedido_web (docs/arquitetura/
-- arq-07-integracao-app.md, seções 2 a 2.5; D1, D11, D12 e D13). NÃO muda a public.fn_cotar_pedido (200004, auditada).
--
-- O que ela faz, nesta ordem:
--   1. fixa a loja e o canal (CP-MATRIZ, WEB): o app não escolhe nenhum dos dois;
--   2. confere a forma da entrada (ENTRADA_INVALIDA, ITENS_DEMAIS) e a modalidade da loja (MODALIDADE_INDISPONIVEL);
--   3. traduz os ids do APP para os códigos canônicos pelo catalogo.mapeamento_legado (sistema_origem = 'app'; opção =
--      'grupo|opção'). Id sem correspondente vira um código que não existe (c_sem_mapa), e a própria fn_cotar_pedido
--      devolve PRODUTO_INEXISTENTE, GRUPO_INVALIDO ou OPCAO_INEXISTENTE, na MESMA ordem em que validaria: a tradução não
--      cria caminho novo de erro;
--   4. chama a fn_cotar_pedido com o "agora" do servidor (public.fn_cotacao_agora, D12) e devolve a recusa como veio;
--   5. soma por cima, em centavos inteiros: pedido mínimo da loja (PEDIDO_MINIMO), frete do bairro ou do polo
--      (BAIRRO_INVALIDO), horário e agendamento (LOJA_FECHADA, AGENDAMENTO_INVALIDO), cupom (CUPOM_INVALIDO,
--      CUPOM_PEDIDO_MINIMO) e taxa de serviço (catalogo.lojas.taxa_servico: R$ 0,99 por pedido hoje, linha própria, nunca
--      descontada, sem cobrança implementada aqui; gate da cobrança real na seção 2.5);
--   6. devolve { ok, linhas (com os ids do app), subtotal_centavos, desconto_centavos, desconto_indice, frete_centavos,
--      desconto_frete_centavos, taxa_servico_centavos, total_centavos, versao_dados }.
--
-- Cupom (D11, D13, seção 2.4), um por pedido, código digitado sem diferença de maiúsculas e espaços nas pontas:
--   - Pizza: percentual sobre UMA unidade da linha de pizza avulsa (categoria_produto = 'pizza') de maior valor unitário
--     (sabor mais caro + adicionais da linha); empate = a primeira linha na ordem do pedido; teto no valor da unidade;
--   - Bebida: percentual ou valor sobre a soma das linhas de categoria_produto = 'bebida'; teto nessa soma;
--   - Delivery: 'frete' zera o frete; 'valor' abate até o frete (teto no frete); só na entrega;
--   - combo (categoria_produto = 'combo') nunca entra na base, nem o que vai dentro dele;
--   - inexistente, inativo, de outra loja, sem os campos obrigatórios da 200006, fora da vigência, vencido, Delivery na
--     retirada e sem item elegível (inclusive frete zero) dão o MESMO CUPOM_INVALIDO; nunca há desconto zero silencioso;
--   - abaixo do pedido mínimo do cupom (subtotal de produtos, combos incluídos, antes do desconto): CUPOM_PEDIDO_MINIMO,
--     com o mínimo em centavos;
--   - meio centavo: round() do numeric (meio para cima), igual ao Intl do site;
--   - frete e taxa de serviço nunca entram na base de cupom de produto; a taxa nunca entra em base nenhuma. Piso do total:
--     frete final + taxa.
--
-- Horário e agendamento (regra do site, src/lib/hours.ts, traduzida para o servidor; proposta para a revisão do ChatGPT):
--   - sem agendamento: a loja precisa estar aberta agora (faixa do dia, ou a do dia anterior que passa da meia-noite;
--     fim inclusive, como o statusLoja); senão LOJA_FECHADA;
--   - com agendamento: só com a loja fechada, e só num dos horários que o site oferece para a PRÓXIMA abertura (de 30 em
--     30 minutos, da abertura até 30 minutos antes de fechar; se não couber nenhum, a própria abertura). Qualquer outro
--     instante (passado, fora da faixa, fora da grade, depois da próxima abertura ou com a loja aberta) dá
--     AGENDAMENTO_INVALIDO. Essa é a antecedência máxima: a próxima abertura.
--
-- Segurança (D1 e parecer GOV-01 de 06/12):
--   - SECURITY DEFINER, STABLE (só lê; o Postgres recusa escrita), search_path = pg_catalog, catalogo, public, pg_temp
--     (pg_temp por último) e todo objeto qualificado pelo schema;
--   - dona fn_cotacao_web_dono (NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION, padrão
--     ADR-060): USAGE no catalogo, SELECT só nas colunas que a função lê (nunca repasse_entregador, custo_logistico,
--     custos nem fichas), políticas de leitura próprias presas à loja CP-MATRIZ e EXECUTE na fn_cotar_pedido e na
--     fn_cotacao_agora;
--   - REVOKE de PUBLIC, anon e authenticated e GRANT só à service_role, na mesma transação.
--   - "Agora" só do servidor (D12): public.fn_cotacao_agora() = select now(), dona fn_cotacao_agora_dono, EXECUTE só para a
--     fn_cotacao_web_dono. Nenhum parâmetro de tempo além do p_agendamento (o horário que o cliente PEDE).
--   - versao_dados: SHA-256 (hex) do JSON de tudo o que pode mudar o total, lido na mesma transação, em ordem fixa
--     (collate "C"): loja, canal, limites de sabores, produtos, grupos, opções, preços WEB vigentes, cupons (o código só
--     dentro do hash), bairros, horários e o mapa de ids do app. Nada de custo.
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Roles donas (padrão ADR-060, igual à vw_bairros_web_dono da 200003)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_nome text;
  r pg_roles%rowtype;
begin
  foreach v_nome in array array['fn_cotacao_web_dono', 'fn_cotacao_agora_dono'] loop
    if not exists (select 1 from pg_roles where rolname = v_nome) then
      execute format('create role %I nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication', v_nome);
    else
      if exists (select 1 from pg_auth_members m join pg_roles d on d.oid = m.roleid where d.rolname = v_nome) then
        raise exception '% já existe e tem membro(s): %. A migration não remove membros sozinha: confira e rode de novo', v_nome,
          (select string_agg(u.rolname, ', ' order by u.rolname)
             from pg_auth_members m join pg_roles d on d.oid = m.roleid join pg_roles u on u.oid = m.member
            where d.rolname = v_nome);
      end if;
      execute format('alter role %I nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication password null connection limit -1', v_nome);
    end if;
    execute format('revoke create on schema public from %I', v_nome);
    execute format('revoke create on schema catalogo from %I', v_nome);

    select * into r from pg_roles where rolname = v_nome;
    if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
      raise exception '% ficou com atributo proibido', v_nome;
    end if;
    if exists (select 1 from pg_auth_members where member = r.oid) then
      raise exception '% é membro de outra role', v_nome;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. "Agora" da cotação (D12): a única fonte de tempo da fn_cotar_pedido_web
-- ---------------------------------------------------------------------------------------------------------------------
create function public.fn_cotacao_agora()
returns timestamptz
language sql
stable
set search_path = pg_catalog, pg_temp
as $$ select now() $$;

revoke all on function public.fn_cotacao_agora() from public, anon, authenticated, service_role;
grant execute on function public.fn_cotacao_agora() to fn_cotacao_web_dono;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. O que a dona da cotação lê: só colunas de preço, cadastro e regra; só a loja CP-MATRIZ (políticas próprias)
-- ---------------------------------------------------------------------------------------------------------------------
grant usage on schema catalogo to fn_cotacao_web_dono;
grant select (id, codigo, ativo, timezone, pedido_minimo, taxa_servico, atende_retirada, atende_delivery)
  on catalogo.lojas to fn_cotacao_web_dono;
grant select (loja_id, id, ativo) on catalogo.canais to fn_cotacao_web_dono;
grant select (loja_id, canal_id, contexto, max_sabores) on catalogo.limites_sabores to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, categoria_produto, categoria_sabor, vitrine, ativo, esgotado)
  on catalogo.produtos to fn_cotacao_web_dono;
grant select (id, loja_id, produto_id, codigo, papel, minimo, maximo, modelo_preco)
  on catalogo.grupos_opcoes to fn_cotacao_web_dono;
grant select (id, loja_id, grupo_id, codigo, produto_ref_id, variacao_id, preco, esgotado)
  on catalogo.opcoes to fn_cotacao_web_dono;
grant select (id, loja_id, produto_id, variacao_id, canal_id, preco, status, vigente_de, vigente_ate)
  on catalogo.precos_produto_canal to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, polo_id, taxa, ativo) on catalogo.bairros to fn_cotacao_web_dono;
grant select (id, loja_id, codigo, categoria, tipo, valor, ativo, vigente_de, valido_ate, pedido_minimo)
  on catalogo.cupons to fn_cotacao_web_dono;
grant select (loja_id, dia, posicao, inicio, fim) on catalogo.horarios to fn_cotacao_web_dono;
grant select (loja_id, entidade, sistema_origem, codigo_legado, id_canonico) on catalogo.mapeamento_legado to fn_cotacao_web_dono;

create policy lojas_cotacao_web on catalogo.lojas for select to fn_cotacao_web_dono using (codigo = 'CP-MATRIZ');
do $$
declare t text;
begin
  foreach t in array array['canais', 'limites_sabores', 'produtos', 'grupos_opcoes', 'opcoes', 'precos_produto_canal',
                           'bairros', 'cupons', 'horarios', 'mapeamento_legado']
  loop
    execute format($p$create policy %I on catalogo.%I for select to fn_cotacao_web_dono
                      using (loja_id in (select l.id from catalogo.lojas l where l.codigo = 'CP-MATRIZ'))$p$,
                   t || '_cotacao_web', t);
  end loop;
end $$;

grant execute on function public.fn_cotar_pedido(text, text, jsonb, timestamptz) to fn_cotacao_web_dono;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. A função
-- ---------------------------------------------------------------------------------------------------------------------
create function public.fn_cotar_pedido_web(
  p_itens       jsonb,         -- ids do APP: [{ produto_id, quantidade, selecoes: [{ grupo_id, opcao_id }] }]
  p_modalidade  text,          -- 'ENTREGA' | 'RETIRADA'
  p_bairro_id   text,          -- id do app; obrigatório na entrega
  p_cupom       text,          -- digitado ou null
  p_agendamento timestamptz    -- null = o quanto antes; validado contra o relógio do SERVIDOR
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, catalogo, public, pg_temp
as $$
declare
  c_loja     constant text := 'CP-MATRIZ';
  c_canal    constant text := 'WEB';
  c_sem_mapa constant text := E'\u0001sem-mapa';   -- código que não existe: a fn_cotar_pedido recusa no lugar certo
  c_passo    constant int  := 30;                  -- grade do agendamento do site (horariosAgendamento)
  v_agora    timestamptz;
  v_loja_id  uuid;
  v_ativa    boolean;
  v_tz       text;
  v_min_loja numeric(10,2);
  v_taxa     numeric(10,2);
  v_atende_r boolean;
  v_atende_d boolean;
  v_item     jsonb;
  v_sel      jsonb;
  v_idx      int;
  v_prod     text;
  v_grupo    text;
  v_opcao    text;
  v_sels     jsonb;
  v_trad     jsonb := '[]'::jsonb;
  v_cot      jsonb;
  v_linha    jsonb;
  v_linhas   jsonb := '[]'::jsonb;
  v_subtotal bigint;
  v_frete    bigint := 0;
  v_desc     bigint := 0;
  v_desc_fr  bigint := 0;
  v_desc_idx int;
  v_taxa_c   bigint;
  v_bairro   text;
  v_b_taxa   numeric(10,2);
  v_b_ativo  boolean;
  v_b_polo   uuid;
  v_local    timestamp;
  v_hoje     date;
  v_dia      int;
  v_minuto   int;
  v_aberta   boolean;
  v_ab_ini   int;
  v_ab_fim   int;
  v_ab_data  date;
  v_i        int;
  v_c_codigo text;
  v_c_id     uuid;
  v_c_cat    text;
  v_c_tipo   text;
  v_c_valor  numeric(10,2);
  v_c_ativo  boolean;
  v_c_de     date;
  v_c_ate    date;
  v_c_min    numeric(10,2);
  v_base     bigint;
  v_n        int;
  v_versao   text;
begin
  v_agora := public.fn_cotacao_agora();

  -- 2. Forma da entrada (a fn_cotar_pedido confere de novo; aqui é para a tradução não tropeçar)
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA');
  end if;
  if jsonb_array_length(p_itens) > 30 then
    return jsonb_build_object('ok', false, 'codigo', 'ITENS_DEMAIS');
  end if;
  if p_modalidade is null or p_modalidade not in ('ENTREGA', 'RETIRADA') then
    return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA');
  end if;

  select l.id, l.ativo, l.timezone, l.pedido_minimo, l.taxa_servico, l.atende_retirada, l.atende_delivery
    into v_loja_id, v_ativa, v_tz, v_min_loja, v_taxa, v_atende_r, v_atende_d
    from catalogo.lojas l
   where l.codigo = c_loja;
  if v_loja_id is null or not v_ativa then
    return jsonb_build_object('ok', false, 'codigo', 'LOJA_INVALIDA');
  end if;
  if (p_modalidade = 'ENTREGA' and not v_atende_d) or (p_modalidade = 'RETIRADA' and not v_atende_r) then
    return jsonb_build_object('ok', false, 'codigo', 'MODALIDADE_INDISPONIVEL');
  end if;

  -- 3. Tradução dos ids do app (mapeamento_legado, sistema_origem = 'app')
  v_idx := -1;
  for v_item in select value from jsonb_array_elements(p_itens) loop
    v_idx := v_idx + 1;
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'produto_id') is distinct from 'string'
       or (v_item ? 'selecoes' and jsonb_typeof(v_item -> 'selecoes') <> 'array')
       or exists (select 1 from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) s
                   where jsonb_typeof(s) <> 'object'
                      or jsonb_typeof(s -> 'grupo_id') is distinct from 'string'
                      or jsonb_typeof(s -> 'opcao_id') is distinct from 'string') then
      return jsonb_build_object('ok', false, 'codigo', 'ENTRADA_INVALIDA', 'indice', v_idx);
    end if;

    select count(*), min(m.id_canonico) into v_n, v_prod
      from catalogo.mapeamento_legado m
     where m.loja_id = v_loja_id and m.sistema_origem = 'app' and m.entidade in ('produto', 'combo')
       and m.codigo_legado = v_item ->> 'produto_id';
    if v_n <> 1 then v_prod := c_sem_mapa; end if;

    v_sels := '[]'::jsonb;
    for v_sel in select value from jsonb_array_elements(coalesce(v_item -> 'selecoes', '[]')) loop
      select count(*), min(m.id_canonico) into v_n, v_grupo
        from catalogo.mapeamento_legado m
       where m.loja_id = v_loja_id and m.sistema_origem = 'app' and m.entidade = 'grupo'
         and m.codigo_legado = v_sel ->> 'grupo_id';
      if v_n <> 1 then
        v_grupo := c_sem_mapa;
        v_opcao := c_sem_mapa;
      else
        select count(*), min(m.id_canonico) into v_n, v_opcao
          from catalogo.mapeamento_legado m
         where m.loja_id = v_loja_id and m.sistema_origem = 'app' and m.entidade = 'opcao'
           and m.codigo_legado = (v_sel ->> 'grupo_id') || '|' || (v_sel ->> 'opcao_id');
        -- O canônico da opção é 'grupo|opção': o grupo tem de ser o mesmo que o grupo traduzido.
        if v_n <> 1 or v_opcao is null or left(v_opcao, length(v_grupo) + 1) <> v_grupo || '|'
           or length(v_opcao) <= length(v_grupo) + 1 then
          v_opcao := c_sem_mapa;
        else
          v_opcao := substr(v_opcao, length(v_grupo) + 2);
        end if;
      end if;
      v_sels := v_sels || jsonb_build_array(jsonb_build_object('grupo_id', v_grupo, 'opcao_id', v_opcao));
    end loop;

    v_trad := v_trad || jsonb_build_array(
      jsonb_build_object('produto_id', v_prod, 'quantidade', v_item -> 'quantidade', 'selecoes', v_sels));
  end loop;

  -- 4. Itens pela função auditada, com o "agora" do servidor
  v_cot := public.fn_cotar_pedido(c_loja, c_canal, v_trad, v_agora);
  if not (v_cot ->> 'ok')::boolean then
    return v_cot;
  end if;
  v_subtotal := (v_cot ->> 'subtotal_centavos')::bigint;

  -- Linhas com os ids do app e a categoria do produto (para o cupom)
  for v_linha in select value from jsonb_array_elements(v_cot -> 'linhas') loop
    v_idx := (v_linha ->> 'indice')::int;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'indice', v_idx,
      'produto_id', p_itens -> v_idx ->> 'produto_id',
      'variacao_id', v_linha ->> 'variacao_id',
      'quantidade', (v_linha ->> 'quantidade')::int,
      'unitario_centavos', (v_linha ->> 'unitario_centavos')::bigint,
      'total_centavos', (v_linha ->> 'total_centavos')::bigint,
      'categoria', (select p.categoria_produto from catalogo.produtos p
                     where p.loja_id = v_loja_id and p.codigo = v_linha ->> 'produto_id')));
  end loop;

  -- 5a. Pedido mínimo da loja, sobre o subtotal antes do desconto
  if v_subtotal < round(v_min_loja * 100)::bigint then
    return jsonb_build_object('ok', false, 'codigo', 'PEDIDO_MINIMO', 'minimo_centavos', round(v_min_loja * 100)::bigint);
  end if;

  -- 5b. Frete: bairro ou polo (ADR-045, ADR-054); 0 na retirada
  if p_modalidade = 'ENTREGA' then
    select count(*), min(m.id_canonico) into v_n, v_bairro
      from catalogo.mapeamento_legado m
     where m.loja_id = v_loja_id and m.sistema_origem = 'app' and m.entidade = 'bairro'
       and m.codigo_legado = p_bairro_id;
    if p_bairro_id is null or v_n <> 1 then
      return jsonb_build_object('ok', false, 'codigo', 'BAIRRO_INVALIDO');
    end if;
    select b.taxa, b.ativo, b.polo_id into v_b_taxa, v_b_ativo, v_b_polo
      from catalogo.bairros b
     where b.loja_id = v_loja_id and b.codigo = v_bairro;
    if v_b_ativo is not true then
      return jsonb_build_object('ok', false, 'codigo', 'BAIRRO_INVALIDO');
    end if;
    if v_b_polo is not null then
      select p.taxa into v_b_taxa
        from catalogo.bairros p
       where p.loja_id = v_loja_id and p.id = v_b_polo and p.ativo;
      if not found then
        return jsonb_build_object('ok', false, 'codigo', 'BAIRRO_INVALIDO');
      end if;
    end if;
    if v_b_taxa is null then
      return jsonb_build_object('ok', false, 'codigo', 'BAIRRO_INVALIDO');
    end if;
    v_frete := round(v_b_taxa * 100)::bigint;
  end if;

  -- 5c. Horário e agendamento, no fuso da loja, pelo relógio do servidor
  v_local  := v_agora at time zone v_tz;
  v_hoje   := v_local::date;
  v_dia    := extract(dow from v_local)::int;
  v_minuto := extract(hour from v_local)::int * 60 + extract(minute from v_local)::int;

  select exists (
           select 1
             from catalogo.horarios h
             cross join lateral (select split_part(h.inicio, ':', 1)::int * 60 + split_part(h.inicio, ':', 2)::int as ini,
                                        split_part(h.fim, ':', 1)::int * 60 + split_part(h.fim, ':', 2)::int as fim) x
            where h.loja_id = v_loja_id
              and (   (h.dia = (v_dia + 6) % 7 and x.fim <= x.ini and v_minuto <= x.fim)
                   or (h.dia = v_dia and ((x.fim > x.ini and v_minuto between x.ini and x.fim)
                                          or (x.fim <= x.ini and v_minuto >= x.ini)))))
    into v_aberta;

  if p_agendamento is null then
    if not v_aberta then
      return jsonb_build_object('ok', false, 'codigo', 'LOJA_FECHADA');
    end if;
  else
    if v_aberta or p_agendamento <= v_agora then
      return jsonb_build_object('ok', false, 'codigo', 'AGENDAMENTO_INVALIDO');
    end if;
    -- Próxima abertura, como o proximaAbertura do site: primeira faixa de hoje (na ordem) que ainda não começou; senão a
    -- primeira faixa do próximo dia que tiver alguma, até 7 dias.
    v_ab_ini := null;
    for v_i in 0..7 loop
      select split_part(h.inicio, ':', 1)::int * 60 + split_part(h.inicio, ':', 2)::int,
             split_part(h.fim, ':', 1)::int * 60 + split_part(h.fim, ':', 2)::int
        into v_ab_ini, v_ab_fim
        from catalogo.horarios h
       where h.loja_id = v_loja_id and h.dia = (v_dia + v_i) % 7
         and (v_i > 0 or split_part(h.inicio, ':', 1)::int * 60 + split_part(h.inicio, ':', 2)::int > v_minuto)
       order by h.posicao
       limit 1;
      if v_ab_ini is not null then
        v_ab_data := v_hoje + v_i;
        exit;
      end if;
    end loop;
    if v_ab_ini is null then
      return jsonb_build_object('ok', false, 'codigo', 'AGENDAMENTO_INVALIDO');
    end if;
    if v_ab_fim <= v_ab_ini then v_ab_fim := v_ab_fim + 1440; end if;
    if not exists (
         select 1
           from (select g as m from generate_series(v_ab_ini, v_ab_fim - c_passo, c_passo) g
                 union all
                 select v_ab_ini where v_ab_fim - c_passo < v_ab_ini) grade
          where ((v_ab_data::timestamp + make_interval(mins => grade.m)) at time zone v_tz) = p_agendamento) then
      return jsonb_build_object('ok', false, 'codigo', 'AGENDAMENTO_INVALIDO');
    end if;
  end if;

  -- 5d. Cupom (um por pedido)
  if p_cupom is not null and btrim(p_cupom) <> '' then
    select count(*), min(m.id_canonico) into v_n, v_c_codigo
      from catalogo.mapeamento_legado m
     where m.loja_id = v_loja_id and m.sistema_origem = 'app' and m.entidade = 'cupom'
       and upper(m.codigo_legado) = upper(btrim(p_cupom));
    if v_n = 1 then
      select c.id, c.categoria, c.tipo, c.valor, c.ativo, c.vigente_de, c.valido_ate, c.pedido_minimo
        into v_c_id, v_c_cat, v_c_tipo, v_c_valor, v_c_ativo, v_c_de, v_c_ate, v_c_min
        from catalogo.cupons c
       where c.loja_id = v_loja_id and c.codigo = v_c_codigo;
    end if;
    if v_n <> 1 or v_c_id is null or v_c_ativo is not true
       or v_c_cat is null or v_c_min is null or v_c_ate is null
       or v_hoje > v_c_ate or (v_c_de is not null and v_hoje < v_c_de)
       or (v_c_cat = 'delivery' and (p_modalidade <> 'ENTREGA' or v_frete = 0)) then
      return jsonb_build_object('ok', false, 'codigo', 'CUPOM_INVALIDO');
    end if;

    if v_c_cat = 'pizza' then
      select (l ->> 'indice')::int, (l ->> 'unitario_centavos')::bigint
        into v_desc_idx, v_base
        from jsonb_array_elements(v_linhas) l
       where l ->> 'categoria' = 'pizza'
       order by (l ->> 'unitario_centavos')::bigint desc, (l ->> 'indice')::int
       limit 1;
      if v_desc_idx is null then
        return jsonb_build_object('ok', false, 'codigo', 'CUPOM_INVALIDO');
      end if;
    elsif v_c_cat = 'bebida' then
      select sum((l ->> 'total_centavos')::bigint) into v_base
        from jsonb_array_elements(v_linhas) l
       where l ->> 'categoria' = 'bebida';
      if v_base is null then
        return jsonb_build_object('ok', false, 'codigo', 'CUPOM_INVALIDO');
      end if;
    else
      v_base := v_frete;   -- delivery: só o frete
    end if;

    if v_subtotal < round(v_c_min * 100)::bigint then
      return jsonb_build_object('ok', false, 'codigo', 'CUPOM_PEDIDO_MINIMO', 'minimo_centavos', round(v_c_min * 100)::bigint);
    end if;

    if v_c_cat = 'delivery' then
      v_desc_fr := case v_c_tipo when 'frete' then v_frete else least(round(v_c_valor * 100)::bigint, v_frete) end;
    else
      v_desc := case v_c_tipo
                  when 'percentual' then round(v_base * v_c_valor / 100)::bigint
                  else round(v_c_valor * 100)::bigint
                end;
      v_desc := least(v_desc, v_base);   -- teto (D11): nunca passa do valor sobre o qual incide
    end if;
  end if;

  -- 5e. Taxa de serviço: linha própria, nunca descontada
  v_taxa_c := round(v_taxa * 100)::bigint;

  -- 6. versao_dados: tudo o que pode mudar o total, em ordem fixa
  select encode(sha256(convert_to(jsonb_build_object(
    'loja', (select jsonb_build_object('codigo', l.codigo, 'ativo', l.ativo, 'timezone', l.timezone,
                                       'pedido_minimo', l.pedido_minimo, 'taxa_servico', l.taxa_servico,
                                       'atende_retirada', l.atende_retirada, 'atende_delivery', l.atende_delivery)
               from catalogo.lojas l where l.id = v_loja_id),
    'canais', (select jsonb_agg(jsonb_build_array(c.id, c.ativo) order by c.id collate "C")
                 from catalogo.canais c where c.loja_id = v_loja_id),
    'limites_sabores', (select jsonb_agg(jsonb_build_array(s.canal_id, s.contexto, s.max_sabores)
                                         order by s.canal_id collate "C", s.contexto collate "C")
                          from catalogo.limites_sabores s where s.loja_id = v_loja_id),
    'produtos', (select jsonb_agg(jsonb_build_array(p.codigo, p.categoria_produto, p.categoria_sabor, p.vitrine, p.ativo, p.esgotado)
                                  order by p.codigo collate "C")
                   from catalogo.produtos p where p.loja_id = v_loja_id),
    'grupos', (select jsonb_agg(jsonb_build_array(p.codigo, g.codigo, g.papel, g.minimo, g.maximo, g.modelo_preco)
                                order by g.codigo collate "C")
                 from catalogo.grupos_opcoes g join catalogo.produtos p on p.id = g.produto_id
                where g.loja_id = v_loja_id),
    'opcoes', (select jsonb_agg(jsonb_build_array(g.codigo, o.codigo, r.codigo, o.variacao_id, o.preco, o.esgotado)
                                order by g.codigo collate "C", o.codigo collate "C")
                 from catalogo.opcoes o join catalogo.grupos_opcoes g on g.id = o.grupo_id
                 left join catalogo.produtos r on r.id = o.produto_ref_id
                where o.loja_id = v_loja_id),
    'precos', (select jsonb_agg(jsonb_build_array(p.codigo, pc.variacao_id, pc.preco, pc.status, pc.vigente_de, pc.vigente_ate)
                                order by p.codigo collate "C", pc.variacao_id collate "C", pc.vigente_de)
                 from catalogo.precos_produto_canal pc join catalogo.produtos p on p.id = pc.produto_id
                where pc.loja_id = v_loja_id and pc.canal_id = c_canal
                  and pc.vigente_de <= v_hoje and (pc.vigente_ate is null or pc.vigente_ate > v_hoje)),
    'cupons', (select jsonb_agg(jsonb_build_array(c.codigo, c.categoria, c.tipo, c.valor, c.ativo, c.vigente_de, c.valido_ate, c.pedido_minimo)
                                order by c.codigo collate "C")
                 from catalogo.cupons c where c.loja_id = v_loja_id),
    'bairros', (select jsonb_agg(jsonb_build_array(b.codigo, p.codigo, b.taxa, b.ativo) order by b.codigo collate "C")
                  from catalogo.bairros b left join catalogo.bairros p on p.id = b.polo_id
                 where b.loja_id = v_loja_id),
    'horarios', (select jsonb_agg(jsonb_build_array(h.dia, h.posicao, h.inicio, h.fim) order by h.dia, h.posicao)
                   from catalogo.horarios h where h.loja_id = v_loja_id),
    'mapa', (select jsonb_agg(jsonb_build_array(m.entidade, m.codigo_legado, m.id_canonico)
                              order by m.entidade collate "C", m.codigo_legado collate "C")
               from catalogo.mapeamento_legado m where m.loja_id = v_loja_id and m.sistema_origem = 'app')
  )::text, 'UTF8')), 'hex')
    into v_versao;

  return jsonb_build_object(
    'ok', true,
    'linhas', (select jsonb_agg(l - 'categoria' order by (l ->> 'indice')::int) from jsonb_array_elements(v_linhas) l),
    'subtotal_centavos', v_subtotal,
    'desconto_centavos', v_desc,
    'desconto_indice', v_desc_idx,
    'frete_centavos', v_frete - v_desc_fr,
    'desconto_frete_centavos', v_desc_fr,
    'taxa_servico_centavos', v_taxa_c,
    'total_centavos', v_subtotal - v_desc + (v_frete - v_desc_fr) + v_taxa_c,
    'versao_dados', v_versao);
end
$$;

-- Privilégios antes da troca de dono, na mesma transação (sem janela com o EXECUTE padrão de PUBLIC).
revoke all on function public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. Troca de dono: o CREATE em public é dado só para a troca e tirado logo depois (padrão da 200003)
-- ---------------------------------------------------------------------------------------------------------------------
grant fn_cotacao_web_dono, fn_cotacao_agora_dono to current_user;
grant create on schema public to fn_cotacao_web_dono, fn_cotacao_agora_dono;
alter function public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz) owner to fn_cotacao_web_dono;
alter function public.fn_cotacao_agora() owner to fn_cotacao_agora_dono;
revoke create on schema public from fn_cotacao_web_dono, fn_cotacao_agora_dono;
revoke fn_cotacao_web_dono, fn_cotacao_agora_dono from current_user;

do $$
begin
  if (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.fn_cotar_pedido_web(jsonb, text, text, text, timestamptz)'::regprocedure)
     <> 'fn_cotacao_web_dono' then
    raise exception 'a fn_cotar_pedido_web não ficou com a dona fn_cotacao_web_dono';
  end if;
  if (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.fn_cotacao_agora()'::regprocedure)
     <> 'fn_cotacao_agora_dono' then
    raise exception 'a fn_cotacao_agora não ficou com a dona fn_cotacao_agora_dono';
  end if;
  if has_schema_privilege('fn_cotacao_web_dono', 'public', 'CREATE') or has_schema_privilege('fn_cotacao_agora_dono', 'public', 'CREATE') then
    raise exception 'o CREATE temporário em public não foi tirado das donas da cotação';
  end if;
end $$;
