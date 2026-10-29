'use client';

/* Card de produto — portado do ItemCard do HTML original, com as mesmas classes. */
import { useLayoutEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Product, Selecao } from '@/types/cardapio';
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { brl } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Foto } from './Foto';

export type AoAbrirProduto = (product: Product, inicial: Selecao | null) => void;

export function ProductCard({ entrada, onOpen }: { entrada: Entrada; onOpen: AoAbrirProduto }) {
  const { num, nome } = partirTitulo(entrada.title);
  const [montado, setMontado] = useState(false);
  const reduzido = useReducedMotion();
  /* Ligar whileTap direto em useReducedMotion() quebrava a hidratação: no
     servidor ele é null e no cliente pode ser true. Como no Header, só animar
     depois de montar no navegador. */
  const animar = montado && !reduzido;
  useLayoutEffect(() => setMontado(true), []);
  return (
    <motion.button
      type="button" disabled={entrada.soldOut}
      whileHover={entrada.soldOut || !animar ? undefined : { y: -6 }}
      whileTap={entrada.soldOut || !animar ? undefined : { scale: 0.97 }}
      onClick={() => onOpen(entrada.product, entrada.inicial)}
      className="anel group flex h-full flex-col overflow-hidden rounded-[var(--r-lg)] border border-line bg-surface p-2 text-left disabled:opacity-40"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[calc(var(--r-lg)-6px)] bg-surface2">
        <div className="h-full transition-transform duration-500 ease-out group-hover:scale-110 group-hover:rotate-[4deg]">
          <Foto item={entrada} size={110} />
        </div>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-bg/60 to-transparent" />
        {num && (
          <span className="absolute left-2 top-2 rounded-pill bg-bg/80 px-2 py-0.5 font-cond text-[11px] tracking-widest text-accent backdrop-blur">
            {num}
          </span>
        )}
        {entrada.tag && (
          <span className="absolute right-2 top-2 text-[14px] leading-[1.5]">
            <Badge tone={entrada.tag === 'Combo' ? 'hot' : 'accent'}>{entrada.tag}</Badge>
          </span>
        )}
        {entrada.soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-bg/85 py-1 text-center font-cond text-[11px] uppercase tracking-widest text-closed">
            Esgotado
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <h3 className="font-display text-sm uppercase leading-tight tracking-wide text-ink">{nome}</h3>
        {entrada.description && (
          <p className="clamp2 mt-1.5 text-xs leading-relaxed text-muted">{entrada.description}</p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <span className="font-display text-base text-accent tabular-nums">
            {entrada.aPartirDe && (
              <span className="block font-cond text-[10px] uppercase tracking-widest text-muted">a partir de</span>
            )}
            {brl(entrada.price)}
          </span>
          <span aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-pill bg-accent text-lg leading-none text-bg transition-transform duration-300 group-hover:rotate-90 group-hover:scale-110">
            +
          </span>
        </div>
      </div>
    </motion.button>
  );
}
