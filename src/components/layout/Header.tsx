'use client';

import { useEffect, useState } from 'react';
import type { Loja } from '@/types/cardapio';
import { statusLoja } from '@/lib/hours';
import { Marca } from '@/components/ui/Marca';
import { useCart } from '@/components/cart/CartProvider';

const NAV = [
  { id: 'inicio', label: 'Início' },
  { id: 'destaques', label: 'Destaques' },
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'promocoes', label: 'Promoções' },
  { id: 'loja', label: 'A loja' },
];

interface HeaderProps {
  loja: Loja;
  onCart: () => void;
}

export function Header({ loja, onCart }: HeaderProps) {
  const [active, setActive] = useState('inicio');
  const [solid, setSolid] = useState(false);
  const [status, setStatus] = useState<{ aberta: boolean; texto: string } | null>(null);
  const { carrinho } = useCart();

  const count = carrinho.reduce((s, l) => s + l.qty, 0);

  useEffect(() => {
    const atualizar = () => setStatus(statusLoja(loja, new Date()));
    atualizar();
    const interval = setInterval(atualizar, 60000);
    return () => clearInterval(interval);
  }, [loja]);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id: string) => {
    setActive(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <header className={`sticky z-30 border-b transition-colors ${solid ? 'border-line bg-bg/95 backdrop-blur' : 'border-transparent bg-transparent'}`}
            style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <a href="#inicio" onClick={(e) => { e.preventDefault(); go('inicio'); }} className="shrink-0 leading-none">
          <Marca nome={loja.nome} logoId={loja.logoId} />
        </a>

        <nav aria-label="Seções" className="rail mx-auto hidden overflow-x-auto md:block">
          <ul className="flex items-center gap-1 rounded-pill border border-line bg-surface/80 p-1">
            {NAV.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => go(n.id)}
                        aria-current={active === n.id ? 'true' : undefined}
                        className={`rounded-pill px-4 py-1.5 font-cond text-sm uppercase tracking-wider transition ${
                          active === n.id ? 'bg-accent text-bg' : 'text-muted hover:text-ink'}`}>
                  {n.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {status && (
            <span className={`hidden items-center gap-1.5 rounded-pill border px-3 py-1.5 font-cond text-xs uppercase tracking-widest sm:inline-flex ${
              status.aberta ? 'border-ok/40 text-ok' : 'border-closed/40 text-closed'}`}>
              <span className={`h-1.5 w-1.5 rounded-pill ${status.aberta ? 'bg-ok' : 'bg-closed'}`} />
              {status.aberta ? 'Aberta' : 'Fechada'}
            </span>
          )}

          <button type="button" onClick={onCart}
                  className="relative grid h-10 w-10 place-items-center rounded-pill border border-line bg-surface text-ink hover:border-accent"
                  aria-label={`Abrir carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 5h2l2 11h9l2-8H7" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="10" cy="20" r="1.4" fill="currentColor" stroke="none" />
              <circle cx="17" cy="20" r="1.4" fill="currentColor" stroke="none" />
            </svg>
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-pill bg-accent px-1 text-[11px] font-bold tabular-nums text-bg">
                {count}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
