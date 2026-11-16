-- ARQ-03, PASSO 2 (dados). GERADO por scripts/arq03-passo2.mjs a partir de src/data/cardapio.json.
-- APLICADO em 16/11/2026, com OK do Alfredo ("OK Passo 2 — deploy Ready confirmado"), por execute_sql em uma só chamada (begin ... commit).
-- Resultado: 12 produtos e 240 opções; conferir-banco-arq03 = "banco IGUAL". Mantido como registro; é idempotente (rodar de novo atinge 0 linhas).
-- Escreve só nas colunas novas (imagem_id_nova, sem_fundo); imagem_id não é tocada. Nunca grava '' (o gerador recusa).
-- Casa as linhas pela CHAVE (produtos.id; opcoes: grupo_id + id), nunca por título/nome.
-- Idempotente: só atinge linhas com imagem_id_nova IS NULL; rodar de novo atinge 0 linhas. Tudo numa transação:
-- se uma contagem não bater, levanta exceção e a transação inteira volta atrás.
begin;

-- ANTES (conferência): produtos 12 a atingir, opcoes 240 a atingir.
select
  (select count(*) from public.produtos where imagem_id_nova is not null) as produtos_ja_preenchidos,
  (select count(*) from public.opcoes   where imagem_id_nova is not null) as opcoes_ja_preenchidas,
  (select count(*) from public.produtos) as produtos_total,
  (select count(*) from public.opcoes)   as opcoes_total;

with v(id, nova) as (values
    ('b1', 'coca-cola-350-sem-fundo'),
    ('b2', 'coca-cola-600-sem-fundo'),
    ('b3', 'coca-cola-zero-600-sem-fundo'),
    ('b4', 'coca-cola-1-5-sem-fundo'),
    ('b5', 'coca-cola-zero-1-5-sem-fundo'),
    ('b6', 'guarana-antarctica-1-5-sem-fundo'),
    ('b7', 'guarana-coroa-1-5-sem-fundo'),
    ('b8', 'coca-cola-2-sem-fundo'),
    ('b9', 'coca-cola-zero-2-sem-fundo'),
    ('b10', 'guarana-antarctica-2-sem-fundo'),
    ('b11', 'guarana-coroa-uai-2-sem-fundo'),
    ('b12', 'coca-cola-2-5-sem-fundo')
), r as (
  update public.produtos p set imagem_id_nova = v.nova, sem_fundo = true
  from v where p.id = v.id and p.imagem_id_nova is null
  returning 1
) select count(*) as produtos_atingidos from r;

