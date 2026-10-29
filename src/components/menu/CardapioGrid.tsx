'use client';

/* Grade do cardápio — portada da seção Cardapio do original: barra de categorias
   fixa (CategoryRail), títulos, textos, "Montar do zero" e grade de cards.
   Única diferença proposital: no original a barra chamava scrollIntoView ao montar
   e rolava a PÁGINA inteira até o cardápio; aqui só a barra rola (scrollLeft).
   A entrada da grade (framer-motion) copia da v5: container com stagger e cada
   card subindo com a mesma duração e curva. Com "reduzir movimento" ligado, a
   grade aparece direto no estado final. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, LayoutGroup, useReducedMotion, type Variants } from 'framer-motion';
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria } from '@/lib/menu';
import { ProductCard, type AoAbrirProduto } from '@/components/product/ProductCard';

/* Curvas, molas e variantes copiadas da v5 (EASE, MOLA, grade, subir). */
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const MOLA = { type: 'spring', stiffness: 380, damping: 30 } as const;

const grade: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

const subir: Variants = {
  hidden: { opacity: 0, y: 26, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: EASE } },
};

/* A grade só começa oculta depois de montar no navegador. No HTML do servidor
   (e sem JavaScript, ou com JavaScript lento) ela aparece pronta, sem o estado
   inicial escondido, e a animação entra só depois da montagem. Com
   "reduzir movimento" ligado, a grade nem usa essas variantes: aparece direto. */
function useMontado() {
  const [montado, setMontado] = useState(false);
  useLayoutEffect(() => setMontado(true), []);
  return montado;
}

function CategoryRail({ cats, active, onPick, parado, fixa }: {
  cats: Category[];
  active: string;
  onPick: (id: string) => void;
  parado: boolean;
  fixa: boolean;
}) {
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
    <div className={`${fixa ? 'sticky' : 'relative'} z-20 border-y border-line bg-bg/80 backdrop-blur-xl`}
         style={fixa ? { top: 'calc(env(safe-area-inset-top, 0px) + 68px)' } : undefined}>
      <LayoutGroup id="trilho">
        <div ref={railRef} className="rail relative mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 py-3">
          {cats.map((c) => (
            <button key={c.id} data-cat={c.id} type="button" onClick={() => onPick(c.id)}
                    aria-current={active === c.id ? 'true' : undefined}
                    className={`relative shrink-0 rounded-pill px-4 py-2 font-cond text-sm uppercase tracking-wider transition-colors ${
                      active === c.id ? 'text-bg' : 'text-muted hover:text-ink'}`}>
              {active === c.id && (
                <motion.span layoutId="cat-pilula" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                             className="absolute inset-0 rounded-pill bg-accent" />
              )}
              <span className="relative">{c.title}</span>
            </button>
          ))}
        </div>
      </LayoutGroup>
    </div>
  );
}

export function CardapioGrid({ menu, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  const [active, setActive] = useState(menu[0] ? menu[0].id : '');
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const parado = useReducedMotion() === true;
  const montado = useMontado();
  const animar = montado && !parado;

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
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 132, behavior: 'smooth' });
  };

  return (
    <section id="cardapio">
      <CategoryRail cats={menu} active={active} onPick={pick} parado={parado} fixa={montado} />
      <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        {menu.map((cat, ci) => {
          const entradas = entradasDaCategoria(cat);
          const unico = cat.products && cat.products.length === 1 ? cat.products[0] : null;
          const expandiu = unico && entradas.length > cat.products.length;
          const cabecalho = (
            <>
              <div className="flex items-end gap-4">
                <span aria-hidden="true" className="font-display text-4xl leading-none text-line md:text-5xl">
                  {String(ci + 1).padStart(2, '0')}
                </span>
                <div>
                  <h2 className="font-display text-2xl uppercase leading-none tracking-wide text-ink md:text-3xl">{cat.title}</h2>
                  {cat.blurb && <p className="mt-1.5 max-w-prose text-sm text-muted">{cat.blurb}</p>}
                </div>
              </div>
              {expandiu && unico && (
                <motion.button type="button" onClick={() => onOpen(unico, null)} tabIndex={0}
                               whileHover={parado ? undefined : { scale: 1.04 }}
                               whileTap={parado ? undefined : { scale: 0.96 }}
                               transition={MOLA}
                               className="rounded-pill border border-line px-4 py-2 font-cond text-xs uppercase tracking-widest text-muted transition-colors hover:border-accent hover:text-accent">
                  Montar do zero
                </motion.button>
              )}
            </>
          );
          return (
            <div key={cat.id} id={`sec-${cat.id}`} ref={(el) => { refs.current[cat.id] = el; }} className="scroll-mt-32 pb-14">
              {animar ? (
                <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true, amount: 0.8 }} transition={{ duration: 0.6, ease: EASE }}
                            className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
                  {cabecalho}
                </motion.div>
              ) : (
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
                  {cabecalho}
                </div>
              )}

              {entradas.length ? (
                animar ? (
                  <motion.div variants={grade} initial="hidden"
                              whileInView="show" viewport={{ once: true, amount: 0.05 }}
                              className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                    {entradas.map((e) => (
                      <motion.div key={e.id} variants={subir}>
                        <ProductCard entrada={e} onOpen={onOpen} />
                      </motion.div>
                    ))}
                  </motion.div>
                ) : (
                  <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                    {entradas.map((e) => <ProductCard key={e.id} entrada={e} onOpen={onOpen} />)}
                  </div>
                )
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
