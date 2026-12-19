-- =====================================================================================================================
-- pgTAP das migrations da Fase 1 (20261203200001 a 20261203200005), além dos 103 testes do contrato
-- (docs/arquitetura/ddl-alvo-testes.sql). Roda depois das migrations e ANTES da carga; termina em ROLLBACK.
-- Só em Postgres local descartável (scripts/banco-local/rodar-etapa4.sh). Nunca no Supabase.
-- Usuários fictícios: ...e1 dono da TESTE-L1 · ...e2 atendente da TESTE-L1 · ...e3 dono da TESTE-L2 · ...e4 dono desligado
-- =====================================================================================================================
begin;
create extension if not exists pgtap;
select plan(57);

-- ---------------------------------------------------------------------------------------------------------------------
-- A. Dono da vw_bairros_web: atributos acertados (o roteiro cria a role ANTES, com LOGIN, BYPASSRLS, CREATEDB e CREATE
--    em public, para provar que a migration corrige uma role que já existia)
-- ---------------------------------------------------------------------------------------------------------------------
select is((select rolcanlogin   from pg_roles where rolname = 'vw_bairros_web_dono'), false, 'dono da view: NOLOGIN');
select is((select rolsuper      from pg_roles where rolname = 'vw_bairros_web_dono'), false, 'dono da view: NOSUPERUSER');
select is((select rolbypassrls  from pg_roles where rolname = 'vw_bairros_web_dono'), false, 'dono da view: NOBYPASSRLS');
select is((select rolcreatedb   from pg_roles where rolname = 'vw_bairros_web_dono'), false, 'dono da view: NOCREATEDB');
select is((select rolcreaterole from pg_roles where rolname = 'vw_bairros_web_dono'), false, 'dono da view: NOCREATEROLE');
select is((select rolpassword is null from pg_authid where rolname = 'vw_bairros_web_dono'), true, 'dono da view: sem senha');
select ok(not has_schema_privilege('vw_bairros_web_dono', 'public', 'CREATE'), 'dono da view: sem CREATE em public');
select is((select count(*)::int from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname = 'vw_bairros_web_dono'), 0,
          'dono da view: não é membro de nenhuma role');
select is((select count(*)::int from pg_auth_members m join pg_roles r on r.oid = m.roleid where r.rolname = 'vw_bairros_web_dono'), 0,
          'ninguém ficou membro do dono da view (a migration tirou o current_user)');
select is((select pg_get_userbyid(relowner)::text from pg_class where oid = 'public.vw_bairros_web'::regclass), 'vw_bairros_web_dono',
          'vw_bairros_web pertence à vw_bairros_web_dono');
select ok(not has_column_privilege('vw_bairros_web_dono', 'catalogo.bairros', 'repasse_entregador', 'SELECT'), 'dono da view não lê repasse_entregador');
select ok(not has_column_privilege('vw_bairros_web_dono', 'catalogo.bairros', 'custo_logistico', 'SELECT'), 'dono da view não lê custo_logistico');

-- ---------------------------------------------------------------------------------------------------------------------
-- B. Esquema catalogo: RLS em tudo, visitante sem nada, razão de estoque só de acréscimo
-- ---------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from pg_class c where c.relnamespace = 'catalogo'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), 0,
          'toda tabela do catalogo tem RLS ligada');
select is((select count(*)::int from pg_class c where c.relnamespace = 'catalogo'::regnamespace and c.relkind = 'r'), 28,
          'catalogo tem 28 tabelas (15 do contrato + 9 complementares + 4 da Etapa B)');
