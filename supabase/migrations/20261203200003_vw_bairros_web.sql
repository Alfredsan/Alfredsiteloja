-- =====================================================================================================================
-- View pública dos bairros (ddl-alvo, seções 4 e 7; contrato, seção 7; ADR-054 do cofre com a emenda 1 de 03/12).
--
-- Escopo (decisão do Alfredo, 03/12): bairros ATIVOS de TODAS as lojas ATIVAS, com loja_id; o site filtra a loja dele.
-- Vizinho cujo polo está inativo sai (não há taxa para mostrar). O polo é sempre da mesma loja (FK composta).
--
-- Dono da view: role dedicada vw_bairros_web_dono. security_invoker = false: a view roda com o privilégio dela, e o
-- visitante não tem acesso ao esquema `catalogo`. A role só lê as colunas que a view usa e, sem BYPASSRLS, passa
-- pela RLS das tabelas-base (só linhas ativas). Nunca lê repasse_entregador nem custo_logistico.
--
-- Decisão do Alfredo (03/12, parecer GOV-01 r3): se a role JÁ EXISTIR, esta migration acerta os atributos dela
-- (NOLOGIN, NOSUPERUSER, NOBYPASSRLS, sem CREATE em public) e FALHA se não conseguir, antes de entregar a view a ela.
-- Parecer GOV-01 (03/12): se a role já existir com algum MEMBRO, a migration recusa antes de mexer em qualquer coisa.
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

do $$
declare
  r pg_roles%rowtype;
begin
  if not exists (select 1 from pg_roles where rolname = 'vw_bairros_web_dono') then
    create role vw_bairros_web_dono nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication;
  else
    -- Já existe e alguém é MEMBRO dela (pg_auth_members.roleid = a role): esse membro poderia virar a dona da view
    -- (SET ROLE) ou herdar os grants que esta migration dá a ela. Parecer GOV-01 de 03/12, decisão do Alfredo: recusa
    -- ANTES de mexer em qualquer coisa e NÃO tira o membro sozinha (quem decide é uma pessoa).
    -- Obs.: no Supabase (PG 16+), quem CRIA a role sem ser superusuário (o postgres) vira membro dela automaticamente,
    -- com ADMIN e sem INHERIT/SET. Isso acontece no ramo do CREATE acima, não é "preexistente" e não passa por aqui;
    -- mas, se a migration rodar de novo com a role já criada, esse vínculo é preexistente e também recusa.
    if exists (select 1 from pg_auth_members m join pg_roles d on d.oid = m.roleid where d.rolname = 'vw_bairros_web_dono') then
      raise exception 'vw_bairros_web_dono já existe e tem membro(s): %. A migration não remove membros sozinha: confira quem são, tire com REVOKE vw_bairros_web_dono FROM <role> e rode de novo',
        (select string_agg(format('%s (admin=%s, inherit=%s, set=%s)', u.rolname, m.admin_option, m.inherit_option, m.set_option), ', ' order by u.rolname)
           from pg_auth_members m join pg_roles d on d.oid = m.roleid join pg_roles u on u.oid = m.member
          where d.rolname = 'vw_bairros_web_dono');
    end if;
    -- Força os atributos. Sem permissão para isso, o ALTER dá erro e a migration inteira volta atrás.
    alter role vw_bairros_web_dono nologin noinherit nosuperuser nobypassrls nocreatedb nocreaterole noreplication
      password null connection limit -1;
  end if;

  revoke create on schema public from vw_bairros_web_dono;

  -- Confere, em vez de confiar no ALTER.
  select * into r from pg_roles where rolname = 'vw_bairros_web_dono';
  if r.rolcanlogin or r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolinherit then
    raise exception 'vw_bairros_web_dono ficou com atributo proibido (login=%, super=%, bypassrls=%, createdb=%, createrole=%, replication=%, inherit=%)',
      r.rolcanlogin, r.rolsuper, r.rolbypassrls, r.rolcreatedb, r.rolcreaterole, r.rolreplication, r.rolinherit;
  end if;
  if has_schema_privilege('vw_bairros_web_dono', 'public', 'CREATE') then
    raise exception 'vw_bairros_web_dono ainda pode criar no esquema public';
  end if;
  -- Membro de outra role herdaria privilégios dela (mesmo com NOINHERIT, poderia SET ROLE). Não corrige sozinha: falha.
  if exists (select 1 from pg_auth_members where member = r.oid) then
    raise exception 'vw_bairros_web_dono é membro de outra role: %',
      (select string_agg(g.rolname, ', ') from pg_auth_members m join pg_roles g on g.oid = m.roleid where m.member = r.oid);
  end if;
end $$;

grant usage on schema catalogo to vw_bairros_web_dono;
grant select (id, loja_id, nome, cidade, polo_id, taxa, ativo) on catalogo.bairros to vw_bairros_web_dono;
grant select (id, ativo) on catalogo.lojas to vw_bairros_web_dono;
create policy bairros_view_publica on catalogo.bairros for select to vw_bairros_web_dono using (ativo);
create policy lojas_view_publica   on catalogo.lojas   for select to vw_bairros_web_dono using (ativo);

-- security_barrier = true: evita que o otimizador reordene predicados e rode uma função (do filtro de quem consulta)
-- sobre linhas que a view descartaria. Não é controle de acesso.
-- O linter do Supabase avisa "security definer view": esperado e registrado (ddl-alvo.md, seção 7).
create view public.vw_bairros_web
with (security_invoker = false, security_barrier = true)
as
select b.loja_id,
       b.nome,
       b.cidade,
       coalesce(p.taxa, b.taxa) as taxa,                     -- taxa do polo (o vizinho herda)
       b.ativo
  from catalogo.bairros b
  join catalogo.lojas l on l.id = b.loja_id and l.ativo
  left join catalogo.bairros p on p.loja_id = b.loja_id and p.id = b.polo_id and p.ativo
 where b.ativo
   and (b.polo_id is null or p.id is not null);

-- Privilégios: só leitura. Dados ANTES da troca de dono, enquanto quem roda a migration ainda é o dono (no Supabase o
-- postgres não é superusuário e, depois da troca, já não poderia mexer). A troca de dono mantém estes grants.
-- O revoke cobre o privilégio padrão que o projeto dá a objeto novo no public.
revoke all on public.vw_bairros_web from public, anon, authenticated, service_role;
grant select on public.vw_bairros_web to anon, authenticated, service_role;

-- Troca de dono: o Postgres exige que o novo dono possa criar no esquema da view. O CREATE em public é dado só para a
-- troca e tirado logo depois. Quem roda a migration precisa poder virar membro da role (no Supabase, o postgres a criou).
grant vw_bairros_web_dono to current_user;
grant create on schema public to vw_bairros_web_dono;
alter view public.vw_bairros_web owner to vw_bairros_web_dono;
revoke create on schema public from vw_bairros_web_dono;
revoke vw_bairros_web_dono from current_user;

do $$
begin
  if (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = 'public.vw_bairros_web'::regclass) <> 'vw_bairros_web_dono' then
    raise exception 'a vw_bairros_web não ficou com o dono vw_bairros_web_dono';
  end if;
  if has_schema_privilege('vw_bairros_web_dono', 'public', 'CREATE') then
    raise exception 'o CREATE temporário em public não foi tirado da vw_bairros_web_dono';
  end if;
end $$;
