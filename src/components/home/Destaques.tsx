'use client';

/* Destaques em bento — porte da v5 nova (linhas 5050-5082): combos primeiro e depois um sabor de cada categoria, até
   cinco; o primeiro vira o card grande (ItemCard destaque, linhas 1544-1582).
   - Os quatro cards pequenos usam o ProductCard atual, que ainda é o da v5 anterior: o visual deles fica antigo até a
     P2 (que porta o ItemCard novo). Decisão do Alfredo em 13/11.
   - TODO(P4): botão de favorito do card grande (BotaoFavorito da v5), junto com a conta.
   - Celular: a v5 troca a entrada do card grande por um fade (useCelular + FADE_CARD). Fica para a P2, junto do ItemCard.
   - Movimento reduzido: <MotionConfig reducedMotion="user"> na seção, como a v5 faz na raiz. */
import { useMemo } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import type { Category } from '@/types/cardapio';
import { escolherDestaques, partirTitulo, type Entrada } from '@/lib/menu';
import { brl } from '@/lib/format';
import { ProductCard, type AoAbrirProduto } from '@/components/product/ProductCard';
import { Foto } from '@/components/product/Foto';
import { TituloSecao } from '@/components/ui/TituloSecao';
import { grade, subir } from '@/components/ui/movimento';

function DestaqueGrande({ entrada, onOpen }: { entrada: Entrada; onOpen: AoAbrirProduto }) {
  const { nome } = partirTitulo(entrada.title);
  const esgotado = entrada.soldOut;
  /* Card grande do bento: a foto ocupa o card de ponta a ponta; título com sombra no topo, descrição em realce inline
     (estilo marca-texto) e só o preço, grande, embaixo. O card inteiro é o botão. As cores da v5 estão em classes
     .destaque-* do globals.css (ADR-021). */
  return (
    <motion.button
      type="button" disabled={esgotado} variants={subir}
      whileHover={esgotado ? undefined : { y: -6 }} whileTap={esgotado ? undefined : { scale: 0.985 }}
      onClick={() => onOpen(entrada.product, entrada.inicial)}
      aria-label={`Abrir ${nome}, ${brl(entrada.price)}`}
      className="destaque-fundo anel group relative col-span-2 row-span-2 flex aspect-square w-full cursor-pointer flex-col justify-between self-center overflow-hidden rounded-[var(--r-lg)] border border-line text-left disabled:cursor-default disabled:opacity-40"
    >
      <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
        <Foto item={entrada} size={240} />
      </div>
      {/* TODO(P4): <BotaoFavorito chave={entrada.id} className="right-3 top-3" /> */}
      <h3 className="destaque-titulo relative z-10 p-4 pr-16 font-display text-3xl font-bold uppercase leading-none tracking-wide sm:p-5 sm:pr-16 sm:text-5xl">{nome}</h3>
      <div className="relative z-10 p-4 sm:p-5">
        {entrada.description && (
          <p className="max-w-md text-sm font-bold leading-[1.75] sm:text-base">
            <span className="destaque-realce px-2 py-0.5">{entrada.description}</span>
          </p>
        )}
        <p className="destaque-branco mt-3 font-display text-4xl leading-none tabular-nums sm:text-5xl">
          {entrada.aPartirDe && <span className="destaque-apartir mb-1 block font-cond text-[11px] uppercase tracking-widest">a partir de</span>}
          <span className="destaque-realce destaque-preco inline-block px-2.5 py-1">{brl(entrada.price)}</span>
        </p>
      </div>
      {esgotado && (
        <span className="absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 bg-bg/85 py-2 text-center font-cond text-sm uppercase tracking-widest text-closed">
          Esgotado
        </span>
      )}
    </motion.button>
  );
}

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
          {entradas.map((e, i) => i === 0
            ? <DestaqueGrande key={e.id} entrada={e} onOpen={onOpen} />
            : <ProductCard key={e.id} entrada={e} onOpen={onOpen} />)}
        </motion.div>
      </section>
    </MotionConfig>
  );
}
