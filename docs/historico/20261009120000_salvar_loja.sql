-- NÃO APLICAR. Arquivo histórico, tirado de supabase/migrations em 03/12/2026 (decisão do Alfredo), para nenhum
-- `supabase db push` aplicá-lo. O ADR 001 multi-loja (docs/adr/001-multi-loja.md, 16/10) decidiu que esta salvar_loja
-- de loja única não será aplicada: a versão multi-loja (com loja_id e papel `dono` lido de membros_loja) entra nas
-- migrations da Fase 0/ARQ-02. Ela nunca existiu na produção (conferido no backup de 03/12; docs/arquitetura/estado-atual.md,
-- seção g). Até lá, o painel /admin/loja não salva na produção. Card MIG-01.

-- T19 — painel do dono grava a loja e os horários de uma vez só.
-- Atualiza a linha única de `loja` e troca todas as faixas de `horarios` na
-- mesma transação: se uma faixa estiver errada, nada é gravado (o site nunca
-- fica com metade dos horários).
-- SECURITY INVOKER: roda como o usuário logado, então a RLS continua valendo.
-- A checagem de is_admin() no começo dá um erro claro em vez de "0 linhas".

create function public.salvar_loja(dados jsonb, faixas jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'sem permissão para editar a loja' using errcode = '42501';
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
  where id;

  if not found then
    raise exception 'a linha da loja não existe' using errcode = 'P0002';
  end if;

  delete from public.horarios where true;
  insert into public.horarios (dia, posicao, inicio, fim)
  select f.dia, f.posicao, f.inicio, f.fim
  from jsonb_to_recordset(coalesce(faixas, '[]'::jsonb)) as f(dia smallint, posicao integer, inicio text, fim text);
end;
$$;

revoke execute on function public.salvar_loja(jsonb, jsonb) from public, anon;
grant execute on function public.salvar_loja(jsonb, jsonb) to authenticated;