select ok(not has_schema_privilege('anon', 'catalogo', 'USAGE'), 'anon sem USAGE em catalogo');
select is((select count(*)::int from pg_class c where c.relnamespace = 'catalogo'::regnamespace and c.relkind in ('r', 'v')
            and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT')
              or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'))), 0,
          'anon sem privilégio em tabela ou view do catalogo');
select is((select count(*)::int from pg_policies where schemaname = 'catalogo' and (qual = 'true' or with_check = 'true')), 0,
          'nenhuma política using(true) no catalogo');
select ok(not has_table_privilege('authenticated', 'catalogo.mapeamento_legado', 'SELECT'), 'authenticated não lê mapeamento_legado');
select ok(has_table_privilege('service_role', 'catalogo.movimentos_estoque', 'INSERT'), 'service_role acrescenta movimento');
select ok(not has_table_privilege('service_role', 'catalogo.movimentos_estoque', 'UPDATE'), 'service_role não altera movimento');
select ok(not has_table_privilege('service_role', 'catalogo.movimentos_estoque', 'DELETE'), 'service_role não apaga movimento');
select ok(not has_table_privilege('service_role', 'catalogo.movimentos_estoque', 'TRUNCATE'), 'service_role não trunca o razão');
select ok(not has_table_privilege('authenticated', 'catalogo.movimentos_estoque', 'INSERT'), 'navegador não grava movimento');
select hasnt_column('catalogo', 'insumos', 'estoque_atual', 'insumos sem coluna de saldo (estoque só por movimento)');
select has_view('catalogo', 'vw_saldo_estoque', 'saldo = soma dos movimentos (view)');

-- ---------------------------------------------------------------------------------------------------------------------
-- C. public de hoje: intacto para o site, com loja_id acrescentado (ARQ-02)
-- ---------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from pg_policies where schemaname = 'public'), 34, 'public com as 34 políticas (33 + 1 da SEG-02)');
select is((select count(*)::int from information_schema.columns
            where table_schema = 'public' and column_name = 'loja_id' and is_nullable = 'YES'
              and table_name in ('loja', 'horarios', 'categorias', 'produtos', 'grupos_opcoes', 'opcoes', 'bairros', 'cupons')), 8,
          'loja_id anulável nas 8 tabelas do cardápio');
-- Colunas que o site seleciona (src/lib/cardapioSupabase.ts, CONSULTAS): todas continuam lá.
select is((select count(*)::int from (values
  ('categorias','id'),('categorias','ordem'),('categorias','posicao'),('categorias','titulo'),('categorias','blurb'),
  ('produtos','id'),('produtos','posicao'),('produtos','titulo'),('produtos','descricao'),('produtos','preco_base'),('produtos','preco_a_partir'),
  ('produtos','arte'),('produtos','imagem_id'),('produtos','imagem_id_nova'),('produtos','sem_fundo'),('produtos','esgotado'),('produtos','tag'),
  ('grupos_opcoes','id'),('grupos_opcoes','posicao'),('grupos_opcoes','titulo'),('grupos_opcoes','minimo'),('grupos_opcoes','maximo'),
  ('grupos_opcoes','modelo_preco'),('grupos_opcoes','fracionado'),
  ('opcoes','id'),('opcoes','posicao'),('opcoes','titulo'),('opcoes','descricao'),('opcoes','preco'),('opcoes','esgotado'),('opcoes','imagem_id'),
  ('opcoes','imagem_id_nova'),('opcoes','sem_fundo'),
  ('loja','nome'),('loja','tagline'),('loja','endereco'),('loja','telefone'),('loja','whatsapp'),('loja','instagram'),('loja','logo_id'),
  ('loja','atende_salao'),('loja','atende_retirada'),('loja','atende_delivery'),('loja','cidades'),('loja','pedido_minimo'),('loja','taxa_servico'),
  ('loja','entrega_min'),('loja','entrega_max'),('loja','retirada_min'),('loja','retirada_max'),('loja','fuso'),
  ('horarios','dia'),('horarios','posicao'),('horarios','inicio'),('horarios','fim'),
  ('bairros','id'),('bairros','posicao'),('bairros','cidade'),('bairros','nome'),('bairros','taxa'),('bairros','ativo'),
  ('cupons','codigo'),('cupons','posicao'),('cupons','tipo'),('cupons','valor'),('cupons','rotulo'),('cupons','ativo')) v(t, c)
  where has_column_privilege('anon', format('public.%I', v.t), v.c, 'SELECT')), 67,
  'anon continua lendo as 67 colunas que o site seleciona');

