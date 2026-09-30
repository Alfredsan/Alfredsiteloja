'use client';

import { useState, useRef } from 'react';
import type { Category, Product } from '@/types/cardapio';
import { CardapioGrid } from './CardapioGrid';
import { ProductModal } from '../product/ProductModal';

export function CardapioCliente({ menu }: { menu: Category[] }) {
  const [openProduct, setOpenProduct] = useState<Product | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  return (
    <>
      <CardapioGrid
        menu={menu}
        onOpen={(product) => {
          setOpenProduct(product);
          triggerRef.current = document.activeElement as HTMLElement;
        }}
      />
      {openProduct && (
        <ProductModal
          product={openProduct}
          isOpen={!!openProduct}
          onClose={() => setOpenProduct(null)}
          triggerRef={triggerRef}
        />
      )}
    </>
  );
}
