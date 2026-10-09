/* Painel do dono (T18: só a entrada protegida; as telas de edição vêm nas Tasks 19–23).
   Quem não está logado vai para /admin/login. Logado mas fora da tabela `admins`
   vê "sem acesso" — e mesmo que tentasse gravar, a RLS do banco recusaria. */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { criarClienteServidor } from '@/lib/supabase/server';
import { sair } from './acoes';

export const metadata: Metadata = { title: 'Painel — Pizzaria Chefe Paulista', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function Painel() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect('/admin/login');

  const { data: ehAdmin } = await supabase.rpc('is_admin');
  const email = typeof claims.email === 'string' ? claims.email : '';

  const botaoSair = (
    <form action={sair}>
      <button type="submit" className="rounded-pill border border-line px-4 py-2 font-cond text-xs uppercase tracking-widest text-muted hover:border-accent hover:text-accent">
        Sair
      </button>
    </form>
  );

  if (!ehAdmin) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-4">
        <div className="w-full max-w-sm rounded-[var(--r-lg)] border border-line bg-surface p-6 text-center">
          <h1 className="font-display text-xl uppercase tracking-wide text-ink">Sem acesso</h1>
          <p className="mt-2 text-sm text-muted">A conta {email} não tem permissão para editar o cardápio.</p>
          <div className="mt-5 flex justify-center">{botaoSair}</div>
        </div>
      </main>
    );
  }

  const [{ count: categorias }, { count: produtos }, { count: bairros }, { count: cupons }] = await Promise.all([
    supabase.from('categorias').select('*', { count: 'exact', head: true }),
    supabase.from('produtos').select('*', { count: 'exact', head: true }),
    supabase.from('bairros').select('*', { count: 'exact', head: true }),
    supabase.from('cupons').select('*', { count: 'exact', head: true }),
  ]);

  return (
    <main className="min-h-screen bg-bg px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="font-cond text-xs uppercase tracking-[.22em] text-accent">Painel do dono</p>
            <h1 className="mt-1 font-display text-2xl uppercase tracking-wide text-ink">Pizzaria Chefe Paulista</h1>
            <p className="mt-1 text-xs text-muted">Entrou como {email}</p>
          </div>
          {botaoSair}
        </header>

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--r-md)] border border-line bg-line sm:grid-cols-4">
          {[['Categorias', categorias], ['Produtos', produtos], ['Bairros', bairros], ['Cupons', cupons]].map(([k, v]) => (
            <div key={String(k)} className="bg-surface px-4 py-4">
              <dt className="font-cond text-[11px] uppercase tracking-[.18em] text-muted">{k}</dt>
              <dd className="mt-1 font-display text-2xl text-ink tabular-nums">{v ?? '—'}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-6 rounded-[var(--r-sm)] border border-line bg-surface p-4 text-sm text-muted">
          As telas para editar a loja, os produtos, os sabores, as fotos, os bairros e os cupons chegam nas próximas etapas.
        </p>
      </div>
    </main>
  );
}
