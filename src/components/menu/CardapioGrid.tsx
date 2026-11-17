'use client';

/* Grade do cardápio — porte da seção Cardapio e do CategoryRail da v5 nova (linhas 5328-5520): trilho de categorias
   (pilula-cat), uma caixa por categoria (secao-cat), títulos, "Montar do zero" e grade de ItemCard (P2b).
   - Único desvio proposital: no original antigo a barra chamava scrollIntoView ao montar e rolava a PÁGINA até o
     cardápio; aqui só a barra rola (scrollLeft via scrollTo no próprio trilho), a página fica no lugar.
   - Scrollspy da v5 (gatilho duplo com IntersectionObserver + geometria), com a trava de 900 ms depois do clique.
   - Bebidas (P2c; v5 linhas 5363-5374 e 5462-5475): as categorias de bebida viram UMA entrada "Bebidas" no trilho e
     uma seção só (#sec-bebidas), com a SecaoBebidas (Lista e "Ver todos"; o Barril 3D é da P2d). A numeração das
     outras seções segue a posição na lista já agrupada, como na v5.
   - A entrada da grade (framer-motion) copia a v5. A grade só começa oculta depois de montar no navegador: no HTML do
     servidor ela aparece pronta. Movimento reduzido: <MotionConfig reducedMotion="user"> na seção, como a v5 na raiz, e a
     grade já nasce no estado final. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, LayoutGroup, MotionConfig, useReducedMotion } from 'framer-motion';
import type { Category } from '@/types/cardapio';
import { entradasDaCategoria } from '@/lib/menu';
import { agruparBebidas, entradasDeBebida, ordenarPorVolume } from '@/lib/bebidas';
import { ItemCard, type AoAbrirProduto } from '@/components/product/ItemCard';
import { SecaoBebidas } from '@/components/bebidas/SecaoBebidas';
import { EASE, MOLA, grade } from '@/components/ui/movimento';

/* A grade só começa oculta depois de montar no navegador. No HTML do servidor
   (e sem JavaScript, ou com JavaScript lento) ela aparece pronta, sem o estado
   inicial escondido, e a animação entra só depois da montagem. Com
   "reduzir movimento" ligado, a grade nem usa essas variantes: aparece direto. */
function useMontado() {
  const [montado, setMontado] = useState(false);
  useLayoutEffect(() => setMontado(true), []);
  return montado;
}

function CategoryRail({ cats, active, onPick, parado }: {
  cats: { id: string; title: string }[];
  active: string;
  onPick: (id: string) => void;
  parado: boolean;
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
    <div data-trilho-categorias className="sticky z-20 border-y border-line bg-surface2/90 backdrop-blur-xl"
         style={{ top: 'calc(env(safe-area-inset-top, 0px) + 68px)' }}>
      <LayoutGroup id="trilho">
        <div ref={railRef} className="rail relative mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 py-3">
          {cats.map((c) => (
            <button key={c.id} data-cat={c.id} type="button" onClick={() => onPick(c.id)}
                    aria-current={active === c.id ? 'true' : undefined}
                    className={`pilula-cat relative shrink-0 rounded-pill px-4 py-2 font-cond text-sm uppercase tracking-wider transition-colors ${
                      active === c.id ? 'pilula-cat-txt-on text-bg' : 'text-muted hover:text-ink'}`}>
              {active === c.id && (
                <motion.span layoutId="cat-pilula" aria-hidden="true" transition={parado ? { duration: 0 } : MOLA}
                             className="pilula-cat-on absolute inset-0 rounded-pill bg-accent" />
              )}
              <span className="relative">{c.title}</span>
            </button>
          ))}
        </div>
      </LayoutGroup>
    </div>
  );
}

