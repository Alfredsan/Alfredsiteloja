-- Sprint 4 (T16) — cardápio da Pizzaria Chefe Paulista em tabelas separadas.
-- Decisões do Alfredo em 05/10/2026:
--   * tabelas separadas para categorias, produtos, grupos de opções e opções
--     (permite relatórios depois);
--   * só um login no painel (o dono), controlado pela tabela public.admins.
--
-- Leitura: pública (o site mostra o cardápio a qualquer visitante).
-- Escrita: só quem está em public.admins. Garantido por RLS em todas as tabelas.
-- A coluna `posicao` guarda a ordem em que cada item aparece na tela
-- (o cardápio original tem duas categorias com order = 5; a posição desempata).

-- ── Quem pode editar ────────────────────────────────────────────────────────
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

-- Verdadeiro quando o usuário logado está em public.admins.
-- SECURITY INVOKER: roda com as permissões de quem chama; a política de
-- public.admins deixa cada usuário ver só a própria linha.
create function public.is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

-- ── Cardápio ────────────────────────────────────────────────────────────────
create table public.categorias (
  id        text primary key,
  ordem     integer not null default 0,
  posicao   integer not null default 0,
  titulo    text not null,
  blurb     text not null default ''
);

create table public.produtos (
  id              text primary key,
  categoria_id    text not null references public.categorias (id) on delete cascade,
  posicao         integer not null default 0,
  titulo          text not null,
  descricao       text not null default '',
  preco_base      numeric(10,2) not null default 0 check (preco_base >= 0),
  preco_a_partir  numeric(10,2) not null default 0 check (preco_a_partir >= 0),
  arte            text not null default 'pizza-classic',
  imagem_id       text,
  esgotado        boolean not null default false,
  tag             text not null default ''
);
create index produtos_categoria_idx on public.produtos (categoria_id, posicao);

create table public.grupos_opcoes (
  id            text primary key,
  produto_id    text not null references public.produtos (id) on delete cascade,
  posicao       integer not null default 0,
  titulo        text not null,
  minimo        integer not null default 0 check (minimo >= 0),
  maximo        integer not null default 1 check (maximo >= 1),
  modelo_preco  text not null default 'sum' check (modelo_preco in ('sum', 'max', 'avg')),
  fracionado    boolean not null default false,
  check (minimo <= maximo)
);
create index grupos_produto_idx on public.grupos_opcoes (produto_id, posicao);

-- O mesmo sabor (ex.: "atum") aparece em vários grupos; a chave é (grupo, opção).
create table public.opcoes (
  grupo_id   text not null references public.grupos_opcoes (id) on delete cascade,
  id         text not null,
  posicao    integer not null default 0,
  titulo     text not null,
  descricao  text not null default '',
  preco      numeric(10,2) not null default 0 check (preco >= 0),
  esgotado   boolean not null default false,
  imagem_id  text,
  primary key (grupo_id, id)
);
create index opcoes_grupo_idx on public.opcoes (grupo_id, posicao);

-- ── Loja, horários, bairros e cupons ───────────────────────────────────────
-- Uma linha só (id = true).
create table public.loja (
  id               boolean primary key default true check (id),
  nome             text not null,
  tagline          text not null default '',
  endereco         text not null default '',
  telefone         text not null default '',
  whatsapp         text not null default '',
  instagram        text not null default '',
  logo_id          text,
  atende_salao     boolean not null default true,
  atende_retirada  boolean not null default true,
  atende_delivery  boolean not null default true,
  cidades          text not null default '',
  pedido_minimo    numeric(10,2) not null default 0 check (pedido_minimo >= 0),
  taxa_servico     numeric(10,2) not null default 0 check (taxa_servico >= 0),
  entrega_min      integer not null default 30,
  entrega_max      integer not null default 60,
  retirada_min     integer not null default 0,
  retirada_max     integer not null default 30,
  fuso             text not null default 'America/Sao_Paulo'
);

-- Faixas de funcionamento por dia (0 = domingo). Fim menor que início = passa da meia-noite.
create table public.horarios (
  dia      smallint not null check (dia between 0 and 6),
  posicao  integer not null default 0,
  inicio   text not null check (inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  fim      text not null check (fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  primary key (dia, posicao)
);

create table public.bairros (
  id       text primary key,
  posicao  integer not null default 0,
  cidade   text not null default '',
  nome     text not null,
  taxa     numeric(10,2) not null default 0 check (taxa >= 0),
  ativo    boolean not null default true
);

create table public.cupons (
  codigo   text primary key check (codigo = upper(codigo)),
  posicao  integer not null default 0,
  tipo     text not null check (tipo in ('percentual', 'valor', 'frete')),
  valor    numeric(10,2) not null default 0 check (valor >= 0),
  rotulo   text not null default '',
  ativo    boolean not null default true
);

-- ── Segurança (RLS) ─────────────────────────────────────────────────────────
alter table public.admins        enable row level security;
alter table public.categorias    enable row level security;
alter table public.produtos      enable row level security;
alter table public.grupos_opcoes enable row level security;
alter table public.opcoes        enable row level security;
alter table public.loja          enable row level security;
alter table public.horarios      enable row level security;
alter table public.bairros       enable row level security;
alter table public.cupons        enable row level security;

-- Cada usuário logado vê só se ele mesmo é admin. Ninguém se cadastra como admin
-- pelo site: a linha é inserida uma vez, pelo painel do Supabase.
create policy "admin vê a própria linha" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- Leitura pública + escrita só do admin, igual para todas as tabelas do cardápio.
do $$
declare t text;
begin
  foreach t in array array['categorias','produtos','grupos_opcoes','opcoes','loja','horarios','bairros','cupons'] loop
    execute format('create policy "leitura pública" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "admin insere" on public.%I for insert to authenticated with check ((select public.is_admin()))', t);
    execute format('create policy "admin altera" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('create policy "admin apaga" on public.%I for delete to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;

-- Acesso pela API (Data API): leitura para todos, escrita para logados (a RLS filtra quem é admin).
grant select on public.categorias, public.produtos, public.grupos_opcoes, public.opcoes,
                public.loja, public.horarios, public.bairros, public.cupons to anon, authenticated;
grant insert, update, delete on public.categorias, public.produtos, public.grupos_opcoes, public.opcoes,
                public.loja, public.horarios, public.bairros, public.cupons to authenticated;
grant select on public.admins to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
