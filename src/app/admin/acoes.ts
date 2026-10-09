'use server';

/* Entrar e sair do painel. Rodam no servidor: a senha nunca passa por código do navegador
   além do formulário, e a sessão fica em cookie. */
import { redirect } from 'next/navigation';
import { criarClienteServidor } from '@/lib/supabase/server';

export interface EstadoLogin { erro: string }

export async function entrar(_anterior: EstadoLogin, form: FormData): Promise<EstadoLogin> {
  const email = String(form.get('email') || '').trim();
  const senha = String(form.get('senha') || '');
  if (!email || !senha) return { erro: 'Preencha o e-mail e a senha.' };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) {
    /* Mensagem única para e-mail ou senha errados: não revela qual dos dois está certo. */
    return { erro: error.status === 429 ? 'Muitas tentativas. Espere um minuto e tente de novo.' : 'E-mail ou senha incorretos.' };
  }
  redirect('/admin');
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect('/admin/login');
}
