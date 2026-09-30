'use client';

import { useState } from 'react';
import type { Loja, Bairro, Cupom } from '@/types/cardapio';
import { Header } from '@/components/layout/Header';
import { CartDrawer } from '@/components/cart/CartDrawer';

interface PageClientProps {
  loja: Loja;
  bairros: Bairro[];
  cupons: Cupom[];
}

export function PageClient({ loja, bairros, cupons }: PageClientProps) {
  const [cartOpen, setCartOpen] = useState(false);

  return (
    <>
      <Header loja={loja} onCart={() => setCartOpen(true)} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} loja={loja} bairros={bairros} cupons={cupons} />
    </>
  );
}
