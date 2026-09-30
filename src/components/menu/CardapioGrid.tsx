'use client';

/* Grade do cardápio — portada da seção Cardapio do original (títulos, textos,
   "Montar do zero" e grade de cards). A barra de categorias fixa (CategoryRail)
   entra no Sprint 2, junto com o modal. */
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria } from '@/lib/menu';
import { ProductCard, type AoAbrirProduto } from '@/components/product/ProductCard';

export function CardapioGrid({ menu, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  return (
    <section id="cardapio">
      <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        {menu.map((cat) => {
          const entradas = entradasDaCategoria(cat);
          const unico = cat.products && cat.products.length === 1 ? cat.products[0] : null;
          const expandiu = unico && entradas.length > cat.products.length;
          return (
            <div key={cat.id} id={`sec-${cat.id}`} className="scroll-mt-32 pb-12">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl uppercase tracking-wide text-ink md:text-3xl">{cat.title}</h2>
                  {cat.blurb && <p className="mt-1.5 max-w-prose text-sm text-muted">{cat.blurb}</p>}
                </div>
                {expandiu && unico && (
                  <button type="button" onClick={() => onOpen(unico, null)}
                          className="rounded-pill border border-line px-4 py-2 font-cond text-xs uppercase tracking-widest text-muted transition hover:border-accent hover:text-accent">
                    Montar do zero
                  </button>
                )}
              </div>

              {entradas.length ? (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                  {entradas.map((e) => <ProductCard key={e.id} entrada={e} onOpen={onOpen} />)}
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">Nenhum produto nesta categoria ainda.</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
