'use client';

import type { Category, Cupom, Loja } from '@/types/cardapio';
import { CardapioGrid } from './CardapioGrid';
import { useProdutoModal } from '@/components/product/ProdutoModalProvider';
import { Destaques } from '@/components/home/Destaques';
import { ComoFunciona } from '@/components/home/ComoFunciona';
import { PromoBanner } from '@/components/home/PromoBanner';

/* Destaques, Como funciona, faixa do cupom e cardápio, na ordem da v5 nova.
   O modal do produto é compartilhado (ProdutoModalProvider): a grade, os
   Destaques e a lista de Favoritos abrem a mesma instância. */
export function CardapioCliente({ menu, loja, cupons }: { menu: Category[]; loja: Loja; cupons: Cupom[] }) {
  const { abrir } = useProdutoModal();

  return (
    <>
      <Destaques menu={menu} onOpen={abrir} />
      <ComoFunciona cfg={loja} />
      <PromoBanner cupons={cupons.filter((c) => c.ativo !== false)} cfg={loja} />
      <CardapioGrid menu={menu} onOpen={abrir} />
    </>
  );
}
