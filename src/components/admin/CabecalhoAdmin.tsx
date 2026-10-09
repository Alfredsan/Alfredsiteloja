/* Cabeçalho do painel com as abas do AdminPanel original (Cardápio, Loja e
   horários, Bairros e taxas, Cupons). No original eram botões num modal; aqui
   cada aba é uma página. As abas que ainda não existem aparecem apagadas. */
import Link from 'next/link';
import { sair } from '@/app/admin/acoes';

export type AbaAdmin = 'inicio' | 'loja' | 'entrega' | 'cupons' | 'cardapio';

const ABAS: { id: AbaAdmin; label: string; href?: string }[] = [
  { id: 'inicio', label: 'Resumo', href: '/admin' },
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'loja', label: 'Loja e horários', href: '/admin/loja' },
  { id: 'entrega', label: 'Bairros e taxas' },
  { id: 'cupons', label: 'Cupons' },
];

export function CabecalhoAdmin({ aba, email }: { aba: AbaAdmin; email: string }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="font-display text-lg uppercase tracking-wide text-ink">Administração</p>
          <p className="text-[11px] text-muted">Alterações valem para todo mundo que abrir a página. · {email}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/" className="rounded-pill border border-line px-4 py-2 font-cond text-sm uppercase tracking-widest text-muted hover:text-ink">
            Ver o cardápio
          </Link>
          <form action={sair}>
            <button type="submit" className="rounded-pill border border-line px-4 py-2 font-cond text-sm uppercase tracking-widest text-muted hover:text-ink">
              Sair
            </button>
          </form>
        </div>
      </div>
      <nav className="rail mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 pb-3" aria-label="Seções do painel">
        {ABAS.map((a) => a.href ? (
          <Link key={a.id} href={a.href} aria-current={aba === a.id ? 'page' : undefined}
                className={`shrink-0 rounded-pill px-4 py-2 font-cond text-sm uppercase tracking-wider transition ${
                  aba === a.id ? 'bg-accent text-bg' : 'border border-line bg-surface text-muted hover:text-ink'}`}>
            {a.label}
          </Link>
        ) : (
          <span key={a.id} title="Em breve" aria-disabled="true"
                className="shrink-0 cursor-not-allowed rounded-pill border border-line bg-surface px-4 py-2 font-cond text-sm uppercase tracking-wider text-muted/50">
            {a.label}
          </span>
        ))}
      </nav>
    </header>
  );
}
