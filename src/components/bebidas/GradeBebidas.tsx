'use client';

/* "Ver todos" da v5 nova (GradeBebidas, linhas 1805–1821), porte literal: todas as bebidas numa grade completa, com as
   mesmas colunas da grade das pizzas, sem rolagem lateral. */
import type { Entrada } from '@/lib/menu';
import type { AoAbrirProduto } from '@/components/product/ItemCard';
import { CardBebida } from './CardBebida';
import { LegendaFaixas } from './faixas';

export function GradeBebidas({ itens, onOpen }: { itens: Entrada[]; onOpen: AoAbrirProduto }) {
  return (
    <>
      <LegendaFaixas className="mt-4" />
      <div className="mt-4 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
        {itens.map((e) => <CardBebida key={e.id} e={e} onOpen={onOpen} grade />)}
      </div>
    </>
  );
}
