'use client';

/* Destaques em bento — porte da v5 nova (linhas 5050-5082): combos primeiro e depois um sabor de cada categoria, até
   cinco; o primeiro vira o card grande e os outros quatro usam o ItemCard novo (P2b), o mesmo da grade.
   - TODO(P4): botão de favorito (BotaoFavorito da v5), junto com a conta; está comentado no ItemCard.
   - Celular: useCelular e FADE_CARD vivem no ItemCard (valor só muda depois de montar).
   - Movimento reduzido: <MotionConfig reducedMotion="user"> na seção, como a v5 faz na raiz. */
import { useMemo } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import type { Category } from '@/types/cardapio';
import { escolherDestaques } from '@/lib/menu';
import { ItemCard, type AoAbrirProduto } from '@/components/product/ItemCard';
import { TituloSecao } from '@/components/ui/TituloSecao';
import { grade } from '@/components/ui/movimento';

export function Destaques({ menu, onOpen }: { menu: Category[]; onOpen: AoAbrirProduto }) {
  const entradas = useMemo(() => escolherDestaques(menu), [menu]);
  if (!entradas.length) return null;

  return (
    <MotionConfig reducedMotion="user">
      <section id="destaques" className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <TituloSecao eyebrow="Destaques" titulo="Os mais pedidos" />
          <a href="#cardapio"
             onClick={(e) => { e.preventDefault(); document.getElementById('cardapio')?.scrollIntoView({ behavior: 'smooth' }); }}
             className="group inline-flex items-center gap-2 font-cond text-sm font-semibold uppercase tracking-widest text-ink">
            Ver cardápio
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </a>
        </div>
        <motion.div variants={grade} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}
                    className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-6">
          {entradas.map((e, i) => <ItemCard key={e.id} entrada={e} onOpen={onOpen} destaque={i === 0} />)}
        </motion.div>
      </section>
    </MotionConfig>
  );
}