-- ---------------------------------------------------------------------------------------------------------------------
-- D. salvar_loja multi-loja
-- ---------------------------------------------------------------------------------------------------------------------
select hasnt_function('public', 'salvar_loja', array['jsonb', 'jsonb'], 'a salvar_loja de loja única não existe');
select has_function('public', 'salvar_loja', array['uuid', 'jsonb', 'jsonb'], 'salvar_loja(p_loja_id, dados, faixas) existe');
select ok(not has_function_privilege('anon', 'public.salvar_loja(uuid, jsonb, jsonb)', 'EXECUTE'), 'anon não executa a salvar_loja');
select ok(has_function_privilege('authenticated', 'public.salvar_loja(uuid, jsonb, jsonb)', 'EXECUTE'), 'authenticated executa (o papel decide)');

insert into catalogo.lojas (id, codigo, nome) values
  ('00000000-0000-0000-0000-0000000000f1', 'TESTE-L1', 'Loja de teste 1'),
  ('00000000-0000-0000-0000-0000000000f2', 'TESTE-L2', 'Loja de teste 2');
insert into catalogo.membros_loja (loja_id, user_id, papel, ativo) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'dono', true),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', 'atendente', true),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000e3', 'dono', true),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e4', 'dono', false);
update public.loja set loja_id = '00000000-0000-0000-0000-0000000000f1';
update public.horarios set loja_id = '00000000-0000-0000-0000-0000000000f1';
-- Uma faixa de OUTRA loja, que a gravação da L1 não pode apagar.
insert into public.horarios (loja_id, dia, posicao, inicio, fim) values ('00000000-0000-0000-0000-0000000000f2', 3, 99, '10:00', '11:00');

create temp table t_entrada as select
  '{"nome":"Loja Teste","tagline":"t","endereco":"e","telefone":"1","whatsapp":"2","instagram":"i","logo_id":null,
    "atende_salao":true,"atende_retirada":true,"atende_delivery":false,"cidades":"c","pedido_minimo":20,"taxa_servico":1.5,
    "entrega_min":30,"entrega_max":50,"retirada_min":10,"retirada_max":20,"fuso":"America/Sao_Paulo"}'::jsonb as dados,
  '[{"dia":1,"posicao":0,"inicio":"18:00","fim":"23:00"},{"dia":2,"posicao":0,"inicio":"18:00","fim":"23:30"}]'::jsonb as faixas;
grant select on t_entrada to authenticated, anon;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados, faixas) from t_entrada$$, '42501', null,
                 'atendente não salva a loja');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}';
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados, faixas) from t_entrada$$, '42501', null,
                 'dono de outra loja não salva esta loja');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e4","role":"authenticated"}';
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados, faixas) from t_entrada$$, '42501', null,
                 'dono desligado (ativo = false) não salva');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}';
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f2', dados, faixas) from t_entrada$$, 'P0002', null,
                 'loja sem linha em public.loja: erro claro, nada gravado');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', '[]'::jsonb, faixas) from t_entrada$$, '22023', null,
                 'dados que não são objeto: recusado');
-- Campos obrigatórios: erro claro (22023), nunca nulo gravado nem queda no NOT NULL/CHECK da tabela
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados - 'atende_salao', faixas) from t_entrada$$,
                 '22023', 'campo inválido: atende_salao (precisa ser true ou false)', 'booleano faltando: recusado com o nome do campo');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', jsonb_set(dados, '{atende_delivery}', '"sim"'), faixas) from t_entrada$$,
                 '22023', 'campo inválido: atende_delivery (precisa ser true ou false)', 'booleano como texto: recusado');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', jsonb_set(dados, '{pedido_minimo}', '"20"'), faixas) from t_entrada$$,
                 '22023', 'campo inválido: pedido_minimo (precisa ser número maior ou igual a zero)', 'número como texto: recusado');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', jsonb_set(dados, '{taxa_servico}', '-1'), faixas) from t_entrada$$,
                 '22023', 'campo inválido: taxa_servico (precisa ser número maior ou igual a zero)', 'número negativo: recusado');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados - 'taxa_servico', faixas) from t_entrada$$,
                 '22023', 'campo inválido: taxa_servico (precisa ser número maior ou igual a zero)', 'número faltando: recusado');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', jsonb_set(dados, '{entrega_min}', '1.5'), faixas) from t_entrada$$,
                 '22023', 'campo inválido: entrega_min (precisa ser minutos, inteiro de 0 a 9999)', 'minutos com fração: recusado');
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados - 'retirada_max', faixas) from t_entrada$$,
                 '22023', 'campo inválido: retirada_max (precisa ser minutos, inteiro de 0 a 9999)', 'minutos faltando: recusado');
