'use client';

/* "Sai mais da nossa boca de forno" — porte literal do Destaques do HTML original:
   os três primeiros combos disponíveis, com o mesmo card da grade. */
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria } from '@/lib/menu';
import { ProductCard, type AoAbrirProduto } from '@/components/product/ProductCard';
import { Eyebrow } from '@/components/ui/Eyebrow';

export function Destaques({ menu, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  const entradas = menu
    .flatMap((c) => entradasDaCategoria(c))
    .filter((e) => !e.soldOut && String(e.tag || '').trim().toLowerCase() === 'combo')
    .slice(0, 3);
  if (!entradas.length) return null;
  return (
    <section id="destaques" className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>Os mais pedidos</Eyebrow>
          <h2 className="mt-2 font-display text-2xl uppercase tracking-wide text-ink md:text-3xl">
            Sai mais da nossa boca de forno
          </h2>
        </div>
        <a href="#cardapio"
           onClick={(e) => { e.preventDefault(); document.getElementById('cardapio')?.scrollIntoView({ behavior: 'smooth' }); }}
           className="font-cond text-sm uppercase tracking-widest text-accent hover:underline">
          Ver o cardápio inteiro →
        </a>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {entradas.map((e) => <ProductCard key={e.id} entrada={e} onOpen={onOpen} />)}
      </div>
    </section>
  );
}
