-- Defesa em dobro: além da RLS, o visitante (anon) perde a permissão de gravar.
-- O Supabase concede tudo ao anon por padrão nas tabelas novas de public.
revoke insert, update, delete, truncate, references, trigger on
  public.categorias, public.produtos, public.grupos_opcoes, public.opcoes,
  public.loja, public.horarios, public.bairros, public.cupons, public.admins
from anon;
revoke all on public.admins from anon;
revoke insert, update, delete, truncate, references, trigger on public.admins from authenticated;
