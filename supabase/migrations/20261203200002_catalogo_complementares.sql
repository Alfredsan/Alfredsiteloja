-- =====================================================================================================================
-- Fase 1 do banco-alvo: tabelas que o contrato executável ainda não criava e que a staging do DeepSeek traz
-- (DIFERENCAS_SCHEMA.md, seção 3): categorias, horarios, ficha_base, combos, combo_itens, receitas_producao,
-- inventario_inicial e mapeamento_legado. Mais o razão de estoque (movimentos_estoque): o saldo só muda por movimento.
-- Só acrescenta, no esquema `catalogo`. O `public` de hoje não muda.
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- Vitrine da loja: categorias e horários (ddl-alvo, seções 3 e 4). Espelham public.categorias e public.horarios,
-- por loja. O site continua lendo o `public` até a fase de troca (expandir/contrair).
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.categorias (
  id      uuid primary key default gen_random_uuid(),
  loja_id uuid not null references catalogo.lojas (id),
  codigo  text not null,
  titulo  text not null,
  blurb   text not null default '',
  ordem   integer not null default 0,
  tipo    text not null check (tipo in ('pizza', 'combo', 'bebida', 'adicional')),
  ativo   boolean not null default true,
  unique (loja_id, codigo),
  unique (loja_id, id)
);