reset role;
select isnt((select nome from public.loja), 'Loja Teste', 'as tentativas recusadas não gravaram nada');
set local role authenticated;
select lives_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados, faixas) from t_entrada$$,
                'dono ativo da loja salva');
reset role;
select is((select nome from public.loja), 'Loja Teste', 'a loja foi gravada');
select is((select count(*)::int from public.horarios where loja_id = '00000000-0000-0000-0000-0000000000f1'), 2,
          'os horários da loja foram trocados pelos 2 enviados');
select is((select count(*)::int from public.horarios where loja_id = '00000000-0000-0000-0000-0000000000f2'), 1,
          'a faixa da outra loja continua lá');

set local role anon;
select throws_ok($$select public.salvar_loja('00000000-0000-0000-0000-0000000000f1', dados, faixas) from t_entrada$$, '42501', null,
                 'visitante não executa a salvar_loja');
reset role;

-- ---------------------------------------------------------------------------------------------------------------------
-- E. Cotação: só o servidor
-- ---------------------------------------------------------------------------------------------------------------------
select ok(has_function_privilege('service_role', 'public.fn_cotar_pedido(text, text, jsonb, timestamptz)', 'EXECUTE'),
          'service_role executa a cotação');
select ok(not has_function_privilege('authenticated', 'public.fn_cotar_pedido(text, text, jsonb, timestamptz)', 'EXECUTE'),
          'authenticated não executa a cotação');

-- ---------------------------------------------------------------------------------------------------------------------
-- F. Parecer GOV-01 (03/12): a role dona já existe e tem um MEMBRO. Rodar a migration 20261203200003 de novo tem de
--    falhar logo no começo, sem trocar o dono da view, sem tirar o membro sozinha e sem deixar nada pela metade.
--    Para provar o "nada pela metade", a role ganha antes um atributo errado (LOGIN): se a migration chegasse ao
--    ALTER ROLE, ele voltaria a NOLOGIN. (O roteiro, no passo 8b, repete o cenário num banco sem a view.)
-- ---------------------------------------------------------------------------------------------------------------------
create role teste_membro_do_dono nologin;
alter role vw_bairros_web_dono login;
grant vw_bairros_web_dono to teste_membro_do_dono;
\set migracao_view `cat /repo/supabase/migrations/20261203200003_vw_bairros_web.sql`
select throws_like(:'migracao_view', 'vw_bairros_web_dono já existe e tem membro(s): teste_membro_do_dono%',
                   'role preexistente com membro: a migration da view recusa, com o nome do membro no erro');
select is((select pg_get_userbyid(relowner)::text from pg_class where oid = 'public.vw_bairros_web'::regclass), 'vw_bairros_web_dono',
          'depois da recusa, a view continua com o mesmo dono');
select is((select count(*)::int from pg_auth_members m join pg_roles d on d.oid = m.roleid join pg_roles u on u.oid = m.member
            where d.rolname = 'vw_bairros_web_dono' and u.rolname = 'teste_membro_do_dono'), 1,
          'depois da recusa, o membro continua lá (a migration não limpa sozinha)');
select is((select rolcanlogin from pg_roles where rolname = 'vw_bairros_web_dono'), true,
          'nada pela metade: o ALTER ROLE da migration não ficou (a role segue com o LOGIN de antes)');
select is((select count(*)::int from pg_policies where schemaname = 'catalogo' and policyname in ('bairros_view_publica', 'lojas_view_publica')), 2,
          'nada pela metade: as políticas da view não foram duplicadas nem apagadas');

select * from finish();
rollback;
