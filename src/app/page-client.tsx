'use client';

import type { Loja } from '@/types/cardapio';
import { Header } from '@/components/layout/Header';

interface PageClientProps {
  loja: Loja;
}

export function PageClient({ loja }: PageClientProps) {
  const handleCart = () => {
    // TODO: Task 8 - abrir gaveta do carrinho
  };

  return <Header loja={loja} onCart={handleCart} />;
}