with v(grupo_id, id, nova) as (
  -- grupos de pizza que têm os mesmos 34 sabores (c1-p1, c2-p1, c2-p2, c3-p1, c3-p2, c3-p3):
    select g.grupo_id, s.id, s.id || '-sem-fundo'
    from (values ('c1-p1'), ('c2-p1'), ('c2-p2'), ('c3-p1'), ('c3-p2'), ('c3-p3')) as g(grupo_id)
    cross join (values
      ('frango-catupiry'),
      ('bauru'),
      ('baiana'),
      ('portuguesa-1'),
      ('baiacatu'),
      ('francheddar'),
      ('calabresa'),
      ('alho'),
      ('marguerita'),
      ('milho-1'),
      ('milho-2'),
      ('mussarela'),
      ('napolitano'),
      ('branca-de-neve'),
      ('bacon'),
      ('frango-mussarela'),
      ('atum'),
      ('americana'),
      ('caipira'),
      ('carijo'),
      ('cinco-queijos'),
      ('caletos'),
      ('palmito'),
      ('portuguesa-2'),
      ('quatro-queijos'),
      ('suprema'),
      ('toscana'),
      ('vegetariana'),
      ('maysa'),
      ('frango-cream-cheese'),
      ('a-moda-chefe-paulista'),
      ('mista'),
      ('peperoni'),
      ('a-moda-da-patroa')
    ) as s(id)
  union all
  -- os demais grupos, linha a linha (36 linhas):
    select * from (values
      ('gp-s', 'frango-catupiry', 'frango-catupiry-sem-fundo'),
      ('gp-s', 'bauru', 'bauru-sem-fundo'),
      ('gp-s', 'baiana', 'baiana-sem-fundo'),
      ('gp-s', 'portuguesa-1', 'portuguesa-1-sem-fundo'),
      ('gp-s', 'baiacatu', 'baiacatu-sem-fundo'),
      ('gp-s', 'francheddar', 'francheddar-sem-fundo'),
      ('gc-s', 'calabresa', 'calabresa-sem-fundo'),
      ('gc-s', 'alho', 'alho-sem-fundo'),
      ('gc-s', 'marguerita', 'marguerita-sem-fundo'),
      ('gc-s', 'milho-1', 'milho-1-sem-fundo'),
      ('gc-s', 'milho-2', 'milho-2-sem-fundo'),
      ('gc-s', 'mussarela', 'mussarela-sem-fundo'),
      ('gc-s', 'napolitano', 'napolitano-sem-fundo'),
      ('gc-s', 'branca-de-neve', 'branca-de-neve-sem-fundo'),
      ('gc-s', 'bacon', 'bacon-sem-fundo'),
      ('gc-s', 'frango-mussarela', 'frango-mussarela-sem-fundo'),
      ('gt-s', 'atum', 'atum-sem-fundo'),
      ('gt-s', 'americana', 'americana-sem-fundo'),
      ('gt-s', 'caipira', 'caipira-sem-fundo'),
      ('gt-s', 'carijo', 'carijo-sem-fundo'),
      ('gt-s', 'cinco-queijos', 'cinco-queijos-sem-fundo'),
      ('gt-s', 'caletos', 'caletos-sem-fundo'),
      ('gt-s', 'palmito', 'palmito-sem-fundo'),
      ('gt-s', 'portuguesa-2', 'portuguesa-2-sem-fundo'),
      ('gt-s', 'quatro-queijos', 'quatro-queijos-sem-fundo'),
      ('gt-s', 'suprema', 'suprema-sem-fundo'),
      ('gt-s', 'toscana', 'toscana-sem-fundo'),
      ('gt-s', 'vegetariana', 'vegetariana-sem-fundo'),
      ('gt-s', 'maysa', 'maysa-sem-fundo'),
      ('gt-s', 'frango-cream-cheese', 'frango-cream-cheese-sem-fundo'),
      ('ge-s', 'a-moda-chefe-paulista', 'a-moda-chefe-paulista-sem-fundo'),
      ('ge-s', 'mista', 'mista-sem-fundo'),
      ('ge-s', 'peperoni', 'peperoni-sem-fundo'),
      ('ge-s', 'a-moda-da-patroa', 'a-moda-da-patroa-sem-fundo'),
      ('gd-s', 'romeu-e-julieta', 'romeu-e-julieta-sem-fundo'),
      ('gd-s', 'brigadeiro', 'brigadeiro-sem-fundo')
    ) as e(grupo_id, id, nova)
), r as (
  update public.opcoes o set imagem_id_nova = v.nova, sem_fundo = true
  from v where o.grupo_id = v.grupo_id and o.id = v.id and o.imagem_id_nova is null
  returning 1
) select count(*) as opcoes_atingidas from r;

-- DEPOIS (conferência dura: o estado final precisa ser exatamente 12 e 240, sem '' e sem sem_fundo falso).
do $$
declare p int; o int; vazios int;
begin
  select count(*) into p from public.produtos where imagem_id_nova is not null and sem_fundo is true;
  select count(*) into o from public.opcoes   where imagem_id_nova is not null and sem_fundo is true;
  select (select count(*) from public.produtos where btrim(imagem_id_nova) = '')
       + (select count(*) from public.opcoes   where btrim(imagem_id_nova) = '') into vazios;
  if p <> 12 or o <> 240 or vazios <> 0 then
    raise exception 'ARQ-03 passo 2: contagem inesperada (produtos %, opcoes %, vazios %)', p, o, vazios;
  end if;
end $$;

select
  (select count(*) from public.produtos where imagem_id_nova is not null and sem_fundo is true) as produtos_depois,
  (select count(*) from public.opcoes   where imagem_id_nova is not null and sem_fundo is true) as opcoes_depois,
  (select count(*) from public.produtos) as produtos_total,
  (select count(*) from public.opcoes)   as opcoes_total;

commit;

-- REVERSÃO (não executar sem OK). Antes do passo 2 as 4 colunas novas estavam 100% vazias (0 preenchidas em produtos e em opcoes,
-- conferido em 16/11), então voltar a esse estado é limpar as duas colunas nas linhas preenchidas. Só vale enquanto nenhum outro
-- escritor (ex.: o painel do dono, P5) usar essas colunas; depois disso, a reversão precisa de uma lista explícita.
-- begin;
-- update public.produtos set imagem_id_nova = null, sem_fundo = null where imagem_id_nova is not null or sem_fundo is not null;
-- update public.opcoes   set imagem_id_nova = null, sem_fundo = null where imagem_id_nova is not null or sem_fundo is not null;
-- commit;
