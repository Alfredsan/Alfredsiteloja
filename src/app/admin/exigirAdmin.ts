/* Usado pelas páginas e ações do painel: sem login vai para /admin/login;
   logado mas fora de `admins` recebe ehAdmin = false. A RLS do banco é a
   barreira final — isto só evita mostrar telas que não iam funcionar. */
import { redirect } from 'next/navigation';
import { criarClienteServidor } from '@/lib/supabase/server';

export async function exigirLogin() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect('/admin/login');
  const { data: ehAdmin } = await supabase.rpc('is_admin');
  const email = typeof claims.email === 'string' ? claims.email : '';
  return { supabase, email, ehAdmin: ehAdmin === true };
}