-- 0 = domingo. Fim menor que início = passa da meia-noite (mesma regra de public.horarios).
create table catalogo.horarios (
  loja_id uuid     not null references catalogo.lojas (id),
  dia     smallint not null check (dia between 0 and 6),
  posicao integer  not null default 0,
  inicio  text     not null check (inicio ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  fim     text     not null check (fim ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  primary key (loja_id, dia, posicao)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- Ficha técnica e produção (ddl-alvo, seção 5: nunca públicos)
-- ---------------------------------------------------------------------------------------------------------------------
-- Ficha base: o que toda pizza de um tamanho leva (massa, caixa), além da ficha do sabor.
create table catalogo.ficha_base (
  id               uuid primary key default gen_random_uuid(),
  loja_id          uuid not null references catalogo.lojas (id),
  variacao_id      text not null references catalogo.variacoes (id),
  insumo_id        uuid not null,
  quantidade       numeric(12,6) not null check (quantidade > 0),
  tipo_aplicacao   text,
  status_validacao text,
  vigente_de       date,
  constraint ficha_base_insumo_mesma_loja foreign key (loja_id, insumo_id) references catalogo.insumos (loja_id, id)
);

-- Receita de um insumo produzido na casa (ex.: massa a partir da farinha).
create table catalogo.receitas_producao (
  id                  uuid primary key default gen_random_uuid(),
  loja_id             uuid not null references catalogo.lojas (id),
  insumo_produzido_id uuid not null,
  insumo_id           uuid not null,
  quantidade_por_lote numeric(14,4) not null check (quantidade_por_lote > 0),
  unidade             text not null,
  vigente_de          date,
  check (insumo_produzido_id <> insumo_id),
  constraint receitas_produzido_mesma_loja foreign key (loja_id, insumo_produzido_id) references catalogo.insumos (loja_id, id),
  constraint receitas_insumo_mesma_loja    foreign key (loja_id, insumo_id)           references catalogo.insumos (loja_id, id)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- Combos (ddl-alvo, seção 4). Na cotação, o combo é produto + grupos + opções (preço fechado, migration 4); estas duas
-- tabelas guardam a regra do combo como o DeepSeek a levantou (iFood e ficha). As FKs prendem tudo à mesma loja.
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.combos (
  loja_id        uuid not null references catalogo.lojas (id),
  produto_id     uuid not null,
  max_sabores    integer not null check (max_sabores between 1 and 4),
  permite_bebida boolean not null default false,
  permite_borda  boolean not null default false,
  regra_preco    text not null default 'FECHADO' check (regra_preco = 'FECHADO'),   -- ADR-044, ADR-055 (cofre)
  observacao     text,
  primary key (loja_id, produto_id),
  constraint combos_produto_mesma_loja foreign key (loja_id, produto_id) references catalogo.produtos (loja_id, id)
);

create table catalogo.combo_itens (
  id               uuid primary key default gen_random_uuid(),
  loja_id          uuid not null,
  combo_produto_id uuid not null,
  grupo            text not null,                          -- PIZZA_1, PIZZA_2, BEBIDA, BORDA…
  tipo_componente  text not null check (tipo_componente in ('escolha_sabor', 'escolha_bebida', 'borda_fixa')),
  produto_id       uuid,                                   -- só no componente fixo (borda_fixa)
  variacao_id      text references catalogo.variacoes (id),
  quantidade       numeric(10,4) not null default 1 check (quantidade > 0),
  obrigatorio      boolean not null default true,
  min_escolhas     integer not null default 1 check (min_escolhas >= 0),
  max_escolhas     integer not null default 1 check (max_escolhas >= min_escolhas and max_escolhas >= 1),
  check ((tipo_componente = 'borda_fixa') = (produto_id is not null)),
  constraint combo_itens_combo_mesma_loja   foreign key (loja_id, combo_produto_id) references catalogo.combos (loja_id, produto_id),
  constraint combo_itens_produto_mesma_loja foreign key (loja_id, produto_id)       references catalogo.produtos (loja_id, id)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- Estoque só por movimentação. inventario_inicial é o REGISTRO da contagem; o saldo nasce de um movimento
-- 'INVENTARIO_INICIAL' gerado a partir dela. movimentos_estoque é só de acréscimo: ninguém altera nem apaga linha
-- (nem o servidor: service_role sem UPDATE/DELETE/TRUNCATE). Correção = movimento de AJUSTE.
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.inventario_inicial (
  loja_id        uuid not null,
  insumo_id      uuid not null,
  saldo_contado  numeric(14,4) not null check (saldo_contado >= 0),
  custo_unitario numeric(12,6) check (custo_unitario >= 0),
  data_contagem  date not null,
  observacao     text,
  primary key (loja_id, insumo_id, data_contagem),
  constraint inventario_insumo_mesma_loja foreign key (loja_id, insumo_id) references catalogo.insumos (loja_id, id)
);

create table catalogo.movimentos_estoque (
  id                 uuid primary key default gen_random_uuid(),
  loja_id            uuid not null,
  insumo_id          uuid not null,
  tipo               text not null check (tipo in ('INVENTARIO_INICIAL', 'ENTRADA', 'SAIDA', 'AJUSTE', 'PRODUCAO')),
  quantidade         numeric(14,4) not null check (quantidade <> 0),   -- com sinal: saída e consumo são negativos
  custo_unitario     numeric(12,6),
  ocorrido_em        timestamptz not null default now(),
  origem             text not null,                     -- de onde veio (ex.: 'carga:inventario_inicial')
  chave_idempotencia text not null unique,               -- repetir a mesma origem não gera segundo movimento
  criado_em          timestamptz not null default now(),
  constraint movimentos_insumo_mesma_loja foreign key (loja_id, insumo_id) references catalogo.insumos (loja_id, id)
);
create index movimentos_estoque_insumo_idx on catalogo.movimentos_estoque (loja_id, insumo_id);

create view catalogo.vw_saldo_estoque
with (security_invoker = true)
as
select m.loja_id, m.insumo_id, sum(m.quantidade) as saldo
  from catalogo.movimentos_estoque m
 group by m.loja_id, m.insumo_id;

-- ---------------------------------------------------------------------------------------------------------------------
-- De-para dos códigos antigos (planilhas, iFood, app) para os códigos canônicos (ddl-alvo, seção 3). Só o servidor lê.
-- ---------------------------------------------------------------------------------------------------------------------
create table catalogo.mapeamento_legado (
  loja_id        uuid not null references catalogo.lojas (id),
  entidade       text not null check (entidade in ('insumo', 'produto', 'combo', 'variacao', 'canal', 'categoria',
                                                   'grupo', 'opcao', 'bairro', 'cupom')),
  sistema_origem text not null,
  codigo_legado  text not null,
  id_canonico    text not null,                            -- código canônico (ex.: 'INS-001', 'PRD-01')
  observacao     text,
  primary key (loja_id, entidade, sistema_origem, codigo_legado)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- GRANT/REVOKE e RLS (mesma regra da migration anterior)
-- ---------------------------------------------------------------------------------------------------------------------
revoke all on catalogo.categorias, catalogo.horarios, catalogo.ficha_base, catalogo.receitas_producao, catalogo.combos,
              catalogo.combo_itens, catalogo.inventario_inicial, catalogo.movimentos_estoque, catalogo.mapeamento_legado,
              catalogo.vw_saldo_estoque
  from public, anon, authenticated;
grant all on catalogo.categorias, catalogo.horarios, catalogo.ficha_base, catalogo.receitas_producao, catalogo.combos,
             catalogo.combo_itens, catalogo.inventario_inicial, catalogo.mapeamento_legado
  to service_role;
-- Razão de estoque: o servidor só lê e acrescenta (o revoke cobre privilégio padrão que o projeto dê a tabela nova).
revoke all on catalogo.movimentos_estoque from service_role;
grant select, insert on catalogo.movimentos_estoque to service_role;
grant select on catalogo.vw_saldo_estoque to service_role;

do $$
declare t text;
begin
  foreach t in array array['categorias', 'horarios', 'ficha_base', 'receitas_producao', 'combos', 'combo_itens',
                           'inventario_inicial', 'movimentos_estoque', 'mapeamento_legado']
  loop
    execute format('alter table catalogo.%I enable row level security', t);
  end loop;

  -- O dono edita pelo painel (mesma política só-dono das outras tabelas).
  foreach t in array array['categorias', 'horarios', 'ficha_base', 'receitas_producao', 'combos', 'combo_itens',
                           'inventario_inicial']
  loop
    execute format('grant select, insert, update, delete on catalogo.%I to authenticated', t);
    execute format($p$create policy %I on catalogo.%I for all to authenticated
                      using (catalogo.fn_papel_na_loja(loja_id) = 'dono')
                      with check (catalogo.fn_papel_na_loja(loja_id) = 'dono')$p$, t || '_so_dono', t);
  end loop;
end $$;

-- Movimentos: o dono LÊ o razão da loja dele; ninguém grava pelo navegador.
grant select on catalogo.movimentos_estoque, catalogo.vw_saldo_estoque to authenticated;
create policy movimentos_estoque_dono_le on catalogo.movimentos_estoque for select to authenticated
  using (catalogo.fn_papel_na_loja(loja_id) = 'dono');
-- mapeamento_legado: sem grant para authenticated (RLS ligada e nenhuma política para ele).
