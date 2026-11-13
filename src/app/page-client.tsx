'use client';

import { useState } from 'react';
import type { Loja, Bairro, Cupom, Category } from '@/types/cardapio';
import { Header } from '@/components/layout/Header';
import { EmBreveSheet } from '@/components/layout/EmBreveSheet';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { useCart } from '@/components/cart/CartProvider';
import { brl } from '@/lib/format';

interface PageClientProps {
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
  menu: Category[];
}

export function PageClient({ loja, bairros, cupons, menu }: PageClientProps) {
  const [cartOpen, setCartOpen] = useState(false);
  /* TODO(P4): perfil e favoritos da v5 (ProfileSheet, FavoritosSheet). Até lá, o placeholder "Em breve". */
  const [perfilOpen, setPerfilOpen] = useState(false);
  const { carrinho } = useCart();
  const count = carrinho.reduce((s, l) => s + l.qty, 0);

  return (
    <>
      <Header loja={loja} onCart={() => setCartOpen(true)} onPerfil={() => { setCartOpen(false); setPerfilOpen(true); }} />
      {perfilOpen && <EmBreveSheet titulo="Meu perfil" onClose={() => setPerfilOpen(false)} />}
      {/* Barra do carrinho no celular — porte literal do App original. */}
      {count > 0 && !cartOpen && (
        <button type="button" onClick={() => setCartOpen(true)}
                className="fixed inset-x-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-pill bg-accent px-5 py-3.5 font-display text-sm uppercase tracking-[.1em] text-bg shadow-card md:hidden"
                style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          <span>{count} {count === 1 ? 'item' : 'itens'}</span>
          <span className="tabular-nums">{brl(carrinho.reduce((s, l) => s + l.unitPrice * l.qty, 0))}</span>
        </button>
      )}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} loja={loja} bairros={bairros} cupons={cupons} menu={menu} />
    </>
  );
}
