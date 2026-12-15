'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { LinhaCarrinho } from '@/types/cardapio';
import { adicionar, alterarQuantidade, remover, restaurar, carregarDoStorage, salvarNoStorage } from '@/lib/carrinho';

interface CartContextType {
  carrinho: LinhaCarrinho[];
  adicionar: (linha: LinhaCarrinho) => void;
  alterarQuantidade: (uid: string, qtd: number) => void;
  remover: (uid: string) => void;
  /** Devolve um item removido à posição original (botão "Desfazer"). */
  restaurar: (linha: LinhaCarrinho, indice: number) => void;
  /** Código de cupom pedido fora do carrinho (botão "Aplicar" da faixa de promoção).
      TODO(P3): sem quem chame desde a P1b (a faixa do cupom agora só copia o código, como na v5 nova). O efeito que o
      consome está em CartDrawer.tsx ("Aplicar" na faixa de promoção). Remover os dois juntos na P3. */
  cupomPedido: string | null;
  pedirCupom: (codigo: string | null) => void;
  /** Cupom que está valendo no carrinho agora (o carrinho informa). */
  cupomAplicado: string | null;
  informarCupom: (codigo: string | null) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [carrinho, setCarrinho] = useState<LinhaCarrinho[]>([]);
  const [hidratado, setHidratado] = useState(false);
  const [cupomPedido, setCupomPedido] = useState<string | null>(null);
  const [cupomAplicado, setCupomAplicado] = useState<string | null>(null);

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

  const handleRestaurar = (linha: LinhaCarrinho, indice: number) => {
    setCarrinho((prev) => restaurar(prev, linha, indice));
  };

  return (
    <CartContext.Provider value={{ carrinho, adicionar: handleAdicionar, alterarQuantidade: handleAlterarQuantidade, remover: handleRemover, restaurar: handleRestaurar, cupomPedido, pedirCupom: setCupomPedido, cupomAplicado, informarCupom: setCupomAplicado }}>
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
