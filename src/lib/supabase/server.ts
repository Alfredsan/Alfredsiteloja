/* Cliente do Supabase para o servidor (páginas e ações do painel /admin).
   Lê e grava a sessão nos cookies — modelo da documentação do Supabase para Next.js. */
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseEnv } from './env';

export async function criarClienteServidor() {
  const env = supabaseEnv();
  if (!env) throw new Error('Supabase não configurado: preencha NEXT_PUBLIC_SUPABASE_URL e a chave pública no .env.local');
  const cookieStore = await cookies();
  return createServerClient(env.url, env.chave, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          /* Chamado de um Server Component, que não pode gravar cookies.
             Pode ignorar: o middleware renova a sessão a cada acesso ao /admin. */
        }
      },
    },
  });
}
