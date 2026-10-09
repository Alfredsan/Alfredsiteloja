import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { criarClienteServidor } from '@/lib/supabase/server';
import { FormLogin } from './FormLogin';

export const metadata: Metadata = { title: 'Entrar — Painel', robots: { index: false, follow: false } };

export default async function PaginaLogin() {
  /* Já logado: vai direto para o painel. */
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect('/admin');

  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-[var(--r-lg)] border border-line bg-surface p-6">
        <p className="font-cond text-xs uppercase tracking-[.22em] text-accent">Painel do dono</p>
        <h1 className="mt-2 font-display text-2xl uppercase tracking-wide text-ink">Entrar</h1>
        <FormLogin />
      </div>
    </main>
  );
}
