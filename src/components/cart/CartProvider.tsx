'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { LinhaCarrinho } from '@/types/cardapio';
import { adicionar, alterarQuantidade, remover, carregarDoStorage, salvarNoStorage } from '@/lib/carrinho';

interface CartContextType {
  carrinho: LinhaCarrinho[];
  adicionar: (linha: LinhaCarrinho) => void;
  alterarQuantidade: (uid: string, qtd: number) => void;
  remover: (uid: string) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [carrinho, setCarrinho] = useState<LinhaCarrinho[]>([]);
  const [hidratado, setHidratado] = useState(false);

  useEffect(() => {
    const salvo = carregarDoStorage();
    setCarrinho(salvo);
    setHidratado(true);
  }, []);

  useEffect(() => {
    if (!hidratado) return;
    salvarNoStorage(carrinho);
  }, [carrinho, hidratado]);

  const handleAdicionar = (linha: LinhaCarrinho) => {
    setCarrinho((prev) => adicionar(prev, linha));
  };

  const handleAlterarQuantidade = (uid: string, qtd: number) => {
    setCarrinho((prev) => alterarQuantidade(prev, uid, qtd));
  };

  const handleRemover = (uid: string) => {
    setCarrinho((prev) => remover(prev, uid));
  };

  return (
    <CartContext.Provider value={{ carrinho, adicionar: handleAdicionar, alterarQuantidade: handleAlterarQuantidade, remover: handleRemover }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart deve ser usado dentro de CartProvider');
  }
  return context;
}
