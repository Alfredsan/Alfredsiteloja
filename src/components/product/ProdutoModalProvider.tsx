'use client';

/* Modal do produto compartilhado (Onda 1): a grade, os Destaques e a lista de
   Favoritos precisam abrir o mesmo ProductModal. O provider mora acima deles
   (page.tsx) e entrega `abrir(product, inicial)` por contexto. O modal em si
   continua sendo o ProductModal existente, sem mudança de comportamento. */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Product, Selecao } from '@/types/cardapio';
import { useCart } from '@/components/cart/CartProvider';
import { ProductModal } from './ProductModal';

interface ModalState {
  product: Product;
  inicial: Selecao | null;
}

interface ProdutoModalContexto {
  abrir: (product: Product, inicial: Selecao | null) => void;
}

const Contexto = createContext<ProdutoModalContexto | null>(null);

export function ProdutoModalProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<ModalState | null>(null);
  const cart = useCart();
  const abrir = useCallback((product: Product, inicial: Selecao | null) => setModal({ product, inicial }), []);
  const valor = useMemo(() => ({ abrir }), [abrir]);

  return (
    <Contexto.Provider value={valor}>
      {children}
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
    </Contexto.Provider>
  );
}

export function useProdutoModal(): ProdutoModalContexto {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('useProdutoModal deve ser usado dentro de ProdutoModalProvider');
  return ctx;
}
