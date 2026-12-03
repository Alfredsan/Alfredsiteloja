-- =====================================================================================================================
-- ARQ-02 (ADR 001 multi-loja), primeira parte, só ACRESCENTANDO (expandir/contrair):
--   1) loja_id nas tabelas atuais do public (anulável, FK para catalogo.lojas). O site seleciona colunas pelo nome
--      (src/lib/cardapioSupabase.ts, CONSULTAS) e não lê loja_id: nada muda para ele. As políticas e grants de hoje
--      ficam como estão. O preenchimento do loja_id é da carga (supabase/carga/carga_staging.sql), não desta migration.
--      NOT NULL, chaves com loja_id e políticas por loja ficam para a fase de contrair, com ADR e teste próprios.
--   2) salvar_loja multi-loja: substitui a de loja única que NUNCA foi aplicada (docs/historico/, ADR 001). Grava a loja
--      e os horários DE UMA LOJA, numa transação, e só para quem é DONO ATIVO dela em catalogo.membros_loja (ADR-056 do
--      cofre). O painel /admin/loja ainda chama a assinatura antiga (dados, faixas) e continua sem salvar até o app passar
--      o loja_id (tarefa da ARQ-02 no app, fora desta migration).
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1) loja_id nas tabelas atuais
-- ---------------------------------------------------------------------------------------------------------------------
alter table public.loja          add column loja_id uuid references catalogo.lojas (id);
alter table public.horarios      add column loja_id uuid references catalogo.lojas (id);
alter table public.categorias    add column loja_id uuid references catalogo.lojas (id);
alter table public.produtos      add column loja_id uuid references catalogo.lojas (id);
alter table public.grupos_opcoes add column loja_id uuid references catalogo.lojas (id);
alter table public.opcoes        add column loja_id uuid references catalogo.lojas (id);
alter table public.bairros       add column loja_id uuid references catalogo.lojas (id);
alter table public.cupons        add column loja_id uuid references catalogo.lojas (id);

-- A linha da loja aponta para no máximo uma loja do catálogo.
alter table public.loja add constraint loja_loja_id_key unique (loja_id);

create index horarios_loja_idx      on public.horarios (loja_id);
create index categorias_loja_idx    on public.categorias (loja_id);
create index produtos_loja_idx      on public.produtos (loja_id);
create index grupos_opcoes_loja_idx on public.grupos_opcoes (loja_id);
create index opcoes_loja_idx        on public.opcoes (loja_id);
create index bairros_loja_idx       on public.bairros (loja_id);
create index cupons_loja_idx        on public.cupons (loja_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2) salvar_loja(p_loja_id, dados, faixas)
--    SECURITY DEFINER com search_path vazio: o dono da loja não é admin (is_admin) e não teria UPDATE pela RLS de hoje;
--    quem autoriza é a checagem do papel, feita antes de qualquer escrita. Tudo qualificado pelo esquema.
-- ---------------------------------------------------------------------------------------------------------------------
create function public.salvar_loja(p_loja_id uuid, dados jsonb, faixas jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_loja_id is null or catalogo.fn_papel_na_loja(p_loja_id) is distinct from 'dono' then
    raise exception 'sem permissão para editar esta loja' using errcode = '42501';
  end if;
  if dados is null or jsonb_typeof(dados) <> 'object' or nullif(dados->>'nome', '') is null then
    raise exception 'dados da loja inválidos' using errcode = '22023';
  end if;
  if faixas is not null and jsonb_typeof(faixas) <> 'array' then
    raise exception 'faixas de horário inválidas' using errcode = '22023';
  end if;
  -- Campos obrigatórios com tipo certo: recusa com erro claro em vez de gravar nulo ou cair no NOT NULL/CHECK da tabela.
  if exists (select 1 from unnest(array['atende_salao', 'atende_retirada', 'atende_delivery']) k
              where jsonb_typeof(dados -> k) is distinct from 'boolean') then
    raise exception 'campo inválido: % (precisa ser true ou false)',
      (select string_agg(k, ', ') from unnest(array['atende_salao', 'atende_retirada', 'atende_delivery']) k
        where jsonb_typeof(dados -> k) is distinct from 'boolean') using errcode = '22023';
  end if;
  if exists (select 1 from unnest(array['pedido_minimo', 'taxa_servico']) k
              where case when jsonb_typeof(dados -> k) = 'number' then (dados ->> k)::numeric < 0 else true end) then
    raise exception 'campo inválido: % (precisa ser número maior ou igual a zero)',
      (select string_agg(k, ', ') from unnest(array['pedido_minimo', 'taxa_servico']) k
        where case when jsonb_typeof(dados -> k) = 'number' then (dados ->> k)::numeric < 0 else true end) using errcode = '22023';
  end if;
  if exists (select 1 from unnest(array['entrega_min', 'entrega_max', 'retirada_min', 'retirada_max']) k
              where jsonb_typeof(dados -> k) is distinct from 'number' or (dados ->> k) !~ '^[0-9]{1,4}$') then
    raise exception 'campo inválido: % (precisa ser minutos, inteiro de 0 a 9999)',
      (select string_agg(k, ', ') from unnest(array['entrega_min', 'entrega_max', 'retirada_min', 'retirada_max']) k
        where jsonb_typeof(dados -> k) is distinct from 'number' or (dados ->> k) !~ '^[0-9]{1,4}$') using errcode = '22023';
  end if;

  update public.loja set
    nome            = dados->>'nome',
    tagline         = coalesce(dados->>'tagline', ''),
    endereco        = coalesce(dados->>'endereco', ''),
    telefone        = coalesce(dados->>'telefone', ''),
    whatsapp        = coalesce(dados->>'whatsapp', ''),
    instagram       = coalesce(dados->>'instagram', ''),
    logo_id         = dados->>'logo_id',
    atende_salao    = (dados->>'atende_salao')::boolean,
    atende_retirada = (dados->>'atende_retirada')::boolean,
    atende_delivery = (dados->>'atende_delivery')::boolean,
    cidades         = coalesce(dados->>'cidades', ''),
    pedido_minimo   = (dados->>'pedido_minimo')::numeric,
    taxa_servico    = (dados->>'taxa_servico')::numeric,
    entrega_min     = (dados->>'entrega_min')::integer,
    entrega_max     = (dados->>'entrega_max')::integer,
    retirada_min    = (dados->>'retirada_min')::integer,
    retirada_max    = (dados->>'retirada_max')::integer,
    fuso            = coalesce(nullif(dados->>'fuso', ''), 'America/Sao_Paulo')
  where loja_id = p_loja_id;

  if not found then
    raise exception 'a loja % não tem linha em public.loja', p_loja_id using errcode = 'P0002';
  end if;

  -- Só os horários DESTA loja (a versão de loja única apagava todos: "where true").
  delete from public.horarios where loja_id = p_loja_id;
  insert into public.horarios (loja_id, dia, posicao, inicio, fim)
  select p_loja_id, f.dia, f.posicao, f.inicio, f.fim
    from jsonb_to_recordset(coalesce(faixas, '[]'::jsonb)) as f(dia smallint, posicao integer, inicio text, fim text);
end;
$$;

revoke all on function public.salvar_loja(uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.salvar_loja(uuid, jsonb, jsonb) to authenticated;