export function CardapioGrid({ menu: menuBruto, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  /* Troca todas as categorias de bebida por UMA entrada "Bebidas", na posição da primeira delas. */
  const menu = useMemo(() => agruparBebidas(menuBruto), [menuBruto]);
  /* Todas as bebidas, do menor para o maior volume (v5: itensBarril + a ordem do Barril3D). */
  const bebidas = useMemo(() => ordenarPorVolume(entradasDeBebida(menuBruto)), [menuBruto]);
  const [active, setActive] = useState(menu[0] ? menu[0].id : '');
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const parado = useReducedMotion() === true;
  const montado = useMontado();
  const animar = montado && !parado;

  /* SCROLLSPY da v5 (linhas 5389-5452): gatilho duplo. O observador vigia só o CABEÇALHO de cada seção, numa área que
     começa na borda de baixo da barra fixa (cabeçalho do site + trilho); cada aviso só serve de gatilho, e a ativa é
     sempre decidida pela geometria: a última seção cuja caixa já encostou na linha. Também recalcula no fim da rolagem
     (scrollend) e ao redimensionar. Clique no trilho: destaque imediato e travado até a rolagem suave terminar. */
  const travaRef = useRef(0);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    let obs: IntersectionObserver | null = null;
    let raf = 0;
    let linha = 132;
    const secoes = () => menu.map((c) => refs.current[c.id]).filter((el): el is HTMLDivElement => !!el);
    const cabecalho = (s: HTMLElement) => (s.firstElementChild as HTMLElement | null) || s;

    /* Borda de baixo da barra fixa = onde o trilho gruda (o "top" do sticky) + a altura dele. */
    const medirLinha = () => {
      const trilho = document.querySelector<HTMLElement>('[data-trilho-categorias]');
      if (!trilho) return 132;
      const topo = parseFloat(getComputedStyle(trilho).top) || 68;
      return Math.round(topo + trilho.offsetHeight);
    };

    /* A ativa: última seção cujo cabeçalho já encostou na linha. */
    const sincronizar = () => {
      if (Date.now() < travaRef.current) return;
      const lista = secoes();
      if (!lista.length) return;
      let atual = lista[0];
      for (const s of lista) {
        if (s.getBoundingClientRect().top <= linha + 0.5) atual = s; else break;   /* o bloco (com borda e respiro) é que encosta na linha */
      }
      const id = atual.id.replace('sec-', '');
      setActive((a) => (a === id ? a : id));
    };

    const montar = () => {
      raf = 0;
      if (obs) obs.disconnect();
      linha = medirLinha();
      obs = new IntersectionObserver(sincronizar, { rootMargin: `-${linha}px 0px 0px 0px`, threshold: [0, 1] });
      secoes().forEach((s) => obs!.observe(cabecalho(s)));
      sincronizar();
    };

    const agendar = () => { if (!raf) raf = requestAnimationFrame(montar); };
    montar();
    window.addEventListener('resize', agendar);
    window.addEventListener('scrollend', sincronizar);
    return () => {
      window.removeEventListener('resize', agendar);
      window.removeEventListener('scrollend', sincronizar);
      if (raf) cancelAnimationFrame(raf);
      if (obs) obs.disconnect();
    };
  }, [menu]);

  const pick = (id: string) => {
    const el = refs.current[id];
    if (!el) return;
    setActive(id);
    travaRef.current = Date.now() + 900;   /* deixa a rolagem suave terminar */
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 132, behavior: 'smooth' });
  };

  return (
    <MotionConfig reducedMotion="user">
      <section id="cardapio" className="border-t border-line bg-surface2/70">
        <CategoryRail cats={menu} active={active} onPick={pick} parado={parado} />
        <div className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          {menu.map((cat, ci) => {
            if ('bebidas' in cat) {
              return (
                <div key={cat.id} id={`sec-${cat.id}`} ref={(el) => { refs.current[cat.id] = el; }}
                     className="scroll-mt-32">
                  <SecaoBebidas itens={bebidas} onOpen={onOpen} />
                </div>
              );
            }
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
                  <motion.button type="button" onClick={() => onOpen(unico, null)}
                                 whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} transition={MOLA}
                                 className="rounded-pill border border-line px-4 py-2 font-cond text-xs uppercase tracking-widest text-muted transition-colors hover:border-accent hover:text-accent">
                    Montar do zero
                  </motion.button>
                )}
              </>
            );
            const colunas = 'mt-6 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 lg:gap-6';
            return (
              <div key={cat.id} id={`sec-${cat.id}`} ref={(el) => { refs.current[cat.id] = el; }}
                   className="secao-cat scroll-mt-32 mb-8 rounded-[var(--r-lg)] border border-line bg-surface/60 p-3 pb-6 sm:mb-10 sm:p-6 sm:pb-8 md:mb-12 md:p-8 md:pb-10">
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
                    <motion.div variants={grade} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.05 }}
                                className={colunas}>
                      {entradas.map((e) => <ItemCard key={e.id} entrada={e} onOpen={onOpen} tema={cat.id} />)}
                    </motion.div>
                  ) : (
                    <div className={colunas}>
                      {entradas.map((e) => <ItemCard key={e.id} entrada={e} onOpen={onOpen} tema={cat.id} />)}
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
    </MotionConfig>
  );
}
