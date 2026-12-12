-- =====================================================================================================================
-- ARQ-07, fatia A (11/12): limitador de cotações (docs/arquitetura/arq-07-integracao-app.md, seções 3.1, 3.1.1 e 3.1.3;
-- D7, D9 e D10). Migration própria, separada da cotação: a fn_cotar_pedido_web continua STABLE e só de leitura; a
-- escrita do contador fica aqui, com outra dona e outra permissão.
--
-- Cria:
--   - schema `limites` (dono: quem roda a migration, como os outros schemas), fora dos schemas expostos pela API;
--   - tabela limites.cotacao_janela (chave bytea = HMAC-SHA-256 de 32 bytes, com o prefixo do tipo de balde DENTRO do
--     HMAC, feito na rota; janela = início do minuto; n = contagem). Dona limites_dono. RLS ligada E FORÇADA. Só a
--     fn_limite_cotacao_dono tem privilégio (SELECT, INSERT, DELETE e UPDATE só na coluna n) e políticas;
--   - limites.janela_atual(): a ÚNICA fonte da janela (D10). STABLE, sem SECURITY DEFINER, search_path = pg_catalog,
--     pg_temp, corpo date_trunc('minute', now()). Dona limites_dono, EXECUTE só para a fn_limite_cotacao_dono. Os testes
--     do banco local trocam o corpo por um relógio controlado; na homologação e na produção, o md5(prosrc) é conferido;
--   - public.fn_limite_cotacao(p_chave bytea, p_tipo text) returns jsonb: SECURITY DEFINER, VOLATILE, dona
--     fn_limite_cotacao_dono, search_path = pg_catalog, limites, pg_temp (como na seção 3.1; todo nome qualificado mesmo assim), statement_timeout 300ms,
--     lock_timeout 50ms. Limites como constantes versionadas (D9): sessao 30, ip 30, sem_sessao 10, global 300 por minuto.
--     Uma instrução para contar (insert ... on conflict do update ... returning n) e a limpeza de no máximo 50 janelas com
--     mais de 10 minutos (for update skip locked). EXECUTE só para a service_role.
-- Duas roles separadas (limites_dono e fn_limite_cotacao_dono): se a dona da tabela fosse a role da função, ela teria
-- os privilégios implícitos de dona (TRUNCATE, ALTER, DROP). Com o FORCE, nem a dona passa por cima da RLS.
-- NÃO aplicar no Supabase sem o OK do Alfredo e sem a auditoria do ChatGPT (GOV-01).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Roles donas (padrão ADR-060)
-- ---------------------------------------------------------------------------------------------------------------------
do $$
declare
  v_nome text;
  r pg_roles%rowtype;
begin
  foreach v_nome in array array['limites_dono', 'fn_limite_cotacao_dono'] loop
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
-- 2. Schema não exposto
-- ---------------------------------------------------------------------------------------------------------------------
create schema limites;
revoke all on schema limites from public, anon, authenticated, service_role;
grant usage on schema limites to fn_limite_cotacao_dono;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. A janela (D10): a única fonte do minuto
-- ---------------------------------------------------------------------------------------------------------------------
create function limites.janela_atual()
returns timestamptz
language sql
stable
set search_path = pg_catalog, pg_temp
as $$ select date_trunc('minute', now()) $$;

revoke all on function limites.janela_atual() from public, anon, authenticated, service_role;
grant execute on function limites.janela_atual() to fn_limite_cotacao_dono;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. A tabela
-- ---------------------------------------------------------------------------------------------------------------------
create table limites.cotacao_janela (
  chave  bytea       not null constraint cotacao_janela_chave_hmac check (octet_length(chave) = 32),
  janela timestamptz not null,
  n      integer     not null constraint cotacao_janela_n_positivo check (n >= 1),
  primary key (chave, janela)
);
create index cotacao_janela_janela_idx on limites.cotacao_janela (janela);

alter table limites.cotacao_janela enable row level security;
alter table limites.cotacao_janela force row level security;

-- Depois de criar, na mesma transação: neutraliza privilégio padrão (pg_default_acl) do projeto para objeto novo.
revoke all on table limites.cotacao_janela from public, anon, authenticated, service_role;
grant select, insert, delete on table limites.cotacao_janela to fn_limite_cotacao_dono;
grant update (n) on table limites.cotacao_janela to fn_limite_cotacao_dono;

create policy lim_ler on limites.cotacao_janela for select to fn_limite_cotacao_dono
  using (true);
