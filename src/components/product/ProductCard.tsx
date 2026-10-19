'use client';

/* Card de produto — portado do ItemCard do HTML original, com as mesmas classes. */
import type { Product, Selecao } from '@/types/cardapio';
import type { Entrada } from '@/lib/menu';
import { partirTitulo } from '@/lib/menu';
import { brl } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Foto } from './Foto';

export type AoAbrirProduto = (product: Product, inicial: Selecao | null) => void;

export function ProductCard({ entrada, onOpen }: { entrada: Entrada; onOpen: AoAbrirProduto }) {
  const { num, nome } = partirTitulo(entrada.title);
  return (
    <button
      type="button" disabled={entrada.soldOut}
      onClick={() => onOpen(entrada.product, entrada.inicial)}
      className="group flex h-full flex-col overflow-hidden rounded-[var(--r-md)] border border-line bg-surface text-left transition active:scale-[0.98] [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:border-accent/60 disabled:translate-y-0 disabled:opacity-40"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface2">
        <div className="h-full transition-transform duration-300 [@media(hover:hover)]:group-hover:scale-105">
          <Foto item={entrada} size={110} />
        </div>
        {num && (
          <span className="absolute left-2.5 top-2.5 rounded-pill bg-bg/80 px-2 py-0.5 font-cond text-[11px] tracking-widest text-accent backdrop-blur">
            {num}
          </span>
        )}
        {entrada.tag && (
          <span className="absolute right-2.5 top-2.5">
            <Badge tone={entrada.tag === 'Combo' ? 'hot' : 'accent'}>{entrada.tag}</Badge>
          </span>
        )}
        {entrada.soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-bg/85 py-1 text-center font-cond text-[11px] uppercase tracking-widest text-closed">
            Esgotado
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3.5">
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
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-accent text-base leading-none text-bg transition active:scale-90 [@media(hover:hover)]:group-hover:brightness-110">+</span>
        </div>
      </div>
    </button>
  );
}
