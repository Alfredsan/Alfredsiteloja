'use client';

import { useState } from 'react';
import type { Category, Product, Selecao, LinhaCarrinho } from '@/types/cardapio';
import { CardapioGrid } from './CardapioGrid';
import { ProductModal } from '../product/ProductModal';
import { useCart } from '../cart/CartProvider';

interface ModalState {
  product: Product;
  inicial: Selecao | null;
}

export function CardapioCliente({ menu }: { menu: Category[] }) {
  const [modal, setModal] = useState<ModalState | null>(null);
  const cart = useCart();

  return (
    <>
      <CardapioGrid
        menu={menu}
        onOpen={(product, inicial) => {
          setModal({ product, inicial });
        }}
      />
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