create policy lim_inserir on limites.cotacao_janela for insert to fn_limite_cotacao_dono
  with check (n = 1 and janela = limites.janela_atual());
-- O USING inclui as janelas velhas porque o SELECT ... FOR UPDATE da limpeza aplica a política de UPDATE. Não abre
-- escrita nelas: o WITH CHECK exige o minuto atual, e o privilégio de coluna só deixa mudar n.
create policy lim_contar on limites.cotacao_janela for update to fn_limite_cotacao_dono
  using (janela = limites.janela_atual() or janela < limites.janela_atual() - interval '10 minutes')
  with check (janela = limites.janela_atual() and n >= 1);
create policy lim_limpar on limites.cotacao_janela for delete to fn_limite_cotacao_dono
  using (janela < limites.janela_atual() - interval '10 minutes');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. A função
-- ---------------------------------------------------------------------------------------------------------------------
create function public.fn_limite_cotacao(p_chave bytea, p_tipo text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, limites, pg_temp
set statement_timeout = '300ms'
set lock_timeout = '50ms'
as $$
declare
  v_limite int;
  v_janela timestamptz;
  v_n      int;
begin
  -- D9: constantes versionadas, só aqui. Mudar um valor é migration nova.
  v_limite := case p_tipo
                when 'sessao'     then 30
                when 'ip'         then 30
                when 'sem_sessao' then 10
                when 'global'     then 300
              end;
  if v_limite is null then
    raise exception using errcode = 'P0001', message = 'fn_limite_cotacao: p_tipo fora da lista';
  end if;
  if p_chave is null or octet_length(p_chave) <> 32 then
    raise exception using errcode = 'P0001', message = 'fn_limite_cotacao: p_chave fora do formato (HMAC-SHA-256 de 32 bytes)';
  end if;

  v_janela := limites.janela_atual();

  insert into limites.cotacao_janela as t (chave, janela, n)
  values (p_chave, v_janela, 1)
  on conflict (chave, janela) do update set n = t.n + 1
  returning t.n into v_n;

  delete from limites.cotacao_janela
   where ctid in (select j.ctid
                    from limites.cotacao_janela j
                   where j.janela < limites.janela_atual() - interval '10 minutes'
                   limit 50
                     for update skip locked);

  return jsonb_build_object('permitido', v_n <= v_limite, 'n', v_n, 'reinicia_em', v_janela + interval '1 minute');
end
$$;

revoke all on function public.fn_limite_cotacao(bytea, text) from public, anon, authenticated;
grant execute on function public.fn_limite_cotacao(bytea, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. Troca de dono: CREATE só durante a troca (o Postgres exige que a nova dona possa criar no schema do objeto)
-- ---------------------------------------------------------------------------------------------------------------------
grant limites_dono, fn_limite_cotacao_dono to current_user;
grant create on schema limites to limites_dono;
alter table limites.cotacao_janela owner to limites_dono;
alter function limites.janela_atual() owner to limites_dono;
revoke create on schema limites from limites_dono;
grant create on schema public to fn_limite_cotacao_dono;
alter function public.fn_limite_cotacao(bytea, text) owner to fn_limite_cotacao_dono;
revoke create on schema public from fn_limite_cotacao_dono;
revoke limites_dono, fn_limite_cotacao_dono from current_user;

do $$
declare v_nome text; v_esquema text;
begin
  if (select pg_get_userbyid(c.relowner) from pg_class c where c.oid = 'limites.cotacao_janela'::regclass) <> 'limites_dono' then
    raise exception 'limites.cotacao_janela não ficou com a dona limites_dono';
  end if;
  if (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'limites.janela_atual()'::regprocedure) <> 'limites_dono' then
    raise exception 'limites.janela_atual não ficou com a dona limites_dono';
  end if;
  if (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.fn_limite_cotacao(bytea, text)'::regprocedure)
     <> 'fn_limite_cotacao_dono' then
    raise exception 'a fn_limite_cotacao não ficou com a dona fn_limite_cotacao_dono';
  end if;
  foreach v_nome in array array['limites_dono', 'fn_limite_cotacao_dono'] loop
    -- O schema temporário da PRÓPRIA sessão aceita CREATE de quem tem TEMP no banco (regra do Postgres): fica fora.
    for v_esquema in select nspname from pg_namespace where nspname !~ '^pg_(toast_)?temp_' loop
      if has_schema_privilege(v_nome, v_esquema, 'CREATE') then
        raise exception '% ficou com CREATE no schema %', v_nome, v_esquema;
      end if;
    end loop;
  end loop;
end $$;
