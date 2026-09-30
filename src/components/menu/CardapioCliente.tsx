'use client';

/* Parte interativa da página. Por enquanto o clique no card só avisa no
   console; o modal do produto (ProductModal) é o próximo passo do Sprint 2. */
import type { Category } from '@/types/cardapio';
import { CardapioGrid } from './CardapioGrid';

export function CardapioCliente({ menu }: { menu: Category[] }) {
  return (
    <CardapioGrid
      menu={menu}
      onOpen={(product, inicial) => {
        console.info('[Sprint 1] abrir produto:', product.id, inicial ?? '(montar do zero)');
      }}
    />
  );
}
