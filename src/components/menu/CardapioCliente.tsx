'use client';

import { useState } from 'react';
import type { Category, Cupom, Loja, Product, Selecao } from '@/types/cardapio';
import { CardapioGrid } from './CardapioGrid';
import { ProductModal } from '../product/ProductModal';
import { useCart } from '../cart/CartProvider';
import { Destaques } from '@/components/home/Destaques';
import { ComoFunciona } from '@/components/home/ComoFunciona';
import { PromoBanner } from '@/components/home/PromoBanner';

interface ModalState {
  product: Product;
  inicial: Selecao | null;
}

/* Destaques, Como funciona, faixa do cupom e cardápio, na ordem da v5 nova. Ficam juntos
   porque os cards dos Destaques e da grade abrem o mesmo modal. */
export function CardapioCliente({ menu, loja, cupons }: { menu: Category[]; loja: Loja; cupons: Cupom[] }) {
  const [modal, setModal] = useState<ModalState | null>(null);
  const abrir = (product: Product, inicial: Selecao | null) => setModal({ product, inicial });
  const cart = useCart();

  return (
    <>
      <Destaques menu={menu} onOpen={abrir} />
      <ComoFunciona cfg={loja} />
      <PromoBanner cupons={cupons.filter((c) => c.ativo !== false)} cfg={loja} />
      <CardapioGrid menu={menu} onOpen={abrir} />
      {modal && (
        <ProductModal
          product={modal.product}
          inicial={modal.inicial}
          onClose={() => setModal(null)}
          onAdd={(linha) => {
            cart.adicionar(linha);
            setModal(null);
          }}
        />
      )}
    </>
  );
}
