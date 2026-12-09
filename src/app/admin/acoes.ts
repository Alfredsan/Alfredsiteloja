'use server';

/* Entrar e sair do painel. Rodam no servidor: a senha nunca passa por código do navegador
   além do formulário, e a sessão fica em cookie. */
import { redirect } from 'next/navigation';
import { criarClienteServidor } from '@/lib/supabase/server';
import { tentarLogin } from '@/lib/admin/login';

export interface EstadoLogin { erro: string }

export async function entrar(_anterior: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const email = String(form.get('email') || '').trim();
  const senha = String(form.get('senha') || '');
  if (!email || !senha) return { erro: 'Preencha o e-mail e a senha.' };

  /* TEST-7: o motivo do erro vai só para o log do servidor; a tela mostra as mesmas mensagens de antes. */
  const r = await tentarLogin(email, senha, criarClienteServidor);
  if (!r.ok) return { erro: r.erro };
  redirect('/admin');
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect('/admin/login');
}
