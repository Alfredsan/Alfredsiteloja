-- Segurança: is_admin() só é usada pelo painel autenticado.
-- Remove execução pública para reduzir a superfície da Data API.
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
