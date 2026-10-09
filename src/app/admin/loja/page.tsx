/* T19 — aba "Loja e horários" do painel. Lê direto do banco (sem cache), para
   o dono ver sempre o que está gravado. */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { montarCardapio } from '@/lib/cardapioSupabase';
import { CabecalhoAdmin } from '@/components/admin/CabecalhoAdmin';
import { LojaAdmin } from '@/components/admin/LojaAdmin';
import { exigirLogin } from '../exigirAdmin';

export const metadata: Metadata = { title: 'Loja e horários — Painel', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function PaginaLoja() {
  const { supabase, email, ehAdmin } = await exigirLogin();
  if (!ehAdmin) redirect('/admin');

  const [loja, horarios] = await Promise.all([
    supabase.from('loja').select('*').limit(1),
    supabase.from('horarios').select('dia,posicao,inicio,fim').order('dia').order('posicao'),
  ]);

  const erro = loja.error || horarios.error || !loja.data?.length;
  const cfg = erro ? null
    : montarCardapio({ categorias: [], loja: loja.data, horarios: horarios.data ?? [], bairros: [], cupons: [] }).loja;

  return (
    <main className="min-h-screen bg-bg">
      <CabecalhoAdmin aba="loja" email={email} />
      <div className="mx-auto max-w-5xl px-4 py-6 pb-12">
        {cfg ? <LojaAdmin cfg={cfg} /> : (
          <p role="alert" className="rounded-[var(--r-sm)] border border-closed/40 bg-closed/10 p-4 text-sm text-closed">
            Não consegui ler os dados da loja no banco. Recarregue a página; se continuar, avise o suporte.
          </p>
        )}
      </div>
    </main>
  );
}
