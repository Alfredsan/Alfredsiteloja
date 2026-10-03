'use client';

/* Grade do cardápio — portada da seção Cardapio do original: barra de categorias
   fixa (CategoryRail), títulos, textos, "Montar do zero" e grade de cards.
   Única diferença proposital: no original a barra chamava scrollIntoView ao montar
   e rolava a PÁGINA inteira até o cardápio; aqui só a barra rola (scrollLeft). */
import { useEffect, useRef, useState } from 'react';
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria } from '@/lib/menu';
import { ProductCard, type AoAbrirProduto } from '@/components/product/ProductCard';

function CategoryRail({ cats, active, onPick }: { cats: Category[]; active: string; onPick: (id: string) => void }) {
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const btn = el.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (!btn) return;
    /* centraliza o botão ativo rolando só a barra, nunca a página */
    const alvo = btn.offsetLeft - (el.clientWidth - btn.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, alvo), behavior: 'smooth' });
  }, [active]);

  return (
    <div className="sticky z-20 border-y border-line bg-bg/95 backdrop-blur"
         style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}>
      <div ref={railRef} className="rail relative mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3">
        {cats.map((c) => (
          <button key={c.id} data-cat={c.id} type="button" onClick={() => onPick(c.id)}
                  className={`shrink-0 rounded-pill px-4 py-2 font-cond text-sm uppercase tracking-wider transition ${
                    active === c.id ? 'bg-accent text-bg' : 'border border-line bg-surface text-muted hover:text-ink'}`}>
            {c.title}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CardapioGrid({ menu, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  const [active, setActive] = useState(menu[0] ? menu[0].id : '');
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting)
                           .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis.length) setActive(vis[0].target.id.replace('sec-', ''));
      },
      { rootMargin: '-140px 0px -60% 0px', threshold: 0 }
    );
    Object.values(refs.current).forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [menu]);

  const pick = (id: string) => {
    const el = refs.current[id];
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 128, behavior: 'smooth' });
  };

  return (
    <section id="cardapio">
      <CategoryRail cats={menu} active={active} onPick={pick} />
      <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        {menu.map((cat) => {
          const entradas = entradasDaCategoria(cat);
          const unico = cat.products && cat.products.length === 1 ? cat.products[0] : null;
          const expandiu = unico && entradas.length > cat.products.length;
          return (
            <div key={cat.id} id={`sec-${cat.id}`} ref={(el) => { refs.current[cat.id] = el; }} className="scroll-mt-32 pb-12">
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
